export type VehicleCategory = 'rickshaw' | 'car' | 'bus' | 'other';

export type VehicleModelId =
  // A. Rickshaws
  | 'raksha_passenger'
  | 'raksha_cargo'
  | 'raksha_vip'
  // B. Cars
  | 'car_economy'
  | 'car_taxi'
  | 'car_family'
  | 'car_suv'
  | 'car_commercial'
  // C. Buses
  | 'bus_minibus'
  | 'bus_transit'
  | 'bus_intercity'
  // D. Other Vehicles
  | 'moto_street'
  | 'bike_city'
  | 'truck_cargo'
  | 'service_ambulance';

export interface VehiclePhysicsConfig {
  massKg: number;
  maxForwardSpeed: number; // m/s
  maxReverseSpeed: number; // m/s
  acceleration: number; // m/s^2
  brakeDeceleration: number; // m/s^2
  coastDrag: number;
  maxSteerAngle: number; // radians
  turnResponsiveness: number;
  suspensionStiffness: number;
  bodyRollFactor: number;
  bodyPitchFactor: number;
  wheelRadius: number;
  fuelCapacityLiters: number;
  fuelConsumptionPerMeter: number; // 0 for bicycle
}

export type SeatPostureType = 'car_driver' | 'car_passenger' | 'moto';

export interface VehicleSeatConfig {
  id: string;
  role: 'driver' | 'passenger';
  labelAr?: string;
  localOffset: { x: number; y: number; z: number };
  seatYaw?: number;
  sitPose?: SeatPostureType;
  eyeOffset?: { x: number; y: number; z: number };
  exitOffset?: { x: number; y: number; z: number };
}

export interface VehicleModelSpec {
  modelId: VehicleModelId;
  category: VehicleCategory;
  nameAr: string;
  subtitleAr: string;
  priceSdg: number;
  dimensions: { width: number; height: number; length: number };
  seatCount: number;
  cargoCapacityKg: number;
  defaultColors: { primary: string; secondary: string };
  colorOptions: { labelAr: string; primary: string; secondary: string }[];
  seats: VehicleSeatConfig[];
  driverEyeOffset: { x: number; y: number; z: number };
  physics: VehiclePhysicsConfig;
}

export interface VehicleCargoItem {
  id: string;
  nameAr: string;
  weightKg: number;
  quantity: number;
}

export interface VehicleTelemetry {
  vehicleId: string;
  modelId: VehicleModelId;
  nameAr: string;
  category: VehicleCategory;
  speedKmh: number;
  gear: 'P' | 'D' | 'R';
  fuelPercent: number;
  conditionPercent: number;
  headlightsOn: boolean;
  seatRole: 'driver' | 'passenger';
  isBicycle: boolean;
}
