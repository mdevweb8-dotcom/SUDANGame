import * as THREE from 'three';

export type InteractableType =
  | 'bench'
  | 'npc_vendor'
  | 'npc_dialogue'
  | 'carry_crate'
  | 'carryable_object'
  | 'landmark'
  | 'vehicle'
  | 'garage_terminal'
  | 'fuel_pump'
  | 'repair_bay'
  | 'house_door'
  | 'house_bed'
  | 'house_wudu'
  | 'house_prayer_mat'
  | 'house_fridge'
  | 'house_fridge_milk'
  | 'house_fridge_bread'
  | 'house_stove_pot'
  | 'house_drink_tea'
  | 'shop_door'
  | 'shop_light_switch'
  | 'house_light_switch'
  | 'shop_broom'
  | 'shop_dust_pile'
  | 'shop_counter_clean'
  | 'shop_trash'
  | 'shop_loose_item'
  | 'shop_shelf'
  | 'shop_fridge'
  | 'shop_scale'
  | 'shop_supplier'
  | 'shop_delivery_crate'
  | 'shop_counter'
  | 'shop_register'
  | 'shop_boss'
  | 'shop_customer'
  | 'shop_storage_drop'
  | 'debt_collector'
  | 'bank_teller'
  | 'bank_atm';

export interface InteractablePrompt {
  id: string;
  type: InteractableType;
  labelAr: string;
  actionLabelAr: string;
  worldPosition: THREE.Vector3;
  vehicleId?: string;
  targetId?: string;
  seatPosition?: THREE.Vector3;
  seatYaw?: number;
  floorY?: number;
  vehicleCapabilities?: {
    hasPassengerSeat: boolean;
  };
}

export interface WorldZoneChunk {
  id: string;
  nameAr: string;
  center: THREE.Vector3;
  radius: number;
  loaded: boolean;
}
