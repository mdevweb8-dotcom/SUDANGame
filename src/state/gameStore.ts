import { create } from 'zustand';
import { AnimationStateName } from '../types/character';
import { CameraMode, PerformanceMetrics, WorldLoadProgress } from '../types/engine';
import {
  DEFAULT_PLAYER_SETTINGS,
  INVENTORY_MAX_WEIGHT_KG,
  InventoryItem,
  JobApplicationRecord,
  NpcRelationshipRecord,
  OwnedVehicle,
  PhoneGroupMessage,
  PlayerData,
  PlayerSettings,
} from '../types/player';
import {
  VehicleCargoItem,
  VehicleModelSpec,
  VehicleTelemetry,
} from '../types/vehicle';
import { InteractablePrompt } from '../types/world';
import {
  DEFAULT_EQUIPPED_GEAR,
  EquippedGearId,
  EquippedGearState,
  PolyEditorCustomization,
} from '../types/poly';
import { SaveSystem } from '../engine/save/SaveSystem';
import {
  DAILY_JOB_BOARD,
  GAME_START_DEFAULTS,
  ITEM_EFFECTS,
  SHOP_WORK_CONFIG,
  SHOP_CUSTOMERS,
  SHOP_SUPPLIER_DELIVERY,
  ShopCustomerStory,
  DEBT_REPAYMENT_TIERS,
} from '../data/economyCatalog';
import { HeldKitchenItem } from '../engine/world/SudaneseHouseBuilder';
import {
  ShopEvaluationEntry,
  ShopTaskId,
  ShopWorkProgress,
} from '../types/player';
import {
  createInitialShopState,
  DEFAULT_CARRYABLE_WORLD_OBJECTS,
} from '../data/shopCatalog';
import { CarryableWorldObjectState, SupplierOrderRecord } from '../types/shop';
import { ShopInventoryManager } from '../engine/world/ShopInventoryManager';
import { ShopSalesManager, SupplierOrderReceiptLineInput } from '../engine/world/ShopSalesManager';
import { NpcDialogueChoice, formatGameClockAr } from '../engine/world/NpcAiSystem';
import { MultiplayerStatus, NetworkChatPacket } from '../engine/multiplayer/MultiplayerSystem';

export type GameScreen =
  | 'splash'
  | 'login'
  | 'mainMenu'
  | 'charSelect'
  | 'charCreator'
  | 'loading'
  | 'playing';

export type ActiveModal =
  | 'none'
  | 'pause'
  | 'settings'
  | 'profile'
  | 'exitConfirm'
  | 'garage'
  | 'fuelStation'
  | 'repairShop'
  | 'inventory'
  | 'wardrobe'
  | 'npcDialogue'
  | 'multiplayer'
  | 'whatsapp'
  | 'characterTest'
  | 'shopSalary'
  | 'debtPayment'
  | 'shopCustomer'
  | 'shopBoss'
  | 'shopSupplier'
  | 'shopRegister'
  | 'bankBranch'
  | 'bankAtm'
  | 'smartphone';

export function computeInventoryWeightKg(items: InventoryItem[]): number {
  return Number(
    items.reduce((sum, item) => sum + (item.weightKg || 0) * (item.quantity || 1), 0).toFixed(2)
  );
}

interface GameStoreState {
  screen: GameScreen;
  activeModal: ActiveModal;
  accountUsername: string | null;
  characters: PlayerData[];
  activePlayer: PlayerData | null;
  mySudanCharacter: PolyEditorCustomization | null;
  globalSettings: PlayerSettings;

  // Live Runtime HUD state
  cameraMode: CameraMode;
  animationState: AnimationStateName;
  currentZoneAr: string;
  nearbyPrompt: InteractablePrompt | null;
  isSitting: boolean;
  isCarrying: boolean;
  health: number;
  stamina: number;
  hunger: number;
  thirst: number;
  dayNumber: number;
  heldKitchenItem: HeldKitchenItem;
  hasWudu: boolean;
  wokeUpToday: boolean;
  unreadPhoneCount: number;
  equippedGear: EquippedGearState;
  dialogueToast: { speakerAr: string; messageAr: string } | null;
  worldLoadProgress: WorldLoadProgress;
  performance: PerformanceMetrics;
  gameTimeMinutes: number;

  // Vehicle Runtime state
  vehicleTelemetry: VehicleTelemetry | null;
  nearbyVehicleId: string | null;
  activeVehicleId: string | null;
  dashboardVisible: boolean;

  // Active Dialogue Context
  activeNpcId: string | null;

  // Multiplayer Runtime state
  multiplayerStatus: MultiplayerStatus;
  multiplayerRoomId: string | null;
  remotePlayersCount: number;
  chatMessages: NetworkChatPacket[];

  // Character creator mode ('edit' updates current, 'create' adds new distinct character)
  creatorMode: 'edit' | 'create';
  creatorPresetDraft: PolyEditorCustomization | null;

  // Actions
  // Navigation GPS
  activeNavigationDestinationId: string | null;
  setActiveNavigationDestination: (id: string | null) => void;

  setScreen: (screen: GameScreen) => void;
  setActiveModal: (modal: ActiveModal) => void;
  loginSuccess: (username: string) => void;
  logout: () => void;
  refreshCharacters: () => void;
  selectCharacterForPlay: (playerId: string) => void;
  deleteCharacterById: (playerId: string) => void;
  saveAndEnterWorldWithPoly: (custom: PolyEditorCustomization, portraitDataUrl?: string) => void;
  createNewCharacterWithPoly: (custom: PolyEditorCustomization, portraitDataUrl?: string) => void;
  openNewCharacterCreator: (
    preset?: PolyEditorCustomization,
    position?: { x: number; y: number; z: number; yaw: number }
  ) => void;
  openMyCharacterEditor: (position?: { x: number; y: number; z: number; yaw: number }) => void;
  openCharacterSwitchScreen: (position?: { x: number; y: number; z: number; yaw: number }) => void;
  updateActivePlayer: (updater: (prev: PlayerData) => PlayerData) => void;
  updateSettings: (partial: Partial<PlayerSettings>) => void;
  saveCurrentProgress: (
    position?: { x: number; y: number; z: number; yaw: number },
    options?: { skipBackup?: boolean; skipPolyWrite?: boolean }
  ) => void;
  reloadFromStorage: () => void;

  // Vehicle Ownership & Inventory Actions
  purchaseVehicle: (
    spec: VehicleModelSpec,
    primaryColor: string,
    secondaryColor: string
  ) => { ok: true; vehicle: OwnedVehicle } | { ok: false; errorAr: string };
  sellVehicle: (vehicleId: string) => { ok: boolean; payout: number };
  updateOwnedVehicle: (vehicleId: string, patch: Partial<OwnedVehicle>) => void;
  addVehicleCargo: (vehicleId: string, item: VehicleCargoItem, maxCapacityKg: number) => boolean;
  removeVehicleCargo: (vehicleId: string, cargoId: string) => void;
  spendMoney: (amount: number) => boolean;
  earnMoney: (amount: number, reason?: string) => void;

  useInventoryItem: (
    itemId: string
  ) => { ok: boolean; messageAr: string; refuelPercent?: number };
  equipWardrobeOutfit: (patch: {
    clothingStyle?: PolyEditorCustomization['clothingStyle'];
    pantsStyle?: PolyEditorCustomization['pantsStyle'];
    shoesStyle?: PolyEditorCustomization['shoesStyle'];
    hairStyle?: PolyEditorCustomization['hairStyle'];
    clothingColor?: string;
  }) => void;

  // NPC Relationships & Memory
  setNpcDialogueContext: (npcId: string) => void;
  interactWithNpcChoice: (
    npcId: string,
    choice: NpcDialogueChoice
  ) => { ok: boolean; errorAr?: string; record?: NpcRelationshipRecord };

  // Runtime Engine bindings
  setCameraMode: (mode: CameraMode) => void;
  setAnimationState: (state: AnimationStateName) => void;
  setCurrentZoneAr: (zone: string) => void;
  setNearbyPrompt: (prompt: InteractablePrompt | null) => void;
  setInteractionFlags: (flags: {
    isSitting?: boolean;
    isCarrying?: boolean;
  }) => void;
  setVitals: (health: number, stamina: number) => void;
  setExtendedVitals: (hunger: number, thirst: number, stamina?: number) => void;
  restoreVitals: () => void;
  setGameTimeMinutes: (minutes: number) => void;
  advanceWorldDay: (nextStartMinutes?: number) => void;
  setHeldKitchenItem: (item: HeldKitchenItem) => void;
  setHasWudu: (hasWudu: boolean) => void;
  setWokeUpToday: (wokeUp: boolean) => void;
  consumeKitchenNutrition: (patch: {
    hunger?: number;
    thirst?: number;
    stamina?: number;
    health?: number;
  }) => void;
  recordPrayerWindow: (windowKey: string, energyBoost: number) => void;
  applyForDailyJob: (
    jobId: string,
    totalMinutes: number,
    clockStr: string
  ) => { ok: boolean; errorAr?: string; app?: JobApplicationRecord };
  checkGameClockEvents: (
    totalMinutes: number,
    clockStr: string
  ) => { acceptedApp?: JobApplicationRecord } | null;
  markPhoneMessagesRead: () => void;
  setEquippedGearItem: (id: EquippedGearId, equipped: boolean) => void;
  setVehicleTelemetry: (telemetry: VehicleTelemetry | null) => void;
  setVehicleIds: (activeId: string | null, nearbyId: string | null) => void;
  toggleDashboardVisible: () => void;
  showDialogueToast: (speakerAr: string, messageAr: string) => void;
  clearDialogueToast: () => void;
  setWorldLoadProgress: (progress: WorldLoadProgress) => void;
  setPerformance: (metrics: PerformanceMetrics) => void;
  setMultiplayerInfo: (info: {
    status?: MultiplayerStatus;
    roomId?: string | null;
    remotePlayersCount?: number;
  }) => void;
  // Shop & Work runtime
  shopWork: ShopWorkProgress;
  carryableObjects: CarryableWorldObjectState[];
  activeCustomerStory: ShopCustomerStory | null;
  lastCustomerHandledNonce: number;
  setCarryableObjects: (objects: CarryableWorldObjectState[]) => void;
  moveShopStorageToShelfAction: (
    shelfId: string,
    productId: string,
    quantity: number
  ) => { ok: boolean; errorAr?: string };
  deductShopProductForSaleAction: (
    productId: string,
    quantity: number
  ) => { ok: boolean; errorAr?: string };
  toggleShopDoorAction: (isOpen: boolean) => void;
  toggleShopLightsAction: (isOn: boolean) => void;
  prepareShopRegisterAction: () => boolean;
  sweepDustPileAction: () => { sweptCount: number; allSwept: boolean };
  cleanShopCounterAction: () => boolean;
  collectShopTrashAction: () => { collectedCount: number; allCollected: boolean };
  returnBroomAction: () => boolean;
  stockLooseItemAction: () => { stockedCount: number; allStocked: boolean };
  checkShopFridgeAction: () => boolean;
  checkShopScaleAction: () => boolean;
  submitSupplierInspectionAction: (
    missingReported: number,
    damagedReported: number
  ) => { accurate: boolean; messageAr: string };
  deliverCrateAction: () => { deliveredCount: number; allDelivered: boolean };
  takeLunchBreakAction: () => { ok: boolean; messageAr: string };
  advanceShopShiftTime: (deltaGameMinutes: number) => void;
  finishCurrentShiftPhaseAction: () => { ok: boolean; messageAr: string };
  auditRegisterAction: () => boolean;
  submitClosingAccountingAction: (reportedTotalSdg: number) => {
    ok: boolean;
    accurate: boolean;
    expectedTotalSdg: number;
    messageAr: string;
  };
  serveCustomerAction: (decision: string) => {
    ok: boolean;
    earned: number;
    trustDelta: number;
    messageAr: string;
  };
  closeCustomerModalWithoutDecision: () => void;
  placeShopSupplierOrderAction: (
    items: { productId: string; orderedQty: number }[]
  ) => { ok: true; order: SupplierOrderRecord; messageAr: string } | { ok: false; errorAr: string };
  processShopSupplierArrivalsAction: (
    dayNumber: number,
    gameTimeMinutes: number
  ) => { newlyArrivedOrders: SupplierOrderRecord[] };
  confirmShopSupplierOrderReceiptAction: (
    orderId: string,
    receipts: SupplierOrderReceiptLineInput[]
  ) => { ok: true; totalGoodReceived: number; messageAr: string } | { ok: false; errorAr: string };
  claimDailySalary: () => {
    ok: boolean;
    errorAr?: string;
    baseSalary: number;
    bonuses: number;
    penalties: number;
    totalEarned: number;
    trustScore: number;
  };
  payDebtInstallment: (amount: number) => { ok: boolean; remainingDebt: number; errorAr?: string };
  openCustomerModal: (customer: ShopCustomerStory) => void;
  openShopBossModal: () => void;
  openShopSupplierModal: () => void;
  openShopRegisterModal: () => void;
  openSalaryModal: () => void;
  openDebtModal: () => void;
  appendChatMessage: (msg: NetworkChatPacket) => void;
  exitWorldToMainMenu: (saveBeforeExit: boolean) => void;
}

export const SHOP_TASK_LABELS_AR: Record<ShopTaskId, string> = {
  open_shop: 'تجهيز وفتح الدكان (الباب + الإنارة + درج الكاشير)',
  clean: 'المهمة 1: نظافة الدكان (كنس الأرض + مسح الطاولة + القمامة + إعادة المقشاشة)',
  stock: 'المهمة 2: ترتيب البضائع وفحص الثلاجات والميزان',
  receive: 'المهمة 3: استلام شحنة المورد أبو الفضل وتخزين الكراتين بالمخزن',
  lunch_break: 'استراحة الغداء (إكمال الفترة الأولى وأخذ الراحة)',
  closing_accounts: 'جرد الصندوق وإغلاق الحسابات اليومية',
  close_shop: 'إغلاق الإنارة وباب الدكان قبل صرف اليومية',
  salary: 'استلام يومية العمل من الحاج بابكر',
};

export function resolveActiveShopTask(work: ShopWorkProgress): ShopTaskId {
  if (work.auditedRegister || work.dailySalaryClaimed) {
    if (work.shopLightsOn || work.shopDoorOpen) {
      return 'close_shop';
    }
    return 'salary';
  }
  if (!work.shopDoorOpen || !work.shopLightsOn || !work.registerPrepared) {
    return 'open_shop';
  }
  const cleanDone =
    work.cleanedFloor &&
    work.cleanedCounter &&
    work.trashCollected >= SHOP_WORK_CONFIG.trashBagsCount &&
    work.broomReturned;
  if (!cleanDone) return 'clean';

  const stockDone = work.stockedShelves && work.checkedFridge && work.checkedScale;
  if (!stockDone) return 'stock';

  const receiveDone =
    work.supplierInspected && work.cratesDelivered >= work.cratesRequiredCount;
  if (!receiveDone) return 'receive';

  if (!work.breakTaken) {
    return 'lunch_break';
  }

  return 'closing_accounts';
}

function appendShopEval(
  work: ShopWorkProgress,
  entry: ShopEvaluationEntry
): ShopWorkProgress {
  if (work.evaluationLog.some((e) => e.id === entry.id)) {
    return { ...work, activeTask: resolveActiveShopTask(work) };
  }
  const nextLog = [...work.evaluationLog, entry];
  const bonusAdd = entry.amountSdg > 0 ? entry.amountSdg : 0;
  const penaltyAdd = entry.amountSdg < 0 ? Math.abs(entry.amountSdg) : 0;
  const nextTrust = Math.max(0, Math.min(100, work.bossTrustScore + entry.trustDelta));
  const nextWork: ShopWorkProgress = {
    ...work,
    evaluationLog: nextLog,
    totalBonusSdg: work.totalBonusSdg + bonusAdd,
    totalPenaltySdg: work.totalPenaltySdg + penaltyAdd,
    bossTrustScore: nextTrust,
  };
  nextWork.activeTask = resolveActiveShopTask(nextWork);
  return nextWork;
}

const initialShopStateSnapshot = createInitialShopState();

export const DEFAULT_SHOP_WORK: ShopWorkProgress = {
  shopDoorOpen: false,
  shopLightsOn: false,
  registerPrepared: false,
  shiftPhase: 'not_started',
  shift1MinutesWorked: 0,
  shift2MinutesWorked: 0,
  breakTaken: false,
  activeTask: 'open_shop',
  cleanedFloor: false,
  dustPilesSwept: 0,
  cleanedCounter: false,
  trashCollected: 0,
  broomReturned: false,
  stockedShelves: false,
  looseItemsStocked: 0,
  checkedFridge: false,
  checkedScale: false,
  deliveredCrates: false,
  cratesDelivered: 0,
  cratesRequiredCount: SHOP_WORK_CONFIG.deliveryCratesCount,
  supplierInspected: false,
  supplierMissingCountReported: 0,
  supplierDamagedCountReported: 0,
  supplierReportAccurate: false,
  shopOpeningFloatSdg: SHOP_WORK_CONFIG.openingFloatSdg,
  shopRecordedSalesSdg: 0,
  shopStockUnits: ShopInventoryManager.getTotalShopStockUnits(initialShopStateSnapshot),
  auditedRegister: false,
  accountingAccurate: false,
  evaluationLog: [],
  totalBonusSdg: 0,
  totalPenaltySdg: 0,
  customersServed: 0,
  shiftHoursWorked: 0,
  bossTrustScore: 75,
  dailySalaryClaimed: false,
  lastWorkedDay: 0,
  shopState: initialShopStateSnapshot,
};

const initialSession = SaveSystem.getCurrentSessionUsername();
const initialMyCharacter = SaveSystem.getMySudanCharacter();
const initialPolyPlayer = initialMyCharacter
  ? SaveSystem.buildOrUpdatePlayerFromPoly(initialMyCharacter)
  : null;
const initialCharacters = initialSession
  ? SaveSystem.getPlayersForAccount(initialSession)
  : SaveSystem.getAllPlayers();

export const useGameStore = create<GameStoreState>((set, get) => ({
  screen: initialPolyPlayer ? 'loading' : 'charSelect',
  activeModal: 'none',
  accountUsername: initialSession || initialPolyPlayer?.username || null,
  characters:
    initialCharacters.length > 0
      ? initialCharacters
      : initialPolyPlayer
      ? [initialPolyPlayer]
      : [],
  activePlayer: initialPolyPlayer,
  mySudanCharacter: initialMyCharacter,
  globalSettings: initialPolyPlayer
    ? { ...DEFAULT_PLAYER_SETTINGS, ...initialPolyPlayer.settings }
    : { ...DEFAULT_PLAYER_SETTINGS },

  cameraMode: 'third_person',
  animationState: 'Idle',
  currentZoneAr: 'كورنيش النيل — الخرطوم',
  nearbyPrompt: null,
  isSitting: false,
  isCarrying: false,
  health: 100,
  stamina: initialPolyPlayer?.vitals?.energy ?? GAME_START_DEFAULTS.startingEnergy,
  hunger: initialPolyPlayer?.vitals?.hunger ?? GAME_START_DEFAULTS.startingHunger,
  thirst: initialPolyPlayer?.vitals?.thirst ?? GAME_START_DEFAULTS.startingThirst,
  dayNumber: initialPolyPlayer?.dayNumber ?? GAME_START_DEFAULTS.startingDayNumber,
  heldKitchenItem: 'none',
  hasWudu: false,
  wokeUpToday: initialPolyPlayer?.vitals?.wokeUpToday ?? false,
  unreadPhoneCount: (initialPolyPlayer?.phoneData?.groupMessages ?? []).filter((m) => !m.read).length,
  equippedGear: initialMyCharacter?.equippedGear
    ? { ...DEFAULT_EQUIPPED_GEAR, ...initialMyCharacter.equippedGear }
    : { ...DEFAULT_EQUIPPED_GEAR },
  dialogueToast: null,
  worldLoadProgress: initialPolyPlayer
    ? { stageAr: 'جاري الدخول للخرطوم بشخصيتك المحفوظة...', percent: 5, completed: false }
    : { stageAr: 'تهيئة المحرك...', percent: 0, completed: false },
  performance: {
    fps: 60,
    frameTimeMs: 16.6,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    isSoftwareGl: false,
    loadedChunks: 0,
    totalChunks: 4,
  },
  gameTimeMinutes: initialPolyPlayer?.gameTimeMinutes ?? GAME_START_DEFAULTS.startingTimeMinutes,
  dashboardVisible: true,

  // Shop & Debt state
  shopWork: initialPolyPlayer?.shopWork
    ? {
        ...DEFAULT_SHOP_WORK,
        ...initialPolyPlayer.shopWork,
        shopState: ShopInventoryManager.ensureMigratedShopState(initialPolyPlayer.shopWork.shopState),
      }
    : { ...DEFAULT_SHOP_WORK, shopState: createInitialShopState() },
  carryableObjects: initialPolyPlayer?.carryableObjects
    ? initialPolyPlayer.carryableObjects.map((c) => ({ ...c }))
    : DEFAULT_CARRYABLE_WORLD_OBJECTS.map((c) => ({ ...c })),
  activeCustomerStory: null,
  lastCustomerHandledNonce: 0,

  vehicleTelemetry: null,
  nearbyVehicleId: null,
  activeVehicleId: null,

  activeNpcId: null,

  multiplayerStatus: 'offline_solo',
  multiplayerRoomId: null,
  remotePlayersCount: 0,
  chatMessages: [],

  creatorMode: initialPolyPlayer ? 'edit' : 'create',
  creatorPresetDraft: null,
  activeNavigationDestinationId: null,

  setActiveNavigationDestination: (id) => set({ activeNavigationDestinationId: id }),

  setScreen: (screen) => set({ screen }),
  setActiveModal: (activeModal) => set({ activeModal }),

  loginSuccess: (username) => {
    const chars = SaveSystem.getPlayersForAccount(username);
    set({
      accountUsername: username,
      characters: chars,
      screen: 'mainMenu',
      activeModal: 'none',
    });
  },

  logout: () => {
    SaveSystem.setSessionUsername(null);
    set({
      accountUsername: null,
      characters: [],
      activePlayer: null,
      screen: 'login',
      activeModal: 'none',
    });
  },

  refreshCharacters: () => {
    const acc = get().accountUsername;
    if (!acc) return;
    set({ characters: SaveSystem.getPlayersForAccount(acc) });
  },

  reloadFromStorage: () => {
    const all = SaveSystem.getAllPlayers();
    const curId = get().activePlayer?.playerId;
    const matched = (curId ? all.find((p) => p.playerId === curId) : all[0]) ?? all[0] ?? null;
    const myChar = SaveSystem.getMySudanCharacter();
    set({
      characters: all,
      activePlayer: matched,
      mySudanCharacter: myChar ?? matched?.character.poly ?? get().mySudanCharacter,
      gameTimeMinutes: matched?.gameTimeMinutes ?? GAME_START_DEFAULTS.startingTimeMinutes,
      dayNumber: matched?.dayNumber ?? GAME_START_DEFAULTS.startingDayNumber,
      hunger: matched?.vitals?.hunger ?? GAME_START_DEFAULTS.startingHunger,
      thirst: matched?.vitals?.thirst ?? GAME_START_DEFAULTS.startingThirst,
      stamina: matched?.vitals?.energy ?? GAME_START_DEFAULTS.startingEnergy,
      wokeUpToday: matched?.vitals?.wokeUpToday ?? false,
      shopWork: matched?.shopWork
        ? {
            ...DEFAULT_SHOP_WORK,
            ...matched.shopWork,
            shopState: ShopInventoryManager.ensureMigratedShopState(matched.shopWork.shopState),
          }
        : { ...DEFAULT_SHOP_WORK, shopState: createInitialShopState() },
      carryableObjects: matched?.carryableObjects
        ? matched.carryableObjects.map((c) => ({ ...c }))
        : DEFAULT_CARRYABLE_WORLD_OBJECTS.map((c) => ({ ...c })),
      unreadPhoneCount: (matched?.phoneData?.groupMessages ?? []).filter((m) => !m.read).length,
    });
  },

  selectCharacterForPlay: (playerId) => {
    const found =
      get().characters.find((c) => c.playerId === playerId) ??
      SaveSystem.getAllPlayers().find((c) => c.playerId === playerId);
    if (!found) return;
    if (found.character.poly) {
      SaveSystem.saveMySudanCharacter(found.character.poly);
    }
    const polyGear = found.character.poly?.equippedGear;
    set({
      activePlayer: found,
      mySudanCharacter: found.character.poly ?? get().mySudanCharacter,
      globalSettings: { ...DEFAULT_PLAYER_SETTINGS, ...found.settings },
      equippedGear: polyGear
        ? { ...DEFAULT_EQUIPPED_GEAR, ...polyGear }
        : { ...DEFAULT_EQUIPPED_GEAR },
      health: 100,
      stamina: found.vitals?.energy ?? GAME_START_DEFAULTS.startingEnergy,
      hunger: found.vitals?.hunger ?? GAME_START_DEFAULTS.startingHunger,
      thirst: found.vitals?.thirst ?? GAME_START_DEFAULTS.startingThirst,
      dayNumber: found.dayNumber ?? GAME_START_DEFAULTS.startingDayNumber,
      wokeUpToday: found.vitals?.wokeUpToday ?? false,
      shopWork: found.shopWork
        ? {
            ...DEFAULT_SHOP_WORK,
            ...found.shopWork,
            shopState: ShopInventoryManager.ensureMigratedShopState(found.shopWork.shopState),
          }
        : { ...DEFAULT_SHOP_WORK, shopState: createInitialShopState() },
      carryableObjects: found.carryableObjects
        ? found.carryableObjects.map((c) => ({ ...c }))
        : DEFAULT_CARRYABLE_WORLD_OBJECTS.map((c) => ({ ...c })),
      heldKitchenItem: 'none',
      hasWudu: false,
      unreadPhoneCount: (found.phoneData?.groupMessages ?? []).filter((m) => !m.read).length,
      gameTimeMinutes: found.gameTimeMinutes ?? GAME_START_DEFAULTS.startingTimeMinutes,
      activeModal: 'none',
      vehicleTelemetry: null,
      activeVehicleId: null,
      nearbyVehicleId: null,
      worldLoadProgress: { stageAr: 'تجهيز العالم ثلاثي الأبعاد...', percent: 5, completed: false },
      screen: 'loading',
    });
  },

  deleteCharacterById: (playerId) => {
    const acc = get().accountUsername || '';
    SaveSystem.deletePlayer(acc, playerId);
    const remaining = SaveSystem.getAllPlayers();
    const curActive = get().activePlayer;
    const nextActive = curActive?.playerId === playerId ? remaining[0] ?? null : curActive;
    if (nextActive?.character.poly) {
      SaveSystem.saveMySudanCharacter(nextActive.character.poly);
    } else if (!nextActive) {
      SaveSystem.clearMySudanCharacter();
    }
    set({
      characters: remaining,
      activePlayer: nextActive,
      mySudanCharacter: nextActive?.character.poly ?? null,
    });
  },

  saveAndEnterWorldWithPoly: (custom, portraitDataUrl) => {
    const savedCustom = SaveSystem.saveMySudanCharacter(custom);
    const player = SaveSystem.buildOrUpdatePlayerFromPoly(
      savedCustom,
      get().activePlayer,
      portraitDataUrl
    );
    const existingChars = get().characters;
    const hasPlayer = existingChars.some((c) => c.playerId === player.playerId);
    const nextChars = hasPlayer
      ? existingChars.map((c) => (c.playerId === player.playerId ? player : c))
      : [...existingChars, player];

    set({
      mySudanCharacter: savedCustom,
      activePlayer: player,
      accountUsername: get().accountUsername || player.username,
      characters: nextChars,
      creatorMode: 'edit',
      creatorPresetDraft: null,
      globalSettings: { ...DEFAULT_PLAYER_SETTINGS, ...player.settings },
      equippedGear: savedCustom.equippedGear
        ? { ...DEFAULT_EQUIPPED_GEAR, ...savedCustom.equippedGear }
        : { ...DEFAULT_EQUIPPED_GEAR },
      health: 100,
      stamina: player.vitals?.energy ?? GAME_START_DEFAULTS.startingEnergy,
      hunger: player.vitals?.hunger ?? GAME_START_DEFAULTS.startingHunger,
      thirst: player.vitals?.thirst ?? GAME_START_DEFAULTS.startingThirst,
      dayNumber: player.dayNumber ?? GAME_START_DEFAULTS.startingDayNumber,
      wokeUpToday: player.vitals?.wokeUpToday ?? false,
      shopWork: player.shopWork
        ? {
            ...DEFAULT_SHOP_WORK,
            ...player.shopWork,
            shopState: ShopInventoryManager.ensureMigratedShopState(player.shopWork.shopState),
          }
        : { ...DEFAULT_SHOP_WORK, shopState: createInitialShopState() },
      carryableObjects: player.carryableObjects
        ? player.carryableObjects.map((c) => ({ ...c }))
        : DEFAULT_CARRYABLE_WORLD_OBJECTS.map((c) => ({ ...c })),
      heldKitchenItem: 'none',
      hasWudu: false,
      unreadPhoneCount: (player.phoneData?.groupMessages ?? []).filter((m) => !m.read).length,
      gameTimeMinutes: player.gameTimeMinutes ?? GAME_START_DEFAULTS.startingTimeMinutes,
      activeModal: 'none',
      vehicleTelemetry: null,
      activeVehicleId: null,
      nearbyVehicleId: null,
      worldLoadProgress: { stageAr: 'تجهيز العالم ثلاثي الأبعاد...', percent: 5, completed: false },
      screen: 'loading',
    });
  },

  createNewCharacterWithPoly: (custom, portraitDataUrl) => {
    const player = SaveSystem.createUniqueCharacterFromPoly(
      custom,
      get().accountUsername,
      portraitDataUrl,
      get().globalSettings
    );
    const savedCustom = player.character.poly ?? SaveSystem.saveMySudanCharacter(custom);
    const existingChars = get().characters.filter((c) => c.playerId !== player.playerId);

    set({
      mySudanCharacter: savedCustom,
      activePlayer: player,
      accountUsername: get().accountUsername || player.username,
      characters: [...existingChars, player],
      creatorMode: 'edit',
      creatorPresetDraft: null,
      globalSettings: { ...DEFAULT_PLAYER_SETTINGS, ...player.settings },
      equippedGear: savedCustom.equippedGear
        ? { ...DEFAULT_EQUIPPED_GEAR, ...savedCustom.equippedGear }
        : { ...DEFAULT_EQUIPPED_GEAR },
      health: 100,
      stamina: player.vitals?.energy ?? GAME_START_DEFAULTS.startingEnergy,
      hunger: player.vitals?.hunger ?? GAME_START_DEFAULTS.startingHunger,
      thirst: player.vitals?.thirst ?? GAME_START_DEFAULTS.startingThirst,
      dayNumber: player.dayNumber ?? GAME_START_DEFAULTS.startingDayNumber,
      wokeUpToday: player.vitals?.wokeUpToday ?? false,
      shopWork: player.shopWork
        ? {
            ...DEFAULT_SHOP_WORK,
            ...player.shopWork,
            shopState: ShopInventoryManager.ensureMigratedShopState(player.shopWork.shopState),
          }
        : { ...DEFAULT_SHOP_WORK, shopState: createInitialShopState() },
      carryableObjects: player.carryableObjects
        ? player.carryableObjects.map((c) => ({ ...c }))
        : DEFAULT_CARRYABLE_WORLD_OBJECTS.map((c) => ({ ...c })),
      heldKitchenItem: 'none',
      hasWudu: false,
      unreadPhoneCount: 0,
      gameTimeMinutes: player.gameTimeMinutes ?? GAME_START_DEFAULTS.startingTimeMinutes,
      activeModal: 'none',
      vehicleTelemetry: null,
      activeVehicleId: null,
      nearbyVehicleId: null,
      worldLoadProgress: { stageAr: 'جاري الدخول بالشخصية الجديدة...', percent: 5, completed: false },
      screen: 'loading',
    });
  },

  openNewCharacterCreator: (preset, position) => {
    if (get().activePlayer && position) {
      get().saveCurrentProgress(position);
    } else if (get().activePlayer) {
      get().saveCurrentProgress();
    }
    set({
      activeModal: 'none',
      vehicleTelemetry: null,
      activeVehicleId: null,
      nearbyVehicleId: null,
      creatorMode: 'create',
      creatorPresetDraft: preset ? { ...preset } : null,
      screen: 'charCreator',
    });
  },

  openMyCharacterEditor: (position) => {
    if (get().activePlayer) {
      get().saveCurrentProgress(position);
    }
    set({
      activeModal: 'none',
      vehicleTelemetry: null,
      activeVehicleId: null,
      nearbyVehicleId: null,
      creatorMode: get().activePlayer ? 'edit' : 'create',
      creatorPresetDraft: null,
      screen: 'charCreator',
    });
  },

  openCharacterSwitchScreen: (position) => {
    if (get().activePlayer) {
      get().saveCurrentProgress(position);
    }
    set({
      activeModal: 'none',
      vehicleTelemetry: null,
      activeVehicleId: null,
      nearbyVehicleId: null,
      screen: 'charSelect',
    });
  },

  updateActivePlayer: (updater) => {
    const current = get().activePlayer;
    if (!current) return;
    const next = updater(current);
    SaveSystem.savePlayer(next);
    set({
      activePlayer: next,
      characters: get().characters.map((c) => (c.playerId === next.playerId ? next : c)),
    });
  },

  updateSettings: (partial) => {
    const nextSettings = { ...get().globalSettings, ...partial };
    set({ globalSettings: nextSettings });
    const current = get().activePlayer;
    if (current) {
      const updatedPlayer: PlayerData = {
        ...current,
        settings: nextSettings,
      };
      SaveSystem.savePlayer(updatedPlayer);
      set({
        activePlayer: updatedPlayer,
        characters: get().characters.map((c) =>
          c.playerId === updatedPlayer.playerId ? updatedPlayer : c
        ),
      });
    }
  },

  saveCurrentProgress: (position, options) => {
    const current = get().activePlayer;
    if (!current) {
      const myChar = get().mySudanCharacter;
      if (myChar && !options?.skipPolyWrite) SaveSystem.saveMySudanCharacter(myChar);
      return;
    }
    const updated: PlayerData = {
      ...current,
      lastPosition: position ?? current.lastPosition,
      gameTimeMinutes: Math.round(get().gameTimeMinutes),
      dayNumber: get().dayNumber,
      vitals: {
        ...(current.vitals ?? {
          hunger: GAME_START_DEFAULTS.startingHunger,
          thirst: GAME_START_DEFAULTS.startingThirst,
          energy: GAME_START_DEFAULTS.startingEnergy,
          wokeUpToday: false,
        }),
        hunger: Math.round(get().hunger),
        thirst: Math.round(get().thirst),
        energy: Math.round(get().stamina),
        wokeUpToday: get().wokeUpToday,
      },
      shopWork: get().shopWork,
      carryableObjects: get().carryableObjects,
      settings: get().globalSettings,
    };
    if (updated.character?.poly && !options?.skipPolyWrite) {
      SaveSystem.saveMySudanCharacter(updated.character.poly);
    }
    SaveSystem.savePlayer(updated, { skipBackup: options?.skipBackup });
    set({
      activePlayer: updated,
      characters: get().characters.map((c) => (c.playerId === updated.playerId ? updated : c)),
    });
  },

  purchaseVehicle: (spec, primaryColor, secondaryColor) => {
    const current = get().activePlayer;
    if (!current) return { ok: false, errorAr: 'لا توجد شخصية نشطة.' };
    if (current.money < spec.priceSdg) {
      return {
        ok: false,
        errorAr: `الرصيد غير كافٍ. تحتاج إلى ${spec.priceSdg.toLocaleString()} SDG.`,
      };
    }

    const owned: OwnedVehicle = {
      id: `veh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      modelId: spec.modelId,
      ownerId: current.playerId,
      modelNameAr: spec.nameAr,
      category: spec.category,
      plateNumber: `KH-${Math.floor(1000 + Math.random() * 8999)}`,
      color: primaryColor,
      secondaryColor,
      condition: 100,
      fuel: spec.modelId === 'bike_city' ? 100 : 85,
      value: spec.priceSdg,
      storedInGarage: true,
      cargoInventory: [],
    };

    get().updateActivePlayer((prev) => ({
      ...prev,
      money: prev.money - spec.priceSdg,
      ownedVehicles: [...prev.ownedVehicles, owned],
    }));
    return { ok: true, vehicle: owned };
  },

  sellVehicle: (vehicleId) => {
    const current = get().activePlayer;
    if (!current) return { ok: false, payout: 0 };
    const found = current.ownedVehicles.find((v) => v.id === vehicleId);
    if (!found) return { ok: false, payout: 0 };
    const payout = Math.round(found.value * (0.45 + 0.35 * (found.condition / 100)));
    get().updateActivePlayer((prev) => ({
      ...prev,
      money: prev.money + payout,
      ownedVehicles: prev.ownedVehicles.filter((v) => v.id !== vehicleId),
    }));
    return { ok: true, payout };
  },

  updateOwnedVehicle: (vehicleId, patch) => {
    get().updateActivePlayer((prev) => ({
      ...prev,
      ownedVehicles: prev.ownedVehicles.map((v) =>
        v.id === vehicleId ? { ...v, ...patch } : v
      ),
    }));
  },

  addVehicleCargo: (vehicleId, item, maxCapacityKg) => {
    const current = get().activePlayer;
    if (!current) return false;
    const veh = current.ownedVehicles.find((v) => v.id === vehicleId);
    if (!veh) return false;
    const currentWeight = veh.cargoInventory.reduce((sum, c) => sum + c.weightKg * c.quantity, 0);
    if (currentWeight + item.weightKg * item.quantity > maxCapacityKg) {
      return false;
    }

    const existing = veh.cargoInventory.find((c) => c.id === item.id);
    const nextCargo = existing
      ? veh.cargoInventory.map((c) =>
          c.id === item.id ? { ...c, quantity: c.quantity + item.quantity } : c
        )
      : [...veh.cargoInventory, item];

    get().updateOwnedVehicle(vehicleId, { cargoInventory: nextCargo });
    return true;
  },

  removeVehicleCargo: (vehicleId, cargoId) => {
    const current = get().activePlayer;
    if (!current) return;
    const veh = current.ownedVehicles.find((v) => v.id === vehicleId);
    if (!veh) return;
    get().updateOwnedVehicle(vehicleId, {
      cargoInventory: veh.cargoInventory.filter((c) => c.id !== cargoId),
    });
  },

  spendMoney: (amount) => {
    const current = get().activePlayer;
    if (!current || current.money < amount) return false;
    get().updateActivePlayer((prev) => ({
      ...prev,
      money: prev.money - amount,
    }));
    return true;
  },

  earnMoney: (amount: number, _reason?: string) => {
    get().updateActivePlayer((prev) => ({
      ...prev,
      money: prev.money + Math.max(0, amount),
    }));
  },

  useInventoryItem: (itemId) => {
    const current = get().activePlayer;
    if (!current) return { ok: false, messageAr: 'لا توجد شخصية نشطة.' };
    const inv = current.inventory.find((i) => i.id === itemId);
    if (!inv || inv.quantity <= 0) return { ok: false, messageAr: 'العنصر غير متوفر.' };

    const effect = ITEM_EFFECTS[itemId];
    if (effect?.refuelPercent) {
      get().updateActivePlayer((prev) => ({
        ...prev,
        inventory: prev.inventory
          .map((i) => (i.id === itemId ? { ...i, quantity: i.quantity - 1 } : i))
          .filter((i) => i.quantity > 0),
      }));
      return {
        ok: true,
        messageAr: `تم استخدام ${inv.nameAr} (+${effect.refuelPercent}% وقود).`,
        refuelPercent: effect.refuelPercent,
      };
    }

    const addHp = effect?.restoreHealth ?? inv.restoreHealth ?? 0;
    const addStam = effect?.restoreStamina ?? inv.restoreStamina ?? 0;
    const addHunger = effect?.restoreHunger ?? 0;
    const addThirst = effect?.restoreThirst ?? 0;
    if (addHp === 0 && addStam === 0 && addHunger === 0 && addThirst === 0) {
      return { ok: false, messageAr: `${inv.nameAr} وثيقة/أداة مساعدة وليست للاستهلاك المباشر.` };
    }

    const nextHp = Math.min(100, get().health + addHp);
    const nextStam = Math.min(100, get().stamina + addStam);
    const nextHunger = Math.min(100, get().hunger + addHunger);
    const nextThirst = Math.min(100, get().thirst + addThirst);
    set({ health: nextHp, stamina: nextStam, hunger: nextHunger, thirst: nextThirst });

    get().updateActivePlayer((prev) => ({
      ...prev,
      inventory: prev.inventory
        .map((i) => (i.id === itemId ? { ...i, quantity: i.quantity - 1 } : i))
        .filter((i) => i.quantity > 0),
    }));

    return { ok: true, messageAr: `تناولت ${inv.nameAr}: ${effect?.effectLabelAr ?? '+طاقة'}` };
  },

  equipWardrobeOutfit: (patch) => {
    const active = get().activePlayer;
    if (!active) return;

    const basePoly: PolyEditorCustomization = get().mySudanCharacter ??
      active.character.poly ?? {
        assetId: active.character.id || 'wardrobe_char',
        title: active.displayName,
        glbUrl: 'procedural://sudan_humanoid',
        thumbnailUrl: active.character.portraitDataUrl || '',
        name: active.displayName,
        skinColor: active.character.appearance.skinTone,
        hairStyle: 'طاقية',
        hairColor: active.character.appearance.hairColor,
        mustacheStyle: 'بدون',
        clothingStyle: 'جلابية',
        clothingColor: active.character.outfit.topColor,
        pantsStyle: 'جلابية',
        shoesStyle: 'سفنجة',
        heightScale: 1,
        bulkScale: 1,
      };

    const updatedPoly: PolyEditorCustomization = {
      ...basePoly,
      ...patch,
    };
    const savedPoly = SaveSystem.saveMySudanCharacter(updatedPoly);
    const updatedCharConfig = SaveSystem.polyToCharacterConfig(
      savedPoly,
      active.character.portraitDataUrl
    );
    if (!active.character.poly) {
      delete updatedCharConfig.poly;
    }
    if (get().mySudanCharacter) {
      set({ mySudanCharacter: savedPoly });
    }
    get().updateActivePlayer((prev) => ({
      ...prev,
      character: updatedCharConfig,
    }));
  },

  setNpcDialogueContext: (npcId) => set({ activeNpcId: npcId, activeModal: 'npcDialogue' }),

  interactWithNpcChoice: (npcId, choice) => {
    const current = get().activePlayer;
    if (!current) return { ok: false, errorAr: 'لا توجد شخصية نشطة.' };
    if (choice.costSdg && current.money < choice.costSdg) {
      return { ok: false, errorAr: `تحتاج إلى ${choice.costSdg} SDG لتقديم هذه الهدية.` };
    }

    const existing = current.npcRelationships?.[npcId] ?? {
      npcId,
      nameAr: npcId,
      affinity: 45,
      trust: 40,
      lastMoodAr: 'ودي',
      memories: [],
      conversationsCount: 0,
    };

    const nextAffinity = Math.max(0, Math.min(100, existing.affinity + choice.affinityDelta));
    const nextTrust = Math.max(0, Math.min(100, existing.trust + choice.trustDelta));
    const nextMoodAr = nextAffinity >= 75 ? 'صديق مقرب' : nextAffinity >= 55 ? 'سعيد ومرحب' : 'ودي';

    const record: NpcRelationshipRecord = {
      ...existing,
      affinity: nextAffinity,
      trust: nextTrust,
      lastMoodAr: nextMoodAr,
      memories: [choice.memoryTagAr, ...existing.memories.filter((m) => m !== choice.memoryTagAr)].slice(0, 5),
      conversationsCount: existing.conversationsCount + 1,
    };

    get().updateActivePlayer((prev) => ({
      ...prev,
      money: prev.money - (choice.costSdg ?? 0),
      xp: prev.xp + 8,
      npcRelationships: {
        ...(prev.npcRelationships ?? {}),
        [npcId]: record,
      },
    }));

    return { ok: true, record };
  },

  setCameraMode: (cameraMode) => set({ cameraMode }),
  setAnimationState: (animationState) => set({ animationState }),
  setCurrentZoneAr: (currentZoneAr) => set({ currentZoneAr }),
  setNearbyPrompt: (nearbyPrompt) => set({ nearbyPrompt }),
  setInteractionFlags: (flags) =>
    set((s) => ({
      isSitting: flags.isSitting ?? s.isSitting,
      isCarrying: flags.isCarrying ?? s.isCarrying,
    })),
  setVitals: (health, stamina) =>
    set({
      health: Math.max(0, Math.min(100, Math.round(health))),
      stamina: Math.max(0, Math.min(100, Math.round(stamina))),
    }),
  setExtendedVitals: (hunger, thirst, stamina) =>
    set((s) => ({
      hunger: Math.max(0, Math.min(100, Math.round(hunger))),
      thirst: Math.max(0, Math.min(100, Math.round(thirst))),
      stamina:
        stamina !== undefined
          ? Math.max(0, Math.min(100, Math.round(stamina)))
          : s.stamina,
    })),
  restoreVitals: () => set({ health: 100, stamina: 100, hunger: 100, thirst: 100 }),
  setGameTimeMinutes: (gameTimeMinutes) => set({ gameTimeMinutes }),
  advanceWorldDay: (nextStartMinutes = GAME_START_DEFAULTS.startingTimeMinutes) => {
    const nextDay = get().dayNumber + 1;
    const preservedShopState = ShopInventoryManager.ensureMigratedShopState(
      get().shopWork.shopState
    );
    const nextShopWork: ShopWorkProgress = {
      ...DEFAULT_SHOP_WORK,
      bossTrustScore: get().shopWork.bossTrustScore,
      lastWorkedDay: get().shopWork.lastWorkedDay,
      shopState: preservedShopState,
      shopStockUnits: ShopInventoryManager.getTotalShopStockUnits(preservedShopState),
    };
    set({
      dayNumber: nextDay,
      gameTimeMinutes: nextStartMinutes,
      stamina: 100,
      wokeUpToday: false,
      shopWork: nextShopWork,
    });
    get().updateActivePlayer((prev) => ({
      ...prev,
      dayNumber: nextDay,
      gameTimeMinutes: nextStartMinutes,
      shopWork: nextShopWork,
      vitals: {
        hunger: Math.max(15, get().hunger - 12),
        thirst: Math.max(15, get().thirst - 14),
        energy: 100,
        wokeUpToday: false,
        lastPrayedWindow: prev.vitals?.lastPrayedWindow,
      },
    }));
  },
  setHeldKitchenItem: (heldKitchenItem) => set({ heldKitchenItem }),
  setHasWudu: (hasWudu) => set({ hasWudu }),
  setWokeUpToday: (wokeUpToday) => {
    set({ wokeUpToday });
    const current = get().activePlayer;
    if (current) {
      get().updateActivePlayer((prev) => ({
        ...prev,
        vitals: {
          hunger: prev.vitals?.hunger ?? get().hunger,
          thirst: prev.vitals?.thirst ?? get().thirst,
          energy: prev.vitals?.energy ?? get().stamina,
          wokeUpToday,
          lastPrayedWindow: prev.vitals?.lastPrayedWindow,
        },
      }));
    }
  },
  consumeKitchenNutrition: (patch) => {
    const nextHp = Math.min(100, get().health + (patch.health ?? 0));
    const nextStam = Math.min(100, get().stamina + (patch.stamina ?? 0));
    const nextHunger = Math.min(100, get().hunger + (patch.hunger ?? 0));
    const nextThirst = Math.min(100, get().thirst + (patch.thirst ?? 0));
    set({ health: nextHp, stamina: nextStam, hunger: nextHunger, thirst: nextThirst });
    const current = get().activePlayer;
    if (current) {
      get().updateActivePlayer((prev) => ({
        ...prev,
        xp: prev.xp + 6,
        vitals: {
          hunger: Math.round(nextHunger),
          thirst: Math.round(nextThirst),
          energy: Math.round(nextStam),
          wokeUpToday: get().wokeUpToday,
          lastPrayedWindow: prev.vitals?.lastPrayedWindow,
        },
      }));
    }
  },
  recordPrayerWindow: (windowKey, energyBoost) => {
    const nextStam = Math.min(100, get().stamina + energyBoost);
    set({ stamina: nextStam });
    get().updateActivePlayer((prev) => ({
      ...prev,
      xp: prev.xp + 10,
      vitals: {
        hunger: Math.round(get().hunger),
        thirst: Math.round(get().thirst),
        energy: Math.round(nextStam),
        wokeUpToday: get().wokeUpToday,
        lastPrayedWindow: windowKey,
      },
    }));
  },
  applyForDailyJob: (jobId, totalMinutes, clockStr) => {
    const current = get().activePlayer;
    if (!current) return { ok: false, errorAr: 'لا توجد شخصية نشطة.' };
    const job = DAILY_JOB_BOARD.find((j) => j.id === jobId);
    if (!job || !job.availableForApply) {
      return { ok: false, errorAr: 'هذه الوظيفة غير متاحة للتقديم الآن.' };
    }
    const existingApp = current.phoneData?.activeJobApp;
    if (existingApp && existingApp.jobId === jobId) {
      return {
        ok: false,
        errorAr:
          existingApp.status === 'accepted'
            ? 'تم قبولك بالفعل في هذه الوظيفة.'
            : 'تم إرسال طلبك وهو قيد المراجعة حالياً.',
      };
    }

    const resolveAt = totalMinutes + job.reviewGameMinutes;
    const resolveClock = formatGameClockAr(resolveAt % 1440);
    const app: JobApplicationRecord = {
      jobId: job.id,
      jobTitleAr: job.titleAr,
      locationAr: job.locationAr,
      dailyPaySdg: job.dailyPaySdg,
      appliedAtTotalMinutes: totalMinutes,
      resolveAtTotalMinutes: resolveAt,
      status: 'pending',
    };

    const userMsg: PhoneGroupMessage = {
      id: `app_sent_${Date.now()}`,
      senderAr: current.displayName,
      textAr: `قدمت لطلب وظيفة "${job.titleAr}" في ${job.locationAr}. جاري انتظار رد صاحب الدكان (${clockStr} — المراجعة خلال ساعتين على الساعة ${resolveClock}).`,
      timeLabelAr: clockStr,
      read: true,
    };

    get().updateActivePlayer((prev) => ({
      ...prev,
      phoneData: {
        activeJobApp: app,
        groupMessages: [...(prev.phoneData?.groupMessages ?? []), userMsg],
      },
    }));
    return { ok: true, app };
  },
  checkGameClockEvents: (totalMinutes, clockStr) => {
    const current = get().activePlayer;
    const activeApp = current?.phoneData?.activeJobApp;
    if (!current || !activeApp || activeApp.status !== 'pending') return null;
    if (totalMinutes < activeApp.resolveAtTotalMinutes) return null;

    const acceptedApp: JobApplicationRecord = {
      ...activeApp,
      status: 'accepted',
      resultMessageAr: `مبروك! تم قبولك في وظيفة ${activeApp.jobTitleAr} (${activeApp.locationAr}) براتب ${activeApp.dailyPaySdg.toLocaleString()} جنيه يومياً.`,
    };

    const job = DAILY_JOB_BOARD.find((j) => j.id === activeApp.jobId);
    const acceptanceMsg: PhoneGroupMessage = {
      id: `app_accept_${Date.now()}`,
      senderAr: job?.employerNameAr ?? 'صاحب الدكان',
      textAr: `أهلاً بك يا ${current.displayName}، تم قبول طلبك للعمل معنا كـ "${activeApp.jobTitleAr}" في ${activeApp.locationAr} بيومية ${activeApp.dailyPaySdg.toLocaleString()} جنيه. جهّز نفسك للعمل!`,
      timeLabelAr: clockStr,
      read: false,
    };

    const nextMsgs = [...(current.phoneData?.groupMessages ?? []), acceptanceMsg];
    get().updateActivePlayer((prev) => ({
      ...prev,
      jobTitle: activeApp.jobTitleAr,
      phoneData: {
        activeJobApp: acceptedApp,
        groupMessages: nextMsgs,
      },
    }));
    set({ unreadPhoneCount: nextMsgs.filter((m) => !m.read).length });
    return { acceptedApp };
  },
  markPhoneMessagesRead: () => {
    const current = get().activePlayer;
    if (!current?.phoneData?.groupMessages?.some((m) => !m.read)) {
      if (get().unreadPhoneCount !== 0) set({ unreadPhoneCount: 0 });
      return;
    }
    const readMsgs = current.phoneData.groupMessages.map((m) => ({ ...m, read: true }));
    get().updateActivePlayer((prev) => ({
      ...prev,
      phoneData: {
        activeJobApp: prev.phoneData?.activeJobApp ?? null,
        groupMessages: readMsgs,
      },
    }));
    set({ unreadPhoneCount: 0 });
  },
  setEquippedGearItem: (id, equipped) => {
    const nextGear = { ...get().equippedGear, [id]: equipped };
    set({ equippedGear: nextGear });
    const myChar = get().mySudanCharacter ?? get().activePlayer?.character.poly;
    if (myChar) {
      const updatedPoly = SaveSystem.saveMySudanCharacter({
        ...myChar,
        equippedGear: nextGear,
      });
      set({ mySudanCharacter: updatedPoly });
      get().updateActivePlayer((prev) => ({
        ...prev,
        character: {
          ...prev.character,
          poly: updatedPoly,
        },
      }));
    }
  },
  setVehicleTelemetry: (vehicleTelemetry) => set({ vehicleTelemetry }),
  setVehicleIds: (activeVehicleId, nearbyVehicleId) => set({ activeVehicleId, nearbyVehicleId }),
  toggleDashboardVisible: () => set((s) => ({ dashboardVisible: !s.dashboardVisible })),
  showDialogueToast: (speakerAr, messageAr) =>
    set({ dialogueToast: { speakerAr, messageAr } }),
  clearDialogueToast: () => set({ dialogueToast: null }),
  setWorldLoadProgress: (worldLoadProgress) => set({ worldLoadProgress }),
  setPerformance: (performance) => set({ performance }),
  setMultiplayerInfo: (info) =>
    set((s) => ({
      multiplayerStatus: info.status ?? s.multiplayerStatus,
      multiplayerRoomId: info.roomId !== undefined ? info.roomId : s.multiplayerRoomId,
      remotePlayersCount: info.remotePlayersCount ?? s.remotePlayersCount,
    })),

  setCarryableObjects: (objects) => {
    const cloned = objects.map((o) => ({ ...o }));
    set({ carryableObjects: cloned });
    get().updateActivePlayer((prev) => ({
      ...prev,
      carryableObjects: cloned,
    }));
  },

  moveShopStorageToShelfAction: (shelfId, productId, quantity) => {
    const cur = get().shopWork;
    const currentShopState = ShopInventoryManager.ensureMigratedShopState(cur.shopState);
    const res = ShopInventoryManager.moveStorageToShelf(
      currentShopState,
      shelfId,
      productId,
      quantity
    );
    if (!res.ok) {
      return { ok: false, errorAr: (res as { ok: false; errorAr: string }).errorAr };
    }
    const nextWork: ShopWorkProgress = {
      ...cur,
      shopState: res.state,
      shopStockUnits: ShopInventoryManager.getTotalShopStockUnits(res.state),
    };
    set({ shopWork: nextWork });
    get().updateActivePlayer((prev) => ({ ...prev, shopWork: nextWork }));
    return { ok: true };
  },

  deductShopProductForSaleAction: (productId, quantity) => {
    const cur = get().shopWork;
    const currentShopState = ShopInventoryManager.ensureMigratedShopState(cur.shopState);
    const res = ShopInventoryManager.deductStockForSale(currentShopState, productId, quantity);
    if (!res.ok) {
      return { ok: false, errorAr: (res as { ok: false; errorAr: string }).errorAr };
    }
    const nextWork: ShopWorkProgress = {
      ...cur,
      shopState: res.state,
      shopStockUnits: ShopInventoryManager.getTotalShopStockUnits(res.state),
    };
    set({ shopWork: nextWork });
    get().updateActivePlayer((prev) => ({ ...prev, shopWork: nextWork }));
    return { ok: true };
  },
  toggleShopDoorAction: (isOpen) => {
    const cur = get().shopWork;
    let nextPhase = cur.shiftPhase;
    if (isOpen && cur.shiftPhase === 'not_started') {
      nextPhase = 'shift_1';
    } else if (!isOpen && cur.auditedRegister && !cur.shopLightsOn) {
      nextPhase = 'finished';
    }
    const nextWork: ShopWorkProgress = {
      ...cur,
      shopDoorOpen: isOpen,
      shiftPhase: nextPhase,
    };
    nextWork.activeTask = resolveActiveShopTask(nextWork);
    set({ shopWork: nextWork });
    get().updateActivePlayer((prev) => ({ ...prev, shopWork: nextWork }));
  },

  toggleShopLightsAction: (isOn) => {
    const cur = get().shopWork;
    let nextPhase = cur.shiftPhase;
    if (isOn && cur.shiftPhase === 'not_started') {
      nextPhase = 'shift_1';
    } else if (!isOn && cur.auditedRegister && !cur.shopDoorOpen) {
      nextPhase = 'finished';
    }
    const nextWork: ShopWorkProgress = {
      ...cur,
      shopLightsOn: isOn,
      shiftPhase: nextPhase,
    };
    nextWork.activeTask = resolveActiveShopTask(nextWork);
    set({ shopWork: nextWork });
    get().updateActivePlayer((prev) => ({ ...prev, shopWork: nextWork }));
  },

  prepareShopRegisterAction: () => {
    const cur = get().shopWork;
    if (cur.registerPrepared) return false;
    const baseWork: ShopWorkProgress = {
      ...cur,
      registerPrepared: true,
      shopOpeningFloatSdg: SHOP_WORK_CONFIG.openingFloatSdg,
      shiftPhase: cur.shiftPhase === 'not_started' ? 'shift_1' : cur.shiftPhase,
    };
    const nextWork = appendShopEval(baseWork, {
      id: 'prep_register',
      labelAr: 'تجهيز الصندوق والعهدة الصباحية',
      amountSdg: 100,
      trustDelta: 2,
    });
    set({ shopWork: nextWork });
    get().updateActivePlayer((prev) => ({ ...prev, shopWork: nextWork, xp: prev.xp + 5 }));
    return true;
  },

  sweepDustPileAction: () => {
    const cur = get().shopWork;
    const nextCount = Math.min(SHOP_WORK_CONFIG.dustPilesCount, cur.dustPilesSwept + 1);
    const allSwept = nextCount >= SHOP_WORK_CONFIG.dustPilesCount;
    let nextWork: ShopWorkProgress = {
      ...cur,
      dustPilesSwept: nextCount,
      cleanedFloor: allSwept ? true : cur.cleanedFloor,
    };
    if (allSwept) {
      nextWork = appendShopEval(nextWork, {
        id: 'clean_floor_done',
        labelAr: 'كنس أرضية الدكان بالكامل',
        amountSdg: 150,
        trustDelta: 3,
      });
    } else {
      nextWork.activeTask = resolveActiveShopTask(nextWork);
    }
    set({ shopWork: nextWork });
    get().updateActivePlayer((prev) => ({
      ...prev,
      shopWork: nextWork,
      xp: prev.xp + 5,
    }));
    return { sweptCount: nextCount, allSwept };
  },

  cleanShopCounterAction: () => {
    const cur = get().shopWork;
    if (cur.cleanedCounter) return false;
    const nextWork = appendShopEval(
      { ...cur, cleanedCounter: true },
      {
        id: 'clean_counter_done',
        labelAr: 'تنظيف طاولة البيع والكاشير',
        amountSdg: 100,
        trustDelta: 2,
      }
    );
    set({ shopWork: nextWork });
    get().updateActivePlayer((prev) => ({ ...prev, shopWork: nextWork, xp: prev.xp + 5 }));
    return true;
  },

  collectShopTrashAction: () => {
    const cur = get().shopWork;
    const nextCount = Math.min(SHOP_WORK_CONFIG.trashBagsCount, cur.trashCollected + 1);
    const allCollected = nextCount >= SHOP_WORK_CONFIG.trashBagsCount;
    let nextWork: ShopWorkProgress = {
      ...cur,
      trashCollected: nextCount,
    };
    if (allCollected) {
      nextWork = appendShopEval(nextWork, {
        id: 'trash_collected_done',
        labelAr: 'جمع وإخراج القمامة من الدكان',
        amountSdg: 150,
        trustDelta: 2,
      });
    } else {
      nextWork.activeTask = resolveActiveShopTask(nextWork);
    }
    set({ shopWork: nextWork });
    get().updateActivePlayer((prev) => ({ ...prev, shopWork: nextWork, xp: prev.xp + 5 }));
    return { collectedCount: nextCount, allCollected };
  },

  returnBroomAction: () => {
    const cur = get().shopWork;
    if (cur.broomReturned) return false;
    const nextWork: ShopWorkProgress = {
      ...cur,
      broomReturned: true,
    };
    nextWork.activeTask = resolveActiveShopTask(nextWork);
    set({ shopWork: nextWork });
    get().updateActivePlayer((prev) => ({ ...prev, shopWork: nextWork }));
    return true;
  },

  stockLooseItemAction: () => {
    const cur = get().shopWork;
    const nextCount = Math.min(SHOP_WORK_CONFIG.looseBoxesCount, cur.looseItemsStocked + 1);
    const allStocked = nextCount >= SHOP_WORK_CONFIG.looseBoxesCount;
    let nextShopState = ShopInventoryManager.ensureMigratedShopState(cur.shopState);
    const targetShelfMoves: { shelfId: string; productId: string }[] = [
      { shelfId: 'shelf_groceries', productId: 'canned_ful' },
      { shelfId: 'shelf_household', productId: 'kenyan_tea' },
      { shelfId: 'shelf_beverages', productId: 'mineral_water' },
    ];
    const target = targetShelfMoves[(nextCount - 1) % targetShelfMoves.length];
    if (target) {
      const moved = ShopInventoryManager.moveStorageToShelf(
        nextShopState,
        target.shelfId,
        target.productId,
        1
      );
      if (moved.ok) {
        nextShopState = moved.state;
      }
    }
    let nextWork: ShopWorkProgress = {
      ...cur,
      looseItemsStocked: nextCount,
      stockedShelves: allStocked ? true : cur.stockedShelves,
      shopState: nextShopState,
      shopStockUnits: ShopInventoryManager.getTotalShopStockUnits(nextShopState),
    };
    if (allStocked) {
      nextWork = appendShopEval(nextWork, {
        id: 'stock_shelves_done',
        labelAr: 'ترتيب البضائع على الرفوف',
        amountSdg: 200,
        trustDelta: 3,
      });
    } else {
      nextWork.activeTask = resolveActiveShopTask(nextWork);
    }
    set({ shopWork: nextWork });
    get().updateActivePlayer((prev) => ({
      ...prev,
      shopWork: nextWork,
      xp: prev.xp + 5,
    }));
    return { stockedCount: nextCount, allStocked };
  },

  checkShopFridgeAction: () => {
    const cur = get().shopWork;
    if (cur.checkedFridge) return false;
    const nextWork = appendShopEval(
      { ...cur, checkedFridge: true },
      {
        id: 'check_fridge_done',
        labelAr: 'فحص البرادات وتبريد المشروبات',
        amountSdg: 100,
        trustDelta: 2,
      }
    );
    set({ shopWork: nextWork });
    get().updateActivePlayer((prev) => ({ ...prev, shopWork: nextWork, xp: prev.xp + 5 }));
    return true;
  },

  checkShopScaleAction: () => {
    const cur = get().shopWork;
    if (cur.checkedScale) return false;
    const nextWork = appendShopEval(
      { ...cur, checkedScale: true },
      {
        id: 'check_scale_done',
        labelAr: 'تصفير ومعايرة ميزان البضائع',
        amountSdg: 100,
        trustDelta: 2,
      }
    );
    set({ shopWork: nextWork });
    get().updateActivePlayer((prev) => ({ ...prev, shopWork: nextWork, xp: prev.xp + 5 }));
    return true;
  },

  submitSupplierInspectionAction: (missingReported, damagedReported) => {
    const cur = get().shopWork;
    const accurate =
      missingReported === SHOP_SUPPLIER_DELIVERY.actualMissingTotal &&
      damagedReported === SHOP_SUPPLIER_DELIVERY.actualDamagedTotal;

    const baseWork: ShopWorkProgress = {
      ...cur,
      supplierInspected: true,
      supplierMissingCountReported: missingReported,
      supplierDamagedCountReported: damagedReported,
      supplierReportAccurate: accurate,
    };

    const nextWork = appendShopEval(
      baseWork,
      accurate
        ? {
            id: 'supplier_audit',
            labelAr: 'مطابقة فاتورة المورد واكتشاف النقص والتالف بدقة',
            amountSdg: 200,
            trustDelta: 5,
          }
        : {
            id: 'supplier_audit',
            labelAr: 'خطأ في مطابقة فاتورة المورد وعدم كشف الفروقات',
            amountSdg: -150,
            trustDelta: -5,
          }
    );

    set({ shopWork: nextWork, activeModal: 'none' });
    get().updateActivePlayer((prev) => ({ ...prev, shopWork: nextWork, xp: prev.xp + 12 }));

    return {
      accurate,
      messageAr: accurate
        ? 'راجعت الفاتورة بدقة واكتشفت نقص جوال سكر وكرتونة زيت تالفة! تبقى نقل الكراتين للمخزن الخلفي.'
        : 'سجلت الفاتورة بأرقام غير مطابقة للواقع (الفعلي: نقص 1 وتالف 1). خصم الحاج بابكر جزءاً من التقييم.',
    };
  },

  deliverCrateAction: () => {
    const cur = get().shopWork;
    const nextCount = Math.min(cur.cratesRequiredCount, cur.cratesDelivered + 1);
    const allDelivered = nextCount >= cur.cratesRequiredCount;
    let nextShopState = ShopInventoryManager.ensureMigratedShopState(cur.shopState);
    const crateRestockProducts = ['cooking_oil', 'rice_sack_5kg', 'sugar_sack_10kg'];
    const pid = crateRestockProducts[(nextCount - 1) % crateRestockProducts.length];
    if (pid && nextCount > cur.cratesDelivered) {
      nextShopState = ShopInventoryManager.receiveGoodsIntoStorage(nextShopState, pid, 2, 0, 0);
    }
    let nextWork: ShopWorkProgress = {
      ...cur,
      cratesDelivered: nextCount,
      deliveredCrates: allDelivered,
      shopState: nextShopState,
      shopStockUnits: ShopInventoryManager.getTotalShopStockUnits(nextShopState),
    };
    if (allDelivered) {
      nextWork = appendShopEval(nextWork, {
        id: 'crates_stored_done',
        labelAr: `تخزين كراتين المورد (${nextCount}/${cur.cratesRequiredCount}) بالمخزن الخلفي`,
        amountSdg: 250,
        trustDelta: 4,
      });
    } else {
      nextWork.activeTask = resolveActiveShopTask(nextWork);
    }
    set({ shopWork: nextWork });
    get().updateActivePlayer((prev) => ({
      ...prev,
      shopWork: nextWork,
      xp: prev.xp + 8,
    }));
    return { deliveredCount: nextCount, allDelivered };
  },

  takeLunchBreakAction: () => {
    const cur = get().shopWork;
    if (cur.breakTaken) {
      return { ok: false, messageAr: 'أخذت استراحة الغداء مسبقاً اليوم.' };
    }
    const nextStamina = Math.min(100, get().stamina + 28);
    const nextWork: ShopWorkProgress = {
      ...cur,
      breakTaken: true,
      shift1MinutesWorked: Math.max(cur.shift1MinutesWorked, SHOP_WORK_CONFIG.shift1GameMinutes),
      shiftPhase: 'shift_2',
      shopRecordedSalesSdg: Math.max(cur.shopRecordedSalesSdg, 1150),
    };
    nextWork.activeTask = resolveActiveShopTask(nextWork);
    set({ shopWork: nextWork, stamina: nextStamina });
    get().updateActivePlayer((prev) => ({
      ...prev,
      shopWork: nextWork,
      vitals: {
        hunger: Math.round(get().hunger),
        thirst: Math.round(get().thirst),
        energy: Math.round(nextStamina),
        wokeUpToday: get().wokeUpToday,
        lastPrayedWindow: prev.vitals?.lastPrayedWindow,
      },
    }));
    return {
      ok: true,
      messageAr: 'أخذت استراحة الغداء واستعدت نشاطك، وبدأت الوردية الثانية (5 ساعات).',
    };
  },

  advanceShopShiftTime: (deltaGameMinutes) => {
    const cur = get().shopWork;
    if (!cur.shopDoorOpen || !cur.shopLightsOn) return;
    const hasRealSales = (cur.shopState?.sales.length ?? 0) > 0 || cur.customersServed > 0;
    if (cur.shiftPhase === 'shift_1') {
      const next1 = Math.min(
        SHOP_WORK_CONFIG.shift1GameMinutes,
        cur.shift1MinutesWorked + deltaGameMinutes
      );
      const reachedBreak = next1 >= SHOP_WORK_CONFIG.shift1GameMinutes;
      const nextWork: ShopWorkProgress = {
        ...cur,
        shift1MinutesWorked: next1,
        shiftPhase: reachedBreak ? 'break' : 'shift_1',
        shopRecordedSalesSdg:
          reachedBreak && !hasRealSales ? Math.max(cur.shopRecordedSalesSdg, 1150) : cur.shopRecordedSalesSdg,
        shiftHoursWorked: Number(((next1 + cur.shift2MinutesWorked) / 60).toFixed(2)),
      };
      nextWork.activeTask = resolveActiveShopTask(nextWork);
      set({ shopWork: nextWork });
    } else if (cur.shiftPhase === 'shift_2') {
      const next2 = Math.min(
        SHOP_WORK_CONFIG.shift2GameMinutes,
        cur.shift2MinutesWorked + deltaGameMinutes
      );
      const reachedClose = next2 >= SHOP_WORK_CONFIG.shift2GameMinutes;
      const nextWork: ShopWorkProgress = {
        ...cur,
        shift2MinutesWorked: next2,
        shiftPhase: reachedClose ? 'closing' : 'shift_2',
        shopRecordedSalesSdg:
          reachedClose && !hasRealSales ? Math.max(cur.shopRecordedSalesSdg, 2650) : cur.shopRecordedSalesSdg,
        shiftHoursWorked: Number(((cur.shift1MinutesWorked + next2) / 60).toFixed(2)),
      };
      nextWork.activeTask = resolveActiveShopTask(nextWork);
      set({ shopWork: nextWork });
    }
  },

  finishCurrentShiftPhaseAction: () => {
    const cur = get().shopWork;
    const hasRealSales = (cur.shopState?.sales.length ?? 0) > 0 || cur.customersServed > 0;
    if (cur.shiftPhase === 'shift_1') {
      const nextWork: ShopWorkProgress = {
        ...cur,
        shift1MinutesWorked: SHOP_WORK_CONFIG.shift1GameMinutes,
        shiftPhase: 'break',
        shopRecordedSalesSdg: !hasRealSales ? Math.max(cur.shopRecordedSalesSdg, 1150) : cur.shopRecordedSalesSdg,
        shiftHoursWorked: Number(
          ((SHOP_WORK_CONFIG.shift1GameMinutes + cur.shift2MinutesWorked) / 60).toFixed(2)
        ),
      };
      nextWork.activeTask = resolveActiveShopTask(nextWork);
      set({ shopWork: nextWork });
      get().updateActivePlayer((prev) => ({ ...prev, shopWork: nextWork }));
      return { ok: true, messageAr: 'انتهت الفترة الأولى وحان وقت استراحة الغداء.' };
    }
    if (cur.shiftPhase === 'shift_2') {
      const nextWork: ShopWorkProgress = {
        ...cur,
        shift2MinutesWorked: SHOP_WORK_CONFIG.shift2GameMinutes,
        shiftPhase: 'closing',
        shopRecordedSalesSdg: !hasRealSales ? Math.max(cur.shopRecordedSalesSdg, 2650) : cur.shopRecordedSalesSdg,
        shiftHoursWorked: Number(
          ((cur.shift1MinutesWorked + SHOP_WORK_CONFIG.shift2GameMinutes) / 60).toFixed(2)
        ),
      };
      nextWork.activeTask = resolveActiveShopTask(nextWork);
      set({ shopWork: nextWork });
      get().updateActivePlayer((prev) => ({ ...prev, shopWork: nextWork }));
      return { ok: true, messageAr: 'انتهت الفترة الثانية، توجه لصندوق الكاشير لجرد الحسابات.' };
    }
    return { ok: false, messageAr: 'لا توجد فترة عمل نشطة للإنهاء حالياً.' };
  },

  auditRegisterAction: () => {
    const cur = get().shopWork;
    if (cur.auditedRegister) return false;
    const hasRealSales = (cur.shopState?.sales.length ?? 0) > 0 || cur.customersServed > 0;
    const recordedSales = hasRealSales ? cur.shopRecordedSalesSdg : Math.max(cur.shopRecordedSalesSdg, 2650);
    const expected = cur.shopOpeningFloatSdg + recordedSales;
    return get().submitClosingAccountingAction(expected).accurate;
  },

  submitClosingAccountingAction: (reportedTotalSdg) => {
    const cur = get().shopWork;
    const hasRealSales = (cur.shopState?.sales.length ?? 0) > 0 || cur.customersServed > 0;
    const recordedSales = hasRealSales ? cur.shopRecordedSalesSdg : Math.max(cur.shopRecordedSalesSdg, 2650);
    const expectedTotalSdg = cur.shopOpeningFloatSdg + recordedSales;
    const accurate = Math.abs(reportedTotalSdg - expectedTotalSdg) <= 10;

    const baseWork: ShopWorkProgress = {
      ...cur,
      shopRecordedSalesSdg: recordedSales,
      auditedRegister: true,
      accountingAccurate: accurate,
      shiftPhase: 'closing',
      shift2MinutesWorked: Math.max(cur.shift2MinutesWorked, SHOP_WORK_CONFIG.shift2GameMinutes),
      shiftHoursWorked: 7,
    };

    const nextWork = appendShopEval(
      baseWork,
      accurate
        ? {
            id: 'closing_register_audit',
            labelAr: 'مطابقة حسابات الإغلاق وصندوق الكاشير بأمانة',
            amountSdg: 300,
            trustDelta: 6,
          }
        : {
            id: 'closing_register_audit',
            labelAr: 'عجز/خطأ في جرد صندوق الكاشير عند الإغلاق',
            amountSdg: -250,
            trustDelta: -8,
          }
    );

    set({ shopWork: nextWork, activeModal: 'none' });
    get().updateActivePlayer((prev) => ({ ...prev, shopWork: nextWork, xp: prev.xp + 15 }));

    return {
      ok: true,
      accurate,
      expectedTotalSdg,
      messageAr: accurate
        ? `تمت مطابقة الصندوق (${expectedTotalSdg.toLocaleString()} SDG) بدقة! أطفئ الإنارة وأغلق باب الدكان ثم استلم يوميتك.`
        : `الجرد المسجل غير مطابق للدفتر (${expectedTotalSdg.toLocaleString()} SDG). تم تسجيل ملاحظة وخصم بالتقييم. أطفئ الإنارة وأغلق الباب.`,
    };
  },

  closeCustomerModalWithoutDecision: () => {
    set({ activeModal: 'none', activeCustomerStory: null });
  },

  serveCustomerAction: (decision: string) => {
    const cust = get().activeCustomerStory;
    const cur = get().shopWork;
    const dayNumber = get().dayNumber;
    const gameTimeMinutes = get().gameTimeMinutes;
    if (!cust) return { ok: false, earned: 0, trustDelta: 0, messageAr: 'لا يوجد زبون حالي' };

    let nextShopState = ShopInventoryManager.ensureMigratedShopState(cur.shopState);
    const lines = cust.requestedLines ?? [];
    let earned = 0;
    let trustDelta = 0;
    let messageAr = '';
    let addedCashToRegister = 0;
    let countedAsServed = true;

    if (cust.isThief) {
      if (decision === 'call_police') {
        trustDelta = +12;
        messageAr = 'صحت بالملازم خالد الذي حضر فوراً وضبط الموقف! شكرك الحاج بابكر على يقظتك وأمانتك.';
      } else if (decision === 'confront_thief') {
        trustDelta = +10;
        messageAr = 'تصدّيت للشاب بحزم ومنعته من لمس الصندوق ففر هارباً. أعجب الحاج بابكر بشجاعتك.';
      } else {
        trustDelta = +6;
        messageAr = 'ناديت على الحاج بابكر وتراجع الشاب وغادر المحل مسرعاً.';
      }
      nextShopState = ShopSalesManager.recordCustomerNonSaleVisit(
        nextShopState,
        cust,
        dayNumber,
        -5,
        2
      );
    } else if (decision === 'reject_out_of_stock' || decision === 'reject_polite') {
      const stockCheck = ShopSalesManager.validateCustomerOrderStock(nextShopState, lines);
      earned = 0;
      trustDelta = stockCheck.available ? -1 : 2;
      countedAsServed = false;
      nextShopState = ShopSalesManager.recordCustomerNonSaleVisit(
        nextShopState,
        cust,
        dayNumber,
        stockCheck.available ? -4 : 1,
        3
      );
      messageAr = stockCheck.available
        ? `اعتذرت للزبون ${cust.nameAr} ورفضت البيع. غادر الزبون الدكان.`
        : `أوضحت للزبون ${cust.nameAr} نفاد الكمية حالياً ووعدته بتوفيرها بعد التوريد القادم.`;
    } else if (decision === 'credit_approved') {
      if (lines.length > 0) {
        const stockCheck = ShopSalesManager.validateCustomerOrderStock(nextShopState, lines);
        if (!stockCheck.available) {
          const missingText = stockCheck.missingProducts
            .map((m) => `${m.nameAr} (مطلوب ${m.requested} / متوفر ${m.available})`)
            .join('، ');
          return {
            ok: false,
            earned: 0,
            trustDelta: 0,
            messageAr: `لا تتوفر الكمية المطلوبة في المخزون لإتمام التسليم: ${missingText}`,
          };
        }
        for (const req of lines) {
          const dRes = ShopInventoryManager.deductStockForSale(nextShopState, req.productId, req.quantity);
          if (!dRes.ok) {
            return { ok: false, earned: 0, trustDelta: 0, messageAr: dRes.errorAr };
          }
          nextShopState = dRes.state;
        }
      }
      earned = 0;
      trustDelta = -10;
      nextShopState = ShopSalesManager.recordCustomerNonSaleVisit(
        nextShopState,
        cust,
        dayNumber,
        4,
        5
      );
      messageAr = 'أعطيت الزبون البضاعة بالدين بالدفتر دون تحصيل نقدي. غضب الحاج بابكر: "يا زول ما تبيع بالدين بدون إذن!"';
    } else {
      // Actual cash or bank-transfer sale (with optional haggler discount)
      const isBankTransfer = decision === 'sell_bank_transfer';
      const isDiscount = decision === 'discount_deal' || decision === 'discount_50';
      const discountOpt = cust.hagglerOptions?.find((o) => o.id === decision);
      const catalogTotal =
        lines.length > 0 ? ShopSalesManager.computeCatalogTotalSdg(lines) : cust.itemPriceSdg;
      const discountSdg = isDiscount
        ? discountOpt?.priceSdg !== undefined
          ? Math.max(0, catalogTotal - discountOpt.priceSdg)
          : 150
        : 0;

      if (lines.length > 0) {
        const saleRes = ShopSalesManager.executeCustomerSaleTransaction(nextShopState, {
          customer: cust,
          requestedLines: lines,
          paymentMethod: isBankTransfer ? 'bank_transfer' : 'cash',
          discountSdg,
          dayNumber,
          gameTimeMinutes,
        });
        if (!saleRes.ok) {
          return {
            ok: false,
            earned: 0,
            trustDelta: 0,
            messageAr: saleRes.errorAr,
          };
        }
        nextShopState = saleRes.state;
        earned = saleRes.totalSdg;
      } else {
        earned = Math.max(0, cust.itemPriceSdg - discountSdg);
      }

      addedCashToRegister = isBankTransfer ? 0 : earned;
      trustDelta = cust.isHaggler ? (isDiscount ? 2 : 5) : 3;
      messageAr = isBankTransfer
        ? `تمت خدمة ${cust.nameAr} وخصم البضاعة من المخزون، واستُلم ${earned.toLocaleString()} SDG عبر تحويل بنك حسابي لميزانية الدكان.`
        : isDiscount
        ? `وافقت على تخفيض بسيط وخصمت السلعة من المخزون، ودخل ${earned.toLocaleString()} SDG كاش في صندوق الكاشير.`
        : `خدمت ${cust.nameAr} وخصمت الكمية من المخزون، وأُضيف ${earned.toLocaleString()} SDG إلى صندوق الكاشير.`;
    }

    const nextServed = countedAsServed ? cur.customersServed + 1 : cur.customersServed;
    const nextTrust = Math.max(0, Math.min(100, cur.bossTrustScore + trustDelta));
    const nextWork: ShopWorkProgress = {
      ...cur,
      customersServed: nextServed,
      shopRecordedSalesSdg: cur.shopRecordedSalesSdg + addedCashToRegister,
      bossTrustScore: nextTrust,
      shopState: nextShopState,
      shopStockUnits: ShopInventoryManager.getTotalShopStockUnits(nextShopState),
    };

    set((s) => ({
      shopWork: nextWork,
      activeModal: 'none',
      activeCustomerStory: null,
      lastCustomerHandledNonce: s.lastCustomerHandledNonce + 1,
    }));

    get().updateActivePlayer((prev) => ({
      ...prev,
      shopWork: nextWork,
      xp: prev.xp + (countedAsServed ? 10 : 2),
    }));

    return { ok: true, earned, trustDelta, messageAr };
  },

  placeShopSupplierOrderAction: (items) => {
    const cur = get().shopWork;
    const currentShopState = ShopInventoryManager.ensureMigratedShopState(cur.shopState);
    const res = ShopSalesManager.placeSupplierOrder(
      currentShopState,
      items,
      get().dayNumber,
      get().gameTimeMinutes
    );
    if (!res.ok) {
      return res;
    }

    const nextWork: ShopWorkProgress = {
      ...cur,
      shopState: res.state,
      shopStockUnits: ShopInventoryManager.getTotalShopStockUnits(res.state),
    };
    set({ shopWork: nextWork });
    get().updateActivePlayer((prev) => ({
      ...prev,
      shopWork: nextWork,
    }));

    return {
      ok: true,
      order: res.order,
      messageAr: `تم إرسال طلب التوريد رقم ${res.order.orderId} بتكلفة ${res.order.totalCostSdg.toLocaleString()} SDG من ميزانية الدكان. الشحنة الآن في الطريق ولن تُضاف للمخزون قبل الاستلام الفعلي.`,
    };
  },

  processShopSupplierArrivalsAction: (dayNumber, gameTimeMinutes) => {
    const cur = get().shopWork;
    const currentShopState = ShopInventoryManager.ensureMigratedShopState(cur.shopState);
    const res = ShopSalesManager.processArrivedSupplierOrders(
      currentShopState,
      dayNumber,
      gameTimeMinutes
    );
    if (res.newlyArrivedOrders.length === 0) {
      return { newlyArrivedOrders: [] };
    }
    const nextWork: ShopWorkProgress = {
      ...cur,
      shopState: res.state,
      shopStockUnits: ShopInventoryManager.getTotalShopStockUnits(res.state),
    };
    set({ shopWork: nextWork });
    get().updateActivePlayer((prev) => ({
      ...prev,
      shopWork: nextWork,
    }));
    return { newlyArrivedOrders: res.newlyArrivedOrders };
  },

  confirmShopSupplierOrderReceiptAction: (orderId, receipts) => {
    const cur = get().shopWork;
    const currentShopState = ShopInventoryManager.ensureMigratedShopState(cur.shopState);
    const res = ShopSalesManager.confirmSupplierOrderReceipt(
      currentShopState,
      orderId,
      receipts,
      get().dayNumber,
      get().gameTimeMinutes
    );
    if (!res.ok) {
      return res;
    }

    const nextWork: ShopWorkProgress = {
      ...cur,
      shopState: res.state,
      shopStockUnits: ShopInventoryManager.getTotalShopStockUnits(res.state),
    };
    set({ shopWork: nextWork });
    get().updateActivePlayer((prev) => ({
      ...prev,
      shopWork: nextWork,
      xp: prev.xp + 12,
    }));

    return {
      ok: true,
      totalGoodReceived: res.totalGoodReceived,
      messageAr: `تم تأكيد استلام الشحنة فعلياً وإضافة ${res.totalGoodReceived} وحدة سليمة إلى المخزن الخلفي.`,
    };
  },

  claimDailySalary: () => {
    const player = get().activePlayer;
    const cur = get().shopWork;
    const isHired =
      player?.phoneData?.activeJobApp?.status === 'accepted' ||
      player?.jobTitle === 'عامل دكان';
    if (!isHired) {
      return {
        ok: false,
        errorAr: 'لم يتم قبولك في وظيفة عامل الدكان بعد.',
        baseSalary: 0,
        bonuses: 0,
        penalties: 0,
        totalEarned: 0,
        trustScore: cur.bossTrustScore,
      };
    }
    if (cur.dailySalaryClaimed) {
      return {
        ok: false,
        errorAr: 'تم استلام راتب اليوم بالفعل.',
        baseSalary: 0,
        bonuses: cur.totalBonusSdg,
        penalties: cur.totalPenaltySdg,
        totalEarned: 0,
        trustScore: cur.bossTrustScore,
      };
    }
    if (!cur.auditedRegister || cur.shopLightsOn || cur.shopDoorOpen) {
      return {
        ok: false,
        errorAr: 'أكمل جرد الصندوق وأطفئ الإنارة وأغلق باب الدكان أولاً قبل صرف اليومية.',
        baseSalary: 0,
        bonuses: cur.totalBonusSdg,
        penalties: cur.totalPenaltySdg,
        totalEarned: 0,
        trustScore: cur.bossTrustScore,
      };
    }

    const base = SHOP_WORK_CONFIG.baseDailySalarySdg;
    const trustBonus = cur.bossTrustScore >= 85 ? 250 : 0;
    const bonuses = cur.totalBonusSdg + trustBonus;
    const penalties = cur.totalPenaltySdg;
    const totalEarned = Math.max(
      SHOP_WORK_CONFIG.minDailySalarySdg,
      base + bonuses - penalties
    );

    const nextWork: ShopWorkProgress = {
      ...cur,
      shiftPhase: 'finished',
      dailySalaryClaimed: true,
      lastWorkedDay: get().dayNumber,
    };

    set({ shopWork: nextWork });

    if (player && player.bankAccount) {
      SaveSystem.depositSalaryToBankAccount(
        player.playerId,
        totalEarned,
        get().dayNumber,
        get().gameTimeMinutes,
        player.jobTitle || 'عامل دكان'
      );
      get().reloadFromStorage();
    } else {
      get().earnMoney(totalEarned, 'يومية العمل في بقالة الحاج بابكر');
      get().updateActivePlayer((prev) => ({
        ...prev,
        shopWork: nextWork,
        xp: prev.xp + 25,
      }));
    }

    return {
      ok: true,
      baseSalary: base,
      bonuses,
      penalties,
      totalEarned,
      trustScore: cur.bossTrustScore,
    };
  },

  payDebtInstallment: (amount: number) => {
    const curPlayer = get().activePlayer;
    if (!curPlayer) return { ok: false, remainingDebt: 0, errorAr: 'لا توجد شخصية نشطة' };
    const curDebt = curPlayer.debt ?? GAME_START_DEFAULTS.startingDebt;
    if (curDebt <= 0) return { ok: false, remainingDebt: 0, errorAr: 'تم سداد الدين بالكامل مسبقاً!' };
    if (amount <= 0) return { ok: false, remainingDebt: curDebt, errorAr: 'المبلغ غير صالح' };
    if (curPlayer.money < amount) return { ok: false, remainingDebt: curDebt, errorAr: `لا تملك نقوداً كافية (${curPlayer.money.toLocaleString()} SDG)` };

    const actualPay = Math.min(curDebt, amount);
    const nextDebt = curDebt - actualPay;

    get().spendMoney(actualPay);
    get().updateActivePlayer((prev) => ({
      ...prev,
      debt: nextDebt,
      xp: prev.xp + Math.round(actualPay / 50),
    }));

    return { ok: true, remainingDebt: nextDebt };
  },

  openCustomerModal: (customer: ShopCustomerStory) => {
    set({ activeCustomerStory: customer, activeModal: 'shopCustomer' });
  },

  openShopBossModal: () => {
    set({ activeModal: 'shopBoss' });
  },

  openShopSupplierModal: () => {
    set({ activeModal: 'shopSupplier' });
  },

  openShopRegisterModal: () => {
    set({ activeModal: 'shopRegister' });
  },

  openSalaryModal: () => {
    set({ activeModal: 'shopSalary' });
  },

  openDebtModal: () => {
    set({ activeModal: 'debtPayment' });
  },

  appendChatMessage: (msg) =>
    set((s) => ({
      chatMessages: [...s.chatMessages.filter((c) => c.id !== msg.id), msg].slice(-40),
    })),

  exitWorldToMainMenu: (saveBeforeExit) => {
    if (saveBeforeExit) {
      get().saveCurrentProgress();
    }
    set({
      activeModal: 'none',
      screen: 'mainMenu',
      nearbyPrompt: null,
      dialogueToast: null,
      isSitting: false,
      isCarrying: false,
      heldKitchenItem: 'none',
      hasWudu: false,
      vehicleTelemetry: null,
      activeVehicleId: null,
      nearbyVehicleId: null,
      activeNpcId: null,
    });
  },
}));

if (typeof window !== 'undefined') {
  (window as unknown as { __SUDAN_STORE__?: typeof useGameStore }).__SUDAN_STORE__ = useGameStore;
}
