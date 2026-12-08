import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from 'react';

import { DEFAULT_WORKSPACE_ICON, type WorkspaceIconId } from '@/constants/workspace-icons';

import {
  createWorkspace as buildWorkspace,
  readInitialWorkspacesAndHomeApps,
  readOnboarded,
  readSettings,
  writeHomeApps,
  writeOnboarded,
  writeSettings,
  writeWorkspaces,
} from './repository';
import { Settings, Workspace } from './types';

type WorkspaceState = {
  homeApps: string[];
  workspaces: Workspace[];
  settings: Settings;
  onboarded: boolean;
};

type Action =
  | { type: 'create'; workspace: Workspace }
  | { type: 'update'; id: string; name?: string; icon?: WorkspaceIconId }
  | { type: 'delete'; id: string }
  | { type: 'setHomeApps'; appPackages: string[] }
  | { type: 'removeHomeApp'; packageName: string }
  | { type: 'setApps'; id: string; appPackages: string[] }
  | { type: 'removeWorkspaceApp'; id: string; packageName: string }
  | { type: 'toggleIcons' }
  | { type: 'toggleGreyscale' }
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
  if (!previous || next.workspaces !== previous.workspaces) {
    writeWorkspaces(next.workspaces);
  }
  if (!previous || next.settings !== previous.settings) {
    writeSettings(next.settings);
  }
  if (!previous || next.onboarded !== previous.onboarded) {
    writeOnboarded(next.onboarded);
  }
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
      return {
        ...state,
        workspaces: state.workspaces.filter((workspace) => workspace.id !== action.id),
      };
    }
    case 'setHomeApps': {
      if (samePackages(state.homeApps, action.appPackages)) {
        return state;
      }
      return {
        ...state,
        homeApps: action.appPackages,
      };
    }
    case 'removeHomeApp': {
      if (!state.homeApps.includes(action.packageName)) {
        return state;
      }
      return {
        ...state,
        homeApps: state.homeApps.filter((name) => name !== action.packageName),
      };
    }
    case 'setApps': {
      const target = state.workspaces.find((workspace) => workspace.id === action.id);
      if (!target || samePackages(target.appPackages, action.appPackages)) {
        return state;
      }
      return {
        ...state,
        workspaces: state.workspaces.map((workspace) =>
          workspace.id === action.id ? { ...workspace, appPackages: action.appPackages } : workspace
        ),
      };
    }
    case 'removeWorkspaceApp': {
      const target = state.workspaces.find((workspace) => workspace.id === action.id);
      if (!target || !target.appPackages.includes(action.packageName)) {
        return state;
      }
      return {
        ...state,
        workspaces: state.workspaces.map((workspace) =>
          workspace.id === action.id
            ? {
                ...workspace,
                appPackages: workspace.appPackages.filter((name) => name !== action.packageName),
              }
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
  const { homeApps, workspaces } = readInitialWorkspacesAndHomeApps();
  const settings = readSettings();
  const onboarded = readOnboarded();

  return { homeApps, workspaces, settings, onboarded };
}

type WorkspaceContextValue = WorkspaceState & {
  createWorkspace: (name: string, icon?: WorkspaceIconId) => Workspace;
  updateWorkspace: (id: string, patch: { name?: string; icon?: WorkspaceIconId }) => void;
  deleteWorkspace: (id: string) => void;
  setHomeApps: (appPackages: string[]) => void;
  removeHomeApp: (packageName: string) => void;
  setWorkspaceApps: (id: string, appPackages: string[]) => void;
  removeWorkspaceApp: (id: string, packageName: string) => void;
  toggleIcons: () => void;
  toggleGreyscale: () => void;
  completeOnboarding: () => void;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: PropsWithChildren) {
  const [state, dispatch] = useReducer(reducer, undefined, createInitialState);

  // Last state written to storage, so the effect below only touches changed slices. `null`
  // means nothing has been persisted yet, which is the case on a fresh install or migration.
  const persisted = useRef<WorkspaceState | null>(null);

  useEffect(() => {
    persist(state, persisted.current);
    persisted.current = state;
  }, [state]);

  const createWorkspace = useCallback(
    (name: string, icon: WorkspaceIconId = DEFAULT_WORKSPACE_ICON) => {
      const workspace = buildWorkspace(name, icon);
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

  const setHomeApps = useCallback((appPackages: string[]) => {
    dispatch({ type: 'setHomeApps', appPackages });
  }, []);

  const removeHomeApp = useCallback((packageName: string) => {
    dispatch({ type: 'removeHomeApp', packageName });
  }, []);

  const setWorkspaceApps = useCallback((id: string, appPackages: string[]) => {
    dispatch({ type: 'setApps', id, appPackages });
  }, []);

  const removeWorkspaceApp = useCallback((id: string, packageName: string) => {
    dispatch({ type: 'removeWorkspaceApp', id, packageName });
  }, []);

  const toggleIcons = useCallback(() => {
    dispatch({ type: 'toggleIcons' });
  }, []);

  const toggleGreyscale = useCallback(() => {
    dispatch({ type: 'toggleGreyscale' });
  }, []);

  const completeOnboarding = useCallback(() => {
    dispatch({ type: 'setOnboarded', value: true });
  }, []);

  // Slice-level dependencies: depending on the whole `state` object meant the memo could never
  // bail, so every dispatch re-rendered all consumers.
  const value = useMemo<WorkspaceContextValue>(
    () => ({
      homeApps: state.homeApps,
      workspaces: state.workspaces,
      settings: state.settings,
      onboarded: state.onboarded,
      createWorkspace,
      updateWorkspace,
      deleteWorkspace,
      setHomeApps,
      removeHomeApp,
      setWorkspaceApps,
      removeWorkspaceApp,
      toggleIcons,
      toggleGreyscale,
      completeOnboarding,
    }),
    [
      state.homeApps,
      state.workspaces,
      state.settings,
      state.onboarded,
      createWorkspace,
      updateWorkspace,
      deleteWorkspace,
      setHomeApps,
      removeHomeApp,
      setWorkspaceApps,
      removeWorkspaceApp,
      toggleIcons,
      toggleGreyscale,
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
