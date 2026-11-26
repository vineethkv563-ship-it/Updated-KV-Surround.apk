package com.kvcreations.kvsurround.audio

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.os.Build
import com.kvcreations.kvsurround.data.database.SpeakerChannel
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random

class AudioEngineService(private val context: Context) {

    private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    private var testAudioTrack: AudioTrack? = null
    private var testToneJob: Job? = null
    private val scope = CoroutineScope(Dispatchers.Default + SupervisorJob())

    private val _lastAudioError = MutableStateFlow<String?>(null)
    val lastAudioError: StateFlow<String?> = _lastAudioError.asStateFlow()

    fun clearError() {
        _lastAudioError.value = null
    }

    private var activeSessionId = 0L

    private fun findConnectedBluetoothOutput(preferredAddress: String? = null): AudioDeviceInfo? {
        val outputs = audioManager?.getDevices(AudioManager.GET_DEVICES_OUTPUTS) ?: return null
        val btOutputs = outputs.filter { isBluetoothOutput(it) }
        if (btOutputs.isEmpty()) return null
        if (!preferredAddress.isNullOrBlank()) {
            btOutputs.firstOrNull { it.address?.equals(preferredAddress, ignoreCase = true) == true }?.let {
                return it
            }
        }
        return btOutputs.first()
    }

    private fun isBluetoothOutput(device: AudioDeviceInfo): Boolean {
        if (device.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP) return true
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (device.type == AudioDeviceInfo.TYPE_BLE_HEADSET ||
                device.type == AudioDeviceInfo.TYPE_BLE_SPEAKER
            ) {
                return true
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (device.type == AudioDeviceInfo.TYPE_BLE_BROADCAST) {
                return true
            }
        }
        return false
    }

    /**
     * Synthesizes real stereo 48kHz 16-bit PCM channel diagnostic audio and routes it
     * STRICTLY to a connected Bluetooth audio device (A2DP / LE Audio).
     * NEVER plays through the phone's built-in speaker or earpiece.
     */
    fun playChannelTest(
        channel: SpeakerChannel,
        durationMs: Int = 1600,
        useSine: Boolean = false,
        preferredBluetoothAddress: String? = null,
        onComplete: () -> Unit = {}
    ) {
        val sessionId = ++activeSessionId
        stopTestToneInternal()

        val btDevice = findConnectedBluetoothOutput(preferredBluetoothAddress)
        if (btDevice == null) {
            _lastAudioError.value = "No Bluetooth audio device connected. Audio playback via phone speaker is disabled."
            scope.launch(Dispatchers.Main) {
                onComplete()
            }
            return
        }

        _lastAudioError.value = null

        testToneJob = scope.launch {
            try {
                val sampleRate = 48000
                val numFrames = (sampleRate * (durationMs / 1000.0)).toInt()
                val buffer = ShortArray(numFrames * 2)

                val panNorm = ((channel.defaultPan + 1.0f) * 0.5f).coerceIn(0f, 1f)
                val leftGain = cos(panNorm * PI * 0.5)
                val rightGain = sin(panNorm * PI * 0.5)

                var b0 = 0.0
                var b1 = 0.0
                var b2 = 0.0

                val subFreq = when {
                    channel == SpeakerChannel.SUBWOOFER_1 -> 64.0
                    channel == SpeakerChannel.SUBWOOFER_2 -> 54.0
                    channel == SpeakerChannel.SUBWOOFER_3 -> 46.0
                    channel == SpeakerChannel.SUBWOOFER_4 -> 40.0
                    channel.isHeight -> 1400.0
                    else -> 1000.0
                }

                for (i in 0 until numFrames) {
                    val envelope = when {
                        i < 2400 -> i / 2400.0
                        i > numFrames - 2400 -> (numFrames - i) / 2400.0
                        else -> 1.0
                    }

                    val sample = if (channel.isSub || useSine) {
                        val angle = 2.0 * PI * i * subFreq / sampleRate
                        sin(angle) * 0.72
                    } else {
                        val white = Random.nextDouble(-1.0, 1.0)
                        b0 = 0.99765 * b0 + white * 0.0990460
                        b1 = 0.96300 * b1 + white * 0.2965164
                        b2 = 0.57000 * b2 + white * 1.0526913
                        ((b0 + b1 + b2 + white * 0.1848) * 0.14).coerceIn(-0.95, 0.95)
                    }

                    val scaled = sample * envelope * Short.MAX_VALUE
                    buffer[i * 2] = (scaled * leftGain).toInt()
                        .coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
                    buffer[i * 2 + 1] = (scaled * rightGain).toInt()
                        .coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
                }

                // Re-verify Bluetooth device is still connected right before creating AudioTrack
                val activeBt = findConnectedBluetoothOutput(preferredBluetoothAddress)
                if (activeBt == null) {
                    _lastAudioError.value = "Bluetooth device disconnected — playback cancelled to prevent phone speaker output."
                    return@launch
                }

                val audioAttributes = AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build()

                val audioFormat = AudioFormat.Builder()
                    .setSampleRate(sampleRate)
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_STEREO)
                    .build()

                val track = runCatching {
                    AudioTrack.Builder()
                        .setAudioAttributes(audioAttributes)
                        .setAudioFormat(audioFormat)
                        .setBufferSizeInBytes(buffer.size * 2)
                        .setTransferMode(AudioTrack.MODE_STATIC)
                        .build()
                }.getOrNull() ?: return@launch

                // Force AudioTrack to route strictly to the Bluetooth output device — never phone speaker
                val boundToBluetooth = track.setPreferredDevice(activeBt)
                if (!boundToBluetooth) {
                    runCatching { track.release() }
                    _lastAudioError.value = "Could not bind audio output exclusively to Bluetooth device."
                    return@launch
                }

                testAudioTrack = track
                track.write(buffer, 0, buffer.size)
                track.play()

                // Poll periodically so if Bluetooth disconnects mid-tone, we kill playback instantly
                val stepMs = 150L
                var elapsed = 0L
                while (isActive && elapsed < durationMs) {
                    delay(stepMs)
                    elapsed += stepMs
                    if (findConnectedBluetoothOutput(preferredBluetoothAddress) == null) {
                        _lastAudioError.value = "Bluetooth device disconnected — stopped test tone."
                        break
                    }
                }
            } finally {
                releaseTrackOnly()
                if (activeSessionId == sessionId) {
                    withContext(NonCancellable + Dispatchers.Main) {
                        onComplete()
                    }
                }
            }
        }
    }

    fun stopTestTone() {
        stopTestToneInternal()
    }

    private fun stopTestToneInternal() {
        testToneJob?.cancel()
        testToneJob = null
        releaseTrackOnly()
    }

    private fun releaseTrackOnly() {
        val track = testAudioTrack
        testAudioTrack = null
        try {
            track?.pause()
            track?.flush()
            track?.stop()
            track?.release()
        } catch (_: Exception) {
        }
    }
}
