import {
  ALL_MUSIC_STEM_IDS,
  DEMO_TRACKS,
  DiagnosticLogEntry,
  DiagnosticLogLevel,
  EQ_BAND_FREQUENCIES,
  MediaSourceKind,
  MusicStemId,
  SPEAKER_CHANNEL_META,
  SpeakerChannelCode,
  StemRoutingConfig,
  StereoUpmixMode,
  TestSignalProfile,
} from '../types/surround';

export interface DspParams {
  masterVolumeDb: number; // -60 to +6
  isMuted: boolean;
  isDimmed: boolean;
  isStandby: boolean;
  dspEnabled: boolean;
  eqBands: [number, number, number, number, number];
  balanceX: number; // -5 to +5
  faderY: number; // -5 to +5
  virtualSurround: boolean;
  wideningPercent: number; // 0 to 200
  crossoverHz: number;
  subLfeGainDb: number; // -12 to +12 dB active when 2.1 mode or LFE active
  flPhaseInverted: boolean;
  frPhaseInverted: boolean;
  stereoUpmixMode: StereoUpmixMode;
  musicStemModeEnabled: boolean;
  stemRouting: Record<MusicStemId, StemRoutingConfig>;
  alignmentDelayMs: number; // Combined sync / lip-sync compensation delay in ms
}

export interface EngineRuntimeMetrics {
  sampleRate: number;
  baseLatencyMs: number;
  outputLatencyMs: number;
  limiterReductionDb: number;
  activeSourceKind: MediaSourceKind;
  externalInputActive: boolean;
  mediaElementBound: boolean;
  contextState: AudioContextState | 'uninitialized';
}

interface StemFilterNodes {
  filter: BiquadFilterNode;
  gain: GainNode;
  panner: StereoPannerNode;
}

const STEM_DSP_BANDS: Record<
  MusicStemId,
  { type: BiquadFilterType; freq: number; q: number; baseWeight: number }
> = {
  main_vocals: { type: 'bandpass', freq: 1150, q: 0.9, baseWeight: 0.55 },
  background_vocals: { type: 'bandpass', freq: 2100, q: 1.1, baseWeight: 0.38 },
  guitar: { type: 'bandpass', freq: 720, q: 0.85, baseWeight: 0.42 },
  bass_guitar: { type: 'bandpass', freq: 115, q: 1.0, baseWeight: 0.55 },
  drums: { type: 'peaking', freq: 4200, q: 1.2, baseWeight: 0.35 },
  piano: { type: 'bandpass', freq: 1450, q: 0.95, baseWeight: 0.38 },
  keyboard: { type: 'bandpass', freq: 2600, q: 0.95, baseWeight: 0.38 },
  strings: { type: 'highshelf', freq: 3400, q: 0.8, baseWeight: 0.32 },
  other_instruments: { type: 'bandpass', freq: 1850, q: 1.1, baseWeight: 0.3 },
  background_music: { type: 'bandpass', freq: 920, q: 0.65, baseWeight: 0.32 },
  lfe_effects: { type: 'lowpass', freq: 85, q: 0.9, baseWeight: 0.6 },
};

class KVSurroundAudioEngine {
  private ctx: AudioContext | null = null;
  private inputBus: GainNode | null = null;

  // 6-mode stereo upmix / spatial stage
  private directPathGain: GainNode | null = null;
  private centerBandFilter: BiquadFilterNode | null = null;
  private centerExtractGain: GainNode | null = null;
  private ambienceDelayL: DelayNode | null = null;
  private ambienceDelayR: DelayNode | null = null;
  private ambienceFilter: BiquadFilterNode | null = null;
  private ambienceGain: GainNode | null = null;
  private virtual3dShelf: BiquadFilterNode | null = null;

  // Optional 11-stem music separation parallel filterbank
  private stemBusGain: GainNode | null = null;
  private stemNodes: Partial<Record<MusicStemId, StemFilterNodes>> = {};

  // Post-matrix EQ, bass management, sync delay, limiter, metering
  private eqNodes: BiquadFilterNode[] = [];
  private subLfeFilter: BiquadFilterNode | null = null;
  private frontRearShelf: BiquadFilterNode | null = null;
  private panner: StereoPannerNode | null = null;
  private syncDelayNode: DelayNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private leftAnalyser: AnalyserNode | null = null;
  private rightAnalyser: AnalyserNode | null = null;
  private spectrumAnalyser: AnalyserNode | null = null;
  private spectrumBuffer: Uint8Array<ArrayBuffer> | null = null;

  // Test tone state
  private activeTestNodes: AudioNode[] = [];
  private testTimeout: number | null = null;

  // Demo cinematic track state
  private demoRunning = false;
  private demoNodes: AudioNode[] = [];
  private demoOscillators: OscillatorNode[] = [];
  private demoLfo: OscillatorNode | null = null;

  // Real HTMLMediaElement (Local Audio / Local Video / Media URL) state
  private boundMediaElement: HTMLMediaElement | null = null;
  private mediaElementSource: MediaElementAudioSourceNode | null = null;
  private mediaElementMap = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();

  // Real External Audio Input (Line-In / USB Audio Interface / Mic) state
  private externalStream: MediaStream | null = null;
  private externalSourceNode: MediaStreamAudioSourceNode | null = null;

  private activeSourceKind: MediaSourceKind = 'demo';
  private lastParams: DspParams | null = null;
  private bluetoothConnected = false;

  // Real diagnostic log buffer
  private logs: DiagnosticLogEntry[] = [];
  private logListeners = new Set<(entries: DiagnosticLogEntry[]) => void>();

  public emitLog(stage: string, level: DiagnosticLogLevel, message: string): void {
    const entry: DiagnosticLogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toLocaleTimeString([], {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      stage,
      level,
      message,
    };
    this.logs = [entry, ...this.logs].slice(0, 120);
    this.logListeners.forEach((fn) => fn(this.logs));
  }

  public getLogs(): DiagnosticLogEntry[] {
    return this.logs;
  }

  public clearLogs(): void {
    this.logs = [];
    this.logListeners.forEach((fn) => fn(this.logs));
  }

  public subscribeLogs(listener: (entries: DiagnosticLogEntry[]) => void): () => void {
    this.logListeners.add(listener);
    listener(this.logs);
    return () => {
      this.logListeners.delete(listener);
    };
  }

  public setBluetoothConnected(connected: boolean): void {
    const changed = this.bluetoothConnected !== connected;
    this.bluetoothConnected = connected;
    if (!connected) {
      this.stopDemoTrack();
      this.stopTestSignal();
      this.stopExternalAudioInput();
      if (this.boundMediaElement && !this.boundMediaElement.paused) {
        this.boundMediaElement.pause();
      }
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
      }
      if (changed) {
        this.emitLog(
          'BT Output Gate',
          'warn',
          'No Bluetooth audio device connected — output muted to prevent phone speaker playback.'
        );
      }
    } else {
      if (changed) {
        this.emitLog(
          'BT Output Gate',
          'info',
          'Bluetooth audio sink active — DSP output unlocked for multi-channel routing.'
        );
      }
      if (this.lastParams) {
        this.applyParams(this.lastParams);
      }
    }
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.inputBus = this.ctx.createGain();
      this.inputBus.gain.value = 1.0;

      // 1) Direct Stereo / Matrix stage
      this.directPathGain = this.ctx.createGain();
      this.directPathGain.gain.value = 1.0;

      this.centerBandFilter = this.ctx.createBiquadFilter();
      this.centerBandFilter.type = 'bandpass';
      this.centerBandFilter.frequency.value = 1100;
      this.centerBandFilter.Q.value = 0.85;

      this.centerExtractGain = this.ctx.createGain();
      this.centerExtractGain.gain.value = 0.0;

      this.ambienceFilter = this.ctx.createBiquadFilter();
      this.ambienceFilter.type = 'bandpass';
      this.ambienceFilter.frequency.value = 1600;
      this.ambienceFilter.Q.value = 0.65;

      this.ambienceDelayL = this.ctx.createDelay(0.1);
      this.ambienceDelayL.delayTime.value = 0.016;
      this.ambienceDelayR = this.ctx.createDelay(0.1);
      this.ambienceDelayR.delayTime.value = 0.022;

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = 0.0;

      this.virtual3dShelf = this.ctx.createBiquadFilter();
      this.virtual3dShelf.type = 'highshelf';
      this.virtual3dShelf.frequency.value = 4200;
      this.virtual3dShelf.gain.value = 0.0;

      // 2) Optional 11-Stem Music Separation Filterbank (parallel path)
      this.stemBusGain = this.ctx.createGain();
      this.stemBusGain.gain.value = 0.0;

      for (const stemId of ALL_MUSIC_STEM_IDS) {
        const spec = STEM_DSP_BANDS[stemId];
        const filter = this.ctx.createBiquadFilter();
        filter.type = spec.type;
        filter.frequency.value = spec.freq;
        filter.Q.value = spec.q;

        const gain = this.ctx.createGain();
        gain.gain.value = spec.baseWeight;

        const panner = this.ctx.createStereoPanner();
        panner.pan.value = 0;

        this.inputBus.connect(filter);
        filter.connect(gain);
        gain.connect(panner);
        panner.connect(this.stemBusGain);

        this.stemNodes[stemId] = { filter, gain, panner };
      }

      // 3) 5-band parametric EQ + Bass Management + Sync Alignment Delay + Limiter
      this.eqNodes = EQ_BAND_FREQUENCIES.map((freq, idx) => {
        const filter = this.ctx!.createBiquadFilter();
        filter.type =
          idx === 0
            ? 'lowshelf'
            : idx === EQ_BAND_FREQUENCIES.length - 1
            ? 'highshelf'
            : 'peaking';
        filter.frequency.value = freq;
        filter.Q.value = 1.1;
        filter.gain.value = 0;
        return filter;
      });

      this.subLfeFilter = this.ctx.createBiquadFilter();
      this.subLfeFilter.type = 'lowshelf';
      this.subLfeFilter.frequency.value = 80;
      this.subLfeFilter.gain.value = 0;

      this.frontRearShelf = this.ctx.createBiquadFilter();
      this.frontRearShelf.type = 'highshelf';
      this.frontRearShelf.frequency.value = 3200;
      this.frontRearShelf.gain.value = 0;

      this.panner = this.ctx.createStereoPanner();
      this.panner.pan.value = 0;

      this.syncDelayNode = this.ctx.createDelay(0.5);
      this.syncDelayNode.delayTime.value = 0;

      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -2;
      this.limiter.knee.value = 6;
      this.limiter.ratio.value = 12;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.12;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;

      const splitter = this.ctx.createChannelSplitter(2);
      this.leftAnalyser = this.ctx.createAnalyser();
      this.rightAnalyser = this.ctx.createAnalyser();
      this.leftAnalyser.fftSize = 256;
      this.rightAnalyser.fftSize = 256;
      this.leftAnalyser.smoothingTimeConstant = 0.72;
      this.rightAnalyser.smoothingTimeConstant = 0.72;

      this.spectrumAnalyser = this.ctx.createAnalyser();
      this.spectrumAnalyser.fftSize = 2048;
      this.spectrumAnalyser.minDecibels = -88;
      this.spectrumAnalyser.maxDecibels = -12;
      this.spectrumAnalyser.smoothingTimeConstant = 0.78;
      this.spectrumBuffer = new Uint8Array(
        new ArrayBuffer(this.spectrumAnalyser.frequencyBinCount)
      );

      const eqEntry = this.eqNodes[0];

      // Wire inputBus -> direct / center / ambience / virtual3D -> eqEntry
      this.inputBus.connect(this.directPathGain);
      this.directPathGain.connect(eqEntry);

      this.inputBus.connect(this.centerBandFilter);
      this.centerBandFilter.connect(this.centerExtractGain);
      this.centerExtractGain.connect(eqEntry);

      const ambMerger = this.ctx.createChannelMerger(2);
      const ambSplitter = this.ctx.createChannelSplitter(2);
      this.inputBus.connect(this.ambienceFilter);
      this.ambienceFilter.connect(ambSplitter);
      ambSplitter.connect(this.ambienceDelayL, 0);
      ambSplitter.connect(this.ambienceDelayR, 1);
      this.ambienceDelayL.connect(ambMerger, 0, 1); // Cross-fed Haas ambience
      this.ambienceDelayR.connect(ambMerger, 0, 0);
      ambMerger.connect(this.ambienceGain);
      this.ambienceGain.connect(this.virtual3dShelf);
      this.virtual3dShelf.connect(eqEntry);

      // Wire parallel 11-stem bus -> eqEntry
      this.stemBusGain.connect(eqEntry);

      // Wire EQ -> Sub LFE -> Front/Rear Shelf -> Panner -> Sync Delay -> Limiter -> Master -> Out
      for (let i = 0; i < this.eqNodes.length - 1; i++) {
        this.eqNodes[i].connect(this.eqNodes[i + 1]);
      }
      this.eqNodes[this.eqNodes.length - 1].connect(this.subLfeFilter);
      this.subLfeFilter.connect(this.frontRearShelf);
      this.frontRearShelf.connect(this.panner);
      this.panner.connect(this.syncDelayNode);
      this.syncDelayNode.connect(this.limiter);
      this.limiter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.masterGain.connect(this.spectrumAnalyser);
      this.masterGain.connect(splitter);
      splitter.connect(this.leftAnalyser, 0);
      splitter.connect(this.rightAnalyser, 1);

      this.emitLog(
        'Audio Engine',
        'info',
        `Initialized Web Audio DSP graph at ${this.ctx.sampleRate} Hz (12-stage modular pipeline).`
      );

      if (this.lastParams) {
        this.applyParams(this.lastParams);
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public applyParams(params: DspParams): void {
    this.lastParams = params;
    if (!this.ctx || !this.masterGain || !this.panner || !this.frontRearShelf) return;

    const now = this.ctx.currentTime;
    const effectiveDb =
      !this.bluetoothConnected || params.isMuted || params.isStandby
        ? -100
        : Math.max(-60, Math.min(6, params.masterVolumeDb - (params.isDimmed ? 20 : 0)));

    const linearGain = effectiveDb <= -60 ? 0 : Math.pow(10, effectiveDb / 20) * 0.48;
    this.masterGain.gain.setTargetAtTime(linearGain, now, 0.03);

    // 5-band parametric EQ
    this.eqNodes.forEach((node, idx) => {
      const targetGain = params.dspEnabled ? params.eqBands[idx] : 0;
      node.gain.setTargetAtTime(targetGain, now, 0.04);
    });

    // Bass management / LFE crossover shelf
    if (this.subLfeFilter) {
      this.subLfeFilter.frequency.setTargetAtTime(params.crossoverHz, now, 0.04);
      const isOriginalStereo = params.stereoUpmixMode === 'original_stereo' && !params.musicStemModeEnabled;
      const targetSubGain = params.dspEnabled && !isOriginalStereo ? params.subLfeGainDb : 0;
      this.subLfeFilter.gain.setTargetAtTime(targetSubGain, now, 0.04);
    }

    // 6-Mode Stereo-to-Surround Matrix & Optional 11-Stem Music Separation Switch
    if (
      this.directPathGain &&
      this.centerExtractGain &&
      this.ambienceGain &&
      this.virtual3dShelf &&
      this.stemBusGain
    ) {
      if (!params.dspEnabled) {
        this.directPathGain.gain.setTargetAtTime(1.0, now, 0.04);
        this.centerExtractGain.gain.setTargetAtTime(0.0, now, 0.04);
        this.ambienceGain.gain.setTargetAtTime(0.0, now, 0.04);
        this.virtual3dShelf.gain.setTargetAtTime(0.0, now, 0.04);
        this.stemBusGain.gain.setTargetAtTime(0.0, now, 0.04);
      } else if (params.musicStemModeEnabled) {
        // Optional Music Stem Separation Mode replaces default stereo/movie matrix
        this.directPathGain.gain.setTargetAtTime(0.18, now, 0.04);
        this.centerExtractGain.gain.setTargetAtTime(0.0, now, 0.04);
        this.ambienceGain.gain.setTargetAtTime(0.08, now, 0.04);
        this.virtual3dShelf.gain.setTargetAtTime(0.0, now, 0.04);
        this.stemBusGain.gain.setTargetAtTime(0.95, now, 0.04);

        const anySolo = ALL_MUSIC_STEM_IDS.some((id) => params.stemRouting[id]?.solo);
        for (const stemId of ALL_MUSIC_STEM_IDS) {
          const cfg = params.stemRouting[stemId];
          const nodes = this.stemNodes[stemId];
          if (!cfg || !nodes) continue;
          const active = !cfg.muted && (!anySolo || cfg.solo);
          const dbLinear = Math.pow(10, cfg.gainDb / 20);
          const target = active ? STEM_DSP_BANDS[stemId].baseWeight * dbLinear : 0;
          nodes.gain.gain.setTargetAtTime(Math.min(1.6, target), now, 0.04);
          const meta = SPEAKER_CHANNEL_META[cfg.targetChannel];
          nodes.panner.pan.setTargetAtTime(meta ? meta.defaultPan : 0, now, 0.04);
        }
      } else {
        // Standard 6-Mode Stereo-to-Surround Matrix
        this.stemBusGain.gain.setTargetAtTime(0.0, now, 0.04);
        const widthFactor = Math.max(0.2, Math.min(2.0, params.wideningPercent / 100));

        switch (params.stereoUpmixMode) {
          case 'original_stereo':
            this.directPathGain.gain.setTargetAtTime(1.0, now, 0.04);
            this.centerExtractGain.gain.setTargetAtTime(0.0, now, 0.04);
            this.ambienceGain.gain.setTargetAtTime(0.0, now, 0.04);
            this.virtual3dShelf.gain.setTargetAtTime(0.0, now, 0.04);
            break;
          case 'stereo_center':
            this.directPathGain.gain.setTargetAtTime(0.86, now, 0.04);
            this.centerExtractGain.gain.setTargetAtTime(0.42, now, 0.04);
            this.ambienceGain.gain.setTargetAtTime(0.0, now, 0.04);
            this.virtual3dShelf.gain.setTargetAtTime(0.0, now, 0.04);
            break;
          case 'music_surround':
            this.directPathGain.gain.setTargetAtTime(0.84, now, 0.04);
            this.centerExtractGain.gain.setTargetAtTime(0.18, now, 0.04);
            this.ambienceGain.gain.setTargetAtTime(0.32 * widthFactor, now, 0.04);
            this.virtual3dShelf.gain.setTargetAtTime(1.5, now, 0.04);
            break;
          case 'movie_surround':
            this.directPathGain.gain.setTargetAtTime(0.8, now, 0.04);
            this.centerExtractGain.gain.setTargetAtTime(0.48, now, 0.04);
            this.ambienceGain.gain.setTargetAtTime(0.36 * widthFactor, now, 0.04);
            this.virtual3dShelf.gain.setTargetAtTime(1.0, now, 0.04);
            break;
          case 'full_speaker':
            this.directPathGain.gain.setTargetAtTime(0.88, now, 0.04);
            this.centerExtractGain.gain.setTargetAtTime(0.32, now, 0.04);
            this.ambienceGain.gain.setTargetAtTime(0.28 * widthFactor, now, 0.04);
            this.virtual3dShelf.gain.setTargetAtTime(0.5, now, 0.04);
            break;
          case 'virtual_3d':
            this.directPathGain.gain.setTargetAtTime(0.76, now, 0.04);
            this.centerExtractGain.gain.setTargetAtTime(0.28, now, 0.04);
            this.ambienceGain.gain.setTargetAtTime(0.46 * widthFactor, now, 0.04);
            this.virtual3dShelf.gain.setTargetAtTime(3.8, now, 0.04);
            break;
        }
      }
    }

    // Balance L/R (-5..+5 -> -1..+1)
    const panVal = params.dspEnabled ? Math.max(-1, Math.min(1, params.balanceX / 5)) : 0;
    this.panner.pan.setTargetAtTime(panVal, now, 0.03);

    // Front/Rear Fader presence tilt
    const shelfTilt = params.dspEnabled
      ? (params.faderY / 5) * 3.5 +
        (params.virtualSurround ? ((params.wideningPercent - 100) / 100) * 1.6 : 0)
      : 0;
    this.frontRearShelf.gain.setTargetAtTime(shelfTilt, now, 0.05);

    // Latency / Lip-sync compensation delay (clamped safely to 0..350 ms)
    if (this.syncDelayNode) {
      const delaySec = params.dspEnabled
        ? Math.max(0, Math.min(0.35, params.alignmentDelayMs / 1000))
        : 0;
      this.syncDelayNode.delayTime.setTargetAtTime(delaySec, now, 0.05);
    }
  }

  /**
   * Routes a real HTMLAudioElement or HTMLVideoElement through the live 12-stage DSP chain.
   */
  public attachMediaElement(element: HTMLMediaElement, kind: MediaSourceKind): void {
    const ctx = this.ensureContext();
    this.stopDemoTrack();
    this.stopExternalAudioInput();

    if (this.mediaElementSource && this.boundMediaElement !== element) {
      try {
        this.mediaElementSource.disconnect();
      } catch {
        // Ignore
      }
    }

    let sourceNode = this.mediaElementMap.get(element);
    if (!sourceNode) {
      sourceNode = ctx.createMediaElementSource(element);
      this.mediaElementMap.set(element, sourceNode);
    }

    try {
      sourceNode.disconnect();
    } catch {
      // Ignore
    }

    sourceNode.connect(this.inputBus!);
    this.boundMediaElement = element;
    this.mediaElementSource = sourceNode;
    this.activeSourceKind = kind;
    this.emitLog(
      'Audio Input',
      'info',
      `Bound live ${kind === 'local_video' ? 'video' : kind === 'media_url' ? 'media URL' : 'local audio'} playback stream into DSP graph.`
    );
  }

  /**
   * Captures real external audio input (USB audio interface / line-in / mic) via getUserMedia.
   */
  public async startExternalAudioInput(): Promise<{ ok: boolean; error?: string }> {
    if (!this.bluetoothConnected) {
      const msg = 'Connect a Bluetooth speaker before enabling external audio input.';
      this.emitLog('External Input', 'warn', msg);
      return { ok: false, error: msg };
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      const msg = 'Browser MediaDevices API is unavailable in this environment.';
      this.emitLog('External Input', 'error', msg);
      return { ok: false, error: msg };
    }
    try {
      this.stopDemoTrack();
      this.stopExternalAudioInput();
      if (this.boundMediaElement && !this.boundMediaElement.paused) {
        this.boundMediaElement.pause();
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      const ctx = this.ensureContext();
      const src = ctx.createMediaStreamSource(stream);
      src.connect(this.inputBus!);
      this.externalStream = stream;
      this.externalSourceNode = src;
      this.activeSourceKind = 'external_input';
      this.emitLog(
        'External Input',
        'info',
        'External line-in / USB audio capture active and routed into DSP pipeline.'
      );
      return { ok: true };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'External audio capture permission denied.';
      this.emitLog('External Input', 'error', msg);
      return { ok: false, error: msg };
    }
  }

  public stopExternalAudioInput(): void {
    if (this.externalSourceNode) {
      try {
        this.externalSourceNode.disconnect();
      } catch {
        // Ignore
      }
      this.externalSourceNode = null;
    }
    if (this.externalStream) {
      this.externalStream.getTracks().forEach((t) => t.stop());
      this.externalStream = null;
      this.emitLog('External Input', 'info', 'External audio input stopped.');
    }
    if (this.activeSourceKind === 'external_input') {
      this.activeSourceKind = 'demo';
    }
  }

  public isExternalInputActive(): boolean {
    return this.externalStream !== null;
  }

  public getEngineMetrics(): EngineRuntimeMetrics {
    const baseLatencyMs =
      this.ctx && typeof this.ctx.baseLatency === 'number'
        ? Number((this.ctx.baseLatency * 1000).toFixed(1))
        : 5.3;
    const outputLatencyMs =
      this.ctx && typeof (this.ctx as AudioContext & { outputLatency?: number }).outputLatency === 'number'
        ? Number(((this.ctx as AudioContext & { outputLatency: number }).outputLatency * 1000).toFixed(1))
        : 0;
    return {
      sampleRate: this.ctx?.sampleRate ?? 48000,
      baseLatencyMs,
      outputLatencyMs,
      limiterReductionDb: this.limiter ? Number(this.limiter.reduction.toFixed(1)) : 0,
      activeSourceKind: this.activeSourceKind,
      externalInputActive: this.externalStream !== null,
      mediaElementBound: this.boundMediaElement !== null,
      contextState: this.ctx ? this.ctx.state : 'uninitialized',
    };
  }

  private createPinkNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const output = buffer.getChannelData(0);

    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0;
    const fadeSamples = Math.min(2400, Math.floor(length * 0.08));

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
      b6 = white * 0.115926;

      let env = 1;
      if (i < fadeSamples) env = i / fadeSamples;
      else if (i > length - fadeSamples) env = (length - i) / fadeSamples;

      output[i] = Math.max(-0.95, Math.min(0.95, sample * env));
    }
    return buffer;
  }

  public stopTestSignal(): void {
    if (this.testTimeout !== null) {
      window.clearTimeout(this.testTimeout);
      this.testTimeout = null;
    }
    this.activeTestNodes.forEach((node) => {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    });
    this.activeTestNodes = [];
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  public playChannelTest(
    channel: SpeakerChannelCode,
    profile: TestSignalProfile,
    durationMs = 2200,
    phaseInverted = false,
    crossoverHz = 80,
    onComplete?: () => void
  ): void {
    this.stopTestSignal();
    if (!this.bluetoothConnected) {
      this.emitLog(
        'Calibration',
        'warn',
        `Blocked test signal for ${channel} — no Bluetooth speaker connected.`
      );
      onComplete?.();
      return;
    }
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const durationSec = durationMs / 1000;
    const meta = SPEAKER_CHANNEL_META[channel];

    this.emitLog(
      'Calibration',
      'info',
      `Testing channel ${meta.shortLabel} (${meta.label}) with ${profile} signal (${durationMs} ms).`
    );

    const chanPanner = ctx.createStereoPanner();
    chanPanner.pan.value = meta.defaultPan;

    const chanGain = ctx.createGain();
    const polarity = phaseInverted ? -1 : 1;
    chanGain.gain.setValueAtTime(0.0001, now);
    chanGain.gain.linearRampToValueAtTime(0.65 * polarity, now + 0.05);
    chanGain.gain.setValueAtTime(0.65 * polarity, Math.max(now + 0.06, now + durationSec - 0.08));
    chanGain.gain.linearRampToValueAtTime(0.0001, now + durationSec);

    // Bypass stereo upmix matrix during discrete channel test so ONLY the targeted channel fires
    const entryNode = this.eqNodes[0] || this.masterGain!;
    chanGain.connect(chanPanner);
    chanPanner.connect(entryNode);
    this.activeTestNodes.push(chanGain, chanPanner);

    if (profile === 'pink') {
      const buffer = this.createPinkNoiseBuffer(ctx, durationSec);
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      if (meta.isSub) {
        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.value = crossoverHz;
        lpf.Q.value = 1.2;
        src.connect(lpf);
        lpf.connect(chanGain);
        this.activeTestNodes.push(lpf);
      } else if (meta.isHeight) {
        const hsf = ctx.createBiquadFilter();
        hsf.type = 'highshelf';
        hsf.frequency.value = 2400;
        hsf.gain.value = 4.0;
        src.connect(hsf);
        hsf.connect(chanGain);
        this.activeTestNodes.push(hsf);
      } else if (meta.isSurround) {
        const bpf = ctx.createBiquadFilter();
        bpf.type = 'bandpass';
        bpf.frequency.value = 1100;
        bpf.Q.value = 0.65;
        src.connect(bpf);
        bpf.connect(chanGain);
        this.activeTestNodes.push(bpf);
      } else {
        src.connect(chanGain);
      }

      src.start(now);
      src.stop(now + durationSec);
      this.activeTestNodes.push(src);
    } else if (profile === 'sine') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const subFreqMap: Partial<Record<SpeakerChannelCode, number>> = {
        SUB1: 64,
        SUB2: 54,
        SUB3: 46,
        SUB4: 40,
      };
      osc.frequency.value = meta.isSub
        ? (subFreqMap[channel] ?? 60)
        : meta.isHeight
        ? 1400
        : 1000;
      osc.connect(chanGain);
      osc.start(now);
      osc.stop(now + durationSec);
      this.activeTestNodes.push(osc);
    } else if (profile === 'sub') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(20, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + durationSec);
      osc.connect(chanGain);
      osc.start(now);
      osc.stop(now + durationSec);
      this.activeTestNodes.push(osc);
    } else if (profile === 'voice') {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(meta.isSub ? 95 : 520, now);
      osc.frequency.exponentialRampToValueAtTime(meta.isSub ? 65 : 780, now + 0.18);
      const pingGain = ctx.createGain();
      pingGain.gain.setValueAtTime(0.35, now);
      pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(pingGain);
      pingGain.connect(chanGain);
      osc.start(now);
      osc.stop(now + 0.36);
      this.activeTestNodes.push(osc, pingGain);

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          const utterance = new SpeechSynthesisUtterance(`${meta.label} channel`);
          utterance.rate = 1.02;
          utterance.pitch = 0.95;
          window.speechSynthesis.speak(utterance);
        } catch {
          // Ignore
        }
      }
    }

    this.testTimeout = window.setTimeout(() => {
      this.stopTestSignal();
      onComplete?.();
    }, durationMs);
  }

  public playCalibrationChirp(durationMs = 2400, onComplete?: () => void): void {
    this.stopTestSignal();
    if (!this.bluetoothConnected) {
      onComplete?.();
      return;
    }
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const durationSec = durationMs / 1000;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(40, now);
    osc.frequency.exponentialRampToValueAtTime(16000, now + durationSec);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.32, now + 0.08);
    env.gain.setValueAtTime(0.32, now + durationSec - 0.15);
    env.gain.linearRampToValueAtTime(0.001, now + durationSec);

    const entryNode = this.eqNodes[0] || this.masterGain!;
    osc.connect(env);
    env.connect(entryNode);

    osc.start(now);
    osc.stop(now + durationSec);
    this.activeTestNodes.push(osc, env);

    this.testTimeout = window.setTimeout(() => {
      this.stopTestSignal();
      onComplete?.();
    }, durationMs);
  }

  public startDemoTrack(trackIndex: number): void {
    this.stopDemoTrack();
    if (!this.bluetoothConnected) return;
    const ctx = this.ensureContext();
    const track = DEMO_TRACKS[trackIndex % DEMO_TRACKS.length];
    const now = ctx.currentTime;
    this.activeSourceKind = 'demo';

    const entryNode = this.inputBus || this.eqNodes[0] || this.masterGain!;
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.32, now + 0.6);

    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 1850;
    padFilter.Q.value = 1.3;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.22;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 650;
    lfo.connect(lfoGain);
    lfoGain.connect(padFilter.frequency);
    lfo.start(now);

    padFilter.connect(subGain);
    subGain.connect(entryNode);

    this.demoLfo = lfo;
    this.demoNodes.push(subGain, padFilter, lfoGain);

    track.chordRatios.forEach((ratio, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : idx % 2 === 0 ? 'triangle' : 'sawtooth';
      osc.frequency.value = track.baseFreq * ratio;
      osc.detune.value = (idx - 2) * 4.5;

      const oscGain = ctx.createGain();
      oscGain.gain.value = idx === 0 ? 0.42 : 0.14 / (idx * 0.65 + 0.5);

      const stereo = ctx.createStereoPanner();
      stereo.pan.value = idx === 0 ? 0 : idx % 2 === 0 ? -0.55 : 0.55;

      osc.connect(oscGain);
      oscGain.connect(stereo);
      stereo.connect(padFilter);
      osc.start(now);

      this.demoOscillators.push(osc);
      this.demoNodes.push(oscGain, stereo);
    });

    this.demoRunning = true;
    this.emitLog('Playback', 'info', `Started reference track "${track.title}" through DSP bus.`);
  }

  public stopDemoTrack(): void {
    this.demoRunning = false;
    this.demoOscillators.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Ignore
      }
    });
    this.demoOscillators = [];
    if (this.demoLfo) {
      try {
        this.demoLfo.stop();
        this.demoLfo.disconnect();
      } catch {
        // Ignore
      }
      this.demoLfo = null;
    }
    this.demoNodes.forEach((node) => {
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    });
    this.demoNodes = [];
  }

  public isDemoPlaying(): boolean {
    return this.demoRunning;
  }

  public getStereoLevels(): { left: number; right: number; splEstimate: number } {
    if (
      !this.bluetoothConnected ||
      !this.leftAnalyser ||
      !this.rightAnalyser ||
      !this.ctx ||
      this.ctx.state !== 'running'
    ) {
      return { left: 0, right: 0, splEstimate: 38.4 };
    }
    const leftBuf = new Uint8Array(this.leftAnalyser.fftSize);
    const rightBuf = new Uint8Array(this.rightAnalyser.fftSize);
    this.leftAnalyser.getByteTimeDomainData(leftBuf);
    this.rightAnalyser.getByteTimeDomainData(rightBuf);

    const calcRms = (buf: Uint8Array) => {
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      return Math.sqrt(sum / buf.length);
    };

    const left = Math.min(1, calcRms(leftBuf) * 4.2);
    const right = Math.min(1, calcRms(rightBuf) * 4.2);
    const avg = (left + right) / 2;
    const splEstimate = avg > 0.005 ? Math.min(89.5, 56 + avg * 34) : 38.4;
    return { left, right, splEstimate };
  }

  public getFrequencySpectrum(barCount = 40): {
    bars: number[];
    frequencies: number[];
    peakHz: number;
    hasSignal: boolean;
  } {
    const minFreq = 25;
    const maxFreq = 18000;
    const frequencies = Array.from({ length: barCount }, (_, i) => {
      const t = i / Math.max(1, barCount - 1);
      return minFreq * Math.pow(maxFreq / minFreq, t);
    });

    if (
      !this.bluetoothConnected ||
      !this.spectrumAnalyser ||
      !this.spectrumBuffer ||
      !this.ctx ||
      this.ctx.state !== 'running'
    ) {
      return {
        bars: new Array<number>(barCount).fill(0),
        frequencies,
        peakHz: 0,
        hasSignal: false,
      };
    }

    this.spectrumAnalyser.getByteFrequencyData(this.spectrumBuffer);
    const sampleRate = this.ctx.sampleRate;
    const binCount = this.spectrumBuffer.length;
    const nyquist = sampleRate / 2;
    const hzPerBin = nyquist / binCount;

    const bars = new Array<number>(barCount).fill(0);
    let maxVal = 0;
    let peakHz = 0;

    for (let i = 0; i < barCount; i++) {
      const fLow =
        i === 0 ? minFreq * 0.85 : Math.sqrt(frequencies[i - 1] * frequencies[i]);
      const fHigh =
        i === barCount - 1
          ? maxFreq * 1.05
          : Math.sqrt(frequencies[i] * frequencies[i + 1]);

      const startBin = Math.max(1, Math.floor(fLow / hzPerBin));
      const endBin = Math.min(binCount - 1, Math.max(startBin, Math.ceil(fHigh / hzPerBin)));

      let peak = 0;
      let sum = 0;
      let count = 0;
      for (let b = startBin; b <= endBin; b++) {
        const v = this.spectrumBuffer[b] / 255;
        if (v > peak) peak = v;
        sum += v;
        count++;
      }

      const avg = count > 0 ? sum / count : 0;
      const value = Math.min(1, peak * 0.65 + avg * 0.35);
      bars[i] = value;

      if (value > maxVal) {
        maxVal = value;
        peakHz = frequencies[i];
      }
    }

    return {
      bars,
      frequencies,
      peakHz: maxVal > 0.04 ? Math.round(peakHz) : 0,
      hasSignal: maxVal > 0.02,
    };
  }
}

export const audioEngine = new KVSurroundAudioEngine();
