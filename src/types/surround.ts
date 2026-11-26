export type TabRoute = 'dashboard' | 'room' | 'devices' | 'test' | 'settings';

export type SpeakerChannelCode =
  | 'FL'
  | 'FR'
  | 'C'
  | 'FWL'
  | 'FWR'
  | 'SL'
  | 'SR'
  | 'BL'
  | 'BR'
  | 'TFL'
  | 'TFR'
  | 'TBL'
  | 'TBR'
  | 'OHL'
  | 'OHR'
  | 'SUB1'
  | 'SUB2'
  | 'SUB3'
  | 'SUB4';

export interface SpeakerChannelMeta {
  code: SpeakerChannelCode;
  label: string;
  shortLabel: string;
  isSurround: boolean;
  isSub: boolean;
  isHeight: boolean;
  defaultPan: number;
  ituAzimuthDeg: number;
  defaultPosX: number; // 0..100 percentage on radar
  defaultPosY: number; // 0..100 percentage on radar
  defaultDistance: number;
}

export const ALL_CHANNEL_CODES: SpeakerChannelCode[] = [
  'FL',
  'FR',
  'C',
  'SUB1',
  'SUB2',
  'SL',
  'SR',
  'BL',
  'BR',
  'TFL',
  'TFR',
  'TBL',
  'TBR',
  'OHL',
  'OHR',
  'FWL',
  'FWR',
  'SUB3',
  'SUB4',
];

/** Standard 8-step home theatre calibration order (FL -> C -> FR -> SL -> SR -> BL -> BR -> SUB1) */
export const STANDARD_8CH_TEST_SEQUENCE: SpeakerChannelCode[] = [
  'FL',
  'C',
  'FR',
  'SL',
  'SR',
  'BL',
  'BR',
  'SUB1',
];

export const SPEAKER_CHANNEL_META: Record<SpeakerChannelCode, SpeakerChannelMeta> = {
  FL: {
    code: 'FL',
    label: 'Front Left',
    shortLabel: 'FL',
    isSurround: false,
    isSub: false,
    isHeight: false,
    defaultPan: -0.95,
    ituAzimuthDeg: -30,
    defaultPosX: 28,
    defaultPosY: 18,
    defaultDistance: 2.4,
  },
  FR: {
    code: 'FR',
    label: 'Front Right',
    shortLabel: 'FR',
    isSurround: false,
    isSub: false,
    isHeight: false,
    defaultPan: 0.95,
    ituAzimuthDeg: 30,
    defaultPosX: 72,
    defaultPosY: 18,
    defaultDistance: 2.4,
  },
  C: {
    code: 'C',
    label: 'Center',
    shortLabel: 'C',
    isSurround: false,
    isSub: false,
    isHeight: false,
    defaultPan: 0,
    ituAzimuthDeg: 0,
    defaultPosX: 50,
    defaultPosY: 12,
    defaultDistance: 2.1,
  },
  FWL: {
    code: 'FWL',
    label: 'Front Wide Left',
    shortLabel: 'FWL',
    isSurround: false,
    isSub: false,
    isHeight: false,
    defaultPan: -0.92,
    ituAzimuthDeg: -60,
    defaultPosX: 14,
    defaultPosY: 36,
    defaultDistance: 2.3,
  },
  FWR: {
    code: 'FWR',
    label: 'Front Wide Right',
    shortLabel: 'FWR',
    isSurround: false,
    isSub: false,
    isHeight: false,
    defaultPan: 0.92,
    ituAzimuthDeg: 60,
    defaultPosX: 86,
    defaultPosY: 36,
    defaultDistance: 2.3,
  },
  SL: {
    code: 'SL',
    label: 'Surround Left',
    shortLabel: 'SL',
    isSurround: true,
    isSub: false,
    isHeight: false,
    defaultPan: -0.88,
    ituAzimuthDeg: -95,
    defaultPosX: 12,
    defaultPosY: 56,
    defaultDistance: 1.9,
  },
  SR: {
    code: 'SR',
    label: 'Surround Right',
    shortLabel: 'SR',
    isSurround: true,
    isSub: false,
    isHeight: false,
    defaultPan: 0.88,
    ituAzimuthDeg: 95,
    defaultPosX: 88,
    defaultPosY: 56,
    defaultDistance: 1.9,
  },
  BL: {
    code: 'BL',
    label: 'Back Left',
    shortLabel: 'BL',
    isSurround: true,
    isSub: false,
    isHeight: false,
    defaultPan: -0.72,
    ituAzimuthDeg: -135,
    defaultPosX: 28,
    defaultPosY: 86,
    defaultDistance: 2.2,
  },
  BR: {
    code: 'BR',
    label: 'Back Right',
    shortLabel: 'BR',
    isSurround: true,
    isSub: false,
    isHeight: false,
    defaultPan: 0.72,
    ituAzimuthDeg: 135,
    defaultPosX: 72,
    defaultPosY: 86,
    defaultDistance: 2.2,
  },
  TFL: {
    code: 'TFL',
    label: 'Top Front Left (Height)',
    shortLabel: 'TFL',
    isSurround: true,
    isSub: false,
    isHeight: true,
    defaultPan: -0.65,
    ituAzimuthDeg: -35,
    defaultPosX: 35,
    defaultPosY: 34,
    defaultDistance: 2.3,
  },
  TFR: {
    code: 'TFR',
    label: 'Top Front Right (Height)',
    shortLabel: 'TFR',
    isSurround: true,
    isSub: false,
    isHeight: true,
    defaultPan: 0.65,
    ituAzimuthDeg: 35,
    defaultPosX: 65,
    defaultPosY: 34,
    defaultDistance: 2.3,
  },
  TBL: {
    code: 'TBL',
    label: 'Top Back Left (Height)',
    shortLabel: 'TBL',
    isSurround: true,
    isSub: false,
    isHeight: true,
    defaultPan: -0.6,
    ituAzimuthDeg: -130,
    defaultPosX: 35,
    defaultPosY: 68,
    defaultDistance: 2.3,
  },
  TBR: {
    code: 'TBR',
    label: 'Rear Height Right (TBR)',
    shortLabel: 'TBR',
    isSurround: true,
    isSub: false,
    isHeight: true,
    defaultPan: 0.6,
    ituAzimuthDeg: 130,
    defaultPosX: 65,
    defaultPosY: 68,
    defaultDistance: 2.3,
  },
  OHL: {
    code: 'OHL',
    label: 'Overhead Left (Atmos Height)',
    shortLabel: 'OHL',
    isSurround: true,
    isSub: false,
    isHeight: true,
    defaultPan: -0.5,
    ituAzimuthDeg: -90,
    defaultPosX: 34,
    defaultPosY: 50,
    defaultDistance: 2.1,
  },
  OHR: {
    code: 'OHR',
    label: 'Overhead Right (Atmos Height)',
    shortLabel: 'OHR',
    isSurround: true,
    isSub: false,
    isHeight: true,
    defaultPan: 0.5,
    ituAzimuthDeg: 90,
    defaultPosX: 66,
    defaultPosY: 50,
    defaultDistance: 2.1,
  },
  SUB1: {
    code: 'SUB1',
    label: 'Subwoofer 1',
    shortLabel: 'SUB 1',
    isSurround: false,
    isSub: true,
    isHeight: false,
    defaultPan: -0.25,
    ituAzimuthDeg: -45,
    defaultPosX: 16,
    defaultPosY: 22,
    defaultDistance: 2.8,
  },
  SUB2: {
    code: 'SUB2',
    label: 'Subwoofer 2',
    shortLabel: 'SUB 2',
    isSurround: false,
    isSub: true,
    isHeight: false,
    defaultPan: 0.25,
    ituAzimuthDeg: 145,
    defaultPosX: 84,
    defaultPosY: 76,
    defaultDistance: 3.0,
  },
  SUB3: {
    code: 'SUB3',
    label: 'Subwoofer 3',
    shortLabel: 'SUB 3',
    isSurround: false,
    isSub: true,
    isHeight: false,
    defaultPan: 0.25,
    ituAzimuthDeg: 45,
    defaultPosX: 84,
    defaultPosY: 22,
    defaultDistance: 2.9,
  },
  SUB4: {
    code: 'SUB4',
    label: 'Subwoofer 4',
    shortLabel: 'SUB 4',
    isSurround: false,
    isSub: true,
    isHeight: false,
    defaultPan: -0.25,
    ituAzimuthDeg: -145,
    defaultPosX: 16,
    defaultPosY: 76,
    defaultDistance: 3.0,
  },
};

export type SpeakerConnectionStatus = 'connected' | 'offline';

export type BtSpeakerChannelMode = 'single_mono' | 'double_stereo' | 'system_2_1';

export interface BtChannelModeMeta {
  id: BtSpeakerChannelMode;
  label: string;
  shortLabel: string;
  channelsBadge: string;
  description: string;
}

export const BT_CHANNEL_MODE_META: Record<BtSpeakerChannelMode, BtChannelModeMeta> = {
  single_mono: {
    id: 'single_mono',
    label: '1.0 — Single Channel',
    shortLabel: '1.0 Single',
    channelsBadge: '1.0 Mono',
    description:
      'Single Bluetooth speaker for Center (C), dedicated Subwoofer (SUB 1–4), or an individual height/satellite channel.',
  },
  double_stereo: {
    id: 'double_stereo',
    label: '2.0 — Double Channel (L + R)',
    shortLabel: '2.0 (L+R)',
    channelsBadge: '2.0 L+R',
    description:
      'Stereo Bluetooth amp/speaker mapped to any channel pair: BL+BR, SL+SR, FL+FR, Height TFL+TFR, TBL+TBR, or FWL+FWR.',
  },
  system_2_1: {
    id: 'system_2_1',
    label: '2.1 — Left + Right + Sub',
    shortLabel: '2.1 (L+R+Sub)',
    channelsBadge: '2.1 L+R+Sub',
    description:
      '2.1 Bluetooth amp/speaker driving a stereo pair plus its subwoofer (FL+FR+SUB 1, SL+SR+SUB 2, BL+BR+SUB 3, Height+SUB 4).',
  },
};

export interface ChannelGroupOption {
  id: string;
  label: string;
  channels: SpeakerChannelCode[];
}

export const CHANNEL_GROUP_OPTIONS: Record<BtSpeakerChannelMode, ChannelGroupOption[]> = {
  system_2_1: [
    { id: 'fl_fr_sub1', label: 'FL + FR + SUB 1', channels: ['FL', 'FR', 'SUB1'] },
    { id: 'sl_sr_sub2', label: 'SL + SR + SUB 2', channels: ['SL', 'SR', 'SUB2'] },
    { id: 'bl_br_sub2', label: 'BL + BR + SUB 2', channels: ['BL', 'BR', 'SUB2'] },
    { id: 'bl_br_sub3', label: 'BL + BR + SUB 3', channels: ['BL', 'BR', 'SUB3'] },
    { id: 'tfl_tfr_sub3', label: 'TFL + TFR + SUB 3 (Height)', channels: ['TFL', 'TFR', 'SUB3'] },
    { id: 'tbl_tbr_sub4', label: 'TBL + TBR + SUB 4 (Height)', channels: ['TBL', 'TBR', 'SUB4'] },
    { id: 'fwl_fwr_sub3', label: 'FWL + FWR + SUB 3 (Wide)', channels: ['FWL', 'FWR', 'SUB3'] },
    { id: 'sl_sr_sub1', label: 'SL + SR + SUB 1', channels: ['SL', 'SR', 'SUB1'] },
  ],
  double_stereo: [
    { id: 'bl_br', label: 'BL + BR (Back)', channels: ['BL', 'BR'] },
    { id: 'sl_sr', label: 'SL + SR (Surround)', channels: ['SL', 'SR'] },
    { id: 'fl_fr', label: 'FL + FR (Front)', channels: ['FL', 'FR'] },
    { id: 'tfl_tfr', label: 'TFL + TFR (Front Height)', channels: ['TFL', 'TFR'] },
    { id: 'tbl_tbr', label: 'TBL + TBR (Rear Height)', channels: ['TBL', 'TBR'] },
    { id: 'ohl_ohr', label: 'OHL + OHR (Overhead L+R)', channels: ['OHL', 'OHR'] },
    { id: 'fwl_fwr', label: 'FWL + FWR (Front Wide)', channels: ['FWL', 'FWR'] },
  ],
  single_mono: [
    { id: 'c', label: 'C (Center)', channels: ['C'] },
    { id: 'fl', label: 'FL', channels: ['FL'] },
    { id: 'fr', label: 'FR', channels: ['FR'] },
    { id: 'sl', label: 'SL', channels: ['SL'] },
    { id: 'sr', label: 'SR', channels: ['SR'] },
    { id: 'bl', label: 'BL', channels: ['BL'] },
    { id: 'br', label: 'BR', channels: ['BR'] },
    { id: 'tfl', label: 'TFL (Front Height)', channels: ['TFL'] },
    { id: 'tfr', label: 'TFR (Front Height)', channels: ['TFR'] },
    { id: 'tbl', label: 'TBL (Rear Height)', channels: ['TBL'] },
    { id: 'tbr', label: 'TBR (Rear Height)', channels: ['TBR'] },
    { id: 'ohl', label: 'OHL (Overhead L)', channels: ['OHL'] },
    { id: 'ohr', label: 'OHR (Overhead R)', channels: ['OHR'] },
    { id: 'fwl', label: 'FWL (Wide)', channels: ['FWL'] },
    { id: 'fwr', label: 'FWR (Wide)', channels: ['FWR'] },
    { id: 'sub1', label: 'SUB 1', channels: ['SUB1'] },
    { id: 'sub2', label: 'SUB 2', channels: ['SUB2'] },
    { id: 'sub3', label: 'SUB 3', channels: ['SUB3'] },
    { id: 'sub4', label: 'SUB 4', channels: ['SUB4'] },
  ],
};

export interface SpeakerDevice {
  id: string; // MAC address
  name: string;
  channel: SpeakerChannelCode; // Primary anchor channel
  assignedChannels: SpeakerChannelCode[]; // Exact channels driven by this BT speaker/amplifier
  btChannelMode: BtSpeakerChannelMode;
  subGainDb: number; // -6 to +12 dB for 2.1 or Sub drive
  status: SpeakerConnectionStatus;
  battery: number | null;
  codec: string;
  latencyMs: number;
  distanceMeters: number;
  delayMs: number;
  toeInDegrees: number;
  gainDb: number; // -12 to +12
  phaseInverted: boolean; // false = 0°, true = 180°
  posX: number; // 0..100 %
  posY: number; // 0..100 %
  isMuted: boolean;
  isSolo: boolean;
  lastSeen?: string;
  manualDelayOffsetMs?: number; // User fine delay trim (-50..+200 ms)
  compensationDelayMs?: number; // Auto alignment buffer delay (maxLatency - this.latencyMs)
  clockDriftPpm?: number; // Estimated Bluetooth crystal clock drift in ppm
  bufferUnderruns?: number; // Observed underrun events
}

export interface NearbyReceiver {
  id: string; // MAC
  name: string;
  rssi: number;
  signalLabel: 'Strong' | 'Moderate' | 'Weak';
  codecs: string;
  suggestedMode: BtSpeakerChannelMode;
  suggestedChannels: SpeakerChannelCode[];
}

export type SurroundMode =
  | 'auto'
  | '2.0'
  | '2.1'
  | '3.1'
  | '4.1'
  | '5.1'
  | '7.1'
  | '7.2'
  | '7.2.2'
  | '7.2.4'
  | '9.2.4'
  | 'virtual';

export type StereoUpmixMode =
  | 'original_stereo'
  | 'stereo_center'
  | 'music_surround'
  | 'movie_surround'
  | 'full_speaker'
  | 'virtual_3d';

export interface StereoUpmixModeMeta {
  id: StereoUpmixMode;
  label: string;
  shortLabel: string;
  description: string;
  dspTag: string;
}

export const STEREO_UPMIX_MODE_META: Record<StereoUpmixMode, StereoUpmixModeMeta> = {
  original_stereo: {
    id: 'original_stereo',
    label: '1. Original Stereo',
    shortLabel: 'Original 2.0',
    description: 'Pure unprocessed Front Left + Front Right playback with zero surround upmixing.',
    dspTag: 'FL + FR Direct',
  },
  stereo_center: {
    id: 'stereo_center',
    label: '2. Stereo + Center',
    shortLabel: 'Stereo + C',
    description: 'Extracts phase-correlated center vocal/dialogue content to the Center speaker.',
    dspTag: 'Mid-Band Center Matrix',
  },
  music_surround: {
    id: 'music_surround',
    label: '3. Music Surround',
    shortLabel: 'Music Surr.',
    description: 'Distributes decorrelated ambience (L−R) with Haas delay across surround speakers.',
    dspTag: 'Ambience Decorrelator',
  },
  movie_surround: {
    id: 'movie_surround',
    label: '4. Movie Surround',
    shortLabel: 'Movie Surr.',
    description: 'Cinema matrix with dialogue center steering, LFE bass crossover, and rear stage.',
    dspTag: 'Pro Matrix + LFE',
  },
  full_speaker: {
    id: 'full_speaker',
    label: '5. Full Speaker Mode',
    shortLabel: 'Full Array',
    description: 'Routes frequency-managed bed, center, surround, and sub signals across all active speakers.',
    dspTag: 'All Active Channels',
  },
  virtual_3d: {
    id: 'virtual_3d',
    label: '6. Virtual 3D Mode',
    shortLabel: 'Virtual 3D',
    description: 'Binaural ITD/HRTF spatializer + virtual height synthesis (distinct from native Atmos).',
    dspTag: 'Virtual 3D Spatial',
  },
};

export type MusicStemId =
  | 'main_vocals'
  | 'background_vocals'
  | 'guitar'
  | 'bass_guitar'
  | 'drums'
  | 'piano'
  | 'keyboard'
  | 'strings'
  | 'other_instruments'
  | 'background_music'
  | 'lfe_effects';

export interface MusicStemMeta {
  id: MusicStemId;
  label: string;
  freqBand: string;
  defaultChannel: SpeakerChannelCode;
}

export interface StemRoutingConfig {
  stemId: MusicStemId;
  targetChannel: SpeakerChannelCode;
  gainDb: number; // -18 to +12
  muted: boolean;
  solo: boolean;
}

export const MUSIC_STEM_META: Record<MusicStemId, MusicStemMeta> = {
  main_vocals: { id: 'main_vocals', label: 'Main Vocals', freqBand: '280 Hz – 3.6 kHz (Mid)', defaultChannel: 'C' },
  background_vocals: { id: 'background_vocals', label: 'Background Vocals', freqBand: '450 Hz – 4.5 kHz (Side)', defaultChannel: 'SL' },
  guitar: { id: 'guitar', label: 'Guitar', freqBand: '160 Hz – 2.8 kHz (L-Bias)', defaultChannel: 'FL' },
  bass_guitar: { id: 'bass_guitar', label: 'Bass Guitar', freqBand: '50 Hz – 220 Hz', defaultChannel: 'SUB1' },
  drums: { id: 'drums', label: 'Drums', freqBand: '60 Hz + 2.5–9 kHz Transients', defaultChannel: 'SL' },
  piano: { id: 'piano', label: 'Piano', freqBand: '200 Hz – 4.2 kHz (Harmonic)', defaultChannel: 'FL' },
  keyboard: { id: 'keyboard', label: 'Keyboard / Synth', freqBand: '320 Hz – 6.0 kHz (R-Bias)', defaultChannel: 'FR' },
  strings: { id: 'strings', label: 'Strings', freqBand: '600 Hz – 8.5 kHz (Wide)', defaultChannel: 'SR' },
  other_instruments: { id: 'other_instruments', label: 'Other Instruments', freqBand: '800 Hz – 5.5 kHz', defaultChannel: 'SR' },
  background_music: { id: 'background_music', label: 'Background Music', freqBand: '180 Hz – 10 kHz (Ambience)', defaultChannel: 'BL' },
  lfe_effects: { id: 'lfe_effects', label: 'Low-Frequency Effects', freqBand: '20 Hz – 95 Hz LFE', defaultChannel: 'SUB1' },
};

export const ALL_MUSIC_STEM_IDS: MusicStemId[] = [
  'main_vocals',
  'background_vocals',
  'guitar',
  'bass_guitar',
  'drums',
  'piano',
  'keyboard',
  'strings',
  'other_instruments',
  'background_music',
  'lfe_effects',
];

export const DEFAULT_STEM_ROUTING: Record<MusicStemId, StemRoutingConfig> = {
  main_vocals: { stemId: 'main_vocals', targetChannel: 'C', gainDb: 2.0, muted: false, solo: false },
  background_vocals: { stemId: 'background_vocals', targetChannel: 'SL', gainDb: 0.0, muted: false, solo: false },
  guitar: { stemId: 'guitar', targetChannel: 'FL', gainDb: 0.5, muted: false, solo: false },
  bass_guitar: { stemId: 'bass_guitar', targetChannel: 'SUB1', gainDb: 1.5, muted: false, solo: false },
  drums: { stemId: 'drums', targetChannel: 'SL', gainDb: 1.0, muted: false, solo: false },
  piano: { stemId: 'piano', targetChannel: 'FL', gainDb: 0.0, muted: false, solo: false },
  keyboard: { stemId: 'keyboard', targetChannel: 'FR', gainDb: 0.5, muted: false, solo: false },
  strings: { stemId: 'strings', targetChannel: 'SR', gainDb: 0.0, muted: false, solo: false },
  other_instruments: { stemId: 'other_instruments', targetChannel: 'SR', gainDb: 0.0, muted: false, solo: false },
  background_music: { stemId: 'background_music', targetChannel: 'BL', gainDb: -1.0, muted: false, solo: false },
  lfe_effects: { stemId: 'lfe_effects', targetChannel: 'SUB1', gainDb: 2.0, muted: false, solo: false },
};

export type AudioFormatId =
  | 'stereo_pcm'
  | 'multichannel_pcm'
  | 'dolby_digital'
  | 'dolby_digital_plus'
  | 'dolby_truehd'
  | 'dolby_atmos'
  | 'dts_digital'
  | 'dts_es'
  | 'dts_96_24'
  | 'dts_hd_hr'
  | 'dts_hd_ma'
  | 'dts_x'
  | 'unknown';

export type FormatSupportStatus =
  | 'supported'
  | 'passthrough_only'
  | 'unsupported_license_required';

export interface CodecCapabilityItem {
  id: AudioFormatId;
  name: string;
  family: 'PCM' | 'Dolby' | 'DTS';
  status: FormatSupportStatus;
  detail: string;
  fallbackSuggestion: string;
}

export interface DetectedSourceFormat {
  formatId: AudioFormatId;
  label: string;
  channelCount: number;
  sampleRateHz: number;
  isNativeMultichannel: boolean;
  hasHeightMetadata: boolean;
  supportStatus: FormatSupportStatus;
  warningMessage?: string;
  recommendedFallback?: string;
  sourceName: string;
}

export type MediaSourceKind = 'demo' | 'local_audio' | 'local_video' | 'media_url' | 'external_input';

export type DiagnosticLogLevel = 'info' | 'warn' | 'error';

export interface DiagnosticLogEntry {
  id: string;
  timestamp: string;
  stage: string;
  level: DiagnosticLogLevel;
  message: string;
}

export type AudioSourceId = 'bt_dual' | 'flac' | 'optical_dac' | 'wifi_stream';
export type BusArchitecture = 'multi_bt_auracast' | 'dual_a2dp' | 'usb_dac' | 'wifi_rtsp';
export type TestSignalProfile = 'pink' | 'sine' | 'voice' | 'sub';

export interface ActiveTopologySummary {
  notation: string; // Dynamic unlimited notation: "6.2", "7.1", "7.2", "7.2.2", "7.2.4", "9.2.4", etc.
  bedCount: number; // Ear-level full-range speakers
  subCount: number; // Active subwoofers (SUB1, SUB2, SUB3, SUB4...)
  heightCount: number; // Active overhead height speakers (TFL, TFR, TBL, TBR)
  totalChannelCount: number; // Total active channels across all connected BT devices
  connectedSpeakerCount: number;
  coveredChannels: SpeakerChannelCode[];
  channelToSpeaker: Partial<Record<SpeakerChannelCode, SpeakerDevice>>;
}

export function computeActiveTopology(speakers: SpeakerDevice[]): ActiveTopologySummary {
  const connected = speakers.filter((s) => s.status === 'connected');
  const channelToSpeaker: Partial<Record<SpeakerChannelCode, SpeakerDevice>> = {};
  const bedSet = new Set<SpeakerChannelCode>();
  const subSet = new Set<SpeakerChannelCode>();
  const heightSet = new Set<SpeakerChannelCode>();

  let totalAssignedChannels = 0;

  connected.forEach((spk) => {
    const chList = spk.assignedChannels.length > 0 ? spk.assignedChannels : [spk.channel];
    totalAssignedChannels += chList.length;
    chList.forEach((ch) => {
      const meta = SPEAKER_CHANNEL_META[ch];
      if (!meta) return;
      channelToSpeaker[ch] = spk;
      if (meta.isSub) {
        subSet.add(ch);
      } else if (meta.isHeight) {
        heightSet.add(ch);
      } else {
        bedSet.add(ch);
      }
    });
  });

  const bedCount = bedSet.size;
  const subCount = subSet.size;
  const heightCount = heightSet.size;
  const coveredChannels = Array.from(new Set([...bedSet, ...subSet, ...heightSet]));
  const notation =
    heightCount > 0 ? `${bedCount}.${subCount}.${heightCount}` : `${bedCount}.${subCount}`;

  return {
    notation,
    bedCount,
    subCount,
    heightCount,
    totalChannelCount: Math.max(coveredChannels.length, totalAssignedChannels),
    connectedSpeakerCount: connected.length,
    coveredChannels,
    channelToSpeaker,
  };
}

export interface ChannelPosition {
  x: number; // 0..100 % room width
  y: number; // 0..100 % room depth
}

export function getChannelPosition(
  code: SpeakerChannelCode,
  customPositions?: Partial<Record<SpeakerChannelCode, ChannelPosition>>
): ChannelPosition {
  const custom = customPositions?.[code];
  if (custom && Number.isFinite(custom.x) && Number.isFinite(custom.y)) {
    return custom;
  }
  const meta = SPEAKER_CHANNEL_META[code];
  return { x: meta.defaultPosX, y: meta.defaultPosY };
}

export function formatAssignedChannels(channels: SpeakerChannelCode[]): string {
  return channels
    .filter((c) => Boolean(SPEAKER_CHANNEL_META[c]))
    .map((c) => SPEAKER_CHANNEL_META[c].shortLabel)
    .join(' + ');
}

export interface AudioPreset {
  id: string;
  name: string;
  subtitle: string;
  icon: 'movie' | 'audiophile' | 'gaming' | 'night' | 'dialogue' | 'custom';
  isDefault: boolean;
  eqBands: [number, number, number, number, number];
  wideningPercent: number;
  crossoverHz: number;
  virtualSurround: boolean;
  masterGainDb?: number;
}

export interface DemoTrack {
  id: string;
  title: string;
  format: string;
  durationSec: number;
  baseFreq: number;
  chordRatios: number[];
}

export const DEMO_TRACKS: DemoTrack[] = [
  {
    id: 'dune-suite',
    title: 'Hans Zimmer — Dune Suite',
    format: '96kHz / 24-bit Atmos Master',
    durationSec: 522,
    baseFreq: 55,
    chordRatios: [1, 1.5, 2, 2.25, 3],
  },
  {
    id: 'blade-echo',
    title: 'Acoustic Reference — Midnight Synth',
    format: '96kHz / 24-bit FLAC',
    durationSec: 368,
    baseFreq: 65.41,
    chordRatios: [1, 1.2, 1.5, 2, 2.5],
  },
  {
    id: 'studio-chamber',
    title: 'Spatial Chamber — Harmonic Study',
    format: '48kHz / 32-bit Float DSP',
    durationSec: 284,
    baseFreq: 73.42,
    chordRatios: [1, 1.33, 1.5, 2, 3],
  },
];

export const EQ_BAND_FREQUENCIES = [60, 250, 1000, 4000, 12000] as const;
export const EQ_BAND_LABELS = ['60Hz', '250Hz', '1kHz', '4kHz', '12kHz'] as const;
export const EQ_BAND_ROLES = ['Sub Bass', 'Bass', 'Vocals', 'Presence', 'Treble'] as const;
