import { Music2, RotateCcw, Sparkles, Volume2, VolumeX, Info } from 'lucide-react';
import {
  ALL_CHANNEL_CODES,
  ALL_MUSIC_STEM_IDS,
  MUSIC_STEM_META,
  MusicStemId,
  SPEAKER_CHANNEL_META,
  SpeakerChannelCode,
  StemRoutingConfig,
} from '../types/surround';

interface StemSeparationPanelProps {
  enabled: boolean;
  stemRouting: Record<MusicStemId, StemRoutingConfig>;
  onToggleEnabled: (enabled: boolean) => void;
  onUpdateStem: (stemId: MusicStemId, patch: Partial<StemRoutingConfig>) => void;
  onApplyConcertPreset: () => void;
  onResetStems: () => void;
}

export function StemSeparationPanel({
  enabled,
  stemRouting,
  onToggleEnabled,
  onUpdateStem,
  onApplyConcertPreset,
  onResetStems,
}: StemSeparationPanelProps) {
  return (
    <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-4">
      {/* Header & Optional Mode Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#262a33] text-[#00e3fd] flex items-center justify-center shrink-0 mt-0.5">
            <Music2 className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-[#dfe2ee]">
                Optional Music Vocal &amp; Instrument Separation
              </h2>
              <span className="font-mono text-[11px] text-[#ffb68b]">
                {enabled ? '11-Stem Music Mode Active' : 'Standby (Default Movie/Surround Active)'}
              </span>
            </div>
            <p className="text-xs text-[#a8b2c3] mt-0.5">
              Optional music mixing mode — does not override default Dolby/DTS movie dialogue
              channel mapping unless enabled.
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Enable optional music stem separation"
          onClick={() => onToggleEnabled(!enabled)}
          className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full p-0.5 transition-colors ${
            enabled ? 'bg-[#00e3fd]' : 'bg-[#262a33]'
          }`}
        >
          <span
            className={`inline-block h-6 w-6 rounded-full bg-[#0a0e16] transition-transform ${
              enabled ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Preset & Fallback Info Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#0a0e16] border border-[#1c2028] rounded-xl p-3">
        <div className="flex items-start gap-2 text-xs text-[#a8b2c3] max-w-2xl">
          <Info className="w-4 h-4 text-[#00e3fd] shrink-0 mt-0.5" />
          <span>
            Uses a real-time 11-band Mid/Side &amp; frequency filterbank in Web Audio (zero server
            upload). On Android devices without on-device neural separation (Demucs/ONNX), this
            engine automatically falls back to DSP stem routing or standard stereo upmixing.
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onApplyConcertPreset}
            className="min-h-[34px] px-3 py-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff8a1f] text-[#0a0e16] font-mono text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Custom Stage Preset
          </button>
          <button
            type="button"
            onClick={onResetStems}
            className="min-h-[34px] px-3 py-1.5 rounded-lg bg-[#262a33] hover:bg-[#31353e] text-[#dfe2ee] font-mono text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* 11 Stem Routing Grid */}
      <div
        className={`grid grid-cols-1 md:grid-cols-2 gap-3 transition-opacity ${
          enabled ? 'opacity-100' : 'opacity-60'
        }`}
      >
        {ALL_MUSIC_STEM_IDS.map((stemId) => {
          const meta = MUSIC_STEM_META[stemId];
          const cfg = stemRouting[stemId];

          return (
            <div
              key={stemId}
              className="bg-[#0a0e16] border border-[#262a33] rounded-xl p-3.5 flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-xs font-bold text-[#dfe2ee] block truncate">
                    {meta.label}
                  </span>
                  <span className="font-mono text-[10px] text-[#768092] block truncate">
                    {meta.freqBand}
                  </span>
                </div>

                {/* Target Speaker Channel Dropdown */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <select
                    aria-label={`Assign speaker channel for ${meta.label}`}
                    value={cfg.targetChannel}
                    onChange={(e) =>
                      onUpdateStem(stemId, {
                        targetChannel: e.target.value as SpeakerChannelCode,
                      })
                    }
                    className="h-8 px-2 rounded-lg bg-[#181c24] border border-[#31353e] font-mono text-[11px] font-bold text-[#00e3fd] focus:outline-none focus:border-[#00e3fd] cursor-pointer"
                  >
                    {ALL_CHANNEL_CODES.map((ch) => (
                      <option key={ch} value={ch}>
                        → {SPEAKER_CHANNEL_META[ch].shortLabel}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    aria-label={`Solo ${meta.label}`}
                    onClick={() => onUpdateStem(stemId, { solo: !cfg.solo })}
                    className={`w-7 h-8 rounded-lg font-mono text-[10px] font-bold cursor-pointer transition-colors ${
                      cfg.solo
                        ? 'bg-[#ff7a00] text-[#0a0e16]'
                        : 'bg-[#181c24] hover:bg-[#262a33] text-[#a8b2c3]'
                    }`}
                  >
                    S
                  </button>

                  <button
                    type="button"
                    aria-label={`Mute ${meta.label}`}
                    onClick={() => onUpdateStem(stemId, { muted: !cfg.muted })}
                    className={`w-7 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                      cfg.muted
                        ? 'bg-[#ff5252] text-[#0a0e16]'
                        : 'bg-[#181c24] hover:bg-[#262a33] text-[#a8b2c3]'
                    }`}
                  >
                    {cfg.muted ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="range"
                  aria-label={`${meta.label} gain in decibels`}
                  min={-18}
                  max={12}
                  step={0.5}
                  value={cfg.gainDb}
                  onChange={(e) =>
                    onUpdateStem(stemId, { gainDb: parseFloat(e.target.value) })
                  }
                  className="flex-1 h-1.5 bg-[#1c2028] rounded-lg kv-slider kv-slider-cyan"
                />
                <span className="font-mono text-[11px] font-bold text-[#ffb68b] tabular-nums w-14 text-right shrink-0">
                  {cfg.gainDb > 0 ? '+' : ''}
                  {cfg.gainDb.toFixed(1)} dB
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
