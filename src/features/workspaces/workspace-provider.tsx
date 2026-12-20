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
} from 'react';

import { shortcutItemKey, type ShortcutItem } from '@/constants/launcher-items';
import type { SortOrder } from '@/constants/sort';
import { DEFAULT_WORKSPACE_ICON, type WorkspaceIconId } from '@/constants/workspace-icons';

import {
  createWorkspace as buildWorkspace,
  needsInitialSettingsWrite,
  readInitialWorkspacesAndHomeApps,
  readOnboarded,
  readSettings,
  readShortcutItems,
  writeHomeApps,
  writeHomeSortOrder,
  writeHomeWorkspaceSortOrder,
  writeOnboarded,
  writeSettings,
  writeShortcutItems,
  writeWorkspaces,
} from './repository';
import { Settings, Workspace } from './types';

type WorkspaceState = {
  homeApps: string[];
  homeSortOrder: SortOrder;
  homeWorkspaceSortOrder: SortOrder;
  workspaces: Workspace[];
  shortcutItems: ShortcutItem[];
  settings: Settings;
  onboarded: boolean;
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
  | { type: 'toggleGreyscale' }
  | { type: 'toggleDisableFriction' }
  | { type: 'setOnboarded'; value: boolean };

/**
 * Persists only the slices that actually changed. React may invoke a reducer more than once per
 * dispatch, so this must never live in the reducer — doing so turned a single tap into many
 * blocking SQLite writes before the screen could paint.
 */
function persist(next: WorkspaceState, previous: WorkspaceState | null): void {
  if (!previous || next.homeApps !== previous.homeApps) {
    writeHomeApps(next.homeApps);
  }
  if (!previous || next.homeSortOrder !== previous.homeSortOrder) {
    writeHomeSortOrder(next.homeSortOrder);
  }
  if (!previous || next.homeWorkspaceSortOrder !== previous.homeWorkspaceSortOrder) {
    writeHomeWorkspaceSortOrder(next.homeWorkspaceSortOrder);
  }
  if (!previous || next.workspaces !== previous.workspaces) {
    writeWorkspaces(next.workspaces);
  }
  if (!previous || next.shortcutItems !== previous.shortcutItems) {
    writeShortcutItems(next.shortcutItems);
  }
  if (!previous || next.settings !== previous.settings) {
    writeSettings(next.settings);
  }
  if (!previous || next.onboarded !== previous.onboarded) {
    writeOnboarded(next.onboarded);
  }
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
      if (action.orderedIds.length !== state.workspaces.length) {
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
      if (samePackages(state.homeApps, action.appPackages) && state.homeSortOrder === 'custom') {
        return state;
      }
      return {
        ...state,
        homeApps: action.appPackages,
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
      if (
        !target ||
        (samePackages(target.appPackages, action.appPackages) && target.sortOrder === 'custom')
      ) {
        return state;
      }
      return {
        ...state,
        workspaces: state.workspaces.map((workspace) =>
          workspace.id === action.id
            ? { ...workspace, appPackages: action.appPackages, sortOrder: 'custom' }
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
    case 'toggleGreyscale': {
      return {
        ...state,
        settings: { ...state.settings, greyscaleIcons: !state.settings.greyscaleIcons },
      };
    }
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
  }
};

function samePackages(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function createInitialState(): WorkspaceState {
  const { homeApps, homeSortOrder, homeWorkspaceSortOrder, workspaces } =
    readInitialWorkspacesAndHomeApps();
  const settings = readSettings();
  const onboarded = readOnboarded();
  const shortcutItems = readShortcutItems();

  return {
    homeApps,
    homeSortOrder,
    homeWorkspaceSortOrder,
    workspaces,
    shortcutItems,
    settings,
    onboarded,
  };
}

type WorkspaceContextValue = WorkspaceState & {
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
  toggleGreyscale: () => void;
  toggleDisableFriction: () => void;
  completeOnboarding: () => void;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: PropsWithChildren) {
  const [state, dispatch] = useReducer(reducer, undefined, createInitialState);

  // Last state written to storage, so the effect below only touches changed slices. The initial
  // write is skipped for already-migrated installs; it is a read-only launch otherwise. A fresh
  // install or an old settings version still writes once so the migration sticks.
  const persisted = useRef<WorkspaceState | null>(null);
  const [initialWriteNeeded] = useState(() => needsInitialSettingsWrite());

  useEffect(() => {
    if (persisted.current === null && !initialWriteNeeded) {
      persisted.current = state;
      return;
    }
    persist(state, persisted.current);
    persisted.current = state;
  }, [initialWriteNeeded, state]);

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

  const toggleGreyscale = useCallback(() => {
    dispatch({ type: 'toggleGreyscale' });
  }, []);

  const toggleDisableFriction = useCallback(() => {
    dispatch({ type: 'toggleDisableFriction' });
  }, []);

  const completeOnboarding = useCallback(() => {
    dispatch({ type: 'setOnboarded', value: true });
  }, []);

  // Slice-level dependencies: depending on the whole `state` object meant the memo could never
  // bail, so every dispatch re-rendered all consumers.
  const value = useMemo<WorkspaceContextValue>(
    () => ({
      homeApps: state.homeApps,
      homeSortOrder: state.homeSortOrder,
      homeWorkspaceSortOrder: state.homeWorkspaceSortOrder,
      workspaces: state.workspaces,
      shortcutItems: state.shortcutItems,
      settings: state.settings,
      onboarded: state.onboarded,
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
      toggleGreyscale,
      toggleDisableFriction,
      completeOnboarding,
    }),
    [
      state.homeApps,
      state.homeSortOrder,
      state.homeWorkspaceSortOrder,
      state.workspaces,
      state.shortcutItems,
      state.settings,
      state.onboarded,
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
      toggleGreyscale,
      toggleDisableFriction,
      completeOnboarding,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspaces(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error('useWorkspaces must be used within a WorkspaceProvider');
  }
  return context;
}
