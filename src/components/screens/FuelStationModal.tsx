import { useState } from 'react';
import { Coins, Fuel, X } from 'lucide-react';
import { GameEngine } from '../../engine/core/GameEngine';
import { useGameStore } from '../../state/gameStore';

interface FuelStationModalProps {
  engine: GameEngine | null;
}

const PRICE_PER_PERCENT_SDG = 8;

export function FuelStationModal({ engine }: FuelStationModalProps) {
  const activePlayer = useGameStore((s) => s.activePlayer);
  const nearbyVehicleId = useGameStore((s) => s.nearbyVehicleId);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const spendMoney = useGameStore((s) => s.spendMoney);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!activePlayer) return null;

  const target = engine?.getVehicleEntityForModal(nearbyVehicleId) ?? null;
  const isBicycle = target?.spec.modelId === 'bike_city';
  const currentFuel = target ? Math.round(target.fuel) : 0;
  const missingFuel = Math.max(0, 100 - currentFuel);

  const handleRefuel = (requestedAdd: number) => {
    if (!target || isBicycle) return;
    const actualAdd = Math.min(missingFuel, requestedAdd);
    if (actualAdd <= 0) {
      setStatusMsg('الخزان ممتلئ بالفعل!');
      return;
    }
    const cost = Math.max(10, Math.round(actualAdd * PRICE_PER_PERCENT_SDG));
    if (!spendMoney(cost)) {
      setStatusMsg(`رصيدك غير كافٍ. تحتاج إلى ${cost.toLocaleString()} SDG.`);
      return;
    }
    engine?.refuelVehicle(target.id, actualAdd);
    setStatusMsg(`تمت تعبئة ${actualAdd}% من الوقود مقابل ${cost.toLocaleString()} SDG.`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
      <div className="w-full max-w-md max-h-[92dvh] flex flex-col rounded-2xl bg-[#181410] border border-[#c88a36]/40 shadow-2xl overflow-hidden">
        <header className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Fuel className="w-5 h-5 text-[#e8c474]" />
            <h2 className="font-display text-lg font-bold text-[#faf6ee]">محطة وقود النيل</h2>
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
              اقترب بمركبتك أو قف بجوار مركبة في ساحة المحطة لتعبئة الوقود.
            </div>
          ) : isBicycle ? (
            <div className="rounded-xl bg-[#211b15] border border-white/10 p-5 text-center text-xs text-[#b8ae9e]">
              الدراجة الهوائية ({target.spec.nameAr}) لا تستهلك وقوداً!
            </div>
          ) : (
            <>
              <div className="rounded-xl bg-[#211b15] border border-white/10 p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#faf6ee]">{target.spec.nameAr}</span>
                  <span className="font-mono-num text-[#e8c474]">{currentFuel}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#c88a36] transition-all"
                    style={{ width: `${currentFuel}%` }}
                  />
                </div>
                <div className="text-[11px] text-[#9c907e]">
                  سعة الخزان: {target.spec.physics.fuelCapacityLiters} لتر · التكلفة: {PRICE_PER_PERCENT_SDG} SDG لكل 1%
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[25, 50, 100].map((pct) => {
                  const actual = Math.min(missingFuel, pct);
                  const cost = Math.max(0, Math.round(actual * PRICE_PER_PERCENT_SDG));
                  return (
                    <button
                      key={pct}
                      type="button"
                      disabled={missingFuel <= 0}
                      onClick={() => handleRefuel(pct)}
                      className={`min-h-[54px] rounded-xl border text-xs font-bold flex flex-col items-center justify-center transition-colors ${
                        missingFuel > 0
                          ? 'bg-[#c88a36] hover:bg-[#b57928] text-[#14110e] border-[#ffe2ad] cursor-pointer'
                          : 'bg-white/5 text-[#7c7263] border-white/10 cursor-not-allowed'
                      }`}
                    >
                      <span>{pct === 100 ? 'تعبئة كاملة' : `+${pct}%`}</span>
                      <span className="text-[10px] font-mono-num opacity-85">
                        {cost > 0 ? `${cost} SDG` : 'ممتلئ'}
                      </span>
                    </button>
                  );
                })}
              </div>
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
