import { always } from '@antithesishq/bombadil';

import { ui } from './state.ts';

const THEME_LABELS = {
  dark: 'Black',
  light: 'White',
  midnight: 'Midnight',
} as const;

export const noStorageCorruption = always(() => ui.current.storageErrors.length === 0);

export const noUnlabeledControls = always(() => ui.current.unlabeledInteractive.length === 0);

export const challengeGateNeverLeaksApps = always(() => {
  const view = ui.current;
  if (view.challengePrompt !== null && view.searchAllAppsVisible) return false;
  if (
    view.challengePrompt !== null &&
    (!view.challengeInputVisible || !view.challengeSubmitVisible)
  ) {
    return false;
  }
  if (view.settings?.disableFriction === true && view.challengePrompt !== null) return false;
  return true;
});

export const themeSelectionMatchesStorage = always(() => {
  const view = ui.current;
  if (!view.settings || view.themeRadios.length === 0) return true;
  const selected = view.themeRadios.filter((radio) => radio.selected);
  return (
    selected.length === 1 && selected[0].label === `${THEME_LABELS[view.settings.theme]} theme`
  );
});

export const settingsSwitchesMatchStorage = always(() => {
  const view = ui.current;
  const settings = view.settings;
  if (!settings) return true;
  for (const item of view.switches) {
    if (item.label === 'Show app icons' && item.checked !== settings.showIcons) return false;
    if (item.label === 'Greyscale icons' && item.checked !== settings.greyscaleIcons) return false;
    if (
      item.label === 'Accent workspace icons' &&
      item.checked !== (settings.iconStyle === 'accent')
    ) {
      return false;
    }
    if (item.label === 'Enable friction switch' && item.checked !== !settings.disableFriction) {
      return false;
    }
  }
  return true;
});

export const workspaceCountsMatchStorage = always(() => {
  const view = ui.current;
  if (!view.workspaces || !view.installedPackages || view.shortcutCount > 0) return true;
  const available = new Set(view.installedPackages);
  const rows = view.path === '/options' ? view.optionWorkspaceRows : view.workspaceTiles;
  for (const row of rows) {
    const candidates = view.workspaces.filter((workspace) => workspace.name === row.name);
    if (candidates.length === 0) return false;
    const expectedCounts = candidates.map((workspace) =>
      view.path === '/options'
        ? workspace.appPackages.length
        : workspace.appPackages.filter((appPackage) => available.has(appPackage)).length
    );
    if (!expectedCounts.includes(row.count)) return false;
  }
  return true;
});

export const onboardingCompletionInvariants = always(() => {
  const view = ui.current;
  if (view.continueVisible && view.backToHomeVisible) return false;
  if (view.reviewWorkspacesVisible && view.createEmptyHomeVisible) return false;
  const replay = view.search.includes('replay=1');
  if (view.continueVisible && !replay && view.setupComplete) return false;
  if (view.backToHomeVisible && !view.setupComplete) return false;
  return true;
});

export const allAppsShowsGateOrList = always(() => {
  const view = ui.current;
  if (!view.openOptionsVisible) return true;
  if (view.challengePrompt !== null) {
    return !view.searchAllAppsVisible && view.challengeInputVisible && view.challengeSubmitVisible;
  }
  return view.searchAllAppsVisible;
});
