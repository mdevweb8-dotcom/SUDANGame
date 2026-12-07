import React from 'react';
import { CheckCircle2, Clock, ShieldCheck, Sparkles, X } from 'lucide-react';
import { SHOP_TASK_LABELS_AR, useGameStore } from '../../state/gameStore';
import { SHOP_BOSS_PHILOSOPHY_AR, SHOP_WORK_CONFIG } from '../../data/economyCatalog';

export const ShopBossModal: React.FC = () => {
  const shopWork = useGameStore((s) => s.shopWork);
  const activePlayer = useGameStore((s) => s.activePlayer);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const takeLunchBreakAction = useGameStore((s) => s.takeLunchBreakAction);
  const finishCurrentShiftPhaseAction = useGameStore((s) => s.finishCurrentShiftPhaseAction);
  const showDialogueToast = useGameStore((s) => s.showDialogueToast);
  const openSalaryModal = useGameStore((s) => s.openSalaryModal);
  const openShopRegisterModal = useGameStore((s) => s.openShopRegisterModal);

  const isHired =
    activePlayer?.phoneData?.activeJobApp?.status === 'accepted' ||
    activePlayer?.jobTitle === 'عامل دكان';
  const isPending = activePlayer?.phoneData?.activeJobApp?.status === 'pending';

  const coreTasksDone =
    shopWork.cleanedFloor &&
    shopWork.cleanedCounter &&
    shopWork.trashCollected >= SHOP_WORK_CONFIG.trashBagsCount &&
    shopWork.broomReturned &&
    shopWork.stockedShelves &&
    shopWork.checkedFridge &&
    shopWork.checkedScale &&
    shopWork.supplierInspected &&
    shopWork.cratesDelivered >= shopWork.cratesRequiredCount;

  const shift1RemainMin = Math.max(
    0,
    Math.ceil(SHOP_WORK_CONFIG.shift1GameMinutes - shopWork.shift1MinutesWorked)
  );
  const shift2RemainMin = Math.max(
    0,
    Math.ceil(SHOP_WORK_CONFIG.shift2GameMinutes - shopWork.shift2MinutesWorked)
  );

  const handleBreak = () => {
    const res = takeLunchBreakAction();
    showDialogueToast('الحاج بابكر', res.messageAr);
    if (res.ok) setActiveModal('none');
  };

  const handleFinishPhase = () => {
    const res = finishCurrentShiftPhaseAction();
    showDialogueToast('الحاج بابكر', res.messageAr);
  };

  const renderActiveSubsteps = () => {
    switch (shopWork.activeTask) {
      case 'open_shop':
        return [
          { label: 'فتح باب الدكان الرئيسي', done: shopWork.shopDoorOpen },
          { label: 'تشغيل مفتاح إنارة الدكان بجانب الباب', done: shopWork.shopLightsOn },
          {
            label: `تجهيز صندوق الكاشير (${SHOP_WORK_CONFIG.openingFloatSdg.toLocaleString()} SDG عهدة المحل)`,
            done: shopWork.registerPrepared,
          },
        ];
      case 'clean':
        return [
          {
            label: `أخذ المقشاشة وكنس الغبار (${shopWork.dustPilesSwept}/${SHOP_WORK_CONFIG.dustPilesCount})`,
            done: shopWork.cleanedFloor,
          },
          { label: 'مسح وتنظيف طاولة الكاشير', done: shopWork.cleanedCounter },
          {
            label: `جمع وإخراج أكياس القمامة (${shopWork.trashCollected}/${SHOP_WORK_CONFIG.trashBagsCount})`,
            done: shopWork.trashCollected >= SHOP_WORK_CONFIG.trashBagsCount,
          },
          { label: 'إعادة المقشاشة إلى مكانها في الركن', done: shopWork.broomReturned },
        ];
      case 'stock':
        return [
          {
            label: `رص الصناديق المبعثرة على الرف (${shopWork.looseItemsStocked}/${SHOP_WORK_CONFIG.looseBoxesCount})`,
            done: shopWork.stockedShelves,
          },
          { label: 'فحص تبريد وترتيب البرادات (الثلاجات)', done: shopWork.checkedFridge },
          { label: 'معايرة وتصفير ميزان البضائع على الطاولة', done: shopWork.checkedScale },
        ];
      case 'receive':
        return [
          {
            label: 'مراجعة فاتورة المورد أبو الفضل في منطقة الاستلام',
            done: shopWork.supplierInspected,
          },
          {
            label: `نقل الكراتين للمخزن الخلفي (${shopWork.cratesDelivered}/${shopWork.cratesRequiredCount})`,
            done: shopWork.cratesDelivered >= shopWork.cratesRequiredCount,
          },
        ];
      case 'lunch_break':
        return [
          {
            label: `إكمال ساعات الفترة الأولى (${Math.round(shopWork.shift1MinutesWorked)}/${SHOP_WORK_CONFIG.shift1GameMinutes} د)`,
            done: shopWork.shift1MinutesWorked >= SHOP_WORK_CONFIG.shift1GameMinutes,
          },
          { label: 'أخذ استراحة الغداء لاستعادة النشاط', done: shopWork.breakTaken },
        ];
      case 'closing_accounts':
        return [
          {
            label: `إكمال الفترة الثانية (${Math.round(shopWork.shift2MinutesWorked)}/${SHOP_WORK_CONFIG.shift2GameMinutes} د)`,
            done: shopWork.shift2MinutesWorked >= SHOP_WORK_CONFIG.shift2GameMinutes,
          },
          { label: 'جرد صندوق الكاشير ومطابقة دفتر اليوم', done: shopWork.auditedRegister },
        ];
      case 'close_shop':
        return [
          { label: 'إطفاء مفتاح الإنارة الداخلية', done: !shopWork.shopLightsOn },
          { label: 'إغلاق باب الدكان الرئيسي', done: !shopWork.shopDoorOpen },
        ];
      case 'salary':
        return [
          { label: 'استلام يومية العمل من الحاج بابكر', done: shopWork.dailySalaryClaimed },
        ];
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 font-sans select-none pointer-events-auto">
      <div className="w-full max-w-lg bg-[#14110e] border border-[#c88a36]/55 rounded-2xl shadow-2xl p-5 text-[#f4efe6] flex flex-col gap-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-900/60 border border-emerald-500/40 flex items-center justify-center text-lg font-bold text-emerald-200">
              ح.ب
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#f7dca5]">
                الحاج بابكر — صاحب الدكان
              </h2>
              <p className="text-xs text-[#b8ae9e]">بقالة وبرادات السوق الشعبي</p>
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

        {/* Exact Required Boss Philosophy Quote */}
        <div className="p-3.5 rounded-xl bg-emerald-950/45 border border-emerald-500/35 text-xs sm:text-sm leading-relaxed text-emerald-100">
          «{SHOP_BOSS_PHILOSOPHY_AR}»
        </div>

        {/* Trust & Shift Progress */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
            <div className="text-[11px] text-[#b8ae9e] flex items-center justify-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#e6b360]" />
              <span>الثقة</span>
            </div>
            <div className="text-sm font-bold text-[#f7dca5] font-mono-num mt-0.5">
              {shopWork.bossTrustScore}%
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
            <div className="text-[11px] text-[#b8ae9e] flex items-center justify-center gap-1">
              <Clock className="w-3.5 h-3.5 text-sky-400" />
              <span>الفترة 1 (2س)</span>
            </div>
            <div className="text-sm font-bold text-sky-300 font-mono-num mt-0.5">
              {Math.round(shopWork.shift1MinutesWorked)} / {SHOP_WORK_CONFIG.shift1GameMinutes} د
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
            <div className="text-[11px] text-[#b8ae9e] flex items-center justify-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>الفترة 2 (5س)</span>
            </div>
            <div className="text-sm font-bold text-amber-300 font-mono-num mt-0.5">
              {Math.round(shopWork.shift2MinutesWorked)} / {SHOP_WORK_CONFIG.shift2GameMinutes} د
            </div>
          </div>
        </div>

        {!isHired ? (
          <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-500/40 space-y-2 text-xs leading-relaxed text-amber-100">
            <div className="font-bold text-amber-300">
              {isPending
                ? 'طلب التوظيف قيد المراجعة'
                : 'لم تتقدم لوظيفة عامل دكان بعد'}
            </div>
            <p>
              {isPending
                ? 'تلقينا رسالتك على الهاتف. انتظر مرور ساعتين بتوقيت الخرطوم ليصلك الرد الرسمي بالقبول ثم ابدأ عملك هنا.'
                : 'افتح تطبيق الهاتف من الشريط العلوي وقدّم على وظيفة "عامل دكان — السوق الشعبي" ثم عد لبدء الوردية.'}
            </p>
          </div>
        ) : (
          <div className="p-3.5 rounded-xl bg-[#1c1712] border border-[#c88a36]/40 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#e6b360]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>المهمة الحالية المطلوبة:</span>
            </div>
            <div className="text-sm font-bold text-white">
              {SHOP_TASK_LABELS_AR[shopWork.activeTask]}
            </div>
            <div className="space-y-1.5 pt-1">
              {renderActiveSubsteps().map((step) => (
                <div
                  key={step.label}
                  className={`flex items-center gap-2 text-xs px-2.5 py-1.5 rounded-lg ${
                    step.done
                      ? 'bg-emerald-950/50 text-emerald-200 border border-emerald-600/30'
                      : 'bg-black/30 text-[#e4dccf] border border-white/10'
                  }`}
                >
                  <CheckCircle2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      step.done ? 'text-emerald-400' : 'text-zinc-500'
                    }`}
                  />
                  <span>{step.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Contextual Phase Actions */}
        {isHired && (
          <div className="flex flex-col gap-2">
            {coreTasksDone &&
              shopWork.shiftPhase === 'shift_1' &&
              shift1RemainMin > 0 && (
                <button
                  type="button"
                  onClick={handleFinishPhase}
                  className="w-full py-2.5 rounded-xl bg-sky-700 hover:bg-sky-600 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  أنهيت مهام الفترة الأولى — الانتقال لاستراحة الغداء ({shift1RemainMin} د متبقية)
                </button>
              )}

            {shopWork.activeTask === 'lunch_break' && !shopWork.breakTaken && (
              <button
                type="button"
                onClick={handleBreak}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                أخذ استراحة الغداء والبدء في الفترة الثانية (5 ساعات)
              </button>
            )}

            {shopWork.breakTaken &&
              shopWork.shiftPhase === 'shift_2' &&
              shift2RemainMin > 0 && (
                <button
                  type="button"
                  onClick={handleFinishPhase}
                  className="w-full py-2.5 rounded-xl bg-amber-700 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  إتمام الفترة الثانية والانتقال لجرد الإغلاق ({shift2RemainMin} د متبقية)
                </button>
              )}

            {shopWork.activeTask === 'closing_accounts' && (
              <button
                type="button"
                onClick={openShopRegisterModal}
                className="w-full py-2.5 rounded-xl bg-[#c88a36] hover:bg-[#b57929] text-[#14110e] text-xs font-bold cursor-pointer transition-colors"
              >
                فتح دفتر الصندوق وجرد حسابات الإغلاق
              </button>
            )}

            {shopWork.activeTask === 'salary' && (
              <button
                type="button"
                onClick={openSalaryModal}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold cursor-pointer transition-colors"
              >
                فتح كشف الراتب واستلام اليومية
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => setActiveModal('none')}
          className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#d6ccb9] cursor-pointer"
        >
          متابعة العمل
        </button>
      </div>
    </div>
  );
};
