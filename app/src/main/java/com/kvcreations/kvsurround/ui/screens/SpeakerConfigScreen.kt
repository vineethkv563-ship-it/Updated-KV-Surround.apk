package com.kvcreations.kvsurround.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Delete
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
import com.kvcreations.kvsurround.data.database.*
import com.kvcreations.kvsurround.ui.theme.*
import kotlinx.coroutines.launch
import java.util.Locale

@Composable
fun SpeakerConfigScreen(speakerId: String, onBack: () -> Unit) {
    val context = LocalContext.current
    val app = context.applicationContext as KVSurroundApplication
    val scope = rememberCoroutineScope()
    val hasConnectedBt by app.bluetoothService.hasConnectedBluetoothAudio.collectAsState()

    var loadedSpeaker by remember { mutableStateOf<SpeakerEntity?>(null) }
    var speakerName by remember { mutableStateOf("") }
    var btMode by remember { mutableStateOf(BtSpeakerChannelMode.SYSTEM_2_1) }
    var assignedChannels by remember { mutableStateOf(listOf(SpeakerChannel.FRONT_LEFT)) }
    var subGainDb by remember { mutableFloatStateOf(3.0f) }
    var gainDb by remember { mutableFloatStateOf(0.0f) }
    var distanceMeters by remember { mutableFloatStateOf(2.4f) }
    var delayMs by remember { mutableFloatStateOf(0f) }
    var orientationDegrees by remember { mutableFloatStateOf(30f) }

    LaunchedEffect(speakerId) {
        val spk = app.speakerRepository.getSpeakerById(speakerId)
        if (spk != null) {
            loadedSpeaker = spk
            speakerName = spk.name
            btMode = spk.btChannelMode
            assignedChannels = spk.assignedChannels
            subGainDb = spk.subGainDb
            gainDb = spk.gainDb
            distanceMeters = spk.distanceMeters
            delayMs = spk.delayMs.toFloat()
            orientationDegrees = spk.orientationDegrees.toFloat()
        }
    }

    val hasSub = btMode == BtSpeakerChannelMode.SYSTEM_2_1 || assignedChannels.any { it.isSub }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = Color.White)
            }
            Text(text = "AMPLIFIER CONFIGURATION", style = MaterialTheme.typography.titleMedium)
            IconButton(
                onClick = {
                    loadedSpeaker?.let { spk ->
                        scope.launch {
                            app.speakerRepository.deleteSpeaker(spk)
                            onBack()
                        }
                    }
                }
            ) {
                Icon(Icons.Default.Delete, contentDescription = "Remove", tint = RedMute)
            }
        }

        OutlinedTextField(
            value = speakerName,
            onValueChange = { speakerName = it },
            label = { Text("Bluetooth Amplifier / Speaker Name") },
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = CyanAccent,
                unfocusedBorderColor = CardBorder,
                focusedTextColor = Color.White,
                unfocusedTextColor = Color.White
            ),
            modifier = Modifier.fillMaxWidth()
        )

        // Hardware Type (2.1 / Double L+R / Single 1.0)
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = CardBackground),
            border = BorderStroke(1.dp, CardBorder)
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(text = "HARDWARE CHANNEL MODE", style = MaterialTheme.typography.labelSmall, color = CyanAccent)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    BtSpeakerChannelMode.entries.forEach { mode ->
                        val active = btMode == mode
                        Button(
                            onClick = {
                                btMode = mode
                                assignedChannels = ChannelGroupPresets.optionsFor(mode).first().channels
                            },
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = if (active) AmberAccent else SurfaceDark
                            ),
                            shape = RoundedCornerShape(8.dp),
                            contentPadding = PaddingValues(4.dp)
                        ) {
                            Text(mode.shortLabel, color = if (active) Color.Black else TextPrimary, style = MaterialTheme.typography.labelSmall, maxLines = 1)
                        }
                    }
                }

                Text(text = "ASSIGNED CHANNELS: ${SpeakerChannel.formatList(assignedChannels)}", style = MaterialTheme.typography.labelSmall, color = AmberSoft)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    ChannelGroupPresets.optionsFor(btMode).forEach { opt ->
                        val active = assignedChannels == opt.channels
                        FilterChip(
                            selected = active,
                            onClick = { assignedChannels = opt.channels },
                            label = { Text(opt.label, style = MaterialTheme.typography.labelSmall, color = if (active) Color.Black else TextPrimary) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = CyanAccent,
                                containerColor = SurfaceDark
                            )
                        )
                    }
                }
            }
        }

        // Sub Bass Drive Slider (if 2.1 or Sub)
        if (hasSub) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = CardBackground),
                border = BorderStroke(1.dp, CardBorder)
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Text(
                        text = "SUBWOOFER LFE DRIVE: ${if (subGainDb >= 0) "+" else ""}${String.format(Locale.US, "%.1f", subGainDb)} dB",
                        style = MaterialTheme.typography.labelSmall,
                        color = AmberAccent
                    )
                    Slider(
                        value = subGainDb,
                        onValueChange = { subGainDb = it },
                        valueRange = -6f..12f,
                        colors = SliderDefaults.colors(thumbColor = AmberAccent, activeTrackColor = AmberAccent)
                    )
                }
            }
        }

        // Gain Trim
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = CardBackground),
            border = BorderStroke(1.dp, CardBorder)
        ) {
            Column(modifier = Modifier.padding(14.dp)) {
                Text(
                    text = "CHANNEL GAIN TRIM: ${if (gainDb >= 0) "+" else ""}${String.format(Locale.US, "%.1f", gainDb)} dB",
                    style = MaterialTheme.typography.labelSmall
                )
                Slider(
                    value = gainDb,
                    onValueChange = { gainDb = it },
                    valueRange = -12f..12f,
                    colors = SliderDefaults.colors(thumbColor = CyanAccent, activeTrackColor = CyanAccent)
                )
            }
        }

        // Distance, Delay & Toe-In Sliders
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = CardBackground),
            border = BorderStroke(1.dp, CardBorder)
        ) {
            Column(modifier = Modifier.padding(14.dp)) {
                Text(text = "DISTANCE FROM SWEET SPOT: ${String.format(Locale.US, "%.2f", distanceMeters)} m", style = MaterialTheme.typography.labelSmall)
                Slider(
                    value = distanceMeters,
                    onValueChange = {
                        distanceMeters = it
                        delayMs = ((it - 1.5f).coerceAtLeast(0f) * 2.91f)
                    },
                    valueRange = 0.5f..5.0f,
                    colors = SliderDefaults.colors(thumbColor = CyanAccent, activeTrackColor = CyanAccent)
                )
                Spacer(modifier = Modifier.height(6.dp))
                Text(text = "ACOUSTIC DELAY OFFSET: ${delayMs.toInt()} ms", style = MaterialTheme.typography.labelSmall, color = AmberSoft)
                Slider(
                    value = delayMs,
                    onValueChange = { delayMs = it },
                    valueRange = 0f..50f,
                    colors = SliderDefaults.colors(thumbColor = AmberAccent, activeTrackColor = AmberAccent)
                )
                Spacer(modifier = Modifier.height(6.dp))
                Text(text = "ORIENTATION / TOE-IN ANGLE: ${orientationDegrees.toInt()}°", style = MaterialTheme.typography.labelSmall, color = CyanAccent)
                Slider(
                    value = orientationDegrees,
                    onValueChange = { orientationDegrees = it },
                    valueRange = 0f..180f,
                    colors = SliderDefaults.colors(thumbColor = CyanAccent, activeTrackColor = CyanAccent)
                )
            }
        }

        // Per-Channel Bluetooth-Only Test Tones
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            assignedChannels.forEach { ch ->
                OutlinedButton(
                    enabled = hasConnectedBt,
                    onClick = {
                        app.audioEngineService.playChannelTest(
                            channel = ch,
                            preferredBluetoothAddress = loadedSpeaker?.id
                        )
                    },
                    modifier = Modifier.weight(1f),
                    border = BorderStroke(
                        1.dp,
                        if (!hasConnectedBt) CardBorder else if (ch.isSub) AmberAccent else CyanAccent
                    ),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Icon(
                        Icons.Default.VolumeUp,
                        contentDescription = "Test",
                        tint = if (!hasConnectedBt) TextMuted else if (ch.isSub) AmberAccent else CyanAccent,
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(modifier = Modifier.width(4.dp))
                    Text(
                        ch.shortCode,
                        color = if (!hasConnectedBt) TextMuted else if (ch.isSub) AmberAccent else CyanAccent,
                        style = MaterialTheme.typography.labelSmall
                    )
                }
            }
        }

        Button(
            onClick = {
                loadedSpeaker?.let { spk ->
                    scope.launch {
                        app.speakerRepository.updateSpeaker(
                            spk.copy(
                                name = speakerName.ifBlank { spk.name },
                                btChannelMode = btMode,
                                channel = assignedChannels.first(),
                                assignedChannels = assignedChannels,
                                subGainDb = subGainDb,
                                gainDb = gainDb,
                                distanceMeters = distanceMeters,
                                delayMs = delayMs.toInt(),
                                orientationDegrees = orientationDegrees.toInt()
                            )
                        )
                        onBack()
                    }
                } ?: onBack()
            },
            modifier = Modifier.fillMaxWidth(),
            colors = ButtonDefaults.buttonColors(containerColor = CyanAccent),
            shape = RoundedCornerShape(10.dp)
        ) {
            Text("SAVE AMPLIFIER CONFIG", color = Color.Black, fontWeight = FontWeight.Bold)
        }
    }
}
