import { useState } from 'react';
import { Terminal, Trash2, Download, Cpu, Layers, AlertTriangle, CheckCircle2, Wrench } from 'lucide-react';
import {
  ActiveTopologySummary,
  DetectedSourceFormat,
  DiagnosticLogEntry,
  DiagnosticLogLevel,
  STEREO_UPMIX_MODE_META,
  StereoUpmixMode,
} from '../types/surround';
import { TECHNICAL_FEASIBILITY_MATRIX } from '../audio/formatDetector';
import { audioEngine } from '../audio/audioEngine';

interface DiagnosticsAndFeasibilityPanelProps {
  topology: ActiveTopologySummary;
  detectedFormat: DetectedSourceFormat;
  stereoUpmixMode: StereoUpmixMode;
  musicStemModeEnabled: boolean;
  crossoverHz: number;
  dspEnabled: boolean;
  logs: DiagnosticLogEntry[];
  onClearLogs: () => void;
}

export function DiagnosticsAndFeasibilityPanel({
  topology,
  detectedFormat,
  stereoUpmixMode,
  musicStemModeEnabled,
  crossoverHz,
  dspEnabled,
  logs,
  onClearLogs,
}: DiagnosticsAndFeasibilityPanelProps) {
  const [logFilter, setLogFilter] = useState<'all' | DiagnosticLogLevel>('all');
  const metrics = audioEngine.getEngineMetrics();

  const filteredLogs = logs.filter((entry) =>
    logFilter === 'all' ? true : entry.level === logFilter
  );

  const pipelineStages = [
    { step: '01', name: 'Audio Input', status: metrics.activeSourceKind.replace('_', ' ') },
    { step: '02', name: 'Format Detect', status: detectedFormat.formatId.replace(/_/g, ' ') },
    { step: '03', name: 'Decoding', status: detectedFormat.supportStatus === 'supported' ? 'Native PCM' : 'Fallback Matrix' },
    { step: '04', name: 'Channel Extract', status: `${detectedFormat.channelCount} ch source` },
    { step: '05', name: 'Stem Separation', status: musicStemModeEnabled ? '11-Stem Active' : 'Bypassed (Optional)' },
    { step: '06', name: 'Stereo Upmix / 3D', status: STEREO_UPMIX_MODE_META[stereoUpmixMode].shortLabel },
    { step: '07', name: 'Bass Management', status: `${crossoverHz} Hz LPF/HPF` },
    { step: '08', name: 'Equalization', status: dspEnabled ? '5-Band Parametric' : 'Bypassed' },
    { step: '09', name: 'Channel Mapping', status: `${topology.notation} (${topology.coveredChannels.length} ch)` },
    { step: '10', name: 'BT Output Gate', status: topology.connectedSpeakerCount > 0 ? `${topology.connectedSpeakerCount} BT Connected` : 'Muted (No BT)' },
    { step: '11', name: 'Latency Comp.', status: `${metrics.baseLatencyMs} ms base` },
    { step: '12', name: 'Sync & Limiter', status: `${metrics.limiterReductionDb} dB GR` },
  ];

  const handleExportLogs = () => {
    const content = logs
      .map((l) => `[${l.timestamp}] [${l.level.toUpperCase()}] [${l.stage}] ${l.message}`)
      .join('\n');
    const blob = new Blob([content || 'No diagnostic logs recorded yet.'], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kv-surround-diagnostics-${Date.now()}.log`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 1. 12-Stage Modular Audio Processing Architecture Live Status */}
      <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#00e3fd]" />
            <h2 className="text-base font-bold text-[#dfe2ee]">
              12-Stage Modular Audio Engine Architecture
            </h2>
          </div>
          <span className="font-mono text-xs text-[#ffb68b] tabular-nums">
            {metrics.sampleRate.toLocaleString()} Hz · {metrics.contextState}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {pipelineStages.map((s) => (
            <div
              key={s.step}
              className="bg-[#0a0e16] border border-[#1c2028] rounded-xl p-3 flex flex-col gap-1"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold text-[#ff7a00] tabular-nums">
                  STAGE {s.step}
                </span>
                <Cpu className="w-3 h-3 text-[#768092]" />
              </div>
              <span className="text-xs font-bold text-[#dfe2ee] truncate">{s.name}</span>
              <span className="font-mono text-[10px] text-[#00e3fd] truncate">{s.status}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Real Diagnostic Event Log Console */}
      <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-[#00e3fd]" />
            <h2 className="text-base font-bold text-[#dfe2ee]">
              Live Audio Engine Diagnostic Logs
            </h2>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1 bg-[#0a0e16] p-1 rounded-lg border border-[#262a33]">
              {(['all', 'info', 'warn', 'error'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLogFilter(lvl)}
                  className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase cursor-pointer ${
                    logFilter === lvl
                      ? 'bg-[#ff7a00] text-[#0a0e16]'
                      : 'text-[#a8b2c3] hover:text-[#dfe2ee]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportLogs}
              className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#262a33] hover:bg-[#31353e] text-[#dfe2ee] font-mono text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              Export
            </button>
            <button
              type="button"
              onClick={onClearLogs}
              className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#262a33] hover:bg-[#31353e] text-[#ffb4ab] font-mono text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Clear
            </button>
          </div>
        </div>

        <div className="bg-[#0a0e16] border border-[#1c2028] rounded-xl p-3 max-h-64 overflow-y-auto flex flex-col gap-1.5 font-mono text-[11px]">
          {filteredLogs.length === 0 ? (
            <span className="text-[#768092] py-4 text-center">
              No diagnostic events matching filter.
            </span>
          ) : (
            filteredLogs.map((entry) => {
              const lvlColor =
                entry.level === 'error'
                  ? 'text-[#ff5252]'
                  : entry.level === 'warn'
                  ? 'text-[#ffb68b]'
                  : 'text-[#00e3fd]';
              return (
                <div
                  key={entry.id}
                  className="flex items-start gap-2 border-b border-[#141820] pb-1.5 last:border-b-0 last:pb-0"
                >
                  <span className="text-[#768092] tabular-nums shrink-0">{entry.timestamp}</span>
                  <span className={`font-bold uppercase shrink-0 w-11 ${lvlColor}`}>
                    {entry.level}
                  </span>
                  <span className="text-[#a8b2c3] shrink-0">[{entry.stage}]</span>
                  <span className="text-[#dfe2ee] break-words">{entry.message}</span>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* 3. Technical Feasibility & Android Platform Limitations Matrix (Section 17) */}
      <section className="bg-[#181c24] border border-[#262a33] rounded-2xl p-5 flex flex-col gap-4">
        <div>
          <h2 className="text-base font-bold text-[#dfe2ee]">
            Technical Feasibility &amp; Android Platform Limitations
          </h2>
          <p className="text-xs text-[#a8b2c3] mt-0.5">
            Transparent engineering breakdown separating software-only features, external hardware
            requirements, and OS/licensing constraints.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          {[
            {
              key: 'software_only' as const,
              title: 'Software-Only (Android & Web)',
              accent: 'text-[#00e676]',
              icon: CheckCircle2,
            },
            {
              key: 'requires_hardware' as const,
              title: 'Requires External HW / Licenses',
              accent: 'text-[#ffb68b]',
              icon: Wrench,
            },
            {
              key: 'restricted_unreliable' as const,
              title: 'OS-Restricted / Unreliable Today',
              accent: 'text-[#ff5252]',
              icon: AlertTriangle,
            },
          ].map((col) => {
            const Icon = col.icon;
            const items = TECHNICAL_FEASIBILITY_MATRIX.filter((i) => i.category === col.key);
            return (
              <div
                key={col.key}
                className="bg-[#0a0e16] border border-[#262a33] rounded-xl p-4 flex flex-col gap-3"
              >
                <div className="flex items-center gap-2">
                  <Icon className={`w-4 h-4 shrink-0 ${col.accent}`} />
                  <h3 className={`font-mono text-xs font-bold ${col.accent}`}>{col.title}</h3>
                </div>
                <div className="flex flex-col gap-3">
                  {items.map((item) => (
                    <div
                      key={item.title}
                      className="flex flex-col gap-1 border-t border-[#1c2028] pt-2.5 first:border-t-0 first:pt-0"
                    >
                      <span className="text-xs font-bold text-[#dfe2ee]">{item.title}</span>
                      <p className="text-[11px] text-[#a8b2c3] leading-relaxed">{item.detail}</p>
                      <span className="font-mono text-[10px] text-[#00e3fd]">
                        {item.mitigation}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
