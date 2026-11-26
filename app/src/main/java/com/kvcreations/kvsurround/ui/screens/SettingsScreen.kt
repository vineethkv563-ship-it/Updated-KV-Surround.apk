package com.kvcreations.kvsurround.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Security
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.kvcreations.kvsurround.KVSurroundApplication
import com.kvcreations.kvsurround.service.SurroundBackgroundService
import com.kvcreations.kvsurround.ui.theme.*
import kotlinx.coroutines.launch

@Composable
fun SettingsScreen() {
    val context = LocalContext.current
    val app = context.applicationContext as KVSurroundApplication
    val scope = rememberCoroutineScope()

    val dspEnabled by app.surroundMatrixDecoder.dspEnabled.collectAsState()
    val isBackgroundRunning by SurroundBackgroundService.isRunning.collectAsState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text(text = "SETTINGS & BACKGROUND ENGINE", style = MaterialTheme.typography.headlineMedium)
        Text(text = "KV SURROUND v2.0 • SYSTEM PREFERENCES", style = MaterialTheme.typography.labelSmall, color = CyanAccent)

        // Foreground Background Keep-Alive Control
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = CardBackground),
            border = BorderStroke(1.dp, if (isBackgroundRunning) GreenActive else CardBorder)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(text = "Run in Background (Foreground Service)", style = MaterialTheme.typography.titleMedium, color = Color.White)
                    Text(
                        text = "Keeps all connected Bluetooth amplifiers active when you press Back or open other apps.",
                        style = MaterialTheme.typography.labelSmall
                    )
                }
                Switch(
                    checked = isBackgroundRunning,
                    onCheckedChange = { enable ->
                        if (enable) SurroundBackgroundService.start(context)
                        else SurroundBackgroundService.stop(context)
                    },
                    colors = SwitchDefaults.colors(checkedThumbColor = BackgroundDark, checkedTrackColor = GreenActive)
                )
            }
        }

        // DSP Engine Control
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = CardBackground),
            border = BorderStroke(1.dp, CardBorder)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(text = "DSP Matrix & Dual-Sub Crossover", style = MaterialTheme.typography.titleMedium, color = Color.White)
                    Text(text = "Enables spatializer, LFE crossover, and delay trims", style = MaterialTheme.typography.labelSmall)
                }
                Switch(
                    checked = dspEnabled,
                    onCheckedChange = { app.surroundMatrixDecoder.setDspEnabled(it) },
                    colors = SwitchDefaults.colors(checkedThumbColor = BackgroundDark, checkedTrackColor = CyanAccent)
                )
            }
        }

        // Privacy First Guarantee
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = CardBackground),
            border = BorderStroke(1.dp, CardBorder)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.Security, contentDescription = "Privacy", tint = GreenActive)
                    Spacer(modifier = Modifier.width(10.dp))
                    Text(text = "Local-Only Room Database", style = MaterialTheme.typography.titleMedium, color = Color.White)
                }
                Spacer(modifier = Modifier.height(8.dp))
                Text(
                    text = "• Zero cloud account requirement.\n• Zero analytics or trackers.\n• All Bluetooth amplifier mappings (2.1 / L+R / Single) stay exclusively on your phone.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = TextSecondary
                )
            }
        }

        // Data Management
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = CardBackground),
            border = BorderStroke(1.dp, CardBorder)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text(text = "Reset Amplifier Configuration", style = MaterialTheme.typography.titleMedium, color = Color.White)
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedButton(
                    onClick = {
                        scope.launch {
                            app.speakerRepository.clearAllAndReseed()
                            app.presetRepository.clearCustomPresets()
                        }
                    },
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = RedMute),
                    border = BorderStroke(1.dp, RedMute)
                ) {
                    Icon(Icons.Default.Delete, contentDescription = "Reset")
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("CLEAR ALL SPEAKERS & CUSTOM PRESETS")
                }
            }
        }
    }
}
