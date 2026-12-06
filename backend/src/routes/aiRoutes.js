import express from "express";
import {
  generateGeminiResponse,
  generateMatchAwareResponse,
  generateMatchRewindNarrative,
  RewindAiError,
  VALID_REWIND_NARRATIVE_MODES
} from "../services/geminiService.js";
import { loadMatchRewindReport } from "../services/matchRewindLoader.js";

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateMatchContext(matchContext) {
  if (!isPlainObject(matchContext)) {
    return "matchContext must be a JSON object.";
  }

  if (typeof matchContext.matchId !== "string" || !matchContext.matchId.trim()) {
    return "matchContext.matchId must be a non-empty string.";
  }

  if (!isPlainObject(matchContext.teams)) {
    return "matchContext.teams must be an object.";
  }

  if (!Array.isArray(matchContext.innings)) {
    return "matchContext.innings must be an array.";
  }

  if (!isPlainObject(matchContext.dataQuality)) {
    return "matchContext.dataQuality must be an object.";
  }

  return null;
}

export function createAiRouter(deps = {}) {
  const router = express.Router();
  const generateAsk = deps.generateGeminiResponse ?? generateGeminiResponse;
  const generateMatch = deps.generateMatchAwareResponse ?? generateMatchAwareResponse;
  const generateRewind =
    deps.generateMatchRewindNarrative ?? generateMatchRewindNarrative;
  const loadRewind = deps.loadMatchRewindReport ?? loadMatchRewindReport;

  // POST endpoint for general MATCHMATE AI questions (preserved)
  router.post("/ask", async (req, res) => {
    try {
      const { prompt } = req.body ?? {};

      if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
        return res.status(400).json({
          success: false,
          message: "Please provide a valid question."
        });
      }

      const answer = await generateAsk(prompt.trim());

      return res.status(200).json({
        success: true,
        answer
      });
    } catch (error) {
      console.error("AI Route Error:", error?.message ?? "Unknown error");

      return res.status(500).json({
        success: false,
        message: "MATCHMATE AI could not process your question."
      });
    }
  });

  // POST endpoint for match-aware MATCHMATE AI questions (preserved)
  router.post("/match", async (req, res) => {
    try {
      if (!isPlainObject(req.body)) {
        return res.status(400).json({
          success: false,
          message: "Request body must be a JSON object."
        });
      }

      const { question, matchContext, mode } = req.body;

      if (typeof question !== "string" || !question.trim()) {
        return res.status(400).json({
          success: false,
          message: "question must be a non-empty string."
        });
      }

      const contextError = validateMatchContext(matchContext);
      if (contextError) {
        return res.status(400).json({
          success: false,
          message: contextError
        });
      }

      let resolvedMode = "simple";
      if (mode !== undefined && mode !== null) {
        if (mode !== "simple" && mode !== "advanced") {
          return res.status(400).json({
            success: false,
            message: "mode must be either 'simple' or 'advanced'."
          });
        }
        resolvedMode = mode;
      }

      const answer = await generateMatch({
        question: question.trim(),
        matchContext,
        mode: resolvedMode
      });

      const dataSource =
        typeof matchContext.dataQuality.datasetSource === "string" &&
        matchContext.dataQuality.datasetSource.trim()
          ? matchContext.dataQuality.datasetSource
          : "unknown";

      return res.status(200).json({
        success: true,
        matchId: matchContext.matchId,
        answer,
        mode: resolvedMode,
        dataSource
      });
    } catch (error) {
      console.error("AI Match Route Error:", error?.message ?? "Unknown error");

      return res.status(500).json({
        success: false,
        message: "MATCHMATE AI could not process your match question."
      });
    }
  });

  // POST endpoint for Phase 5.2 AI Match Rewind narrative generation
  router.post("/rewind", async (req, res) => {
    let deterministicReport = null;

    try {
      if (!isPlainObject(req.body)) {
        return res.status(400).json({
          success: false,
          code: "INVALID_BODY",
          message: "Request body must be a JSON object."
        });
      }

      const { matchId, narrativeMode } = req.body;

      if (typeof matchId !== "string" || !matchId.trim()) {
        return res.status(400).json({
          success: false,
          code: "INVALID_MATCH_ID",
          message: "matchId must be a non-empty string."
        });
      }

      const trimmedMatchId = matchId.trim();
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(trimmedMatchId)) {
        return res.status(400).json({
          success: false,
          code: "INVALID_MATCH_ID",
          message: "matchId contains invalid characters."
        });
      }

      let resolvedMode = "full";
      if (narrativeMode !== undefined && narrativeMode !== null) {
        if (
          typeof narrativeMode !== "string" ||
          !VALID_REWIND_NARRATIVE_MODES.includes(narrativeMode)
        ) {
          return res.status(400).json({
            success: false,
            code: "INVALID_NARRATIVE_MODE",
            message: `narrativeMode must be one of: ${VALID_REWIND_NARRATIVE_MODES.join(", ")}.`
          });
        }
        resolvedMode = narrativeMode;
      }

      deterministicReport = await loadRewind(trimmedMatchId);
      if (!deterministicReport) {
        return res.status(404).json({
          success: false,
          code: "MATCH_NOT_FOUND",
          message: `No match found for matchId "${trimmedMatchId}".`
        });
      }

      const narrative = await generateRewind({
        rewindReport: deterministicReport,
        narrativeMode: resolvedMode
      });

      return res.status(200).json({
        success: true,
        matchId: trimmedMatchId,
        narrativeMode: resolvedMode,
        narrative,
        report: deterministicReport
      });
    } catch (error) {
      console.error("AI Rewind Route Error:", error?.message ?? "Unknown error");

      const status =
        error instanceof RewindAiError && typeof error.status === "number"
          ? error.status
          : 502;
      const code =
        error instanceof RewindAiError ? error.code : "AI_PROVIDER_ERROR";

      return res.status(status).json({
        success: false,
        code,
        message:
          status === 504
            ? "AI Match Rewind timed out; deterministic match rewind report preserved."
            : error instanceof RewindAiError && error.message
              ? error.message
              : "MATCHMATE AI Match Rewind could not generate a narrative right now; deterministic report preserved.",
        fallbackReport: deterministicReport ?? null
      });
    }
  });

  return router;
}

export default createAiRouter();
