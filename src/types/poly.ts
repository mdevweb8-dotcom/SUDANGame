export type PolyHairOption = 'قصير' | 'طويل' | 'كيرلي' | 'أصلع' | 'كاب' | 'طاقية';
export type PolyHairColorName = 'أسود' | 'بني' | 'أشقر';
export type PolySkinColorName = 'فاتح' | 'قمحي' | 'أسمر' | 'أسود';
export type PolyMustacheOption = 'بدون' | 'شنب خفيف' | 'شنب تقيل' | 'لحية';
export type PolyClothingOption =
  | 'تيشيرت'
  | 'قميص'
  | 'بدلة'
  | 'جلابية'
  | 'توب سوداني'
  | 'ملابس عمال'
  | 'لبس طبيب'
  | 'لبس شرطة'
  | 'فنيلة';
export type PolyClothingColorName = 'أحمر' | 'أزرق' | 'أخضر' | 'أبيض' | 'أسود' | 'أصفر';
export type PolyPantsOption = 'جينز' | 'قماش' | 'شورت' | 'جلابية';
export type PolyShoesOption = 'سفنجة' | 'كوتشي' | 'جزمة';

export type EquippedGearId = 'cap' | 'backpack' | 'glasses' | 'watch' | 'tool';

export type EquippedGearState = Record<EquippedGearId, boolean>;

export const DEFAULT_EQUIPPED_GEAR: EquippedGearState = {
  cap: false,
  backpack: false,
  glasses: false,
  watch: true,
  tool: false,
};

export interface FaceFeatureSliders {
  eyeScale: number; // 0.75 .. 1.35
  browTilt: number; // -0.3 .. 0.3
  jawWidth: number; // 0.8 .. 1.25
  headScale: number; // 0.88 .. 1.15
}

export const DEFAULT_FACE_FEATURES: FaceFeatureSliders = {
  eyeScale: 1.0,
  browTilt: 0.0,
  jawWidth: 1.0,
  headScale: 1.0,
};

export const UNIFIED_WORLD_SCALE = {
  PLAYER_HEIGHT: 1.8,
  DOOR_HEIGHT: 2.1,
  DOOR_WIDTH: 1.12,
  CAR_LENGTH: 4.5,
} as const;

export interface PolyAssetItem {
  id: string;
  title: string;
  assetClass: string;
  glbUrl: string;
  previewGlbUrl?: string;
  thumbnailUrl: string;
  pageUrl?: string;
  description?: string;
  hasSkeleton?: boolean;
  sizeM?: { x: number; y: number; z: number };
}

export interface PolyEditorCustomization {
  name: string;
  assetId: string;
  title: string;
  glbUrl: string;
  thumbnailUrl: string;
  hairStyle: PolyHairOption;
  hairColor: string;
  skinColor: string;
  mustacheStyle: PolyMustacheOption;
  clothingStyle: PolyClothingOption;
  clothingColor: string;
  pantsStyle: PolyPantsOption;
  shoesStyle: PolyShoesOption;
  heightScale: number; // 0.9 .. 1.15 -> scale.y
  bulkScale: number; // 0.85 .. 1.25 -> scale.x & scale.z
  faceFeatures?: FaceFeatureSliders;
  equippedGear?: EquippedGearState;
  savedAt?: string;
}

export interface PolyWorldManifest {
  mainCharacter: PolyAssetItem;
  starterCharacters: PolyAssetItem[];
  streetNpcs: {
    woman: PolyAssetItem;
    worker: PolyAssetItem;
    doctor: PolyAssetItem;
    police: PolyAssetItem;
    kid: PolyAssetItem;
  };
  buildings: {
    house: PolyAssetItem;
    building: PolyAssetItem;
    shop: PolyAssetItem;
    hospital: PolyAssetItem;
    policeStation: PolyAssetItem;
    mosque: PolyAssetItem;
    school: PolyAssetItem;
  };
  vehicles: {
    car: PolyAssetItem;
    bus: PolyAssetItem;
    taxi: PolyAssetItem;
    ambulance: PolyAssetItem;
    motorcycle: PolyAssetItem;
  };
  furniture: {
    bed: PolyAssetItem;
    table: PolyAssetItem;
    chair: PolyAssetItem;
    sofa: PolyAssetItem;
    fridge: PolyAssetItem;
    tv: PolyAssetItem;
  };
}

export const POLY_HAIR_OPTIONS: PolyHairOption[] = [
  'قصير',
  'طويل',
  'كيرلي',
  'أصلع',
  'كاب',
  'طاقية',
];

export const POLY_HAIR_COLORS: { labelAr: PolyHairColorName; hex: string }[] = [
  { labelAr: 'أسود', hex: '#171412' },
  { labelAr: 'بني', hex: '#4a2c1d' },
  { labelAr: 'أشقر', hex: '#c99c4a' },
];

export const POLY_SKIN_COLORS: { labelAr: PolySkinColorName; hex: string }[] = [
  { labelAr: 'فاتح', hex: '#e4b898' },
  { labelAr: 'قمحي', hex: '#c8956c' },
  { labelAr: 'أسمر', hex: '#7d4a2d' },
  { labelAr: 'أسود', hex: '#3b2216' },
];

export const POLY_MUSTACHE_OPTIONS: PolyMustacheOption[] = [
  'بدون',
  'شنب خفيف',
  'شنب تقيل',
  'لحية',
];

export const POLY_CLOTHING_OPTIONS: PolyClothingOption[] = [
  'جلابية',
  'توب سوداني',
  'تيشيرت',
  'قميص',
  'بدلة',
  'ملابس عمال',
  'لبس طبيب',
  'لبس شرطة',
  'فنيلة',
];

export const POLY_CLOTHING_COLORS: { labelAr: PolyClothingColorName; hex: string }[] = [
  { labelAr: 'أحمر', hex: '#b91c1c' },
  { labelAr: 'أزرق', hex: '#1d4ed8' },
  { labelAr: 'أخضر', hex: '#15803d' },
  { labelAr: 'أبيض', hex: '#f3efe6' },
  { labelAr: 'أسود', hex: '#18181b' },
  { labelAr: 'أصفر', hex: '#eab308' },
];

export const POLY_PANTS_OPTIONS: PolyPantsOption[] = [
  'جينز',
  'قماش',
  'شورت',
  'جلابية',
];

export const POLY_SHOES_OPTIONS: PolyShoesOption[] = ['سفنجة', 'كوتشي', 'جزمة'];

export function createDefaultPolyCustomization(
  asset?: Partial<PolyAssetItem>
): PolyEditorCustomization {
  return {
    name: '',
    assetId: asset?.id ?? 'sudan_procedural_citizen',
    title: asset?.title ?? 'مواطن سوداني',
    glbUrl: 'procedural://sudan_humanoid',
    thumbnailUrl: asset?.thumbnailUrl ?? '',
    hairStyle: 'طاقية',
    hairColor: '#171412',
    skinColor: '#7d4a2d',
    mustacheStyle: 'بدون',
    clothingStyle: 'جلابية',
    clothingColor: '#f3efe6',
    pantsStyle: 'جلابية',
    shoesStyle: 'سفنجة',
    heightScale: 1.0,
    bulkScale: 1.0,
    faceFeatures: { ...DEFAULT_FACE_FEATURES },
    equippedGear: { ...DEFAULT_EQUIPPED_GEAR },
  };
}
