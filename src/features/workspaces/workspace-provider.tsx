import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useMemo,
  useReducer,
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

function persist(state: WorkspaceState): void {
  writeWorkspaces(state.workspaces);
  writeActiveWorkspaceId(state.activeWorkspaceId);
  writeSettings(state.settings);
  writeOnboarded(state.onboarded);
}

function reducer(state: WorkspaceState, action: Action): WorkspaceState {
  let next = state;

  switch (action.type) {
    case 'create': {
      const workspace = buildWorkspace(action.name);
      next = {
        ...state,
        workspaces: [...state.workspaces, workspace],
        activeWorkspaceId: state.activeWorkspaceId ?? workspace.id,
      };
      break;
    }
    case 'rename': {
      next = {
        ...state,
        workspaces: state.workspaces.map((workspace) =>
          workspace.id === action.id ? { ...workspace, name: action.name.trim() } : workspace
        ),
      };
      break;
    }
    case 'delete': {
      const remaining = state.workspaces.filter((workspace) => workspace.id !== action.id);
      next = {
        ...state,
        workspaces: remaining,
        activeWorkspaceId:
          state.activeWorkspaceId === action.id
            ? (remaining[0]?.id ?? null)
            : state.activeWorkspaceId,
      };
      break;
    }
    case 'setActive': {
      next = { ...state, activeWorkspaceId: action.id };
      break;
    }
    case 'setApps': {
      next = {
        ...state,
        workspaces: state.workspaces.map((workspace) =>
          workspace.id === action.id
            ? { ...workspace, appPackages: action.appPackages }
            : workspace
        ),
      };
      break;
    }
    case 'toggleIcons': {
      next = {
        ...state,
        settings: {
          ...state.settings,
          showIcons: !state.settings.showIcons,
        },
      };
      break;
    }
    case 'toggleGreyscale': {
      next = {
        ...state,
        settings: {
          ...state.settings,
          greyscaleIcons: !state.settings.greyscaleIcons,
        },
      };
      break;
    }
    case 'setOnboarded': {
      next = { ...state, onboarded: action.value };
      break;
    }
  }

  if (next !== state) {
    persist(next);
  }

  return next;
}

function createInitialState(): WorkspaceState {
  const workspaces = readWorkspaces();
  const storedActiveId = readActiveWorkspaceId();

  if (workspaces.length === 0) {
    const seed = buildWorkspace('Home');
    const state: WorkspaceState = {
      workspaces: [seed],
      activeWorkspaceId: seed.id,
      settings: readSettings(),
      onboarded: readOnboarded(),
    };
    persist(state);
    return state;
  }

  const activeWorkspaceId =
    storedActiveId && workspaces.some((workspace) => workspace.id === storedActiveId)
      ? storedActiveId
      : workspaces[0].id;

  return {
    workspaces,
    activeWorkspaceId,
    settings: readSettings(),
    onboarded: readOnboarded(),
  };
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

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      ...state,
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
      state,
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
