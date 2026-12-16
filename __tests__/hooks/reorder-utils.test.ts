import { clampNumber, moveId } from '@/hooks/reorder-utils';

describe('moveId', () => {
  it('moves an id to an earlier position', () => {
    expect(moveId(['a', 'b', 'c'], 'c', 0)).toEqual(['c', 'a', 'b']);
  });

  it('moves an id to a later position', () => {
    expect(moveId(['a', 'b', 'c'], 'a', 2)).toEqual(['b', 'c', 'a']);
  });

  it('returns the original array for same-position and unknown-id operations', () => {
    const order = ['a', 'b', 'c'];

    expect(moveId(order, 'b', 1)).toBe(order);
    expect(moveId(order, 'missing', 0)).toBe(order);
  });

  it('does not mutate the input', () => {
    const order = ['a', 'b', 'c'];

    expect(moveId(order, 'c', 0)).not.toBe(order);
    expect(order).toEqual(['a', 'b', 'c']);
  });
});

describe('clampNumber', () => {
  it('clamps to the provided bounds', () => {
    expect(clampNumber(-1, 0, 10)).toBe(0);
    expect(clampNumber(0, 0, 10)).toBe(0);
    expect(clampNumber(5, 0, 10)).toBe(5);
    expect(clampNumber(10, 0, 10)).toBe(10);
    expect(clampNumber(11, 0, 10)).toBe(10);
  });
});
