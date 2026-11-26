import { useEffect, useState } from 'react';
import {
  Bluetooth,
  Cpu,
  Radar,
  RefreshCw,
  StopCircle,
  Wifi,
  Usb,
  Speaker,
  BatteryCharging,
  Edit3,
  Unlink,
  Link2,
  Sliders,
  Check,
  X,
  PlusCircle,
  Radio,
  Volume2,
  Trash2,
  Layers,
  Plus,
} from 'lucide-react';
import {
  ActiveTopologySummary,
  BT_CHANNEL_MODE_META,
  BtSpeakerChannelMode,
  BusArchitecture,
  CHANNEL_GROUP_OPTIONS,
  formatAssignedChannels,
  SPEAKER_CHANNEL_META,
  SpeakerChannelCode,
  SpeakerDevice,
} from '../types/surround';
import { EXTRA_DISCOVERABLE_RECEIVERS, SurroundState } from '../store/useSurroundStore';
import { audioEngine } from '../audio/audioEngine';
import { BluetoothSyncPanel } from './BluetoothSyncPanel';

interface DevicesViewProps {
  state: SurroundState;
  topology: ActiveTopologySummary;
  onSetBusArchitecture: (arch: BusArchitecture) => void;
  onUpdateSpeaker: (id: string, patch: Partial<SpeakerDevice>) => void;
  onMeasureAndSync: () => void;
  onSetBtChannelMode: (id: string, mode: BtSpeakerChannelMode) => void;
  onSetAssignedChannels: (id: string, channels: SpeakerChannelCode[]) => void;
  onDisconnectSpeaker: (id: string) => void;
  onReconnectSpeaker: (id: string) => void;
  onRemoveSpeaker: (id: string) => void;
  onPairNearby: (
    receiverId: string,
    btChannelMode: BtSpeakerChannelMode,
    assignedChannels: SpeakerChannelCode[]
  ) => void;
  onAddCustomSpeaker: (
    name: string,
    btChannelMode: BtSpeakerChannelMode,
    assignedChannels: SpeakerChannelCode[]
  ) => void;
  onAddDiscovered: (receiver: (typeof EXTRA_DISCOVERABLE_RECEIVERS)[number]) => void;
  onConfigureSpeaker: (id: string) => void;
  onOpenChannelSetup: (id: string) => void;
}

const BT_MODE_OPTIONS: BtSpeakerChannelMode[] = ['single_mono', 'double_stereo', 'system_2_1'];

function sameChannels(a: SpeakerChannelCode[], b: SpeakerChannelCode[]): boolean {
  return a.length === b.length && a.every((ch, i) => ch === b[i]);
}

export function DevicesView({
  state,
  topology,
  onSetBusArchitecture,
  onUpdateSpeaker,
  onMeasureAndSync,
  onSetBtChannelMode,
  onSetAssignedChannels,
  onDisconnectSpeaker,
  onReconnectSpeaker,
  onRemoveSpeaker,
  onPairNearby,
  onAddCustomSpeaker,
  onAddDiscovered,
  onConfigureSpeaker,
  onOpenChannelSetup,
}: DevicesViewProps) {
  const [isScanning, setIsScanning] = useState(false);
  const [scanSeconds, setScanSeconds] = useState(0);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [pairingReceiverId, setPairingReceiverId] = useState<string | null>(null);
  const [pairBtModeDraft, setPairBtModeDraft] = useState<BtSpeakerChannelMode>('system_2_1');
  const [pairChannelsDraft, setPairChannelsDraft] = useState<SpeakerChannelCode[]>([
    'TFL',
    'TFR',
    'SUB3',
  ]);
  const [testingKey, setTestingKey] = useState<string | null>(null);

  // Quick Add Custom BT Speaker inline panel state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMode, setNewMode] = useState<BtSpeakerChannelMode>('system_2_1');
  const [newChannels, setNewChannels] = useState<SpeakerChannelCode[]>(['TFL', 'TFR', 'SUB3']);

  useEffect(() => {
    if (!isScanning) return;
    const interval = window.setInterval(() => {
      setScanSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isScanning]);

  useEffect(() => {
    if (!isScanning) return;
    if (scanSeconds === 2) {
      onAddDiscovered(EXTRA_DISCOVERABLE_RECEIVERS[0]);
    } else if (scanSeconds === 4) {
      onAddDiscovered(EXTRA_DISCOVERABLE_RECEIVERS[1]);
    }
  }, [isScanning, scanSeconds, onAddDiscovered]);

  const fl = topology.channelToSpeaker.FL;
  const fr = topology.channelToSpeaker.FR;
  const syncDelta = Math.abs((fr?.delayMs ?? 0.14) - (fl?.delayMs ?? 0));

  const handleNewModeChange = (mode: BtSpeakerChannelMode) => {
    setNewMode(mode);
    const options = CHANNEL_GROUP_OPTIONS[mode];
    const unused = options.find((opt) =>
      opt.channels.every((ch) => !topology.channelToSpeaker[ch])
    );
    setNewChannels(unused ? [...unused.channels] : [...options[0].channels]);
  };

  const handlePairModeChange = (mode: BtSpeakerChannelMode) => {
    setPairBtModeDraft(mode);
    const options = CHANNEL_GROUP_OPTIONS[mode];
    const unused = options.find((opt) =>
      opt.channels.every((ch) => !topology.channelToSpeaker[ch])
    );
    setPairChannelsDraft(unused ? [...unused.channels] : [...options[0].channels]);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Top 2-column Active Multi-BT Topology & RF Scanner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Unlimited Multi-Bluetooth Surround Topology Summary */}
        <section className="lg:col-span-6 bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#00e3fd]" />
              <h2 className="text-sm font-semibold text-[#dfe2ee]">
                Scalable Multi-Bluetooth Topology
              </h2>
            </div>
            <span className="font-mono text-xs font-bold text-[#ff7a00] tabular-nums">
              {topology.notation} Active
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="bg-[#0a0e16] border border-[#1c2028] rounded-xl p-2.5">
              <span className="font-mono text-[9px] text-[#768092] block">BT UNITS</span>
              <span className="font-display text-lg font-bold text-[#dfe2ee] tabular-nums">
                {topology.connectedSpeakerCount}
              </span>
            </div>
            <div className="bg-[#0a0e16] border border-[#1c2028] rounded-xl p-2.5">
              <span className="font-mono text-[9px] text-[#768092] block">BED CH</span>
              <span className="font-display text-lg font-bold text-[#00e3fd] tabular-nums">
                {topology.bedCount}
              </span>
            </div>
            <div className="bg-[#0a0e16] border border-[#1c2028] rounded-xl p-2.5">
              <span className="font-mono text-[9px] text-[#768092] block">SUBS</span>
              <span className="font-display text-lg font-bold text-[#ff7a00] tabular-nums">
                {topology.subCount}
              </span>
            </div>
            <div className="bg-[#0a0e16] border border-[#1c2028] rounded-xl p-2.5">
              <span className="font-mono text-[9px] text-[#768092] block">HEIGHT</span>
              <span className="font-display text-lg font-bold text-[#c084fc] tabular-nums">
                {topology.heightCount}
              </span>
            </div>
          </div>

          <p className="text-xs text-[#a8b2c3] leading-relaxed">
            No 5.1 limit — scale seamlessly to{' '}
            <strong className="text-[#dfe2ee]">7.1, 7.2, 7.2.2, 7.2.4, 9.2.4+</strong>. Every
            device you pair prompts for <strong className="text-[#00e3fd]">1.0 / 2.0 / 2.1</strong>{' '}
            and automatically expands your active soundfield.
          </p>
        </section>

        {/* RF Transceiver Bus Scanner */}
        <section className="lg:col-span-6 bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Radar className={`w-5 h-5 text-[#00e3fd] ${isScanning ? 'animate-spin' : ''}`} />
              <div>
                <h2 className="text-sm font-semibold text-[#dfe2ee]">RF Transceiver Bus</h2>
                <p className="font-mono text-[11px] text-[#a8b2c3]">
                  Multi-Stream LE Audio / Auracast Ready
                </p>
              </div>
            </div>
            <span className="font-mono text-xs text-[#00e3fd] tabular-nums">2.402–2.480 GHz</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setScanSeconds(0);
                setIsScanning(true);
              }}
              className={`min-h-[46px] px-4 py-2.5 rounded-xl font-mono text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap ${
                isScanning
                  ? 'bg-[#ff7a00] text-[#0a0e16]'
                  : 'bg-[#ffb68b] hover:bg-[#ff7a00] text-[#0a0e16]'
              }`}
            >
              <RefreshCw className={`w-4 h-4 shrink-0 ${isScanning ? 'animate-spin' : ''}`} />
              <span>{isScanning ? 'Probing 2.4GHz...' : 'Scan BT Speakers'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsScanning(false)}
              disabled={!isScanning}
              className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#262a33] hover:bg-[#31353e] disabled:opacity-50 text-[#dfe2ee] font-mono text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
            >
              <StopCircle className="w-4 h-4 shrink-0" />
              <span>Halt Probe</span>
            </button>
          </div>

          <div className="flex items-center justify-between bg-[#0a0e16] border border-[#1c2028] px-3.5 py-2.5 rounded-xl font-mono text-xs">
            <span className="text-[#a8b2c3] truncate flex items-center gap-2">
              <Radio className="w-3.5 h-3.5 text-[#ff7a00] shrink-0" />
              {isScanning ? 'Broadcasting BLE Adv (UUID 0x180A)' : 'Transceiver Ready'}
            </span>
            <span className="text-[#00e3fd] tabular-nums shrink-0 ml-2">
              {isScanning ? `Probe ${scanSeconds}s · CH ${37 + (scanSeconds % 3)}` : 'Standby'}
            </span>
          </div>
        </section>
      </div>

      {/* Acoustic Bus Architecture Selector */}
      <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#00e3fd]" />
            <h2 className="text-sm font-semibold text-[#dfe2ee]">Acoustic Bus Architecture</h2>
          </div>
          <span className="font-mono text-xs text-[#ffb68b]">Multi-Speaker Offload</span>
        </div>

        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          role="radiogroup"
          aria-label="Audio Routing Architecture"
        >
          {[
            {
              id: 'multi_bt_auracast' as BusArchitecture,
              title: 'Multi-BT Auracast',
              stateLabel: 'Multi-Stream',
              desc: 'Sync 3–6+ Bluetooth speakers (2.1, L+R, Single) with dual-sub routing.',
              icon: Bluetooth,
            },
            {
              id: 'dual_a2dp' as BusArchitecture,
              title: 'Dual-A2DP Direct',
              stateLabel: 'Legacy 2-Sink',
              desc: '2-Ch hardware sink streaming via SoC DSP with virtual surrounds.',
              icon: Radio,
            },
            {
              id: 'usb_dac' as BusArchitecture,
              title: 'USB-C Discrete DAC',
              stateLabel: 'DAC Ready',
              desc: '8-Channel asynchronous 192kHz / 24-bit bypass with zero BT jitter.',
              icon: Usb,
            },
            {
              id: 'wifi_rtsp' as BusArchitecture,
              title: 'Wi-Fi RTSP Bridge',
              stateLabel: 'Standby',
              desc: 'Up to 12 endpoints over 5GHz Wi-Fi with sub-2ms PTP clock sync.',
              icon: Wifi,
            },
          ].map((mode) => {
            const Icon = mode.icon;
            const selected = state.busArchitecture === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onSetBusArchitecture(mode.id)}
                className={`p-3.5 rounded-xl text-left flex flex-col gap-1.5 transition-all cursor-pointer ${
                  selected
                    ? 'bg-[#262a33] ring-1 ring-[#ff7a00]/60'
                    : 'bg-[#0a0e16] hover:bg-[#1c2028] border border-[#262a33]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#dfe2ee] truncate">
                    {mode.title}
                  </span>
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      selected ? 'text-[#ff7a00]' : 'text-[#768092]'
                    }`}
                  />
                </div>
                <span
                  className={`font-mono text-[11px] font-bold ${
                    selected ? 'text-[#ff7a00]' : 'text-[#00e3fd]'
                  }`}
                >
                  {selected ? 'Active Route' : mode.stateLabel}
                </span>
                <p className="text-xs text-[#a8b2c3] leading-relaxed">{mode.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Multi-Speaker Synchronization & Latency Compensation Engine */}
      <BluetoothSyncPanel
        speakers={state.speakers}
        onMeasureAndSync={onMeasureAndSync}
        onUpdateSpeaker={onUpdateSpeaker}
      />

      {/* Configured Multi-Bluetooth Speaker Array & Nearby Receivers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: Configured Bluetooth Speaker Array */}
        <section className="lg:col-span-7 flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div>
              <h2 className="text-base font-bold text-[#dfe2ee]">
                Connected Bluetooth Speaker Array
              </h2>
              <span className="font-mono text-[11px] text-[#a8b2c3] tabular-nums">
                Active Topology: {topology.notation} · {topology.subCount} Sub
                {topology.subCount === 1 ? ' (1 no)' : `s (${topology.subCount} nos)`}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowAddForm((v) => !v);
                handleNewModeChange('system_2_1');
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff8a1f] text-[#0a0e16] font-mono text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add Bluetooth Speaker
            </button>
          </div>

          {/* Inline Add Custom Bluetooth Speaker Form */}
          {showAddForm && (
            <div className="bg-[#181c24] border border-[#00e3fd]/50 rounded-2xl p-4 flex flex-col gap-3.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[#00e3fd]">
                  Add Extra Bluetooth Speaker (e.g. SL+SR or 2nd 2.1 Sub)
                </span>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  aria-label="Close add speaker form"
                  className="w-7 h-7 rounded-lg bg-[#262a33] text-[#a8b2c3] hover:text-[#dfe2ee] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="new-bt-name" className="font-mono text-[11px] text-[#a8b2c3]">
                  Speaker Name
                </label>
                <input
                  id="new-bt-name"
                  type="text"
                  placeholder="e.g. BT Speaker 4 (2.1 Sub 2) or Rear Surround Pair"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="h-10 px-3 rounded-lg bg-[#0a0e16] border border-[#31353e] text-sm text-[#dfe2ee] focus:outline-none focus:border-[#00e3fd]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="font-mono text-[11px] text-[#a8b2c3]">
                  1. Is this Bluetooth device 1.0, 2.0, or 2.1?
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {BT_MODE_OPTIONS.map((modeId) => (
                    <button
                      key={modeId}
                      type="button"
                      onClick={() => handleNewModeChange(modeId)}
                      className={`min-h-[38px] px-2 py-1.5 rounded-lg font-mono text-xs font-bold cursor-pointer truncate ${
                        newMode === modeId
                          ? 'bg-[#ff7a00] text-[#0a0e16]'
                          : 'bg-[#0a0e16] hover:bg-[#262a33] text-[#a8b2c3]'
                      }`}
                    >
                      {BT_CHANNEL_MODE_META[modeId].shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="font-mono text-[11px] text-[#a8b2c3]">
                  Assign Channel Group
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CHANNEL_GROUP_OPTIONS[newMode].map((opt) => {
                    const active = sameChannels(newChannels, opt.channels);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setNewChannels([...opt.channels])}
                        className={`px-3 py-1.5 rounded-lg font-mono text-xs font-bold cursor-pointer ${
                          active
                            ? 'bg-[#00e3fd] text-[#0a0e16]'
                            : 'bg-[#0a0e16] hover:bg-[#262a33] text-[#dfe2ee]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-3.5 py-2 rounded-lg bg-[#262a33] text-[#dfe2ee] font-mono text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAddCustomSpeaker(
                      newName.trim() ||
                        `BT Speaker ${state.speakers.length + 1} (${BT_CHANNEL_MODE_META[newMode].shortLabel})`,
                      newMode,
                      newChannels
                    );
                    setNewName('');
                    setShowAddForm(false);
                  }}
                  className="px-4 py-2 rounded-lg bg-[#00e3fd] text-[#0a0e16] font-mono text-xs font-bold cursor-pointer"
                >
                  Connect &amp; Map ({formatAssignedChannels(newChannels)})
                </button>
              </div>
            </div>
          )}

          {/* Speaker Cards */}
          <div className="flex flex-col gap-3.5">
            {state.speakers.length === 0 && (
              <div className="bg-[#141820] border border-dashed border-[#31353e] rounded-2xl p-8 flex flex-col items-center text-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#181c24] border border-[#262a33] flex items-center justify-center text-[#768092]">
                  <Bluetooth className="w-6 h-6" />
                </div>
                <div className="flex flex-col gap-1">
                  <h3 className="text-base font-bold text-[#dfe2ee]">
                    No Bluetooth Device Connected
                  </h3>
                  <p className="text-xs text-[#a8b2c3] max-w-md leading-relaxed">
                    Audio playback through the phone speaker is disabled. Pair a Bluetooth speaker
                    from <strong className="text-[#00e3fd]">Available Nearby Receivers</strong> on
                    the right or tap <strong className="text-[#ffb68b]">Add Bluetooth Speaker</strong>{' '}
                    above to start playing.
                  </p>
                </div>
              </div>
            )}
            {state.speakers.map((device, idx) => {
              const isConnected = device.status === 'connected';
              const hasSub =
                device.btChannelMode === 'system_2_1' ||
                device.assignedChannels.some((ch) => SPEAKER_CHANNEL_META[ch].isSub);
              const groupOptions = CHANNEL_GROUP_OPTIONS[device.btChannelMode];

              return (
                <div
                  key={device.id}
                  className={`rounded-2xl p-4 border flex flex-col gap-3.5 transition-colors ${
                    isConnected
                      ? 'bg-[#181c24] border-[#262a33]'
                      : 'bg-[#141820] border-[#1c2028] opacity-80'
                  }`}
                >
                  {/* Header Row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 relative ${
                          isConnected
                            ? 'bg-[#262a33] text-[#ff7a00]'
                            : 'bg-[#0a0e16] text-[#768092]'
                        }`}
                      >
                        <Speaker className="w-5 h-5" />
                        <span
                          className={`absolute -top-1 -right-1 w-4 h-4 rounded-full font-mono text-[10px] font-bold flex items-center justify-center ${
                            isConnected
                              ? 'bg-[#00e3fd] text-[#0a0e16]'
                              : 'bg-[#31353e] text-[#a8b2c3]'
                          }`}
                        >
                          {idx + 1}
                        </span>
                      </div>

                      <div className="flex flex-col min-w-0">
                        {renamingId === device.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              aria-label="Rename speaker"
                              className="h-8 px-2.5 rounded bg-[#0a0e16] border border-[#00e3fd] text-sm text-[#dfe2ee] w-48 focus:outline-none"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (renameDraft.trim()) {
                                  onUpdateSpeaker(device.id, { name: renameDraft.trim() });
                                }
                                setRenamingId(null);
                              }}
                              aria-label="Save name"
                              className="w-8 h-8 rounded bg-[#00e3fd] text-[#0a0e16] flex items-center justify-center cursor-pointer"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingId(null)}
                              aria-label="Cancel rename"
                              className="w-8 h-8 rounded bg-[#262a33] text-[#dfe2ee] flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-base font-bold text-[#dfe2ee] truncate">
                              {device.name}
                            </span>
                            <span className="font-mono text-xs font-bold text-[#ffb68b]">
                              {formatAssignedChannels(device.assignedChannels)}
                            </span>
                          </div>
                        )}
                        <span className="font-mono text-[11px] text-[#768092] mt-0.5 tabular-nums">
                          MAC: {device.id} · {BT_CHANNEL_MODE_META[device.btChannelMode].channelsBadge}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`font-mono text-[11px] font-bold shrink-0 ${
                        isConnected ? 'text-[#00e3fd]' : 'text-[#768092]'
                      }`}
                    >
                      {isConnected ? 'Connected' : 'Offline'}
                    </span>
                  </div>

                  {/* Telemetry + Channel Routing Controls */}
                  {isConnected ? (
                    <div className="flex flex-col gap-3">
                      <div className="grid grid-cols-3 gap-2 bg-[#0a0e16] p-3 rounded-xl border border-[#1c2028]">
                        <div>
                          <span className="font-mono text-[10px] text-[#768092] block">BATTERY</span>
                          <span className="font-mono text-xs font-bold text-[#dfe2ee] flex items-center gap-1 mt-0.5 tabular-nums">
                            <BatteryCharging className="w-3.5 h-3.5 text-[#ffb68b]" />
                            {device.battery ?? 85}%
                          </span>
                        </div>
                        <div>
                          <span className="font-mono text-[10px] text-[#768092] block">CODEC</span>
                          <span className="font-mono text-xs font-bold text-[#00e3fd] block mt-0.5 truncate">
                            {device.codec}
                          </span>
                        </div>
                        <div>
                          <span className="font-mono text-[10px] text-[#768092] block">LATENCY</span>
                          <span className="font-mono text-xs font-bold text-[#dfe2ee] block mt-0.5 tabular-nums">
                            {device.latencyMs} ms
                          </span>
                        </div>
                      </div>

                      {/* Bluetooth Speaker Hardware Mode & Channel Assignment */}
                      <div className="bg-[#0a0e16] border border-[#262a33] rounded-xl p-3 flex flex-col gap-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-[#a8b2c3]">
                            Speaker Type &amp; Channel Mapping
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenChannelSetup(device.id)}
                            className="font-mono text-[11px] font-bold text-[#00e3fd] hover:underline cursor-pointer"
                          >
                            Setup Wizard
                          </button>
                        </div>

                        {/* 3-Way Hardware Type Switcher */}
                        <div
                          className="grid grid-cols-3 gap-1.5"
                          role="group"
                          aria-label="Bluetooth speaker type"
                        >
                          {BT_MODE_OPTIONS.map((modeId) => {
                            const active = device.btChannelMode === modeId;
                            return (
                              <button
                                key={modeId}
                                type="button"
                                onClick={() => onSetBtChannelMode(device.id, modeId)}
                                className={`min-h-[36px] px-2 py-1 rounded-lg font-mono text-[11px] font-bold transition-all cursor-pointer truncate ${
                                  active
                                    ? 'bg-[#ff7a00] text-[#0a0e16]'
                                    : 'bg-[#181c24] hover:bg-[#262a33] text-[#a8b2c3] hover:text-[#dfe2ee]'
                                }`}
                              >
                                {BT_CHANNEL_MODE_META[modeId].shortLabel}
                              </button>
                            );
                          })}
                        </div>

                        {/* Exact Surround Channel Group Picker */}
                        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#1c2028]">
                          {groupOptions.map((opt) => {
                            const active = sameChannels(device.assignedChannels, opt.channels);
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => onSetAssignedChannels(device.id, opt.channels)}
                                className={`px-2.5 py-1 rounded-md font-mono text-[11px] font-bold transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[#00e3fd] text-[#0a0e16]'
                                    : 'bg-[#181c24] hover:bg-[#262a33] text-[#a8b2c3] hover:text-[#dfe2ee]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>

                        {/* Sub Bass Drive when 2.1 or Sub assigned */}
                        {hasSub && (
                          <div className="pt-2 border-t border-[#1c2028] flex flex-col gap-1.5">
                            <div className="flex items-center justify-between font-mono text-[11px]">
                              <span className="text-[#a8b2c3]">
                                Sub Bass Drive ({state.crossoverHz}Hz LFE)
                              </span>
                              <span className="text-[#ffb68b] font-bold tabular-nums">
                                {device.subGainDb > 0 ? '+' : ''}
                                {device.subGainDb.toFixed(1)} dB
                              </span>
                            </div>
                            <input
                              type="range"
                              aria-label={`${device.name} subwoofer level`}
                              min={-6}
                              max={12}
                              step={0.5}
                              value={device.subGainDb}
                              onChange={(e) =>
                                onUpdateSpeaker(device.id, {
                                  subGainDb: parseFloat(e.target.value),
                                })
                              }
                              className="w-full h-1.5 bg-[#1c2028] rounded-lg kv-slider kv-slider-amber"
                            />
                          </div>
                        )}

                        {/* Live Per-Channel Test Triggers */}
                        <div className="pt-2 border-t border-[#1c2028] flex flex-wrap gap-1.5">
                          {device.assignedChannels.map((ch) => {
                            const key = `${device.id}-${ch}`;
                            const playing = testingKey === key;
                            const isSubCh = SPEAKER_CHANNEL_META[ch].isSub;
                            return (
                              <button
                                key={ch}
                                type="button"
                                onClick={() => {
                                  setTestingKey(key);
                                  audioEngine.playChannelTest(
                                    ch,
                                    isSubCh ? 'sub' : 'pink',
                                    1400,
                                    device.phaseInverted,
                                    state.crossoverHz,
                                    () => setTestingKey((cur) => (cur === key ? null : cur))
                                  );
                                }}
                                className={`flex-1 min-w-[82px] min-h-[34px] px-2.5 rounded-lg font-mono text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                                  playing
                                    ? isSubCh
                                      ? 'bg-[#ff7a00] text-[#0a0e16]'
                                      : 'bg-[#00e3fd] text-[#0a0e16]'
                                    : 'bg-[#181c24] hover:bg-[#262a33] text-[#dfe2ee]'
                                }`}
                              >
                                <Volume2 className="w-3 h-3 shrink-0" />
                                <span>Test {SPEAKER_CHANNEL_META[ch].shortLabel}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-[#0a0e16] p-3 rounded-xl border border-[#1c2028] flex items-center justify-between gap-2 text-xs">
                      <span className="text-[#a8b2c3]">
                        Offline · Last seen {device.lastSeen ?? 'recently'} · Role:{' '}
                        {formatAssignedChannels(device.assignedChannels)}
                      </span>
                      {device.battery !== null && (
                        <span className="font-mono text-[#dfe2ee] tabular-nums shrink-0">
                          {device.battery}%
                        </span>
                      )}
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(device.id);
                          setRenameDraft(device.name);
                        }}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#262a33] hover:bg-[#31353e] text-[#dfe2ee] font-mono text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Rename
                      </button>
                      <button
                        type="button"
                        onClick={() => onConfigureSpeaker(device.id)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#262a33] hover:bg-[#31353e] text-[#00e3fd] font-mono text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        Tune
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveSpeaker(device.id)}
                        aria-label={`Remove ${device.name}`}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#262a33] hover:bg-[#ff5252]/20 text-[#a8b2c3] hover:text-[#ffb4ab] font-mono text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {isConnected ? (
                      <button
                        type="button"
                        onClick={() => onDisconnectSpeaker(device.id)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#262a33] hover:bg-[#ff5252]/20 text-[#ffb4ab] font-mono text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Unlink className="w-3.5 h-3.5" />
                        Disconnect
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onReconnectSpeaker(device.id)}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff8a1f] text-[#0a0e16] font-mono text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        Reconnect
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* RIGHT: Available Nearby Receivers & Sync Clock */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#dfe2ee]">Available Nearby Receivers</h2>
                <span className="font-mono text-[11px] text-[#a8b2c3]">
                  Pair extra SL+SR or 2nd 2.1 speaker for SUB 2
                </span>
              </div>
              <span className="font-mono text-xs text-[#00e3fd] tabular-nums shrink-0">
                {state.nearbyReceivers.length} Ready
              </span>
            </div>

            {state.nearbyReceivers.length === 0 ? (
              <div className="bg-[#0a0e16] rounded-xl p-6 text-center border border-[#1c2028]">
                <p className="text-sm text-[#a8b2c3]">
                  All detected Bluetooth speakers are paired in your surround array.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setScanSeconds(0);
                    setIsScanning(true);
                  }}
                  className="mt-3 px-4 py-2 rounded-lg bg-[#262a33] text-[#00e3fd] font-mono text-xs font-bold cursor-pointer"
                >
                  Scan for More Speakers
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {state.nearbyReceivers.map((rx) => {
                  const isPairingThis = pairingReceiverId === rx.id;
                  const strong = rx.signalLabel === 'Strong';
                  return (
                    <div
                      key={rx.id}
                      className="bg-[#0a0e16] border border-[#262a33] rounded-xl p-3.5 flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-lg bg-[#1c2028] flex items-center justify-center shrink-0 text-[#ffb68b]">
                            <Speaker className="w-5 h-5" />
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="text-sm font-semibold text-[#dfe2ee] truncate">
                              {rx.name}
                            </span>
                            <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums mt-0.5 flex-wrap">
                              <span className={strong ? 'text-[#00e3fd]' : 'text-[#a8b2c3]'}>
                                {rx.rssi} dBm
                              </span>
                              <span className="text-[#768092]" aria-hidden="true">·</span>
                              <span className="text-[#ffb68b]">
                                {formatAssignedChannels(rx.suggestedChannels)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (isPairingThis) {
                              setPairingReceiverId(null);
                            } else {
                              setPairingReceiverId(rx.id);
                              setPairBtModeDraft(rx.suggestedMode);
                              setPairChannelsDraft([...rx.suggestedChannels]);
                            }
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#262a33] hover:bg-[#ff7a00] hover:text-[#0a0e16] text-[#00e3fd] font-mono text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <PlusCircle className="w-3.5 h-3.5" />
                          Pair &amp; Map
                        </button>
                      </div>

                      {isPairingThis && (
                        <div className="pt-3 border-t border-[#1c2028] flex flex-col gap-3">
                          <div className="flex flex-col gap-1.5">
                            <span className="font-mono text-[11px] text-[#a8b2c3]">
                              1. Is this Bluetooth device 1.0, 2.0, or 2.1?
                            </span>
                            <div className="grid grid-cols-3 gap-1.5">
                              {BT_MODE_OPTIONS.map((modeId) => (
                                <button
                                  key={modeId}
                                  type="button"
                                  onClick={() => handlePairModeChange(modeId)}
                                  className={`min-h-[34px] px-2 py-1 rounded-lg font-mono text-[11px] font-bold cursor-pointer truncate ${
                                    pairBtModeDraft === modeId
                                      ? 'bg-[#ff7a00] text-[#0a0e16]'
                                      : 'bg-[#181c24] text-[#a8b2c3] hover:text-[#dfe2ee]'
                                  }`}
                                >
                                  {BT_CHANNEL_MODE_META[modeId].shortLabel}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex flex-col gap-1.5">
                            <span className="font-mono text-[11px] text-[#a8b2c3]">
                              2. Assign Channel Group:
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {CHANNEL_GROUP_OPTIONS[pairBtModeDraft].map((opt) => {
                                const active = sameChannels(pairChannelsDraft, opt.channels);
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setPairChannelsDraft([...opt.channels])}
                                    className={`px-2.5 py-1 rounded-md font-mono text-[11px] font-bold cursor-pointer ${
                                      active
                                        ? 'bg-[#00e3fd] text-[#0a0e16]'
                                        : 'bg-[#181c24] text-[#dfe2ee] hover:bg-[#262a33]'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              onPairNearby(rx.id, pairBtModeDraft, pairChannelsDraft);
                              setPairingReceiverId(null);
                            }}
                            className="w-full min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#00e3fd] text-[#0a0e16] font-mono text-xs font-bold cursor-pointer"
                          >
                            Connect as {formatAssignedChannels(pairChannelsDraft)}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Inter-Channel Sync Clock Telemetry */}
          <section className="bg-[#0a0e16] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between font-mono text-xs">
              <span className="text-[#a8b2c3]">Inter-Speaker Sync Clock</span>
              <span className="text-[#ffb68b] font-bold tabular-nums">
                ±{syncDelta.toFixed(2)} ms Delay Comp
              </span>
            </div>
            <div className="w-full bg-[#262a33] h-2 rounded-full overflow-hidden flex">
              <div className="bg-[#00e3fd] h-full w-[48%]" />
              <div className="bg-[#ff7a00] h-full w-[52%]" />
            </div>
            <div className="flex items-center justify-between font-mono text-[11px] text-[#768092] tabular-nums">
              <span>FL/FR: {(fl?.delayMs ?? 0).toFixed(2)}ms Ref</span>
              <span>Subs: {topology.subCount} Active</span>
              <span>Buffer: 128 spls</span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
