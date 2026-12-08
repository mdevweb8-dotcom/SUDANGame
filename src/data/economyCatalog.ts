export interface GameStartDefaultsConfig {
  startingMoney: number;
  startingDebt: number;
  startingJobTitle: string;
  startingHousingTitle: string;
  startingTimeMinutes: number; // 390 = 06:30 AM
  startingDayNumber: number;
  startingPosition: { x: number; y: number; z: number; yaw: number };
  startingHunger: number;
  startingThirst: number;
  startingEnergy: number;
}

export const GAME_START_DEFAULTS: GameStartDefaultsConfig = {
  startingMoney: 340,
  startingDebt: 18000,
  startingJobTitle: 'عاطل',
  startingHousingTitle: 'منزل قديم',
  startingTimeMinutes: 390, // 06:30 AM
  startingDayNumber: 1,
  startingPosition: { x: -19.2, y: 0, z: 78.6, yaw: 0 },
  startingHunger: 62,
  startingThirst: 56,
  startingEnergy: 78,
};

export interface HouseRoutineConfig {
  bedWakeDurationSec: number;
  wuduDurationSec: number;
  prayerDurationSec: number;
  milkHeatDurationSec: number;
  teaDrinkDurationSec: number;
  eatDurationSec: number;
  teaRestoreThirst: number;
  teaRestoreHunger: number;
  teaRestoreEnergy: number;
  breakfastRestoreHunger: number;
  breakfastRestoreThirst: number;
  breakfastRestoreEnergy: number;
  prayerRestoreEnergy: number;
  jobReviewGameMinutes: number; // 120 game minutes = 2 game hours
}

export const HOUSE_ROUTINE_CONFIG: HouseRoutineConfig = {
  bedWakeDurationSec: 2.1,
  wuduDurationSec: 2.4,
  prayerDurationSec: 4.5,
  milkHeatDurationSec: 3.0,
  teaDrinkDurationSec: 2.2,
  eatDurationSec: 2.0,
  teaRestoreThirst: 38,
  teaRestoreHunger: 16,
  teaRestoreEnergy: 24,
  breakfastRestoreHunger: 36,
  breakfastRestoreThirst: 8,
  breakfastRestoreEnergy: 18,
  prayerRestoreEnergy: 12,
  jobReviewGameMinutes: 120,
};

export interface ShopWorkScheduleConfig {
  morningShiftStartMinutes: number; // 08:00 = 480
  lunchBreakStartMinutes: number; // 13:30 = 810
  eveningShiftStartMinutes: number; // 15:30 = 930
  closingMinutes: number; // 19:30 = 1170
  baseDailyWage: number; // 3,000 SDG
  taskBonusPerItem: number; // 250 SDG
  customerSaleBonus: number; // 150 SDG
  honestyBonus: number; // 400 SDG
}

export const SHOP_BOSS_PHILOSOPHY_AR =
  'الشغل هنا محتاج أمانة وسرعة. لو اشتغلت كويس بنزيدك، ولو قصرت راتبك ممكن ينقص.';

export const SHOP_WORK_CONFIG: ShopWorkScheduleConfig & {
  baseDailySalarySdg: number;
  minDailySalarySdg: number;
  openingFloatSdg: number;
  shift1GameMinutes: number;
  shift2GameMinutes: number;
  dustPilesCount: number;
  trashBagsCount: number;
  looseBoxesCount: number;
  deliveryCratesCount: number;
} = {
  morningShiftStartMinutes: 480, // 08:00 AM
  lunchBreakStartMinutes: 810, // 01:30 PM
  eveningShiftStartMinutes: 930, // 03:30 PM
  closingMinutes: 1170, // 07:30 PM
  baseDailyWage: 3000,
  baseDailySalarySdg: 3000,
  minDailySalarySdg: 1000,
  openingFloatSdg: 1500,
  shift1GameMinutes: 120, // 2 game hours
  shift2GameMinutes: 300, // 5 game hours
  taskBonusPerItem: 250,
  customerSaleBonus: 150,
  honestyBonus: 400,
  dustPilesCount: 3,
  trashBagsCount: 2,
  looseBoxesCount: 3,
  deliveryCratesCount: 3,
};

export interface SupplierInvoiceLine {
  id: string;
  itemNameAr: string;
  billedQty: number;
  deliveredQty: number;
  damagedQty: number;
  noteAr: string;
}

export interface SupplierDeliverySpec {
  supplierNameAr: string;
  invoiceNumber: string;
  crateCount: number;
  actualMissingTotal: number;
  actualDamagedTotal: number;
  lines: SupplierInvoiceLine[];
}

export const SHOP_SUPPLIER_DELIVERY: SupplierDeliverySpec = {
  supplierNameAr: 'المورد أبو الفضل — شركة النيل للتوريد',
  invoiceNumber: 'INV-2026-418',
  crateCount: 3,
  actualMissingTotal: 1,
  actualDamagedTotal: 1,
  lines: [
    {
      id: 'sugar_10kg',
      itemNameAr: 'جوال سكر كنانة 10 كجم',
      billedQty: 6,
      deliveredQty: 5,
      damagedQty: 0,
      noteAr: 'وصل 5 جوالات فقط بدلاً من 6 (نقص 1)',
    },
    {
      id: 'cooking_oil',
      itemNameAr: 'كرتونة زيت طعام صافي',
      billedQty: 8,
      deliveredQty: 8,
      damagedQty: 1,
      noteAr: 'العدد كامل 8 كراتين لكن توجد كرتونة 1 مسربة وتالفة',
    },
    {
      id: 'kenyan_tea',
      itemNameAr: 'كرتونة شاي كيني فاخر',
      billedQty: 10,
      deliveredQty: 10,
      damagedQty: 0,
      noteAr: 'الكمية مطابقة وسليمة بالكامل',
    },
  ],
};

export interface CustomerRequestedLine {
  productId: string;
  quantity: number;
}

export interface CustomerDialogueOption {
  id: string;
  labelAr: string;
  priceSdg?: number;
  trustDelta: number;
  replyAr: string;
  outcome?: 'sale' | 'discount' | 'rejected' | 'thief_caught' | 'thief_fled';
}

export interface ShopCustomerStory {
  id: string;
  nameAr: string;
  roleAr: string;
  personalityAr?: string;
  requestedItemAr: string;
  requestedLines?: CustomerRequestedLine[];
  basePriceSdg: number;
  itemPriceSdg: number;
  greetingAr: string;
  dialogueAr: string;
  replyThankAr: string;
  isHaggler?: boolean;
  isThief?: boolean;
  hagglerOptions?: CustomerDialogueOption[];
  thiefOptions?: CustomerDialogueOption[];
}

export const SHOP_CUSTOMERS: ShopCustomerStory[] = [
  {
    id: 'cust_um_kulthum',
    nameAr: 'أم كلثوم (جارة من الحي)',
    roleAr: 'ربة منزل',
    personalityAr: 'ودودة ومقدّرة للأمانة',
    requestedItemAr: 'كرتونة شاي كيني + رغيفين خبز طازج',
    requestedLines: [
      { productId: 'kenyan_tea', quantity: 1 },
      { productId: 'fresh_bread', quantity: 2 },
    ],
    basePriceSdg: 900,
    itemPriceSdg: 900,
    greetingAr: 'السلام عليكم يا ولدي، كيف شغلك الجديد؟',
    dialogueAr: 'محتاجة كرتونة شاي كيني ورغيفين خبز طازج للبيت سريع الله يبارك فيك.',
    replyThankAr: 'كتر خيرك يا ولدي وسلمت يداك، ربنا يرزقكم في هذا الدكان الطيب.',
  },
  {
    id: 'cust_mubarak',
    nameAr: 'الأستاذ مبارك (معلم الحي)',
    roleAr: 'معلم متقاعد',
    personalityAr: 'مهذب ودقيق في الحساب',
    requestedItemAr: 'قارورة زيت طعام + رغيفين خبز طازج',
    requestedLines: [
      { productId: 'cooking_oil', quantity: 1 },
      { productId: 'fresh_bread', quantity: 2 },
    ],
    basePriceSdg: 1100,
    itemPriceSdg: 1100,
    greetingAr: 'مرحباً يا بطل، ما شاء الله دكان الحاج بابكر منور.',
    dialogueAr: 'عاوز قارورة زيت طعام ورغيفين خبز طازجة، كم الحساب يا ابني؟',
    replyThankAr: 'تفضل الحساب تام. بارك الله في أمانتكم وحسن معاملتكم.',
  },
  {
    id: 'cust_salwa',
    nameAr: 'سلوى (طالبة جامعية)',
    roleAr: 'طالبة بالجامعة',
    personalityAr: 'عجولة وتفضل التحويل البنكي أحياناً',
    requestedItemAr: 'عصير مانجو كنانة (2) + مياه معدنية (1)',
    requestedLines: [
      { productId: 'mango_juice', quantity: 2 },
      { productId: 'mineral_water', quantity: 1 },
    ],
    basePriceSdg: 950,
    itemPriceSdg: 950,
    greetingAr: 'مساء الخير، عندي محاضرة بعد شوية وعاوزة حاجة باردة سريع.',
    dialogueAr: 'اديني علبتين عصير مانجو كنانة وقارورة مياه معدنية لو سمحت.',
    replyThankAr: 'تسلم يا غالي، المعاملة عندكم راقية وسريعة!',
  },
  {
    id: 'cust_osman',
    nameAr: 'العم عثمان (جار السوق)',
    roleAr: 'حرفي متقاعد',
    personalityAr: 'بشوش ويحب السؤال عن الأسعار',
    requestedItemAr: 'علبتي فول مدمس + مشروب غازي كولا',
    requestedLines: [
      { productId: 'canned_ful', quantity: 2 },
      { productId: 'cola_can', quantity: 1 },
    ],
    basePriceSdg: 1200,
    itemPriceSdg: 1200,
    greetingAr: 'أهلاً بأهل الدكان الطيبين، كيف السوق اليوم؟',
    dialogueAr: 'جهز لي علبتين فول مدمس وعلبة كولا باردة الله يعافيك.',
    replyThankAr: 'الله يعطيك العافية، بضاعتكم نضيفة ومرتبة.',
  },
  {
    id: 'cust_awad',
    nameAr: 'عوض (الزبون المفاصل)',
    roleAr: 'زبون عنيد ومفاصل',
    personalityAr: 'مفاصل ويحاول تخفيض السعر أو الدين',
    requestedItemAr: 'شوال أرز بسمتي 5 كجم',
    requestedLines: [{ productId: 'rice_sack_5kg', quantity: 1 }],
    basePriceSdg: 2400,
    itemPriceSdg: 2400,
    greetingAr: 'يا زول مرحب، وين الحاج بابكر اليوم؟',
    dialogueAr:
      'شوال الأرز ده بـ 2,400 جنيه كتير شديد! نزّل لي 150 جنيه أو سجّلها لي في الشكك لآخر الشهر.',
    replyThankAr: 'كويس إنكم بتفهموا الزبون! شكراً يا غالي.',
    isHaggler: true,
    hagglerOptions: [
      {
        id: 'discount_deal',
        labelAr: 'تخفيض 150 ج لإرضاء الزبون وكسب عودته (2,250 SDG)',
        priceSdg: 2250,
        trustDelta: 2,
        replyAr: 'عشان خاطرك يا عم عوض عملنا ليك تخفيض 150 جنيه، والحساب 2,250 جنيه كاش.',
        outcome: 'discount',
      },
      {
        id: 'sell_normal',
        labelAr: 'التمسك بالسعر الرسمي كاش (2,400 SDG)',
        priceSdg: 2400,
        trustDelta: 5,
        replyAr: 'والله يا عم عوض دي أسعار الدكان الثابتة وجودة الأرز ممتازة وما بتتعوض.',
        outcome: 'sale',
      },
      {
        id: 'credit_approved',
        labelAr: 'إعطاء البضاعة بالدين (تسجيل بالدفتر دون استلام نقدي)',
        priceSdg: 0,
        trustDelta: -10,
        replyAr: 'سجّلنا الشوال عليك بالدين يا عم عوض رغم تعليمات الحاج بابكر.',
        outcome: 'rejected',
      },
      {
        id: 'reject_polite',
        labelAr: 'رفض التفاوض والدين والاعتذار بلباقة',
        priceSdg: 0,
        trustDelta: 3,
        replyAr: 'المعذرة يا عم عوض، لا يمكننا البيع بأقل من السعر الرسمي أو بالدين حالياً.',
        outcome: 'rejected',
      },
    ],
  },
  {
    id: 'cust_thief',
    nameAr: 'شخص مريب (محاولة سرقة)',
    roleAr: 'مشتبه به في السوق',
    personalityAr: 'مريب ويترقب غفلة العامل',
    requestedItemAr: 'محاولة مد اليد نحو الكاشير',
    requestedLines: [],
    basePriceSdg: 0,
    itemPriceSdg: 0,
    greetingAr: '...',
    dialogueAr:
      'أعطيني علبة عصير بسرعة والتفت للرف الخلفي! (يحاول مد يده نحو صندوق المال والدرج)',
    replyThankAr: '',
    isThief: true,
    thiefOptions: [
      {
        id: 'confront_thief',
        labelAr: 'صده بحزم ومنعه من الاقتراب من صندوق المال (حماية الأمانة)',
        trustDelta: 10,
        replyAr: 'ابعد يدك عن الصندوق فوراً! الدكان هنا تحت الأمانة ومحمي بالكامل.',
        outcome: 'thief_fled',
      },
      {
        id: 'call_police',
        labelAr: 'الصراخ والاستنجاد بدورية المرور والشرطة (الملازم خالد)',
        trustDelta: 12,
        replyAr: 'يا شرطة! يا ملازم خالد! في محاولة سرقة في دكان الحاج بابكر!',
        outcome: 'thief_caught',
      },
      {
        id: 'shout_boss',
        labelAr: 'النداء على صاحب الدكان (يا حاج بابكر تعال شوف الزول ده!)',
        trustDelta: 6,
        replyAr: 'يا حاج بابكر! تعال للمحل سريع الزول ده بمد يده في الدرج!',
        outcome: 'thief_fled',
      },
    ],
  },
];

export const DEBT_REPAYMENT_TIERS = [
  { amountSdg: 500, labelAr: 'سداد 500 جنيه (قسط خفيف)' },
  { amountSdg: 1000, labelAr: 'سداد 1,000 جنيه (قسط متوسط)' },
  { amountSdg: 3000, labelAr: 'سداد 3,000 جنيه (يومية كاملة)' },
];

export interface PrayerWindowInfo {
  id: string;
  nameAr: string;
}

export function getPrayerWindowFromMinutes(minutesOfDay: number): PrayerWindowInfo {
  const m = ((Math.floor(minutesOfDay) % 1440) + 1440) % 1440;
  if (m >= 270 && m < 420) return { id: 'fajr', nameAr: 'صلاة الفجر' };
  if (m >= 420 && m < 720) return { id: 'duha', nameAr: 'صلاة الضحى (نافلة)' };
  if (m >= 720 && m < 915) return { id: 'dhuhr', nameAr: 'صلاة الظهر' };
  if (m >= 915 && m < 1065) return { id: 'asr', nameAr: 'صلاة العصر' };
  if (m >= 1065 && m < 1155) return { id: 'maghrib', nameAr: 'صلاة المغرب' };
  return { id: 'isha', nameAr: 'صلاة العشاء' };
}

export interface DailyJobListing {
  id: string;
  titleAr: string;
  locationAr: string;
  dailyPaySdg: number;
  tasksAr: string[];
  descriptionAr: string;
  employerNameAr: string;
  availableForApply: boolean;
  reviewGameMinutes: number;
}

export const DAILY_JOB_BOARD: DailyJobListing[] = [
  {
    id: 'shop_worker',
    titleAr: 'عامل دكان',
    locationAr: 'السوق الشعبي',
    dailyPaySdg: 3000,
    tasksAr: ['تنظيف', 'ترتيب', 'استلام', 'بيع', 'حسابات', 'فتح وإغلاق'],
    descriptionAr:
      'مطلوب عامل أمين ونشيط للعمل في دكان بقالة بالسوق الشعبي. العمل فترتين مع استراحة غداء، والمهام تشمل تنظيف المحل، ترتيب البضائع على الأرفف، استلام الموردين، البيع للزبائن، جرد الصندوق، وفتح وإغلاق الدكان.',
    employerNameAr: 'الحاج بابكر (صاحب الدكان)',
    availableForApply: true,
    reviewGameMinutes: HOUSE_ROUTINE_CONFIG.jobReviewGameMinutes,
  },
  {
    id: 'warehouse_helper',
    titleAr: 'مساعد مخزن',
    locationAr: 'المنطقة الصناعية',
    dailyPaySdg: 2600,
    tasksAr: ['فرز البضائع', 'رص الكراتين', 'مراجعة الفواتير'],
    descriptionAr: 'مساعدة أمين المخزن في فرز الشحنات اليومية وترتيب الرفوف.',
    employerNameAr: 'مخازن النيل التجارية',
    availableForApply: false,
    reviewGameMinutes: 120,
  },
  {
    id: 'restaurant_worker',
    titleAr: 'عامل مطعم',
    locationAr: 'شارع النيل',
    dailyPaySdg: 2400,
    tasksAr: ['تقديم الطلبات', 'تنظيف الطاولات', 'تجهيز الشاي'],
    descriptionAr: 'العمل في مطعم شعبي لتجهيز الصواني وتقديم الوجبات للرواد.',
    employerNameAr: 'مطعم النيل الشعبي',
    availableForApply: false,
    reviewGameMinutes: 120,
  },
  {
    id: 'loader_assistant',
    titleAr: 'مساعد تحميل',
    locationAr: 'السوق المركزي',
    dailyPaySdg: 2800,
    tasksAr: ['تحميل الشاحنات', 'تفريغ الحبوب', 'التثبيت'],
    descriptionAr: 'تحميل وتنزيل الأكياس والصناديق في سوق الخضار والحبوب.',
    employerNameAr: 'موقف اللواري',
    availableForApply: false,
    reviewGameMinutes: 120,
  },
  {
    id: 'cleaner_worker',
    titleAr: 'عامل نظافة',
    locationAr: 'الميدان العام',
    dailyPaySdg: 2000,
    tasksAr: ['كنس الساحة', 'جمع النفايات', 'تنظيم الممرات'],
    descriptionAr: 'نظافة المرافق والممرات في الفترة الصباحية.',
    employerNameAr: 'مكتب الخدمات المحلية',
    availableForApply: false,
    reviewGameMinutes: 120,
  },
];

export interface ItemUseEffect {
  restoreHealth?: number;
  restoreStamina?: number;
  restoreHunger?: number;
  restoreThirst?: number;
  refuelPercent?: number;
  effectLabelAr: string;
}

export const ITEM_EFFECTS: Record<string, ItemUseEffect> = {
  water_bottle: {
    restoreHealth: 6,
    restoreStamina: 24,
    restoreThirst: 42,
    effectLabelAr: '+42 ارتواء · +24 طاقة',
  },
  hibiscus_bottle: {
    restoreHealth: 10,
    restoreStamina: 30,
    restoreThirst: 46,
    effectLabelAr: '+46 ارتواء · +30 طاقة',
  },
  tamarind_drink: {
    restoreHealth: 8,
    restoreStamina: 28,
    restoreThirst: 44,
    effectLabelAr: '+44 ارتواء · +28 طاقة',
  },
  arabic_coffee_pack: {
    restoreHealth: 10,
    restoreStamina: 44,
    restoreThirst: 20,
    effectLabelAr: '+44 طاقة · +20 ارتواء',
  },
  biscuit_box: {
    restoreHealth: 12,
    restoreStamina: 22,
    restoreHunger: 32,
    effectLabelAr: '+32 شبع · +22 طاقة',
  },
  prod_kassala_mango: {
    restoreHealth: 20,
    restoreStamina: 30,
    restoreHunger: 28,
    restoreThirst: 18,
    effectLabelAr: '+28 شبع · +18 ارتواء',
  },
  prod_dongola_dates: {
    restoreHealth: 18,
    restoreStamina: 36,
    restoreHunger: 34,
    effectLabelAr: '+34 شبع · +36 طاقة',
  },
  prod_fresh_veggies: {
    restoreHealth: 18,
    restoreStamina: 20,
    restoreHunger: 30,
    effectLabelAr: '+30 شبع · +18 صحة',
  },
  meal_foul: {
    restoreHealth: 30,
    restoreStamina: 45,
    restoreHunger: 55,
    effectLabelAr: '+55 شبع · +45 طاقة',
  },
  meal_shaiya: {
    restoreHealth: 45,
    restoreStamina: 55,
    restoreHunger: 68,
    effectLabelAr: '+68 شبع · +55 طاقة',
  },
  meal_kisra_mullah: {
    restoreHealth: 40,
    restoreStamina: 50,
    restoreHunger: 62,
    effectLabelAr: '+62 شبع · +50 طاقة',
  },
  drink_karkadeh: {
    restoreHealth: 10,
    restoreStamina: 32,
    restoreThirst: 45,
    effectLabelAr: '+45 ارتواء · +32 طاقة',
  },
  cafe_jebena: {
    restoreHealth: 8,
    restoreStamina: 48,
    restoreThirst: 25,
    effectLabelAr: '+48 طاقة · +25 ارتواء',
  },
  cafe_mint_tea: {
    restoreHealth: 8,
    restoreStamina: 34,
    restoreThirst: 38,
    effectLabelAr: '+38 ارتواء · +34 طاقة',
  },
  cafe_zalabia: {
    restoreHealth: 20,
    restoreStamina: 32,
    restoreHunger: 38,
    effectLabelAr: '+38 شبع · +32 طاقة',
  },
  ff_taamiya: {
    restoreHealth: 24,
    restoreStamina: 30,
    restoreHunger: 45,
    effectLabelAr: '+45 شبع · +30 طاقة',
  },
  ff_shawarma: {
    restoreHealth: 36,
    restoreStamina: 40,
    restoreHunger: 58,
    effectLabelAr: '+58 شبع · +40 طاقة',
  },
  ff_cola_cold: {
    restoreHealth: 5,
    restoreStamina: 25,
    restoreThirst: 36,
    effectLabelAr: '+36 ارتواء · +25 طاقة',
  },
  fuel_jerrycan: { refuelPercent: 45, effectLabelAr: 'تعبئة +45% وقود للمركبة' },
};
