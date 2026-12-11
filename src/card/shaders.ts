import * as THREE from 'three';

export interface HoloUniforms {
  uTime: { value: number };
  uFoilMask: { value: THREE.Texture | null };
  uFoilIntensity: { value: number };
  uBendAmount: { value: number };
  uCardWidth: { value: number };
}

export interface BanknoteUniforms {
  uTime: { value: number };
  uOviMask: { value: THREE.Texture | null };
  uShimmerStrength: { value: number };
}

/**
 * Extends MeshStandardMaterial with a rich, physically controlled GLSL Holographic Laser
 * Starburst Diffraction Foil shader that keeps deep ruby-crimson cards saturated (never washed-out pink)
 * while producing crisp view-dependent gold & magenta-rainbow starburst glints on tilt!
 */
export function createHolographicFoilMaterial(options: {
  map: THREE.Texture;
  foilMask: THREE.Texture | null;
  bumpMap: THREE.Texture;
  foilIntensity?: number;
  roughness?: number;
  metalness?: number;
  envMapIntensity?: number;
  enableBend?: boolean;
  cardWidth?: number;
  polygonOffset?: boolean;
}): { material: THREE.MeshStandardMaterial; uniforms: HoloUniforms } {
  const uniforms: HoloUniforms = {
    uTime: { value: 0 },
    uFoilMask: { value: options.foilMask },
    uFoilIntensity: { value: options.foilIntensity ?? 0.55 },
    uBendAmount: { value: 0 },
    uCardWidth: { value: options.cardWidth ?? 2.15 },
  };

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: options.map,
    bumpMap: options.bumpMap,
    bumpScale: 0.014,
    roughness: options.roughness ?? 0.52,
    metalness: options.metalness ?? 0.12,
    // Keep envMapIntensity controlled so RoomEnvironment never bleaches deep dark crimson!
    envMapIntensity: options.envMapIntensity ?? 0.14,
    polygonOffset: options.polygonOffset ?? false,
    polygonOffsetFactor: options.polygonOffset ? -1 : 0,
    polygonOffsetUnits: options.polygonOffset ? -1 : 0,
  });

  const enableBend = Boolean(options.enableBend);

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uFoilMask = uniforms.uFoilMask;
    shader.uniforms.uFoilIntensity = uniforms.uFoilIntensity;
    shader.uniforms.uBendAmount = uniforms.uBendAmount;
    shader.uniforms.uCardWidth = uniforms.uCardWidth;

    shader.vertexShader =
      `
      uniform float uBendAmount;
      uniform float uCardWidth;
      varying vec3 vHoloWorldPos;
      varying vec3 vHoloWorldNormal;
      varying vec2 vHoloUv;
      ` + shader.vertexShader;

    if (enableBend) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float bendFactor = clamp((position.x + uCardWidth * 0.5) / max(uCardWidth, 0.001), 0.0, 1.0);
        transformed.z += uBendAmount * pow(bendFactor, 1.85);
        `,
      );
    }

    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `
      #include <project_vertex>
      vHoloWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vHoloWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
      vHoloUv = uv;
      `,
    );

    shader.fragmentShader =
      `
      uniform float uTime;
      uniform sampler2D uFoilMask;
      uniform float uFoilIntensity;
      varying vec3 vHoloWorldPos;
      varying vec3 vHoloWorldNormal;
      varying vec2 vHoloUv;

      // Luxury burnished-gold, ruby-amber & jewel-violet laser diffraction spectrum (zero milky pastel wash)
      vec3 holoSpectrum(float t) {
        vec3 base = vec3(0.84, 0.54, 0.20);
        vec3 amp = vec3(0.28, 0.28, 0.36);
        vec3 phase = vec3(0.0, 0.14, 0.50);
        return clamp(base + amp * cos(6.28318 * (t + phase)), 0.0, 1.0);
      }

      // Razor-sharp radial firework laser starbursts matching luxury Vietnamese embossed foil cards
      float starburstGrating(vec2 uv, float viewShift) {
        vec2 grid = uv * vec2(4.4, 7.8);
        float row = floor(grid.y);
        grid.x += mod(row, 2.0) * 0.5;
        vec2 cellUv = fract(grid) - 0.5;

        float dist = length(cellUv);
        float angle = atan(cellUv.y, cellUv.x);

        float spokes = pow(abs(cos(angle * 10.0 + viewShift * 1.15)), 24.0);
        float fineSpokes = pow(abs(cos(angle * 20.0 - viewShift * 1.65)), 34.0);
        float radialEnv = smoothstep(0.47, 0.03, dist) * smoothstep(0.012, 0.055, dist);
        float ripple = 0.68 + 0.32 * sin(dist * 38.0 - viewShift * 4.0);
        float centerSpark = smoothstep(0.055, 0.0, dist) * 0.45;

        return radialEnv * (spokes * 0.92 + fineSpokes * 0.55) * ripple + centerSpark;
      }
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
      #include <emissivemap_fragment>
      {
        vec3 N = normalize(vHoloWorldNormal);
        vec3 V = normalize(cameraPosition - vHoloWorldPos);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);

        // Subtle velvet lacquer depth: deep rich shadow at grazing angles, crisp highlight face-on
        diffuseColor.rgb *= mix(0.86, 1.02, smoothstep(0.08, 0.85, ndotv));

        float mask = texture2D(uFoilMask, vHoloUv).r;
        float viewShift = (V.x * 3.1 + V.y * 2.3) + uTime * 0.10;
        float burst = starburstGrating(vHoloUv, viewShift);

        // Fine diagonal studio-light glint ribbon sweeping across the embossed laser foil on tilt
        float diagSweep = exp(-pow((vHoloUv.x * 0.85 + vHoloUv.y * 0.55 - 0.72 - V.x * 0.45) * 4.2, 2.0));
        float huePhase = ndotv * 1.85 + (V.x * 1.15 - V.y * 0.72) + vHoloUv.y * 0.68;
        vec3 prism = holoSpectrum(huePhase);
        vec3 goldTint = vec3(1.0, 0.80, 0.30);
        vec3 holoCol = mix(goldTint, prism, 0.34);

        // Confine emission strictly to the razor-sharp starburst rays (keeps dark crimson rich & saturated!)
        float foilGlow = mask * uFoilIntensity * burst * (0.34 + 1.05 * diagSweep);
        totalEmissiveRadiance += holoCol * foilGlow;
      }
      `,
    );
  };

  material.customProgramCacheKey = () => `tet-holo-foil-v3-${enableBend ? 'bend' : 'flat'}`;

  return { material, uniforms };
}

/**
 * Extends MeshStandardMaterial for the real Vietnamese 500,000 VND polymer banknote:
 * authentic satin polymer finish + crisp Optical Variable Ink (OVI) emerald-to-gold micro-shimmer.
 */
export function createPolymerBanknoteMaterial(options: {
  map: THREE.Texture;
  oviMask: THREE.Texture;
  bumpMap: THREE.Texture;
}): { material: THREE.MeshStandardMaterial; uniforms: BanknoteUniforms } {
  const uniforms: BanknoteUniforms = {
    uTime: { value: 0 },
    uOviMask: { value: options.oviMask },
    uShimmerStrength: { value: 0.16 },
  };

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: options.map,
    bumpMap: options.bumpMap,
    bumpScale: 0.004,
    roughness: 0.52,
    metalness: 0.04,
    envMapIntensity: 0.11,
    side: THREE.FrontSide,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uOviMask = uniforms.uOviMask;
    shader.uniforms.uShimmerStrength = uniforms.uShimmerStrength;

    shader.vertexShader =
      `
      varying vec3 vNoteWorldPos;
      varying vec3 vNoteWorldNormal;
      varying vec2 vNoteUv;
      ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `
      #include <project_vertex>
      vNoteWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vNoteWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
      vNoteUv = uv;
      `,
    );

    shader.fragmentShader =
      `
      uniform float uTime;
      uniform sampler2D uOviMask;
      uniform float uShimmerStrength;
      varying vec3 vNoteWorldPos;
      varying vec3 vNoteWorldNormal;
      varying vec2 vNoteUv;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
      #include <emissivemap_fragment>
      {
        vec3 N = normalize(vNoteWorldNormal);
        vec3 V = normalize(cameraPosition - vNoteWorldPos);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float ovi = texture2D(uOviMask, vNoteUv).r;

        float shift = smoothstep(0.2, 0.85, ndotv + V.x * 0.32);
        vec3 oviColor = mix(vec3(0.24, 0.74, 0.66), vec3(0.92, 0.78, 0.38), shift);
        float glint = pow(max(0.0, sin(ndotv * 4.8 + vNoteUv.x * 4.5 + uTime * 0.25)), 8.0);

        totalEmissiveRadiance += oviColor * ovi * uShimmerStrength * (0.14 + 0.58 * glint);
      }
      `,
    );
  };

  material.customProgramCacheKey = () => 'vnd-500k-polymer-ovi-v2';

  return { material, uniforms };
}
