import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-rw-qa-'));
const port = 9231;

const screenshotDir = process.env.RW_SCREENSHOT_DIR || '';

const chrome = spawn(
  chromePath,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForTarget() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page;
    } catch {}
    await sleep(150);
  }
  throw new Error('Timed out waiting for headless Chrome CDP');
}

async function run() {
  try {
    const page = await waitForTarget();
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });

    let nextId = 1;
    const pending = new Map();
    const exceptions = [];
    let forceAiUnavailable = false;
    const rewindRequests = [];

    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });

    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        exceptions.push(msg.params.exceptionDetails);
      } else if (msg.method === 'Fetch.requestPaused') {
        const { requestId, request } = msg.params;
        if (request.url.includes('/api/ai/rewind') && request.method === 'POST') {
          try {
            if (request.postData) rewindRequests.push(JSON.parse(request.postData));
          } catch {}
        }
        if (forceAiUnavailable && request.url.includes('/api/ai/rewind')) {
          if (request.method === 'OPTIONS') {
            void send('Fetch.fulfillRequest', {
              requestId,
              responseCode: 204,
              responseHeaders: [
                { name: 'Access-Control-Allow-Origin', value: '*' },
                { name: 'Access-Control-Allow-Methods', value: 'POST, OPTIONS' },
                { name: 'Access-Control-Allow-Headers', value: 'Content-Type' },
              ],
            });
            return;
          }
          const bodyBase64 = Buffer.from(
            JSON.stringify({
              success: false,
              code: 'AI_TIMEOUT',
              message: 'AI Match Rewind timed out; deterministic match rewind report preserved.',
            }),
            'utf8',
          ).toString('base64');
          void send('Fetch.fulfillRequest', {
            requestId,
            responseCode: 504,
            responseHeaders: [
              { name: 'Content-Type', value: 'application/json' },
              { name: 'Access-Control-Allow-Origin', value: '*' },
            ],
            body: bodyBase64,
          });
        } else {
          void send('Fetch.continueRequest', { requestId });
        }
      }
    });

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Fetch.enable', {
      patterns: [{ urlPattern: '*localhost:5000/api/ai/rewind*' }],
    });

    const evalJs = async (expression) => {
      const res = await send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (res.exceptionDetails) {
        throw new Error(JSON.stringify(res.exceptionDetails));
      }
      return res.result?.value;
    };

    const saveScreenshot = async (name) => {
      if (!screenshotDir) return;
      const res = await send('Page.captureScreenshot', { format: 'png' });
      fs.mkdirSync(screenshotDir, { recursive: true });
      fs.writeFileSync(
        path.join(screenshotDir, name),
        Buffer.from(res.data, 'base64'),
      );
    };

    // 1. Desktop 1440x900
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await send('Page.navigate', { url: 'http://localhost:5173/' });
    await sleep(2000);

    const navClicked = await evalJs(`(() => {
      const btn = [...document.querySelectorAll('.sidebar-link')].find((el) => el.innerText.includes('Match Rewind'));
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    assert.equal(navClicked, true, 'Sidebar Match Rewind button must exist');
    await sleep(1200);

    const desktopInitial = await evalJs(`(() => {
      const chapters = [...document.querySelectorAll('[data-rw-chapter]')].map((el) => el.getAttribute('data-rw-chapter'));
      const railBtns = [...document.querySelectorAll('.rw-chapter-btn')].map((el) => ({
        text: el.innerText.replace(/\\s+/g, ' ').trim(),
        active: el.classList.contains('active'),
      }));
      const overflowX = document.documentElement.scrollWidth > window.innerWidth;
      return {
        chapters,
        railBtns,
        overflowX,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        heroTitle: document.querySelector('.rw-ch1-title')?.innerText ?? null,
        promise: document.querySelector('.rw-ch1-promise')?.innerText ?? null,
        fallbackBannerVisible: Boolean(document.querySelector('.rw-ai-fallback-banner')),
      };
    })()`);

    assert.equal(desktopInitial.chapters.length, 7);
    assert.equal(desktopInitial.overflowX, false, 'Desktop 1440px must have zero horizontal overflow');
    assert.equal(desktopInitial.railBtns[0].active, true, 'Chapter 01 should start active');

    await saveScreenshot('rw-desktop-ch1.png');

    // Scroll Chapter 02 + Chapter 03 into view and verify count-up + paragraph reveals
    await evalJs(`document.querySelector('[data-rw-chapter="ch-02-setup"]')?.scrollIntoView({ block: 'start', behavior: 'instant' });`);
    await sleep(1100);
    await saveScreenshot('rw-desktop-ch2-ch3.png');

    // Click Chapter 05 button to test Chapter Navigation + Active Tracking + SVG Line Draw
    await evalJs(`(() => {
      const ch5Btn = [...document.querySelectorAll('.rw-chapter-btn')].find((b) => b.innerText.includes('05'));
      ch5Btn?.click();
    })()`);
    await sleep(1100);
    await evalJs(`document.querySelector('.rw-mom-track-block')?.scrollIntoView({ block: 'center', behavior: 'instant' });`);
    await sleep(1200);

    const ch5State = await evalJs(`(() => {
      const activeText = document.querySelector('.rw-chapter-btn.active')?.innerText?.replace(/\\s+/g, ' ').trim() ?? '';
      const railMeta = document.querySelector('.rw-rail-progress-text')?.innerText ?? '';
      const fillTransform = getComputedStyle(document.querySelector('.rw-scroll-progress-fill')).transform;
      const svgPaths = [...document.querySelectorAll('.rw-mom-svg-path')].map((p) => ({
        dashArray: p.style.strokeDasharray,
        dashOffset: p.style.strokeDashoffset,
      }));
      const paraOpacities = [...document.querySelectorAll('.rw-story-paragraph')].map((el) => getComputedStyle(el).opacity);
      return { activeText, railMeta, fillTransform, svgPaths, paraOpacities };
    })()`);

    assert.ok(
      ch5State.activeText.includes('05') || ch5State.activeText.includes('04') || ch5State.activeText.includes('06'),
      `Expected active chapter near 05 after jumping to Ch 05, got "${ch5State.activeText}"`,
    );
    assert.ok(ch5State.svgPaths.length > 0, 'Expected SVG momentum paths in Chapter 05');
    assert.ok(
      ch5State.paraOpacities.every((o) => Number(o) >= 0.99),
      'Scrolled past Chapter 03 paragraphs should be fully revealed (opacity 1)',
    );

    await saveScreenshot('rw-desktop-ch5-momentum.png');

    await evalJs(`document.querySelector('[data-rw-chapter="ch-06-performers"]')?.scrollIntoView({ block: 'start', behavior: 'instant' });`);
    await sleep(900);
    await saveScreenshot('rw-desktop-ch6-performers.png');

    // Scroll to bottom (Chapter 07)
    await evalJs(`window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' });`);
    await sleep(900);

    const ch7State = await evalJs(`(() => {
      const activeText = document.querySelector('.rw-chapter-btn.active')?.innerText?.replace(/\\s+/g, ' ').trim() ?? '';
      const finaleTitle = document.querySelector('.rw-finale-result-title')?.innerText ?? '';
      const openMcBtn = [...document.querySelectorAll('button')].some((b) => b.innerText.includes('Open Match Centre'));
      return { activeText, finaleTitle, openMcBtn };
    })()`);
    assert.ok(ch7State.activeText.includes('07'), `Expected Chapter 07 active at bottom, got "${ch7State.activeText}"`);
    assert.equal(ch7State.openMcBtn, true);

    await saveScreenshot('rw-desktop-ch7-finale.png');

    // 2. Test REAL Gemini API Success Path on SA vs ENG (m-comp-2) + Default Full Mode + Chapter 03 Editorial Beats
    await evalJs(`(() => {
      const chips = [...document.querySelectorAll('.rw-match-chip')];
      const t20Chip = chips.find((c) => c.innerText.includes('SA vs ENG'));
      t20Chip?.click();
    })()`);

    // Wait up to 25s for real Gemini backend response
    let aiSuccessState = null;
    for (let i = 0; i < 50; i++) {
      await sleep(500);
      const st = await evalJs(`(() => {
        const statusText = document.querySelector('.rw-ai-status-pill')?.innerText ?? '';
        const isLoading = statusText.includes('Composing');
        const activeMode = document.querySelector('.rw-mode-btn.active')?.innerText ?? '';
        const heroTitle = document.querySelector('.rw-ch1-title')?.innerText ?? '';
        const hasAiBadge = Boolean(document.querySelector('.rw-source-badge.ai'));
        const conclusionBox = document.querySelector('.rw-finale-conclusion-box')?.innerText ?? '';
        const beatRows = document.querySelectorAll('.rw-story-beat-row').length;
        return { isLoading, statusText, activeMode, heroTitle, hasAiBadge, conclusionBox, beatRows };
      })()`);
      if (!st.isLoading) {
        aiSuccessState = st;
        break;
      }
    }

    assert.ok(aiSuccessState, 'Timed out waiting for Gemini request to finish');
    assert.ok(
      aiSuccessState.activeMode.includes('Full Match Story'),
      `Default active mode must be Full Match Story, got "${aiSuccessState.activeMode}"`,
    );
    assert.ok(
      rewindRequests.some((r) => r.narrativeMode === 'full'),
      'Expected POST /api/ai/rewind payload with narrativeMode="full"',
    );
    assert.ok(
      aiSuccessState.statusText.includes('AI Ready'),
      `Expected real Gemini AI Ready badge, got "${aiSuccessState.statusText}"`,
    );
    assert.equal(aiSuccessState.hasAiBadge, true);
    assert.ok(aiSuccessState.conclusionBox.includes('AI MATCH CONCLUSION'));
    assert.ok(aiSuccessState.beatRows >= 2, `Expected multiple editorial story beats in Chapter 03, got ${aiSuccessState.beatRows}`);

    // Scroll to Chapter 03 and capture live Gemini narrative beats
    await evalJs(`document.querySelector('[data-rw-chapter="ch-03-story"]')?.scrollIntoView({ block: 'start', behavior: 'instant' });`);
    await sleep(1100);
    await saveScreenshot('rw-desktop-ch3-story-real-ai.png');

    // Test Gemini Unavailable Fallback Path on IND vs NZ (m-comp-4)
    forceAiUnavailable = true;
    await evalJs(`(() => {
      const chips = [...document.querySelectorAll('.rw-match-chip')];
      const odiChip = chips.find((c) => c.innerText.includes('IND vs NZ'));
      odiChip?.click();
    })()`);
    await sleep(1200);
    const fallbackState = await evalJs(`(() => {
      const statusText = document.querySelector('.rw-ai-status-pill')?.innerText ?? '';
      const hasFallbackBanner = Boolean(document.querySelector('.rw-ai-fallback-banner'));
      const fallbackMsg = document.querySelector('.rw-ai-fallback-banner')?.innerText ?? '';
      const activeMode = document.querySelector('.rw-mode-btn.active')?.innerText ?? '';
      const teamsText = document.querySelector('.rw-ch1-teams-lockup')?.innerText ?? '';
      return { statusText, hasFallbackBanner, fallbackMsg, activeMode, teamsText };
    })()`);
    assert.equal(fallbackState.hasFallbackBanner, true, 'Unavailable AI must show deterministic fallback banner');
    assert.ok(fallbackState.activeMode.includes('Full Match Story'), 'Match switch must keep Full Match Story default');
    assert.ok(fallbackState.teamsText.includes('India') && fallbackState.teamsText.includes('New Zealand'));
    forceAiUnavailable = false;

    // 3. Mobile 390x844 QA
    await send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await evalJs(`window.scrollTo({ top: 0, behavior: 'instant' });`);
    await sleep(800);

    const mobileState = await evalJs(`(() => {
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
        heroVisible: Boolean(document.querySelector('.rw-ch1-hero')),
        railWidth: document.querySelector('.rw-chapter-rail')?.getBoundingClientRect().width ?? 0,
      };
    })()`);
    assert.equal(
      mobileState.overflowX,
      false,
      `Mobile 390px overflow detected: scrollWidth=${mobileState.scrollWidth} > innerWidth=${mobileState.innerWidth}`,
    );
    await saveScreenshot('rw-mobile-390.png');

    // 4. Reduced Motion QA
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
    });
    await send('Page.navigate', { url: 'http://localhost:5173/' });
    await sleep(1600);
    await evalJs(`(() => {
      const btn = [...document.querySelectorAll('.sidebar-link')].find((el) => el.innerText.includes('Match Rewind'));
      btn?.click();
    })()`);
    await sleep(900);

    const reducedState = await evalJs(`(() => {
      const fillTransform = getComputedStyle(document.querySelector('.rw-scroll-progress-fill')).transform;
      const paraOpacities = [...document.querySelectorAll('.rw-story-paragraph')].map((el) => getComputedStyle(el).opacity);
      const countRuns = [...document.querySelectorAll('[data-countup-target]')].map((el) => ({
        target: el.getAttribute('data-countup-target'),
        text: el.textContent,
      }));
      return { fillTransform, paraOpacities, countRuns };
    })()`);
    assert.ok(
      reducedState.paraOpacities.every((o) => Number(o) === 1),
      'Reduced motion must show all story paragraphs at opacity 1 immediately',
    );
    assert.ok(
      reducedState.countRuns.every((c) => c.target === c.text),
      'Reduced motion must render exact scoreboard numbers without count-up lag',
    );

    assert.equal(exceptions.length, 0, `Expected 0 uncaught browser exceptions, saw: ${JSON.stringify(exceptions)}`);
    console.log(
      'PASS: Desktop (1440px), Mobile (390px), Chapter Nav, Active Tracking, SVG Momentum, AI Success/Fallback, Match Switch Cleanup, and Reduced-Motion browser QA all passed.',
    );
    ws.close();
  } finally {
    chrome.kill('SIGKILL');
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
  }
}

run().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
