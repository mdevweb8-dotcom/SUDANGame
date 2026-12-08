import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DynamicObstacle, PhysicsSystem } from '../physics/PhysicsSystem';
import { InteractionSystem } from './InteractionSystem';
import { CharacterBuilder, CharacterRig } from '../character/CharacterBuilder';
import { AnimationStateMachine } from '../character/AnimationStateMachine';
import { SHOP_CUSTOMERS, ShopCustomerStory } from '../../data/economyCatalog';
import { createInitialShopState, SHOP_PRODUCTS_CATALOG, SHOP_SHELF_DEFINITIONS } from '../../data/shopCatalog';
import { createDistinctShopProductMesh } from './ShopProductModels';
import { ShopWorkProgress } from '../../types/player';
import { ShopState } from '../../types/shop';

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

const SHOP_PRODUCT_MAT_POOL = new Map<string, THREE.MeshStandardMaterial>();
function getShopStdMat(
  color: string,
  roughness = 0.6,
  metalness = 0
): THREE.MeshStandardMaterial {
  const key = `${color}_${roughness.toFixed(2)}_${metalness.toFixed(2)}`;
  let mat = SHOP_PRODUCT_MAT_POOL.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    mat.userData.__sharedCached = true;
    SHOP_PRODUCT_MAT_POOL.set(key, mat);
  }
  return mat;
}

const SHARED_SACK_GEO = (() => {
  const g = new THREE.BoxGeometry(0.36, 0.44, 0.28);
  g.translate(0, 0.22, 0);
  return g;
})();
const SHARED_CAN_GEO = (() => {
  const g = new THREE.CylinderGeometry(0.08, 0.08, 0.22, 10);
  g.translate(0, 0.11, 0);
  return g;
})();
const SHARED_BOTTLE_GEO = (() => {
  const g = new THREE.CylinderGeometry(0.05, 0.065, 0.28, 10);
  g.translate(0, 0.14, 0);
  return g;
})();
const SHARED_BOX_PROD_GEO = (() => {
  const g = new THREE.BoxGeometry(0.24, 0.18, 0.16);
  g.translate(0, 0.09, 0);
  return g;
})();
const SHARED_DUST_GEO = new THREE.CylinderGeometry(0.24, 0.35, 0.03, 10);
const SHARED_STAIN_GEO = new THREE.CylinderGeometry(0.14, 0.16, 0.015, 10);
const SHARED_TRASH_BAG_GEO = new THREE.DodecahedronGeometry(0.22, 0);
const SHARED_TRASH_KNOT_GEO = new THREE.CylinderGeometry(0.05, 0.08, 0.08, 7);
const SHARED_CRATE_BOX_GEO = new THREE.BoxGeometry(0.56, 0.46, 0.5);
const SHARED_CRATE_STRAP_GEO = new THREE.BoxGeometry(0.58, 0.07, 0.52);

for (const g of [
  SHARED_SACK_GEO,
  SHARED_CAN_GEO,
  SHARED_BOTTLE_GEO,
  SHARED_BOX_PROD_GEO,
  SHARED_DUST_GEO,
  SHARED_STAIN_GEO,
  SHARED_TRASH_BAG_GEO,
  SHARED_TRASH_KNOT_GEO,
  SHARED_CRATE_BOX_GEO,
  SHARED_CRATE_STRAP_GEO,
]) {
  g.userData.__sharedCached = true;
}

const _shopBatchMat4 = new THREE.Matrix4();
const _shopBatchQuat = new THREE.Quaternion();
const _shopBatchEuler = new THREE.Euler();
const _shopBatchPos = new THREE.Vector3();
const _shopBatchScale = new THREE.Vector3(1, 1, 1);

function mergeShopGeos(geos: THREE.BufferGeometry[], disposeInputs = true): THREE.BufferGeometry {
  const normalized = geos.map((g) => {
    const clean = g.index ? g.toNonIndexed() : g.clone();
    if (!clean.attributes.normal) clean.computeVertexNormals();
    if (!clean.attributes.uv) {
      const c = clean.attributes.position.count;
      clean.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(c * 2), 2));
    }
    for (const k of Object.keys(clean.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') {
        clean.deleteAttribute(k);
      }
    }
    return clean;
  });
  const merged = BufferGeometryUtils.mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  if (disposeInputs) geos.forEach((g) => g.dispose());
  if (!merged) return new THREE.BoxGeometry(0.1, 0.1, 0.1);
  merged.computeBoundingSphere();
  return merged;
}

function freezeShopStatic(obj: THREE.Object3D): void {
  obj.matrixAutoUpdate = false;
  obj.updateMatrix();
}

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

function getSharedProductGeo(type: 'sack' | 'can' | 'bottle' | 'box'): THREE.BufferGeometry {
  if (type === 'sack') return SHARED_SACK_GEO;
  if (type === 'can') return SHARED_CAN_GEO;
  if (type === 'bottle') return SHARED_BOTTLE_GEO;
  return SHARED_BOX_PROD_GEO;
}

function createShelfSignSprite(titleAr: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(20, 17, 14, 0.92)';
    ctx.fillRect(4, 4, 312, 56);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 312, 56);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 22px "IBM Plex Sans Arabic", "Cairo", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(titleAr, 160, 32);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.45, 0.3, 1);
  return sprite;
}

function createShelfProductMesh(color: string, type: 'sack' | 'can' | 'bottle' | 'box'): THREE.Group {
  if (type === 'bottle') return createDistinctShopProductMesh('water_bottle', color);
  if (type === 'can') return createDistinctShopProductMesh('canned_ful', color);
  if (type === 'sack') return createDistinctShopProductMesh('rice_sack', color);
  return createDistinctShopProductMesh('tea_carton', color);
}

export class SouqShopBuilder {
  public readonly group = new THREE.Group();
  private interiorStaticGroup = new THREE.Group();
  private interiorDynamicGroup = new THREE.Group();
  private interiorVisible = true;
  private npcTickCounter = 0;
  private npcAccumDt = { boss: 0, supplier: 0, customer: 0, collector: 0 };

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
  private shelfProductSlots = new Map<string, THREE.Group[]>();
  private shelfSignSprites: THREE.Sprite[] = [];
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

  // Customer NPC Queue (Max capacity 3, physical entrance/exit waypoints, non-overlapping)
  public customerRig: CharacterRig | null = null;
  public customerAnimator: AnimationStateMachine = new AnimationStateMachine();
  public currentCustomer: ShopCustomerStory | null = null;
  public customerWaiting = false;
  private customerMeshGroup = new THREE.Group();
  private customerPool: {
    rig: CharacterRig;
    animator: AnimationStateMachine;
    group: THREE.Group;
    inUse: boolean;
  }[] = [];
  private customerQueue: {
    story: ShopCustomerStory;
    poolIdx: number;
    state: 'entering' | 'waiting' | 'at_counter' | 'leaving';
    pos: THREE.Vector3;
    yaw: number;
    waypoints: { x: number; y: number; z: number }[];
    slotIndex: number;
    isMoving: boolean;
    accumDt: number;
  }[] = [];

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
    this.interiorStaticGroup.name = 'SouqShopInteriorStatic';
    this.interiorDynamicGroup.name = 'SouqShopInteriorDynamic';
    this.group.add(this.interiorStaticGroup);
    this.group.add(this.interiorDynamicGroup);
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
    freezeShopStatic(floor);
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
    freezeShopStatic(apron);
    this.group.add(apron);

    // Weathered corrugated roof canopy (overlaps wall top by 1cm to prevent corner sky slivers)
    const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, 0.18, depth + 0.6), roofMat);
    roof.position.set(centerX, wallH + 0.08, centerZ);
    roof.castShadow = true;
    freezeShopStatic(roof);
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
    freezeShopStatic(awning);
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

    const wallGeos: THREE.BufferGeometry[] = [];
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
      const box = new THREE.BoxGeometry(sx, sy, sz);
      box.translate(wx, wy, wz);
      wallGeos.push(box);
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

    const mergedWalls = new THREE.Mesh(mergeShopGeos(wallGeos, true), wallMat);
    mergedWalls.castShadow = true;
    mergedWalls.receiveShadow = true;
    freezeShopStatic(mergedWalls);
    this.group.add(mergedWalls);

    // Prominent Shop Signboard above entrance (camera-blocking only)
    const signTex = createShopSignTexture();
    const signMesh = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 1.05, 0.12),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 })
    );
    signMesh.position.set(doorPos.x, 3.25, minZ - 0.2);
    freezeShopStatic(signMesh);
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
    freezeShopStatic(switchPlate);
    this.interiorStaticGroup.add(switchPlate);

    this.lightSwitchLedMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 0.8,
    });
    const switchLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.09), this.lightSwitchLedMat);
    switchLed.position.set(doorPos.x + 1.5, 1.38, minZ + 0.18);
    freezeShopStatic(switchLed);
    this.interiorStaticGroup.add(switchLed);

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
    const tubeGeos: THREE.BufferGeometry[] = [];
    for (const lz of [37.0, 40.0]) {
      const tg = new THREE.BoxGeometry(2.4, 0.08, 0.15);
      tg.translate(centerX, wallH - 0.1, lz);
      tubeGeos.push(tg);
    }
    const mergedTubes = new THREE.Mesh(mergeShopGeos(tubeGeos, true), this.bulbMat);
    freezeShopStatic(mergedTubes);
    this.interiorStaticGroup.add(mergedTubes);

    if (!this.isLowPower) {
      this.interiorLight = new THREE.PointLight(0xfff3d4, 0, 16.0, 1.3);
      this.interiorLight.position.set(centerX, 2.9, centerZ);
      this.interiorStaticGroup.add(this.interiorLight);
    }
  }

  private buildInteriorFurnishings(): void {
    const woodMat = getShopStdMat('#543823', 0.82);
    const metalMat = getShopStdMat('#334155', 0.45, 0.75);
    const counterTopMat = getShopStdMat('#f8fafc', 0.35);
    const emptySlotMat = getShopStdMat('#d97706', 0.5);
    const regBodyMat = getShopStdMat('#1e293b', 0.35, 0.65);
    const scalePanMat = getShopStdMat('#cbd5e1', 0.25, 0.85);
    const regScreenMat = new THREE.MeshStandardMaterial({
      color: '#059669',
      emissive: '#10b981',
      emissiveIntensity: 0.5,
    });
    const scaleDialMat = new THREE.MeshStandardMaterial({
      color: '#064e3b',
      emissive: '#10b981',
      emissiveIntensity: 0.35,
    });
    const fridgeBodyMat = getShopStdMat('#f1f5f9', 0.4);
    const fridgeGlassMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 0.22,
      roughness: 0.15,
      transparent: true,
      opacity: 0.65,
    });

    interface StaticBucket {
      mat: THREE.Material;
      castShadow: boolean;
      receiveShadow: boolean;
      geos: THREE.BufferGeometry[];
      disposableInputs: THREE.BufferGeometry[];
    }
    const buckets = new Map<string, StaticBucket>();
    const pushStaticPart = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      rx = 0,
      castShadow = false,
      receiveShadow = false,
      ownsGeo = true
    ) => {
      const key = `${mat.uuid}_${castShadow ? 1 : 0}_${receiveShadow ? 1 : 0}`;
      let b = buckets.get(key);
      if (!b) {
        b = { mat, castShadow, receiveShadow, geos: [], disposableInputs: [] };
        buckets.set(key, b);
      }
      _shopBatchEuler.set(rx, 0, 0);
      _shopBatchQuat.setFromEuler(_shopBatchEuler);
      _shopBatchPos.set(x, y, z);
      _shopBatchMat4.compose(_shopBatchPos, _shopBatchQuat, _shopBatchScale);
      const baked = geo.clone();
      baked.applyMatrix4(_shopBatchMat4);
      b.geos.push(baked);
      b.disposableInputs.push(baked);
      if (ownsGeo) geo.dispose();
    };

    // 1. Counter (طاولة الكاشير والبيع) at x = 19.5 .. 22.2, z = 38.2
    pushStaticPart(new THREE.BoxGeometry(2.6, 0.95, 0.72), woodMat, 20.8, 0.475, 38.2, 0, true, true);
    pushStaticPart(new THREE.BoxGeometry(2.7, 0.06, 0.78), counterTopMat, 20.8, 0.97, 38.2);

    this.physics.addStaticBox({
      id: 'shop_counter_col',
      minX: 19.4,
      maxX: 22.2,
      minY: 0,
      maxY: 1.1,
      minZ: 37.8,
      maxZ: 38.6,
    });

    // 2. Large West Goods Shelf Units (x = 17.64): open rack with planks + real inventory-driven products
    for (const sz of [36.5, 39.0, 41.0]) {
      // Backboard & vertical uprights so products sit cleanly on visible planks
      pushStaticPart(new THREE.BoxGeometry(0.08, 2.4, 2.2), woodMat, 17.42, 1.2, sz, 0, true, true);
      for (const plankY of [0.42, 1.14, 1.86, 2.38]) {
        pushStaticPart(new THREE.BoxGeometry(0.52, 0.05, 2.2), woodMat, 17.66, plankY, sz, 0, true, true);
      }

      this.physics.addStaticBox({
        id: `shop_shelf_w_${sz}`,
        minX: 17.34,
        maxX: 17.94,
        minY: 0,
        maxY: 2.5,
        minZ: sz - 1.1,
        maxZ: sz + 1.1,
      });
    }

    // 3. East Goods Shelf Units (x = 26.16): open rack with planks + real inventory-driven products
    for (const sz of [36.5, 39.0, 41.0]) {
      pushStaticPart(new THREE.BoxGeometry(0.08, 2.4, 2.2), woodMat, 26.38, 1.2, sz, 0, true, true);
      for (const plankY of [0.42, 1.14, 1.86, 2.38]) {
        pushStaticPart(new THREE.BoxGeometry(0.52, 0.05, 2.2), woodMat, 26.14, plankY, sz, 0, true, true);
      }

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

    // 3A. Shelf 3D Signage + Real Inventory-Driven Distinct Product Slots
    const shelfSignPlacements: Record<string, { x: number; y: number; z: number }> = {
      shelf_groceries: { x: 17.9, y: 2.66, z: 36.5 },
      shelf_grains: { x: 17.9, y: 2.66, z: 40.0 },
      shelf_beverages: { x: 25.9, y: 2.66, z: 36.5 },
      shelf_household: { x: 25.9, y: 2.66, z: 39.5 },
    };
    for (const shelfDef of SHOP_SHELF_DEFINITIONS) {
      const sp = shelfSignPlacements[shelfDef.shelfId];
      if (!sp) continue;
      const sign = createShelfSignSprite(shelfDef.nameAr);
      sign.position.set(sp.x, sp.y, sp.z);
      this.interiorDynamicGroup.add(sign);
      this.shelfSignSprites.push(sign);
    }

    const productSlotCoords: Record<string, { x: number; y: number; zs: number[]; rotY: number }> = {
      mineral_water: { x: 26.06, y: 0.445, zs: [35.95, 36.45, 36.95], rotY: -Math.PI * 0.5 },
      mango_juice: { x: 26.06, y: 1.165, zs: [35.95, 36.45, 36.95], rotY: -Math.PI * 0.5 },
      cola_can: { x: 26.06, y: 1.885, zs: [35.95, 36.45, 36.95], rotY: -Math.PI * 0.5 },

      rice_sack_5kg: { x: 17.72, y: 0.445, zs: [40.45, 40.98, 41.52], rotY: Math.PI * 0.5 },
      sugar_sack_10kg: { x: 17.72, y: 0.445, zs: [38.45, 39.0, 39.55], rotY: Math.PI * 0.5 },

      canned_ful: { x: 17.72, y: 1.165, zs: [35.95, 36.48, 37.02], rotY: Math.PI * 0.5 },
      fresh_bread: { x: 17.72, y: 1.885, zs: [35.95, 36.48, 37.02], rotY: Math.PI * 0.5 },
      cooking_oil: { x: 17.72, y: 1.165, zs: [38.48, 39.0, 39.52], rotY: Math.PI * 0.5 },

      laundry_soap: { x: 26.06, y: 0.445, zs: [38.48, 39.0, 39.52], rotY: -Math.PI * 0.5 },
      kenyan_tea: { x: 26.06, y: 1.165, zs: [38.48, 39.0, 39.52], rotY: -Math.PI * 0.5 },
    };

    for (const prod of SHOP_PRODUCTS_CATALOG) {
      const coords = productSlotCoords[prod.id];
      if (!coords) continue;
      const slotMeshes: THREE.Group[] = [];
      for (const pz of coords.zs) {
        const mesh = createDistinctShopProductMesh(prod.modelId, prod.color);
        mesh.position.set(coords.x, coords.y, pz);
        mesh.rotation.y = coords.rotY;
        this.interiorDynamicGroup.add(mesh);
        slotMeshes.push(mesh);
      }
      this.shelfProductSlots.set(prod.id, slotMeshes);
    }
    this.syncInventoryVisuals(createInitialShopState());

    // Target empty shelf slot where player stocks items during Task 2
    pushStaticPart(new THREE.BoxGeometry(0.65, 0.08, 1.4), emptySlotMat, 25.4, 0.9, 38.0);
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
      this.interiorDynamicGroup.add(prod);
      this.shelfRestockedVisuals.push(prod);
    }

    // Cash Register on counter
    pushStaticPart(new THREE.BoxGeometry(0.55, 0.28, 0.44), regBodyMat, 21.4, 1.14, 38.2, 0, true, false);
    pushStaticPart(new THREE.BoxGeometry(0.32, 0.22, 0.04), regScreenMat, 21.4, 1.34, 38.16, -0.22);

    this.interactions.register({
      id: 'shop_cash_register',
      type: 'shop_register',
      labelAr: 'صندوق الكاشير والمال',
      actionLabelAr: 'تجهيز الصندوق / جرد الحسابات',
      position: new THREE.Vector3(21.4, 0, 37.5),
      radius: 2.0,
    });

    // Weighing Scale (ميزان البضائع) on west end of counter
    pushStaticPart(new THREE.BoxGeometry(0.36, 0.09, 0.34), metalMat, 20.0, 1.045, 38.2);
    pushStaticPart(new THREE.BoxGeometry(0.3, 0.03, 0.28), scalePanMat, 20.0, 1.11, 38.2);
    pushStaticPart(new THREE.BoxGeometry(0.24, 0.12, 0.04), scaleDialMat, 20.0, 1.14, 38.38);

    this.interactions.register({
      id: 'shop_counter_scale',
      type: 'shop_scale',
      labelAr: 'ميزان البضائع الرقمي',
      actionLabelAr: 'فحص ومعايرة الميزان',
      position: new THREE.Vector3(20.0, 0, 37.5),
      radius: 1.9,
    });

    // 2 Display Refrigerators (ثلاجات البقالة) along north-center wall (x=22.4, x=23.5, z=41.6)
    for (const fx of [22.35, 23.45]) {
      pushStaticPart(new THREE.BoxGeometry(0.92, 2.1, 0.72), fridgeBodyMat, fx, 1.08, 41.65, 0, true, false);
      pushStaticPart(new THREE.BoxGeometry(0.76, 1.5, 0.04), fridgeGlassMat, fx, 1.15, 41.29);

      // Cold drink bottles visible inside fridge window (all 18 bottles batched by 3 color materials)
      for (let r = 0; r < 3; r++) {
        const bMat = getShopStdMat(r === 0 ? '#dc2626' : r === 1 ? '#16a34a' : '#2563eb', 0.6);
        for (let c = -1; c <= 1; c++) {
          pushStaticPart(
            SHARED_BOTTLE_GEO,
            bMat,
            fx + c * 0.2,
            0.58 + r * 0.42,
            41.43,
            0,
            false,
            false,
            false
          );
        }
      }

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

    // Flush batched interior static meshes
    for (const b of buckets.values()) {
      const mergedGeo = mergeShopGeos(b.disposableInputs, true);
      const mesh = new THREE.Mesh(mergedGeo, b.mat);
      mesh.castShadow = b.castShadow;
      mesh.receiveShadow = b.receiveShadow;
      freezeShopStatic(mesh);
      this.interiorStaticGroup.add(mesh);
      if (b.mat === regBodyMat) {
        this.cashRegisterMesh = mesh;
      }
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
    this.interiorDynamicGroup.add(this.broomWorldMesh);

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
      const d = new THREE.Mesh(SHARED_DUST_GEO, dustMat);
      d.position.set(p.x, 0.045, p.z);
      this.interiorDynamicGroup.add(d);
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
      const stain = new THREE.Mesh(SHARED_STAIN_GEO, stainMat);
      stain.position.set(20.7 + sx, 1.005, 38.2);
      this.counterStainGroup.add(stain);
    }
    this.interiorDynamicGroup.add(this.counterStainGroup);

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
      const bag = new THREE.Mesh(SHARED_TRASH_BAG_GEO, trashMat);
      bag.scale.set(1.1, 0.9, 1.0);
      bag.position.y = 0.18;
      bag.castShadow = true;
      tg.add(bag);
      const knot = new THREE.Mesh(SHARED_TRASH_KNOT_GEO, tieMat);
      knot.position.y = 0.36;
      tg.add(knot);
      this.interiorDynamicGroup.add(tg);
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
      this.interiorDynamicGroup.add(box);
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
    freezeShopStatic(pallet);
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

    const crateBoxMat = getShopStdMat('#7c4a24', 0.85);
    const crateStrapMat = getShopStdMat('#292524', 0.5);
    const crateCoords = [
      { x: 18.0, z: 33.0 },
      { x: 18.7, z: 33.0 },
      { x: 19.35, z: 33.0 },
    ];
    for (let i = 0; i < crateCoords.length; i++) {
      const cg = new THREE.Group();
      cg.position.set(crateCoords[i].x, 0.095, crateCoords[i].z);
      const crateBox = new THREE.Mesh(SHARED_CRATE_BOX_GEO, crateBoxMat);
      crateBox.position.y = 0.23;
      crateBox.castShadow = true;
      cg.add(crateBox);
      const strap = new THREE.Mesh(SHARED_CRATE_STRAP_GEO, crateStrapMat);
      strap.position.y = 0.23;
      cg.add(strap);
      this.group.add(cg);
      this.deliveryCrateMeshes.push(cg);

      const stocked = cg.clone();
      stocked.position.set(24.75, 0.05 + i * 0.48, 41.2);
      stocked.visible = false;
      this.interiorDynamicGroup.add(stocked);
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
    freezeShopStatic(storagePad);
    this.interiorDynamicGroup.add(storagePad);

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

    const presets: {
      id: string;
      gender: 'male' | 'female';
      skin: string;
      topColor: string;
      bottomColor: string;
      clothingStyle: 'توب سوداني' | 'جلابية' | 'قميص';
      hairStyle: 'طويل' | 'قصير' | 'طاقية';
    }[] = [
      {
        id: 'npc_shop_customer_0',
        gender: 'female',
        skin: '#7c4d2d',
        topColor: '#0284c7',
        bottomColor: '#0369a1',
        clothingStyle: 'توب سوداني',
        hairStyle: 'طويل',
      },
      {
        id: 'npc_shop_customer_1',
        gender: 'male',
        skin: '#6e4226',
        topColor: '#f1f5f9',
        bottomColor: '#e2e8f0',
        clothingStyle: 'جلابية',
        hairStyle: 'طاقية',
      },
      {
        id: 'npc_shop_customer_2',
        gender: 'male',
        skin: '#5e3820',
        topColor: '#0f766e',
        bottomColor: '#1e293b',
        clothingStyle: 'قميص',
        hairStyle: 'قصير',
      },
    ];

    this.customerPool = [];
    for (let idx = 0; idx < presets.length; idx++) {
      const p = presets[idx];
      const grp = idx === 0 ? this.customerMeshGroup : new THREE.Group();
      if (idx > 0) {
        grp.position.set(customerQueueStartPos.x, 0, customerQueueStartPos.z);
        this.group.add(grp);
      }

      const rig = charBuilder.buildSync(
        {
          id: p.id,
          appearance: {
            gender: p.gender,
            skinTone: p.skin,
            faceShape: 'oval',
            hairStyle: p.gender === 'female' ? 'swept_back' : 'short_fade',
            hairColor: '#18181b',
            beardStyle: p.gender === 'male' ? 'stubble' : 'none',
            eyebrowStyle: 'natural',
            facialDetail: 'none',
            heightMeters: p.gender === 'female' ? 1.7 : 1.77,
          },
          outfit: {
            top: p.clothingStyle === 'قميص' ? 'casual_shirt' : 'sudanese_jalabiya',
            topColor: p.topColor,
            bottom: p.clothingStyle === 'قميص' ? 'work_cargo' : 'traditional_sirwal',
            bottomColor: p.bottomColor,
            footwear: 'sudanese_markoub',
            footwearColor: '#451a03',
            headwear: p.hairStyle === 'طاقية' ? 'embroidered_tagia' : 'none',
            headwearColor: p.topColor,
            accessory: 'none',
          },
          createdAt: '2026-01-01T00:00:00.000Z',
        },
        {
          assetId: `shop_customer_${idx}`,
          title: 'زبون الدكان',
          glbUrl: 'procedural://sudan_humanoid',
          thumbnailUrl: '',
          name: 'زبون الدكان',
          hairStyle: p.hairStyle,
          hairColor: '#18181b',
          skinColor: p.skin,
          mustacheStyle: p.gender === 'male' ? 'شنب خفيف' : 'بدون',
          clothingStyle: p.clothingStyle,
          clothingColor: p.topColor,
          pantsStyle: p.clothingStyle === 'قميص' ? 'قماش' : 'جلابية',
          shoesStyle: 'سفنجة',
          heightScale: p.gender === 'female' ? 0.97 : 1.0,
          bulkScale: 0.98,
        }
      );

      grp.add(rig.root);
      grp.visible = false;
      const animator = idx === 0 ? this.customerAnimator : new AnimationStateMachine();
      this.customerPool.push({ rig, animator, group: grp, inUse: false });
      if (idx === 0) {
        this.customerRig = rig;
      }
    }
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

    if (work.shopState) {
      this.syncInventoryVisuals(work.shopState);
    }
  }

  public syncInventoryVisuals(shopState: ShopState): void {
    for (const [productId, slotMeshes] of this.shelfProductSlots.entries()) {
      const shelfQty = Math.max(0, shopState.inventory[productId]?.shelfQty ?? 0);
      for (let i = 0; i < slotMeshes.length; i++) {
        slotMeshes[i].visible = i < shelfQty;
      }
    }
  }

  public getShelfSlotVisibilitySummary(): Record<string, { visibleCount: number; totalSlots: number }> {
    const out: Record<string, { visibleCount: number; totalSlots: number }> = {};
    for (const [productId, slotMeshes] of this.shelfProductSlots.entries()) {
      out[productId] = {
        visibleCount: slotMeshes.filter((m) => m.visible).length,
        totalSlots: slotMeshes.length,
      };
    }
    return out;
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

  private static readonly MAX_QUEUE_CAPACITY = 3;
  private static readonly QUEUE_SLOT_COORDS = [
    { x: 20.75, y: 0.03, z: 37.15, yaw: 0 }, // Slot 0: Counter serving position facing +Z counter
    { x: 21.05, y: 0.03, z: 35.95, yaw: 0 }, // Slot 1: Waiting behind Slot 0 (1.24m apart)
    { x: 21.45, y: 0.03, z: 34.85, yaw: 0.12 }, // Slot 2: Waiting inside entrance (1.17m apart)
  ];

  public getCurrentCustomer(): ShopCustomerStory | null {
    return this.currentCustomer;
  }

  public getQueueCount(): number {
    return this.customerQueue.filter((q) => q.state !== 'leaving').length;
  }

  public getQueueSnapshot(): {
    activeCount: number;
    maxCapacity: number;
    counterCustomerId: string | null;
    entries: {
      customerId: string;
      nameAr: string;
      state: 'entering' | 'waiting' | 'at_counter' | 'leaving';
      slotIndex: number;
      x: number;
      y: number;
      z: number;
    }[];
  } {
    return {
      activeCount: this.getQueueCount(),
      maxCapacity: SouqShopBuilder.MAX_QUEUE_CAPACITY,
      counterCustomerId: this.currentCustomer?.id ?? null,
      entries: this.customerQueue.map((q) => ({
        customerId: q.story.id,
        nameAr: q.story.nameAr,
        state: q.state,
        slotIndex: q.slotIndex,
        x: Number(q.pos.x.toFixed(3)),
        y: Number(q.pos.y.toFixed(3)),
        z: Number(q.pos.z.toFixed(3)),
      })),
    };
  }

  public enqueueCustomer(
    customer: ShopCustomerStory
  ): { ok: true; slotIndex: number } | { ok: false; reason: 'door_closed' | 'queue_full' | 'already_in_queue' | 'no_rig' } {
    if (!this.doorOpen) {
      return { ok: false, reason: 'door_closed' };
    }
    const activeEntries = this.customerQueue.filter((q) => q.state !== 'leaving');
    if (activeEntries.length >= SouqShopBuilder.MAX_QUEUE_CAPACITY) {
      return { ok: false, reason: 'queue_full' };
    }
    if (activeEntries.some((q) => q.story.id === customer.id)) {
      return { ok: false, reason: 'already_in_queue' };
    }

    const poolIdx = this.customerPool.findIndex((p) => !p.inUse);
    if (poolIdx < 0) {
      return { ok: false, reason: 'no_rig' };
    }

    const slotIndex = activeEntries.length;
    const slotCoord = SouqShopBuilder.QUEUE_SLOT_COORDS[slotIndex];
    const pool = this.customerPool[poolIdx];
    pool.inUse = true;
    pool.group.visible = true;

    // Stagger sidewalk spawn Z so queued customers never spawn on top of each other
    let spawnZ = 31.2 - slotIndex * 1.25;
    for (const existing of this.customerQueue) {
      if (Math.hypot(existing.pos.x - 22.0, existing.pos.z - spawnZ) < 1.15) {
        spawnZ = Math.min(spawnZ, existing.pos.z - 1.25);
      }
    }
    const spawnPos = new THREE.Vector3(22.0, 0.0, spawnZ);
    pool.group.position.copy(spawnPos);
    pool.group.rotation.y = 0;

    const waypoints: { x: number; y: number; z: number }[] = [
      { x: 22.0, y: 0.025, z: 33.4 },
      { x: 21.85, y: 0.03, z: 34.85 },
    ];
    if (slotIndex < 2) {
      waypoints.push({ x: slotCoord.x, y: slotCoord.y, z: slotCoord.z });
    } else {
      // Slot 2 waits right at x=21.45, z=34.85
      waypoints[waypoints.length - 1] = { x: slotCoord.x, y: slotCoord.y, z: slotCoord.z };
    }

    this.customerQueue.push({
      story: customer,
      poolIdx,
      state: 'entering',
      pos: spawnPos,
      yaw: 0,
      waypoints,
      slotIndex,
      isMoving: true,
      accumDt: 0,
    });

    return { ok: true, slotIndex };
  }

  public releaseCurrentCustomer(): boolean {
    const frontIdx = this.customerQueue.findIndex(
      (q) => q.state === 'at_counter' || (q.slotIndex === 0 && q.state !== 'leaving')
    );
    if (frontIdx < 0) return false;

    const front = this.customerQueue[frontIdx];
    front.state = 'leaving';
    front.slotIndex = -1;
    // Walk out east of the queue line through open doorway back to street
    front.waypoints = [
      { x: 22.28, y: 0.03, z: 35.2 },
      { x: 22.15, y: 0.025, z: 33.3 },
      { x: 22.0, y: 0.0, z: 30.8 },
    ];
    front.isMoving = true;

    this.currentCustomer = null;
    this.customerWaiting = false;
    const item = this.interactions.getById('shop_active_customer');
    if (item) {
      item.position.y = -50;
    }

    // Reassign remaining active queue members forward one slot
    this.reassignQueueSlots();
    return true;
  }

  private reassignQueueSlots(): void {
    const active = this.customerQueue.filter((q) => q.state !== 'leaving');
    for (let i = 0; i < active.length; i++) {
      const entry = active[i];
      entry.slotIndex = i;
      const target = SouqShopBuilder.QUEUE_SLOT_COORDS[i];
      if (!target) continue;
      if (entry.state === 'waiting' || entry.state === 'at_counter') {
        const distToSlot = Math.hypot(entry.pos.x - target.x, entry.pos.z - target.z);
        if (distToSlot > 0.08) {
          entry.state = 'entering';
          entry.waypoints = [{ x: target.x, y: target.y, z: target.z }];
          entry.isMoving = true;
        }
      } else if (entry.state === 'entering' && entry.waypoints.length > 0) {
        entry.waypoints[entry.waypoints.length - 1] = { x: target.x, y: target.y, z: target.z };
      }
    }
  }

  private activateCounterPrompt(customer: ShopCustomerStory): void {
    this.currentCustomer = customer;
    this.customerWaiting = true;
    const slot0 = SouqShopBuilder.QUEUE_SLOT_COORDS[0];
    this.interactions.register({
      id: 'shop_active_customer',
      type: 'shop_customer',
      labelAr: `${customer.nameAr} (${customer.roleAr})`,
      actionLabelAr: customer.isThief
        ? 'التصرف مع الشخص المشتبه به'
        : `خدمة الزبون: ${customer.requestedItemAr}`,
      position: new THREE.Vector3(slot0.x, 0, slot0.z),
      radius: 2.3,
    });
  }

  public setCustomer(customer: ShopCustomerStory | null): void {
    if (!customer) {
      if (!this.releaseCurrentCustomer()) {
        this.currentCustomer = null;
        this.customerWaiting = false;
        const item = this.interactions.getById('shop_active_customer');
        if (item) item.position.y = -50;
      }
      return;
    }
    // Enqueue normally if shop door is open and space is available
    this.enqueueCustomer(customer);
  }

  public appendDynamicObstacles(out: DynamicObstacle[]): void {
    for (let i = 0; i < this.customerQueue.length; i++) {
      const q = this.customerQueue[i];
      const pool = this.customerPool[q.poolIdx];
      if (!pool || !pool.group.visible) continue;
      out.push({
        id: `shop_cust_${q.story.id}`,
        x: q.pos.x,
        z: q.pos.z,
        radius: 0.34,
        maxY: 1.9,
      });
    }
  }

  private stepCustomerQueue(dt: number, trackingPos?: THREE.Vector3): void {
    const walkSpeed = 1.45;
    for (let i = this.customerQueue.length - 1; i >= 0; i--) {
      const q = this.customerQueue[i];
      const pool = this.customerPool[q.poolIdx];
      if (!pool) continue;

      if (q.waypoints.length > 0) {
        const wp = q.waypoints[0];
        const dx = wp.x - q.pos.x;
        const dz = wp.z - q.pos.z;
        const horizDist = Math.hypot(dx, dz);

        if (horizDist <= 0.06) {
          q.pos.set(wp.x, wp.y, wp.z);
          q.waypoints.shift();
          if (q.waypoints.length === 0) {
            q.isMoving = false;
            if (q.state === 'leaving') {
              pool.group.visible = false;
              pool.inUse = false;
              this.customerQueue.splice(i, 1);
              continue;
            }
            const slotCoord = SouqShopBuilder.QUEUE_SLOT_COORDS[q.slotIndex];
            q.yaw = slotCoord ? slotCoord.yaw : 0;
            if (q.slotIndex === 0) {
              q.state = 'at_counter';
              this.activateCounterPrompt(q.story);
            } else {
              q.state = 'waiting';
            }
          }
        } else {
          const stepDist = Math.min(horizDist, walkSpeed * dt);
          const nextX = q.pos.x + (dx / horizDist) * stepDist;
          const nextZ = q.pos.z + (dz / horizDist) * stepDist;

          // Non-overlapping personal space check against all other queued customers
          let blockedByOther = false;
          for (let j = 0; j < this.customerQueue.length; j++) {
            if (j === i) continue;
            const other = this.customerQueue[j];
            if (q.state !== 'leaving' && other.state === 'leaving') continue;
            const curD = Math.hypot(q.pos.x - other.pos.x, q.pos.z - other.pos.z);
            const nextD = Math.hypot(nextX - other.pos.x, nextZ - other.pos.z);
            if (nextD < 0.85 && nextD < curD) {
              blockedByOther = true;
              break;
            }
          }

          if (!blockedByOther) {
            q.pos.x = nextX;
            q.pos.z = nextZ;
            q.pos.y = THREE.MathUtils.lerp(q.pos.y, wp.y, Math.min(1, dt * 8));
            q.yaw = Math.atan2(dx, dz);
            q.isMoving = true;
          } else {
            q.isMoving = false;
          }
        }
      } else {
        q.isMoving = false;
      }

      pool.group.position.copy(q.pos);
      pool.group.rotation.y = q.yaw;

      const distSq = trackingPos
        ? (q.pos.x - trackingPos.x) ** 2 + (q.pos.z - trackingPos.z) ** 2
        : 0;
      q.accumDt += dt;
      pool.animator.update(pool.rig, Math.min(q.accumDt, 0.12), {
        horizontalSpeed: q.isMoving ? walkSpeed : 0,
        verticalVelocity: 0,
        isGrounded: true,
        turnDeltaYaw: 0,
        isCrouching: false,
        isSitting: false,
        isCarrying: false,
        isTalking: q.state === 'at_counter',
        isInteracting: false,
        transitionState: 'none',
        standingUpTimer: 0,
        lookPitch: 0,
        skipFacial: Boolean(trackingPos && distSq > 324),
      });
      q.accumDt = 0;
    }
  }

  private stepShopNpc(
    rig: CharacterRig | null,
    animator: AnimationStateMachine,
    key: 'boss' | 'supplier' | 'customer' | 'collector',
    npcX: number,
    npcZ: number,
    isTalking: boolean,
    dt: number,
    trackingPos?: THREE.Vector3
  ): void {
    if (!rig) return;
    let distSq = 0;
    if (trackingPos) {
      const dx = npcX - trackingPos.x;
      const dz = npcZ - trackingPos.z;
      distSq = dx * dx + dz * dz;
    }

    this.npcAccumDt[key] += dt;
    const stepStride = !trackingPos || distSq < 484 ? 1 : distSq < 3025 ? 2 : 4;
    if (stepStride > 1 && this.npcTickCounter % stepStride !== 0) {
      return;
    }

    const accum = this.npcAccumDt[key];
    this.npcAccumDt[key] = 0;

    animator.update(rig, Math.min(accum, 0.14), {
      horizontalSpeed: 0,
      verticalVelocity: 0,
      isGrounded: true,
      turnDeltaYaw: 0,
      isCrouching: false,
      isSitting: false,
      isCarrying: false,
      isTalking,
      isInteracting: false,
      transitionState: 'none',
      standingUpTimer: 0,
      lookPitch: 0,
      skipFacial: Boolean(trackingPos && distSq > 324),
    });
  }

  public update(
    delta: number,
    _elapsed: number,
    isNight: boolean,
    trackingPos?: THREE.Vector3
  ): void {
    const dt = Math.min(delta, 0.05);
    this.npcTickCounter = (this.npcTickCounter + 1) & 1023;

    // Distance hysteresis culling for dense shop interior (hidden behind solid walls when >48m away)
    if (trackingPos) {
      const dx = trackingPos.x - SOUQ_SHOP_BOUNDS.centerX;
      const dz = trackingPos.z - SOUQ_SHOP_BOUNDS.centerZ;
      const distSq = dx * dx + dz * dz;
      if (this.interiorVisible && distSq > 48 * 48) {
        this.interiorVisible = false;
        this.interiorStaticGroup.visible = false;
        this.interiorDynamicGroup.visible = false;
      } else if (!this.interiorVisible && distSq < 43 * 43) {
        this.interiorVisible = true;
        this.interiorStaticGroup.visible = true;
        this.interiorDynamicGroup.visible = true;
      }
    } else if (!this.interiorVisible) {
      this.interiorVisible = true;
      this.interiorStaticGroup.visible = true;
      this.interiorDynamicGroup.visible = true;
    }

    // Double entrance door smooth swing
    const targetDoorAngle = this.doorOpen ? Math.PI * 0.48 : 0;
    if (Math.abs(targetDoorAngle - this.doorAngle) > 0.0005) {
      this.doorAngle = THREE.MathUtils.damp(this.doorAngle, targetDoorAngle, 8.5, dt);
      this.doorPivotL.rotation.y = this.doorAngle;
      this.doorPivotR.rotation.y = -this.doorAngle;
    }

    // Interior lighting controlled cleanly by shop wall switch
    if (this.interiorLight) {
      this.interiorLight.intensity = !this.lightsOn ? 0 : isNight ? 2.9 : 1.7;
    }
    this.bulbMat.emissiveIntensity = !this.lightsOn ? 0 : isNight ? 1.35 : 0.75;

    const { bossPos, supplierPos, debtCollectorPos } = SOUQ_SHOP_BOUNDS;
    if (this.bossSpeechSprite) {
      if (trackingPos) {
        const bdx = bossPos.x - trackingPos.x;
        const bdz = bossPos.z - trackingPos.z;
        this.bossSpeechSprite.visible = bdx * bdx + bdz * bdz <= 196;
      } else {
        this.bossSpeechSprite.visible = true;
      }
    }

    // Shop NPCs (kept alive while throttling far CPU skinning/bone work)
    if (this.interiorVisible || !trackingPos) {
      this.stepShopNpc(
        this.bossRig,
        this.bossAnimator,
        'boss',
        bossPos.x,
        bossPos.z,
        false,
        dt,
        trackingPos
      );
    }
    this.stepCustomerQueue(dt, trackingPos);
    this.stepShopNpc(
      this.supplierRig,
      this.supplierAnimator,
      'supplier',
      supplierPos.x,
      supplierPos.z,
      false,
      dt,
      trackingPos
    );
    this.stepShopNpc(
      this.collectorRig,
      this.collectorAnimator,
      'collector',
      debtCollectorPos.x,
      debtCollectorPos.z,
      false,
      dt,
      trackingPos
    );
  }

  public dispose(): void {
    this.bossRig?.dispose?.();
    this.bossRig = null;
    this.supplierRig?.dispose?.();
    this.supplierRig = null;
    for (const pool of this.customerPool) {
      pool.rig.dispose?.();
    }
    this.customerPool = [];
    this.customerQueue = [];
    this.customerRig = null;
    this.collectorRig?.dispose?.();
    this.collectorRig = null;
    if (this.bossSpeechSprite) {
      const mat = this.bossSpeechSprite.material as THREE.SpriteMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
    for (const sprite of this.shelfSignSprites) {
      const mat = sprite.material as THREE.SpriteMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
  }
}
