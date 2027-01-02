import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  evaluateChecks,
  notification,
  notify,
  performanceNotification,
  PR_WATCH_LABEL,
  sanitizePerformanceSummary,
  watchPr,
} from './slack-alert.mjs';

const ci = {
  name: 'CI',
  path: '.github/workflows/ci.yml',
  head_sha: '0123456789',
  head_branch: 'dev',
  run_attempt: 2,
  conclusion: 'success',
};
const dev = { ...ci, path: '.github/workflows/dev-build.yml' };
const prod = { ...ci, path: '.github/workflows/release-build.yml' };

const webhook = ['https://hooks.slack.com', 'services', 'TTEST', 'test', 'stub'].join('/');
const env = {
  GITHUB_REPOSITORY: 'example/repo',
  GH_TOKEN: 'test-only',
  SLACK_WEBHOOK_URL: webhook,
};

function makePr(overrides = {}) {
  return {
    number: 14,
    state: 'open',
    title: 'ci: add slack alerts',
    head: { sha: '0123456789abcdef' },
    labels: [{ name: PR_WATCH_LABEL }],
    ...overrides,
  };
}

test('ignores passing CI, cancellations and ordinary main pushes', () => {
  assert.equal(notification(ci, []), null);
  assert.equal(notification({ ...prod, conclusion: 'cancelled' }, []), null);
  assert.equal(notification(prod, [{ name: 'Publish APK to R2', conclusion: 'skipped' }]), null);
  assert.equal(notification(dev, [{ name: 'Build and publish dev build', steps: [] }]), null);
});

test('reports failures even before publishing and identifies the PR', () => {
  const failure = { ...ci, conclusion: 'failure', pull_requests: [{ number: 11 }] };
  assert.equal(notification(failure, []), 'CI failed\nPR #11 · 0123456 · attempt 2');
  for (const run of [dev, prod]) {
    assert.match(notification({ ...run, conclusion: 'timed_out' }, []), /release failed/);
  }
});

test('reports native and OTA publications in both environments', () => {
  for (const name of ['Publish APK to R2', 'Publish OTA to R2']) {
    assert.match(
      notification(prod, [{ name, conclusion: 'success' }]),
      /Production deployment succeeded/
    );
  }
  for (const name of ['Publish APK to R2', 'Publish signed OTA update']) {
    const steps = [{ name, conclusion: 'success' }];
    assert.match(
      notification(dev, [{ name: 'Build and publish dev build', steps }]),
      /Dev deployment succeeded/
    );
  }
});

test('only sends GitHub authorization to the jobs API and links to the triggering run', async () => {
  const calls = [];
  const request = async (url, options) => {
    calls.push({ url, options });
    return calls.length === 1
      ? Response.json({ jobs: [{ name: 'Publish OTA to R2', conclusion: 'success' }] })
      : new Response('ok');
  };
  await notify({ workflow_run: { ...prod, id: 42 } }, env, request);
  assert.equal(calls.length, 2);
  assert.equal(new URL(calls[0].url).hostname, 'api.github.com');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer test-only');
  assert.equal(calls[1].url, env.SLACK_WEBHOOK_URL);
  assert.equal(calls[1].options.headers.Authorization, undefined);
  assert.equal(calls[1].options.redirect, 'error');
  const payload = JSON.parse(calls[1].options.body);
  assert.equal(
    payload.blocks[1].text.text,
    '<https://github.com/example/repo/actions/runs/42|View GitHub Actions run>'
  );
  assert.ok(!payload.text.includes('test-only'));
  await assert.rejects(
    notify({}, env, async () => new Response('invalid_payload', { status: 400 }))
  );
});

test('evaluateChecks waits for running checks, ignores self and empty legacy status, accepts skipped', () => {
  const passingChecks = [
    { name: 'Verify', status: 'completed', conclusion: 'success', app: { slug: 'github-actions' } },
    {
      name: 'CodeRabbit',
      status: 'completed',
      conclusion: 'skipped',
      app: { slug: 'coderabbitai' },
    },
    {
      name: 'Watch PR checks',
      status: 'in_progress',
      conclusion: null,
      app: { slug: 'github-actions' },
    },
  ];
  const selfRun = { path: '.github/workflows/slack-alerts.yml', status: 'in_progress' };

  assert.deepEqual(evaluateChecks(passingChecks, { state: 'pending', total_count: 0 }, [selfRun]), {
    ready: true,
    count: 2,
  });
  assert.equal(
    evaluateChecks(passingChecks, { state: 'failure', total_count: 1 }, [selfRun]).ready,
    false
  );
  assert.equal(
    evaluateChecks(passingChecks, { state: 'success', total_count: 1 }, [
      selfRun,
      { path: '.github/workflows/android-e2e.yml', status: 'in_progress' },
    ]).ready,
    false
  );
  assert.equal(
    evaluateChecks(
      [
        ...passingChecks,
        { name: 'Android E2E (API 35)', status: 'completed', conclusion: 'failure' },
      ],
      { state: 'pending', total_count: 0 },
      []
    ).ready,
    false
  );
  assert.equal(evaluateChecks([], { state: 'pending', total_count: 0 }, []).ready, false);
});

test('watchPr notifies once when all checks pass on a workflow_run with empty pull_requests and removes label', async () => {
  const pr = makePr();
  const calls = [];
  const request = async (url, options = {}) => {
    calls.push({ url, options });
    if (url.endsWith(`/commits/${pr.head.sha}/pulls?per_page=100`)) {
      return Response.json([pr]);
    }
    if (url.endsWith(`/pulls/${pr.number}`)) {
      return Response.json(pr);
    }
    if (url.includes(`/commits/${pr.head.sha}/check-runs?filter=latest&per_page=100&page=1`)) {
      return Response.json({
        total_count: 101,
        check_runs: Array.from({ length: 100 }, (_, i) => ({
          name: `job-${i}`,
          status: 'completed',
          conclusion: 'success',
          app: { slug: 'github-actions' },
        })),
      });
    }
    if (url.includes(`/commits/${pr.head.sha}/check-runs?filter=latest&per_page=100&page=2`)) {
      return Response.json({
        total_count: 101,
        check_runs: [
          {
            name: 'CodeRabbit',
            status: 'completed',
            conclusion: 'skipped',
            app: { slug: 'coderabbitai' },
          },
        ],
      });
    }
    if (url.endsWith(`/commits/${pr.head.sha}/status`)) {
      return Response.json({ state: 'pending', total_count: 0 });
    }
    if (url.endsWith(`/actions/runs?head_sha=${pr.head.sha}&per_page=100`)) {
      return Response.json({
        workflow_runs: [
          { path: '.github/workflows/ci.yml', status: 'completed' },
          { path: '.github/workflows/slack-alerts.yml', status: 'in_progress' },
        ],
      });
    }
    if (url === webhook) {
      return new Response('ok');
    }
    if (
      url.endsWith(`/issues/${pr.number}/labels/${PR_WATCH_LABEL}`) &&
      options.method === 'DELETE'
    ) {
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected call: ${options.method ?? 'GET'} ${url}`);
  };

  await watchPr(
    { workflow_run: { ...ci, head_sha: pr.head.sha, pull_requests: [] } },
    env,
    request
  );

  const slackCall = calls.find((call) => call.url === webhook);
  assert.ok(slackCall);
  assert.equal(slackCall.options.headers.Authorization, undefined);
  assert.equal(slackCall.options.redirect, 'error');
  const payload = JSON.parse(slackCall.options.body);
  assert.equal(
    payload.blocks[1].text.text,
    '<https://github.com/example/repo/pull/14|View pull request #14>'
  );
  assert.ok(payload.text.includes('PR #14 checks passed'));
  assert.ok(payload.text.includes('101 checks'));
  assert.ok(!payload.text.includes('test-only'));
  assert.ok(
    calls.some(
      (call) =>
        call.url.endsWith(`/issues/${pr.number}/labels/${PR_WATCH_LABEL}`) &&
        call.options.method === 'DELETE'
    )
  );
});

test('watchPr skips unlabeled or stale PRs and handles missing label on delete', async () => {
  const calls = [];
  await watchPr({ pull_request: makePr({ labels: [] }) }, env, async (url) => {
    calls.push(url);
    return new Response('ok');
  });
  assert.equal(calls.length, 0);

  const pr = makePr();
  const staleRequest = async (url) => {
    if (url.endsWith(`/pulls/${pr.number}`)) {
      return Response.json(makePr({ head: { sha: 'different-sha' } }));
    }
    throw new Error(`Unexpected call: ${url}`);
  };
  await watchPr({ pull_request: pr }, env, staleRequest);

  const delete404Request = async (url, options = {}) => {
    if (url.endsWith(`/pulls/${pr.number}`)) return Response.json(pr);
    if (url.includes('/check-runs?')) {
      return Response.json({
        total_count: 1,
        check_runs: [{ name: 'Verify', status: 'completed', conclusion: 'success' }],
      });
    }
    if (url.endsWith(`/commits/${pr.head.sha}/status`)) {
      return Response.json({ state: 'pending', total_count: 0 });
    }
    if (url.includes('/actions/runs?')) return Response.json({ workflow_runs: [] });
    if (url === webhook) return new Response('ok');
    if (options.method === 'DELETE') return new Response(null, { status: 404 });
    throw new Error(`Unexpected call: ${url}`);
  };
  await watchPr({ pull_request: pr }, env, delete404Request);

  const delete403Request = async (url, options = {}) => {
    if (options.method === 'DELETE') return new Response(null, { status: 403 });
    return delete404Request(url, options);
  };
  await assert.rejects(() => watchPr({ pull_request: pr }, env, delete403Request), /HTTP 403/);
});

function rawPerformanceSummary() {
  return {
    device: { name: 'X'.repeat(200), api: 35, gpu: 'SwiftShader' },
    coldStart: { medianMs: 1234.56 },
    ok: true,
    scenarios: [
      {
        name: 'startup<script>',
        title: 'Startup',
        ok: true,
        error: null,
        iterationStats: { total: 2, successful: 2, averageRuntimeMs: 1500.4 },
        metrics: {
          averageCpuPercent: 42.34,
          averageRamMb: 150.16,
          averageFps: 59.94,
          fpsP10: 31.44,
          fpsP50: 58,
          fpsP90: 60,
          fpsBelow30Percent: 12.54,
          renderThreadCpuPercent: 25.67,
          uiThreadCpuPercent: 6.24,
          jsThreadCpuPercent: 12.34,
          jsThreadName: 'mqt_v_js',
          highCpuPercent: 5,
          score: 88.5,
          evil: 'https://attacker.invalid',
        },
      },
      {
        name: 'broken',
        title: 'Broken scenario',
        ok: false,
        error: `line one\nline two ${'E'.repeat(300)}`,
        iterationStats: { total: 3, successful: 1, averageRuntimeMs: null },
        metrics: { averageCpuPercent: Number.NaN, averageRamMb: -1 },
      },
    ],
  };
}

test('sanitizes performance summary artifacts and caps untrusted fields', () => {
  const raw = rawPerformanceSummary();
  raw.scenarios.push(
    ...Array.from({ length: 10 }, (_, index) => ({
      name: `extra-${index}`,
      title: `Extra ${index}`,
      ok: true,
      iterationStats: { total: 1, successful: 1, averageRuntimeMs: 10 },
      metrics: null,
    }))
  );
  const summary = sanitizePerformanceSummary(raw);

  assert.ok(summary);
  assert.equal(summary.device.name.length, 80);
  assert.equal(summary.coldStart.medianMs, 1234.6);
  assert.equal(summary.scenarios.length, 8);
  assert.equal(summary.scenarios[0].name, 'startup-script-');
  assert.ok(!summary.scenarios[0].name.includes('<'));
  assert.equal(summary.scenarios[0].metrics.averageCpuPercent, 42.3);
  assert.equal(summary.scenarios[0].metrics.averageRamMb, 150.2);
  assert.equal(summary.scenarios[0].metrics.averageFps, 59.9);
  assert.equal(summary.scenarios[0].metrics.fpsP10, 31.4);
  assert.equal(summary.scenarios[0].metrics.fpsP50, 58);
  assert.equal(summary.scenarios[0].metrics.fpsP90, 60);
  assert.equal(summary.scenarios[0].metrics.fpsBelow30Percent, 12.5);
  assert.equal(summary.scenarios[0].metrics.renderThreadCpuPercent, 25.7);
  assert.equal(summary.scenarios[0].metrics.uiThreadCpuPercent, 6.2);
  assert.equal(summary.scenarios[0].metrics.jsThreadCpuPercent, 12.3);
  assert.equal(summary.scenarios[0].metrics.score, 88.5);
  assert.equal('evil' in summary.scenarios[0].metrics, false);
  assert.equal(summary.scenarios[1].metrics.averageCpuPercent, null);
  assert.equal(summary.scenarios[1].metrics.averageRamMb, null);
  assert.ok(summary.scenarios[1].error.length <= 200);
  assert.ok(!summary.scenarios[1].error.includes('\n'));
  assert.equal(sanitizePerformanceSummary(null), null);
  assert.equal(sanitizePerformanceSummary({ scenarios: [] }), null);
});

test('formats performance success and failure notifications with metrics and fallback text', () => {
  const summary = sanitizePerformanceSummary(rawPerformanceSummary());
  const run = {
    id: 99,
    path: '.github/workflows/performance.yml',
    conclusion: 'success',
    head_sha: 'abcdef1234567890',
    head_branch: 'feat/performance',
    run_attempt: 2,
    pull_requests: [{ number: 23 }],
  };

  const success = performanceNotification(run, summary);
  assert.equal(success.message, 'Android performance report');
  assert.equal(success.details[0], 'PR #23 · abcdef1 · attempt 2');
  assert.equal(success.details[1], 'Emulator diagnostics only · GitHub AOSP API 35 · SwiftShader');
  assert.equal(success.details[2], 'ADB cold-start median: 1234.6 ms');
  assert.match(
    success.details[3],
    /^Startup · passed · 2\/2 iterations · CPU 42\.3% · Render 25\.7% · UI 6\.2% · RAM 150\.2 MB · FPS 59\.9 · p10 31\.4 · <30 fps 12\.5% · JS 12\.3% \(mqt_v_js\) · score 88\.5 · runtime 1500\.4 ms$/
  );

  const failure = performanceNotification({ ...run, conclusion: 'failure' }, summary);
  assert.equal(failure.message, 'Android Performance failed');
  assert.match(failure.details[0], /PR #23 · abcdef1 · attempt 2/);
  assert.match(failure.details.join('\n'), /Broken scenario · failed/);
  assert.match(failure.details.join('\n'), /line one line two/);

  const fallback = performanceNotification({ ...run, conclusion: 'failure' }, null);
  assert.match(fallback.details.join('\n'), /No performance summary was available/);
  const successFallback = performanceNotification(run, null);
  assert.match(successFallback.details.join('\n'), /summary artifact is unavailable/);
  assert.equal(performanceNotification({ ...run, conclusion: 'cancelled' }, summary), null);
  assert.equal(
    performanceNotification({ ...run, path: '.github/workflows/ci.yml' }, summary),
    null
  );
});

test('notify posts sanitized performance metrics to the webhook without GitHub calls', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'numa-slack-summary-'));
  const summaryPath = join(dir, 'summary.json');
  writeFileSync(summaryPath, JSON.stringify(rawPerformanceSummary()));
  const calls = [];
  const request = async (url, options) => {
    calls.push({ url, options });
    return new Response('ok');
  };
  const perfEnv = { ...env, PERFORMANCE_SUMMARY_PATH: summaryPath };
  const run = {
    id: 77,
    path: '.github/workflows/performance.yml',
    conclusion: 'success',
    head_sha: 'abcdef1234567890',
    head_branch: 'feat/performance',
    run_attempt: 1,
    pull_requests: [],
  };
  try {
    await notify({ workflow_run: run }, perfEnv, request);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, env.SLACK_WEBHOOK_URL);
  assert.equal(calls[0].options.headers.Authorization, undefined);
  const payload = JSON.parse(calls[0].options.body);
  assert.match(payload.text, /Numa Space · Android performance report/);
  assert.match(payload.text, /CPU 42\.3%/);
  assert.match(payload.text, /ADB cold-start median: 1234\.6 ms/);
  assert.equal(payload.blocks[1].text.type, 'plain_text');
  assert.match(payload.blocks[1].text.text, /Startup · passed/);
  assert.equal(
    payload.blocks[2].text.text,
    '<https://github.com/example/repo/actions/runs/77|View GitHub Actions run & performance report>'
  );
});

test('notify sends a fallback failure alert when performance summary is missing', async () => {
  const calls = [];
  const request = async (url, options) => {
    calls.push({ url, options });
    return new Response('ok');
  };
  const run = {
    id: 88,
    path: '.github/workflows/performance.yml',
    conclusion: 'failure',
    head_sha: 'abcdef1234567890',
    head_branch: 'dev',
    run_attempt: 1,
    pull_requests: [],
  };
  await notify(
    { workflow_run: run },
    { ...env, PERFORMANCE_SUMMARY_PATH: '/nonexistent/performance-summary/summary.json' },
    request
  );
  assert.equal(calls.length, 1);
  const payload = JSON.parse(calls[0].options.body);
  assert.match(payload.text, /Numa Space · Android Performance failed/);
  assert.match(payload.text, /No performance summary was available/);
  assert.match(payload.text, /actions\/runs\/88/);
});

test('notify skips sending when SLACK_WEBHOOK_URL is not configured', async () => {
  const calls = [];
  await notify(
    {
      workflow_run: {
        id: 1,
        path: '.github/workflows/performance.yml',
        conclusion: 'success',
        head_sha: 'abcdef1',
        run_attempt: 1,
      },
    },
    { ...env, SLACK_WEBHOOK_URL: '' },
    async (...args) => {
      calls.push(args);
      return new Response('ok');
    }
  );
  assert.equal(calls.length, 0);
});

test('evaluateChecks ignores informational performance workflow runs and check failures', () => {
  const passingChecks = [
    { name: 'Verify', status: 'completed', conclusion: 'success', app: { slug: 'github-actions' } },
    {
      name: 'Android performance profiling',
      status: 'completed',
      conclusion: 'failure',
      app: { slug: 'github-actions' },
    },
  ];
  assert.deepEqual(
    evaluateChecks(passingChecks, { state: 'pending', total_count: 0 }, [
      { path: '.github/workflows/slack-alerts.yml', status: 'in_progress' },
      { path: '.github/workflows/performance.yml', status: 'in_progress' },
    ]),
    { ready: true, count: 1 }
  );
});
