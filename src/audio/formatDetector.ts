import {
  AudioFormatId,
  CodecCapabilityItem,
  DetectedSourceFormat,
} from '../types/surround';

export interface FeasibilityItem {
  category: 'software_only' | 'requires_hardware' | 'restricted_unreliable';
  title: string;
  detail: string;
  mitigation: string;
}

export const TECHNICAL_FEASIBILITY_MATRIX: FeasibilityItem[] = [
  {
    category: 'software_only',
    title: 'Multi-Channel DSP Matrix, 6-Mode Stereo Upmixer & 5-Band EQ',
    detail:
      'Real-time Mid/Side matrixing, dialogue center extraction, Haas surround decorrelation, crossover bass management, soft-clipping limiter, and per-channel gain/delay trims run reliably on Android (Oboe/AAudio/AudioTrack) and Web Audio API.',
    mitigation: 'Active now in both Web Audio DSP and Android SurroundMatrixDecoder.',
  },
  {
    category: 'software_only',
    title: 'Local Audio/Video Playback & Multichannel PCM/FLAC/WAV Decoding',
    detail:
      'Playing user-selected local audio/video files and standard HTTP/HTTPS media streams with genuine channel extraction works reliably via MediaExtractor/MediaCodec, FFmpeg (LGPL build), and browser HTMLMediaElement.',
    mitigation: 'Supported directly via the Local Media & URL Source loader.',
  },
  {
    category: 'software_only',
    title: 'Optional Music Vocal & Instrument Stem Separation (Real-Time DSP / On-Device ML)',
    detail:
      'Real-time frequency + Mid/Side stem separation runs immediately at low latency. Higher-isolation neural separation (Demucs / Spleeter / ONNX) can run offline or on flagship NPUs, with automatic fallback to DSP/conventional upmixing on constrained CPUs.',
    mitigation: 'Real-time 11-stem DSP filterbank active with automatic fallback disclosure.',
  },
  {
    category: 'requires_hardware',
    title: 'True Discrete 5.1 / 7.1 Wireless Transmission to 4–8 Independent Bluetooth Speakers',
    detail:
      'Standard Android Bluetooth A2DP stacks stream stereo (2.0) to 1 active sink (or 2 mirrored sinks on vendor Dual Audio). Sending 6–8 independent discrete channels to unrelated BT speakers requires LE Audio Multi-Stream / Auracast hardware, an external USB-C multichannel DAC + multi-BT transmitter hub, or Wi-Fi/WISA synchronized endpoints.',
    mitigation: 'Select USB-C Discrete DAC, Multi-BT Auracast, or Wi-Fi RTSP Bridge in Devices.',
  },
  {
    category: 'requires_hardware',
    title: 'Native Dolby Digital (AC-3 / E-AC-3), TrueHD, Atmos & DTS / DTS:X Decoding',
    detail:
      'Dolby and DTS codecs are proprietary and require commercial licensing or device OEM-certified hardware/platform decoders (Android MediaCodec / HDMI eARC passthrough / Spatializer API). An uncertified app cannot legally claim Dolby or DTS certification.',
    mitigation: 'Format Inspector probes actual platform codecs and offers honest PCM/upmix fallbacks.',
  },
  {
    category: 'requires_hardware',
    title: 'Sub-5ms Phase-Locked Multi-Speaker Wireless Synchronization',
    detail:
      'Independent consumer Bluetooth speakers each maintain separate crystal clocks and varying internal DSP buffers (35–220 ms), causing inter-speaker latency offset and gradual clock drift.',
    mitigation: 'Per-speaker alignment buffer delay compensation (maxLatency − spkLatency) + manual ms trim minimizes audible echo.',
  },
  {
    category: 'restricted_unreliable',
    title: 'Intercepting Audio from DRM Streaming Apps (Netflix, Prime Video, YouTube, Disney+)',
    detail:
      'Android blocks AudioPlaybackCapture from apps that set allowAudioPlaybackCapture="false" or use Widevine DRM hardware audio pipelines. Browsers also enforce CORS/EME media isolation.',
    mitigation: 'Use local files, DRM-free streams, or external USB/optical audio input instead of unauthorized capture.',
  },
  {
    category: 'restricted_unreliable',
    title: 'Guaranteed True Native Dolby Atmos Object Rendering Over Classic A2DP Bluetooth',
    detail:
      'Classic A2DP carries 2-channel compressed audio (SBC/AAC/aptX/LDAC) and cannot transmit discrete Atmos object metadata or 12 discrete height channels natively.',
    mitigation: 'Clearly labeled Virtual 3D Spatial Processing is offered when native Atmos/height hardware is absent.',
  },
];

interface CodecProbeSpec {
  id: AudioFormatId;
  name: string;
  family: 'PCM' | 'Dolby' | 'DTS';
  mimeCandidates: string[];
  licenseNote: string;
  fallbackSuggestion: string;
}

const CODEC_PROBE_SPECS: CodecProbeSpec[] = [
  {
    id: 'stereo_pcm',
    name: 'Linear PCM / Stereo (2.0)',
    family: 'PCM',
    mimeCandidates: ['audio/wav; codecs="1"', 'audio/mp4; codecs="mp4a.40.2"', 'audio/mpeg'],
    licenseNote: 'Open standard — native browser & Android AudioTrack support.',
    fallbackSuggestion: 'Use 6-Mode Stereo-to-Surround Upmixer or Original Stereo.',
  },
  {
    id: 'multichannel_pcm',
    name: 'Multichannel PCM / FLAC (5.1 / 7.1)',
    family: 'PCM',
    mimeCandidates: ['audio/flac', 'audio/ogg; codecs="opus"', 'audio/wav; codecs="1"'],
    licenseNote: 'Open lossless/multichannel format — preserves original discrete channel mapping.',
    fallbackSuggestion: 'Downmixes gracefully to active connected speaker layout.',
  },
  {
    id: 'dolby_digital',
    name: 'Dolby Digital (AC-3 5.1)',
    family: 'Dolby',
    mimeCandidates: ['audio/mp4; codecs="ac-3"', 'audio/ac3'],
    licenseNote: 'Proprietary Dolby codec — requires OS/OEM hardware decoder or commercial license.',
    fallbackSuggestion: 'Convert/decode to Multichannel PCM or use Movie Surround upmixing.',
  },
  {
    id: 'dolby_digital_plus',
    name: 'Dolby Digital Plus (E-AC-3)',
    family: 'Dolby',
    mimeCandidates: ['audio/mp4; codecs="ec-3"', 'audio/eac3'],
    licenseNote: 'Proprietary Dolby codec — supported only where device OS/browser exposes E-AC-3.',
    fallbackSuggestion: 'Decode to PCM on host or apply Movie Surround matrix.',
  },
  {
    id: 'dolby_truehd',
    name: 'Dolby TrueHD (Lossless)',
    family: 'Dolby',
    mimeCandidates: ['audio/mp4; codecs="mlpa"', 'audio/truehd'],
    licenseNote: 'Requires licensed TrueHD decoder or HDMI eARC passthrough hardware.',
    fallbackSuggestion: 'Remux/transcode to 24-bit Multichannel FLAC or PCM.',
  },
  {
    id: 'dolby_atmos',
    name: 'Dolby Atmos (Object / Height)',
    family: 'Dolby',
    mimeCandidates: ['audio/mp4; codecs="ec-3"', 'audio/eac3-joc'],
    licenseNote:
      'Native Atmos object decoding requires certified Dolby Atmos decoder + Android Spatializer / eARC. Not Dolby-certified by this app.',
    fallbackSuggestion:
      'Use Virtual 3D Mode (clearly distinguished from native Atmos) or height-to-bed downmix.',
  },
  {
    id: 'dts_digital',
    name: 'DTS Digital Surround (5.1)',
    family: 'DTS',
    mimeCandidates: ['audio/mp4; codecs="dtsc"', 'audio/vnd.dts'],
    licenseNote: 'Proprietary DTS codec — requires licensed DTS decoder or device passthrough.',
    fallbackSuggestion: 'Convert track to Multichannel FLAC/PCM or enable Movie Surround upmix.',
  },
  {
    id: 'dts_es',
    name: 'DTS-ES (6.1 Matrix / Discrete)',
    family: 'DTS',
    mimeCandidates: ['audio/mp4; codecs="dtsc"', 'audio/vnd.dts'],
    licenseNote: 'Proprietary DTS extension — requires licensed decoder; not DTS-certified.',
    fallbackSuggestion: 'Transcode to 5.1/7.1 PCM or use Full Speaker Mode.',
  },
  {
    id: 'dts_96_24',
    name: 'DTS 96/24',
    family: 'DTS',
    mimeCandidates: ['audio/mp4; codecs="dtsc"', 'audio/vnd.dts'],
    licenseNote: 'Proprietary 96kHz/24-bit DTS format — requires licensed DTS decoder.',
    fallbackSuggestion: 'Use 96kHz/24-bit FLAC/WAV lossless source instead.',
  },
  {
    id: 'dts_hd_hr',
    name: 'DTS-HD High Resolution Audio',
    family: 'DTS',
    mimeCandidates: ['audio/mp4; codecs="dtsh"', 'audio/vnd.dts.hd'],
    licenseNote: 'Proprietary DTS-HD codec — requires licensed decoder or HDMI passthrough.',
    fallbackSuggestion: 'Decode to Multichannel PCM offline or play stereo core + upmix.',
  },
  {
    id: 'dts_hd_ma',
    name: 'DTS-HD Master Audio (Lossless)',
    family: 'DTS',
    mimeCandidates: ['audio/mp4; codecs="dtsl"', 'audio/vnd.dts.hd'],
    licenseNote: 'Requires licensed lossless DTS-HD MA decoder or AV receiver bitstream passthrough.',
    fallbackSuggestion: 'Convert to lossless Multichannel FLAC (5.1/7.1) for bit-accurate channel separation.',
  },
  {
    id: 'dts_x',
    name: 'DTS:X (Object-Based 3D)',
    family: 'DTS',
    mimeCandidates: ['audio/mp4; codecs="dtsx"', 'audio/vnd.dts.uhd'],
    licenseNote: 'Proprietary DTS:X object renderer — requires official DTS:X license & compatible hardware.',
    fallbackSuggestion: 'Use Virtual 3D Mode or discrete bed channel mapping without claiming native DTS:X.',
  },
];

export async function probeRuntimeCodecCapabilities(): Promise<CodecCapabilityItem[]> {
  const probeAudio =
    typeof document !== 'undefined' ? document.createElement('audio') : null;
  const mediaCap =
    typeof navigator !== 'undefined' && 'mediaCapabilities' in navigator
      ? navigator.mediaCapabilities
      : null;

  const results: CodecCapabilityItem[] = [];

  for (const spec of CODEC_PROBE_SPECS) {
    let canPlay = false;

    if (probeAudio) {
      for (const mime of spec.mimeCandidates) {
        const res = probeAudio.canPlayType(mime);
        if (res === 'probably' || res === 'maybe') {
          canPlay = true;
          break;
        }
      }
    }

    if (!canPlay && mediaCap && typeof mediaCap.decodingInfo === 'function') {
      for (const mime of spec.mimeCandidates) {
        try {
          const info = await mediaCap.decodingInfo({
            type: 'file',
            audio: {
              contentType: mime,
              channels: spec.id === 'stereo_pcm' ? '2' : '6',
              samplerate: 48000,
            },
          });
          if (info.supported) {
            canPlay = true;
            break;
          }
        } catch {
          // Ignore unsupported MIME query errors
        }
      }
    }

    // Never falsely claim full native Dolby Atmos object rendering in a standard web browser
    if (spec.id === 'dolby_atmos') {
      results.push({
        id: spec.id,
        name: spec.name,
        family: spec.family,
        status: canPlay ? 'passthrough_only' : 'unsupported_license_required',
        detail: canPlay
          ? 'Host reports E-AC-3 container playback only; native Atmos object/height rendering requires certified platform Spatializer or HDMI eARC hardware.'
          : spec.licenseNote,
        fallbackSuggestion: spec.fallbackSuggestion,
      });
      continue;
    }

    if (canPlay) {
      results.push({
        id: spec.id,
        name: spec.name,
        family: spec.family,
        status: 'supported',
        detail:
          spec.family === 'PCM'
            ? 'Natively supported by current audio runtime.'
            : 'Host OS/browser reports platform decoder availability (non-certified passthrough/decode).',
        fallbackSuggestion: spec.fallbackSuggestion,
      });
    } else {
      results.push({
        id: spec.id,
        name: spec.name,
        family: spec.family,
        status: 'unsupported_license_required',
        detail: spec.licenseNote,
        fallbackSuggestion: spec.fallbackSuggestion,
      });
    }
  }

  return results;
}

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length && offset + i < view.byteLength; i++) {
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

/**
 * Inspects actual binary file headers (RIFF/WAV, FLAC STREAMINFO, AC-3 0x0B77,
 * DTS 0x7FFE8001, MP4/MKV boxes) plus extension/MIME to classify audio format honestly.
 */
export async function detectFileAudioFormat(
  file: File,
  capabilities: CodecCapabilityItem[]
): Promise<DetectedSourceFormat> {
  const lowerName = file.name.toLowerCase();
  const ext = lowerName.includes('.') ? lowerName.slice(lowerName.lastIndexOf('.') + 1) : '';
  const slice = file.slice(0, Math.min(file.size, 65536));
  const buffer = await slice.arrayBuffer();
  const view = new DataView(buffer);

  let formatId: AudioFormatId = 'stereo_pcm';
  let label = 'Stereo Audio (2.0)';
  let channelCount = 2;
  let sampleRateHz = 48000;
  let hasHeightMetadata = false;

  // 1. RIFF / WAV header inspection (exact channel count & sample rate)
  if (buffer.byteLength >= 44 && readAscii(view, 0, 4) === 'RIFF' && readAscii(view, 8, 4) === 'WAVE') {
    let offset = 12;
    while (offset + 8 <= view.byteLength) {
      const chunkId = readAscii(view, offset, 4);
      const chunkSize = view.getUint32(offset + 4, true);
      if (chunkId === 'fmt ' && offset + 24 <= view.byteLength) {
        channelCount = view.getUint16(offset + 10, true);
        sampleRateHz = view.getUint32(offset + 12, true);
        break;
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }
    if (channelCount > 2) {
      formatId = 'multichannel_pcm';
      label = `Multichannel WAV PCM (${channelCount} ch · ${(sampleRateHz / 1000).toFixed(1)} kHz)`;
    } else {
      formatId = 'stereo_pcm';
      label = `Stereo WAV PCM (${channelCount} ch · ${(sampleRateHz / 1000).toFixed(1)} kHz)`;
    }
  }
  // 2. FLAC STREAMINFO header inspection
  else if (buffer.byteLength >= 42 && readAscii(view, 0, 4) === 'fLaC') {
    // Bytes 18..20 hold 20-bit sampleRate, 3-bit (channels - 1), 5-bit (bps - 1)
    const b18 = view.getUint8(18);
    const b19 = view.getUint8(19);
    const b20 = view.getUint8(20);
    sampleRateHz = (b18 << 12) | (b19 << 4) | (b20 >> 4);
    channelCount = ((b20 >> 1) & 0x07) + 1;
    if (channelCount > 2) {
      formatId = 'multichannel_pcm';
      label = `Multichannel FLAC (${channelCount} ch · ${(sampleRateHz / 1000).toFixed(1)} kHz)`;
    } else {
      formatId = 'stereo_pcm';
      label = `Lossless Stereo FLAC (2.0 · ${(sampleRateHz / 1000).toFixed(1)} kHz)`;
    }
  }
  // 3. Raw AC-3 / E-AC-3 syncword (0x0B77) or extension
  else if (
    (buffer.byteLength >= 6 && view.getUint16(0, false) === 0x0b77) ||
    ext === 'ac3' ||
    ext === 'eac3' ||
    ext === 'ec3'
  ) {
    const bsid = buffer.byteLength >= 6 ? (view.getUint8(5) >> 3) & 0x1f : 0;
    if (ext === 'eac3' || ext === 'ec3' || bsid > 10) {
      formatId = lowerName.includes('atmos') ? 'dolby_atmos' : 'dolby_digital_plus';
      label =
        formatId === 'dolby_atmos'
          ? 'Dolby Digital Plus with Atmos (E-AC-3 JOC)'
          : 'Dolby Digital Plus (E-AC-3 5.1/7.1)';
      channelCount = formatId === 'dolby_atmos' ? 8 : 6;
      hasHeightMetadata = formatId === 'dolby_atmos';
    } else {
      formatId = 'dolby_digital';
      label = 'Dolby Digital (AC-3 5.1)';
      channelCount = 6;
    }
  }
  // 4. Raw DTS syncword (0x7FFE8001) or extension
  else if (
    (buffer.byteLength >= 4 && view.getUint32(0, false) === 0x7ffe8001) ||
    ext === 'dts' ||
    ext === 'dtshd' ||
    ext === 'dtsma'
  ) {
    if (lowerName.includes('dtsx') || lowerName.includes('dts-x')) {
      formatId = 'dts_x';
      label = 'DTS:X Object Audio';
      channelCount = 8;
      hasHeightMetadata = true;
    } else if (ext === 'dtsma' || lowerName.includes('ma') || lowerName.includes('master')) {
      formatId = 'dts_hd_ma';
      label = 'DTS-HD Master Audio (Lossless)';
      channelCount = 8;
    } else if (ext === 'dtshd' || lowerName.includes('hd')) {
      formatId = 'dts_hd_hr';
      label = 'DTS-HD High Resolution Audio';
      channelCount = 6;
    } else if (lowerName.includes('96')) {
      formatId = 'dts_96_24';
      label = 'DTS 96/24';
      channelCount = 6;
      sampleRateHz = 96000;
    } else if (lowerName.includes('es')) {
      formatId = 'dts_es';
      label = 'DTS-ES (6.1)';
      channelCount = 6;
    } else {
      formatId = 'dts_digital';
      label = 'DTS Digital Surround (5.1)';
      channelCount = 6;
    }
  }
  // 5. TrueHD / MLP extension or filename marker
  else if (ext === 'thd' || ext === 'truehd' || lowerName.includes('truehd')) {
    formatId = lowerName.includes('atmos') ? 'dolby_atmos' : 'dolby_truehd';
    label =
      formatId === 'dolby_atmos'
        ? 'Dolby TrueHD with Atmos'
        : 'Dolby TrueHD (Lossless Multichannel)';
    channelCount = 8;
    hasHeightMetadata = formatId === 'dolby_atmos';
  }
  // 6. MP4 / MKV / WebM container box scan for ac-3 / ec-3 / dtsc / dtsx hints
  else {
    const asciiScan = readAscii(view, 0, Math.min(view.byteLength, 16384));
    if (asciiScan.includes('ec-3') || asciiScan.includes('A_EAC3')) {
      formatId = lowerName.includes('atmos') ? 'dolby_atmos' : 'dolby_digital_plus';
      label =
        formatId === 'dolby_atmos'
          ? 'Container E-AC-3 / Atmos Track'
          : 'Container Dolby Digital Plus (E-AC-3)';
      channelCount = 6;
      hasHeightMetadata = formatId === 'dolby_atmos';
    } else if (asciiScan.includes('ac-3') || asciiScan.includes('A_AC3')) {
      formatId = 'dolby_digital';
      label = 'Container Dolby Digital (AC-3 5.1)';
      channelCount = 6;
    } else if (asciiScan.includes('A_TRUEHD') || asciiScan.includes('mlpa')) {
      formatId = 'dolby_truehd';
      label = 'Container Dolby TrueHD';
      channelCount = 8;
    } else if (asciiScan.includes('A_DTS') || asciiScan.includes('dtsc') || asciiScan.includes('dtsh')) {
      formatId = lowerName.includes('dtsx') ? 'dts_x' : 'dts_digital';
      label = formatId === 'dts_x' ? 'Container DTS:X Track' : 'Container DTS Surround Track';
      channelCount = 6;
    } else {
      formatId = 'stereo_pcm';
      const isVideo = file.type.startsWith('video/') || ['mp4', 'mkv', 'webm', 'mov'].includes(ext);
      label = isVideo
        ? `Local Video Audio (${ext.toUpperCase() || 'MP4'} · Stereo 2.0)`
        : `Stereo Audio (${ext.toUpperCase() || 'PCM'} · 2.0)`;
    }
  }

  const cap = capabilities.find((c) => c.id === formatId);
  const supportStatus = cap?.status ?? 'supported';
  const isNativeMultichannel = channelCount > 2;
  const warningMessage =
    supportStatus === 'unsupported_license_required'
      ? `${label} cannot be natively decoded in this runtime (${cap?.detail ?? 'codec license/hardware decoder unavailable'}). Use PCM/FLAC transcode or Stereo-to-Surround fallback.`
      : supportStatus === 'passthrough_only'
      ? `${label} detected. Native Atmos object decoding is not certified here — using compatible downmix / Virtual 3D spatial processing.`
      : undefined;

  return {
    formatId,
    label,
    channelCount,
    sampleRateHz,
    isNativeMultichannel,
    hasHeightMetadata,
    supportStatus,
    warningMessage,
    recommendedFallback: cap?.fallbackSuggestion,
    sourceName: file.name,
  };
}

export function detectUrlAudioFormat(
  url: string,
  capabilities: CodecCapabilityItem[]
): DetectedSourceFormat {
  const lower = url.toLowerCase();
  let formatId: AudioFormatId = 'stereo_pcm';
  let label = 'Network Media Stream (Stereo 2.0)';
  let channelCount = 2;
  let hasHeightMetadata = false;

  if (lower.includes('.ac3')) {
    formatId = 'dolby_digital';
    label = 'Dolby Digital Stream (AC-3)';
    channelCount = 6;
  } else if (lower.includes('.eac3') || lower.includes('.ec3')) {
    formatId = lower.includes('atmos') ? 'dolby_atmos' : 'dolby_digital_plus';
    label = formatId === 'dolby_atmos' ? 'Dolby Digital Plus / Atmos Stream' : 'Dolby Digital Plus Stream';
    channelCount = 6;
    hasHeightMetadata = formatId === 'dolby_atmos';
  } else if (lower.includes('.dts')) {
    formatId = 'dts_digital';
    label = 'DTS Digital Surround Stream';
    channelCount = 6;
  } else if (lower.includes('.flac')) {
    formatId = 'stereo_pcm';
    label = 'Lossless FLAC Network Stream';
  } else if (lower.includes('.wav')) {
    formatId = 'stereo_pcm';
    label = 'Uncompressed WAV Stream';
  } else if (lower.includes('.mp4') || lower.includes('.webm') || lower.includes('.m3u8')) {
    formatId = 'stereo_pcm';
    label = 'Video / Media Stream (2.0 Audio Track)';
  }

  const cap = capabilities.find((c) => c.id === formatId);
  const supportStatus = cap?.status ?? 'supported';

  return {
    formatId,
    label,
    channelCount,
    sampleRateHz: 48000,
    isNativeMultichannel: channelCount > 2,
    hasHeightMetadata,
    supportStatus,
    warningMessage:
      supportStatus !== 'supported'
        ? `${label} requires platform codec support (${cap?.detail ?? 'not natively licensed'}). Compatible fallback will be applied if decoding fails.`
        : undefined,
    recommendedFallback: cap?.fallbackSuggestion,
    sourceName: url,
  };
}
