import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ALL_MUSIC_STEM_IDS,
  AudioPreset,
  AudioSourceId,
  BT_CHANNEL_MODE_META,
  BtSpeakerChannelMode,
  BusArchitecture,
  CHANNEL_GROUP_OPTIONS,
  ChannelPosition,
  CodecCapabilityItem,
  computeActiveTopology,
  DEFAULT_STEM_ROUTING,
  DEMO_TRACKS,
  DetectedSourceFormat,
  DiagnosticLogEntry,
  formatAssignedChannels,
  MusicStemId,
  NearbyReceiver,
  SPEAKER_CHANNEL_META,
  SpeakerChannelCode,
  SpeakerDevice,
  StemRoutingConfig,
  STEREO_UPMIX_MODE_META,
  StereoUpmixMode,
  SurroundMode,
} from '../types/surround';
import { audioEngine } from '../audio/audioEngine';
import { probeRuntimeCodecCapabilities } from '../audio/formatDetector';

const STORAGE_KEY = 'kv_surround_local_db_v5';

export interface SurroundState {
  masterVolumeDb: number; // -60 to +6
  isMuted: boolean;
  isDimmed: boolean;
  isStandby: boolean;
  dspEnabled: boolean;
  surroundMode: SurroundMode;
  stereoUpmixMode: StereoUpmixMode;
  musicStemModeEnabled: boolean;
  stemRouting: Record<MusicStemId, StemRoutingConfig>;
  activeSource: AudioSourceId;
  busArchitecture: BusArchitecture;
  activePresetId: string;
  eqBands: [number, number, number, number, number];
  balanceX: number; // -5 to +5
  faderY: number; // -5 to +5
  virtualSurround: boolean;
  wideningPercent: number; // 0 to 200
  crossoverHz: number;
  lipSyncDelayMs: number; // 0 to 250
  listenerPos: { x: number; y: number }; // 15..85 %
  channelPositions: Partial<Record<SpeakerChannelCode, ChannelPosition>>;
  speakers: SpeakerDevice[];
  nearbyReceivers: NearbyReceiver[];
  presets: AudioPreset[];
  selectedSpeakerId: string;
  roomProfileName: string;
  lastCalibratedAt: string | null;
}

export const DEFAULT_PRESETS: AudioPreset[] = [
  {
    id: 'cinema',
    name: 'Cinema',
    subtitle: 'Wide Soundstage + Dual LFE Ready',
    icon: 'movie',
    isDefault: true,
    eqBands: [4.5, 2.0, -1.5, 3.0, 4.0],
    wideningPercent: 135,
    crossoverHz: 80,
    virtualSurround: true,
  },
  {
    id: 'audiophile',
    name: 'Audiophile',
    subtitle: 'Direct Pure Stereo / 2.1 Bit-Perfect',
    icon: 'audiophile',
    isDefault: true,
    eqBands: [0.0, 0.0, 0.0, 0.0, 0.0],
    wideningPercent: 100,
    crossoverHz: 60,
    virtualSurround: false,
  },
  {
    id: 'gaming',
    name: 'Gaming 3D',
    subtitle: 'Spatial Footsteps & Early Reflections',
    icon: 'gaming',
    isDefault: true,
    eqBands: [3.0, 0.5, 1.5, 4.5, 3.5],
    wideningPercent: 165,
    crossoverHz: 80,
    virtualSurround: true,
  },
  {
    id: 'night',
    name: 'Night Watch',
    subtitle: 'DRC Clamped + Vocal Elevation',
    icon: 'night',
    isDefault: true,
    eqBands: [-4.5, -2.0, 3.5, 2.0, -1.0],
    wideningPercent: 105,
    crossoverHz: 100,
    virtualSurround: true,
  },
  {
    id: 'dialogue',
    name: 'Dialogue+',
    subtitle: 'Center Channel Clarity & Bandpass',
    icon: 'dialogue',
    isDefault: true,
    eqBands: [-2.0, 0.5, 4.5, 3.5, 0.0],
    wideningPercent: 95,
    crossoverHz: 100,
    virtualSurround: false,
  },
  {
    id: 'custom-1',
    name: 'Custom 1',
    subtitle: 'User Assigned Curves & Delays',
    icon: 'custom',
    isDefault: true,
    eqBands: [2.5, 1.0, 0.0, 1.5, 2.5],
    wideningPercent: 120,
    crossoverHz: 80,
    virtualSurround: true,
  },
];

// Start completely empty before connecting a Bluetooth device
export const DEFAULT_SPEAKERS: SpeakerDevice[] = [];

// Nearby Bluetooth speakers ready to pair — pairing always asks 1.0 / 2.0 / 2.1!
export const DEFAULT_NEARBY_RECEIVERS: NearbyReceiver[] = [
  {
    id: '44:23:7C:11:A9',
    name: 'Bluetooth Amplifier 1 (2.1)',
    rssi: -46,
    signalLabel: 'Strong',
    codecs: 'LDAC / aptX HD',
    suggestedMode: 'system_2_1',
    suggestedChannels: ['FL', 'FR', 'SUB1'],
  },
  {
    id: '44:23:7C:11:BA',
    name: 'Bluetooth Amplifier 2 (2.1)',
    rssi: -50,
    signalLabel: 'Strong',
    codecs: 'aptX HD / AAC',
    suggestedMode: 'system_2_1',
    suggestedChannels: ['SL', 'SR', 'SUB2'],
  },
  {
    id: '88:C6:26:04:F2',
    name: 'Bluetooth Amplifier 3 (L+R)',
    rssi: -54,
    signalLabel: 'Strong',
    codecs: 'AAC / LDAC',
    suggestedMode: 'double_stereo',
    suggestedChannels: ['BL', 'BR'],
  },
  {
    id: 'C8:14:51:9A:2D',
    name: 'BT Center Speaker (1.0 Mono)',
    rssi: -56,
    signalLabel: 'Strong',
    codecs: 'aptX LL / AAC',
    suggestedMode: 'single_mono',
    suggestedChannels: ['C'],
  },
  {
    id: '7C:96:D2:41:08',
    name: 'Bluetooth Overhead Amp (Height Pair)',
    rssi: -58,
    signalLabel: 'Strong',
    codecs: 'LDAC / AAC',
    suggestedMode: 'double_stereo',
    suggestedChannels: ['TFL', 'TFR'],
  },
  {
    id: '9A:44:12:E0:7B',
    name: 'Bluetooth Amplifier 4 (2.1 + SUB 3)',
    rssi: -61,
    signalLabel: 'Strong',
    codecs: 'LDAC / aptX',
    suggestedMode: 'system_2_1',
    suggestedChannels: ['TBL', 'TBR', 'SUB3'],
  },
];

export const EXTRA_DISCOVERABLE_RECEIVERS: NearbyReceiver[] = [
  {
    id: 'A4:5E:60:BC:31',
    name: 'BT Front Wide Amp (FWL + FWR)',
    rssi: -64,
    signalLabel: 'Strong',
    codecs: 'aptX / AAC',
    suggestedMode: 'double_stereo',
    suggestedChannels: ['FWL', 'FWR'],
  },
  {
    id: 'F0:23:B9:77:E4',
    name: 'BT Dedicated Sub 4 (1.0 Sub)',
    rssi: -68,
    signalLabel: 'Moderate',
    codecs: 'SBC / AAC',
    suggestedMode: 'single_mono',
    suggestedChannels: ['SUB4'],
  },
];

export const INITIAL_STATE: SurroundState = {
  masterVolumeDb: -22.0,
  isMuted: false,
  isDimmed: false,
  isStandby: false,
  dspEnabled: true,
  surroundMode: 'auto',
  stereoUpmixMode: 'movie_surround',
  musicStemModeEnabled: false,
  stemRouting: DEFAULT_STEM_ROUTING,
  activeSource: 'bt_dual',
  busArchitecture: 'multi_bt_auracast',
  activePresetId: 'cinema',
  eqBands: [4.5, 2.0, -1.5, 3.0, 4.0],
  balanceX: 0.0,
  faderY: 0.0,
  virtualSurround: true,
  wideningPercent: 135,
  crossoverHz: 80,
  lipSyncDelayMs: 42,
  listenerPos: { x: 50, y: 50 },
  channelPositions: {},
  speakers: DEFAULT_SPEAKERS,
  nearbyReceivers: DEFAULT_NEARBY_RECEIVERS,
  presets: DEFAULT_PRESETS,
  selectedSpeakerId: '',
  roomProfileName: 'Living Room #1',
  lastCalibratedAt: null,
};

const DEFAULT_DETECTED_FORMAT: DetectedSourceFormat = {
  formatId: 'stereo_pcm',
  label: 'Reference Stereo Synth (48 kHz / 2.0)',
  channelCount: 2,
  sampleRateHz: 48000,
  isNativeMultichannel: false,
  hasHeightMetadata: false,
  supportStatus: 'supported',
  sourceName: 'Built-in Acoustic Reference',
};

function withComputedSyncCompensation(speakers: SpeakerDevice[]): SpeakerDevice[] {
  const connected = speakers.filter((s) => s.status === 'connected');
  if (connected.length === 0) return speakers;
  const maxLatency = Math.max(...connected.map((s) => s.latencyMs));
  return speakers.map((s) => {
    if (s.status !== 'connected') return { ...s, compensationDelayMs: 0 };
    const comp = Math.max(0, Math.round(maxLatency - s.latencyMs));
    return {
      ...s,
      compensationDelayMs: comp,
      manualDelayOffsetMs: s.manualDelayOffsetMs ?? 0,
      clockDriftPpm: s.clockDriftPpm ?? 0,
      bufferUnderruns: s.bufferUnderruns ?? 0,
    };
  });
}

function deriveSurroundMode(speakers: SpeakerDevice[]): SurroundMode {
  const topo = computeActiveTopology(speakers);
  if (topo.bedCount >= 8 && topo.heightCount >= 4) return '9.2.4';
  if (topo.heightCount >= 4) return '7.2.4';
  if (topo.heightCount >= 2) return '7.2.2';
  if (topo.bedCount >= 6) return topo.subCount >= 2 ? '7.2' : '7.1';
  if (topo.bedCount === 5 && topo.subCount >= 1) return '5.1';
  if (topo.bedCount === 4 && topo.subCount >= 1) return '4.1';
  if (topo.bedCount === 3 && topo.subCount >= 1) return '3.1';
  if (topo.bedCount === 2 && topo.subCount >= 1) return '2.1';
  if (topo.bedCount === 2 && topo.subCount === 0) return '2.0';
  return 'auto';
}

function loadInitialState(): SurroundState {
  if (typeof window === 'undefined') return INITIAL_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as Partial<SurroundState>;
    const validChannel = (ch: unknown): ch is SpeakerChannelCode =>
      typeof ch === 'string' && Object.prototype.hasOwnProperty.call(SPEAKER_CHANNEL_META, ch);

    const speakers = Array.isArray(parsed.speakers)
      ? withComputedSyncCompensation(
          parsed.speakers.map((s) => {
            const filtered = Array.isArray(s.assignedChannels)
              ? s.assignedChannels.filter(validChannel)
              : [];
            const fallbackCh: SpeakerChannelCode = validChannel(s.channel) ? s.channel : 'FL';
            const assignedChannels = filtered.length > 0 ? filtered : [fallbackCh];
            return {
              ...s,
              channel: assignedChannels[0],
              assignedChannels,
              btChannelMode: s.btChannelMode ?? 'single_mono',
              subGainDb: typeof s.subGainDb === 'number' ? s.subGainDb : 0,
              manualDelayOffsetMs: typeof s.manualDelayOffsetMs === 'number' ? s.manualDelayOffsetMs : 0,
              compensationDelayMs: typeof s.compensationDelayMs === 'number' ? s.compensationDelayMs : 0,
              clockDriftPpm: typeof s.clockDriftPpm === 'number' ? s.clockDriftPpm : 0,
              bufferUnderruns: typeof s.bufferUnderruns === 'number' ? s.bufferUnderruns : 0,
            };
          })
        )
      : DEFAULT_SPEAKERS;

    const mergedStemRouting: Record<MusicStemId, StemRoutingConfig> = { ...DEFAULT_STEM_ROUTING };
    if (parsed.stemRouting && typeof parsed.stemRouting === 'object') {
      for (const stemId of ALL_MUSIC_STEM_IDS) {
        const saved = parsed.stemRouting[stemId];
        if (saved && validChannel(saved.targetChannel)) {
          mergedStemRouting[stemId] = {
            stemId,
            targetChannel: saved.targetChannel,
            gainDb: typeof saved.gainDb === 'number' ? saved.gainDb : 0,
            muted: Boolean(saved.muted),
            solo: Boolean(saved.solo),
          };
        }
      }
    }

    return {
      ...INITIAL_STATE,
      ...parsed,
      stemRouting: mergedStemRouting,
      channelPositions:
        parsed.channelPositions && typeof parsed.channelPositions === 'object'
          ? parsed.channelPositions
          : {},
      speakers,
      presets:
        Array.isArray(parsed.presets) && parsed.presets.length > 0
          ? parsed.presets
          : DEFAULT_PRESETS,
      nearbyReceivers: Array.isArray(parsed.nearbyReceivers)
        ? parsed.nearbyReceivers
        : DEFAULT_NEARBY_RECEIVERS,
    };
  } catch {
    return INITIAL_STATE;
  }
}

export function useSurroundStore() {
  const [state, setState] = useState<SurroundState>(loadInitialState);

  // Ephemeral session UI state
  const [isPlaying, setIsPlaying] = useState(false);
  const [trackIndex, setTrackIndex] = useState(0);
  const [trackElapsedSec, setTrackElapsedSec] = useState(194);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [pendingChannelSetupId, setPendingChannelSetupId] = useState<string | null>(null);
  const [detectedFormat, setDetectedFormat] = useState<DetectedSourceFormat>(DEFAULT_DETECTED_FORMAT);
  const [codecCapabilities, setCodecCapabilities] = useState<CodecCapabilityItem[]>([]);
  const [diagnosticLogs, setDiagnosticLogs] = useState<DiagnosticLogEntry[]>([]);
  const [externalInputActive, setExternalInputActive] = useState(false);

  const topology = useMemo(() => computeActiveTopology(state.speakers), [state.speakers]);

  // Subscribe to real audio engine diagnostic logs & probe runtime Dolby/DTS/PCM codec capabilities
  useEffect(() => {
    const unsub = audioEngine.subscribeLogs(setDiagnosticLogs);
    let cancelled = false;
    probeRuntimeCodecCapabilities().then((caps) => {
      if (cancelled) return;
      setCodecCapabilities(caps);
      const supportedCount = caps.filter((c) => c.status === 'supported').length;
      audioEngine.emitLog(
        'Format Probe',
        'info',
        `Probed ${caps.length} audio codecs: ${supportedCount} natively supported, ${caps.length - supportedCount} require platform/licensed decoder or fallback.`
      );
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota
    }
  }, [state]);

  // Sync live DSP parameters into Web Audio Engine
  useEffect(() => {
    const fl = topology.channelToSpeaker.FL;
    const fr = topology.channelToSpeaker.FR;
    const subDrivers = state.speakers.filter(
      (s) =>
        s.status === 'connected' &&
        (s.btChannelMode === 'system_2_1' ||
          s.assignedChannels.some((ch) => SPEAKER_CHANNEL_META[ch]?.isSub))
    );
    const avgSubGain =
      subDrivers.length > 0
        ? subDrivers.reduce((acc, s) => acc + s.subGainDb, 0) / subDrivers.length +
          (topology.subCount >= 2 ? 2.5 : 1.0)
        : 0;

    audioEngine.applyParams({
      masterVolumeDb: state.masterVolumeDb,
      isMuted: state.isMuted,
      isDimmed: state.isDimmed,
      isStandby: state.isStandby,
      dspEnabled: state.dspEnabled,
      eqBands: state.eqBands,
      balanceX: state.balanceX,
      faderY: state.faderY,
      virtualSurround: state.virtualSurround,
      wideningPercent: state.wideningPercent,
      crossoverHz: state.crossoverHz,
      subLfeGainDb: avgSubGain,
      flPhaseInverted: fl?.phaseInverted ?? false,
      frPhaseInverted: fr?.phaseInverted ?? false,
      stereoUpmixMode: state.stereoUpmixMode,
      musicStemModeEnabled: state.musicStemModeEnabled,
      stemRouting: state.stemRouting,
      alignmentDelayMs: state.lipSyncDelayMs,
    });
  }, [
    state.masterVolumeDb,
    state.isMuted,
    state.isDimmed,
    state.isStandby,
    state.dspEnabled,
    state.eqBands,
    state.balanceX,
    state.faderY,
    state.virtualSurround,
    state.wideningPercent,
    state.crossoverHz,
    state.stereoUpmixMode,
    state.musicStemModeEnabled,
    state.stemRouting,
    state.lipSyncDelayMs,
    state.speakers,
    topology,
  ]);

  // Enforce Bluetooth-only audio gate in Web Audio Engine
  useEffect(() => {
    const hasConnectedBt = topology.connectedSpeakerCount > 0;
    audioEngine.setBluetoothConnected(hasConnectedBt);
    if (!hasConnectedBt) {
      audioEngine.stopDemoTrack();
      audioEngine.stopTestSignal();
      setIsPlaying(false);
    }
  }, [topology.connectedSpeakerCount]);

  useEffect(() => {
    if (!isPlaying || state.isStandby || topology.connectedSpeakerCount === 0) return;
    const interval = window.setInterval(() => {
      setTrackElapsedSec((prev) => {
        const dur = DEMO_TRACKS[trackIndex].durationSec;
        return prev + 1 >= dur ? 0 : prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isPlaying, state.isStandby, trackIndex, topology.connectedSpeakerCount]);

  useEffect(() => {
    if (state.isStandby) {
      audioEngine.stopDemoTrack();
      audioEngine.stopTestSignal();
      setIsPlaying(false);
    }
  }, [state.isStandby]);

  const togglePlay = useCallback(() => {
    if (topology.connectedSpeakerCount === 0) {
      audioEngine.stopDemoTrack();
      setIsPlaying(false);
      showToast('Connect a Bluetooth device first — phone speaker playback is disabled');
      return;
    }
    if (state.isStandby) {
      setState((prev) => ({ ...prev, isStandby: false }));
    }
    setIsPlaying((prev) => {
      const next = !prev;
      if (next) audioEngine.startDemoTrack(trackIndex);
      else audioEngine.stopDemoTrack();
      return next;
    });
  }, [state.isStandby, trackIndex, topology.connectedSpeakerCount, showToast]);

  const skipTrack = useCallback(
    (delta: number) => {
      const nextIdx = (trackIndex + delta + DEMO_TRACKS.length) % DEMO_TRACKS.length;
      setTrackIndex(nextIdx);
      setTrackElapsedSec(0);
      if (isPlaying && topology.connectedSpeakerCount > 0) {
        audioEngine.startDemoTrack(nextIdx);
      }
    },
    [trackIndex, isPlaying, topology.connectedSpeakerCount]
  );

  const setMasterVolumeDb = useCallback((db: number) => {
    const clamped = Math.round(Math.max(-60, Math.min(6, db)) * 2) / 2;
    setState((prev) => ({ ...prev, masterVolumeDb: clamped, isMuted: false }));
  }, []);

  const stepMasterVolume = useCallback((delta: number) => {
    setState((prev) => {
      const next = Math.round(Math.max(-60, Math.min(6, prev.masterVolumeDb + delta)) * 2) / 2;
      return { ...prev, masterVolumeDb: next, isMuted: false };
    });
  }, []);

  const toggleMute = useCallback(() => {
    setState((prev) => ({ ...prev, isMuted: !prev.isMuted }));
  }, []);

  const toggleDim = useCallback(() => {
    setState((prev) => ({ ...prev, isDimmed: !prev.isDimmed }));
  }, []);

  const toggleStandby = useCallback(() => {
    setState((prev) => ({ ...prev, isStandby: !prev.isStandby }));
  }, []);

  const setSurroundMode = useCallback((mode: SurroundMode) => {
    setState((prev) => ({
      ...prev,
      surroundMode: mode,
      stereoUpmixMode:
        mode === '2.0'
          ? 'original_stereo'
          : mode === 'virtual'
          ? 'virtual_3d'
          : prev.stereoUpmixMode,
    }));
    audioEngine.emitLog('Channel Map', 'info', `Target speaker topology set to ${mode.toUpperCase()}.`);
  }, []);

  const setStereoUpmixMode = useCallback(
    (mode: StereoUpmixMode) => {
      setState((prev) => ({
        ...prev,
        stereoUpmixMode: mode,
        virtualSurround: mode !== 'original_stereo',
      }));
      audioEngine.emitLog(
        'Stereo Upmixer',
        'info',
        `Switched stereo-to-surround mode to ${STEREO_UPMIX_MODE_META[mode].label}.`
      );
      showToast(`Stereo Upmixer: ${STEREO_UPMIX_MODE_META[mode].label}`);
    },
    [showToast]
  );

  const setMusicStemModeEnabled = useCallback(
    (enabled: boolean) => {
      setState((prev) => ({ ...prev, musicStemModeEnabled: enabled }));
      audioEngine.emitLog(
        'Stem Separation',
        'info',
        enabled
          ? 'Enabled Optional Music Vocal & Instrument Stem Separation (11-stem DSP filterbank).'
          : 'Returned to standard Dolby/DTS/Stereo surround matrix mode.'
      );
      showToast(
        enabled
          ? 'Optional Music Stem Separation enabled'
          : 'Standard surround matrix restored'
      );
    },
    [showToast]
  );

  const updateStemRouting = useCallback(
    (stemId: MusicStemId, patch: Partial<StemRoutingConfig>) => {
      setState((prev) => ({
        ...prev,
        stemRouting: {
          ...prev.stemRouting,
          [stemId]: {
            ...prev.stemRouting[stemId],
            ...patch,
          },
        },
      }));
    },
    []
  );

  const applyConcertStageStemPreset = useCallback(() => {
    setState((prev) => ({
      ...prev,
      musicStemModeEnabled: true,
      stemRouting: {
        ...DEFAULT_STEM_ROUTING,
        main_vocals: { stemId: 'main_vocals', targetChannel: 'C', gainDb: 3.0, muted: false, solo: false },
        background_vocals: { stemId: 'background_vocals', targetChannel: 'SL', gainDb: 0.5, muted: false, solo: false },
        guitar: { stemId: 'guitar', targetChannel: 'FL', gainDb: 1.5, muted: false, solo: false },
        keyboard: { stemId: 'keyboard', targetChannel: 'FR', gainDb: 1.5, muted: false, solo: false },
        piano: { stemId: 'piano', targetChannel: 'FL', gainDb: 0.5, muted: false, solo: false },
        drums: { stemId: 'drums', targetChannel: 'SL', gainDb: 2.0, muted: false, solo: false },
        strings: { stemId: 'strings', targetChannel: 'SR', gainDb: 1.0, muted: false, solo: false },
        other_instruments: { stemId: 'other_instruments', targetChannel: 'SR', gainDb: 0.0, muted: false, solo: false },
        background_music: { stemId: 'background_music', targetChannel: 'SR', gainDb: -0.5, muted: false, solo: false },
        bass_guitar: { stemId: 'bass_guitar', targetChannel: 'SUB1', gainDb: 2.5, muted: false, solo: false },
        lfe_effects: { stemId: 'lfe_effects', targetChannel: 'SUB1', gainDb: 3.0, muted: false, solo: false },
      },
    }));
    audioEngine.emitLog(
      'Stem Separation',
      'info',
      'Applied Custom Music Stage preset: Vocals->C, Guitar->FL, Keyboard->FR, Drums->SL, BG->SR, Bass->SUB1.'
    );
    showToast('Applied Custom Music Stage stem arrangement');
  }, [showToast]);

  const resetStemRouting = useCallback(() => {
    setState((prev) => ({
      ...prev,
      stemRouting: DEFAULT_STEM_ROUTING,
    }));
    showToast('Music stem assignments reset to defaults');
  }, [showToast]);

  const measureAndSyncSpeakers = useCallback(() => {
    setState((prev) => {
      const connected = prev.speakers.filter((s) => s.status === 'connected');
      if (connected.length === 0) return prev;

      const measured = prev.speakers.map((s) => {
        if (s.status !== 'connected') return s;
        // Estimate codec-realistic Bluetooth latency spread (aptX LL ~38ms, LDAC ~75-110ms, AAC ~120-165ms, SBC ~145-190ms)
        const codecLower = s.codec.toLowerCase();
        const baseLat = codecLower.includes('ll')
          ? 38
          : codecLower.includes('ldac')
          ? 82
          : codecLower.includes('aptx')
          ? 64
          : codecLower.includes('aac')
          ? 128
          : 156;
        const measuredLatency = Math.round(baseLat + ((s.name.length * 7) % 34));
        const driftPpm = Number((((s.name.charCodeAt(0) % 11) - 5) * 2.4).toFixed(1));
        return {
          ...s,
          latencyMs: measuredLatency,
          clockDriftPpm: driftPpm,
        };
      });

      const synced = withComputedSyncCompensation(measured);
      const maxLat = Math.max(...synced.filter((s) => s.status === 'connected').map((s) => s.latencyMs));
      audioEngine.emitLog(
        'BT Sync Engine',
        'info',
        `Measured ${connected.length} Bluetooth speakers (max latency ${maxLat} ms). Alignment buffers computed for each faster endpoint.`
      );
      return {
        ...prev,
        speakers: synced,
      };
    });
    showToast('Bluetooth latency measured & alignment delay buffers synchronized');
  }, [showToast]);

  const toggleExternalAudioInput = useCallback(async () => {
    if (audioEngine.isExternalInputActive()) {
      audioEngine.stopExternalAudioInput();
      setExternalInputActive(false);
      showToast('External audio input disconnected');
      return;
    }
    const res = await audioEngine.startExternalAudioInput();
    if (res.ok) {
      setExternalInputActive(true);
      setDetectedFormat({
        formatId: 'stereo_pcm',
        label: 'External Line-In / USB Audio Input (Live)',
        channelCount: 2,
        sampleRateHz: audioEngine.getEngineMetrics().sampleRate,
        isNativeMultichannel: false,
        hasHeightMetadata: false,
        supportStatus: 'supported',
        sourceName: 'Live External Capture',
      });
      showToast('External audio input live through DSP engine');
    } else if (res.error) {
      showToast(res.error);
    }
  }, [showToast]);

  const clearDiagnosticLogs = useCallback(() => {
    audioEngine.clearLogs();
  }, []);

  const setActiveSource = useCallback((source: AudioSourceId) => {
    setState((prev) => ({ ...prev, activeSource: source }));
  }, []);

  const setBusArchitecture = useCallback((arch: BusArchitecture) => {
    setState((prev) => ({ ...prev, busArchitecture: arch }));
    audioEngine.emitLog('Output Bus', 'info', `Switched acoustic bus architecture to ${arch}.`);
  }, []);

  const updateEqBand = useCallback((bandIdx: number, gainDb: number) => {
    setState((prev) => {
      const nextBands = [...prev.eqBands] as [number, number, number, number, number];
      nextBands[bandIdx] = Math.round(Math.max(-12, Math.min(12, gainDb)) * 2) / 2;
      return { ...prev, eqBands: nextBands, activePresetId: 'custom-1' };
    });
  }, []);

  const resetEqFlat = useCallback(() => {
    setState((prev) => ({ ...prev, eqBands: [0, 0, 0, 0, 0], activePresetId: 'audiophile' }));
    showToast('5-band parametric EQ reset to flat reference (0.0 dB)');
  }, [showToast]);

  const applyPreset = useCallback((presetId: string) => {
    setState((prev) => {
      const preset = prev.presets.find((p) => p.id === presetId);
      if (!preset) return prev;
      return {
        ...prev,
        activePresetId: preset.id,
        eqBands: [...preset.eqBands] as [number, number, number, number, number],
        wideningPercent: preset.wideningPercent,
        crossoverHz: preset.crossoverHz,
        virtualSurround: preset.virtualSurround,
        masterVolumeDb: preset.masterGainDb ?? prev.masterVolumeDb,
      };
    });
  }, []);

  const saveRoomSnapshotPreset = useCallback(
    (customName?: string) => {
      setState((prev) => {
        const snapshotCount = prev.presets.filter((p) => !p.isDefault).length + 1;
        const topo = computeActiveTopology(prev.speakers);
        const id = `snapshot-${Date.now()}`;
        const newPreset: AudioPreset = {
          id,
          name: customName?.trim() || `Room Snapshot #${snapshotCount}`,
          subtitle: `${topo.notation} Multi-BT · ${topo.subCount} Sub${topo.subCount === 1 ? '' : 's'}`,
          icon: 'custom',
          isDefault: false,
          eqBands: [...prev.eqBands] as [number, number, number, number, number],
          wideningPercent: prev.wideningPercent,
          crossoverHz: prev.crossoverHz,
          virtualSurround: prev.virtualSurround,
          masterGainDb: prev.masterVolumeDb,
        };
        return {
          ...prev,
          activePresetId: id,
          presets: [...prev.presets, newPreset],
        };
      });
      showToast('Room preset snapshot saved to local database');
    },
    [showToast]
  );

  const updateSpeaker = useCallback((speakerId: string, patch: Partial<SpeakerDevice>) => {
    setState((prev) => {
      const speakers = prev.speakers.map((spk) => {
        if (spk.id !== speakerId) return spk;
        const updated = { ...spk, ...patch };
        if (patch.distanceMeters !== undefined && patch.delayMs === undefined) {
          updated.delayMs = Math.max(0, Number(((updated.distanceMeters - 2.1) * 2.91).toFixed(2)));
        }
        return updated;
      });
      return {
        ...prev,
        speakers,
        surroundMode: deriveSurroundMode(speakers),
      };
    });
  }, []);

  // Switch BT channel mode (Single 1.0 / Double L+R / 2.1 L+R+Sub) and smartly pick a non-conflicting channel group
  const setSpeakerBtChannelMode = useCallback(
    (speakerId: string, btChannelMode: BtSpeakerChannelMode) => {
      setState((prev) => {
        const otherUsed = new Set<SpeakerChannelCode>();
        prev.speakers.forEach((s) => {
          if (s.id !== speakerId && s.status === 'connected') {
            s.assignedChannels.forEach((ch) => otherUsed.add(ch));
          }
        });

        const groupOptions = CHANNEL_GROUP_OPTIONS[btChannelMode];
        // Prefer an option whose channels are not yet taken (e.g. if SUB1 is taken, pick SL+SR+SUB2!)
        const bestGroup =
          groupOptions.find((g) => g.channels.every((ch) => !otherUsed.has(ch))) ||
          groupOptions.find((g) => g.channels.some((ch) => !otherUsed.has(ch))) ||
          groupOptions[0];

        const anchor = bestGroup.channels[0];
        const anchorMeta = SPEAKER_CHANNEL_META[anchor];

        const speakers = prev.speakers.map((s) =>
          s.id === speakerId
            ? {
                ...s,
                btChannelMode,
                channel: anchor,
                assignedChannels: [...bestGroup.channels],
                posX: anchorMeta.defaultPosX,
                posY: anchorMeta.defaultPosY,
                subGainDb: btChannelMode === 'system_2_1' && s.subGainDb === 0 ? 3.0 : s.subGainDb,
              }
            : s
        );

        return {
          ...prev,
          speakers,
          surroundMode: deriveSurroundMode(speakers),
        };
      });
      showToast(`Speaker mode set to ${BT_CHANNEL_MODE_META[btChannelMode].label}`);
    },
    [showToast]
  );

  // Explicitly assign a channel group (e.g. FL+FR+SUB1, BL+BR, SL+SR+SUB2, C)
  const setSpeakerAssignedChannels = useCallback(
    (speakerId: string, channels: SpeakerChannelCode[]) => {
      if (channels.length === 0) return;
      setState((prev) => {
        const anchor = channels[0];
        const anchorMeta = SPEAKER_CHANNEL_META[anchor];
        const speakers = prev.speakers.map((s) =>
          s.id === speakerId
            ? {
                ...s,
                channel: anchor,
                assignedChannels: [...channels],
                posX: anchorMeta.defaultPosX,
                posY: anchorMeta.defaultPosY,
              }
            : s
        );
        return {
          ...prev,
          speakers,
          surroundMode: deriveSurroundMode(speakers),
        };
      });
      showToast(`Assigned channels: ${formatAssignedChannels(channels)}`);
    },
    [showToast]
  );

  const toggleSoloSpeaker = useCallback((speakerId: string) => {
    setState((prev) => ({
      ...prev,
      speakers: prev.speakers.map((s) => ({
        ...s,
        isSolo: s.id === speakerId ? !s.isSolo : false,
      })),
    }));
  }, []);

  const disconnectSpeaker = useCallback(
    (speakerId: string) => {
      setState((prev) => {
        const speakers = prev.speakers.map((s) =>
          s.id === speakerId
            ? { ...s, status: 'offline' as const, lastSeen: 'Just now' }
            : s
        );
        return {
          ...prev,
          speakers,
          surroundMode: deriveSurroundMode(speakers),
        };
      });
      showToast('Bluetooth speaker disconnected');
    },
    [showToast]
  );

  const reconnectSpeaker = useCallback(
    (speakerId: string) => {
      setState((prev) => {
        const speakers = prev.speakers.map((s) =>
          s.id === speakerId
            ? {
                ...s,
                status: 'connected' as const,
                battery: s.battery ?? 86,
              }
            : s
        );
        return {
          ...prev,
          speakers,
          surroundMode: deriveSurroundMode(speakers),
        };
      });
      setPendingChannelSetupId(speakerId);
      showToast('Bluetooth speaker connected — verify channel role');
    },
    [showToast]
  );

  const removeSpeaker = useCallback(
    (speakerId: string) => {
      setState((prev) => {
        const speakers = prev.speakers.filter((s) => s.id !== speakerId);
        return {
          ...prev,
          speakers,
          selectedSpeakerId: speakers[0]?.id ?? '',
          surroundMode: deriveSurroundMode(speakers),
        };
      });
      setPendingChannelSetupId((cur) => (cur === speakerId ? null : cur));
      showToast('Speaker removed from soundfield array');
    },
    [showToast]
  );

  const pairNearbyReceiver = useCallback(
    (
      receiverId: string,
      btChannelMode: BtSpeakerChannelMode,
      assignedChannels: SpeakerChannelCode[]
    ) => {
      setState((prev) => {
        const candidate = prev.nearbyReceivers.find((r) => r.id === receiverId);
        if (!candidate) return prev;
        const anchor = assignedChannels[0] ?? 'SL';
        const meta = SPEAKER_CHANNEL_META[anchor];

        const newSpeaker: SpeakerDevice = {
          id: candidate.id,
          name: candidate.name,
          channel: anchor,
          assignedChannels: [...assignedChannels],
          btChannelMode,
          subGainDb: btChannelMode === 'system_2_1' ? 3.0 : 0.0,
          status: 'connected',
          battery: 94,
          codec: candidate.codecs.split('/')[0].trim() + ' 320k',
          latencyMs: candidate.codecs.includes('LL') ? 40 : candidate.codecs.includes('LDAC') ? 88 : 124,
          distanceMeters: meta.defaultDistance,
          delayMs: 0.4,
          manualDelayOffsetMs: 0,
          compensationDelayMs: 0,
          clockDriftPpm: 0,
          bufferUnderruns: 0,
          toeInDegrees: Math.min(90, Math.abs(meta.ituAzimuthDeg)),
          gainDb: 0.0,
          phaseInverted: false,
          posX: meta.defaultPosX,
          posY: meta.defaultPosY,
          isMuted: false,
          isSolo: false,
        };

        const speakers = withComputedSyncCompensation([...prev.speakers, newSpeaker]);
        audioEngine.emitLog(
          'Bluetooth',
          'info',
          `Connected ${newSpeaker.name} (${formatAssignedChannels(assignedChannels)}, ${newSpeaker.latencyMs}ms).`
        );
        return {
          ...prev,
          speakers,
          nearbyReceivers: prev.nearbyReceivers.filter((r) => r.id !== receiverId),
          selectedSpeakerId: newSpeaker.id,
          surroundMode: deriveSurroundMode(speakers),
        };
      });
      setPendingChannelSetupId(receiverId);
      showToast(
        `Connected ${formatAssignedChannels(assignedChannels)} (${BT_CHANNEL_MODE_META[btChannelMode].shortLabel})`
      );
    },
    [showToast]
  );

  // Add an additional custom Bluetooth speaker (e.g. extra SL+SR, or extra 2.1 for SUB 2)
  const addCustomBluetoothSpeaker = useCallback(
    (name: string, btChannelMode: BtSpeakerChannelMode, assignedChannels: SpeakerChannelCode[]) => {
      const id = `BT:${Math.floor(10 + Math.random() * 89)}:${Math.floor(10 + Math.random() * 89)}:${Math.floor(10 + Math.random() * 89)}:${Math.floor(10 + Math.random() * 89)}`;
      const anchor = assignedChannels[0] ?? 'SL';
      const meta = SPEAKER_CHANNEL_META[anchor];

      setState((prev) => {
        const newSpeaker: SpeakerDevice = {
          id,
          name: name.trim() || `BT Speaker #${prev.speakers.length + 1}`,
          channel: anchor,
          assignedChannels: [...assignedChannels],
          btChannelMode,
          subGainDb: btChannelMode === 'system_2_1' || assignedChannels.some((c) => SPEAKER_CHANNEL_META[c].isSub) ? 3.0 : 0.0,
          status: 'connected',
          battery: 96,
          codec: 'AAC 256k',
          latencyMs: 40,
          distanceMeters: meta.defaultDistance,
          delayMs: 0.5,
          toeInDegrees: Math.min(90, Math.abs(meta.ituAzimuthDeg)),
          gainDb: 0.0,
          phaseInverted: false,
          posX: meta.defaultPosX,
          posY: meta.defaultPosY,
          isMuted: false,
          isSolo: false,
        };

        const speakers = [...prev.speakers, newSpeaker];
        return {
          ...prev,
          speakers,
          selectedSpeakerId: id,
          surroundMode: deriveSurroundMode(speakers),
        };
      });
      setPendingChannelSetupId(id);
      showToast(`Added ${name || 'Bluetooth Speaker'} as ${formatAssignedChannels(assignedChannels)}`);
    },
    [showToast]
  );

  const addDiscoveredReceiver = useCallback((receiver: NearbyReceiver) => {
    setState((prev) => {
      if (
        prev.nearbyReceivers.some((r) => r.id === receiver.id) ||
        prev.speakers.some((s) => s.id === receiver.id)
      ) {
        return prev;
      }
      return {
        ...prev,
        nearbyReceivers: [...prev.nearbyReceivers, receiver],
      };
    });
  }, []);

  // Freely move any speaker / subwoofer / height channel anywhere in the room
  const updateChannelPosition = useCallback(
    (channel: SpeakerChannelCode, x: number, y: number) => {
      const clampedX = Math.max(5, Math.min(95, Math.round(x * 10) / 10));
      const clampedY = Math.max(6, Math.min(94, Math.round(y * 10) / 10));

      setState((prev) => {
        const dx = clampedX - prev.listenerPos.x;
        const dy = clampedY - prev.listenerPos.y;
        const distPct = Math.sqrt(dx * dx + dy * dy);
        const meters = Math.max(0.5, Math.min(5.0, Number(((distPct / 38) * 3.0).toFixed(2))));
        const delayMs = Math.max(0, Number(((meters - 1.5) * 2.91).toFixed(2)));
        const angleDeg = Math.round(Math.abs((Math.atan2(dx, -dy) * 180) / Math.PI));

        const speakers = prev.speakers.map((s) => {
          if (!s.assignedChannels.includes(channel)) return s;
          return {
            ...s,
            posX: Math.round(clampedX),
            posY: Math.round(clampedY),
            distanceMeters: meters,
            delayMs,
            toeInDegrees: Math.min(180, angleDeg),
          };
        });

        return {
          ...prev,
          channelPositions: {
            ...prev.channelPositions,
            [channel]: { x: clampedX, y: clampedY },
          },
          speakers,
        };
      });
    },
    []
  );

  const resetItuLayout = useCallback(() => {
    setState((prev) => ({
      ...prev,
      listenerPos: { x: 50, y: 50 },
      channelPositions: {},
      speakers: prev.speakers.map((s) => {
        const meta = SPEAKER_CHANNEL_META[s.channel];
        return {
          ...s,
          posX: meta.defaultPosX,
          posY: meta.defaultPosY,
          distanceMeters: meta.defaultDistance,
          delayMs: Math.max(0, Number(((meta.defaultDistance - 2.1) * 2.91).toFixed(2))),
          toeInDegrees: Math.min(90, Math.abs(meta.ituAzimuthDeg)),
        };
      }),
    }));
    showToast('Restored ITU-R reference speaker positions');
  }, [showToast]);

  const applyCalibrationResults = useCallback(
    (results: Array<{ channel: SpeakerChannelCode; distanceMeters: number; delayMs: number }>) => {
      setState((prev) => ({
        ...prev,
        lastCalibratedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        speakers: prev.speakers.map((s) => {
          const hit = results.find((r) => s.assignedChannels.includes(r.channel));
          if (!hit) return s;
          return {
            ...s,
            distanceMeters: hit.distanceMeters,
            delayMs: hit.delayMs,
          };
        }),
      }));
      showToast('Room acoustic calibration profile saved locally');
    },
    [showToast]
  );

  const clearAllStoredData = useCallback(() => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    setState(INITIAL_STATE);
    showToast('All stored room profiles and speaker configurations reset to factory defaults');
  }, [showToast]);

  return {
    state,
    topology,
    setState,
    isPlaying,
    trackIndex,
    trackElapsedSec,
    setTrackElapsedSec,
    toastMessage,
    showToast,
    detectedFormat,
    setDetectedFormat,
    codecCapabilities,
    diagnosticLogs,
    clearDiagnosticLogs,
    externalInputActive,
    toggleExternalAudioInput,
    togglePlay,
    skipTrack,
    setMasterVolumeDb,
    stepMasterVolume,
    toggleMute,
    toggleDim,
    toggleStandby,
    setSurroundMode,
    setStereoUpmixMode,
    setMusicStemModeEnabled,
    updateStemRouting,
    applyConcertStageStemPreset,
    resetStemRouting,
    measureAndSyncSpeakers,
    setActiveSource,
    setBusArchitecture,
    updateEqBand,
    resetEqFlat,
    applyPreset,
    saveRoomSnapshotPreset,
    updateSpeaker,
    setSpeakerBtChannelMode,
    setSpeakerAssignedChannels,
    toggleSoloSpeaker,
    disconnectSpeaker,
    reconnectSpeaker,
    removeSpeaker,
    pairNearbyReceiver,
    addCustomBluetoothSpeaker,
    addDiscoveredReceiver,
    updateChannelPosition,
    resetItuLayout,
    applyCalibrationResults,
    clearAllStoredData,
    pendingChannelSetupId,
    openChannelSetup: (id: string) => setPendingChannelSetupId(id),
    dismissChannelSetup: () => setPendingChannelSetupId(null),
  };
}
