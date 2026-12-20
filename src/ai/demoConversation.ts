import type { CharacterEmotion, CharacterGesture, LookTarget } from '../types/character';

export interface DemoTurnStep {
  userSimulatedPrompt: string;
  replyText: string;
  emotion: CharacterEmotion;
  gesture: CharacterGesture;
  lookTarget: LookTarget;
}

/**
 * Clearly labeled demonstrative sequence used ONLY when Demo Mode is active
 * (e.g. Preview without microphone permission or without server AI configured).
 */
export const DEMO_SCRIPT: DemoTurnStep[] = [
  {
    userSimulatedPrompt: '(Demonstração) "Olá, Léo!"',
    replyText:
      'Olá! Que alegria falar com você! Este é o modo demonstração para você ver como eu escuto, penso e respondo.',
    emotion: 'happy',
    gesture: 'wave',
    lookTarget: 'camera',
  },
  {
    userSimulatedPrompt: '(Demonstração) "Como você funciona?"',
    replyText:
      'É bem simples! Você aperta o botão verde só uma vez e pode conversar naturalmente, no seu tempo, sem pressa.',
    emotion: 'speaking',
    gesture: 'nod',
    lookTarget: 'camera',
  },
  {
    userSimulatedPrompt: '(Demonstração) "Que legal, obrigado!"',
    replyText:
      'Por nada! Quando quiser encerrar, é só tocar em encerrar conversa logo abaixo do botão.',
    emotion: 'happy',
    gesture: 'celebrate',
    lookTarget: 'camera',
  },
];
