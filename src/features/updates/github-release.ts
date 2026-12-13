const RELEASE_URL = 'https://api.github.com/repos/sanjayr-12/numa-workspace/releases/latest';

type GitHubReleaseAsset = {
  name?: string;
  browser_download_url?: string;
};

type GitHubRelease = {
  tag_name?: string;
  html_url?: string;
  assets?: GitHubReleaseAsset[];
};

export type LatestRelease = {
  version: string;
  apkUrl: string | null;
  releaseUrl: string;
};

function parseVersion(value: string): number[] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(value.trim());
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

export function isNewerVersion(candidate: string, current: string): boolean {
  const next = parseVersion(candidate);
  const running = parseVersion(current);
  if (!next || !running) {
    return false;
  }
  for (let index = 0; index < next.length; index += 1) {
    if (next[index] !== running[index]) {
      return next[index] > running[index];
    }
  }
  return false;
}

export async function fetchLatestRelease(signal?: AbortSignal): Promise<LatestRelease | null> {
  try {
    const response = await fetch(RELEASE_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      signal,
    });
    if (!response.ok) {
      return null;
    }
    const release = (await response.json()) as GitHubRelease;
    const version = release.tag_name?.replace(/^v/, '');
    if (!version) {
      return null;
    }
    const apk = release.assets?.find((asset) => asset.name?.endsWith('.apk'));
    return {
      version,
      apkUrl: apk?.browser_download_url ?? null,
      releaseUrl:
        release.html_url ?? `https://github.com/sanjayr-12/numa-workspace/releases/tag/v${version}`,
    };
  } catch {
    return null;
  }
}
