import * as THREE from 'three';

const SKY_RADIUS = 175;
const CELESTIAL_DIST = 152;
const STAR_RADIUS = 162;

export class SkySystem {
  public readonly group = new THREE.Group();
  private skyMesh: THREE.Mesh;
  private sunMesh: THREE.Mesh;
  private moonMesh: THREE.Mesh;
  private starsPoints: THREE.Points;
  private cloudsMesh: THREE.Mesh;
  private skyMaterial: THREE.ShaderMaterial;
  private _sunDir = new THREE.Vector3(0, 1, 0);
  private lastMinutes = -999;

  constructor() {
    this.group.name = 'SkySystemRoot';

    // 1. Lightweight Sky Dome Geometry & Atmosphere Shader (fits inside camera.far >= 205)
    const skyGeo = new THREE.SphereGeometry(SKY_RADIUS, 24, 16);
    this.skyMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uSunDirection: { value: new THREE.Vector3(0, 1, 0) },
        uTimeOfDay: { value: 540 },
        uCloudTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vLocalDir;
        void main() {
          vLocalDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDirection;
        uniform float uTimeOfDay;
        uniform float uCloudTime;
        varying vec3 vLocalDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float valueNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float amp = 0.5;
          for (int i = 0; i < 3; i++) {
            v += amp * valueNoise(p);
            p *= 2.04;
            amp *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 viewDir = normalize(vLocalDir);
          vec3 sunDir = normalize(uSunDirection);
          float sunElev = clamp(sunDir.y, -1.0, 1.0);
          float sunDot = max(dot(viewDir, sunDir), 0.0);

          float dayWeight = smoothstep(-0.08, 0.28, sunElev);
          float twilightWeight = smoothstep(-0.18, 0.02, sunElev) * (1.0 - smoothstep(0.06, 0.34, sunElev));

          // Zenith & horizon base palettes
          vec3 nightZenith = vec3(0.015, 0.032, 0.085);
          vec3 nightHorizon = vec3(0.045, 0.085, 0.175);

          vec3 dayZenith = vec3(0.11, 0.43, 0.82);
          vec3 dayHorizon = vec3(0.84, 0.86, 0.82);

          vec3 twilightZenith = vec3(0.11, 0.27, 0.54);
          vec3 twilightHorizon = vec3(0.88, 0.56, 0.28);

          vec3 zenithCol = mix(nightZenith, dayZenith, dayWeight);
          zenithCol = mix(zenithCol, twilightZenith, twilightWeight * 0.72);

          vec3 horizonCol = mix(nightHorizon, dayHorizon, dayWeight);
          horizonCol = mix(horizonCol, twilightHorizon, twilightWeight * 0.82);

          // Vertical sky gradient (horizon stays warm/bright only near y = 0)
          float elev = max(viewDir.y, 0.0);
          float zenithBlend = pow(elev, 0.48);
          vec3 skyCol = mix(horizonCol, zenithCol, zenithBlend);

          // Directional sunrise/sunset warm scatter centered around the sun
          float horizonBand = pow(1.0 - elev, 2.4);
          float sunCone = pow(sunDot, 5.0);
          float sunHalo = pow(sunDot, 28.0);
          skyCol += vec3(1.0, 0.58, 0.22) * sunCone * horizonBand * twilightWeight * 0.75;
          skyCol += vec3(1.0, 0.86, 0.62) * sunHalo * max(dayWeight, twilightWeight) * 0.45;

          // Subtle below-horizon ground bounce so downward camera angles never show harsh black seam
          if (viewDir.y < 0.0) {
            skyCol = mix(horizonCol, horizonCol * 0.62, clamp(-viewDir.y * 3.0, 0.0, 1.0));
          }

          // Soft procedural Khartoum sky clouds (projected onto upper dome)
          if (viewDir.y > 0.04) {
            vec2 cloudUv = viewDir.xz / (viewDir.y + 0.22) * 1.15 + vec2(uCloudTime * 0.008, uCloudTime * 0.003);
            float n = fbm(cloudUv);
            float cloudMask = smoothstep(0.53, 0.76, n) * smoothstep(0.04, 0.24, viewDir.y);
            vec3 cloudColor = mix(vec3(0.14, 0.19, 0.30), vec3(0.98, 0.96, 0.92), dayWeight);
            cloudColor = mix(cloudColor, vec3(1.0, 0.77, 0.55), twilightWeight * 0.55);
            skyCol = mix(skyCol, cloudColor, cloudMask * mix(0.28, 0.52, dayWeight));
          }

          gl_FragColor = vec4(skyCol, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });

    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMaterial);
    this.skyMesh.renderOrder = -10;
    this.skyMesh.frustumCulled = false;
    this.group.add(this.skyMesh);

    // 2. Sun Mesh (unlit + fog disabled so fog never washes it out)
    const sunGeo = new THREE.SphereGeometry(6.2, 14, 10);
    const sunMat = new THREE.MeshBasicMaterial({
      color: 0xfff8dc,
      fog: false,
      depthWrite: false,
    });
    this.sunMesh = new THREE.Mesh(sunGeo, sunMat);
    this.sunMesh.renderOrder = -9;
    this.sunMesh.frustumCulled = false;
    this.group.add(this.sunMesh);

    // 3. Moon Mesh
    const moonGeo = new THREE.SphereGeometry(4.8, 14, 10);
    const moonMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      fog: false,
      depthWrite: false,
    });
    this.moonMesh = new THREE.Mesh(moonGeo, moonMat);
    this.moonMesh.renderOrder = -9;
    this.moonMesh.frustumCulled = false;
    this.group.add(this.moonMesh);

    // 4. Lightweight Star Field (240 crisp points)
    const starCount = 240;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount * 3; i += 3) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2.0 * Math.PI;
      const phi = Math.acos(2.0 * v - 1.0);
      starPos[i] = STAR_RADIUS * Math.sin(phi) * Math.cos(theta);
      starPos[i + 1] = Math.abs(STAR_RADIUS * Math.cos(phi)) + 6;
      starPos[i + 2] = STAR_RADIUS * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 1.5,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.starsPoints = new THREE.Points(starGeo, starMat);
    this.starsPoints.renderOrder = -8;
    this.starsPoints.frustumCulled = false;
    this.group.add(this.starsPoints);

    // 5. Hidden fallback mesh handle (clouds now rendered cleanly in sky dome shader without flat quad edges)
    const cloudGeo = new THREE.BufferGeometry();
    const cloudMat = new THREE.MeshBasicMaterial({ visible: false });
    this.cloudsMesh = new THREE.Mesh(cloudGeo, cloudMat);
    this.cloudsMesh.visible = false;
  }

  public setLowPowerMode(_isLowPower: boolean): void {
    // Procedural shader clouds are lightweight on all tiers; keep square quad permanently disabled.
    this.cloudsMesh.visible = false;
  }

  public update(minutesOfDay: number, cameraPosition: THREE.Vector3, elapsedSeconds = 0): void {
    this.group.position.copy(cameraPosition);
    this.skyMaterial.uniforms.uCloudTime.value = elapsedSeconds;

    if (Math.abs(minutesOfDay - this.lastMinutes) < 0.03) {
      return;
    }
    this.lastMinutes = minutesOfDay;

    const hour = (((minutesOfDay % 1440) + 1440) % 1440) / 60;
    const angle = ((hour - 6) / 24) * Math.PI * 2; // 6 AM is sunrise (angle 0)

    const sunX = Math.cos(angle) * CELESTIAL_DIST;
    const sunY = Math.sin(angle) * CELESTIAL_DIST;
    const sunZ = Math.sin(angle * 0.5) * 40;
    this.sunMesh.position.set(sunX, sunY, sunZ);

    const moonX = Math.cos(angle + Math.PI) * CELESTIAL_DIST;
    const moonY = Math.sin(angle + Math.PI) * CELESTIAL_DIST;
    const moonZ = Math.sin((angle + Math.PI) * 0.5) * 40;
    this.moonMesh.position.set(moonX, moonY, moonZ);

    this._sunDir.set(sunX, sunY, sunZ).normalize();
    (this.skyMaterial.uniforms.uSunDirection.value as THREE.Vector3).copy(this._sunDir);
    this.skyMaterial.uniforms.uTimeOfDay.value = minutesOfDay;

    const sunElev = this._sunDir.y;
    this.sunMesh.visible = sunY > -10;
    this.moonMesh.visible = moonY > -10;

    const sunMat = this.sunMesh.material as THREE.MeshBasicMaterial;
    if (sunElev < 0.22) {
      sunMat.color.setHex(0xffd28a);
    } else {
      sunMat.color.setHex(0xfffbeb);
    }

    const starMat = this.starsPoints.material as THREE.PointsMaterial;
    const targetOp = THREE.MathUtils.clamp((-sunElev + 0.05) / 0.24, 0, 0.9);
    starMat.opacity = targetOp;
    this.starsPoints.visible = starMat.opacity > 0.02;
  }

  public getSunDirection(): THREE.Vector3 {
    return this.skyMaterial.uniforms.uSunDirection.value as THREE.Vector3;
  }

  public dispose(): void {
    this.skyMesh.geometry.dispose();
    this.skyMaterial.dispose();
    this.sunMesh.geometry.dispose();
    (this.sunMesh.material as THREE.Material).dispose();
    this.moonMesh.geometry.dispose();
    (this.moonMesh.material as THREE.Material).dispose();
    this.starsPoints.geometry.dispose();
    (this.starsPoints.material as THREE.Material).dispose();
    this.cloudsMesh.geometry.dispose();
    (this.cloudsMesh.material as THREE.Material).dispose();
  }
}
