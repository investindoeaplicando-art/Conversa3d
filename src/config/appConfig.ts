import type { ConversationState } from '../types/conversation';

export const APP_CONFIG = {
  appName: 'Amigo de Voz',
  characterName: 'Léo',
  language: 'pt-BR',
  /** Voice Activity Detection & echo-suppression tuning (comfortable pauses for elderly users) */
  vad: {
    speechThreshold: 0.032,
    silenceDurationMs: 1450,
    minSpeechDurationMs: 380,
    maxUtteranceDurationMs: 25000,
    postSpeechEchoGuardMs: 420,
    sampleIntervalMs: 40,
  },
  /** Clear, accessible Brazilian Portuguese button labels */
  buttonLabels: {
    idle: 'INICIAR CONVERSA',
    listening: 'ESTOU TE OUVINDO',
    processing: 'ESTOU PENSANDO',
    speaking: 'ESTOU RESPONDENDO',
    ended: 'INICIAR CONVERSA',
  } satisfies Record<ConversationState, string>,
  /** Brief, friendly helper lines beneath the character */
  stateHints: {
    idle: 'Toque no botão verde para conversar',
    listening: 'Pode falar com calma, estou prestando atenção',
    processing: 'Só um instante, estou preparando a resposta',
    speaking: 'Toque no botão se quiser falar antes',
    ended: 'Conversa encerrada. Toque para começar de novo',
  } satisfies Record<ConversationState, string>,
  demoTimings: {
    listeningMs: 3200,
    processingMs: 1700,
  },
} as const;
