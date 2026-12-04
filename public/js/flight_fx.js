// =========================================================================
// EFEITOS CINEMATOGRÁFICOS DE VOO SUPERSÔNICO, PARADA BRUSCA & POUSO HEROICO
// - Rastro orgânico de voo vermelho e preto (2 fitas volumétricas com shader
//   turbulento de fumaça negra + filamentos carmesim que se dissipam no ar)
// - Cone Supersônico (Mach Cone translúcido) + anéis de onda de choque sonora
// - Parada brusca no ar: explosão radial de vento + nuvens de vapor/ar
// - Pouso cinematográfico: cratera, anel de choque duplo, nuvem densa de
//   poeira levantando do solo e detritos/faíscas subindo e caindo
// =========================================================================
(function () {
  'use strict';

  const _up = new THREE.Vector3(0, 1, 0);
  const _altUp = new THREE.Vector3(1, 0, 0);
  const _dir = new THREE.Vector3();
  const _side = new THREE.Vector3();
  const _orthoUp = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _tmpA = new THREE.Vector3();
  const _headPos = new THREE.Vector3();
  const _segTan = new THREE.Vector3();
  const _toCam = new THREE.Vector3();
  const _ribbonSide = new THREE.Vector3();
  const _tmpB = new THREE.Vector3();
  const _tmpC = new THREE.Vector3();
  const _headGround = new THREE.Vector3();
  const _flatSide = new THREE.Vector3();
  const _limbKeys = ['leftHand', 'rightHand', 'leftFoot', 'rightFoot'];

  function makeSoftCloudTex(stops, size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const h = size * 0.5;
    const g = ctx.createRadialGradient(h, h, 2, h, h, h);
    for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const t = new THREE.CanvasTexture(c);
    t.needsUpdate = true;
    return t;
  }

  // Textura orgânica multi-lóbulo de fumaça enrolando (para fumaça preta/cinza do capuz e esteira!)
  function makeBillowSmokeTex(size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    const lobes = 9;
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * Math.PI * 2 + (i % 2) * 0.45;
      const dist = i === 0 ? 0 : (11 + (i % 3) * 8);
      const cx = size * 0.5 + Math.cos(a) * dist;
      const cy = size * 0.5 + Math.sin(a) * dist;
      const r = i === 0 ? 36 : (18 + (i % 3) * 9);
      const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
      g.addColorStop(0.0, 'rgba(255, 255, 255, 0.52)');
      g.addColorStop(0.45, 'rgba(255, 255, 255, 0.28)');
      g.addColorStop(0.80, 'rgba(255, 255, 255, 0.08)');
      g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.needsUpdate = true;
    return t;
  }

  // Shader de CORRENTE DE VENTO AERODINÂMICA TRANSLÚCIDA (vapor de ar + leve matiz avermelhado nas bordas, SEM linha branca dura!)
  function createVortexCoreTrailMaterial() {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uSuper2: { value: 0 },
        uSpace: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uSuper2;
        uniform float uSpace;
        varying vec2 vUv;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p){
          vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f);
          return mix(mix(hash(i), hash(i+vec2(1.0,0.0)), u.x), mix(hash(i+vec2(0.0,1.0)), hash(i+vec2(1.0,1.0)), u.x), u.y);
        }
        float fbm(vec2 p){
          float v = 0.0; float a = 0.54;
          for (int i = 0; i < 3; i++) { v += a * noise(p); p = p * 2.12 + vec2(3.7, 7.1); a *= 0.5; }
          return v;
        }
        void main() {
          float spdMul = 1.0 + uSuper2 * 1.15 + uSpace * 0.45;
          // Estrias de ar comprimido escoando com turbulência orgânica (muito mais nítido e luminoso no espaço!)
          float swirl = sin(vUv.y * 16.0 - uTime * 19.0 * spdMul) * 0.24 * smoothstep(0.0, 0.65, vUv.y);
          float n1 = fbm(vec2(vUv.x * 3.8 + swirl, vUv.y * 10.5 - uTime * 18.0 * spdMul));
          float n2 = noise(vec2(vUv.x * 12.0 + n1 * 1.8, vUv.y * 26.0 - uTime * 28.0 * spdMul));
          float across = abs((vUv.x - 0.5) * 2.0 + (n1 - 0.5) * (0.68 + uSuper2 * 0.24));
          float airVeil = (1.0 - smoothstep(0.08, 0.96, across)) * smoothstep(0.22 - uSpace * 0.12, 0.84, n1 * 0.62 + n2 * 0.52);
          float edgeShear = smoothstep(0.16, 0.62, across) * (1.0 - smoothstep(0.58, 0.98, across)) * (0.45 + 0.55 * n2);
          float spaceCore = exp(-across * across * 3.6) * (0.55 + 0.45 * n2) * uSpace;
          float head = smoothstep(0.0, 0.04, vUv.y);
          float tail = pow(max(1.0 - vUv.y, 0.0001), mix(1.45, 0.92, max(uSuper2, uSpace * 0.85)));
          vec3 windMist    = mix(vec3(0.66, 0.60, 0.62), vec3(0.84, 0.92, 1.18), uSpace * 0.72);
          vec3 windCrimson = mix(vec3(0.74, 0.16, 0.14), vec3(1.18, 0.18, 0.14), max(uSuper2, uSpace * 0.65));
          vec3 col = mix(windMist, windCrimson, clamp(edgeShear * 0.72 + n2 * 0.35 + uSuper2 * 0.32, 0.0, 1.0));
          col += vec3(1.05, 0.82, 0.86) * spaceCore * 0.62;
          float rawA = (airVeil * (0.36 + uSpace * 0.44) + edgeShear * (0.34 + uSuper2 * 0.28 + uSpace * 0.34) + spaceCore * 0.58) * head * tail * uOpacity;
          float alpha = clamp(rawA, 0.0, mix(0.62, 0.94, uSpace));
          if (alpha < 0.008) discard;
          gl_FragColor = vec4(col * (1.0 + uSpace * 0.48), alpha);
        }
      `,
    });
  }

  // Shader cinematográfico realista de ESTEIRA DE VENTO & TURBULÊNCIA (no espaço vira véu luminoso cósmico!)
  function createOrganicTrailMaterial() {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uSpace: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uSpace;
        varying vec2 vUv;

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
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.52;
          for (int i = 0; i < 3; i++) {
            v += a * noise(p);
            p = p * 2.15 + vec2(1.7, 9.2);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          float across = abs(vUv.x - 0.5) * 2.0;
          vec2 flowUv = vec2(vUv.x * 2.4 + sin(vUv.y * 10.0 - uTime * 9.5) * 0.42, vUv.y * 7.2 - uTime * 9.8);
          float n1 = fbm(flowUv);
          float n2 = fbm(flowUv * 2.2 + vec2(n1 * 2.1 - 1.0, -uTime * 5.2));
          float streak = noise(vec2(vUv.x * 8.5 + n1 * 1.4, vUv.y * 20.0 - uTime * 16.0));

          float taper = mix(0.48, 1.0, vUv.y);
          float edgeMask = 1.0 - smoothstep(0.06, taper, across + (n1 - 0.48) * 0.92);
          float wispy = smoothstep(0.24 - uSpace * 0.10, 0.80, n2 * 0.58 + streak * 0.48);
          float headFade = smoothstep(0.0, 0.045, vUv.y);
          float tailFade = pow(max(1.0 - vUv.y, 0.0001), mix(1.42, 0.96, uSpace));

          // Na atmosfera: sombra de pressão + vapor; no espaço: névoa cósmica luminosa carmesim-prata bem visível no vácuo!
          vec3 windShadow = mix(vec3(0.16, 0.07, 0.08), vec3(0.42, 0.14, 0.18), uSpace);
          vec3 windVapor  = mix(vec3(0.74, 0.67, 0.68), vec3(0.92, 0.96, 1.15), uSpace);
          vec3 redMist    = mix(vec3(0.78, 0.14, 0.13), vec3(1.12, 0.24, 0.20), uSpace);

          float redTint = smoothstep(0.45, 0.86, n2 * 0.65 + streak * 0.45) * (1.0 - vUv.y * 0.45);
          vec3 col = mix(windShadow, windVapor, smoothstep(0.26, 0.76, n1));
          col = mix(col, redMist, clamp(redTint * (0.48 + uSpace * 0.22), 0.0, 0.72));

          float alpha = edgeMask * wispy * headFade * tailFade * (0.46 + uSpace * 0.34) * uOpacity;
          if (alpha < 0.008) discard;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, mix(0.48, 0.74, uSpace)));
        }
      `,
    });
  }

  // Shader da Esteira 3D de Areia Levantada no Solo durante Voo Rasante (rastro persistente na areia do deserto!)
  function createGroundSandWakeMaterial() {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p){
          vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f);
          return mix(mix(hash(i), hash(i+vec2(1.0,0.0)), u.x), mix(hash(i+vec2(0.0,1.0)), hash(i+vec2(1.0,1.0)), u.x), u.y);
        }
        float fbm(vec2 p){
          float v = 0.0; float a = 0.52;
          for (int i = 0; i < 3; i++) { v += a * noise(p); p = p * 2.1 + vec2(4.2, 8.7); a *= 0.5; }
          return v;
        }
        void main() {
          float across = abs(vUv.x - 0.5) * 2.0;
          float n1 = fbm(vec2(vUv.x * 3.0, vUv.y * 7.5 - uTime * 5.2));
          float n2 = fbm(vec2(vUv.x * 6.5 + n1 * 2.2, vUv.y * 14.5 - uTime * 7.4));
          // Nuvem/varredura espalhada e orgânica de areia (SEM linha reta perfeita ou canaleta!)
          float wobblyAcross = abs((vUv.x - 0.5) * 2.0 + (n1 - 0.5) * 0.92);
          float cloudBand = (1.0 - smoothstep(0.18, 0.98, wobblyAcross)) * smoothstep(0.22, 0.85, n1 * 0.55 + n2 * 0.62);
          float headFade = smoothstep(0.0, 0.06, vUv.y);
          float tailFade = pow(max(1.0 - vUv.y, 0.0001), 1.32);
          vec3 darkSand = vec3(0.54, 0.28, 0.11);
          vec3 goldenSand = vec3(0.90, 0.56, 0.24);
          vec3 brightCrest = vec3(1.00, 0.76, 0.42);
          vec3 col = mix(darkSand, goldenSand, smoothstep(0.20, 0.75, n2));
          col = mix(col, brightCrest, smoothstep(0.55, 0.92, n2 * n1 * 1.4));
          float alpha = cloudBand * headFade * tailFade * (0.45 + 0.55 * n2) * 0.68 * uOpacity;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.68));
        }
      `,
    });
  }

  // Shader translúcido do Cone Supersônico (Mach Cone branco-fumaça com borda vermelho-negra!)
  function createMachConeMaterial() {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewD;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormalV = normalize(normalMatrix * normal);
          vViewD = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewD;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(41.2, 289.1))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          float fres = pow(max(1.0 - abs(dot(normalize(vNormalV), normalize(vViewD))), 0.0001), 1.3);
          float streak = noise(vec2(vUv.x * 16.0, vUv.y * 8.0 - uTime * 16.0));
          float ring = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.22, vUv.y);
          vec3 vapor = vec3(0.86, 0.90, 0.96);
          vec3 crimson = vec3(0.95, 0.12, 0.08);
          vec3 col = mix(vapor, crimson, smoothstep(0.42, 0.85, vUv.y) * 0.55 + (1.0 - streak) * 0.22);
          float alpha = ring * (0.28 + fres * 0.65) * (0.55 + streak * 0.45) * uIntensity * 0.46;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
  }

  class HeroFlightVFX {
    constructor(scene, getGroundYFn) {
      this.scene = scene;
      this.getGroundY = getGroundYFn;
      this.group = new THREE.Group();
      this.group.name = 'HeroFlightVFXGroup';
      this.scene.add(this.group);

      this.time = 0;
      this.trailIntensity = 0;
      this.machIntensity = 0;
      this.boomTimer = 0;
      this.wispTimer = 0;
      this.prevFlightSpeed = 0;
      this.brakeCooldown = 0;

      // Texturas orgânicas (dustTex com multi-lóbulo + sRGBEncoding -> cor EXATA da areia dourada-ocre do chão!)
      {
        const sc = document.createElement('canvas');
        sc.width = 128; sc.height = 128;
        const sctx = sc.getContext('2d');
        sctx.clearRect(0, 0, 128, 128);
        const lobes = [
          [64, 64, 46, 0.86], [48, 56, 30, 0.58], [80, 58, 30, 0.56],
          [56, 78, 28, 0.54], [76, 76, 26, 0.50], [64, 44, 24, 0.46],
        ];
        for (let i = 0; i < lobes.length; i++) {
          const [cx, cy, r, a] = lobes[i];
          const g = sctx.createRadialGradient(cx, cy, 2, cx, cy, r);
          g.addColorStop(0.00, `rgba(214, 138, 66, ${a})`);
          g.addColorStop(0.45, `rgba(190, 114, 48, ${a * 0.64})`);
          g.addColorStop(0.80, `rgba(162, 92, 34, ${a * 0.22})`);
          g.addColorStop(1.00, 'rgba(148, 80, 28, 0.0)');
          sctx.fillStyle = g;
          sctx.beginPath(); sctx.arc(cx, cy, r, 0, Math.PI * 2); sctx.fill();
        }
        this.dustTex = new THREE.CanvasTexture(sc);
        if ('encoding' in this.dustTex && THREE.sRGBEncoding) this.dustTex.encoding = THREE.sRGBEncoding;
        this.dustTex.needsUpdate = true;
      }

      this.airVaporTex = makeSoftCloudTex([
        [0.00, 'rgba(250, 240, 224, 0.50)'],
        [0.45, 'rgba(232, 212, 184, 0.24)'],
        [0.80, 'rgba(212, 188, 156, 0.08)'],
        [1.00, 'rgba(212, 188, 156, 0.0)'],
      ], 128);

      this.darkSmokeTex = makeSoftCloudTex([
        [0.00, 'rgba(14, 4, 6, 0.72)'],
        [0.36, 'rgba(95, 8, 12, 0.48)'],
        [0.68, 'rgba(26, 6, 8, 0.22)'],
        [1.00, 'rgba(0, 0, 0, 0.0)'],
      ], 128);

      this.craterTex = makeSoftCloudTex([
        [0.00, 'rgba(54, 24, 9, 0.86)'],
        [0.42, 'rgba(94, 45, 18, 0.62)'],
        [0.75, 'rgba(138, 72, 30, 0.26)'],
        [1.00, 'rgba(155, 88, 40, 0.0)'],
      ], 128);

      // Textura suave de anel de choque atmosférico (SEM borda dura de rosquinha cartoon!)
      this.shockRingTex = makeSoftCloudTex([
        [0.00, 'rgba(255, 255, 255, 0.0)'],
        [0.54, 'rgba(255, 255, 255, 0.0)'],
        [0.74, 'rgba(255, 255, 255, 0.72)'],
        [0.84, 'rgba(255, 255, 255, 0.42)'],
        [1.00, 'rgba(255, 255, 255, 0.0)'],
      ], 128);

      // 1) Fitas Volumétricas Cinematográficas de Rastro + Filamentos Realistas de Cisalhamento de Ar (SEM cone!)
      this.trailMat = createOrganicTrailMaterial();
      this.trailGlowMat = createVortexCoreTrailMaterial();
      this.slipMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uIntensity: { value: 0 },
          uSuper2: { value: 0 },
          uSpace: { value: 0 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uIntensity;
          uniform float uSuper2;
          uniform float uSpace;
          varying vec2 vUv;
          void main() {
            float across = abs(vUv.x - 0.5) * 2.0;
            float core = exp(-across * across * (6.5 - uSuper2 * 2.2 - uSpace * 2.6));
            float headFade = smoothstep(0.0, 0.05, vUv.y);
            float tailFade = pow(max(0.0, 1.0 - vUv.y), mix(1.9, 0.95, max(uSuper2, uSpace * 0.90)));
            float streak = 0.65 + 0.35 * sin(vUv.y * 32.0 - uTime * (34.0 + uSuper2 * 28.0 + uSpace * 16.0));
            float alpha = clamp(core * headFade * tailFade * streak * (uIntensity * 0.46 + uSuper2 * 0.62 + uSpace * 0.78), 0.0, 0.96);
            if (alpha < 0.008) discard;
            vec3 normalCol = mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.96, 0.94), core);
            vec3 spaceCol  = mix(vec3(0.46, 0.76, 1.25), vec3(1.22, 0.94, 0.98), core);
            vec3 super2Col = mix(vec3(1.0, 0.06, 0.03), vec3(1.0, 0.72, 0.55), core);
            vec3 baseC = mix(normalCol, spaceCol, uSpace);
            vec3 col = mix(baseC, super2Col, uSuper2);
            gl_FragColor = vec4(col * (1.0 + uSpace * 0.35), alpha);
          }
        `,
      });
      this.trails = [];
      const segs = 44;
      // Rastros ancorados EXATAMENTE nos 4 membros (mão esq, mão dir, pé esq, pé dir) + esteira central do manto!
      // Funcionam com precisão cirúrgica mesmo voando de ponta-cabeça (360° loop)!
      const trailSpecs = [
        // 1) MÃO ESQUERDA (3 camadas: fumaça/fogo negro-carmesim + núcleo plasma + filamento supersônico)
        { limb: 'leftHand',  offsetSide: -0.36, offsetUp: 1.15, baseWidth: 0.24, mat: this.trailMat,     vortexPhase: 0.0 },
        { limb: 'leftHand',  offsetSide: -0.36, offsetUp: 1.15, baseWidth: 0.13, mat: this.trailGlowMat, vortexPhase: 0.5 },
        { limb: 'leftHand',  offsetSide: -0.36, offsetUp: 1.15, baseWidth: 0.08, mat: this.slipMat,      vortexPhase: 1.1 },
        // 2) MÃO DIREITA
        { limb: 'rightHand', offsetSide:  0.36, offsetUp: 1.15, baseWidth: 0.24, mat: this.trailMat,     vortexPhase: 3.14 },
        { limb: 'rightHand', offsetSide:  0.36, offsetUp: 1.15, baseWidth: 0.13, mat: this.trailGlowMat, vortexPhase: 3.64 },
        { limb: 'rightHand', offsetSide:  0.36, offsetUp: 1.15, baseWidth: 0.08, mat: this.slipMat,      vortexPhase: 4.2 },
        // 3) PÉ ESQUERDO
        { limb: 'leftFoot',  offsetSide: -0.18, offsetUp: 0.10, baseWidth: 0.26, mat: this.trailMat,     vortexPhase: 1.57 },
        { limb: 'leftFoot',  offsetSide: -0.18, offsetUp: 0.10, baseWidth: 0.14, mat: this.trailGlowMat, vortexPhase: 2.05 },
        { limb: 'leftFoot',  offsetSide: -0.18, offsetUp: 0.10, baseWidth: 0.08, mat: this.slipMat,      vortexPhase: 2.3 },
        // 4) PÉ DIREITO
        { limb: 'rightFoot', offsetSide:  0.18, offsetUp: 0.10, baseWidth: 0.26, mat: this.trailMat,     vortexPhase: 4.71 },
        { limb: 'rightFoot', offsetSide:  0.18, offsetUp: 0.10, baseWidth: 0.14, mat: this.trailGlowMat, vortexPhase: 5.15 },
        { limb: 'rightFoot', offsetSide:  0.18, offsetUp: 0.10, baseWidth: 0.08, mat: this.slipMat,      vortexPhase: 5.4 },
        // 5) ESTEIRA CENTRAL VOLUMÉTRICA DO MANTO
        { limb: 'torso',     offsetSide:  0.00, offsetUp: 0.95, baseWidth: 0.56, mat: this.trailMat,     vortexPhase: 2.6 },
      ];
      for (let t = 0; t < trailSpecs.length; t++) {
        const spc = trailSpecs[t];
        const positions = new Float32Array((segs + 1) * 2 * 3);
        const uvs = new Float32Array((segs + 1) * 2 * 2);
        const indices = [];
        for (let i = 0; i <= segs; i++) {
          const v = i / segs;
          uvs[i * 4] = 0;     uvs[i * 4 + 1] = v;
          uvs[i * 4 + 2] = 1; uvs[i * 4 + 3] = v;
          if (i < segs) {
            const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
            indices.push(a, b, c, b, d, c);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        const mesh = new THREE.Mesh(geo, spc.mat);
        mesh.frustumCulled = false;
        mesh.visible = false;
        // Renderiza SEMPRE na frente dos tornados/nuvens translúcidas (renderOrder 2..3) quando o herói está na frente deles!
        mesh.renderOrder = 14;
        this.group.add(mesh);

        const pts = [];
        for (let i = 0; i <= segs; i++) {
          pts.push({ pos: new THREE.Vector3(), side: new THREE.Vector3(1, 0, 0), w: 0.2 });
        }
        this.trails.push({
          mesh,
          geo,
          pts,
          segs,
          limb: spc.limb,
          offsetSide: spc.offsetSide,
          offsetUp: spc.offsetUp,
          baseWidth: spc.baseWidth,
          vortexPhase: spc.vortexPhase,
          isGlow: spc.mat === this.trailGlowMat,
          isSlip: spc.mat === this.slipMat,
          initialized: false,
        });
      }

      // 1b) Esteira 3D de Areia no Solo durante Voo Rasante (rastro persistente na superfície das dunas!)
      this.groundWakeMat = createGroundSandWakeMaterial();
      this.groundWakeSegs = 48;
      {
        const wSegs = this.groundWakeSegs;
        const wPos = new Float32Array((wSegs + 1) * 2 * 3);
        const wUvs = new Float32Array((wSegs + 1) * 2 * 2);
        const wIdx = [];
        for (let i = 0; i <= wSegs; i++) {
          const v = i / wSegs;
          wUvs[i * 4] = 0;     wUvs[i * 4 + 1] = v;
          wUvs[i * 4 + 2] = 1; wUvs[i * 4 + 3] = v;
          if (i < wSegs) {
            const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
            wIdx.push(a, b, c, b, d, c);
          }
        }
        this.groundWakeGeo = new THREE.BufferGeometry();
        this.groundWakeGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
        this.groundWakeGeo.setAttribute('uv', new THREE.BufferAttribute(wUvs, 2));
        this.groundWakeGeo.setIndex(wIdx);
        this.groundWakeMesh = new THREE.Mesh(this.groundWakeGeo, this.groundWakeMat);
        this.groundWakeMesh.frustumCulled = false;
        this.groundWakeMesh.visible = false;
        this.groundWakeMesh.renderOrder = 12;
        this.group.add(this.groundWakeMesh);
        this.groundWakePts = [];
        for (let i = 0; i <= wSegs; i++) {
          this.groundWakePts.push({ pos: new THREE.Vector3(), side: new THREE.Vector3(1, 0, 0), w: 1.5 });
        }
        this.groundWakeInitialized = false;
        this.groundWakeOpacity = 0;
      }

      // 1c) Emissor de FUMAÇA PRETA DENSA saindo de dentro do Capuz escuro sem luz! (54 volutas espessas!)
      this.billowSmokeTex = makeBillowSmokeTex(128);
      this.hoodSmokePool = [];
      this.hoodSmokeHead = 0;
      this.hoodSmokeTimer = 0;
      for (let i = 0; i < 54; i++) {
        const shade = i % 4 === 0 ? 0x1a0507 : (i % 2 === 0 ? 0x020102 : 0x060203);
        const mat = new THREE.SpriteMaterial({
          map: this.billowSmokeTex,
          color: shade,
          transparent: true,
          opacity: 0,
          blending: THREE.NormalBlending,
          depthWrite: false,
        });
        const sp = new THREE.Sprite(mat);
        sp.visible = false;
        sp.renderOrder = 5;
        this.group.add(sp);
        this.hoodSmokePool.push({
          sp,
          baseShade: shade,
          vel: new THREE.Vector3(),
          age: 99,
          maxAge: 1.6,
          s0: 0.16,
          s1: 0.66,
          baseOp: i % 4 === 0 ? 0.24 : 0.32,
          rotSpd: 0,
        });
      }

      // Cone artificial removido da cena — substituído por filamentos aerodinâmicos e vapor atmosférico realista!
      this.machCone = { visible: false };

      // 3) Pool de Anéis de Onda de Choque Suaves (textura vaporosa realista, ZERO rosquinha branca!)
      this.rings = [];
      const ringGeo = new THREE.PlaneGeometry(2.0, 2.0);
      for (let i = 0; i < 14; i++) {
        const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
          map: this.shockRingTex,
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }));
        m.visible = false;
        this.group.add(m);
        this.rings.push({ mesh: m, age: 99, maxAge: 0.6, startR: 0.5, endR: 8.0, baseOp: 0.35 });
      }
      this.ringHead = 0;

      // 4) Pool expandido de Nuvens/Puffs Orgânicos (220 sprites para cortina de poeira dinâmica no voo rasante!)
      this.puffs = [];
      for (let i = 0; i < 220; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.dustTex,
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }));
        sp.visible = false;
        this.group.add(sp);
        this.puffs.push({
          sp,
          vel: new THREE.Vector3(),
          age: 99,
          maxAge: 1.5,
          s0: 0.5,
          s1: 2.5,
          baseOp: 0.5,
          drag: 1.6,
          grav: 0.0,
          swirl: 0.0,
          swirlPhase: Math.random() * 6.28,
          spin: (Math.random() - 0.5) * 1.4,
        });
      }
      this.puffHead = 0;

      // 5) Detritos/Cascalho Fino (180 partículas balísticas no único Points — 0 draw call extra!)
      this.maxDebris = 180;
      this.debrisData = [];
      const dPos = new Float32Array(this.maxDebris * 3);
      const dCol = new Float32Array(this.maxDebris * 3);
      for (let i = 0; i < this.maxDebris; i++) {
        dPos[i * 3 + 1] = -999;
        this.debrisData.push({ pos: new THREE.Vector3(0, -999, 0), vel: new THREE.Vector3(), age: 99, maxAge: 1.3 });
      }
      this.debrisGeo = new THREE.BufferGeometry();
      this.debrisGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
      this.debrisGeo.setAttribute('color', new THREE.BufferAttribute(dCol, 3));
      this.debrisPoints = new THREE.Points(this.debrisGeo, new THREE.PointsMaterial({
        size: 0.24,
        map: this.dustTex,
        alphaTest: 0.05,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      }));
      this.debrisPoints.frustumCulled = false;
      this.debrisPoints.visible = false; // Desativado: apenas poeira natural suave (sem pontinhos quadrados!)
      this.group.add(this.debrisPoints);
      this.debrisHead = 0;

      // 5B) 36 Pedrinhas & Torrões de Arenito Dourado 3D Reais (decolagem, pisadas e pouso no deserto!)
      this.rockPool = [];
      this.rockHead = 0;
      const rockGeo = new THREE.DodecahedronGeometry(0.068, 0);
      const rockMatA = new THREE.MeshStandardMaterial({ color: 0xb67a44, roughness: 0.90, metalness: 0.04 });
      const rockMatB = new THREE.MeshStandardMaterial({ color: 0x875126, roughness: 0.94, metalness: 0.03 });
      for (let i = 0; i < 36; i++) {
        const rm = new THREE.Mesh(rockGeo, i % 2 === 0 ? rockMatA : rockMatB);
        rm.castShadow = false;
        rm.receiveShadow = false;
        rm.visible = false;
        this.group.add(rm);
        this.rockPool.push({
          mesh: rm,
          vel: new THREE.Vector3(),
          rotVel: new THREE.Vector3(),
          age: 99,
          maxAge: 1.8,
          baseScale: new THREE.Vector3(1, 1, 1),
          bounces: 0,
        });
      }

      // 6) Cratera temporária de impacto de pouso heroico robusto
      const crGeo = new THREE.PlaneGeometry(7.2, 7.2);
      crGeo.rotateX(-Math.PI / 2);
      this.craterMesh = new THREE.Mesh(crGeo, new THREE.MeshBasicMaterial({
        map: this.craterTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }));
      this.craterMesh.visible = false;
      this.craterAge = 99;
      this.group.add(this.craterMesh);
    }

    spawnRing(pos, normalDir, colorHex, startR, endR, duration, baseOp) {
      const r = this.rings[this.ringHead];
      this.ringHead = (this.ringHead + 1) % this.rings.length;
      r.mesh.position.copy(pos);
      if (normalDir) {
        _quat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normalDir.clone().normalize());
        r.mesh.quaternion.copy(_quat);
      } else {
        r.mesh.rotation.set(-Math.PI / 2, 0, 0);
      }
      r.mesh.material.color.setHex(colorHex);
      r.age = 0;
      r.maxAge = duration;
      r.startR = startR;
      r.endR = endR;
      r.baseOp = baseOp;
      r.mesh.scale.set(startR, startR, startR);
      r.mesh.visible = true;
    }

    spawnPuff(pos, vel, tex, tintHex, s0, s1, maxAge, baseOp, drag, grav) {
      const p = this.puffs[this.puffHead];
      this.puffHead = (this.puffHead + 1) % this.puffs.length;
      p.sp.position.copy(pos);
      p.sp.material.map = tex;
      p.sp.material.color.setHex(tintHex);
      p.sp.scale.set(s0, s0, 1);
      p.sp.visible = true;
      p.vel.copy(vel);
      p.age = 0;
      p.maxAge = maxAge;
      p.s0 = s0;
      p.s1 = s1;
      p.baseOp = baseOp;
      p.drag = drag;
      p.grav = grav || 0;
    }

    // Explosão radial de vento ao frear bruscamente no ar!
    triggerAirBrakeBurst(heroPos, lastMoveDir) {
      const center = heroPos.clone().add(new THREE.Vector3(0, 1.0, 0));
      const fwd = (lastMoveDir && lastMoveDir.lengthSq() > 0.01) ? lastMoveDir.clone().normalize() : new THREE.Vector3(0, 0, -1);

      // Anel duplo de pressão de vento + onda vermelha sutil
      this.spawnRing(center, fwd, 0xe2e8f0, 0.7, 7.2, 0.48, 0.72);
      this.spawnRing(center.clone().addScaledVector(fwd, 0.35), fwd, 0xef233c, 0.5, 5.2, 0.38, 0.42);

      // 20 nuvens de rajada de vento e vapor espiralando para fora!
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2 + Math.random() * 0.3;
        const spd = 4.2 + Math.random() * 6.5;
        const v = new THREE.Vector3(
          Math.cos(a) * spd + fwd.x * 2.5,
          (Math.random() - 0.35) * 3.8,
          Math.sin(a) * spd + fwd.z * 2.5
        );
        const isDarkWisp = i % 4 === 0;
        this.spawnPuff(
          center.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7)),
          v,
          isDarkWisp ? this.darkSmokeTex : this.airVaporTex,
          isDarkWisp ? 0x6b0f18 : 0xeaf2fc,
          0.65,
          3.4 + Math.random() * 1.4,
          0.68 + Math.random() * 0.42,
          isDarkWisp ? 0.50 : 0.48,
          2.6,
          0.0
        );
      }
    }

    // Pancada de vento 360° cinematográfica ao soltar Shift (pose idle / acumulando impulso) ou disparar novamente no voo!
    triggerWindPulse(heroPos, moveDir, isReboost) {
      const center = heroPos.clone().add(new THREE.Vector3(0, 1.05, 0));
      const fwd = (moveDir && moveDir.lengthSq() > 0.01) ? moveDir.clone().normalize() : new THREE.Vector3(0, 0, -1);
      // Anéis de choque de ar comprimido + leve matiz avermelhado expandindo ao redor!
      this.spawnRing(center, fwd, 0xdce4ee, isReboost ? 0.55 : 0.45, isReboost ? 10.5 : 6.8, isReboost ? 0.42 : 0.36, isReboost ? 0.62 : 0.48);
      this.spawnRing(center.clone().addScaledVector(fwd, isReboost ? -0.35 : 0.25), fwd, 0xc92a34, 0.40, isReboost ? 7.8 : 4.8, isReboost ? 0.36 : 0.30, isReboost ? 0.34 : 0.24);
      // Segundo anel horizontal de pressão radial 360° em volta do personagem
      this.spawnRing(center, null, 0xd8d2d4, 0.50, isReboost ? 8.2 : 5.4, 0.38, isReboost ? 0.40 : 0.30);

      const nPuffs = isReboost ? 22 : 16;
      for (let i = 0; i < nPuffs; i++) {
        const a = (i / nPuffs) * Math.PI * 2 + Math.random() * 0.25;
        const spd = (isReboost ? 7.5 : 4.8) + Math.random() * (isReboost ? 6.5 : 4.2);
        const v = new THREE.Vector3(
          Math.cos(a) * spd - fwd.x * (isReboost ? 4.5 : -1.2),
          (Math.random() - 0.45) * 3.2 - fwd.y * (isReboost ? 3.5 : 0),
          Math.sin(a) * spd - fwd.z * (isReboost ? 4.5 : -1.2)
        );
        const tinted = (i % 3 === 0);
        this.spawnPuff(
          center.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.55, (Math.random() - 0.5) * 0.55, (Math.random() - 0.5) * 0.55)),
          v,
          this.airVaporTex,
          tinted ? 0xb8383c : 0xdde5ee,
          0.55,
          (isReboost ? 3.8 : 2.8) + Math.random() * 1.4,
          0.52 + Math.random() * 0.32,
          tinted ? 0.28 : 0.34,
          2.8,
          0.0
        );
      }
    }

    spawnRock(x, y, z, vx, vy, vz, scaleMin, scaleMax, life) {
      if (!this.rockPool || this.rockPool.length === 0) return;
      const r = this.rockPool[this.rockHead];
      this.rockHead = (this.rockHead + 1) % this.rockPool.length;
      const sx = scaleMin + Math.random() * (scaleMax - scaleMin);
      const sy = sx * (0.55 + Math.random() * 0.55);
      const sz = sx * (0.70 + Math.random() * 0.55);
      r.baseScale.set(sx, sy, sz);
      r.mesh.position.set(x, y, z);
      r.mesh.scale.copy(r.baseScale);
      r.mesh.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
      r.mesh.visible = true;
      r.vel.set(vx, vy, vz);
      r.rotVel.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18);
      r.age = 0;
      r.maxAge = life;
      r.bounces = 0;
    }

    // Decolagem para voo: levanta coluna forte de poeira PRA CIMA + pedrinhas 3D voando alto + onda de pressão no solo!
    triggerFlightTakeoff(groundPos, strength = 1.0) {
      const s = THREE.MathUtils.clamp(strength, 0.35, 1.25);
      const p = groundPos.clone();
      p.y += 0.06;

      // Dupla onda de pressão na areia sob a decolagem
      this.spawnRing(new THREE.Vector3(p.x, p.y + 0.08, p.z), null, 0xf2c98d, 0.55, 8.8 * s, 0.46, 0.52 * s);
      this.spawnRing(new THREE.Vector3(p.x, p.y + 0.22, p.z), null, 0xdba05c, 0.40, 5.2 * s, 0.36, 0.38 * s);

      // 26 nuvens de areia/poeira dourada levantando FORTE PRA CIMA acompanhando o empuxo do pulo para voo!
      const nDust = Math.round(26 * s);
      for (let i = 0; i < nDust; i++) {
        const a = (i / Math.max(1, nDust)) * Math.PI * 2 + (Math.random() - 0.5) * 0.32;
        const inner = i % 2 === 0;
        const rad = inner ? (0.18 + Math.random() * 0.55) : (0.55 + Math.random() * 1.05);
        const outSpd = inner ? (0.45 + Math.random() * 1.4) : (2.0 + Math.random() * 3.6);
        const upSpd = inner ? (5.2 + Math.random() * 6.2) * s : (2.6 + Math.random() * 3.8) * s;
        this.spawnPuff(
          new THREE.Vector3(p.x + Math.cos(a) * rad, p.y + 0.12 + Math.random() * 0.35, p.z + Math.sin(a) * rad),
          new THREE.Vector3(Math.cos(a) * outSpd, upSpd, Math.sin(a) * outSpd),
          this.dustTex,
          i % 3 === 0 ? 0xc27636 : 0xde964c,
          inner ? (0.65 + Math.random() * 0.45) : (0.85 + Math.random() * 0.45),
          inner ? (3.0 + Math.random() * 1.8) : (3.8 + Math.random() * 2.0),
          1.25 + Math.random() * 0.95,
          0.74 * Math.min(1, s),
          1.55,
          inner ? -1.4 : -0.45
        );
      }

      // Poeira natural suave subindo na decolagem (SEM pedrinhas brancas artificiais!)
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + Math.random() * 0.4;
        const rad = 0.25 + Math.random() * 0.85;
        this.spawnPuff(
          new THREE.Vector3(p.x + Math.cos(a) * rad, p.y + 0.14, p.z + Math.sin(a) * rad),
          new THREE.Vector3(Math.cos(a) * (1.4 + Math.random() * 2.2), 1.6 + Math.random() * 2.8 * s, Math.sin(a) * (1.4 + Math.random() * 2.2)),
          this.dustTex, i % 2 === 0 ? 0xd98a42 : 0xc06e2e,
          0.65, 2.8 + Math.random() * 1.4, 1.05 + Math.random() * 0.55, 0.42 * Math.min(1, s), 1.45, -0.35
        );
      }
    }

    // Pulo normal na areia: apenas poeira natural suave de areia (SEM pedrinhas brancas!)
    spawnJumpTakeoff(groundPos) {
      const p = groundPos;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + Math.random() * 0.45;
        const rad = 0.12 + Math.random() * 0.34;
        this.spawnPuff(
          new THREE.Vector3(p.x + Math.cos(a) * rad, p.y + 0.08, p.z + Math.sin(a) * rad),
          new THREE.Vector3(Math.cos(a) * (0.7 + Math.random() * 1.3), 1.1 + Math.random() * 1.9, Math.sin(a) * (0.7 + Math.random() * 1.3)),
          this.dustTex, i % 2 === 0 ? 0xd8883e : 0xbd6e2d,
          0.38, 1.65 + Math.random() * 0.65, 0.85 + Math.random() * 0.45, 0.44, 1.85, -0.25
        );
      }
    }

    // Pisada firme na areia: nuvem natural de poeira soprada pelo vento (SEM pedrinhas brancas!)
    spawnFootstepPuff(footPos, speed, isSprint, moveDir) {
      const spdT = THREE.MathUtils.clamp((speed - 0.8) / 9.8, 0, 1);
      const bx = (moveDir && moveDir.lengthSq() > 0.01) ? -moveDir.x : 0;
      const bz = (moveDir && moveDir.lengthSq() > 0.01) ? -moveDir.z : 1;

      const count = isSprint ? 4 : (spdT > 0.3 ? 3 : 2);
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 0.04 + Math.random() * 0.14;
        const backKick = (0.7 + spdT * 2.2) * (0.6 + Math.random() * 0.6);
        this.spawnPuff(
          new THREE.Vector3(footPos.x + Math.cos(a) * r + bx * 0.08, footPos.y + 0.06, footPos.z + Math.sin(a) * r + bz * 0.08),
          new THREE.Vector3(
            bx * backKick + Math.cos(a) * 0.45 + 1.15,
            0.75 + Math.random() * (0.75 + spdT * 1.55),
            bz * backKick + Math.sin(a) * 0.45 + 0.45
          ),
          this.dustTex,
          i % 2 === 0 ? 0xdc9248 : 0xc07232,
          0.32 + spdT * 0.28,
          1.35 + spdT * 1.55,
          0.82 + Math.random() * 0.50,
          0.38 + spdT * 0.28,
          1.50,
          -0.20
        );
      }
    }

    // Pouso cinematográfico ROBUSTO & PESADO escalado pela altura da queda: areia voa MUITO ALTO + grande nuvem de poeira + pedras 3D (ZERO decal plano flutuante!)
    triggerCinematicLanding(groundPos, strength = 1.0) {
      const s = THREE.MathUtils.clamp(strength, 0.45, 3.0);
      const sCap = Math.min(1.85, s);
      const p = groundPos.clone();
      p.y += 0.06;

      // Mantem o decal plano antigo oculto: agora a cratera e 100% escavacao 3D real no terreno (sem disco cinza flutuando!)
      if (this.craterMesh) this.craterMesh.visible = false;

      // Tripla onda de choque colossal na areia do deserto!
      this.spawnRing(new THREE.Vector3(p.x, p.y + 0.10, p.z), null, 0xf6cf95, 1.1, 18.5 * s, 0.78, 0.62 * Math.min(1, s));
      this.spawnRing(new THREE.Vector3(p.x, p.y + 0.20, p.z), null, 0xdca058, 0.9, 13.5 * s, 0.66, 0.54 * Math.min(1, s));
      if (s >= 0.75) {
        this.spawnRing(new THREE.Vector3(p.x, p.y + 0.26, p.z), null, 0xdc2626, 0.65, 9.8 * s, 0.48, 0.40);
      }

      // 44 nuvens densas de parede radial de areia varrendo e subindo alto!
      const nWave = Math.min(62, Math.round(34 * sCap));
      for (let i = 0; i < nWave; i++) {
        const a = (i / nWave) * Math.PI * 2 + (Math.random() - 0.5) * 0.24;
        const rad = (0.55 + Math.random() * 1.85) * Math.min(2.2, s);
        const outSpd = (4.8 + Math.random() * 10.5) * sCap;
        const upSpd = (3.4 + Math.random() * 6.8) * sCap;
        const origin = new THREE.Vector3(p.x + Math.cos(a) * rad, p.y + 0.22 + Math.random() * 0.55, p.z + Math.sin(a) * rad);
        const vel = new THREE.Vector3(Math.cos(a) * outSpd, upSpd, Math.sin(a) * outSpd);
        this.spawnPuff(
          origin,
          vel,
          this.dustTex,
          i % 3 === 0 ? 0xb46528 : (i % 3 === 1 ? 0xd2863e : 0xe49f54),
          (1.45 + Math.random() * 0.85) * Math.min(1.9, 0.7 + s * 0.55),
          (6.5 + Math.random() * 4.5) * Math.min(2.2, 0.7 + s * 0.65),
          2.35 + Math.random() * 1.55,
          0.90 * Math.min(1, s),
          1.15,
          -0.26
        );
      }

      // Colunas gigantes de poeira & areia VOANDO MUITO ALTO PRA CIMA (efeito cinematográfico explosivo de pouso!)
      const nPlume = Math.min(58, Math.round(32 * sCap));
      for (let i = 0; i < nPlume; i++) {
        const a = (i / Math.max(1, nPlume)) * Math.PI * 2 + Math.random() * 0.35;
        const inner = i % 3 === 0;
        const rad = (inner ? (0.25 + Math.random() * 0.95) : (0.65 + Math.random() * 1.85)) * Math.min(2.2, s);
        const highUp = (inner ? (12.5 + Math.random() * 16.5) : (8.0 + Math.random() * 12.0)) * Math.min(2.35, 0.72 + s * 0.68);
        const outV = (inner ? (0.9 + Math.random() * 2.2) : (2.2 + Math.random() * 4.8)) * sCap;
        this.spawnPuff(
          new THREE.Vector3(p.x + Math.cos(a) * rad, p.y + 0.20 + Math.random() * 0.65, p.z + Math.sin(a) * rad),
          new THREE.Vector3(Math.cos(a) * outV, highUp, Math.sin(a) * outV),
          this.dustTex,
          i % 3 === 0 ? 0xa95b22 : (i % 3 === 1 ? 0xd2843a : 0xe8a458),
          (1.45 + Math.random() * 0.95) * Math.min(2.0, 0.78 + s * 0.52),
          (6.4 + Math.random() * 4.2) * Math.min(2.25, 0.78 + s * 0.62),
          2.85 + Math.random() * 1.55,
          0.90 * Math.min(1, s),
          1.15,
          -0.46
        );
      }

      // Torrões escuros de areia e detritos saltando PRA CIMA em arco parabólico no impacto do pouso!
      if (this.debrisData && this.maxDebris) {
        const nClods = Math.min(48, Math.round(24 * sCap));
        for (let k = 0; k < nClods; k++) {
          const d = this.debrisData[this.debrisHead];
          this.debrisHead = (this.debrisHead + 1) % this.maxDebris;
          const ang = Math.random() * Math.PI * 2;
          const r0 = (0.35 + Math.random() * 1.45) * Math.min(2.0, s);
          const outS = (2.8 + Math.random() * 8.5) * sCap;
          const upS = (8.5 + Math.random() * 14.0) * Math.min(2.0, 0.75 + s * 0.55);
          d.pos.set(p.x + Math.cos(ang) * r0, p.y + 0.14 + Math.random() * 0.35, p.z + Math.sin(ang) * r0);
          d.vel.set(Math.cos(ang) * outS, upS, Math.sin(ang) * outS);
          d.age = 0;
          d.maxAge = 1.35 + Math.random() * 0.85;
        }
      }

      // Nuvem baixa secundária de poeira fina assentando no solo (SEM pedrinhas brancas nem pontinhos feios!)
      const nFine = Math.min(26, Math.round(14 * sCap));
      for (let i = 0; i < nFine; i++) {
        const a = (i / Math.max(1, nFine)) * Math.PI * 2 + Math.random() * 0.4;
        const rad = (0.45 + Math.random() * 1.6) * Math.min(2.0, s);
        const spd = (2.8 + Math.random() * 6.5) * sCap;
        this.spawnPuff(
          new THREE.Vector3(p.x + Math.cos(a) * rad, p.y + 0.15, p.z + Math.sin(a) * rad),
          new THREE.Vector3(Math.cos(a) * spd, 1.4 + Math.random() * 2.8 * sCap, Math.sin(a) * spd),
          this.dustTex,
          i % 2 === 0 ? 0xc87a38 : 0xdc924a,
          0.95 * Math.min(1.6, 0.7 + s * 0.4),
          4.2 * Math.min(1.8, 0.7 + s * 0.5),
          1.85 + Math.random() * 1.0,
          0.55 * Math.min(1, s),
          1.45,
          -0.25
        );
      }
    }

    // Efeito visual de areia e poeira escorregando para dentro do buraco do laser quando o personagem anda perto e empurra areia!
    spawnSandSlideIntoHole(edgePos, pushDirX, pushDirZ) {
      const p = edgePos;
      this.spawnPuff(
        new THREE.Vector3(p.x + (Math.random() - 0.5) * 0.45, p.y + 0.10, p.z + (Math.random() - 0.5) * 0.45),
        new THREE.Vector3(pushDirX * 1.6 + (Math.random() - 0.5) * 0.6, -0.45 + Math.random() * 0.55, pushDirZ * 1.6 + (Math.random() - 0.5) * 0.6),
        this.dustTex,
        0xd48a42,
        0.34 + Math.random() * 0.22,
        1.25 + Math.random() * 0.55,
        0.72 + Math.random() * 0.35,
        0.52,
        1.8,
        -1.2
      );
      for (let k = 0; k < 5; k++) {
        const d = this.debrisData[this.debrisHead];
        this.debrisHead = (this.debrisHead + 1) % this.maxDebris;
        d.pos.set(p.x + (Math.random() - 0.5) * 0.5, p.y + 0.08, p.z + (Math.random() - 0.5) * 0.5);
        d.vel.set(
          pushDirX * (1.2 + Math.random() * 1.8) + (Math.random() - 0.5) * 0.9,
          0.35 + Math.random() * 0.65,
          pushDirZ * (1.2 + Math.random() * 1.8) + (Math.random() - 0.5) * 0.9
        );
        d.age = 0;
        d.maxAge = 0.55 + Math.random() * 0.35;
      }
    }

    // Rastro contínuo de areia ao correr: levanta plumas de areia PRA CIMA que curvam pro lado levadas pelo vento!
    spawnRunDust(heroPos, heroVel, isSprint) {
      const spd = Math.hypot(heroVel.x, heroVel.z);
      if (spd < 3.8) return;
      const bx = -heroVel.x / spd;
      const bz = -heroVel.z / spd;
      const rx = -bz;
      const rz = bx;
      const nPlumes = isSprint ? 2 : 1;
      for (let j = 0; j < nPlumes; j++) {
        const sideJitter = (Math.random() - 0.5) * 0.56;
        const origin = new THREE.Vector3(
          heroPos.x + bx * (0.22 + j * 0.16) + rx * sideJitter,
          heroPos.y + 0.08 + Math.random() * 0.14,
          heroPos.z + bz * (0.22 + j * 0.16) + rz * sideJitter
        );
        // Sobe firme para cima + impulso inicial acompanhando o vento lateral do deserto (+X, +Z)!
        const vel = new THREE.Vector3(
          bx * (1.4 + Math.random() * 1.8) + 2.1 + (Math.random() - 0.5) * 0.9,
          (isSprint ? 2.5 : 1.75) + Math.random() * (isSprint ? 2.4 : 1.65),
          bz * (1.4 + Math.random() * 1.8) + 0.85 + (Math.random() - 0.5) * 0.9
        );
        this.spawnPuff(
          origin,
          vel,
          this.dustTex,
          Math.random() < 0.42 ? 0xc07232 : 0xdc9248,
          isSprint ? 0.65 : 0.52,
          isSprint ? 3.3 : 2.5,
          1.20 + Math.random() * 0.78,
          isSprint ? 0.70 : 0.56,
          1.22,
          -0.25
        );
      }

      // Grãos e pedrinhas chutados pra cima/trás e empurrados de lado pelo vento
      const nPeb = isSprint ? 4 : 3;
      for (let k = 0; k < nPeb; k++) {
        const d = this.debrisData[this.debrisHead];
        this.debrisHead = (this.debrisHead + 1) % this.maxDebris;
        d.pos.set(heroPos.x + bx * 0.18 + rx * (Math.random() - 0.5) * 0.5, heroPos.y + 0.08, heroPos.z + bz * 0.18 + rz * (Math.random() - 0.5) * 0.5);
        d.vel.set(
          bx * (2.2 + Math.random() * 3.4) + 1.4 + (Math.random() - 0.5) * 1.2,
          1.8 + Math.random() * (isSprint ? 3.2 : 2.2),
          bz * (2.2 + Math.random() * 3.4) + 0.55 + (Math.random() - 0.5) * 1.2
        );
        d.age = 0;
        d.maxAge = 0.60 + Math.random() * 0.52;
      }
    }

    // Pouso suave voando lentamente até a areia (entra andando + nuvem leve de areia dourada em volta!)
    spawnSoftTouchdownDust(groundPos, moveVel) {
      const p = groundPos;
      const vx = moveVel ? moveVel.x * 0.18 : 0;
      const vz = moveVel ? moveVel.z * 0.18 : 0;
      this.spawnRing(new THREE.Vector3(p.x, p.y + 0.06, p.z), null, 0xf2ca90, 0.35, 3.4, 0.42, 0.28);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + (Math.random() - 0.5) * 0.28;
        const rad = 0.24 + Math.random() * 0.45;
        const out = 1.1 + Math.random() * 2.0;
        this.spawnPuff(
          new THREE.Vector3(p.x + Math.cos(a) * rad, p.y + 0.08 + Math.random() * 0.12, p.z + Math.sin(a) * rad),
          new THREE.Vector3(Math.cos(a) * out + vx, 0.55 + Math.random() * 1.15, Math.sin(a) * out + vz),
          this.dustTex,
          i % 2 === 0 ? 0xdc9248 : 0xc07232,
          0.44 + Math.random() * 0.25,
          1.9 + Math.random() * 0.9,
          0.88 + Math.random() * 0.55,
          0.52,
          1.85,
          -0.16
        );
      }
    }

    // Efeito cinematográfico de solo ao sobrevoar próximo das dunas: ERGUE CORTINAS E VÓRTICES DE POEIRA PRA CIMA BEM DINÂMICO!
    spawnLowFlightGroundDust(groundPos, heroVel, proxFactor) {
      const pf = THREE.MathUtils.clamp(proxFactor, 0.12, 1.0);
      const hSpd = Math.hypot(heroVel.x, heroVel.z);
      const fastT = THREE.MathUtils.clamp(hSpd / 28.0, 0, 1);
      const bx = hSpd > 0.8 ? -heroVel.x / hSpd : 0;
      const bz = hSpd > 0.8 ? -heroVel.z / hSpd : 1;
      const rx = -bz;
      const rz = bx;

      // 1) Duas cortinas laterais em V + vórtice central de vácuo ERGUENDO POEIRA ALTO PRA CIMA dinamicamente!
      const nPuffs = fastT > 0.45 ? 9 : (fastT > 0.18 ? 7 : 5);
      for (let i = 0; i < nPuffs; i++) {
        const isWing = i < 4;
        const sideSign = isWing ? (i % 2 === 0 ? -1 : 1) : (Math.random() - 0.5) * 1.4;
        const latDist = isWing
          ? (0.70 + Math.random() * 1.25 + fastT * 1.15) * sideSign
          : (Math.random() - 0.5) * 1.25;
        const backDist = 0.20 + Math.random() * (1.8 + fastT * 2.8);
        const ox = groundPos.x + bx * backDist + rx * latDist;
        const oz = groundPos.z + bz * backDist + rz * latDist;
        const gy = this.getGroundY ? this.getGroundY(ox, oz, groundPos.y) : groundPos.y;
        const outSpd = isWing ? (2.8 + fastT * 6.4 + Math.random() * 2.2) * sideSign : (Math.random() - 0.5) * 3.2;
        const backSpd = 2.4 + fastT * 8.2;
        // Sobe forte pra cima (4.8m/s até 13.5m/s) em arco dinâmico de sucção!
        const upSpd = (isWing ? 4.8 : 6.0) + (Math.random() * 4.2 + fastT * 5.2) * (0.45 + 0.65 * pf);
        const pIdx = this.puffHead;
        this.spawnPuff(
          new THREE.Vector3(ox, gy + 0.10 + Math.random() * 0.25, oz),
          new THREE.Vector3(bx * backSpd + rx * outSpd, upSpd, bz * backSpd + rz * outSpd),
          this.dustTex,
          i % 3 === 0 ? 0xeca454 : (i % 2 === 0 ? 0xdf8d3e : 0xc46b28),
          0.78 + pf * 0.68,
          3.8 + pf * 3.4 + fastT * 3.2,
          1.35 + Math.random() * 0.95,
          (0.62 + pf * 0.36) * (0.76 + fastT * 0.24),
          1.18,
          -0.85
        );
        const pfObj = this.puffs[pIdx];
        if (pfObj) {
          pfObj.swirl = (1.6 + fastT * 2.4) * (sideSign >= 0 ? 1 : -1);
          pfObj.swirlPhase = Math.random() * 6.28;
          pfObj.spin = (Math.random() - 0.5) * 2.6;
        }
      }

      // 2) Spray denso e energético de grãos de areia arremessados PRA CIMA no vácuo do voo rasante!
      const nGrains = Math.round((8 + fastT * 14) * pf);
      for (let k = 0; k < nGrains; k++) {
        const d = this.debrisData[this.debrisHead];
        this.debrisHead = (this.debrisHead + 1) % this.maxDebris;
        const side = (Math.random() - 0.5) * 3.0;
        const ox = groundPos.x + bx * (0.2 + Math.random() * 1.4) + rx * side * 0.85;
        const oz = groundPos.z + bz * (0.2 + Math.random() * 1.4) + rz * side * 0.85;
        const gy = this.getGroundY ? this.getGroundY(ox, oz, groundPos.y) : groundPos.y;
        d.pos.set(ox, gy + 0.08, oz);
        d.vel.set(
          bx * (3.2 + fastT * 7.8) + rx * side * (2.2 + fastT * 3.8),
          (5.2 + Math.random() * 6.5 + fastT * 4.8) * (0.5 + 0.5 * pf),
          bz * (3.2 + fastT * 7.8) + rz * side * (2.2 + fastT * 3.8)
        );
        d.age = 0;
        d.maxAge = 0.82 + Math.random() * 0.65;
      }
    }

    // Parada brusca normal correndo no solo: rajada cinematográfica de vento + anel de ar + poeira na freada!
    triggerRunBrakeDust(heroPos, heroForward) {
      const fx = heroForward ? heroForward.x : 0;
      const fz = heroForward ? heroForward.z : -1;
      const rx = -fz;
      const rz = fx;
      const chestPos = new THREE.Vector3(heroPos.x, heroPos.y + 0.95, heroPos.z);

      // Anel suave de pressão de vento rompendo pra frente quando freia bruscamente!
      this.spawnRing(chestPos.clone().add(new THREE.Vector3(fx * 0.35, 0, fz * 0.35)), new THREE.Vector3(fx, 0, fz), 0xe2eef8, 0.45, 3.6, 0.34, 0.36);

      // Rajada de vapor/vento soprando para frente passando pelo corpo e capa
      for (let i = 0; i < 12; i++) {
        const sp = (Math.random() - 0.5) * 1.4;
        const origin = new THREE.Vector3(
          heroPos.x + rx * sp * 0.45,
          heroPos.y + 0.45 + Math.random() * 1.1,
          heroPos.z + rz * sp * 0.45
        );
        const vel = new THREE.Vector3(
          fx * (4.5 + Math.random() * 5.2) + rx * sp * 1.8,
          (Math.random() - 0.35) * 1.4,
          fz * (4.5 + Math.random() * 5.2) + rz * sp * 1.8
        );
        this.spawnPuff(origin, vel, this.airVaporTex, 0xe8f2fb, 0.42, 2.2 + Math.random() * 0.8, 0.52 + Math.random() * 0.28, 0.38, 2.4, 0.0);
      }

      // Poeira do solo deslizando na freada
      for (let i = 0; i < 16; i++) {
        const spread = (Math.random() - 0.5) * 1.1;
        const origin = new THREE.Vector3(
          heroPos.x + fx * (0.15 + Math.random() * 0.45) + rx * spread * 0.55,
          heroPos.y + 0.12 + Math.random() * 0.16,
          heroPos.z + fz * (0.15 + Math.random() * 0.45) + rz * spread * 0.55
        );
        const vel = new THREE.Vector3(
          fx * (1.8 + Math.random() * 3.8) + rx * spread * 2.4,
          0.95 + Math.random() * 2.1,
          fz * (1.8 + Math.random() * 3.8) + rz * spread * 2.4
        );
        this.spawnPuff(
          origin,
          vel,
          this.dustTex,
          i % 3 === 0 ? 0xbd7030 : 0xdc9248,
          0.64 + Math.random() * 0.35,
          2.7 + Math.random() * 1.4,
          0.98 + Math.random() * 0.65,
          0.68,
          1.7,
          -0.25
        );
      }
      // Pequenos pedregulhos saltando na derrapada
      for (let i = 0; i < 12; i++) {
        const d = this.debrisData[this.debrisHead];
        this.debrisHead = (this.debrisHead + 1) % this.maxDebris;
        const sp = (Math.random() - 0.5) * 2.2;
        d.pos.set(heroPos.x + fx * 0.25, heroPos.y + 0.12, heroPos.z + fz * 0.25);
        d.vel.set(fx * (2.2 + Math.random() * 3.2) + rx * sp, 1.8 + Math.random() * 2.8, fz * (2.2 + Math.random() * 3.2) + rz * sp);
        d.age = 0;
        d.maxAge = 0.65 + Math.random() * 0.5;
      }
    }

    // Fumaça preta DENSA escorrendo e subindo continuamente de dentro do capuz escuro!
    updateHoodSmoke(dt, headPos, headFwd, headUp, heroVel, laserIntensity) {
      if (!this.hoodSmokePool) return;
      const li = laserIntensity || 0;
      if (headPos && headFwd && headUp) {
        this.hoodSmokeTimer += dt;
        const interval = li > 0.2 ? 0.060 : 0.085;
        if (this.hoodSmokeTimer >= interval) {
          this.hoodSmokeTimer = 0;
          const h = this.hoodSmokePool[this.hoodSmokeHead];
          this.hoodSmokeHead = (this.hoodSmokeHead + 1) % this.hoodSmokePool.length;
          const sideX = -headFwd.z;
          const sideZ = headFwd.x;
          const jitter = (Math.random() - 0.5) * 0.13;
          // Nasce bem dentro da cavidade escura do capuz (logo abaixo e nas bordas do rosto, deixando os olhos brilhando!)
          h.sp.position.set(
            headPos.x + headFwd.x * 0.062 + sideX * jitter,
            headPos.y + headUp.y * (-0.055 + Math.random() * 0.055) + headFwd.y * 0.062,
            headPos.z + headFwd.z * 0.062 + sideZ * jitter
          );
          const vx = heroVel ? heroVel.x * 0.20 : 0;
          const vy = heroVel ? heroVel.y * 0.16 : 0;
          const vz = heroVel ? heroVel.z * 0.20 : 0;
          h.vel.set(
            vx + headFwd.x * (0.16 + Math.random() * 0.22) + sideX * (jitter * 2.6),
            vy + 0.30 + Math.random() * 0.44 + li * 0.36,
            vz + headFwd.z * (0.16 + Math.random() * 0.22) + sideZ * (jitter * 2.6)
          );
          h.age = 0;
          h.maxAge = 0.85 + Math.random() * 0.55;
          h.s0 = 0.10 + Math.random() * 0.05;
          h.s1 = 0.30 + Math.random() * 0.16 + li * 0.08;
          h.rotSpd = (Math.random() - 0.5) * 2.4;
          h.sp.material.rotation = Math.random() * Math.PI * 2;
          h.sp.material.color.setHex(Math.random() < 0.38 ? 0x3a0709 : h.baseShade);
          h.sp.scale.set(h.s0, h.s0, 1);
          h.sp.visible = true;
        }
      }

      for (let i = 0; i < this.hoodSmokePool.length; i++) {
        const h = this.hoodSmokePool[i];
        if (h.age >= h.maxAge) continue;
        h.age += dt;
        if (h.age >= h.maxAge) { h.sp.visible = false; continue; }
        const t = h.age / h.maxAge;
        // Leve sinuosidade de fumaça real subindo no ar
        h.sp.position.x += (h.vel.x + Math.sin(this.time * 3.5 + i) * 0.09) * dt;
        h.sp.position.y += h.vel.y * dt;
        h.sp.position.z += (h.vel.z + Math.cos(this.time * 3.1 + i * 1.3) * 0.09) * dt;
        h.vel.multiplyScalar(Math.max(0.2, 1 - dt * 1.4));
        h.vel.y += 0.22 * dt;
        h.sp.material.rotation += h.rotSpd * dt;
        const sc = THREE.MathUtils.lerp(h.s0, h.s1, Math.pow(t, 0.72));
        h.sp.scale.set(sc, sc, 1);
        const fadeIn = Math.min(1.0, t / 0.18);
        const fadeOut = (1.0 - t) * (1.0 - t);
        h.sp.material.opacity = fadeIn * Math.pow(fadeOut, 2.6) * h.baseOp * 1.6;
      }
    }

    resetTrails(heroPos) {
      for (let t = 0; t < this.trails.length; t++) {
        this.trails[t].initialized = false;
        this.trails[t].mesh.visible = false;
      }
      if (this.groundWakeMesh) {
        this.groundWakeMesh.visible = false;
        this.groundWakeInitialized = false;
        this.groundWakeOpacity = 0;
      }
      this.machCone.visible = false;
      this.trailIntensity = 0;
      this.machIntensity = 0;
    }

    // Explosão cinematográfica vermelha ao romper a barreira para o SUPERSÔNICO 2 (Mach 2)!
    triggerSupersonic2Boom(heroPos, dirVec) {
      const fwd = (dirVec && dirVec.lengthSq() > 0.01) ? dirVec.clone().normalize() : new THREE.Vector3(0, 0, -1);
      const c = heroPos.clone().addScaledVector(fwd, -0.2);
      this.spawnRing(c, fwd, 0xff1a12, 0.55, 11.5, 0.52, 0.85);
      this.spawnRing(c.clone().addScaledVector(fwd, -0.55), fwd, 0xff7840, 0.45, 8.4, 0.42, 0.72);
      this.spawnRing(c.clone().addScaledVector(fwd, 0.35), fwd, 0xffffff, 0.35, 6.2, 0.32, 0.68);
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2 + Math.random() * 0.25;
        const spd = 6.0 + Math.random() * 9.5;
        this.spawnPuff(
          c.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6)),
          new THREE.Vector3(Math.cos(a) * spd - fwd.x * 6.0, (Math.random() - 0.5) * 5.0 - fwd.y * 6.0, Math.sin(a) * spd - fwd.z * 6.0),
          this.darkSmokeTex,
          i % 3 === 0 ? 0xff1e14 : 0x6b060a,
          0.55, 3.6 + Math.random() * 1.5, 0.58 + Math.random() * 0.32, 0.72, 2.8, 0.0
        );
      }
    }

    update(dt, heroPos, heroVel, heroRight, isFlying, onAirBrakeCb, limbPositions, camPos, super2Blend, spaceBlend) {
      this.time += dt;
      if (this.brakeCooldown > 0) this.brakeCooldown -= dt;
      const s2 = THREE.MathUtils.clamp(super2Blend || 0, 0, 1);
      const sp = THREE.MathUtils.clamp(spaceBlend || 0, 0, 1);

      const spd = heroVel.length();

      // Detecta PARADA BRUSCA NO AR (velocidade cai abruptamente de >21 para <15 ou desaceleração forte!)
      if (isFlying) {
        const decel = (this.prevFlightSpeed - spd) / Math.max(0.01, dt);
        if (this.prevFlightSpeed > 22 && decel > 34 && this.brakeCooldown <= 0) {
          this.brakeCooldown = 0.85;
          this.triggerAirBrakeBurst(heroPos, heroVel.lengthSq() > 1 ? heroVel : null);
          if (onAirBrakeCb) onAirBrakeCb();
        }
        this.prevFlightSpeed = THREE.MathUtils.lerp(this.prevFlightSpeed, spd, 1 - Math.exp(-9 * dt));
      } else {
        this.prevFlightSpeed = 0;
      }

      // Intensidade do Rastro Cinematográfico nas Mãos e Pés (no ESPAÇO acende bem mais cedo, forte e nítido!)
      const minSpdTrail = 4.2 - sp * 2.4;
      const denomTrail = 15.0 - sp * 5.8;
      const targetTrail = isFlying ? THREE.MathUtils.clamp((spd - minSpdTrail) / denomTrail + s2 * 0.5 + sp * (spd > 2.2 ? 0.35 : 0.0), 0.0, 1.0) : 0.0;
      this.trailIntensity = THREE.MathUtils.lerp(this.trailIntensity, targetTrail, 1 - Math.exp(-9.0 * dt));

      // Intensidade Supersônica (vórtices de vapor e filamentos de plasma — no espaço já brilha em velocidade orbital!)
      const targetMach = isFlying ? THREE.MathUtils.clamp((spd - (17.0 - sp * 11.5)) / (22.0 - sp * 7.0) + s2 * 0.5 + sp * 0.25, 0.0, 1.0) : 0.0;
      this.machIntensity = THREE.MathUtils.lerp(this.machIntensity, targetMach, 1 - Math.exp(-8.5 * dt));

      this.trailMat.uniforms.uTime.value = this.time;
      this.trailMat.uniforms.uOpacity.value = Math.min(1.0, this.trailIntensity * (1.0 + s2 * 0.35 + sp * 0.45));
      if (this.trailMat.uniforms.uSpace) this.trailMat.uniforms.uSpace.value = sp;
      if (this.trailGlowMat) {
        this.trailGlowMat.uniforms.uTime.value = this.time;
        this.trailGlowMat.uniforms.uOpacity.value = Math.min(1.0, this.trailIntensity * (0.82 + this.machIntensity * 0.45 + s2 * 0.40 + sp * 0.65));
        if (this.trailGlowMat.uniforms.uSuper2) this.trailGlowMat.uniforms.uSuper2.value = s2;
        if (this.trailGlowMat.uniforms.uSpace) this.trailGlowMat.uniforms.uSpace.value = sp;
      }
      if (this.slipMat) {
        if (this.slipMat.uniforms.uSuper2) this.slipMat.uniforms.uSuper2.value = s2;
        if (this.slipMat.uniforms.uSpace) this.slipMat.uniforms.uSpace.value = sp;
      }

      // Pulsos contínuos de anéis vermelhos de compressão aerodinâmica durante o SUPERSÔNICO 2!
      if (isFlying && s2 > 0.25 && spd > 38) {
        this.super2RingTimer = (this.super2RingTimer || 0) + dt;
        if (this.super2RingTimer >= 0.16) {
          this.super2RingTimer = 0;
          const dirS2 = heroVel.clone().normalize();
          const rPos = (limbPositions && limbPositions.torso) ? limbPositions.torso.clone() : heroPos.clone();
          this.spawnRing(rPos.addScaledVector(dirS2, -0.35), dirS2, Math.random() < 0.72 ? 0xff1e12 : 0xff6e32, 0.45, 5.4 + s2 * 2.4, 0.34, 0.48 * s2);
        }
      }

      // Atualiza as fitas cinematográficas saindo EXATAMENTE das 2 Mãos e 2 Pés (mesmo de ponta-cabeça 360°!)
      if (this.trailIntensity > 0.02 && spd > 1.8) {
        _dir.copy(heroVel).normalize();
        const bodyUp = (limbPositions && limbPositions.bodyUp) ? limbPositions.bodyUp : _up;
        _side.crossVectors(_dir, bodyUp);
        if (_side.lengthSq() < 0.001) _side.copy(heroRight);
        else _side.normalize();
        const upOrtho = _tmpA.crossVectors(_side, _dir).normalize();

        for (let t = 0; t < this.trails.length; t++) {
          const tr = this.trails[t];
          if (limbPositions && tr.limb && limbPositions[tr.limb]) {
            // Posição 3D exata do osso da mão ou do pé em espaço mundial (ZERO alocação GC por frame!)
            _headPos.copy(limbPositions[tr.limb]).addScaledVector(_dir, -0.04);
          } else {
            _headPos.copy(heroPos)
              .addScaledVector(heroRight, tr.offsetSide)
              .addScaledVector(bodyUp, tr.offsetUp)
              .addScaledVector(_dir, -0.18);
          }

          if (!tr.initialized) {
            for (let i = 0; i <= tr.segs; i++) {
              tr.pts[i].pos.copy(_headPos);
              tr.pts[i].side.copy(_side);
            }
            tr.initialized = true;
          }

          const followRate = sp > 0.25
            ? Math.min(0.84, dt * (20 + spd * 0.22))
            : Math.min(0.92, dt * (34 + spd * 0.42));
          for (let i = tr.segs; i > 0; i--) {
            tr.pts[i].pos.lerp(tr.pts[i - 1].pos, followRate);
            const frac = i / tr.segs;
            const swirlAng = this.time * 10.5 + i * 0.38 + tr.vortexPhase;
            const swirlAmp = 0.018 * frac * (0.6 + 0.8 * this.machIntensity + sp * 0.7);
            tr.pts[i].pos.addScaledVector(_side, Math.cos(swirlAng) * swirlAmp);
            tr.pts[i].pos.addScaledVector(upOrtho, Math.sin(swirlAng) * swirlAmp);
          }
          tr.pts[0].pos.copy(_headPos);

          const posArr = tr.geo.attributes.position.array;
          for (let i = 0; i <= tr.segs; i++) {
            const frac = i / tr.segs;
            const pt = tr.pts[i].pos;
            if (i === 0) _segTan.subVectors(tr.pts[0].pos, tr.pts[1].pos);
            else if (i === tr.segs) _segTan.subVectors(tr.pts[i - 1].pos, tr.pts[i].pos);
            else _segTan.subVectors(tr.pts[i - 1].pos, tr.pts[i + 1].pos);
            if (_segTan.lengthSq() < 1e-6) _segTan.copy(_dir);
            else _segTan.normalize();

            _ribbonSide.set(0, 0, 0);
            if (camPos) {
              _toCam.subVectors(camPos, pt);
              if (_toCam.lengthSq() > 1e-4) {
                _toCam.normalize();
                _ribbonSide.crossVectors(_toCam, _segTan);
              }
            }
            if (_ribbonSide.lengthSq() < 1e-5) _ribbonSide.copy(_side);
            else _ribbonSide.normalize();
            tr.pts[i].side.copy(_ribbonSide);

            const halfW = tr.baseWidth * (0.42 + frac * 1.45) * (0.72 + 0.52 * this.machIntensity) * (1.0 + s2 * 0.44) * (1.0 + sp * (tr.isSlip ? 1.15 : 0.78));
            const idx = i * 6;
            posArr[idx]     = pt.x - _ribbonSide.x * halfW;
            posArr[idx + 1] = pt.y - _ribbonSide.y * halfW;
            posArr[idx + 2] = pt.z - _ribbonSide.z * halfW;
            posArr[idx + 3] = pt.x + _ribbonSide.x * halfW;
            posArr[idx + 4] = pt.y + _ribbonSide.y * halfW;
            posArr[idx + 5] = pt.z + _ribbonSide.z * halfW;
          }
          tr.geo.attributes.position.needsUpdate = true;
          tr.mesh.visible = !tr.isSlip || this.machIntensity > 0.03 || s2 > 0.03 || sp > 0.12;
        }

        // Volutas orgânicas de fumaça preta/vermelha (no espaço: vapor luminoso carmesim/azul-prata para destacar contra as estrelas!)
        this.wispTimer += dt;
        const wispInt = s2 > 0.25 ? 0.040 : (sp > 0.35 ? 0.042 : (this.machIntensity > 0.3 ? 0.048 : 0.072));
        if (this.wispTimer >= wispInt) {
          this.wispTimer = 0;
          const pickLimb = _limbKeys[(Math.random() * 4) | 0];
          if (limbPositions && limbPositions[pickLimb]) _tmpB.copy(limbPositions[pickLimb]).addScaledVector(_dir, -0.25);
          else _tmpB.set(heroPos.x, heroPos.y + 1.0, heroPos.z).addScaledVector(_dir, -0.65);
          _tmpC.copy(_dir).multiplyScalar(-spd * (sp > 0.35 ? 0.08 : 0.14));
          _tmpC.x += (Math.random() - 0.5) * (1.6 + s2 * 1.8 + sp * 1.4);
          _tmpC.y += (Math.random() - 0.5) * (1.4 + s2 * 1.6 + sp * 1.2);
          _tmpC.z += (Math.random() - 0.5) * (1.6 + s2 * 1.8 + sp * 1.4);
          const inSpaceGlow = sp > 0.32;
          this.spawnPuff(
            _tmpB, _tmpC,
            inSpaceGlow ? this.airVaporTex : this.darkSmokeTex,
            inSpaceGlow
              ? (Math.random() < (0.45 + s2 * 0.4) ? 0xff3b30 : 0xa8d4ff)
              : (Math.random() < (0.48 + s2 * 0.38) ? 0xff1618 : 0x1a0608),
            (0.42 + s2 * 0.22) * (1.0 + sp * 0.55),
            (2.2 + this.machIntensity * 1.4 + s2 * 1.5) * (1.0 + sp * 0.65),
            (0.65 + Math.random() * 0.28) * (1.0 + sp * 0.55),
            Math.min(0.92, (0.54 + s2 * 0.28 + sp * 0.28) * this.trailIntensity),
            inSpaceGlow ? 1.4 : 2.2, 0
          );
        }
      } else if (this.trailIntensity <= 0.02) {
        for (let t = 0; t < this.trails.length; t++) {
          this.trails[t].mesh.visible = false;
          this.trails[t].initialized = false;
        }
      }

      // Atualiza Esteira 3D Persistente de Areia no Solo erguendo bordas em V quando voando próximo ao chão!
      if (this.groundWakeMesh) {
        const gYHere = this.getGroundY ? this.getGroundY(heroPos.x, heroPos.z, heroPos.y) : 0;
        const altHere = heroPos.y - gYHere;
        const hSpd = Math.hypot(heroVel.x, heroVel.z);
        const lowSkim = (isFlying && altHere < 14.5 && hSpd > 2.0)
          ? THREE.MathUtils.clamp((1.0 - altHere / 14.5) * THREE.MathUtils.clamp(hSpd / 13.0, 0.30, 1.0), 0.0, 1.0)
          : 0.0;
        this.groundWakeOpacity = THREE.MathUtils.lerp(this.groundWakeOpacity, lowSkim, 1 - Math.exp(-(lowSkim > 0.05 ? 8.5 : 2.2) * dt));
        this.groundWakeMat.uniforms.uTime.value = this.time;
        this.groundWakeMat.uniforms.uOpacity.value = this.groundWakeOpacity;

        if (this.groundWakeOpacity > 0.015) {
          const wSegs = this.groundWakeSegs;
          const wPts = this.groundWakePts;
          const headGround = new THREE.Vector3(heroPos.x, gYHere + 0.14, heroPos.z);
          const flatSide = hSpd > 0.5
            ? new THREE.Vector3(-heroVel.z / hSpd, 0, heroVel.x / hSpd)
            : new THREE.Vector3(heroRight.x, 0, heroRight.z).normalize();

          if (!this.groundWakeInitialized) {
            for (let i = 0; i <= wSegs; i++) {
              wPts[i].pos.copy(headGround);
              wPts[i].side.copy(flatSide);
            }
            this.groundWakeInitialized = true;
          }
          if (lowSkim > 0.02) {
            const wakeFollow = Math.min(0.90, dt * (28 + hSpd * 0.40));
            for (let i = wSegs; i > 0; i--) {
              wPts[i].pos.lerp(wPts[i - 1].pos, wakeFollow);
              wPts[i].pos.y = (this.getGroundY ? this.getGroundY(wPts[i].pos.x, wPts[i].pos.z, wPts[i].pos.y) : gYHere) + 0.14 + (i / wSegs) * (0.45 + this.groundWakeOpacity * 1.15);
              wPts[i].side.lerp(wPts[i - 1].side, wakeFollow).normalize();
            }
            wPts[0].pos.copy(headGround);
            wPts[0].side.copy(flatSide);
          }

          const wArr = this.groundWakeGeo.attributes.position.array;
          for (let i = 0; i <= wSegs; i++) {
            const frac = i / wSegs;
            const halfW = (1.35 + frac * 4.65) * (0.78 + 0.45 * this.machIntensity);
            const pt = wPts[i].pos;
            const sd = wPts[i].side;
            const edgeLift = (0.24 + frac * 1.75) * this.groundWakeOpacity * (1.0 - frac * 0.25);
            const idx = i * 6;
            wArr[idx]     = pt.x - sd.x * halfW;
            wArr[idx + 1] = pt.y + edgeLift;
            wArr[idx + 2] = pt.z - sd.z * halfW;
            wArr[idx + 3] = pt.x + sd.x * halfW;
            wArr[idx + 4] = pt.y + edgeLift;
            wArr[idx + 5] = pt.z + sd.z * halfW;
          }
          this.groundWakeGeo.attributes.position.needsUpdate = true;
          this.groundWakeMesh.visible = true;
        } else {
          this.groundWakeMesh.visible = false;
          this.groundWakeInitialized = false;
        }
      }

      // Novo efeito realista e cinemático de voo em alta velocidade (SEM cone branco artificial!):
      // Filamentos de cisalhamento de ar + condensação atmosférica sutil + estouro único ao romper barreira de velocidade!
      if (this.slipMat) {
        this.slipMat.uniforms.uTime.value = this.time;
        this.slipMat.uniforms.uIntensity.value = this.machIntensity;
      }
      this.machCone.visible = false;
      if (this.machIntensity > 0.06 && spd > 12) {
        _dir.copy(heroVel).normalize();
        const upRef = Math.abs(_dir.y) > 0.92 ? _altUp : _up;
        _side.crossVectors(_dir, upRef).normalize();
        _orthoUp.crossVectors(_side, _dir).normalize();

        // Estouro único e discreto de pressão atmosférica apenas ao entrar em velocidade supersônica (nunca spam!)
        if (!this.wasSupersonic && this.machIntensity > 0.36) {
          this.wasSupersonic = true;
          const boomPos = new THREE.Vector3(heroPos.x, heroPos.y + 1.0, heroPos.z).addScaledVector(_dir, -0.45);
          this.spawnRing(boomPos, _dir, 0xdbeafe, 0.65, 6.2, 0.42, 0.30);
        }

        // Névoa fina de condensação aerodinâmica (intervalo otimizado sem GC churn!)
        this.boomTimer += dt;
        if (this.boomTimer >= 0.085) {
          this.boomTimer = 0;
          const sideSign = Math.random() < 0.5 ? -1 : 1;
          const latOff = sideSign * (0.34 + Math.random() * 0.28);
          const vertOff = (Math.random() - 0.45) * 0.45;
          _tmpB.set(heroPos.x, heroPos.y + 1.0, heroPos.z)
            .addScaledVector(_dir, -0.35 + Math.random() * 0.55)
            .addScaledVector(_side, latOff)
            .addScaledVector(_orthoUp, vertOff);
          _tmpC.copy(_dir).multiplyScalar(-spd * (0.22 + Math.random() * 0.14))
            .addScaledVector(_side, sideSign * (0.8 + Math.random() * 1.4))
            .addScaledVector(_orthoUp, (Math.random() - 0.5) * 1.1);
          this.spawnPuff(
            _tmpB, _tmpC, this.airVaporTex, 0xeaf4ff,
            0.24 + Math.random() * 0.18, 1.55 + this.machIntensity * 1.25,
            0.32 + Math.random() * 0.20, 0.19 * this.machIntensity, 2.9, 0.0
          );
        }
      } else {
        this.wasSupersonic = false;
      }

      // Atualiza Anéis de Onda de Choque
      for (let i = 0; i < this.rings.length; i++) {
        const r = this.rings[i];
        if (r.age >= r.maxAge) continue;
        r.age += dt;
        if (r.age >= r.maxAge) { r.mesh.visible = false; continue; }
        const t = r.age / r.maxAge;
        const sc = THREE.MathUtils.lerp(r.startR, r.endR, 1 - Math.pow(1 - t, 2.2));
        r.mesh.scale.set(sc, sc, sc);
        r.mesh.material.opacity = (1 - t) * (1 - t) * r.baseOp;
      }

      // Atualiza Nuvens de Areia / Poeira / Vento — vento lateral contínuo do deserto arrasta a areia suspensa pro lado!
      const windGust = 1.0 + 0.28 * Math.sin(this.time * 0.85);
      const windAx = 3.9 * windGust;
      const windAz = 1.55 * windGust;
      for (let i = 0; i < this.puffs.length; i++) {
        const p = this.puffs[i];
        if (p.age >= p.maxAge) continue;
        p.age += dt;
        if (p.age >= p.maxAge) { p.sp.visible = false; continue; }
        const t = p.age / p.maxAge;
        // Vento lateral + turbulência orgânica em vórtice arrasta nuvens de poeira/areia enquanto sobem!
        if (p.sp.material.map === this.dustTex) {
          p.vel.x += windAx * dt;
          p.vel.z += windAz * dt;
          if (p.swirl) {
            const ph = (p.swirlPhase || 0) + p.age * 5.2;
            p.vel.x += Math.cos(ph) * p.swirl * dt;
            p.vel.z += Math.sin(ph) * p.swirl * dt;
          }
          if (p.spin) p.sp.material.rotation += p.spin * dt;
        }
        p.vel.y += p.grav * dt;
        p.sp.position.addScaledVector(p.vel, dt);
        p.vel.multiplyScalar(Math.max(0.1, 1 - p.drag * dt));
        const sc = THREE.MathUtils.lerp(p.s0, p.s1, Math.pow(t, 0.68));
        p.sp.scale.set(sc, sc, 1);
        const fadeIn = Math.min(1, t / 0.14);
        const fadeOut = 1 - t;
        p.sp.material.opacity = fadeIn * fadeOut * fadeOut * p.baseOp;
      }

      // Atualiza Grãos/Detritos de Areia (também sofrem leve deriva lateral do vento + cor dourada!)
      const dPos = this.debrisGeo.attributes.position.array;
      const dCol = this.debrisGeo.attributes.color.array;
      let anyD = false;
      for (let i = 0; i < this.maxDebris; i++) {
        const d = this.debrisData[i];
        if (d.age >= d.maxAge) { dPos[i * 3 + 1] = -999; continue; }
        anyD = true;
        d.age += dt;
        if (d.age >= d.maxAge) { dPos[i * 3 + 1] = -999; continue; }
        d.vel.x += windAx * 0.65 * dt;
        d.vel.z += windAz * 0.65 * dt;
        d.vel.y -= 16.5 * dt;
        d.pos.addScaledVector(d.vel, dt);
        const gY = this.getGroundY(d.pos.x, d.pos.z, d.pos.y) + 0.05;
        if (d.pos.y < gY) {
          d.pos.y = gY;
          d.vel.y = Math.abs(d.vel.y) * 0.24;
          d.vel.x *= 0.52;
          d.vel.z *= 0.52;
        }
        dPos[i * 3] = d.pos.x; dPos[i * 3 + 1] = d.pos.y; dPos[i * 3 + 2] = d.pos.z;
        const life = 1 - d.age / d.maxAge;
        dCol[i * 3]     = 0.56 * life + 0.14;
        dCol[i * 3 + 1] = 0.26 * life + 0.06;
        dCol[i * 3 + 2] = 0.08 * life + 0.02;
      }
      if (anyD) {
        this.debrisGeo.attributes.position.needsUpdate = true;
        this.debrisGeo.attributes.color.needsUpdate = true;
      }

      // Atualiza Pedrinhas & Fragmentos de Rocha 3D Reais (decolagem, pisadas e pouso!)
      if (this.rockPool) {
        for (let i = 0; i < this.rockPool.length; i++) {
          const r = this.rockPool[i];
          if (r.age >= r.maxAge) continue;
          r.age += dt;
          if (r.age >= r.maxAge) { r.mesh.visible = false; continue; }
          r.vel.y -= 17.5 * dt;
          r.mesh.position.addScaledVector(r.vel, dt);
          r.mesh.rotation.x += r.rotVel.x * dt;
          r.mesh.rotation.y += r.rotVel.y * dt;
          r.mesh.rotation.z += r.rotVel.z * dt;
          const gY = this.getGroundY(r.mesh.position.x, r.mesh.position.z, r.mesh.position.y) + 0.04;
          if (r.mesh.position.y < gY) {
            r.mesh.position.y = gY;
            if (Math.abs(r.vel.y) > 1.1 && r.bounces < 3) {
              r.vel.y = -r.vel.y * 0.36;
              r.vel.x *= 0.56;
              r.vel.z *= 0.56;
              r.rotVel.multiplyScalar(0.55);
              r.bounces++;
            } else {
              r.vel.set(0, 0, 0);
              r.rotVel.set(0, 0, 0);
            }
          }
          const rem = r.maxAge - r.age;
          if (rem < 0.38) {
            const k = Math.max(0.01, rem / 0.38);
            r.mesh.scale.set(r.baseScale.x * k, r.baseScale.y * k, r.baseScale.z * k);
          }
        }
      }

      // Atualiza Cratera de Pouso (fica ~11 segundos no solo e some suavemente)
      if (this.craterAge < 11.0) {
        this.craterAge += dt;
        if (this.craterAge >= 11.0) this.craterMesh.visible = false;
        else {
          const op = this.craterAge < 7.5 ? 0.80 : 0.80 * Math.max(0, 1 - (this.craterAge - 7.5) / 3.5);
          this.craterMesh.material.opacity = op;
        }
      }
    }

    // SISTEMA CINEMATOGRÁFICO DE CORRIDA — SEM BLOOM/BRILHO NAS PERNAS (v67):
    // Trilhas sutis de deslocamento atmosférico / corrente de ar atrás do personagem (ZERO glow/bloom nas pernas!)
    updateLegRunBlur(dt, leftFootPos, rightFootPos, heroPos, vel, isGroundedRunning, leftHandPos, rightHandPos) {
      if (!this._legBlurGroup) {
        this._legBlurGroup = new THREE.Group();
        this._legBlurGroup.name = 'RunSlipstreamFX';
        this.scene.add(this._legBlurGroup);

        // Textura fina e translúcida de deslocamento de ar / fluxo atmosférico (SEM brilho luminoso, SEM círculo branco!)
        const c = document.createElement('canvas');
        c.width = 128; c.height = 64;
        const ctx = c.getContext('2d');
        ctx.clearRect(0, 0, 128, 64);
        const streaks = [
          [16, 0.16, 5],
          [32, 0.28, 7],
          [48, 0.16, 5],
        ];
        for (let k = 0; k < streaks.length; k++) {
          const [cy, alpha, thick] = streaks[k];
          const lg = ctx.createLinearGradient(4, cy, 124, cy);
          lg.addColorStop(0.0, 'rgba(130, 108, 90, 0.0)');
          lg.addColorStop(0.28, `rgba(148, 124, 102, ${alpha})`);
          lg.addColorStop(0.75, `rgba(116, 94, 76, ${alpha * 0.65})`);
          lg.addColorStop(1.0, 'rgba(92, 74, 58, 0.0)');
          ctx.fillStyle = lg;
          ctx.fillRect(4, cy - thick * 0.5, 120, thick);
        }
        this._legBlurTex = new THREE.CanvasTexture(c);

        // 16 filetes finos de deslocamento atmosférico / vento atrás do personagem (NormalBlending, ZERO bloom/glow!)
        this._runAirRibbons = [];
        const ribbonGeo = new THREE.PlaneGeometry(1.0, 0.18);
        for (let i = 0; i < 16; i++) {
          const rm = new THREE.MeshBasicMaterial({
            map: this._legBlurTex,
            color: i % 2 === 0 ? 0x9c836c : 0x765e4b,
            transparent: true,
            opacity: 0.0,
            depthWrite: false,
            side: THREE.DoubleSide,
            fog: false,
          });
          const m = new THREE.Mesh(ribbonGeo, rm);
        m.renderOrder = 14;
          m.visible = false;
          this._legBlurGroup.add(m);
          this._runAirRibbons.push({
            mesh: m,
            age: 99,
            maxAge: 0.22,
            baseOp: 0.18,
            baseLen: 0.85,
            baseH: 0.14,
            velX: 0,
            velY: 0,
            velZ: 0,
          });
        }
        this._runRibbonHead = 0;
        this._runRibbonTimer = 0;
      }

      const hSpd = vel ? Math.hypot(vel.x, vel.z) : 0;
      const runStr = isGroundedRunning ? THREE.MathUtils.clamp((hSpd - 6.2) / 7.5, 0, 1) : 0;

      if (runStr > 0.04 && heroPos) {
        const fwdX = hSpd > 0.2 ? vel.x / hSpd : 0;
        const fwdZ = hSpd > 0.2 ? vel.z / hSpd : -1;
        const rightX = -fwdZ, rightZ = fwdX;
        const runYaw = Math.atan2(fwdX, fwdZ);

        // Emite pequenas trilhas sutis de deslocamento de ar atrás do corpo/ombros/pés (NUNCA iluminando as pernas!)
        this._runRibbonTimer += dt;
        const interval = THREE.MathUtils.lerp(0.065, 0.024, runStr);
        if (this._runRibbonTimer >= interval) {
          this._runRibbonTimer = 0;
          const emitSlip = (ox, oy, oz, lenBase, opMul) => {
            const sl = this._runAirRibbons[this._runRibbonHead];
            this._runRibbonHead = (this._runRibbonHead + 1) % this._runAirRibbons.length;
            sl.mesh.position.set(ox, oy, oz);
            sl.mesh.rotation.set(0, runYaw + Math.PI * 0.5, (Math.random() - 0.5) * 0.10, 'YXZ');
            sl.age = 0;
            sl.maxAge = 0.14 + runStr * 0.12;
            sl.baseOp = (0.10 + runStr * 0.16) * opMul;
            sl.baseLen = lenBase + runStr * 0.65;
            sl.baseH = 0.10 + runStr * 0.08;
            sl.velX = -fwdX * (1.8 + runStr * 2.2);
            sl.velY = 0.18 + Math.random() * 0.35;
            sl.velZ = -fwdZ * (1.8 + runStr * 2.2);
            sl.mesh.visible = true;
          };
          const sideSign = (this._runRibbonHead % 2 === 0) ? 1 : -1;
          // Corrente de ar atrás dos ombros/quadril
          emitSlip(
            heroPos.x - fwdX * 0.45 + rightX * sideSign * (0.28 + Math.random() * 0.24),
            heroPos.y + 0.48 + Math.random() * 0.85,
            heroPos.z - fwdZ * 0.45 + rightZ * sideSign * (0.28 + Math.random() * 0.24),
            0.72,
            1.0
          );
          // Micro-fluxo raso atrás da passada sem tocar/brilhar sobre as pernas
          if (leftFootPos && rightFootPos) {
            const fp = sideSign < 0 ? leftFootPos : rightFootPos;
            emitSlip(
              fp.x - fwdX * 0.42 + rightX * sideSign * 0.14,
              fp.y + 0.14,
              fp.z - fwdZ * 0.42 + rightZ * sideSign * 0.14,
              0.56,
              0.82
            );
          }
        }
      }

      for (let i = 0; i < this._runAirRibbons.length; i++) {
        const a = this._runAirRibbons[i];
        if (a.age >= a.maxAge) continue;
        a.age += dt;
        if (a.age >= a.maxAge) {
          a.mesh.visible = false;
        } else {
          const t = a.age / a.maxAge;
          a.mesh.position.x += a.velX * dt;
          a.mesh.position.y += a.velY * dt;
          a.mesh.position.z += a.velZ * dt;
          a.mesh.scale.set(a.baseLen * (1.0 + t * 0.75), a.baseH * (1.0 - t * 0.35), 1);
          a.mesh.material.opacity = Math.sin(t * Math.PI) * (1.0 - t * 0.45) * a.baseOp;
        }
      }
    }
  }

  window.HeroFlightVFX = HeroFlightVFX;
})();
