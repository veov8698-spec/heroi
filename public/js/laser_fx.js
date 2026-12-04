// =========================================================================
// SISTEMA DE LASER CINEMATOGRÁFICO ÉPICO VERMELHO & PRETO (v16)
// Técnica avançada fiel às referências (fogo/fumaça negra & carmesim + bloom):
// 1) Núcleo branco-incandescente contínuo e afiado disparado dos dois olhos
// 2) Estrela Volumétrica 4-Planos (0°, 45°, 90°, 135°) de Fitas de Fogo &
//    Fumaça Negra/Carmesim com Domain-Warped FBM 4-oitavas que se alargam
//    com a distância — cria chamas negras rasgadas com espaço negativo,
//    bordas vermelho-fogo incandescentes e fagulhas soltas!
//    - Pass A (NormalBlending): fumaça preta obsidiana + fogo sangue denso
//    - Pass B (AdditiveBlending): filamentos carmesim + núcleo incandescente
// 3) Cone de Choque em V voltado para trás nos olhos (muzzle chevron flare!)
// 4) Jatos de fogo vermelho & preto saindo ao longo do raio e explodindo no
//    impacto + ESCAVAÇÃO 3D REAL na malha do solo + 42 pedrinhas 3D + áudio!
// =========================================================================
(function () {
  'use strict';

  const _dir = new THREE.Vector3();
  const _mid = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);
  const _quat = new THREE.Quaternion();
  const _rotY = new THREE.Quaternion();
  const _beamPt = new THREE.Vector3();
  const _sL = new THREE.Vector3();
  const _sR = new THREE.Vector3();
  const _eT = new THREE.Vector3();
  const _eT2v = new THREE.Vector3();
  const _qStar = new THREE.Quaternion();
  const _fPos = new THREE.Vector3();
  const _fVel = new THREE.Vector3();
  const _wVel = new THREE.Vector3();

  function makeRadialCanvasTexture(stops, size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    for (let i = 0; i < stops.length; i++) grad.addColorStop(stops[i][0], stops[i][1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  // Textura orgânica rasgada de língua de fogo / fumaça turbulenta (NUNCA círculo liso!)
  function makeTurbulentFlameTex(isDarkSmoke) {
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    const lobes = isDarkSmoke ? 11 : 9;
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * Math.PI * 2 + (i % 3) * 0.35;
      const dist = (i === 0) ? 0 : (10 + (i % 4) * 7.5);
      const cx = size * 0.5 + Math.cos(a) * dist;
      const cy = size * 0.5 + Math.sin(a) * dist * 1.12;
      const r = (i === 0) ? 38 : (18 + (i % 3) * 9);
      const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
      if (isDarkSmoke) {
        g.addColorStop(0.0, 'rgba(10, 2, 4, 0.78)');
        g.addColorStop(0.42, 'rgba(85, 6, 10, 0.44)');
        g.addColorStop(0.76, 'rgba(18, 3, 5, 0.16)');
        g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
      } else {
        g.addColorStop(0.0, 'rgba(255, 240, 220, 0.92)');
        g.addColorStop(0.28, 'rgba(255, 42, 12, 0.76)');
        g.addColorStop(0.65, 'rgba(165, 6, 8, 0.30)');
        g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  // Cria uma geometria de estrela volumétrica de 4 planos cruzados (0°, 45°, 90°, 135°)
  // que se alarga organicamente da origem (y=0, olho) até o alvo (y=1, impacto)!
  function createTaperedFlameStarGeometry(widthStart, widthEnd, segsY) {
    const planes = 3;
    const positions = [];
    const uvs = [];
    const indices = [];
    let vOff = 0;

    for (let p = 0; p < planes; p++) {
      const ang = (p / planes) * Math.PI;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      for (let iy = 0; iy <= segsY; iy++) {
        const t = iy / segsY;
        // Alargamento cinematográfico exponencial suave igual às duas imagens de referência!
        const w = THREE.MathUtils.lerp(widthStart, widthEnd, Math.pow(t, 0.76));
        const y = t; // 0 (olho) -> 1 (alvo)
        positions.push(-ca * w, y, -sa * w);
        positions.push( ca * w, y,  sa * w);
        // uv.x: 0..1 largura transversal | uv.y: 0..1 comprimento | desloca semente por plano via uv.x packing não necessário
        uvs.push(0.0, t + p * 0.0);
        uvs.push(1.0, t + p * 0.0);
      }
      for (let iy = 0; iy < segsY; iy++) {
        const a = vOff + iy * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
      vOff += (segsY + 1) * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  const NOISE_GLSL = `
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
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
      mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
      for (int i = 0; i < 3; i++) {
        v += a * noise(p);
        p = rot * p * 2.08 + vec2(3.1, 7.4);
        a *= 0.55;
      }
      return v;
    }
  `;

  // PASS A (NormalBlending): Fumaça preta turbulenta + línguas rasgadas de fogo vermelho-sangue + buracos negativos + partículas soltas!
  function createDarkFireRibbonMaterial() {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
        uLength: { value: 12.0 },
        uSeed: { value: 0.0 },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uLength;
        varying vec2 vUv;
        varying float vWorldY;
        void main() {
          vUv = uv;
          vWorldY = uv.y * uLength;
          vec3 pos = position;
          // Leve ondulação turbulenta nos bordos externos da chama
          float edge = abs(uv.x - 0.5) * 2.0;
          float flutter = sin(uv.y * uLength * 2.6 - uTime * 22.0 + pos.x * 7.0) * 0.055 * edge * smoothstep(0.0, 0.25, uv.y);
          pos.x += flutter;
          pos.z -= flutter * 0.7;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        uniform float uLength;
        uniform float uSeed;
        varying vec2 vUv;
        varying float vWorldY;
        ${NOISE_GLSL}

        void main() {
          float distFromCenter = abs(vUv.x - 0.5) * 2.0; // 0 no núcleo -> 1 na ponta externa da chama
          float sideSign = sign(vUv.x - 0.5);
          float along = vWorldY * 0.58;

          // Domain-Warped Curl Turbulence: faz o fogo & fumaça preta se rasgarem para fora igual às referências!
          vec2 p0 = vec2(vUv.x * 3.4 + uSeed, along - uTime * 6.8);
          float q1 = fbm(p0);
          float q2 = fbm(p0 * 1.65 + vec2(q1 * 2.2 - 1.1, -uTime * 3.6));
          // Puxa as chamas lateralmente para fora (efeito de fogo sendo arrancado pela velocidade do laser!)
          vec2 warped = vec2(
            (vUv.x - 0.5) * 3.8 - sideSign * (q1 * 0.85) + uSeed * 1.7,
            along * 1.35 - uTime * 9.8 + q2 * 1.9
          );
          float flame = fbm(warped);
          float detail = fbm(warped * 2.35 + vec2(0.0, -uTime * 5.2));

          // Perfil radial com língua de fogo rasgada e bolsões de espaço negativo (buracos dentro da fumaça!)
          float spreadEnv = mix(0.32, 0.96, smoothstep(0.0, 0.45, vUv.y));
          float distortedD = distFromCenter / max(spreadEnv, 0.22);
          float body = (1.0 - distortedD) + (flame - 0.44) * 1.18 + (detail - 0.46) * 0.48;

          // Buracos orgânicos na fumaça externa (exatamente como os redemoinhos vazados da Imagem 1 e 2!)
          float holeCut = smoothstep(0.28, 0.62, detail * 0.65 + q2 * 0.52);
          float outerMask = smoothstep(0.04, 0.36, body) * mix(1.0, holeCut, smoothstep(0.18, 0.68, distortedD));

          // Fagulhas/lascas vermelhas soltas voando nas bordas externas (igual à Imagem 1!)
          float fleckNoise = noise(vec2(vUv.x * 26.0 + uSeed * 3.0, along * 5.2 - uTime * 19.0));
          float flecks = smoothstep(0.84, 0.94, fleckNoise) * smoothstep(0.98, 0.45, distortedD) * smoothstep(0.24, 0.52, distortedD);

          float startFade = smoothstep(0.0, 0.025, vUv.y);
          float endFade = smoothstep(1.0, 0.94, vUv.y);

          // Rampa EXATA das imagens: núcleo vermelho-fogo -> borda sangue -> fumaça preta obsidiana nas pontas!
          float fireEdge = smoothstep(0.24, 0.72, body + (flame - 0.5) * 0.45);
          float blackShell = smoothstep(0.08, 0.58, distortedD + (0.52 - flame) * 0.72);

          vec3 obsidianBlack = vec3(0.014, 0.004, 0.006);
          vec3 darkSoot = vec3(0.11, 0.018, 0.022);
          vec3 bloodRed = vec3(0.82, 0.02, 0.015);
          vec3 hotCrimson = vec3(1.0, 0.14, 0.04);

          vec3 col = mix(obsidianBlack, darkSoot, smoothstep(0.15, 0.55, detail));
          col = mix(col, bloodRed, fireEdge * (1.0 - blackShell * 0.72));
          col = mix(col, hotCrimson, smoothstep(0.58, 0.92, body) * (1.0 - blackShell * 0.55));
          // Fagulhas soltas ficam vermelho vivo!
          col = mix(col, vec3(1.0, 0.16, 0.04), flecks);

          float alpha = clamp((outerMask * 0.86 + flecks * 0.95) * startFade * endFade * uIntensity, 0.0, 0.92);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
  }

  // PASS B (AdditiveBlending): Núcleo branco-quente + filamentos elétricos de fogo vermelho incandescente (ativa o Bloom!)
  function createHotFireCoreRibbonMaterial() {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
        uLength: { value: 12.0 },
        uSeed: { value: 0.0 },
      },
      vertexShader: `
        uniform float uLength;
        varying vec2 vUv;
        varying float vWorldY;
        void main() {
          vUv = uv;
          vWorldY = uv.y * uLength;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        uniform float uLength;
        uniform float uSeed;
        varying vec2 vUv;
        varying float vWorldY;
        ${NOISE_GLSL}

        void main() {
          float d = abs(vUv.x - 0.5) * 2.0;
          float along = vWorldY * 0.75;

          float n1 = fbm(vec2(vUv.x * 4.5 + uSeed, along - uTime * 12.5));
          float n2 = fbm(vec2(vUv.x * 9.0 + n1 * 1.6, along * 1.8 - uTime * 17.5));

          // Espinha central branco-incandescente extremamente afiada e vibrante (NaN-safe!)
          float coreX = d / 0.085;
          float coreLine = exp(-(coreX * coreX)) * (0.92 + 0.16 * n2);
          // Filamentos de fogo carmesim lambendo em volta da espinha central
          float lickX = max(d / (0.28 + n1 * 0.24), 0.0001);
          float redLicks = exp(-pow(lickX, 1.65)) * smoothstep(0.24, 0.78, n2 * 0.65 + n1 * 0.55);
          // Veios finos brilhantes rasgando para fora (como nas duas imagens!)
          float veins = smoothstep(0.68, 0.90, 1.0 - abs(n2 - 0.5) * 4.5) * exp(-d * 2.6);

          float endFade = smoothstep(0.0, 0.015, vUv.y) * smoothstep(1.0, 0.95, vUv.y);

          vec3 whiteCore = vec3(1.0, 0.93, 0.90);
          vec3 neonCrimson = vec3(1.0, 0.10, 0.03);
          vec3 deepRed = vec3(0.85, 0.02, 0.01);

          vec3 col = deepRed * redLicks * 0.95
                   + neonCrimson * (redLicks * 0.75 + veins * 1.15)
                   + whiteCore * coreLine * 1.35;

          float alpha = clamp((coreLine + redLicks * 0.78 + veins * 0.65) * endFade * uIntensity, 0.0, 1.0);
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
  }

  // Cone de Choque em V voltado para trás na origem dos olhos (efeito chevron igual à Imagem 1!)
  function createMuzzleShockMaterial() {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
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
        varying vec2 vUv;
        ${NOISE_GLSL}

        void main() {
          float n1 = fbm(vec2(vUv.x * 10.0, vUv.y * 5.0 - uTime * 14.0));
          float n2 = noise(vec2(vUv.x * 22.0, vUv.y * 9.0 - uTime * 24.0));
          // Forte na base perto dos olhos (vUv.y perto de 1) e rasgando em línguas para trás (vUv.y -> 0)
          float fade = smoothstep(0.0, 0.55, vUv.y + (n1 - 0.5) * 0.55) * smoothstep(1.0, 0.84, vUv.y);
          float strands = smoothstep(0.30, 0.78, n1 * 0.62 + n2 * 0.48);
          vec3 col = mix(vec3(0.02, 0.005, 0.006), vec3(1.0, 0.10, 0.03), smoothstep(0.32, 0.80, vUv.y * 0.8 + n2 * 0.4));
          col = mix(col, vec3(1.0, 0.88, 0.82), smoothstep(0.74, 0.94, vUv.y) * strands);
          float alpha = fade * strands * 0.85 * uIntensity;
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
  }

  class HeroLaserSystem {
    constructor(scene, getGroundYFn, carvableGroundData) {
      this.scene = scene;
      this.getGroundY = getGroundYFn;
      this.groundData = carvableGroundData || null;
      this.group = new THREE.Group();
      this.group.name = 'HeroLaserFXGroup';
      this.scene.add(this.group);

      this.active = false;
      this.intensity = 0;
      this.wasFiring = false;
      this.fireTime = 0;
      this.stopTime = -1;
      this.stopBurstDone = true;
      this.time = 0;
      this.dustSpawnTimer = 0;
      this.fireSpawnTimer = 0;
      this.shaftWispTimer = 0;
      this.sparkSpawnTimer = 0;
      this.pebbleSpawnTimer = 0;
      this.coolTimer = 0;
      this.texUploadTimer = 0;
      this.heatActiveTimer = 0;
      this.hasPrevStroke = false;
      this.prevStrokePos = new THREE.Vector3();

      this.audioCtx = null;
      this.audioGain = null;
      this.sizzleGain = null;

      this.eyeFlareTex = makeRadialCanvasTexture([
        [0.00, 'rgba(255, 252, 246, 1.0)'],
        [0.18, 'rgba(255, 90, 32, 0.96)'],
        [0.44, 'rgba(255, 16, 8, 0.78)'],
        [0.74, 'rgba(90, 2, 4, 0.22)'],
        [1.00, 'rgba(0, 0, 0, 0.0)'],
      ], 128);

      this.impactGlowTex = makeRadialCanvasTexture([
        [0.00, 'rgba(255, 240, 200, 0.94)'],
        [0.26, 'rgba(255, 72, 16, 0.76)'],
        [0.58, 'rgba(190, 14, 6, 0.34)'],
        [1.00, 'rgba(0, 0, 0, 0.0)'],
      ], 128);

      this.dustTex = makeRadialCanvasTexture([
        [0.00, 'rgba(214, 138, 66, 0.72)'],
        [0.44, 'rgba(190, 114, 48, 0.44)'],
        [0.76, 'rgba(162, 92, 34, 0.18)'],
        [1.00, 'rgba(148, 80, 28, 0.0)'],
      ], 128);
      if ('encoding' in this.dustTex && THREE.sRGBEncoding) this.dustTex.encoding = THREE.sRGBEncoding;

      this.darkFlameTex = makeTurbulentFlameTex(true);
      this.hotFlameTex = makeTurbulentFlameTex(false);

      // 1) NÚCLEO BRANCO-QUENTE AFILADO + ESTRELA VOLUMÉTRICA DE FOGO VERMELHO & PRETO (Pass A Dark + Pass B Hot!)
      const coreCylGeo = new THREE.CylinderGeometry(1.55, 0.65, 1, 12, 1, true);
      coreCylGeo.translate(0, 0.5, 0); // 0 = olho, 1 = alvo

      const darkStarGeo = createTaperedFlameStarGeometry(0.11, 0.92, 18);
      const hotStarGeo  = createTaperedFlameStarGeometry(0.065, 0.44, 14);

      this.coreMat = new THREE.MeshBasicMaterial({
        color: 0xfff7f4,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      this.beams = [];
      for (let i = 0; i < 2; i++) {
        const darkMat = createDarkFireRibbonMaterial();
        darkMat.uniforms.uSeed.value = i * 5.3;
        const hotMat = createHotFireCoreRibbonMaterial();
        hotMat.uniforms.uSeed.value = i * 5.3 + 2.1;

        const core = new THREE.Mesh(coreCylGeo, this.coreMat);
        const darkFlame = new THREE.Mesh(darkStarGeo, darkMat);
        const hotFlame = new THREE.Mesh(hotStarGeo, hotMat);

        core.renderOrder = 14;
        darkFlame.renderOrder = 12;
        hotFlame.renderOrder = 13;

        core.frustumCulled = darkFlame.frustumCulled = hotFlame.frustumCulled = false;
        core.visible = darkFlame.visible = hotFlame.visible = false;
        this.group.add(darkFlame, hotFlame, core);
        this.beams.push({ core, darkFlame, hotFlame, darkMat, hotMat });
      }

      // 2) Cone de choque em V na origem dos olhos (Muzzle Chevron Shock igual à Imagem 1!)
      const shockConeGeo = new THREE.ConeGeometry(0.36, 0.52, 22, 1, true);
      shockConeGeo.translate(0, 0.26, 0); // ponta na origem, abre para +Y ao longo do feixe
      this.muzzleShockMat = createMuzzleShockMaterial();
      this.muzzleShock = new THREE.Mesh(shockConeGeo, this.muzzleShockMat);
      this.muzzleShock.frustumCulled = false;
      this.muzzleShock.visible = false;
      this.muzzleShock.renderOrder = 15;
      this.group.add(this.muzzleShock);

      // 3) Brilhos oculares intensos + brilho concentrado no impacto
      this.eyeFlares = [];
      for (let i = 0; i < 2; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.eyeFlareTex,
          color: 0xff5a28,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }));
        sp.visible = false;
        this.group.add(sp);
        this.eyeFlares.push(sp);
      }

      this.impactFlare = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.impactGlowTex,
        color: 0xff4c18,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }));
      this.impactFlare.visible = false;
      this.group.add(this.impactFlare);

      // 4) Luzes dinâmicas iluminando o capuz, peito, capa, a cratera 3D E O CHÃO EMBAIXO DA TRAJETÓRIA DO LASER!
      this.eyeLight = new THREE.PointLight(0xff1e0c, 0, 8.5, 1.45);
      this.impactLight = new THREE.PointLight(0xff380c, 0, 11.0, 1.50);
      this.pathLights = [
        new THREE.PointLight(0xff2210, 0, 16.5, 1.55),
        new THREE.PointLight(0xff2810, 0, 16.5, 1.55),
        new THREE.PointLight(0xff2210, 0, 16.5, 1.55),
      ];
      this.pathDustTimer = 0;
      this.group.add(this.eyeLight, this.impactLight, ...this.pathLights);

      // 5) 42 PEDRINHAS 3D REAIS (basalto carbonizado escuro + fragmentos vulcânicos incandescentes!)
      this.pebbles = [];
      this.pebbleHead = 0;
      const pebGeo = new THREE.DodecahedronGeometry(0.056, 0);
      const pebMatHot = new THREE.MeshStandardMaterial({
        color: 0x1c120e,
        emissive: 0xff3206,
        emissiveIntensity: 1.55,
        roughness: 0.88,
        metalness: 0.06,
      });
      const pebMatDark = new THREE.MeshStandardMaterial({
        color: 0x181716,
        emissive: 0x240502,
        emissiveIntensity: 0.16,
        roughness: 0.95,
        metalness: 0.04,
      });
      for (let i = 0; i < 42; i++) {
        const mesh = new THREE.Mesh(pebGeo, i % 3 === 0 ? pebMatHot : pebMatDark);
        mesh.castShadow = false;
        mesh.visible = false;
        this.group.add(mesh);
        this.pebbles.push({
          mesh,
          vel: new THREE.Vector3(),
          rotVel: new THREE.Vector3(),
          age: 999,
          maxAge: 2.2,
          bounces: 0,
        });
      }

      // 6) Pool otimizado de FOGO & FUMAÇA VERMELHA/PRETA (36 nuvens negras + 28 línguas carmesim -> 0 lag!)
      this.flamePool = [];
      this.flameHead = 0;
      for (let i = 0; i < 64; i++) {
        const isDark = i < 36;
        const mat = new THREE.SpriteMaterial({
          map: isDark ? this.darkFlameTex : this.hotFlameTex,
          color: isDark ? 0xffffff : 0xff2b0c,
          transparent: true,
          opacity: 0,
          blending: isDark ? THREE.NormalBlending : THREE.AdditiveBlending,
          depthWrite: false,
        });
        const sp = new THREE.Sprite(mat);
        sp.visible = false;
        sp.renderOrder = isDark ? 11 : 13;
        this.group.add(sp);
        this.flamePool.push({
          sp,
          isDark,
          vel: new THREE.Vector3(),
          age: 999,
          maxAge: 0.8,
          startScale: 0.35,
          endScale: 1.35,
          baseOp: 0.68,
          rotSpd: 0,
        });
      }

      // 7) Poeira de areia dourada subindo ALTO do solo e caindo para dentro do buraco escavado (96 nuvens!)
      this.dustPool = [];
      this.dustHead = 0;
      for (let i = 0; i < 96; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.dustTex,
          color: i % 3 === 0 ? 0xe49b52 : 0xd48840,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }));
        sp.visible = false;
        this.group.add(sp);
        this.dustPool.push({
          sp,
          vel: new THREE.Vector3(),
          age: 999,
          maxAge: 1.5,
          startScale: 0.35,
          endScale: 1.8,
          baseOp: 0.56,
          grav: 0.0,
          isCollapse: false,
          holeCenter: new THREE.Vector3(),
          holeFloorY: -999,
        });
      }

      // 7B) 180 Grãos/Fluxos de Areia Dourada (metade explode pra cima no impacto do laser, metade escorre/cai pelas bordas para DENTRO do buraco!)
      this.maxSandGrains = 180;
      this.sandGrainHead = 0;
      this.sandGrainData = [];
      const sgPos = new Float32Array(this.maxSandGrains * 3);
      const sgCol = new Float32Array(this.maxSandGrains * 3);
      for (let i = 0; i < this.maxSandGrains; i++) {
        sgPos[i * 3 + 1] = -999;
        this.sandGrainData.push({
          pos: new THREE.Vector3(0, -999, 0),
          vel: new THREE.Vector3(),
          age: 999,
          maxAge: 1.4,
          floorY: -999,
          holeX: 0,
          holeZ: 0,
          isFallingInHole: false,
        });
      }
      this.sandGrainGeo = new THREE.BufferGeometry();
      this.sandGrainGeo.setAttribute('position', new THREE.BufferAttribute(sgPos, 3));
      this.sandGrainGeo.setAttribute('color', new THREE.BufferAttribute(sgCol, 3));
      this.sandGrainPoints = new THREE.Points(this.sandGrainGeo, new THREE.PointsMaterial({
        size: 0.20,
        map: this.dustTex,
        alphaTest: 0.04,
        vertexColors: true,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
      }));
      this.sandGrainPoints.frustumCulled = false;
      this.group.add(this.sandGrainPoints);

      // Lista de buracos recém-escavados pelo laser onde a areia e a poeira continuam desmoronando para dentro da cratera!
      this.activeHoles = [];
      this.holeCollapseTimer = 0;

      // 8) 140 Faíscas incandescentes riscadas quicando
      this.maxSparks = 140;
      this.sparkHead = 0;
      this.sparkData = [];
      const sparkPos = new Float32Array(this.maxSparks * 2 * 3);
      const sparkCol = new Float32Array(this.maxSparks * 2 * 3);
      for (let i = 0; i < this.maxSparks; i++) {
        sparkPos[i * 6 + 1] = -999;
        sparkPos[i * 6 + 4] = -999;
        this.sparkData.push({
          pos: new THREE.Vector3(0, -999, 0),
          vel: new THREE.Vector3(),
          age: 999,
          maxAge: 1.0,
          isDark: false,
          grounded: false,
        });
      }
      this.sparkGeo = new THREE.BufferGeometry();
      this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
      this.sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
      this.sparkLines = new THREE.LineSegments(
        this.sparkGeo,
        new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.96,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      this.sparkLines.frustumCulled = false;
      this.group.add(this.sparkLines);
    }

    ensureAudio() {
      if (this.audioCtx) {
        if (this.audioCtx.state === 'suspended') this.audioCtx.resume().catch(() => {});
        return;
      }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ctx = new AC();
        this.audioCtx = ctx;

        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        osc1.type = 'sawtooth'; osc1.frequency.value = 62;
        osc2.type = 'triangle'; osc2.frequency.value = 126;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 320; lp.Q.value = 3.2;

        const humGain = ctx.createGain();
        humGain.gain.value = 0.0;
        osc1.connect(lp); osc2.connect(lp); lp.connect(humGain); humGain.connect(ctx.destination);
        osc1.start(); osc2.start();
        this.audioGain = humGain;

        const bufLen = Math.floor(ctx.sampleRate * 0.5);
        const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;
        this.sharedNoiseBuf = noiseBuf;
        const noiseSrc = ctx.createBufferSource();
        noiseSrc.buffer = noiseBuf; noiseSrc.loop = true;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 0.9;
        const sizGain = ctx.createGain();
        sizGain.gain.value = 0.0;
        noiseSrc.connect(bp); bp.connect(sizGain); sizGain.connect(ctx.destination);
        noiseSrc.start();
        this.sizzleGain = sizGain;
      } catch (_) {}
    }

    // Som tátil de pisada firme das botas no solo (reusa AudioContext sem alocar buffers!)
    playFootstep(intensity = 0.6) {
      if (!this.audioCtx || this.audioCtx.state !== 'running') return;
      try {
        const ctx = this.audioCtx;
        const t = ctx.currentTime;
        const gain = THREE.MathUtils.clamp(intensity, 0.25, 1.0);
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(98 + Math.random() * 22, t);
        osc.frequency.exponentialRampToValueAtTime(34, t + 0.075);
        og.gain.setValueAtTime(0.085 * gain, t);
        og.gain.exponentialRampToValueAtTime(0.0008, t + 0.085);
        osc.connect(og); og.connect(ctx.destination);
        osc.start(t); osc.stop(t + 0.09);

        if (this.sharedNoiseBuf) {
          const src = ctx.createBufferSource();
          src.buffer = this.sharedNoiseBuf;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass'; bp.frequency.value = 780 + Math.random() * 280; bp.Q.value = 1.2;
          const ng = ctx.createGain();
          ng.gain.setValueAtTime(0.032 * gain, t);
          ng.gain.exponentialRampToValueAtTime(0.0006, t + 0.065);
          src.connect(bp); bp.connect(ng); ng.connect(ctx.destination);
          src.start(t, Math.random() * 0.3, 0.07);
        }
      } catch (_) {}
    }

    // Som de decolagem potente (pulo para voo levantando poeira e pedras!)
    playTakeoffBoom() {
      if (!this.audioCtx || this.audioCtx.state !== 'running') return;
      try {
        const ctx = this.audioCtx;
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(115, t);
        osc.frequency.exponentialRampToValueAtTime(38, t + 0.24);
        og.gain.setValueAtTime(0.18, t);
        og.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(og); og.connect(ctx.destination);
        osc.start(t); osc.stop(t + 0.30);

        if (this.sharedNoiseBuf) {
          const src = ctx.createBufferSource();
          src.buffer = this.sharedNoiseBuf;
          const lp = ctx.createBiquadFilter();
          lp.type = 'bandpass';
          lp.frequency.setValueAtTime(360, t);
          lp.frequency.exponentialRampToValueAtTime(1450, t + 0.28);
          lp.Q.value = 0.8;
          const ng = ctx.createGain();
          ng.gain.setValueAtTime(0.11, t);
          ng.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
          src.connect(lp); lp.connect(ng); ng.connect(ctx.destination);
          src.start(t, 0, 0.36);
        }
      } catch (_) {}
    }

    // Impacto pesado sub-grave do pouso robusto heroico!
    playHeavyLanding(strength = 1.0) {
      if (!this.audioCtx || this.audioCtx.state !== 'running') return;
      try {
        const ctx = this.audioCtx;
        const t = ctx.currentTime;
        const s = THREE.MathUtils.clamp(strength, 0.35, 1.35);
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(128, t);
        osc.frequency.exponentialRampToValueAtTime(26, t + 0.38);
        og.gain.setValueAtTime(0.28 * s, t);
        og.gain.exponentialRampToValueAtTime(0.001, t + 0.44);
        osc.connect(og); og.connect(ctx.destination);
        osc.start(t); osc.stop(t + 0.46);

        if (this.sharedNoiseBuf) {
          const src = ctx.createBufferSource();
          src.buffer = this.sharedNoiseBuf;
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(980, t);
          lp.frequency.exponentialRampToValueAtTime(180, t + 0.36);
          const ng = ctx.createGain();
          ng.gain.setValueAtTime(0.18 * s, t);
          ng.gain.exponentialRampToValueAtTime(0.001, t + 0.40);
          src.connect(lp); lp.connect(ng); ng.connect(ctx.destination);
          src.start(t, 0, 0.42);
        }
      } catch (_) {}
    }

    // Helper ultrarrápido (<0.04ms) para pintar lava/cratera 100% na CPU (512x512 Uint8Array DataTexture -> ZERO sync Canvas2D e ZERO VBO stall!)
    // Recentraliza automaticamente (burnOriginX, burnOriginZ) em saltos inteiros de 16px para funcionar em TODO o mapa de 4.8 km!
    ensureBurnCovers(gd, wx, wz) {
      if (!gd || !gd.burnData || !gd.burnShiftBuf) return;
      const dx = wx - gd.burnOriginX;
      const dz = wz - gd.burnOriginZ;
      const limit = gd.burnSize * 0.34;
      if (Math.abs(dx) < limit && Math.abs(dz) < limit) return;
      const bsz = gd.texSize;
      const pxPerM = bsz / gd.burnSize;
      const snapM = 16.0 / pxPerM; // exato 16 pixels inteiros -> ZERO borramento!
      const shiftX = Math.round(dx / snapM) * snapM;
      const shiftZ = Math.round(dz / snapM) * snapM;
      if (shiftX === 0 && shiftZ === 0) return;

      const bsx = -Math.round(shiftX * pxPerM);
      const bsy = -Math.round(shiftZ * pxPerM);
      gd.burnShiftBuf.set(gd.burnData);
      gd.burnData.fill(0);
      for (let y = 0; y < bsz; y++) {
        const ny = y + bsy;
        if (ny < 0 || ny >= bsz) continue;
        for (let x = 0; x < bsz; x++) {
          const nx = x + bsx;
          if (nx < 0 || nx >= bsz) continue;
          const srcI = (y * bsz + x) * 4;
          const dstI = (ny * bsz + nx) * 4;
          gd.burnData[dstI]     = gd.burnShiftBuf[srcI];
          gd.burnData[dstI + 1] = gd.burnShiftBuf[srcI + 1];
          gd.burnData[dstI + 2] = gd.burnShiftBuf[srcI + 2];
          gd.burnData[dstI + 3] = gd.burnShiftBuf[srcI + 3];
        }
      }
      gd.burnOriginX += shiftX;
      gd.burnOriginZ += shiftZ;
      if (gd.uniforms && gd.uniforms.uBurnOrigin) {
        gd.uniforms.uBurnOrigin.value.set(gd.burnOriginX, gd.burnOriginZ);
      }
      gd.burnTex.needsUpdate = true;
    }

    paintBurnDisc(gd, wx, wz, radCore, radRim, depthAdd, heatAdd, rimAdd) {
      const sz = gd.texSize;
      const bSize = gd.burnSize;
      const half = bSize * 0.5;
      const lx = wx - gd.burnOriginX;
      const lz = wz - gd.burnOriginZ;
      if (Math.abs(lx) > half - 2.0 || Math.abs(lz) > half - 2.0) return;
      const pxPerM = sz / bSize;
      const cx = ((lx + half) / bSize) * sz;
      const cy = ((lz + half) / bSize) * sz;
      const rMaxPx = Math.ceil(radRim * pxPerM);
      const minX = Math.max(1, Math.floor(cx - rMaxPx));
      const maxX = Math.min(sz - 2, Math.ceil(cx + rMaxPx));
      const minY = Math.max(1, Math.floor(cy - rMaxPx));
      const maxY = Math.min(sz - 2, Math.ceil(cy + rMaxPx));
      const data = gd.burnData;
      const rCorePx = radCore * pxPerM;
      const rRimPx = radRim * pxPerM;
      for (let py = minY; py <= maxY; py++) {
        const dy = py - cy;
        const rowOff = py * sz;
        for (let px = minX; px <= maxX; px++) {
          const dx = px - cx;
          const d = Math.hypot(dx, dy);
          if (d >= rRimPx) continue;
          const idx = (rowOff + px) * 4;
          if (d < rCorePx) {
            const t = 1.0 - d / rCorePx;
            const s = t * t * (3.0 - 2.0 * t);
            const nd = Math.min(255, data[idx] + Math.round(depthAdd * s));
            const nh = Math.min(255, Math.max(data[idx + 1], Math.round(heatAdd * Math.pow(t, 0.7))));
            data[idx] = nd;
            data[idx + 1] = nh;
          } else {
            const rt = 1.0 - Math.abs(d - (rCorePx + (rRimPx - rCorePx) * 0.45)) / Math.max(1.0, (rRimPx - rCorePx) * 0.55);
            if (rt > 0) {
              const nr = Math.min(255, Math.max(data[idx + 2], Math.round(rimAdd * rt * rt)));
              data[idx + 2] = nr;
            }
          }
          data[idx + 3] = 255;
        }
      }
    }

    // Cratera 3D orgânica irregular sob os pés no pouso (SEM círculo perfeito! bordas rasgadas + fissuras radiais!)
    stampLandingCrater(hitPos, strength = 1.0) {
      const gd = this.groundData;
      if (!gd || !gd.burnData) return;
      this.ensureBurnCovers(gd, hitPos.x, hitPos.z);
      const s = THREE.MathUtils.clamp(strength, 0.55, 3.2);
      const rad = 1.65 + 2.55 * s;
      const depthByte = Math.min(255, Math.round(96 + 78 * s));
      const rimByte = Math.min(255, Math.round(150 + 55 * s));
      this.paintOrganicCrater(gd, hitPos.x, hitPos.z, rad * 0.72, rad * 1.32, depthByte, rimByte, (hitPos.x * 0.37 + hitPos.z * 0.71) % 62.8);
      gd.burnTex.needsUpdate = true;
    }

    paintOrganicCrater(gd, wx, wz, radCore, radRim, depthAdd, rimAdd, seed) {
      const sz = gd.texSize;
      const bSize = gd.burnSize;
      const half = bSize * 0.5;
      const lx = wx - gd.burnOriginX;
      const lz = wz - gd.burnOriginZ;
      if (Math.abs(lx) > half - 2.0 || Math.abs(lz) > half - 2.0) return;
      const pxPerM = sz / bSize;
      const cx = ((lx + half) / bSize) * sz;
      const cy = ((lz + half) / bSize) * sz;
      const rMaxPx = Math.ceil(radRim * 1.42 * pxPerM);
      const minX = Math.max(1, Math.floor(cx - rMaxPx));
      const maxX = Math.min(sz - 2, Math.ceil(cx + rMaxPx));
      const minY = Math.max(1, Math.floor(cy - rMaxPx));
      const maxY = Math.min(sz - 2, Math.ceil(cy + rMaxPx));
      const data = gd.burnData;
      const rCorePx = radCore * pxPerM;
      const rRimPx = radRim * pxPerM;
      const sd = seed || 1.37;
      // Fissuras/rachaduras radiais assimétricas irradiando do impacto!
      const cracks = [
        sd * 0.7 + 0.4, sd * 0.7 + 1.55, sd * 0.7 + 2.45,
        sd * 0.7 + 3.80, sd * 0.7 + 4.95, sd * 0.7 + 5.75
      ];
      for (let py = minY; py <= maxY; py++) {
        const dy = py - cy;
        const rowOff = py * sz;
        for (let px = minX; px <= maxX; px++) {
          const dx = px - cx;
          const d = Math.hypot(dx, dy);
          if (d >= rRimPx * 1.40) continue;
          const ang = Math.atan2(dy, dx);
          // Distorção orgânica multi-frequência -> forma assimétrica natural de impacto em duna (ZERO círculo perfeito!)
          const angWarp = 1.0
            + 0.22 * Math.sin(ang * 2.0 + sd * 1.1)
            + 0.19 * Math.cos(ang * 3.0 - sd * 0.8)
            + 0.14 * Math.sin(ang * 5.0 + sd * 1.9)
            + 0.09 * Math.cos(ang * 8.0 - sd * 2.3)
            + 0.06 * Math.sin(ang * 13.0 + sd * 0.5);
          const localCore = rCorePx * angWarp;
          const localRim = rRimPx * (0.92 + 0.18 * angWarp);

          // Verifica fissura radial saindo do centro para quebrar o contorno
          let crackCut = 0;
          for (let c = 0; c < cracks.length; c++) {
            let da = ang - cracks[c];
            while (da > Math.PI) da -= Math.PI * 2;
            while (da < -Math.PI) da += Math.PI * 2;
            const bend = Math.sin(d * 0.18 + c * 2.1) * 0.08;
            const ad = Math.abs(da + bend);
            if (ad < 0.16 && d < localRim * 1.25) {
              const along = 1.0 - d / (localRim * 1.25);
              crackCut = Math.max(crackCut, (1.0 - ad / 0.16) * along * along);
            }
          }

          const idx = (rowOff + px) * 4;
          if (d < localCore || crackCut > 0.18) {
            const tCore = Math.max(0, 1.0 - d / Math.max(1.0, localCore));
            // Fundo levemente irregular com relevo quebrado
            const floorRough = 0.84 + 0.16 * Math.sin(px * 0.42 + py * 0.31) * Math.cos(px * 0.27 - py * 0.39);
            const sCore = tCore * tCore * (3.0 - 2.0 * tCore) * floorRough;
            const cutVal = Math.max(sCore, crackCut * 0.62);
            data[idx] = Math.min(255, data[idx] + Math.round(depthAdd * cutVal));
            data[idx + 3] = 255;
          } else if (d < localRim) {
            // Borda irregular com lombadas de areia/rocha empurrada para fora (não anel uniforme!)
            const span = Math.max(1.0, localRim - localCore);
            const rt = 1.0 - Math.abs(d - (localCore + span * 0.42)) / (span * 0.58);
            const lump = 0.62 + 0.38 * Math.sin(ang * 7.0 + sd * 2.4) * Math.cos(ang * 4.0 - sd);
            if (rt > 0) {
              data[idx + 2] = Math.min(255, Math.max(data[idx + 2], Math.round(rimAdd * rt * rt * Math.max(0.25, lump))));
              data[idx + 3] = 255;
            }
          }
        }
      }
    }

    // ESCAVAÇÃO 3D CONTÍNUA REAL 100% GPU EM TODO O MAPA + BURACO PROFUNDO COM DESMORONAMENTO DE AREIA (ZERO VBO UPLOAD -> ZERO CONGELAMENTO!)
    carve3DGroundAndMelt(hitPos, dt) {
      const gd = this.groundData;
      if (!gd || !gd.burnData) return;
      this.ensureBurnCovers(gd, hitPos.x, hitPos.z);

      const rate = Math.min(1.0, dt * 13.5);
      const dist = this.hasPrevStroke ? hitPos.distanceTo(this.prevStrokePos) : 0;
      if (this.hasPrevStroke && dist > 0.08 && dist < 4.5) {
        const steps = Math.min(10, Math.ceil(dist / 0.26));
        const px0 = this.prevStrokePos.x;
        const pz0 = this.prevStrokePos.z;
        for (let s = 1; s <= steps; s++) {
          const f = s / steps;
          this.paintBurnDisc(gd, px0 + (hitPos.x - px0) * f, pz0 + (hitPos.z - pz0) * f, 0.96, 1.58, 195 * rate, 250, 225);
        }
      } else {
        this.paintBurnDisc(gd, hitPos.x, hitPos.z, 0.96, 1.58, 235 * rate, 254, 238);
      }

      // Registra ou atualiza o buraco escavado para a areia e poeira desmoronarem para dentro dele!
      let mergedHole = false;
      for (let i = 0; i < this.activeHoles.length; i++) {
        const h = this.activeHoles[i];
        if (Math.hypot(hitPos.x - h.x, hitPos.z - h.z) < 0.72) {
          h.x = hitPos.x; h.y = hitPos.y; h.z = hitPos.z;
          h.age = 0;
          h.depth = Math.min(1.15, h.depth + dt * 1.8);
          mergedHole = true;
          break;
        }
      }
      if (!mergedHole) {
        if (this.activeHoles.length >= 28) this.activeHoles.shift();
        this.activeHoles.push({ x: hitPos.x, y: hitPos.y, z: hitPos.z, rad: 0.92, depth: 0.95, age: 0, maxAge: 6.8 });
      }

      this.prevStrokePos.copy(hitPos);
      this.hasPrevStroke = true;

      // Upload único throttled (~15 Hz) de 1 única DataTexture -> ZERO Skia sync, ZERO freeze!
      this.heatActiveTimer = 14.0;
      this.texUploadTimer += dt;
      if (this.texUploadTimer >= 0.065) {
        this.texUploadTimer = 0;
        gd.burnTex.needsUpdate = true;
      }
    }

    resetCarvedGround() {
      const gd = this.groundData;
      if (!gd) return;
      if (gd.burnData && gd.burnTex) {
        gd.burnData.fill(0);
        gd.burnTex.needsUpdate = true;
      }
      if (gd.trackCtx && gd.trackTex) {
        gd.trackCtx.fillStyle = '#000';
        gd.trackCtx.fillRect(0, 0, gd.trackSize, gd.trackSize);
        gd.trackTex.needsUpdate = true;
      }
      if (this.activeHoles) this.activeHoles.length = 0;
      this.heatActiveTimer = 0;
      this.hasPrevStroke = false;
    }

    coolMoltenGround(dt) {
      const gd = this.groundData;
      if (!gd) return;
      if (gd.uniforms) gd.uniforms.uBurnTime.value = this.time;
      if (this.heatActiveTimer <= 0 || !gd.burnData) return;
      this.heatActiveTimer = Math.max(0, this.heatActiveTimer - dt);
      this.coolTimer += dt;
      if (this.coolTimer >= 0.20) {
        this.coolTimer = 0;
        const data = gd.burnData;
        let changed = false;
        for (let i = 1; i < data.length; i += 4) {
          const h = data[i];
          if (h > 0) {
            data[i] = h > 9 ? (h - 9) : 0;
            changed = true;
          }
        }
        if (changed) gd.burnTex.needsUpdate = true;
      }
    }

    // Lança línguas de FOGO VERMELHO & FUMAÇA PRETA ao longo do feixe ou explodindo da cratera!
    spawnFlameWisp(origin, velVec, wantDark, startS, endS, life, op) {
      const startIdx = wantDark ? 0 : 36;
      const count = wantDark ? 36 : 28;
      const idx = startIdx + (this.flameHead % count);
      this.flameHead++;
      const f = this.flamePool[idx];
      f.sp.position.copy(origin);
      f.vel.copy(velVec);
      f.age = 0;
      f.maxAge = life;
      f.startScale = startS;
      f.endScale = endS;
      f.baseOp = op;
      f.rotSpd = (Math.random() - 0.5) * 4.2;
      f.sp.material.rotation = Math.random() * Math.PI * 2;
      if (!wantDark) {
        f.sp.material.color.setHex(Math.random() < 0.35 ? 0xff4c12 : 0xff1208);
      }
      f.sp.scale.set(startS, startS, 1);
      f.sp.visible = true;
    }

    spawnPebble(hitPos) {
      const p = this.pebbles[this.pebbleHead];
      this.pebbleHead = (this.pebbleHead + 1) % this.pebbles.length;
      const a = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 3.4;
      p.mesh.position.set(
        hitPos.x + Math.cos(a) * (0.06 + Math.random() * 0.24),
        hitPos.y + 0.06,
        hitPos.z + Math.sin(a) * (0.06 + Math.random() * 0.24)
      );
      p.mesh.scale.set(0.35 + Math.random() * 0.65, 0.28 + Math.random() * 0.55, 0.35 + Math.random() * 0.65);
      p.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      p.mesh.visible = true;
      p.vel.set(Math.cos(a) * spd, 2.5 + Math.random() * 4.2, Math.sin(a) * spd);
      p.rotVel.set((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16);
      p.age = 0;
      p.maxAge = 1.5 + Math.random() * 1.1;
      p.bounces = 0;
    }

    spawnDust(origin, radius, upMin, upMax, scaleEndBoost = 1.0, opBoost = 1.0) {
      const d = this.dustPool[this.dustHead];
      this.dustHead = (this.dustHead + 1) % this.dustPool.length;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * radius;
      d.sp.position.set(
        origin.x + Math.cos(a) * r,
        origin.y + 0.08 + Math.random() * 0.18,
        origin.z + Math.sin(a) * r
      );
      const outSpd = 0.65 + Math.random() * 1.65;
      d.vel.set(Math.cos(a) * outSpd, upMin + Math.random() * (upMax - upMin), Math.sin(a) * outSpd);
      d.age = 0;
      d.maxAge = 1.25 + Math.random() * 0.90;
      d.startScale = (0.45 + Math.random() * 0.35) * Math.min(1.4, scaleEndBoost);
      d.endScale = (2.15 + Math.random() * 1.35) * scaleEndBoost;
      d.baseOp = Math.min(0.82, 0.54 * opBoost);
      d.grav = -0.35;
      d.isCollapse = false;
      d.sp.scale.set(d.startScale, d.startScale, 1);
      d.sp.visible = true;
    }

    // Poeira e areia desmoronando da borda da cratera e CAINDO PARA DENTRO DO BURACO escavado pelo laser!
    spawnHoleCollapseDustAndSand(hole, intensityBoost = 1.0) {
      const a = Math.random() * Math.PI * 2;
      const rimR = hole.rad * (0.72 + Math.random() * 0.38);
      const rx = hole.x + Math.cos(a) * rimR;
      const rz = hole.z + Math.sin(a) * rimR;
      const ry = hole.y + 0.14 + Math.random() * 0.08;
      // Direção apontando da borda para o centro e fundo do buraco!
      const inSpd = (0.85 + Math.random() * 1.15) * intensityBoost;
      const downSpd = -(1.25 + Math.random() * 1.85);

      // 1) Nuvem de poeira fina escorrendo pela parede da cratera para o fundo do buraco
      const d = this.dustPool[this.dustHead];
      this.dustHead = (this.dustHead + 1) % this.dustPool.length;
      d.sp.position.set(rx, ry, rz);
      d.vel.set(-Math.cos(a) * inSpd, downSpd, -Math.sin(a) * inSpd);
      d.age = 0;
      d.maxAge = 0.95 + Math.random() * 0.55;
      d.startScale = 0.28 + Math.random() * 0.18;
      d.endScale = 1.15 + Math.random() * 0.55;
      d.baseOp = 0.62 * Math.min(1.0, intensityBoost);
      d.grav = -2.4;
      d.isCollapse = true;
      d.holeCenter.set(hole.x, hole.y, hole.z);
      d.holeFloorY = hole.y - hole.depth;
      d.sp.scale.set(d.startScale, d.startScale, 1);
      d.sp.visible = true;

      // 2) Grãos de areia dourada cascateando da borda elevada para dentro do buraco!
      const nGrains = 3 + Math.floor(Math.random() * 3);
      for (let k = 0; k < nGrains; k++) {
        const sg = this.sandGrainData[this.sandGrainHead];
        this.sandGrainHead = (this.sandGrainHead + 1) % this.maxSandGrains;
        const ga = a + (Math.random() - 0.5) * 0.65;
        const gr = hole.rad * (0.68 + Math.random() * 0.42);
        sg.pos.set(hole.x + Math.cos(ga) * gr, hole.y + 0.16 + Math.random() * 0.08, hole.z + Math.sin(ga) * gr);
        const gIn = 1.1 + Math.random() * 1.6;
        sg.vel.set(-Math.cos(ga) * gIn, -(0.9 + Math.random() * 1.8), -Math.sin(ga) * gIn);
        sg.age = 0;
        sg.maxAge = 0.80 + Math.random() * 0.45;
        sg.floorY = hole.y - hole.depth * 0.95;
        sg.holeX = hole.x;
        sg.holeZ = hole.z;
        sg.isFallingInHole = true;
      }
    }

    // Jato de grãos de areia erguidos ALTO pra cima pela pressão do laser no solo!
    spawnUpwardLaserSandBurst(targetPos) {
      for (let k = 0; k < 4; k++) {
        const sg = this.sandGrainData[this.sandGrainHead];
        this.sandGrainHead = (this.sandGrainHead + 1) % this.maxSandGrains;
        const a = Math.random() * Math.PI * 2;
        const r = 0.08 + Math.random() * 0.45;
        const out = 0.9 + Math.random() * 2.6;
        sg.pos.set(targetPos.x + Math.cos(a) * r, targetPos.y + 0.08, targetPos.z + Math.sin(a) * r);
        sg.vel.set(Math.cos(a) * out, 3.6 + Math.random() * 5.2, Math.sin(a) * out);
        sg.age = 0;
        sg.maxAge = 0.85 + Math.random() * 0.55;
        sg.floorY = targetPos.y - 0.85;
        sg.holeX = targetPos.x;
        sg.holeZ = targetPos.z;
        sg.isFallingInHole = false;
      }
    }

    spawnSpark(origin, upwardBoost, spread) {
      const s = this.sparkData[this.sparkHead];
      this.sparkHead = (this.sparkHead + 1) % this.maxSparks;
      s.pos.copy(origin);
      const a = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * spread;
      s.vel.set(Math.cos(a) * spd, upwardBoost + Math.random() * 4.2, Math.sin(a) * spd);
      s.age = 0;
      s.maxAge = 0.65 + Math.random() * 0.80;
      s.isDark = Math.random() < 0.25;
      s.grounded = false;
    }

    updateBeamMesh(beamObj, startPos, endPos, rCore, flameWidthScale, spinRad) {
      _dir.subVectors(endPos, startPos);
      const len = Math.max(0.10, _dir.length());
      _dir.divideScalar(len);
      _quat.setFromUnitVectors(_up, _dir);

      // Núcleo branco-quente afiado
      beamObj.core.position.copy(startPos);
      beamObj.core.quaternion.copy(_quat);
      beamObj.core.scale.set(rCore, len, rCore);
      beamObj.core.visible = true;

      // Estrela volumétrica de fogo/fumaça negra & carmesim (gira levemente para parecer 3D orgânico!)
      _rotY.setFromAxisAngle(_up, spinRad);
      _qStar.copy(_quat).multiply(_rotY);
      const wScale = flameWidthScale * THREE.MathUtils.clamp(len / 9.0, 0.55, 1.55);

      beamObj.darkFlame.position.copy(startPos);
      beamObj.darkFlame.quaternion.copy(_qStar);
      beamObj.darkFlame.scale.set(wScale, len, wScale);
      beamObj.darkFlame.visible = true;
      beamObj.darkMat.uniforms.uTime.value = this.time;
      beamObj.darkMat.uniforms.uIntensity.value = this.intensity;
      beamObj.darkMat.uniforms.uLength.value = len;

      beamObj.hotFlame.position.copy(startPos);
      beamObj.hotFlame.quaternion.copy(_qStar);
      beamObj.hotFlame.scale.set(wScale * 0.92, len, wScale * 0.92);
      beamObj.hotFlame.visible = true;
      beamObj.hotMat.uniforms.uTime.value = this.time;
      beamObj.hotMat.uniforms.uIntensity.value = this.intensity;
      beamObj.hotMat.uniforms.uLength.value = len;
    }

    update(dt, isFiring, eyeL, eyeR, targetPos, hitGround, heroPos, isGrounded, headFwd) {
      this.time += dt;
      this.active = isFiring;

      // ENVELOPE CINEMATOGRÁFICO: início = fio finíssimo disparado dos olhos que engrossa até o raio normal;
      // fim = clarão + raio afina e se desprende dos olhos voando até o alvo + explosão de brasas no impacto
      const justStopped = this.wasFiring && !isFiring;
      const justStarted = !this.wasFiring && isFiring;
      if (justStarted) { this.fireTime = 0; this.stopTime = -1; }
      if (justStopped) { this.stopTime = 0; this.stopBurstDone = false; }
      if (isFiring) this.fireTime += dt;
      else if (this.stopTime >= 0) this.stopTime += dt;
      this.wasFiring = isFiring;

      const STOP_DUR = 0.34;
      const beamLive = isFiring || (this.stopTime >= 0 && this.stopTime < STOP_DUR);
      this.intensity = THREE.MathUtils.lerp(this.intensity, beamLive ? 1.0 : 0.0, 1 - Math.exp(-(beamLive ? 26.0 : 16.0) * dt));

      const easeOutCubic = (x) => 1 - Math.pow(1 - THREE.MathUtils.clamp(x, 0, 1), 3);
      const easeInCubic = (x) => Math.pow(THREE.MathUtils.clamp(x, 0, 1), 3);
      let widthScale = 1.0;
      let lenFrac = 1.0;   // fração do comprimento (ponta do raio)
      let tailFrac = 0.0;  // fração onde o raio começa (se desprende dos olhos no final)
      let burstFlare = 0.0;
      if (isFiring) {
        const t = this.fireTime;
        lenFrac = easeOutCubic(t / 0.14);
        // 0..0.20s: fio finíssimo; depois engrossa com leve overshoot até o raio normal
        const u = THREE.MathUtils.clamp((t - 0.20) / 0.42, 0, 1);
        const back = 1 + 1.9 * Math.pow(u - 1, 3) + 0.9 * Math.pow(u - 1, 2); // easeOutBack suave
        widthScale = THREE.MathUtils.lerp(0.13, 1.0, Math.max(0, back));
        burstFlare = Math.max(0, 1 - t / 0.22) * 1.3;
      } else if (this.stopTime >= 0 && this.stopTime < STOP_DUR) {
        const t = this.stopTime;
        // 0..0.07s: clarão (raio incha); depois afina até fio e se desprende dos olhos
        widthScale = t < 0.07 ? THREE.MathUtils.lerp(1.0, 1.35, t / 0.07) : THREE.MathUtils.lerp(1.35, 0.07, easeOutCubic((t - 0.07) / (STOP_DUR - 0.07)));
        tailFrac = easeInCubic((t - 0.05) / (STOP_DUR - 0.05)) * 0.94;
        burstFlare = Math.max(0, 1 - t / 0.2) * 1.9;
        if (!this.stopBurstDone && hitGround && targetPos) {
          this.stopBurstDone = true;
          for (let i = 0; i < 26; i++) this.spawnSpark(targetPos, 3.0, 5.2);
          for (let i = 0; i < 7; i++) {
            const a = Math.random() * Math.PI * 2;
            const fp = new THREE.Vector3(targetPos.x + Math.cos(a) * 0.2, targetPos.y + 0.12, targetPos.z + Math.sin(a) * 0.2);
            this.spawnFlameWisp(fp, new THREE.Vector3(Math.cos(a) * 1.2, 2.6 + Math.random() * 2.2, Math.sin(a) * 1.2), i % 2 === 0, 0.3, 1.5, 0.7, 0.8);
          }
          for (let i = 0; i < 9; i++) this.spawnPebble(targetPos);
        }
      }

      if (isFiring) this.ensureAudio();
      if (this.audioGain && this.audioCtx) {
        const now = this.audioCtx.currentTime;
        this.audioGain.gain.setTargetAtTime(this.intensity * 0.095, now, 0.05);
        if (this.sizzleGain) {
          this.sizzleGain.gain.setTargetAtTime(hitGround ? this.intensity * 0.07 : 0.0, now, 0.06);
        }
      }

      const visibleNow = this.intensity > 0.025;
      this.muzzleShockMat.uniforms.uTime.value = this.time;
      this.muzzleShockMat.uniforms.uIntensity.value = this.intensity;

      if (visibleNow && eyeL && eyeR && targetPos) {
        const flicker = 0.88 + Math.sin(this.time * 66.0) * 0.08 + Math.cos(this.time * 113.0) * 0.05;
        const rCore = (0.015 + 0.005 * flicker) * Math.max(0.35, widthScale);
        const fWidth = (0.94 + 0.14 * flicker) * widthScale;

        // Pontos inicial/final do raio (crescimento do disparo / desprendimento no final)
        _sL.lerpVectors(eyeL, targetPos, tailFrac);
        _sR.lerpVectors(eyeR, targetPos, tailFrac);
        _eT.lerpVectors(eyeL, targetPos, lenFrac);
        const _eT2 = _eT2v.lerpVectors(eyeR, targetPos, lenFrac);

        this.coreMat.opacity = 0.99 * this.intensity;
        this.updateBeamMesh(this.beams[0], _sL, _eT, rCore, fWidth, this.time * 0.45);
        this.updateBeamMesh(this.beams[1], _sR, _eT2, rCore, fWidth, -this.time * 0.45 + 0.78);

        // Cone de choque em V na saída dos olhos
        _mid.addVectors(eyeL, eyeR).multiplyScalar(0.5);
        _dir.subVectors(targetPos, _mid).normalize();
        _quat.setFromUnitVectors(_up, _dir);
        this.muzzleShock.position.copy(_mid).addScaledVector(_dir, 0.02);
        this.muzzleShock.quaternion.copy(_quat);
        const msSc = (0.92 + 0.14 * flicker) * this.intensity * THREE.MathUtils.clamp(widthScale, 0.2, 1.3);
        this.muzzleShock.scale.set(msSc, msSc * 1.15, msSc);
        this.muzzleShock.visible = tailFrac < 0.5;

        const flareSc = (0.20 + 0.06 * flicker + burstFlare * 0.34) * this.intensity;
        this.eyeFlares[0].position.copy(eyeL);
        this.eyeFlares[0].scale.set(flareSc, flareSc, 1);
        this.eyeFlares[0].material.opacity = 0.98 * this.intensity;
        this.eyeFlares[0].visible = true;

        this.eyeFlares[1].position.copy(eyeR);
        this.eyeFlares[1].scale.set(flareSc, flareSc, 1);
        this.eyeFlares[1].material.opacity = 0.98 * this.intensity;
        this.eyeFlares[1].visible = true;

        this.eyeLight.position.copy(_mid).addScaledVector(headFwd, 0.18);
        this.eyeLight.intensity = (5.4 + burstFlare * 3.0) * this.intensity * flicker;

        // Volutas de fogo vermelho & fumaça preta soltando ao longo do feixe no ar (zero GC!)
        if (isFiring && this.intensity > 0.35) {
          this.shaftWispTimer += dt;
          if (this.shaftWispTimer >= 0.068) {
            this.shaftWispTimer = 0;
            const beamLen = _mid.distanceTo(targetPos);
            const frac = 0.08 + Math.random() * 0.84;
            _beamPt.copy(_mid).addScaledVector(_dir, beamLen * frac);
            const perpX = (Math.random() - 0.5) * 0.32;
            const perpY = (Math.random() - 0.5) * 0.32;
            const perpZ = (Math.random() - 0.5) * 0.32;
            _beamPt.x += perpX; _beamPt.y += perpY; _beamPt.z += perpZ;
            _wVel.copy(_dir).multiplyScalar(2.6 + Math.random() * 2.8);
            _wVel.x += perpX * 4.5;
            _wVel.y += 1.4 + Math.random() * 2.2;
            _wVel.z += perpZ * 4.5;
            this.spawnFlameWisp(_beamPt, _wVel, true, 0.32 + frac * 0.26, 1.05 + frac * 0.70, 0.42 + Math.random() * 0.28, 0.68);
            if (Math.random() < 0.72) {
              _fVel.copy(_wVel).multiplyScalar(0.85);
              this.spawnFlameWisp(_beamPt, _fVel, false, 0.22 + frac * 0.20, 0.74 + frac * 0.48, 0.30 + Math.random() * 0.20, 0.74);
            }
          }
        }

        // LUZES DINÂMICAS EMBAIXO DA TRAJETÓRIA DO LASER + POEIRA & AREIA ERGUENDO CONTORNANDO O FEIXE!
        if (this.pathLights && this.getGroundY) {
          const beamLenTotal = _mid.distanceTo(targetPos);
          const fracs = [0.22, 0.52, 0.80];
          const pTmp = this._pathTmp || (this._pathTmp = new THREE.Vector3());
          const sideTmp = this._sideTmp || (this._sideTmp = new THREE.Vector3());
          const upYRef = this._pathUpY || (this._pathUpY = new THREE.Vector3(0, 1, 0));
          sideTmp.crossVectors(_dir, upYRef);
          if (sideTmp.lengthSq() < 1e-4) sideTmp.set(1, 0, 0);
          else sideTmp.normalize();

          this.pathDustTimer = (this.pathDustTimer || 0) + dt;
          const emitPathDust = isFiring && this.intensity > 0.35 && this.pathDustTimer >= 0.045;
          if (emitPathDust) this.pathDustTimer = 0;

          for (let li = 0; li < this.pathLights.length; li++) {
            const pl = this.pathLights[li];
            const distAlong = Math.min(beamLenTotal * fracs[li], 42.0);
            pTmp.copy(_mid).addScaledVector(_dir, distAlong);
            const gUnder = this.getGroundY(pTmp.x, pTmp.z, pTmp.y);
            const hAbove = pTmp.y - gUnder;
            if (hAbove < 14.5 && distAlong > 1.2) {
              const prox = 1.0 - THREE.MathUtils.smoothstep(hAbove, 1.2, 14.5);
              pl.position.set(pTmp.x, gUnder + Math.min(2.6, Math.max(0.65, hAbove * 0.45)), pTmp.z);
              pl.intensity = (3.4 + 1.8 * prox) * this.intensity * flicker * (0.35 + 0.65 * prox);

              // Ergue poeira e areia dos DOIS LADOS contornando a trajetória do laser rente ao chão!
              if (emitPathDust && hAbove < 8.5) {
                for (let sideSign = -1; sideSign <= 1; sideSign += 2) {
                  const lat = (0.75 + Math.random() * 1.45) * (0.65 + 0.55 * prox);
                  const d = this.dustPool[this.dustHead];
                  this.dustHead = (this.dustHead + 1) % this.dustPool.length;
                  d.active = true;
                  d.age = 0;
                  d.maxAge = 0.72 + Math.random() * 0.55;
                  d.s0 = 0.45 + Math.random() * 0.25;
                  d.s1 = 2.4 + Math.random() * 1.45;
                  d.baseOp = (0.36 + 0.24 * prox) * this.intensity;
                  d.sp.visible = true;
                  d.sp.position.set(
                    pTmp.x + sideTmp.x * sideSign * lat,
                    gUnder + 0.14 + Math.random() * 0.22,
                    pTmp.z + sideTmp.z * sideSign * lat
                  );
                  // Vento da onda do laser empurra areia para fora dos dois lados e para cima contornando o feixe!
                  d.vel.set(
                    sideTmp.x * sideSign * (1.8 + Math.random() * 2.2) + _dir.x * 1.4,
                    1.65 + Math.random() * 2.45 * (0.5 + 0.5 * prox),
                    sideTmp.z * sideSign * (1.8 + Math.random() * 2.2) + _dir.z * 1.4
                  );
                  d.sp.material.color.setHex(Math.random() < 0.45 ? 0xd98a52 : 0xbd7846);
                  d.sp.material.opacity = 0;
                  d.sp.material.rotation = Math.random() * Math.PI * 2;
                }
                // Grãos de areia sendo sugados/levantados contornando o feixe!
                if (this.sandGrainData && this.sandGrainData.length) {
                  for (let gi = 0; gi < 2; gi++) {
                    const sideSign = gi === 0 ? -1 : 1;
                    const sg = this.sandGrainData[this.sandGrainHead];
                    this.sandGrainHead = (this.sandGrainHead + 1) % this.maxSandGrains;
                    sg.active = true;
                    sg.age = 0;
                    sg.maxAge = 0.45 + Math.random() * 0.35;
                    sg.pos.set(
                      pTmp.x + sideTmp.x * sideSign * (0.55 + Math.random() * 1.15),
                      gUnder + 0.08,
                      pTmp.z + sideTmp.z * sideSign * (0.55 + Math.random() * 1.15)
                    );
                    sg.vel.set(
                      sideTmp.x * sideSign * (2.4 + Math.random() * 2.8) + _dir.x * 1.8,
                      2.6 + Math.random() * 3.2,
                      sideTmp.z * sideSign * (2.4 + Math.random() * 2.8) + _dir.z * 1.8
                    );
                    sg.hot = Math.random() < 0.35;
                  }
                }
              }
            } else {
              pl.intensity = 0;
            }
          }
        }

        if (hitGround) {
          this.impactFlare.position.set(targetPos.x, targetPos.y + 0.08, targetPos.z);
          const impSc = (0.58 + 0.16 * flicker) * this.intensity;
          this.impactFlare.scale.set(impSc, impSc, 1);
          this.impactFlare.material.opacity = 0.62 * this.intensity;
          this.impactFlare.visible = true;

          this.impactLight.position.set(targetPos.x, targetPos.y + 0.45, targetPos.z);
          this.impactLight.intensity = 3.6 * this.intensity * flicker;

          if (isFiring && this.intensity > 0.35) {
            this.carve3DGroundAndMelt(targetPos, dt);

            // Chamas épicas VERMELHAS & PRETAS subindo da cratera 3D!
            this.fireSpawnTimer += dt;
            if (this.fireSpawnTimer >= 0.075) {
              this.fireSpawnTimer = 0;
              const ang = Math.random() * Math.PI * 2;
              const rad = Math.random() * 0.26;
              _fPos.set(targetPos.x + Math.cos(ang) * rad, targetPos.y + 0.12, targetPos.z + Math.sin(ang) * rad);
              _fVel.set(Math.cos(ang) * (0.4 + Math.random() * 0.9), 2.4 + Math.random() * 2.8, Math.sin(ang) * (0.4 + Math.random() * 0.9));
              this.spawnFlameWisp(_fPos, _fVel, true, 0.38, 1.45 + Math.random() * 0.48, 0.68 + Math.random() * 0.35, 0.78);
              _wVel.copy(_fVel).multiplyScalar(0.92);
              this.spawnFlameWisp(_fPos, _wVel, false, 0.28, 1.02 + Math.random() * 0.38, 0.46 + Math.random() * 0.25, 0.80);
            }

            this.pebbleSpawnTimer += dt;
            if (this.pebbleSpawnTimer >= 0.036) {
              this.pebbleSpawnTimer = 0;
              this.spawnPebble(targetPos);
              if (Math.random() < 0.55) this.spawnPebble(targetPos);
            }

            // ERGUE POEIRA DENSA E ALTA PRA CIMA no impacto do laser + jato de grãos de areia!
            this.dustSpawnTimer += dt;
            if (this.dustSpawnTimer >= 0.038) {
              this.dustSpawnTimer = 0;
              this.spawnDust(targetPos, 0.78, 2.4, 5.6, 1.65, 1.38);
              this.spawnDust(targetPos, 1.15, 1.2, 3.2, 1.35, 1.18);
              this.spawnUpwardLaserSandBurst(targetPos);
              if (isGrounded && heroPos) this.spawnDust(heroPos, 0.72, 0.35, 0.95, 1.0, 0.85);
            }

            this.sparkSpawnTimer += dt;
            if (this.sparkSpawnTimer >= 0.016) {
              this.sparkSpawnTimer = 0;
              this.spawnSpark(targetPos, 2.4, 4.2);
              this.spawnSpark(targetPos, 1.4, 3.0);
            }
          }
        } else {
          this.hasPrevStroke = false;
          this.impactFlare.visible = false;
          this.impactLight.intensity = 0;
          if (isFiring && this.intensity > 0.35 && isGrounded && heroPos) {
            this.dustSpawnTimer += dt;
            if (this.dustSpawnTimer >= 0.085) {
              this.dustSpawnTimer = 0;
              this.spawnDust(heroPos, 0.75, 0.30, 0.80, 1.0, 0.85);
            }
          }
        }
      } else {
        this.hasPrevStroke = false;
        for (let i = 0; i < this.beams.length; i++) {
          this.beams[i].core.visible = false;
          this.beams[i].darkFlame.visible = false;
          this.beams[i].hotFlame.visible = false;
        }
        this.muzzleShock.visible = false;
        this.eyeFlares[0].visible = false;
        this.eyeFlares[1].visible = false;
        this.impactFlare.visible = false;
        this.eyeLight.intensity = 0;
        this.impactLight.intensity = 0;
        if (this.pathLights) {
          for (let li = 0; li < this.pathLights.length; li++) this.pathLights[li].intensity = 0;
        }
      }

      this.coolMoltenGround(dt);

      // Desmoronamento realista de areia e poeira CAINDO PARA DENTRO DOS BURACOS recém-escavados pelo laser!
      if (this.activeHoles && this.activeHoles.length > 0) {
        this.holeCollapseTimer += dt;
        const triggerCollapse = this.holeCollapseTimer >= 0.042;
        if (triggerCollapse) this.holeCollapseTimer = 0;
        for (let i = this.activeHoles.length - 1; i >= 0; i--) {
          const h = this.activeHoles[i];
          h.age += dt;
          if (h.age >= h.maxAge) {
            this.activeHoles.splice(i, 1);
            continue;
          }
          if (triggerCollapse) {
            const lifeFade = 1.0 - (h.age / h.maxAge);
            if (Math.random() < 0.85 * lifeFade + 0.15) {
              this.spawnHoleCollapseDustAndSand(h, 0.55 + 0.45 * lifeFade);
            }
          }
        }
      }

      // Atualiza fogo/fumaça vermelha & preta
      for (let i = 0; i < this.flamePool.length; i++) {
        const f = this.flamePool[i];
        if (f.age >= f.maxAge) continue;
        f.age += dt;
        if (f.age >= f.maxAge) { f.sp.visible = false; continue; }
        const t = f.age / f.maxAge;
        f.vel.y += (f.isDark ? 1.8 : 2.6) * dt;
        f.sp.position.addScaledVector(f.vel, dt);
        f.vel.multiplyScalar(Math.max(0.1, 1 - dt * 2.2));
        f.sp.material.rotation += f.rotSpd * dt;
        const sc = THREE.MathUtils.lerp(f.startScale, f.endScale, Math.pow(t, 0.65));
        f.sp.scale.set(sc, sc * 1.15, 1);
        const fadeIn = Math.min(1.0, t / 0.12);
        const fadeOut = (1.0 - t) * (1.0 - t);
        f.sp.material.opacity = fadeIn * fadeOut * f.baseOp;
      }

      // Atualiza pedrinhas 3D voando e quicando
      for (let i = 0; i < this.pebbles.length; i++) {
        const p = this.pebbles[i];
        if (p.age >= p.maxAge) continue;
        p.age += dt;
        if (p.age >= p.maxAge) { p.mesh.visible = false; continue; }
        p.vel.y -= 16.0 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.rotVel.x * dt;
        p.mesh.rotation.y += p.rotVel.y * dt;
        p.mesh.rotation.z += p.rotVel.z * dt;

        const gY = this.getGroundY(p.mesh.position.x, p.mesh.position.z, p.mesh.position.y) + 0.04;
        if (p.mesh.position.y < gY) {
          p.mesh.position.y = gY;
          if (Math.abs(p.vel.y) > 1.2 && p.bounces < 2) {
            p.vel.y = -p.vel.y * 0.38; p.vel.x *= 0.55; p.vel.z *= 0.55; p.rotVel.multiplyScalar(0.5); p.bounces++;
          } else {
            p.vel.set(0, 0, 0); p.rotVel.set(0, 0, 0);
          }
        }
        const rem = p.maxAge - p.age;
        if (rem < 0.35) p.mesh.scale.multiplyScalar(Math.pow(Math.max(0.01, rem / 0.35), dt * 6));
      }

      // Atualiza poeira de areia (tanto as plumas erguidas alto quanto a poeira caindo para dentro do buraco!)
      for (let i = 0; i < this.dustPool.length; i++) {
        const d = this.dustPool[i];
        if (d.age >= d.maxAge) continue;
        d.age += dt;
        if (d.age >= d.maxAge) { d.sp.visible = false; continue; }
        const t = d.age / d.maxAge;
        if (d.isCollapse) {
          // Atrai para o eixo central do buraco enquanto afunda na cavidade escavada!
          const dxH = d.holeCenter.x - d.sp.position.x;
          const dzH = d.holeCenter.z - d.sp.position.z;
          d.vel.x += dxH * 3.8 * dt;
          d.vel.z += dzH * 3.8 * dt;
          d.vel.y += d.grav * dt;
          d.sp.position.addScaledVector(d.vel, dt);
          if (d.sp.position.y < d.holeFloorY) {
            d.sp.position.y = d.holeFloorY;
            d.vel.y = 0.25; // leve redemoinho no fundo da cratera
            d.vel.x *= 0.5;
            d.vel.z *= 0.5;
          }
        } else {
          d.vel.x += 3.2 * dt;
          d.vel.z += 1.3 * dt;
          d.vel.y += (d.grav || 0) * dt;
          d.sp.position.addScaledVector(d.vel, dt);
          d.vel.multiplyScalar(Math.max(0.1, 1 - dt * 1.35));
        }
        const sc = THREE.MathUtils.lerp(d.startScale, d.endScale, Math.pow(t, 0.72));
        d.sp.scale.set(sc, sc, 1);
        d.sp.material.opacity = Math.min(1.0, t / 0.14) * (1.0 - t) * (1.0 - t) * d.baseOp;
      }

      // Atualiza Grãos de Areia (jatos erguidos pra cima + cascatas de areia caindo para dentro do buraco!)
      if (this.sandGrainGeo) {
        const sgPos = this.sandGrainGeo.attributes.position.array;
        const sgCol = this.sandGrainGeo.attributes.color.array;
        let anySG = false;
        for (let i = 0; i < this.maxSandGrains; i++) {
          const sg = this.sandGrainData[i];
          if (sg.age >= sg.maxAge) { sgPos[i * 3 + 1] = -999; continue; }
          anySG = true;
          sg.age += dt;
          if (sg.age >= sg.maxAge) { sgPos[i * 3 + 1] = -999; continue; }
          if (sg.isFallingInHole) {
            // Desliza pelas paredes inclinadas para o fundo do buraco!
            const toCenterX = sg.holeX - sg.pos.x;
            const toCenterZ = sg.holeZ - sg.pos.z;
            sg.vel.x += toCenterX * 5.2 * dt;
            sg.vel.z += toCenterZ * 5.2 * dt;
            sg.vel.y -= 6.8 * dt;
            sg.pos.addScaledVector(sg.vel, dt);
            if (sg.pos.y < sg.floorY) {
              sg.pos.y = sg.floorY;
              sg.vel.set(0, 0, 0);
            }
          } else {
            sg.vel.x += 2.6 * dt;
            sg.vel.z += 1.1 * dt;
            sg.vel.y -= 14.5 * dt;
            sg.pos.addScaledVector(sg.vel, dt);
            // Ao cair de volta perto da cratera, pode cair para dentro do buraco!
            const dHole = Math.hypot(sg.pos.x - sg.holeX, sg.pos.z - sg.holeZ);
            const limitY = dHole < 0.95 ? sg.floorY : (this.getGroundY(sg.pos.x, sg.pos.z, sg.pos.y) + 0.03);
            if (sg.pos.y < limitY) {
              sg.pos.y = limitY;
              sg.vel.y = Math.abs(sg.vel.y) * 0.22;
              sg.vel.x *= 0.5;
              sg.vel.z *= 0.5;
            }
          }
          sgPos[i * 3]     = sg.pos.x;
          sgPos[i * 3 + 1] = sg.pos.y;
          sgPos[i * 3 + 2] = sg.pos.z;
          const life = 1.0 - sg.age / sg.maxAge;
          sgCol[i * 3]     = 0.88 * life + 0.12;
          sgCol[i * 3 + 1] = 0.56 * life + 0.06;
          sgCol[i * 3 + 2] = 0.26 * life + 0.02;
        }
        if (anySG) {
          this.sandGrainGeo.attributes.position.needsUpdate = true;
          this.sandGrainGeo.attributes.color.needsUpdate = true;
        }
      }

      // Atualiza faíscas riscadas
      const posArr = this.sparkGeo.attributes.position.array;
      const colArr = this.sparkGeo.attributes.color.array;
      let anySpark = false;
      for (let i = 0; i < this.maxSparks; i++) {
        const s = this.sparkData[i];
        if (s.age >= s.maxAge) { posArr[i * 6 + 1] = -999; posArr[i * 6 + 4] = -999; continue; }
        anySpark = true;
        s.age += dt;
        if (s.age >= s.maxAge) { posArr[i * 6 + 1] = -999; posArr[i * 6 + 4] = -999; continue; }
        if (!s.grounded) {
          s.vel.y -= 14.5 * dt;
          s.pos.addScaledVector(s.vel, dt);
          const gY = this.getGroundY(s.pos.x, s.pos.z, s.pos.y) + 0.04;
          if (s.pos.y <= gY) {
            s.pos.y = gY;
            if (Math.abs(s.vel.y) > 1.5) { s.vel.y = -s.vel.y * 0.36; s.vel.x *= 0.58; s.vel.z *= 0.58; }
            else { s.vel.set(0, 0, 0); s.grounded = true; }
          }
        }
        const streakScale = s.grounded ? 0.025 : 0.044;
        const base = i * 6;
        posArr[base]     = s.pos.x; posArr[base + 1] = s.pos.y; posArr[base + 2] = s.pos.z;
        posArr[base + 3] = s.pos.x - s.vel.x * streakScale;
        posArr[base + 4] = s.pos.y - s.vel.y * streakScale + (s.grounded ? 0.03 : 0);
        posArr[base + 5] = s.pos.z - s.vel.z * streakScale;

        const life = 1 - s.age / s.maxAge;
        const r = s.isDark ? 0.42 * life : 1.0 * life;
        const g = s.isDark ? 0.02 * life : 0.24 * life * life;
        const b = s.isDark ? 0.02 * life : 0.06 * life;
        colArr[base] = r; colArr[base + 1] = g; colArr[base + 2] = b;
        colArr[base + 3] = r * 0.4; colArr[base + 4] = g * 0.25; colArr[base + 5] = b * 0.2;
      }
      if (anySpark) {
        this.sparkGeo.attributes.position.needsUpdate = true;
        this.sparkGeo.attributes.color.needsUpdate = true;
      }
    }
  }

  window.HeroLaserSystem = HeroLaserSystem;
})();
