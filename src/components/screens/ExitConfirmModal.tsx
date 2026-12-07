import { AlertTriangle } from 'lucide-react';
import { useGameStore } from '../../state/gameStore';
import { GameEngine } from '../../engine/core/GameEngine';

interface ExitConfirmModalProps {
  engine: GameEngine | null;
}

export function ExitConfirmModal({ engine }: ExitConfirmModalProps) {
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const saveCurrentProgress = useGameStore((s) => s.saveCurrentProgress);
  const exitWorldToMainMenu = useGameStore((s) => s.exitWorldToMainMenu);

  const handleConfirmExit = () => {
    saveCurrentProgress(engine?.getPlayerTransform());
    exitWorldToMainMenu(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
      <div className="w-full max-w-sm max-h-[92dvh] overflow-y-auto rounded-2xl bg-[#181410] border border-[#c88a36]/40 p-6 shadow-2xl space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-[#e6b360]" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-[#faf6ee]">
              تأكيد الخروج للقائمة الرئيسية
            </h2>
            <p className="text-xs text-[#b8ae9e] mt-1 leading-relaxed">
              سيتم حفظ موقعك وبيانات شخصيتك تلقائياً قبل العودة إلى القائمة الرئيسية.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setActiveModal('pause')}
            className="min-h-[44px] rounded-xl bg-[#241e18] hover:bg-[#2f271f] border border-white/15 text-xs font-medium text-[#f4efe6] cursor-pointer"
          >
            إلغاء والبقاء
          </button>
          <button
            type="button"
            onClick={handleConfirmExit}
            className="min-h-[44px] rounded-xl bg-[#c88a36] hover:bg-[#b57928] text-[#14110e] text-xs font-bold cursor-pointer"
          >
            حفظ وخروج
          </button>
        </div>
      </div>
    </div>
  );
}
