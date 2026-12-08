import { CharacterConfig } from './character';
import { BankAccountData } from './bank';
import { CarryableWorldObjectState, ShopState } from './shop';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface PlayerSettings {
  quality: GraphicsQuality;
  showFps: boolean;
  cameraSensitivity: number; // 0.3 - 2.0
  thirdPersonDistance: number; // 2.8 - 7.5
  touchControlsScale: number; // 0.7 - 1.4
  touchControlsOpacity: number; // 0.3 - 1.0
  alwaysShowTouchControls: boolean;
  masterVolume: number; // 0.0 - 1.0
  muted: boolean;
}

export interface InventoryItem {
  id: string;
  nameAr: string;
  category: 'consumable' | 'tool' | 'document' | 'cargo';
  quantity: number;
  weightKg: number;
  restoreHealth?: number;
  restoreStamina?: number;
}

export interface NpcRelationshipRecord {
  npcId: string;
  nameAr: string;
  affinity: number; // 0..100
  trust: number; // 0..100
  lastMoodAr: string;
  memories: string[];
  conversationsCount: number;
}

export interface OwnedVehicle {
  id: string;
  modelId: string;
  ownerId: string;
  modelNameAr: string;
  category: 'rickshaw' | 'car' | 'bus' | 'other';
  plateNumber: string;
  color: string;
  secondaryColor?: string;
  condition: number; // 0..100
  fuel: number; // 0..100
  value: number; // SDG
  storedInGarage: boolean;
  position?: { x: number; y: number; z: number; yaw: number };
  cargoInventory: {
    id: string;
    nameAr: string;
    weightKg: number;
    quantity: number;
  }[];
}

export interface AchievementRecord {
  id: string;
  titleAr: string;
  descriptionAr: string;
  unlockedAt: string;
}

export const SAVE_SCHEMA_VERSION = 5;
export const INVENTORY_MAX_WEIGHT_KG = 35;

export interface JobApplicationRecord {
  jobId: string;
  jobTitleAr: string;
  locationAr: string;
  dailyPaySdg: number;
  appliedAtTotalMinutes: number;
  resolveAtTotalMinutes: number;
  status: 'pending' | 'accepted';
  resultMessageAr?: string;
}

export interface PhoneGroupMessage {
  id: string;
  senderAr: string;
  textAr: string;
  timeLabelAr: string;
  read: boolean;
}

export interface PlayerPhoneState {
  activeJobApp: JobApplicationRecord | null;
  groupMessages: PhoneGroupMessage[];
}

export interface PlayerVitalsSave {
  hunger: number;
  thirst: number;
  energy: number;
  wokeUpToday: boolean;
  lastPrayedWindow?: string;
}

export type ShopShiftPhase =
  | 'not_started'
  | 'shift_1'
  | 'break'
  | 'shift_2'
  | 'closing'
  | 'finished';

export type ShopTaskId =
  | 'open_shop'
  | 'clean'
  | 'stock'
  | 'receive'
  | 'lunch_break'
  | 'closing_accounts'
  | 'close_shop'
  | 'salary';

export interface ShopEvaluationEntry {
  id: string;
  labelAr: string;
  amountSdg: number;
  trustDelta: number;
}

export interface ShopWorkProgress {
  shopDoorOpen: boolean;
  shopLightsOn: boolean;
  registerPrepared: boolean;
  shiftPhase: ShopShiftPhase;
  shift1MinutesWorked: number;
  shift2MinutesWorked: number;
  breakTaken: boolean;
  activeTask: ShopTaskId;
  cleanedFloor: boolean;
  dustPilesSwept: number;
  cleanedCounter: boolean;
  trashCollected: number;
  broomReturned: boolean;
  stockedShelves: boolean;
  looseItemsStocked: number;
  checkedFridge: boolean;
  checkedScale: boolean;
  deliveredCrates: boolean;
  cratesDelivered: number;
  cratesRequiredCount: number;
  supplierInspected: boolean;
  supplierMissingCountReported: number;
  supplierDamagedCountReported: number;
  supplierReportAccurate: boolean;
  shopOpeningFloatSdg: number;
  shopRecordedSalesSdg: number;
  shopStockUnits: number;
  auditedRegister: boolean;
  accountingAccurate: boolean;
  evaluationLog: ShopEvaluationEntry[];
  totalBonusSdg: number;
  totalPenaltySdg: number;
  customersServed: number;
  shiftHoursWorked: number;
  bossTrustScore: number;
  dailySalaryClaimed: boolean;
  lastWorkedDay: number;
  shopState?: ShopState;
}

export interface PlayerData {
  saveVersion?: number;
  playerId: string;
  username: string;
  displayName: string;
  nationalId?: string; // Virtual Unique National ID: SDN-XXXXXXXXX
  bankAccount?: BankAccountData | null; // Linked Bank Hesabi Account
  character: CharacterConfig;
  level: number;
  xp: number;
  money: number; // Cash on hand (SDG)
  debt?: number; // Remaining debt (SDG)
  jobTitle?: string; // e.g., 'عاطل'
  housingTitle?: string; // e.g., 'منزل قديم'
  dayNumber?: number; // 1-based world day counter
  vitals?: PlayerVitalsSave;
  phoneData?: PlayerPhoneState;
  shopWork?: ShopWorkProgress;
  carryableObjects?: CarryableWorldObjectState[];
  inventory: InventoryItem[];
  clothing: string[]; // Unlocked clothing IDs
  ownedVehicles: OwnedVehicle[];
  npcRelationships?: Record<string, NpcRelationshipRecord>;
  gameTimeMinutes?: number; // 0..1439 (Khartoum time)
  achievements: AchievementRecord[];
  settings: PlayerSettings;
  lastPosition: { x: number; y: number; z: number; yaw: number };
  lastSavedAt: string;
}

export interface AccountProfile {
  accountId: string;
  username: string;
  passwordHash: string; // Simple client-side deterministic hash for local SaveSystem
  createdAt: string;
  characterIds: string[];
}

export function detectIsLowEndDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const cores = navigator.hardwareConcurrency ?? 4;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const isCoarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const isTouch = isCoarsePointer || 'ontouchstart' in window;
  const minScreen = Math.min(window.innerWidth || 1024, window.innerHeight || 768);

  if (mem !== undefined && mem <= 4) return true;
  if (cores <= 4) return true;
  if (isTouch && minScreen <= 820) return true;
  return false;
}

export function detectDefaultGraphicsQuality(): GraphicsQuality {
  return detectIsLowEndDevice() ? 'low' : 'medium';
}

export const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  quality: detectDefaultGraphicsQuality(),
  showFps: false,
  cameraSensitivity: 1.0,
  thirdPersonDistance: 4.5,
  touchControlsScale: 1.0,
  touchControlsOpacity: 0.78,
  alwaysShowTouchControls: false,
  masterVolume: 0.6,
  muted: false,
};
