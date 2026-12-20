import type {
  AvatarRuntimeState,
  CharacterBehaviorCommand,
  CharacterEmotion,
  CharacterGesture,
  CharacterRig,
  LookTarget,
} from '../types/character';
import type { ConversationState } from '../types/conversation';

/**
 * Decoupled character animation controller.
 * Manages natural blinking, gesture timing, gaze habits, and behavior commands
 * independent of whether the active rig is the built-in child avatar or a loaded VRM.
 */
export class CharacterController {
  private rig: CharacterRig | null = null;

  private emotion: CharacterEmotion = 'happy';
  private gesture: CharacterGesture = 'none';
  private gestureUntil = 0;
  private lookTarget: LookTarget = 'camera';

  private conversationState: ConversationState = 'idle';
  private speechAmplitude = 0;
  private listenerAmplitude = 0;

  // Natural randomized blinking state
  private nextBlinkAt = 2.4;
  private blinkStartAt = -1;
  private blinkDuration = 0.16;

  private elapsed = 0;

  public setRig(rig: CharacterRig): void {
    this.rig = rig;
  }

  public setConversationState(state: ConversationState): void {
    const prev = this.conversationState;
    this.conversationState = state;

    if (state === 'idle' || state === 'ended') {
      this.emotion = 'happy';
      this.lookTarget = 'camera';
      if (prev === 'listening' || prev === 'speaking' || prev === 'processing') {
        this.triggerGesture('wave', 1.6);
      }
    } else if (state === 'listening') {
      this.emotion = 'listening';
      this.lookTarget = 'camera';
    } else if (state === 'processing') {
      this.emotion = 'thinking';
      this.lookTarget = 'up';
    } else if (state === 'speaking') {
      if (this.emotion === 'thinking' || this.emotion === 'listening') {
        this.emotion = 'happy';
      }
      this.lookTarget = 'camera';
    }
  }

  public applyBehaviorCommand(command: CharacterBehaviorCommand): void {
    if (command.emotion) this.emotion = command.emotion;
    if (command.lookTarget) this.lookTarget = command.lookTarget;
    if (command.gesture && command.gesture !== 'none') {
      const duration = command.gesture === 'celebrate' ? 2.1 : command.gesture === 'wave' ? 2.0 : 1.7;
      this.triggerGesture(command.gesture, duration);
    }
    if (typeof command.speechAmplitude === 'number') {
      this.speechAmplitude = command.speechAmplitude;
    }
    if (typeof command.listenerAmplitude === 'number') {
      this.listenerAmplitude = command.listenerAmplitude;
    }
  }

  public triggerGesture(gesture: CharacterGesture, durationSec = 1.9): void {
    this.gesture = gesture;
    this.gestureUntil = this.elapsed + durationSec;
  }

  public setSpeechAmplitude(value: number): void {
    this.speechAmplitude = Math.max(0, Math.min(1, value));
  }

  public setListenerAmplitude(value: number): void {
    this.listenerAmplitude = Math.max(0, Math.min(1, value));
  }

  public update(delta: number): void {
    if (!this.rig) return;
    const clampedDelta = Math.min(delta, 0.05);
    this.elapsed += clampedDelta;

    if (this.gesture !== 'none' && this.elapsed >= this.gestureUntil) {
      this.gesture = 'none';
    }

    const blinkWeight = this.computeBlinkWeight(this.elapsed);

    const runtimeState: AvatarRuntimeState = {
      emotion: this.emotion,
      gesture: this.gesture,
      lookTarget: this.lookTarget,
      isSpeaking: this.conversationState === 'speaking',
      isListening: this.conversationState === 'listening',
      isProcessing: this.conversationState === 'processing',
      speechAmplitude: this.speechAmplitude,
      listenerAmplitude: this.listenerAmplitude,
      blinkWeight,
      elapsed: this.elapsed,
      delta: clampedDelta,
    };

    this.rig.update(runtimeState);
  }

  private computeBlinkWeight(now: number): number {
    if (this.blinkStartAt < 0 && now >= this.nextBlinkAt) {
      this.blinkStartAt = now;
      this.blinkDuration = 0.14 + Math.random() * 0.05;
    }

    if (this.blinkStartAt >= 0) {
      const p = (now - this.blinkStartAt) / this.blinkDuration;
      if (p >= 1) {
        this.blinkStartAt = -1;
        // Occasional double blink feels wonderfully alive
        const quickFollowUp = Math.random() < 0.16;
        this.nextBlinkAt = now + (quickFollowUp ? 0.22 : 2.2 + Math.random() * 3.1);
        return 0;
      }
      // Smooth bell curve close-open
      return Math.sin(p * Math.PI);
    }

    return 0;
  }
}
