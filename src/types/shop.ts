export type ShopProductCategory = 'beverage' | 'grocery' | 'grain' | 'household';

export type ShopProductModelId =
  | 'water_bottle'
  | 'juice_pack'
  | 'soda_can'
  | 'rice_sack'
  | 'sugar_sack'
  | 'canned_ful'
  | 'laundry_soap'
  | 'fresh_bread'
  | 'tea_carton'
  | 'cooking_oil';

export interface ShopProductDefinition {
  id: string;
  nameAr: string;
  category: ShopProductCategory;
  buyPriceSdg: number;
  sellPriceSdg: number;
  minStockQty: number;
  modelId: ShopProductModelId;
  shelfId: string;
  shelfCategory: string;
  descriptionAr: string;
  color: string;
}

export interface ProductStockLocation {
  productId: string;
  shelfQty: number;
  storageQty: number;
  receivingQty: number;
  damagedQty: number;
  missingQty: number;
}

export interface ShopShelfSlot {
  slotIndex: number;
  productId: string;
  x: number;
  y: number;
  z: number;
}

export interface ShopShelfState {
  shelfId: string;
  nameAr: string;
  category: string;
  allowedProductIds: string[];
  maxPerProductVisual: number;
  items: { productId: string; quantity: number }[];
}

export interface ShopFinancialLedgerEntry {
  id: string;
  type: 'sale' | 'supplier_order' | 'expense' | 'revenue' | 'damaged' | 'missing' | 'adjustment';
  reasonAr: string;
  amountSdg: number;
  dayNumber: number;
  gameTimeMinutes: number;
  timestampIso: string;
}

export interface ShopFinanceState {
  shopBudgetSdg: number;
  cashRegisterSdg: number;
  openingFloatSdg: number;
  inventoryValueSdg: number;
  ledger: ShopFinancialLedgerEntry[];
}

export interface ShopSaleLineItem {
  productId: string;
  nameAr: string;
  quantity: number;
  unitPriceSdg: number;
  lineTotalSdg: number;
}

export interface ShopSaleRecord {
  saleId: string;
  items: ShopSaleLineItem[];
  totalSdg: number;
  dayNumber: number;
  gameTimeMinutes: number;
  customerId: string | null;
  paymentMethod: 'cash' | 'bank_transfer';
  status: 'completed' | 'cancelled';
}

export interface SupplierOrderLine {
  productId: string;
  nameAr: string;
  orderedQty: number;
  unitBuyPriceSdg: number;
  receivedQty: number;
  damagedQty: number;
  missingQty: number;
}

export interface SupplierOrderRecord {
  orderId: string;
  supplierNameAr: string;
  lines: SupplierOrderLine[];
  totalCostSdg: number;
  status: 'in_transit' | 'arrived' | 'received' | 'cancelled';
  orderedAtDay: number;
  orderedAtMinutes: number;
  expectedArrivalDay: number;
  expectedArrivalMinutes: number;
  arrivedAtDay?: number;
  arrivedAtMinutes?: number;
}

export interface ShopCustomerRelationshipState {
  customerId: string;
  nameAr: string;
  personalityAr: string;
  visitCount: number;
  totalSpentSdg: number;
  familiarityScore: number; // 0..100
  friendlinessScore: number; // 0..100
  lastVisitDay: number;
  preferredProductIds: string[];
  purchaseHistory: string[];
}

export interface ShopShiftRecord {
  shiftId: string;
  dayNumber: number;
  scheduledStartMinutes: number;
  scheduledEndMinutes: number;
  arrivedAtMinutes: number | null;
  leftAtMinutes: number | null;
  lateMinutes: number;
  latePenaltySdg: number;
  hoursWorked: number;
  status: 'not_started' | 'active' | 'break' | 'completed';
  completedTasks: string[];
}

export interface ShopPayrollRecord {
  payrollId: string;
  dayNumber: number;
  baseSalarySdg: number;
  workedDays: number;
  workedHours: number;
  deductionsSdg: number;
  bonusesSdg: number;
  netPaySdg: number;
  paidAtIso: string;
  shiftIds: string[];
}

export interface ShopState {
  inventory: Record<string, ProductStockLocation>;
  shelves: ShopShelfState[];
  finance: ShopFinanceState;
  sales: ShopSaleRecord[];
  supplierOrders: SupplierOrderRecord[];
  customers: Record<string, ShopCustomerRelationshipState>;
  shifts: ShopShiftRecord[];
  payrollRecords: ShopPayrollRecord[];
}

export type CarryableObjectKind =
  | 'water_crate'
  | 'wooden_chair'
  | 'shopping_bag'
  | 'cargo_crate'
  | 'supply_box';

export interface CarryableWorldObjectState {
  id: string;
  nameAr: string;
  kind: CarryableObjectKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  zoneAr: string;
}
