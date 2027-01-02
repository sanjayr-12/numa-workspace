import assert from 'node:assert/strict';
import test from 'node:test';

import {
  formatSummaryMarkdown,
  parseFlashlightResult,
  summarizePerformance,
} from './summarize-performance.mjs';

function measure(index, perName, { fps = null, ram = 100 } = {}) {
  return {
    time: index * 500,
    cpu: { perName, perCore: {} },
    ...(fps === null ? {} : { fps }),
    ...(ram === null ? {} : { ram }),
  };
}

function result(iterations, extra = {}) {
  return {
    name: 'scenario',
    status: 'SUCCESS',
    iterations,
    specs: { refreshRate: 60 },
    ...extra,
  };
}

function iteration(measures, { status = 'SUCCESS', time = 1000 } = {}) {
  return { time, status, measures };
}

const baseMetadata = {
  device: { name: 'AOSP API 35 emulator', api: 35, gpu: 'swiftshader', refreshRate: 60 },
  scenarios: [
    {
      name: 'ui-tour',
      title: 'Home and Settings tour',
      file: 'scenario-ui-tour.json',
      status: 'passed',
    },
  ],
};

test('summarizes iterations, CPU, RAM, FPS, JS thread, runtime, and heuristic score', () => {
  const raw = result([
    iteration([
      measure(0, { mqt_v_js: 10, RenderThread: 20 }, { fps: 60, ram: 100 }),
      measure(1, { mqt_v_js: 20, RenderThread: 10 }, { fps: 58, ram: 102 }),
    ]),
    iteration(
      [
        measure(0, { mqt_v_js: 30, RenderThread: 0 }, { fps: 56, ram: 98 }),
        measure(1, { mqt_v_js: 10, RenderThread: 20 }, { fps: 54, ram: 100 }),
      ],
      { time: 2000 }
    ),
  ]);

  const summary = summarizePerformance(baseMetadata, () => raw);

  assert.equal(summary.ok, true);
  assert.equal(summary.scenarios[0].status, 'passed');
  assert.deepEqual(summary.scenarios[0].iterationStats, {
    total: 2,
    successful: 2,
    failed: 0,
    averageRuntimeMs: 1500,
  });
  assert.deepEqual(summary.scenarios[0].metrics, {
    averageCpuPercent: 30,
    averageRamMb: 100,
    averageFps: 57,
    fpsP10: 54.6,
    fpsP50: 57,
    fpsP90: 59.4,
    fpsBelow30Percent: 0,
    renderThreadCpuPercent: 12.5,
    uiThreadCpuPercent: null,
    jsThreadCpuPercent: 17.5,
    jsThreadName: 'mqt_v_js',
    highCpuPercent: 0,
    threadLockPercent: 0,
    score: 98,
    refreshRate: 60,
    measureCount: 4,
  });
});

test('reports thread averages and the low-FPS tail of each scenario', () => {
  const raw = result([
    iteration([
      measure(0, { mqt_v_js: 10, RenderThread: 10, 'UI Thread': 4 }, { fps: 20 }),
      measure(1, { mqt_v_js: 10, RenderThread: 20, 'UI Thread': 6 }, { fps: 50 }),
      measure(2, { mqt_v_js: 10, RenderThread: 10, 'UI Thread': 4 }, { fps: 60 }),
      measure(3, { mqt_v_js: 10, RenderThread: 20, 'UI Thread': 6 }, { fps: 60 }),
    ]),
  ]);

  const metrics = summarizePerformance(baseMetadata, () => raw).scenarios[0].metrics;

  assert.equal(metrics.renderThreadCpuPercent, 15);
  assert.equal(metrics.uiThreadCpuPercent, 5);
  assert.equal(metrics.fpsP10, 29);
  assert.equal(metrics.fpsP50, 55);
  assert.equal(metrics.fpsP90, 60);
  assert.equal(metrics.fpsBelow30Percent, 25);
});

test('recognizes legacy mqt_js threads and applies high-CPU thread-lock penalties', () => {
  const raw = result([
    iteration([
      measure(0, { mqt_js: 95, RenderThread: 10 }),
      measure(1, { mqt_js: 95, RenderThread: 10 }),
    ]),
  ]);

  const summary = summarizePerformance(
    {
      ...baseMetadata,
      scenarios: [{ ...baseMetadata.scenarios[0], name: 'startup', file: 'startup.json' }],
    },
    () => raw
  );
  const metrics = summary.scenarios[0].metrics;

  assert.equal(metrics.averageFps, null);
  assert.equal(metrics.jsThreadName, 'mqt_js');
  assert.equal(metrics.jsThreadCpuPercent, 95);
  assert.equal(metrics.averageCpuPercent, 105);
  assert.equal(metrics.highCpuPercent, 100);
  assert.equal(metrics.threadLockPercent, 100);
  assert.equal(metrics.score, 0);
});

test('marks scenarios failed when metadata fails, a result is missing, or an iteration failed', () => {
  const metadata = {
    ...baseMetadata,
    scenarios: [
      {
        ...baseMetadata.scenarios[0],
        name: 'startup',
        status: 'failed',
        error: 'flow crashed\nwith trace',
      },
      { ...baseMetadata.scenarios[0], name: 'missing', file: 'missing.json', status: 'passed' },
      { ...baseMetadata.scenarios[0], name: 'partial', file: 'partial.json', status: 'passed' },
    ],
  };
  const failedIteration = result([
    iteration([measure(0, { mqt_js: 20 }, { fps: 60, ram: 90 })]),
    iteration([], { status: 'FAILURE', time: 500 }),
  ]);

  const summary = summarizePerformance(metadata, (file) => {
    if (file === 'partial.json') return failedIteration;
    throw new Error('missing');
  });

  assert.equal(summary.ok, false);
  assert.equal(summary.scenarios[0].status, 'failed');
  assert.equal(summary.scenarios[0].error, 'flow crashed with trace');
  assert.equal(summary.scenarios[1].error, 'result file is missing or invalid');
  assert.equal(summary.scenarios[2].status, 'failed');
  assert.equal(summary.scenarios[2].error, 'one or more Flashlight iterations failed');
  assert.deepEqual(summary.scenarios[2].iterationStats, {
    total: 2,
    successful: 1,
    failed: 1,
    averageRuntimeMs: 1000,
  });
  assert.equal(summary.scenarios[2].metrics.averageCpuPercent, 20);
});

test('rejects malformed or untrusted inputs and sanitizes metadata', () => {
  assert.throws(() => parseFlashlightResult(null), /missing iterations/);
  assert.throws(() => parseFlashlightResult({ iterations: {} }), /missing iterations/);

  const malformedMeasures = result([
    iteration([
      { time: 0, cpu: { perName: { mqt_js: '95', bad: -1 } } },
      measure(1, { mqt_js: 10 }, { fps: 60, ram: 100 }),
      { time: 2, cpu: { perName: { mqt_js: Number.NaN } } },
    ]),
  ]);
  const parsed = parseFlashlightResult(malformedMeasures);
  assert.equal(parsed.iterations[0].measures.length, 1);
  assert.deepEqual(parsed.iterations[0].measures[0].perName, { mqt_js: 10 });

  const metadata = {
    device: { name: 'A'.repeat(300), api: '35', gpu: 'swiftshader', refreshRate: 9999 },
    scenarios: [
      {
        name: '../../evil script',
        title: 'T'.repeat(300),
        file: '../../x.json',
        status: 'passed',
      },
    ],
    coldStart: { samplesMs: [1200, 900, 1500, 1100, -5, 'bad'] },
  };
  let requestedFile = null;
  const summary = summarizePerformance(metadata, (file) => {
    requestedFile = file;
    return result([iteration([measure(0, { mqt_js: 5 })])]);
  });

  assert.equal(summary.device.name.length, 80);
  assert.equal(summary.device.refreshRate, 60);
  assert.equal(summary.scenarios[0].name, 'evil-script');
  assert.equal(requestedFile, 'x.json');
  assert.deepEqual(summary.coldStart.samplesMs, [1200, 900, 1500, 1100]);
  assert.equal(summary.coldStart.medianMs, 1150);

  const failedSummary = summarizePerformance(
    {
      ...baseMetadata,
      scenarios: [
        {
          ...baseMetadata.scenarios[0],
          status: 'failed',
          error: `  bad\n${'E'.repeat(1000)}  `,
        },
      ],
    },
    () => {
      throw new Error('should not read');
    }
  );
  assert.equal(failedSummary.scenarios[0].error.length, 500);
  assert.ok(!failedSummary.scenarios[0].error.includes('\n'));
});

test('handles missing metadata and formats a readable markdown summary', () => {
  const summary = summarizePerformance(null, () => {
    throw new Error('should not read');
  });
  assert.equal(summary.ok, false);
  assert.match(summary.error, /run metadata/);
  assert.match(formatSummaryMarkdown(summary), /No performance data/);

  const passed = summarizePerformance(
    {
      ...baseMetadata,
      coldStart: { samplesMs: [1000, 900, 1100] },
      scenarios: [
        baseMetadata.scenarios[0],
        {
          ...baseMetadata.scenarios[0],
          name: 'recovery',
          title: 'Recovery',
          file: 'recovery.json',
          status: 'passed',
        },
      ],
    },
    () => result([iteration([measure(0, { mqt_js: 12 }, { fps: 60, ram: 100 })])])
  );
  const markdown = formatSummaryMarkdown(passed);
  assert.match(markdown, /ADB cold-start median: \*\*1000 ms\*\*/);
  assert.match(
    markdown,
    /\| Home and Settings tour \| passed \| 1\/1 \| 12% \| — \| — \| 12% \(mqt_js\) \| 100 MB \| 60 \| 60\/60\/60 \| 0% \|/
  );
  assert.match(markdown, /emulator diagnostics only/);
  assert.equal(passed.ok, true);
});
