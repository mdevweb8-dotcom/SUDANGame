import {
  AccountProfile,
  DEFAULT_PLAYER_SETTINGS,
  PlayerData,
  PlayerSettings,
  SAVE_SCHEMA_VERSION,
} from '../../types/player';
import { CharacterConfig } from '../../types/character';
import { PolyEditorCustomization } from '../../types/poly';
import { GAME_START_DEFAULTS } from '../../data/economyCatalog';

export const MY_SUDAN_CHARACTER_KEY = 'mySudanCharacter';
const STORAGE_ACCOUNTS_KEY = 'sudan_life_rp_accounts_v1';
const STORAGE_PLAYERS_KEY = 'sudan_life_rp_players_v1';
const STORAGE_BACKUP_KEY = 'sudan_life_rp_backup_v2';
const STORAGE_SESSION_KEY = 'sudan_life_rp_session_v1';

function getStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // ignore
  }
  return null;
}

function hashPassword(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `h_${(hash >>> 0).toString(16)}`;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const store = getStorage();
    if (!store) return fallback;
    const raw = store.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, data: T): boolean {
  try {
    const store = getStorage();
    if (!store) return false;
    store.setItem(key, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export class SaveSystem {
  private static cachedMySudanRaw: string | null | undefined = undefined;
  private static cachedMySudanParsed: PolyEditorCustomization | null = null;

  static migratePlayerData(raw: Partial<PlayerData>): PlayerData {
    const now = new Date().toISOString();
    const rawPos = raw.lastPosition || { ...GAME_START_DEFAULTS.startingPosition };
    // Ensure old saved positions stay inside Khartoum bounds
    const safePos =
      Math.abs(rawPos.x) > 140 || Math.abs(rawPos.z) > 140
        ? { ...GAME_START_DEFAULTS.startingPosition }
        : rawPos;

    return {
      saveVersion: SAVE_SCHEMA_VERSION,
      playerId: raw.playerId || `plr_${Date.now().toString(36)}`,
      username: raw.username || 'مواطن',
      displayName: raw.displayName || 'مواطن سوداني',
      character: raw.character as CharacterConfig,
      level: typeof raw.level === 'number' ? raw.level : 1,
      xp: typeof raw.xp === 'number' ? raw.xp : 0,
      money: typeof raw.money === 'number' ? raw.money : GAME_START_DEFAULTS.startingMoney,
      debt: typeof raw.debt === 'number' ? raw.debt : GAME_START_DEFAULTS.startingDebt,
      jobTitle: typeof raw.jobTitle === 'string' && raw.jobTitle.trim() ? raw.jobTitle : GAME_START_DEFAULTS.startingJobTitle,
      housingTitle:
        typeof raw.housingTitle === 'string' && raw.housingTitle.trim()
          ? raw.housingTitle
          : GAME_START_DEFAULTS.startingHousingTitle,
      dayNumber: typeof raw.dayNumber === 'number' && raw.dayNumber >= 1 ? raw.dayNumber : GAME_START_DEFAULTS.startingDayNumber,
      vitals: {
        hunger: typeof raw.vitals?.hunger === 'number' ? raw.vitals.hunger : GAME_START_DEFAULTS.startingHunger,
        thirst: typeof raw.vitals?.thirst === 'number' ? raw.vitals.thirst : GAME_START_DEFAULTS.startingThirst,
        energy: typeof raw.vitals?.energy === 'number' ? raw.vitals.energy : GAME_START_DEFAULTS.startingEnergy,
        wokeUpToday: typeof raw.vitals?.wokeUpToday === 'boolean' ? raw.vitals.wokeUpToday : false,
        lastPrayedWindow: raw.vitals?.lastPrayedWindow,
      },
      phoneData: {
        activeJobApp: raw.phoneData?.activeJobApp ?? null,
        groupMessages: Array.isArray(raw.phoneData?.groupMessages)
          ? raw.phoneData.groupMessages
          : [],
      },
      shopWork: {
        shopDoorOpen: Boolean(raw.shopWork?.shopDoorOpen),
        shopLightsOn: Boolean(raw.shopWork?.shopLightsOn),
        registerPrepared: Boolean(raw.shopWork?.registerPrepared),
        shiftPhase: raw.shopWork?.shiftPhase ?? 'not_started',
        shift1MinutesWorked:
          typeof raw.shopWork?.shift1MinutesWorked === 'number'
            ? raw.shopWork.shift1MinutesWorked
            : 0,
        shift2MinutesWorked:
          typeof raw.shopWork?.shift2MinutesWorked === 'number'
            ? raw.shopWork.shift2MinutesWorked
            : 0,
        breakTaken: Boolean(raw.shopWork?.breakTaken),
        activeTask: raw.shopWork?.activeTask ?? 'open_shop',
        cleanedFloor: Boolean(raw.shopWork?.cleanedFloor),
        dustPilesSwept: typeof raw.shopWork?.dustPilesSwept === 'number' ? raw.shopWork.dustPilesSwept : 0,
        cleanedCounter: Boolean(raw.shopWork?.cleanedCounter),
        trashCollected: typeof raw.shopWork?.trashCollected === 'number' ? raw.shopWork.trashCollected : 0,
        broomReturned: Boolean(raw.shopWork?.broomReturned),
        stockedShelves: Boolean(raw.shopWork?.stockedShelves),
        looseItemsStocked: typeof raw.shopWork?.looseItemsStocked === 'number' ? raw.shopWork.looseItemsStocked : 0,
        checkedFridge: Boolean(raw.shopWork?.checkedFridge),
        checkedScale: Boolean(raw.shopWork?.checkedScale),
        deliveredCrates: Boolean(raw.shopWork?.deliveredCrates),
        cratesDelivered: typeof raw.shopWork?.cratesDelivered === 'number' ? raw.shopWork.cratesDelivered : 0,
        cratesRequiredCount:
          typeof raw.shopWork?.cratesRequiredCount === 'number'
            ? raw.shopWork.cratesRequiredCount
            : 3,
        supplierInspected: Boolean(raw.shopWork?.supplierInspected),
        supplierMissingCountReported:
          typeof raw.shopWork?.supplierMissingCountReported === 'number'
            ? raw.shopWork.supplierMissingCountReported
            : 0,
        supplierDamagedCountReported:
          typeof raw.shopWork?.supplierDamagedCountReported === 'number'
            ? raw.shopWork.supplierDamagedCountReported
            : 0,
        supplierReportAccurate: Boolean(raw.shopWork?.supplierReportAccurate),
        shopOpeningFloatSdg:
          typeof raw.shopWork?.shopOpeningFloatSdg === 'number'
            ? raw.shopWork.shopOpeningFloatSdg
            : 1500,
        shopRecordedSalesSdg:
          typeof raw.shopWork?.shopRecordedSalesSdg === 'number'
            ? raw.shopWork.shopRecordedSalesSdg
            : 0,
        shopStockUnits:
          typeof raw.shopWork?.shopStockUnits === 'number'
            ? raw.shopWork.shopStockUnits
            : 12,
        auditedRegister: Boolean(raw.shopWork?.auditedRegister),
        accountingAccurate: Boolean(raw.shopWork?.accountingAccurate),
        evaluationLog: Array.isArray(raw.shopWork?.evaluationLog)
          ? raw.shopWork.evaluationLog
          : [],
        totalBonusSdg:
          typeof raw.shopWork?.totalBonusSdg === 'number' ? raw.shopWork.totalBonusSdg : 0,
        totalPenaltySdg:
          typeof raw.shopWork?.totalPenaltySdg === 'number' ? raw.shopWork.totalPenaltySdg : 0,
        customersServed: typeof raw.shopWork?.customersServed === 'number' ? raw.shopWork.customersServed : 0,
        shiftHoursWorked: typeof raw.shopWork?.shiftHoursWorked === 'number' ? raw.shopWork.shiftHoursWorked : 0,
        bossTrustScore: typeof raw.shopWork?.bossTrustScore === 'number' ? raw.shopWork.bossTrustScore : 75,
        dailySalaryClaimed: Boolean(raw.shopWork?.dailySalaryClaimed),
        lastWorkedDay: typeof raw.shopWork?.lastWorkedDay === 'number' ? raw.shopWork.lastWorkedDay : 0,
      },
      inventory: Array.isArray(raw.inventory)
        ? raw.inventory.filter((item) => item.category !== ('furniture' as string))
        : [],
      clothing: Array.isArray(raw.clothing) ? raw.clothing : [],
      ownedVehicles: Array.isArray(raw.ownedVehicles)
        ? raw.ownedVehicles.map((v) => ({
            ...v,
            modelId: v.modelId || 'raksha_passenger',
            ownerId: v.ownerId || raw.playerId || 'sudan_local_player',
            category: v.category || 'rickshaw',
            condition: typeof v.condition === 'number' ? v.condition : 100,
            fuel: typeof v.fuel === 'number' ? v.fuel : 100,
            value: typeof v.value === 'number' ? v.value : 3200,
            storedInGarage: typeof v.storedInGarage === 'boolean' ? v.storedInGarage : true,
            cargoInventory: Array.isArray(v.cargoInventory) ? v.cargoInventory : [],
          }))
        : [],
      npcRelationships:
        raw.npcRelationships && typeof raw.npcRelationships === 'object'
          ? raw.npcRelationships
          : {},
      gameTimeMinutes:
        typeof raw.gameTimeMinutes === 'number'
          ? raw.gameTimeMinutes
          : GAME_START_DEFAULTS.startingTimeMinutes,
      achievements: Array.isArray(raw.achievements) ? raw.achievements : [],
      settings: { ...DEFAULT_PLAYER_SETTINGS, ...(raw.settings ?? {}) },
      lastPosition: safePos,
      lastSavedAt: raw.lastSavedAt || now,
    };
  }

  static getAccounts(): AccountProfile[] {
    return readJson<AccountProfile[]>(STORAGE_ACCOUNTS_KEY, []);
  }

  static getCurrentSessionUsername(): string | null {
    return getStorage()?.getItem(STORAGE_SESSION_KEY) ?? null;
  }

  static setSessionUsername(username: string | null): void {
    const store = getStorage();
    if (!store) return;
    if (username) {
      store.setItem(STORAGE_SESSION_KEY, username);
    } else {
      store.removeItem(STORAGE_SESSION_KEY);
    }
  }

  static registerAccount(
    username: string,
    password: string
  ): { ok: true; account: AccountProfile } | { ok: false; errorAr: string } {
    const clean = username.trim().replace(/\s+/g, ' ');
    const lookupKey = clean.toLowerCase();
    if (clean.length < 2) {
      return { ok: false, errorAr: 'يجب أن يكون اسم المستخدم حرفين على الأقل.' };
    }
    if (!/^[\u0600-\u06FFa-zA-Z0-9_ ]+$/.test(clean)) {
      return {
        ok: false,
        errorAr: 'استخدم أحرفاً عربية أو إنجليزية أو أرقاماً أو مسافات فقط لاسم المستخدم.',
      };
    }
    if (password.length < 4) {
      return { ok: false, errorAr: 'كلمة المرور يجب أن تكون 4 أحرف على الأقل.' };
    }

    const accounts = this.getAccounts();
    if (accounts.some((a) => a.username.trim().toLowerCase() === lookupKey)) {
      return { ok: false, errorAr: 'اسم المستخدم مسجل مسبقاً. اختر اسماً آخر.' };
    }

    const account: AccountProfile = {
      accountId: `acc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      username: clean,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
      characterIds: [],
    };
    accounts.push(account);
    writeJson(STORAGE_ACCOUNTS_KEY, accounts);
    this.setSessionUsername(clean);
    return { ok: true, account };
  }

  static loginAccount(
    username: string,
    password: string
  ): { ok: true; account: AccountProfile } | { ok: false; errorAr: string } {
    const clean = username.trim().replace(/\s+/g, ' ').toLowerCase();
    const accounts = this.getAccounts();
    const found = accounts.find((a) => a.username.trim().toLowerCase() === clean);
    if (!found) {
      return { ok: false, errorAr: 'لم يتم العثور على هذا الحساب. يمكنك إنشاء حساب جديد.' };
    }
    if (found.passwordHash !== hashPassword(password)) {
      return { ok: false, errorAr: 'كلمة المرور غير صحيحة.' };
    }
    this.setSessionUsername(found.username);
    return { ok: true, account: found };
  }

  static getAllPlayers(): PlayerData[] {
    const raw = readJson<Partial<PlayerData>[]>(STORAGE_PLAYERS_KEY, []);
    if (raw.length === 0) {
      const backup = readJson<{ players?: Partial<PlayerData>[] } | null>(STORAGE_BACKUP_KEY, null);
      if (backup?.players && Array.isArray(backup.players)) {
        return backup.players.map((p) => this.migratePlayerData(p));
      }
    }
    return raw.map((p) => this.migratePlayerData(p));
  }

  static getPlayersForAccount(accountUsername: string): PlayerData[] {
    const clean = accountUsername.trim().toLowerCase();
    const accounts = this.getAccounts();
    const account = accounts.find((a) => a.username.trim().toLowerCase() === clean);
    const players = this.getAllPlayers();
    if (!account) return players;
    const matched = players.filter((p) => account.characterIds.includes(p.playerId));
    return matched.length > 0 ? matched : players;
  }

  static isCharacterUsernameTaken(username: string): boolean {
    const clean = username.trim().replace(/\s+/g, ' ').toLowerCase();
    return this.getAllPlayers().some((p) => p.username.trim().toLowerCase() === clean);
  }

  static createPlayerCharacter(
    accountUsername: string,
    displayName: string,
    characterUsername: string,
    character: CharacterConfig,
    settings?: PlayerSettings
  ): { ok: true; player: PlayerData } | { ok: false; errorAr: string } {
    const cleanDisplay = displayName.trim().replace(/\s+/g, ' ');
    const cleanHandle = characterUsername.trim().replace(/\s+/g, ' ');
    if (cleanDisplay.length < 2) {
      return { ok: false, errorAr: 'الرجاء إدخال اسم العرض للشخصية.' };
    }
    if (cleanHandle.length < 2 || !/^[\u0600-\u06FFa-zA-Z0-9_ ]+$/.test(cleanHandle)) {
      return {
        ok: false,
        errorAr: 'معرّف الشخصية يجب أن يكون حرفين على الأقل (عربي أو إنجليزي أو أرقام ومسافات).',
      };
    }
    if (this.isCharacterUsernameTaken(cleanHandle)) {
      return { ok: false, errorAr: 'هذا المعرّف الفريد مستخدم بالفعل.' };
    }

    const playerId = `plr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();

    const newPlayer = this.migratePlayerData({
      saveVersion: SAVE_SCHEMA_VERSION,
      playerId,
      username: cleanHandle,
      displayName: cleanDisplay,
      character: {
        ...character,
        id: character.id || `chr_${Date.now().toString(36)}`,
        createdAt: now,
      },
      level: 1,
      xp: 0,
      money: GAME_START_DEFAULTS.startingMoney,
      debt: GAME_START_DEFAULTS.startingDebt,
      jobTitle: GAME_START_DEFAULTS.startingJobTitle,
      housingTitle: GAME_START_DEFAULTS.startingHousingTitle,
      dayNumber: GAME_START_DEFAULTS.startingDayNumber,
      vitals: {
        hunger: GAME_START_DEFAULTS.startingHunger,
        thirst: GAME_START_DEFAULTS.startingThirst,
        energy: GAME_START_DEFAULTS.startingEnergy,
        wokeUpToday: false,
      },
      phoneData: {
        activeJobApp: null,
        groupMessages: [],
      },
      gameTimeMinutes: GAME_START_DEFAULTS.startingTimeMinutes,
      inventory: [
        {
          id: 'water_bottle',
          nameAr: 'قارورة ماء نيلي بارد',
          category: 'consumable',
          quantity: 2,
          weightKg: 0.5,
        },
        {
          id: 'national_card',
          nameAr: 'بطاقة مواطن — الخرطوم',
          category: 'document',
          quantity: 1,
          weightKg: 0.05,
        },
      ],
      clothing: [
        character.outfit.top,
        character.outfit.bottom,
        character.outfit.footwear,
        ...(character.outfit.headwear !== 'none' ? [character.outfit.headwear] : []),
      ],
      ownedVehicles: [],
      achievements: [
        {
          id: 'first_steps_khartoum',
          titleAr: 'بداية الرحلة في السودان',
          descriptionAr: 'إنشاء أول شخصية في Sudan Life RP',
          unlockedAt: now,
        },
      ],
      settings: settings ? { ...settings } : { ...DEFAULT_PLAYER_SETTINGS },
      lastPosition: { ...GAME_START_DEFAULTS.startingPosition },
      lastSavedAt: now,
    });

    const allPlayers = this.getAllPlayers();
    allPlayers.push(newPlayer);
    writeJson(STORAGE_PLAYERS_KEY, allPlayers);
    this.writeBackupSnapshot(allPlayers);

    const accounts = this.getAccounts();
    const accKey = accountUsername.trim().toLowerCase();
    const accIdx = accounts.findIndex((a) => a.username.trim().toLowerCase() === accKey);
    if (accIdx >= 0) {
      if (!accounts[accIdx].characterIds.includes(playerId)) {
        accounts[accIdx].characterIds.push(playerId);
      }
      writeJson(STORAGE_ACCOUNTS_KEY, accounts);
    }

    return { ok: true, player: newPlayer };
  }

  static createUniqueCharacterFromPoly(
    custom: PolyEditorCustomization,
    accountUsername?: string | null,
    portraitDataUrl?: string,
    settings?: PlayerSettings
  ): PlayerData {
    const cleanName = custom.name.trim() || custom.title || 'مواطن سوداني';
    const baseHandle = cleanName.replace(/[^\u0600-\u06FFa-zA-Z0-9_ ]+/g, '').trim() || 'citizen';
    let handle = baseHandle;
    let suffix = 2;
    while (this.isCharacterUsernameTaken(handle)) {
      handle = `${baseHandle}_${suffix}`;
      suffix += 1;
    }

    const charConfig = this.polyToCharacterConfig(custom, portraitDataUrl);
    const sessionUser = accountUsername || this.getCurrentSessionUsername() || cleanName;

    const created = this.createPlayerCharacter(
      sessionUser,
      cleanName,
      handle,
      charConfig,
      settings
    );

    if (created.ok) {
      this.saveMySudanCharacter({ ...custom, name: cleanName });
      if (!this.getCurrentSessionUsername()) {
        this.setSessionUsername(sessionUser);
      }
      return created.player;
    }

    const fallbackHandle = `${baseHandle}_${Date.now().toString(36).slice(-4)}`;
    const retry = this.createPlayerCharacter(
      sessionUser,
      cleanName,
      fallbackHandle,
      charConfig,
      settings
    );
    if (retry.ok) {
      this.saveMySudanCharacter({ ...custom, name: cleanName });
      return retry.player;
    }

    return this.buildOrUpdatePlayerFromPoly(custom, null, portraitDataUrl);
  }

  static savePlayer(player: PlayerData, options?: { skipBackup?: boolean }): boolean {
    const allPlayers = this.getAllPlayers();
    const idx = allPlayers.findIndex((p) => p.playerId === player.playerId);
    const updated = this.migratePlayerData({
      ...player,
      saveVersion: SAVE_SCHEMA_VERSION,
      lastSavedAt: new Date().toISOString(),
    });
    if (idx >= 0) {
      allPlayers[idx] = updated;
    } else {
      allPlayers.push(updated);
    }
    const ok = writeJson(STORAGE_PLAYERS_KEY, allPlayers);
    if (ok && !options?.skipBackup) {
      this.writeBackupSnapshot(allPlayers);
    }
    return ok;
  }

  static writeBackupSnapshot(players: PlayerData[]): void {
    writeJson(STORAGE_BACKUP_KEY, {
      saveVersion: SAVE_SCHEMA_VERSION,
      backedUpAt: new Date().toISOString(),
      players,
      mySudanCharacter: this.getMySudanCharacter(),
    });
  }

  static exportSaveBundleJson(): string {
    const payload = {
      schemaVersion: SAVE_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      players: this.getAllPlayers(),
      mySudanCharacter: this.getMySudanCharacter(),
    };
    return JSON.stringify(payload, null, 2);
  }

  static importSaveBundleJson(rawJson: string): { ok: true; count: number } | { ok: false; errorAr: string } {
    try {
      const parsed = JSON.parse(rawJson) as {
        players?: Partial<PlayerData>[];
        mySudanCharacter?: PolyEditorCustomization | null;
      };
      if (!parsed || !Array.isArray(parsed.players) || parsed.players.length === 0) {
        return { ok: false, errorAr: 'ملف الحفظ غير صالح أو لا يحتوي على بيانات شخصيات.' };
      }
      const migrated = parsed.players.map((p) => this.migratePlayerData(p));
      writeJson(STORAGE_PLAYERS_KEY, migrated);
      if (parsed.mySudanCharacter && typeof parsed.mySudanCharacter.glbUrl === 'string') {
        this.saveMySudanCharacter(parsed.mySudanCharacter);
      }
      this.writeBackupSnapshot(migrated);
      return { ok: true, count: migrated.length };
    } catch {
      return { ok: false, errorAr: 'تعذر قراءة ملف JSON — تأكد من صحة الصيغة.' };
    }
  }

  static deletePlayer(accountUsername: string, playerId: string): void {
    const allPlayers = this.getAllPlayers().filter((p) => p.playerId !== playerId);
    writeJson(STORAGE_PLAYERS_KEY, allPlayers);
    this.writeBackupSnapshot(allPlayers);

    const accounts = this.getAccounts();
    const accKey = accountUsername.trim().toLowerCase();
    const acc = accounts.find((a) => a.username.trim().toLowerCase() === accKey);
    if (acc) {
      acc.characterIds = acc.characterIds.filter((id) => id !== playerId);
      writeJson(STORAGE_ACCOUNTS_KEY, accounts);
    }
  }

  static getMySudanCharacter(): PolyEditorCustomization | null {
    try {
      const store = getStorage();
      if (!store) return null;
      const raw = store.getItem(MY_SUDAN_CHARACTER_KEY);
      if (!raw) {
        this.cachedMySudanRaw = null;
        this.cachedMySudanParsed = null;
        return null;
      }
      if (raw === this.cachedMySudanRaw) {
        return this.cachedMySudanParsed;
      }
      const parsed = JSON.parse(raw) as PolyEditorCustomization;
      if (!parsed || typeof parsed.glbUrl !== 'string' || !parsed.glbUrl.trim()) {
        this.cachedMySudanRaw = raw;
        this.cachedMySudanParsed = null;
        return null;
      }
      this.cachedMySudanRaw = raw;
      this.cachedMySudanParsed = parsed;
      return parsed;
    } catch {
      return null;
    }
  }

  static saveMySudanCharacter(custom: PolyEditorCustomization): PolyEditorCustomization {
    const stamped: PolyEditorCustomization = {
      ...custom,
      name: custom.name.trim() || custom.title || 'مواطن سوداني',
      savedAt: new Date().toISOString(),
    };
    const store = getStorage();
    if (store) {
      try {
        const serialized = JSON.stringify(stamped);
        store.setItem(MY_SUDAN_CHARACTER_KEY, serialized);
        this.cachedMySudanRaw = serialized;
        this.cachedMySudanParsed = stamped;
      } catch {
        // ignore storage errors
      }
    }
    return stamped;
  }

  static clearMySudanCharacter(): void {
    this.cachedMySudanRaw = null;
    this.cachedMySudanParsed = null;
    try {
      getStorage()?.removeItem(MY_SUDAN_CHARACTER_KEY);
    } catch {
      // ignore storage errors
    }
  }

  static polyToCharacterConfig(
    custom: PolyEditorCustomization,
    portraitDataUrl?: string
  ): CharacterConfig {
    const topMap: Record<PolyEditorCustomization['clothingStyle'], CharacterConfig['outfit']['top']> = {
      تيشيرت: 'everyday_tee',
      قميص: 'casual_shirt',
      بدلة: 'work_vest',
      جلابية: 'sudanese_jalabiya',
      'توب سوداني': 'sudanese_jalabiya',
      'ملابس عمال': 'work_vest',
      'لبس طبيب': 'casual_shirt',
      'لبس شرطة': 'work_vest',
      فنيلة: 'everyday_tee',
    };
    const bottomMap: Record<PolyEditorCustomization['pantsStyle'], CharacterConfig['outfit']['bottom']> = {
      جينز: 'denim_jeans',
      قماش: 'work_cargo',
      شورت: 'denim_jeans',
      جلابية: 'traditional_sirwal',
    };
    const shoeMap: Record<PolyEditorCustomization['shoesStyle'], CharacterConfig['outfit']['footwear']> = {
      سفنجة: 'sudanese_markoub',
      كوتشي: 'urban_sneakers',
      جزمة: 'work_boots',
    };
    const hairMap: Record<PolyEditorCustomization['hairStyle'], CharacterConfig['appearance']['hairStyle']> = {
      قصير: 'short_fade',
      طويل: 'swept_back',
      كيرلي: 'curly_afro',
      أصلع: 'shaved',
      كاب: 'short_fade',
      طاقية: 'short_fade',
    };
    const beardMap: Record<PolyEditorCustomization['mustacheStyle'], CharacterConfig['appearance']['beardStyle']> = {
      بدون: 'none',
      'شنب خفيف': 'stubble',
      'شنب تقيل': 'goatee',
      لحية: 'trimmed_full',
    };

    return {
      id: `proc_${custom.assetId || 'char'}`,
      appearance: {
        gender:
          custom.clothingStyle === 'توب سوداني' ||
          /woman|girl|female|nurse|lady|سيدة|امراة/i.test(`${custom.title} ${custom.assetId}`)
            ? 'female'
            : 'male',
        skinTone: custom.skinColor,
        faceShape: 'oval',
        hairStyle: hairMap[custom.hairStyle] ?? 'short_fade',
        hairColor: custom.hairColor,
        beardStyle: beardMap[custom.mustacheStyle] ?? 'none',
        eyebrowStyle: 'natural',
        facialDetail: 'none',
        heightMeters: Number((1.76 * (custom.heightScale || 1)).toFixed(2)),
      },
      outfit: {
        top: topMap[custom.clothingStyle] ?? 'sudanese_jalabiya',
        topColor: custom.clothingColor,
        bottom: bottomMap[custom.pantsStyle] ?? 'denim_jeans',
        bottomColor: custom.pantsStyle === 'جلابية' ? custom.clothingColor : '#253344',
        footwear: shoeMap[custom.shoesStyle] ?? 'urban_sneakers',
        footwearColor: '#24201c',
        headwear:
          custom.hairStyle === 'طاقية'
            ? 'embroidered_tagia'
            : custom.hairStyle === 'كاب'
            ? 'sudanese_amama'
            : 'none',
        headwearColor: custom.clothingColor,
        accessory: 'none',
      },
      poly: custom,
      portraitDataUrl: portraitDataUrl || custom.thumbnailUrl,
      createdAt: custom.savedAt || new Date().toISOString(),
    };
  }

  static buildOrUpdatePlayerFromPoly(
    custom: PolyEditorCustomization,
    existingPlayer?: PlayerData | null,
    portraitDataUrl?: string
  ): PlayerData {
    const cleanName = custom.name.trim() || custom.title || 'مواطن سوداني';
    const allPlayers = this.getAllPlayers();
    const basePlayer =
      existingPlayer ??
      allPlayers.find((p) => p.playerId === 'sudan_local_player') ??
      allPlayers[0] ??
      null;

    const now = new Date().toISOString();
    const charConfig = this.polyToCharacterConfig(custom, portraitDataUrl);

    if (basePlayer) {
      const updated = this.migratePlayerData({
        ...basePlayer,
        displayName: cleanName,
        character: charConfig,
        lastSavedAt: now,
      });
      this.savePlayer(updated);
      if (!this.getCurrentSessionUsername()) {
        this.setSessionUsername(updated.username);
      }
      return updated;
    }

    const created = this.migratePlayerData({
      saveVersion: SAVE_SCHEMA_VERSION,
      playerId: 'sudan_local_player',
      username: cleanName,
      displayName: cleanName,
      character: charConfig,
      level: 1,
      xp: 0,
      money: GAME_START_DEFAULTS.startingMoney,
      debt: GAME_START_DEFAULTS.startingDebt,
      jobTitle: GAME_START_DEFAULTS.startingJobTitle,
      housingTitle: GAME_START_DEFAULTS.startingHousingTitle,
      dayNumber: GAME_START_DEFAULTS.startingDayNumber,
      vitals: {
        hunger: GAME_START_DEFAULTS.startingHunger,
        thirst: GAME_START_DEFAULTS.startingThirst,
        energy: GAME_START_DEFAULTS.startingEnergy,
        wokeUpToday: false,
      },
      phoneData: {
        activeJobApp: null,
        groupMessages: [],
      },
      gameTimeMinutes: GAME_START_DEFAULTS.startingTimeMinutes,
      inventory: [
        {
          id: 'water_bottle',
          nameAr: 'قارورة ماء نيلي بارد',
          category: 'consumable',
          quantity: 2,
          weightKg: 0.5,
        },
        {
          id: 'national_card',
          nameAr: 'بطاقة مواطن — الخرطوم',
          category: 'document',
          quantity: 1,
          weightKg: 0.05,
        },
      ],
      clothing: [charConfig.outfit.top, charConfig.outfit.bottom, charConfig.outfit.footwear],
      ownedVehicles: [],
      achievements: [
        {
          id: 'first_steps_khartoum',
          titleAr: 'بداية الرحلة في السودان',
          descriptionAr: 'تخصيص أول شخصية في Sudan Life RP',
          unlockedAt: now,
        },
      ],
      settings: { ...DEFAULT_PLAYER_SETTINGS },
      lastPosition: { ...GAME_START_DEFAULTS.startingPosition },
      lastSavedAt: now,
    });

    this.savePlayer(created);
    if (!this.getCurrentSessionUsername()) {
      this.setSessionUsername(cleanName);
    }
    return created;
  }
}
