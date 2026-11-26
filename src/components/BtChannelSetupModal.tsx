import { useEffect, useState } from 'react';
import { Bluetooth, CheckCircle2, Speaker, Volume2, X } from 'lucide-react';
import {
  BT_CHANNEL_MODE_META,
  BtSpeakerChannelMode,
  CHANNEL_GROUP_OPTIONS,
  formatAssignedChannels,
  SPEAKER_CHANNEL_META,
  SpeakerChannelCode,
  SpeakerDevice,
} from '../types/surround';
import { audioEngine } from '../audio/audioEngine';

interface BtChannelSetupModalProps {
  speaker: SpeakerDevice | null;
  crossoverHz: number;
  onClose: () => void;
  onSelectMode: (speakerId: string, mode: BtSpeakerChannelMode) => void;
  onSelectChannels: (speakerId: string, channels: SpeakerChannelCode[]) => void;
  onUpdateSpeaker: (speakerId: string, patch: Partial<SpeakerDevice>) => void;
}

const MODE_ORDER: BtSpeakerChannelMode[] = ['single_mono', 'double_stereo', 'system_2_1'];

export function BtChannelSetupModal({
  speaker,
  crossoverHz,
  onClose,
  onSelectMode,
  onSelectChannels,
  onUpdateSpeaker,
}: BtChannelSetupModalProps) {
  const [testingChannel, setTestingChannel] = useState<SpeakerChannelCode | null>(null);

  useEffect(() => {
    return () => {
      audioEngine.stopTestSignal();
    };
  }, [speaker?.id]);

  if (!speaker) return null;

  const isSpeakerConnected = speaker.status === 'connected';
  const groupOptions = CHANNEL_GROUP_OPTIONS[speaker.btChannelMode];
  const hasSub =
    speaker.btChannelMode === 'system_2_1' ||
    speaker.assignedChannels.some((ch) => SPEAKER_CHANNEL_META[ch].isSub);

  const runQuickTest = (ch: SpeakerChannelCode) => {
    if (!isSpeakerConnected) return;
    setTestingChannel(ch);
    audioEngine.playChannelTest(
      ch,
      SPEAKER_CHANNEL_META[ch].isSub ? 'sub' : 'pink',
      1400,
      speaker.phaseInverted,
      crossoverHz,
      () => setTestingChannel((cur) => (cur === ch ? null : cur))
    );
  };

  const isSameChannelGroup = (a: SpeakerChannelCode[], b: SpeakerChannelCode[]) =>
    a.length === b.length && a.every((ch, idx) => ch === b[idx]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Bluetooth Speaker Channel Assignment"
    >
      <div className="w-full max-w-lg bg-[#181c24] border border-[#262a33] rounded-2xl p-5 sm:p-6 flex flex-col gap-4 shadow-2xl my-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#00e3fd]/15 border border-[#00e3fd]/40 flex items-center justify-center text-[#00e3fd] shrink-0">
              <Bluetooth className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="font-mono text-[11px] text-[#00e3fd] block">
                Bluetooth Channel Routing
              </span>
              <h2 className="text-lg font-bold text-[#dfe2ee] truncate">{speaker.name}</h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close channel setup"
            className="w-10 h-10 rounded-xl bg-[#262a33] hover:bg-[#31353e] text-[#a8b2c3] hover:text-[#dfe2ee] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step 1: Speaker Hardware Type */}
        <div className="flex flex-col gap-2">
          <span className="font-mono text-[11px] text-[#a8b2c3]">
            1. Is this Bluetooth device 1.0, 2.0, or 2.1?
          </span>
          <div className="flex flex-col gap-2" role="radiogroup" aria-label="Bluetooth Speaker Type">
            {MODE_ORDER.map((modeId) => {
              const meta = BT_CHANNEL_MODE_META[modeId];
              const active = speaker.btChannelMode === modeId;
              return (
                <button
                  key={modeId}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onSelectMode(speaker.id, modeId)}
                  className={`p-3.5 rounded-xl text-left flex items-start justify-between gap-3 transition-all cursor-pointer border ${
                    active
                      ? 'bg-[#262a33] border-[#ff7a00] shadow-[0_0_14px_rgba(255,122,0,0.16)]'
                      : 'bg-[#0a0e16] hover:bg-[#1c2028] border-[#262a33]'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        active ? 'bg-[#ff7a00] text-[#0a0e16]' : 'bg-[#181c24] text-[#a8b2c3]'
                      }`}
                    >
                      <Speaker className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-[#dfe2ee]">{meta.label}</span>
                        <span
                          className={`font-mono text-[11px] font-bold ${
                            active ? 'text-[#ffb68b]' : 'text-[#00e3fd]'
                          }`}
                        >
                          {meta.channelsBadge}
                        </span>
                      </div>
                      <p className="text-xs text-[#a8b2c3] mt-0.5 leading-relaxed">
                        {meta.description}
                      </p>
                    </div>
                  </div>
                  {active && <CheckCircle2 className="w-5 h-5 text-[#ff7a00] shrink-0 mt-0.5" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Exact Surround Role / Channel Assignment */}
        <div className="bg-[#0a0e16] border border-[#262a33] rounded-xl p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs text-[#a8b2c3]">
              2. Assign Surround Role
            </span>
            <span className="font-mono text-xs text-[#ffb68b] font-bold">
              {formatAssignedChannels(speaker.assignedChannels)}
            </span>
          </div>

          <div
            className={`grid gap-2 ${
              speaker.btChannelMode === 'single_mono'
                ? 'grid-cols-3'
                : speaker.btChannelMode === 'double_stereo'
                ? 'grid-cols-1 sm:grid-cols-3'
                : 'grid-cols-2'
            }`}
          >
            {groupOptions.map((opt) => {
              const selected = isSameChannelGroup(speaker.assignedChannels, opt.channels);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectChannels(speaker.id, opt.channels)}
                  className={`min-h-[38px] px-2.5 py-1.5 rounded-lg font-mono text-xs font-bold transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#00e3fd] text-[#0a0e16]'
                      : 'bg-[#181c24] hover:bg-[#262a33] text-[#dfe2ee]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Sub Bass Drive when 2.1 or Sub slot is assigned */}
          {hasSub && (
            <div className="pt-2.5 border-t border-[#1c2028] flex flex-col gap-2">
              <div className="flex items-center justify-between font-mono text-xs">
                <span className="text-[#dfe2ee]">
                  Subwoofer LFE Drive ({crossoverHz}Hz Cut)
                </span>
                <span className="font-bold text-[#ff7a00] tabular-nums">
                  {speaker.subGainDb > 0 ? '+' : ''}
                  {speaker.subGainDb.toFixed(1)} dB
                </span>
              </div>
              <input
                type="range"
                aria-label="Subwoofer LFE Drive"
                min={-6}
                max={12}
                step={0.5}
                value={speaker.subGainDb}
                onChange={(e) =>
                  onUpdateSpeaker(speaker.id, { subGainDb: parseFloat(e.target.value) })
                }
                className="w-full h-2 bg-[#1c2028] rounded-lg kv-slider kv-slider-amber"
              />
            </div>
          )}

          {/* Live Per-Channel Test Triggers */}
          <div className="pt-2.5 border-t border-[#1c2028] flex flex-col gap-2">
            <span className="font-mono text-[11px] text-[#a8b2c3]">
              {isSpeakerConnected
                ? 'Verify Assigned Channels (Bluetooth Output)'
                : 'Connect Bluetooth speaker to run channel test'}
            </span>
            <div className="flex flex-wrap gap-2">
              {speaker.assignedChannels.map((ch) => {
                const isSubCh = SPEAKER_CHANNEL_META[ch].isSub;
                const active = testingChannel === ch;
                return (
                  <button
                    key={ch}
                    type="button"
                    disabled={!isSpeakerConnected}
                    onClick={() => runQuickTest(ch)}
                    className={`flex-1 min-w-[96px] min-h-[38px] px-3 py-1.5 rounded-lg font-mono text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                      !isSpeakerConnected
                        ? 'bg-[#181c24] text-[#768092] opacity-50 cursor-not-allowed'
                        : active
                        ? isSubCh
                          ? 'bg-[#ff7a00] text-[#0a0e16] cursor-pointer'
                          : 'bg-[#00e3fd] text-[#0a0e16] cursor-pointer'
                        : 'bg-[#181c24] hover:bg-[#262a33] text-[#dfe2ee] cursor-pointer'
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Test {SPEAKER_CHANNEL_META[ch].shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Done Button */}
        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[46px] rounded-xl bg-[#ff7a00] hover:bg-[#ff8a1f] text-[#0a0e16] font-mono text-xs font-bold cursor-pointer transition-colors"
        >
          Apply Channel Routing ({formatAssignedChannels(speaker.assignedChannels)})
        </button>
      </div>
    </div>
  );
}
