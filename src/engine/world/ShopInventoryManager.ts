import {
  computeInventoryValueSdg,
  createInitialShopState,
  SHOP_PRODUCTS_CATALOG,
} from '../../data/shopCatalog';
import {
  ProductStockLocation,
  ShopProductDefinition,
  ShopShelfState,
  ShopState,
} from '../../types/shop';

export class ShopInventoryManager {
  static getProductDef(productId: string): ShopProductDefinition | undefined {
    return SHOP_PRODUCTS_CATALOG.find((p) => p.id === productId);
  }

  static getShopAvailableUnits(state: ShopState, productId: string): number {
    const loc = state.inventory[productId];
    if (!loc) return 0;
    return Math.max(0, loc.shelfQty + loc.storageQty);
  }

  static getTotalShopStockUnits(state: ShopState): number {
    let sum = 0;
    for (const loc of Object.values(state.inventory)) {
      sum += Math.max(0, loc.shelfQty) + Math.max(0, loc.storageQty);
    }
    return sum;
  }

  static syncShelvesFromInventory(
    shelves: ShopShelfState[],
    inventory: Record<string, ProductStockLocation>
  ): ShopShelfState[] {
    return shelves.map((shelf) => ({
      ...shelf,
      items: shelf.allowedProductIds.map((pid) => ({
        productId: pid,
        quantity: Math.max(0, inventory[pid]?.shelfQty ?? 0),
      })),
    }));
  }

  /**
   * Moves units from back storage onto the designated shelf.
   * Rejects placement if the product does not belong on the shelf or storage lacks stock.
   */
  static moveStorageToShelf(
    state: ShopState,
    shelfId: string,
    productId: string,
    quantity: number
  ): { ok: true; state: ShopState } | { ok: false; errorAr: string } {
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { ok: false, errorAr: 'الكمية غير صالحة.' };
    }
    const shelf = state.shelves.find((s) => s.shelfId === shelfId);
    if (!shelf) {
      return { ok: false, errorAr: 'الرف غير موجود في الدكان.' };
    }
    if (!shelf.allowedProductIds.includes(productId)) {
      return { ok: false, errorAr: 'لا يمكن وضع هذا المنتج في رف غير مخصص لفئته.' };
    }
    const loc = state.inventory[productId];
    if (!loc || loc.storageQty < quantity) {
      return { ok: false, errorAr: 'الكمية المتوفرة في المخزن غير كافية.' };
    }

    const nextInv: Record<string, ProductStockLocation> = {
      ...state.inventory,
      [productId]: {
        ...loc,
        storageQty: loc.storageQty - quantity,
        shelfQty: loc.shelfQty + quantity,
      },
    };
    const nextShelves = this.syncShelvesFromInventory(state.shelves, nextInv);

    return {
      ok: true,
      state: {
        ...state,
        inventory: nextInv,
        shelves: nextShelves,
        finance: {
          ...state.finance,
          inventoryValueSdg: computeInventoryValueSdg(nextInv),
        },
      },
    };
  }

  /**
   * Deducts sold units safely from shelf first, then storage. Never goes negative.
   */
  static deductStockForSale(
    state: ShopState,
    productId: string,
    quantity: number
  ): { ok: true; state: ShopState } | { ok: false; errorAr: string } {
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { ok: false, errorAr: 'الكمية المطلوبة غير صالحة.' };
    }
    const loc = state.inventory[productId];
    if (!loc) {
      return { ok: false, errorAr: 'المنتج غير مسجل في كتالوج المحل.' };
    }
    const totalAvail = loc.shelfQty + loc.storageQty;
    if (totalAvail < quantity) {
      return { ok: false, errorAr: 'الكمية المطلوبة غير متوفرة في المخزون.' };
    }

    const fromShelf = Math.min(loc.shelfQty, quantity);
    const remaining = quantity - fromShelf;
    const fromStorage = Math.min(loc.storageQty, remaining);

    const nextInv: Record<string, ProductStockLocation> = {
      ...state.inventory,
      [productId]: {
        ...loc,
        shelfQty: Math.max(0, loc.shelfQty - fromShelf),
        storageQty: Math.max(0, loc.storageQty - fromStorage),
      },
    };
    const nextShelves = this.syncShelvesFromInventory(state.shelves, nextInv);

    return {
      ok: true,
      state: {
        ...state,
        inventory: nextInv,
        shelves: nextShelves,
        finance: {
          ...state.finance,
          inventoryValueSdg: computeInventoryValueSdg(nextInv),
        },
      },
    };
  }

  /**
   * Marks stock sitting in the receiving zone (not yet added to sellable shop stock).
   */
  static addPendingReceivingStock(
    state: ShopState,
    productId: string,
    qty: number
  ): ShopState {
    if (qty <= 0 || !state.inventory[productId]) return state;
    const loc = state.inventory[productId];
    return {
      ...state,
      inventory: {
        ...state.inventory,
        [productId]: {
          ...loc,
          receivingQty: loc.receivingQty + qty,
        },
      },
    };
  }

  /**
   * Commits actual physically received goods from receiving zone into back storage.
   * Damaged/missing units are recorded separately and NEVER added to sellable stock.
   */
  static receiveGoodsIntoStorage(
    state: ShopState,
    productId: string,
    goodQty: number,
    damagedQty = 0,
    missingQty = 0
  ): ShopState {
    const loc = state.inventory[productId];
    if (!loc) return state;
    const totalProcessed = Math.max(0, goodQty) + Math.max(0, damagedQty) + Math.max(0, missingQty);
    const nextInv: Record<string, ProductStockLocation> = {
      ...state.inventory,
      [productId]: {
        ...loc,
        storageQty: loc.storageQty + Math.max(0, goodQty),
        receivingQty: Math.max(0, loc.receivingQty - totalProcessed),
        damagedQty: loc.damagedQty + Math.max(0, damagedQty),
        missingQty: loc.missingQty + Math.max(0, missingQty),
      },
    };
    return {
      ...state,
      inventory: nextInv,
      finance: {
        ...state.finance,
        inventoryValueSdg: computeInventoryValueSdg(nextInv),
      },
    };
  }

  static ensureMigratedShopState(raw?: Partial<ShopState> | null): ShopState {
    const base = createInitialShopState();
    if (!raw || typeof raw !== 'object') return base;

    const mergedInv: Record<string, ProductStockLocation> = { ...base.inventory };
    if (raw.inventory && typeof raw.inventory === 'object') {
      for (const prod of SHOP_PRODUCTS_CATALOG) {
        const src = raw.inventory[prod.id];
        if (src && typeof src === 'object') {
          mergedInv[prod.id] = {
            productId: prod.id,
            shelfQty: typeof src.shelfQty === 'number' ? Math.max(0, src.shelfQty) : base.inventory[prod.id].shelfQty,
            storageQty: typeof src.storageQty === 'number' ? Math.max(0, src.storageQty) : base.inventory[prod.id].storageQty,
            receivingQty: typeof src.receivingQty === 'number' ? Math.max(0, src.receivingQty) : 0,
            damagedQty: typeof src.damagedQty === 'number' ? Math.max(0, src.damagedQty) : 0,
            missingQty: typeof src.missingQty === 'number' ? Math.max(0, src.missingQty) : 0,
          };
        }
      }
    }

    const shelves = this.syncShelvesFromInventory(base.shelves, mergedInv);

    return {
      inventory: mergedInv,
      shelves,
      finance: {
        shopBudgetSdg:
          typeof raw.finance?.shopBudgetSdg === 'number'
            ? Math.max(0, raw.finance.shopBudgetSdg)
            : base.finance.shopBudgetSdg,
        cashRegisterSdg:
          typeof raw.finance?.cashRegisterSdg === 'number'
            ? Math.max(0, raw.finance.cashRegisterSdg)
            : base.finance.cashRegisterSdg,
        openingFloatSdg:
          typeof raw.finance?.openingFloatSdg === 'number'
            ? Math.max(0, raw.finance.openingFloatSdg)
            : base.finance.openingFloatSdg,
        inventoryValueSdg: computeInventoryValueSdg(mergedInv),
        ledger: Array.isArray(raw.finance?.ledger) ? raw.finance.ledger : [],
      },
      sales: Array.isArray(raw.sales) ? raw.sales : [],
      supplierOrders: Array.isArray(raw.supplierOrders) ? raw.supplierOrders : [],
      customers: raw.customers && typeof raw.customers === 'object' ? raw.customers : {},
      shifts: Array.isArray(raw.shifts) ? raw.shifts : [],
      payrollRecords: Array.isArray(raw.payrollRecords) ? raw.payrollRecords : [],
    };
  }
}
