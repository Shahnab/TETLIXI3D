export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type CameraPresetId = 'front' | 'popout' | 'banknote' | 'back';

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: Vec3;
  target: Vec3;
}

export const CARD_WIDTH = 2.15;
export const CARD_HEIGHT = 3.85;
export const CARD_THICKNESS = 0.036;

// Exact vertical midpoint of the girl's pink Áo Dài shoulder-to-underarm socket (top +0.289, armpit -0.173 -> +0.058)
export const ARM_Y = 0.058;
// Distance from center spine (x=0) seated precisely inside the girl's right Áo Dài shoulder joint
export const SHOULDER_LOCAL_X = 0.70;
// Default 3D vertical half-height of the tubular Áo Dài sleeve at the shoulder joint
export const SHOULDER_RADIUS_Y = 0.232;

export interface ArmRig {
  /** World-space Y center of the character's shoulder socket on the card */
  armY: number;
  /** Distance from the center spine (x = 0) into the character's right shoulder seam */
  shoulderLocalX: number;
  /** Vertical half-height of the 3D tubular sleeve where it meets the shoulder */
  shoulderRadiusY: number;
}

export const DEFAULT_ARM_RIG: ArmRig = {
  armY: ARM_Y,
  shoulderLocalX: SHOULDER_LOCAL_X,
  shoulderRadiusY: SHOULDER_RADIUS_Y,
};

// Maximum opening angle (~168 deg so the opened card has realistic V-depth and catches studio light)
export const MAX_OPEN_ANGLE = Math.PI * 0.935;

export interface CardKinematics {
  /** Normalized 0..1 open state */
  openProgress: number;
  /** Hinge rotation in radians (0 = closed, -MAX_OPEN_ANGLE = open to the left) */
  coverRotationY: number;
  /** Horizontal centering offset so closed and open card both stay centered on screen */
  cardCenterOffsetX: number;
  /** Visibility factor 0..1 for the internal pop-up arm/hand/banknote assembly */
  popVisibility: number;
  /** Smooth spring-like pop extension factor 0..1 */
  popFactor: number;
  /** Shoulder anchor in card-root space */
  shoulderPos: Vec3;
  /** Wrist/hand anchor in card-root space (pops boldly outward in +Z toward viewer!) */
  handPos: Vec3;
  /** Hand orientation in radians to feel like offering the 500K note toward the user */
  handRotation: Vec3;
  /** Hand uniform scale (smooth emergence from tucked interior to proud full offer) */
  handScale: number;
  /** Control points for the arched 3D tubular sleeve connecting shoulder -> wrist */
  sleeveControl1: Vec3;
  sleeveControl2: Vec3;
  /** Extra flourish extension & unfurl pitch for the 500,000 VND banknote inside the hand */
  banknotePopOffsetY: number;
  banknoteOfferPitch: number;
  /** Dynamic cover edge flex (subtle realistic cardstock bend while swinging) */
  coverFlexAmount: number;
}

export function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Smooth spring-like overshoot curve for the celebratory hand pop-out */
export function easeOutBack(t: number, overshoot = 1.25): number {
  const c = clamp01(t);
  const c1 = overshoot;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

/** Frame-rate independent exponential damping */
export function dampValue(current: number, target: number, lambda: number, dt: number): number {
  const clampedDt = Math.max(0, Math.min(dt, 0.1));
  return current + (target - current) * (1 - Math.exp(-lambda * clampedDt));
}

/**
 * Computes the complete physical 3D state of the Vietnamese Tết pop-up card
 * given openProgress in [0, 1], optional angular velocity for paper flex,
 * optional subtle offer-pulse phase in radians, and optional per-character arm rig.
 */
export function computeCardKinematics(
  rawOpenProgress: number,
  openVelocity = 0,
  offerPulse = 0,
  armRig: ArmRig = DEFAULT_ARM_RIG,
): CardKinematics {
  const openProgress = clamp01(rawOpenProgress);
  const easedOpen = smoothstep(0, 1, openProgress);
  const activeArmY = armRig.armY;
  const activeShoulderX = armRig.shoulderLocalX;

  // Left cover swings around Y-axis at x = 0 from 0 to -MAX_OPEN_ANGLE
  const openAngle = easedOpen * MAX_OPEN_ANGLE;
  const coverRotationY = openAngle === 0 ? 0 : -openAngle;

  // Keep card visually centered whether closed (width = W) or open (width = 2W)
  const cardCenterOffsetX = -CARD_WIDTH * 0.5 * (1 - easedOpen);

  // Exact world position of character's shoulder flush on the interior left face (z = 0.002 inside coverPivot)
  const cosA = Math.cos(coverRotationY);
  const sinA = Math.sin(coverRotationY);
  const shoulderLocalZ = -0.003;
  const shoulderX = activeShoulderX * cosA + shoulderLocalZ * sinA;
  const shoulderZ = -activeShoulderX * sinA + shoulderLocalZ * cosA + CARD_THICKNESS * 0.5;

  // Pop-up assembly stays strictly hidden until the front cover has swung past ~42 degrees (openProgress >= 0.26)
  // so opening OR closing the card NEVER allows the hand, sleeve, or 500K note to poke through the front cover!
  const popVisibility = smoothstep(0.26, 0.38, openProgress);

  // Hand & arm emerge smoothly ONLY after the cover has cleared the right panel (0.28..0.96),
  // popping boldly forward (+Z = 0.90!) with tactile spring overshoot when open and retracting FIRST when closing!
  const rawPop = smoothstep(0.28, 0.96, openProgress);
  const popBack = openProgress > 0.28 ? easeOutBack(rawPop, 0.85) : 0;
  const popFactor = Math.max(0, popBack);

  // Gentle alive breathing/offering sway when card is fully open
  const idleOffer = openProgress > 0.85 ? Math.sin(offerPulse) * 0.022 * smoothstep(0.85, 1.0, openProgress) : 0;

  // Wrist emerges smoothly from tucked deep inside the spine fold horizontally aligned with her shoulder!
  const handX = 0.08 + 0.56 * Math.min(1.04, popFactor);
  const handY = activeArmY + 0.012 + 0.045 * Math.sin(clamp01(rawPop) * Math.PI) + idleOffer * 0.4;
  const handZ = 0.02 + 0.86 * popFactor + idleOffer;

  // Hand rotates from folded deep behind the opening cover smoothly outward to offer the 500K note
  const unfoldTurn = smoothstep(0.30, 0.90, openProgress);
  const handRotY = -1.42 * (1 - unfoldTurn) - 0.16 * unfoldTurn + idleOffer * 0.85;
  const handRotX = -0.05 * unfoldTurn;
  const handRotZ = -0.03 + 0.03 * unfoldTurn;

  // Smooth emergence scale gated by popVisibility so closing shrinks & tucks cleanly before cover shuts!
  const handScale = popVisibility * (0.22 + 0.78 * Math.min(1.04, Math.max(0, popFactor)));

  // Natural anatomical arm curve: emerge horizontally right out of the girl's shoulder socket FIRST,
  // then sweep smoothly forward & rightward to meet the aligned wrist cuff concentrically
  const spanX = handX - shoulderX;
  const dz = handZ - shoulderZ;

  const sleeveControl1: Vec3 = {
    x: shoulderX + spanX * 0.36,
    y: activeArmY + 0.008 * clamp01(rawPop),
    z: shoulderZ + dz * 0.26,
  };

  const sleeveControl2: Vec3 = {
    x: shoulderX + spanX * 0.76,
    y: handY - 0.024,
    z: handZ - 0.02 * clamp01(rawPop),
  };

  // Banknote gently unfurls upward & forward inside the hand as it finishes offering
  const banknotePhase = smoothstep(0.42, 1.0, openProgress);
  const banknotePopOffsetY = 0.04 * easeOutBack(banknotePhase, 0.5);
  const banknoteOfferPitch = 0.11 * banknotePhase + idleOffer * 0.8;

  // Subtle physical cardstock bend proportional to angular velocity while opening/closing
  const coverFlexAmount = Math.max(-0.18, Math.min(0.18, openVelocity * 0.09));

  return {
    openProgress,
    coverRotationY,
    cardCenterOffsetX,
    popVisibility,
    popFactor,
    shoulderPos: { x: shoulderX, y: activeArmY, z: Math.max(0.018, shoulderZ) },
    handPos: { x: handX, y: handY, z: handZ },
    handRotation: { x: handRotX, y: handRotY, z: handRotZ },
    handScale,
    sleeveControl1,
    sleeveControl2,
    banknotePopOffsetY,
    banknoteOfferPitch,
    coverFlexAmount,
  };
}

/** Evaluates a point on a 3D cubic Bézier curve at parameter t in [0, 1] */
export function evalCubicBezier(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, t: number): Vec3 {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
    z: uuu * p0.z + 3 * uu * t * p1.z + 3 * u * tt * p2.z + ttt * p3.z,
  };
}

export const CAMERA_PRESETS: Record<CameraPresetId, CameraPreset> = {
  front: {
    id: 'front',
    label: 'Front',
    // Clean centered hero angle with subtle 3D perspective (no bottom dock, so y=0!)
    position: { x: -0.95, y: 0.12, z: 8.15 },
    target: { x: 0.0, y: -0.04, z: 0.10 },
  },
  popout: {
    id: 'popout',
    label: '3/4 Pop-Out',
    // Balanced 3/4 open presentation framing the full card, attached floral sleeve, sculpted hand & 500K note
    position: { x: 2.15, y: 0.22, z: 8.45 },
    target: { x: 0.24, y: -0.04, z: 0.36 },
  },
  banknote: {
    id: 'banknote',
    label: '500K Note',
    // Intimate close-up framing the aligned shoulder attachment, sculpted 3D hand & rich 500,000 VND banknote
    position: { x: 1.45, y: 0.16, z: 4.15 },
    target: { x: 0.98, y: 0.04, z: 0.84 },
  },
  back: {
    id: 'back',
    label: 'Back',
    position: { x: 0.45, y: 0.05, z: -8.15 },
    target: { x: 0.0, y: -0.04, z: 0.0 },
  },
};

/** Computes a responsive camera distance multiplier so portrait mobile viewports fit closed & open cards cleanly */
export function getResponsiveCameraScale(aspect: number, isOpen: boolean): number {
  if (aspect >= 1.15) return 1.0;
  const targetRatio = isOpen ? 1.02 : 0.72;
  return Math.min(2.45, Math.max(1.0, targetRatio / Math.max(aspect, 0.35)));
}
