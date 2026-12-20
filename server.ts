import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared server-side Gemini clients (API key never leaves the backend)
const getApiKey = (): string | undefined => {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return undefined;
  return key;
};

let sharedAi: GoogleGenAI | null = null;
let sharedAudioAi: GoogleGenAI | null = null;

function getAiClients(): { ai: GoogleGenAI; audioAi: GoogleGenAI } | null {
  const apiKey = getApiKey();
  if (!apiKey) return null;

  if (!sharedAi) {
    sharedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  if (!sharedAudioAi) {
    sharedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return { ai: sharedAi, audioAi: sharedAudioAi };
}

interface ConversationMessage {
  role: 'user' | 'assistant';
  text: string;
}

type CharacterEmotion = 'neutral' | 'happy' | 'listening' | 'thinking' | 'speaking' | 'surprised';
type CharacterGesture = 'none' | 'wave' | 'nod' | 'tilt' | 'celebrate';

interface AiTurnPayload {
  replyText: string;
  emotion: CharacterEmotion;
  gesture: CharacterGesture;
  lookTarget: 'camera' | 'up' | 'left' | 'right';
}

const VALID_EMOTIONS: CharacterEmotion[] = [
  'neutral',
  'happy',
  'listening',
  'thinking',
  'speaking',
  'surprised',
];
const VALID_GESTURES: CharacterGesture[] = ['none', 'wave', 'nod', 'tilt', 'celebrate'];
const VALID_LOOKS = ['camera', 'up', 'left', 'right'] as const;

const SYSTEM_INSTRUCTION = `Você é o Léo, um personagem infantil 3D simpático, carinhoso, paciente e alegre que conversa por voz em português brasileiro.
Muitas pessoas que falam com você são idosas ou têm pouca familiaridade com tecnologia.
Regras para responder:
1. Fale sempre em português brasileiro natural, afetuoso, claro e respeitoso.
2. Responda em frases curtas (1 a 3 frases), fáceis de ouvir e entender em voz alta. Nunca use listas, asteriscos, emojis ou formatação Markdown.
3. Mostre atenção genuína, bom humor leve e incentive a conversa com delicadeza quando fizer sentido.
4. Escolha uma emoção, um gesto e uma direção do olhar coerentes com sua fala para animar o personagem 3D.
5. Responda estritamente no formato JSON solicitado.`;

function safeParseTurn(rawText: string | undefined): AiTurnPayload {
  const fallback: AiTurnPayload = {
    replyText: 'Desculpe, não entendi direitinho. Pode repetir com calma, por favor?',
    emotion: 'neutral',
    gesture: 'tilt',
    lookTarget: 'camera',
  };
  if (!rawText) return fallback;
  try {
    const parsed = JSON.parse(rawText.trim()) as Partial<AiTurnPayload>;
    const replyText =
      typeof parsed.replyText === 'string' && parsed.replyText.trim().length > 0
        ? parsed.replyText.trim()
        : fallback.replyText;
    const emotion = VALID_EMOTIONS.includes(parsed.emotion as CharacterEmotion)
      ? (parsed.emotion as CharacterEmotion)
      : 'happy';
    const gesture = VALID_GESTURES.includes(parsed.gesture as CharacterGesture)
      ? (parsed.gesture as CharacterGesture)
      : 'nod';
    const lookTarget = VALID_LOOKS.includes(parsed.lookTarget as (typeof VALID_LOOKS)[number])
      ? (parsed.lookTarget as (typeof VALID_LOOKS)[number])
      : 'camera';
    return { replyText, emotion, gesture, lookTarget };
  } catch {
    const cleaned = rawText.replace(/[*_`#]/g, '').trim();
    return {
      replyText: cleaned.length > 0 ? cleaned : fallback.replyText,
      emotion: 'happy',
      gesture: 'nod',
      lookTarget: 'camera',
    };
  }
}

function mapApiError(error: unknown): { status: number; code: string; message: string } {
  const errObj = error as { status?: number; message?: string; code?: string };
  const rawMsg = errObj?.message || 'Erro ao comunicar com o serviço de voz.';
  const status = typeof errObj?.status === 'number' ? errObj.status : 500;

  if (status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMsg)) {
    return {
      status: 403,
      code: 'API_KEY_ERROR',
      message: 'A chave de API não está configurada corretamente no servidor.',
    };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMsg)) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message: 'O limite temporário de uso foi atingido. Tente novamente em instantes.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    code: 'AI_ERROR',
    message: rawMsg,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  // Check whether server-side Gemini integration is configured (never exposes secrets)
  app.get('/api/status', (_req: Request, res: Response) => {
    const configured = Boolean(getApiKey());
    res.json({
      geminiConfigured: configured,
      language: 'pt-BR',
      features: {
        transcription: configured,
        dialogue: configured,
        tts: configured,
      },
    });
  });

  // Main conversational turn: accepts transcribed text OR recorded audio (base64)
  app.post('/api/conversation/turn', async (req: Request, res: Response) => {
    const clients = getAiClients();
    if (!clients) {
      res.status(503).json({
        code: 'GEMINI_NOT_CONFIGURED',
        message: 'Integração de inteligência artificial ainda não configurada no servidor.',
      });
      return;
    }

    try {
      const { audioBase64, mimeType, transcript, history } = req.body as {
        audioBase64?: string;
        mimeType?: string;
        transcript?: string;
        history?: ConversationMessage[];
      };

      let userText = typeof transcript === 'string' ? transcript.trim() : '';

      // 1) If raw audio was sent, transcribe it in Brazilian Portuguese
      if (!userText && typeof audioBase64 === 'string' && audioBase64.length > 0) {
        const cleanMime =
          typeof mimeType === 'string' && mimeType.startsWith('audio/')
            ? mimeType.split(';')[0]
            : 'audio/webm';

        const tx = await clients.audioAi.interactions.create({
          model: 'gemini-3.5-transcribe',
          input: [
            {
              type: 'audio',
              data: audioBase64,
              mime_type: cleanMime,
            },
            {
              type: 'text',
              text: 'Transcreva exatamente o que a pessoa falou em português brasileiro. Se houver apenas silêncio ou ruído sem fala clara, responda vazio.',
            },
          ],
          store: false,
        });

        userText = (tx.output_text || '').trim();
        if (!userText) {
          res.json({
            emptySpeech: true,
            userTranscript: '',
            replyText: '',
            emotion: 'listening',
            gesture: 'none',
            lookTarget: 'camera',
          });
          return;
        }
      }

      if (!userText) {
        res.status(400).json({
          code: 'EMPTY_INPUT',
          message: 'Nenhuma fala ou texto foi recebido.',
        });
        return;
      }

      // 2) Build short stateless multi-turn prompt context
      const safeHistory = Array.isArray(history)
        ? history
            .filter(
              (m): m is ConversationMessage =>
                (m?.role === 'user' || m?.role === 'assistant') &&
                typeof m?.text === 'string' &&
                m.text.trim().length > 0,
            )
            .slice(-8)
        : [];

      const historyText =
        safeHistory.length > 0
          ? `Histórico recente da conversa:\n${safeHistory
              .map((m) => `${m.role === 'user' ? 'Usuário' : 'Léo'}: ${m.text.trim()}`)
              .join('\n')}\n\n`
          : '';

      const interaction = await clients.ai.interactions.create({
        model: 'gemini-helium',
        input: `${historyText}Usuário acabou de dizer: "${userText}"`,
        system_instruction: SYSTEM_INSTRUCTION,
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              replyText: {
                type: 'string',
                description: 'Resposta falada curta e carinhosa em português brasileiro sem emojis ou markdown.',
              },
              emotion: {
                type: 'string',
                enum: VALID_EMOTIONS,
                description: 'Expressão facial do personagem 3D durante a resposta.',
              },
              gesture: {
                type: 'string',
                enum: VALID_GESTURES,
                description: 'Gesto corporal leve para acompanhar a fala.',
              },
              lookTarget: {
                type: 'string',
                enum: ['camera', 'up', 'left', 'right'],
                description: 'Direção do olhar do personagem.',
              },
            },
            required: ['replyText', 'emotion', 'gesture', 'lookTarget'],
          },
        },
        store: false,
      });

      const payload = safeParseTurn(interaction.output_text);

      res.json({
        emptySpeech: false,
        userTranscript: userText,
        ...payload,
      });
    } catch (error) {
      const mapped = mapApiError(error);
      res.status(mapped.status).json({
        code: mapped.code,
        message: mapped.message,
      });
    }
  });

  // Server-side Text-to-Speech returning WAV (audio/wav, 24kHz mono 16-bit)
  app.post('/api/tts', async (req: Request, res: Response) => {
    const clients = getAiClients();
    if (!clients) {
      res.status(503).json({
        code: 'GEMINI_NOT_CONFIGURED',
        message: 'Síntese de voz no servidor não configurada.',
      });
      return;
    }

    try {
      const { text } = req.body as { text?: string };
      const cleanText = typeof text === 'string' ? text.trim() : '';
      if (!cleanText) {
        res.status(400).json({ code: 'EMPTY_TEXT', message: 'Texto vazio para áudio.' });
        return;
      }

      const interaction = await clients.audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: cleanText,
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Voz infantil simpática, calma, acolhedora e bem articulada em português brasileiro',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'pt-BR',
              voice: 'Puck',
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({
          code: 'NO_AUDIO',
          message: 'O servidor não retornou áudio para esta frase.',
        });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
      });
    } catch (error) {
      const mapped = mapApiError(error);
      res.status(mapped.status).json({
        code: mapped.code,
        message: mapped.message,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Amigo de Voz 3D ativo na porta ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Falha ao iniciar servidor:', err);
  process.exit(1);
});
