import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const dev = '.github/workflows/dev-build.yml';
const prod = '.github/workflows/release-build.yml';
const performanceWorkflow = '.github/workflows/performance.yml';
const performanceJobName = 'Android performance profiling';
const selfWorkflow = '.github/workflows/slack-alerts.yml';
const selfCheckNames = new Set(['Notify Slack', 'Watch PR checks']);
export const PR_WATCH_LABEL = 'notify-slack';

function validateWebhook(webhook) {
  if (!webhook) {
    console.warn('::warning::Set SLACK_WEBHOOK_URL to enable notifications.');
    return false;
  }
  if (!/^https:\/\/hooks\.slack\.com\/services\/T[A-Z0-9]+\/[\w-]+\/[\w-]+$/.test(webhook)) {
    throw new Error('Expected a Slack incoming webhook.');
  }
  return true;
}

async function githubRequest(path, env, request, init = {}) {
  const response = await request(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${env.GH_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
    },
    signal: AbortSignal.timeout(15000),
  });
  return response;
}

async function postSlack(webhook, message, linkUrl, linkLabel, request, details = []) {
  const blocks = [
    { type: 'section', text: { type: 'plain_text', text: `Numa Space · ${message}` } },
  ];
  if (details.length > 0) {
    const detailText = details.join('\n').slice(0, 3000);
    blocks.push({ type: 'section', text: { type: 'plain_text', text: detailText } });
  }
  blocks.push({ type: 'section', text: { type: 'mrkdwn', text: `<${linkUrl}|${linkLabel}>` } });
  const response = await request(webhook, {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      text: [`Numa Space · ${message}`, ...details, linkUrl].join('\n'),
      mrkdwn: false,
      unfurl_links: false,
      unfurl_media: false,
      blocks,
    }),
  });
  if (!response.ok || (await response.text()).trim() !== 'ok') {
    throw new Error(`Slack rejected the notification (HTTP ${response.status})`);
  }
}

export function notification(run, jobs) {
  const environment = run.path === dev ? 'Dev' : run.path === prod ? 'Production' : null;
  const failed = ['failure', 'timed_out', 'startup_failure', 'action_required'].includes(
    run.conclusion
  );
  if (run.path === selfWorkflow) return null;
  let title;
  if (failed) {
    title = environment ? `${environment} release` : run.name;
    title += run.conclusion === 'action_required' ? ' needs attention' : ' failed';
  } else if (environment && run.conclusion === 'success') {
    const published = (name) =>
      jobs.some((job) => job.name === name && job.conclusion === 'success');
    if (environment === 'Dev') {
      const steps = jobs.find((job) => job.name === 'Build and publish dev build')?.steps ?? [];
      if (
        !steps.some(
          (step) =>
            ['Publish APK to R2', 'Publish signed OTA update'].includes(step.name) &&
            step.conclusion === 'success'
        )
      )
        return null;
    } else if (!published('Publish APK to R2') && !published('Publish OTA to R2')) {
      return null;
    }
    title = `${environment} deployment succeeded`;
  } else {
    return null;
  }
  const pr = run.pull_requests?.[0]?.number;
  return `${title}\n${pr ? 'PR #' + pr : run.head_branch || run.event} · ${run.head_sha.slice(0, 7)} · attempt ${run.run_attempt}`;
}

export function evaluateChecks(checkRuns, combinedStatus, workflowRuns) {
  if (
    workflowRuns.some(
      (run) =>
        run.path !== selfWorkflow && run.path !== performanceWorkflow && run.status !== 'completed'
    )
  ) {
    return { ready: false, count: 0 };
  }
  const relevant = checkRuns.filter(
    (check) =>
      !(
        check.app?.slug === 'github-actions' &&
        (selfCheckNames.has(check.name) || check.name === performanceJobName)
      )
  );
  if (relevant.length === 0) {
    return { ready: false, count: 0 };
  }
  const passing = new Set(['success', 'neutral', 'skipped']);
  for (const check of relevant) {
    if (check.status !== 'completed' || !passing.has(check.conclusion)) {
      return { ready: false, count: relevant.length };
    }
  }
  // GitHub returns state: "pending" with total_count: 0 when no legacy commit statuses exist.
  if (combinedStatus.total_count > 0 && combinedStatus.state !== 'success') {
    return { ready: false, count: relevant.length };
  }
  return { ready: true, count: relevant.length };
}

async function fetchAllCheckRuns(repo, sha, env, request) {
  const checkRuns = [];
  for (let page = 1; page <= 10; page += 1) {
    const response = await githubRequest(
      `/repos/${repo}/commits/${sha}/check-runs?filter=latest&per_page=100&page=${page}`,
      env,
      request
    );
    if (!response.ok) throw new Error(`Cannot read check runs (HTTP ${response.status})`);
    const data = await response.json();
    const batch = data.check_runs ?? [];
    checkRuns.push(...batch);
    if (checkRuns.length >= (data.total_count ?? batch.length) || batch.length === 0) {
      return checkRuns;
    }
  }
  return null;
}

export async function watchPr(event, env, request = fetch) {
  const { SLACK_WEBHOOK_URL: webhook, GITHUB_REPOSITORY: repo } = env;
  if (!validateWebhook(webhook)) return;

  let candidates = [];
  if (event.pull_request) {
    const pr = event.pull_request;
    if (
      pr.state === 'open' &&
      pr.head?.sha &&
      pr.labels?.some((label) => label.name === PR_WATCH_LABEL)
    ) {
      candidates = [{ number: pr.number, sha: pr.head.sha }];
    }
  } else if (event.workflow_run?.head_sha && event.workflow_run.conclusion === 'success') {
    const sha = event.workflow_run.head_sha;
    const response = await githubRequest(
      `/repos/${repo}/commits/${sha}/pulls?per_page=100`,
      env,
      request
    );
    if (!response.ok) throw new Error(`Cannot read pull requests (HTTP ${response.status})`);
    const pulls = await response.json();
    candidates = pulls
      .filter(
        (pr) =>
          pr.state === 'open' &&
          pr.head?.sha === sha &&
          pr.labels?.some((label) => label.name === PR_WATCH_LABEL)
      )
      .map((pr) => ({ number: pr.number, sha }));
  }

  for (const candidate of candidates) {
    const prResponse = await githubRequest(
      `/repos/${repo}/pulls/${candidate.number}`,
      env,
      request
    );
    if (!prResponse.ok) throw new Error(`Cannot verify pull request (HTTP ${prResponse.status})`);
    const pr = await prResponse.json();
    if (
      pr.state !== 'open' ||
      pr.head?.sha !== candidate.sha ||
      !pr.labels?.some((label) => label.name === PR_WATCH_LABEL)
    ) {
      continue;
    }

    const checkRuns = await fetchAllCheckRuns(repo, candidate.sha, env, request);
    if (!checkRuns) continue;

    const statusResponse = await githubRequest(
      `/repos/${repo}/commits/${candidate.sha}/status`,
      env,
      request
    );
    if (!statusResponse.ok) {
      throw new Error(`Cannot read commit status (HTTP ${statusResponse.status})`);
    }
    const combinedStatus = await statusResponse.json();

    const runsResponse = await githubRequest(
      `/repos/${repo}/actions/runs?head_sha=${candidate.sha}&per_page=100`,
      env,
      request
    );
    if (!runsResponse.ok) {
      throw new Error(`Cannot read workflow runs (HTTP ${runsResponse.status})`);
    }
    const workflowRuns = (await runsResponse.json()).workflow_runs ?? [];

    const result = evaluateChecks(checkRuns, combinedStatus, workflowRuns);
    if (!result.ready) continue;

    const title = String(pr.title ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 200);
    const details = [
      title,
      candidate.sha.slice(0, 7),
      `${result.count} check${result.count === 1 ? '' : 's'}`,
    ]
      .filter(Boolean)
      .join(' · ');
    const url = `https://github.com/${repo}/pull/${pr.number}`;
    await postSlack(
      webhook,
      `PR #${pr.number} checks passed\n${details}`,
      url,
      `View pull request #${pr.number}`,
      request
    );

    const removeResponse = await githubRequest(
      `/repos/${repo}/issues/${pr.number}/labels/${encodeURIComponent(PR_WATCH_LABEL)}`,
      env,
      request,
      { method: 'DELETE' }
    );
    if (!removeResponse.ok && removeResponse.status !== 404) {
      throw new Error(`Cannot remove ${PR_WATCH_LABEL} label (HTTP ${removeResponse.status})`);
    }
  }
}

function safeText(value, fallback, maxLength) {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
  return cleaned || fallback;
}

function safeNumber(value, min, max) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
    ? Math.round(value * 10) / 10
    : null;
}

function safeCount(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.min(1000, Math.round(value))
    : 0;
}

export function sanitizePerformanceSummary(raw) {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  if (!Array.isArray(raw.scenarios)) return null;
  const scenarios = raw.scenarios
    .slice(0, 8)
    .map((item, index) => {
      if (typeof item !== 'object' || item === null || Array.isArray(item)) return null;
      const name = safeText(item.name, `scenario-${index + 1}`, 40).replace(
        /[^a-zA-Z0-9_-]+/g,
        '-'
      );
      const metricsRaw =
        typeof item.metrics === 'object' && item.metrics !== null && !Array.isArray(item.metrics)
          ? item.metrics
          : null;
      const metrics = metricsRaw
        ? {
            averageCpuPercent: safeNumber(metricsRaw.averageCpuPercent, 0, 10000),
            averageRamMb: safeNumber(metricsRaw.averageRamMb, 0, 1_000_000),
            averageFps: safeNumber(metricsRaw.averageFps, 0, 1000),
            fpsP10: safeNumber(metricsRaw.fpsP10, 0, 1000),
            fpsP50: safeNumber(metricsRaw.fpsP50, 0, 1000),
            fpsP90: safeNumber(metricsRaw.fpsP90, 0, 1000),
            fpsBelow30Percent: safeNumber(metricsRaw.fpsBelow30Percent, 0, 100),
            renderThreadCpuPercent: safeNumber(metricsRaw.renderThreadCpuPercent, 0, 10000),
            uiThreadCpuPercent: safeNumber(metricsRaw.uiThreadCpuPercent, 0, 10000),
            jsThreadCpuPercent: safeNumber(metricsRaw.jsThreadCpuPercent, 0, 10000),
            jsThreadName: safeText(metricsRaw.jsThreadName, '', 32) || null,
            highCpuPercent: safeNumber(metricsRaw.highCpuPercent, 0, 100),
            score: safeNumber(metricsRaw.score, 0, 100),
          }
        : null;
      const stats =
        typeof item.iterationStats === 'object' &&
        item.iterationStats !== null &&
        !Array.isArray(item.iterationStats)
          ? item.iterationStats
          : {};
      return {
        name: name || `scenario-${index + 1}`,
        title: safeText(item.title, name || `Scenario ${index + 1}`, 80),
        ok: item.ok === true,
        error:
          typeof item.error === 'string' && item.error.trim()
            ? item.error.replace(/\s+/g, ' ').trim().slice(0, 200)
            : null,
        iterationStats: {
          total: safeCount(stats.total),
          successful: safeCount(stats.successful),
          averageRuntimeMs: safeNumber(stats.averageRuntimeMs, 0, 86_400_000),
        },
        metrics,
      };
    })
    .filter(Boolean);
  if (scenarios.length === 0) return null;
  const coldRaw =
    typeof raw.coldStart === 'object' && raw.coldStart !== null && !Array.isArray(raw.coldStart)
      ? raw.coldStart
      : null;
  const deviceRaw =
    typeof raw.device === 'object' && raw.device !== null && !Array.isArray(raw.device)
      ? raw.device
      : {};
  return {
    device: {
      name: safeText(deviceRaw.name, 'Android emulator', 80),
      api:
        typeof deviceRaw.api === 'number' && Number.isFinite(deviceRaw.api)
          ? Math.round(deviceRaw.api)
          : safeText(deviceRaw.api, '', 20) || null,
      gpu: safeText(deviceRaw.gpu, '', 60) || null,
    },
    coldStart:
      coldRaw && safeNumber(coldRaw.medianMs, 0, 120_000) !== null
        ? { medianMs: safeNumber(coldRaw.medianMs, 0, 120_000) }
        : null,
    scenarios,
    ok: raw.ok === true,
  };
}

function performanceLine(scenario) {
  const parts = [
    scenario.ok ? 'passed' : 'failed',
    `${scenario.iterationStats.successful}/${scenario.iterationStats.total} iterations`,
  ];
  const metrics = scenario.metrics;
  if (metrics) {
    if (metrics.averageCpuPercent !== null) parts.push(`CPU ${metrics.averageCpuPercent}%`);
    if (metrics.renderThreadCpuPercent !== null) {
      parts.push(`Render ${metrics.renderThreadCpuPercent}%`);
    }
    if (metrics.uiThreadCpuPercent !== null) parts.push(`UI ${metrics.uiThreadCpuPercent}%`);
    if (metrics.averageRamMb !== null) parts.push(`RAM ${metrics.averageRamMb} MB`);
    if (metrics.averageFps !== null) parts.push(`FPS ${metrics.averageFps}`);
    if (metrics.fpsP10 !== null) parts.push(`p10 ${metrics.fpsP10}`);
    if (metrics.fpsBelow30Percent !== null) parts.push(`<30 fps ${metrics.fpsBelow30Percent}%`);
    if (metrics.jsThreadCpuPercent !== null) {
      parts.push(
        `JS ${metrics.jsThreadCpuPercent}%${metrics.jsThreadName ? ` (${metrics.jsThreadName})` : ''}`
      );
    }
    if (metrics.score !== null) parts.push(`score ${metrics.score}`);
  }
  if (scenario.iterationStats.averageRuntimeMs !== null) {
    parts.push(`runtime ${scenario.iterationStats.averageRuntimeMs} ms`);
  }
  let line = `${scenario.title} · ${parts.join(' · ')}`;
  if (!scenario.ok && scenario.error) line += ` · ${scenario.error}`;
  return line.length > 240 ? `${line.slice(0, 237)}...` : line;
}

export function performanceNotification(run, summary) {
  if (!run || run.path !== performanceWorkflow) return null;
  const failed = ['failure', 'timed_out', 'startup_failure', 'action_required'].includes(
    run.conclusion
  );
  if (!failed && run.conclusion !== 'success') return null;
  const pr = run.pull_requests?.[0]?.number;
  const sha = typeof run.head_sha === 'string' ? run.head_sha.slice(0, 7) : 'unknown';
  const context = `${pr ? `PR #${pr}` : run.head_branch || run.event || 'run'} · ${sha} · attempt ${run.run_attempt ?? 1}`;
  if (failed) {
    const details = [context];
    const failedScenarios = (summary?.scenarios ?? []).filter((scenario) => !scenario.ok);
    if (failedScenarios.length > 0)
      details.push(...failedScenarios.slice(0, 6).map(performanceLine));
    else details.push('No performance summary was available; inspect the workflow logs.');
    return { message: 'Android Performance failed', details };
  }
  const details = [context, 'Emulator diagnostics only · GitHub AOSP API 35 · SwiftShader'];
  if (summary?.coldStart) details.push(`ADB cold-start median: ${summary.coldStart.medianMs} ms`);
  if (summary && summary.scenarios.length > 0) {
    details.push(...summary.scenarios.slice(0, 8).map(performanceLine));
  } else {
    details.push(
      'Performance summary artifact is unavailable; inspect the workflow artifacts and logs.'
    );
  }
  return { message: 'Android performance report', details };
}

function readPerformanceSummary(path) {
  if (!path) return null;
  try {
    return sanitizePerformanceSummary(JSON.parse(readFileSync(path, 'utf8')));
  } catch {
    return null;
  }
}

export async function notify(event, env, request = fetch) {
  const { SLACK_WEBHOOK_URL: webhook, GITHUB_REPOSITORY: repo } = env;
  if (!validateWebhook(webhook)) return;
  const { workflow_run: run } = event;
  const url = `https://github.com/${repo}/actions/runs/${run?.id ?? env.GITHUB_RUN_ID}`;
  if (run?.path === performanceWorkflow) {
    const performance = performanceNotification(
      run,
      readPerformanceSummary(env.PERFORMANCE_SUMMARY_PATH)
    );
    if (!performance) return;
    await postSlack(
      webhook,
      performance.message,
      url,
      'View GitHub Actions run & performance report',
      request,
      performance.details
    );
    return;
  }
  let jobs = [];
  if (run?.conclusion === 'success') {
    const response = await githubRequest(
      `/repos/${repo}/actions/runs/${run.id}/jobs?filter=latest&per_page=100`,
      env,
      request
    );
    if (!response.ok) throw new Error(`Cannot verify deployment (HTTP ${response.status})`);
    jobs = (await response.json()).jobs;
  }
  const message = run ? notification(run, jobs) : 'Slack alerts connected';
  if (!message) return;
  await postSlack(webhook, message, url, 'View GitHub Actions run', request);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  const handler = process.env.ALERT_MODE === 'watch-pr' ? watchPr : notify;
  handler(event, process.env).catch((error) => {
    const detail = error instanceof Error ? error.message : 'Unexpected failure';
    console.error(`::error::Slack notification failed: ${detail}`);
    process.exitCode = 1;
  });
}
