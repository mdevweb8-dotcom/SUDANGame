import * as THREE from 'three';
import { PhysicsSystem } from '../physics/PhysicsSystem';
import { InteractionSystem } from './InteractionSystem';
import { CharacterBuilder, CharacterRig } from '../character/CharacterBuilder';
import { AnimationStateMachine } from '../character/AnimationStateMachine';
import { SHOP_CUSTOMERS, ShopCustomerStory } from '../../data/economyCatalog';
import { ShopWorkProgress } from '../../types/player';

export const SOUQ_SHOP_BOUNDS = {
  centerX: 22.0,
  centerZ: 38.2,
  minX: 17.2,
  maxX: 26.8,
  minZ: 34.4,
  maxZ: 42.4,
  doorPos: { x: 22.0, y: 0.03, z: 34.4 },
  bossPos: { x: 20.6, y: 0.03, z: 39.4, yaw: 0 },
  supplierPos: { x: 17.4, y: 0.025, z: 32.6, yaw: 0.45 },
  customerCounterPos: { x: 20.6, y: 0.03, z: 37.0, yaw: Math.PI },
  customerQueueStartPos: { x: 20.6, y: 0.025, z: 32.5 },
  shelfDropPos: { x: 25.4, y: 0.03, z: 38.0 },
  backStoragePos: { x: 24.6, y: 0.03, z: 40.8 },
  deliveryCratePos: { x: 18.6, y: 0.025, z: 33.0 },
  broomPos: { x: 25.2, y: 0.03, z: 35.2 },
  debtCollectorPos: { x: -12.2, y: 0, z: 66.8, yaw: 0 },
};

function createShopSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Rich Sudanese traditional market sign with teal-green background and gold border
    ctx.fillStyle = '#064e3b';
    ctx.fillRect(0, 0, 512, 128);

    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 500, 116);

    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, 484, 100);

    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 36px "IBM Plex Sans Arabic", "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('بقالة وبرادات الحاج بابكر', 256, 52);

    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 20px "IBM Plex Sans Arabic", "Cairo", sans-serif';
    ctx.fillText('السوق الشعبي · مواد تموينية وخضار طازج', 256, 92);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShelfProductMesh(color: string, type: 'sack' | 'can' | 'bottle' | 'box'): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });

  if (type === 'sack') {
    const sack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.28), mat);
    sack.position.y = 0.22;
    g.add(sack);
  } else if (type === 'can') {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.22, 10), mat);
    can.position.y = 0.11;
    g.add(can);
  } else if (type === 'bottle') {
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.28, 10), mat);
    bottle.position.y = 0.14;
    g.add(bottle);
  } else {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.16), mat);
    box.position.y = 0.09;
    g.add(box);
  }
  return g;
}

export class SouqShopBuilder {
  public readonly group = new THREE.Group();

  // Doors & Lights
  private doorPivotL = new THREE.Group();
  private doorPivotR = new THREE.Group();
  private doorOpen = false;
  private doorAngle = 0;
  private lightsOn = false;
  private lightSwitchLedMat!: THREE.MeshStandardMaterial;

  // Interior light & bulb
  private interiorLight: THREE.PointLight | null = null;
  private bulbMat!: THREE.MeshStandardMaterial;

  // Task 1: Broom, Dust Piles, Counter Stains, Trash
  private broomWorldMesh!: THREE.Group;
  private hasBroomInShop = true;
  private dustPiles: { id: string; mesh: THREE.Mesh; swept: boolean; x: number; z: number }[] = [];
  private counterStainGroup = new THREE.Group();
  private counterCleaned = false;
  private trashBags: { id: string; mesh: THREE.Group; collected: boolean; x: number; z: number }[] = [];

  // Task 2: Loose items on floor, Shelves, 2 Refrigerators, Weighing Scale
  private looseItems: { id: string; mesh: THREE.Group; picked: boolean; x: number; z: number }[] = [];
  private shelfRestockedVisuals: THREE.Group[] = [];
  private fridgeChecked = false;
  private scaleChecked = false;

  // Task 3: Delivery Crates (3 crates) & Supplier NPC
  private deliveryCrateMeshes: THREE.Group[] = [];
  private crateStockedMeshes: THREE.Group[] = [];
  private cratesPickedCount = 0;
  private cratesStoredCount = 0;
  public supplierRig: CharacterRig | null = null;
  public supplierAnimator: AnimationStateMachine = new AnimationStateMachine();

  // Task 4: Cash Register
  private cashRegisterMesh!: THREE.Object3D;

  // Boss NPC Haji Babiker
  public bossRig: CharacterRig | null = null;
  public bossAnimator: AnimationStateMachine = new AnimationStateMachine();
  private bossSpeechSprite!: THREE.Sprite;

  // Customer NPC (Part 3)
  public customerRig: CharacterRig | null = null;
  public customerAnimator: AnimationStateMachine = new AnimationStateMachine();
  public currentCustomer: ShopCustomerStory | null = null;
  public customerWaiting = false;
  private customerMeshGroup = new THREE.Group();
  private customerWalkTimer = 0;

  // Debt Collector NPC (عصام الدائن)
  public collectorRig: CharacterRig | null = null;
  public collectorAnimator: AnimationStateMachine = new AnimationStateMachine();
  public collectorGroup = new THREE.Group();

  constructor(
    private physics: PhysicsSystem,
    private interactions: InteractionSystem,
    private isLowPower: boolean
  ) {
    this.group.name = 'SouqShaabiShopRoot';
  }

  public async buildAsync(charBuilder: CharacterBuilder): Promise<void> {
    this.buildArchitecture();
    this.buildInteriorFurnishings();
    this.buildWorkTaskProps();
    await this.spawnBossNpc(charBuilder);
    await this.spawnSupplierNpc(charBuilder);
    await this.spawnCustomerNpc(charBuilder);
    await this.spawnDebtCollectorNpc(charBuilder);
  }

  private buildArchitecture(): void {
    const { minX, maxX, minZ, maxZ, centerX, centerZ, doorPos } = SOUQ_SHOP_BOUNDS;
    const width = maxX - minX; // 9.6m
    const depth = maxZ - minZ; // 8.0m
    const wallH = 3.5;

    const wallMat = new THREE.MeshStandardMaterial({ color: '#cfba9b', roughness: 0.92 });
    const blueTrimMat = new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.65 });
    const floorMat = new THREE.MeshStandardMaterial({ color: '#8c7e6c', roughness: 0.88 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#543823', roughness: 0.82 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#4b5563', roughness: 0.85, metalness: 0.35 });

    // Shop Foundation Floor (top = 0.03m, registered as floorSlab)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, depth), floorMat);
    floor.position.set(centerX, 0.01, centerZ);
    floor.receiveShadow = true;
    this.group.add(floor);
    this.physics.addFloorSlab({
      id: 'shop_floor_slab',
      minX,
      maxX,
      minY: -0.05,
      maxY: 0.03,
      minZ,
      maxZ,
    });

    // Front market apron / sidewalk extending south toward Boulevard 2 (polygonOffset prevents road z-fighting)
    const apronMat = new THREE.MeshStandardMaterial({
      color: '#8c7e6c',
      roughness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const apron = new THREE.Mesh(new THREE.BoxGeometry(width + 2.0, 0.006, 3.8), apronMat);
    apron.position.set(centerX, 0.008, minZ - 1.9);
    apron.receiveShadow = true;
    this.group.add(apron);

    // Weathered corrugated roof canopy (overlaps wall top by 1cm to prevent corner sky slivers)
    const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, 0.18, depth + 0.6), roofMat);
    roof.position.set(centerX, wallH + 0.08, centerZ);
    roof.castShadow = true;
    this.group.add(roof);
    this.physics.addStaticBox(
      {
        id: 'shop_roof_col',
        minX: minX - 0.3,
        maxX: maxX + 0.3,
        minY: wallH - 0.04,
        maxY: wallH + 0.3,
        minZ: minZ - 0.3,
        maxZ: maxZ + 0.3,
      },
      true,
      false
    );

    // Front corrugated sun-shade awning projecting over the entrance
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.8, 0.08, 2.2),
      new THREE.MeshStandardMaterial({ color: '#047857', roughness: 0.5, metalness: 0.25 })
    );
    awning.position.set(centerX, wallH - 0.2, minZ - 1.1);
    awning.rotation.x = 0.12;
    awning.castShadow = true;
    this.group.add(awning);
    this.physics.addStaticBox(
      {
        id: 'shop_awning_col',
        minX: minX - 0.4,
        maxX: maxX + 0.4,
        minY: wallH - 0.45,
        maxY: wallH + 0.05,
        minZ: minZ - 2.2,
        maxZ: minZ,
      },
      true,
      false
    );

    const addWall = (
      id: string,
      wx: number,
      wy: number,
      wz: number,
      sx: number,
      sy: number,
      sz: number,
      blocksPlayer = true,
      blocksCamera = true
    ) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), wallMat);
      m.position.set(wx, wy, wz);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
      if (blocksPlayer || blocksCamera) {
        this.physics.addStaticBox(
          {
            id,
            minX: wx - sx * 0.5,
            maxX: wx + sx * 0.5,
            minY: wy - sy * 0.5,
            maxY: wy + sy * 0.5,
            minZ: wz - sz * 0.5,
            maxZ: wz + sz * 0.5,
          },
          blocksCamera,
          blocksPlayer
        );
      }
    };

    // North Back Wall (full outer corner span)
    addWall('shop_wall_back', centerX, wallH * 0.5, maxZ, width + 0.26, wallH, 0.26);
    // West Wall (trimmed inside front/back corner thickness)
    addWall('shop_wall_west', minX, wallH * 0.5, centerZ, 0.26, wallH, depth - 0.26);
    // East Wall (trimmed inside front/back corner thickness)
    addWall('shop_wall_east', maxX, wallH * 0.5, centerZ, 0.26, wallH, depth - 0.26);

    // South Front Wall with wide 2.4m central shop entrance [doorPos.x - 1.2 .. doorPos.x + 1.2]
    const leftWidth = doorPos.x - 1.2 - minX + 0.13; // includes outer corner thickness
    const rightWidth = maxX - (doorPos.x + 1.2) + 0.13;
    addWall('shop_wall_front_l', minX - 0.13 + leftWidth * 0.5, wallH * 0.5, minZ, leftWidth, wallH, 0.26);
    addWall('shop_wall_front_r', maxX + 0.13 - rightWidth * 0.5, wallH * 0.5, minZ, rightWidth, wallH, 0.26);
    addWall('shop_wall_front_lintel', doorPos.x, 2.9, minZ, 2.44, 1.2, 0.26, false, true);

    // Prominent Shop Signboard above entrance (camera-blocking only)
    const signTex = createShopSignTexture();
    const signMesh = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 1.05, 0.12),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 })
    );
    signMesh.position.set(doorPos.x, 3.25, minZ - 0.2);
    this.group.add(signMesh);
    this.physics.addStaticBox(
      {
        id: 'shop_sign_col',
        minX: doorPos.x - 2.1,
        maxX: doorPos.x + 2.1,
        minY: 2.7,
        maxY: 3.8,
        minZ: minZ - 0.3,
        maxZ: minZ - 0.1,
      },
      true,
      false
    );

    // Double folding / opening wooden entrance doors
    this.doorPivotL.position.set(doorPos.x - 1.2, 0.03, minZ);
    const leafL = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.3, 0.08), woodMat);
    leafL.position.set(0.6, 1.15, 0);
    leafL.castShadow = true;
    this.doorPivotL.add(leafL);

    this.doorPivotR.position.set(doorPos.x + 1.2, 0.03, minZ);
    const leafR = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.3, 0.08), woodMat);
    leafR.position.set(-0.6, 1.15, 0);
    leafR.castShadow = true;
    this.doorPivotR.add(leafR);

    this.group.add(this.doorPivotL);
    this.group.add(this.doorPivotR);

    // Start with closed door collider
    this.syncDoorCollider();
    this.interactions.register({
      id: 'shop_front_door',
      type: 'shop_door',
      labelAr: 'باب بقالة الحاج بابكر',
      actionLabelAr: 'فتح باب الدكان',
      position: new THREE.Vector3(doorPos.x, 0, minZ),
      radius: 2.6,
    });

    // Wall Light Switch inside entrance (x = doorPos.x + 1.48, z = minZ + 0.22)
    const switchPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.24, 0.08),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.4 })
    );
    switchPlate.position.set(doorPos.x + 1.5, 1.35, minZ + 0.17);
    this.group.add(switchPlate);

    this.lightSwitchLedMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 0.8,
    });
    const switchLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.09), this.lightSwitchLedMat);
    switchLed.position.set(doorPos.x + 1.5, 1.38, minZ + 0.18);
    this.group.add(switchLed);

    this.interactions.register({
      id: 'shop_light_switch',
      type: 'shop_light_switch',
      labelAr: 'مفتاح إنارة الدكان',
      actionLabelAr: 'تشغيل إنارة الدكان',
      position: new THREE.Vector3(doorPos.x + 1.5, 0, minZ + 0.55),
      radius: 2.1,
    });

    // Warm ceiling fluorescent tube fixtures & point light (starts OFF until switched on)
    this.bulbMat = new THREE.MeshStandardMaterial({
      color: '#fffbeb',
      emissive: '#fef08a',
      emissiveIntensity: 0,
    });
    for (const lz of [37.0, 40.0]) {
      const tube = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.15), this.bulbMat);
      tube.position.set(centerX, wallH - 0.1, lz);
      this.group.add(tube);
    }

    if (!this.isLowPower) {
      this.interiorLight = new THREE.PointLight(0xfff3d4, 0, 16.0, 1.3);
      this.interiorLight.position.set(centerX, 2.9, centerZ);
      this.group.add(this.interiorLight);
    }
  }

  private buildInteriorFurnishings(): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: '#543823', roughness: 0.82 });
    const metalMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.45, metalness: 0.75 });

    // 1. Counter (طاولة الكاشير والبيع) at x = 19.5 .. 22.2, z = 38.2
    const counterBody = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 0.72), woodMat);
    counterBody.position.set(20.8, 0.475, 38.2);
    counterBody.castShadow = true;
    counterBody.receiveShadow = true;
    this.group.add(counterBody);

    const counterTop = new THREE.Mesh(
      new THREE.BoxGeometry(2.7, 0.06, 0.78),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 })
    );
    counterTop.position.set(20.8, 0.97, 38.2);
    this.group.add(counterTop);

    this.physics.addStaticBox({
      id: 'shop_counter_col',
      minX: 19.4,
      maxX: 22.2,
      minY: 0,
      maxY: 1.1,
      minZ: 37.8,
      maxZ: 38.6,
    });

    // 2. Large West Goods Shelf Unit (x = 17.64, clear of west wall)
    for (const sz of [36.5, 39.0, 41.0]) {
      const shelfUnit = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.4, 2.2), woodMat);
      shelfUnit.position.set(17.64, 1.2, sz);
      shelfUnit.castShadow = true;
      this.group.add(shelfUnit);

      this.physics.addStaticBox({
        id: `shop_shelf_w_${sz}`,
        minX: 17.34,
        maxX: 17.94,
        minY: 0,
        maxY: 2.5,
        minZ: sz - 1.1,
        maxZ: sz + 1.1,
      });

      // Products on shelf: sacks of sugar, tea boxes, cooking oil cans
      for (let lvl = 0; lvl < 3; lvl++) {
        const prod = createShelfProductMesh(
          lvl === 0 ? '#f59e0b' : lvl === 1 ? '#0284c7' : '#10b981',
          lvl === 0 ? 'sack' : lvl === 1 ? 'box' : 'can'
        );
        prod.position.set(17.88, 0.45 + lvl * 0.72, sz - 0.4 + lvl * 0.3);
        this.group.add(prod);
      }
    }

    // 3. East Goods Shelf Unit (x = 26.16, clear of east wall)
    for (const sz of [36.5, 39.0, 41.0]) {
      const shelfUnit = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.4, 2.2), woodMat);
      shelfUnit.position.set(26.16, 1.2, sz);
      shelfUnit.castShadow = true;
      this.group.add(shelfUnit);

      this.physics.addStaticBox({
        id: `shop_shelf_e_${sz}`,
        minX: 25.86,
        maxX: 26.46,
        minY: 0,
        maxY: 2.5,
        minZ: sz - 1.1,
        maxZ: sz + 1.1,
      });
    }

    // Target empty shelf slot where player stocks items during Task 2
    const emptyShelfSlot = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.08, 1.4),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.5 })
    );
    emptyShelfSlot.position.set(25.4, 0.9, 38.0);
    this.group.add(emptyShelfSlot);
    this.physics.addStaticBox({
      id: 'shop_target_shelf_col',
      minX: 25.07,
      maxX: 25.73,
      minY: 0.78,
      maxY: 1.28,
      minZ: 37.3,
      maxZ: 38.7,
    });

    this.interactions.register({
      id: 'shop_target_shelf',
      type: 'shop_shelf',
      labelAr: 'رف البضائع الفارغ',
      actionLabelAr: 'رص البضاعة على الرف',
      position: new THREE.Vector3(25.4, 0, 38.0),
      radius: 2.2,
    });

    // 3 visual products added onto empty shelf slot as restocked
    for (let r = 0; r < 3; r++) {
      const prod = createShelfProductMesh(r === 0 ? '#b45309' : r === 1 ? '#e11d48' : '#2563eb', 'box');
      prod.position.set(25.4, 0.96, 37.6 + r * 0.4);
      prod.visible = false;
      this.group.add(prod);
      this.shelfRestockedVisuals.push(prod);
    }

    // Cash Register on counter
    const registerBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.28, 0.44),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.65 })
    );
    registerBody.position.set(21.4, 1.14, 38.2);
    registerBody.castShadow = true;
    this.group.add(registerBody);

    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.22, 0.04),
      new THREE.MeshStandardMaterial({ color: '#059669', emissive: '#10b981', emissiveIntensity: 0.5 })
    );
    screen.position.set(21.4, 1.34, 38.16);
    screen.rotation.x = -0.22;
    this.group.add(screen);

    this.cashRegisterMesh = registerBody;
    this.interactions.register({
      id: 'shop_cash_register',
      type: 'shop_register',
      labelAr: 'صندوق الكاشير والمال',
      actionLabelAr: 'تجهيز الصندوق / جرد الحسابات',
      position: new THREE.Vector3(21.4, 0, 37.5),
      radius: 2.0,
    });

    // Weighing Scale (ميزان البضائع) on west end of counter
    const scaleGroup = new THREE.Group();
    scaleGroup.position.set(20.0, 1.0, 38.2);
    const scaleBase = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.34), metalMat);
    scaleBase.position.y = 0.045;
    scaleGroup.add(scaleBase);
    const scalePan = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.03, 0.28),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.25, metalness: 0.85 })
    );
    scalePan.position.y = 0.11;
    scaleGroup.add(scalePan);
    const scaleDial = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.12, 0.04),
      new THREE.MeshStandardMaterial({ color: '#064e3b', emissive: '#10b981', emissiveIntensity: 0.35 })
    );
    scaleDial.position.set(0, 0.14, 0.18);
    scaleGroup.add(scaleDial);
    this.group.add(scaleGroup);

    this.interactions.register({
      id: 'shop_counter_scale',
      type: 'shop_scale',
      labelAr: 'ميزان البضائع الرقمي',
      actionLabelAr: 'فحص ومعايرة الميزان',
      position: new THREE.Vector3(20.0, 0, 37.5),
      radius: 1.9,
    });

    // 2 Display Refrigerators (ثلاجات البقالة) along north-center wall (x=22.4, x=23.5, z=41.6)
    const fridgeBodyMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.4 });
    const fridgeGlassMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 0.22,
      roughness: 0.15,
      transparent: true,
      opacity: 0.65,
    });
    for (const fx of [22.35, 23.45]) {
      const fGroup = new THREE.Group();
      fGroup.position.set(fx, 0.03, 41.65);

      const fBody = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.1, 0.72), fridgeBodyMat);
      fBody.position.y = 1.05;
      fBody.castShadow = true;
      fGroup.add(fBody);

      const fGlass = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.5, 0.04), fridgeGlassMat);
      fGlass.position.set(0, 1.12, -0.36);
      fGroup.add(fGlass);

      // Cold drink bottles visible inside fridge window
      for (let r = 0; r < 3; r++) {
        for (let c = -1; c <= 1; c++) {
          const drink = createShelfProductMesh(
            r === 0 ? '#dc2626' : r === 1 ? '#16a34a' : '#2563eb',
            'bottle'
          );
          drink.position.set(c * 0.2, 0.55 + r * 0.42, -0.22);
          fGroup.add(drink);
        }
      }
      this.group.add(fGroup);

      this.physics.addStaticBox({
        id: `shop_fridge_col_${fx}`,
        minX: fx - 0.5,
        maxX: fx + 0.5,
        minY: 0,
        maxY: 2.2,
        minZ: 41.25,
        maxZ: 42.1,
      });
    }

    this.interactions.register({
      id: 'shop_fridge_check',
      type: 'shop_fridge',
      labelAr: 'برادات المشروبات والألبان (2)',
      actionLabelAr: 'فحص وترتيب البرادات',
      position: new THREE.Vector3(22.9, 0, 40.8),
      radius: 2.2,
    });

    // Haji Babiker boss dialogue prompt
    this.interactions.register({
      id: 'shop_boss_babiker',
      type: 'shop_boss',
      labelAr: 'الحاج بابكر (صاحب الدكان)',
      actionLabelAr: 'تحدث مع صاحب الدكان',
      position: new THREE.Vector3(20.6, 0, 37.8),
      radius: 2.3,
    });
  }

  private buildWorkTaskProps(): void {
    const strawMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.95 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 });
    const dustMat = new THREE.MeshStandardMaterial({ color: '#92806b', roughness: 0.98 });

    // 1. Traditional Sudanese Broom (مقشاشة) in front corner
    this.broomWorldMesh = new THREE.Group();
    this.broomWorldMesh.position.set(25.2, 0.03, 35.2);

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.3, 8), woodMat);
    handle.position.y = 0.65;
    this.broomWorldMesh.add(handle);

    const bristles = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 8), strawMat);
    bristles.position.y = 0.17;
    this.broomWorldMesh.add(bristles);

    this.broomWorldMesh.rotation.z = -0.15;
    this.group.add(this.broomWorldMesh);

    this.interactions.register({
      id: 'shop_broom_prop',
      type: 'shop_broom',
      labelAr: 'المقشاشة (أداة الكنس)',
      actionLabelAr: 'شيل المقشاشة لكنس المحل',
      position: new THREE.Vector3(25.2, 0, 35.2),
      radius: 1.9,
    });

    // 3 Dust piles on shop floor
    const pileCoords = [
      { id: 'dust_1', x: 22.0, z: 36.5 },
      { id: 'dust_2', x: 23.2, z: 38.0 },
      { id: 'dust_3', x: 21.4, z: 39.5 },
    ];
    for (const p of pileCoords) {
      const d = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.35, 0.03, 10), dustMat);
      d.position.set(p.x, 0.045, p.z);
      this.group.add(d);
      this.dustPiles.push({ ...p, mesh: d, swept: false });

      this.interactions.register({
        id: p.id,
        type: 'shop_dust_pile',
        labelAr: 'كوم غبار على الأرض',
        actionLabelAr: 'كنس الغبار بالمقشاشة',
        position: new THREE.Vector3(p.x, 0, p.z),
        radius: 1.8,
      });
    }

    // 2. Counter Cleaning Stain Spots on counter top
    const stainMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 });
    for (const sx of [-0.28, 0.14]) {
      const stain = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.015, 10), stainMat);
      stain.position.set(20.7 + sx, 1.005, 38.2);
      this.counterStainGroup.add(stain);
    }
    this.group.add(this.counterStainGroup);

    this.interactions.register({
      id: 'shop_counter_clean_spot',
      type: 'shop_counter_clean',
      labelAr: 'طاولة الكاشير (بقع غبار)',
      actionLabelAr: 'مسح وتنظيف الطاولة',
      position: new THREE.Vector3(20.7, 0, 37.4),
      radius: 1.9,
    });

    // 3. 2 Trash Bags (أكياس قمامة) on shop floor
    const trashMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.85 });
    const tieMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5 });
    const trashCoords = [
      { id: 'shop_trash_1', x: 24.6, z: 36.2 },
      { id: 'shop_trash_2', x: 19.3, z: 36.0 },
    ];
    for (const t of trashCoords) {
      const tg = new THREE.Group();
      tg.position.set(t.x, 0.03, t.z);
      const bag = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), trashMat);
      bag.scale.set(1.1, 0.9, 1.0);
      bag.position.y = 0.18;
      bag.castShadow = true;
      tg.add(bag);
      const knot = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.08, 7), tieMat);
      knot.position.y = 0.36;
      tg.add(knot);
      this.group.add(tg);
      this.trashBags.push({ ...t, mesh: tg, collected: false });

      this.interactions.register({
        id: t.id,
        type: 'shop_trash',
        labelAr: 'كيس قمامة في الدكان',
        actionLabelAr: 'جمع وإخراج القمامة',
        position: new THREE.Vector3(t.x, 0, t.z),
        radius: 1.8,
      });
    }

    // 4. 3 Loose items on floor for Task 2
    const looseCoords = [
      { id: 'loose_item_1', x: 23.8, z: 36.8, color: '#b45309' },
      { id: 'loose_item_2', x: 24.2, z: 38.5, color: '#e11d48' },
      { id: 'loose_item_3', x: 22.6, z: 40.2, color: '#2563eb' },
    ];
    for (const c of looseCoords) {
      const box = createShelfProductMesh(c.color, 'box');
      box.position.set(c.x, 0.03, c.z);
      this.group.add(box);
      this.looseItems.push({ id: c.id, mesh: box, picked: false, x: c.x, z: c.z });

      this.interactions.register({
        id: c.id,
        type: 'shop_loose_item',
        labelAr: 'صندوق بضائع على الأرض',
        actionLabelAr: 'شيل الصندوق لرصه على الرف',
        position: new THREE.Vector3(c.x, 0, c.z),
        radius: 1.8,
      });
    }

    // 5. Receiving Zone (منطقة الاستلام) Pallet + 3 Delivery Crates outside
    const pallet = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.09, 1.5),
      new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.9 })
    );
    pallet.position.set(18.6, 0.05, 33.0);
    pallet.receiveShadow = true;
    this.group.add(pallet);
    this.physics.addStaticBox({
      id: 'shop_pallet_col',
      minX: 17.5,
      maxX: 19.7,
      minY: 0,
      maxY: 0.52,
      minZ: 32.25,
      maxZ: 33.75,
    });

    const crateCoords = [
      { x: 18.0, z: 33.0 },
      { x: 18.7, z: 33.0 },
      { x: 19.35, z: 33.0 },
    ];
    for (let i = 0; i < crateCoords.length; i++) {
      const cg = new THREE.Group();
      cg.position.set(crateCoords[i].x, 0.095, crateCoords[i].z);
      const crateBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.46, 0.5),
        new THREE.MeshStandardMaterial({ color: '#7c4a24', roughness: 0.85 })
      );
      crateBox.position.y = 0.23;
      crateBox.castShadow = true;
      cg.add(crateBox);
      const strap = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.07, 0.52),
        new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.5 })
      );
      strap.position.y = 0.23;
      cg.add(strap);
      this.group.add(cg);
      this.deliveryCrateMeshes.push(cg);

      const stocked = cg.clone();
      stocked.position.set(24.75, 0.05 + i * 0.48, 41.2);
      stocked.visible = false;
      this.group.add(stocked);
      this.crateStockedMeshes.push(stocked);
    }

    this.interactions.register({
      id: 'shop_delivery_crate',
      type: 'shop_delivery_crate',
      labelAr: 'شحنة المورد (منطقة الاستلام)',
      actionLabelAr: 'حمل كرتونة للمخزن الخلفي',
      position: new THREE.Vector3(18.6, 0, 33.0),
      radius: 2.3,
    });

    // Back storage area pad & zone marker inside north-east corner (مخزن خلفي)
    const storagePad = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.016, 1.8),
      new THREE.MeshStandardMaterial({ color: '#ca8a04', roughness: 0.75 })
    );
    storagePad.position.set(24.75, 0.042, 41.2);
    this.group.add(storagePad);

    this.interactions.register({
      id: 'shop_storage_drop',
      type: 'shop_storage_drop',
      labelAr: 'المخزن الخلفي للدكان',
      actionLabelAr: 'تنزيل الكرتونة في المخزن',
      position: new THREE.Vector3(24.6, 0, 40.8),
      radius: 2.2,
    });
  }

  private async spawnSupplierNpc(charBuilder: CharacterBuilder): Promise<void> {
    const { supplierPos } = SOUQ_SHOP_BOUNDS;
    this.supplierRig = charBuilder.buildSync(
      {
        id: 'npc_shop_supplier',
        appearance: {
          gender: 'male',
          skinTone: '#7c4b27',
          faceShape: 'oval',
          hairStyle: 'short_fade',
          hairColor: '#18181b',
          beardStyle: 'stubble',
          eyebrowStyle: 'natural',
          facialDetail: 'none',
          heightMeters: 1.77,
        },
        outfit: {
          top: 'work_vest',
          topColor: '#1d4ed8',
          bottom: 'work_cargo',
          bottomColor: '#1e293b',
          footwear: 'work_boots',
          footwearColor: '#292524',
          headwear: 'none',
          headwearColor: '#1d4ed8',
          accessory: 'none',
        },
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        assetId: 'supplier_abualfadl',
        title: 'المورد أبو الفضل',
        glbUrl: 'procedural://sudan_humanoid',
        thumbnailUrl: '',
        name: 'أبو الفضل',
        hairStyle: 'قصير',
        hairColor: '#18181b',
        skinColor: '#7c4b27',
        mustacheStyle: 'شنب خفيف',
        clothingStyle: 'ملابس عمال',
        clothingColor: '#1d4ed8',
        pantsStyle: 'قماش',
        shoesStyle: 'جزمة',
        heightScale: 1.0,
        bulkScale: 1.02,
      }
    );
    this.supplierRig.root.position.set(supplierPos.x, supplierPos.y, supplierPos.z);
    this.supplierRig.root.rotation.y = supplierPos.yaw;
    this.group.add(this.supplierRig.root);

    this.interactions.register({
      id: 'shop_supplier_npc',
      type: 'shop_supplier',
      labelAr: 'المورد أبو الفضل (منطقة الاستلام)',
      actionLabelAr: 'مراجعة الفاتورة واستلام الشحنة',
      position: new THREE.Vector3(supplierPos.x, 0, supplierPos.z),
      radius: 2.3,
    });
  }

  private async spawnBossNpc(charBuilder: CharacterBuilder): Promise<void> {
    const { bossPos } = SOUQ_SHOP_BOUNDS;
    this.bossRig = charBuilder.buildSync(
      {
        id: 'npc_boss_babiker',
        appearance: {
          gender: 'male',
          skinTone: '#6a3c1f',
          faceShape: 'oval',
          hairStyle: 'short_fade',
          hairColor: '#3f3f46',
          beardStyle: 'trimmed_full',
          eyebrowStyle: 'natural',
          facialDetail: 'none',
          heightMeters: 1.78,
        },
        outfit: {
          top: 'sudanese_jalabiya',
          topColor: '#faf8f5',
          bottom: 'traditional_sirwal',
          bottomColor: '#faf8f5',
          footwear: 'sudanese_markoub',
          footwearColor: '#78350f',
          headwear: 'embroidered_tagia',
          headwearColor: '#faf8f5',
          accessory: 'none',
        },
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        assetId: 'boss_babiker',
        title: 'الحاج بابكر',
        glbUrl: 'procedural://sudan_humanoid',
        thumbnailUrl: '',
        name: 'الحاج بابكر',
        hairStyle: 'طاقية',
        hairColor: '#3f3f46',
        skinColor: '#6a3c1f',
        mustacheStyle: 'لحية',
        clothingStyle: 'جلابية',
        clothingColor: '#faf8f5',
        pantsStyle: 'جلابية',
        shoesStyle: 'سفنجة',
        heightScale: 1.02,
        bulkScale: 1.05,
      }
    );
    this.bossRig.root.position.set(bossPos.x, bossPos.y, bossPos.z);
    this.bossRig.root.rotation.y = bossPos.yaw;
    this.group.add(this.bossRig.root);

    // Nametag
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(6, 78, 59, 0.9)';
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 3;
      ctx.fillRect(8, 8, 240, 48);
      ctx.strokeRect(8, 8, 240, 48);
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 22px "IBM Plex Sans Arabic", "Cairo", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('الحاج بابكر · صاحب البقالة', 128, 32);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sprite.position.set(0, 2.14, 0);
    sprite.scale.set(1.5, 0.38, 1);
    this.bossRig.root.add(sprite);
    this.bossSpeechSprite = sprite;
  }

  private async spawnCustomerNpc(charBuilder: CharacterBuilder): Promise<void> {
    const { customerQueueStartPos } = SOUQ_SHOP_BOUNDS;
    this.customerMeshGroup.position.set(customerQueueStartPos.x, 0, customerQueueStartPos.z);
    this.group.add(this.customerMeshGroup);

    this.customerRig = charBuilder.buildSync(
      {
        id: 'npc_shop_customer',
        appearance: {
          gender: 'female',
          skinTone: '#7c4d2d',
          faceShape: 'oval',
          hairStyle: 'swept_back',
          hairColor: '#18181b',
          beardStyle: 'none',
          eyebrowStyle: 'natural',
          facialDetail: 'none',
          heightMeters: 1.72,
        },
        outfit: {
          top: 'sudanese_jalabiya',
          topColor: '#0284c7',
          bottom: 'traditional_sirwal',
          bottomColor: '#0369a1',
          footwear: 'sudanese_markoub',
          footwearColor: '#451a03',
          headwear: 'none',
          headwearColor: '#0284c7',
          accessory: 'none',
        },
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        assetId: 'shop_customer',
        title: 'زبون الدكان',
        glbUrl: 'procedural://sudan_humanoid',
        thumbnailUrl: '',
        name: 'زبون الدكان',
        hairStyle: 'طويل',
        hairColor: '#18181b',
        skinColor: '#7c4d2d',
        mustacheStyle: 'بدون',
        clothingStyle: 'توب سوداني',
        clothingColor: '#0284c7',
        pantsStyle: 'قماش',
        shoesStyle: 'سفنجة',
        heightScale: 0.98,
        bulkScale: 0.96,
      }
    );
    this.customerMeshGroup.add(this.customerRig.root);
    this.customerMeshGroup.visible = false;
  }

  private async spawnDebtCollectorNpc(charBuilder: CharacterBuilder): Promise<void> {
    const { debtCollectorPos } = SOUQ_SHOP_BOUNDS;
    this.collectorGroup.position.set(debtCollectorPos.x, 0, debtCollectorPos.z);
    this.collectorGroup.rotation.y = debtCollectorPos.yaw;
    this.group.add(this.collectorGroup);

    this.collectorRig = charBuilder.buildSync(
      {
        id: 'npc_debt_collector',
        appearance: {
          gender: 'male',
          skinTone: '#5c3519',
          faceShape: 'angular',
          hairStyle: 'short_fade',
          hairColor: '#18181b',
          beardStyle: 'goatee',
          eyebrowStyle: 'thick',
          facialDetail: 'none',
          heightMeters: 1.84,
        },
        outfit: {
          top: 'casual_shirt',
          topColor: '#450a0a',
          bottom: 'work_cargo',
          bottomColor: '#1c1917',
          footwear: 'work_boots',
          footwearColor: '#0c0a09',
          headwear: 'none',
          headwearColor: '#450a0a',
          accessory: 'leather_watch',
        },
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        assetId: 'debt_collector',
        title: 'عصام الدائن',
        glbUrl: 'procedural://sudan_humanoid',
        thumbnailUrl: '',
        name: 'عصام الدائن',
        hairStyle: 'قصير',
        hairColor: '#18181b',
        skinColor: '#5c3519',
        mustacheStyle: 'شنب تقيل',
        clothingStyle: 'قميص',
        clothingColor: '#450a0a',
        pantsStyle: 'قماش',
        shoesStyle: 'جزمة',
        heightScale: 1.05,
        bulkScale: 1.08,
      }
    );
    this.collectorGroup.add(this.collectorRig.root);

    // Debt collector prompt
    this.interactions.register({
      id: 'debt_collector_npc',
      type: 'debt_collector',
      labelAr: 'عصام الدائن (محصل الديون)',
      actionLabelAr: 'مراجعة وسداد الدين',
      position: new THREE.Vector3(debtCollectorPos.x, 0, debtCollectorPos.z),
      radius: 2.5,
    });
  }

  public isDoorOpen(): boolean {
    return this.doorOpen;
  }

  public isLightsOn(): boolean {
    return this.lightsOn;
  }

  public toggleDoor(): boolean {
    this.doorOpen = !this.doorOpen;
    this.syncDoorCollider();
    this.interactions.updateLabel(
      'shop_front_door',
      this.doorOpen ? 'إغلاق باب الدكان' : 'فتح باب الدكان'
    );
    return this.doorOpen;
  }

  public toggleLights(): boolean {
    this.lightsOn = !this.lightsOn;
    this.syncLightsVisuals();
    return this.lightsOn;
  }

  private syncLightsVisuals(): void {
    this.interactions.updateLabel(
      'shop_light_switch',
      this.lightsOn ? 'إطفاء إنارة الدكان' : 'تشغيل إنارة الدكان'
    );
    if (this.lightSwitchLedMat) {
      this.lightSwitchLedMat.color.set(this.lightsOn ? '#10b981' : '#ef4444');
      this.lightSwitchLedMat.emissive.set(this.lightsOn ? '#10b981' : '#ef4444');
    }
  }

  private syncDoorCollider(): void {
    const { doorPos } = SOUQ_SHOP_BOUNDS;
    if (this.doorOpen) {
      this.physics.removeStaticBox('shop_door_col');
      this.physics.addStaticBox({
        id: 'shop_door_open_l_col',
        minX: 20.72,
        maxX: 20.96,
        minY: 0,
        maxY: 2.38,
        minZ: 33.18,
        maxZ: 34.42,
      });
      this.physics.addStaticBox({
        id: 'shop_door_open_r_col',
        minX: 23.04,
        maxX: 23.28,
        minY: 0,
        maxY: 2.38,
        minZ: 33.18,
        maxZ: 34.42,
      });
    } else {
      this.physics.removeStaticBox('shop_door_open_l_col');
      this.physics.removeStaticBox('shop_door_open_r_col');
      this.physics.addStaticBox({
        id: 'shop_door_col',
        minX: doorPos.x - 1.25,
        maxX: doorPos.x + 1.25,
        minY: 0,
        maxY: 2.6,
        minZ: doorPos.z - 0.15,
        maxZ: doorPos.z + 0.15,
      });
    }
  }

  private syncStorageCratesCollider(): void {
    if (this.cratesStoredCount > 0) {
      this.physics.addStaticBox({
        id: 'shop_storage_crates_col',
        minX: 24.45,
        maxX: 25.05,
        minY: 0,
        maxY: 0.05 + this.cratesStoredCount * 0.48,
        minZ: 40.92,
        maxZ: 41.48,
      });
    } else {
      this.physics.removeStaticBox('shop_storage_crates_col');
    }
  }

  public takeBroom(): boolean {
    if (!this.hasBroomInShop) return false;
    this.hasBroomInShop = false;
    this.broomWorldMesh.visible = false;
    this.interactions.updateLabel('shop_broom_prop', 'إعادة المقشاشة إلى مكانها');
    return true;
  }

  public returnBroom(): void {
    this.hasBroomInShop = true;
    this.broomWorldMesh.visible = true;
    this.interactions.updateLabel('shop_broom_prop', 'شيل المقشاشة لكنس المحل');
  }

  public sweepDustPile(pileId: string): boolean {
    const found = this.dustPiles.find((p) => p.id === pileId && !p.swept);
    if (!found) return false;
    found.swept = true;
    found.mesh.visible = false;
    const item = this.interactions.getById(pileId);
    if (item) item.position.y = -50;
    return true;
  }

  public cleanCounter(): boolean {
    if (this.counterCleaned) return false;
    this.counterCleaned = true;
    this.counterStainGroup.visible = false;
    const item = this.interactions.getById('shop_counter_clean_spot');
    if (item) item.position.y = -50;
    return true;
  }

  public collectTrashBag(trashId: string): boolean {
    const found = this.trashBags.find((t) => t.id === trashId && !t.collected);
    if (!found) return false;
    found.collected = true;
    found.mesh.visible = false;
    const item = this.interactions.getById(trashId);
    if (item) item.position.y = -50;
    return true;
  }

  public getRemainingDustPilesCount(): number {
    return this.dustPiles.filter((p) => !p.swept).length;
  }

  public pickLooseItem(itemId: string): boolean {
    const found = this.looseItems.find((i) => i.id === itemId && !i.picked);
    if (!found) return false;
    found.picked = true;
    found.mesh.visible = false;
    const item = this.interactions.getById(itemId);
    if (item) item.position.y = -50;
    return true;
  }

  public getRemainingLooseItemsCount(): number {
    return this.looseItems.filter((i) => !i.picked).length;
  }

  public restockShelfItem(restockedCount: number): void {
    const idx = Math.min(this.shelfRestockedVisuals.length - 1, restockedCount - 1);
    if (idx >= 0 && this.shelfRestockedVisuals[idx]) {
      this.shelfRestockedVisuals[idx].visible = true;
    }
  }

  public markFridgeChecked(): void {
    this.fridgeChecked = true;
    const item = this.interactions.getById('shop_fridge_check');
    if (item) item.position.y = -50;
  }

  public markScaleChecked(): void {
    this.scaleChecked = true;
    const item = this.interactions.getById('shop_counter_scale');
    if (item) item.position.y = -50;
  }

  public pickDeliveryCrate(): boolean {
    if (this.cratesPickedCount >= this.deliveryCrateMeshes.length) return false;
    const mesh = this.deliveryCrateMeshes[this.cratesPickedCount];
    if (mesh) mesh.visible = false;
    this.cratesPickedCount += 1;
    if (this.cratesPickedCount >= this.deliveryCrateMeshes.length) {
      const item = this.interactions.getById('shop_delivery_crate');
      if (item) item.position.y = -50;
    }
    return true;
  }

  public dropDeliveryCrateInStorage(): boolean {
    if (this.cratesStoredCount >= this.crateStockedMeshes.length) return false;
    const mesh = this.crateStockedMeshes[this.cratesStoredCount];
    if (mesh) mesh.visible = true;
    this.cratesStoredCount += 1;
    this.syncStorageCratesCollider();
    return true;
  }

  public syncFromProgress(work: ShopWorkProgress, heldItem: string): void {
    this.doorOpen = work.shopDoorOpen;
    this.syncDoorCollider();
    this.interactions.updateLabel(
      'shop_front_door',
      this.doorOpen ? 'إغلاق باب الدكان' : 'فتح باب الدكان'
    );

    this.lightsOn = work.shopLightsOn;
    this.syncLightsVisuals();

    this.hasBroomInShop = heldItem !== 'broom';
    this.broomWorldMesh.visible = this.hasBroomInShop;
    this.interactions.updateLabel(
      'shop_broom_prop',
      this.hasBroomInShop ? 'شيل المقشاشة لكنس المحل' : 'إعادة المقشاشة إلى مكانها'
    );

    this.dustPiles.forEach((p, idx) => {
      p.swept = idx < work.dustPilesSwept || work.cleanedFloor;
      p.mesh.visible = !p.swept;
      const item = this.interactions.getById(p.id);
      if (item) item.position.set(p.x, p.swept ? -50 : 0, p.z);
    });

    this.counterCleaned = work.cleanedCounter;
    this.counterStainGroup.visible = !this.counterCleaned;
    const cleanPrompt = this.interactions.getById('shop_counter_clean_spot');
    if (cleanPrompt) cleanPrompt.position.set(20.7, this.counterCleaned ? -50 : 0, 37.4);

    this.trashBags.forEach((t, idx) => {
      t.collected = idx < work.trashCollected;
      t.mesh.visible = !t.collected;
      const item = this.interactions.getById(t.id);
      if (item) item.position.set(t.x, t.collected ? -50 : 0, t.z);
    });

    this.looseItems.forEach((l, idx) => {
      l.picked = idx < work.looseItemsStocked || work.stockedShelves;
      l.mesh.visible = !l.picked;
      const item = this.interactions.getById(l.id);
      if (item) item.position.set(l.x, l.picked ? -50 : 0, l.z);
    });
    this.shelfRestockedVisuals.forEach((v, idx) => {
      v.visible = idx < work.looseItemsStocked || work.stockedShelves;
    });

    this.fridgeChecked = work.checkedFridge;
    const fridgePrompt = this.interactions.getById('shop_fridge_check');
    if (fridgePrompt) fridgePrompt.position.set(22.9, this.fridgeChecked ? -50 : 0, 40.8);

    this.scaleChecked = work.checkedScale;
    const scalePrompt = this.interactions.getById('shop_counter_scale');
    if (scalePrompt) scalePrompt.position.set(20.0, this.scaleChecked ? -50 : 0, 37.5);

    this.cratesStoredCount = work.cratesDelivered;
    this.cratesPickedCount = work.cratesDelivered + (heldItem === 'shop_crate' ? 1 : 0);
    this.deliveryCrateMeshes.forEach((m, idx) => {
      m.visible = idx >= this.cratesPickedCount;
    });
    this.crateStockedMeshes.forEach((m, idx) => {
      m.visible = idx < this.cratesStoredCount;
    });
    this.syncStorageCratesCollider();
    const cratePrompt = this.interactions.getById('shop_delivery_crate');
    if (cratePrompt) {
      cratePrompt.position.set(
        18.6,
        this.cratesPickedCount >= this.deliveryCrateMeshes.length ? -50 : 0,
        33.0
      );
    }
  }

  public resetDailyTasks(): void {
    this.doorOpen = false;
    this.lightsOn = false;
    this.syncDoorCollider();
    this.syncLightsVisuals();
    this.interactions.updateLabel('shop_front_door', 'فتح باب الدكان');

    this.hasBroomInShop = true;
    this.broomWorldMesh.visible = true;
    this.interactions.updateLabel('shop_broom_prop', 'شيل المقشاشة لكنس المحل');

    for (const d of this.dustPiles) {
      d.swept = false;
      d.mesh.visible = true;
      const item = this.interactions.getById(d.id);
      if (item) item.position.set(d.x, 0, d.z);
    }
    this.counterCleaned = false;
    this.counterStainGroup.visible = true;
    const cleanPrompt = this.interactions.getById('shop_counter_clean_spot');
    if (cleanPrompt) cleanPrompt.position.set(20.7, 0, 37.4);

    for (const t of this.trashBags) {
      t.collected = false;
      t.mesh.visible = true;
      const item = this.interactions.getById(t.id);
      if (item) item.position.set(t.x, 0, t.z);
    }
    for (const l of this.looseItems) {
      l.picked = false;
      l.mesh.visible = true;
      const item = this.interactions.getById(l.id);
      if (item) item.position.set(l.x, 0, l.z);
    }
    for (const v of this.shelfRestockedVisuals) {
      v.visible = false;
    }
    this.fridgeChecked = false;
    const fridgePrompt = this.interactions.getById('shop_fridge_check');
    if (fridgePrompt) fridgePrompt.position.set(22.9, 0, 40.8);

    this.scaleChecked = false;
    const scalePrompt = this.interactions.getById('shop_counter_scale');
    if (scalePrompt) scalePrompt.position.set(20.0, 0, 37.5);

    this.cratesPickedCount = 0;
    this.cratesStoredCount = 0;
    for (const m of this.deliveryCrateMeshes) m.visible = true;
    for (const m of this.crateStockedMeshes) m.visible = false;
    this.syncStorageCratesCollider();
    const cratePrompt = this.interactions.getById('shop_delivery_crate');
    if (cratePrompt) cratePrompt.position.set(18.6, 0, 33.0);
  }

  public getCurrentCustomer(): ShopCustomerStory | null {
    return this.currentCustomer;
  }

  public setCustomer(customer: ShopCustomerStory | null): void {
    this.currentCustomer = customer;
    this.customerWaiting = Boolean(customer);
    this.customerMeshGroup.visible = Boolean(customer);
    this.customerWalkTimer = 0;

    if (customer) {
      const { customerCounterPos } = SOUQ_SHOP_BOUNDS;
      this.customerMeshGroup.position.set(
        customerCounterPos.x,
        customerCounterPos.y,
        customerCounterPos.z
      );
      this.customerMeshGroup.rotation.y = customerCounterPos.yaw;

      this.interactions.register({
        id: 'shop_active_customer',
        type: 'shop_customer',
        labelAr: `${customer.nameAr} (${customer.roleAr})`,
        actionLabelAr: customer.isThief
          ? 'التصرف مع الشخص المشتبه به'
          : `خدمة الزبون: ${customer.requestedItemAr}`,
        position: new THREE.Vector3(customerCounterPos.x, 0, customerCounterPos.z),
        radius: 2.2,
      });
    } else {
      const item = this.interactions.getById('shop_active_customer');
      if (item) {
        item.position.y = -50; // hide out of reach
      }
    }
  }

  public update(delta: number, _elapsed: number, isNight: boolean): void {
    const dt = Math.min(delta, 0.05);

    // Double entrance door smooth swing
    const targetDoorAngle = this.doorOpen ? Math.PI * 0.48 : 0;
    this.doorAngle = THREE.MathUtils.damp(this.doorAngle, targetDoorAngle, 8.5, dt);
    this.doorPivotL.rotation.y = this.doorAngle;
    this.doorPivotR.rotation.y = -this.doorAngle;

    // Interior lighting controlled cleanly by shop wall switch
    if (this.interiorLight) {
      this.interiorLight.intensity = !this.lightsOn ? 0 : isNight ? 2.9 : 1.7;
    }
    this.bulbMat.emissiveIntensity = !this.lightsOn ? 0 : isNight ? 1.35 : 0.75;

    // Boss Babiker idle / breathing
    if (this.bossRig) {
      this.bossAnimator.update(this.bossRig, dt, {
        horizontalSpeed: 0,
        verticalVelocity: 0,
        isGrounded: true,
        turnDeltaYaw: 0,
        isCrouching: false,
        isSitting: false,
        isCarrying: false,
        isTalking: false,
        isInteracting: false,
        transitionState: 'none',
        standingUpTimer: 0,
        lookPitch: 0,
      });
    }

    // Supplier idle / breathing
    if (this.supplierRig) {
      this.supplierAnimator.update(this.supplierRig, dt, {
        horizontalSpeed: 0,
        verticalVelocity: 0,
        isGrounded: true,
        turnDeltaYaw: 0,
        isCrouching: false,
        isSitting: false,
        isCarrying: false,
        isTalking: false,
        isInteracting: false,
        transitionState: 'none',
        standingUpTimer: 0,
        lookPitch: 0,
      });
    }

    // Customer idle / talking (Part 3)
    if (this.customerRig && this.customerWaiting) {
      this.customerAnimator.update(this.customerRig, dt, {
        horizontalSpeed: 0,
        verticalVelocity: 0,
        isGrounded: true,
        turnDeltaYaw: 0,
        isCrouching: false,
        isSitting: false,
        isCarrying: false,
        isTalking: true,
        isInteracting: false,
        transitionState: 'none',
        standingUpTimer: 0,
        lookPitch: 0,
      });
    }

    // Debt collector stance
    if (this.collectorRig) {
      this.collectorAnimator.update(this.collectorRig, dt, {
        horizontalSpeed: 0,
        verticalVelocity: 0,
        isGrounded: true,
        turnDeltaYaw: 0,
        isCrouching: false,
        isSitting: false,
        isCarrying: false,
        isTalking: false,
        isInteracting: false,
        transitionState: 'none',
        standingUpTimer: 0,
        lookPitch: 0,
      });
    }
  }
}
