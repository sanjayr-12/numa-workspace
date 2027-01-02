import { extract } from '@antithesishq/bombadil';
import type { State } from '@antithesishq/bombadil/browser';

type WorkspaceSnapshot = {
  id: string;
  name: string;
  icon: string;
  appPackages: string[];
};

type SettingsSnapshot = {
  theme: 'dark' | 'light' | 'midnight';
  showIcons: boolean;
  greyscaleIcons: boolean;
  iconStyle: 'monochrome' | 'accent';
  disableFriction: boolean;
};

export type UiSnapshot = {
  path: string;
  search: string;
  viewportWidth: number;
  viewportHeight: number;
  appRect: { left: number; top: number; width: number; height: number } | null;
  continueVisible: boolean;
  backToHomeVisible: boolean;
  starterRadioVisible: boolean;
  manualRadioVisible: boolean;
  reviewWorkspacesVisible: boolean;
  createMyHomeVisible: boolean;
  createEmptyHomeVisible: boolean;
  challengePrompt: string | null;
  challengeInputVisible: boolean;
  challengeSubmitVisible: boolean;
  searchAllAppsVisible: boolean;
  openOptionsVisible: boolean;
  settingsButtonVisible: boolean;
  themeRadios: { label: string; borderColor: string; selected: boolean }[];
  switches: { label: string; checked: boolean }[];
  workspaceTiles: { label: string; name: string; count: number }[];
  optionWorkspaceRows: { label: string; name: string; count: number }[];
  unlabeledInteractive: { tag: string; role: string; text: string; testId: string }[];
  storageErrors: string[];
  settings: SettingsSnapshot | null;
  settingsVersion: number | null;
  onboarded: boolean;
  setupComplete: boolean;
  homeApps: string[] | null;
  workspaces: WorkspaceSnapshot[] | null;
  installedPackages: string[] | null;
  shortcutCount: number;
};

const ACCENT_BY_THEME: Record<SettingsSnapshot['theme'], string> = {
  dark: 'rgb(45, 114, 217)',
  light: 'rgb(27, 104, 212)',
  midnight: 'rgb(189, 194, 255)',
};

export const ui = extract((state: State): UiSnapshot => {
  const storagePrefix = 'numaspace.preview.';
  const storageErrors: string[] = [];
  const readRaw = (key: string): string | null => {
    try {
      return state.window.localStorage.getItem(storagePrefix + key);
    } catch {
      storageErrors.push(`${key}:unavailable`);
      return null;
    }
  };
  const parseJson = (
    key: string,
    raw: string | null
  ): { present: boolean; ok: boolean; value: unknown } => {
    if (raw === null) return { present: false, ok: true, value: null };
    try {
      return { present: true, ok: true, value: JSON.parse(raw) };
    } catch {
      storageErrors.push(`${key}:invalid-json`);
      return { present: true, ok: false, value: null };
    }
  };
  const readBoolean = (
    key: string
  ): { present: boolean; valid: boolean; value: boolean | null } => {
    const raw = readRaw(key);
    if (raw === null) return { present: false, valid: true, value: null };
    if (raw === 'true') return { present: true, valid: true, value: true };
    if (raw === 'false') return { present: true, valid: true, value: false };
    storageErrors.push(`${key}:invalid-boolean`);
    return { present: true, valid: false, value: null };
  };
  const isUniqueStringArray = (value: unknown): value is string[] => {
    if (!Array.isArray(value)) return false;
    const strings = value.every((item) => typeof item === 'string');
    return strings && new Set(value).size === value.length;
  };

  const settingsParsed = parseJson('mw.settings.v1', readRaw('mw.settings.v1'));
  let settings: SettingsSnapshot | null = null;
  if (settingsParsed.present && settingsParsed.ok) {
    const value = settingsParsed.value;
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      const candidate = value as Record<string, unknown>;
      const theme = candidate.theme;
      if (
        (theme === 'dark' || theme === 'light' || theme === 'midnight') &&
        typeof candidate.showIcons === 'boolean' &&
        typeof candidate.greyscaleIcons === 'boolean' &&
        (candidate.iconStyle === 'monochrome' || candidate.iconStyle === 'accent') &&
        typeof candidate.disableFriction === 'boolean'
      ) {
        settings = {
          theme,
          showIcons: candidate.showIcons,
          greyscaleIcons: candidate.greyscaleIcons,
          iconStyle: candidate.iconStyle,
          disableFriction: candidate.disableFriction,
        };
      } else {
        storageErrors.push('mw.settings.v1:invalid-shape');
      }
    } else {
      storageErrors.push('mw.settings.v1:invalid-shape');
    }
  }

  const versionRaw = readRaw('mw.settingsVersion.v1');
  let settingsVersion: number | null = null;
  if (versionRaw !== null) {
    if (/^\d+$/.test(versionRaw)) {
      settingsVersion = Number.parseInt(versionRaw, 10);
    } else {
      storageErrors.push('mw.settingsVersion.v1:invalid-number');
    }
  }

  const workspacesParsed = parseJson('mw.workspaces.v1', readRaw('mw.workspaces.v1'));
  let workspaces: WorkspaceSnapshot[] | null = null;
  if (workspacesParsed.present && workspacesParsed.ok) {
    if (!Array.isArray(workspacesParsed.value)) {
      storageErrors.push('mw.workspaces.v1:not-array');
    } else {
      const list: WorkspaceSnapshot[] = [];
      const ids = new Set<string>();
      let valid = true;
      for (const item of workspacesParsed.value) {
        if (typeof item !== 'object' || item === null || Array.isArray(item)) {
          valid = false;
          storageErrors.push('mw.workspaces.v1:invalid-workspace');
          continue;
        }
        const candidate = item as Record<string, unknown>;
        if (
          typeof candidate.id !== 'string' ||
          candidate.id.trim().length === 0 ||
          typeof candidate.name !== 'string' ||
          candidate.name.trim().length === 0 ||
          typeof candidate.icon !== 'string' ||
          !isUniqueStringArray(candidate.appPackages) ||
          ids.has(candidate.id)
        ) {
          valid = false;
          storageErrors.push('mw.workspaces.v1:invalid-workspace');
          continue;
        }
        ids.add(candidate.id);
        list.push({
          id: candidate.id,
          name: candidate.name,
          icon: candidate.icon,
          appPackages: candidate.appPackages,
        });
      }
      if (valid) workspaces = list;
    }
  }

  const homeAppsParsed = parseJson('mw.homeApps.v1', readRaw('mw.homeApps.v1'));
  let homeApps: string[] | null = null;
  if (homeAppsParsed.present && homeAppsParsed.ok) {
    if (isUniqueStringArray(homeAppsParsed.value)) {
      homeApps = homeAppsParsed.value;
    } else {
      storageErrors.push('mw.homeApps.v1:invalid-shape');
    }
  }

  const installedParsed = parseJson('mw.installedApps.v1', readRaw('mw.installedApps.v1'));
  let installedPackages: string[] | null = null;
  if (installedParsed.present && installedParsed.ok) {
    if (!Array.isArray(installedParsed.value)) {
      storageErrors.push('mw.installedApps.v1:not-array');
    } else {
      const packages: string[] = [];
      let valid = true;
      for (const item of installedParsed.value) {
        if (typeof item !== 'object' || item === null || Array.isArray(item)) {
          valid = false;
          continue;
        }
        const candidate = item as Record<string, unknown>;
        if (
          typeof candidate.packageName !== 'string' ||
          candidate.packageName.length === 0 ||
          typeof candidate.label !== 'string'
        ) {
          valid = false;
          continue;
        }
        packages.push(candidate.packageName);
      }
      if (valid && new Set(packages).size === packages.length) installedPackages = packages;
      else storageErrors.push('mw.installedApps.v1:invalid-shape');
    }
  }

  const shortcutsParsed = parseJson('mw.shortcutItems.v1', readRaw('mw.shortcutItems.v1'));
  let shortcutCount = 0;
  if (shortcutsParsed.present && shortcutsParsed.ok) {
    if (Array.isArray(shortcutsParsed.value)) {
      shortcutCount = shortcutsParsed.value.length;
    } else {
      storageErrors.push('mw.shortcutItems.v1:not-array');
    }
  }

  const setup = readBoolean('mw.setup.v1');
  const onboarded = readBoolean('mw.onboarded.v1');
  const demoInitialized = readRaw('mw.demoInitialized.v1');
  if (demoInitialized !== null && demoInitialized !== 'true' && demoInitialized !== 'false') {
    storageErrors.push('mw.demoInitialized.v1:invalid-boolean');
  }
  const setupComplete =
    setup.value !== null
      ? setup.value
      : readRaw('mw.homeApps.v1') !== null || readRaw('mw.workspaces.v1') !== null;

  const document = state.document;
  const window = state.window;
  const app = document.querySelector('[data-testid="preview-app-viewport"]') as HTMLElement | null;
  const appRect = app ? app.getBoundingClientRect() : null;
  const shown = (element: Element): boolean => {
    if (!app || !appRect) return false;
    if (element.closest('[aria-hidden="true"]')) return false;
    const dialog = element.closest('[role="dialog"]');
    if (!dialog && !app.contains(element)) return false;
    const style = window.getComputedStyle(element);
    if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) {
      return false;
    }
    const rect = element.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return false;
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
        return false;
      }
    } else if (x < appRect.left || x > appRect.right || y < appRect.top || y > appRect.bottom) {
      return false;
    }
    const hit = document.elementFromPoint(x, y);
    return hit !== null && (hit === element || element.contains(hit));
  };
  const labeled = document.querySelectorAll('[aria-label]');
  const findLabel = (label: string): HTMLElement | null => {
    for (const element of labeled) {
      if (element.getAttribute('aria-label') !== label) continue;
      if (shown(element)) return element as HTMLElement;
    }
    return null;
  };
  const hasLabel = (label: string): boolean => findLabel(label) !== null;

  const questionElement = findLabel('Show a different question');
  const challengePrompt = questionElement
    ? (questionElement.textContent ?? '').replace(/\s+/g, ' ').trim() || null
    : null;

  const themeRadios: UiSnapshot['themeRadios'] = [];
  for (const element of document.querySelectorAll('[role="radio"][aria-label]')) {
    if (!shown(element)) continue;
    const label = element.getAttribute('aria-label') ?? '';
    if (!label.endsWith(' theme')) continue;
    const borderColor = window.getComputedStyle(element).borderTopColor;
    themeRadios.push({
      label,
      borderColor,
      selected: settings !== null && borderColor === ACCENT_BY_THEME[settings.theme],
    });
  }

  const switches: UiSnapshot['switches'] = [];
  for (const element of document.querySelectorAll('input[role="switch"][aria-label]')) {
    if (!shown(element)) continue;
    switches.push({
      label: element.getAttribute('aria-label') ?? '',
      checked: (element as HTMLInputElement).checked,
    });
  }

  const workspaceTiles: UiSnapshot['workspaceTiles'] = [];
  const optionWorkspaceRows: UiSnapshot['optionWorkspaceRows'] = [];
  for (const element of labeled) {
    if (!shown(element) || !app?.contains(element)) continue;
    const label = element.getAttribute('aria-label') ?? '';
    const tileMatch = label.match(/^(.+) workspace, (\d+) apps?$/);
    if (tileMatch) {
      workspaceTiles.push({
        label,
        name: tileMatch[1],
        count: Number.parseInt(tileMatch[2], 10),
      });
      continue;
    }
    const optionMatch = label.match(/^Edit (.+), (\d+) apps?$/);
    if (optionMatch) {
      optionWorkspaceRows.push({
        label,
        name: optionMatch[1],
        count: Number.parseInt(optionMatch[2], 10),
      });
    }
  }

  const unlabeledInteractive: UiSnapshot['unlabeledInteractive'] = [];
  const interactiveSelector = [
    'button',
    'a[href]',
    'input',
    'textarea',
    'select',
    '[role="button"]',
    '[role="radio"]',
    '[role="switch"]',
    '[role="checkbox"]',
    '[role="link"]',
    '[role="tab"]',
    '[role="option"]',
  ].join(', ');
  const seenInteractive = new Set<Element>();
  for (const element of document.querySelectorAll(interactiveSelector)) {
    if (seenInteractive.has(element) || !shown(element)) continue;
    seenInteractive.add(element);
    const label = (element.getAttribute('aria-label') ?? '').trim();
    const labelledBy = (element.getAttribute('aria-labelledby') ?? '')
      .split(/\s+/)
      .map((id: string) => document.getElementById(id)?.textContent ?? '')
      .join(' ')
      .trim();
    const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim();
    const placeholder = (element.getAttribute('placeholder') ?? '').trim();
    const title = (element.getAttribute('title') ?? '').trim();
    if (!label && !labelledBy && !text && !placeholder && !title) {
      unlabeledInteractive.push({
        tag: element.tagName.toLowerCase(),
        role: element.getAttribute('role') ?? '',
        text: text.slice(0, 60),
        testId: element.getAttribute('data-testid') ?? '',
      });
    }
  }

  return {
    path: window.location.pathname,
    search: window.location.search,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    appRect: appRect
      ? { left: appRect.left, top: appRect.top, width: appRect.width, height: appRect.height }
      : null,
    continueVisible: hasLabel('Continue'),
    backToHomeVisible: hasLabel('Back to Home'),
    starterRadioVisible: hasLabel('Starter workspaces'),
    manualRadioVisible: hasLabel('Start from scratch'),
    reviewWorkspacesVisible: hasLabel('Review workspaces'),
    createMyHomeVisible: hasLabel('Create my Home'),
    createEmptyHomeVisible: hasLabel('Create empty Home'),
    challengePrompt,
    challengeInputVisible: hasLabel('Answer the question'),
    challengeSubmitVisible: hasLabel('Open all apps') || hasLabel('Turn off friction'),
    searchAllAppsVisible: hasLabel('Search all apps'),
    openOptionsVisible: hasLabel('Open options'),
    settingsButtonVisible: hasLabel('Settings'),
    themeRadios,
    switches,
    workspaceTiles,
    optionWorkspaceRows,
    unlabeledInteractive,
    storageErrors,
    settings,
    settingsVersion,
    onboarded: onboarded.value === true || demoInitialized === 'true',
    setupComplete,
    homeApps,
    workspaces,
    installedPackages,
    shortcutCount,
  };
});
