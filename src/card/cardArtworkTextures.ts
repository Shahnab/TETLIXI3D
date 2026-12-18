import * as THREE from 'three';
import { CardVariantConfig, CardVariantId } from './variants';
import { resolveAssetUrl } from '../utils/assetUrl';
import { ArmRig, CARD_HEIGHT, CARD_WIDTH, DEFAULT_ARM_RIG } from './kinematics';
import { CustomCharacterConfig, NormalizedRect } from './customCharacters';

export interface CardVariantTextureSet {
  coverMap: THREE.CanvasTexture;
  coverFoilMask: THREE.CanvasTexture;
  interiorLeftMap: THREE.CanvasTexture;
  interiorLeftFoilMask: THREE.CanvasTexture;
  interiorRightMap: THREE.CanvasTexture;
  interiorRightFoilMask: THREE.CanvasTexture;
  backMap: THREE.CanvasTexture;
  sleeveMap: THREE.CanvasTexture;
  setCustomCharacter: (character: CustomCharacterConfig | null) => void;
  dispose: () => void;
}

export type VariantTextureCache = Partial<Record<CardVariantId, CardVariantTextureSet>>;

export interface SharedCardTextures {
  paperBumpMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  popShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

const CARD_TEX_W = 1024;
const CARD_TEX_H = 1834;
const REAL_OPEN_CARD_URL = resolveAssetUrl('assets/1_ccf56cf6.webp');

// Cached decoded card artwork images by resolved URL so switching characters never re-fetches
const cachedArtworkImages = new Map<string, HTMLImageElement>();
const artworkImageCallbacks = new Map<string, Array<(img: HTMLImageElement) => void>>();

function loadCardArtworkImage(url: string, cb: (img: HTMLImageElement) => void) {
  const existing = cachedArtworkImages.get(url);
  if (existing) {
    cb(existing);
    return;
  }
  const waiters = artworkImageCallbacks.get(url);
  if (waiters) {
    waiters.push(cb);
    return;
  }
  artworkImageCallbacks.set(url, [cb]);

  const isCrossOriginUrl =
    /^https?:\/\//i.test(url) &&
    typeof window !== 'undefined' &&
    !url.startsWith(window.location.origin);

  let attempt = 0;
  const maxRetries = 1;

  const tryLoad = () => {
    const img = new Image();
    img.decoding = 'async';
    if (isCrossOriginUrl) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      cachedArtworkImages.set(url, img);
      const list = artworkImageCallbacks.get(url) ?? [];
      artworkImageCallbacks.delete(url);
      for (const fn of list) fn(img);
    };
    img.onerror = () => {
      if (attempt < maxRetries) {
        attempt += 1;
        window.setTimeout(tryLoad, 1500);
      } else {
        artworkImageCallbacks.delete(url);
      }
    };
    img.src = url;
  };

  tryLoad();
}

function loadReferenceCardImage(cb: (img: HTMLImageElement) => void) {
  loadCardArtworkImage(REAL_OPEN_CARD_URL, cb);
}

/**
 * Draws the authentic deep ruby-crimson Vietnamese red-envelope base:
 * - Rich saturated crimson paper
 * - Fine red-on-red embossed Seigaiha concentric wave texture across the entire envelope
 * - Authentic central ruby-magenta holographic starburst foil band (matching cover-aodai.png!)
 */
function drawCrimsonSeigaihaBase(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  withCenterHoloBand = true,
) {
  // Deep ultra-saturated imperial ruby-crimson lacquer gradient (rich dark blood-red, never dusty rose)
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#960212');
  grad.addColorStop(0.32, '#B20417');
  grad.addColorStop(0.68, '#7A010E');
  grad.addColorStop(1, '#5E000A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Fine blind-debossed crimson Seigaiha concentric wave relief across the full cardstock
  ctx.save();
  const r = 44;
  for (let row = -1; row <= Math.ceil(h / (r * 0.5)) + 1; row++) {
    const cy = row * (r * 0.5);
    const xOff = row % 2 === 0 ? 0 : r;
    for (let col = -1; col <= Math.ceil(w / (r * 2)) + 1; col++) {
      const cx = col * (r * 2) + xOff;
      for (let ring = 1; ring <= 4; ring++) {
        const rr = (r * ring) / 4;
        ctx.beginPath();
        ctx.arc(cx, cy + 1.8, rr, Math.PI, Math.PI * 2);
        ctx.strokeStyle = 'rgba(40, 1, 6, 0.52)';
        ctx.lineWidth = 1.9;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, rr, Math.PI, Math.PI * 2);
        ctx.strokeStyle = 'rgba(232, 86, 92, 0.24)';
        ctx.lineWidth = 1.05;
        ctx.stroke();
      }
    }
  }
  ctx.restore();

  // Authentic central vertical deep ruby-lacquer holographic laser foil band + fine gold trim
  if (withCenterHoloBand) {
    const bandX = Math.round(w * 0.265);
    const bandW = Math.round(w * 0.47);
    const bandY = Math.round(h * 0.048);
    const bandH = Math.round(h * 0.904);

    ctx.save();
    const bandGrad = ctx.createLinearGradient(bandX, bandY, bandX + bandW, bandY + bandH);
    bandGrad.addColorStop(0, 'rgba(72, 2, 18, 0.56)');
    bandGrad.addColorStop(0.5, 'rgba(98, 5, 26, 0.42)');
    bandGrad.addColorStop(1, 'rgba(56, 1, 14, 0.60)');
    ctx.fillStyle = bandGrad;
    ctx.fillRect(bandX, bandY, bandW, bandH);

    // Subtle metallic antique-gold hairline border framing the central foil strip
    ctx.strokeStyle = 'rgba(232, 184, 86, 0.34)';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(bandX + 1, bandY + 1, bandW - 2, bandH - 2);
    ctx.strokeStyle = 'rgba(232, 184, 86, 0.18)';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(bandX + 9, bandY + 9, bandW - 18, bandH - 18);
    ctx.restore();
  }

  // Razor-sharp 24-spoke laser holographic firework starburst under-etching
  ctx.save();
  const cell = 186;
  for (let row = 0; row <= Math.ceil(h / cell); row++) {
    for (let col = 0; col <= Math.ceil(w / cell); col++) {
      const cx = col * cell + (row % 2 === 0 ? 0 : cell * 0.5);
      const cy = row * cell;
      ctx.save();
      ctx.translate(cx, cy);
      const spokes = 24;
      for (let i = 0; i < spokes; i++) {
        const angle = (i / spokes) * Math.PI * 2;
        const len = i % 2 === 0 ? cell * 0.55 : cell * 0.34;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * 4, Math.sin(angle) * 4);
        ctx.lineTo(Math.cos(angle) * len, Math.sin(angle) * len);
        ctx.strokeStyle =
          i % 2 === 0 ? 'rgba(255, 212, 108, 0.32)' : 'rgba(238, 96, 138, 0.19)';
        ctx.lineWidth = i % 2 === 0 ? 1.55 : 0.85;
        ctx.stroke();
      }
      // Subtle luminous center dot at firework hub
      ctx.beginPath();
      ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 230, 148, 0.42)';
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();

  // Delicate inset gold hairline card border for heirloom craftsmanship
  if (withCenterHoloBand) {
    ctx.save();
    ctx.strokeStyle = 'rgba(226, 174, 78, 0.28)';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(24, 24, w - 48, h - 48);
    ctx.restore();
  }

  // Deep velvety cardstock perimeter vignette for tactile 3D print richness
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.28, w * 0.5, h * 0.5, h * 0.60);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(0.7, 'rgba(38, 1, 6, 0.16)');
  vig.addColorStop(1, 'rgba(28, 1, 5, 0.46)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

/** Draws traditional Seigaiha (overlapping gold waves) on warm handmade cream rice paper */
function drawSeigaihaCreamPaper(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const paperGrad = ctx.createLinearGradient(x, y, x + w, y + h);
  paperGrad.addColorStop(0, '#F7EED8');
  paperGrad.addColorStop(0.5, '#F0E3C2');
  paperGrad.addColorStop(1, '#F3E8CB');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(x, y, w, h);

  const r = 40;
  ctx.strokeStyle = 'rgba(188, 148, 76, 0.44)';
  ctx.lineWidth = 1.8;
  for (let row = -1; row <= Math.ceil(h / (r * 0.52)) + 1; row++) {
    const cy = y + row * (r * 0.52);
    const xOffset = row % 2 === 0 ? 0 : r;
    for (let col = -1; col <= Math.ceil(w / (r * 2)) + 1; col++) {
      const cx = x + col * (r * 2) + xOffset;
      for (let ring = 1; ring <= 3; ring++) {
        ctx.beginPath();
        ctx.arc(cx, cy, (r * ring) / 3, Math.PI, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/** Draws a lush multi-layered botanical blossom (Hoa Đào pink or Hoa Mai yellow) */
function drawBotanicalBlossom(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  outerColor: string,
  midColor: string,
  centerColor: string,
  rotation = 0,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);

  ctx.fillStyle = 'rgba(80, 10, 22, 0.22)';
  ctx.beginPath();
  ctx.arc(4, 6, radius * 0.92, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 5);
    const pGrad = ctx.createRadialGradient(0, -radius * 0.2, radius * 0.08, 0, -radius * 0.58, radius * 0.65);
    pGrad.addColorStop(0, midColor);
    pGrad.addColorStop(0.65, outerColor);
    pGrad.addColorStop(1, outerColor);

    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.12);
    ctx.bezierCurveTo(
      radius * 0.46,
      -radius * 0.24,
      radius * 0.52,
      -radius * 0.88,
      radius * 0.08,
      -radius * 1.02,
    );
    ctx.quadraticCurveTo(0, -radius * 0.9, -radius * 0.08, -radius * 1.02);
    ctx.bezierCurveTo(
      -radius * 0.52,
      -radius * 0.88,
      -radius * 0.46,
      -radius * 0.24,
      0,
      -radius * 0.12,
    );
    ctx.closePath();
    ctx.fillStyle = pGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 28, 62, 0.36)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(182, 42, 78, 0.22)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.22);
    ctx.lineTo(0, -radius * 0.72);
    ctx.stroke();
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = centerColor;
  ctx.fill();

  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI * 2) / 9;
    const len = radius * (0.36 + (i % 2) * 0.1);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.strokeStyle = '#8F2338';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(Math.cos(a) * len, Math.sin(a) * len, Math.max(2, radius * 0.055), 0, Math.PI * 2);
    ctx.fillStyle = '#FFE47A';
    ctx.fill();
  }
  ctx.restore();
}

function drawEmeraldLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  wid: number,
  angle: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const grad = ctx.createLinearGradient(-len * 0.5, 0, len * 0.5, 0);
  grad.addColorStop(0, '#226C35');
  grad.addColorStop(0.55, '#3A9A4E');
  grad.addColorStop(1, '#58B663');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-len * 0.5, 0);
  ctx.quadraticCurveTo(0, -wid, len * 0.5, 0);
  ctx.quadraticCurveTo(0, wid, -len * 0.5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#1A5228';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(205, 240, 188, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-len * 0.42, 0);
  ctx.lineTo(len * 0.4, 0);
  ctx.stroke();
  ctx.restore();
}

function drawBanhChung(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  angle = 0,
  withTetSeal = false,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  const half = size * 0.5;

  ctx.fillStyle = 'rgba(35, 8, 10, 0.3)';
  ctx.beginPath();
  ctx.roundRect(-half + 8, -half + 12, size, size, size * 0.12);
  ctx.fill();

  const leafGrad = ctx.createLinearGradient(-half, -half, half, half);
  leafGrad.addColorStop(0, '#4B963F');
  leafGrad.addColorStop(0.5, '#2E7229');
  leafGrad.addColorStop(1, '#1E511B');
  ctx.fillStyle = leafGrad;
  ctx.beginPath();
  ctx.roundRect(-half, -half, size, size, size * 0.11);
  ctx.fill();
  ctx.strokeStyle = '#153812';
  ctx.lineWidth = Math.max(3, size * 0.024);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(18, 56, 16, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-half + 8, -half + 8);
  ctx.lineTo(half - 8, half - 8);
  ctx.moveTo(half - 8, -half + 8);
  ctx.lineTo(-half + 8, half - 8);
  ctx.stroke();

  ctx.strokeStyle = '#E8CE94';
  ctx.lineWidth = Math.max(4, size * 0.036);
  const off = size * 0.19;
  for (const d of [-off, off]) {
    ctx.beginPath();
    ctx.moveTo(d, -half);
    ctx.lineTo(d, half);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-half, d);
    ctx.lineTo(half, d);
    ctx.stroke();
  }

  if (withTetSeal) {
    ctx.save();
    ctx.rotate(Math.PI / 4);
    const s = size * 0.36;
    ctx.fillStyle = '#C21426';
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.strokeStyle = '#ECC152';
    ctx.lineWidth = 4;
    ctx.strokeRect(-s / 2, -s / 2, s, s);
    ctx.restore();

    ctx.fillStyle = '#FCE185';
    ctx.font = `italic 700 ${Math.round(size * 0.23)}px "Playfair Display", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Tết', 0, 4);
  }
  ctx.restore();
}

function drawTraditionalCloudCap(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  width: number,
  flipY = false,
) {
  ctx.save();
  ctx.translate(cx, cy);
  if (flipY) ctx.scale(1, -1);

  ctx.fillStyle = '#E2B448';
  ctx.beginPath();
  ctx.arc(0, 0, width * 0.3, Math.PI, 0);
  ctx.arc(-width * 0.27, 8, width * 0.21, Math.PI, 0);
  ctx.arc(width * 0.27, 8, width * 0.21, Math.PI, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#1B3669';
  ctx.beginPath();
  ctx.arc(0, 4, width * 0.22, Math.PI, 0);
  ctx.arc(-width * 0.24, 12, width * 0.14, Math.PI, 0);
  ctx.arc(width * 0.24, 12, width * 0.14, Math.PI, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#BD192B';
  ctx.beginPath();
  ctx.arc(0, 9, width * 0.12, Math.PI, 0);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawGoldCalligraphy(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fontSize: number,
  _italic = true,
) {
  ctx.save();
  ctx.font = `700 ${fontSize}px "Charm", "Playfair Display", "Be Vietnam Pro", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = 'rgba(92, 42, 6, 0.45)';
  ctx.fillText(text, x + 3, y + 4);

  const grad = ctx.createLinearGradient(x - fontSize * 1.4, y - fontSize * 0.6, x + fontSize * 1.4, y + fontSize * 0.6);
  grad.addColorStop(0, '#966210');
  grad.addColorStop(0.28, '#DEAA2E');
  grad.addColorStop(0.52, '#BF7F15');
  grad.addColorStop(0.78, '#EBC046');
  grad.addColorStop(1, '#8C570D');
  ctx.fillStyle = grad;
  ctx.fillText(text, x, y);

  ctx.lineWidth = 1.8;
  ctx.strokeStyle = 'rgba(118, 64, 10, 0.5)';
  ctx.strokeText(text, x, y);
  ctx.restore();
}

/**
 * Draws the realistic exterior Front Cover matching the real Vietnamese Tết red envelopes
 * in cover-aodai.png and 2_172163d2.mp4 — edge-to-edge embossed Seigaiha crimson foil,
 * central laser-starburst strip, silk chin ribbon on Nón Lá, lush layered peach blossoms!
 */
function drawFrontCover(
  ctx: CanvasRenderingContext2D,
  fctx: CanvasRenderingContext2D,
  variant: CardVariantConfig,
) {
  const W = CARD_TEX_W;
  const H = CARD_TEX_H;

  drawCrimsonSeigaihaBase(ctx, W, H, variant.id !== 'ba-ngoai');

  // Foil mask: strong iridescent diffraction along the central laser strip + subtle wing sheen
  fctx.fillStyle = '#484848';
  fctx.fillRect(0, 0, W, H);
  fctx.fillStyle = '#e8e8e8';
  fctx.fillRect(Math.round(W * 0.265), Math.round(H * 0.048), Math.round(W * 0.47), Math.round(H * 0.904));

  if (variant.id === 'ao-dai-hong') {
    // === SIGNATURE COVER FROM VIDEO (cover-aodai.png): Nón Lá + Silk Ribbon + Hoa Đào + "Tết" ===
    ctx.save();
    ctx.translate(W * 0.5, H * 0.485);
    ctx.rotate(-0.18);

    // 1. Flowing peach-gold silk chin strap (quai nón) looping beneath the hat brim!
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-255, 118);
    ctx.quadraticCurveTo(-245, 235, -305, 310);
    ctx.lineTo(-262, 318);
    ctx.quadraticCurveTo(-210, 240, -215, 125);
    ctx.closePath();
    const tailGrad = ctx.createLinearGradient(-300, 120, -215, 315);
    tailGrad.addColorStop(0, '#F6B17C');
    tailGrad.addColorStop(0.5, '#E47B52');
    tailGrad.addColorStop(1, '#F8C18E');
    ctx.fillStyle = tailGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 32, 24, 0.45)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-245, 126);
    ctx.bezierCurveTo(-110, 265, 130, 255, 255, 108);
    ctx.lineTo(270, 122);
    ctx.bezierCurveTo(138, 290, -118, 298, -264, 144);
    ctx.closePath();
    const strapGrad = ctx.createLinearGradient(-250, 130, 260, 240);
    strapGrad.addColorStop(0, '#F5B582');
    strapGrad.addColorStop(0.45, '#DF714B');
    strapGrad.addColorStop(1, '#F8BE8C');
    ctx.fillStyle = strapGrad;
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Mask out hat from strong laser foil so woven palm straw stays warm matte tactile
    fctx.save();
    fctx.translate(W * 0.5, H * 0.485);
    fctx.rotate(-0.18);
    fctx.fillStyle = '#181818';
    fctx.beginPath();
    fctx.moveTo(-36, -242);
    fctx.quadraticCurveTo(0, -278, 36, -242);
    fctx.lineTo(428, 92);
    fctx.quadraticCurveTo(0, 224, -428, 92);
    fctx.closePath();
    fctx.fill();
    fctx.restore();

    // 2. Soft drop shadow beneath conical hat
    ctx.save();
    ctx.fillStyle = 'rgba(62, 4, 12, 0.36)';
    ctx.beginPath();
    ctx.moveTo(-30, -230);
    ctx.quadraticCurveTo(6, -265, 42, -230);
    ctx.lineTo(438, 106);
    ctx.quadraticCurveTo(8, 240, -420, 106);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 3. Conical Nón Lá woven palm silhouette
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-36, -242);
    ctx.quadraticCurveTo(0, -278, 36, -242);
    ctx.lineTo(428, 92);
    ctx.quadraticCurveTo(0, 224, -428, 92);
    ctx.closePath();

    const hatGrad = ctx.createLinearGradient(-340, -220, 340, 190);
    hatGrad.addColorStop(0, '#FCF4DC');
    hatGrad.addColorStop(0.48, '#F5E4B8');
    hatGrad.addColorStop(0.84, '#E8CE93');
    hatGrad.addColorStop(1, '#D5B26E');
    ctx.fillStyle = hatGrad;
    ctx.fill();

    ctx.save();
    ctx.clip();
    const coneShade = ctx.createLinearGradient(-420, -40, 420, 60);
    coneShade.addColorStop(0, 'rgba(255, 250, 232, 0.25)');
    coneShade.addColorStop(0.55, 'rgba(255, 245, 210, 0.0)');
    coneShade.addColorStop(1, 'rgba(156, 106, 42, 0.26)');
    ctx.fillStyle = coneShade;
    ctx.fillRect(-450, -300, 900, 560);

    for (let ring = 1; ring <= 11; ring++) {
      const t = ring / 12;
      const rx = 445 * t;
      const ry = -252 + 355 * t;
      ctx.beginPath();
      ctx.moveTo(-rx, ry);
      ctx.quadraticCurveTo(0, ry + 126 * t, rx, ry);
      ctx.strokeStyle = ring % 2 === 0 ? 'rgba(176, 132, 66, 0.34)' : 'rgba(205, 165, 96, 0.2)';
      ctx.lineWidth = ring % 2 === 0 ? 2.4 : 1.3;
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = '#9C6828';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-412, 82);
    ctx.quadraticCurveTo(0, 208, 412, 82);
    ctx.strokeStyle = 'rgba(148, 92, 34, 0.55)';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.restore();

    // 4. Deep rich Vietnamese brush-script calligraphy "Tết" centered on the conical hat
    ctx.save();
    ctx.font = '700 198px "Charm", "Playfair Display", "Be Vietnam Pro", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(110, 12, 18, 0.22)';
    ctx.fillText('Tết', 5, 34);
    const inkGrad = ctx.createLinearGradient(0, -60, 0, 105);
    inkGrad.addColorStop(0, '#B90E22');
    inkGrad.addColorStop(0.5, '#960A18');
    inkGrad.addColorStop(1, '#7D0712');
    ctx.fillStyle = inkGrad;
    ctx.fillText('Tết', 0, 28);
    ctx.strokeStyle = 'rgba(235, 186, 86, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeText('Tết', 0, 28);
    ctx.restore();

    // 5. Lush emerald serrated leaves tucked around both blossom clusters
    drawEmeraldLeaf(ctx, 180, -162, 108, 32, -0.92);
    drawEmeraldLeaf(ctx, 245, -138, 96, 28, -0.58);
    drawEmeraldLeaf(ctx, 105, -110, 82, 24, -1.32);
    drawEmeraldLeaf(ctx, 322, 12, 92, 26, 0.36);
    drawEmeraldLeaf(ctx, 138, -22, 78, 22, -2.55);
    drawEmeraldLeaf(ctx, -312, 30, 92, 26, -1.15);
    drawEmeraldLeaf(ctx, -372, 68, 86, 24, -2.25);
    drawEmeraldLeaf(ctx, -238, 128, 80, 22, 0.65);

    // 6. Rich layered pink Hoa Đào (peach blossom) clusters
    const topRightBlossoms: [number, number, number, number][] = [
      [152, -136, 42, 0.3],
      [252, -74, 62, 0.12],
      [338, -14, 52, 0.72],
      [212, 14, 56, 1.15],
      [388, 52, 38, 0.45],
      [226, 108, 42, 0.85],
    ];
    for (const [bx, by, br, rot] of topRightBlossoms) {
      drawBotanicalBlossom(ctx, bx, by, br, '#F479A2', '#DE3B72', '#8F163B', rot);
    }

    const bottomLeftBlossoms: [number, number, number, number][] = [
      [-378, 92, 48, 0.25],
      [-298, 92, 62, 0.88],
      [-216, 118, 46, 0.42],
    ];
    for (const [bx, by, br, rot] of bottomLeftBlossoms) {
      drawBotanicalBlossom(ctx, bx, by, br, '#F682A8', '#DF3E75', '#8F163B', rot);
    }

    ctx.restore();
  } else if (variant.id === 'ao-dai-do') {
    const cx = W * 0.5;
    const cy = H * 0.5;
    const r = 365;

    ctx.save();
    ctx.fillStyle = 'rgba(58, 4, 12, 0.34)';
    ctx.beginPath();
    ctx.arc(cx + 8, cy + 12, r + 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    drawSeigaihaCreamPaper(ctx, cx - r, cy - r, r * 2, r * 2);
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#E8BE5A';
    ctx.lineWidth = 8;
    ctx.stroke();

    fctx.fillStyle = '#202020';
    fctx.beginPath();
    fctx.arc(cx, cy, r - 6, 0, Math.PI * 2);
    fctx.fill();

    drawBanhChung(ctx, cx, cy, 378, -0.22, true);
    drawEmeraldLeaf(ctx, cx + 255, cy - 165, 86, 24, -0.5);
    drawBotanicalBlossom(ctx, cx + 225, cy - 120, 56, '#F479A2', '#DE3B72', '#8F163B', 0.4);
    drawBotanicalBlossom(ctx, cx + 258, cy - 30, 44, '#F89BB8', '#E0487B', '#8F163B', 1.1);
    drawBotanicalBlossom(ctx, cx - 220, cy + 145, 50, '#F479A2', '#DE3B72', '#8F163B', 0.2);
  } else if (variant.id === 'ba-ngoai') {
    const bandX = 165;
    const bandW = W - 330;
    drawSeigaihaCreamPaper(ctx, bandX, 0, bandW, H);

    fctx.fillStyle = '#1c1c1c';
    fctx.fillRect(bandX, 0, bandW, H);
    fctx.fillStyle = '#d4d4d4';
    fctx.fillRect(bandX + 70, H * 0.35, bandW - 140, H * 0.29);

    ctx.strokeStyle = '#D5A13B';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(bandX, 0);
    ctx.lineTo(bandX, H);
    ctx.moveTo(bandX + bandW, 0);
    ctx.lineTo(bandX + bandW, H);
    ctx.stroke();

    drawGoldCalligraphy(ctx, 'Tết', W * 0.5, H * 0.43, 198, true);
    drawGoldCalligraphy(ctx, 'trường thọ', W * 0.5, H * 0.54, 118, true);
  } else {
    const items: [number, number, number][] = [
      [255, 430, 48],
      [745, 390, 54],
      [335, 1290, 56],
      [715, 1230, 46],
      [515, 745, 64],
      [245, 885, 40],
      [780, 845, 44],
    ];
    for (const [bx, by, br] of items) {
      drawBotanicalBlossom(ctx, bx, by, br, '#FBD44A', '#E89B1E', '#B83318', bx * 0.01);
    }
    drawGoldCalligraphy(ctx, 'Tết', W * 0.5, H * 0.51, 212, true);
  }
}

/**
 * Composites ONLY the Interior Left panel (character artwork + feathered sleeve-stub heal + foil mask)
 * using resolution-independent normalized crop coordinates so any full-card artwork (1024×1024,
 * 1254×1254, etc.) aligns identically with the 3D popping arm and hinge!
 */
const DEFAULT_LEFT_CROP: NormalizedRect = {
  x: 241 / 1024,
  y: 380 / 1024,
  w: 280 / 1024,
  h: 512 / 1024,
};

const DEFAULT_SLEEVE_HEAL: NormalizedRect = {
  x: 0.745,
  y: 0.405,
  w: 0.255,
  h: 0.205,
};

interface DetectedCharacterArm {
  armRig: ArmRig;
  healRect: NormalizedRect;
  sleeveSrcRect: { x: number; y: number; w: number; h: number };
}

const detectedArmCache = new Map<string, DetectedCharacterArm>();

function clampNum(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = clampNum(Math.round((sorted.length - 1) * p), 0, sorted.length - 1);
  return sorted[idx];
}

/**
 * Automatically detects the exact painted shoulder socket, armpit seam, sleeve thickness,
 * flat-sleeve heal region, and sleeve silk fabric sample from ANY custom character card image!
 * Never runs for the default SHAHNAB character (which uses its untouched exact constants).
 */
function detectCharacterArmRig(
  img: HTMLImageElement,
  cropSpec: NormalizedRect,
  character: CustomCharacterConfig,
): DetectedCharacterArm {
  const cacheKey = `${character.id}:${cropSpec.x}:${cropSpec.y}:${cropSpec.w}:${cropSpec.h}`;
  const cached = detectedArmCache.get(cacheKey);
  if (cached) return cached;

  const srcW = img.naturalWidth || 1024;
  const srcH = img.naturalHeight || 1024;
  const cropX = srcW * cropSpec.x;
  const cropY = srcH * cropSpec.y;
  const cropW = srcW * cropSpec.w;
  const cropH = srcH * cropSpec.h;

  // Fast compact offscreen scan (256x458) to locate the painted pink/coral Ao Dai sleeve pixels
  const W = 256;
  const H = 458;
  let data: Uint8ClampedArray | null = null;
  try {
    const scanCanvas = document.createElement('canvas');
    scanCanvas.width = W;
    scanCanvas.height = H;
    const sctx = scanCanvas.getContext('2d', { willReadFrequently: true });
    if (sctx) {
      sctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, W, H);
      data = sctx.getImageData(0, 0, W, H).data;
    }
  } catch {
    data = null;
  }

  // Separates pink/rose/coral Ao Dai silk from warm yellow bamboo, dark hair, and dark crimson curtain
  const isPinkSleevePixel = (x: number, y: number): boolean => {
    if (!data) return false;
    const i = (y * W + x) * 4;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    return r > 165 && b > 52 && r - b > 30 && g - b < 46 && g > 45 && g < 192;
  };

  const scanColumnBand = (uFrac: number, yMinFrac = 0.36, yMaxFrac = 0.72) => {
    const x = clampNum(Math.floor(W * uFrac), 0, W - 1);
    const yStart = Math.floor(H * yMinFrac);
    const yEnd = Math.floor(H * yMaxFrac);
    let bestStart = -1;
    let bestEnd = -1;
    let curStart = -1;
    let curEnd = -1;
    for (let y = yStart; y < yEnd; y++) {
      if (isPinkSleevePixel(x, y)) {
        if (curStart === -1 || y - curEnd > 7) {
          if (curEnd - curStart > bestEnd - bestStart) {
            bestStart = curStart;
            bestEnd = curEnd;
          }
          curStart = y;
          curEnd = y;
        } else {
          curEnd = y;
        }
      }
    }
    if (curEnd - curStart > bestEnd - bestStart) {
      bestStart = curStart;
      bestEnd = curEnd;
    }
    if (bestStart < 0 || bestEnd - bestStart < 14) return null;
    return { vTop: bestStart / H, vBot: bestEnd / H };
  };

  // 1. Sample horizontal sleeve corridor across the right half of the panel (u = 0.70..0.95)
  const tops: number[] = [];
  const bots: number[] = [];
  for (const u of [0.7, 0.75, 0.8, 0.85, 0.9, 0.95]) {
    const band = scanColumnBand(u, 0.36, 0.68);
    if (band) {
      tops.push(band.vTop);
      bots.push(band.vBot);
    }
  }

  // Fallback to default Shahnab vertical span if a future character wears a completely non-pink outfit
  const vTop = tops.length >= 2 ? percentile(tops, 0.25) : 0.432;
  const vBot = bots.length >= 2 ? percentile(bots, 0.75) : 0.545;
  const vMid = (vTop + vBot) * 0.5;
  const vSpan = clampNum(vBot - vTop, 0.08, 0.16);

  // 2. Scan leftward from u = 0.72 -> 0.54 to locate exact torso-to-sleeve armpit seam
  let armpitU = 0.68;
  for (let u = 0.72; u >= 0.54; u -= 0.02) {
    const band = scanColumnBand(u, 0.36, 0.74);
    if (band && band.vBot > vBot + 0.045) {
      armpitU = u + 0.02;
      break;
    }
  }

  // Seat feathered 3D sleeve root slightly inside the bodice seam so pink silk melts into pink silk with zero gap
  const shoulderU = clampNum(armpitU - 0.035, 0.56, 0.685);

  const detectedArmRig: ArmRig = {
    armY: character.armRig?.armY ?? (0.5 - vMid) * CARD_HEIGHT,
    shoulderLocalX: character.armRig?.shoulderLocalX ?? (1.0 - shoulderU) * CARD_WIDTH,
    shoulderRadiusY:
      character.armRig?.shoulderRadiusY ?? clampNum(vSpan * 0.5 * CARD_HEIGHT * 1.12, 0.175, 0.252),
  };

  // 3. Auto-aligned feathered heal region erasing 100% of the flat painted sleeve behind the 3D arm
  const healX = clampNum(armpitU + 0.015, 0.66, 0.75);
  const healY = clampNum(vTop - 0.045, 0.34, 0.58);
  const healH = clampNum(vSpan + 0.1, 0.17, 0.31);
  const healRect: NormalizedRect = character.healRect ?? {
    x: healX,
    y: healY,
    w: 1.0 - healX,
    h: healH,
  };

  // 4. Tightly inset crop of THIS character's own horizontal painted floral sleeve (across the center fold)
  const insetY = vSpan * 0.16;
  const sleeveSrcRect = {
    x: cropX + cropW * 0.74,
    y: cropY + cropH * (vTop + insetY),
    w: cropW * 0.58,
    h: Math.max(16, cropH * (vSpan - insetY * 2)),
  };

  const result: DetectedCharacterArm = { armRig: detectedArmRig, healRect, sleeveSrcRect };
  detectedArmCache.set(cacheKey, result);
  return result;
}

/**
 * Composites the 3D tubular Áo Dài sleeve texture directly from either the reference card
 * (for default SHAHNAB, bit-for-bit unchanged) or the active custom character's own painted sleeve!
 */
function compositeSleeveTexture(
  img: HTMLImageElement,
  sleeveCtx: CanvasRenderingContext2D,
  customSrcRect: { x: number; y: number; w: number; h: number } | null = null,
) {
  const isCustom = Boolean(customSrcRect);
  sleeveCtx.clearRect(0, 0, 1024, 384);
  sleeveCtx.save();
  sleeveCtx.filter = isCustom
    ? 'contrast(1.06) saturate(1.08) brightness(0.96)'
    : 'contrast(1.16) saturate(1.20) brightness(0.91)';

  if (customSrcRect) {
    sleeveCtx.drawImage(
      img,
      customSrcRect.x,
      customSrcRect.y,
      customSrcRect.w,
      customSrcRect.h,
      0,
      0,
      1024,
      384,
    );
  } else {
    // Untouched original Shahnab sleeve crop on 1_ccf56cf6.webp
    sleeveCtx.drawImage(img, 448, 610, 170, 52, 0, 0, 1024, 384);
  }
  sleeveCtx.restore();

  // Gentle rose-pink bodice tonal glaze near the shoulder root (u < 0.22) so transition from torso is invisible
  const shoulderTone = sleeveCtx.createLinearGradient(0, 0, 240, 0);
  shoulderTone.addColorStop(0.0, isCustom ? 'rgba(226, 76, 108, 0.24)' : 'rgba(218, 74, 102, 0.36)');
  shoulderTone.addColorStop(0.65, isCustom ? 'rgba(226, 76, 108, 0.08)' : 'rgba(218, 74, 102, 0.12)');
  shoulderTone.addColorStop(1.0, 'rgba(218, 74, 102, 0.0)');
  sleeveCtx.fillStyle = shoulderTone;
  sleeveCtx.fillRect(0, 0, 240, 384);

  // Soft natural silk cylindrical shading along top & underside of the draped sleeve
  const edgeShade = sleeveCtx.createLinearGradient(0, 0, 0, 384);
  edgeShade.addColorStop(0, 'rgba(112, 16, 38, 0.20)');
  edgeShade.addColorStop(0.18, 'rgba(255, 255, 255, 0.0)');
  edgeShade.addColorStop(0.82, 'rgba(255, 255, 255, 0.0)');
  edgeShade.addColorStop(1, 'rgba(88, 10, 28, 0.34)');
  sleeveCtx.fillStyle = edgeShade;
  sleeveCtx.fillRect(0, 0, 1024, 384);

  // Tailored subtle Vietnamese Áo Dài stitched silk cuff hem right at the wrist edge (u = 0.95..1.0)
  const cuffGrad = sleeveCtx.createLinearGradient(968, 0, 1024, 0);
  cuffGrad.addColorStop(0.0, 'rgba(118, 14, 40, 0.0)');
  cuffGrad.addColorStop(0.45, 'rgba(136, 18, 48, 0.32)');
  cuffGrad.addColorStop(1.0, 'rgba(98, 10, 32, 0.50)');
  sleeveCtx.fillStyle = cuffGrad;
  sleeveCtx.fillRect(968, 0, 56, 384);

  // Smoothly feather the shoulder-root alpha (0..13% width) so sleeve melts seamlessly into her illustrated Áo Dài!
  sleeveCtx.save();
  sleeveCtx.globalCompositeOperation = 'destination-in';
  const alphaFeather = sleeveCtx.createLinearGradient(0, 0, 1024, 0);
  alphaFeather.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  alphaFeather.addColorStop(0.13, 'rgba(255, 255, 255, 1.0)');
  alphaFeather.addColorStop(1.0, 'rgba(255, 255, 255, 1.0)');
  sleeveCtx.fillStyle = alphaFeather;
  sleeveCtx.fillRect(0, 0, 1024, 384);
  sleeveCtx.restore();
}

function compositeInteriorLeftPanelFromImage(
  img: HTMLImageElement,
  leftCtx: CanvasRenderingContext2D,
  leftFoilCtx: CanvasRenderingContext2D,
  character: CustomCharacterConfig | null = null,
  cleanBackgroundImg: HTMLImageElement | null = null,
  overrideHealRect: NormalizedRect | null = null,
) {
  const W = CARD_TEX_W;
  const H = CARD_TEX_H;
  const srcW = img.naturalWidth || 1024;
  const srcH = img.naturalHeight || 1024;
  const isCustomFace = Boolean(character);

  // Normalized crop aligning the character's shoulder seamlessly with the 3D popping arm & card borders
  const cropSpec = character?.crop ?? DEFAULT_LEFT_CROP;
  const cropX = srcW * cropSpec.x;
  const cropY = srcH * cropSpec.y;
  const cropW = srcW * cropSpec.w;
  const cropH = srcH * cropSpec.h;

  leftCtx.clearRect(0, 0, W, H);
  leftCtx.save();
  leftCtx.filter = isCustomFace
    ? 'contrast(1.06) saturate(1.08) brightness(0.96)'
    : 'contrast(1.18) saturate(1.22) brightness(0.91)';
  leftCtx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, W, H);

  // Seamlessly heal the flat photographed horizontal sleeve stub on the right side
  // using a soft-feathered offscreen patch so ZERO flat pink ledge sticks out above/below the 3D shoulder joint!
  const healSpec = overrideHealRect ?? character?.healRect ?? DEFAULT_SLEEVE_HEAL;
  const healX = Math.round(W * healSpec.x);
  const healY = Math.round(H * healSpec.y);
  const healW = Math.min(W - healX, Math.round(W * healSpec.w));
  const healH = Math.round(H * healSpec.h);

  const patchCanvas = document.createElement('canvas');
  patchCanvas.width = healW;
  patchCanvas.height = healH;
  const pctx = patchCanvas.getContext('2d')!;
  // For custom faces (which may have wider hairstyles on the right), sample the clean hair-free
  // bamboo slats & crimson curtain column from the reference artwork so no hair is ever cloned below the arm!
  const useCleanRef = isCustomFace && Boolean(cleanBackgroundImg);
  const bgImg = useCleanRef && cleanBackgroundImg ? cleanBackgroundImg : img;
  const bgW = bgImg.naturalWidth || 1024;
  const bgH = bgImg.naturalHeight || 1024;
  const bgCropX = useCleanRef ? bgW * DEFAULT_LEFT_CROP.x : cropX;
  const bgCropY = useCleanRef ? bgH * DEFAULT_LEFT_CROP.y : cropY;
  const bgCropW = useCleanRef ? bgW * DEFAULT_LEFT_CROP.w : cropW;
  const bgCropH = useCleanRef ? bgH * DEFAULT_LEFT_CROP.h : cropH;

  pctx.filter = useCleanRef
    ? 'contrast(1.12) saturate(1.12) brightness(0.98)'
    : isCustomFace
      ? 'contrast(1.06) saturate(1.08) brightness(0.96)'
      : 'contrast(1.18) saturate(1.22) brightness(0.91)';
  pctx.drawImage(
    bgImg,
    bgCropX + bgCropW * healSpec.x,
    bgCropY + bgCropH * 0.195,
    bgCropW * healSpec.w,
    bgCropH * Math.min(0.205, healSpec.h),
    0,
    0,
    healW,
    healH,
  );
  pctx.filter = 'none';

  // Softly feather left, top, and bottom edges of the patch so it melts invisibly into the surrounding artwork
  pctx.globalCompositeOperation = 'destination-in';
  const hMask = pctx.createLinearGradient(0, 0, healW, 0);
  hMask.addColorStop(0.0, 'rgba(255,255,255,0)');
  hMask.addColorStop(0.22, 'rgba(255,255,255,1)');
  hMask.addColorStop(1.0, 'rgba(255,255,255,1)');
  pctx.fillStyle = hMask;
  pctx.fillRect(0, 0, healW, healH);

  const vMask = pctx.createLinearGradient(0, 0, 0, healH);
  vMask.addColorStop(0.0, 'rgba(255,255,255,0)');
  vMask.addColorStop(0.15, 'rgba(255,255,255,1)');
  vMask.addColorStop(0.85, 'rgba(255,255,255,1)');
  vMask.addColorStop(1.0, 'rgba(255,255,255,0)');
  pctx.fillStyle = vMask;
  pctx.fillRect(0, 0, healW, healH);

  leftCtx.restore();
  leftCtx.drawImage(patchCanvas, healX, healY);

  // Subtle folded-card spine crease shadow along the right hinge edge + soft crimson perimeter richness
  leftCtx.save();
  const leftCrease = leftCtx.createLinearGradient(W - 68, 0, W, 0);
  leftCrease.addColorStop(0, 'rgba(42, 2, 8, 0)');
  leftCrease.addColorStop(0.7, 'rgba(42, 2, 8, 0.18)');
  leftCrease.addColorStop(1, 'rgba(32, 1, 6, 0.48)');
  leftCtx.fillStyle = leftCrease;
  leftCtx.fillRect(W - 68, 0, 68, H);

  const leftOuterVig = leftCtx.createRadialGradient(W * 0.48, H * 0.5, W * 0.34, W * 0.5, H * 0.5, H * 0.62);
  leftOuterVig.addColorStop(0, 'rgba(0,0,0,0)');
  leftOuterVig.addColorStop(1, 'rgba(44, 4, 8, 0.24)');
  leftCtx.fillStyle = leftOuterVig;
  leftCtx.fillRect(0, 0, W, H);
  leftCtx.restore();

  leftFoilCtx.save();
  leftFoilCtx.setTransform(0.5, 0, 0, 0.5, 0, 0);
  leftFoilCtx.fillStyle = '#363636';
  leftFoilCtx.fillRect(0, 0, W, H);
  leftFoilCtx.fillStyle = '#9e9e9e';
  leftFoilCtx.fillRect(0, 0, W, 240);
  leftFoilCtx.fillRect(0, 0, 105, H);

  // Keep custom illustrated portraits crisp and clear by softening holographic starburst foil over the face oval
  if (isCustomFace) {
    const faceMask = leftFoilCtx.createRadialGradient(
      W * 0.53,
      H * 0.34,
      W * 0.12,
      W * 0.53,
      H * 0.34,
      W * 0.38,
    );
    faceMask.addColorStop(0, '#000000');
    faceMask.addColorStop(0.72, '#000000');
    faceMask.addColorStop(1, 'rgba(0, 0, 0, 0)');
    leftFoilCtx.fillStyle = faceMask;
    leftFoilCtx.fillRect(0, 0, W, H);
  }
  leftFoilCtx.restore();
}

/**
 * Composites the photorealistic Interior Left, Interior Right, and Floral Áo Dài Sleeve
 * directly from the reference image (/assets/1_ccf56cf6.webp)!
 */
function compositePhotoFaithfulAoDaiHong(
  img: HTMLImageElement,
  leftCtx: CanvasRenderingContext2D,
  leftFoilCtx: CanvasRenderingContext2D,
  rightCtx: CanvasRenderingContext2D,
  rightFoilCtx: CanvasRenderingContext2D,
  sleeveCtx: CanvasRenderingContext2D,
  variant: CardVariantConfig,
  customLeftImg?: HTMLImageElement | null,
  activeCharacter?: CustomCharacterConfig | null,
): ArmRig {
  const W = CARD_TEX_W;
  const H = CARD_TEX_H;

  // --- 1. INTERIOR LEFT PANEL (DEFAULT SHAHNAB OR AUTO-ALIGNED CUSTOM CHARACTER!) ---
  const useCustom = Boolean(customLeftImg && activeCharacter);
  const detectedArm =
    useCustom && customLeftImg && activeCharacter
      ? detectCharacterArmRig(customLeftImg, activeCharacter.crop ?? DEFAULT_LEFT_CROP, activeCharacter)
      : null;

  compositeInteriorLeftPanelFromImage(
    useCustom && customLeftImg ? customLeftImg : img,
    leftCtx,
    leftFoilCtx,
    useCustom ? (activeCharacter ?? null) : null,
    img,
    detectedArm?.healRect ?? null,
  );

  // --- 2. INTERIOR RIGHT PANEL (DEEP DARK IMPERIAL CRIMSON EMBOSSED FOIL + ZERO SEAM + CLEAN SCROLL!) ---
  rightCtx.clearRect(0, 0, W, H);

  // Build deep dark imperial crimson Seigaiha + sharp 24-spoke laser starburst base first
  drawCrimsonSeigaihaBase(rightCtx, W, H, false);

  // Blend authentic photographic laser firework detail from 1_ccf56cf6.webp seamlessly into the dark red base
  // using a feathered patch (eliminating the washed-out pink glare & horizontal splice line completely!)
  const photoRightCanvas = document.createElement('canvas');
  photoRightCanvas.width = W;
  photoRightCanvas.height = H;
  const prCtx = photoRightCanvas.getContext('2d')!;
  prCtx.filter = 'contrast(1.22) saturate(1.28) brightness(0.72)';
  prCtx.drawImage(img, 523, 382, 288, 510, 0, 0, W, H);

  // Feathered firework patch replacing the photographed sleeve overlap region with zero seam
  const patchRight = document.createElement('canvas');
  patchRight.width = Math.round(W * 0.54);
  patchRight.height = Math.round(H * 0.36);
  const prpCtx = patchRight.getContext('2d')!;
  prpCtx.filter = 'contrast(1.22) saturate(1.28) brightness(0.72)';
  prpCtx.drawImage(
    img,
    523,
    382 + 510 * 0.05,
    288 * 0.54,
    510 * 0.36,
    0,
    0,
    patchRight.width,
    patchRight.height,
  );
  prpCtx.filter = 'none';
  prpCtx.globalCompositeOperation = 'destination-in';
  const rVertFeather = prpCtx.createLinearGradient(0, 0, 0, patchRight.height);
  rVertFeather.addColorStop(0.0, 'rgba(255,255,255,0)');
  rVertFeather.addColorStop(0.18, 'rgba(255,255,255,1)');
  rVertFeather.addColorStop(0.82, 'rgba(255,255,255,1)');
  rVertFeather.addColorStop(1.0, 'rgba(255,255,255,0)');
  prpCtx.fillStyle = rVertFeather;
  prpCtx.fillRect(0, 0, patchRight.width, patchRight.height);

  prCtx.filter = 'none';
  prCtx.drawImage(patchRight, 0, Math.round(H * 0.36));

  // Overlay authentic firework reflections strictly on the left crimson field (keeps top/bottom of scroll spotless!)
  rightCtx.save();
  rightCtx.beginPath();
  rightCtx.rect(0, 0, Math.round(W * 0.515), H);
  rightCtx.clip();
  rightCtx.globalAlpha = 0.42;
  rightCtx.globalCompositeOperation = 'luminosity';
  rightCtx.drawImage(photoRightCanvas, 0, 0);
  rightCtx.globalAlpha = 0.28;
  rightCtx.globalCompositeOperation = 'multiply';
  rightCtx.fillStyle = '#8C0211';
  rightCtx.fillRect(0, 0, W, H);
  rightCtx.restore();

  // Re-accent crisp golden & ruby firework rays on top of the deep dark-crimson left field
  rightCtx.save();
  const rCell = 186;
  for (let row = 0; row <= Math.ceil(H / rCell); row++) {
    for (let col = 0; col <= Math.ceil((W * 0.54) / rCell); col++) {
      const fx = col * rCell + (row % 2 === 0 ? 0 : rCell * 0.5);
      const fy = row * rCell;
      rightCtx.save();
      rightCtx.translate(fx, fy);
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2;
        const len = i % 2 === 0 ? rCell * 0.52 : rCell * 0.32;
        rightCtx.beginPath();
        rightCtx.moveTo(Math.cos(ang) * 4, Math.sin(ang) * 4);
        rightCtx.lineTo(Math.cos(ang) * len, Math.sin(ang) * len);
        rightCtx.strokeStyle =
          i % 2 === 0 ? 'rgba(255, 214, 112, 0.34)' : 'rgba(232, 92, 134, 0.22)';
        rightCtx.lineWidth = i % 2 === 0 ? 1.5 : 0.85;
        rightCtx.stroke();
      }
      rightCtx.restore();
    }
  }
  rightCtx.restore();

  // Realistic inner fold crease shadow along the left spine hinge (x: 0..70)
  rightCtx.save();
  const rightCrease = rightCtx.createLinearGradient(0, 0, 70, 0);
  rightCrease.addColorStop(0, 'rgba(30, 1, 5, 0.56)');
  rightCrease.addColorStop(0.45, 'rgba(42, 2, 8, 0.20)');
  rightCrease.addColorStop(1, 'rgba(42, 2, 8, 0)');
  rightCtx.fillStyle = rightCrease;
  rightCtx.fillRect(0, 0, 70, H);

  // Restore full cream Seigaiha vertical scroll cleanly behind where our 3D hand pops out
  const stripX = Math.round(W * 0.515);
  const stripW = Math.round(W * 0.44);
  const stripY = Math.round(H * 0.12);
  const stripH = Math.round(H * 0.76);

  // Tactile recessed drop shadow under the cream scroll
  rightCtx.fillStyle = 'rgba(36, 2, 6, 0.42)';
  rightCtx.fillRect(stripX - 10, stripY + 10, stripW + 14, stripH + 8);

  drawSeigaihaCreamPaper(rightCtx, stripX, stripY, stripW, stripH);

  // Ornate gilded hairline frame + traditional cloud caps at top & bottom of the cream scroll
  rightCtx.strokeStyle = 'rgba(182, 132, 46, 0.55)';
  rightCtx.lineWidth = 3;
  rightCtx.strokeRect(stripX + 8, stripY + 8, stripW - 16, stripH - 16);
  drawTraditionalCloudCap(rightCtx, stripX + stripW * 0.5, stripY + 12, stripW * 0.90, false);
  drawTraditionalCloudCap(rightCtx, stripX + stripW * 0.5, stripY + stripH - 12, stripW * 0.90, true);

  const pocketShadow = rightCtx.createLinearGradient(stripX - 18, 0, stripX + 14, 0);
  pocketShadow.addColorStop(0, 'rgba(46, 2, 8, 0.0)');
  pocketShadow.addColorStop(0.55, 'rgba(46, 2, 8, 0.48)');
  pocketShadow.addColorStop(1, 'rgba(46, 2, 8, 0.0)');
  rightCtx.fillStyle = pocketShadow;
  rightCtx.fillRect(stripX - 18, stripY, 32, stripH);

  const cx = stripX + stripW * 0.5;
  const lineYs = [
    stripY + stripH * 0.145,
    stripY + stripH * 0.38,
    stripY + stripH * 0.62,
    stripY + stripH * 0.855,
  ];
  variant.rightBannerLines.forEach((word, idx) => {
    drawGoldCalligraphy(rightCtx, word, cx, lineYs[idx], 110, true);
  });
  rightCtx.restore();

  rightFoilCtx.save();
  rightFoilCtx.setTransform(0.5, 0, 0, 0.5, 0, 0);
  rightFoilCtx.fillStyle = '#ececec';
  rightFoilCtx.fillRect(0, 0, W, H);
  rightFoilCtx.fillStyle = '#141414';
  rightFoilCtx.fillRect(stripX, stripY, stripW, stripH);
  rightFoilCtx.fillStyle = '#c4c4c4';
  for (const ly of lineYs) {
    rightFoilCtx.fillRect(stripX + 35, ly - 55, stripW - 70, 110);
  }
  rightFoilCtx.restore();

  // --- 3. SEAMLESS PINK FLORAL ROSE ÁO DÀI SLEEVE TEXTURE (EXACT MATCH TO ACTIVE CHARACTER!) ---
  if (useCustom && customLeftImg && detectedArm) {
    compositeSleeveTexture(customLeftImg, sleeveCtx, detectedArm.sleeveSrcRect);
  } else {
    compositeSleeveTexture(img, sleeveCtx, null);
  }

  return detectedArm?.armRig ?? DEFAULT_ARM_RIG;
}

/** Procedural fallback / other family variants interior left panel */
function drawInteriorLeftProcedural(
  ctx: CanvasRenderingContext2D,
  fctx: CanvasRenderingContext2D,
  variant: CardVariantConfig,
) {
  const W = CARD_TEX_W;
  const H = CARD_TEX_H;

  fctx.fillStyle = '#383838';
  fctx.fillRect(0, 0, W, H);
  fctx.fillStyle = '#989898';
  fctx.fillRect(0, 0, W, 250);
  fctx.fillRect(0, 0, 100, H);

  ctx.fillStyle = '#B80F20';
  ctx.fillRect(0, 0, W, H);

  const wallX = 92;
  const wallW = W - 135;
  const wallGrad = ctx.createLinearGradient(wallX, 0, wallX + wallW, 0);
  wallGrad.addColorStop(0, '#E3BF7E');
  wallGrad.addColorStop(0.5, '#F2D6A2');
  wallGrad.addColorStop(1, '#D7AE68');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(wallX, 110, wallW, H - 240);

  const slatW = 36;
  for (let x = wallX; x < wallX + wallW; x += slatW) {
    ctx.strokeStyle = 'rgba(130, 78, 30, 0.42)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x, 110);
    ctx.lineTo(x, H - 130);
    ctx.stroke();
    for (let y = 210 + ((x * 7) % 140); y < H - 200; y += 260) {
      ctx.beginPath();
      ctx.moveTo(x + 2, y);
      ctx.lineTo(x + slatW - 2, y);
      ctx.stroke();
    }
  }

  ctx.fillStyle = '#A80D1E';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, 205);
  ctx.quadraticCurveTo(W * 0.78, 295, W * 0.56, 170);
  ctx.quadraticCurveTo(W * 0.34, 300, 0, 195);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#E8BE5A';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.strokeStyle = '#ECC565';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(15, 75);
  ctx.quadraticCurveTo(W * 0.5, 220, W - 15, 85);
  ctx.stroke();

  for (let i = 0; i < 8; i++) {
    const t = (i + 0.5) / 8;
    const fx = 25 + t * (W - 50);
    const fy = 78 + Math.sin(t * Math.PI) * 76;
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate((t - 0.5) * 0.3);
    ctx.fillStyle = '#C91325';
    ctx.fillRect(-34, 0, 68, 86);
    ctx.strokeStyle = '#ECC565';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(-34, 0, 68, 86);
    ctx.fillStyle = '#FCE16E';
    ctx.beginPath();
    for (let s = 0; s < 10; s++) {
      const r = s % 2 === 0 ? 18 : 7.5;
      const a = (s * Math.PI) / 5 - Math.PI / 2;
      if (s === 0) ctx.moveTo(Math.cos(a) * r, 43 + Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, 43 + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.fillStyle = '#BD1223';
  ctx.fillRect(148, 560, 128, 490);
  ctx.strokeStyle = '#ECC565';
  ctx.lineWidth = 5;
  ctx.strokeRect(148, 560, 128, 490);
  ctx.fillStyle = '#D8A234';
  ctx.fillRect(136, 550, 152, 18);
  ctx.fillRect(136, 1044, 152, 18);
  const words = variant.coupletLeft.split(' ');
  ctx.fillStyle = '#FCE284';
  ctx.font = 'italic 700 44px "Playfair Display", Georgia, serif';
  ctx.textAlign = 'center';
  words.forEach((word, idx) => {
    ctx.fillText(word, 212, 645 + idx * 102);
  });
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = '#582E16';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 390);
  ctx.quadraticCurveTo(185, 420, 345, 315);
  ctx.moveTo(125, 395);
  ctx.quadraticCurveTo(215, 515, 290, 560);
  ctx.stroke();

  const maiCoords: [number, number, number][] = [
    [95, 355, 42],
    [182, 395, 48],
    [255, 340, 44],
    [325, 315, 36],
    [135, 485, 40],
    [225, 495, 46],
    [72, 540, 34],
    [275, 555, 36],
  ];
  for (const [mx, my, mr] of maiCoords) {
    drawBotanicalBlossom(ctx, mx, my, mr, '#FBD43E', '#E89B1E', '#B83318', mx * 0.03);
  }
  ctx.restore();

  ctx.save();
  for (let i = 0; i < 16; i++) {
    const cx = 65 + i * 62;
    const cy = H - 72 - ((i * 19) % 48);
    ctx.beginPath();
    ctx.arc(cx, cy, 42, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? '#EFC03E' : '#DF9F22';
    ctx.fill();
    ctx.strokeStyle = '#9A6312';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#AE7016';
    ctx.fillRect(cx - 11, cy - 11, 22, 22);
  }
  ctx.restore();

  if (variant.id === 'ao-dai-hong' || variant.id === 'ao-dai-do') {
    ctx.save();
    const drawWheel = (wx: number, wy: number, wr: number) => {
      ctx.beginPath();
      ctx.arc(wx, wy, wr, 0, Math.PI * 2);
      ctx.fillStyle = '#202328';
      ctx.fill();
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#111317';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(wx, wy, wr * 0.62, 0, Math.PI * 2);
      ctx.fillStyle = '#C4CBD2';
      ctx.fill();
      ctx.strokeStyle = '#4B525C';
      ctx.lineWidth = 3;
      for (let s = 0; s < 12; s++) {
        const a = (s * Math.PI) / 6;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + Math.cos(a) * wr * 0.6, wy + Math.sin(a) * wr * 0.6);
        ctx.stroke();
      }
    };
    drawWheel(225, 1520, 145);
    drawWheel(820, 1515, 148);
    ctx.fillStyle = '#2E343D';
    ctx.beginPath();
    ctx.roundRect(210, 1345, 595, 78, 36);
    ctx.fill();
    ctx.strokeStyle = '#16191D';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.restore();
  }

  drawTetCharacter(ctx, variant, 555, 840);
}

function drawTetCharacter(
  ctx: CanvasRenderingContext2D,
  variant: CardVariantConfig,
  cx: number,
  cy: number,
) {
  ctx.save();
  ctx.translate(cx, cy);
  const outline = '#2B1814';

  if (variant.id === 'ao-dai-hong') {
    ctx.fillStyle = '#1D1819';
    ctx.beginPath();
    ctx.ellipse(0, -145, 225, 290, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-195, -80, 390, 560);
    ctx.strokeStyle = outline;
    ctx.lineWidth = 8;
    ctx.stroke();
  } else if (variant.id === 'be-gai') {
    ctx.fillStyle = '#1F1A1B';
    ctx.beginPath();
    ctx.arc(-225, -260, 74, 0, Math.PI * 2);
    ctx.arc(225, -260, 74, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#D91C30';
    ctx.beginPath();
    ctx.arc(-170, -295, 24, 0, Math.PI * 2);
    ctx.arc(170, -295, 24, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = variant.id === 'ba-ngoai' || variant.id === 'be-gai' ? '#F5F0E6' : '#1B3F5B';
  ctx.beginPath();
  ctx.roundRect(-145, 440, 125, 360, 34);
  ctx.roundRect(18, 440, 125, 360, 34);
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 7;
  ctx.stroke();

  ctx.fillStyle = '#241917';
  ctx.beginPath();
  ctx.ellipse(-82, 800, 62, 26, 0, 0, Math.PI * 2);
  ctx.ellipse(82, 800, 62, 26, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-48, 86);
  ctx.lineTo(48, 86);
  ctx.lineTo(132, 145);
  ctx.quadraticCurveTo(140, 320, 185, 675);
  ctx.quadraticCurveTo(0, 710, -185, 675);
  ctx.quadraticCurveTo(-140, 320, -132, 145);
  ctx.closePath();

  const dressGrad = ctx.createLinearGradient(-160, 100, 160, 680);
  if (variant.id === 'ao-dai-hong') {
    dressGrad.addColorStop(0, '#EA4B78');
    dressGrad.addColorStop(0.55, '#D4305E');
    dressGrad.addColorStop(1, '#EC5D85');
  } else if (variant.id === 'ao-dai-do') {
    dressGrad.addColorStop(0, '#BF1628');
    dressGrad.addColorStop(0.6, '#960E1D');
    dressGrad.addColorStop(1, '#B41425');
  } else if (variant.id === 'ba-ngoai') {
    dressGrad.addColorStop(0, '#3D4FAE');
    dressGrad.addColorStop(0.6, '#2A388A');
    dressGrad.addColorStop(1, '#3748A2');
  } else {
    dressGrad.addColorStop(0, '#DF2132');
    dressGrad.addColorStop(0.6, '#BD1424');
    dressGrad.addColorStop(1, '#D61D2E');
  }
  ctx.fillStyle = dressGrad;
  ctx.fill();

  ctx.save();
  ctx.clip();
  if (variant.id === 'ao-dai-hong') {
    for (const [fx, fy, fr] of [
      [-85, 220, 34],
      [70, 260, 38],
      [-25, 360, 42],
      [95, 445, 36],
      [-92, 490, 40],
      [12, 560, 44],
    ]) {
      drawBotanicalBlossom(ctx, fx, fy, fr, '#FFB5CA', '#E84A7A', '#9A1840', fx * 0.04);
    }
  } else if (variant.id === 'ao-dai-do') {
    ctx.strokeStyle = 'rgba(244, 206, 98, 0.55)';
    ctx.lineWidth = 4;
    for (let gy = 180; gy <= 640; gy += 110) {
      for (let gx = -100; gx <= 100; gx += 100) {
        ctx.beginPath();
        ctx.arc(gx + (gy % 220 === 0 ? 0 : 40), gy, 30, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else if (variant.id === 'ba-ngoai') {
    ctx.strokeStyle = 'rgba(186, 200, 255, 0.32)';
    ctx.lineWidth = 3;
    for (let gy = 190; gy <= 620; gy += 105) {
      for (let gx = -90; gx <= 90; gx += 90) {
        ctx.beginPath();
        ctx.arc(gx, gy, 28, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else {
    ctx.fillStyle = '#FCE16E';
    for (let gy = 165; gy <= 650; gy += 76) {
      for (let gx = -140; gx <= 140; gx += 76) {
        ctx.beginPath();
        ctx.arc(gx + (gy % 152 === 0 ? 0 : 38), gy, 17, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.fillStyle = variant.sleeveBaseColor;
  ctx.beginPath();
  ctx.roundRect(-48, 62, 96, 36, 12);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = variant.sleeveBaseColor;
  ctx.beginPath();
  ctx.roundRect(-215, 165, 118, 195, 48);
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 7;
  ctx.stroke();

  if (variant.id === 'ao-dai-hong' || variant.id === 'ao-dai-do') {
    drawBanhChung(ctx, -180, 325, 195, 0.08, false);
  } else if (variant.id === 'ba-ngoai') {
    ctx.save();
    ctx.translate(-130, 330);
    ctx.beginPath();
    ctx.moveTo(0, 60);
    ctx.arc(0, 60, 185, -Math.PI * 0.88, -Math.PI * 0.12);
    ctx.closePath();
    ctx.fillStyle = '#EED086';
    ctx.fill();
    ctx.strokeStyle = '#6B421C';
    ctx.lineWidth = 6;
    ctx.stroke();
    for (let i = 1; i < 8; i++) {
      const a = -Math.PI * 0.88 + (i / 8) * Math.PI * 0.76;
      ctx.beginPath();
      ctx.moveTo(0, 60);
      ctx.lineTo(Math.cos(a) * 182, 60 + Math.sin(a) * 182);
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.restore();
  } else {
    ctx.save();
    ctx.translate(-185, 365);
    ctx.fillStyle = '#D4954C';
    ctx.beginPath();
    ctx.moveTo(-115, 0);
    ctx.lineTo(115, 0);
    ctx.lineTo(85, 125);
    ctx.lineTo(-85, 125);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6B3E16';
    ctx.lineWidth = 6;
    ctx.stroke();
    for (const [bx, by, br] of [
      [-65, -24, 42],
      [0, -45, 48],
      [68, -20, 42],
      [-32, 6, 36],
      [38, 8, 36],
    ]) {
      drawBotanicalBlossom(ctx, bx, by, br, '#FBD43E', '#E89B1E', '#B83318', bx * 0.02);
    }
    ctx.restore();
  }
  ctx.restore();

  ctx.fillStyle = '#FADCC2';
  ctx.fillRect(-32, 16, 64, 58);

  ctx.fillStyle = '#FFE5CE';
  ctx.beginPath();
  ctx.ellipse(0, -145, 195, 190, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.fillStyle = 'rgba(244, 118, 134, 0.36)';
  ctx.beginPath();
  ctx.ellipse(-118, -100, 34, 20, 0, 0, Math.PI * 2);
  ctx.ellipse(118, -100, 34, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  if (variant.id === 'ao-dai-hong') {
    ctx.strokeStyle = '#D4192E';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(0, -165, 202, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.fillStyle = '#1D1819';
    ctx.beginPath();
    ctx.moveTo(-195, -165);
    ctx.quadraticCurveTo(-155, -345, 0, -342);
    ctx.quadraticCurveTo(155, -345, 195, -165);
    ctx.quadraticCurveTo(90, -255, 0, -295);
    ctx.quadraticCurveTo(-90, -255, -195, -165);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 7;
    ctx.stroke();
  } else if (variant.id === 'ao-dai-do') {
    ctx.fillStyle = '#1E2028';
    ctx.beginPath();
    ctx.moveTo(-195, -160);
    ctx.quadraticCurveTo(-195, -370, 20, -370);
    ctx.quadraticCurveTo(215, -365, 195, -155);
    ctx.quadraticCurveTo(95, -248, -35, -238);
    ctx.quadraticCurveTo(-140, -235, -195, -160);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 7;
    ctx.stroke();
  } else if (variant.id === 'ba-ngoai') {
    ctx.fillStyle = '#D4DCE8';
    ctx.beginPath();
    ctx.arc(0, -335, 76, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#53627A';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.fillStyle = '#304192';
    ctx.beginPath();
    ctx.arc(0, -175, 212, Math.PI * 1.05, Math.PI * 1.95);
    ctx.quadraticCurveTo(0, -255, -210, -175);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 7;
    ctx.stroke();
  } else {
    ctx.fillStyle = '#1E191A';
    ctx.beginPath();
    ctx.arc(0, -180, 204, Math.PI * 1.05, Math.PI * 1.95);
    ctx.lineTo(195, -195);
    ctx.quadraticCurveTo(75, -235, 0, -205);
    ctx.quadraticCurveTo(-75, -235, -195, -195);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#DC2034';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(0, -172, 202, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }

  if (variant.id === 'ao-dai-hong' || variant.id === 'ao-dai-do') {
    ctx.fillStyle = '#18181D';
    ctx.strokeStyle = '#3A3A44';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(-165, -205, 146, 108, [26, 26, 56, 48]);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(19, -205, 146, 108, [26, 26, 48, 56]);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-20, -175);
    ctx.quadraticCurveTo(0, -190, 20, -175);
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-130, -182);
    ctx.lineTo(-92, -135);
    ctx.moveTo(55, -182);
    ctx.lineTo(93, -135);
    ctx.stroke();
  } else if (variant.id === 'ba-ngoai') {
    ctx.strokeStyle = '#4B3A2C';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(-78, -148, 52, 0, Math.PI * 2);
    ctx.arc(78, -148, 52, 0, Math.PI * 2);
    ctx.moveTo(-26, -148);
    ctx.lineTo(26, -148);
    ctx.stroke();
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-78, -140, 24, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(78, -140, 24, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else {
    ctx.strokeStyle = outline;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-78, -142, 30, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(78, -142, 30, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }

  ctx.fillStyle = '#D63F4E';
  ctx.beginPath();
  ctx.arc(0, -68, 38, 0.08 * Math.PI, 0.92 * Math.PI);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(-26, -65, 52, 12);

  ctx.restore();
}

function drawInteriorRightProcedural(
  ctx: CanvasRenderingContext2D,
  fctx: CanvasRenderingContext2D,
  variant: CardVariantConfig,
) {
  const W = CARD_TEX_W;
  const H = CARD_TEX_H;

  drawCrimsonSeigaihaBase(ctx, W, H, false);
  fctx.fillStyle = '#e8e8e8';
  fctx.fillRect(0, 0, W, H);

  const pocketX = W * 0.49;
  ctx.strokeStyle = 'rgba(110, 6, 16, 0.48)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(pocketX, 0);
  ctx.lineTo(pocketX, H);
  ctx.stroke();

  const stripX = W * 0.53;
  const stripW = W * 0.42;
  const stripY = 132;
  const stripH = H - 264;

  ctx.fillStyle = 'rgba(72, 6, 14, 0.3)';
  ctx.fillRect(stripX - 10, stripY + 10, stripW + 14, stripH + 6);

  drawSeigaihaCreamPaper(ctx, stripX, stripY, stripW, stripH);

  fctx.fillStyle = '#181818';
  fctx.fillRect(stripX, stripY, stripW, stripH);

  drawTraditionalCloudCap(ctx, stripX + stripW * 0.5, stripY + 12, stripW * 0.92, false);
  drawTraditionalCloudCap(ctx, stripX + stripW * 0.5, stripY + stripH - 12, stripW * 0.92, true);

  const cx = stripX + stripW * 0.5;
  const lineYs = [stripY + 215, stripY + 575, stripY + 975, stripY + 1345];
  variant.rightBannerLines.forEach((word, idx) => {
    drawGoldCalligraphy(ctx, word, cx, lineYs[idx], 112, true);
    fctx.fillStyle = '#c4c4c4';
    fctx.fillRect(stripX + 35, lineYs[idx] - 60, stripW - 70, 120);
  });
}

function drawBackCover(ctx: CanvasRenderingContext2D, _variant: CardVariantConfig) {
  const W = CARD_TEX_W;
  const H = CARD_TEX_H;
  // Plain embossed dark imperial crimson greeting card back (no envelope flap crease!)
  drawCrimsonSeigaihaBase(ctx, W, H, true);

  const cx = W * 0.5;
  const cy = H * 0.50;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 166, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(72, 3, 12, 0.88)';
  ctx.fill();
  ctx.strokeStyle = '#E8BE5A';
  ctx.lineWidth = 7;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 146, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(244, 218, 142, 0.62)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Delicate beaded gold pearl ring inside the seal medallion
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 134, cy + Math.sin(a) * 134, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(246, 214, 128, 0.65)';
    ctx.fill();
  }
  ctx.restore();

  // Centered golden "Lì Xì" seal only (no variant subtitle)
  drawGoldCalligraphy(ctx, 'Lì Xì', cx, cy + 4, 114, true);

  drawBotanicalBlossom(ctx, cx, H - 220, 44, '#FBD43E', '#E89B1E', '#B83318', 0.2);
}

function drawSleeveTextureProcedural(ctx: CanvasRenderingContext2D, variant: CardVariantConfig) {
  const W = 1024;
  const H = 384;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, variant.sleeveBaseColor);
  grad.addColorStop(0.5, variant.primaryAccent);
  grad.addColorStop(1, variant.sleeveBaseColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  if (variant.id === 'ao-dai-hong') {
    for (let x = 70; x < W; x += 155) {
      drawBotanicalBlossom(ctx, x, 115, 44, '#FFBBD0', '#E84A7A', '#9A1840', x * 0.02);
      drawBotanicalBlossom(ctx, x + 72, 265, 48, '#FFA3BF', '#E03D6E', '#9A1840', x * 0.03 + 0.5);
    }
  } else if (variant.id === 'ao-dai-do') {
    ctx.strokeStyle = 'rgba(244, 206, 98, 0.58)';
    ctx.lineWidth = 5;
    for (let x = 80; x < W; x += 140) {
      ctx.beginPath();
      ctx.arc(x, 120, 40, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + 70, 265, 40, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (variant.id === 'ba-ngoai') {
    ctx.strokeStyle = 'rgba(186, 202, 255, 0.36)';
    ctx.lineWidth = 4;
    for (let x = 80; x < W; x += 130) {
      ctx.beginPath();
      ctx.arc(x, 192, 52, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#FCE16E';
    for (let x = 64; x < W; x += 116) {
      ctx.beginPath();
      ctx.arc(x, 105, 24, 0, Math.PI * 2);
      ctx.arc(x + 58, 275, 24, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.strokeStyle = 'rgba(55, 16, 18, 0.36)';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, W - 8, H - 8);
  ctx.fillStyle = 'rgba(255, 240, 200, 0.2)';
  ctx.fillRect(W - 34, 0, 34, H);
}

/** Creates all variant-specific textures (photo-faithful for Áo Dài Hồng + rich variants) */
export function createVariantTextures(
  variant: CardVariantConfig,
  maxAnisotropy: number,
  onReady?: () => void,
  initialCustomCharacter: CustomCharacterConfig | null = null,
  onArmRigChange?: (rig: ArmRig) => void,
): CardVariantTextureSet {
  const makeCanvas = (w = CARD_TEX_W, h = CARD_TEX_H) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };

  const coverCanvas = makeCanvas();
  const coverMaskCanvas = makeCanvas(512, 917);
  coverMaskCanvas.getContext('2d')!.scale(0.5, 0.5);
  drawFrontCover(coverCanvas.getContext('2d')!, coverMaskCanvas.getContext('2d')!, variant);

  const leftCanvas = makeCanvas();
  const leftMaskCanvas = makeCanvas(512, 917);
  leftMaskCanvas.getContext('2d')!.scale(0.5, 0.5);
  drawInteriorLeftProcedural(leftCanvas.getContext('2d')!, leftMaskCanvas.getContext('2d')!, variant);

  const rightCanvas = makeCanvas();
  const rightMaskCanvas = makeCanvas(512, 917);
  rightMaskCanvas.getContext('2d')!.scale(0.5, 0.5);
  drawInteriorRightProcedural(rightCanvas.getContext('2d')!, rightMaskCanvas.getContext('2d')!, variant);

  const backCanvas = makeCanvas();
  drawBackCover(backCanvas.getContext('2d')!, variant);

  const sleeveCanvas = makeCanvas(1024, 384);
  drawSleeveTextureProcedural(sleeveCanvas.getContext('2d')!, variant);

  const toColorTex = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAnisotropy;
    return t;
  };

  const toLinearTex = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = maxAnisotropy;
    return t;
  };

  const coverMap = toColorTex(coverCanvas);
  const coverFoilMask = toLinearTex(coverMaskCanvas);
  const interiorLeftMap = toColorTex(leftCanvas);
  const interiorLeftFoilMask = toLinearTex(leftMaskCanvas);
  const interiorRightMap = toColorTex(rightCanvas);
  const interiorRightFoilMask = toLinearTex(rightMaskCanvas);
  const backMap = toColorTex(backCanvas);
  const sleeveMap = toColorTex(sleeveCanvas);

  let disposed = false;
  let activeCharacter: CustomCharacterConfig | null = initialCustomCharacter;
  let characterRequestToken = 0;

  const getActiveCustomImg = (): HTMLImageElement | null => {
    if (!activeCharacter) return null;
    return cachedArtworkImages.get(resolveAssetUrl(activeCharacter.assetPath)) ?? null;
  };

  const applyLeftCharacterPanel = (
    img: HTMLImageElement,
    character: CustomCharacterConfig | null,
  ) => {
    if (disposed) return;
    const refBgImg = cachedArtworkImages.get(REAL_OPEN_CARD_URL) ?? null;
    const detected = character
      ? detectCharacterArmRig(img, character.crop ?? DEFAULT_LEFT_CROP, character)
      : null;

    compositeInteriorLeftPanelFromImage(
      img,
      leftCanvas.getContext('2d')!,
      leftMaskCanvas.getContext('2d')!,
      character,
      refBgImg,
      detected?.healRect ?? null,
    );

    if (detected) {
      compositeSleeveTexture(img, sleeveCanvas.getContext('2d')!, detected.sleeveSrcRect);
    } else {
      compositeSleeveTexture(img, sleeveCanvas.getContext('2d')!, null);
    }

    interiorLeftMap.needsUpdate = true;
    interiorLeftFoilMask.needsUpdate = true;
    sleeveMap.needsUpdate = true;
    onArmRigChange?.(detected?.armRig ?? DEFAULT_ARM_RIG);
    onReady?.();
  };

  const setCustomCharacter = (character: CustomCharacterConfig | null) => {
    if (disposed || variant.id !== 'ao-dai-hong') return;
    const prevId = activeCharacter?.id ?? null;
    const nextId = character?.id ?? null;
    if (prevId === nextId) return;

    activeCharacter = character;
    const token = ++characterRequestToken;

    if (!character) {
      loadReferenceCardImage((refImg) => {
        if (disposed || token !== characterRequestToken) return;
        applyLeftCharacterPanel(refImg, null);
      });
      return;
    }

    const customUrl = resolveAssetUrl(character.assetPath);
    loadCardArtworkImage(customUrl, (customImg) => {
      if (disposed || token !== characterRequestToken) return;
      applyLeftCharacterPanel(customImg, character);
    });
  };

  const redrawCalligraphyTextures = () => {
    if (disposed) return;
    const coverCtx = coverCanvas.getContext('2d')!;
    const coverMaskCtx = coverMaskCanvas.getContext('2d')!;
    coverMaskCtx.setTransform(0.5, 0, 0, 0.5, 0, 0);
    drawFrontCover(coverCtx, coverMaskCtx, variant);
    coverMap.needsUpdate = true;
    coverFoilMask.needsUpdate = true;

    drawBackCover(backCanvas.getContext('2d')!, variant);
    backMap.needsUpdate = true;

    const baseRefImg = cachedArtworkImages.get(REAL_OPEN_CARD_URL);
    if (variant.id === 'ao-dai-hong' && baseRefImg) {
      const rig = compositePhotoFaithfulAoDaiHong(
        baseRefImg,
        leftCanvas.getContext('2d')!,
        leftMaskCanvas.getContext('2d')!,
        rightCanvas.getContext('2d')!,
        rightMaskCanvas.getContext('2d')!,
        sleeveCanvas.getContext('2d')!,
        variant,
        getActiveCustomImg(),
        activeCharacter,
      );
      interiorLeftMap.needsUpdate = true;
      interiorLeftFoilMask.needsUpdate = true;
      interiorRightMap.needsUpdate = true;
      interiorRightFoilMask.needsUpdate = true;
      sleeveMap.needsUpdate = true;
      onArmRigChange?.(rig);
    } else {
      const rightMaskCtx = rightMaskCanvas.getContext('2d')!;
      rightMaskCtx.setTransform(0.5, 0, 0, 0.5, 0, 0);
      drawInteriorRightProcedural(rightCanvas.getContext('2d')!, rightMaskCtx, variant);
      interiorRightMap.needsUpdate = true;
      interiorRightFoilMask.needsUpdate = true;
    }
    onReady?.();
  };

  // For the hero default variant (Áo Dài Hồng), composite the EXACT real artwork from 1_ccf56cf6.webp
  // (plus the active custom character face + auto-matched arm rig if the link/name matched one on load!)
  if (variant.id === 'ao-dai-hong') {
    loadReferenceCardImage((img) => {
      if (disposed) return;
      const rig = compositePhotoFaithfulAoDaiHong(
        img,
        leftCanvas.getContext('2d')!,
        leftMaskCanvas.getContext('2d')!,
        rightCanvas.getContext('2d')!,
        rightMaskCanvas.getContext('2d')!,
        sleeveCanvas.getContext('2d')!,
        variant,
        getActiveCustomImg(),
        activeCharacter,
      );
      interiorLeftMap.needsUpdate = true;
      interiorLeftFoilMask.needsUpdate = true;
      interiorRightMap.needsUpdate = true;
      interiorRightFoilMask.needsUpdate = true;
      sleeveMap.needsUpdate = true;
      onArmRigChange?.(rig);
      onReady?.();
    });

    if (initialCustomCharacter) {
      const token = ++characterRequestToken;
      const customUrl = resolveAssetUrl(initialCustomCharacter.assetPath);
      loadCardArtworkImage(customUrl, (customImg) => {
        if (disposed || token !== characterRequestToken) return;
        applyLeftCharacterPanel(customImg, initialCustomCharacter);
      });
    }
  }

  // Ensure Vietnamese calligraphic Google Fonts are fully loaded before finalizing canvas textures
  if (typeof document !== 'undefined' && 'fonts' in document) {
    void Promise.all([
      document.fonts.load('700 48px "Charm"', 'Tết Vạn Sự Như Ý Chúc Mừng Năm Mới Lì Xì'),
      document.fonts.load('italic 700 48px "Playfair Display"', 'Tết Lì Xì'),
      document.fonts.ready,
    ])
      .then(() => redrawCalligraphyTextures())
      .catch(() => {
        /* fallback font already painted */
      });
  }

  return {
    coverMap,
    coverFoilMask,
    interiorLeftMap,
    interiorLeftFoilMask,
    interiorRightMap,
    interiorRightFoilMask,
    backMap,
    sleeveMap,
    setCustomCharacter,
    dispose: () => {
      disposed = true;
      coverMap.dispose();
      coverFoilMask.dispose();
      interiorLeftMap.dispose();
      interiorLeftFoilMask.dispose();
      interiorRightMap.dispose();
      interiorRightFoilMask.dispose();
      backMap.dispose();
      sleeveMap.dispose();
    },
  };
}

/** Creates shared tactile paper bump, woven linen studio tabletop, contact/pop-out shadows, and petals */
export function createSharedCardTextures(maxAnisotropy: number): SharedCardTextures {
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  // Fine tactile cotton-rag paper fibers + subtle embossed linen crosshatch for crisp raking-light detail
  for (let y = 0; y < 512; y += 6) {
    bctx.fillStyle = y % 12 === 0 ? 'rgba(110,110,110,0.34)' : 'rgba(148,148,148,0.28)';
    bctx.fillRect(0, y, 512, 2);
  }
  for (let x = 0; x < 512; x += 6) {
    bctx.fillStyle = x % 12 === 0 ? 'rgba(114,114,114,0.28)' : 'rgba(144,144,144,0.24)';
    bctx.fillRect(x, 0, 2, 512);
  }
  for (let i = 0; i < 7200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const len = 3 + rand() * 14;
    const ang = rand() * Math.PI * 2;
    const shade = Math.floor(96 + rand() * 68);
    bctx.strokeStyle = `rgb(${shade},${shade},${shade})`;
    bctx.lineWidth = 0.85 + rand() * 0.85;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bctx.stroke();
  }
  const paperBumpMap = new THREE.CanvasTexture(bumpCanvas);
  paperBumpMap.wrapS = THREE.RepeatWrapping;
  paperBumpMap.wrapT = THREE.RepeatWrapping;
  paperBumpMap.repeat.set(2.5, 3.8);
  paperBumpMap.anisotropy = maxAnisotropy;

  // Deep studio floating contact shadow anchoring the card in the spotlight
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 512;
  shadowCanvas.height = 512;
  const sctx = shadowCanvas.getContext('2d')!;
  const sGrad = sctx.createRadialGradient(256, 256, 22, 256, 256, 240);
  sGrad.addColorStop(0, 'rgba(22, 4, 4, 0.78)');
  sGrad.addColorStop(0.45, 'rgba(28, 6, 6, 0.42)');
  sGrad.addColorStop(1, 'rgba(28, 6, 6, 0.0)');
  sctx.fillStyle = sGrad;
  sctx.fillRect(0, 0, 512, 512);
  const contactShadowMap = new THREE.CanvasTexture(shadowCanvas);

  // Rich dynamic drop shadow projected onto the interior right panel behind the popped-out hand & 500K note
  const popShadowCanvas = document.createElement('canvas');
  popShadowCanvas.width = 512;
  popShadowCanvas.height = 512;
  const psc = popShadowCanvas.getContext('2d')!;
  const psGrad = psc.createRadialGradient(256, 256, 28, 256, 256, 242);
  psGrad.addColorStop(0, 'rgba(26, 2, 5, 0.76)');
  psGrad.addColorStop(0.55, 'rgba(30, 2, 6, 0.36)');
  psGrad.addColorStop(1, 'rgba(30, 2, 6, 0.0)');
  psc.fillStyle = psGrad;
  psc.fillRect(0, 0, 512, 512);
  const popShadowMap = new THREE.CanvasTexture(popShadowCanvas);

  return {
    paperBumpMap,
    contactShadowMap,
    popShadowMap,
    dispose: () => {
      paperBumpMap.dispose();
      contactShadowMap.dispose();
      popShadowMap.dispose();
    },
  };
}
