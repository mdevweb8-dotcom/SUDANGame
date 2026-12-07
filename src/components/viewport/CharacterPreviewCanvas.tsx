import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { PolyEditorCustomization } from '../../types/poly';
import { AssetManager } from '../../engine/core/AssetManager';
import { CharacterBuilder, CharacterRig } from '../../engine/character/CharacterBuilder';
import { AnimationStateMachine } from '../../engine/character/AnimationStateMachine';
import { SaveSystem } from '../../engine/save/SaveSystem';
import { HumanoidClipName } from '../../engine/character/ProceduralAnimationClips';
import { FaceExpressionState } from '../../engine/character/ProceduralFaceTexture';
import { detectIsLowEndDevice } from '../../types/player';
import { useGameStore } from '../../state/gameStore';

export type PreviewAngle = 'front' | 'three_quarter' | 'side' | 'back' | 'face' | 'joints';
export type PreviewPose = 'Idle' | 'Walking' | 'Running' | 'Jumping' | 'Talking';

export interface CharacterGeometryStats {
  meshes: number;
  triangles: number;
  bones: number;
}

export interface CharacterPreviewHandle {
  setCameraAngle: (angle: PreviewAngle) => void;
  rotateBy: (radians: number) => void;
  capturePortrait: () => string | undefined;
}

interface CharacterPreviewCanvasProps {
  polyConfig: PolyEditorCustomization;
  pose: PreviewPose;
  forcedTestClip?: HumanoidClipName | null;
  forcedFaceExpression?: FaceExpressionState | null;
  showSkeleton?: boolean;
  wireframe?: boolean;
  showJointMarkers?: boolean;
  rotationDir?: -1 | 0 | 1;
  autoRotate?: boolean;
  onModelStatusChange?: (loading: boolean, errorAr: string | null) => void;
  onStats?: (stats: CharacterGeometryStats) => void;
}

interface InternalSceneBridge {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControlsImpl | null;
}

// Pre-allocated scratch vectors for zero GC inside useFrame
const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();
const _prevCamPos = new THREE.Vector3();
const _prevCtrlTarget = new THREE.Vector3();

function computeAnglePreset(angle: PreviewAngle): {
  pos: [number, number, number];
  target: [number, number, number];
} {
  switch (angle) {
    case 'front':
      return { pos: [0, 1.18, 2.75], target: [0, 0.94, 0] };
    case 'three_quarter':
      return { pos: [1.58, 1.3, 2.32], target: [0, 0.94, 0] };
    case 'side':
      return { pos: [2.65, 1.18, 0.04], target: [0, 0.94, 0] };
    case 'back':
      return { pos: [0, 1.24, -2.75], target: [0, 0.94, 0] };
    case 'face':
      return { pos: [0.16, 1.62, 0.78], target: [0, 1.56, 0] };
    case 'joints':
      return { pos: [1.15, 1.05, 1.95], target: [0, 0.88, 0] };
  }
}

interface PreviewSceneProps {
  polyConfig: PolyEditorCustomization;
  pose: PreviewPose;
  forcedTestClip?: HumanoidClipName | null;
  forcedFaceExpression?: FaceExpressionState | null;
  showSkeleton: boolean;
  wireframe: boolean;
  showJointMarkers: boolean;
  rotationDir: -1 | 0 | 1;
  autoRotate: boolean;
  yawOffsetRef: React.MutableRefObject<number>;
  targetAngleRef: React.MutableRefObject<{
    pos: [number, number, number];
    target: [number, number, number];
  } | null>;
  bridgeRef: React.MutableRefObject<InternalSceneBridge | null>;
  rigRef: React.MutableRefObject<CharacterRig | null>;
  onModelStatusChange?: (loading: boolean, errorAr: string | null) => void;
  onStats?: (stats: CharacterGeometryStats) => void;
}

function PreviewScene({
  polyConfig,
  pose,
  forcedTestClip = null,
  forcedFaceExpression = null,
  showSkeleton,
  wireframe,
  showJointMarkers,
  rotationDir,
  autoRotate,
  yawOffsetRef,
  targetAngleRef,
  bridgeRef,
  rigRef,
  onModelStatusChange,
  onStats,
}: PreviewSceneProps) {
  const { gl, scene, camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const rigMountRef = useRef<THREE.Group | null>(null);
  const animatorRef = useRef<AnimationStateMachine>(new AnimationStateMachine());
  const assetsRef = useRef<AssetManager | null>(null);
  const elapsedRef = useRef(0);
  const onModelStatusChangeRef = useRef(onModelStatusChange);
  const onStatsRef = useRef(onStats);
  onModelStatusChangeRef.current = onModelStatusChange;
  onStatsRef.current = onStats;

  // Sync imperative bridge for portrait capture & camera preset requests
  useEffect(() => {
    bridgeRef.current = {
      gl,
      scene,
      camera: camera as THREE.PerspectiveCamera,
      controls: controlsRef.current,
    };
  }, [gl, scene, camera, bridgeRef]);

  // Configure local AssetManager once
  const assets = useMemo(() => {
    const am = new AssetManager();
    am.configure('medium', Math.min(4, gl.capabilities.getMaxAnisotropy?.() || 1));
    assetsRef.current = am;
    return am;
  }, [gl]);

  useEffect(() => {
    return () => {
      assets.disposeAll();
    };
  }, [assets]);

  // Sandstone studio pedestal materials (100% local procedural)
  const pedestalMat = useMemo(
    () => assets.getSandstoneMaterial('preview_pedestal', '#8f7254', 1),
    [assets]
  );

  // Build local procedural humanoid once on mount (hot-swapped via applyCustomization)
  useEffect(() => {
    const mount = rigMountRef.current;
    if (!mount) return;

    onModelStatusChangeRef.current?.(true, null);
    const builder = new CharacterBuilder(assets);
    const charConfig = SaveSystem.polyToCharacterConfig(polyConfig);
    const rig = builder.buildSync(charConfig, polyConfig);

    rig.root.rotation.y = yawOffsetRef.current;
    rig.setSkeletonHelperVisible?.(showSkeleton);
    rig.setWireframe?.(wireframe);

    rigRef.current = rig;
    mount.add(rig.root);

    if (onStatsRef.current && rig.getGeometryStats) {
      onStatsRef.current(rig.getGeometryStats());
    }
    onModelStatusChangeRef.current?.(false, null);

    return () => {
      mount.remove(rig.root);
      rig.dispose?.();
      if (rigRef.current === rig) {
        rigRef.current = null;
      }
    };
    // Build once per mount; all customization edits run synchronously below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assets]);

  // Real-time customization updates (skin, clothing, hair, beard, sliders) without recreating rig
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    rig.applyCustomization(polyConfig);
    rig.setSkeletonHelperVisible?.(showSkeleton);
    rig.setWireframe?.(wireframe);
    if (onStatsRef.current && rig.getGeometryStats) {
      onStatsRef.current(rig.getGeometryStats());
    }
  }, [polyConfig, showSkeleton, wireframe]);

  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    rig.setSkeletonHelperVisible?.(showSkeleton);
  }, [showSkeleton, rigRef]);

  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    rig.setWireframe?.(wireframe);
  }, [wireframe, rigRef]);

  // Animation + camera damping loop
  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    elapsedRef.current += delta;

    // Update bridge controls ref if freshly attached
    if (bridgeRef.current && controlsRef.current && bridgeRef.current.controls !== controlsRef.current) {
      bridgeRef.current.controls = controlsRef.current;
    }

    // Smoothly interpolate camera presets when an angle button was clicked
    const goal = targetAngleRef.current;
    const controls = controlsRef.current;
    if (goal && controls) {
      _camGoal.set(goal.pos[0], goal.pos[1], goal.pos[2]);
      _lookGoal.set(goal.target[0], goal.target[1], goal.target[2]);
      const lerpFactor = Math.min(1, delta * 7.5);
      camera.position.lerp(_camGoal, lerpFactor);
      controls.target.lerp(_lookGoal, lerpFactor);
      controls.update();
      if (camera.position.distanceTo(_camGoal) < 0.015) {
        targetAngleRef.current = null;
      }
    }

    const rig = rigRef.current;
    if (!rig) return;

    if (rotationDir !== 0) {
      yawOffsetRef.current += rotationDir * delta * 2.1;
    } else if (autoRotate && !forcedTestClip) {
      yawOffsetRef.current += delta * 0.55;
    }
    rig.root.rotation.y = yawOffsetRef.current;

    const previewSpeed =
      forcedTestClip === 'run'
        ? 5.6
        : forcedTestClip === 'walk'
        ? 2.8
        : pose === 'Running'
        ? 5.6
        : pose === 'Walking'
        ? 2.8
        : 0;

    const isJumpPose = !forcedTestClip && pose === 'Jumping';
    const jumpWave = isJumpPose ? Math.sin(elapsedRef.current * 5.2) : 0;
    const previewGrounded = !isJumpPose || jumpWave < -0.15;
    rig.root.position.y = isJumpPose ? Math.max(0, jumpWave * 0.42) : 0;

    animatorRef.current.update(rig, delta, {
      horizontalSpeed: previewSpeed,
      verticalVelocity: isJumpPose ? (previewGrounded ? 0 : 2.8) : 0,
      isGrounded: previewGrounded,
      turnDeltaYaw: 0,
      isCrouching: forcedTestClip === 'crouch',
      isSitting: forcedTestClip === 'sit',
      isCarrying: forcedTestClip === 'carry',
      isTalking: pose === 'Talking' || forcedTestClip === 'talk',
      isInteracting: forcedTestClip === 'interact',
      transitionState: 'none',
      standingUpTimer: 0,
      lookPitch: 0,
      forcedTestClip,
      forcedFaceExpression,
    });
  });

  return (
    <>
      <color attach="background" args={['#191512']} />
      <fog attach="fog" args={['#191512', 7, 16]} />

      {/* Lightweight local lighting — zero external CDN HDR presets */}
      <ambientLight intensity={0.62} color="#fff7ec" />
      <hemisphereLight args={['#bcdaf2', '#705136', 0.58]} />
      <directionalLight
        position={[3, 5, 4]}
        intensity={1.85}
        color="#ffe6c2"
        castShadow={!detectIsLowEndDevice()}
        shadow-mapSize={[512, 512]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.028}
      />
      <directionalLight position={[-3, 3, -3]} intensity={0.75} color="#88b4dc" />

      {/* Sandstone Studio Plinth */}
      <mesh position={[0, -0.08, 0]} receiveShadow material={pedestalMat}>
        <cylinderGeometry args={[0.95, 1.05, 0.16, 20]} />
      </mesh>
      <mesh position={[0, 0.005, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.96, 0.018, 6, 24]} />
        <meshStandardMaterial color="#c88a36" roughness={0.35} metalness={0.82} />
      </mesh>

      {/* Procedural SkinnedMesh Humanoid Mount */}
      <group ref={rigMountRef} />

      {/* Optional Drei Html Joint Diagnostic Markers */}
      {showJointMarkers && (
        <group>
          <Html position={[0, 1.56, 0.14]} center distanceFactor={4}>
            <span className="px-1.5 py-0.5 rounded bg-[#14110e]/90 border border-[#c88a36]/50 text-[10px] font-bold text-[#f4d18c] whitespace-nowrap pointer-events-none">
              الرأس والرقبة
            </span>
          </Html>
          <Html position={[0.26, 1.40, 0.04]} center distanceFactor={4}>
            <span className="px-1.5 py-0.5 rounded bg-[#14110e]/90 border border-[#c88a36]/50 text-[10px] font-bold text-[#f4d18c] whitespace-nowrap pointer-events-none">
              الكتف
            </span>
          </Html>
          <Html position={[0.31, 1.16, 0.04]} center distanceFactor={4}>
            <span className="px-1.5 py-0.5 rounded bg-[#14110e]/90 border border-[#c88a36]/50 text-[10px] font-bold text-[#f4d18c] whitespace-nowrap pointer-events-none">
              الكوع
            </span>
          </Html>
          <Html position={[0, 0.94, 0.16]} center distanceFactor={4}>
            <span className="px-1.5 py-0.5 rounded bg-[#14110e]/90 border border-[#c88a36]/50 text-[10px] font-bold text-[#f4d18c] whitespace-nowrap pointer-events-none">
              الخصر والحوض
            </span>
          </Html>
          <Html position={[0.14, 0.48, 0.09]} center distanceFactor={4}>
            <span className="px-1.5 py-0.5 rounded bg-[#14110e]/90 border border-[#c88a36]/50 text-[10px] font-bold text-[#f4d18c] whitespace-nowrap pointer-events-none">
              الركبة
            </span>
          </Html>
        </group>
      )}

      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minDistance={0.62}
        maxDistance={4.4}
        minPolarAngle={0.25}
        maxPolarAngle={Math.PI * 0.54}
        target={[0, 0.94, 0]}
        onStart={() => {
          targetAngleRef.current = null;
        }}
      />
    </>
  );
}

export const CharacterPreviewCanvas = forwardRef<
  CharacterPreviewHandle,
  CharacterPreviewCanvasProps
>(function CharacterPreviewCanvas(
  {
    polyConfig,
    pose,
    forcedTestClip = null,
    forcedFaceExpression = null,
    showSkeleton = false,
    wireframe = false,
    showJointMarkers = false,
    rotationDir = 0,
    autoRotate = false,
    onModelStatusChange,
    onStats,
  },
  ref
) {
  const yawOffsetRef = useRef(0);
  const targetAngleRef = useRef<{
    pos: [number, number, number];
    target: [number, number, number];
  } | null>(null);
  const bridgeRef = useRef<InternalSceneBridge | null>(null);
  const rigRef = useRef<CharacterRig | null>(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);

  useImperativeHandle(ref, () => ({
    setCameraAngle(angle: PreviewAngle) {
      targetAngleRef.current = computeAnglePreset(angle);
    },
    rotateBy(radians: number) {
      yawOffsetRef.current += radians;
      if (rigRef.current) {
        rigRef.current.root.rotation.y = yawOffsetRef.current;
      }
    },
    capturePortrait(): string | undefined {
      const bridge = bridgeRef.current;
      if (!bridge) return undefined;
      const { gl, scene, camera, controls } = bridge;
      if (gl.getContext().isContextLost()) return undefined;

      _prevCamPos.copy(camera.position);
      if (controls) _prevCtrlTarget.copy(controls.target);

      camera.position.set(0.20, 1.60, 0.90);
      if (controls) {
        controls.target.set(0, 1.54, 0);
        controls.update();
      } else {
        camera.lookAt(0, 1.54, 0);
      }

      gl.render(scene, camera);
      const dataUrl = gl.domElement.toDataURL('image/jpeg', 0.84);

      camera.position.copy(_prevCamPos);
      if (controls) {
        controls.target.copy(_prevCtrlTarget);
        controls.update();
      }
      gl.render(scene, camera);
      return dataUrl;
    },
  }));

  const quality = useGameStore((s) => s.globalSettings.quality);
  const isLightPreview = quality === 'low' || detectIsLowEndDevice();

  return (
    <div
      className="w-full h-full relative rounded-xl overflow-hidden bg-[#191512] border border-white/10"
      aria-label="معاينة الشخصية ثلاثية الأبعاد"
    >
      {webglUnsupported ? (
        <div className="w-full h-full flex items-center justify-center p-4 text-center text-xs text-amber-200">
          تعذّر تشغيل سياق WebGL على هذا الجهاز.
        </div>
      ) : (
        <Canvas
          shadows={!isLightPreview}
          dpr={isLightPreview ? [0.85, 1] : [1, 1.35]}
          camera={{ position: [1.35, 1.3, 2.55], fov: 42, near: 0.1, far: 40 }}
          gl={{
            antialias: !isLightPreview,
            powerPreference: isLightPreview ? 'default' : 'high-performance',
            preserveDrawingBuffer: true,
          }}
          onCreated={({ gl }) => {
            gl.outputColorSpace = THREE.SRGBColorSpace;
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.08;
            gl.domElement.addEventListener(
              'webglcontextlost',
              (e) => {
                e.preventDefault();
              },
              false
            );
          }}
          onError={() => {
            setWebglUnsupported(true);
            onModelStatusChange?.(false, 'تعذّر تهيئة العرض ثلاثي الأبعاد');
          }}
        >
          <PreviewScene
            polyConfig={polyConfig}
            pose={pose}
            forcedTestClip={forcedTestClip}
            forcedFaceExpression={forcedFaceExpression}
            showSkeleton={showSkeleton}
            wireframe={wireframe}
            showJointMarkers={showJointMarkers}
            rotationDir={rotationDir}
            autoRotate={autoRotate}
            yawOffsetRef={yawOffsetRef}
            targetAngleRef={targetAngleRef}
            bridgeRef={bridgeRef}
            rigRef={rigRef}
            onModelStatusChange={onModelStatusChange}
            onStats={onStats}
          />
        </Canvas>
      )}
    </div>
  );
});
