import { actions, extract, weighted } from '@antithesishq/bombadil';
import {
  getFingerprint,
  registerCustomAction,
  type ActionTemplate,
  type Fingerprint,
  type State,
} from '@antithesishq/bombadil/browser';
import {
  back,
  forward,
  hovers,
  inputs,
  reload,
  scroll,
} from '@antithesishq/bombadil/browser/defaults/actions';

import { ui } from './state.ts';

type ClickTarget = {
  fingerprint: Fingerprint;
  point: { x: number; y: number };
};

type AppBounds = {
  left: number;
  top: number;
  width: number;
  height: number;
};

const appBounds = extract((state: State): AppBounds | null => {
  const app = state.document.querySelector('[data-testid="preview-app-viewport"]');
  if (!app) return null;
  const rect = app.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return null;
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
});

const clickTargets = extract((state: State): ClickTarget[] => {
  const document = state.document;
  const window = state.window;
  const app = document.querySelector('[data-testid="preview-app-viewport"]') as HTMLElement | null;
  if (!app) return [];
  const appRect = app.getBoundingClientRect();
  if (appRect.width < 10 || appRect.height < 10) return [];

  const selector = [
    'button',
    'a[href]',
    'input:not([type="hidden"])',
    'textarea',
    'select',
    '[role="button"]',
    '[role="radio"]',
    '[role="switch"]',
    '[role="checkbox"]',
    '[role="link"]',
    '[role="tab"]',
    '[role="option"]',
    '[tabindex="0"]',
  ].join(', ');
  const seen = new Set<Element>();
  const targets: ClickTarget[] = [];

  for (const element of document.querySelectorAll(selector)) {
    if (seen.has(element)) continue;
    seen.add(element);
    if (element.closest('[aria-hidden="true"]')) continue;
    const dialog = element.closest('[role="dialog"]');
    if (!dialog && !app.contains(element)) continue;
    if ((element as HTMLButtonElement).disabled) continue;
    if (element.getAttribute('aria-disabled') === 'true') continue;
    const style = window.getComputedStyle(element);
    if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) {
      continue;
    }
    const rect = element.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) continue;
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    if (dialog) {
      const dialogRect = dialog.getBoundingClientRect();
      if (
        x < dialogRect.left ||
        x > dialogRect.right ||
        y < dialogRect.top ||
        y > dialogRect.bottom
      ) {
        continue;
      }
    } else if (x < appRect.left || x > appRect.right || y < appRect.top || y > appRect.bottom) {
      continue;
    }
    const hit = document.elementFromPoint(x, y);
    if (hit === null || (hit !== element && !element.contains(hit))) continue;
    targets.push({
      fingerprint: getFingerprint(element),
      point: { x, y },
    });
  }

  return targets;
});

const settle = registerCustomAction('settle', async (_document, window) => {
  await new Promise<void>((resolve) => window.setTimeout(resolve, 300));
});

const finishSetup = registerCustomAction(
  'finishSetup',
  async (document, window, kind: string): Promise<void> => {
    const sleep = (ms: number): Promise<void> =>
      new Promise((resolve) => window.setTimeout(resolve, ms));
    const app = document.querySelector(
      '[data-testid="preview-app-viewport"]'
    ) as HTMLElement | null;
    if (!app) return;

    const findVisible = (label: string): HTMLElement | null => {
      const appRect = app.getBoundingClientRect();
      for (const element of app.querySelectorAll('[aria-label]')) {
        if (element.getAttribute('aria-label') !== label) continue;
        const style = window.getComputedStyle(element);
        if (
          style.visibility === 'hidden' ||
          style.display === 'none' ||
          Number(style.opacity) === 0
        ) {
          continue;
        }
        const rect = element.getBoundingClientRect();
        if (rect.width < 1 || rect.height < 1) continue;
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        if (x < appRect.left || x > appRect.right || y < appRect.top || y > appRect.bottom) {
          continue;
        }
        const hit = document.elementFromPoint(x, y);
        if (hit === null || (hit !== element && !element.contains(hit))) continue;
        return element as HTMLElement;
      }
      return null;
    };
    const waitFor = async (label: string, timeoutMs: number): Promise<HTMLElement | null> => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        const element = findVisible(label);
        if (
          element &&
          !(element as HTMLButtonElement).disabled &&
          element.getAttribute('aria-disabled') !== 'true'
        ) {
          return element;
        }
        await sleep(80);
      }
      return null;
    };
    const click = async (element: HTMLElement | null): Promise<void> => {
      if (!element) return;
      element.click();
      await sleep(250);
    };

    const continueButton = await waitFor('Continue', 1500);
    if (continueButton) {
      await click(continueButton);
    } else {
      const backButton = findVisible('Back to Home');
      if (backButton) {
        await click(backButton);
        return;
      }
      return;
    }

    if (kind === 'empty') {
      const manual = await waitFor('Start from scratch', 2500);
      if (!manual) return;
      await click(manual);
      const create = await waitFor('Create empty Home', 1500);
      await click(create);
      return;
    }

    const starter = await waitFor('Starter workspaces', 2500);
    if (!starter) return;
    await click(starter);
    const review = await waitFor('Review workspaces', 1500);
    if (!review) return;
    await click(review);
    const use = await waitFor('Create my Home', 2500);
    await click(use);
  }
);

const solveChallenge = registerCustomAction('solveChallenge', async (document, window) => {
  const sleep = (ms: number): Promise<void> =>
    new Promise((resolve) => window.setTimeout(resolve, ms));
  const app = document.querySelector('[data-testid="preview-app-viewport"]') as HTMLElement | null;
  const findVisible = (label: string): HTMLElement | null => {
    for (const element of document.querySelectorAll('[aria-label]')) {
      if (element.getAttribute('aria-label') !== label) continue;
      const dialog = element.closest('[role="dialog"]');
      if (!dialog && !app?.contains(element)) continue;
      const style = window.getComputedStyle(element);
      if (
        style.visibility === 'hidden' ||
        style.display === 'none' ||
        Number(style.opacity) === 0
      ) {
        continue;
      }
      const rect = element.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const hit = document.elementFromPoint(x, y);
      if (hit === null || (hit !== element && !element.contains(hit))) continue;
      return element as HTMLElement;
    }
    return null;
  };

  const promptElement = findVisible('Show a different question');
  if (!promptElement) return;
  const prompt = (promptElement.textContent ?? '').replace(/\s+/g, ' ').trim();
  const match = prompt.match(/^(\d+)\s*([+×])\s*(\d+)$/);
  if (!match) return;
  const answer =
    match[2] === '+' ? Number(match[1]) + Number(match[3]) : Number(match[1]) * Number(match[3]);

  const input = findVisible('Answer the question') as HTMLInputElement | null;
  if (!input) return;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (!setter) return;
  setter.call(input, String(answer));
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await sleep(120);

  const submit = findVisible('Open all apps') ?? findVisible('Turn off friction');
  if (!submit || (submit as HTMLButtonElement).disabled) return;
  submit.click();
  await sleep(300);
});

const openSettings = registerCustomAction('openSettings', async (document, window) => {
  const sleep = (ms: number): Promise<void> =>
    new Promise((resolve) => window.setTimeout(resolve, ms));
  const app = document.querySelector('[data-testid="preview-app-viewport"]') as HTMLElement | null;
  if (!app) return;
  const findVisible = (label: string): HTMLElement | null => {
    const appRect = app.getBoundingClientRect();
    for (const element of app.querySelectorAll('[aria-label]')) {
      if (element.getAttribute('aria-label') !== label) continue;
      const style = window.getComputedStyle(element);
      if (
        style.visibility === 'hidden' ||
        style.display === 'none' ||
        Number(style.opacity) === 0
      ) {
        continue;
      }
      const rect = element.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      if (x < appRect.left || x > appRect.right || y < appRect.top || y > appRect.bottom) {
        continue;
      }
      const hit = document.elementFromPoint(x, y);
      if (hit === null || (hit !== element && !element.contains(hit))) continue;
      return element as HTMLElement;
    }
    return null;
  };

  const options = findVisible('Open options');
  if (options) {
    options.click();
    await sleep(350);
  }
  const settings = findVisible('Settings');
  if (settings) {
    settings.click();
    await sleep(400);
  }
});

const toggleSetting = registerCustomAction(
  'toggleSetting',
  async (document, window, label: string): Promise<void> => {
    const sleep = (ms: number): Promise<void> =>
      new Promise((resolve) => window.setTimeout(resolve, ms));
    const app = document.querySelector(
      '[data-testid="preview-app-viewport"]'
    ) as HTMLElement | null;
    if (!app) return;
    const appRect = app.getBoundingClientRect();
    for (const element of app.querySelectorAll('input[role="switch"][aria-label]')) {
      if (element.getAttribute('aria-label') !== label) continue;
      const style = window.getComputedStyle(element);
      if (
        style.visibility === 'hidden' ||
        style.display === 'none' ||
        Number(style.opacity) === 0
      ) {
        continue;
      }
      const rect = element.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      if (x < appRect.left || x > appRect.right || y < appRect.top || y > appRect.bottom) {
        continue;
      }
      const hit = document.elementFromPoint(x, y);
      if (hit === null || (hit !== element && !element.contains(hit))) continue;
      (element as HTMLInputElement).click();
      await sleep(350);
      return;
    }
  }
);

const chooseTheme = registerCustomAction(
  'chooseTheme',
  async (document, window, label: string): Promise<void> => {
    const sleep = (ms: number): Promise<void> =>
      new Promise((resolve) => window.setTimeout(resolve, ms));
    const app = document.querySelector(
      '[data-testid="preview-app-viewport"]'
    ) as HTMLElement | null;
    if (!app) return;
    const appRect = app.getBoundingClientRect();
    for (const element of app.querySelectorAll('[role="radio"][aria-label]')) {
      if (element.getAttribute('aria-label') !== label) continue;
      const style = window.getComputedStyle(element);
      if (
        style.visibility === 'hidden' ||
        style.display === 'none' ||
        Number(style.opacity) === 0
      ) {
        continue;
      }
      const rect = element.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      if (x < appRect.left || x > appRect.right || y < appRect.top || y > appRect.bottom) {
        continue;
      }
      const hit = document.elementFromPoint(x, y);
      if (hit === null || (hit !== element && !element.contains(hit))) continue;
      (element as HTMLElement).click();
      await sleep(180);
      return;
    }
  }
);

const appClicks = actions(() =>
  clickTargets.current.map((target): ActionTemplate => ({
    Click: { fingerprint: target.fingerprint, point: target.point },
  }))
);

const dragActions = actions((): ActionTemplate[] => {
  const rect = appBounds.current;
  if (!rect) return [];
  const y = rect.top + rect.height * 0.5;
  const left = rect.left + rect.width * 0.15;
  const right = rect.left + rect.width * 0.85;
  return [
    { MouseDrag: { from: { x: right, y }, to: { x: left, y }, steps: 12, delayMillis: 15 } },
    { MouseDrag: { from: { x: left, y }, to: { x: right, y }, steps: 12, delayMillis: 15 } },
  ];
});

const viewportActions = actions((): ActionTemplate[] => {
  const { viewportWidth, viewportHeight } = ui.current;
  const sizes: [number, number][] = [
    [360, 780],
    [400, 844],
    [430, 932],
  ];
  return sizes
    .filter(([width, height]) => width !== viewportWidth || height !== viewportHeight)
    .map(([width, height]): ActionTemplate => ({ SetViewport: { width, height } }));
});

const customActions = actions((): ActionTemplate[] => {
  const view = ui.current;
  const templates: ActionTemplate[] = [];
  const setupActive =
    view.continueVisible ||
    view.backToHomeVisible ||
    view.starterRadioVisible ||
    view.manualRadioVisible ||
    view.reviewWorkspacesVisible ||
    view.createMyHomeVisible ||
    view.createEmptyHomeVisible;
  if (setupActive) {
    templates.push(finishSetup('empty'), finishSetup('starter'));
  }
  if (view.challengePrompt !== null) {
    templates.push(solveChallenge());
  }
  if (view.openOptionsVisible || view.settingsButtonVisible) {
    templates.push(openSettings());
  }
  for (const setting of view.switches) {
    templates.push(toggleSetting(setting.label));
  }
  for (const radio of view.themeRadios) {
    if (!radio.selected) templates.push(chooseTheme(radio.label));
  }
  return templates;
});

const settleActions = actions(() => [settle()]);
const safeReload = reload.when(() => clickTargets.current.length > 0);

export const nomaspaceActions = weighted([
  [10, appClicks],
  [4, inputs],
  [3, scroll],
  [2, customActions],
  [1, hovers],
  [1, back],
  [1, forward],
  [1, safeReload],
  [1, dragActions],
  [1, viewportActions],
  [2, settleActions],
]);
