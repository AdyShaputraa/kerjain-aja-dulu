const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
const BASE = ALPHABET.length;
const REBALANCE_WIDTH = 12;
const REBALANCE_STEP = 36n ** 6n;

/**
 * Raised when two adjacent positions leave no lexicographic room for a new
 * position. Callers should rebalance the affected collection and retry.
 */
export class PositionExhaustedError extends Error {
  constructor() {
    super("No fractional position is available between the given bounds.");
    this.name = "PositionExhaustedError";
  }
}

function digitAt(value: string, index: number): number {
  return ALPHABET.indexOf(value[index] ?? "");
}

function validatePosition(value: string): void {
  if (value.length === 0 || /[^0-9a-z]/.test(value)) {
    throw new TypeError(`Invalid fractional position: ${value}`);
  }
}

/**
 * Returns a position strictly between `before` and `after` in lexicographic
 * order. Bounds are exclusive and may be null to represent the edges of the
 * collection.
 *
 * Positions use a lowercase base36 alphabet so PostgreSQL's default collation
 * orders them identically to JavaScript string comparison.
 */
export function positionBetween(before: string | null, after: string | null): string {
  if (before !== null) {
    validatePosition(before);
  }

  if (after !== null) {
    validatePosition(after);
  }

  if (before !== null && after !== null && before >= after) {
    throw new RangeError(`Invalid position bounds: ${before} >= ${after}`);
  }

  const lower = before ?? "";
  let upper = after;
  let prefix = "";
  let index = 0;

  while (true) {
    if (upper !== null && index >= upper.length) {
      throw new PositionExhaustedError();
    }

    const lowerDigit = index < lower.length ? digitAt(lower, index) : 0;
    const upperDigit = upper === null ? BASE : digitAt(upper, index);

    if (upperDigit - lowerDigit > 1) {
      return prefix + ALPHABET[(lowerDigit + upperDigit) >> 1];
    }

    if (index < lower.length) {
      prefix += lower[index];
      index += 1;

      // Once the lower bound diverges below the upper bound, every extension
      // of this prefix is still below the upper bound.
      if (upper !== null && lowerDigit < upperDigit) {
        upper = null;
      }

      continue;
    }

    if (upperDigit === 0) {
      prefix += ALPHABET[0];
      index += 1;
      continue;
    }

    return prefix + ALPHABET[0];
  }
}

/**
 * Builds evenly spaced, fixed-width positions for an entire collection.
 * Used when repeated inserts exhaust the space between two neighbours.
 */
export function rebalancedPosition(index: number): string {
  if (!Number.isInteger(index) || index < 0) {
    throw new RangeError("Rebalanced position index must be a non-negative integer.");
  }

  const value = (BigInt(index) + 1n) * REBALANCE_STEP + REBALANCE_STEP / 2n;

  return value.toString(36).padStart(REBALANCE_WIDTH, "0");
}

export const INITIAL_POSITION = positionBetween(null, null);
