import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { detectIsLowEndDevice, GraphicsQuality } from '../../types/player';
import { PerformanceMetrics } from '../../types/engine';
import { SkySystem } from './SkySystem';

const NIGHT_BG_COLOR = new THREE.Color(0x050a16);
const TWILIGHT_BG_COLOR = new THREE.Color(0xdca876);
const DAY_BG_COLOR = new THREE.Color(0xe5d4b7);

const NIGHT_SUN_COLOR = new THREE.Color(0x88b3f5);
const TWILIGHT_SUN_COLOR = new THREE.Color(0xffb56b);
const DAY_SUN_COLOR = new THREE.Color(0xffebc8);

const NIGHT_HEMI_SKY_COLOR = new THREE.Color(0x162642);
const DAY_HEMI_SKY_COLOR = new THREE.Color(0x9fd0f2);
const NIGHT_HEMI_GROUND_COLOR = new THREE.Color(0x0b101d);
const DAY_HEMI_GROUND_COLOR = new THREE.Color(0xb88f62);

export class RenderingSystem {
  public readonly scene: THREE.Scene;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly isSoftwareGl: boolean;
  public readonly isLowEndDevice: boolean;
  public readonly sky: SkySystem;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private container: HTMLElement;
  private quality: GraphicsQuality = 'medium';
  private contextLost = false;

  // Cached state to skip redundant light/shadow matrix updates
  private lastSunX = Infinity;
  private lastSunZ = Infinity;
  private lastTimeBand = '';
  private lastInsideBuilding = false;
  private lastIsLow = false;

  // FPS sampling
  private frameCounter = 0;
  private accumTime = 0;
  private lastFps = 60;
  private lastFrameMs = 16.6;

  constructor(container: HTMLElement, quality: GraphicsQuality = 'medium') {
    this.container = container;
    this.quality = quality;
    this.isLowEndDevice = detectIsLowEndDevice();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isLowEndDevice && quality !== 'low',
      powerPreference: this.isLowEndDevice || quality === 'low' ? 'default' : 'high-performance',
      stencil: false,
    });
    this.isSoftwareGl = RenderingSystem.detectSoftwareGlFromContext(this.renderer.getContext());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    this.applyPixelRatioAndSize();
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const horizonColor = new THREE.Color(0xe7d2b2);
    this.scene.background = horizonColor;
    this.scene.fog = new THREE.FogExp2(0xe7d2b2, 0.0042);

    // 3D Sky System
    this.sky = new SkySystem();
    this.scene.add(this.sky.group);

    // Warm Sudanese afternoon key sun + cool Nile sky / warm sand hemisphere fill + rim light
    this.hemiLight = new THREE.HemisphereLight(0x9fd0f2, 0xb88f62, 0.72);
    this.hemiLight.position.set(0, 60, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe7c2, 2.15);
    this.sunLight.position.set(42, 58, 28);
    this.sunLight.castShadow = !this.isSoftwareGl && quality !== 'low';
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0xbcd8f5, 0.45);
    this.rimLight.position.set(-36, 28, -32);
    this.scene.add(this.rimLight);

    this.applyQuality(quality);
  }

  private ensureEnvironmentMap(enable: boolean): void {
    const allowEnv = enable && !this.isSoftwareGl && !(this.isLowEndDevice && this.quality !== 'high');
    if (!allowEnv) {
      if (this.scene.environment) {
        this.scene.environment = null;
      }
      if (this.envRT) {
        this.envRT.dispose();
        this.envRT = null;
      }
      return;
    }

    if (!this.envRT) {
      const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this.envRT = pmremGenerator.fromScene(roomEnv, 0.04);
      roomEnv.dispose();
      pmremGenerator.dispose();
    }
    this.scene.environment = this.envRT.texture;
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
  };

  public isContextLost(): boolean {
    return this.contextLost || this.renderer.getContext().isContextLost();
  }

  private static detectSoftwareGlFromContext(
    gl: WebGLRenderingContext | WebGL2RenderingContext | null
  ): boolean {
    try {
      if (!gl || gl.isContextLost()) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  public applyQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    this.applyPixelRatioAndSize();
    this.sky.setLowPowerMode(quality === 'low' || this.isSoftwareGl);

    const fog = this.scene.fog instanceof THREE.FogExp2 ? this.scene.fog : null;

    if (this.isSoftwareGl || quality === 'low') {
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
      this.rimLight.intensity = 0;
      this.ensureEnvironmentMap(false);
      if (fog) fog.density = 0.0056;
      return;
    }

    this.ensureEnvironmentMap(true);
    this.rimLight.intensity = 0.45;

    const shadowRes = quality === 'high' && !this.isLowEndDevice ? 2048 : 1024;
    if (quality === 'medium' || this.isLowEndDevice) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
      const d = 34;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.near = 2;
      this.sunLight.shadow.camera.far = 135;
      this.sunLight.shadow.camera.updateProjectionMatrix();
      if (fog) fog.density = quality === 'high' ? 0.0038 : 0.0044;
    } else {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
      const d = 44;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.near = 2;
      this.sunLight.shadow.camera.far = 155;
      this.sunLight.shadow.camera.updateProjectionMatrix();
      if (fog) fog.density = 0.0036;
    }
    this.lastTimeBand = '';
  }

  public applyPixelRatioAndSize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const nativeDpr = window.devicePixelRatio || 1;
    let targetDpr = 1;

    if (this.isSoftwareGl) {
      targetDpr = 1;
    } else if (this.quality === 'low') {
      targetDpr = this.isLowEndDevice && nativeDpr >= 1.75 ? 0.85 : Math.min(nativeDpr, 1.0);
    } else if (this.quality === 'medium') {
      targetDpr = Math.min(nativeDpr, this.isLowEndDevice ? 1.05 : 1.25);
    } else {
      targetDpr = Math.min(nativeDpr, this.isLowEndDevice ? 1.25 : 1.65);
    }

    this.renderer.setPixelRatio(targetDpr);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
  }

  private lastLitMinutes = -999;
  private sunOffsetScratch = new THREE.Vector3(42, 58, 28);
  private readonly _lightDir = new THREE.Vector3();
  private readonly _lightRight = new THREE.Vector3();
  private readonly _lightUp = new THREE.Vector3();
  private readonly _worldUp = new THREE.Vector3(0, 1, 0);

  public updateSunTarget(x: number, z: number): void {
    if (!this.sunLight.castShadow) return;

    // Snap shadow frustum center to discrete light-space shadow texels to eliminate shadow crawling
    const shadowCam = this.sunLight.shadow.camera;
    const frustumSize = Math.max(1, (shadowCam.right - shadowCam.left) || 68);
    const mapWidth = Math.max(256, this.sunLight.shadow.mapSize.x || 1024);
    const texelSize = frustumSize / mapWidth;

    this._lightDir.copy(this.sunOffsetScratch).normalize();
    this._lightRight.crossVectors(this._worldUp, this._lightDir);
    if (this._lightRight.lengthSq() < 1e-4) {
      this._lightRight.set(1, 0, 0);
    } else {
      this._lightRight.normalize();
    }
    this._lightUp.crossVectors(this._lightDir, this._lightRight).normalize();

    const projR = Math.round((x * this._lightRight.x + z * this._lightRight.z) / texelSize) * texelSize;
    const projU = Math.round((x * this._lightUp.x + z * this._lightUp.z) / texelSize) * texelSize;

    const snappedX = this._lightRight.x * projR + this._lightUp.x * projU;
    const snappedY = this._lightRight.y * projR + this._lightUp.y * projU;
    const snappedZ = this._lightRight.z * projR + this._lightUp.z * projU;

    if (
      Math.abs(snappedX - this.lastSunX) < 1e-4 &&
      Math.abs(snappedZ - this.lastSunZ) < 1e-4
    ) {
      return;
    }

    this.lastSunX = snappedX;
    this.lastSunZ = snappedZ;
    this.sunLight.target.position.set(snappedX, snappedY, snappedZ);
    this.sunLight.position.set(
      snappedX + this.sunOffsetScratch.x,
      snappedY + this.sunOffsetScratch.y,
      snappedZ + this.sunOffsetScratch.z
    );
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.updateMatrixWorld();
  }

  public updateTimeOfDay(
    minutesOfDay: number,
    isInsideBuilding: boolean,
    cameraPos: THREE.Vector3,
    elapsedSeconds = 0
  ): void {
    this.sky.update(minutesOfDay, cameraPos, elapsedSeconds);
    const isLow = this.quality === 'low' || this.isSoftwareGl;

    if (
      Math.abs(minutesOfDay - this.lastLitMinutes) < 1.5 &&
      isInsideBuilding === this.lastInsideBuilding &&
      isLow === this.lastIsLow
    ) {
      return;
    }
    this.lastLitMinutes = minutesOfDay;
    this.lastInsideBuilding = isInsideBuilding;
    this.lastIsLow = isLow;

    const sunDir = this.sky.getSunDirection();
    const sunElev = sunDir.y;

    if (sunElev >= -0.05) {
      this.sunOffsetScratch.set(
        sunDir.x * 68,
        Math.max(18, sunDir.y * 74),
        sunDir.z * 68
      );
    } else {
      this.sunOffsetScratch.set(-sunDir.x * 56, 46, -sunDir.z * 56);
    }
    this.lastSunX = Infinity;
    this.lastSunZ = Infinity;

    const bg = this.scene.background as THREE.Color;

    if (sunElev <= -0.1) {
      // Deep night outdoors with cool dim moonlight
      bg.copy(NIGHT_BG_COLOR);
      this.sunLight.color.copy(NIGHT_SUN_COLOR);
      this.sunLight.intensity = 0.16;
      this.hemiLight.color.copy(NIGHT_HEMI_SKY_COLOR);
      this.hemiLight.groundColor.copy(NIGHT_HEMI_GROUND_COLOR);
      this.hemiLight.intensity = 0.13;
      this.rimLight.intensity = isLow ? 0 : 0.05;
    } else if (sunElev < 0.24) {
      // Smooth dawn / dusk transition
      const t = THREE.MathUtils.smoothstep(sunElev, -0.1, 0.24);
      bg.copy(NIGHT_BG_COLOR).lerp(TWILIGHT_BG_COLOR, t);
      this.sunLight.color.copy(NIGHT_SUN_COLOR).lerp(TWILIGHT_SUN_COLOR, t);
      this.sunLight.intensity = THREE.MathUtils.lerp(0.16, 1.55, t);
      this.hemiLight.color.copy(NIGHT_HEMI_SKY_COLOR).lerp(DAY_HEMI_SKY_COLOR, t * 0.8);
      this.hemiLight.groundColor.copy(NIGHT_HEMI_GROUND_COLOR).lerp(DAY_HEMI_GROUND_COLOR, t * 0.8);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.13, 0.54, t);
      this.rimLight.intensity = isLow ? 0 : THREE.MathUtils.lerp(0.05, 0.28, t);
    } else {
      // Morning through afternoon Khartoum sunshine
      const t = THREE.MathUtils.smoothstep(sunElev, 0.24, 0.65);
      bg.copy(TWILIGHT_BG_COLOR).lerp(DAY_BG_COLOR, t);
      this.sunLight.color.copy(TWILIGHT_SUN_COLOR).lerp(DAY_SUN_COLOR, t);
      this.sunLight.intensity = THREE.MathUtils.lerp(1.55, 2.15, t);
      this.hemiLight.color.copy(DAY_HEMI_SKY_COLOR);
      this.hemiLight.groundColor.copy(DAY_HEMI_GROUND_COLOR);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.54, 0.72, t);
      this.rimLight.intensity = isLow ? 0 : THREE.MathUtils.lerp(0.28, 0.45, t);
    }

    if (isInsideBuilding) {
      // Keep indoor ambient soft so real indoor lamps provide warm room lighting without blinding night rooms
      this.hemiLight.intensity = Math.max(this.hemiLight.intensity, 0.44);
    }

    if (this.scene.fog) {
      this.scene.fog.color.copy(bg);
    }
  }

  public compileShaders(_camera: THREE.Camera): void {
    // Lazy compilation prevents initial frame TDR stall on old devices
  }

  public render(camera: THREE.Camera, deltaSeconds: number): void {
    if (this.isContextLost()) return;
    this.renderer.render(this.scene, camera);

    this.frameCounter++;
    this.accumTime += deltaSeconds;
    if (this.accumTime >= 0.4) {
      this.lastFps = Math.round(this.frameCounter / this.accumTime);
      this.lastFrameMs = Number(((this.accumTime / this.frameCounter) * 1000).toFixed(1));
      this.frameCounter = 0;
      this.accumTime = 0;
    }
  }

  public scheduleNextSoftwareFrame(cb: () => void): number {
    if (this.isContextLost()) {
      return window.setTimeout(cb, 120);
    }
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      return window.setTimeout(cb, 80);
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    let timerId = 0;
    const poll = () => {
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        timerId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        timerId = window.setTimeout(cb, 80);
      }
    };
    timerId = window.setTimeout(poll, 5);
    return timerId;
  }

  public getPerformanceMetrics(loadedChunks: number, totalChunks: number): PerformanceMetrics {
    return {
      fps: this.lastFps,
      frameTimeMs: this.lastFrameMs,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      isSoftwareGl: this.isSoftwareGl,
      loadedChunks,
      totalChunks,
    };
  }

  public dispose(): void {
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
    this.sky.dispose();
    if (this.envRT) {
      this.envRT.dispose();
      this.envRT = null;
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
