package com.kvcreations.kvsurround.service

import android.annotation.SuppressLint
import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioPlaybackCaptureConfiguration
import android.media.AudioRecord
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.IBinder
import android.os.Process
import androidx.core.app.NotificationCompat
import com.kvcreations.kvsurround.KVSurroundApplication
import com.kvcreations.kvsurround.audio.SurroundMatrixDecoder
import com.kvcreations.kvsurround.bluetooth.BluetoothLaunchCheckResult
import com.kvcreations.kvsurround.data.database.computeTopologySummary
import com.kvcreations.kvsurround.ui.MainActivity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/**
 * Persistent Android Foreground Service that:
 * 1. Monitors connected Bluetooth audio outputs and keeps Bluetooth amplifiers active in background.
 * 2. Captures live background media playback via Android 10+ AudioPlaybackCapture (MediaProjection),
 *    separates it into discrete 5.1/7.1 surround stems via SurroundMatrixDecoder, and routes
 *    EXCLUSIVELY to connected Bluetooth audio devices — NEVER to the phone's built-in speaker.
 * 3. Automatically stops playback if all Bluetooth audio devices disconnect.
 */
class SurroundBackgroundService : Service() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var speakerCollectorJob: Job? = null
    private var btAudioWatcherJob: Job? = null
    private var captureJob: Job? = null
    private val captureLock = Any()
    private var mediaProjection: MediaProjection? = null
    private var audioRecord: AudioRecord? = null

    companion object {
        const val CHANNEL_ID = "kv_surround_background_channel"
        const val NOTIFICATION_ID = 7001
        const val ACTION_START = "com.kvcreations.kvsurround.action.START_BACKGROUND"
        const val ACTION_START_LIVE_CAPTURE = "com.kvcreations.kvsurround.action.START_LIVE_CAPTURE"
        const val ACTION_STOP_LIVE_CAPTURE = "com.kvcreations.kvsurround.action.STOP_LIVE_CAPTURE"
        const val ACTION_STOP = "com.kvcreations.kvsurround.action.STOP_BACKGROUND"

        const val EXTRA_RESULT_CODE = "extra_result_code"
        const val EXTRA_RESULT_DATA = "extra_result_data"

        private val _isRunning = MutableStateFlow(false)
        val isRunning: StateFlow<Boolean> = _isRunning.asStateFlow()

        private val _isLiveSurroundCapturing = MutableStateFlow(false)
        val isLiveSurroundCapturing: StateFlow<Boolean> = _isLiveSurroundCapturing.asStateFlow()

        private val _captureStatusMessage =
            MutableStateFlow("No Bluetooth device connected — connect a Bluetooth speaker/amplifier to enable surround playback.")
        val captureStatusMessage: StateFlow<String> = _captureStatusMessage.asStateFlow()

        fun start(context: Context) {
            val intent = Intent(context, SurroundBackgroundService::class.java).apply {
                action = ACTION_START
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun startLiveCapture(context: Context, resultCode: Int, data: Intent) {
            val intent = Intent(context, SurroundBackgroundService::class.java).apply {
                action = ACTION_START_LIVE_CAPTURE
                putExtra(EXTRA_RESULT_CODE, resultCode)
                putExtra(EXTRA_RESULT_DATA, data)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stopLiveCapture(context: Context) {
            val intent = Intent(context, SurroundBackgroundService::class.java).apply {
                action = ACTION_STOP_LIVE_CAPTURE
            }
            context.startService(intent)
        }

        fun stop(context: Context) {
            val intent = Intent(context, SurroundBackgroundService::class.java).apply {
                action = ACTION_STOP
            }
            context.startService(intent)
        }
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopLiveSurroundCapture()
                _isRunning.value = false
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_STOP_LIVE_CAPTURE -> {
                stopLiveSurroundCapture()
                _captureStatusMessage.value = "Live surround separation paused."
                return START_STICKY
            }
            ACTION_START_LIVE_CAPTURE -> {
                _isRunning.value = true
                // Start with safe mediaPlayback FGS first to satisfy startForegroundService timeout
                // before verifying MediaProjection result & Bluetooth connection (Android 14+ requirement).
                promoteForeground(includeMediaProjection = false)
                ensureObservers()

                val app = application as KVSurroundApplication
                app.bluetoothService.refreshConnectedBluetoothAudioOutputs()
                if (!app.bluetoothService.hasConnectedBluetoothAudio.value) {
                    _captureStatusMessage.value =
                        "Connect a Bluetooth audio device first — phone speaker playback is disabled."
                    return START_STICKY
                }

                val resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED)
                val resultData: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(EXTRA_RESULT_DATA, Intent::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(EXTRA_RESULT_DATA)
                }

                if (resultCode == Activity.RESULT_OK && resultData != null) {
                    promoteForeground(includeMediaProjection = true)
                    startLiveSurroundCapture(resultCode, resultData)
                } else {
                    _captureStatusMessage.value = "Audio capture permission was cancelled."
                }
                return START_STICKY
            }
            else -> {
                _isRunning.value = true
                val app = application as KVSurroundApplication
                val btCheck = app.bluetoothService.checkBluetoothStateOnLaunch()
                promoteForeground(
                    includeMediaProjection = false,
                    bluetoothDisabled = btCheck == BluetoothLaunchCheckResult.DISABLED_NEEDS_ENABLE
                )
                ensureObservers()
                return START_STICKY
            }
        }
    }

    private fun promoteForeground(
        includeMediaProjection: Boolean,
        bluetoothDisabled: Boolean = false
    ) {
        val app = application as KVSurroundApplication
        val hasBt = app.bluetoothService.hasConnectedBluetoothAudio.value

        val notification = buildNotification(
            title = when {
                bluetoothDisabled -> "KV Surround — Bluetooth Is Disabled"
                !hasBt -> "KV Surround — No Bluetooth Device Connected"
                includeMediaProjection -> "KV Surround LIVE 5.1/7.1 (Bluetooth Only)"
                else -> "KV Surround Bluetooth Engine Ready"
            },
            text = when {
                bluetoothDisabled -> "Tap to grant permission and turn ON Bluetooth"
                !hasBt -> "Connect a Bluetooth speaker to start audio playback"
                includeMediaProjection -> "Separating media audio exclusively across connected Bluetooth speakers"
                else -> "Bluetooth audio connected — phone speaker output disabled"
            },
            requestEnableBluetooth = bluetoothDisabled
        )

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val baseType = if (includeMediaProjection) {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK or
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
            } else {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
            }
            try {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    baseType or ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE
                )
            } catch (_: SecurityException) {
                startForeground(NOTIFICATION_ID, notification, baseType)
            }
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val fgsType = if (includeMediaProjection) {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK or
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
            } else {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
            }
            startForeground(NOTIFICATION_ID, notification, fgsType)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun ensureObservers() {
        val app = application as KVSurroundApplication

        if (btAudioWatcherJob?.isActive != true) {
            btAudioWatcherJob = serviceScope.launch {
                app.bluetoothService.hasConnectedBluetoothAudio.collect { hasBt ->
                    if (!hasBt) {
                        if (_isLiveSurroundCapturing.value) {
                            stopLiveSurroundCapture()
                        }
                        app.audioEngineService.stopTestTone()
                        _captureStatusMessage.value =
                            "No Bluetooth device connected — connect a Bluetooth speaker/amplifier to start playback."
                        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                        manager.notify(
                            NOTIFICATION_ID,
                            buildNotification(
                                title = "KV Surround — Waiting for Bluetooth",
                                text = "No Bluetooth device connected. Audio playback is locked until Bluetooth connects."
                            )
                        )
                    } else if (!_isLiveSurroundCapturing.value) {
                        _captureStatusMessage.value =
                            "Bluetooth audio connected — tap 'Start Live 5.1/7.1' to play exclusively on Bluetooth."
                        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                        manager.notify(
                            NOTIFICATION_ID,
                            buildNotification(
                                title = "KV Surround — Bluetooth Ready",
                                text = "Bluetooth audio connected — phone speaker output disabled"
                            )
                        )
                    }
                }
            }
        }

        if (speakerCollectorJob?.isActive != true) {
            speakerCollectorJob = serviceScope.launch {
                app.speakerRepository.allSpeakers.collect { speakers ->
                    app.surroundMatrixDecoder.updateSpeakerRouting(speakers)
                    val topo = computeTopologySummary(speakers)
                    val hasBt = app.bluetoothService.hasConnectedBluetoothAudio.value
                    val notification = if (!hasBt || topo.connectedUnits == 0) {
                        buildNotification(
                            title = "KV Surround — Waiting for Bluetooth",
                            text = "No Bluetooth device connected. Audio playback is locked until Bluetooth connects."
                        )
                    } else {
                        val subLabel = if (topo.subCount == 1) "1 Sub" else "${topo.subCount} Subs"
                        val modeTag = if (_isLiveSurroundCapturing.value) "LIVE BT DSP" else "BT READY"
                        buildNotification(
                            title = "KV Surround ${topo.notation} • $modeTag ($subLabel)",
                            text = "${topo.connectedUnits} Bluetooth unit(s) active — phone speaker disabled"
                        )
                    }
                    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                    manager.notify(NOTIFICATION_ID, notification)
                }
            }
        }
    }

    @SuppressLint("MissingPermission")
    private fun startLiveSurroundCapture(resultCode: Int, resultData: Intent) {
        stopLiveSurroundCapture()

        val app = application as KVSurroundApplication
        val decoder = app.surroundMatrixDecoder

        if (!decoder.rebuildEndpointTracks()) {
            _captureStatusMessage.value =
                "No Bluetooth audio device connected — phone speaker output is disabled."
            return
        }

        try {
            val projectionManager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
            val projection = projectionManager.getMediaProjection(resultCode, resultData)
            if (projection == null) {
                decoder.release()
                _captureStatusMessage.value = "Could not acquire MediaProjection session."
                return
            }
            mediaProjection = projection

            val captureConfig = AudioPlaybackCaptureConfiguration.Builder(projection)
                .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
                .addMatchingUsage(AudioAttributes.USAGE_GAME)
                .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
                .build()

            val audioFormat = AudioFormat.Builder()
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setSampleRate(SurroundMatrixDecoder.SAMPLE_RATE)
                .setChannelMask(AudioFormat.CHANNEL_IN_STEREO)
                .build()

            val minBufBytes = AudioRecord.getMinBufferSize(
                SurroundMatrixDecoder.SAMPLE_RATE,
                AudioFormat.CHANNEL_IN_STEREO,
                AudioFormat.ENCODING_PCM_16BIT
            ).coerceAtLeast(4096)

            val recorder = AudioRecord.Builder()
                .setAudioFormat(audioFormat)
                .setBufferSizeInBytes(minBufBytes * 2)
                .setAudioPlaybackCaptureConfig(captureConfig)
                .build()

            audioRecord = recorder
            recorder.startRecording()

            _isLiveSurroundCapturing.value = true
            _captureStatusMessage.value =
                "LIVE 5.1/7.1 Surround Active (Bluetooth Only) — Audio routes strictly to your connected Bluetooth speakers."

            captureJob = serviceScope.launch(Dispatchers.Default) {
                Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO)
                val pcmBuffer = ShortArray(1024)
                while (isActive && _isLiveSurroundCapturing.value) {
                    if (!decoder.hasConnectedBluetoothOutput.value) {
                        _captureStatusMessage.value =
                            "Bluetooth disconnected — stopped surround playback immediately."
                        stopLiveSurroundCapture(cancelCaptureJob = false)
                        break
                    }
                    val readCount = recorder.read(pcmBuffer, 0, pcmBuffer.size)
                    if (readCount > 0) {
                        decoder.processCapturedStereoFrame(pcmBuffer, readCount)
                    }
                }
            }
        } catch (e: Exception) {
            stopLiveSurroundCapture()
            _captureStatusMessage.value =
                "Live capture error: ${e.localizedMessage ?: "Ensure Microphone & Media Capture permissions are granted."}"
        }
    }

    private fun stopLiveSurroundCapture(cancelCaptureJob: Boolean = true) {
        synchronized(captureLock) {
            _isLiveSurroundCapturing.value = false
            if (cancelCaptureJob) {
                captureJob?.cancel()
            }
            captureJob = null

            runCatching {
                audioRecord?.stop()
                audioRecord?.release()
            }
            audioRecord = null

            runCatching {
                mediaProjection?.stop()
            }
            mediaProjection = null

            val app = application as? KVSurroundApplication
            app?.surroundMatrixDecoder?.release()
        }
    }

    override fun onDestroy() {
        stopLiveSurroundCapture()
        _isRunning.value = false
        serviceScope.cancel()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "KV Surround Background Audio & Bluetooth",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description =
                    "Routes 5.1/7.1 surround audio strictly to connected Bluetooth speakers while in background."
                setShowBadge(false)
            }
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(
        title: String,
        text: String,
        requestEnableBluetooth: Boolean = false
    ): Notification {
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            if (requestEnableBluetooth) {
                putExtra(MainActivity.EXTRA_REQUEST_ENABLE_BT, true)
            }
        }
        val openPendingIntent = PendingIntent.getActivity(
            this,
            if (requestEnableBluetooth) 2 else 0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stopIntent = Intent(this, SurroundBackgroundService::class.java).apply {
            action = ACTION_STOP
        }
        val stopPendingIntent = PendingIntent.getService(
            this,
            1,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(title)
            .setContentText(text)
            .setSmallIcon(android.R.drawable.stat_sys_data_bluetooth)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(openPendingIntent)
            .addAction(
                android.R.drawable.ic_media_pause,
                "Stop Surround",
                stopPendingIntent
            )
            .build()
    }
}
