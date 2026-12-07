import { useEffect, useRef } from 'react';
import { GameEngine } from '../../engine/core/GameEngine';
import { useGameStore } from '../../state/gameStore';

interface GameCanvasProps {
  onEngineReady: (engine: GameEngine | null) => void;
}

export function GameCanvas({ onEngineReady }: GameCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const activePlayer = useGameStore((s) => s.activePlayer);
  const globalSettings = useGameStore((s) => s.globalSettings);
  const activeModal = useGameStore((s) => s.activeModal);

  // Initialize GameEngine once per active play session
  useEffect(() => {
    const container = mountRef.current;
    const player = useGameStore.getState().activePlayer;
    if (!container || !player) return;

    const engine = new GameEngine(container, player);
    engineRef.current = engine;
    if (typeof window !== 'undefined') {
      (window as unknown as { __SUDAN_ENGINE__?: GameEngine }).__SUDAN_ENGINE__ = engine;
    }
    onEngineReady(engine);

    engine.start(player).catch((err) => {
      console.error('Failed to start GameEngine:', err);
      useGameStore.getState().setWorldLoadProgress({
        stageAr: 'تعذر تحميل نماذج العالم',
        percent: 0,
        completed: false,
        errorAr: 'النت ضعيف، حاول تاني',
      });
    });

    return () => {
      if (
        typeof window !== 'undefined' &&
        (window as unknown as { __SUDAN_ENGINE__?: GameEngine }).__SUDAN_ENGINE__ === engine
      ) {
        delete (window as unknown as { __SUDAN_ENGINE__?: GameEngine }).__SUDAN_ENGINE__;
      }
      onEngineReady(null);
      engine.dispose();
      engineRef.current = null;
    };
  }, [activePlayer?.playerId]); // Only recreate if switching character

  // Sync live settings changes without tearing down WebGL context
  useEffect(() => {
    engineRef.current?.applySettings(globalSettings);
  }, [globalSettings]);

  // Pause simulation loop while modals are open
  useEffect(() => {
    engineRef.current?.setPaused(activeModal !== 'none');
  }, [activeModal]);

  return (
    <div
      ref={mountRef}
      className="absolute inset-0 w-full h-full overflow-hidden bg-[#d9c4a3]"
      aria-label="Sudan Life RP 3D Viewport"
    />
  );
}
