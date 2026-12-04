(function () {
  'use strict';

  // =========================================================================
  // OCEANO VOLUMÉTRICO PROCEDURAL 3D — INTERIOR & ENTRADA DE JÚPITER (v81)
  // - 100% SHADER VOLUMÉTRICO CONTÍNUO EM GLSL: ZERO sprites/PNGs de fumaça ou vento!
  // - Entrada atmosférica cinematográfica: 3 conchas volumétricas contínuas de nuvens zonais
  //   envolvendo o mergulho em Júpiter sem nenhum sprite repetido!
  // - Interior colossal com sensação real de IMENSIDÃO:
  //   * Domo 3D atmosférico infinito (2850m)
  //   * 4 mantos contínuos estratificados de nuvens (2 tetos acima + 2 oceanos gasosos abaixo) com parallax real
  //   * 2 véus cilíndricos finos e contínuos de correntes gasosas em profundidade
  //   * 14 tornados navegáveis de alta nitidez + 8 SUPER-TORNADOS TITÂNICOS no horizonte distante (1.4km..2.3km!)
  //   * Chuva alaranjada fina + filetes sutis de vento (sem bolinhas!) + raios diretos atingindo o player!
  // =========================================================================
  class JupiterAtmosphereSystem {
    constructor(scene) {
      this.scene = scene;
      this.group = new THREE.Group();
      this.group.name = 'JupiterAtmosphereSystem';
      this.group.visible = false;
      this.scene.add(this.group);

      this.approachBlend = 0;
      this.interiorBlend = 0;
      this.transitionBlur = 0;
      this.wetLens = 0;
      this.windShake = 0;
      this.lightningFlash = 0;
      this.windPush = new THREE.Vector3();
      this.nearTornadoIntensity = 0;
      this.insideTornadoDarkness = 0;
      this.deepPressure = 0;
      this.deepGasObscure = 0;
      this.deepFlightSlow = 1.0;
      this.deepFloorY = null;
      this.heroStrikeFlash = 0;
      this.nearestTornadoDist = 9999;
      this.heroStrikeEvent = false;
      this.heroStrikeCooldown = 4.2;
      this._lastHeroPos = new THREE.Vector3();
      this._hasHeroPos = false;
      this._cloudShift = new THREE.Vector3();
      // Área Calma de Júpiter (Santuário Calmo sem tornados/chuva, com raios no horizonte, nuvens densas e raios de sol no ar tóxico!)
      this.calmZoneFactor = 0;
      this.calmCloudBloom = 0;
      this._calmAnchorSet = false;
      this.calmCenterWorld = new THREE.Vector3();

      this.uniforms = {
        uTime: { value: 0 },
        uInterior: { value: 0 },
        uApproach: { value: 0 },
        uCalmZone: { value: 0 },
        uStormShift: { value: new THREE.Vector3() },
        uFlash: { value: 0 },
        uFlashPos: { value: new THREE.Vector3(90, 45, -210) },
        uFlashColor: { value: new THREE.Color(0xffd8b0) },
        uFlash2: { value: 0 },
        uFlashPos2: { value: new THREE.Vector3(-120, 60, -180) },
        uFlashColor2: { value: new THREE.Color(0xfff0d8) },
        uPocketDirA: { value: new THREE.Vector3(-0.36, -0.05, -0.93).normalize() },
        uPocketDirB: { value: new THREE.Vector3( 0.24,  0.04, -0.97).normalize() },
        uPocketDirC: { value: new THREE.Vector3( 0.74, -0.10,  0.66).normalize() },
        uPocketDirD: { value: new THREE.Vector3(-0.68,  0.14,  0.72).normalize() },
        uBossRelPos: { value: new THREE.Vector3(0, -9999, 0) },
        uBossVel:    { value: new THREE.Vector3(0, 0, 1) },
        uBossRadius: { value: 155.0 },
        uBossActive: { value: 0.0 },
        uSerpPts:    { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, -99999, 0)) },
        uSerpCount:  { value: 0.0 },
      };

      this.buildInfiniteGasOceanDome();
      this.buildVolumetricCloudDecks();
      this.buildMidAltitudeCloudBanks();
      this.buildColossalGasTornados();
      this.buildHorizonTitanTornados();
      this.buildDeepJupiterSurface();
      this.buildVolumetricApproachShells();
      this.buildLightningSystem();
      this.buildLocalizedStormLights();
      this.buildOrangeRainAndWindStreaks();
      this.buildBossCloudAndTornadoFX();
      this.buildCalmSunbeams();
    }

    // 1) CÉU E CAMADAS ATMOSFÉRICAS AAA (abertura central âmbar-ouro sem estourar branco + nuvens vermelho/marrom/laranja queimado!)
    buildInfiniteGasOceanDome() {
      const geo = new THREE.SphereGeometry(5400, 48, 32);
      const mat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        fog: false,
        uniforms: this.uniforms,
        vertexShader: [
          'varying vec3 vDir;',
          'void main() {',
          '  vDir = normalize(position);',
          '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform float uInterior;',
          'uniform float uCalmZone;',
          'uniform float uFlash;',
          'uniform vec3 uFlashPos;',
          'uniform vec3 uFlashColor;',
          'uniform float uFlash2;',
          'uniform vec3 uFlashPos2;',
          'uniform vec3 uFlashColor2;',
          'varying vec3 vDir;',
          'float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }',
          'float n3(vec3 p){',
          '  vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);',
          '  float a = mix(mix(h3(i), h3(i + vec3(1,0,0)), u.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), u.x), u.y);',
          '  float b = mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), u.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), u.x), u.y);',
          '  return mix(a, b, u.z);',
          '}',
          'float fbm3(vec3 p){ float v=0.0, a=0.54; for(int i=0;i<3;i++){ v+=a*n3(p); p=p*2.06+vec3(7.1,13.3,5.7); a*=0.48; } return v; }',
          'void main() {',
          '  if (uInterior < 0.01) discard;',
          '  vec3 d = normalize(vDir);',
          '  // Grande abertura luminosa central entre nuvens de tempestade (referência cinematográfica AAA)',
          '  vec3 portalDir = normalize(vec3(0.08, 0.11, -0.99));',
          '  vec3 flow = vec3(uTime * 0.022, -uTime * 0.008, uTime * 0.016);',
          '  float w1 = fbm3(d * 2.6 + flow);',
          '  float w2 = fbm3(d * 5.4 + vec3(w1 * 1.45, -w1 * 0.9, w1 * 1.2) - flow * 1.3);',
          '  float gasD = clamp(w1 * 0.56 + w2 * 0.44, 0.0, 1.0);',
          '  float rimLit = clamp((w2 - w1) * 2.8 + 0.50, 0.0, 1.0);',
          '  float pAlign = max(dot(d, portalDir), 0.0);',
          '  float portalHalo = pow(pAlign, 2.2);',
          '  float portalCore = pow(pAlign, 7.5);',
          '  float horizonBand = exp(-pow((d.y - 0.03) / 0.34, 2.0));',
          '  // Sombras sempre em vermelho/marrom vulcânico profundo (nunca preto chapado sólido!)',
          '  vec3 deepShadowRed = vec3(0.062, 0.018, 0.011);',
          '  vec3 rustCloud     = vec3(0.24, 0.062, 0.022);',
          '  vec3 burntOrange   = vec3(0.58, 0.21, 0.048);',
          '  vec3 amberGold     = vec3(0.92, 0.52, 0.14);',
          '  vec3 warmCoreCol   = vec3(1.12, 0.80, 0.34);',
          '  float holeOpen = smoothstep(0.54, 0.18, gasD) * (0.35 + 0.65 * portalHalo);',
          '  vec3 col = mix(deepShadowRed, rustCloud, smoothstep(0.18, 0.72, gasD) * (0.45 + 0.55 * rimLit));',
          '  // Bordas das nuvens superiores iluminadas pelo centro luminoso',
          '  col = mix(col, burntOrange, smoothstep(0.52, 0.90, rimLit) * (0.35 + 0.65 * horizonBand) * 0.78);',
          '  // Abertura central ouro/âmbar/branco quente controlado (sem cegar nem estourar para branco sólido!)',
          '  float glowMask = clamp(portalHalo * horizonBand * 0.82 + portalCore * (0.55 + 0.45 * holeOpen), 0.0, 1.0);',
          '  col = mix(col, amberGold, glowMask * 0.74 * (0.45 + 0.55 * holeOpen));',
          '  col += warmCoreCol * portalCore * (0.38 + 0.42 * holeOpen) * (1.0 - smoothstep(0.45, 0.88, gasD) * 0.55);',
          '  // Raios volumétricos discretos saindo pela fenda central',
          '  float angP = atan(d.y - portalDir.y, d.x - portalDir.x);',
          '  float rayWave = pow(max(0.0, sin(angP * 9.0 + w1 * 3.8 + uTime * 0.12)), 3.0);',
          '  col += vec3(0.88, 0.48, 0.14) * rayWave * portalHalo * horizonBand * (1.0 - smoothstep(0.32, 0.76, gasD)) * 0.28;',
          '  // Escurecimento dramático no topo das tempestades acima do observador',
          '  float zenithDark = smoothstep(0.20, 0.86, d.y);',
          '  col = mix(col, deepShadowRed * 0.85 + rustCloud * rimLit * 0.45, zenithDark * 0.65);',
          '  vec3 fDir1 = normalize(uFlashPos);',
          '  float fSpot1 = pow(max(dot(d, fDir1), 0.0), 10.0);',
          '  col += uFlashColor * uFlash * fSpot1 * (0.32 + 0.65 * holeOpen) * 0.55;',
          '  vec3 fDir2 = normalize(uFlashPos2);',
          '  float fSpot2 = pow(max(dot(d, fDir2), 0.0), 10.0);',
          '  col += uFlashColor2 * uFlash2 * fSpot2 * (0.32 + 0.65 * holeOpen) * 0.55;',
          '  if (uCalmZone > 0.005) {',
          '    col = mix(col, col * 1.06 + amberGold * (portalHalo * 0.16 + horizonBand * 0.08), clamp(uCalmZone, 0.0, 1.0));',
          '  }',
          '  gl_FragColor = vec4(col, uInterior);',
          '}',
        ].join('\n'),
      });
      this.interiorDome = new THREE.Mesh(geo, mat);
      this.interiorDome.renderOrder = -10;
      this.group.add(this.interiorDome);
    }

    // 2) CAMADAS INFERIOR & SUPERIOR VOLUMÉTRICAS COM RELEVO 3D REAL (sem véus poluindo nem chão plano!)
    buildVolumetricCloudDecks() {
      this.deckGroup = new THREE.Group();
      this.group.add(this.deckGroup);

      const makeDeckMesh = (yHeight, radius, curveBow, scaleFreq, opMax, seedVal, isUpper) => {
        const segs = (!isUpper && Math.abs(yHeight + 175) < 35) ? 56 : 36;
        const geo = new THREE.PlaneGeometry(radius * 2, radius * 2, segs, segs);
        geo.rotateX(-Math.PI * 0.5);
        const vp = geo.attributes.position;
        for (let i = 0; i < vp.count; i++) {
          const x = vp.getX(i), z = vp.getZ(i);
          const rN = Math.min(1.0, Math.hypot(x, z) / radius);
          const domeDrop = -rN * rN * curveBow * (isUpper ? 1.0 : -1.0);
          vp.setY(i, yHeight + domeDrop);
        }
        geo.computeVertexNormals();

        const mat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          depthTest: true,
          side: THREE.DoubleSide,
          fog: false,
          uniforms: {
            uTime: this.uniforms.uTime,
            uInterior: this.uniforms.uInterior,
            uCalmZone: this.uniforms.uCalmZone,
            uStormShift: this.uniforms.uStormShift,
            uFlash: this.uniforms.uFlash,
            uFlashPos: this.uniforms.uFlashPos,
            uFlashColor: this.uniforms.uFlashColor,
            uFlash2: this.uniforms.uFlash2,
            uFlashPos2: this.uniforms.uFlashPos2,
            uFlashColor2: this.uniforms.uFlashColor2,
            uBossRelPos: this.uniforms.uBossRelPos,
            uBossVel: this.uniforms.uBossVel,
            uBossRadius: this.uniforms.uBossRadius,
            uBossActive: this.uniforms.uBossActive,
            uSerpPts: this.uniforms.uSerpPts,
            uSerpCount: this.uniforms.uSerpCount,
            uFreq: { value: scaleFreq },
            uOp: { value: opMax },
            uSeed: { value: seedVal },
            uRadius: { value: radius },
            uIsUpper: { value: isUpper ? 1.0 : 0.0 },
          },
          vertexShader: [
            'uniform float uTime;',
            'uniform float uFreq;',
            'uniform float uSeed;',
            'uniform float uIsUpper;',
            'uniform vec3 uStormShift;',
            'uniform vec3 uBossRelPos;',
            'uniform vec3 uBossVel;',
            'uniform float uBossRadius;',
            'uniform float uBossActive;',
            'uniform vec3 uSerpPts[8];',
            'uniform float uSerpCount;',
            'varying vec3 vLPos;',
            'varying vec3 vRelCam;',
            'varying float vBossWave;',
            'varying float vBillowH;',
            'float vh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
            'float vn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(vh(i),vh(i+vec2(1,0)),u.x),mix(vh(i+vec2(0,1)),vh(i+vec2(1,1)),u.x),u.y); }',
            'void main() {',
            '  vec3 pos = position;',
            // Volumes arredondados cumulonimbus 3D reais nas nuvens inferiores e superiores!
            '  vec2 vp = (pos.xz - uStormShift.xz * (0.45 + 0.25 * uIsUpper)) * uFreq + vec2(uTime * 0.025 + uSeed, -uTime * 0.015);',
            '  float billow = vn(vp) * 0.62 + vn(vp * 2.15 + vec2(3.7, -5.2)) * 0.38;',
            '  float billowHeight = smoothstep(0.25, 0.85, billow);',
            '  pos.y += (billowHeight - 0.40) * (uIsUpper > 0.5 ? -56.0 : 58.0);',
            '  vBillowH = billowHeight;',
            '  float bWave = 0.0;',
            '  if (uBossActive > 0.01) {',
            '    if (uSerpCount > 0.5) {',
            '      float bestW = 0.0; float bestDip = 0.0;',
            '      for (int s = 0; s < 7; s++) {',
            '        vec3 a = uSerpPts[s]; vec3 b = uSerpPts[s + 1];',
            '        vec3 ab = b - a; float l2 = max(1.0, dot(ab.xz, ab.xz));',
            '        float t = clamp(dot(pos.xz - a.xz, ab.xz) / l2, 0.0, 1.0);',
            '        vec3 cp = mix(a, b, t);',
            '        float vP = 1.0 - smoothstep(40.0, 210.0, abs(pos.y - cp.y));',
            '        if (vP > 0.01) {',
            '          float dXZ = length(pos.xz - cp.xz);',
            '          bestW = max(bestW, exp(-pow((dXZ - uBossRadius * 0.95) / (uBossRadius * 0.52), 2.0)) * vP);',
            '          bestDip = max(bestDip, exp(-pow(dXZ / (uBossRadius * 0.58), 2.0)) * vP);',
            '        }',
            '      }',
            '      float swirl = sin(pos.x * 0.018 + pos.z * 0.016 - uTime * 3.4) * 0.32 + 0.68;',
            '      bWave = clamp(bestW * 1.25 * uBossActive, 0.0, 1.5);',
            '      pos.y += (bWave * 34.0 * swirl - bestDip * 18.0 * uBossActive);',
            '    } else {',
            '      float vProx = 1.0 - smoothstep(45.0, 210.0, abs(pos.y - uBossRelPos.y));',
            '      if (vProx > 0.005) {',
            '        float dB = length(pos.xz - uBossRelPos.xz);',
            '        bWave = clamp(exp(-pow((dB - uBossRadius * 1.15) / (uBossRadius * 0.58), 2.0)) * vProx * uBossActive, 0.0, 1.5);',
            '        pos.y += bWave * 28.0;',
            '      }',
            '    }',
            '  }',
            '  vBossWave = bWave;',
            '  vLPos = pos;',
            '  vec4 wp = modelMatrix * vec4(pos, 1.0);',
            '  vRelCam = wp.xyz - cameraPosition;',
            '  gl_Position = projectionMatrix * viewMatrix * wp;',
            '}',
          ].join('\n'),
          fragmentShader: [
            'uniform float uTime; uniform float uInterior; uniform float uCalmZone; uniform vec3 uStormShift;',
            'uniform float uFlash; uniform vec3 uFlashPos; uniform vec3 uFlashColor;',
            'uniform float uFlash2; uniform vec3 uFlashPos2; uniform vec3 uFlashColor2;',
            'uniform vec3 uBossRelPos; uniform vec3 uBossVel; uniform float uBossRadius; uniform float uBossActive;',
            'uniform vec3 uSerpPts[8]; uniform float uSerpCount;',
            'uniform float uFreq; uniform float uOp; uniform float uSeed; uniform float uRadius; uniform float uIsUpper;',
            'varying vec3 vLPos; varying vec3 vRelCam; varying float vBossWave; varying float vBillowH;',
            'float dh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
            'float dn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(dh(i),dh(i+vec2(1,0)),u.x),mix(dh(i+vec2(0,1)),dh(i+vec2(1,1)),u.x),u.y); }',
            'float dfbm(vec2 p){ float v=0.0, a=0.55; for(int i=0;i<3;i++){ v+=a*dn(p); p=p*2.08+vec2(6.7,11.3); a*=0.46; } return v; }',
            'void main() {',
            '  if (uInterior < 0.02) discard;',
            '  float rDist = length(vLPos.xz);',
            '  float radFade = 1.0 - smoothstep(uRadius * 0.56, uRadius * 0.98, rDist);',
            '  if (radFade < 0.01) discard;',
            '  vec2 p = (vLPos.xz - uStormShift.xz * (0.45 + 0.25 * uIsUpper)) * uFreq;',
            '  float bossPart = 0.0; float serpShadow = 0.0;',
            '  if (uBossActive > 0.01 && uSerpCount > 0.5) {',
            '    vec2 shSlope = vec2(0.18, 0.28);',
            '    vec2 totPush = vec2(0.0);',
            '    for (int s = 0; s < 7; s++) {',
            '      vec3 a = uSerpPts[s]; vec3 b = uSerpPts[s + 1];',
            '      vec2 ab2 = b.xz - a.xz; float l2 = max(1.0, dot(ab2, ab2));',
            '      float tC = clamp(dot(vLPos.xz - a.xz, ab2) / l2, 0.0, 1.0);',
            '      vec3 cp = mix(a, b, tC);',
            '      float vP = 1.0 - smoothstep(38.0, 205.0, abs(vLPos.y - cp.y));',
            '      if (vP > 0.01) {',
            '        vec2 dV = vLPos.xz - cp.xz; float dB = length(dV);',
            '        float nearS = exp(-pow(dB / (uBossRadius * 1.15), 2.0)) * vP * uBossActive;',
            '        totPush += (dV / max(1.0, dB)) * nearS * 0.24;',
            '        bossPart = max(bossPart, exp(-pow(dB / (uBossRadius * 0.52), 2.0)) * vP * uBossActive * 0.30);',
            '      }',
            '      if (uIsUpper < 0.5) {',
            '        float hAvg = 0.5 * (a.y + b.y) - vLPos.y;',
            '        if (hAvg > -25.0 && hAvg < 980.0) {',
            '          float hPos = max(0.0, hAvg);',
            '          vec2 pA = a.xz - shSlope * hPos; vec2 pB = b.xz - shSlope * hPos;',
            '          vec2 dAB = pB - pA; float tS = clamp(dot(vLPos.xz - pA, dAB) / max(1.0, dot(dAB, dAB)), 0.0, 1.0);',
            '          float dSh = length(vLPos.xz - mix(pA, pB, tS));',
            '          float penumbraR = mix(uBossRadius * 0.78, uBossRadius * 1.65, clamp(hPos / 680.0, 0.0, 1.0));',
            '          float hFade = smoothstep(-25.0, 35.0, hAvg) * (1.0 - smoothstep(580.0, 980.0, hAvg));',
            '          serpShadow = max(serpShadow, (1.0 - smoothstep(penumbraR * 0.32, penumbraR, dSh)) * hFade * uBossActive);',
            '        }',
            '      }',
            '    }',
            '    p -= totPush;',
            '  }',
            '  float farBlur = smoothstep(950.0, 3400.0, rDist);',
            '  vec2 wind = vec2(uTime * (uIsUpper > 0.5 ? 0.045 : -0.032), uTime * 0.018);',
            '  float w1 = dfbm(p + wind + vec2(uSeed, -uSeed * 0.7));',
            '  float w2 = dfbm(p * 2.0 + vec2(w1 * 2.1 - wind.x * 1.3, -w1 * 1.6 + wind.y));',
            '  float w3 = rDist < 1450.0 ? dn(p * 4.8 + vec2(w2 * 1.6, w1 * 1.4)) : 0.5;',
            '  float cloudD = clamp(w1 * 0.42 + w2 * 0.36 + w3 * 0.14 + vBillowH * 0.22 + vBossWave * 0.20 - bossPart, 0.0, 1.0);',
            // Iluminação vinda da abertura central (portalZ negativo): bordas voltadas para -Z/+centro recebem luz âmbar/dourada, vales ficam marrom-vermelho!
            '  vec2 sun2D = normalize(vec2(0.08, -0.99));',
            '  float wSun = dfbm(p + sun2D * 0.085 + wind + vec2(uSeed, -uSeed * 0.7));',
            '  float sunSlope = clamp((w1 - wSun) * 4.8 + 0.44, 0.0, 1.0);',
            '  float portalProximity = pow(max(0.0, dot(normalize(vLPos.xz + vec2(0.0, -1.0)), sun2D)), 1.6);',
            '  vec3 shadowRedBrown = vec3(0.068, 0.019, 0.010);',
            '  vec3 rustVolcanic   = vec3(0.27, 0.072, 0.024);',
            '  vec3 burntAmber     = vec3(0.68, 0.25, 0.056);',
            '  vec3 goldCrest      = vec3(1.00, 0.62, 0.18);',
            '  float ridge = smoothstep(0.42, 0.88, cloudD) * sunSlope;',
            '  vec3 col = mix(shadowRedBrown, rustVolcanic, smoothstep(0.18, 0.74, cloudD) * (0.35 + 0.65 * vBillowH));',
            '  col = mix(col, burntAmber, ridge * (0.48 + 0.52 * portalProximity) * (uIsUpper > 0.5 ? 0.55 : 0.90));',
            '  col += goldCrest * pow(ridge, 1.55) * (0.28 + 0.72 * portalProximity) * (uIsUpper > 0.5 ? 0.38 : 0.76);',
            // Perspectiva atmosférica realista nas nuvens distantes (dessatura e integra suavemente!)
            '  vec3 distHaze = mix(vec3(0.28, 0.10, 0.036), vec3(0.66, 0.34, 0.12), portalProximity * 0.68);',
            '  col = mix(col, distHaze, farBlur * 0.55);',
            '  if (serpShadow > 0.005) {',
            '    col = mix(col, vec3(0.028, 0.008, 0.005), clamp(serpShadow * 0.85, 0.0, 0.86));',
            '  }',
            '  float dF1 = length(vRelCam - uFlashPos); float f1 = exp(-dF1 * 0.0042) * uFlash;',
            '  float dF2 = length(vRelCam - uFlashPos2); float f2 = exp(-dF2 * 0.0042) * uFlash2;',
            '  col += uFlashColor * f1 * (0.28 + 0.72 * ridge) * 0.78 + uFlashColor2 * f2 * (0.28 + 0.72 * ridge) * 0.78;',
            '  if (uCalmZone > 0.005) {',
            '    col += burntAmber * ridge * 0.18 * (1.0 - serpShadow * 0.75) * uCalmZone;',
            '  }',
            '  float camD = length(vRelCam);',
            '  float nearSoft = smoothstep(40.0, 130.0, camD);',
            '  float holeAlpha = uIsUpper > 0.5 ? smoothstep(0.32, 0.78, cloudD) : smoothstep(0.14, 0.66, cloudD);',
            '  float alpha = clamp((holeAlpha + vBossWave * 0.22 + serpShadow * 0.12) * radFade * nearSoft * uOp * uInterior, 0.0, 0.97);',
            '  if (alpha < 0.015) discard;',
            '  gl_FragColor = vec4(col, alpha);',
            '}',
          ].join('\n'),
        });

        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false;
        mesh.renderOrder = 2;
        this.deckGroup.add(mesh);
        return mesh;
      };

      // Teto superior volumétrico escuro (vermelho/marrom/bordas laranja) + 2 mantos cumulonimbus inferiores com horizonte!
      makeDeckMesh( 245, 4800, 220, 0.0014, 0.88, 3.1, true);
      makeDeckMesh(-175, 4500, 190, 0.0016, 0.92, 8.7, false);
      makeDeckMesh(-330, 5200, 270, 0.0010, 0.94, 4.2, false);
    }

    // 2B) BANCOS DE NUVENS VOLUMÉTRICAS DISTANTES (sem poluir o plano próximo!)
    buildMidAltitudeCloudBanks() {
      const g = new THREE.RingGeometry(1180, 3400, 44, 6);
      g.rotateX(-Math.PI * 0.5);
      const vp = g.attributes.position;
      for (let i = 0; i < vp.count; i++) {
        const x = vp.getX(i), z = vp.getZ(i);
        const rn = (Math.hypot(x, z) - 1180) / (3400 - 1180);
        vp.setY(i, -65 + Math.sin(rn * Math.PI) * 34.0);
      }
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
        uniforms: {
          uTime: this.uniforms.uTime, uInterior: this.uniforms.uInterior, uCalmZone: this.uniforms.uCalmZone,
          uStormShift: this.uniforms.uStormShift, uFlash: this.uniforms.uFlash, uFlashColor: this.uniforms.uFlashColor,
        },
        vertexShader: 'varying vec3 vLP; void main(){ vLP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: [
          'uniform float uTime; uniform float uInterior; uniform float uCalmZone; uniform vec3 uStormShift; uniform float uFlash; uniform vec3 uFlashColor;',
          'varying vec3 vLP;',
          'float bh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float bn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(bh(i),bh(i+vec2(1,0)),u.x),mix(bh(i+vec2(0,1)),bh(i+vec2(1,1)),u.x),u.y); }',
          'void main(){',
          '  if (uInterior < 0.02) discard;',
          '  float r = length(vLP.xz);',
          '  float ringEnv = smoothstep(1180.0, 1520.0, r) * (1.0 - smoothstep(2800.0, 3400.0, r));',
          '  if (ringEnv < 0.01) discard;',
          '  vec2 p = (vLP.xz - uStormShift.xz * 0.28) * 0.0018 + vec2(uTime * 0.022 + 3.4, -uTime * 0.014);',
          '  float n1 = bn(p) * 0.62 + bn(p * 2.2 + vec2(3.7, -1.9)) * 0.38;',
          '  float island = smoothstep(0.50, 0.84, n1);',
          '  if (island < 0.02) discard;',
          '  float portalP = pow(max(0.0, dot(normalize(vLP.xz), normalize(vec2(0.08, -0.99)))), 1.8);',
          '  vec3 shadowC = vec3(0.11, 0.032, 0.016);',
          '  vec3 litC = mix(vec3(0.45, 0.16, 0.048), vec3(0.86, 0.48, 0.14), portalP * 0.72 + uCalmZone * 0.18);',
          '  vec3 col = mix(shadowC, litC, 0.28 + 0.72 * smoothstep(0.50, 0.88, n1)) + uFlashColor * uFlash * 0.24;',
          '  gl_FragColor = vec4(col, island * ringEnv * 0.48 * uInterior);',
          '}',
        ].join('\n'),
      });
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false;
      mesh.renderOrder = 1;
      this.deckGroup.add(mesh);
    }

    // 3) 14 TORNADOS COLOSSAIS NAVEGÁVEIS (100% shader volumétrico — ZERO sprites nos polos!)
    buildColossalGasTornados() {
      this.tornadoGroup = new THREE.Group();
      this.group.add(this.tornadoGroup);
      this.tornados = [];

      const makeTornadoShader = (isOuterSheath, breakUniforms) => new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: !isOuterSheath,
        side: THREE.FrontSide,
        uniforms: Object.assign({}, this.uniforms, breakUniforms),
        vertexShader: [
          'uniform float uTime;',
          'uniform float uBreakFrac;',
          'uniform float uBreakY;',
          'uniform vec3 uBreakDir;',
          'attribute float aTornSeed;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'varying float vSeed;',
          'varying float vTearBand;',
          'void main() {',
          '  vUv = uv;',
          '  vSeed = aTornSeed;',
          '  vec3 p = position;',
          '  float h = uv.y;',
          '  float spinDir = mod(aTornSeed, 2.0) > 1.0 ? 1.0 : -1.0;',
          '  float ang = atan(p.z, p.x);',
          '  float twistW1 = sin(ang * 4.0 + h * 19.0 * spinDir - uTime * (4.4 + ' + (isOuterSheath ? '2.1' : '0.0') + ') * spinDir);',
          '  float twistW2 = cos(ang * 7.0 - h * 28.0 * spinDir + uTime * 3.2 * spinDir);',
          '  float rDisp = (twistW1 * 0.095 + twistW2 * 0.052) * (0.42 + 0.58 * sin(h * 3.14159));',
          '  p.x *= (1.0 + rDisp);',
          '  p.z *= (1.0 + rDisp);',
          '  float bendX = sin(h * 3.5 - uTime * 0.65 + aTornSeed) * (12.0 + 22.0 * sin(h * 3.14159));',
          '  float bendZ = cos(h * 3.0 - uTime * 0.55 + aTornSeed * 1.7) * (12.0 + 20.0 * sin(h * 3.14159));',
          '  p.x += bendX;',
          '  p.z += bendZ;',
          '  // ANIMACAO DO TORNADO SE QUEBRANDO / PARTINDO AO MEIO QUANDO O KRAZOTH ATRAVESSA!',
          '  float tearBand = 0.0;',
          '  if (uBreakFrac > 0.001) {',
          '    float bf = clamp(uBreakFrac, 0.0, 1.0);',
          '    float dy = h - uBreakY;',
          '    tearBand = exp(-pow(dy / (0.14 + bf * 0.16), 2.0));',
          '    // Boca da fratura explode radialmente em espiral desmanchando o vórtice!',
          '    float shred = 1.0 + bf * (1.85 * tearBand + 0.65) * (0.72 + 0.55 * sin(ang * 5.0 + h * 24.0 - uTime * 7.0));',
          '    p.x *= shred;',
          '    p.z *= shred;',
          '    // Metade superior e metade inferior se separam em cisalhamento na direcao do golpe do tubarao!',
          '    float splitSign = dy >= 0.0 ? 1.0 : -1.0;',
          '    float shearPush = bf * bf * (95.0 + 145.0 * tearBand);',
          '    p.x += uBreakDir.x * shearPush * (0.45 + 0.55 * splitSign) + cos(ang + bf * 4.5 * spinDir) * bf * 58.0 * tearBand;',
          '    p.z += uBreakDir.z * shearPush * (0.45 + 0.55 * splitSign) + sin(ang + bf * 4.5 * spinDir) * bf * 58.0 * tearBand;',
          '    p.y += splitSign * bf * bf * 52.0 * tearBand;',
          '  }',
          '  vTearBand = tearBand;',
          '  vec4 wp = modelMatrix * vec4(p, 1.0);',
          '  vWPos = wp.xyz;',
          '  vWNorm = normalize(mat3(modelMatrix) * normal);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform float uInterior;',
          'uniform float uCalmZone;',
          'uniform float uFlash;',
          'uniform vec3 uFlashPos;',
          'uniform vec3 uFlashColor;',
          'uniform float uFlash2;',
          'uniform vec3 uFlashPos2;',
          'uniform vec3 uFlashColor2;',
          'uniform vec3 uPocketDirA;',
          'uniform vec3 uPocketDirB;',
          'uniform float uBreakFrac;',
          'uniform float uBreakY;',
          'uniform float uCalmFade;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'varying float vSeed;',
          'varying float vTearBand;',
          'float th(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float tn(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(th(i),th(i+vec2(1,0)),u.x),mix(th(i+vec2(0,1)),th(i+vec2(1,1)),u.x),u.y); }',
          'float tfbm(vec2 p){ float v=0.0, a=0.54; for(int i=0;i<3;i++){ v+=a*tn(p); p=p*2.05+vec2(7.3,13.1); a*=0.48; } return v; }',
          'void main() {',
          '  if (uInterior < 0.02 || uBreakFrac > 0.985) discard;',
          '  float spinDir = mod(vSeed, 2.0) > 1.0 ? 1.0 : -1.0;',
          '  float spSpd = ' + (isOuterSheath ? '2.40' : '1.55') + ';',
          '  vec3 relCam = vWPos - cameraPosition;',
          '  float distCam = length(relCam);',
          '  float nearDetail = 1.0 - smoothstep(26.0, 280.0, distCam);',
          '  vec2 suv = vec2(vUv.x * 7.0 + vUv.y * 10.5 * spinDir - uTime * spSpd * spinDir, vUv.y * 12.0 - uTime * 0.90);',
          '  float n1 = tfbm(suv + vec2(vSeed, 0.0));',
          '  float n2 = tfbm(suv * 2.5 + vec2(n1 * 2.6, -n1 * 1.8));',
          '  float nFine = nearDetail > 0.01 ? tfbm(suv * 5.8 + vec2(n2 * 3.0 - uTime * 1.4 * spinDir, -n1 * 2.2 - uTime * 0.7)) : 0.5;',
          '  float spiralRib = sin(vUv.x * 18.0 + vUv.y * 42.0 * spinDir + n1 * 7.5 - uTime * 4.2 * spinDir) * 0.5 + 0.5;',
          '  float texD = clamp(n1 * 0.44 + n2 * 0.28 + spiralRib * 0.16 + mix(0.06, nFine * 0.22, nearDetail), 0.0, 1.0);',
          '  vec3 nW = normalize(vWNorm);',
          '  vec3 vD = -relCam / max(0.001, distCam);',
          '  float ndv = clamp(abs(dot(nW, vD)), 0.0, 1.0);',
          '  float rimMask = pow(1.0 - ndv, 2.0);',
          // Luz vinda da abertura central luminosa (0.08, 0.14, -0.98) iluminando bordas de fogo/ouro no funil!
          '  vec3 portalL = normalize(vec3(0.08, 0.14, -0.98));',
          '  float backLight = pow(clamp(dot(nW, portalL) * 0.65 + 0.35, 0.0, 1.0), 1.35);',
          '  float sideFlame = clamp(dot(nW, normalize(vec3(0.55, 0.18, -0.80))) * 0.6 + 0.4, 0.0, 1.0);',
          // Sombras internas em vermelho escuro / marrom vulcânico (NUNCA tubo preto sólido artificial!)
          '  vec3 shadowDeep = vec3(0.072, 0.020, 0.011);',
          '  vec3 rustBody   = vec3(0.28, 0.082, 0.026);',
          '  vec3 fireOrange = vec3(0.84, 0.32, 0.064);',
          '  vec3 goldRimCol = vec3(1.18, 0.68, 0.20);',
          '  vec3 col = mix(shadowDeep, rustBody, smoothstep(0.18, 0.78, texD) * (0.40 + 0.60 * backLight));',
          '  float hotStreak = smoothstep(0.52, 0.92, texD) * (0.35 + 0.65 * backLight);',
          '  col = mix(col, fireOrange, hotStreak * (0.48 + 0.52 * sideFlame));',
          // Borda direita/luminosa do funil banhada pela abertura dourada do céu exatamente como na foto referência!
          '  col += goldRimCol * (rimMask * backLight * 0.85 + pow(hotStreak, 1.8) * backLight * 0.55);',
          '  float dFlash = length(relCam - uFlashPos);',
          '  float localFlash = exp(-dFlash * 0.0085) * uFlash;',
          '  if (localFlash > 0.005) col += uFlashColor * localFlash * (0.28 + 0.72 * texD) * 0.80;',
          '  float dFlash2 = length(relCam - uFlashPos2);',
          '  float localFlash2 = exp(-dFlash2 * 0.0085) * uFlash2;',
          '  if (localFlash2 > 0.005) col += uFlashColor2 * localFlash2 * (0.28 + 0.72 * texD) * 0.80;',
          '  float breakMask = 1.0;',
          '  if (uBreakFrac > 0.001) {',
          '    float bf = clamp(uBreakFrac, 0.0, 1.0);',
          '    float tearNoise = n1 * 0.55 + n2 * 0.45;',
          '    float cutGap = abs(vUv.y - uBreakY) - (bf * 0.34 + (tearNoise - 0.5) * 0.18 * bf);',
          '    float holeKeep = smoothstep(-0.04, 0.10, cutGap);',
          '    float shredKeep = smoothstep(bf * 0.92 - 0.12, bf * 0.92 + 0.22, tearNoise);',
          '    breakMask = holeKeep * mix(1.0, shredKeep, smoothstep(0.18, 0.85, bf)) * (1.0 - smoothstep(0.76, 1.0, bf));',
          '    float rimGlow = (1.0 - smoothstep(0.0, 0.22, abs(cutGap))) * sin(bf * 3.14159) * (0.45 + 0.55 * tearNoise);',
          '    col += vec3(1.65, 0.34, 0.08) * (rimGlow * 1.1 + vTearBand * bf * (1.0 - bf) * 1.5);',
          '  }',
          // Dissolução orgânica na perspectiva atmosférica + base mesclando perfeitamente nas nuvens inferiores!
          '  float fogT = smoothstep(420.0, 1650.0, distCam) * 0.52;',
          '  col = mix(col, vec3(0.32, 0.125, 0.042), fogT);',
          '  float closeSoft = smoothstep(5.0, 18.0, distCam);',
          '  float wrapFade = 1.0 - smoothstep(1550.0, 1880.0, max(abs(relCam.x), abs(relCam.z)));',
          '  float edgeNoiseMask = smoothstep(0.04, 0.22, ndv + (texD - 0.5) * 0.12);',
          '  float baseCloudBlend = smoothstep(0.0, 0.22 + n1 * 0.06, vUv.y) * smoothstep(1.0, 0.86, vUv.y);',
          isOuterSheath
            ? '  float alpha = edgeNoiseMask * baseCloudBlend * smoothstep(0.24, 0.72, texD) * closeSoft * wrapFade * uInterior * 0.62 * breakMask * uCalmFade;'
            : '  float alpha = edgeNoiseMask * baseCloudBlend * closeSoft * wrapFade * uInterior * breakMask * uCalmFade;',
          '  if (alpha < 0.02) discard;',
          '  gl_FragColor = vec4(col, alpha);',
          '}',
        ].join('\n'),
      });

      this.funnelCoreMat = null;
      this.funnelSheathMat = null;

      const makeGasFunnelGeo = (botR, midR, topR, height, seed) => {
        const g = new THREE.CylinderGeometry(1.0, 1.0, height, 42, 30, true);
        const pos = g.attributes.position;
        const uv = g.attributes.uv;
        const seeds = new Float32Array(pos.count).fill(seed);
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
          const h = uv.getY(i);
          let r;
          if (h < 0.24) {
            const tB = 1.0 - (h / 0.24);
            r = THREE.MathUtils.lerp(botR, midR * 0.88, h / 0.24) + tB * tB * botR * 2.1;
          } else if (h < 0.56) {
            r = THREE.MathUtils.lerp(midR * 0.88, midR * 1.24, (h - 0.24) / 0.32);
          } else {
            r = THREE.MathUtils.lerp(midR * 1.24, topR, Math.pow((h - 0.56) / 0.44, 1.38));
          }
          const ang = Math.atan2(z, x);
          const crag = 1.0 + 0.16 * Math.sin(ang * 4.0 + h * 15.0 + seed) + 0.08 * Math.cos(h * 26.0 - seed);
          pos.setXYZ(i, x * r * crag, y, z * r * crag);
        }
        g.setAttribute('aTornSeed', new THREE.BufferAttribute(seeds, 1));
        g.computeVertexNormals();
        return g;
      };

      // Composicao equilibrada AAA: 1 Tornado Principal Colossal central + 5 tornados secundarios assimetricos em escalas variadas (ZERO poluicao visual!)
      const specs = [
        { ang: -Math.PI * 0.5 + 0.06, dist: 560, botR: 52, midR: 98, topR: 460, h: 980,  yOff: 22, spd:  0.07, lean:  0.10 }, // Principal monumental
        { ang: -Math.PI * 0.5 - 0.56, dist: 380, botR: 22, midR: 42, topR: 195, h: 640,  yOff: 12, spd: -0.11, lean: -0.09 }, // Secundario esquerdo proximo
        { ang: -Math.PI * 0.5 + 0.62, dist: 460, botR: 26, midR: 50, topR: 230, h: 700,  yOff: 18, spd:  0.10, lean:  0.08 }, // Secundario direito medio
        { ang: -Math.PI * 0.5 - 1.18, dist: 820, botR: 34, midR: 64, topR: 280, h: 820,  yOff: 28, spd:  0.06, lean: -0.07 }, // Lateral distante esquerdo
        { ang: -Math.PI * 0.5 + 1.24, dist: 940, botR: 38, midR: 72, topR: 310, h: 860,  yOff: 32, spd: -0.06, lean:  0.06 }, // Lateral distante direito
        { ang:  Math.PI * 0.5 - 0.25, dist: 760, botR: 30, midR: 56, topR: 245, h: 760,  yOff: 24, spd:  0.08, lean: -0.05 }, // Retaguarda
      ];

      for (let i = 0; i < specs.length; i++) {
        const s = specs[i];
        const holder = new THREE.Group();
        holder.position.set(Math.cos(s.ang) * s.dist, s.yOff, Math.sin(s.ang) * s.dist);
        holder.rotation.set(s.lean * 0.55, 0, s.lean);

        const breakUniforms = {
          uBreakFrac: { value: 0.0 },
          uBreakY:    { value: 0.5 },
          uBreakDir:  { value: new THREE.Vector3(1, 0, 0) },
          uCalmFade:  { value: 1.0 },
        };
        const cMat = makeTornadoShader(false, breakUniforms);
        const sMat = makeTornadoShader(true, breakUniforms);
        if (!this.funnelCoreMat) this.funnelCoreMat = cMat;
        if (!this.funnelSheathMat) this.funnelSheathMat = sMat;

        const coreMesh = new THREE.Mesh(makeGasFunnelGeo(s.botR, s.midR, s.topR, s.h, i * 2.71 + 1.1), cMat);
        coreMesh.renderOrder = -3;
        holder.add(coreMesh);

        const sheathMesh = new THREE.Mesh(makeGasFunnelGeo(s.botR * 1.25, s.midR * 1.26, s.topR * 1.14, s.h * 0.98, i * 2.71 + 4.9), sMat);
        sheathMesh.renderOrder = -2;
        holder.add(sheathMesh);

        this.tornadoGroup.add(holder);
        const initX = Math.cos(s.ang) * s.dist;
        const initZ = Math.sin(s.ang) * s.dist;
        this.tornados.push({
          mesh: holder,
          coreMesh,
          sheathMesh,
          breakUniforms,
          breakState: 'intact',
          breakTimer: 0,
          breakFrac: 0,
          height: s.h,
          initX, initY: s.yOff, initZ,
          rx: initX, ry: s.yOff, rz: initZ,
          midR: s.midR,
          driftX: Math.cos(s.ang + 1.4) * (3.2 + Math.abs(s.spd) * 24.0),
          driftZ: Math.sin(s.ang + 1.4) * (3.2 + Math.abs(s.spd) * 24.0),
          spinSpd: s.spd * 1.6,
        });
      }
    }

    // 3B) 5 SUPER-TORNADOS DISTANTES EM PERSPECTIVA ATMOSFÉRICA (sem poluir o céu!)
    buildHorizonTitanTornados() {
      this.horizonGroup = new THREE.Group();
      this.group.add(this.horizonGroup);
      this.horizonTornados = [];

      const titanMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: true,
        side: THREE.FrontSide,
        uniforms: this.uniforms,
        vertexShader: [
          'uniform float uTime; attribute float aTornSeed;',
          'varying vec2 vUv; varying vec3 vWPos; varying vec3 vWNorm; varying float vSeed;',
          'void main() {',
          '  vUv = uv; vSeed = aTornSeed; vec3 p = position; float h = uv.y;',
          '  float bend = sin(h * 3.14159);',
          '  p.x += sin(h * 3.2 - uTime * 0.25 + aTornSeed) * 65.0 * bend;',
          '  p.z += cos(h * 2.8 - uTime * 0.22 + aTornSeed * 1.4) * 60.0 * bend;',
          '  vec4 wp = modelMatrix * vec4(p, 1.0);',
          '  vWPos = wp.xyz; vWNorm = normalize(mat3(modelMatrix) * normal);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime; uniform float uInterior; uniform float uFlash; uniform vec3 uFlashPos; uniform vec3 uFlashColor;',
          'uniform float uFlash2; uniform vec3 uFlashPos2; uniform vec3 uFlashColor2;',
          'varying vec2 vUv; varying vec3 vWPos; varying vec3 vWNorm; varying float vSeed;',
          'float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float hn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(hh(i),hh(i+vec2(1,0)),u.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),u.x),u.y); }',
          'void main() {',
          '  if (uInterior < 0.02) discard;',
          '  vec2 uvS = vec2(vUv.x * 7.0 + vUv.y * 6.5 - uTime * 0.55 + vSeed, vUv.y * 10.0 - uTime * 0.35);',
          '  float band = hn(uvS) * 0.62 + hn(uvS * 2.4 + vec2(3.1, -2.7)) * 0.38;',
          '  vec3 rel = vWPos - cameraPosition; float dC = length(rel);',
          '  vec3 vD = -rel / max(1.0, dC); vec3 nW = normalize(vWNorm);',
          '  float ndv = clamp(abs(dot(nW, vD)), 0.0, 1.0); float rim = pow(1.0 - ndv, 1.8);',
          '  vec3 portalL = normalize(vec3(0.08, 0.14, -0.98));',
          '  float lit = clamp(dot(nW, portalL) * 0.62 + 0.38, 0.0, 1.0);',
          '  vec3 deepSil = vec3(0.11, 0.032, 0.016);',
          '  vec3 hazeCol = vec3(0.46, 0.17, 0.052);',
          '  vec3 col = mix(deepSil, hazeCol, band * 0.55 + lit * 0.40);',
          '  col += vec3(0.95, 0.48, 0.14) * rim * lit * 0.65;',
          '  float f1 = pow(max(dot(normalize(rel), normalize(uFlashPos)), 0.0), 5.0) * uFlash;',
          '  float f2 = pow(max(dot(normalize(rel), normalize(uFlashPos2)), 0.0), 5.0) * uFlash2;',
          '  col += (uFlashColor * f1 + uFlashColor2 * f2) * (0.20 + 0.55 * rim) * 0.55;',
          '  float hazeMix = smoothstep(1400.0, 3200.0, dC) * 0.58;',
          '  col = mix(col, vec3(0.42, 0.16, 0.055), hazeMix);',
          '  float vFade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.90, vUv.y);',
          '  float alpha = smoothstep(0.02, 0.18, ndv) * vFade * uInterior * 0.82;',
          '  if (alpha < 0.02) discard;',
          '  gl_FragColor = vec4(col, alpha);',
          '}',
        ].join('\n'),
      });

      const makeTitanGeo = (botR, midR, topR, h, seed) => {
        const g = new THREE.CylinderGeometry(1.0, 1.0, h, 30, 18, true);
        const pos = g.attributes.position;
        const uv = g.attributes.uv;
        const seeds = new Float32Array(pos.count).fill(seed);
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
          const ht = uv.getY(i);
          let r;
          if (ht < 0.24) {
            const tb = 1.0 - ht / 0.24;
            r = THREE.MathUtils.lerp(botR, midR, ht / 0.24) + tb * tb * botR * 1.9;
          } else if (ht < 0.55) {
            r = THREE.MathUtils.lerp(midR, midR * 1.25, (ht - 0.24) / 0.31);
          } else {
            r = THREE.MathUtils.lerp(midR * 1.25, topR, Math.pow((ht - 0.55) / 0.45, 1.4));
          }
          const ang = Math.atan2(z, x);
          const crag = 1.0 + 0.14 * Math.sin(ang * 5.0 + ht * 16.0 + seed) + 0.06 * Math.cos(ht * 28.0 - seed);
          pos.setXYZ(i, x * r * crag, y, z * r * crag);
        }
        g.setAttribute('aTornSeed', new THREE.BufferAttribute(seeds, 1));
        g.computeVertexNormals();
        return g;
      };

      const titanSpecs = [
        { ang: -Math.PI * 0.5 - 0.34, dist: 2350, botR: 120, midR: 215, topR: 740,  h: 2350, yOff: 40,  lean:  0.07 },
        { ang: -Math.PI * 0.5 + 0.42, dist: 2750, botR: 135, midR: 240, topR: 820,  h: 2600, yOff: 70,  lean: -0.06 },
        { ang: -Math.PI * 0.5 - 1.05, dist: 3300, botR: 155, midR: 275, topR: 900,  h: 2850, yOff: 55,  lean:  0.07 },
        { ang: -Math.PI * 0.5 + 1.28, dist: 3150, botR: 145, midR: 255, topR: 860,  h: 2750, yOff: 35,  lean: -0.07 },
        { ang:  Math.PI * 0.5 - 0.15, dist: 3650, botR: 165, midR: 300, topR: 960,  h: 3050, yOff: 65,  lean:  0.05 },
      ];
      for (let i = 0; i < titanSpecs.length; i++) {
        const s = titanSpecs[i];
        const m = new THREE.Mesh(makeTitanGeo(s.botR, s.midR, s.topR, s.h, i * 3.17 + 2.1), titanMat);
        m.position.set(Math.cos(s.ang) * s.dist, s.yOff, Math.sin(s.ang) * s.dist);
        m.rotation.set(s.lean * 0.5, 0, s.lean);
        m.frustumCulled = false;
        m.renderOrder = -7;
        this.horizonGroup.add(m);
        this.horizonTornados.push({ mesh: m, ang: s.ang, dist: s.dist, yOff: s.yOff, spd: (i % 2 === 0 ? 1 : -1) * 0.008 });
      }
    }

    resetStormLayout() {
      this._hasHeroPos = false;
      this._cloudShift.set(0, 0, 0);
      if (this.uniforms && this.uniforms.uStormShift) this.uniforms.uStormShift.value.set(0, 0, 0);
      for (let i = 0; i < this.tornados.length; i++) {
        const t = this.tornados[i];
        t.rx = t.initX; t.ry = t.initY; t.rz = t.initZ;
        t.breakState = 'intact';
        t.breakTimer = 0;
        t.breakFrac = 0;
        if (t.breakUniforms) t.breakUniforms.uBreakFrac.value = 0;
        t.mesh.visible = true;
        t.mesh.position.set(t.rx, t.ry, t.rz);
      }
    }

    // 4) MERGULHO ATMOSFÉRICO CINEMATOGRÁFICO EM JÚPITER (3 conchas volumétricas contínuas GLSL — ZERO PNGs de vento!)
    buildVolumetricApproachShells() {
      this.approachGroup = new THREE.Group();
      this.approachGroup.visible = false;
      this.scene.add(this.approachGroup);
      this.approachUniforms = {
        uTimeA: { value: 0 },
        uAlphaA: { value: 0 },
        uDepthA: { value: 0 },
      };

      const makeApproachShell = (rad, speedMul, freq, layerAlpha, seed) => {
        const geo = new THREE.SphereGeometry(rad, 40, 28);
        const mat = new THREE.ShaderMaterial({
          side: THREE.BackSide,
          transparent: true,
          depthWrite: false,
          fog: false,
          uniforms: {
            uTimeA: this.approachUniforms.uTimeA,
            uAlphaA: this.approachUniforms.uAlphaA,
            uDepthA: this.approachUniforms.uDepthA,
            uSpd: { value: speedMul },
            uFreq: { value: freq },
            uLayerA: { value: layerAlpha },
            uSeed: { value: seed },
          },
          vertexShader: [
            'varying vec3 vDir;',
            'void main() {',
            '  vDir = normalize(position);',
            '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
            '}',
          ].join('\n'),
          fragmentShader: [
            'uniform float uTimeA;',
            'uniform float uAlphaA;',
            'uniform float uDepthA;',
            'uniform float uSpd;',
            'uniform float uFreq;',
            'uniform float uLayerA;',
            'uniform float uSeed;',
            'varying vec3 vDir;',
            'float ah(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }',
            'float an(vec3 p){',
            '  vec3 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f);',
            '  float a=mix(mix(ah(i),ah(i+vec3(1,0,0)),u.x),mix(ah(i+vec3(0,1,0)),ah(i+vec3(1,1,0)),u.x),u.y);',
            '  float b=mix(mix(ah(i+vec3(0,0,1)),ah(i+vec3(1,0,1)),u.x),mix(ah(i+vec3(0,1,1)),ah(i+vec3(1,1,1)),u.x),u.y);',
            '  return mix(a,b,u.z);',
            '}',
            'float afbm(vec3 p){ return an(p) * 0.64 + an(p * 2.08 + vec3(5.3,9.7,3.1)) * 0.36; }',
            'void main() {',
            '  if (uAlphaA < 0.01) discard;',
            '  vec3 d = normalize(vDir);',
            '  // Faixas zonais continuas otimizadas (2 oitavas -> -60% ALU GPU na entrada de Jupiter!)',
            '  vec3 p = vec3(d.x * uFreq, d.y * uFreq * 2.2 - uDepthA * 1.4, d.z * uFreq) + vec3(uTimeA * uSpd, 0.0, -uTimeA * uSpd * 0.65) + vec3(uSeed);',
            '  float w1 = afbm(p);',
            '  float w2 = an(p * 2.2 + vec3(w1 * 1.8, -w1 * 1.1, w1 * 1.3));',
            '  float dens = smoothstep(0.24, 0.78, w1 * 0.58 + w2 * 0.42);',
            '  float envY = mix(smoothstep(0.55, -0.45, d.y), 1.0, smoothstep(0.25, 0.85, uDepthA));',
            '  vec3 creamBand  = vec3(0.90, 0.72, 0.50);',
            '  vec3 ochreBand  = vec3(0.76, 0.42, 0.18);',
            '  vec3 rustShadow = vec3(0.26, 0.10, 0.042);',
            '  vec3 col = mix(rustShadow, ochreBand, smoothstep(0.18, 0.68, w2));',
            '  col = mix(col, creamBand, smoothstep(0.55, 0.88, w1) * (1.0 - uDepthA * 0.55));',
            '  float a = clamp(dens * envY * uLayerA * uAlphaA, 0.0, 0.92);',
            '  if (a < 0.01) discard;',
            '  gl_FragColor = vec4(col, a);',
            '}',
          ].join('\n'),
        });
        const m = new THREE.Mesh(geo, mat);
        m.frustumCulled = false;
        m.renderOrder = -1;
        this.approachGroup.add(m);
      };

      // 2 camadas concêntricas otimizadas (mesmo volume, 55% menos overdraw GPU na transição em Júpiter!)
      makeApproachShell(320, 0.16, 2.9, 0.64, 1.3);
      makeApproachShell(780, 0.08, 2.0, 0.76, 6.4);
    }

    // 5) Sistema de Relâmpagos Ramificados + Raio Direto no Player!
    buildLightningSystem() {
      this.bolts = [];
      this.boltTimer = 0.12;
      this.lightningFlash2 = 0;
      this._flashChannel = 0;
      for (let b = 0; b < 22; b++) {
        const maxVerts = 240;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxVerts * 3), 3));
        const isWarm = (b % 2 === 0);
        const mat = new THREE.LineBasicMaterial({
          color: isWarm ? 0xffb66c : 0xfff0d8,
          transparent: true,
          opacity: 0.0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        });
        const line = new THREE.LineSegments(geo, mat);
        line.frustumCulled = false;
        line.visible = false;
        line.renderOrder = 2;
        this.group.add(line);
        this.bolts.push({ line, geo, mat, isWarm, age: 9, dur: 0.22 });
      }
      // 5B) RAIO GIGANTE AMARELADO VOLUMÉTRICO 3D (malha espessa brilhante atingindo diretamente o herói!)
      this.heroBoltGroup = new THREE.Group();
      this.heroBoltGroup.visible = false;
      this.heroBoltGroup.renderOrder = 8;
      this.heroBoltCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff8b8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      this.heroBoltHaloMat = new THREE.MeshBasicMaterial({ color: 0xffcc22, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      this.heroBoltSegs = [];
      const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 7, 1, true);
      for (let s = 0; s < 18; s++) {
        const core = new THREE.Mesh(unitCyl, this.heroBoltCoreMat);
        const halo = new THREE.Mesh(unitCyl, this.heroBoltHaloMat);
        core.frustumCulled = false;
        halo.frustumCulled = false;
        this.heroBoltGroup.add(halo);
        this.heroBoltGroup.add(core);
        this.heroBoltSegs.push({ core, halo });
      }
      this.heroBoltAge = 9;
      this.heroBoltDur = 0.42;
      this.group.add(this.heroBoltGroup);
    }

    // 4B) SUPERFÍCIE PROFUNDA DE JÚPITER (oceano turbulento de gás super-denso lá embaixo: impede cair pra fora!)
    buildDeepJupiterSurface() {
      this.deepFloorUniforms = {
        uTimeF: { value: 0 },
        uAlphaF: { value: 0 },
        uShiftF: { value: new THREE.Vector2() },
        uBossRelPos: this.uniforms.uBossRelPos,
        uBossActive: this.uniforms.uBossActive,
        uSerpPts: this.uniforms.uSerpPts,
        uSerpCount: this.uniforms.uSerpCount,
      };
      const fGeo = new THREE.PlaneGeometry(9200, 9200, 56, 56);
      fGeo.rotateX(-Math.PI / 2);
      const fMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: true, fog: false,
        uniforms: this.deepFloorUniforms,
        vertexShader: [
          'uniform float uTimeF; uniform vec2 uShiftF; uniform vec3 uBossRelPos; uniform float uBossActive; varying vec2 vUv; varying float vWave; varying vec3 vLPos;',
          'void main(){',
          '  vUv = uv; vec3 p = position;',
          '  float w = sin(p.x * 0.012 + uTimeF * 1.1 + uShiftF.x * 0.01) * cos(p.z * 0.012 - uTimeF * 0.9 + uShiftF.y * 0.01);',
          '  p.y += w * 18.0; vWave = w;',
          '  if (uBossActive > 0.01) {',
          '    float dB = length(p.xz - uBossRelPos.xz);',
          '    p.y += exp(-pow((dB - 135.0) / 85.0, 2.0)) * 22.0 * uBossActive;',
          '  }',
          '  vLPos = p;',
          '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uTimeF; uniform float uAlphaF; uniform vec2 uShiftF; uniform vec3 uBossRelPos; uniform float uBossActive; uniform vec3 uSerpPts[8]; uniform float uSerpCount; varying vec2 vUv; varying float vWave; varying vec3 vLPos;',
          'float fh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float fn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(fh(i),fh(i+vec2(1,0)),u.x),mix(fh(i+vec2(0,1)),fh(i+vec2(1,1)),u.x),u.y); }',
          'float ffbm(vec2 p){ float v=0.0, a=0.52; for(int i=0;i<4;i++){ v+=a*fn(p); p=p*2.05+vec2(4.2,7.1); a*=0.48; } return v; }',
          'void main(){',
          '  if (uAlphaF < 0.01) discard;',
          '  vec2 uvW = (vUv - 0.5) * 18.0 + uShiftF * 0.004;',
          '  float n1 = ffbm(uvW + vec2(uTimeF * 0.08, -uTimeF * 0.05));',
          '  float n2 = ffbm(uvW * 2.4 + vec2(n1 * 2.5, uTimeF * 0.14));',
          '  float r = length(vUv - 0.5) * 2.0;',
          '  float edge = 1.0 - smoothstep(0.68, 1.0, r);',
          '  vec3 deepDark = vec3(0.08, 0.035, 0.012);',
          '  vec3 denseGas = vec3(0.36, 0.17, 0.045);',
          '  vec3 magmaGas = vec3(0.74, 0.42, 0.11);',
          '  vec3 col = mix(deepDark, denseGas, smoothstep(0.22, 0.72, n1));',
          '  col = mix(col, magmaGas, smoothstep(0.58, 0.90, n2) * 0.65);',
          '  col *= (0.85 + 0.25 * vWave);',
          '  if (uBossActive > 0.01) {',
          '    if (uSerpCount > 0.5) {',
          '      float sSh = 0.0;',
          '      for (int s = 0; s < 7; s++) {',
          '        vec2 a2 = uSerpPts[s].xz; vec2 b2 = uSerpPts[s + 1].xz;',
          '        vec2 ab = b2 - a2; float t = clamp(dot(vLPos.xz - a2, ab) / max(1.0, dot(ab, ab)), 0.0, 1.0);',
          '        float d = length(vLPos.xz - mix(a2, b2, t));',
          '        sSh = max(sSh, (1.0 - smoothstep(65.0, 260.0, d)) * uBossActive);',
          '      }',
          '      col *= (1.0 - sSh * 0.68);',
          '    } else {',
          '      float dB = length(vLPos.xz - uBossRelPos.xz);',
          '      float bGlow = exp(-pow(dB / 210.0, 2.0)) * uBossActive;',
          '      col += vec3(1.15, 0.16, 0.05) * bGlow * (0.4 + 0.6 * n2);',
          '    }',
          '  }',
          '  gl_FragColor = vec4(col, edge * uAlphaF);',
          '}',
        ].join('\n'),
      });
      this.deepFloorMesh = new THREE.Mesh(fGeo, fMat);
      this.deepFloorMesh.visible = false;
      this.deepFloorMesh.frustumCulled = false;
      this.deepFloorMesh.renderOrder = 0;
      this.group.add(this.deepFloorMesh);
    }

    buildLocalizedStormLights() {
      this.stormWarmLightA = new THREE.DirectionalLight(0xc25422, 0.0);
      this.stormWarmLightA.position.copy(this.uniforms.uPocketDirA.value).multiplyScalar(120);
      this.group.add(this.stormWarmLightA);

      this.stormWarmLightB = new THREE.DirectionalLight(0x8c3b1a, 0.0);
      this.stormWarmLightB.position.copy(this.uniforms.uPocketDirB.value).multiplyScalar(120);
      this.group.add(this.stormWarmLightB);

      this.flashLight = new THREE.PointLight(0xf6cfa4, 0.0, 260, 2.0);
      this.group.add(this.flashLight);
      this.flashLight2 = new THREE.PointLight(0xffdfba, 0.0, 260, 2.0);
      this.group.add(this.flashLight2);
    }

    // 5B) POEIRA ATMOSFÉRICA, FRAGMENTOS ESCUROS EM VÓRTICE (InstancedMesh GPU) E RAJADAS SUTIS DE VENTO (ZERO poluição visual!)
    buildOrangeRainAndWindStreaks() {
      // 1) Poeira e pequenos fragmentos suspensos em perspectiva (muito mais orgânicos que riscões de chuva grossos!)
      const count = 820;
      const positions = new Float32Array(count * 2 * 3);
      const colors = new Float32Array(count * 2 * 3);
      this.rainMeta = [];
      const palette = [
        [0.95, 0.58, 0.16], // poeira âmbar aquecida
        [0.72, 0.32, 0.10], // partículas ferrugem
        [1.00, 0.78, 0.34], // faísca/pó dourado
        [0.36, 0.14, 0.06], // detrito escuro atmosférico
      ];
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 8.0 + Math.pow(Math.random(), 0.75) * 155.0;
        const x = Math.cos(ang) * rad;
        const z = Math.sin(ang) * rad;
        const y = (Math.random() - 0.5) * 125.0;
        const len = 0.65 + Math.random() * 1.45;
        const spd = 22.0 + Math.random() * 28.0;
        const driftX = 18.0 + Math.random() * 24.0;
        const driftZ = -10.0 + (Math.random() - 0.5) * 20.0;
        this.rainMeta.push({ x, y, z, len, spd, driftX, driftZ });

        const idx = i * 6;
        positions[idx]     = x;
        positions[idx + 1] = y;
        positions[idx + 2] = z;
        positions[idx + 3] = x + driftX * 0.04;
        positions[idx + 4] = y + len;
        positions[idx + 5] = z + driftZ * 0.04;

        const c = palette[i % palette.length];
        const depthDim = THREE.MathUtils.clamp(1.08 - rad / 185.0, 0.38, 1.0);
        colors[idx]     = c[0] * depthDim;
        colors[idx + 1] = c[1] * depthDim;
        colors[idx + 2] = c[2] * depthDim;
        colors[idx + 3] = c[0] * depthDim * 0.32;
        colors[idx + 4] = c[1] * depthDim * 0.32;
        colors[idx + 5] = c[2] * depthDim * 0.32;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      this.rainMat = new THREE.LineBasicMaterial({
        vertexColors: true, transparent: true, opacity: 0.0, depthWrite: false, fog: false,
      });
      this.rainLines = new THREE.LineSegments(geo, this.rainMat);
      this.rainLines.frustumCulled = false;
      this.rainLines.renderOrder = 1;
      this.group.add(this.rainLines);

      // 2) Correntes circulares de vento fino (180 filetes suaves)
      const wCount = 180;
      const wPos = new Float32Array(wCount * 2 * 3);
      this.windMeta = [];
      for (let i = 0; i < wCount; i++) {
        this.windMeta.push({
          x: (Math.random() - 0.5) * 150,
          y: (Math.random() - 0.5) * 75,
          z: (Math.random() - 0.5) * 150,
          len: 3.5 + Math.random() * 6.0,
        });
      }
      const wGeo = new THREE.BufferGeometry();
      wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
      this.windMat = new THREE.LineBasicMaterial({
        color: 0xd97d28, transparent: true, opacity: 0.0, depthWrite: false, fog: false,
      });
      this.windLines = new THREE.LineSegments(wGeo, this.windMat);
      this.windLines.frustumCulled = false;
      this.windLines.renderOrder = 1;
      this.group.add(this.windLines);

      // 3) 340 FRAGMENTOS & DETRITOS ESCUROS GIRANDO EM ESPIRAL NOS TORNADOS (1 única InstancedMesh GPU, exatamente como a imagem referência!)
      const dCount = 340;
      const debGeo = new THREE.DodecahedronGeometry(1.0, 0);
      const debMat = new THREE.MeshBasicMaterial({ color: 0x1a0905, transparent: true, opacity: 0.88, fog: false });
      this.debrisInst = new THREE.InstancedMesh(debGeo, debMat, dCount);
      this.debrisInst.frustumCulled = false;
      this.debrisInst.renderOrder = 2;
      this.debrisMat = debMat;
      this.debrisMeta = [];
      for (let i = 0; i < dCount; i++) {
        const tornIdx = i % this.tornados.length;
        const hNorm = Math.random();
        const ang = Math.random() * Math.PI * 2;
        const sc = 0.75 + Math.random() * 3.8;
        this.debrisMeta.push({
          tornIdx,
          hNorm,
          ang,
          radMul: 1.05 + Math.random() * 1.35,
          angSpd: (0.9 + Math.random() * 1.4) * (i % 2 === 0 ? 1 : -1),
          riseSpd: 0.03 + Math.random() * 0.06,
          sx: sc * (0.7 + Math.random() * 0.8),
          sy: sc * (0.4 + Math.random() * 0.5),
          sz: sc * (0.6 + Math.random() * 0.7),
          rotSpd: 1.2 + Math.random() * 2.5,
        });
      }
      this.group.add(this.debrisInst);
      this._debDummy = new THREE.Object3D();
    }

    // 5C) Pool leve de nuvens/gases densos estilhaçados quando o KRAZOTH quebra tornados ou rasga o mar de nuvens!
    buildBossCloudAndTornadoFX() {
      const makeCloudTex = (isCrimson) => {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, 128, 128);
          const puffs = [
            { x: 64, y: 64, r: 58, a: 0.55 },
            { x: 48, y: 56, r: 36, a: 0.42 },
            { x: 78, y: 60, r: 38, a: 0.40 },
            { x: 62, y: 78, r: 34, a: 0.38 },
          ];
          for (let i = 0; i < puffs.length; i++) {
            const pf = puffs[i];
            const g = ctx.createRadialGradient(pf.x, pf.y, 4, pf.x, pf.y, pf.r);
            if (isCrimson) {
              g.addColorStop(0.0, `rgba(255, 78, 36, ${pf.a})`);
              g.addColorStop(0.45, `rgba(182, 42, 16, ${pf.a * 0.62})`);
              g.addColorStop(1.0, 'rgba(60, 12, 6, 0.0)');
            } else {
              g.addColorStop(0.0, `rgba(210, 118, 56, ${pf.a})`);
              g.addColorStop(0.50, `rgba(128, 56, 24, ${pf.a * 0.58})`);
              g.addColorStop(1.0, 'rgba(42, 16, 8, 0.0)');
            }
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        return new THREE.CanvasTexture(c);
      };

      this._bossGasTexWarm = makeCloudTex(false);
      this._bossGasTexRed  = makeCloudTex(true);
      this.bossCloudPool = [];
      this.bossCloudHead = 0;
      this._bossCloudWakeTimer = 0;
      for (let i = 0; i < 64; i++) {
        const isRed = (i % 3 === 0);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: isRed ? this._bossGasTexRed : this._bossGasTexWarm,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          fog: false,
          blending: isRed ? THREE.AdditiveBlending : THREE.NormalBlending,
        }));
        sp.visible = false;
        sp.renderOrder = 3;
        this.group.add(sp);
        this.bossCloudPool.push({
          sp,
          vel: new THREE.Vector3(),
          age: 99,
          maxAge: 1,
          s0: 30,
          s1: 120,
          baseOp: 0.45,
          spin: 0,
        });
      }
    }

    _spawnBossGasPuff(rx, ry, rz, vx, vy, vz, s0, s1, maxAge, baseOp) {
      if (!this.bossCloudPool || !this.bossCloudPool.length) return;
      const p = this.bossCloudPool[this.bossCloudHead];
      this.bossCloudHead = (this.bossCloudHead + 1) % this.bossCloudPool.length;
      p.sp.position.set(rx, ry, rz);
      p.vel.set(vx, vy, vz);
      p.age = 0;
      p.maxAge = maxAge;
      p.s0 = s0;
      p.s1 = s1;
      p.baseOp = baseOp;
      p.spin = (Math.random() - 0.5) * 1.15;
      p.sp.scale.set(s0, s0, 1);
      p.sp.material.rotation = Math.random() * Math.PI * 2;
      p.sp.material.opacity = 0;
      p.sp.visible = true;
    }

    // Dispara a ruptura cinematográfica de um tornado quando o KRAZOTH passa por ele!
    breakTornado(tornIdx, impactRelY, impactDir) {
      const t = this.tornados[tornIdx];
      if (!t || t.breakState !== 'intact') return false;
      t.breakState = 'breaking';
      t.breakTimer = 0;
      t.breakFrac = 0.02;
      const localH = THREE.MathUtils.clamp(((impactRelY - t.ry) / Math.max(200, t.height || 580)) + 0.5, 0.18, 0.82);
      if (t.breakUniforms) {
        t.breakUniforms.uBreakY.value = localH;
        t.breakUniforms.uBreakFrac.value = 0.02;
        if (impactDir && impactDir.lengthSq() > 0.001) {
          t.breakUniforms.uBreakDir.value.copy(impactDir).setY(0).normalize();
        } else {
          t.breakUniforms.uBreakDir.value.set(1, 0, 0);
        }
      }
      // Explosão volumétrica de gases densos e nuvens vermelhas sendo jogados para fora do funil partido!
      const dirX = t.breakUniforms ? t.breakUniforms.uBreakDir.value.x : 1;
      const dirZ = t.breakUniforms ? t.breakUniforms.uBreakDir.value.z : 0;
      for (let k = 0; k < 14; k++) {
        const ang = (k / 14) * Math.PI * 2 + Math.random() * 0.35;
        const spd = 34 + Math.random() * 58;
        const yOff = (Math.random() - 0.5) * 130;
        this._spawnBossGasPuff(
          t.rx + Math.cos(ang) * (t.midR * 0.7),
          impactRelY + yOff,
          t.rz + Math.sin(ang) * (t.midR * 0.7),
          Math.cos(ang) * spd + dirX * 42,
          (Math.random() - 0.5) * 32 + (yOff > 0 ? 14 : -14),
          Math.sin(ang) * spd + dirZ * 42,
          44 + Math.random() * 26,
          145 + Math.random() * 70,
          2.6 + Math.random() * 1.6,
          0.56
        );
      }
      // Dispara um relâmpago dramático no tornado que acabou de se partir!
      this.triggerLightningBolt(tornIdx);
      this.windShake = Math.max(this.windShake, 0.48 * this.interiorBlend);
      return true;
    }

    // Sincroniza contato + SOMBRAS PROJETADAS de todos os segmentos da Serpente/Tubarão com os mantos de nuvens e quebra dos tornados!
    updateBossInteraction(dt, elapsed, heroPos, bossPos, bossVel, bossRadius, active, serpPtsWorld) {
      if (!active || !heroPos || !bossPos || this.interiorBlend < 0.04) {
        this.uniforms.uBossActive.value = 0.0;
        this.uniforms.uSerpCount.value = 0.0;
        return;
      }
      const baseArenaY = this._arenaBaseSet ? this._arenaBaseY : heroPos.y;
      const rx = bossPos.x - heroPos.x;
      const ryDeck = bossPos.y - baseArenaY;
      const ryHero = bossPos.y - heroPos.y;
      const rz = bossPos.z - heroPos.z;
      this.uniforms.uBossRelPos.value.set(rx, ryDeck, rz);
      if (bossVel) this.uniforms.uBossVel.value.copy(bossVel);
      this.uniforms.uBossRadius.value = bossRadius || 115.0;
      this.uniforms.uBossActive.value = this.interiorBlend;

      const hasSerp = Array.isArray(serpPtsWorld) && serpPtsWorld.length >= 8;
      if (hasSerp) {
        const dst = this.uniforms.uSerpPts.value;
        for (let s = 0; s < 8; s++) {
          const sp = serpPtsWorld[s];
          dst[s].set(sp.x - heroPos.x, sp.y - baseArenaY, sp.z - heroPos.z);
        }
        this.uniforms.uSerpCount.value = 8.0;
      } else {
        this.uniforms.uSerpCount.value = 0.0;
      }

      // 1) Verifica passagem pelos tornados (na Serpente: checa TODOS os 8 pontos ao longo do corpo de 3 km!)
      if (this.tornados && this.tornados.length) {
        const hitRad = Math.max(95, (bossRadius || 115.0) * 0.92);
        for (let i = 0; i < this.tornados.length; i++) {
          const t = this.tornados[i];
          if (t.breakState !== 'intact') continue;
          if (hasSerp) {
            const pts = this.uniforms.uSerpPts.value;
            for (let s = 0; s < 8; s++) {
              const pRelY = pts[s].y + (baseArenaY - heroPos.y);
              if (Math.hypot(pts[s].x - t.rx, pts[s].z - t.rz) < (t.midR || 40) + hitRad && Math.abs(pRelY - t.ry) < (t.height || 580) * 0.55) {
                this.breakTornado(i, pRelY, bossVel);
                break;
              }
            }
          } else {
            const distH = Math.hypot(rx - t.rx, rz - t.rz);
            const dyT = Math.abs(ryHero - t.ry);
            if (distH < (t.midR || 40) + hitRad && dyT < (t.height || 580) * 0.55) {
              this.breakTornado(i, ryHero, bossVel);
            }
          }
        }
      }

      // 2) Gases densos e nuvens rodopiando fisicamente nos pontos onde o corpo corta o mar de nuvens (-175m) ou o teto (+175m)!
      this._bossCloudWakeTimer -= dt;
      if (this._bossCloudWakeTimer <= 0) {
        let pickX = rx, pickYHero = ryHero, pickYDeck = ryDeck, pickZ = rz;
        if (hasSerp) {
          const pts = this.uniforms.uSerpPts.value;
          const idx = Math.floor(Math.random() * 8);
          pickX = pts[idx].x;
          pickYDeck = pts[idx].y;
          pickYHero = pts[idx].y + (baseArenaY - heroPos.y);
          pickZ = pts[idx].z;
        }
        const nearDeck = Math.abs(pickYDeck - (-175.0)) < 135.0 || Math.abs(pickYDeck - 175.0) < 135.0;
        this._bossCloudWakeTimer = nearDeck ? 0.065 : 0.16;
        const vLen = bossVel ? Math.hypot(bossVel.x, bossVel.z) : 1;
        const dirX = (bossVel && vLen > 0.1) ? bossVel.x / vLen : 0;
        const dirZ = (bossVel && vLen > 0.1) ? bossVel.z / vLen : 1;
        const rightX = -dirZ, rightZ = dirX;
        const sideSign = Math.random() < 0.5 ? 1 : -1;
        const lateralOff = sideSign * (42 + Math.random() * 58);
        const backOff = (Math.random() - 0.35) * 95;
        this._spawnBossGasPuff(
          pickX + rightX * lateralOff - dirX * backOff,
          pickYHero + (Math.random() - 0.5) * 44,
          pickZ + rightZ * lateralOff - dirZ * backOff,
          rightX * sideSign * (28 + Math.random() * 32) - dirX * 18,
          (nearDeck ? (sideSign * 16 + (Math.random() - 0.5) * 18) : ((Math.random() - 0.5) * 16)),
          rightZ * sideSign * (28 + Math.random() * 32) - dirZ * 18,
          44 + Math.random() * 30,
          148 + Math.random() * 68,
          2.8 + Math.random() * 1.5,
          nearDeck ? 0.58 : 0.38
        );
      }
    }

    // 5D) RAIOS DE SOL VOLUMÉTRICOS 3D NA ÁREA CALMA DE JÚPITER (atravessando o ar tóxico denso entre teto e chão de nuvens!)
    buildCalmSunbeams() {
      this.calmSunbeamsGroup = new THREE.Group();
      this.calmSunbeamsGroup.visible = false;
      this.group.add(this.calmSunbeamsGroup);

      this.sunbeamUniforms = {
        uTime: this.uniforms.uTime,
        uInterior: this.uniforms.uInterior,
        uBeamAlpha: { value: 0.0 },
      };

      const beamMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        fog: false,
        uniforms: this.sunbeamUniforms,
        vertexShader: [
          'attribute float aBeamSeed;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'varying float vSeed;',
          'void main() {',
          '  vUv = uv;',
          '  vSeed = aBeamSeed;',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  vWPos = wp.xyz;',
          '  vWNorm = normalize(mat3(modelMatrix) * normal);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform float uInterior;',
          'uniform float uBeamAlpha;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'varying float vSeed;',
          'float sh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float sn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(sh(i),sh(i+vec2(1,0)),u.x),mix(sh(i+vec2(0,1)),sh(i+vec2(1,1)),u.x),u.y); }',
          'void main() {',
          '  if (uInterior < 0.02 || uBeamAlpha < 0.01) discard;',
          '  vec3 rel = vWPos - cameraPosition;',
          '  float dist = length(rel);',
          '  vec3 vDir = -rel / max(0.001, dist);',
          '  float ndv = abs(dot(normalize(vWNorm), vDir));',
          '  // Bordas super suaves (cilindro volumétrico de luz, ZERO quina dura!)',
          '  float edgeSoft = pow(clamp(ndv, 0.0, 1.0), 2.15);',
          '  float vFade = smoothstep(0.0, 0.24, vUv.y) * smoothstep(1.0, 0.78, vUv.y);',
          '  // Poeira e ar toxico denso derivando lentamente dentro dos raios de sol!',
          '  float streaks = sn(vec2(vUv.x * 9.0 + vSeed, vUv.y * 2.2 - uTime * 0.06)) * 0.6 + sn(vec2(vUv.x * 18.0 - uTime * 0.04, vUv.y * 5.0 + uTime * 0.09)) * 0.4;',
          '  float dustHaze = 0.52 + 0.48 * streaks;',
          '  float nearSoft = smoothstep(18.0, 85.0, dist);',
          '  float farFade  = 1.0 - smoothstep(1500.0, 2450.0, dist);',
          '  // Cor quente dos raios de sol atravessando gases toxicos de Jupiter (dourado-ambar com leve bloom nas nuvens!)',
          '  vec3 topSun   = vec3(1.42, 0.96, 0.50);',
          '  vec3 toxicAmb = vec3(1.08, 0.58, 0.22);',
          '  vec3 col = mix(toxicAmb, topSun, vUv.y) * dustHaze;',
          '  float alpha = edgeSoft * vFade * dustHaze * nearSoft * farFade * uBeamAlpha * uInterior * 0.30;',
          '  if (alpha < 0.004) discard;',
          '  gl_FragColor = vec4(col * alpha, alpha);',
          '}',
        ].join('\n'),
      });

      const beamSpecs = [
        { x:   0, z:   0, rTop: 42, rBot: 145, h: 560, seed: 1.1 },
        { x: -165, z: -120, rTop: 36, rBot: 125, h: 550, seed: 2.4 },
        { x:  185, z:  -95, rTop: 38, rBot: 132, h: 560, seed: 3.7 },
        { x: -290, z:  145, rTop: 44, rBot: 152, h: 570, seed: 4.9 },
        { x:  260, z:  180, rTop: 34, rBot: 118, h: 550, seed: 6.2 },
        { x:  -85, z:  295, rTop: 40, rBot: 138, h: 560, seed: 7.5 },
        { x:  110, z: -310, rTop: 46, rBot: 160, h: 580, seed: 8.8 },
        { x: -410, z: -240, rTop: 50, rBot: 165, h: 580, seed: 10.1 },
        { x:  420, z: -210, rTop: 45, rBot: 155, h: 575, seed: 11.4 },
        { x: -380, z:  360, rTop: 48, rBot: 162, h: 580, seed: 12.7 },
        { x:  390, z:  350, rTop: 44, rBot: 150, h: 570, seed: 14.0 },
        { x:    0, z: -480, rTop: 52, rBot: 172, h: 590, seed: 15.3 },
        { x:  540, z:   30, rTop: 48, rBot: 164, h: 580, seed: 16.6 },
        { x: -530, z:   40, rTop: 46, rBot: 158, h: 575, seed: 17.9 },
      ];
      for (let i = 0; i < beamSpecs.length; i++) {
        const b = beamSpecs[i];
        const g = new THREE.CylinderGeometry(b.rTop, b.rBot, b.h, 24, 6, true);
        const seeds = new Float32Array(g.attributes.position.count).fill(b.seed);
        g.setAttribute('aBeamSeed', new THREE.BufferAttribute(seeds, 1));
        const m = new THREE.Mesh(g, beamMat);
        m.position.set(b.x, 12, b.z);
        // Inclinação cinematográfica dos raios de sol entrando pelas fendas das nuvens!
        m.rotation.set(0.26, 0, -0.18);
        m.frustumCulled = false;
        m.renderOrder = 3;
        this.calmSunbeamsGroup.add(m);
      }
    }

    // Reposiciona a âncora interna sem salto visual das nuvens durante a saída pelo topo de Júpiter
    seamlessShift(newHeroPos) {
      if (newHeroPos && this._lastHeroPos) {
        this._lastHeroPos.copy(newHeroPos);
        this._hasHeroPos = true;
      }
    }

    triggerLightningBolt(tornIdx) {
      const bolt = this.bolts.find((b) => b.age >= b.dur) || this.bolts[Math.floor(Math.random() * this.bolts.length)];
      const tA = this.tornados[tornIdx % this.tornados.length];
      const tB = this.tornados[(tornIdx + 1 + Math.floor(Math.random() * 2)) % this.tornados.length];
      const modeR = Math.random();

      let pStart, pEnd;
      // Na Área Calma de Júpiter: relâmpagos acontecem APENAS lá no horizonte distante (950m..1850m) iluminando o céu ao longe!
      if ((this.calmZoneFactor || 0) > 0.30) {
        const aH = Math.random() * Math.PI * 2;
        const dH = 980 + Math.random() * 880;
        const baseH = new THREE.Vector3(Math.cos(aH) * dH, 55 + (Math.random() - 0.5) * 140, Math.sin(aH) * dH);
        pStart = baseH.clone().add(new THREE.Vector3((Math.random() - 0.5) * 110, 150 + Math.random() * 120, (Math.random() - 0.5) * 110));
        pEnd   = baseH.clone().add(new THREE.Vector3((Math.random() - 0.5) * 150, -145 - Math.random() * 110, (Math.random() - 0.5) * 150));
      } else if (modeR < 0.42) {
        const hMid = -55 + Math.random() * 195;
        pStart = tA.mesh.position.clone().setY(hMid).add(new THREE.Vector3((Math.random() - 0.5) * 45, 0, (Math.random() - 0.5) * 45));
        pEnd   = tB.mesh.position.clone().setY(hMid + (Math.random() - 0.5) * 55).add(new THREE.Vector3((Math.random() - 0.5) * 45, 0, (Math.random() - 0.5) * 45));
      } else if (modeR < 0.78) {
        pStart = tA.mesh.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 75, 145 + Math.random() * 90, (Math.random() - 0.5) * 75));
        pEnd   = tA.mesh.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 90, -125 - Math.random() * 80, (Math.random() - 0.5) * 90));
      } else {
        const aR = Math.random() * Math.PI * 2;
        const dR = 160 + Math.random() * 440;
        const baseP = new THREE.Vector3(Math.cos(aR) * dR, 40 + (Math.random() - 0.5) * 140, Math.sin(aR) * dR);
        pStart = baseP.clone().add(new THREE.Vector3((Math.random() - 0.5) * 60, 75 + Math.random() * 65, (Math.random() - 0.5) * 60));
        pEnd   = baseP.clone().add(new THREE.Vector3((Math.random() - 0.5) * 95, -75 - Math.random() * 75, (Math.random() - 0.5) * 95));
      }

      const arr = bolt.geo.attributes.position.array;
      let cursor = 0;
      const pushSeg = (a, b) => {
        if (cursor + 6 > arr.length) return;
        arr[cursor++] = a.x; arr[cursor++] = a.y; arr[cursor++] = a.z;
        arr[cursor++] = b.x; arr[cursor++] = b.y; arr[cursor++] = b.z;
      };

      const segs = 20;
      let prev = pStart.clone();
      for (let s = 1; s <= segs; s++) {
        const f = s / segs;
        const next = new THREE.Vector3().lerpVectors(pStart, pEnd, f);
        if (s < segs) {
          next.x += (Math.random() - 0.5) * 19;
          next.y += (Math.random() - 0.5) * 14;
          next.z += (Math.random() - 0.5) * 19;
        }
        pushSeg(prev, next);
        if (s === 3 || s === 7 || s === 11 || s === 15) {
          let bp = next.clone();
          const bDir = new THREE.Vector3((Math.random() - 0.5) * 46, modeR < 0.42 ? (Math.random() - 0.5) * 32 : (-26 - Math.random() * 22), (Math.random() - 0.5) * 46);
          for (let k = 0; k < 4; k++) {
            const bn = bp.clone().addScaledVector(bDir, 0.30).add(new THREE.Vector3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 10));
            pushSeg(bp, bn);
            bp = bn;
          }
        }
        prev = next;
      }
      bolt.geo.setDrawRange(0, cursor / 3);
      bolt.geo.attributes.position.needsUpdate = true;
      bolt.age = 0;
      bolt.dur = 0.12 + Math.random() * 0.18;
      bolt.line.visible = true;
      bolt.mat.color.setHex(bolt.isWarm ? 0xffb66c : 0xfff0d8);
      bolt.mat.opacity = 0.88;

      const midBolt = new THREE.Vector3().addVectors(pStart, pEnd).multiplyScalar(0.5);
      this._flashChannel = (this._flashChannel + 1) & 1;
      const colHex = bolt.isWarm ? 0xe58e4a : 0xf2dfc8;
      if (this._flashChannel === 0) {
        this.lightningFlash = Math.max(this.lightningFlash, 0.72 + Math.random() * 0.24);
        this.uniforms.uFlashPos.value.copy(midBolt);
        this.uniforms.uFlashColor.value.setHex(colHex);
        this.flashLight.color.setHex(colHex);
        this.flashLight.position.copy(midBolt).multiplyScalar(0.45);
      } else {
        this.lightningFlash2 = Math.max(this.lightningFlash2 || 0, 0.72 + Math.random() * 0.24);
        this.uniforms.uFlashPos2.value.copy(midBolt);
        this.uniforms.uFlashColor2.value.setHex(colHex);
        if (this.flashLight2) {
          this.flashLight2.color.setHex(colHex);
          this.flashLight2.position.copy(midBolt).multiplyScalar(0.45);
        }
      }
    }

    // Dispara um RAIO DIRETO DAS NUVENS ATINGINDO O PLAYER EM (0, 1.05, 0)!
    triggerHeroLightningStrike() {
      const bolt = this.bolts.find((b) => b.age >= b.dur) || this.bolts[0];
      const pStart = new THREE.Vector3((Math.random() - 0.5) * 32, 165 + Math.random() * 65, (Math.random() - 0.5) * 32);
      const pEnd   = new THREE.Vector3(0, 1.05, 0);

      const arr = bolt.geo.attributes.position.array;
      let cursor = 0;
      const pushSeg = (a, b) => {
        if (cursor + 6 > arr.length) return;
        arr[cursor++] = a.x; arr[cursor++] = a.y; arr[cursor++] = a.z;
        arr[cursor++] = b.x; arr[cursor++] = b.y; arr[cursor++] = b.z;
      };

      const segs = 22;
      let prev = pStart.clone();
      for (let s = 1; s <= segs; s++) {
        const f = s / segs;
        const next = new THREE.Vector3().lerpVectors(pStart, pEnd, f);
        if (s < segs) {
          const jitter = (1.0 - f) * 14.0 + 0.6;
          next.x += (Math.random() - 0.5) * jitter;
          next.y += (Math.random() - 0.5) * jitter * 0.4;
          next.z += (Math.random() - 0.5) * jitter;
        }
        pushSeg(prev, next);
        if (s === 5 || s === 10 || s === 14 || s === 18) {
          let bp = next.clone();
          const bDir = new THREE.Vector3((Math.random() - 0.5) * 28, -22 - Math.random() * 14, (Math.random() - 0.5) * 28);
          for (let k = 0; k < 3; k++) {
            const bn = bp.clone().addScaledVector(bDir, 0.28).add(new THREE.Vector3((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 5));
            pushSeg(bp, bn);
            bp = bn;
          }
        }
        prev = next;
      }
      bolt.geo.setDrawRange(0, cursor / 3);
      bolt.geo.attributes.position.needsUpdate = true;
      bolt.age = 0;
      bolt.dur = 0.42;
      bolt.line.visible = true;
      bolt.mat.color.setHex(0xffe640);
      bolt.mat.opacity = 1.0;

      // Posiciona o RAIO VOLUMÉTRICO GIGANTE AMARELADO (espesso + brilho dourado!) acertando direto no herói!
      if (this.heroBoltGroup && this.heroBoltSegs && this.heroBoltSegs.length) {
        const upAxis = new THREE.Vector3(0, 1, 0);
        const dir = new THREE.Vector3();
        const mid = new THREE.Vector3();
        let prev3 = pStart.clone();
        const nS = this.heroBoltSegs.length;
        for (let i = 0; i < nS; i++) {
          const f = (i + 1) / nS;
          const next3 = new THREE.Vector3().lerpVectors(pStart, pEnd, f);
          if (i < nS - 1) {
            const jit = (1.0 - f) * 10.5 + 0.55;
            next3.x += (Math.random() - 0.5) * jit;
            next3.z += (Math.random() - 0.5) * jit;
          }
          dir.subVectors(next3, prev3);
          const len = Math.max(0.1, dir.length());
          mid.addVectors(prev3, next3).multiplyScalar(0.5);
          const q = new THREE.Quaternion().setFromUnitVectors(upAxis, dir.clone().normalize());
          const radCore = THREE.MathUtils.lerp(1.45, 0.42, f);
          const radHalo = radCore * 3.1;
          const seg = this.heroBoltSegs[i];
          seg.core.position.copy(mid); seg.core.quaternion.copy(q); seg.core.scale.set(radCore, len * 1.04, radCore);
          seg.halo.position.copy(mid); seg.halo.quaternion.copy(q); seg.halo.scale.set(radHalo, len * 1.06, radHalo);
          prev3 = next3;
        }
        this.heroBoltAge = 0;
        this.heroBoltDur = 0.44;
        this.heroBoltGroup.visible = true;
        this.heroBoltCoreMat.opacity = 1.0;
        this.heroBoltHaloMat.opacity = 0.72;
      }

      this.lightningFlash = 1.65;
      this.heroStrikeFlash = 1.0;
      this.uniforms.uFlashPos.value.set(0, 12, 0);
      this.uniforms.uFlashColor.value.setHex(0xffdf4a);
      if (this.flashLight) {
        this.flashLight.color.setHex(0xffe048);
        this.flashLight.position.set(0, 6, 0);
      }
      this.heroStrikeEvent = true;
      this.windShake = Math.max(this.windShake, 0.92);
    }

    update(dt, elapsed, heroPos, jupCenter, jupRadius, spaceBlend, lockInterior) {
      if (!jupCenter || spaceBlend < 0.22) {
        this.approachBlend = THREE.MathUtils.lerp(this.approachBlend, 0, 1 - Math.exp(-5 * dt));
        this.interiorBlend = THREE.MathUtils.lerp(this.interiorBlend, 0, 1 - Math.exp(-5 * dt));
        this.transitionBlur = 0;
        this.wetLens = 0;
        this.windShake = 0;
        this.nearTornadoIntensity = 0;
        this.nearestTornadoDist = 9999;
        this.subCloudFactor = 0;
        this._arenaBaseSet = false;
        this.windPush.set(0, 0, 0);
        this.group.visible = false;
        this.approachGroup.visible = false;
        if (this.stormWarmLightA) this.stormWarmLightA.intensity = 0;
        if (this.stormWarmLightB) this.stormWarmLightB.intensity = 0;
        if (this.flashLight) this.flashLight.intensity = 0;
        return;
      }

      const toHero = (this._tmpToHero || (this._tmpToHero = new THREE.Vector3())).subVectors(heroPos, jupCenter);
      const dist = toHero.length();
      const altJup = dist - jupRadius;
      const outN = dist > 1 ? toHero.divideScalar(dist) : toHero.set(0, 1, 0);
      const relY = lockInterior && this._arenaBaseSet
        ? (heroPos.y - this._arenaBaseY)
        : (heroPos.y - jupCenter.y);
      const climbT = THREE.MathUtils.clamp((relY - 2600) / 1100, 0, 1);
      this.upExitBoost = 1.0 + climbT * 4.8;
      // Só sai para o espaço ao subir muito propositalmente (+3400m acima da arena!), evitando saída acidental em voo normal!
      this.topExitReady = (this.interiorBlend > 0.42 && relY >= 3400);

      const targetApproach = (1.0 - THREE.MathUtils.smoothstep(altJup, 120, 2600)) * THREE.MathUtils.smoothstep(spaceBlend, 0.30, 0.82);
      // Dentro de Júpiter (lockInterior), usa altitude relativa ao ponto de entrada (_arenaBaseY) — zero bug ao entrar pelos polos!
      const rawInterior = lockInterior
        ? (1.0 - THREE.MathUtils.smoothstep(relY, 3300, 4400))
        : (1.0 - THREE.MathUtils.smoothstep(altJup, -120, 620));
      const targetInterior = rawInterior * THREE.MathUtils.smoothstep(spaceBlend, 0.42, 0.85);

      this.approachBlend = THREE.MathUtils.lerp(this.approachBlend, targetApproach, 1 - Math.exp(-2.6 * dt));
      this.interiorBlend = THREE.MathUtils.lerp(this.interiorBlend, targetInterior, 1 - Math.exp(-2.3 * dt));

      const passPeak = (lockInterior ? 0.0 : Math.exp(-Math.pow((altJup - 160) / 360, 2.0))) * THREE.MathUtils.smoothstep(spaceBlend, 0.38, 0.85);
      const gustWave = Math.max(0, Math.sin(elapsed * 0.72) * 0.55 + Math.sin(elapsed * 1.95 + 1.4) * 0.45);
      const blurPulse = Math.pow(Math.max(0, Math.sin(elapsed * 0.46 + Math.sin(elapsed * 0.21) * 2.1)), 3.0);

      const targetBlur = THREE.MathUtils.clamp(
        passPeak * 0.72 + this.interiorBlend * (0.015 + blurPulse * 0.16 + gustWave * 0.05),
        0, 1
      );
      this.transitionBlur = THREE.MathUtils.lerp(this.transitionBlur, targetBlur, 1 - Math.exp(-4.0 * dt));

      if (passPeak > 0.15 || this.interiorBlend > 0.15) {
        const wetRate = passPeak * 1.4 + this.interiorBlend * (0.55 + gustWave * 0.85);
        this.wetLens = Math.min(0.95, this.wetLens + dt * wetRate);
        if (this.interiorBlend > 0.5 && passPeak < 0.2) {
          const desiredWet = 0.48 + gustWave * 0.40;
          this.wetLens = THREE.MathUtils.lerp(this.wetLens, desiredWet, 1 - Math.exp(-2.2 * dt));
        }
      } else {
        this.wetLens = Math.max(0.0, this.wetLens - dt * 0.32);
      }

      this.windShake = (passPeak * 0.09 + this.interiorBlend * (0.014 + gustWave * 0.026));

      const showApp = this.approachBlend > 0.015 && this.interiorBlend < 0.72;
      this.approachGroup.visible = showApp;
      if (showApp && this.approachUniforms) {
        this.approachGroup.position.copy(heroPos);
        const upY = this._tmpUpY || (this._tmpUpY = new THREE.Vector3(0, 1, 0));
        const qAlign = (this._tmpQAlign || (this._tmpQAlign = new THREE.Quaternion())).setFromUnitVectors(upY, outN);
        this.approachGroup.quaternion.copy(qAlign);
        this.approachUniforms.uTimeA.value = elapsed;
        this.approachUniforms.uAlphaA.value = this.approachBlend * (1.0 - THREE.MathUtils.smoothstep(this.interiorBlend, 0.25, 0.72));
        this.approachUniforms.uDepthA.value = THREE.MathUtils.clamp(1.0 - altJup / 3200, 0, 1);
      }

      this.group.visible = this.interiorBlend > 0.015;
      if (!this.group.visible) {
        this._hasHeroPos = false;
        this._calmAnchorSet = false;
        this._arenaBaseSet = false;
        this.subCloudFactor = 0;
        this.calmZoneFactor = 0;
        this.calmCloudBloom = 0;
        this.uniforms.uCalmZone.value = 0;
        if (this.calmSunbeamsGroup) this.calmSunbeamsGroup.visible = false;
        this.nearTornadoIntensity = 0;
        this.nearestTornadoDist = 9999;
        this.windPush.set(0, 0, 0);
        if (this.stormWarmLightA) this.stormWarmLightA.intensity = 0;
        if (this.stormWarmLightB) this.stormWarmLightB.intensity = 0;
        if (this.flashLight) this.flashLight.intensity = 0;
        if (this.flashLight2) this.flashLight2.intensity = 0;
        return;
      }

      // Âncora da ÁREA CALMA DE JÚPITER (Santuário Calmo colossal de ~1.64km de diâmetro visível na direção luminosa no horizonte!)
      if (!this._calmAnchorSet && this.interiorBlend > 0.35) {
        this._calmAnchorSet = true;
        // Posicionada a ~960m na direção da luz dourada do horizonte (fácil de avistar os raios de sol e voar até lá!)
        this.calmCenterWorld.set(heroPos.x + 230, heroPos.y, heroPos.z - 930);
      }
      const dCalm = this._calmAnchorSet ? Math.hypot(heroPos.x - this.calmCenterWorld.x, heroPos.z - this.calmCenterWorld.z) : 9999;
      const tgtCalm = this._calmAnchorSet ? (1.0 - THREE.MathUtils.smoothstep(dCalm, 680, 1080)) : 0.0;
      this.calmZoneFactor = THREE.MathUtils.lerp(this.calmZoneFactor || 0, tgtCalm, 1 - Math.exp(-1.8 * dt));
      this.uniforms.uCalmZone.value = this.calmZoneFactor;
      this.calmCloudBloom = this.calmZoneFactor * this.interiorBlend * 0.34;
      // Posiciona os 14 RAIOS DE SOL VOLUMÉTRICOS 3D no Santuário Calmo (visíveis até de longe no horizonte guiando o jogador!)
      if (this.calmSunbeamsGroup && this.sunbeamUniforms) {
        const showBeams = this._calmAnchorSet && this.interiorBlend > 0.12 && dCalm < 2350;
        this.calmSunbeamsGroup.visible = showBeams;
        if (showBeams) {
          this.calmSunbeamsGroup.position.set(this.calmCenterWorld.x - heroPos.x, 0, this.calmCenterWorld.z - heroPos.z);
          // Ficam visíveis como farol dourado ao longe e atingem esplendor pleno ao entrar na área calma!
          const distVis = 1.0 - THREE.MathUtils.smoothstep(dCalm, 1450, 2350);
          this.sunbeamUniforms.uBeamAlpha.value = (0.46 + 0.54 * this.calmZoneFactor) * distVis;
        }
      }
      // Reduz umidade da lente e tremor de tempestade dentro da área calma
      const stormMask = 1.0 - this.calmZoneFactor;
      this.wetLens *= (0.20 + 0.80 * stormMask);
      this.windShake *= (0.08 + 0.92 * stormMask);

      let dHx = 0, dHy = 0, dHz = 0;
      if (!this._hasHeroPos) {
        this._lastHeroPos.copy(heroPos);
        this._hasHeroPos = true;
      } else {
        dHx = heroPos.x - this._lastHeroPos.x;
        dHy = heroPos.y - this._lastHeroPos.y;
        dHz = heroPos.z - this._lastHeroPos.z;
        if (dHx * dHx + dHy * dHy + dHz * dHz > 900 * 900) {
          this.resetStormLayout();
          this._lastHeroPos.copy(heroPos);
          this._hasHeroPos = true;
          dHx = 0; dHy = 0; dHz = 0;
        } else {
          this._lastHeroPos.copy(heroPos);
        }
      }

      this._cloudShift.x -= dHx;
      this._cloudShift.y -= dHy;
      this._cloudShift.z -= dHz;
      this.uniforms.uStormShift.value.copy(this._cloudShift);

      this.group.position.copy(heroPos);
      // Fixa a altitude mundial dos mantos de nuvens (deckGroup) em relação à altitude de entrada _arenaBaseY!
      // Assim é possível MERGULHAR e SOBREVOAR EMBAIXO das nuvens/gases inferiores (-175m) vendo o teto de nuvens acima!
      if (!this._arenaBaseSet && this.interiorBlend > 0.18) {
        this._arenaBaseSet = true;
        this._arenaBaseY = heroPos.y;
      }
      const baseArenaY = this._arenaBaseSet ? this._arenaBaseY : heroPos.y;
      if (this.deckGroup) {
        this.deckGroup.position.y = THREE.MathUtils.clamp(baseArenaY - heroPos.y, -1550, 1550);
      }
      this.cloudFloorWorldY = baseArenaY - 175.0;
      this.cloudCeilWorldY = baseArenaY + 175.0;
      // subCloudFactor: 0 acima do manto inferior, 1.0 quando sobrevoando embaixo das nuvens inferiores!
      const tgtSubCloud = (1.0 - THREE.MathUtils.smoothstep(heroPos.y, this.cloudFloorWorldY - 165.0, this.cloudFloorWorldY - 12.0)) * this.interiorBlend;
      this.subCloudFactor = THREE.MathUtils.lerp(this.subCloudFactor || 0, tgtSubCloud, 1 - Math.exp(-3.6 * dt));

      this.uniforms.uTime.value = elapsed;
      this.uniforms.uInterior.value = this.interiorBlend;
      this.uniforms.uApproach.value = this.approachBlend;

      const subDarkMul = THREE.MathUtils.lerp(1.0, 0.34, this.subCloudFactor);
      if (this.stormWarmLightA) this.stormWarmLightA.intensity = this.interiorBlend * (1.48 + 0.18 * Math.sin(elapsed * 1.4)) * subDarkMul;
      if (this.stormWarmLightB) this.stormWarmLightB.intensity = this.interiorBlend * (1.06 + 0.14 * Math.cos(elapsed * 1.1)) * subDarkMul;

      const ARENA_HALF = 1850;
      const ARENA_SPAN = ARENA_HALF * 2;
      let vortexPushX = 0, vortexPushY = 0, vortexPushZ = 0, nearVortexShake = 0;
      let maxDamageProx = 0;
      let minTornDist = 9999;
      for (let i = 0; i < this.tornados.length; i++) {
        const t = this.tornados[i];
        t.rx += t.driftX * dt - dHx;
        t.ry += -dHy * 0.48;
        t.rz += t.driftZ * dt - dHz;
        if (t.rx >  ARENA_HALF) t.rx -= ARENA_SPAN;
        else if (t.rx < -ARENA_HALF) t.rx += ARENA_SPAN;
        if (t.rz >  ARENA_HALF) t.rz -= ARENA_SPAN;
        else if (t.rz < -ARENA_HALF) t.rz += ARENA_SPAN;
        t.ry = THREE.MathUtils.clamp(t.ry, -260, 260);
        t.mesh.position.set(t.rx, t.ry, t.rz);

        // Máquina de estados da animação do tornado se quebrando quando o KRAZOTH atravessa!
        if (t.breakState === 'breaking') {
          t.breakTimer += dt;
          t.breakFrac = THREE.MathUtils.clamp(t.breakTimer / 2.35, 0.0, 1.0);
          if (t.breakUniforms) t.breakUniforms.uBreakFrac.value = t.breakFrac;
          if (t.breakTimer >= 2.35) {
            t.breakState = 'broken';
            t.breakTimer = 0;
            t.breakFrac = 1.0;
            if (t.breakUniforms) t.breakUniforms.uBreakFrac.value = 1.0;
            t.mesh.visible = false;
          }
        } else if (t.breakState === 'broken') {
          t.breakTimer += dt;
          t.mesh.visible = false;
          if (t.breakTimer >= 5.5) {
            t.breakState = 'reforming';
            t.breakTimer = 0;
            t.mesh.visible = true;
          }
        } else if (t.breakState === 'reforming') {
          t.breakTimer += dt;
          t.breakFrac = THREE.MathUtils.clamp(1.0 - t.breakTimer / 5.0, 0.0, 1.0);
          if (t.breakUniforms) t.breakUniforms.uBreakFrac.value = t.breakFrac;
          if (t.breakTimer >= 5.0) {
            t.breakState = 'intact';
            t.breakTimer = 0;
            t.breakFrac = 0.0;
            if (t.breakUniforms) t.breakUniforms.uBreakFrac.value = 0.0;
          }
        }
        // Na Área Calma de Júpiter: dissolve tornados internos suavemente (ZERO tornados dentro da zona calma!)
        const tWorldX = heroPos.x + t.rx;
        const tWorldZ = heroPos.z + t.rz;
        const tCalmDist = this._calmAnchorSet ? Math.hypot(tWorldX - this.calmCenterWorld.x, tWorldZ - this.calmCenterWorld.z) : 9999;
        const calmTornFade = this._calmAnchorSet ? THREE.MathUtils.smoothstep(tCalmDist, 620, 960) : 1.0;
        if (t.breakUniforms && t.breakUniforms.uCalmFade) {
          t.breakUniforms.uCalmFade.value = calmTornFade * (1.0 - this.calmZoneFactor * 0.96);
        }
        if (t.breakState !== 'broken') {
          t.mesh.visible = (calmTornFade * (1.0 - this.calmZoneFactor * 0.96)) > 0.03;
        }
        const activeStr = Math.max(0.0, 1.0 - (t.breakFrac || 0) * 1.45) * calmTornFade * (1.0 - this.calmZoneFactor);
        if (activeStr <= 0.02) continue;

        const distHoriz = Math.hypot(t.rx, t.rz);
        if (distHoriz < minTornDist) minTornDist = distHoriz;
        const damageR = Math.max(155, t.midR * 3.8);
        if (distHoriz < damageR) {
          const dProx = THREE.MathUtils.clamp(1.0 - (distHoriz - t.midR * 0.85) / Math.max(20, damageR - t.midR * 0.85), 0, 1) * activeStr;
          if (dProx > maxDamageProx) maxDamageProx = dProx;
        }
        // TORNADOS PUXANDO O HERÓI (vórtice real: sucção radial forte pro olho + giro tangencial + corrente vertical!)
        const influenceR = Math.max(210, t.midR * 4.5);
        if (distHoriz < influenceR && distHoriz > 1.2) {
          const prox = (1.0 - distHoriz / influenceR) * activeStr;
          const invD = 1.0 / distHoriz;
          const swirlSign = t.spinSpd >= 0 ? 1.0 : -1.0;
          const inX = t.rx * invD;
          const inZ = t.rz * invD;
          const tangX = (-t.rz * invD) * swirlSign;
          const tangZ = ( t.rx * invD) * swirlSign;
          const pullForce = Math.pow(prox, 1.45) * 44.0 * this.interiorBlend;
          const swirlForce = prox * prox * 26.0 * this.interiorBlend;
          vortexPushX += inX * pullForce + tangX * swirlForce;
          vortexPushZ += inZ * pullForce + tangZ * swirlForce;
          vortexPushY += (prox * 7.5 + Math.sin(elapsed * 4.5 + i) * 4.0 * prox) * this.interiorBlend;
          nearVortexShake = Math.max(nearVortexShake, prox * 0.12 * this.interiorBlend);
        }
      }
      // Atualiza plumas de gás denso estilhaçado dos tornados + nuvens deslocadas pelo KRAZOTH!
      if (this.bossCloudPool) {
        for (let i = 0; i < this.bossCloudPool.length; i++) {
          const p = this.bossCloudPool[i];
          if (p.age >= p.maxAge) continue;
          p.age += dt;
          if (p.age >= p.maxAge) { p.sp.visible = false; continue; }
          const t = p.age / p.maxAge;
          p.sp.position.x += p.vel.x * dt - dHx;
          p.sp.position.y += p.vel.y * dt - dHy;
          p.sp.position.z += p.vel.z * dt - dHz;
          p.vel.multiplyScalar(Math.max(0.25, 1.0 - dt * 0.55));
          const sc = THREE.MathUtils.lerp(p.s0, p.s1, Math.pow(t, 0.72));
          p.sp.scale.set(sc, sc, 1);
          p.sp.material.rotation += p.spin * dt;
          const fade = Math.min(1.0, t / 0.14) * Math.pow(1.0 - t, 1.45);
          p.sp.material.opacity = fade * p.baseOp * this.interiorBlend;
        }
      }
      this.nearestTornadoDist = minTornDist;
      this.nearTornadoIntensity = maxDamageProx * THREE.MathUtils.smoothstep(this.interiorBlend, 0.25, 0.75);
      // ESCURIDÃO DENTRO DO TORNADO (reduzida para não deixar a tela toda opaca/preta!)
      const rawTornDark = THREE.MathUtils.clamp(1.0 - (minTornDist - 22.0) / 110.0, 0, 1) * this.interiorBlend * 0.48;
      this.insideTornadoDarkness = THREE.MathUtils.lerp(this.insideTornadoDarkness || 0, rawTornDark, 1 - Math.exp(-5.0 * dt));
      this.windShake = Math.max(this.windShake, nearVortexShake);

      // SUPERFÍCIE ABISSAL DE JÚPITER BEM ABAIXO DAS NUVENS INFERIORES: permite sobrevoar livremente embaixo do mar de gases (-175m até -1450m)!
      const floorYWorld = baseArenaY - 1450;
      this.deepFloorY = floorYWorld;
      const altAboveFloor = heroPos.y - floorYWorld;
      const deepProg = THREE.MathUtils.clamp(1.0 - altAboveFloor / 620.0, 0, 1) * this.interiorBlend;
      this.deepPressure = THREE.MathUtils.lerp(this.deepPressure || 0, deepProg, 1 - Math.exp(-4.0 * dt));
      this.deepFlightSlow = THREE.MathUtils.lerp(1.0, 0.72, Math.pow(this.deepPressure, 1.15));
      this.deepGasObscure = THREE.MathUtils.smoothstep(this.deepPressure, 0.72, 1.0) * 0.16;
      if (this.deepFloorMesh && this.deepFloorUniforms) {
        const showFloor = this.interiorBlend > 0.25 && altAboveFloor < 1350;
        this.deepFloorMesh.visible = showFloor;
        if (showFloor) {
          this.deepFloorMesh.position.set(0, floorYWorld - heroPos.y, 0);
          this.deepFloorUniforms.uTimeF.value = elapsed;
          this.deepFloorUniforms.uAlphaF.value = THREE.MathUtils.smoothstep(1350 - altAboveFloor, 0, 750) * this.interiorBlend;
          this.deepFloorUniforms.uShiftF.value.set(heroPos.x, heroPos.z);
        }
      }
      // Sem pressão/parede empurrando o jogador nas profundezas abissais: voo 100% livre!

      // Atualiza fade do RAIO VOLUMÉTRICO AMARELADO no herói!
      this.heroStrikeFlash = Math.max(0, (this.heroStrikeFlash || 0) - dt * 3.4);
      if (this.heroBoltGroup && this.heroBoltGroup.visible) {
        this.heroBoltAge += dt;
        if (this.heroBoltAge >= this.heroBoltDur) {
          this.heroBoltGroup.visible = false;
        } else {
          const f = 1.0 - this.heroBoltAge / this.heroBoltDur;
          const flick = 0.65 + 0.35 * Math.sin(elapsed * 140.0);
          this.heroBoltCoreMat.opacity = f * flick;
          this.heroBoltHaloMat.opacity = f * flick * 0.72;
        }
      }

      if (this.horizonTornados) {
        for (let i = 0; i < this.horizonTornados.length; i++) {
          const ht = this.horizonTornados[i];
          const a = ht.ang + elapsed * ht.spd;
          ht.mesh.position.set(Math.cos(a) * ht.dist, ht.yOff, Math.sin(a) * ht.dist);
        }
      }

      if (this.interiorBlend > 0.55 && this.calmZoneFactor < 0.35) {
        const strikeRate = 1.0 + this.nearTornadoIntensity * 1.1;
        this.heroStrikeCooldown -= dt * strikeRate;
        if (this.heroStrikeCooldown <= 0) {
          this.heroStrikeCooldown = 8.5 + Math.random() * 7.5;
          this.triggerHeroLightningStrike();
        }
      } else {
        this.heroStrikeCooldown = Math.max(this.heroStrikeCooldown, 3.8);
      }

      this.boltTimer -= dt;
      if (this.boltTimer <= 0 && this.interiorBlend > 0.20) {
        // Na Área Calma os relâmpagos continuam acontecendo com cadência serena lá no horizonte distante!
        this.boltTimer = this.calmZoneFactor > 0.35 ? (0.45 + Math.random() * 0.85) : (0.10 + Math.random() * 0.36);
        const burstCount = (this.calmZoneFactor < 0.35 && Math.random() < 0.32) ? 2 : 1;
        for (let bb = 0; bb < burstCount; bb++) {
          const pick = Math.floor(Math.random() * this.tornados.length);
          this.triggerLightningBolt(pick);
        }
      }
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 5.2);
      this.lightningFlash2 = Math.max(0, (this.lightningFlash2 || 0) - dt * 5.2);
      this.uniforms.uFlash.value = this.lightningFlash;
      this.uniforms.uFlash2.value = this.lightningFlash2;
      if (this.flashLight) this.flashLight.intensity = this.lightningFlash * 4.4 * this.interiorBlend;
      if (this.flashLight2) this.flashLight2.intensity = this.lightningFlash2 * 4.4 * this.interiorBlend;

      for (let i = 0; i < this.bolts.length; i++) {
        const b = this.bolts[i];
        if (b.line.visible) {
          b.age += dt;
          if (b.age >= b.dur) {
            b.line.visible = false;
            b.mat.opacity = 0;
          } else {
            const flick = 0.52 + 0.48 * Math.sin(elapsed * 125 + i * 7);
            b.mat.opacity = (1.0 - b.age / b.dur) * flick * this.interiorBlend * 0.86;
          }
        }
      }

      const stormRainMask = Math.max(0.0, 1.0 - this.calmZoneFactor * 1.18) * (1.0 - (this.subCloudFactor || 0) * 0.72);
      if (this.rainLines && this.rainMeta) {
        this.rainMat.opacity = THREE.MathUtils.clamp(this.interiorBlend * (0.58 + (this.nearTornadoIntensity || 0) * 0.14) * stormRainMask, 0, 0.72);
        this.rainLines.visible = this.interiorBlend > 0.03 && stormRainMask > 0.02;
        if (this.rainLines.visible) {
          const rAttr = this.rainLines.geometry.attributes.position;
          const rArr = rAttr.array;
          const tornBoost = 1.0 + (this.nearTornadoIntensity || 0) * 0.55;
          const windTiltX = (26.0 + gustWave * 30.0) * tornBoost;
          const windTiltZ = Math.sin(elapsed * 0.5) * 14.0 * tornBoost;
          for (let i = 0; i < this.rainMeta.length; i++) {
            const rm = this.rainMeta[i];
            rm.y -= rm.spd * tornBoost * dt;
            rm.x += (rm.driftX + windTiltX * 0.45) * dt;
            rm.z += (rm.driftZ + windTiltZ * 0.45) * dt;
            if (rm.y < -65) rm.y += 130;
            if (rm.x > 145) rm.x -= 290; else if (rm.x < -145) rm.x += 290;
            if (rm.z > 145) rm.z -= 290; else if (rm.z < -145) rm.z += 290;
            const idx = i * 6;
            rArr[idx]     = rm.x;
            rArr[idx + 1] = rm.y;
            rArr[idx + 2] = rm.z;
            rArr[idx + 3] = rm.x - (rm.driftX + windTiltX * 0.45) * 0.055;
            rArr[idx + 4] = rm.y + rm.len * (1.0 + (this.nearTornadoIntensity || 0) * 0.35);
            rArr[idx + 5] = rm.z - (rm.driftZ + windTiltZ * 0.45) * 0.055;
          }
          rAttr.needsUpdate = true;
        }
      }

      // Atualiza filetes finos de corrente de vento (desligados dentro da Área Calma!)
      const gustSpd = (66.0 + gustWave * 62.0) * (0.12 + 0.88 * stormRainMask);
      const windAng = elapsed * 0.16;
      const wx = Math.cos(windAng) * gustSpd;
      const wz = Math.sin(windAng) * gustSpd;
      this.windPush.set(
        wx * 0.075 * this.interiorBlend * stormRainMask + vortexPushX,
        Math.sin(elapsed * 1.6) * 2.6 * this.interiorBlend * stormRainMask + vortexPushY,
        wz * 0.075 * this.interiorBlend * stormRainMask + vortexPushZ
      );
      if (this.windLines && this.windMeta) {
        this.windMat.opacity = this.interiorBlend * (0.14 + gustWave * 0.12) * stormRainMask;
        this.windLines.visible = this.interiorBlend > 0.04 && stormRainMask > 0.02;
        if (this.windLines.visible) {
          const wAttr = this.windLines.geometry.attributes.position;
          const arr = wAttr.array;
          for (let i = 0; i < this.windMeta.length; i++) {
            const wm = this.windMeta[i];
            const vx = wx - wm.z * 0.65;
            const vz = wz + wm.x * 0.65;
            wm.x += vx * dt;
            wm.y += Math.sin(elapsed * 2.4 + i) * 3.5 * dt;
            wm.z += vz * dt;
            if (wm.x > 75) wm.x -= 150; else if (wm.x < -75) wm.x += 150;
            if (wm.y > 37) wm.y -= 75;  else if (wm.y < -37) wm.y += 75;
            if (wm.z > 75) wm.z -= 150; else if (wm.z < -75) wm.z += 150;
            const vLen = Math.hypot(vx, vz) || 1;
            const dx = (vx / vLen) * wm.len;
            const dz = (vz / vLen) * wm.len;
            const k = i * 6;
            arr[k]     = wm.x;      arr[k + 1] = wm.y; arr[k + 2] = wm.z;
            arr[k + 3] = wm.x - dx; arr[k + 4] = wm.y; arr[k + 5] = wm.z - dz;
          }
          wAttr.needsUpdate = true;
        }
      }
      // Atualiza 340 fragmentos & detritos escuros girando em vórtice ao redor dos tornados!
      if (this.debrisInst && this.debrisMeta && this._debDummy) {
        this.debrisInst.visible = this.interiorBlend > 0.06 && this.tornados.length > 0;
        if (this.debrisMat) this.debrisMat.opacity = 0.86 * this.interiorBlend * stormRainMask;
        if (this.debrisInst.visible) {
          const dummy = this._debDummy;
          for (let i = 0; i < this.debrisMeta.length; i++) {
            const dm = this.debrisMeta[i];
            const tr = this.tornados[dm.tornIdx % this.tornados.length];
            if (!tr || !tr.mesh.visible) {
              dummy.scale.setScalar(0);
              dummy.updateMatrix();
              this.debrisInst.setMatrixAt(i, dummy.matrix);
              continue;
            }
            dm.ang += dm.angSpd * dt;
            dm.hNorm = (dm.hNorm + dm.riseSpd * dt) % 1.0;
            const rad = (tr.midR || 55) * (0.72 + dm.hNorm * 1.45) * dm.radMul;
            const hRel = (dm.hNorm - 0.5) * (tr.height || 680) * 0.76;
            dummy.position.set(tr.rx + Math.cos(dm.ang) * rad, tr.ry + hRel, tr.rz + Math.sin(dm.ang) * rad);
            dummy.rotation.set(elapsed * dm.rotSpd + i, dm.ang, elapsed * dm.rotSpd * 0.7);
            dummy.scale.set(dm.sx, dm.sy, dm.sz);
            dummy.updateMatrix();
            this.debrisInst.setMatrixAt(i, dummy.matrix);
          }
          this.debrisInst.instanceMatrix.needsUpdate = true;
        }
      }
    }
  }

  window.JupiterAtmosphereSystem = JupiterAtmosphereSystem;
})();
