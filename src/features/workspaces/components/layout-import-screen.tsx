import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { Screen, ScreenHeader } from '@/components/screen';
import { ThemedScrollView } from '@/components/themed-scroll-view';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useApps } from '@/features/apps/apps-provider';

import {
  parseLayoutFile,
  type LayoutFileData,
  type LayoutFileWarning,
  type LayoutParseErrorReason,
} from '../layout-file';
import { pickLayoutText } from '../layout-file-access';
import { prepareImportedLayout, summarizeImportedLayout } from '../layout-import';
import { useWorkspaceActions, useWorkspaceFolders, useWorkspaceHome } from '../workspace-provider';
import { LayoutImportPreview } from './layout-import-preview';

type ErrorReason = LayoutParseErrorReason | 'unreadable';

const ERROR_MESSAGES: Record<ErrorReason, string> = {
  empty: 'This layout has no Home apps or workspaces.',
  'not-json': "This file is damaged or can't be read.",
  'not-layout': "This file isn't a Numa Space layout.",
  'unsupported-version': 'This layout was made with a newer version of Numa Space.',
  'too-large': 'This layout file is too large to import.',
  invalid: "This file is damaged or can't be read.",
  unreadable: "This file is damaged or can't be read.",
};

type LoadedImport = {
  file: LayoutFileData;
  warnings: LayoutFileWarning[];
};

type LayoutImportScreenProps = {
  onBack: () => void;
  onApplied: () => void;
};

export function LayoutImportScreen({ onBack, onApplied }: LayoutImportScreenProps) {
  const insets = useSafeAreaInsets();
  const { appsByPackage, ready } = useApps();
  const { homeApps } = useWorkspaceHome();
  const workspaces = useWorkspaceFolders();
  const { importLayout } = useWorkspaceActions();
  const currentHasContent = homeApps.length > 0 || workspaces.length > 0;

  const [loaded, setLoaded] = useState<LoadedImport | null>(null);
  const [errorReason, setErrorReason] = useState<ErrorReason | null>(null);
  const pickingRef = useRef(false);
  const applyingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    []
  );

  const prepared = useMemo(() => (loaded ? prepareImportedLayout(loaded.file) : null), [loaded]);
  const summary = useMemo(
    () =>
      prepared && loaded
        ? summarizeImportedLayout(prepared, appsByPackage, loaded.file.layout.apps)
        : null,
    [appsByPackage, loaded, prepared]
  );

  const chooseFile = useCallback(async () => {
    if (pickingRef.current) {
      return;
    }
    pickingRef.current = true;
    try {
      const picked = await pickLayoutText();
      if (!mountedRef.current || picked.status === 'canceled') {
        return;
      }
      if (picked.status === 'error') {
        setLoaded(null);
        setErrorReason(picked.reason);
        return;
      }
      const parsed = parseLayoutFile(picked.text);
      if (!parsed.ok) {
        setLoaded(null);
        setErrorReason(parsed.reason);
        return;
      }
      setErrorReason(null);
      setLoaded({ file: parsed.file, warnings: parsed.warnings });
    } finally {
      pickingRef.current = false;
    }
  }, []);

  const apply = useCallback(() => {
    if (applyingRef.current || !ready || !prepared) {
      return;
    }
    if (prepared.homeApps.length === 0 && prepared.workspaces.length === 0) {
      return;
    }
    applyingRef.current = true;
    importLayout(prepared);
    onApplied();
  }, [importLayout, onApplied, prepared, ready]);

  const preview = ready && loaded && prepared && summary ? { loaded, summary } : null;
  const footerLabel = preview
    ? currentHasContent
      ? 'Replace layout'
      : 'Import layout'
    : errorReason
      ? 'Choose another file'
      : 'Choose file';
  const footerAction = preview
    ? apply
    : () => {
        void chooseFile();
      };

  return (
    <Screen>
      <ScreenHeader
        title="Import layout"
        onBack={onBack}
        backAccessibilityLabel="Go back"
        actionLabel={preview ? 'Change file' : undefined}
        onAction={
          preview
            ? () => {
                void chooseFile();
              }
            : undefined
        }
        actionAccessibilityLabel="Choose another file"
      />

      <ThemedScrollView
        scrollbarInsetBottom={insets.bottom}
        contentContainerStyle={[styles.content, { paddingBottom: Spacing.four }]}>
        {!ready ? (
          <ThemedText type="small" themeColor="textSecondary">
            Checking your apps…
          </ThemedText>
        ) : preview ? (
          <LayoutImportPreview
            summary={preview.summary}
            warningsCount={preview.loaded.warnings.length}
            replacing={currentHasContent}
          />
        ) : errorReason ? (
          <ThemedText type="small" themeColor="textSecondary">
            {ERROR_MESSAGES[errorReason]}
          </ThemedText>
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            Choose a layout file shared with you. Apps that aren&apos;t installed here stay hidden
            until installed.
          </ThemedText>
        )}
      </ThemedScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.three }]}>
        <PrimaryButton label={footerLabel} onPress={footerAction} disabled={!ready} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.four,
    gap: Spacing.four,
  },
  footer: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
});
