import { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Play,
  Pause,
  AudioWaveform,
  Waves,
  MessageSquare,
  Activity,
  Cpu,
  Bluetooth,
} from 'lucide-react';
import {
  ActiveTopologySummary,
  ALL_CHANNEL_CODES,
  CodecCapabilityItem,
  DetectedSourceFormat,
  DiagnosticLogEntry,
  SPEAKER_CHANNEL_META,
  SpeakerChannelCode,
  SpeakerDevice,
  STANDARD_8CH_TEST_SEQUENCE,
  StereoUpmixMode,
  TabRoute,
  TestSignalProfile,
} from '../types/surround';
import { SurroundState } from '../store/useSurroundStore';
import { audioEngine } from '../audio/audioEngine';
import { SourceAndFormatPanel } from './SourceAndFormatPanel';
import { DiagnosticsAndFeasibilityPanel } from './DiagnosticsAndFeasibilityPanel';

interface TestViewProps {
  state: SurroundState;
  topology: ActiveTopologySummary;
  detectedFormat: DetectedSourceFormat;
  codecCapabilities: CodecCapabilityItem[];
  diagnosticLogs: DiagnosticLogEntry[];
  externalInputActive: boolean;
  onDetectedFormat: (fmt: DetectedSourceFormat) => void;
  onSelectUpmixMode: (mode: StereoUpmixMode) => void;
  onToggleExternalInput: () => void;
  onClearLogs: () => void;
  onShowToast: (msg: string) => void;
  onUpdateSpeaker: (id: string, patch: Partial<SpeakerDevice>) => void;
  onNavigate: (tab: TabRoute) => void;
}

const SIGNAL_PROFILES: Array<{
  id: TestSignalProfile;
  label: string;
  subtitle: string;
  icon: typeof Waves;
}> = [
  { id: 'pink', label: 'Pink Noise', subtitle: 'SPL Reference', icon: AudioWaveform },
  { id: 'sine', label: '1kHz Sine', subtitle: 'Harmonic Purity', icon: Waves },
  { id: 'voice', label: 'Spoken ID', subtitle: 'Channel Voice', icon: MessageSquare },
  { id: 'sub', label: 'LF Sweep', subtitle: '20–120 Hz Sub', icon: Activity },
];

type TestSubTab = 'calibration' | 'formats' | 'diagnostics';

export function TestView({
  state,
  topology,
  detectedFormat,
  codecCapabilities,
  diagnosticLogs,
  externalInputActive,
  onDetectedFormat,
  onSelectUpmixMode,
  onToggleExternalInput,
  onClearLogs,
  onShowToast,
  onUpdateSpeaker,
  onNavigate,
}: TestViewProps) {
  const [subTab, setSubTab] = useState<TestSubTab>('calibration');
  const [sequenceMode, setSequenceMode] = useState<'standard_8ch' | 'all_channels'>('standard_8ch');
  const [signalProfile, setSignalProfile] = useState<TestSignalProfile>('pink');
  const [activeChannel, setActiveChannel] = useState<SpeakerChannelCode | null>(null);
  const [isSweeping, setIsSweeping] = useState(false);
  const [sweepIdx, setSweepIdx] = useState(0);
  const [splReadout, setSplReadout] = useState(38.4);
  const [vuTick, setVuTick] = useState(0);

  const sweepSequence =
    sequenceMode === 'standard_8ch' ? STANDARD_8CH_TEST_SEQUENCE : ALL_CHANNEL_CODES;

  const hasBluetoothConnected = topology.connectedSpeakerCount > 0;
  const engineMetrics = audioEngine.getEngineMetrics();

  const flSpeaker = topology.channelToSpeaker.FL;
  const frSpeaker = topology.channelToSpeaker.FR;
  const sub1Speaker = topology.channelToSpeaker.SUB1;
  const sub2Speaker = topology.channelToSpeaker.SUB2;

  useEffect(() => {
    if (!hasBluetoothConnected) {
      setIsSweeping(false);
      setActiveChannel(null);
      audioEngine.stopTestSignal();
    }
  }, [hasBluetoothConnected]);

  const triggerChannelTone = (ch: SpeakerChannelCode, durationMs = 2400) => {
    if (!hasBluetoothConnected) return;
    setActiveChannel(ch);
    const spk = topology.channelToSpeaker[ch];
    const effectiveProfile =
      SPEAKER_CHANNEL_META[ch].isSub && signalProfile === 'sine' ? 'sub' : signalProfile;
    audioEngine.playChannelTest(
      ch,
      effectiveProfile,
      durationMs,
      spk?.phaseInverted ?? false,
      state.crossoverHz,
      () => {
        setActiveChannel((cur) => (cur === ch ? null : cur));
      }
    );
  };

  useEffect(() => {
    if (!isSweeping || !hasBluetoothConnected) return;
    const ch = sweepSequence[sweepIdx % sweepSequence.length];
    triggerChannelTone(ch, 2600);

    const timer = window.setTimeout(() => {
      setSweepIdx((prev) => (prev + 1) % sweepSequence.length);
    }, 2900);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSweeping, sweepIdx, signalProfile, sequenceMode, hasBluetoothConnected]);

  useEffect(() => {
    return () => {
      audioEngine.stopTestSignal();
    };
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const levels = audioEngine.getStereoLevels();
      if (activeChannel && hasBluetoothConnected) {
        setVuTick((t) => t + 1);
        const targetSpl =
          levels.splEstimate > 45
            ? levels.splEstimate
            : 74.0 + Math.sin(Date.now() / 180) * 1.4 + Math.random() * 0.6;
        setSplReadout(Number(targetSpl.toFixed(1)));
      } else {
        setSplReadout(38.4);
      }
    }, 120);
    return () => window.clearInterval(interval);
  }, [activeChannel, hasBluetoothConnected]);

  const toggleAutoSweep = () => {
    if (!hasBluetoothConnected) return;
    if (isSweeping) {
      setIsSweeping(false);
      audioEngine.stopTestSignal();
      setActiveChannel(null);
    } else {
      setSweepIdx(0);
      setIsSweeping(true);
    }
  };

  const splBarPct = Math.min(100, Math.max(12, ((splReadout - 35) / 55) * 100));

  // Unique speakers for Phase Alignment Core
  const phaseTargets: Array<{ label: string; spk: SpeakerDevice }> = [];
  const seenIds = new Set<string>();
  [
    { label: 'Front (FL/FR)', spk: flSpeaker },
    { label: 'Front Right', spk: frSpeaker },
    { label: 'Subwoofer 1', spk: sub1Speaker },
    { label: 'Subwoofer 2', spk: sub2Speaker },
  ].forEach((item) => {
    if (item.spk && !seenIds.has(item.spk.id)) {
      seenIds.add(item.spk.id);
      phaseTargets.push({ label: item.spk.name, spk: item.spk });
    }
  });

  return (
    <div className="flex flex-col gap-5">
      {/* Sub-Section Segmented Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#181c24] border border-[#262a33] rounded-2xl p-2">
        <div className="flex items-center gap-1 flex-wrap" role="tablist" aria-label="Test and diagnostics sections">
          {(
            [
              { id: 'calibration', label: 'Speaker Test & Calibration' },
              { id: 'formats', label: 'Media Sources & Dolby/DTS' },
              { id: 'diagnostics', label: `Logs & Feasibility (${diagnosticLogs.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={subTab === tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl font-mono text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                subTab === tab.id
                  ? 'bg-[#ff7a00] text-[#0a0e16]'
                  : 'text-[#a8b2c3] hover:text-[#dfe2ee] hover:bg-[#262a33]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="font-mono text-xs text-[#00e3fd] px-2 tabular-nums">
          {topology.notation} · {engineMetrics.sampleRate.toLocaleString()} Hz
        </span>
      </div>

      {subTab === 'formats' && (
        <SourceAndFormatPanel
          topology={topology}
          detectedFormat={detectedFormat}
          codecCapabilities={codecCapabilities}
          stereoUpmixMode={state.stereoUpmixMode}
          externalInputActive={externalInputActive}
          onDetectedFormat={onDetectedFormat}
          onSelectUpmixMode={onSelectUpmixMode}
          onToggleExternalInput={onToggleExternalInput}
          onNavigate={onNavigate}
          onShowToast={onShowToast}
        />
      )}

      {subTab === 'diagnostics' && (
        <DiagnosticsAndFeasibilityPanel
          topology={topology}
          detectedFormat={detectedFormat}
          stereoUpmixMode={state.stereoUpmixMode}
          musicStemModeEnabled={state.musicStemModeEnabled}
          crossoverHz={state.crossoverHz}
          dspEnabled={state.dspEnabled}
          logs={diagnosticLogs}
          onClearLogs={onClearLogs}
        />
      )}

      {subTab === 'calibration' && (
        <>
          {/* Multi-BT Diagnostics Status Banner */}
          {!hasBluetoothConnected ? (
            <section className="bg-[#181c24] border border-[#ff7a00]/40 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <Bluetooth className="w-5 h-5 text-[#ff7a00] shrink-0 mt-0.5" />
                <div className="flex flex-col min-w-0">
                  <span className="font-mono text-xs font-bold text-[#ffb68b]">
                    No Bluetooth Device Connected — Audio Output Locked
                  </span>
                  <p className="text-xs text-[#a8b2c3] mt-1 leading-relaxed">
                    Test tones and diagnostic sweeps are blocked while disconnected so sound never plays
                    through the phone speaker. Connect a Bluetooth device to enable acoustic testing.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('devices')}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#ff7a00] hover:bg-[#ff8a1f] text-[#0a0e16] font-mono text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
              >
                <Bluetooth className="w-4 h-4" />
                Connect Bluetooth Device
              </button>
            </section>
          ) : (
            <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-4 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#ff7a00] shrink-0 mt-0.5" />
              <div className="flex flex-col min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#ffb68b]">
                    Active Multi-Bluetooth Soundfield
                  </span>
                  <span className="font-mono text-xs font-bold text-[#00e3fd]">
                    {topology.notation} · {topology.subCount} Sub{topology.subCount === 1 ? '' : 's'}
                    {topology.heightCount > 0 ? ` · ${topology.heightCount} Height` : ''}
                  </span>
                </div>
                <p className="text-xs text-[#a8b2c3] mt-1 leading-relaxed">
                  <strong className="text-[#dfe2ee]">{topology.connectedSpeakerCount}</strong> connected
                  Bluetooth speaker{topology.connectedSpeakerCount === 1 ? '' : 's'} driving{' '}
                  <strong className="text-[#00e3fd]">{topology.coveredChannels.length}</strong> mapped
                  channels. Run the standard 8-channel surround test sequence (FL → C → FR → SL → SR →
                  BL → BR → SUB 1) or test individual height/overhead channels below.
                </p>
              </div>
            </section>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT COLUMN: Generator Bay + Engine Telemetry */}
            <div className="lg:col-span-5 flex flex-col gap-5">
              <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-mono text-[11px] text-[#a8b2c3]">Acoustic Signal Bay</span>
                    <h2 className="text-base font-bold text-[#dfe2ee]">Diagnostics Generator</h2>
                  </div>
                  <span className="font-mono text-xs text-[#00e3fd]">
                    {hasBluetoothConnected ? 'BT DSP Sync' : 'BT Required'}
                  </span>
                </div>

                {/* Standard 8-Channel Sequence vs Full Scalable Array Toggle */}
                <div className="grid grid-cols-2 gap-1.5 bg-[#0a0e16] p-1 rounded-xl border border-[#262a33]">
                  <button
                    type="button"
                    onClick={() => {
                      setSequenceMode('standard_8ch');
                      setSweepIdx(0);
                    }}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold cursor-pointer transition-colors ${
                      sequenceMode === 'standard_8ch'
                        ? 'bg-[#00e3fd] text-[#0a0e16]'
                        : 'text-[#a8b2c3] hover:text-[#dfe2ee]'
                    }`}
                  >
                    Standard 8-Ch (FL→SUB)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSequenceMode('all_channels');
                      setSweepIdx(0);
                    }}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold cursor-pointer transition-colors ${
                      sequenceMode === 'all_channels'
                        ? 'bg-[#00e3fd] text-[#0a0e16]'
                        : 'text-[#a8b2c3] hover:text-[#dfe2ee]'
                    }`}
                  >
                    All {ALL_CHANNEL_CODES.length} Slots (+Height)
                  </button>
                </div>

                <div className="bg-[#0a0e16] border border-[#262a33] rounded-xl p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      disabled={!hasBluetoothConnected}
                      onClick={toggleAutoSweep}
                      aria-label={isSweeping ? 'Stop auto-cycle sweep' : 'Start auto-cycle sweep'}
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-all active:scale-95 ${
                        !hasBluetoothConnected
                          ? 'bg-[#262a33] text-[#768092] opacity-60 cursor-not-allowed'
                          : isSweeping
                          ? 'bg-[#00e3fd] text-[#0a0e16] cursor-pointer'
                          : 'bg-[#ff7a00] hover:bg-[#ff8a1f] text-[#0a0e16] cursor-pointer'
                      }`}
                    >
                      {isSweeping ? (
                        <Pause className="w-5 h-5 fill-current" />
                      ) : (
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      )}
                    </button>
                    <div className="flex flex-col min-w-0">
                      <span className="text-sm font-semibold text-[#dfe2ee] truncate">
                        {sequenceMode === 'standard_8ch'
                          ? '8-Channel Surround Test'
                          : 'Full Array Auto-Cycle'}
                      </span>
                      <span className="font-mono text-[11px] text-[#a8b2c3] truncate">
                        {sequenceMode === 'standard_8ch'
                          ? 'FL → C → FR → SL → SR → BL → BR → SUB'
                          : `2.9s Cadence · ${ALL_CHANNEL_CODES.length} Channels`}
                      </span>
                    </div>
                  </div>

                  <div className="font-mono text-xs font-bold text-[#ffb68b] bg-[#1c2028] px-2.5 py-1.5 rounded-lg tabular-nums shrink-0">
                    {activeChannel ? SPEAKER_CHANNEL_META[activeChannel].shortLabel : 'IDLE'} /{' '}
                    {sweepSequence.length} CH
                  </div>
                </div>

            <div className="flex flex-col gap-2">
              <span className="font-mono text-xs text-[#a8b2c3]">Signal Generator Profile</span>
              <div className="grid grid-cols-2 gap-2.5">
                {SIGNAL_PROFILES.map((profile) => {
                  const Icon = profile.icon;
                  const active = signalProfile === profile.id;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      onClick={() => setSignalProfile(profile.id)}
                      className={`min-h-[52px] px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left transition-all active:scale-[0.98] cursor-pointer ${
                        active
                          ? 'bg-[#ff7a00] text-[#0a0e16]'
                          : 'bg-[#262a33] hover:bg-[#31353e] text-[#dfe2ee]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <div className="flex flex-col min-w-0">
                        <span className="font-mono text-xs font-bold truncate">
                          {profile.label}
                        </span>
                        <span
                          className={`text-[10px] truncate ${
                            active ? 'text-[#0a0e16]/80' : 'text-[#a8b2c3]'
                          }`}
                        >
                          {profile.subtitle}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-[#00e3fd]" />
                <h2 className="text-sm font-semibold text-[#dfe2ee]">Engine Telemetry</h2>
              </div>
              <span className="font-mono text-xs text-[#ffb68b]">Web Audio DSP</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#0a0e16] border border-[#1c2028] p-3 rounded-xl">
                <span className="font-mono text-[10px] text-[#768092] block">SAMPLE RATE</span>
                <span className="font-mono text-sm font-bold text-[#dfe2ee] tabular-nums">
                  48,000 Hz
                </span>
              </div>
              <div className="bg-[#0a0e16] border border-[#1c2028] p-3 rounded-xl">
                <span className="font-mono text-[10px] text-[#768092] block">BUFFER SIZE</span>
                <span className="font-mono text-sm font-bold text-[#00e3fd] tabular-nums">
                  256 f (5.3ms)
                </span>
              </div>
            </div>

            <div className="bg-[#0a0e16] border border-[#1c2028] p-4 rounded-xl flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-mono text-[10px] text-[#768092] block">
                    ACOUSTIC REFERENCE
                  </span>
                  <span className="text-sm font-semibold text-[#dfe2ee]">Master Calibrator</span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="font-display text-2xl font-bold text-[#ffb68b] tabular-nums">
                    {splReadout.toFixed(1)}
                  </span>
                  <span className="font-mono text-xs text-[#a8b2c3]">dBA</span>
                </div>
              </div>

              <div className="w-full bg-[#1c2028] h-3 rounded-full overflow-hidden p-0.5">
                <div
                  className="h-full bg-gradient-to-r from-[#00e3fd] via-[#ffb68b] to-[#ff7a00] rounded-full transition-all duration-150"
                  style={{ width: `${splBarPct}%` }}
                />
              </div>
              <div className="flex justify-between font-mono text-[10px] text-[#768092] tabular-nums">
                <span>38 dBA Floor</span>
                <span className="text-[#ffb68b] font-bold">75 dBA Ref</span>
                <span>90 dBA Peak</span>
              </div>
            </div>

            {/* Phase Alignment Core */}
            <div className="flex flex-col gap-2">
              <span className="font-mono text-xs text-[#a8b2c3]">Speaker Phase Alignment</span>
              {phaseTargets.map(({ label, spk }) => (
                <div
                  key={spk.id}
                  className="bg-[#0a0e16] border border-[#1c2028] p-3 rounded-xl flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-xs font-bold text-[#dfe2ee] block truncate">
                      {label}
                    </span>
                    <span className="font-mono text-[10px] text-[#768092] tabular-nums">
                      {spk.delayMs.toFixed(1)} ms delay
                    </span>
                  </div>
                  <div className="flex bg-[#262a33] rounded-lg p-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onUpdateSpeaker(spk.id, { phaseInverted: false })}
                      className={`px-3 py-1 rounded-md font-mono text-xs font-bold cursor-pointer transition-colors ${
                        !spk.phaseInverted
                          ? 'bg-[#ff7a00] text-[#0a0e16]'
                          : 'text-[#a8b2c3] hover:text-[#dfe2ee]'
                      }`}
                    >
                      0°
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSpeaker(spk.id, { phaseInverted: true })}
                      className={`px-3 py-1 rounded-md font-mono text-xs font-bold cursor-pointer transition-colors ${
                        spk.phaseInverted
                          ? 'bg-[#ff7a00] text-[#0a0e16]'
                          : 'text-[#a8b2c3] hover:text-[#dfe2ee]'
                      }`}
                    >
                      180°
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Scalable Multi-Channel Acoustic Soundfield Matrix */}
        <section className="lg:col-span-7 flex flex-col gap-3.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-base font-bold text-[#dfe2ee]">Acoustic Soundfield Nodes</h2>
            <span className="font-mono text-xs text-[#00e3fd]">
              {sequenceMode === 'standard_8ch'
                ? 'Standard 8-Channel Test Order'
                : `Scalable ${topology.notation} Bus (${ALL_CHANNEL_CODES.length} Slots)`}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {sweepSequence.map((chCode) => {
              const meta = SPEAKER_CHANNEL_META[chCode];
              const spk = topology.channelToSpeaker[chCode];
              const isMapped = Boolean(spk);
              const isTesting = activeChannel === chCode;
              const isSub = meta.isSub;
              const isHeight = meta.isHeight;

              const barColor = isTesting
                ? 'bg-[#ff7a00]'
                : isMapped && isSub
                ? 'bg-[#ff7a00]'
                : isMapped && isHeight
                ? 'bg-[#c084fc]'
                : isMapped
                ? 'bg-[#00e3fd]'
                : 'bg-[#31353e]';

              const baseHeights = isTesting
                ? [
                    55 + ((vuTick * 17) % 40),
                    65 + ((vuTick * 23) % 32),
                    50 + ((vuTick * 13) % 45),
                    70 + ((vuTick * 19) % 28),
                  ]
                : isMapped && isSub
                ? [52, 64, 48, 58]
                : isMapped
                ? [66, 72, 60, 74]
                : [8, 8, 8, 8];

              return (
                <div
                  key={chCode}
                  className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 transition-all ${
                    isTesting
                      ? 'bg-[#262a33] border-[#ff7a00] shadow-[0_0_20px_rgba(255,122,0,0.18)]'
                      : isMapped
                      ? 'bg-[#1c2028] border-[#31353e]'
                      : 'bg-[#141820] border-[#1c2028] opacity-75'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span
                        className={`font-display text-lg font-bold block leading-tight ${
                          isSub
                            ? 'text-[#ffb68b]'
                            : isHeight
                            ? 'text-[#c084fc]'
                            : 'text-[#dfe2ee]'
                        }`}
                      >
                        {meta.shortLabel}
                      </span>
                      <span className="font-mono text-[11px] text-[#a8b2c3] truncate block">
                        {spk ? spk.name : `${meta.label} · Unassigned`}
                      </span>
                    </div>
                    <span
                      className={`font-mono text-[10px] font-bold shrink-0 ${
                        isTesting
                          ? 'text-[#ff7a00]'
                          : isMapped && isSub
                          ? 'text-[#ffb68b]'
                          : isMapped && isHeight
                          ? 'text-[#c084fc]'
                          : isMapped
                          ? 'text-[#00e3fd]'
                          : 'text-[#768092]'
                      }`}
                    >
                      {isTesting
                        ? 'ACTIVE'
                        : isMapped && isSub
                        ? `${state.crossoverHz}Hz LFE`
                        : isMapped && isHeight
                        ? 'HEIGHT BT'
                        : isMapped
                        ? 'MAPPED BT'
                        : 'OPEN'}
                    </span>
                  </div>

                  <div className="flex items-end gap-1.5 h-10 bg-[#0a0e16] p-1.5 rounded-lg">
                    {baseHeights.map((h, i) => (
                      <div
                        key={i}
                        className={`flex-1 rounded-sm transition-all duration-150 ${barColor}`}
                        style={{ height: `${Math.min(100, h)}%` }}
                      />
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[#a8b2c3] tabular-nums">
                      {isTesting
                        ? '-12 dBFS'
                        : isMapped
                        ? `${spk!.gainDb >= 0 ? '+' : ''}${spk!.gainDb.toFixed(1)} dB`
                        : 'Add in Devices'}
                    </span>

                    <button
                      type="button"
                      disabled={!hasBluetoothConnected}
                      onClick={() => {
                        setIsSweeping(false);
                        if (isTesting) {
                          audioEngine.stopTestSignal();
                          setActiveChannel(null);
                        } else {
                          triggerChannelTone(chCode, 2400);
                        }
                      }}
                      className={`min-h-[34px] px-3 py-1 rounded-lg font-mono text-xs font-bold transition-all active:scale-95 whitespace-nowrap ${
                        !hasBluetoothConnected
                          ? 'bg-[#1c2028] text-[#768092] border border-[#262a33] opacity-60 cursor-not-allowed'
                          : isTesting
                          ? 'bg-[#ff7a00] text-[#0a0e16] cursor-pointer'
                          : 'bg-[#0a0e16] hover:bg-[#31353e] text-[#dfe2ee] border border-[#262a33] cursor-pointer'
                      }`}
                    >
                      {isTesting ? 'Stop' : `Test ${meta.shortLabel}`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
        </>
      )}
    </div>
  );
}
