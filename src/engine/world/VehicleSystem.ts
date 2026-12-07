import * as THREE from 'three';
import { OwnedVehicle } from '../../types/player';
import { PhysicsSystem } from '../physics/PhysicsSystem';
import { DrivableVehicleEntity, VehicleController } from '../vehicle/VehicleController';
import { TrafficSystem } from '../vehicle/TrafficSystem';

/**
 * VehicleSystem: Local Khartoum Vehicle Fleet & Autonomous Traffic Coordinator.
 */
export class VehicleSystem {
  public readonly group = new THREE.Group();
  public readonly controller: VehicleController;
  public readonly traffic: TrafficSystem;

  constructor(physics: PhysicsSystem) {
    this.group.name = 'VehiclesRoot';
    this.controller = new VehicleController(physics);
    this.traffic = new TrafficSystem(physics);

    this.group.add(this.controller.group);
    this.group.add(this.traffic.group);
  }

  public spawnStarterWorldVehicles(): void {
    this.traffic.spawnInitialTrafficFleet();
    // Drivable vehicles stationed across Khartoum avenues (all categories A-D)
    this.controller.spawnWorldVehicle({
      id: 'world_raksha_souq',
      modelId: 'raksha_passenger',
      x: 11.5,
      z: -3.2,
      yaw: -Math.PI * 0.5,
      fuel: 90,
      condition: 100,
    });

    this.controller.spawnWorldVehicle({
      id: 'world_raksha_cargo',
      modelId: 'raksha_cargo',
      x: 16.5,
      z: -3.2,
      yaw: Math.PI * 0.5,
      fuel: 85,
      condition: 100,
    });

    this.controller.spawnWorldVehicle({
      id: 'world_taxi_cafe',
      modelId: 'car_taxi',
      x: -11.5,
      z: -3.2,
      yaw: Math.PI * 0.5,
      fuel: 88,
      condition: 100,
    });

    this.controller.spawnWorldVehicle({
      id: 'world_suv_corniche',
      modelId: 'car_suv',
      x: -4.0,
      z: -12.8,
      yaw: Math.PI * 0.5,
      fuel: 92,
      condition: 100,
    });

    this.controller.spawnWorldVehicle({
      id: 'world_minibus_stop',
      modelId: 'bus_minibus',
      x: 24.5,
      z: -12.6,
      yaw: -Math.PI * 0.5,
      fuel: 82,
      condition: 96,
    });

    this.controller.spawnWorldVehicle({
      id: 'world_moto_market',
      modelId: 'moto_street',
      x: 4.5,
      z: 8.5,
      yaw: Math.PI,
      fuel: 95,
      condition: 100,
    });

    this.controller.spawnWorldVehicle({
      id: 'world_bike_corniche',
      modelId: 'bike_city',
      x: -17.5,
      z: -15.5,
      yaw: Math.PI * 0.3,
      fuel: 100,
      condition: 100,
    });

    this.controller.spawnWorldVehicle({
      id: 'world_truck_east',
      modelId: 'truck_cargo',
      x: -44.0,
      z: -12.4,
      yaw: Math.PI * 0.5,
      fuel: 80,
      condition: 94,
    });
  }

  public restoreOwnedVehicles(ownedList: OwnedVehicle[]): void {
    for (const ov of ownedList) {
      if (!ov.storedInGarage && ov.position) {
        this.controller.spawnFromOwnedRecord(
          ov,
          ov.position.x,
          ov.position.z,
          ov.position.yaw
        );
      }
    }
  }

  public spawnOwnedAtGaragePad(owned: OwnedVehicle): DrivableVehicleEntity {
    return this.controller.spawnFromOwnedRecord(owned, -25.0, -3.5, Math.PI * 0.5);
  }

  public update(
    delta: number,
    playerOrVehiclePos: THREE.Vector3,
    isNight: boolean
  ): void {
    this.controller.updateNearbyBusDoors(delta, playerOrVehiclePos);
    this.traffic.update(delta, playerOrVehiclePos, isNight);
  }
}
