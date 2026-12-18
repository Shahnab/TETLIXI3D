import { ArmRig } from './kinematics';

export interface NormalizedRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CustomCharacterConfig {
  id: string;
  /** Compact normalized match keys (lowercase, accent-free, alphanumeric only) */
  matchKeys: readonly string[];
  /** Static asset path relative to public/ (e.g. 'assets/chef_pilah_5672bf76.webp') */
  assetPath: string;
  /** Optional normalized (0..1) source crop framing the character's interior-left card cleanly */
  crop?: NormalizedRect;
  /** Optional manual override for the flat sleeve heal patch (auto-detected from painted arm if omitted) */
  healRect?: NormalizedRect;
  /** Optional manual override for the 3D shoulder socket & sleeve thickness (auto-detected if omitted) */
  armRig?: Partial<ArmRig>;
}

/**
 * Registry of custom character faces triggered by matching sender names (?n=... or footer input).
 * Adding a new character (e.g. Thi Thi, Thanh Thao, Sonia) only requires adding one entry here—
 * the 3D shoulder socket, sleeve fabric texture, and flat-sleeve heal automatically match each image!
 */
export const CUSTOM_CHARACTERS: readonly CustomCharacterConfig[] = [
  {
    id: 'chef-pilah',
    matchKeys: ['chefpilah'],
    assetPath: 'assets/chef_pilah_5672bf76.webp',
    // Clean full-bleed card edges (zero cream photo margin, full bunting flags & shoes preserved)
    crop: { x: 0.24, y: 0.373, w: 0.275, h: 0.495 },
  },
  {
    id: 'thi-thi',
    matchKeys: ['thithi'],
    assetPath: 'assets/THI_THI_ab735cbb.webp',
    crop: { x: 0.24, y: 0.373, w: 0.275, h: 0.495 },
  },
  {
    id: 'sonia',
    matchKeys: ['sonia'],
    assetPath: 'assets/Sonia_d1863606.webp',
    crop: { x: 0.24, y: 0.373, w: 0.275, h: 0.495 },
  },
  {
    id: 'thanh-thao',
    matchKeys: ['thanhthao'],
    assetPath: 'assets/Thanh_Thao_b95cadae.webp',
    crop: { x: 0.24, y: 0.373, w: 0.275, h: 0.495 },
  },
];

/** Normalizes any sender name into a case-insensitive, diacritic-free, punctuation-free key */
export function normalizeCharacterKey(rawName: string | null | undefined): string {
  if (!rawName) return '';
  return rawName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Resolves a custom character artwork config for the given sender name,
 * or returns null to use the default Tết character (e.g. for SHAHNAB and general users).
 */
export function resolveCustomCharacterForName(
  rawName: string | null | undefined,
): CustomCharacterConfig | null {
  const key = normalizeCharacterKey(rawName);
  if (!key) return null;
  return CUSTOM_CHARACTERS.find((entry) => entry.matchKeys.includes(key)) ?? null;
}
