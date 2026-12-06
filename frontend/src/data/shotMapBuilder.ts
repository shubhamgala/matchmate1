import type {
  BatterInnings,
  BattingHand,
  BowlerSpell,
  FieldZone,
  InningsDetail,
  MatchFormat,
  PitchLengthZone,
  PitchLineZone,
  Point2D,
  ShotMapEvent,
  ShotOutcomeType,
  ShotType,
} from '../types/cricket';

const RHB_ZONE_ANGLES: Record<FieldZone, number> = {
  Straight: 0,
  'Long-Off': 24,
  Cover: 62,
  Point: 96,
  'Third Man': 140,
  'Fine Leg': 220,
  'Square Leg': 264,
  'Mid-Wicket': 298,
  'Long-On': 336,
};

export function getZoneAngleDeg(zone: FieldZone, hand: BattingHand): number {
  const rhbDeg = RHB_ZONE_ANGLES[zone];
  if (hand === 'RHB') return rhbDeg;
  return (360 - rhbDeg) % 360;
}

/**
 * Normalized batter crease origin relative to stadium center (0, 0) where boundary radius = 1.0.
 * Positive Y points downward toward the batter end; negative Y points upward toward the bowler end.
 */
export const BATTER_CREASE_Y_NORM = 0.16;

export function getBatContactNorm(hand: BattingHand): Point2D {
  return {
    xNorm: hand === 'RHB' ? -0.014 : 0.014,
    yNorm: BATTER_CREASE_Y_NORM,
  };
}

/**
 * Computes exact ray-to-boundary-circle distance from (ox, oy) along (dx, dy)
 * for a unit boundary circle (R = 1.0) centered at (0, 0).
 */
function rayDistanceToUnitBoundary(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
): number {
  const b = ox * dx + oy * dy;
  const c = ox * ox + oy * oy - 1.0;
  return -b + Math.sqrt(Math.max(0, b * b - c));
}

interface ShotTemplate {
  shotType: ShotType;
  zone: FieldZone;
  pitchLength: PitchLengthZone;
  pitchLine: PitchLineZone;
  description: string;
}

const SIX_TEMPLATES: ShotTemplate[] = [
  { shotType: 'Lofted Shot', zone: 'Long-On', pitchLength: 'Full', pitchLine: 'Middle', description: 'Lofted cleanly straight over long-on' },
  { shotType: 'Pull Shot', zone: 'Mid-Wicket', pitchLength: 'Short', pitchLine: 'Middle', description: 'Swung with authority over deep mid-wicket' },
  { shotType: 'Lofted Shot', zone: 'Long-Off', pitchLength: 'Full', pitchLine: 'Off Stump', description: 'Clean extension launching over long-off' },
  { shotType: 'Hook Shot', zone: 'Fine Leg', pitchLength: 'Short', pitchLine: 'Leg Side', description: 'Controlled hook sailing over deep fine leg' },
  { shotType: 'Sweep', zone: 'Square Leg', pitchLength: 'Full', pitchLine: 'Leg Side', description: 'Slog-swept high over deep square leg' },
];

const FOUR_TEMPLATES: ShotTemplate[] = [
  { shotType: 'Cover Drive', zone: 'Cover', pitchLength: 'Full', pitchLine: 'Outside Off', description: 'Crisp drive threaded through extra cover to the rope' },
  { shotType: 'Straight Drive', zone: 'Straight', pitchLength: 'Full', pitchLine: 'Off Stump', description: 'Classical straight drive past the non-striker' },
  { shotType: 'Cut Shot', zone: 'Point', pitchLength: 'Short', pitchLine: 'Outside Off', description: 'Rocked back and cut fiercely past backward point' },
  { shotType: 'Pull Shot', zone: 'Mid-Wicket', pitchLength: 'Short', pitchLine: 'Middle', description: 'Front-foot pull racing across the mid-wicket turf' },
  { shotType: 'Flick', zone: 'Square Leg', pitchLength: 'Good Length', pitchLine: 'Leg Side', description: 'Wristy flick dispatched behind square leg' },
  { shotType: 'On Drive', zone: 'Long-On', pitchLength: 'Full', pitchLine: 'Middle', description: 'Timed on-drive beating mid-on to the boundary' },
  { shotType: 'Leg Glance', zone: 'Fine Leg', pitchLength: 'Good Length', pitchLine: 'Leg Side', description: 'Fine tickle racing past short fine leg' },
];

const ROTATION_TEMPLATES: ShotTemplate[] = [
  { shotType: 'Cover Drive', zone: 'Cover', pitchLength: 'Good Length', pitchLine: 'Outside Off', description: 'Pushed into the cover gap for brisk running' },
  { shotType: 'On Drive', zone: 'Long-On', pitchLength: 'Full', pitchLine: 'Middle', description: 'Eased down the ground toward long-on' },
  { shotType: 'Cut Shot', zone: 'Third Man', pitchLength: 'Good Length', pitchLine: 'Outside Off', description: 'Guided with soft hands down to deep third' },
  { shotType: 'Flick', zone: 'Mid-Wicket', pitchLength: 'Good Length', pitchLine: 'Middle', description: 'Tucked off the hips through mid-wicket' },
  { shotType: 'Leg Glance', zone: 'Fine Leg', pitchLength: 'Full', pitchLine: 'Leg Side', description: 'Glanced cleanly toward fine leg' },
  { shotType: 'Cut Shot', zone: 'Point', pitchLength: 'Short', pitchLine: 'Outside Off', description: 'Steered square past point' },
  { shotType: 'Straight Drive', zone: 'Long-Off', pitchLength: 'Full', pitchLine: 'Off Stump', description: 'Driven firmly toward long-off' },
];

const DOT_TEMPLATES: ShotTemplate[] = [
  { shotType: 'Forward Defense', zone: 'Straight', pitchLength: 'Good Length', pitchLine: 'Off Stump', description: 'Solid forward defensive block back down the pitch' },
  { shotType: 'Forward Defense', zone: 'Cover', pitchLength: 'Good Length', pitchLine: 'Outside Off', description: 'Punched gently to cover, no run' },
  { shotType: 'Forward Defense', zone: 'Mid-Wicket', pitchLength: 'Good Length', pitchLine: 'Middle', description: 'Worked straight to short mid-wicket' },
  { shotType: 'Leave / Miss', zone: 'Point', pitchLength: 'Good Length', pitchLine: 'Outside Off', description: 'Left alone or beaten past the outside edge' },
  { shotType: 'Forward Defense', zone: 'Point', pitchLength: 'Short', pitchLine: 'Outside Off', description: 'Ridden down onto the pitch toward point' },
];

function deterministicHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function buildOutcomeSequenceForBatter(
  batter: BatterInnings,
  format: MatchFormat,
): ShotOutcomeType[] {
  const totalBalls = Math.max(0, batter.balls);
  if (totalBalls === 0) return [];

  const hasWicket = batter.isOut ? 1 : 0;
  const sixes = Math.min(batter.sixes, Math.max(0, totalBalls - hasWicket));
  const fours = Math.min(batter.fours, Math.max(0, totalBalls - hasWicket - sixes));
  const remRuns = Math.max(0, batter.runs - sixes * 6 - fours * 4);
  const remBalls = Math.max(0, totalBalls - sixes - fours - hasWicket);

  let threes = 0;
  let twos = 0;
  let ones = 0;

  if (remBalls > 0) {
    const maxThrees = Math.min(
      Math.floor(remRuns / 3),
      format === 'TEST' ? Math.max(1, Math.floor(remRuns / 18)) : Math.floor(remRuns / 24),
    );
    threes = Math.min(remBalls, maxThrees);
    let leftRuns = remRuns - threes * 3;
    let leftBalls = remBalls - threes;

    while (leftRuns > leftBalls * 2 && leftBalls > 0) {
      threes += 1;
      leftRuns -= 3;
      leftBalls -= 1;
    }

    const desiredTwos = Math.min(
      Math.floor(leftRuns / 2),
      Math.max(Math.max(0, leftRuns - leftBalls), Math.floor(leftRuns * 0.18)),
    );
    twos = Math.min(leftBalls, desiredTwos);
    leftRuns -= twos * 2;
    leftBalls -= twos;

    while (leftRuns > leftBalls && leftBalls > 0 && leftRuns >= 2) {
      twos += 1;
      leftRuns -= 2;
      leftBalls -= 1;
    }

    ones = Math.min(leftBalls, Math.max(0, leftRuns));
  }

  const nonWicketCount = totalBalls - hasWicket;
  const slots: (ShotOutcomeType | null)[] = Array(nonWicketCount).fill(null);

  const placeEvenly = (outcome: ShotOutcomeType, count: number, offset: number) => {
    if (count <= 0 || nonWicketCount === 0) return;
    const step = nonWicketCount / count;
    for (let i = 0; i < count; i += 1) {
      let idx = Math.floor(i * step + offset) % nonWicketCount;
      while (slots[idx] !== null) {
        idx = (idx + 1) % nonWicketCount;
      }
      slots[idx] = outcome;
    }
  };

  placeEvenly('6', sixes, 1);
  placeEvenly('4', fours, 0);
  placeEvenly('3', threes, 2);
  placeEvenly('2', twos, 3);
  placeEvenly('1', ones, 1);

  const sequence: ShotOutcomeType[] = slots.map((s) => s ?? '0');
  if (hasWicket) {
    sequence.push('W');
  }
  return sequence;
}

function resolveDismissalInfo(
  batter: BatterInnings,
  bowlers: BowlerSpell[],
): {
  bowler: BowlerSpell;
  shotType: ShotType;
  zone: FieldZone;
  pitchLength: PitchLengthZone;
  pitchLine: PitchLineZone;
  distanceRatio: number;
  hasContact: boolean;
  note: string;
} {
  const lower = batter.dismissal.toLowerCase();
  const matchedBowler =
    bowlers.find((bw) => lower.includes(bw.name.toLowerCase())) ??
    bowlers[0] ?? {
      id: 'bw-fallback',
      name: 'Bowler',
      overs: '1.0',
      maidens: 0,
      runs: 0,
      wickets: 1,
      economy: '0.00',
    };

  if (lower.startsWith('lbw')) {
    return {
      bowler: matchedBowler,
      shotType: 'Leave / Miss',
      zone: 'Straight',
      pitchLength: 'Full',
      pitchLine: 'Middle',
      distanceRatio: 0.05,
      hasContact: false,
      note: batter.dismissal,
    };
  }

  if (lower.startsWith('b ')) {
    return {
      bowler: matchedBowler,
      shotType: 'Leave / Miss',
      zone: 'Straight',
      pitchLength: 'Good Length',
      pitchLine: 'Off Stump',
      distanceRatio: 0.04,
      hasContact: false,
      note: batter.dismissal,
    };
  }

  if (
    lower.includes('pant') ||
    lower.includes('carey') ||
    lower.includes('buttler') ||
    lower.includes('klaasen') ||
    lower.includes('sharma') ||
    lower.includes('latham') ||
    lower.includes('rizwan') ||
    lower.includes('rickelton')
  ) {
    return {
      bowler: matchedBowler,
      shotType: 'Edge',
      zone: 'Third Man',
      pitchLength: 'Good Length',
      pitchLine: 'Outside Off',
      distanceRatio: 0.19,
      hasContact: true,
      note: batter.dismissal,
    };
  }

  return {
    bowler: matchedBowler,
    shotType: 'Pull Shot',
    zone: 'Mid-Wicket',
    pitchLength: 'Short',
    pitchLine: 'Off Stump',
    distanceRatio: 0.56,
    hasContact: true,
    note: batter.dismissal,
  };
}

export function buildReconciledShotMapEvents(
  innings: InningsDetail,
  format: MatchFormat,
): ShotMapEvent[] {
  const events: ShotMapEvent[] = [];
  const bowlers = innings.bowlers;

  let sequentialBallIndex = 0;

  innings.batters.forEach((batter) => {
    const outcomes = buildOutcomeSequenceForBatter(batter, format);

    outcomes.forEach((outcome, idx) => {
      const seed = `${innings.id}-${batter.id}-${idx}`;
      const h = deterministicHash(seed);

      // Strictly unique and monotonically chronological delivery index across the innings
      const overNumber = Math.floor(sequentialBallIndex / 6) + 1;
      const ballInOver = (sequentialBallIndex % 6) + 1;
      sequentialBallIndex += 1;

      const bowler = bowlers[h % Math.max(1, bowlers.length)] ?? {
        id: `${innings.id}-bw0`,
        name: 'Bowler',
        overs: '1.0',
        maidens: 0,
        runs: 0,
        wickets: 0,
        economy: '0.00',
      };

      let shotType: ShotType;
      let zone: FieldZone;
      let pitchLength: PitchLengthZone;
      let pitchLine: PitchLineZone;
      let distanceRatio: number;
      let description: string;
      let hasContact = true;
      let usedBowler = bowler;
      let dismissalNote: string | undefined;

      if (outcome === '6') {
        const tpl = SIX_TEMPLATES[h % SIX_TEMPLATES.length];
        shotType = tpl.shotType;
        zone = tpl.zone;
        pitchLength = tpl.pitchLength;
        pitchLine = tpl.pitchLine;
        distanceRatio = 1.07 + (h % 4) * 0.015;
        description = tpl.description;
      } else if (outcome === '4') {
        const tpl = FOUR_TEMPLATES[h % FOUR_TEMPLATES.length];
        shotType = tpl.shotType;
        zone = tpl.zone;
        pitchLength = tpl.pitchLength;
        pitchLine = tpl.pitchLine;
        distanceRatio = 0.99;
        description = tpl.description;
      } else if (outcome === '1' || outcome === '2' || outcome === '3') {
        const tpl = ROTATION_TEMPLATES[h % ROTATION_TEMPLATES.length];
        shotType = tpl.shotType;
        zone = tpl.zone;
        pitchLength = tpl.pitchLength;
        pitchLine = tpl.pitchLine;
        distanceRatio =
          outcome === '1'
            ? 0.42 + (h % 5) * 0.045
            : outcome === '2'
              ? 0.66 + (h % 4) * 0.04
              : 0.82 + (h % 3) * 0.03;
        description = tpl.description;
      } else if (outcome === 'W') {
        const info = resolveDismissalInfo(batter, bowlers);
        usedBowler = info.bowler;
        shotType = info.shotType;
        zone = info.zone;
        pitchLength = info.pitchLength;
        pitchLine = info.pitchLine;
        distanceRatio = info.distanceRatio;
        hasContact = info.hasContact;
        dismissalNote = info.note;
        description = `Wicket: ${info.note}`;
      } else {
        const tpl = DOT_TEMPLATES[h % DOT_TEMPLATES.length];
        shotType = tpl.shotType;
        zone = tpl.zone;
        pitchLength = tpl.pitchLength;
        pitchLine = tpl.pitchLine;
        hasContact = tpl.shotType !== 'Leave / Miss';
        distanceRatio = hasContact ? 0.14 + (h % 4) * 0.025 : 0.04;
        description = tpl.description;
      }

      const baseDeg = getZoneAngleDeg(zone, batter.battingHand);
      const deterministicSpread = (h % 15) - 7; // -7..+7 deg strictly inside the field-zone wedge
      const shotDirectionDeg = (baseDeg + deterministicSpread + 360) % 360;
      const rad = ((shotDirectionDeg - 90) * Math.PI) / 180;
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);

      const lengthY: Record<PitchLengthZone, number> = {
        Short: 0.34 + ((h % 5) - 2) * 0.02,
        'Good Length': 0.58 + ((h % 5) - 2) * 0.02,
        Full: 0.79 + ((h % 4) - 1) * 0.02,
        Yorker: 0.93,
      };
      const offSign = batter.battingHand === 'RHB' ? 1 : -1;
      const lineX: Record<PitchLineZone, number> = {
        'Outside Off': 0.55 * offSign,
        'Off Stump': 0.25 * offSign,
        Middle: 0,
        'Leg Side': -0.45 * offSign,
      };

      const pitchCoordinates = {
        xNorm: lineX[pitchLine],
        yNorm: lengthY[pitchLength],
        length: pitchLength,
        line: pitchLine,
      };

      const contactOrigin = getBatContactNorm(batter.battingHand);
      const batContactCoordinates: Point2D | null = hasContact ? contactOrigin : null;

      // Exact ray-circle boundary distance from contactOrigin so 4s always touch the rope & 6s cross it
      const boundaryDist = rayDistanceToUnitBoundary(
        contactOrigin.xNorm,
        contactOrigin.yNorm,
        dx,
        dy,
      );
      const actualRayDist = boundaryDist * distanceRatio;

      const landingCoordinates: Point2D = {
        xNorm: Number((contactOrigin.xNorm + dx * actualRayDist).toFixed(4)),
        yNorm: Number((contactOrigin.yNorm + dy * actualRayDist).toFixed(4)),
      };

      const runsOffBat: 0 | 1 | 2 | 3 | 4 | 6 =
        outcome === 'W' ? 0 : (Number(outcome) as 0 | 1 | 2 | 3 | 4 | 6);

      events.push({
        id: `${innings.id}-${batter.id}-d-${idx + 1}`,
        inningsId: innings.id,
        batterId: batter.id,
        batterName: batter.name,
        batterHand: batter.battingHand,
        bowlerId: usedBowler.id,
        bowlerName: usedBowler.name,
        overNumber,
        ballInOver,
        overBallLabel: `${overNumber}.${ballInOver}`,
        outcome,
        runsOffBat,
        extrasRuns: 0,
        totalDeliveryRuns: runsOffBat,
        runs: runsOffBat,
        shotType,
        zone,
        pitchLength,
        pitchLine,
        pitchCoordinates,
        batContactCoordinates,
        shotDirectionDeg,
        landingCoordinates,
        distanceRatio,
        dismissalNote,
        shotDescription: description,
        isSimulatedTrajectory: true,
      });
    });
  });

  return events;
}
