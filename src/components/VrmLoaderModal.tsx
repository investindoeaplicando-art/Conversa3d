import { useRef } from 'react';
import { RotateCcw, Upload, X } from 'lucide-react';
import type { AvatarSourceType, CharacterGesture } from '../types/character';

interface VrmLoaderModalProps {
  open: boolean;
  onClose: () => void;
  activeAvatarName: string;
  activeSourceType: AvatarSourceType;
  loading: boolean;
  loadError: string | null;
  geminiConfigured: boolean;
  onUploadVrmFile: (file: File) => void;
  onResetDefaultAvatar: () => void;
  onTriggerGesture: (gesture: CharacterGesture) => void;
}

/**
 * Unobtrusive modal sheet kept completely out of the main screen so the default
 * experience stays pure, white, and effortless while allowing developers/caregivers
 * to swap in any .vrm character file or preview gestures.
 */
export function VrmLoaderModal({
  open,
  onClose,
  activeAvatarName,
  activeSourceType,
  loading,
  loadError,
  geminiConfigured,
  onUploadVrmFile,
  onResetDefaultAvatar,
  onTriggerGesture,
}: VrmLoaderModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/35 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="avatar-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <h2
            id="avatar-modal-title"
            className="font-display text-xl font-semibold text-slate-900"
          >
            Personagem 3D
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 pt-5">
          <div>
            <p className="text-sm text-slate-500">Modelo ativo</p>
            <p className="mt-0.5 text-base font-semibold text-slate-900">
              {activeAvatarName}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              Voz com IA:{' '}
              {geminiConfigured
                ? 'Conectada ao servidor seguro'
                : 'Ainda não configurada (modo demonstração disponível)'}
            </p>
          </div>

          <div className="space-y-2.5">
            <input
              ref={inputRef}
              type="file"
              accept=".vrm"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onUploadVrmFile(file);
                }
                e.target.value = '';
              }}
            />

            <button
              type="button"
              disabled={loading}
              onClick={() => inputRef.current?.click()}
              className="flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-slate-900 px-5 py-3 text-base font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
            >
              <Upload className="h-5 w-5" aria-hidden="true" />
              <span>{loading ? 'Carregando modelo VRM…' : 'Carregar arquivo .vrm'}</span>
            </button>

            {activeSourceType === 'vrm' && (
              <button
                type="button"
                onClick={onResetDefaultAvatar}
                className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-2.5 text-base font-medium text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Voltar para o Léo</span>
              </button>
            )}

            {loadError && (
              <p className="text-sm font-medium text-red-700" role="alert">
                {loadError}
              </p>
            )}
          </div>

          <div className="border-t border-slate-100 pt-4">
            <p className="mb-3 text-sm font-medium text-slate-600">Testar gestos</p>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { id: 'wave', label: 'Acenar' },
                  { id: 'nod', label: 'Concordar' },
                  { id: 'tilt', label: 'Curioso' },
                  { id: 'celebrate', label: 'Comemorar' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTriggerGesture(item.id)}
                  className="min-h-[44px] cursor-pointer rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
