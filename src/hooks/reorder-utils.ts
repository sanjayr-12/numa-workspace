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
