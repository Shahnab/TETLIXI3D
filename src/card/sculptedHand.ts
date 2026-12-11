import * as THREE from 'three';
import {
  BANKNOTE_CATALOG,
  BanknoteDenominationId,
  getBanknoteWorldSize,
} from './banknoteCatalog';
import { BanknoteTextureSet } from './banknoteTexture';
import {
  DEFAULT_BANKNOTE_TRANSFORM,
  FingerSpec,
  HAND_FINGER_SPECS,
  evalBanknoteLocalZ,
} from './handGeometryMath';
import { BanknoteUniforms, createPolymerBanknoteMaterial } from './shaders';

export interface SculptedHandAndNote {
  rootGroup: THREE.Group;
  banknotePivot: THREE.Group;
  banknoteUniforms: BanknoteUniforms[];
  setBanknoteTextures: (textures: BanknoteTextureSet) => void;
  dispose: () => void;
}

/**
 * Generates a realistic, warm porcelain-peach skin texture with subtle rosy subsurface blush
 * across knuckles and fingertips, soft palm crease warmth, and natural tonal depth.
 */
function createHandSkinTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const base = ctx.createLinearGradient(0, 0, 512, 0);
  base.addColorStop(0.0, '#F5CDB1');
  base.addColorStop(0.40, '#F2C3A2');
  base.addColorStop(0.75, '#EBB692');
  base.addColorStop(1.0, '#E6AC88');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);

  // Warm rosy blood-flow blush across distal phalanges & fingertips
  const tipBlush = ctx.createRadialGradient(448, 256, 16, 448, 256, 170);
  tipBlush.addColorStop(0, 'rgba(222, 114, 98, 0.34)');
  tipBlush.addColorStop(0.55, 'rgba(226, 128, 108, 0.14)');
  tipBlush.addColorStop(1, 'rgba(226, 128, 108, 0.0)');
  ctx.fillStyle = tipBlush;
  ctx.fillRect(0, 0, 512, 512);

  // Soft knuckle warmth band (MCP / PIP regions)
  const knuckleWarmth = ctx.createLinearGradient(290, 0, 395, 0);
  knuckleWarmth.addColorStop(0, 'rgba(208, 114, 92, 0.0)');
  knuckleWarmth.addColorStop(0.5, 'rgba(208, 114, 92, 0.14)');
  knuckleWarmth.addColorStop(1, 'rgba(208, 114, 92, 0.0)');
  ctx.fillStyle = knuckleWarmth;
  ctx.fillRect(290, 0, 105, 512);

  // Subtle warm shading in the palm hollow
  const palmShade = ctx.createRadialGradient(240, 275, 16, 240, 275, 130);
  palmShade.addColorStop(0, 'rgba(174, 96, 68, 0.20)');
  palmShade.addColorStop(1, 'rgba(174, 96, 68, 0.0)');
  ctx.fillStyle = palmShade;
  ctx.fillRect(0, 0, 512, 512);

  // Delicate natural palmar creases (life line & heart line)
  ctx.strokeStyle = 'rgba(162, 88, 62, 0.16)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(212, 165);
  ctx.quadraticCurveTo(275, 255, 242, 365);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(162, 88, 62, 0.12)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(260, 195);
  ctx.quadraticCurveTo(320, 245, 345, 325);
  ctx.stroke();

  // Subtle dorsal joint crease whispers along finger UV band
  ctx.strokeStyle = 'rgba(166, 94, 70, 0.11)';
  ctx.lineWidth = 2.0;
  for (const cx of [345, 412]) {
    ctx.beginPath();
    ctx.moveTo(cx, 24);
    ctx.lineTo(cx, 488);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Generates a delicate micro-grain skin bump map so skin looks soft & organic instead of shiny clay */
function createSkinMicroBumpTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const imgData = ctx.createImageData(256, 256);
  const data = imgData.data;

  let seed = 918273;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < data.length; i += 4) {
    const v = Math.floor(118 + rand() * 20);
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

/** Generates a soft manicured natural fingernail texture with pale lunula moon & rosy nail bed */
function createFingernailTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0.0, '#F7DFD6'); // cuticle / lunula soft ivory-pink
  grad.addColorStop(0.24, '#F5C4B6'); // healthy rosy nail bed
  grad.addColorStop(0.76, '#F2BEB0');
  grad.addColorStop(0.88, '#FBF1EC'); // crisp natural ivory nail free edge
  grad.addColorStop(1.0, '#FFF8F4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle pale half-moon lunula at base
  const lunula = ctx.createRadialGradient(14, 64, 4, 14, 64, 34);
  lunula.addColorStop(0, 'rgba(255, 248, 244, 0.85)');
  lunula.addColorStop(0.7, 'rgba(255, 244, 238, 0.35)');
  lunula.addColorStop(1, 'rgba(255, 244, 238, 0.0)');
  ctx.fillStyle = lunula;
  ctx.fillRect(0, 0, 64, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft elliptical thumb-pinch contact shadow placed directly on the front of the 500K note */
function createThumbShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 56);
  g.addColorStop(0, 'rgba(26, 30, 38, 0.34)');
  g.addColorStop(0.55, 'rgba(26, 30, 38, 0.13)');
  g.addColorStop(1, 'rgba(26, 30, 38, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/**
 * Ensures triangle winding on a closed lofted BufferGeometry always produces outward-pointing normals.
 */
function ensureOutwardWinding(geom: THREE.BufferGeometry): void {
  const pos = geom.attributes.position;
  const idx = geom.index;
  if (!idx) return;
  const arr = idx.array as Uint16Array | Uint32Array;

  let signedVol = 0;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const cross = new THREE.Vector3();

  for (let i = 0; i < arr.length; i += 3) {
    a.fromBufferAttribute(pos, arr[i]);
    b.fromBufferAttribute(pos, arr[i + 1]);
    c.fromBufferAttribute(pos, arr[i + 2]);
    cross.crossVectors(b, c);
    signedVol += a.dot(cross);
  }

  if (signedVol < 0) {
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    idx.needsUpdate = true;
  }
}

/**
 * Builds ONE continuous, watertight, anatomically contoured feminine 3D wrist + palm +
 * dorsal MCP knuckle bridge + integrated thenar thumb muscle + hypothenar heel.
 * Seated cleanly at centerZ ≈ -0.056 so the left margin of the 500,000 VND banknote rests
 * flush inside the radial thumb-index web space with ZERO palm clipping!
 */
function createOrganicPalmAndWristGeometry(): THREE.BufferGeometry {
  const rings = 32;
  const segs = 32;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= rings; i++) {
    const u = i / rings;
    // -0.20 (inside silk cuff) -> +0.26 (distal MCP knuckle arch cleanly cradling left edge of note)
    const x = -0.20 + u * 0.46;

    let capScale = 1.0;
    if (u < 0.05) {
      capScale = Math.sin((u / 0.05) * (Math.PI * 0.5));
    } else if (u > 0.86) {
      const t = (u - 0.86) / 0.14;
      capScale = Math.cos(t * (Math.PI * 0.5));
    }
    capScale = Math.max(0.002, capScale);

    const palmBlend = THREE.MathUtils.smoothstep(u, 0.28, 0.72);
    // Slender feminine wrist narrowing gracefully right under the gold bangle (u ≈ 0.34)
    const wristWaist = 1.0 - 0.15 * Math.exp(-Math.pow((u - 0.34) / 0.10, 2));

    const ry = (0.090 * wristWaist + 0.064 * palmBlend) * capScale;
    const rz = (0.064 * wristWaist - 0.006 * palmBlend) * capScale;

    // Keep palm slightly lower so the thumb forms the true upper silhouette of the hand (ZERO mitten hump above thumb!)
    const centerY = -0.032 - 0.028 * palmBlend;
    const centerZ = -0.044 - 0.012 * palmBlend;

    // Fleshy thenar muscle (base of thumb) flowing smoothly out of the radial wrist right into the thumb shaft
    const thenarEnvelope = Math.exp(-Math.pow((u - 0.56) / 0.19, 2));
    // Soft hypothenar heel cushion along bottom-palm
    const hypoEnv = Math.exp(-Math.pow((u - 0.62) / 0.18, 2));
    // Subtle dorsal MCP knuckle ridge near u ≈ 0.82
    const knuckleRidge = Math.exp(-Math.pow((u - 0.82) / 0.09, 2));

    for (let j = 0; j <= segs; j++) {
      const v = j / segs;
      const theta = v * Math.PI * 2;
      const cosT = Math.cos(theta); // +1 = +Z (front palm), -1 = -Z (back of hand)
      const sinT = Math.sin(theta); // +1 = +Y (top/radial), -1 = -Y (bottom/ulnar)

      let localY = sinT * ry;
      let localZ = cosT * rz;

      // Trim upper-radial palm ceiling so NO empty bulge protrudes above the thumb metacarpal!
      if (sinT > 0.15) {
        const topTrim = Math.pow((sinT - 0.15) / 0.85, 1.5) * palmBlend;
        localY -= 0.030 * topTrim;
      }

      // Subtle cupped palm hollow in center (+Z)
      if (cosT > 0) {
        const centerPalmMask = Math.max(0, 1 - Math.abs(sinT) * 1.45);
        localZ -= 0.012 * palmBlend * cosT * centerPalmMask;
      }

      // Smooth integrated thenar muscle mound bridging wrist -> thumb base seamlessly (zero detached seam!)
      const thenarDir = Math.max(0, cosT * 0.82 + sinT * 0.52);
      const thenarLift = Math.pow(thenarDir, 1.6) * thenarEnvelope * capScale;
      localZ += 0.048 * thenarLift;
      localY += 0.016 * thenarLift;

      // Soft hypothenar cushion along lower palm heel (strictly behind note plane)
      const hypoDir = Math.max(0, cosT * 0.50 - sinT * 0.86);
      localZ += 0.014 * Math.pow(hypoDir, 2.0) * hypoEnv * capScale;

      // Subtle 4-knuckle dorsal undulation along the back of the hand (-Z)
      if (cosT < -0.15) {
        const dorsalMask = Math.pow(-cosT, 1.4) * knuckleRidge * capScale;
        const fourKnuckles = 0.5 + 0.5 * Math.cos((sinT * 3.1 + 0.35) * Math.PI);
        localZ -= 0.010 * dorsalMask * (0.45 + 0.55 * fourKnuckles);
      }

      // Natural anatomical curved knuckle arch
      const knuckleArcX = (-0.024 * Math.pow(sinT - 0.12, 2) - 0.018 * Math.max(0, -sinT)) * palmBlend;

      positions.push(x + knuckleArcX, centerY + localY, centerZ + localZ);
      uvs.push(u * 0.62, v);
    }
  }

  const stride = segs + 1;
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  ensureOutwardWinding(geom);
  geom.computeVertexNormals();
  return geom;
}

interface FingerFrame {
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  sideAxis: THREE.Vector3; // Finger width axis
  dorsalAxis: THREE.Vector3; // Points toward fingernail (back of finger)
}

/**
 * Computes smooth, twist-free anatomical frames along a finger curve, oriented so
 * `dorsalAxis` aligns cleanly with the fingernail side and `sideAxis` is finger width.
 */
function computeFingerFrames(
  curve: THREE.CatmullRomCurve3,
  shaftRings: number,
  dorsalHint: THREE.Vector3,
): FingerFrame[] {
  const pts = curve.getSpacedPoints(shaftRings);
  const frames: FingerFrame[] = [];

  for (let i = 0; i <= shaftRings; i++) {
    const u = i / shaftRings;
    const tangent = curve.getTangent(u).normalize();

    // Project dorsalHint orthogonal to tangent for clean nail-up orientation
    const dorsal = dorsalHint
      .clone()
      .addScaledVector(tangent, -dorsalHint.dot(tangent));
    if (dorsal.lengthSq() < 1e-5) {
      dorsal.set(0, 0, -1).addScaledVector(tangent, tangent.z);
    }
    dorsal.normalize();

    const sideAxis = new THREE.Vector3().crossVectors(dorsal, tangent).normalize();
    // Re-orthogonalize dorsal strictly perpendicular to both tangent and sideAxis
    const orthoDorsal = new THREE.Vector3().crossVectors(tangent, sideAxis).normalize();

    frames.push({
      pos: pts[i],
      tangent,
      sideAxis,
      dorsalAxis: orthoDorsal,
    });
  }

  return frames;
}

/**
 * Builds a realistic, smooth human 3D finger with:
 * - Flared organic base seamlessly embedded inside the palm knuckle socket (zero ring creases!)
 * - Subtle MCP / PIP / DIP phalanx joint contours
 * - Fleshy rounded volar fingertip pad & softly contoured dorsal nail bed
 * - TRUE 7-ring ellipsoidal hemispherical dome fingertip (silky round human tip — ZERO pointy cones!)
 */
function createAnatomicalFingerGeometry(
  spec: FingerSpec,
  frames: FingerFrame[],
): THREE.BufferGeometry {
  const shaftRings = frames.length - 1;
  const domeRings = 8;
  const totalRings = shaftRings + domeRings;
  const segs = 22;
  const isThumb = spec.id === 'thumb';

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const evalShaftRadii = (u: number): { rWidth: number; rThick: number; padBulge: number } => {
    let r = THREE.MathUtils.lerp(spec.baseRadius, spec.tipRadius, Math.pow(u, 0.78));

    // Generous seamless organic root flare blending smoothly inside the palm/thenar cushion
    if (u < 0.28) {
      const f = 1 - u / 0.28;
      r *= 1.0 + (isThumb ? 0.34 : 0.24) * f * f;
    }

    // Authentic anatomical phalanx contour: subtle waist + IP/PIP/DIP joint fullness
    if (isThumb) {
      // Natural proximal-phalanx gentle waist followed by subtle IP knuckle & softly broader thumb pad!
      r *= 1.0 - 0.06 * Math.exp(-Math.pow((u - 0.44) / 0.14, 2));
      r *= 1.0 + 0.08 * Math.exp(-Math.pow((u - 0.65) / 0.10, 2));
    } else {
      r *= 1.0 + 0.055 * Math.exp(-Math.pow((u - 0.38) / 0.085, 2));
      r *= 1.0 + 0.042 * Math.exp(-Math.pow((u - 0.72) / 0.075, 2));
    }

    // Fleshy rounded fingertip pad cushion near distal phalanx
    const padBulge = Math.exp(-Math.pow((u - 0.90) / 0.14, 2));
    return {
      rWidth: r * (isThumb ? 1.12 : 1.02),
      rThick: r * (isThumb ? 0.85 : 0.86),
      padBulge,
    };
  };

  // 1. Base closure + Shaft rings (u in [0..1])
  for (let i = 0; i <= shaftRings; i++) {
    const u = i / shaftRings;
    const f = frames[i];
    const { rWidth, rThick, padBulge } = evalShaftRadii(u);

    // Smoothly close proximal base tucked inside palm
    const baseCap = i === 0 ? 0.01 : i === 1 ? 0.78 : 1.0;

    for (let j = 0; j <= segs; j++) {
      const v = j / segs;
      const theta = v * Math.PI * 2;
      const cosT = Math.cos(theta); // sideAxis
      const sinT = Math.sin(theta); // +1 = dorsal (nail), -1 = volar (finger pad)

      // Realistic finger cross-section: gently fuller fleshy volar pad, slightly flatter dorsal nail bed
      let thickScale = 1.0;
      if (sinT < 0) {
        thickScale = 1.0 + 0.14 * padBulge * Math.abs(sinT);
      } else {
        thickScale = 1.0 - 0.08 * padBulge * sinT;
      }

      const sx = cosT * rWidth * baseCap;
      const dy = sinT * rThick * thickScale * baseCap;

      const vx = f.pos.x + f.sideAxis.x * sx + f.dorsalAxis.x * dy;
      const vy = f.pos.y + f.sideAxis.y * sx + f.dorsalAxis.y * dy;
      const vz = f.pos.z + f.sideAxis.z * sx + f.dorsalAxis.z * dy;

      positions.push(vx, vy, vz);
      uvs.push(0.50 + u * 0.44, v);
    }
  }

  // 2. True smooth ellipsoidal hemispherical fingertip dome (7 curved latitude rings + smooth apex!)
  const endFrame = frames[shaftRings];
  const endRadii = evalShaftRadii(1.0);
  const domeLength = endRadii.rWidth * (isThumb ? 1.08 : 1.04);

  for (let k = 1; k <= domeRings; k++) {
    const phi = (k / domeRings) * (Math.PI * 0.5);
    const axial = Math.sin(phi) * domeLength;
    // Clamp apex slightly above 0 so normals remain silky smooth without pinch spikes
    const radialScale = k === domeRings ? 0.002 : Math.cos(phi);

    // Subtle natural anatomical upward curl of fleshy fingertip apex toward nail tip
    const apexCenterOffset = Math.sin(phi) * endRadii.rThick * 0.06;

    const cx = endFrame.pos.x + endFrame.tangent.x * axial + endFrame.dorsalAxis.x * apexCenterOffset;
    const cy = endFrame.pos.y + endFrame.tangent.y * axial + endFrame.dorsalAxis.y * apexCenterOffset;
    const cz = endFrame.pos.z + endFrame.tangent.z * axial + endFrame.dorsalAxis.z * apexCenterOffset;

    for (let j = 0; j <= segs; j++) {
      const v = j / segs;
      const theta = v * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const sx = cosT * endRadii.rWidth * radialScale;
      const padFactor = sinT < 0 ? 1.08 : 0.94;
      const dy = sinT * endRadii.rThick * padFactor * radialScale;

      const vx = cx + endFrame.sideAxis.x * sx + endFrame.dorsalAxis.x * dy;
      const vy = cy + endFrame.sideAxis.y * sx + endFrame.dorsalAxis.y * dy;
      const vz = cz + endFrame.sideAxis.z * sx + endFrame.dorsalAxis.z * dy;

      positions.push(vx, vy, vz);
      uvs.push(0.94 + (k / domeRings) * 0.06, v);
    }
  }

  const stride = segs + 1;
  for (let i = 0; i < totalRings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  ensureOutwardWinding(geom);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a delicate, curved, oval-contoured manicured fingernail seated flush on the dorsal
 * surface of the finger's distal phalanx — gives unmistakable human hand realism up close!
 */
function createCurvedFingernailGeometry(
  spec: FingerSpec,
  frames: FingerFrame[],
): THREE.BufferGeometry {
  const isThumb = spec.id === 'thumb';
  const fStart = frames[Math.floor(frames.length * 0.80)];
  const fEnd = frames[frames.length - 1];

  const tipR = spec.tipRadius;
  const rWidth = tipR * (isThumb ? 1.08 : 1.02);
  const rThick = tipR * (isThumb ? 0.84 : 0.86);
  const domeLen = rWidth * (isThumb ? 1.08 : 1.04);

  const nailLen = fStart.pos.distanceTo(fEnd.pos) + domeLen * 0.72;
  const nailHalfArc = 0.76; // radians wrapping gently across dorsal nail curve

  const segU = 10;
  const segV = 10;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU; // 0 = cuticle, 1 = manicured tip edge
    // Rounded almond/oval nail width profile along length
    const ovalWidth = Math.sin(Math.pow(u, 0.82) * Math.PI);
    const widthFactor = Math.max(0.18, Math.pow(ovalWidth, 0.42));

    // Smoothly follow distal phalanx then gently follow dome curve
    const axial = u * nailLen;
    const shaftDist = fStart.pos.distanceTo(fEnd.pos);
    const intoDome = Math.max(0, (axial - shaftDist) / domeLen);
    const domeDrop = intoDome > 0 ? (1 - Math.sqrt(Math.max(0.08, 1 - intoDome * intoDome * 0.82))) * rThick : 0;

    // Slight cuticle recess at u=0, flush proud free-edge lift at u=1
    const nailLift = rThick * 0.945 - domeDrop + 0.0028 * Math.sin(u * Math.PI * 0.65);

    const basePos = fStart.pos.clone().addScaledVector(fEnd.tangent, axial);

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0..1 across width
      const angle = (v - 0.5) * 2 * nailHalfArc * widthFactor;

      const sinA = Math.sin(angle);
      const cosA = Math.cos(angle);

      const sideOff = sinA * rWidth * 0.78;
      const dorsalOff = nailLift - (1 - cosA) * rThick * 0.48;

      const px = basePos.x + fEnd.sideAxis.x * sideOff + fEnd.dorsalAxis.x * dorsalOff;
      const py = basePos.y + fEnd.sideAxis.y * sideOff + fEnd.dorsalAxis.y * dorsalOff;
      const pz = basePos.z + fEnd.sideAxis.z * sideOff + fEnd.dorsalAxis.z * dorsalOff;

      positions.push(px, py, pz);
      uvs.push(u, v);
    }
  }

  const stride = segV + 1;
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * stride + iv;
      const b = (iu + 1) * stride + iv;
      const c = (iu + 1) * stride + (iv + 1);
      const d = iu * stride + (iv + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a realistic landscape-oriented 3D curved Vietnamese 500,000 VND polymer banknote
 * using the exact pure math surface `evalBanknoteLocalZ` verified by our unit tests.
 */
function createPinchedBanknoteGeometry(
  width: number,
  height: number,
  zOffset: number,
  isBack: boolean,
): THREE.BufferGeometry {
  const segX = 28;
  const segY = 14;
  const geom = new THREE.PlaneGeometry(width, height, segX, segY);
  geom.translate(width * 0.5 - 0.14, 0.02, 0);

  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = evalBanknoteLocalZ(x, y, width, height) + (isBack ? -zOffset : zOffset);
    pos.setZ(i, z);

    if (isBack) {
      uv.setXY(i, 1 - uv.getX(i), uv.getY(i));
    }
  }

  if (isBack && geom.index) {
    const arr = geom.index.array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      (arr as Uint16Array | Uint32Array)[i + 1] = arr[i + 2];
      (arr as Uint16Array | Uint32Array)[i + 2] = tmp;
    }
    geom.index.needsUpdate = true;
  }

  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds an organically sculpted, anatomically lifelike feminine 3D right hand holding
 * and offering the curved Vietnamese 500,000 VND polymer banknote:
 *  - Seamless outward-shaded wrist + palm + dorsal knuckles + sculpted thenar thumb cushion
 *  - 5 anatomically proportioned fingers with rounded ellipsoidal dome fingertips (ZERO pointy tips!)
 *  - Subtle curved manicured fingernails on all 5 digits
 *  - Flush natural thumb-and-index pinch grip with mathematically verified zero clipping
 *  - Delicate brushed-gold wrist bangle right at the draped floral Áo Dài silk cuff
 */
export function createSculptedHandAndBanknote(
  banknoteTextures: BanknoteTextureSet,
  castShadow: boolean,
): SculptedHandAndNote {
  const rootGroup = new THREE.Group();

  const skinTex = createHandSkinTexture();
  const skinBumpTex = createSkinMicroBumpTexture();
  const nailTex = createFingernailTexture();
  const thumbShadowTex = createThumbShadowTexture();

  // Warm subsurface-feeling realistic skin material (soft peach sheen, matte-natural skin finish)
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: skinTex,
    bumpMap: skinBumpTex,
    bumpScale: 0.0022,
    roughness: 0.60,
    metalness: 0.0,
    sheen: 0.38,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color(0xffb298),
    clearcoat: 0.04,
    clearcoatRoughness: 0.55,
    envMapIntensity: 0.16,
  });

  // Subtle pearlescent manicured natural fingernail material
  const nailMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: nailTex,
    roughness: 0.22,
    metalness: 0.01,
    clearcoat: 0.72,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.35,
    side: THREE.DoubleSide,
  });

  const bangleMat = new THREE.MeshStandardMaterial({
    color: 0xdfb04a,
    roughness: 0.24,
    metalness: 0.80,
    envMapIntensity: 0.55,
  });

  // 1. Unified continuous organic wrist + palm + integrated thenar pad + dorsal knuckles
  const palmGeo = createOrganicPalmAndWristGeometry();
  const palmMesh = new THREE.Mesh(palmGeo, skinMat);
  palmMesh.castShadow = castShadow;
  palmMesh.receiveShadow = castShadow;
  rootGroup.add(palmMesh);

  // Slim brushed-gold bangle seated cleanly on the slender wrist right at the silk Áo Dài cuff
  const bangleGeo = new THREE.TorusGeometry(0.104, 0.011, 14, 36);
  bangleGeo.rotateY(Math.PI / 2);
  const bangleMesh = new THREE.Mesh(bangleGeo, bangleMat);
  bangleMesh.position.set(-0.028, -0.028, -0.044);
  bangleMesh.scale.set(1, 0.94, 0.74);
  rootGroup.add(bangleMesh);

  // 2. Sculpt all 5 anatomical fingers (rounded dome fingertips + manicured curved fingernails!)
  for (const spec of HAND_FINGER_SPECS) {
    const curve = new THREE.CatmullRomCurve3(
      spec.points.map((p) => new THREE.Vector3(p.x, p.y, p.z)),
      false,
      'centripetal',
      0.5,
    );
    const dorsalHint = new THREE.Vector3(spec.dorsalHint.x, spec.dorsalHint.y, spec.dorsalHint.z).normalize();
    const frames = computeFingerFrames(curve, 24, dorsalHint);

    const fingerGeo = createAnatomicalFingerGeometry(spec, frames);
    const fingerMesh = new THREE.Mesh(fingerGeo, skinMat);
    fingerMesh.castShadow = castShadow;
    fingerMesh.receiveShadow = castShadow;
    rootGroup.add(fingerMesh);

    const nailGeo = createCurvedFingernailGeometry(spec, frames);
    const nailMesh = new THREE.Mesh(nailGeo, nailMat);
    nailMesh.castShadow = false;
    nailMesh.receiveShadow = castShadow;
    rootGroup.add(nailMesh);
  }

  // 3. AUTHENTIC 3D CURVED VIETNAMESE BANKNOTE (exact real-world SBV millimeter proportions per denomination)
  const t = DEFAULT_BANKNOTE_TRANSFORM;
  const banknotePivot = new THREE.Group();
  banknotePivot.position.set(t.pivotX, t.pivotY, t.pivotZ);
  banknotePivot.rotation.set(t.rotX, t.rotY, t.rotZ);
  rootGroup.add(banknotePivot);

  const noteGeoCache = new Map<string, { frontGeo: THREE.BufferGeometry; backGeo: THREE.BufferGeometry }>();
  const getGeometriesForDenomination = (denom: BanknoteDenominationId) => {
    const meta = BANKNOTE_CATALOG[denom];
    const key = `${meta.widthMm}x${meta.heightMm}`;
    let entry = noteGeoCache.get(key);
    if (!entry) {
      const size = getBanknoteWorldSize(denom);
      entry = {
        frontGeo: createPinchedBanknoteGeometry(size.width, size.height, 0.0035, false),
        backGeo: createPinchedBanknoteGeometry(size.width, size.height, 0.0035, true),
      };
      noteGeoCache.set(key, entry);
    }
    return entry;
  };

  const initialGeos = getGeometriesForDenomination(banknoteTextures.denomination);

  const noteFrontShader = createPolymerBanknoteMaterial({
    map: banknoteTextures.frontMap,
    oviMask: banknoteTextures.oviMaskMap,
    bumpMap: banknoteTextures.bumpMap,
  });
  noteFrontShader.material.roughness = banknoteTextures.roughness;
  noteFrontShader.uniforms.uShimmerStrength.value = banknoteTextures.shimmerStrength;

  const noteBackShader = createPolymerBanknoteMaterial({
    map: banknoteTextures.backMap,
    oviMask: banknoteTextures.oviMaskMap,
    bumpMap: banknoteTextures.bumpMap,
  });
  noteBackShader.material.roughness = banknoteTextures.roughness;
  noteBackShader.uniforms.uShimmerStrength.value = banknoteTextures.shimmerStrength;

  const noteFrontMesh = new THREE.Mesh(initialGeos.frontGeo, noteFrontShader.material);
  noteFrontMesh.castShadow = castShadow;
  noteFrontMesh.receiveShadow = castShadow;
  banknotePivot.add(noteFrontMesh);

  const noteBackMesh = new THREE.Mesh(initialGeos.backGeo, noteBackShader.material);
  noteBackMesh.castShadow = castShadow;
  noteBackMesh.receiveShadow = castShadow;
  banknotePivot.add(noteBackMesh);

  // Soft physical thumb contact shadow directly on the front-left margin of the bill beneath the resting thumb pad
  const thumbShadowGeo = new THREE.PlaneGeometry(0.22, 0.10);
  const thumbShadowMat = new THREE.MeshBasicMaterial({
    map: thumbShadowTex,
    transparent: true,
    opacity: 0.54,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const thumbShadowMesh = new THREE.Mesh(thumbShadowGeo, thumbShadowMat);
  thumbShadowMesh.position.set(-0.055, 0.040, 0.011);
  thumbShadowMesh.rotation.z = -0.05;
  banknotePivot.add(thumbShadowMesh);

  const setBanknoteTextures = (next: BanknoteTextureSet) => {
    const nextGeos = getGeometriesForDenomination(next.denomination);
    if (noteFrontMesh.geometry !== nextGeos.frontGeo) {
      noteFrontMesh.geometry = nextGeos.frontGeo;
    }
    if (noteBackMesh.geometry !== nextGeos.backGeo) {
      noteBackMesh.geometry = nextGeos.backGeo;
    }

    noteFrontShader.material.map = next.frontMap;
    noteFrontShader.material.bumpMap = next.bumpMap;
    noteFrontShader.material.roughness = next.roughness;
    noteFrontShader.material.needsUpdate = true;
    noteFrontShader.uniforms.uOviMask.value = next.oviMaskMap;
    noteFrontShader.uniforms.uShimmerStrength.value = next.shimmerStrength;

    noteBackShader.material.map = next.backMap;
    noteBackShader.material.bumpMap = next.bumpMap;
    noteBackShader.material.roughness = next.roughness;
    noteBackShader.material.needsUpdate = true;
    noteBackShader.uniforms.uOviMask.value = next.oviMaskMap;
    noteBackShader.uniforms.uShimmerStrength.value = next.shimmerStrength;
  };

  return {
    rootGroup,
    banknotePivot,
    banknoteUniforms: [noteFrontShader.uniforms, noteBackShader.uniforms],
    setBanknoteTextures,
    dispose: () => {
      noteGeoCache.forEach((entry) => {
        entry.frontGeo.dispose();
        entry.backGeo.dispose();
      });
      noteGeoCache.clear();
      skinTex.dispose();
      skinBumpTex.dispose();
      nailTex.dispose();
      thumbShadowTex.dispose();
      skinMat.dispose();
      nailMat.dispose();
      bangleMat.dispose();
      thumbShadowMat.dispose();
    },
  };
}
