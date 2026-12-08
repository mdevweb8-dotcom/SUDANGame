import {
  CarryableWorldObjectState,
  ProductStockLocation,
  ShopProductDefinition,
  ShopShelfState,
  ShopState,
} from '../types/shop';

export const SHOP_PRODUCTS_CATALOG: ShopProductDefinition[] = [
  {
    id: 'mineral_water',
    nameAr: 'مياه معدنية نقية (500 مل)',
    category: 'beverage',
    buyPriceSdg: 150,
    sellPriceSdg: 250,
    minStockQty: 6,
    modelId: 'water_bottle',
    shelfId: 'shelf_beverages',
    shelfCategory: 'مشروبات وبرادات',
    descriptionAr: 'زجاجة مياه معدنية مبردة، من أكثر السلع طلباً في الخرطوم.',
    color: '#38bdf8',
  },
  {
    id: 'mango_juice',
    nameAr: 'عصير مانجو كنانة (عبوة كرتون)',
    category: 'beverage',
    buyPriceSdg: 220,
    sellPriceSdg: 350,
    minStockQty: 5,
    modelId: 'juice_pack',
    shelfId: 'shelf_beverages',
    shelfCategory: 'مشروبات وبرادات',
    descriptionAr: 'عبوة عصير مانجو سوداني طازج.',
    color: '#f59e0b',
  },
  {
    id: 'cola_can',
    nameAr: 'مشروب غازي كولا بارد',
    category: 'beverage',
    buyPriceSdg: 200,
    sellPriceSdg: 300,
    minStockQty: 6,
    modelId: 'soda_can',
    shelfId: 'shelf_beverages',
    shelfCategory: 'مشروبات وبرادات',
    descriptionAr: 'عبوة معدنية مثلجة من المشروب الغازي.',
    color: '#dc2626',
  },
  {
    id: 'rice_sack_5kg',
    nameAr: 'شوال أرز بسمتي 5 كجم',
    category: 'grain',
    buyPriceSdg: 1800,
    sellPriceSdg: 2400,
    minStockQty: 2,
    modelId: 'rice_sack',
    shelfId: 'shelf_grains',
    shelfCategory: 'حبوب ومواد تموينية',
    descriptionAr: 'كيس أرز طويل الحبة محكم الإغلاق.',
    color: '#fef3c7',
  },
  {
    id: 'sugar_sack_10kg',
    nameAr: 'جوال سكر كنانة 10 كجم',
    category: 'grain',
    buyPriceSdg: 3200,
    sellPriceSdg: 4100,
    minStockQty: 2,
    modelId: 'sugar_sack',
    shelfId: 'shelf_grains',
    shelfCategory: 'حبوب ومواد تموينية',
    descriptionAr: 'جوال سكر أبيض نقي من مصانع كنانة.',
    color: '#f8fafc',
  },
  {
    id: 'canned_ful',
    nameAr: 'علبة فول مدمس سوداني',
    category: 'grocery',
    buyPriceSdg: 300,
    sellPriceSdg: 450,
    minStockQty: 4,
    modelId: 'canned_ful',
    shelfId: 'shelf_groceries',
    shelfCategory: 'معلبات ومخبوزات',
    descriptionAr: 'معلبات فول مدمس جاهزة للاستخدام.',
    color: '#d97706',
  },
  {
    id: 'fresh_bread',
    nameAr: 'رغيف خبز بلدي طازج',
    category: 'grocery',
    buyPriceSdg: 70,
    sellPriceSdg: 100,
    minStockQty: 6,
    modelId: 'fresh_bread',
    shelfId: 'shelf_groceries',
    shelfCategory: 'معلبات ومخبوزات',
    descriptionAr: 'خبز طازج مخبوز اليوم.',
    color: '#d4a36a',
  },
  {
    id: 'laundry_soap',
    nameAr: 'صابون غسيل وتنظيف',
    category: 'household',
    buyPriceSdg: 250,
    sellPriceSdg: 380,
    minStockQty: 3,
    modelId: 'laundry_soap',
    shelfId: 'shelf_household',
    shelfCategory: 'منظفات وكراتين',
    descriptionAr: 'عبوة صابون ومسحوق غسيل عالية الجودة.',
    color: '#10b981',
  },
  {
    id: 'kenyan_tea',
    nameAr: 'كرتونة شاي كيني فاخر',
    category: 'household',
    buyPriceSdg: 500,
    sellPriceSdg: 700,
    minStockQty: 3,
    modelId: 'tea_carton',
    shelfId: 'shelf_household',
    shelfCategory: 'منظفات وكراتين',
    descriptionAr: 'عبوة كرتونية من الشاي الكيني الأصلي.',
    color: '#7c2d12',
  },
  {
    id: 'cooking_oil',
    nameAr: 'قارورة زيت طعام صافي',
    category: 'grocery',
    buyPriceSdg: 650,
    sellPriceSdg: 900,
    minStockQty: 3,
    modelId: 'cooking_oil',
    shelfId: 'shelf_groceries',
    shelfCategory: 'معلبات ومخبوزات',
    descriptionAr: 'زيت طعام نباتي نقي.',
    color: '#eab308',
  },
];

export const INITIAL_SHOP_PRODUCTS = SHOP_PRODUCTS_CATALOG;

export const SHOP_SHELF_DEFINITIONS: Omit<ShopShelfState, 'items'>[] = [
  {
    shelfId: 'shelf_beverages',
    nameAr: 'رف المشروبات والبرادات',
    category: 'مشروبات وبرادات',
    allowedProductIds: ['mineral_water', 'mango_juice', 'cola_can'],
    maxPerProductVisual: 3,
  },
  {
    shelfId: 'shelf_grains',
    nameAr: 'رف الحبوب والتموين',
    category: 'حبوب ومواد تموينية',
    allowedProductIds: ['rice_sack_5kg', 'sugar_sack_10kg'],
    maxPerProductVisual: 3,
  },
  {
    shelfId: 'shelf_groceries',
    nameAr: 'رف المعلبات والمخبوزات',
    category: 'معلبات ومخبوزات',
    allowedProductIds: ['canned_ful', 'fresh_bread', 'cooking_oil'],
    maxPerProductVisual: 3,
  },
  {
    shelfId: 'shelf_household',
    nameAr: 'رف المنظفات والمنتجات الكرتونية',
    category: 'منظفات وكراتين',
    allowedProductIds: ['laundry_soap', 'kenyan_tea'],
    maxPerProductVisual: 3,
  },
];

const INITIAL_STOCK_SPLIT: Record<string, { shelfQty: number; storageQty: number }> = {
  mineral_water: { shelfQty: 6, storageQty: 6 },
  mango_juice: { shelfQty: 5, storageQty: 4 },
  cola_can: { shelfQty: 6, storageQty: 4 },
  rice_sack_5kg: { shelfQty: 3, storageQty: 3 },
  sugar_sack_10kg: { shelfQty: 3, storageQty: 2 },
  canned_ful: { shelfQty: 5, storageQty: 4 },
  fresh_bread: { shelfQty: 8, storageQty: 4 },
  laundry_soap: { shelfQty: 4, storageQty: 3 },
  kenyan_tea: { shelfQty: 4, storageQty: 4 },
  cooking_oil: { shelfQty: 4, storageQty: 3 },
};

export function computeInventoryValueSdg(inventory: Record<string, ProductStockLocation>): number {
  let total = 0;
  for (const prod of SHOP_PRODUCTS_CATALOG) {
    const loc = inventory[prod.id];
    if (!loc) continue;
    total += (loc.shelfQty + loc.storageQty) * prod.buyPriceSdg;
  }
  return total;
}

export function createInitialShopState(): ShopState {
  const inventory: Record<string, ProductStockLocation> = {};
  for (const prod of SHOP_PRODUCTS_CATALOG) {
    const split = INITIAL_STOCK_SPLIT[prod.id] ?? { shelfQty: 3, storageQty: 2 };
    inventory[prod.id] = {
      productId: prod.id,
      shelfQty: split.shelfQty,
      storageQty: split.storageQty,
      receivingQty: 0,
      damagedQty: 0,
      missingQty: 0,
    };
  }

  const shelves: ShopShelfState[] = SHOP_SHELF_DEFINITIONS.map((def) => ({
    ...def,
    items: def.allowedProductIds.map((pid) => ({
      productId: pid,
      quantity: inventory[pid]?.shelfQty ?? 0,
    })),
  }));

  return {
    inventory,
    shelves,
    finance: {
      shopBudgetSdg: 25000,
      cashRegisterSdg: 1500,
      openingFloatSdg: 1500,
      inventoryValueSdg: computeInventoryValueSdg(inventory),
      ledger: [],
    },
    sales: [],
    supplierOrders: [],
    customers: {},
    shifts: [],
    payrollRecords: [],
  };
}

export const INITIAL_SOUQ_SHELVES: ShopShelfState[] = createInitialShopState().shelves;

export const DEFAULT_CARRYABLE_WORLD_OBJECTS: CarryableWorldObjectState[] = [
  {
    id: 'carry_cargo_crate_market',
    nameAr: 'صندوق بضاعة',
    kind: 'cargo_crate',
    x: 6.2,
    y: 0,
    z: 12.0,
    yaw: 0,
    zoneAr: 'ساحة النيل المفتوحة',
  },
  {
    id: 'carry_water_crate_house',
    nameAr: 'صندوق مياه',
    kind: 'water_crate',
    x: -14.2,
    y: 0,
    z: 68.5,
    yaw: 0.2,
    zoneAr: 'أمام المنزل السوداني',
  },
  {
    id: 'carry_chair_house',
    nameAr: 'كرسي',
    kind: 'wooden_chair',
    x: -12.6,
    y: 0.03,
    z: 76.6,
    yaw: -0.4,
    zoneAr: 'المنزل السوداني القديم',
  },
  {
    id: 'carry_shopping_bag_souq',
    nameAr: 'كيس مشتريات',
    kind: 'shopping_bag',
    x: 23.6,
    y: 0.025,
    z: 33.4,
    yaw: 0.15,
    zoneAr: 'أمام بقالة الحاج بابكر',
  },
  {
    id: 'carry_supply_box_storage',
    nameAr: 'صندوق تموين',
    kind: 'supply_box',
    x: 24.3,
    y: 0.03,
    z: 39.8,
    yaw: 0,
    zoneAr: 'داخل مخزن الدكان',
  },
];
