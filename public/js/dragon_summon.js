// =========================================================================
// ALDUIN COLOSSAL DRAGON SYSTEM (v104)
// - Rig 84 ossos (bindMatrix identidade, m_BindMg real -> ZERO distorção!)
// - 22 animações reais extraídas a 30fps nativos com quaternions contínuos
//   (ZERO giros 360° de asas/espinha e ZERO flicker no idle ou voo!)
// - Fogo vibrante realista (núcleo amarelo-branco + labaredas vermelho-laranja
//   com glow/bloom suave + PointLight dinâmica) + FUMAÇA DENSA PRETA cinematográfica
//   + QUEIMA REAL NO CHÃO (manchas carbonizadas com brasas, chamas e fumaça preta!)
// =========================================================================
(function () {
  'use strict';

  class HeroDragonSystem {
    constructor(scene, getGroundY, sunDir, flightFX, laserFX, onImpactCb, stampSandFn) {
      this.scene = scene;
      this.getGroundY = getGroundY;
      this.sunDir = sunDir ? sunDir.clone().normalize() : new THREE.Vector3(0.32, 0.165, -0.933).normalize();
      this.flightFX = flightFX || null;
      this.laserFX = laserFX || null;
      this.onImpactCb = onImpactCb || null;
      this.stampSandFn = stampSandFn || null;

      this.root = new THREE.Group();
      this.root.name = 'AlduinDragonRoot';
      this.root.visible = false;
      this.scene.add(this.root);

      this.loaded = false;
      this.loading = false;
      this.pendingSummon = null;

      this.modelRoot = null;
      this.mixer = null;
      this.animActions = {};
      this.activeAnimName = null;
      this.rig = null;

      // Estados: hidden | flying_in | landing_flare | landing_roar | grounded | taking_off
      this.state = 'hidden';
      this.stateTimer = 0;

      this.pos = new THREE.Vector3();
      this.vel = new THREE.Vector3();
      this.yaw = 0;
      this.pitchSmooth = 0;
      this.rollSmooth = 0;
      this.speed = 0;
      this.airSpeed = 0;
      this.vertSpeed = 0;
      this.bankRoll = 0;
      this.steerSmooth = 0;

      // Montaria & Combate
      this.isMounted = false;
      this.isMountedFlying = false;
      this.mountedTakeoffTimer = 0;
      this.attackTimer = 0;
      this.attackCombo = 0;
      this.fireBreathTimer = 0;
      this.burnSpawnCd = 0;
      this.landTarget = new THREE.Vector3();
      this.landYaw = 0;
      this.flyStart = new THREE.Vector3();
      this.flyCtrl = new THREE.Vector3();

      this.wingDustTimer = 0;
      this.footstepTimer = 0;
      this.smokeTimer = 0;
      this.vaporTimer = 0;
      this.headYawSmooth = 0;
      this.headPitchSmooth = 0;
      this.jawOpenSmooth = 0;
      this.aimDirWorld = new THREE.Vector3(0, 0, 1);
      this._tailLiftAngles = new Float32Array(8);
      this._wingLiftL = 0;
      this._wingLiftR = 0;
      this._wingHandLiftL = 0;
      this._wingHandLiftR = 0;

      this.dragonUniforms = {
        uTime: { value: 0 },
        uSunDir: { value: this.sunDir.clone() },
        uGroundY: { value: 0 },
        uWingClothFlutter: { value: 0 },
        uEmberGlow: { value: 0 },
      };

      this._initFireAndSmokeFX();
      this._initWingWindTrails();
      this._prevSandPts = {};
      this._tailSandDustCd = 0;
      this._airStreakTimer = 0;
      this._closedJawQ = new THREE.Quaternion(0, 0, 0.076, 0.997).normalize();
      // Mergulho com asas encolhidas + Impact Frame + Voo Supersônico (idle no ar -> impulso explosivo!)
      this.diveTuckBlend = 0;
      this.diveImpactCd = 0;
      this.peakDiveSpeed = 0;
      this.isSupersonic = false;
      this.superChargeTimer = 0;
      this.superChargeDur = 0.56;
      this.superBlend = 0;
      this.superBoostPulse = 0;
      this._superBrakeHold = 0;
      this._flightTailBlend = 0;
      this.onCinematicEventCb = null;
    }

    setCinematicEventCallback(fn) {
      this.onCinematicEventCb = typeof fn === 'function' ? fn : null;
    }

    // Ativa/desativa o Voo Supersônico do Dragão (fica idle pairando no ar carregando -> dá impulso explosivo!)
    toggleSupersonicFlight(forceState = null) {
      if (!this.isMounted) return false;
      const wantOn = forceState !== null ? Boolean(forceState) : (!this.isSupersonic && this.superChargeTimer <= 0);
      if (!wantOn) {
        this.isSupersonic = false;
        this.superChargeTimer = 0;
        this._superBrakeHold = 0;
        return false;
      }
      if (!this.isMountedFlying) {
        // Se estiver no chão, decola imediatamente e já arma o impulso supersônico!
        this.isMountedFlying = true;
        this.mountedTakeoffTimer = 0.0;
        this.pos.y += 4.5;
        this.airSpeed = 24.0;
        this.vertSpeed = 12.0;
      }
      this.isSupersonic = false;
      this.superChargeTimer = this.superChargeDur;
      this._superBrakeHold = 0;
      this._airAnimHold = 0;
      this._airMode = 'super_charge';
      if (this.animActions.fly_hover) this._playAnim('fly_hover', 0.16, 0.85, true);
      if (this.onCinematicEventCb) this.onCinematicEventCb('supersonic_charge', this.pos, 0.9);
      return true;
    }

    // Rastros de vento distorcido atrás nas pontas das asas do dragão (estilo rastro aéreo realista do player!)
    _initWingWindTrails() {
      const makeWindMat = (isOuter) => new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uSpeed: { value: 0 },
          uOuter: { value: isOuter ? 1.0 : 0.0 },
        },
        vertexShader: [
          'varying vec2 vUv;',
          'void main() {',
          '  vUv = uv;',
          '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform float uOpacity;',
          'uniform float uSpeed;',
          'uniform float uOuter;',
          'varying vec2 vUv;',
          'float dHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float dNoise(vec2 p){',
          '  vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f);',
          '  return mix(mix(dHash(i),dHash(i+vec2(1,0)),u.x), mix(dHash(i+vec2(0,1)),dHash(i+vec2(1,1)),u.x), u.y);',
          '}',
          'float dFbm(vec2 p){',
          '  float v=0.0, a=0.52;',
          '  for(int i=0;i<3;i++){ v+=a*dNoise(p); p=p*2.15+vec2(1.7,9.2); a*=0.5; }',
          '  return v;',
          '}',
          'void main() {',
          '  float spdMul = 1.0 + uSpeed * 0.9;',
          '  float swirl = sin(vUv.y * 14.0 - uTime * 15.0 * spdMul) * 0.34 * smoothstep(0.0, 0.65, vUv.y);',
          '  float n1 = dFbm(vec2(vUv.x * 3.4 + swirl, vUv.y * 8.8 - uTime * 13.5 * spdMul));',
          '  float n2 = dNoise(vec2(vUv.x * 10.5 + n1 * 1.9, vUv.y * 22.0 - uTime * 22.0 * spdMul));',
          '  float across = abs((vUv.x - 0.5) * 2.0 + (n1 - 0.5) * 0.85);',
          '  float airVeil = (1.0 - smoothstep(0.06, 0.96, across)) * smoothstep(0.20, 0.84, n1 * 0.60 + n2 * 0.52);',
          '  float edgeShear = smoothstep(0.16, 0.64, across) * (1.0 - smoothstep(0.56, 0.98, across)) * (0.45 + 0.55 * n2);',
          '  float head = smoothstep(0.0, 0.055, vUv.y);',
          '  float tail = pow(max(1.0 - vUv.y, 0.0001), 1.38);',
          '  vec3 windMist = vec3(0.76, 0.68, 0.64);',
          '  vec3 windWarm = mix(vec3(0.74, 0.24, 0.14), vec3(0.95, 0.42, 0.18), uSpeed);',
          '  vec3 col = mix(windMist, windWarm, clamp(edgeShear * 0.68 + n2 * 0.32 + uSpeed * 0.24, 0.0, 1.0));',
          '  float alpha = clamp((airVeil * 0.34 + edgeShear * (0.34 + uSpeed * 0.22)) * head * tail * uOpacity * mix(0.68, 1.0, uOuter), 0.0, 0.58);',
          '  if (alpha < 0.008) discard;',
          '  gl_FragColor = vec4(col, alpha);',
          '}',
        ].join('\n'),
      });

      this.wingTrails = [];
      const segs = 26;
      const specs = [
        { key: 'wingLTip', w0: 0.45, w1: 2.35, outer: true },
        { key: 'wingRTip', w0: 0.45, w1: 2.35, outer: true },
        { key: 'wingL',    w0: 0.35, w1: 1.75, outer: false },
        { key: 'wingR',    w0: 0.35, w1: 1.75, outer: false },
      ];
      for (let t = 0; t < specs.length; t++) {
        const sp = specs[t];
        const posArr = new Float32Array((segs + 1) * 2 * 3);
        const uvArr = new Float32Array((segs + 1) * 2 * 2);
        const idx = [];
        for (let i = 0; i <= segs; i++) {
          const v = i / segs;
          uvArr[i * 4] = 0; uvArr[i * 4 + 1] = v;
          uvArr[i * 4 + 2] = 1; uvArr[i * 4 + 3] = v;
          if (i < segs) {
            const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
            idx.push(a, b, c, b, d, c);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
        geo.setIndex(idx);
        const mat = makeWindMat(sp.outer);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false;
        mesh.visible = false;
        mesh.renderOrder = 8;
        this.scene.add(mesh);
        const pts = [];
        for (let i = 0; i <= segs; i++) pts.push({ pos: new THREE.Vector3(), side: new THREE.Vector3(0, 1, 0) });
        this.wingTrails.push({ ...sp, segs, geo, mat, mesh, pts, init: false, opacity: 0 });
      }
    }

    _initFireAndSmokeFX() {
      // 1) Textura de LABAREDA VIBRANTE (núcleo incandescente branco-amarelo + borda laranja-vermelha!)
      const fc = document.createElement('canvas');
      fc.width = 128; fc.height = 128;
      const fctx = fc.getContext('2d');
      if (fctx) {
        const g = fctx.createRadialGradient(64, 64, 4, 64, 64, 60);
        g.addColorStop(0.00, 'rgba(255, 255, 235, 1.00)');
        g.addColorStop(0.22, 'rgba(255, 224, 72, 0.96)');
        g.addColorStop(0.52, 'rgba(255, 92, 12, 0.80)');
        g.addColorStop(0.78, 'rgba(205, 18, 6, 0.42)');
        g.addColorStop(1.00, 'rgba(90, 4, 0, 0.00)');
        fctx.fillStyle = g;
        fctx.fillRect(0, 0, 128, 128);
      }
      this.flameTex = new THREE.CanvasTexture(fc);

      // 2) Textura de FUMAÇA DENSA PRETA volumétrica cinematográfica!
      const sc = document.createElement('canvas');
      sc.width = 128; sc.height = 128;
      const sctx = sc.getContext('2d');
      if (sctx) {
        const g = sctx.createRadialGradient(64, 64, 10, 64, 64, 62);
        g.addColorStop(0.00, 'rgba(12, 9, 8, 0.96)');
        g.addColorStop(0.45, 'rgba(20, 15, 13, 0.84)');
        g.addColorStop(0.76, 'rgba(28, 22, 19, 0.44)');
        g.addColorStop(1.00, 'rgba(18, 14, 12, 0.00)');
        sctx.fillStyle = g;
        sctx.fillRect(0, 0, 128, 128);
      }
      this.blackSmokeTex = new THREE.CanvasTexture(sc);

      // Pool de LABAREDAS VIBRANTES (AdditiveBlending -> bloom quente realista!)
      this.flamePool = [];
      this.flameIdx = 0;
      for (let i = 0; i < 84; i++) {
        const mat = new THREE.SpriteMaterial({
          map: this.flameTex, transparent: true, opacity: 0, depthWrite: false,
          blending: THREE.AdditiveBlending, color: 0xffd040,
        });
        const sp = new THREE.Sprite(mat);
        sp.visible = false;
        sp.renderOrder = 6;
        this.scene.add(sp);
        this.flamePool.push({ sp, vel: new THREE.Vector3(), age: 0, life: 1, s0: 1, s1: 4, spin: 0, active: false, hotCol: 0xffe04a, coolCol: 0xd91a06 });
      }

      // Pool de FUMAÇA DENSA PRETA (NormalBlending -> nuvem espessa escura cinematográfica!)
      this.smokePool = [];
      this.smokeIdx = 0;
      for (let i = 0; i < 76; i++) {
        const mat = new THREE.SpriteMaterial({
          map: this.blackSmokeTex, transparent: true, opacity: 0, depthWrite: false, color: 0x1a1412,
        });
        const sp = new THREE.Sprite(mat);
        sp.visible = false;
        sp.renderOrder = 5;
        this.scene.add(sp);
        this.smokePool.push({ sp, vel: new THREE.Vector3(), age: 0, life: 2.2, s0: 1.5, s1: 6.5, spin: 0, maxOp: 0.84, active: false });
      }

      // 3) Textura e Pool de VAPOR QUENTE DA RESPIRAÇÃO (névoa morna com leve brilho de brasa saindo da boca no chão e no voo!)
      const vc = document.createElement('canvas');
      vc.width = 128; vc.height = 128;
      const vctx = vc.getContext('2d');
      if (vctx) {
        const g = vctx.createRadialGradient(64, 64, 6, 64, 64, 60);
        g.addColorStop(0.00, 'rgba(255, 236, 212, 0.90)');
        g.addColorStop(0.38, 'rgba(232, 214, 198, 0.56)');
        g.addColorStop(0.74, 'rgba(198, 184, 174, 0.22)');
        g.addColorStop(1.00, 'rgba(170, 160, 152, 0.00)');
        vctx.fillStyle = g;
        vctx.fillRect(0, 0, 128, 128);
      }
      this.vaporTex = new THREE.CanvasTexture(vc);
      this.vaporPool = [];
      this.vaporIdx = 0;
      for (let i = 0; i < 48; i++) {
        const mat = new THREE.SpriteMaterial({
          map: this.vaporTex, transparent: true, opacity: 0, depthWrite: false, color: 0xffd2a0,
        });
        const sp = new THREE.Sprite(mat);
        sp.visible = false;
        sp.renderOrder = 5;
        this.scene.add(sp);
        this.vaporPool.push({ sp, vel: new THREE.Vector3(), age: 0, life: 1.5, s0: 0.7, s1: 3.4, spin: 0, maxOp: 0.52, active: false });
      }

      // Luz dinâmica alaranjada-dourada do fogo iluminando o dragão e a areia (leve bloom!)
      this.fireLight = new THREE.PointLight(0xff8c1a, 0, 58, 1.5);
      this.scene.add(this.fireLight);

      // Pool de MANCHAS DE CHÃO QUEIMANDO (16 placas carbonizadas com brasas incandescentes + labaredas + fumaça preta!)
      this.burnPatches = [];
      this.burnIdx = 0;
      const burnGeo = new THREE.CircleGeometry(4.4, 28);
      burnGeo.rotateX(-Math.PI / 2);
      for (let i = 0; i < 16; i++) {
        const u = { uTime: { value: 0 }, uLife: { value: 0 }, uSeed: { value: i * 1.73 } };
        const mat = new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
          uniforms: u,
          vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: [
            'uniform float uTime; uniform float uLife; uniform float uSeed; varying vec2 vUv;',
            'float bh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
            'float bn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(bh(i),bh(i+vec2(1,0)),u.x),mix(bh(i+vec2(0,1)),bh(i+vec2(1,1)),u.x),u.y); }',
            'void main(){',
            '  if (uLife < 0.01) discard;',
            '  vec2 c = (vUv - 0.5) * 2.0;',
            '  float r = length(c);',
            '  float n1 = bn(c * 4.2 + uSeed);',
            '  float n2 = bn(c * 11.5 - vec2(uTime * 0.45, n1 * 2.4));',
            '  float mask = 1.0 - smoothstep(0.42 + (n1 - 0.5) * 0.38, 0.96, r);',
            '  if (mask < 0.02) discard;',
            '  float heat = smoothstep(0.18, 0.85, uLife) * (1.0 - r * 0.65);',
            '  float cracks = smoothstep(0.56, 0.86, n2) * heat;',
            '  vec3 charCol = vec3(0.035, 0.022, 0.018);',
            '  vec3 emberRed = vec3(1.45, 0.22, 0.03);',
            '  vec3 emberYel = vec3(2.10, 1.35, 0.24);',
            '  vec3 col = mix(charCol, mix(emberRed, emberYel, smoothstep(0.68, 0.92, n2)), cracks * (0.75 + 0.25 * sin(uTime * 9.0 + uSeed)));',
            '  float a = mask * smoothstep(0.0, 0.18, uLife) * 0.92;',
            '  gl_FragColor = vec4(col, a);',
            '}',
          ].join('\n'),
        });
        const mesh = new THREE.Mesh(burnGeo, mat);
        mesh.visible = false;
        mesh.renderOrder = 3;
        this.scene.add(mesh);
        this.burnPatches.push({ mesh, u, pos: new THREE.Vector3(), age: 99, dur: 13.5, emitCd: 0, active: false });
      }
    }

    isActive() {
      return this.state !== 'hidden';
    }

    preload() {
      if (this.loaded || this.loading || typeof THREE === 'undefined' || !THREE.GLTFLoader) return;
      this.loading = true;
      const loader = new THREE.GLTFLoader();
      Promise.all([
        new Promise((res, rej) => loader.load('models/dragon/alduin.glb?v=104', res, undefined, rej)),
        fetch('models/dragon/alduin_anims.json?v=107').then((r) => r.json()),
      ]).then(([gltf, animsJson]) => {
        this._setupAlduinModel(gltf.scene, animsJson);
        this.loaded = true;
        this.loading = false;
        if (this.pendingSummon) {
          const p = this.pendingSummon;
          this.pendingSummon = null;
          this.summonOrDismiss(p.heroPos, p.heroYaw);
        }
      }).catch((err) => {
        this.loading = false;
        console.warn('[AlduinDragonSystem] Falha ao carregar Alduin:', err);
      });
    }

    _enhanceAlduinMaterial(mat, isEye) {
      if (!mat) return;
      mat.side = isEye ? THREE.FrontSide : THREE.DoubleSide;
      if (isEye) {
        mat.emissive = new THREE.Color(0xff5a10);
        mat.emissiveIntensity = 2.6;
        mat.roughness = 0.2;
        return;
      }
      mat.roughness = 0.54;
      mat.metalness = 0.28;
      if (mat.normalScale) mat.normalScale.set(1.65, 1.65);
      const u = this.dragonUniforms;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uTimeD = u.uTime;
        shader.uniforms.uSunDirD = u.uSunDir;
        shader.uniforms.uWingClothFlutter = u.uWingClothFlutter;
        shader.uniforms.uEmberGlow = u.uEmberGlow;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', [
            '#include <common>',
            'uniform float uTimeD;',
            'uniform float uWingClothFlutter;',
            'varying vec3 vDragWPos;',
            'varying vec3 vDragWNorm;',
            'varying float vWingClothWave;',
          ].join('\n'))
          .replace('#include <begin_vertex>', [
            '#include <begin_vertex>',
            'vWingClothWave = 0.0;',
            'if (uWingClothFlutter > 0.01) {',
            '  float wingSpan = smoothstep(2.6, 10.5, abs(position.x));',
            '  float phW = uTimeD * 9.8 - abs(position.x) * 0.62 + position.z * 0.72;',
            '  float fl = (sin(phW) * 0.65 + sin(phW * 1.85 + 1.1) * 0.35) * wingSpan * uWingClothFlutter;',
            '  transformed.y += fl * 0.14;',
            '  vWingClothWave = fl;',
            '}',
          ].join('\n'))
          .replace('#include <worldpos_vertex>', [
            '#include <worldpos_vertex>',
            'vDragWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
            'vDragWNorm = normalize(mat3(modelMatrix) * objectNormal);',
          ].join('\n'));
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', [
            '#include <common>',
            'uniform vec3 uSunDirD;',
            'uniform float uEmberGlow;',
            'varying vec3 vDragWPos;',
            'varying vec3 vDragWNorm;',
            'varying float vWingClothWave;',
          ].join('\n'))
          .replace('#include <dithering_fragment>', [
            'vec3 dN = normalize(vDragWNorm);',
            'vec3 dV = normalize(cameraPosition - vDragWPos);',
            'vec3 dL = normalize(uSunDirD);',
            'float dRim = pow(1.0 - max(dot(dN, dV), 0.0), 3.1);',
            'float dSunN = dot(dN, dL);',
            'float dSunRim = max(0.0, dSunN * 0.6 + 0.4);',
            '// Sombreamento dark cinematográfico com ILUMINAÇÃO LEVE nas escamas para nitidez total em 360°!',
            'float hemiAO = mix(0.46, 1.08, smoothstep(-0.62, 0.72, dN.y));',
            'float sunShade = mix(0.58, 1.12, smoothstep(-0.35, 0.72, dSunN));',
            'vec3 darkScale = pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(1.10)) * vec3(0.78, 0.75, 0.72);',
            'gl_FragColor.rgb = darkScale * hemiAO * sunShade;',
            'gl_FragColor.rgb += vec3(0.11, 0.085, 0.075) * (0.45 + 0.55 * max(0.0, dN.y));',
            'gl_FragColor.rgb += vec3(0.46, 0.27, 0.14) * dRim * dSunRim * 0.50;',
            'gl_FragColor.rgb += vec3(0.55, 0.20, 0.03) * uEmberGlow * (0.36 + dRim * 0.92);',
            'gl_FragColor.rgb *= (1.0 + vWingClothWave * 0.035);',
            '#include <dithering_fragment>',
          ].join('\n'));
      };
      mat.customProgramCacheKey = () => 'alduin_pbr_v112';
    }

    _setupAlduinModel(sceneObj, animsJson) {
      this.dragonScale = 1.32;
      this.modelRoot = new THREE.Group();
      this.modelRoot.name = 'AlduinModelWrap';
      this.modelRoot.rotation.y = Math.PI;
      this.modelRoot.scale.setScalar(this.dragonScale);
      this.modelRoot.add(sceneObj);
      this.root.add(this.modelRoot);

      const byName = {};
      sceneObj.traverse((c) => {
        if (c.isBone || c.name) byName[c.name] = c;
        if (c.isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
          c.frustumCulled = false;
          const isEye = /Anim_1|Eye/i.test(c.name) || (c.material && /Eye/i.test(c.material.name || ''));
          if (Array.isArray(c.material)) c.material.forEach((m) => this._enhanceAlduinMaterial(m, isEye));
          else this._enhanceAlduinMaterial(c.material, isEye);
        }
      });

      const pick = (arr) => arr.map((n) => byName[n]).filter(Boolean);
      this.rig = {
        com:     byName['NPC_COM'] || byName['NPC_Pelvis'],
        pelvis:  byName['NPC_Pelvis'],
        spine1:  byName['NPC_Spine1'],
        spine2:  byName['NPC_Spine2'],
        spine3:  byName['NPC_Spine3'],
        saddle:  byName['NPC_Hub01'] || byName['NPC_Spine3'] || byName['NPC_Spine2'],
        head:    byName['NPC_Head'],
        jaw:     byName['NPC_Jaw'],
        mouth:   byName['NPC_Head_MagicNode__Hmag_'] || byName['NPC_Head'],
        footL:   byName['NPC_LLegFoot'] || byName['NPC_LLegToe1'],
        footR:   byName['NPC_RLegFoot'] || byName['NPC_RLegToe1'],
        toeL:    byName['NPC_LLegToe1'] || byName['NPC_LLegToe2'] || byName['NPC_LLegFoot'],
        toeR:    byName['NPC_RLegToe1'] || byName['NPC_RLegToe2'] || byName['NPC_RLegFoot'],
        legLThigh: byName['NPC_LLegThigh'],
        legRThigh: byName['NPC_RLegThigh'],
        legLCalf:  byName['NPC_LLegCalf'],
        legRCalf:  byName['NPC_RLegCalf'],
        wingL:   byName['NPC_LHand'],
        wingR:   byName['NPC_RHand'],
        wingLTip: byName['NPC_LFinger12'] || byName['NPC_LFinger22'] || byName['NPC_LHand'],
        wingRTip: byName['NPC_RFinger12'] || byName['NPC_RFinger22'] || byName['NPC_RHand'],
        wingLThumb: byName['NPC_LThumb1'],
        wingRThumb: byName['NPC_RThumb1'],
        tailMid:  byName['NPC_Tail4'] || byName['NPC_Tail3'],
        tailMid2: byName['NPC_Tail6'] || byName['NPC_Tail5'],
        tailEnd:  byName['NPC_Tail8'] || byName['NPC_Tail7'],
        neckChain: pick(['NPC_Neck1', 'NPC_Neck2', 'NPC_Neck3', 'NPC_Neck4', 'NPC_Neck5', 'NPC_NeckHub', 'NPC_Head']),
        tailChain: pick(['NPC_Tail1', 'NPC_Tail2', 'NPC_Tail3', 'NPC_Tail4', 'NPC_Tail5', 'NPC_Tail6', 'NPC_Tail7', 'NPC_Tail8']),
        wingLUpArm:   byName['NPC_LUpArm1'],
        wingLForearm: byName['NPC_LForearm1'],
        wingLHand:    byName['NPC_LHand'],
        wingRUpArm:   byName['NPC_RUpArm1'],
        wingRForearm: byName['NPC_RForearm1'],
        wingRHand:    byName['NPC_RHand'],
        wingLTips: pick(['NPC_LThumb1', 'NPC_LFinger12', 'NPC_LFinger21', 'NPC_LFinger22', 'NPC_LFinger32', 'NPC_LFinger42']),
        wingRTips: pick(['NPC_RThumb1', 'NPC_RFinger12', 'NPC_RFinger21', 'NPC_RFinger22', 'NPC_RFinger32', 'NPC_RFinger42']),
      };

      // Lista única de TODOS os ossos modificados proceduralmente (salva/restaura antes do mixer -> ZERO giro 360° acumulado!)
      const procSet = new Set([
        this.rig.jaw,
        this.rig.spine1, this.rig.spine2, this.rig.spine3,
        ...this.rig.neckChain,
        ...this.rig.tailChain,
        this.rig.legLThigh, this.rig.legRThigh,
        this.rig.legLCalf, this.rig.legRCalf,
        this.rig.footL, this.rig.footR,
        this.rig.wingLUpArm, this.rig.wingLForearm, this.rig.wingLHand,
        this.rig.wingRUpArm, this.rig.wingRForearm, this.rig.wingRHand,
      ].filter(Boolean));
      this.procBones = Array.from(procSet);
      for (let i = 0; i < this.procBones.length; i++) {
        const b = this.procBones[i];
        b.userData._restQ = b.quaternion.clone();
        b.userData._preProcQ = b.quaternion.clone();
      }

      this.mixer = new THREE.AnimationMixer(sceneObj);
      this.animActions = {};
      for (const [name, info] of Object.entries(animsJson || {})) {
        const tracks = [];
        for (const [bn, vals] of Object.entries(info.pos || {})) {
          tracks.push(new THREE.VectorKeyframeTrack(bn + '.position', info.times, vals));
        }
        for (const [bn, vals] of Object.entries(info.quat || {})) {
          tracks.push(new THREE.QuaternionKeyframeTrack(bn + '.quaternion', info.times, vals));
        }
        const clip = new THREE.AnimationClip(name, info.duration, tracks);
        const act = this.mixer.clipAction(clip);
        const oneShot = /^(takeoff|takeoff_fwd|land|bite|bite_left|bite_right|tailwhip|tailwhip_left|wingswipe|roar|fireball|fly_fireball|fly_pounce)$/.test(name);
        act.setLoop(oneShot ? THREE.LoopOnce : THREE.LoopRepeat, oneShot ? 1 : Infinity);
        act.clampWhenFinished = oneShot;
        this.animActions[name] = act;
      }

      // Sintetiza clipe real de PLANAR RETO CONTÍNUO ('fly_soar'): usa o frame f=0 de fly_dive (envergadura máxima 21.6m e corpo horizontal!)
      const soarSrc = (animsJson && (animsJson.fly_dive || animsJson.fly_flap));
      if (soarSrc && soarSrc.times && soarSrc.times.length > 4) {
        const fA = 0;
        const fB = Math.min(soarSrc.times.length - 1, 2);
        const soarTimes = [0.0, 0.9, 1.8];
        const soarTracks = [];
        for (const [bn, vals] of Object.entries(soarSrc.pos || {})) {
          const ax = vals[fA * 3], ay = vals[fA * 3 + 1], az = vals[fA * 3 + 2];
          const bx = vals[fB * 3], by = vals[fB * 3 + 1], bz = vals[fB * 3 + 2];
          soarTracks.push(new THREE.VectorKeyframeTrack(bn + '.position', soarTimes, [ax, ay, az, bx, by, bz, ax, ay, az]));
        }
        for (const [bn, vals] of Object.entries(soarSrc.quat || {})) {
          const ax = vals[fA * 4], ay = vals[fA * 4 + 1], az = vals[fA * 4 + 2], aw = vals[fA * 4 + 3];
          const bx = vals[fB * 4], by = vals[fB * 4 + 1], bz = vals[fB * 4 + 2], bw = vals[fB * 4 + 3];
          soarTracks.push(new THREE.QuaternionKeyframeTrack(bn + '.quaternion', soarTimes, [ax, ay, az, aw, bx, by, bz, bw, ax, ay, az, aw]));
        }
        const soarClip = new THREE.AnimationClip('fly_soar', 1.8, soarTracks);
        const soarAct = this.mixer.clipAction(soarClip);
        soarAct.setLoop(THREE.LoopRepeat, Infinity);
        this.animActions.fly_soar = soarAct;
      }

      // Sintetiza NOVA animação de IDLE majestoso/alerta ('idle_alt'): postura erguida dominante (baseada no assento firme de land + variação viva de idle, boca fechada!)
      const idleSrc = animsJson && animsJson.idle;
      const landSrc = animsJson && animsJson.land;
      const turnSrc = animsJson && animsJson.turn_left;
      if (idleSrc && idleSrc.times && idleSrc.times.length > 10) {
        const altTimes = [0.0, 1.5, 3.0, 4.5, 6.0];
        const altTracks = [];
        const fI0 = 0;
        const fIM = Math.floor(idleSrc.times.length * 0.5);
        const fL = landSrc && landSrc.times ? Math.max(0, landSrc.times.length - 1) : -1;
        const fT = turnSrc && turnSrc.times ? Math.floor(turnSrc.times.length * 0.35) : -1;
        const samplePos = (src, bn, f) => (src && src.pos && src.pos[bn] && f >= 0)
          ? [src.pos[bn][f * 3], src.pos[bn][f * 3 + 1], src.pos[bn][f * 3 + 2]]
          : null;
        const sampleQ = (src, bn, f) => (src && src.quat && src.quat[bn] && f >= 0)
          ? new THREE.Quaternion(src.quat[bn][f * 4], src.quat[bn][f * 4 + 1], src.quat[bn][f * 4 + 2], src.quat[bn][f * 4 + 3]).normalize()
          : null;
        for (const bn of Object.keys(idleSrc.pos || {})) {
          const p0 = samplePos(idleSrc, bn, fI0);
          const pM = samplePos(idleSrc, bn, fIM) || p0;
          const pL = samplePos(landSrc, bn, fL) || p0;
          if (!p0) continue;
          const pA = [p0[0] * 0.65 + pL[0] * 0.35, p0[1] * 0.65 + pL[1] * 0.35, p0[2] * 0.65 + pL[2] * 0.35];
          const pB = [pM[0] * 0.72 + pL[0] * 0.28, pM[1] * 0.72 + pL[1] * 0.28, pM[2] * 0.72 + pL[2] * 0.28];
          altTracks.push(new THREE.VectorKeyframeTrack(bn + '.position', altTimes, [...pA, ...pB, ...pA, ...pB, ...pA]));
        }
        for (const bn of Object.keys(idleSrc.quat || {})) {
          const q0 = sampleQ(idleSrc, bn, fI0);
          const qM = sampleQ(idleSrc, bn, fIM) || q0;
          const qL = sampleQ(landSrc, bn, fL) || q0;
          const qT = sampleQ(turnSrc, bn, fT) || qM;
          if (!q0) continue;
          const isJaw = bn === 'NPC_Jaw';
          const qA = isJaw ? new THREE.Quaternion(0, 0, 0.076, 0.997).normalize() : q0.clone().slerp(qL, 0.42);
          const qB = isJaw ? qA.clone() : qA.clone().slerp(qT, 0.34);
          const qC = isJaw ? qA.clone() : qA.clone().slerp(qM, 0.55);
          altTracks.push(new THREE.QuaternionKeyframeTrack(bn + '.quaternion', altTimes, [
            qA.x, qA.y, qA.z, qA.w,
            qB.x, qB.y, qB.z, qB.w,
            qC.x, qC.y, qC.z, qC.w,
            qB.x, qB.y, qB.z, qB.w,
            qA.x, qA.y, qA.z, qA.w,
          ]));
        }
        const altClip = new THREE.AnimationClip('idle_alt', 6.0, altTracks);
        const altAct = this.mixer.clipAction(altClip);
        altAct.setLoop(THREE.LoopRepeat, Infinity);
        this.animActions.idle_alt = altAct;
      }

      this._airAnimHold = 0;
      this._airMode = 'flap';
      this.groundStridePhase = 0;
      this.groundRunFrac = 0;
      this.groundStepImpulse = 0;
      this._groundStepSide = 1;
      this._playAnim(this.animActions.idle_alt ? 'idle_alt' : 'idle', 0.0, 1.0, true);
    }

    // Avança o AnimationMixer restaurando SEMPRE a pose pura antes do mixer e salvando depois -> IMPEDE 100% que mandíbula/pescoço/asas/cauda acumulem ou girem 360°!
    _stepMixer(dt) {
      if (this.procBones) {
        for (let i = 0; i < this.procBones.length; i++) {
          const b = this.procBones[i];
          if (b.userData._preProcQ) b.quaternion.copy(b.userData._preProcQ);
        }
      }
      if (this.mixer) this.mixer.update(dt);
      if (this.procBones) {
        for (let i = 0; i < this.procBones.length; i++) {
          const b = this.procBones[i];
          if (b.userData._preProcQ) b.userData._preProcQ.copy(b.quaternion);
        }
      }
    }

    _playAnim(name, fadeSec = 0.28, timeScale = 1.0, forceRestart = false) {
      if (!this.animActions || !this.animActions[name]) return;
      const next = this.animActions[name];
      next.timeScale = timeScale;
      if (this.activeAnimName === name && !forceRestart) return;
      const prev = this.activeAnimName ? this.animActions[this.activeAnimName] : null;
      next.reset();
      next.enabled = true;
      next.setEffectiveWeight(1.0);
      next.play();
      if (prev && prev !== next && fadeSec > 0) {
        prev.crossFadeTo(next, fadeSec, false);
      } else if (prev && prev !== next) {
        prev.stop();
      }
      this.activeAnimName = name;
    }

    summonOrDismiss(heroPos, heroYaw) {
      if (!this.loaded) {
        this.pendingSummon = { heroPos: heroPos.clone(), heroYaw };
        this.preload();
        return 'loading';
      }
      if (this.isMounted) return 'mounted';
      if (this.state === 'grounded' || this.state === 'landing_roar') {
        this.state = 'taking_off';
        this.stateTimer = 0;
        this._playAnim('takeoff', 0.22, 1.0, true);
        if (this.flightFX) this.flightFX.triggerCinematicLanding(this.pos, 1.85);
        if (this.laserFX && this.laserFX.playTakeoffBoom) this.laserFX.playTakeoffBoom();
        return 'dismissing';
      }
      if (this.state !== 'hidden') return 'busy';

      const fx = Math.sin(heroYaw), fz = Math.cos(heroYaw);
      const rx = -fz, rz = fx;
      const lx = heroPos.x + rx * 14.5 + fx * 11.5;
      const lz = heroPos.z + rz * 14.5 + fz * 11.5;
      const ly = this.getGroundY(lx, lz, heroPos.y);
      this.landTarget.set(lx, ly, lz);
      this.landYaw = Math.atan2(heroPos.x - lx, heroPos.z - lz);

      const appDirX = -fx * 0.72 + rx * 0.69;
      const appDirZ = -fz * 0.72 + rz * 0.69;
      this.flyStart.set(lx - appDirX * 225, ly + 110, lz - appDirZ * 225);
      this.flyCtrl.set(lx - appDirX * 98 + rx * 64, ly + 52, lz - appDirZ * 98 + rz * 64);

      this.pos.copy(this.flyStart);
      this.yaw = Math.atan2(this.flyCtrl.x - this.flyStart.x, this.flyCtrl.z - this.flyStart.z);
      this.pitchSmooth = -0.20;
      this.rollSmooth = 0.22;
      this.speed = 46;
      this.state = 'flying_in';
      this.stateTimer = 0;
      this.root.visible = true;
      this.root.position.copy(this.pos);
      if (this.modelRoot) this.modelRoot.position.y = 0;
      this._playAnim('fly_flap', 0.0, 1.05, true);
      return 'summoning';
    }

    canMount(heroPos) {
      if (!this.loaded || !heroPos) return false;
      if (this.state !== 'grounded' && this.state !== 'landing_roar') return false;
      return Math.hypot(heroPos.x - this.pos.x, heroPos.z - this.pos.z) <= 32.0;
    }

    mount() {
      if (!this.loaded) return false;
      this.isMounted = true;
      this.isMountedFlying = false;
      this.state = 'grounded';
      this.speed = 0;
      this.airSpeed = 0;
      this.vertSpeed = 0;
      this.bankRoll = 0;
      this.mountedTakeoffTimer = 0;
      this.mountedTakeoffDur = 0;
      this.mountedTakeoffBurst = false;
      this.mountedTakeoffClip = 'takeoff';
      this.attackTimer = 0;
      this._playAnim('idle', 0.25, 1.0);
      return true;
    }

    dismount() {
      const wasFlying = this.isMountedFlying;
      this.isMounted = false;
      if (wasFlying) {
        this.isMountedFlying = false;
        const gy = this.getGroundY(this.pos.x, this.pos.z, this.pos.y);
        if (this.pos.y - gy > 10.0) {
          this.landTarget.set(this.pos.x + Math.sin(this.yaw) * 32, gy, this.pos.z + Math.cos(this.yaw) * 32);
          this.landYaw = this.yaw;
          this.state = 'landing_flare';
          this.stateTimer = 0;
          this._playAnim('land', 0.25, 0.90, true);
        } else {
          this.state = 'grounded';
          this.pos.y = gy;
          this._playAnim('idle', 0.3, 1.0);
        }
      }
      return wasFlying;
    }

    requestMountedTakeoff() {
      if (!this.isMounted || this.isMountedFlying) return false;
      this.isMountedFlying = true;
      const forwardRun = this.speed > 3.0 && Boolean(this.animActions.takeoff_fwd);
      this.mountedTakeoffClip = forwardRun ? 'takeoff_fwd' : 'takeoff';
      // Fase completa de decolagem real: agachamento/impulso no solo (0..0.42s) + 2 batidas colossais ganhando altitude (0.42..2.10s)!
      this.mountedTakeoffDur = forwardRun ? 2.25 : 2.10;
      this.mountedTakeoffTimer = this.mountedTakeoffDur;
      this.mountedTakeoffBurst = false;
      this.mountedTakeoffGroundY = this.getGroundY(this.pos.x, this.pos.z, this.pos.y);
      this.attackTimer = 0;
      this.vertSpeed = 0.0;
      this.airSpeed = Math.max(forwardRun ? 14.0 : 6.0, Math.abs(this.speed) + 4.0);
      this._playAnim(this.mountedTakeoffClip, 0.14, 0.88, true);
      return true;
    }

    triggerAttack(kind) {
      if (!this.loaded || !this.isMounted) return null;
      if (this.isMountedFlying) {
        const airSeq = ['hover_flame', 'fly_fireball', 'fly_pounce'];
        const chosenAir = (kind && this.animActions[kind]) ? kind : airSeq[this.attackCombo++ % airSeq.length];
        const airClip = this.animActions[chosenAir] ? this.animActions[chosenAir].getClip() : null;
        this.attackTimer = airClip ? Math.min(2.1, airClip.duration * 0.85) : 1.35;
        this._playAnim(chosenAir, 0.18, 0.90, true);
        if (chosenAir !== 'fly_pounce') this._spawnFireStream(true);
        return chosenAir === 'fly_pounce' ? 'Investida Aérea' : 'Baforada Aérea';
      }
      const seq = ['bite', 'bite_left', 'bite_right', 'tailwhip', 'tailwhip_left', 'wingswipe', 'roar'];
      const chosen = (kind && this.animActions[kind]) ? kind : seq[this.attackCombo++ % seq.length];
      const clip = this.animActions[chosen] ? this.animActions[chosen].getClip() : null;
      this.attackTimer = clip ? clip.duration * 0.90 : 1.8;
      this._playAnim(chosen, 0.18, 1.0, true);
      if (chosen === 'roar' || chosen === 'fireball') {
        this._spawnFireStream(true);
        if (this.onImpactCb) this.onImpactCb(this.pos, 0.8);
      }
      return chosen;
    }

    getRiderSeatTransform(outPos) {
      this.root.updateMatrixWorld(true);
      const S = this.dragonScale || 1.0;
      const seat = outPos || new THREE.Vector3();
      const q = this._tmpSeatQ || (this._tmpSeatQ = new THREE.Quaternion());
      const upW = this._tmpSeatUp || (this._tmpSeatUp = new THREE.Vector3());
      const fwdW = this._tmpSeatFwd || (this._tmpSeatFwd = new THREE.Vector3());
      this.root.getWorldQuaternion(q);
      upW.set(0, 1, 0).applyQuaternion(q).normalize();
      fwdW.set(0, 0, 1).applyQuaternion(q).normalize();
      if (this.rig && this.rig.saddle) {
        this.rig.saddle.getWorldPosition(seat);
        seat.addScaledVector(upW, 1.02 * S);
        seat.addScaledVector(fwdW, -0.34 * S);
      } else {
        seat.copy(this.pos).addScaledVector(upW, 4.6 * S).addScaledVector(fwdW, 1.4 * S);
      }
      return seat;
    }

    getCapeDragonColliders(outArr) {
      const list = outArr || [];
      list.length = 0;
      if (!this.isMounted || !this.root || !this.root.visible || !this.rig) return list;
      const S = this.dragonScale || 1.0;
      const pA = this._tmpColA || (this._tmpColA = new THREE.Vector3());
      const pB = this._tmpColB || (this._tmpColB = new THREE.Vector3());
      const pC = this._tmpColC || (this._tmpColC = new THREE.Vector3());
      if (this.rig.saddle && this.rig.spine1) {
        this.rig.saddle.getWorldPosition(pA);
        this.rig.spine1.getWorldPosition(pB);
        if (this.rig.tailMid) this.rig.tailMid.getWorldPosition(pC);
        else pC.set(pB.x - Math.sin(this.yaw) * 4.2 * S, pB.y + 0.42 * S, pB.z - Math.cos(this.yaw) * 4.2 * S);
        list.push({ ax: pA.x, ay: pA.y - 0.1 * S, az: pA.z, bx: pB.x, by: pB.y + 0.1 * S, bz: pB.z, r: 1.45 * S, topSupport: true });
        list.push({ ax: pB.x, ay: pB.y, az: pB.z, bx: pC.x, by: pC.y, bz: pC.z, r: 1.25 * S, topSupport: true });
      }
      return list;
    }

    _spawnFlameParticle(pos, vel, s0, s1, life, isHotCore) {
      const f = this.flamePool[this.flameIdx];
      this.flameIdx = (this.flameIdx + 1) % this.flamePool.length;
      f.active = true;
      f.age = 0;
      f.life = life;
      f.s0 = s0;
      f.s1 = s1;
      f.spin = (Math.random() - 0.5) * 4.5;
      f.hotCol = isHotCore ? 0xfff07a : 0xffaa18;
      f.coolCol = isHotCore ? 0xff4c0a : 0xcc1204;
      f.sp.visible = true;
      f.sp.position.copy(pos);
      f.sp.material.color.setHex(f.hotCol);
      f.sp.material.opacity = 1.0;
      f.vel.copy(vel);
    }

    _spawnBlackSmoke(pos, vel, s0, s1, life, maxOp) {
      const s = this.smokePool[this.smokeIdx];
      this.smokeIdx = (this.smokeIdx + 1) % this.smokePool.length;
      s.active = true;
      s.age = 0;
      s.life = life;
      s.s0 = s0;
      s.s1 = s1;
      s.spin = (Math.random() - 0.5) * 1.4;
      s.maxOp = maxOp || 0.85;
      s.sp.visible = true;
      s.sp.position.copy(pos);
      s.sp.material.color.setHex(Math.random() > 0.35 ? 0x110c0a : 0x221712);
      s.sp.material.opacity = 0;
      s.vel.copy(vel);
    }

    _spawnGroundFirePatch(hitPos) {
      const bp = this.burnPatches[this.burnIdx];
      this.burnIdx = (this.burnIdx + 1) % this.burnPatches.length;
      const gy = this.getGroundY(hitPos.x, hitPos.z, hitPos.y);
      bp.pos.set(hitPos.x, gy + 0.08, hitPos.z);
      bp.mesh.position.copy(bp.pos);
      bp.mesh.rotation.y = Math.random() * Math.PI * 2;
      const sc = 0.85 + Math.random() * 0.75;
      bp.mesh.scale.set(sc, 1, sc);
      bp.mesh.visible = true;
      bp.age = 0;
      bp.dur = 12.0 + Math.random() * 4.5;
      bp.emitCd = 0;
      bp.active = true;
      bp.u.uLife.value = 1.0;
    }

    _spawnHotVapor(pos, vel, s0, s1, life, maxOp) {
      if (!this.vaporPool || !this.vaporPool.length) return;
      const v = this.vaporPool[this.vaporIdx];
      this.vaporIdx = (this.vaporIdx + 1) % this.vaporPool.length;
      v.active = true;
      v.age = 0;
      v.life = life || 1.45;
      v.s0 = s0 || 0.65;
      v.s1 = s1 || 3.2;
      v.spin = (Math.random() - 0.5) * 1.6;
      v.maxOp = maxOp || 0.48;
      v.sp.visible = true;
      v.sp.position.copy(pos);
      v.sp.material.color.setHex(0xffc98c);
      v.sp.material.opacity = 0;
      v.vel.copy(vel);
    }

    // Aplica uma rotação de eixo em espaço mundial (axisW, angle) diretamente na orientação local de um osso (independe do eixo de bind!)
    _rotateBoneWorldAxis(bone, axisW, angle) {
      if (!bone || !bone.parent || Math.abs(angle) < 1e-5) return;
      const qW = this._tmpQW || (this._tmpQW = new THREE.Quaternion());
      const qP = this._tmpQP || (this._tmpQP = new THREE.Quaternion());
      const qPInv = this._tmpQPI || (this._tmpQPI = new THREE.Quaternion());
      const qLoc = this._tmpQL || (this._tmpQL = new THREE.Quaternion());
      bone.parent.getWorldQuaternion(qP);
      qPInv.copy(qP).invert();
      qW.setFromAxisAngle(axisW, angle);
      qLoc.copy(qPInv).multiply(qW).multiply(qP);
      bone.quaternion.premultiply(qLoc);
      bone.updateMatrixWorld(true);
    }

    // Cabeça e pescoço acompanhando a câmera pros lados/cima/baixo + boca abrindo/fechando soltando vapor quente (no chão e no voo!)
    _applyHeadLookAndBreath(dt, elapsed, camHeading, camPitch, isFiring, isInAir) {
      if (!this.rig || !this.root) return;
      this.root.updateMatrixWorld(true);

      const qRoot = this._tmpRootQ || (this._tmpRootQ = new THREE.Quaternion());
      this.root.getWorldQuaternion(qRoot);
      const fwdW   = (this._tmpFwdW || (this._tmpFwdW = new THREE.Vector3())).set(0, 0, 1).applyQuaternion(qRoot).normalize();
      const upW    = (this._tmpUpW || (this._tmpUpW = new THREE.Vector3())).set(0, 1, 0).applyQuaternion(qRoot).normalize();
      const rightW = (this._tmpRightW || (this._tmpRightW = new THREE.Vector3())).crossVectors(upW, fwdW).normalize();

      // 1) Calcula ângulo relativo da câmera em relação ao corpo do dragão (ativo no chão, no voo e DURANTE a baforada de fogo!)
      let targetYaw = 0;
      let targetPitch = 0;
      if (typeof camHeading === 'number' && isFinite(camHeading)) {
        let dYaw = camHeading - this.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        // Limita a ±74° naturalmente e suaviza se a câmera orbitar completamente atrás da cauda (> 150°)
        const maxTurn = 1.28;
        if (Math.abs(dYaw) > 2.65 && !isFiring) {
          targetYaw = Math.sign(dYaw) * maxTurn * Math.max(0, (Math.PI - Math.abs(dYaw)) / 0.49);
        } else {
          targetYaw = THREE.MathUtils.clamp(dYaw, -maxTurn, maxTurn);
        }
        const rawPitch = typeof camPitch === 'number' ? -camPitch : 0;
        targetPitch = THREE.MathUtils.clamp(rawPitch - this.pitchSmooth * 0.55, -0.58, 0.56);
      }

      const lookRate = isFiring ? 11.0 : 8.2;
      this.headYawSmooth = THREE.MathUtils.lerp(this.headYawSmooth, targetYaw, 1 - Math.exp(-lookRate * dt));
      this.headPitchSmooth = THREE.MathUtils.lerp(this.headPitchSmooth, targetPitch, 1 - Math.exp(-lookRate * dt));

      // 2) Distribui o movimento organicamente pela cadeia de 7 ossos do pescoço + cabeça!
      const chain = this.rig.neckChain || [];
      const weights = [0.09, 0.12, 0.15, 0.16, 0.17, 0.11, 0.20];
      for (let i = 0; i < chain.length; i++) {
        const w = weights[i] !== undefined ? weights[i] : (1.0 / Math.max(1, chain.length));
        const bone = chain[i];
        if (Math.abs(this.headYawSmooth * w) > 1e-4) {
          this._rotateBoneWorldAxis(bone, upW, this.headYawSmooth * w);
        }
        if (Math.abs(this.headPitchSmooth * w) > 1e-4) {
          // -pitch ao redor de rightW levanta o focinho para +Y; +pitch abaixa o focinho!
          this._rotateBoneWorldAxis(bone, rightW, -this.headPitchSmooth * w);
        }
      }

      // 3) Calcula direção exata da mira da boca/cabeça no mundo (para fogo e vapor acompanharem 100% a visão!)
      const qAim = (this._tmpAimQ || (this._tmpAimQ = new THREE.Quaternion())).setFromAxisAngle(upW, this.headYawSmooth);
      const qAimP = (this._tmpAimPQ || (this._tmpAimPQ = new THREE.Quaternion())).setFromAxisAngle(rightW, -this.headPitchSmooth);
      this.aimDirWorld.copy(fwdW).applyQuaternion(qAimP).applyQuaternion(qAim).normalize();
      if (!isFiring && !isInAir && typeof camPitch !== 'number') {
        this.aimDirWorld.y = Math.min(this.aimDirWorld.y, -0.05);
        this.aimDirWorld.normalize();
      }

      // 4) MANDÍBULA & RESPIRAÇÃO: no voo a boca fica FECHADA (só abre cuspindo fogo/rugindo); no chão respira soltando vapor!
      const breathFreq = isInAir ? 0.44 : 0.34;
      const bPhase = (elapsed * breathFreq) % 1.0;
      const jawWave = Math.pow(Math.max(0, Math.sin(bPhase * Math.PI)), 1.35);
      const isAnimJawWide = /^(firebreath|fireball|hover_flame|fly_fireball|bite|bite_left|bite_right|roar)$/.test(this.activeAnimName || '');
      const closeMouthInFlight = isInAir && !isFiring && !isAnimJawWide;
      const targetJawRad = isFiring
        ? (isAnimJawWide ? 0.06 : 0.48)
        : (closeMouthInFlight ? 0.0 : (isAnimJawWide ? 0.0 : (0.015 + jawWave * 0.22)));
      this.jawOpenSmooth = THREE.MathUtils.clamp(
        THREE.MathUtils.lerp(this.jawOpenSmooth, targetJawRad, 1 - Math.exp(-10.0 * dt)),
        0.0, 0.62
      );

      if (this.rig.jaw) {
        if (closeMouthInFlight && this._closedJawQ) {
          // Fecha completamente a boca durante o voo (corrige o z=0.313 aberto de fly_dive/fly_flap/fly_soar!)
          this.rig.jaw.quaternion.copy(this._closedJawQ);
          this.rig.jaw.updateMatrixWorld(true);
        } else if (this.jawOpenSmooth > 0.004) {
          // Aplicado sempre a partir do _preProcQ restaurado pelo _stepMixer -> abre suavemente 0°..20° sem nunca girar 360°!
          const qJaw = (this._tmpJawQ || (this._tmpJawQ = new THREE.Quaternion())).setFromAxisAngle(
            this._tmpZAxis || (this._tmpZAxis = new THREE.Vector3(0, 0, 1)),
            this.jawOpenSmooth
          );
          this.rig.jaw.quaternion.multiply(qJaw);
          this.rig.jaw.updateMatrixWorld(true);
        }
      }

      // Emite jato morno de VAPOR QUENTE pela boca durante a expiração no chão (no ar a boca fica fechada!)
      const exhaling = !isInAir && (bPhase >= 0.30 && bPhase <= 0.78) && !isFiring;
      if (exhaling && this.rig.mouth) {
        this.vaporTimer -= dt;
        if (this.vaporTimer <= 0) {
          this.vaporTimer = 0.085;
          const pM = this._tmpMouthP || (this._tmpMouthP = new THREE.Vector3());
          this.rig.mouth.getWorldPosition(pM);
          const vSpd = 6.2;
          const vVel = this.aimDirWorld.clone().multiplyScalar(vSpd);
          vVel.x += (Math.random() - 0.5) * 2.2;
          vVel.y += 1.8 + Math.random() * 1.4;
          vVel.z += (Math.random() - 0.5) * 2.2;
          const spawnP = pM.clone().addScaledVector(this.aimDirWorld, 0.55);
          this._spawnHotVapor(spawnP, vVel, 0.58, 3.2, 1.55, 0.44);
        }
      }
    }

    // MOVIMENTO PROCEDURAL VIVO NO VOO & PLANAR: cauda serpenteando, pernas fluidas no vento e micro-flexão nas asas!
    _applyFlightProceduralMotion(dt, elapsed) {
      if (!this.rig || !this.root) return;
      this.root.updateMatrixWorld(true);
      const qRoot = this._tmpRootQ || (this._tmpRootQ = new THREE.Quaternion());
      this.root.getWorldQuaternion(qRoot);
      const fwdW   = (this._tmpFwdW || (this._tmpFwdW = new THREE.Vector3())).set(0, 0, 1).applyQuaternion(qRoot).normalize();
      const upW    = (this._tmpUpW || (this._tmpUpW = new THREE.Vector3())).set(0, 1, 0).applyQuaternion(qRoot).normalize();
      const rightW = (this._tmpRightW || (this._tmpRightW = new THREE.Vector3())).crossVectors(upW, fwdW).normalize();

      const isGliding = this._airMode === 'glide' || this._airMode === 'dive' || this.activeAnimName === 'fly_soar';
      const isCharging = (this.superChargeTimer || 0) > 0;
      const isAirIdle = this._airMode === 'air_idle';
      const spdFrac = THREE.MathUtils.clamp((this.airSpeed || 12) / 52.0, 0.15, 1.55);
      const steerNow = this.steerSmooth || 0;
      const tuck = THREE.MathUtils.clamp(this.diveTuckBlend || 0, 0, 1);
      const supB = THREE.MathUtils.clamp(this.superBlend || 0, 0, 1);
      // Sobe suavemente de 0 -> 1 após iniciar o voo (ZERO tremor/chicote brusco na cauda ao decolar!)
      this._flightTailBlend = THREE.MathUtils.lerp(this._flightTailBlend || 0, 1.0, 1 - Math.exp(-1.55 * dt));
      const tFade = this._flightTailBlend;
      const glideMul = (isGliding ? 1.15 : (isAirIdle ? 0.65 : 0.72)) * (1.0 - tuck * 0.55) * tFade;

      // 1) Cauda fluida e majestosa ondulando em cascata suave (Tail1..8) — frequência calma, ZERO tremulação rápida!
      const tail = this.rig.tailChain || [];
      const tailFreq = 1.65 + Math.min(1.15, spdFrac * 0.68) + supB * 0.65;
      for (let i = 0; i < tail.length; i++) {
        const b = tail[i];
        const frac = (i + 1) / Math.max(1, tail.length);
        const ph = elapsed * tailFreq - i * 0.42;
        const swayYaw = Math.sin(ph) * (0.024 + frac * 0.036) * glideMul - steerNow * (0.055 + frac * 0.065) * tFade;
        const wavePitch = Math.cos(ph * 0.8 + 0.5) * (0.012 + frac * 0.020) * glideMul + THREE.MathUtils.clamp(-(this.vertSpeed || 0) * 0.0022, -0.04, 0.04) * tFade;
        this._rotateBoneWorldAxis(b, upW, swayYaw);
        this._rotateBoneWorldAxis(b, rightW, wavePitch);
      }

      // 2) Pernas traseiras se mexendo fluidamente no vento ao planar (no mergulho/supersônico colam aerodinamicamente pra trás!)
      const legFreq = 2.2 + spdFrac * 1.4;
      const legAmp = 0.14 * glideMul * (1.0 - tuck * 0.65);
      const legWaveL = Math.sin(elapsed * legFreq) * legAmp;
      const legWaveR = Math.sin(elapsed * legFreq + 1.35) * legAmp;
      const tuckBias = (isGliding ? 0.16 : 0.06) + tuck * 0.34 + supB * 0.16;
      if (this.rig.legLThigh) {
        this._rotateBoneWorldAxis(this.rig.legLThigh, rightW, tuckBias + legWaveL);
        this._rotateBoneWorldAxis(this.rig.legLThigh, fwdW, -steerNow * 0.16 + Math.cos(elapsed * legFreq * 0.7) * 0.05 * (1.0 - tuck * 0.6));
      }
      if (this.rig.legRThigh) {
        this._rotateBoneWorldAxis(this.rig.legRThigh, rightW, tuckBias + legWaveR);
        this._rotateBoneWorldAxis(this.rig.legRThigh, fwdW, -steerNow * 0.16 - Math.cos(elapsed * legFreq * 0.7) * 0.05 * (1.0 - tuck * 0.6));
      }
      if (this.rig.legLCalf) this._rotateBoneWorldAxis(this.rig.legLCalf, rightW, -0.10 - tuck * 0.28 + Math.sin(elapsed * legFreq - 0.7) * legAmp);
      if (this.rig.legRCalf) this._rotateBoneWorldAxis(this.rig.legRCalf, rightW, -0.10 - tuck * 0.28 + Math.sin(elapsed * legFreq + 0.65) * legAmp);
      if (this.rig.footL)    this._rotateBoneWorldAxis(this.rig.footL, rightW, 0.12 + tuck * 0.26 + Math.sin(elapsed * legFreq - 1.2) * legAmp * 0.8);
      if (this.rig.footR)    this._rotateBoneWorldAxis(this.rig.footR, rightW, 0.12 + tuck * 0.26 + Math.sin(elapsed * legFreq + 0.15) * legAmp * 0.8);

      // 3) ASAS ENCOLHIDAS NO MERGULHO RÁPIDO (falcão-peregrino!) + FLECHA SUPERSÔNICA + RESPIRAÇÃO NO PLANAR!
      const chargeTuck = isCharging ? (1.0 - this.superChargeTimer / Math.max(0.1, this.superChargeDur)) * 0.48 : 0;
      const effTuck = Math.max(tuck, supB * 0.44, chargeTuck);
      if (effTuck > 0.01) {
        // Recua e fecha as asas coladas para trás junto ao corpo conforme mergulha ou dispara em supersônico!
        const sweepBack = effTuck * 0.82;
        const foldDown  = effTuck * 0.46;
        const foreSweep = effTuck * 0.68;
        const handSweep = effTuck * 0.54;
        const hiVib = (tuck + supB) > 0.25 ? Math.sin(elapsed * 26.0) * 0.025 * Math.min(1, tuck + supB) : 0;
        if (this.rig.wingLUpArm) {
          this._rotateBoneWorldAxis(this.rig.wingLUpArm, upW,   sweepBack);
          this._rotateBoneWorldAxis(this.rig.wingLUpArm, fwdW, -foldDown + hiVib);
        }
        if (this.rig.wingRUpArm) {
          this._rotateBoneWorldAxis(this.rig.wingRUpArm, upW,  -sweepBack);
          this._rotateBoneWorldAxis(this.rig.wingRUpArm, fwdW,  foldDown - hiVib);
        }
        if (this.rig.wingLForearm) {
          this._rotateBoneWorldAxis(this.rig.wingLForearm, upW,  -foreSweep * 0.55);
          this._rotateBoneWorldAxis(this.rig.wingLForearm, fwdW, -foreSweep * 0.48 - hiVib);
        }
        if (this.rig.wingRForearm) {
          this._rotateBoneWorldAxis(this.rig.wingRForearm, upW,   foreSweep * 0.55);
          this._rotateBoneWorldAxis(this.rig.wingRForearm, fwdW,  foreSweep * 0.48 + hiVib);
        }
        if (this.rig.wingLHand) this._rotateBoneWorldAxis(this.rig.wingLHand, upW,  handSweep);
        if (this.rig.wingRHand) this._rotateBoneWorldAxis(this.rig.wingRHand, upW, -handSweep);
      } else if (isGliding) {
        const wingBreath = Math.sin(elapsed * 2.1) * 0.065 + Math.sin(elapsed * 4.8) * 0.022 * spdFrac;
        const wingTurn = steerNow * 0.08;
        if (this.rig.wingLForearm) this._rotateBoneWorldAxis(this.rig.wingLForearm, fwdW,  wingBreath - wingTurn);
        if (this.rig.wingRForearm) this._rotateBoneWorldAxis(this.rig.wingRForearm, fwdW, -wingBreath - wingTurn);
        if (this.rig.wingLHand)    this._rotateBoneWorldAxis(this.rig.wingLHand, fwdW,  wingBreath * 1.45);
        if (this.rig.wingRHand)    this._rotateBoneWorldAxis(this.rig.wingRHand, fwdW, -wingBreath * 1.45);
      }
      if (this.dragonUniforms && this.dragonUniforms.uWingClothFlutter) {
        const tgtFlutter = THREE.MathUtils.clamp(0.38 + spdFrac * 0.75 + (tuck + supB) * 0.55, 0.35, 1.85);
        this.dragonUniforms.uWingClothFlutter.value = THREE.MathUtils.lerp(this.dragonUniforms.uWingClothFlutter.value, tgtFlutter, 1 - Math.exp(-6.0 * dt));
      }
    }

    // NOVA POSTURA DE IDLE MAJESTOSO NO CHÃO (respiração profunda no tronco/asas + inspeção alerta + peso nas patas!)
    _applyMajesticIdleMotion(dt, elapsed) {
      if (!this.rig || !this.root) return;
      if (Math.abs(this.speed || 0) > 0.6 || (this.attackTimer || 0) > 0) return;
      const qRoot = this._tmpRootQ || (this._tmpRootQ = new THREE.Quaternion());
      this.root.getWorldQuaternion(qRoot);
      const fwdW   = (this._tmpFwdW || (this._tmpFwdW = new THREE.Vector3())).set(0, 0, 1).applyQuaternion(qRoot).normalize();
      const upW    = (this._tmpUpW || (this._tmpUpW = new THREE.Vector3())).set(0, 1, 0).applyQuaternion(qRoot).normalize();
      const rightW = (this._tmpRightW || (this._tmpRightW = new THREE.Vector3())).crossVectors(upW, fwdW).normalize();

      const br = Math.sin(elapsed * 1.55);
      const shiftW = Math.sin(elapsed * 0.62);
      // Peito estufando e erguendo majestosamente na respiração
      if (this.rig.spine2) this._rotateBoneWorldAxis(this.rig.spine2, rightW, -0.045 + br * 0.032);
      if (this.rig.spine3) this._rotateBoneWorldAxis(this.rig.spine3, rightW, -0.055 + br * 0.038);
      // Asas acomodando e respirando nas costas
      const wingIdle = 0.05 + br * 0.045;
      if (this.rig.wingLUpArm) this._rotateBoneWorldAxis(this.rig.wingLUpArm, fwdW,  wingIdle);
      if (this.rig.wingRUpArm) this._rotateBoneWorldAxis(this.rig.wingRUpArm, fwdW, -wingIdle);
      // Sutil transferência de peso entre as patas traseiras
      if (this.rig.legLThigh) this._rotateBoneWorldAxis(this.rig.legLThigh, fwdW, shiftW * 0.035);
      if (this.rig.legRThigh) this._rotateBoneWorldAxis(this.rig.legRThigh, fwdW, shiftW * 0.035);
      // Pescoço erguido em postura dominante
      if (this.rig.neckChain && this.rig.neckChain.length >= 2) {
        this._rotateBoneWorldAxis(this.rig.neckChain[0], rightW, -0.075 + br * 0.025);
        this._rotateBoneWorldAxis(this.rig.neckChain[1], upW, Math.sin(elapsed * 0.48) * 0.08);
      }
    }

    // Atualiza rastros de vento distorcido nas asas + faixas de ar ao voar!
    _updateWingWindTrails(dt, elapsed, isFlyingNow) {
      if (!this.wingTrails || !this.wingTrails.length) return;
      const spd = this.vel ? this.vel.length() : (this.airSpeed || 0);
      const spdFrac = THREE.MathUtils.clamp((spd - 10.0) / 36.0, 0, 1.0);
      const active = Boolean(isFlyingNow && this.root && this.root.visible && this.rig && spd > 9.0);
      const tgtOp = active ? THREE.MathUtils.clamp(0.36 + spdFrac * 0.64, 0, 1.0) : 0.0;
      const tipPos = this._tmpTrailP || (this._tmpTrailP = new THREE.Vector3());
      const qRoot = this._tmpRootQ || (this._tmpRootQ = new THREE.Quaternion());
      if (this.root) this.root.getWorldQuaternion(qRoot);
      const upRef = (this._tmpTrailUp || (this._tmpTrailUp = new THREE.Vector3())).set(0, 1, 0).applyQuaternion(qRoot).normalize();
      const rightRef = (this._tmpTrailR || (this._tmpTrailR = new THREE.Vector3())).set(1, 0, 0).applyQuaternion(qRoot).normalize();

      for (let t = 0; t < this.wingTrails.length; t++) {
        const tr = this.wingTrails[t];
        tr.opacity = THREE.MathUtils.lerp(tr.opacity, tgtOp, 1 - Math.exp(-(active ? 7.0 : 4.5) * dt));
        tr.mat.uniforms.uTime.value = elapsed;
        tr.mat.uniforms.uOpacity.value = tr.opacity;
        tr.mat.uniforms.uSpeed.value = spdFrac;
        const bone = this.rig ? this.rig[tr.key] : null;
        if (!bone || tr.opacity < 0.015) {
          tr.mesh.visible = false;
          if (!active) tr.init = false;
          continue;
        }
        bone.getWorldPosition(tipPos);
        const sideDir = (t % 2 === 0 ? upRef : upRef).clone().addScaledVector(rightRef, (t < 2 ? 0.35 : -0.35)).normalize();
        if (!tr.init) {
          for (let i = 0; i <= tr.segs; i++) {
            tr.pts[i].pos.copy(tipPos);
            tr.pts[i].side.copy(sideDir);
          }
          tr.init = true;
        } else {
          const follow = Math.min(0.92, dt * (28.0 + spd * 0.45));
          for (let i = tr.segs; i > 0; i--) {
            tr.pts[i].pos.lerp(tr.pts[i - 1].pos, follow);
            tr.pts[i].side.lerp(tr.pts[i - 1].side, follow).normalize();
          }
          tr.pts[0].pos.copy(tipPos);
          tr.pts[0].side.copy(sideDir);
        }
        const arr = tr.geo.attributes.position.array;
        for (let i = 0; i <= tr.segs; i++) {
          const frac = i / tr.segs;
          const halfW = THREE.MathUtils.lerp(tr.w0, tr.w1, Math.pow(frac, 0.72)) * (0.72 + 0.50 * spdFrac);
          const p = tr.pts[i].pos;
          const sd = tr.pts[i].side;
          const k = i * 6;
          arr[k]     = p.x - sd.x * halfW;
          arr[k + 1] = p.y - sd.y * halfW;
          arr[k + 2] = p.z - sd.z * halfW;
          arr[k + 3] = p.x + sd.x * halfW;
          arr[k + 4] = p.y + sd.y * halfW;
          arr[k + 5] = p.z + sd.z * halfW;
        }
        tr.geo.attributes.position.needsUpdate = true;
        tr.mesh.visible = true;
      }

      // Efeito de movimento extra no ar: finos puffs de vento rasgando ao redor do dragão em alta velocidade!
      if (active && spd > 22 && this.flightFX && this.flightFX.spawnPuff && this.flightFX.windTex) {
        this._airStreakTimer -= dt;
        if (this._airStreakTimer <= 0) {
          this._airStreakTimer = THREE.MathUtils.lerp(0.11, 0.04, spdFrac);
          const sideSign = Math.random() < 0.5 ? -1 : 1;
          const pOff = this.pos.clone()
            .addScaledVector(rightRef, sideSign * (4.0 + Math.random() * 9.5))
            .addScaledVector(upRef, (Math.random() - 0.5) * 4.2);
          this.flightFX.spawnPuff(
            pOff,
            this.vel.clone().multiplyScalar(-0.35),
            this.flightFX.windTex,
            0xdccbc4,
            1.2, 4.4, 0.36, 0.24 * spdFrac, 1.2, 0.0
          );
        }
      }
    }

    // RASTRO NATURAL E SUAVE NO SOLO AO ANDAR + CAUDA VARRENDO A AREIA SEM BOLOTAS ARTIFICIAIS (v116)
    _stampDragonGroundSandTracks(dt) {
      if (!this.stampSandFn || !this.rig) return;
      const pTmp = this._tmpClipA || (this._tmpClipA = new THREE.Vector3());
      const stampSpread = (key, bone, minDist, baseR, baseStr, emitDust, isTail) => {
        if (!bone) return;
        bone.getWorldPosition(pTmp);
        const gY = this.getGroundY ? this.getGroundY(pTmp.x, pTmp.z, pTmp.y) : 0;
        if (pTmp.y - gY > 2.25) return;
        const prev = this._prevSandPts[key];
        if (!prev) {
          this._prevSandPts[key] = { x: pTmp.x, z: pTmp.z };
          return;
        }
        const dx = pTmp.x - prev.x;
        const dz = pTmp.z - prev.z;
        const dist = Math.hypot(dx, dz);
        if (dist < minDist) return;
        if (dist > 14.0) {
          prev.x = pTmp.x; prev.z = pTmp.z;
          return;
        }
        const yawM = Math.atan2(dx, dz);
        const px = -dz / dist, pz = dx / dist;
        // Marca principal natural e rasa (afunda um pouco sem criar bolotas de massa amassada!)
        this.stampSandFn(pTmp.x, pTmp.z, yawM, baseR, baseStr);
        if (!isTail) {
          // Leve espalhamento natural na borda da pegada (1 selo lateral suave e amplo)
          const sideSign = Math.random() < 0.5 ? -1 : 1;
          this.stampSandFn(
            pTmp.x + px * sideSign * baseR * 0.52,
            pTmp.z + pz * sideSign * baseR * 0.52,
            yawM + (Math.random() - 0.5) * 0.5,
            baseR * 1.15,
            baseStr * 0.42
          );
        }
        if (emitDust && this.flightFX && this.flightFX.spawnPuff && this.flightFX.dustTex && (this._tailSandDustCd || 0) <= 0) {
          this._tailSandDustCd = 0.14;
          const spdV = Math.min(10, dist / Math.max(0.02, dt));
          for (let k = 0; k < 2; k++) {
            const side = k === 0 ? 1 : -1;
            this.flightFX.spawnPuff(
              new THREE.Vector3(pTmp.x + px * side * 0.55, gY + 0.18, pTmp.z + pz * side * 0.55),
              new THREE.Vector3(px * side * (1.4 + spdV * 0.22), 1.2 + Math.random() * 1.5, pz * side * (1.4 + spdV * 0.22)),
              this.flightFX.dustTex,
              k === 0 ? 0xdf9952 : 0xbd7334,
              0.75, 2.8, 0.78, 0.38, 1.8, -0.8
            );
          }
        }
        prev.x = pTmp.x; prev.z = pTmp.z;
      };

      this._tailSandDustCd = Math.max(0, (this._tailSandDustCd || 0) - dt);
      const runB = this.groundRunFrac || 0;
      const moving = Math.abs(this.speed || 0) > 0.35 || Math.abs(this.steerSmooth || 0) > 0.12;
      if (moving) {
        // Pegadas largas, espaçadas e suaves afundando levemente a areia de forma orgânica!
        stampSpread('footL', this.rig.toeL || this.rig.footL, 1.65, 1.10 + runB * 0.35, 0.34 + runB * 0.12, false, false);
        stampSpread('footR', this.rig.toeR || this.rig.footR, 1.65, 1.10 + runB * 0.35, 0.34 + runB * 0.12, false, false);
        stampSpread('wingL', this.rig.wingLThumb || this.rig.wingL, 1.75, 1.00 + runB * 0.30, 0.28 + runB * 0.10, false, false);
        stampSpread('wingR', this.rig.wingRThumb || this.rig.wingR, 1.75, 1.00 + runB * 0.30, 0.28 + runB * 0.10, false, false);
      }
      // Cauda varrendo e espalhando suavemente a areia do chão (sem empilhar crateras!)
      stampSpread('tail2', this.rig.tailMid2, 1.35, 1.25, 0.22, true, true);
      stampSpread('tailE', this.rig.tailEnd,  1.20, 1.05, 0.20, true, true);
    }

    // PLANTA EXATAMENTE AS ASAS (punhos/garras) E A CAUDA NO SOLO EM PLANO OU DUNAS (zero flutuação e zero penetração, igual ao player!)
    _preventGroundClipping(dt) {
      if (!this.rig || !this.root) return;
      const S = this.dragonScale || 1.0;
      this.root.updateMatrixWorld(true);
      const qRoot = this._tmpRootQ || (this._tmpRootQ = new THREE.Quaternion());
      this.root.getWorldQuaternion(qRoot);
      const fwdW   = (this._tmpFwdW || (this._tmpFwdW = new THREE.Vector3())).set(0, 0, 1).applyQuaternion(qRoot).normalize();
      const upW    = (this._tmpUpW || (this._tmpUpW = new THREE.Vector3())).set(0, 1, 0).applyQuaternion(qRoot).normalize();
      const rightW = (this._tmpRightW || (this._tmpRightW = new THREE.Vector3())).crossVectors(upW, fwdW).normalize();

      const pA = this._tmpClipA || (this._tmpClipA = new THREE.Vector3());
      const pB = this._tmpClipB || (this._tmpClipB = new THREE.Vector3());

      // 0) BALANÇO FLUIDO PROCEDURAL DA CAUDA (propagação em onda de Tail1..8 + contrapeso nas curvas!) & BALANÇO DE PESO DAS PATAS AO VIRAR!
      const tail = this.rig.tailChain || [];
      const tClk = this.dragonUniforms ? (this.dragonUniforms.uTime.value || 0) : 0;
      const moveAmt = THREE.MathUtils.clamp(Math.abs(this.speed || 0) / 6.0, 0, 1.4);
      const steerNow = this.steerSmooth || 0;
      const turnWeight = THREE.MathUtils.clamp(Math.abs(steerNow), 0, 1);
      // 0A) Patas balançando / transferindo peso conforme vira o dragão no solo!
      if (turnWeight > 0.02 && this.rig.legLThigh && this.rig.legRThigh) {
        this._turnLegPhase = (this._turnLegPhase || 0) + dt * (5.2 + moveAmt * 2.8);
        const legSwing = Math.sin(this._turnLegPhase) * 0.22 * turnWeight;
        const leanBias = steerNow * 0.14;
        // Oscilação alternada frente/trás (eixo rightW) + leve abertura lateral acompanhando o giro!
        this._rotateBoneWorldAxis(this.rig.legLThigh, rightW,  legSwing + leanBias);
        this._rotateBoneWorldAxis(this.rig.legRThigh, rightW, -legSwing - leanBias);
        this._rotateBoneWorldAxis(this.rig.legLThigh, fwdW,    leanBias * 0.55);
        this._rotateBoneWorldAxis(this.rig.legRThigh, fwdW,    leanBias * 0.55);
      }
      // 0B) Cauda serpenteando fluidamente em onda (parado suave, andando/correndo em contrapeso e curvando no giro!)
      for (let i = 0; i < tail.length; i++) {
        const b = tail[i];
        const segFrac = (i + 1) / Math.max(1, tail.length);
        const waveFreq = 2.0 + moveAmt * 2.4 + turnWeight * 1.4;
        const waveAmp = (0.048 + moveAmt * 0.068 + (this.groundRunFrac || 0) * 0.040) * (0.45 + segFrac * 0.85);
        const phase = (moveAmt > 0.12 ? (this.groundStridePhase || tClk * 3.0) : tClk * waveFreq) - i * 0.56;
        // Contrapeso da curva (curva fluida na direção oposta ao giro) + serpenteio suave ao longo de upW!
        const swayYaw = Math.sin(phase) * waveAmp - steerNow * (0.085 + segFrac * 0.075);
        if (Math.abs(swayYaw) > 0.0005) {
          this._rotateBoneWorldAxis(b, upW, swayYaw);
        }
      }

      // 1) CAUDA: mantém cada vértebra rente à areia sem atravessar dunas nem flutuar alto!
      for (let i = 0; i < tail.length; i++) {
        const b = tail[i];
        b.getWorldPosition(pA);
        if (i + 1 < tail.length) {
          tail[i + 1].getWorldPosition(pB);
        } else {
          const bq = this._tmpTQ || (this._tmpTQ = new THREE.Quaternion());
          b.getWorldQuaternion(bq);
          pB.set(1.55 * S, 0, 0).applyQuaternion(bq).add(pA);
        }
        const gB = this.getGroundY(pB.x, pB.z, pB.y);
        const clearance = (0.96 - i * 0.025) * S;
        const pen = (gB + clearance) - pB.y;
        const segLen = Math.max(0.9 * S, pA.distanceTo(pB));
        const rawLift = pen > 0 ? Math.asin(THREE.MathUtils.clamp(pen / segLen, 0, 0.90)) : 0;
        const targetAng = THREE.MathUtils.clamp(rawLift * 1.08, 0, 0.78);
        const curAng = this._tailLiftAngles[i] || 0;
        const rate = targetAng > curAng ? 22.0 : 9.0;
        const nextAng = THREE.MathUtils.lerp(curAng, targetAng, 1 - Math.exp(-rate * dt));
        this._tailLiftAngles[i] = nextAng;
        if (nextAng > 0.002) {
          this._rotateBoneWorldAxis(b, rightW, nextAng);
        }
      }

      // 2) ASAS ESQUERDA & DIREITA: calibração exata nos vértices reais dos punhos/dedos (LThumb1/RThumb1 & LFinger/RFinger) -> PISAM FIRME NO CHÃO IGUAL ÀS PATAS!
      const isIdleClip = (this.activeAnimName === 'idle');
      const solveWingSide = (tips, thumb, upArm, forearm, hand, sideSign, curKey, handKey, isLeft) => {
        if (!tips || !tips.length || !upArm) return;
        let maxPen = -99.0; // > 0 = abaixo do solo (precisa subir); < 0 = acima do solo (distância da areia)
        for (let i = 0; i < tips.length; i++) {
          const bone = tips[i];
          bone.getWorldPosition(pB);
          const gT = this.getGroundY(pB.x, pB.z, pB.y);
          // Offset real medido em alduin.glb: dedos LFinger12/21/22 têm vértices ~0.35*S abaixo; LThumb1 em idle (ground_injured) cai mais (~0.92*S)
          const isTh = (bone === thumb);
          const off = (isTh ? ((isIdleClip && isLeft) ? 1.48 : 0.42) : 0.35) * S;
          const pen = (gT + off) - pB.y;
          if (pen > maxPen) maxPen = pen;
        }
        // Se penetrou (<0 acima -> maxPen > 0): ergue o exato necessário para tocar gT+0.01m!
        // Se está em fase de apoio no solo mas pairando ligeiramente acima (ex: depressão de duna, maxPen em [-0.85*S, -0.02*S]): ABAIXA suavemente para o punho pisar na areia!
        let targetLift = 0;
        if (maxPen > 0) {
          targetLift = THREE.MathUtils.clamp(maxPen / (2.5 * S), 0, 0.95);
        } else if (maxPen > -0.95 * S) {
          targetLift = THREE.MathUtils.clamp(maxPen / (3.4 * S), -0.24, 0);
        }
        const prevLift = this[curKey] || 0;
        const rate = Math.abs(targetLift) > Math.abs(prevLift) ? 20.0 : 10.0;
        const nextLift = THREE.MathUtils.lerp(prevLift, targetLift, 1 - Math.exp(-rate * dt));
        this[curKey] = nextLift;
        if (Math.abs(nextLift) > 0.0015) {
          this._rotateBoneWorldAxis(upArm, fwdW, sideSign * nextLift * 0.62);
          if (forearm) this._rotateBoneWorldAxis(forearm, fwdW, sideSign * nextLift * 0.46);
        }
        // Ajuste fino final do punho/mão após mover o braço, zerando qualquer invasão residual da ponta dos dedos!
        if (hand) {
          let tipPen = 0;
          for (let i = 0; i < tips.length; i++) {
            const bone = tips[i];
            bone.getWorldPosition(pB);
            const gT = this.getGroundY(pB.x, pB.z, pB.y);
            const isTh = (bone === thumb);
            const off = (isTh ? ((isIdleClip && isLeft) ? 1.44 : 0.40) : 0.34) * S;
            const pen = (gT + off) - pB.y;
            if (pen > tipPen) tipPen = pen;
          }
          const tgtH = THREE.MathUtils.clamp(tipPen / (1.55 * S), 0, 0.78);
          const prevH = this[handKey] || 0;
          const nextH = THREE.MathUtils.lerp(prevH, tgtH, 1 - Math.exp(-(tgtH > prevH ? 24.0 : 10.0) * dt));
          this[handKey] = nextH;
          if (nextH > 0.0015) this._rotateBoneWorldAxis(hand, fwdW, sideSign * nextH);
        }
      };
      solveWingSide(this.rig.wingLTips, this.rig.wingLThumb, this.rig.wingLUpArm, this.rig.wingLForearm, this.rig.wingLHand, +1, '_wingLiftL', '_wingHandLiftL', true);
      solveWingSide(this.rig.wingRTips, this.rig.wingRThumb, this.rig.wingRUpArm, this.rig.wingRForearm, this.rig.wingRHand, -1, '_wingLiftR', '_wingHandLiftR', false);
    }

    _spawnFireStream(burst) {
      if (!this.rig || !this.rig.mouth) return;
      this.root.updateMatrixWorld(true);
      const pM = new THREE.Vector3();
      this.rig.mouth.getWorldPosition(pM);
      // Direção da baforada acompanha 100% a cabeça/visão da câmera!
      const fwd = (this.aimDirWorld && this.aimDirWorld.lengthSq() > 0.1)
        ? this.aimDirWorld.clone().normalize()
        : new THREE.Vector3(0, this.isMountedFlying ? -0.18 : -0.22, 1).applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion())).normalize();

      // 1) Jato de LABAREDAS VIBRANTES (núcleo amarelo brilhante + bordas vermelho-fogo!)
      const nF = burst ? 9 : 4;
      for (let i = 0; i < nF; i++) {
        const isCore = (i % 2 === 0);
        const p0 = pM.clone().addScaledVector(fwd, 0.7 + i * 0.55);
        const spd = (burst ? 48 : 38) + (this.airSpeed || 0) * 0.65 + Math.random() * 12;
        const vel = fwd.clone().multiplyScalar(spd).add(new THREE.Vector3(
          (Math.random() - 0.5) * (isCore ? 3.2 : 6.2),
          (Math.random() - 0.5) * 3.0,
          (Math.random() - 0.5) * (isCore ? 3.2 : 6.2)
        ));
        this._spawnFlameParticle(
          p0, vel,
          isCore ? (1.3 + Math.random() * 0.8) : (1.8 + Math.random() * 1.1),
          isCore ? (4.8 + Math.random() * 2.2) : (6.8 + Math.random() * 2.8),
          isCore ? (0.48 + Math.random() * 0.25) : (0.68 + Math.random() * 0.32),
          isCore
        );
      }

      // 2) FUMAÇA DENSA PRETA saindo espessa e cinematográfica em volta das chamas!
      const nS = burst ? 5 : 2;
      for (let i = 0; i < nS; i++) {
        const pS = pM.clone().addScaledVector(fwd, 2.8 + Math.random() * 4.5);
        pS.y += 0.5 + Math.random() * 1.2;
        const velS = fwd.clone().multiplyScalar(14 + Math.random() * 9).add(new THREE.Vector3(
          (Math.random() - 0.5) * 5.0, 4.2 + Math.random() * 4.0, (Math.random() - 0.5) * 5.0
        ));
        this._spawnBlackSmoke(pS, velS, 2.2 + Math.random() * 1.2, 8.8 + Math.random() * 3.8, 2.0 + Math.random() * 1.2, 0.86);
      }

      // 3) Luz dinâmica de fogo com leve bloom alaranjado-amarelado!
      if (this.fireLight) {
        this.fireLight.position.copy(pM).addScaledVector(fwd, 7.5);
        this.fireLight.intensity = 12.0 + Math.random() * 6.0;
      }

      // 4) Checa onde a baforada atinge o chão e incendeia o terreno com brasas + chamas + fumaça preta!
      if (this.burnSpawnCd <= 0) {
        for (let step = 4; step <= 38; step += 3) {
          const probe = pM.clone().addScaledVector(fwd, step);
          const gy = this.getGroundY(probe.x, probe.z, probe.y);
          if (probe.y <= gy + 1.8) {
            this._spawnGroundFirePatch(probe);
            this.burnSpawnCd = 0.16;
            break;
          }
        }
      }
    }

    _spawnIdleNostrilSmoke() {
      if (!this.rig || !this.rig.mouth) return;
      const pM = new THREE.Vector3();
      this.rig.mouth.getWorldPosition(pM);
      this._spawnBlackSmoke(
        pM,
        new THREE.Vector3(Math.sin(this.yaw) * 3.0 + (Math.random() - 0.5) * 1.5, 2.2 + Math.random() * 1.2, Math.cos(this.yaw) * 3.0 + (Math.random() - 0.5) * 1.5),
        1.1, 4.2, 1.8, 0.52
      );
    }

    _updateFireAndSmoke(dt, elapsed) {
      if (this.burnSpawnCd > 0) this.burnSpawnCd = Math.max(0, this.burnSpawnCd - dt);
      if (this.fireLight) {
        this.fireLight.intensity = Math.max(0, this.fireLight.intensity - dt * 32.0);
      }

      // Atualiza labaredas vibrantes (transição amarelo-branco -> laranja -> vermelho fogo!)
      const cA = this._tmpCA || (this._tmpCA = new THREE.Color());
      const cB = this._tmpCB || (this._tmpCB = new THREE.Color());
      for (let i = 0; i < this.flamePool.length; i++) {
        const f = this.flamePool[i];
        if (!f.active) continue;
        f.age += dt;
        if (f.age >= f.life) { f.active = false; f.sp.visible = false; continue; }
        const p = f.age / f.life;
        f.sp.position.addScaledVector(f.vel, dt);
        f.vel.multiplyScalar(1 - Math.min(0.8, dt * 1.4));
        f.vel.y += 5.5 * dt;
        // Se bater na areia, desliza espalhando fogo pelo chão!
        const gy = this.getGroundY(f.sp.position.x, f.sp.position.z, f.sp.position.y);
        if (f.sp.position.y < gy + 0.65) {
          f.sp.position.y = gy + 0.65;
          f.vel.y = Math.max(2.2, Math.abs(f.vel.y) * 0.25);
        }
        const sc = THREE.MathUtils.lerp(f.s0, f.s1, Math.pow(p, 0.65));
        f.sp.scale.set(sc, sc, 1);
        f.sp.material.rotation += f.spin * dt;
        cA.setHex(f.hotCol); cB.setHex(f.coolCol);
        f.sp.material.color.copy(cA).lerp(cB, Math.pow(p, 0.72));
        f.sp.material.opacity = Math.sin(p * Math.PI) * 0.96;
      }

      // Atualiza fumaça densa preta subindo pesada e cinematográfica!
      for (let i = 0; i < this.smokePool.length; i++) {
        const s = this.smokePool[i];
        if (!s.active) continue;
        s.age += dt;
        if (s.age >= s.life) { s.active = false; s.sp.visible = false; continue; }
        const p = s.age / s.life;
        s.sp.position.addScaledVector(s.vel, dt);
        s.vel.multiplyScalar(1 - Math.min(0.65, dt * 0.9));
        s.vel.y += 2.4 * dt;
        const sc = THREE.MathUtils.lerp(s.s0, s.s1, Math.pow(p, 0.6));
        s.sp.scale.set(sc, sc, 1);
        s.sp.material.rotation += s.spin * dt;
        const env = p < 0.18 ? (p / 0.18) : (1.0 - Math.pow((p - 0.18) / 0.82, 1.35));
        s.sp.material.opacity = env * s.maxOp;
      }

      // Atualiza vapor quente da respiração subindo e dissipando suavemente!
      if (this.vaporPool) {
        const vHot = this._tmpVH || (this._tmpVH = new THREE.Color(0xffc98c));
        const vCool = this._tmpVC || (this._tmpVC = new THREE.Color(0xd8cfc8));
        for (let i = 0; i < this.vaporPool.length; i++) {
          const v = this.vaporPool[i];
          if (!v.active) continue;
          v.age += dt;
          if (v.age >= v.life) { v.active = false; v.sp.visible = false; continue; }
          const p = v.age / v.life;
          v.sp.position.addScaledVector(v.vel, dt);
          v.vel.multiplyScalar(1 - Math.min(0.75, dt * 1.65));
          v.vel.y += 1.6 * dt;
          const sc = THREE.MathUtils.lerp(v.s0, v.s1, Math.pow(p, 0.65));
          v.sp.scale.set(sc, sc, 1);
          v.sp.material.rotation += v.spin * dt;
          v.sp.material.color.copy(vHot).lerp(vCool, Math.min(1, p * 1.4));
          const env = p < 0.16 ? (p / 0.16) : (1.0 - Math.pow((p - 0.16) / 0.84, 1.3));
          v.sp.material.opacity = env * v.maxOp;
        }
      }

      // Atualiza manchas queimadas no chão (brasas + chamas vermelhas/amarelas + fumaça preta espessa subindo!)
      for (let i = 0; i < this.burnPatches.length; i++) {
        const bp = this.burnPatches[i];
        if (!bp.active) continue;
        bp.age += dt;
        if (bp.age >= bp.dur) {
          bp.active = false;
          bp.mesh.visible = false;
          continue;
        }
        const rem = 1.0 - bp.age / bp.dur;
        bp.u.uTime.value = elapsed;
        bp.u.uLife.value = rem;
        bp.emitCd -= dt;
        if (bp.emitCd <= 0 && rem > 0.12) {
          bp.emitCd = 0.14 + Math.random() * 0.14;
          const ox = (Math.random() - 0.5) * 4.4;
          const oz = (Math.random() - 0.5) * 4.4;
          const fp = new THREE.Vector3(bp.pos.x + ox, bp.pos.y + 0.45, bp.pos.z + oz);
          if (rem > 0.28) {
            this._spawnFlameParticle(
              fp,
              new THREE.Vector3((Math.random() - 0.5) * 1.4, 3.2 + Math.random() * 2.8, (Math.random() - 0.5) * 1.4),
              1.1 * rem, 3.2 * rem, 0.55 + Math.random() * 0.35, Math.random() > 0.45
            );
          }
          // Coluna de fumaça preta densa erguendo da terra queimada!
          this._spawnBlackSmoke(
            new THREE.Vector3(bp.pos.x + ox * 0.8, bp.pos.y + 1.2, bp.pos.z + oz * 0.8),
            new THREE.Vector3((Math.random() - 0.5) * 1.8, 3.8 + Math.random() * 2.4, (Math.random() - 0.5) * 1.8),
            1.8, 7.2, 2.4 + Math.random() * 1.4, 0.84 * Math.min(1, rem * 1.6)
          );
        }
      }
    }

    _plantFeetOnGround(dt) {
      if (!this.modelRoot || !this.rig) return;
      const S = this.dragonScale || 1.0;
      const gy = this.getGroundY(this.pos.x, this.pos.z, this.pos.y);
      this.pos.y = gy;
      this.root.position.copy(this.pos);
      this.root.updateMatrixWorld(true);
      const fL = this.rig.toeL || this.rig.footL;
      const fR = this.rig.toeR || this.rig.footR;
      if (fL && fR) {
        const pL = this._tmpFL || (this._tmpFL = new THREE.Vector3());
        const pR = this._tmpFR || (this._tmpFR = new THREE.Vector3());
        fL.getWorldPosition(pL);
        fR.getWorldPosition(pR);
        const gL = this.getGroundY(pL.x, pL.z, gy);
        const gR = this.getGroundY(pR.x, pR.z, gy);
        // Distância real medida em alduin.glb entre NPC_LLegToe1/RLegToe1 e os vértices da sola/garras -> PÉS RENTE À AREIA IGUAL AO PLAYER!
        const soleOff = (this.activeAnimName === 'idle' ? 0.43 : 0.34) * S;
        const minClear = Math.min((pL.y - soleOff) - gL, (pR.y - soleOff) - gR);
        const tgtY = THREE.MathUtils.clamp(this.modelRoot.position.y - minClear, -0.75 * S, 1.45 * S);
        this.modelRoot.position.y = THREE.MathUtils.lerp(this.modelRoot.position.y, tgtY, 1 - Math.exp(-16.0 * dt));
        this.root.updateMatrixWorld(true);
      }
    }

    _alignTerrainTilt(dt) {
      const S = this.dragonScale || 1.0;
      const gy = this.getGroundY(this.pos.x, this.pos.z, this.pos.y);
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      const rx = -fz, rz = fx;
      // Amostra exatamente a distância entre os punhos dianteiros das asas e as patas traseiras -> todas as 4 pontas acompanham dunas e ladeiras!
      const spanF = 4.6 * S;
      const spanS = 3.2 * S;
      const hF = this.getGroundY(this.pos.x + fx * spanF, this.pos.z + fz * spanF, gy);
      const hB = this.getGroundY(this.pos.x - fx * spanF, this.pos.z - fz * spanF, gy);
      const hR = this.getGroundY(this.pos.x + rx * spanS, this.pos.z + rz * spanS, gy);
      const hL = this.getGroundY(this.pos.x - rx * spanS, this.pos.z - rz * spanS, gy);
      const tP = THREE.MathUtils.clamp(-Math.atan2(hF - hB, spanF * 2.0), -0.34, 0.34);
      const tR = THREE.MathUtils.clamp(Math.atan2(hR - hL, spanS * 2.0), -0.28, 0.28);
      this.pitchSmooth = THREE.MathUtils.lerp(this.pitchSmooth, tP, 1 - Math.exp(-7.5 * dt));
      this.rollSmooth = THREE.MathUtils.lerp(this.rollSmooth, tR, 1 - Math.exp(-7.5 * dt));
    }

    update(dt, elapsed, heroPos, rideInput, camLook) {
      this._updateFireAndSmoke(dt, elapsed);
      if (this.state === 'hidden' || !this.loaded) return;

      this.dragonUniforms.uTime.value = elapsed;
      const gAtDrag = this.getGroundY(this.pos.x, this.pos.z, this.pos.y);
      this.dragonUniforms.uGroundY.value = gAtDrag;

      const isInAir = (this.state === 'flying_in' || this.state === 'landing_flare' || this.state === 'taking_off' || (this.isMounted && this.isMountedFlying));
      const spdAirNow = isInAir ? Math.max(22.0, this.airSpeed || this.speed || 28.0) : 0.0;
      const targetFlutter = isInAir ? THREE.MathUtils.clamp((spdAirNow / 38.0) * (this.activeAnimName === 'fly_glide' ? 0.85 : 0.55), 0.20, 0.95) : 0.0;
      this.dragonUniforms.uWingClothFlutter.value = THREE.MathUtils.lerp(this.dragonUniforms.uWingClothFlutter.value || 0, targetFlutter, 1 - Math.exp(-5.0 * dt));
      this.stateTimer += dt;
      if (this.attackTimer > 0) this.attackTimer = Math.max(0, this.attackTimer - dt);

      // MODO MONTADO
      if (this.isMounted && rideInput) {
        const { fIn, rIn, upIn, shift, camHeading, camPitch, fireHeld } = rideInput;
        this.steerSmooth = THREE.MathUtils.lerp(this.steerSmooth || 0, -rIn, 1 - Math.exp(-6.5 * dt));
        this.dragonUniforms.uEmberGlow.value = THREE.MathUtils.lerp(this.dragonUniforms.uEmberGlow.value, fireHeld ? 1.0 : 0.0, 1 - Math.exp(-8.0 * dt));

        if (this.isMountedFlying) {
          const inTakeoff = this.mountedTakeoffTimer > 0;
          const tkDur = this.mountedTakeoffDur || 2.10;
          const tkEl = inTakeoff ? (tkDur - this.mountedTakeoffTimer) : tkDur;
          if (inTakeoff) this.mountedTakeoffTimer = Math.max(0, this.mountedTakeoffTimer - dt);

          // FASE REAL DE DECOLAGEM (0..0.38s agacha/abre asas no chão -> 0.38s BOOM de impulso -> 0.38..2.10s bate asas subindo sem salto/teleporte!)
          if (inTakeoff) {
            if (tkEl >= 0.38 && !this.mountedTakeoffBurst) {
              this.mountedTakeoffBurst = true;
              if (this.flightFX) this.flightFX.triggerCinematicLanding(this.pos, 2.75);
              if (this.laserFX && this.laserFX.playTakeoffBoom) this.laserFX.playTakeoffBoom();
              if (this.onImpactCb) this.onImpactCb(this.pos, 1.05);
            }
            const liftPhase = THREE.MathUtils.smoothstep(tkEl, 0.34, 1.15);
            const settlePhase = THREE.MathUtils.smoothstep(tkEl, 1.35, tkDur);
            if (rIn !== 0) this.yaw -= rIn * 0.72 * dt;
            const tgtTkAir = THREE.MathUtils.lerp(6.0, shift ? 42.0 : 28.0, liftPhase);
            const tgtTkVert = tkEl < 0.36 ? 0.0 : THREE.MathUtils.lerp(15.5, 11.5, settlePhase);
            this.airSpeed = THREE.MathUtils.lerp(this.airSpeed, tgtTkAir, 1 - Math.exp(-2.8 * dt));
            this.vertSpeed = THREE.MathUtils.lerp(this.vertSpeed, tgtTkVert, 1 - Math.exp(-4.5 * dt));

            const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
            this.vel.set(fx * this.airSpeed, this.vertSpeed, fz * this.airSpeed);
            this.pos.addScaledVector(this.vel, dt);
            const gTk = this.getGroundY(this.pos.x, this.pos.z, this.pos.y);
            if (tkEl < 0.36) {
              this.pos.y = gTk;
            } else {
              this.pos.y = Math.max(this.pos.y, gTk + liftPhase * 5.5);
            }
            this.pitchSmooth = THREE.MathUtils.lerp(this.pitchSmooth, tkEl < 0.36 ? 0.08 : -0.26 * (1.0 - settlePhase * 0.45), 1 - Math.exp(-4.0 * dt));
            this.bankRoll = THREE.MathUtils.lerp(this.bankRoll, -rIn * 0.18, 1 - Math.exp(-3.5 * dt));
            this.rollSmooth = this.bankRoll;
            this.speed = this.airSpeed;

            this._playAnim(this.mountedTakeoffClip || 'takeoff', 0.16, 0.88);
            this.root.position.copy(this.pos);
            this.root.rotation.order = 'YXZ';
            this.root.rotation.set(this.pitchSmooth, this.yaw, this.rollSmooth);
            this._stepMixer(dt);
            // Compensa suavemente o offset Y interno do NPC_COM da animação de takeoff para o corpo não dar salto ao cruzar para fly_climb/fly_flap!
            if (this.modelRoot && this.rig && this.rig.com) {
              this.root.updateMatrixWorld(true);
              const S = this.dragonScale || 1.0;
              const pCom = this._tmpClipA || (this._tmpClipA = new THREE.Vector3());
              this.rig.com.getWorldPosition(pCom);
              const comRelY = pCom.y - this.pos.y - this.modelRoot.position.y;
              const desiredRelY = THREE.MathUtils.lerp(2.85 * S, 0.0, THREE.MathUtils.smoothstep(tkEl, 0.38, tkDur));
              const compY = tkEl < 0.36 ? this.modelRoot.position.y : THREE.MathUtils.clamp(desiredRelY - comRelY, -24.0 * S, 2.0 * S);
              this.modelRoot.position.y = tkEl < 0.36
                ? this.modelRoot.position.y
                : THREE.MathUtils.lerp(this.modelRoot.position.y, compY, 1 - Math.exp(-18.0 * dt));
            }
            if (tkEl < 0.36) {
              this._plantFeetOnGround(dt);
              this._preventGroundClipping(dt);
            } else if (this._tailLiftAngles) {
              for (let ti = 0; ti < this._tailLiftAngles.length; ti++) this._tailLiftAngles[ti] *= Math.max(0, 1 - dt * 5.0);
            }
            // Mantém a cauda do voo com blend 0 durante a decolagem para entrar 100% suave depois (ZERO tremor brusco!)
            this._flightTailBlend = 0;
            if (this.mountedTakeoffTimer <= 0.01) {
              // Emenda ultra-fluida no voo pesado (crossfade 0.45s + compensação contínua de COM -> ZERO salto!)
              this._postTakeoffBlendTimer = 0.55;
              this._playAnim(this.animActions.fly_climb ? 'fly_climb' : 'fly_flap', 0.45, 0.70);
            }
            this._applyHeadLookAndBreath(dt, elapsed, camHeading, camPitch, fireHeld, tkEl >= 0.38);
            return;
          }

          if (this._postTakeoffBlendTimer > 0) {
            this._postTakeoffBlendTimer = Math.max(0, this._postTakeoffBlendTimer - dt);
          } else if (this.modelRoot) {
            this.modelRoot.position.y = THREE.MathUtils.lerp(this.modelRoot.position.y, 0, 1 - Math.exp(-4.5 * dt));
          }

          let turnSignal = -rIn;
          if (rIn !== 0) {
            // Curva mais pesada e imponente de dragão colossal!
            this.yaw -= rIn * (shift ? 0.96 : 1.12) * dt;
          } else if (fIn > 0 && typeof camHeading === 'number') {
            let dCam = camHeading - this.yaw;
            while (dCam > Math.PI) dCam -= Math.PI * 2;
            while (dCam < -Math.PI) dCam += Math.PI * 2;
            // Só segue a câmera quando ela está atrás do dragão (< 46°): permite girar 360° livremente pra admirar o dragão de frente/lados!
            if (Math.abs(dCam) < 0.80) {
              turnSignal = THREE.MathUtils.clamp(dCam * 1.25, -1.0, 1.0) * 0.85;
              this.yaw += THREE.MathUtils.clamp(dCam, -1.25 * dt, 1.25 * dt);
            }
          }

          // Só usa pitch da câmera para descer/subir quando a câmera está olhando pra frente do dragão (não quando orbitando 360°!)
          let camAligned = true;
          if (typeof camHeading === 'number') {
            let dA = camHeading - this.yaw;
            while (dA > Math.PI) dA -= Math.PI * 2;
            while (dA < -Math.PI) dA += Math.PI * 2;
            camAligned = Math.abs(dA) < 0.90;
          }
          // VOO SUPERSÔNICO DO DRAGÃO: Fase 1 = Idle/carga pairando no ar (0.56s) -> Fase 2 = Impulso explosivo supersônico!
          this.diveImpactCd = Math.max(0, (this.diveImpactCd || 0) - dt);
          this.superBoostPulse = Math.max(0, (this.superBoostPulse || 0) - dt * 1.65);
          if (this.superChargeTimer > 0) {
            this.superChargeTimer = Math.max(0, this.superChargeTimer - dt);
            // Enquanto carrega no ar: solta ondas de sucção de ar!
            if (this.flightFX && this.flightFX.spawnPuff && this.flightFX.windTex && Math.random() < dt * 22) {
              const a = Math.random() * Math.PI * 2;
              const r = 9.0 + Math.random() * 6.0;
              const spP = new THREE.Vector3(this.pos.x + Math.cos(a) * r, this.pos.y + 2.0 + (Math.random() - 0.5) * 5.0, this.pos.z + Math.sin(a) * r);
              const inV = this.pos.clone().sub(spP).multiplyScalar(2.4);
              this.flightFX.spawnPuff(spP, inV, this.flightFX.windTex, 0xead4cc, 1.2, 3.2, 0.34, 0.34, 0.8, 0.0);
            }
            if (this.superChargeTimer <= 0) {
              // DISPARO EXPLOSIVO SUPERSÔNICO!
              this.isSupersonic = true;
              this.superBoostPulse = 1.0;
              this.airSpeed = Math.max(this.airSpeed, 122.0);
              const fDir = new THREE.Vector3(Math.sin(this.yaw), THREE.MathUtils.clamp(-Math.sin(this.pitchSmooth), -0.7, 0.7), Math.cos(this.yaw)).normalize();
              if (this.flightFX && this.flightFX.triggerSupersonic2Boom) {
                this.flightFX.triggerSupersonic2Boom(this.pos, fDir);
              }
              if (this.laserFX && this.laserFX.playTakeoffBoom) this.laserFX.playTakeoffBoom();
              if (this.onCinematicEventCb) this.onCinematicEventCb('supersonic_boom', this.pos, 1.55);
            }
          }
          if (this.isSupersonic) {
            if (fIn < 0) {
              this._superBrakeHold = (this._superBrakeHold || 0) + dt;
              if (this._superBrakeHold > 0.42) { this.isSupersonic = false; this._superBrakeHold = 0; }
            } else {
              this._superBrakeHold = 0;
            }
          }
          this.superBlend = THREE.MathUtils.lerp(this.superBlend || 0, this.isSupersonic ? 1.0 : 0.0, 1 - Math.exp(-5.5 * dt));

          const isSuperCharging = this.superChargeTimer > 0;
          // Se não estiver segurando W/S/Shift/Subir/Descer no ar (e não estiver em supersônico): POSE IDLE PAIRANDO NO AR!
          const isAirIdle = !isSuperCharging && !this.isSupersonic && fIn === 0 && upIn === 0 && !shift;
          const diveFromCam = (camAligned && (fIn > 0 || this.isSupersonic) && typeof camPitch === 'number') ? THREE.MathUtils.clamp(camPitch * 1.15, -0.75, 0.96) : 0;
          const vertCmd = (isSuperCharging || isAirIdle) ? 0.0 : (upIn !== 0 ? upIn : ((fIn > 0 || this.isSupersonic) ? -diveFromCam : 0.0));
          // Mergulho rápido (encolhe asas!): Ctrl/C + Shift OU descida forte mirando pra baixo com Shift OU Ctrl/C rápido!
          const wantSteepDive = !isSuperCharging && !isAirIdle && (
            (upIn < 0 && (shift || this.isSupersonic || this.airSpeed > 34)) ||
            (this._airMode === 'dive' ? (vertCmd < -0.44 && (upIn < 0 || shift || this.isSupersonic)) : (vertCmd < -0.56 && (shift || this.isSupersonic)))
          );
          const wantGlide = !isSuperCharging && !isAirIdle && !wantSteepDive && !this.isSupersonic && (
            (upIn < 0) ||
            (vertCmd < (this._airMode === 'glide' ? -0.12 : -0.22)) ||
            (!shift && fIn > 0 && vertCmd <= 0.14 && this.airSpeed > 30.0 && Math.abs(turnSignal) < 0.35)
          );
          const isClimbing   = !isSuperCharging && !isAirIdle && !wantSteepDive && !wantGlide && (upIn > 0 || (fIn > 0 && vertCmd > 0.24));
          const isFastDive   = wantSteepDive;
          const isGlidingCmd = wantGlide;
          const isLevelGlide = isGlidingCmd && upIn === 0 && vertCmd > -0.18;

          // Transição suave das asas encolhidas no mergulho rápido (0 -> 1 em ~0.32s!)
          this.diveTuckBlend = THREE.MathUtils.lerp(this.diveTuckBlend || 0, isFastDive ? 1.0 : 0.0, 1 - Math.exp(-(isFastDive ? 6.5 : 4.2) * dt));

          let targetAirSpd = 28.0;
          if (isSuperCharging) {
            targetAirSpd = 6.0;
          } else if (isAirIdle) {
            targetAirSpd = 0.0; // Desacelera suavemente e fica pairando idle no ar!
          } else if (this.isSupersonic) {
            targetAirSpd = isFastDive ? 168.0 : (shift ? 156.0 : 130.0);
          } else if (isFastDive) {
            targetAirSpd = 114.0;
          } else if (isGlidingCmd) {
            targetAirSpd = (shift ? 54.0 : 36.0) + Math.max(0, -vertCmd) * 32.0;
          } else if (fIn > 0) {
            targetAirSpd = shift ? 76.0 : 40.0;
          } else if (fIn < 0) {
            targetAirSpd = 8.0;
          }
          const targetVertSpd = (isSuperCharging || isAirIdle)
            ? 0.0
            : (isFastDive
              ? -(this.isSupersonic ? 92.0 : 76.0) * Math.max(0.68, Math.abs(vertCmd))
              : (this.isSupersonic
                ? vertCmd * 56.0
                : (isLevelGlide
                  ? -0.45 // Planando com corpo RETO horizontal (perda mínima de altitude, majestoso!)
                  : (isGlidingCmd
                    ? -(shift ? 26.0 : 18.0) * Math.max(0.22, Math.abs(Math.min(0, vertCmd)))
                    : (vertCmd > 0 ? vertCmd * (shift ? 25.0 : 19.0) : vertCmd * (shift ? 28.0 : 19.0))))));

          // Inércia aerodinâmica pesada (freia suavemente no air_idle, acelera muito forte no mergulho/supersônico!)
          const spdLerpK = isSuperCharging ? 5.2 : (isAirIdle ? 2.45 : (this.isSupersonic ? 3.8 : (isFastDive ? 2.85 : (isGlidingCmd ? 1.35 : 1.95))));
          this.airSpeed = THREE.MathUtils.lerp(this.airSpeed, targetAirSpd, 1 - Math.exp(-spdLerpK * dt));
          this.vertSpeed = THREE.MathUtils.lerp(this.vertSpeed, targetVertSpd, 1 - Math.exp(-(isFastDive ? 3.8 : (isAirIdle ? 3.2 : 2.6)) * dt));

          const wingHeave = isAirIdle
            ? Math.sin(elapsed * 2.4) * 0.55
            : ((!isFastDive && !isGlidingCmd && !this.isSupersonic && !isSuperCharging) ? Math.sin(elapsed * (shift ? 4.8 : 3.9)) * 0.65 : 0);
          const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
          this.vel.set(fx * this.airSpeed, this.vertSpeed + wingHeave, fz * this.airSpeed);
          this.pos.addScaledVector(this.vel, dt);

          // Rastreia velocidade de descida rápida -> IMPACT FRAME ao romper limiar de mergulho extremo!
          if (this.vertSpeed < -14) {
            this.peakDiveSpeed = Math.max(this.peakDiveSpeed || 0, Math.abs(this.vertSpeed));
          } else {
            this.peakDiveSpeed = Math.max(0, (this.peakDiveSpeed || 0) - dt * 26.0);
          }
          if (isFastDive && this.vertSpeed <= -38.0 && this.vel.length() >= 64.0 && this.diveImpactCd <= 0) {
            this.diveImpactCd = 3.2;
            const dDir = this.vel.clone().normalize();
            if (this.flightFX && this.flightFX.triggerSupersonic2Boom) {
              this.flightFX.triggerSupersonic2Boom(this.pos, dDir);
            }
            if (this.laserFX && this.laserFX.playTakeoffBoom) this.laserFX.playTakeoffBoom();
            if (this.onCinematicEventCb) this.onCinematicEventCb('dive_snap', this.pos, 1.32);
          }

          const rWorld = Math.hypot(this.pos.x, this.pos.z);
          if (rWorld > 3380) { const sc = 3380 / rWorld; this.pos.x *= sc; this.pos.z *= sc; }

          const targetRoll = THREE.MathUtils.clamp(-turnSignal * (this.isSupersonic ? 0.74 : 0.58) * THREE.MathUtils.clamp(this.airSpeed / 26.0, 0.22, 1.0), -0.78, 0.78);
          const rawFlightPitch = -Math.atan2(this.vertSpeed, Math.max(12.0, this.airSpeed));
          // Compensa -0.14 rad na pose de planar para o corpo ficar 100% RETO HORIZONTAL ao planar nivelado!
          const glideLevelBias = isLevelGlide ? -0.14 : (isGlidingCmd ? -0.09 : (this.isSupersonic ? -0.10 : 0.0));
          const targetPitch = isSuperCharging
            ? -0.20
            : (isAirIdle
              ? -0.06
              : (isFastDive
                ? THREE.MathUtils.clamp(rawFlightPitch * 1.18 + 0.30, 0.48, 1.18)
                : (isLevelGlide
                  ? glideLevelBias
                  : THREE.MathUtils.clamp(rawFlightPitch * 0.82 + glideLevelBias, -0.58, 0.62))));
          this.bankRoll = THREE.MathUtils.lerp(this.bankRoll, targetRoll, 1 - Math.exp(-3.2 * dt));
          this.pitchSmooth = THREE.MathUtils.lerp(this.pitchSmooth, targetPitch, 1 - Math.exp(-(isFastDive ? 4.8 : 3.4) * dt));
          this.rollSmooth = this.bankRoll;
          this.speed = this.airSpeed;

          // ANIMAÇÕES AÉREAS ESTÁVEIS COM HISTERESE + IDLE PAIRANDO NO AR + MERGULHO DE ASAS ENCOLHIDAS!
          const gNow = this.getGroundY(this.pos.x, this.pos.z, this.pos.y);
          const alt = this.pos.y - gNow;
          this._airAnimHold = Math.max(0, (this._airAnimHold || 0) - dt);
          let nextAirMode = this._airMode || 'flap';
          let nextAirAnim = this.activeAnimName || 'fly_flap';
          let nextAirRate = 0.66;

          if (isSuperCharging) {
            nextAirMode = 'super_charge';
            nextAirAnim = this.animActions.fly_hover ? 'fly_hover' : 'fly_soar';
            nextAirRate = 0.85;
            this._airAnimHold = 0;
          } else if (fireHeld && this.animActions.hover_flame) {
            nextAirMode = 'flame'; nextAirAnim = 'hover_flame'; nextAirRate = 0.72;
            this._airAnimHold = 0;
          } else if (this.attackTimer > 0) {
            nextAirMode = 'attack';
          } else {
            let wantMode = 'flap';
            let wantAnim = 'fly_flap';
            let wantRate = shift ? 0.80 : 0.64;
            if (isAirIdle) {
              wantMode = 'air_idle';
              wantAnim = (rIn < 0 && this.animActions.fly_hover_l) ? 'fly_hover_l' : ((rIn > 0 && this.animActions.fly_hover_r) ? 'fly_hover_r' : (this.animActions.fly_hover ? 'fly_hover' : 'fly_flap'));
              wantRate = 0.62;
            } else if (isFastDive) {
              wantMode = 'dive';
              wantAnim = this.animActions.fly_soar ? 'fly_soar' : (this.animActions.fly_dive ? 'fly_dive' : 'fly_flap');
              wantRate = 0.85;
            } else if (this.isSupersonic) {
              wantMode = 'supersonic';
              wantAnim = this.animActions.fly_soar ? 'fly_soar' : 'fly_dive';
              wantRate = 0.90;
            } else if (alt < 12.0 && this.vertSpeed < -2.5 && fIn <= 0 && this.animActions.land_approach) {
              wantMode = 'land_approach'; wantAnim = 'land_approach'; wantRate = 0.74;
            } else if (fIn < 0) {
              wantMode = 'hover';
              wantAnim = (rIn < 0 && this.animActions.fly_hover_l) ? 'fly_hover_l' : ((rIn > 0 && this.animActions.fly_hover_r) ? 'fly_hover_r' : 'fly_hover');
              wantRate = 0.66;
            } else if (isGlidingCmd && this.animActions.fly_soar) {
              wantMode = 'glide'; wantAnim = 'fly_soar'; wantRate = 0.55;
            } else if (isClimbing) {
              wantMode = 'climb';
              wantAnim = (turnSignal > 0.30 && this.animActions.fly_climb_l) ? 'fly_climb_l' : ((turnSignal < -0.30 && this.animActions.fly_climb_r) ? 'fly_climb_r' : 'fly_climb');
              wantRate = 0.72;
            } else if (turnSignal > 0.38 && this.animActions.fly_bank_l) {
              wantMode = 'bank_l'; wantAnim = 'fly_bank_l'; wantRate = shift ? 0.78 : 0.66;
            } else if (turnSignal < -0.38 && this.animActions.fly_bank_r) {
              wantMode = 'bank_r'; wantAnim = 'fly_bank_r'; wantRate = shift ? 0.78 : 0.66;
            }
            if (wantMode !== this._airMode && (this._airAnimHold <= 0 || wantMode === 'dive' || wantMode === 'supersonic' || wantMode === 'air_idle')) {
              nextAirMode = wantMode;
              nextAirAnim = wantAnim;
              nextAirRate = wantRate;
              this._airAnimHold = 0.42;
            } else if (wantMode === this._airMode) {
              nextAirAnim = wantAnim;
              nextAirRate = wantRate;
            }
          }
          this._airMode = nextAirMode;
          if (nextAirMode !== 'attack' && this.animActions[nextAirAnim]) {
            this._playAnim(nextAirAnim, (nextAirMode === 'dive' || nextAirMode === 'supersonic' || nextAirMode === 'super_charge') ? 0.18 : 0.38, nextAirRate);
          }
          if (alt < 28.0 && alt > 4.0 && this.flightFX) {
            this.wingDustTimer -= dt;
            const fastSkim = this.airSpeed > 44;
            if (this.wingDustTimer <= 0) {
              this.wingDustTimer = fastSkim ? 0.045 : 0.09;
              const proxD = THREE.MathUtils.clamp(1.0 - alt / 28.0, 0.22, 1.0);
              if (this.flightFX.spawnLowFlightGroundDust) {
                this.flightFX.spawnLowFlightGroundDust(new THREE.Vector3(this.pos.x, gNow, this.pos.z), this.vel, fastSkim ? Math.min(1.0, proxD * 1.25) : proxD);
              }
              if (fastSkim && alt < 16.0 && this.flightFX.spawnPuff && this.flightFX.dustTex) {
                for (let k = 0; k < 4; k++) {
                  const a = Math.random() * Math.PI * 2;
                  this.flightFX.spawnPuff(
                    new THREE.Vector3(this.pos.x + Math.cos(a) * (3 + Math.random() * 6), gNow + 0.3, this.pos.z + Math.sin(a) * (3 + Math.random() * 6)),
                    new THREE.Vector3(Math.cos(a) * 6.5 - fx * 10, 6.0 + Math.random() * 6.5, Math.sin(a) * 6.5 - fz * 10),
                    this.flightFX.dustTex, k % 2 === 0 ? 0xe6a156 : 0xc57430, 1.6, 7.8, 1.65, 0.68, 1.25, -0.7
                  );
                }
              }
            }
          }
          if (alt <= 4.6 && this.vertSpeed <= 1.5) {
            const divePeak = Math.max(this.peakDiveSpeed || 0, Math.abs(Math.min(0, this.vertSpeed)));
            const impactSpd = Math.max(divePeak, this.airSpeed * 0.58);
            const isFastImpact = impactSpd >= 16.0;
            this.isMountedFlying = false;
            this.isSupersonic = false;
            this.superChargeTimer = 0;
            this.diveTuckBlend = 0;
            this.peakDiveSpeed = 0;
            this.pos.y = gNow;
            this.vertSpeed = 0;
            this.speed = Math.min(4.5, this.airSpeed * 0.15);
            this.airSpeed = 0;
            this.bankRoll = 0;
            const landStr = isFastImpact ? THREE.MathUtils.clamp(impactSpd / 24.0, 1.35, 2.85) : 1.15;
            if (this.flightFX) this.flightFX.triggerCinematicLanding(this.pos, Math.min(4.2, 2.6 + landStr * 0.72));
            if (this.laserFX && this.laserFX.playHeavyLanding) this.laserFX.playHeavyLanding(Math.min(2.0, 1.45 * landStr));
            if (this.onImpactCb) this.onImpactCb(this.pos, landStr);
            if (isFastImpact && this.onCinematicEventCb) {
              this.onCinematicEventCb('dive_land', this.pos, landStr);
            }
            this._playAnim(this.animActions.idle_alt ? 'idle_alt' : 'idle', 0.32, 1.0);
          }

          this.root.position.copy(this.pos);
          this.root.rotation.order = 'YXZ';
          this.root.rotation.set(this.pitchSmooth, this.yaw, this.rollSmooth);
          this._stepMixer(dt);
          // Durante os 0.55s de crossfade pós-decolagem, acompanha o COM do takeoff voltando a 0 -> transição 100% contínua sem queda!
          if ((this._postTakeoffBlendTimer || 0) > 0 && this.modelRoot && this.rig && this.rig.com) {
            this.root.updateMatrixWorld(true);
            const pCom = this._tmpClipA || (this._tmpClipA = new THREE.Vector3());
            this.rig.com.getWorldPosition(pCom);
            const comRelY = pCom.y - this.pos.y - this.modelRoot.position.y;
            this.modelRoot.position.y = -comRelY;
          }
          this._applyFlightProceduralMotion(dt, elapsed);
          this._applyHeadLookAndBreath(dt, elapsed, camHeading, camPitch, fireHeld, true);
          this._updateWingWindTrails(dt, elapsed, this.isMountedFlying);
          if (fireHeld) {
            this.fireBreathTimer -= dt;
            if (this.fireBreathTimer <= 0) {
              this.fireBreathTimer = 0.045;
              this._spawnFireStream(false);
            }
          }
          return;
        }

        // MODO TERRESTRE MONTADO: PESADO, PATAS FIRMANDO SEM DESLIZAR + CORRIDA COLOSSAL COM SHIFT + POEIRA SOB AS GARRAS!
        const S = this.dragonScale || 1.0;
        const stoppedTurn = (fIn === 0 && Math.abs(this.speed) < 0.7 && rIn !== 0);
        // Giro pesado de colosso de 40 toneladas!
        if (rIn !== 0) this.yaw -= rIn * (stoppedTurn ? 0.62 : (shift ? 0.72 : 0.82)) * dt;
        const isGroundRunning = Boolean(shift && fIn > 0 && this.attackTimer <= 0 && !fireHeld);
        let tgtSpd = 0;
        if (fIn > 0) tgtSpd = isGroundRunning ? (12.8 * (S / 1.32)) : (6.4 * (S / 1.32));
        else if (fIn < 0) tgtSpd = -3.4;
        if (this.attackTimer > 0 || fireHeld) tgtSpd *= 0.12;
        // Inércia pesada: demora um pouco para embalar e frear com peso real!
        const accelRate = Math.abs(tgtSpd) > Math.abs(this.speed) ? 2.15 : 3.20;
        this.speed = THREE.MathUtils.lerp(this.speed, tgtSpd, 1 - Math.exp(-accelRate * dt));
        this.groundRunFrac = THREE.MathUtils.lerp(this.groundRunFrac || 0, (isGroundRunning && this.speed > 7.5) ? 1.0 : 0.0, 1 - Math.exp(-3.8 * dt));
        this.airSpeed = 0;
        this.vertSpeed = 0;
        this.bankRoll = THREE.MathUtils.lerp(this.bankRoll, 0, 1 - Math.exp(-5.0 * dt));

        // Sincronia 1:1 da velocidade com o passo da animação + pulso rítmico da pisada -> ZERO deslize!
        const strideUnitSpeed = 6.2 * (S / 1.32); // avanço real de 1 ciclo de mtforwardground em timeScale=1.0
        const animRateNow = Math.abs(this.speed) > 0.35 ? THREE.MathUtils.clamp(Math.abs(this.speed) / strideUnitSpeed, 0.55, 2.05) : 0;
        if (animRateNow > 0) {
          this.groundStridePhase = (this.groundStridePhase || 0) + dt * (animRateNow / 1.30) * Math.PI * 2.0;
        }
        // Pulso de propulsão: quando a pata empurra o chão, avança firme; no intervalo da troca, desacelera levemente -> sensação real de pisada firme!
        const stepPulse = Math.abs(this.speed) > 0.6 ? (0.82 + 0.36 * Math.pow(Math.abs(Math.sin(this.groundStridePhase || 0)), 1.6)) : 1.0;
        const moveStepSpd = this.speed * stepPulse;

        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
        this.pos.x += fx * moveStepSpd * dt;
        this.pos.z += fz * moveStepSpd * dt;
        this.vel.set(fx * moveStepSpd, 0, fz * moveStepSpd);

        if (fireHeld && this.animActions.firebreath) {
          this._playAnim('firebreath', 0.22, 1.0);
        } else if (this.attackTimer > 0) {
          // Respeita a animação de combate até terminar!
        } else if (fIn > 0 || (fIn === 0 && this.speed > 0.9)) {
          const walkRate = THREE.MathUtils.clamp(Math.abs(this.speed) / strideUnitSpeed, 0.68, 2.05);
          if (rIn < 0 && !isGroundRunning && this.animActions.walk_left) this._playAnim('walk_left', 0.24, walkRate);
          else if (rIn > 0 && !isGroundRunning && this.animActions.walk_right) this._playAnim('walk_right', 0.24, walkRate);
          else if (this.animActions.walk) this._playAnim('walk', 0.22, walkRate);
        } else if (fIn < 0 || (fIn === 0 && this.speed < -0.8)) {
          if (this.animActions.walk_back) this._playAnim('walk_back', 0.24, THREE.MathUtils.clamp(Math.abs(this.speed) / 3.4, 0.75, 1.35));
        } else if (stoppedTurn && rIn < 0 && this.animActions.turn_left) {
          this._playAnim('turn_left', 0.26, 0.85);
        } else if (stoppedTurn && rIn > 0 && this.animActions.turn_right) {
          this._playAnim('turn_right', 0.26, 0.85);
        } else {
          this._playAnim(this.animActions.idle_alt ? 'idle_alt' : 'idle', 0.34, 1.0);
        }

        // POEIRA DENSA E IMPACTO PESADO DE CADA PISADA SOB AS PATAS E PUNHOS DAS ASAS (muito forte na corrida!)
        this.groundStepImpulse = Math.max(0, (this.groundStepImpulse || 0) - dt * 4.2);
        if (Math.abs(this.speed) > 0.85) {
          this.footstepTimer -= dt;
          const stepInt = this.groundRunFrac > 0.35 ? 0.34 : 0.62;
          if (this.footstepTimer <= 0) {
            this.footstepTimer = stepInt;
            this._groundStepSide = -(this._groundStepSide || 1);
            const runBoost = 1.0 + this.groundRunFrac * 0.95;
            this.groundStepImpulse = Math.min(1.35, 0.55 + this.groundRunFrac * 0.65);
            if (this.laserFX && this.laserFX.playFootstep) this.laserFX.playFootstep(1.35 * runBoost);
            if (this.flightFX) {
              // Posição exata da garra/punho que pisou na areia!
              const footBone = this._groundStepSide > 0 ? (this.rig.toeL || this.rig.footL) : (this.rig.toeR || this.rig.footR);
              const wingBone = this._groundStepSide > 0 ? (this.rig.wingRThumb || this.rig.wingR) : (this.rig.wingLThumb || this.rig.wingL);
              const spawnFootDust = (b, scaleD) => {
                if (!b) return;
                const fp = new THREE.Vector3();
                b.getWorldPosition(fp);
                const gF = this.getGroundY(fp.x, fp.z, fp.y);
                fp.y = gF + 0.14;
                this.flightFX.spawnRing(fp, null, 0xdca058, 0.9 * scaleD, (5.5 + this.groundRunFrac * 4.5) * scaleD, 0.48, 0.36 + this.groundRunFrac * 0.22);
                if (this.flightFX.spawnPuff && this.flightFX.dustTex) {
                  const nP = this.groundRunFrac > 0.3 ? 6 : 3;
                  for (let k = 0; k < nP; k++) {
                    const a = Math.random() * Math.PI * 2;
                    const sp = (2.2 + Math.random() * 4.2) * runBoost;
                    this.flightFX.spawnPuff(
                      new THREE.Vector3(fp.x + Math.cos(a) * 0.7, gF + 0.25, fp.z + Math.sin(a) * 0.7),
                      new THREE.Vector3(Math.cos(a) * sp - fx * this.speed * 0.28, (1.6 + Math.random() * 2.8) * runBoost, Math.sin(a) * sp - fz * this.speed * 0.28),
                      this.flightFX.dustTex,
                      k % 2 === 0 ? 0xd99b56 : 0xb56d34,
                      1.1 * scaleD, (3.8 + this.groundRunFrac * 2.4) * scaleD, 0.78 + Math.random() * 0.45,
                      0.44 + this.groundRunFrac * 0.24, 1.8, -1.2
                    );
                  }
                }
              };
              spawnFootDust(footBone, 1.0);
              spawnFootDust(wingBone, 0.85);
            }
          }
        }

        this._alignTerrainTilt(dt);
        // Na corrida no chão: baixa ligeiramente o tronco para frente e balança lateralmente pesado a cada passada!
        const runLean = (this.groundRunFrac || 0) * 0.11;
        const stepSwayRoll = Math.sin(this.groundStridePhase || 0) * (0.032 + (this.groundRunFrac || 0) * 0.042) * THREE.MathUtils.clamp(Math.abs(this.speed) / 4.0, 0, 1);
        this.root.rotation.order = 'YXZ';
        this.root.rotation.set(this.pitchSmooth + runLean, this.yaw, this.rollSmooth + stepSwayRoll);
        this._stepMixer(dt);
        this._applyMajesticIdleMotion(dt, elapsed);
        this._plantFeetOnGround(dt);
        this._preventGroundClipping(dt);
        this._stampDragonGroundSandTracks(dt);
        this._applyHeadLookAndBreath(dt, elapsed, camHeading, camPitch, fireHeld, false);
        this._updateWingWindTrails(dt, elapsed, false);
        if (fireHeld) {
          this.fireBreathTimer -= dt;
          if (this.fireBreathTimer <= 0) {
            this.fireBreathTimer = 0.045;
            this._spawnFireStream(false);
          }
        }
        return;
      }

      // MODO AUTÔNOMO (invocação, pouso, rugido, idle estável, decolagem)
      if (this.state === 'flying_in') {
        const dur = 4.2;
        const u = Math.min(1, this.stateTimer / dur);
        const s = u * u * (3 - 2 * u);
        const p0 = this.flyStart, p1 = this.flyCtrl, p2 = this.landTarget;
        const inv = 1 - s;
        const nx = inv * inv * p0.x + 2 * inv * s * p1.x + s * s * p2.x;
        const ny = inv * inv * p0.y + 2 * inv * s * p1.y + s * s * p2.y + Math.sin(s * Math.PI) * 8.0;
        const nz = inv * inv * p0.z + 2 * inv * s * p1.z + s * s * p2.z;
        const dx = nx - this.pos.x, dy = ny - this.pos.y, dz = nz - this.pos.z;
        this.pos.set(nx, ny, nz);
        if (dx * dx + dz * dz > 1e-4) {
          const tgtY = Math.atan2(dx, dz);
          let dY = tgtY - this.yaw;
          while (dY > Math.PI) dY -= Math.PI * 2;
          while (dY < -Math.PI) dY += Math.PI * 2;
          this.yaw += dY * Math.min(1, dt * 6.0);
          this.rollSmooth = THREE.MathUtils.lerp(this.rollSmooth, THREE.MathUtils.clamp(-dY * 0.9, -0.55, 0.55), 1 - Math.exp(-5 * dt));
        }
        this.pitchSmooth = THREE.MathUtils.lerp(this.pitchSmooth, THREE.MathUtils.clamp(-dy / Math.max(0.2, Math.hypot(dx, dz)) * 0.65, -0.45, 0.35), 1 - Math.exp(-5 * dt));
        if (u >= 0.80 && this.activeAnimName !== 'land') this._playAnim('land', 0.25, 1.15, true);
        if (u >= 1.0) {
          this.state = 'landing_roar';
          this.stateTimer = 0;
          this.pos.copy(this.landTarget);
          this.yaw = this.landYaw;
          this._playAnim('roar', 0.22, 1.0, true);
          this._spawnFireStream(true);
          if (this.flightFX) this.flightFX.triggerCinematicLanding(this.pos, 2.5);
          if (this.laserFX && this.laserFX.playHeavyLanding) this.laserFX.playHeavyLanding(1.5);
          if (this.onImpactCb) this.onImpactCb(this.pos, 1.15);
        }
      } else if (this.state === 'landing_flare') {
        const u = Math.min(1, this.stateTimer / 2.0);
        this.pos.lerp(this.landTarget, 1 - Math.exp(-2.8 * dt));
        this.pitchSmooth = THREE.MathUtils.lerp(this.pitchSmooth, 0, 1 - Math.exp(-4 * dt));
        this.rollSmooth = THREE.MathUtils.lerp(this.rollSmooth, 0, 1 - Math.exp(-4 * dt));
        if (u >= 1.0 || this.pos.distanceTo(this.landTarget) < 2.2) {
          this.state = 'grounded';
          this.stateTimer = 0;
          this.pos.copy(this.landTarget);
          this._playAnim('idle', 0.35, 1.0);
        }
      } else if (this.state === 'landing_roar') {
        this._alignTerrainTilt(dt);
        if (this.stateTimer > 2.8) {
          this.state = 'grounded';
          this.stateTimer = 0;
          this._playAnim('idle', 0.35, 1.0);
        }
      } else if (this.state === 'grounded') {
        this._alignTerrainTilt(dt);
        const wantIdle = this.animActions.idle_alt ? 'idle_alt' : 'idle';
        if (this.activeAnimName !== wantIdle) this._playAnim(wantIdle, 0.35, 1.0);
        this.smokeTimer -= dt;
        if (this.smokeTimer <= 0) {
          this.smokeTimer = 2.6 + Math.random() * 2.2;
          this._spawnIdleNostrilSmoke();
        }
      } else if (this.state === 'taking_off') {
        const lift = THREE.MathUtils.smoothstep(this.stateTimer, 0.36, 1.95);
        if (this.stateTimer >= 0.36) {
          this.pos.y += (8.0 + lift * 26.0) * dt;
          this.pos.x += Math.sin(this.yaw) * (6.0 + lift * 32.0) * dt;
          this.pos.z += Math.cos(this.yaw) * (6.0 + lift * 32.0) * dt;
          this.pitchSmooth = THREE.MathUtils.lerp(this.pitchSmooth, -0.28, 1 - Math.exp(-3 * dt));
        }
        if (this.stateTimer > 2.05 && this.activeAnimName !== 'fly_flap') this._playAnim('fly_flap', 0.42, 0.72);
        if (this.stateTimer > 5.0) {
          this.state = 'hidden';
          this.root.visible = false;
        }
      }

      this.root.position.copy(this.pos);
      this.root.rotation.order = 'YXZ';
      this.root.rotation.set(this.pitchSmooth, this.yaw, this.rollSmooth);
      this._stepMixer(dt);
      if (this.state === 'taking_off' && this.stateTimer < 2.05 && this.modelRoot && this.rig && this.rig.com) {
        this.root.updateMatrixWorld(true);
        const S = this.dragonScale || 1.0;
        const pCom = this._tmpClipA || (this._tmpClipA = new THREE.Vector3());
        this.rig.com.getWorldPosition(pCom);
        const comRelY = pCom.y - this.pos.y - this.modelRoot.position.y;
        const desiredRelY = THREE.MathUtils.lerp(2.85 * S, 0.4 * S, THREE.MathUtils.smoothstep(this.stateTimer, 0.38, 2.05));
        const compY = this.stateTimer < 0.36 ? this.modelRoot.position.y : THREE.MathUtils.clamp(desiredRelY - comRelY, -16.0 * S, 2.0 * S);
        this.modelRoot.position.y = THREE.MathUtils.lerp(this.modelRoot.position.y, compY, 1 - Math.exp(-9.0 * dt));
      } else if (this.state === 'taking_off' && this.modelRoot) {
        this.modelRoot.position.y = THREE.MathUtils.lerp(this.modelRoot.position.y, 0, 1 - Math.exp(-4.0 * dt));
      }
      if (this.state === 'grounded' || this.state === 'landing_roar' || (this.state === 'taking_off' && this.stateTimer < 0.36)) {
        if (this.state === 'grounded') this._applyMajesticIdleMotion(dt, elapsed);
        this._plantFeetOnGround(dt);
        this._preventGroundClipping(dt);
        this._stampDragonGroundSandTracks(dt);
      } else if (isInAir) {
        this._applyFlightProceduralMotion(dt, elapsed);
      }
      // Mesmo fora da montaria, acompanha sutilmente o player/câmera e respira soltando vapor quente!
      let autoHeading = null;
      let autoPitch = 0;
      if (this.state === 'grounded' && heroPos) {
        const dxH = heroPos.x - this.pos.x;
        const dzH = heroPos.z - this.pos.z;
        if (dxH * dxH + dzH * dzH < 32 * 32) {
          autoHeading = Math.atan2(dxH, dzH);
          autoPitch = 0.08;
        }
      }
      this._applyHeadLookAndBreath(dt, elapsed, autoHeading, autoPitch, this.state === 'landing_roar' && this.stateTimer < 1.2, isInAir);
      this._updateWingWindTrails(dt, elapsed, isInAir);
    }

    resolvePlayerCollision(pos) {
      if (!pos || this.isMounted || (this.state !== 'grounded' && this.state !== 'landing_roar')) return;
      const dx = pos.x - this.pos.x;
      const dz = pos.z - this.pos.z;
      const minD = 4.2 * (this.dragonScale || 1.0);
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 1e-5) {
        const d = Math.sqrt(dSq);
        const push = (minD - d) / d;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    }
  }

  window.HeroDragonSystem = HeroDragonSystem;
})();
