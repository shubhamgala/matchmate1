import type {
  InningsDetail,
  Match,
  MatchCentreData,
  OverCommentaryGroup,
  OverRunPoint,
  ShotMapEvent,
  SquadPlayer,
} from '../types/cricket';
import { MATCHES, TEAMS } from './mockCricketData';
import { buildReconciledShotMapEvents } from './shotMapBuilder';

export const SQUAD_TEMPLATES: Record<string, SquadPlayer[]> = {
  ind: [
    { id: 'ind-1', battingPosition: 1, name: 'Yashasvi Jaiswal', role: 'Opener', battingHand: 'LHB', style: 'Left-hand Bat' },
    { id: 'ind-2', battingPosition: 2, name: 'Rohit Sharma', role: 'Opener', battingHand: 'RHB', style: 'Right-hand Bat', tag: 'C' },
    { id: 'ind-3', battingPosition: 3, name: 'Shubman Gill', role: 'Top-Order Batter', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'ind-4', battingPosition: 4, name: 'Virat Kohli', role: 'Middle-Order Batter', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'ind-5', battingPosition: 5, name: 'KL Rahul', role: 'Middle-Order Batter', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'ind-6', battingPosition: 6, name: 'Rishabh Pant', role: 'WK-Batter', battingHand: 'LHB', style: 'Left-hand Bat', tag: 'WK' },
    { id: 'ind-7', battingPosition: 7, name: 'Ravindra Jadeja', role: 'All-Rounder', battingHand: 'LHB', style: 'Left-arm Orthodox' },
    { id: 'ind-8', battingPosition: 8, name: 'Nitish Kumar Reddy', role: 'All-Rounder', battingHand: 'RHB', style: 'Right-arm Medium' },
    { id: 'ind-9', battingPosition: 9, name: 'Akash Deep', role: 'Bowler', battingHand: 'RHB', style: 'Right-arm Fast-Medium' },
    { id: 'ind-10', battingPosition: 10, name: 'Jasprit Bumrah', role: 'Bowler', battingHand: 'RHB', style: 'Right-arm Fast' },
    { id: 'ind-11', battingPosition: 11, name: 'Mohammed Siraj', role: 'Bowler', battingHand: 'RHB', style: 'Right-arm Fast' },
  ],
  aus: [
    { id: 'aus-1', battingPosition: 1, name: 'Usman Khawaja', role: 'Opener', battingHand: 'LHB', style: 'Left-hand Bat' },
    { id: 'aus-2', battingPosition: 2, name: 'Nathan McSweeney', role: 'Opener', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'aus-3', battingPosition: 3, name: 'Marnus Labuschagne', role: 'Top-Order Batter', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'aus-4', battingPosition: 4, name: 'Steve Smith', role: 'Middle-Order Batter', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'aus-5', battingPosition: 5, name: 'Travis Head', role: 'Middle-Order Batter', battingHand: 'LHB', style: 'Left-hand Bat' },
    { id: 'aus-6', battingPosition: 6, name: 'Mitchell Marsh', role: 'All-Rounder', battingHand: 'RHB', style: 'Right-arm Medium' },
    { id: 'aus-7', battingPosition: 7, name: 'Alex Carey', role: 'WK-Batter', battingHand: 'LHB', style: 'Left-hand Bat', tag: 'WK' },
    { id: 'aus-8', battingPosition: 8, name: 'Pat Cummins', role: 'Bowler', battingHand: 'RHB', style: 'Right-arm Fast', tag: 'C' },
    { id: 'aus-9', battingPosition: 9, name: 'Mitchell Starc', role: 'Bowler', battingHand: 'LHB', style: 'Left-arm Fast' },
    { id: 'aus-10', battingPosition: 10, name: 'Nathan Lyon', role: 'Bowler', battingHand: 'RHB', style: 'Right-arm Offbreak' },
    { id: 'aus-11', battingPosition: 11, name: 'Josh Hazlewood', role: 'Bowler', battingHand: 'LHB', style: 'Right-arm Fast' },
  ],
  eng: [
    { id: 'eng-1', battingPosition: 1, name: 'Phil Salt', role: 'Opener', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'eng-2', battingPosition: 2, name: 'Jos Buttler', role: 'Opener', battingHand: 'RHB', style: 'Right-hand Bat', tag: 'C · WK' },
    { id: 'eng-3', battingPosition: 3, name: 'Will Jacks', role: 'Top-Order Batter', battingHand: 'RHB', style: 'Right-arm Offbreak' },
    { id: 'eng-4', battingPosition: 4, name: 'Harry Brook', role: 'Middle-Order Batter', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'eng-5', battingPosition: 5, name: 'Liam Livingstone', role: 'Middle-Order Batter', battingHand: 'RHB', style: 'Right-arm Spin' },
    { id: 'eng-6', battingPosition: 6, name: 'Jacob Bethell', role: 'All-Rounder', battingHand: 'LHB', style: 'Left-hand Bat' },
    { id: 'eng-7', battingPosition: 7, name: 'Sam Curran', role: 'All-Rounder', battingHand: 'LHB', style: 'Left-arm Medium-Fast' },
    { id: 'eng-8', battingPosition: 8, name: 'Jamie Overton', role: 'All-Rounder', battingHand: 'RHB', style: 'Right-arm Fast' },
    { id: 'eng-9', battingPosition: 9, name: 'Jofra Archer', role: 'Bowler', battingHand: 'RHB', style: 'Right-arm Fast' },
    { id: 'eng-10', battingPosition: 10, name: 'Adil Rashid', role: 'Bowler', battingHand: 'RHB', style: 'Right-arm Legbreak' },
    { id: 'eng-11', battingPosition: 11, name: 'Reece Topley', role: 'Bowler', battingHand: 'RHB', style: 'Left-arm Fast-Medium' },
  ],
  sa: [
    { id: 'sa-1', battingPosition: 1, name: 'Quinton de Kock', role: 'Opener', battingHand: 'LHB', style: 'Left-hand Bat' },
    { id: 'sa-2', battingPosition: 2, name: 'Reeza Hendricks', role: 'Opener', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'sa-3', battingPosition: 3, name: 'Aiden Markram', role: 'Top-Order Batter', battingHand: 'RHB', style: 'Right-hand Bat', tag: 'C' },
    { id: 'sa-4', battingPosition: 4, name: 'Tristan Stubbs', role: 'Middle-Order Batter', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'sa-5', battingPosition: 5, name: 'Heinrich Klaasen', role: 'WK-Batter', battingHand: 'RHB', style: 'Right-hand Bat', tag: 'WK' },
    { id: 'sa-6', battingPosition: 6, name: 'David Miller', role: 'Middle-Order Batter', battingHand: 'LHB', style: 'Left-hand Bat' },
    { id: 'sa-7', battingPosition: 7, name: 'Marco Jansen', role: 'All-Rounder', battingHand: 'RHB', style: 'Left-arm Fast' },
    { id: 'sa-8', battingPosition: 8, name: 'Kagiso Rabada', role: 'Bowler', battingHand: 'LHB', style: 'Right-arm Fast' },
    { id: 'sa-9', battingPosition: 9, name: 'Anrich Nortje', role: 'Bowler', battingHand: 'RHB', style: 'Right-arm Fast' },
    { id: 'sa-10', battingPosition: 10, name: 'Keshav Maharaj', role: 'Bowler', battingHand: 'RHB', style: 'Left-arm Orthodox' },
    { id: 'sa-11', battingPosition: 11, name: 'Tabraiz Shamsi', role: 'Bowler', battingHand: 'RHB', style: 'Left-arm Wrist-spin' },
  ],
  mi: [
    { id: 'mi-1', battingPosition: 1, name: 'Rohit Sharma', role: 'Opener', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'mi-2', battingPosition: 2, name: 'Ryan Rickelton', role: 'Opener', battingHand: 'LHB', style: 'Left-hand Bat', tag: 'WK' },
    { id: 'mi-3', battingPosition: 3, name: 'Suryakumar Yadav', role: 'Top-Order Batter', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'mi-4', battingPosition: 4, name: 'Tilak Varma', role: 'Middle-Order Batter', battingHand: 'LHB', style: 'Left-hand Bat' },
    { id: 'mi-5', battingPosition: 5, name: 'Hardik Pandya', role: 'All-Rounder', battingHand: 'RHB', style: 'Right-arm Fast-Medium', tag: 'C' },
    { id: 'mi-6', battingPosition: 6, name: 'Naman Dhir', role: 'Middle-Order Batter', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'mi-7', battingPosition: 7, name: 'Mitchell Santner', role: 'All-Rounder', battingHand: 'LHB', style: 'Left-arm Orthodox' },
    { id: 'mi-8', battingPosition: 8, name: 'Deepak Chahar', role: 'Bowler', battingHand: 'RHB', style: 'Right-arm Medium' },
    { id: 'mi-9', battingPosition: 9, name: 'Trent Boult', role: 'Bowler', battingHand: 'RHB', style: 'Left-arm Fast-Medium' },
    { id: 'mi-10', battingPosition: 10, name: 'Jasprit Bumrah', role: 'Bowler', battingHand: 'RHB', style: 'Right-arm Fast' },
    { id: 'mi-11', battingPosition: 11, name: 'Vignesh Puthur', role: 'Bowler', battingHand: 'LHB', style: 'Left-arm Wrist-spin' },
  ],
  rcb: [
    { id: 'rcb-1', battingPosition: 1, name: 'Phil Salt', role: 'Opener', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'rcb-2', battingPosition: 2, name: 'Virat Kohli', role: 'Opener', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'rcb-3', battingPosition: 3, name: 'Rajat Patidar', role: 'Top-Order Batter', battingHand: 'RHB', style: 'Right-hand Bat', tag: 'C' },
    { id: 'rcb-4', battingPosition: 4, name: 'Liam Livingstone', role: 'Middle-Order Batter', battingHand: 'RHB', style: 'Right-arm Spin' },
    { id: 'rcb-5', battingPosition: 5, name: 'Jitesh Sharma', role: 'WK-Batter', battingHand: 'RHB', style: 'Right-hand Bat', tag: 'WK' },
    { id: 'rcb-6', battingPosition: 6, name: 'Tim David', role: 'Middle-Order Batter', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'rcb-7', battingPosition: 7, name: 'Krunal Pandya', role: 'All-Rounder', battingHand: 'LHB', style: 'Left-arm Orthodox' },
    { id: 'rcb-8', battingPosition: 8, name: 'Bhuvneshwar Kumar', role: 'Bowler', battingHand: 'RHB', style: 'Right-arm Medium' },
    { id: 'rcb-9', battingPosition: 9, name: 'Josh Hazlewood', role: 'Bowler', battingHand: 'LHB', style: 'Right-arm Fast' },
    { id: 'rcb-10', battingPosition: 10, name: 'Yash Dayal', role: 'Bowler', battingHand: 'LHB', style: 'Left-arm Fast-Medium' },
    { id: 'rcb-11', battingPosition: 11, name: 'Suyash Sharma', role: 'Bowler', battingHand: 'RHB', style: 'Right-arm Legbreak' },
  ],
  nz: [
    { id: 'nz-1', battingPosition: 1, name: 'Devon Conway', role: 'Opener', battingHand: 'LHB', style: 'Left-hand Bat' },
    { id: 'nz-2', battingPosition: 2, name: 'Rachin Ravindra', role: 'Opener', battingHand: 'LHB', style: 'Left-arm Orthodox' },
    { id: 'nz-3', battingPosition: 3, name: 'Kane Williamson', role: 'Top-Order Batter', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'nz-4', battingPosition: 4, name: 'Daryl Mitchell', role: 'Middle-Order Batter', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'nz-5', battingPosition: 5, name: 'Tom Latham', role: 'WK-Batter', battingHand: 'LHB', style: 'Left-hand Bat', tag: 'WK' },
    { id: 'nz-6', battingPosition: 6, name: 'Glenn Phillips', role: 'Middle-Order Batter', battingHand: 'RHB', style: 'Right-arm Offbreak' },
    { id: 'nz-7', battingPosition: 7, name: 'Mitchell Santner', role: 'All-Rounder', battingHand: 'LHB', style: 'Left-arm Orthodox', tag: 'C' },
    { id: 'nz-8', battingPosition: 8, name: 'Matt Henry', role: 'Bowler', battingHand: 'RHB', style: 'Right-arm Fast-Medium' },
    { id: 'nz-9', battingPosition: 9, name: 'Lockie Ferguson', role: 'Bowler', battingHand: 'RHB', style: 'Right-arm Fast' },
    { id: 'nz-10', battingPosition: 10, name: 'Trent Boult', role: 'Bowler', battingHand: 'RHB', style: 'Left-arm Fast-Medium' },
    { id: 'nz-11', battingPosition: 11, name: 'Will O’Rourke', role: 'Bowler', battingHand: 'RHB', style: 'Right-arm Fast' },
  ],
  pak: [
    { id: 'pak-1', battingPosition: 1, name: 'Saim Ayub', role: 'Opener', battingHand: 'LHB', style: 'Left-hand Bat' },
    { id: 'pak-2', battingPosition: 2, name: 'Fakhar Zaman', role: 'Opener', battingHand: 'LHB', style: 'Left-hand Bat' },
    { id: 'pak-3', battingPosition: 3, name: 'Babar Azam', role: 'Top-Order Batter', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'pak-4', battingPosition: 4, name: 'Mohammad Rizwan', role: 'WK-Batter', battingHand: 'RHB', style: 'Right-hand Bat', tag: 'C · WK' },
    { id: 'pak-5', battingPosition: 5, name: 'Salman Ali Agha', role: 'All-Rounder', battingHand: 'RHB', style: 'Right-arm Offbreak' },
    { id: 'pak-6', battingPosition: 6, name: 'Irfan Khan', role: 'Middle-Order Batter', battingHand: 'RHB', style: 'Right-hand Bat' },
    { id: 'pak-7', battingPosition: 7, name: 'Shadab Khan', role: 'All-Rounder', battingHand: 'RHB', style: 'Right-arm Legbreak' },
    { id: 'pak-8', battingPosition: 8, name: 'Shaheen Shah Afridi', role: 'Bowler', battingHand: 'LHB', style: 'Left-arm Fast' },
    { id: 'pak-9', battingPosition: 9, name: 'Naseem Shah', role: 'Bowler', battingHand: 'RHB', style: 'Right-arm Fast' },
    { id: 'pak-10', battingPosition: 10, name: 'Haris Rauf', role: 'Bowler', battingHand: 'RHB', style: 'Right-arm Fast' },
    { id: 'pak-11', battingPosition: 11, name: 'Abrar Ahmed', role: 'Bowler', battingHand: 'RHB', style: 'Right-arm Legbreak' },
  ],
};

function buildOverSeries(perOverRuns: number[], wicketOvers: number[]): OverRunPoint[] {
  let cumulative = 0;
  return perOverRuns.map((runs, idx) => {
    const over = idx + 1;
    cumulative += runs;
    const wickets = wicketOvers.filter((w) => w === over).length;
    return { over, runs, cumulative, wickets };
  });
}

const LIVE_1_DATA: MatchCentreData = {
  matchId: 'm-live-1',
  pitchNote: 'Hard Gabba surface offering brisk seam bounce; 2nd new ball due in 8 overs (simulated scenario).',
  weatherNote: '27°C · Clear late-afternoon skies · Light cross-breeze',
  officialsNote: 'Simulated sample match scenario — figures are illustrative and not a real historical scorecard.',
  inningsDetails: [
    {
      id: 'm-live-1-inn-1',
      inningsNumber: 1,
      label: 'Australia 1st Innings',
      battingTeamId: 'aus',
      bowlingTeamId: 'ind',
      runs: 342,
      wickets: 10,
      overs: '94.3',
      runRate: '3.62',
      batters: [
        { id: 'b1', battingPosition: 1, name: 'Usman Khawaja', playerRole: 'Opener', battingHand: 'LHB', dismissal: 'c Rishabh Pant b Jasprit Bumrah', isOut: true, runs: 48, balls: 96, fours: 6, sixes: 0, strikeRate: '50.0' },
        { id: 'b2', battingPosition: 2, name: 'Nathan McSweeney', playerRole: 'Opener', battingHand: 'RHB', dismissal: 'lbw b Mohammed Siraj', isOut: true, runs: 21, balls: 44, fours: 3, sixes: 0, strikeRate: '47.7' },
        { id: 'b3', battingPosition: 3, name: 'Marnus Labuschagne', playerRole: 'Top-Order Batter', battingHand: 'RHB', dismissal: 'c Shubman Gill b Jasprit Bumrah', isOut: true, runs: 56, balls: 112, fours: 7, sixes: 0, strikeRate: '50.0' },
        { id: 'b4', battingPosition: 4, name: 'Steve Smith', playerRole: 'Middle-Order Batter', battingHand: 'RHB', dismissal: 'b Ravindra Jadeja', isOut: true, runs: 64, balls: 108, fours: 8, sixes: 1, strikeRate: '59.3' },
        { id: 'b5', battingPosition: 5, name: 'Travis Head', playerRole: 'Middle-Order Batter', battingHand: 'LHB', dismissal: 'c KL Rahul b Jasprit Bumrah', isOut: true, runs: 72, balls: 81, fours: 9, sixes: 2, strikeRate: '88.9' },
        { id: 'b6', battingPosition: 6, name: 'Mitchell Marsh', playerRole: 'All-Rounder', battingHand: 'RHB', dismissal: 'c Yashasvi Jaiswal b Akash Deep', isOut: true, runs: 19, balls: 34, fours: 3, sixes: 0, strikeRate: '55.9' },
        { id: 'b7', battingPosition: 7, name: 'Alex Carey', playerRole: 'WK-Batter', battingHand: 'LHB', roleTag: 'WK', dismissal: 'not out', isOut: false, runs: 36, balls: 52, fours: 4, sixes: 0, strikeRate: '69.2' },
        { id: 'b8', battingPosition: 8, name: 'Pat Cummins', playerRole: 'Bowler', battingHand: 'RHB', roleTag: 'C', dismissal: 'b Ravindra Jadeja', isOut: true, runs: 12, balls: 24, fours: 1, sixes: 0, strikeRate: '50.0' },
        { id: 'b9', battingPosition: 9, name: 'Mitchell Starc', playerRole: 'Bowler', battingHand: 'LHB', dismissal: 'c Rishabh Pant b Jasprit Bumrah', isOut: true, runs: 4, balls: 10, fours: 0, sixes: 0, strikeRate: '40.0' },
        { id: 'b10', battingPosition: 10, name: 'Nathan Lyon', playerRole: 'Bowler', battingHand: 'RHB', dismissal: 'lbw b Ravindra Jadeja', isOut: true, runs: 2, balls: 5, fours: 0, sixes: 0, strikeRate: '40.0' },
        { id: 'b11', battingPosition: 11, name: 'Josh Hazlewood', playerRole: 'Bowler', battingHand: 'LHB', dismissal: 'c Rohit Sharma b Mohammed Siraj', isOut: true, runs: 0, balls: 2, fours: 0, sixes: 0, strikeRate: '0.0' },
      ],
      didNotBat: [],
      extras: { byes: 2, legByes: 4, wides: 1, noBalls: 1, total: 8 },
      fallOfWickets: [
        { wicketNumber: 1, score: 45, batterName: 'Nathan McSweeney', over: '14.2' },
        { wicketNumber: 2, score: 112, batterName: 'Usman Khawaja', over: '32.5' },
        { wicketNumber: 3, score: 164, batterName: 'Marnus Labuschagne', over: '48.1' },
        { wicketNumber: 4, score: 252, batterName: 'Steve Smith', over: '68.4' },
        { wicketNumber: 5, score: 283, batterName: 'Travis Head', over: '75.2' },
        { wicketNumber: 6, score: 312, batterName: 'Mitchell Marsh', over: '84.1' },
        { wicketNumber: 7, score: 330, batterName: 'Pat Cummins', over: '89.5' },
        { wicketNumber: 8, score: 338, batterName: 'Mitchell Starc', over: '92.3' },
        { wicketNumber: 9, score: 342, batterName: 'Nathan Lyon', over: '93.6' },
        { wicketNumber: 10, score: 342, batterName: 'Josh Hazlewood', over: '94.3' },
      ],
      bowlers: [
        { id: 'bw1', name: 'Jasprit Bumrah', overs: '24.0', maidens: 5, runs: 68, wickets: 4, economy: '2.83' },
        { id: 'bw2', name: 'Mohammed Siraj', overs: '21.3', maidens: 3, runs: 79, wickets: 2, economy: '3.67' },
        { id: 'bw3', name: 'Akash Deep', overs: '20.0', maidens: 2, runs: 84, wickets: 1, economy: '4.20' },
        { id: 'bw4', name: 'Ravindra Jadeja', overs: '21.0', maidens: 3, runs: 74, wickets: 3, economy: '3.52' },
        { id: 'bw5', name: 'Nitish Kumar Reddy', overs: '8.0', maidens: 1, runs: 31, wickets: 0, economy: '3.88' },
      ],
      partnerships: [
        { wicketNumber: 1, batterOne: 'Usman Khawaja', batterOneRuns: 22, batterOneBalls: 42, batterTwo: 'Nathan McSweeney', batterTwoRuns: 21, batterTwoBalls: 44, totalRuns: 45, totalBalls: 86 },
        { wicketNumber: 2, batterOne: 'Usman Khawaja', batterOneRuns: 26, batterOneBalls: 54, batterTwo: 'Marnus Labuschagne', batterTwoRuns: 39, batterTwoBalls: 56, totalRuns: 67, totalBalls: 110 },
        { wicketNumber: 3, batterOne: 'Marnus Labuschagne', batterOneRuns: 17, batterOneBalls: 56, batterTwo: 'Steve Smith', batterTwoRuns: 34, batterTwoBalls: 36, totalRuns: 52, totalBalls: 92 },
        { wicketNumber: 4, batterOne: 'Steve Smith', batterOneRuns: 30, batterOneBalls: 72, batterTwo: 'Travis Head', batterTwoRuns: 56, batterTwoBalls: 51, totalRuns: 88, totalBalls: 123 },
        { wicketNumber: 5, batterOne: 'Travis Head', batterOneRuns: 16, batterOneBalls: 30, batterTwo: 'Mitchell Marsh', batterTwoRuns: 14, batterTwoBalls: 12, totalRuns: 31, totalBalls: 42 },
        { wicketNumber: 6, batterOne: 'Mitchell Marsh', batterOneRuns: 5, batterOneBalls: 22, batterTwo: 'Alex Carey', batterTwoRuns: 23, batterTwoBalls: 31, totalRuns: 29, totalBalls: 53 },
        { wicketNumber: 7, batterOne: 'Alex Carey', batterOneRuns: 6, batterOneBalls: 10, batterTwo: 'Pat Cummins', batterTwoRuns: 12, batterTwoBalls: 24, totalRuns: 18, totalBalls: 34 },
        { wicketNumber: 8, batterOne: 'Alex Carey', batterOneRuns: 4, batterOneBalls: 6, batterTwo: 'Mitchell Starc', batterTwoRuns: 4, batterTwoBalls: 10, totalRuns: 8, totalBalls: 16 },
        { wicketNumber: 9, batterOne: 'Alex Carey', batterOneRuns: 2, batterOneBalls: 3, batterTwo: 'Nathan Lyon', batterTwoRuns: 2, batterTwoBalls: 5, totalRuns: 4, totalBalls: 8 },
        { wicketNumber: 10, batterOne: 'Alex Carey', batterOneRuns: 0, batterOneBalls: 2, batterTwo: 'Josh Hazlewood', batterTwoRuns: 0, batterTwoBalls: 2, totalRuns: 0, totalBalls: 4 },
      ],
    },
    {
      id: 'm-live-1-inn-2',
      inningsNumber: 2,
      label: 'India 1st Innings',
      battingTeamId: 'ind',
      bowlingTeamId: 'aus',
      runs: 268,
      wickets: 5,
      overs: '71.4',
      runRate: '3.74',
      isBatting: true,
      batters: [
        { id: 'ib1', battingPosition: 1, name: 'Yashasvi Jaiswal', playerRole: 'Opener', battingHand: 'LHB', dismissal: 'c Alex Carey b Mitchell Starc', isOut: true, runs: 24, balls: 38, fours: 4, sixes: 0, strikeRate: '63.2' },
        { id: 'ib2', battingPosition: 2, name: 'Rohit Sharma', playerRole: 'Opener', battingHand: 'RHB', roleTag: 'C', dismissal: 'c Alex Carey b Pat Cummins', isOut: true, runs: 18, balls: 32, fours: 2, sixes: 0, strikeRate: '56.3' },
        { id: 'ib3', battingPosition: 3, name: 'Shubman Gill', playerRole: 'Top-Order Batter', battingHand: 'RHB', dismissal: 'not out', isOut: false, isAtCrease: true, runs: 89, balls: 142, fours: 11, sixes: 1, strikeRate: '62.7' },
        { id: 'ib4', battingPosition: 4, name: 'Virat Kohli', playerRole: 'Middle-Order Batter', battingHand: 'RHB', dismissal: 'c Steve Smith b Pat Cummins', isOut: true, runs: 42, balls: 78, fours: 5, sixes: 0, strikeRate: '53.8' },
        { id: 'ib5', battingPosition: 5, name: 'KL Rahul', playerRole: 'Middle-Order Batter', battingHand: 'RHB', dismissal: 'lbw b Josh Hazlewood', isOut: true, runs: 31, balls: 64, fours: 4, sixes: 0, strikeRate: '48.4' },
        { id: 'ib6', battingPosition: 6, name: 'Rishabh Pant', playerRole: 'WK-Batter', battingHand: 'LHB', roleTag: 'WK', dismissal: 'c Mitchell Marsh b Pat Cummins', isOut: true, runs: 36, balls: 49, fours: 5, sixes: 1, strikeRate: '73.5' },
        { id: 'ib7', battingPosition: 7, name: 'Ravindra Jadeja', playerRole: 'All-Rounder', battingHand: 'LHB', dismissal: 'not out', isOut: false, isAtCrease: true, runs: 21, balls: 28, fours: 3, sixes: 0, strikeRate: '75.0' },
      ],
      didNotBat: ['Nitish Kumar Reddy', 'Akash Deep', 'Jasprit Bumrah', 'Mohammed Siraj'],
      extras: { byes: 1, legByes: 3, wides: 2, noBalls: 1, total: 7 },
      fallOfWickets: [
        { wicketNumber: 1, score: 32, batterName: 'Yashasvi Jaiswal', over: '8.2' },
        { wicketNumber: 2, score: 58, batterName: 'Rohit Sharma', over: '16.4' },
        { wicketNumber: 3, score: 136, batterName: 'Virat Kohli', over: '38.5' },
        { wicketNumber: 4, score: 184, batterName: 'KL Rahul', over: '51.2' },
        { wicketNumber: 5, score: 234, batterName: 'Rishabh Pant', over: '62.5' },
      ],
      bowlers: [
        { id: 'ab1', name: 'Mitchell Starc', overs: '17.0', maidens: 2, runs: 64, wickets: 1, economy: '3.76' },
        { id: 'ab2', name: 'Josh Hazlewood', overs: '16.4', maidens: 4, runs: 49, wickets: 1, economy: '2.94', isBowling: true },
        { id: 'ab3', name: 'Pat Cummins', overs: '18.0', maidens: 3, runs: 54, wickets: 3, economy: '3.00' },
        { id: 'ab4', name: 'Nathan Lyon', overs: '14.0', maidens: 1, runs: 66, wickets: 0, economy: '4.71' },
        { id: 'ab5', name: 'Mitchell Marsh', overs: '6.0', maidens: 0, runs: 31, wickets: 0, economy: '5.17' },
      ],
      partnerships: [
        { wicketNumber: 1, batterOne: 'Yashasvi Jaiswal', batterOneRuns: 24, batterOneBalls: 38, batterTwo: 'Rohit Sharma', batterTwoRuns: 7, batterTwoBalls: 12, totalRuns: 32, totalBalls: 50 },
        { wicketNumber: 2, batterOne: 'Rohit Sharma', batterOneRuns: 11, batterOneBalls: 20, batterTwo: 'Shubman Gill', batterTwoRuns: 15, batterTwoBalls: 28, totalRuns: 26, totalBalls: 48 },
        { wicketNumber: 3, batterOne: 'Shubman Gill', batterOneRuns: 35, batterOneBalls: 50, batterTwo: 'Virat Kohli', batterTwoRuns: 42, batterTwoBalls: 78, totalRuns: 78, totalBalls: 128 },
        { wicketNumber: 4, batterOne: 'Shubman Gill', batterOneRuns: 16, batterOneBalls: 24, batterTwo: 'KL Rahul', batterTwoRuns: 31, batterTwoBalls: 64, totalRuns: 48, totalBalls: 88 },
        { wicketNumber: 5, batterOne: 'Shubman Gill', batterOneRuns: 12, batterOneBalls: 22, batterTwo: 'Rishabh Pant', batterTwoRuns: 36, batterTwoBalls: 49, totalRuns: 50, totalBalls: 71 },
        { wicketNumber: 6, batterOne: 'Shubman Gill', batterOneRuns: 11, batterOneBalls: 18, batterTwo: 'Ravindra Jadeja', batterTwoRuns: 21, batterTwoBalls: 28, totalRuns: 34, totalBalls: 46, isCurrent: true },
      ],
    },
  ],
  overCommentary: [
    {
      inningsId: 'm-live-1-inn-2',
      overNumber: 70,
      bowlerName: 'Nathan Lyon',
      runsInOver: 8,
      wicketsInOver: 0,
      scoreAfterOver: 'IND 258/5',
      summary: 'Shubman Gill dances down to loft Lyon cleanly over mid-on as India move past 250.',
      deliveries: [
        { id: 'c1', ballNumber: '70.1', bowler: 'Nathan Lyon', batter: 'Shubman Gill', runs: 0, outcome: '0', text: 'Tossed up around off, defended softly into the off-side.' },
        { id: 'c2', ballNumber: '70.2', bowler: 'Nathan Lyon', batter: 'Shubman Gill', runs: 4, outcome: '4', isBoundary: true, text: 'FOUR! Uses his feet to the pitch and drives straight back past the non-striker.' },
        { id: 'c3', ballNumber: '70.3', bowler: 'Nathan Lyon', batter: 'Shubman Gill', runs: 1, outcome: '1', text: 'Turns with bounce from outside off, guided down to deep third.' },
        { id: 'c4', ballNumber: '70.4', bowler: 'Nathan Lyon', batter: 'Ravindra Jadeja', runs: 0, outcome: '0', text: 'Flatter trajectory on leg stump, nudged to short leg.' },
        { id: 'c5', ballNumber: '70.5', bowler: 'Nathan Lyon', batter: 'Ravindra Jadeja', runs: 2, outcome: '2', text: 'Punched through extra cover gap; Travis Head gives chase inside the rope.' },
        { id: 'c6', ballNumber: '70.6', bowler: 'Nathan Lyon', batter: 'Ravindra Jadeja', runs: 1, outcome: '1', text: 'Tucked off the pads behind square to retain strike.' },
      ],
    },
    {
      inningsId: 'm-live-1-inn-2',
      overNumber: 71,
      bowlerName: 'Pat Cummins',
      runsInOver: 6,
      wicketsInOver: 0,
      scoreAfterOver: 'IND 264/5',
      summary: 'Cummins tests the body with short-of-length seamers; Jadeja rides the bounce for four.',
      deliveries: [
        { id: 'c7', ballNumber: '71.1', bowler: 'Pat Cummins', batter: 'Ravindra Jadeja', runs: 0, outcome: '0', text: 'Hard length outside off, left alone on bounce to Alex Carey.' },
        { id: 'c8', ballNumber: '71.2', bowler: 'Pat Cummins', batter: 'Ravindra Jadeja', runs: 4, outcome: '4', isBoundary: true, text: 'FOUR! Short and wide enough, Jadeja climbs on top and cuts past backward point.' },
        { id: 'c9', ballNumber: '71.3', bowler: 'Pat Cummins', batter: 'Ravindra Jadeja', runs: 1, outcome: '1', text: 'Angles into the hip, tucked neatly into the vacant mid-wicket pocket.' },
        { id: 'c10', ballNumber: '71.4', bowler: 'Pat Cummins', batter: 'Shubman Gill', runs: 0, outcome: '0', text: 'Seam-up delivery nibbling away off the pitch; Gill shoulders arms.' },
        { id: 'c11', ballNumber: '71.5', bowler: 'Pat Cummins', batter: 'Shubman Gill', runs: 1, outcome: '1', text: 'Back of a length, steered with soft hands toward deep backward point.' },
        { id: 'c12', ballNumber: '71.6', bowler: 'Pat Cummins', batter: 'Ravindra Jadeja', runs: 0, outcome: '0', text: 'Full and straight on off, solid forward defensive block.' },
      ],
    },
    {
      inningsId: 'm-live-1-inn-2',
      overNumber: 72,
      bowlerName: 'Josh Hazlewood',
      runsInOver: 4,
      wicketsInOver: 0,
      scoreAfterOver: 'IND 268/5',
      summary: 'In-progress over · India trim the deficit to 74 runs ahead of the second new ball.',
      deliveries: [
        { id: 'c13', ballNumber: '72.1', bowler: 'Josh Hazlewood', batter: 'Shubman Gill', runs: 0, outcome: '0', text: 'Top-of-off channel, Gill covers the line cleanly.' },
        { id: 'c14', ballNumber: '72.2', bowler: 'Josh Hazlewood', batter: 'Shubman Gill', runs: 3, outcome: '3', text: 'Overpitched slightly; crisp straight drive slowed by the lush Gabba outfield.' },
        { id: 'c15', ballNumber: '72.3', bowler: 'Josh Hazlewood', batter: 'Ravindra Jadeja', runs: 1, outcome: '1', text: 'Dropped in front of cover for a brisk single.' },
        { id: 'c16', ballNumber: '72.4', bowler: 'Josh Hazlewood', batter: 'Shubman Gill', runs: 0, outcome: '0', text: 'Sharp lift off a length; Gill rides it down calmly under his eyes.' },
      ],
    },
    {
      inningsId: 'm-live-1-inn-1',
      overNumber: 94,
      bowlerName: 'Mohammed Siraj',
      runsInOver: 0,
      wicketsInOver: 1,
      scoreAfterOver: 'AUS 342/10',
      summary: 'Siraj wraps up the Australian innings in three balls; Alex Carey remains stranded on 36*.',
      deliveries: [
        { id: 'c17', ballNumber: '94.1', bowler: 'Mohammed Siraj', batter: 'Josh Hazlewood', runs: 0, outcome: '0', text: 'Full length angling across, Hazlewood pokes inside the line.' },
        { id: 'c18', ballNumber: '94.2', bowler: 'Mohammed Siraj', batter: 'Josh Hazlewood', runs: 0, outcome: '0', text: 'Sharp yorker-length delivery dug out back to the bowler.' },
        { id: 'c19', ballNumber: '94.3', bowler: 'Mohammed Siraj', batter: 'Josh Hazlewood', runs: 0, outcome: 'W', isWicket: true, dismissalType: 'Caught', text: 'OUT! Extra bounce takes the shoulder of the bat and pops safely to Rohit Sharma at second slip!' },
      ],
    },
  ],
  shotMapEvents: [],
  overSeriesByInnings: {
    'm-live-1-inn-1': buildOverSeries(
      [3, 4, 2, 5, 1, 6, 4, 2, 3, 5, 4, 6, 2, 1, 0, 5, 4, 3, 6, 4, 2, 5, 4, 3, 6, 4, 2, 3, 5, 4, 2, 4],
      [5, 11, 16, 23, 25, 28, 30, 31, 32],
    ),
    'm-live-1-inn-2': buildOverSeries(
      [2, 5, 3, 4, 1, 6, 4, 2, 5, 3, 6, 4, 2, 3, 5, 4, 7, 2, 4, 6, 3, 5, 8, 6, 4],
      [3, 8, 15, 20, 22],
    ),
  },
  headToHead: {
    sampleWindowLabel: 'Simulated Sample Series · Last 10 Meetings',
    totalSampleMeetings: 10,
    homeTeamWins: 4,
    awayTeamWins: 5,
    drawsOrTies: 1,
    recentMeetings: [
      { label: '2nd Test · Sample', venue: 'Adelaide Oval', result: 'India won by 42 runs' },
      { label: '1st Test · Sample', venue: 'Perth Stadium', result: 'India won by 118 runs' },
      { label: 'Sample Series Finale', venue: 'The Oval', result: 'Australia won by 6 wickets' },
    ],
    playerMatchups: [
      { id: 'hh1', batter: 'Shubman Gill', batterTeamId: 'ind', bowler: 'Pat Cummins', bowlerTeamId: 'aus', balls: 64, runs: 38, dismissals: 1, fours: 5, sixes: 0, strikeRate: '59.4', note: 'Simulated current-series sample' },
      { id: 'hh2', batter: 'Shubman Gill', batterTeamId: 'ind', bowler: 'Nathan Lyon', bowlerTeamId: 'aus', balls: 42, runs: 31, dismissals: 0, fours: 3, sixes: 1, strikeRate: '73.8', note: 'Simulated current-series sample' },
      { id: 'hh3', batter: 'Travis Head', batterTeamId: 'aus', bowler: 'Jasprit Bumrah', bowlerTeamId: 'ind', balls: 39, runs: 28, dismissals: 2, fours: 4, sixes: 1, strikeRate: '71.8', note: 'Simulated current-series sample' },
      { id: 'hh4', batter: 'Steve Smith', batterTeamId: 'aus', bowler: 'Ravindra Jadeja', bowlerTeamId: 'ind', balls: 55, runs: 27, dismissals: 2, fours: 2, sixes: 0, strikeRate: '49.1', note: 'Simulated current-series sample' },
    ],
  },
  playingXI: {
    aus: SQUAD_TEMPLATES.aus,
    ind: SQUAD_TEMPLATES.ind,
  },
};

const LIVE_2_DATA: MatchCentreData = {
  matchId: 'm-live-2',
  pitchNote: 'True Newlands batting surface with pace carry; slower cutters gripping slightly.',
  weatherNote: '21°C · Evening coastal breeze · Dew expected late',
  officialsNote: 'Simulated sample match scenario — figures are illustrative and not a real historical scorecard.',
  inningsDetails: [
    {
      id: 'm-live-2-inn-1',
      inningsNumber: 1,
      label: 'England Innings',
      battingTeamId: 'eng',
      bowlingTeamId: 'sa',
      runs: 194,
      wickets: 6,
      overs: '20.0',
      runRate: '9.70',
      batters: [
        { id: 'eb1', battingPosition: 1, name: 'Phil Salt', playerRole: 'Opener', battingHand: 'RHB', dismissal: 'c Aiden Markram b Kagiso Rabada', isOut: true, runs: 34, balls: 19, fours: 4, sixes: 2, strikeRate: '178.9' },
        { id: 'eb2', battingPosition: 2, name: 'Jos Buttler', playerRole: 'Opener', battingHand: 'RHB', roleTag: 'C · WK', dismissal: 'c David Miller b Anrich Nortje', isOut: true, runs: 68, balls: 39, fours: 7, sixes: 3, strikeRate: '174.4' },
        { id: 'eb3', battingPosition: 3, name: 'Will Jacks', playerRole: 'Top-Order Batter', battingHand: 'RHB', dismissal: 'b Keshav Maharaj', isOut: true, runs: 18, balls: 14, fours: 2, sixes: 1, strikeRate: '128.6' },
        { id: 'eb4', battingPosition: 4, name: 'Harry Brook', playerRole: 'Middle-Order Batter', battingHand: 'RHB', dismissal: 'c Tristan Stubbs b Kagiso Rabada', isOut: true, runs: 29, balls: 21, fours: 3, sixes: 1, strikeRate: '138.1' },
        { id: 'eb5', battingPosition: 5, name: 'Liam Livingstone', playerRole: 'Middle-Order Batter', battingHand: 'RHB', dismissal: 'c Heinrich Klaasen b Marco Jansen', isOut: true, runs: 22, balls: 14, fours: 1, sixes: 2, strikeRate: '157.1' },
        { id: 'eb6', battingPosition: 6, name: 'Jacob Bethell', playerRole: 'All-Rounder', battingHand: 'LHB', dismissal: 'b Anrich Nortje', isOut: true, runs: 9, balls: 7, fours: 1, sixes: 0, strikeRate: '128.6' },
        { id: 'eb7', battingPosition: 7, name: 'Sam Curran', playerRole: 'All-Rounder', battingHand: 'LHB', dismissal: 'not out', isOut: false, runs: 8, balls: 6, fours: 1, sixes: 0, strikeRate: '133.3' },
      ],
      didNotBat: ['Jamie Overton', 'Jofra Archer', 'Adil Rashid', 'Reece Topley'],
      extras: { byes: 0, legByes: 2, wides: 4, noBalls: 0, total: 6 },
      fallOfWickets: [
        { wicketNumber: 1, score: 54, batterName: 'Phil Salt', over: '5.1' },
        { wicketNumber: 2, score: 89, batterName: 'Will Jacks', over: '9.2' },
        { wicketNumber: 3, score: 141, batterName: 'Jos Buttler', over: '14.3' },
        { wicketNumber: 4, score: 158, batterName: 'Harry Brook', over: '16.4' },
        { wicketNumber: 5, score: 179, batterName: 'Liam Livingstone', over: '18.2' },
        { wicketNumber: 6, score: 189, batterName: 'Jacob Bethell', over: '19.3' },
      ],
      bowlers: [
        { id: 'sb1', name: 'Marco Jansen', overs: '4.0', maidens: 0, runs: 38, wickets: 1, economy: '9.50' },
        { id: 'sb2', name: 'Kagiso Rabada', overs: '4.0', maidens: 0, runs: 35, wickets: 2, economy: '8.75' },
        { id: 'sb3', name: 'Anrich Nortje', overs: '4.0', maidens: 0, runs: 44, wickets: 2, economy: '11.00' },
        { id: 'sb4', name: 'Keshav Maharaj', overs: '4.0', maidens: 0, runs: 34, wickets: 1, economy: '8.50' },
        { id: 'sb5', name: 'Tabraiz Shamsi', overs: '4.0', maidens: 0, runs: 41, wickets: 0, economy: '10.25' },
      ],
      partnerships: [
        { wicketNumber: 1, batterOne: 'Phil Salt', batterOneRuns: 34, batterOneBalls: 19, batterTwo: 'Jos Buttler', batterTwoRuns: 18, batterTwoBalls: 12, totalRuns: 54, totalBalls: 31 },
        { wicketNumber: 2, batterOne: 'Jos Buttler', batterOneRuns: 16, batterOneBalls: 11, batterTwo: 'Will Jacks', batterTwoRuns: 18, batterTwoBalls: 14, totalRuns: 35, totalBalls: 25 },
        { wicketNumber: 3, batterOne: 'Jos Buttler', batterOneRuns: 34, batterOneBalls: 16, batterTwo: 'Harry Brook', batterTwoRuns: 16, batterTwoBalls: 15, totalRuns: 52, totalBalls: 31 },
        { wicketNumber: 4, batterOne: 'Harry Brook', batterOneRuns: 13, batterOneBalls: 6, batterTwo: 'Liam Livingstone', batterTwoRuns: 4, batterTwoBalls: 7, totalRuns: 17, totalBalls: 13 },
        { wicketNumber: 5, batterOne: 'Liam Livingstone', batterOneRuns: 18, batterOneBalls: 7, batterTwo: 'Jacob Bethell', batterTwoRuns: 3, batterTwoBalls: 3, totalRuns: 21, totalBalls: 10 },
        { wicketNumber: 6, batterOne: 'Jacob Bethell', batterOneRuns: 6, batterOneBalls: 4, batterTwo: 'Sam Curran', batterTwoRuns: 8, batterTwoBalls: 6, totalRuns: 15, totalBalls: 10 },
      ],
    },
    {
      id: 'm-live-2-inn-2',
      inningsNumber: 2,
      label: 'South Africa Innings',
      battingTeamId: 'sa',
      bowlingTeamId: 'eng',
      runs: 148,
      wickets: 4,
      overs: '15.2',
      runRate: '9.65',
      isBatting: true,
      batters: [
        { id: 'sb_1', battingPosition: 1, name: 'Quinton de Kock', playerRole: 'Opener', battingHand: 'LHB', dismissal: 'c Phil Salt b Jofra Archer', isOut: true, runs: 28, balls: 18, fours: 4, sixes: 1, strikeRate: '155.6' },
        { id: 'sb_2', battingPosition: 2, name: 'Reeza Hendricks', playerRole: 'Opener', battingHand: 'RHB', dismissal: 'b Sam Curran', isOut: true, runs: 19, balls: 15, fours: 3, sixes: 0, strikeRate: '126.7' },
        { id: 'sb_3', battingPosition: 3, name: 'Aiden Markram', playerRole: 'Top-Order Batter', battingHand: 'RHB', roleTag: 'C', dismissal: 'c Jos Buttler b Adil Rashid', isOut: true, runs: 24, balls: 17, fours: 2, sixes: 1, strikeRate: '141.2' },
        { id: 'sb_4', battingPosition: 4, name: 'Tristan Stubbs', playerRole: 'Middle-Order Batter', battingHand: 'RHB', dismissal: 'c Harry Brook b Jofra Archer', isOut: true, runs: 14, balls: 11, fours: 2, sixes: 0, strikeRate: '127.3' },
        { id: 'sb_5', battingPosition: 5, name: 'Heinrich Klaasen', playerRole: 'WK-Batter', battingHand: 'RHB', roleTag: 'WK', dismissal: 'not out', isOut: false, isAtCrease: true, runs: 54, balls: 26, fours: 4, sixes: 4, strikeRate: '207.7' },
        { id: 'sb_6', battingPosition: 6, name: 'David Miller', playerRole: 'Middle-Order Batter', battingHand: 'LHB', dismissal: 'not out', isOut: false, isAtCrease: true, runs: 5, balls: 5, fours: 1, sixes: 0, strikeRate: '100.0' },
      ],
      didNotBat: ['Marco Jansen', 'Kagiso Rabada', 'Anrich Nortje', 'Keshav Maharaj', 'Tabraiz Shamsi'],
      extras: { byes: 0, legByes: 1, wides: 3, noBalls: 0, total: 4 },
      fallOfWickets: [
        { wicketNumber: 1, score: 42, batterName: 'Quinton de Kock', over: '4.3' },
        { wicketNumber: 2, score: 57, batterName: 'Reeza Hendricks', over: '6.4' },
        { wicketNumber: 3, score: 88, batterName: 'Aiden Markram', over: '9.5' },
        { wicketNumber: 4, score: 112, batterName: 'Tristan Stubbs', over: '12.1' },
      ],
      bowlers: [
        { id: 'ebw1', name: 'Jofra Archer', overs: '3.2', maidens: 0, runs: 29, wickets: 2, economy: '8.70', isBowling: true },
        { id: 'ebw2', name: 'Reece Topley', overs: '3.0', maidens: 0, runs: 31, wickets: 0, economy: '10.33' },
        { id: 'ebw3', name: 'Sam Curran', overs: '3.0', maidens: 0, runs: 32, wickets: 1, economy: '10.67' },
        { id: 'ebw4', name: 'Adil Rashid', overs: '4.0', maidens: 0, runs: 33, wickets: 1, economy: '8.25' },
        { id: 'ebw5', name: 'Liam Livingstone', overs: '2.0', maidens: 0, runs: 22, wickets: 0, economy: '11.00' },
      ],
      partnerships: [
        { wicketNumber: 1, batterOne: 'Quinton de Kock', batterOneRuns: 28, batterOneBalls: 18, batterTwo: 'Reeza Hendricks', batterTwoRuns: 13, batterTwoBalls: 9, totalRuns: 42, totalBalls: 27 },
        { wicketNumber: 2, batterOne: 'Reeza Hendricks', batterOneRuns: 6, batterOneBalls: 6, batterTwo: 'Aiden Markram', batterTwoRuns: 9, batterTwoBalls: 7, totalRuns: 15, totalBalls: 13 },
        { wicketNumber: 3, batterOne: 'Aiden Markram', batterOneRuns: 15, batterOneBalls: 10, batterTwo: 'Tristan Stubbs', batterTwoRuns: 14, batterTwoBalls: 9, totalRuns: 31, totalBalls: 19 },
        { wicketNumber: 4, batterOne: 'Tristan Stubbs', batterOneRuns: 0, batterOneBalls: 2, batterTwo: 'Heinrich Klaasen', batterTwoRuns: 23, batterTwoBalls: 12, totalRuns: 24, totalBalls: 14 },
        { wicketNumber: 5, batterOne: 'Heinrich Klaasen', batterOneRuns: 31, batterOneBalls: 14, batterTwo: 'David Miller', batterTwoRuns: 5, batterTwoBalls: 5, totalRuns: 36, totalBalls: 19, isCurrent: true },
      ],
    },
  ],
  overCommentary: [
    {
      inningsId: 'm-live-2-inn-2',
      overNumber: 14,
      bowlerName: 'Adil Rashid',
      runsInOver: 11,
      wicketsInOver: 0,
      scoreAfterOver: 'SA 131/4',
      summary: 'Klaasen muscles a googly over deep mid-wicket to keep South Africa in the hunt.',
      deliveries: [
        { id: 'l2c1', ballNumber: '14.1', bowler: 'Adil Rashid', batter: 'Heinrich Klaasen', runs: 1, outcome: '1', text: 'Tossed up on middle, eased down to long-on.' },
        { id: 'l2c2', ballNumber: '14.2', bowler: 'Adil Rashid', batter: 'David Miller', runs: 0, outcome: '0', text: 'Sharp legbreak beats the outside edge as Miller pushes forward.' },
        { id: 'l2c3', ballNumber: '14.3', bowler: 'Adil Rashid', batter: 'David Miller', runs: 1, outcome: '1', text: 'Worked into the gap at deep cover.' },
        { id: 'l2c4', ballNumber: '14.4', bowler: 'Adil Rashid', batter: 'Heinrich Klaasen', runs: 6, outcome: '6', isBoundary: true, text: 'SIX! Clears his front leg and launches clean over deep mid-wicket!' },
        { id: 'l2c5', ballNumber: '14.5', bowler: 'Adil Rashid', batter: 'Heinrich Klaasen', runs: 2, outcome: '2', text: 'Drilled firmly into the long-off pocket for a quick brace.' },
        { id: 'l2c6', ballNumber: '14.6', bowler: 'Adil Rashid', batter: 'Heinrich Klaasen', runs: 1, outcome: '1', text: 'Guided off the back foot to short third.' },
      ],
    },
    {
      inningsId: 'm-live-2-inn-2',
      overNumber: 15,
      bowlerName: 'Sam Curran',
      runsInOver: 12,
      wicketsInOver: 0,
      scoreAfterOver: 'SA 143/4',
      summary: 'Klaasen brings up a 24-ball half-century; 52 needed from the last 5 overs.',
      deliveries: [
        { id: 'l2c7', ballNumber: '15.1', bowler: 'Sam Curran', batter: 'Heinrich Klaasen', runs: 4, outcome: '4', isBoundary: true, text: 'FOUR! Slower cutter outside off, flat-batted past extra cover.' },
        { id: 'l2c8', ballNumber: '15.2', bowler: 'Sam Curran', batter: 'Heinrich Klaasen', runs: 1, outcome: '1', extrasLabel: 'WD', text: 'Wide down the leg side under pressure.' },
        { id: 'l2c9', ballNumber: '15.3', bowler: 'Sam Curran', batter: 'Heinrich Klaasen', runs: 1, outcome: '1', text: 'Squeezed down to long-off for a rapid single.' },
        { id: 'l2c10', ballNumber: '15.4', bowler: 'Sam Curran', batter: 'David Miller', runs: 4, outcome: '4', isBoundary: true, text: 'FOUR! Half-volley on off, punched crisp and straight past the bowler.' },
        { id: 'l2c11', ballNumber: '15.5', bowler: 'Sam Curran', batter: 'David Miller', runs: 0, outcome: '0', text: 'Clever back-of-the-hand slower ball; Miller checks his swing.' },
        { id: 'l2c12', ballNumber: '15.6', bowler: 'Sam Curran', batter: 'David Miller', runs: 2, outcome: '2', text: 'Whipped wide of deep square leg; Klaasen races back for two.' },
      ],
    },
    {
      inningsId: 'm-live-2-inn-2',
      overNumber: 16,
      bowlerName: 'Jofra Archer',
      runsInOver: 5,
      wicketsInOver: 0,
      scoreAfterOver: 'SA 148/4',
      summary: 'In-progress over · Archer hits 148 kph as South Africa need 47 from 28 balls.',
      deliveries: [
        { id: 'l2c13', ballNumber: '16.1', bowler: 'Jofra Archer', batter: 'Heinrich Klaasen', runs: 4, outcome: '4', isBoundary: true, text: 'FOUR! Blistering pace angled in, Klaasen whips inside-out past mid-off.' },
        { id: 'l2c14', ballNumber: '16.2', bowler: 'Jofra Archer', batter: 'Heinrich Klaasen', runs: 1, outcome: '1', text: 'Yorker-length follow-up dug out toward mid-on.' },
      ],
    },
  ],
  shotMapEvents: [],
  overSeriesByInnings: {
    'm-live-2-inn-1': buildOverSeries(
      [8, 11, 10, 12, 13, 6, 8, 9, 10, 8, 12, 11, 10, 14, 9, 8, 9, 12, 10, 5],
      [5, 9, 15, 17, 19, 20],
    ),
    'm-live-2-inn-2': buildOverSeries(
      [7, 9, 12, 10, 4, 8, 7, 11, 13, 7, 10, 9, 13, 11, 12, 5],
      [5, 7, 10, 13],
    ),
  },
  headToHead: {
    sampleWindowLabel: 'Simulated Sample T20I Window · 10 Meetings',
    totalSampleMeetings: 10,
    homeTeamWins: 5,
    awayTeamWins: 5,
    drawsOrTies: 0,
    recentMeetings: [
      { label: '1st T20I · Sample', venue: 'Kingsmead, Durban', result: 'England won by 4 wickets' },
      { label: 'Sample Series Match', venue: 'SuperSport Park', result: 'South Africa won by 19 runs' },
      { label: 'Sample Cup Tie', venue: 'Newlands, Cape Town', result: 'South Africa won by 7 runs' },
    ],
    playerMatchups: [
      { id: 'l2h1', batter: 'Heinrich Klaasen', batterTeamId: 'sa', bowler: 'Adil Rashid', bowlerTeamId: 'eng', balls: 26, runs: 44, dismissals: 1, fours: 3, sixes: 4, strikeRate: '169.2', note: 'Simulated T20I sample matchup' },
      { id: 'l2h2', batter: 'Jos Buttler', batterTeamId: 'eng', bowler: 'Kagiso Rabada', bowlerTeamId: 'sa', balls: 34, runs: 51, dismissals: 2, fours: 6, sixes: 2, strikeRate: '150.0', note: 'Simulated T20I sample matchup' },
      { id: 'l2h3', batter: 'Quinton de Kock', batterTeamId: 'sa', bowler: 'Jofra Archer', bowlerTeamId: 'eng', balls: 22, runs: 29, dismissals: 2, fours: 4, sixes: 1, strikeRate: '131.8', note: 'Simulated T20I sample matchup' },
    ],
  },
  playingXI: {
    sa: SQUAD_TEMPLATES.sa,
    eng: SQUAD_TEMPLATES.eng,
  },
};

const LIVE_3_DATA: MatchCentreData = {
  matchId: 'm-live-3',
  pitchNote: 'Classic Wankhede red-soil surface; heavy evening dew helping batters chase.',
  weatherNote: '28°C · Humid coastal air · Dew factor high',
  officialsNote: 'Simulated sample match scenario — figures are illustrative and not a real historical scorecard.',
  inningsDetails: [
    {
      id: 'm-live-3-inn-1',
      inningsNumber: 1,
      label: 'Royal Challengers Innings',
      battingTeamId: 'rcb',
      bowlingTeamId: 'mi',
      runs: 182,
      wickets: 7,
      overs: '20.0',
      runRate: '9.10',
      batters: [
        { id: 'rb1', battingPosition: 1, name: 'Phil Salt', playerRole: 'Opener', battingHand: 'RHB', dismissal: 'b Trent Boult', isOut: true, runs: 26, balls: 16, fours: 4, sixes: 1, strikeRate: '162.5' },
        { id: 'rb2', battingPosition: 2, name: 'Virat Kohli', playerRole: 'Opener', battingHand: 'RHB', dismissal: 'c Tilak Varma b Jasprit Bumrah', isOut: true, runs: 71, balls: 45, fours: 7, sixes: 3, strikeRate: '157.8' },
        { id: 'rb3', battingPosition: 3, name: 'Rajat Patidar', playerRole: 'Top-Order Batter', battingHand: 'RHB', roleTag: 'C', dismissal: 'c Suryakumar Yadav b Mitchell Santner', isOut: true, runs: 31, balls: 20, fours: 2, sixes: 2, strikeRate: '155.0' },
        { id: 'rb4', battingPosition: 4, name: 'Liam Livingstone', playerRole: 'Middle-Order Batter', battingHand: 'RHB', dismissal: 'c Hardik Pandya b Jasprit Bumrah', isOut: true, runs: 19, balls: 13, fours: 1, sixes: 1, strikeRate: '146.2' },
        { id: 'rb5', battingPosition: 5, name: 'Jitesh Sharma', playerRole: 'WK-Batter', battingHand: 'RHB', roleTag: 'WK', dismissal: 'b Hardik Pandya', isOut: true, runs: 14, balls: 11, fours: 2, sixes: 0, strikeRate: '127.3' },
        { id: 'rb6', battingPosition: 6, name: 'Tim David', playerRole: 'Middle-Order Batter', battingHand: 'RHB', dismissal: 'c Rohit Sharma b Jasprit Bumrah', isOut: true, runs: 11, balls: 8, fours: 1, sixes: 1, strikeRate: '137.5' },
        { id: 'rb7', battingPosition: 7, name: 'Krunal Pandya', playerRole: 'All-Rounder', battingHand: 'LHB', dismissal: 'b Trent Boult', isOut: true, runs: 4, balls: 5, fours: 0, sixes: 0, strikeRate: '80.0' },
        { id: 'rb8', battingPosition: 8, name: 'Bhuvneshwar Kumar', playerRole: 'Bowler', battingHand: 'RHB', dismissal: 'not out', isOut: false, runs: 1, balls: 2, fours: 0, sixes: 0, strikeRate: '50.0' },
      ],
      didNotBat: ['Josh Hazlewood', 'Yash Dayal', 'Suyash Sharma'],
      extras: { byes: 0, legByes: 2, wides: 3, noBalls: 0, total: 5 },
      fallOfWickets: [
        { wicketNumber: 1, score: 42, batterName: 'Phil Salt', over: '4.4' },
        { wicketNumber: 2, score: 108, batterName: 'Rajat Patidar', over: '11.2' },
        { wicketNumber: 3, score: 139, batterName: 'Virat Kohli', over: '14.5' },
        { wicketNumber: 4, score: 152, batterName: 'Liam Livingstone', over: '16.3' },
        { wicketNumber: 5, score: 166, batterName: 'Jitesh Sharma', over: '18.1' },
        { wicketNumber: 6, score: 177, batterName: 'Tim David', over: '19.1' },
        { wicketNumber: 7, score: 181, batterName: 'Krunal Pandya', over: '19.5' },
      ],
      bowlers: [
        { id: 'mb1', name: 'Trent Boult', overs: '4.0', maidens: 0, runs: 38, wickets: 2, economy: '9.50' },
        { id: 'mb2', name: 'Deepak Chahar', overs: '4.0', maidens: 0, runs: 41, wickets: 0, economy: '10.25' },
        { id: 'mb3', name: 'Jasprit Bumrah', overs: '4.0', maidens: 0, runs: 22, wickets: 3, economy: '5.50' },
        { id: 'mb4', name: 'Mitchell Santner', overs: '4.0', maidens: 0, runs: 37, wickets: 1, economy: '9.25' },
        { id: 'mb5', name: 'Hardik Pandya', overs: '4.0', maidens: 0, runs: 42, wickets: 1, economy: '10.50' },
      ],
      partnerships: [
        { wicketNumber: 1, batterOne: 'Phil Salt', batterOneRuns: 26, batterOneBalls: 16, batterTwo: 'Virat Kohli', batterTwoRuns: 15, batterTwoBalls: 12, totalRuns: 42, totalBalls: 28 },
        { wicketNumber: 2, batterOne: 'Virat Kohli', batterOneRuns: 34, batterOneBalls: 20, batterTwo: 'Rajat Patidar', batterTwoRuns: 31, batterTwoBalls: 20, totalRuns: 66, totalBalls: 40 },
        { wicketNumber: 3, batterOne: 'Virat Kohli', batterOneRuns: 22, batterOneBalls: 13, batterTwo: 'Liam Livingstone', batterTwoRuns: 8, batterTwoBalls: 8, totalRuns: 31, totalBalls: 21 },
        { wicketNumber: 4, batterOne: 'Liam Livingstone', batterOneRuns: 11, batterOneBalls: 5, batterTwo: 'Jitesh Sharma', batterTwoRuns: 2, batterTwoBalls: 5, totalRuns: 13, totalBalls: 10 },
        { wicketNumber: 5, batterOne: 'Jitesh Sharma', batterOneRuns: 12, batterOneBalls: 6, batterTwo: 'Tim David', batterTwoRuns: 2, batterTwoBalls: 4, totalRuns: 14, totalBalls: 10 },
        { wicketNumber: 6, batterOne: 'Tim David', batterOneRuns: 9, batterOneBalls: 4, batterTwo: 'Krunal Pandya', batterTwoRuns: 2, batterTwoBalls: 2, totalRuns: 11, totalBalls: 6 },
        { wicketNumber: 7, batterOne: 'Krunal Pandya', batterOneRuns: 2, batterOneBalls: 3, batterTwo: 'Bhuvneshwar Kumar', batterTwoRuns: 1, batterTwoBalls: 1, totalRuns: 4, totalBalls: 4 },
        { wicketNumber: 8, batterOne: 'Bhuvneshwar Kumar', batterOneRuns: 0, batterOneBalls: 1, batterTwo: 'Josh Hazlewood', batterTwoRuns: 0, batterTwoBalls: 0, totalRuns: 1, totalBalls: 1 },
      ],
    },
    {
      id: 'm-live-3-inn-2',
      inningsNumber: 2,
      label: 'Mumbai Indians Innings',
      battingTeamId: 'mi',
      bowlingTeamId: 'rcb',
      runs: 112,
      wickets: 2,
      overs: '11.3',
      runRate: '9.74',
      isBatting: true,
      batters: [
        { id: 'mi_1', battingPosition: 1, name: 'Rohit Sharma', playerRole: 'Opener', battingHand: 'RHB', dismissal: 'c Phil Salt b Josh Hazlewood', isOut: true, runs: 32, balls: 21, fours: 5, sixes: 1, strikeRate: '152.4' },
        { id: 'mi_2', battingPosition: 2, name: 'Ryan Rickelton', playerRole: 'Opener', battingHand: 'LHB', roleTag: 'WK', dismissal: 'lbw b Bhuvneshwar Kumar', isOut: true, runs: 18, balls: 14, fours: 3, sixes: 0, strikeRate: '128.6' },
        { id: 'mi_3', battingPosition: 3, name: 'Suryakumar Yadav', playerRole: 'Top-Order Batter', battingHand: 'RHB', dismissal: 'not out', isOut: false, isAtCrease: true, runs: 47, balls: 24, fours: 5, sixes: 3, strikeRate: '195.8' },
        { id: 'mi_4', battingPosition: 4, name: 'Tilak Varma', playerRole: 'Middle-Order Batter', battingHand: 'LHB', dismissal: 'not out', isOut: false, isAtCrease: true, runs: 11, balls: 10, fours: 1, sixes: 0, strikeRate: '110.0' },
      ],
      didNotBat: ['Hardik Pandya', 'Naman Dhir', 'Mitchell Santner', 'Deepak Chahar', 'Trent Boult', 'Jasprit Bumrah', 'Vignesh Puthur'],
      extras: { byes: 0, legByes: 1, wides: 3, noBalls: 0, total: 4 },
      fallOfWickets: [
        { wicketNumber: 1, score: 41, batterName: 'Ryan Rickelton', over: '4.1' },
        { wicketNumber: 2, score: 78, batterName: 'Rohit Sharma', over: '7.5' },
      ],
      bowlers: [
        { id: 'rcb_b1', name: 'Bhuvneshwar Kumar', overs: '3.0', maidens: 0, runs: 26, wickets: 1, economy: '8.67' },
        { id: 'rcb_b2', name: 'Josh Hazlewood', overs: '3.0', maidens: 0, runs: 24, wickets: 1, economy: '8.00' },
        { id: 'rcb_b3', name: 'Yash Dayal', overs: '2.3', maidens: 0, runs: 29, wickets: 0, economy: '11.60', isBowling: true },
        { id: 'rcb_b4', name: 'Krunal Pandya', overs: '2.0', maidens: 0, runs: 18, wickets: 0, economy: '9.00' },
        { id: 'rcb_b5', name: 'Liam Livingstone', overs: '1.0', maidens: 0, runs: 14, wickets: 0, economy: '14.00' },
      ],
      partnerships: [
        { wicketNumber: 1, batterOne: 'Rohit Sharma', batterOneRuns: 22, batterOneBalls: 11, batterTwo: 'Ryan Rickelton', batterTwoRuns: 18, batterTwoBalls: 14, totalRuns: 41, totalBalls: 25 },
        { wicketNumber: 2, batterOne: 'Rohit Sharma', batterOneRuns: 10, batterOneBalls: 10, batterTwo: 'Suryakumar Yadav', batterTwoRuns: 26, batterTwoBalls: 12, totalRuns: 37, totalBalls: 22 },
        { wicketNumber: 3, batterOne: 'Suryakumar Yadav', batterOneRuns: 21, batterOneBalls: 12, batterTwo: 'Tilak Varma', batterTwoRuns: 11, batterTwoBalls: 10, totalRuns: 34, totalBalls: 22, isCurrent: true },
      ],
    },
  ],
  overCommentary: [
    {
      inningsId: 'm-live-3-inn-2',
      overNumber: 11,
      bowlerName: 'Liam Livingstone',
      runsInOver: 14,
      wicketsInOver: 0,
      scoreAfterOver: 'MI 104/2',
      summary: 'Suryakumar sweeps behind square and lofts inside-out as MI cross 100 inside 11 overs.',
      deliveries: [
        { id: 'l3c1', ballNumber: '11.1', bowler: 'Liam Livingstone', batter: 'Suryakumar Yadav', runs: 6, outcome: '6', isBoundary: true, text: 'SIX! Trademark wristy pickup flick sailed high over deep fine leg!' },
        { id: 'l3c2', ballNumber: '11.2', bowler: 'Liam Livingstone', batter: 'Suryakumar Yadav', runs: 1, outcome: '1', text: 'Driven along the carpet to long-off.' },
        { id: 'l3c3', ballNumber: '11.3', bowler: 'Liam Livingstone', batter: 'Tilak Varma', runs: 1, outcome: '1', text: 'Punched into the gap at deep cover.' },
        { id: 'l3c4', ballNumber: '11.4', bowler: 'Liam Livingstone', batter: 'Suryakumar Yadav', runs: 4, outcome: '4', isBoundary: true, text: 'FOUR! Backs away and carves over backward point.' },
        { id: 'l3c5', ballNumber: '11.5', bowler: 'Liam Livingstone', batter: 'Suryakumar Yadav', runs: 1, outcome: '1', text: 'Nudged toward short mid-wicket for a quick single.' },
        { id: 'l3c6', ballNumber: '11.6', bowler: 'Liam Livingstone', batter: 'Tilak Varma', runs: 1, outcome: '1', text: 'Tucked off the pads to retain strike.' },
      ],
    },
    {
      inningsId: 'm-live-3-inn-2',
      overNumber: 12,
      bowlerName: 'Yash Dayal',
      runsInOver: 8,
      wicketsInOver: 0,
      scoreAfterOver: 'MI 112/2',
      summary: 'In-progress over · Mumbai need 71 runs from 51 balls with 8 wickets in hand.',
      deliveries: [
        { id: 'l3c7', ballNumber: '12.1', bowler: 'Yash Dayal', batter: 'Tilak Varma', runs: 4, outcome: '4', isBoundary: true, text: 'FOUR! Width outside off, slapped firmly through cover-point.' },
        { id: 'l3c8', ballNumber: '12.2', bowler: 'Yash Dayal', batter: 'Tilak Varma', runs: 1, outcome: '1', text: 'Angled into the pads, clipped to deep square.' },
        { id: 'l3c9', ballNumber: '12.3', bowler: 'Yash Dayal', batter: 'Suryakumar Yadav', runs: 3, outcome: '3', text: 'Opened the face late and ran hard three to deep third.' },
      ],
    },
  ],
  shotMapEvents: [],
  overSeriesByInnings: {
    'm-live-3-inn-1': buildOverSeries(
      [9, 10, 12, 8, 6, 11, 8, 9, 10, 12, 13, 9, 8, 10, 7, 9, 8, 11, 7, 5],
      [5, 12, 15, 17, 19, 20],
    ),
    'm-live-3-inn-2': buildOverSeries(
      [8, 11, 9, 10, 6, 12, 11, 9, 7, 7, 14, 8],
      [5, 8],
    ),
  },
  headToHead: {
    sampleWindowLabel: 'Simulated Franchise T20 Sample · 10 Meetings',
    totalSampleMeetings: 10,
    homeTeamWins: 6,
    awayTeamWins: 4,
    drawsOrTies: 0,
    recentMeetings: [
      { label: 'League Clash · Sample', venue: 'Wankhede Stadium', result: 'Mumbai Indians won by 5 wickets' },
      { label: 'Reverse Fixture · Sample', venue: 'M. Chinnaswamy Stadium', result: 'Royal Challengers won by 14 runs' },
    ],
    playerMatchups: [
      { id: 'l3h1', batter: 'Virat Kohli', batterTeamId: 'rcb', bowler: 'Jasprit Bumrah', bowlerTeamId: 'mi', balls: 32, runs: 39, dismissals: 2, fours: 5, sixes: 1, strikeRate: '121.9', note: 'Simulated franchise sample' },
      { id: 'l3h2', batter: 'Suryakumar Yadav', batterTeamId: 'mi', bowler: 'Josh Hazlewood', bowlerTeamId: 'rcb', balls: 18, runs: 29, dismissals: 0, fours: 4, sixes: 1, strikeRate: '161.1', note: 'Simulated franchise sample' },
    ],
  },
  playingXI: {
    mi: SQUAD_TEMPLATES.mi,
    rcb: SQUAD_TEMPLATES.rcb,
  },
};

function createSummaryMatchCentre(match: Match): MatchCentreData {
  const homeTeam = TEAMS.find((t) => t.id === match.homeTeamId);
  const awayTeam = TEAMS.find((t) => t.id === match.awayTeamId);
  const homeSquad = SQUAD_TEMPLATES[match.homeTeamId] ?? SQUAD_TEMPLATES.ind;
  const awaySquad = SQUAD_TEMPLATES[match.awayTeamId] ?? SQUAD_TEMPLATES.aus;

  const isMultiInningsTest = match.id === 'm-comp-1';

  const buildInningsDetail = (
    idx: number,
    inningsNumber: number,
    label: string,
    battingTeamId: string,
    bowlingTeamId: string,
    runs: number,
    wickets: number,
    overs: string,
    runRate: string,
    isBatting?: boolean,
  ): InningsDetail => {
    const batSquad = SQUAD_TEMPLATES[battingTeamId] ?? homeSquad;
    const bowlSquad = SQUAD_TEMPLATES[bowlingTeamId] ?? awaySquad;

    const extrasTotal = Math.min(12, Math.max(4, Math.round(runs * 0.03)));
    const legByes = 2;
    const byes = 1;
    const wides = Math.max(1, extrasTotal - legByes - byes);
    const batterBudget = runs - extrasTotal;

    const batterCount = Math.min(11, Math.max(4, wickets + 2));
    const weights = [0.22, 0.16, 0.24, 0.14, 0.09, 0.06, 0.04, 0.02, 0.015, 0.01, 0.005].slice(
      0,
      batterCount,
    );
    const weightSum = weights.reduce((a, b) => a + b, 0);

    let allocated = 0;
    const batters = batSquad.slice(0, batterCount).map((player, bIdx) => {
      const isLast = bIdx === batterCount - 1;
      const r = isLast
        ? Math.max(0, batterBudget - allocated)
        : Math.max(2, Math.round((batterBudget * weights[bIdx]) / weightSum));
      if (!isLast) allocated += r;
      const rawBalls = Math.max(r > 0 ? Math.round(r * (match.format === 'TEST' ? 1.55 : 0.72)) : 3, 2);
      const fours = Math.floor(r / 11);
      const sixes = match.format === 'TEST' ? Math.floor(r / 45) : Math.floor(r / 24);
      const isOut = bIdx < wickets;
      const remRuns = Math.max(0, r - fours * 4 - sixes * 6);
      const minBalls = fours + sixes + (isOut ? 1 : 0) + Math.ceil(remRuns / 3);
      const balls = Math.max(rawBalls, minBalls);
      const bowlerName = bowlSquad[7 + (bIdx % 4)]?.name ?? 'Bowler';
      return {
        id: `${match.id}-inn${inningsNumber}-b${bIdx}`,
        battingPosition: player.battingPosition,
        name: player.name,
        playerRole: player.role,
        battingHand: player.battingHand,
        roleTag: player.tag,
        dismissal: isOut ? `c & b ${bowlerName}` : 'not out',
        isOut,
        isAtCrease: Boolean(isBatting && !isOut),
        runs: r,
        balls,
        fours,
        sixes,
        strikeRate: ((r / balls) * 100).toFixed(1),
      };
    });

    const overParts = overs.split('.');
    const wholeOvers = Number(overParts[0] || 20);
    const remBalls = Number(overParts[1] || 0);
    const bowlersCount = 5;
    const baseOversPerBowler = Math.floor(wholeOvers / bowlersCount);
    let extraWhole = wholeOvers % bowlersCount;
    const bowlerTargetRuns = runs - byes - legByes;
    let allocatedBowlRuns = 0;
    let allocatedWkts = 0;

    const bowlers = bowlSquad.slice(6, 11).map((player, bwIdx) => {
      const isLast = bwIdx === bowlersCount - 1;
      const wAdd = extraWhole > 0 ? 1 : 0;
      if (extraWhole > 0) extraWhole -= 1;
      const ovWhole = baseOversPerBowler + wAdd;
      const ovStr = isLast && remBalls > 0 ? `${ovWhole}.${remBalls}` : `${ovWhole}.0`;
      const ovDecimal = ovWhole + (isLast ? remBalls / 6 : 0);
      const conceded = isLast
        ? Math.max(0, bowlerTargetRuns - allocatedBowlRuns)
        : Math.round(bowlerTargetRuns / bowlersCount);
      if (!isLast) allocatedBowlRuns += conceded;
      const wkts = isLast
        ? Math.max(0, wickets - allocatedWkts)
        : Math.min(wickets - allocatedWkts, bwIdx % 2 === 0 ? 2 : 1);
      if (!isLast) allocatedWkts += wkts;

      return {
        id: `${match.id}-inn${inningsNumber}-bw${bwIdx}`,
        name: player.name,
        overs: ovStr,
        maidens: match.format === 'TEST' ? (bwIdx % 2 === 0 ? 2 : 1) : 0,
        runs: conceded,
        wickets: wkts,
        economy: ovDecimal > 0 ? (conceded / ovDecimal).toFixed(2) : '0.00',
      };
    });

    const fallOfWickets = Array.from({ length: wickets }, (_, fIdx) => ({
      wicketNumber: fIdx + 1,
      score: Math.min(runs, Math.round(((fIdx + 1) / Math.max(wickets, 1)) * (runs - 6))),
      batterName: batters[fIdx]?.name ?? `Batter ${fIdx + 1}`,
      over: `${Math.max(1, Math.round(((fIdx + 1) / Math.max(wickets, 1)) * wholeOvers))}.2`,
    }));

    const partnerships = Array.from({ length: Math.max(1, wickets) }, (_, pIdx) => {
      const prevScore = pIdx === 0 ? 0 : (fallOfWickets[pIdx - 1]?.score ?? 0);
      const nextScore = pIdx < fallOfWickets.length ? fallOfWickets[pIdx].score : runs;
      const pRuns = Math.max(2, nextScore - prevScore);
      const b1 = batters[pIdx]?.name ?? 'Batter A';
      const b2 = batters[Math.min(pIdx + 1, batters.length - 1)]?.name ?? 'Batter B';
      const b1Runs = Math.ceil(pRuns * 0.55);
      const b2Runs = pRuns - b1Runs;
      return {
        wicketNumber: pIdx + 1,
        batterOne: b1,
        batterOneRuns: b1Runs,
        batterOneBalls: Math.max(4, Math.round(b1Runs * 0.85)),
        batterTwo: b2,
        batterTwoRuns: b2Runs,
        batterTwoBalls: Math.max(3, Math.round(b2Runs * 0.85)),
        totalRuns: pRuns,
        totalBalls: Math.max(8, Math.round(pRuns * 0.85)),
      };
    });

    return {
      id: `${match.id}-inn-${idx + 1}`,
      inningsNumber,
      label,
      battingTeamId,
      bowlingTeamId,
      runs,
      wickets,
      overs,
      runRate,
      isBatting,
      batters,
      didNotBat: batSquad.slice(batterCount).map((p) => p.name),
      extras: { byes, legByes, wides, noBalls: 0, total: extrasTotal },
      fallOfWickets,
      bowlers,
      partnerships,
    };
  };

  let inningsDetails: InningsDetail[] = [];

  if (isMultiInningsTest) {
    inningsDetails = [
      buildInningsDetail(0, 1, 'India 1st Innings', 'ind', 'aus', 245, 10, '72.4', '3.37'),
      buildInningsDetail(1, 2, 'Australia 1st Innings', 'aus', 'ind', 224, 10, '68.2', '3.28'),
      buildInningsDetail(2, 3, 'India 2nd Innings', 'ind', 'aus', 294, 10, '82.1', '3.58'),
      buildInningsDetail(3, 4, 'Australia 2nd Innings', 'aus', 'ind', 273, 10, '78.3', '3.48'),
    ];
  } else {
    inningsDetails = match.innings.map((inn, idx) => {
      const batTeam = TEAMS.find((t) => t.id === inn.teamId);
      const bowlId = inn.teamId === match.homeTeamId ? match.awayTeamId : match.homeTeamId;
      return buildInningsDetail(
        idx,
        idx + 1,
        `${batTeam?.name ?? inn.teamId.toUpperCase()} Innings`,
        inn.teamId,
        bowlId,
        inn.runs,
        inn.wickets,
        inn.overs,
        inn.runRate ?? '6.00',
        inn.isBatting,
      );
    });
  }

  const overSeriesByInnings: Record<string, OverRunPoint[]> = {};
  const overCommentary: OverCommentaryGroup[] = [];
  const shotMapEvents: ShotMapEvent[] = [];

  inningsDetails.forEach((inn) => {
    const wholeOvers = Math.min(20, Math.max(4, Math.floor(Number(inn.overs.split('.')[0]) || 10)));
    const avg = Math.max(3, Math.round(inn.runs / wholeOvers));
    const perOver = Array.from({ length: wholeOvers }, (_, idx) =>
      Math.max(1, avg + ((idx % 3) - 1) * 2),
    );
    overSeriesByInnings[inn.id] = buildOverSeries(perOver, [Math.min(3, wholeOvers), wholeOvers]);

    const opener = inn.batters[0];
    const mainBowler = inn.bowlers[0]?.name ?? 'Lead Bowler';

    if (opener) {
      overCommentary.push({
        inningsId: inn.id,
        overNumber: wholeOvers,
        bowlerName: mainBowler,
        runsInOver: 9,
        wicketsInOver: inn.wickets > 0 ? 1 : 0,
        scoreAfterOver: `${inn.battingTeamId.toUpperCase()} ${inn.runs}/${inn.wickets}`,
        summary: `Sample closing over from ${inn.label}.`,
        deliveries: [
          { id: `${inn.id}-d1`, ballNumber: `${wholeOvers}.1`, bowler: mainBowler, batter: opener.name, runs: 1, outcome: '1', text: 'Driven cleanly down the ground for a single.' },
          { id: `${inn.id}-d2`, ballNumber: `${wholeOvers}.2`, bowler: mainBowler, batter: opener.name, runs: 4, outcome: '4', isBoundary: true, text: 'FOUR! Timed through extra cover to the rope.' },
          { id: `${inn.id}-d3`, ballNumber: `${wholeOvers}.3`, bowler: mainBowler, batter: opener.name, runs: 0, outcome: '0', text: 'Good length on off stump, defended solidly.' },
          { id: `${inn.id}-d4`, ballNumber: `${wholeOvers}.4`, bowler: mainBowler, batter: opener.name, runs: 4, outcome: '4', isBoundary: true, text: 'FOUR! Whipped neatly past mid-wicket.' },
        ],
      });
    }

    shotMapEvents.push(...buildReconciledShotMapEvents(inn, match.format));
  });

  return {
    matchId: match.id,
    pitchNote: `${match.venue} track · ${match.aiSnapshot}`,
    weatherNote: `${match.city} · Clear conditions (simulated venue metadata)`,
    officialsNote: 'Simulated sample match scenario — figures are illustrative and not a real historical scorecard.',
    inningsDetails,
    overCommentary,
    shotMapEvents,
    overSeriesByInnings,
    headToHead: {
      sampleWindowLabel: `Simulated Sample ${match.format} Window · 10 Meetings`,
      totalSampleMeetings: 10,
      homeTeamWins: 5,
      awayTeamWins: 4,
      drawsOrTies: 1,
      recentMeetings: [
        {
          label: `Recent ${match.format} Sample`,
          venue: match.venue,
          result: `${homeTeam?.name ?? 'Home'} vs ${awayTeam?.name ?? 'Away'} — ${match.status === 'completed' ? match.statusText : 'Evenly poised rivalry'}`,
        },
      ],
      playerMatchups: [
        {
          id: `${match.id}-hh1`,
          batter: homeSquad[2]?.name ?? 'Top-Order Batter',
          batterTeamId: match.homeTeamId,
          bowler: awaySquad[8]?.name ?? 'Strike Bowler',
          bowlerTeamId: match.awayTeamId,
          balls: 28,
          runs: 34,
          dismissals: 1,
          fours: 4,
          sixes: 1,
          strikeRate: '121.4',
          note: 'Simulated sample matchup',
        },
        {
          id: `${match.id}-hh2`,
          batter: awaySquad[0]?.name ?? 'Opener',
          batterTeamId: match.awayTeamId,
          bowler: homeSquad[7]?.name ?? 'Lead Pace Bowler',
          bowlerTeamId: match.homeTeamId,
          balls: 24,
          runs: 26,
          dismissals: 1,
          fours: 3,
          sixes: 0,
          strikeRate: '108.3',
          note: 'Simulated sample matchup',
        },
      ],
    },
    playingXI: {
      [match.homeTeamId]: homeSquad,
      [match.awayTeamId]: awaySquad,
    },
  };
}

function hydrateShotMap(data: MatchCentreData, format: Match['format']): MatchCentreData {
  return {
    ...data,
    shotMapEvents: data.inningsDetails.flatMap((inn) =>
      buildReconciledShotMapEvents(inn, format),
    ),
  };
}

export const MATCH_CENTRE_DATA: Record<string, MatchCentreData> = Object.fromEntries(
  MATCHES.map((match) => {
    if (match.id === 'm-live-1') return [match.id, hydrateShotMap(LIVE_1_DATA, match.format)];
    if (match.id === 'm-live-2') return [match.id, hydrateShotMap(LIVE_2_DATA, match.format)];
    if (match.id === 'm-live-3') return [match.id, hydrateShotMap(LIVE_3_DATA, match.format)];
    return [match.id, createSummaryMatchCentre(match)];
  }),
);
