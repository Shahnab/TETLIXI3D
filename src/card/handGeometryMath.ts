/**
 * Pure mathematical helpers for the 3D banknote surface contour and anatomical hand-to-note
 * clearance verification (kept Three.js-free so Node unit tests verify exact grip & zero clipping).
 */

export interface BanknoteTransform {
  width: number;
  height: number;
  pivotX: number;
  pivotY: number;
  pivotZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
}

export const DEFAULT_BANKNOTE_TRANSFORM: BanknoteTransform = {
  width: 1.92,
  height: 0.82,
  pivotX: 0.34,
  pivotY: 0.02,
  pivotZ: 0.014,
  rotX: -0.02,
  rotY: -0.06,
  rotZ: 0.075,
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates the local Z displacement of the curved polymer 500,000 VND banknote
 * in banknote-local coordinates where x spans [-0.14, width - 0.14] and y spans [-height/2 + 0.02, height/2 + 0.02].
 * Near the left pinch grip zone (nx < 0.18), the note stays gently flat & taut between thumb and index/middle pads,
 * then gracefully arches outward (+Z) toward the viewer as it is offered!
 */
export function evalBanknoteLocalZ(
  localX: number,
  localY: number,
  width = DEFAULT_BANKNOTE_TRANSFORM.width,
  height = DEFAULT_BANKNOTE_TRANSFORM.height,
): number {
  const nx = clamp01((localX + 0.14) / width);
  const ny = (localY - 0.02) / (height * 0.5);

  const archStart = smoothstep(0.14, 0.94, nx);
  // Subtle taut vertical stiffness near grip (tiny camber so bottom edge never bends backward into curled fingers!)
  const verticalCamber = -0.012 * (ny * ny) * (0.25 + 0.75 * (1 - archStart));
  const forwardOfferArch = 0.20 * Math.sin(archStart * Math.PI * 0.70) - 0.032 * Math.pow(archStart, 2.2);
  const gentleCornerFlutter = 0.032 * Math.pow(archStart, 2.0) * ny;

  return verticalCamber + forwardOfferArch + gentleCornerFlutter;
}

/**
 * Transforms a point from banknote-local space into hand-root space using XYZ Euler rotation
 * (matching Three.js Object3D default 'XYZ' rotation order).
 */
export function banknoteLocalToHandRoot(
  lx: number,
  ly: number,
  lz: number,
  t: BanknoteTransform = DEFAULT_BANKNOTE_TRANSFORM,
): { x: number; y: number; z: number } {
  // Rx
  const cx = Math.cos(t.rotX);
  const sx = Math.sin(t.rotX);
  const y1 = ly * cx - lz * sx;
  const z1 = ly * sx + lz * cx;
  const x1 = lx;

  // Ry
  const cy = Math.cos(t.rotY);
  const sy = Math.sin(t.rotY);
  const x2 = x1 * cy + z1 * sy;
  const z2 = -x1 * sy + z1 * cy;
  const y2 = y1;

  // Rz
  const cz = Math.cos(t.rotZ);
  const sz = Math.sin(t.rotZ);
  const x3 = x2 * cz - y2 * sz;
  const y3 = x2 * sz + y2 * cz;
  const z3 = z2;

  return {
    x: x3 + t.pivotX,
    y: y3 + t.pivotY,
    z: z3 + t.pivotZ,
  };
}

/**
 * Approximate inverse lookup: given (hx, hy) in hand-root space inside the banknote's XY footprint,
 * returns the Z coordinate of the banknote centerline surface in hand-root space.
 */
export function evalBanknoteSurfaceZInHandRoot(
  hx: number,
  hy: number,
  t: BanknoteTransform = DEFAULT_BANKNOTE_TRANSFORM,
): { insideNote: boolean; surfaceZ: number; nx: number; ny: number } {
  // Inverse translate & inverse Z-rotation for planar footprint lookup
  const dx = hx - t.pivotX;
  const dy = hy - t.pivotY;
  const cz = Math.cos(-t.rotZ);
  const sz = Math.sin(-t.rotZ);
  const lx = dx * cz - dy * sz;
  const ly = dx * sz + dy * cz;

  const nx = (lx + 0.14) / t.width;
  const ny = (ly - 0.02) / (t.height * 0.5);
  const insideNote = nx >= -0.01 && nx <= 1.01 && ny >= -1.02 && ny <= 1.02;

  const localZ = evalBanknoteLocalZ(lx, ly, t.width, t.height);
  const world = banknoteLocalToHandRoot(lx, ly, localZ, t);
  return { insideNote, surfaceZ: world.z, nx, ny };
}

export interface FingerSpec {
  id: 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';
  side: 'front' | 'back';
  points: ReadonlyArray<{ x: number; y: number; z: number }>;
  baseRadius: number;
  tipRadius: number;
  /** Approximate dorsal (nail-facing) direction vector in hand-root space */
  dorsalHint: { x: number; y: number; z: number };
}

/**
 * Anatomically proportioned feminine right hand naturally pinching & offering the 500,000 VND note:
 * - Thumb emerges directly from the radial wrist/thenar ridge as the hand's upper contour (no mitten hump above it!)
 *   and gently pinches the left margin of the bill with its fleshy distal pad and natural upward-angled thumbnail
 * - Index & middle fingers oppose softly behind the note, cradling it directly behind the thumb
 * - Ring & pinky curl gracefully toward the lower palm, strictly behind the banknote plane
 */
export const HAND_FINGER_SPECS: readonly FingerSpec[] = [
  {
    id: 'thumb',
    side: 'front',
    points: [
      { x: -0.02, y: 0.002, z: -0.014 },
      { x: 0.11, y: 0.044, z: 0.032 },
      { x: 0.23, y: 0.068, z: 0.056 },
      { x: 0.32, y: 0.058, z: 0.052 },
    ],
    baseRadius: 0.060,
    tipRadius: 0.036,
    // Natural right-hand pinch orientation: thumbnail faces primarily upward (+Y) and gently toward viewer (+Z)
    dorsalHint: { x: -0.14, y: 0.84, z: 0.52 },
  },
  {
    id: 'index',
    side: 'back',
    points: [
      { x: 0.19, y: 0.056, z: -0.048 },
      { x: 0.34, y: 0.064, z: -0.044 },
      { x: 0.46, y: 0.056, z: -0.030 },
      { x: 0.55, y: 0.042, z: -0.019 },
    ],
    baseRadius: 0.045,
    tipRadius: 0.031,
    dorsalHint: { x: 0.0, y: 0.16, z: -0.98 },
  },
  {
    id: 'middle',
    side: 'back',
    points: [
      { x: 0.21, y: -0.012, z: -0.054 },
      { x: 0.36, y: -0.018, z: -0.052 },
      { x: 0.49, y: -0.032, z: -0.038 },
      { x: 0.58, y: -0.048, z: -0.025 },
    ],
    baseRadius: 0.045,
    tipRadius: 0.031,
    dorsalHint: { x: 0.0, y: 0.0, z: -1.0 },
  },
  {
    id: 'ring',
    side: 'back',
    points: [
      { x: 0.19, y: -0.076, z: -0.058 },
      { x: 0.32, y: -0.102, z: -0.072 },
      { x: 0.37, y: -0.144, z: -0.070 },
      { x: 0.29, y: -0.164, z: -0.060 },
    ],
    baseRadius: 0.042,
    tipRadius: 0.029,
    dorsalHint: { x: 0.15, y: -0.25, z: -0.95 },
  },
  {
    id: 'pinky',
    side: 'back',
    points: [
      { x: 0.16, y: -0.134, z: -0.056 },
      { x: 0.26, y: -0.162, z: -0.070 },
      { x: 0.29, y: -0.198, z: -0.066 },
      { x: 0.22, y: -0.212, z: -0.056 },
    ],
    baseRadius: 0.036,
    tipRadius: 0.025,
    dorsalHint: { x: 0.18, y: -0.32, z: -0.93 },
  },
];

