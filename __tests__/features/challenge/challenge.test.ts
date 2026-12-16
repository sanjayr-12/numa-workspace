import {
  generateAddition,
  generateChallenge,
  generateMultiplication,
  isCorrectAnswer,
  promptFor,
  type Challenge,
} from '@/features/challenge/challenge';

describe('challenge generators', () => {
  it('keeps multiplication operands in the single-digit range', () => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const challenge = generateMultiplication();

      expect(challenge.operator).toBe('×');
      expect(challenge.left).toBeGreaterThanOrEqual(2);
      expect(challenge.left).toBeLessThanOrEqual(9);
      expect(challenge.right).toBeGreaterThanOrEqual(2);
      expect(challenge.right).toBeLessThanOrEqual(9);
      expect(challenge.answer).toBe(challenge.left * challenge.right);
      expect(challenge.id.length).toBeGreaterThan(0);
    }
  });

  it('keeps addition operands in the double-digit range', () => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const challenge = generateAddition();

      expect(challenge.operator).toBe('+');
      expect(challenge.left).toBeGreaterThanOrEqual(10);
      expect(challenge.left).toBeLessThanOrEqual(99);
      expect(challenge.right).toBeGreaterThanOrEqual(10);
      expect(challenge.right).toBeLessThanOrEqual(99);
      expect(challenge.answer).toBe(challenge.left + challenge.right);
      expect(challenge.id.length).toBeGreaterThan(0);
    }
  });

  it('generates a valid challenge from the registered generators', () => {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const challenge = generateChallenge();
      const expected =
        challenge.operator === '+'
          ? challenge.left + challenge.right
          : challenge.left * challenge.right;

      expect(challenge.answer).toBe(expected);
      expect(challenge.id.length).toBeGreaterThan(0);
    }
  });
});

describe('challenge helpers', () => {
  const challenge: Challenge = {
    id: 'test',
    operator: '+',
    left: 12,
    right: 30,
    answer: 42,
  };

  it('formats the prompt', () => {
    expect(promptFor(challenge)).toBe('12 + 30');
  });

  it.each([
    ['42', true],
    [' 42 ', true],
    ['43', false],
    ['', false],
    ['42.0', false],
    ['-42', false],
    ['forty-two', false],
  ])('validates %j as %s', (input, expected) => {
    expect(isCorrectAnswer(challenge, input)).toBe(expected);
  });
});
