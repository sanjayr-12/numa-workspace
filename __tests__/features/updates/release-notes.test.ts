import { RELEASE_NOTES } from '@/constants/release-notes.generated';
import { getReleaseNotes } from '@/features/updates/release-notes';

describe('getReleaseNotes', () => {
  it('returns the bundled release note for the requested version only', () => {
    const note = getReleaseNotes('1.14.1');

    expect(note).not.toBeNull();
    expect(note?.version).toBe('1.14.1');
    expect(note?.date).toBe('2026-12-20');
    expect(note?.sections).toEqual([
      {
        title: 'Fixed',
        items: [
          "Keep Android conversation bubbles visible over Home while preserving the launcher's status-bar-free look.",
        ],
      },
    ]);
  });

  it('normalizes a leading v and returns null for unknown or blank versions', () => {
    expect(getReleaseNotes('v1.14.1')?.version).toBe('1.14.1');
    expect(getReleaseNotes('9.9.9')).toBeNull();
    expect(getReleaseNotes('')).toBeNull();
    expect(getReleaseNotes('Unknown')).toBeNull();
  });

  it('bundles non-empty sections and items for every release note', () => {
    expect(RELEASE_NOTES.length).toBeGreaterThan(0);
    for (const note of RELEASE_NOTES) {
      expect(note.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(note.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(note.sections.length).toBeGreaterThan(0);
      for (const section of note.sections) {
        expect(section.title.length).toBeGreaterThan(0);
        expect(section.items.length).toBeGreaterThan(0);
      }
    }
  });
});
