package com.kvcreations.kvsurround.audio

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.os.Build
import android.os.Handler
import android.os.Looper
import com.kvcreations.kvsurround.data.database.SpeakerChannel
import com.kvcreations.kvsurround.data.database.SpeakerEntity
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

enum class SurroundDecodeMode(val label: String, val vocalExtract: Float, val rearWidth: Float, val subBoost: Float) {
    ORIGINAL_STEREO("1. Original Stereo (2.0)", vocalExtract = 0.0f, rearWidth = 0.0f, subBoost = 0.0f),
    STEREO_CENTER("2. Stereo + Center", vocalExtract = 0.85f, rearWidth = 0.0f, subBoost = 0.9f),
    MUSIC_SURROUND("3. Music Surround", vocalExtract = 0.45f, rearWidth = 1.35f, subBoost = 1.2f),
    MOVIE_SURROUND("4. Movie Surround", vocalExtract = 0.72f, rearWidth = 1.25f, subBoost = 1.35f),
    FULL_SPEAKER("5. Full Speaker Mode", vocalExtract = 0.60f, rearWidth = 1.15f, subBoost = 1.25f),
    VIRTUAL_3D("6. Virtual 3D Spatial", vocalExtract = 0.55f, rearWidth = 1.50f, subBoost = 1.20f),
    // Backwards-compatible aliases
    DOLBY_CINEMA("Movie Surround Matrix", vocalExtract = 0.72f, rearWidth = 1.25f, subBoost = 1.35f),
    VOCAL_SEPARATE("Vocal Center + Rear Stage", vocalExtract = 0.88f, rearWidth = 1.15f, subBoost = 1.15f),
    CONCERT_HALL("3D Music Hall", vocalExtract = 0.55f, rearWidth = 1.45f, subBoost = 1.25f)
}

data class ActiveAudioRouteInfo(
    val deviceId: Int,
    val deviceName: String,
    val isPhoneSpeaker: Boolean,
    val isBluetooth: Boolean,
    val assignedRoleSummary: String
)

data class SurroundMeterState(
    val frontLevel: Float = 0f,
    val centerVocalLevel: Float = 0f,
    val rearSurroundLevel: Float = 0f,
    val subLfeLevel: Float = 0f,
    val heightLevel: Float = 0f
)

/**
 * Real-time 48 kHz Dolby Pro Logic II / Mid-Side + Biquad Crossover Surround Matrix Decoder
 * and Bluetooth-Only Multi-Endpoint Android AudioTrack Router.
 *
 * STRICT ROUTING RULE:
 * - Routes EXCLUSIVELY to connected Bluetooth audio devices (TYPE_BLUETOOTH_A2DP,
 *   TYPE_BLE_HEADSET, TYPE_BLE_SPEAKER, TYPE_BLE_BROADCAST).
 * - NEVER routes or plays audio through TYPE_BUILTIN_SPEAKER (phone speaker), earpiece,
 *   or default unrouted output.
 * - When zero Bluetooth audio devices are connected, all tracks are released and output is silent.
 */
class SurroundMatrixDecoder(private val context: Context) {

    companion object {
        const val SAMPLE_RATE = 48000
        val EQ_FREQUENCIES = doubleArrayOf(60.0, 250.0, 1000.0, 4000.0, 12000.0)
        val SPECTRUM_FREQUENCIES = doubleArrayOf(
            40.0, 63.0, 100.0, 160.0, 250.0, 400.0, 630.0, 1000.0,
            1600.0, 2500.0, 4000.0, 6300.0, 8000.0, 10000.0, 12500.0, 16000.0
        )
    }

    private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager

    private val _decodeMode = MutableStateFlow(SurroundDecodeMode.DOLBY_CINEMA)
    val decodeMode: StateFlow<SurroundDecodeMode> = _decodeMode.asStateFlow()

    private val _meters = MutableStateFlow(SurroundMeterState())
    val meters: StateFlow<SurroundMeterState> = _meters.asStateFlow()

    private val _spectrumBands = MutableStateFlow(List(SPECTRUM_FREQUENCIES.size) { 0f })
    val spectrumBands: StateFlow<List<Float>> = _spectrumBands.asStateFlow()

    private val _activeRoutes = MutableStateFlow<List<ActiveAudioRouteInfo>>(emptyList())
    val activeRoutes: StateFlow<List<ActiveAudioRouteInfo>> = _activeRoutes.asStateFlow()

    private val _hasConnectedBluetoothOutput = MutableStateFlow(false)
    val hasConnectedBluetoothOutput: StateFlow<Boolean> = _hasConnectedBluetoothOutput.asStateFlow()

    private val _masterVolume = MutableStateFlow(0.85f)
    val masterVolume: StateFlow<Float> = _masterVolume.asStateFlow()

    private val _isMuted = MutableStateFlow(false)
    val isMuted: StateFlow<Boolean> = _isMuted.asStateFlow()

    private val _dspEnabled = MutableStateFlow(true)
    val dspEnabled: StateFlow<Boolean> = _dspEnabled.asStateFlow()

    private val _crossoverHz = MutableStateFlow(85)
    val crossoverHz: StateFlow<Int> = _crossoverHz.asStateFlow()

    private val _eqBands = MutableStateFlow(listOf(0f, 0f, 0f, 0f, 0f))
    val eqBands: StateFlow<List<Float>> = _eqBands.asStateFlow()

    @Volatile
    private var currentSpeakers: List<SpeakerEntity> = emptyList()

    @Volatile
    private var isDecodingActive: Boolean = false

    // Dynamic Biquad DSP filters for true frequency separation & 5-band stereo EQ
    @Volatile
    private var subLowPass = BiquadFilter.lowPass(SAMPLE_RATE, 85.0, 0.707)
    @Volatile
    private var frontHighPassL = BiquadFilter.highPass(SAMPLE_RATE, 85.0, 0.707)
    @Volatile
    private var frontHighPassR = BiquadFilter.highPass(SAMPLE_RATE, 85.0, 0.707)

    @Volatile
    private var eqFiltersL: Array<BiquadFilter> = Array(EQ_FREQUENCIES.size) { idx ->
        BiquadFilter.peakingEq(SAMPLE_RATE, EQ_FREQUENCIES[idx], 1.1, 0.0)
    }
    @Volatile
    private var eqFiltersR: Array<BiquadFilter> = Array(EQ_FREQUENCIES.size) { idx ->
        BiquadFilter.peakingEq(SAMPLE_RATE, EQ_FREQUENCIES[idx], 1.1, 0.0)
    }

    private val vocalHighPass = BiquadFilter.highPass(SAMPLE_RATE, 240.0, 0.707)
    private val vocalLowPass = BiquadFilter.lowPass(SAMPLE_RATE, 4200.0, 0.707)
    private val rearHighPassL = BiquadFilter.highPass(SAMPLE_RATE, 140.0, 0.707)
    private val rearLowPassL = BiquadFilter.lowPass(SAMPLE_RATE, 6800.0, 0.707)
    private val rearHighPassR = BiquadFilter.highPass(SAMPLE_RATE, 140.0, 0.707)
    private val rearLowPassR = BiquadFilter.lowPass(SAMPLE_RATE, 6800.0, 0.707)
    private val heightHighPass = BiquadFilter.highPass(SAMPLE_RATE, 3200.0, 0.707)

    // Precomputed Goertzel 2*cos(w) coefficients for real-time 16-band RTA spectrum
    private val goertzelCoeffs = DoubleArray(SPECTRUM_FREQUENCIES.size) { idx ->
        2.0 * cos(2.0 * PI * SPECTRUM_FREQUENCIES[idx] / SAMPLE_RATE)
    }

    // 16 ms & 22 ms circular Haas decorrelation delay buffers for Rear Surround L & R
    private val rearDelaySamplesL = (SAMPLE_RATE * 0.016).toInt()
    private val rearDelaySamplesR = (SAMPLE_RATE * 0.022).toInt()
    private val rearDelayBufL = FloatArray(rearDelaySamplesL)
    private val rearDelayBufR = FloatArray(rearDelaySamplesR)
    private var rearDelayIdxL = 0
    private var rearDelayIdxR = 0

    val syncManager = BluetoothSyncManager()
    val formatInspector = AudioFormatInspector(context)

    private data class EndpointTrack(
        val deviceInfo: AudioDeviceInfo,
        val track: AudioTrack,
        val speakerEntity: SpeakerEntity?,
        val fallbackChannels: List<SpeakerChannel>,
        val delayLine: StereoDelayLine = StereoDelayLine(SAMPLE_RATE)
    )

    private val lock = Any()
    private val endpointTracks = mutableListOf<EndpointTrack>()

    private val deviceCallback = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>?) {
            if (isDecodingActive) {
                rebuildEndpointTracks()
            } else {
                refreshBluetoothAvailability()
            }
        }

        override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>?) {
            if (isDecodingActive) {
                rebuildEndpointTracks()
            } else {
                refreshBluetoothAvailability()
            }
        }
    }

    init {
        runCatching {
            audioManager.registerAudioDeviceCallback(
                deviceCallback,
                Handler(Looper.getMainLooper())
            )
        }
        refreshBluetoothAvailability()
    }

    fun setDecodeMode(mode: SurroundDecodeMode) {
        _decodeMode.value = mode
    }

    fun setMasterGain(volume: Float, muted: Boolean) {
        _masterVolume.value = volume.coerceIn(0f, 1f)
        _isMuted.value = muted
    }

    fun setDspEnabled(enabled: Boolean) {
        _dspEnabled.value = enabled
    }

    fun setCrossoverHz(hz: Int) {
        val clamped = hz.coerceIn(40, 140)
        _crossoverHz.value = clamped
        val freq = clamped.toDouble()
        subLowPass = BiquadFilter.lowPass(SAMPLE_RATE, freq, 0.707)
        frontHighPassL = BiquadFilter.highPass(SAMPLE_RATE, freq, 0.707)
        frontHighPassR = BiquadFilter.highPass(SAMPLE_RATE, freq, 0.707)
    }

    fun setEqBand(index: Int, gainDb: Float) {
        if (index !in EQ_FREQUENCIES.indices) return
        val clamped = gainDb.coerceIn(-12f, 12f)
        val updated = _eqBands.value.toMutableList()
        updated[index] = clamped
        _eqBands.value = updated
        val nextL = eqFiltersL.copyOf()
        val nextR = eqFiltersR.copyOf()
        nextL[index] = BiquadFilter.peakingEq(SAMPLE_RATE, EQ_FREQUENCIES[index], 1.1, clamped.toDouble())
        nextR[index] = BiquadFilter.peakingEq(SAMPLE_RATE, EQ_FREQUENCIES[index], 1.1, clamped.toDouble())
        eqFiltersL = nextL
        eqFiltersR = nextR
    }

    fun resetEqFlat() {
        _eqBands.value = List(EQ_FREQUENCIES.size) { 0f }
        eqFiltersL = Array(EQ_FREQUENCIES.size) { idx ->
            BiquadFilter.peakingEq(SAMPLE_RATE, EQ_FREQUENCIES[idx], 1.1, 0.0)
        }
        eqFiltersR = Array(EQ_FREQUENCIES.size) { idx ->
            BiquadFilter.peakingEq(SAMPLE_RATE, EQ_FREQUENCIES[idx], 1.1, 0.0)
        }
    }

    fun updateSpeakerRouting(speakers: List<SpeakerEntity>) {
        currentSpeakers = speakers
        if (isDecodingActive) {
            rebuildEndpointTracks()
        }
    }

    fun refreshBluetoothAvailability(): Boolean {
        val btOutputs = getConnectedBluetoothOutputs()
        val hasBt = btOutputs.isNotEmpty()
        _hasConnectedBluetoothOutput.value = hasBt
        if (!hasBt) {
            _activeRoutes.value = emptyList()
            _meters.value = SurroundMeterState()
            _spectrumBands.value = List(SPECTRUM_FREQUENCIES.size) { 0f }
        }
        return hasBt
    }

    private fun getConnectedBluetoothOutputs(): List<AudioDeviceInfo> {
        return audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
            .filter { isBluetoothOutput(it) }
            .distinctBy { it.id }
    }

    /**
     * Allocates dedicated low-latency AudioTracks EXCLUSIVELY for connected Bluetooth audio
     * devices (A2DP / LE Audio). Phone built-in speaker and wired outputs are NEVER bound.
     * Returns true if at least one Bluetooth audio track is active.
     */
    fun rebuildEndpointTracks(): Boolean {
        synchronized(lock) {
            isDecodingActive = true
            releaseTracksLocked()

            val btOutputs = getConnectedBluetoothOutputs()
            if (btOutputs.isEmpty()) {
                _hasConnectedBluetoothOutput.value = false
                _activeRoutes.value = emptyList()
                _meters.value = SurroundMeterState()
                _spectrumBands.value = List(SPECTRUM_FREQUENCIES.size) { 0f }
                return false
            }

            val btEntities = currentSpeakers.filter {
                it.isConnected && it.id != "PHONE:BUILTIN:SPEAKER"
            }

            val newRoutesInfo = mutableListOf<ActiveAudioRouteInfo>()

            btOutputs.forEachIndexed { index, btDevice ->
                val btName = btDevice.productName?.toString()?.takeIf { it.isNotBlank() }
                    ?: "Bluetooth Speaker ${index + 1}"
                val btAddr = btDevice.address
                val matchedEntity = btEntities.firstOrNull {
                    (!btAddr.isNullOrBlank() && it.id.equals(btAddr, ignoreCase = true)) ||
                        it.name.contains(btName, ignoreCase = true)
                } ?: btEntities.getOrNull(index)

                // Smart default channel mapping across connected Bluetooth speakers:
                // Single BT speaker -> Full Front + Center + Sub
                // 2+ BT speakers -> BT #1 Front L+R+Sub1+C, BT #2 Surround L+R+Sub2, BT #3 Back L+R
                val assigned = matchedEntity?.assignedChannels?.ifEmpty { null }
                    ?: when {
                        btOutputs.size == 1 -> listOf(
                            SpeakerChannel.FRONT_LEFT,
                            SpeakerChannel.FRONT_RIGHT,
                            SpeakerChannel.CENTER,
                            SpeakerChannel.SUBWOOFER_1
                        )
                        index == 0 -> listOf(
                            SpeakerChannel.FRONT_LEFT,
                            SpeakerChannel.FRONT_RIGHT,
                            SpeakerChannel.CENTER,
                            SpeakerChannel.SUBWOOFER_1
                        )
                        index == 1 -> listOf(
                            SpeakerChannel.SURROUND_LEFT,
                            SpeakerChannel.SURROUND_RIGHT,
                            SpeakerChannel.SUBWOOFER_2
                        )
                        else -> listOf(SpeakerChannel.BACK_LEFT, SpeakerChannel.BACK_RIGHT)
                    }

                val track = createBluetoothOnlyTrack(btDevice)
                if (track != null) {
                    endpointTracks.add(
                        EndpointTrack(
                            deviceInfo = btDevice,
                            track = track,
                            speakerEntity = matchedEntity,
                            fallbackChannels = assigned
                        )
                    )
                    newRoutesInfo.add(
                        ActiveAudioRouteInfo(
                            deviceId = btDevice.id,
                            deviceName = btName,
                            isPhoneSpeaker = false,
                            isBluetooth = true,
                            assignedRoleSummary = SpeakerChannel.formatList(assigned)
                        )
                    )
                }
            }

            _activeRoutes.value = newRoutesInfo
            _hasConnectedBluetoothOutput.value = endpointTracks.isNotEmpty()

            // Recompute per-speaker latency alignment buffers across connected BT sinks
            val delayMap = syncManager.recomputeAlignments(
                endpointTracks.map { ep ->
                    val id = ep.speakerEntity?.id ?: ep.deviceInfo.id.toString()
                    val name = ep.speakerEntity?.name ?: (ep.deviceInfo.productName?.toString() ?: "BT Speaker")
                    id to name
                }
            )
            endpointTracks.forEach { ep ->
                val id = ep.speakerEntity?.id ?: ep.deviceInfo.id.toString()
                val totalDelayMs = (delayMap[id] ?: 0) + (ep.speakerEntity?.delayMs ?: 0)
                ep.delayLine.setDelayMs(totalDelayMs)
            }
            return endpointTracks.isNotEmpty()
        }
    }

    /**
     * Processes one stereo PCM 16-bit frame buffer captured from media apps,
     * applies live 5-band EQ & crossover DSP, computes 16-band real-time RTA spectrum,
     * decodes discrete 5.1/7.1 stems, and writes ONLY to connected Bluetooth AudioTracks.
     */
    fun processCapturedStereoFrame(stereoPcm: ShortArray, sampleCount: Int) {
        val frameCount = sampleCount / 2
        if (frameCount <= 0) return

        // Fast-exit with zeroed meters & spectrum if no Bluetooth audio device is connected
        synchronized(lock) {
            if (endpointTracks.isEmpty()) {
                _meters.value = SurroundMeterState()
                _spectrumBands.value = List(SPECTRUM_FREQUENCIES.size) { 0f }
                return
            }
        }

        val mode = _decodeMode.value
        val masterGain = if (_isMuted.value) 0f else _masterVolume.value
        val dspActive = _dspEnabled.value
        val activeEqL = eqFiltersL
        val activeEqR = eqFiltersR
        val activeSubLp = subLowPass
        val activeFrontHpL = frontHighPassL
        val activeFrontHpR = frontHighPassR

        val flStem = FloatArray(frameCount)
        val frStem = FloatArray(frameCount)
        val centerStem = FloatArray(frameCount)
        val slStem = FloatArray(frameCount)
        val srStem = FloatArray(frameCount)
        val blStem = FloatArray(frameCount)
        val brStem = FloatArray(frameCount)
        val subStem = FloatArray(frameCount)
        val heightStem = FloatArray(frameCount)
        val spectrumMono = FloatArray(min(frameCount, 256))

        var frontPeak = 0f
        var centerPeak = 0f
        var rearPeak = 0f
        var subPeak = 0f
        var heightPeak = 0f

        for (i in 0 until frameCount) {
            var rawL = stereoPcm[i * 2] / 32768.0f
            var rawR = stereoPcm[i * 2 + 1] / 32768.0f

            if (dspActive) {
                for (b in activeEqL.indices) {
                    rawL = activeEqL[b].process(rawL)
                    rawR = activeEqR[b].process(rawR)
                }
            }

            val mid = (rawL + rawR) * 0.5f
            if (i < spectrumMono.size) {
                spectrumMono[i] = mid * masterGain
            }

            if (!dspActive) {
                flStem[i] = rawL
                frStem[i] = rawR
                centerStem[i] = mid * 0.5f
                subStem[i] = activeSubLp.process(mid)
                slStem[i] = rawL * 0.45f
                srStem[i] = rawR * 0.45f
                blStem[i] = rawL * 0.35f
                brStem[i] = rawR * 0.35f
                heightStem[i] = 0f
                frontPeak = maxOf(frontPeak, abs(rawL), abs(rawR))
                subPeak = maxOf(subPeak, abs(subStem[i]))
                continue
            }

            val diffL = (rawL - rawR) * 0.5f
            val diffR = (rawR - rawL) * 0.5f

            val magSum = abs(rawL) + abs(rawR) + 1e-5f
            val correlation = (1.0f - (abs(rawL - rawR) / magSum)).coerceIn(0f, 1f)

            val vocalBand = vocalLowPass.process(vocalHighPass.process(mid))
            val cSample = vocalBand * (0.45f + 0.55f * correlation) * (0.75f + mode.vocalExtract * 0.65f)
            centerStem[i] = cSample

            val lfeSample = activeSubLp.process(mid) * mode.subBoost
            subStem[i] = lfeSample

            val vocalCancel = cSample * (0.42f * mode.vocalExtract)
            val flSample = activeFrontHpL.process(rawL - vocalCancel)
            val frSample = activeFrontHpR.process(rawR - vocalCancel)
            flStem[i] = flSample
            frStem[i] = frSample

            val filteredDiffL = rearLowPassL.process(rearHighPassL.process(diffL)) * mode.rearWidth
            val filteredDiffR = rearLowPassR.process(rearHighPassR.process(diffR)) * mode.rearWidth

            val delayedRearL = rearDelayBufL[rearDelayIdxL]
            rearDelayBufL[rearDelayIdxL] = filteredDiffL
            rearDelayIdxL = (rearDelayIdxL + 1) % rearDelaySamplesL

            val delayedRearR = rearDelayBufR[rearDelayIdxR]
            rearDelayBufR[rearDelayIdxR] = filteredDiffR
            rearDelayIdxR = (rearDelayIdxR + 1) % rearDelaySamplesR

            slStem[i] = delayedRearL
            srStem[i] = delayedRearR
            blStem[i] = -delayedRearR * 0.92f
            brStem[i] = -delayedRearL * 0.92f

            val hSample = heightHighPass.process((delayedRearL - delayedRearR) * 0.65f)
            heightStem[i] = hSample

            frontPeak = maxOf(frontPeak, abs(flSample), abs(frSample))
            centerPeak = maxOf(centerPeak, abs(cSample))
            rearPeak = maxOf(rearPeak, abs(delayedRearL), abs(delayedRearR))
            subPeak = maxOf(subPeak, abs(lfeSample))
            heightPeak = maxOf(heightPeak, abs(hSample))
        }

        val prev = _meters.value
        _meters.value = SurroundMeterState(
            frontLevel = (prev.frontLevel * 0.6f + min(1f, frontPeak * masterGain * 1.4f) * 0.4f),
            centerVocalLevel = (prev.centerVocalLevel * 0.6f + min(1f, centerPeak * masterGain * 1.5f) * 0.4f),
            rearSurroundLevel = (prev.rearSurroundLevel * 0.6f + min(1f, rearPeak * masterGain * 1.8f) * 0.4f),
            subLfeLevel = (prev.subLfeLevel * 0.6f + min(1f, subPeak * masterGain * 1.4f) * 0.4f),
            heightLevel = (prev.heightLevel * 0.6f + min(1f, heightPeak * masterGain * 2.0f) * 0.4f)
        )

        updateRealtimeSpectrum(spectrumMono)

        synchronized(lock) {
            if (endpointTracks.isEmpty()) return

            val anySolo = currentSpeakers.any { it.isConnected && it.isSolo }
            val outBuf = ShortArray(frameCount * 2)
            val delayedPair = FloatArray(2)

            for (ep in endpointTracks) {
                val entity = ep.speakerEntity
                val isMuted = entity?.isMuted == true || (anySolo && entity?.isSolo != true)
                val gainLinear = if (isMuted) {
                    0f
                } else {
                    val vol = entity?.volume ?: 0.90f
                    val db = entity?.gainDb ?: 0f
                    masterGain * vol * 10.0.pow(db / 20.0).toFloat()
                }
                val subLinear = 10.0.pow(((entity?.subGainDb ?: 3.0f) / 20.0)).toFloat()
                val channels = entity?.assignedChannels?.ifEmpty { ep.fallbackChannels } ?: ep.fallbackChannels

                for (i in 0 until frameCount) {
                    var outL = 0f
                    var outR = 0f

                    if (mode == SurroundDecodeMode.ORIGINAL_STEREO) {
                        // Pure original 2.0 stereo: only FL and FR receive audio
                        for (ch in channels) {
                            when (ch) {
                                SpeakerChannel.FRONT_LEFT -> outL += flStem[i]
                                SpeakerChannel.FRONT_RIGHT -> outR += frStem[i]
                                else -> {}
                            }
                        }
                    } else {
                        for (ch in channels) {
                            when (ch) {
                                SpeakerChannel.FRONT_LEFT, SpeakerChannel.FRONT_WIDE_LEFT -> outL += flStem[i]
                                SpeakerChannel.FRONT_RIGHT, SpeakerChannel.FRONT_WIDE_RIGHT -> outR += frStem[i]
                                SpeakerChannel.CENTER -> {
                                    outL += centerStem[i]
                                    outR += centerStem[i]
                                }
                                SpeakerChannel.SURROUND_LEFT -> outL += slStem[i]
                                SpeakerChannel.SURROUND_RIGHT -> outR += srStem[i]
                                SpeakerChannel.BACK_LEFT -> outL += blStem[i]
                                SpeakerChannel.BACK_RIGHT -> outR += brStem[i]
                                SpeakerChannel.TOP_FRONT_LEFT,
                                SpeakerChannel.TOP_BACK_LEFT,
                                SpeakerChannel.OVERHEAD_LEFT -> outL += heightStem[i]
                                SpeakerChannel.TOP_FRONT_RIGHT,
                                SpeakerChannel.TOP_BACK_RIGHT,
                                SpeakerChannel.OVERHEAD_RIGHT -> outR += heightStem[i]
                                SpeakerChannel.SUBWOOFER_1,
                                SpeakerChannel.SUBWOOFER_2,
                                SpeakerChannel.SUBWOOFER_3,
                                SpeakerChannel.SUBWOOFER_4 -> {
                                    val subVal = subStem[i] * subLinear * 0.72f
                                    outL += subVal
                                    outR += subVal
                                }
                            }
                        }
                    }

                    // Apply per-speaker latency alignment ring buffer before clipping & output
                    ep.delayLine.processInPlace(outL, outR, delayedPair)
                    val finalL = softClip(delayedPair[0] * gainLinear)
                    val finalR = softClip(delayedPair[1] * gainLinear)
                    outBuf[i * 2] = (finalL * 32767f).toInt().coerceIn(-32768, 32767).toShort()
                    outBuf[i * 2 + 1] = (finalR * 32767f).toInt().coerceIn(-32768, 32767).toShort()
                }

                runCatching {
                    ep.track.write(outBuf, 0, outBuf.size, AudioTrack.WRITE_NON_BLOCKING)
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                        val spkId = entity?.id ?: ep.deviceInfo.id.toString()
                        syncManager.recordUnderrunCount(spkId, ep.track.underrunCount)
                    }
                }
            }
        }
    }

    private fun updateRealtimeSpectrum(samples: FloatArray) {
        val n = samples.size
        if (n < 16) return
        val prev = _spectrumBands.value
        val next = FloatArray(SPECTRUM_FREQUENCIES.size)
        val norm = n.toDouble() * 0.35

        for (b in goertzelCoeffs.indices) {
            val coeff = goertzelCoeffs[b]
            var sPrev = 0.0
            var sPrev2 = 0.0
            for (i in 0 until n) {
                val s = samples[i] + coeff * sPrev - sPrev2
                sPrev2 = sPrev
                sPrev = s
            }
            val power = (sPrev2 * sPrev2 + sPrev * sPrev - coeff * sPrev * sPrev2).coerceAtLeast(0.0)
            val mag = (kotlin.math.sqrt(power) / norm).toFloat()
            val normalized = (mag * 1.85f).coerceIn(0f, 1f)
            val prevVal = prev.getOrElse(b) { 0f }
            next[b] = if (normalized > prevVal) {
                prevVal * 0.35f + normalized * 0.65f
            } else {
                prevVal * 0.72f + normalized * 0.28f
            }
        }
        _spectrumBands.value = next.toList()
    }

    fun release() {
        synchronized(lock) {
            isDecodingActive = false
            releaseTracksLocked()
            _activeRoutes.value = emptyList()
            _meters.value = SurroundMeterState()
            _spectrumBands.value = List(SPECTRUM_FREQUENCIES.size) { 0f }
        }
    }

    private fun releaseTracksLocked() {
        for (ep in endpointTracks) {
            runCatching {
                ep.track.pause()
                ep.track.flush()
                ep.track.stop()
                ep.track.release()
            }
        }
        endpointTracks.clear()
    }

    private fun createBluetoothOnlyTrack(device: AudioDeviceInfo): AudioTrack? {
        if (!isBluetoothOutput(device)) return null
        return runCatching {
            val minBuf = AudioTrack.getMinBufferSize(
                SAMPLE_RATE,
                AudioFormat.CHANNEL_OUT_STEREO,
                AudioFormat.ENCODING_PCM_16BIT
            ).coerceAtLeast(4096)

            val attrs = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build()

            val format = AudioFormat.Builder()
                .setSampleRate(SAMPLE_RATE)
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setChannelMask(AudioFormat.CHANNEL_OUT_STEREO)
                .build()

            val track = AudioTrack.Builder()
                .setAudioAttributes(attrs)
                .setAudioFormat(format)
                .setBufferSizeInBytes(minBuf * 2)
                .setTransferMode(AudioTrack.MODE_STREAM)
                .setPerformanceMode(AudioTrack.PERFORMANCE_MODE_LOW_LATENCY)
                .build()

            // Strictly enforce Bluetooth preferred device — abort if binding fails so phone speaker never plays
            if (!track.setPreferredDevice(device)) {
                track.release()
                return null
            }
            track.play()
            track
        }.getOrNull()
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

    private fun softClip(x: Float): Float {
        return when {
            x > 1f -> 1f - 1f / (x + 1f)
            x < -1f -> -1f + 1f / (-x + 1f)
            else -> x
        }
    }

    private class BiquadFilter(
        private val b0: Double,
        private val b1: Double,
        private val b2: Double,
        private val a1: Double,
        private val a2: Double
    ) {
        private var z1 = 0.0
        private var z2 = 0.0

        fun process(input: Float): Float {
            val x = input.toDouble()
            val y = b0 * x + z1
            z1 = b1 * x - a1 * y + z2
            z2 = b2 * x - a2 * y
            return y.toFloat()
        }

        companion object {
            fun lowPass(sampleRate: Int, freqHz: Double, q: Double): BiquadFilter {
                val w0 = 2.0 * PI * freqHz / sampleRate
                val alpha = sin(w0) / (2.0 * q)
                val cosW0 = cos(w0)
                val a0 = 1.0 + alpha
                return BiquadFilter(
                    b0 = ((1.0 - cosW0) / 2.0) / a0,
                    b1 = (1.0 - cosW0) / a0,
                    b2 = ((1.0 - cosW0) / 2.0) / a0,
                    a1 = (-2.0 * cosW0) / a0,
                    a2 = (1.0 - alpha) / a0
                )
            }

            fun highPass(sampleRate: Int, freqHz: Double, q: Double): BiquadFilter {
                val w0 = 2.0 * PI * freqHz / sampleRate
                val alpha = sin(w0) / (2.0 * q)
                val cosW0 = cos(w0)
                val a0 = 1.0 + alpha
                return BiquadFilter(
                    b0 = ((1.0 + cosW0) / 2.0) / a0,
                    b1 = -(1.0 + cosW0) / a0,
                    b2 = ((1.0 + cosW0) / 2.0) / a0,
                    a1 = (-2.0 * cosW0) / a0,
                    a2 = (1.0 - alpha) / a0
                )
            }

            fun peakingEq(sampleRate: Int, freqHz: Double, q: Double, gainDb: Double): BiquadFilter {
                val a = 10.0.pow(gainDb / 40.0)
                val w0 = 2.0 * PI * freqHz / sampleRate
                val alpha = sin(w0) / (2.0 * q)
                val cosW0 = cos(w0)
                val a0 = 1.0 + alpha / a
                return BiquadFilter(
                    b0 = (1.0 + alpha * a) / a0,
                    b1 = (-2.0 * cosW0) / a0,
                    b2 = (1.0 - alpha * a) / a0,
                    a1 = (-2.0 * cosW0) / a0,
                    a2 = (1.0 - alpha / a) / a0
                )
            }
        }
    }
}
