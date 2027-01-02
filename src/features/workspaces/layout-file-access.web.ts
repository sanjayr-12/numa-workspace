import { LAYOUT_FILE_NAME, MAX_LAYOUT_FILE_BYTES } from './layout-file';

export type LayoutPickResult =
  | { status: 'picked'; text: string }
  | { status: 'canceled' }
  | { status: 'error'; reason: 'too-large' | 'unreadable' };

export type LayoutShareResult = { ok: true } | { ok: false; reason: 'unavailable' | 'failed' };

export function pickLayoutText(): Promise<LayoutPickResult> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json,text/plain';
    let settled = false;

    const finish = (result: LayoutPickResult) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('focus', handleFocus);
      resolve(result);
    };

    const handleFocus = () => {
      window.setTimeout(() => {
        if (!input.files || input.files.length === 0) {
          finish({ status: 'canceled' });
        }
      }, 300);
    };

    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) {
        finish({ status: 'canceled' });
        return;
      }
      if (file.size > MAX_LAYOUT_FILE_BYTES) {
        finish({ status: 'error', reason: 'too-large' });
        return;
      }
      file
        .text()
        .then((text) => finish({ status: 'picked', text }))
        .catch(() => finish({ status: 'error', reason: 'unreadable' }));
    });
    input.addEventListener('cancel', () => finish({ status: 'canceled' }));
    window.addEventListener('focus', handleFocus, { once: true });
    input.click();
  });
}

export async function shareLayoutText(json: string): Promise<LayoutShareResult> {
  try {
    if (!json || json.length > MAX_LAYOUT_FILE_BYTES) {
      return { ok: false, reason: 'failed' };
    }
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = LAYOUT_FILE_NAME;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}
