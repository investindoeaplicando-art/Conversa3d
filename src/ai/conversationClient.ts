import type {
  ConversationMessage,
  ConversationTurnResponse,
  ServerStatus,
  TtsResponse,
} from '../types/conversation';

const DEFAULT_STATUS: ServerStatus = {
  geminiConfigured: false,
  language: 'pt-BR',
  features: {
    transcription: false,
    dialogue: false,
    tts: false,
  },
};

export async function fetchServerStatus(): Promise<ServerStatus> {
  try {
    const res = await fetch('/api/status', { method: 'GET' });
    if (!res.ok) return DEFAULT_STATUS;
    return (await res.json()) as ServerStatus;
  } catch {
    return DEFAULT_STATUS;
  }
}

export interface TurnRequestPayload {
  audioBase64?: string;
  mimeType?: string;
  transcript?: string;
  history: Pick<ConversationMessage, 'role' | 'text'>[];
}

export async function sendConversationTurn(
  payload: TurnRequestPayload,
  signal?: AbortSignal,
): Promise<ConversationTurnResponse> {
  const res = await fetch('/api/conversation/turn', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    let errorMsg = 'Não foi possível concluir a resposta agora.';
    try {
      const errBody = (await res.json()) as { message?: string };
      if (errBody?.message) errorMsg = errBody.message;
    } catch {
      // Keep default pt-BR message
    }
    throw new Error(errorMsg);
  }

  return (await res.json()) as ConversationTurnResponse;
}

export async function synthesizeSpeech(
  text: string,
  signal?: AbortSignal,
): Promise<TtsResponse> {
  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
    signal,
  });

  if (!res.ok) {
    let errorMsg = 'Não foi possível gerar o áudio da resposta.';
    try {
      const errBody = (await res.json()) as { message?: string };
      if (errBody?.message) errorMsg = errBody.message;
    } catch {
      // Keep default pt-BR message
    }
    throw new Error(errorMsg);
  }

  return (await res.json()) as TtsResponse;
}
