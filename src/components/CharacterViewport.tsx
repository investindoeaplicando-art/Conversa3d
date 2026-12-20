import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { ThreeSceneManager } from '../character/threeSceneManager';
import { Upload } from 'lucide-react';

interface CharacterViewportProps {
  onSceneReady: (manager: ThreeSceneManager) => void;
  onDropVrmFile?: (file: File) => void;
}

/**
 * Isolated WebGL canvas host that mounts ThreeSceneManager once
 * so React conversation state updates never interrupt 3D rendering.
 */
export function CharacterViewport({ onSceneReady, onDropVrmFile }: CharacterViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onSceneReadyRef = useRef(onSceneReady);
  onSceneReadyRef.current = onSceneReady;

  const [contextLost, setContextLost] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const manager = new ThreeSceneManager(container, {
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false),
    });
    onSceneReadyRef.current(manager);

    return () => {
      manager.dispose();
    };
  }, []);

  const handleDragOver = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      if (!onDropVrmFile) return;
      e.preventDefault();
      if (!isDragging) setIsDragging(true);
    },
    [isDragging, onDropVrmFile],
  );

  const handleDragLeave = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDragging(false);
      if (!onDropVrmFile) return;
      const file = e.dataTransfer.files?.[0];
      if (file && file.name.toLowerCase().endsWith('.vrm')) {
        onDropVrmFile(file);
      }
    },
    [onDropVrmFile],
  );

  return (
    <div
      className="relative w-full h-full bg-white select-none"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div
        ref={mountRef}
        className="w-full h-full"
        role="img"
        aria-label="Personagem infantil 3D animado no centro da tela"
      />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/95 p-6 text-center">
          <p className="text-lg font-medium text-slate-700">
            Restaurando a imagem 3D do personagem…
          </p>
        </div>
      )}

      {isDragging && (
        <div className="pointer-events-none absolute inset-4 flex flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-emerald-500 bg-white/92 text-center">
          <Upload className="h-10 w-10 text-emerald-700" aria-hidden="true" />
          <p className="text-xl font-semibold text-slate-900">
            Solte o arquivo .vrm aqui
          </p>
        </div>
      )}
    </div>
  );
}
