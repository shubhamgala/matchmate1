import { MATCHES, TEAMS } from '../data/mockCricketData';
import { MATCH_CENTRE_DATA } from '../data/mockMatchCentreData';
import type {
  Match,
  MatchCentreData,
  MatchRewindReport,
  Team,
} from '../types/cricket';
import { buildMatchRewind } from './matchRewindEngine';

export const TEAMS_BY_ID: Record<string, Team> = Object.fromEntries(
  TEAMS.map((t) => [t.id, t]),
);

export interface MatchRewindSourceLookup {
  match: Match;
  matchCentreData: MatchCentreData | null;
  teamsById: Record<string, Team>;
}

export function getMatchRewindSource(
  matchId: string,
): MatchRewindSourceLookup | null {
  const trimmed = typeof matchId === 'string' ? matchId.trim() : '';
  if (!trimmed) return null;

  const match = MATCHES.find((m) => m.id === trimmed);
  if (!match) return null;

  return {
    match,
    matchCentreData: MATCH_CENTRE_DATA[match.id] ?? null,
    teamsById: TEAMS_BY_ID,
  };
}

export function buildMatchRewindById(
  matchId: string,
): MatchRewindReport | null {
  const source = getMatchRewindSource(matchId);
  if (!source) return null;
  return buildMatchRewind(
    source.match,
    source.matchCentreData,
    source.teamsById,
  );
}
