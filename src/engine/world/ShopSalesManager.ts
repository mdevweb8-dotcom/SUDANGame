import { CustomerRequestedLine, ShopCustomerStory } from '../../data/economyCatalog';
import { computeInventoryValueSdg } from '../../data/shopCatalog';
import {
  ShopCustomerRelationshipState,
  ShopFinancialLedgerEntry,
  ShopSaleLineItem,
  ShopSaleRecord,
  ShopState,
  SupplierOrderLine,
  SupplierOrderRecord,
} from '../../types/shop';
import { ShopInventoryManager } from './ShopInventoryManager';

export interface StockAvailabilityCheck {
  available: boolean;
  missingProducts: {
    productId: string;
    nameAr: string;
    requested: number;
    available: number;
  }[];
}

export interface SupplierOrderReceiptLineInput {
  productId: string;
  goodQty: number;
  damagedQty: number;
  missingQty: number;
}

function toTotalWorldMinutes(day: number, minutesOfDay: number): number {
  return (Math.max(1, day) - 1) * 1440 + Math.max(0, Math.floor(minutesOfDay));
}

export class ShopSalesManager {
  static validateCustomerOrderStock(
    state: ShopState,
    requestedLines: CustomerRequestedLine[]
  ): StockAvailabilityCheck {
    const missingProducts: StockAvailabilityCheck['missingProducts'] = [];
    for (const req of requestedLines) {
      if (!req || req.quantity <= 0) continue;
      const def = ShopInventoryManager.getProductDef(req.productId);
      const avail = ShopInventoryManager.getShopAvailableUnits(state, req.productId);
      if (!def || avail < req.quantity) {
        missingProducts.push({
          productId: req.productId,
          nameAr: def?.nameAr ?? req.productId,
          requested: req.quantity,
          available: avail,
        });
      }
    }
    return {
      available: missingProducts.length === 0,
      missingProducts,
    };
  }

  static computeCatalogTotalSdg(requestedLines: CustomerRequestedLine[]): number {
    let total = 0;
    for (const req of requestedLines) {
      const def = ShopInventoryManager.getProductDef(req.productId);
      if (!def || req.quantity <= 0) continue;
      total += def.sellPriceSdg * req.quantity;
    }
    return total;
  }

  private static upsertCustomerRelation(
    state: ShopState,
    customer: ShopCustomerStory,
    opts: {
      dayNumber: number;
      spentDelta: number;
      visitDelta: number;
      familiarityDelta: number;
      friendlinessDelta: number;
      purchasedIds?: string[];
    }
  ): Record<string, ShopCustomerRelationshipState> {
    const prev = state.customers[customer.id] ?? {
      customerId: customer.id,
      nameAr: customer.nameAr,
      personalityAr: customer.personalityAr ?? customer.roleAr,
      visitCount: 0,
      totalSpentSdg: 0,
      familiarityScore: 20,
      friendlinessScore: 55,
      lastVisitDay: opts.dayNumber,
      preferredProductIds: (customer.requestedLines ?? []).map((l) => l.productId),
      purchaseHistory: [],
    };

    const nextHistory = opts.purchasedIds?.length
      ? [...prev.purchaseHistory, ...opts.purchasedIds].slice(-25)
      : prev.purchaseHistory;

    return {
      ...state.customers,
      [customer.id]: {
        ...prev,
        visitCount: prev.visitCount + opts.visitDelta,
        totalSpentSdg: prev.totalSpentSdg + opts.spentDelta,
        familiarityScore: Math.max(0, Math.min(100, prev.familiarityScore + opts.familiarityDelta)),
        friendlinessScore: Math.max(0, Math.min(100, prev.friendlinessScore + opts.friendlinessDelta)),
        lastVisitDay: opts.dayNumber,
        purchaseHistory: nextHistory,
      },
    };
  }

  static executeCustomerSaleTransaction(
    state: ShopState,
    params: {
      customer: ShopCustomerStory;
      requestedLines: CustomerRequestedLine[];
      paymentMethod: 'cash' | 'bank_transfer';
      discountSdg?: number;
      dayNumber: number;
      gameTimeMinutes: number;
    }
  ):
    | { ok: true; state: ShopState; saleRecord: ShopSaleRecord; totalSdg: number }
    | { ok: false; errorAr: string } {
    const validLines = params.requestedLines.filter((l) => l.quantity > 0);
    if (validLines.length === 0) {
      return { ok: false, errorAr: 'لا توجد منتجات محددة في طلب الزبون.' };
    }

    const stockCheck = this.validateCustomerOrderStock(state, validLines);
    if (!stockCheck.available) {
      const names = stockCheck.missingProducts
        .map((m) => `${m.nameAr} (مطلوب ${m.requested} / متوفر ${m.available})`)
        .join('، ');
      return {
        ok: false,
        errorAr: `لا يمكن إتمام البيع — المخزون غير كافٍ: ${names}`,
      };
    }

    let nextState = state;
    const saleItems: ShopSaleLineItem[] = [];
    let rawSubtotal = 0;

    for (const req of validLines) {
      const def = ShopInventoryManager.getProductDef(req.productId);
      if (!def) {
        return { ok: false, errorAr: `المنتج ${req.productId} غير مسجل في الكتالوج.` };
      }
      const deductRes = ShopInventoryManager.deductStockForSale(nextState, req.productId, req.quantity);
      if (!deductRes.ok) {
        return { ok: false, errorAr: deductRes.errorAr };
      }
      nextState = deductRes.state;
      const lineTotal = def.sellPriceSdg * req.quantity;
      rawSubtotal += lineTotal;
      saleItems.push({
        productId: def.id,
        nameAr: def.nameAr,
        quantity: req.quantity,
        unitPriceSdg: def.sellPriceSdg,
        lineTotalSdg: lineTotal,
      });
    }

    const cleanDiscount = Math.max(0, Math.min(rawSubtotal, Math.floor(params.discountSdg ?? 0)));
    const totalSdg = Math.max(0, rawSubtotal - cleanDiscount);
    const nowIso = new Date().toISOString();
    const saleId = `sale_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    const saleRecord: ShopSaleRecord = {
      saleId,
      items: saleItems,
      totalSdg,
      dayNumber: params.dayNumber,
      gameTimeMinutes: params.gameTimeMinutes,
      customerId: params.customer.id,
      paymentMethod: params.paymentMethod,
      status: 'completed',
    };

    const ledgerEntry: ShopFinancialLedgerEntry = {
      id: `led_${saleId}`,
      type: 'sale',
      reasonAr:
        params.paymentMethod === 'bank_transfer'
          ? `بيع للزبون ${params.customer.nameAr} (تحويل بنك حسابي)`
          : `بيع للزبون ${params.customer.nameAr} (كاش في الصندوق)`,
      amountSdg: totalSdg,
      dayNumber: params.dayNumber,
      gameTimeMinutes: params.gameTimeMinutes,
      timestampIso: nowIso,
    };

    const nextCustomers = this.upsertCustomerRelation(nextState, params.customer, {
      dayNumber: params.dayNumber,
      spentDelta: totalSdg,
      visitDelta: 1,
      familiarityDelta: 8,
      friendlinessDelta: cleanDiscount > 0 ? 8 : 5,
      purchasedIds: saleItems.map((i) => i.productId),
    });

    const nextCashRegister =
      params.paymentMethod === 'cash'
        ? nextState.finance.cashRegisterSdg + totalSdg
        : nextState.finance.cashRegisterSdg;

    const nextShopBudget =
      params.paymentMethod === 'bank_transfer'
        ? nextState.finance.shopBudgetSdg + totalSdg
        : nextState.finance.shopBudgetSdg;

    const updatedState: ShopState = {
      ...nextState,
      finance: {
        ...nextState.finance,
        cashRegisterSdg: nextCashRegister,
        shopBudgetSdg: nextShopBudget,
        inventoryValueSdg: computeInventoryValueSdg(nextState.inventory),
        ledger: [ledgerEntry, ...nextState.finance.ledger].slice(0, 80),
      },
      sales: [saleRecord, ...nextState.sales].slice(0, 120),
      customers: nextCustomers,
    };

    return {
      ok: true,
      state: updatedState,
      saleRecord,
      totalSdg,
    };
  }

  static recordCustomerNonSaleVisit(
    state: ShopState,
    customer: ShopCustomerStory,
    dayNumber: number,
    friendlinessDelta: number,
    familiarityDelta = 3
  ): ShopState {
    return {
      ...state,
      customers: this.upsertCustomerRelation(state, customer, {
        dayNumber,
        spentDelta: 0,
        visitDelta: 1,
        familiarityDelta,
        friendlinessDelta,
      }),
    };
  }

  static placeSupplierOrder(
    state: ShopState,
    items: { productId: string; orderedQty: number }[],
    dayNumber: number,
    gameTimeMinutes: number,
    leadTimeMinutes = 45
  ):
    | { ok: true; state: ShopState; order: SupplierOrderRecord }
    | { ok: false; errorAr: string } {
    const cleanItems = items.filter((i) => i.orderedQty > 0);
    if (cleanItems.length === 0) {
      return { ok: false, errorAr: 'اختر منتجاً واحداً على الأقل لطلب التوريد.' };
    }

    const lines: SupplierOrderLine[] = [];
    let totalCostSdg = 0;

    for (const item of cleanItems) {
      const qty = Math.floor(item.orderedQty);
      if (!Number.isFinite(qty) || qty <= 0) {
        return { ok: false, errorAr: 'الكمية المطلوبة غير صالحة.' };
      }
      const def = ShopInventoryManager.getProductDef(item.productId);
      if (!def) {
        return { ok: false, errorAr: `المنتج ${item.productId} غير موجود في الكتالوج.` };
      }
      totalCostSdg += def.buyPriceSdg * qty;
      lines.push({
        productId: def.id,
        nameAr: def.nameAr,
        orderedQty: qty,
        unitBuyPriceSdg: def.buyPriceSdg,
        receivedQty: 0,
        damagedQty: 0,
        missingQty: 0,
      });
    }

    if (state.finance.shopBudgetSdg < totalCostSdg) {
      return {
        ok: false,
        errorAr: `ميزانية الدكان الحالية (${state.finance.shopBudgetSdg.toLocaleString()} SDG) لا تكفي لتكلفة الطلب (${totalCostSdg.toLocaleString()} SDG).`,
      };
    }

    const totalExpected = toTotalWorldMinutes(dayNumber, gameTimeMinutes) + Math.max(1, leadTimeMinutes);
    const expectedArrivalDay = Math.floor(totalExpected / 1440) + 1;
    const expectedArrivalMinutes = totalExpected % 1440;

    const orderId = `ord_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const order: SupplierOrderRecord = {
      orderId,
      supplierNameAr: 'المورد أبو الفضل — شركة النيل للتوريد',
      lines,
      totalCostSdg,
      status: 'in_transit',
      orderedAtDay: dayNumber,
      orderedAtMinutes: gameTimeMinutes,
      expectedArrivalDay,
      expectedArrivalMinutes,
    };

    const ledgerEntry: ShopFinancialLedgerEntry = {
      id: `led_${orderId}`,
      type: 'supplier_order',
      reasonAr: `طلب توريد بضاعة من المورد أبو الفضل (${lines.length} أصناف)`,
      amountSdg: -totalCostSdg,
      dayNumber,
      gameTimeMinutes,
      timestampIso: new Date().toISOString(),
    };

    return {
      ok: true,
      order,
      state: {
        ...state,
        finance: {
          ...state.finance,
          shopBudgetSdg: state.finance.shopBudgetSdg - totalCostSdg,
          ledger: [ledgerEntry, ...state.finance.ledger].slice(0, 80),
        },
        supplierOrders: [order, ...state.supplierOrders].slice(0, 40),
      },
    };
  }

  static processArrivedSupplierOrders(
    state: ShopState,
    currentDay: number,
    currentMinutes: number
  ): { state: ShopState; newlyArrivedOrders: SupplierOrderRecord[] } {
    const nowTotal = toTotalWorldMinutes(currentDay, currentMinutes);
    const newlyArrivedOrders: SupplierOrderRecord[] = [];
    let nextState = state;

    const updatedOrders = state.supplierOrders.map((ord) => {
      if (ord.status !== 'in_transit') return ord;
      const arrivalTotal = toTotalWorldMinutes(ord.expectedArrivalDay, ord.expectedArrivalMinutes);
      if (nowTotal < arrivalTotal) return ord;

      for (const line of ord.lines) {
        nextState = ShopInventoryManager.addPendingReceivingStock(
          nextState,
          line.productId,
          line.orderedQty
        );
      }

      const arrivedOrder: SupplierOrderRecord = {
        ...ord,
        status: 'arrived',
        arrivedAtDay: currentDay,
        arrivedAtMinutes: currentMinutes,
      };
      newlyArrivedOrders.push(arrivedOrder);
      return arrivedOrder;
    });

    if (newlyArrivedOrders.length === 0) {
      return { state, newlyArrivedOrders: [] };
    }

    return {
      newlyArrivedOrders,
      state: {
        ...nextState,
        supplierOrders: updatedOrders,
      },
    };
  }

  static confirmSupplierOrderReceipt(
    state: ShopState,
    orderId: string,
    receipts: SupplierOrderReceiptLineInput[],
    dayNumber: number,
    gameTimeMinutes: number
  ):
    | { ok: true; state: ShopState; order: SupplierOrderRecord; totalGoodReceived: number }
    | { ok: false; errorAr: string } {
    const targetOrder = state.supplierOrders.find((o) => o.orderId === orderId);
    if (!targetOrder) {
      return { ok: false, errorAr: 'لم يتم العثور على طلب المورد.' };
    }
    if (targetOrder.status === 'in_transit') {
      return { ok: false, errorAr: 'الشحنة لا تزال في الطريق ولم تصل منطقة الاستلام بعد.' };
    }
    if (targetOrder.status === 'received') {
      return { ok: false, errorAr: 'تم استلام وتخزين هذه الشحنة مسبقاً بالفعل.' };
    }
    if (targetOrder.status === 'cancelled') {
      return { ok: false, errorAr: 'هذه الشحنة ملغاة.' };
    }

    let nextState = state;
    let totalGoodReceived = 0;
    const ledgerAdditions: ShopFinancialLedgerEntry[] = [];
    const receiptMap = new Map(receipts.map((r) => [r.productId, r]));

    const updatedLines: SupplierOrderLine[] = targetOrder.lines.map((line) => {
      const inp = receiptMap.get(line.productId);
      const rawGood = inp ? Math.max(0, Math.floor(inp.goodQty)) : line.orderedQty;
      const rawDamaged = inp ? Math.max(0, Math.floor(inp.damagedQty)) : 0;
      const rawMissing = inp ? Math.max(0, Math.floor(inp.missingQty)) : 0;

      // Clamp total processed to orderedQty to never fabricate extra stock beyond the order
      const clampedGood = Math.min(line.orderedQty, rawGood);
      const remainAfterGood = Math.max(0, line.orderedQty - clampedGood);
      const clampedDamaged = Math.min(remainAfterGood, rawDamaged);
      const clampedMissing = Math.min(Math.max(0, remainAfterGood - clampedDamaged), rawMissing);

      nextState = ShopInventoryManager.receiveGoodsIntoStorage(
        nextState,
        line.productId,
        clampedGood,
        clampedDamaged,
        clampedMissing
      );
      totalGoodReceived += clampedGood;

      if (clampedDamaged > 0) {
        ledgerAdditions.push({
          id: `led_dmg_${orderId}_${line.productId}`,
          type: 'damaged',
          reasonAr: `تالف عند الاستلام (${line.nameAr} × ${clampedDamaged})`,
          amountSdg: -(clampedDamaged * line.unitBuyPriceSdg),
          dayNumber,
          gameTimeMinutes,
          timestampIso: new Date().toISOString(),
        });
      }
      if (clampedMissing > 0) {
        ledgerAdditions.push({
          id: `led_mis_${orderId}_${line.productId}`,
          type: 'missing',
          reasonAr: `نقص عند الاستلام (${line.nameAr} × ${clampedMissing})`,
          amountSdg: -(clampedMissing * line.unitBuyPriceSdg),
          dayNumber,
          gameTimeMinutes,
          timestampIso: new Date().toISOString(),
        });
      }

      return {
        ...line,
        receivedQty: clampedGood,
        damagedQty: clampedDamaged,
        missingQty: clampedMissing,
      };
    });

    const completedOrder: SupplierOrderRecord = {
      ...targetOrder,
      lines: updatedLines,
      status: 'received',
    };

    const updatedOrders = state.supplierOrders.map((o) =>
      o.orderId === orderId ? completedOrder : o
    );

    return {
      ok: true,
      order: completedOrder,
      totalGoodReceived,
      state: {
        ...nextState,
        supplierOrders: updatedOrders,
        finance: {
          ...nextState.finance,
          ledger: [...ledgerAdditions, ...nextState.finance.ledger].slice(0, 80),
        },
      },
    };
  }
}
