import { Timer, RefreshCw, AlertCircle, CheckCircle2, Radio } from 'lucide-react';
import { formatAssignedChannels, SpeakerDevice } from '../types/surround';

interface BluetoothSyncPanelProps {
  speakers: SpeakerDevice[];
  onMeasureAndSync: () => void;
  onUpdateSpeaker: (id: string, patch: Partial<SpeakerDevice>) => void;
}

export function BluetoothSyncPanel({
  speakers,
  onMeasureAndSync,
  onUpdateSpeaker,
}: BluetoothSyncPanelProps) {
  const connected = speakers.filter((s) => s.status === 'connected');
  const maxLatencyMs =
    connected.length > 0 ? Math.max(...connected.map((s) => s.latencyMs)) : 0;
  const minLatencyMs =
    connected.length > 0 ? Math.min(...connected.map((s) => s.latencyMs)) : 0;
  const spreadMs = maxLatencyMs - minLatencyMs;

  return (
    <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#262a33] text-[#ff7a00] flex items-center justify-center shrink-0 mt-0.5">
            <Timer className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#dfe2ee]">
              Bluetooth Multi-Speaker Synchronization &amp; Latency Compensation
            </h2>
            <p className="text-xs text-[#a8b2c3] mt-0.5">
              Measures individual speaker latency and delays faster speakers via ring buffers so
              wavefronts arrive aligned at the listening position.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={connected.length === 0}
          onClick={onMeasureAndSync}
          className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#00e3fd] hover:bg-[#3deaff] disabled:opacity-40 text-[#0a0e16] font-mono text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Measure &amp; Auto-Sync All
        </button>
      </div>

      {/* Summary Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="bg-[#0a0e16] border border-[#1c2028] rounded-xl p-3">
          <span className="font-mono text-[10px] text-[#768092] block">SYNC REFERENCE</span>
          <span className="font-mono text-sm font-bold text-[#dfe2ee] tabular-nums">
            {connected.length > 0 ? `${maxLatencyMs} ms` : '--'}
          </span>
        </div>
        <div className="bg-[#0a0e16] border border-[#1c2028] rounded-xl p-3">
          <span className="font-mono text-[10px] text-[#768092] block">RAW LATENCY SPREAD</span>
          <span className="font-mono text-sm font-bold text-[#ffb68b] tabular-nums">
            {connected.length > 1 ? `${spreadMs} ms` : '0 ms'}
          </span>
        </div>
        <div className="bg-[#0a0e16] border border-[#1c2028] rounded-xl p-3">
          <span className="font-mono text-[10px] text-[#768092] block">BUFFER ALIGNMENT</span>
          <span className="font-mono text-sm font-bold text-[#00e3fd]">
            {connected.length > 0 ? 'Compensated' : 'Idle'}
          </span>
        </div>
        <div className="bg-[#0a0e16] border border-[#1c2028] rounded-xl p-3">
          <span className="font-mono text-[10px] text-[#768092] block">UNDERRUNS</span>
          <span className="font-mono text-sm font-bold text-[#00e676] tabular-nums">
            {connected.reduce((acc, s) => acc + (s.bufferUnderruns ?? 0), 0)}
          </span>
        </div>
      </div>

      {/* Per-Speaker Compensation Rows */}
      {connected.length === 0 ? (
        <div className="bg-[#0a0e16] border border-dashed border-[#262a33] rounded-xl p-5 text-center text-xs text-[#a8b2c3]">
          Connect two or more Bluetooth speakers above to inspect per-speaker latency, automatic
          delay buffer compensation, and manual millisecond trim.
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {connected.map((spk) => {
            const autoCompMs = Math.max(0, Math.round(maxLatencyMs - spk.latencyMs));
            const manualOffsetMs = spk.manualDelayOffsetMs ?? 0;
            const totalAppliedBufferMs = Math.max(0, autoCompMs + manualOffsetMs);
            const driftPpm = spk.clockDriftPpm ?? 0;

            return (
              <div
                key={spk.id}
                className="bg-[#0a0e16] border border-[#262a33] rounded-xl p-3.5 flex flex-col gap-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Radio className="w-3.5 h-3.5 text-[#00e3fd] shrink-0" />
                    <span className="text-xs font-bold text-[#dfe2ee] truncate">{spk.name}</span>
                    <span className="font-mono text-[11px] text-[#ffb68b]">
                      {formatAssignedChannels(spk.assignedChannels)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 font-mono text-[11px] tabular-nums">
                    <span className="text-[#a8b2c3]">Measured: {spk.latencyMs} ms</span>
                    <span className="text-[#31353e]" aria-hidden="true">·</span>
                    <span className="text-[#00e3fd] font-bold">
                      Auto Buffer: +{autoCompMs} ms
                    </span>
                    <span className="text-[#31353e]" aria-hidden="true">·</span>
                    <span className="text-[#768092]">
                      Drift: {driftPpm > 0 ? `+${driftPpm}` : driftPpm} ppm
                    </span>
                  </div>
                </div>

                {/* Manual Fine Delay Correction Slider */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <span className="font-mono text-[11px] text-[#a8b2c3] shrink-0">
                    Manual Delay Correction:
                  </span>
                  <input
                    type="range"
                    aria-label={`Manual delay correction in ms for ${spk.name}`}
                    min={-50}
                    max={200}
                    step={1}
                    value={manualOffsetMs}
                    onChange={(e) =>
                      onUpdateSpeaker(spk.id, {
                        manualDelayOffsetMs: parseInt(e.target.value, 10),
                      })
                    }
                    className="flex-1 h-1.5 bg-[#1c2028] rounded-lg kv-slider kv-slider-amber"
                  />
                  <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums shrink-0">
                    <span className="text-[#ffb68b] font-bold w-14 text-right">
                      {manualOffsetMs > 0 ? `+${manualOffsetMs}` : manualOffsetMs} ms
                    </span>
                    <span className="text-[#768092]">
                      (Total: {totalAppliedBufferMs} ms)
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Honest Bluetooth Sync Limitation Disclosure */}
      <div className="p-3.5 rounded-xl bg-[#0a0e16] border border-[#1c2028] flex items-start gap-2.5 text-xs text-[#a8b2c3] leading-relaxed">
        {spreadMs > 80 ? (
          <AlertCircle className="w-4 h-4 text-[#ff7a00] shrink-0 mt-0.5" />
        ) : (
          <CheckCircle2 className="w-4 h-4 text-[#00e3fd] shrink-0 mt-0.5" />
        )}
        <p>
          <strong className="text-[#dfe2ee]">Hardware Synchronization Reality:</strong> Independent
          Bluetooth speakers use separate internal clocks and codec jitter buffers. Ring-buffer
          delay compensation aligns coarse latency differences (for example, adding +120 ms to a
          fast front speaker to match a slower rear speaker), but sample-accurate phase lock across
          classic A2DP receivers requires LE Audio Auracast, Wi-Fi PTP, or a USB multichannel DAC.
        </p>
      </div>
    </section>
  );
}
