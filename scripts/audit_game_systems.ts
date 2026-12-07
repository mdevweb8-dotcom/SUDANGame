/**
 * Automated Verification Audit for Sudan Life RP (100% Local & Open-World Khartoum):
 * 1. PhysicsSystem solid AABB colliders, sub-stepping & stationary overlap resolution
 * 2. VehicleController swept multi-circle hull collisions, acceleration, steering & drift
 * 3. WorldSystem local open-world Khartoum colliders (zero buildings/furniture)
 * 4. SaveSystem & Zustand store persistence without obsolete jobs/buildings
 */

import * as THREE from 'three';
import { PhysicsSystem } from '../src/engine/physics/PhysicsSystem';
import { InteractionSystem } from '../src/engine/world/InteractionSystem';
import { VehicleController } from '../src/engine/vehicle/VehicleController';
import { VEHICLE_CATALOG } from '../src/data/vehicleCatalog';
import { useGameStore } from '../src/state/gameStore';
import { SaveSystem } from '../src/engine/save/SaveSystem';
import { formatGameClockAr } from '../src/engine/world/NpcAiSystem';
import { SudaneseHouseBuilder } from '../src/engine/world/SudaneseHouseBuilder';
import { SouqShopBuilder, SOUQ_SHOP_BOUNDS } from '../src/engine/world/SouqShopBuilder';
import {
  GAME_START_DEFAULTS,
  HOUSE_ROUTINE_CONFIG,
  getPrayerWindowFromMinutes,
  SHOP_WORK_CONFIG,
  SHOP_CUSTOMERS,
} from '../src/data/economyCatalog';

const memoryStorage = new Map<string, string>();
const storageShim: Storage = {
  get length() {
    return memoryStorage.size;
  },
  clear() {
    memoryStorage.clear();
  },
  getItem(k: string) {
    return memoryStorage.get(k) ?? null;
  },
  key(i: number) {
    return Array.from(memoryStorage.keys())[i] ?? null;
  },
  removeItem(k: string) {
    memoryStorage.delete(k);
  },
  setItem(k: string, v: string) {
    memoryStorage.set(k, String(v));
  },
};

Object.defineProperty(globalThis, 'localStorage', { value: storageShim, configurable: true });

const fakeCtx = {
  clearRect() {},
  fillRect() {},
  strokeRect() {},
  beginPath() {},
  closePath() {},
  moveTo() {},
  lineTo() {},
  quadraticCurveTo() {},
  bezierCurveTo() {},
  arc() {},
  ellipse() {},
  roundRect() {},
  fill() {},
  stroke() {},
  fillText() {},
  measureText: () => ({ width: 80 }),
  createLinearGradient: () => ({ addColorStop() {} }),
  createRadialGradient: () => ({ addColorStop() {} }),
  drawImage() {},
  save() {},
  restore() {},
  translate() {},
  rotate() {},
  scale() {},
  font: '',
  fillStyle: '',
  strokeStyle: '',
  lineWidth: 1,
  textAlign: 'center',
  textBaseline: 'middle',
  direction: 'rtl',
};

const docShim = {
  activeElement: null as unknown,
  visibilityState: 'visible',
  createElement() {
    return {
      width: 256,
      height: 256,
      tabIndex: 0,
      style: {},
      getContext: () => fakeCtx,
      addEventListener() {},
      removeEventListener() {},
      focus() {},
      toDataURL: () => 'data:image/png;base64,test',
    };
  },
  createElementNS(_ns: string, _tag: string) {
    return this.createElement();
  },
  addEventListener() {},
  removeEventListener() {},
};

Object.defineProperty(globalThis, 'document', { value: docShim, configurable: true });

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

async function runAudit(): Promise<void> {
  // 1. Physics solid collision & stationary push-out
  const physics = new PhysicsSystem();
  physics.addStaticBox({
    id: 'test_pillar',
    minX: 4,
    maxX: 5,
    minY: 0,
    maxY: 4,
    minZ: -1,
    maxZ: 1,
  });

  const pos = { x: 3.2, y: 0, z: 0 };
  // Attempt fast lunge right through the 1m pillar (dx = 4.0m) -> sub-stepping must block it before x=4
  const moveRes = physics.moveCharacter(pos, { x: 4.0, y: 0, z: 0 });
  assert(
    moveRes.x <= 4.0 - 0.35,
    `Player tunnelled through pillar: x=${moveRes.x}`
  );

  // Stationary player gets pushed by dynamic NPC/traffic obstacle
  physics.setDynamicObstacles([{ id: 'dyn_car', x: 3.35, z: 0, radius: 0.9, maxY: 1.8 }]);
  const idlePush = physics.moveCharacter(pos, { x: 0, y: 0, z: 0 });
  assert(
    idlePush.x < pos.x,
    `Stationary player was not pushed by overlapping dynamic obstacle: before=${pos.x}, after=${idlePush.x}`
  );

  // 2. Vehicle controller & swept multi-circle hull collisions
  const vc = new VehicleController(physics);
  const car = vc.spawnWorldVehicle({
    id: 'audit_amjad',
    modelId: 'amjad_van',
    x: 0,
    z: 0,
    yaw: Math.PI / 2,
  });
  vc.enterVehicle(car.id, 'driver');

  // Accelerate toward pillar at x=4..5
  for (let i = 0; i < 45; i++) {
    vc.updateActiveVehicle(1 / 30, {
      throttle: 1,
      brake: 0,
      reverse: false,
      steer: 0,
      handbrake: false,
    });
  }
  assert(car.position.x < 3.6, `Vehicle passed through solid pillar! x=${car.position.x}`);

  // 3. InteractionSystem clean open-world prompt
  const interactions = new InteractionSystem();
  interactions.register({
    id: 'fuel_test',
    type: 'fuel_pump',
    labelAr: 'مضخة وقود النيل',
    actionLabelAr: 'تعبئة وقود',
    position: new THREE.Vector3(35, 0, 4),
    radius: 3.5,
  });
  const prompt = interactions.findNearest(new THREE.Vector3(34, 0, 4), false, false);
  assert(prompt?.type === 'fuel_pump', 'Fuel pump prompt should resolve cleanly');

  // 4. Economy & Store Integrity (no jobs/buildings/external URLs)
  assert(VEHICLE_CATALOG.length >= 6, 'Expected at least 6 local procedural vehicles');
  useGameStore.getState().setScreen('playing');
  useGameStore.getState().setGameTimeMinutes(21 * 60 + 15);
  assert(
    formatGameClockAr(useGameStore.getState().gameTimeMinutes) === '21:15',
    'Clock formatting mismatch'
  );

  // 5. Local Procedural VehicleBuilder check across all catalog vehicles
  const { VehicleBuilder } = await import('../src/engine/vehicle/VehicleBuilder');
  for (const spec of VEHICLE_CATALOG) {
    const rig = VehicleBuilder.build(spec, '#2563eb', '#1e293b');
    assert(rig.root.children.length > 0, `Vehicle ${spec.modelId} built empty mesh`);
    assert(rig.wheelSpinMeshes.length >= 2, `Vehicle ${spec.modelId} missing wheels`);
  }

  // 6. SaveSystem round-trip & migration
  SaveSystem.registerAccount('audit_user', '123456');
  const created = SaveSystem.createUniqueCharacterFromPoly(
    {
      assetId: 'audit_char',
      title: 'مواطن تدقيق',
      glbUrl: 'procedural://sudan_humanoid',
      thumbnailUrl: '',
      name: 'مواطن تدقيق',
      hairStyle: 'طاقية',
      hairColor: '#191411',
      skinColor: '#7a4b2a',
      mustacheStyle: 'بدون',
      clothingStyle: 'جلابية',
      clothingColor: '#f4efe6',
      pantsStyle: 'جلابية',
      shoesStyle: 'سفنجة',
      heightScale: 1,
      bulkScale: 1,
    },
    'audit_user'
  );
  const savedOk = SaveSystem.savePlayer(created);
  assert(savedOk, 'SaveSystem failed to save player');
  const loadedPlayers = SaveSystem.getAllPlayers();
  assert(
    loadedPlayers.length >= 1 &&
      loadedPlayers[0].money === GAME_START_DEFAULTS.startingMoney &&
      loadedPlayers[0].debt === GAME_START_DEFAULTS.startingDebt &&
      loadedPlayers[0].jobTitle === GAME_START_DEFAULTS.startingJobTitle &&
      loadedPlayers[0].housingTitle === GAME_START_DEFAULTS.startingHousingTitle &&
      loadedPlayers[0].inventory.length === 2,
    'SaveSystem load mismatch for Part 1 starting state'
  );

  // 7. Part 1 Sudanese House: Doorway collider toggle, Fridge -> Milk -> Stove -> Tea flow & Prayer clock
  const housePhysics = new PhysicsSystem();
  const houseInteractions = new InteractionSystem();
  const house = new SudaneseHouseBuilder(housePhysics, houseInteractions, false);
  house.build();

  // Closed door blocks movement through (-16, 70)
  const blockedDoor = housePhysics.moveCharacter({ x: -16, y: 0, z: 69.2 }, { x: 0, y: 0, z: 1.8 });
  assert(blockedDoor.z < 70.0, `Closed house door did not block passage: z=${blockedDoor.z}`);

  // Opening door removes collider so player walks right inside
  assert(house.toggleDoor() === true, 'House door failed to open');
  const openDoor = housePhysics.moveCharacter({ x: -16, y: 0, z: 69.2 }, { x: 0, y: 0, z: 1.8 });
  assert(openDoor.z > 70.2, `Open house door still blocked passage: z=${openDoor.z}`);

  // Fridge closed hides milk; open fridge reveals milk & bread -> pot heating -> brew tea
  assert(house.takeMilkFromFridge() === false, 'Should not take milk while fridge closed');
  assert(house.toggleFridge() === true, 'Fridge failed to open');
  const milkNear = houseInteractions.findNearest(new THREE.Vector3(-11.75, 0, 78.68), false, false);
  assert(milkNear?.id === 'house_fridge_milk' || milkNear?.id === 'house_fridge', 'Fridge interior interactable missing');
  assert(house.takeMilkFromFridge() === true, 'Failed to take milk from open fridge');
  assert(house.pourMilkIntoPot() === true, 'Failed to pour milk into pot');
  assert(house.getTeaStage() === 'heating_milk', 'Pot should enter heating_milk stage');
  for (let s = 0; s < 80; s++) {
    house.update(0.05, s * 0.05, false, HOUSE_ROUTINE_CONFIG.milkHeatDurationSec);
  }
  assert(house.getTeaStage() === 'milk_ready', 'Milk did not finish heating');
  assert(house.brewTeaFromHotMilk() === true, 'Failed to brew tea from hot milk');

  // Prayer linked to world clock
  assert(getPrayerWindowFromMinutes(390).id === 'fajr', '06:30 prayer window mismatch');
  assert(getPrayerWindowFromMinutes(780).id === 'dhuhr', '13:00 prayer window mismatch');

  // 8. Part 1 Phone App: Apply for عامل دكان and verify exact 2-game-hour (120 min) clock resolution
  useGameStore.getState().selectCharacterForPlay(loadedPlayers[0].playerId);
  const appRes = useGameStore.getState().applyForDailyJob('shop_worker', 390, '06:30');
  assert(appRes.ok && appRes.app?.resolveAtTotalMinutes === 510, 'Job application resolve time should be +120 game minutes');
  assert(useGameStore.getState().checkGameClockEvents(509, '08:29') === null, 'Job accepted before 2 game hours!');
  const acceptedEvt = useGameStore.getState().checkGameClockEvents(510, '08:30');
  assert(acceptedEvt?.acceptedApp?.status === 'accepted', 'Job was not accepted at exact 2 game hours');
  assert(useGameStore.getState().activePlayer?.jobTitle === 'عامل دكان', 'Player jobTitle did not update after acceptance');

  // 9. Part 2 Souq Shaabi Shop: Physical double door colliders, 4 3D tasks & shift logic
  const shopPhysics = new PhysicsSystem();
  const shopInteractions = new InteractionSystem();
  const shop = new SouqShopBuilder(shopPhysics, shopInteractions, false);
  const mockCharBuilder = {
    buildSync: () => ({
      root: new THREE.Group(),
      nodes: {},
      skinnedMeshes: [],
      clothingMeshes: {},
      skeleton: new THREE.Skeleton([]),
    }),
  } as any;
  await shop.buildAsync(mockCharBuilder);

  // Closed door blocks entrance at (22, 34.4)
  const blockedShopDoor = shopPhysics.moveCharacter({ x: 22.0, y: 0, z: 33.6 }, { x: 0, y: 0, z: 1.6 });
  assert(blockedShopDoor.z < 34.3, `Closed shop door did not block passage: z=${blockedShopDoor.z}`);

  // Opened door unblocks passage
  assert(shop.toggleDoor() === true, 'Shop door failed to open');
  const openShopDoor = shopPhysics.moveCharacter({ x: 22.0, y: 0, z: 33.6 }, { x: 0, y: 0, z: 1.6 });
  assert(openShopDoor.z > 34.4, `Open shop door still blocked passage: z=${openShopDoor.z}`);

  // Task 1: Broom pickup & 3 dust piles sweeping
  assert(shop.takeBroom() === true, 'Failed to pick up broom in shop');
  assert(shop.getRemainingDustPilesCount() === 3, 'Should start with 3 dust piles');
  for (let d = 1; d <= 3; d++) {
    assert(shop.sweepDustPile(`dust_${d}`) === true, `Failed to sweep dust pile ${d}`);
    const res = useGameStore.getState().sweepDustPileAction();
    assert(res.sweptCount === d, `Dust swept count mismatch: ${res.sweptCount}`);
  }
  assert(shop.getRemainingDustPilesCount() === 0, 'Dust piles should all be swept');
  assert(useGameStore.getState().shopWork.cleanedFloor === true, 'cleanedFloor flag not set');

  // Task 2: 3 loose boxes pickup & shelf restocking
  assert(shop.getRemainingLooseItemsCount() === 3, 'Should start with 3 loose boxes');
  for (let b = 1; b <= 3; b++) {
    assert(shop.pickLooseItem(`loose_item_${b}`) === true, `Failed to pick loose box ${b}`);
    const res = useGameStore.getState().stockLooseItemAction();
    shop.restockShelfItem(res.stockedCount);
    assert(res.stockedCount === b, `Loose box stocked count mismatch: ${res.stockedCount}`);
  }
  assert(shop.getRemainingLooseItemsCount() === 0, 'Loose items should all be shelved');
  assert(useGameStore.getState().shopWork.stockedShelves === true, 'stockedShelves flag not set');

  // Task 3: Outside delivery crate pickup & back storage drop
  assert(shop.pickDeliveryCrate() === true, 'Failed to pick delivery crate');
  assert(shop.dropDeliveryCrateInStorage() === true, 'Failed to drop crate in storage');
  const crateRes = useGameStore.getState().deliverCrateAction();
  assert(crateRes.allDelivered && useGameStore.getState().shopWork.deliveredCrates, 'deliveredCrates flag not set');

  // Task 4: Cash register audit
  assert(useGameStore.getState().auditRegisterAction() === true, 'Failed to audit cash register');
  assert(useGameStore.getState().shopWork.auditedRegister === true, 'auditedRegister flag not set');

  // 10. Part 3 Customers: Um Kulthum, Awad haggling, and Thief confrontation
  useGameStore.setState({ activeCustomerStory: SHOP_CUSTOMERS[0] });
  const custRes1 = useGameStore.getState().serveCustomerAction('sell_normal');
  assert(custRes1.ok && custRes1.earned === 650, 'Um Kulthum sale mismatch');

  useGameStore.setState({ activeCustomerStory: SHOP_CUSTOMERS[2] });
  const custRes2 = useGameStore.getState().serveCustomerAction('sell_normal');
  assert(custRes2.ok && custRes2.trustDelta > 0, 'Awad firm sale trust mismatch');

  useGameStore.setState({ activeCustomerStory: SHOP_CUSTOMERS[3] });
  const custRes3 = useGameStore.getState().serveCustomerAction('call_police');
  assert(custRes3.ok && custRes3.trustDelta >= 10, 'Thief police call trust reward mismatch');

  // 11. Part 3 Daily Salary & Debt Repayment:
  const initialMoney = useGameStore.getState().activePlayer?.money ?? 340;
  const initialDebt = useGameStore.getState().activePlayer?.debt ?? 18000;
  assert(initialDebt === 18000, `Initial debt should be 18,000, got ${initialDebt}`);

  const salarySlip = useGameStore.getState().claimDailySalary();
  assert(salarySlip.baseSalary === 3000, 'Base salary should be 3000');
  assert(salarySlip.bonuses >= 1500, `Bonuses should be >= 1500, got ${salarySlip.bonuses}`);
  assert(salarySlip.totalEarned >= 4500, `Total earned should be >= 4500, got ${salarySlip.totalEarned}`);
  const postSalaryMoney = useGameStore.getState().activePlayer?.money ?? 0;
  assert(postSalaryMoney === initialMoney + salarySlip.totalEarned, 'Salary was not added to player money');

  // Debt payment installment: Pay 1,000 SDG
  const payRes1 = useGameStore.getState().payDebtInstallment(1000);
  assert(payRes1.ok && payRes1.remainingDebt === 17000, `Debt should be 17000 after 1000 pay, got ${payRes1.remainingDebt}`);
  assert(useGameStore.getState().activePlayer?.debt === 17000, 'Player debt field not updated');

  // Pay remaining 17,000 SDG in full
  useGameStore.getState().earnMoney(20000);
  const payRes2 = useGameStore.getState().payDebtInstallment(17000);
  assert(payRes2.ok && payRes2.remainingDebt === 0, 'Debt should be 0 after full payoff');
  assert(useGameStore.getState().activePlayer?.debt === 0, 'Player debt should be 0');

  console.log('✅ ALL AUDIT CHECKS PASSED SUCCESSFULLY (Part 1, Part 2, and Part 3 Verified)');
}

runAudit().catch((err) => {
  console.error(err);
  process.exit(1);
});
