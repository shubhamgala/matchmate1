import { Component, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import type {
  DemoDeliveryEvent,
  MatchFormat,
  PlaybackPhase,
  PlaybackSpeed,
  ShotMapEvent,
  Team,
} from '../../types/cricket';
import { ShotMapGraphic } from '../match-centre/ShotMapTab';
import { CricketBatterOnly3D, getActivePlayerPlacements } from './CricketPlayers3D';
import {
  STADIUM_DIMENSIONS,
  StadiumEnvironment3D,
  type StadiumLightingMode,
} from './StadiumEnvironment3D';

export type CameraPresetId = 'broadcast' | 'side' | 'aerial';

export interface CricketPitchScene3DProps {
  delivery: DemoDeliveryEvent | null;
  phase: PlaybackPhase;
  speed: PlaybackSpeed;
  cameraAngle: CameraPresetId;
  onAnimationComplete?: () => void;
  isPaused: boolean;
  /** Optional continuous 0..1 progress from useDeliveryPlayback for frame-locked sync */
  ballProgress?: number;
  /** Optional match format to switch between white-ball and red-ball visuals */
  matchFormat?: MatchFormat;
  /** Optional team metadata for stylized team-colored uniforms */
  battingTeam?: Team;
  bowlingTeam?: Team;
  /** Optional stadium time-of-day treatment */
  lightingMode?: StadiumLightingMode;
  /** Optional explicit fallback toggle for testing or low-power devices */
  prefer2DFallback?: boolean;
  height?: number;
}

const {
  pitchHalfLen: PITCH_HALF_LEN,
  poppingCreaseZ: POPPING_CREASE_Z,
  pitchHalfWidth: PITCH_HALF_WIDTH,
  boundaryRadius: BOUNDARY_RADIUS,
  stumpHeight: STUMP_HEIGHT,
  stumpSpread: STUMP_SPREAD,
} = STADIUM_DIMENSIONS;

const BALL_RADIUS = 0.135;

const OUTCOME_HEX: Record<DemoDeliveryEvent['outcome'], string> = {
  dot: '#94a3b8',
  '1': '#38bdf8',
  '2': '#38bdf8',
  '3': '#38bdf8',
  '4': '#10b981',
  '6': '#f59e0b',
  wicket: '#ef4444',
  wide: '#a855f7',
  'no-ball': '#f97316',
  'leg-bye': '#2dd4bf',
};

export const CAMERA_PRESETS: Record<
  CameraPresetId,
  { pos: [number, number, number]; lookAt: [number, number, number]; fov: number }
> = {
  broadcast: {
    pos: [0.95, 2.75, -13.2],
    lookAt: [0, 0.95, 7.2],
    fov: 35,
  },
  side: {
    pos: [9.8, 2.05, 6.2],
    lookAt: [0, 0.92, 6.8],
    fov: 36,
  },
  aerial: {
    pos: [0, 34, -18],
    lookAt: [0, 0, 3.5],
    fov: 42,
  },
};

export { getActivePlayerPlacements };
export type { StadiumLightingMode };

function detectWebGLSupport(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

function useReducedMotionPreferred(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

function toThreePoint(v: THREE.Vector3): [number, number, number] {
  return [v.x, v.y, v.z];
}

interface TrajectoryBundle {
  release: THREE.Vector3;
  bounce: THREE.Vector3;
  contact: THREE.Vector3;
  landing: THREE.Vector3;
  preBouncePoints: THREE.Vector3[];
  postBouncePoints: THREE.Vector3[];
  shotPoints: THREE.Vector3[];
  shotApexMeters: number;
  boundaryAzimuthRad: number;
  isBowledOrHitWicket: boolean;
}

function buildDeliveryTrajectory(delivery: DemoDeliveryEvent | null): TrajectoryBundle | null {
  if (!delivery) return null;

  const t = delivery.trajectory;
  // From bowler camera at -Z looking +Z: +X is screen-left (RHB Off Side).
  const release = new THREE.Vector3(
    THREE.MathUtils.clamp(t.releasePoint.xNorm * PITCH_HALF_WIDTH, -1.25, 1.25),
    t.releasePoint.zMeters,
    -POPPING_CREASE_Z - 0.55,
  );

  const bounceZ = -PITCH_HALF_LEN + t.bouncePoint.yNorm * (PITCH_HALF_LEN * 2);
  const bounceX = THREE.MathUtils.clamp(
    t.bouncePoint.xNorm * (PITCH_HALF_WIDTH * 0.72),
    -PITCH_HALF_WIDTH * 0.85,
    PITCH_HALF_WIDTH * 0.85,
  );
  const bounce = new THREE.Vector3(bounceX, BALL_RADIUS + 0.01, bounceZ);

  const isBowledOrHitWicket =
    delivery.outcome === 'wicket' &&
    !/caught|edge|slip|stumped/i.test(
      `${delivery.dismissalType ?? ''} ${delivery.commentaryText}`,
    );

  const contactX = isBowledOrHitWicket
    ? THREE.MathUtils.clamp(bounceX * 0.35, -0.09, 0.09)
    : delivery.outcome === 'wide'
      ? THREE.MathUtils.clamp(bounceX * 1.15, -1.35, 1.35)
      : bounceX * 0.65;
  const contactZ =
    isBowledOrHitWicket || delivery.outcome === 'wide'
      ? PITCH_HALF_LEN
      : POPPING_CREASE_Z;
  const contactY = isBowledOrHitWicket ? 0.56 : t.contactPoint.zMeters;
  const contact = new THREE.Vector3(contactX, contactY, contactZ);

  // Convert shotDirectionDeg (0 deg = Straight toward bowler -Z, +62 deg Cover = +X screen-left)
  const dirRad = (t.shotDirectionDeg * Math.PI) / 180;
  const dx = Math.sin(dirRad);
  const dz = -Math.cos(dirRad);

  let targetDistMeters = BOUNDARY_RADIUS * Math.min(0.95, t.distanceRatio);
  if (delivery.outcome === '4') {
    targetDistMeters = BOUNDARY_RADIUS - 0.3;
  } else if (delivery.outcome === '6') {
    targetDistMeters = BOUNDARY_RADIUS + 11.5;
  } else if (delivery.outcome === 'dot' || delivery.outcome === 'wide') {
    targetDistMeters = delivery.outcome === 'wide' ? 3.2 : 4.5;
  } else if (delivery.outcome === 'wicket') {
    targetDistMeters = isBowledOrHitWicket ? 2.4 : 11.5;
  }

  const landingX = contact.x + dx * targetDistMeters;
  const landingZ = contact.z + dz * targetDistMeters;
  const landing = new THREE.Vector3(
    landingX,
    delivery.outcome === '6' ? 2.4 : BALL_RADIUS + 0.02,
    landingZ,
  );

  // Sample pre-bounce delivery arc (with slight gravity loft)
  const preBouncePoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 18; i += 1) {
    const u = i / 18;
    const p = new THREE.Vector3().lerpVectors(release, bounce, u);
    p.y += Math.sin(u * Math.PI) * 0.34;
    preBouncePoints.push(p);
  }

  // Sample post-bounce rise toward crease
  const postBouncePoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 14; i += 1) {
    const u = i / 14;
    const p = new THREE.Vector3().lerpVectors(bounce, contact, u);
    p.y += Math.sin(u * Math.PI) * (delivery.outcome === 'wide' ? 0.18 : 0.11);
    postBouncePoints.push(p);
  }

  const shotApexMeters =
    delivery.outcome === '6'
      ? 14.5 + (t.shotElevationDeg - 30) * 0.28
      : delivery.outcome === '4'
        ? 1.4
        : delivery.outcome === 'wicket' && !isBowledOrHitWicket
          ? 7.2
          : delivery.outcome === 'dot' || delivery.outcome === 'wide'
            ? 0.25
            : 1.9;

  const shotPoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 28; i += 1) {
    const u = i / 28;
    const p = new THREE.Vector3().lerpVectors(contact, landing, u);
    if (delivery.outcome === '6' || (delivery.outcome === 'wicket' && !isBowledOrHitWicket)) {
      p.y += Math.sin(u * Math.PI) * shotApexMeters;
    } else if (
      delivery.outcome === '4' ||
      delivery.outcome === '1' ||
      delivery.outcome === '2' ||
      delivery.outcome === '3'
    ) {
      const bounceBump = u < 0.38 ? Math.sin((u / 0.38) * Math.PI) * (shotApexMeters * 0.55) : 0;
      p.y = THREE.MathUtils.lerp(contact.y, BALL_RADIUS + 0.02, Math.min(1, u * 2.2)) + bounceBump;
    } else {
      p.y = THREE.MathUtils.lerp(contact.y, BALL_RADIUS + 0.02, u);
    }
    shotPoints.push(p);
  }

  const boundaryAzimuthRad = Math.atan2(landingX, landingZ);

  return {
    release,
    bounce,
    contact,
    landing,
    preBouncePoints,
    postBouncePoints,
    shotPoints,
    shotApexMeters,
    boundaryAzimuthRad,
    isBowledOrHitWicket,
  };
}

function samplePolyline(points: THREE.Vector3[], t: number, out: THREE.Vector3): THREE.Vector3 {
  if (points.length === 0) return out.set(0, BALL_RADIUS, 0);
  if (points.length === 1) return out.copy(points[0]);
  const clamped = THREE.MathUtils.clamp(t, 0, 1);
  const scaled = clamped * (points.length - 1);
  const idx = Math.min(points.length - 2, Math.floor(scaled));
  const localT = scaled - idx;
  return out.lerpVectors(points[idx], points[idx + 1], localT);
}

interface StadiumSceneContentProps {
  delivery: DemoDeliveryEvent | null;
  phase: PlaybackPhase;
  speed: PlaybackSpeed;
  cameraAngle: CameraPresetId;
  onAnimationComplete?: () => void;
  isPaused: boolean;
  ballProgress?: number;
  matchFormat?: MatchFormat;
  battingTeam?: Team;
  lightingMode: StadiumLightingMode;
  reducedMotion: boolean;
}

function CricketSceneController({
  delivery,
  phase,
  speed,
  cameraAngle,
  onAnimationComplete,
  isPaused,
  ballProgress,
  matchFormat,
  battingTeam,
  lightingMode,
  reducedMotion,
}: StadiumSceneContentProps) {
  const { camera } = useThree();

  const ballGroupRef = useRef<THREE.Group | null>(null);
  const leftBailRef = useRef<THREE.Mesh | null>(null);
  const rightBailRef = useRef<THREE.Mesh | null>(null);
  const offStumpRef = useRef<THREE.Mesh | null>(null);
  const bounceRingRef = useRef<THREE.Mesh | null>(null);
  const boundaryHighlightRef = useRef<THREE.Mesh | null>(null);
  const impactFlashRef = useRef<THREE.Mesh | null>(null);

  const internalProgressRef = useRef<number>(phase === 'settled' ? 1 : 0);
  const lastDeliveryKeyRef = useRef<string>('');
  const completedFiredRef = useRef<boolean>(false);
  const lookAtVecRef = useRef<THREE.Vector3>(new THREE.Vector3(...CAMERA_PRESETS[cameraAngle].lookAt));
  const desiredCamPosRef = useRef<THREE.Vector3>(new THREE.Vector3(...CAMERA_PRESETS[cameraAngle].pos));
  const desiredLookAtRef = useRef<THREE.Vector3>(new THREE.Vector3(...CAMERA_PRESETS[cameraAngle].lookAt));
  const ballPosVecRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 2, -9));

  const trajectory = useMemo(() => buildDeliveryTrajectory(delivery), [delivery]);
  const outcomeHex = delivery ? OUTCOME_HEX[delivery.outcome] : '#38bdf8';

  const deliveryKey = delivery ? `${delivery.id}:${delivery.index}` : 'none';

  useEffect(() => {
    if (deliveryKey !== lastDeliveryKeyRef.current) {
      lastDeliveryKeyRef.current = deliveryKey;
      completedFiredRef.current = false;
      internalProgressRef.current = phase === 'settled' ? 1 : 0;
    } else if (phase === 'idle') {
      internalProgressRef.current = 0;
      completedFiredRef.current = false;
    } else if (phase === 'bowling' && ballProgress === undefined) {
      internalProgressRef.current = 0;
      completedFiredRef.current = false;
    } else if (phase === 'settled') {
      internalProgressRef.current = 1;
    }
  }, [deliveryKey, phase, ballProgress]);

  useEffect(() => {
    if (reducedMotion) {
      const preset = CAMERA_PRESETS[cameraAngle];
      camera.position.set(...preset.pos);
      lookAtVecRef.current.set(...preset.lookAt);
      camera.lookAt(lookAtVecRef.current);
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.fov = preset.fov;
        camera.updateProjectionMatrix();
      }
    }
  }, [cameraAngle, reducedMotion, camera]);

  // Centralized single useFrame driving ball flight, seam spin, wicket physics & smooth camera
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    if (ballProgress !== undefined) {
      internalProgressRef.current = THREE.MathUtils.clamp(ballProgress, 0, 1);
    } else if (reducedMotion) {
      internalProgressRef.current = phase === 'idle' ? 0 : 1;
    } else if (!isPaused && (phase === 'bowling' || phase === 'impact')) {
      internalProgressRef.current = Math.min(1, internalProgressRef.current + (dt * speed) / 2.2);
      if (internalProgressRef.current >= 1 && !completedFiredRef.current) {
        completedFiredRef.current = true;
        onAnimationComplete?.();
      }
    } else if (phase === 'settled') {
      internalProgressRef.current = 1;
    }

    const p = internalProgressRef.current;

    // Ball releases cleanly from bowling-end release position (p = 0 -> 0.25 bounce -> 0.42 contact -> 0.92 outcome)
    if (trajectory && ballGroupRef.current) {
      if (p < 0.25) {
        samplePolyline(trajectory.preBouncePoints, p / 0.25, ballPosVecRef.current);
      } else if (p < 0.42) {
        samplePolyline(trajectory.postBouncePoints, (p - 0.25) / 0.17, ballPosVecRef.current);
      } else {
        const shotT = Math.min(1, (p - 0.42) / 0.5);
        samplePolyline(trajectory.shotPoints, shotT, ballPosVecRef.current);
      }

      ballGroupRef.current.position.copy(ballPosVecRef.current);

      if (!reducedMotion && !isPaused && p > 0 && p < 0.94) {
        ballGroupRef.current.rotation.x += dt * 24 * speed;
        ballGroupRef.current.rotation.z += dt * 8 * speed;
      }
    }

    if (trajectory && bounceRingRef.current) {
      const bounced = p >= 0.24;
      bounceRingRef.current.visible = bounced;
      if (bounced) {
        const pulse = reducedMotion ? 1 : 1 + Math.sin(p * 18) * 0.09;
        bounceRingRef.current.scale.set(pulse, pulse, 1);
      }
    }

    const isWicketHit = delivery?.outcome === 'wicket' && p >= 0.42 && trajectory !== null;
    const hitAge = isWicketHit ? Math.min(1, (p - 0.42) / 0.35) : 0;

    if (leftBailRef.current && rightBailRef.current && offStumpRef.current) {
      if (isWicketHit && trajectory.isBowledOrHitWicket) {
        leftBailRef.current.position.set(
          -STUMP_SPREAD / 2 - hitAge * 0.45,
          STUMP_HEIGHT + 0.02 + Math.sin(hitAge * Math.PI) * 0.85 - hitAge * 0.58,
          hitAge * 1.45,
        );
        leftBailRef.current.rotation.set(hitAge * 4.5, hitAge * 3.1, Math.PI / 2 + hitAge * 2.8);

        rightBailRef.current.position.set(
          STUMP_SPREAD / 2 + hitAge * 0.38,
          STUMP_HEIGHT + 0.02 + Math.sin(hitAge * Math.PI) * 0.65 - hitAge * 0.62,
          hitAge * 1.15,
        );
        rightBailRef.current.rotation.set(-hitAge * 3.6, hitAge * 2.2, Math.PI / 2 - hitAge * 2.5);

        offStumpRef.current.rotation.x = hitAge * 0.24;
      } else {
        leftBailRef.current.position.set(-STUMP_SPREAD / 2, STUMP_HEIGHT + 0.015, 0);
        leftBailRef.current.rotation.set(0, 0, Math.PI / 2);
        rightBailRef.current.position.set(STUMP_SPREAD / 2, STUMP_HEIGHT + 0.015, 0);
        rightBailRef.current.rotation.set(0, 0, Math.PI / 2);
        offStumpRef.current.rotation.x = 0;
      }
    }

    if (boundaryHighlightRef.current && trajectory) {
      const showBoundary = (delivery?.outcome === '4' || delivery?.outcome === '6') && p >= 0.68;
      boundaryHighlightRef.current.visible = showBoundary;
    }

    if (impactFlashRef.current && trajectory) {
      impactFlashRef.current.visible = p >= 0.42;
    }

    // Smooth camera framing with non-clipping guards & gentle boundary shot follow
    const preset = CAMERA_PRESETS[cameraAngle];
    desiredCamPosRef.current.set(...preset.pos);
    desiredLookAtRef.current.set(...preset.lookAt);

    if (
      cameraAngle === 'broadcast' &&
      trajectory &&
      p > 0.44 &&
      (delivery?.outcome === '4' || delivery?.outcome === '6' || delivery?.outcome === '1' || delivery?.outcome === '2' || delivery?.outcome === '3')
    ) {
      const trackWeight = Math.min(1, (p - 0.44) / 0.45) * (delivery.outcome === '4' || delivery.outcome === '6' ? 0.35 : 0.16);
      desiredLookAtRef.current.lerp(trajectory.landing, trackWeight);
      desiredLookAtRef.current.y = Math.max(0.8, desiredLookAtRef.current.y);
    }

    if (!reducedMotion) {
      const damp = 1 - Math.exp(-5.4 * dt);
      camera.position.lerp(desiredCamPosRef.current, damp);
      camera.position.y = Math.max(1.2, camera.position.y);
      lookAtVecRef.current.lerp(desiredLookAtRef.current, damp);
      camera.lookAt(lookAtVecRef.current);

      if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - preset.fov) > 0.05) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, preset.fov, damp);
        camera.updateProjectionMatrix();
      }
    }
  });

  const isWhiteBall = matchFormat !== 'TEST';
  const ballColor = isWhiteBall ? '#f8fafc' : '#a8143c';
  const seamColor = isWhiteBall ? '#1e293b' : '#f8fafc';

  const preBounceVecs = useMemo(
    () => (trajectory ? trajectory.preBouncePoints.map(toThreePoint) : []),
    [trajectory],
  );
  const postBounceVecs = useMemo(
    () => (trajectory ? trajectory.postBouncePoints.map(toThreePoint) : []),
    [trajectory],
  );
  const shotVecs = useMemo(
    () => (trajectory ? trajectory.shotPoints.map(toThreePoint) : []),
    [trajectory],
  );

  const skyHex = lightingMode === 'day' ? '#1e3a5f' : '#081326';

  return (
    <>
      <color attach="background" args={[skyHex]} />
      <fog attach="fog" args={[skyHex, 68, 148]} />

      <ambientLight intensity={lightingMode === 'day' ? 0.72 : 0.62} color="#e2e8f0" />
      <hemisphereLight
        args={[lightingMode === 'day' ? '#bae6fd' : '#7dd3fc', '#0d261d', lightingMode === 'day' ? 0.68 : 0.55]}
      />
      <directionalLight
        position={[24, 38, -28]}
        intensity={lightingMode === 'day' ? 2.5 : 2.3}
        color={lightingMode === 'day' ? '#fffbeb' : '#f8fafc'}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={8}
        shadow-camera-far={95}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={22}
        shadow-camera-bottom={-22}
      />
      <directionalLight position={[-26, 24, 24]} intensity={0.85} color="#38bdf8" />

      <StadiumEnvironment3D
        matchFormat={matchFormat}
        lightingMode={lightingMode}
        outcome={delivery?.outcome ?? null}
        phase={phase}
        isPaused={isPaused}
        reducedMotion={reducedMotion}
      />

      <CricketBatterOnly3D
        delivery={delivery}
        phase={phase}
        progressRef={internalProgressRef}
        battingTeam={battingTeam}
        matchFormat={matchFormat}
        isPaused={isPaused}
        reducedMotion={reducedMotion}
      />

      {/* Batter-End Interactive Stumps & Bails */}
      <group position={[0, 0, PITCH_HALF_LEN]}>
        <mesh position={[-STUMP_SPREAD, STUMP_HEIGHT / 2, 0]} castShadow>
          <cylinderGeometry args={[0.02, 0.02, STUMP_HEIGHT, 10]} />
          <meshStandardMaterial
            color={delivery?.outcome === 'wicket' && phase !== 'idle' ? '#fca5a5' : '#e5c88e'}
            emissive={delivery?.outcome === 'wicket' && phase !== 'idle' ? '#ef4444' : '#000000'}
            emissiveIntensity={0.45}
            roughness={0.48}
          />
        </mesh>
        <mesh position={[0, STUMP_HEIGHT / 2, 0]} castShadow>
          <cylinderGeometry args={[0.02, 0.02, STUMP_HEIGHT, 10]} />
          <meshStandardMaterial
            color={delivery?.outcome === 'wicket' && phase !== 'idle' ? '#fca5a5' : '#e5c88e'}
            emissive={delivery?.outcome === 'wicket' && phase !== 'idle' ? '#ef4444' : '#000000'}
            emissiveIntensity={0.45}
            roughness={0.48}
          />
        </mesh>
        <mesh ref={offStumpRef} position={[STUMP_SPREAD, STUMP_HEIGHT / 2, 0]} castShadow>
          <cylinderGeometry args={[0.02, 0.02, STUMP_HEIGHT, 10]} />
          <meshStandardMaterial
            color={delivery?.outcome === 'wicket' && phase !== 'idle' ? '#fca5a5' : '#e5c88e'}
            emissive={delivery?.outcome === 'wicket' && phase !== 'idle' ? '#ef4444' : '#000000'}
            emissiveIntensity={0.45}
            roughness={0.48}
          />
        </mesh>

        {/* Bails */}
        <mesh
          ref={leftBailRef}
          position={[-STUMP_SPREAD / 2, STUMP_HEIGHT + 0.015, 0]}
          rotation={[0, 0, Math.PI / 2]}
        >
          <cylinderGeometry args={[0.012, 0.012, STUMP_SPREAD - 0.01, 8]} />
          <meshStandardMaterial
            color="#fbbf24"
            emissive={delivery?.outcome === 'wicket' ? '#ef4444' : '#f59e0b'}
            emissiveIntensity={delivery?.outcome === 'wicket' ? 0.65 : 0.25}
          />
        </mesh>
        <mesh
          ref={rightBailRef}
          position={[STUMP_SPREAD / 2, STUMP_HEIGHT + 0.015, 0]}
          rotation={[0, 0, Math.PI / 2]}
        >
          <cylinderGeometry args={[0.012, 0.012, STUMP_SPREAD - 0.01, 8]} />
          <meshStandardMaterial
            color="#fbbf24"
            emissive={delivery?.outcome === 'wicket' ? '#ef4444' : '#f59e0b'}
            emissiveIntensity={delivery?.outcome === 'wicket' ? 0.65 : 0.25}
          />
        </mesh>
      </group>

      {/* Non-legal Delivery Indicators */}
      {delivery?.outcome === 'wide' && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.032, PITCH_HALF_LEN - 0.55]}>
          <ringGeometry args={[1.0, 1.15, 32]} />
          <meshBasicMaterial color="#a855f7" transparent opacity={0.65} />
        </mesh>
      )}
      {delivery?.outcome === 'no-ball' && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.032, -POPPING_CREASE_Z]}>
          <planeGeometry args={[2.8, 0.22]} />
          <meshBasicMaterial color="#f97316" transparent opacity={0.78} />
        </mesh>
      )}

      {trajectory && (
        <>
          {/* Subtle Bowling-End Ball Release Ring */}
          <mesh
            position={[trajectory.release.x, trajectory.release.y, trajectory.release.z]}
            rotation={[0, 0, 0]}
          >
            <ringGeometry args={[0.14, 0.2, 24]} />
            <meshBasicMaterial color="#7dd3fc" transparent opacity={0.45} side={THREE.DoubleSide} />
          </mesh>

          <Line
            points={preBounceVecs}
            color="#e2e8f0"
            lineWidth={1.6}
            transparent
            opacity={phase === 'idle' ? 0.16 : 0.62}
          />
          <Line
            points={postBounceVecs}
            color="#38bdf8"
            lineWidth={1.9}
            transparent
            opacity={phase === 'idle' ? 0.16 : 0.8}
          />

          {(phase === 'impact' || phase === 'settled') && (
            <Line
              points={shotVecs}
              color={outcomeHex}
              lineWidth={delivery?.outcome === '6' || delivery?.outcome === '4' ? 3 : 2.1}
              transparent
              opacity={0.92}
            />
          )}

          <mesh
            ref={bounceRingRef}
            position={[trajectory.bounce.x, 0.025, trajectory.bounce.z]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <ringGeometry args={[0.16, 0.28, 28]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.85} />
          </mesh>

          <mesh
            ref={impactFlashRef}
            position={[trajectory.contact.x, 0.03, trajectory.contact.z]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <ringGeometry args={[0.18, 0.34, 28]} />
            <meshBasicMaterial color={outcomeHex} transparent opacity={0.78} />
          </mesh>

          <mesh
            ref={boundaryHighlightRef}
            visible={false}
            position={[
              Math.sin(trajectory.boundaryAzimuthRad) * BOUNDARY_RADIUS,
              0.24,
              Math.cos(trajectory.boundaryAzimuthRad) * BOUNDARY_RADIUS,
            ]}
            rotation={[0, trajectory.boundaryAzimuthRad, Math.PI / 2]}
          >
            <cylinderGeometry args={[0.26, 0.26, 15.5, 12]} />
            <meshStandardMaterial
              color={outcomeHex}
              emissive={outcomeHex}
              emissiveIntensity={1.6}
              roughness={0.2}
            />
          </mesh>

          {/* Cricket Ball with Leather & Double Stitched Seam */}
          <group ref={ballGroupRef} position={toThreePoint(trajectory.release)}>
            <mesh castShadow>
              <sphereGeometry args={[BALL_RADIUS, 24, 24]} />
              <meshStandardMaterial color={ballColor} roughness={0.24} metalness={0.18} />
            </mesh>
            <mesh rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[BALL_RADIUS * 1.02, 0.018, 10, 28]} />
              <meshStandardMaterial color={seamColor} roughness={0.55} />
            </mesh>
            <mesh rotation={[0, Math.PI / 2, 0.18]}>
              <torusGeometry args={[BALL_RADIUS * 1.015, 0.009, 8, 28]} />
              <meshStandardMaterial color={seamColor} roughness={0.6} />
            </mesh>
          </group>
        </>
      )}
    </>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class WebGLErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function toFallbackShotEvent(delivery: DemoDeliveryEvent | null): ShotMapEvent[] {
  if (!delivery) return [];
  const t = delivery.trajectory;
  const fallbackOutcome: ShotMapEvent['outcome'] =
    delivery.outcome === 'wicket'
      ? 'W'
      : delivery.outcome === '1' ||
          delivery.outcome === '2' ||
          delivery.outcome === '3' ||
          delivery.outcome === '4' ||
          delivery.outcome === '6'
        ? delivery.outcome
        : '0';

  return [
    {
      id: delivery.id,
      inningsId: delivery.inningsId,
      batterId: 'sim-batter',
      batterName: delivery.strikerName,
      batterHand: delivery.strikerHand,
      bowlerId: 'sim-bowler',
      bowlerName: delivery.bowlerName,
      overNumber: delivery.overNumber,
      ballInOver: delivery.legalBallInOver,
      overBallLabel: delivery.canonicalBallNumber ?? delivery.ballNumber,
      outcome: fallbackOutcome,
      runsOffBat:
        delivery.runsOffBat === 1 ||
        delivery.runsOffBat === 2 ||
        delivery.runsOffBat === 3 ||
        delivery.runsOffBat === 4 ||
        delivery.runsOffBat === 6
          ? delivery.runsOffBat
          : 0,
      extrasRuns: delivery.extras,
      totalDeliveryRuns: delivery.totalDeliveryRuns,
      runs:
        delivery.runsOffBat === 1 ||
        delivery.runsOffBat === 2 ||
        delivery.runsOffBat === 3 ||
        delivery.runsOffBat === 4 ||
        delivery.runsOffBat === 6
          ? delivery.runsOffBat
          : 0,
      shotType: t.shotType,
      zone: t.fieldZone,
      pitchLength: t.bouncePoint.length,
      pitchLine: t.bouncePoint.line,
      pitchCoordinates: t.bouncePoint,
      batContactCoordinates: {
        xNorm: t.contactPoint.xNorm,
        yNorm: t.contactPoint.yNorm,
      },
      shotDirectionDeg: t.shotDirectionDeg,
      landingCoordinates: t.landingPoint,
      distanceRatio: t.distanceRatio,
      dismissalNote: delivery.dismissalType,
      shotDescription: delivery.commentaryText,
      isSimulatedTrajectory: true,
    },
  ];
}

export function CricketPitchScene3D({
  delivery,
  phase,
  speed,
  cameraAngle,
  onAnimationComplete,
  isPaused,
  ballProgress,
  matchFormat,
  battingTeam,
  bowlingTeam: _bowlingTeam,
  lightingMode,
  prefer2DFallback = false,
  height = 480,
}: CricketPitchScene3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isOffscreen, setIsOffscreen] = useState(false);
  const [webGLSupported] = useState<boolean>(() => detectWebGLSupport());
  const reducedMotion = useReducedMotionPreferred();

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsOffscreen(!entry.isIntersecting);
      },
      { threshold: 0.05 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const effectiveLighting: StadiumLightingMode =
    lightingMode ?? (matchFormat === 'TEST' ? 'day' : 'night');

  const fallbackView = (
    <div
      style={{
        height,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        padding: 16,
        borderRadius: 16,
        background: 'linear-gradient(160deg, #0a1426 0%, #050b16 100%)',
        border: '1px solid rgba(56, 189, 248, 0.22)',
      }}
      role="region"
      aria-label="2D Cricket Pitch Fallback Visualization"
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 11,
          fontWeight: 800,
          letterSpacing: '0.07em',
          color: '#7dd3fc',
        }}
      >
        <span>DEMO SIMULATION · 2D PITCH VIEW</span>
        {delivery && !delivery.isLegalDelivery && (
          <span style={{ color: '#e9d5ff' }}>
            ({delivery.outcome.toUpperCase()} · NON-LEGAL DELIVERY)
          </span>
        )}
      </div>
      <ShotMapGraphic
        shots={toFallbackShotEvent(delivery)}
        perspectiveHand={delivery?.strikerHand ?? 'RHB'}
        compact
        selectedShotId={delivery?.id ?? null}
      />
      {delivery && (
        <div style={{ fontSize: 12, color: '#cbd5e1', textAlign: 'center' }}>
          Over {delivery.canonicalBallNumber ?? delivery.ballNumber} · {delivery.trajectory.bouncePoint.length} (
          {delivery.trajectory.bouncePoint.line}) → {delivery.trajectory.shotType}
        </div>
      )}
    </div>
  );

  const effectivePaused = isPaused || isOffscreen;
  const shouldUse2DFallback = prefer2DFallback || !webGLSupported;

  return (
    <div
      ref={containerRef}
      style={{
        position: 'relative',
        width: '100%',
        height: shouldUse2DFallback ? 'auto' : height,
        borderRadius: 18,
        overflow: 'hidden',
        background: '#050b16',
        border: '1px solid rgba(56, 189, 248, 0.28)',
      }}
      aria-label="Interactive 3D Cricket Stadium Delivery Simulation"
    >
      {/* Persistent Data-Integrity & Outcome HUD Badge */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          left: 14,
          right: 14,
          zIndex: 4,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          pointerEvents: 'none',
        }}
      >
        <span
          style={{
            padding: '4px 10px',
            borderRadius: 999,
            fontSize: 10.5,
            fontWeight: 800,
            letterSpacing: '0.08em',
            background: 'rgba(6, 11, 22, 0.84)',
            border: '1px solid rgba(56, 189, 248, 0.36)',
            color: '#7dd3fc',
          }}
        >
          DEMO SIMULATION · DETERMINISTIC VISUAL TRAJECTORY
        </span>

        {delivery && (
          <span
            style={{
              padding: '4px 10px',
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 700,
              background: 'rgba(6, 11, 22, 0.84)',
              border: '1px solid rgba(148, 163, 184, 0.28)',
              color: OUTCOME_HEX[delivery.outcome],
            }}
          >
            {delivery.canonicalBallNumber ?? delivery.ballNumber} · {delivery.outcome.toUpperCase()}
            {!delivery.isLegalDelivery ? ' (EXTRA · NO LEGAL BALL)' : ''}
          </span>
        )}
      </div>

      {shouldUse2DFallback ? (
        fallbackView
      ) : (
        <WebGLErrorBoundary fallback={fallbackView}>
          <Canvas
            shadows
            dpr={[1, 1.75]}
            camera={{
              position: CAMERA_PRESETS[cameraAngle].pos,
              fov: CAMERA_PRESETS[cameraAngle].fov,
              near: 0.2,
              far: 240,
            }}
            gl={{ antialias: true, powerPreference: 'high-performance' }}
          >
            <CricketSceneController
              delivery={delivery}
              phase={phase}
              speed={speed}
              cameraAngle={cameraAngle}
              onAnimationComplete={onAnimationComplete}
              isPaused={effectivePaused}
              ballProgress={ballProgress}
              matchFormat={matchFormat}
              battingTeam={battingTeam}
              lightingMode={effectiveLighting}
              reducedMotion={reducedMotion}
            />
          </Canvas>
        </WebGLErrorBoundary>
      )}
    </div>
  );
}

export default CricketPitchScene3D;
