import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { LAYOUT_FILE_NAME, MAX_LAYOUT_FILE_BYTES } from '@/features/workspaces/layout-file';
import { pickLayoutText, shareLayoutText } from '@/features/workspaces/layout-file-access';

jest.mock('expo-file-system', () => {
  const File = jest.fn();
  (File as unknown as { pickFileAsync: jest.Mock }).pickFileAsync = jest.fn();
  return {
    Paths: { cache: 'file:///cache' },
    File,
  };
});

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));

const mockFile = File as unknown as jest.Mock & { pickFileAsync: jest.Mock };
const mockShareAvailable = jest.mocked(Sharing.isAvailableAsync);
const mockShareAsync = jest.mocked(Sharing.shareAsync);

function fileInstance(options: { exists?: boolean; size?: number; text?: string } = {}) {
  return {
    exists: options.exists ?? true,
    size: options.size ?? 10,
    uri: `file:///cache/${LAYOUT_FILE_NAME}`,
    create: jest.fn(),
    write: jest.fn(async () => {}),
    text: jest.fn(async () => options.text ?? '{}'),
  };
}

describe('layout file access', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFile.pickFileAsync.mockReset();
    mockShareAvailable.mockResolvedValue(true);
    mockShareAsync.mockResolvedValue(undefined);
  });

  it('returns canceled when the picker is dismissed', async () => {
    mockFile.pickFileAsync.mockResolvedValue({ canceled: true, result: null });

    await expect(pickLayoutText()).resolves.toEqual({ status: 'canceled' });
  });

  it('reads a selected file after checking existence and size', async () => {
    const pickedFile = fileInstance({ text: '{"ok":true}' });
    mockFile.pickFileAsync.mockResolvedValue({ canceled: false, result: pickedFile });

    await expect(pickLayoutText()).resolves.toEqual({
      status: 'picked',
      text: '{"ok":true}',
    });
    expect(pickedFile.text).toHaveBeenCalledTimes(1);
    expect(mockFile.pickFileAsync).toHaveBeenCalledWith({ mimeTypes: '*/*' });
  });

  it('rejects a missing, oversized, or unreadable file without reading contents', async () => {
    mockFile.pickFileAsync.mockResolvedValue({
      canceled: false,
      result: fileInstance({ exists: false }),
    });
    await expect(pickLayoutText()).resolves.toEqual({ status: 'error', reason: 'unreadable' });

    const oversized = fileInstance({ size: MAX_LAYOUT_FILE_BYTES + 1 });
    mockFile.pickFileAsync.mockResolvedValue({ canceled: false, result: oversized });
    await expect(pickLayoutText()).resolves.toEqual({ status: 'error', reason: 'too-large' });
    expect(oversized.text).not.toHaveBeenCalled();

    mockFile.pickFileAsync.mockRejectedValue(new Error('picker unavailable'));
    await expect(pickLayoutText()).resolves.toEqual({ status: 'error', reason: 'unreadable' });

    const unreadable = fileInstance();
    unreadable.text.mockRejectedValue(new Error('read failed'));
    mockFile.pickFileAsync.mockResolvedValue({ canceled: false, result: unreadable });
    await expect(pickLayoutText()).resolves.toEqual({ status: 'error', reason: 'unreadable' });
  });

  it('writes a fixed cache file and opens the share sheet', async () => {
    const writtenFile = fileInstance({ exists: false });
    mockFile.mockImplementation(() => writtenFile);

    await expect(shareLayoutText('{"a":1}')).resolves.toEqual({ ok: true });

    expect(mockFile).toHaveBeenCalledWith('file:///cache', LAYOUT_FILE_NAME);
    expect(writtenFile.create).toHaveBeenCalledWith({ intermediates: true, overwrite: true });
    expect(writtenFile.write).toHaveBeenCalledWith('{"a":1}');
    expect(mockShareAsync).toHaveBeenCalledWith(writtenFile.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Share layout',
      UTI: 'public.json',
    });
  });

  it('reuses an existing cache file and handles unavailable or failed sharing', async () => {
    const existing = fileInstance({ exists: true });
    mockFile.mockImplementation(() => existing);
    mockShareAvailable.mockResolvedValue(false);

    await expect(shareLayoutText('{}')).resolves.toEqual({
      ok: false,
      reason: 'unavailable',
    });
    expect(existing.create).not.toHaveBeenCalled();
    expect(mockShareAsync).not.toHaveBeenCalled();

    mockShareAvailable.mockResolvedValue(true);
    mockShareAsync.mockRejectedValue(new Error('share failed'));
    await expect(shareLayoutText('{}')).resolves.toEqual({ ok: false, reason: 'failed' });

    await expect(shareLayoutText('')).resolves.toEqual({ ok: false, reason: 'failed' });
  });

  it('maps a cache write failure to a failed share result', async () => {
    const failing = fileInstance();
    failing.write.mockRejectedValue(new Error('disk full'));
    mockFile.mockImplementation(() => failing);

    await expect(shareLayoutText('{}')).resolves.toEqual({ ok: false, reason: 'failed' });
    expect(mockShareAsync).not.toHaveBeenCalled();
  });
});
