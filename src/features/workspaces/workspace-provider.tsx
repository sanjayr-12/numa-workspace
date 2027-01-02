import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type Context,
} from 'react';

import { shortcutItemKey, type ShortcutItem } from '@/constants/launcher-items';
import type { SortOrder } from '@/constants/sort';
import { DEFAULT_WORKSPACE_ICON, type WorkspaceIconId } from '@/constants/workspace-icons';
import { isDemoMode } from '@/features/preview/environment';
import { WorkspaceIconStyleContext } from '@/hooks/use-theme';

import { isValidImportedLayout } from './layout-import';
import { isValidSetupLayout } from './setup-draft';
import {
  createWorkspace as buildWorkspace,
  readDemoLayout,
  readInitialWorkspaceState,
  writeHomeApps,
  writeHomeSortOrder,
  writeHomeWorkspaceSortOrder,
  writeOnboarded,
  writeSettings,
  writeSetupComplete,
  writeShortcutItems,
  writeWorkspaces,
  type LayoutSnapshot,
} from './repository';
import { Settings, Workspace, type ImportedLayout } from './types';

type WorkspaceState = {
  homeApps: string[];
  homeSortOrder: SortOrder;
  homeWorkspaceSortOrder: SortOrder;
  workspaces: Workspace[];
  shortcutItems: ShortcutItem[];
  settings: Settings;
  onboarded: boolean;
  setupComplete: boolean;
};

type Action =
  | { type: 'create'; workspace: Workspace }
  | { type: 'update'; id: string; name?: string; icon?: WorkspaceIconId }
  | { type: 'delete'; id: string }
  | { type: 'reorderWorkspaces'; orderedIds: string[] }
  | { type: 'setHomeApps'; appPackages: string[] }
  | { type: 'reorderHomeApps'; appPackages: string[] }
  | { type: 'setHomeSortOrder'; sortOrder: SortOrder }
  | { type: 'setHomeWorkspaceSortOrder'; sortOrder: SortOrder }
  | { type: 'removeHomeApp'; packageName: string }
  | { type: 'setApps'; id: string; appPackages: string[] }
  | { type: 'reorderWorkspaceApps'; id: string; appPackages: string[] }
  | { type: 'setWorkspaceSortOrder'; id: string; sortOrder: SortOrder }
  | { type: 'removeWorkspaceApp'; id: string; packageName: string }
  | { type: 'addHomeShortcut'; shortcut: ShortcutItem }
  | { type: 'addWorkspaceShortcut'; workspaceId: string; shortcut: ShortcutItem }
  | { type: 'addHomeApp'; packageName: string }
  | { type: 'addWorkspaceApp'; workspaceId: string; packageName: string }
  | { type: 'toggleIcons' }
  | { type: 'setTheme'; theme: Settings['theme'] }
  | { type: 'toggleGreyscale' }
  | { type: 'toggleIconStyle' }
  | { type: 'toggleDisableFriction' }
  | { type: 'setOnboarded'; value: boolean }
  | { type: 'setSetupComplete'; value: boolean }
  | { type: 'replaceLayout'; layout: LayoutSnapshot }
  | { type: 'importLayout'; layout: ImportedLayout };

/**
 * Persists only the slices that actually changed. React may invoke a reducer more than once per
 * dispatch, so this must never live in the reducer — doing so turned a single tap into many
 * blocking SQLite writes before the screen could paint.
 */
function persist(next: WorkspaceState, previous: WorkspaceState): void {
  if (next.homeApps !== previous.homeApps) {
    writeHomeApps(next.homeApps);
  }
  if (next.homeSortOrder !== previous.homeSortOrder) {
    writeHomeSortOrder(next.homeSortOrder);
  }
  if (next.homeWorkspaceSortOrder !== previous.homeWorkspaceSortOrder) {
    writeHomeWorkspaceSortOrder(next.homeWorkspaceSortOrder);
  }
  if (next.workspaces !== previous.workspaces) {
    writeWorkspaces(next.workspaces);
  }
  if (next.shortcutItems !== previous.shortcutItems) {
    writeShortcutItems(next.shortcutItems);
  }
  if (next.settings !== previous.settings) {
    writeSettings(next.settings);
  }
  if (next.onboarded !== previous.onboarded) {
    writeOnboarded(next.onboarded);
  }
  if (next.setupComplete !== previous.setupComplete) {
    writeSetupComplete(next.setupComplete);
  }
}

function sameWorkspaces(a: readonly Workspace[], b: readonly Workspace[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (workspace, index) =>
        workspace.id === b[index].id &&
        workspace.name === b[index].name &&
        workspace.icon === b[index].icon &&
        workspace.sortOrder === b[index].sortOrder &&
        workspace.createdAt === b[index].createdAt &&
        samePackages(workspace.appPackages, b[index].appPackages)
    )
  );
}

function upsertShortcutItem(items: ShortcutItem[], shortcut: ShortcutItem): ShortcutItem[] {
  const key = shortcutItemKey(shortcut.packageName, shortcut.shortcutId);
  const index = items.findIndex(
    (item) => shortcutItemKey(item.packageName, item.shortcutId) === key
  );
  if (index === -1) {
    return [...items, shortcut];
  }
  if (items[index].label === shortcut.label) {
    return items;
  }
  const next = items.slice();
  next[index] = shortcut;
  return next;
}

function pruneShortcutItems(
  items: ShortcutItem[],
  homeApps: readonly string[],
  workspaces: readonly Workspace[]
): ShortcutItem[] {
  const used = new Set<string>(homeApps);
  for (const workspace of workspaces) {
    for (const itemKey of workspace.appPackages) {
      used.add(itemKey);
    }
  }
  const next = items.filter((item) => used.has(shortcutItemKey(item.packageName, item.shortcutId)));
  return next.length === items.length ? items : next;
}

const reducer = (state: WorkspaceState, action: Action): WorkspaceState => {
  switch (action.type) {
    case 'create': {
      return {
        ...state,
        workspaces: [...state.workspaces, action.workspace],
      };
    }
    case 'update': {
      const target = state.workspaces.find((workspace) => workspace.id === action.id);
      if (!target) {
        return state;
      }
      const nextName = action.name !== undefined ? action.name.trim() : target.name;
      const nextIcon = action.icon !== undefined ? action.icon : target.icon;
      if (!nextName || (target.name === nextName && target.icon === nextIcon)) {
        return state;
      }
      return {
        ...state,
        workspaces: state.workspaces.map((workspace) =>
          workspace.id === action.id ? { ...workspace, name: nextName, icon: nextIcon } : workspace
        ),
      };
    }
    case 'delete': {
      if (!state.workspaces.some((workspace) => workspace.id === action.id)) {
        return state;
      }
      const workspaces = state.workspaces.filter((workspace) => workspace.id !== action.id);
      return {
        ...state,
        workspaces,
        shortcutItems: pruneShortcutItems(state.shortcutItems, state.homeApps, workspaces),
      };
    }
    case 'reorderWorkspaces': {
      if (
        action.orderedIds.length !== state.workspaces.length ||
        new Set(action.orderedIds).size !== action.orderedIds.length
      ) {
        return state;
      }
      const byId = new Map(state.workspaces.map((workspace) => [workspace.id, workspace]));
      const next: Workspace[] = [];
      for (const id of action.orderedIds) {
        const workspace = byId.get(id);
        if (!workspace) {
          return state;
        }
        next.push(workspace);
      }
      if (
        next.every((workspace, index) => workspace === state.workspaces[index]) &&
        state.homeWorkspaceSortOrder === 'custom'
      ) {
        return state;
      }
      return { ...state, workspaces: next, homeWorkspaceSortOrder: 'custom' };
    }
    case 'setHomeApps': {
      if (samePackages(state.homeApps, action.appPackages)) {
        return state;
      }
      return {
        ...state,
        homeApps: action.appPackages,
        shortcutItems: pruneShortcutItems(
          state.shortcutItems,
          action.appPackages,
          state.workspaces
        ),
      };
    }
    case 'reorderHomeApps': {
      const homeApps = mergeVisibleOrder(state.homeApps, action.appPackages);
      if (!homeApps) {
        return state;
      }
      if (samePackages(state.homeApps, homeApps)) {
        return state.homeSortOrder === 'custom' ? state : { ...state, homeSortOrder: 'custom' };
      }
      return {
        ...state,
        homeApps,
        homeSortOrder: 'custom',
      };
    }
    case 'setHomeSortOrder': {
      if (state.homeSortOrder === action.sortOrder) {
        return state;
      }
      return {
        ...state,
        homeSortOrder: action.sortOrder,
      };
    }
    case 'setHomeWorkspaceSortOrder': {
      if (state.homeWorkspaceSortOrder === action.sortOrder) {
        return state;
      }
      return {
        ...state,
        homeWorkspaceSortOrder: action.sortOrder,
      };
    }
    case 'removeHomeApp': {
      if (!state.homeApps.includes(action.packageName)) {
        return state;
      }
      const homeApps = state.homeApps.filter((name) => name !== action.packageName);
      return {
        ...state,
        homeApps,
        shortcutItems: pruneShortcutItems(state.shortcutItems, homeApps, state.workspaces),
      };
    }
    case 'setApps': {
      const target = state.workspaces.find((workspace) => workspace.id === action.id);
      if (!target || samePackages(target.appPackages, action.appPackages)) {
        return state;
      }
      const workspaces = state.workspaces.map((workspace) =>
        workspace.id === action.id ? { ...workspace, appPackages: action.appPackages } : workspace
      );
      return {
        ...state,
        workspaces,
        shortcutItems: pruneShortcutItems(state.shortcutItems, state.homeApps, workspaces),
      };
    }
    case 'reorderWorkspaceApps': {
      const target = state.workspaces.find((workspace) => workspace.id === action.id);
      if (!target) {
        return state;
      }
      const appPackages = mergeVisibleOrder(target.appPackages, action.appPackages);
      if (!appPackages) {
        return state;
      }
      if (samePackages(target.appPackages, appPackages)) {
        return target.sortOrder === 'custom'
          ? state
          : {
              ...state,
              workspaces: state.workspaces.map((workspace) =>
                workspace.id === action.id ? { ...workspace, sortOrder: 'custom' } : workspace
              ),
            };
      }
      return {
        ...state,
        workspaces: state.workspaces.map((workspace) =>
          workspace.id === action.id
            ? { ...workspace, appPackages, sortOrder: 'custom' }
            : workspace
        ),
      };
    }
    case 'setWorkspaceSortOrder': {
      const target = state.workspaces.find((workspace) => workspace.id === action.id);
      if (!target || target.sortOrder === action.sortOrder) {
        return state;
      }
      return {
        ...state,
        workspaces: state.workspaces.map((workspace) =>
          workspace.id === action.id ? { ...workspace, sortOrder: action.sortOrder } : workspace
        ),
      };
    }
    case 'removeWorkspaceApp': {
      const target = state.workspaces.find((workspace) => workspace.id === action.id);
      if (!target || !target.appPackages.includes(action.packageName)) {
        return state;
      }
      const workspaces = state.workspaces.map((workspace) =>
        workspace.id === action.id
          ? {
              ...workspace,
              appPackages: workspace.appPackages.filter((name) => name !== action.packageName),
            }
          : workspace
      );
      return {
        ...state,
        workspaces,
        shortcutItems: pruneShortcutItems(state.shortcutItems, state.homeApps, workspaces),
      };
    }
    case 'addHomeShortcut': {
      const key = shortcutItemKey(action.shortcut.packageName, action.shortcut.shortcutId);
      const homeApps = state.homeApps.includes(key) ? state.homeApps : [...state.homeApps, key];
      const shortcutItems = upsertShortcutItem(state.shortcutItems, action.shortcut);
      if (homeApps === state.homeApps && shortcutItems === state.shortcutItems) {
        return state;
      }
      return { ...state, homeApps, shortcutItems };
    }
    case 'addWorkspaceShortcut': {
      const target = state.workspaces.find((workspace) => workspace.id === action.workspaceId);
      if (!target) {
        return state;
      }
      const key = shortcutItemKey(action.shortcut.packageName, action.shortcut.shortcutId);
      const workspaces = target.appPackages.includes(key)
        ? state.workspaces
        : state.workspaces.map((workspace) =>
            workspace.id === action.workspaceId
              ? { ...workspace, appPackages: [...workspace.appPackages, key] }
              : workspace
          );
      const shortcutItems = upsertShortcutItem(state.shortcutItems, action.shortcut);
      if (workspaces === state.workspaces && shortcutItems === state.shortcutItems) {
        return state;
      }
      return { ...state, workspaces, shortcutItems };
    }
    case 'addHomeApp': {
      if (state.homeApps.includes(action.packageName)) {
        return state;
      }
      return { ...state, homeApps: [...state.homeApps, action.packageName] };
    }
    case 'addWorkspaceApp': {
      const target = state.workspaces.find((workspace) => workspace.id === action.workspaceId);
      if (!target || target.appPackages.includes(action.packageName)) {
        return state;
      }
      return {
        ...state,
        workspaces: state.workspaces.map((workspace) =>
          workspace.id === action.workspaceId
            ? { ...workspace, appPackages: [...workspace.appPackages, action.packageName] }
            : workspace
        ),
      };
    }
    case 'toggleIcons': {
      return {
        ...state,
        settings: { ...state.settings, showIcons: !state.settings.showIcons },
      };
    }
    case 'setTheme':
      return state.settings.theme === action.theme
        ? state
        : { ...state, settings: { ...state.settings, theme: action.theme } };
    case 'toggleGreyscale': {
      return {
        ...state,
        settings: { ...state.settings, greyscaleIcons: !state.settings.greyscaleIcons },
      };
    }
    case 'toggleIconStyle':
      return {
        ...state,
        settings: {
          ...state.settings,
          iconStyle: state.settings.iconStyle === 'accent' ? 'monochrome' : 'accent',
        },
      };
    case 'toggleDisableFriction': {
      return {
        ...state,
        settings: { ...state.settings, disableFriction: !state.settings.disableFriction },
      };
    }
    case 'setOnboarded': {
      if (state.onboarded === action.value) {
        return state;
      }
      return { ...state, onboarded: action.value };
    }
    case 'setSetupComplete': {
      if (state.setupComplete === action.value) {
        return state;
      }
      return { ...state, setupComplete: action.value };
    }
    case 'replaceLayout': {
      if (!isValidSetupLayout(action.layout)) {
        return state;
      }
      const homeApps = [...action.layout.homeApps];
      const workspaces = action.layout.workspaces.map((workspace) => ({
        ...workspace,
        appPackages: [...workspace.appPackages],
      }));
      if (
        state.setupComplete &&
        state.homeApps.length === homeApps.length &&
        samePackages(state.homeApps, homeApps) &&
        sameWorkspaces(state.workspaces, workspaces) &&
        state.shortcutItems.length === 0 &&
        state.homeSortOrder === 'custom' &&
        state.homeWorkspaceSortOrder === 'custom'
      ) {
        return state;
      }
      return {
        ...state,
        homeApps,
        homeSortOrder: 'custom',
        homeWorkspaceSortOrder: 'custom',
        workspaces,
        shortcutItems: state.shortcutItems.length === 0 ? state.shortcutItems : [],
        setupComplete: true,
      };
    }
    case 'importLayout': {
      if (!isValidImportedLayout(action.layout)) {
        return state;
      }
      const homeApps = [...action.layout.homeApps];
      const workspaces = action.layout.workspaces.map((workspace) => ({
        ...workspace,
        appPackages: [...workspace.appPackages],
      }));
      const shortcutItems = action.layout.shortcutItems.map((item) => ({ ...item }));
      if (
        state.setupComplete &&
        state.homeSortOrder === action.layout.homeSortOrder &&
        state.homeWorkspaceSortOrder === action.layout.homeWorkspaceSortOrder &&
        samePackages(state.homeApps, homeApps) &&
        sameWorkspaces(state.workspaces, workspaces) &&
        sameShortcutItems(state.shortcutItems, shortcutItems)
      ) {
        return state;
      }
      return {
        ...state,
        homeApps,
        homeSortOrder: action.layout.homeSortOrder,
        homeWorkspaceSortOrder: action.layout.homeWorkspaceSortOrder,
        workspaces,
        shortcutItems,
        setupComplete: true,
      };
    }
  }
};

function samePackages(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function sameShortcutItems(a: readonly ShortcutItem[], b: readonly ShortcutItem[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (item, index) =>
        item.packageName === b[index]?.packageName &&
        item.shortcutId === b[index]?.shortcutId &&
        item.label === b[index]?.label
    )
  );
}

function mergeVisibleOrder(
  existing: readonly string[],
  orderedKeys: readonly string[]
): string[] | null {
  if (orderedKeys.length === 0) {
    return null;
  }
  const orderedSet = new Set(orderedKeys);
  const existingSet = new Set(existing);
  if (
    orderedSet.size !== orderedKeys.length ||
    existingSet.size !== existing.length ||
    orderedKeys.some((key) => !existingSet.has(key))
  ) {
    return null;
  }
  let visibleIndex = 0;
  return existing.map((key) => {
    if (!orderedSet.has(key)) {
      return key;
    }
    const next = orderedKeys[visibleIndex];
    visibleIndex += 1;
    return next;
  });
}

type InitialWorkspaceState = {
  state: WorkspaceState;
  settingsWriteNeeded: boolean;
};

function createInitialState(): InitialWorkspaceState {
  const snapshot = readInitialWorkspaceState();

  return {
    state: {
      homeApps: snapshot.homeApps,
      homeSortOrder: snapshot.homeSortOrder,
      homeWorkspaceSortOrder: snapshot.homeWorkspaceSortOrder,
      workspaces: snapshot.workspaces,
      shortcutItems: snapshot.shortcutItems,
      settings: snapshot.settings,
      onboarded: snapshot.onboarded,
      setupComplete: snapshot.setupComplete,
    },
    settingsWriteNeeded: snapshot.needsInitialWrite,
  };
}

type WorkspaceActions = {
  createWorkspace: (name: string, icon?: WorkspaceIconId, appPackages?: string[]) => Workspace;
  updateWorkspace: (id: string, patch: { name?: string; icon?: WorkspaceIconId }) => void;
  deleteWorkspace: (id: string) => void;
  reorderWorkspaces: (orderedIds: string[]) => void;
  setHomeApps: (appPackages: string[]) => void;
  reorderHomeApps: (appPackages: string[]) => void;
  setHomeSortOrder: (sortOrder: SortOrder) => void;
  setHomeWorkspaceSortOrder: (sortOrder: SortOrder) => void;
  removeHomeApp: (packageName: string) => void;
  setWorkspaceApps: (id: string, appPackages: string[]) => void;
  reorderWorkspaceApps: (id: string, appPackages: string[]) => void;
  setWorkspaceSortOrder: (id: string, sortOrder: SortOrder) => void;
  removeWorkspaceApp: (id: string, packageName: string) => void;
  addHomeShortcut: (shortcut: ShortcutItem) => void;
  addWorkspaceShortcut: (workspaceId: string, shortcut: ShortcutItem) => void;
  addHomeApp: (packageName: string) => void;
  addWorkspaceApp: (workspaceId: string, packageName: string) => void;
  toggleIcons: () => void;
  setTheme: (theme: Settings['theme']) => void;
  toggleGreyscale: () => void;
  toggleIconStyle: () => void;
  toggleDisableFriction: () => void;
  completeOnboarding: () => void;
  completeManualSetup: () => void;
  applySetup: (layout: LayoutSnapshot) => void;
  importLayout: (layout: ImportedLayout) => void;
  clearDemoLayout: () => void;
  resetDemoLayout: () => void;
};

type WorkspaceHomeState = {
  homeApps: string[];
  homeSortOrder: SortOrder;
  homeWorkspaceSortOrder: SortOrder;
};

type WorkspaceBootstrapState = {
  onboarded: boolean;
  hasContent: boolean;
  setupComplete: boolean;
};

const WorkspaceActionsContext = createContext<WorkspaceActions | null>(null);
const WorkspaceSettingsContext = createContext<Settings | null>(null);
const WorkspaceHomeContext = createContext<WorkspaceHomeState | null>(null);
const WorkspaceFoldersContext = createContext<Workspace[] | null>(null);
const WorkspaceShortcutItemsContext = createContext<ShortcutItem[] | null>(null);
const WorkspaceBootstrapContext = createContext<WorkspaceBootstrapState | null>(null);

function useRequiredContext<T>(context: Context<T | null>, hookName: string): T {
  const value = useContext(context);
  if (value === null) {
    throw new Error(`${hookName} must be used within a WorkspaceProvider`);
  }
  return value;
}

export function WorkspaceProvider({ children }: PropsWithChildren) {
  const [initial] = useState(createInitialState);
  const [state, dispatch] = useReducer(reducer, initial.state);

  // Last state written to storage, so the effect below only touches changed slices. Already
  // migrated installs are read-only at launch; version migrations write only the settings slice.
  const persisted = useRef<WorkspaceState | null>(null);

  useEffect(() => {
    const previous = persisted.current;
    if (previous === null) {
      if (initial.settingsWriteNeeded) {
        writeSettings(state.settings);
      }
      if (state !== initial.state) {
        persist(state, initial.state);
      }
      persisted.current = state;
      return;
    }
    persist(state, previous);
    persisted.current = state;
  }, [initial, state]);

  const createWorkspace = useCallback(
    (name: string, icon: WorkspaceIconId = DEFAULT_WORKSPACE_ICON, appPackages?: string[]) => {
      const base = buildWorkspace(name, icon);
      const workspace = appPackages ? { ...base, appPackages: [...appPackages] } : base;
      dispatch({ type: 'create', workspace });
      return workspace;
    },
    []
  );

  const updateWorkspace = useCallback(
    (id: string, patch: { name?: string; icon?: WorkspaceIconId }) => {
      dispatch({ type: 'update', id, name: patch.name, icon: patch.icon });
    },
    []
  );

  const deleteWorkspace = useCallback((id: string) => {
    dispatch({ type: 'delete', id });
  }, []);

  const reorderWorkspaces = useCallback((orderedIds: string[]) => {
    dispatch({ type: 'reorderWorkspaces', orderedIds });
  }, []);

  const setHomeApps = useCallback((appPackages: string[]) => {
    dispatch({ type: 'setHomeApps', appPackages });
  }, []);

  const reorderHomeApps = useCallback((appPackages: string[]) => {
    dispatch({ type: 'reorderHomeApps', appPackages });
  }, []);

  const setHomeSortOrder = useCallback((sortOrder: SortOrder) => {
    dispatch({ type: 'setHomeSortOrder', sortOrder });
  }, []);

  const setHomeWorkspaceSortOrder = useCallback((sortOrder: SortOrder) => {
    dispatch({ type: 'setHomeWorkspaceSortOrder', sortOrder });
  }, []);

  const removeHomeApp = useCallback((packageName: string) => {
    dispatch({ type: 'removeHomeApp', packageName });
  }, []);

  const setWorkspaceApps = useCallback((id: string, appPackages: string[]) => {
    dispatch({ type: 'setApps', id, appPackages });
  }, []);

  const reorderWorkspaceApps = useCallback((id: string, appPackages: string[]) => {
    dispatch({ type: 'reorderWorkspaceApps', id, appPackages });
  }, []);

  const setWorkspaceSortOrder = useCallback((id: string, sortOrder: SortOrder) => {
    dispatch({ type: 'setWorkspaceSortOrder', id, sortOrder });
  }, []);

  const removeWorkspaceApp = useCallback((id: string, packageName: string) => {
    dispatch({ type: 'removeWorkspaceApp', id, packageName });
  }, []);

  const addHomeShortcut = useCallback((shortcut: ShortcutItem) => {
    dispatch({ type: 'addHomeShortcut', shortcut });
  }, []);

  const addWorkspaceShortcut = useCallback((workspaceId: string, shortcut: ShortcutItem) => {
    dispatch({ type: 'addWorkspaceShortcut', workspaceId, shortcut });
  }, []);

  const addHomeApp = useCallback((packageName: string) => {
    dispatch({ type: 'addHomeApp', packageName });
  }, []);

  const addWorkspaceApp = useCallback((workspaceId: string, packageName: string) => {
    dispatch({ type: 'addWorkspaceApp', workspaceId, packageName });
  }, []);

  const toggleIcons = useCallback(() => {
    dispatch({ type: 'toggleIcons' });
  }, []);

  const setTheme = useCallback((theme: Settings['theme']) => {
    dispatch({ type: 'setTheme', theme });
  }, []);

  const toggleGreyscale = useCallback(() => {
    dispatch({ type: 'toggleGreyscale' });
  }, []);

  const toggleIconStyle = useCallback(() => {
    dispatch({ type: 'toggleIconStyle' });
  }, []);

  const toggleDisableFriction = useCallback(() => {
    dispatch({ type: 'toggleDisableFriction' });
  }, []);

  const completeOnboarding = useCallback(() => {
    dispatch({ type: 'setOnboarded', value: true });
  }, []);

  const completeManualSetup = useCallback(() => {
    dispatch({ type: 'setSetupComplete', value: true });
  }, []);

  const applySetup = useCallback((layout: LayoutSnapshot) => {
    dispatch({ type: 'replaceLayout', layout });
  }, []);

  const importLayout = useCallback((layout: ImportedLayout) => {
    dispatch({ type: 'importLayout', layout });
  }, []);

  const clearDemoLayout = useCallback(() => {
    if (!isDemoMode) {
      return;
    }
    dispatch({ type: 'replaceLayout', layout: { homeApps: [], workspaces: [] } });
  }, []);

  const resetDemoLayout = useCallback(() => {
    if (!isDemoMode) {
      return;
    }
    dispatch({ type: 'replaceLayout', layout: readDemoLayout() });
  }, []);

  const actions = useMemo<WorkspaceActions>(
    () => ({
      createWorkspace,
      updateWorkspace,
      deleteWorkspace,
      reorderWorkspaces,
      setHomeApps,
      reorderHomeApps,
      setHomeSortOrder,
      setHomeWorkspaceSortOrder,
      removeHomeApp,
      setWorkspaceApps,
      reorderWorkspaceApps,
      setWorkspaceSortOrder,
      removeWorkspaceApp,
      addHomeShortcut,
      addWorkspaceShortcut,
      addHomeApp,
      addWorkspaceApp,
      toggleIcons,
      setTheme,
      toggleGreyscale,
      toggleIconStyle,
      toggleDisableFriction,
      completeOnboarding,
      completeManualSetup,
      applySetup,
      importLayout,
      clearDemoLayout,
      resetDemoLayout,
    }),
    [
      createWorkspace,
      updateWorkspace,
      deleteWorkspace,
      reorderWorkspaces,
      setHomeApps,
      reorderHomeApps,
      setHomeSortOrder,
      setHomeWorkspaceSortOrder,
      removeHomeApp,
      setWorkspaceApps,
      reorderWorkspaceApps,
      setWorkspaceSortOrder,
      removeWorkspaceApp,
      addHomeShortcut,
      addWorkspaceShortcut,
      addHomeApp,
      addWorkspaceApp,
      toggleIcons,
      setTheme,
      toggleGreyscale,
      toggleIconStyle,
      toggleDisableFriction,
      completeOnboarding,
      completeManualSetup,
      applySetup,
      importLayout,
      clearDemoLayout,
      resetDemoLayout,
    ]
  );

  const home = useMemo<WorkspaceHomeState>(
    () => ({
      homeApps: state.homeApps,
      homeSortOrder: state.homeSortOrder,
      homeWorkspaceSortOrder: state.homeWorkspaceSortOrder,
    }),
    [state.homeApps, state.homeSortOrder, state.homeWorkspaceSortOrder]
  );

  const hasContent = state.homeApps.length > 0 || state.workspaces.length > 0;
  const bootstrap = useMemo<WorkspaceBootstrapState>(
    () => ({
      onboarded: state.onboarded,
      hasContent,
      setupComplete: state.setupComplete,
    }),
    [state.onboarded, hasContent, state.setupComplete]
  );

  return (
    <WorkspaceIconStyleContext.Provider value={state.settings.iconStyle}>
      <WorkspaceActionsContext.Provider value={actions}>
        <WorkspaceSettingsContext.Provider value={state.settings}>
          <WorkspaceHomeContext.Provider value={home}>
            <WorkspaceFoldersContext.Provider value={state.workspaces}>
              <WorkspaceShortcutItemsContext.Provider value={state.shortcutItems}>
                <WorkspaceBootstrapContext.Provider value={bootstrap}>
                  {children}
                </WorkspaceBootstrapContext.Provider>
              </WorkspaceShortcutItemsContext.Provider>
            </WorkspaceFoldersContext.Provider>
          </WorkspaceHomeContext.Provider>
        </WorkspaceSettingsContext.Provider>
      </WorkspaceActionsContext.Provider>
    </WorkspaceIconStyleContext.Provider>
  );
}

export function useWorkspaceActions(): WorkspaceActions {
  return useRequiredContext(WorkspaceActionsContext, 'useWorkspaceActions');
}

export function useWorkspaceSettings(): Settings {
  return useRequiredContext(WorkspaceSettingsContext, 'useWorkspaceSettings');
}

export function useWorkspaceHome(): WorkspaceHomeState {
  return useRequiredContext(WorkspaceHomeContext, 'useWorkspaceHome');
}

export function useWorkspaceFolders(): Workspace[] {
  return useRequiredContext(WorkspaceFoldersContext, 'useWorkspaceFolders');
}

export function useWorkspaceShortcutItems(): ShortcutItem[] {
  return useRequiredContext(WorkspaceShortcutItemsContext, 'useWorkspaceShortcutItems');
}

export function useWorkspaceBootstrap(): WorkspaceBootstrapState {
  return useRequiredContext(WorkspaceBootstrapContext, 'useWorkspaceBootstrap');
}
