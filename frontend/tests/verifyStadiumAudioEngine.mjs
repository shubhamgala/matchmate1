import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, '..');

function createMockAudioFactory({ rejectPlay = false } = {}) {
  const created = [];
  const factory = (src) => {
    const listeners = new Map();
    const el = {
      src,
      loop: false,
      volume: 1,
      paused: true,
      currentTime: 0,
      playCount: 0,
      pauseCount: 0,
      async play() {
        el.playCount += 1;
        if (rejectPlay) {
          throw new Error('NotAllowedError: play() rejected');
        }
        el.paused = false;
      },
      pause() {
        el.pauseCount += 1;
        el.paused = true;
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        listeners.get(type)?.delete(fn);
      },
      emit(type) {
        listeners.get(type)?.forEach((fn) => fn());
      },
    };
    created.push(el);
    return el;
  };
  return { factory, created };
}

async function run() {
  const vite = await createServer({
    root: frontendRoot,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const [assetsMod, engineMod] = await Promise.all([
      vite.ssrLoadModule('/src/services/stadiumAudioAssets.ts'),
      vite.ssrLoadModule('/src/services/stadiumAudioEngine.ts'),
    ]);

    // 1. Audio engine initialization (disabled by default, no autoplay)
    const mock1 = createMockAudioFactory();
    let clock = 10000;
    const engine = new engineMod.StadiumAudioEngine({
      audioFactory: mock1.factory,
      now: () => clock,
    });
    assert.equal(engine.isUnlocked(), false);
    assert.equal(engine.getSettings().enabled, false);
    assert.equal(
      engine.enqueueEvent({
        eventId: 'ev-before-unlock',
        eventType: 'FOUR',
        sourceType: 'live-feed',
        isSimulatedData: false,
      }),
      false,
      'Must not play events before user gesture unlock',
    );
    assert.equal(mock1.created.length, 0);

    // 2. Audio unlock
    const unlocked = await engine.unlock();
    assert.equal(unlocked, true);
    assert.equal(engine.isUnlocked(), true);
    assert.equal(engine.getSettings().enabled, true);
    assert.ok(
      mock1.created.some((el) => el.src.includes('ambience-crowd-loop.mp3')),
      'Unlock should start ambience loop when ambienceEnabled is true',
    );

    // 3. Event-to-sound mapping & 4. FOUR / SIX & 5. WICKET handling
    assert.equal(engineMod.mapDeliveryOutcomeToAudioEventType('4'), 'FOUR');
    assert.equal(engineMod.mapDeliveryOutcomeToAudioEventType('6'), 'SIX');
    assert.equal(engineMod.mapDeliveryOutcomeToAudioEventType('wicket'), 'WICKET');
    assert.equal(engineMod.mapDeliveryOutcomeToAudioEventType('dot'), 'DOT_BALL');
    assert.equal(assetsMod.listAllRequiredAudioAssets().length, 8);

    assert.equal(
      engine.enqueueEvent({
        eventId: 'del-1',
        eventType: 'FOUR',
        sourceType: 'live-feed',
        isSimulatedData: false,
        timestampMs: clock,
      }),
      true,
    );
    const fourEl = mock1.created.find((el) =>
      el.src.includes('four-boundary-applause.mp3'),
    );
    assert.ok(fourEl, 'FOUR should trigger four-boundary-applause asset');

    // 6. Duplicate event prevention
    assert.equal(
      engine.enqueueEvent({
        eventId: 'del-1',
        eventType: 'FOUR',
        sourceType: 'live-feed',
        isSimulatedData: false,
        timestampMs: clock + 5000,
      }),
      false,
      'Duplicate eventId must be rejected',
    );

    // 7. Cooldown behaviour
    assert.equal(
      engine.enqueueEvent({
        eventId: 'del-2',
        eventType: 'FOUR',
        sourceType: 'live-feed',
        isSimulatedData: false,
        timestampMs: clock + 200,
      }),
      false,
      'Same eventType within cooldownMs must be suppressed',
    );

    // 8. Queue ordering (SIX then WICKET while FOUR is still playing)
    assert.equal(
      engine.enqueueEvent({
        eventId: 'del-3',
        eventType: 'SIX',
        sourceType: 'live-feed',
        isSimulatedData: false,
        timestampMs: clock + 3000,
      }),
      true,
    );
    assert.equal(
      engine.enqueueEvent({
        eventId: 'del-4',
        eventType: 'WICKET',
        sourceType: 'live-feed',
        isSimulatedData: false,
        timestampMs: clock + 3100,
      }),
      true,
    );
    assert.deepEqual(
      engine.getQueueSnapshot().map((e) => e.eventId),
      ['del-3', 'del-4'],
    );
    fourEl.emit('ended');
    await new Promise((r) => setTimeout(r, 10));
    const sixEl = mock1.created.find((el) =>
      el.src.includes('six-boundary-roar.mp3'),
    );
    assert.ok(sixEl, 'SIX should play next in queue');
    sixEl.emit('ended');
    await new Promise((r) => setTimeout(r, 10));
    const wicketEl = mock1.created.find((el) =>
      el.src.includes('wicket-celebration.mp3'),
    );
    assert.ok(wicketEl, 'WICKET should play after SIX');
    wicketEl.emit('ended');

    // 9. Master mute & 10. Individual event toggles & volume clamping
    engine.updateSettings({ masterVolume: 1.8, crowdVolume: -0.5 });
    assert.equal(engine.getSettings().masterVolume, 1);
    assert.equal(engine.getSettings().crowdVolume, 0);
    engine.updateSettings({ crowdVolume: 0.8 });

    engine.setMuted(true);
    assert.equal(
      engine.enqueueEvent({
        eventId: 'del-muted',
        eventType: 'MILESTONE_50',
        sourceType: 'live-feed',
        isSimulatedData: false,
        timestampMs: clock + 10000,
      }),
      false,
    );
    engine.setMuted(false);
    engine.setEventEnabled('DOT_BALL', false);
    assert.equal(
      engine.enqueueEvent({
        eventId: 'del-dot-off',
        eventType: 'DOT_BALL',
        sourceType: 'live-feed',
        isSimulatedData: false,
        timestampMs: clock + 11000,
      }),
      false,
    );

    // 11. Missing audio asset handling & 13. Synthetic provenance preservation
    const mock2 = createMockAudioFactory();
    const missingEngine = new engineMod.StadiumAudioEngine({
      audioFactory: mock2.factory,
      missingAssetIds: ['event-six-roar'],
    });
    await missingEngine.unlock();
    assert.equal(
      missingEngine.enqueueEvent({
        eventId: 'syn-1',
        eventType: 'SIX',
        sourceType: 'synthetic-replay',
        isSimulatedData: true,
        timestampMs: 20000,
      }),
      true,
    );
    assert.equal(missingEngine.getPlayedHistory()[0].sourceType, 'synthetic-replay');
    assert.equal(missingEngine.getPlayedHistory()[0].isSimulatedData, true);
    missingEngine.destroy();

    // 14. Playback failure handling (rejected play() promise never crashes)
    const mockFail = createMockAudioFactory({ rejectPlay: true });
    const failEngine = new engineMod.StadiumAudioEngine({
      audioFactory: mockFail.factory,
    });
    await failEngine.unlock();
    assert.equal(
      failEngine.enqueueEvent({
        eventId: 'fail-1',
        eventType: 'MATCH_WIN',
        sourceType: 'authored-sample',
        isSimulatedData: true,
        timestampMs: 30000,
      }),
      true,
    );
    await new Promise((r) => setTimeout(r, 10));
    assert.ok(failEngine.getErrors().length >= 1, 'Rejected play() should be recorded safely');

    // 12. Cleanup and resource release
    failEngine.destroy();
    engine.destroy();
    assert.equal(engine.isDestroyed(), true);
    assert.equal(
      engine.enqueueEvent({
        eventId: 'after-destroy',
        eventType: 'FOUR',
        sourceType: 'live-feed',
        isSimulatedData: false,
      }),
      false,
    );

    console.log(
      'PASS: All 14 Stadium Audio Engine unit & safety checks passed.',
    );
  } finally {
    await vite.close();
  }
}

run().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
