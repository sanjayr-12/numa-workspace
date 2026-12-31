import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateChecks, notification, notify, PR_WATCH_LABEL, watchPr } from './slack-alert.mjs';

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
