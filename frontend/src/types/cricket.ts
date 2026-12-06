export type NavSectionId =
  | 'home'
  | 'live'
  | 'following'
  | 'worth-it'
  | 'rewind'
  | 'assistant';

export type MatchFormat = 'T20I' | 'ODI' | 'TEST' | 'T20';

export type MatchStatus = 'live' | 'upcoming' | 'completed';

export type MatchCentreTabId =
  | 'overview'
  | 'scorecard'
  | 'commentary'
  | 'shot-map'
  | 'live-3d'
  | 'replay-3d'
  | 'statistics'
  | 'head-to-head'
  | 'playing-xi';

export type BattingHand = 'RHB' | 'LHB';

export type PlayerRole =
  | 'Opener'
  | 'Top-Order Batter'
  | 'Middle-Order Batter'
  | 'WK-Batter'
  | 'All-Rounder'
  | 'Bowler';

export interface Team {
  id: string;
  name: string;
  shortName: string;
  region: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  emblemType: 'crown' | 'star' | 'crest' | 'bolt' | 'shield' | 'flame';
  iccRankLabel: string;
  recentForm: ('W' | 'L')[];
}

export interface InningsScore {
  teamId: string;
  runs: number;
  wickets: number;
  overs: string;
  runRate?: string;
  isBatting?: boolean;
  declared?: boolean;
}

export interface Match {
  id: string;
  series: string;
  format: MatchFormat;
  status: MatchStatus;
  venue: string;
  city: string;
  homeTeamId: string;
  awayTeamId: string;
  innings: InningsScore[];
  statusText: string;
  startTimeISO: string;
  displayDate: string;
  displayTime: string;
  toss?: string;
  target?: number;
  requiredRunRate?: string;
  worthItScore: number;
  worthItTag: string;
  keyPerformers?: string[];
  aiSnapshot: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
  unread: boolean;
  matchId?: string;
}

export interface BatterInnings {
  id: string;
  battingPosition: number;
  name: string;
  playerRole: PlayerRole;
  battingHand: BattingHand;
  roleTag?: 'C' | 'WK' | 'C · WK';
  dismissal: string;
  isOut: boolean;
  isAtCrease?: boolean;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: string;
}

export interface BowlerSpell {
  id: string;
  name: string;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  economy: string;
  isBowling?: boolean;
}

export interface InningsExtras {
  byes: number;
  legByes: number;
  wides: number;
  noBalls: number;
  total: number;
}

export interface FallOfWicket {
  wicketNumber: number;
  score: number;
  batterName: string;
  over: string;
}

export interface Partnership {
  wicketNumber: number;
  batterOne: string;
  batterOneRuns: number;
  batterOneBalls: number;
  batterTwo: string;
  batterTwoRuns: number;
  batterTwoBalls: number;
  totalRuns: number;
  totalBalls: number;
  isCurrent?: boolean;
}

export interface InningsDetail {
  id: string;
  inningsNumber: number;
  label: string;
  battingTeamId: string;
  bowlingTeamId: string;
  runs: number;
  wickets: number;
  overs: string;
  runRate: string;
  isBatting?: boolean;
  declared?: boolean;
  batters: BatterInnings[];
  didNotBat: string[];
  extras: InningsExtras;
  fallOfWickets: FallOfWicket[];
  bowlers: BowlerSpell[];
  partnerships: Partnership[];
}

export type DeliveryOutcome =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '6'
  | 'W'
  | 'WD'
  | 'NB'
  | 'LB';

export interface CommentaryDelivery {
  id: string;
  ballNumber: string;
  canonicalBallNumber?: string;
  overInProgressNumber?: number;
  bowler: string;
  batter: string;
  runs: number;
  extrasLabel?: string;
  outcome: DeliveryOutcome;
  isBoundary?: boolean;
  isWicket?: boolean;
  dismissalType?: string;
  text: string;
}

export interface OverCommentaryGroup {
  inningsId: string;
  overNumber: number;
  bowlerName: string;
  runsInOver: number;
  wicketsInOver: number;
  scoreAfterOver: string;
  summary: string;
  deliveries: CommentaryDelivery[];
}

export type FieldZone =
  | 'Straight'
  | 'Long-Off'
  | 'Cover'
  | 'Point'
  | 'Third Man'
  | 'Fine Leg'
  | 'Square Leg'
  | 'Mid-Wicket'
  | 'Long-On';

export type ShotOutcomeType = '0' | '1' | '2' | '3' | '4' | '6' | 'W';

export type PitchLengthZone = 'Yorker' | 'Full' | 'Good Length' | 'Short';

export type PitchLineZone = 'Outside Off' | 'Off Stump' | 'Middle' | 'Leg Side';

export type ShotType =
  | 'Straight Drive'
  | 'Cover Drive'
  | 'On Drive'
  | 'Cut Shot'
  | 'Pull Shot'
  | 'Hook Shot'
  | 'Sweep'
  | 'Flick'
  | 'Leg Glance'
  | 'Lofted Shot'
  | 'Forward Defense'
  | 'Leave / Miss'
  | 'Edge';

export interface PitchCoordinates {
  /** Normalized horizontal offset across pitch width: -1 (leg/left) to +1 (off/right) in screen space */
  xNorm: number;
  /** Normalized vertical position from bowler crease (0) to batter crease (1) */
  yNorm: number;
  length: PitchLengthZone;
  line: PitchLineZone;
}

export interface Point2D {
  xNorm: number;
  yNorm: number;
}

export interface ShotMapEvent {
  id: string;
  inningsId: string;
  batterId: string;
  batterName: string;
  batterHand: BattingHand;
  bowlerId: string;
  bowlerName: string;
  overNumber: number;
  ballInOver: number;
  overBallLabel: string;
  outcome: ShotOutcomeType;
  runsOffBat: 0 | 1 | 2 | 3 | 4 | 6;
  extrasRuns: number;
  totalDeliveryRuns: number;
  runs: 0 | 1 | 2 | 3 | 4 | 6;
  shotType: ShotType;
  zone: FieldZone;
  pitchLength: PitchLengthZone;
  pitchLine: PitchLineZone;
  pitchCoordinates: PitchCoordinates;
  batContactCoordinates: Point2D | null;
  shotDirectionDeg: number;
  landingCoordinates: Point2D;
  /** Distance from bat contact as ratio of boundary radius: <=0.92 infield/outfield, ~0.99 boundary four, >1.05 six over rope */
  distanceRatio: number;
  dismissalNote?: string;
  shotDescription: string;
  isSimulatedTrajectory: boolean;
}

export type DeliveryShotRecord = ShotMapEvent;

export interface OverRunPoint {
  over: number;
  runs: number;
  cumulative: number;
  wickets: number;
}

export interface SquadPlayer {
  id: string;
  battingPosition: number;
  name: string;
  role: PlayerRole;
  battingHand: BattingHand;
  style: string;
  tag?: 'C' | 'WK' | 'C · WK';
}

export interface HeadToHeadPlayerStat {
  id: string;
  batter: string;
  batterTeamId: string;
  bowler: string;
  bowlerTeamId: string;
  balls: number;
  runs: number;
  dismissals: number;
  fours: number;
  sixes: number;
  strikeRate: string;
  note: string;
}

export interface TeamHeadToHeadSummary {
  sampleWindowLabel: string;
  totalSampleMeetings: number;
  homeTeamWins: number;
  awayTeamWins: number;
  drawsOrTies: number;
  recentMeetings: {
    label: string;
    venue: string;
    result: string;
  }[];
  playerMatchups: HeadToHeadPlayerStat[];
}

export interface MatchCentreData {
  matchId: string;
  pitchNote: string;
  weatherNote: string;
  officialsNote: string;
  inningsDetails: InningsDetail[];
  overCommentary: OverCommentaryGroup[];
  shotMapEvents: ShotMapEvent[];
  overSeriesByInnings: Record<string, OverRunPoint[]>;
  headToHead: TeamHeadToHeadSummary;
  playingXI: Record<string, SquadPlayer[]>;
}

export type ExplanationMode = 'simple' | 'advanced';

export interface MatchIntelligenceContext {
  match: Match;
  centreData: MatchCentreData;
  teamsById: Record<string, Team>;
}

export interface GlossaryConcept {
  term: string;
  valueExample: string;
  explanation: string;
}

export interface MatchIntelligenceInsight {
  providerLabel: string;
  mode: ExplanationMode;
  bestBatter: {
    headline: string;
    detail: string;
  };
  mostEffectiveBowler: {
    headline: string;
    detail: string;
  };
  bestPartnership: {
    headline: string;
    detail: string;
  };
  matchSituation: {
    headline: string;
    detail: string;
  };
  turningPoint: {
    headline: string;
    detail: string;
  };
  whoIsDominating: {
    leaderName: string;
    headline: string;
    detail: string;
  };
  statConcepts: GlossaryConcept[];
}

export interface MatchExplanationProvider {
  readonly id: string;
  readonly displayName: string;
  generateExplanation: (
    context: MatchIntelligenceContext,
    mode: ExplanationMode,
  ) => MatchIntelligenceInsight;
}

export type PlaybackOutcome =
  | 'dot'
  | '1'
  | '2'
  | '3'
  | '4'
  | '6'
  | 'wicket'
  | 'wide'
  | 'no-ball'
  | 'leg-bye';

export type PlaybackPhase = 'idle' | 'bowling' | 'impact' | 'settled';

export type PlaybackSpeed = 0.75 | 1 | 1.5;

export type ReplaySourceKind =
  | 'authored-partial-window'
  | 'hybrid-replay'
  | 'synthetic-showcase'
  | 'upcoming-preview';

export type DeliverySourceType = 'authored' | 'synthetic-generated' | 'unknown';

export type OverSourceComposition = 'authored' | 'synthetic' | 'mixed';

export type ReplayReconciliationStatus =
  | 'reconciled'
  | 'partial-reconciled'
  | 'synthetic-fallback'
  | 'preview';

export type SnapshotTallyStatus =
  | 'reconstructed'
  | 'window-only'
  | 'synthetic-showcase'
  | 'unavailable';

export interface DemoTrajectoryParams {
  seed: string;
  releasePoint: { xNorm: number; zMeters: number; yMeters: number };
  bouncePoint: PitchCoordinates;
  contactPoint: { xNorm: number; yNorm: number; zMeters: number };
  shotDirectionDeg: number;
  shotElevationDeg: number;
  distanceRatio: number;
  landingPoint: Point2D;
  shotType: ShotType;
  fieldZone: FieldZone;
  isMeasuredTrackingData: false;
  isDemoSimulation: true;
}

export interface DemoDeliveryEvent {
  index: number;
  id: string;
  inningsId: string;
  inningsLabel: string;
  overNumber: number;
  ballNumber: string;
  canonicalBallNumber?: string;
  overInProgressNumber?: number;
  legalBallInOver: number;
  isLegalDelivery: boolean;
  strikerName: string;
  strikerHand: BattingHand;
  nonStrikerName: string;
  nonStrikerHand: BattingHand;
  bowlerName: string;
  bowlerStyle?: string;
  battingTeamId: string;
  bowlingTeamId: string;
  runsOffBat: number;
  extras: number;
  extrasType?: 'wide' | 'no-ball' | 'leg-bye';
  totalDeliveryRuns: number;
  outcome: PlaybackOutcome;
  dismissalType?: string;
  dismissedBatterName?: string;
  commentaryText: string;
  trajectory: DemoTrajectoryParams;
  sourceType: DeliverySourceType;
  isAuthoredDelivery: boolean;
  isDemoSimulation: true;
}

export interface SnapshotBatterState {
  name: string;
  hand: BattingHand;
  runs: number | null;
  balls: number | null;
  fours: number | null;
  sixes: number | null;
  windowRuns: number;
  windowBalls: number;
  tallyStatus: SnapshotTallyStatus;
  isOut?: boolean;
}

export interface SnapshotBowlerState {
  name: string;
  overs: string | null;
  legalBalls: number | null;
  runs: number | null;
  wickets: number | null;
  windowOvers: string;
  windowLegalBalls: number;
  windowRuns: number;
  windowWickets: number;
  tallyStatus: SnapshotTallyStatus;
}

export interface SnapshotRecentDeliveryPill {
  id: string;
  ballNumber: string;
  sourceBallNumber?: string;
  outcome: PlaybackOutcome;
  label: string;
  totalRuns: number;
}

export interface DeliveryScoreboardSnapshot {
  snapshotIndex: number;
  inningsId: string | null;
  battingTeamId: string;
  bowlingTeamId: string;
  teamRuns: number | null;
  teamWickets: number | null;
  overs: string | null;
  legalBallsElapsed: number;
  currentRunRate: string | null;
  target?: number;
  targetRemaining: number | null;
  requiredRunRate: string | null;
  striker: SnapshotBatterState | null;
  nonStriker: SnapshotBatterState | null;
  bowler: SnapshotBowlerState | null;
  recentDeliveries: SnapshotRecentDeliveryPill[];
  verificationStatus:
    | 'verified-from-over-series'
    | 'reconstructed'
    | 'partial'
    | 'synthetic-showcase'
    | 'preview';
  notes: string[];
}

export interface DemoReplaySequence {
  matchId: string;
  inningsId: string | null;
  sourceKind: ReplaySourceKind;
  badgeLabel:
    | 'DEMO SIMULATION'
    | 'HYBRID REPLAY · AUTHORED + SYNTHETIC DELIVERIES'
    | 'DEMO SHOWCASE – SYNTHETIC DELIVERIES'
    | 'PRE-MATCH PREVIEW';
  isPartialOverWindow: boolean;
  windowDescription: string;
  limitations: string[];
  dataQualityWarnings: string[];
  reconciliationStatus: ReplayReconciliationStatus;
  authoredDeliveryCount: number;
  syntheticDeliveryCount: number;
  deliveries: DemoDeliveryEvent[];
  baselineSnapshot: DeliveryScoreboardSnapshot;
  snapshotsAfterDelivery: DeliveryScoreboardSnapshot[];
  isDemoSimulation: true;
}

export interface ReplayOverGroup {
  overNumber: number;
  inningsId: string;
  bowlerName: string;
  startIndex: number;
  endIndex: number;
  deliveries: DemoDeliveryEvent[];
  totalCount: number;
  legalCount: number;
  hasWide: boolean;
  hasNoBall: boolean;
  isPartialOver: boolean;
  runsInOver: number;
  wicketsInOver: number;
  overSource: OverSourceComposition;
  authoredCount: number;
  syntheticCount: number;
  summary?: string;
}

export type LiveConnectionStatus =
  | 'connected'
  | 'waiting'
  | 'updating'
  | 'delayed'
  | 'demo'
  | 'disconnected'
  | 'error';

export interface LiveMatchEvent {
  eventKey: string;
  sourceEventId: string;
  sequenceOrder: number;
  matchId: string;
  inningsId: string;
  timestampISO: string;
  delivery: DemoDeliveryEvent;
  canonicalBallNumber?: string;
  overInProgressNumber?: number;
  hasSourceNotationConflict?: boolean;
  notationConflictReason?: string;
  sourceKind: 'authored-demo' | 'external-live';
  isIncompleteTelemetry?: boolean;
  isDemoSimulation: boolean;
}

export interface LiveProviderSnapshot {
  status: LiveConnectionStatus;
  providerLabel: string;
  isDemoProvider: boolean;
  lastUpdatedISO: string | null;
  errorMessage: string | null;
}

export type MatchRewindProvenance =
  | 'authored-sample'
  | 'synthetic-summary'
  | 'match-summary-only';

export type MatchRewindEvidenceType =
  | 'authored-delivery'
  | 'scorecard-fow'
  | 'scorecard-partnership'
  | 'over-series-phase'
  | 'innings-summary'
  | 'synthetic-sample-delivery';

export type MatchRewindConfidence =
  | 'verified-authored'
  | 'scorecard-derived'
  | 'synthetic-sample'
  | 'summary-only';

export type MatchRewindMomentCategory =
  | 'boundary'
  | 'six'
  | 'wicket'
  | 'wicket-cluster'
  | 'partnership'
  | 'scoring-surge'
  | 'scoring-squeeze'
  | 'bowling-spell'
  | 'phase-shift'
  | 'innings-milestone'
  | 'lead-change'
  | 'chase-turning-point';

export interface MatchRewindMoment {
  id: string;
  chronologyIndex: number;
  inningsId: string;
  inningsNumber: number;
  battingTeamId: string;
  bowlingTeamId: string;
  canonicalBallLabel: string | null;
  sourceBallLabel: string | null;
  overRangeLabel: string | null;
  sourceEventId?: string;
  oversAfterDelivery?: string;
  overInProgressNumber?: number;
  isLegalDelivery?: boolean;
  outcome?: PlaybackOutcome;
  category: MatchRewindMomentCategory;
  title: string;
  description: string;
  significanceReason: string;
  isTurningPointCandidate: boolean;
  turningPointScore: number;
  teamInvolvedId: string;
  playersInvolved: string[];
  scoreBefore?: string;
  scoreAfter?: string;
  runsAssociated?: number;
  wicketsAssociated?: number;
  sourceType: MatchRewindProvenance | 'mixed';
  evidenceType: MatchRewindEvidenceType;
  confidence: MatchRewindConfidence;
  isSimulatedData: boolean;
}

export interface MatchRewindTimeline {
  matchId: string;
  inningsId: string;
  inningsNumber: number;
  label: string;
  moments: MatchRewindMoment[];
  notationConvention: 'completed-overs.legal-ball-1-to-6';
  limitations: string[];
}

export interface MatchRewindInningsSummary {
  inningsId: string;
  inningsNumber: number;
  label: string;
  battingTeamId: string;
  bowlingTeamId: string;
  runs: number;
  wickets: number;
  overs: string;
  runRate: string | null;
  declared: boolean;
  cumulativeLeadAfterInnings?: number;
  targetSet?: number;
  chaseOutcome?: 'chased' | 'fell-short' | 'in-progress' | 'first-innings';
}

export interface MatchRewindSummary {
  matchId: string;
  teams: {
    homeId: string;
    awayId: string;
    homeName: string;
    awayName: string;
    homeShort: string;
    awayShort: string;
  };
  series: string;
  competition: string;
  venue: string;
  city: string;
  format: MatchFormat;
  status: MatchStatus;
  displayDate: string;
  toss: string | null;
  resultText: string;
  winnerTeamId: string | null;
  marginText: string | null;
  totalOversBowled: string | null;
  inningsSummaries: MatchRewindInningsSummary[];
  completenessLevel:
    | 'detailed-authored'
    | 'hybrid-sample'
    | 'summary-derived'
    | 'limited-summary';
  provenance: MatchRewindProvenance;
  storyHeadline: string;
  storyOverview: string;
}

export interface MatchRewindBatterHighlight {
  name: string;
  teamId: string;
  inningsId: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: string;
  isOut: boolean;
  dismissal: string;
  impactScore: number;
  reason: string;
  sourceType: MatchRewindProvenance;
}

export interface MatchRewindBowlerHighlight {
  name: string;
  teamId: string;
  inningsId: string;
  wickets: number;
  runs: number;
  overs: string;
  maidens: number;
  economy: string;
  impactScore: number;
  reason: string;
  sourceType: MatchRewindProvenance;
}

export interface MatchRewindPartnershipHighlight {
  inningsId: string;
  inningsLabel: string;
  teamId: string;
  wicketNumber: number;
  batterOne: string;
  batterTwo: string;
  totalRuns: number;
  totalBalls: number;
  shareOfInningsPct: number | null;
  reason: string;
  sourceType: MatchRewindProvenance;
}

export interface MatchRewindNotableContribution {
  kind: 'batter' | 'bowler';
  name: string;
  teamId: string;
  inningsId: string;
  statLine: string;
  reason: string;
  sourceType: MatchRewindProvenance;
}

export interface MatchRewindHighlights {
  bestBatting: MatchRewindBatterHighlight | null;
  bestBowling: MatchRewindBowlerHighlight | null;
  importantPartnerships: MatchRewindPartnershipHighlight[];
  notableContributions: MatchRewindNotableContribution[];
}

export interface MatchRewindMomentumShift {
  id: string;
  inningsId: string;
  inningsNumber: number;
  phaseLabel: string;
  overRangeLabel: string;
  direction:
    | 'batting-surge'
    | 'bowling-strike'
    | 'lead-swing'
    | 'balance-shift'
    | 'chase-turning';
  teamBenefitingId: string;
  title: string;
  summary: string;
  runRateInPhase: number | null;
  runsInPhase: number | null;
  wicketsInPhase: number | null;
  evidence: string[];
  confidence: MatchRewindConfidence;
  isSimulatedData: boolean;
}

export interface MatchRewindDataQuality {
  provenance: MatchRewindProvenance;
  authoredOversCount: number;
  authoredDeliveriesCount: number;
  missingInningsCount: number;
  missingCommentaryInningsIds: string[];
  partialOversInningsIds: string[];
  hasSyntheticScorecards: boolean;
  hasSyntheticDeliveries: boolean;
  hasIncompleteDeliverySequence: boolean;
  conflicts: string[];
  limitations: string[];
  unsupportedClaims: string[];
}

export interface MatchRewindReport {
  matchId: string;
  deterministicKey: string;
  summary: MatchRewindSummary;
  keyMoments: MatchRewindMoment[];
  turningPoints: MatchRewindMoment[];
  highlights: MatchRewindHighlights;
  momentumTimeline: MatchRewindMomentumShift[];
  inningsTimelines: MatchRewindTimeline[];
  dataQuality: MatchRewindDataQuality;
  isDeterministic: true;
  aiNarrativePending: true;
}

export type MatchRewindNarrativeMode = 'quick' | 'full' | 'deep';

export interface MatchRewindKeyMomentExplanation {
  momentId: string;
  explanation: string;
}

export interface MatchRewindNarrative {
  matchId: string;
  narrativeMode: MatchRewindNarrativeMode;
  title: string;
  subtitle: string;
  openingSummary: string;
  mainNarrative: string;
  conclusion: string;
  keyMomentExplanations: MatchRewindKeyMomentExplanation[];
  dataCoverageDisclosure: string;
  generatedAt: string;
  model: {
    provider: 'gemini';
    name: string;
  };
  cached?: boolean;
}
