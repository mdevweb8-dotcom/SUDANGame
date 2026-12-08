import * as THREE from 'three';
import { OwnedVehicle, PlayerData, PlayerSettings } from '../../types/player';
import { InteractablePrompt } from '../../types/world';
import { VehicleTelemetry } from '../../types/vehicle';
import { AssetManager } from './AssetManager';
import { RenderingSystem } from '../rendering/RenderingSystem';
import { PhysicsSystem } from '../physics/PhysicsSystem';
import { WorldSystem } from '../world/WorldSystem';
import { InteractionSystem } from '../world/InteractionSystem';
import { CharacterBuilder, CharacterRig } from '../character/CharacterBuilder';
import { AnimationContext, AnimationStateMachine } from '../character/AnimationStateMachine';
import { CameraSystem } from '../camera/CameraSystem';
import { InputManager } from '../input/InputManager';
import { AudioSystem } from '../audio/AudioSystem';
import { MultiplayerSystem } from '../multiplayer/MultiplayerSystem';
import { useGameStore } from '../../state/gameStore';
import { EquippedGearId } from '../../types/poly';
import { HOUSE_WORLD_BOUNDS, HeldKitchenItem } from '../world/SudaneseHouseBuilder';
import { SOUQ_SHOP_BOUNDS } from '../world/SouqShopBuilder';
import {
  GAME_START_DEFAULTS,
  HOUSE_ROUTINE_CONFIG,
  getPrayerWindowFromMinutes,
  SHOP_CUSTOMERS,
  SHOP_WORK_CONFIG,
} from '../../data/economyCatalog';
import { formatGameClockAr } from '../world/NpcAiSystem';

// Pre-allocated scratch vectors for zero GC in the render loop
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();

function shortestAngleDiff(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export class GameEngine {
  public readonly rendering: RenderingSystem;
  public readonly assets: AssetManager;
  public readonly physics: PhysicsSystem;
  public readonly interactions: InteractionSystem;
  public readonly world: WorldSystem;
  public readonly characterBuilder: CharacterBuilder;
  public readonly animator: AnimationStateMachine;
  public readonly cameraSystem: CameraSystem;
  public readonly input: InputManager;
  public readonly audio: AudioSystem;
  public readonly multiplayer: MultiplayerSystem;

  private container: HTMLElement;
  private playerRig: CharacterRig | null = null;
  private playerPos = new THREE.Vector3(0, 0, 12);
  private playerYaw = Math.PI;
  private verticalVelocity = 0;
  private isGrounded = true;
  private currentMoveSpeed = 0;
  private currentMoveDir = new THREE.Vector3(0, 0, 1);
  private sprintDuration = 0;
  private staminaExhausted = false;

  // Gameplay interaction states
  private isSitting = false;
  private preSitPos = new THREE.Vector3();
  private isCarrying = false;
  private talkingTimer = 0;
  private interactionTimer = 0;
  private standingUpTimer = 0;
  private isSleepingOnBed = false;
  private wakeUpTimer = 0;
  private wuduTimer = 0;
  private prayerTimer = 0;
  private drinkTeaTimer = 0;
  private sweepingTimer = 0;
  private pendingSweepPileId: string | null = null;
  private toastClearTimeout = 0;
  private vehicleSyncTimer = 0;
  private lastSyncedGameMinute = -1;
  private shopCustomerSpawnTimer = 0;
  private shopCustomerCursor = 0;
  private lastHandledCustomerNonce = 0;
  private lastSyncedShopStockUnits = -1;
  private remoteAvatars = new Map<
    string,
    {
      rig: CharacterRig;
      animator: AnimationStateMachine;
      nametag: THREE.Sprite;
      nametagTex: THREE.CanvasTexture;
      targetPos: THREE.Vector3;
      targetYaw: number;
      anim: string;
    }
  >();

  private clock = new THREE.Clock();
  private loopId = 0;
  private disposed = false;
  private paused = false;
  private metricsTimer = 0;
  private networkTimer = 0;
  private autoSaveTimer = 0;
  private vitalsSyncTimer = 0;
  private health = 100;
  private stamina = 100;
  private hunger = GAME_START_DEFAULTS.startingHunger;
  private thirst = GAME_START_DEFAULTS.startingThirst;
  private currentSettings: PlayerSettings;
  private playerId = '';
  private displayName = '';
  private lastZoneX = Infinity;
  private lastZoneZ = Infinity;
  private lastTelemetrySent: VehicleTelemetry | null = null;
  private autoSaveCounter = 0;
  private lastAutoSaveState = {
    x: NaN,
    z: NaN,
    yaw: NaN,
    timeMin: -1,
    day: -1,
    hunger: -1,
    thirst: -1,
    stamina: -1,
    activeVehId: null as string | null,
    money: -1,
    activeTask: '',
  };
  private playerAnimCtxScratch: AnimationContext = {
    horizontalSpeed: 0,
    verticalVelocity: 0,
    isGrounded: true,
    turnDeltaYaw: 0,
    isCrouching: false,
    isSitting: false,
    seatPose: undefined,
    isCarrying: false,
    carryMode: 'none',
    showChestCrate: false,
    isTalking: false,
    isInteracting: false,
    isSleeping: false,
    isWakingUp: false,
    isPraying: false,
    isDoingWudu: false,
    isDrinkingTea: false,
    isSweeping: false,
    transitionState: 'none',
    standingUpTimer: 0,
    lookPitch: 0,
  };

  // Reusable minimap snapshot to avoid GC churn
  private minimapSnapCache: {
    playerX: number;
    playerZ: number;
    playerYaw: number;
    vehicles: { x: number; z: number }[];
    npcs: { x: number; z: number }[];
  } = {
    playerX: 0,
    playerZ: 0,
    playerYaw: 0,
    vehicles: [],
    npcs: [],
  };

  constructor(container: HTMLElement, player: PlayerData) {
    this.container = container;
    this.currentSettings = { ...player.settings };
    this.playerId = player.playerId;
    this.displayName = player.displayName;
    this.stamina = player.vitals?.energy ?? GAME_START_DEFAULTS.startingEnergy;
    this.hunger = player.vitals?.hunger ?? GAME_START_DEFAULTS.startingHunger;
    this.thirst = player.vitals?.thirst ?? GAME_START_DEFAULTS.startingThirst;
    this.isSleepingOnBed = !(player.vitals?.wokeUpToday ?? false);
    this.playerPos.set(player.lastPosition.x, player.lastPosition.y, player.lastPosition.z);
    this.playerYaw = player.lastPosition.yaw;

    this.assets = new AssetManager();
    this.rendering = new RenderingSystem(container, player.settings.quality);
    this.assets.configure(
      player.settings.quality,
      this.rendering.renderer.capabilities.getMaxAnisotropy()
    );

    this.physics = new PhysicsSystem();
    this.interactions = new InteractionSystem();
    this.world = new WorldSystem(
      this.assets,
      this.physics,
      this.interactions,
      this.rendering.isSoftwareGl,
      player.settings.quality
    );
    this.rendering.scene.add(this.world.group);

    this.characterBuilder = new CharacterBuilder(this.assets);
    this.animator = new AnimationStateMachine();
    this.cameraSystem = new CameraSystem(
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight)
    );
    this.cameraSystem.setFarPlane(
      player.settings.quality === 'low' ? 195 : player.settings.quality === 'medium' ? 235 : 275
    );
    this.cameraSystem.setThirdPersonDistance(player.settings.thirdPersonDistance);
    this.cameraSystem.setInitialYaw(this.isSleepingOnBed ? 2.78 : this.playerYaw);

    this.input = new InputManager();
    this.audio = new AudioSystem();
    this.audio.setVolume(player.settings.masterVolume, player.settings.muted);
    this.multiplayer = new MultiplayerSystem();

    window.addEventListener('resize', this.handleResize);
  }

  public async start(player: PlayerData): Promise<void> {
    const store = useGameStore.getState();
    store.setWorldLoadProgress({ stageAr: 'تهيئة محرك الفيزياء والتصادم...', percent: 10, completed: false });

    await this.physics.init(this.playerPos);
    if (this.disposed) return;

    await this.world.initializeStaged((stageAr, percent) => {
      if (!this.disposed) {
        useGameStore.getState().setWorldLoadProgress({ stageAr, percent, completed: false });
      }
    });
    if (this.disposed) return;

    this.world.vehicles.restoreOwnedVehicles(player.ownedVehicles);
    this.world.buildings.npcAi.setGameTimeMinutes(
      player.gameTimeMinutes ?? GAME_START_DEFAULTS.startingTimeMinutes
    );
    this.lastSyncedGameMinute = Math.floor(this.world.buildings.npcAi.getGameTimeMinutes());

    if (this.isSleepingOnBed) {
      this.playerPos.set(
        HOUSE_WORLD_BOUNDS.sleepPose.x,
        HOUSE_WORLD_BOUNDS.sleepPose.y,
        HOUSE_WORLD_BOUNDS.sleepPose.z
      );
      this.playerYaw = HOUSE_WORLD_BOUNDS.sleepPose.yaw;
      this.physics.teleportPlayer(
        HOUSE_WORLD_BOUNDS.wakeStandPose.x,
        HOUSE_WORLD_BOUNDS.wakeStandPose.y,
        HOUSE_WORLD_BOUNDS.wakeStandPose.z
      );
    } else {
      // Ensure spawn position is safely inside Khartoum bounds & clear of obstacles
      if (Math.abs(this.playerPos.x) > 135 || Math.abs(this.playerPos.z) > 135) {
        this.playerPos.set(
          GAME_START_DEFAULTS.startingPosition.x,
          GAME_START_DEFAULTS.startingPosition.y,
          GAME_START_DEFAULTS.startingPosition.z
        );
      }

      const safeSpawn = this.physics.ensurePositionClear(
        this.playerPos.x,
        this.playerPos.y,
        this.playerPos.z
      );
      this.playerPos.set(safeSpawn.x, safeSpawn.y, safeSpawn.z);
      this.physics.teleportPlayer(safeSpawn.x, safeSpawn.y, safeSpawn.z);
    }

    store.setWorldLoadProgress({ stageAr: 'تجهيز شخصيتك ثلاثية الأبعاد محلياً...', percent: 96, completed: false });
    this.playerRig = await this.characterBuilder.buildAsync(player.character);
    if (this.disposed) return;
    this.world.house.attachHandPropsToRig(this.playerRig);
    this.world.house.setHeldItemVisual(store.heldKitchenItem);
    this.world.shop.syncFromProgress(store.shopWork, store.heldKitchenItem);
    this.world.carryables.syncFromStates(store.carryableObjects);
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerYaw;
    this.rendering.scene.add(this.playerRig.root);

    this.input.attach(
      this.rendering.renderer.domElement,
      () => {
        const st = useGameStore.getState();
        if (st.screen === 'playing') {
          st.setActiveModal(st.activeModal === 'pause' ? 'none' : 'pause');
        }
      },
      (deltaY) => {
        this.cameraSystem.adjustDistance(deltaY * 0.0025);
      }
    );

    this.multiplayer.initLocalSession(player.playerId, {
      onRemoteState: (packet) => this.handleRemotePlayerPacket(packet),
      onRemoteLeave: (pid) => this.removeRemotePlayer(pid),
      onChatMessage: (chat) => useGameStore.getState().appendChatMessage(chat),
      onStatusChange: (status, roomId) =>
        useGameStore.getState().setMultiplayerInfo({
          status,
          roomId,
          remotePlayersCount: this.remoteAvatars.size,
        }),
    });
    this.rendering.compileShaders(this.cameraSystem.camera);

    store.setWorldLoadProgress({ stageAr: 'اكتمل التحميل', percent: 100, completed: true });
    store.setScreen('playing');

    this.clock.start();
    this.tick();
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    this.rendering.applyPixelRatioAndSize();
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.cameraSystem.setAspect(w / h);
  };

  public applySettings(settings: PlayerSettings): void {
    this.currentSettings = { ...settings };
    this.rendering.applyQuality(settings.quality);
    this.world.setQuality(settings.quality);
    this.assets.configure(settings.quality, this.rendering.renderer.capabilities.getMaxAnisotropy());
    this.cameraSystem.setFarPlane(
      settings.quality === 'low' ? 195 : settings.quality === 'medium' ? 235 : 275
    );
    this.cameraSystem.setThirdPersonDistance(settings.thirdPersonDistance);
    this.audio.setVolume(settings.masterVolume, settings.muted);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public getPlayerTransform(): { x: number; y: number; z: number; yaw: number } {
    return {
      x: Number(this.playerPos.x.toFixed(2)),
      y: Number(this.playerPos.y.toFixed(2)),
      z: Number(this.playerPos.z.toFixed(2)),
      yaw: Number(this.playerYaw.toFixed(2)),
    };
  }

  public flushSaveNow(options?: { isAutoSave?: boolean }): void {
    if (this.disposed) return;
    const store = useGameStore.getState();
    const gameMin = Math.round(this.world.buildings.npcAi.getGameTimeMinutes());
    if (store.gameTimeMinutes !== gameMin) {
      store.setGameTimeMinutes(gameMin);
    }

    const activeVeh = this.world.vehicles.controller.getActiveVehicle();
    if (activeVeh && activeVeh.ownedRecordId) {
      store.updateOwnedVehicle(activeVeh.ownedRecordId, {
        fuel: Math.round(activeVeh.fuel),
        condition: Math.round(activeVeh.condition),
        storedInGarage: false,
        position: {
          x: Number(activeVeh.position.x.toFixed(2)),
          y: 0,
          z: Number(activeVeh.position.z.toFixed(2)),
          yaw: Number(activeVeh.yaw.toFixed(2)),
        },
      });
    }

    const isAutoSave = Boolean(options?.isAutoSave);
    if (isAutoSave) {
      this.autoSaveCounter += 1;
    }
    const skipBackup = isAutoSave && this.autoSaveCounter % 6 !== 0;
    store.saveCurrentProgress(this.getPlayerTransform(), {
      skipBackup,
      skipPolyWrite: isAutoSave,
    });

    this.lastAutoSaveState.x = this.playerPos.x;
    this.lastAutoSaveState.z = this.playerPos.z;
    this.lastAutoSaveState.yaw = this.playerYaw;
    this.lastAutoSaveState.timeMin = gameMin;
    this.lastAutoSaveState.day = store.dayNumber;
    this.lastAutoSaveState.hunger = Math.round(this.hunger);
    this.lastAutoSaveState.thirst = Math.round(this.thirst);
    this.lastAutoSaveState.stamina = Math.round(this.stamina);
    this.lastAutoSaveState.activeVehId = activeVeh?.id ?? null;
    this.lastAutoSaveState.money = store.activePlayer?.money ?? -1;
    this.lastAutoSaveState.activeTask = store.shopWork.activeTask;
  }

  public toggleCamera(): void {
    const mode = this.cameraSystem.toggleMode();
    if (mode === 'first_person' && !this.isSitting && !this.isSleepingOnBed) {
      this.playerYaw = this.cameraSystem.getYaw() + Math.PI;
    }
    useGameStore.getState().setCameraMode(mode);
    this.audio.playUiClick();
  }

  public restorePlayerVitals(): void {
    this.health = 100;
    this.stamina = 100;
    this.hunger = 100;
    this.thirst = 100;
    useGameStore.getState().restoreVitals();
  }

  private faceWorldPoint(target: THREE.Vector3): void {
    const dx = target.x - this.playerPos.x;
    const dz = target.z - this.playerPos.z;
    if (dx * dx + dz * dz > 0.0004) {
      this.playerYaw = Math.atan2(dx, dz);
    }
  }

  private isPlayerInsideBuilding(pos: THREE.Vector3): boolean {
    const inHouse =
      pos.x >= HOUSE_WORLD_BOUNDS.minX &&
      pos.x <= HOUSE_WORLD_BOUNDS.maxX &&
      pos.z >= HOUSE_WORLD_BOUNDS.minZ &&
      pos.z <= HOUSE_WORLD_BOUNDS.maxZ;
    const inShop =
      pos.x >= SOUQ_SHOP_BOUNDS.minX &&
      pos.x <= SOUQ_SHOP_BOUNDS.maxX &&
      pos.z >= SOUQ_SHOP_BOUNDS.minZ &&
      pos.z <= SOUQ_SHOP_BOUNDS.maxZ;
    return inHouse || inShop;
  }

  private showToast(speakerAr: string, messageAr: string, durationMs = 3800): void {
    window.clearTimeout(this.toastClearTimeout);
    useGameStore.getState().showDialogueToast(speakerAr, messageAr);
    this.toastClearTimeout = window.setTimeout(() => {
      if (!this.disposed) {
        useGameStore.getState().clearDialogueToast();
      }
    }, durationMs);
  }

  public setEquippedGearItem(id: EquippedGearId, equipped: boolean): void {
    const store = useGameStore.getState();
    store.setEquippedGearItem(id, equipped);
    const nextGear = useGameStore.getState().equippedGear;
    this.playerRig?.applyEquippedGear(nextGear);
    this.audio.playUiClick();
  }

  public getMinimapSnapshot() {
    const vehList = this.world.vehicles.controller.getAllVehicles();
    const vCache = this.minimapSnapCache.vehicles;
    while (vCache.length < vehList.length) vCache.push({ x: 0, z: 0 });
    vCache.length = vehList.length;
    for (let i = 0; i < vehList.length; i++) {
      vCache[i].x = vehList[i].position.x;
      vCache[i].z = vehList[i].position.z;
    }

    this.minimapSnapCache.playerX = this.playerPos.x;
    this.minimapSnapCache.playerZ = this.playerPos.z;
    this.minimapSnapCache.playerYaw = this.playerYaw;
    this.minimapSnapCache.npcs = this.world.buildings.getNpcPositions();
    return this.minimapSnapCache;
  }

  public syncAllAppearanceAndWorld(): Promise<void> {
    const p = useGameStore.getState().activePlayer;
    if (!p) return Promise.resolve();
    return this.refreshCharacterAppearance(p.character);
  }

  public async refreshCharacterAppearance(character: PlayerData['character']): Promise<void> {
    if (!this.playerRig) return;
    if (character.poly && this.playerRig.glbUrl === (character.poly.glbUrl || 'procedural://sudan_humanoid')) {
      this.playerRig.applyCustomization(character.poly);
      return;
    }
    const nextRig = await this.characterBuilder.buildAsync(character);
    if (this.disposed) {
      nextRig.dispose?.();
      return;
    }
    const activeVeh = this.world.vehicles.controller.getActiveVehicle();
    if (this.playerRig.root.parent) {
      this.playerRig.root.parent.remove(this.playerRig.root);
    }
    this.playerRig.dispose?.();
    this.playerRig = nextRig;
    this.world.house.attachHandPropsToRig(nextRig);
    this.world.house.setHeldItemVisual(useGameStore.getState().heldKitchenItem);
    this.world.carryables.reattachActiveCarryToRig(nextRig);
    if (activeVeh) {
      const seat = this.world.vehicles.controller.getSeatWorldTransform(activeVeh);
      this.playerRig.root.position.copy(seat.localOffset);
      this.playerRig.root.rotation.set(0, seat.seatYaw, 0);
      this.playerRig.contactShadow.visible = false;
      activeVeh.rig.bodyTiltGroup.add(this.playerRig.root);
    } else {
      this.playerRig.root.position.copy(this.playerPos);
      this.playerRig.root.rotation.set(0, this.playerYaw, 0);
      this.playerRig.contactShadow.visible = true;
      this.rendering.scene.add(this.playerRig.root);
    }
  }

  public teleportToLandmark(x: number, z: number): void {
    if (this.world.vehicles.controller.getActiveVehicle()) {
      this.exitCurrentVehicle();
    }
    this.isSitting = false;
    this.verticalVelocity = 0;
    const safe = this.physics.ensurePositionClear(x, 0, z);
    this.playerPos.set(safe.x, 0, safe.z);
    this.playerYaw = 0;
    this.physics.teleportPlayer(safe.x, 0, safe.z);
    if (this.playerRig) {
      this.playerRig.root.position.set(safe.x, 0, safe.z);
    }
    useGameStore.getState().setInteractionFlags({ isSitting: false });
    this.audio.playDoorTransition();
  }

  // ==================== VEHICLE APIS ====================

  public switchToDriverSeat(): void {
    const v = this.world.vehicles.controller.getActiveVehicle();
    if (!v) return;
    this.world.vehicles.controller.enterVehicle(v.id, 'driver');
    const seat = this.world.vehicles.controller.getSeatWorldTransform(v);
    this.playerPos.copy(seat.position);
    this.playerYaw = seat.yaw;
    if (this.playerRig) {
      this.playerRig.root.position.copy(seat.localOffset);
      this.playerRig.root.rotation.set(0, seat.seatYaw, 0);
    }
    this.audio.playUiClick();

    const cur = useGameStore.getState().vehicleTelemetry;
    if (cur) {
      const next = { ...cur, seatRole: 'driver' as const };
      this.lastTelemetrySent = next;
      useGameStore.getState().setVehicleTelemetry(next);
    }
  }

  public enterVehicleById(
    vehicleId: string,
    role: 'driver' | 'passenger' = 'driver',
    seatId?: string
  ): void {
    if (
      this.isSitting ||
      this.isCarrying ||
      this.isSleepingOnBed ||
      this.wakeUpTimer > 0 ||
      this.wuduTimer > 0 ||
      this.prayerTimer > 0
    ) {
      return;
    }

    let resolvedId = vehicleId;
    if (vehicleId.startsWith('traffic_')) {
      const agentId = vehicleId.replace('traffic_', '');
      const took = this.world.vehicles.traffic.takeOverAgent(agentId);
      if (!took) return;
      const spawned = this.world.vehicles.controller.spawnWorldVehicle({
        id: `street_${agentId}_${Date.now().toString(36)}`,
        modelId: took.modelId,
        x: took.position.x,
        z: took.position.z,
        yaw: took.yaw,
        primaryColor: took.primaryColor,
        secondaryColor: took.secondaryColor,
        fuel: 85,
        condition: 100,
      });
      resolvedId = spawned.id;
    }

    const entity = this.world.vehicles.controller.enterVehicle(resolvedId, role, seatId);
    if (!entity) return;

    const chosenRole = this.world.vehicles.controller.getActiveSeatRole();
    this.input.resetCrouch();
    this.input.setSprintToggled(false);
    this.input.resetTouchDriving();
    const seat = this.world.vehicles.controller.getSeatWorldTransform(entity);
    this.playerPos.copy(seat.position);
    this.playerYaw = seat.yaw;

    if (this.playerRig) {
      if (this.playerRig.root.parent !== entity.rig.bodyTiltGroup) {
        this.playerRig.root.parent?.remove(this.playerRig.root);
        entity.rig.bodyTiltGroup.add(this.playerRig.root);
      }
      this.playerRig.root.position.copy(seat.localOffset);
      this.playerRig.root.rotation.set(0, seat.seatYaw, 0);
      this.playerRig.contactShadow.visible = false;
    }

    this.cameraSystem.resetVehicleLook();
    this.audio.playDoorTransition();

    const store = useGameStore.getState();
    store.setVehicleIds(entity.id, entity.id);
    store.setNearbyPrompt(null);
    const initialTelemetry: VehicleTelemetry = {
      vehicleId: entity.id,
      modelId: entity.spec.modelId,
      nameAr: entity.spec.nameAr,
      category: entity.spec.category,
      speedKmh: 0,
      gear: 'P',
      fuelPercent: Math.round(entity.fuel),
      conditionPercent: Math.round(entity.condition),
      headlightsOn: entity.headlightsOn,
      seatRole: chosenRole,
      isBicycle: entity.spec.modelId === 'bike_city',
    };
    this.lastTelemetrySent = initialTelemetry;
    store.setVehicleTelemetry(initialTelemetry);
  }

  public exitCurrentVehicle(): void {
    const res = this.world.vehicles.controller.exitVehicle();
    if (!res) return;

    const { exitPos, vehicle } = res;
    const safeExit = this.physics.ensurePositionClear(exitPos.x, exitPos.y, exitPos.z);
    this.playerPos.set(safeExit.x, safeExit.y, safeExit.z);
    this.playerYaw = vehicle.yaw;
    this.physics.teleportPlayer(safeExit.x, safeExit.y, safeExit.z);

    if (this.playerRig) {
      if (this.playerRig.root.parent !== this.rendering.scene) {
        this.playerRig.root.parent?.remove(this.playerRig.root);
        this.rendering.scene.add(this.playerRig.root);
      }
      this.playerRig.root.position.copy(this.playerPos);
      this.playerRig.root.rotation.set(0, this.playerYaw, 0);
      this.playerRig.contactShadow.visible = true;
      this.playerRig.setFirstPersonHeadHidden(this.cameraSystem.getMode() === 'first_person');
    }

    this.cameraSystem.resetVehicleLook();
    this.input.resetTouchDriving();
    this.audio.playDoorTransition();

    const store = useGameStore.getState();
    if (vehicle.ownedRecordId) {
      store.updateOwnedVehicle(vehicle.ownedRecordId, {
        fuel: Math.round(vehicle.fuel),
        condition: Math.round(vehicle.condition),
        storedInGarage: false,
        position: {
          x: Number(vehicle.position.x.toFixed(2)),
          y: 0,
          z: Number(vehicle.position.z.toFixed(2)),
          yaw: Number(vehicle.yaw.toFixed(2)),
        },
      });
    }
    this.lastTelemetrySent = null;
    store.setVehicleTelemetry(null);
    store.setVehicleIds(null, vehicle.id);
  }

  public toggleVehicleHeadlights(): void {
    const on = this.world.vehicles.controller.toggleHeadlights();
    this.audio.playUiClick();
    const current = useGameStore.getState().vehicleTelemetry;
    if (current) {
      const next = { ...current, headlightsOn: on };
      this.lastTelemetrySent = next;
      useGameStore.getState().setVehicleTelemetry(next);
    }
  }

  public honkHorn(): void {
    this.audio.playHorn();
  }

  public getVehicleEntityForModal(preferredVehicleId?: string | null) {
    const ctrl = this.world.vehicles.controller;
    if (ctrl.getActiveVehicle()) return ctrl.getActiveVehicle();
    if (preferredVehicleId) {
      const byId = ctrl.getVehicle(preferredVehicleId);
      if (byId) return byId;
    }
    return ctrl.findNearestEnterable(this.playerPos);
  }

  public refuelVehicle(vehicleId: string, addPercent: number): boolean {
    const v = this.world.vehicles.controller.getVehicle(vehicleId);
    if (!v || v.spec.modelId === 'bike_city') return false;
    v.fuel = Math.min(100, v.fuel + addPercent);
    this.audio.playSuccessTone();

    const store = useGameStore.getState();
    if (v.ownedRecordId) {
      store.updateOwnedVehicle(v.ownedRecordId, { fuel: Math.round(v.fuel) });
    }
    if (store.vehicleTelemetry?.vehicleId === v.id) {
      const next = {
        ...store.vehicleTelemetry,
        fuelPercent: Math.round(v.fuel),
      };
      this.lastTelemetrySent = next;
      store.setVehicleTelemetry(next);
    }
    return true;
  }

  public repairVehicle(vehicleId: string): boolean {
    const v = this.world.vehicles.controller.getVehicle(vehicleId);
    if (!v) return false;
    v.condition = 100;
    this.audio.playSuccessTone();

    const store = useGameStore.getState();
    if (v.ownedRecordId) {
      store.updateOwnedVehicle(v.ownedRecordId, { condition: 100 });
    }
    if (store.vehicleTelemetry?.vehicleId === v.id) {
      const next = {
        ...store.vehicleTelemetry,
        conditionPercent: 100,
      };
      this.lastTelemetrySent = next;
      store.setVehicleTelemetry(next);
    }
    return true;
  }

  public retrieveOwnedVehicleToWorld(owned: OwnedVehicle): void {
    const entity = this.world.vehicles.spawnOwnedAtGaragePad(owned);
    useGameStore.getState().updateOwnedVehicle(owned.id, {
      storedInGarage: false,
      position: {
        x: Number(entity.position.x.toFixed(2)),
        y: 0,
        z: Number(entity.position.z.toFixed(2)),
        yaw: Number(entity.yaw.toFixed(2)),
      },
    });
    this.audio.playSuccessTone();
  }

  public storeOwnedVehicleInGarage(vehicleId: string): void {
    const active = this.world.vehicles.controller.getActiveVehicle();
    if (active && active.id === vehicleId) {
      this.exitCurrentVehicle();
    }
    this.world.vehicles.controller.despawnVehicle(vehicleId);
    useGameStore.getState().updateOwnedVehicle(vehicleId, {
      storedInGarage: true,
    });
    this.audio.playUiClick();
  }

  // ==================== INTERACTIONS ====================

  private handleInteractAction(prompt: InteractablePrompt | null): void {
    if (!prompt) return;
    const store = useGameStore.getState();

    if (prompt.type === 'vehicle' && prompt.vehicleId) {
      this.enterVehicleById(prompt.vehicleId, 'driver');
      return;
    }

    if (prompt.type === 'garage_terminal') {
      this.audio.playUiClick();
      store.setActiveModal('garage');
      return;
    }

    if (prompt.type === 'fuel_pump') {
      this.audio.playUiClick();
      store.setActiveModal('fuelStation');
      return;
    }

    if (prompt.type === 'repair_bay') {
      this.audio.playUiClick();
      store.setActiveModal('repairShop');
      return;
    }

    if (prompt.id === 'action_stand' && this.isSitting) {
      this.isSitting = false;
      this.standingUpTimer = 0.45;
      this.playerPos.copy(this.preSitPos);
      this.physics.teleportPlayer(this.playerPos.x, this.playerPos.y, this.playerPos.z);
      store.setInteractionFlags({ isSitting: false });
      this.audio.playUiClick();
      return;
    }

    if (prompt.id === 'action_drop_crate' && this.isCarrying) {
      let dropX = this.playerPos.x + Math.sin(this.playerYaw) * 0.92;
      let dropZ = this.playerPos.z + Math.cos(this.playerYaw) * 0.92;
      const inHouse =
        dropX >= HOUSE_WORLD_BOUNDS.minX &&
        dropX <= HOUSE_WORLD_BOUNDS.maxX &&
        dropZ >= HOUSE_WORLD_BOUNDS.minZ &&
        dropZ <= HOUSE_WORLD_BOUNDS.maxZ;
      const inShop =
        dropX >= SOUQ_SHOP_BOUNDS.minX &&
        dropX <= SOUQ_SHOP_BOUNDS.maxX &&
        dropZ >= SOUQ_SHOP_BOUNDS.minZ &&
        dropZ <= SOUQ_SHOP_BOUNDS.maxZ;
      const onShopApron =
        dropX >= SOUQ_SHOP_BOUNDS.minX - 1.0 &&
        dropX <= SOUQ_SHOP_BOUNDS.maxX + 1.0 &&
        dropZ >= SOUQ_SHOP_BOUNDS.minZ - 3.8 &&
        dropZ < SOUQ_SHOP_BOUNDS.minZ;
      const dropY = inHouse || inShop ? 0.03 : onShopApron ? 0.025 : 0;

      if (!this.physics.isPositionClear(dropX, dropY, dropZ, 0.28)) {
        const cleared = this.physics.ensurePositionClear(dropX, dropY, dropZ, {
          x: this.playerPos.x + Math.sin(this.playerYaw) * 0.65,
          y: dropY,
          z: this.playerPos.z + Math.cos(this.playerYaw) * 0.65,
        });
        dropX = cleared.x;
        dropZ = cleared.z;
      }

      const zoneAr = this.world.getZoneNameAt(dropX, dropZ);
      this.world.carryables.placeObject(dropX, dropY, dropZ, this.playerYaw, zoneAr, this.playerRig);
      this.isCarrying = false;
      this.interactionTimer = 0.35;
      store.setInteractionFlags({ isCarrying: false });
      store.setCarryableObjects(this.world.carryables.getStates());
      this.audio.playUiClick();
      return;
    }

    if (prompt.type === 'bench') {
      const item = this.interactions.getById(prompt.id);
      const seatPos = item?.seatPosition ?? prompt.seatPosition;
      if (seatPos) {
        this.preSitPos.copy(this.playerPos);
        this.isSitting = true;
        this.input.resetCrouch();
        this.input.setSprintToggled(false);
        this.playerPos.copy(seatPos);
        this.playerYaw = item?.seatYaw ?? prompt.seatYaw ?? Math.PI;
        this.physics.teleportPlayer(this.playerPos.x, this.playerPos.y, this.playerPos.z);
        store.setInteractionFlags({ isSitting: true });
        this.audio.playUiClick();
      }
      return;
    }

    if (prompt.type === 'carryable_object' || prompt.type === 'carry_crate') {
      if (this.isCarrying || store.heldKitchenItem !== 'none') {
        this.showToast('يدك مشغولة', 'تحمل شيئاً بالفعل — ضعه أو أفرغ يدك أولاً قبل حمل غرض آخر.');
        return;
      }
      const res = this.world.carryables.pickUpObject(prompt.id, this.playerRig);
      if (!res.ok) {
        this.showToast('الحمل', res.errorAr);
        return;
      }
      this.faceWorldPoint(prompt.worldPosition);
      this.isCarrying = true;
      this.interactionTimer = 0.35;
      store.setInteractionFlags({ isCarrying: true });
      this.audio.playUiClick();
      this.showToast('حمل الغرض', `حملت ${res.object.nameAr}. يمكنك نقله ووضعه في أي مكان.`);
      return;
    }

    if (prompt.id === 'action_wake_up' && this.isSleepingOnBed) {
      this.isSleepingOnBed = false;
      this.wakeUpTimer = HOUSE_ROUTINE_CONFIG.bedWakeDurationSec;
      this.cameraSystem.setInitialYaw(2.78);
      store.setWokeUpToday(true);
      this.audio.playUiClick();
      this.showToast('بداية اليوم', 'استيقظت من النوم. يمكنك التوضؤ والصلاة أو تحضير الشاي والفطور في المطبخ.');
      return;
    }

    if (prompt.id === 'action_consume_held') {
      const held = store.heldKitchenItem;
      if (held === 'tea_cup' || held === 'bread') {
        this.drinkTeaTimer =
          held === 'tea_cup'
            ? HOUSE_ROUTINE_CONFIG.teaDrinkDurationSec
            : HOUSE_ROUTINE_CONFIG.eatDurationSec;
        this.audio.playSipSound();
      }
      return;
    }

    if (prompt.type === 'house_door') {
      this.faceWorldPoint(prompt.worldPosition);
      const opened = this.world.house.toggleDoor();
      this.interactionTimer = 0.28;
      this.audio.playDoorTransition();
      this.showToast('المنزل القديم', opened ? 'فتحت باب المنزل.' : 'أغلقت باب المنزل.');
      return;
    }

    if (prompt.type === 'house_light_switch') {
      this.faceWorldPoint(prompt.worldPosition);
      const isOn = this.world.house.toggleLights();
      this.interactionTimer = 0.28;
      this.audio.playUiClick();
      this.showToast('إنارة المنزل', isOn ? 'تم تشغيل إنارة المنزل.' : 'تم إطفاء إنارة المنزل.');
      return;
    }

    if (prompt.type === 'house_bed') {
      if (store.heldKitchenItem !== 'none' || this.isCarrying) {
        this.showToast('السرير', 'أنهِ أو ضع ما بيدك قبل النوم.');
        return;
      }
      this.isSitting = false;
      this.isSleepingOnBed = true;
      this.cameraSystem.setInitialYaw(2.78);
      this.playerPos.set(
        HOUSE_WORLD_BOUNDS.sleepPose.x,
        HOUSE_WORLD_BOUNDS.sleepPose.y,
        HOUSE_WORLD_BOUNDS.sleepPose.z
      );
      this.playerYaw = HOUSE_WORLD_BOUNDS.sleepPose.yaw;
      this.physics.teleportPlayer(
        HOUSE_WORLD_BOUNDS.wakeStandPose.x,
        HOUSE_WORLD_BOUNDS.wakeStandPose.y,
        HOUSE_WORLD_BOUNDS.wakeStandPose.z
      );
      this.audio.playDoorTransition();
      this.showToast('النوم الهادئ', 'تستغرق في النوم وتنتظر الصباح... (خلال 4 ثوانٍ)');

      window.setTimeout(() => {
        store.advanceWorldDay(GAME_START_DEFAULTS.startingTimeMinutes);
        this.world.buildings.npcAi.setGameTimeMinutes(GAME_START_DEFAULTS.startingTimeMinutes);
        this.world.house.restockFridgeDaily();
        this.world.shop.resetDailyTasks();
        this.stamina = 100;
        this.hunger = useGameStore.getState().hunger;
        this.thirst = useGameStore.getState().thirst;
        this.audio.playDoorTransition();
        this.showToast('صباح جديد', 'نمت حتى الصباح (06:30). أشرقت شمس الخرطوم!');
      }, 4000);
      return;
    }

    if (prompt.type === 'house_wudu') {
      if (store.heldKitchenItem !== 'none' || this.isCarrying) {
        this.showToast('مغسلة الوضوء', 'أفرغ يدك أولاً قبل الوضوء.');
        return;
      }
      this.playerPos.set(-12.0, HOUSE_WORLD_BOUNDS.wakeStandPose.y, 71.8);
      this.playerYaw = Math.PI * 0.5;
      this.physics.teleportPlayer(this.playerPos.x, this.playerPos.y, this.playerPos.z);
      this.wuduTimer = HOUSE_ROUTINE_CONFIG.wuduDurationSec;
      this.world.house.setWuduStreamActive(true);
      this.audio.playWaterPour();
      store.setHasWudu(true);
      this.showToast('الوضوء', 'توضأت بالماء بنجاح — يمكنك الآن الصلاة اختيارياً على السجادة.');
      return;
    }

    if (prompt.type === 'house_prayer_mat') {
      if (store.heldKitchenItem !== 'none' || this.isCarrying) {
        this.showToast('سجادة الصلاة', 'ضع ما بيدك أولاً قبل الصلاة.');
        return;
      }
      if (!store.hasWudu) {
        this.showToast('سجادة الصلاة (اختيارية)', 'توضأ أولاً من مغسلة الوضوء إذا أردت أداء الصلاة.');
        return;
      }
      const curMin = this.world.buildings.npcAi.getGameTimeMinutes();
      const prayerWin = getPrayerWindowFromMinutes(curMin);
      const clockStr = formatGameClockAr(curMin);
      this.playerPos.set(
        HOUSE_WORLD_BOUNDS.prayerPose.x,
        HOUSE_WORLD_BOUNDS.prayerPose.y,
        HOUSE_WORLD_BOUNDS.prayerPose.z
      );
      this.playerYaw = HOUSE_WORLD_BOUNDS.prayerPose.yaw;
      this.physics.teleportPlayer(this.playerPos.x, this.playerPos.y, this.playerPos.z);
      this.prayerTimer = HOUSE_ROUTINE_CONFIG.prayerDurationSec;
      store.recordPrayerWindow(
        `day_${store.dayNumber}_${prayerWin.id}`,
        HOUSE_ROUTINE_CONFIG.prayerRestoreEnergy
      );
      this.stamina = useGameStore.getState().stamina;
      this.audio.playSuccessTone();
      this.showToast(prayerWin.nameAr, `تقبل الله طاعتك (${clockStr}).`);
      return;
    }

    if (prompt.type === 'house_fridge') {
      this.faceWorldPoint(prompt.worldPosition);
      const open = this.world.house.toggleFridge();
      this.interactionTimer = 0.28;
      this.audio.playDoorTransition();
      this.showToast(
        'الثلاجة',
        open
          ? 'فتحت الثلاجة — يمكنك رؤية اللبن والفطور بالداخل والاقتراب لأخذهما.'
          : 'أغلقت الثلاجة.'
      );
      return;
    }

    if (prompt.type === 'house_fridge_milk') {
      if (this.isCarrying || store.heldKitchenItem !== 'none') {
        this.showToast('المطبخ', 'يدك مشغولة الآن — ضع أو تناول ما تحمله أولاً.');
        return;
      }
      this.faceWorldPoint(prompt.worldPosition);
      if (this.world.house.takeMilkFromFridge()) {
        store.setHeldKitchenItem('milk');
        this.world.house.setHeldItemVisual('milk');
        this.interactionTimer = 0.35;
        this.audio.playUiClick();
        this.showToast('المطبخ', 'أخذت اللبن من الثلاجة. توجه إلى الموقد لوضعه في الحلة وتسخينه.');
      }
      return;
    }

    if (prompt.type === 'house_fridge_bread') {
      if (this.isCarrying || store.heldKitchenItem !== 'none') {
        this.showToast('المطبخ', 'يدك مشغولة الآن — ضع أو تناول ما تحمله أولاً.');
        return;
      }
      this.faceWorldPoint(prompt.worldPosition);
      if (this.world.house.takeBreadFromFridge()) {
        store.setHeldKitchenItem('bread');
        this.world.house.setHeldItemVisual('bread');
        this.interactionTimer = 0.35;
        this.audio.playUiClick();
        this.showToast('المطبخ', 'أخذت صحن الفطور (خبز وتمر). اضغط E لتناوله.');
      }
      return;
    }

    if (prompt.type === 'house_stove_pot') {
      this.faceWorldPoint(prompt.worldPosition);
      const stage = this.world.house.getTeaStage();
      if (store.heldKitchenItem === 'milk' && stage === 'empty') {
        this.world.house.pourMilkIntoPot();
        store.setHeldKitchenItem('none');
        this.world.house.setHeldItemVisual('none');
        this.interactionTimer = 0.45;
        this.audio.playWaterPour();
        this.showToast('الموقد', 'وضعت اللبن في الحلة... جاري التسخين حتى يتصاعد البخار.');
      } else if (stage === 'milk_ready' && store.heldKitchenItem === 'none') {
        this.world.house.brewTeaFromHotMilk();
        store.setHeldKitchenItem('tea_cup');
        this.world.house.setHeldItemVisual('tea_cup');
        this.interactionTimer = 0.45;
        this.audio.playWaterPour();
        this.showToast('تحضير الشاي', 'تم تحضير كوب الشاي باللبن! اضغط E لشربه.');
      } else if (stage === 'heating_milk') {
        this.showToast('الموقد', 'اللبن لا يزال يسخن على النار... انتظر ثوانٍ.');
      } else {
        this.showToast('الموقد', 'افتح الثلاجة وأحضر اللبن أولاً ثم ضعه هنا لتسخينه.');
      }
      return;
    }

    if (prompt.type === 'npc_dialogue') {
      this.talkingTimer = 2.8;
      this.interactionTimer = 0.35;
      this.faceWorldPoint(prompt.worldPosition);
      this.audio.playUiClick();
      store.setNpcDialogueContext(prompt.targetId || prompt.id);
      return;
    }

    if (prompt.type === 'npc_vendor') {
      this.talkingTimer = 3.2;
      this.interactionTimer = 0.4;
      this.faceWorldPoint(prompt.worldPosition);
      store.setNpcDialogueContext(prompt.targetId || 'npc_osman');
      this.audio.playUiClick();
      return;
    }

    if (prompt.type === 'shop_door') {
      this.faceWorldPoint(prompt.worldPosition);
      const open = this.world.shop.toggleDoor();
      store.toggleShopDoorAction(open);
      this.interactionTimer = 0.28;
      this.audio.playDoorTransition();
      this.showToast('بقالة الحاج بابكر', open ? 'فتحت باب الدكان.' : 'أغلقت باب الدكان.');
      return;
    }

    if (prompt.type === 'shop_light_switch') {
      this.faceWorldPoint(prompt.worldPosition);
      const on = this.world.shop.toggleLights();
      store.toggleShopLightsAction(on);
      this.interactionTimer = 0.25;
      this.audio.playUiClick();
      this.showToast('مفتاح الإنارة', on ? 'شغّلت إضاءة الدكان.' : 'أطفأت إضاءة الدكان.');
      return;
    }

    if (prompt.type === 'shop_broom') {
      this.faceWorldPoint(prompt.worldPosition);
      if (store.heldKitchenItem === 'broom') {
        store.setHeldKitchenItem('none');
        this.world.house.setHeldItemVisual('none');
        this.world.shop.returnBroom();
        store.returnBroomAction();
        this.interactionTimer = 0.3;
        this.audio.playUiClick();
        this.showToast('أدوات التنظيف', 'أعدت المقشاشة إلى مكانها في الركن.');
      } else if (!this.isCarrying && store.heldKitchenItem === 'none') {
        if (this.world.shop.takeBroom()) {
          store.setHeldKitchenItem('broom');
          this.world.house.setHeldItemVisual('broom');
          this.interactionTimer = 0.3;
          this.audio.playUiClick();
          this.showToast(
            'أدوات التنظيف',
            'أمسكت المقشاشة بيدك. اكنس أكوام الغبار ثم أعدها إلى مكانها.'
          );
        }
      } else {
        this.showToast('أدوات التنظيف', 'فرّغ يدك أولاً قبل أخذ المقشاشة.');
      }
      return;
    }

    if (prompt.type === 'shop_dust_pile') {
      if (store.heldKitchenItem !== 'broom') {
        this.showToast('تنظيف الأرضية', 'تحتاج لمقشاشة لكنس الغبار! خذها من ركن المحل أولاً.');
        return;
      }
      if (this.sweepingTimer > 0) return;
      this.faceWorldPoint(prompt.worldPosition);
      this.sweepingTimer = 1.25;
      this.pendingSweepPileId = prompt.id;
      this.audio.playBroomSweep();
      return;
    }

    if (prompt.type === 'shop_counter_clean') {
      if (this.isCarrying || (store.heldKitchenItem !== 'none' && store.heldKitchenItem !== 'broom')) {
        this.showToast('نظافة الطاولة', 'فرّغ يدك أولاً لمسح طاولة الكاشير.');
        return;
      }
      this.faceWorldPoint(prompt.worldPosition);
      if (this.world.shop.cleanCounter()) {
        store.cleanShopCounterAction();
        this.interactionTimer = 0.48;
        this.audio.playSuccessTone();
        this.showToast('نظافة الطاولة', 'مسحت طاولة البيع والكاشير وأصبحت نظيفة.');
      }
      return;
    }

    if (prompt.type === 'shop_trash') {
      if (this.isCarrying || store.heldKitchenItem !== 'none') {
        this.showToast('جمع القمامة', 'فرّغ يدك أولاً لجمع كيس القمامة.');
        return;
      }
      this.faceWorldPoint(prompt.worldPosition);
      if (this.world.shop.collectTrashBag(prompt.id)) {
        const { collectedCount, allCollected } = store.collectShopTrashAction();
        this.interactionTimer = 0.42;
        this.audio.playUiClick();
        this.showToast(
          'إخراج القمامة',
          allCollected
            ? 'جمعت وأخرجت جميع أكياس القمامة من الدكان!'
            : `جمعت كيس القمامة (${collectedCount}/${SHOP_WORK_CONFIG.trashBagsCount}).`
        );
      }
      return;
    }

    if (prompt.type === 'shop_loose_item') {
      if (this.isCarrying || store.heldKitchenItem !== 'none') {
        this.showToast('ترتيب البضائع', 'فرّغ يدك أولاً لحمل صندوق البضائع.');
        return;
      }
      this.faceWorldPoint(prompt.worldPosition);
      if (this.world.shop.pickLooseItem(prompt.id)) {
        store.setHeldKitchenItem('shop_item');
        this.world.house.setHeldItemVisual('shop_item');
        this.interactionTimer = 0.32;
        this.audio.playUiClick();
        this.showToast('ترتيب الرفوف', 'حملت صندوق بضائع بيدك. توجه إلى الرف الفارغ واضغط E لرصه.');
      }
      return;
    }

    if (prompt.type === 'shop_shelf') {
      if (store.heldKitchenItem !== 'shop_item') {
        this.showToast('الرفوف', 'التقط صناديق البضائع المبعثرة على الأرض وضعها على هذا الرف.');
        return;
      }
      this.faceWorldPoint(prompt.worldPosition);
      store.setHeldKitchenItem('none');
      this.world.house.setHeldItemVisual('none');
      const { stockedCount, allStocked } = store.stockLooseItemAction();
      this.world.shop.restockShelfItem(stockedCount);
      const nextShopState = useGameStore.getState().shopWork.shopState;
      if (nextShopState) {
        this.world.shop.syncInventoryVisuals(nextShopState);
      }
      this.interactionTimer = 0.35;
      this.audio.playUiClick();
      this.showToast(
        'ترتيب الرفوف',
        allStocked
          ? 'اكتمل ترتيب جميع البضائع على الرفوف بنجاح!'
          : `وضعت البضائع على الرف (${stockedCount}/${SHOP_WORK_CONFIG.looseBoxesCount}).`
      );
      return;
    }

    if (prompt.type === 'shop_fridge') {
      this.faceWorldPoint(prompt.worldPosition);
      this.world.shop.markFridgeChecked();
      store.checkShopFridgeAction();
      this.interactionTimer = 0.45;
      this.audio.playSuccessTone();
      this.showToast('البرادات', 'فحصت تبريد الثلاجات ورتبت المشروبات والألبان بالداخل.');
      return;
    }

    if (prompt.type === 'shop_scale') {
      this.faceWorldPoint(prompt.worldPosition);
      this.world.shop.markScaleChecked();
      store.checkShopScaleAction();
      this.interactionTimer = 0.4;
      this.audio.playSuccessTone();
      this.showToast('الميزان', 'فحصت ميزان البضائع الرقمي وتم تصفيره وجاهزيته للعمل.');
      return;
    }

    if (prompt.type === 'shop_supplier') {
      this.talkingTimer = 2.6;
      this.faceWorldPoint(prompt.worldPosition);
      this.audio.playUiClick();
      store.openShopSupplierModal();
      return;
    }

    if (prompt.type === 'shop_delivery_crate') {
      if (!store.shopWork.supplierInspected) {
        this.showToast('استلام الشحنة', 'راجع فاتورة المورد أبو الفضل أولاً قبل نقل الكراتين.');
        return;
      }
      if (this.isCarrying || store.heldKitchenItem !== 'none') {
        this.showToast('شحنة المورد', 'فرّغ يدك أولاً لحمل كرتونة التموين.');
        return;
      }
      this.faceWorldPoint(prompt.worldPosition);
      if (this.world.shop.pickDeliveryCrate()) {
        store.setHeldKitchenItem('shop_crate');
        this.world.house.setHeldItemVisual('shop_crate');
        this.interactionTimer = 0.35;
        this.audio.playUiClick();
        this.showToast('منطقة الاستلام', 'حملت كرتونة تموين. أدخلها إلى المخزن الخلفي.');
      }
      return;
    }

    if (prompt.type === 'shop_storage_drop') {
      if (store.heldKitchenItem !== 'shop_crate') {
        this.showToast('المخزن الخلفي', 'أحضر كراتين الشحنة من منطقة الاستلام بالخارج لتخزينها هنا.');
        return;
      }
      this.faceWorldPoint(prompt.worldPosition);
      store.setHeldKitchenItem('none');
      this.world.house.setHeldItemVisual('none');
      this.world.shop.dropDeliveryCrateInStorage();
      const { deliveredCount, allDelivered } = store.deliverCrateAction();
      const nextShopState = useGameStore.getState().shopWork.shopState;
      if (nextShopState) {
        this.world.shop.syncInventoryVisuals(nextShopState);
      }
      this.interactionTimer = 0.35;
      this.audio.playSuccessTone();
      this.showToast(
        'المخزن الخلفي',
        allDelivered
          ? `اكتمل تخزين جميع كراتين الشحنة (${deliveredCount}/${store.shopWork.cratesRequiredCount}) بالمخزن!`
          : `خزّنت الكرتونة في المخزن (${deliveredCount}/${store.shopWork.cratesRequiredCount}).`
      );
      return;
    }

    if (prompt.type === 'shop_register') {
      this.faceWorldPoint(prompt.worldPosition);
      if (!store.shopWork.registerPrepared) {
        this.audio.playCashRegisterSound();
        store.prepareShopRegisterAction();
        this.interactionTimer = 0.4;
        this.showToast(
          'صندوق الكاشير',
          `جهّزت درج الصندوق بعهدة المحل (${SHOP_WORK_CONFIG.openingFloatSdg.toLocaleString()} SDG).`
        );
      } else if (!store.shopWork.auditedRegister) {
        this.audio.playUiClick();
        store.openShopRegisterModal();
      } else {
        this.showToast('صندوق الكاشير', 'تم جرد الصندوق ومطابقة حسابات الإغلاق اليومية.');
      }
      return;
    }

    if (prompt.type === 'shop_boss') {
      this.talkingTimer = 2.8;
      this.faceWorldPoint(prompt.worldPosition);
      this.audio.playUiClick();
      store.openShopBossModal();
      return;
    }

    if (prompt.type === 'shop_customer') {
      const curCustomer = this.world.shop.getCurrentCustomer();
      if (curCustomer) {
        store.openCustomerModal(curCustomer);
      }
      return;
    }

    if (prompt.type === 'debt_collector') {
      this.talkingTimer = 2.5;
      this.faceWorldPoint(prompt.worldPosition);
      this.audio.playUiClick();
      store.openDebtModal();
      return;
    }

    if (prompt.type === 'bank_teller') {
      this.talkingTimer = 2.5;
      this.faceWorldPoint(prompt.worldPosition);
      this.audio.playUiClick();
      store.setActiveModal('bankBranch');
      return;
    }

    if (prompt.type === 'bank_atm') {
      this.faceWorldPoint(prompt.worldPosition);
      this.audio.playUiClick();
      store.setActiveModal('bankAtm');
      return;
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const rawDelta = this.clock.getDelta();
    const delta = Math.min(rawDelta, 0.05);
    const elapsed = this.clock.elapsedTime;
    const store = useGameStore.getState();

    const isModalOpen = store.activeModal !== 'none';
    const snap = this.input.consumeSnapshot();
    const drivingExtras = this.input.consumeDrivingExtras();

    if (snap.cameraTogglePressed && !isModalOpen) {
      this.toggleCamera();
    }

    const activeVehicle = this.world.vehicles.controller.getActiveVehicle();

    if (!this.paused && !isModalOpen && this.playerRig) {
      if (snap.lookDeltaX !== 0 || snap.lookDeltaY !== 0) {
        this.cameraSystem.addLookDelta(
          snap.lookDeltaX,
          snap.lookDeltaY,
          this.currentSettings.cameraSensitivity
        );
      }

      if (activeVehicle) {
        // ==================== DRIVING MODE ====================
        if (drivingExtras.headlightsPressed) {
          this.toggleVehicleHeadlights();
        }
        if (drivingExtras.hornPressed) {
          this.honkHorn();
        }

        const driveInput = this.input.getDrivingInput();
        const telemetry = this.world.vehicles.controller.updateActiveVehicle(
          delta,
          driveInput,
          (impactDmg) => {
            this.audio.playCrash(Math.min(1, impactDmg / 15));
            this.health = Math.max(10, this.health - impactDmg * 0.45);
          }
        );

        const isEngineVeh = activeVehicle.spec.modelId !== 'bike_city';
        const speedRatio =
          Math.abs(activeVehicle.speed) / Math.max(1, activeVehicle.spec.physics.maxForwardSpeed);
        this.audio.updateVehicleEngineSound(isEngineVeh, speedRatio, driveInput.throttle);
        this.stamina = Math.min(100, this.stamina + 9.0 * delta);

        const seatTransform = this.world.vehicles.controller.getSeatWorldTransform(activeVehicle);
        this.playerPos.copy(seatTransform.position);
        this.playerYaw = seatTransform.yaw;

        if (this.playerRig.root.parent !== activeVehicle.rig.bodyTiltGroup) {
          this.playerRig.root.parent?.remove(this.playerRig.root);
          activeVehicle.rig.bodyTiltGroup.add(this.playerRig.root);
        }
        this.playerRig.root.position.copy(seatTransform.localOffset);
        this.playerRig.root.rotation.set(0, seatTransform.seatYaw, 0);
        this.playerRig.contactShadow.visible = false;

        const driveCtx = this.playerAnimCtxScratch;
        driveCtx.horizontalSpeed = 0;
        driveCtx.verticalVelocity = 0;
        driveCtx.isGrounded = true;
        driveCtx.turnDeltaYaw = 0;
        driveCtx.isCrouching = false;
        driveCtx.isSitting = true;
        driveCtx.seatPose = seatTransform.sitPose;
        driveCtx.isCarrying = false;
        driveCtx.carryMode = 'none';
        driveCtx.showChestCrate = false;
        driveCtx.isTalking = false;
        driveCtx.isInteracting = false;
        driveCtx.isSleeping = false;
        driveCtx.isWakingUp = false;
        driveCtx.isPraying = false;
        driveCtx.isDoingWudu = false;
        driveCtx.isDrinkingTea = false;
        driveCtx.isSweeping = false;
        driveCtx.transitionState = 'none';
        driveCtx.standingUpTimer = 0;
        driveCtx.lookPitch = this.cameraSystem.getPitch();

        this.animator.update(this.playerRig, delta, driveCtx);

        this.cameraSystem.updateVehicleCamera(
          delta,
          activeVehicle.position,
          activeVehicle.yaw,
          activeVehicle.spec.dimensions.length,
          activeVehicle.spec.dimensions.height,
          activeVehicle.speed,
          this.playerRig,
          this.physics,
          seatTransform.eyeWorld
        );

        if (telemetry) {
          const prev = this.lastTelemetrySent;
          if (
            !prev ||
            prev.vehicleId !== telemetry.vehicleId ||
            prev.speedKmh !== telemetry.speedKmh ||
            prev.gear !== telemetry.gear ||
            prev.fuelPercent !== telemetry.fuelPercent ||
            prev.conditionPercent !== telemetry.conditionPercent ||
            prev.headlightsOn !== telemetry.headlightsOn ||
            prev.seatRole !== telemetry.seatRole
          ) {
            this.lastTelemetrySent = telemetry;
            store.setVehicleTelemetry(telemetry);
          }
        }

        // Check if parked inside a Fuel Station / Repair Bay / Garage Pad while driving
        const servicePrompt = this.interactions.findNearest(activeVehicle.position, false, false);
        const drivingServicePrompt =
          servicePrompt &&
          (servicePrompt.type === 'fuel_pump' ||
            servicePrompt.type === 'repair_bay' ||
            servicePrompt.type === 'garage_terminal')
            ? servicePrompt
            : null;
        if (store.nearbyPrompt?.id !== drivingServicePrompt?.id) {
          store.setNearbyPrompt(drivingServicePrompt);
        }

        if (snap.interactPressed) {
          this.exitCurrentVehicle();
        }

        this.vehicleSyncTimer += delta;
        if (this.vehicleSyncTimer >= 2.0 && activeVehicle.ownedRecordId) {
          this.vehicleSyncTimer = 0;
          store.updateOwnedVehicle(activeVehicle.ownedRecordId, {
            fuel: Math.round(activeVehicle.fuel),
            condition: Math.round(activeVehicle.condition),
          });
        }

        this.rendering.updateSunTarget(activeVehicle.position.x, activeVehicle.position.z);
        const zone = this.world.getZoneNameAt(activeVehicle.position.x, activeVehicle.position.z);
        if (store.currentZoneAr !== zone) {
          store.setCurrentZoneAr(zone);
        }
      } else {
        // ==================== ON-FOOT CHARACTER MODE ====================
        if (this.talkingTimer > 0) this.talkingTimer = Math.max(0, this.talkingTimer - delta);
        if (this.interactionTimer > 0) this.interactionTimer = Math.max(0, this.interactionTimer - delta);
        if (this.standingUpTimer > 0) this.standingUpTimer = Math.max(0, this.standingUpTimer - delta);

        if (this.wakeUpTimer > 0) {
          this.wakeUpTimer = Math.max(0, this.wakeUpTimer - delta);
          const progress = 1 - this.wakeUpTimer / HOUSE_ROUTINE_CONFIG.bedWakeDurationSec;
          const stepT = THREE.MathUtils.clamp((progress - 0.35) / 0.65, 0, 1);
          this.playerPos.x = THREE.MathUtils.lerp(
            HOUSE_WORLD_BOUNDS.sleepPose.x,
            HOUSE_WORLD_BOUNDS.wakeStandPose.x,
            stepT
          );
          this.playerPos.y = THREE.MathUtils.lerp(
            HOUSE_WORLD_BOUNDS.sleepPose.y,
            HOUSE_WORLD_BOUNDS.wakeStandPose.y,
            stepT
          );
          this.playerPos.z = THREE.MathUtils.lerp(
            HOUSE_WORLD_BOUNDS.sleepPose.z,
            HOUSE_WORLD_BOUNDS.wakeStandPose.z,
            stepT
          );
          this.playerYaw =
            HOUSE_WORLD_BOUNDS.sleepPose.yaw +
            shortestAngleDiff(
              HOUSE_WORLD_BOUNDS.sleepPose.yaw,
              HOUSE_WORLD_BOUNDS.wakeStandPose.yaw
            ) *
              stepT;
          if (this.wakeUpTimer <= 0) {
            this.playerPos.set(
              HOUSE_WORLD_BOUNDS.wakeStandPose.x,
              HOUSE_WORLD_BOUNDS.wakeStandPose.y,
              HOUSE_WORLD_BOUNDS.wakeStandPose.z
            );
            this.physics.teleportPlayer(this.playerPos.x, this.playerPos.y, this.playerPos.z);
          }
        }

        if (this.wuduTimer > 0) {
          this.wuduTimer = Math.max(0, this.wuduTimer - delta);
          if (this.wuduTimer <= 0) {
            this.world.house.setWuduStreamActive(false);
          }
        }

        if (this.prayerTimer > 0) {
          this.prayerTimer = Math.max(0, this.prayerTimer - delta);
          if (this.prayerTimer <= 0) {
            this.playerPos.y = HOUSE_WORLD_BOUNDS.wakeStandPose.y;
            this.physics.teleportPlayer(this.playerPos.x, this.playerPos.y, this.playerPos.z);
          }
        }

        if (this.drinkTeaTimer > 0) {
          this.drinkTeaTimer = Math.max(0, this.drinkTeaTimer - delta);
          if (this.drinkTeaTimer <= 0) {
            const consumed: HeldKitchenItem = store.heldKitchenItem;
            if (consumed === 'tea_cup') {
              store.consumeKitchenNutrition({
                thirst: HOUSE_ROUTINE_CONFIG.teaRestoreThirst,
                hunger: HOUSE_ROUTINE_CONFIG.teaRestoreHunger,
                stamina: HOUSE_ROUTINE_CONFIG.teaRestoreEnergy,
              });
              this.showToast('شاي باللبن', 'شربت الشاي الساخن واستعدت نشاطك وارتواءك.');
            } else if (consumed === 'bread') {
              store.consumeKitchenNutrition({
                hunger: HOUSE_ROUTINE_CONFIG.breakfastRestoreHunger,
                thirst: HOUSE_ROUTINE_CONFIG.breakfastRestoreThirst,
                stamina: HOUSE_ROUTINE_CONFIG.breakfastRestoreEnergy,
              });
              this.showToast('الفطور', 'تناولت وجبة الفطور وشعرت بالشبع والطاقة.');
            }
            const refreshed = useGameStore.getState();
            this.hunger = refreshed.hunger;
            this.thirst = refreshed.thirst;
            this.stamina = refreshed.stamina;
            store.setHeldKitchenItem('none');
            this.world.house.setHeldItemVisual('none');
            this.world.house.syncStovePrompt('none');
          }
        }

        if (this.sweepingTimer > 0) {
          this.sweepingTimer = Math.max(0, this.sweepingTimer - delta);
          if (this.sweepingTimer <= 0 && this.pendingSweepPileId) {
            const pileId = this.pendingSweepPileId;
            this.pendingSweepPileId = null;
            if (this.world.shop.sweepDustPile(pileId)) {
              const { sweptCount, allSwept } = store.sweepDustPileAction();
              this.audio.playSuccessTone();
              this.showToast(
                'كنس الغبار',
                allSwept
                  ? 'نظفت جميع أكوام الغبار بنجاح! أعد المقشاشة إلى مكانها في الركن.'
                  : `كنست كومة الغبار (${sweptCount}/${SHOP_WORK_CONFIG.dustPilesCount}).`
              );
            }
          }
        }

        let horizontalSpeed = 0;
        let turnDeltaYaw = 0;

        const isRoutineLocked =
          this.isSleepingOnBed ||
          this.wakeUpTimer > 0 ||
          this.wuduTimer > 0 ||
          this.prayerTimer > 0 ||
          this.drinkTeaTimer > 0 ||
          this.sweepingTimer > 0;

        if (!this.isSitting && this.standingUpTimer <= 0 && !isRoutineLocked) {
          const camYaw = this.cameraSystem.getYaw();
          _forward.set(-Math.sin(camYaw), 0, -Math.cos(camYaw));
          _right.set(Math.cos(camYaw), 0, -Math.sin(camYaw));

          _moveDir
            .set(0, 0, 0)
            .addScaledVector(_forward, snap.moveY)
            .addScaledVector(_right, snap.moveX);

          this.audio.updateVehicleEngineSound(false, 0, 0);

          const inputMag = Math.min(1, _moveDir.length());
          const hasMoveInput = inputMag > 0.05;

          if (this.staminaExhausted && this.stamina >= 15) {
            this.staminaExhausted = false;
          }
          const isCarryingAny = this.isCarrying || store.heldKitchenItem !== 'none';
          const wantsSprint =
            snap.sprint &&
            !snap.crouchToggled &&
            !isCarryingAny &&
            hasMoveInput &&
            !this.staminaExhausted &&
            this.stamina > 0.5;

          if (wantsSprint) {
            this.sprintDuration += delta;
          } else {
            this.sprintDuration = 0;
          }

          let targetSpeed = 0;
          if (hasMoveInput) {
            _moveDir.normalize();
            this.currentMoveDir.lerp(_moveDir, Math.min(1, delta * 14)).normalize();

            let maxSpeed = 2.85;
            if (isCarryingAny) maxSpeed = 2.3;
            else if (snap.crouchToggled) maxSpeed = 1.9;
            else if (wantsSprint) {
              const sprintBoost = THREE.MathUtils.clamp((this.sprintDuration - 0.6) / 1.1, 0, 1);
              maxSpeed = 6.6 + sprintBoost * 2.0;
            }
            targetSpeed = maxSpeed * Math.min(1, inputMag * 1.05);

            const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
            const diff = shortestAngleDiff(this.playerYaw, targetYaw);
            this.playerYaw += diff * Math.min(1, delta * 11);
          } else if (this.cameraSystem.getMode() === 'first_person') {
            const fpYaw = camYaw + Math.PI;
            const diff = shortestAngleDiff(this.playerYaw, fpYaw);
            turnDeltaYaw = diff;
            this.playerYaw += diff * Math.min(1, delta * 16);
          }

          const accelLambda = targetSpeed > this.currentMoveSpeed ? 11.5 : 19.5;
          this.currentMoveSpeed = THREE.MathUtils.damp(
            this.currentMoveSpeed,
            targetSpeed,
            accelLambda,
            delta
          );
          if (!hasMoveInput && this.currentMoveSpeed < 0.08) {
            this.currentMoveSpeed = 0;
          }
          horizontalSpeed = this.currentMoveSpeed;

          if (wantsSprint && horizontalSpeed > 3.8) {
            this.stamina = Math.max(0, this.stamina - 9.5 * delta);
            if (this.stamina <= 0.5) {
              this.staminaExhausted = true;
            }
          } else {
            const maxRegenCap = this.hunger < 15 || this.thirst < 15 ? 65 : 100;
            const regenRate = hasMoveInput ? 8.0 : 14.5;
            this.stamina = Math.min(maxRegenCap, this.stamina + regenRate * delta);
          }

          if (snap.jumpPressed && this.isGrounded && !snap.crouchToggled && !isCarryingAny) {
            this.verticalVelocity = 6.8;
            this.isGrounded = false;
            this.stamina = Math.max(0, this.stamina - 4);
            this.audio.playJump();
          } else if (this.isGrounded) {
            this.verticalVelocity = -Math.min(1.5, 18.5 * delta);
          } else {
            this.verticalVelocity -= 18.5 * delta;
          }

          const desiredDelta = {
            x: this.currentMoveDir.x * horizontalSpeed * delta,
            y: this.verticalVelocity * delta,
            z: this.currentMoveDir.z * horizontalSpeed * delta,
          };

          const resolved = this.physics.moveCharacter(this.playerPos, desiredDelta);
          this.playerPos.set(resolved.x, resolved.y, resolved.z);
          this.isGrounded = resolved.grounded;
          if (this.isGrounded && this.verticalVelocity < 0) {
            this.verticalVelocity = 0;
          }

          this.audio.updateFootstepCadence(
            delta,
            horizontalSpeed > 0.35,
            horizontalSpeed > 4.2,
            this.isGrounded
          );
        } else {
          this.currentMoveSpeed = 0;
        }

        // Gentle survival vitals decay while awake in world
        if (!this.isSleepingOnBed) {
          this.hunger = Math.max(0, this.hunger - delta * 0.075);
          this.thirst = Math.max(0, this.thirst - delta * 0.105);
        }

        // Proximity interactables + contextual house wake-up / drink / eat / vehicles
        let prompt: InteractablePrompt | null = null;
        if (this.isSleepingOnBed) {
          if (store.nearbyPrompt?.id === 'action_wake_up') {
            prompt = store.nearbyPrompt;
          } else {
            prompt = {
              id: 'action_wake_up',
              type: 'house_bed',
              labelAr: 'السرير القديم (عنقريب)',
              actionLabelAr: 'النهوض من السرير',
              worldPosition: this.playerPos.clone(),
            };
          }
        } else if (isRoutineLocked) {
          prompt = null;
        } else {
          prompt = this.interactions.findNearest(
            this.playerPos,
            this.isSitting,
            this.isCarrying,
            this.world.carryables.getActiveCarryDropPrompt()
          );
        }

        const heldNow = store.heldKitchenItem;
        if (
          !isRoutineLocked &&
          !this.isSitting &&
          !this.isCarrying &&
          (heldNow === 'tea_cup' || heldNow === 'bread') &&
          (!prompt || prompt.type === 'house_stove_pot' || prompt.type === 'house_fridge')
        ) {
          const expectedAction = heldNow === 'tea_cup' ? 'شرب الشاي' : 'تناول الفطور';
          if (
            store.nearbyPrompt?.id === 'action_consume_held' &&
            store.nearbyPrompt.actionLabelAr === expectedAction
          ) {
            prompt = store.nearbyPrompt;
          } else {
            prompt = {
              id: 'action_consume_held',
              type: 'house_drink_tea',
              labelAr: heldNow === 'tea_cup' ? 'كوب الشاي باللبن' : 'فطور (خبز وتمر)',
              actionLabelAr: expectedAction,
              worldPosition: this.playerPos.clone(),
            };
          }
        }

        if (!isRoutineLocked && !this.isSitting && !this.isCarrying) {
          const nearVeh = this.world.vehicles.controller.findNearestEnterable(this.playerPos);
          const nearTraffic = this.world.vehicles.traffic.findNearestAgent(this.playerPos);

          if (store.nearbyVehicleId !== (nearVeh?.id ?? null)) {
            store.setVehicleIds(null, nearVeh?.id ?? null);
          }

          if (nearVeh) {
            const distVeh = Math.hypot(
              nearVeh.position.x - this.playerPos.x,
              nearVeh.position.z - this.playerPos.z
            );
            const distStatic = prompt
              ? Math.hypot(
                  prompt.worldPosition.x - this.playerPos.x,
                  prompt.worldPosition.z - this.playerPos.z
                )
              : Infinity;

            if (distVeh <= distStatic) {
              const vehPromptId = `veh_prompt_${nearVeh.id}`;
              if (store.nearbyPrompt?.id === vehPromptId) {
                prompt = store.nearbyPrompt;
              } else {
                prompt = {
                  id: vehPromptId,
                  type: 'vehicle',
                  labelAr: `${nearVeh.spec.nameAr} · ${nearVeh.plateNumber}`,
                  actionLabelAr: 'خيارات المركبة',
                  worldPosition: nearVeh.position.clone(),
                  vehicleId: nearVeh.id,
                  vehicleCapabilities: {
                    hasPassengerSeat: nearVeh.spec.seats.some((s) => s.role === 'passenger'),
                  },
                };
              }
            }
          } else if (nearTraffic && !prompt) {
            const trafficHasPass =
              nearTraffic.modelId !== 'raksha_cargo' && nearTraffic.modelId !== 'bike_city';
            const trafficPromptId = `traffic_prompt_${nearTraffic.id}`;
            if (store.nearbyPrompt?.id === trafficPromptId) {
              prompt = store.nearbyPrompt;
            } else {
              prompt = {
                id: trafficPromptId,
                type: 'vehicle',
                labelAr: `${nearTraffic.nameAr} (طريق عام)`,
                actionLabelAr: 'خيارات المركبة',
                worldPosition: nearTraffic.position.clone(),
                vehicleId: `traffic_${nearTraffic.id}`,
                vehicleCapabilities: {
                  hasPassengerSeat: trafficHasPass,
                },
              };
            }
          }
        }

        if (
          store.nearbyPrompt?.id !== prompt?.id ||
          store.nearbyPrompt?.actionLabelAr !== prompt?.actionLabelAr
        ) {
          store.setNearbyPrompt(prompt);
        }

        if (snap.interactPressed) {
          this.handleInteractAction(prompt);
        }

        this.playerRig.root.position.copy(this.playerPos);
        this.playerRig.root.rotation.y = this.playerYaw;
        this.playerRig.contactShadow.position.y = this.playerPos.y > 0.01 ? 0.005 : 0.016;

        const showChestCrate = this.isCarrying || heldNow === 'shop_crate';
        const carryMode = showChestCrate
          ? 'two_hand'
          : heldNow !== 'none'
            ? 'right_hand'
            : 'none';

        const footCtx = this.playerAnimCtxScratch;
        footCtx.horizontalSpeed = horizontalSpeed;
        footCtx.verticalVelocity = this.verticalVelocity;
        footCtx.isGrounded = this.isGrounded;
        footCtx.turnDeltaYaw = turnDeltaYaw;
        footCtx.isCrouching = snap.crouchToggled;
        footCtx.isSitting = this.isSitting;
        footCtx.seatPose = undefined;
        footCtx.isCarrying = carryMode !== 'none';
        footCtx.carryMode = carryMode;
        footCtx.showChestCrate = showChestCrate;
        footCtx.isTalking = this.talkingTimer > 0;
        footCtx.isInteracting = this.interactionTimer > 0;
        footCtx.isSleeping = this.isSleepingOnBed;
        footCtx.isWakingUp = this.wakeUpTimer > 0;
        footCtx.isPraying = this.prayerTimer > 0;
        footCtx.isDoingWudu = this.wuduTimer > 0;
        footCtx.isDrinkingTea = this.drinkTeaTimer > 0;
        footCtx.isSweeping = this.sweepingTimer > 0;
        footCtx.transitionState = 'none';
        footCtx.standingUpTimer = this.standingUpTimer;
        footCtx.lookPitch = this.cameraSystem.getPitch();

        const animState = this.animator.update(this.playerRig, delta, footCtx);

        if (store.animationState !== animState) {
          store.setAnimationState(animState);
        }

        this.cameraSystem.update(
          delta,
          this.playerPos,
          this.playerRig,
          this.physics,
          horizontalSpeed,
          snap.crouchToggled,
          this.isSitting || this.prayerTimer > 0,
          this.playerYaw,
          snap.moveY,
          this.isSleepingOnBed,
          snap.moveX
        );

        this.rendering.updateSunTarget(this.playerPos.x, this.playerPos.z);

        const zDx = this.playerPos.x - this.lastZoneX;
        const zDz = this.playerPos.z - this.lastZoneZ;
        if (zDx * zDx + zDz * zDz > 0.25) {
          this.lastZoneX = this.playerPos.x;
          this.lastZoneZ = this.playerPos.z;
          const zone = this.world.getZoneNameAt(this.playerPos.x, this.playerPos.z);
          if (store.currentZoneAr !== zone) {
            store.setCurrentZoneAr(zone);
          }
        }
      }
    }

    // Update world NPCs, traffic, and dynamic obstacle colliders
    const trackingPos = activeVehicle ? activeVehicle.position : this.playerPos;
    const worldDt = pausedOrIdleDelta(this.paused || isModalOpen, delta);
    this.world.update(elapsed, worldDt, trackingPos);

    // Sync 3D customer release & shelf visuals immediately when a customer decision or stock change occurs
    if (store.lastCustomerHandledNonce !== this.lastHandledCustomerNonce) {
      this.lastHandledCustomerNonce = store.lastCustomerHandledNonce;
      this.world.shop.releaseCurrentCustomer();
      if (store.shopWork.shopState) {
        this.world.shop.syncInventoryVisuals(store.shopWork.shopState);
      }
      this.audio.playCashRegisterSound();
    }
    if (store.shopWork.shopStockUnits !== this.lastSyncedShopStockUnits) {
      this.lastSyncedShopStockUnits = store.shopWork.shopStockUnits;
      if (store.shopWork.shopState) {
        this.world.shop.syncInventoryVisuals(store.shopWork.shopState);
      }
    }

    if (worldDt > 0 && store.shopWork.shopDoorOpen && store.shopWork.shopLightsOn) {
      const nearShop =
        this.playerPos.x >= SOUQ_SHOP_BOUNDS.minX - 4 &&
        this.playerPos.x <= SOUQ_SHOP_BOUNDS.maxX + 4 &&
        this.playerPos.z >= SOUQ_SHOP_BOUNDS.minZ - 5 &&
        this.playerPos.z <= SOUQ_SHOP_BOUNDS.maxZ + 4;
      if (nearShop) {
        store.advanceShopShiftTime(worldDt * 0.5);
      }

      if (
        nearShop &&
        store.shopWork.registerPrepared &&
        !isModalOpen &&
        this.world.shop.getQueueCount() < 3
      ) {
        this.shopCustomerSpawnTimer += worldDt;
        const spawnIntervalSec = this.world.shop.getQueueCount() === 0 ? 4.5 : 15.0;
        if (this.shopCustomerSpawnTimer >= spawnIntervalSec) {
          this.shopCustomerSpawnTimer = 0;
          const regularPool = SHOP_CUSTOMERS.filter((c) => !c.isThief);
          const allowThief = store.shopWork.customersServed >= 2 && Math.random() < 0.14;
          const candidate = allowThief
            ? SHOP_CUSTOMERS.find((c) => c.isThief) ?? regularPool[0]
            : regularPool[this.shopCustomerCursor % regularPool.length];
          if (candidate) {
            this.shopCustomerCursor += 1;
            this.world.shop.enqueueCustomer(candidate);
          }
        }
      }
    }

    this.updateRemoteAvatars(delta);

    const gameMin = Math.floor(this.world.buildings.npcAi.getGameTimeMinutes());
    if (gameMin !== this.lastSyncedGameMinute) {
      if (this.lastSyncedGameMinute >= 0 && gameMin < this.lastSyncedGameMinute && this.lastSyncedGameMinute - gameMin > 600) {
        store.advanceWorldDay(gameMin);
        this.world.house.restockFridgeDaily();
        this.world.shop.resetDailyTasks();
      }
      this.lastSyncedGameMinute = gameMin;
      store.setGameTimeMinutes(gameMin);

      const curDay = useGameStore.getState().dayNumber;
      const totalWorldMin = (curDay - 1) * 1440 + gameMin;
      const clockEvent = store.checkGameClockEvents(totalWorldMin, formatGameClockAr(gameMin));
      if (clockEvent?.acceptedApp) {
        this.audio.playPhoneNotification();
        this.showToast(
          'رسالة على الهاتف',
          clockEvent.acceptedApp.resultMessageAr || 'تم قبولك في الوظيفة!',
          5500
        );
      }

      const arrivals = store.processShopSupplierArrivalsAction(curDay, gameMin);
      if (arrivals.newlyArrivedOrders.length > 0) {
        this.audio.playPhoneNotification();
        this.showToast(
          'منطقة الاستلام بالمورد',
          'وصلت شحنة التوريد الجديدة من أبو الفضل! راجع المورد لتأكيد استلامها وإدخالها للمخزن.',
          5500
        );
      }
    }
    this.rendering.updateTimeOfDay(
      this.world.buildings.npcAi.getGameTimeMinutes(),
      this.isPlayerInsideBuilding(trackingPos),
      this.cameraSystem.camera.position,
      elapsed
    );

    this.rendering.render(this.cameraSystem.camera, delta);

    this.vitalsSyncTimer += delta;
    if (this.vitalsSyncTimer >= 0.14) {
      this.vitalsSyncTimer = 0;
      if (
        Math.round(this.health) !== store.health ||
        Math.round(this.stamina) !== store.stamina
      ) {
        store.setVitals(this.health, this.stamina);
      }
      if (
        Math.round(this.hunger) !== store.hunger ||
        Math.round(this.thirst) !== store.thirst
      ) {
        store.setExtendedVitals(this.hunger, this.thirst);
      }
    }

    this.metricsTimer += delta;
    if (this.metricsTimer >= 0.45) {
      this.metricsTimer = 0;
      const chunks = this.world.getChunkCounts();
      store.setPerformance(this.rendering.getPerformanceMetrics(chunks.loaded, chunks.total));
    }

    // Auto-save every 10 seconds only when player/world state has meaningfully changed
    this.autoSaveTimer += delta;
    if (this.autoSaveTimer >= 10.0) {
      this.autoSaveTimer = 0;
      const last = this.lastAutoSaveState;
      const dxSave = this.playerPos.x - last.x;
      const dzSave = this.playerPos.z - last.z;
      const moved = Number.isNaN(last.x) || dxSave * dxSave + dzSave * dzSave > 0.12;
      const curVehId = activeVehicle?.id ?? null;
      const dirty =
        moved ||
        Math.abs(this.playerYaw - last.yaw) > 0.2 ||
        Math.abs(gameMin - last.timeMin) >= 10 ||
        store.dayNumber !== last.day ||
        Math.abs(Math.round(this.hunger) - last.hunger) >= 2 ||
        Math.abs(Math.round(this.thirst) - last.thirst) >= 2 ||
        Math.abs(Math.round(this.stamina) - last.stamina) >= 3 ||
        curVehId !== last.activeVehId ||
        (store.activePlayer?.money ?? -1) !== last.money ||
        store.shopWork.activeTask !== last.activeTask;
      if (dirty) {
        this.flushSaveNow({ isAutoSave: true });
      }
    }

    this.networkTimer += delta;
    if (this.networkTimer >= 0.15) {
      this.networkTimer = 0;
      this.multiplayer.broadcastState({
        playerId: this.playerId,
        displayName: this.displayName,
        clothingColor: store.activePlayer?.character.outfit.topColor,
        position: { x: this.playerPos.x, y: this.playerPos.y, z: this.playerPos.z },
        yaw: this.playerYaw,
        animation: store.animationState,
        timestamp: Date.now(),
      });
    }

    if (this.rendering.isSoftwareGl) {
      this.loopId = this.rendering.scheduleNextSoftwareFrame(this.tick);
    } else {
      this.loopId = requestAnimationFrame(this.tick);
    }
  };

  private handleRemotePlayerPacket(packet: {
    playerId: string;
    displayName: string;
    clothingColor?: string;
    position: { x: number; y: number; z: number };
    yaw: number;
    animation: string;
  }): void {
    let avatar = this.remoteAvatars.get(packet.playerId);
    if (!avatar) {
      const shirtColor = packet.clothingColor || '#2563eb';
      const rig = this.characterBuilder.buildSync(
        {
          id: packet.playerId,
          appearance: {
            gender: 'male',
            skinTone: '#8d5524',
            faceShape: 'oval',
            hairStyle: 'short_fade',
            hairColor: '#171412',
            beardStyle: 'none',
            eyebrowStyle: 'natural',
            facialDetail: 'none',
            heightMeters: 1.8,
          },
          outfit: {
            top: 'casual_shirt',
            topColor: shirtColor,
            bottom: 'traditional_sirwal',
            bottomColor: '#1e293b',
            footwear: 'urban_sneakers',
            footwearColor: '#1c1917',
            headwear: 'none',
            headwearColor: '#f5efe2',
            accessory: 'none',
          },
          createdAt: new Date().toISOString(),
        },
        {
          name: packet.displayName || 'لاعب',
          assetId: `remote_${packet.playerId}`,
          title: packet.displayName || 'لاعب',
          glbUrl: 'procedural://sudan_humanoid',
          thumbnailUrl: '',
          hairStyle: 'قصير',
          hairColor: '#171412',
          skinColor: '#8d5524',
          mustacheStyle: 'بدون',
          clothingStyle: 'قميص',
          clothingColor: shirtColor,
          pantsStyle: 'قماش',
          shoesStyle: 'كوتشي',
          heightScale: 1.0,
          bulkScale: 1.0,
        }
      );
      const animator = new AnimationStateMachine();

      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 64;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = 'rgba(20,17,14,0.85)';
        ctx.fillRect(10, 10, 236, 44);
        ctx.strokeStyle = '#c88a36';
        ctx.lineWidth = 3;
        ctx.strokeRect(10, 10, 236, 44);
        ctx.fillStyle = '#faf6ee';
        ctx.font = 'bold 24px Cairo, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(packet.displayName || 'لاعب', 128, 33, 210);
      }
      const nametagTex = new THREE.CanvasTexture(canvas);
      nametagTex.colorSpace = THREE.SRGBColorSpace;
      const nametag = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: nametagTex, transparent: true, depthWrite: false })
      );
      nametag.position.set(0, 2.04, 0);
      nametag.scale.set(1.5, 0.38, 1);
      rig.root.add(nametag);

      rig.root.position.set(packet.position.x, packet.position.y, packet.position.z);
      rig.root.rotation.y = packet.yaw;
      this.rendering.scene.add(rig.root);

      avatar = {
        rig,
        animator,
        nametag,
        nametagTex,
        targetPos: new THREE.Vector3(packet.position.x, packet.position.y, packet.position.z),
        targetYaw: packet.yaw,
        anim: packet.animation,
      };
      this.remoteAvatars.set(packet.playerId, avatar);
      useGameStore.getState().setMultiplayerInfo({ remotePlayersCount: this.remoteAvatars.size });
    } else {
      avatar.targetPos.set(packet.position.x, packet.position.y, packet.position.z);
      avatar.targetYaw = packet.yaw;
      avatar.anim = packet.animation;
    }
  }

  private removeRemotePlayer(playerId: string): void {
    const avatar = this.remoteAvatars.get(playerId);
    if (!avatar) return;
    this.rendering.scene.remove(avatar.rig.root);
    avatar.nametagTex.dispose();
    (avatar.nametag.material as THREE.Material).dispose();
    avatar.rig.dispose?.();
    this.remoteAvatars.delete(playerId);
    useGameStore.getState().setMultiplayerInfo({ remotePlayersCount: this.remoteAvatars.size });
  }

  private updateRemoteAvatars(delta: number): void {
    for (const av of this.remoteAvatars.values()) {
      av.rig.root.position.lerp(av.targetPos, Math.min(1, delta * 10));
      const diff = shortestAngleDiff(av.rig.root.rotation.y, av.targetYaw);
      av.rig.root.rotation.y += diff * Math.min(1, delta * 10);

      const speed =
        av.anim === 'Running' ? 5.6 : av.anim === 'Walking' ? 2.8 : 0;
      av.animator.update(av.rig, delta, {
        horizontalSpeed: speed,
        verticalVelocity: 0,
        isGrounded: av.anim !== 'Jumping',
        turnDeltaYaw: 0,
        isCrouching: av.anim === 'Crouching',
        isSitting: av.anim === 'Sitting',
        isCarrying: av.anim === 'CarryingObjects',
        isTalking: av.anim === 'Talking',
        isInteracting: av.anim === 'Interaction',
        transitionState: 'none',
        standingUpTimer: 0,
        lookPitch: 0,
      });
    }
  }

  public dispose(): void {
    if (!this.disposed) {
      try {
        this.flushSaveNow();
      } catch {
        // ignore save error on teardown
      }
    }
    this.disposed = true;
    window.clearTimeout(this.toastClearTimeout);
    cancelAnimationFrame(this.loopId);
    clearTimeout(this.loopId);
    window.removeEventListener('resize', this.handleResize);
    this.playerRig?.dispose?.();
    this.playerRig = null;
    for (const av of this.remoteAvatars.values()) {
      this.rendering.scene.remove(av.rig.root);
      av.nametagTex.dispose();
      (av.nametag.material as THREE.Material).dispose();
      av.rig.dispose?.();
    }
    this.remoteAvatars.clear();
    this.input.dispose();
    this.multiplayer.dispose();
    this.audio.dispose();
    this.world.dispose();
    this.physics.dispose();
    this.assets.disposeAll();
    this.rendering.dispose();
  }
}

function pausedOrIdleDelta(isPaused: boolean, delta: number): number {
  return isPaused ? 0 : delta;
}
