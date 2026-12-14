export type SortOrder = 'custom' | 'az' | 'za' | 'recent';

export type SortOption = {
  id: SortOrder;
  label: string;
  description: string;
};

export const DEFAULT_SORT_ORDER: SortOrder = 'custom';

export const SORT_OPTIONS: readonly SortOption[] = [
  { id: 'custom', label: 'Custom', description: 'Long press and drag apps to arrange' },
  { id: 'az', label: 'A to Z', description: 'Alphabetical by app name' },
  { id: 'za', label: 'Z to A', description: 'Reverse alphabetical' },
  { id: 'recent', label: 'Recently added', description: 'Newest added apps first' },
];

export function isSortOrder(value: unknown): value is SortOrder {
  return value === 'custom' || value === 'az' || value === 'za' || value === 'recent';
}

export function sortPackages(
  appPackages: readonly string[],
  sortOrder: SortOrder,
  getLabel: (packageName: string) => string
): string[] {
  if (sortOrder === 'custom') {
    return [...appPackages];
  }
  if (sortOrder === 'recent') {
    return [...appPackages].reverse();
  }
  const direction = sortOrder === 'az' ? 1 : -1;
  return [...appPackages].sort(
    (a, b) => direction * NAME_COLLATOR.compare(getLabel(a), getLabel(b))
  );
}

const NAME_COLLATOR = new Intl.Collator(undefined, { sensitivity: 'base' });
