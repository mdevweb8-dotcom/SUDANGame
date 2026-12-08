import * as THREE from 'three';
import { InteractablePrompt, InteractableType } from '../../types/world';

interface RegisteredInteractable {
  id: string;
  type: InteractableType;
  labelAr: string;
  actionLabelAr: string;
  position: THREE.Vector3;
  radius: number;
  targetId?: string;
  seatPosition?: THREE.Vector3;
  seatYaw?: number;
  floorY?: number;
  meshRef?: THREE.Object3D;
}

export class InteractionSystem {
  private items: RegisteredInteractable[] = [];

  public register(item: RegisteredInteractable): void {
    const idx = this.items.findIndex((i) => i.id === item.id);
    if (idx >= 0) {
      this.items[idx] = item;
    } else {
      this.items.push(item);
    }
  }

  public getAll(): ReadonlyArray<RegisteredInteractable> {
    return this.items;
  }

  public getById(id: string): RegisteredInteractable | undefined {
    return this.items.find((i) => i.id === id);
  }

  public updateLabel(id: string, actionLabelAr: string): void {
    const found = this.items.find((i) => i.id === id);
    if (found) found.actionLabelAr = actionLabelAr;
  }

  public updateTypeAndLabel(id: string, type: InteractableType, actionLabelAr: string): void {
    const found = this.items.find((i) => i.id === id);
    if (found) {
      found.type = type;
      found.actionLabelAr = actionLabelAr;
    }
  }

  public findNearest(
    playerPos: THREE.Vector3,
    isSitting: boolean,
    isCarrying: boolean,
    carriedPrompt?: { labelAr: string; actionLabelAr: string } | null
  ): InteractablePrompt | null {
    if (isSitting) {
      return {
        id: 'action_stand',
        type: 'bench',
        labelAr: 'أنت جالس',
        actionLabelAr: 'الوقوف',
        worldPosition: playerPos.clone(),
      };
    }

    if (isCarrying) {
      return {
        id: 'action_drop_crate',
        type: 'carryable_object',
        labelAr: carriedPrompt?.labelAr ?? 'تحمل غرضاً',
        actionLabelAr: carriedPrompt?.actionLabelAr ?? 'وضع الغرض',
        worldPosition: playerPos.clone(),
      };
    }

    let best: RegisteredInteractable | null = null;
    let bestDistSq = Infinity;

    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      const dy = Math.abs(item.position.y - playerPos.y);
      if (dy > 2.2) continue;
      const dx = item.position.x - playerPos.x;
      const dz = item.position.z - playerPos.z;
      const distSq = dx * dx + dz * dz;
      const rSq = item.radius * item.radius;
      if (distSq <= rSq && distSq < bestDistSq) {
        bestDistSq = distSq;
        best = item;
      }
    }

    if (!best) return null;

    return {
      id: best.id,
      type: best.type,
      labelAr: best.labelAr,
      actionLabelAr: best.actionLabelAr,
      worldPosition: best.position.clone(),
      targetId: best.targetId,
      seatPosition: best.seatPosition?.clone(),
      seatYaw: best.seatYaw,
      floorY: best.floorY,
    };
  }

  public clear(): void {
    this.items = [];
  }
}
