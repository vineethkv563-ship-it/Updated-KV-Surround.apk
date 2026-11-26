package com.kvcreations.kvsurround.ui.screens

import android.speech.tts.TextToSpeech
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.kvcreations.kvsurround.KVSurroundApplication
import com.kvcreations.kvsurround.audio.SurroundDecodeMode
import com.kvcreations.kvsurround.data.database.SpeakerChannel
import com.kvcreations.kvsurround.data.database.computeTopologySummary
import com.kvcreations.kvsurround.service.SurroundBackgroundService
import com.kvcreations.kvsurround.ui.theme.*
import java.util.Locale

data class AssistantChatMessage(
    val id: Long,
    val isUser: Boolean,
    val text: String,
    val actionBadge: String? = null
)

@Composable
fun AssistantScreen(
    pendingVoiceTranscript: String?,
    onConsumeVoiceTranscript: () -> Unit,
    onLaunchVoiceRecognition: () -> Unit,
    onRequestEnableBluetooth: () -> Unit,
    onStartLiveSurroundCapture: () -> Unit,
    onStopLiveSurroundCapture: () -> Unit
) {
    val context = LocalContext.current
    val app = context.applicationContext as KVSurroundApplication
    val speakers by app.speakerRepository.allSpeakers.collectAsState(initial = emptyList())
    val isBluetoothEnabled by app.bluetoothService.isBluetoothEnabled.collectAsState()
    val hasConnectedBt by app.bluetoothService.hasConnectedBluetoothAudio.collectAsState()
    val isLiveCapturing by SurroundBackgroundService.isLiveSurroundCapturing.collectAsState()
    val masterVolume by app.surroundMatrixDecoder.masterVolume.collectAsState()
    val isMuted by app.surroundMatrixDecoder.isMuted.collectAsState()
    val decodeMode by app.surroundMatrixDecoder.decodeMode.collectAsState()
    val topology = remember(speakers) { computeTopologySummary(speakers) }

    var inputText by remember { mutableStateOf("") }
    var voiceRepliesEnabled by remember { mutableStateOf(true) }
    var ttsReady by remember { mutableStateOf(false) }

    val tts = remember {
        var engine: TextToSpeech? = null
        engine = TextToSpeech(context.applicationContext) { status ->
            if (status == TextToSpeech.SUCCESS) {
                engine?.language = Locale.US
                ttsReady = true
            }
        }
        engine
    }

    LaunchedEffect(hasConnectedBt) {
        if (!hasConnectedBt) {
            tts.stop()
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            tts.stop()
            tts.shutdown()
        }
    }

    var nextMsgId by remember { mutableLongStateOf(2L) }
    val messages = remember {
        mutableStateListOf(
            AssistantChatMessage(
                id = 1L,
                isUser = false,
                text = "KV Surround AI Chat & Voice Assistant ready. Phone speaker audio is disabled — connect a Bluetooth speaker to enable spoken replies and surround playback."
            )
        )
    }
    val listState = rememberLazyListState()

    fun speak(text: String) {
        // Strictly block TTS when no Bluetooth audio output is connected so phone speaker never plays
        if (voiceRepliesEnabled && ttsReady && hasConnectedBt) {
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "kv_ai_${System.currentTimeMillis()}")
        }
    }

    fun handleCommand(raw: String) {
        val query = raw.trim()
        if (query.isEmpty()) return

        messages.add(AssistantChatMessage(nextMsgId++, isUser = true, text = query))
        val lower = query.lowercase(Locale.US)

        val (reply, badge) = when {
            lower.contains("bluetooth") && (lower.contains("on") || lower.contains("enable") || lower.contains("turn")) -> {
                onRequestEnableBluetooth()
                Pair(
                    if (isBluetoothEnabled) "Bluetooth is already turned ON and scanning for your surround speakers."
                    else "Opening Android's Bluetooth permission prompt so you can turn Bluetooth ON right now.",
                    "BLUETOOTH ENABLE REQUEST"
                )
            }
            lower.contains("youtube") || lower.contains("start surround") || lower.contains("dolby") && lower.contains("start") -> {
                if (!hasConnectedBt) {
                    Pair(
                        "No Bluetooth device is connected yet. Connect a Bluetooth speaker first — audio will never play through your phone speaker.",
                        "BLUETOOTH REQUIRED"
                    )
                } else {
                    onStartLiveSurroundCapture()
                    Pair(
                        "Launching live 5.1/7.1 Bluetooth-only surround separation! Approve audio capture to route decoded stems exclusively to your connected Bluetooth speakers.",
                        "LIVE 5.1/7.1 CAPTURE"
                    )
                }
            }
            lower.contains("stop surround") || lower.contains("stop capture") -> {
                onStopLiveSurroundCapture()
                Pair("Stopped live background surround capture.", "CAPTURE STOPPED")
            }
            lower.contains("vocal") || lower.contains("dialogue") || lower.contains("center") -> {
                app.surroundMatrixDecoder.setDecodeMode(SurroundDecodeMode.VOCAL_SEPARATE)
                Pair(
                    "Switched DSP matrix to Vocal Center + Rear Stage mode on your connected Bluetooth speakers.",
                    "MODE: VOCAL CENTER"
                )
            }
            lower.contains("concert") || lower.contains("hall") || lower.contains("music") -> {
                app.surroundMatrixDecoder.setDecodeMode(SurroundDecodeMode.CONCERT_HALL)
                Pair(
                    "Switched DSP matrix to 3D Music Hall mode with wider rear surround ambience and balanced subwoofer punch.",
                    "MODE: 3D HALL"
                )
            }
            lower.contains("movie") || lower.contains("cinema") || lower.contains("dolby") -> {
                app.surroundMatrixDecoder.setDecodeMode(SurroundDecodeMode.DOLBY_CINEMA)
                Pair(
                    "Switched DSP matrix to Dolby 5.1/7.1 Movie mode with full sub-90 Hz LFE punch and decorrelated rear surround separation.",
                    "MODE: DOLBY 5.1/7.1"
                )
            }
            lower.contains("unmute") -> {
                app.surroundMatrixDecoder.setMasterGain(masterVolume.coerceAtLeast(0.65f), false)
                Pair("Bluetooth audio unmuted at ${(masterVolume.coerceAtLeast(0.65f) * 100).toInt()}% master gain.", "UNMUTED")
            }
            lower.contains("mute") || lower.contains("silence") -> {
                app.surroundMatrixDecoder.setMasterGain(masterVolume, true)
                Pair("Master audio muted across all Bluetooth surround endpoints.", "MUTED")
            }
            lower.contains("volume up") || lower.contains("louder") || lower.contains("increase volume") -> {
                val next = (masterVolume + 0.15f).coerceAtMost(1.0f)
                app.surroundMatrixDecoder.setMasterGain(next, false)
                Pair("Raised master Bluetooth surround gain to ${(next * 100).toInt()}%.", "GAIN ${(next * 100).toInt()}%")
            }
            lower.contains("volume down") || lower.contains("quieter") || lower.contains("lower volume") -> {
                val next = (masterVolume - 0.15f).coerceAtLeast(0.10f)
                app.surroundMatrixDecoder.setMasterGain(next, false)
                Pair("Lowered master Bluetooth surround gain to ${(next * 100).toInt()}%.", "GAIN ${(next * 100).toInt()}%")
            }
            lower.contains("status") || lower.contains("topology") || lower.contains("how many") -> {
                val btLabel = if (isBluetoothEnabled) "ON" else "OFF"
                val liveLabel = if (isLiveCapturing) "LIVE capturing media" else "standby"
                val activeList = speakers.filter { it.isConnected }
                    .joinToString(", ") { "${it.name} (${SpeakerChannel.formatList(it.assignedChannels)})" }
                    .ifBlank { "None (connect a Bluetooth device first)" }
                Pair(
                    "Active layout is ${topology.notation}. Bluetooth is $btLabel, DSP mode is ${decodeMode.label}, and capture is $liveLabel. Connected: $activeList.",
                    "TOPOLOGY ${topology.notation}"
                )
            }
            lower.contains("bass boost") || lower.contains("more bass") -> {
                app.surroundMatrixDecoder.setDspEnabled(true)
                app.surroundMatrixDecoder.setEqBand(0, 5.5f)
                app.surroundMatrixDecoder.setEqBand(1, 2.5f)
                Pair("Applied Bass Boost EQ (+5.5 dB at 60 Hz, +2.5 dB at 250 Hz) to your live Bluetooth surround output.", "EQ: BASS BOOST")
            }
            lower.contains("flat eq") || lower.contains("reset eq") -> {
                app.surroundMatrixDecoder.resetEqFlat()
                Pair("Reset all 5 parametric EQ bands to 0.0 dB flat.", "EQ: FLAT")
            }
            lower.contains("crossover") -> {
                val targetHz = when {
                    lower.contains("120") -> 120
                    lower.contains("100") -> 100
                    lower.contains("60") -> 60
                    lower.contains("40") -> 40
                    else -> 80
                }
                app.surroundMatrixDecoder.setCrossoverHz(targetHz)
                Pair("Updated subwoofer LFE crossover frequency to ${targetHz} Hz.", "LFE ${targetHz}Hz")
            }
            lower.contains("dsp off") || lower.contains("bypass dsp") -> {
                app.surroundMatrixDecoder.setDspEnabled(false)
                Pair("DSP surround matrix & EQ bypassed (direct Bluetooth stereo passthrough).", "DSP BYPASSED")
            }
            lower.contains("dsp on") || lower.contains("enable dsp") -> {
                app.surroundMatrixDecoder.setDspEnabled(true)
                Pair("DSP surround matrix & 5-band parametric EQ enabled.", "DSP ACTIVE")
            }
            lower.contains("place") || lower.contains("position") || lower.contains("room") -> {
                Pair(
                    "Place your Front Bluetooth Amplifier (FL+FR+SUB 1) at ±30° front corners, Surround Amplifier (SL+SR+SUB 2) to your left and right at ±95°, and Back Amplifier (BL+BR) behind you at ±135°. You can drag every connected speaker dot on the Home Room Radar.",
                    "PLACEMENT GUIDE"
                )
            }
            else -> {
                Pair(
                    "I'm monitoring your Bluetooth surround system (${decodeMode.label}). Try saying 'Turn on Bluetooth', 'Start YouTube surround', 'Vocal Center mode', 'Bass boost EQ', 'Crossover 80Hz', 'Volume up', or 'System status'.",
                    null
                )
            }
        }

        messages.add(
            AssistantChatMessage(
                id = nextMsgId++,
                isUser = false,
                text = reply,
                actionBadge = badge
            )
        )
        speak(reply)
    }

    LaunchedEffect(pendingVoiceTranscript) {
        if (!pendingVoiceTranscript.isNullOrBlank()) {
            handleCommand(pendingVoiceTranscript)
            onConsumeVoiceTranscript()
        }
    }

    LaunchedEffect(messages.size) {
        if (messages.isNotEmpty()) {
            listState.animateScrollToItem(messages.size - 1)
        }
    }

    val quickChips = listOf(
        "Turn on Bluetooth",
        "Start YouTube surround",
        "Vocal Center mode",
        "Bass boost EQ",
        "Reset EQ flat",
        "Volume up",
        "System status"
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(text = "AI VOICE & CHAT", style = MaterialTheme.typography.headlineMedium)
                Text(
                    text = "${topology.notation} SURROUND ASSISTANT • ${decodeMode.label.uppercase()}",
                    style = MaterialTheme.typography.labelSmall,
                    color = CyanAccent
                )
            }
            OutlinedButton(
                onClick = {
                    voiceRepliesEnabled = !voiceRepliesEnabled
                    if (!voiceRepliesEnabled) tts.stop()
                },
                border = BorderStroke(1.dp, if (voiceRepliesEnabled) CyanAccent else CardBorder),
                shape = RoundedCornerShape(8.dp),
                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
            ) {
                Icon(
                    if (voiceRepliesEnabled) Icons.Default.VolumeUp else Icons.Default.VolumeOff,
                    contentDescription = "Voice replies",
                    tint = if (voiceRepliesEnabled) CyanAccent else TextMuted,
                    modifier = Modifier.size(16.dp)
                )
                Spacer(modifier = Modifier.width(4.dp))
                Text(
                    if (voiceRepliesEnabled) "SPEAK ON" else "MUTED",
                    color = if (voiceRepliesEnabled) CyanAccent else TextMuted,
                    style = MaterialTheme.typography.labelSmall
                )
            }
        }

        // Messages List
        LazyColumn(
            state = listState,
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            items(messages, key = { it.id }) { msg ->
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalAlignment = if (msg.isUser) Alignment.End else Alignment.Start
                ) {
                    Box(
                        modifier = Modifier
                            .widthIn(max = 310.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .background(if (msg.isUser) AmberAccent else CardBackground)
                            .padding(12.dp)
                    ) {
                        Text(
                            text = msg.text,
                            style = MaterialTheme.typography.bodyMedium,
                            color = if (msg.isUser) Color.Black else TextPrimary
                        )
                    }
                    msg.actionBadge?.let { badge ->
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = "✓ $badge",
                            style = MaterialTheme.typography.labelSmall,
                            color = CyanAccent
                        )
                    }
                }
            }
        }

        // Quick Command Chips
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            quickChips.forEach { cmd ->
                SuggestionChip(
                    onClick = { handleCommand(cmd) },
                    label = {
                        Text(cmd, style = MaterialTheme.typography.labelSmall, color = TextPrimary)
                    },
                    colors = SuggestionChipDefaults.suggestionChipColors(containerColor = SurfaceDark),
                    border = BorderStroke(1.dp, CardBorder)
                )
            }
        }

        // Voice Mic + Text Input Row
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Button(
                onClick = onLaunchVoiceRecognition,
                colors = ButtonDefaults.buttonColors(containerColor = CyanAccent),
                shape = RoundedCornerShape(12.dp),
                contentPadding = PaddingValues(12.dp)
            ) {
                Icon(Icons.Default.Mic, contentDescription = "Speak command", tint = Color.Black)
            }

            OutlinedTextField(
                value = inputText,
                onValueChange = { inputText = it },
                placeholder = { Text("Ask AI or tap mic...", color = TextMuted) },
                singleLine = true,
                modifier = Modifier.weight(1f),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = CyanAccent,
                    unfocusedBorderColor = CardBorder,
                    focusedTextColor = TextPrimary,
                    unfocusedTextColor = TextPrimary
                )
            )

            Button(
                onClick = {
                    val toSend = inputText
                    inputText = ""
                    handleCommand(toSend)
                },
                colors = ButtonDefaults.buttonColors(containerColor = AmberAccent),
                shape = RoundedCornerShape(12.dp),
                contentPadding = PaddingValues(12.dp)
            ) {
                Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send", tint = Color.Black)
            }
        }
    }
}
