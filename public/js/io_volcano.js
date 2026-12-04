// =========================================================================
// IO MEGA-VOLCANO, VOLUMETRIC PYROCLASTIC PLUME, 3D SULFUR BUBBLES & FOAM,
// AND PHOTOREALISTIC GEOTHERMAL SULFUR OCEANS (v95)
// - Vulcão colossal 100% volumétrico 3D (760m altura, 1120m raio, caminhável nas laterais!)
// - Textura fotográfica triplanar (volcano_rock_real.jpg + cliff_side_nor.jpg):
//   corpo alaranjado-vulcânico/terracota/ferrugem + basalto + enxofre (ZERO verde, ZERO cara de PNG!)
// - Lavas espessas de enxofre escorrendo dentro das ravinas 3D com leve bloom real
// - Fumaça vulcânica super densa e escura (mais densa na base + bulbos 3D, NUNCA vaza por fora!)
// - Bolhas 3D reais inchando e estourando do chão com tapetes de espuma efervescente
// - 2 grandes Mares/Oceanos de Enxofre (água densa amarelada, espuma porosa, crostas laranja/brancas!)
// =========================================================================
(function () {
  'use strict';

  function hash2(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }
  function noise2(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy);
    const b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1);
    const d = hash2(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  function fbm2(x, y, octs) {
    let v = 0, a = 0.5, f = 1.0;
    for (let i = 0; i < octs; i++) {
      v += a * noise2(x * f, y * f);
      f *= 2.04;
      a *= 0.5;
    }
    return v;
  }

  class IoVolcanoSystem {
    constructor(scene, getBaseGroundY, sunDir) {
      this.scene = scene;
      this.getBaseGroundY = getBaseGroundY;
      this.sunDir = sunDir ? sunDir.clone().normalize() : new THREE.Vector3(0.32, 0.165, -0.933).normalize();
      this.group = new THREE.Group();
      this.group.name = 'IoMegaVolcanoRegion';
      this.scene.add(this.group);

      // VULCÃO COLOSSAL VOLUMÉTRICO EM PLANÍCIE PLANA SEM ROCHAS (enquadrando Júpiter!)
      // Base de ~2.24 km de diâmetro x 760m de altura -> cresce imensamente conforme você se aproxima + caminhável nas laterais!
      this.center = { x: 1850, z: -980 };
      this.baseY = this.getBaseGroundY(this.center.x, this.center.z);
      this.megaRadius = 1120;
      this.megaHeight = 760;
      this.calderaR = 196;
      this.calderaDepth = 135;

      // 2 Grandes Mares / Oceanos de Enxofre (sincronizados com as bacias escavadas em getIslandBaseHeight!)
      this.sulfurSeaLevel = -3.8;
      this.seaDefs = [
        { name: 'Mar de Enxofre Leste-Sul', x:  1380, z: 680, rx: 960, rz: 680, phaseA: 0.7, phaseB: -1.2, hasC: true },
        { name: 'Mar de Enxofre Sudoeste',  x: -1180, z: 560, rx: 740, rz: 580, phaseA: -1.4, phaseB: 0.5, hasC: false },
      ];

      // 7 mini-vulcões e cones sulfúricos fumegantes na planície plana ao redor do vulcão colossal
      this.miniDefs = [
        { x:  860, z:  -420, r: 128, h:  98, cr: 28, seed: 1.4 },
        { x: 1220, z:   -60, r: 102, h:  70, cr: 22, seed: 3.1 },
        { x: 2920, z:  -460, r: 132, h:  96, cr: 26, seed: 5.2 },
        { x: 2940, z: -1540, r: 152, h: 120, cr: 32, seed: 7.8 },
        { x: 1120, z: -1920, r: 124, h:  88, cr: 25, seed: 9.5 },
        { x:  720, z: -1080, r:  98, h:  66, cr: 20, seed: 11.2 },
        { x: 2440, z:  -120, r: 108, h:  74, cr: 22, seed: 13.7 },
      ];
      for (let i = 0; i < this.miniDefs.length; i++) {
        const m = this.miniDefs[i];
        m.baseY = this.getBaseGroundY(m.x, m.z);
      }

      // Texturas fotográficas reais PBR (fallback seguro no Node sem DOM)
      this.volcRockTex = this._loadTex('textures/volcano_rock_real.jpg?v=95', true);
      this.cliffNorTex = this._loadTex('textures/cliff_side_nor.jpg?v=37', false);
      this.sulfurSeaTex = this._loadTex('textures/sulfur_sea_real.jpg?v=95', true);

      this.uniforms = {
        uTime: { value: 0 },
        uSunDir: { value: this.sunDir.clone() },
        uSpaceFade: { value: 1.0 },
        uPlayerPos: { value: new THREE.Vector3(99999, 0, 99999) },
        uPlayerSpeed: { value: 0.0 },
        uPlayerInWater: { value: 0.0 },
        uWakeDir: { value: new THREE.Vector2(0, 1) },
        uWakePts: { value: Array.from({ length: 8 }, () => new THREE.Vector4(99999, 99999, 99.0, 0.0)) },
      };

      this.emberPoints = null;
      this.emberData = [];
      this.miniPlumes = [];
      this.pyroPuffs = [];
      this.bubbleInst = null;
      this._wasInWater = false;
      this.bubbleMeta = [];
      this.calderaLight = null;

      this.buildMegaVolcano();
      this.buildCalderaLake();
      this.buildVolcanicPlumeAndClouds();
      this.buildMiniVolcanoes();
      this.buildMagmaCrustBasin();
      this.buildSulfurOceans();
      this.buildSulfurRivers();
      this.buildSulfurBubblesAndFoam();
      this.buildEruptionEmbers();
    }

    _loadTex(url, isColor) {
      if (typeof THREE === 'undefined' || !THREE.TextureLoader || typeof Image === 'undefined') {
        return new THREE.Texture();
      }
      const loader = new THREE.TextureLoader();
      const tex = loader.load(url);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 16;
      if (isColor && 'encoding' in tex && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
      return tex;
    }

    // Perfil 3D VOLUMÉTRICO do vulcão: contrafortes radiais profundos, terraços rochosos e ravinas de lava!
    // Compartilhado 100% entre malha 3D e getSurfaceHeight() -> andar nas laterais cola exatamente na rocha!
    _evalConeRelief(dx, dz, rad, height, crR, crDepth, seed) {
      const dist = Math.hypot(dx, dz);
      if (dist >= rad * 1.08) return 0;
      const ang = Math.atan2(dz, dx);
      // Silhueta ampla e massiva com múltiplos contrafortes geológicos assimétricos (NUNCA cone liso nem PNG plano!)
      const rimWarp = 1.0
        + 0.14 * Math.sin(ang * 3.0 + seed)
        + 0.095 * Math.cos(ang * 5.0 - seed * 1.3)
        + 0.065 * Math.sin(ang * 7.0 + seed * 2.1)
        + 0.035 * Math.cos(ang * 11.0 - seed * 0.7);
      const effR = rad * rimWarp;
      if (dist >= effR) return 0;

      const t = dist / effR; // 0 centro .. 1 saia externa
      const crNorm = crR / effR;
      const slopeT = Math.max(0, (t - crNorm * 0.72) / Math.max(0.05, 1.0 - crNorm * 0.72));
      // Encosta côncava larga e caminhável na base, imponente e volumétrica no corpo!
      const slope = Math.pow(1.0 - slopeT, 1.48);

      // Contrafortes 3D pronunciados (8 espinhaços principais + 14 contrafortes secundários + ravinas fundas de lava!)
      const ribBell = Math.sin(t * Math.PI);
      const meander = Math.sin(dist * 0.016 + seed) * 0.22;
      const majorButtress = Math.pow(Math.sin((ang + meander) * 7.0 + seed * 1.7) * 0.5 + 0.5, 1.65);
      // Ravina esculpida no vale entre contrafortes (onde os rios de lava escorrem realisticamente!)
      const lavaGully = Math.pow(Math.max(0, -Math.sin((ang + meander) * 7.0 + seed * 1.7)), 3.2) * 0.068 * ribBell;
      const minorRibs = (Math.sin(ang * 15.0 - seed * 1.9 + t * 3.8) * 0.5 + 0.5) * 0.055 * ribBell;
      // Terraços/degraus vulcânicos reais esculpidos por erupções antigas!
      const strataStep = Math.sin(slope * 18.0 + seed) * 0.018 * ribBell;
      const crag = (fbm2(dx * 0.0095 + seed, dz * 0.0095 - seed, 3) - 0.5) * 0.16 * ribBell;

      let elev = height * Math.max(0, slope + majorButtress * 0.135 * ribBell + minorRibs + strataStep + crag - lavaGully);

      // Caldeira / cratera funda no topo com borda recortada e picos irregulares!
      const rimIrreg = crR * (1.0 + 0.13 * Math.sin(ang * 4.0 + seed) + 0.08 * Math.cos(ang * 7.0 - seed));
      if (dist < rimIrreg * 1.30) {
        const rimBump = Math.exp(-Math.pow((dist - rimIrreg) / Math.max(8.0, rimIrreg * 0.24), 2.0)) * height * 0.068;
        const bowl = 1.0 - THREE.MathUtils.smoothstep(dist, rimIrreg * 0.46, rimIrreg * 1.02);
        elev = elev + rimBump - bowl * crDepth;
      }

      // Emenda ultra suave com a planície plana na base
      const skirtBlend = 1.0 - THREE.MathUtils.smoothstep(t, 0.80, 1.0);
      return Math.max(0, elev * skirtBlend);
    }

    // Altura mundial exata e caminhável do Mega Vulcão e dos 7 mini-vulcões (usada em getGroundHeight!)
    getSurfaceHeight(x, z) {
      let best = -1e9;
      const dxM = x - this.center.x;
      const dzM = z - this.center.z;
      const maxMR = this.megaRadius * 1.24;
      if (dxM * dxM + dzM * dzM < maxMR * maxMR) {
        const addM = this._evalConeRelief(dxM, dzM, this.megaRadius, this.megaHeight, this.calderaR, this.calderaDepth, 2.3);
        if (addM > 0.04) {
          const h = this.getBaseGroundY(x, z) + addM;
          if (h > best) best = h;
        }
      }
      for (let i = 0; i < this.miniDefs.length; i++) {
        const m = this.miniDefs[i];
        const dx = x - m.x, dz = z - m.z;
        const maxR = m.r * 1.22;
        if (dx * dx + dz * dz < maxR * maxR) {
          const add = this._evalConeRelief(dx, dz, m.r, m.h, m.cr, m.h * 0.26, m.seed);
          if (add > 0.04) {
            const h = this.getBaseGroundY(x, z) + add;
            if (h > best) best = h;
          }
        }
      }
      // Superfície densa lamacenta dos Mares E dos 3 Rios de Enxofre (afunda gradualmente até ~1.18m = metade do corpo submerso na lama escura!)
      const wDepth = this.getSulfurWaterDepth(x, z);
      if (wDepth > 0.01) {
        const wadeH = this.sulfurSeaLevel - 1.18;
        if (wadeH > best) best = wadeH;
      }
      return best;
    }

    // Avalia se (x, z) está dentro de qualquer um dos 2 Mares ou 3 Rios de Enxofre e retorna a profundidade real!
    _evalSeaNormalizedDist(s, x, z) {
      const sx = (x - s.x) / s.rx;
      const sz = (z - s.z) / s.rz;
      const ang = Math.atan2(sz, sx);
      const warp = 1.0
        + (s.hasC ? 0.16 : 0.18) * Math.sin(ang * 3.0 + s.phaseA)
        + (s.hasC ? 0.10 : 0.11) * Math.cos(ang * (s.hasC ? 5.0 : 6.0) + s.phaseB)
        + (s.hasC ? 0.06 * Math.sin(ang * 8.0) : 0.0);
      return Math.hypot(sx, sz) / warp;
    }

    _isInSulfurRiver(x, z, pad = 0) {
      // Rio 1 (Área Aberta Leste -> Mar Leste-Sul)
      if (x > 220 - pad && x < 1000 + pad && z > 40 - pad && z < 630 + pad) {
        const t1 = THREE.MathUtils.clamp((x - 260.0) / 680.0, 0.0, 1.0);
        const cz1 = 120.0 + t1 * 400.0 + Math.sin(t1 * Math.PI * 2.4) * 58.0 + Math.cos(t1 * Math.PI * 4.5) * 18.0;
        const hw1 = 22.0 + t1 * 18.0 + Math.sin(t1 * 9.0) * 4.0 + pad;
        if (Math.abs(z - cz1) < hw1 && x >= 245 - pad) return true;
      }
      // Rio 2 (Área Aberta Sudoeste -> Mar Sudoeste)
      if (x < -190 + pad && x > -860 - pad && z > 100 - pad && z < 590 + pad) {
        const t2 = THREE.MathUtils.clamp((-x - 230.0) / 560.0, 0.0, 1.0);
        const cz2 = 190.0 + t2 * 290.0 + Math.sin(t2 * Math.PI * 2.1 + 0.8) * 48.0;
        const hw2 = 20.0 + t2 * 16.0 + Math.cos(t2 * 8.0) * 3.5 + pad;
        if (Math.abs(z - cz2) < hw2 && x <= -215 + pad) return true;
      }
      // Rio 3 (Vale Fechado Noroeste)
      if (x < -200 + pad && x > -630 - pad && z < -115 + pad && z > -530 - pad) {
        const t3 = THREE.MathUtils.clamp((-z - 140.0) / 350.0, 0.0, 1.0);
        const cx3 = -540.0 + t3 * 270.0 + Math.sin(t3 * Math.PI * 2.2 - 0.5) * 42.0;
        const hw3 = 18.0 + Math.sin(t3 * Math.PI) * 9.0 + pad;
        if (Math.abs(x - cx3) < hw3 && z <= -135 + pad && z >= -505 - pad) return true;
      }
      return false;
    }

    getSulfurWaterDepth(x, z) {
      let inWaterBody = false;
      for (let i = 0; i < this.seaDefs.length; i++) {
        if (this._evalSeaNormalizedDist(this.seaDefs[i], x, z) < 1.10) {
          inWaterBody = true;
          break;
        }
      }
      if (!inWaterBody && this._isInSulfurRiver(x, z, 4)) inWaterBody = true;
      if (!inWaterBody) return 0;
      const gy = this.getBaseGroundY(x, z);
      return Math.max(0, this.sulfurSeaLevel - gy);
    }

    // Zona plana SEM ROCHAS ao redor do vulcão gigante, dos 7 mini-vulcões, dos 2 Mares e dos 3 Rios de Enxofre!
    isInsideVolcanoZone(x, z, pad = 25) {
      const dxM = x - this.center.x, dzM = z - this.center.z;
      const plainExcl = this.megaRadius + 520 + pad;
      if (dxM * dxM + dzM * dzM < plainExcl * plainExcl) return true;
      for (let i = 0; i < this.miniDefs.length; i++) {
        const m = this.miniDefs[i];
        const dx = x - m.x, dz = z - m.z;
        const rExcl = m.r + 150 + pad;
        if (dx * dx + dz * dz < rExcl * rExcl) return true;
      }
      for (let i = 0; i < this.seaDefs.length; i++) {
        const s = this.seaDefs[i];
        const rx = s.rx * 1.24 + pad;
        const rz = s.rz * 1.24 + pad;
        const nx = (x - s.x) / rx, nz = (z - s.z) / rz;
        if (nx * nx + nz * nz < 1.0) return true;
      }
      if (this._isInSulfurRiver(x, z, 28 + pad)) return true;
      return false;
    }

    // Oclusão solar pela montanha colossal e pela pluma gigante de enxofre!
    rayOccludesSun(camPos, sunDir) {
      if (!camPos || !sunDir) return 0;
      let maxOcc = 0;
      for (let step = 1; step <= 12; step++) {
        const d = step * 280;
        const px = camPos.x + sunDir.x * d;
        const py = camPos.y + sunDir.y * d;
        const pz = camPos.z + sunDir.z * d;
        if (py > 1550) break;
        const dx = px - this.center.x;
        const dz = pz - this.center.z;
        const r = Math.hypot(dx, dz);
        if (r < 480 && py > this.baseY + 140 && py < 1480) {
          const occ = (1.0 - THREE.MathUtils.smoothstep(r, 160, 480)) * 0.78;
          if (occ > maxOcc) maxOcc = occ;
        }
      }
      return maxOcc;
    }

    // Shader FOTOGRÁFICO TRIPLANAR 3D: rocha alaranjada-terracota/ferrugem + basalto + enxofre + rios de lava com bloom!
    _makeVolcanoRockMat(centerX, centerZ, rad, height, crR, seed) {
      return new THREE.ShaderMaterial({
        depthWrite: true,
        depthTest: true,
        uniforms: {
          uTime: this.uniforms.uTime,
          uSunDir: this.uniforms.uSunDir,
          uCenter: { value: new THREE.Vector3(centerX, this.getBaseGroundY(centerX, centerZ), centerZ) },
          uParams: { value: new THREE.Vector4(rad, height, crR, seed) },
          uRockTex: { value: this.volcRockTex },
          uCliffNor: { value: this.cliffNorTex },
        },
        vertexShader: [
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'varying float vElevNorm;',
          'uniform vec3 uCenter;',
          'uniform vec4 uParams;',
          'void main() {',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  vWPos = wp.xyz;',
          '  vWNorm = normalize(mat3(modelMatrix) * normal);',
          '  vElevNorm = clamp((wp.y - uCenter.y) / max(1.0, uParams.y), 0.0, 1.0);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform vec3 uSunDir;',
          'uniform vec3 uCenter;',
          'uniform vec4 uParams;',
          'uniform sampler2D uRockTex;',
          'uniform sampler2D uCliffNor;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'varying float vElevNorm;',
          'float vh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float vn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(vh(i),vh(i+vec2(1,0)),u.x),mix(vh(i+vec2(0,1)),vh(i+vec2(1,1)),u.x),u.y); }',
          'float vfbm(vec2 p){ float v=0.0, a=0.52; for(int i=0;i<4;i++){ v+=a*vn(p); p=p*2.04+vec2(7.1,11.3); a*=0.48; } return v; }',
          '// Triplanar fotográfico real em 2 escalas (evita esticamento em qualquer inclinação da montanha!)',
          'vec3 sampleTriplanar(sampler2D tex, vec3 wp, vec3 blend, float sc) {',
          '  vec3 cx = texture2D(tex, wp.zy * sc).rgb;',
          '  vec3 cy = texture2D(tex, wp.xz * sc).rgb;',
          '  vec3 cz = texture2D(tex, wp.xy * sc).rgb;',
          '  return cx * blend.x + cy * blend.y + cz * blend.z;',
          '}',
          'void main() {',
          '  vec2 rel = vWPos.xz - uCenter.xz;',
          '  float dist = length(rel);',
          '  float ang = atan(rel.y, rel.x);',
          '  float rad = uParams.x;',
          '  float crR = uParams.z;',
          '  float sd = uParams.w;',
          '  vec3 geomN = normalize(vWNorm);',
          '  vec3 triB = pow(abs(geomN), vec3(4.0));',
          '  triB /= max(0.001, triB.x + triB.y + triB.z);',
          '  // Textura fotográfica de rocha vulcânica alaranjada-terracota + basalto + veios de enxofre (2 escalas sem repetição!)',
          '  vec3 photoMacro = sampleTriplanar(uRockTex, vWPos, triB, 0.0065);',
          '  vec3 photoDetail = sampleTriplanar(uRockTex, vWPos + vec3(37.0, 11.0, 19.0), triB, 0.032);',
          '  vec3 photoCol = mix(photoMacro, photoMacro * (0.58 + photoDetail * 0.92), 0.56);',
          '  // Normal map fotográfico real de paredão rochoso (dá relevo 3D pesado nas encostas -> ZERO cara de PNG plano!)',
          '  vec3 nMapA = sampleTriplanar(uCliffNor, vWPos, triB, 0.011) * 2.0 - 1.0;',
          '  vec3 nMapB = sampleTriplanar(uCliffNor, vWPos, triB, 0.048) * 2.0 - 1.0;',
          '  vec3 nPert = normalize(geomN + (nMapA * 0.42 + nMapB * 0.24));',
          '  float nMacro = vfbm(vWPos.xz * 0.0085 + vec2(sd, -sd));',
          '  float nRock  = vfbm(vWPos.xz * 0.042 + vec2(nMacro * 1.8, -nMacro * 1.4));',
          '  float nMicro = vfbm(vWPos.xz * 0.22 + vec2(vWPos.y * 0.07));',
          '  // Corpo VULCÂNICO ALARANJADO-FERRUGEM / TERRACOTA QUEIMADA + basalto nos vales + depósitos de enxofre (NÃO preto em tudo!)',
          '  vec3 burntOrange   = vec3(0.56, 0.23, 0.082);',
          '  vec3 rustTerracot  = vec3(0.39, 0.145, 0.052);',
          '  vec3 darkBasalt    = vec3(0.115, 0.088, 0.072);',
          '  vec3 sulfurGold    = vec3(0.92, 0.68, 0.14);',
          '  vec3 ashOchre      = vec3(0.52, 0.36, 0.18);',
          '  vec3 rockCol = mix(darkBasalt, rustTerracot, smoothstep(0.18, 0.72, nRock));',
          '  rockCol = mix(rockCol, burntOrange, smoothstep(0.32, 0.82, nMacro * 0.6 + nPert.y * 0.4) * 0.76);',
          '  rockCol = mix(rockCol, ashOchre, smoothstep(0.55, 0.90, (1.0 - vElevNorm) * 0.65 + nMicro * 0.35) * 0.45);',
          '  // Combina 65% da foto real volcano_rock_real.jpg com variação geológica quente alaranjada!',
          '  rockCol = mix(rockCol, photoCol * vec3(1.24, 0.96, 0.78), 0.64);',
          '  // Depósitos de enxofre amarelo-dourado nas fendas e partes médias/altas!',
          '  float sulfDep = smoothstep(0.46, 0.80, vfbm(vWPos.xz * 0.011 - vec2(sd * 2.1, sd)) + vElevNorm * 0.14);',
          '  rockCol = mix(rockCol, sulfurGold, sulfDep * 0.52 * (0.55 + 0.45 * nMicro));',
          '  // RIOS DE LAVA DE ENXOFRE ESCORRENDO DENTRO DAS RAVINAS 3D (sincronizados com lavaGully da geometria!)',
          '  float meander = sin(dist * 0.016 + sd) * 0.22 + (nMacro - 0.5) * 0.18;',
          '  float gullyVal = -sin((ang + meander) * 7.0 + sd * 1.7);',
          '  float sideVein = -sin((ang * 14.0 - meander * 1.8) + sd * 3.1);',
          '  float mainChan = smoothstep(0.86, 0.985, gullyVal);',
          '  float branchChan = smoothstep(0.92, 0.992, sideVein) * smoothstep(0.28, 0.75, nMacro) * 0.72;',
          '  float chanMask = clamp(mainChan + branchChan, 0.0, 1.0) * (1.0 - smoothstep(rad * 0.76, rad * 0.96, dist)) * smoothstep(crR * 0.72, crR * 1.04, dist);',
          '  // Fluxo viscoso animado descendo gravidade abaixo com crostas esfriando nas bordas e núcleo incandescente!',
          '  vec2 flowUv = vec2(ang * 16.0, dist * 0.044 - uTime * 0.24);',
          '  float visc1 = vfbm(flowUv + vec2(nRock * 1.3, 0.0));',
          '  float visc2 = vfbm(flowUv * 2.6 + vec2(visc1 * 2.1, -uTime * 0.16));',
          '  float flowRipple = sin(dist * 0.34 - uTime * 1.25 + visc1 * 6.0) * 0.5 + 0.5;',
          '  float coreMask = smoothstep(0.28, 0.88, chanMask) * (0.55 + 0.45 * flowRipple);',
          '  vec3 coolEdgeCrust = vec3(0.14, 0.055, 0.020);',
          '  vec3 amberViscous  = vec3(0.86, 0.42, 0.055);',
          '  vec3 moltenSulfur  = vec3(1.85, 1.22, 0.18);',
          '  vec3 bloomCore     = vec3(2.85, 1.55, 0.22);',
          '  vec3 lavaSurf = mix(coolEdgeCrust, amberViscous, smoothstep(0.18, 0.62, visc1));',
          '  lavaSurf = mix(lavaSurf, moltenSulfur, smoothstep(0.40, 0.80, visc2 * 0.6 + flowRipple * 0.4));',
          '  float hotStreak = pow(smoothstep(0.50, 0.90, visc2 * (0.5 + 0.5 * flowRipple)), 1.45) * coreMask;',
          '  lavaSurf = mix(lavaSurf, bloomCore, hotStreak);',
          '  // Brilho interno restrito apenas ao interior da cratera (SEM vazar laranja chapado por fora!)',
          '  float innerCaldera = (1.0 - smoothstep(crR * 0.55, crR * 0.96, dist)) * smoothstep(0.55, 0.94, vElevNorm);',
          '  // ILUMINAÇÃO VOLUMÉTRICA 3D COMPLETA (Sol direto + Luz de Rebote do Deserto + Rim Solar + AO de ravina!)',
          '  vec3 sD = normalize(uSunDir);',
          '  vec3 vD = normalize(cameraPosition - vWPos);',
          '  float ndl = clamp(dot(nPert, sD), 0.0, 1.0);',
          '  float wrapNdl = clamp((dot(nPert, sD) + 0.35) / 1.35, 0.0, 1.0);',
          '  float hemi = nPert.y * 0.5 + 0.5;',
          '  float rim = pow(1.0 - clamp(dot(nPert, vD), 0.0, 1.0), 3.0) * (0.35 + 0.65 * clamp(dot(-vD, sD) * 0.5 + 0.5, 0.0, 1.0));',
          '  // Luz ambiente quente do deserto + rebote laranja nas laterais na sombra -> ZERO silhueta preta chapada!',
          '  vec3 ambSky = mix(vec3(0.34, 0.18, 0.08), vec3(0.42, 0.28, 0.13), hemi);',
          '  vec3 sunLit = vec3(1.58, 1.08, 0.58) * (ndl * 0.82 + wrapNdl * 0.32);',
          '  vec3 rimLit = vec3(0.85, 0.44, 0.14) * rim * 0.55;',
          '  float cavityAO = mix(0.66, 1.08, smoothstep(0.12, 0.82, nRock * 0.5 + nMicro * 0.5));',
          '  vec3 litRock = rockCol * (ambSky + sunLit) * cavityAO + rimLit * rockCol;',
          '  // Emissivo dos canais de lava + leve halo quente nas rochas imediatamente vizinhas aos rios!',
          '  float haloMask = smoothstep(0.76, 0.92, gullyVal) * (1.0 - chanMask) * (1.0 - smoothstep(rad * 0.72, rad * 0.94, dist)) * smoothstep(crR * 0.72, crR * 1.04, dist);',
          '  vec3 emissiveLava = lavaSurf * (0.72 + 1.05 * hotStreak) * chanMask;',
          '  emissiveLava += vec3(0.85, 0.38, 0.05) * haloMask * 0.36;',
          '  emissiveLava += mix(moltenSulfur, bloomCore, smoothstep(0.35, 0.85, visc2)) * innerCaldera * 0.85;',
          '  vec3 col = mix(litRock, lavaSurf * 0.48, chanMask * 0.84) + emissiveLava;',
          '  // Perspectiva aérea realista (faz a montanha parecer ainda mais COLOSSAL à distância e rica de perto!)',
          '  float camD = length(vWPos - cameraPosition);',
          '  float fogT = smoothstep(750.0, 5600.0, camD) * 0.54;',
          '  col = mix(col, vec3(0.58, 0.38, 0.14), fogT);',
          '  gl_FragColor = vec4(col, 1.0);',
          '}',
        ].join('\n'),
      });
    }

    _buildConeGeometry(cx, cz, rad, height, crR, crDepth, seed, segA, segR) {
      const geo = new THREE.BufferGeometry();
      const verts = [];
      const uvs = [];
      const indices = [];
      for (let ri = 0; ri <= segR; ri++) {
        const frac = ri / segR;
        const r = Math.pow(frac, 1.22) * rad * 1.06;
        for (let ai = 0; ai <= segA; ai++) {
          const ang = (ai / segA) * Math.PI * 2;
          const dx = Math.cos(ang) * r;
          const dz = Math.sin(ang) * r;
          const wx = cx + dx;
          const wz = cz + dz;
          const gy = this.getBaseGroundY(wx, wz);
          const elev = this._evalConeRelief(dx, dz, rad, height, crR, crDepth, seed);
          // Afunda apenas na extremidade extrema da saia (96..100%) para emendar sem fresta mantendo colisão exata nas encostas!
          const skirtSink = THREE.MathUtils.smoothstep(frac, 0.95, 1.0) * 1.6;
          verts.push(wx, gy + elev - skirtSink, wz);
          uvs.push(ai / segA, frac);
        }
      }
      const stride = segA + 1;
      for (let ri = 0; ri < segR; ri++) {
        for (let ai = 0; ai < segA; ai++) {
          const a = ri * stride + ai;
          const b = a + 1;
          const c = (ri + 1) * stride + ai;
          const d = c + 1;
          // Winding CCW externo: (b - a) x (c - a) aponta +Y (PARA FORA E PARA CIMA -> frente 100% SÓLIDA!)
          indices.push(a, b, c, b, d, c);
        }
      }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    }

    buildMegaVolcano() {
      const geo = this._buildConeGeometry(
        this.center.x, this.center.z,
        this.megaRadius, this.megaHeight, this.calderaR, this.calderaDepth,
        2.3, 128, 64
      );
      const mat = this._makeVolcanoRockMat(
        this.center.x, this.center.z,
        this.megaRadius, this.megaHeight, this.calderaR, 2.3
      );
      geo.computeBoundingSphere();
      if (geo.boundingSphere) geo.boundingSphere.radius += 25;
      this.megaMesh = new THREE.Mesh(geo, mat);
      this.megaMesh.frustumCulled = true;
      this.megaMesh.receiveShadow = true;
      this.megaMesh.renderOrder = 0;
      this.group.add(this.megaMesh);
    }

    // Lago de LAVA ESPESSA DE ENXOFRE AMARELO + ÂMBAR + MAGMA FERVENDO dentro da caldeira (100% contido no interior!)
    buildCalderaLake() {
      const lakeR = this.calderaR * 0.84;
      const geo = new THREE.CircleGeometry(lakeR, 48);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: this.uniforms.uTime },
        vertexShader: [
          'uniform float uTime;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'void main() {',
          '  vUv = uv;',
          '  vec3 p = position;',
          '  p.y += sin(p.x * 0.08 + uTime * 1.4) * 1.4 + cos(p.z * 0.09 - uTime * 1.1) * 1.2;',
          '  vec4 wp = modelMatrix * vec4(p, 1.0);',
          '  vWPos = wp.xyz;',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'float lh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float ln(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(lh(i),lh(i+vec2(1,0)),u.x),mix(lh(i+vec2(0,1)),lh(i+vec2(1,1)),u.x),u.y); }',
          'float lfbm(vec2 p){ float v=0.0, a=0.52; for(int i=0;i<4;i++){ v+=a*ln(p); p=p*2.04+vec2(6.3,9.1); a*=0.48; } return v; }',
          'void main() {',
          '  vec2 c = (vUv - 0.5) * 2.0;',
          '  float r = length(c);',
          '  vec2 p = c * 3.8 + vec2(uTime * 0.08, -uTime * 0.06);',
          '  float w1 = lfbm(p);',
          '  float w2 = lfbm(p * 2.2 + vec2(w1 * 2.4, -w1 * 1.8));',
          '  float crack = smoothstep(0.46, 0.86, w2);',
          '  vec3 darkBasaltCrust = vec3(0.055, 0.036, 0.022);',
          '  vec3 deepAmberCrust  = vec3(0.42, 0.19, 0.035);',
          '  vec3 yellowSulf      = vec3(1.55, 1.12, 0.18);',
          '  vec3 brightMagma     = vec3(2.85, 0.92, 0.10);',
          '  vec3 col = mix(darkBasaltCrust, deepAmberCrust, smoothstep(0.20, 0.65, w1));',
          '  col = mix(col, yellowSulf, smoothstep(0.42, 0.78, w2));',
          '  col = mix(col, brightMagma, pow(crack, 1.55) * (1.0 - r * 0.32));',
          '  gl_FragColor = vec4(col, 1.0);',
          '}',
        ].join('\n'),
      });
      geo.computeBoundingSphere();
      if (geo.boundingSphere) geo.boundingSphere.radius += 12;
      const lake = new THREE.Mesh(geo, mat);
      lake.position.set(this.center.x, this.baseY + this.megaHeight - this.calderaDepth * 0.62, this.center.z);
      lake.frustumCulled = true;
      this.group.add(lake);

      this.calderaLight = new THREE.PointLight(0xff981e, 7.5, 520, 1.4);
      this.calderaLight.position.set(this.center.x, this.baseY + this.megaHeight + 24, this.center.z);
      this.group.add(this.calderaLight);
    }

    // FUMAÇA PIROCLÁSTICA DENSA E ESCURA (SUPER DENSA NA BASE + BULBOS 3D — NUNCA VAZA POR FORA DO VULCÃO!)
    buildVolcanicPlumeAndClouds() {
      // Inicia DENTRO da boca com raio menor que a parede da caldeira -> a parede rochosa OCLUI 100% a parte interna!
      const topY = this.baseY + this.megaHeight - 54;

      const buildPlumeShaftGeo = (botR, midR, topR, h, driftX, driftZ, seed) => {
        const g = new THREE.CylinderGeometry(1.0, 1.0, h, 42, 34, true);
        g.translate(0, h * 0.5, 0);
        const vp = g.attributes.position;
        const uv = g.attributes.uv;
        for (let i = 0; i < vp.count; i++) {
          const vx = vp.getX(i), vy = vp.getY(i), vz = vp.getZ(i);
          const ht = uv.getY(i);
          let r;
          if (ht < 0.10) {
            // Abaixo/na linha da borda: mantém estritamente DENTRO da boca (ZERO atravessamento pelas paredes!)
            r = THREE.MathUtils.lerp(botR * 0.85, botR, ht / 0.10);
          } else if (ht < 0.48) {
            r = THREE.MathUtils.lerp(botR, midR, Math.pow((ht - 0.10) / 0.38, 0.82));
          } else {
            r = THREE.MathUtils.lerp(midR, topR, Math.pow((ht - 0.48) / 0.52, 1.48));
          }
          const ang = Math.atan2(vz, vx);
          // Expansão volumétrica em couve-flor SÓ acima da borda (ht > 0.08)!
          const aboveRim = THREE.MathUtils.smoothstep(ht, 0.06, 0.24);
          const puff = 1.0 + aboveRim * (0.24 * Math.sin(ang * 5.0 + ht * 11.0 + seed) + 0.16 * Math.cos(ht * 17.0 - seed));
          const curve = Math.pow(Math.max(0, ht - 0.06), 1.85);
          vp.setXYZ(i, vx * r * puff + driftX * curve, vy, vz * r * puff + driftZ * curve);
        }
        g.computeVertexNormals();
        return g;
      };

      const makeDarkDensePlumeMat = (isOuter) => new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
        fog: false,
        uniforms: {
          uTime: this.uniforms.uTime,
          uSunDir: this.uniforms.uSunDir,
          uSpaceFade: this.uniforms.uSpaceFade,
        },
        vertexShader: [
          'uniform float uTime;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'void main() {',
          '  vUv = uv;',
          '  vec3 p = position;',
          '  float ang = atan(p.z, p.x);',
          '  float aboveRim = smoothstep(0.06, 0.24, uv.y);',
          '  float boil = sin(ang * 4.0 + uv.y * 13.0 - uTime * 1.35) * 0.095 * aboveRim;',
          '  p.x *= (1.0 + boil); p.z *= (1.0 + boil);',
          '  vec4 wp = modelMatrix * vec4(p, 1.0);',
          '  vWPos = wp.xyz;',
          '  vWNorm = normalize(mat3(modelMatrix) * normal);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform vec3 uSunDir;',
          'uniform float uSpaceFade;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'float ph3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }',
          'float pn3(vec3 p){',
          '  vec3 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f);',
          '  float a=mix(mix(ph3(i),ph3(i+vec3(1,0,0)),u.x),mix(ph3(i+vec3(0,1,0)),ph3(i+vec3(1,1,0)),u.x),u.y);',
          '  float b=mix(mix(ph3(i+vec3(0,0,1)),ph3(i+vec3(1,0,1)),u.x),mix(ph3(i+vec3(0,1,1)),ph3(i+vec3(1,1,1)),u.x),u.y);',
          '  return mix(a,b,u.z);',
          '}',
          'float pfbm3(vec3 p){ float v=0.0, a=0.54; for(int i=0;i<3;i++){ v+=a*pn3(p); p=p*2.02+vec3(7.1,13.3,5.7); a*=0.48; } return v; }',
          'void main() {',
          '  if (uSpaceFade < 0.01) discard;',
          '  vec3 wp = vWPos * 0.0058 - vec3(uTime * 0.08, uTime * 0.36, -uTime * 0.05);',
          '  float w1 = pfbm3(wp);',
          '  vec3 sw = vec3(sin(w1 * 6.28), cos(w1 * 5.2), sin(w1 * 4.5)) * 0.65;',
          '  float w2 = pfbm3(wp * 1.95 + sw - vec3(0.0, uTime * 0.22, 0.0));',
          '  float smokeD = clamp(w1 * 0.50 + w2 * 0.50, 0.0, 1.0);',
          '  float billow = clamp((w2 - w1) * 2.6 + 0.52, 0.0, 1.0);',
          '  vec3 nW = normalize(vWNorm); if (!gl_FrontFacing) nW = -nW;',
          '  vec3 vD = normalize(cameraPosition - vWPos);',
          '  float ndv = clamp(abs(dot(nW, vD)), 0.0, 1.0);',
          '  float sunSide = clamp(dot(nW, normalize(uSunDir)) * 0.55 + 0.45, 0.0, 1.0);',
          '  // FUMAÇA/VAPOR PIROCLÁSTICO ALARANJADO DENSO NA BASE -> sobe aquecido em vapor vulcânico alaranjado vibrante!',
          '  float baseZone = 1.0 - smoothstep(0.04, 0.50, vUv.y);',
          '  float fireUnder = pow(1.0 - smoothstep(0.0, 0.44, vUv.y), 1.85) * (1.0 - smokeD * 0.38);',
          '  vec3 deepAshDark = vec3(0.11, 0.042, 0.018);',
          '  vec3 charcoalMid = vec3(0.36, 0.135, 0.036);',
          '  vec3 sulfurHigh  = vec3(0.74, 0.32, 0.072);',
          '  vec3 rimSunGold  = vec3(0.98, 0.50, 0.14);',
          '  vec3 magmaUnder  = vec3(1.90, 0.56, 0.06);',
          '  float shade = clamp(smokeD * 0.40 + billow * 0.35 + sunSide * 0.36, 0.0, 1.0);',
          '  vec3 col = mix(deepAshDark, charcoalMid, smoothstep(0.10, 0.62, shade));',
          '  col = mix(col, sulfurHigh, smoothstep(0.18, 0.80, vUv.y) * smoothstep(0.26, 0.80, shade));',
          '  col = mix(col, rimSunGold, pow(sunSide, 2.0) * billow * (0.32 + 0.46 * vUv.y));',
          '  // Na base: fumaça escura espessa com brilho laranja-magma quente subindo pelo vapor!',
          '  col = mix(col, col * 0.64, baseZone * 0.48);',
          '  col += magmaUnder * fireUnder * (0.28 + 0.72 * (1.0 - billow)) * 0.64;',
          '  float env = smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.74, vUv.y);',
          '  float baseDensityBoost = 1.0 + baseZone * 0.45;',
          '  float camD = length(vWPos - cameraPosition);',
          '  float nearF = smoothstep(28.0, 105.0, camD);',
          '  float farF = 1.0 - smoothstep(7500.0, 12500.0, camD);',
          isOuter
            ? '  float a = clamp(pow(ndv, 0.48) * smoothstep(0.16, 0.64, smokeD) * env * baseDensityBoost * nearF * 0.86 * farF * uSpaceFade, 0.0, 0.90);'
            : '  float a = clamp(smoothstep(0.04, 0.28, ndv) * (0.64 + 0.36 * smoothstep(0.12, 0.62, smokeD)) * env * baseDensityBoost * nearF * 0.98 * farF * uSpaceFade, 0.0, 0.98);',
          '  if (a < 0.01) discard;',
          '  gl_FragColor = vec4(col, a);',
          '}',
        ].join('\n'),
      });

      const plumeCoreMat = makeDarkDensePlumeMat(false);
      const plumeOuterMat = makeDarkDensePlumeMat(true);
      // Raio base menor que calderaR (196m) -> 84m e 108m ficam 100% DENTRO da cratera!
      const coreGeo = buildPlumeShaftGeo(84, 240, 680, 1180, -460, 320, 1.3);
      coreGeo.computeBoundingSphere();
      if (coreGeo.boundingSphere) coreGeo.boundingSphere.radius += 120;
      const coreShaft = new THREE.Mesh(coreGeo, plumeCoreMat);
      coreShaft.position.set(this.center.x, topY, this.center.z);
      coreShaft.frustumCulled = true;
      coreShaft.renderOrder = 3;
      this.group.add(coreShaft);

      const outerGeo = buildPlumeShaftGeo(108, 330, 860, 1140, -430, 300, 4.7);
      outerGeo.computeBoundingSphere();
      if (outerGeo.boundingSphere) outerGeo.boundingSphere.radius += 140;
      const outerShaft = new THREE.Mesh(outerGeo, plumeOuterMat);
      outerShaft.position.set(this.center.x, topY + 28, this.center.z);
      outerShaft.frustumCulled = true;
      outerShaft.renderOrder = 4;
      this.group.add(outerShaft);

      // 1B) 14 BULBOS PIROCLÁSTICOS 3D VOLUMÉTRICOS subindo e fervendo na base e tronco da coluna de fumaça!
      const puffGeo = new THREE.IcosahedronGeometry(1.0, 3);
      const puffMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: true,
        uniforms: {
          uTime: this.uniforms.uTime,
          uSunDir: this.uniforms.uSunDir,
          uSpaceFade: this.uniforms.uSpaceFade,
        },
        vertexShader: [
          'uniform float uTime;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'varying vec3 vLPos;',
          'void main() {',
          '  vLPos = position;',
          '  vec3 p = position;',
          '  float d = sin(p.x * 5.0 + uTime * 1.6) * cos(p.y * 5.0 - uTime * 1.4) * sin(p.z * 5.0 + uTime * 1.2);',
          '  p *= (1.0 + d * 0.22);',
          '  vec4 wp = modelMatrix * vec4(p, 1.0);',
          '  vWPos = wp.xyz;',
          '  vWNorm = normalize(mat3(modelMatrix) * normal);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform vec3 uSunDir;',
          'uniform float uSpaceFade;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'varying vec3 vLPos;',
          'void main() {',
          '  if (uSpaceFade < 0.01) discard;',
          '  vec3 nW = normalize(vWNorm);',
          '  vec3 vD = normalize(cameraPosition - vWPos);',
          '  float ndv = clamp(dot(nW, vD), 0.0, 1.0);',
          '  float sunL = clamp(dot(nW, normalize(uSunDir)) * 0.55 + 0.45, 0.0, 1.0);',
          '  float underGlow = clamp(-nW.y * 0.65 + 0.25, 0.0, 1.0);',
          '  vec3 darkCore = vec3(0.12, 0.045, 0.018);',
          '  vec3 midSmoke = vec3(0.42, 0.165, 0.042);',
          '  vec3 litEdge  = vec3(0.86, 0.39, 0.095);',
          '  vec3 col = mix(darkCore, midSmoke, sunL);',
          '  col = mix(col, litEdge, pow(sunL, 2.2) * 0.70);',
          '  col += vec3(1.55, 0.48, 0.06) * underGlow * 0.42;',
          '  float a = clamp(pow(ndv, 0.65) * 0.90 * uSpaceFade, 0.0, 0.92);',
          '  if (a < 0.01) discard;',
          '  gl_FragColor = vec4(col, a);',
          '}',
        ].join('\n'),
      });
      puffGeo.computeBoundingSphere();
      if (puffGeo.boundingSphere) puffGeo.boundingSphere.radius = 1.45;
      for (let i = 0; i < 14; i++) {
        const pm = new THREE.Mesh(puffGeo, puffMat);
        pm.frustumCulled = true;
        pm.renderOrder = 4;
        this.group.add(pm);
        this.pyroPuffs.push({
          mesh: pm,
          phase: i / 14,
          ang: i * 2.39996,
          radMul: 0.28 + (i % 4) * 0.16,
          sizeBase: 72 + (i % 3) * 24,
        });
      }

      // 2) BIGORNA / CAMADAS DE NUVENS DENSAS DE ENXOFRE SE ESPALHANDO PELO CÉU!
      const cloudDecks = [
        { y: topY + 840,  rx: 2050, rz: 1740, dx: -520, dz: 360, freq: 0.0010, op: 0.84, sd: 1.8 },
        { y: topY + 1040, rx: 2550, rz: 2150, dx: -740, dz: 500, freq: 0.00084, op: 0.72, sd: 5.3 },
        { y: topY + 1240, rx: 3050, rz: 2550, dx: -940, dz: 620, freq: 0.00068, op: 0.54, sd: 9.1 },
      ];
      for (let c = 0; c < cloudDecks.length; c++) {
        const cfg = cloudDecks[c];
        const g = new THREE.PlaneGeometry(cfg.rx * 2.0, cfg.rz * 2.0, 24, 24);
        g.rotateX(-Math.PI / 2);
        const mat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          fog: false,
          uniforms: {
            uTime: this.uniforms.uTime,
            uSpaceFade: this.uniforms.uSpaceFade,
            uSeed: { value: cfg.sd },
            uFreq: { value: cfg.freq },
            uOp: { value: cfg.op },
            uRad: { value: new THREE.Vector2(cfg.rx, cfg.rz) },
          },
          vertexShader: [
            'varying vec3 vLPos;',
            'varying vec3 vWPos;',
            'void main() {',
            '  vLPos = position;',
            '  vec4 wp = modelMatrix * vec4(position, 1.0);',
            '  vWPos = wp.xyz;',
            '  gl_Position = projectionMatrix * viewMatrix * wp;',
            '}',
          ].join('\n'),
          fragmentShader: [
            'uniform float uTime;',
            'uniform float uSpaceFade;',
            'uniform float uSeed;',
            'uniform float uFreq;',
            'uniform float uOp;',
            'uniform vec2 uRad;',
            'varying vec3 vLPos;',
            'varying vec3 vWPos;',
            'float ch(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
            'float cn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(ch(i),ch(i+vec2(1,0)),u.x),mix(ch(i+vec2(0,1)),ch(i+vec2(1,1)),u.x),u.y); }',
            'float cf(vec2 p){ float v=0.0, a=0.52; for(int i=0;i<4;i++){ v+=a*cn(p); p=p*2.03+vec2(7.3,11.1); a*=0.48; } return v; }',
            'void main() {',
            '  if (uSpaceFade < 0.01) discard;',
            '  vec2 p = vWPos.xz * uFreq + vec2(uTime * 0.014, -uTime * 0.010) + vec2(uSeed * 2.1, -uSeed * 1.4);',
            '  float w1 = cf(p);',
            '  float w2 = cf(p * 1.9 + vec2(w1 * 2.1, -w1 * 1.7));',
            '  float cloudD = clamp(w1 * 0.52 + w2 * 0.48, 0.0, 1.0);',
            '  float billow = clamp((w2 - w1) * 2.5 + 0.54, 0.0, 1.0);',
            '  float rN = length(vLPos.xz / uRad) + (w1 - 0.5) * 0.40;',
            '  float radFade = 1.0 - smoothstep(0.24, 0.96, rN);',
            '  if (radFade < 0.008) discard;',
            '  float nearF = smoothstep(38.0, 160.0, length(vWPos - cameraPosition));',
            '  vec3 sulfDark   = vec3(0.22, 0.085, 0.025);',
            '  vec3 sulfMid    = vec3(0.64, 0.28, 0.065);',
            '  vec3 sulfBright = vec3(0.96, 0.52, 0.16);',
            '  vec3 col = mix(sulfDark, sulfMid, smoothstep(0.18, 0.72, cloudD) * (0.55 + 0.45 * billow));',
            '  col = mix(col, sulfBright, billow * smoothstep(0.48, 0.88, cloudD) * 0.68);',
            '  float alpha = clamp(smoothstep(0.20, 0.70, cloudD) * radFade * nearF * uOp * uSpaceFade, 0.0, 0.88);',
            '  if (alpha < 0.008) discard;',
            '  gl_FragColor = vec4(col, alpha);',
            '}',
          ].join('\n'),
        });
        g.computeBoundingSphere();
        if (g.boundingSphere) g.boundingSphere.radius += 120;
        const dm = new THREE.Mesh(g, mat);
        dm.position.set(this.center.x + cfg.dx, cfg.y, this.center.z + cfg.dz);
        dm.frustumCulled = true;
        dm.renderOrder = 3;
        this.group.add(dm);
      }
    }

    // 7 MINI VULCÕES / CONES SULFÚRICOS FUMEGANTES (pluma estritamente DENTRO da boca -> ZERO vazamento lateral!)
    buildMiniVolcanoes() {
      const miniSmokeMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
        fog: false,
        uniforms: {
          uTime: this.uniforms.uTime,
          uSpaceFade: this.uniforms.uSpaceFade,
        },
        vertexShader: [
          'uniform float uTime;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'void main() {',
          '  vUv = uv;',
          '  vec3 p = position;',
          '  float sway = pow(uv.y, 1.5);',
          '  p.x += (-34.0 + sin(uTime * 0.9 + uv.y * 5.0) * 6.0) * sway;',
          '  p.z += ( 24.0 + cos(uTime * 0.8 + uv.y * 4.5) * 5.0) * sway;',
          '  vec4 wp = modelMatrix * vec4(p, 1.0);',
          '  vWPos = wp.xyz;',
          '  vWNorm = normalize(mat3(modelMatrix) * normal);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform float uSpaceFade;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'float mh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float mn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(mh(i),mh(i+vec2(1,0)),u.x),mix(mh(i+vec2(0,1)),mh(i+vec2(1,1)),u.x),u.y); }',
          'float mf(vec2 p){ float v=0.0, a=0.52; for(int i=0;i<3;i++){ v+=a*mn(p); p=p*2.04+vec2(5.1,8.7); a*=0.48; } return v; }',
          'void main() {',
          '  if (uSpaceFade < 0.01) discard;',
          '  vec2 uvS = vec2(vUv.x * 4.0 + vUv.y * 1.6, vUv.y * 5.5 - uTime * 0.65);',
          '  float w1 = mf(uvS);',
          '  float w2 = mf(uvS * 2.1 + vec2(w1 * 1.6, -uTime * 0.35));',
          '  float d = clamp(w1 * 0.54 + w2 * 0.46, 0.0, 1.0);',
          '  vec3 nW = normalize(vWNorm); if (!gl_FrontFacing) nW = -nW;',
          '  float ndv = clamp(abs(dot(nW, normalize(cameraPosition - vWPos))), 0.0, 1.0);',
          '  float env = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.55, vUv.y);',
          '  float nearF = smoothstep(12.0, 48.0, length(vWPos - cameraPosition));',
          '  float baseZone = 1.0 - smoothstep(0.0, 0.40, vUv.y);',
          '  vec3 col = mix(vec3(0.15, 0.06, 0.022), vec3(0.74, 0.33, 0.078), smoothstep(0.18, 0.80, d) * (0.45 + 0.55 * vUv.y));',
          '  col += vec3(1.50, 0.50, 0.06) * pow(baseZone, 1.9) * 0.48;',
          '  float a = clamp(pow(ndv, 0.52) * smoothstep(0.20, 0.68, d) * env * (1.0 + baseZone * 0.4) * nearF * 0.82 * uSpaceFade, 0.0, 0.88);',
          '  if (a < 0.008) discard;',
          '  gl_FragColor = vec4(col, a);',
          '}',
        ].join('\n'),
      });

      const miniLavaMat = new THREE.ShaderMaterial({
        uniforms: { uTime: this.uniforms.uTime },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: [
          'uniform float uTime;',
          'varying vec2 vUv;',
          'float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float nn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(hh(i),hh(i+vec2(1,0)),u.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),u.x),u.y); }',
          'void main() {',
          '  vec2 c = (vUv - 0.5) * 2.0;',
          '  float r = length(c);',
          '  float n = nn(c * 4.5 + vec2(uTime * 0.25, -uTime * 0.18));',
          '  vec3 col = mix(vec3(0.42, 0.20, 0.04), vec3(1.55, 1.08, 0.18), smoothstep(0.25, 0.78, n));',
          '  col = mix(col, vec3(2.45, 0.72, 0.08), smoothstep(0.65, 0.95, n) * (1.0 - r * 0.4));',
          '  gl_FragColor = vec4(col, 1.0);',
          '}',
        ].join('\n'),
      });

      for (let i = 0; i < this.miniDefs.length; i++) {
        const m = this.miniDefs[i];
        const geo = this._buildConeGeometry(m.x, m.z, m.r, m.h, m.cr, m.h * 0.26, m.seed, 54, 26);
        const mat = this._makeVolcanoRockMat(m.x, m.z, m.r, m.h, m.cr, m.seed);
        geo.computeBoundingSphere();
        if (geo.boundingSphere) geo.boundingSphere.radius += 12;
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = true;
        this.group.add(mesh);

        const lGeo = new THREE.CircleGeometry(m.cr * 0.78, 22);
        lGeo.rotateX(-Math.PI / 2);
        const lake = new THREE.Mesh(lGeo, miniLavaMat);
        lake.position.set(m.x, m.baseY + m.h * 0.78, m.z);
        this.group.add(lake);

        // Pluma inicia na boca (0.86*h) com raio 0.42*cr -> NUNCA atravessa a parede lateral do mini-vulcão!
        const pH = 140 + (i % 3) * 58;
        const pGeo = new THREE.CylinderGeometry(m.cr * 2.4, m.cr * 0.42, pH, 20, 14, true);
        pGeo.translate(0, pH * 0.5, 0);
        pGeo.computeBoundingSphere();
        if (pGeo.boundingSphere) pGeo.boundingSphere.radius += 65;
        const pMesh = new THREE.Mesh(pGeo, miniSmokeMat);
        pMesh.position.set(m.x, m.baseY + m.h * 0.86, m.z);
        pMesh.frustumCulled = true;
        pMesh.renderOrder = 3;
        this.group.add(pMesh);
        this.miniPlumes.push(pMesh);
      }
    }

    // Bacia de CROSTAS DE MAGMA, LAVA SOLIDIFICADA BASÁLTICA E RIOS ESPESSOS DE ENXOFRE na planície plana!
    buildMagmaCrustBasin() {
      const span = 3400;
      const segs = 116;
      const geo = new THREE.PlaneGeometry(span, span, segs, segs);
      geo.rotateX(-Math.PI / 2);
      const vp = geo.attributes.position;
      for (let i = 0; i < vp.count; i++) {
        const lx = vp.getX(i);
        const lz = vp.getZ(i);
        const wx = this.center.x - 120 + lx;
        const wz = this.center.z + 120 + lz;
        const gy = this.getBaseGroundY(wx, wz);
        vp.setXYZ(i, wx, gy + 0.24, wz);
      }
      geo.computeVertexNormals();

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        uniforms: {
          uTime: this.uniforms.uTime,
          uSunDir: this.uniforms.uSunDir,
          uRockTex: { value: this.volcRockTex },
          uBasinCenter: { value: new THREE.Vector2(this.center.x - 120, this.center.z + 120) },
          uVolcCenter: { value: new THREE.Vector2(this.center.x, this.center.z) },
        },
        vertexShader: [
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'void main() {',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  vWPos = wp.xyz;',
          '  vWNorm = normalize(mat3(modelMatrix) * normal);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform vec3 uSunDir;',
          'uniform sampler2D uRockTex;',
          'uniform vec2 uBasinCenter;',
          'uniform vec2 uVolcCenter;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'float ch(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float cn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(ch(i),ch(i+vec2(1,0)),u.x),mix(ch(i+vec2(0,1)),ch(i+vec2(1,1)),u.x),u.y); }',
          'float cfbm(vec2 p){ float v=0.0, a=0.52; for(int i=0;i<4;i++){ v+=a*cn(p); p=p*2.04+vec2(8.3,4.7); a*=0.48; } return v; }',
          'vec2 crustCell(vec2 p) {',
          '  vec2 n = floor(p); vec2 f = fract(p);',
          '  float md1 = 8.0, md2 = 8.0;',
          '  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {',
          '    vec2 g = vec2(float(x), float(y));',
          '    vec2 o = vec2(ch(n + g), ch(n + g + vec2(17.3, 9.1)));',
          '    float d = length(g + o - f);',
          '    if (d < md1) { md2 = md1; md1 = d; } else if (d < md2) { md2 = d; }',
          '  }',
          '  return vec2(md1, md2 - md1);',
          '}',
          'void main() {',
          '  // Não desenha crosta debaixo do Mar de Enxofre (y < -2.6)',
          '  if (vWPos.y < -2.6) discard;',
          '  float dVolc = length(vWPos.xz - uVolcCenter);',
          '  float dBasin = length(vWPos.xz - uBasinCenter);',
          '  float nEdge = cfbm(vWPos.xz * 0.0038);',
          '  float outerFade = 1.0 - smoothstep(1320.0, 1740.0, dBasin + (nEdge - 0.5) * 340.0);',
          '  float innerCut = smoothstep(920.0, 1100.0, dVolc);',
          '  float flowBand = cfbm(vWPos.xz * 0.008 + vec2(nEdge * 2.4, -nEdge * 1.9));',
          '  float mask = smoothstep(0.36, 0.66, flowBand) * outerFade * innerCut;',
          '  if (mask < 0.015) discard;',
          '  vec2 cUv = vWPos.xz * 0.078 + vec2(nEdge * 1.4);',
          '  vec2 cell = crustCell(cUv);',
          '  float crackLine = 1.0 - smoothstep(0.015, 0.14, cell.y);',
          '  float micro = cfbm(vWPos.xz * 0.24);',
          '  vec3 photo = texture2D(uRockTex, vWPos.xz * 0.025).rgb;',
          '  vec3 solidDark = vec3(0.08, 0.055, 0.042);',
          '  vec3 solidRust = vec3(0.34, 0.13, 0.048);',
          '  vec3 crustCol = mix(solidDark, photo * vec3(1.05, 0.82, 0.64), 0.58);',
          '  crustCol = mix(crustCol, solidRust, smoothstep(0.54, 0.88, micro) * 0.45);',
          '  vec3 nW = normalize(vWNorm);',
          '  float ndl = clamp(dot(nW, normalize(uSunDir)), 0.0, 1.0);',
          '  vec3 litCrust = crustCol * (0.28 + 1.15 * ndl);',
          '  vec3 hV = normalize(normalize(uSunDir) + normalize(cameraPosition - vWPos));',
          '  float spec = pow(max(dot(nW, hV), 0.0), 22.0) * smoothstep(0.2, 0.7, cell.y);',
          '  litCrust += vec3(0.65, 0.48, 0.24) * spec * 0.38;',
          '  float pulse = 0.72 + 0.28 * sin(uTime * 1.9 + cell.x * 11.0 + nEdge * 9.0);',
          '  vec3 crackAmber  = vec3(0.76, 0.34, 0.045);',
          '  vec3 crackSulf   = vec3(1.65, 1.15, 0.16);',
          '  vec3 crackMagma  = vec3(2.65, 0.92, 0.08);',
          '  float hotZone = smoothstep(0.45, 0.85, flowBand);',
          '  vec3 crackGlow = mix(crackAmber, crackSulf, hotZone) * pulse;',
          '  crackGlow = mix(crackGlow, crackMagma, smoothstep(0.62, 0.92, flowBand * pulse));',
          '  float openRiver = smoothstep(0.69, 0.86, flowBand) * (0.45 + 0.55 * micro);',
          '  vec3 finalCol = mix(litCrust, crackGlow, clamp(crackLine * (0.58 + 0.42 * hotZone) + openRiver * 0.78, 0.0, 1.0));',
          '  float camD = length(vWPos - cameraPosition);',
          '  finalCol = mix(finalCol, vec3(0.58, 0.38, 0.14), smoothstep(750.0, 4800.0, camD) * 0.52);',
          '  gl_FragColor = vec4(finalCol, mask * 0.94);',
          '}',
        ].join('\n'),
      });
      geo.computeBoundingSphere();
      if (geo.boundingSphere) geo.boundingSphere.radius += 35;
      const basinMesh = new THREE.Mesh(geo, mat);
      basinMesh.frustumCulled = true;
      basinMesh.renderOrder = 1;
      this.group.add(basinMesh);
    }

    // 2 GRANDES MARES / OCEANOS DE ENXOFRE FOTORREALISTAS (textura rica de enxofre + bolhas borbulhando + reação em contato com o player!)
    buildSulfurOceans() {
      const seaLevel = this.sulfurSeaLevel;
      const seaMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: true,
        uniforms: {
          uTime: this.uniforms.uTime,
          uSunDir: this.uniforms.uSunDir,
          uSeaTex: { value: this.sulfurSeaTex },
          uCliffNor: { value: this.cliffNorTex },
          uPlayerPos: this.uniforms.uPlayerPos,
          uPlayerSpeed: this.uniforms.uPlayerSpeed,
          uPlayerInWater: this.uniforms.uPlayerInWater,
          uWakeDir: this.uniforms.uWakeDir,
          uWakePts: this.uniforms.uWakePts,
        },
        vertexShader: [
          'uniform float uTime;',
          'uniform vec3 uPlayerPos;',
          'uniform float uPlayerSpeed;',
          'uniform float uPlayerInWater;',
          'attribute float aDepth;',
          'attribute float aMask;',
          'varying vec3 vWPos;',
          'varying float vDepth;',
          'varying float vMask;',
          'varying float vWaveH;',
          'void main() {',
          '  vDepth = aDepth;',
          '  vMask = aMask;',
          '  vec3 p = position;',
          '  float wFactor = smoothstep(0.12, 2.2, aDepth) * aMask;',
          '  float w1 = sin(p.x * 0.045 + uTime * 1.05 + cos(p.z * 0.032) * 1.4) * 0.22;',
          '  float w2 = cos(p.z * 0.058 - uTime * 0.85 + sin(p.x * 0.027) * 1.2) * 0.15;',
          '  float w3 = sin((p.x - p.z) * 0.105 + uTime * 1.45) * 0.08;',
          '  float wh = (w1 + w2 + w3) * wFactor;',
          '  p.y += wh;',
          '  vWaveH = wh;',
          '  vec4 wp = modelMatrix * vec4(p, 1.0);',
          '  vWPos = wp.xyz;',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform vec3 uSunDir;',
          'uniform sampler2D uSeaTex;',
          'uniform sampler2D uCliffNor;',
          'uniform vec3 uPlayerPos;',
          'uniform float uPlayerSpeed;',
          'uniform float uPlayerInWater;',
          'uniform vec2 uWakeDir;',
          'uniform vec4 uWakePts[8];',
          'varying vec3 vWPos;',
          'varying float vDepth;',
          'varying float vMask;',
          'varying float vWaveH;',
          'float sh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'vec2 sh2(vec2 p){ return vec2(sh(p), sh(p + vec2(37.2, 17.9))); }',
          'float sn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(sh(i),sh(i+vec2(1,0)),u.x),mix(sh(i+vec2(0,1)),sh(i+vec2(1,1)),u.x),u.y); }',
          'float sfbm(vec2 p){ float v=0.0, a=0.52; for(int i=0;i<4;i++){ v+=a*sn(p); p=p*2.02+vec2(5.7,9.3); a*=0.48; } return v; }',
          '// Camada procedural de bolhas sulfúricas crescendo, brilhando e estourando em anéis de espuma!',
          'vec3 sulfurBubbleLayer(vec2 wp, float scale, float speed, float t) {',
          '  vec2 g = wp * scale;',
          '  vec2 id = floor(g);',
          '  vec2 lv = fract(g) - 0.5;',
          '  vec2 rnd = sh2(id);',
          '  vec2 ctr = (rnd - 0.5) * 0.52;',
          '  float lt = fract(t * (speed * (0.65 + rnd.x * 0.70)) + rnd.y * 6.283);',
          '  float d = length(lv - ctr);',
          '  float maxR = 0.14 + rnd.x * 0.16;',
          '  float r = max(0.008, maxR * smoothstep(0.0, 0.72, lt));',
          '  float alive = (1.0 - smoothstep(0.72, 0.80, lt)) * smoothstep(0.0, 0.08, lt);',
          '  float dome = (1.0 - smoothstep(r * 0.25, r, d)) * alive;',
          '  float rim  = (1.0 - smoothstep(r * 0.86, r * 1.12, d)) * smoothstep(r * 0.55, r * 0.88, d) * alive;',
          '  float spec = (1.0 - smoothstep(0.0, max(0.006, r * 0.45), length((lv - ctr) - vec2(r * 0.28, -r * 0.28)))) * alive;',
          '  float popT = clamp((lt - 0.72) / 0.26, 0.0, 1.0);',
          '  float popR = r + popT * 0.26;',
          '  float popRing = (1.0 - smoothstep(0.0, 0.055, abs(d - popR))) * (1.0 - popT) * step(0.72, lt);',
          '  return vec3(dome, rim + popRing * 1.25, spec);',
          '}',
          'void main() {',
          '  if (vDepth < -0.18 || vMask < 0.02) discard;',
          '  vec2 driftA = vec2(uTime * 0.0055, uTime * 0.0034);',
          '  vec2 driftB = vec2(-uTime * 0.0040, uTime * 0.0048);',
          '  float macroN = sfbm(vWPos.xz * 0.011 + driftA * 2.8);',
          '  float veinN  = sfbm(vWPos.xz * 0.055 + vec2(macroN * 1.8, -macroN * 1.4) + driftB * 3.5);',
          '  float microN = sfbm(vWPos.xz * 0.22 + driftA * 9.0);',
          '  vec3 texFar  = texture2D(uSeaTex, vWPos.xz * 0.012 + driftA).rgb;',
          '  vec3 texNear = texture2D(uSeaTex, vWPos.xz * 0.068 + driftB + vec2(macroN * 0.12)).rgb;',
          '  vec3 photoWater = mix(texFar, texNear, 0.56);',
          '  // Normais onduladas vivas + marolas concêntricas em contato direto com o player!',
          '  vec3 nA = texture2D(uCliffNor, vWPos.xz * 0.032 + driftA * 7.5).xyz * 2.0 - 1.0;',
          '  vec3 nB = texture2D(uCliffNor, vWPos.xz * 0.115 + driftB * 10.0).xyz * 2.0 - 1.0;',
          '  vec2 normOff = vec2((nA.x + nB.x * 0.65) * 0.28, (nA.y + nB.y * 0.65) * 0.28);',
          '  // RASTRO REALISTA ATRÁS DO PLAYER (esteira/sulco orgânico que abre atrás do movimento e dissipa — ZERO círculos repetidos!)',
          '  float wakeFoam = 0.0;',
          '  float wakeFurrow = 0.0;',
          '  float rippleSpecBoost = 0.0;',
          '  vec2 relP = vWPos.xz - uPlayerPos.xz;',
          '  float pD = length(relP);',
          '  if (uPlayerInWater > 0.01 && pD < 2.2) {',
          '    // Leve perturbação colada na cintura/pernas submersas (sem anéis espalhando!)',
          '    float bodyCollar = (1.0 - smoothstep(0.25, 1.25, pD)) * (0.45 + 0.55 * microN) * uPlayerInWater;',
          '    wakeFoam = max(wakeFoam, bodyCollar * 0.65);',
          '    normOff += (relP / max(0.08, pD)) * bodyCollar * 0.22;',
          '  }',
          '  for (int wi = 0; wi < 8; wi++) {',
          '    vec4 wp = uWakePts[wi];',
          '    if (wp.z < 3.4) {',
          '      vec2 dW = vWPos.xz - wp.xy;',
          '      float distW = length(dW);',
          '      float life = clamp(1.0 - wp.z / 3.4, 0.0, 1.0);',
          '      float rad = mix(0.62, 2.35, 1.0 - life);',
          '      if (distW < rad * 1.45) {',
          '        float coreCut = (1.0 - smoothstep(0.0, rad * 0.72, distW)) * life * wp.w;',
          '        float edgeRidge = exp(-pow((distW - rad * 0.78) / max(0.18, rad * 0.34), 2.0)) * life * wp.w;',
          '        wakeFurrow = max(wakeFurrow, coreCut * 0.85);',
          '        wakeFoam = max(wakeFoam, edgeRidge * (0.55 + 0.45 * microN) + coreCut * 0.25 * veinN);',
          '        vec2 nDir = dW / max(0.06, distW);',
          '        normOff += nDir * edgeRidge * 0.42;',
          '        rippleSpecBoost = max(rippleSpecBoost, edgeRidge * 0.75);',
          '      }',
          '    }',
          '  }',
          '  // Bolhas sulfúricas borbulhando e estourando por toda a superfície (2 escalas)!',
          '  vec3 bubBig   = sulfurBubbleLayer(vWPos.xz + vec2(uTime * 0.08, -uTime * 0.05), 0.78, 0.42, uTime);',
          '  vec3 bubSmall = sulfurBubbleLayer(vWPos.xz + vec2(-uTime * 0.06, uTime * 0.09), 1.85, 0.68, uTime);',
          '  float bubDome = clamp(bubBig.x * 0.85 + bubSmall.x * 0.65, 0.0, 1.0);',
          '  float bubRing = clamp(bubBig.y * 0.90 + bubSmall.y * 0.75, 0.0, 1.0);',
          '  float bubSpec = clamp(bubBig.z + bubSmall.z, 0.0, 1.0);',
          '  normOff += vec2(bubDome * 0.14, -bubDome * 0.14);',
          '  vec3 nW = normalize(vec3(normOff.x, 1.0, normOff.y));',
          '  vec3 vD = normalize(cameraPosition - vWPos);',
          '  vec3 sD = normalize(uSunDir);',
          '  float fresnel = pow(1.0 - clamp(dot(nW, vD), 0.0, 1.0), 3.0);',
          '  // ÁGUA DENSA ALARANJADA ESCURA + COLÔNIAS DE MOFO DE ENXOFRE FLUTUANDO (opaca a partir de 20cm!)',
          '  float deepF = smoothstep(0.18, 2.2, vDepth);',
          '  float shoreMask = 1.0 - smoothstep(0.0, 2.4, vDepth);',
          '  float sulfurVein = smoothstep(0.38, 0.80, veinN * 0.65 + microN * 0.35);',
          '  float foamMatMask = smoothstep(0.56, 0.86, macroN * 0.6 + veinN * 0.4 + shoreMask * 0.34);',
          '  // Manchas orgânicas de mofo de enxofre esverdeado-amarelado boiando em placas na superfície!',
          '  float moldMacro = sfbm(vWPos.xz * 0.075 + vec2(uTime * 0.008, -uTime * 0.006));',
          '  float moldDetail = sfbm(vWPos.xz * 0.38 + vec2(moldMacro * 1.4, -moldMacro * 1.1));',
          '  float moldMask = smoothstep(0.57, 0.80, moldMacro * 0.66 + moldDetail * 0.34) * (1.0 - wakeFurrow * 0.78);',
          '  float moldCore = smoothstep(0.66, 0.88, moldMacro * 0.55 + moldDetail * 0.45) * moldMask;',
          '  vec3 deepOrangeDark  = vec3(0.22, 0.088, 0.018);',
          '  vec3 midOrangeSulfur = vec3(0.46, 0.20, 0.036);',
          '  vec3 shallowAmber    = vec3(0.62, 0.30, 0.062);',
          '  vec3 mutedSulfurVein = vec3(0.68, 0.38, 0.085);',
          '  vec3 thickOrangeFoam = vec3(0.76, 0.48, 0.16);',
          '  vec3 moldDarkGreen   = vec3(0.36, 0.42, 0.10);',
          '  vec3 moldSulfurSpore = vec3(0.68, 0.66, 0.19);',
          '  vec3 sinterDarkRust  = vec3(0.46, 0.18, 0.038);',
          '  vec3 sinterMudCrust  = vec3(0.58, 0.44, 0.18);',
          '  vec3 baseCol = mix(shallowAmber, deepOrangeDark, deepF);',
          '  baseCol = mix(baseCol, mix(midOrangeSulfur, photoWater * vec3(0.76, 0.42, 0.14), 0.68), 0.60);',
          '  baseCol = mix(baseCol, mutedSulfurVein, sulfurVein * (0.42 - deepF * 0.12));',
          '  baseCol = mix(baseCol, sinterDarkRust, smoothstep(0.62, 0.88, macroN * veinN * 1.45) * 0.42);',
          '  float waveFoam = smoothstep(0.14, 0.32, vWaveH) * 0.38;',
          '  baseCol = mix(baseCol, thickOrangeFoam, clamp(foamMatMask * 0.34 + waveFoam, 0.0, 0.62));',
          '  // Mofo de enxofre orgânico boiando e se afastando quando o player abre rastro!',
          '  vec3 moldCol = mix(moldDarkGreen, moldSulfurSpore, smoothstep(0.25, 0.85, moldDetail));',
          '  baseCol = mix(baseCol, moldCol, clamp(moldMask * 0.72 + moldCore * 0.28, 0.0, 0.84));',
          '  // Sulco escuro do rastro atrás do player + espuma alaranjada nas bordas da esteira!',
          '  baseCol = mix(baseCol, deepOrangeDark * 0.58, wakeFurrow * 0.65);',
          '  baseCol = mix(baseCol, vec3(0.84, 0.56, 0.20), clamp(wakeFoam * 0.82, 0.0, 0.88));',
          '  // Bolhas de lama alaranjada/enxofre borbulhando e estourando na superfície!',
          '  baseCol = mix(baseCol, vec3(0.58, 0.32, 0.08), bubDome * 0.54);',
          '  baseCol = mix(baseCol, vec3(0.82, 0.62, 0.24), clamp(bubRing * 0.65, 0.0, 0.82));',
          '  float sinterNoise = sfbm(vWPos.xz * 0.085);',
          '  float rimOrange = shoreMask * smoothstep(0.34, 0.72, sinterNoise);',
          '  float rimWhite  = shoreMask * smoothstep(0.68, 0.92, sinterNoise);',
          '  baseCol = mix(baseCol, sinterDarkRust, rimOrange * 0.58);',
          '  baseCol = mix(baseCol, sinterMudCrust, rimWhite * 0.48);',
          '  float ndl = clamp(dot(nW, sD), 0.0, 1.0);',
          '  vec3 hV = normalize(sD + vD);',
          '  float spec = pow(max(dot(nW, hV), 0.0), 46.0) * (0.58 - moldMask * 0.38 - foamMatMask * 0.28 + rippleSpecBoost * 0.72);',
          '  vec3 skyRefl = vec3(0.62, 0.34, 0.12);',
          '  vec3 col = baseCol * (0.40 + 0.78 * ndl);',
          '  col = mix(col, skyRefl, fresnel * (0.36 - moldMask * 0.22));',
          '  col += vec3(1.22, 0.82, 0.34) * (spec * 0.80 + bubSpec * 0.50);',
          '  float camD = length(vWPos - cameraPosition);',
          '  col = mix(col, vec3(0.52, 0.26, 0.09), smoothstep(700.0, 5200.0, camD) * 0.48);',
          '  // 100% OPACO a partir de 20cm de profundidade -> oculta por completo as pernas/quadril/metade do corpo dentro da lama!',
          '  float alpha = clamp(smoothstep(-0.08, 0.20, vDepth) * smoothstep(0.02, 0.16, vMask), 0.0, 1.0);',
          '  if (alpha < 0.01) discard;',
          '  gl_FragColor = vec4(col, alpha);',
          '}',
        ].join('\n'),
      });

      // Ilhotas minerais incrustadas emergindo do Mar de Enxofre (igual às rochas na foto de referência!)
      const isletGeo = new THREE.DodecahedronGeometry(1.0, 2);
      const isPos = isletGeo.attributes.position;
      for (let i = 0; i < isPos.count; i++) {
        const vx = isPos.getX(i), vy = isPos.getY(i), vz = isPos.getZ(i);
        const n = 0.78 + 0.36 * noise2(vx * 3.1 + 1.4, vz * 3.1 - 2.2);
        isPos.setXYZ(i, vx * n, vy * (vy > 0 ? 0.52 : 0.9) * n, vz * n);
      }
      isletGeo.computeVertexNormals();
      const isletMat = new THREE.MeshStandardMaterial({
        map: this.sulfurSeaTex,
        normalMap: this.cliffNorTex,
        normalScale: new THREE.Vector2(1.4, 1.4),
        roughness: 0.78,
        metalness: 0.06,
        color: new THREE.Color(0xe6c88a),
      });

      for (let sIdx = 0; sIdx < this.seaDefs.length; sIdx++) {
        const s = this.seaDefs[sIdx];
        const w = s.rx * 2.55;
        const d = s.rz * 2.55;
        const segs = 92;
        const geo = new THREE.PlaneGeometry(w, d, segs, segs);
        geo.rotateX(-Math.PI / 2);
        const vp = geo.attributes.position;
        const depths = new Float32Array(vp.count);
        const masks = new Float32Array(vp.count);
        for (let i = 0; i < vp.count; i++) {
          const wx = s.x + vp.getX(i);
          const wz = s.z + vp.getZ(i);
          const gy = this.getBaseGroundY(wx, wz);
          const rn = this._evalSeaNormalizedDist(s, wx, wz);
          masks[i] = 1.0 - THREE.MathUtils.smoothstep(rn, 0.96, 1.12);
          depths[i] = seaLevel - gy;
          vp.setXYZ(i, wx, seaLevel, wz);
        }
        geo.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));
        geo.setAttribute('aMask', new THREE.BufferAttribute(masks, 1));
        geo.computeBoundingSphere();
        if (geo.boundingSphere) geo.boundingSphere.radius += 25;
        const seaMesh = new THREE.Mesh(geo, seaMat);
        seaMesh.frustumCulled = true;
        seaMesh.renderOrder = 2;
        this.group.add(seaMesh);

        // 10 ilhotas incrustadas de minerais/espuma perto das margens de cada mar de enxofre (todas com colisão real!)
        if (!this.seaIslets) this.seaIslets = [];
        for (let k = 0; k < 10; k++) {
          const ang = (k / 10) * Math.PI * 2 + sIdx * 0.9;
          const rFrac = 0.62 + (k % 3) * 0.14;
          const ix = s.x + Math.cos(ang) * s.rx * rFrac;
          const iz = s.z + Math.sin(ang) * s.rz * rFrac;
          const isl = new THREE.Mesh(isletGeo, isletMat);
          const sx = 12 + (k % 4) * 7;
          const sy = 5.5 + (k % 3) * 3.5;
          const sz = 10 + ((k + 2) % 4) * 6;
          const ry = ang * 1.7;
          isl.position.set(ix, seaLevel - 1.2, iz);
          isl.scale.set(sx, sy, sz);
          isl.rotation.y = ry;
          isl.receiveShadow = true;
          this.group.add(isl);
          this.seaIslets.push({
            x: ix, z: iz,
            baseY: seaLevel - 2.0,
            topY: seaLevel - 1.2 + sy * 0.85,
            r: Math.max(sx, sz) * 0.84,
            rx: sx * 0.88,
            rz: sz * 0.88,
            ry,
          });
        }
      }
    }

    // 3 RIOS SINUOSOS DE ENXOFRE (áreas abertas + vale fechado) 100% ESCAVADOS NO TERRENO (ZERO água flutuando!)
    buildSulfurRivers() {
      const riverY = this.sulfurSeaLevel;
      const riverMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: true,
        uniforms: {
          uTime: this.uniforms.uTime,
          uSunDir: this.uniforms.uSunDir,
          uSeaTex: { value: this.sulfurSeaTex },
          uCliffNor: { value: this.cliffNorTex },
          uPlayerPos: this.uniforms.uPlayerPos,
          uPlayerSpeed: this.uniforms.uPlayerSpeed,
          uPlayerInWater: this.uniforms.uPlayerInWater,
          uWakeDir: this.uniforms.uWakeDir,
          uWakePts: this.uniforms.uWakePts,
        },
        vertexShader: [
          'uniform float uTime;',
          'uniform vec3 uPlayerPos;',
          'uniform float uPlayerSpeed;',
          'uniform float uPlayerInWater;',
          'attribute float aDepth;',
          'attribute float aEdge;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'varying float vDepth;',
          'varying float vEdge;',
          'void main() {',
          '  vUv = uv;',
          '  vDepth = aDepth;',
          '  vEdge = aEdge;',
          '  vec3 p = position;',
          '  float ripple = sin(uv.y * 55.0 - uTime * 2.4 + uv.x * 8.0) * 0.11 * smoothstep(0.0, 0.35, aEdge) * smoothstep(0.05, 1.2, aDepth);',
          '  p.y += ripple;',
          '  vec4 wp = modelMatrix * vec4(p, 1.0);',
          '  vWPos = wp.xyz;',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform vec3 uSunDir;',
          'uniform sampler2D uSeaTex;',
          'uniform sampler2D uCliffNor;',
          'uniform vec3 uPlayerPos;',
          'uniform float uPlayerSpeed;',
          'uniform float uPlayerInWater;',
          'uniform vec2 uWakeDir;',
          'uniform vec4 uWakePts[8];',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'varying float vDepth;',
          'varying float vEdge;',
          'float rh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'vec2 rh2(vec2 p){ return vec2(rh(p), rh(p + vec2(37.2, 17.9))); }',
          'vec3 riverBubbles(vec2 wp, float sc, float t) {',
          '  vec2 g = wp * sc; vec2 id = floor(g); vec2 lv = fract(g) - 0.5; vec2 rnd = rh2(id);',
          '  vec2 ctr = (rnd - 0.5) * 0.5; float lt = fract(t * (0.45 + rnd.x * 0.45) + rnd.y * 6.28);',
          '  float d = length(lv - ctr); float r = max(0.008, (0.14 + rnd.x * 0.15) * smoothstep(0.0, 0.72, lt));',
          '  float al = (1.0 - smoothstep(0.72, 0.80, lt)) * smoothstep(0.0, 0.08, lt);',
          '  float popT = clamp((lt - 0.72) / 0.26, 0.0, 1.0);',
          '  float ring = (1.0 - smoothstep(0.0, 0.055, abs(d - (r + popT * 0.25)))) * (1.0 - popT) * step(0.72, lt);',
          '  float dome = (1.0 - smoothstep(r * 0.25, r, d)) * al;',
          '  float sp = (1.0 - smoothstep(0.0, max(0.006, r * 0.45), length((lv - ctr) - vec2(r * 0.26, -r * 0.26)))) * al;',
          '  return vec3(dome, ring, sp);',
          '}',
          'void main() {',
          '  if (vDepth < -0.10 || vEdge < 0.02) discard;',
          '  vec2 flowA = vec2(vUv.x * 2.4, vUv.y * 14.0 - uTime * 0.24);',
          '  vec2 flowB = vec2(vUv.x * 5.2 + 0.3, vUv.y * 30.0 - uTime * 0.38);',
          '  vec3 tA = texture2D(uSeaTex, flowA).rgb;',
          '  vec3 tB = texture2D(uSeaTex, flowB).rgb;',
          '  vec3 photo = mix(tA, tB, 0.50);',
          '  vec3 nA = texture2D(uCliffNor, flowB * 0.70).xyz * 2.0 - 1.0;',
          '  vec2 normOff = vec2(nA.x * 0.28, nA.y * 0.28);',
          '  float wakeFoam = 0.0;',
          '  float wakeFurrow = 0.0;',
          '  for (int wi = 0; wi < 8; wi++) {',
          '    vec4 wp = uWakePts[wi];',
          '    if (wp.z < 3.4) {',
          '      vec2 dW = vWPos.xz - wp.xy;',
          '      float distW = length(dW);',
          '      float life = clamp(1.0 - wp.z / 3.4, 0.0, 1.0);',
          '      float rad = mix(0.60, 2.25, 1.0 - life);',
          '      if (distW < rad * 1.45) {',
          '        float coreCut = (1.0 - smoothstep(0.0, rad * 0.72, distW)) * life * wp.w;',
          '        float edgeRidge = exp(-pow((distW - rad * 0.78) / max(0.18, rad * 0.34), 2.0)) * life * wp.w;',
          '        wakeFurrow = max(wakeFurrow, coreCut * 0.80);',
          '        wakeFoam = max(wakeFoam, edgeRidge * 0.75 + coreCut * 0.25);',
          '        normOff += (dW / max(0.06, distW)) * edgeRidge * 0.40;',
          '      }',
          '    }',
          '  }',
          '  vec3 bub = riverBubbles(vWPos.xz + vec2(0.0, -uTime * 0.45), 1.15, uTime);',
          '  vec3 nW = normalize(vec3(normOff.x, 1.0, normOff.y));',
          '  vec3 vD = normalize(cameraPosition - vWPos);',
          '  vec3 sD = normalize(uSunDir);',
          '  float fresnel = pow(1.0 - clamp(dot(nW, vD), 0.0, 1.0), 3.0);',
          '  float deepR = smoothstep(0.18, 1.65, vDepth);',
          '  float bankFoam = (1.0 - smoothstep(0.05, 0.38, vEdge)) + (1.0 - smoothstep(0.0, 1.10, vDepth)) * 0.56;',
          '  float rMold = smoothstep(0.58, 0.84, rh(floor(vWPos.xz * 0.25)) * 0.35 + photo.g * 0.75) * (1.0 - wakeFurrow * 0.75);',
          '  vec3 mudBase = mix(vec3(0.60, 0.28, 0.058), vec3(0.22, 0.09, 0.019), deepR);',
          '  vec3 col = mix(mudBase, photo * vec3(0.76, 0.42, 0.14), 0.58);',
          '  col = mix(col, vec3(0.52, 0.54, 0.15), rMold * 0.52);',
          '  col = mix(col, vec3(0.14, 0.055, 0.012), wakeFurrow * 0.62);',
          '  col = mix(col, vec3(0.84, 0.56, 0.20), clamp(bankFoam * 0.42 + bub.y * 0.62 + wakeFoam * 0.80, 0.0, 0.85));',
          '  col = mix(col, vec3(0.58, 0.32, 0.08), bub.x * 0.48);',
          '  float ndl = clamp(dot(nW, sD), 0.0, 1.0);',
          '  vec3 hV = normalize(sD + vD);',
          '  float spec = pow(max(dot(nW, hV), 0.0), 48.0) * (0.58 - clamp(bankFoam, 0.0, 0.42));',
          '  col = col * (0.40 + 0.76 * ndl);',
          '  col = mix(col, vec3(0.62, 0.34, 0.12), fresnel * 0.34);',
          '  col += vec3(1.22, 0.82, 0.34) * (spec * 0.80 + bub.z * 0.50);',
          '  float alpha = clamp(smoothstep(-0.06, 0.20, vDepth) * smoothstep(0.0, 0.18, vEdge), 0.0, 1.0);',
          '  if (alpha < 0.01) discard;',
          '  gl_FragColor = vec4(col, alpha);',
          '}',
        ].join('\n'),
      });

      const buildRibbon = (stepsLen, stepsWid, evalPoint) => {
        const verts = [];
        const uvs = [];
        const depths = [];
        const edges = [];
        const indices = [];
        const stride = stepsWid + 1;
        for (let i = 0; i <= stepsLen; i++) {
          const t = i / stepsLen;
          const pt = evalPoint(t);
          const ptNext = evalPoint(Math.min(1, t + 0.005));
          const ptPrev = evalPoint(Math.max(0, t - 0.005));
          let tx = ptNext.x - ptPrev.x, tz = ptNext.z - ptPrev.z;
          const tl = Math.hypot(tx, tz) || 1;
          tx /= tl; tz /= tl;
          // Perpendicular no plano XZ
          const nx = -tz, nz = tx;
          const endMask = pt.endMask !== undefined ? pt.endMask : 1.0;
          for (let j = 0; j <= stepsWid; j++) {
            const u = j / stepsWid; // 0..1 across width
            const side = (u - 0.5) * 2.0; // -1..+1
            const wx = pt.x + nx * side * pt.hw * 1.18;
            const wz = pt.z + nz * side * pt.hw * 1.18;
            const gy = this.getBaseGroundY(wx, wz);
            verts.push(wx, riverY, wz);
            uvs.push(u, t);
            depths.push(riverY - gy);
            const acrossEdge = 1.0 - THREE.MathUtils.smoothstep(Math.abs(side), 0.70, 1.0);
            edges.push(acrossEdge * endMask);
          }
        }
        for (let i = 0; i < stepsLen; i++) {
          for (let j = 0; j < stepsWid; j++) {
            const a = i * stride + j;
            const b = a + 1;
            const c = (i + 1) * stride + j;
            const d = c + 1;
            indices.push(a, c, b, b, c, d);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setAttribute('aDepth', new THREE.Float32BufferAttribute(depths, 1));
        geo.setAttribute('aEdge', new THREE.Float32BufferAttribute(edges, 1));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        geo.computeBoundingSphere();
        if (geo.boundingSphere) geo.boundingSphere.radius += 25;
        const mesh = new THREE.Mesh(geo, riverMat);
        mesh.frustumCulled = true;
        mesh.renderOrder = 2;
        this.group.add(mesh);
      };

      // Rio 1: Área Aberta Leste -> Mar de Enxofre Leste-Sul
      buildRibbon(72, 12, (t) => {
        const x = 250.0 + t * 710.0;
        const cz = 120.0 + t * 400.0 + Math.sin(t * Math.PI * 2.4) * 58.0 + Math.cos(t * Math.PI * 4.5) * 18.0;
        const hw = 22.0 + t * 18.0 + Math.sin(t * 9.0) * 4.0;
        const endMask = THREE.MathUtils.smoothstep(t, 0.0, 0.09);
        return { x, z: cz, hw, endMask };
      });

      // Rio 2: Área Aberta Sudoeste -> Mar de Enxofre Sudoeste
      buildRibbon(68, 12, (t) => {
        const x = -225.0 - t * 590.0;
        const cz = 190.0 + t * 290.0 + Math.sin(t * Math.PI * 2.1 + 0.8) * 48.0;
        const hw = 20.0 + t * 16.0 + Math.cos(t * 8.0) * 3.5;
        const endMask = THREE.MathUtils.smoothstep(t, 0.0, 0.09);
        return { x, z: cz, hw, endMask };
      });

      // Rio 3: Vale Fechado / Garganta Noroeste
      buildRibbon(56, 12, (t) => {
        const z = -135.0 - t * 370.0;
        const cx = -540.0 + t * 270.0 + Math.sin(t * Math.PI * 2.2 - 0.5) * 42.0;
        const hw = 18.0 + Math.sin(t * Math.PI) * 9.0;
        const endMask = THREE.MathUtils.smoothstep(t, 0.0, 0.12) * (1.0 - THREE.MathUtils.smoothstep(t, 0.88, 1.0));
        return { x: cx, z, hw, endMask };
      });
    }

    // BOLHAS 3D VISCOSAS ESTRITAMENTE DENTRO DOS MARES REAIS DE LAMA/ENXOFRE (ZERO poças ou bolhas flutuando em cânions ou rochas!)
    buildSulfurBubblesAndFoam() {
      const totalBubbles = 260;
      const bGeo = new THREE.SphereGeometry(1.0, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.64);
      const bMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(0x824214),
        emissive: new THREE.Color(0x281003),
        emissiveIntensity: 0.30,
        roughness: 0.24,
        metalness: 0.08,
        transparent: true,
        opacity: 0.96,
      });
      this.bubbleInst = new THREE.InstancedMesh(bGeo, bMat, totalBubbles);
      this.bubbleInst.frustumCulled = false;
      this.bubbleInst.renderOrder = 3;
      this.group.add(this.bubbleInst);
      this._bDummy = new THREE.Object3D();

      // Gera bolhas SOMENTE onde existe lâmina real de água funda (getBaseGroundY < sulfurSeaLevel - 0.35 -> NUNCA em parede ou solo seco!)
      let placed = 0;
      let attempt = 0;
      while (placed < totalBubbles && attempt < totalBubbles * 12) {
        attempt++;
        const sea = this.seaDefs[attempt % this.seaDefs.length];
        const ang = hash2(attempt * 3.7, 5.1) * Math.PI * 2;
        const rad = Math.sqrt(hash2(attempt * 6.1, 2.3)) * 0.84;
        const bx = sea.x + Math.cos(ang) * sea.rx * rad;
        const bz = sea.z + Math.sin(ang) * sea.rz * rad;
        const bedY = this.getBaseGroundY(bx, bz);
        if (bedY > this.sulfurSeaLevel - 0.35) continue;
        // Confere também os 4 lados ao redor para não encostar em encostas/paredes de rocha!
        if (this.getBaseGroundY(bx + 3.0, bz) > this.sulfurSeaLevel - 0.15) continue;
        if (this.getBaseGroundY(bx - 3.0, bz) > this.sulfurSeaLevel - 0.15) continue;
        if (this.getBaseGroundY(bx, bz + 3.0) > this.sulfurSeaLevel - 0.15) continue;
        if (this.getBaseGroundY(bx, bz - 3.0) > this.sulfurSeaLevel - 0.15) continue;
        this.bubbleMeta.push({
          x: bx,
          y: this.sulfurSeaLevel + 0.01,
          z: bz,
          maxR: 0.22 + hash2(attempt * 8.3, 4.1) * 0.48,
          phase: hash2(attempt * 5.7, 9.2),
          speed: 0.28 + hash2(attempt * 3.3, 4.8) * 0.40,
        });
        placed++;
      }
      // Oculta eventuais instâncias sobressalentes longe do mapa
      this._bDummy.scale.set(0.0001, 0.0001, 0.0001);
      this._bDummy.position.set(0, -9999, 0);
      this._bDummy.updateMatrix();
      for (let i = placed; i < totalBubbles; i++) {
        this.bubbleInst.setMatrixAt(i, this._bDummy.matrix);
      }
      this.bubbleInst.instanceMatrix.needsUpdate = true;
    }

    // Brasas e cinzas incandescentes subindo do vulcão colossal!
    buildEruptionEmbers() {
      const count = 200;
      const pos = new Float32Array(count * 3);
      const col = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * this.calderaR * 0.82;
        const h = Math.random() * 680;
        pos[i * 3]     = this.center.x + Math.cos(a) * r;
        pos[i * 3 + 1] = this.baseY + this.megaHeight - 25 + h;
        pos[i * 3 + 2] = this.center.z + Math.sin(a) * r;
        const hot = Math.random();
        col[i * 3]     = 1.0;
        col[i * 3 + 1] = 0.42 + hot * 0.52;
        col[i * 3 + 2] = 0.06 + hot * 0.14;
        this.emberData.push({
          a, r, h,
          vy: 34 + Math.random() * 52,
          sw: (Math.random() - 0.5) * 1.2,
          maxH: 480 + Math.random() * 440,
        });
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mat = new THREE.PointsMaterial({
        size: 5.5,
        vertexColors: true,
        transparent: true,
        opacity: 0.86,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(this.center.x - 100, this.baseY + this.megaHeight + 420, this.center.z + 75), 980);
      this.emberPoints = new THREE.Points(geo, mat);
      this.emberPoints.frustumCulled = true;
      this.emberPoints.renderOrder = 5;
      this.group.add(this.emberPoints);
    }

    setSpaceFade(spB) {
      const s = spB || 0;
      const fade = 1.0 - THREE.MathUtils.smoothstep(s, 0.14, 0.46);
      this.uniforms.uSpaceFade.value = fade;
      if (this.group) this.group.visible = s < 0.48;
      if (this.emberPoints) this.emberPoints.visible = fade > 0.02;
    }

    update(dt, elapsed, playerPos, playerVel) {
      this.uniforms.uTime.value = elapsed;
      if (this.calderaLight) {
        this.calderaLight.intensity = 6.2 + Math.sin(elapsed * 3.4) * 1.5 + Math.cos(elapsed * 7.1) * 0.9;
      }

      // 0) INTERAÇÃO EM TEMPO REAL DA LAMA SULFÚRICA COM O PLAYER / CAVALO (marolas pesadas e esteira sem gotas!)
      if (playerPos) {
        const wDepth = this.getSulfurWaterDepth(playerPos.x, playerPos.z);
        const nearSurface = wDepth > 0.04 && playerPos.y <= this.sulfurSeaLevel + 2.4;
        const spdXZ = playerVel ? Math.hypot(playerVel.x || 0, playerVel.z || 0) : 0;
        const targetInW = nearSurface ? 1.0 : 0.0;
        this.uniforms.uPlayerInWater.value = THREE.MathUtils.lerp(
          this.uniforms.uPlayerInWater.value,
          targetInW,
          1 - Math.exp(-(nearSurface ? 10.0 : 3.2) * dt)
        );
        if (nearSurface && !this._wasInWater) {
          this.uniforms.uPlayerPos.value.copy(playerPos);
        }
        if (nearSurface || this.uniforms.uPlayerInWater.value > 0.02) {
          this.uniforms.uPlayerPos.value.lerp(playerPos, 1 - Math.exp(-16.0 * dt));
          this.uniforms.uPlayerSpeed.value = THREE.MathUtils.lerp(this.uniforms.uPlayerSpeed.value, spdXZ, 1 - Math.exp(-8.0 * dt));
          if (spdXZ > 0.35 && playerVel) {
            const invS = 1.0 / spdXZ;
            if (!this._tmpWake) this._tmpWake = new THREE.Vector2();
            this._tmpWake.set(playerVel.x * invS, playerVel.z * invS);
            this.uniforms.uWakeDir.value.lerp(this._tmpWake, 1 - Math.exp(-7.0 * dt));
            if (this.uniforms.uWakeDir.value.lengthSq() > 0.001) this.uniforms.uWakeDir.value.normalize();
          }
        }
        // Envelhece os 8 pontos do rastro atrás do player e grava novos pontos ao andar na água (sulco contínuo sem círculos!)
        const wPts = this.uniforms.uWakePts.value;
        for (let i = 0; i < wPts.length; i++) {
          if (wPts[i].z < 10.0) wPts[i].z += dt;
        }
        if (nearSurface && spdXZ > 0.35) {
          this._wakeDropTimer = (this._wakeDropTimer || 0) - dt;
          const lastPt = this._lastWakePos;
          const movedD = lastPt ? Math.hypot(playerPos.x - lastPt.x, playerPos.z - lastPt.z) : 99;
          if (this._wakeDropTimer <= 0 || movedD > 0.85) {
            this._wakeDropTimer = 0.14;
            this._wakeHead = ((this._wakeHead || 0) + 1) % wPts.length;
            wPts[this._wakeHead].set(playerPos.x, playerPos.z, 0.0, THREE.MathUtils.clamp(0.55 + spdXZ * 0.14, 0.55, 1.35));
            if (!this._lastWakePos) this._lastWakePos = new THREE.Vector2();
            this._lastWakePos.set(playerPos.x, playerPos.z);
          }
        }
        this._wasInWater = nearSurface;
      }

      // 1) Atualiza os 14 bulbos piroclásticos 3D subindo continuamente da boca da cratera!
      if (this.pyroPuffs.length > 0) {
        const baseMouthY = this.baseY + this.megaHeight - 10;
        for (let i = 0; i < this.pyroPuffs.length; i++) {
          const pf = this.pyroPuffs[i];
          const u = (pf.phase + elapsed * 0.055) % 1.0;
          const rise = u * 640.0;
          const curve = Math.pow(u, 1.75);
          const spreadR = THREE.MathUtils.lerp(this.calderaR * 0.34, 240.0, u) * pf.radMul;
          const a = pf.ang + elapsed * 0.14;
          pf.mesh.position.set(
            this.center.x + Math.cos(a) * spreadR - 260.0 * curve,
            baseMouthY + rise,
            this.center.z + Math.sin(a) * spreadR + 185.0 * curve
          );
          const grow = THREE.MathUtils.smoothstep(u, 0.0, 0.12) * (1.0 - THREE.MathUtils.smoothstep(u, 0.78, 1.0));
          const sc = pf.sizeBase * (0.65 + u * 1.75) * Math.max(0.001, grow);
          pf.mesh.scale.set(sc * 1.15, sc * 0.95, sc);
          pf.mesh.rotation.set(u * 1.4, a, u * 0.8);
        }
      }

      // 2) Atualiza as bolhas 3D apenas quando o player está próximo e baixo sobre os mares de enxofre (oculta em voo alto -> economia direta de CPU/GPU!)
      this._vFrame = ((this._vFrame || 0) + 1) & 255;
      const distVolc = playerPos ? Math.hypot(playerPos.x - this.center.x, playerPos.z - this.center.z) : 0;
      const lowAltSea = !playerPos || (playerPos.y - this.sulfurSeaLevel) < 52.0;
      const nearSea = lowAltSea && (!playerPos || this.uniforms.uPlayerInWater.value > 0.02 ||
        Math.hypot(playerPos.x - 1380, playerPos.z - 680) < 620 ||
        Math.hypot(playerPos.x + 1180, playerPos.z - 560) < 560);
      if (this.bubbleInst) this.bubbleInst.visible = Boolean(nearSea && this.uniforms.uSpaceFade.value > 0.05);
      if (this.bubbleInst && this.bubbleInst.visible && this.bubbleMeta.length > 0 && (this.uniforms.uPlayerInWater.value > 0.02 || (this._vFrame & 1) === 0)) {
        const d = this._bDummy;
        for (let i = 0; i < this.bubbleMeta.length; i++) {
          const b = this.bubbleMeta[i];
          const u = (b.phase + elapsed * b.speed) % 1.0;
          if (u < 0.76) {
            const grow = Math.pow(u / 0.76, 0.65);
            const wobble = u > 0.56 ? (1.0 + Math.sin(elapsed * 28.0 + i) * 0.08 * ((u - 0.56) / 0.20)) : 1.0;
            const r = b.maxR * grow;
            d.position.set(b.x, b.y + 0.04, b.z);
            d.scale.set(r * wobble, r * (0.85 + grow * 0.32) / wobble, r * wobble);
          } else if (u < 0.84) {
            const pop = (u - 0.76) / 0.08;
            const r = b.maxR * (1.0 + pop * 0.35);
            d.position.set(b.x, b.y + 0.02, b.z);
            d.scale.set(r, Math.max(0.01, b.maxR * 0.45 * (1.0 - pop)), r);
          } else {
            d.position.set(b.x, b.y - 5.0, b.z);
            d.scale.set(0.001, 0.001, 0.001);
          }
          d.updateMatrix();
          this.bubbleInst.setMatrixAt(i, d.matrix);
        }
        this.bubbleInst.instanceMatrix.needsUpdate = true;
      }

      // 3) Atualiza brasas subindo da cratera (pula quando muito longe do vulcão!)
      if (this.emberPoints && this.emberPoints.visible && distVolc < 2600) {
        const pos = this.emberPoints.geometry.attributes.position;
        for (let i = 0; i < this.emberData.length; i++) {
          const e = this.emberData[i];
          e.h += e.vy * dt;
          if (e.h > e.maxH) {
            e.h = 0;
            e.r = Math.random() * this.calderaR * 0.78;
            e.a = Math.random() * Math.PI * 2;
          }
          const frac = e.h / e.maxH;
          const spread = e.r + frac * 195.0;
          const driftX = -240.0 * Math.pow(frac, 1.6);
          const driftZ =  170.0 * Math.pow(frac, 1.6);
          const ang = e.a + elapsed * 0.35 * e.sw;
          pos.setXYZ(
            i,
            this.center.x + Math.cos(ang) * spread + driftX,
            this.baseY + this.megaHeight - 25 + e.h,
            this.center.z + Math.sin(ang) * spread + driftZ
          );
        }
        pos.needsUpdate = true;
      }
    }

    // Colisão física contra as ilhotas rochosas emergindo dos Mares de Enxofre (evita atravessar rochas na água!)
    resolveIsletCollision(pos) {
      if (!this.seaIslets || !this.seaIslets.length || !pos) return;
      for (let i = 0; i < this.seaIslets.length; i++) {
        const is = this.seaIslets[i];
        if (pos.y > is.topY - 0.15 || pos.y + 1.8 < is.baseY) continue;
        const dx = pos.x - is.x;
        const dz = pos.z - is.z;
        const bound = is.r + 1.5;
        if (dx * dx + dz * dz > bound * bound) continue;
        const c = Math.cos(-is.ry), s = Math.sin(-is.ry);
        const lx = dx * c - dz * s;
        const lz = dx * s + dz * c;
        const rx = is.rx + 0.55;
        const rz = is.rz + 0.55;
        const u = (lx * lx) / (rx * rx) + (lz * lz) / (rz * rz);
        if (u < 1.0 && u > 1e-6) {
          const inv = 1.0 / Math.sqrt(u);
          const nx = lx * inv;
          const nz = lz * inv;
          const cw = Math.cos(is.ry), sw = Math.sin(is.ry);
          pos.x = is.x + (nx * cw - nz * sw);
          pos.z = is.z + (nx * sw + nz * cw);
        }
      }
    }
  }

  window.IoVolcanoSystem = IoVolcanoSystem;
})();
