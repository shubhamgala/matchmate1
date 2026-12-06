import { useEffect, useMemo, useRef } from 'react';
import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { MatchFormat, PlaybackPhase } from '../../types/cricket';

export type StadiumLightingMode = 'night' | 'day';

export const STADIUM_DIMENSIONS = {
  pitchHalfLen: 10.06,
  poppingCreaseZ: 8.84,
  pitchHalfWidth: 1.525,
  boundaryRadius: 58,
  innerCircleRadius: 26,
  stumpHeight: 0.711,
  stumpSpread: 0.114,
} as const;

function createTurfTexture(lighting: StadiumLightingMode, isTest: boolean): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const baseDark =
    lighting === 'day'
      ? isTest
        ? '#1b5e3a'
        : '#185434'
      : isTest
        ? '#114434'
        : '#0d362b';
  const bandLight =
    lighting === 'day'
      ? isTest
        ? '#237247'
        : '#1f6840'
      : isTest
        ? '#165340'
        : '#124637';

  ctx.fillStyle = baseDark;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle broadcast pitch-mowing strips + radial mowing rings
  const stripeCount = 16;
  const stripeW = 512 / stripeCount;
  for (let i = 0; i < stripeCount; i += 2) {
    ctx.fillStyle = bandLight;
    ctx.globalAlpha = 0.42;
    ctx.fillRect(i * stripeW, 0, stripeW, 512);
  }

  ctx.globalAlpha = 0.25;
  for (let r = 42; r <= 248; r += 34) {
    ctx.strokeStyle = r % 68 === 0 ? bandLight : baseDark;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Fine deterministic grass micro-speckles (zero random flickering)
  ctx.globalAlpha = 0.08;
  for (let i = 0; i < 1800; i += 1) {
    const x = (i * 197) % 512;
    const y = (i * 313) % 512;
    ctx.fillStyle = i % 2 === 0 ? '#a7f3d0' : '#052e16';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPitchSoilTexture(lighting: StadiumLightingMode): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = lighting === 'day' ? '#b8a27c' : '#948162';
  ctx.fillRect(0, 0, 256, 512);

  // Worn central strip + footmark scuffs around popping creases
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, 'rgba(60, 48, 30, 0.08)');
  grad.addColorStop(0.5, 'rgba(218, 198, 158, 0.22)');
  grad.addColorStop(1, 'rgba(60, 48, 30, 0.08)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  ctx.fillStyle = 'rgba(72, 57, 38, 0.28)';
  ctx.beginPath();
  ctx.ellipse(92, 68, 22, 34, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(164, 444, 22, 34, -0.15, 0, Math.PI * 2);
  ctx.fill();

  // Subtle surface grain
  ctx.fillStyle = 'rgba(255, 245, 220, 0.09)';
  for (let i = 0; i < 650; i += 1) {
    const x = (i * 89) % 256;
    const y = (i * 179) % 512;
    ctx.fillRect(x, y, 2, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSponsorPerimeterTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const panels = [
    { label: 'MATCHMATE', bg: '#0c1b36', fg: '#38bdf8' },
    { label: 'WORTH-IT RADAR', bg: '#092230', fg: '#2dd4bf' },
    { label: 'AI PLAYBOOK', bg: '#151936', fg: '#e2e8f0' },
    { label: 'CRICKET INTEL', bg: '#19142b', fg: '#fbbf24' },
  ];

  const pw = 1024 / panels.length;
  panels.forEach((p, idx) => {
    ctx.fillStyle = p.bg;
    ctx.fillRect(idx * pw, 0, pw, 96);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(idx * pw + 2, 2, pw - 4, 92);
    ctx.fillStyle = p.fg;
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.label, idx * pw + pw / 2, 48);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.needsUpdate = true;
  return tex;
}

interface CrowdInstancesProps {
  outcome: string | null;
  phase: PlaybackPhase;
  isPaused: boolean;
  reducedMotion: boolean;
}

function InstancedStadiumCrowd({
  outcome,
  phase,
  isPaused,
  reducedMotion,
}: CrowdInstancesProps) {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const crowdCount = 720;

  const seats = useMemo(() => {
    const items: { x: number; y: number; z: number; rotY: number; phaseOffset: number; color: THREE.Color }[] = [];
    const palette = ['#38bdf8', '#e2e8f0', '#14b8a6', '#f59e0b', '#64748b', '#93c5fd'];

    for (let i = 0; i < crowdCount; i += 1) {
      const tier = i % 3;
      const ringRadius = tier === 0 ? 69.5 : tier === 1 ? 74.5 : 80.5;
      const baseHeight = tier === 0 ? 1.9 : tier === 1 ? 5.1 : 9.4;
      const angle = ((i / crowdCount) * Math.PI * 2) + tier * 0.04;
      // Leave small sightscreen gap directly behind bowler camera (-Z)
      if (Math.abs(Math.sin(angle)) < 0.1 && Math.cos(angle) < -0.95) {
        // Shift behind camera into upper tier smoothly
      }
      items.push({
        x: Math.sin(angle) * ringRadius,
        y: baseHeight + ((i * 7) % 3) * 0.25,
        z: Math.cos(angle) * ringRadius,
        rotY: angle + Math.PI,
        phaseOffset: (i * 0.37) % (Math.PI * 2),
        color: new THREE.Color(palette[i % palette.length]),
      });
    }
    return items;
  }, []);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    seats.forEach((s, idx) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      mesh.setColorAt(idx, s.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [seats, dummy]);

  const timeRef = useRef<number>(0);

  useFrame((_, rawDelta) => {
    const mesh = meshRef.current;
    if (!mesh || reducedMotion || isPaused) return;
    const isBigMoment =
      (outcome === '4' || outcome === '6' || outcome === 'wicket') &&
      (phase === 'impact' || phase === 'settled');

    if (!isBigMoment) return;

    timeRef.current += Math.min(rawDelta, 0.05) * 6;
    for (let i = 0; i < crowdCount; i += 2) {
      const s = seats[i];
      const bob = Math.abs(Math.sin(timeRef.current + s.phaseOffset)) * 0.38;
      dummy.position.set(s.x, s.y + bob, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(1, 1.08, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, crowdCount]}>
      <capsuleGeometry args={[0.28, 0.55, 4, 6]} />
      <meshStandardMaterial roughness={0.75} metalness={0.05} />
    </instancedMesh>
  );
}

interface StadiumEnvironment3DProps {
  matchFormat?: MatchFormat;
  lightingMode: StadiumLightingMode;
  outcome: string | null;
  phase: PlaybackPhase;
  isPaused: boolean;
  reducedMotion: boolean;
}

export function StadiumEnvironment3D({
  matchFormat,
  lightingMode,
  outcome,
  phase,
  isPaused,
  reducedMotion,
}: StadiumEnvironment3DProps) {
  const {
    pitchHalfLen,
    poppingCreaseZ,
    pitchHalfWidth,
    boundaryRadius,
    innerCircleRadius,
    stumpHeight,
    stumpSpread,
  } = STADIUM_DIMENSIONS;

  const isTest = matchFormat === 'TEST';
  const turfTexture = useMemo(() => createTurfTexture(lightingMode, isTest), [lightingMode, isTest]);
  const pitchTexture = useMemo(() => createPitchSoilTexture(lightingMode), [lightingMode]);
  const sponsorTexture = useMemo(() => createSponsorPerimeterTexture(), []);

  useEffect(() => () => turfTexture?.dispose(), [turfTexture]);
  useEffect(() => () => pitchTexture?.dispose(), [pitchTexture]);
  useEffect(() => () => sponsorTexture?.dispose(), [sponsorTexture]);

  const ropeSegments = useMemo(() => {
    const segCount = 24;
    return Array.from({ length: segCount }, (_, idx) => {
      const startAngle = (idx / segCount) * Math.PI * 2;
      const midAngle = ((idx + 0.5) / segCount) * Math.PI * 2;
      const segLen = ((Math.PI * 2 * boundaryRadius) / segCount) * 0.96;
      return {
        key: idx,
        x: Math.sin(midAngle) * boundaryRadius,
        z: Math.cos(midAngle) * boundaryRadius,
        rotY: startAngle + Math.PI / segCount,
        segLen,
      };
    });
  }, [boundaryRadius]);

  const innerRingPoints = useMemo(() => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 72; i += 1) {
      const a = (i / 72) * Math.PI * 2;
      pts.push([Math.sin(a) * innerCircleRadius, 0.03, Math.cos(a) * innerCircleRadius]);
    }
    return pts;
  }, [innerCircleRadius]);

  const floodlightTowers = useMemo(() => {
    return [38, 142, 218, 322].map((deg, idx) => {
      const rad = (deg * Math.PI) / 180;
      const r = 78;
      return {
        key: idx,
        x: Math.sin(rad) * r,
        z: Math.cos(rad) * r,
        rotY: rad + Math.PI,
      };
    });
  }, []);

  const roofRibs = useMemo(() => {
    return Array.from({ length: 16 }, (_, idx) => {
      const a = (idx / 16) * Math.PI * 2;
      return {
        key: idx,
        x: Math.sin(a) * 85,
        z: Math.cos(a) * 85,
        rotY: a,
      };
    });
  }, []);

  const sightScreenColor = matchFormat === 'TEST' ? '#f1f5f9' : '#111827';

  return (
    <group>
      {/* Procedural Outfield Turf */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <circleGeometry args={[boundaryRadius + 5, 72]} />
        <meshStandardMaterial
          map={turfTexture ?? undefined}
          color={turfTexture ? '#ffffff' : '#0f3d32'}
          roughness={0.88}
          metalness={0.03}
        />
      </mesh>

      {/* Perimeter Apron */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]}>
        <ringGeometry args={[boundaryRadius + 4.5, 88, 64]} />
        <meshStandardMaterial color={lightingMode === 'day' ? '#1e293b' : '#09111f'} roughness={0.94} />
      </mesh>

      {/* Stadium LED Advertising Perimeter Hoarding */}
      <mesh position={[0, 0.72, 0]}>
        <cylinderGeometry args={[boundaryRadius + 4.2, boundaryRadius + 4.2, 1.35, 64, 1, true]} />
        <meshStandardMaterial
          map={sponsorTexture ?? undefined}
          side={THREE.BackSide}
          emissive="#1e3a8a"
          emissiveIntensity={lightingMode === 'night' ? 0.35 : 0.08}
          roughness={0.5}
        />
      </mesh>

      {/* Multi-Tier Stadium Bowl Seating */}
      <mesh position={[0, 3.4, 0]}>
        <cylinderGeometry args={[76, 66, 6.2, 56, 1, true]} />
        <meshStandardMaterial
          color={lightingMode === 'day' ? '#1e293b' : '#0d172a'}
          side={THREE.BackSide}
          roughness={0.85}
        />
      </mesh>
      <mesh position={[0, 8.6, 0]}>
        <cylinderGeometry args={[86, 76, 5.5, 56, 1, true]} />
        <meshStandardMaterial
          color={lightingMode === 'day' ? '#273549' : '#13213b'}
          side={THREE.BackSide}
          roughness={0.85}
        />
      </mesh>

      {/* Roof Structural Canopy Rim & Supports */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 14.5, 0]}>
        <torusGeometry args={[83, 1.25, 10, 64]} />
        <meshStandardMaterial color="#1e293b" metalness={0.35} roughness={0.5} />
      </mesh>
      {roofRibs.map((rib) => (
        <mesh key={rib.key} position={[rib.x, 7.6, rib.z]} rotation={[0, rib.rotY, 0]}>
          <boxGeometry args={[0.5, 14.2, 1.2]} />
          <meshStandardMaterial color="#1e293b" metalness={0.4} roughness={0.5} />
        </mesh>
      ))}

      {/* Bowler-End Sightscreen (+Z / -Z ends for realistic broadcast contrast) */}
      <mesh position={[0, 3.6, -63]}>
        <boxGeometry args={[14, 6.2, 0.45]} />
        <meshStandardMaterial color={sightScreenColor} roughness={0.7} />
      </mesh>
      <mesh position={[0, 3.6, 63]}>
        <boxGeometry args={[14, 6.2, 0.45]} />
        <meshStandardMaterial color={sightScreenColor} roughness={0.7} />
      </mesh>

      {/* 4 Stadium Floodlight Towers */}
      {floodlightTowers.map((tower) => (
        <group key={tower.key} position={[tower.x, 0, tower.z]} rotation={[0, tower.rotY, 0]}>
          <mesh position={[0, 15.5, 0]}>
            <cylinderGeometry args={[0.4, 0.65, 31, 8]} />
            <meshStandardMaterial color="#1e293b" metalness={0.55} roughness={0.45} />
          </mesh>
          <mesh position={[0, 31.2, 0]}>
            <boxGeometry args={[6.2, 2.5, 0.55]} />
            <meshStandardMaterial
              color="#f8fafc"
              emissive={lightingMode === 'night' ? '#bae6fd' : '#e2e8f0'}
              emissiveIntensity={lightingMode === 'night' ? 1.35 : 0.2}
              roughness={0.2}
            />
          </mesh>
        </group>
      ))}

      {/* Instanced Animated Stadium Crowd */}
      <InstancedStadiumCrowd
        outcome={outcome}
        phase={phase}
        isPaused={isPaused}
        reducedMotion={reducedMotion}
      />

      {/* 30-Yard Inner Fielding Circle */}
      <Line
        points={innerRingPoints}
        color="#e2e8f0"
        lineWidth={1.1}
        transparent
        opacity={0.42}
        dashed
        dashSize={1.4}
        gapSize={1.1}
      />

      {/* Boundary Rope Segments */}
      {ropeSegments.map((seg) => (
        <mesh
          key={seg.key}
          position={[seg.x, 0.13, seg.z]}
          rotation={[0, seg.rotY + Math.PI / 2, Math.PI / 2]}
        >
          <cylinderGeometry args={[0.15, 0.15, seg.segLen, 8]} />
          <meshStandardMaterial color="#1e293b" roughness={0.55} />
        </mesh>
      ))}

      {/* Central 22-Yard Pitch Strip with Soil/Grass Wear Texture */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]} receiveShadow>
        <planeGeometry args={[pitchHalfWidth * 2, pitchHalfLen * 2 + 3.4]} />
        <meshStandardMaterial
          map={pitchTexture ?? undefined}
          color={pitchTexture ? '#ffffff' : '#948162'}
          roughness={0.92}
          metalness={0.02}
        />
      </mesh>

      {/* Clean Pitch Length Crease Surface (kept free of distracting analytics bars) */}

      {/* Crisp White Creases (Popping, Bowling, Return & Wide Guidelines) */}
      {[1, -1].map((endSign) => (
        <group key={`crease-${endSign}`}>
          <Line
            points={[
              [-1.83, 0.022, endSign * poppingCreaseZ],
              [1.83, 0.022, endSign * poppingCreaseZ],
            ]}
            color="#ffffff"
            lineWidth={1.8}
          />
          <Line
            points={[
              [-1.32, 0.022, endSign * pitchHalfLen],
              [1.32, 0.022, endSign * pitchHalfLen],
            ]}
            color="#ffffff"
            lineWidth={1.5}
          />
          {[-1.32, 1.32].map((rx) => (
            <Line
              key={rx}
              points={[
                [rx, 0.022, endSign * poppingCreaseZ],
                [rx, 0.022, endSign * (pitchHalfLen + 1.22)],
              ]}
              color="#ffffff"
              lineWidth={1.4}
            />
          ))}
          {[-0.89, 0.89].map((wx) => (
            <Line
              key={`wide-${wx}`}
              points={[
                [wx, 0.022, endSign * poppingCreaseZ],
                [wx, 0.022, endSign * pitchHalfLen],
              ]}
              color="#e2e8f0"
              lineWidth={1}
            />
          ))}
        </group>
      ))}

      {/* Bowler-End Stumps & Bails */}
      <group position={[0, 0, -pitchHalfLen]}>
        {[-stumpSpread, 0, stumpSpread].map((sx) => (
          <mesh key={sx} position={[sx, stumpHeight / 2, 0]} castShadow>
            <cylinderGeometry args={[0.02, 0.02, stumpHeight, 10]} />
            <meshStandardMaterial color="#e5c88e" roughness={0.5} />
          </mesh>
        ))}
        <mesh position={[-stumpSpread / 2, stumpHeight + 0.015, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.012, 0.012, stumpSpread - 0.01, 8]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.4} />
        </mesh>
        <mesh position={[stumpSpread / 2, stumpHeight + 0.015, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.012, 0.012, stumpSpread - 0.01, 8]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
}
