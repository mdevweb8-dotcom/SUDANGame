import './nodeStubs';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PhysicsSystem } from '../src/engine/physics/PhysicsSystem';
import { CameraSystem } from '../src/engine/camera/CameraSystem';
import { AssetManager } from '../src/engine/core/AssetManager';
import { CharacterBuilder, CharacterRig } from '../src/engine/character/CharacterBuilder';
import { AnimationStateMachine, AnimationContext } from '../src/engine/character/AnimationStateMachine';
import { InteractionSystem } from '../src/engine/world/InteractionSystem';
import { SudaneseHouseBuilder, HOUSE_WORLD_BOUNDS } from '../src/engine/world/SudaneseHouseBuilder';
import { SouqShopBuilder, SOUQ_SHOP_BOUNDS } from '../src/engine/world/SouqShopBuilder';
import { useGameStore, DEFAULT_SHOP_WORK } from '../src/state/gameStore';
import { SHOP_SUPPLIER_DELIVERY, SHOP_WORK_CONFIG } from '../src/data/economyCatalog';
import { CharacterConfig } from '../src/types/character';
import { createDefaultPolyCustomization, DEFAULT_EQUIPPED_GEAR } from '../src/types/poly';
import { buildFullClothingPackage } from '../src/engine/character/ProceduralClothing';
import { SaveSystem } from '../src/engine/save/SaveSystem';
import {
  NpcAiSystem,
  GAME_MINUTES_PER_REAL_SECOND,
  REAL_MINUTES_PER_GAME_DAY,
} from '../src/engine/world/NpcAiSystem';
import { BankBranchBuilder, BANK_BRANCH_BOUNDS } from '../src/engine/world/BankBranchBuilder';

function makeTestCharacterConfig(): CharacterConfig {
  const poly = createDefaultPolyCustomization();
  poly.equippedGear = { ...DEFAULT_EQUIPPED_GEAR, glasses: true, backpack: true };
  return {
    id: 'test_plr_1',
    appearance: {
      gender: 'male',
      skinTone: '#7d4a2d',
      faceShape: 'oval',
      hairStyle: 'short_fade',
      hairColor: '#171412',
      beardStyle: 'none',
      eyebrowStyle: 'natural',
      facialDetail: 'none',
      heightMeters: 1.78,
    },
    outfit: {
      top: 'sudanese_jalabiya',
      topColor: '#f3efe6',
      bottom: 'traditional_sirwal',
      bottomColor: '#f3efe6',
      footwear: 'sudanese_markoub',
      footwearColor: '#6e2c16',
      headwear: 'embroidered_tagia',
      headwearColor: '#f5efe2',
      accessory: 'none',
    },
    poly,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

function assertFiniteMatrix(obj: THREE.Object3D, label: string): void {
  const els = obj.matrixWorld.elements;
  for (let i = 0; i < els.length; i++) {
    assert.ok(Number.isFinite(els[i]), `${label}: non-finite matrix element[${i}] = ${els[i]}`);
  }
}

function isHeadMeshVisible(rig: CharacterRig): boolean {
  let visible = false;
  rig.modelWrapper.traverse((obj) => {
    if (obj.name === 'SculptedHead') {
      visible = obj.visible;
    }
  });
  return visible;
}

function assertCameraSafe(
  label: string,
  physics: PhysicsSystem,
  camSys: CameraSystem,
  rig: CharacterRig,
  playerPos: THREE.Vector3,
  isSleeping = false
): void {
  camSys.camera.updateMatrixWorld(true);
  assertFiniteMatrix(camSys.camera, `${label} camera`);

  const pos = camSys.camera.position;
  const hitCol = physics.isPointInsideCameraObstacles(
    { x: pos.x, y: pos.y, z: pos.z },
    0.04
  );
  assert.equal(
    hitCol,
    null,
    `${label}: camera (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)}) penetrated collider ${hitCol}`
  );

  // Never clip below floor / ground
  const insideHouse =
    pos.x >= HOUSE_WORLD_BOUNDS.minX &&
    pos.x <= HOUSE_WORLD_BOUNDS.maxX &&
    pos.z >= HOUSE_WORLD_BOUNDS.minZ &&
    pos.z <= HOUSE_WORLD_BOUNDS.maxZ;
  const insideShop =
    pos.x >= SOUQ_SHOP_BOUNDS.minX &&
    pos.x <= SOUQ_SHOP_BOUNDS.maxX &&
    pos.z >= SOUQ_SHOP_BOUNDS.minZ &&
    pos.z <= SOUQ_SHOP_BOUNDS.maxZ;
  const expectedFloor = insideHouse || insideShop ? 0.03 : 0;
  assert.ok(
    pos.y >= expectedFloor + 0.18,
    `${label}: camera too low y=${pos.y.toFixed(3)} (floor=${expectedFloor})`
  );

  if (!isSleeping && camSys.getMode() === 'third_person') {
    const horizDistToBody = Math.hypot(pos.x - playerPos.x, pos.z - playerPos.z);
    if (isHeadMeshVisible(rig)) {
      // In 3P with head visible, camera must maintain >= 0.65m clearance from torso/backpack/head
      assert.ok(
        horizDistToBody >= 0.64 || Math.abs(pos.y - (playerPos.y + 1.5)) > 0.7,
        `${label}: 3P camera entered torso/head zone horizDist=${horizDistToBody.toFixed(3)} while head is visible`
      );
    } else {
      // Squeezed into 1P forward eye anchor: head must be hidden & camera must be forward of torso center
      assert.ok(
        horizDistToBody >= 0.06,
        `${label}: squeezed 1P camera collapsed into player center (dist=${horizDistToBody.toFixed(3)})`
      );
    }
  }
}

async function runTestA_Camera(): Promise<void> {
  console.log('Running Test A: Camera & Spatial Safety...');
  const physics = new PhysicsSystem();
  const interactions = new InteractionSystem();
  const assets = new AssetManager();
  const charBuilder = new CharacterBuilder(assets);
  const rig = charBuilder.buildSync(makeTestCharacterConfig());

  const house = new SudaneseHouseBuilder(physics, interactions, false);
  house.build();
  const shop = new SouqShopBuilder(physics, interactions, false);
  await shop.buildAsync(charBuilder);

  const camSys = new CameraSystem(16 / 9);
  const playerPos = new THREE.Vector3(0, 0, 12);

  // 1. Open street orbit 360 deg + pitch sweep
  camSys.setThirdPersonDistance(4.5);
  for (let i = 0; i < 24; i++) {
    camSys.addLookDelta(180, i % 2 === 0 ? 45 : -35, 1.0);
    camSys.update(1 / 60, playerPos, rig, physics, 1.6, false, false, 0, 1, false);
    assertCameraSafe(`StreetOrbit_${i}`, physics, camSys, rig, playerPos);
  }

  // 2. Sleep pose & Wake-up transition in house bedroom
  camSys.setInitialYaw(2.78);
  const sleepPos = new THREE.Vector3(
    HOUSE_WORLD_BOUNDS.sleepPose.x,
    HOUSE_WORLD_BOUNDS.sleepPose.y,
    HOUSE_WORLD_BOUNDS.sleepPose.z
  );
  for (let f = 0; f < 10; f++) {
    camSys.update(1 / 30, sleepPos, rig, physics, 0, false, false, HOUSE_WORLD_BOUNDS.sleepPose.yaw, 0, true);
    assertCameraSafe(`Sleep_${f}`, physics, camSys, rig, sleepPos, true);
  }
  const wakePos = new THREE.Vector3(
    HOUSE_WORLD_BOUNDS.wakeStandPose.x,
    HOUSE_WORLD_BOUNDS.wakeStandPose.y,
    HOUSE_WORLD_BOUNDS.wakeStandPose.z
  );
  for (let f = 0; f < 45; f++) {
    camSys.update(1 / 30, wakePos, rig, physics, 0, false, false, HOUSE_WORLD_BOUNDS.wakeStandPose.yaw, 0, false);
    assertCameraSafe(`WakeFrame_${f}`, physics, camSys, rig, wakePos);
  }

  // 3. Wall-squeeze against bedroom back wall (must trigger 1P squeeze cleanly & hide head, then recover)
  const wallCornerPos = new THREE.Vector3(-19.8, 0.03, 79.85);
  camSys.setInitialYaw(0); // Camera orbits toward +Z wall (z=80.5) behind player!
  for (let f = 0; f < 25; f++) {
    camSys.update(1 / 30, wallCornerPos, rig, physics, 0, false, false, Math.PI, 0, false);
    assertCameraSafe(`WallSqueeze_${f}`, physics, camSys, rig, wallCornerPos);
  }
  assert.equal(isHeadMeshVisible(rig), false, 'Expected wall squeeze (<0.72m) to hide head cleanly in 1P fallback');

  // Step out to open courtyard and verify smooth outward recovery & head restored
  const openPos = new THREE.Vector3(-16.0, 0, 64.0);
  for (let f = 0; f < 90; f++) {
    camSys.update(1 / 30, openPos, rig, physics, 1.5, false, false, 0, 1, false);
    assertCameraSafe(`WallRecover_${f}`, physics, camSys, rig, openPos);
  }
  assert.equal(isHeadMeshVisible(rig), true, 'Expected 3P head to restore once camera recovers >= 0.88m');

  // 4. Doorway traversal (House & Shop open + closed)
  house.toggleDoor(); // open
  for (let z = 68.5; z <= 73.0; z += 0.3) {
    const p = new THREE.Vector3(-16.0, z >= 70.0 ? 0.03 : 0, z);
    for (let a = 0; a < 8; a++) {
      camSys.setInitialYaw((a / 8) * Math.PI * 2);
      camSys.update(1 / 30, p, rig, physics, 1.5, false, false, 0, 1, false);
      assertCameraSafe(`HouseDoor_${z.toFixed(1)}_${a}`, physics, camSys, rig, p);
    }
  }

  // 5. Kitchen counter & open fridge tight turns
  house.toggleFridge();
  house.update(0.5, 1.0, false, 4.0);
  const kitchenSpots = [
    new THREE.Vector3(-13.9, 0.03, 78.3),
    new THREE.Vector3(-11.8, 0.03, 78.2),
  ];
  for (const kp of kitchenSpots) {
    for (let a = 0; a < 12; a++) {
      camSys.setInitialYaw((a / 12) * Math.PI * 2);
      camSys.update(1 / 30, kp, rig, physics, 0.5, false, false, a * 0.5, 0, false);
      assertCameraSafe(`Kitchen_${kp.x.toFixed(1)}_${a}`, physics, camSys, rig, kp);
    }
  }

  // 6. Shop doorway + shelves + first-person mode
  shop.toggleDoor();
  shop.update(0.5, 1.0, false);
  for (let z = 32.5; z <= 38.5; z += 0.4) {
    const sp = new THREE.Vector3(22.0, z >= 34.4 ? 0.03 : 0.025, z);
    for (let a = 0; a < 8; a++) {
      camSys.setInitialYaw((a / 8) * Math.PI * 2);
      camSys.update(1 / 30, sp, rig, physics, 1.4, false, false, 0, 1, false);
      assertCameraSafe(`ShopTraverse_${z.toFixed(1)}_${a}`, physics, camSys, rig, sp);
    }
  }

  camSys.setMode('first_person');
  camSys.addLookDelta(0, 5000, 1.0); // Push pitch to downward limit
  assert.ok(camSys.getPitch() <= 0.6801, `1P downward pitch exceeded clamp: ${camSys.getPitch()}`);
  camSys.update(1 / 30, new THREE.Vector3(24.8, 0.03, 38.0), rig, physics, 1.2, false, false, 0, 1, false);
  assert.equal(isHeadMeshVisible(rig), false, '1P mode must hide head mesh');
  assertCameraSafe('Shop1P', physics, camSys, rig, new THREE.Vector3(24.8, 0.03, 38.0));

  rig.dispose?.();
  physics.dispose();
  console.log('PASS: Test A (Camera)');
}

async function runTestB_Character(): Promise<void> {
  console.log('Running Test B: Character Rig, Locomotion Arms, Carry & One-Shot Animations...');
  const assets = new AssetManager();
  const charBuilder = new CharacterBuilder(assets);
  const rig = charBuilder.buildSync(makeTestCharacterConfig());
  const asm = new AnimationStateMachine();

  const baseCtx = (): AnimationContext => ({
    horizontalSpeed: 0,
    verticalVelocity: 0,
    isGrounded: true,
    turnDeltaYaw: 0,
    isCrouching: false,
    isSitting: false,
    isCarrying: false,
    carryMode: 'none',
    showChestCrate: false,
    isTalking: false,
    isInteracting: false,
    transitionState: 'none',
    standingUpTimer: 0,
    lookPitch: 0,
  });

  const stepAndCheck = (ctx: AnimationContext, seconds: number, label: string) => {
    const steps = Math.max(1, Math.round(seconds / (1 / 60)));
    const lShoulderXs: number[] = [];
    const rShoulderXs: number[] = [];
    const lHipXs: number[] = [];
    const rHipXs: number[] = [];
    const lElbowXs: number[] = [];
    for (let i = 0; i < steps; i++) {
      asm.update(rig, 1 / 60, ctx);
      rig.root.updateMatrixWorld(true);
      assert.ok(rig.skeleton, 'Skeleton missing');
      for (const bone of rig.skeleton.bones) {
        assertFiniteMatrix(bone, `${label}_${bone.name}`);
      }
      lShoulderXs.push(rig.nodes.bones.leftShoulder!.rotation.x);
      rShoulderXs.push(rig.nodes.bones.rightShoulder!.rotation.x);
      lHipXs.push(rig.nodes.bones.leftHip!.rotation.x);
      rHipXs.push(rig.nodes.bones.rightHip!.rotation.x);
      lElbowXs.push(rig.nodes.bones.leftElbow!.rotation.x);
    }
    const range = (arr: number[]) => Math.max(...arr) - Math.min(...arr);
    return {
      lShoulderRange: range(lShoulderXs),
      rShoulderRange: range(rShoulderXs),
      lHipRange: range(lHipXs),
      rHipRange: range(rHipXs),
      minLElbow: Math.min(...lElbowXs),
      lastLShoulderX: lShoulderXs[lShoulderXs.length - 1],
      lastRShoulderX: rShoulderXs[rShoulderXs.length - 1],
      lastLShoulderZ: rig.nodes.bones.leftShoulder!.rotation.z,
      lastRShoulderZ: rig.nodes.bones.rightShoulder!.rotation.z,
      lastHipsX: rig.nodes.bones.hips!.rotation.x,
    };
  };

  // 1. Idle arm clearance & neutral relaxed downward hang (never stuck raised forward!)
  const idleStats = stepAndCheck(baseCtx(), 1.0, 'Idle');
  assert.ok(
    idleStats.lastLShoulderZ <= -0.18 && idleStats.lastRShoulderZ >= 0.18,
    `Idle arms pressed too close to torso (Lz=${idleStats.lastLShoulderZ.toFixed(3)}, Rz=${idleStats.lastRShoulderZ.toFixed(3)})`
  );
  assert.ok(
    idleStats.lastLShoulderX > -0.10 && idleStats.lastRShoulderX > -0.10,
    `Idle arms raised forward unnaturally (Lx=${idleStats.lastLShoulderX.toFixed(3)}, Rx=${idleStats.lastRShoulderX.toFixed(3)})`
  );

  // 1b. Brief (<0.12s) single-frame ungrounded probe must NOT trigger Jumping zombie arms
  const briefProbeState = asm.update(rig, 1 / 60, {
    ...baseCtx(),
    isGrounded: false,
    verticalVelocity: -0.3,
    horizontalSpeed: 2.0,
  });
  assert.notEqual(briefProbeState, 'Jumping', 'Brief downward step probe must not trigger Jumping state');

  // 2. Walk arm & leg stride (must NOT be stiff or static!)
  const walkStats = stepAndCheck({ ...baseCtx(), horizontalSpeed: 1.65 }, 1.6, 'Walk');
  assert.ok(
    walkStats.lShoulderRange > 0.35 && walkStats.rShoulderRange > 0.35,
    `Walk arm swing is stiff (L=${walkStats.lShoulderRange.toFixed(3)}, R=${walkStats.rShoulderRange.toFixed(3)})`
  );
  assert.ok(walkStats.lHipRange > 0.55, `Walk leg swing too weak (${walkStats.lHipRange.toFixed(3)})`);
  assert.ok(walkStats.minLElbow < -0.15, `Walk elbow too rigid (${walkStats.minLElbow.toFixed(3)})`);

  // 2b. Jalabiya inner Sirwal must only generate lower ankle cuffs (never upper thigh tubes piercing front of robe)
  const jalaPkg = buildFullClothingPackage({
    gender: 'male',
    clothingStyle: 'جلابية',
    clothingColor: '#f3efe6',
    pantsStyle: 'جلابية',
    shoesStyle: 'سفنجة',
  });
  assert.ok(jalaPkg.bottomGeometry, 'Expected lower Sirwal cuffs geometry under Jalabiya');
  const botPos = jalaPkg.bottomGeometry.attributes.position as THREE.BufferAttribute;
  let maxBotY = -Infinity;
  for (let i = 0; i < botPos.count; i++) {
    maxBotY = Math.max(maxBotY, botPos.getY(i));
  }
  assert.ok(
    maxBotY < 0.45,
    `Inner Sirwal extends too high under Jalabiya (maxY=${maxBotY.toFixed(3)}), risking leg clipping through robe`
  );

  // 3. Run arm swing & high stride
  const runStats = stepAndCheck({ ...baseCtx(), horizontalSpeed: 5.2 }, 1.2, 'Run');
  assert.ok(
    runStats.lShoulderRange > 0.75 && runStats.rShoulderRange > 0.75,
    `Run arm swing too weak (L=${runStats.lShoulderRange.toFixed(3)}, R=${runStats.rShoulderRange.toFixed(3)})`
  );
  assert.ok(runStats.lHipRange > 0.85, `Run leg stride too weak (${runStats.lHipRange.toFixed(3)})`);
  assert.ok(runStats.minLElbow < -0.65, `Run elbow bend missing (${runStats.minLElbow.toFixed(3)})`);

  // 4. Two-hand Carry Idle + Walk
  const carry2Walk = stepAndCheck(
    { ...baseCtx(), isCarrying: true, carryMode: 'two_hand', showChestCrate: true, horizontalSpeed: 1.6 },
    1.2,
    'CarryTwoHandWalk'
  );
  assert.equal(rig.carriedCrateMesh.visible, true, 'Chest crate mesh must be visible in two-hand carry');
  assert.ok(
    carry2Walk.lastLShoulderX < -0.45 && carry2Walk.lastRShoulderX < -0.45,
    `Two-hand carry arms did not raise forward (L=${carry2Walk.lastLShoulderX.toFixed(3)}, R=${carry2Walk.lastRShoulderX.toFixed(3)})`
  );
  assert.ok(carry2Walk.lHipRange > 0.35, 'Legs must still walk during carry_walk');

  // 5. Right-hand Carry Walk (left arm swings naturally, right arm steady, chest crate hidden)
  const carryRightCtx = {
    ...baseCtx(),
    isCarrying: true,
    carryMode: 'right_hand' as const,
    showChestCrate: false,
    horizontalSpeed: 1.6,
  };
  stepAndCheck(carryRightCtx, 0.32, 'CarryRightWalkSettle');
  const carryRightWalk = stepAndCheck(carryRightCtx, 1.0, 'CarryRightWalk');
  assert.equal(rig.carriedCrateMesh.visible, false, 'Chest crate must be hidden for right-hand items');
  assert.ok(
    carryRightWalk.lShoulderRange > 0.45 && carryRightWalk.rShoulderRange < 0.08,
    `Right-hand carry walk arm asymmetry broken (Lrange=${carryRightWalk.lShoulderRange.toFixed(3)}, Rrange=${carryRightWalk.rShoulderRange.toFixed(3)})`
  );

  // 6. Drop / Release resets back to Idle cleanly
  stepAndCheck(baseCtx(), 0.7, 'PostDropIdle');
  assert.equal(rig.carriedCrateMesh.visible, false, 'Carried crate remained visible after drop');
  assert.equal(asm.getState(), 'Idle', 'State machine did not return to Idle after drop');

  // 7. Sleeping -> WakingUp one-shot (must stay upright past 2.1s clip end!) -> Idle
  const sleepStats = stepAndCheck({ ...baseCtx(), isSleeping: true }, 0.5, 'Sleep');
  assert.ok(sleepStats.lastHipsX < -1.0, `Sleep hips did not lie back (${sleepStats.lastHipsX.toFixed(3)})`);

  const wakeLongStats = stepAndCheck({ ...baseCtx(), isWakingUp: true }, 3.0, 'WakeUpLong');
  assert.ok(
    Math.abs(wakeLongStats.lastHipsX) < 0.25,
    `wake_up one-shot looped back to lying pose at t=3.0s! hips.x=${wakeLongStats.lastHipsX.toFixed(3)}`
  );

  stepAndCheck(baseCtx(), 0.5, 'PostWakeIdle');
  assert.equal(asm.getState(), 'Idle');

  rig.dispose?.();
  console.log('PASS: Test B (Character Rig & Animations)');
}

async function runTestC_HouseAndShop(): Promise<void> {
  console.log('Running Test C: House & Shop Functional Integration...');
  const physics = new PhysicsSystem();
  const interactions = new InteractionSystem();
  const assets = new AssetManager();
  const charBuilder = new CharacterBuilder(assets);
  const rig = charBuilder.buildSync(makeTestCharacterConfig());

  const house = new SudaneseHouseBuilder(physics, interactions, false);
  house.build();
  const shop = new SouqShopBuilder(physics, interactions, false);
  await shop.buildAsync(charBuilder);

  // 1. Floor slab height consistency & sustained flat locomotion grounding (0.03 inside house & shop, 0 outside)
  const houseFloorRes = physics.moveCharacter({ x: -16.0, y: 0.4, z: 75.0 }, { x: 0, y: -0.6, z: 0 });
  const shopFloorRes = physics.moveCharacter({ x: 22.0, y: 0.4, z: 38.0 }, { x: 0, y: -0.6, z: 0 });
  const streetFloorRes = physics.moveCharacter({ x: 0, y: 0.4, z: 12.0 }, { x: 0, y: -0.6, z: 0 });
  assert.ok(Math.abs(houseFloorRes.y - 0.03) < 0.005, `House floor slab height wrong: ${houseFloorRes.y}`);
  assert.ok(Math.abs(shopFloorRes.y - 0.03) < 0.005, `Shop floor slab height wrong: ${shopFloorRes.y}`);
  assert.ok(Math.abs(streetFloorRes.y - 0) < 0.005, `Street floor height wrong: ${streetFloorRes.y}`);

  // Sustained outdoor walk across 30 frames must remain strictly grounded without hovering
  let walkPos = { x: 0, y: 0, z: 15.0 };
  for (let i = 0; i < 30; i++) {
    const step = physics.moveCharacter(walkPos, { x: 0.04, y: -0.005, z: -0.05 });
    assert.equal(step.grounded, true, `Outdoor walk lost ground at step ${i}: y=${step.y}`);
    assert.ok(Math.abs(step.y) < 1e-4, `Outdoor walk hovered above floor at step ${i}: y=${step.y}`);
    walkPos = { x: step.x, y: step.y, z: step.z };
  }

  // 2. House door closed vs open collider sync
  assert.equal(
    physics.isPositionClear(-16.0, 0.03, 70.0, 0.36),
    false,
    'Closed house door must block doorway'
  );
  assert.equal(house.toggleDoor(), true);
  assert.equal(
    physics.isPositionClear(-16.0, 0.03, 70.0, 0.36),
    true,
    'Open house door must unblock doorway'
  );
  assert.equal(
    physics.isPositionClear(-16.84, 0.03, 69.3, 0.25),
    false,
    'Open house door leaf collider must block swung door panel'
  );

  // 3. House fridge outward swing (-Z) + milk & tea routine
  assert.equal(house.toggleFridge(), true);
  for (let i = 0; i < 40; i++) {
    house.update(0.05, i * 0.05, false, 1.0);
  }
  const milkBefore = interactions.getById('house_fridge_milk')!;
  const breadBefore = interactions.getById('house_fridge_bread')!;
  assert.equal(milkBefore.position.y, 0, 'Milk interactable should appear when fridge is open');
  assert.equal(breadBefore.position.y, 0, 'Bread interactable should appear when fridge is open');
  assert.equal(
    physics.isPositionClear(-11.03, 0.03, 78.69, 0.2),
    false,
    'Open fridge door collider missing'
  );

  assert.equal(house.takeMilkFromFridge(), true);
  assert.equal(house.takeBreadFromFridge(), true);
  assert.equal(house.pourMilkIntoPot(), true);
  assert.equal(house.getTeaStage(), 'heating_milk');
  for (let i = 0; i < 30; i++) {
    house.update(0.05, i * 0.05, false, 1.0);
  }
  assert.equal(house.getTeaStage(), 'milk_ready', 'Milk pot did not finish heating');
  assert.equal(house.brewTeaFromHotMilk(), true);
  assert.equal(house.getTeaStage(), 'empty', 'Tea pot should reset to empty after brewing cup');

  house.attachHandPropsToRig(rig);
  house.setHeldItemVisual('tea_cup');
  house.setHeldItemVisual('shop_crate');
  house.setHeldItemVisual('none');

  // 4. Shop Part 2 systems & STRICT NO PART 3 verification
  assert.equal(shop.getCurrentCustomer(), null, 'Part 3 customer MUST NOT be spawned automatically!');
  shop.resetDailyTasks();
  assert.equal(physics.isPositionClear(22.0, 0.03, 34.4, 0.36), false, 'Closed shop door must block entrance');
  assert.equal(shop.toggleDoor(), true);
  assert.equal(physics.isPositionClear(22.0, 0.03, 34.4, 0.36), true, 'Open shop door must allow walking inside');
  assert.equal(physics.isPositionClear(20.84, 0.03, 33.8, 0.2), false, 'Open left shop door leaf collider missing');
  assert.equal(physics.isPositionClear(23.16, 0.03, 33.8, 0.2), false, 'Open right shop door leaf collider missing');

  assert.equal(shop.toggleLights(), true);
  assert.equal(shop.isLightsOn(), true);

  // Task 1: Broom + 3 dust + counter + 2 trash + return broom
  assert.equal(shop.takeBroom(), true);
  assert.equal(shop.sweepDustPile('dust_1'), true);
  assert.equal(shop.sweepDustPile('dust_2'), true);
  assert.equal(shop.sweepDustPile('dust_3'), true);
  assert.equal(shop.getRemainingDustPilesCount(), 0);
  assert.equal(shop.cleanCounter(), true);
  assert.equal(shop.collectTrashBag('shop_trash_1'), true);
  assert.equal(shop.collectTrashBag('shop_trash_2'), true);
  shop.returnBroom();

  // Task 2: Loose items + shelves + fridge + scale
  assert.equal(shop.pickLooseItem('loose_item_1'), true);
  shop.restockShelfItem(1);
  assert.equal(shop.pickLooseItem('loose_item_2'), true);
  shop.restockShelfItem(2);
  assert.equal(shop.pickLooseItem('loose_item_3'), true);
  shop.restockShelfItem(3);
  assert.equal(shop.getRemainingLooseItemsCount(), 0);
  shop.markFridgeChecked();
  shop.markScaleChecked();

  // Task 3: Delivery crates x3 + storage collider
  for (let i = 0; i < 3; i++) {
    assert.equal(shop.pickDeliveryCrate(), true);
    assert.equal(shop.dropDeliveryCrateInStorage(), true);
  }
  assert.equal(shop.pickDeliveryCrate(), false, 'Should only have 3 delivery crates');
  assert.equal(
    physics.isPositionClear(24.75, 0.03, 41.2, 0.25),
    false,
    'Stored crates collider missing in back storage'
  );

  // 5. Store Part 2 workflow verification
  const store = useGameStore.getState();
  store.loginSuccess('test_worker');
  const poly = createDefaultPolyCustomization();
  store.saveAndEnterWorldWithPoly(poly);
  useGameStore.setState((s) => ({
    shopWork: { ...DEFAULT_SHOP_WORK },
    activePlayer: s.activePlayer
      ? { ...s.activePlayer, jobTitle: 'عامل دكان', money: 20000, debt: 50000 }
      : null,
  }));

  useGameStore.getState().toggleShopDoorAction(true);
  useGameStore.getState().toggleShopLightsAction(true);
  useGameStore.getState().prepareShopRegisterAction();
  assert.equal(useGameStore.getState().shopWork.activeTask, 'clean');

  for (let i = 0; i < SHOP_WORK_CONFIG.dustPilesCount; i++) {
    useGameStore.getState().sweepDustPileAction();
  }
  useGameStore.getState().cleanShopCounterAction();
  for (let i = 0; i < SHOP_WORK_CONFIG.trashBagsCount; i++) {
    useGameStore.getState().collectShopTrashAction();
  }
  useGameStore.getState().returnBroomAction();
  assert.equal(useGameStore.getState().shopWork.activeTask, 'stock');

  for (let i = 0; i < SHOP_WORK_CONFIG.looseBoxesCount; i++) {
    useGameStore.getState().stockLooseItemAction();
  }
  useGameStore.getState().checkShopFridgeAction();
  useGameStore.getState().checkShopScaleAction();
  assert.equal(useGameStore.getState().shopWork.activeTask, 'receive');

  const inspectRes = useGameStore.getState().submitSupplierInspectionAction(
    SHOP_SUPPLIER_DELIVERY.actualMissingTotal,
    SHOP_SUPPLIER_DELIVERY.actualDamagedTotal
  );
  assert.equal(inspectRes.accurate, true);
  for (let i = 0; i < SHOP_WORK_CONFIG.deliveryCratesCount; i++) {
    useGameStore.getState().deliverCrateAction();
  }
  assert.equal(useGameStore.getState().shopWork.activeTask, 'lunch_break');

  useGameStore.getState().advanceShopShiftTime(SHOP_WORK_CONFIG.shift1GameMinutes);
  const lunchRes = useGameStore.getState().takeLunchBreakAction();
  assert.equal(lunchRes.ok, true);
  assert.equal(useGameStore.getState().shopWork.activeTask, 'closing_accounts');

  useGameStore.getState().advanceShopShiftTime(SHOP_WORK_CONFIG.shift2GameMinutes);
  const expectedTotal =
    useGameStore.getState().shopWork.shopOpeningFloatSdg +
    Math.max(useGameStore.getState().shopWork.shopRecordedSalesSdg, 2650);
  const closeAccRes = useGameStore.getState().submitClosingAccountingAction(expectedTotal);
  assert.equal(closeAccRes.ok, true);
  assert.equal(closeAccRes.accurate, true);
  assert.equal(useGameStore.getState().shopWork.activeTask, 'close_shop');

  useGameStore.getState().toggleShopLightsAction(false);
  useGameStore.getState().toggleShopDoorAction(false);
  assert.equal(useGameStore.getState().shopWork.activeTask, 'salary');

  const salaryRes = useGameStore.getState().claimDailySalary();
  assert.equal(salaryRes.ok, true, `Salary claim failed: ${salaryRes.errorAr}`);
  assert.ok(salaryRes.totalEarned > 0);

  const debtRes = useGameStore.getState().payDebtInstallment(5000);
  assert.equal(debtRes.ok, true);
  assert.equal(debtRes.remainingDebt, 45000);

  rig.dispose?.();
  physics.dispose();
  console.log('PASS: Test C (House & Shop Integration)');
}

async function runTestD_NationalIdAndBanking(): Promise<void> {
  console.log('--- TEST D: Unique National ID, Bank Hesabi & Unified Time ---');

  // 1. Unified Time Scale validation
  assert.equal(
    GAME_MINUTES_PER_REAL_SECOND,
    0.5,
    'Canonical rate must be 0.5 game minutes per real second (2 real min = 1 game hr)'
  );
  assert.equal(
    REAL_MINUTES_PER_GAME_DAY,
    48,
    'Canonical real minutes per game day must be 48'
  );
  const timeAi = new NpcAiSystem(540); // 09:00 AM
  assert.equal(timeAi.getGameTimeMinutes(), 540);
  timeAi.advanceClock(120); // 120 real seconds = 2 real minutes
  assert.equal(
    timeAi.getGameTimeMinutes(),
    600, // 10:00 AM (+60 minutes)
    '120 real seconds must advance clock by exactly 60 in-game minutes'
  );

  // 2. Unique Virtual National ID generation
  const idSet = new Set<string>();
  for (let i = 0; i < 50; i++) {
    const id = SaveSystem.generateUniqueNationalId();
    assert.match(id, /^SDN-\d{8,11}$/, `Generated National ID (${id}) must match format SDN-XXXXXXXXX`);
    assert.equal(idSet.has(id), false, `Collision detected in National ID: ${id}`);
    idSet.add(id);
  }
  assert.equal(idSet.size, 50, 'All 50 generated National IDs must be unique');

  // 3. Player Character Migration with National ID & inventory card
  const rawPlayer = {
    playerId: 'test_plr_bank_1',
    username: 'citizen_ahmed',
    displayName: 'أحمد السوداني',
    money: 10000,
    character: makeTestCharacterConfig(),
  };
  const migrated = SaveSystem.migratePlayerData(rawPlayer);
  assert.ok(migrated.nationalId, 'Migrated player must have a valid nationalId');
  assert.match(migrated.nationalId, /^SDN-\d{8,11}$/);
  assert.equal(migrated.bankAccount, null, 'New character starts with no bank account');

  const card = migrated.inventory.find((it) => it.id === 'national_card');
  assert.ok(card, 'Migrated player must have national_card document in inventory');
  assert.ok(
    card.nameAr.includes(migrated.nationalId),
    'national_card nameAr must contain the unique national ID'
  );

  SaveSystem.savePlayer(migrated);

  // 4. Physical Branch Account Opening Workflow
  const failTerms = SaveSystem.openBankAccount(
    migrated.playerId,
    {
      fullName: migrated.displayName,
      nationalId: migrated.nationalId,
      jobTitle: 'مواطن',
      residence: 'الخرطوم',
      initialDepositSdg: 1000,
      agreedToTerms: false,
    },
    1,
    600
  );
  assert.equal(failTerms.ok, false, 'Must reject account opening without agreeing to terms');

  const failId = SaveSystem.openBankAccount(
    migrated.playerId,
    {
      fullName: migrated.displayName,
      nationalId: 'SDN-999999999',
      jobTitle: 'مواطن',
      residence: 'الخرطوم',
      initialDepositSdg: 1000,
      agreedToTerms: true,
    },
    1,
    600
  );
  assert.equal(failId.ok, false, 'Must reject account opening with mismatched National ID');

  const openRes = SaveSystem.openBankAccount(
    migrated.playerId,
    {
      fullName: migrated.displayName,
      nationalId: migrated.nationalId,
      jobTitle: 'مواطن',
      residence: 'الخرطوم',
      initialDepositSdg: 2000,
      agreedToTerms: true,
    },
    1,
    600
  );
  assert.equal(openRes.ok, true, `Account opening failed: ${openRes.ok ? '' : (openRes as { errorAr: string }).errorAr}`);
  if (!openRes.ok) return;

  const account = openRes.account;
  assert.match(account.accountNumber, /^HSB-\d{9,11}$/, 'Bank account number must match HSB-XXXXXXXXXX');
  assert.equal(account.balanceSdg, 2000, 'Initial balance must equal initial deposit');
  assert.equal(account.transactions.length, 1, 'Initial deposit transaction must be recorded');
  assert.equal(account.transactions[0].type, 'initial_deposit');
  assert.equal(openRes.updatedPlayer.money, 8000, 'Cash on hand must decrease by initial deposit');

  const dupRes = SaveSystem.openBankAccount(
    migrated.playerId,
    {
      fullName: migrated.displayName,
      nationalId: migrated.nationalId,
      jobTitle: 'مواطن',
      residence: 'الخرطوم',
      initialDepositSdg: 500,
      agreedToTerms: true,
    },
    1,
    610
  );
  assert.equal(dupRes.ok, false, 'Bank policy must prevent duplicate account opening');

  // 5. Cash Deposit
  const depRes = SaveSystem.executeBankDeposit(migrated.playerId, 3000, 1, 620);
  assert.equal(depRes.ok, true, `Deposit failed: ${depRes.ok ? '' : (depRes as { errorAr: string }).errorAr}`);
  if (!depRes.ok) return;
  assert.equal(depRes.account.balanceSdg, 5000, 'Balance after deposit must be 2000 + 3000 = 5000 SDG');
  assert.equal(depRes.cashAfter, 5000, 'Cash after deposit must be 8000 - 3000 = 5000 SDG');
  assert.equal(depRes.account.transactions[0].type, 'deposit');

  // 6. Cash Withdrawal with Overdraft Prevention
  const overdrawRes = SaveSystem.executeBankWithdrawal(migrated.playerId, 999999, 1, 630);
  assert.equal(overdrawRes.ok, false, 'Must prevent overdraft / negative balance');

  const wthRes = SaveSystem.executeBankWithdrawal(migrated.playerId, 1500, 1, 630);
  assert.equal(wthRes.ok, true, `Withdrawal failed: ${wthRes.ok ? '' : (wthRes as { errorAr: string }).errorAr}`);
  if (!wthRes.ok) return;
  assert.equal(wthRes.account.balanceSdg, 3500, 'Balance after withdrawal must be 5000 - 1500 = 3500 SDG');
  assert.equal(wthRes.cashAfter, 6500, 'Cash after withdrawal must be 5000 + 1500 = 6500 SDG');
  assert.equal(wthRes.account.transactions[0].type, 'withdrawal');

  // 7. Inter-account Transfer
  const trfMerchant = SaveSystem.executeBankTransfer(
    migrated.playerId,
    'HSB-1002003001',
    1000,
    1,
    640,
    'تسوية بضائع دكان السوق'
  );
  assert.equal(trfMerchant.ok, true, `Transfer to merchant failed: ${trfMerchant.ok ? '' : (trfMerchant as { errorAr: string }).errorAr}`);
  if (!trfMerchant.ok) return;
  assert.equal(trfMerchant.account.balanceSdg, 2500, 'Balance after transfer must be 3500 - 1000 = 2500 SDG');
  assert.equal(trfMerchant.account.transactions[0].type, 'transfer_out');

  const secondPlayer = SaveSystem.migratePlayerData({
    playerId: 'test_plr_bank_2',
    username: 'citizen_omer',
    displayName: 'عمر التاجر',
    money: 5000,
    character: makeTestCharacterConfig(),
  });
  SaveSystem.savePlayer(secondPlayer);
  const openSecond = SaveSystem.openBankAccount(
    secondPlayer.playerId,
    {
      fullName: secondPlayer.displayName,
      nationalId: secondPlayer.nationalId!,
      jobTitle: 'تاجر',
      residence: 'الخرطوم',
      initialDepositSdg: 1000,
      agreedToTerms: true,
    },
    1,
    650
  );
  assert.equal(openSecond.ok, true);
  if (!openSecond.ok) return;

  const trfPlayer = SaveSystem.executeBankTransfer(
    migrated.playerId,
    openSecond.account.accountNumber,
    1500,
    1,
    660,
    'سلفة تجارية'
  );
  assert.equal(trfPlayer.ok, true, `Transfer to player failed: ${trfPlayer.ok ? '' : (trfPlayer as { errorAr: string }).errorAr}`);
  if (!trfPlayer.ok) return;
  assert.equal(trfPlayer.account.balanceSdg, 1000, 'Sender balance must be 2500 - 1500 = 1000 SDG');

  const recipientLookup = SaveSystem.getAllPlayers().find((p) => p.playerId === secondPlayer.playerId);
  assert.ok(recipientLookup?.bankAccount);
  assert.equal(recipientLookup.bankAccount.balanceSdg, 2500, 'Recipient balance must be 1000 + 1500 = 2500 SDG');
  assert.equal(recipientLookup.bankAccount.transactions[0].type, 'transfer_in');

  // 8. 3D Bank Hesabi Branch Structure Validation
  const physics = new PhysicsSystem();
  const interactions = new InteractionSystem();
  const assets = new AssetManager();
  const bankBranch = new BankBranchBuilder(assets, physics, interactions);
  const charBuilder = new CharacterBuilder(assets);
  await bankBranch.buildAsync(charBuilder);

  assert.ok(bankBranch.group.children.length > 5, 'Bank branch 3D group must contain architecture and props');
  assert.equal(interactions.getById('bank_branch_teller')?.type, 'bank_teller');
  assert.equal(interactions.getById('bank_branch_atm')?.type, 'bank_atm');

  bankBranch.dispose();
  physics.dispose();
  console.log('PASS: Test D (Unique National ID, Bank Hesabi & Unified Time)');
}

async function main() {
  await runTestA_Camera();
  await runTestB_Character();
  await runTestC_HouseAndShop();
  await runTestD_NationalIdAndBanking();
  console.log('ALL AUTOMATED ENGINE CHECKS (A, B, C, D) PASSED!');
}

main().catch((err) => {
  console.error('STABILITY CHECK FAILED:', err);
  process.exit(1);
});
