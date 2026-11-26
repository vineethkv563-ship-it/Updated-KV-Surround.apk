import React, { useRef, useState } from 'react';
import {
  Bluetooth,
  Volume2,
  VolumeX,
  Moon,
  Radio,
  HardDrive,
  Usb,
  Wifi,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  Timer,
  AudioLines,
  BookmarkCheck,
  ArrowRight,
  CheckCircle2,
  Ear,
  Speaker,
  Music2,
  Sliders,
} from 'lucide-react';
import {
  ActiveTopologySummary,
  ALL_CHANNEL_CODES,
  AudioSourceId,
  BT_CHANNEL_MODE_META,
  BtSpeakerChannelMode,
  DEMO_TRACKS,
  DetectedSourceFormat,
  formatAssignedChannels,
  getChannelPosition,
  SPEAKER_CHANNEL_META,
  SpeakerChannelCode,
  STEREO_UPMIX_MODE_META,
  StereoUpmixMode,
  SurroundMode,
  TabRoute,
} from '../types/surround';
import { SurroundState } from '../store/useSurroundStore';
import { AudioSpectrumVisualizer } from './AudioSpectrumVisualizer';

interface DashboardViewProps {
  state: SurroundState;
  topology: ActiveTopologySummary;
  detectedFormat: DetectedSourceFormat;
  isPlaying: boolean;
  trackIndex: number;
  trackElapsedSec: number;
  onSetTrackElapsedSec: (sec: number) => void;
  onTogglePlay: () => void;
  onSkipTrack: (delta: number) => void;
  onSetVolumeDb: (db: number) => void;
  onStepVolume: (delta: number) => void;
  onToggleMute: () => void;
  onToggleDim: () => void;
  onSetSurroundMode: (mode: SurroundMode) => void;
  onSetStereoUpmixMode: (mode: StereoUpmixMode) => void;
  onSetSource: (source: AudioSourceId) => void;
  onSetBtChannelMode: (speakerId: string, mode: BtSpeakerChannelMode) => void;
  onOpenChannelSetup: (speakerId: string) => void;
  onUpdateChannelPosition: (channel: SpeakerChannelCode, x: number, y: number) => void;
  onNavigate: (tab: TabRoute) => void;
  onSelectSpeakerAndGoRoom: (speakerId: string) => void;
  onOpenCalibration: () => void;
  onSaveSnapshot: () => void;
}

const SURROUND_MODES: Array<{ id: SurroundMode; title: string; subtitle: string }> = [
  { id: 'auto', title: 'Auto Dynamic', subtitle: 'Matches connected BT layout' },
  { id: '2.0', title: '2.0 Stereo', subtitle: 'Front Left + Front Right' },
  { id: '2.1', title: '2.1 Stereo + Sub', subtitle: 'FL + FR + Subwoofer LFE' },
  { id: '3.1', title: '3.1 Surround', subtitle: 'FL + Center + FR + Sub' },
  { id: '4.1', title: '4.1 Surround', subtitle: 'FL/FR + SL/SR + Sub' },
  { id: '5.1', title: '5.1 Surround', subtitle: 'FL/C/FR + SL/SR + LFE' },
  { id: '7.1', title: '7.1 Surround', subtitle: '5.1 + Rear BL/BR Stage' },
  { id: 'virtual', title: 'Virtual 3D', subtitle: 'Spatial 3D Virtualizer' },
  { id: '7.2.4', title: '7.2.4 Height', subtitle: '7 Bed + 2 Subs + 4 Height' },
];

const STEREO_UPMIX_ORDER: StereoUpmixMode[] = [
  'original_stereo',
  'stereo_center',
  'music_surround',
  'movie_surround',
  'full_speaker',
  'virtual_3d',
];

const SOURCES: Array<{
  id: AudioSourceId;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'bt_dual', title: 'Multi-BT Link', subtitle: '2.1 + L/R + Mono', icon: Bluetooth },
  { id: 'flac', title: 'Lossless FLAC', subtitle: 'Local SSD Storage', icon: HardDrive },
  { id: 'optical_dac', title: 'Optical / DAC', subtitle: 'USB-C Bit-Perfect', icon: Usb },
  { id: 'wifi_stream', title: 'Wi-Fi Stream', subtitle: 'UPnP / DLNA Core', icon: Wifi },
];

function formatTime(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = Math.floor(totalSec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function DashboardView({
  state,
  topology,
  detectedFormat,
  isPlaying,
  trackIndex,
  trackElapsedSec,
  onSetTrackElapsedSec,
  onTogglePlay,
  onSkipTrack,
  onSetVolumeDb,
  onStepVolume,
  onToggleMute,
  onToggleDim,
  onSetSurroundMode,
  onSetStereoUpmixMode,
  onSetSource,
  onSetBtChannelMode,
  onOpenChannelSetup,
  onUpdateChannelPosition,
  onNavigate,
  onSelectSpeakerAndGoRoom,
  onOpenCalibration,
  onSaveSnapshot,
}: DashboardViewProps) {
  const dialRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const radarRef = useRef<HTMLDivElement | null>(null);
  const [draggingChannel, setDraggingChannel] = useState<SpeakerChannelCode | null>(null);
  const radarMovedRef = useRef(false);

  const connectedBtSpeakers = state.speakers.filter((s) => s.status === 'connected');
  const hasBluetoothConnected = connectedBtSpeakers.length > 0;
  const btModes: BtSpeakerChannelMode[] = ['single_mono', 'double_stereo', 'system_2_1'];
  const visibleRadarChannels = hasBluetoothConnected
    ? ALL_CHANNEL_CODES.filter((code) => Boolean(topology.channelToSpeaker[code]))
    : [];

  const effectiveVol = state.isDimmed
    ? Math.max(-60, state.masterVolumeDb - 20)
    : state.masterVolumeDb;
  const clampedForArc = Math.max(-60, Math.min(0, effectiveVol));
  const arcPct = state.isMuted || state.isStandby ? 0 : (clampedForArc + 60) / 60;
  const dashArray = 320;
  const dashOffset = 320 - arcPct * 260;
  const pointerAngle = -135 + arcPct * 270;

  const currentTrack = DEMO_TRACKS[trackIndex % DEMO_TRACKS.length];
  const progressPct = Math.min(100, (trackElapsedSec / currentTrack.durationSec) * 100);

  const handleDialPointer = (clientX: number, clientY: number) => {
    if (!dialRef.current) return;
    const rect = dialRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    let angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (angle > 180) angle -= 360;
    const clampedAngle = Math.max(-135, Math.min(135, angle));
    const norm = (clampedAngle + 135) / 270;
    const nextDb = -60 + norm * 60;
    onSetVolumeDb(nextDb);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* LEFT COLUMN: Status Strip, Master Rotary Dial, Acoustic Matrix */}
      <div className="lg:col-span-7 flex flex-col gap-5">
        {/* TOP RECEIVER STATUS STRIP */}
        <section className="bg-[#0a0e16] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-3 relative overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  state.isStandby
                    ? 'bg-[#768092]'
                    : 'bg-[#00e3fd] shadow-[0_0_8px_rgba(0,227,253,0.85)]'
                }`}
              />
              <span className="font-mono text-xs font-bold tracking-widest text-[#bdf4ff]">
                KV SURROUND CORE
              </span>
              <span className="text-[#768092] text-xs" aria-hidden="true">·</span>
              <span className="font-mono text-xs text-[#a8b2c3]">
                {state.dspEnabled ? 'Multi-BT DSP Active' : 'DSP Bypassed'}
              </span>
            </div>
            <span className="font-mono text-xs font-bold text-[#ffb68b] tabular-nums">
              {topology.notation} Active · {topology.connectedSpeakerCount} BT · {topology.subCount}{' '}
              {topology.subCount === 1 ? 'Sub' : 'Subs'}
              {topology.heightCount > 0 ? ` · ${topology.heightCount} Height` : ''}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#1c2028]">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-[#768092]">Host Pipeline</span>
              <span className="text-sm font-medium text-[#dfe2ee]">
                Web Audio Multi-Channel DSP Core
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-[#768092]">Bluetooth Array Protocol</span>
              <span className="text-sm font-medium text-[#ffb68b] flex items-center gap-1.5">
                <Bluetooth className="w-3.5 h-3.5 shrink-0" />
                Multi-BT Sync ({topology.coveredChannels.length} Active Channels)
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 border-t border-[#1c2028] font-mono text-xs tabular-nums text-[#a8b2c3]">
            <span className="text-[#00e3fd] truncate max-w-[230px]">{detectedFormat.label}</span>
            <span className="text-[#31353e]" aria-hidden="true">/</span>
            <span className="text-[#ff7a00]">Crossover: {state.crossoverHz}Hz</span>
            <span className="text-[#31353e]" aria-hidden="true">/</span>
            <span>
              {state.musicStemModeEnabled
                ? '11-Stem Music Mode'
                : STEREO_UPMIX_MODE_META[state.stereoUpmixMode].shortLabel}
            </span>
            <span className="text-[#31353e]" aria-hidden="true">/</span>
            <span>Latency: {state.lipSyncDelayMs}ms</span>
          </div>

          {/* Connected Bluetooth Speaker Routing Matrix */}
          <div className="pt-3 border-t border-[#1c2028] flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-[#a8b2c3]">
                Active Bluetooth Speakers &amp; Assigned Channels
              </span>
              <button
                type="button"
                onClick={() => onNavigate('devices')}
                className="font-mono text-[11px] font-bold text-[#00e3fd] hover:underline cursor-pointer"
              >
                + Add BT / Sub 2
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {!hasBluetoothConnected ? (
                <div className="bg-[#141820] border border-dashed border-[#31353e] rounded-xl p-5 flex flex-col items-center text-center gap-2.5">
                  <Bluetooth className="w-6 h-6 text-[#768092]" />
                  <div className="flex flex-col gap-1">
                    <span className="text-sm font-semibold text-[#dfe2ee]">
                      No Bluetooth Device Connected
                    </span>
                    <span className="text-xs text-[#a8b2c3] max-w-sm">
                      Phone speaker playback is disabled. Connect a Bluetooth speaker or amplifier
                      to display your active channels and start audio playback.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('devices')}
                    className="mt-1 px-4 py-2 rounded-lg bg-[#00e3fd] hover:bg-[#3deaff] text-[#0a0e16] font-mono text-xs font-bold cursor-pointer transition-colors"
                  >
                    Connect Bluetooth Device
                  </button>
                </div>
              ) : (
                connectedBtSpeakers.map((spk) => (
                  <div
                    key={spk.id}
                    className="bg-[#181c24] border border-[#262a33] rounded-xl p-2.5 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Bluetooth className="w-3.5 h-3.5 text-[#00e3fd] shrink-0" />
                        <span className="text-xs font-semibold text-[#dfe2ee] truncate">
                          {spk.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[11px] font-bold text-[#ffb68b]">
                          {formatAssignedChannels(spk.assignedChannels)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenChannelSetup(spk.id)}
                          aria-label={`Configure channels for ${spk.name}`}
                          className="px-2 py-0.5 rounded bg-[#262a33] hover:bg-[#31353e] text-[#00e3fd] font-mono text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Sliders className="w-3 h-3" />
                          Map
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1">
                      {btModes.map((modeId) => {
                        const active = spk.btChannelMode === modeId;
                        return (
                          <button
                            key={modeId}
                            type="button"
                            onClick={() => onSetBtChannelMode(spk.id, modeId)}
                            className={`px-2 py-1 rounded-md font-mono text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap truncate ${
                              active
                                ? 'bg-[#ff7a00] text-[#0a0e16]'
                                : 'bg-[#0a0e16] hover:bg-[#262a33] text-[#a8b2c3] hover:text-[#dfe2ee]'
                            }`}
                          >
                            {BT_CHANNEL_MODE_META[modeId].shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* MASTER VOLUME TACTILE ROTARY DIAL */}
        <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-6 flex flex-col items-center">
          <div className="w-full flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-[#ffb68b]" />
              <h2 className="text-sm font-semibold tracking-wide text-[#dfe2ee]">
                Acoustic Gain
              </h2>
            </div>
            <span className="font-mono text-xs text-[#bdf4ff]">Master Attenuator</span>
          </div>

          <div
            ref={dialRef}
            role="slider"
            tabIndex={0}
            aria-label="Master Volume Attenuation in Decibels"
            aria-valuemin={-60}
            aria-valuemax={0}
            aria-valuenow={effectiveVol}
            onPointerDown={(e) => {
              draggingRef.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              handleDialPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (!draggingRef.current) return;
              handleDialPointer(e.clientX, e.clientY);
            }}
            onPointerUp={() => {
              draggingRef.current = false;
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
                e.preventDefault();
                onStepVolume(0.5);
              } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
                e.preventDefault();
                onStepVolume(-0.5);
              }
            }}
            className="relative w-52 h-52 flex items-center justify-center my-2 select-none touch-none cursor-grab active:cursor-grabbing rounded-full focus-visible:outline-2 focus-visible:outline-[#00e3fd]"
            title="Drag radially to adjust Master Gain"
          >
            <div className="absolute inset-0 rounded-full bg-[#0a0e16] shadow-[inset_0_3px_12px_rgba(0,0,0,0.85)]" />
            <svg className="absolute inset-0 w-full h-full rotate-[135deg]" viewBox="0 0 160 160">
              <circle
                cx="80"
                cy="80"
                r="68"
                fill="none"
                stroke="#262a33"
                strokeWidth="8"
                strokeDasharray={dashArray}
                strokeDashoffset={60}
                strokeLinecap="round"
              />
              <circle
                cx="80"
                cy="80"
                r="68"
                fill="none"
                stroke={state.isMuted || state.isStandby ? '#31353e' : '#ff7a00'}
                strokeWidth="8"
                strokeDasharray={dashArray}
                strokeDashoffset={dashOffset}
                strokeLinecap="round"
                className="transition-all duration-150"
                style={{
                  filter:
                    state.isMuted || state.isStandby
                      ? 'none'
                      : 'drop-shadow(0 0 8px rgba(255,122,0,0.7))',
                }}
              />
            </svg>

            <div className="relative w-36 h-36 rounded-full bg-[#1c2028] flex items-center justify-center shadow-[0_6px_18px_rgba(0,0,0,0.65)] border border-[#262a33]">
              <div className="w-32 h-32 rounded-full bg-gradient-to-b from-[#262a33] via-[#1c2028] to-[#0a0e16] flex flex-col items-center justify-center relative">
                <div
                  className="absolute inset-0 transition-transform duration-100 pointer-events-none"
                  style={{ transform: `rotate(${pointerAngle}deg)` }}
                >
                  <div className="mx-auto mt-2 w-1.5 h-3.5 bg-[#ff7a00] rounded-full shadow-[0_0_8px_#ff7a00]" />
                </div>

                <span className="font-mono text-[10px] tracking-widest text-[#a8b2c3] uppercase">
                  {state.isStandby ? 'Standby' : state.isDimmed ? 'Dimmed' : 'Reference'}
                </span>
                <span
                  className={`font-display text-3xl font-bold tracking-tight tabular-nums leading-tight mt-0.5 ${
                    state.isMuted || state.isStandby ? 'text-[#768092]' : 'text-[#dfe2ee]'
                  }`}
                >
                  {state.isStandby ? 'OFF' : state.isMuted ? 'MUTE' : effectiveVol.toFixed(1)}
                </span>
                <span className="font-mono text-[10px] font-bold tracking-widest text-[#ffb68b]">
                  DECIBELS
                </span>
              </div>
            </div>
          </div>

          <p className="text-xs text-[#768092] mb-4">
            Drag dial or use step attenuators for 0.5 dB precision
          </p>

          <div className="w-full grid grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={onToggleMute}
              className={`min-h-[44px] px-3 py-2 rounded-lg font-mono text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer whitespace-nowrap ${
                state.isMuted
                  ? 'bg-[#ff5252] text-[#0a0e16]'
                  : 'bg-[#1c2028] hover:bg-[#262a33] text-[#dfe2ee] border border-[#262a33]'
              }`}
            >
              <VolumeX className="w-4 h-4 shrink-0" />
              <span>{state.isMuted ? 'Unmute' : 'Mute'}</span>
            </button>

            <button
              type="button"
              onClick={() => onStepVolume(-0.5)}
              className="min-h-[44px] px-3 py-2 rounded-lg bg-[#1c2028] hover:bg-[#262a33] border border-[#262a33] text-[#dfe2ee] font-mono text-sm font-bold tabular-nums active:scale-95 transition-all cursor-pointer"
            >
              -0.5
            </button>

            <button
              type="button"
              onClick={() => onStepVolume(0.5)}
              className="min-h-[44px] px-3 py-2 rounded-lg bg-[#1c2028] hover:bg-[#262a33] border border-[#262a33] text-[#ff7a00] font-mono text-sm font-bold tabular-nums active:scale-95 transition-all cursor-pointer"
            >
              +0.5
            </button>

            <button
              type="button"
              onClick={onToggleDim}
              className={`min-h-[44px] px-3 py-2 rounded-lg font-mono text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer whitespace-nowrap ${
                state.isDimmed
                  ? 'bg-[#e48b1b] text-[#0a0e16]'
                  : 'bg-[#1c2028] hover:bg-[#262a33] text-[#dfe2ee] border border-[#262a33]'
              }`}
            >
              <Moon className="w-3.5 h-3.5 shrink-0" />
              <span>Dim -20</span>
            </button>
          </div>
        </section>

        {/* REAL-TIME OUTPUT AUDIO SPECTRUM ANALYZER */}
        <AudioSpectrumVisualizer
          hasBluetoothConnected={hasBluetoothConnected}
          isPlaying={isPlaying}
          isMuted={state.isMuted}
          isStandby={state.isStandby}
          dspEnabled={state.dspEnabled}
          crossoverHz={state.crossoverHz}
          eqBands={state.eqBands}
          onTogglePlay={onTogglePlay}
          onConnectBluetooth={() => onNavigate('devices')}
        />

        {/* ACTIVE SURROUND MATRIX SELECTOR (2.0 -> 7.2 DUAL SUB) */}
        <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-[#00e3fd]" />
              <h2 className="text-sm font-semibold tracking-wide text-[#dfe2ee]">
                Acoustic Matrix Engine
              </h2>
            </div>
            <span className="font-mono text-xs text-[#00e3fd]">
              {state.surroundMode} Target ({topology.notation} Mapped)
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {SURROUND_MODES.map((mode) => {
              const isActive = state.surroundMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onSetSurroundMode(mode.id)}
                  className={`min-h-[52px] p-2.5 rounded-xl text-left flex items-center justify-between transition-all active:scale-[0.98] cursor-pointer ${
                    isActive
                      ? 'bg-[#262a33] ring-1 ring-[#ff7a00]/60 text-[#dfe2ee]'
                      : 'bg-[#1c2028] hover:bg-[#222732] text-[#a8b2c3] border border-[#262a33]'
                  }`}
                >
                  <div className="flex flex-col min-w-0">
                    <span
                      className={`font-mono text-xs font-bold truncate ${
                        isActive ? 'text-[#ffb68b]' : 'text-[#dfe2ee]'
                      }`}
                    >
                      {mode.title}
                    </span>
                    <span className="text-[10px] text-[#a8b2c3] mt-0.5 truncate">
                      {mode.subtitle}
                    </span>
                  </div>
                  {isActive && <CheckCircle2 className="w-3.5 h-3.5 text-[#ff7a00] shrink-0 ml-1" />}
                </button>
              );
            })}
          </div>

          {/* 6-Mode Stereo-to-Surround Conversion Selector */}
          <div className="pt-3 border-t border-[#262a33] flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-bold text-[#dfe2ee]">
                Stereo-to-Surround Conversion Mode
              </span>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="font-mono text-[11px] text-[#00e3fd] hover:underline cursor-pointer"
              >
                {state.musicStemModeEnabled ? '11-Stem Music Active →' : 'Music Stems →'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {STEREO_UPMIX_ORDER.map((modeId) => {
                const meta = STEREO_UPMIX_MODE_META[modeId];
                const active = state.stereoUpmixMode === modeId && !state.musicStemModeEnabled;
                return (
                  <button
                    key={modeId}
                    type="button"
                    onClick={() => onSetStereoUpmixMode(modeId)}
                    className={`p-2.5 rounded-xl text-left flex flex-col gap-0.5 transition-all cursor-pointer ${
                      active
                        ? 'bg-[#262a33] ring-1 ring-[#00e3fd]/60'
                        : 'bg-[#0a0e16] hover:bg-[#1c2028] border border-[#262a33]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono text-[11px] font-bold truncate ${
                          active ? 'text-[#00e3fd]' : 'text-[#dfe2ee]'
                        }`}
                      >
                        {meta.label}
                      </span>
                      <span className="font-mono text-[9px] text-[#768092] shrink-0">
                        {meta.dspTag}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#a8b2c3] leading-snug line-clamp-2">
                      {meta.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* RIGHT COLUMN: Soundfield Radar Preview, Source In, Playback, Tactile Tools */}
      <div className="lg:col-span-5 flex flex-col gap-5">
        {/* LIVE 9-NODE SOUNDSTAGE RADAR PREVIEW */}
        <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-wide text-[#dfe2ee]">
              Acoustic Soundfield Radar ({topology.notation})
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('room')}
              className="font-mono text-xs text-[#ffb68b] hover:text-[#ff7a00] flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              Room Setup
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div
            ref={radarRef}
            onPointerMove={(e) => {
              if (!draggingChannel || !radarRef.current) return;
              radarMovedRef.current = true;
              const rect = radarRef.current.getBoundingClientRect();
              const pctX = ((e.clientX - rect.left) / rect.width) * 100;
              const pctY = ((e.clientY - rect.top) / rect.height) * 100;
              onUpdateChannelPosition(draggingChannel, pctX, pctY);
            }}
            onPointerUp={() => setDraggingChannel(null)}
            onPointerCancel={() => setDraggingChannel(null)}
            className="relative w-full h-64 bg-[#0a0e16] rounded-xl overflow-hidden border border-[#1c2028] select-none touch-none"
          >
            <svg className="absolute inset-0 w-full h-full" viewBox="0 0 320 260">
              <circle cx="160" cy="130" r="102" fill="none" stroke="#262a33" strokeDasharray="3 3" />
              <circle cx="160" cy="130" r="68" fill="none" stroke="#262a33" strokeDasharray="2 2" />
              <circle cx="160" cy="130" r="34" fill="none" stroke="#262a33" strokeDasharray="2 2" />
              <line x1="160" y1="14" x2="160" y2="246" stroke="#1c2028" strokeWidth="1" />
              <line x1="18" y1="130" x2="302" y2="130" stroke="#1c2028" strokeWidth="1" />
            </svg>

            {/* Center Sweet Spot */}
            <div
              style={{ left: `${state.listenerPos.x}%`, top: `${state.listenerPos.y}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none"
            >
              <div className="w-9 h-9 rounded-full bg-[#262a33] border border-[#31353e] flex items-center justify-center shadow-lg">
                <Ear className="w-4 h-4 text-[#ffb68b]" />
              </div>
              <span className="font-mono text-[9px] text-[#a8b2c3] mt-0.5 tracking-wider">
                LISTENER
              </span>
            </div>

            {/* Draggable Channel Nodes */}
            {visibleRadarChannels.map((code) => {
              const meta = SPEAKER_CHANNEL_META[code];
              const pos = getChannelPosition(code, state.channelPositions);
              const spk = topology.channelToSpeaker[code];
              const active = Boolean(spk);
              const isSub = meta.isSub;
              const isHeight = meta.isHeight;
              const isDraggingThis = draggingChannel === code;

              return (
                <button
                  key={code}
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    radarMovedRef.current = false;
                    setDraggingChannel(code);
                    radarRef.current?.setPointerCapture(e.pointerId);
                  }}
                  onClick={() => {
                    if (radarMovedRef.current) return;
                    if (spk) onSelectSpeakerAndGoRoom(spk.id);
                    else onNavigate('devices');
                  }}
                  style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 group touch-none focus-visible:outline-2 focus-visible:outline-[#00e3fd] rounded-lg ${
                    isDraggingThis ? 'z-30 cursor-grabbing' : 'z-10 cursor-grab'
                  }`}
                  title={
                    spk
                      ? `${meta.label} driven by ${spk.name} (drag to move)`
                      : `${meta.label} (drag to move or tap to pair)`
                  }
                >
                  <div
                    className={`w-8 h-8 ${
                      isSub ? 'rounded-lg' : 'rounded-full'
                    } flex items-center justify-center transition-transform ${
                      isDraggingThis
                        ? 'scale-120 bg-[#262a33] ring-2 ring-[#ff7a00]'
                        : 'group-hover:scale-110'
                    } ${
                      active && isSub
                        ? 'bg-[#262a33] ring-1 ring-[#ff7a00] shadow-[0_0_12px_rgba(255,122,0,0.45)]'
                        : active && isHeight
                        ? 'bg-[#262a33] ring-1 ring-[#c084fc] shadow-[0_0_12px_rgba(192,132,252,0.4)]'
                        : active
                        ? 'bg-[#262a33] ring-1 ring-[#00daf3]/80 shadow-[0_0_12px_rgba(0,218,243,0.4)]'
                        : 'bg-[#141820] border border-[#262a33] opacity-55'
                    }`}
                  >
                    {isSub ? (
                      <Speaker
                        className={`w-3.5 h-3.5 ${active ? 'text-[#ff7a00]' : 'text-[#768092]'}`}
                      />
                    ) : (
                      <span
                        className={`font-mono text-[10px] font-bold ${
                          active && isHeight
                            ? 'text-[#c084fc]'
                            : active
                            ? 'text-[#00e3fd]'
                            : 'text-[#768092]'
                        }`}
                      >
                        {meta.shortLabel}
                      </span>
                    )}
                  </div>
                  <span
                    className={`font-mono text-[8px] whitespace-nowrap px-1 rounded bg-[#0a0e16]/85 pointer-events-none ${
                      active && isSub
                        ? 'text-[#ffb68b] font-bold'
                        : active && isHeight
                        ? 'text-[#c084fc] font-bold'
                        : active
                        ? 'text-[#dfe2ee]'
                        : 'text-[#768092]'
                    }`}
                  >
                    {isSub ? meta.shortLabel : active ? `${spk!.gainDb >= 0 ? '+' : ''}${spk!.gainDb.toFixed(0)}dB` : 'OPEN'}
                  </span>
                </button>
              );
            })}

            <span className="absolute bottom-1.5 left-2.5 font-mono text-[9px] text-[#768092] pointer-events-none">
              {!hasBluetoothConnected
                ? 'Empty soundfield — connect a Bluetooth speaker in Devices'
                : draggingChannel
                ? `Moving ${SPEAKER_CHANNEL_META[draggingChannel].label}...`
                : 'Drag any speaker to reposition'}
            </span>
          </div>
        </section>

        {/* DIRECT SOURCE SELECTOR */}
        <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-wide text-[#dfe2ee]">
              Direct Source In
            </h2>
            <span className="font-mono text-xs text-[#bdf4ff] tabular-nums">
              {state.activeSource === 'bt_dual'
                ? 'Auracast / LDAC'
                : state.activeSource === 'flac'
                ? 'FLAC 24-bit'
                : state.activeSource === 'optical_dac'
                ? 'PCM 192kHz'
                : 'RTSP 5GHz'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {SOURCES.map((src) => {
              const Icon = src.icon;
              const active = state.activeSource === src.id;
              return (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => onSetSource(src.id)}
                  className={`min-h-[54px] p-2.5 rounded-xl flex items-center gap-2.5 text-left transition-all active:scale-[0.98] cursor-pointer ${
                    active
                      ? 'bg-[#262a33] ring-1 ring-[#00e3fd]/50'
                      : 'bg-[#1c2028] hover:bg-[#222732] border border-[#262a33]'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      active ? 'bg-[#00e3fd]/15 text-[#00e3fd]' : 'bg-[#0a0e16] text-[#a8b2c3]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span
                      className={`font-mono text-xs font-bold truncate ${
                        active ? 'text-[#bdf4ff]' : 'text-[#dfe2ee]'
                      }`}
                    >
                      {src.title}
                    </span>
                    <span className="text-[11px] text-[#a8b2c3] truncate">{src.subtitle}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* PLAYBACK & MASTER CHANNEL CONTROL BAR */}
        <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#0a0e16] flex items-center justify-center shrink-0 text-[#ff7a00]">
                <Music2 className="w-4 h-4" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-semibold text-[#dfe2ee] truncate">
                  {currentTrack.title}
                </span>
                <span className="font-mono text-[11px] text-[#bdf4ff] truncate">
                  {currentTrack.format}
                </span>
              </div>
            </div>
            <span className="font-mono text-[11px] font-bold text-[#ffb68b] shrink-0">
              {state.dspEnabled ? 'DSP Pass' : 'Bypass'}
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <div
              role="slider"
              tabIndex={0}
              aria-label="Track playback position"
              aria-valuemin={0}
              aria-valuemax={currentTrack.durationSec}
              aria-valuenow={trackElapsedSec}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                onSetTrackElapsedSec(Math.floor(pct * currentTrack.durationSec));
              }}
              className="relative w-full h-2.5 bg-[#0a0e16] rounded-full overflow-hidden cursor-pointer"
            >
              <div
                className="h-full bg-gradient-to-r from-[#ff7a00] to-[#00e3fd] rounded-full transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex justify-between items-center font-mono text-[11px] tabular-nums text-[#a8b2c3]">
              <span>{formatTime(trackElapsedSec)}</span>
              <span className={!hasBluetoothConnected ? 'text-[#ffb68b]' : 'text-[#768092]'}>
                {!hasBluetoothConnected
                  ? 'Connect Bluetooth Device to Play'
                  : isPlaying
                  ? 'Live Bluetooth DSP Output'
                  : 'Ready to Play on Bluetooth'}
              </span>
              <span>{formatTime(currentTrack.durationSec)}</span>
            </div>
          </div>

          <div className="flex items-center justify-center gap-5 pt-1">
            <button
              type="button"
              onClick={() => onSkipTrack(-1)}
              disabled={!hasBluetoothConnected}
              aria-label="Previous track"
              className="w-11 h-11 rounded-full bg-[#1c2028] hover:bg-[#262a33] disabled:opacity-40 border border-[#262a33] flex items-center justify-center text-[#dfe2ee] active:scale-90 transition-all cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={hasBluetoothConnected ? onTogglePlay : () => onNavigate('devices')}
              aria-label={
                !hasBluetoothConnected
                  ? 'Connect Bluetooth device to play'
                  : isPlaying
                  ? 'Pause audio'
                  : 'Play audio'
              }
              className={`w-14 h-14 rounded-full flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
                hasBluetoothConnected
                  ? 'bg-[#ff7a00] hover:bg-[#ff8a1f] text-[#0a0e16] shadow-[0_0_16px_rgba(255,122,0,0.45)]'
                  : 'bg-[#262a33] hover:bg-[#31353e] text-[#768092] border border-[#31353e]'
              }`}
            >
              {!hasBluetoothConnected ? (
                <Bluetooth className="w-6 h-6" />
              ) : isPlaying ? (
                <Pause className="w-6 h-6 fill-current" />
              ) : (
                <Play className="w-6 h-6 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onSkipTrack(1)}
              disabled={!hasBluetoothConnected}
              aria-label="Next track"
              className="w-11 h-11 rounded-full bg-[#1c2028] hover:bg-[#262a33] disabled:opacity-40 border border-[#262a33] flex items-center justify-center text-[#dfe2ee] active:scale-90 transition-all cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>
        </section>

        {/* TACTILE TOOLS */}
        <section className="flex flex-col gap-2.5">
          <h3 className="font-mono text-xs text-[#a8b2c3] tracking-wider px-1">
            Tactile Tools
          </h3>

          <button
            type="button"
            onClick={onOpenCalibration}
            className="w-full min-h-[60px] p-3.5 rounded-xl bg-[#181c24] hover:bg-[#1c2028] border border-[#262a33] flex items-center justify-between transition-all active:scale-[0.99] cursor-pointer text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-[#262a33] flex items-center justify-center shrink-0 text-[#00e3fd]">
                <Timer className="w-5 h-5" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-semibold text-[#dfe2ee] truncate">
                  Calibrate Acoustic Delay
                </span>
                <span className="text-xs text-[#a8b2c3] truncate">
                  7-step room wizard &amp; BT phase alignment
                </span>
              </div>
            </div>
            <span className="font-mono text-xs font-bold text-[#00e3fd] shrink-0 ml-2">
              Sync
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('test')}
            className="w-full min-h-[60px] p-3.5 rounded-xl bg-[#181c24] hover:bg-[#1c2028] border border-[#262a33] flex items-center justify-between transition-all active:scale-[0.99] cursor-pointer text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-[#262a33] flex items-center justify-center shrink-0 text-[#ffb870]">
                <AudioLines className="w-5 h-5" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-semibold text-[#dfe2ee] truncate">
                  Speaker Pink Noise Test
                </span>
                <span className="text-xs text-[#a8b2c3] truncate">
                  9-node diagnostics incl. SUB 1, SUB 2 &amp; BL/BR
                </span>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#a8b2c3] shrink-0 ml-2" />
          </button>

          <button
            type="button"
            onClick={onSaveSnapshot}
            className="w-full min-h-[60px] p-3.5 rounded-xl bg-[#181c24] hover:bg-[#1c2028] border border-[#262a33] flex items-center justify-between transition-all active:scale-[0.99] cursor-pointer text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-[#262a33] flex items-center justify-center shrink-0 text-[#ff7a00]">
                <BookmarkCheck className="w-5 h-5" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-semibold text-[#dfe2ee] truncate">
                  Save Cinema Room Preset
                </span>
                <span className="text-xs text-[#a8b2c3] truncate">
                  Snapshot {topology.notation} layout, trims &amp; EQ
                </span>
              </div>
            </div>
            <span className="font-mono text-xs font-bold text-[#ffb68b] shrink-0 ml-2">
              Store
            </span>
          </button>
        </section>
      </div>
    </div>
  );
}
