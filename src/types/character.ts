export type GenderOption = 'male' | 'female';

export type FaceShape = 'oval' | 'square' | 'angular' | 'round';

export type HairStyle =
  | 'short_fade'
  | 'curly_afro'
  | 'swept_back'
  | 'braids'
  | 'hijab_wrap'
  | 'shaved';

export type BeardStyle = 'none' | 'stubble' | 'trimmed_full' | 'goatee';

export type EyebrowStyle = 'natural' | 'thick' | 'arched' | 'sharp';

export type FacialDetail = 'none' | 'shulukh_classic' | 'beauty_mark' | 'scar_brow';

export type TopClothingId =
  | 'sudanese_jalabiya'
  | 'casual_shirt'
  | 'work_vest'
  | 'everyday_tee';

export type BottomClothingId =
  | 'traditional_sirwal'
  | 'denim_jeans'
  | 'work_cargo';

export type FootwearId =
  | 'sudanese_markoub'
  | 'urban_sneakers'
  | 'work_boots';

export type HeadwearId =
  | 'none'
  | 'sudanese_amama'
  | 'embroidered_tagia';

export type AccessoryId =
  | 'none'
  | 'sunglasses'
  | 'leather_watch'
  | 'crossbody_bag';

export interface CharacterAppearance {
  gender: GenderOption;
  skinTone: string; // Hex color
  faceShape: FaceShape;
  hairStyle: HairStyle;
  hairColor: string;
  beardStyle: BeardStyle;
  eyebrowStyle: EyebrowStyle;
  facialDetail: FacialDetail;
  heightMeters: number; // 1.62 - 1.92
}

export interface CharacterOutfit {
  top: TopClothingId;
  topColor: string;
  bottom: BottomClothingId;
  bottomColor: string;
  footwear: FootwearId;
  footwearColor: string;
  headwear: HeadwearId;
  headwearColor: string;
  accessory: AccessoryId;
}

import type { PolyEditorCustomization } from './poly';

export interface CharacterConfig {
  id: string;
  appearance: CharacterAppearance;
  outfit: CharacterOutfit;
  portraitDataUrl?: string;
  poly?: PolyEditorCustomization;
  createdAt: string;
}

export type AnimationStateName =
  | 'Idle'
  | 'Walking'
  | 'Running'
  | 'Turning'
  | 'Jumping'
  | 'Crouching'
  | 'Sitting'
  | 'Standing'
  | 'EnteringBuildings'
  | 'ExitingBuildings'
  | 'Talking'
  | 'Interaction'
  | 'CarryingObjects'
  | 'Sleeping'
  | 'WakingUp'
  | 'Praying'
  | 'Wudu'
  | 'DrinkingTea'
  | 'Sweeping';

export interface ClothingCatalogItem {
  id: string;
  slot: 'top' | 'bottom' | 'footwear' | 'headwear' | 'accessory';
  labelAr: string;
  categoryAr: string;
  defaultColor: string;
  palette: string[];
}
