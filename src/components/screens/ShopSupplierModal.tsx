import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ClipboardCheck,
  Minus,
  PackageCheck,
  Plus,
  ShoppingBag,
  Truck,
  X,
} from 'lucide-react';
import { useGameStore } from '../../state/gameStore';
import { SHOP_SUPPLIER_DELIVERY } from '../../data/economyCatalog';
import { SHOP_PRODUCTS_CATALOG } from '../../data/shopCatalog';
import { ShopInventoryManager } from '../../engine/world/ShopInventoryManager';
import { SupplierOrderRecord } from '../../types/shop';

type SupplierTab = 'receiving' | 'order';

export const ShopSupplierModal: React.FC = () => {
  const shopWork = useGameStore((s) => s.shopWork);
  const activePlayer = useGameStore((s) => s.activePlayer);
  const submitSupplierInspectionAction = useGameStore((s) => s.submitSupplierInspectionAction);
  const placeShopSupplierOrderAction = useGameStore((s) => s.placeShopSupplierOrderAction);
  const confirmShopSupplierOrderReceiptAction = useGameStore(
    (s) => s.confirmShopSupplierOrderReceiptAction
  );
  const showDialogueToast = useGameStore((s) => s.showDialogueToast);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  const shopState = ShopInventoryManager.ensureMigratedShopState(shopWork.shopState);
  const arrivedOrders = shopState.supplierOrders.filter((o) => o.status === 'arrived');
  const inTransitOrders = shopState.supplierOrders.filter((o) => o.status === 'in_transit');

  const [tab, setTab] = useState<SupplierTab>(
    shopWork.supplierInspected && arrivedOrders.length === 0 ? 'order' : 'receiving'
  );

  // Morning static delivery inspection form state
  const [missingCount, setMissingCount] = useState(
    shopWork.supplierInspected ? shopWork.supplierMissingCountReported : 0
  );
  const [damagedCount, setDamagedCount] = useState(
    shopWork.supplierInspected ? shopWork.supplierDamagedCountReported : 0
  );

  // New supplier order cart quantities
  const [orderCart, setOrderCart] = useState<Record<string, number>>({});
  const [orderFeedback, setOrderFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Per-order receipt inspection overrides
  const [receiptEdits, setReceiptEdits] = useState<
    Record<string, Record<string, { goodQty: number; damagedQty: number; missingQty: number }>>
  >({});

  const cartSummary = useMemo(() => {
    let totalCost = 0;
    const items: { productId: string; orderedQty: number }[] = [];
    for (const prod of SHOP_PRODUCTS_CATALOG) {
      const qty = Math.max(0, Math.floor(orderCart[prod.id] ?? 0));
      if (qty > 0) {
        items.push({ productId: prod.id, orderedQty: qty });
        totalCost += qty * prod.buyPriceSdg;
      }
    }
    return { items, totalCost };
  }, [orderCart]);

  const handleMorningSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = submitSupplierInspectionAction(missingCount, damagedCount);
    showDialogueToast('استلام شحنة المورد', res.messageAr);
  };

  const handlePlaceOrder = () => {
    setOrderFeedback(null);
    const res = placeShopSupplierOrderAction(cartSummary.items);
    if (!res.ok) {
      setOrderFeedback({ ok: false, text: res.errorAr });
      return;
    }
    setOrderCart({});
    setOrderFeedback({ ok: true, text: res.messageAr });
    showDialogueToast('طلب توريد جديد', res.messageAr);
  };

  const getReceiptVals = (order: SupplierOrderRecord, productId: string, orderedQty: number) => {
    return (
      receiptEdits[order.orderId]?.[productId] ?? {
        goodQty: orderedQty,
        damagedQty: 0,
        missingQty: 0,
      }
    );
  };

  const setReceiptField = (
    order: SupplierOrderRecord,
    productId: string,
    orderedQty: number,
    field: 'goodQty' | 'damagedQty' | 'missingQty',
    val: number
  ) => {
    const cleanVal = Math.max(0, Math.min(orderedQty, Math.floor(val) || 0));
    const cur = getReceiptVals(order, productId, orderedQty);
    const next = { ...cur, [field]: cleanVal };
    if (field !== 'goodQty') {
      next.goodQty = Math.max(0, orderedQty - next.damagedQty - next.missingQty);
    }
    setReceiptEdits((prev) => ({
      ...prev,
      [order.orderId]: {
        ...(prev[order.orderId] ?? {}),
        [productId]: next,
      },
    }));
  };

  const handleConfirmOrderReceipt = (order: SupplierOrderRecord) => {
    const receipts = order.lines.map((line) => {
      const vals = getReceiptVals(order, line.productId, line.orderedQty);
      return {
        productId: line.productId,
        goodQty: vals.goodQty,
        damagedQty: vals.damagedQty,
        missingQty: vals.missingQty,
      };
    });
    const res = confirmShopSupplierOrderReceiptAction(order.orderId, receipts);
    if (!res.ok) {
      setOrderFeedback({ ok: false, text: res.errorAr });
      return;
    }
    setOrderFeedback({ ok: true, text: res.messageAr });
    showDialogueToast('استلام الشحنة بالمخزن', res.messageAr);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 font-sans select-none pointer-events-auto">
      <div className="w-full max-w-2xl bg-[#14110e] border border-[#c88a36]/55 rounded-2xl shadow-2xl p-5 text-[#f4efe6] flex flex-col gap-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center">
              <ClipboardCheck className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#f7dca5]">
                المورد أبو الفضل — الفواتير والتوريد
              </h2>
              <p className="text-xs text-[#b8ae9e]">
                ميزانية الدكان: <span className="font-mono-num text-emerald-300 font-bold">{shopState.finance.shopBudgetSdg.toLocaleString()} SDG</span> · مالك الشخصي: <span className="font-mono-num">{(activePlayer?.money ?? 0).toLocaleString()} SDG</span>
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

        {/* Navigation Tabs */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTab('receiving')}
            className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 border cursor-pointer transition-colors ${
              tab === 'receiving'
                ? 'bg-[#c88a36] text-[#14110e] border-[#c88a36]'
                : 'bg-white/5 text-[#d6ccb9] border-white/10 hover:bg-white/10'
            }`}
          >
            <PackageCheck className="w-4 h-4" />
            <span>استلام وفحص الشحنات ({arrivedOrders.length + (shopWork.supplierInspected ? 0 : 1)})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('order')}
            className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 border cursor-pointer transition-colors ${
              tab === 'order'
                ? 'bg-emerald-600 text-white border-emerald-500'
                : 'bg-white/5 text-[#d6ccb9] border-white/10 hover:bg-white/10'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>طلب بضاعة جديدة للمخزن</span>
          </button>
        </div>

        {orderFeedback && (
          <div
            className={`p-3 rounded-xl text-xs border flex items-start gap-2 ${
              orderFeedback.ok
                ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                : 'bg-red-950/60 border-red-500/50 text-red-200'
            }`}
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{orderFeedback.text}</span>
          </div>
        )}

        {tab === 'receiving' ? (
          <div className="space-y-4">
            {/* 1. Arrived New Supplier Orders waiting for physical receipt */}
            {arrivedOrders.length > 0 && (
              <div className="space-y-3">
                <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                  <Truck className="w-4 h-4" />
                  <span>شحنات وصلت لمنطقة الاستلام وتنتظر تأكيد الإدخال للمخزن:</span>
                </div>
                {arrivedOrders.map((ord) => (
                  <div
                    key={ord.orderId}
                    className="p-3.5 rounded-xl bg-emerald-950/25 border border-emerald-500/40 space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-emerald-200">طلب #{ord.orderId}</span>
                      <span className="font-mono-num text-[#c9bfa8]">
                        {ord.totalCostSdg.toLocaleString()} SDG
                      </span>
                    </div>
                    <div className="space-y-2">
                      {ord.lines.map((line) => {
                        const vals = getReceiptVals(ord, line.productId, line.orderedQty);
                        return (
                          <div
                            key={line.productId}
                            className="p-2.5 rounded-lg bg-black/35 border border-white/10 space-y-1.5 text-xs"
                          >
                            <div className="flex justify-between font-semibold">
                              <span>{line.nameAr}</span>
                              <span className="font-mono-num text-amber-300">
                                المطلوب: {line.orderedQty}
                              </span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 text-[11px]">
                              <label className="space-y-0.5">
                                <span className="text-emerald-300">سليم للمخزن:</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={line.orderedQty}
                                  value={vals.goodQty}
                                  onChange={(e) =>
                                    setReceiptField(ord, line.productId, line.orderedQty, 'goodQty', Number(e.target.value))
                                  }
                                  className="w-full rounded-lg bg-black/60 border border-white/20 px-2 py-1 text-white font-mono-num"
                                />
                              </label>
                              <label className="space-y-0.5">
                                <span className="text-amber-300">تالف:</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={line.orderedQty}
                                  value={vals.damagedQty}
                                  onChange={(e) =>
                                    setReceiptField(ord, line.productId, line.orderedQty, 'damagedQty', Number(e.target.value))
                                  }
                                  className="w-full rounded-lg bg-black/60 border border-white/20 px-2 py-1 text-white font-mono-num"
                                />
                              </label>
                              <label className="space-y-0.5">
                                <span className="text-red-300">ناقص:</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={line.orderedQty}
                                  value={vals.missingQty}
                                  onChange={(e) =>
                                    setReceiptField(ord, line.productId, line.orderedQty, 'missingQty', Number(e.target.value))
                                  }
                                  className="w-full rounded-lg bg-black/60 border border-white/20 px-2 py-1 text-white font-mono-num"
                                />
                              </label>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleConfirmOrderReceipt(ord)}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                    >
                      تأكيد الاستلام الفعلي وإدخال الوحدات السليمة للمخزن الخلفي
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* 2. In-transit orders notice */}
            {inTransitOrders.length > 0 && (
              <div className="p-3 rounded-xl bg-sky-950/30 border border-sky-500/35 space-y-1.5 text-xs">
                <div className="font-bold text-sky-300 flex items-center gap-1.5">
                  <Truck className="w-4 h-4" />
                  <span>شحنات في الطريق ({inTransitOrders.length}):</span>
                </div>
                {inTransitOrders.map((ord) => (
                  <div key={ord.orderId} className="flex justify-between text-[11px] text-sky-100/90">
                    <span>طلب #{ord.orderId} ({ord.lines.length} أصناف)</span>
                    <span className="font-mono-num">
                      يصل اليوم {ord.expectedArrivalDay} الساعة{' '}
                      {String(Math.floor(ord.expectedArrivalMinutes / 60)).padStart(2, '0')}:
                      {String(ord.expectedArrivalMinutes % 60).padStart(2, '0')}
                    </span>
                  </div>
                ))}
                <p className="text-[11px] text-sky-200/75">
                  لا تضاف البضاعة للمخزون قبل وصول الشحنة وتأكيد استلامها فعلياً.
                </p>
              </div>
            )}

            {/* 3. Morning Static Delivery Invoice (Preserved Phase 2 Task 3) */}
            <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-[#f7dca5]">
                  فحص فاتورة الشحنة الصباحية ({SHOP_SUPPLIER_DELIVERY.invoiceNumber})
                </div>
                <span className="text-[11px] text-[#b8ae9e]">
                  {SHOP_SUPPLIER_DELIVERY.crateCount} كراتين بالاستلام
                </span>
              </div>

              <div className="space-y-2 text-xs">
                {SHOP_SUPPLIER_DELIVERY.lines.map((line) => (
                  <div
                    key={line.id}
                    className="p-2.5 rounded-xl bg-black/35 border border-white/10 space-y-1"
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

              <form onSubmit={handleMorningSubmit} className="space-y-3 pt-1">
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

                <button
                  type="submit"
                  disabled={shopWork.supplierInspected}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-700 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <PackageCheck className="w-4 h-4" />
                  <span>
                    {shopWork.supplierInspected
                      ? 'تم اعتماد محضر الفاتورة الصباحية'
                      : 'اعتماد محضر الفحص والبدء بتخزين الكراتين'}
                  </span>
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="text-xs text-[#d8cfc0] leading-relaxed">
              اطلب بضائع بالجملة من المورد أبو الفضل باستخدام <span className="text-emerald-300 font-bold">ميزانية الدكان</span> فقط. تصل الشحنة إلى منطقة الاستلام أولاً ولا تدخل المخزن حتى تستلمها فعلياً.
            </div>

            <div className="space-y-2">
              {SHOP_PRODUCTS_CATALOG.map((prod) => {
                const loc = shopState.inventory[prod.id];
                const avail = (loc?.shelfQty ?? 0) + (loc?.storageQty ?? 0);
                const pending = loc?.receivingQty ?? 0;
                const isLow = avail <= prod.minStockQty;
                const qty = orderCart[prod.id] ?? 0;

                return (
                  <div
                    key={prod.id}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                      isLow
                        ? 'bg-amber-950/30 border-amber-500/40'
                        : 'bg-white/5 border-white/10'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#f7dca5]">{prod.nameAr}</span>
                        {isLow && (
                          <span className="px-1.5 py-0.5 rounded bg-red-600/30 border border-red-500/50 text-[10px] text-red-200 font-bold">
                            مخزون منخفض
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#b8ae9e] font-mono-num">
                        متوفر: {avail} (رف {loc?.shelfQty ?? 0} + مخزن {loc?.storageQty ?? 0})
                        {pending > 0 ? ` · بالاستلام: ${pending}` : ''} · جملة: {prod.buyPriceSdg} SDG
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setOrderCart((p) => ({
                            ...p,
                            [prod.id]: Math.max(0, (p[prod.id] ?? 0) - 1),
                          }))
                        }
                        className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-7 text-center font-mono-num font-bold text-sm">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setOrderCart((p) => ({
                            ...p,
                            [prod.id]: Math.min(20, (p[prod.id] ?? 0) + 1),
                          }))
                        }
                        className="w-7 h-7 rounded-lg bg-emerald-700 hover:bg-emerald-600 flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-3 rounded-xl bg-black/40 border border-white/15 flex items-center justify-between text-xs">
              <span>إجمالي تكلفة طلب التوريد:</span>
              <span
                className={`font-bold font-mono-num text-sm ${
                  cartSummary.totalCost > shopState.finance.shopBudgetSdg
                    ? 'text-red-400'
                    : 'text-emerald-300'
                }`}
              >
                {cartSummary.totalCost.toLocaleString()} SDG
              </span>
            </div>

            <button
              type="button"
              disabled={
                cartSummary.items.length === 0 ||
                cartSummary.totalCost > shopState.finance.shopBudgetSdg
              }
              onClick={handlePlaceOrder}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-700 disabled:text-zinc-400 text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors"
            >
              إرسال طلب التوريد وخصم من ميزانية الدكان
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
