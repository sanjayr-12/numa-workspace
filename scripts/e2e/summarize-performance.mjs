#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const SCHEMA_VERSION = 1;
const POLLING_INTERVAL_MS = 500;
const HIGH_CPU_THRESHOLD = 90;
const JS_THREAD_NAMES = ['mqt_v_js', 'mqt_js'];
const RENDER_THREAD_NAME = 'RenderThread';
const UI_THREAD_NAME = 'UI Thread';
const LOW_FPS_THRESHOLD = 30;
const DEFAULT_REFRESH_RATE = 60;
const MAX_ERROR_LENGTH = 500;

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
    ? value
    : null;
}

function round(value, digits = 1) {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function sanitizeText(value, fallback, maxLength = 120) {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
  return cleaned || fallback;
}

function average(values) {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function percentile(values, fraction) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0];
  const position = (sorted.length - 1) * fraction;
  const lower = Math.floor(position);
  const upper = Math.min(sorted.length - 1, lower + 1);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

function normalizeMeasure(raw) {
  if (!isRecord(raw)) return null;
  const time = finiteNumber(raw.time, { max: 86_400_000 });
  const cpu = isRecord(raw.cpu) && isRecord(raw.cpu.perName) ? raw.cpu.perName : null;
  if (time === null || !cpu) return null;
  const perName = {};
  for (const [name, value] of Object.entries(cpu)) {
    const cpuUsage = finiteNumber(value, { max: 10_000 });
    if (cpuUsage !== null && name) perName[name] = cpuUsage;
  }
  if (Object.keys(perName).length === 0) return null;
  const ram = finiteNumber(raw.ram, { max: 1_000_000 });
  const fps = finiteNumber(raw.fps, { max: 1_000 });
  return { time, perName, ram, fps };
}

export function parseFlashlightResult(raw) {
  if (!isRecord(raw) || !Array.isArray(raw.iterations)) {
    throw new Error('result JSON is missing iterations');
  }
  const iterations = raw.iterations.filter(isRecord).map((iteration) => {
    const measures = Array.isArray(iteration.measures)
      ? iteration.measures.map(normalizeMeasure).filter(Boolean)
      : [];
    const declaredFailure = iteration.status === 'FAILURE';
    const ok = !declaredFailure && measures.length > 0;
    return {
      ok,
      timeMs: finiteNumber(iteration.time, { max: 86_400_000 }),
      measures,
    };
  });
  return {
    status: raw.status === 'FAILURE' ? 'FAILURE' : raw.status === 'SUCCESS' ? 'SUCCESS' : null,
    refreshRate: finiteNumber(raw.specs?.refreshRate, { min: 1, max: 240 }) ?? DEFAULT_REFRESH_RATE,
    iterations,
  };
}

function highCpuUsageByThread(measures) {
  const usage = {};
  for (const measure of measures) {
    for (const [name, cpu] of Object.entries(measure.perName)) {
      if (cpu > HIGH_CPU_THRESHOLD) {
        usage[name] = (usage[name] ?? 0) + POLLING_INTERVAL_MS;
      }
    }
  }
  return usage;
}

function averageCpuUsage(measures) {
  const totals = measures.map((measure) =>
    Object.values(measure.perName).reduce((sum, value) => sum + value, 0)
  );
  return average(totals);
}

function averageThreadCpu(measures, threadName) {
  let present = false;
  let total = 0;
  for (const measure of measures) {
    if (Object.hasOwn(measure.perName, threadName)) {
      present = true;
      total += measure.perName[threadName];
    }
  }
  return present ? total / measures.length : null;
}

function averageJsThreadCpu(measures) {
  const counts = new Map(JS_THREAD_NAMES.map((name) => [name, 0]));
  for (const measure of measures) {
    for (const name of JS_THREAD_NAMES) {
      if (Object.hasOwn(measure.perName, name)) {
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }
    }
  }
  let selected = null;
  let selectedCount = 0;
  for (const [name, count] of counts) {
    if (count > selectedCount) {
      selected = name;
      selectedCount = count;
    }
  }
  if (!selected) return null;
  return {
    threadName: selected,
    averageCpuPercent: average(
      measures.map((measure) =>
        Object.hasOwn(measure.perName, selected) ? measure.perName[selected] : 0
      )
    ),
  };
}

function scoreFromMetrics({ averageFps, averageCpu, threadLockFraction, refreshRate }) {
  if (averageCpu === null) return null;
  const cpuScore = Math.min(Math.max(0, -0.31666666666667 * averageCpu + 116), 100);
  const scores = [cpuScore];
  if (averageFps !== null) scores.push((averageFps * 100) / refreshRate);
  const score = Math.max(0, average(scores) * (1 - Math.min(1, threadLockFraction)));
  return Math.round(score);
}

function summarizeResult(result) {
  const successful = result.iterations.filter((iteration) => iteration.ok);
  const measures = successful.flatMap((iteration) => iteration.measures);
  const runtimes = successful.map((iteration) => iteration.timeMs).filter((time) => time !== null);
  const iterationStats = {
    total: result.iterations.length,
    successful: successful.length,
    failed: result.iterations.length - successful.length,
    averageRuntimeMs: round(average(runtimes)),
  };

  if (measures.length === 0) {
    return {
      iterationStats,
      metrics: null,
      ok: false,
      error: 'no performance measures were recorded',
    };
  }

  const fpsValues = measures.map((measure) => measure.fps).filter((fps) => fps !== null);
  const averageFps = average(fpsValues);
  const averageRamMb = average(
    measures.map((measure) => measure.ram).filter((ram) => ram !== null)
  );
  const averageCpuPercent = averageCpuUsage(measures);
  const renderThreadCpuPercent = averageThreadCpu(measures, RENDER_THREAD_NAME);
  const uiThreadCpuPercent = averageThreadCpu(measures, UI_THREAD_NAME);
  const jsThread = averageJsThreadCpu(measures);
  const highCpuMeasures = measures.filter((measure) =>
    Object.values(measure.perName).some((cpu) => cpu > HIGH_CPU_THRESHOLD)
  );

  const highCpuUsageMaps = successful.map((iteration) => highCpuUsageByThread(iteration.measures));
  const highCpuThreadNames = new Set(highCpuUsageMaps.flatMap((map) => Object.keys(map)));
  let totalHighCpuMs = 0;
  for (const name of highCpuThreadNames) {
    const values = highCpuUsageMaps.map((map) => map[name] ?? 0);
    totalHighCpuMs += average(values) ?? 0;
  }
  const minMeasures = Math.min(...successful.map((iteration) => iteration.measures.length));
  const totalMeasureMs = Math.max(1, minMeasures * POLLING_INTERVAL_MS);
  const threadLockFraction = totalHighCpuMs / totalMeasureMs;
  const refreshRate = result.refreshRate;

  const failedIterations = iterationStats.failed > 0 || result.status === 'FAILURE';
  return {
    iterationStats,
    ok: !failedIterations,
    error: failedIterations ? 'one or more Flashlight iterations failed' : null,
    metrics: {
      averageCpuPercent: round(averageCpuPercent),
      averageRamMb: round(averageRamMb),
      averageFps: round(averageFps),
      fpsP10: round(percentile(fpsValues, 0.1)),
      fpsP50: round(percentile(fpsValues, 0.5)),
      fpsP90: round(percentile(fpsValues, 0.9)),
      fpsBelow30Percent:
        fpsValues.length > 0
          ? round(
              (fpsValues.filter((fps) => fps < LOW_FPS_THRESHOLD).length / fpsValues.length) * 100
            )
          : null,
      renderThreadCpuPercent: round(renderThreadCpuPercent),
      uiThreadCpuPercent: round(uiThreadCpuPercent),
      jsThreadCpuPercent: round(jsThread?.averageCpuPercent ?? null),
      jsThreadName: jsThread?.threadName ?? null,
      highCpuPercent: round((highCpuMeasures.length / measures.length) * 100),
      threadLockPercent: round(Math.min(1, threadLockFraction) * 100),
      score: scoreFromMetrics({
        averageFps,
        averageCpu: averageCpuPercent,
        threadLockFraction,
        refreshRate,
      }),
      refreshRate,
      measureCount: measures.length,
    },
  };
}

function normalizeScenarioMeta(raw, index) {
  const fallbackName = `scenario-${index + 1}`;
  const rawName = sanitizeText(raw?.name, fallbackName, 60);
  const name = rawName.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || fallbackName;
  return {
    name,
    title: sanitizeText(raw?.title, name, 120),
    file: typeof raw?.file === 'string' ? basename(raw.file) : `scenario-${name}.json`,
    status: raw?.status === 'passed' ? 'passed' : 'failed',
    error:
      typeof raw?.error === 'string' && raw.error.trim()
        ? raw.error.replace(/\s+/g, ' ').trim().slice(0, MAX_ERROR_LENGTH)
        : null,
  };
}

function normalizeMetadata(raw) {
  if (!isRecord(raw)) {
    return {
      device: { name: 'Android emulator', api: null, gpu: null, refreshRate: DEFAULT_REFRESH_RATE },
      scenarios: [],
      coldStartSamplesMs: [],
      error: 'run metadata is missing or invalid',
    };
  }
  const refreshRate =
    finiteNumber(raw.device?.refreshRate, { min: 1, max: 240 }) ?? DEFAULT_REFRESH_RATE;
  const scenarios = Array.isArray(raw.scenarios)
    ? raw.scenarios.map((scenario, index) => normalizeScenarioMeta(scenario, index))
    : [];
  const coldStartSamplesMs = Array.isArray(raw.coldStart?.samplesMs)
    ? raw.coldStart.samplesMs
        .map((value) => finiteNumber(value, { min: 1, max: 120_000 }))
        .filter((value) => value !== null)
    : [];
  const rawApi = raw.device?.api;
  return {
    device: {
      name: sanitizeText(raw.device?.name, 'Android emulator', 80),
      api:
        typeof rawApi === 'number' && Number.isFinite(rawApi)
          ? Math.round(rawApi)
          : sanitizeText(rawApi, '', 20) || null,
      gpu: sanitizeText(raw.device?.gpu, '', 60) || null,
      refreshRate,
    },
    scenarios,
    coldStartSamplesMs,
    error: scenarios.length === 0 ? 'no performance scenarios were recorded' : null,
  };
}

export function summarizePerformance(metadata, readResult) {
  const normalized = normalizeMetadata(metadata);
  const scenarios = normalized.scenarios.map((scenario) => {
    const base = {
      name: scenario.name,
      title: scenario.title,
      status: 'failed',
      ok: false,
      error: scenario.error,
      iterationStats: { total: 0, successful: 0, failed: 0, averageRuntimeMs: null },
      metrics: null,
    };
    if (scenario.status !== 'passed') {
      return { ...base, error: scenario.error ?? 'scenario execution failed' };
    }
    let parsed;
    try {
      parsed = parseFlashlightResult(readResult(scenario.file));
    } catch {
      return { ...base, error: 'result file is missing or invalid' };
    }
    const summary = summarizeResult(parsed);
    if (!summary.ok) {
      return {
        ...base,
        error: scenario.error ?? summary.error,
        iterationStats: summary.iterationStats,
        metrics: summary.metrics,
      };
    }
    return {
      ...base,
      status: 'passed',
      ok: true,
      error: null,
      iterationStats: summary.iterationStats,
      metrics: summary.metrics,
    };
  });

  const coldStartMedianMs = round(median(normalized.coldStartSamplesMs));
  return {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    device: normalized.device,
    coldStart:
      normalized.coldStartSamplesMs.length > 0
        ? {
            samplesMs: normalized.coldStartSamplesMs.map((value) => round(value)),
            medianMs: coldStartMedianMs,
          }
        : null,
    scenarios,
    ok: scenarios.length > 0 && scenarios.every((scenario) => scenario.ok),
    error: normalized.error,
  };
}

function displayNumber(value, suffix = '') {
  return value === null || value === undefined ? '—' : `${value}${suffix}`;
}

export function formatSummaryMarkdown(summary) {
  const device = summary.device;
  const deviceParts = [
    `device: ${device.name}`,
    device.api ? `API ${device.api}` : null,
    device.gpu ? `GPU ${device.gpu}` : null,
    `${device.refreshRate} Hz`,
    'emulator diagnostics only',
  ].filter(Boolean);
  const lines = [
    '# Android Performance Report',
    '',
    `Generated: ${summary.generatedAt}`,
    deviceParts.join(' · '),
    '',
  ];
  if (summary.coldStart?.medianMs !== null && summary.coldStart?.medianMs !== undefined) {
    lines.push(
      `ADB cold-start median: **${summary.coldStart.medianMs} ms** (${summary.coldStart.samplesMs.join(', ')} ms)`
    );
    lines.push('');
  }
  if (summary.scenarios.length === 0) {
    lines.push(`No performance data: ${summary.error ?? 'no scenarios recorded'}`);
    return `${lines.join('\n')}\n`;
  }
  lines.push(
    '| Scenario | Status | Iterations | CPU | RenderThread | UI thread | JS thread | RAM | FPS | FPS p10/50/90 | <30 fps | High CPU | Runtime | Score |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |'
  );
  for (const scenario of summary.scenarios) {
    const metrics = scenario.metrics;
    const iterations = `${scenario.iterationStats.successful}/${scenario.iterationStats.total}`;
    const js = metrics
      ? `${displayNumber(metrics.jsThreadCpuPercent, '%')}${metrics.jsThreadName ? ` (${metrics.jsThreadName})` : ''}`
      : '—';
    const fpsRange =
      metrics && metrics.fpsP10 !== null && metrics.fpsP50 !== null && metrics.fpsP90 !== null
        ? `${metrics.fpsP10}/${metrics.fpsP50}/${metrics.fpsP90}`
        : '—';
    lines.push(
      `| ${scenario.title} | ${scenario.status} | ${iterations} | ${displayNumber(metrics?.averageCpuPercent, '%')} | ${displayNumber(metrics?.renderThreadCpuPercent, '%')} | ${displayNumber(metrics?.uiThreadCpuPercent, '%')} | ${js} | ${displayNumber(metrics?.averageRamMb, ' MB')} | ${displayNumber(metrics?.averageFps)} | ${fpsRange} | ${displayNumber(metrics?.fpsBelow30Percent, '%')} | ${displayNumber(metrics?.highCpuPercent, '%')} | ${displayNumber(scenario.iterationStats.averageRuntimeMs, ' ms')} | ${displayNumber(metrics?.score)} |`
    );
  }
  lines.push('');
  const failed = summary.scenarios.filter((scenario) => !scenario.ok);
  if (failed.length > 0) {
    lines.push('## Failures');
    for (const scenario of failed) {
      lines.push(`- **${scenario.name}**: ${scenario.error ?? 'failed'}`);
    }
    lines.push('');
  }
  return `${lines.join('\n')}\n`;
}

export function writeSummaryFiles(summary, { markdownPath, stepSummaryPath } = {}) {
  if (markdownPath) {
    writeFileSync(markdownPath, formatSummaryMarkdown(summary));
  }
  if (stepSummaryPath) {
    writeFileSync(stepSummaryPath, formatSummaryMarkdown(summary));
  }
}

function parseCli(argv) {
  const options = {
    input: null,
    metadata: null,
    output: null,
    markdown: null,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith('--')) throw new Error(`Unknown argument: ${arg}`);
    const key = arg.slice(2);
    const value = argv[++index];
    if (!value) throw new Error(`Missing value for ${arg}`);
    if (!(key in options)) throw new Error(`Unknown option: ${arg}`);
    options[key] = value;
  }
  if (!options.input || !options.metadata || !options.output) {
    throw new Error(
      'Usage: summarize-performance.mjs --input <dir> --metadata <file> --output <file> [--markdown <file>]'
    );
  }
  return options;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const options = parseCli(process.argv.slice(2));
    const metadata = JSON.parse(readFileSync(options.metadata, 'utf8'));
    const summary = summarizePerformance(metadata, (file) =>
      JSON.parse(readFileSync(join(options.input, basename(file)), 'utf8'))
    );
    writeFileSync(options.output, JSON.stringify(summary, null, 2));
    writeSummaryFiles(summary, {
      markdownPath: options.markdown,
      stepSummaryPath: process.env.GITHUB_STEP_SUMMARY,
    });
    console.log(`Performance summary: ${options.output} (${summary.ok ? 'passed' : 'failed'})`);
  } catch (error) {
    console.error(
      `::error::Unable to summarize performance results: ${error instanceof Error ? error.message : error}`
    );
    process.exitCode = 1;
  }
}
