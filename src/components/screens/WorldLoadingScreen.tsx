import { RefreshCw, ArrowRight } from 'lucide-react';
import { useGameStore } from '../../state/gameStore';

const BACKDROP_IMG = '/src/assets/images/khartoum_nile_backdrop_1796317060033.jpg';

export function WorldLoadingScreen() {
  const progress = useGameStore((s) => s.worldLoadProgress);
  const activePlayer = useGameStore((s) => s.activePlayer);
  const selectCharacterForPlay = useGameStore((s) => s.selectCharacterForPlay);
  const setScreen = useGameStore((s) => s.setScreen);

  const handleRetry = () => {
    if (!activePlayer) {
      setScreen('charSelect');
      return;
    }
    // Re-trigger engine mount cleanly
    setScreen('charSelect');
    window.setTimeout(() => {
      selectCharacterForPlay(activePlayer.playerId);
    }, 30);
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex flex-col justify-end bg-[#110e0b] p-6 sm:p-12">
      <img
        src={BACKDROP_IMG}
        alt="تحميل عالم السودان"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-35"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0e0c0a] via-[#0e0c0a]/75 to-transparent" />

      <div className="relative z-10 max-w-2xl w-full mx-auto space-y-4">
        <div className="flex items-center justify-between text-xs text-[#cbbda4]">
          <span>
            الخرطوم · كورنيش النيل
            {typeof navigator !== 'undefined' && !navigator.onLine && ' · وضع أوفلاين'}
          </span>
          {activePlayer && <span>الشخصية: {activePlayer.displayName}</span>}
        </div>

        <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#faf6ee]">
          {progress.errorAr ? progress.errorAr : 'جاري تجهيز العالم المفتوح...'}
        </h2>

        {progress.errorAr ? (
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleRetry}
              className="min-h-[46px] px-5 rounded-xl bg-[#c88a36] hover:bg-[#b57928] text-[#14110e] text-sm font-bold flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>حاول تاني</span>
            </button>
            <button
              type="button"
              onClick={() => setScreen('charSelect')}
              className="min-h-[46px] px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm text-[#f4efe6] flex items-center gap-2 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>تغيير الشخصية</span>
            </button>
          </div>
        ) : (
          <>
            <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#c88a36] transition-all duration-200"
                style={{ width: `${Math.max(4, Math.min(100, progress.percent))}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs text-[#d8cbb5]">
              <span>{progress.stageAr}</span>
              <span className="font-mono-num">{progress.percent}%</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
