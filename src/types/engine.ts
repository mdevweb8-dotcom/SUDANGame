export type CameraMode = 'third_person' | 'first_person';

export interface PerformanceMetrics {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  isSoftwareGl: boolean;
  loadedChunks: number;
  totalChunks: number;
}

export interface InputSnapshot {
  moveX: number; // -1..1 (right/left relative to camera)
  moveY: number; // -1..1 (forward/back)
  lookDeltaX: number;
  lookDeltaY: number;
  sprint: boolean;
  jumpPressed: boolean;
  crouchToggled: boolean;
  interactPressed: boolean;
  cameraTogglePressed: boolean;
}

export interface WorldLoadProgress {
  stageAr: string;
  percent: number;
  completed: boolean;
  errorAr?: string;
}
