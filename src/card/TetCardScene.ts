import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArmRig,
  CAMERA_PRESETS,
  CARD_HEIGHT,
  CARD_THICKNESS,
  CARD_WIDTH,
  CameraPresetId,
  DEFAULT_ARM_RIG,
  clamp01,
  computeCardKinematics,
  dampValue,
  evalCubicBezier,
  getResponsiveCameraScale,
} from './kinematics';
import { getCardVariant } from './variants';
import {
  AVAILABLE_BANKNOTE_DENOMINATIONS,
  BanknoteDenominationId,
  BanknoteRandomizer,
} from './banknoteCatalog';
import {
  BanknoteTextureSet,
  SharedBanknoteMaps,
  createBanknoteTexturesByDenomination,
  createSharedBanknoteMaps,
} from './banknoteTexture';
import {
  CardVariantTextureSet,
  SharedCardTextures,
  createSharedCardTextures,
  createVariantTextures,
} from './cardArtworkTextures';
import {
  BanknoteUniforms,
  HoloUniforms,
  createHolographicFoilMaterial,
} from './shaders';
import { SculptedHandAndNote, createSculptedHandAndBanknote } from './sculptedHand';
import { CustomCharacterConfig } from './customCharacters';

export interface SceneCallbacks {
  initialCustomCharacter?: CustomCharacterConfig | null;
  onOpenStateChange?: (isOpen: boolean) => void;
  onOpenProgressChange?: (progress: number, isOpen: boolean) => void;
  onBanknoteLoadStateChange?: (state: 'idle' | 'loading' | 'error') => void;
  onUserInteraction?: () => void;
  onWebGLContextLost?: () => void;
  onWebGLContextRestored?: () => void;
}

const SLEEVE_SEGMENTS_U = 26;
const SLEEVE_SEGMENTS_V = 16;

// Pre-allocated scratch helpers outside render loop (zero GC in tick)
const _scratchVecA = new THREE.Vector3();
const _scratchVecB = new THREE.Vector3();
const _scratchVecC = new THREE.Vector3();
const _scratchEuler = new THREE.Euler();
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();

/** Detects software WebGL directly from an existing context without allocating a second probe context */
function isSoftwareWebGLContext(gl: WebGLRenderingContext | WebGL2RenderingContext | null): boolean {
  if (!gl) return true;
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

/** Creates a transparent WebGLRenderer with graceful fallback if antialias/high-performance is rejected */
function createResilientWebGLRenderer(): THREE.WebGLRenderer {
  const configs: THREE.WebGLRendererParameters[] = [
    { antialias: true, powerPreference: 'high-performance', alpha: true },
    { antialias: false, powerPreference: 'default', alpha: true },
    { antialias: false, alpha: true },
  ];

  let lastErr: unknown = null;
  for (const cfg of configs) {
    try {
      return new THREE.WebGLRenderer(cfg);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error('Unable to initialize WebGLRenderer');
}

/** Builds a realistic rounded-corner beveled cardstock panel slab (matching real die-cut Tết envelopes) */
function createRoundedCardSlab(width: number, height: number, thickness: number, radius = 0.055): THREE.ExtrudeGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = Math.min(radius, hw * 0.25, hh * 0.25);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geom.translate(0, 0, -thickness * 0.5);
  return geom;
}

/** Builds a rounded-corner flat artwork face with exact [0..1, 0..1] planar UVs */
function createRoundedCardFace(width: number, height: number, radius = 0.05): THREE.ShapeGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = Math.min(radius, hw * 0.25, hh * 0.25);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geom = new THREE.ShapeGeometry(shape, 8);
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, (x + hw) / width, (y + hh) / height);
  }
  uv.needsUpdate = true;
  return geom;
}

/**
 * Builds a closed 3D tubular/oval Áo Dài sleeve BufferGeometry.
 * Starts flat & flush against the girl's pink Áo Dài shoulder seam (u = 0) and smoothly
 * rounds into a graceful draped silk sleeve cuff wrapping snugly around the 3D wrist (u = 1)!
 */
function createTubularSleeveGeometry(): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  const vertCount = (SLEEVE_SEGMENTS_U + 1) * (SLEEVE_SEGMENTS_V + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  let uvIdx = 0;
  for (let iu = 0; iu <= SLEEVE_SEGMENTS_U; iu++) {
    const u = iu / SLEEVE_SEGMENTS_U;
    for (let iv = 0; iv <= SLEEVE_SEGMENTS_V; iv++) {
      const v = iv / SLEEVE_SEGMENTS_V;
      // Map front half of circumference cleanly to [0..1] across the floral rose sleeve photo
      const angle = v * Math.PI * 2;
      const mappedV = 0.5 + 0.5 * Math.sin(angle);
      uvs[uvIdx++] = u;
      uvs[uvIdx++] = mappedV;
    }
  }

  const stride = SLEEVE_SEGMENTS_V + 1;
  for (let iu = 0; iu < SLEEVE_SEGMENTS_U; iu++) {
    for (let iv = 0; iv < SLEEVE_SEGMENTS_V; iv++) {
      const a = iu * stride + iv;
      const b = (iu + 1) * stride + iv;
      const c = (iu + 1) * stride + (iv + 1);
      const d = iu * stride + (iv + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  return geom;
}

export class TetCardScene {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmremEnvTex: THREE.Texture | null = null;

  // Textures & materials (single hero Áo Dài Hồng girl character + lazy/staggered VND banknote pool)
  private maxAniso = 1;
  private sharedTextures: SharedCardTextures;
  private sharedBanknoteMaps: SharedBanknoteMaps;
  private banknoteTextureCache = new Map<BanknoteDenominationId, BanknoteTextureSet>();
  private banknoteRandomizer = new BanknoteRandomizer(AVAILABLE_BANKNOTE_DENOMINATIONS);
  private currentBanknoteDenomination: BanknoteDenominationId;
  private banknoteTextures: BanknoteTextureSet;
  private cardTextures: CardVariantTextureSet;

  private holoUniformSets: HoloUniforms[] = [];
  private banknoteUniformSets: BanknoteUniforms[] = [];

  private coverFrontUniforms!: HoloUniforms;
  private interiorLeftUniforms!: HoloUniforms;

  // Scene hierarchy
  private cardRootGroup!: THREE.Group;
  private coverPivotGroup!: THREE.Group;
  private popUpRootGroup!: THREE.Group;
  private sleeveGeometry!: THREE.BufferGeometry;
  private sculptedHand!: SculptedHandAndNote;
  private popShadowMesh!: THREE.Mesh;
  private popShadowMat!: THREE.MeshBasicMaterial;
  private cardDropShadowMesh!: THREE.Mesh;

  // Raycast clickables (entire card + sleeve + sculpted hand + 500K note!)
  private cardClickMeshes: THREE.Object3D[] = [];
  private pointerDownPos = { x: 0, y: 0 };

  // Animation & state
  private targetOpenProgress = 0;
  private currentOpenProgress = 0;
  private openVelocity = 0;
  private lastReportedOpen = -1;
  private elapsedTime = 0;
  private lastTickTime = performance.now();
  private activeArmRig: ArmRig = DEFAULT_ARM_RIG;
  private hasOpenedOnce = false;
  private pendingOpen = false;
  private banknoteRequestId = 0;
  private nextBanknoteDenomination: BanknoteDenominationId | null = null;

  // Camera transition state
  private cameraTransitionActive = false;
  private targetCameraPos = new THREE.Vector3();
  private targetControlsTarget = new THREE.Vector3();
  private currentPreset: CameraPresetId = 'front';

  // Render pacing (on-demand + smooth active motion, paced via afterDraw on software WebGL)
  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private suppressControlChange = false;
  private pendingWidth = 0;
  private pendingHeight = 0;
  private lastWidth = 0;
  private lastHeight = 0;
  private disposed = false;
  private contextLost = false;
  private mountSyncRafId = 0;

  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, callbacks: SceneCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    // 1. Single transparent WebGL renderer with resilient fallback & zero throwaway probe context
    this.renderer = createResilientWebGLRenderer();
    this.isSoftwareGl = isSoftwareWebGLContext(this.renderer.getContext());
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Guard against transient 0x0 initial container dimensions in iframes & mobile Safari
    const width = Math.max(2, container.clientWidth || window.innerWidth || 1024);
    const height = Math.max(2, container.clientHeight || window.innerHeight || 768);
    this.lastWidth = width;
    this.lastHeight = height;
    this.pendingWidth = width;
    this.pendingHeight = height;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // 2. Scene with transparent background + RoomEnvironment studio IBL for holographic & polymer reflections
    this.scene = new THREE.Scene();
    this.rebuildEnvironmentMap();

    // 3. Responsive Camera & OrbitControls (mouse drag/wheel + touch rotate/pinch)
    const aspect = width / height;
    this.camera = new THREE.PerspectiveCamera(34, aspect, 0.1, 70);
    const initialPreset = CAMERA_PRESETS.front;
    const distScale = getResponsiveCameraScale(aspect, false);
    this.camera.position.set(
      initialPreset.target.x + (initialPreset.position.x - initialPreset.target.x) * distScale,
      initialPreset.target.y + (initialPreset.position.y - initialPreset.target.y) * distScale,
      initialPreset.target.z + (initialPreset.position.z - initialPreset.target.z) * distScale,
    );

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(initialPreset.target.x, initialPreset.target.y, initialPreset.target.z);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.enableZoom = true;
    this.controls.enableRotate = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 24.0;
    this.controls.maxPolarAngle = Math.PI * 0.88;
    this.controls.minPolarAngle = Math.PI * 0.12;
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.cameraTransitionActive = false;
    });
    this.controls.addEventListener('change', () => {
      if (!this.suppressControlChange) {
        this.requestRender();
      }
    });

    // 4. Calibrated Rich Studio Lighting Rig (deep velvety crimson, zero washed-out glare)
    this.setupLighting();

    // 5. Textures & Single-Character Composite 3D Card Model (Áo Dài Hồng girl)
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.sharedTextures = createSharedCardTextures(this.maxAniso);
    this.sharedBanknoteMaps = createSharedBanknoteMaps(this.maxAniso);

    this.currentBanknoteDenomination = this.banknoteRandomizer.next();
    this.banknoteTextures = this.getOrCreateBanknoteTextures(this.currentBanknoteDenomination, false);
    this.preloadBanknote(this.banknoteTextures);

    this.cardTextures = createVariantTextures(
      getCardVariant('ao-dai-hong'),
      this.maxAniso,
      () => this.requestRender(),
      callbacks.initialCustomCharacter ?? null,
      (rig) => {
        this.activeArmRig = rig;
        this.requestRender();
      },
    );

    this.buildTetCard();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.applyKinematics(0, 0, 0);
    this.bindEvents();
    this.syncDataAttributes();

    // Synchronous first draw so the card is immediately painted on frame 1 (zero blank flash)
    try {
      this.renderer.render(this.scene, this.camera);
    } catch {
      // Handled by requestRender & context-loss recovery
    }

    this.requestRender();

    // Re-check viewport dimensions on next animation frame in case iframe/mobile layout settled late
    this.mountSyncRafId = requestAnimationFrame(() => {
      this.mountSyncRafId = 0;
      if (!this.disposed) {
        this.handleResize();
        this.requestRender();
      }
    });
  }

  private rebuildEnvironmentMap() {
    try {
      this.pmremEnvTex?.dispose();
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.pmremEnvTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.pmremEnvTex;
      pmrem.dispose();
    } catch {
      // Keep scene renderable with directional/hemisphere lights even if PMREM temporarily fails
      this.scene.environment = null;
    }
  }

  private getOrCreateBanknoteTextures(denom: BanknoteDenominationId, autoStart = true): BanknoteTextureSet {
    let entry = this.banknoteTextureCache.get(denom);
    if (!entry) {
      entry = createBanknoteTexturesByDenomination(
        denom,
        this.maxAniso,
        () => this.requestRender(),
        this.sharedBanknoteMaps,
        autoStart,
      );
      this.banknoteTextureCache.set(denom, entry);
    }
    return entry;
  }

  private preloadBanknote(textures: BanknoteTextureSet) {
    void textures.ensureLoaded().catch((error) => {
      if (!this.disposed) console.error('Unable to preload banknote artwork:', error);
    });
  }

  private setupLighting() {
    // Low warm ambient bounce with deep ruby-mahogany ground fill so dark crimson stays rich and saturated
    const hemi = new THREE.HemisphereLight(0xfff1dc, 0x260808, 0.28);
    this.scene.add(hemi);

    // Cinematic raking side-top key light (avoids flat frontal specular haze while richly sculpting 3D relief!)
    const keyLight = new THREE.DirectionalLight(0xfff1da, 1.15);
    keyLight.position.set(6.8, 5.4, 3.4);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 20;
      const d = 4.6;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    // Warm antique-gold rim light outlining cardstock bevels, sculpted hand & curved polymer banknote edge
    const rimLight = new THREE.DirectionalLight(0xffc668, 0.68);
    rimLight.position.set(-4.8, 3.2, -4.4);
    this.scene.add(rimLight);

    // Restrained low-angle warm fill preserving deep dramatic shadows with zero milky wash on reds
    const fillLight = new THREE.DirectionalLight(0xffe0be, 0.16);
    fillLight.position.set(-5.6, -0.8, 3.0);
    this.scene.add(fillLight);
  }

  private buildTetCard() {
    const tex = this.cardTextures;

    this.cardRootGroup = new THREE.Group();
    this.scene.add(this.cardRootGroup);

    // Deep floating gallery drop shadow grounding the card boldly in the spotlight
    const dropShadowGeo = new THREE.PlaneGeometry(CARD_WIDTH * 1.44, CARD_HEIGHT * 1.18);
    const dropShadowMat = new THREE.MeshBasicMaterial({
      map: this.sharedTextures.contactShadowMap,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    this.cardDropShadowMesh = new THREE.Mesh(dropShadowGeo, dropShadowMat);
    this.cardDropShadowMesh.position.set(CARD_WIDTH * 0.5 + 0.16, -0.15, -0.26);
    this.cardRootGroup.add(this.cardDropShadowMesh);

    // Shared deep imperial dark-crimson cut-cardstock edge material
    const paperEdgeMat = new THREE.MeshStandardMaterial({
      color: 0x5c040e,
      roughness: 0.82,
      metalness: 0.06,
      envMapIntensity: 0.14,
      bumpMap: this.sharedTextures.paperBumpMap,
      bumpScale: 0.014,
    });

    // Rounded-corner die-cut cardstock geometry
    const slabGeo = createRoundedCardSlab(CARD_WIDTH, CARD_HEIGHT, CARD_THICKNESS, 0.055);
    const faceGeo = createRoundedCardFace(CARD_WIDTH - 0.014, CARD_HEIGHT - 0.014, 0.048);

    // --- 1. RIGHT BASE PANEL (spans x in [0, CARD_WIDTH], z centered at 0) ---
    const rightPanelGroup = new THREE.Group();
    this.cardRootGroup.add(rightPanelGroup);

    const rightSlab = new THREE.Mesh(slabGeo, paperEdgeMat);
    rightSlab.position.set(CARD_WIDTH * 0.5, 0, 0);
    rightSlab.castShadow = !this.isSoftwareGl;
    rightSlab.receiveShadow = !this.isSoftwareGl;
    rightPanelGroup.add(rightSlab);
    this.cardClickMeshes.push(rightSlab);

    // Interior Right Face (deep velvety dark-crimson embossed starburst foil + cream "Chúc Mừng Năm Mới" scroll)
    const rightHolo = createHolographicFoilMaterial({
      map: tex.interiorRightMap,
      foilMask: tex.interiorRightFoilMask,
      bumpMap: this.sharedTextures.paperBumpMap,
      foilIntensity: 0.62,
      roughness: 0.82,
      metalness: 0.02,
      envMapIntensity: 0.02,
      polygonOffset: true,
    });
    this.holoUniformSets.push(rightHolo.uniforms);

    const rightFrontMesh = new THREE.Mesh(faceGeo, rightHolo.material);
    rightFrontMesh.position.set(CARD_WIDTH * 0.5, 0, CARD_THICKNESS * 0.5 + 0.007);
    rightFrontMesh.receiveShadow = !this.isSoftwareGl;
    rightPanelGroup.add(rightFrontMesh);

    // Dynamic soft pop-out drop shadow projected onto the interior right panel behind the hand & 500K note
    const popShadowGeo = new THREE.PlaneGeometry(2.1, 1.5);
    this.popShadowMat = new THREE.MeshBasicMaterial({
      map: this.sharedTextures.popShadowMap,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.popShadowMesh = new THREE.Mesh(popShadowGeo, this.popShadowMat);
    this.popShadowMesh.position.set(CARD_WIDTH * 0.58, -0.05, CARD_THICKNESS * 0.5 + 0.012);
    rightPanelGroup.add(this.popShadowMesh);

    // Back Cover Face (facing -Z)
    const backHolo = createHolographicFoilMaterial({
      map: tex.backMap,
      foilMask: tex.coverFoilMask,
      bumpMap: this.sharedTextures.paperBumpMap,
      foilIntensity: 0.58,
      roughness: 0.82,
      metalness: 0.02,
      envMapIntensity: 0.02,
      polygonOffset: true,
    });
    this.holoUniformSets.push(backHolo.uniforms);

    const rightBackMesh = new THREE.Mesh(faceGeo, backHolo.material);
    rightBackMesh.position.set(CARD_WIDTH * 0.5, 0, -CARD_THICKNESS * 0.5 - 0.007);
    rightBackMesh.rotation.y = Math.PI;
    rightPanelGroup.add(rightBackMesh);

    // Subtle 3D folded cardstock spine hinge cylinder at x = 0
    const spineGeo = new THREE.CylinderGeometry(
      CARD_THICKNESS * 0.58,
      CARD_THICKNESS * 0.58,
      CARD_HEIGHT - 0.04,
      12,
    );
    const spineMesh = new THREE.Mesh(spineGeo, paperEdgeMat);
    spineMesh.position.set(0, 0, CARD_THICKNESS * 0.5);
    this.cardRootGroup.add(spineMesh);

    // --- 2. LEFT FRONT COVER PANEL (hinged at spine x = 0, z = +CARD_THICKNESS/2) ---
    this.coverPivotGroup = new THREE.Group();
    this.coverPivotGroup.position.set(0, 0, CARD_THICKNESS * 0.5);
    this.cardRootGroup.add(this.coverPivotGroup);

    const coverSlab = new THREE.Mesh(slabGeo, paperEdgeMat);
    coverSlab.position.set(CARD_WIDTH * 0.5, 0, CARD_THICKNESS * 0.5 + 0.01);
    coverSlab.castShadow = !this.isSoftwareGl;
    coverSlab.receiveShadow = !this.isSoftwareGl;
    this.coverPivotGroup.add(coverSlab);
    this.cardClickMeshes.push(coverSlab);

    // Outside Front Cover Face (deep imperial dark-crimson holographic Nón Lá + Hoa Đào cover)
    const coverHolo = createHolographicFoilMaterial({
      map: tex.coverMap,
      foilMask: tex.coverFoilMask,
      bumpMap: this.sharedTextures.paperBumpMap,
      foilIntensity: 0.68,
      roughness: 0.82,
      metalness: 0.02,
      envMapIntensity: 0.02,
      enableBend: false,
      cardWidth: CARD_WIDTH,
      polygonOffset: true,
    });
    this.coverFrontUniforms = coverHolo.uniforms;
    this.holoUniformSets.push(coverHolo.uniforms);

    const coverFrontMesh = new THREE.Mesh(faceGeo, coverHolo.material);
    coverFrontMesh.position.set(CARD_WIDTH * 0.5, 0, CARD_THICKNESS + 0.017);
    this.coverPivotGroup.add(coverFrontMesh);

    // Inside Left Character Face (EXACT Áo Dài Hồng girl illustration from 1_ccf56cf6.webp!)
    const leftHolo = createHolographicFoilMaterial({
      map: tex.interiorLeftMap,
      foilMask: tex.interiorLeftFoilMask,
      bumpMap: this.sharedTextures.paperBumpMap,
      foilIntensity: 0.24,
      roughness: 0.80,
      metalness: 0.02,
      envMapIntensity: 0.02,
      enableBend: false,
      cardWidth: CARD_WIDTH,
      polygonOffset: true,
    });
    this.interiorLeftUniforms = leftHolo.uniforms;
    this.holoUniformSets.push(leftHolo.uniforms);

    const interiorLeftMesh = new THREE.Mesh(faceGeo, leftHolo.material);
    interiorLeftMesh.position.set(CARD_WIDTH * 0.5, 0, 0.002);
    interiorLeftMesh.rotation.y = Math.PI;
    this.coverPivotGroup.add(interiorLeftMesh);

    // --- 3. 3D POP-UP TUBULAR FLORAL ÁO DÀI SLEEVE, ORGANIC SCULPTED HAND & REAL 500,000 VND NOTE ---
    this.popUpRootGroup = new THREE.Group();
    this.cardRootGroup.add(this.popUpRootGroup);

    // 3A. Closed 3D Tubular Floral Silk Áo Dài Sleeve emerging seamlessly from the girl's shoulder seam
    //     Material roughness/envMapIntensity matched identically to interiorLeftMesh -> zero glossy plastic seam!
    this.sleeveGeometry = createTubularSleeveGeometry();
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.sleeveMap,
      bumpMap: this.sharedTextures.paperBumpMap,
      bumpScale: 0.005,
      roughness: 0.72,
      metalness: 0.02,
      envMapIntensity: 0.035,
      transparent: true,
      side: THREE.DoubleSide,
    });
    const sleeveMesh = new THREE.Mesh(this.sleeveGeometry, sleeveMat);
    sleeveMesh.castShadow = !this.isSoftwareGl;
    sleeveMesh.receiveShadow = !this.isSoftwareGl;
    this.popUpRootGroup.add(sleeveMesh);
    this.cardClickMeshes.push(sleeveMesh);

    // 3B. Organically Sculpted 3D Right Hand Physically Holding & Offering the Real 500,000 VND Note
    this.sculptedHand = createSculptedHandAndBanknote(this.banknoteTextures, !this.isSoftwareGl);
    this.banknoteUniformSets.push(...this.sculptedHand.banknoteUniforms);
    this.popUpRootGroup.add(this.sculptedHand.rootGroup);
    this.cardClickMeshes.push(this.sculptedHand.rootGroup);
  }

  /**
   * Updates the closed 3D tubular Áo Dài sleeve vertices along the live cubic Bézier curve
   * using tangent-orthogonal frames so the sleeve never pinches or shears as it curves forward:
   * - At u = 0 (shoulder seam on girl's pink Áo Dài): feathered & flush against the card face
   *   so it blends seamlessly into her illustrated pink Áo Dài bodice with ZERO cut edge or shiny ridge!
   * - Along u ∈ (0, 1): smoothly swells into a natural draped silk Áo Dài sleeve tapering cleanly
   *   around the slender wrist right behind her gold bangle!
   */
  private updateTubularSleeve(
    p0: { x: number; y: number; z: number },
    p1: { x: number; y: number; z: number },
    p2: { x: number; y: number; z: number },
    p3: { x: number; y: number; z: number },
    handScale: number,
    shoulderRadiusY = DEFAULT_ARM_RIG.shoulderRadiusY,
  ) {
    const pos = this.sleeveGeometry.attributes.position;
    let idx = 0;

    for (let iu = 0; iu <= SLEEVE_SEGMENTS_U; iu++) {
      const u = iu / SLEEVE_SEGMENTS_U;
      const pt = evalCubicBezier(p0, p1, p2, p3, u);

      // Finite-difference curve tangent for natural perpendicular cross-sections (zero shearing!)
      const uPrev = Math.max(0, u - 0.015);
      const uNext = Math.min(1, u + 0.015);
      const ptPrev = evalCubicBezier(p0, p1, p2, p3, uPrev);
      const ptNext = evalCubicBezier(p0, p1, p2, p3, uNext);

      _scratchVecA.set(ptNext.x - ptPrev.x, ptNext.y - ptPrev.y, ptNext.z - ptPrev.z);
      if (_scratchVecA.lengthSq() < 1e-8) {
        _scratchVecA.set(1, 0, 0);
      } else {
        _scratchVecA.normalize();
      }

      // Compute horizontal-depth cross-axis orthogonal to curve tangent & world Y-up
      // Smoothly blend from pure +Z near shoulder (flush against flat card face) to orthogonal tube frame
      const orthoBlend = THREE.MathUtils.smoothstep(u, 0.04, 0.34);
      _scratchVecB.set(-_scratchVecA.z, 0, _scratchVecA.x);
      if (_scratchVecB.lengthSq() < 1e-6) {
        _scratchVecB.set(0, 0, 1);
      } else {
        _scratchVecB.normalize();
      }
      if (_scratchVecB.z < 0) _scratchVecB.negate();

      // Blend depth axis from world +Z (at flat shoulder) -> true perpendicular _scratchVecB
      _scratchVecC.set(
        _scratchVecB.x * orthoBlend,
        0,
        (1 - orthoBlend) + _scratchVecB.z * orthoBlend,
      ).normalize();

      // Anatomical Áo Dài sleeve taper: matched shoulder height -> smooth draped mid-sleeve -> tailored wrist cuff (0.122)
      const cuffTuck = iu === SLEEVE_SEGMENTS_U ? 0.88 : 1.0;
      const ry = (shoulderRadiusY * (1 - u) + 0.122 * u + 0.012 * Math.sin(u * Math.PI)) * (0.72 + 0.28 * handScale) * cuffTuck;
      const volumeRamp = THREE.MathUtils.smoothstep(u, 0.0, 0.36);
      const rz = (0.003 + 0.088 * volumeRamp) * (0.68 + 0.32 * handScale) * cuffTuck;

      // Flush right on interiorLeftMesh at u=0, rounding gently forward as sleeve emerges into 3D space
      const centerZ = pt.z + 0.003 + 0.005 * volumeRamp;

      for (let iv = 0; iv <= SLEEVE_SEGMENTS_V; iv++) {
        const angle = (iv / SLEEVE_SEGMENTS_V) * Math.PI * 2;
        const localY = Math.sin(angle) * ry;
        const localDepth = Math.cos(angle) * rz;
        pos.setXYZ(
          idx,
          pt.x + _scratchVecC.x * localDepth,
          pt.y + localY,
          centerZ + _scratchVecC.z * localDepth,
        );
        idx++;
      }
    }

    pos.needsUpdate = true;
    this.sleeveGeometry.computeVertexNormals();
  }

  private applyKinematics(openProgress: number, openVelocity: number, time: number) {
    const k = computeCardKinematics(openProgress, openVelocity, time * 2.0, this.activeArmRig);

    this.cardRootGroup.position.x = k.cardCenterOffsetX;
    this.coverPivotGroup.rotation.y = k.coverRotationY;

    this.coverFrontUniforms.uBendAmount.value = k.coverFlexAmount;
    this.interiorLeftUniforms.uBendAmount.value = -k.coverFlexAmount;

    // Soft floating card drop shadow smoothly expands & centers as the card opens
    this.cardDropShadowMesh.position.x = CARD_WIDTH * 0.5 * (1 - k.openProgress) + 0.18;
    this.cardDropShadowMesh.scale.set(1.0 + 0.88 * k.openProgress, 1.0, 1);

    this.popUpRootGroup.visible = k.popVisibility > 0.02 && k.handScale > 0.02;
    if (this.popUpRootGroup.visible) {
      this.sculptedHand.rootGroup.position.set(k.handPos.x, k.handPos.y, k.handPos.z);
      this.sculptedHand.rootGroup.rotation.set(k.handRotation.x, k.handRotation.y, k.handRotation.z);
      this.sculptedHand.rootGroup.scale.setScalar(k.handScale);

      // Compute exact rotated wrist cuff center in card-root space so sleeve hugs wrist right behind gold bangle!
      _scratchEuler.set(k.handRotation.x, k.handRotation.y, k.handRotation.z, 'XYZ');
      _scratchVecA.set(-0.042, -0.028, -0.044).multiplyScalar(k.handScale).applyEuler(_scratchEuler);
      const wristTarget = {
        x: k.handPos.x + _scratchVecA.x,
        y: k.handPos.y + _scratchVecA.y,
        z: k.handPos.z + _scratchVecA.z,
      };
      this.updateTubularSleeve(
        k.shoulderPos,
        k.sleeveControl1,
        k.sleeveControl2,
        wristTarget,
        k.handScale,
        this.activeArmRig.shoulderRadiusY,
      );

      // Banknote celebratory unfurl flourish inside the thumb & index grip
      this.sculptedHand.banknotePivot.position.y = 0.02 + k.banknotePopOffsetY;
      this.sculptedHand.banknotePivot.rotation.x = -0.02 + k.banknoteOfferPitch;

      // Dynamic drop shadow on interior right panel behind the leaping hand & 500K note
      const shadowOffsetX = -0.20 * k.handPos.z;
      const shadowOffsetY = -0.22 * k.handPos.z;
      this.popShadowMesh.position.set(
        Math.min(CARD_WIDTH * 0.72, Math.max(0.42, k.handPos.x + 0.50 + shadowOffsetX)),
        k.handPos.y + 0.04 + shadowOffsetY,
        CARD_THICKNESS * 0.5 + 0.012,
      );
      const shadowSpread = 0.72 + 0.40 * k.popFactor;
      this.popShadowMesh.scale.set(shadowSpread, shadowSpread * 0.80, 1);
      this.popShadowMat.opacity = clamp01(k.popVisibility * 0.78);
    } else {
      this.popShadowMat.opacity = 0;
    }
  }

  private bindEvents() {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
    window.addEventListener('pageshow', this.handlePageResume);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
    this.callbacks.onUserInteraction?.();
  };

  private handlePointerUp = (e: PointerEvent) => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    // Allow generous tap tolerance (10px) for mobile fingers while keeping drags strictly for OrbitControls
    if (Math.hypot(dx, dy) > 10) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_pointerNdc, this.camera);

    const hits = _raycaster.intersectObjects(this.cardClickMeshes, true);
    if (hits.length > 0) {
      this.toggleOpen();
    }
  };

  private markAllTexturesForUpload() {
    this.cardTextures.coverMap.needsUpdate = true;
    this.cardTextures.coverFoilMask.needsUpdate = true;
    this.cardTextures.interiorLeftMap.needsUpdate = true;
    this.cardTextures.interiorLeftFoilMask.needsUpdate = true;
    this.cardTextures.interiorRightMap.needsUpdate = true;
    this.cardTextures.interiorRightFoilMask.needsUpdate = true;
    this.cardTextures.backMap.needsUpdate = true;
    this.cardTextures.sleeveMap.needsUpdate = true;
    this.sharedTextures.paperBumpMap.needsUpdate = true;
    this.sharedTextures.contactShadowMap.needsUpdate = true;
    this.sharedTextures.popShadowMap.needsUpdate = true;
    this.sharedBanknoteMaps.polymerOviMask.needsUpdate = true;
    this.sharedBanknoteMaps.paperLusterMask.needsUpdate = true;
    this.sharedBanknoteMaps.polymerBumpMap.needsUpdate = true;
    this.sharedBanknoteMaps.paperBumpMap.needsUpdate = true;
    this.banknoteTextureCache.forEach((tex) => {
      tex.frontMap.needsUpdate = true;
      tex.backMap.needsUpdate = true;
    });
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          const std = m as THREE.MeshStandardMaterial;
          if (std.map) std.map.needsUpdate = true;
          if (std.bumpMap) std.bumpMap.needsUpdate = true;
          std.needsUpdate = true;
        }
      }
    });
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.renderBusy = false;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.callbacks.onWebGLContextLost?.();
  };

  private handleContextRestored = () => {
    if (this.disposed) return;
    this.contextLost = false;
    this.renderBusy = false;
    this.lastTickTime = performance.now();
    this.rebuildEnvironmentMap();
    this.markAllTexturesForUpload();
    this.callbacks.onWebGLContextRestored?.();
    this.handleResize();
    this.requestRender();
  };

  private handleVisibilityChange = () => {
    if (this.disposed || document.visibilityState !== 'visible') return;
    this.handlePageResume();
  };

  private handlePageResume = () => {
    if (this.disposed) return;
    const gl = this.renderer.getContext();
    if (gl && typeof gl.isContextLost === 'function' && gl.isContextLost()) {
      if (!this.contextLost) {
        this.contextLost = true;
        this.callbacks.onWebGLContextLost?.();
      }
      return;
    }
    // Unstick any animation frame or fenceSync timer paused while backgrounded / in Safari bfcache
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.renderBusy = false;
    this.lastTickTime = performance.now();
    this.handleResize();
    this.requestRender();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const rawW = this.container.clientWidth;
    const rawH = this.container.clientHeight;
    // Never shrink WebGL canvas to 0x0 or 1x1 during hidden tabs, iframe transitions, or mobile bar glitches
    if (rawW < 2 || rawH < 2) return;
    if (rawW === this.pendingWidth && rawH === this.pendingHeight) return;
    this.pendingWidth = rawW;
    this.pendingHeight = rawH;
    this.requestRender();
  };

  // --- PUBLIC API ---

  public setTargetOpenProgress(value: number) {
    const nextProgress = clamp01(value);
    const wasOpen = this.targetOpenProgress >= 0.5;
    const isNowOpen = nextProgress >= 0.5;
    this.targetOpenProgress = nextProgress;
    this.syncDataAttributes();
    this.requestRender();
    if (wasOpen !== isNowOpen) {
      this.callbacks.onOpenStateChange?.(isNowOpen);
    }
  }

  public setCustomCharacter(character: CustomCharacterConfig | null) {
    this.cardTextures.setCustomCharacter(character);
  }

  public async setBanknoteDenomination(denomination: BanknoteDenominationId, markInRandomizer = true): Promise<boolean> {
    const requestId = ++this.banknoteRequestId;
    const texSet = this.getOrCreateBanknoteTextures(denomination, false);
    await texSet.ensureLoaded();
    if (this.disposed || requestId !== this.banknoteRequestId) return false;
    if (markInRandomizer) {
      this.banknoteRandomizer.markShown(denomination);
    }
    this.currentBanknoteDenomination = denomination;
    this.banknoteTextures = texSet;
    this.sculptedHand.setBanknoteTextures(texSet);
    this.syncDataAttributes();
    this.requestRender();
    return true;
  }

  public async randomizeBanknote(): Promise<BanknoteDenominationId> {
    const picked = this.banknoteRandomizer.next();
    await this.setBanknoteDenomination(picked, false);
    return picked;
  }

  public toggleOpen() {
    if (this.pendingOpen) {
      this.pendingOpen = false;
      this.banknoteRequestId += 1;
      this.callbacks.onBanknoteLoadStateChange?.('idle');
      return;
    }
    const shouldOpen = this.targetOpenProgress < 0.5;
    if (shouldOpen) {
      const denomination = this.hasOpenedOnce
        ? (this.nextBanknoteDenomination ??= this.banknoteRandomizer.next())
        : this.currentBanknoteDenomination;
      const textures = this.getOrCreateBanknoteTextures(denomination, false);
      this.pendingOpen = true;
      if (!textures.isLoaded()) this.callbacks.onBanknoteLoadStateChange?.('loading');
      const requestId = this.banknoteRequestId + 1;
      void this.setBanknoteDenomination(denomination, false).then((applied) => {
        if (!applied || !this.pendingOpen) return;
        this.pendingOpen = false;
        this.hasOpenedOnce = true;
        this.nextBanknoteDenomination = null;
        this.callbacks.onBanknoteLoadStateChange?.('idle');
        this.setTargetOpenProgress(1);
        this.animateCameraTo('popout');
      }).catch((error) => {
        if (this.disposed || !this.pendingOpen || requestId !== this.banknoteRequestId) return;
        this.pendingOpen = false;
        console.error('Unable to load banknote artwork:', error);
        this.callbacks.onBanknoteLoadStateChange?.('error');
      });
      return;
    }
    this.setTargetOpenProgress(0);
    this.animateCameraTo('front');
    this.nextBanknoteDenomination = this.banknoteRandomizer.next();
    this.preloadBanknote(this.getOrCreateBanknoteTextures(this.nextBanknoteDenomination, false));
  }

  public animateCameraTo(presetId: CameraPresetId) {
    const preset = CAMERA_PRESETS[presetId];
    if (!preset) return;
    this.currentPreset = presetId;

    if (presetId === 'banknote' && this.targetOpenProgress < 0.8) {
      this.setTargetOpenProgress(1);
    }

    const aspect = Math.max(0.35, this.camera.aspect);
    const isCardOpen = this.targetOpenProgress >= 0.5 || presetId === 'popout' || presetId === 'banknote';
    const distScale =
      presetId === 'banknote'
        ? Math.min(1.65, getResponsiveCameraScale(aspect, false))
        : getResponsiveCameraScale(aspect, isCardOpen);

    this.targetControlsTarget.set(preset.target.x, preset.target.y, preset.target.z);
    this.targetCameraPos.set(
      preset.target.x + (preset.position.x - preset.target.x) * distScale,
      preset.target.y + (preset.position.y - preset.target.y) * distScale,
      preset.target.z + (preset.position.z - preset.target.z) * distScale,
    );
    this.cameraTransitionActive = true;

    this.syncDataAttributes();
    this.requestRender();
  }

  public zoomBy(factor: number) {
    this.cameraTransitionActive = false;
    _scratchVecA.copy(this.camera.position).sub(this.controls.target);
    const currentDist = _scratchVecA.length();
    const nextDist = Math.max(
      this.controls.minDistance,
      Math.min(this.controls.maxDistance, currentDist * factor),
    );
    _scratchVecA.setLength(nextDist);
    this.camera.position.copy(this.controls.target).add(_scratchVecA);
    this.controls.update();
    this.requestRender();
  }

  public resetView() {
    this.animateCameraTo(this.targetOpenProgress >= 0.5 ? 'popout' : 'front');
  }

  private syncDataAttributes() {
    this.container.dataset.cardState = this.targetOpenProgress >= 0.5 ? 'open' : 'closed';
    this.container.dataset.openProgress = String(Math.round(this.currentOpenProgress * 100));
    this.container.dataset.cameraPreset = this.currentPreset;
    this.container.dataset.banknote = this.currentBanknoteDenomination;
  }

  // --- PACED RENDER SCHEDULING (Software WebGL Safe) ---

  private afterDraw(cb: () => void) {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.isContextLost === 'function' && gl.isContextLost()) {
        this.frameId = window.setTimeout(cb, 80);
        return;
      }
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!sync) {
          this.frameId = window.setTimeout(cb, 80);
          return;
        }
        gl.flush();
        let polls = 0;
        const poll = () => {
          if (this.disposed || this.contextLost) return;
          polls += 1;
          try {
            const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (state === gl.UNSIGNALED && polls < 120) {
              this.frameId = window.setTimeout(poll, 5);
            } else {
              gl.deleteSync(sync);
              this.frameId = window.setTimeout(cb, 80);
            }
          } catch {
            this.frameId = window.setTimeout(cb, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
        return;
      }
    } catch {
      // Fallback to paced timer
    }
    this.frameId = window.setTimeout(cb, 80);
  }

  public requestRender() {
    if (this.disposed || this.contextLost) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => this.renderFrame());
  }

  private renderFrame() {
    if (this.disposed || this.contextLost) {
      this.renderBusy = false;
      return;
    }
    this.renderDirty = false;

    let needsNextFrame = false;

    try {
      const gl = this.renderer.getContext();
      if (gl && typeof gl.isContextLost === 'function' && gl.isContextLost()) {
        this.contextLost = true;
        this.renderBusy = false;
        this.callbacks.onWebGLContextLost?.();
        return;
      }

      const now = performance.now();
      const rawDt = Math.max(0.001, Math.min((now - this.lastTickTime) / 1000, 0.06));
      this.lastTickTime = now;
      this.elapsedTime += rawDt;

      // 1. Smoothly damp card open progress (crisp snap when settled so closing never lingers)
      const prevOpen = this.currentOpenProgress;
      const diff = Math.abs(this.targetOpenProgress - this.currentOpenProgress);
      if (diff > 0.003) {
        this.currentOpenProgress = dampValue(
          this.currentOpenProgress,
          this.targetOpenProgress,
          this.isSoftwareGl ? 10 : 6.6,
          rawDt,
        );
        this.openVelocity = (this.currentOpenProgress - prevOpen) / rawDt;
      } else {
        this.currentOpenProgress = this.targetOpenProgress;
        this.openVelocity = dampValue(this.openVelocity, 0, 14, rawDt);
      }

      const roundedPct = Math.round(this.currentOpenProgress * 100);
      if (roundedPct !== this.lastReportedOpen) {
        this.lastReportedOpen = roundedPct;
        this.container.dataset.openProgress = String(roundedPct);
        this.callbacks.onOpenProgressChange?.(this.currentOpenProgress, this.targetOpenProgress >= 0.5);
      }

      // 2. Smooth scripted camera transitions (yields immediately to user drag)
      let cameraMoving = false;
      if (this.cameraTransitionActive) {
        const k = this.isSoftwareGl ? 11 : 6.5;
        this.camera.position.x = dampValue(this.camera.position.x, this.targetCameraPos.x, k, rawDt);
        this.camera.position.y = dampValue(this.camera.position.y, this.targetCameraPos.y, k, rawDt);
        this.camera.position.z = dampValue(this.camera.position.z, this.targetCameraPos.z, k, rawDt);

        this.controls.target.x = dampValue(this.controls.target.x, this.targetControlsTarget.x, k, rawDt);
        this.controls.target.y = dampValue(this.controls.target.y, this.targetControlsTarget.y, k, rawDt);
        this.controls.target.z = dampValue(this.controls.target.z, this.targetControlsTarget.z, k, rawDt);

        const posDist = _scratchVecA.copy(this.camera.position).distanceTo(this.targetCameraPos);
        const tgtDist = _scratchVecB.copy(this.controls.target).distanceTo(this.targetControlsTarget);
        if (posDist < 0.015 && tgtDist < 0.015) {
          this.camera.position.copy(this.targetCameraPos);
          this.controls.target.copy(this.targetControlsTarget);
          this.cameraTransitionActive = false;
        } else {
          cameraMoving = true;
        }
      }

      // 3. Update holographic shader uniforms & kinematics
      for (const u of this.holoUniformSets) {
        u.uTime.value = this.elapsedTime;
      }
      for (const u of this.banknoteUniformSets) {
        u.uTime.value = this.elapsedTime;
      }

      // Apply deferred resize right before draw so WebGL canvas is never cleared blank
      if (
        this.pendingWidth >= 2 &&
        this.pendingHeight >= 2 &&
        (this.pendingWidth !== this.lastWidth || this.pendingHeight !== this.lastHeight)
      ) {
        const prevAspect = this.lastHeight > 0 ? this.lastWidth / this.lastHeight : 1;
        this.lastWidth = this.pendingWidth;
        this.lastHeight = this.pendingHeight;
        const nextAspect = this.lastWidth / this.lastHeight;
        this.camera.aspect = nextAspect;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(this.lastWidth, this.lastHeight);
        if (Math.abs(nextAspect - prevAspect) > 0.15) {
          this.animateCameraTo(this.currentPreset);
        }
      }

      this.applyKinematics(this.currentOpenProgress, this.openVelocity, this.elapsedTime);
      this.suppressControlChange = true;
      this.controls.update();
      this.suppressControlChange = false;

      // 4. Draw frame
      this.renderer.render(this.scene, this.camera);

      const transitionActive = diff > 0.001 || Math.abs(this.openVelocity) > 0.01 || cameraMoving;
      needsNextFrame = !this.isSoftwareGl || transitionActive;
    } catch {
      // Never allow an unexpected frame error to permanently wedge renderBusy = true
      this.suppressControlChange = false;
      this.renderBusy = false;
      return;
    }

    const done = () => {
      this.renderBusy = false;
      if (this.disposed || this.contextLost) return;
      if (this.renderDirty || needsNextFrame) {
        this.requestRender();
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(done);
    } else {
      done();
    }
  }

  public dispose() {
    this.disposed = true;
    this.banknoteRequestId += 1;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    if (this.mountSyncRafId) {
      cancelAnimationFrame(this.mountSyncRafId);
      this.mountSyncRafId = 0;
    }

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    window.removeEventListener('pageshow', this.handlePageResume);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.resizeObserver?.disconnect();

    this.controls.dispose();
    this.sharedTextures.dispose();
    this.banknoteTextureCache.forEach((texSet) => texSet.dispose());
    this.banknoteTextureCache.clear();
    this.sharedBanknoteMaps.dispose();
    this.cardTextures.dispose();
    this.sculptedHand.dispose();
    this.pmremEnvTex?.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });

    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
