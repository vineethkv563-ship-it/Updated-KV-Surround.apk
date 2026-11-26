package com.kvcreations.kvsurround.data.repository

import com.kvcreations.kvsurround.data.database.*
import kotlinx.coroutines.flow.Flow

class SpeakerRepository(private val speakerDao: SpeakerDao) {

    val allSpeakers: Flow<List<SpeakerEntity>> = speakerDao.getAllSpeakers()

    suspend fun getSpeakerById(id: String): SpeakerEntity? = speakerDao.getSpeakerById(id)

    suspend fun upsertSpeaker(speaker: SpeakerEntity) = speakerDao.insertSpeaker(speaker)

    suspend fun updateSpeaker(speaker: SpeakerEntity) = speakerDao.updateSpeaker(speaker)

    suspend fun deleteSpeaker(speaker: SpeakerEntity) = speakerDao.deleteSpeaker(speaker)

    suspend fun updateConnectionStatus(id: String, connected: Boolean) =
        speakerDao.updateConnectionStatus(id, connected)

    suspend fun clearAllAndReseed() {
        speakerDao.clearAll()
    }

    /**
     * Ensures the speaker list starts completely EMPTY before connecting a Bluetooth device,
     * and purges any legacy Phone Built-in Speaker entry so audio never routes to the phone speaker.
     */
    suspend fun seedDefaultAmplifiersIfEmpty() {
        speakerDao.getSpeakerById("PHONE:BUILTIN:SPEAKER")?.let { legacyPhone ->
            speakerDao.deleteSpeaker(legacyPhone)
        }
    }
}

class PresetRepository(private val presetDao: PresetDao) {

    val allPresets: Flow<List<AudioPresetEntity>> = presetDao.getAllPresets()

    suspend fun savePreset(preset: AudioPresetEntity) = presetDao.insertPreset(preset)

    suspend fun clearCustomPresets() = presetDao.clearCustomPresets()

    suspend fun seedDefaultPresetsIfEmpty() {
        if (presetDao.getPresetCount() > 0) return

        val defaults = listOf(
            AudioPresetEntity("cinema", "Cinema Dual-Sub", true, 0.85f, 4.5f, -1.5f, 3.0f, 1.35f, 80),
            AudioPresetEntity("audiophile", "Audiophile Flat", true, 0.80f, 0.0f, 0.0f, 0.0f, 1.00f, 60),
            AudioPresetEntity("gaming", "Gaming 3D", true, 0.85f, 3.0f, 1.5f, 4.0f, 1.60f, 80),
            AudioPresetEntity("night", "Night Watch", true, 0.65f, -4.0f, 3.5f, -1.0f, 1.05f, 100)
        )
        defaults.forEach { presetDao.insertPreset(it) }
    }
}
