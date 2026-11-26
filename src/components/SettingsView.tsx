import React, { useEffect, useRef, useState } from 'react';
import {
  Film,
  AudioLines,
  Gamepad2,
  Moon,
  MessageSquare,
  Sliders,
  Volume2,
  Crosshair,
  RotateCcw,
  Radio,
  Mic,
  Ruler,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  ActiveTopologySummary,
  AudioPreset,
  CodecCapabilityItem,
  DetectedSourceFormat,
  EQ_BAND_LABELS,
  EQ_BAND_ROLES,
  MusicStemId,
  StemRoutingConfig,
  StereoUpmixMode,
  TabRoute,
} from '../types/surround';
import { SurroundState } from '../store/useSurroundStore';
import { audioEngine } from '../audio/audioEngine';
import { StemSeparationPanel } from './StemSeparationPanel';
import { SourceAndFormatPanel } from './SourceAndFormatPanel';

interface SettingsViewProps {
  state: SurroundState;
  topology: ActiveTopologySummary;
  hasBluetoothConnected: boolean;
  detectedFormat: DetectedSourceFormat;
  codecCapabilities: CodecCapabilityItem[];
  externalInputActive: boolean;
  onDetectedFormat: (fmt: DetectedSourceFormat) => void;
  onSelectUpmixMode: (mode: StereoUpmixMode) => void;
  onToggleExternalInput: () => void;
  onToggleMusicStemMode: (enabled: boolean) => void;
  onUpdateStemRouting: (stemId: MusicStemId, patch: Partial<StemRoutingConfig>) => void;
  onApplyConcertStemPreset: () => void;
  onResetStemRouting: () => void;
  onShowToast: (msg: string) => void;
  onApplyPreset: (presetId: string) => void;
  onSetMasterVolumeDb: (db: number) => void;
  onSetBalanceFader: (balanceX: number, faderY: number) => void;
  onUpdateEqBand: (bandIdx: number, gainDb: number) => void;
  onResetEqFlat: () => void;
  onToggleVirtualSurround: () => void;
  onSetWidening: (pct: number) => void;
  onSetCrossover: (hz: number) => void;
  onSetLipSync: (ms: number) => void;
  onToggleDspEnabled: () => void;
  onOpenCalibration: () => void;
  onNavigate: (tab: TabRoute) => void;
  onClearStoredData: () => void;
}

type SettingsSubTab = 'dsp' | 'stems' | 'sources';

const CROSSOVER_OPTIONS = [40, 60, 80, 100, 120] as const;

function PresetIcon({ icon, active }: { icon: AudioPreset['icon']; active: boolean }) {
  const cls = `w-5 h-5 ${active ? 'text-[#ff7a00]' : 'text-[#a8b2c3]'}`;
  switch (icon) {
    case 'movie':
      return <Film className={cls} />;
    case 'audiophile':
      return <AudioLines className={cls} />;
    case 'gaming':
      return <Gamepad2 className={active ? 'w-5 h-5 text-[#ff7a00]' : 'w-5 h-5 text-[#00e3fd]'} />;
    case 'night':
      return <Moon className={active ? 'w-5 h-5 text-[#ff7a00]' : 'w-5 h-5 text-[#ffb870]'} />;
    case 'dialogue':
      return <MessageSquare className={cls} />;
    default:
      return <Sliders className={cls} />;
  }
}

export function SettingsView({
  state,
  topology,
  hasBluetoothConnected,
  detectedFormat,
  codecCapabilities,
  externalInputActive,
  onDetectedFormat,
  onSelectUpmixMode,
  onToggleExternalInput,
  onToggleMusicStemMode,
  onUpdateStemRouting,
  onApplyConcertStemPreset,
  onResetStemRouting,
  onShowToast,
  onApplyPreset,
  onSetMasterVolumeDb,
  onSetBalanceFader,
  onUpdateEqBand,
  onResetEqFlat,
  onToggleVirtualSurround,
  onSetWidening,
  onSetCrossover,
  onSetLipSync,
  onToggleDspEnabled,
  onOpenCalibration,
  onNavigate,
  onClearStoredData,
}: SettingsViewProps) {
  const [subTab, setSubTab] = useState<SettingsSubTab>('dsp');
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const draggingPuck = useRef(false);
  const [vuLevels, setVuLevels] = useState({ left: 0, right: 0 });
  const [confirmClear, setConfirmClear] = useState(false);

  // Poll real audio stereo analyser for VU meter (strictly zeroed when no Bluetooth is connected)
  useEffect(() => {
    if (!hasBluetoothConnected || state.isMuted || state.isStandby) {
      setVuLevels({ left: 0, right: 0 });
      return;
    }
    const interval = window.setInterval(() => {
      const live = audioEngine.getStereoLevels();
      if (live.left > 0.01 || live.right > 0.01) {
        setVuLevels({ left: live.left, right: live.right });
      } else {
        setVuLevels({ left: 0, right: 0 });
      }
    }, 90);
    return () => window.clearInterval(interval);
  }, [hasBluetoothConnected, state.isMuted, state.isStandby]);

  const activePreset =
    state.presets.find((p) => p.id === state.activePresetId) || state.presets[0];

  const gainPct = ((state.masterVolumeDb + 60) / 66) * 100;
  const limiterState = !hasBluetoothConnected
    ? { label: 'BT Audio Locked', color: 'text-[#768092]', dot: 'bg-[#31353e]' }
    : state.masterVolumeDb >= 0
    ? { label: 'Limiting Active', color: 'text-[#ff5252]', dot: 'bg-[#ff5252]' }
    : state.masterVolumeDb >= -3
    ? { label: 'Soft Knee Engaged', color: 'text-[#ff7a00]', dot: 'bg-[#ff7a00]' }
    : { label: 'Limiter Idle', color: 'text-[#a8b2c3]', dot: 'bg-[#31353e]' };

  // Build smooth SVG EQ frequency response curve
  const eqYs = state.eqBands.map((db) => 50 - db * 2.8);
  const eqPath = `M 0,${eqYs[0]} Q 50,${eqYs[0]} 90,${eqYs[0]} T 175,${eqYs[1]} T 250,${eqYs[2]} T 340,${eqYs[3]} T 430,${eqYs[4]} L 500,${eqYs[4]}`;
  const eqAreaPath = `${eqPath} L 500,100 L 0,100 Z`;

  const updatePuckFromPointer = (clientX: number, clientY: number) => {
    if (!arenaRef.current) return;
    const rect = arenaRef.current.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    let relX = clientX - rect.left - cx;
    let relY = clientY - rect.top - cy;
    const maxDist = rect.width / 2 - 20;
    const dist = Math.sqrt(relX * relX + relY * relY);
    if (dist > maxDist) {
      relX = (relX / dist) * maxDist;
      relY = (relY / dist) * maxDist;
    }
    const normX = Number(((relX / maxDist) * 5).toFixed(1));
    const normY = Number(((-relY / maxDist) * 5).toFixed(1));
    onSetBalanceFader(normX, normY);
  };

  // Convert normalized -5..+5 back to pixel percentage offset (max ±38% of box)
  const puckOffsetX = `${(state.balanceX / 5) * 38}%`;
  const puckOffsetY = `${(-state.faderY / 5) * 38}%`;

  return (
    <div className="flex flex-col gap-5">
      {/* Segmented Sub-Tab Switcher for DSP EQ, 11-Stem Music Separation, and Media Sources */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#181c24] border border-[#262a33] rounded-2xl p-2">
        <div className="flex items-center gap-1 flex-wrap" role="tablist" aria-label="Settings and audio engine modules">
          {(
            [
              { id: 'dsp', label: 'EQ & Surround Matrix' },
              {
                id: 'stems',
                label: state.musicStemModeEnabled
                  ? 'Music Stem Mixer (Active)'
                  : 'Music Stem Mixer (11 Stems)',
              },
              { id: 'sources', label: 'Media Sources & Codecs' },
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

        <span className="font-mono text-xs text-[#ffb68b] px-2">
          {state.roomProfileName} · {state.surroundMode}
        </span>
      </div>

      {subTab === 'stems' && (
        <StemSeparationPanel
          enabled={state.musicStemModeEnabled}
          stemRouting={state.stemRouting}
          onToggleEnabled={onToggleMusicStemMode}
          onUpdateStem={onUpdateStemRouting}
          onApplyConcertPreset={onApplyConcertStemPreset}
          onResetStems={onResetStemRouting}
        />
      )}

      {subTab === 'sources' && (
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

      {subTab === 'dsp' && (
        <>
      {/* Profile & Local Storage Synced Ribbon */}
      <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col">
          <span className="font-mono text-xs text-[#ffb68b]">
            DSP Core Matrix · 96kHz / 32-bit Floating
          </span>
          <h1 className="text-lg font-bold text-[#dfe2ee] mt-0.5">
            {state.roomProfileName} ({state.surroundMode} Architecture)
          </h1>
        </div>
        <div className="flex items-center gap-3 font-mono text-xs shrink-0">
          <span className="text-[#00e3fd]">Synced Local DB</span>
          <span className="text-[#31353e]" aria-hidden="true">·</span>
          <span className="text-[#ffb870] tabular-nums">{state.presets.length} Presets Stored</span>
        </div>
      </section>

      {/* Acoustic Preset Matrix Deck */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-semibold text-[#dfe2ee]">Acoustic Preset Matrix</h2>
          <span className="font-mono text-xs text-[#ffb68b]">Active: {activePreset.name}</span>
        </div>

        <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
          {state.presets.map((preset) => {
            const active = preset.id === state.activePresetId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset.id)}
                className={`shrink-0 min-w-[168px] p-4 rounded-2xl text-left flex flex-col gap-1.5 relative overflow-hidden transition-all active:scale-[0.98] cursor-pointer border ${
                  active
                    ? 'bg-[#262a33] border-[#ff7a00]/60'
                    : 'bg-[#181c24] hover:bg-[#1c2028] border-[#262a33]'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <PresetIcon icon={preset.icon} active={active} />
                  {active && (
                    <span className="w-2 h-2 rounded-full bg-[#ff7a00] shadow-[0_0_8px_#ff7a00]" />
                  )}
                </div>
                <span className="text-sm font-bold text-[#dfe2ee] mt-1">{preset.name}</span>
                <span className="text-xs text-[#a8b2c3] leading-snug">{preset.subtitle}</span>
                {active && <div className="absolute bottom-0 inset-x-0 h-0.5 bg-[#ff7a00]" />}
              </button>
            );
          })}
        </div>
      </section>

      {/* Master Gain & 2D Spatial Panner */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* DSP Output Gain Bay */}
        <div className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-[#ffb68b]" />
              <h3 className="text-sm font-semibold text-[#dfe2ee]">DSP Output Gain</h3>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-xs">
              <span className={`w-2 h-2 rounded-full ${limiterState.dot}`} />
              <span className={limiterState.color}>{limiterState.label}</span>
            </div>
          </div>

          <div className="bg-[#0a0e16] border border-[#1c2028] p-4 rounded-xl flex items-center justify-between gap-4">
            <div>
              <span className="font-mono text-[10px] text-[#768092] block">ATTENUATION TRIM</span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="font-display text-3xl font-bold text-[#dfe2ee] tabular-nums">
                  {state.masterVolumeDb > 0 ? '+' : ''}
                  {state.masterVolumeDb.toFixed(1)}
                </span>
                <span className="font-mono text-xs text-[#ffb68b]">dB</span>
              </div>
            </div>

            {/* Live Stereo VU Ladder */}
            <div className="flex items-end gap-1.5 h-14 w-32 p-2 bg-[#181c24] rounded-lg border border-[#262a33]">
              {[vuLevels.left, vuLevels.right].map((lvl, chIdx) => (
                <div key={chIdx} className="flex-1 flex flex-col-reverse gap-0.5 h-full">
                  {[0.15, 0.3, 0.45, 0.6, 0.78, 0.92].map((thresh, segIdx) => {
                    const lit = lvl >= thresh;
                    const color =
                      segIdx === 5
                        ? 'bg-[#ff5252]'
                        : segIdx === 4
                        ? 'bg-[#ff7a00]'
                        : segIdx === 3
                        ? 'bg-[#e48b1b]'
                        : 'bg-[#00e3fd]';
                    return (
                      <span
                        key={segIdx}
                        className={`flex-1 rounded-xs transition-opacity duration-75 ${color} ${
                          lit ? 'opacity-100' : 'opacity-15'
                        }`}
                      />
                    );
                  })}
                </div>
              ))}
              <div className="flex flex-col justify-between h-full font-mono text-[8px] text-[#768092] pl-0.5 tabular-nums">
                <span>0</span>
                <span>-6</span>
                <span>-24</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex justify-between font-mono text-[10px] text-[#768092] tabular-nums">
              <span>-60 dB</span>
              <span>-24 dB</span>
              <span className="text-[#ffb68b]">-12 dB</span>
              <span>0 dB</span>
              <span className="text-[#ff5252]">+6 dB</span>
            </div>
            <div className="relative h-6 flex items-center">
              <div className="w-full h-2 bg-[#0a0e16] rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#00e3fd] via-[#ffb68b] to-[#ff7a00] rounded-full"
                  style={{ width: `${gainPct}%` }}
                />
              </div>
              <input
                type="range"
                aria-label="Master DSP Output Gain"
                min={-60}
                max={6}
                step={0.5}
                value={state.masterVolumeDb}
                onChange={(e) => onSetMasterVolumeDb(parseFloat(e.target.value))}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* 2D Spatial Balance & Fader Joystick */}
        <div className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Crosshair className="w-4 h-4 text-[#00e3fd]" />
              <h3 className="text-sm font-semibold text-[#dfe2ee]">Spatial Balance &amp; Fader</h3>
            </div>
            <button
              type="button"
              onClick={() => onSetBalanceFader(0, 0)}
              className="px-2.5 py-1 rounded-lg bg-[#262a33] hover:bg-[#31353e] text-[#ffb68b] font-mono text-xs font-bold cursor-pointer"
            >
              Re-Center
            </button>
          </div>

          <div className="flex items-center justify-center py-1">
            <div
              ref={arenaRef}
              onPointerDown={(e) => {
                draggingPuck.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
                updatePuckFromPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (!draggingPuck.current) return;
                updatePuckFromPointer(e.clientX, e.clientY);
              }}
              onPointerUp={() => {
                draggingPuck.current = false;
              }}
              className="relative w-full max-w-[230px] aspect-square bg-[#0a0e16] border border-[#262a33] rounded-xl flex items-center justify-center overflow-hidden touch-none select-none cursor-crosshair"
            >
              <div className="absolute w-[80%] h-[80%] rounded-full border border-[#1c2028] pointer-events-none" />
              <div className="absolute w-[50%] h-[50%] rounded-full border border-[#262a33] pointer-events-none" />
              <div className="absolute inset-x-0 h-px bg-[#262a33] pointer-events-none" />
              <div className="absolute inset-y-0 w-px bg-[#262a33] pointer-events-none" />

              <span className="absolute top-2 font-mono text-[9px] text-[#00e3fd] font-bold pointer-events-none">
                FRONT (CENTER)
              </span>
              <span className="absolute bottom-2 font-mono text-[9px] text-[#768092] pointer-events-none">
                REAR (SURROUND)
              </span>
              <span className="absolute left-2 font-mono text-[9px] text-[#768092] pointer-events-none">
                LEFT
              </span>
              <span className="absolute right-2 font-mono text-[9px] text-[#768092] pointer-events-none">
                RIGHT
              </span>

              {/* Draggable Puck */}
              <div
                style={{
                  left: `calc(50% + ${puckOffsetX})`,
                  top: `calc(50% + ${puckOffsetY})`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#00e3fd] text-[#0a0e16] flex items-center justify-center shadow-[0_0_14px_rgba(0,227,253,0.65)] pointer-events-none"
              >
                <Radio className="w-4 h-4" />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-around bg-[#0a0e16] border border-[#1c2028] p-2.5 rounded-xl font-mono text-xs tabular-nums">
            <div>
              <span className="text-[#768092] mr-1.5">L/R BAL:</span>
              <span className="text-[#00e3fd] font-bold">
                {state.balanceX > 0
                  ? `+${state.balanceX.toFixed(1)} (R)`
                  : state.balanceX < 0
                  ? `${state.balanceX.toFixed(1)} (L)`
                  : '0.0 (C)'}
              </span>
            </div>
            <div className="w-px h-3.5 bg-[#262a33]" />
            <div>
              <span className="text-[#768092] mr-1.5">F/R FADE:</span>
              <span className="text-[#ffb68b] font-bold">
                {state.faderY > 0
                  ? `+${state.faderY.toFixed(1)} (F)`
                  : state.faderY < 0
                  ? `${state.faderY.toFixed(1)} (R)`
                  : '0.0 (CTR)'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 5-Band Studio Parametric EQ */}
      <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-base font-bold text-[#dfe2ee]">5-Band Studio Parametric EQ</h3>
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-[#a8b2c3] tabular-nums">
              Preamp <strong className="text-[#ffb68b]">+0.0 dB</strong>
            </span>
            <button
              type="button"
              onClick={onResetEqFlat}
              className="px-3 py-1.5 rounded-lg bg-[#262a33] hover:bg-[#31353e] text-[#dfe2ee] font-mono text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Flat
            </button>
          </div>
        </div>

        {/* Dynamic SVG Frequency Response Curve */}
        <div className="bg-[#0a0e16] border border-[#1c2028] rounded-xl p-3">
          <div className="flex justify-between font-mono text-[10px] text-[#768092] px-1">
            <span>+12 dB</span>
            <span>0 dB Ref</span>
            <span>-12 dB</span>
          </div>
          <div className="h-28 w-full relative mt-1">
            <svg className="w-full h-full overflow-visible" viewBox="0 0 500 100" preserveAspectRatio="none">
              <defs>
                <linearGradient id="kvEqGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#ff7a00" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#00daf3" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <line x1="0" y1="50" x2="500" y2="50" stroke="#31353e" strokeDasharray="3 3" />
              <path d={eqAreaPath} fill="url(#kvEqGrad)" />
              <path d={eqPath} fill="none" stroke="#ffb68b" strokeWidth="2.5" strokeLinecap="round" />
              {eqYs.map((cy, idx) => {
                const cx = [60, 160, 250, 345, 440][idx];
                const fills = ['#ff7a00', '#ffb68b', '#00e3fd', '#bdf4ff', '#ffb870'];
                return <circle key={idx} cx={cx} cy={cy} r="4.5" fill={fills[idx]} />;
              })}
            </svg>
          </div>
        </div>

        {/* 5 Interactive Band Sliders */}
        <div className="grid grid-cols-5 gap-2.5 pt-1">
          {state.eqBands.map((val, idx) => {
            const fillPct = ((val + 12) / 24) * 100;
            const barColors = [
              'bg-[#ff7a00]',
              'bg-[#ffb68b]',
              'bg-[#00e3fd]',
              'bg-[#bdf4ff]',
              'bg-[#ffb870]',
            ];
            return (
              <div key={EQ_BAND_LABELS[idx]} className="flex flex-col items-center gap-2">
                <span className="font-mono text-xs font-bold text-[#dfe2ee] tabular-nums">
                  {val > 0 ? '+' : ''}
                  {val.toFixed(1)}
                </span>
                <div className="relative w-10 h-36 bg-[#0a0e16] border border-[#262a33] rounded-xl flex items-center justify-center p-2">
                  <div className="absolute inset-x-1.5 h-px bg-[#31353e] pointer-events-none" />
                  <div className="w-2 h-full bg-[#1c2028] rounded-full overflow-hidden flex flex-col justify-end pointer-events-none">
                    <div
                      className={`w-full rounded-full transition-all duration-75 ${barColors[idx]}`}
                      style={{ height: `${fillPct}%` }}
                    />
                  </div>
                  {/* Vertical range overlay using writing-mode */}
                  <input
                    type="range"
                    aria-label={`${EQ_BAND_LABELS[idx]} ${EQ_BAND_ROLES[idx]} band`}
                    min={-12}
                    max={12}
                    step={0.5}
                    value={val}
                    onChange={(e) => onUpdateEqBand(idx, parseFloat(e.target.value))}
                    style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </div>
                <span className="font-mono text-xs font-bold text-[#dfe2ee]">
                  {EQ_BAND_LABELS[idx]}
                </span>
                <span className="font-mono text-[10px] text-[#768092]">{EQ_BAND_ROLES[idx]}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Surround Matrix & Calibration + Privacy */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Surround Matrix & Psychoacoustics */}
        <section className="lg:col-span-7 bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-4">
          <h3 className="text-base font-bold text-[#dfe2ee]">Surround Matrix &amp; Psychoacoustics</h3>

          {/* Virtual Binaural Spatializer Toggle */}
          <div className="p-4 rounded-xl bg-[#0a0e16] border border-[#1c2028] flex items-center justify-between gap-4">
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[#dfe2ee]">
                  Virtual Binaural Spatializer
                </span>
                <span className="font-mono text-[10px] font-bold text-[#ff7a00]">ITD Engine</span>
              </div>
              <p className="text-xs text-[#a8b2c3] mt-0.5">
                Interaural Time Difference synthesis for multi-driver simulation over 2.0 / 2.1
                chassis.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={state.virtualSurround}
              onClick={onToggleVirtualSurround}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full p-0.5 transition-colors ${
                state.virtualSurround ? 'bg-[#00e3fd]' : 'bg-[#262a33]'
              }`}
            >
              <span
                className={`inline-block h-6 w-6 rounded-full bg-[#0a0e16] transition-transform ${
                  state.virtualSurround ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Stereo Widening Aperture */}
          <div className="p-4 rounded-xl bg-[#0a0e16] border border-[#1c2028] flex flex-col gap-2">
            <div className="flex items-center justify-between font-mono text-xs">
              <span className="text-[#dfe2ee]">Stereo Widening Aperture</span>
              <span className="text-[#00e3fd] font-bold tabular-nums">{state.wideningPercent}%</span>
            </div>
            <input
              type="range"
              aria-label="Stereo Widening Aperture"
              min={0}
              max={200}
              step={1}
              value={state.wideningPercent}
              onChange={(e) => onSetWidening(parseInt(e.target.value, 10))}
              className="w-full h-2 bg-[#1c2028] rounded-lg kv-slider kv-slider-cyan"
            />
            <div className="flex justify-between font-mono text-[10px] text-[#768092]">
              <span>0% Mono</span>
              <span>100% Direct Ref</span>
              <span>200% Wide</span>
            </div>
          </div>

          {/* Subwoofer Low-Pass Crossover */}
          <div className="p-4 rounded-xl bg-[#0a0e16] border border-[#1c2028] flex flex-col gap-2.5">
            <div className="flex items-center justify-between font-mono text-xs">
              <span className="text-[#dfe2ee]">Subwoofer Low-Pass Crossover</span>
              <span className="text-[#ffb68b]">
                {state.crossoverHz === 80 ? '80 Hz (THX Reference)' : `${state.crossoverHz} Hz`}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {CROSSOVER_OPTIONS.map((freq) => {
                const active = state.crossoverHz === freq;
                return (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => onSetCrossover(freq)}
                    className={`min-h-[40px] rounded-lg font-mono text-xs font-bold transition-all cursor-pointer tabular-nums ${
                      active
                        ? 'bg-[#ff7a00] text-[#0a0e16]'
                        : 'bg-[#1c2028] hover:bg-[#262a33] text-[#dfe2ee]'
                    }`}
                  >
                    {freq}Hz
                  </button>
                );
              })}
            </div>
          </div>

          {/* A/V Lip-Sync Delay */}
          <div className="p-4 rounded-xl bg-[#0a0e16] border border-[#1c2028] flex flex-col gap-2">
            <div className="flex items-center justify-between font-mono text-xs">
              <span className="text-[#dfe2ee]">A/V Lip-Sync Latency Delay</span>
              <span className="text-[#ffb870] font-bold tabular-nums">{state.lipSyncDelayMs} ms</span>
            </div>
            <input
              type="range"
              aria-label="Lip Sync Delay Compensation"
              min={0}
              max={250}
              step={1}
              value={state.lipSyncDelayMs}
              onChange={(e) => onSetLipSync(parseInt(e.target.value, 10))}
              className="w-full h-2 bg-[#1c2028] rounded-lg kv-slider kv-slider-amber"
            />
            <div className="flex justify-between font-mono text-[10px] text-[#768092] tabular-nums">
              <span>0 ms (HDMI eARC)</span>
              <span>42 ms (BT A2DP)</span>
              <span>250 ms Max</span>
            </div>
          </div>
        </section>

        {/* RIGHT: Room Acoustic Calibration + Privacy-First Architecture */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* Room Calibration Engine */}
          <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center gap-2.5">
              <Mic className="w-5 h-5 text-[#00e3fd]" />
              <div>
                <h3 className="text-base font-bold text-[#dfe2ee]">Room Acoustic Calibration</h3>
                <span className="font-mono text-[11px] text-[#a8b2c3]">
                  7-Step Guided Sweep &amp; Delay Wizard
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-[#0a0e16] border border-[#1c2028]">
                <span className="font-mono text-[10px] text-[#768092] block">CHIRP</span>
                <span className="font-mono text-xs font-bold text-[#00e3fd]">FIR Matrix</span>
              </div>
              <div className="p-2.5 rounded-xl bg-[#0a0e16] border border-[#1c2028]">
                <span className="font-mono text-[10px] text-[#768092] block">TIMING</span>
                <span className="font-mono text-xs font-bold text-[#ffb68b]">±0.05 ms</span>
              </div>
              <div className="p-2.5 rounded-xl bg-[#0a0e16] border border-[#1c2028]">
                <span className="font-mono text-[10px] text-[#768092] block">NOTCHES</span>
                <span className="font-mono text-xs font-bold text-[#ffb870]">32 IIR</span>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onOpenCalibration}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#00e3fd] hover:bg-[#3deaff] text-[#0a0e16] font-mono text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Mic className="w-4 h-4" />
                Launch 7-Step Calibration Wizard
              </button>

              <button
                type="button"
                onClick={() => onNavigate('room')}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#262a33] hover:bg-[#31353e] text-[#dfe2ee] font-mono text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Ruler className="w-4 h-4 text-[#ffb68b]" />
                Configure Manual Distance &amp; Trims
              </button>
            </div>
          </section>

          {/* Privacy-First Architecture & Data Management (from SettingsScreen.kt) */}
          <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#00e676]" />
                <h3 className="text-sm font-bold text-[#dfe2ee]">Privacy-First Architecture</h3>
              </div>
              <span className="font-mono text-[11px] text-[#00e676]">Local Only</span>
            </div>

            <ul className="text-xs text-[#a8b2c3] space-y-1.5 leading-relaxed">
              <li>• Zero cloud account requirement or remote sign-in.</li>
              <li>• Zero analytics or third-party tracking scripts.</li>
              <li>• Speaker configurations and EQ presets persist locally on this device.</li>
            </ul>

            <div className="flex items-center justify-between pt-3 border-t border-[#262a33]">
              <div>
                <span className="text-sm font-semibold text-[#dfe2ee] block">
                  DSP Matrix Processing
                </span>
                <span className="text-xs text-[#768092]">
                  Master bypass for EQ and spatial delay trims
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={state.dspEnabled}
                onClick={onToggleDspEnabled}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full p-0.5 transition-colors ${
                  state.dspEnabled ? 'bg-[#00e3fd]' : 'bg-[#262a33]'
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 rounded-full bg-[#0a0e16] transition-transform ${
                    state.dspEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="pt-2 border-t border-[#262a33] flex flex-col gap-2">
              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-[#ff5252]/50 text-[#ff5252] hover:bg-[#ff5252]/10 font-mono text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  Clear All Stored Configurations
                </button>
              ) : (
                <div className="flex items-center justify-between gap-2 bg-[#0a0e16] p-2.5 rounded-xl border border-[#ff5252]/50">
                  <span className="text-xs text-[#ffb4ab]">Reset all local presets?</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="px-3 py-1.5 rounded-lg bg-[#262a33] text-[#dfe2ee] font-mono text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClearStoredData();
                        setConfirmClear(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#ff5252] text-[#0a0e16] font-mono text-xs font-bold cursor-pointer"
                    >
                      Confirm Reset
                    </button>
                  </div>
                </div>
              )}
              <p className="font-mono text-[11px] text-[#768092] pt-1">
                KV Surround · Developed by KV Creations
              </p>
            </div>
          </section>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
