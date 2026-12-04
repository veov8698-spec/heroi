// =========================================================================
// AAA CINEMATIC POST-PROCESSING PIPELINE (v41 - Unreal Engine 5 Style)
// - ACES Filmic Tone Mapping (Linear HDR Roll-off & Highlight Compression)
// - Cinematic Color Grading com Tons Dourados Naturais (Lift/Gamma/Gain)
// - GTAO / HBAO (View-Space Horizon-Based Contact Shadows via Depth Buffer)
// - Volumetric Lighting com Raios Solares (Screen-Space Crepuscular God Rays)
//   + Oclusao Solar Real por Profundidade + Contorno Avermelhado nas Rochas
// - Bloom Suave e Fisicamente Natural (Soft-Knee Dual-Mip Separable Gaussian)
// - Screen Space Reflections (SSR - View-Space Ray Marching + Fresnel)
// - TAA (Temporal Anti-Aliasing: Halton 8x Sub-Pixel Jitter + Reprojection + 3x3 AABB Clamping)
// - CAS Sharpen (AMD FidelityFX Contrast Adaptive Sharpening)
// - Atmospheric Depth Fog com Profundidade Realista
// - Vignette Extremamente Sutil + Film Grain Quase Imperceptivel
// - Heat Mirage / Laser Refraction / Close-Up Depth of Field (DoF)
// =========================================================================
(function () {
  'use strict';

  const _bufSize = new THREE.Vector2();
  const _projMid = new THREE.Vector3();
  const _projTop = new THREE.Vector3();
  const _pA = new THREE.Vector3();
  const _pB = new THREE.Vector3();
  const _vA = new THREE.Vector3();
  const _vB = new THREE.Vector3();
  const _sunProj = new THREE.Vector3();
  const _horProj = new THREE.Vector3();
  const _camFwd = new THREE.Vector3();
  const _currViewProj = new THREE.Matrix4();
  const _invCurrViewProj = new THREE.Matrix4();
  const _reprojMat = new THREE.Matrix4();

  // Sequencia Halton(2, 3) de 8 amostras em [-0.5 .. +0.5] para TAA sub-pixel jitter
  const HALTON_23 = [
    [0.0000, -0.1667],
    [-0.2500, 0.1667],
    [0.2500, -0.3889],
    [-0.3750, -0.0556],
    [0.1250, 0.2778],
    [-0.1250, -0.2778],
    [0.3750, 0.0556],
    [-0.4375, 0.3889],
  ];

  const QUAD_VERT = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `;

  class HeatDistortionAura {
    constructor(renderer) {
      this.renderer = renderer;
      this.enabled = true;
      this.lowPerfMode = false;
      this.time = 0;
      this.width = 0;
      this.height = 0;
      this.rt = null;
      this.bloomHalfA = null;
      this.bloomHalfB = null;
      this.bloomQuarterA = null;
      this.bloomQuarterB = null;
      this.dofHalfA = null;
      this.dofHalfB = null;
      this.dofFocusDist = 4.5;
      this.dofStrength = 0.0;
      this.prevViewProj = new THREE.Matrix4();
      this.hasPrevViewProj = false;
      this.taaFrame = 0;

      this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const geo = new THREE.PlaneGeometry(2, 2);

      // PASS 1: Extracao de Brilho Fisicamente Natural (Soft-Knee Threshold) + Pre-Filtro Horizontal
      this.brightMat = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          tScene: { value: null },
          uTexel: { value: new THREE.Vector2(1 / 640, 1 / 360) },
          uLaserBoost: { value: 0 },
        },
        vertexShader: QUAD_VERT,
        fragmentShader: `
          uniform sampler2D tScene;
          uniform vec2 uTexel;
          uniform float uLaserBoost;
          varying vec2 vUv;

          vec3 extractBright(vec3 c) {
            float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
            float mx = max(c.r, max(c.g, c.b));
            // Curva Soft-Knee fisicamente natural (sem estourar areia nem criar brilho artificial)
            float knee = smoothstep(0.78, 1.06, max(luma, mx * 0.92));
            // Extrator cromatico seletivo para o Laser carmesim e lava incandescente
            float redExcess = max(0.0, c.r - max(c.g * 1.18, c.b * 1.25));
            float redHot = smoothstep(0.24, 0.68, redExcess) * smoothstep(0.45, 0.85, c.r) * (0.42 + uLaserBoost * 0.85);
            vec3 outC = c * max(knee * 0.88, redHot * 0.90);
            outC += vec3(1.0, 0.14, 0.05) * redHot * (0.16 + uLaserBoost * 0.26);
            return outC;
          }

          void main() {
            vec3 sum = extractBright(texture2D(tScene, vUv).rgb) * 0.32;
            sum += extractBright(texture2D(tScene, vUv + vec2(uTexel.x * 1.5, 0.0)).rgb) * 0.22;
            sum += extractBright(texture2D(tScene, vUv - vec2(uTexel.x * 1.5, 0.0)).rgb) * 0.22;
            sum += extractBright(texture2D(tScene, vUv + vec2(uTexel.x * 3.5, 0.0)).rgb) * 0.12;
            sum += extractBright(texture2D(tScene, vUv - vec2(uTexel.x * 3.5, 0.0)).rgb) * 0.12;
            gl_FragColor = vec4(sum, 1.0);
          }
        `,
      });

      // PASS 2/3/4: Blur Gaussiano Separavel (Dual-Mip Energy-Conserving Bloom)
      this.blurMat = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          tInput: { value: null },
          uDir: { value: new THREE.Vector2(1 / 640, 0) },
        },
        vertexShader: QUAD_VERT,
        fragmentShader: `
          uniform sampler2D tInput;
          uniform vec2 uDir;
          varying vec2 vUv;

          void main() {
            vec3 sum = texture2D(tInput, vUv).rgb * 0.227027;
            sum += texture2D(tInput, vUv + uDir * 1.384615).rgb * 0.316216;
            sum += texture2D(tInput, vUv - uDir * 1.384615).rgb * 0.316216;
            sum += texture2D(tInput, vUv + uDir * 3.230769).rgb * 0.070270;
            sum += texture2D(tInput, vUv - uDir * 3.230769).rgb * 0.070270;
            gl_FragColor = vec4(sum, 1.0);
          }
        `,
      });

      // PASS 5: Compositor Cinematografico AAA (GTAO/HBAO + SSR + Volumetric God Rays + Atmospheric Fog + Bloom + ACES + Color Grading + TAA)
      this.mat = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          tScene: { value: null },
          tDepth: { value: null },
          tDofBlur: { value: null },
          tBloomHalf: { value: null },
          tBloomQuarter: { value: null },
          tHistory: { value: null },
          uHistMix: { value: 0 },
          uTaaBlend: { value: 0 },
          uTaaFrame: { value: 0 },
          uReprojMat: { value: new THREE.Matrix4() },
          uTanHalfFov: { value: new THREE.Vector2(1.0, 0.577) },
          uTime: { value: 0 },
          uHeroUv: { value: new THREE.Vector2(0.5, 0.5) },
          uHeroRadius: { value: new THREE.Vector2(0.11, 0.20) },
          uStrength: { value: 0.0026 },
          uActive: { value: 1.0 },
          uLaserBoost: { value: 0.0 },
          uSpeedStretch: { value: 0.0 },
          uSuper2: { value: 0.0 },
          uSpaceMode: { value: 0.0 },
          uStormIn: { value: 0.0 },
          uTornadoIn: { value: 0.0 },
          uLensDust: { value: 0.0 },
          uMotionBlurAmt: { value: 0.0 },
          uCloudPass: { value: 0.0 },
          uWetLens: { value: 0.0 },
          uJupStorm: { value: 0.0 },
          uImpactFrame: { value: 0.0 },
          uImpactCenter: { value: new THREE.Vector2(0.5, 0.5) },
          uPulseShock: { value: 0.0 },
          uPulseStrength: { value: 0.0 },
          uPulseCenter: { value: new THREE.Vector2(0.5, 0.5) },
          uWindDistort: { value: 0.0 },
          uWarpZoom: { value: 0.0 },
          uRunAccel: { value: 0.0 },
          uBodyHeat: { value: 0.0 },
          uHeroDepth: { value: 4.5 },
          uBeamA: { value: new THREE.Vector2() },
          uBeamB: { value: new THREE.Vector2() },
          uBeamOn: { value: 0.0 },
          uBeamHit: { value: 0.0 },
          uAspect: { value: 1.0 },
          uInvRes: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
          uHasDepth: { value: 0.0 },
          uSunUv: { value: new THREE.Vector2(0.5, 0.65) },
          uSunVis: { value: 0.0 },
          uSunFacing: { value: 0.0 },
          uHorizonY: { value: 0.5 },
          uCamNear: { value: 0.15 },
          uCamFar: { value: 14500.0 },
          uFocusDist: { value: 4.5 },
          uCloseDof: { value: 0.0 },
          uLowPerf: { value: 0.0 },
          uCavernDark: { value: 0.0 },
        },
        vertexShader: QUAD_VERT,
        fragmentShader: `
          uniform sampler2D tScene;
          uniform sampler2D tDepth;
          uniform sampler2D tDofBlur;
          uniform sampler2D tBloomHalf;
          uniform sampler2D tBloomQuarter;
          uniform sampler2D tHistory;
          uniform float uHistMix;
          uniform float uTaaBlend;
          uniform float uTaaFrame;
          uniform mat4 uReprojMat;
          uniform vec2 uTanHalfFov;
          uniform float uTime;
          uniform vec2 uHeroUv;
          uniform vec2 uHeroRadius;
          uniform float uStrength;
          uniform float uActive;
          uniform float uLaserBoost;
          uniform float uSpeedStretch;
          uniform float uSuper2;
          uniform float uSpaceMode;
          uniform float uStormIn;
          uniform float uTornadoIn;
          uniform float uLensDust;
          uniform float uMotionBlurAmt;
          uniform float uCloudPass;
          uniform float uWetLens;
          uniform float uJupStorm;
          uniform float uImpactFrame;
          uniform vec2 uImpactCenter;
          uniform float uPulseShock;
          uniform float uPulseStrength;
          uniform vec2 uPulseCenter;
          uniform float uWindDistort;
          uniform float uWarpZoom;
          uniform float uRunAccel;
          uniform float uBodyHeat;
          uniform float uHeroDepth;
          uniform vec2 uBeamA;
          uniform vec2 uBeamB;
          uniform float uBeamOn;
          uniform float uBeamHit;
          uniform float uAspect;
          uniform vec2 uInvRes;
          uniform float uHasDepth;
          uniform vec2 uSunUv;
          uniform float uSunVis;
          uniform float uSunFacing;
          uniform float uHorizonY;
          uniform float uCamNear;
          uniform float uCamFar;
          uniform float uFocusDist;
          uniform float uCloseDof;
          uniform float uLowPerf;
          uniform float uCavernDark;
          varying vec2 vUv;

          float linearizeDepth(float d) {
            float z = d * 2.0 - 1.0;
            return (2.0 * uCamNear * uCamFar) / max(0.0001, uCamFar + uCamNear - z * (uCamFar - uCamNear));
          }
          float isSkyDepth(float rawD) {
            return step(uCamFar * 0.62, linearizeDepth(rawD));
          }
          vec3 getViewPos(vec2 uvS, float rawD) {
            float z = linearizeDepth(rawD);
            vec2 ndc = uvS * 2.0 - 1.0;
            return vec3(ndc * uTanHalfFov * z, -z);
          }

          float hash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
          }
          float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
              mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
              u.y
            );
          }

          // Curva ACES Filmic Tone Mapping (Krzysztof Narkowicz / UE5 Reference) normalizada no ponto branco
          vec3 acesRaw(vec3 x) {
            const float a = 2.51;
            const float b = 0.03;
            const float c = 2.43;
            const float d = 0.59;
            const float e = 0.14;
            return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
          }
          vec3 applyACESAndGoldenGrading(vec3 srgbCol) {
            // 1) Converte para espaco linear para grading e compressao filmica fisicamente corretos
            vec3 lin = pow(max(srgbCol, vec3(0.0)), vec3(2.2));

            // 2) Cinematic Color Grading com tons dourados naturais (Lift / Gamma / Gain + Split-Toning sutil)
            float lumaLin = dot(lin, vec3(0.2126, 0.7152, 0.0722));
            vec3 shadowTint = vec3(0.985, 0.990, 1.014);
            vec3 midTint    = vec3(1.012, 1.002, 0.986);
            vec3 highTint   = vec3(1.032, 1.008, 0.962);
            float shW = 1.0 - smoothstep(0.0, 0.25, lumaLin);
            float hiW = smoothstep(0.22, 0.90, lumaLin);
            float mdW = max(0.0, 1.0 - shW - hiW * 0.65);
            vec3 gradeMult = shadowTint * shW + midTint * mdW + highTint * hiW;
            lin *= gradeMult;

            // Contraste S-curve muito sutil preservando detalhes nas sombras e altas luzes
            lin = pow(max(lin, vec3(0.0001)), vec3(1.025)) * 1.035;

            // 3) ACES Filmic Highlight Roll-off (preserva meios-tons naturais e comprime altas luzes sem estourar)
            vec3 acesCol = acesRaw(lin * 0.92) / max(acesRaw(vec3(0.92)), vec3(0.001));
            float hiBlend = smoothstep(0.32, 1.15, max(lin.r, max(lin.g, lin.b)));
            vec3 finalLin = mix(clamp(lin, 0.0, 1.0), acesCol, 0.38 + 0.62 * hiBlend);

            // Saturation guard: evita qualquer saturacao artificial exagerada nas altas luzes
            float finalLuma = dot(finalLin, vec3(0.2126, 0.7152, 0.0722));
            finalLin = mix(vec3(finalLuma), finalLin, 0.975);

            return pow(clamp(finalLin, 0.0, 1.0), vec3(1.0 / 2.2));
          }

          void main() {
            vec2 uv = vUv;
            float dRawOrig = uHasDepth > 0.5 ? texture2D(tDepth, vUv).r : 1.0;
            float dLinOrig = linearizeDepth(dRawOrig);
            // Mascara de protecao do personagem em 1o plano: NENHUMA distorcao de fundo afeta o heroi na frente!
            float bgOnlyMask = uHasDepth > 0.5 ? smoothstep(55.0, 145.0, dLinOrig) : 1.0;
            float behindHeroMask = uHasDepth > 0.5 ? smoothstep(14.0, 28.0, dLinOrig) : 1.0;

            // ESTICADA CINEMATOGRAFICA DE TELA NO VOO RAPIDO + DISTORCAO INTENSA DO SUPERSONICO 2!
            vec2 fromCenter = uv - vec2(0.5);
            float r2 = dot(fromCenter, fromCenter);
            float stretch = uSpeedStretch + uSuper2 * 0.65;
            if (stretch > 0.005) {
              float s2Pulse = uSuper2 > 0.01 ? (sin(r2 * 26.0 - uTime * 22.0) * 0.014 * uSuper2 * smoothstep(0.06, 0.36, r2)) : 0.0;
              float warp = 1.0 - r2 * (0.20 * stretch + 0.14 * uSuper2) + s2Pulse;
              uv = clamp(vec2(0.5) + fromCenter * warp, vec2(0.001), vec2(0.999));
            }

            // DISTORCAO VISIVEL DE VENTO AERODINAMICO NO VOO (ondas de ar comprimido passando ao redor do personagem sem borrar o rosto!)
            float windCaBoost = 0.0;
            if (uWindDistort > 0.015) {
              vec2 wAsp = vec2(uAspect, 1.0);
              vec2 wRel = (uv - uHeroUv) * wAsp;
              float wDist = length(wRel);
              float wAng = atan(wRel.y, wRel.x);
              // Protege o centro do herói em 1o plano e cria turbulência aerodinâmica visível nas correntes de ar ao redor e atrás!
              float wShell = smoothstep(0.055, 0.19, wDist) * (1.0 - smoothstep(0.45, 1.05, wDist));
              float wBack = uHasDepth > 0.5 ? smoothstep(uHeroDepth - 0.15, uHeroDepth + 0.85, dLinOrig) : 1.0;
              float wMask = wShell * mix(0.28, 1.0, wBack) * uWindDistort;
              if (wMask > 0.003) {
                float wN1 = noise(vec2(wAng * 5.5, wDist * 14.0 - uTime * 19.0)) - 0.5;
                float wN2 = noise(vec2(wAng * 12.0 + 2.7, wDist * 26.0 - uTime * 28.0)) - 0.5;
                float wWave = sin(wDist * 44.0 - uTime * 30.0 + wN1 * 5.5);
                vec2 wDir = wDist > 1e-4 ? (wRel / wDist) : vec2(1.0, 0.0);
                vec2 wTan = vec2(-wDir.y, wDir.x);
                vec2 wOff = (wDir * (wWave * 0.55 + wN1 * 0.85) + wTan * (wN2 * 0.72)) * (0.0105 * wMask);
                uv = clamp(uv + wOff / wAsp, vec2(0.001), vec2(0.999));
                windCaBoost = wMask * 0.42;
              }
            }

            // ONDA DE CHOQUE REFRATIVA ULTRA-RAPIDA EM VOLTA (disparo do Laser ou Pancada de Vento do Re-impulso de Voo!)
            if (uPulseStrength > 0.01 && uPulseShock > 0.001 && uPulseShock < 0.995) {
              vec2 pAsp = vec2(uAspect, 1.0);
              vec2 pRel = (uv - uPulseCenter) * pAsp;
              float pDist = length(pRel);
              float ringR = mix(0.03, 0.92, uPulseShock);
              float ringW = mix(0.055, 0.115, uPulseShock);
              float ringEnv = exp(-pow((pDist - ringR) / max(0.02, ringW), 2.0));
              float fadeP = (1.0 - uPulseShock) * (1.0 - uPulseShock * 0.35) * uPulseStrength;
              if (ringEnv * fadeP > 0.004 && pDist > 1e-4) {
                vec2 pDir = pRel / pDist;
                float rip = sin((pDist - ringR) * 78.0) * 0.35 + 1.0;
                vec2 pOff = pDir * (0.028 * ringEnv * fadeP * rip);
                uv = clamp(uv - pOff / pAsp, vec2(0.001), vec2(0.999));
                windCaBoost = max(windCaBoost, ringEnv * fadeP * 0.85);
              }
            }

            // MIRAGEM DE CALOR ESCALDANTE LA AO FUNDO NO HORIZONTE (ZERO efeito no personagem e ZERO no espaco!)
            if (bgOnlyMask > 0.01 && uSpaceMode < 0.92) {
              float hDist = uv.y - uHorizonY;
              float horizBand = exp(-hDist * hDist * 210.0) * smoothstep(-0.18, 0.04, hDist + 0.06) * bgOnlyMask * (1.0 - uSpaceMode);
              if (horizBand > 0.01) {
                float hzN = noise(vec2(uv.x * 26.0 + uTime * 0.6, uv.y * 52.0 - uTime * 3.8)) - 0.5;
                float hzWave = sin(uv.y * 135.0 - uTime * 9.5 + hzN * 5.2);
                float sunBoostH = 1.0 + uSunVis * 0.65;
                vec2 hzOff = vec2(hzWave * 0.0018 + hzN * 0.0019, (hzWave * 0.0010 + hzN * 0.0012)) * horizBand * sunBoostH;
                vec2 candUv = clamp(uv + hzOff, vec2(0.001), vec2(0.999));
                // Se o pixel amostrado cair em cima do personagem na frente (<35m), rejeita o deslocamento!
                float candD = uHasDepth > 0.5 ? linearizeDepth(texture2D(tDepth, candUv).r) : 999.0;
                if (candD > 35.0) uv = candUv;
              }
            }

            if (uActive > 0.01 && behindHeroMask > 0.01) {
              vec2 rel = (uv - (uHeroUv + vec2(0.0, uHeroRadius.y * 0.16))) / max(uHeroRadius, vec2(0.02));
              float d = length(rel);
              float outerFade = 1.0 - smoothstep(0.45, 1.55, d);
              float ringWeight = mix(0.0, 1.0, smoothstep(0.52, 0.96, d));
              float mask = outerFade * ringWeight * uActive * behindHeroMask;
              if (mask > 0.002) {
                float rise1 = uv.y * 28.0 - uTime * 5.2;
                float rise2 = uv.y * 54.0 - uTime * 8.4;
                float n1 = noise(vec2(uv.x * 16.0, uv.y * 18.0 - uTime * 2.6)) - 0.5;
                float n2 = noise(vec2(uv.x * 32.0 + 4.1, uv.y * 36.0 - uTime * 4.4)) - 0.5;
                float waveX = sin(rise1 + n1 * 4.5) * 0.55 + sin(rise2 + n2 * 3.8) * 0.25 + n1 * 0.45;
                float waveY = cos(rise1 * 0.75 + n2 * 4.0) * 0.35 + n2 * 0.35;
                vec2 offset = vec2(waveX, waveY) * uStrength * mask;
                vec2 candUv2 = clamp(uv + offset, vec2(0.001), vec2(0.999));
                float candD2 = uHasDepth > 0.5 ? linearizeDepth(texture2D(tDepth, candUv2).r) : 999.0;
                if (candD2 > 14.0) uv = candUv2;
              }
            }

            // ONDA DE CALOR SUAVE EM VOLTA DO PERSONAGEM FERIDO (distorção convectiva subindo ao redor do corpo como se estivesse escaldante!)
            if (uBodyHeat > 0.01 && uActive > 0.01) {
              vec2 hRad = max(uHeroRadius * vec2(1.45, 1.55), vec2(0.055, 0.095));
              vec2 hRel = (uv - (uHeroUv + vec2(0.0, uHeroRadius.y * 0.24))) / hRad;
              // Envelope térmico em gota subindo acima dos ombros e da cabeça do personagem
              vec2 hShape = vec2(hRel.x * mix(1.0, 1.28, smoothstep(0.0, 1.1, hRel.y)), hRel.y * 0.92);
              float hd = length(hShape);
              float hOuter = 1.0 - smoothstep(0.42, 1.38, hd);
              float hRing = smoothstep(0.18, 0.62, hd);
              float hDLin = uHasDepth > 0.5 ? linearizeDepth(texture2D(tDepth, uv).r) : 999.0;
              // Distorce suavemente o ar em volta/atrás do corpo + toque quase imperceptível nas bordas (preserva o rosto 100% nítido!)
              float hAround = uHasDepth > 0.5 ? smoothstep(uHeroDepth - 0.25, uHeroDepth + 0.55, hDLin) : 1.0;
              float hMask = hOuter * mix(hRing * 0.40, 1.0, hAround) * uBodyHeat * uActive;
              if (hMask > 0.003) {
                float hR1 = uv.y * 34.0 - uTime * 4.4;
                float hR2 = uv.y * 68.0 - uTime * 7.2;
                float hn1 = noise(vec2(uv.x * 20.0 + uTime * 0.35, uv.y * 22.0 - uTime * 3.1)) - 0.5;
                float hn2 = noise(vec2(uv.x * 42.0 - uTime * 0.25, uv.y * 46.0 - uTime * 5.2)) - 0.5;
                float hwX = sin(hR1 + hn1 * 5.0) * 0.58 + sin(hR2 + hn2 * 4.0) * 0.26 + hn1 * 0.42;
                float hwY = cos(hR1 * 0.8 + hn2 * 4.2) * 0.34 + hn2 * 0.28;
                // Intensidade suave e cinematográfica (ondulação viva de calor sem borrar o personagem!)
                vec2 hOff = vec2(hwX / max(0.6, uAspect), hwY) * (0.0036 * hMask);
                vec2 hCand = clamp(uv + hOff, vec2(0.001), vec2(0.999));
                float hCandD = uHasDepth > 0.5 ? linearizeDepth(texture2D(tDepth, hCand).r) : 999.0;
                // Evita puxar pixels do corpo do herói para fora criando silhueta dupla
                if (hAround < 0.5 || hCandD > uHeroDepth + 0.15) {
                  uv = hCand;
                }
              }
            }

            // ONDA DE CALOR REFRATIVA SUTIL AO LONGO DO RAIO LASER (reduzida para manter nitidez total!)
            vec2 beamCaOff = vec2(0.0);
            float beamCaMix = 0.0;
            if (uBeamOn > 0.015) {
              vec2 asp = vec2(uAspect, 1.0);
              vec2 pa = (uv - uBeamA) * asp;
              vec2 ba = (uBeamB - uBeamA) * asp;
              float baLen2 = max(0.00001, dot(ba, ba));
              float hB = clamp(dot(pa, ba) / baLen2, 0.0, 1.0);
              vec2 dv = pa - ba * hB;
              float distB = length(dv);
              float wB = mix(0.052, 0.024, hB);
              float innerRing = smoothstep(wB * 0.06, wB * 0.28, distB);
              float outerEnv = 1.0 - smoothstep(wB * 0.22, wB, distB);
              float mB = outerEnv * mix(0.45, 1.0, innerRing) * smoothstep(0.0, 0.03, hB) * uBeamOn;
              if (mB > 0.001) {
                vec2 nrm = distB > 1e-5 ? dv / distB : vec2(0.0, 1.0);
                vec2 tang = vec2(-nrm.y, nrm.x);
                float along = hB * 36.0 - uTime * 23.0;
                float n1 = noise(vec2(along * 0.65, distB * 75.0 - uTime * 8.5)) - 0.5;
                float n2 = noise(vec2(along * 1.35 + 3.7, distB * 145.0 + uTime * 11.0)) - 0.5;
                float wave1 = sin(along * 1.45 + n1 * 5.2);
                float wave2 = cos(along * 2.75 + n2 * 4.4);
                vec2 warpDir = nrm * (0.48 + wave1 * 0.58 + n1 * 0.72) + tang * (wave2 * 0.36 + n2 * 0.55);
                vec2 offB = warpDir * 0.0042 * mB;
                uv = clamp(uv + offB / asp, vec2(0.001), vec2(0.999));
                beamCaOff = (nrm * 0.0012 + offB * 0.22) / asp;
                beamCaMix = max(beamCaMix, clamp(mB * 0.35, 0.0, 0.35));
              }
              float dA = length(pa);
              float mA = (1.0 - smoothstep(0.01, 0.055, dA)) * uBeamOn;
              if (mA > 0.002 && dA > 1e-5) {
                float wA = sin(dA * 95.0 - uTime * 22.0);
                uv = clamp(uv + (pa / dA) * wA * 0.0015 * mA / asp, vec2(0.001), vec2(0.999));
              }
              if (uBeamHit > 0.05) {
                vec2 di = (uv - uBeamB) * asp;
                float dI = length(di);
                float mI = (1.0 - smoothstep(0.0, 0.075, dI)) * uBeamOn * uBeamHit;
                if (mI > 0.001 && dI > 1e-5) {
                  float nI = noise(vec2(atan(di.y, di.x) * 3.0, dI * 45.0 - uTime * 9.0)) - 0.5;
                  float ring = sin(dI * 125.0 - uTime * 28.0 + nI * 4.0);
                  vec2 offI = (di / dI) * (ring * 0.0028 + nI * 0.0015) * mI;
                  uv = clamp(uv + offI / asp, vec2(0.001), vec2(0.999));
                  beamCaOff += (di / dI) * 0.0010 * mI / asp;
                  beamCaMix = max(beamCaMix, clamp(mI * 0.38, 0.0, 0.38));
                }
              }
            }

            vec3 baseCol;
            if (stretch > 0.015 && r2 > 0.025) {
              vec2 dirR = normalize(fromCenter + vec2(0.0001)) * (r2 * (0.017 * stretch + 0.014 * uSuper2));
              vec3 c0 = texture2D(tScene, uv).rgb;
              if (uLowPerf < 0.5) {
                vec3 c1 = texture2D(tScene, clamp(uv - dirR * 0.65, vec2(0.001), vec2(0.999))).rgb;
                vec3 c2 = texture2D(tScene, clamp(uv - dirR * 1.40, vec2(0.001), vec2(0.999))).rgb;
                baseCol = c0 * 0.48 + c1 * 0.32 + c2 * 0.20;
                vec2 caOff = dirR * (0.42 + 0.36 * uSuper2);
                baseCol.r = mix(baseCol.r, texture2D(tScene, clamp(uv + caOff, vec2(0.001), vec2(0.999))).r, min(0.85, 0.55 * stretch + 0.30 * uSuper2));
                baseCol.b = mix(baseCol.b, texture2D(tScene, clamp(uv - caOff, vec2(0.001), vec2(0.999))).b, min(0.85, 0.55 * stretch + 0.30 * uSuper2));
              } else {
                vec3 c1 = texture2D(tScene, clamp(uv - dirR * 0.90, vec2(0.001), vec2(0.999))).rgb;
                baseCol = c0 * 0.65 + c1 * 0.35;
              }
              // Raios de velocidade carmesim nas bordas da tela durante o SUPERSONICO 2!
              if (uSuper2 > 0.02) {
                float radAng = atan(fromCenter.y, fromCenter.x);
                float streakN = noise(vec2(radAng * 18.0, sqrt(r2) * 5.0 - uTime * 28.0));
                float edgeSpeed = smoothstep(0.14, 0.48, r2) * smoothstep(0.56, 0.92, streakN) * uSuper2;
                baseCol += vec3(1.0, 0.14, 0.05) * edgeSpeed * 0.32;
                baseCol += vec3(0.45, 0.04, 0.02) * smoothstep(0.18, 0.52, r2) * uSuper2 * 0.22;
              }
            } else if ((beamCaMix > 0.02 || windCaBoost > 0.02) && uLowPerf < 0.5) {
              baseCol = texture2D(tScene, uv).rgb;
              vec2 totalCa = beamCaOff + normalize(fromCenter + vec2(0.0001)) * (0.0055 * windCaBoost);
              float caAmt = clamp(max(beamCaMix * 0.68, windCaBoost * 0.58), 0.0, 0.82);
              float rS = texture2D(tScene, clamp(uv + totalCa, vec2(0.001), vec2(0.999))).r;
              float bS = texture2D(tScene, clamp(uv - totalCa, vec2(0.001), vec2(0.999))).b;
              baseCol.r = mix(baseCol.r, rS, caAmt);
              baseCol.b = mix(baseCol.b, bS, caAmt);
            } else {
              baseCol = texture2D(tScene, uv).rgb;
            }

            // =========================================================================
            // 0B) MOTION BLUR CINEMATOGRAFICO CONTROLADO (desliga sob carga GPU ou movimentos leves para ZERO engasgo!)
            // =========================================================================
            if (uLowPerf < 0.5 && uMotionBlurAmt > 0.04 && uSuper2 < 0.22 && stretch < 0.045 && uHasDepth > 0.5) {
              float mbRawD = texture2D(tDepth, uv).r;
              vec4 mbClipNow = vec4(uv * 2.0 - 1.0, mbRawD * 2.0 - 1.0, 1.0);
              vec4 mbClipPrev = uReprojMat * mbClipNow;
              if (mbClipPrev.w > 0.0001) {
                vec2 mbPrevUv = (mbClipPrev.xy / mbClipPrev.w) * 0.5 + 0.5;
                vec2 mbVel = (uv - mbPrevUv) * (0.48 * clamp(uMotionBlurAmt, 0.0, 1.0));
                // Protege levemente a silhueta do personagem central para nunca perder nitidez!
                float mbHeroD = length((uv - uHeroUv) / max(uHeroRadius * 1.15, vec2(0.05)));
                float mbMask = mix(0.22, 1.0, smoothstep(0.45, 1.35, mbHeroD));
                mbVel *= mbMask;
                float mbLen = length(mbVel);
                if (mbLen > 0.0006) {
                  float mbClamped = min(mbLen, 0.0175);
                  vec2 mbDir = (mbVel / mbLen) * mbClamped;
                  vec3 mbAcc = baseCol * 0.34;
                  mbAcc += texture2D(tScene, clamp(uv - mbDir * 0.45, vec2(0.001), vec2(0.999))).rgb * 0.22;
                  mbAcc += texture2D(tScene, clamp(uv + mbDir * 0.45, vec2(0.001), vec2(0.999))).rgb * 0.22;
                  mbAcc += texture2D(tScene, clamp(uv - mbDir * 0.95, vec2(0.001), vec2(0.999))).rgb * 0.11;
                  mbAcc += texture2D(tScene, clamp(uv + mbDir * 0.95, vec2(0.001), vec2(0.999))).rgb * 0.11;
                  baseCol = mix(baseCol, mbAcc, smoothstep(0.0006, 0.0045, mbLen));
                }
              }
            }

            // 0B-2) EFEITO DE VELOCIDADE ESPACIAL SUAVE (SEM riscos/linhas artificiais na tela -> apenas motion blur periférico limpo!)
            if (uWarpZoom > 0.01) {
              vec2 wFromC = vUv - vec2(0.5);
              float wRad = length(wFromC * vec2(uAspect, 1.0));
              float wPeriph = smoothstep(0.28, 0.82, wRad) * clamp(uWarpZoom, 0.0, 1.0);
              if (wPeriph > 0.005) {
                vec2 wDir = normalize(wFromC + vec2(0.0001));
                float wStep = 0.014 * wPeriph;
                vec3 wAcc = baseCol * 0.42;
                wAcc += texture2D(tScene, clamp(uv - wDir * wStep * 0.6, vec2(0.001), vec2(0.999))).rgb * 0.26;
                wAcc += texture2D(tScene, clamp(uv - wDir * wStep * 1.3, vec2(0.001), vec2(0.999))).rgb * 0.19;
                wAcc += texture2D(tScene, clamp(uv - wDir * wStep * 2.1, vec2(0.001), vec2(0.999))).rgb * 0.13;
                baseCol = mix(baseCol, wAcc, wPeriph * 0.72);
              }
            }

            // 0B-3) DISTORÇÃO SUTIL DO ESPAÇO/AR AO REDOR DURANTE ACELERAÇÕES DE CORRIDA (pula sob carga GPU!)
            if (uLowPerf < 0.5 && uRunAccel > 0.02 && uSpaceMode < 0.2) {
              vec2 rFromH = (vUv - uHeroUv) / max(uHeroRadius * 1.65, vec2(0.06));
              float rD = length(rFromH);
              float rRing = smoothstep(0.55, 1.05, rD) * (1.0 - smoothstep(1.05, 1.95, rD)) * uRunAccel;
              if (rRing > 0.005) {
                vec2 rOff = normalize(rFromH + vec2(0.0001)) * (0.0038 * rRing * sin(rD * 18.0 - uTime * 24.0));
                vec3 rRefr = texture2D(tScene, clamp(uv + rOff, vec2(0.001), vec2(0.999))).rgb;
                baseCol = mix(baseCol, rRefr, rRing * 0.55);
              }
            }

            // 0C) GOTAS DE AGUA NA LENTE + DESFOQUE ATMOSFERICO AO ATRAVESSAR AS NUVENS SUBINDO PRO ESPACO!
            float wetSpecHighlight = 0.0;
            if (uWetLens > 0.015) {
              vec2 aspW = vec2(uAspect, 1.0);
              vec2 dropOff = vec2(0.0);
              // Camada 1: Gotas medias escorrendo pela lente da camera
              vec2 gUv1 = vUv * aspW * vec2(8.5, 6.2);
              float colId1 = floor(gUv1.x);
              float colRnd1 = hash(vec2(colId1, 17.3));
              gUv1.y += uTime * (0.42 + colRnd1 * 0.55) + colRnd1 * 12.0;
              vec2 cId1 = floor(gUv1);
              vec2 cF1 = fract(gUv1) - 0.5;
              vec2 rnd1 = vec2(hash(cId1), hash(cId1 + vec2(31.7, 11.3)));
              float hasD1 = step(0.42, rnd1.x);
              vec2 dCtr1 = (rnd1 - 0.5) * 0.42;
              vec2 dVec1 = (cF1 - dCtr1) * vec2(1.0, 0.78);
              float dLen1 = length(dVec1);
              float dRad1 = 0.14 + rnd1.y * 0.13;
              float mD1 = smoothstep(dRad1, dRad1 * 0.25, dLen1) * hasD1;
              // Rastro molhado fino atras da gota escorrendo
              float trail1 = smoothstep(0.055, 0.01, abs(cF1.x - dCtr1.x)) * smoothstep(dCtr1.y, dCtr1.y + 0.45, cF1.y) * smoothstep(0.50, dCtr1.y + 0.05, cF1.y) * hasD1 * 0.42;
              dropOff += dVec1 * mD1 * 0.16;
              wetSpecHighlight += pow(clamp(1.0 - length(dVec1 - vec2(-0.04, 0.05)) / max(0.01, dRad1 * 0.7), 0.0, 1.0), 3.0) * mD1;
              wetSpecHighlight += trail1 * 0.18;

              // Camada 2: Micro-goticulas de condensacao na lente
              vec2 gUv2 = vUv * aspW * vec2(18.0, 14.0) + vec2(3.1, uTime * 0.18);
              vec2 cId2 = floor(gUv2);
              vec2 cF2 = fract(gUv2) - 0.5;
              vec2 rnd2 = vec2(hash(cId2 + vec2(9.2, 4.7)), hash(cId2 + vec2(21.4, 7.1)));
              float hasD2 = step(0.55, rnd2.x);
              vec2 dVec2 = cF2 - (rnd2 - 0.5) * 0.5;
              float dLen2 = length(dVec2);
              float dRad2 = 0.12 + rnd2.y * 0.11;
              float mD2 = smoothstep(dRad2, dRad2 * 0.2, dLen2) * hasD2;
              dropOff += dVec2 * mD2 * 0.09;
              wetSpecHighlight += pow(clamp(1.0 - dLen2 / max(0.01, dRad2), 0.0, 1.0), 2.5) * mD2 * 0.55;

              uv = clamp(uv + (dropOff / aspW) * uWetLens, vec2(0.001), vec2(0.999));
              if (dot(dropOff, dropOff) > 0.000001) {
                baseCol = texture2D(tScene, uv).rgb;
              }
              wetSpecHighlight *= uWetLens;
            }

            if (uCloudPass > 0.01) {
              // Desfoque suave 8-tap ao atravessar a camada densa de nuvens subindo para o espaco!
              float cRad = (0.0045 + 0.011 * uCloudPass);
              vec3 cBlur = baseCol * 0.28;
              cBlur += texture2D(tScene, clamp(uv + vec2( cRad,  0.0), vec2(0.001), vec2(0.999))).rgb * 0.12;
              cBlur += texture2D(tScene, clamp(uv + vec2(-cRad,  0.0), vec2(0.001), vec2(0.999))).rgb * 0.12;
              cBlur += texture2D(tScene, clamp(uv + vec2( 0.0,  cRad), vec2(0.001), vec2(0.999))).rgb * 0.12;
              cBlur += texture2D(tScene, clamp(uv + vec2( 0.0, -cRad), vec2(0.001), vec2(0.999))).rgb * 0.12;
              cBlur += texture2D(tScene, clamp(uv + vec2( cRad * 0.7,  cRad * 0.7), vec2(0.001), vec2(0.999))).rgb * 0.06;
              cBlur += texture2D(tScene, clamp(uv + vec2(-cRad * 0.7,  cRad * 0.7), vec2(0.001), vec2(0.999))).rgb * 0.06;
              cBlur += texture2D(tScene, clamp(uv + vec2( cRad * 0.7, -cRad * 0.7), vec2(0.001), vec2(0.999))).rgb * 0.06;
              cBlur += texture2D(tScene, clamp(uv + vec2(-cRad * 0.7, -cRad * 0.7), vec2(0.001), vec2(0.999))).rgb * 0.06;
              baseCol = mix(baseCol, cBlur, clamp(uCloudPass * 0.88, 0.0, 0.88));
              // Gases densos de ENXOFRE AMARELADO cobrindo a visão ao atravessar as nuvens subindo para o espaço (ou carvão em Júpiter!)
              float cWisp1 = noise(vUv * vec2(3.6, 2.6) + vec2(uTime * 0.42, -uTime * 0.62));
              float cWisp2 = noise(vUv * vec2(7.8, 5.4) + vec2(cWisp1 * 2.2 - uTime * 0.55, uTime * 0.38));
              float cWisp = clamp(cWisp1 * 0.55 + cWisp2 * 0.45, 0.0, 1.0);
              vec3 sulfurDark = vec3(0.46, 0.36, 0.055);
              vec3 sulfurMid  = vec3(0.94, 0.78, 0.18);
              vec3 sulfurHot  = vec3(1.00, 0.92, 0.48);
              vec3 cloudVaporDay = mix(sulfurDark, sulfurMid, smoothstep(0.18, 0.72, cWisp));
              cloudVaporDay = mix(cloudVaporDay, sulfurHot, smoothstep(0.68, 0.96, cWisp) * 0.65);
              vec3 cloudVaporJup = mix(vec3(0.035, 0.022, 0.018), vec3(0.16, 0.075, 0.042), cWisp);
              vec3 cloudVapor = mix(cloudVaporDay, cloudVaporJup, clamp(uJupStorm, 0.0, 1.0));
              float vaporStr = mix(0.54 + 0.32 * cWisp, 0.14 + 0.12 * cWisp, clamp(uJupStorm, 0.0, 1.0));
              baseCol = mix(baseCol, cloudVapor, clamp(uCloudPass * vaporStr, 0.0, 0.84));
            }
            if (wetSpecHighlight > 0.005) {
              baseCol += vec3(0.95, 0.92, 0.88) * wetSpecHighlight * 0.42;
            }
            //    + 2) SCREEN SPACE REFLECTIONS (SSR COM RAY-MARCHING EM VIEW-SPACE)
            // =========================================================================
            float dRawCenter = uHasDepth > 0.5 ? texture2D(tDepth, uv).r : 1.0;
            float dLinCenter = linearizeDepth(dRawCenter);
            float centerIsSky = uHasDepth > 0.5 ? isSkyDepth(dRawCenter) : 1.0;
            vec2 pixCoord = floor(vUv / max(uInvRes, vec2(0.0002)));
            float temporalNoise = fract(hash(pixCoord) + uTaaFrame * 0.6180339887);

            // No espaço profundo (uSpaceMode > 0.55), voo rápido ou Super Voo 2 pula GTAO distante e SSR -> ganho massivo de FPS no voo!
            float gtaoMaxDist = (stretch > 0.065 || uMotionBlurAmt > 0.42 || uLowPerf > 0.5) ? 46.0 : 76.0;
            if (uHasDepth > 0.5 && centerIsSky < 0.5 && uSpaceMode < 0.55 && uSuper2 < 0.25 && dLinCenter < gtaoMaxDist) {
              vec3 vPosC = getViewPos(uv, dRawCenter);
              // Reconstrucao de normal em View-Space com selecao da menor derivada (ZERO halo nas silhuetas!)
              vec2 dxUv = vec2(uInvRes.x, 0.0);
              vec2 dyUv = vec2(0.0, uInvRes.y);
              vec3 vPosR = getViewPos(uv + dxUv, texture2D(tDepth, clamp(uv + dxUv, vec2(0.001), vec2(0.999))).r);
              vec3 vPosL = getViewPos(uv - dxUv, texture2D(tDepth, clamp(uv - dxUv, vec2(0.001), vec2(0.999))).r);
              vec3 vPosU = getViewPos(uv + dyUv, texture2D(tDepth, clamp(uv + dyUv, vec2(0.001), vec2(0.999))).r);
              vec3 vPosD = getViewPos(uv - dyUv, texture2D(tDepth, clamp(uv - dyUv, vec2(0.001), vec2(0.999))).r);
              vec3 dpdx = (abs(vPosR.z - vPosC.z) < abs(vPosC.z - vPosL.z)) ? (vPosR - vPosC) : (vPosC - vPosL);
              vec3 dpdy = (abs(vPosU.z - vPosC.z) < abs(vPosC.z - vPosD.z)) ? (vPosU - vPosC) : (vPosC - vPosD);
              vec3 vNorm = normalize(cross(dpdx, dpdy));

              // A) GTAO / HBAO Contact Shadows OTIMIZADO (4 dirs padrão ou 2 dirs ortogonais em GPU sob carga)
              float hbaoAcc = 0.0;
              float radScreen = mix(0.015, 0.0038, smoothstep(2.0, 72.0, dLinCenter));
              float maxRange = clamp(dLinCenter * 0.13, 0.48, 5.2);
              float baseAng = temporalNoise * 6.2831853;
              for (int dIdx = 0; dIdx < 4; dIdx++) {
                if (uLowPerf > 0.5 && (dIdx == 1 || dIdx == 3)) continue;
                float aD = baseAng + float(dIdx) * 1.5707963;
                vec2 dir2 = vec2(cos(aD) / max(0.5, uAspect), sin(aD));
                float frac = 0.42 + temporalNoise * 0.46;
                vec2 sUv = clamp(uv + dir2 * (radScreen * frac), vec2(0.001), vec2(0.999));
                float sRaw = texture2D(tDepth, sUv).r;
                vec3 sPos = getViewPos(sUv, sRaw);
                vec3 hVec = sPos - vPosC;
                float hLen = length(hVec);
                if (hLen > 0.005 && hLen < maxRange) {
                  float elevSin = dot(hVec / hLen, vNorm);
                  float wRange = 1.0 - smoothstep(maxRange * 0.45, maxRange, hLen);
                  hbaoAcc += clamp(elevSin * wRange - 0.08, 0.0, 1.0);
                }
              }
              float aoDistFade = (1.0 - smoothstep(52.0, 76.0, dLinCenter)) * (1.0 - smoothstep(0.25, 0.55, uSpaceMode));
              float gtaoNorm = uLowPerf > 0.5 ? 0.50 : 0.25;
              float gtaoVis = 1.0 - clamp((hbaoAcc * gtaoNorm) * 0.88 * aoDistFade, 0.0, 0.48);
              baseCol *= mix(vec3(gtaoVis * 0.96, gtaoVis * 0.92, gtaoVis * 0.89), vec3(1.0), gtaoVis);

              // B) Screen Space Reflections EXCLUSIVAMENTE na agua turquesa do oasis (ZERO reflexo na areia seca / ZERO reflexo do personagem na areia!)
              float isWater = smoothstep(0.10, 0.24, (baseCol.g - baseCol.r)) * smoothstep(0.10, 0.24, (baseCol.b - baseCol.r));
              if (isWater > 0.12 && dLinCenter < 110.0) {
                vec3 viewDir = normalize(vPosC);
                float ssrWeight = clamp(isWater * 0.46, 0.0, 0.46);
                vec3 reflV = reflect(viewDir, vNorm);
                if (reflV.z < 0.15) {
                  float marchLen = clamp(dLinCenter * 0.34, 1.8, 22.0);
                  vec3 endV = vPosC + reflV * marchLen;
                  if (endV.z < -uCamNear) {
                    vec2 endNdc = endV.xy / (max(0.05, -endV.z) * uTanHalfFov);
                    vec2 endUv = endNdc * 0.5 + 0.5;
                    vec2 deltaUv = endUv - uv;
                    float dUvLen = length(deltaUv);
                    if (dUvLen > 0.004) {
                      vec2 stepSsr = deltaUv * (min(0.24, dUvLen) / (dUvLen * 6.0));
                      vec2 rayUv = uv + stepSsr * (0.5 + temporalNoise * 0.5);
                      float rayZ = dLinCenter;
                      float stepZ = ((-endV.z) - dLinCenter) / 6.0;
                      float thickness = clamp(dLinCenter * 0.085, 0.35, 3.0);
                      vec3 ssrHitCol = vec3(0.0);
                      float ssrHitA = 0.0;
                      for (int sr = 0; sr < 6; sr++) {
                        rayUv += stepSsr;
                        rayZ += stepZ;
                        if (rayUv.x < 0.01 || rayUv.x > 0.99 || rayUv.y < 0.01 || rayUv.y > 0.99) break;
                        float surfRaw = texture2D(tDepth, rayUv).r;
                        float surfZ = linearizeDepth(surfRaw);
                        float dz = rayZ - surfZ;
                        if (dz > 0.02 && dz < thickness) {
                          vec2 edgeF = smoothstep(vec2(0.01), vec2(0.10), rayUv) * (1.0 - smoothstep(vec2(0.90), vec2(0.99), rayUv));
                          ssrHitA = edgeF.x * edgeF.y * (1.0 - dz / thickness);
                          ssrHitCol = texture2D(tScene, rayUv).rgb;
                          break;
                        }
                      }
                      if (ssrHitA > 0.01) {
                        baseCol = mix(baseCol, ssrHitCol, ssrHitA * ssrWeight);
                      }
                    }
                  }
                }
              }
            }

            // 3) ATMOSPHERIC DEPTH FOG COM PROFUNDIDADE REALISTA (desliga suavemente no espaco sideral!)
            if (uHasDepth > 0.5 && centerIsSky < 0.5 && dLinCenter > 150.0 && uSpaceMode < 0.96) {
              float aerialT = (1.0 - exp(-max(0.0, dLinCenter - 150.0) * 0.00024)) * 0.24 * (1.0 - uSpaceMode);
              float hFade = 1.0 - smoothstep(uHorizonY - 0.05, uHorizonY + 0.32, vUv.y) * 0.55;
              vec2 aspF = vec2(uAspect, 1.0);
              float dToSunF = length((vUv - uSunUv) * aspF);
              vec3 aerialCol = mix(vec3(0.76, 0.52, 0.34), vec3(0.98, 0.72, 0.42), exp(-dToSunF * 2.2) * uSunFacing);
              aerialCol = mix(aerialCol, vec3(0.032, 0.016, 0.011), clamp(uCavernDark * 0.92, 0.0, 0.92));
              baseCol = mix(baseCol, aerialCol, clamp(aerialT * hFade, 0.0, 0.26));
            }

            // 4) DEPTH OF FIELD (DoF) QUANDO A CAMERA SE APROXIMA DO HEROI
            if (uCloseDof > 0.01) {
              float dCenter = dLinCenter;
              float dN = linearizeDepth(texture2D(tDepth, clamp(uv + vec2(0.0, 0.003), vec2(0.001), vec2(0.999))).r);
              float dS = linearizeDepth(texture2D(tDepth, clamp(uv - vec2(0.0, 0.003), vec2(0.001), vec2(0.999))).r);
              float dE = linearizeDepth(texture2D(tDepth, clamp(uv + vec2(0.003, 0.0), vec2(0.001), vec2(0.999))).r);
              float dW = linearizeDepth(texture2D(tDepth, clamp(uv - vec2(0.003, 0.0), vec2(0.001), vec2(0.999))).r);
              float minD = min(dCenter, min(min(dN, dS), min(dE, dW)));
              float bgBlur = smoothstep(uFocusDist + 0.72, uFocusDist + 6.2, minD) * uCloseDof;
              if (bgBlur > 0.005) {
                vec3 dofCol = texture2D(tDofBlur, uv).rgb;
                baseCol = mix(baseCol, dofCol, bgBlur * 0.90);
              }
            }

            // 5) BLOOM SUAVE E FISICAMENTE NATURAL + ANAMORFICO NO LASER
            vec3 bHalf = texture2D(tBloomHalf, uv).rgb;
            vec3 bQuarter = texture2D(tBloomQuarter, uv).rgb;
            vec3 anamorphic = vec3(0.0);
            if (uLaserBoost > 0.02) {
              anamorphic += texture2D(tBloomQuarter, clamp(uv + vec2(0.022, 0.0), vec2(0.001), vec2(0.999))).rgb * 0.26;
              anamorphic += texture2D(tBloomQuarter, clamp(uv - vec2(0.022, 0.0), vec2(0.001), vec2(0.999))).rgb * 0.26;
              anamorphic += texture2D(tBloomQuarter, clamp(uv + vec2(0.048, 0.0), vec2(0.001), vec2(0.999))).rgb * 0.14;
              anamorphic += texture2D(tBloomQuarter, clamp(uv - vec2(0.048, 0.0), vec2(0.001), vec2(0.999))).rgb * 0.14;
              anamorphic *= vec3(1.15, 0.22, 0.14) * uLaserBoost * 0.44;
            }
            // Dentro de Júpiter preserva nitidez e deixa o bloom vermelho neon dos bosses e o brilho quente das nuvens aparecerem!
            float jupBloomDamp = mix(1.0, 0.68, clamp(uJupStorm, 0.0, 1.0));
            float halfW = (0.115 * jupBloomDamp) + uLaserBoost * 0.42;
            float qtrW  = (0.062 * jupBloomDamp) + uLaserBoost * 0.35;
            vec3 col = baseCol + bHalf * halfW + bQuarter * qtrW + anamorphic;

            // 6) VOLUMETRIC LIGHTING COM RAIOS SOLARES (GOD RAYS) -> DESATIVADO DENTRO DE JÚPITER & CAVERNAS PROFUNDAS!
            if (uSunFacing > 0.01 && uJupStorm < 0.85 && uCavernDark < 0.92) {
              vec2 asp = vec2(uAspect, 1.0);
              vec2 toSun = (vUv - uSunUv) * asp;
              float dSun = length(toSun);
              float angS = atan(toSun.y, toSun.x);
              float cavSunMul = 1.0 - smoothstep(0.05, 0.85, uCavernDark) * 0.95;

              // A) Oclusao real do disco solar na GPU (5 amostras otimizadas; no espaco uSunVis ja tem oclusao exata por esfera!)
              float sunDiskVis = 1.0;
              if (uHasDepth > 0.5 && uSpaceMode < 0.65 && uSunVis > 0.008) {
                float openCnt = isSkyDepth(texture2D(tDepth, clamp(uSunUv, vec2(0.001), vec2(0.999))).r);
                float rSun = 0.014;
                vec2 invA = vec2(rSun / max(0.5, uAspect), rSun);
                openCnt += isSkyDepth(texture2D(tDepth, clamp(uSunUv + vec2( invA.x,  invA.y), vec2(0.001), vec2(0.999))).r);
                openCnt += isSkyDepth(texture2D(tDepth, clamp(uSunUv + vec2(-invA.x,  invA.y), vec2(0.001), vec2(0.999))).r);
                openCnt += isSkyDepth(texture2D(tDepth, clamp(uSunUv + vec2( invA.x, -invA.y), vec2(0.001), vec2(0.999))).r);
                openCnt += isSkyDepth(texture2D(tDepth, clamp(uSunUv + vec2(-invA.x, -invA.y), vec2(0.001), vec2(0.999))).r);
                sunDiskVis = openCnt * 0.20;
              }
              float directSunVis = uSunVis * sunDiskVis * cavSunMul;

              // B) Volumetric Crepuscular God Rays OTIMIZADOS (8 passos ou 4 passos jittered em uLowPerf!)
              if (uHasDepth > 0.5 && dSun < 0.96 && uSpaceMode < 0.72) {
                vec2 stepUv = (uSunUv - vUv) / 8.0;
                vec2 marchUv = vUv + stepUv * temporalNoise;
                float illum = 1.0;
                float raySum = 0.0;
                for (int r = 0; r < 8; r++) {
                  marchUv += stepUv;
                  if (uLowPerf > 0.5 && (r == 1 || r == 3 || r == 5 || r == 7)) { illum *= 0.80; continue; }
                  float inScr = step(0.0, marchUv.x) * step(marchUv.x, 1.0) * step(0.0, marchUv.y) * step(marchUv.y, 1.0);
                  float sd = texture2D(tDepth, clamp(marchUv, vec2(0.001), vec2(0.999))).r;
                  float isSky = isSkyDepth(sd) * inScr;
                  float dToS = length((marchUv - uSunUv) * asp);
                  float sunSrc = exp(-dToS * 4.8);
                  raySum += isSky * sunSrc * illum;
                  illum *= 0.80;
                }
                if (uLowPerf > 0.5) raySum *= 1.85;
                float rayEnv = exp(-dSun * 1.45) * smoothstep(0.96, 0.12, dSun);
                vec3 shaftCol = mix(vec3(1.0, 0.30, 0.06), vec3(1.0, 0.74, 0.34), exp(-dSun * 2.8));
                col += shaftCol * (raySum / 8.0) * rayEnv * uSunFacing * cavSunMul * 1.06 * (1.0 - uSpaceMode * 0.85);
              }

              // C) Contorno luminoso avermelhado-laranja nas bordas das rochas (pula se GPU sob carga ou longe!)
              if (uHasDepth > 0.5 && centerIsSky < 0.5 && uLowPerf < 0.5 && dLinCenter < 110.0 && uSpaceMode < 0.35 && uSuper2 < 0.35 && stretch < 0.08 && uMotionBlurAmt < 0.42 && dSun < 0.92) {
                float skyNear = 0.0;
                float skyFar = 0.0;
                float edgeRot = temporalNoise * 1.5707963;
                for (int e = 0; e < 4; e++) {
                  float aE = edgeRot + float(e) * 1.5707963;
                  vec2 dirE = vec2(cos(aE), sin(aE)) * uInvRes;
                  float d1 = texture2D(tDepth, clamp(uv + dirE * 2.6, vec2(0.001), vec2(0.999))).r;
                  float d2 = texture2D(tDepth, clamp(uv + dirE * 8.0, vec2(0.001), vec2(0.999))).r;
                  float jump1 = isSkyDepth(d1) + smoothstep(dLinCenter * 1.55, dLinCenter * 2.6, linearizeDepth(d1)) * 0.55;
                  float jump2 = isSkyDepth(d2) + smoothstep(dLinCenter * 1.65, dLinCenter * 2.8, linearizeDepth(d2)) * 0.45;
                  skyNear += min(1.0, jump1);
                  skyFar += min(1.0, jump2);
                }
                skyNear *= 0.25;
                skyFar *= 0.25;
                float rimTight = smoothstep(0.04, 0.48, skyNear);
                float rimSoft = smoothstep(0.05, 0.62, skyFar);
                float sunProx = exp(-dSun * 2.15) * uSunFacing;
                vec3 redEdge = vec3(1.0, 0.20, 0.03) * rimSoft * 0.66 + vec3(1.0, 0.54, 0.14) * rimTight * 0.92;
                col += redEdge * sunProx;
              }

              // D) Brilho central & Lens Flare Anamorfico Dourado equilibrado (realca o Sol atras de Jupiter sem estourar em branco!)
              if (directSunVis > 0.008) {
                float spBoost = 1.0 + uSpaceMode * 0.28;
                vec3 sunWash = vec3(1.0, 0.58, 0.20) * exp(-dSun * 3.8) * (0.12 * spBoost);
                sunWash += vec3(1.0, 0.82, 0.52) * exp(-dSun * 12.5) * (0.18 * spBoost);
                float r1 = pow(max(0.0, abs(cos(angS * 6.0 + uSunUv.x * 1.6))), 28.0);
                float r2s = pow(max(0.0, abs(cos(angS * 11.0 - 0.7))), 34.0);
                float rays = (r1 * 0.55 + r2s * 0.30) * exp(-dSun * 6.8);
                vec3 starCol = mix(vec3(0.95, 0.78, 0.52), vec3(1.0, 0.90, 0.68), exp(-dSun * 6.0)) * rays * (0.28 + uSpaceMode * 0.14);
                float anamY = exp(-abs(toSun.y) * (88.0 - uSpaceMode * 12.0)) * exp(-abs(toSun.x) * (3.2 - uSpaceMode * 1.1));
                float anamSoft = exp(-abs(toSun.y) * 28.0) * exp(-abs(toSun.x) * (2.2 - uSpaceMode * 0.75));
                vec3 anamCol = vec3(1.0, 0.84, 0.54) * anamY * (0.28 + uSpaceMode * 0.42) + mix(vec3(0.42, 0.74, 1.0), vec3(1.0, 0.52, 0.14), uSpaceMode) * anamSoft * (0.09 + uSpaceMode * 0.18);
                vec2 axis = (vec2(0.5) - uSunUv);
                vec3 ghosts = vec3(0.0);
                vec2 g1Pos = uSunUv + axis * 0.44;
                float dG1 = length((vUv - g1Pos) * asp);
                ghosts += vec3(1.0, 0.42, 0.14) * (exp(-pow((dG1 - 0.165) * 48.0, 2.0)) * 0.16 + smoothstep(0.175, 0.0, dG1) * 0.015);
                vec2 g2Pos = uSunUv - axis * 0.34;
                float dG2 = length((vUv - g2Pos) * asp);
                ghosts += vec3(0.32, 0.72, 1.0) * (exp(-pow((dG2 - 0.115) * 56.0, 2.0)) * 0.14 + smoothstep(0.125, 0.0, dG2) * 0.016);
                vec2 g3Pos = uSunUv + axis * 0.22;
                float dG3 = length((vUv - g3Pos) * asp);
                ghosts += vec3(1.0, 0.64, 0.22) * smoothstep(0.064, 0.020, dG3) * 0.08;
                col += (sunWash + starCol + anamCol + ghosts) * directSunVis;
              }
            }

            // 6B) IMERSAO LUMINOSA NA TEMPESTADE DE AREIA & TORNADO (nunca escuro/preto! areia dourada-cobre quente + ventania forte!)
            if (uStormIn > 0.01 || uTornadoIn > 0.01) {
              float st = clamp(max(uStormIn, uTornadoIn), 0.0, 1.0);
              float tn = clamp(uTornadoIn, 0.0, 1.0);
              float stDepth = uHasDepth > 0.5 ? (centerIsSky > 0.5 ? 240.0 : dLinCenter) : 45.0;
              // Neblina luminosa de areia (mantém o herói super visível de perto e fecha suavemente ao longe!)
              float stFog = (1.0 - exp(-max(0.0, stDepth - 6.5) * (0.016 + 0.036 * st + 0.028 * tn))) * st;
              vec2 stUv = vUv * vec2(uAspect, 1.0);
              float gustSpd = 1.0 + tn * 1.45;
              // Redemoinhos e rajadas rápidas de areia dourada cortando a tela!
              float sw1 = noise(stUv * vec2(3.4, 2.6) - vec2(uTime * 3.0 * gustSpd, uTime * 0.75));
              float sw2 = noise(stUv * vec2(8.2, 4.8) - vec2(uTime * 6.4 * gustSpd + sw1 * 2.2, -uTime * 1.25));
              float sw3 = noise(stUv * vec2(18.0, 8.5) - vec2(uTime * 14.0 * gustSpd, uTime * (2.6 + tn * 3.8)));
              float gustBands = smoothstep(0.28, 0.86, sw1 * 0.45 + sw2 * 0.55);
              float streakSand = smoothstep(0.62, 0.95, sw3 * sw2) * (0.52 + 0.48 * gustBands);
              // Paleta quente e luminosa Mad Max diurna (âmbar-ocre-terracota — SEM escurecer a tela!)
              vec3 stormSandCol = mix(vec3(0.56, 0.32, 0.145), vec3(0.88, 0.56, 0.27), gustBands * 0.76);
              col *= mix(1.0, 0.90, st * 0.38);
              col = mix(col, stormSandCol, clamp(stFog * (0.64 + 0.24 * gustBands), 0.0, 0.80));
              // Véu leve de rajadas de areia passando diante da lente + riscos rápidos de grãos!
              col = mix(col, vec3(0.84, 0.54, 0.26), gustBands * (st * 0.16 + tn * 0.18));
              col += vec3(0.98, 0.72, 0.40) * streakSand * (st * 0.34 + tn * 0.42);
              // Moldura sutil quente nas bordas (nunca preta!)
              float stVig = smoothstep(0.28, 0.88, length(vUv - vec2(0.5)));
              col = mix(col, vec3(0.46, 0.26, 0.11), stVig * (st * 0.18 + tn * 0.16));
            }

            // 6C) POEIRA & GRÃOS DE AREIA GRUDADOS NA LENTE DA CÂMERA (fixos em vUv -> ficam colados no vidro da tela!)
            if (uLensDust > 0.005) {
              float ld = clamp(uLensDust, 0.0, 1.0);
              vec2 dUv = vUv * vec2(uAspect, 1.0);
              float edgeBias = smoothstep(0.14, 0.76, length((vUv - vec2(0.5)) * vec2(1.0, 0.92)));
              // 1) Manchas difusas de poeira seca grudada no vidro (mais densas perto das bordas + leves no centro)
              float smudgeA = noise(dUv * 4.8 + vec2(3.1, 7.4));
              float smudgeB = noise(dUv * 11.5 - vec2(5.2, 2.8));
              float smudgeMask = smoothstep(0.44, 0.84, smudgeA * 0.62 + smudgeB * 0.38) * (0.28 + 0.72 * edgeBias);
              // 2) Grãos maiores e respingos de areia grudados na tela (células orgânicas fixas no vidro!)
              vec2 gCell1 = floor(dUv * 32.0);
              vec2 gFrac1 = fract(dUv * 32.0) - vec2(0.5);
              float h1a = hash(gCell1 + vec2(1.7, 9.2));
              float h1b = hash(gCell1 + vec2(8.3, 2.8));
              float h1s = hash(gCell1 + vec2(4.1, 5.7));
              vec2 off1 = (vec2(h1a, h1b) - 0.5) * 0.68;
              float r1 = 0.06 + h1s * 0.14;
              float speckBig = (1.0 - smoothstep(r1 * 0.35, r1, length(gFrac1 - off1))) * step(0.56 - ld * 0.22, h1s) * (0.35 + 0.65 * edgeBias);
              // 3) Micro-grãos finos de areia espalhados pela lente
              vec2 gCell2 = floor(dUv * 78.0);
              vec2 gFrac2 = fract(dUv * 78.0) - vec2(0.5);
              float h2a = hash(gCell2 + vec2(11.3, 3.7));
              float h2b = hash(gCell2 + vec2(6.9, 14.1));
              float h2s = hash(gCell2 + vec2(2.3, 8.9));
              vec2 off2 = (vec2(h2a, h2b) - 0.5) * 0.72;
              float r2 = 0.08 + h2s * 0.14;
              float speckFine = (1.0 - smoothstep(r2 * 0.3, r2, length(gFrac2 - off2))) * step(0.64 - ld * 0.20, h2s) * (0.25 + 0.75 * edgeBias);
              // Aplica manchas levemente iluminadas pelo sol + grãos terrosos/dourados grudados no vidro!
              vec3 smudgeCol = vec3(0.76, 0.50, 0.25);
              vec3 grainCol  = mix(vec3(0.32, 0.18, 0.08), vec3(0.86, 0.60, 0.30), h1a);
              col = mix(col, mix(col * 0.88 + smudgeCol * 0.28, smudgeCol, 0.34), smudgeMask * ld * 0.52);
              col = mix(col, grainCol, clamp((speckBig * 0.72 + speckFine * 0.52) * ld, 0.0, 0.82));
            }

            // 7) ESCURIDÃO DE CAVERNA PROFUNDA + ACES FILMIC TONE MAPPING + GOLDEN COLOR GRADING
            if (uCavernDark > 0.005) {
              float cavVig = smoothstep(0.14, 0.90, length((vUv - vec2(0.5)) * vec2(1.15, 1.0)));
              float cavAtten = mix(1.0, mix(0.68, 0.34, cavVig), clamp(uCavernDark, 0.0, 1.0));
              col *= mix(vec3(1.0), vec3(cavAtten, cavAtten * 0.88, cavAtten * 0.80), smoothstep(0.02, 1.0, uCavernDark));
            }
            col = applyACESAndGoldenGrading(col);

            // 8) TAA (TEMPORAL ANTI-ALIASING COM REPROJECAO 3D + 3x3 NEIGHBORHOOD AABB CLAMPING)
            if (uTaaBlend > 0.005) {
              vec2 prevUv = vUv;
              if (uHasDepth > 0.5) {
                vec4 clipNow = vec4(vUv * 2.0 - 1.0, dRawCenter * 2.0 - 1.0, 1.0);
                vec4 clipPrev = uReprojMat * clipNow;
                if (clipPrev.w > 0.0001) {
                  prevUv = (clipPrev.xy / clipPrev.w) * 0.5 + 0.5;
                }
              }
              if (prevUv.x >= 0.001 && prevUv.x <= 0.999 && prevUv.y >= 0.001 && prevUv.y <= 0.999) {
                vec3 histCol = texture2D(tHistory, prevUv).rgb;
                // Vizinhanca 5-tap com fast ACES aproximado (elimina 48 pow() por pixel -> 4x mais rapido no TAA!)
                vec3 sN = max(texture2D(tScene, clamp(uv + vec2(0.0, uInvRes.y), vec2(0.001), vec2(0.999))).rgb + bHalf * halfW, vec3(0.0));
                vec3 sS = max(texture2D(tScene, clamp(uv - vec2(0.0, uInvRes.y), vec2(0.001), vec2(0.999))).rgb + bHalf * halfW, vec3(0.0));
                vec3 sE = max(texture2D(tScene, clamp(uv + vec2(uInvRes.x, 0.0), vec2(0.001), vec2(0.999))).rgb + bHalf * halfW, vec3(0.0));
                vec3 sW = max(texture2D(tScene, clamp(uv - vec2(uInvRes.x, 0.0), vec2(0.001), vec2(0.999))).rgb + bHalf * halfW, vec3(0.0));
                vec3 cN = sqrt(acesRaw(sN * sN));
                vec3 cS = sqrt(acesRaw(sS * sS));
                vec3 cE = sqrt(acesRaw(sE * sE));
                vec3 cW = sqrt(acesRaw(sW * sW));
                vec3 boxMin = min(col, min(min(cN, cS), min(cE, cW))) - vec3(0.042);
                vec3 boxMax = max(col, max(max(cN, cS), max(cE, cW))) + vec3(0.042);
                histCol = clamp(histCol, boxMin, boxMax);
                float velPix = length((prevUv - vUv) / max(uInvRes, vec2(0.0002)));
                float motionFade = 1.0 - smoothstep(1.5, 14.0, velPix) * 0.65;
                col = mix(col, histCol, uTaaBlend * motionFade);
              }
            }

            // 9) IMPACT FRAME CINEMATOGRAFICO PRETO-E-BRANCO (ao atravessar rochas em voo supersonico!)
            if (uImpactFrame > 0.01) {
              float imp = clamp(uImpactFrame, 0.0, 1.0);
              vec2 impRel = (vUv - uImpactCenter) * vec2(uAspect, 1.0);
              float impDist = length(impRel);
              float impAng = atan(impRel.y, impRel.x);
              // Raios radiais afiados de impacto preto/branco convergindo no ponto de quebra da rocha!
              float rayN1 = noise(vec2(impAng * 26.0, impDist * 4.0 - uTime * 32.0));
              float rayN2 = noise(vec2(impAng * 54.0 + 3.7, impDist * 7.0));
              float speedSpikes = smoothstep(0.56, 0.92, rayN1 * 0.65 + rayN2 * 0.35) * smoothstep(0.05, 0.42, impDist);
              // Anel de onda de choque branco puro expandindo do impacto
              float shockR = (1.0 - imp) * 0.85 + 0.06;
              float shockWave = exp(-pow((impDist - shockR) * 26.0, 2.0));
              float lumaImp = dot(col, vec3(0.299, 0.587, 0.114));
              // Contraste brutal Preto & Branco puro
              float bwHard = smoothstep(0.20, 0.54, lumaImp);
              // No instante de pico (imp > 0.62): flash negativo (branco intenso + contornos/raios pretos dramaticos!)
              float invPhase = smoothstep(0.58, 0.84, imp);
              float bwVal = mix(bwHard, 1.0 - bwHard, invPhase * 0.85);
              // Adiciona flash central branco + raios radiais contrastados
              float coreFlash = exp(-impDist * 4.5) * imp;
              bwVal = clamp(bwVal + coreFlash * 0.95 + shockWave * 0.85 + (speedSpikes * (invPhase > 0.4 ? -0.85 : 0.95)), 0.0, 1.0);
              vec3 impCol = vec3(bwVal);
              col = mix(col, impCol, smoothstep(0.02, 0.32, imp));
            }

            if (uLowPerf > 0.5) {
              col *= (1.0 - smoothstep(0.42, 1.12, length(vUv - vec2(0.5))) * 0.14);
            }
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });

      // PASS 6 (FINAL OUTPUT): CAS SHARPEN (AMD FidelityFX) + FXAA + VIGNETTE SUTIL + FILM GRAIN QUASE IMPERCEPTIVEL
      this.copyMat = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          tInput: { value: null },
          uInvRes: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
          uTime: { value: 0 },
        },
        vertexShader: QUAD_VERT,
        fragmentShader: [
          'uniform sampler2D tInput;',
          'uniform vec2 uInvRes;',
          'uniform float uTime;',
          'varying vec2 vUv;',
          'float fxLuma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }',
          'void main(){',
          '  vec3 rgbM  = texture2D(tInput, vUv).rgb;',
          '  vec3 rgbN  = texture2D(tInput, vUv + vec2( 0.0, -1.0) * uInvRes).rgb;',
          '  vec3 rgbS  = texture2D(tInput, vUv + vec2( 0.0,  1.0) * uInvRes).rgb;',
          '  vec3 rgbW  = texture2D(tInput, vUv + vec2(-1.0,  0.0) * uInvRes).rgb;',
          '  vec3 rgbE  = texture2D(tInput, vUv + vec2( 1.0,  0.0) * uInvRes).rgb;',
          '  float lM = fxLuma(rgbM); float lN = fxLuma(rgbN); float lS = fxLuma(rgbS); float lW = fxLuma(rgbW); float lE = fxLuma(rgbE);',
          '  float lCMin = min(lM, min(min(lN, lS), min(lW, lE)));',
          '  float lCMax = max(lM, max(max(lN, lS), max(lW, lE)));',
          '  vec3 aaCol = rgbM;',
          '  // Pula 4-8 fetches diagonais em pixels lisos (~80% da tela: ceu, areia, planetas) mantendo 100% da nitidez nas bordas!',
          '  if (lCMax - lCMin >= max(0.038, lCMax * 0.11)) {',
          '    float lNW = fxLuma(texture2D(tInput, vUv + vec2(-1.0, -1.0) * uInvRes).rgb);',
          '    float lNE = fxLuma(texture2D(tInput, vUv + vec2( 1.0, -1.0) * uInvRes).rgb);',
          '    float lSW = fxLuma(texture2D(tInput, vUv + vec2(-1.0,  1.0) * uInvRes).rgb);',
          '    float lSE = fxLuma(texture2D(tInput, vUv + vec2( 1.0,  1.0) * uInvRes).rgb);',
          '    float lMin = min(lCMin, min(min(lNW, lNE), min(lSW, lSE)));',
          '    float lMax = max(lCMax, max(max(lNW, lNE), max(lSW, lSE)));',
          '    vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));',
          '    float dirRed = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);',
          '    float rcpMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirRed);',
          '    dir = clamp(dir * rcpMin, vec2(-5.0), vec2(5.0)) * uInvRes;',
          '    vec3 rgbA = 0.5 * (texture2D(tInput, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tInput, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);',
          '    vec3 rgbB = rgbA * 0.5 + 0.25 * (texture2D(tInput, vUv + dir * -0.5).rgb + texture2D(tInput, vUv + dir * 0.5).rgb);',
          '    float lB = fxLuma(rgbB);',
          '    aaCol = (lB < lMin || lB > lMax) ? rgbA : rgbB;',
          '  }',
          '  // 1) AMD FidelityFX CAS (Contrast Adaptive Sharpening -> recupera detalhes finos apos TAA sem halos!)',
          '  vec3 mnRGB = min(aaCol, min(min(rgbN, rgbS), min(rgbW, rgbE)));',
          '  vec3 mxRGB = max(aaCol, max(max(rgbN, rgbS), max(rgbW, rgbE)));',
          '  vec3 amp = clamp(min(mnRGB, 1.0 - mxRGB) / max(mxRGB, vec3(0.0001)), 0.0, 1.0);',
          '  vec3 wCas = -sqrt(amp) * 0.115;',
          '  vec3 outCol = clamp(((rgbN + rgbS + rgbW + rgbE) * wCas + aaCol) / (1.0 + 4.0 * wCas), 0.0, 1.0);',
          '  // 2) Vignette Extremamente Sutil (natural de lente de cinema)',
          '  vec2 vC = vUv - vec2(0.5);',
          '  outCol *= 1.0 - dot(vC, vC) * 0.13;',
          '  // 3) Film Grain Quase Imperceptivel (elimina banding no ceu e adiciona textura 35mm sutil)',
          '  float gSeed = dot(floor(vUv / max(uInvRes, vec2(0.0002))), vec2(12.9898, 78.233)) + fract(uTime) * 43.758;',
          '  float nA = fract(sin(gSeed) * 43758.5453);',
          '  float nB = fract(sin(gSeed + 1.234) * 28461.7193);',
          '  float triGrain = (nA + nB - 1.0) * 0.0062;',
          '  float lOut = fxLuma(outCol);',
          '  outCol = clamp(outCol + triGrain * (1.0 - lOut * 0.45), 0.0, 1.0);',
          '  gl_FragColor = vec4(outCol, 1.0);',
          '}',
        ].join('\n'),
      });

      this.postScene = new THREE.Scene();
      this.quad = new THREE.Mesh(geo, this.mat);
      this.quad.frustumCulled = false;
      this.postScene.add(this.quad);
    }

    ensureRenderTargets() {
      this.renderer.getDrawingBufferSize(_bufSize);
      const w = Math.max(4, Math.floor(_bufSize.x));
      const h = Math.max(4, Math.floor(_bufSize.y));
      if (w !== this.width || h !== this.height || !this.rt) {
        if (this.rt) {
          if (this.rt.depthTexture) this.rt.depthTexture.dispose();
          this.rt.dispose();
        }
        if (this.bloomHalfA) this.bloomHalfA.dispose();
        if (this.bloomHalfB) this.bloomHalfB.dispose();
        if (this.bloomQuarterA) this.bloomQuarterA.dispose();
        if (this.bloomQuarterB) this.bloomQuarterB.dispose();
        if (this.dofHalfA) this.dofHalfA.dispose();
        if (this.dofHalfB) this.dofHalfB.dispose();
        if (this.histA) this.histA.dispose();
        if (this.histB) this.histB.dispose();

        this.width = w;
        this.height = h;
        const baseOpts = {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat,
          encoding: this.renderer.outputEncoding || THREE.sRGBEncoding,
        };
        const bloomOpts = {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat,
          depthBuffer: false,
          stencilBuffer: false,
        };

        this.rt = new THREE.WebGLRenderTarget(w, h, baseOpts);
        this.hasDepthTex = false;
        const isWebGL2 = this.renderer.capabilities && this.renderer.capabilities.isWebGL2;
        if (isWebGL2 && THREE.DepthTexture) {
          try {
            const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
            dt.minFilter = THREE.NearestFilter;
            dt.magFilter = THREE.NearestFilter;
            this.rt.depthTexture = dt;
            this.hasDepthTex = true;
          } catch (_) {}
        }

        const hw = Math.max(2, Math.floor(w * 0.25));
        const hh = Math.max(2, Math.floor(h * 0.25));
        const qw = Math.max(2, Math.floor(w * 0.125));
        const qh = Math.max(2, Math.floor(h * 0.125));

        this.bloomHalfA = new THREE.WebGLRenderTarget(hw, hh, bloomOpts);
        this.bloomHalfB = new THREE.WebGLRenderTarget(hw, hh, bloomOpts);
        this.bloomQuarterA = new THREE.WebGLRenderTarget(qw, qh, bloomOpts);
        this.bloomQuarterB = new THREE.WebGLRenderTarget(qw, qh, bloomOpts);
        this.dofHalfA = null;
        this.dofHalfB = null;
        this.histA = new THREE.WebGLRenderTarget(w, h, bloomOpts);
        this.histB = new THREE.WebGLRenderTarget(w, h, bloomOpts);
        this.histFlip = false;
        this.histFrames = 0;
        this.hasPrevViewProj = false;

        this.brightMat.uniforms.tScene.value = this.rt.texture;
        this.brightMat.uniforms.uTexel.value.set(1 / hw, 1 / hh);
        if (this.copyMat && this.copyMat.uniforms.uInvRes) {
          this.copyMat.uniforms.uInvRes.value.set(1 / w, 1 / h);
        }
        this.mat.uniforms.tScene.value = this.rt.texture;
        this.mat.uniforms.tDepth.value = this.hasDepthTex ? this.rt.depthTexture : null;
        this.mat.uniforms.tDofBlur.value = this.bloomHalfB.texture;
        this.mat.uniforms.tBloomHalf.value = this.bloomHalfB.texture;
        this.mat.uniforms.tBloomQuarter.value = this.bloomQuarterB.texture;
      }
    }

    setCloseDepthOfField(focusDist, strength) {
      this.dofFocusDist = focusDist !== undefined ? focusDist : 4.5;
      this.dofStrength = THREE.MathUtils.clamp(strength || 0, 0, 1);
    }

    setBeam(a, b, power, hitGround) {
      if (!this.beamA) { this.beamA = new THREE.Vector3(); this.beamB = new THREE.Vector3(); }
      this.beamA.copy(a);
      this.beamB.copy(b);
      this.beamPower = power;
      this.beamHit = hitGround ? 1.0 : 0.0;
    }

    setSunAtmosphere(sunDir, occludedFactor) {
      if (!this.sunDir) this.sunDir = new THREE.Vector3(0.32, 0.165, -0.933).normalize();
      if (sunDir) this.sunDir.copy(sunDir).normalize();
      this.sunOcclusion = occludedFactor !== undefined ? occludedFactor : 1.0;
    }

    setBodyHeat(amt, heroDepth) {
      this.bodyHeat = THREE.MathUtils.clamp(amt || 0, 0, 1);
      if (heroDepth !== undefined && heroDepth > 0.1) this.heroDepth = heroDepth;
    }

    setSpaceAndSupersonic(spaceBlend, super2Blend, stormIntensity, motionBlurAmt, cloudPass, wetLens, jupStorm) {
      this.spaceBlend = THREE.MathUtils.clamp(spaceBlend || 0, 0, 1);
      this.super2Blend = THREE.MathUtils.clamp(super2Blend || 0, 0, 1);
      if (stormIntensity !== undefined) {
        this.stormIn = THREE.MathUtils.clamp(stormIntensity || 0, 0, 1);
      }
      if (motionBlurAmt !== undefined) {
        this.motionBlurAmt = THREE.MathUtils.clamp(motionBlurAmt || 0, 0, 1);
      }
      if (cloudPass !== undefined) {
        this.cloudPass = THREE.MathUtils.clamp(cloudPass || 0, 0, 1);
      }
      if (wetLens !== undefined) {
        this.wetLens = THREE.MathUtils.clamp(wetLens || 0, 0, 1);
      }
      if (jupStorm !== undefined) {
        this.jupStorm = THREE.MathUtils.clamp(jupStorm || 0, 0, 1);
      }
    }

    setLensDust(dustAmt, tornadoIn) {
      this.lensDust = THREE.MathUtils.clamp(dustAmt || 0, 0, 1);
      if (tornadoIn !== undefined) {
        this.tornadoIn = THREE.MathUtils.clamp(tornadoIn || 0, 0, 1);
      }
    }

    setCavernDarkness(cavernDark) {
      if (this.mat && this.mat.uniforms && this.mat.uniforms.uCavernDark) {
        this.mat.uniforms.uCavernDark.value = THREE.MathUtils.clamp(cavernDark || 0, 0, 1);
      }
    }

    setImpactFrame(amount, cx, cy) {
      this.impactFrame = THREE.MathUtils.clamp(amount || 0, 0, 1);
      if (cx !== undefined && cy !== undefined) {
        if (!this.impactCenter) this.impactCenter = new THREE.Vector2(0.5, 0.5);
        this.impactCenter.set(cx, cy);
      }
    }

    setShockAndWind(pulseProg, pulseStrength, pulseCx, pulseCy, windDistort) {
      if (!this.mat || !this.mat.uniforms) return;
      this.mat.uniforms.uPulseShock.value = THREE.MathUtils.clamp(pulseProg || 0, 0, 1);
      this.mat.uniforms.uPulseStrength.value = THREE.MathUtils.clamp(pulseStrength || 0, 0, 1.5);
      if (typeof pulseCx === 'number' && typeof pulseCy === 'number') {
        this.mat.uniforms.uPulseCenter.value.set(pulseCx, pulseCy);
      }
      this.mat.uniforms.uWindDistort.value = THREE.MathUtils.clamp(windDistort || 0, 0, 1.25);
    }

    setZoomWarp(warpZoom, runAccel) {
      this.warpZoom = THREE.MathUtils.clamp(warpZoom || 0, 0, 1);
      this.runAccel = THREE.MathUtils.clamp(runAccel || 0, 0, 1);
    }

    renderSceneWithHeatMirage(dt, scene, camera, heroPos, intensityBoost, laserBloomBoost, speedStretchBoost) {
      if (!this.enabled || !this.renderer || !scene || !camera) {
        this.renderer.render(scene, camera);
        return;
      }
      this.time += dt;
      try {
        this.ensureRenderTargets();
        const prevRT = this.renderer.getRenderTarget();

        const fastPass = Boolean(this.lowPerfMode);
        const jIdx = this.taaFrame & 7;
        const pe = camera.projectionMatrix.elements;
        const origP8 = pe[8];
        const origP9 = pe[9];
        if (!fastPass) {
          // Calcula matriz ViewProj limpa (sem jitter) para reprojecao TAA 3D precisa
          _currViewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
          if (this.hasPrevViewProj) {
            _invCurrViewProj.copy(_currViewProj).invert();
            _reprojMat.multiplyMatrices(this.prevViewProj, _invCurrViewProj);
            this.mat.uniforms.uReprojMat.value.copy(_reprojMat);
          }
          this.prevViewProj.copy(_currViewProj);
          this.hasPrevViewProj = true;

          // Aplica sub-pixel jitter Halton(2, 3) na projectionMatrix durante o render da cena (TAA)
          const jPair = HALTON_23[jIdx];
          pe[8] += (jPair[0] * 0.95) / Math.max(1, this.width);
          pe[9] += (jPair[1] * 0.95) / Math.max(1, this.height);
          if (camera.projectionMatrixInverse) {
            camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
          }
        }

        // 1) Renderiza a cena completa em this.rt (com DepthTexture)
        this.renderer.setRenderTarget(this.rt);
        this.renderer.clear();
        this.renderer.render(scene, camera);

        if (!fastPass) {
          // Restaura imediatamente a projectionMatrix limpa (garante ZERO tremor em raycasts e HUD!)
          pe[8] = origP8;
          pe[9] = origP9;
          if (camera.projectionMatrixInverse) {
            camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
          }
        }
        this.taaFrame = (this.taaFrame + 1) & 1023;

        const laserB = THREE.MathUtils.clamp(laserBloomBoost !== undefined ? laserBloomBoost : (intensityBoost || 0), 0, 1);

        // 2) Bright-Pass + H-Blur -> bloomHalfA (1/2 res)
        this.brightMat.uniforms.uLaserBoost.value = laserB;
        this.quad.material = this.brightMat;
        this.renderer.setRenderTarget(this.bloomHalfA);
        this.renderer.render(this.postScene, this.postCam);

        // 3) V-Blur -> bloomHalfB (1/2 res)
        const hw = this.bloomHalfA.width;
        const hh = this.bloomHalfA.height;
        this.quad.material = this.blurMat;
        this.blurMat.uniforms.tInput.value = this.bloomHalfA.texture;
        this.blurMat.uniforms.uDir.value.set(0, 1.45 / hh);
        this.renderer.setRenderTarget(this.bloomHalfB);
        this.renderer.render(this.postScene, this.postCam);

        if (fastPass) {
          // Modo GPU Integrada: reusa bloomHalfB em tBloomQuarter (-2 full-screen passes por quadro!)
          this.mat.uniforms.tBloomQuarter.value = this.bloomHalfB.texture;
        } else {
          // 4) Downsample + Wide H-Blur -> bloomQuarterA (1/4 res)
          const qw = this.bloomQuarterA.width;
          const qh = this.bloomQuarterA.height;
          this.blurMat.uniforms.tInput.value = this.bloomHalfB.texture;
          this.blurMat.uniforms.uDir.value.set(2.1 / qw, 0);
          this.renderer.setRenderTarget(this.bloomQuarterA);
          this.renderer.render(this.postScene, this.postCam);

          // 5) Wide V-Blur -> bloomQuarterB (1/4 res)
          this.blurMat.uniforms.tInput.value = this.bloomQuarterA.texture;
          this.blurMat.uniforms.uDir.value.set(0, 2.1 / qh);
          this.renderer.setRenderTarget(this.bloomQuarterB);
          this.renderer.render(this.postScene, this.postCam);
          this.mat.uniforms.tBloomQuarter.value = this.bloomQuarterB.texture;
        }

        // 5B) Depth-of-Field (DoF) sob demanda (só aloca RTs quando realmente ativo -> economiza VRAM!)
        const activeDof = (this.hasDepthTex && this.dofStrength > 0.01) ? this.dofStrength : 0.0;
        if (activeDof > 0.01) {
          if (!this.dofHalfA) {
            const dOpts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false };
            this.dofHalfA = new THREE.WebGLRenderTarget(hw, hh, dOpts);
            this.dofHalfB = new THREE.WebGLRenderTarget(hw, hh, dOpts);
            this.mat.uniforms.tDofBlur.value = this.dofHalfB.texture;
          }
          const blurRad = 1.6 + activeDof * 2.4;
          this.blurMat.uniforms.tInput.value = this.rt.texture;
          this.blurMat.uniforms.uDir.value.set(blurRad / hw, 0);
          this.renderer.setRenderTarget(this.dofHalfA);
          this.renderer.render(this.postScene, this.postCam);
          this.blurMat.uniforms.tInput.value = this.dofHalfA.texture;
          this.blurMat.uniforms.uDir.value.set(0, blurRad / hh);
          this.renderer.setRenderTarget(this.dofHalfB);
          this.renderer.render(this.postScene, this.postCam);
        }

        const aspect = this.width / Math.max(1, this.height);
        const tanHalfY = Math.tan(THREE.MathUtils.degToRad((camera.fov || 60) * 0.5));
        this.mat.uniforms.uTanHalfFov.value.set(tanHalfY * aspect, tanHalfY);
        this.mat.uniforms.uCamNear.value = camera.near || 0.15;
        this.mat.uniforms.uCamFar.value = camera.far || 14500.0;
        this.mat.uniforms.uFocusDist.value = this.dofFocusDist || 4.5;
        this.mat.uniforms.uCloseDof.value = activeDof;

        // 6) Projeta posicao do heroi na tela para SSR seletivo e miragem termica
        let active = 0.0;
        if (heroPos) {
          _projMid.set(heroPos.x, heroPos.y + 1.05, heroPos.z).project(camera);
          _projTop.set(heroPos.x, heroPos.y + 2.25, heroPos.z).project(camera);
          if (_projMid.z < 1.0 && _projMid.z > -1.0) {
            const u = _projMid.x * 0.5 + 0.5;
            const v = _projMid.y * 0.5 + 0.5;
            const vTop = _projTop.y * 0.5 + 0.5;
            const ry = THREE.MathUtils.clamp(Math.abs(vTop - v) * 1.15, 0.08, 0.36);
            const rx = THREE.MathUtils.clamp((ry / Math.max(0.5, aspect)) * 0.88, 0.06, 0.28);
            this.mat.uniforms.uHeroUv.value.set(u, v);
            this.mat.uniforms.uHeroRadius.value.set(rx, ry);
            active = 1.0;
          }
        }

        const boost = THREE.MathUtils.clamp(intensityBoost || 0, 0, 1);
        this.mat.uniforms.uTime.value = this.time;
        this.mat.uniforms.uActive.value = active;
        this.mat.uniforms.uStrength.value = 0.0022 + boost * 0.0034;
        this.mat.uniforms.uLaserBoost.value = laserB;
        this.mat.uniforms.uLowPerf.value = this.lowPerfMode ? 1.0 : 0.0;
        this.mat.uniforms.uHistMix.value = (!this.lowPerfMode && this.histFrames > 3) ? 0.18 + 0.08 * boost : 0.0;
        this.mat.uniforms.uTaaBlend.value = (!this.lowPerfMode && this.histFrames > 2) ? 0.22 : 0.0;
        this.mat.uniforms.uTaaFrame.value = Number(jIdx);
        this.mat.uniforms.uSpeedStretch.value = THREE.MathUtils.clamp(speedStretchBoost || 0, 0, 1.45);
        this.mat.uniforms.uSuper2.value = this.super2Blend || 0.0;
        this.mat.uniforms.uSpaceMode.value = this.spaceBlend || 0.0;
        this.mat.uniforms.uStormIn.value = this.stormIn || 0.0;
        this.mat.uniforms.uTornadoIn.value = this.tornadoIn || 0.0;
        this.mat.uniforms.uLensDust.value = this.lensDust || 0.0;
        this.mat.uniforms.uMotionBlurAmt.value = this.motionBlurAmt || 0.0;
        this.mat.uniforms.uCloudPass.value = this.cloudPass || 0.0;
        this.mat.uniforms.uWetLens.value = this.wetLens || 0.0;
        this.mat.uniforms.uJupStorm.value = this.jupStorm || 0.0;
        this.mat.uniforms.uImpactFrame.value = this.impactFrame || 0.0;
        if (this.impactCenter) this.mat.uniforms.uImpactCenter.value.copy(this.impactCenter);
        this.mat.uniforms.uWarpZoom.value = this.warpZoom || 0.0;
        this.mat.uniforms.uRunAccel.value = this.runAccel || 0.0;
        this.mat.uniforms.uBodyHeat.value = this.bodyHeat || 0.0;
        this.mat.uniforms.uHeroDepth.value = this.heroDepth || 4.5;

        let beamOn = 0;
        let beamHit = 0;
        if ((this.beamPower || 0) > 0.02 && this.beamA && this.beamB) {
          const nearZ = -(camera.near + 0.06);
          _vA.copy(this.beamA).applyMatrix4(camera.matrixWorldInverse);
          _vB.copy(this.beamB).applyMatrix4(camera.matrixWorldInverse);
          if (_vA.z < nearZ || _vB.z < nearZ) {
            if (_vA.z >= nearZ) {
              const t = (nearZ - _vB.z) / Math.min(-1e-5, _vA.z - _vB.z);
              _vA.lerpVectors(_vB, _vA, THREE.MathUtils.clamp(t, 0, 1));
            } else if (_vB.z >= nearZ) {
              const t = (nearZ - _vA.z) / Math.min(-1e-5, _vB.z - _vA.z);
              _vB.lerpVectors(_vA, _vB, THREE.MathUtils.clamp(t, 0, 1));
            }
            _pA.copy(_vA).applyMatrix4(camera.projectionMatrix);
            _pB.copy(_vB).applyMatrix4(camera.projectionMatrix);
            this.mat.uniforms.uBeamA.value.set(_pA.x * 0.5 + 0.5, _pA.y * 0.5 + 0.5);
            this.mat.uniforms.uBeamB.value.set(_pB.x * 0.5 + 0.5, _pB.y * 0.5 + 0.5);
            beamOn = this.beamPower;
            beamHit = this.beamHit || 0;
          }
        }
        this.mat.uniforms.uBeamOn.value = beamOn;
        this.mat.uniforms.uBeamHit.value = beamHit;
        this.mat.uniforms.uAspect.value = aspect;
        this.mat.uniforms.uInvRes.value.set(1 / Math.max(1, this.width), 1 / Math.max(1, this.height));
        this.mat.uniforms.uHasDepth.value = this.hasDepthTex ? 1.0 : 0.0;

        // Projeta horizonte do deserto e direcao do Sol
        camera.getWorldDirection(_camFwd);
        _horProj.set(_camFwd.x, 0, _camFwd.z);
        if (_horProj.lengthSq() < 1e-5) _horProj.set(0, 0, -1);
        else _horProj.normalize();
        _horProj.multiplyScalar(500).add(camera.position).project(camera);
        this.mat.uniforms.uHorizonY.value = THREE.MathUtils.clamp(_horProj.y * 0.5 + 0.5, -0.2, 1.2);

        let sunVis = 0.0;
        let sunFacing = 0.0;
        if (this.sunDir) {
          const sunDot = _camFwd.dot(this.sunDir);
          if (sunDot > 0.16) {
            _sunProj.copy(this.sunDir).multiplyScalar(1000).add(camera.position).project(camera);
            if (_sunProj.z < 1.0) {
              const su = _sunProj.x * 0.5 + 0.5;
              const sv = _sunProj.y * 0.5 + 0.5;
              this.mat.uniforms.uSunUv.value.set(su, sv);
              const edgeFade = 1.0 - THREE.MathUtils.smoothstep(Math.max(Math.abs(su - 0.5), Math.abs(sv - 0.5)), 0.48, 0.92);
              const angleFade = THREE.MathUtils.smoothstep(sunDot, 0.22, 0.92);
              sunFacing = edgeFade * (0.28 + 0.72 * angleFade);
              sunVis = sunFacing * (this.sunOcclusion !== undefined ? this.sunOcclusion : 1.0);
            }
          }
        }
        this.sunVisSmooth = THREE.MathUtils.lerp(this.sunVisSmooth || 0, sunVis, 1 - Math.exp(-9.0 * dt));
        this.sunFacingSmooth = THREE.MathUtils.lerp(this.sunFacingSmooth || 0, sunFacing, 1 - Math.exp(-9.0 * dt));
        this.mat.uniforms.uSunVis.value = this.sunVisSmooth;
        this.mat.uniforms.uSunFacing.value = this.sunFacingSmooth;

        // 7) Pass 5 (Compositor + TAA Resolve -> histCur) e Pass 6 (CAS Sharpen + FXAA -> Screen); em lowPerf sai direto para tela (-1 full-res RT write + -1 full-res pass!)
        if (fastPass) {
          this.quad.material = this.mat;
          this.renderer.setRenderTarget(prevRT);
          this.renderer.render(this.postScene, this.postCam);
        } else {
          const histCur = this.histFlip ? this.histB : this.histA;
          const histPrev = this.histFlip ? this.histA : this.histB;
          this.mat.uniforms.tHistory.value = histPrev.texture;
          this.quad.material = this.mat;
          this.renderer.setRenderTarget(histCur);
          this.renderer.render(this.postScene, this.postCam);

          this.quad.material = this.copyMat;
          this.copyMat.uniforms.tInput.value = histCur.texture;
          this.copyMat.uniforms.uTime.value = this.time;
          this.renderer.setRenderTarget(prevRT);
          this.renderer.render(this.postScene, this.postCam);
          this.histFlip = !this.histFlip;
          this.histFrames++;
        }
      } catch (_) {
        this.enabled = false;
        this.renderer.setRenderTarget(null);
        this.renderer.render(scene, camera);
      }
    }
  }

  window.HeatDistortionAura = HeatDistortionAura;
})();
