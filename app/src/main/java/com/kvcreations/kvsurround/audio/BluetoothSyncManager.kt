package com.kvcreations.kvsurround.audio

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class SpeakerSyncStatus(
    val speakerId: String,
    val speakerName: String,
    val measuredLatencyMs: Int,
    val autoCompensationMs: Int,
    val manualOffsetMs: Int,
    val totalBufferDelayMs: Int,
    val underrunCount: Int,
    val isConnected: Boolean
)

data class EngineDiagnosticEvent(
    val timestamp: String,
    val stage: String,
    val level: String,
    val message: String
)

/**
 * Circular stereo PCM delay buffer used to align faster Bluetooth speakers
 * to the slowest connected endpoint (e.g., adding +120 ms buffer to Front Left
 * when Rear Right has +120 ms higher wireless latency).
 */
class StereoDelayLine(private val sampleRate: Int, maxDelayMs: Int = 400) {
    private val capacityFrames = ((sampleRate * maxDelayMs) / 1000).coerceAtLeast(1)
    private val bufL = FloatArray(capacityFrames)
    private val bufR = FloatArray(capacityFrames)
    private var writeIdx = 0

    @Volatile
    private var delayFrames = 0

    fun setDelayMs(delayMs: Int) {
        val clamped = delayMs.coerceIn(0, (capacityFrames * 1000) / sampleRate - 1)
        delayFrames = (sampleRate * clamped) / 1000
    }

    fun processInPlace(inL: Float, inR: Float, outPair: FloatArray) {
        bufL[writeIdx] = inL
        bufR[writeIdx] = inR
        val d = delayFrames
        if (d <= 0) {
            outPair[0] = inL
            outPair[1] = inR
        } else {
            var readIdx = writeIdx - d
            if (readIdx < 0) readIdx += capacityFrames
            outPair[0] = bufL[readIdx]
            outPair[1] = bufR[readIdx]
        }
        writeIdx++
        if (writeIdx >= capacityFrames) writeIdx = 0
    }
}

/**
 * Manages multi-Bluetooth speaker latency alignment, manual millisecond delay trims,
 * underrun telemetry, and diagnostic logs.
 */
class BluetoothSyncManager {
    private val _syncStatuses = MutableStateFlow<List<SpeakerSyncStatus>>(emptyList())
    val syncStatuses: StateFlow<List<SpeakerSyncStatus>> = _syncStatuses.asStateFlow()

    private val _diagnosticLogs = MutableStateFlow<List<EngineDiagnosticEvent>>(emptyList())
    val diagnosticLogs: StateFlow<List<EngineDiagnosticEvent>> = _diagnosticLogs.asStateFlow()

    private val measuredLatencyById = mutableMapOf<String, Int>()
    private val manualOffsetById = mutableMapOf<String, Int>()
    private val underrunsById = mutableMapOf<String, Int>()

    private val timeFmt = SimpleDateFormat("HH:mm:ss", Locale.US)

    fun log(stage: String, level: String, message: String) {
        val entry = EngineDiagnosticEvent(
            timestamp = timeFmt.format(Date()),
            stage = stage,
            level = level,
            message = message
        )
        _diagnosticLogs.value = (listOf(entry) + _diagnosticLogs.value).take(120)
    }

    fun clearLogs() {
        _diagnosticLogs.value = emptyList()
    }

    fun setMeasuredLatency(speakerId: String, latencyMs: Int) {
        measuredLatencyById[speakerId] = latencyMs.coerceIn(0, 350)
    }

    fun setManualOffset(speakerId: String, offsetMs: Int) {
        manualOffsetById[speakerId] = offsetMs.coerceIn(-50, 200)
    }

    fun recordUnderrunCount(speakerId: String, count: Int) {
        underrunsById[speakerId] = count
    }

    fun recomputeAlignments(connectedSpeakers: List<Pair<String, String>>): Map<String, Int> {
        if (connectedSpeakers.isEmpty()) {
            _syncStatuses.value = emptyList()
            return emptyMap()
        }

        val maxLat = connectedSpeakers.maxOf { (id, _) -> measuredLatencyById[id] ?: 48 }
        val delayMap = mutableMapOf<String, Int>()
        val statuses = connectedSpeakers.map { (id, name) ->
            val measured = measuredLatencyById[id] ?: 48
            val autoComp = (maxLat - measured).coerceAtLeast(0)
            val manual = manualOffsetById[id] ?: 0
            val total = (autoComp + manual).coerceAtLeast(0)
            delayMap[id] = total
            SpeakerSyncStatus(
                speakerId = id,
                speakerName = name,
                measuredLatencyMs = measured,
                autoCompensationMs = autoComp,
                manualOffsetMs = manual,
                totalBufferDelayMs = total,
                underrunCount = underrunsById[id] ?: 0,
                isConnected = true
            )
        }
        _syncStatuses.value = statuses
        log("BT Sync", "INFO", "Aligned ${connectedSpeakers.size} Bluetooth speakers to ${maxLat}ms sync ceiling.")
        return delayMap
    }
}
