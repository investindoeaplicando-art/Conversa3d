/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Menu, Settings, Square, UserRound } from 'lucide-react';
import { createProceduralChildAvatar } from './character/proceduralChildAvatar';
import type { ThreeSceneManager } from './character/threeSceneManager';
import { loadVrmCharacter } from './character/vrmCharacterLoader';
import { CharacterViewport } from './components/CharacterViewport';
import { PrimaryVoiceButton } from './components/PrimaryVoiceButton';
import { VrmLoaderModal, type ModalSection } from './components/VrmLoaderModal';
import { APP_CONFIG } from './config/appConfig';
import { useConversationController } from './hooks/useConversationController';
import type { AvatarSourceType, CharacterGesture } from './types/character';

export default function App() {
  const sceneManagerRef = useRef<ThreeSceneManager | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalSection, setModalSection] = useState<ModalSection>('avatar');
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

  // Close top-right dropdown when tapping outside or pressing Escape
  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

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
      setModalOpen(false);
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

  const openMenuSection = useCallback((section: ModalSection) => {
    setMenuOpen(false);
    setModalSection(section);
    setModalOpen(true);
  }, []);

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-white text-slate-900">
      {/* Screen-reader live region preserves accessibility without cluttering the screen */}
      <p aria-live="polite" className="sr-only">
        {conversation.activeCaption}
      </p>

      {/* Full-viewport 3D character layer so legs extend naturally behind the floating voice button */}
      <main className="absolute inset-0 z-0 bg-white">
        <CharacterViewport
          onSceneReady={handleSceneReady}
          onDropVrmFile={handleUploadVrmFile}
        />
      </main>

      {/* Discreet top-right hamburger menu button */}
      <div
        ref={menuContainerRef}
        className="fixed top-4 right-4 z-30 sm:top-5 sm:right-5"
      >
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="Abrir menu"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-white/90 text-slate-800 transition-colors hover:bg-slate-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <Menu className="h-7 w-7" strokeWidth={2.2} aria-hidden="true" />
        </button>

        {menuOpen && (
          <div
            role="menu"
            aria-label="Opções"
            className="absolute right-0 mt-2 w-56 origin-top-right rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-[0_12px_32px_rgba(15,23,42,0.12)]"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => openMenuSection('avatar')}
              className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 rounded-xl px-4 text-left text-base font-medium text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              <UserRound className="h-5 w-5 text-slate-600" aria-hidden="true" />
              <span>Trocar avatar</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => openMenuSection('settings')}
              className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 rounded-xl px-4 text-left text-base font-medium text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              <Settings className="h-5 w-5 text-slate-600" aria-hidden="true" />
              <span>Configurações</span>
            </button>
          </div>
        )}
      </div>

      {/* Floating bottom voice control layered visibly in front of the character's lower legs */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center px-5 pb-6 sm:pb-8">
        {conversation.errorMessage && (
          <div
            role="alert"
            className="pointer-events-auto mb-3 max-w-sm rounded-2xl border border-red-200 bg-red-50/95 px-4 py-2.5 text-center text-sm font-medium text-red-900 shadow-sm"
          >
            <p>{conversation.errorMessage}</p>
            <button
              type="button"
              onClick={conversation.clearError}
              className="mt-1.5 cursor-pointer text-xs font-semibold text-red-900 underline underline-offset-2"
            >
              Fechar aviso
            </button>
          </div>
        )}

        <div className="pointer-events-auto">
          <PrimaryVoiceButton
            state={conversation.state}
            micLevel={conversation.micLevel}
            speakerLevel={conversation.speakerLevel}
            onClick={conversation.handlePrimaryButtonClick}
          />
        </div>

        {conversation.isActive && (
          <div className="pointer-events-auto mt-3.5">
            <button
              type="button"
              onClick={conversation.endConversation}
              className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2.5 rounded-full border-2 border-slate-300 bg-white/95 px-7 py-2 text-base font-semibold text-slate-900 shadow-sm transition-colors hover:border-slate-400 hover:bg-slate-50 active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-700 focus-visible:ring-offset-2"
            >
              <Square className="h-4 w-4 fill-slate-900" aria-hidden="true" />
              <span>Encerrar conversa</span>
            </button>
          </div>
        )}
      </div>

      <VrmLoaderModal
        open={modalOpen}
        section={modalSection}
        onClose={() => setModalOpen(false)}
        activeAvatarName={
          activeSourceType === 'vrm'
            ? `${activeAvatarName} (.vrm)`
            : 'Personagem 3D padrão'
        }
        activeSourceType={activeSourceType}
        loading={vrmLoading}
        loadError={vrmError}
        geminiConfigured={Boolean(conversation.serverStatus?.geminiConfigured)}
        isConversationActive={conversation.isActive}
        onUploadVrmFile={handleUploadVrmFile}
        onResetDefaultAvatar={handleResetDefaultAvatar}
        onTriggerGesture={handleTriggerGesture}
        onStartDemoMode={conversation.startDemoConversation}
      />
    </div>
  );
}
