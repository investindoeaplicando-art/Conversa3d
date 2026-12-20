import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchServerStatus,
  sendConversationTurn,
  synthesizeSpeech,
} from '../ai/conversationClient';
import { DEMO_SCRIPT } from '../ai/demoConversation';
import { AudioCaptureController, type UtteranceResult } from '../audio/audioCapture';
import { AudioPlaybackController } from '../audio/audioPlayback';
import { APP_CONFIG } from '../config/appConfig';
import type { CharacterBehaviorCommand } from '../types/character';
import type {
  ConversationMessage,
  ConversationMode,
  ConversationState,
  ServerStatus,
} from '../types/conversation';

export interface UseConversationControllerArgs {
  onStateChange?: (state: ConversationState) => void;
  onBehaviorCommand?: (cmd: CharacterBehaviorCommand) => void;
  onSpeechAmplitude?: (level: number) => void;
  onListenerAmplitude?: (level: number) => void;
}

export function useConversationController({
  onStateChange,
  onBehaviorCommand,
  onSpeechAmplitude,
  onListenerAmplitude,
}: UseConversationControllerArgs) {
  const [state, setState] = useState<ConversationState>('idle');
  const [mode, setMode] = useState<ConversationMode>('live');
  const [serverStatus, setServerStatus] = useState<ServerStatus | null>(null);
  const [activeCaption, setActiveCaption] = useState<string>(APP_CONFIG.stateHints.idle);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [speakerLevel, setSpeakerLevel] = useState(0);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);

  const stateRef = useRef<ConversationState>('idle');
  const modeRef = useRef<ConversationMode>('live');
  const sessionIdRef = useRef(0);
  const demoStepRef = useRef(0);
  const historyRef = useRef<ConversationMessage[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const demoTimerRef = useRef<number | null>(null);

  const captureRef = useRef<AudioCaptureController | null>(null);
  const playbackRef = useRef<AudioPlaybackController | null>(null);

  const onStateChangeRef = useRef(onStateChange);
  const onBehaviorRef = useRef(onBehaviorCommand);
  const onSpeechAmpRef = useRef(onSpeechAmplitude);
  const onListenerAmpRef = useRef(onListenerAmplitude);
  onStateChangeRef.current = onStateChange;
  onBehaviorRef.current = onBehaviorCommand;
  onSpeechAmpRef.current = onSpeechAmplitude;
  onListenerAmpRef.current = onListenerAmplitude;

  const updateState = useCallback((next: ConversationState) => {
    stateRef.current = next;
    setState(next);
    onStateChangeRef.current?.(next);
  }, []);

  const clearTimers = useCallback(() => {
    if (demoTimerRef.current !== null) {
      window.clearTimeout(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  const appendMessage = useCallback(
    (role: 'user' | 'assistant', text: string, isDemo = false) => {
      const msg: ConversationMessage = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role,
        text,
        timestamp: Date.now(),
        isDemo,
      };
      historyRef.current = [...historyRef.current.slice(-14), msg];
      setMessages(historyRef.current);
    },
    [],
  );

  // Check backend Gemini configuration on mount (no keys exposed)
  useEffect(() => {
    let active = true;
    fetchServerStatus().then((status) => {
      if (!active) return;
      setServerStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  // Create reusable playback controller
  useEffect(() => {
    playbackRef.current = new AudioPlaybackController({
      onAmplitudeChange: (level) => {
        setSpeakerLevel(level);
        onSpeechAmpRef.current?.(level);
      },
    });
    return () => {
      playbackRef.current?.dispose();
      playbackRef.current = null;
      captureRef.current?.stop();
      captureRef.current = null;
      clearTimers();
    };
  }, [clearTimers]);

  const stopSessionInternal = useCallback(
    (targetState: 'idle' | 'ended') => {
      sessionIdRef.current += 1;
      clearTimers();
      captureRef.current?.stop();
      captureRef.current = null;
      playbackRef.current?.stop();
      setMicLevel(0);
      setSpeakerLevel(0);
      onListenerAmpRef.current?.(0);
      onSpeechAmpRef.current?.(0);
      updateState(targetState);
      setActiveCaption(APP_CONFIG.stateHints[targetState]);
    },
    [clearTimers, updateState],
  );

  const endConversation = useCallback(() => {
    setErrorMessage(null);
    stopSessionInternal('ended');
    // Return gently to the clean idle prompt after showing brief ended confirmation
    const currentId = sessionIdRef.current;
    demoTimerRef.current = window.setTimeout(() => {
      if (sessionIdRef.current === currentId && stateRef.current === 'ended') {
        updateState('idle');
        setActiveCaption(APP_CONFIG.stateHints.idle);
      }
    }, 2400);
  }, [stopSessionInternal, updateState]);

  // Run one clearly labeled demonstrative cycle
  const runDemoCycle = useCallback(
    (activeSessionId: number) => {
      if (sessionIdRef.current !== activeSessionId || modeRef.current !== 'demo') return;

      updateState('listening');
      setActiveCaption('Simulando escuta — modo demonstração');

      // Gentle simulated listening ring movement
      const pulseStart = performance.now();
      const pulseInterval = window.setInterval(() => {
        if (sessionIdRef.current !== activeSessionId || stateRef.current !== 'listening') {
          window.clearInterval(pulseInterval);
          setMicLevel(0);
          onListenerAmpRef.current?.(0);
          return;
        }
        const t = (performance.now() - pulseStart) * 0.001;
        const level = Math.max(0.08, Math.min(0.85, 0.25 + Math.sin(t * 5.2) * 0.22 + Math.sin(t * 9.3) * 0.16));
        setMicLevel(level);
        onListenerAmpRef.current?.(level);
      }, 60);

      demoTimerRef.current = window.setTimeout(() => {
        window.clearInterval(pulseInterval);
        setMicLevel(0);
        onListenerAmpRef.current?.(0);

        if (sessionIdRef.current !== activeSessionId) return;
        const step = DEMO_SCRIPT[demoStepRef.current % DEMO_SCRIPT.length];
        demoStepRef.current += 1;

        appendMessage('user', step.userSimulatedPrompt, true);
        updateState('processing');
        setActiveCaption(APP_CONFIG.stateHints.processing);

        demoTimerRef.current = window.setTimeout(async () => {
          if (sessionIdRef.current !== activeSessionId) return;

          appendMessage('assistant', step.replyText, true);
          onBehaviorRef.current?.({
            emotion: step.emotion,
            gesture: step.gesture,
            lookTarget: step.lookTarget,
          });
          updateState('speaking');
          setActiveCaption(step.replyText);

          await playbackRef.current?.playDemoSpeech(step.replyText);

          if (sessionIdRef.current !== activeSessionId) return;
          // Continue the loop automatically until user ends conversation
          demoTimerRef.current = window.setTimeout(() => {
            runDemoCycle(activeSessionId);
          }, 420);
        }, APP_CONFIG.demoTimings.processingMs);
      }, APP_CONFIG.demoTimings.listeningMs);
    },
    [appendMessage, updateState],
  );

  // Process a real captured speech segment from the microphone
  const handleLiveUtterance = useCallback(
    async (utterance: UtteranceResult, activeSessionId: number) => {
      if (sessionIdRef.current !== activeSessionId || stateRef.current !== 'listening') {
        return;
      }

      // Mute microphone VAD while processing and replying to avoid self-echo
      captureRef.current?.setEchoGate(true);
      setMicLevel(0);
      onListenerAmpRef.current?.(0);

      updateState('processing');
      setActiveCaption(APP_CONFIG.stateHints.processing);
      setErrorMessage(null);

      const abortController = new AbortController();
      abortRef.current = abortController;

      try {
        const turn = await sendConversationTurn(
          {
            audioBase64: utterance.audioBase64,
            mimeType: utterance.mimeType,
            history: historyRef.current.map((m) => ({ role: m.role, text: m.text })),
          },
          abortController.signal,
        );

        if (sessionIdRef.current !== activeSessionId) return;

        if (turn.emptySpeech || !turn.replyText) {
          // Quiet background sound — seamlessly resume listening
          updateState('listening');
          setActiveCaption(APP_CONFIG.stateHints.listening);
          captureRef.current?.setEchoGate(false);
          return;
        }

        appendMessage('user', turn.userTranscript, false);
        appendMessage('assistant', turn.replyText, false);

        onBehaviorRef.current?.({
          emotion: turn.emotion,
          gesture: turn.gesture,
          lookTarget: turn.lookTarget,
        });

        // Request natural Brazilian Portuguese audio from our secure server endpoint
        const tts = await synthesizeSpeech(turn.replyText, abortController.signal);
        if (sessionIdRef.current !== activeSessionId) return;

        updateState('speaking');
        setActiveCaption(turn.replyText);

        await playbackRef.current?.playBase64Audio(tts.audioBase64, tts.mimeType);

        if (sessionIdRef.current !== activeSessionId) return;

        // Return automatically to continuous listening (echo-guard delay fades speaker tail)
        updateState('listening');
        setActiveCaption(APP_CONFIG.stateHints.listening);
        captureRef.current?.setEchoGate(false);
      } catch (err) {
        if (abortController.signal.aborted || sessionIdRef.current !== activeSessionId) {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Não consegui entender agora. Vamos tentar novamente?';
        setErrorMessage(message);
        updateState('listening');
        setActiveCaption(APP_CONFIG.stateHints.listening);
        captureRef.current?.setEchoGate(false);
      } finally {
        if (abortRef.current === abortController) {
          abortRef.current = null;
        }
      }
    },
    [appendMessage, updateState],
  );

  // Start real continuous voice conversation
  const startLiveConversation = useCallback(async () => {
    setErrorMessage(null);

    if (serverStatus && !serverStatus.geminiConfigured) {
      setErrorMessage(
        'A inteligência artificial de voz ainda não está configurada no servidor. Você pode testar agora no modo demonstração.',
      );
      return;
    }

    clearTimers();
    sessionIdRef.current += 1;
    const activeSessionId = sessionIdRef.current;
    modeRef.current = 'live';
    setMode('live');
    historyRef.current = [];
    setMessages([]);

    const capture = new AudioCaptureController({
      onVolumeChange: (level) => {
        if (stateRef.current === 'listening') {
          setMicLevel(level);
          onListenerAmpRef.current?.(level);
        }
      },
      onSpeechStart: () => {
        if (stateRef.current === 'listening') {
          setActiveCaption('Ouvindo você…');
        }
      },
      onUtteranceReady: (utterance) => {
        void handleLiveUtterance(utterance, activeSessionId);
      },
      onError: (err) => {
        if (sessionIdRef.current === activeSessionId) {
          setErrorMessage(err.message);
        }
      },
    });

    try {
      await capture.start();
      if (sessionIdRef.current !== activeSessionId) {
        capture.stop();
        return;
      }
      captureRef.current = capture;
      updateState('listening');
      setActiveCaption(APP_CONFIG.stateHints.listening);
      onBehaviorRef.current?.({ emotion: 'listening', gesture: 'wave', lookTarget: 'camera' });
    } catch (err) {
      capture.stop();
      const raw = err instanceof Error ? err.message : '';
      if (/Permission|NotAllowed|denied/i.test(raw)) {
        setErrorMessage(
          'Precisamos da sua permissão para usar o microfone. Você também pode testar em modo demonstração.',
        );
      } else {
        setErrorMessage(
          'Não foi possível acessar o microfone neste dispositivo. Experimente o modo demonstração.',
        );
      }
      updateState('idle');
      setActiveCaption(APP_CONFIG.stateHints.idle);
    }
  }, [clearTimers, handleLiveUtterance, serverStatus, updateState]);

  // Start clearly labeled demo mode
  const startDemoConversation = useCallback(() => {
    setErrorMessage(null);
    clearTimers();
    captureRef.current?.stop();
    captureRef.current = null;
    playbackRef.current?.stop();

    sessionIdRef.current += 1;
    const activeSessionId = sessionIdRef.current;
    modeRef.current = 'demo';
    setMode('demo');
    demoStepRef.current = 0;
    historyRef.current = [];
    setMessages([]);

    onBehaviorRef.current?.({ emotion: 'happy', gesture: 'wave', lookTarget: 'camera' });
    runDemoCycle(activeSessionId);
  }, [clearTimers, runDemoCycle]);

  // Interrupt current speech immediately and return to listening (barge-in)
  const interruptAndListen = useCallback(() => {
    if (stateRef.current !== 'speaking') return;
    clearTimers();
    playbackRef.current?.stop();
    setSpeakerLevel(0);
    onSpeechAmpRef.current?.(0);

    if (modeRef.current === 'demo') {
      runDemoCycle(sessionIdRef.current);
      return;
    }

    updateState('listening');
    setActiveCaption(APP_CONFIG.stateHints.listening);
    captureRef.current?.setEchoGate(false);
  }, [clearTimers, runDemoCycle, updateState]);

  // Single tactile primary button handler covering every state cleanly
  const handlePrimaryButtonClick = useCallback(() => {
    const current = stateRef.current;
    if (current === 'idle' || current === 'ended') {
      if (serverStatus && !serverStatus.geminiConfigured) {
        startDemoConversation();
      } else {
        void startLiveConversation();
      }
    } else if (current === 'speaking') {
      interruptAndListen();
    } else if (current === 'listening' && modeRef.current === 'demo') {
      // Allow quick manual advance in demo mode too
      clearTimers();
      const activeSessionId = sessionIdRef.current;
      const step = DEMO_SCRIPT[demoStepRef.current % DEMO_SCRIPT.length];
      demoStepRef.current += 1;
      setMicLevel(0);
      onListenerAmpRef.current?.(0);
      appendMessage('user', step.userSimulatedPrompt, true);
      updateState('processing');
      setActiveCaption(APP_CONFIG.stateHints.processing);

      demoTimerRef.current = window.setTimeout(async () => {
        if (sessionIdRef.current !== activeSessionId) return;
        appendMessage('assistant', step.replyText, true);
        onBehaviorRef.current?.({
          emotion: step.emotion,
          gesture: step.gesture,
          lookTarget: step.lookTarget,
        });
        updateState('speaking');
        setActiveCaption(step.replyText);
        await playbackRef.current?.playDemoSpeech(step.replyText);
        if (sessionIdRef.current !== activeSessionId) return;
        runDemoCycle(activeSessionId);
      }, 1100);
    }
  }, [
    appendMessage,
    clearTimers,
    interruptAndListen,
    runDemoCycle,
    serverStatus,
    startDemoConversation,
    startLiveConversation,
    updateState,
  ]);

  return {
    state,
    mode,
    serverStatus,
    activeCaption,
    errorMessage,
    micLevel,
    speakerLevel,
    messages,
    isActive: state === 'listening' || state === 'processing' || state === 'speaking',
    handlePrimaryButtonClick,
    startLiveConversation,
    startDemoConversation,
    endConversation,
    clearError: () => setErrorMessage(null),
  };
}
