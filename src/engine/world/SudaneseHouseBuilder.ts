import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PhysicsSystem } from '../physics/PhysicsSystem';
import { InteractionSystem } from './InteractionSystem';
import { CharacterRig } from '../character/CharacterBuilder';

export type HeldKitchenItem =
  | 'none'
  | 'milk'
  | 'bread'
  | 'tea_cup'
  | 'broom'
  | 'shop_item'
  | 'shop_crate'
  | 'trash_bag';
export type TeaPotStage = 'empty' | 'heating_milk' | 'milk_ready' | 'tea_ready';

export const HOUSE_WORLD_BOUNDS = {
  centerX: -16,
  centerZ: 75,
  minX: -21.5,
  maxX: -10.5,
  minZ: 70.0,
  maxZ: 80.5,
  sleepPose: { x: -19.2, y: 0.15, z: 78.75, yaw: 0 },
  wakeStandPose: { x: -17.9, y: 0.03, z: 78.2, yaw: Math.PI * 0.5 },
  prayerPose: { x: -13.4, y: 0.04, z: 74.0, yaw: Math.PI * 0.72 },
};

function createPrayerMatTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(0, 0, 128, 256);

    ctx.strokeStyle = '#d69f4c';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 112, 240);

    ctx.strokeStyle = '#f5e6c8';
    ctx.lineWidth = 3;
    ctx.strokeRect(16, 16, 96, 224);

    // Mihrab arch
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.moveTo(26, 215);
    ctx.lineTo(26, 95);
    ctx.quadraticCurveTo(64, 30, 102, 95);
    ctx.lineTo(102, 215);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Tassels at ends
    ctx.fillStyle = '#e7dcc8';
    for (let x = 10; x < 120; x += 8) {
      ctx.fillRect(x, 0, 3, 7);
      ctx.fillRect(x, 249, 3, 7);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMudPlasterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#bfa27c';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 650; i++) {
      const x = (i * 73) % 256;
      const y = (i * 139) % 256;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(90, 65, 38, 0.08)' : 'rgba(245, 232, 210, 0.07)';
      ctx.fillRect(x, y, 4 + (i % 6), 2 + (i % 4));
    }
    // Weathered base strip
    const grad = ctx.createLinearGradient(0, 200, 0, 256);
    grad.addColorStop(0, 'rgba(92, 68, 44, 0)');
    grad.addColorStop(1, 'rgba(92, 68, 44, 0.25)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 200, 256, 56);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

const HOUSE_MAT_POOL = new Map<string, THREE.MeshStandardMaterial>();
function getHouseStdMat(
  color: string,
  roughness = 0.6,
  metalness = 0
): THREE.MeshStandardMaterial {
  const key = `${color}_${roughness.toFixed(2)}_${metalness.toFixed(2)}`;
  let mat = HOUSE_MAT_POOL.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    mat.userData.__sharedCached = true;
    HOUSE_MAT_POOL.set(key, mat);
  }
  return mat;
}

const SHARED_MILK_BODY_GEO = new THREE.CylinderGeometry(0.05, 0.055, 0.17, 10);
const SHARED_MILK_NECK_GEO = new THREE.CylinderGeometry(0.024, 0.046, 0.05, 10);
const SHARED_MILK_CAP_GEO = new THREE.CylinderGeometry(0.026, 0.026, 0.024, 10);
const SHARED_MILK_LABEL_GEO = new THREE.CylinderGeometry(0.053, 0.054, 0.07, 10);

const SHARED_BREAD_DISH_GEO = new THREE.CylinderGeometry(0.11, 0.085, 0.02, 12);
const SHARED_BREAD_LOAF_GEO = new THREE.CylinderGeometry(0.075, 0.08, 0.025, 10);
const SHARED_DATE_GEO = new THREE.CapsuleGeometry(0.012, 0.02, 4, 6);

const SHARED_CUP_GLASS_GEO = new THREE.CylinderGeometry(0.038, 0.03, 0.095, 10);
const SHARED_CUP_LIQUID_GEO = new THREE.CylinderGeometry(0.034, 0.028, 0.07, 10);

const SHARED_BROOM_HANDLE_GEO = new THREE.CylinderGeometry(0.015, 0.015, 1.1, 8);
const SHARED_BROOM_BIND_GEO = new THREE.CylinderGeometry(0.024, 0.024, 0.06, 8);
const SHARED_BROOM_BRISTLE_GEO = new THREE.ConeGeometry(0.12, 0.32, 8);

const SHARED_HAND_ITEM_BOX_GEO = new THREE.BoxGeometry(0.16, 0.22, 0.12);
const SHARED_HAND_ITEM_LBL_GEO = new THREE.BoxGeometry(0.165, 0.1, 0.06);
const SHARED_HAND_CRATE_GEO = new THREE.BoxGeometry(0.38, 0.24, 0.3);
const SHARED_HAND_PRODUCE_GEO = new THREE.SphereGeometry(0.09, 6, 6);
const SHARED_HAND_TRASH_SACK_GEO = new THREE.SphereGeometry(0.14, 8, 7);
const SHARED_HAND_TRASH_NECK_GEO = new THREE.CylinderGeometry(0.035, 0.06, 0.08, 7);

for (const g of [
  SHARED_MILK_BODY_GEO,
  SHARED_MILK_NECK_GEO,
  SHARED_MILK_CAP_GEO,
  SHARED_MILK_LABEL_GEO,
  SHARED_BREAD_DISH_GEO,
  SHARED_BREAD_LOAF_GEO,
  SHARED_DATE_GEO,
  SHARED_CUP_GLASS_GEO,
  SHARED_CUP_LIQUID_GEO,
  SHARED_BROOM_HANDLE_GEO,
  SHARED_BROOM_BIND_GEO,
  SHARED_BROOM_BRISTLE_GEO,
  SHARED_HAND_ITEM_BOX_GEO,
  SHARED_HAND_ITEM_LBL_GEO,
  SHARED_HAND_CRATE_GEO,
  SHARED_HAND_PRODUCE_GEO,
  SHARED_HAND_TRASH_SACK_GEO,
  SHARED_HAND_TRASH_NECK_GEO,
]) {
  g.userData.__sharedCached = true;
}

const SHARED_CUP_GLASS_MAT = new THREE.MeshStandardMaterial({
  color: '#e2e8f0',
  roughness: 0.18,
  metalness: 0.15,
  transparent: true,
  opacity: 0.78,
});
SHARED_CUP_GLASS_MAT.userData.__sharedCached = true;

function mergeHouseGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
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
  geos.forEach((g) => g.dispose());
  if (!merged) return new THREE.BoxGeometry(0.1, 0.1, 0.1);
  merged.computeBoundingSphere();
  return merged;
}

function freezeHouseStatic(obj: THREE.Object3D): void {
  obj.matrixAutoUpdate = false;
  obj.updateMatrix();
}

function createMilkBottleMesh(): THREE.Group {
  const g = new THREE.Group();
  const bottleMat = getHouseStdMat('#f8fafc', 0.35);
  const capMat = getHouseStdMat('#2563eb', 0.45);
  const labelMat = getHouseStdMat('#38bdf8', 0.5);

  const body = new THREE.Mesh(SHARED_MILK_BODY_GEO, bottleMat);
  body.position.y = 0.085;
  g.add(body);

  const neck = new THREE.Mesh(SHARED_MILK_NECK_GEO, bottleMat);
  neck.position.y = 0.19;
  g.add(neck);

  const cap = new THREE.Mesh(SHARED_MILK_CAP_GEO, capMat);
  cap.position.y = 0.222;
  g.add(cap);

  const label = new THREE.Mesh(SHARED_MILK_LABEL_GEO, labelMat);
  label.position.y = 0.095;
  g.add(label);
  return g;
}

function createBreakfastMesh(): THREE.Group {
  const g = new THREE.Group();
  const dishMat = getHouseStdMat('#cbd5e1', 0.4, 0.3);
  const breadMat = getHouseStdMat('#d4a36a', 0.85);
  const dateMat = getHouseStdMat('#5c3118', 0.65);

  const dish = new THREE.Mesh(SHARED_BREAD_DISH_GEO, dishMat);
  dish.position.y = 0.01;
  g.add(dish);

  const bread = new THREE.Mesh(SHARED_BREAD_LOAF_GEO, breadMat);
  bread.position.set(-0.01, 0.032, 0);
  g.add(bread);

  for (let i = 0; i < 3; i++) {
    const d = new THREE.Mesh(SHARED_DATE_GEO, dateMat);
    d.rotation.z = Math.PI * 0.45;
    d.position.set(0.038, 0.035, -0.03 + i * 0.03);
    g.add(d);
  }
  return g;
}

function createTeaCupMesh(): THREE.Group {
  const g = new THREE.Group();
  const teaMat = getHouseStdMat('#b67845', 0.25);

  const cup = new THREE.Mesh(SHARED_CUP_GLASS_GEO, SHARED_CUP_GLASS_MAT);
  cup.position.y = 0.048;
  g.add(cup);

  const liquid = new THREE.Mesh(SHARED_CUP_LIQUID_GEO, teaMat);
  liquid.position.y = 0.042;
  g.add(liquid);
  return g;
}

function createHandBroomMesh(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = getHouseStdMat('#8b5a2b', 0.8);
  const strawMat = getHouseStdMat('#d4b483', 0.95);
  const bindingMat = getHouseStdMat('#b91c1c', 0.6);

  // Handle
  const handle = new THREE.Mesh(SHARED_BROOM_HANDLE_GEO, woodMat);
  handle.position.y = 0.35;
  g.add(handle);

  // Binding
  const binding = new THREE.Mesh(SHARED_BROOM_BIND_GEO, bindingMat);
  binding.position.y = -0.15;
  g.add(binding);

  // Straw bristles (flat fan)
  const bristles = new THREE.Mesh(SHARED_BROOM_BRISTLE_GEO, strawMat);
  bristles.position.y = -0.32;
  bristles.scale.set(1.4, 1.0, 0.4);
  g.add(bristles);

  return g;
}

function createHandShopItemMesh(): THREE.Group {
  const g = new THREE.Group();
  const boxMat = getHouseStdMat('#e0a96d', 0.7);
  const labelMat = getHouseStdMat('#2563eb', 0.5);

  const box = new THREE.Mesh(SHARED_HAND_ITEM_BOX_GEO, boxMat);
  box.position.y = 0.08;
  g.add(box);

  const label = new THREE.Mesh(SHARED_HAND_ITEM_LBL_GEO, labelMat);
  label.position.y = 0.08;
  g.add(label);

  return g;
}

function createHandShopCrateMesh(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = getHouseStdMat('#7c4a1e', 0.85);
  const crate = new THREE.Mesh(SHARED_HAND_CRATE_GEO, woodMat);
  crate.position.set(0, 0.1, 0.12);
  g.add(crate);

  const produceMat = getHouseStdMat('#16a34a', 0.7);
  const produce = new THREE.Mesh(SHARED_HAND_PRODUCE_GEO, produceMat);
  produce.position.set(0, 0.22, 0.12);
  g.add(produce);

  return g;
}

function createHandTrashBagMesh(): THREE.Group {
  const g = new THREE.Group();
  const bagMat = getHouseStdMat('#1e293b', 0.72);
  const knotMat = getHouseStdMat('#334155', 0.65);

  const sack = new THREE.Mesh(SHARED_HAND_TRASH_SACK_GEO, bagMat);
  sack.scale.set(1.0, 1.25, 0.92);
  sack.position.y = -0.14;
  g.add(sack);

  const neck = new THREE.Mesh(SHARED_HAND_TRASH_NECK_GEO, knotMat);
  neck.position.y = 0.03;
  g.add(neck);
  return g;
}

export class SudaneseHouseBuilder {
  public readonly group = new THREE.Group();
  private interiorGroup = new THREE.Group();
  private interiorVisible = true;

  private doorPivot = new THREE.Group();
  private doorOpen = false;
  private doorAngle = 0;

  private fridgeDoorPivot = new THREE.Group();
  private fridgeOpen = false;
  private fridgeAngle = 0;
  private fridgeInteriorLightMat!: THREE.MeshStandardMaterial;

  private fanBlades = new THREE.Group();
  private wuduWaterStream!: THREE.Mesh;

  private milkInFridgeMesh!: THREE.Group;
  private breadInFridgeMesh!: THREE.Group;
  private potLiquidMesh!: THREE.Mesh;
  private potLiquidMat!: THREE.MeshStandardMaterial;
  private burnerGlowMat!: THREE.MeshStandardMaterial;
  private steamPuffs: THREE.Mesh[] = [];
  private interiorLampLight: THREE.PointLight | null = null;
  private interiorBulbMat!: THREE.MeshStandardMaterial;
  private lightsOn = true;
  private lightSwitchLedMat!: THREE.MeshStandardMaterial;

  private hasMilkInFridge = true;
  private hasBreadInFridge = true;
  private teaStage: TeaPotStage = 'empty';
  private heatingTimer = 0;

  // Player right-hand attached props
  private handPropsParent: THREE.Object3D | null = null;
  private handMilkMesh: THREE.Group | null = null;
  private handBreadMesh: THREE.Group | null = null;
  private handTeaCupMesh: THREE.Group | null = null;
  private handBroomMesh: THREE.Group | null = null;
  private handShopItemMesh: THREE.Group | null = null;
  private handShopCrateMesh: THREE.Group | null = null;
  private handTrashBagMesh: THREE.Group | null = null;

  constructor(
    private physics: PhysicsSystem,
    private interactions: InteractionSystem,
    private isLowPower: boolean
  ) {
    this.group.name = 'OldSudaneseHomeRoot';
    this.interiorGroup.name = 'OldSudaneseHomeInterior';
    this.group.add(this.interiorGroup);
  }

  public build(): void {
    const plasterTex = createMudPlasterTexture();
    const wallMat = new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.92 });
    const trimWoodMat = new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.85 });
    const floorMat = new THREE.MeshStandardMaterial({ color: '#9e8b74', roughness: 0.9 });
    const metalMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.45, metalness: 0.7 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#786c5e', roughness: 0.86, metalness: 0.25 });

    const { minX, maxX, minZ, maxZ, centerX, centerZ } = HOUSE_WORLD_BOUNDS;
    const width = maxX - minX; // 11.0
    const depth = maxZ - minZ; // 10.5
    const wallH = 3.2;

    // 1. Foundation Floor + Courtyard Path to Boulevard 3 (top = 0.03m, registered as floorSlab)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, depth), floorMat);
    floor.position.set(centerX, 0.01, centerZ);
    floor.receiveShadow = true;
    freezeHouseStatic(floor);
    this.group.add(floor);
    this.physics.addFloorSlab({
      id: 'house_floor_slab',
      minX,
      maxX,
      minY: -0.05,
      maxY: 0.03,
      minZ,
      maxZ,
    });

    const yardPad = new THREE.Mesh(new THREE.BoxGeometry(width + 2.0, 0.008, 4.4), floorMat);
    yardPad.position.set(centerX, 0.006, minZ - 2.2);
    yardPad.receiveShadow = true;
    freezeHouseStatic(yardPad);
    this.group.add(yardPad);

    const pathMat = new THREE.MeshStandardMaterial({
      color: '#8f7d67',
      roughness: 0.94,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const frontPath = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.008, 1.48), pathMat);
    frontPath.position.set(centerX, 0.005, 64.86);
    frontPath.receiveShadow = true;
    freezeHouseStatic(frontPath);
    this.group.add(frontPath);

    // Roof with skylight/rafters opening feel & weathered tin edge (+ camera-blocking collider)
    const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.5, 0.16, depth + 0.5), roofMat);
    roof.position.set(centerX, wallH + 0.07, centerZ);
    roof.castShadow = true;
    freezeHouseStatic(roof);
    this.group.add(roof);
    this.physics.addStaticBox(
      {
        id: 'house_roof_col',
        minX: minX - 0.25,
        maxX: maxX + 0.25,
        minY: wallH - 0.05,
        maxY: wallH + 0.22,
        minZ: minZ - 0.25,
        maxZ: maxZ + 0.25,
      },
      true,
      false
    );

    // 2. Walls with real doorway & window openings + Physics colliders (batched into 1 mesh)
    const wallGeos: THREE.BufferGeometry[] = [];
    const addWall = (
      id: string,
      wx: number,
      wy: number,
      wz: number,
      sx: number,
      sy: number,
      sz: number,
      addPlayerCollider = true,
      addCameraCollider = true
    ) => {
      const box = new THREE.BoxGeometry(sx, sy, sz);
      box.translate(wx, wy, wz);
      wallGeos.push(box);
      if (addPlayerCollider || addCameraCollider) {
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
          addCameraCollider,
          addPlayerCollider
        );
      }
    };

    // South Back Wall (solid, full outer corner span)
    addWall('house_wall_south', centerX, wallH * 0.5, maxZ, width + 0.24, wallH, 0.24);
    // West Bedroom Wall (slightly inset thickness + tiny corner seat inside front/back walls to prevent pinholes & z-fighting)
    addWall('house_wall_west', minX, wallH * 0.5, centerZ, 0.236, wallH, depth - 0.22);
    // East Kitchen/Courtyard Wall
    addWall('house_wall_east', maxX, wallH * 0.5, centerZ, 0.236, wallH, depth - 0.22);

    // North Front Wall split around 1.44m wide Doorway [-16.72 .. -15.28] for smooth player passage
    // West Front segment [-21.62 .. -16.72] = 4.90m
    addWall('house_wall_north_w', -19.17, wallH * 0.5, minZ, 4.90, wallH, 0.24);
    // East Front segment [-15.28 .. -10.38] = 4.90m
    addWall('house_wall_north_e', -12.83, wallH * 0.5, minZ, 4.90, wallH, 0.24);
    // Lintel above front door (y = 2.25 .. 3.2) blocks camera rays without blocking player walk
    addWall('house_wall_door_lintel', -16.0, 2.725, minZ, 1.48, 0.95, 0.24, false, true);

    // Window wooden shutter frames on Front North wall for daylight visibility (merged)
    const frameGeos: THREE.BufferGeometry[] = [];
    const paneGeos: THREE.BufferGeometry[] = [];
    const paneMat = new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#f59e0b',
      emissiveIntensity: 0.28,
      roughness: 0.3,
    });
    for (const winX of [-19.0, -13.0]) {
      const f = new THREE.BoxGeometry(1.15, 0.9, 0.28);
      f.translate(winX, 1.65, minZ);
      frameGeos.push(f);
      const p = new THREE.BoxGeometry(0.95, 0.72, 0.3);
      p.translate(winX, 1.65, minZ);
      paneGeos.push(p);
    }
    const mergedPanes = new THREE.Mesh(mergeHouseGeos(paneGeos), paneMat);
    freezeHouseStatic(mergedPanes);
    this.group.add(mergedPanes);

    // Interior Bedroom Divider Wall at x = -15.8 (z = 75.8..80.38 -> meets back wall inner face cleanly)
    addWall('house_wall_divider', -15.8, wallH * 0.5, 78.09, 0.2, wallH, 4.58);

    const mergedWalls = new THREE.Mesh(mergeHouseGeos(wallGeos), wallMat);
    mergedWalls.castShadow = true;
    mergedWalls.receiveShadow = true;
    freezeHouseStatic(mergedWalls);
    this.group.add(mergedWalls);

    // 3. Articulated Wooden Front Door at x = -16.0, z = 70.0 (swings cleanly outward to prevent blocking)
    this.doorPivot.position.set(-16.72, 0.03, minZ);
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.15, 0.08), trimWoodMat);
    doorLeaf.position.set(0.71, 1.075, 0);
    doorLeaf.castShadow = true;
    this.doorPivot.add(doorLeaf);

    const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.14), metalMat);
    doorHandle.position.set(1.26, 1.0, 0);
    this.doorPivot.add(doorHandle);
    this.group.add(this.doorPivot);

    // Start with front door closed collider (opened smoothly on interact)
    this.syncDoorCollider();
    this.interactions.register({
      id: 'house_front_door',
      type: 'house_door',
      labelAr: 'باب المنزل الخشبي',
      actionLabelAr: 'فتح الباب',
      position: new THREE.Vector3(-16.0, 0, minZ),
      radius: 2.3,
    });

    // House signage beside front door merged with window frames
    const signGeo = new THREE.BoxGeometry(0.9, 0.32, 0.06);
    signGeo.translate(-14.6, 1.85, minZ - 0.15);
    frameGeos.push(signGeo);
    const mergedTrimFrames = new THREE.Mesh(mergeHouseGeos(frameGeos), trimWoodMat);
    freezeHouseStatic(mergedTrimFrames);
    this.group.add(mergedTrimFrames);

    // Warm interior ceiling lamp so house interior is never dark even at night
    this.interiorBulbMat = new THREE.MeshStandardMaterial({
      color: '#fffbeb',
      emissive: '#fbbf24',
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const lampCord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.45, 6), metalMat);
    lampCord.position.set(-14.0, 2.95, 76.2);
    freezeHouseStatic(lampCord);
    this.interiorGroup.add(lampCord);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), this.interiorBulbMat);
    bulb.position.set(-14.0, 2.7, 76.2);
    freezeHouseStatic(bulb);
    this.interiorGroup.add(bulb);

    if (!this.isLowPower) {
      this.interiorLampLight = new THREE.PointLight(0xffdca8, 1.8, 13.5, 1.4);
      this.interiorLampLight.position.set(-14.0, 2.55, 76.2);
      this.interiorGroup.add(this.interiorLampLight);
    }

    // House light switch near the front door (inside wall)
    this.lightSwitchLedMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#10b981',
      emissiveIntensity: 0.8,
      roughness: 0.3,
    });
    const switchBox = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.04), getHouseStdMat('#334155', 0.5));
    switchBox.position.set(-15.4, 1.35, minZ + 0.35);
    freezeHouseStatic(switchBox);
    this.interiorGroup.add(switchBox);

    const switchLed = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.06), this.lightSwitchLedMat);
    switchLed.position.set(-15.4, 1.35, minZ + 0.37);
    freezeHouseStatic(switchLed);
    this.interiorGroup.add(switchLed);

    this.interactions.register({
      id: 'house_light_switch',
      type: 'house_light_switch',
      labelAr: 'مفتاح إنارة المنزل',
      actionLabelAr: 'إطفاء إنارة المنزل',
      position: new THREE.Vector3(-15.4, 1.35, minZ + 0.5),
      radius: 1.8,
    });

    // 4. BEDROOM: Old Sudanese Bed (عنقريب) + Simple Ceiling Fan
    this.buildBedroomSection(trimWoodMat, metalMat);

    // 5. PRAYER CORNER: Wudu Tap/Basin + Woven Sudanese Prayer Rug
    this.buildPrayerCorner(trimWoodMat, metalMat);

    // 6. KITCHEN: Old Fridge (Opening Door + Visible Milk & Bread) + Stove + Kettle + Tea Tools
    this.buildKitchenSection(trimWoodMat, metalMat);
  }

  private buildBedroomSection(
    woodMat: THREE.MeshStandardMaterial,
    metalMat: THREE.MeshStandardMaterial
  ): void {
    const bx = -19.2;
    const bz = 78.6;
    const bedGroup = new THREE.Group();
    bedGroup.position.set(bx, 0.03, bz);

    // 4 wooden legs
    for (const lx of [-0.46, 0.46]) {
      for (const lz of [-0.92, 0.92]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.42, 8), woodMat);
        leg.position.set(lx, 0.21, lz);
        leg.castShadow = true;
        bedGroup.add(leg);
      }
    }
    // Frame rails + woven rope deck
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.08, 1.98), woodMat);
    frame.position.y = 0.4;
    bedGroup.add(frame);

    const mattress = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.13, 1.86),
      new THREE.MeshStandardMaterial({ color: '#d6cbb8', roughness: 0.92 })
    );
    mattress.position.y = 0.49;
    mattress.castShadow = true;
    bedGroup.add(mattress);

    const blanket = new THREE.Mesh(
      new THREE.BoxGeometry(0.98, 0.05, 1.1),
      new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.9 })
    );
    blanket.position.set(0, 0.56, 0.36);
    bedGroup.add(blanket);

    const pillow = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.11, 0.34),
      new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.85 })
    );
    pillow.position.set(0, 0.6, -0.68);
    bedGroup.add(pillow);

    this.interiorGroup.add(bedGroup);
    this.physics.addStaticBox({
      id: 'house_bed_col',
      minX: bx - 0.56,
      maxX: bx + 0.56,
      minY: 0,
      maxY: 0.72,
      minZ: bz - 1.02,
      maxZ: bz + 1.02,
    });

    this.interactions.register({
      id: 'house_bed',
      type: 'house_bed',
      labelAr: 'السرير القديم (عنقريب)',
      actionLabelAr: 'نوم / راحة على السرير',
      position: new THREE.Vector3(bx + 1.0, 0, bz),
      radius: 2.2,
    });

    // Bedside wooden stool
    const stool = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.44, 0.45), woodMat);
    stool.position.set(-20.4, 0.25, 78.2);
    freezeHouseStatic(stool);
    this.interiorGroup.add(stool);
    this.physics.addStaticBox({
      id: 'house_stool_col',
      minX: -20.65,
      maxX: -20.15,
      minY: 0,
      maxY: 0.6,
      minZ: 77.95,
      maxZ: 78.45,
    });

    // Simple Ceiling Fan spinning gently over bedroom
    const fanRoot = new THREE.Group();
    fanRoot.position.set(-18.6, 2.95, 77.2);
    const downRod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 8), metalMat);
    downRod.position.y = 0.08;
    fanRoot.add(downRod);

    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), metalMat);
    motor.position.y = -0.08;
    fanRoot.add(motor);

    this.fanBlades.position.y = -0.09;
    const bladeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.45, metalness: 0.35 });
    const bladeGeo = new THREE.BoxGeometry(0.56, 0.015, 0.11);
    for (let i = 0; i < 3; i++) {
      const bHolder = new THREE.Group();
      bHolder.rotation.y = (i * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.position.x = 0.34;
      blade.rotation.x = 0.14;
      bHolder.add(blade);
      this.fanBlades.add(bHolder);
    }
    fanRoot.add(this.fanBlades);
    this.interiorGroup.add(fanRoot);
  }

  private buildPrayerCorner(
    _woodMat: THREE.MeshStandardMaterial,
    metalMat: THREE.MeshStandardMaterial
  ): void {
    // 1. Wudu Basin & Tap (x = -11.3, z = 71.8)
    const wx = -11.3;
    const wz = 71.8;
    const wuduGroup = new THREE.Group();
    wuduGroup.position.set(wx, 0.03, wz);

    const ceramicMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.25 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#d69f4c', roughness: 0.3, metalness: 0.8 });

    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.72, 0.55), ceramicMat);
    pedestal.position.y = 0.36;
    pedestal.castShadow = true;
    wuduGroup.add(pedestal);

    const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.14, 12), ceramicMat);
    basin.position.set(-0.08, 0.76, 0);
    wuduGroup.add(basin);

    const tapPost = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.28, 8), brassMat);
    tapPost.position.set(0.16, 0.88, 0);
    wuduGroup.add(tapPost);

    const tapSpout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.03), brassMat);
    tapSpout.position.set(0.07, 1.0, 0);
    wuduGroup.add(tapSpout);

    // Traditional water pitcher (إبريق) beside basin
    const jug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.09, 0.24, 10),
      new THREE.MeshStandardMaterial({ color: '#0369a1', roughness: 0.45 })
    );
    jug.position.set(-0.1, 0.12, 0.42);
    wuduGroup.add(jug);

    this.wuduWaterStream = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.016, 0.26, 6),
      new THREE.MeshStandardMaterial({
        color: '#7dd3fc',
        emissive: '#38bdf8',
        emissiveIntensity: 0.25,
        transparent: true,
        opacity: 0.8,
      })
    );
    this.wuduWaterStream.position.set(-0.01, 0.86, 0);
    this.wuduWaterStream.visible = false;
    wuduGroup.add(this.wuduWaterStream);

    this.interiorGroup.add(wuduGroup);
    this.physics.addStaticBox({
      id: 'house_wudu_col',
      minX: wx - 0.35,
      maxX: wx + 0.35,
      minY: 0,
      maxY: 1.15,
      minZ: wz - 0.35,
      maxZ: wz + 0.35,
    });

    this.interactions.register({
      id: 'house_wudu',
      type: 'house_wudu',
      labelAr: 'مغسلة الوضوء',
      actionLabelAr: 'الوضوء بالماء',
      position: new THREE.Vector3(wx - 0.8, 0, wz),
      radius: 2.0,
    });

    // 2. Woven Sudanese Prayer Rug (سجادة صلاة) at x = -13.4, z = 74.0
    const px = HOUSE_WORLD_BOUNDS.prayerPose.x;
    const pz = HOUSE_WORLD_BOUNDS.prayerPose.z;
    const matTex = createPrayerMatTexture();
    const prayerMat = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.015, 1.24),
      new THREE.MeshStandardMaterial({
        map: matTex,
        roughness: 0.9,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    prayerMat.position.set(px, 0.038, pz);
    prayerMat.rotation.y = HOUSE_WORLD_BOUNDS.prayerPose.yaw;
    prayerMat.receiveShadow = true;
    freezeHouseStatic(prayerMat);
    this.interiorGroup.add(prayerMat);

    // Small lantern stand near prayer mat
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.24, 8), metalMat);
    lantern.position.set(px + 0.72, 0.15, pz - 0.55);
    freezeHouseStatic(lantern);
    this.interiorGroup.add(lantern);

    this.interactions.register({
      id: 'house_prayer_mat',
      type: 'house_prayer_mat',
      labelAr: 'سجادة الصلاة (اختيارية)',
      actionLabelAr: 'أداء الصلاة',
      position: new THREE.Vector3(px, 0, pz),
      radius: 1.9,
    });
  }

  private buildKitchenSection(
    woodMat: THREE.MeshStandardMaterial,
    metalMat: THREE.MeshStandardMaterial
  ): void {
    // 1. OLD FRIDGE (x = -11.6, z = 79.4, facing -Z)
    const fx = -11.6;
    const fz = 79.4;
    const fridgeGroup = new THREE.Group();
    fridgeGroup.position.set(fx, 0.03, fz);

    const fridgeMat = new THREE.MeshStandardMaterial({ color: '#e5e0d5', roughness: 0.65, metalness: 0.15 });
    const innerMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.55 });
    this.fridgeInteriorLightMat = new THREE.MeshStandardMaterial({
      color: '#fef9c3',
      emissive: '#fde047',
      emissiveIntensity: 0.1,
    });

    // Hollow fridge cabinet (back, left, right, top, bottom, shelves) so door opens to REAL interior!
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.66, 0.08), fridgeMat);
    back.position.set(0, 0.83, 0.34);
    fridgeGroup.add(back);

    for (const sx of [-0.4, 0.4]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.66, 0.68), fridgeMat);
      side.position.set(sx, 0.83, 0.02);
      side.castShadow = true;
      fridgeGroup.add(side);
    }
    for (const sy of [0.04, 0.62, 1.12, 1.63]) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.62), innerMat);
      shelf.position.set(0, sy, 0.02);
      fridgeGroup.add(shelf);
    }

    const innerLightStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.06, 0.06),
      this.fridgeInteriorLightMat
    );
    innerLightStrip.position.set(0, 1.56, 0.18);
    fridgeGroup.add(innerLightStrip);

    // Milk Bottle & Breakfast Plate visibly sitting inside on fridge shelves!
    this.milkInFridgeMesh = createMilkBottleMesh();
    this.milkInFridgeMesh.position.set(-0.14, 0.64, -0.06);
    fridgeGroup.add(this.milkInFridgeMesh);

    this.breadInFridgeMesh = createBreakfastMesh();
    this.breadInFridgeMesh.position.set(0.14, 1.14, -0.04);
    fridgeGroup.add(this.breadInFridgeMesh);

    // Hinged Fridge Door on front (-Z side), hinge on right (+0.42)
    this.fridgeDoorPivot.position.set(0.41, 0, -0.32);
    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.64, 0.06), fridgeMat);
    doorPanel.position.set(-0.42, 0.82, 0);
    doorPanel.castShadow = true;
    this.fridgeDoorPivot.add(doorPanel);

    const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.06), metalMat);
    doorHandle.position.set(-0.76, 0.96, -0.04);
    this.fridgeDoorPivot.add(doorHandle);
    fridgeGroup.add(this.fridgeDoorPivot);

    this.interiorGroup.add(fridgeGroup);
    this.physics.addStaticBox({
      id: 'house_fridge_col',
      minX: fx - 0.46,
      maxX: fx + 0.46,
      minY: 0,
      maxY: 1.85,
      minZ: fz - 0.36,
      maxZ: fz + 0.4,
    });

    this.interactions.register({
      id: 'house_fridge',
      type: 'house_fridge',
      labelAr: 'الثلاجة القديمة',
      actionLabelAr: 'فتح الثلاجة',
      position: new THREE.Vector3(fx, 0, fz - 0.75),
      radius: 1.9,
    });

    // 2. KITCHEN COUNTER, STOVE & TEA TOOLS (x = -13.9, z = 79.5)
    const cx = -13.9;
    const cz = 79.5;
    const counterGroup = new THREE.Group();
    counterGroup.position.set(cx, 0.03, cz);

    const counterBase = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.86, 0.72), woodMat);
    counterBase.position.y = 0.43;
    counterBase.castShadow = true;
    counterBase.receiveShadow = true;
    counterGroup.add(counterBase);

    const counterTop = new THREE.Mesh(
      new THREE.BoxGeometry(2.16, 0.06, 0.76),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4 })
    );
    counterTop.position.y = 0.89;
    counterGroup.add(counterTop);

    // Stove burner unit on counter
    const stoveBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.08, 0.48),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.45, metalness: 0.65 })
    );
    stoveBody.position.set(-0.35, 0.96, 0);
    counterGroup.add(stoveBody);

    this.burnerGlowMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      emissive: '#ea580c',
      emissiveIntensity: 0,
      roughness: 0.5,
    });
    const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 14), this.burnerGlowMat);
    burner.position.set(-0.35, 1.01, 0);
    counterGroup.add(burner);

    // Pot / Halla (الحلة / البراد) on burner
    const potMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.25, metalness: 0.82 });
    const potWall = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.105, 0.16, 14, 1, true),
      new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.25,
        metalness: 0.82,
        side: THREE.DoubleSide,
      })
    );
    potWall.position.set(-0.35, 1.1, 0);
    counterGroup.add(potWall);

    const potBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.02, 14), potMat);
    potBottom.position.set(-0.35, 1.03, 0);
    counterGroup.add(potBottom);

    this.potLiquidMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2 });
    this.potLiquidMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 12), this.potLiquidMat);
    this.potLiquidMesh.position.set(-0.35, 1.11, 0);
    this.potLiquidMesh.visible = false;
    counterGroup.add(this.potLiquidMesh);

    // Rising steam puffs above pot
    const steamMat = new THREE.MeshBasicMaterial({
      color: '#f8fafc',
      transparent: true,
      opacity: 0.45,
    });
    for (let s = 0; s < 3; s++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 6), steamMat);
      puff.position.set(-0.35 + (s - 1) * 0.04, 1.24 + s * 0.09, 0);
      puff.visible = false;
      counterGroup.add(puff);
      this.steamPuffs.push(puff);
    }

    // Tea & Sugar Canisters + Spare Cups on right side of counter
    const teaBox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.16, 10),
      new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.55 })
    );
    teaBox.position.set(0.35, 1.0, 0.05);
    counterGroup.add(teaBox);

    const sugarBox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.15, 10),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.55 })
    );
    sugarBox.position.set(0.54, 1.0, 0.08);
    counterGroup.add(sugarBox);

    const spareCup = createTeaCupMesh();
    spareCup.position.set(0.75, 0.92, -0.1);
    counterGroup.add(spareCup);

    this.interiorGroup.add(counterGroup);
    this.physics.addStaticBox({
      id: 'house_counter_col',
      minX: cx - 1.1,
      maxX: cx + 1.1,
      minY: 0,
      maxY: 1.25,
      minZ: cz - 0.42,
      maxZ: cz + 0.42,
    });

    this.interactions.register({
      id: 'house_stove_pot',
      type: 'house_stove_pot',
      labelAr: 'موقد وأدوات الشاي',
      actionLabelAr: 'تحضير الشاي',
      position: new THREE.Vector3(cx - 0.25, 0, cz - 0.75),
      radius: 2.0,
    });

    // Sub-interactables inside fridge (only appear active once fridge door is opened)
    this.interactions.register({
      id: 'house_fridge_milk',
      type: 'house_fridge_milk',
      labelAr: 'اللبن داخل الثلاجة',
      actionLabelAr: 'شيل اللبن',
      position: new THREE.Vector3(fx - 0.15, -50, fz - 0.72), // Hidden under y-threshold until fridge opened!
      radius: 1.85,
    });
    this.interactions.register({
      id: 'house_fridge_bread',
      type: 'house_fridge_bread',
      labelAr: 'فطور (خبز وتمر) في الثلاجة',
      actionLabelAr: 'شيل الفطور',
      position: new THREE.Vector3(fx + 0.18, -50, fz - 0.72),
      radius: 1.85,
    });
  }

  public isDoorOpen(): boolean {
    return this.doorOpen;
  }

  public toggleDoor(): boolean {
    this.doorOpen = !this.doorOpen;
    this.syncDoorCollider();
    this.interactions.updateLabel(
      'house_front_door',
      this.doorOpen ? 'إغلاق الباب' : 'فتح الباب'
    );
    return this.doorOpen;
  }

  public toggleLights(): boolean {
    this.lightsOn = !this.lightsOn;
    this.interactions.updateLabel(
      'house_light_switch',
      this.lightsOn ? 'إطفاء إنارة المنزل' : 'تشغيل إنارة المنزل'
    );
    if (this.lightSwitchLedMat) {
      this.lightSwitchLedMat.color.set(this.lightsOn ? '#10b981' : '#ef4444');
      this.lightSwitchLedMat.emissive.set(this.lightsOn ? '#10b981' : '#ef4444');
    }
    return this.lightsOn;
  }

  private syncDoorCollider(): void {
    if (this.doorOpen) {
      this.physics.removeStaticBox('house_front_door_col');
      this.physics.addStaticBox({
        id: 'house_front_door_open_col',
        minX: -17.04,
        maxX: -16.64,
        minY: 0,
        maxY: 2.22,
        minZ: 68.58,
        maxZ: 70.02,
      });
    } else {
      this.physics.removeStaticBox('house_front_door_open_col');
      this.physics.addStaticBox({
        id: 'house_front_door_col',
        minX: -16.75,
        maxX: -15.25,
        minY: 0,
        maxY: 2.3,
        minZ: HOUSE_WORLD_BOUNDS.minZ - 0.12,
        maxZ: HOUSE_WORLD_BOUNDS.minZ + 0.12,
      });
    }
  }

  public isFridgeOpen(): boolean {
    return this.fridgeOpen;
  }

  public toggleFridge(): boolean {
    this.fridgeOpen = !this.fridgeOpen;
    this.interactions.updateLabel(
      'house_fridge',
      this.fridgeOpen ? 'إغلاق الثلاجة' : 'فتح الثلاجة'
    );
    this.syncFridgeDoorCollider();
    this.syncFridgeInteractables();
    return this.fridgeOpen;
  }

  private syncFridgeDoorCollider(): void {
    if (this.fridgeOpen) {
      this.physics.addStaticBox({
        id: 'house_fridge_open_col',
        minX: -11.24,
        maxX: -10.82,
        minY: 0,
        maxY: 1.72,
        minZ: 78.26,
        maxZ: 79.12,
      });
    } else {
      this.physics.removeStaticBox('house_fridge_open_col');
    }
  }

  private syncFridgeInteractables(): void {
    const fx = -11.6;
    const fz = 79.4;
    const milkPrompt = this.interactions.getById('house_fridge_milk');
    if (milkPrompt) {
      milkPrompt.position.set(
        fx - 0.15,
        this.fridgeOpen && this.hasMilkInFridge ? 0 : -50,
        fz - 0.72
      );
    }
    const breadPrompt = this.interactions.getById('house_fridge_bread');
    if (breadPrompt) {
      breadPrompt.position.set(
        fx + 0.18,
        this.fridgeOpen && this.hasBreadInFridge ? 0 : -50,
        fz - 0.72
      );
    }
  }

  public takeMilkFromFridge(): boolean {
    if (!this.fridgeOpen || !this.hasMilkInFridge) return false;
    this.hasMilkInFridge = false;
    this.milkInFridgeMesh.visible = false;
    this.syncFridgeInteractables();
    this.syncStovePrompt('milk');
    return true;
  }

  public takeBreadFromFridge(): boolean {
    if (!this.fridgeOpen || !this.hasBreadInFridge) return false;
    this.hasBreadInFridge = false;
    this.breadInFridgeMesh.visible = false;
    this.syncFridgeInteractables();
    return true;
  }

  public restockFridgeDaily(): void {
    this.hasMilkInFridge = true;
    this.hasBreadInFridge = true;
    this.milkInFridgeMesh.visible = true;
    this.breadInFridgeMesh.visible = true;
    this.syncFridgeInteractables();
  }

  public getTeaStage(): TeaPotStage {
    return this.teaStage;
  }

  public pourMilkIntoPot(): boolean {
    if (this.teaStage !== 'empty') return false;
    this.teaStage = 'heating_milk';
    this.heatingTimer = 0;
    this.potLiquidMat.color.set('#f8fafc');
    this.potLiquidMesh.visible = true;
    this.burnerGlowMat.emissiveIntensity = 1.6;
    this.syncStovePrompt('none');
    return true;
  }

  public brewTeaFromHotMilk(): boolean {
    if (this.teaStage !== 'milk_ready') return false;
    this.teaStage = 'empty';
    this.potLiquidMesh.visible = false;
    this.burnerGlowMat.emissiveIntensity = 0;
    this.syncStovePrompt('tea_cup');
    return true;
  }

  public syncStovePrompt(held: HeldKitchenItem): void {
    const item = this.interactions.getById('house_stove_pot');
    if (!item) return;
    if (held === 'milk' && this.teaStage === 'empty') {
      item.actionLabelAr = 'وضع اللبن في الحلة وتسخينه';
    } else if (this.teaStage === 'heating_milk') {
      item.actionLabelAr = 'جاري تسخين اللبن...';
    } else if (this.teaStage === 'milk_ready') {
      item.actionLabelAr = 'تحضير الشاي وصبّه في الكوب';
    } else if (held === 'tea_cup') {
      item.actionLabelAr = 'كوب الشاي جاهز بيدك';
    } else {
      item.actionLabelAr = 'موقد الشاي (أحضر اللبن من الثلاجة)';
    }
  }

  public setWuduStreamActive(active: boolean): void {
    if (this.wuduWaterStream) {
      this.wuduWaterStream.visible = active;
    }
  }

  public attachHandPropsToRig(rig: CharacterRig): void {
    const anchor = rig.nodes.rightHandAnchor;
    if (!anchor || this.handPropsParent === anchor) return;
    this.handPropsParent = anchor;

    this.handMilkMesh = createMilkBottleMesh();
    this.handMilkMesh.position.set(0.01, -0.04, 0.05);
    this.handMilkMesh.rotation.x = Math.PI * 0.45;
    this.handMilkMesh.visible = false;
    anchor.add(this.handMilkMesh);

    this.handBreadMesh = createBreakfastMesh();
    this.handBreadMesh.position.set(0.01, -0.03, 0.07);
    this.handBreadMesh.rotation.x = Math.PI * 0.45;
    this.handBreadMesh.visible = false;
    anchor.add(this.handBreadMesh);

    this.handTeaCupMesh = createTeaCupMesh();
    this.handTeaCupMesh.position.set(0.01, -0.04, 0.05);
    this.handTeaCupMesh.rotation.x = Math.PI * 0.45;
    this.handTeaCupMesh.visible = false;
    anchor.add(this.handTeaCupMesh);

    this.handBroomMesh = createHandBroomMesh();
    this.handBroomMesh.position.set(0.02, 0.05, 0.02);
    this.handBroomMesh.rotation.set(Math.PI * 0.1, 0, -Math.PI * 0.15);
    this.handBroomMesh.visible = false;
    anchor.add(this.handBroomMesh);

    this.handShopItemMesh = createHandShopItemMesh();
    this.handShopItemMesh.position.set(0.02, -0.04, 0.07);
    this.handShopItemMesh.rotation.x = Math.PI * 0.45;
    this.handShopItemMesh.visible = false;
    anchor.add(this.handShopItemMesh);

    this.handShopCrateMesh = createHandShopCrateMesh();
    this.handShopCrateMesh.position.set(0.0, -0.05, 0.1);
    this.handShopCrateMesh.visible = false;
    anchor.add(this.handShopCrateMesh);

    this.handTrashBagMesh = createHandTrashBagMesh();
    this.handTrashBagMesh.position.set(0.02, -0.03, 0.05);
    this.handTrashBagMesh.rotation.x = Math.PI * 0.45;
    this.handTrashBagMesh.visible = false;
    anchor.add(this.handTrashBagMesh);
  }

  public setHeldItemVisual(held: HeldKitchenItem): void {
    if (this.handMilkMesh) this.handMilkMesh.visible = held === 'milk';
    if (this.handBreadMesh) this.handBreadMesh.visible = held === 'bread';
    if (this.handTeaCupMesh) this.handTeaCupMesh.visible = held === 'tea_cup';
    if (this.handBroomMesh) this.handBroomMesh.visible = held === 'broom';
    if (this.handShopItemMesh) this.handShopItemMesh.visible = held === 'shop_item';
    // Two-handed crates use rig.carriedCrateMesh on the chest so there is never a duplicate dangling hand crate
    if (this.handShopCrateMesh) this.handShopCrateMesh.visible = false;
    if (this.handTrashBagMesh) this.handTrashBagMesh.visible = held === 'trash_bag';
  }

  public update(
    delta: number,
    elapsed: number,
    isNight: boolean,
    heatDurationSec: number,
    trackingPos?: THREE.Vector3
  ): void {
    const dt = Math.min(delta, 0.05);

    // Distance hysteresis culling for house interior (hidden behind mud walls when >46m away)
    if (trackingPos) {
      const dx = trackingPos.x - HOUSE_WORLD_BOUNDS.centerX;
      const dz = trackingPos.z - HOUSE_WORLD_BOUNDS.centerZ;
      const distSq = dx * dx + dz * dz;
      if (this.interiorVisible && distSq > 46 * 46) {
        this.interiorVisible = false;
        this.interiorGroup.visible = false;
      } else if (!this.interiorVisible && distSq < 41 * 41) {
        this.interiorVisible = true;
        this.interiorGroup.visible = true;
      }
    } else if (!this.interiorVisible) {
      this.interiorVisible = true;
      this.interiorGroup.visible = true;
    }

    // Front door smooth swing outward (+PI*0.56 opens cleanly clear of frame)
    const targetDoorAngle = this.doorOpen ? Math.PI * 0.56 : 0;
    if (Math.abs(targetDoorAngle - this.doorAngle) > 0.0005) {
      this.doorAngle = THREE.MathUtils.damp(this.doorAngle, targetDoorAngle, 8.5, dt);
      this.doorPivot.rotation.y = this.doorAngle;
    }

    // Pot milk heating progression always ticks even when stepped outdoors
    if (this.teaStage === 'heating_milk') {
      this.heatingTimer += dt;
      if (this.heatingTimer >= heatDurationSec) {
        this.teaStage = 'milk_ready';
        this.potLiquidMat.color.set('#fffbeb');
        this.syncStovePrompt('none');
      }
    }

    if (!this.interiorVisible) return;

    // Ceiling fan steady gentle spin
    this.fanBlades.rotation.y += dt * 4.8;

    // Fridge door smooth swing OUTWARD (-Z toward kitchen floor) + interior light
    const targetFridgeAngle = this.fridgeOpen ? -Math.PI * 0.62 : 0;
    if (Math.abs(targetFridgeAngle - this.fridgeAngle) > 0.0005) {
      this.fridgeAngle = THREE.MathUtils.damp(this.fridgeAngle, targetFridgeAngle, 8.5, dt);
      this.fridgeDoorPivot.rotation.y = this.fridgeAngle;
    }
    this.fridgeInteriorLightMat.emissiveIntensity = this.fridgeOpen ? 1.1 : 0.08;

    // Interior bulb intensity adapts smoothly at night vs day (controlled by lightsOn switch)
    if (this.interiorLampLight) {
      this.interiorLampLight.intensity = !this.lightsOn ? 0 : (isNight ? 2.5 : 1.15);
    }
    this.interiorBulbMat.emissiveIntensity = !this.lightsOn ? 0 : (isNight ? 1.25 : 0.55);

    // Wudu flowing water shimmer
    if (this.wuduWaterStream?.visible) {
      this.wuduWaterStream.scale.set(1, 0.9 + Math.sin(elapsed * 24) * 0.12, 1);
    }

    const showSteam = this.teaStage === 'heating_milk' || this.teaStage === 'milk_ready';
    for (let i = 0; i < this.steamPuffs.length; i++) {
      const puff = this.steamPuffs[i];
      puff.visible = showSteam;
      if (showSteam) {
        const phase = (elapsed * 0.8 + i * 0.33) % 1;
        puff.position.y = 1.2 + phase * 0.38;
        puff.scale.setScalar(0.75 + phase * 0.7);
      }
    }
  }
}
