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

import {
  createWorkspace as buildWorkspace,
  readActiveWorkspaceId,
  readSettings,
  readWorkspaces,
  readOnboarded,
  writeActiveWorkspaceId,
  writeOnboarded,
  writeSettings,
  writeWorkspaces,
} from './repository';
import { Settings, Workspace } from './types';

type WorkspaceState = {
  workspaces: Workspace[];
  activeWorkspaceId: string | null;
  settings: Settings;
  onboarded: boolean;
};

type Action =
  | { type: 'create'; name: string }
  | { type: 'rename'; id: string; name: string }
  | { type: 'delete'; id: string }
  | { type: 'setActive'; id: string }
  | { type: 'setApps'; id: string; appPackages: string[] }
  | { type: 'toggleIcons' }
  | { type: 'toggleGreyscale' }
  | { type: 'setOnboarded'; value: boolean };

/**
 * Persists only the slices that actually changed. React may invoke a reducer more than once per
 * dispatch, so this must never live in the reducer — doing so turned a single tap into many
 * blocking SQLite writes before the screen could paint.
 */
function persist(next: WorkspaceState, previous: WorkspaceState | null): void {
  if (!previous || next.workspaces !== previous.workspaces) {
    writeWorkspaces(next.workspaces);
  }
  if (!previous || next.activeWorkspaceId !== previous.activeWorkspaceId) {
    writeActiveWorkspaceId(next.activeWorkspaceId);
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
      const workspace = buildWorkspace(action.name);
      return {
        ...state,
        workspaces: [...state.workspaces, workspace],
        activeWorkspaceId: state.activeWorkspaceId ?? workspace.id,
      };
    }
    case 'rename': {
      const name = action.name.trim();
      const target = state.workspaces.find((workspace) => workspace.id === action.id);
      if (!target || target.name === name) {
        return state;
      }
      return {
        ...state,
        workspaces: state.workspaces.map((workspace) =>
          workspace.id === action.id ? { ...workspace, name } : workspace
        ),
      };
    }
    case 'delete': {
      if (!state.workspaces.some((workspace) => workspace.id === action.id)) {
        return state;
      }
      const remaining = state.workspaces.filter((workspace) => workspace.id !== action.id);
      return {
        ...state,
        workspaces: remaining,
        activeWorkspaceId:
          state.activeWorkspaceId === action.id
            ? (remaining[0]?.id ?? null)
            : state.activeWorkspaceId,
      };
    }
    case 'setActive': {
      if (state.activeWorkspaceId === action.id) {
        return state;
      }
      return { ...state, activeWorkspaceId: action.id };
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
  const workspaces = readWorkspaces();
  const storedActiveId = readActiveWorkspaceId();
  const settings = readSettings();
  const onboarded = readOnboarded();

  if (workspaces.length === 0) {
    const seed = buildWorkspace('Home');
    return {
      workspaces: [seed],
      activeWorkspaceId: seed.id,
      settings,
      onboarded,
    };
  }

  const activeWorkspaceId =
    storedActiveId && workspaces.some((workspace) => workspace.id === storedActiveId)
      ? storedActiveId
      : workspaces[0].id;

  return { workspaces, activeWorkspaceId, settings, onboarded };
}

type WorkspaceContextValue = WorkspaceState & {
  activeWorkspace: Workspace | null;
  createWorkspace: (name: string) => void;
  renameWorkspace: (id: string, name: string) => void;
  deleteWorkspace: (id: string) => void;
  setActiveWorkspace: (id: string) => void;
  setWorkspaceApps: (id: string, appPackages: string[]) => void;
  toggleIcons: () => void;
  toggleGreyscale: () => void;
  completeOnboarding: () => void;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: PropsWithChildren) {
  const [state, dispatch] = useReducer(reducer, undefined, createInitialState);

  // Last state written to storage, so the effect below only touches changed slices. `null`
  // means nothing has been persisted yet, which is the case on a fresh install's seed.
  const persisted = useRef<WorkspaceState | null>(null);

  useEffect(() => {
    persist(state, persisted.current);
    persisted.current = state;
  }, [state]);

  const activeWorkspace = useMemo(
    () =>
      state.workspaces.find((workspace) => workspace.id === state.activeWorkspaceId) ??
      state.workspaces[0] ??
      null,
    [state.workspaces, state.activeWorkspaceId]
  );

  const createWorkspace = useCallback((name: string) => {
    dispatch({ type: 'create', name });
  }, []);

  const renameWorkspace = useCallback((id: string, name: string) => {
    dispatch({ type: 'rename', id, name });
  }, []);

  const deleteWorkspace = useCallback((id: string) => {
    dispatch({ type: 'delete', id });
  }, []);

  const setActiveWorkspace = useCallback((id: string) => {
    dispatch({ type: 'setActive', id });
  }, []);

  const setWorkspaceApps = useCallback((id: string, appPackages: string[]) => {
    dispatch({ type: 'setApps', id, appPackages });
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
      workspaces: state.workspaces,
      activeWorkspaceId: state.activeWorkspaceId,
      settings: state.settings,
      onboarded: state.onboarded,
      activeWorkspace,
      createWorkspace,
      renameWorkspace,
      deleteWorkspace,
      setActiveWorkspace,
      setWorkspaceApps,
      toggleIcons,
      toggleGreyscale,
      completeOnboarding,
    }),
    [
      state.workspaces,
      state.activeWorkspaceId,
      state.settings,
      state.onboarded,
      activeWorkspace,
      createWorkspace,
      renameWorkspace,
      deleteWorkspace,
      setActiveWorkspace,
      setWorkspaceApps,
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
