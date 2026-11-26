import React, { useEffect, useRef, useState } from 'react';
import {
  FileAudio,
  Film,
  Globe,
  Mic,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Play,
  Pause,
  Info,
  Sparkles,
  Bluetooth,
} from 'lucide-react';
import {
  ActiveTopologySummary,
  CodecCapabilityItem,
  DetectedSourceFormat,
  StereoUpmixMode,
  TabRoute,
} from '../types/surround';
import { audioEngine } from '../audio/audioEngine';
import { detectFileAudioFormat, detectUrlAudioFormat } from '../audio/formatDetector';

interface SourceAndFormatPanelProps {
  topology: ActiveTopologySummary;
  detectedFormat: DetectedSourceFormat;
  codecCapabilities: CodecCapabilityItem[];
  stereoUpmixMode: StereoUpmixMode;
  externalInputActive: boolean;
  onDetectedFormat: (fmt: DetectedSourceFormat) => void;
  onSelectUpmixMode: (mode: StereoUpmixMode) => void;
  onToggleExternalInput: () => void;
  onNavigate: (tab: TabRoute) => void;
  onShowToast: (msg: string) => void;
}

export function SourceAndFormatPanel({
  topology,
  detectedFormat,
  codecCapabilities,
  stereoUpmixMode,
  externalInputActive,
  onDetectedFormat,
  onSelectUpmixMode,
  onToggleExternalInput,
  onNavigate,
  onShowToast,
}: SourceAndFormatPanelProps) {
  const hasBluetoothConnected = topology.connectedSpeakerCount > 0;
  const hasHeightSpeakers = topology.heightCount > 0;

  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const videoFileInputRef = useRef<HTMLInputElement | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  const [mediaUrlInput, setMediaUrlInput] = useState('');
  const [loadedKind, setLoadedKind] = useState<'none' | 'audio' | 'video'>('none');
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [loadedTitle, setLoadedTitle] = useState<string>('');
  const [isMediaPlaying, setIsMediaPlaying] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [codecFilter, setCodecFilter] = useState<'ALL' | 'Dolby' | 'DTS' | 'PCM'>('ALL');

  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!hasBluetoothConnected) {
      audioElRef.current?.pause();
      videoElRef.current?.pause();
      setIsMediaPlaying(false);
    }
  }, [hasBluetoothConnected]);

  const handleFileSelected = async (
    event: React.ChangeEvent<HTMLInputElement>,
    kind: 'audio' | 'video'
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setPlaybackError(null);
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;

    const detected = await detectFileAudioFormat(file, codecCapabilities);
    onDetectedFormat(detected);
    audioEngine.emitLog(
      'Format Detect',
      detected.supportStatus === 'supported' ? 'info' : 'warn',
      `Detected ${detected.label} (${detected.channelCount} ch) from "${file.name}".`
    );

    setLoadedKind(kind);
    setLoadedSrc(url);
    setLoadedTitle(file.name);
    setIsMediaPlaying(false);

    if (detected.warningMessage) {
      onShowToast(`Format notice: ${detected.label} — check Codec Inspector below`);
    } else {
      onShowToast(`Loaded ${file.name} (${detected.label})`);
    }
  };

  const handleLoadUrl = () => {
    const trimmed = mediaUrlInput.trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed)) {
      setPlaybackError('Enter a valid direct http:// or https:// audio/video media URL.');
      return;
    }
    setPlaybackError(null);
    const isVideo = /\.(mp4|webm|mkv|mov)(\?|$)/i.test(trimmed);
    const detected = detectUrlAudioFormat(trimmed, codecCapabilities);
    onDetectedFormat(detected);
    audioEngine.emitLog('Media URL', 'info', `Loaded stream URL (${detected.label}).`);
    setLoadedKind(isVideo ? 'video' : 'audio');
    setLoadedSrc(trimmed);
    setLoadedTitle(trimmed.split('/').pop()?.split('?')[0] || trimmed);
    setIsMediaPlaying(false);
  };

  const handleToggleLoadedPlayback = async () => {
    if (!hasBluetoothConnected) {
      onShowToast('Connect a Bluetooth device first — phone speaker playback is disabled');
      return;
    }
    const el = loadedKind === 'video' ? videoElRef.current : audioElRef.current;
    if (!el) return;

    try {
      audioEngine.attachMediaElement(
        el,
        loadedKind === 'video' ? 'local_video' : 'local_audio'
      );
      if (el.paused) {
        await el.play();
        setIsMediaPlaying(true);
        setPlaybackError(null);
      } else {
        el.pause();
        setIsMediaPlaying(false);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Browser cannot decode this codec natively. Convert to PCM/FLAC or use a supported container.';
      setPlaybackError(msg);
      audioEngine.emitLog('Decoder', 'error', msg);
    }
  };

  const filteredCodecs = codecCapabilities.filter((c) =>
    codecFilter === 'ALL' ? true : c.family === codecFilter
  );

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Real Audio & Video Source Loader */}
      <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#dfe2ee]">
              Media Sources &amp; Live Input Engine
            </h2>
            <p className="text-xs text-[#a8b2c3] mt-0.5">
              Play local audio/video files, direct media URLs, or external line-in / USB audio
              through the live DSP pipeline.
            </p>
          </div>
          <span className="font-mono text-xs text-[#00e3fd]">
            {hasBluetoothConnected ? 'Bluetooth Output Ready' : 'BT Output Locked'}
          </span>
        </div>

        {/* Hidden file pickers */}
        <input
          ref={audioFileInputRef}
          type="file"
          accept="audio/*,.flac,.wav,.mp3,.ogg,.m4a,.aac,.ac3,.eac3,.dts"
          onChange={(e) => handleFileSelected(e, 'audio')}
          className="hidden"
        />
        <input
          ref={videoFileInputRef}
          type="file"
          accept="video/*,.mp4,.mkv,.webm,.mov"
          onChange={(e) => handleFileSelected(e, 'video')}
          className="hidden"
        />

        {/* Source Action Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => audioFileInputRef.current?.click()}
            className="min-h-[56px] p-3.5 rounded-xl bg-[#0a0e16] hover:bg-[#1c2028] border border-[#262a33] flex items-center gap-3 text-left transition-colors cursor-pointer"
          >
            <div className="w-9 h-9 rounded-lg bg-[#262a33] text-[#00e3fd] flex items-center justify-center shrink-0">
              <FileAudio className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="text-xs font-bold text-[#dfe2ee] block truncate">
                Local Audio File
              </span>
              <span className="font-mono text-[10px] text-[#a8b2c3] block truncate">
                WAV · FLAC · MP3 · AC-3 · DTS
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => videoFileInputRef.current?.click()}
            className="min-h-[56px] p-3.5 rounded-xl bg-[#0a0e16] hover:bg-[#1c2028] border border-[#262a33] flex items-center gap-3 text-left transition-colors cursor-pointer"
          >
            <div className="w-9 h-9 rounded-lg bg-[#262a33] text-[#ffb68b] flex items-center justify-center shrink-0">
              <Film className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="text-xs font-bold text-[#dfe2ee] block truncate">
                Local Video File
              </span>
              <span className="font-mono text-[10px] text-[#a8b2c3] block truncate">
                MP4 · MKV · WebM + Sync
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={onToggleExternalInput}
            className={`min-h-[56px] p-3.5 rounded-xl border flex items-center gap-3 text-left transition-colors cursor-pointer ${
              externalInputActive
                ? 'bg-[#262a33] border-[#00e3fd]/60'
                : 'bg-[#0a0e16] hover:bg-[#1c2028] border-[#262a33]'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                externalInputActive
                  ? 'bg-[#00e3fd] text-[#0a0e16]'
                  : 'bg-[#262a33] text-[#ff7a00]'
              }`}
            >
              <Mic className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="text-xs font-bold text-[#dfe2ee] block truncate">
                {externalInputActive ? 'Stop External Input' : 'External Audio Input'}
              </span>
              <span className="font-mono text-[10px] text-[#a8b2c3] block truncate">
                {externalInputActive ? 'USB / Line-In Live' : 'USB Interface / Line-In'}
              </span>
            </div>
          </button>
        </div>

        {/* Direct Media URL Bar */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1 relative">
            <Globe className="w-4 h-4 text-[#768092] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="url"
              value={mediaUrlInput}
              onChange={(e) => setMediaUrlInput(e.target.value)}
              placeholder="Direct media URL (https://.../track.flac or movie.mp4)"
              aria-label="Direct media stream URL"
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#0a0e16] border border-[#262a33] text-xs text-[#dfe2ee] placeholder:text-[#768092] focus:outline-none focus:border-[#00e3fd]"
            />
          </div>
          <button
            type="button"
            onClick={handleLoadUrl}
            className="min-h-[40px] px-4 rounded-xl bg-[#262a33] hover:bg-[#31353e] text-[#00e3fd] font-mono text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            Load Stream URL
          </button>
        </div>

        {/* Loaded Local Audio/Video Player */}
        {loadedSrc && (
          <div className="bg-[#0a0e16] border border-[#262a33] rounded-xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-xs font-bold text-[#dfe2ee] block truncate">
                  {loadedTitle}
                </span>
                <span className="font-mono text-[11px] text-[#00e3fd] block truncate">
                  {detectedFormat.label} · {detectedFormat.channelCount} ch ·{' '}
                  {(detectedFormat.sampleRateHz / 1000).toFixed(1)} kHz
                </span>
              </div>
              <button
                type="button"
                onClick={
                  hasBluetoothConnected
                    ? handleToggleLoadedPlayback
                    : () => onNavigate('devices')
                }
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg font-mono text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  hasBluetoothConnected
                    ? 'bg-[#ff7a00] hover:bg-[#ff8a1f] text-[#0a0e16]'
                    : 'bg-[#262a33] text-[#a8b2c3]'
                }`}
              >
                {!hasBluetoothConnected ? (
                  <>
                    <Bluetooth className="w-3.5 h-3.5" />
                    Connect BT
                  </>
                ) : isMediaPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    Play on BT
                  </>
                )}
              </button>
            </div>

            {loadedKind === 'video' ? (
              <video
                ref={videoElRef}
                src={loadedSrc}
                crossOrigin="anonymous"
                controls={hasBluetoothConnected}
                onPlay={() => {
                  if (!hasBluetoothConnected) {
                    videoElRef.current?.pause();
                    return;
                  }
                  audioEngine.attachMediaElement(videoElRef.current!, 'local_video');
                  setIsMediaPlaying(true);
                }}
                onPause={() => setIsMediaPlaying(false)}
                onError={() =>
                  setPlaybackError(
                    'This browser cannot decode the audio/video codec in this container natively. Convert to Multichannel FLAC/WAV or MP4 (AAC/PCM).'
                  )
                }
                className="w-full max-h-56 rounded-lg bg-black border border-[#1c2028]"
              />
            ) : (
              <audio
                ref={audioElRef}
                src={loadedSrc}
                crossOrigin="anonymous"
                controls={hasBluetoothConnected}
                onPlay={() => {
                  if (!hasBluetoothConnected) {
                    audioElRef.current?.pause();
                    return;
                  }
                  audioEngine.attachMediaElement(audioElRef.current!, 'local_audio');
                  setIsMediaPlaying(true);
                }}
                onPause={() => setIsMediaPlaying(false)}
                onError={() =>
                  setPlaybackError(
                    'Native browser decoder rejected this bitstream (e.g. raw AC-3 / DTS). Use a PCM/FLAC version or Android MediaCodec passthrough.'
                  )
                }
                className="w-full h-10"
              />
            )}

            {playbackError && (
              <div className="p-3 rounded-lg bg-[#262a33] border border-[#ff5252]/40 text-xs text-[#ffb4ab] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-[#ff5252] shrink-0 mt-0.5" />
                <span>{playbackError}</span>
              </div>
            )}
          </div>
        )}

        {/* Honest Android DRM / Third-Party Streaming App Notice */}
        <div className="p-3.5 rounded-xl bg-[#0a0e16] border border-[#1c2028] flex items-start gap-2.5 text-xs text-[#a8b2c3] leading-relaxed">
          <Info className="w-4 h-4 text-[#00e3fd] shrink-0 mt-0.5" />
          <p>
            <strong className="text-[#dfe2ee]">DRM &amp; Streaming App Limitation:</strong>{' '}
            Android blocks audio capture from DRM-protected apps (Netflix, Prime Video, Disney+,
            and restricted YouTube streams) when{' '}
            <span className="font-mono text-[#bdf4ff]">allowAudioPlaybackCapture</span> is disabled.
            This engine only processes user-loaded local files, DRM-free URLs, and permitted
            external audio inputs.
          </p>
        </div>
      </section>

      {/* 2. Source Format Detection & Atmos vs Virtual 3D Distinction */}
      <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#dfe2ee]">
              Format Inspector · Dolby, DTS &amp; Height Processing
            </h2>
            <p className="text-xs text-[#a8b2c3] mt-0.5">
              Real runtime codec probe — never claims Dolby or DTS certification without licensed
              decoders.
            </p>
          </div>
          <span className="font-mono text-xs font-bold text-[#ffb68b] tabular-nums">
            {detectedFormat.channelCount} ch · {(detectedFormat.sampleRateHz / 1000).toFixed(1)} kHz
          </span>
        </div>

        {/* Active Detected Format Banner */}
        <div className="bg-[#0a0e16] border border-[#262a33] rounded-xl p-4 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {detectedFormat.supportStatus === 'supported' ? (
                <CheckCircle2 className="w-4 h-4 text-[#00e676] shrink-0" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-[#ff7a00] shrink-0" />
              )}
              <span className="text-sm font-bold text-[#dfe2ee] truncate">
                {detectedFormat.label}
              </span>
            </div>
            <span className="font-mono text-[11px] text-[#00e3fd]">
              {detectedFormat.isNativeMultichannel
                ? 'Native Multichannel Mapping'
                : stereoUpmixMode === 'virtual_3d'
                ? 'Virtual 3D Spatial Processing (Not Native Atmos)'
                : 'Stereo Source + Upmix Matrix'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-[#a8b2c3]">
            <span>Source: {detectedFormat.sourceName}</span>
            <span className="text-[#31353e]" aria-hidden="true">·</span>
            <span>
              Height Channels:{' '}
              {hasHeightSpeakers
                ? `${topology.heightCount} Connected (${topology.coveredChannels
                    .filter((c) => ['TFL', 'TFR', 'TBL', 'TBR', 'OHL', 'OHR'].includes(c))
                    .join(', ')})`
                : 'None Connected (Compatible Downmix Active)'}
            </span>
          </div>

          {detectedFormat.warningMessage && (
            <div className="pt-2 border-t border-[#1c2028] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <p className="text-xs text-[#ffb68b] leading-relaxed">
                {detectedFormat.warningMessage}
              </p>
              <button
                type="button"
                onClick={() => onSelectUpmixMode('movie_surround')}
                className="px-3 py-1.5 rounded-lg bg-[#ff7a00] text-[#0a0e16] font-mono text-[11px] font-bold shrink-0 cursor-pointer whitespace-nowrap"
              >
                Apply Supported Upmix Fallback
              </button>
            </div>
          )}

          {!hasHeightSpeakers && (
            <div className="pt-2 border-t border-[#1c2028] flex flex-wrap items-center justify-between gap-2 text-xs text-[#a8b2c3]">
              <span>
                No overhead/height speakers connected (TFL/TFR/TBL/TBR/OHL/OHR). Height energy
                automatically downmixes to ear-level bed speakers, or enable Virtual 3D Mode.
              </span>
              <button
                type="button"
                onClick={() => onSelectUpmixMode('virtual_3d')}
                className="font-mono text-[11px] font-bold text-[#00e3fd] hover:underline flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Switch to Virtual 3D Mode
              </button>
            </div>
          )}
        </div>

        {/* Codec Family Filter */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="font-mono text-xs text-[#a8b2c3]">
            Runtime Codec Compatibility Matrix ({filteredCodecs.length} Formats)
          </span>
          <div className="flex items-center gap-1 bg-[#0a0e16] p-1 rounded-lg border border-[#262a33]">
            {(['ALL', 'Dolby', 'DTS', 'PCM'] as const).map((fam) => (
              <button
                key={fam}
                type="button"
                onClick={() => setCodecFilter(fam)}
                className={`px-2.5 py-1 rounded-md font-mono text-[11px] font-bold cursor-pointer transition-colors ${
                  codecFilter === fam
                    ? 'bg-[#ff7a00] text-[#0a0e16]'
                    : 'text-[#a8b2c3] hover:text-[#dfe2ee]'
                }`}
              >
                {fam}
              </button>
            ))}
          </div>
        </div>

        {/* Codec Rows */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {filteredCodecs.map((cap) => {
            const statusColor =
              cap.status === 'supported'
                ? 'text-[#00e676]'
                : cap.status === 'passthrough_only'
                ? 'text-[#ffb68b]'
                : 'text-[#ff5252]';
            const statusLabel =
              cap.status === 'supported'
                ? 'Supported'
                : cap.status === 'passthrough_only'
                ? 'Container / Downmix Only'
                : 'License / HW Decoder Required';

            return (
              <div
                key={cap.id}
                className="bg-[#0a0e16] border border-[#1c2028] rounded-xl p-3 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#dfe2ee] truncate">{cap.name}</span>
                  <span className={`font-mono text-[10px] font-bold shrink-0 ${statusColor}`}>
                    {statusLabel}
                  </span>
                </div>
                <p className="text-[11px] text-[#a8b2c3] leading-relaxed">{cap.detail}</p>
                <span className="font-mono text-[10px] text-[#768092]">
                  Fallback: {cap.fallbackSuggestion}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
