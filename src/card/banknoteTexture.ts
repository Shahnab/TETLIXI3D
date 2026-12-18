import * as THREE from 'three';
import { BANKNOTE_CATALOG, BanknoteDenominationId } from './banknoteCatalog';
import { resolveAssetUrl } from '../utils/assetUrl';

export interface SharedBanknoteMaps {
  polymerOviMask: THREE.CanvasTexture;
  paperLusterMask: THREE.CanvasTexture;
  polymerBumpMap: THREE.CanvasTexture;
  paperBumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface BanknoteTextureSet {
  denomination: BanknoteDenominationId;
  frontMap: THREE.CanvasTexture;
  backMap: THREE.CanvasTexture;
  oviMaskMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughness: number;
  shimmerStrength: number;
  isLoaded: () => boolean;
  ensureLoaded: () => Promise<void>;
  dispose: () => void;
}

// Genuine high-resolution Vietnamese banknote photos directly in public/assets/:
const REAL_500K_FRONT_RICH_URL = resolveAssetUrl('assets/500000-vietnamese-dong-banknote-obverse-1_e8dbd2a3.webp');
const REAL_500K_BOTH_URL = resolveAssetUrl('assets/hinh-anh-tien-500k-1-to-2-23-15-17-50_752c82d6.webp');
const REAL_500K_BACK_URL = resolveAssetUrl('assets/s-l1600_b75f62be.webp');

interface DualSheetNoteConfig {
  url: string;
  fallbackLabel: string;
  fallbackGradient: [string, string, string, string];
  fallbackTextColor: string;
  filter: string;
  borderColor: string;
  /** Scan regions excluding outer borders and center horizontal divider */
  frontY: [number, number];
  backY: [number, number];
  scanX: [number, number];
}

const DUAL_SHEET_CONFIGS: Record<Exclude<BanknoteDenominationId, '500k'>, DualSheetNoteConfig> = {
  '1k': {
    url: resolveAssetUrl('assets/Vietnam_1_000_Dong__1988__P-106a__UNC_7bd3f7ba.webp'),
    fallbackLabel: '1000',
    fallbackGradient: ['#C8C5A2', '#E2D094', '#D9CE9F', '#B8C0A2'],
    fallbackTextColor: '#4B3E2F',
    filter: 'brightness(1.00) contrast(1.07) saturate(1.10)',
    borderColor: 'rgba(132, 122, 108, 0.34)',
    frontY: [0.02, 0.482],
    backY: [0.518, 0.98],
    scanX: [0.02, 0.98],
  },
  '2k': {
    url: resolveAssetUrl('assets/2K_2d168d1c.webp'),
    fallbackLabel: '2000',
    fallbackGradient: ['#D7C7C1', '#D0C7BE', '#CEB9B6', '#C8B9B3'],
    fallbackTextColor: '#4A3636',
    filter: 'brightness(1.00) contrast(1.07) saturate(1.12)',
    borderColor: 'rgba(132, 122, 108, 0.34)',
    frontY: [0.01, 0.485],
    backY: [0.515, 0.99],
    scanX: [0.01, 0.99],
  },
  '5k': {
    url: resolveAssetUrl('assets/5K_810532e9.webp'),
    fallbackLabel: '5000',
    fallbackGradient: ['#C3CCE0', '#D9D6BE', '#C0CBE0', '#B3C1DB'],
    fallbackTextColor: '#2B3A66',
    filter: 'brightness(1.00) contrast(1.07) saturate(1.10)',
    borderColor: 'rgba(132, 122, 108, 0.34)',
    frontY: [0.03, 0.485],
    backY: [0.515, 0.97],
    scanX: [0.02, 0.98],
  },
  '10k': {
    url: resolveAssetUrl('assets/10K_c78285f4.webp'),
    fallbackLabel: '10.000',
    fallbackGradient: ['#E5CC8A', '#C9D396', '#DFBE8C', '#D4C280'],
    fallbackTextColor: '#5B3420',
    filter: 'brightness(0.97) contrast(1.07) saturate(1.12)',
    borderColor: 'rgba(104, 72, 34, 0.24)',
    frontY: [0.005, 0.492],
    backY: [0.508, 0.995],
    scanX: [0.005, 0.995],
  },
  '50k': {
    url: resolveAssetUrl('assets/50K_e775e3b7.webp'),
    fallbackLabel: '50.000',
    fallbackGradient: ['#E6B6C9', '#E0AFC8', '#E9C3D1', '#DDA8BF'],
    fallbackTextColor: '#752546',
    filter: 'brightness(0.97) contrast(1.07) saturate(1.10)',
    borderColor: 'rgba(116, 44, 76, 0.24)',
    frontY: [0.005, 0.492],
    backY: [0.508, 0.995],
    scanX: [0.005, 0.995],
  },
  '100k': {
    url: resolveAssetUrl('assets/100K_cfe05ff1.webp'),
    fallbackLabel: '100.000',
    fallbackGradient: ['#C5DC88', '#D3DB98', '#C9D68A', '#B8D47C'],
    fallbackTextColor: '#254C28',
    filter: 'brightness(0.97) contrast(1.07) saturate(1.08)',
    borderColor: 'rgba(42, 86, 42, 0.24)',
    frontY: [0.005, 0.492],
    backY: [0.508, 0.995],
    scanX: [0.005, 0.995],
  },
  '200k': {
    url: resolveAssetUrl('assets/200K_974b0057.webp'),
    fallbackLabel: '200.000',
    fallbackGradient: ['#E3C0A2', '#DFBA9B', '#E5C4A7', '#D9B190'],
    fallbackTextColor: '#7B2F23',
    filter: 'brightness(0.97) contrast(1.07) saturate(1.10)',
    borderColor: 'rgba(118, 52, 34, 0.24)',
    // 200K scan has thick dark charcoal top & bottom letterbox bars (~11%); detector strips them cleanly
    frontY: [0.02, 0.492],
    backY: [0.508, 0.98],
    scanX: [0.003, 0.997],
  },
};

/**
 * Resilient cross-browser image loader for static banknote assets:
 * - Omits `crossOrigin` for same-origin relative URLs (`./assets/...`) to avoid Safari/Brave CORS hiccups.
 * - Retries once on transient network failures.
 */
function loadBanknoteImage(
  url: string,
  onLoad: (img: HTMLImageElement) => void,
  maxRetries = 1,
): { trigger: () => Promise<void>; cancel: () => void } {
  let cancelled = false;
  let loaded = false;
  let inFlight: Promise<void> | null = null;
  let retryTimer = 0;
  let timeout = 0;
  let currentImage: HTMLImageElement | null = null;
  let rejectPending: ((error: Error) => void) | null = null;

  const isCrossOriginUrl = /^https?:\/\//i.test(url) && typeof window !== 'undefined' && !url.startsWith(window.location.origin);

  const trigger = (): Promise<void> => {
    if (cancelled) return Promise.reject(new Error(`Banknote image loading cancelled: ${url}`));
    if (loaded) return Promise.resolve();
    if (inFlight) return inFlight;

    inFlight = new Promise<void>((resolve, reject) => {
      rejectPending = reject;
      const startLoad = (attempt: number) => {
        const img = new Image();
        currentImage = img;
        img.decoding = 'async';
        if (isCrossOriginUrl) img.crossOrigin = 'anonymous';

        const clearImage = () => {
          window.clearTimeout(timeout);
          img.onload = null;
          img.onerror = null;
          currentImage = null;
        };
        const fail = () => {
          clearImage();
          if (attempt < maxRetries) {
            retryTimer = window.setTimeout(() => startLoad(attempt + 1), 300);
          } else {
            reject(new Error(`Unable to load banknote image: ${url}`));
          }
        };

        img.onload = () => {
          clearImage();
          if (!(img.naturalWidth || img.width) || !(img.naturalHeight || img.height)) {
            fail();
            return;
          }
          try {
            onLoad(img);
            loaded = true;
            resolve();
          } catch (error) {
            reject(error);
          }
        };
        img.onerror = fail;
        timeout = window.setTimeout(fail, 10000);
        img.src = url;
      };
      startLoad(0);
    }).finally(() => {
      inFlight = null;
      rejectPending = null;
    });
    return inFlight;
  };

  const cancel = () => {
    cancelled = true;
    window.clearTimeout(retryTimer);
    window.clearTimeout(timeout);
    if (currentImage) {
      currentImage.onload = null;
      currentImage.onerror = null;
      currentImage = null;
    }
    rejectPending?.(new Error(`Banknote image loading cancelled: ${url}`));
  };

  return { trigger, cancel };
}

/**
 * Automatically detects the exact banknote content bounding rectangle inside a scanned photo,
 * cleanly ignoring BOTH pure white margins AND black/charcoal outer frames or letterbox bars.
 * Uses a compact probe canvas and try/catch fallback so Safari/mobile memory or canvas restrictions
 * can never interrupt banknote rendering.
 */
function detectBanknoteBounds(
  img: HTMLImageElement,
  yStartFrac = 0,
  yEndFrac = 1,
  xStartFrac = 0,
  xEndFrac = 1,
  pad = 3,
): { sx: number; sy: number; sw: number; sh: number } {
  const iw = img.naturalWidth || img.width || 800;
  const ih = img.naturalHeight || img.height || 800;
  const fallbackRect = {
    sx: Math.floor(iw * xStartFrac),
    sy: Math.floor(ih * yStartFrac),
    sw: Math.max(16, Math.floor(iw * (xEndFrac - xStartFrac))),
    sh: Math.max(16, Math.floor(ih * (yEndFrac - yStartFrac))),
  };

  try {
    // Downscale probe to max 512px to stay ultra-lightweight on mobile & Safari Canvas2D budgets
    const scale = Math.min(1, 512 / Math.max(iw, ih));
    const pw = Math.max(16, Math.round(iw * scale));
    const ph = Math.max(16, Math.round(ih * scale));

    const probe = document.createElement('canvas');
    probe.width = pw;
    probe.height = ph;
    const pctx = probe.getContext('2d', { willReadFrequently: true });
    if (!pctx) return fallbackRect;
    pctx.drawImage(img, 0, 0, pw, ph);

    const xMinScan = Math.floor(pw * xStartFrac);
    const xMaxScan = Math.ceil(pw * xEndFrac) - 1;
    const yMinScan = Math.floor(ph * yStartFrac);
    const yMaxScan = Math.ceil(ph * yEndFrac) - 1;
    const scanW = Math.max(1, xMaxScan - xMinScan + 1);
    const scanH = Math.max(1, yMaxScan - yMinScan + 1);
    const data = pctx.getImageData(xMinScan, yMinScan, scanW, scanH).data;

    // Content pixel: opaque, neither white margin (>=242) nor dark black/charcoal frame/letterbox (<=52)
    const isContent = (x: number, y: number): boolean => {
      const idx = (y * scanW + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];
      if (a <= 128) return false;
      const isNearWhite = r >= 242 && g >= 242 && b >= 242;
      const isNearBlack = r <= 52 && g <= 52 && b <= 52;
      return !isNearWhite && !isNearBlack;
    };

    let top = 0;
    let bottom = scanH - 1;
    let left = 0;
    let right = scanW - 1;

    const minRowContent = Math.max(6, Math.floor(scanW * 0.18));
    for (let y = 0; y < scanH; y++) {
      let count = 0;
      for (let x = 0; x < scanW; x += 2) {
        if (isContent(x, y)) count += 2;
      }
      if (count >= minRowContent) {
        top = y;
        break;
      }
    }
    for (let y = scanH - 1; y >= top; y--) {
      let count = 0;
      for (let x = 0; x < scanW; x += 2) {
        if (isContent(x, y)) count += 2;
      }
      if (count >= minRowContent) {
        bottom = y;
        break;
      }
    }

    const bandH = Math.max(1, bottom - top + 1);
    const minColContent = Math.max(4, Math.floor(bandH * 0.25));
    for (let x = 0; x < scanW; x++) {
      let count = 0;
      for (let y = top; y <= bottom; y += 2) {
        if (isContent(x, y)) count += 2;
      }
      if (count >= minColContent) {
        left = x;
        break;
      }
    }
    for (let x = scanW - 1; x >= left; x--) {
      let count = 0;
      for (let y = top; y <= bottom; y += 2) {
        if (isContent(x, y)) count += 2;
      }
      if (count >= minColContent) {
        right = x;
        break;
      }
    }

    // Map detected bounds back to full natural image coordinates
    const invScale = 1 / scale;
    const rawSx = Math.round((xMinScan + left) * invScale) + pad;
    const rawSy = Math.round((yMinScan + top) * invScale) + pad;
    const rawRight = Math.round((xMinScan + right) * invScale) - pad;
    const rawBottom = Math.round((yMinScan + bottom) * invScale) - pad;

    const sx = Math.max(0, Math.min(iw - 16, rawSx));
    const sy = Math.max(0, Math.min(ih - 16, rawSy));
    const sw = Math.max(16, Math.min(iw - sx, rawRight - sx + 1));
    const sh = Math.max(16, Math.min(ih - sy, rawBottom - sy + 1));

    // Guard against degenerate crop (e.g. if an image failed to decode properly)
    if (sw < iw * 0.35 || sh < ih * 0.15) {
      return fallbackRect;
    }

    return { sx, sy, sw, sh };
  } catch {
    return fallbackRect;
  }
}

/** Draws a full-bleed polymer banknote face onto target canvas with ZERO white borders */
function drawFullBleedBanknoteFace(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  bounds: { sx: number; sy: number; sw: number; sh: number },
  W: number,
  H: number,
  filter = 'brightness(0.95) contrast(1.08) saturate(1.14)',
  borderColor = 'rgba(26, 58, 76, 0.26)',
) {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.filter = filter;
  ctx.drawImage(img, bounds.sx, bounds.sy, bounds.sw, bounds.sh, 0, 0, W, H);
  ctx.restore();

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, W - 2, H - 2);
}

/** Draws a classic cotton-paper banknote face preserving its authentic crisp white paper margin on all 4 sides */
function drawPaperBanknoteFaceWithBorder(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  bounds: { sx: number; sy: number; sw: number; sh: number },
  W: number,
  H: number,
  filter = 'brightness(1.0) contrast(1.07) saturate(1.10)',
  borderColor = 'rgba(132, 122, 108, 0.34)',
) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#FAF8F2';
  ctx.fillRect(0, 0, W, H);

  // Uniform physical cotton-paper white margin on all 4 sides
  const marginX = Math.round(W * 0.025);
  const marginY = Math.round(marginX); // Same pixel width on X and Y -> identical physical mm border on all 4 sides!
  const innerW = W - marginX * 2;
  const innerH = H - marginY * 2;

  // Multiply onto cotton-paper base so scanned white corners around ornate scrolls blend invisibly
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.filter = filter;
  ctx.drawImage(img, bounds.sx, bounds.sy, bounds.sw, bounds.sh, marginX, marginY, innerW, innerH);
  ctx.restore();

  // Crisp subtle cut-paper edge hairline
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, W - 2, H - 2);
}

/** Shared polymer OVI & transparent lotus/cloud window shimmer mask */
function createPolymerOviMask(maxAnisotropy: number): THREE.CanvasTexture {
  const oviCanvas = document.createElement('canvas');
  oviCanvas.width = 512;
  oviCanvas.height = 220;
  const octx = oviCanvas.getContext('2d')!;
  octx.fillStyle = '#080808';
  octx.fillRect(0, 0, 512, 220);

  octx.fillStyle = '#c8c8c8';
  octx.beginPath();
  octx.ellipse(45, 138, 22, 28, 0, 0, Math.PI * 2);
  octx.fill();
  octx.fillStyle = '#ffffff';
  octx.beginPath();
  octx.ellipse(444, 132, 46, 32, 0, 0, Math.PI * 2);
  octx.fill();
  octx.fillStyle = '#808080';
  octx.fillRect(80, 148, 165, 38);
  octx.fillRect(400, 14, 96, 26);
  octx.fillRect(458, 52, 34, 34);

  const oviMaskMap = new THREE.CanvasTexture(oviCanvas);
  oviMaskMap.anisotropy = maxAnisotropy;
  return oviMaskMap;
}

/** Subtle matte intaglio luster mask for cotton-paper banknotes (1K, 2K, 5K) */
function createPaperLusterMask(maxAnisotropy: number): THREE.CanvasTexture {
  const oviCanvas = document.createElement('canvas');
  oviCanvas.width = 256;
  oviCanvas.height = 110;
  const octx = oviCanvas.getContext('2d')!;
  octx.fillStyle = '#0c0c0c';
  octx.fillRect(0, 0, 256, 110);
  octx.fillStyle = '#363636';
  octx.fillRect(36, 52, 82, 24);
  octx.fillRect(204, 8, 40, 16);

  const oviMaskMap = new THREE.CanvasTexture(oviCanvas);
  oviMaskMap.anisotropy = maxAnisotropy;
  return oviMaskMap;
}

/** Shared intaglio raised ink & crisp fold crease bump map */
function createBanknoteBumpMap(maxAnisotropy: number, isPaper: boolean): THREE.CanvasTexture {
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 220;
  const mctx = bumpCanvas.getContext('2d')!;
  mctx.fillStyle = '#808080';
  mctx.fillRect(0, 0, 512, 220);

  mctx.strokeStyle = isPaper ? 'rgba(218, 214, 206, 0.28)' : 'rgba(210, 210, 210, 0.24)';
  mctx.lineWidth = 1;
  for (let y = 8; y < 212; y += 3) {
    mctx.beginPath();
    mctx.moveTo(8, y);
    mctx.lineTo(504, y);
    mctx.stroke();
  }
  const creaseGrad = mctx.createLinearGradient(238, 0, 266, 0);
  creaseGrad.addColorStop(0, '#808080');
  creaseGrad.addColorStop(0.5, isPaper ? '#b6b6b6' : '#b0b0b0');
  creaseGrad.addColorStop(1, '#808080');
  mctx.fillStyle = creaseGrad;
  mctx.fillRect(238, 0, 28, 220);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;
  return bumpMap;
}

/**
 * Creates one shared set of OVI shimmer masks and intaglio bump maps reused across all
 * 8 VND banknote denominations, preventing redundant Canvas2D & GPU texture allocations.
 */
export function createSharedBanknoteMaps(maxAnisotropy: number): SharedBanknoteMaps {
  const polymerOviMask = createPolymerOviMask(maxAnisotropy);
  const paperLusterMask = createPaperLusterMask(maxAnisotropy);
  const polymerBumpMap = createBanknoteBumpMap(maxAnisotropy, false);
  const paperBumpMap = createBanknoteBumpMap(maxAnisotropy, true);

  return {
    polymerOviMask,
    paperLusterMask,
    polymerBumpMap,
    paperBumpMap,
    dispose: () => {
      polymerOviMask.dispose();
      paperLusterMask.dispose();
      polymerBumpMap.dispose();
      paperBumpMap.dispose();
    },
  };
}

/**
 * Composites the rich, deeply colored 500K obverse photo (`500000-vietnamese-dong-banknote-obverse-1`)
 * and seamlessly replaces ONLY its bottom-right watermark strip using the clean, tone-matched
 * bottom-right corner from the dual-sheet obverse photo.
 */
function compositeRichWatermarkFreeObverse(
  fctx: CanvasRenderingContext2D,
  richFrontImg: HTMLImageElement,
  dualImg: HTMLImageElement | null,
  W: number,
  H: number,
) {
  const richBounds = {
    sx: 2,
    sy: 2,
    sw: (richFrontImg.naturalWidth || richFrontImg.width) - 4,
    sh: (richFrontImg.naturalHeight || richFrontImg.height) - 4,
  };
  drawFullBleedBanknoteFace(
    fctx,
    richFrontImg,
    richBounds,
    W,
    H,
    'brightness(0.96) contrast(1.09) saturate(1.14)',
  );

  // Cleanly patch out the bottom-right watermark area (x: 51%..100%, y: 81.5%..100%)
  const patchX = Math.round(W * 0.51);
  const patchY = Math.round(H * 0.815);
  const patchW = W - patchX;
  const patchH = H - patchY;

  if (dualImg) {
    const cleanBounds = detectBanknoteBounds(dualImg, 0.48, 1.0);
    const tempFull = document.createElement('canvas');
    tempFull.width = W;
    tempFull.height = H;
    const tctx = tempFull.getContext('2d')!;
    tctx.filter = 'brightness(0.87) contrast(1.16) saturate(1.22)';
    tctx.drawImage(dualImg, cleanBounds.sx, cleanBounds.sy, cleanBounds.sw, cleanBounds.sh, 0, 0, W, H);
    tctx.filter = 'none';

    const patchCanvas = document.createElement('canvas');
    patchCanvas.width = patchW;
    patchCanvas.height = patchH;
    const pctx = patchCanvas.getContext('2d')!;
    pctx.drawImage(tempFull, patchX, patchY, patchW, patchH, 0, 0, patchW, patchH);

    pctx.fillStyle = 'rgba(132, 186, 174, 0.08)';
    pctx.fillRect(0, 0, patchW, patchH);

    pctx.globalCompositeOperation = 'destination-in';
    const vFade = pctx.createLinearGradient(0, 0, 0, patchH);
    vFade.addColorStop(0.0, 'rgba(255,255,255,0)');
    vFade.addColorStop(0.24, 'rgba(255,255,255,1)');
    vFade.addColorStop(1.0, 'rgba(255,255,255,1)');
    pctx.fillStyle = vFade;
    pctx.fillRect(0, 0, patchW, patchH);

    const hFade = pctx.createLinearGradient(0, 0, patchW, 0);
    hFade.addColorStop(0.0, 'rgba(255,255,255,0)');
    hFade.addColorStop(0.08, 'rgba(255,255,255,1)');
    hFade.addColorStop(1.0, 'rgba(255,255,255,1)');
    pctx.fillStyle = hFade;
    pctx.fillRect(0, 0, patchW, patchH);

    fctx.drawImage(patchCanvas, patchX, patchY);
  }

  fctx.strokeStyle = 'rgba(26, 58, 76, 0.26)';
  fctx.lineWidth = 2;
  fctx.strokeRect(1, 1, W - 2, H - 2);
}

/** Draws an immediate matching-palette fallback before WebP photos finish decoding */
function drawImmediateFallback(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  isBack: boolean,
  gradientStops: [string, string, string, string],
  textColor: string,
  label: string,
  hasWhiteBorder: boolean,
) {
  const m = hasWhiteBorder ? Math.round(W * 0.025) : 0;
  if (hasWhiteBorder) {
    ctx.fillStyle = '#FAF8F2';
    ctx.fillRect(0, 0, W, H);
  }

  const grad = ctx.createLinearGradient(m, 0, W - m, 0);
  grad.addColorStop(0, gradientStops[0]);
  grad.addColorStop(0.32, gradientStops[1]);
  grad.addColorStop(0.65, gradientStops[2]);
  grad.addColorStop(1, gradientStops[3]);
  ctx.fillStyle = grad;
  ctx.fillRect(m, m, W - m * 2, H - m * 2);

  ctx.fillStyle = textColor;
  ctx.font = `700 ${Math.round(W * 0.0215)}px "Be Vietnam Pro", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(
    isBack ? 'NGÂN HÀNG NHÀ NƯỚC VIỆT NAM' : 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
    W * 0.5,
    m + Math.round(H * 0.095),
  );
  ctx.font = `700 ${Math.round(W * 0.056)}px "Playfair Display", Georgia, serif`;
  ctx.fillText(label, isBack ? W * 0.72 : W * 0.34, H - m - Math.round(H * 0.145));
}

/** Computes exact pixel canvas dimensions matching a banknote's official SBV mm aspect ratio */
function getCanvasDimensionsForDenomination(denomination: BanknoteDenominationId): { W: number; H: number } {
  const meta = BANKNOTE_CATALOG[denomination];
  // 1024px wide exceeds all source scans (450-860px) while cutting Canvas2D/WebGL memory by 4x on mobile & Safari
  const W = 1024;
  const H = Math.round(W * (meta.heightMm / meta.widthMm));
  return { W, H };
}

/**
 * Creates photorealistic Vietnamese 500,000 VND polymer banknote textures (152 × 65 mm, full-bleed).
 */
export function createBanknote500kTextures(
  maxAnisotropy: number,
  onReady?: () => void,
  sharedMaps?: SharedBanknoteMaps,
  autoStart = true,
): BanknoteTextureSet {
  const { W, H } = getCanvasDimensionsForDenomination('500k');

  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = W;
  frontCanvas.height = H;
  const fctx = frontCanvas.getContext('2d')!;
  drawImmediateFallback(
    fctx,
    W,
    H,
    false,
    ['#9ECBC2', '#D3C5C0', '#CEBFC9', '#98C4BC'],
    '#1F3558',
    '500.000',
    false,
  );

  const frontMap = new THREE.CanvasTexture(frontCanvas);
  frontMap.colorSpace = THREE.SRGBColorSpace;
  frontMap.anisotropy = maxAnisotropy;

  const backCanvas = document.createElement('canvas');
  backCanvas.width = W;
  backCanvas.height = H;
  const bctx = backCanvas.getContext('2d')!;
  drawImmediateFallback(
    bctx,
    W,
    H,
    true,
    ['#9ECBC2', '#D3C5C0', '#CEBFC9', '#98C4BC'],
    '#1F3558',
    '500.000',
    false,
  );

  const backMap = new THREE.CanvasTexture(backCanvas);
  backMap.colorSpace = THREE.SRGBColorSpace;
  backMap.anisotropy = maxAnisotropy;

  let loadedRichFront: HTMLImageElement | null = null;
  let loadedDualImg: HTMLImageElement | null = null;
  let hasHighResBack = false;
  let disposed = false;

  const refreshFront = () => {
    if (disposed) return;
    if (loadedRichFront) {
      compositeRichWatermarkFreeObverse(fctx, loadedRichFront, loadedDualImg, W, H);
      frontMap.needsUpdate = true;
      onReady?.();
    } else if (loadedDualImg) {
      const frontBounds = detectBanknoteBounds(loadedDualImg, 0.48, 1.0);
      drawFullBleedBanknoteFace(
        fctx,
        loadedDualImg,
        frontBounds,
        W,
        H,
        'brightness(0.88) contrast(1.16) saturate(1.22)',
      );
      frontMap.needsUpdate = true;
      onReady?.();
    }
  };

  const richFrontLoader = loadBanknoteImage(
    REAL_500K_FRONT_RICH_URL,
    (img) => {
      if (disposed) return;
      loadedRichFront = img;
      refreshFront();
    },
    1,
  );

  const dualLoader = loadBanknoteImage(
    REAL_500K_BOTH_URL,
    (img) => {
      if (disposed) return;
      loadedDualImg = img;
      refreshFront();

      if (!hasHighResBack) {
        const backBounds = detectBanknoteBounds(img, 0.0, 0.48);
        drawFullBleedBanknoteFace(bctx, img, backBounds, W, H);
        backMap.needsUpdate = true;
        onReady?.();
      }
    },
    1,
  );

  const backLoader = loadBanknoteImage(
    REAL_500K_BACK_URL,
    (img) => {
      if (disposed) return;
      hasHighResBack = true;
      const backBounds = detectBanknoteBounds(img, 0.0, 1.0);
      drawFullBleedBanknoteFace(bctx, img, backBounds, W, H);
      backMap.needsUpdate = true;
      onReady?.();
    },
    1,
  );

  const ownsAuxMaps = !sharedMaps;
  const oviMaskMap = sharedMaps ? sharedMaps.polymerOviMask : createPolymerOviMask(maxAnisotropy);
  const bumpMap = sharedMaps ? sharedMaps.polymerBumpMap : createBanknoteBumpMap(maxAnisotropy, false);

  let ready = false;
  const ensureLoaded = async () => {
    if (ready) return;
    const results = await Promise.allSettled([
      richFrontLoader.trigger(),
      dualLoader.trigger(),
      backLoader.trigger(),
    ]);
    if (disposed) throw new Error('Banknote texture loading cancelled');
    const failures = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
    if (!loadedDualImg && !(loadedRichFront && hasHighResBack)) {
      throw new AggregateError(failures.map((failure) => failure.reason), 'Unable to load both sides of the 500,000 VND note');
    }
    if (failures.length > 0) {
      console.warn('Some 500,000 VND image sources could not be loaded:', failures.map((failure) => failure.reason));
    }
    ready = true;
  };
  if (autoStart) {
    void ensureLoaded().catch((error) => console.error('Unable to preload banknote artwork:', error));
  }

  return {
    denomination: '500k',
    frontMap,
    backMap,
    oviMaskMap,
    bumpMap,
    roughness: 0.52,
    shimmerStrength: 0.16,
    isLoaded: () => ready,
    ensureLoaded,
    dispose: () => {
      disposed = true;
      richFrontLoader.cancel();
      dualLoader.cancel();
      backLoader.cancel();
      frontMap.dispose();
      backMap.dispose();
      if (ownsAuxMaps) {
        oviMaskMap.dispose();
        bumpMap.dispose();
      }
    },
  };
}

/**
 * Creates photorealistic banknote textures for any dual-sheet VND denomination (1K, 2K, 5K, 10K, 50K, 100K, 200K):
 * - Cotton-paper notes (1K, 2K, 5K) preserve their authentic crisp white cotton-paper borders on all 4 sides.
 * - Polymer notes (10K, 50K, 100K, 200K) render full-bleed edge-to-edge with zero white borders and authentic OVI sheen.
 */
function createDualSheetBanknoteTextures(
  denomination: Exclude<BanknoteDenominationId, '500k'>,
  maxAnisotropy: number,
  onReady?: () => void,
  sharedMaps?: SharedBanknoteMaps,
  autoStart = true,
): BanknoteTextureSet {
  const meta = BANKNOTE_CATALOG[denomination];
  const cfg = DUAL_SHEET_CONFIGS[denomination];
  const { W, H } = getCanvasDimensionsForDenomination(denomination);
  const isPaper = meta.materialKind === 'paper';

  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = W;
  frontCanvas.height = H;
  const fctx = frontCanvas.getContext('2d')!;
  drawImmediateFallback(
    fctx,
    W,
    H,
    false,
    cfg.fallbackGradient,
    cfg.fallbackTextColor,
    cfg.fallbackLabel,
    meta.hasWhiteBorder,
  );

  const frontMap = new THREE.CanvasTexture(frontCanvas);
  frontMap.colorSpace = THREE.SRGBColorSpace;
  frontMap.anisotropy = maxAnisotropy;

  const backCanvas = document.createElement('canvas');
  backCanvas.width = W;
  backCanvas.height = H;
  const bctx = backCanvas.getContext('2d')!;
  drawImmediateFallback(
    bctx,
    W,
    H,
    true,
    cfg.fallbackGradient,
    cfg.fallbackTextColor,
    cfg.fallbackLabel,
    meta.hasWhiteBorder,
  );

  const backMap = new THREE.CanvasTexture(backCanvas);
  backMap.colorSpace = THREE.SRGBColorSpace;
  backMap.anisotropy = maxAnisotropy;

  let loaded = false;
  let disposed = false;

  const loader = loadBanknoteImage(
    cfg.url,
    (img) => {
      if (disposed) return;
      // Paper notes use pad = -1 to keep 100% of ornate edge scrolls inside the white margin;
      // Polymer notes use pad = 3 to shave cleanly inside any dark outer scan hairline with zero border.
      const cropPad = meta.hasWhiteBorder ? -1 : 3;

      const frontBounds = detectBanknoteBounds(
        img,
        cfg.frontY[0],
        cfg.frontY[1],
        cfg.scanX[0],
        cfg.scanX[1],
        cropPad,
      );
      const backBounds = detectBanknoteBounds(
        img,
        cfg.backY[0],
        cfg.backY[1],
        cfg.scanX[0],
        cfg.scanX[1],
        cropPad,
      );

      if (meta.hasWhiteBorder) {
        drawPaperBanknoteFaceWithBorder(fctx, img, frontBounds, W, H, cfg.filter, cfg.borderColor);
        drawPaperBanknoteFaceWithBorder(bctx, img, backBounds, W, H, cfg.filter, cfg.borderColor);
      } else {
        drawFullBleedBanknoteFace(fctx, img, frontBounds, W, H, cfg.filter, cfg.borderColor);
        drawFullBleedBanknoteFace(bctx, img, backBounds, W, H, cfg.filter, cfg.borderColor);
      }

      loaded = true;
      frontMap.needsUpdate = true;
      backMap.needsUpdate = true;
      onReady?.();
    },
    1,
  );

  const ownsAuxMaps = !sharedMaps;
  const oviMaskMap = sharedMaps
    ? isPaper
      ? sharedMaps.paperLusterMask
      : sharedMaps.polymerOviMask
    : isPaper
      ? createPaperLusterMask(maxAnisotropy)
      : createPolymerOviMask(maxAnisotropy);
  const bumpMap = sharedMaps
    ? isPaper
      ? sharedMaps.paperBumpMap
      : sharedMaps.polymerBumpMap
    : createBanknoteBumpMap(maxAnisotropy, isPaper);

  const ensureLoaded = () => loader.trigger();
  if (autoStart) {
    void ensureLoaded().catch((error) => console.error('Unable to preload banknote artwork:', error));
  }

  return {
    denomination,
    frontMap,
    backMap,
    oviMaskMap,
    bumpMap,
    roughness: isPaper ? 0.72 : 0.52,
    shimmerStrength: isPaper ? 0.03 : 0.15,
    isLoaded: () => loaded,
    ensureLoaded,
    dispose: () => {
      disposed = true;
      loader.cancel();
      frontMap.dispose();
      backMap.dispose();
      if (ownsAuxMaps) {
        oviMaskMap.dispose();
        bumpMap.dispose();
      }
    },
  };
}

/**
 * Factory creating the texture set for any supported VND banknote denomination.
 */
export function createBanknoteTexturesByDenomination(
  denomination: BanknoteDenominationId,
  maxAnisotropy: number,
  onReady?: () => void,
  sharedMaps?: SharedBanknoteMaps,
  autoStart = true,
): BanknoteTextureSet {
  if (denomination === '500k') {
    return createBanknote500kTextures(maxAnisotropy, onReady, sharedMaps, autoStart);
  }
  return createDualSheetBanknoteTextures(denomination, maxAnisotropy, onReady, sharedMaps, autoStart);
}
