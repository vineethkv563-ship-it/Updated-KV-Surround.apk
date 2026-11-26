package com.kvcreations.kvsurround.ui.screens

import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.navigation.NavController
import com.kvcreations.kvsurround.KVSurroundApplication
import com.kvcreations.kvsurround.audio.SurroundDecodeMode
import com.kvcreations.kvsurround.data.database.SpeakerChannel
import com.kvcreations.kvsurround.data.database.computeTopologySummary
import com.kvcreations.kvsurround.service.SurroundBackgroundService
import com.kvcreations.kvsurround.ui.Screen
import com.kvcreations.kvsurround.ui.theme.*
import kotlinx.coroutines.launch
import kotlin.math.hypot
import kotlin.math.roundToInt

@Composable
fun HomeScreen(
    navController: NavController,
    onOpenCalibration: () -> Unit,
    onOpenSpeaker: (String) -> Unit,
    onRequestEnableBluetooth: () -> Unit,
    onStartLiveSurroundCapture: () -> Unit,
    onStopLiveSurroundCapture: () -> Unit,
    onMinimizeToBackground: () -> Unit
) {
    val context = LocalContext.current
    val app = context.applicationContext as KVSurroundApplication
    val scope = rememberCoroutineScope()
    val speakers by app.speakerRepository.allSpeakers.collectAsState(initial = emptyList())
    val isBackgroundRunning by SurroundBackgroundService.isRunning.collectAsState()
    val isLiveCapturing by SurroundBackgroundService.isLiveSurroundCapturing.collectAsState()
    val captureStatus by SurroundBackgroundService.captureStatusMessage.collectAsState()
    val isBluetoothEnabled by app.bluetoothService.isBluetoothEnabled.collectAsState()
    val connectedBtOutputs by app.bluetoothService.connectedBluetoothAudioOutputs.collectAsState()
    val hasConnectedBluetooth by app.bluetoothService.hasConnectedBluetoothAudio.collectAsState()
    val decodeMode by app.surroundMatrixDecoder.decodeMode.collectAsState()
    val meters by app.surroundMatrixDecoder.meters.collectAsState()
    val spectrumBands by app.surroundMatrixDecoder.spectrumBands.collectAsState()
    val crossoverHz by app.surroundMatrixDecoder.crossoverHz.collectAsState()
    val activeRoutes by app.surroundMatrixDecoder.activeRoutes.collectAsState()
    val masterVolume by app.surroundMatrixDecoder.masterVolume.collectAsState()
    val isMuted by app.surroundMatrixDecoder.isMuted.collectAsState()
    val topology = remember(speakers) { computeTopologySummary(speakers) }

    var radarSize by remember { mutableStateOf(IntSize.Zero) }
    var draggingChannel by remember { mutableStateOf<SpeakerChannel?>(null) }
    val localPositions = remember { mutableStateMapOf<SpeakerChannel, Pair<Float, Float>>() }

    LaunchedEffect(speakers) {
        speakers.forEach { spk ->
            spk.channelPositions.forEach { (ch, xy) ->
                if (draggingChannel != ch) {
                    localPositions[ch] = xy
                }
            }
        }
    }

    val infiniteTransition = rememberInfiniteTransition(label = "audio_meter")
    val pulseAnim by infiniteTransition.animateFloat(
        initialValue = 0.65f,
        targetValue = 1.0f,
        animationSpec = infiniteRepeatable(
            animation = tween(900, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "pulse"
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // App Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        modifier = Modifier
                            .size(10.dp)
                            .clip(CircleShape)
                            .background(
                                when {
                                    !hasConnectedBluetooth -> TextMuted
                                    isLiveCapturing -> AmberAccent
                                    isBackgroundRunning -> GreenActive
                                    else -> CyanAccent
                                }
                            )
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = "KV SURROUND",
                        style = MaterialTheme.typography.headlineMedium,
                        color = TextPrimary
                    )
                }
                Text(
                    text = if (!hasConnectedBluetooth) {
                        "WAITING FOR BLUETOOTH • PHONE SPEAKER DISABLED"
                    } else {
                        "${topology.notation} BLUETOOTH ONLY • ${connectedBtOutputs.size} BT OUTPUT${if (connectedBtOutputs.size == 1) "" else "S"}"
                    },
                    style = MaterialTheme.typography.labelSmall,
                    color = if (hasConnectedBluetooth) CyanAccent else TextMuted
                )
            }

            if (hasConnectedBluetooth) {
                Button(
                    onClick = onMinimizeToBackground,
                    colors = ButtonDefaults.buttonColors(containerColor = CardBackground),
                    border = BorderStroke(1.dp, CyanAccent),
                    shape = RoundedCornerShape(10.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                ) {
                    Icon(Icons.Default.OpenInNew, contentDescription = "Background", tint = CyanAccent, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("RUN IN BG", color = CyanAccent, style = MaterialTheme.typography.labelSmall)
                }
            }
        }

        // Bluetooth Radio Status Banner
        if (!isBluetoothEnabled) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = SurfaceDark),
                border = BorderStroke(1.dp, AmberAccent),
                shape = RoundedCornerShape(14.dp)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "BLUETOOTH IS TURNED OFF",
                            style = MaterialTheme.typography.labelSmall,
                            color = AmberAccent
                        )
                        Text(
                            text = "Turn on Bluetooth to connect your Bluetooth speakers. Phone speaker output is disabled.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = TextSecondary
                        )
                    }
                    Spacer(modifier = Modifier.width(8.dp))
                    Button(
                        onClick = onRequestEnableBluetooth,
                        colors = ButtonDefaults.buttonColors(containerColor = AmberAccent),
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Text("TURN ON", color = Color.Black, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelSmall)
                    }
                }
            }
        }

        // STRICT EMPTY STATE BEFORE BLUETOOTH CONNECTION
        if (!hasConnectedBluetooth) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = CardBackground),
                border = BorderStroke(1.dp, CardBorder),
                shape = RoundedCornerShape(18.dp)
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 24.dp, vertical = 36.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(64.dp)
                            .clip(CircleShape)
                            .background(SurfaceDark)
                            .border(1.dp, CardBorder, CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            Icons.Default.BluetoothDisabled,
                            contentDescription = "No Bluetooth Connected",
                            tint = TextMuted,
                            modifier = Modifier.size(30.dp)
                        )
                    }

                    Text(
                        text = "No Bluetooth Device Connected",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = TextPrimary,
                        textAlign = TextAlign.Center
                    )

                    Text(
                        text = "Audio output is strictly locked to Bluetooth devices and will never play through your phone speaker. Connect a Bluetooth speaker or amplifier to display your soundfield and start playback.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = TextSecondary,
                        textAlign = TextAlign.Center
                    )

                    Spacer(modifier = Modifier.height(4.dp))

                    Button(
                        onClick = { navController.navigate(Screen.Devices.route) },
                        colors = ButtonDefaults.buttonColors(containerColor = CyanAccent),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Default.BluetoothSearching, contentDescription = null, tint = Color.Black)
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = "CONNECT BLUETOOTH DEVICE",
                            color = Color.Black,
                            fontWeight = FontWeight.Bold,
                            style = MaterialTheme.typography.labelSmall
                        )
                    }
                }
            }
            return@Column
        }

        // LIVE YouTube / Dolby 5.1–7.1 Background Audio Separation Card (Bluetooth-Only)
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = CardBackground),
            border = BorderStroke(1.dp, if (isLiveCapturing) AmberAccent else CyanAccent.copy(alpha = 0.6f)),
            shape = RoundedCornerShape(16.dp)
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Column {
                    Text(
                        text = if (isLiveCapturing) "LIVE 5.1/7.1 BLUETOOTH MATRIX ACTIVE" else "BLUETOOTH SURROUND SEPARATION",
                        style = MaterialTheme.typography.labelSmall,
                        color = if (isLiveCapturing) AmberAccent else CyanAccent
                    )
                    Spacer(modifier = Modifier.height(2.dp))
                    Text(
                        text = captureStatus,
                        style = MaterialTheme.typography.bodyMedium,
                        color = TextSecondary
                    )
                }

                // Separation Mode Selector
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    SurroundDecodeMode.entries.forEach { mode ->
                        val selected = decodeMode == mode
                        Button(
                            onClick = { app.surroundMatrixDecoder.setDecodeMode(mode) },
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = if (selected) CyanAccent else SurfaceDark
                            ),
                            shape = RoundedCornerShape(8.dp),
                            contentPadding = PaddingValues(horizontal = 4.dp, vertical = 6.dp)
                        ) {
                            Text(
                                text = when (mode) {
                                    SurroundDecodeMode.DOLBY_CINEMA -> "DOLBY 5.1/7.1"
                                    SurroundDecodeMode.VOCAL_SEPARATE -> "VOCAL CENTER"
                                    SurroundDecodeMode.CONCERT_HALL -> "3D HALL"
                                },
                                color = if (selected) Color.Black else TextSecondary,
                                style = MaterialTheme.typography.labelSmall,
                                maxLines = 1
                            )
                        }
                    }
                }

                // Start / Stop Live Background Audio Separation Button
                Button(
                    onClick = {
                        if (isLiveCapturing) onStopLiveSurroundCapture()
                        else onStartLiveSurroundCapture()
                    },
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (isLiveCapturing) RedMute else AmberAccent
                    ),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Icon(
                        if (isLiveCapturing) Icons.Default.Stop else Icons.Default.SurroundSound,
                        contentDescription = null,
                        tint = if (isLiveCapturing) Color.White else Color.Black
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = if (isLiveCapturing) {
                            "STOP BLUETOOTH SURROUND PLAYBACK"
                        } else {
                            "START LIVE 5.1/7.1 ON BLUETOOTH"
                        },
                        color = if (isLiveCapturing) Color.White else Color.Black,
                        fontWeight = FontWeight.Bold,
                        style = MaterialTheme.typography.labelSmall
                    )
                }

                // Live 4-Stem Separation Meters
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    SurroundStemMeterRow("FRONT L+R (Instruments)", meters.frontLevel, CyanAccent)
                    SurroundStemMeterRow("CENTER (Vocals)", meters.centerVocalLevel, GreenActive)
                    SurroundStemMeterRow("REAR SURROUND (L-R Ambience)", meters.rearSurroundLevel, Color(0xFFC084FC))
                    SurroundStemMeterRow("SUBWOOFER LFE (< ${crossoverHz} Hz)", meters.subLfeLevel, AmberAccent)
                }

                // Real-Time 16-Band Output Frequency Spectrum Analyzer (Bluetooth Only)
                RealtimeSpectrumSection(
                    bands = spectrumBands,
                    isActive = isLiveCapturing && !isMuted
                )

                // Active Physical Bluetooth Output Routes
                val displayRoutes = if (activeRoutes.isNotEmpty()) {
                    activeRoutes.map { "${it.deviceName} → ${it.assignedRoleSummary}" }
                } else {
                    connectedBtOutputs.map { "${it.name} → Bluetooth Audio Ready" }
                }

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(SurfaceDark)
                        .padding(10.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = "ACTIVE BLUETOOTH OUTPUTS (${displayRoutes.size}) • PHONE SPEAKER OFF",
                        style = MaterialTheme.typography.labelSmall,
                        color = GreenActive
                    )
                    displayRoutes.forEach { label ->
                        Text(
                            text = "• $label",
                            style = MaterialTheme.typography.labelSmall,
                            color = TextPrimary
                        )
                    }
                }
            }
        }

        // Connected Bluetooth Amplifiers Quick Overview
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
                    Text(text = "CONFIGURED BLUETOOTH SPEAKERS", style = MaterialTheme.typography.labelSmall)
                    TextButton(onClick = { navController.navigate(Screen.Devices.route) }) {
                        Text("MANAGE / MAP", color = AmberAccent, style = MaterialTheme.typography.labelSmall)
                    }
                }

                if (speakers.isEmpty()) {
                    Text(
                        text = "Bluetooth audio is connected. Open Devices to assign 1.0 / 2.0 / 2.1 surround channel roles.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = TextSecondary
                    )
                } else {
                    speakers.forEach { spk ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(SurfaceDark)
                                .clickable { onOpenSpeaker(spk.id) }
                                .padding(12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = spk.name,
                                    style = MaterialTheme.typography.titleMedium,
                                    color = if (spk.isConnected) TextPrimary else TextMuted
                                )
                                Text(
                                    text = "${spk.btChannelMode.badge} • ${SpeakerChannel.formatList(spk.assignedChannels)}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = AmberSoft
                                )
                            }
                            Text(
                                text = if (spk.isConnected) "LOCKED" else "OFFLINE",
                                style = MaterialTheme.typography.labelSmall,
                                color = if (spk.isConnected) CyanAccent else TextMuted
                            )
                        }
                    }
                }
            }
        }

        // Master Attenuation Control
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = CardBackground),
            border = BorderStroke(1.dp, CardBorder),
            shape = RoundedCornerShape(16.dp)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(text = "MASTER GAIN (BLUETOOTH)", style = MaterialTheme.typography.labelSmall)
                    Text(
                        text = if (isMuted) "MUTED" else "${(masterVolume * 100).toInt()}%",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = if (isMuted) RedMute else AmberAccent
                    )
                }

                Spacer(modifier = Modifier.height(10.dp))

                Slider(
                    value = if (isMuted) 0f else masterVolume,
                    onValueChange = {
                        app.surroundMatrixDecoder.setMasterGain(it, false)
                    },
                    colors = SliderDefaults.colors(
                        thumbColor = AmberAccent,
                        activeTrackColor = AmberAccent,
                        inactiveTrackColor = CardBorder
                    ),
                    modifier = Modifier.fillMaxWidth()
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Button(
                        onClick = {
                            app.surroundMatrixDecoder.setMasterGain(masterVolume, !isMuted)
                        },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (isMuted) RedMute else SurfaceDark
                        ),
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Icon(
                            if (isMuted) Icons.Default.VolumeOff else Icons.Default.VolumeUp,
                            contentDescription = "Mute",
                            tint = Color.White
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(if (isMuted) "UNMUTE" else "MUTE")
                    }

                    Button(
                        onClick = onOpenCalibration,
                        colors = ButtonDefaults.buttonColors(containerColor = SurfaceDark),
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Icon(Icons.Default.Speed, contentDescription = "Calibration", tint = CyanAccent)
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("CALIBRATE", color = CyanAccent)
                    }
                }
            }
        }

        // Interactive Draggable Room Soundfield Radar (only shown when speakers are configured)
        if (speakers.isNotEmpty()) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = CardBackground),
                border = BorderStroke(1.dp, CardBorder),
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(text = "ROOM RADAR (${topology.notation})", style = MaterialTheme.typography.labelSmall)
                        TextButton(
                            onClick = {
                                localPositions.clear()
                                scope.launch {
                                    speakers.forEach { spk ->
                                        app.speakerRepository.updateSpeaker(spk.copy(channelPositions = emptyMap()))
                                    }
                                }
                            },
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                        ) {
                            Text("RESET POS", style = MaterialTheme.typography.labelSmall, color = AmberAccent)
                        }
                    }

                    Spacer(modifier = Modifier.height(8.dp))

                    val heightPurple = Color(0xFFC084FC)
                    val visibleChannels = remember(topology) {
                        SpeakerChannel.entries.filter { topology.channelMap.containsKey(it) }
                    }

                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(250.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(SurfaceDark)
                            .onSizeChanged { radarSize = it }
                            .pointerInput(visibleChannels, topology, radarSize) {
                                detectDragGestures(
                                    onDragStart = { startOffset ->
                                        if (radarSize.width == 0 || radarSize.height == 0) return@detectDragGestures
                                        val w = radarSize.width.toFloat()
                                        val h = radarSize.height.toFloat()
                                        val nearest = visibleChannels.minByOrNull { ch ->
                                            val xy = localPositions[ch] ?: Pair(ch.defaultPosX, ch.defaultPosY)
                                            hypot(startOffset.x - xy.first * w, startOffset.y - xy.second * h)
                                        }
                                        if (nearest != null) {
                                            val xy = localPositions[nearest] ?: Pair(nearest.defaultPosX, nearest.defaultPosY)
                                            val distPx = hypot(startOffset.x - xy.first * w, startOffset.y - xy.second * h)
                                            if (distPx <= 72f) {
                                                draggingChannel = nearest
                                            }
                                        }
                                    },
                                    onDrag = { change, _ ->
                                        val ch = draggingChannel ?: return@detectDragGestures
                                        if (radarSize.width == 0 || radarSize.height == 0) return@detectDragGestures
                                        change.consume()
                                        val nx = (change.position.x / radarSize.width.toFloat()).coerceIn(0.06f, 0.94f)
                                        val ny = (change.position.y / radarSize.height.toFloat()).coerceIn(0.08f, 0.92f)
                                        localPositions[ch] = Pair(nx, ny)
                                    },
                                    onDragEnd = {
                                        val ch = draggingChannel
                                        draggingChannel = null
                                        if (ch != null) {
                                            val xy = localPositions[ch] ?: return@detectDragGestures
                                            val spk = topology.channelMap[ch]
                                            if (spk != null) {
                                                val distNorm = hypot(xy.first - 0.5f, xy.second - 0.5f)
                                                val meters = (distNorm * 6.0f).coerceIn(0.5f, 5.0f)
                                                val delayMs = ((meters - 1.5f) * 2.91f).coerceAtLeast(0f).roundToInt()
                                                val updatedMap = spk.channelPositions.toMutableMap()
                                                updatedMap[ch] = xy
                                                scope.launch {
                                                    app.speakerRepository.updateSpeaker(
                                                        spk.copy(
                                                            posX = xy.first,
                                                            posY = xy.second,
                                                            distanceMeters = meters,
                                                            delayMs = delayMs,
                                                            channelPositions = updatedMap
                                                        )
                                                    )
                                                }
                                            }
                                        }
                                    },
                                    onDragCancel = { draggingChannel = null }
                                )
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        Canvas(modifier = Modifier.fillMaxSize()) {
                            val center = Offset(size.width / 2f, size.height / 2f)
                            val maxRadius = size.minDimension / 2.25f

                            drawCircle(CardBorder, radius = maxRadius * 0.35f, center = center, style = Stroke(1.dp.toPx()))
                            drawCircle(CardBorder, radius = maxRadius * 0.68f, center = center, style = Stroke(1.dp.toPx()))
                            drawCircle(CardBorder, radius = maxRadius, center = center, style = Stroke(1.dp.toPx()))

                            drawCircle(CyanAccent, radius = 6.dp.toPx() * pulseAnim, center = center)

                            visibleChannels.forEach { ch ->
                                val xy = localPositions[ch] ?: Pair(ch.defaultPosX, ch.defaultPosY)
                                val pt = Offset(xy.first * size.width, xy.second * size.height)
                                val isDragged = draggingChannel == ch
                                val dotColor = when {
                                    isDragged -> AmberAccent
                                    ch.isSub -> AmberAccent
                                    ch.isHeight -> heightPurple
                                    else -> CyanAccent
                                }
                                drawLine(
                                    color = dotColor.copy(alpha = 0.3f),
                                    start = center,
                                    end = pt,
                                    strokeWidth = 1.dp.toPx()
                                )
                                drawCircle(
                                    color = dotColor,
                                    radius = if (isDragged) 11.dp.toPx() else 8.dp.toPx(),
                                    center = pt
                                )
                            }
                        }

                        Text(
                            text = draggingChannel?.let { "MOVING ${it.shortCode} — DROP ANYWHERE" }
                                ?: "DRAG ANY CONNECTED SPEAKER DOT",
                            style = MaterialTheme.typography.labelSmall,
                            color = if (draggingChannel != null) AmberAccent else TextMuted,
                            modifier = Modifier
                                .align(Alignment.BottomCenter)
                                .padding(8.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun SurroundStemMeterRow(label: String, level: Float, color: Color) {
    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(text = label, style = MaterialTheme.typography.labelSmall, color = TextSecondary)
            Text(
                text = "${(level * 100).roundToInt()}%",
                style = MaterialTheme.typography.labelSmall,
                color = color
            )
        }
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(6.dp)
                .clip(RoundedCornerShape(3.dp))
                .background(SurfaceDark)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth(level.coerceIn(0f, 1f))
                    .fillMaxHeight()
                    .clip(RoundedCornerShape(3.dp))
                    .background(color)
            )
        }
    }
}

@Composable
private fun RealtimeSpectrumSection(bands: List<Float>, isActive: Boolean) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(SurfaceDark)
            .padding(10.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "REAL-TIME OUTPUT SPECTRUM (40 Hz – 16 kHz)",
                style = MaterialTheme.typography.labelSmall,
                color = if (isActive) CyanAccent else TextMuted
            )
            Text(
                text = if (isActive) "LIVE RTA" else "STANDBY",
                style = MaterialTheme.typography.labelSmall,
                color = if (isActive) AmberAccent else TextMuted
            )
        }

        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(74.dp)
        ) {
            val count = bands.size.coerceAtLeast(1)
            val gap = 4.dp.toPx()
            val barWidth = ((size.width - gap * (count - 1)) / count).coerceAtLeast(4f)
            val radius = CornerRadius(3.dp.toPx(), 3.dp.toPx())

            bands.forEachIndexed { idx, value ->
                val clamped = if (isActive) value.coerceIn(0.03f, 1f) else 0.03f
                val barHeight = size.height * clamped
                val x = idx * (barWidth + gap)
                val y = size.height - barHeight
                val barColor = when {
                    !isActive -> CardBorder
                    idx < 4 -> AmberAccent
                    idx < 11 -> CyanAccent
                    else -> Color(0xFFC084FC)
                }
                drawRoundRect(
                    color = CardBorder.copy(alpha = 0.25f),
                    topLeft = Offset(x, 0f),
                    size = Size(barWidth, size.height),
                    cornerRadius = radius
                )
                drawRoundRect(
                    color = barColor,
                    topLeft = Offset(x, y),
                    size = Size(barWidth, barHeight),
                    cornerRadius = radius
                )
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            listOf("40Hz", "250Hz", "1kHz", "4kHz", "16kHz").forEach { freqLabel ->
                Text(
                    text = freqLabel,
                    style = MaterialTheme.typography.labelSmall,
                    color = TextMuted
                )
            }
        }
    }
}
