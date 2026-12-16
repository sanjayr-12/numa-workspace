import { fetchLatestRelease, isNewerVersion } from '@/features/updates/github-release';

describe('isNewerVersion', () => {
  it.each([
    ['1.2.3', '1.2.2', true],
    ['1.3.0', '1.2.9', true],
    ['2.0.0', '1.99.99', true],
    ['1.10.0', '1.9.9', true],
    ['v1.2.4', '1.2.3', true],
    ['1.2.3', '1.2.3', false],
    ['1.2.2', '1.2.3', false],
    ['1.2', '1.1.9', false],
    ['not-a-version', '1.0.0', false],
  ])('compares %s against %s -> %s', (candidate, current, expected) => {
    expect(isNewerVersion(candidate, current)).toBe(expected);
  });
});

describe('fetchLatestRelease', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  function response(body: unknown, ok = true): Awaited<ReturnType<typeof fetch>> {
    return { ok, json: async () => body } as unknown as Awaited<ReturnType<typeof fetch>>;
  }

  it('returns the version and matching APK asset URL', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      response({
        tag_name: 'v1.2.3',
        html_url: 'https://example.test/releases/v1.2.3',
        assets: [
          { name: 'notes.txt', browser_download_url: 'https://example.test/notes.txt' },
          { name: 'numa-space-1.2.3.apk', browser_download_url: 'https://example.test/app.apk' },
        ],
      })
    );

    await expect(fetchLatestRelease()).resolves.toEqual({
      version: '1.2.3',
      apkUrl: 'https://example.test/app.apk',
      releaseUrl: 'https://example.test/releases/v1.2.3',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/releases/latest'),
      expect.objectContaining({ headers: expect.any(Object) })
    );
  });

  it('returns null for an APK-less release but still builds a fallback release URL', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(response({ tag_name: 'v1.2.3' }));

    await expect(fetchLatestRelease()).resolves.toEqual({
      version: '1.2.3',
      apkUrl: null,
      releaseUrl: 'https://github.com/sanjayr-12/numa-workspace/releases/tag/v1.2.3',
    });
  });

  it('returns null when the response is not ok or the request throws', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(response({}, false));
    await expect(fetchLatestRelease()).resolves.toBeNull();

    jest.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('offline'));
    await expect(fetchLatestRelease()).resolves.toBeNull();
  });
});
