import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  Loader2,
  Square,
  Sliders,
} from 'lucide-react';
import { ActiveTopologySummary, SurroundMode, TabRoute } from '../types/surround';
import { SurroundState } from '../store/useSurroundStore';

export interface AssistantAction {
  type:
    | 'set_volume_db'
    | 'step_volume_db'
    | 'toggle_mute'
    | 'set_surround_mode'
    | 'apply_preset'
    | 'set_crossover_hz'
    | 'set_eq_band'
    | 'reset_eq'
    | 'toggle_play'
    | 'navigate_tab';
  value?: string;
  numericValue?: number;
  bandIndex?: number;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  appliedActions?: string[];
  error?: boolean;
}

interface AssistantPanelProps {
  isOpen: boolean;
  onClose: () => void;
  state: SurroundState;
  topology: ActiveTopologySummary;
  isPlaying: boolean;
  onExecuteActions: (actions: AssistantAction[]) => string[];
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const VOICE_OPTIONS = ['Kore', 'Zephyr', 'Puck', 'Fenrir'] as const;

const QUICK_PROMPTS = [
  'Switch to Cinema preset & boost 60Hz bass +4dB',
  'Enhance center vocals for clear dialogue',
  'Set 7.2 surround with 80Hz crossover',
  'How should I place my Bluetooth speakers?',
];

export function AssistantPanel({
  isOpen,
  onClose,
  state,
  topology,
  isPlaying,
  onExecuteActions,
}: AssistantPanelProps) {
  const hasBluetoothConnected = topology.connectedSpeakerCount > 0;

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `KV Surround AI Assistant ready. I can tune your ${topology.notation} soundfield, adjust EQ or crossover, switch presets, or answer acoustic setup questions. Spoken voice replies activate automatically once a Bluetooth speaker is connected.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceRepliesEnabled, setVoiceRepliesEnabled] = useState(true);
  const [voiceName, setVoiceName] = useState<(typeof VOICE_OPTIONS)[number]>('Kore');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  useEffect(() => {
    return () => {
      stopSpeaking();
      recognitionRef.current?.stop();
      mediaRecorderRef.current?.stop();
    };
  }, []);

  const stopSpeaking = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  useEffect(() => {
    if (!hasBluetoothConnected) {
      stopSpeaking();
    }
  }, [hasBluetoothConnected]);

  const speakReply = async (text: string) => {
    if (!voiceRepliesEnabled || !hasBluetoothConnected || !text.trim()) return;
    stopSpeaking();
    setIsSpeaking(true);
    try {
      const res = await fetch('/api/assistant/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voiceName }),
      });
      if (!res.ok) {
        throw new Error('TTS unavailable');
      }
      const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
      if (!data.audioBase64) throw new Error('Empty audio payload');

      const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
      audioRef.current = audio;
      audio.onended = () => {
        setIsSpeaking(false);
        audioRef.current = null;
      };
      audio.onerror = () => {
        setIsSpeaking(false);
        audioRef.current = null;
      };
      await audio.play();
    } catch {
      // Fallback to browser SpeechSynthesis if TTS playback is blocked or fails
      if ('speechSynthesis' in window) {
        const utter = new SpeechSynthesisUtterance(text);
        utter.onend = () => setIsSpeaking(false);
        utter.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utter);
      } else {
        setIsSpeaking(false);
      }
    }
  };

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isSending) return;

    setVoiceError(null);
    stopSpeaking();

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setIsSending(true);

    try {
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.slice(-8).map((m) => ({ role: m.role, text: m.text })),
          surroundContext: {
            topologyNotation: topology.notation,
            surroundMode: state.surroundMode,
            masterVolumeDb: state.masterVolumeDb,
            isMuted: state.isMuted,
            crossoverHz: state.crossoverHz,
            wideningPercent: state.wideningPercent,
            eqBands: state.eqBands,
            isPlaying,
            speakers: state.speakers.map((s) => ({
              name: s.name,
              channels: s.assignedChannels,
              status: s.status,
              mode: s.btChannelMode,
              delayMs: s.delayMs,
              gainDb: s.gainDb,
            })),
          },
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        actions?: AssistantAction[];
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || `Server error (${res.status})`);
      }

      const appliedLabels =
        Array.isArray(data.actions) && data.actions.length > 0
          ? onExecuteActions(data.actions)
          : [];

      const replyText = data.reply || 'Updated your KV Surround receiver.';

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          appliedActions: appliedLabels,
        },
      ]);

      if (voiceRepliesEnabled && hasBluetoothConnected) {
        void speakReply(replyText);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to reach AI Assistant.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: msg,
          error: true,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const stopVoiceCapture = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsListening(false);
  };

  const startVoiceCapture = async () => {
    setVoiceError(null);
    stopSpeaking();

    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: new () => BrowserSpeechRecognition })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => BrowserSpeechRecognition })
        .webkitSpeechRecognition;

    if (SpeechRecCtor) {
      try {
        const rec = new SpeechRecCtor();
        rec.continuous = false;
        rec.interimResults = false;
        rec.lang = 'en-US';
        recognitionRef.current = rec;
        setIsListening(true);

        rec.onresult = (event) => {
          const transcript = event.results?.[0]?.[0]?.transcript?.trim();
          setIsListening(false);
          recognitionRef.current = null;
          if (transcript) {
            void sendMessage(transcript);
          }
        };

        rec.onerror = (event) => {
          setIsListening(false);
          recognitionRef.current = null;
          if (event.error !== 'no-speech' && event.error !== 'aborted') {
            setVoiceError(`Voice input error: ${event.error}`);
          }
        };

        rec.onend = () => {
          setIsListening(false);
          recognitionRef.current = null;
        };

        rec.start();
        return;
      } catch {
        setIsListening(false);
      }
    }

    // Fallback: record audio via MediaRecorder and transcribe via /api/assistant/transcribe
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaRecorderRef.current = null;
        setIsListening(false);
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size < 400) return;

        setIsTranscribing(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const result = String(reader.result || '');
              resolve(result.split(',')[1] || '');
            };
            reader.onerror = () => reject(new Error('Failed to encode audio'));
            reader.readAsDataURL(blob);
          });

          const res = await fetch('/api/assistant/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: base64, mimeType }),
          });
          const data = (await res.json()) as { transcript?: string; error?: string };
          if (!res.ok) throw new Error(data.error || 'Transcription failed');
          if (data.transcript) {
            void sendMessage(data.transcript);
          }
        } catch (err: unknown) {
          setVoiceError(err instanceof Error ? err.message : 'Voice transcription failed.');
        } finally {
          setIsTranscribing(false);
        }
      };

      setIsListening(true);
      recorder.start();
    } catch {
      setVoiceError('Microphone permission denied or unavailable.');
      setIsListening(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="KV Surround AI Chat and Voice Assistant"
    >
      <div className="w-full max-w-md h-full bg-[#0f131b] border-l border-[#262a33] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-4 py-3.5 bg-[#181c24] border-b border-[#262a33] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#ff7a00]/15 border border-[#ff7a00]/40 flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5 text-[#ff7a00]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-bold text-[#dfe2ee] truncate">
                KV AI Chat &amp; Voice Assistant
              </h2>
              <p className="font-mono text-[10px] text-[#00e3fd] truncate">
                {topology.notation} Live Control · Voice &amp; Text Ready
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (isSpeaking) stopSpeaking();
                setVoiceRepliesEnabled((v) => !v);
              }}
              title={voiceRepliesEnabled ? 'Disable spoken replies' : 'Enable spoken replies'}
              className={`h-8 px-2.5 rounded-lg font-mono text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                voiceRepliesEnabled
                  ? 'bg-[#00e3fd]/15 text-[#00e3fd] border border-[#00e3fd]/40'
                  : 'bg-[#262a33] text-[#768092]'
              }`}
            >
              {voiceRepliesEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span>VOICE</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Assistant"
              className="w-8 h-8 rounded-lg bg-[#262a33] hover:bg-[#31353e] text-[#a8b2c3] hover:text-[#dfe2ee] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Voice Selector & Active Audio Strip */}
        <div className="px-4 py-2 bg-[#141820] border-b border-[#1c2028] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <span className="font-mono text-[10px] text-[#768092] shrink-0">VOICE:</span>
            {VOICE_OPTIONS.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setVoiceName(v)}
                className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold cursor-pointer transition-colors ${
                  voiceName === v
                    ? 'bg-[#ff7a00] text-[#0a0e16]'
                    : 'bg-[#1c2028] text-[#a8b2c3] hover:text-[#dfe2ee]'
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          {isSpeaking ? (
            <button
              type="button"
              onClick={stopSpeaking}
              className="px-2 py-0.5 rounded bg-[#ff5252]/20 text-[#ffb4ab] font-mono text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              STOP
            </button>
          ) : !hasBluetoothConnected ? (
            <span className="font-mono text-[10px] text-[#ffb68b] shrink-0">BT AUDIO LOCKED</span>
          ) : null}
        </div>

        {/* Chat History */}
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex flex-col gap-1.5 ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    isUser
                      ? 'bg-[#ff7a00] text-[#0a0e16] font-medium rounded-br-sm'
                      : msg.error
                      ? 'bg-[#2a1619] border border-[#ff5252]/40 text-[#ffb4ab] rounded-bl-sm'
                      : 'bg-[#181c24] border border-[#262a33] text-[#dfe2ee] rounded-bl-sm'
                  }`}
                >
                  {msg.text}
                </div>

                {msg.appliedActions && msg.appliedActions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 max-w-[90%]">
                    {msg.appliedActions.map((act, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded-md bg-[#0a0e16] border border-[#00e3fd]/40 text-[#00e3fd] font-mono text-[10px] flex items-center gap-1"
                      >
                        <Sliders className="w-2.5 h-2.5" />
                        {act}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {(isSending || isTranscribing) && (
            <div className="flex items-center gap-2 text-xs font-mono text-[#00e3fd] bg-[#181c24] border border-[#262a33] rounded-xl px-3 py-2 self-start">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{isTranscribing ? 'Transcribing voice command...' : 'Tuning & thinking...'}</span>
            </div>
          )}

          {voiceError && (
            <div className="text-xs font-mono text-[#ffb4ab] bg-[#2a1619] border border-[#ff5252]/40 rounded-xl px-3 py-2">
              {voiceError}
            </div>
          )}

          <div ref={listEndRef} />
        </div>

        {/* Quick Acoustic Commands */}
        <div className="px-4 py-2 border-t border-[#1c2028] flex gap-1.5 overflow-x-auto">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={isSending}
              onClick={() => void sendMessage(q)}
              className="px-2.5 py-1.5 rounded-lg bg-[#181c24] hover:bg-[#262a33] border border-[#262a33] text-[11px] text-[#a8b2c3] hover:text-[#dfe2ee] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Input & Voice Mic Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="p-3 bg-[#181c24] border-t border-[#262a33] flex items-center gap-2"
        >
          <button
            type="button"
            onClick={() => {
              if (isListening) stopVoiceCapture();
              else void startVoiceCapture();
            }}
            disabled={isSending || isTranscribing}
            aria-label={isListening ? 'Stop listening' : 'Speak voice command'}
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-all cursor-pointer ${
              isListening
                ? 'bg-[#ff5252] text-white animate-pulse'
                : 'bg-[#0a0e16] hover:bg-[#262a33] border border-[#00e3fd]/40 text-[#00e3fd]'
            }`}
          >
            {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={isListening ? 'Listening... tap mic to stop' : 'Ask or command KV Surround...'}
            disabled={isSending}
            className="flex-1 h-11 px-3.5 rounded-xl bg-[#0a0e16] border border-[#262a33] focus:border-[#00e3fd] focus:outline-none text-sm text-[#dfe2ee] placeholder:text-[#768092]"
          />

          <button
            type="submit"
            disabled={isSending || !input.trim()}
            aria-label="Send message"
            className="w-11 h-11 rounded-xl bg-[#ff7a00] hover:bg-[#ff8a1f] disabled:opacity-40 text-[#0a0e16] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}

export function AssistantFab({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Open AI Bot Chat and Voice Assistant"
      className="fixed bottom-20 md:bottom-6 left-4 md:left-6 z-40 h-12 px-4 rounded-xl bg-[#181c24] hover:bg-[#262a33] border border-[#00e3fd]/60 shadow-2xl flex items-center gap-2 text-[#dfe2ee] transition-all active:scale-95 cursor-pointer"
    >
      <Sparkles className="w-4 h-4 text-[#ff7a00]" />
      <span className="font-mono text-xs font-bold text-[#00e3fd]">AI VOICE &amp; CHAT</span>
      <Mic className="w-3.5 h-3.5 text-[#ff7a00]" />
    </button>
  );
}

export function normalizeSurroundMode(raw?: string): SurroundMode | null {
  if (!raw) return null;
  const allowed: SurroundMode[] = [
    'auto',
    '2.0',
    '2.1',
    '3.1',
    '4.1',
    '5.1',
    '7.1',
    '7.2',
    '7.2.2',
    '7.2.4',
    '9.2.4',
    'virtual',
  ];
  return allowed.includes(raw as SurroundMode) ? (raw as SurroundMode) : null;
}

export function normalizeTabRoute(raw?: string): TabRoute | null {
  if (!raw) return null;
  const allowed: TabRoute[] = ['dashboard', 'room', 'devices', 'test', 'settings'];
  return allowed.includes(raw as TabRoute) ? (raw as TabRoute) : null;
}
