import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function ensurePlayableWavBase64(base64Data: string, rawMimeType?: string): { audioBase64: string; mimeType: string } {
  const buf = Buffer.from(base64Data, 'base64');
  // Unary gemini-3.8-flash-lite-tts returns a complete RIFF/WAVE file — return directly without double-wrapping
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF') {
    return { audioBase64: base64Data, mimeType: 'audio/wav' };
  }
  const lowerMime = (rawMimeType || '').toLowerCase();
  if (lowerMime.includes('mpeg') || lowerMime.includes('mp3') || lowerMime.includes('ogg')) {
    return { audioBase64: base64Data, mimeType: rawMimeType! };
  }
  // If raw headerless L16 PCM is returned, wrap with standard 44-byte 24kHz mono 16-bit WAV header
  const sampleRateMatch = lowerMime.match(/rate=(\d+)/);
  const sampleRate = sampleRateMatch ? Number(sampleRateMatch[1]) : 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + buf.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(buf.length, 40);
  return {
    audioBase64: Buffer.concat([header, buf]).toString('base64'),
    mimeType: 'audio/wav',
  };
}

interface ChatHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

interface SurroundContextPayload {
  topologyNotation?: string;
  surroundMode?: string;
  masterVolumeDb?: number;
  isMuted?: boolean;
  crossoverHz?: number;
  wideningPercent?: number;
  eqBands?: number[];
  isPlaying?: boolean;
  speakers?: Array<{
    name: string;
    channels: string[];
    status: string;
    mode: string;
    delayMs: number;
    gainDb: number;
  }>;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  // 1. AI Bot Chat + Live Surround DSP Command Endpoint (gemini-4-hydrogen)
  app.post('/api/assistant/chat', async (req, res) => {
    try {
      const {
        message,
        history = [],
        surroundContext = {},
      } = req.body as {
        message?: string;
        history?: ChatHistoryItem[];
        surroundContext?: SurroundContextPayload;
      };

      if (!message || typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ error: 'Message is required.' });
        return;
      }

      const ai = createGeminiClient();

      const systemInstruction = `You are the KV Surround AI Audio Engineer & Voice Assistant embedded inside the KV Surround Multi-Bluetooth 5.1 / 7.1 / 7.2.4+ Spatial Receiver app.
Be concise, warm, clear, and practical (2-4 sentences max so responses sound natural when spoken aloud by the voice assistant).
You know the user's LIVE receiver telemetry:
${JSON.stringify(surroundContext, null, 2)}

When the user asks to change volume, mute, switch surround mode, apply a preset, adjust bass/vocals/treble EQ, change subwoofer crossover, toggle playback, or jump to a tab, include the corresponding structured actions in the "actions" array so the app applies them immediately!
Valid presets: "cinema", "audiophile", "gaming", "night", "dialogue".
Valid surround modes: "auto", "2.0", "2.1", "3.1", "4.1", "5.1", "7.1", "7.2", "7.2.2", "7.2.4", "9.2.4", "virtual".
Valid tabs: "dashboard", "room", "devices", "test", "settings".
Valid EQ band indices: 0 (60Hz Sub Bass), 1 (250Hz Bass), 2 (1kHz Vocals), 3 (4kHz Presence), 4 (12kHz Treble) with gainDb from -12 to +12.
Master volume is in dB from -60 to 0 (e.g. -18 is comfortable, -10 is loud, -30 is quiet).
Crossover frequency is 40 to 160 Hz (80 Hz is THX standard).`;

      const safeHistory = Array.isArray(history)
        ? history
            .filter(
              (item): item is ChatHistoryItem =>
                Boolean(item) && typeof item.text === 'string' && item.text.trim().length > 0
            )
            .slice(-8)
        : [];

      const conversationPrompt = [
        ...safeHistory.map((item) => ({
          role: item.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: item.text }],
        })),
        {
          role: 'user',
          parts: [{ text: message.trim() }],
        },
      ];

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: conversationPrompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description:
                  'Concise, helpful spoken-friendly answer explaining the acoustic advice or confirming the live receiver changes made.',
              },
              actions: {
                type: Type.ARRAY,
                description:
                  'Optional list of receiver control actions to execute immediately in KV Surround.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    type: {
                      type: Type.STRING,
                      description:
                        'One of: set_volume_db, step_volume_db, toggle_mute, set_surround_mode, apply_preset, set_crossover_hz, set_eq_band, reset_eq, toggle_play, navigate_tab',
                    },
                    value: {
                      type: Type.STRING,
                      description:
                        'String value for preset id, surround mode, or tab name (when applicable).',
                    },
                    numericValue: {
                      type: Type.NUMBER,
                      description:
                        'Numeric value for volume dB, delta dB, crossover Hz, or EQ gain dB (when applicable).',
                    },
                    bandIndex: {
                      type: Type.INTEGER,
                      description: 'EQ band index 0..4 when type is set_eq_band.',
                    },
                  },
                  required: ['type'],
                },
              },
            },
            required: ['reply', 'actions'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      let parsed: { reply: string; actions?: Array<Record<string, unknown>> };
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = { reply: rawText || 'Done.', actions: [] };
      }

      res.json({
        reply: parsed.reply || 'Done.',
        actions: Array.isArray(parsed.actions) ? parsed.actions : [],
      });
    } catch (err: unknown) {
      const errorMessage =
        err instanceof Error ? err.message : 'Failed to reach AI Assistant.';
      res.status(500).json({ error: errorMessage });
    }
  });

  // 2. AI Voice Assistant Text-to-Speech Endpoint (gemini-3.8-flash-lite-tts)
  app.post('/api/assistant/tts', async (req, res) => {
    try {
      const { text, voiceName = 'Kore' } = req.body as {
        text?: string;
        voiceName?: string;
      };

      if (!text || typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Text is required for speech synthesis.' });
        return;
      }

      const ai = createGeminiClient();
      const allowedVoices = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
      const safeVoice = allowedVoices.has(voiceName) ? voiceName : 'Kore';

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: text.trim().slice(0, 600),
                speechMetadata: {
                  style: 'Clear, helpful home-theater audio assistant',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: safeVoice },
            },
          },
        },
      });

      const inlineAudio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      const base64Audio = inlineAudio?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'No audio was returned by the TTS engine.' });
        return;
      }

      const normalized = ensurePlayableWavBase64(base64Audio, inlineAudio?.mimeType);
      res.json(normalized);
    } catch (err: unknown) {
      const errorMessage =
        err instanceof Error ? err.message : 'Voice synthesis failed.';
      res.status(500).json({ error: errorMessage });
    }
  });

  // 3. Voice Recording Transcription Endpoint (gemini-3.5-transcribe)
  app.post('/api/assistant/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType = 'audio/webm' } = req.body as {
        audioBase64?: string;
        mimeType?: string;
      };

      if (!audioBase64 || typeof audioBase64 !== 'string') {
        res.status(400).json({ error: 'audioBase64 is required.' });
        return;
      }

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            {
              text: 'Transcribe this spoken voice command accurately. Return only the spoken words.',
            },
          ],
        },
      });

      res.json({
        transcript: (response.text ?? '').trim(),
      });
    } catch (err: unknown) {
      const errorMessage =
        err instanceof Error ? err.message : 'Audio transcription failed.';
      res.status(500).json({ error: errorMessage });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KV Surround server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
