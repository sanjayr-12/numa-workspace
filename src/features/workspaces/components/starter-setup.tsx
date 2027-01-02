import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler } from 'react-native';

import { useApps } from '@/features/apps/apps-provider';

import type { LayoutSnapshot } from '../repository';
import {
  createDraftWorkspace,
  hasSetupContent,
  removeDraftWorkspace,
  saveDraftWorkspace,
  setDraftHomeApps,
} from '../setup-draft';
import { useWorkspaceActions } from '../workspace-provider';
import { buildStarterSetup } from '../starter-template';
import type { Workspace } from '../types';
import { StarterAppPicker } from './starter-app-picker';
import { StarterChoice } from './starter-choice';
import { StarterPreview } from './starter-preview';
import { StarterWorkspaceEditor } from './starter-workspace-editor';
import { LayoutImportScreen } from './layout-import-screen';

type Stage = 'choice' | 'preview' | 'home-apps' | 'workspace-editor' | 'workspace-apps' | 'import';

type StarterSetupProps = {
  onDone: () => void;
  onBack?: () => void;
  replaying?: boolean;
};

export function StarterSetup({ onDone, onBack, replaying }: StarterSetupProps) {
  const { apps, ready } = useApps();
  const { applySetup, completeManualSetup, clearDemoLayout } = useWorkspaceActions();
  const [stage, setStage] = useState<Stage>('choice');
  const [draft, setDraft] = useState<LayoutSnapshot | null>(null);
  const [workspaceEdit, setWorkspaceEdit] = useState<Workspace | null>(null);
  const [isNewWorkspace, setIsNewWorkspace] = useState(false);
  const applyingRef = useRef(false);

  const appLabelsByPackage = useMemo(
    () => new Map(apps.map((app) => [app.packageName, app.label])),
    [apps]
  );

  const suggestion = useMemo(() => buildStarterSetup(apps), [apps]);
  const chooseStarter = useCallback(() => {
    setDraft(suggestion);
    setStage('preview');
  }, [suggestion]);

  const chooseManual = useCallback(() => {
    if (replaying) clearDemoLayout();
    else completeManualSetup();
    onDone();
  }, [completeManualSetup, clearDemoLayout, replaying, onDone]);

  const editWorkspace = useCallback(
    (id: string) => {
      const workspace = draft?.workspaces.find((candidate) => candidate.id === id);
      if (!workspace) {
        return;
      }
      setWorkspaceEdit({ ...workspace, appPackages: [...workspace.appPackages] });
      setIsNewWorkspace(false);
      setStage('workspace-editor');
    },
    [draft]
  );

  const addWorkspace = useCallback(() => {
    setWorkspaceEdit(createDraftWorkspace(''));
    setIsNewWorkspace(true);
    setStage('workspace-editor');
  }, []);

  const cancelEditor = useCallback(() => {
    setWorkspaceEdit(null);
    setStage('preview');
  }, []);

  const saveEditor = useCallback(() => {
    if (!draft || !workspaceEdit) {
      return;
    }
    setDraft(saveDraftWorkspace(draft, workspaceEdit));
    setWorkspaceEdit(null);
    setStage('preview');
  }, [draft, workspaceEdit]);

  const removeEditedWorkspace = useCallback(() => {
    if (!draft || !workspaceEdit || isNewWorkspace) {
      return;
    }
    setDraft(removeDraftWorkspace(draft, workspaceEdit.id));
    setWorkspaceEdit(null);
    setStage('preview');
  }, [draft, isNewWorkspace, workspaceEdit]);

  const saveWorkspaceApps = useCallback((selected: string[]) => {
    setWorkspaceEdit((current) => (current ? { ...current, appPackages: selected } : current));
    setStage('workspace-editor');
  }, []);

  const saveHomeApps = useCallback((selected: string[]) => {
    setDraft((current) => (current ? setDraftHomeApps(current, selected) : current));
    setStage('preview');
  }, []);

  const useSetup = useCallback(() => {
    if (applyingRef.current || !draft || !hasSetupContent(draft)) {
      return;
    }
    applyingRef.current = true;
    applySetup(draft);
    onDone();
  }, [applySetup, draft, onDone]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stage === 'choice' && onBack) {
        onBack();
        return true;
      }
      if (stage === 'preview') {
        setDraft(null);
        setStage('choice');
        return true;
      }
      if (stage === 'home-apps') {
        setStage('preview');
        return true;
      }
      if (stage === 'workspace-editor') {
        cancelEditor();
        return true;
      }
      if (stage === 'workspace-apps') {
        setStage('workspace-editor');
        return true;
      }
      if (stage === 'import') {
        setStage('choice');
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [cancelEditor, stage, onBack]);

  if (stage === 'import') {
    return <LayoutImportScreen onBack={() => setStage('choice')} onApplied={onDone} />;
  }

  if (stage === 'choice') {
    return (
      <StarterChoice
        ready={ready}
        folders={suggestion.workspaces.map((folder) => folder.name)}
        onBack={onBack}
        onStarter={chooseStarter}
        onManual={chooseManual}
        onImport={() => setStage('import')}
      />
    );
  }

  if (stage === 'home-apps' && draft) {
    return (
      <StarterAppPicker
        title="Home apps"
        apps={apps}
        initialSelected={draft.homeApps}
        onCancel={() => setStage('preview')}
        onConfirm={saveHomeApps}
      />
    );
  }

  if (stage === 'workspace-apps' && workspaceEdit) {
    return (
      <StarterAppPicker
        title={workspaceEdit.name.trim() || 'Workspace apps'}
        apps={apps}
        initialSelected={workspaceEdit.appPackages}
        onCancel={() => setStage('workspace-editor')}
        onConfirm={saveWorkspaceApps}
      />
    );
  }

  if (stage === 'workspace-editor' && workspaceEdit) {
    return (
      <StarterWorkspaceEditor
        isNew={isNewWorkspace}
        name={workspaceEdit.name}
        icon={workspaceEdit.icon}
        appCount={workspaceEdit.appPackages.length}
        onChangeName={(name) =>
          setWorkspaceEdit((current) => (current ? { ...current, name } : current))
        }
        onChangeIcon={(icon) =>
          setWorkspaceEdit((current) => (current ? { ...current, icon } : current))
        }
        onChooseApps={() => setStage('workspace-apps')}
        onRemove={isNewWorkspace ? undefined : removeEditedWorkspace}
        onCancel={cancelEditor}
        onSave={saveEditor}
      />
    );
  }

  if (draft) {
    return (
      <StarterPreview
        draft={draft}
        appLabelsByPackage={appLabelsByPackage}
        onBack={() => {
          setDraft(null);
          setStage('choice');
        }}
        onEditHome={() => setStage('home-apps')}
        onEditWorkspace={editWorkspace}
        onAddWorkspace={addWorkspace}
        onUse={useSetup}
      />
    );
  }

  return null;
}
