(function () {
  'use strict';

  // =========================================================================
  // SUPER ZOOM CINEMATOGRÁFICO EM DIREÇÃO AO SOL -> VIAGEM WARP -> TERRA 4K & LUA ESCURA (v67)
  // - Fase 1: Mira no Sol (grande e brilhante) e inicia recuo acelerado
  // - Fase 2: Hiper-velocidade espacial com 680 trilhas de estrelas nas laterais (centro limpo!),
  //           nebulosas azul/violeta/roxo, Sol diminuindo progressivamente de tamanho
  // - Fase 3: Desaceleração fluida em câmera lenta revelando a composição final monumental:
  //           Sol distante à esquerda + Terra 4K girando (continentes, oceanos especulares, nuvens 3D com sombra,
  //           luzes urbanas noturnas, atmosfera azul fina) + Lua realista cinza-escuro cheia de crateras!
  // =========================================================================
  class SolarZoomCinematic {
    constructor(scene, sunDir) {
      this.scene = scene;
      this.sunDir = (sunDir ? sunDir.clone() : new THREE.Vector3(-0.36, 0.24, -0.90)).normalize();

      this.group = new THREE.Group();
      this.group.name = 'SolarZoomCinematicSystem';
      this.group.visible = false;
      this.scene.add(this.group);

      this.active = false;
      this.returning = false;
      this.elapsed = 0;
      this.travelDuration = 8.6; // 0..8.6s viagem completa -> 8.6s+ câmera lenta contínua!
      this.returnDuration = 1.65;
      this.returnElapsed = 0;

      this.spaceBlend = 0;     // 0 = espaço original / 1 = espaço profundo azul-violeta do zoom
      this.warpSpeed = 0;      // 0..1 intensidade de velocidade warp (trilhas + blur periférico)
      this.sunScale = 1.0;     // >1.5 grande no início -> 0.44 pequeno e distante no final!
      this.hideHero = false;
      this.camLookOffsetYaw = 0;
      this.camLookOffsetPitch = 0;

      // Eixo da câmera olhando para o Sol (base ortonormal estável)
      this.axisFwd = this.sunDir.clone().normalize();
      const refUp = Math.abs(this.axisFwd.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      this.axisRight = new THREE.Vector3().crossVectors(this.axisFwd, refUp).normalize();
      this.axisUp = new THREE.Vector3().crossVectors(this.axisRight, this.axisFwd).normalize();

      this.built = false;
      this.building = false;
    }

    // Carrega Terra 4K / Lua 4K / Warp Tunnel apenas SOB DEMANDA quando o usuário realmente acionar Solar Zoom!
    ensureBuilt() {
      if (this.built || this.building) return;
      this.building = true;
      this.buildEarthAndMoon();
      this.buildStarWarpTunnel();
      this.built = true;
      this.building = false;
    }

    buildEarthAndMoon() {
      const loader = new THREE.TextureLoader();

      const earthDayTex = loader.load('textures/earth_day_4k.jpg?v=124');
      earthDayTex.wrapS = THREE.RepeatWrapping;
      earthDayTex.wrapT = THREE.ClampToEdgeWrapping;
      earthDayTex.generateMipmaps = true;
      earthDayTex.minFilter = THREE.LinearMipmapLinearFilter;
      earthDayTex.magFilter = THREE.LinearFilter;
      earthDayTex.anisotropy = 16;
      if ('encoding' in earthDayTex && THREE.sRGBEncoding) earthDayTex.encoding = THREE.sRGBEncoding;

      const earthAuxTex = loader.load('textures/earth_aux_2k.png?v=124');
      earthAuxTex.wrapS = THREE.RepeatWrapping;
      earthAuxTex.wrapT = THREE.ClampToEdgeWrapping;
      earthAuxTex.generateMipmaps = true;
      earthAuxTex.minFilter = THREE.LinearMipmapLinearFilter;
      earthAuxTex.magFilter = THREE.LinearFilter;
      earthAuxTex.anisotropy = 8;

      const earthCloudsTex = loader.load('textures/earth_clouds_2k.jpg?v=124');
      earthCloudsTex.wrapS = THREE.RepeatWrapping;
      earthCloudsTex.wrapT = THREE.ClampToEdgeWrapping;
      earthCloudsTex.generateMipmaps = true;
      earthCloudsTex.minFilter = THREE.LinearMipmapLinearFilter;
      earthCloudsTex.magFilter = THREE.LinearFilter;
      earthCloudsTex.anisotropy = 16;

      const moonTex = loader.load('textures/moon_4k.jpg?v=69');
      moonTex.wrapS = THREE.RepeatWrapping;
      moonTex.wrapT = THREE.ClampToEdgeWrapping;
      moonTex.generateMipmaps = true;
      moonTex.minFilter = THREE.LinearMipmapLinearFilter;
      moonTex.magFilter = THREE.LinearFilter;
      moonTex.anisotropy = 16;
      if ('encoding' in moonTex && THREE.sRGBEncoding) moonTex.encoding = THREE.sRGBEncoding;

      this.earthUniforms = {
        tEarthDay: { value: earthDayTex },
        tEarthAux: { value: earthAuxTex },
        tEarthClouds: { value: earthCloudsTex },
        uSunDir: { value: this.sunDir.clone() },
        uTime: { value: 0 },
        uAlpha: { value: 0 },
      };

      this.earthGroup = new THREE.Group();
      this.earthGroup.name = 'Earth4KSystem';
      this.group.add(this.earthGroup);

      // 1) SUPERFÍCIE DA TERRA 4K: continentes detalhados, oceanos profundos especulares, sombra das nuvens & luzes urbanas noturnas!
      const earthRad = 1480;
      const earthGeo = new THREE.SphereGeometry(earthRad, 64, 48);
      const earthMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: true,
        fog: false,
        uniforms: this.earthUniforms,
        vertexShader: [
          'varying vec2 vUv;',
          'varying vec3 vNormW;',
          'varying vec3 vPosW;',
          'varying vec3 vLocalDir;',
          'void main() {',
          '  vUv = uv;',
          '  vLocalDir = normalize(position);',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  vPosW = wp.xyz;',
          '  vNormW = normalize(mat3(modelMatrix) * normal);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform sampler2D tEarthDay;',
          'uniform sampler2D tEarthAux;',
          'uniform sampler2D tEarthClouds;',
          'uniform vec3 uSunDir;',
          'uniform float uTime;',
          'uniform float uAlpha;',
          'varying vec2 vUv;',
          'varying vec3 vNormW;',
          'varying vec3 vPosW;',
          'varying vec3 vLocalDir;',
          'float eH3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }',
          'float eN3(vec3 p){',
          '  vec3 i = floor(p), f = fract(p), u = f*f*(3.0-2.0*f);',
          '  float a = mix(mix(eH3(i), eH3(i+vec3(1,0,0)), u.x), mix(eH3(i+vec3(0,1,0)), eH3(i+vec3(1,1,0)), u.x), u.y);',
          '  float b = mix(mix(eH3(i+vec3(0,0,1)), eH3(i+vec3(1,0,1)), u.x), mix(eH3(i+vec3(0,1,1)), eH3(i+vec3(1,1,1)), u.x), u.y);',
          '  return mix(a, b, u.z);',
          '}',
          'float eCloudField(vec3 dir, float t) {',
          '  // Nuvens 4K ultra-detalhadas multi-escala (espirais ciclônicas + filamentos finos realistas!)',
          '  vec3 p = dir * 4.2 + vec3(t * 0.007, 0.0, -t * 0.004);',
          '  float w1 = eN3(p * 1.4) * 0.6 + eN3(p * 3.0 + vec3(4.2, -1.7, 2.9)) * 0.4;',
          '  vec3 q = dir * 7.2 + vec3(w1 * 1.85, -w1 * 1.45, w1 * 1.65) + vec3(t * 0.011, 0.0, 0.0);',
          '  float c1 = eN3(q);',
          '  float c2 = eN3(q * 2.4 + vec3(7.3, 3.1, -5.2));',
          '  float c3 = eN3(q * 5.8 + vec3(-2.1, 8.7, 4.4));',
          '  float c4 = eN3(q * 13.5 + vec3(c2 * 1.9, -c3 * 1.5, c1 * 1.7));',
          '  float c5 = eN3(q * 28.0 + vec3(-c3 * 1.6, c4 * 1.8, -c2 * 1.4));',
          '  float latBand = 0.78 + 0.34 * sin(abs(dir.y) * 9.5);',
          '  float raw = (c1 * 0.40 + c2 * 0.25 + c3 * 0.16 + c4 * 0.12 + c5 * 0.07) * latBand;',
          '  return smoothstep(0.43, 0.74, raw);',
          '}',
          'void main() {',
          '  if (uAlpha < 0.01) discard;',
          '  vec3 nW = normalize(vNormW);',
          '  vec3 viewD = normalize(cameraPosition - vPosW);',
          '  vec3 sunD = normalize(uSunDir);',
          '  vec3 lDir = normalize(vLocalDir);',
          '  vec2 uv = vec2(vUv.x, clamp(vUv.y, 0.002, 0.998));',
          '  vec3 dayAlb = texture2D(tEarthDay, uv).rgb;',
          '  vec3 aux = texture2D(tEarthAux, uv).rgb;',
          '  float cityMask = aux.r;',
          '  float oceanMask = aux.g;',
          '  // Micro-detalhe 4K de cordilheiras, vales e litorais nos continentes!',
          '  vec3 refU = abs(nW.y) > 0.95 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);',
          '  vec3 tU = normalize(cross(refU, nW));',
          '  vec3 tV = normalize(cross(nW, tU));',
          '  float du = 1.0 / 2048.0; float dv = 1.0 / 1024.0;',
          '  float hR = texture2D(tEarthAux, vec2(uv.x + du, uv.y)).b;',
          '  float hL = texture2D(tEarthAux, vec2(uv.x - du, uv.y)).b;',
          '  float hU = texture2D(tEarthAux, vec2(uv.x, min(0.998, uv.y + dv))).b;',
          '  float hD = texture2D(tEarthAux, vec2(uv.x, max(0.002, uv.y - dv))).b;',
          '  float landRelief = (1.0 - oceanMask) * 4.5;',
          '  vec3 nSurf = normalize(nW + tU * ((hL - hR) * landRelief) + tV * ((hD - hU) * landRelief));',
          '  // Preserva cores reais do novo modelo Earth 2K (Diffuse_2K + Ocean_Mask_2K + Bump_2K + Night_lights_2K + Clouds_2K)!',
          '  vec3 deepOcean = mix(dayAlb * vec3(0.75, 0.88, 1.05), vec3(0.012, 0.045, 0.13), 0.25);',
          '  vec3 richLand = dayAlb * vec3(1.02, 1.02, 0.99);',
          '  vec3 surfCol = mix(richLand, deepOcean, oceanMask);',
          '  float cloudSh = texture2D(tEarthClouds, vec2(uv.x - uTime * 0.0025 + 0.004, uv.y)).r;',
          '  float ndl = dot(nW, sunD);',
          '  float ndlBump = dot(nSurf, sunD);',
          '  float dayTerm = smoothstep(-0.14, 0.34, ndl);',
          '  float litDiff = smoothstep(-0.08, 0.85, ndlBump) * dayTerm;',
          '  // Reflexo especular solar dourado deslizando cinematograficamente pela borda curva do oceano (sem bolão artificial no centro!)',
          '  vec3 halfV = normalize(viewD + sunD);',
          '  float limb = clamp(dot(nW, viewD), 0.0, 1.0);',
          '  float edgeGlintMask = 0.35 + 0.85 * pow(max(1.0 - limb, 0.0), 1.45);',
          '  float oceanSpec = pow(max(dot(nW, halfV), 0.0), 86.0) * oceanMask * smoothstep(-0.04, 0.45, ndl) * (1.0 - cloudSh * 0.82) * edgeGlintMask;',
          '  float oceanBroad = pow(max(dot(nW, halfV), 0.0), 18.0) * oceanMask * smoothstep(-0.04, 0.45, ndl) * (1.0 - cloudSh * 0.74) * edgeGlintMask;',
          '  vec3 col = surfCol * (0.012 + litDiff * 1.08) * (1.0 - cloudSh * 0.46);',
          '  col += vec3(1.18, 0.90, 0.56) * oceanSpec * 0.82 + vec3(0.30, 0.52, 0.82) * oceanBroad * 0.16;',
          '  // Regiões NOTURNAS com filigrana fina de iluminação urbana dourada/âmbar nos continentes!',
          '  float nightMask = smoothstep(0.06, -0.24, ndl) * (1.0 - cloudSh * 0.60);',
          '  float cityGrid = smoothstep(0.38, 0.88, eN3(lDir * 145.0)) * smoothstep(0.28, 0.82, eN3(lDir * 62.0));',
          '  float citySpark = pow(cityMask, 1.50) * (0.40 + 1.50 * cityGrid);',
          '  vec3 cityCol = mix(vec3(1.0, 0.54, 0.16), vec3(1.0, 0.82, 0.45), cityMask) * citySpark;',
          '  col += cityCol * nightMask * 0.90;',
          '  // REFLEXO SOLAR CINEMATOGRÁFICO NAS BORDAS + ATMOSFERA RAYLEIGH AZUL-DOURADA!',
          '  float fres = pow(max(1.0 - limb, 0.0001), 2.85);',
          '  float thinBlue = exp(-pow((limb - 0.056) * 17.0, 2.0)) * 1.38 + pow(max(1.0 - limb, 0.0), 5.0) * 1.25;',
          '  float twiBand = exp(-pow((ndl - 0.01) * 5.0, 2.0)) * smoothstep(-0.18, 0.28, ndl);',
          '  col += vec3(0.95, 0.40, 0.14) * twiBand * 0.30 * (1.0 - limb * 0.35);',
          '  float sunRimFocus = pow(smoothstep(-0.15, 0.92, ndl), 1.65);',
          '  float rimSunEnv = 0.16 + 1.15 * smoothstep(-0.20, 0.56, ndl);',
          '  vec3 earthRimCol = mix(vec3(0.16, 0.54, 1.18), vec3(0.58, 0.88, 1.42), smoothstep(-0.10, 0.65, ndl));',
          '  vec3 solarEdgeGlare = vec3(1.48, 1.12, 0.68) * pow(max(1.0 - limb, 0.0), 3.6) * sunRimFocus * 1.15;',
          '  col += earthRimCol * (fres * 0.56 + thinBlue * 1.10) * rimSunEnv + solarEdgeGlare;',
          '  float edgeAA = smoothstep(0.0, 0.025, limb);',
          '  gl_FragColor = vec4(col, uAlpha * edgeAA);',
          '}',
        ].join('\n'),
      });
      this.earthMesh = new THREE.Mesh(earthGeo, earthMat);
      this.earthMesh.rotation.set(0.28, -1.85, 0.16);
      this.earthMesh.renderOrder = -10;
      this.earthGroup.add(this.earthMesh);

      // 2) CAMADA VOLUMÉTRICA DE NUVENS 3D DA TERRA (gira ligeiramente mais rápido que a superfície, com auto-sombreamento!)
      const eCloudGeo = new THREE.SphereGeometry(earthRad * 1.012, 52, 38);
      const eCloudMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        fog: false,
        uniforms: this.earthUniforms,
        vertexShader: [
          'varying vec2 vUv;',
          'varying vec3 vNormW;',
          'varying vec3 vPosW;',
          'varying vec3 vLocalDir;',
          'void main() {',
          '  vUv = uv;',
          '  vLocalDir = normalize(position);',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  vPosW = wp.xyz;',
          '  vNormW = normalize(mat3(modelMatrix) * normal);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform sampler2D tEarthClouds;',
          'uniform vec3 uSunDir;',
          'uniform float uTime;',
          'uniform float uAlpha;',
          'varying vec2 vUv;',
          'varying vec3 vNormW;',
          'varying vec3 vPosW;',
          'varying vec3 vLocalDir;',
          'void main() {',
          '  if (uAlpha < 0.01) discard;',
          '  vec2 cuv = vec2(vUv.x - uTime * 0.0025, clamp(vUv.y, 0.002, 0.998));',
          '  float d = smoothstep(0.06, 0.78, texture2D(tEarthClouds, cuv).r);',
          '  if (d < 0.02) discard;',
          '  vec3 nW = normalize(vNormW);',
          '  vec3 sunD = normalize(uSunDir);',
          '  vec3 viewD = normalize(cameraPosition - vPosW);',
          '  float ndl = dot(nW, sunD);',
          '  float dSun = texture2D(tEarthClouds, vec2(cuv.x + 0.004, cuv.y)).r;',
          '  float selfSh = clamp(1.0 - max(0.0, dSun - d) * 1.4, 0.62, 1.0);',
          '  float day = smoothstep(-0.14, 0.52, ndl);',
          '  float twi = exp(-pow((ndl - 0.02) * 5.0, 2.0)) * smoothstep(-0.16, 0.25, ndl);',
          '  vec3 cCol = mix(vec3(0.03, 0.04, 0.07), vec3(0.96, 0.97, 0.99) * selfSh, day);',
          '  cCol += vec3(0.95, 0.46, 0.18) * twi * 0.42;',
          '  float limb = clamp(dot(nW, viewD), 0.0, 1.0);',
          '  gl_FragColor = vec4(cCol, d * 0.88 * uAlpha * smoothstep(0.0, 0.08, limb));',
          '}',
        ].join('\n'),
      });
      this.earthCloudsMesh = new THREE.Mesh(eCloudGeo, eCloudMat);
      this.earthCloudsMesh.rotation.copy(this.earthMesh.rotation);
      this.earthCloudsMesh.renderOrder = -9;
      this.earthGroup.add(this.earthCloudsMesh);

      // 3) LUZ DE CONTORNO ATMOSFÉRICA AZUL-CIANO AO REDOR DA TERRA (halo Rayleigh cinematográfico luminoso!)
      const eAtmoGeo = new THREE.SphereGeometry(earthRad * 1.064, 48, 36);
      const eAtmoMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
        uniforms: this.earthUniforms,
        vertexShader: [
          'varying vec3 vNormW;',
          'varying vec3 vPosW;',
          'void main() {',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  vPosW = wp.xyz;',
          '  vNormW = normalize(mat3(modelMatrix) * normal);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform vec3 uSunDir;',
          'uniform float uAlpha;',
          'varying vec3 vNormW;',
          'varying vec3 vPosW;',
          'void main() {',
          '  if (uAlpha < 0.01) discard;',
          '  vec3 nW = normalize(vNormW);',
          '  vec3 viewD = normalize(cameraPosition - vPosW);',
          '  float ndv = clamp(dot(-nW, viewD), 0.0, 1.0);',
          '  float outerGlow = pow(ndv, 3.2) * smoothstep(0.0, 0.22, ndv);',
          '  float crispEdge = pow(ndv, 6.8) * 1.35;',
          '  float sunDot = dot(nW, normalize(uSunDir));',
          '  float sunSide = smoothstep(-0.22, 0.64, sunDot);',
          '  float solarRimPeak = pow(smoothstep(0.10, 0.96, sunDot), 2.4);',
          '  vec3 col = mix(vec3(0.18, 0.56, 1.15), vec3(0.56, 0.88, 1.36), sunSide);',
          '  col = mix(col, vec3(1.52, 1.16, 0.72), solarRimPeak * 0.62);',
          '  gl_FragColor = vec4(col * (outerGlow * 1.02 + crispEdge * 0.72) * (0.18 + 1.12 * sunSide + solarRimPeak * 0.48) * uAlpha, 1.0);',
          '}',
        ].join('\n'),
      });
      this.earthAtmoMesh = new THREE.Mesh(eAtmoGeo, eAtmoMat);
      this.earthAtmoMesh.renderOrder = -8;
      this.earthGroup.add(this.earthAtmoMesh);

      // 4) LUA REALISTA ESCURA COM CRATERAS 4K (tons cinza escuro rochoso, iluminação sombreada cinematográfica, ZERO glow artificial!)
      this.moonUniforms = {
        tMoon: { value: moonTex },
        uSunDir: this.earthUniforms.uSunDir,
        uAlpha: this.earthUniforms.uAlpha,
      };
      const moonRad = 365;
      const moonGeo = new THREE.SphereGeometry(moonRad, 48, 36);
      const moonMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: true,
        fog: false,
        uniforms: this.moonUniforms,
        vertexShader: [
          'varying vec2 vUv;',
          'varying vec3 vNormW;',
          'varying vec3 vPosW;',
          'void main() {',
          '  vUv = uv;',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  vPosW = wp.xyz;',
          '  vNormW = normalize(mat3(modelMatrix) * normal);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform sampler2D tMoon;',
          'uniform vec3 uSunDir;',
          'uniform float uAlpha;',
          'varying vec2 vUv;',
          'varying vec3 vNormW;',
          'varying vec3 vPosW;',
          'void main() {',
          '  if (uAlpha < 0.01) discard;',
          '  vec3 nW = normalize(vNormW);',
          '  vec3 viewD = normalize(cameraPosition - vPosW);',
          '  vec3 sunD = normalize(uSunDir);',
          '  vec2 uv = vec2(vUv.x, clamp(vUv.y, 0.002, 0.998));',
          '  vec3 mAlb = texture2D(tMoon, uv).rgb;',
          '  // Relevo 4K ultra-nítido das crateras lunares + micro-regolito rochoso!',
          '  vec3 refU = abs(nW.y) > 0.95 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);',
          '  vec3 tU = normalize(cross(refU, nW));',
          '  vec3 tV = normalize(cross(nW, tU));',
          '  float du = 1.2 / 4096.0; float dv = 1.2 / 2048.0;',
          '  float cR = dot(texture2D(tMoon, vec2(uv.x + du, uv.y)).rgb, vec3(0.333));',
          '  float cL = dot(texture2D(tMoon, vec2(uv.x - du, uv.y)).rgb, vec3(0.333));',
          '  float cU = dot(texture2D(tMoon, vec2(uv.x, min(0.998, uv.y + dv))).rgb, vec3(0.333));',
          '  float cD = dot(texture2D(tMoon, vec2(uv.x, max(0.002, uv.y - dv))).rgb, vec3(0.333));',
          '  vec3 nCrater = normalize(nW + tU * ((cL - cR) * 10.5) + tV * ((cD - cU) * 10.5));',
          '  float lum = dot(mAlb, vec3(0.30, 0.59, 0.11));',
          '  vec3 darkMoonStone = mix(vec3(lum), mAlb, 0.22) * vec3(0.62, 0.63, 0.66);',
          '  float ndlSphere = dot(nW, sunD);',
          '  float ndlCrater = dot(nCrater, sunD);',
          '  float lit = smoothstep(-0.04, 0.86, ndlCrater) * smoothstep(-0.10, 0.24, ndlSphere);',
          '  float limb = clamp(dot(nW, viewD), 0.0, 1.0);',
          '  vec3 col = darkMoonStone * (0.008 + lit * 0.96) * pow(limb, 0.24);',
          '  gl_FragColor = vec4(col, uAlpha * smoothstep(0.0, 0.020, limb));',
          '}',
        ].join('\n'),
      });
      this.moonMesh = new THREE.Mesh(moonGeo, moonMat);
      this.moonMesh.rotation.set(0.12, 0.85, 0.08);
      this.moonMesh.renderOrder = -7;
      this.group.add(this.moonMesh);
    }

    // 5) TRILHAS DE ESTRELAS LATERAIS DE VIAGEM ESPACIAL (680 raios em túnel periférico — centro 100% LIMPO para Sol, Terra e Lua!)
    buildStarWarpTunnel() {
      const count = 680;
      const positions = new Float32Array(count * 2 * 3);
      const colors = new Float32Array(count * 2 * 3);
      this.warpStars = [];
      const palette = [
        [0.92, 0.96, 1.00], // branco estelar frio
        [0.54, 0.76, 1.00], // azul cósmico
        [0.68, 0.48, 1.00], // violeta espacial
        [0.44, 0.56, 0.98], // índigo azulado
        [0.86, 0.72, 1.00], // lilás sutil
      ];
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        // Raio mínimo 18m garante que NENHUMA trilha/partícula passe no centro da câmera!
        const rad = 18.0 + Math.pow(Math.random(), 0.75) * 95.0;
        const z = -220.0 + Math.random() * 440.0;
        const spd = 210.0 + Math.random() * 340.0;
        const baseLen = 4.0 + Math.random() * 14.0;
        const c = palette[i % palette.length];
        const br = 0.55 + Math.random() * 0.45;
        this.warpStars.push({ ang, rad, z, spd, baseLen });
        const idx = i * 6;
        // Cabeça da trilha mais brilhante, cauda desvanecendo
        colors[idx]     = c[0] * br;
        colors[idx + 1] = c[1] * br;
        colors[idx + 2] = c[2] * br;
        colors[idx + 3] = c[0] * br * 0.08;
        colors[idx + 4] = c[1] * br * 0.08;
        colors[idx + 5] = c[2] * br * 0.08;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      this.warpMat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      this.warpLines = new THREE.LineSegments(geo, this.warpMat);
      this.warpLines.frustumCulled = false;
      this.warpLines.renderOrder = -4;
      this.group.add(this.warpLines);
    }

    start(startCamPos, startCamQuat, startFov) {
      this.ensureBuilt();
      this.active = true;
      this.returning = false;
      this.hideHero = true;
      this.elapsed = 0;
      this.returnElapsed = 0;
      this.camLookOffsetYaw = 0;
      this.camLookOffsetPitch = 0;
      this.startPos = startCamPos.clone();
      this.startQuat = startCamQuat.clone();
      this.startFov = startFov || 60;
      this.group.visible = true;
    }

    stopSmooth() {
      if (!this.active || this.returning) return;
      this.returning = true;
      this.returnElapsed = 0;
    }

    cancelImmediate() {
      this.active = false;
      this.returning = false;
      this.hideHero = false;
      this.spaceBlend = 0;
      this.warpSpeed = 0;
      this.sunScale = 1.0;
      this.group.visible = false;
    }

    addLookOffset(dx, dy) {
      this.camLookOffsetYaw = THREE.MathUtils.clamp(this.camLookOffsetYaw - dx * 0.0018, -0.45, 0.45);
      this.camLookOffsetPitch = THREE.MathUtils.clamp(this.camLookOffsetPitch - dy * 0.0016, -0.32, 0.32);
    }

    // Atualiza câmera cinematográfica, Terra 4K, Lua Escura, trilhas de estrelas e parâmetros do espaço!
    update(dt, totalElapsed, camera, normalCamPos, normalCamQuat, normalFov) {
      if (!this.active || !this.built) {
        this.spaceBlend = 0;
        this.warpSpeed = 0;
        this.sunScale = 1.0;
        this.hideHero = false;
        this.group.visible = false;
        return false;
      }

      if (this.returning) {
        this.returnElapsed += dt;
        const rt = THREE.MathUtils.clamp(this.returnElapsed / this.returnDuration, 0, 1);
        const sm = rt * rt * (3 - 2 * rt);
        this.hideHero = rt < 0.65;
        this.spaceBlend = THREE.MathUtils.lerp(this.spaceBlend, 0, Math.min(1, dt * 4.5));
        this.warpSpeed = THREE.MathUtils.lerp(this.warpSpeed, 0, Math.min(1, dt * 6.0));
        this.sunScale = THREE.MathUtils.lerp(this.sunScale, 1.0, Math.min(1, dt * 4.5));
        this.earthUniforms.uAlpha.value = Math.max(0, 1.0 - sm * 1.4);
        this.warpMat.opacity = 0;
        camera.position.lerp(normalCamPos, sm);
        camera.quaternion.slerp(normalCamQuat, sm);
        camera.fov = THREE.MathUtils.lerp(camera.fov, normalFov || 60, sm);
        camera.updateProjectionMatrix();
        if (rt >= 1.0) {
          this.cancelImmediate();
          return false;
        }
        return true;
      }

      this.elapsed += dt;
      const t = THREE.MathUtils.clamp(this.elapsed / this.travelDuration, 0, 1);
      const postT = Math.max(0, this.elapsed - this.travelDuration);

      // Flag explícita para ocultar herói/montaria/mira durante toda a cutscene indo até o planeta (nunca parece que o personagem vai junto!)
      this.hideHero = true;

      // 1) Curva suave de aceleração cinematográfica espacial (arranque sedoso -> cruzeiro orbital -> aproximação majestosa em câmera lenta!)
      const warpRampUp = THREE.MathUtils.smoothstep(t, 0.06, 0.28);
      const warpRampDown = 1.0 - THREE.MathUtils.smoothstep(t, 0.54, 0.92);
      this.warpSpeed = THREE.MathUtils.clamp(warpRampUp * warpRampDown * 0.82, 0, 1);

      // 2) Transição rápida para espaço profundo (t=0.0..0.20) desacoplando completamente a câmera do personagem e do solo!
      this.spaceBlend = THREE.MathUtils.smoothstep(t, 0.0, 0.20);

      // 3) Escala visual do Sol: majestoso no início e posicionado nitidamente à esquerda da Terra no enquadramento final!
      const initialSunGrow = THREE.MathUtils.lerp(1.0, 1.65, THREE.MathUtils.smoothstep(t, 0.0, 0.14));
      const sunShrink = THREE.MathUtils.smoothstep(t, 0.16, 0.86);
      this.sunScale = THREE.MathUtils.lerp(initialSunGrow, 0.44, sunShrink);

      // 4) CUTSCENE CINEMATOGRÁFICA PURA INDO EM ARCO ORBITAL ATÉ O PLANETA TERRA (câmera livre independente do herói!)
      const fromSurface = this.startPos.y < 1400;
      const launchFrac = THREE.MathUtils.smoothstep(t, 0.0, 0.30);
      const launchClimb = fromSurface ? (launchFrac * launchFrac * 3800.0) : (launchFrac * 420.0);
      // Curva orbital lateral em arco suave durante a viagem espacial -> sensação real de nave/câmera cinematográfica viajando até a Terra!
      const travelArc = Math.sin(t * Math.PI);
      const sweepRight = travelArc * (-760.0);
      const sweepUp = travelArc * 240.0;
      const anchor = this.startPos.clone()
        .add(new THREE.Vector3(0, launchClimb, 0))
        .addScaledVector(this.axisRight, sweepRight)
        .addScaledVector(this.axisUp, sweepUp);
      // Deriva orbital contínua em câmera lenta após chegar na Terra
      const orbitIn = THREE.MathUtils.smoothstep(t, 0.68, 1.0);
      const slowDriftX = Math.sin(postT * 0.14) * 44.0 + Math.min(postT * 6.5, 65.0);
      const slowDriftY = Math.cos(postT * 0.11) * 18.0;
      const camPos = anchor.clone()
        .addScaledVector(this.axisRight, slowDriftX * orbitIn)
        .addScaledVector(this.axisUp, slowDriftY * orbitIn);

      // Enquadramento IMAX final: Sol brilhando um pouco AO LADO ESQUERDO da borda da Terra -> Terra 4K ao centro-direita com reflexo solar dourado-azul na borda esquerda -> Lua 4K à direita-cima!
      const panFinal = THREE.MathUtils.smoothstep(t, 0.32, 0.96);
      const yawShift = 0.255 * panFinal + this.camLookOffsetYaw * panFinal;
      const pitchShift = -0.028 * panFinal + this.camLookOffsetPitch * panFinal;
      const lookDir = this.axisFwd.clone()
        .addScaledVector(this.axisRight, Math.tan(yawShift))
        .addScaledVector(this.axisUp, Math.tan(pitchShift))
        .normalize();

      // Leve inclinação orbital cinematográfica (banking sutil durante a viagem que nivela perfeitamente na chegada!)
      const camRoll = Math.sin(t * Math.PI) * 0.068 * (1.0 - orbitIn * 0.75);
      const rolledUp = this.axisUp.clone()
        .addScaledVector(this.axisRight, Math.sin(camRoll))
        .normalize();

      const targetQuat = new THREE.Quaternion();
      const tmpMat = new THREE.Matrix4().lookAt(camPos, camPos.clone().add(lookDir), rolledUp);
      targetQuat.setFromRotationMatrix(tmpMat);

      const orientBlend = THREE.MathUtils.smoothstep(t, 0.0, 0.18);
      camera.position.copy(camPos);
      camera.quaternion.copy(this.startQuat).slerp(targetQuat, orientBlend);

      // FOV cinematográfico: suave abertura na viagem espacial -> fecha para lente 44° tele cinematográfica na chegada à Terra!
      const targetFov = THREE.MathUtils.lerp(this.startFov, 44.0, THREE.MathUtils.smoothstep(t, 0.38, 0.96)) + this.warpSpeed * 18.0;
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-4.5 * dt));
      camera.updateProjectionMatrix();

      // 5) TERRA 4K EQUIRETANGULAR PERFEITA + SOL LATERAL + LUA 4K!
      this.group.visible = true;
      this.earthUniforms.uTime.value = totalElapsed;
      // Luz solar vindo do lado ESQUERDO-LATERAL-SUAVE (alinhada ao Sol posicionado ao lado da borda esquerda!)
      // Gera borda esquerda em reflexo solar dourado-azul intenso + continentes nítidos + noite estrelada urbana à direita!
      const solarLightDir = this.axisRight.clone().multiplyScalar(-0.88)
        .addScaledVector(this.axisUp, 0.22)
        .addScaledVector(this.axisFwd, -0.42)
        .normalize();
      this.earthUniforms.uSunDir.value.copy(solarLightDir);

      const arriveT = THREE.MathUtils.smoothstep(t, 0.24, 0.98);
      const easeArrive = 1.0 - Math.pow(1.0 - arriveT, 3.3);
      const earthAlpha = THREE.MathUtils.smoothstep(t, 0.20, 0.48);
      this.earthUniforms.uAlpha.value = earthAlpha;

      // Posição lateralizada da Terra: borda esquerda fica ~3.2° à direita do centro do Sol -> Sol visivelmente AO LADO da Terra banhando a borda de luz!
      const earthDist = THREE.MathUtils.lerp(36000, 5280, easeArrive) - Math.min(postT * 16.0, 240.0);
      const earthRightOff = THREE.MathUtils.lerp(5600, 1880, easeArrive);
      const earthUpOff = THREE.MathUtils.lerp(-920, -230, easeArrive);
      this.earthGroup.position.copy(camPos)
        .addScaledVector(this.axisFwd, earthDist)
        .addScaledVector(this.axisRight, earthRightOff)
        .addScaledVector(this.axisUp, earthUpOff);
      this.earthGroup.visible = earthAlpha > 0.005;

      // Rotação lenta e contínua da Terra + nuvens volumétricas 4K!
      this.earthMesh.rotation.y += dt * 0.016;
      this.earthCloudsMesh.rotation.y += dt * 0.022;

      // Lua 4K escura posicionada à DIREITA-ACIMA da Terra (composição limpa: Sol ao lado esq -> Terra 4K -> Lua dir-cima!)
      const moonOrbitAng = 0.42 + postT * 0.010;
      const moonDist = earthDist + 920;
      const moonRightOff = earthRightOff + 2140 + Math.cos(moonOrbitAng) * 90;
      const moonUpOff = earthUpOff + 940 + Math.sin(moonOrbitAng) * 50;
      this.moonMesh.position.copy(camPos)
        .addScaledVector(this.axisFwd, moonDist)
        .addScaledVector(this.axisRight, moonRightOff)
        .addScaledVector(this.axisUp, moonUpOff);
      this.moonMesh.rotation.y += dt * 0.009;
      this.moonMesh.visible = earthAlpha > 0.005;

      if (this.warpLines) this.warpLines.visible = false;

      return true;
    }
  }

  window.SolarZoomCinematic = SolarZoomCinematic;
})();
