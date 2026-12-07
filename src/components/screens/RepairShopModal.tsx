import { useState } from 'react';
import { Coins, Wrench, X } from 'lucide-react';
import { GameEngine } from '../../engine/core/GameEngine';
import { useGameStore } from '../../state/gameStore';

interface RepairShopModalProps {
  engine: GameEngine | null;
}

export function RepairShopModal({ engine }: RepairShopModalProps) {
  const activePlayer = useGameStore((s) => s.activePlayer);
  const nearbyVehicleId = useGameStore((s) => s.nearbyVehicleId);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const spendMoney = useGameStore((s) => s.spendMoney);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!activePlayer) return null;

  const target = engine?.getVehicleEntityForModal(nearbyVehicleId) ?? null;
  const currentCond = target ? Math.round(target.condition) : 100;
  const damagePct = Math.max(0, 100 - currentCond);
  const repairCost = Math.max(0, damagePct * 14);

  const handleRepair = () => {
    if (!target || damagePct <= 0) return;
    if (!spendMoney(repairCost)) {
      setStatusMsg(`الرصيد غير كافٍ. تحتاج إلى ${repairCost.toLocaleString()} SDG.`);
      return;
    }
    engine?.repairVehicle(target.id);
    setStatusMsg(`تمت صيانة ${target.spec.nameAr} بالكامل (100%) مقابل ${repairCost.toLocaleString()} SDG.`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
      <div className="w-full max-w-md max-h-[92dvh] flex flex-col rounded-2xl bg-[#181410] border border-[#c88a36]/40 shadow-2xl overflow-hidden">
        <header className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Wrench className="w-5 h-5 text-[#e8c474]" />
            <h2 className="font-display text-lg font-bold text-[#faf6ee]">ورشة صيانة الخرطوم</h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            className="min-h-[36px] min-w-[36px] rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-[#cbbda4] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="flex items-center justify-between text-xs text-[#cbbda4] bg-[#211b15] rounded-xl px-4 py-2.5 border border-white/10">
            <span>رصيدك الحالي</span>
            <span className="font-mono-num font-bold text-[#e8c474] flex items-center gap-1">
              <Coins className="w-3.5 h-3.5" />
              {activePlayer.money.toLocaleString()} SDG
            </span>
          </div>

          {!target ? (
            <div className="rounded-xl bg-[#211b15] border border-white/10 p-5 text-center text-xs text-[#b8ae9e]">
              ادخل بالمركبة إلى ساحة الورشة أو قف قرب مركبة لفحصها وصيانتها.
            </div>
          ) : (
            <>
              <div className="rounded-xl bg-[#211b15] border border-white/10 p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#faf6ee]">{target.spec.nameAr}</span>
                  <span className="font-mono-num text-emerald-400">الحالة {currentCond}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      currentCond < 40 ? 'bg-red-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${currentCond}%` }}
                  />
                </div>
                <div className="text-[11px] text-[#9c907e]">
                  {damagePct === 0
                    ? 'المركبة بحالة ممتازة ولا تحتاج إلى صيانة حالياً.'
                    : `الأضرار المقدرة: ${damagePct}% · تكلفة الإصلاح: ${repairCost.toLocaleString()} SDG`}
                </div>
              </div>

              <button
                type="button"
                disabled={damagePct === 0}
                onClick={handleRepair}
                className={`w-full min-h-[46px] rounded-xl text-xs font-bold transition-colors ${
                  damagePct > 0
                    ? 'bg-[#c88a36] hover:bg-[#b57928] text-[#14110e] cursor-pointer'
                    : 'bg-white/5 text-[#7c7263] cursor-not-allowed'
                }`}
              >
                {damagePct > 0
                  ? `إصلاح شامل مقابل ${repairCost.toLocaleString()} SDG`
                  : 'الحالة 100% — لا تحتاج إصلاح'}
              </button>
            </>
          )}

          {statusMsg && (
            <div className="rounded-xl bg-emerald-950/60 border border-emerald-500/40 px-4 py-2.5 text-xs text-emerald-200 text-center">
              {statusMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
