import React, { useState } from 'react';
import { Calculator, ShieldAlert, X } from 'lucide-react';
import { useGameStore } from '../../state/gameStore';

export const ShopRegisterModal: React.FC = () => {
  const shopWork = useGameStore((s) => s.shopWork);
  const activePlayer = useGameStore((s) => s.activePlayer);
  const submitClosingAccountingAction = useGameStore((s) => s.submitClosingAccountingAction);
  const showDialogueToast = useGameStore((s) => s.showDialogueToast);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  const hasRealSales =
    (shopWork.shopState?.sales.length ?? 0) > 0 || shopWork.customersServed > 0;
  const recordedSales = hasRealSales
    ? shopWork.shopRecordedSalesSdg
    : Math.max(shopWork.shopRecordedSalesSdg, 2650);
  const expectedTotal = shopWork.shopOpeningFloatSdg + recordedSales;
  const [enteredTotal, setEnteredTotal] = useState<string>(
    shopWork.auditedRegister ? String(expectedTotal) : ''
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericVal = Number(enteredTotal);
    if (!Number.isFinite(numericVal) || numericVal <= 0) return;
    const res = submitClosingAccountingAction(numericVal);
    showDialogueToast('جرد صندوق الدكان', res.messageAr);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 font-sans select-none pointer-events-auto">
      <div className="w-full max-w-md bg-[#14110e] border border-[#c88a36]/55 rounded-2xl shadow-2xl p-5 text-[#f4efe6] flex flex-col gap-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center">
              <Calculator className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#f7dca5]">
                إغلاق الحسابات وجرد الصندوق
              </h2>
              <p className="text-xs text-[#b8ae9e]">عهدة المحل منفصلة تماماً عن مالك الشخصي</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal('none')}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center text-[#c9bfa8] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2 text-xs">
          <div className="flex justify-between items-center p-2.5 rounded-xl bg-white/5 border border-white/10">
            <span className="text-[#c9bfa8]">عهدة الدرج الصباحية (فتح الصندوق):</span>
            <span className="font-bold font-mono-num text-amber-300">
              {shopWork.shopOpeningFloatSdg.toLocaleString()} SDG
            </span>
          </div>
          <div className="flex justify-between items-center p-2.5 rounded-xl bg-white/5 border border-white/10">
            <span className="text-[#c9bfa8]">مبيعات الدفتر المسجلة اليوم:</span>
            <span className="font-bold font-mono-num text-emerald-300">
              {recordedSales.toLocaleString()} SDG
            </span>
          </div>
          <div className="flex justify-between items-center p-2.5 rounded-xl bg-white/5 border border-white/10">
            <span className="text-[#c9bfa8]">رصيد المخزون الفعلي بالرفوف والمخزن:</span>
            <span className="font-bold font-mono-num text-sky-300">
              {shopWork.shopStockUnits} وحدة
            </span>
          </div>
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-zinc-900/80 border border-zinc-700/60 text-[11px] text-[#b8ae9e]">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              مال الصندوق ملك للدكان ولا يدخل محفظتك ({(activePlayer?.money ?? 0).toLocaleString()} SDG).
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <label className="block space-y-1 text-xs">
            <span className="text-[#e4dccf] font-semibold">
              أدخل إجمالي النقدية بالدرج (العهدة + المبيعات):
            </span>
            <input
              type="number"
              required
              min={0}
              placeholder="مثال: 4150"
              value={enteredTotal}
              onChange={(e) => setEnteredTotal(e.target.value)}
              disabled={shopWork.auditedRegister}
              className="w-full rounded-xl bg-black/50 border border-white/25 px-3 py-2.5 text-sm font-mono-num text-white focus:border-[#c88a36] outline-none"
            />
          </label>

          <div className="flex gap-2.5">
            <button
              type="submit"
              disabled={shopWork.auditedRegister || !enteredTotal.trim()}
              className="flex-1 py-2.5 rounded-xl bg-[#c88a36] hover:bg-[#b57929] disabled:bg-zinc-700 disabled:text-zinc-400 text-[#14110e] text-xs sm:text-sm font-bold cursor-pointer transition-colors"
            >
              {shopWork.auditedRegister
                ? 'تمت مطابقة الحسابات وإغلاق الدفتر'
                : 'اعتماد الجرد وإغلاق الحسابات'}
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('none')}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#d6ccb9] cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
