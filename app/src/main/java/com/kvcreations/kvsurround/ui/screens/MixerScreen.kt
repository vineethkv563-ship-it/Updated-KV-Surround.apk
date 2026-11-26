package com.kvcreations.kvsurround.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.GraphicEq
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
import com.kvcreations.kvsurround.data.database.computeTopologySummary
import com.kvcreations.kvsurround.ui.theme.*
import java.util.Locale

@Composable
fun MixerScreen() {
    val context = LocalContext.current
    val app = context.applicationContext as KVSurroundApplication
    val speakers by app.speakerRepository.allSpeakers.collectAsState(initial = emptyList())
    val hasConnectedBt by app.bluetoothService.hasConnectedBluetoothAudio.collectAsState()
    val audioError by app.audioEngineService.lastAudioError.collectAsState()
    val topology = remember(speakers) { computeTopologySummary(speakers) }

    val eqValues by app.surroundMatrixDecoder.eqBands.collectAsState()
    val crossoverHz by app.surroundMatrixDecoder.crossoverHz.collectAsState()
    val dspEnabled by app.surroundMatrixDecoder.dspEnabled.collectAsState()
    val eqLabels = listOf("60Hz Sub", "250Hz Bass", "1kHz Vocal", "4kHz Pres", "12kHz Treble")
    var activeChannel by remember { mutableStateOf<SpeakerChannel?>(null) }

    LaunchedEffect(hasConnectedBt) {
        if (!hasConnectedBt) {
            app.audioEngineService.stopTestTone()
            activeChannel = null
        }
    }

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
            Column {
                Text(text = "DSP MIXER & DIAGNOSTICS", style = MaterialTheme.typography.headlineMedium)
                Text(
                    text = when {
                        !hasConnectedBt -> "NO BLUETOOTH CONNECTED • AUDIO OUTPUT LOCKED"
                        !dspEnabled -> "${topology.notation} BLUETOOTH • DSP BYPASSED"
                        else -> "${topology.notation} BLUETOOTH • CROSSOVER ${crossoverHz}Hz"
                    },
                    style = MaterialTheme.typography.labelSmall,
                    color = if (hasConnectedBt && dspEnabled) CyanAccent else TextMuted
                )
            }
            Icon(Icons.Default.GraphicEq, contentDescription = "Mixer", tint = AmberAccent)
        }

        if (!hasConnectedBt) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = SurfaceDark),
                border = BorderStroke(1.dp, AmberAccent),
                shape = RoundedCornerShape(14.dp)
            ) {
                Text(
                    text = audioError
                        ?: "No Bluetooth device connected. Connect a Bluetooth speaker/amplifier first — test audio will never play through your phone speaker.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = AmberSoft,
                    modifier = Modifier.padding(14.dp)
                )
            }
        }

        // 5-Band Parametric EQ (Wired Live to SurroundMatrixDecoder)
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = CardBackground),
            border = BorderStroke(1.dp, CardBorder),
            shape = RoundedCornerShape(16.dp)
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = if (dspEnabled) "5-BAND PARAMETRIC EQ (LIVE)" else "5-BAND PARAMETRIC EQ (BYPASSED)",
                        style = MaterialTheme.typography.labelSmall,
                        color = AmberSoft
                    )
                    TextButton(onClick = { app.surroundMatrixDecoder.resetEqFlat() }) {
                        Text("RESET FLAT", color = CyanAccent, style = MaterialTheme.typography.labelSmall)
                    }
                }

                eqLabels.forEachIndexed { idx, label ->
                    val bandDb = eqValues.getOrElse(idx) { 0f }
                    Column {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(text = label, style = MaterialTheme.typography.bodyMedium, color = TextPrimary)
                            Text(
                                text = "${if (bandDb >= 0) "+" else ""}${String.format(Locale.US, "%.1f", bandDb)} dB",
                                style = MaterialTheme.typography.labelSmall,
                                color = if (idx == 0) AmberAccent else CyanAccent
                            )
                        }
                        Slider(
                            value = bandDb,
                            onValueChange = { app.surroundMatrixDecoder.setEqBand(idx, it) },
                            valueRange = -12f..12f,
                            enabled = dspEnabled,
                            colors = SliderDefaults.colors(
                                thumbColor = if (idx == 0) AmberAccent else CyanAccent,
                                activeTrackColor = if (idx == 0) AmberAccent else CyanAccent
                            )
                        )
                    }
                }
            }
        }

        // Dual Subwoofer LFE Low-Pass Crossover Selector (Wired Live to SurroundMatrixDecoder)
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = CardBackground),
            border = BorderStroke(1.dp, CardBorder),
            shape = RoundedCornerShape(16.dp)
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = "DUAL SUBWOOFER CROSSOVER (SUB 1 + SUB 2)",
                    style = MaterialTheme.typography.labelSmall,
                    color = AmberSoft
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    listOf(40, 60, 80, 100, 120).forEach { hz ->
                        val active = crossoverHz == hz
                        Button(
                            onClick = { app.surroundMatrixDecoder.setCrossoverHz(hz) },
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = if (active) AmberAccent else SurfaceDark
                            ),
                            shape = RoundedCornerShape(8.dp),
                            contentPadding = PaddingValues(4.dp)
                        ) {
                            Text(
                                text = "${hz}Hz",
                                color = if (active) Color.Black else TextPrimary,
                                style = MaterialTheme.typography.labelSmall
                            )
                        }
                    }
                }
            }
        }

        // 9-Channel Live AudioTrack Diagnostics Grid
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = CardBackground),
            border = BorderStroke(1.dp, CardBorder),
            shape = RoundedCornerShape(16.dp)
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                val heightPurple = Color(0xFFC084FC)
                Text(
                    text = "${SpeakerChannel.entries.size}-CHANNEL SOUNDFIELD TEST (${topology.notation} BUS)",
                    style = MaterialTheme.typography.labelSmall,
                    color = CyanAccent
                )

                SpeakerChannel.entries.chunked(3).forEach { rowChannels ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        rowChannels.forEach { ch ->
                            val mapped = topology.channelMap[ch]
                            val isPlaying = activeChannel == ch
                            val accentColor = when {
                                ch.isSub -> AmberAccent
                                ch.isHeight -> heightPurple
                                else -> CyanAccent
                            }
                            Button(
                                enabled = hasConnectedBt,
                                onClick = {
                                    if (isPlaying) {
                                        app.audioEngineService.stopTestTone()
                                        activeChannel = null
                                    } else {
                                        activeChannel = ch
                                        app.audioEngineService.playChannelTest(ch) {
                                            if (activeChannel == ch) activeChannel = null
                                        }
                                    }
                                },
                                modifier = Modifier.weight(1f),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = when {
                                        isPlaying -> AmberAccent
                                        mapped != null -> SurfaceDark
                                        else -> BackgroundDark
                                    }
                                ),
                                border = BorderStroke(
                                    1.dp,
                                    when {
                                        isPlaying -> AmberAccent
                                        mapped != null -> accentColor
                                        else -> CardBorder
                                    }
                                ),
                                shape = RoundedCornerShape(10.dp),
                                contentPadding = PaddingValues(vertical = 10.dp, horizontal = 4.dp)
                            ) {
                                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                    Icon(
                                        Icons.Default.VolumeUp,
                                        contentDescription = ch.label,
                                        tint = if (isPlaying) Color.Black else accentColor,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Spacer(modifier = Modifier.height(4.dp))
                                    Text(
                                        text = ch.shortCode,
                                        color = if (isPlaying) Color.Black else TextPrimary,
                                        fontWeight = FontWeight.Bold,
                                        style = MaterialTheme.typography.labelSmall
                                    )
                                    Text(
                                        text = if (mapped != null) "MAPPED" else "OPEN",
                                        color = if (isPlaying) Color.Black else TextMuted,
                                        style = MaterialTheme.typography.labelSmall
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
