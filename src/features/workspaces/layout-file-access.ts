import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { LAYOUT_FILE_NAME, MAX_LAYOUT_FILE_BYTES } from './layout-file';

export type LayoutPickResult =
  | { status: 'picked'; text: string }
  | { status: 'canceled' }
  | { status: 'error'; reason: 'too-large' | 'unreadable' };

export type LayoutShareResult = { ok: true } | { ok: false; reason: 'unavailable' | 'failed' };

export async function pickLayoutText(): Promise<LayoutPickResult> {
  try {
    const picked = await File.pickFileAsync({ mimeTypes: '*/*' });
    if (picked.canceled || !picked.result) {
      return { status: 'canceled' };
    }
    const file = picked.result;
    if (!file.exists) {
      return { status: 'error', reason: 'unreadable' };
    }
    if (file.size > MAX_LAYOUT_FILE_BYTES) {
      return { status: 'error', reason: 'too-large' };
    }
    const text = await file.text();
    return { status: 'picked', text };
  } catch {
    return { status: 'error', reason: 'unreadable' };
  }
}

export async function shareLayoutText(json: string): Promise<LayoutShareResult> {
  try {
    if (!json || json.length > MAX_LAYOUT_FILE_BYTES) {
      return { ok: false, reason: 'failed' };
    }
    const file = new File(Paths.cache, LAYOUT_FILE_NAME);
    if (!file.exists) {
      file.create({ intermediates: true, overwrite: true });
    }
    await file.write(json);
    if (!(await Sharing.isAvailableAsync())) {
      return { ok: false, reason: 'unavailable' };
    }
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Share layout',
      UTI: 'public.json',
    });
    return { ok: true };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}
