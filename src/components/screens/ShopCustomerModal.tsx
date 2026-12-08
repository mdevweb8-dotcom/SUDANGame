import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, CreditCard, ShieldAlert, UserCheck, X } from 'lucide-react';
import { useGameStore } from '../../state/gameStore';
import { ShopInventoryManager } from '../../engine/world/ShopInventoryManager';
import { ShopSalesManager } from '../../engine/world/ShopSalesManager';

export const ShopCustomerModal: React.FC = () => {
  const activeCustomerStory = useGameStore((s) => s.activeCustomerStory);
  const shopWork = useGameStore((s) => s.shopWork);
  const serveCustomerAction = useGameStore((s) => s.serveCustomerAction);
  const closeCustomerModalWithoutDecision = useGameStore(
    (s) => s.closeCustomerModalWithoutDecision
  );
  const showDialogueToast = useGameStore((s) => s.showDialogueToast);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!activeCustomerStory) return null;

  const shopState = ShopInventoryManager.ensureMigratedShopState(shopWork.shopState);
  const requestedLines = activeCustomerStory.requestedLines ?? [];
  const stockCheck = ShopSalesManager.validateCustomerOrderStock(shopState, requestedLines);
  const catalogTotalSdg =
    requestedLines.length > 0
      ? ShopSalesManager.computeCatalogTotalSdg(requestedLines)
      : activeCustomerStory.itemPriceSdg;
  const relation = shopState.customers[activeCustomerStory.id];

  const handleDecision = (decision: string) => {
    setErrorMessage(null);
    const res = serveCustomerAction(decision);
    if (!res.ok) {
      setErrorMessage(res.messageAr);
      return;
    }
    showDialogueToast(activeCustomerStory.nameAr, res.messageAr);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 font-sans select-none pointer-events-auto">
      <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-zinc-950 border border-amber-600/50 rounded-2xl shadow-2xl p-5 text-zinc-100 flex flex-col gap-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-xl">
              {activeCustomerStory.isThief ? '⚠️' : '🛒'}
            </div>
            <div>
              <h2 className="text-base font-bold text-amber-300">
                {activeCustomerStory.nameAr}
              </h2>
              <p className="text-xs text-zinc-400">
                {activeCustomerStory.roleAr}
                {activeCustomerStory.personalityAr
                  ? ` · ${activeCustomerStory.personalityAr}`
                  : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeCustomerModalWithoutDecision}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-700 hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Relationship Badge if returning customer */}
        {relation && (
          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-emerald-950/30 border border-emerald-700/40 text-xs">
            <span className="flex items-center gap-1.5 text-emerald-300 font-semibold">
              <UserCheck className="w-3.5 h-3.5" />
              <span>زبون معروف ({relation.visitCount} زيارات)</span>
            </span>
            <span className="text-zinc-300 font-mono-num">
              الألفة {relation.familiarityScore}% · الود {relation.friendlinessScore}%
            </span>
          </div>
        )}

        {/* Dialogue Box */}
        <div className="p-3.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2.5">
          <div className="text-xs text-zinc-400">حديث الزبون على الكاشير:</div>
          <div className="text-sm font-medium text-zinc-200 leading-relaxed italic">
            «{activeCustomerStory.dialogueAr}»
          </div>

          {!activeCustomerStory.isThief && requestedLines.length > 0 && (
            <div className="pt-2 border-t border-zinc-800 space-y-1.5">
              <div className="text-[11px] font-semibold text-zinc-400">تفاصيل الطلب والمخزون الفعلي:</div>
              {requestedLines.map((req) => {
                const def = ShopInventoryManager.getProductDef(req.productId);
                const loc = shopState.inventory[req.productId];
                const shelfQty = loc?.shelfQty ?? 0;
                const storageQty = loc?.storageQty ?? 0;
                const totalAvail = shelfQty + storageQty;
                const enough = totalAvail >= req.quantity;
                return (
                  <div
                    key={req.productId}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs border ${
                      enough
                        ? 'bg-black/35 border-zinc-800 text-zinc-200'
                        : 'bg-red-950/45 border-red-600/50 text-red-200'
                    }`}
                  >
                    <div>
                      <div className="font-bold">
                        {def?.nameAr ?? req.productId} × {req.quantity}
                      </div>
                      <div className="text-[11px] text-zinc-400 font-mono-num">
                        على الرف: {shelfQty} · بالمخزن: {storageQty}
                      </div>
                    </div>
                    <div className="text-left font-mono-num">
                      <div className="font-bold text-amber-300">
                        {((def?.sellPriceSdg ?? 0) * req.quantity).toLocaleString()} SDG
                      </div>
                      <div className={`text-[10px] ${enough ? 'text-emerald-400' : 'text-red-400 font-bold'}`}>
                        {enough ? 'متوفر' : 'غير كافٍ!'}
                      </div>
                    </div>
                  </div>
                );
              })}

              <div className="flex justify-between items-center pt-1.5 text-xs">
                <span className="text-zinc-400">الإجمالي الرسمي:</span>
                <span className="font-bold font-mono-num text-emerald-400 text-sm">
                  {catalogTotalSdg.toLocaleString()} SDG
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Out-of-stock alert */}
        {!activeCustomerStory.isThief && !stockCheck.available && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-red-950/50 border border-red-500/50 text-xs text-red-200 leading-relaxed">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div>
              المخزون الحالي لا يكفي لإتمام هذا الطلب. يمكنك الاعتذار للزبون أو طلب بضاعة جديدة من المورد أبو الفضل.
            </div>
          </div>
        )}

        {/* Action validation error */}
        {errorMessage && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-red-950/60 border border-red-500/60 text-xs text-red-200 leading-relaxed">
            <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Player Decision Choices */}
        <div className="space-y-2 pt-1">
          {activeCustomerStory.isThief ? (
            (activeCustomerStory.thiefOptions ?? []).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleDecision(opt.id)}
                className={`w-full py-2.5 px-3 rounded-xl font-bold text-xs text-white shadow-md flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  opt.id === 'call_police'
                    ? 'bg-blue-700 hover:bg-blue-600'
                    : opt.id === 'confront_thief'
                    ? 'bg-amber-700 hover:bg-amber-600'
                    : 'bg-zinc-800 hover:bg-zinc-700 border border-zinc-700'
                }`}
              >
                <span>{opt.labelAr}</span>
              </button>
            ))
          ) : activeCustomerStory.isHaggler ? (
            <>
              {(activeCustomerStory.hagglerOptions ?? []).map((opt) => {
                const isReject = opt.id === 'reject_polite';
                const disabled = !isReject && !stockCheck.available;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleDecision(opt.id)}
                    className={`w-full py-2.5 px-3 rounded-xl font-bold text-xs shadow-md flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                      opt.id === 'discount_deal'
                        ? 'bg-emerald-700 hover:bg-emerald-600 text-white'
                        : opt.id === 'sell_normal'
                        ? 'bg-amber-700 hover:bg-amber-600 text-white'
                        : opt.id === 'credit_approved'
                        ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700'
                        : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700'
                    }`}
                  >
                    <span>{opt.labelAr}</span>
                  </button>
                );
              })}
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={!stockCheck.available}
                onClick={() => handleDecision('sell_normal')}
                className="w-full py-3 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-500 font-bold text-xs sm:text-sm text-white shadow-lg flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>تسليم السلعة وقبض {catalogTotalSdg.toLocaleString()} SDG كاش (للكاشير)</span>
              </button>
              <button
                type="button"
                disabled={!stockCheck.available}
                onClick={() => handleDecision('sell_bank_transfer')}
                className="w-full py-2.5 px-3 rounded-xl bg-sky-700 hover:bg-sky-600 disabled:bg-zinc-800 disabled:text-zinc-500 font-bold text-xs text-white shadow-md flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <CreditCard className="w-4 h-4" />
                <span>استلام عبر تحويل بنك حسابي (+{catalogTotalSdg.toLocaleString()} لميزانية الدكان)</span>
              </button>
              <button
                type="button"
                onClick={() => handleDecision(stockCheck.available ? 'reject_polite' : 'reject_out_of_stock')}
                className="w-full py-2.5 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 font-semibold text-xs text-zinc-200 border border-zinc-700 cursor-pointer transition-colors"
              >
                {stockCheck.available
                  ? 'رفض البيع والاعتذار للزبون'
                  : 'إخبار الزبون بنفاد الكمية والاعتذار بلباقة'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
