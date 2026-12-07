import { useState } from 'react';
import { Car, Check, Coins, Package, ShoppingBag, Trash2, Warehouse, X } from 'lucide-react';
import { GameEngine } from '../../engine/core/GameEngine';
import { VEHICLE_CATALOG, getVehicleSpec } from '../../data/vehicleCatalog';
import { useGameStore } from '../../state/gameStore';
import { VehicleCategory, VehicleModelSpec } from '../../types/vehicle';

interface GarageModalProps {
  engine: GameEngine | null;
}

const CATEGORY_TABS: { id: 'all' | VehicleCategory; labelAr: string }[] = [
  { id: 'all', labelAr: 'الكل (15)' },
  { id: 'rickshaw', labelAr: 'الركشات' },
  { id: 'car', labelAr: 'السيارات' },
  { id: 'bus', labelAr: 'الحافلات' },
  { id: 'other', labelAr: 'مركبات أخرى' },
];

const SAMPLE_CARGO_PACKAGES = [
  { id: 'cargo_market_dates', nameAr: 'جوال تمر وحبوب سوق الخرطوم', weightKg: 25 },
  { id: 'cargo_cafe_beans', nameAr: 'شحنة بن وزنجبيل للمقاهي', weightKg: 12 },
  { id: 'cargo_spare_parts', nameAr: 'قطع غيار ومعدات صيانة', weightKg: 18 },
];

export function GarageModal({ engine }: GarageModalProps) {
  const activePlayer = useGameStore((s) => s.activePlayer);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const purchaseVehicle = useGameStore((s) => s.purchaseVehicle);
  const sellVehicle = useGameStore((s) => s.sellVehicle);
  const addVehicleCargo = useGameStore((s) => s.addVehicleCargo);
  const removeVehicleCargo = useGameStore((s) => s.removeVehicleCargo);

  const [tab, setTab] = useState<'shop' | 'garage'>('shop');
  const [categoryFilter, setCategoryFilter] = useState<'all' | VehicleCategory>('all');
  const [selectedColors, setSelectedColors] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [expandedCargoId, setExpandedCargoId] = useState<string | null>(null);

  if (!activePlayer) return null;

  const filteredCatalog =
    categoryFilter === 'all'
      ? VEHICLE_CATALOG
      : VEHICLE_CATALOG.filter((v) => v.category === categoryFilter);

  const handleBuy = (spec: VehicleModelSpec) => {
    const colorIdx = selectedColors[spec.modelId] ?? 0;
    const colorOpt = spec.colorOptions[colorIdx] ?? spec.colorOptions[0];
    const res = purchaseVehicle(spec, colorOpt.primary, colorOpt.secondary);
    if (!res.ok) {
      setFeedback({ ok: false, msg: res.errorAr });
      return;
    }
    engine?.retrieveOwnedVehicleToWorld(res.vehicle);
    setFeedback({
      ok: true,
      msg: `تم شراء ${spec.nameAr} (${res.vehicle.plateNumber}) وإحضارها إلى ساحة المعرض!`,
    });
    setTab('garage');
  };

  const handleSell = (vehicleId: string, nameAr: string) => {
    engine?.storeOwnedVehicleInGarage(vehicleId);
    const res = sellVehicle(vehicleId);
    if (res.ok) {
      setFeedback({
        ok: true,
        msg: `تم بيع ${nameAr} مقابل ${res.payout.toLocaleString()} SDG.`,
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-[#181410] border border-[#c88a36]/40 shadow-2xl overflow-hidden">
        <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#c88a36]/20 border border-[#c88a36]/40 flex items-center justify-center text-[#e8c474]">
              <Warehouse className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#faf6ee]">معرض وكراج الخرطوم</h2>
              <p className="text-xs text-[#b8ae9e]">شراء وبيع المركبات، التخزين، وإدارة حمولة المركبة</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-[#231c15] border border-[#c88a36]/30 px-3 py-1.5 text-xs font-mono-num text-[#e8c474] flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5" />
              <span>{activePlayer.money.toLocaleString()} SDG</span>
            </div>
            <button
              type="button"
              onClick={() => setActiveModal('none')}
              className="min-h-[38px] min-w-[38px] rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-[#cbbda4] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Primary Tabs */}
        <div className="flex items-center gap-2 px-5 pt-3 border-b border-white/10">
          <button
            type="button"
            onClick={() => setTab('shop')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
              tab === 'shop'
                ? 'border-[#c88a36] text-[#e8c474]'
                : 'border-transparent text-[#9c907e] hover:text-[#f4efe6]'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>معرض الشراء ({VEHICLE_CATALOG.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('garage')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
              tab === 'garage'
                ? 'border-[#c88a36] text-[#e8c474]'
                : 'border-transparent text-[#9c907e] hover:text-[#f4efe6]'
            }`}
          >
            <Car className="w-4 h-4" />
            <span>كراجي الخاص ({activePlayer.ownedVehicles.length})</span>
          </button>
        </div>

        {feedback && (
          <div
            className={`mx-5 mt-3 rounded-xl px-4 py-2.5 text-xs border flex items-center justify-between ${
              feedback.ok
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                : 'bg-red-950/60 border-red-500/40 text-red-200'
            }`}
          >
            <span>{feedback.msg}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-white/70 hover:text-white cursor-pointer"
            >
              ×
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto custom-scroll p-5 space-y-4">
          {tab === 'shop' ? (
            <>
              <div className="flex flex-wrap gap-2">
                {CATEGORY_TABS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategoryFilter(c.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      categoryFilter === c.id
                        ? 'bg-[#c88a36] text-[#14110e] border-[#c88a36] font-bold'
                        : 'bg-[#221c16] text-[#cbbda4] border-white/10 hover:border-white/25'
                    }`}
                  >
                    {c.labelAr}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredCatalog.map((spec) => {
                  const selIdx = selectedColors[spec.modelId] ?? 0;
                  const canAfford = activePlayer.money >= spec.priceSdg;
                  const maxKmh = Math.round(spec.physics.maxForwardSpeed * 3.6);

                  return (
                    <div
                      key={spec.modelId}
                      className="rounded-xl bg-[#211b15] border border-white/10 p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-[#faf6ee]">{spec.nameAr}</h3>
                            <p className="text-[11px] text-[#a59b8c] mt-0.5">{spec.subtitleAr}</p>
                          </div>
                          <span className="font-mono-num text-sm font-bold text-[#e8c474] whitespace-nowrap">
                            {spec.priceSdg.toLocaleString()} SDG
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 mt-3 text-[11px] text-[#cbbda4] font-mono-num">
                          <div className="rounded-lg bg-[#16120e] px-2.5 py-1.5">
                            السرعة: {maxKmh} km/h
                          </div>
                          <div className="rounded-lg bg-[#16120e] px-2.5 py-1.5">
                            المقاعد: {spec.seatCount}
                          </div>
                          <div className="rounded-lg bg-[#16120e] px-2.5 py-1.5">
                            الحمولة: {spec.cargoCapacityKg} kg
                          </div>
                        </div>

                        <div className="flex items-center gap-2 mt-3">
                          <span className="text-[11px] text-[#9c907e]">اللون:</span>
                          {spec.colorOptions.map((c, idx) => (
                            <button
                              key={c.labelAr}
                              type="button"
                              title={c.labelAr}
                              onClick={() =>
                                setSelectedColors((prev) => ({ ...prev, [spec.modelId]: idx }))
                              }
                              className={`w-6 h-6 rounded-md border-2 flex items-center justify-center cursor-pointer ${
                                selIdx === idx ? 'border-[#e8c474] scale-110' : 'border-white/20'
                              }`}
                              style={{ backgroundColor: c.primary }}
                            >
                              {selIdx === idx && <Check className="w-3 h-3 text-black drop-shadow" />}
                            </button>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => handleBuy(spec)}
                        className={`w-full min-h-[40px] rounded-lg text-xs font-bold transition-colors ${
                          canAfford
                            ? 'bg-[#c88a36] hover:bg-[#b57928] text-[#14110e] cursor-pointer'
                            : 'bg-white/5 text-[#7c7263] cursor-not-allowed'
                        }`}
                      >
                        {canAfford ? 'شراء وإحضار للمعرض' : 'الرصيد غير كافٍ'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          ) : activePlayer.ownedVehicles.length === 0 ? (
            <div className="rounded-xl bg-[#211b15] border border-white/10 p-8 text-center space-y-3">
              <Car className="w-10 h-10 text-[#9c907e] mx-auto" />
              <p className="text-sm text-[#f4efe6] font-bold">كراجك فارغ حالياً</p>
              <p className="text-xs text-[#a59b8c]">
                يمكنك شراء دراجة أو ركشة أو سيارة من تبويب المعرض لتبدأ العمل والتنقل في الخرطوم.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {activePlayer.ownedVehicles.map((ov) => {
                const spec = getVehicleSpec(ov.modelId);
                const cargoWeight = ov.cargoInventory.reduce(
                  (sum, item) => sum + item.weightKg * item.quantity,
                  0
                );
                const resaleValue = Math.round(
                  ov.value * (0.45 + 0.35 * (ov.condition / 100))
                );
                const isCargoOpen = expandedCargoId === ov.id;

                return (
                  <div
                    key={ov.id}
                    className="rounded-xl bg-[#211b15] border border-white/10 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-9 h-9 rounded-lg border border-white/25 shrink-0"
                          style={{ backgroundColor: ov.color }}
                        />
                        <div>
                          <div className="text-sm font-bold text-[#faf6ee]">{ov.modelNameAr}</div>
                          <div className="text-[11px] text-[#b8ae9e] font-mono-num">
                            لوحة: {ov.plateNumber} · وقود: {Math.round(ov.fuel)}% · حالة:{' '}
                            {Math.round(ov.condition)}% ·{' '}
                            <span className="text-[#e8c474]">
                              {ov.storedInGarage ? 'محفوظة بالكراج' : 'متوقفة بالمدينة'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {ov.storedInGarage ? (
                          <button
                            type="button"
                            onClick={() => {
                              engine?.retrieveOwnedVehicleToWorld(ov);
                              setFeedback({
                                ok: true,
                                msg: `تم إخراج ${ov.modelNameAr} إلى ساحة المعرض بالخارج.`,
                              });
                            }}
                            className="min-h-[36px] px-3 rounded-lg bg-[#c88a36] hover:bg-[#b57928] text-[#14110e] text-xs font-bold cursor-pointer"
                          >
                            إخراج للمدينة
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              engine?.storeOwnedVehicleInGarage(ov.id);
                              setFeedback({ ok: true, msg: `تم حفظ ${ov.modelNameAr} في الكراج.` });
                            }}
                            className="min-h-[36px] px-3 rounded-lg bg-[#2a221a] hover:bg-[#362c22] border border-white/15 text-xs font-bold text-[#f4efe6] cursor-pointer"
                          >
                            حفظ بالكراج
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setExpandedCargoId(isCargoOpen ? null : ov.id)}
                          className="min-h-[36px] px-3 rounded-lg bg-[#16120e] hover:bg-[#231d16] border border-white/15 text-xs text-[#e8c474] flex items-center gap-1.5 cursor-pointer"
                        >
                          <Package className="w-3.5 h-3.5" />
                          <span>
                            الحمولة ({cargoWeight}/{spec.cargoCapacityKg} كجم)
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSell(ov.id, ov.modelNameAr)}
                          className="min-h-[36px] px-3 rounded-lg bg-red-950/60 hover:bg-red-900/70 border border-red-500/35 text-xs text-red-200 flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>بيع ({resaleValue.toLocaleString()} SDG)</span>
                        </button>
                      </div>
                    </div>

                    {isCargoOpen && (
                      <div className="rounded-xl bg-[#16120e] border border-white/10 p-3 space-y-2.5">
                        <div className="text-xs font-bold text-[#e8c474]">
                          مخزون وحمولة المركبة ({cargoWeight} / {spec.cargoCapacityKg} كجم)
                        </div>
                        {ov.cargoInventory.length === 0 ? (
                          <p className="text-[11px] text-[#9c907e]">صندوق المركبة فارغ حالياً.</p>
                        ) : (
                          <div className="space-y-1.5">
                            {ov.cargoInventory.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-center justify-between text-xs bg-[#211b15] rounded-lg px-3 py-1.5"
                              >
                                <span className="text-[#f4efe6]">
                                  {item.nameAr} × {item.quantity} ({item.weightKg * item.quantity} كجم)
                                </span>
                                <button
                                  type="button"
                                  onClick={() => removeVehicleCargo(ov.id, item.id)}
                                  className="text-[11px] text-red-300 hover:text-red-200 cursor-pointer"
                                >
                                  تفريغ
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="pt-2 border-t border-white/10 flex flex-wrap gap-2">
                          {SAMPLE_CARGO_PACKAGES.map((pkg) => (
                            <button
                              key={pkg.id}
                              type="button"
                              onClick={() => {
                                const ok = addVehicleCargo(
                                  ov.id,
                                  { ...pkg, quantity: 1 },
                                  spec.cargoCapacityKg
                                );
                                if (!ok) {
                                  setFeedback({
                                    ok: false,
                                    msg: `لا توجد سعة كافية في ${ov.modelNameAr} (الحد الأقصى ${spec.cargoCapacityKg} كجم).`,
                                  });
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-[#272018] hover:bg-[#33291f] border border-white/10 text-[11px] text-[#f4efe6] cursor-pointer"
                            >
                              + تحميل {pkg.nameAr} ({pkg.weightKg} كجم)
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
