import React, { useState } from 'react';
import { useGameStore } from '../../state/gameStore';

export const ShopCustomerModal: React.FC = () => {
  const {
    activeCustomerStory,
    serveCustomerAction,
    setActiveModal,
  } = useGameStore();

  const [outcomeMessage, setOutcomeMessage] = useState<string | null>(null);

  if (!activeCustomerStory) return null;

  const handleDecision = (decision: string) => {
    const res = serveCustomerAction(decision);
    if (res.ok) {
      setOutcomeMessage(res.messageAr);
    }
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
                {activeCustomerStory.roleAr} · زبون على الكاونتر
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveModal('none')}
            className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-700 hover:bg-zinc-800 flex items-center justify-center text-zinc-400 hover:text-white"
          >
            ✕
          </button>
        </div>

        {/* Dialogue Box */}
        <div className="p-3.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2">
          <div className="text-xs text-zinc-400">حديث الزبون:</div>
          <div className="text-sm font-medium text-zinc-200 leading-relaxed italic">
            "{activeCustomerStory.dialogueAr}"
          </div>
          {!activeCustomerStory.isThief && (
            <div className="flex justify-between items-center pt-2 border-t border-zinc-800 text-xs">
              <span className="text-zinc-400">السلعة المطلوبة:</span>
              <span className="font-bold text-amber-300">{activeCustomerStory.requestedItemAr}</span>
            </div>
          )}
          {!activeCustomerStory.isThief && (
            <div className="flex justify-between items-center text-xs">
              <span className="text-zinc-400">القيمة الإجمالية:</span>
              <span className="font-bold text-emerald-400">{activeCustomerStory.itemPriceSdg.toLocaleString()} SDG</span>
            </div>
          )}
        </div>

        {/* Outcome result if decided */}
        {outcomeMessage && (
          <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/50 text-xs text-emerald-200 leading-relaxed">
            {outcomeMessage}
          </div>
        )}

        {/* Actions */}
        {!outcomeMessage ? (
          <div className="space-y-2 pt-1">
            {activeCustomerStory.isThief ? (
              <>
                <button
                  onClick={() => handleDecision('call_police')}
                  className="w-full py-2.5 px-3 rounded-xl bg-blue-700 hover:bg-blue-600 font-bold text-xs text-white shadow-md flex items-center justify-center gap-2"
                >
                  <span>👮🏾</span>
                  <span>الصياح للملازم خالد (الشرطة دورية قريبة)</span>
                </button>
                <button
                  onClick={() => handleDecision('confront_thief')}
                  className="w-full py-2.5 px-3 rounded-xl bg-amber-700 hover:bg-amber-600 font-bold text-xs text-white shadow-md flex items-center justify-center gap-2"
                >
                  <span>🛑</span>
                  <span>التصدي للشاب بحزم ومنعه من لمس الصندوق</span>
                </button>
                <button
                  onClick={() => handleDecision('shout_boss')}
                  className="w-full py-2.5 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 font-semibold text-xs text-zinc-300 border border-zinc-700 flex items-center justify-center gap-2"
                >
                  <span>📢</span>
                  <span>مناداة الحاج بابكر صاحب الدكان</span>
                </button>
              </>
            ) : activeCustomerStory.isHaggler ? (
              <>
                <button
                  onClick={() => handleDecision('discount_50')}
                  className="w-full py-2.5 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 font-bold text-xs text-white shadow-md flex items-center justify-center gap-2"
                >
                  <span>🤝</span>
                  <span>تخفيض 50 جنيه لإرضاء الزبون (600 SDG)</span>
                </button>
                <button
                  onClick={() => handleDecision('sell_normal')}
                  className="w-full py-2.5 px-3 rounded-xl bg-amber-700 hover:bg-amber-600 font-bold text-xs text-white shadow-md flex items-center justify-center gap-2"
                >
                  <span>💰</span>
                  <span>التمسك بالسعر الرسمي كاش (650 SDG)</span>
                </button>
                <button
                  onClick={() => handleDecision('credit_approved')}
                  className="w-full py-2.5 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 font-semibold text-xs text-zinc-400 border border-zinc-700 flex items-center justify-center gap-2"
                >
                  <span>📖</span>
                  <span>إعطاء البضاعة بالدين (تسجيل بالدفتر)</span>
                </button>
              </>
            ) : (
              <button
                onClick={() => handleDecision('sell_normal')}
                className="w-full py-3 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-sm text-white shadow-lg flex items-center justify-center gap-2 active:scale-98 transition-transform"
              >
                <span>✅</span>
                <span>تسليم السلعة وقبض {activeCustomerStory.itemPriceSdg.toLocaleString()} SDG كاش</span>
              </button>
            )}
          </div>
        ) : (
          <button
            onClick={() => setActiveModal('none')}
            className="w-full py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 font-bold text-xs text-zinc-200 border border-zinc-700"
          >
            متابعة العمل في الدكان
          </button>
        )}
      </div>
    </div>
  );
};
