import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, '..');

async function run() {
  const vite = await createServer({
    root: frontendRoot,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const [
      mockCricket,
      mockCentre,
      rewindEngine,
      rewindCatalog,
      aiApi,
      chapterHelpers,
      rewindPageMod,
    ] = await Promise.all([
      vite.ssrLoadModule('/src/data/mockCricketData.ts'),
      vite.ssrLoadModule('/src/data/mockMatchCentreData.ts'),
      vite.ssrLoadModule('/src/services/matchRewindEngine.ts'),
      vite.ssrLoadModule('/src/services/matchRewindCatalog.ts'),
      vite.ssrLoadModule('/src/services/aiApi.ts'),
      vite.ssrLoadModule('/src/components/rewind/rewindChapterHelpers.ts'),
      vite.ssrLoadModule('/src/components/rewind/MatchRewindPage.tsx'),
    ]);

    const teamsById = Object.fromEntries(
      mockCricket.TEAMS.map((t) => [t.id, t]),
    );

    // 1. Phase 5.1 Engine & Catalog checks across TEST, T20I, ODI
    const testReport = rewindCatalog.buildMatchRewindById('m-comp-1');
    assert.ok(testReport, 'Expected m-comp-1 Test match rewind report');
    assert.equal(testReport.summary.format, 'TEST');
    assert.equal(testReport.summary.inningsSummaries.length, 4);
    assert.ok(testReport.momentumTimeline.length >= 4);

    const t20Report = rewindCatalog.buildMatchRewindById('m-comp-2');
    assert.ok(t20Report, 'Expected m-comp-2 T20I match rewind report');
    assert.equal(t20Report.summary.format, 'T20I');

    const odiReport = rewindCatalog.buildMatchRewindById('m-comp-4');
    assert.ok(odiReport, 'Expected m-comp-4 ODI match rewind report');
    assert.equal(odiReport.summary.format, 'ODI');

    // 2. Momentum Track gap-honesty check (do not bridge unmeasured overs)
    const testTracks = chapterHelpers.buildHonestMomentumTracks(testReport);
    assert.equal(testTracks.length, 4, 'Test match should expose 4 innings momentum tracks');
    assert.ok(
      testTracks.some((tr) => tr.hasUnmeasuredGap),
      'Partial over-series + 4th-innings/1st-innings boundary milestone should flag unmeasured gap cleanly',
    );

    // 3. Narrative splitting (including decimal-safe beats) & verbatim token highlighting check
    const rawNarrative = {
      openingSummary: 'India defended 294 to win by 42 runs in Perth.',
      mainNarrative:
        'At 71.4 ov, Jasprit Bumrah struck cleanly. Virat Kohli scored 84 runs at 3.58 RPO before Australia slipped to 273/10. Mohammed Siraj then finished off the tail in dramatic style with 4/54 across 15.3 overs.',
    };
    const split = chapterHelpers.splitNarrativeIntoParagraphs(
      rawNarrative,
      testReport.summary.storyOverview,
    );
    assert.equal(split.lead, rawNarrative.openingSummary);
    assert.ok(split.paragraphs.length >= 2, 'Multi-sentence single block should split into multiple editorial beats');
    assert.ok(
      split.paragraphs.every((p) => !p.endsWith('71.') && !p.endsWith('3.') && !p.endsWith('15.')),
      'Decimal cricket notation like 71.4, 3.58, 15.3 must never split mid-number',
    );
    assert.equal(
      split.paragraphs.join(' '),
      rawNarrative.mainNarrative,
      'Splitting into editorial beats must preserve Gemini wording verbatim',
    );

    const verifiedPlayers = chapterHelpers.collectVerifiedPlayerNames(testReport);
    const segments = chapterHelpers.tokenizeStoryParagraph(
      rawNarrative.mainNarrative,
      verifiedPlayers,
    );
    assert.equal(
      segments.map((s) => s.text).join(''),
      rawNarrative.mainNarrative,
      'Highlighting must preserve verbatim Gemini narrative text',
    );
    assert.ok(
      segments.some((s) => s.kind === 'notation' && s.text.includes('71.4')),
      'Canonical over/ball notation should be tagged',
    );

    // 4. Phase 5.2 Fallback verification when backend is unreachable
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      throw new Error('Simulated offline backend');
    };
    try {
      const compMatch = mockCricket.MATCHES.find((m) => m.id === 'm-comp-2');
      const fallbackRes = await aiApi.fetchMatchRewindWithFallback({
        match: compMatch,
        centreData: mockCentre.MATCH_CENTRE_DATA[compMatch.id],
        teamsById,
        narrativeMode: 'full',
      });
      assert.equal(fallbackRes.aiAvailable, false);
      assert.equal(fallbackRes.narrative, null);
      assert.equal(fallbackRes.report.matchId, 'm-comp-2');
      assert.ok(fallbackRes.fallbackReason);
    } finally {
      globalThis.fetch = originalFetch;
    }

    // 5. Phase 5.3.1 Chapter Structure & Missing-Data Match Render Check
    assert.equal(chapterHelpers.REWIND_CHAPTERS.length, 7);
    const missingDataMatch = {
      id: 'm-comp-summary-only',
      series: 'Historic Cup · Final',
      format: 'ODI',
      status: 'completed',
      venue: 'Eden Gardens',
      city: 'Kolkata',
      startTimeIso: '2026-11-01T08:30:00Z',
      displayDate: 'Nov 1, 2026',
      homeTeamId: 'ind',
      awayTeamId: 'aus',
      innings: [],
      statusText: 'India won by 10 runs (summary only)',
      worthItScore: 70,
      worthItTag: 'Classic',
      worthItReason: 'Summary record only',
    };
    const missingReport = rewindEngine.buildMatchRewind(
      missingDataMatch,
      null,
      teamsById,
    );
    assert.equal(
      chapterHelpers.buildHonestMomentumTracks(missingReport).length,
      0,
      'Missing-data fixture must not fabricate momentum tracks',
    );

    const missingHtml = renderToStaticMarkup(
      React.createElement(rewindPageMod.MatchRewindPage, {
        matches: [missingDataMatch],
        centreDataById: {},
        teamsById,
        onSelectMatch: () => {},
        autoFetchOnMount: false,
        initialAiError: 'Backend offline for test',
      }),
    );

    for (const ch of chapterHelpers.REWIND_CHAPTERS) {
      assert.ok(
        missingHtml.includes(`data-rw-chapter="${ch.id}"`),
        `Missing-data render must include chapter ${ch.id}`,
      );
    }
    assert.ok(missingHtml.includes('Detailed Innings Breakdown Unavailable'));
    assert.ok(missingHtml.includes('Momentum Visualization Unavailable'));
    assert.ok(missingHtml.includes('Player-Level Figures Unavailable'));
    assert.ok(missingHtml.includes('Deterministic Rewind Report Active (AI Unavailable)'));
    assert.ok(missingHtml.includes('DETERMINISTIC REPORT SUMMARY'));

    // 6. AI Success State Render Check + Default Full Match Story Check
    const defaultHtml = renderToStaticMarkup(
      React.createElement(rewindPageMod.MatchRewindPage, {
        matches: mockCricket.MATCHES,
        centreDataById: mockCentre.MATCH_CENTRE_DATA,
        teamsById,
        autoFetchOnMount: false,
        onSelectMatch: () => {},
      }),
    );
    assert.ok(
      defaultHtml.includes('Composing Full Match Story') ||
        defaultHtml.includes('Full Match Story</strong><span class="rw-mode-btn-badges"><span class="rw-mode-active-tag">ACTIVE</span>'),
      'Full Match Story must be the default active narrative mode',
    );

    const aiNarrative = {
      matchId: 'm-comp-2',
      narrativeMode: 'full',
      title: 'A Nerve-Shredding Finish Under Cape Town Lights',
      subtitle: 'England overhaul South Africa with two deliveries to spare',
      openingSummary: 'England held their nerve across a tense 20th over.',
      mainNarrative:
        'South Africa set a demanding chase across the Powerplay.\n\nEngland countered in the death overs to seal victory.',
      conclusion: 'England closed out a four-wicket win in the final over.',
      keyMomentExplanations: [],
      dataCoverageDisclosure:
        'Grounded strictly in curated sample scorecards and commentary.',
      generatedAt: '2026-12-06T09:00:00Z',
      model: { provider: 'gemini', name: 'gemini-2.5-flash' },
      cached: false,
    };

    const aiHtml = renderToStaticMarkup(
      React.createElement(rewindPageMod.MatchRewindPage, {
        matches: mockCricket.MATCHES,
        centreDataById: mockCentre.MATCH_CENTRE_DATA,
        teamsById,
        initialMatchId: 'm-comp-2',
        initialNarrativeMode: 'full',
        initialNarrative: aiNarrative,
        autoFetchOnMount: false,
        onSelectMatch: () => {},
      }),
    );

    assert.ok(aiHtml.includes('A Nerve-Shredding Finish Under Cape Town Lights'));
    assert.ok(aiHtml.includes('AI MATCH CONCLUSION'));
    assert.ok(aiHtml.includes('England closed out a four-wicket win in the final over.'));
    assert.ok(!aiHtml.includes('DETERMINISTIC REPORT SUMMARY'));

    // 7. Phase 5.5.1 Data Integrity Report regression tests (Consistent, Partially Consistent, Conflicting)
    const conflictingIntegrity = chapterHelpers.buildDataIntegrityReportSummary(testReport);
    assert.equal(conflictingIntegrity.status, 'conflicting');
    assert.equal(conflictingIntegrity.statusLabel, 'Conflicting');
    assert.equal(
      conflictingIntegrity.discrepancyCount,
      testReport.dataQuality.conflicts.length,
    );
    assert.ok(
      conflictingIntegrity.discrepancyCount > 0,
      '4-innings Test fixture (m-comp-1) must report its known scorecard conflicts',
    );

    const partialReportMock = {
      ...t20Report,
      dataQuality: {
        provenance: 'synthetic-summary',
        authoredOversCount: 4,
        authoredDeliveriesCount: 24,
        missingInningsCount: 0,
        missingCommentaryInningsIds: ['inn-2'],
        partialOversInningsIds: ['inn-1'],
        hasSyntheticScorecards: true,
        hasSyntheticDeliveries: true,
        hasIncompleteDeliverySequence: true,
        conflicts: [],
        limitations: ['Only partial sample overs recorded.'],
        unsupportedClaims: [],
      },
    };
    const partialIntegrity =
      chapterHelpers.buildDataIntegrityReportSummary(partialReportMock);
    assert.equal(partialIntegrity.status, 'partially-consistent');
    assert.equal(partialIntegrity.statusLabel, 'Partially Consistent');
    assert.equal(partialIntegrity.discrepancyCount, 0);
    assert.equal(partialIntegrity.limitations.length, 1);

    const consistentReportMock = {
      ...t20Report,
      dataQuality: {
        provenance: 'authored-sample',
        authoredOversCount: 20,
        authoredDeliveriesCount: 120,
        missingInningsCount: 0,
        missingCommentaryInningsIds: [],
        partialOversInningsIds: [],
        hasSyntheticScorecards: false,
        hasSyntheticDeliveries: false,
        hasIncompleteDeliverySequence: false,
        conflicts: [],
        limitations: [],
        unsupportedClaims: [],
      },
    };
    const consistentIntegrity =
      chapterHelpers.buildDataIntegrityReportSummary(consistentReportMock);
    assert.equal(consistentIntegrity.status, 'consistent');
    assert.equal(consistentIntegrity.statusLabel, 'Consistent');
    assert.equal(consistentIntegrity.discrepancyCount, 0);

    assert.ok(aiHtml.includes('Data Integrity Report'));
    assert.ok(aiHtml.includes('aria-expanded="false"'));

    console.log(
      'PASS: Phase 5.1/5.2/5.3/5.3.1/5.5.1 SSR, engine, gap honesty, Data Integrity Report, AI success, fallback, and missing-data checks all passed.',
    );
  } finally {
    await vite.close();
  }
}

run().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
