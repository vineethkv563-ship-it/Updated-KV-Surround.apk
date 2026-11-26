import React, { useRef, useState } from 'react';
import {
  RotateCcw,
  Save,
  Plus,
  Minus,
  Eye,
  EyeOff,
  Tv,
  Ear,
  Speaker,
  Volume2,
  Headphones,
  Ruler,
  Sliders,
  Compass,
  Bluetooth,
} from 'lucide-react';
import {
  ActiveTopologySummary,
  ALL_CHANNEL_CODES,
  BT_CHANNEL_MODE_META,
  BtSpeakerChannelMode,
  CHANNEL_GROUP_OPTIONS,
  formatAssignedChannels,
  getChannelPosition,
  SPEAKER_CHANNEL_META,
  SpeakerChannelCode,
  SpeakerDevice,
  TabRoute,
} from '../types/surround';
import { SurroundState } from '../store/useSurroundStore';
import { audioEngine } from '../audio/audioEngine';

interface RoomSetupViewProps {
  state: SurroundState;
  topology: ActiveTopologySummary;
  onSelectSpeaker: (id: string) => void;
  onUpdateSpeaker: (id: string, patch: Partial<SpeakerDevice>) => void;
  onSetBtChannelMode: (id: string, mode: BtSpeakerChannelMode) => void;
  onSetAssignedChannels: (id: string, channels: SpeakerChannelCode[]) => void;
  onUpdateListenerPos: (pos: { x: number; y: number }) => void;
  onUpdateChannelPosition: (channel: SpeakerChannelCode, x: number, y: number) => void;
  onToggleSolo: (id: string) => void;
  onResetItu: () => void;
  onSaveSnapshot: () => void;
  onApplyPreset: (presetId: string) => void;
  onShowToast: (msg: string) => void;
  onNavigate: (tab: TabRoute) => void;
}

const BT_MODE_OPTIONS: BtSpeakerChannelMode[] = ['single_mono', 'double_stereo', 'system_2_1'];
const CORE_SLOTS: SpeakerChannelCode[] = ['FL', 'FR', 'C', 'SUB1', 'SUB2', 'SL', 'SR', 'BL', 'BR'];

function sameChannels(a: SpeakerChannelCode[], b: SpeakerChannelCode[]): boolean {
  return a.length === b.length && a.every((ch, i) => ch === b[i]);
}

export function RoomSetupView({
  state,
  topology,
  onSelectSpeaker,
  onUpdateSpeaker,
  onSetBtChannelMode,
  onSetAssignedChannels,
  onUpdateListenerPos,
  onUpdateChannelPosition,
  onToggleSolo,
  onResetItu,
  onSaveSnapshot,
  onApplyPreset,
  onShowToast,
  onNavigate,
}: RoomSetupViewProps) {
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [showFieldArc, setShowFieldArc] = useState(true);
  const [showAllSlots, setShowAllSlots] = useState(false);
  const [draggingTarget, setDraggingTarget] = useState<
    { type: 'listener' } | { type: 'channel'; channel: SpeakerChannelCode } | null
  >(null);
  const [testingChannel, setTestingChannel] = useState<SpeakerChannelCode | null>(null);
  const movedDuringDragRef = useRef(false);

  const selectedSpeaker =
    state.speakers.find((s) => s.id === state.selectedSpeakerId) || state.speakers[0];

  const visibleChannels = ALL_CHANNEL_CODES.filter(
    (ch) => showAllSlots || CORE_SLOTS.includes(ch) || Boolean(topology.channelToSpeaker[ch])
  );

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingTarget || !canvasRef.current) return;
    movedDuringDragRef.current = true;
    const rect = canvasRef.current.getBoundingClientRect();
    const rawPctX = ((e.clientX - rect.left) / rect.width) * 100;
    const rawPctY = ((e.clientY - rect.top) / rect.height) * 100;
    // Compensate for CSS scale(zoom) around 50%, 50%
    const unzoomedX = (rawPctX - 50) / zoom + 50;
    const unzoomedY = (rawPctY - 50) / zoom + 50;

    if (draggingTarget.type === 'listener') {
      const clampedX = Math.max(15, Math.min(85, Math.round(unzoomedX * 10) / 10));
      const clampedY = Math.max(15, Math.min(85, Math.round(unzoomedY * 10) / 10));
      onUpdateListenerPos({ x: clampedX, y: clampedY });
      return;
    }

    onUpdateChannelPosition(draggingTarget.channel, unzoomedX, unzoomedY);
  };

  const handleChannelTest = (ch: SpeakerChannelCode) => {
    if (!selectedSpeaker || selectedSpeaker.status !== 'connected') {
      onShowToast('Connect a Bluetooth device before running test tones');
      return;
    }
    if (testingChannel === ch) {
      audioEngine.stopTestSignal();
      setTestingChannel(null);
      return;
    }
    setTestingChannel(ch);
    const isSubCh = SPEAKER_CHANNEL_META[ch].isSub;
    audioEngine.playChannelTest(
      ch,
      isSubCh ? 'sub' : 'pink',
      2400,
      selectedSpeaker.phaseInverted ?? false,
      state.crossoverHz,
      () => setTestingChannel((cur) => (cur === ch ? null : cur))
    );
  };

  if (!selectedSpeaker) {
    return (
      <div className="bg-[#181c24] border border-[#262a33] rounded-2xl p-8 md:p-12 flex flex-col items-center text-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-[#0a0e16] border border-[#262a33] flex items-center justify-center text-[#00e3fd]">
          <Bluetooth className="w-8 h-8" />
        </div>
        <div className="flex flex-col gap-1.5 max-w-md">
          <h1 className="text-xl font-bold text-[#dfe2ee]">No Bluetooth Device Connected</h1>
          <p className="text-sm text-[#a8b2c3] leading-relaxed">
            Room placement, speaker distances, and acoustic test tones remain empty until you
            connect a Bluetooth speaker. Audio will never route to the built-in phone speaker.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('devices')}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#ff7a00] hover:bg-[#ff8a1f] text-[#0a0e16] font-mono text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
        >
          <Bluetooth className="w-4 h-4" />
          Connect Bluetooth Device
        </button>
      </div>
    );
  }

  const isSelectedConnected = selectedSpeaker.status === 'connected';
  const hasSub =
    selectedSpeaker.btChannelMode === 'system_2_1' ||
    selectedSpeaker.assignedChannels.some((c) => SPEAKER_CHANNEL_META[c].isSub);
  const groupOptions = CHANNEL_GROUP_OPTIONS[selectedSpeaker.btChannelMode];

  return (
    <div className="flex flex-col gap-5">
      {/* Top Soundstage Virtualizer Bar */}
      <div className="bg-[#181c24] border border-[#262a33] rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-lg font-bold text-[#dfe2ee] tracking-tight">
              Soundstage Virtualizer
            </h1>
            <span className="font-mono text-xs text-[#00e3fd]">
              ITU-R {topology.notation} · {topology.subCount}{' '}
              {topology.subCount === 1 ? 'Sub' : 'Subs'}
            </span>
          </div>
          <p className="text-xs text-[#a8b2c3] mt-0.5">
            Drag any speaker, subwoofer, height channel, or sweet spot anywhere in the room to
            auto-calculate distance &amp; delay
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => setShowAllSlots((v) => !v)}
            className={`min-h-[40px] px-3 py-2 rounded-lg font-mono text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              showAllSlots
                ? 'bg-[#c084fc] text-[#0a0e16]'
                : 'bg-[#262a33] hover:bg-[#31353e] text-[#dfe2ee]'
            }`}
          >
            {showAllSlots ? 'All 17 Slots' : 'Show Height / Wide'}
          </button>
          <button
            type="button"
            onClick={onResetItu}
            className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#262a33] hover:bg-[#31353e] text-[#dfe2ee] font-mono text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#00e3fd]" />
            Reset
          </button>
          <button
            type="button"
            onClick={() => {
              onSaveSnapshot();
              onShowToast('Room geometry and speaker positions saved');
            }}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-[#ff7a00] hover:bg-[#ff8a1f] text-[#0a0e16] font-mono text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: Interactive Polar Radar & Room Profile */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {/* 3-Metric Telemetry Strip */}
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="bg-[#0a0e16] border border-[#262a33] rounded-xl p-3">
              <div className="font-mono text-[10px] text-[#a8b2c3] tracking-wider">
                SWEET SPOT DIST
              </div>
              <div className="font-display text-xl font-bold text-[#00e3fd] tabular-nums mt-0.5">
                {selectedSpeaker.distanceMeters.toFixed(2)}
                <span className="font-mono text-xs text-[#768092] ml-0.5">m</span>
              </div>
            </div>
            <div className="bg-[#0a0e16] border border-[#262a33] rounded-xl p-3">
              <div className="font-mono text-[10px] text-[#a8b2c3] tracking-wider">
                LFE CORNER CUT
              </div>
              <div className="font-display text-xl font-bold text-[#ff7a00] tabular-nums mt-0.5">
                {state.crossoverHz}
                <span className="font-mono text-xs text-[#768092] ml-0.5">Hz</span>
              </div>
            </div>
            <div className="bg-[#0a0e16] border border-[#262a33] rounded-xl p-3">
              <div className="font-mono text-[10px] text-[#a8b2c3] tracking-wider">
                DSP SYNCHRONY
              </div>
              <div className="font-display text-xl font-bold text-[#bdf4ff] tabular-nums mt-0.5">
                {selectedSpeaker.delayMs.toFixed(1)}
                <span className="font-mono text-xs text-[#768092] ml-0.5">ms</span>
              </div>
            </div>
          </div>

          {/* Interactive Polar Soundstage Canvas */}
          <div
            ref={canvasRef}
            onPointerMove={handleStagePointerMove}
            onPointerUp={() => setDraggingTarget(null)}
            onPointerCancel={() => setDraggingTarget(null)}
            className="relative w-full aspect-square max-h-[540px] bg-[#0a0e16] border border-[#262a33] rounded-2xl overflow-hidden select-none touch-none"
          >
            {/* Reference Display Bar */}
            <div className="absolute top-3 inset-x-0 mx-auto w-52 z-20 flex flex-col items-center pointer-events-none">
              <div className="w-full h-2.5 rounded-full bg-[#262a33] flex items-center justify-center">
                <div className="w-14 h-1 bg-[#00e3fd] rounded-full" />
              </div>
              <div className="flex items-center gap-1.5 mt-1 font-mono text-[10px] text-[#00e3fd] tracking-wider">
                <Tv className="w-3 h-3" />
                <span>REFERENCE DISPLAY</span>
              </div>
            </div>

            {/* Canvas Floating Controls */}
            <div className="absolute top-3 right-3 z-30 flex flex-col gap-1.5">
              <button
                type="button"
                aria-label="Zoom in radar"
                onClick={() => setZoom((z) => Math.min(1.25, Number((z + 0.1).toFixed(2))))}
                className="w-9 h-9 rounded-lg bg-[#1c2028]/90 border border-[#31353e] text-[#dfe2ee] hover:text-[#00e3fd] flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Zoom out radar"
                onClick={() => setZoom((z) => Math.max(0.85, Number((z - 0.1).toFixed(2))))}
                className="w-9 h-9 rounded-lg bg-[#1c2028]/90 border border-[#31353e] text-[#dfe2ee] hover:text-[#00e3fd] flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Toggle acoustic hearing arc"
                onClick={() => setShowFieldArc((v) => !v)}
                className={`w-9 h-9 rounded-lg bg-[#1c2028]/90 border border-[#31353e] flex items-center justify-center cursor-pointer ${
                  showFieldArc ? 'text-[#00e3fd]' : 'text-[#768092]'
                }`}
              >
                {showFieldArc ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>
            </div>

            {/* Scaled Polar Grid Container */}
            <div
              className="absolute inset-0 transition-transform duration-150"
              style={{ transform: `scale(${zoom})` }}
            >
              <svg className="w-full h-full absolute inset-0" viewBox="0 0 400 400">
                <defs>
                  <radialGradient id="sweetSpotAura" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#00daf3" stopOpacity="0.22" />
                    <stop offset="65%" stopColor="#00daf3" stopOpacity="0.06" />
                    <stop offset="100%" stopColor="#00daf3" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Crosshair */}
                <line x1="200" y1="24" x2="200" y2="380" stroke="#262a33" strokeDasharray="3,3" />
                <line x1="20" y1="200" x2="380" y2="200" stroke="#262a33" strokeDasharray="3,3" />

                {/* Distance Rings */}
                <circle cx="200" cy="200" r="40" fill="none" stroke="#262a33" />
                <circle cx="200" cy="200" r="80" fill="none" stroke="#31353e" />
                <circle cx="200" cy="200" r="120" fill="none" stroke="#262a33" />
                <circle cx="200" cy="200" r="160" fill="none" stroke="#1c2028" strokeWidth="1.5" />

                {/* Ring Labels */}
                <text x="204" y="157" fill="#768092" fontSize="9" fontFamily="Space Mono">1.0m</text>
                <text x="204" y="117" fill="#a8b2c3" fontSize="9" fontFamily="Space Mono">2.0m</text>
                <text x="204" y="77" fill="#768092" fontSize="9" fontFamily="Space Mono">3.0m</text>

                {/* Golden Hearing Zone Arc */}
                {showFieldArc && (
                  <path
                    d={`M ${(state.listenerPos.x / 100) * 400 - 80} ${(state.listenerPos.y / 100) * 400 - 130} A 150 150 0 0 1 ${(state.listenerPos.x / 100) * 400 + 80} ${(state.listenerPos.y / 100) * 400 - 130} L ${(state.listenerPos.x / 100) * 400} ${(state.listenerPos.y / 100) * 400} Z`}
                    fill="url(#sweetSpotAura)"
                  />
                )}

                {/* Connection Vector Lines from Listener to ALL channels driven by the selected Bluetooth speaker */}
                {selectedSpeaker.assignedChannels.map((ch) => {
                  const meta = SPEAKER_CHANNEL_META[ch];
                  const pos = getChannelPosition(ch, state.channelPositions);
                  return (
                    <line
                      key={ch}
                      x1={(state.listenerPos.x / 100) * 400}
                      y1={(state.listenerPos.y / 100) * 400}
                      x2={(pos.x / 100) * 400}
                      y2={(pos.y / 100) * 400}
                      stroke={meta.isSub ? '#ff7a00' : meta.isHeight ? '#c084fc' : '#00e3fd'}
                      strokeWidth="1.5"
                      strokeDasharray="4,3"
                      opacity="0.8"
                    />
                  );
                })}
              </svg>

              {/* Draggable Listener Sweet Spot */}
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  movedDuringDragRef.current = false;
                  setDraggingTarget({ type: 'listener' });
                  canvasRef.current?.setPointerCapture(e.pointerId);
                }}
                style={{ left: `${state.listenerPos.x}%`, top: `${state.listenerPos.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-20 cursor-grab active:cursor-grabbing flex flex-col items-center touch-none"
              >
                <div className="w-11 h-11 rounded-full bg-[#262a33] border-2 border-[#00e3fd]/80 flex items-center justify-center shadow-lg relative">
                  <div className="absolute -top-1.5 w-3 h-1.5 bg-[#00e3fd] rounded-t" />
                  <Ear className="w-5 h-5 text-[#00e3fd]" />
                </div>
                <span className="mt-1 px-1.5 py-0.5 rounded bg-[#0a0e16]/90 font-mono text-[9px] text-[#00e3fd] tracking-wider whitespace-nowrap">
                  SWEET SPOT
                </span>
              </div>

              {/* Freely Draggable Surround, Sub & Height Channel Nodes */}
              {visibleChannels.map((ch) => {
                const meta = SPEAKER_CHANNEL_META[ch];
                const pos = getChannelPosition(ch, state.channelPositions);
                const spk = topology.channelToSpeaker[ch];
                const isSelectedGroup = spk?.id === selectedSpeaker.id;
                const isDraggingThis =
                  draggingTarget?.type === 'channel' && draggingTarget.channel === ch;
                const active = Boolean(spk);
                const isSub = meta.isSub;
                const isHeight = meta.isHeight;

                return (
                  <button
                    key={ch}
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      movedDuringDragRef.current = false;
                      if (spk) {
                        onSelectSpeaker(spk.id);
                      }
                      setDraggingTarget({ type: 'channel', channel: ch });
                      canvasRef.current?.setPointerCapture(e.pointerId);
                    }}
                    onClick={() => {
                      if (movedDuringDragRef.current) return;
                      if (spk) {
                        onSelectSpeaker(spk.id);
                      } else {
                        onShowToast(
                          `${meta.label} moved or tapped — add a Bluetooth speaker in Devices to drive it`
                        );
                      }
                    }}
                    style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center touch-none focus-visible:outline-2 focus-visible:outline-[#00e3fd] rounded-full ${
                      isDraggingThis
                        ? 'z-40 cursor-grabbing'
                        : 'z-20 cursor-grab hover:z-30'
                    }`}
                    title={`Drag ${meta.label} anywhere in the room`}
                  >
                    <div
                      className={`w-11 h-11 ${
                        isSub ? 'rounded-xl' : 'rounded-full'
                      } flex flex-col items-center justify-center shadow-lg transition-transform ${
                        isDraggingThis
                          ? 'bg-[#262a33] ring-2 ring-[#ff7a00] scale-120 shadow-[0_0_20px_rgba(255,122,0,0.55)]'
                          : isSelectedGroup
                          ? isSub
                            ? 'bg-[#262a33] ring-2 ring-[#ff7a00] scale-110'
                            : isHeight
                            ? 'bg-[#262a33] ring-2 ring-[#c084fc] scale-110'
                            : 'bg-[#262a33] ring-2 ring-[#00e3fd] scale-110'
                          : active && isSub
                          ? 'bg-[#262a33] border border-[#ff7a00]/70'
                          : active && isHeight
                          ? 'bg-[#262a33] border border-[#c084fc]/70'
                          : active
                          ? 'bg-[#262a33] border border-[#00daf3]/50'
                          : 'bg-[#141820] border border-[#262a33] opacity-65'
                      }`}
                    >
                      <span
                        className={`font-mono text-[10px] font-bold leading-none ${
                          active && isSub
                            ? 'text-[#ff7a00]'
                            : active && isHeight
                            ? 'text-[#c084fc]'
                            : active
                            ? 'text-[#00e3fd]'
                            : 'text-[#768092]'
                        }`}
                      >
                        {meta.shortLabel}
                      </span>
                      <span
                        className={`w-1.5 h-1.5 rounded-full mt-1 ${
                          active
                            ? isSub
                              ? 'bg-[#ff7a00]'
                              : isHeight
                              ? 'bg-[#c084fc]'
                              : 'bg-[#00e3fd]'
                            : 'bg-[#31353e]'
                        }`}
                      />
                    </div>
                    <span className="mt-1 px-1.5 py-0.5 rounded bg-[#0a0e16]/90 font-mono text-[8px] text-[#dfe2ee] whitespace-nowrap max-w-[96px] truncate pointer-events-none">
                      {isDraggingThis
                        ? `${Math.round(pos.x)}%, ${Math.round(pos.y)}%`
                        : spk
                        ? spk.name.replace(/^Bluetooth Amplifier \d+ /, 'Amp ').replace(/^BT Speaker \d+ /, '')
                        : 'Drag / Open'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Bottom Live Drag Status Hint */}
            <div className="absolute bottom-2.5 inset-x-3 z-30 pointer-events-none flex items-center justify-between gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-[#0a0e16]/90 border border-[#262a33] font-mono text-[10px] text-[#a8b2c3]">
                {draggingTarget
                  ? draggingTarget.type === 'listener'
                    ? `Moving Sweet Spot (${Math.round(state.listenerPos.x)}%, ${Math.round(state.listenerPos.y)}%)`
                    : `Moving ${SPEAKER_CHANNEL_META[draggingTarget.channel].label} — ${selectedSpeaker.distanceMeters.toFixed(2)}m · ${selectedSpeaker.delayMs.toFixed(1)}ms`
                  : 'Drag any speaker or sub to any spot in the room'}
              </span>
            </div>
          </div>

          {/* Room Acoustic Profile Summary Card */}
          <div className="bg-[#181c24] border border-[#262a33] rounded-2xl p-4 flex items-center gap-4">
            <div className="w-16 h-16 rounded-xl bg-[#0a0e16] border border-[#262a33] flex items-center justify-center shrink-0">
              <svg viewBox="0 0 64 64" className="w-12 h-12" aria-hidden="true">
                <rect x="8" y="10" width="48" height="44" rx="4" fill="none" stroke="#31353e" strokeWidth="1.5" />
                <path d="M14 42 Q 22 24, 32 32 T 50 22" fill="none" stroke="#00e3fd" strokeWidth="2" />
                <path d="M14 46 Q 24 34, 34 38 T 50 32" fill="none" stroke="#ff7a00" strokeWidth="1.5" opacity="0.8" />
                <circle cx="32" cy="32" r="2.5" fill="#dfe2ee" />
              </svg>
            </div>
            <div className="flex flex-col min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-[#00e3fd]">Acoustic Profile</span>
                <span className="font-mono text-xs text-[#a8b2c3]">{state.roomProfileName}</span>
              </div>
              <p className="text-sm text-[#dfe2ee] mt-0.5 truncate">
                Multi-Bluetooth {topology.notation} · {topology.subCount}{' '}
                {topology.subCount === 1 ? 'Subwoofer' : 'Dual Subwoofers (2 nos)'}
              </p>
              <span className="font-mono text-[11px] text-[#a8b2c3] mt-1">
                {state.lastCalibratedAt
                  ? `Room Calibration Active · Last Run ${state.lastCalibratedAt}`
                  : 'Room Impulse Filter Active · ITU-R Baseline'}
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT: Dynamic Speaker Configuration Console */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-5">
            {/* Speaker Switcher Dropdown */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="room-speaker-picker" className="font-mono text-[11px] text-[#a8b2c3]">
                Select Connected Bluetooth Speaker
              </label>
              <select
                id="room-speaker-picker"
                value={selectedSpeaker.id}
                onChange={(e) => onSelectSpeaker(e.target.value)}
                className="h-10 px-3 rounded-lg bg-[#0a0e16] border border-[#31353e] text-sm text-[#dfe2ee] font-mono focus:outline-none focus:border-[#00e3fd]"
              >
                {state.speakers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({formatAssignedChannels(s.assignedChannels)})
                  </option>
                ))}
              </select>
            </div>

            {/* Selected Speaker Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-[#262a33] flex items-center justify-center shrink-0 text-[#00e3fd]">
                  <Speaker className="w-5 h-5" />
                </div>
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-[#dfe2ee] truncate">
                      {selectedSpeaker.name}
                    </h2>
                    <span
                      className={`font-mono text-xs font-bold shrink-0 ${
                        isSelectedConnected ? 'text-[#00e3fd]' : 'text-[#768092]'
                      }`}
                    >
                      {isSelectedConnected ? 'Connected' : 'Offline'}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#ffb68b] truncate">
                    {formatAssignedChannels(selectedSpeaker.assignedChannels)} ·{' '}
                    {selectedSpeaker.codec}
                  </span>
                </div>
              </div>
            </div>

            {/* Bluetooth Speaker Hardware Mode & Channel Group */}
            <div className="bg-[#0a0e16] border border-[#262a33] rounded-xl p-3.5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-[#a8b2c3]">
                  Bluetooth Speaker Channel Mode
                </span>
                <span className="font-mono text-[11px] font-bold text-[#00e3fd]">
                  {BT_CHANNEL_MODE_META[selectedSpeaker.btChannelMode].channelsBadge}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {BT_MODE_OPTIONS.map((modeId) => {
                  const active = selectedSpeaker.btChannelMode === modeId;
                  return (
                    <button
                      key={modeId}
                      type="button"
                      onClick={() => onSetBtChannelMode(selectedSpeaker.id, modeId)}
                      className={`min-h-[36px] px-2 py-1 rounded-lg font-mono text-[11px] font-bold transition-colors cursor-pointer truncate ${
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

              {/* Channel Group Buttons */}
              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#1c2028]">
                {groupOptions.map((opt) => {
                  const active = sameChannels(selectedSpeaker.assignedChannels, opt.channels);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetAssignedChannels(selectedSpeaker.id, opt.channels)}
                      className={`px-2.5 py-1 rounded-md font-mono text-[11px] font-bold cursor-pointer ${
                        active
                          ? 'bg-[#00e3fd] text-[#0a0e16]'
                          : 'bg-[#181c24] hover:bg-[#262a33] text-[#dfe2ee]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {hasSub && (
                <div className="pt-2 border-t border-[#1c2028] flex flex-col gap-1.5">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="text-[#a8b2c3]">Sub Bass Drive ({state.crossoverHz}Hz)</span>
                    <span className="text-[#ffb68b] font-bold tabular-nums">
                      {selectedSpeaker.subGainDb > 0 ? '+' : ''}
                      {selectedSpeaker.subGainDb.toFixed(1)} dB
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Sub Bass Drive"
                    min={-6}
                    max={12}
                    step={0.5}
                    value={selectedSpeaker.subGainDb}
                    onChange={(e) =>
                      onUpdateSpeaker(selectedSpeaker.id, {
                        subGainDb: parseFloat(e.target.value),
                      })
                    }
                    className="w-full h-1.5 bg-[#1c2028] rounded-lg kv-slider kv-slider-amber"
                  />
                </div>
              )}
            </div>

            {/* Custom Speaker Label */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="speaker-custom-name" className="font-mono text-[11px] text-[#a8b2c3]">
                Custom Speaker Label
              </label>
              <input
                id="speaker-custom-name"
                type="text"
                value={selectedSpeaker.name}
                onChange={(e) => onUpdateSpeaker(selectedSpeaker.id, { name: e.target.value })}
                className="h-10 px-3 rounded-lg bg-[#0a0e16] border border-[#31353e] text-sm text-[#dfe2ee] focus:outline-none focus:border-[#00e3fd]"
              />
            </div>

            {/* Delay & Toe-in Readouts */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-[#0a0e16] border border-[#262a33] flex items-center justify-between">
                <div>
                  <div className="font-mono text-[10px] text-[#a8b2c3]">ACOUSTIC DELAY</div>
                  <div className="text-[11px] text-[#768092]">vs Center Ref</div>
                </div>
                <div className="font-display text-2xl font-bold text-[#00e3fd] tabular-nums">
                  {selectedSpeaker.delayMs.toFixed(1)}
                  <span className="font-mono text-xs text-[#768092] ml-0.5">ms</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#0a0e16] border border-[#262a33] flex items-center justify-between">
                <div>
                  <div className="font-mono text-[10px] text-[#a8b2c3]">TOE-IN ANGLE</div>
                  <div className="text-[11px] text-[#768092]">To Sweet Spot</div>
                </div>
                <div className="font-display text-2xl font-bold text-[#ff7a00] tabular-nums">
                  {selectedSpeaker.toeInDegrees}
                  <span className="font-mono text-xs text-[#ffb68b] ml-0.5">°</span>
                </div>
              </div>
            </div>

            {/* Radial Distance Slider */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="room-dist-slider"
                  className="font-mono text-xs text-[#dfe2ee] flex items-center gap-1.5"
                >
                  <Ruler className="w-3.5 h-3.5 text-[#00e3fd]" />
                  Radial Distance
                </label>
                <span className="font-mono text-xs font-bold text-[#00e3fd] tabular-nums">
                  {selectedSpeaker.distanceMeters.toFixed(2)} m
                </span>
              </div>
              <input
                id="room-dist-slider"
                type="range"
                min={0.8}
                max={4.0}
                step={0.05}
                value={selectedSpeaker.distanceMeters}
                onChange={(e) =>
                  onUpdateSpeaker(selectedSpeaker.id, {
                    distanceMeters: parseFloat(e.target.value),
                  })
                }
                className="w-full h-2 bg-[#0a0e16] rounded-lg kv-slider kv-slider-cyan"
              />
            </div>

            {/* Toe-In Angle Slider */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="room-toein-slider"
                  className="font-mono text-xs text-[#dfe2ee] flex items-center gap-1.5"
                >
                  <Compass className="w-3.5 h-3.5 text-[#ffb870]" />
                  Orientation / Toe-In
                </label>
                <span className="font-mono text-xs font-bold text-[#ffb870] tabular-nums">
                  {selectedSpeaker.toeInDegrees}°
                </span>
              </div>
              <input
                id="room-toein-slider"
                type="range"
                min={0}
                max={90}
                step={1}
                value={selectedSpeaker.toeInDegrees}
                onChange={(e) =>
                  onUpdateSpeaker(selectedSpeaker.id, {
                    toeInDegrees: parseInt(e.target.value, 10),
                  })
                }
                className="w-full h-2 bg-[#0a0e16] rounded-lg kv-slider kv-slider-amber"
              />
            </div>

            {/* Channel Gain Trim Slider */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="room-gain-slider"
                  className="font-mono text-xs text-[#dfe2ee] flex items-center gap-1.5"
                >
                  <Sliders className="w-3.5 h-3.5 text-[#ff7a00]" />
                  Channel Gain Trim
                </label>
                <span className="font-mono text-xs font-bold text-[#ff7a00] tabular-nums">
                  {selectedSpeaker.gainDb > 0 ? '+' : ''}
                  {selectedSpeaker.gainDb.toFixed(1)} dB
                </span>
              </div>
              <input
                id="room-gain-slider"
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={selectedSpeaker.gainDb}
                onChange={(e) =>
                  onUpdateSpeaker(selectedSpeaker.id, { gainDb: parseFloat(e.target.value) })
                }
                className="w-full h-2 bg-[#0a0e16] rounded-lg kv-slider kv-slider-amber"
              />
            </div>

            {/* Per-Channel Test Buttons & Solo */}
            <div className="flex flex-col gap-2 pt-1">
              <div className="flex flex-wrap gap-2">
                {selectedSpeaker.assignedChannels.map((ch) => {
                  const playing = testingChannel === ch;
                  return (
                    <button
                      key={ch}
                      type="button"
                      disabled={!isSelectedConnected}
                      onClick={() => handleChannelTest(ch)}
                      className={`flex-1 min-w-[90px] min-h-[42px] px-3 py-2 rounded-xl font-mono text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 whitespace-nowrap ${
                        !isSelectedConnected
                          ? 'bg-[#1c2028] text-[#768092] opacity-60 cursor-not-allowed'
                          : playing
                          ? 'bg-[#ff7a00] text-[#0a0e16] cursor-pointer'
                          : 'bg-[#262a33] hover:bg-[#31353e] text-[#dfe2ee] cursor-pointer'
                      }`}
                    >
                      <Volume2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {playing ? `Stop ${SPEAKER_CHANNEL_META[ch].shortLabel}` : `Test ${SPEAKER_CHANNEL_META[ch].shortLabel}`}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  onToggleSolo(selectedSpeaker.id);
                  onShowToast(
                    selectedSpeaker.isSolo
                      ? 'Solo mode disabled'
                      : `Soloing ${selectedSpeaker.name}`
                  );
                }}
                className={`w-full min-h-[42px] px-3 py-2 rounded-xl font-mono text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer ${
                  selectedSpeaker.isSolo
                    ? 'bg-[#00e3fd] text-[#0a0e16]'
                    : 'bg-[#0a0e16] hover:bg-[#262a33] border border-[#262a33] text-[#dfe2ee]'
                }`}
              >
                <Headphones className="w-4 h-4 shrink-0" />
                <span>{selectedSpeaker.isSolo ? 'Solo Active' : 'Solo This Bluetooth Speaker'}</span>
              </button>
            </div>
          </div>

          {/* Quick Acoustic Presets */}
          <div className="bg-[#181c24] border border-[#262a33] rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-[#a8b2c3]">Saved Acoustic Presets</span>
              <span className="font-mono text-xs text-[#00e3fd] tabular-nums">
                {state.presets.length} Profiles
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'cinema', label: 'Theater Ref' },
                { id: 'audiophile', label: 'Stereo 2.1' },
                { id: 'night', label: 'Late Night' },
              ].map((p) => {
                const active = state.activePresetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onApplyPreset(p.id);
                      onShowToast(`Applied ${p.label} acoustic profile`);
                    }}
                    className={`min-h-[40px] px-2.5 py-2 rounded-lg font-mono text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#262a33] text-[#00e3fd] ring-1 ring-[#00e3fd]/40'
                        : 'bg-[#0a0e16] text-[#a8b2c3] hover:bg-[#1c2028] hover:text-[#dfe2ee]'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
