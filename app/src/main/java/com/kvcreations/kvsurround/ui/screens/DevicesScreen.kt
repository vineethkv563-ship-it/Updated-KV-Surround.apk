package com.kvcreations.kvsurround.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.kvcreations.kvsurround.KVSurroundApplication
import com.kvcreations.kvsurround.bluetooth.DiscoveredBluetoothDevice
import com.kvcreations.kvsurround.data.database.*
import com.kvcreations.kvsurround.service.SurroundBackgroundService
import com.kvcreations.kvsurround.ui.theme.*
import kotlinx.coroutines.launch

@Composable
fun DevicesScreen(
    onConfigureSpeaker: (String) -> Unit,
    onMinimizeToBackground: () -> Unit
) {
    val context = LocalContext.current
    val app = context.applicationContext as KVSurroundApplication
    val scope = rememberCoroutineScope()

    val speakers by app.speakerRepository.allSpeakers.collectAsState(initial = emptyList())
    val discovered by app.bluetoothService.discoveredDevices.collectAsState()
    val connectedBtOutputs by app.bluetoothService.connectedBluetoothAudioOutputs.collectAsState()
    val hasConnectedBt by app.bluetoothService.hasConnectedBluetoothAudio.collectAsState()
    val isScanning by app.bluetoothService.isScanning.collectAsState()
    val audioError by app.audioEngineService.lastAudioError.collectAsState()
    val topology = remember(speakers) { computeTopologySummary(speakers) }

    var showAddDialog by remember { mutableStateOf(false) }
    var pairingCandidate by remember { mutableStateOf<DiscoveredBluetoothDevice?>(null) }
    var testingLabel by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(hasConnectedBt) {
        if (!hasConnectedBt) {
            app.audioEngineService.stopTestTone()
            testingLabel = null
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Header Row
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(text = "BLUETOOTH DEVICES", style = MaterialTheme.typography.headlineMedium)
                Text(
                    text = if (!hasConnectedBt) {
                        "NO BLUETOOTH CONNECTED • AUDIO LOCKED"
                    } else {
                        "${topology.notation} ACTIVE • ${connectedBtOutputs.size} BT AUDIO LINKED"
                    },
                    style = MaterialTheme.typography.labelSmall,
                    color = if (hasConnectedBt) CyanAccent else TextMuted
                )
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = {
                        if (isScanning) app.bluetoothService.stopDiscovery()
                        else app.bluetoothService.startDiscovery()
                    },
                    border = BorderStroke(1.dp, CyanAccent),
                    shape = RoundedCornerShape(8.dp),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                ) {
                    Icon(
                        if (isScanning) Icons.Default.Refresh else Icons.Default.Search,
                        contentDescription = "Scan",
                        tint = CyanAccent,
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(modifier = Modifier.width(4.dp))
                    Text(if (isScanning) "STOP" else "SCAN", color = CyanAccent, style = MaterialTheme.typography.labelSmall)
                }

                Button(
                    onClick = { showAddDialog = true },
                    colors = ButtonDefaults.buttonColors(containerColor = AmberAccent),
                    shape = RoundedCornerShape(8.dp),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
                ) {
                    Icon(Icons.Default.Add, contentDescription = "Add", tint = Color.Black, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(4.dp))
                    Text("ADD", color = Color.Black, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelSmall)
                }
            }
        }

        // Bluetooth-only audio error banner if a test tone was blocked
        audioError?.let { errMsg ->
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = SurfaceDark),
                border = BorderStroke(1.dp, RedMute),
                shape = RoundedCornerShape(12.dp)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = errMsg,
                        style = MaterialTheme.typography.bodyMedium,
                        color = RedMute,
                        modifier = Modifier.weight(1f)
                    )
                    TextButton(onClick = { app.audioEngineService.clearError() }) {
                        Text("OK", color = TextPrimary, style = MaterialTheme.typography.labelSmall)
                    }
                }
            }
        }

        if (hasConnectedBt) {
            // Keep-Connected Background Action Bar (only shown once Bluetooth is connected)
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = SurfaceDark),
                border = BorderStroke(1.dp, GreenActive.copy(alpha = 0.5f)),
                shape = RoundedCornerShape(12.dp)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Bluetooth Audio Connected",
                            style = MaterialTheme.typography.titleMedium,
                            color = GreenActive
                        )
                        Text(
                            text = "Phone speaker disabled. ${connectedBtOutputs.size} Bluetooth audio output(s) ready.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = TextSecondary
                        )
                    }
                    Button(
                        onClick = onMinimizeToBackground,
                        colors = ButtonDefaults.buttonColors(containerColor = GreenActive),
                        shape = RoundedCornerShape(8.dp),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                    ) {
                        Text("KEEP IN BG", color = Color.Black, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelSmall)
                    }
                }
            }
        }

        // Scrollable List: Active Connected BT Audio Outputs + Configured Speakers + Discovered BT Devices
        LazyColumn(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Live connected Android Bluetooth audio devices not yet mapped to a surround role
            val unmappedConnected = connectedBtOutputs.filter { out ->
                speakers.none { it.id.equals(out.address, ignoreCase = true) }
            }
            if (unmappedConnected.isNotEmpty()) {
                item {
                    Text(
                        text = "CONNECTED BLUETOOTH AUDIO DEVICES — TAP TO MAP",
                        style = MaterialTheme.typography.labelSmall,
                        color = GreenActive
                    )
                }
                items(unmappedConnected, key = { "connected-${it.deviceId}" }) { btOut ->
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        colors = CardDefaults.cardColors(containerColor = CardBackground),
                        border = BorderStroke(1.dp, GreenActive),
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
                                Text(text = btOut.name, style = MaterialTheme.typography.titleMedium, color = TextPrimary)
                                Text(
                                    text = "CONNECTED • ${btOut.address}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = GreenActive
                                )
                            }
                            Button(
                                onClick = {
                                    pairingCandidate = DiscoveredBluetoothDevice(
                                        address = btOut.address,
                                        name = btOut.name,
                                        isPaired = true,
                                        isConnected = true,
                                        rssi = -45,
                                        suggestedMode = btOut.suggestedMode
                                    )
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = GreenActive),
                                shape = RoundedCornerShape(8.dp)
                            ) {
                                Text("CONFIGURE", color = Color.Black, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelSmall)
                            }
                        }
                    }
                }
            }

            // Empty State when no speakers are configured yet
            if (speakers.isEmpty() && unmappedConnected.isEmpty()) {
                item {
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        colors = CardDefaults.cardColors(containerColor = CardBackground),
                        border = BorderStroke(1.dp, CardBorder),
                        shape = RoundedCornerShape(16.dp)
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(24.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(
                                Icons.Default.BluetoothDisabled,
                                contentDescription = null,
                                tint = TextMuted,
                                modifier = Modifier.size(36.dp)
                            )
                            Text(
                                text = "No Bluetooth Devices Connected",
                                style = MaterialTheme.typography.titleMedium,
                                color = TextPrimary,
                                textAlign = TextAlign.Center
                            )
                            Text(
                                text = "Connect a Bluetooth speaker in Android Bluetooth settings or tap SCAN to discover nearby speakers. Sound will only play after connecting Bluetooth.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = TextSecondary,
                                textAlign = TextAlign.Center
                            )
                        }
                    }
                }
            }

            items(speakers, key = { "speaker-${it.id}" }) { spk ->
                val groupOptions = ChannelGroupPresets.optionsFor(spk.btChannelMode)

                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(containerColor = CardBackground),
                    border = BorderStroke(1.dp, if (spk.isConnected && hasConnectedBt) CardBorder else SurfaceDark),
                    shape = RoundedCornerShape(16.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(text = spk.name, style = MaterialTheme.typography.titleMedium, color = TextPrimary)
                                Text(
                                    text = "${SpeakerChannel.formatList(spk.assignedChannels)} • MAC ${spk.id}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = AmberSoft
                                )
                            }
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                IconButton(onClick = { onConfigureSpeaker(spk.id) }) {
                                    Icon(Icons.Default.Tune, contentDescription = "Configure", tint = CyanAccent)
                                }
                                Switch(
                                    checked = spk.isConnected,
                                    onCheckedChange = { connected ->
                                        scope.launch {
                                            app.speakerRepository.updateConnectionStatus(spk.id, connected)
                                            if (connected) SurroundBackgroundService.start(context)
                                        }
                                    },
                                    colors = SwitchDefaults.colors(
                                        checkedThumbColor = BackgroundDark,
                                        checkedTrackColor = CyanAccent
                                    )
                                )
                            }
                        }

                        // Step 1: Hardware Type Selector (1.0 / 2.0 / 2.1)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            BtSpeakerChannelMode.entries.forEach { mode ->
                                val selected = spk.btChannelMode == mode
                                Button(
                                    onClick = {
                                        val nextPreset = ChannelGroupPresets.optionsFor(mode).first()
                                        scope.launch {
                                            app.speakerRepository.updateSpeaker(
                                                spk.copy(
                                                    btChannelMode = mode,
                                                    channel = nextPreset.channels.first(),
                                                    assignedChannels = nextPreset.channels
                                                )
                                            )
                                        }
                                    },
                                    modifier = Modifier.weight(1f),
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = if (selected) AmberAccent else SurfaceDark
                                    ),
                                    shape = RoundedCornerShape(8.dp),
                                    contentPadding = PaddingValues(horizontal = 4.dp, vertical = 6.dp)
                                ) {
                                    Text(
                                        text = mode.shortLabel,
                                        color = if (selected) Color.Black else TextSecondary,
                                        style = MaterialTheme.typography.labelSmall,
                                        maxLines = 1
                                    )
                                }
                            }
                        }

                        // Step 2: Exact Channel Group Selector Chips
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            groupOptions.forEach { opt ->
                                val active = spk.assignedChannels == opt.channels
                                FilterChip(
                                    selected = active,
                                    onClick = {
                                        scope.launch {
                                            app.speakerRepository.updateSpeaker(
                                                spk.copy(
                                                    channel = opt.channels.first(),
                                                    assignedChannels = opt.channels
                                                )
                                            )
                                        }
                                    },
                                    label = {
                                        Text(
                                            text = opt.label,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = if (active) Color.Black else TextPrimary
                                        )
                                    },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = CyanAccent,
                                        containerColor = SurfaceDark
                                    )
                                )
                            }
                        }

                        // Step 3: Live Per-Channel Bluetooth-Only Test Buttons
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            spk.assignedChannels.forEach { ch ->
                                val key = "${spk.id}-${ch.name}"
                                val isTesting = testingLabel == key
                                OutlinedButton(
                                    enabled = hasConnectedBt,
                                    onClick = {
                                        if (isTesting) {
                                            app.audioEngineService.stopTestTone()
                                            testingLabel = null
                                        } else {
                                            testingLabel = key
                                            app.audioEngineService.playChannelTest(
                                                channel = ch,
                                                preferredBluetoothAddress = spk.id
                                            ) {
                                                if (testingLabel == key) testingLabel = null
                                            }
                                        }
                                    },
                                    modifier = Modifier.weight(1f),
                                    border = BorderStroke(
                                        1.dp,
                                        if (!hasConnectedBt) CardBorder else if (ch.isSub) AmberAccent else CyanAccent
                                    ),
                                    colors = ButtonDefaults.outlinedButtonColors(
                                        containerColor = if (isTesting) (if (ch.isSub) AmberAccent else CyanAccent) else SurfaceDark
                                    ),
                                    shape = RoundedCornerShape(8.dp),
                                    contentPadding = PaddingValues(horizontal = 6.dp, vertical = 6.dp)
                                ) {
                                    Text(
                                        text = if (isTesting) "STOP" else "TEST ${ch.shortCode}",
                                        color = if (!hasConnectedBt) TextMuted else if (isTesting) Color.Black else if (ch.isSub) AmberSoft else CyanAccent,
                                        style = MaterialTheme.typography.labelSmall,
                                        maxLines = 1
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Discovered Nearby Bluetooth Speakers / Amplifiers (pre-filtered to avoid duplicate keys)
            val unaddedDiscovered = discovered
                .filter { rx -> speakers.none { it.id.equals(rx.address, ignoreCase = true) } }
                .distinctBy { it.address.uppercase() }

            if (unaddedDiscovered.isNotEmpty()) {
                item(key = "discovered-header") {
                    Text(
                        text = "DISCOVERED NEARBY BLUETOOTH DEVICES (PAIRING ASKS 1.0 / 2.0 / 2.1)",
                        style = MaterialTheme.typography.labelSmall,
                        color = CyanAccent,
                        modifier = Modifier.padding(top = 6.dp)
                    )
                }

                items(unaddedDiscovered, key = { "discovered-${it.address.uppercase()}" }) { rx ->
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        colors = CardDefaults.cardColors(containerColor = SurfaceDark),
                        border = BorderStroke(1.dp, CardBorder),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(text = rx.name, style = MaterialTheme.typography.titleMedium)
                                Text(
                                    text = "${rx.address} • ${rx.rssi} dBm",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = TextSecondary
                                )
                            }
                            Button(
                                onClick = { pairingCandidate = rx },
                                colors = ButtonDefaults.buttonColors(containerColor = CyanAccent),
                                shape = RoundedCornerShape(8.dp)
                            ) {
                                Text("PAIR", color = Color.Black, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelSmall)
                            }
                        }
                    }
                }
            }
        }
    }

    pairingCandidate?.let { candidate ->
        AddBluetoothAmplifierDialog(
            initialName = candidate.name,
            initialMode = candidate.suggestedMode,
            dialogTitle = "Pair Bluetooth Device (1.0 / 2.0 / 2.1)",
            onDismiss = { pairingCandidate = null },
            onConfirm = { name, mode, channels ->
                scope.launch {
                    app.speakerRepository.upsertSpeaker(
                        SpeakerEntity(
                            id = candidate.address,
                            name = name.ifBlank { candidate.name },
                            channel = channels.first(),
                            btChannelMode = mode,
                            assignedChannels = channels,
                            subGainDb = if (mode == BtSpeakerChannelMode.SYSTEM_2_1) 3.0f else 0.0f,
                            isConnected = true
                        )
                    )
                    SurroundBackgroundService.start(context)
                }
                pairingCandidate = null
            }
        )
    }

    if (showAddDialog) {
        AddBluetoothAmplifierDialog(
            initialName = "",
            initialMode = BtSpeakerChannelMode.SYSTEM_2_1,
            dialogTitle = "Add Bluetooth Device (1.0 / 2.0 / 2.1)",
            onDismiss = { showAddDialog = false },
            onConfirm = { name, mode, channels ->
                val randomMac = "BT:${(10..99).random()}:${(10..99).random()}:${(10..99).random()}:${(10..99).random()}"
                scope.launch {
                    app.speakerRepository.upsertSpeaker(
                        SpeakerEntity(
                            id = randomMac,
                            name = name.ifBlank { "Bluetooth Amplifier ${speakers.size + 1}" },
                            channel = channels.first(),
                            btChannelMode = mode,
                            assignedChannels = channels,
                            subGainDb = if (mode == BtSpeakerChannelMode.SYSTEM_2_1) 3.0f else 0.0f,
                            isConnected = true
                        )
                    )
                    SurroundBackgroundService.start(context)
                }
                showAddDialog = false
            }
        )
    }
}

@Composable
private fun AddBluetoothAmplifierDialog(
    initialName: String,
    initialMode: BtSpeakerChannelMode,
    dialogTitle: String,
    onDismiss: () -> Unit,
    onConfirm: (String, BtSpeakerChannelMode, List<SpeakerChannel>) -> Unit
) {
    var name by remember { mutableStateOf(initialName) }
    var mode by remember { mutableStateOf(initialMode) }
    var selectedChannels by remember {
        mutableStateOf(ChannelGroupPresets.optionsFor(initialMode).first().channels)
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = CardBackground,
        title = { Text(dialogTitle, color = TextPrimary) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Bluetooth Device Name") },
                    placeholder = { Text("e.g. Front 2.1 Amp or Rear Speaker") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Text("1. Is this Bluetooth device 1.0, 2.0, or 2.1?", style = MaterialTheme.typography.labelSmall, color = CyanAccent)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    BtSpeakerChannelMode.entries.forEach { m ->
                        val active = mode == m
                        Button(
                            onClick = {
                                mode = m
                                selectedChannels = ChannelGroupPresets.optionsFor(m).first().channels
                            },
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = if (active) AmberAccent else SurfaceDark
                            ),
                            contentPadding = PaddingValues(4.dp)
                        ) {
                            Text(m.shortLabel, color = if (active) Color.Black else TextPrimary, style = MaterialTheme.typography.labelSmall, maxLines = 1)
                        }
                    }
                }

                Text("2. Assign Surround / Height / Sub Role:", style = MaterialTheme.typography.labelSmall, color = CyanAccent)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    ChannelGroupPresets.optionsFor(mode).forEach { opt ->
                        val active = selectedChannels == opt.channels
                        FilterChip(
                            selected = active,
                            onClick = { selectedChannels = opt.channels },
                            label = {
                                Text(opt.label, style = MaterialTheme.typography.labelSmall, color = if (active) Color.Black else TextPrimary)
                            },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = CyanAccent,
                                containerColor = SurfaceDark
                            )
                        )
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { onConfirm(name, mode, selectedChannels) },
                colors = ButtonDefaults.buttonColors(containerColor = CyanAccent)
            ) {
                Text("PAIR & LOCK", color = Color.Black, fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("CANCEL", color = TextSecondary)
            }
        }
    )
}
