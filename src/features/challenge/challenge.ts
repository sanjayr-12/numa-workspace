/**
 * A gate question shown before the user leaves the workspace for the full app list.
 *
 * Challenges are generated rather than authored so the answer can never be memorised, and the
 * shape is intentionally generic: adding a new puzzle type means adding one entry to
 * `CHALLENGE_GENERATORS`, not touching the screen.
 */
export type ArithmeticOperator = '+' | '×';

export type Challenge = {
  id: string;
  operator: ArithmeticOperator;
  left: number;
  right: number;
  answer: number;
};

export type ChallengeGenerator = () => Challenge;

const MIN_SINGLE_DIGIT = 2;
const MAX_SINGLE_DIGIT = 9;
const MIN_DOUBLE_DIGIT = 10;
const MAX_DOUBLE_DIGIT = 99;

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Multiplication of two single-digit numbers, kept above 1×1 so the gate is not trivial. */
export function generateMultiplication(): Challenge {
  const left = randomInt(MIN_SINGLE_DIGIT, MAX_SINGLE_DIGIT);
  const right = randomInt(MIN_SINGLE_DIGIT, MAX_SINGLE_DIGIT);
  return { id: createId(), operator: '×', left, right, answer: left * right };
}

export function generateAddition(): Challenge {
  const left = randomInt(MIN_DOUBLE_DIGIT, MAX_DOUBLE_DIGIT);
  const right = randomInt(MIN_DOUBLE_DIGIT, MAX_DOUBLE_DIGIT);
  return { id: createId(), operator: '+', left, right, answer: left + right };
}

const CHALLENGE_GENERATORS: readonly ChallengeGenerator[] = [
  generateMultiplication,
  generateAddition,
];

export function generateChallenge(previous?: Challenge): Challenge {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const generator = CHALLENGE_GENERATORS[randomInt(0, CHALLENGE_GENERATORS.length - 1)];
    const candidate = generator();
    if (
      !previous ||
      candidate.operator !== previous.operator ||
      candidate.left !== previous.left ||
      candidate.right !== previous.right
    ) {
      return candidate;
    }
  }
  return CHALLENGE_GENERATORS[0]();
}

export function promptFor(challenge: Challenge): string {
  return `${challenge.left} ${challenge.operator} ${challenge.right}`;
}

export function isCorrectAnswer(challenge: Challenge, input: string): boolean {
  const trimmed = input.trim();
  if (!/^\d+$/.test(trimmed)) {
    return false;
  }
  return Number.parseInt(trimmed, 10) === challenge.answer;
}
