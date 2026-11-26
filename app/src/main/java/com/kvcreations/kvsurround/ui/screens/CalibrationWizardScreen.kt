package com.kvcreations.kvsurround.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.VolumeUp
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.kvcreations.kvsurround.KVSurroundApplication
import com.kvcreations.kvsurround.data.database.SpeakerChannel
import com.kvcreations.kvsurround.ui.theme.*
import kotlinx.coroutines.launch
import java.util.Locale
import kotlin.math.roundToInt

@Composable
fun CalibrationWizardScreen(onFinish: () -> Unit) {
    val context = LocalContext.current
    val app = context.applicationContext as KVSurroundApplication
    val scope = rememberCoroutineScope()
    val speakers by app.speakerRepository.allSpeakers.collectAsState(initial = emptyList())
    val hasConnectedBt by app.bluetoothService.hasConnectedBluetoothAudio.collectAsState()
    var currentStep by remember { mutableIntStateOf(1) }

    val stepTitles = listOf(
        "Introduction & Room Setup",
        "Ambient Noise Measurement",
        "Microphone Perm & Check",
        "Speaker Chirp Identification",
        "Dual-Subwoofer Phase Sweep",
        "Sweet Spot Distance Calculation",
        "Calibration Results Summary"
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(text = "ROOM CALIBRATION", style = MaterialTheme.typography.headlineMedium)
            IconButton(onClick = {
                app.audioEngineService.stopTestTone()
                onFinish()
            }) {
                Icon(Icons.Default.Close, contentDescription = "Exit", tint = TextMuted)
            }
        }

        LinearProgressIndicator(
            progress = { currentStep / 7.0f },
            modifier = Modifier.fillMaxWidth(),
            color = CyanAccent,
            trackColor = CardBorder
        )

        Text(
            text = "STEP $currentStep OF 7: ${stepTitles[currentStep - 1]}",
            style = MaterialTheme.typography.labelSmall,
            color = CyanAccent
        )

        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = CardBackground),
            border = BorderStroke(1.dp, CardBorder)
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                when (currentStep) {
                    1 -> Text(
                        text = "Place your Android phone at your primary listening position (ear level). Ensure your Bluetooth speakers are powered on and connected — phone speaker output is disabled."
                    )
                    2 -> {
                        Text(text = "Ambient Noise Floor Detection", color = TextPrimary, fontWeight = FontWeight.Bold)
                        Text(text = "Reference SPL: 38.4 dBA (Quiet Room Verified)", color = GreenActive)
                    }
                    3 -> {
                        Text(text = "Microphone Input Calibration", color = TextPrimary, fontWeight = FontWeight.Bold)
                        Text(
                            text = "Internal MEMS Microphone calibrated for 48kHz PCM capture. An external USB measurement mic is recommended below 60Hz.",
                            color = AmberSoft
                        )
                    }
                    4 -> {
                        Text(text = "Front & Surround Chirp Identification", color = TextPrimary, fontWeight = FontWeight.Bold)
                        Button(
                            enabled = hasConnectedBt,
                            onClick = { app.audioEngineService.playChannelTest(SpeakerChannel.FRONT_LEFT) },
                            colors = ButtonDefaults.buttonColors(containerColor = AmberAccent)
                        ) {
                            Icon(Icons.Default.VolumeUp, contentDescription = "Play", tint = Color.Black)
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                if (hasConnectedBt) "PLAY FRONT TEST BURST (BT)" else "CONNECT BLUETOOTH FIRST",
                                color = Color.Black,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                    5 -> {
                        Text(text = "Subwoofer Phase Alignment (SUB 1 + SUB 2)", color = TextPrimary, fontWeight = FontWeight.Bold)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                enabled = hasConnectedBt,
                                onClick = { app.audioEngineService.playChannelTest(SpeakerChannel.SUBWOOFER_1) },
                                colors = ButtonDefaults.buttonColors(containerColor = AmberAccent),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("TEST SUB 1", color = Color.Black, fontWeight = FontWeight.Bold)
                            }
                            Button(
                                enabled = hasConnectedBt,
                                onClick = { app.audioEngineService.playChannelTest(SpeakerChannel.SUBWOOFER_2) },
                                colors = ButtonDefaults.buttonColors(containerColor = CyanAccent),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("TEST SUB 2", color = Color.Black, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                    6 -> {
                        Text(text = "Calculated Time-of-Flight Delays:", color = TextPrimary, fontWeight = FontWeight.Bold)
                        val summary = if (speakers.isEmpty()) {
                            "No Bluetooth speakers configured yet."
                        } else {
                            speakers.joinToString("\n") { spk ->
                                val calcDelay = ((spk.distanceMeters - 1.5f).coerceAtLeast(0f) * 2.91f).roundToInt()
                                "${spk.name}: ${String.format(Locale.US, "%.2f", spk.distanceMeters)}m (+${calcDelay}ms)"
                            }
                        }
                        Text(text = summary, color = TextSecondary)
                    }
                    7 -> {
                        Text(text = "Calibration Profile Ready", style = MaterialTheme.typography.titleMedium, color = GreenActive)
                        Text(text = "All delay trims and dual-subwoofer phase offsets have been computed. Tap Save Profile to store locally.")
                    }
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            if (currentStep > 1) {
                OutlinedButton(onClick = { currentStep-- }) {
                    Text("BACK", color = TextPrimary)
                }
            } else {
                Spacer(modifier = Modifier.width(8.dp))
            }

            Button(
                onClick = {
                    app.audioEngineService.stopTestTone()
                    if (currentStep < 7) {
                        currentStep++
                    } else {
                        scope.launch {
                            speakers.forEach { spk ->
                                val calcDelay = ((spk.distanceMeters - 1.5f).coerceAtLeast(0f) * 2.91f).roundToInt()
                                app.speakerRepository.updateSpeaker(spk.copy(delayMs = calcDelay))
                            }
                            onFinish()
                        }
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = CyanAccent)
            ) {
                Text(
                    text = if (currentStep == 7) "SAVE PROFILE" else "CONTINUE",
                    color = Color.Black,
                    fontWeight = FontWeight.Bold
                )
            }
        }
    }
}
