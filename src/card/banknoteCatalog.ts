import { DEFAULT_BANKNOTE_TRANSFORM } from './handGeometryMath';

export type BanknoteDenominationId =
  | '1k'
  | '2k'
  | '5k'
  | '10k'
  | '50k'
  | '100k'
  | '200k'
  | '500k';

export interface BanknoteDenominationMeta {
  id: BanknoteDenominationId;
  valueVnd: number;
  label: string;
  materialKind: 'paper' | 'polymer';
  /** Cotton-paper notes (1K, 2K, 5K) feature a crisp white paper margin; polymer notes (10K–500K) are full-bleed */
  hasWhiteBorder: boolean;
  /** Official State Bank of Vietnam banknote width in millimeters */
  widthMm: number;
  /** Official State Bank of Vietnam banknote height in millimeters */
  heightMm: number;
}

/** Reference largest banknote (500,000 VND = 152 × 65 mm) mapped to DEFAULT_BANKNOTE_TRANSFORM */
export const REFERENCE_BANKNOTE_WIDTH_MM = 152;
export const REFERENCE_BANKNOTE_HEIGHT_MM = 65;

/**
 * Complete catalog of Vietnamese Dong banknotes with official State Bank of Vietnam (SBV)
 * physical millimeter dimensions, material type, and authentic border styling.
 */
export const BANKNOTE_CATALOG: Record<BanknoteDenominationId, BanknoteDenominationMeta> = {
  '1k': {
    id: '1k',
    valueVnd: 1_000,
    label: '1.000 VNĐ',
    materialKind: 'paper',
    hasWhiteBorder: true,
    widthMm: 134,
    heightMm: 65,
  },
  '2k': {
    id: '2k',
    valueVnd: 2_000,
    label: '2.000 VNĐ',
    materialKind: 'paper',
    hasWhiteBorder: true,
    widthMm: 134,
    heightMm: 65,
  },
  '5k': {
    id: '5k',
    valueVnd: 5_000,
    label: '5.000 VNĐ',
    materialKind: 'paper',
    hasWhiteBorder: true,
    widthMm: 134,
    heightMm: 64,
  },
  '10k': {
    id: '10k',
    valueVnd: 10_000,
    label: '10.000 VNĐ',
    materialKind: 'polymer',
    hasWhiteBorder: false,
    widthMm: 132,
    heightMm: 60,
  },
  '50k': {
    id: '50k',
    valueVnd: 50_000,
    label: '50.000 VNĐ',
    materialKind: 'polymer',
    hasWhiteBorder: false,
    widthMm: 140,
    heightMm: 65,
  },
  '100k': {
    id: '100k',
    valueVnd: 100_000,
    label: '100.000 VNĐ',
    materialKind: 'polymer',
    hasWhiteBorder: false,
    widthMm: 144,
    heightMm: 65,
  },
  '200k': {
    id: '200k',
    valueVnd: 200_000,
    label: '200.000 VNĐ',
    materialKind: 'polymer',
    hasWhiteBorder: false,
    widthMm: 148,
    heightMm: 65,
  },
  '500k': {
    id: '500k',
    valueVnd: 500_000,
    label: '500.000 VNĐ',
    materialKind: 'polymer',
    hasWhiteBorder: false,
    widthMm: 152,
    heightMm: 65,
  },
};

export const AVAILABLE_BANKNOTE_DENOMINATIONS: readonly BanknoteDenominationId[] = [
  '1k',
  '2k',
  '5k',
  '10k',
  '50k',
  '100k',
  '200k',
  '500k',
];

/**
 * Converts a denomination's official SBV millimeter dimensions into 3D scene world units,
 * keeping exact proportional scale anchored to 500,000 VND (152 × 65 mm -> 1.92 × 0.82).
 */
export function getBanknoteWorldSize(denomination: BanknoteDenominationId): {
  width: number;
  height: number;
} {
  const meta = BANKNOTE_CATALOG[denomination];
  return {
    width: DEFAULT_BANKNOTE_TRANSFORM.width * (meta.widthMm / REFERENCE_BANKNOTE_WIDTH_MM),
    height: DEFAULT_BANKNOTE_TRANSFORM.height * (meta.heightMm / REFERENCE_BANKNOTE_HEIGHT_MM),
  };
}

/** High-entropy random float in [0, 1) using Web Crypto when available */
export function defaultCryptoRng(): number {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    globalThis.crypto.getRandomValues(arr);
    return arr[0] / 0x100000000;
  }
  return Math.random();
}

/**
 * Unbiased Fisher-Yates shuffle-bag randomizer with boundary anti-repeat protection:
 * - Every denomination appears once in randomized order before any denomination repeats.
 * - Across deck reshuffles, the first note of the new cycle is never identical to the last shown note.
 */
export class BanknoteRandomizer<T extends string = BanknoteDenominationId> {
  private readonly pool: readonly T[];
  private readonly rng: () => number;
  private bag: T[] = [];
  private lastPicked: T | null = null;

  constructor(
    pool: readonly T[] = AVAILABLE_BANKNOTE_DENOMINATIONS as readonly T[],
    rng: () => number = defaultCryptoRng,
  ) {
    if (pool.length === 0) {
      throw new Error('BanknoteRandomizer requires at least one denomination.');
    }
    this.pool = [...pool];
    this.rng = rng;
  }

  private safeRand(): number {
    return Math.min(0.999999999999, Math.max(0, this.rng()));
  }

  private refillBag(): void {
    const nextBag = [...this.pool];
    // Fisher-Yates unbiased shuffle
    for (let i = nextBag.length - 1; i > 0; i--) {
      const j = Math.floor(this.safeRand() * (i + 1));
      const tmp = nextBag[i];
      nextBag[i] = nextBag[j];
      nextBag[j] = tmp;
    }

    // Prevent back-to-back repeat across cycle boundaries (next pop is from end of array)
    if (nextBag.length > 1 && this.lastPicked !== null && nextBag[nextBag.length - 1] === this.lastPicked) {
      const swapIdx = Math.floor(this.safeRand() * (nextBag.length - 1));
      const tmp = nextBag[nextBag.length - 1];
      nextBag[nextBag.length - 1] = nextBag[swapIdx];
      nextBag[swapIdx] = tmp;
    }

    this.bag = nextBag;
  }

  /** Marks an externally forced denomination (e.g. URL query param) so the next random roll differs */
  public markShown(value: T): void {
    this.lastPicked = value;
    const idx = this.bag.indexOf(value);
    if (idx !== -1) {
      this.bag.splice(idx, 1);
    }
  }

  public next(): T {
    if (this.bag.length === 0) {
      this.refillBag();
    }
    const picked = this.bag.pop()!;
    this.lastPicked = picked;
    return picked;
  }
}

/**
 * Uniformly picks one random banknote denomination from the provided pool.
 */
export function pickRandomDenomination<T extends string = BanknoteDenominationId>(
  available: readonly T[] = AVAILABLE_BANKNOTE_DENOMINATIONS as readonly T[],
  rng: () => number = defaultCryptoRng,
): T {
  if (available.length === 0) {
    throw new Error('Cannot pick a banknote denomination from an empty list.');
  }
  const r = Math.min(0.999999999999, Math.max(0, rng()));
  const index = Math.floor(r * available.length);
  return available[index];
}
