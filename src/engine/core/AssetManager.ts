import * as THREE from 'three';
import { detectIsLowEndDevice, GraphicsQuality } from '../../types/player';
import {
  createAsphaltRoadTexture,
  createDesertTerrainTexture,
  createFabricTexture,
  createNubianPatternTexture,
  createPavingTilesTexture,
  createSandstoneTexture,
} from '../rendering/ProceduralTextures';
import { disposeSignageTextures } from '../world/ProceduralSignage';

/**
 * AssetManager: Centralized procedural texture & material pooling,
 * quality-scaled texture compression sizing, and strict GPU memory disposal.
 */
export class AssetManager {
  private textures = new Map<string, THREE.Texture>();
  private materials = new Map<string, THREE.Material>();
  private geometries = new Map<string, THREE.BufferGeometry>();
  private quality: GraphicsQuality = 'medium';
  private maxAnisotropy = 4;
  private readonly isLowEndDevice = detectIsLowEndDevice();

  public configure(quality: GraphicsQuality, maxAnisotropy: number): void {
    const changed = this.quality !== quality;
    this.quality = quality;
    this.maxAnisotropy = Math.max(
      1,
      Math.min(maxAnisotropy || 1, quality === 'high' ? 8 : quality === 'medium' ? 4 : 1)
    );
    if (changed && this.textures.size > 0) {
      // Clear cached procedural textures so next access uses updated resolution
      this.textures.forEach((t) => t.dispose());
      this.textures.clear();
    }
  }

  public getTextureSize(): number {
    switch (this.quality) {
      case 'low':
        return 128;
      case 'medium':
        return 256;
      case 'high':
        return this.isLowEndDevice ? 256 : 512;
    }
  }

  public getSandstoneMaterial(key: string, baseHex: string, repeat = 2): THREE.MeshStandardMaterial {
    const matKey = `sandstone_${key}_${baseHex}_${repeat}_${this.quality}`;
    const existing = this.materials.get(matKey);
    if (existing) return existing as THREE.MeshStandardMaterial;

    const { map, bumpMap } = createSandstoneTexture(
      baseHex,
      this.getTextureSize(),
      this.maxAnisotropy,
      repeat
    );
    this.textures.set(`${matKey}_map`, map);

    const isLow = this.quality === 'low';
    if (!isLow) {
      this.textures.set(`${matKey}_bump`, bumpMap);
    } else {
      bumpMap.dispose();
    }

    const mat = new THREE.MeshStandardMaterial({
      map,
      ...(isLow ? {} : { bumpMap, bumpScale: 0.04 }),
      roughness: 0.86,
      metalness: 0.03,
    });
    this.materials.set(matKey, mat);
    return mat;
  }

  public getNubianAccentMaterial(baseHex: string, accentHex: string): THREE.MeshStandardMaterial {
    const matKey = `nubian_${baseHex}_${accentHex}_${this.quality}`;
    const existing = this.materials.get(matKey);
    if (existing) return existing as THREE.MeshStandardMaterial;

    const map = createNubianPatternTexture(
      baseHex,
      accentHex,
      this.getTextureSize(),
      this.maxAnisotropy
    );
    this.textures.set(matKey, map);

    const mat = new THREE.MeshStandardMaterial({
      map,
      roughness: 0.78,
      metalness: 0.05,
    });
    this.materials.set(matKey, mat);
    return mat;
  }

  public getPavingMaterial(repeatX: number, repeatY: number): THREE.MeshStandardMaterial {
    const matKey = `paving_${repeatX}_${repeatY}_${this.quality}`;
    const existing = this.materials.get(matKey);
    if (existing) return existing as THREE.MeshStandardMaterial;

    const { map, bumpMap } = createPavingTilesTexture(
      this.getTextureSize(),
      this.maxAnisotropy,
      repeatX,
      repeatY
    );
    this.textures.set(`${matKey}_map`, map);

    const isLow = this.quality === 'low';
    if (!isLow) {
      this.textures.set(`${matKey}_bump`, bumpMap);
    } else {
      bumpMap.dispose();
    }

    const mat = new THREE.MeshStandardMaterial({
      map,
      ...(isLow ? {} : { bumpMap, bumpScale: 0.03 }),
      roughness: 0.82,
      metalness: 0.04,
    });
    this.materials.set(matKey, mat);
    return mat;
  }

  public getAsphaltMaterial(repeatX: number, repeatY: number): THREE.MeshStandardMaterial {
    const matKey = `asphalt_${repeatX}_${repeatY}_${this.quality}`;
    const existing = this.materials.get(matKey);
    if (existing) return existing as THREE.MeshStandardMaterial;

    const map = createAsphaltRoadTexture(
      this.getTextureSize(),
      this.maxAnisotropy,
      repeatX,
      repeatY
    );
    this.textures.set(matKey, map);

    const mat = new THREE.MeshStandardMaterial({
      map,
      roughness: 0.9,
      metalness: 0.04,
    });
    this.materials.set(matKey, mat);
    return mat;
  }

  public getDesertGroundMaterial(): THREE.MeshStandardMaterial {
    const matKey = `desert_ground_${this.quality}`;
    const existing = this.materials.get(matKey);
    if (existing) return existing as THREE.MeshStandardMaterial;

    const map = createDesertTerrainTexture(this.getTextureSize(), this.maxAnisotropy);
    this.textures.set(matKey, map);

    const mat = new THREE.MeshStandardMaterial({
      map,
      roughness: 0.95,
      metalness: 0.0,
    });
    this.materials.set(matKey, mat);
    return mat;
  }

  public getFabricMaterial(
    colorHex: string,
    pattern: 'jalabiya_embroidery' | 'cotton_weave' | 'denim' | 'amama_fold'
  ): THREE.MeshStandardMaterial {
    const matKey = `fabric_${colorHex}_${pattern}_${this.quality}`;
    const existing = this.materials.get(matKey);
    if (existing) return existing as THREE.MeshStandardMaterial;

    const map = createFabricTexture(colorHex, pattern, Math.min(512, this.getTextureSize()), this.maxAnisotropy);
    this.textures.set(matKey, map);

    const mat = new THREE.MeshStandardMaterial({
      map,
      roughness: pattern === 'denim' ? 0.88 : 0.76,
      metalness: 0.02,
    });
    this.materials.set(matKey, mat);
    return mat;
  }

  public registerGeometry(key: string, geometry: THREE.BufferGeometry): THREE.BufferGeometry {
    this.geometries.set(key, geometry);
    return geometry;
  }

  public getStats(): { cachedTextures: number; cachedMaterials: number; cachedGeometries: number } {
    return {
      cachedTextures: this.textures.size,
      cachedMaterials: this.materials.size,
      cachedGeometries: this.geometries.size,
    };
  }

  public disposeAll(): void {
    this.textures.forEach((t) => t.dispose());
    this.textures.clear();
    this.materials.forEach((m) => m.dispose());
    this.materials.clear();
    this.geometries.forEach((g) => g.dispose());
    this.geometries.clear();
    disposeSignageTextures();
  }
}
