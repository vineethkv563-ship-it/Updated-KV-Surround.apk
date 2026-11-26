import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Bluetooth, Play } from 'lucide-react';
import { audioEngine } from '../audio/audioEngine';
import { EQ_BAND_FREQUENCIES } from '../types/surround';

interface AudioSpectrumVisualizerProps {
  hasBluetoothConnected: boolean;
  isPlaying: boolean;
  isMuted: boolean;
  isStandby: boolean;
  dspEnabled: boolean;
  crossoverHz: number;
  eqBands: [number, number, number, number, number];
  onTogglePlay: () => void;
  onConnectBluetooth: () => void;
}

type SpectrumDisplayMode = 'bars' | 'curve';

const BAR_COUNT = 42;
const MIN_FREQ = 25;
const MAX_FREQ = 18000;
const SVG_W = 560;
const SVG_H = 168;
const PAD_L = 32;
const PAD_R = 12;
const PAD_T = 14;
const PAD_B = 26;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

const FREQ_TICKS = [30, 60, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const DB_TICKS = [0, -18, -36, -54, -72];

function freqToX(freq: number): number {
  const clamped = Math.max(MIN_FREQ, Math.min(MAX_FREQ, freq));
  const norm = Math.log(clamped / MIN_FREQ) / Math.log(MAX_FREQ / MIN_FREQ);
  return PAD_L + norm * PLOT_W;
}

function formatFreqLabel(hz: number): string {
  if (hz >= 1000) {
    const k = hz / 1000;
    return Number.isInteger(k) ? `${k}k` : `${k.toFixed(1)}k`;
  }
  return `${hz}`;
}

export function AudioSpectrumVisualizer({
  hasBluetoothConnected,
  isPlaying,
  isMuted,
  isStandby,
  dspEnabled,
  crossoverHz,
  eqBands,
  onTogglePlay,
  onConnectBluetooth,
}: AudioSpectrumVisualizerProps) {
  const [displayMode, setDisplayMode] = useState<SpectrumDisplayMode>('bars');
  const [bars, setBars] = useState<number[]>(() => new Array<number>(BAR_COUNT).fill(0));
  const [peaks, setPeaks] = useState<number[]>(() => new Array<number>(BAR_COUNT).fill(0));
  const [peakHz, setPeakHz] = useState<number>(0);
  const [stereo, setStereo] = useState<{ left: number; right: number }>({ left: 0, right: 0 });
  const [hasSignal, setHasSignal] = useState<boolean>(false);

  const peaksRef = useRef<number[]>(new Array<number>(BAR_COUNT).fill(0));
  const rafRef = useRef<number | null>(null);

  const barFrequencies = useMemo(
    () =>
      Array.from({ length: BAR_COUNT }, (_, i) => {
        const t = i / (BAR_COUNT - 1);
        return MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, t);
      }),
    []
  );

  // Smooth 5-band EQ target response curve across the plot
  const eqCurvePath = useMemo(() => {
    const samples = 56;
    const pts: string[] = [];
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const f = MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, t);
      const logF = Math.log2(f);
      let gainDb = 0;

      if (dspEnabled) {
        EQ_BAND_FREQUENCIES.forEach((centerFreq, idx) => {
          const bandGain = eqBands[idx];
          if (bandGain === 0) return;
          const dist = logF - Math.log2(centerFreq);
          if (idx === 0) {
            // Low shelf at 60 Hz
            const weight = 1 / (1 + Math.exp(dist * 2.4));
            gainDb += bandGain * weight;
          } else if (idx === EQ_BAND_FREQUENCIES.length - 1) {
            // High shelf at 12 kHz
            const weight = 1 / (1 + Math.exp(-dist * 2.4));
            gainDb += bandGain * weight;
          } else {
            // Bell peaking filter
            gainDb += bandGain * Math.exp(-(dist * dist) / 0.85);
          }
        });
      }

      const clampedGain = Math.max(-14, Math.min(14, gainDb));
      // Center 0 dB EQ reference line at 42% height
      const y = PAD_T + PLOT_H * 0.42 - (clampedGain / 14) * (PLOT_H * 0.34);
      const x = PAD_L + t * PLOT_W;
      pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [dspEnabled, eqBands]);

  useEffect(() => {
    if (!hasBluetoothConnected) {
      const zeros = new Array<number>(BAR_COUNT).fill(0);
      peaksRef.current = zeros;
      setBars(zeros);
      setPeaks(zeros);
      setPeakHz(0);
      setHasSignal(false);
      setStereo({ left: 0, right: 0 });
      return;
    }

    let lastFrameTime = 0;

    const tick = (now: number) => {
      // Cap React commits to ~30 fps for silky visuals with minimal CPU overhead
      if (now - lastFrameTime >= 32) {
        lastFrameTime = now;
        const spec = audioEngine.getFrequencySpectrum(BAR_COUNT);
        const levels = audioEngine.getStereoLevels();
        const prevPeaks = peaksRef.current;
        const nextPeaks = new Array<number>(BAR_COUNT);

        for (let i = 0; i < BAR_COUNT; i++) {
          const v = spec.bars[i];
          nextPeaks[i] = v >= prevPeaks[i] ? v : Math.max(0, prevPeaks[i] - 0.018);
        }

        peaksRef.current = nextPeaks;
        setBars(spec.bars);
        setPeaks(nextPeaks);
        setPeakHz(spec.peakHz);
        setHasSignal(spec.hasSignal);
        setStereo({ left: levels.left, right: levels.right });
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [hasBluetoothConnected]);

  // Build smooth SVG polyline/area paths for Curve mode
  const { curveLinePath, curveAreaPath } = useMemo(() => {
    const baseY = PAD_T + PLOT_H;
    const coords = bars.map((val, i) => {
      const x = PAD_L + (i / (BAR_COUNT - 1)) * PLOT_W;
      const y = baseY - Math.max(0.01, val) * PLOT_H;
      return { x, y };
    });

    if (coords.length === 0) {
      return { curveLinePath: '', curveAreaPath: '' };
    }

    let line = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const midX = ((prev.x + curr.x) / 2).toFixed(1);
      const midY = ((prev.y + curr.y) / 2).toFixed(1);
      line += ` Q ${prev.x.toFixed(1)} ${prev.y.toFixed(1)} ${midX} ${midY}`;
    }
    const last = coords[coords.length - 1];
    line += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;

    const area = `${line} L ${last.x.toFixed(1)} ${baseY.toFixed(1)} L ${coords[0].x.toFixed(1)} ${baseY.toFixed(1)} Z`;
    return { curveLinePath: line, curveAreaPath: area };
  }, [bars]);

  const crossoverX = freqToX(crossoverHz);
  const slotWidth = PLOT_W / BAR_COUNT;
  const barWidth = Math.max(4, slotWidth - 3.2);

  return (
    <section
      aria-label="Real-Time Audio Frequency Spectrum Analyzer"
      className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-3.5"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity
            className={`w-4 h-4 ${
              hasSignal && !isMuted && !isStandby ? 'text-[#00e3fd]' : 'text-[#768092]'
            }`}
          />
          <h2 className="text-sm font-semibold tracking-wide text-[#dfe2ee]">
            Real-Time Output Spectrum
          </h2>
          <span className="font-mono text-[10px] text-[#768092] hidden sm:inline">
            2048-FFT RTA
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="font-mono text-[11px] tabular-nums text-[#ffb68b]">
            {!hasBluetoothConnected
              ? 'NO BLUETOOTH'
              : isStandby
              ? 'STANDBY'
              : isMuted
              ? 'MUTED'
              : peakHz > 0
              ? `Peak ${peakHz >= 1000 ? `${(peakHz / 1000).toFixed(2)} kHz` : `${peakHz} Hz`}`
              : 'Idle · -88 dBFS'}
          </span>

          {/* Bars / Curve Toggle */}
          <div
            role="group"
            aria-label="Spectrum visualization mode"
            className="flex items-center bg-[#0a0e16] border border-[#262a33] rounded-lg p-0.5"
          >
            {(['bars', 'curve'] as SpectrumDisplayMode[]).map((mode) => {
              const active = displayMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDisplayMode(mode)}
                  className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold uppercase transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#262a33] text-[#00e3fd]'
                      : 'text-[#768092] hover:text-[#dfe2ee]'
                  }`}
                >
                  {mode}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* SVG Real-Time Frequency Spectrum Plot */}
      <div className="relative w-full bg-[#0a0e16] border border-[#1c2028] rounded-xl overflow-hidden">
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="w-full h-44 sm:h-48 block select-none"
          role="img"
          aria-label="Live frequency spectrum from 25 Hz to 18 kHz"
        >
          <defs>
            {/* Cyan Full-Range Spectrum Gradient */}
            <linearGradient id="kvSpecCyan" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#bdf4ff" stopOpacity="0.98" />
              <stop offset="40%" stopColor="#00e3fd" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#005d72" stopOpacity="0.25" />
            </linearGradient>

            {/* Amber Subwoofer LFE Spectrum Gradient */}
            <linearGradient id="kvSpecAmber" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffb68b" stopOpacity="0.98" />
              <stop offset="45%" stopColor="#ff7a00" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#6b2f00" stopOpacity="0.28" />
            </linearGradient>

            {/* Area Curve Gradient */}
            <linearGradient id="kvSpecCurveFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#00e3fd" stopOpacity="0.45" />
              <stop offset="65%" stopColor="#00e3fd" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#00e3fd" stopOpacity="0.0" />
            </linearGradient>

            {/* Subtle LFE zone tint */}
            <linearGradient id="kvLfeZoneTint" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#ff7a00" stopOpacity="0.11" />
              <stop offset="100%" stopColor="#ff7a00" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Subwoofer LFE Region Background Band (<= crossoverHz) */}
          <rect
            x={PAD_L}
            y={PAD_T}
            width={Math.max(0, crossoverX - PAD_L)}
            height={PLOT_H}
            fill="url(#kvLfeZoneTint)"
          />

          {/* Horizontal dBFS Grid Lines */}
          {DB_TICKS.map((db, idx) => {
            const y = PAD_T + (idx / (DB_TICKS.length - 1)) * PLOT_H;
            return (
              <g key={db}>
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={SVG_W - PAD_R}
                  y2={y}
                  stroke="#1c2028"
                  strokeWidth="1"
                />
                <text
                  x={PAD_L - 5}
                  y={y + 3}
                  textAnchor="end"
                  fill="#647082"
                  fontSize="8.5"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {db}
                </text>
              </g>
            );
          })}

          {/* Vertical Logarithmic Frequency Grid Lines */}
          {FREQ_TICKS.map((hz) => {
            const x = freqToX(hz);
            return (
              <g key={hz}>
                <line
                  x1={x}
                  y1={PAD_T}
                  x2={x}
                  y2={PAD_T + PLOT_H}
                  stroke="#181c24"
                  strokeWidth="1"
                  strokeDasharray="2 3"
                />
                <text
                  x={x}
                  y={SVG_H - 8}
                  textAnchor="middle"
                  fill="#768092"
                  fontSize="8.5"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {formatFreqLabel(hz)}
                </text>
              </g>
            );
          })}

          {/* Crossover Marker Line */}
          <line
            x1={crossoverX}
            y1={PAD_T}
            x2={crossoverX}
            y2={PAD_T + PLOT_H}
            stroke="#ff7a00"
            strokeOpacity="0.7"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
          <text
            x={crossoverX + 4}
            y={PAD_T + 9}
            fill="#ffb68b"
            fontSize="8.5"
            fontWeight="bold"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            LFE {crossoverHz}Hz
          </text>

          {/* Spectrum Bars OR Smooth Curve */}
          {displayMode === 'bars' ? (
            <g>
              {bars.map((val, i) => {
                const freq = barFrequencies[i];
                const isSubBand = freq <= crossoverHz;
                const x = PAD_L + i * slotWidth + (slotWidth - barWidth) / 2;
                const h = Math.max(2, val * PLOT_H);
                const y = PAD_T + PLOT_H - h;
                const peakH = peaks[i] * PLOT_H;
                const peakY = PAD_T + PLOT_H - Math.max(2, peakH);

                return (
                  <g key={i}>
                    <rect
                      x={x}
                      y={y}
                      width={barWidth}
                      height={h}
                      rx="1.5"
                      fill={isSubBand ? 'url(#kvSpecAmber)' : 'url(#kvSpecCyan)'}
                    />
                    {peaks[i] > 0.03 && (
                      <rect
                        x={x}
                        y={Math.max(PAD_T, peakY - 2.5)}
                        width={barWidth}
                        height="2"
                        rx="1"
                        fill={isSubBand ? '#ffb68b' : '#bdf4ff'}
                      />
                    )}
                  </g>
                );
              })}
            </g>
          ) : (
            <g>
              <path d={curveAreaPath} fill="url(#kvSpecCurveFill)" />
              <path
                d={curveLinePath}
                fill="none"
                stroke="#00e3fd"
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </g>
          )}

          {/* 5-Band Parametric EQ Overlay Curve */}
          <path
            d={eqCurvePath}
            fill="none"
            stroke={dspEnabled ? '#ffb68b' : '#4a5464'}
            strokeWidth="1.35"
            strokeOpacity={dspEnabled ? '0.85' : '0.45'}
            strokeDasharray={dspEnabled ? undefined : '4 3'}
          />
        </svg>

        {/* Empty Bluetooth Prompt or Play Prompt Overlay */}
        {!hasBluetoothConnected ? (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0a0e16]/75 backdrop-blur-[1px] px-4">
            <button
              type="button"
              onClick={onConnectBluetooth}
              className="px-3.5 py-2 rounded-xl bg-[#181c24]/95 hover:bg-[#262a33] border border-[#ffb68b]/50 text-[#ffb68b] font-mono text-xs font-bold flex items-center gap-2 shadow-lg transition-all active:scale-95 cursor-pointer"
            >
              <Bluetooth className="w-3.5 h-3.5" />
              <span>Connect Bluetooth Device to Start Audio</span>
            </button>
          </div>
        ) : (
          !isPlaying &&
          !hasSignal &&
          !isStandby && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#0a0e16]/45 backdrop-blur-[1px]">
              <button
                type="button"
                onClick={onTogglePlay}
                className="px-3.5 py-2 rounded-xl bg-[#181c24]/95 hover:bg-[#262a33] border border-[#00e3fd]/50 text-[#00e3fd] font-mono text-xs font-bold flex items-center gap-2 shadow-lg transition-all active:scale-95 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play Reference Synth to View Live Spectrum</span>
              </button>
            </div>
          )
        )}
      </div>

      {/* Compact Stereo Output L/R Bar + Legend Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
        <div className="flex items-center gap-3 flex-1 min-w-[180px]">
          <div className="flex items-center gap-1.5 flex-1">
            <span className="font-mono text-[10px] font-bold text-[#a8b2c3] w-3">L</span>
            <div className="flex-1 h-1.5 bg-[#0a0e16] rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#00e3fd] via-[#ffb68b] to-[#ff7a00] transition-all duration-75"
                style={{ width: `${Math.min(100, Math.round(stereo.left * 100))}%` }}
              />
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-1">
            <span className="font-mono text-[10px] font-bold text-[#a8b2c3] w-3">R</span>
            <div className="flex-1 h-1.5 bg-[#0a0e16] rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#00e3fd] via-[#ffb68b] to-[#ff7a00] transition-all duration-75"
                style={{ width: `${Math.min(100, Math.round(stereo.right * 100))}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 font-mono text-[10px] text-[#768092] shrink-0">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-xs bg-[#ff7a00]" />
            LFE Sub
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-xs bg-[#00e3fd]" />
            Full Range
          </span>
          <span className="flex items-center gap-1">
            <span className="w-3 h-0.5 bg-[#ffb68b]" />
            EQ Curve
          </span>
        </div>
      </div>
    </section>
  );
}
