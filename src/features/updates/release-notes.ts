import { RELEASE_NOTES } from '@/constants/release-notes.generated';
import type { ReleaseNote } from '@/constants/release-notes';

export function getReleaseNotes(version: string): ReleaseNote | null {
  const normalized = version.trim().replace(/^v(?=\d)/i, '');
  if (!normalized) {
    return null;
  }
  return RELEASE_NOTES.find((note) => note.version === normalized) ?? null;
}
