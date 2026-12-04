// =========================================================================
// BOSSES COLOSSAIS DE JÚPITER — VORYX (SERPENTE SEM FIM) & KRAZOTH (TUBARÃO BOCA FECHADA) (v122)
// - Alternância instantânea entre Serpente Colossal (padrão) e Tubarão Boca Fechada (tecla B ou botão HUD)
// - SERPENTE (serpent_boss.fbx, 42 ossos): ~2.280m esticados por Follow-The-Leader 3D (Parallel Transport)
//   com trechos imensos escondidos nas nuvens densas de baixo (-175m) e curvas nas nuvens de cima (+175m)
//   parecendo não ter fim + pele de escamas hexagonais hiper-realistas de perto + pontos vermelhos neon!
// - TUBARÃO (krazoth_closed.fbx, 36 ossos): boca naturalmente fechada, 480m caminhável nas costas,
//   aceleração com cauda rígida + giro corporal fluido 360°, mergulho nas nuvens só com barbatana de fora!
// - Ambos: vapor escuro vermelho sinistro saindo pelas laterais da boca, rastros vermelhos neon (sem quadrado),
//   quebra de tornados, nuvens reagindo ao contato, colisão real, SEM barra de vida e SEM ataques!
// =========================================================================
(function () {
  'use strict';

  class KrazothJupiterBoss {
    constructor(scene) {
      this.scene = scene;
      this.root = new THREE.Group();
      this.root.name = 'JupiterTitanBossRoot';
      this.root.visible = false;
      this.scene.add(this.root);

      // Tipo ativo: 'serpent' (padrão) | 'shark' (boca fechada)
      this.activeBossType = 'serpent';
      this.bossTitle = 'VORYX';
      this.bossSubtitle = 'O VERME ABISSAL DO ESPAÇO';

      // Sub-grupos independentes para alternância instantânea
      this.serpentRoot = new THREE.Group();
      this.serpentRoot.name = 'VoryxSerpentRoot';
      this.root.add(this.serpentRoot);

      this.sharkRoot = new THREE.Group();
      this.sharkRoot.name = 'KrazothSharkRoot';
      this.sharkRoot.visible = false;
      this.root.add(this.sharkRoot);

      // Escala colossau cósmica (~26.9 km > diâmetro de Júpiter 20.4 km & Lua/Planeta 7.3 km -> visível na superfície e no espaço!)
      this.serpentScale = 15200.0;
      this.scale = 480.0;         // tubarão 480m de comprimento caminhável nas costas!

      // Estado de carregamento independente de cada FBX
      this.serpentLoaded = false;
      this.serpentLoading = false;
      this.sharkLoaded = false;
      this.sharkLoading = false;
      this.loaded = false;
      this.loading = false;

      // Estruturas da Serpente (21 ossos em cadeia cabeça->cauda + histórico 3D suave sem cruzamento/ré!)
      this.serpentModelWrap = null;
      this.serpentChain = [];
      this.serpentSegLens = [];
      this.serpentBindOffQ = [];
      this.serpentExtraBones = {};
      this.serpentPath = [];
      this.serpentHeadPos = new THREE.Vector3();
      this.serpentHeadDir = new THREE.Vector3(0, 0, 1);
      this.serpentHeadUp = new THREE.Vector3(0, 1, 0);
      this.serpentHeadYaw = 0;
      this.serpentHeadPitch = 0;
      this.serpentYawVel = 0;
      this.serpentPitchVel = 0;
      this.serpentHeadLookYaw = 0;
      this.serpentHeadLookPitch = 0;
      this.serpentMouthOpen = 0;
      this.serpentTongueOut = 0;
      this.serpentJawClose = 1;
      this.serpentOrbitAngle = 0;
      this.serpentSpeed = 76.0;
      this.serpentPathSeeded = false;
      this._serpentWorldPosCache = [];
      this._serpentWorldQCache = [];
      this._serpentPrevWorldPos = [];
      this._serpentSegCarry = new THREE.Vector3();
      this._cutRoarPlayed = false;
      // Estado de locomoção aberta do Verme Abissal (trajetórias longas, corpo reto, giros axiais & anti-colisão própria!)
      this._wormMode = 'straight_cruise';
      this._wormModeTimer = 0;
      this._wormModeDur = 6.5;
      this._wormTarget = new THREE.Vector3();
      this._wormHasTarget = false;
      this._wormStraightBlend = 0.85;
      this._wormRollAngle = 0;
      this._wormRollSpeed = 0;
      this._wormRollActiveSpeed = 0;
      this._wormRollSign = 1;
      this._wormCycleIdx = 0;
      this.tailSnapPulse = 0;
      this.tailSnapShake = 0;
      this._prevTailClose = 0;
      this._tmpParentInvM = new THREE.Matrix4();
      this._tmpParentWQ = new THREE.Quaternion();
      this._tmpInvParentWQ = new THREE.Quaternion();
      this._tmpJupCenter = new THREE.Vector3(6400, 3800, -15200);
      this._tmpHomeCenter = new THREE.Vector3(0, -2350, 0);
      this._wormLodTick = -1;

      // Estruturas do Tubarão Boca Fechada (36 ossos)
      this.modelWrap = null;
      this.rig = null;
      this.procBones = [];
      this.pos = new THREE.Vector3();
      this.vel = new THREE.Vector3(0, 0, 36);
      this.yaw = 0;
      this.pitch = 0;
      this.roll = 0;
      this.steerSmooth = 0;
      this.pitchSmooth = 0;
      this.swimSpeed = 40.0;
      this.swimPhase = 0;
      this.orbitAngle = 0;
      this.initializedInJupiter = false;
      this.patrolMode = 'cloud_stalk';
      this.patrolTimer = 0;
      this.breathWave = 0;
      this.surgeState = 'cruise';
      this.surgeTimer = 0;
      this.surgeCooldown = 11.5;
      this.surgeDur = 5.0;
      this.surgeLevel = 0;
      this.barrelRollAngle = 0;
      this.barrelRollDir = 1;

      // Suporte real de plataforma caminhável nas costas
      this.playerOnBack = false;
      this._prevBossPos = new THREE.Vector3();
      this._hasPrevBossPos = false;
      this.backCarryDelta = new THREE.Vector3();

      // Cutscene cinematográfica na 1ª entrada em Júpiter
      this.hasPlayedIntro = false;
      this.introWaitTimer = 0;
      this.introWaitDelay = 2.8;
      this.cutsceneActive = false;
      this.cutsceneTime = 0;
      this.cutsceneDur = 12.8;
      this.cutsceneBlend = 0;
      this._cutAnchorPos = new THREE.Vector3();
      this._cutHeroFwd = new THREE.Vector3(0, 0, -1);
      this._cutHeroRight = new THREE.Vector3(1, 0, 0);
      this._cutStartPos = new THREE.Vector3();
      this._cutMidPos = new THREE.Vector3();
      this._cutEndPos = new THREE.Vector3();
      this._cutLightningTriggered = false;

      // Feedback de proximidade / câmera / HUD
      this.playerProximity = 0;
      this.wakeDistort = 0;
      this.titleVisibleFrac = 0;

      // Uniforms compartilhados pelos shaders (uCloudFloorY/CeilY = camadas de vapor, uStormShift = sombras projetadas das nuvens!)
      this.shaderUniforms = {
        uTime: { value: 0 },
        uInterior: { value: 0 },
        uReveal: { value: 1.0 },
        uFlash: { value: 0 },
        uFlashPos: { value: new THREE.Vector3(0, 120, 0) },
        uFlashColor: { value: new THREE.Color(0xffb85c) },
        uCloudFloorY: { value: -99999.0 },
        uCloudCeilY: { value: 99999.0 },
        uSubCloudDark: { value: 0.0 },
        uStormShift: { value: new THREE.Vector3() },
        uHasWormMask: { value: 0.0 },
        uWormMouthBite: { value: 0.0 },
        uWormTailClose: { value: 0.0 },
      };
      this._serpentCenterAnchor = new THREE.Vector3();
      this._hasSerpentAnchor = false;
      this._serpInteractPts = Array.from({ length: 8 }, () => new THREE.Vector3());
      this.cutsceneBodySpin = 0;

      // Temporários reutilizáveis (zero GC por frame!)
      this._tmpQ = new THREE.Quaternion();
      this._tmpQP = new THREE.Quaternion();
      this._tmpQPI = new THREE.Quaternion();
      this._tmpQL = new THREE.Quaternion();
      this._tmpQW = new THREE.Quaternion();
      this._tmpM = new THREE.Matrix4();
      this._tmpFwd = new THREE.Vector3();
      this._tmpUp = new THREE.Vector3();
      this._tmpRight = new THREE.Vector3();
      this._tmpP = new THREE.Vector3();
      this._tmpP2 = new THREE.Vector3();
      this._tmpDir = new THREE.Vector3();
      this._tmpV1 = new THREE.Vector3();
      this._tmpV2 = new THREE.Vector3();

      // Aura luminosa dourada-amarelada sutil acompanhando a cabeça/tronco do boss ativo (reusa luz fixa da cena -> 0 recompilações!)
      if (this.scene.userData && this.scene.userData.bossAuraLight) {
        this.crimsonAuraLight = this.scene.userData.bossAuraLight;
      } else {
        this.crimsonAuraLight = new THREE.PointLight(0xffb830, 0.0, 760, 1.45);
        this.scene.add(this.crimsonAuraLight);
      }

      this._initWakeTrailsAndClouds();
      this._initCollisionProxies();
      this._initAudioSystem();
    }

    // Alternância instantânea entre Serpente ('serpent') e Tubarão Boca Fechada ('shark')
    setBossType(type, heroPos, heroYaw) {
      const next = (type === 'shark') ? 'shark' : 'serpent';
      if (this.activeBossType === next && this.initializedInJupiter) return next;
      this.activeBossType = next;
      this.bossTitle = next === 'serpent' ? 'VORYX' : 'KRAZOTH';
      this.bossSubtitle = next === 'serpent' ? 'O VERME ABISSAL DO ESPAÇO' : 'LEVIATÃ ABISSAL DE JÚPITER';
      this.serpentRoot.visible = (next === 'serpent');
      this.sharkRoot.visible = (next === 'shark');
      this.playerOnBack = false;
      this._hasPrevBossPos = false;
      this.backCarryDelta.set(0, 0, 0);
      this.cutsceneActive = false;
      this.cutsceneBlend = 0;
      this.titleVisibleFrac = 0;
      for (let t = 0; t < this.wakeTrails.length; t++) this.wakeTrails[t].init = false;
      if (heroPos) {
        if (next === 'serpent') {
          this.serpentPathSeeded = false;
          const jDefC = new THREE.Vector3(6400, 3800, -15200);
          if (heroPos.distanceTo(jDefC) > 10600) {
            const fwd = new THREE.Vector3(Math.sin(heroYaw || 0), 0, Math.cos(heroYaw || 0)).normalize();
            const right = new THREE.Vector3(fwd.z, 0, -fwd.x).normalize();
            const spawnP = heroPos.clone().addScaledVector(fwd, 950).addScaledVector(right, 680).add(new THREE.Vector3(0, 220, 0));
            this._seedSerpentPath(spawnP, heroYaw || 0, spawnP.y);
            this.pos.copy(this.serpentHeadPos);
          }
        } else {
          const a = (heroYaw || 0) + 0.55;
          this.pos.set(heroPos.x + Math.sin(a) * 320, heroPos.y + 18, heroPos.z + Math.cos(a) * 320);
          this.yaw = a + Math.PI * 0.5;
          this.pitch = 0;
          this.roll = 0;
          this.patrolMode = 'storm_cruise';
          this.patrolTimer = 0;
        }
      }
      this.loaded = (next === 'serpent') ? this.serpentLoaded : this.sharkLoaded;
      if (!this.loaded) this.preload();
      return next;
    }

    toggleBossType(heroPos, heroYaw) {
      return this.setBossType(this.activeBossType === 'serpent' ? 'shark' : 'serpent', heroPos, heroYaw);
    }

    preload(forceSharkToo = false) {
      if (this.activeBossType === 'serpent' || !forceSharkToo) {
        if (!this.serpentLoaded && !this.serpentLoading && typeof THREE.GLTFLoader !== 'undefined') {
          this.serpentLoading = true;
          new THREE.GLTFLoader().load(
            'models/krazoth/abyssal_worm_v1.glb?v=134',
            (gltf) => {
              this.serpentLoading = false;
              this._setupSerpentModel(gltf.scene || gltf);
              this.serpentLoaded = true;
              if (this.activeBossType === 'serpent') this.loaded = true;
            },
            undefined,
            (err) => {
              this.serpentLoading = false;
              console.warn('[VORYX] Falha ao carregar serpent_boss_v3.glb:', err);
            }
          );
        }
      }
      // Só baixa o tubarão antigo krazoth_closed.fbx sob demanda se o jogador alternar explicitamente [Y] para 'shark'!
      if ((this.activeBossType === 'shark' || forceSharkToo) && !this.sharkLoaded && !this.sharkLoading && typeof THREE.FBXLoader !== 'undefined') {
        this.sharkLoading = true;
        new THREE.FBXLoader().load(
          'models/krazoth/krazoth_closed.fbx?v=122',
          (obj) => {
            this.sharkLoading = false;
            this._setupSharkModel(obj);
            this.sharkLoaded = true;
            if (this.activeBossType === 'shark') this.loaded = true;
          },
          undefined,
          (err) => {
            this.sharkLoading = false;
            console.warn('[KRAZOTH] Falha ao carregar krazoth_closed.fbx:', err);
          }
        );
      }
    }

    // =========================================================================
    // SHADER 1: SERPENTE VORYX v126 — COLORAÇÃO BEM SÉRIA SOMBRIA + SOMBRAS PROJETADAS NELA + SUMINDO NO VAPOR DENSO DE JÚPITER!
    // =========================================================================
    _enhanceSerpentMaterial(mat) {
      if (!mat) return;
      if ('roughness' in mat) mat.roughness = 0.42;
      if ('metalness' in mat) mat.metalness = 0.04;
      if ('shininess' in mat) mat.shininess = 28;
      if (mat.specular && mat.specular.setHex) mat.specular.setHex(0x3a241c);
      if (mat.map) {
        mat.map.anisotropy = 8;
        mat.map.needsUpdate = true;
      }
      mat.fog = false;
      mat.side = THREE.DoubleSide;
      if (mat.color) mat.color.setHex(0xffffff);
      mat.extensions = Object.assign({}, mat.extensions, { derivatives: true });

      const u = this.shaderUniforms;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uKTime = u.uTime;
        shader.uniforms.uKInterior = u.uInterior;
        shader.uniforms.uKReveal = u.uReveal;
        shader.uniforms.uKFlash = u.uFlash;
        shader.uniforms.uKFlashPos = u.uFlashPos;
        shader.uniforms.uKFlashColor = u.uFlashColor;
        shader.uniforms.uKCloudFloorY = u.uCloudFloorY;
        shader.uniforms.uKCloudCeilY = u.uCloudCeilY;
        shader.uniforms.uKSubCloudDark = u.uSubCloudDark;
        shader.uniforms.uKStormShift = u.uStormShift;
        shader.uniforms.uHasWormMask = u.uHasWormMask;
        shader.uniforms.uWormMouthBite = u.uWormMouthBite;
        shader.uniforms.uWormTailClose = u.uWormTailClose;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', [
            '#include <common>',
            'uniform float uKTime;',
            'uniform float uHasWormMask;',
            'uniform float uWormMouthBite;',
            'uniform float uWormTailClose;',
            'attribute vec4 _wormmask;',
            'varying vec3 vKWPos;',
            'varying vec3 vKWNorm;',
            'varying vec3 vKLocalPos;',
            'varying vec4 vWormMask;',
          ].join('\n'))
          .replace('#include <begin_vertex>', [
            '#include <begin_vertex>',
            'vec4 wm = _wormmask * uHasWormMask;',
            'vWormMask = wm;',
            'vKLocalPos = position;',
            'if (wm.y > 0.005) {',
            '  float mAng = atan(transformed.y, transformed.x);',
            '  float mQuad = 0.85 + 0.15 * cos(mAng * 4.0);',
            '  float mTwitch = 0.020 * sin(uKTime * 5.6 + mAng * 5.0) * (0.35 + 0.65 * uWormMouthBite);',
            '  float mRadScale = clamp(1.0 - (uWormMouthBite * 0.44 + mTwitch) * wm.y * mQuad, 0.36, 1.12);',
            '  transformed.x *= mRadScale;',
            '  transformed.y *= mRadScale * (1.0 - uWormMouthBite * 0.12 * wm.y);',
            '  transformed.z += uWormMouthBite * 0.032 * wm.y * (1.0 - wm.x);',
            '}',
            'if (wm.w > 0.005) {',
            '  float tRad = length(transformed.xy);',
            '  transformed.x *= 1.0 - uWormTailClose * 0.38 * wm.w;',
            '  transformed.y *= 1.0 - uWormTailClose * 0.80 * wm.w;',
            '  transformed.z -= uWormTailClose * 0.018 * wm.w * min(1.5, tRad * 14.0);',
            '}',
            'if (wm.z > 0.005) {',
            '  float sAng = atan(transformed.y, transformed.x);',
            '  float sWaveSlow = sin(uKTime * 0.85 - transformed.z * 5.2 + sAng * 2.0);',
            '  float sWaveBreath = cos(uKTime * 0.42 - transformed.z * 2.4 - sAng);',
            '  float sMotion = sWaveSlow * 0.72 + sWaveBreath * 0.28;',
            '  transformed.z += wm.z * 0.022 * sMotion;',
            '  transformed.x += wm.z * cos(sAng) * 0.009 * sMotion;',
            '  transformed.y += wm.z * sin(sAng) * 0.009 * sMotion;',
            '}',
          ].join('\n'))
          .replace('#include <worldpos_vertex>', [
            '#include <worldpos_vertex>',
            'vec4 kWp = modelMatrix * vec4(transformed, 1.0);',
            'vKWPos = kWp.xyz;',
            'vKWNorm = normalize(mat3(modelMatrix) * objectNormal);',
          ].join('\n'));
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', [
            '#include <common>',
            'uniform float uKTime;',
            'uniform float uKInterior;',
            'uniform float uKReveal;',
            'uniform float uKFlash;',
            'uniform vec3 uKFlashPos;',
            'uniform vec3 uKFlashColor;',
            'uniform float uKCloudFloorY;',
            'uniform float uKCloudCeilY;',
            'uniform float uKSubCloudDark;',
            'uniform vec3 uKStormShift;',
            'varying vec3 vKWPos;',
            'varying vec3 vKWNorm;',
            'varying vec3 vKLocalPos;',
            'varying vec4 vWormMask;',
            'float sHash3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453123); }',
            'vec2 sHash2(vec2 p){',
            '  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));',
            '  q += dot(q, q.yzx + 33.33);',
            '  return fract((q.xx + q.yz) * q.zy);',
            '}',
            'float sNoise3(vec3 p){',
            '  vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);',
            '  float a = mix(mix(sHash3(i), sHash3(i + vec3(1,0,0)), u.x), mix(sHash3(i + vec3(0,1,0)), sHash3(i + vec3(1,1,0)), u.x), u.y);',
            '  float b = mix(mix(sHash3(i + vec3(0,0,1)), sHash3(i + vec3(1,0,1)), u.x), mix(sHash3(i + vec3(0,1,1)), sHash3(i + vec3(1,1,1)), u.x), u.y);',
            '  return mix(a, b, u.z);',
            '}',
            'float sRidged3(vec3 p){ return 1.0 - abs(sNoise3(p) * 2.0 - 1.0); }',
            // Celular 2x2 ultra-rápido (2.25x menos loops por pixel, mantendo textura de esporos e poros detalhada!)
            'vec2 sVor2Fast(vec2 p){',
            '  vec2 n = floor(p), f = fract(p);',
            '  float md1 = 8.0, id = 0.0;',
            '  for (int j = 0; j <= 1; j++) for (int i = 0; i <= 1; i++) {',
            '    vec2 g = vec2(float(i), float(j));',
            '    vec2 o = sHash2(n + g) * 0.78 + 0.11;',
            '    vec2 r = g + o - f;',
            '    float d = dot(r, r);',
            '    if (d < md1) { md1 = d; id = o.x; }',
            '  }',
            '  return vec2(sqrt(md1), id);',
            '}',
            'vec3 sSporeLayers(vec3 p, vec3 triW, float camDist){',
            '  float closeBlend = 1.0 - smoothstep(1200.0, 4600.0, camDist);',
            '  vec2 cA = sVor2Fast(p.yz * 76.0) * triW.x + sVor2Fast(p.xz * 76.0) * triW.y + sVor2Fast(p.xy * 76.0) * triW.z;',
            '  vec2 cB = sVor2Fast(p.yz * 280.0 + 3.7) * triW.x + sVor2Fast(p.xz * 280.0 + 3.7) * triW.y + sVor2Fast(p.xy * 280.0 + 3.7) * triW.z;',
            '  float pustuleMask = smoothstep(0.36, 0.88, cA.y);',
            '  float sporeCrater = smoothstep(0.46, 0.12, cA.x) * (1.0 - smoothstep(0.16, 0.02, cA.x) * 0.50) * pustuleMask;',
            '  float microPores = smoothstep(0.36, 0.06, cB.x) * (0.55 + 0.45 * closeBlend);',
            '  float wetBeads = smoothstep(0.24, 0.04, cB.x) * smoothstep(0.48, 0.96, cB.y);',
            '  return vec3(sporeCrater, clamp(microPores, 0.0, 1.0), wetBeads);',
            '}',
          ].join('\n'))
          .replace('#include <map_fragment>', [
            '#include <map_fragment>',
            'vec3 kAlbedo = diffuseColor.rgb;',
          ].join('\n'))
          .replace('#include <dithering_fragment>', [
            'vec3 kBaseN = normalize(vKWNorm + vec3(0.0, 0.0001, 0.0));',
            'vec3 kToCam = cameraPosition - vKWPos;',
            'float kDist = length(kToCam);',
            'vec3 kV = kToCam / max(0.001, kDist);',
            'vec3 kP = vKLocalPos;',
            'float kThroat = clamp(vWormMask.x, 0.0, 1.0);',
            'float kClose = 1.0 - smoothstep(250.0, 4200.0, kDist);',
            'float kUltraClose = 1.0 - smoothstep(60.0, 1200.0, kDist);',
            // 1) RELEVO MULTI-ESCALA COM LOD POR DISTÂNCIA (economiza ~85% GPU longe no horizonte mantendo detalhe brutal de perto!)
            'vec3 triW = pow(abs(kBaseN), vec3(4.0));',
            'triW /= max(0.001, triW.x + triW.y + triW.z);',
            'float kLum = dot(kAlbedo, vec3(0.299, 0.587, 0.114));',
            'float kEnamelGuard = smoothstep(0.40, 0.68, kLum) * smoothstep(0.02, 0.18, min(kAlbedo.r, min(kAlbedo.g, kAlbedo.b)));',
            'float kBoneWhite = smoothstep(0.22, 0.48, kLum) * smoothstep(0.10, 0.24, min(kAlbedo.g, kAlbedo.b));',
            'float kDarkSpot = 1.0 - smoothstep(0.04, 0.18, kLum);',
            'float kRedMuscle = clamp((kAlbedo.r - kAlbedo.g) * 2.35, 0.0, 1.0) * (1.0 - kBoneWhite * 0.85);',
            'float sMacroPlates = sRidged3(kP * 68.0 + vec3(0.0, 0.0, 1.7));',
            'vec3 kSpores = vec3(0.0);',
            'float sMesoChitin = 0.5;',
            'float sMicroGrain = 0.5;',
            'if (kDist < 4800.0) {',
            '  kSpores = sSporeLayers(kP, triW, kDist);',
            '  sMesoChitin = sRidged3(kP * 420.0 + vec3(3.1, 1.4, -2.2));',
            '  if (kDist < 1400.0) sMicroGrain = sNoise3(kP * 1950.0) * 0.60 + sRidged3(kP * 1150.0) * 0.40;',
            '}',
            'float kOrigTexHeight = kLum * 0.58 - kDarkSpot * 0.22;',
            'float kSporeZone = (1.0 - kThroat * 0.85) * (1.0 - kEnamelGuard * 0.80);',
            'float kSkinH = kOrigTexHeight + (kSpores.x * 0.38 - kSpores.y * 0.34) * kSporeZone + sMacroPlates * 0.36 + sMesoChitin * (0.28 + 0.30 * kClose) + sMicroGrain * (0.14 + 0.34 * kUltraClose);',
            'vec3 kN = kBaseN;',
            'vec3 kDp1 = dFdx(vKWPos);',
            'vec3 kDp2 = dFdy(vKWPos);',
            'float kDh1 = dFdx(kSkinH);',
            'float kDh2 = dFdy(kSkinH);',
            'vec3 kR1 = cross(kDp2, kBaseN);',
            'vec3 kR2 = cross(kBaseN, kDp1);',
            'float kDet = dot(kDp1, kR1);',
            'if (abs(kDet) > 1e-6) {',
            '  float kBumpFade = 1.0 - smoothstep(8500.0, 28000.0, kDist);',
            '  float kBumpGain = mix(1.75, 2.95, kClose);',
            '  vec3 kSurfGrad = sign(kDet) * (kDh1 * kR1 + kDh2 * kR2);',
            '  kN = normalize(abs(kDet) * kBaseN - kSurfGrad * (kBumpGain * kBumpFade));',
            '}',
            'float kNdv = clamp(dot(kN, kV), 0.0, 1.0);',
            // 2) TEXTURA FIEL COM A ORIGINAL DO MODELO + CAVIDADES ESCURAS & RUGOSAS + GARGANTA ESCURA!
            'float kCreviceOcc = clamp(0.76 + 0.34 * sMacroPlates - kSpores.y * 0.26 * kSporeZone - (1.0 - sMesoChitin) * 0.16, 0.42, 1.12);',
            'vec3 kTexRich = kAlbedo * kCreviceOcc;',
            // Realça levemente poros/esporos orgânicos na carne respeitando integralmente as cores originais (sem manchas artificiais em cima dos ossos!)
            'kTexRich = mix(kTexRich, kTexRich * vec3(0.68, 0.56, 0.52), kSpores.y * 0.28 * kSporeZone * (1.0 - kBoneWhite * 0.65));',
            // Garganta e fundo da boca bem escuros (sem escurecer os dentes marfim da frente!)
            'float kDeepThroatMask = smoothstep(0.14, 0.86, kThroat);',
            'kTexRich = mix(kTexRich, vec3(0.011, 0.002, 0.003), kDeepThroatMask * 0.94);',
            // 3) ILUMINAÇÃO CÓSMICA DO ESPAÇO / JÚPITER (ZERO neblina de nuvem marrom no vácuo!)
            'float kInt = clamp(uKInterior, 0.0, 1.0);',
            'vec3 kKeyDirVec = normalize(mix(vec3(0.46, 0.62, 0.64), vec3(-0.18, 0.58, -0.79), kInt));',
            'float kDistToCeil = max(0.0, uKCloudCeilY - vKWPos.y);',
            'vec2 kProjCloudUV = (vKWPos.xz - uKStormShift.xz * 0.70 + kKeyDirVec.xz * (kDistToCeil / max(0.2, kKeyDirVec.y))) * 0.0014;',
            'vec2 kCloudWind = vec2(uKTime * 0.052, uKTime * 0.022);',
            'float cN1 = sNoise3(vec3(kProjCloudUV + kCloudWind, 1.4));',
            'float cN2 = sNoise3(vec3(kProjCloudUV * 2.15 - kCloudWind * 1.3, 4.7));',
            'float cTap2 = sNoise3(vec3((kProjCloudUV + kKeyDirVec.xz * 0.18) * 1.65 + kCloudWind, 2.9));',
            'float kCloudCanopyShadow = smoothstep(0.32, 0.78, cN1 * 0.44 + cN2 * 0.30 + cTap2 * 0.26) * kInt;',
            'float kVolOcc3D = smoothstep(0.36, 0.84, sNoise3(vKWPos * 0.0034 + vec3(0.0, uKTime * 0.09, 0.0))) * kInt;',
            'float kCastShadowMul = mix(1.0, 0.44, clamp(kCloudCanopyShadow * 0.78 + kVolOcc3D * 0.26, 0.0, 0.88));',
            'float kNdl = clamp(dot(kN, kKeyDirVec), 0.0, 1.0) * kCastShadowMul;',
            'float kTopLight = clamp(kN.y * 0.5 + 0.5, 0.0, 1.0);',
            'float kVentralShadow = smoothstep(-0.82, 0.32, kN.y);',
            'float kVolDepthShade = mix(mix(0.62, 1.12, pow(clamp(dot(kN, kKeyDirVec) * 0.5 + 0.5, 0.0, 1.0), 0.75)), mix(0.46, 1.06, pow(kCastShadowMul, 0.85)) * (0.48 + 0.52 * kVentralShadow), kInt);',
            'float kShadowBand = pow(clamp(kNdl * 0.76 + kTopLight * 0.24 * kCastShadowMul, 0.0, 1.0), 1.12) * kVolDepthShade;',
            'float kCosViewLight = dot(-kV, kKeyDirVec);',
            'float kHG = pow(clamp(kCosViewLight * 0.5 + 0.5, 0.0, 1.0), 3.4) * (1.0 - kCloudCanopyShadow * 0.65);',
            'float kTissueAO = clamp(1.0 - kDeepThroatMask * 0.88 - kSpores.y * 0.14 * kSporeZone, 0.08, 1.05);',
            'vec3 kDeepShadow = mix(mix(vec3(0.055, 0.042, 0.040), vec3(0.085, 0.082, 0.086), kBoneWhite), vec3(0.004, 0.001, 0.001), kDeepThroatMask);',
            'vec3 kCrispKey   = mix(vec3(1.14, 1.06, 1.00), vec3(1.22, 1.21, 1.18), kBoneWhite * 0.78);',
            'vec3 kAmbLow     = mix(vec3(0.065, 0.048, 0.045), vec3(0.12, 0.118, 0.122), kBoneWhite);',
            'vec3 kAmbHigh    = mix(vec3(0.16, 0.135, 0.12), vec3(0.24, 0.235, 0.23), kBoneWhite);',
            'vec3 kAmbientStorm = kTexRich * mix(kAmbLow, kAmbHigh, kTopLight) * kTissueAO * kVolDepthShade;',
            'vec3 kDiffuseLit = kAmbientStorm + kTexRich * mix(kDeepShadow, kCrispKey, kShadowBand) * (1.0 - kDeepThroatMask * 0.82);',
            // Brilho molhado realista (wet mucus lobes + gotículas especulares pontuais na carne, gengivas e placas úmidas!)
            'vec3 kHalf = normalize(kKeyDirVec + kV);',
            'vec3 kFillDir = normalize(vec3(0.28, 0.65, 0.70));',
            'vec3 kHalfFill = normalize(kFillDir + kV);',
            'float kWetMask = clamp(0.45 + kRedMuscle * 0.55 + kSpores.z * 0.85, 0.0, 1.25) * (1.0 - kDeepThroatMask * 0.85);',
            'float kBroadWet = pow(max(dot(kN, kHalf), 0.0), 22.0) * (0.28 + 0.36 * kRedMuscle) + pow(max(dot(kN, kHalfFill), 0.0), 18.0) * 0.14;',
            'float kPinpointWet = pow(max(dot(kN, kHalf), 0.0), 96.0) * (0.45 + 1.35 * kSpores.z) + pow(max(dot(kN, kHalfFill), 0.0), 82.0) * (0.22 + 0.85 * kSpores.z);',
            'vec3 kWetCol = (vec3(1.18, 1.06, 0.96) * kBroadWet * 0.55 + vec3(1.55, 1.48, 1.36) * kPinpointWet) * kWetMask * (0.35 + 0.65 * kShadowBand);',
            'float kRim = pow(1.0 - kNdv, 3.2);',
            'vec3 kSpaceSilRim = mix(vec3(0.45, 0.52, 0.68), vec3(0.95, 0.54, 0.24), clamp(-kBaseN.z * 0.5 + 0.5, 0.0, 1.0));',
            'vec3 kStormRim = mix(kSpaceSilRim, mix(vec3(0.42, 0.28, 0.18), vec3(0.96, 0.74, 0.48), kTopLight * kCastShadowMul) + vec3(0.40, 0.24, 0.10) * kHG, kInt) * kRim * (0.28 + 0.46 * kTopLight) * (1.0 - kDeepThroatMask * 0.88);',
            // Realça silhueta monumental vista à distância da superfície ou órbita longe no espaço (0..1 conforme distância > 6 km)
            'float kHorizonSil = smoothstep(6000.0, 16500.0, kDist) * (1.0 - kInt);',
            'vec3 kToBolt = normalize(uKFlashPos - vKWPos + vec3(0.0, 0.001, 0.0));',
            'float kBoltDot = clamp(dot(kN, kToBolt) * 0.68 + 0.32, 0.0, 1.0);',
            'vec3 kBoltGlow = max(uKFlashColor, vec3(0.0)) * clamp(uKFlash, 0.0, 2.0) * (0.28 + 1.05 * kRim + kPinpointWet * 0.6) * kBoltDot * 0.72 * kInt * (1.0 - kDeepThroatMask * 0.85);',
            'vec3 kLit = kDiffuseLit + kWetCol + kStormRim + kSpaceSilRim * kRim * kHorizonSil * 0.48 + kBoltGlow;',
            // 4) SÓ APLICA NEBLINA DE JÚPITER QUANDO DENTRO DA ATMOSFERA (uKInterior > 0); NO ESPAÇO SIDERURGO É 100% NÍTIDO!
            'float vTurb1 = sNoise3(vKWPos * 0.0036 + vec3(uKTime * 0.09, -uKTime * 0.04, -uKTime * 0.06));',
            'float vTurb2 = sNoise3(vKWPos * 0.0092 + vec3(-uKTime * 0.14, uKTime * 0.07, uKTime * 0.11));',
            'float vVaporBillow = vTurb1 * 0.64 + vTurb2 * 0.36;',
            'float vTurbOff = (vVaporBillow - 0.5) * 70.0;',
            'float kBelowDeck = smoothstep(uKCloudFloorY + 6.0 + vTurbOff, uKCloudFloorY - 125.0 + vTurbOff, vKWPos.y);',
            'float kAboveDeck = smoothstep(uKCloudCeilY - 18.0 + vTurbOff, uKCloudCeilY + 125.0 + vTurbOff, vKWPos.y);',
            'float kSubDarkMode = clamp(max(uKSubCloudDark, kBelowDeck * uKSubCloudDark * 1.15), 0.0, 1.0) * kInt;',
            'float kSubLowSwallow = kBelowDeck * (1.0 - uKSubCloudDark * 0.90) * kInt;',
            'float kMidVaporBank = smoothstep(0.62, 0.92, vVaporBillow) * smoothstep(1400.0, 4200.0, kDist) * 0.38 * kInt;',
            'float kVaporEngulf = clamp(max(max(kSubLowSwallow, kAboveDeck * kInt), kMidVaporBank), 0.0, 1.0);',
            'vec3 kSilLit = mix(kLit, kLit * 0.28 + vec3(0.015, 0.007, 0.005) + vec3(0.68, 0.48, 0.24) * kRim * 0.32, kSubDarkMode * 0.85);',
            'vec3 kDenseVaporCol = mix(vec3(0.14, 0.045, 0.018), vec3(0.32, 0.125, 0.042), clamp(kTopLight * 0.65 + vVaporBillow * 0.35, 0.0, 1.0));',
            'kDenseVaporCol = mix(kDenseVaporCol, vec3(0.026, 0.010, 0.006), uKSubCloudDark * 0.84) + max(uKFlashColor, vec3(0.0)) * clamp(uKFlash, 0.0, 1.5) * 0.14;',
            'float kNearKeep = smoothstep(480.0, 1950.0, kDist);',
            'float kFogAmt = clamp((smoothstep(2200.0, 7600.0, kDist) * 0.58 + (1.0 - clamp(uKReveal, 0.0, 1.0)) * 0.58 + kVaporEngulf * mix(0.14, 0.92, kNearKeep)) * kInt, 0.0, 0.92);',
            'gl_FragColor.rgb = mix(kSilLit, kDenseVaporCol, kFogAmt);',
            '#include <dithering_fragment>',
          ].join('\n'));
      };
      mat.customProgramCacheKey = () => 'voryx_abyssal_worm_aaa_v139';
    }

    // =========================================================================
    // SHADER 2: PELE ÁSPERA DO TUBARÃO BOCA FECHADA + VERMELHO FLUORESCENTE
    // =========================================================================
    _enhanceSharkMaterial(mat) {
      if (!mat) return;
      if ('roughness' in mat) mat.roughness = 0.84;
      if ('metalness' in mat) mat.metalness = 0.08;
      if ('shininess' in mat) mat.shininess = 8;
      if (mat.specular && mat.specular.setHex) mat.specular.setHex(0x160906);
      if (mat.map) {
        mat.map.anisotropy = 8;
        mat.map.needsUpdate = true;
      }
      mat.fog = false;
      mat.side = THREE.DoubleSide;
      if (mat.color) mat.color.setHex(0xc2b6ae);
      mat.extensions = Object.assign({}, mat.extensions, { derivatives: true });

      const u = this.shaderUniforms;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uKTime = u.uTime;
        shader.uniforms.uKInterior = u.uInterior;
        shader.uniforms.uKReveal = u.uReveal;
        shader.uniforms.uKFlash = u.uFlash;
        shader.uniforms.uKFlashPos = u.uFlashPos;
        shader.uniforms.uKFlashColor = u.uFlashColor;
        shader.uniforms.uKCloudFloorY = u.uCloudFloorY;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vKWPos;\nvarying vec3 vKWNorm;\nvarying vec3 vKLocalPos;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKLocalPos = position;')
          .replace('#include <worldpos_vertex>', [
            '#include <worldpos_vertex>',
            'vec4 kWp = modelMatrix * vec4(transformed, 1.0);',
            'vKWPos = kWp.xyz;',
            'vKWNorm = normalize(mat3(modelMatrix) * objectNormal);',
          ].join('\n'));
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', [
            '#include <common>',
            'uniform float uKTime;',
            'uniform float uKInterior;',
            'uniform float uKReveal;',
            'uniform float uKFlash;',
            'uniform vec3 uKFlashPos;',
            'uniform vec3 uKFlashColor;',
            'uniform float uKCloudFloorY;',
            'varying vec3 vKWPos;',
            'varying vec3 vKWNorm;',
            'varying vec3 vKLocalPos;',
            'float kHash3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453123); }',
            'float kNoise3(vec3 p){',
            '  vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);',
            '  float a = mix(mix(kHash3(i), kHash3(i + vec3(1,0,0)), u.x), mix(kHash3(i + vec3(0,1,0)), kHash3(i + vec3(1,1,0)), u.x), u.y);',
            '  float b = mix(mix(kHash3(i + vec3(0,0,1)), kHash3(i + vec3(1,0,1)), u.x), mix(kHash3(i + vec3(0,1,1)), kHash3(i + vec3(1,1,1)), u.x), u.y);',
            '  return mix(a, b, u.z);',
            '}',
            'float kRidged3(vec3 p){ return 1.0 - abs(kNoise3(p) * 2.0 - 1.0); }',
          ].join('\n'))
          .replace('#include <map_fragment>', [
            '#include <map_fragment>',
            'vec3 kAlbedo = diffuseColor.rgb;',
          ].join('\n'))
          .replace('#include <dithering_fragment>', [
            'vec3 kBaseN = normalize(vKWNorm + vec3(0.0, 0.0001, 0.0));',
            'vec3 kToCam = cameraPosition - vKWPos;',
            'float kDist = length(kToCam);',
            'vec3 kV = kToCam / max(0.001, kDist);',
            'vec3 kP = vKLocalPos;',
            'float kPlates = kRidged3(kP * 24.0) * 0.55 + kRidged3(kP * 48.0 + vec3(4.2, -1.7, 2.9)) * 0.45;',
            'float kDenticles = kNoise3(vec3(kP.x * 135.0, kP.y * 135.0, kP.z * 85.0)) * 0.62 + kNoise3(kP * 255.0 + vec3(9.1, 3.3, -6.4)) * 0.38;',
            'float kScars = pow(kRidged3(vec3(kP.x * 14.0, kP.y * 22.0, kP.z * 11.0 + kPlates * 0.6)), 3.2);',
            'float kPores = smoothstep(0.62, 0.92, kNoise3(kP * 185.0));',
            'float kSkinH = kPlates * 0.52 + kDenticles * 0.36 - kScars * 0.32 - kPores * 0.16;',
            'vec3 kN = kBaseN;',
            'vec3 kDp1 = dFdx(vKWPos);',
            'vec3 kDp2 = dFdy(vKWPos);',
            'float kDh1 = dFdx(kSkinH);',
            'float kDh2 = dFdy(kSkinH);',
            'vec3 kR1 = cross(kDp2, kBaseN);',
            'vec3 kR2 = cross(kBaseN, kDp1);',
            'float kDet = dot(kDp1, kR1);',
            'if (abs(kDet) > 1e-6) {',
            '  float kBumpFade = 1.0 - smoothstep(320.0, 1250.0, kDist);',
            '  vec3 kSurfGrad = sign(kDet) * (kDh1 * kR1 + kDh2 * kR2);',
            '  kN = normalize(abs(kDet) * kBaseN - kSurfGrad * (0.98 * kBumpFade));',
            '}',
            'float kNdv = clamp(dot(kN, kV), 0.0, 1.0);',
            'float kMicroAO = clamp(0.62 + 0.50 * kPlates - kScars * 0.26 - kPores * 0.16, 0.36, 1.15);',
            'float kGrain = 0.86 + 0.30 * kDenticles;',
            'vec3 kTexRich = pow(max(kAlbedo, vec3(0.002)), vec3(1.28)) * kMicroAO * kGrain;',
            'float kRedExcess = kAlbedo.r - max(kAlbedo.g, kAlbedo.b);',
            'float kRedMask = smoothstep(0.045, 0.19, kRedExcess) * smoothstep(0.10, 0.38, kAlbedo.r);',
            'float kRedCore = smoothstep(0.13, 0.32, kRedExcess) * smoothstep(0.22, 0.56, kAlbedo.r);',
            'float kBioWave = 0.84 + 0.28 * sin(uKTime * 2.2 - kP.z * 7.5 + kPlates * 2.5);',
            'vec3 kFluoro = (vec3(2.55, 0.14, 0.04) * kRedMask + vec3(3.25, 0.44, 0.10) * kRedCore) * kBioWave * (0.72 + 0.48 * kPlates);',
            'vec3 kKeyDirVec = normalize(vec3(0.42, 0.80, 0.42));',
            'float kNdl = clamp(dot(kN, kKeyDirVec), 0.0, 1.0);',
            'float kTopLight = clamp(kN.y * 0.5 + 0.5, 0.0, 1.0);',
            'float kShadowBand = pow(clamp(kNdl * 0.72 + kTopLight * 0.28, 0.0, 1.0), 1.65);',
            'vec3 kDeepShadow = vec3(0.046, 0.022, 0.018);',
            'vec3 kStormKey   = vec3(1.14, 0.68, 0.40);',
            'vec3 kDiffuseLit = kTexRich * mix(kDeepShadow, kStormKey, kShadowBand) * 1.16;',
            'vec3 kHalf = normalize(kKeyDirVec + kV);',
            'float kSpec = pow(max(dot(kN, kHalf), 0.0), 34.0) * (0.12 + 0.26 * kPlates) * kShadowBand;',
            'vec3 kSpecCol = vec3(0.95, 0.54, 0.28) * kSpec;',
            'float kRim = pow(1.0 - kNdv, 3.0);',
            'vec3 kStormRim = mix(vec3(0.98, 0.28, 0.10), vec3(1.24, 0.58, 0.24), kTopLight) * kRim * (0.38 + 0.62 * kTopLight);',
            'vec3 kToBolt = normalize(uKFlashPos - vKWPos + vec3(0.0, 0.001, 0.0));',
            'float kBoltDot = clamp(dot(kN, kToBolt) * 0.68 + 0.32, 0.0, 1.0);',
            'vec3 kBoltGlow = max(uKFlashColor, vec3(0.0)) * clamp(uKFlash, 0.0, 2.0) * (0.30 + 1.25 * kRim) * kBoltDot * 0.72;',
            'vec3 kLit = kDiffuseLit + kSpecCol + kStormRim + kBoltGlow + kFluoro * 0.58;',
            'float kSubmerge = smoothstep(uKCloudFloorY + 14.0, uKCloudFloorY - 48.0, vKWPos.y);',
            'vec3 kJupFog = mix(vec3(0.20, 0.082, 0.034), vec3(0.44, 0.195, 0.082), kTopLight) + max(uKFlashColor, vec3(0.0)) * clamp(uKFlash, 0.0, 1.5) * 0.16;',
            'float kFogAmt = clamp(smoothstep(420.0, 1650.0, kDist) * 0.56 + (1.0 - clamp(uKReveal, 0.0, 1.0)) * 0.44 + kSubmerge * 0.74, 0.0, 0.82);',
            'gl_FragColor.rgb = mix(kLit, kJupFog, kFogAmt) + kFluoro * (1.0 - kFogAmt * 0.44) * 0.64;',
            '#include <dithering_fragment>',
          ].join('\n'));
      };
      mat.customProgramCacheKey = () => 'krazoth_shark_closed_v122';
    }

    // =========================================================================
    // SETUP 1: SERPENTE COLOSSAL (42 OSSOS -> CADEIA 38 OSSOS COM PARALLEL TRANSPORT!)
    // =========================================================================
    _makeFrameQuat(tan, upHint, outQ) {
      const f = this._tmpFwd.copy(tan).normalize();
      const u = this._tmpUp.copy(upHint);
      // Ortogonaliza up em relação a f
      u.addScaledVector(f, -u.dot(f));
      if (u.lengthSq() < 1e-5) {
        u.set(0, 1, 0);
        if (Math.abs(f.y) > 0.92) u.set(1, 0, 0);
        u.addScaledVector(f, -u.dot(f));
      }
      u.normalize();
      const r = this._tmpRight.crossVectors(u, f).normalize();
      this._tmpM.makeBasis(r, u, f);
      return outQ.setFromRotationMatrix(this._tmpM);
    }

    _setupSerpentModel(fbxObj) {
      this.serpentModelWrap = new THREE.Group();
      this.serpentModelWrap.name = 'VoryxSerpentWrap';
      this.serpentModelWrap.scale.setScalar(1.0);
      this.serpentModelWrap.add(fbxObj);
      this.serpentRoot.add(this.serpentModelWrap);

      const byName = {};
      let serpSkinnedMesh = null;
      fbxObj.traverse((c) => {
        if (c.isBone || c.name) byName[c.name] = c;
        if (c.isSkinnedMesh && !serpSkinnedMesh) serpSkinnedMesh = c;
        if (c.isMesh) {
          c.castShadow = false;
          c.receiveShadow = false;
          c.frustumCulled = false;
          c.renderOrder = 1;
          if (Array.isArray(c.material)) c.material.forEach((m) => this._enhanceSerpentMaterial(m));
          else this._enhanceSerpentMaterial(c.material);
        }
      });

      this.serpentModelWrap.updateMatrixWorld(true);

      // =========================================================================
      // CAMINHO DIRETO (v127): MODELO 3D JÁ 100% ESTICADO E RETO NO ARQUIVO GLB ANTES DA ANIMAÇÃO!
      // ("serpent_boss_v2.glb" já traz voryx_spine_0..29 + voryx_jaw em repouso reto ao longo de -Z, zero espinho esticado!)
      // =========================================================================
      if (byName['voryx_spine_0'] && serpSkinnedMesh) {
        this.serpentChain = [];
        for (let i = 0; i < 64; i++) {
          const b = byName['voryx_spine_' + i];
          if (!b) break;
          this.serpentChain.push(b);
        }
        const N = this.serpentChain.length;
        // Garante que nós dorsais, colisores, trilhas e lâminas de borrao acompanhem dinamicamente todos os N ossos (34)!
        while (this.serpentBackNodes.length < N) {
          this.serpentBackNodes.push({
            serpIdx: this.serpentBackNodes.length,
            yOff: 40.0, halfW: 40.0,
            pos: new THREE.Vector3(), prevPos: new THREE.Vector3(), hasPrev: false,
          });
        }
        this.serpentBackNodes.length = N;
        while (this.serpentColliders.length < N) {
          this.serpentColliders.push({ serpIdx: this.serpentColliders.length, r: 40.0, rY: 40.0, rW: 40.0, pos: new THREE.Vector3() });
        }
        this.serpentColliders.length = N;

        const stepLen = N > 1 ? Math.abs(this.serpentChain[1].position.z) : 0.11;
        this.serpentSegLens = new Array(N).fill(stepLen);
        this.serpentBindOffQ = new Array(N);
        this._serpentWorldPosCache = new Array(N);
        this._serpentWorldQCache = new Array(N);
        this._serpentPrevWorldPos = new Array(N);
        for (let i = 0; i < N; i++) {
          this.serpentBindOffQ[i] = new THREE.Quaternion();
          this._serpentWorldPosCache[i] = new THREE.Vector3();
          this._serpentWorldQCache[i] = new THREE.Quaternion();
          this._serpentPrevWorldPos[i] = new THREE.Vector3();
        }

        const jawBone = byName['voryx_jaw'] || null;
        if (jawBone) {
          jawBone.userData._restQ = jawBone.quaternion.clone();
          jawBone.userData._restPos = jawBone.position.clone();
          jawBone.userData._restScale = jawBone.scale.clone();
        }
        this.serpentExtraBones = { snout: null, snoutTip: null, jaw: jawBone, tongue: null, crest: null, neckFinA: null, neckFinB: null };
        this._serpentCleanMesh = serpSkinnedMesh;
        this._isNewGlbSerpent = true;
        this._isPreStraightenedGlb = true;
        const geoS = serpSkinnedMesh.geometry;
        this._isAbyssalWormGlb = Boolean(geoS && geoS.attributes && geoS.attributes._wormmask);
        this.shaderUniforms.uHasWormMask.value = this._isAbyssalWormGlb ? 1.0 : 0.0;

        // Mede diretamente na geometria 100% esticada e centrada os raios reais + constrói Heightfield 2D exato dos triângulos!
        const gp = geoS.attributes.position;
        const sc = this.serpentScale;
        const z0 = this.serpentChain[0].position.z;
        let maxHeadZ = z0;
        for (let vi = 0; vi < gp.count; vi++) {
          const vz = gp.getZ(vi);
          if (vz > maxHeadZ) maxHeadZ = vz;
        }
        this._serpentSnoutLen = Math.max(40.0, (maxHeadZ - z0) * sc);
        const zEnd = z0 - (N - 1) * stepLen;
        this._serpentTotalStraightLen = Math.abs(zEnd) + 0.14;
        const sampX = Array.from({ length: N }, () => []);
        const sampY = Array.from({ length: N }, () => []);
        const sampTip = Array.from({ length: N }, () => []);
        for (let vi = 0; vi < gp.count; vi++) {
          const vx = Math.abs(gp.getX(vi));
          const vy = gp.getY(vi);
          const vz = gp.getZ(vi);
          const si = Math.min(N - 1, Math.max(0, Math.round((z0 - vz) / Math.max(1e-4, stepLen))));
          if (Math.abs(vy) < 0.042) sampX[si].push(vx);
          if (vx < 0.045 && vy > -0.02) sampY[si].push(vy);
          if (vy > 0) sampTip[si].push(vy);
        }
        const pct = (arr, q, def) => {
          if (!arr.length) return def;
          arr.sort((a, b) => a - b);
          return arr[Math.min(arr.length - 1, Math.floor(arr.length * q))];
        };
        const rawTopY = sampY.map((a) => Math.max(0.012, pct(a, 0.68, 0.048)));
        const rawTipY = sampTip.map((a) => Math.max(0.020, pct(a, 0.97, 0.088)));
        const rawHalfW = sampX.map((a) => Math.max(0.015, pct(a, 0.80, 0.050)));
        const smooth = (a) => a.map((v, i) => a[Math.max(0, i - 1)] * 0.25 + v * 0.50 + a[Math.min(a.length - 1, i + 1)] * 0.25);
        const topY = smooth(smooth(rawTopY));
        const tipY = smooth(rawTipY);
        const halfW = smooth(smooth(rawHalfW));

        // Rasterização baricêntrica dos TRIÂNGULOS REAIS da malha esticada (cobrindo focinho, torso e cauda inteira dinamicamente!)
        let maxAbsX = 0.04;
        for (let vi = 0; vi < gp.count; vi++) {
          const ax = Math.abs(gp.getX(vi));
          if (ax > maxAbsX) maxAbsX = ax;
        }
        const sSnoutSegs = Math.ceil((maxHeadZ - z0) / Math.max(1e-4, stepLen)) + 0.55;
        const NS = Math.max(64, N * 2 + 6), NX = 29, X_BOUND = Math.max(115.0, maxAbsX * sc * 1.12);
        const sMin = -sSnoutSegs, sMax = (N - 1) + 1.05;
        const cellCount = NS * NX;
        const rawMax = new Float32Array(cellCount).fill(-1e9);
        const rawMin = new Float32Array(cellCount).fill(1e9);
        const valid = new Uint8Array(cellCount);
        const idxArr = geoS.index ? geoS.index.array : null;
        const nTris = idxArr ? Math.floor(idxArr.length / 3) : Math.floor(gp.count / 3);
        const invStep = 1.0 / Math.max(1e-4, stepLen);
        const dxCell = (2.0 * X_BOUND) / (NX - 1);
        const dsCell = (sMax - sMin) / (NS - 1);

        for (let t = 0; t < nTris; t++) {
          const i0 = idxArr ? idxArr[t * 3] : t * 3;
          const i1 = idxArr ? idxArr[t * 3 + 1] : t * 3 + 1;
          const i2 = idxArr ? idxArr[t * 3 + 2] : t * 3 + 2;
          const x0 = gp.getX(i0) * sc, y0 = gp.getY(i0) * sc, s0 = (z0 - gp.getZ(i0)) * invStep;
          const x1 = gp.getX(i1) * sc, y1 = gp.getY(i1) * sc, s1 = (z0 - gp.getZ(i1)) * invStep;
          const x2 = gp.getX(i2) * sc, y2 = gp.getY(i2) * sc, s2 = (z0 - gp.getZ(i2)) * invStep;
          const det = (s1 - s2) * (x0 - x2) + (x2 - x1) * (s0 - s2);
          if (Math.abs(det) < 1e-6) continue;
          const invDet = 1.0 / det;
          const ix0 = Math.max(0, Math.floor((Math.min(x0, x1, x2) + X_BOUND) / dxCell));
          const ix1 = Math.min(NX - 1, Math.ceil((Math.max(x0, x1, x2) + X_BOUND) / dxCell));
          const is0 = Math.max(0, Math.floor((Math.min(s0, s1, s2) - sMin) / dsCell));
          const is1 = Math.min(NS - 1, Math.ceil((Math.max(s0, s1, s2) - sMin) / dsCell));
          for (let is = is0; is <= is1; is++) {
            const cs = sMin + is * dsCell;
            for (let ix = ix0; ix <= ix1; ix++) {
              const cx = -X_BOUND + ix * dxCell;
              const w0 = ((s1 - s2) * (cx - x2) + (x2 - x1) * (cs - s2)) * invDet;
              const w1 = ((s2 - s0) * (cx - x2) + (x0 - x2) * (cs - s2)) * invDet;
              const w2 = 1.0 - w0 - w1;
              if (w0 >= -0.02 && w1 >= -0.02 && w2 >= -0.02) {
                const yh = w0 * y0 + w1 * y1 + w2 * y2;
                const ci = is * NX + ix;
                valid[ci] = 1;
                if (yh > rawMax[ci]) rawMax[ci] = yh;
                if (yh < rawMin[ci]) rawMin[ci] = yh;
              }
            }
          }
        }
        for (let is = 0; is < NS; is++) {
          for (let ix = 1; ix < NX - 1; ix++) {
            const ci = is * NX + ix;
            if (!valid[ci] && valid[ci - 1] && valid[ci + 1]) {
              valid[ci] = 1;
              rawMax[ci] = (rawMax[ci - 1] + rawMax[ci + 1]) * 0.5;
              rawMin[ci] = (rawMin[ci - 1] + rawMin[ci + 1]) * 0.5;
            }
          }
        }
        const topGrid = new Float32Array(cellCount);
        const botGrid = new Float32Array(cellCount);
        const walkValid = new Uint8Array(cellCount);
        const minXSlice = new Float32Array(NS).fill(0);
        const maxXSlice = new Float32Array(NS).fill(0);
        // Filtra espinhos laterais finos (espessura vertical pequena) e crava o teto na casca sólida de escamas (abaixo dos espinhos dorsais!)
        let shoulderCap = new Float32Array(NS);
        for (let is = 0; is < NS; is++) {
          const minThick = is > NS - 9 ? 6.0 : 19.0;
          const bots = [];
          let sxLo = 1e9, sxHi = -1e9;
          for (let ix = 0; ix < NX; ix++) {
            const ci = is * NX + ix;
            if (!valid[ci]) continue;
            if ((rawMax[ci] - rawMin[ci]) >= minThick) {
              walkValid[ci] = 1;
              const cx = -X_BOUND + ix * dxCell;
              if (cx < sxLo) sxLo = cx;
              if (cx > sxHi) sxHi = cx;
              if (rawMin[ci] < 0) bots.push(-rawMin[ci]);
            }
          }
          // Fallback caso fatia extrema da ponta do focinho/cauda seja fina
          if (sxLo > sxHi) {
            for (let ix = 0; ix < NX; ix++) {
              const ci = is * NX + ix;
              if (!valid[ci]) continue;
              walkValid[ci] = 1;
              const cx = -X_BOUND + ix * dxCell;
              if (cx < sxLo) sxLo = cx;
              if (cx > sxHi) sxHi = cx;
            }
          }
          if (sxLo <= sxHi) { minXSlice[is] = sxLo; maxXSlice[is] = sxHi; }
          const solidHalfW = Math.max(12.0, (sxHi - sxLo) * 0.5);
          bots.sort((a, b) => a - b);
          const bellyR = bots.length ? bots[Math.floor(bots.length * 0.65)] : (solidHalfW * 0.78);
          const capLimit = Math.max(85.0, X_BOUND * 1.15);
          shoulderCap[is] = THREE.MathUtils.clamp(Math.max(bellyR * 1.08, solidHalfW * 0.85), 14.0, capLimit);
        }
        for (let p = 0; p < 3; p++) {
          shoulderCap = shoulderCap.map((v, i) => shoulderCap[Math.max(0, i - 1)] * 0.25 + v * 0.50 + shoulderCap[Math.min(NS - 1, i + 1)] * 0.25);
        }
        const nbVals = [];
        for (let is = 0; is < NS; is++) {
          const capY = shoulderCap[is];
          for (let ix = 0; ix < NX; ix++) {
            const ci = is * NX + ix;
            if (!walkValid[ci]) continue;
            nbVals.length = 0;
            for (let ds = -1; ds <= 1; ds++) {
              const js = Math.min(NS - 1, Math.max(0, is + ds));
              for (let dx = -1; dx <= 1; dx++) {
                const jx = ix + dx;
                if (jx >= 0 && jx < NX && walkValid[js * NX + jx]) nbVals.push(Math.min(rawMax[js * NX + jx], shoulderCap[js]));
              }
            }
            nbVals.sort((a, b) => a - b);
            const med = nbVals.length ? nbVals[Math.floor(nbVals.length * 0.50)] : capY;
            const clampedRaw = Math.min(rawMax[ci], capY);
            topGrid[ci] = clampedRaw > med + 4.5 ? (med + 1.5) : clampedRaw;
            botGrid[ci] = rawMin[ci];
          }
        }
        this._serpentSurfGrid = { NS, NX, X_BOUND, sMin, sMax, dxCell, dsCell, valid: walkValid, topGrid, botGrid, minXSlice, maxXSlice };

        for (let i = 0; i < N; i++) {
          const isIdx = Math.min(NS - 1, Math.max(0, Math.round(((i - sMin) / (sMax - sMin)) * (NS - 1))));
          const yWorld = Math.max(16.0, Math.min(topY[i] * sc, shoulderCap[isIdx]));
          const wWorld = Math.max(20.0, halfW[i] * sc);
          if (this.serpentBackNodes[i]) {
            this.serpentBackNodes[i].yOff = yWorld;
            this.serpentBackNodes[i].halfW = wWorld;
          }
          if (this.serpentColliders[i]) {
            this.serpentColliders[i].r = Math.max(yWorld, wWorld);
            this.serpentColliders[i].rY = yWorld;
            this.serpentColliders[i].rW = wWorld;
          }
        }
        const relSc = sc / 2780.0;
        if (this.wakeTrails) {
          for (let wt = 0; wt < this.wakeTrails.length; wt++) {
            const tr = this.wakeTrails[wt];
            tr.w0 = (wt === 0 ? 18.0 : 11.0) * relSc;
            tr.w1 = (wt === 0 ? 105.0 : 62.0) * relSc;
          }
        }
        if (this.serpentSpineTrails) {
          for (let r = 0; r < this.serpentSpineTrails.length; r++) {
            const st = this.serpentSpineTrails[r];
            st.serpIdx = Math.min(N - 1, Math.round((r / Math.max(1, this.serpentSpineTrails.length - 1)) * (N - 1)));
            const idx = st.serpIdx;
            st.tipOffset = Math.max(24.0, tipY[idx] * sc * 0.95);
            st.w0 = 6.5 * relSc;
            st.w1 = 42.0 * relSc;
          }
        }
        if (this.serpentSpineBlurBlades) {
          for (let b = 0; b < this.serpentSpineBlurBlades.length; b++) {
            const bl = this.serpentSpineBlurBlades[b];
            // Concentra borrão e distorção de vento principalmente do meio para as partes de trás / cauda!
            const rearFrac = Math.pow(b / Math.max(1, this.serpentSpineBlurBlades.length - 1), 0.72);
            bl.serpIdx = Math.min(N - 1, Math.max(2, Math.round(rearFrac * (N - 1))));
            const idx = bl.serpIdx;
            bl.baseOff = Math.max(18.0, topY[idx] * sc * 0.72);
            bl.tipOff  = Math.max(38.0, tipY[idx] * sc * 1.18);
          }
        }

        this.serpentRootParent = this.serpentChain[0].parent;
        this.serpentModelWrap.scale.setScalar(this.serpentScale);
        this.serpentModelWrap.updateMatrixWorld(true);
        return;
      }

      // =========================================================================
      // DESENROLAMENTO ANALÍTICO CURVE-TO-LINE (v126):
      // Suporta nativamente a nova "serpent_boss_v2.glb" (22 ossos: Root, Head_0, Head_1, Tail_0..Tail_18)
      // com Bishop Parallel Transport puro (ZERO torção axial, ZERO dobra, ZERO achatamento!)
      // e constrói um Skeleton limpo de 30 ossos retos + mandíbula (30) + língua (31)!
      // =========================================================================
      const isNewGlb = Boolean(byName['tripoTail_18'] || byName['tripo::Tail_18']);
      const origNames = isNewGlb
        ? (() => {
            const arr = ['tripoHead_0', 'tripoHead_1'];
            for (let i = 0; i <= 18; i++) arr.push('tripoTail_' + i);
            return arr;
          })()
        : (() => {
            const arr = [
              'tripoHead_0', 'tripoHead_1',
              'tripoTail_0', 'tripoTail_1', 'tripoTail_2', 'tripoTail_3', 'tripoTail_4',
              'tripoSpine_0',
            ];
            for (let i = 9; i <= 21; i++) arr.push('bone_' + i);
            return arr;
          })();

      const NUM_SPINE = 30;
      if (serpSkinnedMesh && serpSkinnedMesh.skeleton) {
        const origSkel = serpSkinnedMesh.skeleton;
        const origGeo = serpSkinnedMesh.geometry;
        const pa = origGeo.attributes.position;
        const sIdxOrig = origGeo.attributes.skinIndex;
        const sWOrig = origGeo.attributes.skinWeight;
        const vCount = pa.count;

        const boneEffectiveChain = new Map();
        for (let ci = 0; ci < origNames.length; ci++) {
          const nm = origNames[ci];
          const bi = origSkel.bones.findIndex((b) => b.name === nm || b.name === nm.replace('tripo', 'tripo::'));
          if (bi >= 0) boneEffectiveChain.set(bi, ci);
        }
        if (!isNewGlb) {
          ['bone_22', 'bone_23', 'bone_24', 'bone_25', 'bone_26', 'bone_27', 'bone_28', 'bone_29', 'bone_30', 'bone_38', 'bone_39'].forEach((nm) => {
            const bi = origSkel.bones.findIndex((b) => b.name === nm);
            if (bi >= 0) boneEffectiveChain.set(bi, 0);
          });
          ['bone_31', 'bone_32', 'bone_33', 'bone_34', 'bone_35', 'bone_36', 'bone_37'].forEach((nm) => {
            const bi = origSkel.bones.findIndex((b) => b.name === nm);
            if (bi >= 0) boneEffectiveChain.set(bi, 1);
          });
        }

        const b27Idx = origSkel.bones.findIndex((b) => b.name === 'bone_27');

        // 1) Coerência topológica por triângulo
        const idxBuf = origGeo.index ? origGeo.index.array : null;
        const triTotal = idxBuf ? (idxBuf.length / 3) : Math.floor(vCount / 3);
        const vertChainF = new Float32Array(vCount);
        for (let vi = 0; vi < vCount; vi++) {
          let bSlot = 0, bW = -1;
          for (let k = 0; k < 4; k++) {
            const w = sWOrig.array[vi * 4 + k];
            if (w > bW) { bW = w; bSlot = k; }
          }
          const dbi = sIdxOrig.array[vi * 4 + bSlot];
          const ec = boneEffectiveChain.get(dbi);
          vertChainF[vi] = ec !== undefined ? ec : 0;
        }
        for (let pass = 0; pass < 6; pass++) {
          let fixed = 0;
          for (let t = 0; t < triTotal; t++) {
            const i0 = idxBuf ? idxBuf[t * 3] : t * 3;
            const i1 = idxBuf ? idxBuf[t * 3 + 1] : t * 3 + 1;
            const i2 = idxBuf ? idxBuf[t * 3 + 2] : t * 3 + 2;
            const c0 = vertChainF[i0], c1 = vertChainF[i1], c2 = vertChainF[i2];
            const d01 = Math.abs(c0 - c1), d12 = Math.abs(c1 - c2), d02 = Math.abs(c0 - c2);
            if (d01 <= 2 && d12 <= 2 && d02 <= 2) continue;
            if (d01 <= 2 && d02 > 2 && d12 > 2) { vertChainF[i2] = c0; fixed++; }
            else if (d02 <= 2 && d01 > 2 && d12 > 2) { vertChainF[i1] = c0; fixed++; }
            else if (d12 <= 2 && d01 > 2 && d02 > 2) { vertChainF[i0] = c1; fixed++; }
            else {
              const kc = Math.min(c0, c1, c2);
              vertChainF[i0] = kc; vertChainF[i1] = kc; vertChainF[i2] = kc;
              fixed++;
            }
          }
          if (!fixed) break;
        }

        // 2) Extrai curva central e vParam longitudinal suave
        const meshW = serpSkinnedMesh.matrixWorld;
        const worldVerts = new Float32Array(vCount * 3);
        const vParam = new Float32Array(vCount);
        const jawWeightArr = new Float32Array(vCount);
        const tongueWeightArr = new Float32Array(vCount);
        const vTmp = new THREE.Vector3();

        let ctrlPts = [];
        let maxVp = 21.0;

        if (isNewGlb) {
          maxVp = 22.0;
          const bWorld = [];
          for (let ci = 0; ci < origNames.length; ci++) {
            const nm = origNames[ci];
            const bn = byName[nm] || byName[nm.replace('tripo', 'tripo::')];
            const wp = new THREE.Vector3();
            if (bn) bn.getWorldPosition(wp);
            bWorld.push(wp);
          }
          const snoutTip = new THREE.Vector3(-0.354, 0.825, 0.178);
          const tailTip = new THREE.Vector3(0.355, 0.041, -0.285);
          ctrlPts = [snoutTip, ...bWorld, tailTip];

          for (let vi = 0; vi < vCount; vi++) {
            vTmp.fromBufferAttribute(pa, vi).applyMatrix4(meshW);
            worldVerts[vi * 3] = vTmp.x;
            worldVerts[vi * 3 + 1] = vTmp.y;
            worldVerts[vi * 3 + 2] = vTmp.z;

            const baseC = vertChainF[vi];
            let wSum = 0, pSum = 0;
            for (let k = 0; k < 4; k++) {
              const wk = sWOrig.array[vi * 4 + k];
              if (wk <= 0) continue;
              const ec = boneEffectiveChain.get(sIdxOrig.array[vi * 4 + k]);
              if (ec !== undefined && Math.abs(ec - baseC) <= 2) {
                wSum += wk;
                pSum += wk * ec;
              }
            }
            const rawC = wSum > 0.05 ? (pSum / wSum) : baseC;
            let vp;
            if (rawC < 0.45 && vTmp.z > 0.035) {
              vp = THREE.MathUtils.clamp((0.185 - vTmp.z) / 0.16, 0.0, 0.85);
            } else {
              vp = Math.min(22.0, rawC + 1.0);
            }
            vParam[vi] = vp;
          }
        } else {
          const binSumX = new Float64Array(22);
          const binSumY = new Float64Array(22);
          const binSumZ = new Float64Array(22);
          const binW = new Float64Array(22);
          for (let vi = 0; vi < vCount; vi++) {
            vTmp.fromBufferAttribute(pa, vi).applyMatrix4(meshW);
            worldVerts[vi * 3] = vTmp.x;
            worldVerts[vi * 3 + 1] = vTmp.y;
            worldVerts[vi * 3 + 2] = vTmp.z;

            const baseC = vertChainF[vi];
            let wSum = 0, pSum = 0, w27 = 0;
            for (let k = 0; k < 4; k++) {
              const wk = sWOrig.array[vi * 4 + k];
              if (wk <= 0) continue;
              const bk = sIdxOrig.array[vi * 4 + k];
              if (bk === b27Idx) w27 += wk;
              const ec = boneEffectiveChain.get(bk);
              if (ec !== undefined && Math.abs(ec - baseC) <= 2) {
                wSum += wk;
                pSum += wk * ec;
              }
            }
            let vp = wSum > 0.05 ? (pSum / wSum) : baseC;
            if (vp < 0.65 && vTmp.z < -0.305) {
              vp = THREE.MathUtils.clamp((vTmp.z + 0.43) / 0.16, 0.0, 0.85);
            } else if (vp >= 19.6) {
              const b21 = byName['bone_21'];
              if (b21) {
                const p21 = new THREE.Vector3();
                b21.getWorldPosition(p21);
                vp = Math.min(21.0, 20.0 + THREE.MathUtils.clamp(vTmp.distanceTo(p21) / 0.14, 0, 1));
              }
            }
            vParam[vi] = vp;

            if (w27 > 0.22 && vp < 1.9) {
              const tZ = THREE.MathUtils.clamp((-0.415 - vTmp.z) / 0.018, 0, 1);
              const tY = THREE.MathUtils.clamp((0.168 - vTmp.y) / 0.018, 0, 1);
              const tW = Math.max(tZ, tY);
              if (tW > 0.08) {
                tongueWeightArr[vi] = THREE.MathUtils.clamp(w27 * tW, 0, 1);
                jawWeightArr[vi] = THREE.MathUtils.clamp(w27 * (1.0 - tW), 0, 1);
              } else {
                jawWeightArr[vi] = THREE.MathUtils.clamp(w27, 0, 1);
              }
            }

            const b0 = Math.max(0, Math.min(21, Math.floor(vp)));
            const b1 = Math.min(21, b0 + 1);
            const frac = vp - Math.floor(vp);
            const wA = 1.0 - frac, wB = frac;
            binSumX[b0] += vTmp.x * wA; binSumY[b0] += vTmp.y * wA; binSumZ[b0] += vTmp.z * wA; binW[b0] += wA;
            binSumX[b1] += vTmp.x * wB; binSumY[b1] += vTmp.y * wB; binSumZ[b1] += vTmp.z * wB; binW[b1] += wB;
          }
          for (let b = 0; b < 22; b++) {
            if (binW[b] > 1e-4) ctrlPts.push(new THREE.Vector3(binSumX[b] / binW[b], binSumY[b] / binW[b], binSumZ[b] / binW[b]));
            else if (ctrlPts.length) ctrlPts.push(ctrlPts[ctrlPts.length - 1].clone());
          }
        }

        const curve = new THREE.CatmullRomCurve3(ctrlPts, false, 'centripetal', 0.5);

        // 3) Amostra a curva central em K=440 pontos com BISHOP PARALLEL TRANSPORT PURO (ZERO torção axial!)
        const K = 440;
        const cPos = new Array(K + 1);
        const cFwd = new Array(K + 1);
        const cUp = new Array(K + 1);
        const cRight = new Array(K + 1);
        const cArc = new Float32Array(K + 1);

        let accLen = 0;
        for (let k = 0; k <= K; k++) {
          const u = k / K;
          cPos[k] = curve.getPoint(u);
          if (k > 0) accLen += cPos[k].distanceTo(cPos[k - 1]);
          cArc[k] = accLen;
          cFwd[k] = curve.getTangent(u).negate().normalize();
        }

        if (isNewGlb) {
          cUp[0] = new THREE.Vector3(0, 1, 0).addScaledVector(cFwd[0], -cFwd[0].y).normalize();
          const stepQ = new THREE.Quaternion();
          for (let k = 1; k <= K; k++) {
            stepQ.setFromUnitVectors(cFwd[k - 1], cFwd[k]);
            cUp[k] = cUp[k - 1].clone().applyQuaternion(stepQ);
            cUp[k].addScaledVector(cFwd[k], -cUp[k].dot(cFwd[k])).normalize();
          }
        } else {
          for (let k = 0; k <= K; k++) {
            const upCand = new THREE.Vector3(0, 1, 0).addScaledVector(cFwd[k], -cFwd[k].y);
            if (upCand.lengthSq() < 0.04) {
              if (k > 0) upCand.copy(cUp[k - 1]).addScaledVector(cFwd[k], -cUp[k - 1].dot(cFwd[k]));
              else upCand.set(0, 1, 0);
            }
            cUp[k] = upCand.normalize();
          }
          for (let pass = 0; pass < 8; pass++) {
            for (let k = 1; k < K; k++) {
              cUp[k].multiplyScalar(0.6).addScaledVector(cUp[k - 1], 0.2).addScaledVector(cUp[k + 1], 0.2);
              cUp[k].addScaledVector(cFwd[k], -cUp[k].dot(cFwd[k])).normalize();
            }
          }
        }
        for (let k = 0; k <= K; k++) {
          cRight[k] = new THREE.Vector3().crossVectors(cUp[k], cFwd[k]).normalize();
        }

        const totalLen = Math.max(1.8, accLen);
        const headVpRef = isNewGlb ? 1.02 : 0.58;
        const kHead = Math.round((headVpRef / maxVp) * K);
        const headOrig = cPos[kHead];
        const headF = isNewGlb
          ? new THREE.Vector3(0, -0.07, 1.0).normalize()
          : (() => {
              const hf = new THREE.Vector3().subVectors(ctrlPts[0], ctrlPts[1]);
              hf.y *= 0.25;
              return hf.lengthSq() < 1e-5 ? cFwd[0].clone() : hf.normalize();
            })();
        const headU = new THREE.Vector3(0, 1, 0).addScaledVector(headF, -headF.y).normalize();
        const headR = new THREE.Vector3().crossVectors(headU, headF).normalize();
        const hArc = cArc[kHead];

        // 4) Desenrola todos os vértices para o cilindro reto (cabeça em z ~ 0..-hArc, cauda em z = -totalLen)
        const newGeo = origGeo.clone();
        const newPos = newGeo.attributes.position;
        const newSkinIdx = new THREE.Uint16BufferAttribute(new Uint16Array(vCount * 4), 4);
        const newSkinW = new THREE.Float32BufferAttribute(new Float32Array(vCount * 4), 4);

        const spineZ0 = -hArc;
        const spineSpan = Math.max(0.5, totalLen - hArc);
        const segLen = spineSpan / (NUM_SPINE - 1);

        const dVec = new THREE.Vector3();
        let tongueMoved = 0;
        const vpBlendStart = isNewGlb ? 0.88 : 0.55;
        const vpBlendEnd   = isNewGlb ? 1.78 : 1.35;

        for (let vi = 0; vi < vCount; vi++) {
          const vx = worldVerts[vi * 3];
          const vy = worldVerts[vi * 3 + 1];
          const vz = worldVerts[vi * 3 + 2];
          const vp = vParam[vi];

          dVec.set(vx - headOrig.x, vy - headOrig.y, vz - headOrig.z);
          const hx = dVec.dot(headR);
          const hy = dVec.dot(headU);
          const hzRel = dVec.dot(headF);
          const hz = -hArc + hzRel;

          // Na nova serpent_boss_v2.glb: separa geometricamente mandíbula inferior e língua bifurcada para animar!
          if (isNewGlb && vp < 1.35) {
            const jZ = THREE.MathUtils.smoothstep(hzRel, -0.015, 0.022);
            const jY = (1.0 - THREE.MathUtils.smoothstep(hy, -0.068, -0.038)) * THREE.MathUtils.smoothstep(hy, -0.22, -0.18);
            const jX = 1.0 - THREE.MathUtils.smoothstep(Math.abs(hx), 0.058, 0.095);
            const wJTotal = jZ * jY * jX;
            if (wJTotal > 0.04) {
              const tZ = THREE.MathUtils.smoothstep(hzRel, 0.065, 0.098);
              const tY = THREE.MathUtils.smoothstep(hy, -0.150, -0.118) * (1.0 - THREE.MathUtils.smoothstep(hy, -0.038, -0.018));
              const tX = 1.0 - THREE.MathUtils.smoothstep(Math.abs(hx), 0.038, 0.064);
              const tFrac = tZ * tY * tX;
              tongueWeightArr[vi] = wJTotal * tFrac;
              jawWeightArr[vi] = wJTotal * (1.0 - tFrac);
            }
          }

          let fx = hx, fy = hy, fz = hz;

          if (vp > vpBlendStart) {
            const kCenter = Math.round((vp / maxVp) * K);
            const kWin = vp < 3.5 ? 18 : 36;
            const kMin = Math.max(0, kCenter - kWin);
            const kMax = Math.min(K, kCenter + kWin);
            let bestK = kCenter, bestD2 = 1e9;
            for (let k = kMin; k <= kMax; k++) {
              const dx = vx - cPos[k].x, dy = vy - cPos[k].y, dz = vz - cPos[k].z;
              const d2 = dx * dx + dy * dy + dz * dz;
              if (d2 < bestD2) { bestD2 = d2; bestK = k; }
            }
            let subArc = cArc[bestK];
            const kA = Math.max(0, bestK - 1), kB = Math.min(K, bestK + 1);
            const segV = dVec.subVectors(cPos[kB], cPos[kA]);
            const segL2 = segV.lengthSq();
            const interpR = cRight[bestK];
            const interpU = cUp[bestK];
            let cx = cPos[bestK].x, cy = cPos[bestK].y, cz = cPos[bestK].z;
            if (segL2 > 1e-8) {
              const tSub = THREE.MathUtils.clamp(((vx - cPos[kA].x) * segV.x + (vy - cPos[kA].y) * segV.y + (vz - cPos[kA].z) * segV.z) / segL2, 0, 1);
              cx = cPos[kA].x + segV.x * tSub;
              cy = cPos[kA].y + segV.y * tSub;
              cz = cPos[kA].z + segV.z * tSub;
              subArc = cArc[kA] + (cArc[kB] - cArc[kA]) * tSub;
            }
            const relX = vx - cx, relY = vy - cy, relZ = vz - cz;
            const uBody = THREE.MathUtils.clamp((subArc - hArc) / spineSpan, 0, 1);
            const bulk = 1.0 + 0.22 * Math.sin(Math.pow(uBody, 0.78) * Math.PI);
            const tx = (relX * interpR.x + relY * interpR.y + relZ * interpR.z) * bulk;
            const ty = (relX * interpU.x + relY * interpU.y + relZ * interpU.z) * bulk;
            const tz = -subArc;

            const wBlend = THREE.MathUtils.smoothstep(vp, vpBlendStart, vpBlendEnd);
            fx = hx + (tx - hx) * wBlend;
            fy = hy + (ty - hy) * wBlend;
            fz = hz + (tz - hz) * wBlend;
          }

          newPos.setXYZ(vi, fx, fy, fz);

          const wTongue = tongueWeightArr[vi];
          const wJaw = jawWeightArr[vi];
          if (wTongue > 0.02) {
            tongueMoved++;
            const wSp0 = Math.max(0, 1.0 - wTongue - wJaw);
            newSkinIdx.setXYZW(vi, 31, 30, 0, 0);
            newSkinW.setXYZW(vi, wTongue, wJaw, wSp0, 0);
          } else if (wJaw > 0.05) {
            const wSp0 = Math.max(0, 1.0 - wJaw);
            newSkinIdx.setXYZW(vi, 30, 0, 1, 0);
            newSkinW.setXYZW(vi, wJaw, wSp0, 0, 0);
          } else {
            const sFloat = THREE.MathUtils.clamp((spineZ0 - fz) / segLen, 0, NUM_SPINE - 1);
            const i0 = Math.min(NUM_SPINE - 2, Math.floor(sFloat));
            const i1 = i0 + 1;
            const f1 = sFloat - i0;
            const iPrev = Math.max(0, i0 - 1);
            const wPrev = (1.0 - f1) * 0.18;
            const wMain0 = (1.0 - f1) * 0.82 + (i0 === 0 ? wPrev : 0);
            const wMain1 = f1;
            newSkinIdx.setXYZW(vi, i0, i1, iPrev, 0);
            newSkinW.setXYZW(vi, wMain0, wMain1, i0 === 0 ? 0 : wPrev, 0);
          }
        }

        newGeo.setAttribute('skinIndex', newSkinIdx);
        newGeo.setAttribute('skinWeight', newSkinW);
        newPos.needsUpdate = true;
        newGeo.computeVertexNormals();
        newGeo.computeBoundingSphere();
        this._serpentTongueVertCount = tongueMoved;

        const allBones = [];
        this.serpentChain = [];
        this.serpentSegLens = new Array(NUM_SPINE).fill(segLen);
        for (let i = 0; i < NUM_SPINE; i++) {
          const b = new THREE.Bone();
          b.name = 'voryx_spine_' + i;
          if (i === 0) {
            b.position.set(0, 0, spineZ0);
          } else {
            b.position.set(0, 0, -segLen);
            allBones[i - 1].add(b);
          }
          allBones.push(b);
          this.serpentChain.push(b);
        }

        const jawNewWorld = isNewGlb
          ? new THREE.Vector3(0.0, -0.058, spineZ0 - 0.008)
          : new THREE.Vector3(0.0, -0.045, 0.038);
        const jawBoneNew = new THREE.Bone();
        jawBoneNew.name = 'voryx_jaw';
        jawBoneNew.position.set(jawNewWorld.x, jawNewWorld.y, jawNewWorld.z - spineZ0);
        allBones[0].add(jawBoneNew);
        allBones.push(jawBoneNew); // idx 30

        const tongueNewWorld = isNewGlb
          ? new THREE.Vector3(0.0, -0.078, spineZ0 + 0.092)
          : new THREE.Vector3(0.0, -0.068, 0.062);
        const tongueBoneNew = new THREE.Bone();
        tongueBoneNew.name = 'voryx_tongue';
        tongueBoneNew.position.subVectors(tongueNewWorld, jawNewWorld);
        jawBoneNew.add(tongueBoneNew);
        allBones.push(tongueBoneNew); // idx 31

        const straightGroup = new THREE.Group();
        straightGroup.name = 'VoryxStraightRig';
        straightGroup.add(allBones[0]);
        const cleanMesh = new THREE.SkinnedMesh(newGeo, serpSkinnedMesh.material);
        cleanMesh.name = 'VoryxStraightMesh';
        cleanMesh.castShadow = false;
        cleanMesh.receiveShadow = false;
        cleanMesh.frustumCulled = false;
        cleanMesh.renderOrder = 1;
        straightGroup.add(cleanMesh);

        fbxObj.visible = false;
        this.serpentModelWrap.add(straightGroup);
        this.serpentModelWrap.updateMatrixWorld(true);

        const cleanSkel = new THREE.Skeleton(allBones);
        cleanMesh.bind(cleanSkel);
        this._serpentCleanMesh = cleanMesh;
        this._serpentTotalStraightLen = totalLen;
        this._isNewGlbSerpent = isNewGlb;

        this.serpentExtraBones = {
          snout: null,
          snoutTip: null,
          jaw: jawBoneNew,
          tongue: tongueBoneNew,
          crest: null,
          neckFinA: null,
          neckFinB: null,
        };
        [jawBoneNew, tongueBoneNew].forEach((b) => {
          b.userData._restQ = b.quaternion.clone();
          b.userData._restPos = b.position.clone();
          b.userData._restScale = b.scale.clone();
        });
      }

      const N = this.serpentChain.length;
      this.serpentBindOffQ = new Array(N);
      this._serpentWorldPosCache = new Array(N);
      this._serpentWorldQCache = new Array(N);
      this._serpentPrevWorldPos = new Array(N);
      for (let i = 0; i < N; i++) {
        this.serpentBindOffQ[i] = new THREE.Quaternion();
        this._serpentWorldPosCache[i] = new THREE.Vector3();
        this._serpentWorldQCache[i] = new THREE.Quaternion();
        this._serpentPrevWorldPos[i] = new THREE.Vector3();
      }

      this.serpentRootParent = this.serpentChain[0] ? this.serpentChain[0].parent : null;
      this.serpentModelWrap.scale.setScalar(this.serpentScale);
      this.serpentModelWrap.updateMatrixWorld(true);
    }

    // Pré-semeia uma curva 3D fluida passando mais perto do centro (sem dobras nem auto-cruzamento!)
    _seedSerpentPath(headPos, headYaw, heroY) {
      this.serpentPath = [];
      const step = 48.0;
      const count = 760; // ~36.480m de histórico contínuo para o Verme Abissal colossau (~26.900m)!
      const refY = (heroY !== undefined ? heroY : headPos.y);
      const R = 6200.0;
      const baseYaw = headYaw || 0;
      const fwdX = Math.sin(baseYaw), fwdZ = Math.cos(baseYaw);
      const leftX = -fwdZ, leftZ = fwdX;
      const cx = headPos.x + leftX * R;
      const cz = headPos.z + leftZ * R;
      const startAng = Math.atan2(headPos.z - cz, headPos.x - cx);

      const yPhase0 = Math.asin(THREE.MathUtils.clamp((headPos.y - refY) / 260.0, -0.92, 0.92));
      for (let i = 0; i < count; i++) {
        const dist = i * step;
        const dAng = dist / R;
        const ang = startAng - dAng;
        const slitherR = R + Math.sin(dist * 0.0048) * 95.0;
        const waveY = Math.sin(yPhase0 - dist * 0.0036) * 255.0;
        const px = cx + Math.cos(ang) * slitherR;
        const pz = cz + Math.sin(ang) * slitherR;
        const py = refY + waveY;
        this.serpentPath.push(new THREE.Vector3(px, py, pz));
      }
      const initT = this.serpentPath[0].clone().sub(this.serpentPath[1]).normalize();
      this.serpentHeadPos.copy(this.serpentPath[0]);
      this.serpentHeadYaw = Math.atan2(initT.x, initT.z);
      this.serpentHeadPitch = -Math.asin(THREE.MathUtils.clamp(initT.y, -0.56, 0.56));
      this.serpentYawVel = 0;
      this.serpentPitchVel = 0;
      this.serpentPathSeeded = true;
    }

    // Amostra posição exata na polilinha serpentPath a uma distância `arcDist` atrás da cabeça!
    _sampleSerpentPath(arcDist, outPos) {
      const path = this.serpentPath;
      if (!path.length) return outPos.copy(this.serpentHeadPos);
      let acc = 0;
      for (let i = 0; i < path.length - 1; i++) {
        const a = path[i];
        const b = path[i + 1];
        const seg = a.distanceTo(b);
        if (acc + seg >= arcDist && seg > 1e-4) {
          const f = (arcDist - acc) / seg;
          return outPos.lerpVectors(a, b, f);
        }
        acc += seg;
      }
      return outPos.copy(path[path.length - 1]);
    }

    // Follow-The-Leader 3D sobre o esqueleto 100% RETO (30 ossos) + ondulação viva de voo + boca/língua animadas!
    _applySerpentSpinePose(elapsed, heroPos, planetSpheres) {
      const chain = this.serpentChain;
      const N = chain.length;
      if (N < 4 || !this.serpentPath.length) return;

      const sc = this.serpentScale;
      for (let i = 0; i < N; i++) {
        if (this._serpentPrevWorldPos[i]) this._serpentPrevWorldPos[i].copy(this._serpentWorldPosCache[i]);
      }

      // 1) Calcula posições alvo mundiais P[0] (CABEÇA) até P[N-1] (CAUDA) + ondulação serpentina de voo!
      let arc = 0;
      this._serpentWorldPosCache[0].copy(this.serpentPath[0]);
      for (let i = 1; i < N; i++) {
        arc += this.serpentSegLens[i - 1] * sc;
        this._sampleSerpentPath(arc, this._serpentWorldPosCache[i]);
      }

      if (!this._serpentTansCache || this._serpentTansCache.length !== N) {
        this._serpentTansCache = Array.from({ length: N }, () => new THREE.Vector3());
        this._serpentUpsCache = Array.from({ length: N }, () => new THREE.Vector3());
        this._serpentStepQ = new THREE.Quaternion();
      }
      const tans = this._serpentTansCache;
      const ups = this._serpentUpsCache;

      // Ondulação serpentina modulável (0 = CORPO TODO RETO quando _wormStraightBlend=1, suave ao serpentear!)
      const walkDamp = this.playerOnBack ? 0.22 : 1.0;
      const straightBlend = this.cutsceneActive ? 0.35 : (this._wormStraightBlend !== undefined ? this._wormStraightBlend : 0.65);
      const waveMul = THREE.MathUtils.clamp((1.0 - straightBlend) * walkDamp, 0.0, 1.0);
      if (waveMul > 0.01) {
        for (let i = 1; i < N; i++) {
          const u = i / (N - 1);
          const prevP = this._serpentWorldPosCache[i - 1];
          const curP = this._serpentWorldPosCache[i];
          const dirTmp = tans[i].subVectors(prevP, curP);
          if (dirTmp.lengthSq() > 1e-4) {
            dirTmp.normalize();
            const latX = -dirTmp.z, latZ = dirTmp.x;
            const latLen = Math.hypot(latX, latZ);
            if (latLen > 1e-3) {
              const env = Math.sin(u * Math.PI * 0.92) * u;
              const sWave = Math.sin(elapsed * 1.45 - u * 7.8) * 125.0 * env * waveMul;
              const vWave = Math.cos(elapsed * 1.15 - u * 6.0) * 52.0 * env * waveMul;
              curP.x += (latX / latLen) * sWave;
              curP.z += (latZ / latLen) * sWave;
              curP.y += vWave;
            }
          }
        }
      }
      // Solver anti-autocolisão nos segmentos não-adjacentes: impede que o corpo se atravesse em curvas fechadas!
      const clearDist = 1950.0;
      const minClearSq = clearDist * clearDist;
      for (let i = 0; i < N - 7; i++) {
        const pi = this._serpentWorldPosCache[i];
        for (let j = i + 7; j < N; j++) {
          const pj = this._serpentWorldPosCache[j];
          const dx = pj.x - pi.x, dy = pj.y - pi.y, dz = pj.z - pi.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < minClearSq && d2 > 1e-2) {
            const d = Math.sqrt(d2);
            const push = (clearDist - d) * 0.55;
            const nx = dx / d, ny = dy / d, nz = dz / d;
            pj.x += nx * push; pj.y += ny * push; pj.z += nz * push;
          }
        }
      }
      // Garante que NENHUM segmento do corpo (cabeça à cauda) penetre dentro de Júpiter ou Planeta/Lua!
      if (planetSpheres && planetSpheres.length) {
        for (let passP = 0; passP < 2; passP++) {
          for (let ps = 0; ps < planetSpheres.length; ps++) {
            const sp = planetSpheres[ps];
            const pc = sp.c, pr = sp.r, pr2 = pr * pr;
            for (let i = 0; i < N; i++) {
              const p = this._serpentWorldPosCache[i];
              const dx = p.x - pc.x, dy = p.y - pc.y, dz = p.z - pc.z;
              const d2 = dx * dx + dy * dy + dz * dz;
              if (d2 < pr2 && d2 > 1e-2) {
                const d = Math.sqrt(d2);
                const inv = pr / d;
                p.set(pc.x + dx * inv, pc.y + dy * inv, pc.z + dz * inv);
              }
            }
          }
          // Re-impõe comprimento exato de cada segmento mantendo zero atravessamento nos planetas!
          for (let i = 1; i < N; i++) {
            const targetLen = this.serpentSegLens[i - 1] * sc;
            const dV = this._tmpV1.subVectors(this._serpentWorldPosCache[i], this._serpentWorldPosCache[i - 1]);
            const dL = dV.length();
            if (dL > 1e-4) {
              this._serpentWorldPosCache[i].copy(this._serpentWorldPosCache[i - 1]).addScaledVector(dV, targetLen / dL);
            }
          }
        }
        // Passada final estrita na esfera caso o ajuste de comprimento puxe um segmento para dentro
        for (let ps = 0; ps < planetSpheres.length; ps++) {
          const sp = planetSpheres[ps];
          const pc = sp.c, pr = sp.r, pr2 = pr * pr;
          for (let i = 0; i < N; i++) {
            const p = this._serpentWorldPosCache[i];
            const dx = p.x - pc.x, dy = p.y - pc.y, dz = p.z - pc.z;
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 < pr2 && d2 > 1e-2) {
              const d = Math.sqrt(d2);
              const inv = pr / d;
              p.set(pc.x + dx * inv, pc.y + dy * inv, pc.z + dz * inv);
            }
          }
        }
      }
      // Re-impõe comprimento exato de cada segmento para nunca esticar nem comprimir a malha!
      for (let i = 1; i < N; i++) {
        const targetLen = this.serpentSegLens[i - 1] * sc;
        const dV = this._tmpV1.subVectors(this._serpentWorldPosCache[i], this._serpentWorldPosCache[i - 1]);
        const dL = dV.length();
        if (dL > 1e-4) {
          this._serpentWorldPosCache[i].copy(this._serpentWorldPosCache[i - 1]).addScaledVector(dV, targetLen / dL);
        }
      }

      // 2) Tangentes mundiais T[i] apontando para FRENTE (de i -> i-1) e Parallel Transport estabilizado por +Y
      for (let i = 1; i < N; i++) {
        const tV = tans[i].subVectors(this._serpentWorldPosCache[i - 1], this._serpentWorldPosCache[i]);
        if (tV.lengthSq() < 1e-5) tV.set(0, 0, 1);
        else tV.normalize();
      }
      tans[0].copy(tans[1]);

      const headRoll = (Math.sin(elapsed * 0.88) * 0.11 - (this.serpentYawVel || 0) * 0.48) * walkDamp;
      const up0 = ups[0].set(Math.sin(headRoll) * 0.24, 1.0, 0).normalize();
      up0.addScaledVector(tans[0], -up0.dot(tans[0]));
      if (up0.lengthSq() < 1e-4) up0.set(0, 1, 0);
      up0.normalize();
      this.serpentHeadDir.copy(tans[0]);
      this.serpentHeadUp.copy(up0);

      for (let i = 1; i < N; i++) {
        this._serpentStepQ.setFromUnitVectors(tans[i - 1], tans[i]);
        const u = ups[i].copy(ups[i - 1]).applyQuaternion(this._serpentStepQ);
        // Gravidade dorsal suave: mantém os espinhos sempre apontando pro céu sem torcer o cilindro!
        u.y += 0.14;
        u.addScaledVector(tans[i], -u.dot(tans[i]));
        if (u.lengthSq() < 1e-4) u.set(0, 1, 0);
        u.normalize();
      }

      // ROTAÇÃO HELICOIDAL / GIRO AXIAL FLUIDO DO CORPO INTEIRO ("as vezes girando" + banking leve nas curvas!)
      const freeSpin = this.playerOnBack ? 0.0 : (this._wormRollAngle || 0.0);
      const spinBody = this.cutsceneActive ? (this.cutsceneBodySpin || 0) : freeSpin;
      if (Math.abs(spinBody) > 0.002) {
        const lagDir = Math.sign(this._wormRollSpeed || spinBody || 1);
        for (let i = 0; i < N; i++) {
          const uSp = i / (N - 1);
          const twistAng = spinBody - uSp * 0.85 * lagDir;
          ups[i].applyAxisAngle(tans[i], twistAng).normalize();
        }
        this.serpentHeadUp.copy(ups[0]);
      } else if (!this.playerOnBack) {
        const bankRoll = -(this.serpentYawVel || 0) * 0.85;
        if (Math.abs(bankRoll) > 0.005) {
          for (let i = 0; i < N; i++) {
            const uSp = i / (N - 1);
            ups[i].applyAxisAngle(tans[i], bankRoll * Math.sin(uSp * Math.PI * 0.9 + 0.15)).normalize();
          }
          this.serpentHeadUp.copy(ups[0]);
        }
      }

      // 3) Virada natural da cabeça e pescoço (distribuída suavemente nos primeiros 6 ossos)
      let lookYawTgt = THREE.MathUtils.clamp((this.serpentYawVel || 0) * 0.95 + Math.sin(elapsed * 0.58) * 0.14, -0.36, 0.36);
      let lookPitchTgt = THREE.MathUtils.clamp(-(this.serpentPitchVel || 0) * 0.72 + Math.cos(elapsed * 0.44) * 0.07, -0.22, 0.22);
      let nearHeadBoost = 0.0;
      if (heroPos && (!this.cutsceneActive || this.cutsceneTime < this.cutsceneDur * 0.58)) {
        const toH = this._tmpV2.subVectors(heroPos, this._serpentWorldPosCache[0]);
        const dH = toH.length();
        if (dH > 20 && dH < 820) {
          nearHeadBoost = THREE.MathUtils.clamp((820 - dH) / 520, 0, 1);
          toH.divideScalar(dH);
          const hRight = this._tmpRight.crossVectors(up0, tans[0]).normalize();
          const fwdDot = toH.dot(tans[0]);
          if (fwdDot > -0.35) {
            const sideDot = toH.dot(hRight);
            const upDot = toH.dot(up0);
            const wLook = this.cutsceneActive ? 0.65 : (nearHeadBoost * 0.52);
            lookYawTgt = THREE.MathUtils.lerp(lookYawTgt, THREE.MathUtils.clamp(sideDot * 0.52, -0.28, 0.28), wLook);
            lookPitchTgt = THREE.MathUtils.lerp(lookPitchTgt, THREE.MathUtils.clamp(-upDot * 0.28, -0.18, 0.18), wLook);
          }
        }
      }
      this.serpentHeadLookYaw = THREE.MathUtils.lerp(this.serpentHeadLookYaw || 0, lookYawTgt, 0.08);
      this.serpentHeadLookPitch = THREE.MathUtils.lerp(this.serpentHeadLookPitch || 0, lookPitchTgt, 0.08);

      for (let i = 0; i < N; i++) {
        this._makeFrameQuat(tans[i], ups[i], this._tmpQ);
        if (i < 6) {
          const wH = (6 - i) / 6.0;
          const qLookY = this._tmpQW.setFromAxisAngle(ups[i], this.serpentHeadLookYaw * wH);
          const rightAx = this._tmpRight.crossVectors(ups[i], tans[i]).normalize();
          const qLookP = this._tmpQL.setFromAxisAngle(rightAx, this.serpentHeadLookPitch * wH);
          this._tmpQ.premultiply(qLookP).premultiply(qLookY);
        }
        this._serpentWorldQCache[i].copy(this._tmpQ).multiply(this.serpentBindOffQ[i]);
      }

      // 4) Converte mundo -> espaço local hierárquico (voryx_spine_0 -> voryx_spine_29)
      this.serpentRoot.position.set(0, 0, 0);
      this.serpentRoot.rotation.set(0, 0, 0);
      this.serpentModelWrap.position.set(0, 0, 0);
      this.serpentModelWrap.rotation.set(0, 0, 0);
      this.serpentModelWrap.scale.setScalar(sc);
      this.serpentRoot.updateMatrixWorld(true);

      const parentInvM = this._tmpParentInvM;
      const parentWQ = this._tmpParentWQ;
      if (this.serpentRootParent) {
        this.serpentRootParent.updateMatrixWorld(true);
        parentInvM.copy(this.serpentRootParent.matrixWorld).invert();
        this.serpentRootParent.getWorldQuaternion(parentWQ);
      } else {
        parentInvM.makeScale(1 / sc, 1 / sc, 1 / sc);
        parentWQ.identity();
      }
      const invParentWQ = this._tmpInvParentWQ.copy(parentWQ).invert();

      chain[0].position.copy(this._serpentWorldPosCache[0]).applyMatrix4(parentInvM);
      chain[0].quaternion.copy(invParentWQ).multiply(this._serpentWorldQCache[0]);

      const invScale = 1.0 / sc;
      for (let i = 1; i < N; i++) {
        const invPrevQ = this._tmpQPI.copy(this._serpentWorldQCache[i - 1]).invert();
        this._tmpV1.subVectors(this._serpentWorldPosCache[i], this._serpentWorldPosCache[i - 1]).multiplyScalar(invScale);
        this._tmpV1.applyQuaternion(invPrevQ);
        chain[i].position.copy(this._tmpV1);
        chain[i].quaternion.copy(invPrevQ).multiply(this._serpentWorldQCache[i]);
      }
      this.serpentRoot.updateMatrixWorld(true);

      // 5) BOCA & DENTES FECHANDO/ABRINDO + BICO DA CAUDA ABRINDO/FECHANDO + ESPINHOS NO SHADER!
      const cyc = (elapsed % 6.4) / 6.4;
      let mouthBite = 0.0;
      if (this.cutsceneActive) {
        const cu = this.cutsceneTime;
        // Cutscene: boca escancara (0.12), depois morde forte fechando os dentes (0.94), depois ruge aberta!
        const chomp1 = THREE.MathUtils.smoothstep(cu, 6.2, 7.0) * (1.0 - THREE.MathUtils.smoothstep(cu, 7.8, 8.7));
        const idlePulse = 0.10 + 0.08 * Math.sin(elapsed * 2.2);
        mouthBite = THREE.MathUtils.clamp(Math.max(idlePulse, chomp1 * 0.94), 0.0, 0.96);
      } else {
        if (cyc >= 0.36 && cyc < 0.48) {
          mouthBite = THREE.MathUtils.smootherstep(cyc, 0.36, 0.48) * 0.94;
        } else if (cyc >= 0.48 && cyc < 0.58) {
          mouthBite = 0.94;
        } else if (cyc >= 0.58 && cyc < 0.72) {
          mouthBite = (1.0 - THREE.MathUtils.smootherstep(cyc, 0.58, 0.72)) * 0.94;
        } else {
          // Respiração contínua das mandíbulas & dentes mesmo quando aberta!
          mouthBite = 0.14 + 0.12 * Math.sin(elapsed * 2.4);
        }
        if (nearHeadBoost > 0.05) {
          const snapFast = 0.5 + 0.5 * Math.sin(elapsed * 4.5);
          mouthBite = THREE.MathUtils.clamp(mouthBite + nearHeadBoost * snapFast * 0.35, 0.0, 0.96);
        }
      }
      const mouthOpen = THREE.MathUtils.clamp(1.0 - mouthBite, 0.04, 1.0);
      this.serpentMouthOpen = mouthOpen;
      this.serpentJawClose = mouthBite;
      this.shaderUniforms.uWormMouthBite.value = mouthBite;

      // Bico/garra da cauda abrindo e fechando continuamente como mandíbula predatória!
      const tailCyc = ((elapsed + 1.35) % 4.6) / 4.6;
      let tailClose = 0.0;
      if (tailCyc >= 0.32 && tailCyc < 0.48) {
        tailClose = THREE.MathUtils.smootherstep(tailCyc, 0.32, 0.48);
      } else if (tailCyc >= 0.48 && tailCyc < 0.62) {
        tailClose = 0.96;
      } else if (tailCyc >= 0.62 && tailCyc < 0.80) {
        tailClose = (1.0 - THREE.MathUtils.smootherstep(tailCyc, 0.62, 0.80)) * 0.96;
      } else {
        tailClose = 0.12 + 0.10 * Math.sin(elapsed * 3.1);
      }
      const clampedTailClose = THREE.MathUtils.clamp(tailClose, 0.0, 1.0);
      this.shaderUniforms.uWormTailClose.value = clampedTailClose;
      // Quando o bico da cauda fecha forte (>0.78), dispara leve tremor sísmico/espacial proporcional à distância!
      if ((this._prevTailClose || 0) <= 0.78 && clampedTailClose > 0.78 && !this.cutsceneActive) {
        this.tailSnapPulse = 1.0;
        const tailP = this._serpentWorldPosCache[N - 1] || this.serpentHeadPos;
        const distTail = heroPos ? tailP.distanceTo(heroPos) : 8000;
        if (this._playSerpentRoar && distTail < 14000) {
          this._playSerpentRoar(Math.min(1800, distTail * 0.14 + 360), 0, 0.34);
        }
      }
      this._prevTailClose = clampedTailClose;

      let tongueOut = 0.0;
      if (this.cutsceneActive) {
        tongueOut = THREE.MathUtils.smoothstep(this.cutsceneTime, 4.4, 5.8) * (1.0 - THREE.MathUtils.smoothstep(this.cutsceneTime, 7.6, 9.6));
      } else {
        tongueOut = mouthOpen * 0.85;
      }
      this.serpentTongueOut = tongueOut;
      this.breathWave = mouthOpen;

      // No bind pose reto (+Z frente, +Y cima): jawAxisW = cross(fwd, up) = -right -> -0.49 rad abre a mandíbula pra baixo, 0.0 fecha perfeitamente!
      const hFwdW = this._tmpFwd.copy(tans[0]).applyAxisAngle(up0, this.serpentHeadLookYaw).normalize();
      const jawAxisW = this._tmpRight.crossVectors(hFwdW, up0).normalize();

      const ex = this.serpentExtraBones;
      if (ex && ex.jaw && ex.jaw.userData._restQ) {
        ex.jaw.quaternion.copy(ex.jaw.userData._restQ);
        const jawAngle = this._isPreStraightenedGlb
          ? THREE.MathUtils.lerp(0.0, -0.49, mouthOpen)
          : THREE.MathUtils.lerp(0.34, -0.14, mouthOpen);
        this._rotateBoneWorldAxis(ex.jaw, jawAxisW, jawAngle);
      }
      if (ex && ex.tongue && ex.tongue.userData._restQ) {
        ex.tongue.quaternion.copy(ex.tongue.userData._restQ);
        if (ex.tongue.userData._restPos) ex.tongue.position.copy(ex.tongue.userData._restPos);
        const tSc = THREE.MathUtils.lerp(0.10, 1.0, tongueOut);
        ex.tongue.scale.set(tSc, tSc, tSc);
        if (tongueOut > 0.04) {
          const flick = Math.sin(elapsed * 16.0) * 0.18 * tongueOut;
          this._rotateBoneWorldAxis(ex.tongue, up0, flick);
          this._rotateBoneWorldAxis(ex.tongue, jawAxisW, Math.cos(elapsed * 10.0) * 0.10 * tongueOut);
        }
      }
      this.serpentRoot.updateMatrixWorld(true);
    }

    // =========================================================================
    // SETUP 2: TUBARÃO BOCA FECHADA (krazoth_closed.fbx — 36 OSSOS REAIS!)
    // =========================================================================
    _setupSharkModel(fbxObj) {
      this.modelWrap = new THREE.Group();
      this.modelWrap.name = 'KrazothSharkWrap';
      // Cabeça do FBX aponta em -Z -> gira PI para apontar em +Z local!
      this.modelWrap.rotation.y = Math.PI;
      this.modelWrap.scale.setScalar(this.scale);
      fbxObj.position.set(0, -0.22, 0);
      this.modelWrap.add(fbxObj);
      this.sharkRoot.add(this.modelWrap);

      const byName = {};
      fbxObj.traverse((c) => {
        if (c.isBone || c.name) byName[c.name] = c;
        if (c.isMesh) {
          c.castShadow = false;
          c.receiveShadow = false;
          c.frustumCulled = false;
          c.renderOrder = 1;
          if (Array.isArray(c.material)) c.material.forEach((m) => this._enhanceSharkMaterial(m));
          else this._enhanceSharkMaterial(c.material);
        }
      });

      // Mapeamento dos 36 ossos reais de krazoth_closed.fbx (boca já fechada nativamente!)
      this.rig = {
        root:    byName['tripoRoot'],
        neck:    byName['tripoSpine_0'],
        neck2:   byName['bone_13'],
        neck3:   byName['bone_20'],
        head0:   byName['tripoHead_0'],
        snout:   byName['tripoHead_1'] || byName['tripoHead_0'],
        jaw:     byName['bone_23'] || byName['bone_27'], // queixo já fechado!
        gill0:   byName['bone_24'],
        gill1:   byName['bone_25'],
        spine0:  byName['bone_1'] || byName['tripoRoot'],
        spine1:  byName['bone_2'],
        spine2:  byName['bone_3'],
        spine3:  byName['bone_4'],
        tail0:   byName['tripoTail_0'],
        tailLow: byName['tripoTail_1'] || byName['bone_10'],
        // Barbatanas peitorais (esquerda e direita)
        finL0:   byName['bone_17'],
        finL1:   byName['bone_18'],
        finL2:   byName['bone_19'],
        finR0:   byName['bone_14'],
        finR1:   byName['bone_15'],
        finR2:   byName['bone_16'],
        // Barbatana dorsal principal e secundária
        dorsal0: byName['bone_28'],
        dorsal1: byName['bone_29'],
        dorsal2: byName['bone_30'],
        dors2a:  byName['bone_7'],
        dors2b:  byName['bone_8'],
        // Barbatanas pélvicas
        pelvL0:  byName['bone_34'],
        pelvR0:  byName['bone_35'],
        pelvL1:  byName['bone_11'],
        pelvR1:  byName['bone_10'],
      };

      this.procBones = Object.values(this.rig).filter((b) => b && b.isBone);
      for (let i = 0; i < this.procBones.length; i++) {
        this.procBones[i].userData._restQ = this.procBones[i].quaternion.clone();
        this.procBones[i].userData._restPos = this.procBones[i].position.clone();
      }
      this.sharkRoot.updateMatrixWorld(true);
    }

    // Compatibilidade com testes que chamam _setupModel diretamente
    _setupModel(fbxObj) {
      if (fbxObj && fbxObj.getObjectByName && (fbxObj.getObjectByName('bone_21') || fbxObj.getObjectByName('tripoTail_10'))) {
        this._setupSerpentModel(fbxObj);
        this.serpentLoaded = true;
        if (this.activeBossType === 'serpent') this.loaded = true;
      } else {
        this._setupSharkModel(fbxObj);
        this.sharkLoaded = true;
        if (this.activeBossType === 'shark') this.loaded = true;
      }
    }

    _initWakeTrailsAndClouds() {
      // 4 Rastros energéticos VERMELHOS FLUORESCENTES (AdditiveBlending + edge fade suave -> ZERO quadrado!)
      const makeWakeMat = (isTail) => new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        fog: false,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uFlash: this.shaderUniforms.uFlash,
          uIsTail: { value: isTail ? 1.0 : 0.0 },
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
          'uniform float uFlash;',
          'uniform float uIsTail;',
          'varying vec2 vUv;',
          'float kH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float kN(vec2 p){',
          '  vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f);',
          '  return mix(mix(kH(i),kH(i+vec2(1,0)),u.x), mix(kH(i+vec2(0,1)),kH(i+vec2(1,1)),u.x), u.y);',
          '}',
          'float kFbm(vec2 p){',
          '  float v=0.0, a=0.52;',
          '  for(int i=0;i<3;i++){ v+=a*kN(p); p=p*2.1+vec2(2.3,7.1); a*=0.5; }',
          '  return v;',
          '}',
          'void main() {',
          '  if (uOpacity < 0.01) discard;',
          '  float swirl = sin(vUv.y * 10.0 - uTime * 4.8) * 0.28 * smoothstep(0.0, 0.75, vUv.y);',
          '  float n1 = kFbm(vec2(vUv.x * 3.4 + swirl, vUv.y * 7.2 - uTime * 4.2));',
          '  float n2 = kN(vec2(vUv.x * 9.5 + n1 * 2.0, vUv.y * 18.0 - uTime * 8.4));',
          '  float edgeX = pow(max(sin(vUv.x * 3.14159265), 0.0), 2.15);',
          '  float head = smoothstep(0.02, 0.24, vUv.y);',
          '  float tail = pow(max(1.0 - vUv.y, 0.0001), 1.65);',
          '  float ribbons = smoothstep(0.30, 0.86, n1 * 0.52 + n2 * 0.56) * edgeX;',
          '  float coreLine = pow(max(sin(vUv.x * 3.14159265), 0.0), 4.2) * (0.42 + 0.58 * n2);',
          '  vec3 deepCrimson = vec3(1.18, 0.06, 0.025);',
          '  vec3 neonRed     = vec3(2.35, 0.20, 0.06) + vec3(0.42, 0.20, 0.10) * uFlash;',
          '  vec3 emberCore   = vec3(2.70, 0.55, 0.16);',
          '  vec3 col = mix(deepCrimson, neonRed, clamp(ribbons * 0.85 + n2 * 0.35, 0.0, 1.0));',
          '  col = mix(col, emberCore, coreLine * 0.44 * (1.0 - vUv.y * 0.6));',
          '  float intensity = clamp((ribbons * 0.56 + coreLine * 0.30) * head * tail * uOpacity * mix(0.68, 1.0, uIsTail), 0.0, 0.72);',
          '  if (intensity < 0.008) discard;',
          '  gl_FragColor = vec4(col * intensity, intensity);',
          '}',
        ].join('\n'),
      });

      this.wakeTrails = [];
      const segs = 32;
      const specs = [
        { key: 'tail0',   serpIdx: 29, w0: 5.5, w1: 28.0, isTail: true,  sideAxis: 'right' },
        { key: 'dorsal2', serpIdx: 8,  w0: 3.2, w1: 16.0, isTail: true,  sideAxis: 'right' },
        { key: 'finL2',   serpIdx: 16, w0: 3.0, w1: 15.0, isTail: false, sideAxis: 'right' },
        { key: 'finR2',   serpIdx: 23, w0: 3.0, w1: 15.0, isTail: false, sideAxis: 'right' },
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
        const mat = makeWakeMat(sp.isTail);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false;
        mesh.visible = false;
        mesh.renderOrder = 4;
        this.scene.add(mesh);
        const pts = [];
        for (let i = 0; i <= segs; i++) pts.push({ pos: new THREE.Vector3(), side: new THREE.Vector3(0, 1, 0) });
        this.wakeTrails.push({ ...sp, segs, geo, mat, mesh, pts, init: false, opacity: 0 });
      }

      // === 12 RASTROS AERODINÂMICOS DE VENTO AVERMELHADO SAINDO DAS PONTAS DOS ESPINHOS DORSAIS DA SERPENTE! ===
      // (Substitui as antigas fitas verticais brancas largas -> zero pilar branco na tela!)
      const spineWindMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        fog: false,
        uniforms: {
          uTime: this.shaderUniforms.uTime,
          uOpacity: { value: 0 },
          uFlash: this.shaderUniforms.uFlash,
          uSubCloud: this.shaderUniforms.uSubCloudDark,
        },
        vertexShader: [
          'varying vec2 vUv;',
          'varying float vCamDist;',
          'void main() {',
          '  vUv = uv;',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  vCamDist = length(wp.xyz - cameraPosition);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform float uOpacity;',
          'uniform float uFlash;',
          'uniform float uSubCloud;',
          'varying vec2 vUv;',
          'varying float vCamDist;',
          'float wH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float wN(vec2 p){',
          '  vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f);',
          '  return mix(mix(wH(i),wH(i+vec2(1,0)),u.x), mix(wH(i+vec2(0,1)),wH(i+vec2(1,1)),u.x), u.y);',
          '}',
          'void main() {',
          '  if (uOpacity < 0.01) discard;',
          '  float nearFade = smoothstep(5.0, 26.0, vCamDist);',
          '  if (nearFade < 0.01) discard;',
          '  float swirl = sin(vUv.y * 14.0 - uTime * 7.5) * 0.18 * vUv.y;',
          '  float n1 = wN(vec2(vUv.x * 4.5 + swirl, vUv.y * 10.0 - uTime * 6.8));',
          '  float n2 = wN(vec2(vUv.x * 11.0 + n1 * 1.8, vUv.y * 22.0 - uTime * 12.5));',
          '  float edgeX = pow(max(sin(vUv.x * 3.14159265), 0.0), 2.3);',
          '  float headF = smoothstep(0.0, 0.12, vUv.y);',
          '  float tailF = pow(max(1.0 - vUv.y, 0.0001), 1.55);',
          '  float wisp = smoothstep(0.28, 0.86, n1 * 0.55 + n2 * 0.52) * edgeX;',
          '  float core = pow(max(sin(vUv.x * 3.14159265), 0.0), 5.5) * (0.45 + 0.55 * n2);',
          '  vec3 darkGoldWind = vec3(0.45, 0.28, 0.06);',
          '  vec3 amberGust = vec3(1.15, 0.88, 0.28) + vec3(0.28, 0.18, 0.08) * uFlash;',
          '  vec3 col = mix(darkGoldWind, amberGust, clamp(wisp * 0.78 + core * 0.45, 0.0, 1.0));',
          '  col *= mix(1.0, 1.32, uSubCloud);',
          '  float alpha = clamp((wisp * 0.36 + core * 0.24) * headF * tailF * nearFade * uOpacity, 0.0, 0.46);',
          '  if (alpha < 0.006) discard;',
          '  gl_FragColor = vec4(col * alpha, alpha);',
          '}',
        ].join('\n'),
      });
      this.serpentWindMat = spineWindMat;
      this.serpentSpineTrails = [];
      const spIndices = [4, 8, 12, 16, 19, 21, 23, 25, 27, 29, 31, 33];
      const sSegs = 24;
      for (let r = 0; r < spIndices.length; r++) {
        const posArr = new Float32Array((sSegs + 1) * 2 * 3);
        const uvArr = new Float32Array((sSegs + 1) * 2 * 2);
        const idx = [];
        for (let i = 0; i <= sSegs; i++) {
          const v = i / sSegs;
          uvArr[i * 4] = 0; uvArr[i * 4 + 1] = v;
          uvArr[i * 4 + 2] = 1; uvArr[i * 4 + 3] = v;
          if (i < sSegs) {
            const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
            idx.push(a, b, c, b, d, c);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
        geo.setIndex(idx);
        const mesh = new THREE.Mesh(geo, spineWindMat);
        mesh.frustumCulled = false;
        mesh.visible = false;
        mesh.renderOrder = 5;
        this.scene.add(mesh);
        const pts = [];
        for (let i = 0; i <= sSegs; i++) pts.push({ pos: new THREE.Vector3(), side: new THREE.Vector3(1, 0, 0) });
        const uIdx = spIndices[r] / 29;
        const tipScale = 0.52 + 0.56 * Math.sin(Math.pow(uIdx, 0.80) * Math.PI * 0.90 + 0.14);
        this.serpentSpineTrails.push({
          serpIdx: spIndices[r],
          tipOffset: 98.0 * tipScale,
          w0: 1.8,
          w1: 12.5 * tipScale,
          segs: sSegs,
          geo,
          mesh,
          pts,
          init: false,
        });
      }

      // === 16 LÂMINAS DE BORRÃO DE MOVIMENTO (MOTION BLUR) & DISTORÇÃO DO AR NOS ESPINHOS DA SERPENTE! ===
      const spineBlurDistortMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        fog: false,
        uniforms: {
          uTime: this.shaderUniforms.uTime,
          uOpacity: { value: 0 },
          uFlash: this.shaderUniforms.uFlash,
          uSubCloud: this.shaderUniforms.uSubCloudDark,
        },
        vertexShader: [
          'varying vec2 vUv;',
          'varying float vCamDist;',
          'void main() {',
          '  vUv = uv;',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  vCamDist = length(wp.xyz - cameraPosition);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform float uOpacity;',
          'uniform float uFlash;',
          'uniform float uSubCloud;',
          'varying vec2 vUv;',
          'varying float vCamDist;',
          'float bH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float bN(vec2 p){',
          '  vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f);',
          '  return mix(mix(bH(i),bH(i+vec2(1,0)),u.x), mix(bH(i+vec2(0,1)),bH(i+vec2(1,1)),u.x), u.y);',
          '}',
          'void main() {',
          '  if (uOpacity < 0.01) discard;',
          '  float nearFade = smoothstep(7.0, 32.0, vCamDist);',
          '  if (nearFade < 0.01) discard;',
          '  // vUv.x = da base (0) ate a ponta do espinho (1); vUv.y = do espinho (0) para tras no borrao (1)',
          '  float streakN = bN(vec2(vUv.x * 16.0, vUv.y * 5.5 - uTime * 11.0));',
          '  float airWave = sin(vUv.y * 26.0 - uTime * 18.0 + vUv.x * 6.0) * 0.5 + 0.5;',
          '  float tipMask = smoothstep(0.04, 0.32, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));',
          '  float trailFade = smoothstep(0.0, 0.10, vUv.y) * pow(max(1.0 - vUv.y, 0.0), 1.65);',
          '  // 1) Borrao fantasma e estrias aerodinamicas do movimento das partes traseiras e espinhos!',
          '  float ghostBlur = (0.58 + 0.42 * streakN * (0.75 + 0.25 * airWave)) * tipMask * trailFade;',
          '  // 2) Franjas de distorcao e ondulacao optica do vento sendo rasgado atras do corpo!',
          '  float airRipple = pow(bN(vec2(vUv.x * 9.0 + sin(vUv.y * 12.0 - uTime * 9.0) * 0.45, vUv.y * 8.0 - uTime * 14.0)), 1.6);',
          '  float shockLine = pow(sin(vUv.y * 28.0 - uTime * 20.0 + vUv.x * 7.0) * 0.5 + 0.5, 3.6) * smoothstep(0.25, 0.95, vUv.x) * trailFade;',
          '  vec3 blurDark = vec3(0.032, 0.022, 0.014);',
          '  vec3 airShear = mix(vec3(0.46, 0.28, 0.12), vec3(0.92, 0.72, 0.24), smoothstep(0.45, 1.0, vUv.x));',
          '  airShear += vec3(0.35, 0.22, 0.12) * uFlash;',
          '  vec3 col = mix(blurDark, airShear, clamp(shockLine * 0.75 + airRipple * 0.35 + (1.0 - vUv.y) * 0.22, 0.0, 1.0));',
          '  col *= mix(1.0, 0.58, uSubCloud);',
          '  float alpha = clamp((ghostBlur * 0.48 + shockLine * 0.32 + airRipple * 0.18) * nearFade * uOpacity, 0.0, 0.58);',
          '  if (alpha < 0.006) discard;',
          '  gl_FragColor = vec4(col, alpha);',
          '}',
        ].join('\n'),
      });
      this.serpentSpineBlurMat = spineBlurDistortMat;
      this.serpentSpineBlurBlades = [];
      // Mais concentrado da metade ate a cauda (efeito de borrao e distorcao de vento nas partes de tras!)
      const blurSpineIdx = [4, 7, 10, 13, 15, 17, 19, 21, 22, 24, 25, 27, 28, 29, 30, 31, 32, 33];
      const bCols = 4, bRows = 6;
      for (let b = 0; b < blurSpineIdx.length; b++) {
        const posArr = new Float32Array((bCols + 1) * (bRows + 1) * 3);
        const uvArr = new Float32Array((bCols + 1) * (bRows + 1) * 2);
        const idx = [];
        for (let r = 0; r <= bRows; r++) {
          for (let c = 0; c <= bCols; c++) {
            const vi = r * (bCols + 1) + c;
            uvArr[vi * 2] = c / bCols;
            uvArr[vi * 2 + 1] = r / bRows;
            if (r < bRows && c < bCols) {
              const a = vi, d = vi + 1, e = vi + (bCols + 1), f = e + 1;
              idx.push(a, d, e, d, f, e);
            }
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
        geo.setIndex(idx);
        const mesh = new THREE.Mesh(geo, spineBlurDistortMat);
        mesh.frustumCulled = false;
        mesh.visible = false;
        mesh.renderOrder = 4;
        this.scene.add(mesh);
        const uIdx = blurSpineIdx[b] / 29;
        const scTip = 0.52 + 0.56 * Math.sin(Math.pow(uIdx, 0.80) * Math.PI * 0.90 + 0.14);
        const hist = [];
        for (let r = 0; r <= bRows; r++) {
          hist.push({ base: new THREE.Vector3(), tip: new THREE.Vector3() });
        }
        this.serpentSpineBlurBlades.push({
          serpIdx: blurSpineIdx[b],
          baseOff: 42.0 * scTip,
          tipOff: 106.0 * scTip,
          cols: bCols,
          rows: bRows,
          geo,
          mesh,
          hist,
          init: false,
        });
      }

      const makeOrganicGasTex = (mode) => {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, 128, 128);
          const blobs = [
            { x: 64, y: 64, r: 58 },
            { x: 48, y: 54, r: 36 },
            { x: 80, y: 58, r: 38 },
            { x: 60, y: 78, r: 36 },
            { x: 52, y: 72, r: 30 },
          ];
          for (let i = 0; i < blobs.length; i++) {
            const b = blobs[i];
            const g = ctx.createRadialGradient(b.x, b.y, 3, b.x, b.y, b.r);
            if (mode === 'mouthGas') {
              // Leves gases amarelados exalando ao abrir a boca!
              g.addColorStop(0.0, 'rgba(218, 190, 68, 0.58)');
              g.addColorStop(0.36, 'rgba(182, 146, 42, 0.36)');
              g.addColorStop(0.72, 'rgba(130, 96, 28, 0.14)');
              g.addColorStop(1.0, 'rgba(60, 42, 12, 0.00)');
            } else if (mode === 'mouthGasGlow') {
              g.addColorStop(0.0, 'rgba(255, 236, 122, 0.52)');
              g.addColorStop(0.45, 'rgba(220, 178, 56, 0.24)');
              g.addColorStop(1.0, 'rgba(95, 70, 16, 0.00)');
            } else if (mode === 'denseBodySmoke') {
              // Camada de fumaça/vapor denso escuro-âmbar saindo do corpo da serpente ao rasgar as nuvens!
              g.addColorStop(0.0, 'rgba(28, 14, 7, 0.78)');
              g.addColorStop(0.42, 'rgba(76, 36, 14, 0.52)');
              g.addColorStop(0.75, 'rgba(128, 68, 24, 0.22)');
              g.addColorStop(1.0, 'rgba(36, 18, 7, 0.00)');
            } else if (mode === 'ember') {
              g.addColorStop(0.0, 'rgba(255, 242, 170, 0.95)');
              g.addColorStop(0.28, 'rgba(245, 192, 48, 0.76)');
              g.addColorStop(0.65, 'rgba(185, 118, 22, 0.25)');
              g.addColorStop(1.0, 'rgba(90, 50, 8, 0.00)');
            } else {
              g.addColorStop(0.0, 'rgba(195, 78, 38, 0.46)');
              g.addColorStop(0.50, 'rgba(118, 36, 18, 0.25)');
              g.addColorStop(1.0, 'rgba(42, 12, 7, 0.00)');
            }
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        return new THREE.CanvasTexture(c);
      };

      this.cloudTex = makeOrganicGasTex('wakeCloud');
      this.denseBodySmokeTex = makeOrganicGasTex('denseBodySmoke');
      this.mouthGasTex = makeOrganicGasTex('mouthGas');
      this.mouthGasGlowTex = makeOrganicGasTex('mouthGasGlow');
      this.emberTex = makeOrganicGasTex('ember');

      // Pool dedicado de CAMADAS DE FUMAÇA DENSA saindo do corpo da serpente em contato com as nuvens!
      this.bodySmokePool = [];
      this.bodySmokeHead = 0;
      this.bodySmokeTimer = 0;
      for (let i = 0; i < 76; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.denseBodySmokeTex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          fog: false,
        }));
        sp.visible = false;
        sp.renderOrder = 3;
        this.scene.add(sp);
        this.bodySmokePool.push({ sp, vel: new THREE.Vector3(), age: 99, maxAge: 4.4, s0: 54, s1: 210, baseOp: 0.56, spin: 0 });
      }

      this.cloudPool = [];
      this.cloudHead = 0;
      this.cloudTimer = 0;
      for (let i = 0; i < 40; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.cloudTex, transparent: true, opacity: 0, depthWrite: false, fog: false,
        }));
        sp.visible = false;
        sp.renderOrder = 4;
        this.scene.add(sp);
        this.cloudPool.push({ sp, vel: new THREE.Vector3(), age: 99, maxAge: 3.5, s0: 32, s1: 122, baseOp: 0.42, spin: 0 });
      }

      this.mouthGasPool = [];
      this.mouthGasHead = 0;
      this.mouthGasTimer = 0;
      for (let i = 0; i < 56; i++) {
        const isGlow = (i % 4 === 0);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: isGlow ? this.mouthGasGlowTex : this.mouthGasTex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          fog: false,
          blending: isGlow ? THREE.AdditiveBlending : THREE.NormalBlending,
        }));
        sp.visible = false;
        sp.renderOrder = 5;
        this.scene.add(sp);
        this.mouthGasPool.push({ sp, vel: new THREE.Vector3(), age: 99, maxAge: 2.8, s0: 18, s1: 96, baseOp: 0.72, spin: 0 });
      }

      this.emberPool = [];
      this.emberHead = 0;
      this.emberTimer = 0;
      for (let i = 0; i < 52; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: this.emberTex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          fog: false,
          blending: THREE.AdditiveBlending,
        }));
        sp.visible = false;
        sp.renderOrder = 5;
        this.scene.add(sp);
        this.emberPool.push({ sp, vel: new THREE.Vector3(), age: 99, maxAge: 2.2, s0: 6.0, s1: 20.0, baseOp: 0.88, spin: 0 });
      }
    }

    _initCollisionProxies() {
      // Colisores do Tubarão (escala 480m)
      this.sharkColliders = [
        { key: 'snout',   r: 42.0, pos: new THREE.Vector3() },
        { key: 'head0',   r: 55.0, pos: new THREE.Vector3() },
        { key: 'neck',    r: 62.0, pos: new THREE.Vector3() },
        { key: 'spine1',  r: 58.0, pos: new THREE.Vector3() },
        { key: 'spine2',  r: 44.0, pos: new THREE.Vector3() },
        { key: 'tail0',   r: 36.0, pos: new THREE.Vector3() },
        { key: 'finL2',   r: 35.0, pos: new THREE.Vector3() },
        { key: 'finR2',   r: 35.0, pos: new THREE.Vector3() },
      ];
      // Segmentos dorsais caminháveis do Tubarão Boca Fechada (calibrados nos vértices de krazoth_closed.fbx em 480m!)
      this.sharkBackNodes = [
        { key: 'head0',  yOff: 42.5, halfW: 42.0, pos: new THREE.Vector3() },
        { key: 'neck',   yOff: 84.0, halfW: 54.0, pos: new THREE.Vector3() },
        { key: 'spine1', yOff: 88.0, halfW: 42.0, pos: new THREE.Vector3() },
        { key: 'spine2', yOff: 18.0, halfW: 20.0, pos: new THREE.Vector3() },
      ];

      // 30 Colisores + nós dorsais caminháveis contínuos cobrindo 100% da serpente retificada (idx 0 = cabeça -> 29 = cauda)!
      this.serpentColliders = [];
      this.serpentBackNodes = [];
      for (let idx = 0; idx <= 29; idx++) {
        const u = idx / 29;
        const taper = 0.48 + 0.54 * Math.sin(Math.pow(u, 0.80) * Math.PI * 0.90 + 0.14);
        const rad = 96.0 * taper; // cilindro robusto e contínuo para andar em cima!
        this.serpentColliders.push({ serpIdx: idx, r: rad * 0.94, pos: new THREE.Vector3() });
        this.serpentBackNodes.push({
          serpIdx: idx,
          yOff: rad * 0.96,
          halfW: rad * 0.98,
          pos: new THREE.Vector3(),
          prevPos: new THREE.Vector3(),
          hasPrev: false,
        });
      }
      this.colliders = this.serpentColliders;
      this.backNodes = this.serpentBackNodes;
    }

    _rotateBoneWorldAxis(bone, axisW, angle) {
      if (!bone || !bone.parent || Math.abs(angle) < 1e-5) return;
      bone.parent.getWorldQuaternion(this._tmpQP);
      this._tmpQPI.copy(this._tmpQP).invert();
      this._tmpQW.setFromAxisAngle(axisW, angle);
      this._tmpQL.copy(this._tmpQPI).multiply(this._tmpQW).multiply(this._tmpQP);
      bone.quaternion.premultiply(this._tmpQL);
      bone.updateMatrixWorld(true);
    }

    // Animação biomecânica do Tubarão Boca Fechada (sem forçar fechamento artificial — boca já fechada no FBX!)
    _animateSharkSwim(dt, elapsed) {
      if (!this.rig || !this.procBones.length) return;
      for (let i = 0; i < this.procBones.length; i++) {
        const b = this.procBones[i];
        if (b.userData._restQ) b.quaternion.copy(b.userData._restQ);
        if (b.userData._restPos) b.position.copy(b.userData._restPos);
      }
      this.sharkRoot.updateMatrixWorld(true);

      this.sharkRoot.getWorldQuaternion(this._tmpQ);
      const fwdW   = this._tmpFwd.set(0, 0, 1).applyQuaternion(this._tmpQ).normalize();
      const upW    = this._tmpUp.set(0, 1, 0).applyQuaternion(this._tmpQ).normalize();
      const rightW = this._tmpRight.crossVectors(upW, fwdW).normalize();

      const steer = this.steerSmooth || 0;
      const turnAbs = Math.min(1.0, Math.abs(steer));
      const stiff = THREE.MathUtils.clamp(this.surgeLevel || 0, 0, 1);
      const spdMul = THREE.MathUtils.clamp((this.swimSpeed || 38) / 34.0, 0.75, 2.25);
      this.swimPhase = (this.swimPhase || 0) + dt * (1.50 * spdMul + turnAbs * 0.95 + stiff * 1.45);
      const ph = this.swimPhase;
      const stiffAmpMul = 1.0 - stiff * 0.45;
      const dynAmp = (1.0 + turnAbs * 0.35 + Math.min(0.45, (spdMul - 1.0) * 0.25)) * stiffAmpMul;
      const pitchVal = THREE.MathUtils.clamp(this.pitch || 0, -0.35, 0.35);
      const cBend = steer * (1.0 - stiff * 0.35);

      // Onda viajante exponencial pela espinha (6 segmentos até a cauda!)
      if (this.rig.spine0) {
        this._rotateBoneWorldAxis(this.rig.spine0, upW, Math.sin(ph) * 0.085 * dynAmp + cBend * 0.12);
        this._rotateBoneWorldAxis(this.rig.spine0, rightW, -pitchVal * 0.12);
      }
      if (this.rig.spine1) {
        this._rotateBoneWorldAxis(this.rig.spine1, upW, Math.sin(ph - 0.70) * 0.19 * dynAmp + cBend * 0.18);
        this._rotateBoneWorldAxis(this.rig.spine1, fwdW, -Math.cos(ph - 0.5) * 0.05 * stiffAmpMul - cBend * 0.07);
      }
      if (this.rig.spine2) {
        this._rotateBoneWorldAxis(this.rig.spine2, upW, Math.sin(ph - 1.35) * 0.31 * dynAmp + cBend * 0.25);
      }
      if (this.rig.spine3) {
        this._rotateBoneWorldAxis(this.rig.spine3, upW, Math.sin(ph - 1.95) * 0.42 * dynAmp + cBend * 0.30);
        this._rotateBoneWorldAxis(this.rig.spine3, fwdW, -Math.cos(ph - 1.7) * 0.12 * stiffAmpMul);
      }
      if (this.rig.tail0) {
        const tailWhip = Math.sin(ph - 2.48) * 0.54 * dynAmp + Math.cos(ph - 2.48) * 0.10 * stiffAmpMul + cBend * 0.32;
        this._rotateBoneWorldAxis(this.rig.tail0, upW, tailWhip);
        this._rotateBoneWorldAxis(this.rig.tail0, fwdW, Math.cos(ph - 2.25) * 0.24 * (1.0 - stiff * 0.50));
      }
      if (this.rig.tailLow) {
        this._rotateBoneWorldAxis(this.rig.tailLow, upW, Math.sin(ph - 2.85) * 0.48 * dynAmp + cBend * 0.28);
      }

      // Cabeça e pescoço dobrando pros lados nas curvas (zero corpo engessado!)
      const headWave = -Math.sin(ph + 0.52) * 0.095 * dynAmp;
      const headTurn = -cBend * 0.24;
      const headPitch = -pitchVal * 0.22 + Math.cos(ph * 0.5) * 0.028;
      if (this.rig.neck) {
        this._rotateBoneWorldAxis(this.rig.neck, upW, headWave * 0.50 + headTurn * 0.50);
        this._rotateBoneWorldAxis(this.rig.neck, rightW, headPitch * 0.45);
      }
      if (this.rig.neck3) this._rotateBoneWorldAxis(this.rig.neck3, upW, headWave * 0.55 + headTurn * 0.55);
      if (this.rig.head0) {
        this._rotateBoneWorldAxis(this.rig.head0, upW, headWave * 0.72 + headTurn * 0.78);
        this._rotateBoneWorldAxis(this.rig.head0, rightW, headPitch * 0.60);
        this._rotateBoneWorldAxis(this.rig.head0, fwdW, -cBend * 0.10);
      }

      // BOCA JÁ FECHADA NATIVAMENTE NO MODELO NOVO: apenas micro-respiração natural de 0..0.04 rad!
      const breathWave = Math.pow(Math.max(0, Math.sin(elapsed * 0.56)), 2.0);
      this.breathWave = breathWave;
      if (this.rig.jaw) {
        this._rotateBoneWorldAxis(this.rig.jaw, rightW, breathWave * 0.045);
      }

      // Barbatanas peitorais hidrofólio (3 ossos cada lado!)
      const finWave = Math.sin(ph * 0.68);
      const finBaseRoll = finWave * 0.18 + Math.sin(elapsed * 0.9) * 0.04;
      const finTipRoll  = Math.sin(ph * 0.68 - 1.05) * 0.26;
      const finPitchL = Math.cos(ph * 0.68) * 0.12 + cBend * 0.24 - pitchVal * 0.20;
      const finPitchR = Math.cos(ph * 0.68) * 0.12 - cBend * 0.24 - pitchVal * 0.20;
      if (this.rig.finL0) {
        this._rotateBoneWorldAxis(this.rig.finL0, fwdW, finBaseRoll - cBend * 0.14);
        this._rotateBoneWorldAxis(this.rig.finL0, rightW, finPitchL);
      }
      if (this.rig.finL1) this._rotateBoneWorldAxis(this.rig.finL1, fwdW, finTipRoll * 0.65);
      if (this.rig.finL2) this._rotateBoneWorldAxis(this.rig.finL2, fwdW, finTipRoll);
      if (this.rig.finR0) {
        this._rotateBoneWorldAxis(this.rig.finR0, fwdW, -finBaseRoll - cBend * 0.14);
        this._rotateBoneWorldAxis(this.rig.finR0, rightW, finPitchR);
      }
      if (this.rig.finR1) this._rotateBoneWorldAxis(this.rig.finR1, fwdW, -finTipRoll * 0.65);
      if (this.rig.finR2) this._rotateBoneWorldAxis(this.rig.finR2, fwdW, -finTipRoll);

      // Dorsal & pélvicas
      if (this.rig.dorsal0) this._rotateBoneWorldAxis(this.rig.dorsal0, fwdW, Math.sin(ph - 0.42) * 0.11 - cBend * 0.12);
      if (this.rig.dorsal1) this._rotateBoneWorldAxis(this.rig.dorsal1, fwdW, Math.sin(ph - 0.95) * 0.17 - cBend * 0.15);
      if (this.rig.dorsal2) this._rotateBoneWorldAxis(this.rig.dorsal2, fwdW, Math.sin(ph - 1.45) * 0.22 - cBend * 0.18);
      if (this.rig.pelvL0)  this._rotateBoneWorldAxis(this.rig.pelvL0, fwdW,  Math.sin(ph - 1.25) * 0.18);
      if (this.rig.pelvR0)  this._rotateBoneWorldAxis(this.rig.pelvR0, fwdW, -Math.sin(ph - 1.25) * 0.18);
    }

    // Alias para compatibilidade com scripts de teste
    _animateSwim(dt, elapsed) {
      if (this.activeBossType === 'serpent') this._applySerpentSpinePose(elapsed);
      else this._animateSharkSwim(dt, elapsed);
    }

    _updateWakeAndClouds(dt, elapsed, interiorBlend) {
      const isSerp = this.activeBossType === 'serpent';
      const ready = isSerp ? (this.serpentLoaded && this.serpentChain.length > 4) : (this.sharkLoaded && Boolean(this.rig));
      const show = Boolean(this.root.visible && ready && interiorBlend > 0.08);
      const tgtOp = show ? THREE.MathUtils.clamp(interiorBlend * 0.92, 0, 1) : 0;

      // Referenciais da cabeça/corpo ativo
      let fwdRef, upRef, rightRef;
      if (isSerp) {
        fwdRef = this._tmpFwd.copy(this.serpentHeadDir).normalize();
        upRef = this._tmpUp.copy(this.serpentHeadUp).normalize();
        rightRef = this._tmpRight.crossVectors(upRef, fwdRef).normalize();
      } else {
        this.sharkRoot.getWorldQuaternion(this._tmpQ);
        fwdRef = this._tmpFwd.set(0, 0, 1).applyQuaternion(this._tmpQ).normalize();
        upRef = this._tmpUp.set(0, 1, 0).applyQuaternion(this._tmpQ).normalize();
        rightRef = this._tmpRight.crossVectors(upRef, fwdRef).normalize();
      }

      // 1) 4 Rastros vermelhos neon (AdditiveBlending, zero quadrado!)
      for (let t = 0; t < this.wakeTrails.length; t++) {
        const tr = this.wakeTrails[t];
        tr.opacity = THREE.MathUtils.lerp(tr.opacity, tgtOp, 1 - Math.exp(-3.0 * dt));
        tr.mat.uniforms.uTime.value = elapsed;
        tr.mat.uniforms.uOpacity.value = tr.opacity;
        const bone = isSerp
          ? (this.serpentChain[Math.min(this.serpentChain.length - 1, tr.serpIdx || 0)])
          : (this.rig && (this.rig[tr.key] || this.rig.tail0));
        if (!show || !bone || tr.opacity < 0.015) {
          tr.mesh.visible = false;
          if (!show) tr.init = false;
          continue;
        }
        bone.getWorldPosition(this._tmpP);
        const sideDir = tr.sideAxis === 'up' ? upRef : rightRef;
        if (!tr.init) {
          for (let i = 0; i <= tr.segs; i++) {
            tr.pts[i].pos.copy(this._tmpP);
            tr.pts[i].side.copy(sideDir);
          }
          tr.init = true;
        } else {
          const follow = Math.min(0.70, dt * 6.8);
          for (let i = tr.segs; i > 0; i--) {
            tr.pts[i].pos.lerp(tr.pts[i - 1].pos, follow);
            tr.pts[i].side.lerp(tr.pts[i - 1].side, follow).normalize();
          }
          tr.pts[0].pos.copy(this._tmpP);
          tr.pts[0].side.copy(sideDir);
        }
        const arr = tr.geo.attributes.position.array;
        for (let i = 0; i <= tr.segs; i++) {
          const frac = i / tr.segs;
          const hw = THREE.MathUtils.lerp(tr.w0, tr.w1, Math.pow(frac, 0.75));
          const p = tr.pts[i].pos;
          const sd = tr.pts[i].side;
          const k = i * 6;
          arr[k]     = p.x - sd.x * hw;
          arr[k + 1] = p.y - sd.y * hw;
          arr[k + 2] = p.z - sd.z * hw;
          arr[k + 3] = p.x + sd.x * hw;
          arr[k + 4] = p.y + sd.y * hw;
          arr[k + 5] = p.z + sd.z * hw;
        }
        tr.geo.attributes.position.needsUpdate = true;
        tr.mesh.visible = true;
      }

      // 1B) 12 Rastros aerodinâmicos de VENTO AVERMELHADO saindo diretamente das pontas dos espinhos dorsais da Serpente!
      if (this.serpentSpineTrails && this.serpentWindMat) {
        const showSpineWind = Boolean(show && isSerp && this._serpentWorldPosCache && this._serpentUpsCache && this._serpentTansCache);
        const tgtWOp = showSpineWind ? THREE.MathUtils.clamp(interiorBlend * 0.92, 0, 1) : 0;
        this.serpentWindMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(
          this.serpentWindMat.uniforms.uOpacity.value,
          tgtWOp,
          1 - Math.exp(-3.5 * dt)
        );
        const wOp = this.serpentWindMat.uniforms.uOpacity.value;
        for (let r = 0; r < this.serpentSpineTrails.length; r++) {
          const st = this.serpentSpineTrails[r];
          if (!showSpineWind || wOp < 0.012) {
            st.mesh.visible = false;
            if (!showSpineWind) st.init = false;
            continue;
          }
          const bIdx = Math.min(this.serpentChain.length - 1, st.serpIdx);
          const bPos = this._serpentWorldPosCache[bIdx];
          const bUp = this._serpentUpsCache[bIdx] || upRef;
          const bTan = this._serpentTansCache[bIdx] || fwdRef;
          const tipP = this._tmpP.copy(bPos).addScaledVector(bUp, st.tipOffset);
          const sideVec = this._tmpV1.crossVectors(bUp, bTan);
          if (sideVec.lengthSq() < 1e-4) sideVec.copy(rightRef);
          else sideVec.normalize();

          if (!st.init) {
            for (let i = 0; i <= st.segs; i++) {
              st.pts[i].pos.copy(tipP);
              st.pts[i].side.copy(sideVec);
            }
            st.init = true;
          } else {
            const follow = Math.min(0.68, dt * 6.8);
            for (let i = st.segs; i > 0; i--) {
              st.pts[i].pos.lerp(st.pts[i - 1].pos, follow);
              // Rastro longo e ondulante de vento distorcido saindo atrás dos espinhos!
              st.pts[i].pos.addScaledVector(bUp, dt * 16.0);
              st.pts[i].pos.addScaledVector(sideVec, Math.sin(elapsed * 5.5 - i * 0.45 + r) * dt * 28.0);
              st.pts[i].side.lerp(st.pts[i - 1].side, follow).normalize();
            }
            st.pts[0].pos.copy(tipP);
            st.pts[0].side.copy(sideVec);
          }

          const arr = st.geo.attributes.position.array;
          for (let i = 0; i <= st.segs; i++) {
            const frac = i / st.segs;
            const hw = THREE.MathUtils.lerp(st.w0, st.w1, Math.pow(frac, 0.72));
            const p = st.pts[i].pos;
            const sd = st.pts[i].side;
            const k = i * 6;
            arr[k]     = p.x - sd.x * hw;
            arr[k + 1] = p.y - sd.y * hw;
            arr[k + 2] = p.z - sd.z * hw;
            arr[k + 3] = p.x + sd.x * hw;
            arr[k + 4] = p.y + sd.y * hw;
            arr[k + 5] = p.z + sd.z * hw;
          }
          st.geo.attributes.position.needsUpdate = true;
          st.mesh.visible = true;
        }
      }

      // 1C) 16 Lâminas de BORRÃO DE MOVIMENTO (Motion Blur) & DISTORÇÃO DO AR nos espinhos dorsais da Serpente!
      if (this.serpentSpineBlurBlades && this.serpentSpineBlurMat) {
        const showBlur = Boolean(show && isSerp && this._serpentWorldPosCache && this._serpentUpsCache);
        const tgtBOp = showBlur ? THREE.MathUtils.clamp(interiorBlend * 0.94, 0, 1) : 0;
        this.serpentSpineBlurMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(
          this.serpentSpineBlurMat.uniforms.uOpacity.value,
          tgtBOp,
          1 - Math.exp(-4.2 * dt)
        );
        const bOp = this.serpentSpineBlurMat.uniforms.uOpacity.value;
        const baseNow = this._tmpP;
        const tipNow = this._tmpP2;
        for (let b = 0; b < this.serpentSpineBlurBlades.length; b++) {
          const bl = this.serpentSpineBlurBlades[b];
          if (!showBlur || bOp < 0.012) {
            bl.mesh.visible = false;
            if (!showBlur) bl.init = false;
            continue;
          }
          const bIdx = Math.min(this.serpentChain.length - 1, bl.serpIdx);
          const cPos = this._serpentWorldPosCache[bIdx];
          const cUp = this._serpentUpsCache[bIdx] || upRef;
          baseNow.copy(cPos).addScaledVector(cUp, bl.baseOff);
          tipNow.copy(cPos).addScaledVector(cUp, bl.tipOff);

          if (!bl.init) {
            for (let r = 0; r <= bl.rows; r++) {
              bl.hist[r].base.copy(baseNow);
              bl.hist[r].tip.copy(tipNow);
            }
            bl.init = true;
          } else {
            // Arrasta o histórico real do espinho criando leques longos de borrão de movimento nos espinhos!
            const blurLag = Math.min(0.76, dt * 10.5);
            for (let r = bl.rows; r > 0; r--) {
              bl.hist[r].base.lerp(bl.hist[r - 1].base, blurLag);
              bl.hist[r].tip.lerp(bl.hist[r - 1].tip, blurLag);
            }
            bl.hist[0].base.copy(baseNow);
            bl.hist[0].tip.copy(tipNow);
          }

          const arr = bl.geo.attributes.position.array;
          for (let r = 0; r <= bl.rows; r++) {
            const hb = bl.hist[r].base;
            const ht = bl.hist[r].tip;
            for (let c = 0; c <= bl.cols; c++) {
              const uC = c / bl.cols;
              const vi = (r * (bl.cols + 1) + c) * 3;
              arr[vi]     = hb.x + (ht.x - hb.x) * uC;
              arr[vi + 1] = hb.y + (ht.y - hb.y) * uC;
              arr[vi + 2] = hb.z + (ht.z - hb.z) * uC;
            }
          }
          bl.geo.attributes.position.needsUpdate = true;
          bl.mesh.visible = true;
        }
      }

      // 1D) CAMADAS DE FUMAÇA DENSA apenas dentro da atmosfera de Júpiter (desativa poeira atmosférica no vácuo espacial!)
      if (show && isSerp && interiorBlend > 0.28 && this.bodySmokePool && this._serpentWorldPosCache && this._serpentWorldPosCache.length > 4) {
        this.bodySmokeTimer -= dt;
        if (this.bodySmokeTimer <= 0) {
          this.bodySmokeTimer = 0.045;
          const floorY = this.shaderUniforms.uCloudFloorY.value;
          const ceilY = this.shaderUniforms.uCloudCeilY.value;
          for (let burst = 0; burst < 2; burst++) {
            const pickIdx = Math.floor(Math.random() * this._serpentWorldPosCache.length);
            const segP = this._serpentWorldPosCache[pickIdx];
            const segUp = (this._serpentUpsCache && this._serpentUpsCache[pickIdx]) || upRef;
            const segTan = (this._serpentTansCache && this._serpentTansCache[pickIdx]) || fwdRef;
            const dCloud = Math.min(Math.abs(segP.y - floorY), Math.abs(segP.y - ceilY));
            const cloudBoost = 1.0 - THREE.MathUtils.smoothstep(dCloud, 35.0, 260.0);

            const smk = this.bodySmokePool[this.bodySmokeHead];
            this.bodySmokeHead = (this.bodySmokeHead + 1) % this.bodySmokePool.length;
            const sideV = this._tmpV1.crossVectors(segUp, segTan).normalize();
            const angR = (Math.random() - 0.5) * Math.PI * 1.6;
            const radS = 52.0 + Math.random() * 38.0;
            const ca = Math.cos(angR), sa = Math.sin(angR);
            smk.sp.position.set(
              segP.x + (segUp.x * ca + sideV.x * sa) * radS,
              segP.y + (segUp.y * ca + sideV.y * sa) * radS,
              segP.z + (segUp.z * ca + sideV.z * sa) * radS
            );
            const shedSpd = 22.0 + cloudBoost * 24.0 + Math.random() * 18.0;
            smk.vel.set(
              -segTan.x * shedSpd + sideV.x * sa * 24.0,
              -8.0 - Math.random() * 14.0 + cloudBoost * 12.0,
              -segTan.z * shedSpd + sideV.z * sa * 24.0
            );
            smk.age = 0;
            smk.maxAge = 3.2 + Math.random() * 2.0;
            smk.s0 = (56 + Math.random() * 32) * (1.0 + cloudBoost * 0.35);
            smk.s1 = (175 + Math.random() * 85) * (1.0 + cloudBoost * 0.42);
            smk.baseOp = (0.34 + cloudBoost * 0.32) * interiorBlend * (1.0 - this.shaderUniforms.uSubCloudDark.value * 0.55);
            smk.spin = (Math.random() - 0.5) * 0.48;
            smk.sp.scale.set(smk.s0, smk.s0, 1);
            smk.sp.material.rotation = Math.random() * Math.PI * 2;
            smk.sp.visible = true;
          }
        }
      }
      if (this.bodySmokePool) {
        const flashVal = this.shaderUniforms.uFlash.value || 0;
        for (let i = 0; i < this.bodySmokePool.length; i++) {
          const smk = this.bodySmokePool[i];
          if (smk.age >= smk.maxAge) continue;
          smk.age += dt;
          if (smk.age >= smk.maxAge || !show || !isSerp) { smk.sp.visible = false; continue; }
          const t = smk.age / smk.maxAge;
          smk.sp.position.addScaledVector(smk.vel, dt);
          smk.vel.multiplyScalar(Math.max(0.22, 1.0 - dt * 0.48));
          const sc = THREE.MathUtils.lerp(smk.s0, smk.s1, Math.pow(t, 0.68));
          smk.sp.scale.set(sc, sc, 1);
          smk.sp.material.rotation += smk.spin * dt;
          const fade = Math.min(1.0, t / 0.16) * Math.pow(1.0 - t, 1.45);
          let camClearFade = 1.0;
          if (this._lastHeroPos) {
            const dCam = smk.sp.position.distanceTo(this._lastHeroPos);
            camClearFade = THREE.MathUtils.smoothstep(dCam, 45.0, 155.0);
          }
          smk.sp.material.opacity = fade * smk.baseOp * camClearFade * (1.0 + flashVal * 0.25);
        }
      }

      // 2) Plumas densas deslocadas pelo corpo colossal
      if (show) {
        this.cloudTimer -= dt;
        if (this.cloudTimer <= 0) {
          this.cloudTimer = 0.14;
          let srcBone = null;
          if (isSerp) {
            const idx = Math.floor((this.cloudHead % 7) * 5.2);
            srcBone = this.serpentChain[Math.min(this.serpentChain.length - 1, idx)];
          } else if (this.rig) {
            const pick = this.cloudHead % 4;
            srcBone = pick === 0 ? this.rig.tail0 : (pick === 1 ? this.rig.finL2 : (pick === 2 ? this.rig.finR2 : this.rig.dorsal2));
          }
          if (srcBone) {
            srcBone.getWorldPosition(this._tmpP);
            const p = this.cloudPool[this.cloudHead];
            this.cloudHead = (this.cloudHead + 1) % this.cloudPool.length;
            p.sp.position.copy(this._tmpP).add(new THREE.Vector3((Math.random() - 0.5) * 32, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 32));
            p.vel.copy(this.vel).multiplyScalar(-0.20).add(new THREE.Vector3((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 16));
            p.age = 0;
            p.maxAge = 3.0 + Math.random() * 1.5;
            p.s0 = 30 + Math.random() * 16;
            p.s1 = 110 + Math.random() * 48;
            p.baseOp = 0.34 * interiorBlend;
            p.spin = (Math.random() - 0.5) * 0.55;
            p.sp.visible = true;
          }
        }
      }
      for (let i = 0; i < this.cloudPool.length; i++) {
        const p = this.cloudPool[i];
        if (p.age >= p.maxAge) continue;
        p.age += dt;
        if (p.age >= p.maxAge || !show) { p.sp.visible = false; continue; }
        const t = p.age / p.maxAge;
        p.sp.position.addScaledVector(p.vel, dt);
        p.vel.multiplyScalar(Math.max(0.2, 1.0 - dt * 0.55));
        const sc = THREE.MathUtils.lerp(p.s0, p.s1, Math.pow(t, 0.72));
        p.sp.scale.set(sc, sc, 1);
        p.sp.material.rotation += p.spin * dt;
        const fade = Math.min(1, t / 0.18) * (1 - t) * (1 - t);
        p.sp.material.opacity = fade * p.baseOp;
      }

      // 3) LEVES GASES AMARELADOS saindo suavemente ao ABRIR a boca!
      const canVentGas = !isSerp || (this.serpentMouthOpen || 0) > 0.16;
      if (show && this.mouthGasPool && canVentGas) {
        const bWave = this.breathWave || 0;
        this.mouthGasTimer -= dt * (0.95 + bWave * 1.45 + (this.surgeLevel || 0) * 0.70);
        if (this.mouthGasTimer <= 0) {
          this.mouthGasTimer = 0.095;
          const sideSign = (this.mouthGasHead % 2 === 0) ? 1 : -1;
          let hasMouth = false;
          if (isSerp && this.serpentChain.length > 0) {
            const headB = this.serpentChain[0];
            const mouthRef = (this.serpentExtraBones && (this.serpentExtraBones.jaw || this.serpentExtraBones.snout)) || headB;
            mouthRef.getWorldPosition(this._tmpP);
            const snoutGap = (this._serpentSnoutLen || 380.0) * 0.56;
            this._tmpP
              .addScaledVector(fwdRef, snoutGap + Math.random() * 42.0)
              .addScaledVector(rightRef, sideSign * (42.0 + Math.random() * 34.0))
              .addScaledVector(upRef, -24.0 + (Math.random() - 0.5) * 18.0);
            hasMouth = true;
          } else if (this.rig && this.rig.head0) {
            (this.rig.jaw || this.rig.head0).getWorldPosition(this._tmpP);
            (this.rig.snout || this.rig.head0).getWorldPosition(this._tmpP2);
            this._tmpP.lerp(this._tmpP2, 0.42)
              .addScaledVector(fwdRef, 6.0 + Math.random() * 14.0)
              .addScaledVector(rightRef, sideSign * (34.0 + Math.random() * 14.0))
              .addScaledVector(upRef, -8.0 + (Math.random() - 0.5) * 10.0);
            hasMouth = true;
          }
          if (hasMouth) {
            const g = this.mouthGasPool[this.mouthGasHead];
            this.mouthGasHead = (this.mouthGasHead + 1) % this.mouthGasPool.length;
            g.sp.position.copy(this._tmpP);
            const sideJet = 38.0 + Math.random() * 26.0 + bWave * 22.0;
            g.vel.copy(this.vel).multiplyScalar(0.62)
              .addScaledVector(rightRef, sideSign * sideJet)
              .addScaledVector(upRef, -4.0 + (Math.random() - 0.5) * 14.0)
              .addScaledVector(fwdRef, 12.0 + Math.random() * 18.0);
            g.age = 0;
            g.maxAge = 2.0 + Math.random() * 1.2;
            g.s0 = 26 + Math.random() * 16;
            g.s1 = 115 + Math.random() * 55;
            g.baseOp = (0.28 + bWave * 0.24) * interiorBlend;
            g.spin = sideSign * (0.55 + Math.random() * 0.7);
            g.sp.scale.set(g.s0, g.s0, 1);
            g.sp.material.rotation = Math.random() * Math.PI * 2;
            g.sp.visible = true;
          }
        }
      }
      if (this.mouthGasPool) {
        for (let i = 0; i < this.mouthGasPool.length; i++) {
          const g = this.mouthGasPool[i];
          if (g.age >= g.maxAge) continue;
          g.age += dt;
          if (g.age >= g.maxAge || !show) { g.sp.visible = false; continue; }
          const t = g.age / g.maxAge;
          g.sp.position.addScaledVector(g.vel, dt);
          g.vel.multiplyScalar(Math.max(0.18, 1.0 - dt * 0.92));
          const sc = THREE.MathUtils.lerp(g.s0, g.s1, Math.pow(t, 0.68));
          g.sp.scale.set(sc, sc, 1);
          g.sp.material.rotation += g.spin * dt;
          const fade = Math.min(1.0, t / 0.14) * Math.pow(1.0 - t, 1.45);
          g.sp.material.opacity = fade * g.baseOp;
        }
      }

      // 4) Brasas / pontos vermelhos neon flutuando ao redor do corpo!
      if (show && this.emberPool) {
        this.emberTimer -= dt;
        if (this.emberTimer <= 0) {
          this.emberTimer = 0.05;
          let src = null;
          if (isSerp && this.serpentChain.length > 0) {
            src = this.serpentChain[Math.floor(Math.random() * this.serpentChain.length)];
          } else if (this.rig) {
            const keys = ['tail0', 'dorsal2', 'finL2', 'finR2', 'spine1', 'head0'];
            src = this.rig[keys[this.emberHead % keys.length]] || this.rig.spine0;
          }
          if (src) {
            src.getWorldPosition(this._tmpP);
            const e = this.emberPool[this.emberHead];
            this.emberHead = (this.emberHead + 1) % this.emberPool.length;
            e.sp.position.copy(this._tmpP).add(new THREE.Vector3((Math.random() - 0.5) * 44, (Math.random() - 0.5) * 32, (Math.random() - 0.5) * 44));
            e.vel.copy(this.vel).multiplyScalar(-0.28).add(new THREE.Vector3((Math.random() - 0.5) * 24, (Math.random() - 0.3) * 20, (Math.random() - 0.5) * 24));
            e.age = 0;
            e.maxAge = 1.7 + Math.random() * 1.4;
            e.s0 = 5.0 + Math.random() * 5.0;
            e.s1 = 15.0 + Math.random() * 10.0;
            e.baseOp = (0.76 + Math.random() * 0.22) * interiorBlend;
            e.sp.scale.set(e.s0, e.s0, 1);
            e.sp.visible = true;
          }
        }
      }
      if (this.emberPool) {
        for (let i = 0; i < this.emberPool.length; i++) {
          const e = this.emberPool[i];
          if (e.age >= e.maxAge) continue;
          e.age += dt;
          if (e.age >= e.maxAge || !show) { e.sp.visible = false; continue; }
          const t = e.age / e.maxAge;
          e.sp.position.addScaledVector(e.vel, dt);
          e.vel.multiplyScalar(Math.max(0.25, 1.0 - dt * 0.7));
          const sc = THREE.MathUtils.lerp(e.s0, e.s1, Math.sin(t * Math.PI));
          e.sp.scale.set(sc, sc, 1);
          const flick = 0.72 + 0.28 * Math.sin(elapsed * 22.0 + i * 3.7);
          const fade = Math.min(1.0, t / 0.12) * Math.pow(1.0 - t, 1.35);
          e.sp.material.opacity = fade * flick * e.baseOp;
        }
      }
    }

    _syncColliders() {
      if (this.activeBossType === 'serpent') {
        this.colliders = this.serpentColliders;
        this.backNodes = this.serpentBackNodes;
        if (!this.serpentChain.length) return;
        for (let i = 0; i < this.serpentColliders.length; i++) {
          const c = this.serpentColliders[i];
          const b = this.serpentChain[Math.min(this.serpentChain.length - 1, c.serpIdx)];
          if (b) b.getWorldPosition(c.pos);
        }
        for (let i = 0; i < this.serpentBackNodes.length; i++) {
          const bn = this.serpentBackNodes[i];
          const b = this.serpentChain[Math.min(this.serpentChain.length - 1, bn.serpIdx)];
          if (b) {
            if (bn.hasPrev) bn.prevPos.copy(bn.pos);
            b.getWorldPosition(bn.pos);
            if (!bn.hasPrev) { bn.prevPos.copy(bn.pos); bn.hasPrev = true; }
          }
        }
      } else {
        this.colliders = this.sharkColliders;
        this.backNodes = this.sharkBackNodes;
        if (!this.rig) return;
        for (let i = 0; i < this.sharkColliders.length; i++) {
          const c = this.sharkColliders[i];
          const b = this.rig[c.key];
          if (b) b.getWorldPosition(c.pos);
          else c.pos.copy(this.pos);
        }
        for (let i = 0; i < this.sharkBackNodes.length; i++) {
          const bn = this.sharkBackNodes[i];
          const b = this.rig[bn.key];
          if (b) b.getWorldPosition(bn.pos);
          else bn.pos.copy(this.pos);
        }
      }
    }

    // Amostra interpolada do Heightfield 2D real dos triângulos da malha esticada!
    _sampleSerpentMeshProfile(sBone, xLocal) {
      const g = this._serpentSurfGrid;
      if (!g) return null;
      if (sBone < g.sMin || sBone > g.sMax) return null;
      const uS = THREE.MathUtils.clamp((sBone - g.sMin) / Math.max(1e-4, g.sMax - g.sMin), 0, 1) * (g.NS - 1);
      const is0 = Math.min(g.NS - 2, Math.floor(uS));
      const fs = uS - is0;
      const xLo = g.minXSlice[is0] * (1 - fs) + g.minXSlice[is0 + 1] * fs;
      const xHi = g.maxXSlice[is0] * (1 - fs) + g.maxXSlice[is0 + 1] * fs;
      if (xLo >= xHi || xLocal < xLo + 1.5 || xLocal > xHi - 1.5) return null;

      const uX = THREE.MathUtils.clamp((xLocal + g.X_BOUND) / (2.0 * g.X_BOUND), 0, 1) * (g.NX - 1);
      const ix0 = Math.min(g.NX - 2, Math.floor(uX));
      const fx = uX - ix0;
      let wSum = 0, topSum = 0, botSum = 0;
      const pairs = [
        [is0, ix0, (1 - fs) * (1 - fx)],
        [is0, ix0 + 1, (1 - fs) * fx],
        [is0 + 1, ix0, fs * (1 - fx)],
        [is0 + 1, ix0 + 1, fs * fx],
      ];
      for (let k = 0; k < 4; k++) {
        const p = pairs[k];
        const ci = p[0] * g.NX + p[1];
        if (g.valid[ci]) {
          const w = p[2] + 1e-4;
          wSum += w;
          topSum += g.topGrid[ci] * w;
          botSum += g.botGrid[ci] * w;
        }
      }
      if (wSum < 0.18) return null;
      const halfSpan = Math.max(4.0, (xHi - xLo) * 0.5);
      const midX = (xLo + xHi) * 0.5;
      return {
        topY: topSum / wSum,
        botY: botSum / wSum,
        xLo,
        xHi,
        normD: Math.abs(xLocal - midX) / halfSpan,
      };
    }

    // Superfície dorsal caminhável EXATA nos triângulos reais da Serpente e nas costas do Tubarão!
    getBackWalkSurface(heroPos) {
      if (!heroPos || !this.loaded || !this.root.visible || this.cutsceneActive || !this.backNodes || this.backNodes.length < 2) {
        return { supported: false, surfaceY: -99999, carryDelta: this.backCarryDelta };
      }
      if (this.activeBossType === 'shark' && Math.cos(this.roll || 0) < 0.45) {
        return { supported: false, surfaceY: -99999, carryDelta: this.backCarryDelta };
      }
      this._serpentSegCarry.copy(this.backCarryDelta);

      // Caminho de alta precisão 3D da Serpente usando os triângulos reais + frame (C, R, U, T) de cada segmento!
      if (this.activeBossType === 'serpent' && this._serpentSurfGrid && this._serpentWorldPosCache && this._serpentUpsCache && this._serpentTansCache) {
        const wPos = this._serpentWorldPosCache;
        const wUps = this._serpentUpsCache;
        const wTans = this._serpentTansCache;
        const nNodes = Math.min(this.backNodes.length, wPos.length);
        let bestSurfY = -99999;
        let bestCenterY = -99999;
        let bestBotY = -99999;
        let bestNormD = 999;
        let foundSeg = false;

        for (let i = 0; i < nNodes - 1; i++) {
          const A = wPos[i];
          const B = wPos[i + 1];
          const abx = B.x - A.x, aby = B.y - A.y, abz = B.z - A.z;
          const lenXZ2 = abx * abx + abz * abz;
          if (lenXZ2 < 1e-4) continue;
          const tMin = (i === 0) ? -0.82 : 0.0;
          const tMax = (i === nNodes - 2) ? 1.85 : 1.0;

          // Estimativa inicial + 2 passos de ponto fixo para compensar inclinação/roll 3D do vetor U!
          let t = THREE.MathUtils.clamp(((heroPos.x - A.x) * abx + (heroPos.z - A.z) * abz) / lenXZ2, tMin, tMax);
          const tc0 = THREE.MathUtils.clamp(t, 0, 1);
          const dFast = Math.hypot(heroPos.x - (A.x + abx * tc0), heroPos.z - (A.z + abz * tc0));
          const dLim = Math.max(180.0, (this._serpentSurfGrid.X_BOUND || 480.0) * 1.15);
          if (dFast > dLim) continue;

          let hEst = (this.backNodes[i].yOff * (1 - tc0) + this.backNodes[i + 1].yOff * tc0) * 0.65;
          let validProf = null;
          let cx = 0, cy = 0, cz = 0, ux = 0, uy = 1, uz = 0, rx = 1, ry = 0, rz = 0, xLocal = 0;

          for (let iter = 0; iter < 2; iter++) {
            const tc = THREE.MathUtils.clamp(t, 0, 1);
            ux = wUps[i].x * (1 - tc) + wUps[i + 1].x * tc;
            uy = wUps[i].y * (1 - tc) + wUps[i + 1].y * tc;
            uz = wUps[i].z * (1 - tc) + wUps[i + 1].z * tc;
            const uLen = Math.hypot(ux, uy, uz) || 1;
            ux /= uLen; uy /= uLen; uz /= uLen;

            const tx = wTans[i].x * (1 - tc) + wTans[i + 1].x * tc;
            const ty = wTans[i].y * (1 - tc) + wTans[i + 1].y * tc;
            const tz = wTans[i].z * (1 - tc) + wTans[i + 1].z * tc;
            // R = normalize(cross(U, T))
            rx = uy * tz - uz * ty;
            ry = uz * tx - ux * tz;
            rz = ux * ty - uy * tx;
            const rLen = Math.hypot(rx, ry, rz) || 1;
            rx /= rLen; ry /= rLen; rz /= rLen;

            const px = heroPos.x - ux * hEst;
            const pz = heroPos.z - uz * hEst;
            t = THREE.MathUtils.clamp(((px - A.x) * abx + (pz - A.z) * abz) / lenXZ2, tMin, tMax);
            cx = A.x + abx * t;
            cy = A.y + aby * t;
            cz = A.z + abz * t;
            const dx = px - cx, dz = pz - cz;
            const rHoriz2 = rx * rx + rz * rz;
            xLocal = rHoriz2 > 0.08 ? (dx * rx + dz * rz) / Math.sqrt(rHoriz2) : 0;
            validProf = this._sampleSerpentMeshProfile(i + t, xLocal);
            if (!validProf) break;
            hEst = validProf.topY;
          }

          if (validProf && validProf.normD <= 0.96 && uy >= 0.55) {
            const surfY = cy + ry * xLocal + uy * validProf.topY;
            const botWorldY = cy + ry * xLocal + uy * validProf.botY;
            if (heroPos.y >= Math.min(cy - 6.0, botWorldY + 4.0) && heroPos.y <= surfY + 22.0) {
              if (!foundSeg || surfY > bestSurfY) {
                foundSeg = true;
                bestSurfY = surfY;
                bestCenterY = cy;
                bestBotY = botWorldY;
                bestNormD = validProf.normD;
                const aN = this.backNodes[i], bN = this.backNodes[i + 1];
                const tc = THREE.MathUtils.clamp(t, 0, 1);
                if (aN.hasPrev && bN.hasPrev) {
                  const dax = (aN.pos.x - aN.prevPos.x) * (1 - tc) + (bN.pos.x - bN.prevPos.x) * tc;
                  const day = (aN.pos.y - aN.prevPos.y) * (1 - tc) + (bN.pos.y - bN.prevPos.y) * tc;
                  const daz = (aN.pos.z - aN.prevPos.z) * (1 - tc) + (bN.pos.z - bN.prevPos.z) * tc;
                  if (dax * dax + day * day + daz * daz < 1600) {
                    this._serpentSegCarry.set(dax, day, daz);
                  }
                }
              }
            }
          } else if (uy < 0.55) {
            // Durante giro axial (barrel roll): projeta seção cilíndrica voltada pra cima (+Y mundial) para caminhar sem cair!
            const tc = THREE.MathUtils.clamp(t, 0, 1);
            const rCx = A.x + abx * tc, rCy = A.y + aby * tc, rCz = A.z + abz * tc;
            const tLenXZ = Math.sqrt(lenXZ2) || 1;
            const sX = -abz / tLenXZ, sZ = abx / tLenXZ;
            const dSide = Math.abs((heroPos.x - rCx) * sX + (heroPos.z - rCz) * sZ);
            const rEff = Math.max(24.0, ((this.backNodes[i].yOff + this.backNodes[i].halfW) * 0.46) * (1 - tc) + ((this.backNodes[i + 1].yOff + this.backNodes[i + 1].halfW) * 0.46) * tc);
            if (dSide < rEff * 0.92) {
              const surfY = rCy + Math.sqrt(Math.max(0, rEff * rEff - dSide * dSide));
              if (heroPos.y >= rCy - 12.0 && heroPos.y <= surfY + 24.0) {
                if (!foundSeg || surfY > bestSurfY) {
                  foundSeg = true;
                  bestSurfY = surfY;
                  bestCenterY = rCy;
                  bestBotY = rCy - rEff;
                  bestNormD = dSide / rEff;
                }
              }
            }
          }
        }
        return {
          supported: foundSeg,
          surfaceY: bestSurfY,
          carryDelta: this._serpentSegCarry,
          normDist: bestNormD,
        };
      }

      // Caminho padrão (Tubarão KRAZOTH ou fallback elíptico sem degrau)
      let bestNormD = 999;
      let bestSurfY = -99999;
      let bestCenterY = -99999;
      let foundSeg = false;
      for (let i = 0; i < this.backNodes.length - 1; i++) {
        const a = this.backNodes[i];
        const b = this.backNodes[i + 1];
        const abx = b.pos.x - a.pos.x;
        const abz = b.pos.z - a.pos.z;
        const len2 = abx * abx + abz * abz;
        const t = len2 > 1e-4 ? THREE.MathUtils.clamp(((heroPos.x - a.pos.x) * abx + (heroPos.z - a.pos.z) * abz) / len2, 0, 1) : 0;
        const cx = a.pos.x + abx * t;
        const cy = a.pos.y + (b.pos.y - a.pos.y) * t;
        const cz = a.pos.z + abz * t;
        const halfW = a.halfW + (b.halfW - a.halfW) * t;
        const yOff = a.yOff + (b.yOff - a.yOff) * t;
        const dXZ = Math.hypot(heroPos.x - cx, heroPos.z - cz);
        const normD = dXZ / Math.max(1, halfW);
        if (normD <= 0.92) {
          const dome = Math.sqrt(Math.max(0.0, 1.0 - normD * normD));
          const surfY = cy + yOff * dome;
          if (!foundSeg || surfY > bestSurfY) {
            foundSeg = true;
            bestNormD = normD;
            bestCenterY = cy;
            bestSurfY = surfY;
            if (a.hasPrev && b.hasPrev) {
              const dax = (a.pos.x - a.prevPos.x) * (1 - t) + (b.pos.x - b.prevPos.x) * t;
              const day = (a.pos.y - a.prevPos.y) * (1 - t) + (b.pos.y - b.prevPos.y) * t;
              const daz = (a.pos.z - a.prevPos.z) * (1 - t) + (b.pos.z - b.prevPos.z) * t;
              if (dax * dax + day * day + daz * daz < 1600) {
                this._serpentSegCarry.set(dax, day, daz);
              }
            }
          }
        }
      }
      const supported = foundSeg && (heroPos.y >= bestCenterY - 4.0) && (heroPos.y <= bestSurfY + 16.0);
      return {
        supported,
        surfaceY: bestSurfY,
        carryDelta: this._serpentSegCarry,
        normDist: bestNormD,
      };
    }

    tryLandOnBack(heroPos, heroVel, allowLand) {
      const info = this.getBackWalkSurface(heroPos);
      if (!info.supported) return null;
      const heroHoriz = heroVel ? Math.hypot(heroVel.x, heroVel.z) : 0;
      const descending = !heroVel || heroVel.y <= 3.5;
      if ((allowLand || descending) && heroPos.y <= info.surfaceY + 2.2 && heroPos.y >= info.surfaceY - 12.0 && heroHoriz < 96.0) {
        return info;
      }
      return null;
    }

    resolvePlayerCollision(heroPos, skipBackTop, heroVel) {
      if (!heroPos || !this.loaded || !this.root.visible || this.cutsceneActive) return false;
      if (skipBackTop) return false;
      let hit = false;
      // Para a Serpente: colisão hermética em 3 passadas cobrindo focinho inteiro (-sMin), tronco e cauda (impossível atravessar no voo!)
      if (this.activeBossType === 'serpent' && this.colliders.length >= 2) {
        const gS = this._serpentSurfGrid;
        const hasGrid = Boolean(gS && this._serpentWorldPosCache && this._serpentUpsCache && this._serpentTansCache);
        const nSegs = hasGrid ? (Math.min(this.colliders.length, this._serpentWorldPosCache.length) - 1) : (this.colliders.length - 1);
        const headCapT = gS ? Math.min(-0.5, gS.sMin) : -3.5;
        const broadSq = 6000000; // cobre tranquilamente o Verme Abissal colossau 26.9km!
        const pushN = this._tmpV2;

        for (let pass = 0; pass < 3; pass++) {
          for (let i = 0; i < nSegs; i++) {
            const a = hasGrid ? this._serpentWorldPosCache[i] : this.colliders[i].pos;
            const b = hasGrid ? this._serpentWorldPosCache[i + 1] : this.colliders[i + 1].pos;
            const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
            const len2 = abx * abx + aby * aby + abz * abz;
            if (len2 < 1e-4) continue;
            const py = heroPos.y + 0.34;
            const tMin = (i === 0) ? headCapT : 0.0;
            const tMax = (i === nSegs - 1) ? 1.80 : 1.0;
            const t = THREE.MathUtils.clamp(((heroPos.x - a.x) * abx + (py - a.y) * aby + (heroPos.z - a.z) * abz) / len2, tMin, tMax);
            const cx = a.x + abx * t, cy = a.y + aby * t, cz = a.z + abz * t;
            const dx = heroPos.x - cx, dy = py - cy, dz = heroPos.z - cz;
            if (dx * dx + dy * dy + dz * dz > broadSq) continue;

            if (hasGrid) {
              const tc = THREE.MathUtils.clamp(t, 0, 1);
              let ux = this._serpentUpsCache[i].x * (1 - tc) + this._serpentUpsCache[i + 1].x * tc;
              let uy = this._serpentUpsCache[i].y * (1 - tc) + this._serpentUpsCache[i + 1].y * tc;
              let uz = this._serpentUpsCache[i].z * (1 - tc) + this._serpentUpsCache[i + 1].z * tc;
              const uL = Math.hypot(ux, uy, uz) || 1;
              ux /= uL; uy /= uL; uz /= uL;
              const tx = this._serpentTansCache[i].x * (1 - tc) + this._serpentTansCache[i + 1].x * tc;
              const ty = this._serpentTansCache[i].y * (1 - tc) + this._serpentTansCache[i + 1].y * tc;
              const tz = this._serpentTansCache[i].z * (1 - tc) + this._serpentTansCache[i + 1].z * tc;
              let rx = uy * tz - uz * ty, ry = uz * tx - ux * tz, rz = ux * ty - uy * tx;
              const rL = Math.hypot(rx, ry, rz) || 1;
              rx /= rL; ry /= rL; rz /= rL;

              const xL = dx * rx + dy * ry + dz * rz;
              const yL = dx * ux + dy * uy + dz * uz;
              const prof = this._sampleSerpentMeshProfile(i + t, xL);
              if (prof) {
                const topLim = prof.topY + 1.15;
                const botLim = prof.botY - 1.25;
                if (yL < topLim && yL > botLim) {
                  const dTop = topLim - yL;
                  const dBot = yL - botLim;
                  const dLeft = (xL - prof.xLo) + 1.15;
                  const dRight = (prof.xHi - xL) + 1.15;
                  const minSide = Math.min(dLeft, dRight);
                  if (dTop <= dBot && dTop <= minSide + 3.0) {
                    heroPos.x += ux * dTop; heroPos.y += uy * dTop; heroPos.z += uz * dTop;
                    pushN.set(ux, uy, uz);
                  } else if (dBot < minSide) {
                    heroPos.x -= ux * dBot; heroPos.y -= uy * dBot; heroPos.z -= uz * dBot;
                    pushN.set(-ux, -uy, -uz);
                  } else if (dLeft < dRight) {
                    heroPos.x -= rx * dLeft; heroPos.y -= ry * dLeft; heroPos.z -= rz * dLeft;
                    pushN.set(-rx, -ry, -rz);
                  } else {
                    heroPos.x += rx * dRight; heroPos.y += ry * dRight; heroPos.z += rz * dRight;
                    pushN.set(rx, ry, rz);
                  }
                  if (heroVel) {
                    const vn = heroVel.dot(pushN);
                    if (vn < 0) heroVel.addScaledVector(pushN, -vn * 1.05);
                  }
                  hit = true;
                  continue;
                }
              }
            }
            // Cápsula elíptica interna de respaldo (estritamente dentro da carne central para NUNCA criar barreira no ar!)
            const cA = this.colliders[i], cB = this.colliders[i + 1];
            const tc = THREE.MathUtils.clamp(t, 0, 1);
            const tipFade = (t < 0) ? Math.max(0.28, 1.0 + t * 0.25) : ((t > 1) ? Math.max(0.22, 1.0 - (t - 1.0) * 0.85) : 1.0);
            const rW = ((cA.rW || cA.r) * (1 - tc) + (cB.rW || cB.r) * tc) * 0.68 * tipFade + 0.65;
            const rY = ((cA.rY || cA.r) * (1 - tc) + (cB.rY || cB.r) * tc) * 0.66 * tipFade + 0.65;
            const nx = dx / rW, ny = dy / rY, nz = dz / rW;
            const n2 = nx * nx + ny * ny + nz * nz;
            if (n2 < 1.0 && n2 > 1e-6) {
              const nL = Math.sqrt(n2);
              const pxNew = cx + (nx / nL) * rW;
              const pyNew = (cy + (ny / nL) * rY) - 0.34;
              const pzNew = cz + (nz / nL) * rW;
              pushN.set(pxNew - heroPos.x, pyNew - heroPos.y, pzNew - heroPos.z);
              if (pushN.lengthSq() > 1e-6) pushN.normalize();
              else pushN.set(0, 1, 0);
              heroPos.set(pxNew, pyNew, pzNew);
              if (heroVel) {
                const vn = heroVel.dot(pushN);
                if (vn < 0) heroVel.addScaledVector(pushN, -vn * 1.05);
              }
              hit = true;
            }
          }
        }
        return hit;
      }

      for (let i = 0; i < this.colliders.length; i++) {
        const c = this.colliders[i];
        const dx = heroPos.x - c.pos.x;
        const dy = (heroPos.y + 0.9) - c.pos.y;
        const dz = heroPos.z - c.pos.z;
        const minR = c.r + 1.35;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < minR * minR && d2 > 1e-4) {
          const d = Math.sqrt(d2);
          const push = minR - d;
          heroPos.x += (dx / d) * push;
          heroPos.y += (dy / d) * push;
          heroPos.z += (dz / d) * push;
          hit = true;
        }
      }
      return hit;
    }

    // =========================================================================
    // CUTSCENE CINEMATOGRÁFICA (v131):
    // 1. Mostra o personagem voando e a câmera cinematográfica vai se afastando suavemente;
    // 2. Ao se afastar, a serpente SUPER GIGANTE (4.56 km!) surge majestosa com leve tremor de câmera + VORYX no topo!
    // =========================================================================
    _startIntroCutscene(heroPos, heroYaw) {
      this.hasPlayedIntro = true;
      this.cutsceneActive = true;
      this.cutsceneTime = 0;
      this.cutsceneTimeScale = 1.0;
      this.cutsceneShake = 0;
      this.cutsceneBodySpin = 0;
      this.initializedInJupiter = true;
      this._cutLightningTriggered = false;
      this._cutRoarPlayed = false;

      const fwd = new THREE.Vector3(Math.sin(heroYaw || 0), 0, Math.cos(heroYaw || 0)).normalize();
      const right = new THREE.Vector3(fwd.z, 0, -fwd.x).normalize();
      this._cutAnchorPos.copy(heroPos);
      this._cutHeroFwd.copy(fwd);
      this._cutHeroRight.copy(right);

      if (this.activeBossType === 'serpent') {
        this.cutsceneDur = 12.2;
        const sRight = new THREE.Vector3(-fwd.z, 0, fwd.x).normalize();
        // Começa escondido abaixo das nuvens enquanto a câmera se afasta panoramicamente; o verme gigante emerge varrendo o céu!
        const startPos = heroPos.clone().addScaledVector(fwd, -260).addScaledVector(sRight, 460).add(new THREE.Vector3(0, -165, 0));
        this._cutStartPos.copy(startPos);
        this._cutMidPos.copy(heroPos).addScaledVector(fwd, 210).addScaledVector(sRight, 340).add(new THREE.Vector3(0, 28, 0));
        this._cutEndPos.copy(heroPos).addScaledVector(fwd, 660).addScaledVector(sRight, -520).add(new THREE.Vector3(0, 18, 0));
        const initDir = new THREE.Vector3().addScaledVector(fwd, 0.86).addScaledVector(sRight, -0.34).add(new THREE.Vector3(0, 0.28, 0)).normalize();
        const initYaw = Math.atan2(initDir.x, initDir.z);
        this._seedSerpentPath(startPos, initYaw, heroPos.y - 52);
        this.serpentHeadPos.copy(startPos);
        this.serpentHeadYaw = initYaw;
        this.serpentHeadPitch = -0.22;
        this.serpentSpeed = 98.0;
        this.pos.copy(startPos);
        this.vel.copy(initDir).multiplyScalar(98.0);
      } else {
        this.cutsceneDur = 11.4;
        this._cutStartPos.copy(heroPos).addScaledVector(fwd, -340).addScaledVector(right, 108).add(new THREE.Vector3(0, 28, 0));
        this._cutMidPos.copy(heroPos).addScaledVector(fwd, -20).addScaledVector(right, 165).add(new THREE.Vector3(0, 18, 0));
        this._cutEndPos.copy(heroPos).addScaledVector(fwd, 500).addScaledVector(right, 65).add(new THREE.Vector3(0, -24, 0));
        this.pos.copy(this._cutStartPos);
        const initDir = this._cutMidPos.clone().sub(this._cutStartPos).normalize();
        this.yaw = Math.atan2(initDir.x, initDir.z);
        this.pitch = -Math.asin(THREE.MathUtils.clamp(initDir.y, -0.4, 0.4));
        this.roll = 0;
        this.vel.copy(initDir).multiplyScalar(54);
      }
      for (let t = 0; t < this.wakeTrails.length; t++) this.wakeTrails[t].init = false;
      if (this.serpentSpineTrails) for (let i = 0; i < this.serpentSpineTrails.length; i++) this.serpentSpineTrails[i].init = false;
      if (this.serpentSpineBlurBlades) for (let i = 0; i < this.serpentSpineBlurBlades.length; i++) this.serpentSpineBlurBlades[i].init = false;
      this.serpentRoot.visible = (this.activeBossType === 'serpent');
      this.sharkRoot.visible = (this.activeBossType === 'shark');
      this.root.visible = true;
    }

    getCutsceneCamera(outPos, outLook, heroPos) {
      if (!this.cutsceneActive || this.cutsceneBlend <= 0.002) return 0;
      const u = THREE.MathUtils.clamp(this.cutsceneTime / this.cutsceneDur, 0, 1);
      const anchor = heroPos || this._cutAnchorPos;
      const fwd = this._cutHeroFwd;
      const right = this._cutHeroRight;

      if (this.activeBossType === 'serpent') {
        const sRight = this._tmpRight.set(-fwd.z, 0, fwd.x).normalize();
        const headP = this.serpentHeadPos;
        const hFwd = this.serpentHeadDir.lengthSq() > 0.01 ? this.serpentHeadDir : fwd;
        const faceOffset = (this._serpentSnoutLen || 360.0) * 0.48;
        const realFacePos = headP.clone().addScaledVector(hFwd, faceOffset);

        const idealBodyAnchor = anchor.clone().addScaledVector(fwd, 260.0).addScaledVector(sRight, 180.0);
        let bestBodyPt = realFacePos.clone();
        let bestD2 = 1e12;
        if (this._serpentWorldPosCache && this._serpentWorldPosCache.length) {
          for (let ci = 0; ci < this._serpentWorldPosCache.length; ci++) {
            const pt = this._serpentWorldPosCache[ci];
            const along = (pt.x - anchor.x) * fwd.x + (pt.z - anchor.z) * fwd.z;
            if (along < 60.0) continue;
            const d2 = pt.distanceToSquared(idealBodyAnchor);
            if (d2 < bestD2) { bestD2 = d2; bestBodyPt.copy(pt); }
          }
        }

        // Fase 1 (0.00..0.34): começa perto do herói voando e a CÂMERA COMEÇA A SE AFASTAR suavemente!
        // Fase 2 (0.34..0.88): já afastada, a SERPENTE SUPER GIGANTE surge e desliza com leve tremor na câmera!
        const pullBack = THREE.MathUtils.smootherstep(u, 0.06, 0.48) * (1.0 - THREE.MathUtils.smootherstep(u, 0.84, 1.0));
        const bodyMix = THREE.MathUtils.smootherstep(u, 0.50, 0.72) * (1.0 - THREE.MathUtils.smootherstep(u, 0.86, 1.0));

        // Câmera panorâmica bem mais afastada para enquadrar o herói + o Verme Abissal colossal inteiro!
        const backDist = THREE.MathUtils.lerp(2.4, THREE.MathUtils.lerp(13.5, 19.5, bodyMix), pullBack);
        const camSideShift = THREE.MathUtils.lerp(-0.4, -6.8, pullBack);
        const upShift = THREE.MathUtils.lerp(0.45, THREE.MathUtils.lerp(2.4, 4.2, bodyMix), pullBack);
        outPos.copy(anchor)
          .addScaledVector(fwd, -backDist)
          .addScaledVector(sRight, camSideShift)
          .add(new THREE.Vector3(0, upShift, 0));

        // Leve tremor orgânico cinematográfico quando a serpente gigante rompe as nuvens (0.28..0.86)
        const tremorAmt = (this.cutsceneShake || 0);
        if (tremorAmt > 0.001) {
          const tt = this.cutsceneTime;
          outPos.x += (Math.sin(tt * 15.2) * 0.55 + Math.cos(tt * 24.6) * 0.45) * tremorAmt;
          outPos.y += (Math.cos(tt * 17.8) * 0.52 + Math.sin(tt * 29.1) * 0.48) * tremorAmt;
        }

        const heroLookDir = anchor.clone().addScaledVector(fwd, 28.0).add(new THREE.Vector3(0, 0.45, 0)).sub(outPos).normalize();
        const serpFocusWorld = realFacePos.clone().lerp(bestBodyPt, bodyMix);
        const serpDir = serpFocusWorld.clone().sub(outPos).normalize();
        const fwdDot = serpDir.dot(fwd);
        if (fwdDot < 0.42) {
          serpDir.addScaledVector(fwd, 0.42 - fwdDot).normalize();
        }
        const panWeight = 0.46 * THREE.MathUtils.smootherstep(u, 0.26, 0.46) * (1.0 - THREE.MathUtils.smootherstep(u, 0.84, 1.0));
        const lookDir = heroLookDir.lerp(serpDir, panWeight).normalize();
        outLook.copy(outPos).addScaledVector(lookDir, 42.0);
        return this.cutsceneBlend;
      }

      // Câmera cinematográfica do Tubarão KRAZOTH
      const p1 = anchor.clone().addScaledVector(fwd, 26).addScaledVector(right, -18).add(new THREE.Vector3(0, 6.5, 0));
      const p2 = anchor.clone().addScaledVector(fwd, -32).addScaledVector(right, -58).add(new THREE.Vector3(0, 24.0, 0));
      const p3 = anchor.clone().addScaledVector(fwd, -22).addScaledVector(right, -14).add(new THREE.Vector3(0, 10.0, 0));
      if (u < 0.5) outPos.lerpVectors(p1, p2, THREE.MathUtils.smoothstep(u, 0.0, 0.5));
      else outPos.lerpVectors(p2, p3, THREE.MathUtils.smoothstep(u, 0.5, 1.0));
      const headFocus = this.pos.clone().addScaledVector(fwd, 72).add(new THREE.Vector3(0, 16, 0));
      const blendHero = u < 0.14 ? (1.0 - u / 0.14) * 0.45 : (u > 0.86 ? ((u - 0.86) / 0.14) * 0.55 : 0.0);
      outLook.lerpVectors(headFocus, anchor.clone().add(new THREE.Vector3(0, 2.0, 0)), blendHero);
      return this.cutsceneBlend;
    }

    // =========================================================================
    // LOOP PRINCIPAL DE ATUALIZAÇÃO (SERPENTE SEM FIM & TUBARÃO BOCA FECHADA)
    // =========================================================================
    _pushSerpentHeadToPath(newHeadPos) {
      if (this.serpentPath.length < 2) {
        this.serpentPath.unshift(newHeadPos.clone());
        return;
      }
      // Atualiza a ponta móvel [0] e mede distância até o último ponto fixado [1] (assim nunca congela o rastro a 60fps!)
      this.serpentPath[0].copy(newHeadPos);
      const d = this.serpentPath[0].distanceTo(this.serpentPath[1]);
      if (d >= 45.0) {
        this.serpentPath.unshift(newHeadPos.clone());
        if (this.serpentPath.length > 820) this.serpentPath.pop();
        // Micro-suavização C² nos pontos internos recém-fixados (elimina qualquer quina!)
        const lim = Math.min(18, this.serpentPath.length - 2);
        for (let i = 2; i < lim; i++) {
          const prev = this.serpentPath[i - 1];
          const curr = this.serpentPath[i];
          const next = this.serpentPath[i + 1];
          curr.x = curr.x * 0.92 + (prev.x + next.x) * 0.04;
          curr.y = curr.y * 0.92 + (prev.y + next.y) * 0.04;
          curr.z = curr.z * 0.92 + (prev.z + next.z) * 0.04;
        }
      }
    }

    // =========================================================================
    // MOTOR DE ÁUDIO DINÂMICO 3D: RUGIDO REAL DA SERPENTE + TEMPESTADE/RAIOS DISTANTES EM JÚPITER!
    // =========================================================================
    _initAudioSystem() {
      this._audioMuted = false;
      this._audioCtx = null;
      this._roarBuffer = null;
      this._roarLoading = false;
      this._roarCooldown = 0;
      this._prevMouthRoarGate = false;
      this._thunderTimer = 4.2;
      this._prevFlashVal = 0;
      this._stormNodes = null;
      this._serpDroneNodes = null;

      if (typeof window !== 'undefined' && window.addEventListener) {
        const unlock = () => {
          this._ensureAudioContext();
          if (this._audioCtx && this._audioCtx.state === 'suspended' && !this._audioMuted) {
            this._audioCtx.resume().catch(() => {});
          }
        };
        window.addEventListener('pointerdown', unlock, { passive: true });
        window.addEventListener('keydown', unlock, { passive: true });
      }
    }

    setAudioMuted(muted) {
      this._audioMuted = Boolean(muted);
      if (this._audioCtx) {
        if (this._audioMuted && this._audioCtx.state === 'running') {
          this._audioCtx.suspend().catch(() => {});
        } else if (!this._audioMuted && this._audioCtx.state === 'suspended') {
          this._audioCtx.resume().catch(() => {});
        }
      }
    }

    _ensureAudioContext() {
      if (this._audioCtx) return this._audioCtx;
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return null;
      try {
        this._audioCtx = new AC();
      } catch (e) {
        return null;
      }
      this._loadSerpentRoarBuffer();
      this._buildContinuousJupiterAudio();
      return this._audioCtx;
    }

    _loadSerpentRoarBuffer() {
      if (this._roarBuffer || this._roarLoading || !this._audioCtx || typeof fetch === 'undefined') return;
      this._roarLoading = true;
      fetch('audio/serpent_roar.mp3?v=124')
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((ab) => {
          if (!ab || !this._audioCtx) return null;
          return this._audioCtx.decodeAudioData(ab);
        })
        .then((buf) => {
          this._roarLoading = false;
          if (buf) this._roarBuffer = buf;
        })
        .catch(() => { this._roarLoading = false; });
    }

    _buildContinuousJupiterAudio() {
      const ctx = this._audioCtx;
      if (!ctx || this._stormNodes) return;
      try {
        // Buffer de ruído marrom suave (4 segundos em loop) para vento/tempestade profunda de Júpiter!
        const len = ctx.sampleRate * 4;
        const nBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const ch = nBuf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          last = (last + 0.028 * w) / 1.028;
          ch[i] = Math.max(-1, Math.min(1, last * 3.4));
        }

        // Camada 1: Tempestade distante de Júpiter (grave + vento contínuo)
        const stormSrc = ctx.createBufferSource();
        stormSrc.buffer = nBuf;
        stormSrc.loop = true;
        const stormFilter = ctx.createBiquadFilter();
        stormFilter.type = 'lowpass';
        stormFilter.frequency.value = 260;
        const stormGain = ctx.createGain();
        stormGain.gain.value = 0.0;
        stormSrc.connect(stormFilter);
        stormFilter.connect(stormGain);
        stormGain.connect(ctx.destination);
        stormSrc.start();
        this._stormNodes = { src: stormSrc, filter: stormFilter, gain: stormGain, noiseBuf: nBuf };

        // Camada 2: Vento distorcido & pressão sub-grave ao se aproximar da cabeça/corpo da serpente!
        const windSrc = ctx.createBufferSource();
        windSrc.buffer = nBuf;
        windSrc.loop = true;
        const windFilter = ctx.createBiquadFilter();
        windFilter.type = 'bandpass';
        windFilter.frequency.value = 180;
        windFilter.Q.value = 1.4;
        const windGain = ctx.createGain();
        windGain.gain.value = 0.0;
        windSrc.connect(windFilter);
        windFilter.connect(windGain);
        windGain.connect(ctx.destination);
        windSrc.start();

        const subOsc = ctx.createOscillator();
        subOsc.type = 'sawtooth';
        subOsc.frequency.value = 42;
        const subFilter = ctx.createBiquadFilter();
        subFilter.type = 'lowpass';
        subFilter.frequency.value = 95;
        const subGain = ctx.createGain();
        subGain.gain.value = 0.0;
        subOsc.connect(subFilter);
        subFilter.connect(subGain);
        subGain.connect(ctx.destination);
        subOsc.start();
        this._serpDroneNodes = { windSrc, windFilter, windGain, subOsc, subFilter, subGain };
      } catch (e) {}
    }

    _playSerpentRoar(distToHead, panVal, boostMul) {
      const ctx = this._ensureAudioContext();
      if (!ctx || this._audioMuted || ctx.state !== 'running') return false;
      if (!this._roarBuffer) {
        this._loadSerpentRoarBuffer();
        return false;
      }
      try {
        const now = ctx.currentTime;
        // Proximidade extrema (< 260m): BEM ALTO e nítido (~1.0); longe (> 1200m): grave e abafado distante!
        const nearFrac = THREE.MathUtils.clamp(1.0 - Math.max(0, distToHead - 180.0) / 1450.0, 0.08, 1.0);
        const vol = Math.min(1.0, Math.pow(nearFrac, 1.25) * 0.96 * (boostMul || 1.0));

        const src = ctx.createBufferSource();
        src.buffer = this._roarBuffer;
        src.playbackRate.value = 0.88 + Math.random() * 0.12; // ligeiramente mais grave e colossal!

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(THREE.MathUtils.lerp(420, 5600, nearFrac * nearFrac), now);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(vol, now + 0.18);
        const dur = this._roarBuffer.duration / src.playbackRate.value;
        gain.gain.setValueAtTime(vol, now + Math.max(0.4, dur - 0.8));
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        src.connect(lp);
        if (ctx.createStereoPanner) {
          const pan = ctx.createStereoPanner();
          pan.pan.setValueAtTime(THREE.MathUtils.clamp(panVal || 0, -0.85, 0.85), now);
          lp.connect(pan);
          pan.connect(gain);
        } else {
          lp.connect(gain);
        }
        gain.connect(ctx.destination);
        src.start(now);
        return true;
      } catch (e) {
        return false;
      }
    }

    _playDistantThunder(strength, panVal) {
      const ctx = this._ensureAudioContext();
      if (!ctx || this._audioMuted || ctx.state !== 'running' || !this._stormNodes) return;
      try {
        const now = ctx.currentTime;
        const s = THREE.MathUtils.clamp(strength || 0.55, 0.15, 1.0);
        const dur = 3.2 + Math.random() * 2.4;

        // 1) Estalo distante de raio na camada alta das nuvens
        const crackSrc = ctx.createBufferSource();
        crackSrc.buffer = this._stormNodes.noiseBuf;
        const crackBp = ctx.createBiquadFilter();
        crackBp.type = 'bandpass';
        crackBp.frequency.setValueAtTime(480 + Math.random() * 320, now);
        crackBp.Q.value = 0.9;
        const crackG = ctx.createGain();
        crackG.gain.setValueAtTime(0.001, now);
        crackG.gain.linearRampToValueAtTime(0.18 * s, now + 0.04);
        crackG.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        crackSrc.connect(crackBp);
        crackBp.connect(crackG);

        // 2) Estrondo sub-grave de trovão rolando ao fundo distante de Júpiter!
        const rumSrc = ctx.createBufferSource();
        rumSrc.buffer = this._stormNodes.noiseBuf;
        rumSrc.loop = true;
        const rumLp = ctx.createBiquadFilter();
        rumLp.type = 'lowpass';
        rumLp.frequency.setValueAtTime(140 + s * 95, now);
        rumLp.frequency.exponentialRampToValueAtTime(42, now + dur);
        const rumG = ctx.createGain();
        rumG.gain.setValueAtTime(0.001, now);
        rumG.gain.linearRampToValueAtTime(0.36 * s, now + 0.25);
        rumG.gain.linearRampToValueAtTime(0.22 * s, now + dur * 0.45);
        rumG.gain.linearRampToValueAtTime(0.28 * s, now + dur * 0.62);
        rumG.gain.exponentialRampToValueAtTime(0.001, now + dur);
        rumSrc.connect(rumLp);
        rumLp.connect(rumG);

        let dest = ctx.destination;
        if (ctx.createStereoPanner) {
          const pan = ctx.createStereoPanner();
          pan.pan.setValueAtTime(THREE.MathUtils.clamp(panVal !== undefined ? panVal : (Math.random() * 1.4 - 0.7), -0.85, 0.85), now);
          pan.connect(ctx.destination);
          dest = pan;
        }
        crackG.connect(dest);
        rumG.connect(dest);
        crackSrc.start(now, Math.random() * 2.0, 0.52);
        rumSrc.start(now, Math.random() * 2.0, dur + 0.08);
      } catch (e) {}
    }

    _updateAudio(dt, elapsed, heroPos, intBlend, jupiterAtmo, camera) {
      if (this._roarCooldown > 0) this._roarCooldown = Math.max(0, this._roarCooldown - dt);
      if (intBlend < 0.06 || this._audioMuted) {
        if (this._stormNodes && this._audioCtx) {
          const now = this._audioCtx.currentTime;
          this._stormNodes.gain.gain.setTargetAtTime(0.0, now, 0.25);
        }
        if (this._serpDroneNodes && this._audioCtx) {
          const now = this._audioCtx.currentTime;
          this._serpDroneNodes.windGain.gain.setTargetAtTime(0.0, now, 0.25);
          this._serpDroneNodes.subGain.gain.setTargetAtTime(0.0, now, 0.25);
        }
        return;
      }
      const ctx = this._audioCtx;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const calm = jupiterAtmo ? (jupiterAtmo.calmZoneFactor || 0) : 0;

      // 1) Fundo dinâmico de tempestade distante em Júpiter (reduz suavemente na Área Calma mantendo o eco profundo!)
      if (this._stormNodes) {
        const gust = 0.78 + 0.22 * Math.sin(elapsed * 0.42) + 0.12 * Math.sin(elapsed * 1.15);
        const tgtStorm = intBlend * THREE.MathUtils.lerp(0.24, 0.075, calm) * gust;
        this._stormNodes.gain.gain.setTargetAtTime(tgtStorm, now, 0.30);
        this._stormNodes.filter.frequency.setTargetAtTime(THREE.MathUtils.lerp(280, 145, calm) + gust * 70, now, 0.35);
      }

      // 2) Trovões e raios distantes dinâmicos sincronizados com relâmpagos de Júpiter + horizonte distante da serpente!
      const flashNow = jupiterAtmo ? Math.max(jupiterAtmo.lightningFlash || 0, jupiterAtmo.lightningFlash2 || 0) : 0;
      if (flashNow > 0.55 && this._prevFlashVal <= 0.55) {
        this._playDistantThunder(THREE.MathUtils.lerp(0.82, 0.38, calm) * intBlend, (Math.random() * 1.4 - 0.7));
        this._thunderTimer = 4.5 + Math.random() * 5.0;
      }
      this._prevFlashVal = flashNow;
      this._thunderTimer -= dt;
      if (this._thunderTimer <= 0 && intBlend > 0.35) {
        this._thunderTimer = 5.5 + Math.random() * 6.5;
        this._playDistantThunder(THREE.MathUtils.lerp(0.55, 0.32, calm) * intBlend, (Math.random() * 1.5 - 0.75));
      }

      // 3) Dinâmica sonora da SERPENTE: rugido real BEM ALTO perto da cabeça + vento/sub-grave ao redor dela!
      if (this.activeBossType === 'serpent' && this.root.visible) {
        const distHead = heroPos ? this.serpentHeadPos.distanceTo(heroPos) : 9999;
        let pan = 0;
        if (camera && camera.matrixWorld) {
          const camRight = this._tmpV1.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
          const toHead = this._tmpV2.subVectors(this.serpentHeadPos, camera.position);
          if (toHead.lengthSq() > 1) {
            toHead.normalize();
            pan = THREE.MathUtils.clamp(toHead.dot(camRight), -0.85, 0.85);
          }
        }
        const headProx = THREE.MathUtils.clamp(1.0 - Math.max(0, distHead - 160.0) / 860.0, 0, 1);
        const bodyProx = this.playerProximity || 0;
        if (this._serpDroneNodes) {
          const wVol = intBlend * Math.max(headProx * 0.28, bodyProx * 0.26);
          const sVol = intBlend * (headProx * 0.16 + bodyProx * 0.10 + (this.serpentMouthOpen || 0) * headProx * 0.12);
          this._serpDroneNodes.windGain.gain.setTargetAtTime(wVol, now, 0.22);
          this._serpDroneNodes.windFilter.frequency.setTargetAtTime(160 + bodyProx * 260 + headProx * 190, now, 0.25);
          this._serpDroneNodes.subGain.gain.setTargetAtTime(sVol, now, 0.25);
          this._serpDroneNodes.subOsc.frequency.setTargetAtTime(38 + headProx * 14 + (this.serpentMouthOpen || 0) * 10, now, 0.25);
        }

        // Disparo do RUGIDO REAL (`serpent_roar.mp3`):
        // a) Na cutscene quando emerge; b) Bem alto ao aproximar da cabeça (< 520m); c) Ao abrir a boca soltando vapor!
        const mouthGate = (this.serpentMouthOpen || 0) > 0.62;
        const mouthJustOpened = mouthGate && !this._prevMouthRoarGate;
        this._prevMouthRoarGate = mouthGate;

        if (this.cutsceneActive && !this._cutRoarPlayed && this.cutsceneTime >= 2.0) {
          if (this._playSerpentRoar(240, pan, 1.05)) {
            this._cutRoarPlayed = true;
            this._roarCooldown = 7.5;
          }
        } else if (!this.cutsceneActive && this._roarCooldown <= 0) {
          if (distHead < 520.0) {
            if (this._playSerpentRoar(distHead, pan, 1.08)) this._roarCooldown = 6.2;
          } else if (mouthJustOpened && distHead < 1750.0) {
            if (this._playSerpentRoar(distHead, pan, 0.92)) this._roarCooldown = 7.8;
          }
        }
      } else if (this._serpDroneNodes) {
        this._serpDroneNodes.windGain.gain.setTargetAtTime(0.0, now, 0.25);
        this._serpDroneNodes.subGain.gain.setTargetAtTime(0.0, now, 0.25);
      }
    }

    update(dt, elapsed, heroPos, heroYaw, jupiterAtmo, camera, spaceCtx) {
      if (heroPos) {
        if (!this._lastHeroPos) this._lastHeroPos = heroPos.clone();
        else this._lastHeroPos.copy(heroPos);
      }
      const intBlend = jupiterAtmo ? (jupiterAtmo.interiorBlend || 0) : 0;
      const appBlend = jupiterAtmo ? (jupiterAtmo.approachBlend || 0) : 0;
      const spaceBlend = spaceCtx ? (spaceCtx.spaceBlend || 0) : (intBlend > 0.05 ? 1.0 : 0.0);
      const inDeepSpace = spaceCtx ? Boolean(spaceCtx.inDeepSpace) : false;
      const jupCenter = (spaceCtx && spaceCtx.jupCenter) ? spaceCtx.jupCenter : this._tmpJupCenter;
      const visJupCenter = (spaceCtx && spaceCtx.visJupCenter) ? spaceCtx.visJupCenter : null;
      const jupRad = (spaceCtx && spaceCtx.jupRad) ? spaceCtx.jupRad : 10200;
      const homeCenter = (spaceCtx && spaceCtx.homeCenter) ? spaceCtx.homeCenter : this._tmpHomeCenter;
      const homeRad = (spaceCtx && spaceCtx.homeRad) ? spaceCtx.homeRad : 3650;

      // Sincroniza flag loaded com o boss selecionado
      this.loaded = (this.activeBossType === 'serpent') ? this.serpentLoaded : this.sharkLoaded;
      if (!this.loaded && (spaceBlend > 0.12 || appBlend > 0.06 || intBlend > 0.04)) this.preload();

      // Domínio de cada Boss:
      // - Verme Abissal ('serpent'): Colosso cósmico fora de Júpiter — visível da superfície do planeta no horizonte espacial, alcançável no espaço e entrando periodicamente em órbita de Júpiter!
      // - Tubarão ('shark'): Permanece exclusivamente dentro da tempestade de Júpiter!
      const isSerpActive = this.activeBossType === 'serpent';
      const domainActive = isSerpActive
        ? (intBlend < 0.72)
        : (intBlend >= 0.04);

      if (!domainActive || !this.loaded) {
        this.root.visible = false;
        this.cutsceneActive = false;
        this.cutsceneBlend = 0;
        this.titleVisibleFrac = 0;
        this.playerProximity = 0;
        this.wakeDistort = 0;
        if (this.crimsonAuraLight) this.crimsonAuraLight.intensity = 0;
        if (!this.hasPlayedIntro && !isSerpActive) this.introWaitTimer = 0;
        if (!this._sleepCleaned) {
          this._sleepCleaned = true;
          if (jupiterAtmo && jupiterAtmo.updateBossInteraction) {
            jupiterAtmo.updateBossInteraction(dt, elapsed, heroPos, this.pos, this.vel, 150, false);
          }
          this._updateWakeAndClouds(dt, elapsed, 0);
          this._updateAudio(dt, elapsed, heroPos, 0, jupiterAtmo, camera);
        }
        return;
      }
      this._sleepCleaned = false;

      // Em Júpiter, 'uInterior' controla neblina densa de nuvem; no Espaço Sideral para o Verme Abissal = 0.0 (100% nítido sob luz solar!)
      const shaderInt = isSerpActive ? 0.0 : intBlend;
      this.shaderUniforms.uTime.value = elapsed;
      this.shaderUniforms.uInterior.value = shaderInt;
      const floorCloudY = (jupiterAtmo && jupiterAtmo.cloudFloorWorldY !== undefined) ? jupiterAtmo.cloudFloorWorldY : (heroPos.y - 175.0);
      const ceilCloudY  = (jupiterAtmo && jupiterAtmo.cloudCeilWorldY !== undefined)  ? jupiterAtmo.cloudCeilWorldY  : (heroPos.y + 175.0);
      const arenaMidY   = (floorCloudY + ceilCloudY) * 0.5;
      this.shaderUniforms.uCloudFloorY.value = floorCloudY;
      this.shaderUniforms.uCloudCeilY.value = ceilCloudY;
      this.shaderUniforms.uSubCloudDark.value = isSerpActive ? 0.0 : ((jupiterAtmo && jupiterAtmo.subCloudFactor) ? jupiterAtmo.subCloudFactor : 0.0);
      if (jupiterAtmo && jupiterAtmo.uniforms) {
        if (jupiterAtmo.uniforms.uStormShift && jupiterAtmo.uniforms.uStormShift.value) {
          this.shaderUniforms.uStormShift.value.copy(jupiterAtmo.uniforms.uStormShift.value);
        }
        this.shaderUniforms.uFlash.value = isSerpActive ? 0.0 : Math.max(jupiterAtmo.lightningFlash || 0, jupiterAtmo.lightningFlash2 || 0);
        if (jupiterAtmo.uniforms.uFlashPos && jupiterAtmo.uniforms.uFlashPos.value) {
          this.shaderUniforms.uFlashPos.value.copy(jupiterAtmo.uniforms.uFlashPos.value).add(heroPos);
        }
        const fc = jupiterAtmo.uniforms.uFlashColor && jupiterAtmo.uniforms.uFlashColor.value;
        if (fc) {
          if (fc.isColor) this.shaderUniforms.uFlashColor.value.copy(fc);
          else if (typeof fc.r === 'number') this.shaderUniforms.uFlashColor.value.setRGB(fc.r, fc.g, fc.b);
          else if (typeof fc.x === 'number') this.shaderUniforms.uFlashColor.value.setRGB(fc.x, fc.y, fc.z);
        }
      }

      // Para o Tubarão dentro de Júpiter: mantém espera/cutscene; para o Verme Abissal no Espaço: surge diretamente em vôo livre orbital sem prender o herói!
      if (!isSerpActive && !this.hasPlayedIntro) {
        this.root.visible = false;
        if (intBlend > 0.68) {
          this.introWaitTimer += dt;
          if (this.introWaitTimer >= this.introWaitDelay) {
            this._startIntroCutscene(heroPos, heroYaw);
          }
        }
        return;
      }
      if (isSerpActive && !this.hasPlayedIntro) {
        this.hasPlayedIntro = true;
        this.cutsceneActive = false;
        this.cutsceneBlend = 0;
        this.titleVisibleFrac = 0;
      }

      this.root.visible = true;
      this.serpentRoot.visible = isSerpActive;
      this.sharkRoot.visible = !isSerpActive;

      // =========================================================================
      // RAMO A: VERME ABISSAL CÓSMICO (VORYX — VAGANDO NO ESPAÇO & ENTRANDO NA ÓRBITA DE JÚPITER!)
      // =========================================================================
      if (isSerpActive) {
        if (!this.serpentPathSeeded) {
          // Nasce alto na órbita espacial externa (bem fora de Júpiter visível tanto na superfície quanto no espaço!)
          const spawnP = new THREE.Vector3(
            jupCenter.x - 8600,
            jupCenter.y + 7800,
            jupCenter.z - 5400
          );
          this._seedSerpentPath(spawnP, 1.95, spawnP.y);
          this._wormMode = 'jupiter_orbit_pass';
          this._wormModeDur = 16.0;
          this._wormModeTimer = 0;
          this._wormHasTarget = false;
        }
        let tgtX, tgtY, tgtZ, spdDesired = 740.0;
        let cutTurnBoost = false;
        let simDt = dt;
        if (this.cutsceneActive) {
          this.cutsceneTime += dt;
          const u = THREE.MathUtils.clamp(this.cutsceneTime / this.cutsceneDur, 0, 1);
          const fwdC = this._cutHeroFwd;
          const sRgt = this._tmpRight.set(-fwdC.z, 0, fwdC.x).normalize();
          this.cutsceneBodySpin = 0;

          // Ato 2 (u = 0.44..0.88): entra suavemente em CÂMERA LENTA (0.28x) mostrando todo o corpo gigante deslizando devagar!
          const slowEnvelope = THREE.MathUtils.smootherstep(u, 0.40, 0.50) * (1.0 - THREE.MathUtils.smootherstep(u, 0.82, 0.94));
          this.cutsceneTimeScale = THREE.MathUtils.lerp(1.0, 0.28, slowEnvelope);
          simDt = dt * this.cutsceneTimeScale;

          const headAlong = (this.serpentHeadPos.x - heroPos.x) * fwdC.x + (this.serpentHeadPos.z - heroPos.z) * fwdC.z;
          const headSide  = (this.serpentHeadPos.x - heroPos.x) * sRgt.x + (this.serpentHeadPos.z - heroPos.z) * sRgt.z;

          if (u < 0.34) {
            // Fase 1 (0.00..0.34): mostra o personagem voando e câmera se afastando enquanto o verme sobe oculto nas nuvens!
            const k1 = u / 0.34;
            const lookAhead = headAlong + 220.0;
            const guideLat = THREE.MathUtils.lerp(420.0, 320.0, k1);
            tgtX = heroPos.x + fwdC.x * lookAhead + sRgt.x * guideLat;
            tgtY = heroPos.y + THREE.MathUtils.lerp(-115.0, 24.0, THREE.MathUtils.smoothstep(k1, 0.35, 1.0));
            tgtZ = heroPos.z + fwdC.z * lookAhead + sRgt.z * guideLat;
            const targetAlong = THREE.MathUtils.lerp(-180.0, 25.0, k1);
            spdDesired = 22.0 + THREE.MathUtils.clamp((targetAlong - headAlong) * 1.15, 0.0, 96.0);
          } else if (u < 0.82) {
            // Fase 2 (0.34..0.82): com câmera panorâmica bem afastada, o Verme Abissal gigante varre os céus em câmera lenta!
            const kB = (u - 0.34) / 0.48;
            const lookAhead = THREE.MathUtils.lerp(290.0, 540.0, kB);
            const sweepLat = THREE.MathUtils.lerp(250.0, -450.0, kB);
            tgtX = heroPos.x + fwdC.x * lookAhead + sRgt.x * sweepLat;
            tgtY = heroPos.y + THREE.MathUtils.lerp(36.0, 12.0, kB);
            tgtZ = heroPos.z + fwdC.z * lookAhead + sRgt.z * sweepLat;
            spdDesired = 345.0;
          } else {
            // Fase 3 (0.82..1.00): vira suavemente para o horizonte e libera para jogar!
            const kTurn = (u - 0.82) / 0.18;
            cutTurnBoost = true;
            const turnAhead = headAlong + THREE.MathUtils.lerp(130.0, -40.0, kTurn);
            const turnRight = headSide - THREE.MathUtils.lerp(240.0, 640.0, kTurn);
            tgtX = heroPos.x + fwdC.x * turnAhead + sRgt.x * turnRight;
            tgtY = heroPos.y - 68.0 * kTurn;
            tgtZ = heroPos.z + fwdC.z * turnAhead + sRgt.z * turnRight;
            spdDesired = THREE.MathUtils.lerp(86.0, 102.0, kTurn);
          }

          // Revela a serpente nas nuvens SOMENTE após a câmera começar a se afastar (u >= 0.24)!
          this.serpentRoot.visible = (u >= 0.23);
          this.shaderUniforms.uReveal.value = THREE.MathUtils.smoothstep(u, 0.24, 0.40);
          this.cutsceneShake = THREE.MathUtils.smoothstep(u, 0.28, 0.42) * (1.0 - THREE.MathUtils.smoothstep(u, 0.78, 0.94)) * 0.022;
          if (!this._cutLightningTriggered && this.cutsceneTime >= 3.2 && jupiterAtmo && jupiterAtmo.triggerLightningBolt) {
            this._cutLightningTriggered = true;
            jupiterAtmo.triggerLightningBolt(0);
          }
          const fadeIn = THREE.MathUtils.smoothstep(u, 0.0, 0.08);
          const fadeOut = 1.0 - THREE.MathUtils.smoothstep(u, 0.88, 1.0);
          this.cutsceneBlend = fadeIn * fadeOut;
          const titleIn = THREE.MathUtils.smoothstep(u, 0.34, 0.44);
          const titleOut = 1.0 - THREE.MathUtils.smoothstep(u, 0.78, 0.90);
          this.titleVisibleFrac = titleIn * titleOut;
          if (this.cutsceneTime >= this.cutsceneDur) {
            this.cutsceneActive = false;
            this.cutsceneTimeScale = 1.0;
            this.cutsceneShake = 0;
            this.cutsceneBlend = 0;
            this.cutsceneBodySpin = 0;
            this.titleVisibleFrac = 0;
            this.serpentRoot.visible = true;
            this.shaderUniforms.uReveal.value = 1.0;
            this.serpentOrbitAngle = Math.atan2(this.serpentHeadPos.z - anc.z, this.serpentHeadPos.x - anc.x);
          }
        } else {
          this.cutsceneTimeScale = 1.0;
          this.cutsceneShake = 0;
          this.cutsceneBodySpin = 0;
          this.shaderUniforms.uReveal.value = 1.0;
          this.titleVisibleFrac = 0;
          this.cutsceneBlend = 0;

          // LOCOMOÇÃO CÓSMICA NO ESPAÇO SIDERAL (~26.9 km colossau): vaga entre planetas, cruza o horizonte e entra em órbita em Júpiter!
          this._wormModeTimer = (this._wormModeTimer || 0) + dt;
          const distTgt = this._wormHasTarget ? this._wormTarget.distanceTo(this.serpentHeadPos) : 0;
          const jupMidAnchor = jupCenter.clone().lerp(homeCenter, 0.35);
          if (this.serpentHeadPos.distanceTo(jupMidAnchor) > 46000) {
            const a = Math.random() * Math.PI * 2;
            const np = new THREE.Vector3(jupCenter.x + Math.cos(a) * (jupRad + 5200), jupCenter.y + 3200, jupCenter.z + Math.sin(a) * (jupRad + 5200));
            this._seedSerpentPath(np, a + Math.PI * 0.5, np.y);
            this._wormHasTarget = false;
          }

          if (!this._wormHasTarget || this._wormModeTimer >= this._wormModeDur || distTgt < 3400 || this._wormMode === 'jupiter_orbit_pass') {
            if (!this._wormHasTarget || this._wormModeTimer >= this._wormModeDur || distTgt < 3400) {
              this._wormCycleIdx = ((this._wormCycleIdx || 0) + 1) % 5;
              const modes = ['jupiter_orbit_pass', 'straight_cruise', 'barrel_roll', 'wide_roam', 'jupiter_orbit_pass'];
              this._wormMode = modes[this._wormCycleIdx];
              this._wormModeTimer = 0;
              this._wormHasTarget = true;

              const toJupX = jupCenter.x - this.serpentHeadPos.x;
              const toJupZ = jupCenter.z - this.serpentHeadPos.z;
              const distJup = this.serpentHeadPos.distanceTo(jupCenter);
              let nextYaw = this.serpentHeadYaw;
              let reachDist = 15500.0;
              let tgtAlt = this.serpentHeadPos.y;

              if (this._wormMode === 'jupiter_orbit_pass') {
                this._wormModeDur = 16.0 + Math.random() * 5.0;
                this._wormRollSpeed = ((this._wormCycleIdx % 2) === 0 ? 0.14 : -0.14);
                this._wormOrbitDir = ((this._wormCycleIdx % 2) === 0 ? 1 : -1);
              } else if (this._wormMode === 'straight_cruise') {
                this._wormModeDur = 9.5 + Math.random() * 4.5;
                this._wormRollSpeed = 0;
                reachDist = 18500.0 + Math.random() * 6500.0;
                nextYaw += (Math.random() - 0.5) * 0.55;
                tgtAlt = jupCenter.y + 2400 + (Math.random() - 0.5) * 6800.0;
              } else if (this._wormMode === 'barrel_roll') {
                this._wormModeDur = 7.5 + Math.random() * 3.0;
                this._wormRollSign = ((this._wormCycleIdx % 2) === 0 ? 1 : -1);
                this._wormRollSpeed = this._wormRollSign * (0.48 + Math.random() * 0.20);
                reachDist = 16500.0 + Math.random() * 4500.0;
                nextYaw += (Math.random() - 0.5) * 0.60;
                tgtAlt = this.serpentHeadPos.y + (Math.random() - 0.5) * 3200.0;
              } else {
                this._wormModeDur = 8.5 + Math.random() * 3.5;
                this._wormRollSpeed = 0;
                reachDist = 14800.0 + Math.random() * 5500.0;
                nextYaw += ((this._wormCycleIdx % 2) === 0 ? 1 : -1) * (0.78 + Math.random() * 0.60);
                tgtAlt = jupCenter.y + 2800 + (Math.random() - 0.5) * 5800.0;
              }

              if (this._wormMode !== 'jupiter_orbit_pass') {
                if (distJup > jupRad + 22000) {
                  nextYaw = Math.atan2(toJupX, toJupZ) + ((this._wormCycleIdx % 2) === 0 ? 0.55 : -0.55);
                }
                this._wormTarget.set(
                  this.serpentHeadPos.x + Math.sin(nextYaw) * reachDist,
                  tgtAlt,
                  this.serpentHeadPos.z + Math.cos(nextYaw) * reachDist
                );
              }
            }

            if (this._wormMode === 'jupiter_orbit_pass') {
              const rxJ = this.serpentHeadPos.x - jupCenter.x;
              const rzJ = this.serpentHeadPos.z - jupCenter.z;
              const curAng = Math.atan2(rzJ, rxJ);
              const dirOrb = this._wormOrbitDir || 1;
              const leadAng = curAng + dirOrb * 0.48;
              const orbR = jupRad + 6200.0 + Math.sin(elapsed * 0.30) * 1100.0;
              this._wormTarget.set(
                jupCenter.x + Math.cos(leadAng) * orbR,
                jupCenter.y + 2400.0 + Math.sin(elapsed * 0.22 + 0.6) * (jupRad * 0.36),
                jupCenter.z + Math.sin(leadAng) * orbR
              );
            }
          }

          const tgtStraight = (this._wormMode === 'straight_cruise' || this._wormMode === 'barrel_roll')
            ? 0.96
            : (this._wormMode === 'jupiter_orbit_pass' ? 0.62 : 0.35);
          this._wormStraightBlend = THREE.MathUtils.lerp(
            this._wormStraightBlend !== undefined ? this._wormStraightBlend : 0.78,
            tgtStraight,
            1 - Math.exp(-1.15 * dt)
          );
          this._wormRollActiveSpeed = THREE.MathUtils.lerp(this._wormRollActiveSpeed || 0, this._wormRollSpeed || 0, 1 - Math.exp(-1.8 * dt));
          this._wormRollAngle = (this._wormRollAngle || 0) + this._wormRollActiveSpeed * dt;

          tgtX = this._wormTarget.x;
          tgtY = this._wormTarget.y;
          tgtZ = this._wormTarget.z;
          spdDesired = (this._wormMode === 'straight_cruise')
            ? 880.0
            : (this._wormMode === 'jupiter_orbit_pass' ? 760.0 : 690.0);
        }

        // Steering natural + ANTIAUTOCOLISÃO contra o próprio corpo + ESCUDO PLANETÁRIO (nunca atravessa Júpiter ou Planeta!)
        const desired = this._tmpDir.set(tgtX - this.serpentHeadPos.x, (tgtY - this.serpentHeadPos.y) * 0.92, tgtZ - this.serpentHeadPos.z);
        if (desired.lengthSq() > 1) desired.normalize();

        let jupShieldUrgency = 0.0;
        const pushAwaySphere = (c, safeR, span, strength) => {
          const sx = this.serpentHeadPos.x - c.x, sy = this.serpentHeadPos.y - c.y, sz = this.serpentHeadPos.z - c.z;
          const sd = Math.hypot(sx, sy, sz) || 1;
          if (sd < safeR) {
            const p = THREE.MathUtils.clamp((safeR - sd) / span, 0, 2.6);
            jupShieldUrgency = Math.max(jupShieldUrgency, Math.min(1.0, p));
            desired.x += (sx / sd) * p * strength;
            desired.y += (sy / sd) * p * strength;
            desired.z += (sz / sd) * p * strength;
            desired.normalize();
          }
        };
        if (!this.cutsceneActive) {
          pushAwaySphere(jupCenter, jupRad + 5600.0, 2000.0, 3.8);
          if (visJupCenter && visJupCenter.distanceToSquared(jupCenter) > 40000) {
            pushAwaySphere(visJupCenter, jupRad + 5200.0, 2000.0, 3.8);
          }
          pushAwaySphere(homeCenter, homeRad + 4800.0, 1800.0, 3.6);
        }

        let selfAvoidAmt = 0.0;
        if (!this.cutsceneActive && this._serpentWorldPosCache && this._serpentWorldPosCache.length >= 16) {
          const hp = this.serpentHeadPos;
          const cpNow = Math.cos(this.serpentHeadPitch || 0);
          const fX = Math.sin(this.serpentHeadYaw || 0) * cpNow;
          const fY = -Math.sin(this.serpentHeadPitch || 0);
          const fZ = Math.cos(this.serpentHeadYaw || 0) * cpNow;
          const pX = hp.x + fX * 1450.0, pY = hp.y + fY * 1450.0, pZ = hp.z + fZ * 1450.0;
          let ax = 0, ay = 0, az = 0;
          for (let ci = 10; ci < this._serpentWorldPosCache.length; ci += 2) {
            const bp = this._serpentWorldPosCache[ci];
            const dx1 = hp.x - bp.x, dy1 = hp.y - bp.y, dz1 = hp.z - bp.z;
            const d1 = Math.hypot(dx1, dy1, dz1);
            const dx2 = pX - bp.x, dy2 = pY - bp.y, dz2 = pZ - bp.z;
            const d2 = Math.hypot(dx2, dy2, dz2);
            const dMin = Math.min(d1, d2);
            const nodeR = (this.serpentColliders && this.serpentColliders[ci]) ? this.serpentColliders[ci].r : 1150.0;
            const safeR = nodeR + 1850.0;
            if (dMin < safeR && dMin > 1.0) {
              const wAv = Math.pow((safeR - dMin) / safeR, 1.8);
              const inv = 1.0 / Math.max(1.0, d1);
              const ySep = (hp.y >= bp.y) ? 1.0 : -1.0;
              ax += dx1 * inv * wAv;
              ay += (dy1 * inv * 0.55 + ySep * 0.65) * wAv;
              az += dz1 * inv * wAv;
              selfAvoidAmt = Math.max(selfAvoidAmt, wAv);
            }
          }
          if (selfAvoidAmt > 0.01) {
            const aLen = Math.hypot(ax, ay, az) || 1;
            const blend = THREE.MathUtils.clamp(selfAvoidAmt * 2.4, 0, 1.0);
            desired.x += (ax / aLen) * blend * 2.2;
            desired.y += (ay / aLen) * blend * 1.6;
            desired.z += (az / aLen) * blend * 2.2;
            desired.normalize();
          }
        }

        const tgtYaw = Math.atan2(desired.x, desired.z);
        let dYaw = tgtYaw - this.serpentHeadYaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        const modeTurnBase = (this._wormMode === 'straight_cruise') ? 0.14 : ((this._wormMode === 'barrel_roll') ? 0.18 : 0.30);
        const maxYawRate = cutTurnBoost
          ? 0.68
          : (this.cutsceneActive ? 0.44 : Math.min(1.05, modeTurnBase + selfAvoidAmt * 0.36 + jupShieldUrgency * 0.55));
        const desYawVel = THREE.MathUtils.clamp(dYaw * 0.92, -maxYawRate, maxYawRate);
        this.serpentYawVel = THREE.MathUtils.lerp(this.serpentYawVel || 0, desYawVel, 1 - Math.exp(-2.6 * simDt));
        this.serpentHeadYaw += this.serpentYawVel * simDt;

        const tgtPitch = THREE.MathUtils.clamp(-Math.asin(THREE.MathUtils.clamp(desired.y, -0.56, 0.56)), -0.54, 0.54);
        const desPitchVel = THREE.MathUtils.clamp((tgtPitch - this.serpentHeadPitch) * 1.15, -0.45, 0.45);
        this.serpentPitchVel = THREE.MathUtils.lerp(this.serpentPitchVel || 0, desPitchVel, 1 - Math.exp(-2.2 * simDt));
        this.serpentHeadPitch = THREE.MathUtils.clamp(this.serpentHeadPitch + this.serpentPitchVel * simDt, -0.56, 0.56);

        this.serpentSpeed = THREE.MathUtils.lerp(this.serpentSpeed, spdDesired, 1 - Math.exp(-2.0 * simDt));
        const cp = Math.cos(this.serpentHeadPitch);
        this.vel.set(
          Math.sin(this.serpentHeadYaw) * cp * this.serpentSpeed,
          -Math.sin(this.serpentHeadPitch) * this.serpentSpeed,
          Math.cos(this.serpentHeadYaw) * cp * this.serpentSpeed
        );
        this.serpentHeadPos.addScaledVector(this.vel, simDt);
        // Piso sólido orbital: impede fisicamente a cabeça e os segmentos do corpo de perfurar Júpiter ou Planeta/Lua!
        const planetSpheres = [
          { c: jupCenter, r: jupRad + 3300.0 },
          { c: homeCenter, r: homeRad + 3200.0 },
        ];
        if (visJupCenter && visJupCenter.distanceToSquared(jupCenter) > 40000) {
          planetSpheres.push({ c: visJupCenter, r: jupRad + 3250.0 });
        }
        if (!this.cutsceneActive) {
          for (let ps = 0; ps < planetSpheres.length; ps++) {
            const sp = planetSpheres[ps];
            const jx = this.serpentHeadPos.x - sp.c.x, jy = this.serpentHeadPos.y - sp.c.y, jz = this.serpentHeadPos.z - sp.c.z;
            const dj = Math.hypot(jx, jy, jz) || 1;
            const hardMin = sp.r + 500.0;
            if (dj < hardMin) {
              this.serpentHeadPos.set(sp.c.x + (jx / dj) * hardMin, sp.c.y + (jy / dj) * hardMin, sp.c.z + (jz / dj) * hardMin);
            }
          }
        }
        this._pushSerpentHeadToPath(this.serpentHeadPos);
        this.pos.copy(this.serpentHeadPos);

        if (!this._hasPrevBossPos) {
          this._prevBossPos.copy(this.pos);
          this._hasPrevBossPos = true;
          this.backCarryDelta.set(0, 0, 0);
        } else {
          this.backCarryDelta.subVectors(this.pos, this._prevBossPos);
          if (this.backCarryDelta.lengthSq() > 25000) this.backCarryDelta.set(0, 0, 0);
          this._prevBossPos.copy(this.pos);
        }

        this._serpAnimTime = (this._serpAnimTime || 0) + simDt;
        const dHeroHead = heroPos ? this.serpentHeadPos.distanceTo(heroPos) : 1000;
        const farGroundLod = !this.cutsceneActive && ((!inDeepSpace && spaceBlend < 0.12) || dHeroHead > 5200.0);
        this._wormLodTick = ((this._wormLodTick || 0) + 1) % 3;
        if (!farGroundLod || this._wormLodTick === 0) {
          this._applySerpentSpinePose(this._serpAnimTime, heroPos, planetSpheres);
          this._syncColliders();
          const spaceFxBlend = Math.max(intBlend, 0.92);
          this._updateWakeAndClouds(farGroundLod ? simDt * 3.0 : simDt, this._serpAnimTime, spaceFxBlend);
        }
        if (this.crimsonAuraLight) {
          this.crimsonAuraLight.position.copy(this.serpentHeadPos);
          this.crimsonAuraLight.intensity = intBlend > 0.2 ? (intBlend * 2.0) : 0.0;
        }
        if (jupiterAtmo && jupiterAtmo.updateBossInteraction && intBlend > 0.25) {
          const nChain = this._serpentWorldPosCache.length;
          for (let s = 0; s < 8; s++) {
            const ci = Math.min(nChain - 1, Math.round((s / 7) * (nChain - 1)));
            this._serpInteractPts[s].copy(this._serpentWorldPosCache[ci] || this.serpentHeadPos);
          }
          jupiterAtmo.updateBossInteraction(simDt, this._serpAnimTime, heroPos, this.serpentHeadPos, this.vel, 185.0, true, this._serpInteractPts);
        } else if (jupiterAtmo && jupiterAtmo.updateBossInteraction) {
          jupiterAtmo.updateBossInteraction(simDt, this._serpAnimTime, heroPos, this.serpentHeadPos, this.vel, 150.0, false);
        }
      } else {
        // =========================================================================
        // RAMO B: TUBARÃO BOCA FECHADA (KRAZOTH — 480m)
        // =========================================================================
        if (this.cutsceneActive) {
          this.cutsceneTime += dt;
          const u = THREE.MathUtils.clamp(this.cutsceneTime / this.cutsceneDur, 0, 1);
          const inv = 1.0 - u;
          const prevPos = this._tmpP2.copy(this.pos);
          this.pos.set(
            inv * inv * this._cutStartPos.x + 2 * inv * u * this._cutMidPos.x + u * u * this._cutEndPos.x,
            inv * inv * this._cutStartPos.y + 2 * inv * u * this._cutMidPos.y + u * u * this._cutEndPos.y + Math.sin(u * Math.PI) * 8.0,
            inv * inv * this._cutStartPos.z + 2 * inv * u * this._cutMidPos.z + u * u * this._cutEndPos.z
          );
          const moveV = this._tmpDir.subVectors(this.pos, prevPos);
          const mLen = moveV.length();
          if (mLen > 0.001) {
            this.vel.copy(moveV).divideScalar(Math.max(0.008, dt));
            const tgtYaw = Math.atan2(moveV.x, moveV.z);
            let dY = tgtYaw - this.yaw;
            while (dY > Math.PI) dY -= Math.PI * 2;
            while (dY < -Math.PI) dY += Math.PI * 2;
            this.yaw += dY * (1 - Math.exp(-3.5 * dt));
            this.steerSmooth = THREE.MathUtils.lerp(this.steerSmooth, THREE.MathUtils.clamp(dY * 2.5, -1, 1), 1 - Math.exp(-4 * dt));
            const tgtPitch = -Math.asin(THREE.MathUtils.clamp(moveV.y / mLen, -0.35, 0.35));
            this.pitch = THREE.MathUtils.lerp(this.pitch, tgtPitch, 1 - Math.exp(-3.0 * dt));
          }
          this.roll = THREE.MathUtils.lerp(this.roll, -this.steerSmooth * 0.22, 1 - Math.exp(-2.8 * dt));
          this.shaderUniforms.uReveal.value = 0.40 + 0.60 * THREE.MathUtils.smoothstep(u, 0.0, 0.24);
          if (!this._cutLightningTriggered && this.cutsceneTime >= 1.8 && jupiterAtmo && jupiterAtmo.triggerLightningBolt) {
            this._cutLightningTriggered = true;
            jupiterAtmo.triggerLightningBolt(0);
          }
          const fadeIn = THREE.MathUtils.smoothstep(u, 0.0, 0.14);
          const fadeOut = 1.0 - THREE.MathUtils.smoothstep(u, 0.84, 1.0);
          this.cutsceneBlend = fadeIn * fadeOut;
          const titleIn = THREE.MathUtils.smoothstep(this.cutsceneTime, 2.0, 3.2);
          const titleOut = 1.0 - THREE.MathUtils.smoothstep(this.cutsceneTime, 7.6, 9.2);
          this.titleVisibleFrac = titleIn * titleOut;
          if (this.cutsceneTime >= this.cutsceneDur) {
            this.cutsceneActive = false;
            this.cutsceneBlend = 0;
            this.titleVisibleFrac = 0;
            this.shaderUniforms.uReveal.value = 1.0;
          }
        } else {
          this.shaderUniforms.uReveal.value = 1.0;
          this.titleVisibleFrac = 0;
          this.cutsceneBlend = 0;

          const dHero = this.pos.distanceTo(heroPos);
          if (!this.initializedInJupiter || dHero > 1450) {
            this.initializedInJupiter = true;
            const a = Math.random() * Math.PI * 2;
            this.pos.set(heroPos.x + Math.cos(a) * 520, heroPos.y - 120, heroPos.z + Math.sin(a) * 520);
            for (let t = 0; t < this.wakeTrails.length; t++) this.wakeTrails[t].init = false;
          }

          this.patrolTimer += dt;
          const modeDur = this.patrolMode === 'cloud_stalk' ? 22.0 : 24.0;
          if (this.patrolTimer >= modeDur) {
            this.patrolTimer = 0;
            this.patrolMode = this.patrolMode === 'cloud_stalk' ? 'storm_cruise' : 'cloud_stalk';
          }

          if (this.surgeState === 'cruise') {
            this.surgeTimer += dt;
            this.surgeLevel = THREE.MathUtils.lerp(this.surgeLevel || 0, 0.0, 1 - Math.exp(-3.2 * dt));
            this.barrelRollAngle = THREE.MathUtils.lerp(this.barrelRollAngle || 0, 0.0, 1 - Math.exp(-3.5 * dt));
            if (this.surgeTimer >= this.surgeCooldown) {
              this.surgeState = 'surge';
              this.surgeTimer = 0;
              this.surgeDur = 4.8 + Math.random() * 1.4;
              this.barrelRollDir = (Math.random() < 0.5 ? 1 : -1);
            }
          } else {
            this.surgeTimer += dt;
            const uS = THREE.MathUtils.clamp(this.surgeTimer / Math.max(1.0, this.surgeDur), 0, 1);
            const envS = Math.sin(uS * Math.PI);
            this.surgeLevel = THREE.MathUtils.lerp(this.surgeLevel || 0, Math.pow(envS, 0.65), 1 - Math.exp(-5.0 * dt));
            if (!this.playerOnBack && this.patrolMode !== 'cloud_stalk') {
              const rollU = THREE.MathUtils.smootherstep(uS, 0.12, 0.88);
              this.barrelRollAngle = rollU * Math.PI * 2.0 * this.barrelRollDir;
            } else {
              this.barrelRollAngle = THREE.MathUtils.lerp(this.barrelRollAngle || 0, 0.0, 1 - Math.exp(-3.5 * dt));
            }
            if (this.surgeTimer >= this.surgeDur) {
              this.surgeState = 'cruise';
              this.surgeTimer = 0;
              this.surgeCooldown = 10.5 + Math.random() * 5.0;
              this.barrelRollAngle = 0;
            }
          }

          this.orbitAngle += dt * (this.patrolMode === 'cloud_stalk' ? 0.075 : 0.062) * (1.0 + this.surgeLevel * 0.65);
          const orbitR = (this.patrolMode === 'cloud_stalk' ? 390.0 : 450.0) + Math.sin(elapsed * 0.14) * 110.0;
          let targetX = heroPos.x + Math.cos(this.orbitAngle) * orbitR;
          let targetZ = heroPos.z + Math.sin(this.orbitAngle) * orbitR;
          let targetY;
          if (this.patrolMode === 'cloud_stalk') {
            targetY = (heroPos.y - 227.0) + Math.sin(elapsed * 0.38) * 9.0;
          } else {
            targetY = heroPos.y + 8.0 + Math.sin(elapsed * 0.24) * 72.0;
            if (jupiterAtmo && jupiterAtmo.tornados && jupiterAtmo.tornados.length && (jupiterAtmo.calmZoneFactor || 0) < 0.5) {
              let bestT = null, bestD = 620;
              for (let i = 0; i < jupiterAtmo.tornados.length; i++) {
                const tn = jupiterAtmo.tornados[i];
                if (tn.breakState !== 'intact') continue;
                const tx = heroPos.x + tn.rx, tz = heroPos.z + tn.rz;
                const dT = Math.hypot(tx - this.pos.x, tz - this.pos.z);
                const dH = Math.hypot(tn.rx, tn.rz);
                if (dT < bestD && dH > 160 && dH < 720) { bestD = dT; bestT = tn; }
              }
              if (bestT) {
                targetX = THREE.MathUtils.lerp(targetX, heroPos.x + bestT.rx, 0.58);
                targetZ = THREE.MathUtils.lerp(targetZ, heroPos.z + bestT.rz, 0.58);
              }
            }
          }
          if (jupiterAtmo && jupiterAtmo.deepFloorY !== null && jupiterAtmo.deepFloorY !== undefined) {
            targetY = Math.max(targetY, jupiterAtmo.deepFloorY + 170.0);
          }

          const desired = this._tmpDir.set(targetX - this.pos.x, (targetY - this.pos.y) * 0.52, targetZ - this.pos.z);
          if (desired.lengthSq() > 1) desired.normalize();

          const tgtYaw = Math.atan2(desired.x, desired.z);
          let dYaw = tgtYaw - this.yaw;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2;
          const maxTurn = (0.58 + this.surgeLevel * 0.16) * dt;
          this.yaw += THREE.MathUtils.clamp(dYaw, -maxTurn, maxTurn);
          this.steerSmooth = THREE.MathUtils.lerp(this.steerSmooth, THREE.MathUtils.clamp(dYaw * 1.65, -1.0, 1.0), 1 - Math.exp(-3.0 * dt));

          const tailThrust = 0.5 + 0.5 * Math.pow(Math.abs(Math.sin((this.swimPhase || 0) - 2.4)), 1.4);
          const baseSpd = 33.0 + tailThrust * 15.0 + Math.abs(this.steerSmooth) * 5.5;
          const tgtSwimSpd = baseSpd + this.surgeLevel * 36.0;
          this.swimSpeed = THREE.MathUtils.lerp(this.swimSpeed, tgtSwimSpd, 1 - Math.exp(-2.8 * dt));

          const maxPitch = this.patrolMode === 'cloud_stalk' ? 0.34 : 0.40;
          const tgtPitch = THREE.MathUtils.clamp(-Math.asin(THREE.MathUtils.clamp(desired.y, -maxPitch, maxPitch)) + Math.sin(elapsed * 0.35) * 0.05, -maxPitch, maxPitch);
          this.pitch = THREE.MathUtils.lerp(this.pitch, tgtPitch, 1 - Math.exp(-2.0 * dt));
          const rollScale = this.patrolMode === 'cloud_stalk' ? 0.22 : (this.playerOnBack ? 0.18 : 0.42);
          const baseRoll = -this.steerSmooth * rollScale + Math.sin((this.swimPhase || 0) - 1.1) * 0.045;
          this.roll = THREE.MathUtils.lerp(this.roll, baseRoll + this.barrelRollAngle, 1 - Math.exp(-5.0 * dt));

          const cp = Math.cos(this.pitch);
          this.vel.set(
            Math.sin(this.yaw) * cp * this.swimSpeed,
            -Math.sin(this.pitch) * this.swimSpeed,
            Math.cos(this.yaw) * cp * this.swimSpeed
          );
          this.pos.addScaledVector(this.vel, dt);
        }

        if (!this._hasPrevBossPos) {
          this._prevBossPos.copy(this.pos);
          this._hasPrevBossPos = true;
          this.backCarryDelta.set(0, 0, 0);
        } else {
          this.backCarryDelta.subVectors(this.pos, this._prevBossPos);
          if (this.backCarryDelta.lengthSq() > 900) this.backCarryDelta.set(0, 0, 0);
          this._prevBossPos.copy(this.pos);
        }

        this.sharkRoot.position.copy(this.pos);
        this.sharkRoot.rotation.order = 'YXZ';
        this.sharkRoot.rotation.set(this.pitch, this.yaw, this.roll);
        this._animateSharkSwim(dt, elapsed);
        this._syncColliders();
        if (this.crimsonAuraLight) {
          this.crimsonAuraLight.position.copy(this.pos).add(new THREE.Vector3(0, 22, 0));
          this.crimsonAuraLight.intensity = intBlend * (3.4 + 0.8 * Math.sin(elapsed * 2.2));
        }
        this._updateWakeAndClouds(dt, elapsed, intBlend);
        if (jupiterAtmo && jupiterAtmo.updateBossInteraction) {
          jupiterAtmo.updateBossInteraction(dt, elapsed, heroPos, this.pos, this.vel, this.scale * 0.34, true);
        }
      }

      // 5) Proximidade, tremor leve ao fechar a cauda, borrão/vento distorcido e ÁUDIO DINÂMICO 3D!
      this.tailSnapPulse = Math.max(0.0, (this.tailSnapPulse || 0.0) - dt * 1.55);
      let minDist = this.pos.distanceTo(heroPos);
      for (let i = 0; i < this.colliders.length; i++) {
        const dC = this.colliders[i].pos.distanceTo(heroPos) - this.colliders[i].r;
        if (dC < minDist) minDist = dC;
      }
      const proxSpan = this.activeBossType === 'serpent' ? 2800.0 : 340.0;
      const rawProx = THREE.MathUtils.clamp(1.0 - minDist / proxSpan, 0, 1);
      const activeEnv = this.activeBossType === 'serpent' ? 1.0 : intBlend;
      this.playerProximity = THREE.MathUtils.lerp(this.playerProximity, rawProx * activeEnv, 1 - Math.exp(-4.0 * dt));
      if (this.activeBossType === 'serpent' && this.tailSnapPulse > 0.005) {
        const tLast = (this._serpentWorldPosCache && this._serpentWorldPosCache.length) ? this._serpentWorldPosCache[this._serpentWorldPosCache.length - 1] : this.pos;
        const dTailH = heroPos ? tLast.distanceTo(heroPos) : 12000;
        const tailProx = 0.25 + 0.75 * (1.0 - THREE.MathUtils.smoothstep(dTailH, 1200.0, 22000.0));
        this.tailSnapShake = this.tailSnapPulse * tailProx * 0.11;
      } else {
        this.tailSnapShake = 0.0;
      }
      const windDistortBoost = this.activeBossType === 'serpent'
        ? (0.045 + this.playerProximity * 0.85 + this.tailSnapPulse * 0.22)
        : (this.playerProximity * 0.60);
      this.wakeDistort = Math.min(1.0, windDistortBoost + (this.cutsceneActive ? 0.28 : 0.0));
      this._updateAudio(dt, elapsed, heroPos, intBlend, jupiterAtmo, camera);
    }
  }

  window.KrazothJupiterBoss = KrazothJupiterBoss;
})();
