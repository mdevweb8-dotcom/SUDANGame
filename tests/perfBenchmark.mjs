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

async function installPerfProbe(page) {
  await page.evaluate(() => {
    const eng = window.__SUDAN_ENGINE__;
    if (!eng || window.__PERF_PROBE__) return;

    const renderer = eng.rendering.renderer;
    const origRender = renderer.render.bind(renderer);

    const probe = {
      active: false,
      samples: [],
      renderMsSamples: [],
      drawCallSamples: [],
      triangleSamples: [],
      lastRenderEnd: 0,
      longTaskCount: 0,
      longTaskMaxMs: 0,
      longTaskTotalMs: 0,
      reset() {
        this.samples.length = 0;
        this.renderMsSamples.length = 0;
        this.drawCallSamples.length = 0;
        this.triangleSamples.length = 0;
        this.lastRenderEnd = 0;
        this.longTaskCount = 0;
        this.longTaskMaxMs = 0;
        this.longTaskTotalMs = 0;
      },
    };

    try {
      const obs = new PerformanceObserver((list) => {
        if (!probe.active) return;
        for (const entry of list.getEntries()) {
          probe.longTaskCount++;
          probe.longTaskTotalMs += entry.duration;
          if (entry.duration > probe.longTaskMaxMs) {
            probe.longTaskMaxMs = entry.duration;
          }
        }
      });
      obs.observe({ entryTypes: ['longtask'] });
    } catch {
      // longtask observer not supported
    }

    renderer.render = (scene, camera) => {
      const t0 = performance.now();
      const res = origRender(scene, camera);
      const t1 = performance.now();
      if (probe.active) {
        probe.renderMsSamples.push(t1 - t0);
        probe.drawCallSamples.push(renderer.info.render.calls);
        probe.triangleSamples.push(renderer.info.render.triangles);
        if (probe.lastRenderEnd > 0) {
          probe.samples.push(t1 - probe.lastRenderEnd);
        }
        probe.lastRenderEnd = t1;
      }
      return res;
    };

    window.__PERF_PROBE__ = probe;
  });
}

async function sampleScenario(page, name, durationMs = 2200, whileRunning = null) {
  await page.evaluate(() => {
    window.__PERF_PROBE__.reset();
    window.__PERF_PROBE__.active = true;
  });

  if (whileRunning) {
    await whileRunning(durationMs);
  } else {
    await page.waitForTimeout(durationMs);
  }

  const stats = await page.evaluate((scenarioName) => {
    const probe = window.__PERF_PROBE__;
    probe.active = false;
    const eng = window.__SUDAN_ENGINE__;
    const info = eng.rendering.renderer.info;

    const frameTimes = probe.samples.slice();
    const sorted = frameTimes.slice().sort((a, b) => a - b);
    const avgFrameMs =
      frameTimes.length > 0
        ? frameTimes.reduce((acc, v) => acc + v, 0) / frameTimes.length
        : 0;
    const avgFps = avgFrameMs > 0 ? 1000 / avgFrameMs : 0;

    // 1% Low FPS (average of slowest 1% frame intervals, minimum 1 frame)
    const slowCount = Math.max(1, Math.ceil(sorted.length * 0.01));
    const slowestSlice = sorted.slice(-slowCount);
    const p99FrameMs =
      slowestSlice.length > 0
        ? slowestSlice.reduce((acc, v) => acc + v, 0) / slowestSlice.length
        : 0;
    const low1PctFps = p99FrameMs > 0 ? 1000 / p99FrameMs : 0;

    const avgRenderMs =
      probe.renderMsSamples.length > 0
        ? probe.renderMsSamples.reduce((a, b) => a + b, 0) / probe.renderMsSamples.length
        : 0;
    const avgDraws =
      probe.drawCallSamples.length > 0
        ? probe.drawCallSamples.reduce((a, b) => a + b, 0) / probe.drawCallSamples.length
        : info.render.calls;
    const avgTris =
      probe.triangleSamples.length > 0
        ? probe.triangleSamples.reduce((a, b) => a + b, 0) / probe.triangleSamples.length
        : info.render.triangles;

    let maxSpikeMs = sorted.length > 0 ? sorted[sorted.length - 1] : 0;
    let sceneNodes = 0;
    let visibleMeshes = 0;
    let skinnedMeshes = 0;
    eng.rendering.scene.traverse((obj) => {
      sceneNodes++;
      if (obj.isMesh && obj.visible) visibleMeshes++;
      if (obj.isSkinnedMesh && obj.visible) skinnedMeshes++;
    });

    const heapMB = performance.memory
      ? Number((performance.memory.usedJSHeapSize / (1024 * 1024)).toFixed(2))
      : null;

    return {
      scenario: scenarioName,
      frames: probe.renderMsSamples.length,
      avgFps: Number(avgFps.toFixed(2)),
      low1PctFps: Number(low1PctFps.toFixed(2)),
      avgFrameMs: Number(avgFrameMs.toFixed(2)),
      maxSpikeMs: Number(maxSpikeMs.toFixed(2)),
      avgRenderCpuMs: Number(avgRenderMs.toFixed(2)),
      drawCalls: Math.round(avgDraws),
      triangles: Math.round(avgTris),
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs ? info.programs.length : 0,
      sceneNodes,
      visibleMeshes,
      skinnedMeshes,
      heapMB,
      longTasks: probe.longTaskCount,
      longTaskMaxMs: Number(probe.longTaskMaxMs.toFixed(2)),
    };
  }, name);

  return stats;
}

async function runCpuLoopMicrobenchmark(page) {
  return page.evaluate(() => {
    const eng = window.__SUDAN_ENGINE__;
    const pos = eng.playerPos.clone();
    const dt = 1 / 60;
    const tStart = performance.now();
    const steps = 180;
    for (let i = 0; i < steps; i++) {
      eng.world.update(i * dt, dt, eng.playerPos);
      eng.physics.moveCharacter(pos, { x: 0.03, y: -0.005, z: 0.02 });
      eng.physics.raycastCameraObstacles(
        { x: pos.x, y: pos.y + 1.5, z: pos.z },
        { x: 0, y: 0.25, z: 0.96 },
        4.5
      );
      eng.animator.update(eng.playerRig, dt, {
        horizontalSpeed: 2.5,
        verticalVelocity: 0,
        isGrounded: true,
        turnDeltaYaw: 0,
        isCrouching: false,
        isSitting: false,
        isCarrying: false,
        isTalking: false,
        isInteracting: false,
        transitionState: 'none',
        standingUpTimer: 0,
        lookPitch: 0,
      });
      eng.cameraSystem.update(dt, eng.playerPos, eng.playerRig, eng.physics, 2.5, false, false, 0, 1, false, 0);
      eng.rendering.updateTimeOfDay(750 + i * 0.2, false, eng.cameraSystem.camera.position, i * dt);
    }
    const totalMs = performance.now() - tStart;
    return {
      cpuSteps: steps,
      totalCpuMs: Number(totalMs.toFixed(2)),
      avgStepCpuMs: Number((totalMs / steps).toFixed(3)),
    };
  });
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--enable-precise-memory-info',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
    ],
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  const playBtn = page.locator('button', { hasText: 'إنشاء ولعب' }).first();
  await playBtn.waitFor({ state: 'visible', timeout: 15000 });

  const loadT0 = Date.now();
  await playBtn.click();
  await page.locator('button', { hasText: 'القائمة' }).waitFor({ state: 'visible', timeout: 45000 });
  const loadTimeMs = Date.now() - loadT0;

  // Wake up from bed first so player can freely move/teleport across all scenarios
  const wakeBtn = page.locator('button', { hasText: 'النهوض من السرير' }).first();
  if (await wakeBtn.isVisible().catch(() => false)) {
    await wakeBtn.click();
    await page.waitForFunction(() => {
      const eng = window.__SUDAN_ENGINE__;
      return Boolean(eng && eng.wakeUpTimer <= 0 && !eng.isSleepingOnBed);
    }, { timeout: 10000 });
  }
  await page.waitForTimeout(400);

  await installPerfProbe(page);

  const results = [];

  // 1. Empty / Sky view (standing at open edge looking skyward)
  await page.evaluate(() => {
    const eng = window.__SUDAN_ENGINE__;
    eng.playerPos.set(0, 0, -24.5);
    eng.physics.teleportPlayer(0, 0, -24.5);
    eng.cameraSystem.setInitialYaw(0);
    eng.cameraSystem.addLookDelta(0, -1800, 1.0); // tilt up toward open Nile/sky
  });
  results.push(await sampleScenario(page, '1_Empty_Sky_Edge'));

  // 2. Crowded City View (Central Khartoum Plaza facing shops, houses, traffic)
  await page.evaluate(() => {
    const eng = window.__SUDAN_ENGINE__;
    eng.playerPos.set(0, 0, 26);
    eng.physics.teleportPlayer(0, 0, 26);
    eng.cameraSystem.setInitialYaw(Math.PI);
    eng.cameraSystem.addLookDelta(0, 1200, 1.0);
  });
  results.push(await sampleScenario(page, '2_Crowded_City_Plaza'));

  // 3. Multiple Characters (Souq Shop area with Boss, Supplier, Collector & Street NPCs)
  await page.evaluate(() => {
    const eng = window.__SUDAN_ENGINE__;
    eng.playerPos.set(22.0, 0.03, 35.2);
    eng.physics.teleportPlayer(22.0, 0.03, 35.2);
    eng.cameraSystem.setInitialYaw(Math.PI);
  });
  results.push(await sampleScenario(page, '3_Multiple_Characters_Souq'));

  // 4. Driving Vehicle on Khartoum Road
  await page.evaluate(() => {
    const eng = window.__SUDAN_ENGINE__;
    const vehs = eng.world.vehicles.controller.getAllVehicles();
    if (vehs.length > 0) {
      eng.enterVehicleById(vehs[0].id, 'driver');
    }
  });
  results.push(
    await sampleScenario(page, '4_Driving_Vehicle', 2200, async (dur) => {
      await page.keyboard.down('KeyW');
      await page.keyboard.down('KeyA');
      await page.waitForTimeout(dur * 0.5);
      await page.keyboard.up('KeyA');
      await page.waitForTimeout(dur * 0.5);
      await page.keyboard.up('KeyW');
    })
  );
  await page.evaluate(() => {
    const eng = window.__SUDAN_ENGINE__;
    eng.exitCurrentVehicle();
  });

  // 5. Moving Camera Orbit
  await page.evaluate(() => {
    const eng = window.__SUDAN_ENGINE__;
    eng.playerPos.set(0, 0, 12);
    eng.physics.teleportPlayer(0, 0, 12);
  });
  results.push(
    await sampleScenario(page, '5_Moving_Camera_Orbit', 2200, async (dur) => {
      const steps = 20;
      for (let i = 0; i < steps; i++) {
        await page.evaluate(() => window.__SUDAN_ENGINE__.cameraSystem.addLookDelta(90, 0, 1.0));
        await page.waitForTimeout(dur / steps);
      }
    })
  );

  // 6. Night vs Day Lighting (Night 23:00 with lights)
  await page.evaluate(() => {
    const eng = window.__SUDAN_ENGINE__;
    eng.world.buildings.npcAi.setGameTimeMinutes(23 * 60);
    eng.world.shop.toggleLights();
    eng.playerPos.set(16, 0, 31);
    eng.physics.teleportPlayer(16, 0, 31);
  });
  results.push(await sampleScenario(page, '6_Night_Lighting'));

  // 7. Day High-Quality Preset / Shadow Camera Simulation
  await page.evaluate(() => {
    const eng = window.__SUDAN_ENGINE__;
    eng.world.buildings.npcAi.setGameTimeMinutes(12 * 60 + 30);
    eng.applySettings({ ...eng.currentSettings, quality: 'high' });
    eng.playerPos.set(0, 0, 18);
    eng.physics.teleportPlayer(0, 0, 18);
  });
  results.push(await sampleScenario(page, '7_High_Quality_Lighting'));

  // Reset back to medium for consistent remaining tests
  await page.evaluate(() => {
    const eng = window.__SUDAN_ENGINE__;
    eng.applySettings({ ...eng.currentSettings, quality: 'medium' });
  });

  // 8. World Zone Traversal (Corniche -> Plaza -> Souq -> House)
  results.push(
    await sampleScenario(page, '8_Zone_Traversal', 2200, async (dur) => {
      const waypoints = [
        [0, 0, -18],
        [0, 0, 14],
        [22, 0.03, 36],
        [-16, 0.03, 75],
      ];
      for (const [x, y, z] of waypoints) {
        await page.evaluate(
          ([wx, wy, wz]) => {
            const eng = window.__SUDAN_ENGINE__;
            eng.playerPos.set(wx, wy, wz);
            eng.physics.teleportPlayer(wx, wy, wz);
          },
          [x, y, z]
        );
        await page.waitForTimeout(dur / waypoints.length);
      }
    })
  );

  // 9. Many Interactable Objects (Inside Souq Shop surrounded by shelves, bottles, crates)
  await page.evaluate(() => {
    const eng = window.__SUDAN_ENGINE__;
    eng.playerPos.set(22.0, 0.03, 38.0);
    eng.physics.teleportPlayer(22.0, 0.03, 38.0);
    eng.cameraSystem.setInitialYaw(0.4);
  });
  results.push(await sampleScenario(page, '9_Interactable_Props_Shop'));

  // Raw uncapped CPU simulation benchmark (180 frames)
  const cpuBench = await runCpuLoopMicrobenchmark(page);

  const report = {
    timestamp: new Date().toISOString(),
    loadTimeMs,
    cpuMicrobenchmark: cpuBench,
    scenarios: results,
  };

  console.log(JSON.stringify(report, null, 2));

  await context.close();
  await browser.close();
}

main().catch((err) => {
  console.error('BENCHMARK FAILED:', err);
  process.exit(1);
});
