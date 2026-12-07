import React, { useState } from 'react';
import { ClipboardCheck, PackageCheck, X } from 'lucide-react';
import { useGameStore } from '../../state/gameStore';
import { SHOP_SUPPLIER_DELIVERY } from '../../data/economyCatalog';

export const ShopSupplierModal: React.FC = () => {
  const shopWork = useGameStore((s) => s.shopWork);
  const submitSupplierInspectionAction = useGameStore((s) => s.submitSupplierInspectionAction);
  const showDialogueToast = useGameStore((s) => s.showDialogueToast);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  const [missingCount, setMissingCount] = useState(
    shopWork.supplierInspected ? shopWork.supplierMissingCountReported : 0
  );
  const [damagedCount, setDamagedCount] = useState(
    shopWork.supplierInspected ? shopWork.supplierDamagedCountReported : 0
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = submitSupplierInspectionAction(missingCount, damagedCount);
    showDialogueToast('استلام شحنة المورد', res.messageAr);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 font-sans select-none pointer-events-auto">
      <div className="w-full max-w-lg bg-[#14110e] border border-[#c88a36]/55 rounded-2xl shadow-2xl p-5 text-[#f4efe6] flex flex-col gap-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center">
              <ClipboardCheck className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#f7dca5]">
                فحص شحنة المورد ومطابقة الفاتورة
              </h2>
              <p className="text-xs text-[#b8ae9e]">
                {SHOP_SUPPLIER_DELIVERY.supplierNameAr} · {SHOP_SUPPLIER_DELIVERY.invoiceNumber}
              </p>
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

        <p className="text-xs text-[#d8cfc0] leading-relaxed">
          وصل المورد أبو الفضل ومعه {SHOP_SUPPLIER_DELIVERY.crateCount} كراتين في منطقة الاستلام.
          قارن الكمية المسجلة بالفاتورة مع الفحص الفعلي للكراتين وسجل عدد الأصناف الناقصة والتالفة:
        </p>

        <div className="space-y-2 text-xs">
          {SHOP_SUPPLIER_DELIVERY.lines.map((line) => (
            <div
              key={line.id}
              className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#f7dca5]">{line.itemNameAr}</span>
                <span className="font-mono-num text-[#c9bfa8]">
                  الفاتورة: {line.billedQty} | الفعلي: {line.deliveredQty} | التالف:{' '}
                  {line.damagedQty}
                </span>
              </div>
              <div className="text-[11px] text-amber-200/90">{line.noteAr}</div>
            </div>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs">
              <span className="text-[#d6ccb9] font-semibold">عدد الوحدات الناقصة:</span>
              <input
                type="number"
                min={0}
                max={10}
                value={missingCount}
                onChange={(e) => setMissingCount(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-xl bg-black/50 border border-white/20 px-3 py-2 text-sm font-mono-num text-white focus:border-[#c88a36] outline-none"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[#d6ccb9] font-semibold">عدد الوحدات التالفة:</span>
              <input
                type="number"
                min={0}
                max={10}
                value={damagedCount}
                onChange={(e) => setDamagedCount(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-xl bg-black/50 border border-white/20 px-3 py-2 text-sm font-mono-num text-white focus:border-[#c88a36] outline-none"
              />
            </label>
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="submit"
              disabled={shopWork.supplierInspected}
              className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-700 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <PackageCheck className="w-4 h-4" />
              <span>
                {shopWork.supplierInspected
                  ? 'تم اعتماد محضر الاستلام'
                  : 'اعتماد محضر الفحص والبدء بتخزين الكراتين'}
              </span>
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
