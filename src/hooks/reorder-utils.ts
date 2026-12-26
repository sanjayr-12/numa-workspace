export function moveId(order: string[], id: string, to: number): string[] {
  'worklet';
  const from = order.indexOf(id);
  if (from === -1 || from === to) {
    return order;
  }
  const next = order.slice();
  next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
}

export function clampNumber(value: number, min: number, max: number): number {
  'worklet';
  return Math.min(max, Math.max(min, value));
}

export function clampDragOffset(
  startIndex: number,
  translationY: number,
  scrollDelta: number,
  rowHeight: number,
  count: number
): number {
  'worklet';
  const min = startIndex > 0 ? -startIndex * rowHeight : 0;
  const max = (count - 1 - startIndex) * rowHeight;
  return clampNumber(translationY + scrollDelta, min, max);
}

export function dragTargetIndex(
  startY: number,
  dragOffsetY: number,
  rowHeight: number,
  count: number
): number {
  'worklet';
  return clampNumber(Math.round((startY + dragOffsetY) / rowHeight), 0, count - 1);
}
