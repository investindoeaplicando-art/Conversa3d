import type * as THREE from 'three';

export type CharacterEmotion =
  | 'neutral'
  | 'happy'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'surprised';

export type CharacterGesture = 'none' | 'wave' | 'nod' | 'tilt' | 'celebrate';

export type LookTarget = 'camera' | 'up' | 'left' | 'right';

export type AvatarSourceType = 'procedural' | 'vrm';

export interface CharacterBehaviorCommand {
  emotion?: CharacterEmotion;
  gesture?: CharacterGesture;
  lookTarget?: LookTarget;
  /** Temporary lip-sync openness override (0 to 1) driven by audio playback amplitude */
  speechAmplitude?: number;
  /** User microphone activity (0 to 1) so the character reacts attentively while listening */
  listenerAmplitude?: number;
}

export interface AvatarRuntimeState {
  emotion: CharacterEmotion;
  gesture: CharacterGesture;
  lookTarget: LookTarget;
  isSpeaking: boolean;
  isListening: boolean;
  isProcessing: boolean;
  speechAmplitude: number;
  listenerAmplitude: number;
  blinkWeight: number;
  elapsed: number;
  delta: number;
}

/**
 * Unified contract implemented by both the built-in procedural 3D child character
 * and loaded @pixiv/three-vrm avatars so animation logic stays 100% decoupled.
 */
export interface CharacterRig {
  sourceType: AvatarSourceType;
  displayName: string;
  root: THREE.Object3D;
  update(state: AvatarRuntimeState): void;
  dispose(): void;
}
