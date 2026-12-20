/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useRef, useState } from 'react';
import { Square, UserRound } from 'lucide-react';
import { createProceduralChildAvatar } from './character/proceduralChildAvatar';
import type { ThreeSceneManager } from './character/threeSceneManager';
import { loadVrmCharacter } from './character/vrmCharacterLoader';
import { CharacterViewport } from './components/CharacterViewport';
import { PrimaryVoiceButton } from './components/PrimaryVoiceButton';
import { VrmLoaderModal } from './components/VrmLoaderModal';
import { APP_CONFIG } from './config/appConfig';
import { useConversationController } from './hooks/useConversationController';
import type { AvatarSourceType, CharacterGesture } from './types/character';

export default function App() {
  const sceneManagerRef = useRef<ThreeSceneManager | null>(null);

  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [activeAvatarName, setActiveAvatarName] = useState<string>(APP_CONFIG.characterName);
  const [activeSourceType, setActiveSourceType] = useState<AvatarSourceType>('procedural');
  const [vrmLoading, setVrmLoading] = useState(false);
  const [vrmError, setVrmError] = useState<string | null>(null);

  const conversation = useConversationController({
    onStateChange: (nextState) => {
      sceneManagerRef.current?.controller.setConversationState(nextState);
    },
    onBehaviorCommand: (cmd) => {
      sceneManagerRef.current?.controller.applyBehaviorCommand(cmd);
    },
    onSpeechAmplitude: (level) => {
      sceneManagerRef.current?.controller.setSpeechAmplitude(level);
    },
    onListenerAmplitude: (level) => {
      sceneManagerRef.current?.controller.setListenerAmplitude(level);
    },
  });

  const handleSceneReady = useCallback((manager: ThreeSceneManager) => {
    sceneManagerRef.current = manager;
  }, []);

  const handleUploadVrmFile = useCallback(async (file: File) => {
    const manager = sceneManagerRef.current;
    if (!manager) return;

    setVrmLoading(true);
    setVrmError(null);
    try {
      const vrmRig = await loadVrmCharacter(file);
      manager.setCharacterRig(vrmRig);
      setActiveAvatarName(vrmRig.displayName);
      setActiveSourceType('vrm');
      manager.controller.triggerGesture('wave', 1.8);
      setAvatarModalOpen(false);
    } catch (err) {
      setVrmError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar este arquivo VRM.',
      );
    } finally {
      setVrmLoading(false);
    }
  }, []);

  const handleResetDefaultAvatar = useCallback(() => {
    const manager = sceneManagerRef.current;
    if (!manager) return;
    const defaultRig = createProceduralChildAvatar(4);
    manager.setCharacterRig(defaultRig);
    setActiveAvatarName(APP_CONFIG.characterName);
    setActiveSourceType('procedural');
    setVrmError(null);
    manager.controller.triggerGesture('wave', 1.8);
  }, []);

  const handleTriggerGesture = useCallback((gesture: CharacterGesture) => {
    sceneManagerRef.current?.controller.triggerGesture(gesture, 2.0);
  }, []);

  const isDemoActive = conversation.isActive && conversation.mode === 'demo';
  const showDemoHintWhenIdle =
    !conversation.isActive &&
    conversation.serverStatus !== null &&
    !conversation.serverStatus.geminiConfigured;

  return (
    <div className="flex h-[100dvh] w-full flex-col bg-white text-slate-900">
      {/* Minimal, uncluttered header */}
      <header className="relative z-20 flex shrink-0 items-center justify-between px-5 pt-4 pb-2 sm:px-8 sm:pt-5">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          {activeAvatarName}
        </h1>

        <button
          type="button"
          onClick={() => setAvatarModalOpen(true)}
          aria-label="Trocar personagem 3D ou abrir arquivo VRM"
          className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full px-3.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <UserRound className="h-5 w-5" aria-hidden="true" />
          <span>Trocar boneco</span>
        </button>
      </header>

      {/* Center stage: unobstructed 3D character on pure white background */}
      <main className="relative min-h-0 flex-1 w-full bg-white">
        <CharacterViewport
          onSceneReady={handleSceneReady}
          onDropVrmFile={handleUploadVrmFile}
        />
      </main>

      {/* Accessible bottom control area with caption, large circular button, and clear end action */}
      <footer className="relative z-20 flex shrink-0 flex-col items-center bg-white px-5 pt-2 pb-6 sm:pb-8">
        {/* Transparent mode notice (unboxed text, never pretending demo is real AI) */}
        {(isDemoActive || showDemoHintWhenIdle) && (
          <p className="mb-1.5 text-center text-sm font-medium text-slate-500">
            {isDemoActive
              ? 'Modo demonstração · sem microfone real'
              : 'Modo demonstração · voz com IA ainda não configurada'}
          </p>
        )}

        {/* Large, friendly live caption / guidance line */}
        <p
          aria-live="polite"
          className="mb-5 min-h-[2.75rem] max-w-xl text-center text-lg font-medium leading-snug text-slate-800 sm:text-xl [text-wrap:balance]"
        >
          {conversation.activeCaption}
        </p>

        {/* Friendly error banner if mic permission is denied or API fails */}
        {conversation.errorMessage && (
          <div
            role="alert"
            className="mb-4 max-w-md rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-center text-sm font-medium text-red-900"
          >
            <p>{conversation.errorMessage}</p>
            {!conversation.isActive && (
              <button
                type="button"
                onClick={conversation.startDemoConversation}
                className="mt-2 cursor-pointer font-semibold text-red-900 underline underline-offset-4 hover:text-red-700"
              >
                Testar em modo demonstração
              </button>
            )}
          </div>
        )}

        {/* Primary circular voice button */}
        <PrimaryVoiceButton
          state={conversation.state}
          micLevel={conversation.micLevel}
          speakerLevel={conversation.speakerLevel}
          onClick={conversation.handlePrimaryButtonClick}
        />

        {/* Clear, accessible action below primary button */}
        <div className="mt-5 flex min-h-[50px] items-center justify-center">
          {conversation.isActive ? (
            <button
              type="button"
              onClick={conversation.endConversation}
              className="flex min-h-[50px] cursor-pointer items-center justify-center gap-2.5 rounded-full border-2 border-slate-300 bg-white px-7 py-2.5 text-base font-semibold text-slate-900 transition-colors hover:border-slate-400 hover:bg-slate-50 active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-700 focus-visible:ring-offset-2"
            >
              <Square className="h-4 w-4 fill-slate-900" aria-hidden="true" />
              <span>Encerrar conversa</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={conversation.startDemoConversation}
              className="min-h-[44px] cursor-pointer px-4 text-base font-medium text-slate-600 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-slate-900 hover:decoration-slate-500 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-lg"
            >
              Testar em modo demonstração
            </button>
          )}
        </div>
      </footer>

      <VrmLoaderModal
        open={avatarModalOpen}
        onClose={() => setAvatarModalOpen(false)}
        activeAvatarName={
          activeSourceType === 'vrm'
            ? `${activeAvatarName} (.vrm)`
            : 'Léo (Personagem 3D integrado)'
        }
        activeSourceType={activeSourceType}
        loading={vrmLoading}
        loadError={vrmError}
        geminiConfigured={Boolean(conversation.serverStatus?.geminiConfigured)}
        onUploadVrmFile={handleUploadVrmFile}
        onResetDefaultAvatar={handleResetDefaultAvatar}
        onTriggerGesture={handleTriggerGesture}
      />
    </div>
  );
}
