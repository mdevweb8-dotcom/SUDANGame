import {
  AccessoryId,
  BeardStyle,
  BottomClothingId,
  ClothingCatalogItem,
  EyebrowStyle,
  FaceShape,
  FacialDetail,
  FootwearId,
  HairStyle,
  HeadwearId,
  TopClothingId,
} from '../types/character';

export const SKIN_TONES: { id: string; labelAr: string; hex: string }[] = [
  { id: 'wheat', labelAr: 'قمحي فاتح', hex: '#c8956c' },
  { id: 'warm_bronze', labelAr: 'برونزي دافئ', hex: '#a87049' },
  { id: 'sudanese_caramel', labelAr: 'حنطي سوداني', hex: '#8b5535' },
  { id: 'deep_chestnut', labelAr: 'أسمر كستنائي', hex: '#6c3e24' },
  { id: 'rich_mahogany', labelAr: 'داكن غني', hex: '#4f2c19' },
  { id: 'ebony', labelAr: 'أبنوسي', hex: '#371e12' },
];

export const FACE_SHAPES: { id: FaceShape; labelAr: string }[] = [
  { id: 'oval', labelAr: 'بيضاوي' },
  { id: 'square', labelAr: 'مربع متناسق' },
  { id: 'angular', labelAr: 'حادت الملامح' },
  { id: 'round', labelAr: 'مستدير' },
];

export const HAIR_STYLES: { id: HairStyle; labelAr: string; genderHint?: 'male' | 'female' | 'all' }[] = [
  { id: 'short_fade', labelAr: 'قصة قصيرة متدرجة', genderHint: 'all' },
  { id: 'curly_afro', labelAr: 'شعر مجعد طبيعي', genderHint: 'all' },
  { id: 'swept_back', labelAr: 'مصفف للخلف', genderHint: 'all' },
  { id: 'braids', labelAr: 'ضفائر تقليدية', genderHint: 'all' },
  { id: 'hijab_wrap', labelAr: 'طرحة / غطاء رأس', genderHint: 'female' },
  { id: 'shaved', labelAr: 'حلاقة كاملة', genderHint: 'all' },
];

export const HAIR_COLORS: { labelAr: string; hex: string }[] = [
  { labelAr: 'أسود طبيعي', hex: '#171412' },
  { labelAr: 'بني داكن', hex: '#2c1e16' },
  { labelAr: 'كستنائي', hex: '#4a2c1d' },
  { labelAr: 'رمادي وقور', hex: '#7a7772' },
];

export const BEARD_STYLES: { id: BeardStyle; labelAr: string }[] = [
  { id: 'none', labelAr: 'بدون لحية' },
  { id: 'stubble', labelAr: 'ذقن خفيفة' },
  { id: 'trimmed_full', labelAr: 'لحية مهذبة' },
  { id: 'goatee', labelAr: 'سكسوكة' },
];

export const EYEBROW_STYLES: { id: EyebrowStyle; labelAr: string }[] = [
  { id: 'natural', labelAr: 'طبيعي' },
  { id: 'thick', labelAr: 'كثيف' },
  { id: 'arched', labelAr: 'مقوس' },
  { id: 'sharp', labelAr: 'مستقيم حاد' },
];

export const FACIAL_DETAILS: { id: FacialDetail; labelAr: string }[] = [
  { id: 'none', labelAr: 'بشرة صافية' },
  { id: 'shulukh_classic', labelAr: 'شلوخ سودانية تقليدية' },
  { id: 'beauty_mark', labelAr: 'شامة وجه' },
  { id: 'scar_brow', labelAr: 'أثر حاجب' },
];

export const TOP_CATALOG: ClothingCatalogItem[] = [
  {
    id: 'sudanese_jalabiya' satisfies TopClothingId,
    slot: 'top',
    labelAr: 'جلابية سودانية فاخرة',
    categoryAr: 'ملابس سودانية',
    defaultColor: '#f3efe6',
    palette: ['#f3efe6', '#e6decb', '#263849', '#6d5b49', '#1e2022'],
  },
  {
    id: 'casual_shirt' satisfies TopClothingId,
    slot: 'top',
    labelAr: 'قميص كاجوال بأزرار',
    categoryAr: 'ملابس يومية',
    defaultColor: '#2d4b63',
    palette: ['#2d4b63', '#e8e4dc', '#5f6f52', '#7a3e38', '#33363b'],
  },
  {
    id: 'work_vest' satisfies TopClothingId,
    slot: 'top',
    labelAr: 'سترة عمل ميدانية',
    categoryAr: 'ملابس عمل',
    defaultColor: '#c97a24',
    palette: ['#c97a24', '#394c5c', '#5b6346', '#9e382e'],
  },
  {
    id: 'everyday_tee' satisfies TopClothingId,
    slot: 'top',
    labelAr: 'تيشيرت قطني مريح',
    categoryAr: 'ملابس يومية',
    defaultColor: '#3f5a4f',
    palette: ['#3f5a4f', '#222428', '#d9d2c5', '#874636', '#324861'],
  },
];

export const BOTTOM_CATALOG: ClothingCatalogItem[] = [
  {
    id: 'traditional_sirwal' satisfies BottomClothingId,
    slot: 'bottom',
    labelAr: 'سروال سوداني تقليدي',
    categoryAr: 'ملابس سودانية',
    defaultColor: '#eee9df',
    palette: ['#eee9df', '#ded5c3', '#2d3138', '#4f463c'],
  },
  {
    id: 'denim_jeans' satisfies BottomClothingId,
    slot: 'bottom',
    labelAr: 'بنطال جينز عصري',
    categoryAr: 'ملابس يومية',
    defaultColor: '#283c52',
    palette: ['#283c52', '#1c2026', '#4a5562', '#615445'],
  },
  {
    id: 'work_cargo' satisfies BottomClothingId,
    slot: 'bottom',
    labelAr: 'بنطال عمل بجيوب',
    categoryAr: 'ملابس عمل',
    defaultColor: '#5c5343',
    palette: ['#5c5343', '#2f3831', '#25272b'],
  },
];

export const FOOTWEAR_CATALOG: ClothingCatalogItem[] = [
  {
    id: 'sudanese_markoub' satisfies FootwearId,
    slot: 'footwear',
    labelAr: 'مركوب سوداني أصيل',
    categoryAr: 'ملابس سودانية',
    defaultColor: '#7a2e22',
    palette: ['#7a2e22', '#4a2818', '#1d1b1a', '#b68944'],
  },
  {
    id: 'urban_sneakers' satisfies FootwearId,
    slot: 'footwear',
    labelAr: 'حذاء رياضي يومي',
    categoryAr: 'ملابس يومية',
    defaultColor: '#dcd9d0',
    palette: ['#dcd9d0', '#202226', '#33485e', '#823f35'],
  },
  {
    id: 'work_boots' satisfies FootwearId,
    slot: 'footwear',
    labelAr: 'حذاء عمل متين',
    categoryAr: 'ملابس عمل',
    defaultColor: '#4c3422',
    palette: ['#4c3422', '#23201e', '#6e5235'],
  },
];

export const HEADWEAR_CATALOG: ClothingCatalogItem[] = [
  {
    id: 'none' satisfies HeadwearId,
    slot: 'headwear',
    labelAr: 'بدون غطاء رأس',
    categoryAr: 'عام',
    defaultColor: '#ffffff',
    palette: ['#ffffff'],
  },
  {
    id: 'sudanese_amama' satisfies HeadwearId,
    slot: 'headwear',
    labelAr: 'عمامة سودانية',
    categoryAr: 'ملابس سودانية',
    defaultColor: '#f6f3eb',
    palette: ['#f6f3eb', '#e5decb', '#2b333d', '#5c4d3c'],
  },
  {
    id: 'embroidered_tagia' satisfies HeadwearId,
    slot: 'headwear',
    labelAr: 'طاقية مطرزة',
    categoryAr: 'ملابس سودانية',
    defaultColor: '#f2ece1',
    palette: ['#f2ece1', '#2b3b4e', '#5d4734'],
  },
];

export const ACCESSORY_CATALOG: { id: AccessoryId; labelAr: string }[] = [
  { id: 'none', labelAr: 'بدون إكسسوار' },
  { id: 'sunglasses', labelAr: 'نظارة شمسية' },
  { id: 'leather_watch', labelAr: 'ساعة يد جلدية' },
  { id: 'crossbody_bag', labelAr: 'حقيبة كتف جلدية' },
];
