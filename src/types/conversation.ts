import type { CharacterEmotion, CharacterGesture, LookTarget } from './character';

export type ConversationState =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'ended';

export type ConversationMode = 'live' | 'demo';

export interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  isDemo?: boolean;
}

export interface ServerStatus {
  geminiConfigured: boolean;
  language: string;
  features: {
    transcription: boolean;
    dialogue: boolean;
    tts: boolean;
  };
}

export interface ConversationTurnResponse {
  emptySpeech: boolean;
  userTranscript: string;
  replyText: string;
  emotion: CharacterEmotion;
  gesture: CharacterGesture;
  lookTarget: LookTarget;
}

export interface TtsResponse {
  audioBase64: string;
  mimeType: string;
}
