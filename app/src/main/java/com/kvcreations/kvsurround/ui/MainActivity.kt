package com.kvcreations.kvsurround.ui

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.speech.RecognizerIntent
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import androidx.navigation.compose.*
import com.kvcreations.kvsurround.KVSurroundApplication
import com.kvcreations.kvsurround.bluetooth.BluetoothLaunchCheckResult
import com.kvcreations.kvsurround.service.SurroundBackgroundService
import com.kvcreations.kvsurround.ui.screens.*
import com.kvcreations.kvsurround.ui.theme.*
import java.util.Locale

sealed class Screen(val route: String, val title: String, val icon: ImageVector) {
    data object Home : Screen("home", "Home", Icons.Default.Home)
    data object Devices : Screen("devices", "Devices", Icons.Default.Bluetooth)
    data object Mixer : Screen("mixer", "Mixer", Icons.Default.GraphicEq)
    data object Assistant : Screen("assistant", "AI", Icons.Default.AutoAwesome)
    data object Calibration : Screen("calibration", "Calibration", Icons.Default.Speed)
    data object Settings : Screen("settings", "Settings", Icons.Default.Settings)
    data object SpeakerConfig : Screen("speaker_config/{speakerId}", "Speaker Config", Icons.Default.VolumeUp) {
        fun createRoute(speakerId: String) = "speaker_config/${Uri.encode(speakerId)}"
    }
}

class MainActivity : ComponentActivity() {

    companion object {
        const val EXTRA_REQUEST_ENABLE_BT = "extra_request_enable_bt"
    }

    private var hasPromptedBluetoothThisSession = false
    private val pendingVoiceTranscript = mutableStateOf<String?>(null)

    private val bluetoothEnableLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { _ ->
        val app = application as KVSurroundApplication
        app.bluetoothService.refreshBluetoothState()
        if (app.bluetoothService.isBluetoothEnabled.value) {
            app.bluetoothService.startDiscovery()
            SurroundBackgroundService.start(this)
        }
    }

    private val mediaProjectionLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val data = result.data
        if (result.resultCode == Activity.RESULT_OK && data != null) {
            SurroundBackgroundService.startLiveCapture(this, result.resultCode, data)
        }
    }

    private val voiceRecognizerLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            val matches = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
            val spoken = matches?.firstOrNull()?.trim()
            if (!spoken.isNullOrEmpty()) {
                pendingVoiceTranscript.value = spoken
            }
        }
    }

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { _ ->
        // Automatically check Bluetooth state via BluetoothService and prompt user to enable if disabled
        checkAndPromptBluetoothOnLaunch(forcePrompt = !hasPromptedBluetoothThisSession)
        SurroundBackgroundService.start(this)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Request runtime permissions first; its callback immediately checks Bluetooth state
        // and prompts the user to enable Bluetooth if disabled without colliding system dialogs.
        requestRuntimePermissions()

        setContent {
            KVSurroundTheme {
                MainAppScaffold(
                    pendingVoiceTranscript = pendingVoiceTranscript.value,
                    onConsumeVoiceTranscript = { pendingVoiceTranscript.value = null },
                    onLaunchVoiceRecognition = { launchVoiceRecognition() },
                    onRequestEnableBluetooth = { checkAndPromptBluetoothOnLaunch(forcePrompt = true) },
                    onStartLiveSurroundCapture = { launchLiveSurroundCapture() },
                    onStopLiveSurroundCapture = { SurroundBackgroundService.stopLiveCapture(this) },
                    onMinimizeToBackground = {
                        SurroundBackgroundService.start(this)
                        moveTaskToBack(true)
                    }
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (intent.getBooleanExtra(EXTRA_REQUEST_ENABLE_BT, false)) {
            checkAndPromptBluetoothOnLaunch(forcePrompt = true)
        }
    }

    override fun onResume() {
        super.onResume()
        (application as KVSurroundApplication).bluetoothService.refreshBluetoothState()
    }

    private fun requestRuntimePermissions() {
        val permissions = mutableListOf(Manifest.permission.RECORD_AUDIO)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            permissions.add(Manifest.permission.BLUETOOTH_SCAN)
            permissions.add(Manifest.permission.BLUETOOTH_CONNECT)
        } else {
            permissions.add(Manifest.permission.ACCESS_FINE_LOCATION)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            permissions.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        permissionLauncher.launch(permissions.toTypedArray())
    }

    private fun checkAndPromptBluetoothOnLaunch(forcePrompt: Boolean) {
        val app = application as KVSurroundApplication
        when (app.bluetoothService.checkBluetoothStateOnLaunch()) {
            BluetoothLaunchCheckResult.READY -> {
                app.bluetoothService.startDiscovery()
            }
            BluetoothLaunchCheckResult.DISABLED_NEEDS_ENABLE -> {
                if (!forcePrompt) return
                hasPromptedBluetoothThisSession = true
                runCatching {
                    bluetoothEnableLauncher.launch(app.bluetoothService.createEnableBluetoothIntent())
                }
            }
            BluetoothLaunchCheckResult.NEEDS_PERMISSION -> {
                if (forcePrompt) requestRuntimePermissions()
            }
            BluetoothLaunchCheckResult.UNSUPPORTED -> Unit
        }
    }

    private fun launchLiveSurroundCapture() {
        val projectionManager =
            getSystemService(Context.MEDIA_PROJECTION_SERVICE) as? MediaProjectionManager ?: return
        runCatching {
            mediaProjectionLauncher.launch(projectionManager.createScreenCaptureIntent())
        }
    }

    private fun launchVoiceRecognition() {
        runCatching {
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(
                    RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                    RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
                )
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault())
                putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak a KV Surround command...")
            }
            voiceRecognizerLauncher.launch(intent)
        }
    }
}

@Composable
fun MainAppScaffold(
    pendingVoiceTranscript: String?,
    onConsumeVoiceTranscript: () -> Unit,
    onLaunchVoiceRecognition: () -> Unit,
    onRequestEnableBluetooth: () -> Unit,
    onStartLiveSurroundCapture: () -> Unit,
    onStopLiveSurroundCapture: () -> Unit,
    onMinimizeToBackground: () -> Unit
) {
    val navController = rememberNavController()
    val navBackStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = navBackStackEntry?.destination?.route

    // Pressing hardware Back on the root Home tab minimizes KV Surround to background instead of killing it
    BackHandler(enabled = currentRoute == Screen.Home.route) {
        onMinimizeToBackground()
    }

    Scaffold(
        containerColor = BackgroundDark,
        bottomBar = {
            val mainTabs = listOf(Screen.Home, Screen.Devices, Screen.Mixer, Screen.Assistant, Screen.Settings)
            if (mainTabs.any { it.route == currentRoute }) {
                NavigationBar(
                    containerColor = SurfaceDark,
                    tonalElevation = 8.dp
                ) {
                    mainTabs.forEach { screen ->
                        NavigationBarItem(
                            icon = { Icon(screen.icon, contentDescription = screen.title) },
                            label = { Text(screen.title) },
                            selected = currentRoute == screen.route,
                            colors = NavigationBarItemDefaults.colors(
                                selectedIconColor = BackgroundDark,
                                selectedTextColor = AmberAccent,
                                indicatorColor = AmberAccent,
                                unselectedIconColor = TextMuted,
                                unselectedTextColor = TextMuted
                            ),
                            onClick = {
                                if (currentRoute != screen.route) {
                                    navController.navigate(screen.route) {
                                        popUpTo(navController.graph.startDestinationId) {
                                            saveState = true
                                        }
                                        launchSingleTop = true
                                        restoreState = true
                                    }
                                }
                            }
                        )
                    }
                }
            }
        }
    ) { innerPadding ->
        NavHost(
            navController = navController,
            startDestination = Screen.Home.route,
            modifier = Modifier.padding(innerPadding)
        ) {
            composable(Screen.Home.route) {
                HomeScreen(
                    navController = navController,
                    onOpenCalibration = { navController.navigate(Screen.Calibration.route) },
                    onOpenSpeaker = { speakerId ->
                        navController.navigate(Screen.SpeakerConfig.createRoute(speakerId))
                    },
                    onRequestEnableBluetooth = onRequestEnableBluetooth,
                    onStartLiveSurroundCapture = onStartLiveSurroundCapture,
                    onStopLiveSurroundCapture = onStopLiveSurroundCapture,
                    onMinimizeToBackground = onMinimizeToBackground
                )
            }
            composable(Screen.Devices.route) {
                DevicesScreen(
                    onConfigureSpeaker = { speakerId ->
                        navController.navigate(Screen.SpeakerConfig.createRoute(speakerId))
                    },
                    onMinimizeToBackground = onMinimizeToBackground
                )
            }
            composable(Screen.Mixer.route) {
                MixerScreen()
            }
            composable(Screen.Assistant.route) {
                AssistantScreen(
                    pendingVoiceTranscript = pendingVoiceTranscript,
                    onConsumeVoiceTranscript = onConsumeVoiceTranscript,
                    onLaunchVoiceRecognition = onLaunchVoiceRecognition,
                    onRequestEnableBluetooth = onRequestEnableBluetooth,
                    onStartLiveSurroundCapture = onStartLiveSurroundCapture,
                    onStopLiveSurroundCapture = onStopLiveSurroundCapture
                )
            }
            composable(Screen.Calibration.route) {
                CalibrationWizardScreen(onFinish = { navController.popBackStack() })
            }
            composable(Screen.Settings.route) {
                SettingsScreen()
            }
            composable(Screen.SpeakerConfig.route) { backStackEntry ->
                val rawSpeakerId = backStackEntry.arguments?.getString("speakerId") ?: ""
                val speakerId = Uri.decode(rawSpeakerId)
                SpeakerConfigScreen(
                    speakerId = speakerId,
                    onBack = { navController.popBackStack() }
                )
            }
        }
    }
}
