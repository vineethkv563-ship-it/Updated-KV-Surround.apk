package com.kvcreations.kvsurround

import android.app.Application
import com.kvcreations.kvsurround.audio.AudioEngineService
import com.kvcreations.kvsurround.audio.SurroundMatrixDecoder
import com.kvcreations.kvsurround.bluetooth.BluetoothService
import com.kvcreations.kvsurround.data.database.KVSurroundDatabase
import com.kvcreations.kvsurround.data.repository.PresetRepository
import com.kvcreations.kvsurround.data.repository.SpeakerRepository
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

class KVSurroundApplication : Application() {
    private val applicationScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    val database by lazy { KVSurroundDatabase.getDatabase(this) }
    val speakerRepository by lazy { SpeakerRepository(database.speakerDao()) }
    val presetRepository by lazy { PresetRepository(database.presetDao()) }
    val bluetoothService by lazy { BluetoothService(this) }
    val audioEngineService by lazy { AudioEngineService(this) }
    val surroundMatrixDecoder by lazy { SurroundMatrixDecoder(this) }

    override fun onCreate() {
        super.onCreate()
        applicationScope.launch {
            speakerRepository.seedDefaultAmplifiersIfEmpty()
            presetRepository.seedDefaultPresetsIfEmpty()
        }
    }
}
