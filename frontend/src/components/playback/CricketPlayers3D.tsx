import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  BattingHand,
  DemoDeliveryEvent,
  MatchFormat,
  PlaybackPhase,
  Team,
} from '../../types/cricket';
import { STADIUM_DIMENSIONS } from './StadiumEnvironment3D';

export interface PlayerPlacementSpec {
  id: string;
  role: 'striker';
  label: string;
  position: [number, number, number];
  rotationY: number;
}

export interface TeamKitColors {
  primary: string;
  secondary: string;
  accent: string;
  trouser: string;
}

export function resolveTeamKitColors(
  team: Team | undefined,
  matchFormat?: MatchFormat,
  fallbackPrimary = '#1d4ed8',
): TeamKitColors {
  if (matchFormat === 'TEST') {
    return {
      primary: '#f1f5f9',
      secondary: team?.primaryColor ?? '#1e293b',
      accent: team?.accentColor ?? '#38bdf8',
      trouser: '#e2e8f0',
    };
  }
  const primary = team?.primaryColor ?? fallbackPrimary;
  return {
    primary,
    secondary: team?.secondaryColor ?? '#0ea5e9',
    accent: team?.accentColor ?? '#f59e0b',
    trouser: primary,
  };
}

/**
 * Returns the single grounded striker placement at the batting crease (y = 0),
 * aligned relative to the stumps and batting handedness.
 */
export function getActivePlayerPlacements(hand: BattingHand): PlayerPlacementSpec[] {
  const { poppingCreaseZ } = STADIUM_DIMENSIONS;
  // Camera at -Z looking +Z: +X is screen-left (RHB Off-Side), -X is screen-right (RHB Leg-Side).
  const offSign = hand === 'RHB' ? 1 : -1;

  return [
    {
      id: 'striker',
      role: 'striker',
      label: 'Striker',
      position: [-0.46 * offSign, 0, poppingCreaseZ],
      rotationY: hand === 'RHB' ? Math.PI * 0.56 : -Math.PI * 0.56,
    },
  ];
}

interface BatterRefs {
  root: THREE.Group | null;
  torso: THREE.Group | null;
  head: THREE.Group | null;
  leftArm: THREE.Group | null;
  rightArm: THREE.Group | null;
  leftLeg: THREE.Group | null;
  rightLeg: THREE.Group | null;
  batPivot: THREE.Group | null;
}

interface SharedBatterAssets {
  torsoGeo: THREE.CylinderGeometry;
  pelvisGeo: THREE.CylinderGeometry;
  shoulderGeo: THREE.CapsuleGeometry;
  limbUpperGeo: THREE.CapsuleGeometry;
  limbLowerGeo: THREE.CapsuleGeometry;
  shoeGeo: THREE.BoxGeometry;
  padGeo: THREE.BoxGeometry;
  headGeo: THREE.SphereGeometry;
  helmetShellGeo: THREE.SphereGeometry;
  helmetPeakGeo: THREE.BoxGeometry;
  gloveGeo: THREE.BoxGeometry;
  batHandleGeo: THREE.CylinderGeometry;
  batBladeGeo: THREE.BoxGeometry;
  skinMat: THREE.MeshStandardMaterial;
  shoeMat: THREE.MeshStandardMaterial;
  padMat: THREE.MeshStandardMaterial;
  woodMat: THREE.MeshStandardMaterial;
  batGripMat: THREE.MeshStandardMaterial;
  grilleMat: THREE.MeshStandardMaterial;
}

function useSharedBatterAssets(): SharedBatterAssets {
  const assets = useMemo<SharedBatterAssets>(() => {
    return {
      torsoGeo: new THREE.CylinderGeometry(0.185, 0.145, 0.54, 12),
      pelvisGeo: new THREE.CylinderGeometry(0.145, 0.145, 0.16, 12),
      shoulderGeo: new THREE.CapsuleGeometry(0.062, 0.35, 6, 10),
      limbUpperGeo: new THREE.CapsuleGeometry(0.06, 0.28, 6, 10),
      limbLowerGeo: new THREE.CapsuleGeometry(0.05, 0.29, 6, 10),
      shoeGeo: new THREE.BoxGeometry(0.115, 0.08, 0.25),
      padGeo: new THREE.BoxGeometry(0.15, 0.43, 0.15),
      headGeo: new THREE.SphereGeometry(0.118, 14, 14),
      helmetShellGeo: new THREE.SphereGeometry(0.132, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      helmetPeakGeo: new THREE.BoxGeometry(0.165, 0.025, 0.105),
      gloveGeo: new THREE.BoxGeometry(0.082, 0.092, 0.098),
      batHandleGeo: new THREE.CylinderGeometry(0.018, 0.02, 0.3, 10),
      batBladeGeo: new THREE.BoxGeometry(0.112, 0.57, 0.04),
      skinMat: new THREE.MeshStandardMaterial({ color: '#d4a17a', roughness: 0.62 }),
      shoeMat: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 }),
      padMat: new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.48 }),
      woodMat: new THREE.MeshStandardMaterial({ color: '#e6c88c', roughness: 0.52 }),
      batGripMat: new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.58 }),
      grilleMat: new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.68, roughness: 0.32 }),
    };
  }, []);

  useEffect(() => {
    return () => {
      assets.torsoGeo.dispose();
      assets.pelvisGeo.dispose();
      assets.shoulderGeo.dispose();
      assets.limbUpperGeo.dispose();
      assets.limbLowerGeo.dispose();
      assets.shoeGeo.dispose();
      assets.padGeo.dispose();
      assets.headGeo.dispose();
      assets.helmetShellGeo.dispose();
      assets.helmetPeakGeo.dispose();
      assets.gloveGeo.dispose();
      assets.batHandleGeo.dispose();
      assets.batBladeGeo.dispose();
      assets.skinMat.dispose();
      assets.shoeMat.dispose();
      assets.padMat.dispose();
      assets.woodMat.dispose();
      assets.batGripMat.dispose();
      assets.grilleMat.dispose();
    };
  }, [assets]);

  return assets;
}

interface CricketBatterOnlyProps {
  delivery: DemoDeliveryEvent | null;
  phase: PlaybackPhase;
  progressRef: MutableRefObject<number>;
  battingTeam?: Team;
  matchFormat?: MatchFormat;
  isPaused: boolean;
  reducedMotion: boolean;
}

/**
 * Renders strictly ONE stylized 3D batter at the striker's crease (helmet, pads, gloves, bat).
 * No bowler, non-striker, wicketkeeper, or fielders are rendered.
 */
export function CricketBatterOnly3D({
  delivery,
  phase,
  progressRef,
  battingTeam,
  matchFormat,
  isPaused,
  reducedMotion,
}: CricketBatterOnlyProps) {
  const assets = useSharedBatterAssets();
  const hand: BattingHand = delivery?.strikerHand ?? 'RHB';
  const [strikerBase] = useMemo(() => getActivePlayerPlacements(hand), [hand]);
  const batKit = useMemo(
    () => resolveTeamKitColors(battingTeam, matchFormat, '#047857'),
    [battingTeam, matchFormat],
  );

  const materials = useMemo(() => {
    return {
      jersey: new THREE.MeshStandardMaterial({ color: batKit.primary, roughness: 0.64 }),
      trouser: new THREE.MeshStandardMaterial({ color: batKit.trouser, roughness: 0.72 }),
      accent: new THREE.MeshStandardMaterial({ color: batKit.accent, roughness: 0.48 }),
    };
  }, [batKit]);

  useEffect(() => {
    return () => {
      materials.jersey.dispose();
      materials.trouser.dispose();
      materials.accent.dispose();
    };
  }, [materials]);

  const refs = useRef<BatterRefs>({
    root: null,
    torso: null,
    head: null,
    leftArm: null,
    rightArm: null,
    leftLeg: null,
    rightLeg: null,
    batPivot: null,
  });

  useFrame((state) => {
    const { root, torso, head, leftArm, rightArm, leftLeg, rightLeg, batPivot } = refs.current;
    if (!root || !torso || !head || !leftArm || !rightArm || !leftLeg || !rightLeg || !batPivot) {
      return;
    }

    const p = reducedMotion ? (phase === 'idle' ? 0 : 1) : progressRef.current;
    const outcome = delivery?.outcome ?? 'dot';
    const shotType = delivery?.trajectory.shotType ?? 'Forward Defense';
    const offSign = hand === 'RHB' ? 1 : -1;

    // Grounded cleanly at striker's crease; small stride adjustments without running down pitch
    root.position.set(strikerBase.position[0], 0, strikerBase.position[2]);
    root.rotation.y = strikerBase.rotationY;

    const isLeaveOrWide =
      outcome === 'wide' || shotType === 'Leave / Miss';
    const isAttackingShot =
      outcome === '1' ||
      outcome === '2' ||
      outcome === '3' ||
      outcome === '4' ||
      outcome === '6' ||
      outcome === 'no-ball';

    if (phase === 'idle' || p < 0.08) {
      // Subtle athletic waiting stance & tap when playing; completely still when reducedMotion or paused
      const idleTap =
        !reducedMotion && !isPaused ? Math.sin(state.clock.elapsedTime * 3.1) * 0.035 : 0;
      torso.rotation.set(0.24 + idleTap * 0.35, 0, 0);
      head.rotation.set(-0.1, 0.28 * offSign, 0);
      leftLeg.rotation.x = -0.14;
      rightLeg.rotation.x = 0.14;
      leftArm.rotation.set(-0.52, 0, -0.1);
      rightArm.rotation.set(-0.52, 0, 0.1);
      batPivot.rotation.set(0.28 + idleTap, 0, 0.06 * offSign);
      return;
    }

    if (p < 0.3) {
      // Incoming ball tracking: head & upper body track the ball off the pitch, small backlift
      const trackT = (p - 0.08) / 0.22;
      torso.rotation.set(0.25 - trackT * 0.05, -0.06 * offSign * trackT, 0);
      head.rotation.set(-0.12 + trackT * 0.08, 0.35 * offSign, 0);
      leftLeg.rotation.x = -0.16 - trackT * 0.08;
      rightLeg.rotation.x = 0.14;
      leftArm.rotation.set(-0.55 - trackT * 0.38, 0, -0.12);
      rightArm.rotation.set(-0.55 - trackT * 0.38, 0, 0.12);
      batPivot.rotation.set(0.3 - trackT * 0.18, 0, 0.08 * offSign);
      return;
    }

    if (p < 0.56) {
      // Contact & stroke execution strictly keyed to delivery outcome
      const sw = (p - 0.3) / 0.26;
      if (isLeaveOrWide) {
        // Watches wide/outside-off ball go cleanly past with bat tucked inside
        const tuck = Math.sin(sw * Math.PI);
        torso.rotation.set(0.22, 0.15 * offSign * tuck, 0);
        head.rotation.set(-0.05, 0.48 * offSign, 0);
        leftArm.rotation.set(-0.78 - tuck * 0.2, 0, -0.18);
        rightArm.rotation.set(-0.78 - tuck * 0.2, 0, 0.18);
        batPivot.rotation.set(0.1 + tuck * 0.15, 0, 0.35 * offSign);
      } else if (outcome === 'wicket') {
        // Beaten on bowled/LBW or edged; subtle recoil
        const missT = Math.min(1, sw);
        torso.rotation.set(0.2 + missT * 0.14, 0, 0);
        head.rotation.set(0.12 * missT, 0.22 * offSign, 0);
        leftArm.rotation.set(-0.68, 0, -0.18);
        rightArm.rotation.set(-0.68, 0, 0.18);
        batPivot.rotation.set(0.28, 0, 0.22 * offSign);
      } else if (outcome === 'dot' || outcome === 'leg-bye') {
        // Controlled forward defensive press
        const press = Math.sin(sw * Math.PI);
        torso.rotation.set(0.28 + press * 0.15, 0, 0);
        head.rotation.set(0.06, 0.25 * offSign, 0);
        leftLeg.rotation.x = -0.22 - press * 0.22;
        rightLeg.rotation.x = 0.16;
        leftArm.rotation.set(-0.6 - press * 0.42, 0, -0.08);
        rightArm.rotation.set(-0.6 - press * 0.42, 0, 0.08);
        batPivot.rotation.set(0.32 - press * 0.25, 0, 0);
      } else if (outcome === '6') {
        // Full lofted swing with high arc follow-through
        const swing = sw < 0.42 ? -0.4 - (sw / 0.42) * 0.55 : -0.95 + ((sw - 0.42) / 0.58) * 1.95;
        torso.rotation.set(0.22 - sw * 0.34, sw * 0.22 * offSign, 0);
        head.rotation.set(-0.18 * sw, 0.3 * offSign, 0);
        leftLeg.rotation.x = -0.24 - sw * 0.12;
        rightLeg.rotation.x = 0.18;
        leftArm.rotation.set(swing, 0, 0.2 * offSign);
        rightArm.rotation.set(swing, 0, 0.2 * offSign);
        batPivot.rotation.set(0.35 + sw * 1.15, 0, -0.4 * offSign);
      } else if (isAttackingShot) {
        // Balanced attacking drive / cut / pull cleanly through p = 0.42 contact
        const drive = Math.min(1, Math.max(0, (sw - 0.18) / 0.65));
        torso.rotation.set(0.26 - drive * 0.12, drive * 0.16 * offSign, 0);
        head.rotation.set(-0.04, 0.32 * offSign, 0);
        leftLeg.rotation.x = -0.22 - drive * 0.18;
        rightLeg.rotation.x = 0.16;
        leftArm.rotation.set(-0.75 + drive * 1.32, 0, 0.16 * offSign);
        rightArm.rotation.set(-0.75 + drive * 1.32, 0, 0.16 * offSign);
        batPivot.rotation.set(0.35 + drive * 0.78, 0, -0.2 * offSign);
      }
      return;
    }

    // Outcome settled reaction / held follow-through (p >= 0.56)
    if (outcome === 'wicket') {
      torso.rotation.set(0.32, 0, 0);
      head.rotation.set(0.25, 0.12 * offSign, 0);
      leftArm.rotation.set(-0.32, 0, -0.15);
      rightArm.rotation.set(-0.32, 0, 0.15);
      batPivot.rotation.set(0.45, 0, 0.12 * offSign);
    } else if (outcome === '6' || outcome === '4' || isAttackingShot) {
      // Poised follow-through watching the ball travel into the field/boundary
      torso.rotation.set(outcome === '6' ? -0.06 : 0.12, 0.18 * offSign, 0);
      head.rotation.set(outcome === '6' ? -0.22 : -0.05, 0.36 * offSign, 0);
      leftArm.rotation.set(outcome === '6' ? 0.75 : 0.42, 0, 0.14 * offSign);
      rightArm.rotation.set(outcome === '6' ? 0.75 : 0.42, 0, 0.14 * offSign);
      batPivot.rotation.set(outcome === '6' ? 1.25 : 0.85, 0, -0.22 * offSign);
    } else {
      // Calm defensive/leave completion
      torso.rotation.set(0.22, 0, 0);
      head.rotation.set(-0.06, 0.3 * offSign, 0);
      leftArm.rotation.set(-0.55, 0, -0.1);
      rightArm.rotation.set(-0.55, 0, 0.1);
      batPivot.rotation.set(0.28, 0, 0.06 * offSign);
    }
  });

  const handSign = hand === 'LHB' ? -1 : 1;

  return (
    <group
      ref={(node) => {
        refs.current.root = node;
      }}
      name="matchmate-striker-batter"
      position={strikerBase.position}
      rotation={[0, strikerBase.rotationY, 0]}
    >
      {/* Left Leg + Batting Pad + Shoe (grounded so shoe sole touches y = 0) */}
      <group
        ref={(node) => {
          refs.current.leftLeg = node;
        }}
        position={[-0.1, 0.88, 0]}
      >
        <mesh geometry={assets.limbUpperGeo} material={materials.trouser} position={[0, -0.2, 0]} castShadow />
        <mesh geometry={assets.limbLowerGeo} material={materials.trouser} position={[0, -0.56, 0]} castShadow />
        <mesh geometry={assets.padGeo} material={assets.padMat} position={[0, -0.54, 0.032]} castShadow />
        <mesh geometry={assets.shoeGeo} material={assets.shoeMat} position={[0, -0.84, 0.05]} castShadow />
      </group>

      {/* Right Leg + Batting Pad + Shoe */}
      <group
        ref={(node) => {
          refs.current.rightLeg = node;
        }}
        position={[0.1, 0.88, 0]}
      >
        <mesh geometry={assets.limbUpperGeo} material={materials.trouser} position={[0, -0.2, 0]} castShadow />
        <mesh geometry={assets.limbLowerGeo} material={materials.trouser} position={[0, -0.56, 0]} castShadow />
        <mesh geometry={assets.padGeo} material={assets.padMat} position={[0, -0.54, 0.032]} castShadow />
        <mesh geometry={assets.shoeGeo} material={assets.shoeMat} position={[0, -0.84, 0.05]} castShadow />
      </group>

      {/* Pelvis, Torso, Helmet, Gloves & Willow Cricket Bat */}
      <group
        ref={(node) => {
          refs.current.torso = node;
        }}
        position={[0, 0.88, 0]}
      >
        <mesh geometry={assets.pelvisGeo} material={materials.trouser} position={[0, 0.06, 0]} castShadow />
        <mesh geometry={assets.torsoGeo} material={materials.jersey} position={[0, 0.36, 0]} castShadow />
        <mesh
          geometry={assets.shoulderGeo}
          material={materials.accent}
          position={[0, 0.58, 0]}
          rotation={[0, 0, Math.PI / 2]}
        />

        {/* Helmeted Head */}
        <group
          ref={(node) => {
            refs.current.head = node;
          }}
          position={[0, 0.72, 0]}
        >
          <mesh geometry={assets.headGeo} material={assets.skinMat} position={[0, 0.08, 0]} castShadow />
          <group position={[0, 0.095, 0]}>
            <mesh geometry={assets.helmetShellGeo} material={materials.jersey} castShadow />
            <mesh geometry={assets.helmetPeakGeo} material={materials.accent} position={[0, 0.02, 0.112]} />
            <mesh geometry={assets.helmetPeakGeo} material={assets.grilleMat} position={[0, -0.042, 0.112]} />
          </group>
        </group>

        {/* Left Arm + Batting Glove */}
        <group
          ref={(node) => {
            refs.current.leftArm = node;
          }}
          position={[-0.225, 0.56, 0]}
        >
          <mesh geometry={assets.limbUpperGeo} material={materials.jersey} position={[0, -0.17, 0]} castShadow />
          <mesh geometry={assets.limbLowerGeo} material={assets.skinMat} position={[0, -0.45, 0.04]} castShadow />
          <mesh geometry={assets.gloveGeo} material={assets.padMat} position={[0, -0.62, 0.06]} castShadow />
        </group>

        {/* Right Arm + Batting Glove + Cricket Bat */}
        <group
          ref={(node) => {
            refs.current.rightArm = node;
          }}
          position={[0.225, 0.56, 0]}
        >
          <mesh geometry={assets.limbUpperGeo} material={materials.jersey} position={[0, -0.17, 0]} castShadow />
          <mesh geometry={assets.limbLowerGeo} material={assets.skinMat} position={[0, -0.45, 0.04]} castShadow />
          <mesh geometry={assets.gloveGeo} material={assets.padMat} position={[0, -0.62, 0.06]} castShadow />
          <group
            ref={(node) => {
              refs.current.batPivot = node;
            }}
            position={[-0.08 * handSign, -0.62, 0.09]}
            rotation={[0.32, 0, 0.06 * handSign]}
          >
            <mesh geometry={assets.batHandleGeo} material={assets.batGripMat} position={[0, -0.1, 0]} />
            <mesh geometry={assets.batBladeGeo} material={assets.woodMat} position={[0, -0.52, 0]} castShadow />
          </group>
        </group>
      </group>
    </group>
  );
}
