import * as THREE from 'three';
import { DEFAULT_CARRYABLE_WORLD_OBJECTS } from '../../data/shopCatalog';
import { CarryableObjectKind, CarryableWorldObjectState } from '../../types/shop';
import { CharacterRig } from '../character/CharacterBuilder';
import { PhysicsSystem } from '../physics/PhysicsSystem';
import { InteractionSystem } from './InteractionSystem';

const CARRY_MAT_CACHE = new Map<string, THREE.MeshStandardMaterial>();
function getCarryMat(
  color: string,
  roughness = 0.7,
  metalness = 0.05,
  transparent = false,
  opacity = 1
): THREE.MeshStandardMaterial {
  const key = `${color}_${roughness.toFixed(2)}_${metalness.toFixed(2)}_${transparent ? 1 : 0}_${opacity.toFixed(2)}`;
  let mat = CARRY_MAT_CACHE.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      transparent,
      opacity,
    });
    mat.userData.__sharedCached = true;
    CARRY_MAT_CACHE.set(key, mat);
  }
  return mat;
}

const CARRY_GEO = {
  // Cargo crate
  crateBox: new THREE.BoxGeometry(0.54, 0.40, 0.44),
  crateBand: new THREE.BoxGeometry(0.56, 0.07, 0.46),
  crateCleat: new THREE.BoxGeometry(0.56, 0.04, 0.06),

  // Water crate (crate shell + 6 bottles)
  waterShell: new THREE.BoxGeometry(0.46, 0.24, 0.34),
  waterRim: new THREE.BoxGeometry(0.48, 0.04, 0.36),
  miniBottle: new THREE.CylinderGeometry(0.036, 0.038, 0.24, 8),
  miniCap: new THREE.CylinderGeometry(0.016, 0.016, 0.02, 8),

  // Wooden chair
  chairSeat: new THREE.BoxGeometry(0.44, 0.05, 0.44),
  chairLeg: new THREE.BoxGeometry(0.05, 0.44, 0.05),
  chairPost: new THREE.BoxGeometry(0.05, 0.48, 0.05),
  chairSlat: new THREE.BoxGeometry(0.42, 0.14, 0.04),

  // Shopping bag
  bagBody: new THREE.BoxGeometry(0.32, 0.34, 0.20),
  bagHandle: new THREE.TorusGeometry(0.07, 0.012, 6, 12, Math.PI),
  bagItemA: new THREE.CylinderGeometry(0.04, 0.04, 0.12, 8),
  bagItemB: new THREE.BoxGeometry(0.11, 0.12, 0.09),

  // Supply box
  supplyCarton: new THREE.BoxGeometry(0.48, 0.36, 0.38),
  supplyTape: new THREE.BoxGeometry(0.49, 0.03, 0.08),
  supplyLabel: new THREE.BoxGeometry(0.16, 0.12, 0.01),
};

for (const g of Object.values(CARRY_GEO)) {
  g.userData.__sharedCached = true;
}

function getColliderExtents(kind: CarryableObjectKind): { hx: number; hy: number; hz: number } {
  switch (kind) {
    case 'water_crate':
      return { hx: 0.24, hy: 0.32, hz: 0.18 };
    case 'wooden_chair':
      return { hx: 0.23, hy: 0.94, hz: 0.23 };
    case 'shopping_bag':
      return { hx: 0.18, hy: 0.44, hz: 0.12 };
    case 'supply_box':
      return { hx: 0.25, hy: 0.38, hz: 0.20 };
    case 'cargo_crate':
    default:
      return { hx: 0.28, hy: 0.42, hz: 0.23 };
  }
}

export function createCarryableObjectMesh(kind: CarryableObjectKind): THREE.Group {
  const g = new THREE.Group();
  g.name = `CarryableObject_${kind}`;

  switch (kind) {
    case 'water_crate': {
      const blueMat = getCarryMat('#0284c7', 0.45, 0.08);
      const darkBlueMat = getCarryMat('#0369a1', 0.5, 0.1);
      const bottleMat = getCarryMat('#bae6fd', 0.2, 0.05, true, 0.85);
      const capMat = getCarryMat('#0f172a', 0.45, 0.05);

      const shell = new THREE.Mesh(CARRY_GEO.waterShell, blueMat);
      shell.position.y = 0.12;
      shell.castShadow = true;
      g.add(shell);

      const rim = new THREE.Mesh(CARRY_GEO.waterRim, darkBlueMat);
      rim.position.y = 0.23;
      g.add(rim);

      for (const bx of [-0.14, 0, 0.14]) {
        for (const bz of [-0.075, 0.075]) {
          const b = new THREE.Mesh(CARRY_GEO.miniBottle, bottleMat);
          b.position.set(bx, 0.18, bz);
          g.add(b);
          const cap = new THREE.Mesh(CARRY_GEO.miniCap, capMat);
          cap.position.set(bx, 0.31, bz);
          g.add(cap);
        }
      }
      break;
    }

    case 'wooden_chair': {
      const woodMat = getCarryMat('#7c4a24', 0.82, 0.02);
      const cushionMat = getCarryMat('#b45309', 0.88, 0.0);

      const seat = new THREE.Mesh(CARRY_GEO.chairSeat, cushionMat);
      seat.position.y = 0.45;
      seat.castShadow = true;
      g.add(seat);

      for (const lx of [-0.18, 0.18]) {
        for (const lz of [-0.18, 0.18]) {
          const leg = new THREE.Mesh(CARRY_GEO.chairLeg, woodMat);
          leg.position.set(lx, 0.22, lz);
          leg.castShadow = true;
          g.add(leg);
        }
      }
      for (const px of [-0.18, 0.18]) {
        const post = new THREE.Mesh(CARRY_GEO.chairPost, woodMat);
        post.position.set(px, 0.70, -0.18);
        post.castShadow = true;
        g.add(post);
      }
      const topSlat = new THREE.Mesh(CARRY_GEO.chairSlat, woodMat);
      topSlat.position.set(0, 0.86, -0.18);
      g.add(topSlat);
      const midSlat = new THREE.Mesh(CARRY_GEO.chairSlat, woodMat);
      midSlat.position.set(0, 0.66, -0.18);
      g.add(midSlat);
      break;
    }

    case 'shopping_bag': {
      const bagMat = getCarryMat('#059669', 0.68, 0.02);
      const handleMat = getCarryMat('#fef3c7', 0.75, 0.0);
      const itemAMat = getCarryMat('#f59e0b', 0.55, 0.05);
      const itemBMat = getCarryMat('#dc2626', 0.6, 0.02);

      const body = new THREE.Mesh(CARRY_GEO.bagBody, bagMat);
      body.position.y = 0.17;
      body.castShadow = true;
      g.add(body);

      for (const hz of [-0.06, 0.06]) {
        const h = new THREE.Mesh(CARRY_GEO.bagHandle, handleMat);
        h.position.set(0, 0.34, hz);
        g.add(h);
      }

      const itemA = new THREE.Mesh(CARRY_GEO.bagItemA, itemAMat);
      itemA.position.set(-0.06, 0.34, 0);
      g.add(itemA);

      const itemB = new THREE.Mesh(CARRY_GEO.bagItemB, itemBMat);
      itemB.position.set(0.06, 0.35, 0.01);
      g.add(itemB);
      break;
    }

    case 'supply_box': {
      const boxMat = getCarryMat('#b48453', 0.84, 0.0);
      const tapeMat = getCarryMat('#fde68a', 0.5, 0.04);
      const labelMat = getCarryMat('#f8fafc', 0.6, 0.0);

      const carton = new THREE.Mesh(CARRY_GEO.supplyCarton, boxMat);
      carton.position.y = 0.18;
      carton.castShadow = true;
      g.add(carton);

      const tape = new THREE.Mesh(CARRY_GEO.supplyTape, tapeMat);
      tape.position.y = 0.362;
      g.add(tape);

      const lbl = new THREE.Mesh(CARRY_GEO.supplyLabel, labelMat);
      lbl.position.set(0, 0.21, 0.192);
      g.add(lbl);
      break;
    }

    case 'cargo_crate':
    default: {
      const crateWood = getCarryMat('#a87644', 0.85, 0.02);
      const crateStrap = getCarryMat('#332e2a', 0.5, 0.5);

      const box = new THREE.Mesh(CARRY_GEO.crateBox, crateWood);
      box.position.y = 0.20;
      box.castShadow = true;
      g.add(box);

      const band = new THREE.Mesh(CARRY_GEO.crateBand, crateStrap);
      band.position.y = 0.20;
      g.add(band);

      const cleatA = new THREE.Mesh(CARRY_GEO.crateCleat, crateWood);
      cleatA.position.set(0, 0.41, 0.16);
      g.add(cleatA);

      const cleatB = new THREE.Mesh(CARRY_GEO.crateCleat, crateWood);
      cleatB.position.set(0, 0.41, -0.16);
      g.add(cleatB);
      break;
    }
  }

  return g;
}

interface ManagedCarryable {
  state: CarryableWorldObjectState;
  mesh: THREE.Group;
  extents: { hx: number; hy: number; hz: number };
}

export class CarryableWorldSystem {
  public readonly group = new THREE.Group();
  private entries = new Map<string, ManagedCarryable>();
  private activeCarriedId: string | null = null;
  private hiddenDefaultCrateChild: THREE.Object3D | null = null;

  constructor(
    private physics: PhysicsSystem,
    private interactions: InteractionSystem
  ) {
    this.group.name = 'UniversalCarryablesRoot';
  }

  public initialize(initialStates?: CarryableWorldObjectState[] | null): void {
    this.clear();
    const merged = this.mergeWithDefaults(initialStates);
    for (const objState of merged) {
      this.registerObject(objState);
    }
  }

  public syncFromStates(states?: CarryableWorldObjectState[] | null): void {
    if (this.entries.size === 0) {
      this.initialize(states);
      return;
    }
    const merged = this.mergeWithDefaults(states);
    for (const s of merged) {
      const existing = this.entries.get(s.id);
      if (!existing) {
        this.registerObject(s);
        continue;
      }
      if (this.activeCarriedId === s.id) {
        continue;
      }
      existing.state = { ...s };
      existing.mesh.position.set(s.x, s.y, s.z);
      existing.mesh.rotation.set(0, s.yaw, 0);
      existing.mesh.scale.setScalar(1);
      existing.mesh.visible = true;
      if (existing.mesh.parent !== this.group) {
        this.group.add(existing.mesh);
      }
      this.syncCollider(existing);
      const item = this.interactions.getById(s.id);
      if (item) {
        item.position.set(s.x, s.y, s.z);
      }
    }
  }

  private mergeWithDefaults(states?: CarryableWorldObjectState[] | null): CarryableWorldObjectState[] {
    const map = new Map<string, CarryableWorldObjectState>();
    for (const def of DEFAULT_CARRYABLE_WORLD_OBJECTS) {
      map.set(def.id, { ...def });
    }
    if (Array.isArray(states)) {
      for (const s of states) {
        if (!s || typeof s.id !== 'string') continue;
        const base = map.get(s.id);
        if (base) {
          map.set(s.id, {
            ...base,
            x: Number.isFinite(s.x) ? s.x : base.x,
            y: Number.isFinite(s.y) ? s.y : base.y,
            z: Number.isFinite(s.z) ? s.z : base.z,
            yaw: Number.isFinite(s.yaw) ? s.yaw : base.yaw,
            zoneAr: typeof s.zoneAr === 'string' && s.zoneAr ? s.zoneAr : base.zoneAr,
          });
        }
      }
    }
    return Array.from(map.values());
  }

  private registerObject(state: CarryableWorldObjectState): void {
    const mesh = createCarryableObjectMesh(state.kind);
    mesh.position.set(state.x, state.y, state.z);
    mesh.rotation.set(0, state.yaw, 0);
    this.group.add(mesh);

    const entry: ManagedCarryable = {
      state: { ...state },
      mesh,
      extents: getColliderExtents(state.kind),
    };
    this.entries.set(state.id, entry);
    this.syncCollider(entry);

    this.interactions.register({
      id: state.id,
      type: 'carryable_object',
      labelAr: state.nameAr,
      actionLabelAr: `حمل ${state.nameAr}`,
      position: new THREE.Vector3(state.x, state.y, state.z),
      radius: 2.1,
      meshRef: mesh,
    });
  }

  private syncCollider(entry: ManagedCarryable): void {
    const { state, extents } = entry;
    this.physics.addStaticBox(
      {
        id: `carry_col_${state.id}`,
        minX: state.x - extents.hx,
        maxX: state.x + extents.hx,
        minY: state.y,
        maxY: state.y + extents.hy,
        minZ: state.z - extents.hz,
        maxZ: state.z + extents.hz,
      },
      false,
      true
    );
  }

  public getActiveCarriedObject(): CarryableWorldObjectState | null {
    if (!this.activeCarriedId) return null;
    return this.entries.get(this.activeCarriedId)?.state ?? null;
  }

  public getActiveCarriedMesh(): THREE.Group | null {
    if (!this.activeCarriedId) return null;
    return this.entries.get(this.activeCarriedId)?.mesh ?? null;
  }

  public getActiveCarryDropPrompt(): { labelAr: string; actionLabelAr: string } | null {
    const cur = this.getActiveCarriedObject();
    if (!cur) return null;
    return {
      labelAr: `تحمل ${cur.nameAr}`,
      actionLabelAr: `وضع ${cur.nameAr}`,
    };
  }

  public pickUpObject(
    id: string,
    playerRig?: CharacterRig | null
  ): { ok: true; object: CarryableWorldObjectState } | { ok: false; errorAr: string } {
    if (this.activeCarriedId !== null) {
      return { ok: false, errorAr: 'تحمل شيئاً بالفعل — ضعه أولاً قبل حمل شيء آخر.' };
    }
    const entry = this.entries.get(id);
    if (!entry) {
      return { ok: false, errorAr: 'هذا الغرض غير موجود في العالم.' };
    }

    this.activeCarriedId = id;
    this.physics.removeStaticBox(`carry_col_${id}`);
    const item = this.interactions.getById(id);
    if (item) {
      item.position.y = -50;
    }

    if (playerRig?.carriedCrateMesh) {
      const defaultChild = playerRig.carriedCrateMesh.children.find(
        (c) => !c.name.startsWith('CarryableObject_')
      );
      if (defaultChild) {
        defaultChild.visible = false;
        this.hiddenDefaultCrateChild = defaultChild;
      }
      playerRig.carriedCrateMesh.add(entry.mesh);
      entry.mesh.position.set(0, -0.14, 0.04);
      entry.mesh.rotation.set(0, 0, 0);
      entry.mesh.scale.setScalar(0.84);
      entry.mesh.visible = true;
    } else {
      entry.mesh.visible = false;
    }

    return { ok: true, object: { ...entry.state } };
  }

  public reattachActiveCarryToRig(playerRig: CharacterRig): void {
    if (!this.activeCarriedId) return;
    const entry = this.entries.get(this.activeCarriedId);
    if (!entry || !playerRig.carriedCrateMesh) return;
    const defaultChild = playerRig.carriedCrateMesh.children.find(
      (c) => !c.name.startsWith('CarryableObject_')
    );
    if (defaultChild) {
      defaultChild.visible = false;
      this.hiddenDefaultCrateChild = defaultChild;
    }
    playerRig.carriedCrateMesh.add(entry.mesh);
    entry.mesh.position.set(0, -0.14, 0.04);
    entry.mesh.rotation.set(0, 0, 0);
    entry.mesh.scale.setScalar(0.84);
    entry.mesh.visible = true;
  }

  public placeObject(
    x: number,
    y: number,
    z: number,
    yaw: number,
    zoneAr: string,
    playerRig?: CharacterRig | null
  ): { ok: true; object: CarryableWorldObjectState } | { ok: false; errorAr: string } {
    if (!this.activeCarriedId) {
      return { ok: false, errorAr: 'لا يوجد شيء محمول حالياً.' };
    }
    const entry = this.entries.get(this.activeCarriedId);
    if (!entry) {
      this.activeCarriedId = null;
      return { ok: false, errorAr: 'تعذر العثور على الغرض المحمول.' };
    }

    if (this.hiddenDefaultCrateChild) {
      this.hiddenDefaultCrateChild.visible = true;
      this.hiddenDefaultCrateChild = null;
    } else if (playerRig?.carriedCrateMesh) {
      const defaultChild = playerRig.carriedCrateMesh.children.find(
        (c) => !c.name.startsWith('CarryableObject_')
      );
      if (defaultChild) defaultChild.visible = true;
    }

    this.group.add(entry.mesh);
    entry.mesh.scale.setScalar(1);
    entry.mesh.position.set(x, y, z);
    entry.mesh.rotation.set(0, yaw, 0);
    entry.mesh.visible = true;

    entry.state = {
      ...entry.state,
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
      z: Number(z.toFixed(2)),
      yaw: Number(yaw.toFixed(2)),
      zoneAr: zoneAr || entry.state.zoneAr,
    };

    this.syncCollider(entry);
    const item = this.interactions.getById(entry.state.id);
    if (item) {
      item.position.set(x, y, z);
    }

    this.activeCarriedId = null;
    return { ok: true, object: { ...entry.state } };
  }

  public getObjectState(id: string): CarryableWorldObjectState | null {
    const entry = this.entries.get(id);
    return entry ? { ...entry.state } : null;
  }

  public getStates(): CarryableWorldObjectState[] {
    return Array.from(this.entries.values()).map((e) => ({ ...e.state }));
  }

  public getCount(): number {
    return this.entries.size;
  }

  public clear(): void {
    for (const entry of this.entries.values()) {
      this.physics.removeStaticBox(`carry_col_${entry.state.id}`);
      entry.mesh.parent?.remove(entry.mesh);
    }
    this.entries.clear();
    this.group.clear();
    this.activeCarriedId = null;
    this.hiddenDefaultCrateChild = null;
  }
}
