import type {
  ExplanationMode,
  Match,
  MatchCentreData,
  MatchRewindNarrative,
  MatchRewindNarrativeMode,
  MatchRewindReport,
  Team,
} from '../types/cricket';
import type { MatchContext } from './matchContextBuilder';
import { buildMatchRewind } from './matchRewindEngine';

const DEFAULT_API_BASE_URL = 'http://localhost:5000';

export interface AskMatchAiRequest {
  question: string;
  matchContext: MatchContext;
  mode?: ExplanationMode;
}

export interface AskMatchAiResponse {
  success: true;
  matchId: string;
  answer: string;
  mode: ExplanationMode;
  dataSource: string;
}

export interface AiApiErrorOptions {
  status?: number;
  isNetworkError?: boolean;
}

export class AiApiError extends Error {
  readonly status?: number;
  readonly isNetworkError: boolean;

  constructor(message: string, options: AiApiErrorOptions = {}) {
    super(message);
    this.name = 'AiApiError';
    this.status = options.status;
    this.isNetworkError = Boolean(options.isNetworkError);
  }
}

export function resolveApiBaseUrl(
  rawBaseUrl: unknown = import.meta.env.VITE_API_BASE_URL,
): string {
  if (typeof rawBaseUrl !== 'string') {
    return DEFAULT_API_BASE_URL;
  }

  const normalized = rawBaseUrl.trim().replace(/\/+$/, '');
  return normalized.length > 0 ? normalized : DEFAULT_API_BASE_URL;
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

function extractErrorMessage(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null) {
    return null;
  }

  const record = payload as Record<string, unknown>;
  if (typeof record.message === 'string' && record.message.trim().length > 0) {
    return record.message.trim();
  }

  return null;
}

function isExplanationMode(value: unknown): value is ExplanationMode {
  return value === 'simple' || value === 'advanced';
}

function isValidAskMatchAiResponse(payload: unknown): payload is AskMatchAiResponse {
  if (typeof payload !== 'object' || payload === null) {
    return false;
  }

  const record = payload as Record<string, unknown>;
  return (
    record.success === true &&
    typeof record.matchId === 'string' &&
    record.matchId.trim().length > 0 &&
    typeof record.answer === 'string' &&
    record.answer.trim().length > 0 &&
    isExplanationMode(record.mode) &&
    typeof record.dataSource === 'string'
  );
}

/**
 * Sends a match-aware cricket question to the MATCHMATE backend AI endpoint.
 */
export async function askMatchAi(
  { question, matchContext, mode = 'simple' }: AskMatchAiRequest,
  signal?: AbortSignal,
): Promise<AskMatchAiResponse> {
  const trimmedQuestion = typeof question === 'string' ? question.trim() : '';
  if (!trimmedQuestion) {
    throw new AiApiError('Please enter a question about the match.');
  }

  if (!matchContext || typeof matchContext.matchId !== 'string' || !matchContext.matchId.trim()) {
    throw new AiApiError('Match context is required before asking the AI assistant.');
  }

  const selectedMode: ExplanationMode = isExplanationMode(mode) ? mode : 'simple';
  const endpoint = `${resolveApiBaseUrl()}/api/ai/match`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        question: trimmedQuestion,
        matchContext,
        mode: selectedMode,
      }),
      signal,
    });
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }

    throw new AiApiError(
      'Unable to reach the MATCHMATE AI service. Please verify the backend server is running and try again.',
      { isNetworkError: true },
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const serverMessage = extractErrorMessage(payload);
    const fallbackMessage =
      response.status >= 500
        ? 'The MATCHMATE AI service encountered an unexpected error. Please try again.'
        : `AI request failed (${response.status}).`;

    throw new AiApiError(serverMessage ?? fallbackMessage, {
      status: response.status,
    });
  }

  if (!isValidAskMatchAiResponse(payload)) {
    throw new AiApiError(
      'Received an invalid response format from the MATCHMATE AI service.',
      { status: response.status },
    );
  }

  return payload;
}

export interface MatchRewindApiRequest {
  matchId: string;
  narrativeMode?: MatchRewindNarrativeMode;
}

export interface MatchRewindApiResponse {
  success: true;
  matchId: string;
  narrativeMode: MatchRewindNarrativeMode;
  narrative: MatchRewindNarrative;
  report?: MatchRewindReport;
}

export interface FetchMatchRewindOptions {
  match: Match;
  centreData?: MatchCentreData | null;
  teamsById: Record<string, Team>;
  narrativeMode?: MatchRewindNarrativeMode;
  signal?: AbortSignal;
}

export interface MatchRewindWithFallbackResult {
  report: MatchRewindReport;
  narrative: MatchRewindNarrative | null;
  aiAvailable: boolean;
  fallbackReason?: string;
}

function isNarrativeMode(value: unknown): value is MatchRewindNarrativeMode {
  return value === 'quick' || value === 'full' || value === 'deep';
}

function isValidMatchRewindNarrative(payload: unknown): payload is MatchRewindNarrative {
  if (typeof payload !== 'object' || payload === null) return false;
  const r = payload as Record<string, unknown>;
  if (
    typeof r.matchId !== 'string' ||
    !r.matchId.trim() ||
    !isNarrativeMode(r.narrativeMode) ||
    typeof r.title !== 'string' ||
    !r.title.trim() ||
    typeof r.subtitle !== 'string' ||
    !r.subtitle.trim() ||
    typeof r.openingSummary !== 'string' ||
    !r.openingSummary.trim() ||
    typeof r.mainNarrative !== 'string' ||
    !r.mainNarrative.trim() ||
    typeof r.conclusion !== 'string' ||
    !r.conclusion.trim() ||
    typeof r.dataCoverageDisclosure !== 'string' ||
    !r.dataCoverageDisclosure.trim() ||
    !Array.isArray(r.keyMomentExplanations)
  ) {
    return false;
  }

  for (const item of r.keyMomentExplanations) {
    if (typeof item !== 'object' || item === null) return false;
    const rec = item as Record<string, unknown>;
    if (
      typeof rec.momentId !== 'string' ||
      !rec.momentId.trim() ||
      typeof rec.explanation !== 'string' ||
      !rec.explanation.trim()
    ) {
      return false;
    }
  }

  return true;
}

function isValidMatchRewindApiResponse(
  payload: unknown,
): payload is MatchRewindApiResponse {
  if (typeof payload !== 'object' || payload === null) return false;
  const rec = payload as Record<string, unknown>;
  return (
    rec.success === true &&
    typeof rec.matchId === 'string' &&
    isNarrativeMode(rec.narrativeMode) &&
    isValidMatchRewindNarrative(rec.narrative)
  );
}

/**
 * Requests a grounded Gemini Match Rewind narrative for a matchId and narrativeMode.
 */
export async function requestMatchRewindNarrative(
  { matchId, narrativeMode = 'full' }: MatchRewindApiRequest,
  signal?: AbortSignal,
): Promise<MatchRewindApiResponse> {
  const trimmedMatchId = typeof matchId === 'string' ? matchId.trim() : '';
  if (!trimmedMatchId) {
    throw new AiApiError('A valid matchId is required to request Match Rewind.');
  }

  if (!isNarrativeMode(narrativeMode)) {
    throw new AiApiError("narrativeMode must be 'quick', 'full', or 'deep'.");
  }

  const endpoint = `${resolveApiBaseUrl()}/api/ai/rewind`;
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        matchId: trimmedMatchId,
        narrativeMode,
      }),
      signal,
    });
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }

    throw new AiApiError(
      'Unable to reach the MATCHMATE AI Match Rewind service.',
      { isNetworkError: true },
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const serverMessage = extractErrorMessage(payload);
    throw new AiApiError(
      serverMessage ??
        (response.status === 504
          ? 'MATCHMATE AI Match Rewind request timed out.'
          : `Match Rewind request failed (${response.status}).`),
      { status: response.status },
    );
  }

  if (!isValidMatchRewindApiResponse(payload)) {
    throw new AiApiError(
      'Received an invalid Match Rewind response format from the AI service.',
      { status: response.status },
    );
  }

  return payload;
}

/**
 * Always produces the deterministic Phase 5.1 MatchRewindReport and overlays
 * the Gemini narrative when available, degrading cleanly if AI fails or times out.
 */
export async function fetchMatchRewindWithFallback({
  match,
  centreData,
  teamsById,
  narrativeMode = 'full',
  signal,
}: FetchMatchRewindOptions): Promise<MatchRewindWithFallbackResult> {
  const report = buildMatchRewind(match, centreData, teamsById);

  try {
    const res = await requestMatchRewindNarrative(
      { matchId: match.id, narrativeMode },
      signal,
    );
    return {
      report,
      narrative: res.narrative,
      aiAvailable: true,
    };
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }

    return {
      report,
      narrative: null,
      aiAvailable: false,
      fallbackReason:
        error instanceof Error
          ? error.message
          : 'AI Match Rewind unavailable; showing deterministic report.',
    };
  }
}
