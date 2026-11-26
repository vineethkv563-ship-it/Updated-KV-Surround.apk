package com.kvcreations.kvsurround.bluetooth

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import com.kvcreations.kvsurround.data.database.BtSpeakerChannelMode
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

enum class BluetoothLaunchCheckResult {
    READY,
    NEEDS_PERMISSION,
    DISABLED_NEEDS_ENABLE,
    UNSUPPORTED
}

data class DiscoveredBluetoothDevice(
    val address: String,
    val name: String,
    val isPaired: Boolean,
    val isConnected: Boolean = false,
    val rssi: Int = -58,
    val suggestedMode: BtSpeakerChannelMode = BtSpeakerChannelMode.SYSTEM_2_1
)

data class ConnectedBluetoothAudioOutput(
    val deviceId: Int,
    val address: String,
    val name: String,
    val deviceType: Int,
    val suggestedMode: BtSpeakerChannelMode
)

class BluetoothService(private val context: Context) {

    private val bluetoothManager: BluetoothManager? =
        context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
    val bluetoothAdapter: BluetoothAdapter? = bluetoothManager?.adapter

    private val audioManager: AudioManager? =
        context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager

    private val _isBluetoothEnabled = MutableStateFlow(bluetoothAdapter?.isEnabled == true)
    val isBluetoothEnabled: StateFlow<Boolean> = _isBluetoothEnabled.asStateFlow()

    private val _requiresBluetoothEnable =
        MutableStateFlow(bluetoothAdapter != null && !bluetoothAdapter.isEnabled)
    val requiresBluetoothEnable: StateFlow<Boolean> = _requiresBluetoothEnable.asStateFlow()

    private val _isScanning = MutableStateFlow(false)
    val isScanning: StateFlow<Boolean> = _isScanning.asStateFlow()

    private val _discoveredDevices = MutableStateFlow<List<DiscoveredBluetoothDevice>>(emptyList())
    val discoveredDevices: StateFlow<List<DiscoveredBluetoothDevice>> = _discoveredDevices.asStateFlow()

    private val _connectedBluetoothAudioOutputs =
        MutableStateFlow<List<ConnectedBluetoothAudioOutput>>(emptyList())
    val connectedBluetoothAudioOutputs: StateFlow<List<ConnectedBluetoothAudioOutput>> =
        _connectedBluetoothAudioOutputs.asStateFlow()

    private val _hasConnectedBluetoothAudio = MutableStateFlow(false)
    val hasConnectedBluetoothAudio: StateFlow<Boolean> = _hasConnectedBluetoothAudio.asStateFlow()

    private val _multiStreamNote = MutableStateFlow(
        "Bluetooth-Only Audio Routing: Phone speaker output is strictly disabled. Connect one or more Bluetooth audio speakers/amplifiers to enable surround playback."
    )
    val multiStreamNote: StateFlow<String> = _multiStreamNote.asStateFlow()

    private val audioDeviceCallback = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>?) {
            refreshConnectedBluetoothAudioOutputs()
        }

        override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>?) {
            refreshConnectedBluetoothAudioOutputs()
        }
    }

    private val receiver = object : BroadcastReceiver() {
        @SuppressLint("MissingPermission")
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                BluetoothAdapter.ACTION_STATE_CHANGED -> {
                    val state = intent.getIntExtra(BluetoothAdapter.EXTRA_STATE, BluetoothAdapter.ERROR)
                    val enabled = (state == BluetoothAdapter.STATE_ON)
                    _isBluetoothEnabled.value = enabled
                    _requiresBluetoothEnable.value = !enabled
                    if (enabled) {
                        startDiscovery()
                    } else {
                        _discoveredDevices.value = emptyList()
                    }
                    refreshConnectedBluetoothAudioOutputs()
                }
                BluetoothDevice.ACTION_ACL_CONNECTED,
                BluetoothDevice.ACTION_ACL_DISCONNECTED -> {
                    refreshConnectedBluetoothAudioOutputs()
                }
                BluetoothDevice.ACTION_FOUND -> {
                    val device: BluetoothDevice? =
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            intent.getParcelableExtra(
                                BluetoothDevice.EXTRA_DEVICE,
                                BluetoothDevice::class.java
                            )
                        } else {
                            @Suppress("DEPRECATION")
                            intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE)
                        }
                    val rssi: Short =
                        intent.getShortExtra(BluetoothDevice.EXTRA_RSSI, (-65).toShort())

                    device?.let {
                        val deviceName = it.name?.takeIf { n -> n.isNotBlank() } ?: "Bluetooth Audio Speaker"
                        val address = it.address?.takeIf { a -> a.isNotBlank() } ?: return@let
                        val isPaired = it.bondState == BluetoothDevice.BOND_BONDED
                        val modeHint = inferChannelMode(deviceName)

                        val currentList = _discoveredDevices.value.toMutableList()
                        if (currentList.none { d -> d.address.equals(address, ignoreCase = true) }) {
                            currentList.add(
                                DiscoveredBluetoothDevice(
                                    address = address,
                                    name = deviceName,
                                    isPaired = isPaired,
                                    isConnected = _connectedBluetoothAudioOutputs.value.any { c ->
                                        c.address.equals(address, ignoreCase = true)
                                    },
                                    rssi = rssi.toInt(),
                                    suggestedMode = modeHint
                                )
                            )
                            _discoveredDevices.value = currentList
                        }
                    }
                }
                BluetoothAdapter.ACTION_DISCOVERY_FINISHED -> {
                    _isScanning.value = false
                }
            }
        }
    }

    init {
        val filter = IntentFilter().apply {
            addAction(BluetoothAdapter.ACTION_STATE_CHANGED)
            addAction(BluetoothDevice.ACTION_FOUND)
            addAction(BluetoothDevice.ACTION_ACL_CONNECTED)
            addAction(BluetoothDevice.ACTION_ACL_DISCONNECTED)
            addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            context.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            context.registerReceiver(receiver, filter)
        }
        runCatching {
            audioManager?.registerAudioDeviceCallback(
                audioDeviceCallback,
                Handler(Looper.getMainLooper())
            )
        }
        refreshBluetoothState()
    }

    fun hasBluetoothConnectPermission(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.BLUETOOTH_CONNECT
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    /**
     * Automatically checks the device's Bluetooth state via BluetoothManager on app launch
     * and determines whether runtime permission or Bluetooth enable confirmation is needed.
     */
    fun checkBluetoothStateOnLaunch(): BluetoothLaunchCheckResult {
        val adapter = bluetoothAdapter ?: return BluetoothLaunchCheckResult.UNSUPPORTED
        val enabled = adapter.isEnabled
        _isBluetoothEnabled.value = enabled
        _requiresBluetoothEnable.value = !enabled
        refreshConnectedBluetoothAudioOutputs()

        if (!hasBluetoothConnectPermission()) {
            return BluetoothLaunchCheckResult.NEEDS_PERMISSION
        }
        return if (enabled) {
            BluetoothLaunchCheckResult.READY
        } else {
            BluetoothLaunchCheckResult.DISABLED_NEEDS_ENABLE
        }
    }

    fun createEnableBluetoothIntent(): Intent = Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE)

    fun refreshBluetoothState() {
        val enabled = bluetoothAdapter?.isEnabled == true
        _isBluetoothEnabled.value = enabled
        _requiresBluetoothEnable.value = (bluetoothAdapter != null && !enabled)
        refreshConnectedBluetoothAudioOutputs()
    }

    fun refreshConnectedBluetoothAudioOutputs() {
        val btOutputs = getActiveBluetoothAudioDeviceInfos().mapIndexed { idx, info ->
            val name = info.productName?.toString()?.takeIf { it.isNotBlank() }
                ?: "Bluetooth Audio Device ${idx + 1}"
            val mac = info.address?.takeIf { it.isNotBlank() } ?: "BT:AUDIO:${info.id}"
            ConnectedBluetoothAudioOutput(
                deviceId = info.id,
                address = mac,
                name = name,
                deviceType = info.type,
                suggestedMode = inferChannelMode(name)
            )
        }
        _connectedBluetoothAudioOutputs.value = btOutputs
        _hasConnectedBluetoothAudio.value = btOutputs.isNotEmpty()
    }

    /**
     * Returns ONLY actively connected Bluetooth audio output devices (A2DP / LE Audio).
     * Never returns TYPE_BUILTIN_SPEAKER, earpiece, or wired speakers.
     */
    fun getActiveBluetoothAudioDeviceInfos(): List<AudioDeviceInfo> {
        val manager = audioManager ?: return emptyList()
        if (bluetoothAdapter?.isEnabled != true) return emptyList()
        return manager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
            .filter { isBluetoothAudioOutput(it) }
            .distinctBy { it.id }
    }

    fun isBluetoothAudioOutput(device: AudioDeviceInfo): Boolean {
        if (device.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP) return true
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (device.type == AudioDeviceInfo.TYPE_BLE_HEADSET ||
                device.type == AudioDeviceInfo.TYPE_BLE_SPEAKER
            ) {
                return true
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (device.type == AudioDeviceInfo.TYPE_BLE_BROADCAST) {
                return true
            }
        }
        return false
    }

    private fun inferChannelMode(name: String): BtSpeakerChannelMode {
        val lower = name.lowercase()
        return when {
            lower.contains("2.1") || lower.contains("sub") || lower.contains("amp") ->
                BtSpeakerChannelMode.SYSTEM_2_1
            lower.contains("stereo") || lower.contains("l+r") || lower.contains("pair") ->
                BtSpeakerChannelMode.DOUBLE_STEREO
            else -> BtSpeakerChannelMode.SINGLE_MONO
        }
    }

    @SuppressLint("MissingPermission")
    fun startDiscovery() {
        refreshConnectedBluetoothAudioOutputs()
        val adapter = bluetoothAdapter
        if (adapter != null && adapter.isEnabled && hasBluetoothConnectPermission()) {
            _isScanning.value = true
            val connectedAddrs = _connectedBluetoothAudioOutputs.value
                .map { it.address.uppercase() }
                .toSet()

            val paired = runCatching {
                adapter.bondedDevices.mapNotNull {
                    val addr = it.address?.takeIf { a -> a.isNotBlank() } ?: return@mapNotNull null
                    val name = it.name?.takeIf { n -> n.isNotBlank() } ?: "Paired BT Speaker"
                    DiscoveredBluetoothDevice(
                        address = addr,
                        name = name,
                        isPaired = true,
                        isConnected = connectedAddrs.contains(addr.uppercase()),
                        rssi = -54,
                        suggestedMode = inferChannelMode(name)
                    )
                }.distinctBy { it.address.uppercase() }
            }.getOrDefault(emptyList())
            _discoveredDevices.value = paired
            runCatching { adapter.startDiscovery() }
        } else {
            // Never inject fake/mock Bluetooth devices — remain empty until Bluetooth is ON
            _isScanning.value = false
            _discoveredDevices.value = emptyList()
        }
    }

    @SuppressLint("MissingPermission")
    fun stopDiscovery() {
        _isScanning.value = false
        runCatching { bluetoothAdapter?.cancelDiscovery() }
    }

    fun release() {
        stopDiscovery()
        runCatching { audioManager?.unregisterAudioDeviceCallback(audioDeviceCallback) }
        runCatching { context.unregisterReceiver(receiver) }
    }
}
