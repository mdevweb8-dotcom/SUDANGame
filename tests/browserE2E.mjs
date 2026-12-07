import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = (() => {
  try {
    return require('playwright');
  } catch {
    return require('/usr/local/share/bun-global/node_modules/playwright');
  }
})();

const BASE_URL = 'http://localhost:3000/';

function rectsOverlap(a, b, pad = 1) {
  return !(
    a.right <= b.left + pad ||
    a.left >= b.right - pad ||
    a.bottom <= b.top + pad ||
    a.top >= b.bottom - pad
  );
}

function assertInsideViewport(rect, vw, vh, label) {
  assert.ok(rect.width > 0 && rect.height > 0, `${label}: zero size rect ${JSON.stringify(rect)}`);
  assert.ok(rect.left >= -1, `${label}: clipped left (${rect.left})`);
  assert.ok(rect.right <= vw + 1, `${label}: overflowed right (${rect.right} > ${vw})`);
  assert.ok(rect.top >= -1, `${label}: clipped top (${rect.top})`);
  assert.ok(rect.bottom <= vh + 1, `${label}: overflowed bottom (${rect.bottom} > ${vh})`);
}

async function measureHudGeometry(page) {
  return page.evaluate(() => {
    const pick = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return null;
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    };

    const pauseBtn = Array.from(document.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('القائمة')
    );
    const phoneBtn = document.querySelector('button[aria-label="الهاتف"]');
    const bagBtn = document.querySelector('button[aria-label="الحقيبة"]');
    const camBtn = Array.from(document.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === '3P' || b.textContent?.trim() === '1P'
    );

    const statusStrip = Array.from(document.querySelectorAll('div')).find(
      (d) => d.textContent?.includes('اليوم') && d.textContent?.includes('طاقة') && d.className.includes('rounded-xl')
    );
    const taskBanner = Array.from(document.querySelectorAll('div')).find(
      (d) => d.className.includes('bg-emerald-950') && d.className.includes('rounded-xl')
    );
    const dialogueToast = Array.from(document.querySelectorAll('div')).find(
      (d) => d.className.includes('bg-[#16120f]/95') && d.querySelector('p')
    );
    const promptBtn = Array.from(document.querySelectorAll('button')).find((b) =>
      Array.from(b.querySelectorAll('span')).some((s) => s.textContent?.trim() === 'E')
    );
    const minimap = document.querySelector('button[title*="الخريطة"], [data-testid="minimap-hud"], canvas[width="128"], canvas[width="118"]');
    const minimapBox =
      minimap?.closest('div.pointer-events-auto') || minimap;

    const jumpBtn = Array.from(document.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('قفز')
    );
    const sprintBtn = Array.from(document.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('جري')
    );
    const crouchBtn = Array.from(document.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('انحناء')
    );

    // Joystick container on left bottom
    const joyKnob = Array.from(document.querySelectorAll('div')).find((d) =>
      d.className.includes('touch-none') && d.getBoundingClientRect().left < window.innerWidth * 0.45 && d.getBoundingClientRect().top > window.innerHeight * 0.5
    );

    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      pauseBtn: pick(pauseBtn),
      phoneBtn: pick(phoneBtn),
      bagBtn: pick(bagBtn),
      camBtn: pick(camBtn),
      statusStrip: pick(statusStrip),
      taskBanner: pick(taskBanner),
      dialogueToast: pick(dialogueToast),
      promptBtn: pick(promptBtn),
      minimap: pick(minimapBox),
      jumpBtn: pick(jumpBtn),
      sprintBtn: pick(sprintBtn),
      crouchBtn: pick(crouchBtn),
      joystick: pick(joyKnob),
    };
  });
}

function assertHudNoOverlaps(geo, label) {
  const { vw, vh } = geo;
  const entries = Object.entries(geo).filter(
    ([k, v]) => k !== 'vw' && k !== 'vh' && v !== null
  );

  for (const [name, rect] of entries) {
    assertInsideViewport(rect, vw, vh, `${label}.${name}`);
  }

  // Pairwise non-overlap across logically separate HUD zones
  const checkPairs = [
    ['pauseBtn', 'phoneBtn'],
    ['phoneBtn', 'bagBtn'],
    ['bagBtn', 'camBtn'],
    ['pauseBtn', 'minimap'],
    ['camBtn', 'minimap'],
    ['statusStrip', 'minimap'],
    ['taskBanner', 'minimap'],
    ['statusStrip', 'dialogueToast'],
    ['taskBanner', 'dialogueToast'],
    ['minimap', 'dialogueToast'],
    ['dialogueToast', 'promptBtn'],
    ['promptBtn', 'joystick'],
    ['promptBtn', 'jumpBtn'],
    ['promptBtn', 'sprintBtn'],
    ['promptBtn', 'crouchBtn'],
    ['joystick', 'crouchBtn'],
    ['jumpBtn', 'sprintBtn'],
    ['sprintBtn', 'crouchBtn'],
  ];

  for (const [aName, bName] of checkPairs) {
    const a = geo[aName];
    const b = geo[bName];
    if (!a || !b) continue;
    assert.equal(
      rectsOverlap(a, b, 1),
      false,
      `${label}: HUD overlap between ${aName} (${JSON.stringify(a)}) and ${bName} (${JSON.stringify(b)})`
    );
  }
}

async function verifyModalFitsViewport(page, modalId, modalHeadingText, vw, vh, label) {
  await page.evaluate((m) => {
    window.__GAME_STORE__.getState().setActiveModal(m);
  }, modalId);
  await page.waitForTimeout(300);

  const modalBox = await page.evaluate((heading) => {
    const allFixed = Array.from(document.querySelectorAll('div.fixed.inset-0'));
    const topModalOverlay = allFixed.find(
      (el) => el.textContent?.includes(heading) && getComputedStyle(el).zIndex !== '20'
    );
    if (!topModalOverlay) return null;
    const dialog = topModalOverlay.firstElementChild;
    const r = (dialog ?? topModalOverlay).getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  }, modalHeadingText);

  assert.ok(modalBox, `${label}: modal containing "${modalHeadingText}" did not render`);
  assertInsideViewport(modalBox, vw, vh, `${label} modal(${modalHeadingText})`);

  await page.evaluate(() => {
    window.__GAME_STORE__.getState().setActiveModal('none');
  });
  await page.waitForTimeout(150);
}

async function runViewportCheck(browser, width, height, runGameplayFlow = false) {
  console.log(`Testing live browser viewport ${width}x${height} (mobile touch)...`);
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  const localAssetFailures = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (!txt.includes('WebSocket') && !txt.includes('fonts.googleapis')) {
        consoleErrors.push(txt);
      }
    }
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('requestfailed', (req) => {
    const url = req.url();
    if (url.startsWith('http://localhost:3000')) {
      localAssetFailures.push(`${url} -> ${req.failure()?.errorText}`);
    }
  });

  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });

  // Enter world directly via first preset's "إنشاء ولعب"
  const playBtn = page.locator('button', { hasText: 'إنشاء ولعب' }).first();
  await playBtn.waitFor({ state: 'visible', timeout: 15000 });
  await playBtn.click();

  // Wait for world loading to complete and Pause/Menu button to appear in GameHUD
  await page.locator('button', { hasText: 'القائمة' }).waitFor({ state: 'visible', timeout: 35000 });
  await page.waitForTimeout(800);

  // Check WebGL canvas present & non-zero
  const canvasRect = await page.evaluate(() => {
    const c = document.querySelector('canvas');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return { width: r.width, height: r.height };
  });
  assert.ok(canvasRect && canvasRect.width >= width * 0.9 && canvasRect.height >= height * 0.9, `Canvas did not size cleanly: ${JSON.stringify(canvasRect)}`);

  // Trigger worst-case simultaneous HUD: wake-up dialogue toast + prompt
  // First click wake-up button to wake up from bed (triggers dialogueToast + wake_up anim!)
  const wakeBtn = page.locator('button', { hasText: 'النهوض من السرير' }).first();
  await wakeBtn.waitFor({ state: 'visible', timeout: 5000 });
  await wakeBtn.click();
  await page.waitForFunction(() => {
    const eng = window.__SUDAN_ENGINE__;
    return Boolean(eng && eng['wakeUpTimer'] <= 0 && !eng['isSleepingOnBed']);
  }, { timeout: 10000 });
  await page.waitForTimeout(300);

  // Trigger simulated long toast + shop task banner check via store state if needed so layout density is stress-tested
  await page.evaluate(() => {
    // Dispatch harmless keyboard/toast test via window if store exposed, else rely on natural wake toast
  });

  // Assert wake-up toast & HUD fit cleanly with zero overlaps
  const hudGeo = await measureHudGeometry(page);
  assert.ok(hudGeo.pauseBtn, `${width}x${height}: Pause button missing`);
  assert.ok(hudGeo.statusStrip, `${width}x${height}: Status strip missing`);
  assert.ok(hudGeo.minimap, `${width}x${height}: Minimap missing`);
  assert.ok(hudGeo.joystick, `${width}x${height}: Mobile joystick missing`);
  assert.ok(hudGeo.jumpBtn, `${width}x${height}: Mobile jump button missing`);
  assertHudNoOverlaps(hudGeo, `HUD_${width}x${height}`);

  if (runGameplayFlow) {
    // 1. Toggle 3P -> 1P -> 3P
    const camBtn = page.locator('button', { hasText: /^3P$/ }).first();
    await camBtn.click();
    await page.waitForTimeout(250);
    await page.locator('button', { hasText: /^1P$/ }).first().waitFor({ state: 'visible', timeout: 3000 });
    await page.locator('button', { hasText: /^1P$/ }).first().click();
    await page.waitForTimeout(250);

    // 2. Real movement + camera drag test on live GameEngine
    const startPos = await page.evaluate(() => {
      const eng = window.__SUDAN_ENGINE__;
      return eng ? { x: eng['playerPos'].x, y: eng['playerPos'].y, z: eng['playerPos'].z } : null;
    });
    assert.ok(startPos, 'GameEngine instance not attached on window.__SUDAN_ENGINE__');

    // Drag camera look on right side of viewport
    await page.mouse.move(width * 0.72, height * 0.45);
    await page.mouse.down();
    await page.mouse.move(width * 0.52, height * 0.42, { steps: 8 });
    await page.mouse.up();

    // Focus canvas and hold W to walk forward
    await page.evaluate(() => {
      const eng = window.__SUDAN_ENGINE__;
      eng?.input.focusCanvas();
    });
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1200);
    await page.keyboard.up('KeyW');

    const endPos = await page.evaluate(() => {
      const eng = window.__SUDAN_ENGINE__;
      return {
        x: eng['playerPos'].x,
        y: eng['playerPos'].y,
        z: eng['playerPos'].z,
        camPos: {
          x: eng.cameraSystem.camera.position.x,
          y: eng.cameraSystem.camera.position.y,
          z: eng.cameraSystem.camera.position.z,
        },
        camHit: eng.physics.isPointInsideCameraObstacles(
          {
            x: eng.cameraSystem.camera.position.x,
            y: eng.cameraSystem.camera.position.y,
            z: eng.cameraSystem.camera.position.z,
          },
          0.02
        ),
      };
    });

    const movedDist = Math.hypot(endPos.x - startPos.x, endPos.z - startPos.z);
    assert.ok(movedDist > 0.2, `Player failed to walk in live browser (moved=${movedDist.toFixed(3)}m)`);
    assert.ok(Math.abs(endPos.y - 0.03) < 0.02, `Player indoor floor Y misaligned in live browser: y=${endPos.y}`);
    assert.equal(endPos.camHit, null, `Live camera clipped inside collider: ${endPos.camHit}`);
  }

  // Test Modals fit viewport without clipping on mobile!
  await verifyModalFitsViewport(page, 'pause', 'إيقاف مؤقت', width, height, `Pause_${width}x${height}`);
  await verifyModalFitsViewport(page, 'settings', 'إعدادات', width, height, `Settings_${width}x${height}`);
  await verifyModalFitsViewport(page, 'inventory', 'الحقيبة', width, height, `Inventory_${width}x${height}`);
  await verifyModalFitsViewport(page, 'whatsapp', 'الهاتف', width, height, `WhatsApp_${width}x${height}`);
  await verifyModalFitsViewport(page, 'debtPayment', 'عصام', width, height, `DebtPayment_${width}x${height}`);

  // Test interactive UI button click directly in HUD
  const pauseBtn = page.locator('button', { hasText: 'القائمة' }).first();
  await pauseBtn.click();
  await page.waitForTimeout(250);
  assert.equal(
    await page.evaluate(() => window.__GAME_STORE__.getState().activeModal),
    'pause',
    'Clicking Pause button in GameHUD did not set activeModal to pause'
  );
  const resumeBtn = page.locator('button', { hasText: 'متابعة اللعب' }).first();
  await resumeBtn.click();
  await page.waitForTimeout(200);
  assert.equal(
    await page.evaluate(() => window.__GAME_STORE__.getState().activeModal),
    'none',
    'Clicking متابعة اللعب button did not resume to activeModal none'
  );

  assert.deepEqual(pageErrors, [], `Uncaught page errors on ${width}x${height}: ${pageErrors.join(' | ')}`);
  assert.deepEqual(localAssetFailures, [], `Local asset failures on ${width}x${height}: ${localAssetFailures.join(' | ')}`);
  assert.deepEqual(consoleErrors, [], `Console errors on ${width}x${height}: ${consoleErrors.join(' | ')}`);

  await context.close();
  console.log(`PASS: Viewport ${width}x${height}`);
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
    ],
  });

  try {
    await runViewportCheck(browser, 390, 844, true);
    await runViewportCheck(browser, 360, 800, false);
    await runViewportCheck(browser, 412, 915, false);
    console.log('ALL TEST D LIVE BROWSER & MOBILE HUD CHECKS PASSED!');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('TEST D FAILED:', err);
  process.exit(1);
});
