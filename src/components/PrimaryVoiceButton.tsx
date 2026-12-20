import { MessageCircleMore, Mic, Volume2 } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import type { ConversationState } from '../types/conversation';

interface PrimaryVoiceButtonProps {
  state: ConversationState;
  micLevel: number;
  speakerLevel: number;
  onClick: () => void;
}

/**
 * Large, high-contrast, circular primary voice control designed for effortless
 * one-tap accessibility (including elderly users).
 */
export function PrimaryVoiceButton({
  state,
  micLevel,
  speakerLevel,
  onClick,
}: PrimaryVoiceButtonProps) {
  const label = APP_CONFIG.buttonLabels[state];

  const isListening = state === 'listening';
  const isProcessing = state === 'processing';
  const isSpeaking = state === 'speaking';

  // Color palette tuned for both user brief and WCAG AA/AAA readability
  const surfaceClass = isSpeaking
    ? 'bg-[#D9540D] hover:bg-[#C2410C] text-white shadow-[0_14px_34px_rgba(217,84,13,0.28)]'
    : isListening
      ? 'bg-[#15803D] hover:bg-[#166534] text-white shadow-[0_14px_34px_rgba(21,128,61,0.28)]'
      : isProcessing
        ? 'bg-[#166534] text-white shadow-[0_12px_28px_rgba(22,101,52,0.22)]'
        : 'bg-[#7BE39A] hover:bg-[#62D886] text-[#0B3018] shadow-[0_12px_30px_rgba(34,197,94,0.22)]';

  const reactiveScale = isListening
    ? 1 + Math.min(0.28, micLevel * 0.34)
    : isSpeaking
      ? 1 + Math.min(0.26, speakerLevel * 0.32)
      : 1;

  const Icon = isSpeaking ? Volume2 : isProcessing ? MessageCircleMore : Mic;

  const ariaAction =
    state === 'idle' || state === 'ended'
      ? 'Iniciar conversa por voz'
      : isSpeaking
        ? 'Interromper resposta e voltar a falar'
        : isListening
          ? 'Microfone ativo, ouvindo você'
          : 'Processando sua fala';

  return (
    <div className="relative flex items-center justify-center">
      {/* Ambient expanding rings strictly during active listening or speaking */}
      {isListening && (
        <>
          <span
            aria-hidden="true"
            className="voice-ring-animated pointer-events-none absolute inset-0 rounded-full bg-emerald-500/30"
          />
          <span
            aria-hidden="true"
            className="voice-ring-animated-delayed pointer-events-none absolute inset-0 rounded-full bg-emerald-400/25"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-2 rounded-full bg-emerald-500/18 transition-transform duration-100 ease-out"
            style={{ transform: `scale(${reactiveScale})` }}
          />
        </>
      )}

      {isSpeaking && (
        <>
          <span
            aria-hidden="true"
            className="voice-ring-animated pointer-events-none absolute inset-0 rounded-full bg-orange-500/30"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-2 rounded-full bg-orange-400/22 transition-transform duration-100 ease-out"
            style={{ transform: `scale(${reactiveScale})` }}
          />
        </>
      )}

      {/* Subtle rotating progress arc during processing */}
      {isProcessing && (
        <span
          aria-hidden="true"
          className="voice-arc-spinner pointer-events-none absolute -inset-3 rounded-full border-[5px] border-emerald-200 border-t-emerald-700"
        />
      )}

      <button
        type="button"
        onClick={onClick}
        aria-label={ariaAction}
        aria-live="polite"
        className={`relative z-10 flex h-[184px] w-[184px] sm:h-[200px] sm:w-[200px] cursor-pointer flex-col items-center justify-center gap-2.5 rounded-full border-[8px] border-white px-5 text-center transition-all duration-200 ease-out active:scale-[0.95] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-offset-4 ${
          isSpeaking ? 'focus-visible:ring-orange-500' : 'focus-visible:ring-emerald-600'
        } ${surfaceClass}`}
      >
        <Icon
          className="h-10 w-10 sm:h-11 sm:w-11 shrink-0"
          strokeWidth={2.2}
          aria-hidden="true"
        />
        <span className="font-display text-[17px] sm:text-[18px] font-bold leading-[1.15] tracking-wide">
          {label}
        </span>
      </button>
    </div>
  );
}
