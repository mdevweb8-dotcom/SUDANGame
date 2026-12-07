import { useState } from 'react';
import { Backpack, CheckCircle2, Fuel, Heart, X, Zap } from 'lucide-react';
import { GameEngine } from '../../engine/core/GameEngine';
import { computeInventoryWeightKg, useGameStore } from '../../state/gameStore';
import { INVENTORY_MAX_WEIGHT_KG } from '../../types/player';
import { ITEM_EFFECTS } from '../../data/economyCatalog';

interface InventoryModalProps {
  engine: GameEngine | null;
}

export function InventoryModal({ engine }: InventoryModalProps) {
  const activePlayer = useGameStore((s) => s.activePlayer);
  const health = useGameStore((s) => s.health);
  const stamina = useGameStore((s) => s.stamina);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const useInventoryItem = useGameStore((s) => s.useInventoryItem);

  const [notice, setNotice] = useState<string | null>(null);

  if (!activePlayer) return null;

  const currentWeight = computeInventoryWeightKg(activePlayer.inventory);
  const weightPct = Math.min(100, Math.round((currentWeight / INVENTORY_MAX_WEIGHT_KG) * 100));

  const handleUse = (itemId: string) => {
    const res = useInventoryItem(itemId);
    if (!res.ok) {
      engine?.audio.playErrorTone();
      setNotice(res.messageAr);
      return;
    }

    if (res.refuelPercent) {
      const veh = engine?.getVehicleEntityForModal();
      if (veh) {
        engine?.refuelVehicle(veh.id, res.refuelPercent);
        setNotice(`تمت تعبئة ${veh.spec.nameAr} بنسبة +${res.refuelPercent}% وقود.`);
      } else {
        setNotice(res.messageAr);
      }
      engine?.audio.playSuccessTone();
      return;
    }

    engine?.audio.playSuccessTone();
    setNotice(res.messageAr);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-2xl rounded-2xl bg-[#181410] border border-[#c88a36]/40 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <header className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <Backpack className="w-5 h-5 text-[#d69f4c]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#faf6ee]">الحقيبة والمقتنيات</h2>
              <p className="text-xs text-[#b8ae9e]">استخدم الأطعمة والمشروبات أو عبوة الوقود الاحتياطية</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveModal('none');
              engine?.input.focusCanvas();
            }}
            className="min-h-[40px] min-w-[40px] rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-[#cbbda4] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Vitals & Weight Status */}
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-xl bg-[#211b15] border border-white/10 p-3">
              <div className="flex items-center justify-between text-[#cbbda4] mb-1">
                <span className="inline-flex items-center gap-1"><Heart className="w-3.5 h-3.5 text-rose-400" /> الصحة</span>
                <span className="font-mono-num font-bold text-[#faf6ee]">{health}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full bg-emerald-500" style={{ width: `${health}%` }} />
              </div>
            </div>

            <div className="rounded-xl bg-[#211b15] border border-white/10 p-3">
              <div className="flex items-center justify-between text-[#cbbda4] mb-1">
                <span className="inline-flex items-center gap-1"><Zap className="w-3.5 h-3.5 text-amber-400" /> الطاقة</span>
                <span className="font-mono-num font-bold text-[#faf6ee]">{stamina}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full bg-amber-400" style={{ width: `${stamina}%` }} />
              </div>
            </div>

            <div className="rounded-xl bg-[#211b15] border border-white/10 p-3">
              <div className="flex items-center justify-between text-[#cbbda4] mb-1">
                <span>الحمولة</span>
                <span className="font-mono-num font-bold text-[#e8c474]">
                  {currentWeight} / {INVENTORY_MAX_WEIGHT_KG} كجم
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full ${weightPct >= 90 ? 'bg-red-500' : 'bg-[#c88a36]'}`}
                  style={{ width: `${weightPct}%` }}
                />
              </div>
            </div>
          </div>

          {notice && (
            <div className="rounded-xl bg-emerald-950/60 border border-emerald-500/40 px-4 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* Inventory List */}
          <div className="space-y-2">
            {activePlayer.inventory.length === 0 ? (
              <div className="rounded-xl bg-[#211b15] border border-white/10 p-5 text-center text-xs text-[#9c907e]">
                حقيبتك فارغة حالياً.
              </div>
            ) : (
              activePlayer.inventory.map((item) => {
                const eff = ITEM_EFFECTS[item.id];
                const isUsable = Boolean(eff);
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#211b15] border border-white/10 px-4 py-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-[#faf6ee]">
                        {item.nameAr}{' '}
                        <span className="text-xs font-mono-num text-[#e8c474]">×{item.quantity}</span>
                      </div>
                      <div className="text-[11px] text-[#9c907e] mt-0.5">
                        الوزن: {(item.weightKg * item.quantity).toFixed(1)} كجم
                        {eff ? ` · ${eff.effectLabelAr}` : ''}
                      </div>
                    </div>

                    {isUsable && (
                      <button
                        type="button"
                        onClick={() => handleUse(item.id)}
                        className="min-h-[38px] px-3.5 rounded-lg bg-[#c88a36] hover:bg-[#b57928] text-[#14110e] text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        {eff?.refuelPercent ? (
                          <>
                            <Fuel className="w-3.5 h-3.5" />
                            <span>تعبئة وقود</span>
                          </>
                        ) : (
                          <span>استخدام</span>
                        )}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
