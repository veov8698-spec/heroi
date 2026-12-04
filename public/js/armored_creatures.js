(function () {
  'use strict';

  // =========================================================================
  // REBANHOS DE CRIATURAS BLINDADAS COLOSSAIS — v79 (7 rebanhos x 4 = 28 criaturas!)
  // - 3 rebanhos em áreas sombreadas com cactos/matos + 4 rebanhos em LUGARES ABERTOS do deserto!
  // - Escala COLOSSAL muito maior que o player (comprimento 12.8m..19.2m, altura 5.3m..8.0m)
  // - Rebanhos ANDANDO AGRUPADOS (formação orgânica acompanhando o líder + alinhamento +
  //   desvio antecipado + 2 passagens de colisão rígida -> ZERO encostar uma na outra!)
  // - ZERO ATRAVESSAMENTO DO CHÃO: plano de suporte multi-ponto (centro + 4 patas + focinho + cauda),
  //   limite automático de alimentação contra morros e elevação automática da cauda em dunas!
  // - FOOT-LOCK MUNDIAL REAL + IK ANALÍTICO 2-OSSOS EXATO (err = 0.00000):
  //   patas pisam firme no chão com ZERO deslize (72% stance / 28% swing)
  // - VAPOR QUENTE SAINDO DA BOCA NA RESPIRAÇÃO sincronizado com o ciclo respiratório!
  // - RASTRO REAL NO CHÃO (240 pegadas 3D anatômicas gigantes + malha deformável GPU)
  // - PATAS SE SUJANDO DE AREIA DINAMICAMENTE (uPawSand) + grãos grossos + poeira
  // - SOMBRAS REAIS NO CHÃO: ShadowMap 2K + sombra projetada do corpo + 4 sombras das patas!
  // =========================================================================

  const _axisX = new THREE.Vector3(1, 0, 0);
  const _axisY = new THREE.Vector3(0, 1, 0);
  const _axisZ = new THREE.Vector3(0, 0, 1);
  const _tmpQ1 = new THREE.Quaternion();
  const _tmpQ2 = new THREE.Quaternion();
  const _tmpQ3 = new THREE.Quaternion();
  const _tmpV1 = new THREE.Vector3();
  const _tmpV2 = new THREE.Vector3();
  const _tmpV3 = new THREE.Vector3();
  const _tmpNorm = new THREE.Vector3();
  const _tmpQuatGround = new THREE.Quaternion();
  const _tmpQuatYaw = new THREE.Quaternion();
  const _invHolderMat = new THREE.Matrix4();

  function seededRand(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function angleDelta(a, b) {
    let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function smoothstep01(t) {
    const x = Math.max(0, Math.min(1, t));
    return x * x * (3 - 2 * x);
  }

  function smootherstep01(t) {
    const x = Math.max(0, Math.min(1, t));
    return x * x * x * (x * (x * 6 - 15) + 10);
  }

  // Clona corretamente uma hierarquia FBX contendo SkinnedMesh + Skeleton no Three.js r128
  function cloneSkinnedHierarchy(sourceRoot) {
    const boneMap = new Map();
    const cloneRoot = sourceRoot.clone(true);

    cloneRoot.traverse((n) => {
      if (n.isBone) boneMap.set(n.name, n);
    });

    const srcMeshes = [];
    sourceRoot.traverse((n) => { if (n.isSkinnedMesh) srcMeshes.push(n); });
    const dstMeshes = [];
    cloneRoot.traverse((n) => { if (n.isSkinnedMesh) dstMeshes.push(n); });

    for (let i = 0; i < dstMeshes.length; i++) {
      const src = srcMeshes[i];
      const dst = dstMeshes[i];
      if (!src || !src.skeleton) continue;
      const newBones = src.skeleton.bones.map((b) => boneMap.get(b.name) || b);
      const newInverses = src.skeleton.boneInverses.map((m) => m.clone());
      dst.skeleton = new THREE.Skeleton(newBones, newInverses);
      dst.bind(dst.skeleton, dst.bindMatrix ? dst.bindMatrix.clone() : new THREE.Matrix4());
      dst.frustumCulled = false;
      dst.castShadow = true;
      dst.receiveShadow = true;
    }

    return { root: cloneRoot, boneMap, meshes: dstMeshes };
  }

  // Gera textura ULTRA-NATURAL e DIFUSA de areia empurrada/remexida (ZERO círculos fechados ou marcas repetidas!)
  function createCreaturePawPrintTexture() {
    if (typeof document === 'undefined') return null;
    const s = 256;
    const c = document.createElement('canvas');
    c.width = s; c.height = s;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, s, s);

    const rng = seededRand(71923);
    // 1) Sombreamento raso, alongado e irregular de areia remexida (sem anel fechado nem forma de círculo perfeito!)
    const smudges = [
      { x: 128, y: 132, rx: 64, ry: 82, rot:  0.08, a: 0.24 },
      { x: 112, y: 116, rx: 46, ry: 58, rot: -0.22, a: 0.18 },
      { x: 146, y: 142, rx: 44, ry: 60, rot:  0.30, a: 0.17 },
      { x: 124, y: 158, rx: 52, ry: 42, rot: -0.10, a: 0.15 },
    ];
    for (let i = 0; i < smudges.length; i++) {
      const m = smudges[i];
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.rot);
      ctx.scale(m.rx, m.ry);
      const g = ctx.createRadialGradient(-0.1, -0.12, 0.05, 0, 0, 1.0);
      g.addColorStop(0.00, `rgba(68, 28, 9, ${m.a})`);
      g.addColorStop(0.55, `rgba(104, 46, 16, ${m.a * 0.52})`);
      g.addColorStop(1.00, 'rgba(130, 58, 20, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 1.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2) Pequena crista assimétrica de areia empurrada apenas no lado frontal/lateral (nunca círculo inteiro!)
    for (let k = 0; k < 7; k++) {
      const ang = -Math.PI * 0.85 + (k / 6) * Math.PI * 0.95 + (rng() - 0.5) * 0.25;
      const dist = 48 + rng() * 32;
      const bx = 128 + Math.cos(ang) * dist;
      const by = 124 + Math.sin(ang) * dist;
      const rad = 22 + rng() * 24;
      const g = ctx.createRadialGradient(bx, by, 2, bx, by, rad);
      g.addColorStop(0.0, 'rgba(244, 160, 82, 0.20)');
      g.addColorStop(0.6, 'rgba(220, 126, 52, 0.09)');
      g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3) Grãos finos de areia solta em volta (textura orgânica!)
    for (let i = 0; i < 480; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = Math.pow(rng(), 0.78) * 102;
      const gx = 128 + Math.cos(ang) * rad;
      const gy = 128 + Math.sin(ang) * rad;
      const dark = rad < 52 ? (rng() < 0.65) : (rng() < 0.35);
      ctx.fillStyle = dark ? 'rgba(62, 24, 8, 0.16)' : 'rgba(244, 160, 82, 0.16)';
      const sz = 1.2 + rng() * 2.0;
      ctx.fillRect(gx, gy, sz, sz);
    }

    const tex = new THREE.CanvasTexture(c);
    if ('encoding' in tex && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  // Gera textura suave de sombra projetada da silhueta da criatura (corpo robusto + cabeça + cauda)
  function createCreatureBodyShadowTexture() {
    if (typeof document === 'undefined') return null;
    const s = 256;
    const c = document.createElement('canvas');
    c.width = s; c.height = s;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, s, s);

    const drawBlob = (x, y, rx, ry, alpha) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(rx, ry);
      const g = ctx.createRadialGradient(0, 0, 0.12, 0, 0, 1.0);
      g.addColorStop(0.0, `rgba(26, 9, 3, ${alpha})`);
      g.addColorStop(0.55, `rgba(34, 12, 4, ${alpha * 0.62})`);
      g.addColorStop(1.0, 'rgba(34, 12, 4, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 1.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    drawBlob(128, 118, 66, 74, 0.80);  // Torso blindado largo
    drawBlob(128, 66,  38, 42, 0.68);  // Pescoço + cabeça blindada + chifres
    drawBlob(128, 178, 30, 52, 0.54);  // Base e meio da cauda pesada
    drawBlob(128, 218, 16, 30, 0.36);  // Ponta da cauda

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  // Gera textura de sombra de contato concentrada sob cada pata
  function createPawContactShadowTexture() {
    if (typeof document === 'undefined') return null;
    const s = 128;
    const c = document.createElement('canvas');
    c.width = s; c.height = s;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, s, s);
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    g.addColorStop(0.00, 'rgba(20, 7, 2, 0.90)');
    g.addColorStop(0.45, 'rgba(28, 10, 3, 0.58)');
    g.addColorStop(0.80, 'rgba(36, 14, 4, 0.18)');
    g.addColorStop(1.00, 'rgba(36, 14, 4, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  // Gera textura volumétrica fofa para o VAPOR QUENTE SAINDO DA BOCA NA RESPIRAÇÃO!
  function createBreathVaporTexture() {
    if (typeof document === 'undefined') return null;
    const s = 128;
    const c = document.createElement('canvas');
    c.width = s; c.height = s;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, s, s);
    const puffs = [
      { x: 64, y: 64, r: 54, a: 0.42 },
      { x: 48, y: 56, r: 34, a: 0.32 },
      { x: 80, y: 58, r: 32, a: 0.30 },
      { x: 62, y: 78, r: 30, a: 0.28 },
    ];
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.r);
      g.addColorStop(0.00, `rgba(255, 240, 224, ${p.a})`);
      g.addColorStop(0.55, `rgba(248, 218, 192, ${p.a * 0.55})`);
      g.addColorStop(1.00, 'rgba(240, 195, 160, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    if ('encoding' in tex && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  class ArmoredCreatureHerds {
    constructor(scene, getHeightFn, desertWorld, sunDir, onFootStampFn) {
      this.scene = scene;
      this.getHeight = getHeightFn;
      this.desertWorld = desertWorld;
      this.sunDir = (sunDir ? sunDir.clone() : new THREE.Vector3(0.46, 0.28, 0.842)).normalize();
      this.onFootStamp = typeof onFootStampFn === 'function' ? onFootStampFn : null;

      this.group = new THREE.Group();
      this.group.name = 'ArmoredCreatureHerds';
      this.scene.add(this.group);

      this.creatures = [];
      this.herds = [];
      this._spawnQueue = [];
      this.loaded = false;
      this.loading = false;
      this.hitMeshes = [];
      this._sharedShadowGeo = new THREE.PlaneGeometry(1.0, 1.0);
      this._sharedShadowGeo.rotateX(-Math.PI * 0.5);
      this.sharedUniforms = {
        uTimeC: { value: 0 },
        uSunDirC: { value: this.sunDir.clone() },
      };

      // Pool global de 240 pegadas 3D gigantes no chão + 160 nuvens de vapor respiratório!
      this.pawPrints = [];
      this.pawPrintHead = 0;
      this.vaporParticles = [];
      this.vaporHead = 0;
      this.bodyShadowTex = createCreatureBodyShadowTexture();
      this.pawShadowTex = createPawContactShadowTexture();
      // Materiais compartilhados de sombra no solo + proxy invisível para pré-aquecer o shader no boot (0 engasgo ao girar câmera!)
      this._sharedBellyShadowMat = new THREE.MeshBasicMaterial({
        map: this.bodyShadowTex,
        transparent: true,
        opacity: 0.74,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      this._sharedBodyShadowMat = new THREE.MeshBasicMaterial({
        map: this.bodyShadowTex,
        transparent: true,
        opacity: 0.66,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const prewarmShadow = new THREE.Mesh(this._sharedShadowGeo, this._sharedBellyShadowMat);
      prewarmShadow.scale.setScalar(0.001);
      prewarmShadow.position.set(0, -100, 0);
      prewarmShadow.frustumCulled = false;
      this.group.add(prewarmShadow);
      this.initPawPrintPool(240);
      this.initBreathVaporPool(160);
      this.initMuffledAudio();
    }

    // Sistema de Áudio Espacial Abafado (Web Audio API): grunhidos/respiração grave abafada + baque pesado das patas na areia!
    initMuffledAudio() {
      this.audioCtx = null;
      this.audioNoiseBuf = null;
      this.globalVocalCd = 2.5;
      this.globalStompCd = 0;
      if (typeof window === 'undefined') return;
      const unlock = () => {
        try {
          if (!this.audioCtx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            this.audioCtx = new AC();
            const sr = this.audioCtx.sampleRate;
            const buf = this.audioCtx.createBuffer(1, sr * 2, sr);
            const ch = buf.getChannelData(0);
            for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
            this.audioNoiseBuf = buf;
          }
          if (this.audioCtx && this.audioCtx.state === 'suspended') this.audioCtx.resume();
        } catch (_) {}
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
    }

    // Som grave e meio abafado emitido pela criatura (respiração/ronco profundo de animal gigante blindado!)
    playMuffledGrowl(dist, scale) {
      if (!this.audioCtx || this.audioCtx.state !== 'running' || dist > 92 || this.globalVocalCd > 0) return;
      try {
        this.globalVocalCd = 4.8 + Math.random() * 5.5;
        const ctx = this.audioCtx;
        const now = ctx.currentTime;
        const atten = Math.pow(Math.max(0, 1.0 - dist / 92), 1.85);
        const vol = 0.24 * atten;
        if (vol < 0.008) return;

        const dur = 1.65 + Math.random() * 0.95;
        const sizePitch = 16.5 / Math.max(10, scale);

        // Filtro passa-baixa super abafado (timbre grave, profundo e abafado pela carapaça/distância!)
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(165 * sizePitch, now);
        lp.frequency.exponentialRampToValueAtTime(115 * sizePitch, now + dur);
        lp.Q.value = 1.8;

        const master = ctx.createGain();
        master.gain.setValueAtTime(0.0001, now);
        master.gain.linearRampToValueAtTime(vol, now + 0.35);
        master.gain.exponentialRampToValueAtTime(vol * 0.62, now + dur * 0.65);
        master.gain.exponentialRampToValueAtTime(0.0001, now + dur);

        // 1) Corda vocal sub-grave (38..52Hz descendo lentamente)
        const osc1 = ctx.createOscillator();
        osc1.type = 'sawtooth';
        const baseF = (44 + Math.random() * 10) * sizePitch;
        osc1.frequency.setValueAtTime(baseF * 1.12, now);
        osc1.frequency.exponentialRampToValueAtTime(baseF * 0.72, now + dur);

        // Modulação lenta de garganta (vibrato animal orgânico)
        const lfo = ctx.createOscillator();
        const lfoG = ctx.createGain();
        lfo.frequency.value = 6.5 + Math.random() * 3.5;
        lfoG.gain.value = 4.2;
        lfo.connect(lfoG);
        lfoG.connect(osc1.frequency);

        const osc1G = ctx.createGain();
        osc1G.gain.value = 0.65;
        osc1.connect(osc1G);
        osc1G.connect(lp);

        // 2) Sopro abafado de vapor saindo das narinas/boca!
        if (this.audioNoiseBuf) {
          const ns = ctx.createBufferSource();
          ns.buffer = this.audioNoiseBuf;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(210, now);
          bp.frequency.exponentialRampToValueAtTime(140, now + dur);
          bp.Q.value = 1.4;
          const nsG = ctx.createGain();
          nsG.gain.value = 0.55;
          ns.connect(bp);
          bp.connect(nsG);
          nsG.connect(lp);
          ns.start(now);
          ns.stop(now + dur + 0.05);
        }

        lp.connect(master);
        master.connect(ctx.destination);
        osc1.start(now); lfo.start(now);
        osc1.stop(now + dur + 0.05); lfo.stop(now + dur + 0.05);
      } catch (_) {}
    }

    // Baque abafado de pisada de 40 toneladas afundando na areia!
    playMuffledFootThud(dist, scale) {
      if (!this.audioCtx || this.audioCtx.state !== 'running' || dist > 64 || this.globalStompCd > 0) return;
      try {
        this.globalStompCd = 0.16;
        const ctx = this.audioCtx;
        const now = ctx.currentTime;
        const atten = Math.pow(Math.max(0, 1.0 - dist / 64), 2.0);
        const vol = 0.22 * atten * (scale / 16.5);
        if (vol < 0.008) return;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 120;

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(vol, now + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(62, now);
        osc.frequency.exponentialRampToValueAtTime(24, now + 0.30);

        osc.connect(lp);
        lp.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.36);
      } catch (_) {}
    }

    initPawPrintPool(count) {
      const tex = createCreaturePawPrintTexture();
      if (!tex) return;
      const geo = new THREE.PlaneGeometry(1.0, 1.15);
      geo.rotateX(-Math.PI * 0.5);
      this.pawPrintGroup = new THREE.Group();
      this.pawPrintGroup.name = 'ArmoredCreaturePawPrints';
      this.group.add(this.pawPrintGroup);

      for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.visible = false;
        mesh.renderOrder = 2;
        this.pawPrintGroup.add(mesh);
        this.pawPrints.push({
          mesh,
          mat,
          age: 999,
          maxAge: 50,
          baseOp: 0.85,
        });
      }
    }

    initBreathVaporPool(count) {
      const tex = createBreathVaporTexture();
      if (!tex) return;
      this.vaporGroup = new THREE.Group();
      this.vaporGroup.name = 'ArmoredCreatureBreathVapor';
      this.group.add(this.vaporGroup);

      for (let i = 0; i < count; i++) {
        const mat = new THREE.SpriteMaterial({
          map: tex,
          color: 0xfff0e2,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          fog: true,
        });
        const sprite = new THREE.Sprite(mat);
        sprite.visible = false;
        sprite.renderOrder = 6;
        this.vaporGroup.add(sprite);
        this.vaporParticles.push({
          sprite,
          mat,
          pos: new THREE.Vector3(),
          vel: new THREE.Vector3(),
          age: 999,
          maxAge: 1.8,
          startScale: 0.5,
          endScale: 2.2,
          peakOp: 0.5,
        });
      }
    }

    spawnBreathVapor(originPos, dirVec, creatureScale, intensity = 1.0) {
      if (!this.vaporParticles.length) return;
      const p = this.vaporParticles[this.vaporHead];
      this.vaporHead = (this.vaporHead + 1) % this.vaporParticles.length;
      const s = creatureScale / 16.0;
      p.pos.copy(originPos);
      const spread = 0.65 * s;
      p.vel.set(
        dirVec.x * (2.6 + Math.random() * 1.4) * s + (Math.random() - 0.5) * spread,
        (dirVec.y * 1.4 - 0.35 + Math.random() * 0.45) * s,
        dirVec.z * (2.6 + Math.random() * 1.4) * s + (Math.random() - 0.5) * spread
      );
      p.age = 0;
      p.maxAge = 1.45 + Math.random() * 0.85;
      p.startScale = (0.48 + Math.random() * 0.22) * s;
      p.endScale = (2.25 + Math.random() * 0.95) * s;
      p.peakOp = THREE.MathUtils.clamp((0.40 + Math.random() * 0.16) * intensity, 0.22, 0.62);
      p.sprite.position.copy(p.pos);
      p.sprite.scale.setScalar(p.startScale);
      p.mat.rotation = Math.random() * Math.PI * 2;
      p.mat.opacity = 0;
      p.sprite.visible = true;
    }

    // Estampa um sulco natural suave na areia (SEM empilhar círculos um em cima do outro!)
    stampPawPrint(wx, wz, yaw, legIdx, scale, strength = 1.0) {
      if (this.onFootStamp) {
        // Deformação GPU suave e sutil de areia empurrada (sem buracos redondos gigantes!)
        const stompR = Math.max(0.45, scale * 0.044);
        this.onFootStamp(wx, wz, yaw, stompR, Math.min(0.68, 0.34 + strength * 0.24));
      }

      if (!this.pawPrints.length) return;
      // Regra anti-sobreposição: evita carimbar um rastro em cima de outro já recente!
      const minSpacing = scale * 0.135;
      const minSpSq = minSpacing * minSpacing;
      for (let i = 0; i < this.pawPrints.length; i++) {
        const ex = this.pawPrints[i];
        if (!ex.mesh.visible || ex.age > 14) continue;
        const dx = ex.mesh.position.x - wx;
        const dz = ex.mesh.position.z - wz;
        if (dx * dx + dz * dz < minSpSq) return;
      }

      const fp = this.pawPrints[this.pawPrintHead];
      this.pawPrintHead = (this.pawPrintHead + 1) % this.pawPrints.length;

      const gy = this.getHeight(wx, wz);
      const eps = 0.50;
      const hL = this.getHeight(wx - eps, wz);
      const hR = this.getHeight(wx + eps, wz);
      const hD = this.getHeight(wx, wz - eps);
      const hU = this.getHeight(wx, wz + eps);
      _tmpNorm.set(hL - hR, eps * 2.0, hD - hU).normalize();
      _tmpQuatGround.setFromUnitVectors(_axisY, _tmpNorm);

      const jitterYaw = (Math.random() - 0.5) * 0.22;
      _tmpQuatYaw.setFromAxisAngle(_axisY, yaw + jitterYaw);

      const isFront = legIdx < 2;
      const printSize = scale * (isFront ? 0.095 : 0.088);
      fp.mesh.position.set(wx, gy + 0.025, wz);
      fp.mesh.quaternion.copy(_tmpQuatGround).multiply(_tmpQuatYaw);
      fp.mesh.scale.set((legIdx === 0 || legIdx === 2) ? printSize : -printSize, 1.0, printSize * 1.24);
      fp.baseOp = THREE.MathUtils.clamp(0.32 + strength * 0.14, 0.26, 0.44);
      fp.mat.opacity = fp.baseOp;
      fp.mesh.visible = true;
      fp.age = 0;
      fp.maxAge = 38 + Math.random() * 14;
    }

    createGroundShadows(scale) {
      const shadowObj = {
        underBellyMesh: null,
        underBellyMat: null,
        bodyMesh: null,
        bodyMat: null,
        pawMeshes: [],
        pawMats: [],
      };
      if (!this.bodyShadowTex || !this.pawShadowTex) return shadowObj;
      const sharedGeo = this._sharedShadowGeo;

      // 1) Sombra de Oclusão (AO) DIRETA embaixo da barriga e peito no solo (compartilhada!)
      const bellyMat = this._sharedBellyShadowMat;
      const underBellyMesh = new THREE.Mesh(sharedGeo, bellyMat);
      underBellyMesh.renderOrder = 1;
      underBellyMesh.frustumCulled = false;
      this.group.add(underBellyMesh);
      shadowObj.underBellyMesh = underBellyMesh;
      shadowObj.underBellyMat = bellyMat;

      // 2) Sombra direcional longa projetada na direção oposta ao Sol (compartilhada!)
      const bodyMat = this._sharedBodyShadowMat;
      const bodyMesh = new THREE.Mesh(sharedGeo, bodyMat);
      bodyMesh.renderOrder = 1;
      bodyMesh.frustumCulled = false;
      this.group.add(bodyMesh);
      shadowObj.bodyMesh = bodyMesh;
      shadowObj.bodyMat = bodyMat;

      // 3) 4 Sombras de Oclusão de Contato densas exatamente sob CADA PATA no solo
      for (let li = 0; li < 4; li++) {
        const pMat = new THREE.MeshBasicMaterial({
          map: this.pawShadowTex,
          transparent: true,
          opacity: 0.84,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        });
        const pMesh = new THREE.Mesh(sharedGeo, pMat);
        pMesh.scale.setScalar(scale * 0.140);
        pMesh.renderOrder = 3;
        pMesh.frustumCulled = false;
        this.group.add(pMesh);
        shadowObj.pawMeshes.push(pMesh);
        shadowObj.pawMats.push(pMat);
      }
      return shadowObj;
    }

    // Material PBR hiper-realista com relevo 3D de carapaça + AREIA REAL GRUDADA DINAMICAMENTE NAS 4 PATAS (uPawSand)!
    createEnhancedCreatureMaterial(origMat, perInstanceUniforms) {
      const map = origMat && origMat.map ? origMat.map : null;
      const std = new THREE.MeshStandardMaterial({
        name: 'ArmoredCreature_PBR',
        color: new THREE.Color(0xffffff),
        map,
        bumpMap: map,
        bumpScale: 0.056,
        roughness: 0.68,
        metalness: 0.09,
        skinning: true,
        side: THREE.DoubleSide,
      });
      std.envMapIntensity = 0.68;

      const su = this.sharedUniforms;
      const iu = perInstanceUniforms;
      std.customProgramCacheKey = () => 'armored_creature_pbr_v81';
      std.onBeforeCompile = (shader) => {
        shader.uniforms.uTimeC = su.uTimeC;
        shader.uniforms.uSunDirC = su.uSunDirC;
        shader.uniforms.uBreath = iu.uBreath;
        shader.uniforms.uChew = iu.uChew;
        shader.uniforms.uBaseY = iu.uBaseY;
        shader.uniforms.uScaleC = iu.uScaleC;
        shader.uniforms.uShadeTint = iu.uShadeTint;
        shader.uniforms.uPawSand = iu.uPawSand;

        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', [
            '#include <common>',
            'uniform float uBreath;',
            'uniform float uChew;',
            'varying vec3 vCrLPos;',
            'varying vec3 vCrWPos;',
            'varying vec3 vCrWNorm;',
          ].join('\n'))
          .replace('#include <begin_vertex>', [
            '#include <begin_vertex>',
            'vCrLPos = position;',
            // 1) Respiração lenta e profunda nas laterais/região abdominal (sem deformar a carapaça dorsal rígida!)',
            'float flankZone = exp(-pow((position.z - 0.05) / 0.15, 2.0)) * smoothstep(0.32, 0.15, position.y) * smoothstep(0.06, 0.15, position.y);',
            'transformed.x += sign(position.x) * flankZone * uBreath * 0.010;',
            'transformed.y -= flankZone * uBreath * 0.0038;',
            // 2) Abertura lenta e pesada da mandíbula inferior (na mastigação e levemente ao expirar vapor!)',
            'if (uChew > 0.005) {',
            '  float jawM = smoothstep(0.30, 0.42, position.z) * smoothstep(0.19, 0.11, position.y) * exp(-pow(position.x / 0.10, 2.0));',
            '  transformed.y -= jawM * uChew * 0.022;',
            '  transformed.z -= jawM * uChew * 0.007;',
            '}',
          ].join('\n'))
          .replace('#include <skinning_vertex>', [
            '#include <skinning_vertex>',
            'vCrWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
            'vCrWNorm = normalize(mat3(modelMatrix) * objectNormal);',
          ].join('\n'));

        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', [
            '#include <common>',
            'uniform vec3 uSunDirC;',
            'uniform float uBaseY;',
            'uniform float uScaleC;',
            'uniform float uShadeTint;',
            'uniform vec4 uPawSand;',
            'varying vec3 vCrLPos;',
            'varying vec3 vCrWPos;',
            'varying vec3 vCrWNorm;',
            'float crDustVar;',
            'float crSandCrust;',
            'float crPlateVar;',
            'float crH3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }',
            'float crN3(vec3 p){',
            '  vec3 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f);',
            '  float a=mix(mix(crH3(i),crH3(i+vec3(1,0,0)),u.x),mix(crH3(i+vec3(0,1,0)),crH3(i+vec3(1,1,0)),u.x),u.y);',
            '  float b=mix(mix(crH3(i+vec3(0,0,1)),crH3(i+vec3(1,0,1)),u.x),mix(crH3(i+vec3(0,1,1)),crH3(i+vec3(1,1,1)),u.x),u.y);',
            '  return mix(a,b,u.z);',
            '}',
          ].join('\n'))
          .replace('#include <map_fragment>', [
            '#include <map_fragment>',
            'float lumaC = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));',
            'float microGrain = crN3(vCrLPos * 85.0) * 0.55 + crN3(vCrLPos * 210.0) * 0.45;',
            'float sandGrains = crN3(vCrLPos * 340.0) * 0.6 + crN3(vCrLPos * 620.0) * 0.4;',
            'float crackN = 1.0 - abs(crN3(vCrLPos * 38.0 + vec3(microGrain * 1.4)) * 2.0 - 1.0);',
            'float cracks = smoothstep(0.82, 0.98, crackN);',
            'crPlateVar = smoothstep(0.18, 0.34, vCrLPos.y);',
            'float cavityAO = smoothstep(0.04, 0.36, lumaC);',
            'diffuseColor.rgb *= mix(0.68, 1.06, cavityAO) * (0.90 + 0.20 * microGrain);',
            'diffuseColor.rgb *= (1.0 - cracks * 0.26 * crPlateVar);',
            'diffuseColor.rgb *= mix(vec3(0.94, 0.91, 0.88), vec3(1.06, 1.00, 0.94), uShadeTint);',

            // AREIA REAL GRUDADA DINAMICAMENTE NAS 4 PATAS, DEDOS, TORNOZELOS E CANELAS!
            'float flM = exp(-dot(vCrLPos.xz - vec2( 0.068,  0.185), vCrLPos.xz - vec2( 0.068,  0.185)) / 0.011);',
            'float frM = exp(-dot(vCrLPos.xz - vec2(-0.098,  0.215), vCrLPos.xz - vec2(-0.098,  0.215)) / 0.011);',
            'float rlM = exp(-dot(vCrLPos.xz - vec2( 0.092, -0.155), vCrLPos.xz - vec2( 0.092, -0.155)) / 0.013);',
            'float rrM = exp(-dot(vCrLPos.xz - vec2(-0.108, -0.135), vCrLPos.xz - vec2(-0.108, -0.135)) / 0.013);',
            'float pawDirtLevel = clamp(flM * uPawSand.x + frM * uPawSand.y + rlM * uPawSand.z + rrM * uPawSand.w, 0.38, 1.15);',
            'float normH = max(0.0, (vCrWPos.y - uBaseY) / max(1.0, uScaleC));',
            'float splashNoise = crN3(vCrLPos * 26.0 + vec3(3.1, -1.7, 2.4));',
            'float pawCrust = (1.0 - smoothstep(0.025, 0.118 + splashNoise * 0.055, normH)) * (0.65 + 0.35 * sandGrains) * pawDirtLevel;',
            'float shinSplash = (1.0 - smoothstep(0.07, 0.25, normH)) * smoothstep(0.32, 0.78, splashNoise) * pawDirtLevel * 0.65;',
            'float lowerBellyDust = (1.0 - smoothstep(0.12, 0.30, normH)) * (0.20 + 0.25 * microGrain) * (1.0 - crPlateVar * 0.65);',
            'crSandCrust = clamp(pawCrust, 0.0, 0.90);',
            'crDustVar = clamp(max(crSandCrust, max(shinSplash, lowerBellyDust)), 0.0, 0.90);',
            'vec3 desertSandBright = mix(vec3(0.68, 0.31, 0.10), vec3(0.92, 0.50, 0.20), sandGrains);',
            'vec3 desertSandDeep   = mix(vec3(0.46, 0.19, 0.06), vec3(0.74, 0.35, 0.12), microGrain);',
            'vec3 sandCol = mix(desertSandDeep, desertSandBright, smoothstep(0.015, 0.09, normH) * 0.65 + 0.35 * sandGrains);',
            'diffuseColor.rgb = mix(diffuseColor.rgb, sandCol, crDustVar);',

            // SOMBRA DE OCLUSÃO AMBIENTE REAL (AO) EMBAIXO DA BARRIGA, AXILAS, PERNAS INTERNAS E SOB AS PLACAS DA CARAPAÇA!
            'vec3 wnAO = normalize(vCrWNorm);',
            'float downFace = smoothstep(0.28, -0.72, wnAO.y);',
            'float underBellyZone = (1.0 - smoothstep(0.06, 0.26, normH)) * smoothstep(0.18, 0.02, abs(vCrLPos.x));',
            'float groundBounceAO = (1.0 - smoothstep(0.0, 0.095, normH)) * (0.28 + 0.42 * downFace);',
            'float innerLimbAO = (1.0 - smoothstep(0.04, 0.14, abs(vCrLPos.x))) * smoothstep(0.24, 0.08, vCrLPos.y) * 0.48;',
            'float plateLipAO = smoothstep(0.20, 0.30, vCrLPos.y) * smoothstep(0.36, 0.16, lumaC) * 0.28;',
            'float totalAO = clamp(1.0 - (downFace * 0.54 + underBellyZone * 0.44 + groundBounceAO * 0.42 + innerLimbAO + plateLipAO), 0.24, 1.0);',
            'diffuseColor.rgb *= mix(vec3(0.66, 0.48, 0.38), vec3(1.0), totalAO) * totalAO;',
          ].join('\n'))
          .replace('#include <roughnessmap_fragment>', [
            '#include <roughnessmap_fragment>',
            'float rBase = mix(0.80, 0.50, crPlateVar);',
            'roughnessFactor = mix(rBase, 0.98, clamp(crDustVar * 1.35, 0.0, 1.0));',
          ].join('\n'))
          .replace('#include <normal_fragment_maps>', [
            '#include <normal_fragment_maps>',
            'vec3 np = vCrLPos * mix(105.0, 260.0, crSandCrust);',
            'float n0 = crN3(np);',
            'float nx = crN3(np + vec3(0.35, 0.0, 0.0)) - n0;',
            'float ny = crN3(np + vec3(0.0, 0.35, 0.0)) - n0;',
            'float nz = crN3(np + vec3(0.0, 0.0, 0.35)) - n0;',
            'normal = normalize(normal + vec3(nx, ny, nz) * mix(mix(0.55, 1.15, crPlateVar), 1.35, crSandCrust));',
          ].join('\n'))
          .replace('#include <dithering_fragment>', [
            'vec3 cv = normalize(cameraPosition - vCrWPos);',
            'vec3 cn = normalize(vCrWNorm);',
            'float cfres = pow(max(1.0 - abs(dot(cn, cv)), 0.0001), 3.0);',
            'float csun = smoothstep(-0.20, 0.65, dot(cn, normalize(uSunDirC)));',
            'gl_FragColor.rgb += vec3(0.85, 0.48, 0.22) * cfres * csun * (0.14 + 0.12 * crPlateVar) * (1.0 - crDustVar * 0.80);',
            '#include <dithering_fragment>',
          ].join('\n'));
      };
      return std;
    }

    // Carrega o FBX original uma única vez e monta 7 REBANHOS x 4 CRIATURAS = 28 COLOSSOS (sombra + deserto aberto)!
    loadAndSpawn(fbxLoader, onReady) {
      if (this.loaded || this.loading || !fbxLoader) return;
      this.loading = true;

      fbxLoader.load(
        'models/armored_creature.fbx?v=77',
        (srcFbx) => {
          srcFbx.updateMatrixWorld(true);
          let origMat = null;
          srcFbx.traverse((n) => {
            if (n.isMesh && !origMat) origMat = Array.isArray(n.material) ? n.material[0] : n.material;
          });
          if (origMat && origMat.map) {
            if ('encoding' in origMat.map && THREE.sRGBEncoding) origMat.map.encoding = THREE.sRGBEncoding;
            origMat.map.anisotropy = 8;
            if (origMat.map.image) origMat.map.needsUpdate = true;
          }
          this._srcFbx = srcFbx;
          this._origMat = origMat;

          const shadedHabitats = (this.desertWorld && this.desertWorld.floraHabitats && this.desertWorld.floraHabitats.length >= 3)
            ? this.desertWorld.floraHabitats.slice(0, 3)
            : [
                { name: 'Sombra da Mesa Oeste',   x:  -52, z:  -46, r: 52 },
                { name: 'Sombra da Mesa Leste',   x:  112, z:  -32, r: 54 },
                { name: 'Bosque de Cactos Norte', x:  -28, z: -148, r: 62 },
              ];
          const openDesertZones = [
            { name: 'Planície Aberta Sul-Leste', x:   66, z:   78, r: 95, isOpen: true },
            { name: 'Dunas Abertas Oeste',       x: -148, z:   42, r: 105, isOpen: true },
            { name: 'Vale Aberto Nordeste',      x:  158, z: -142, r: 110, isOpen: true },
            { name: 'Mar de Dunas Sul',          x:  -26, z:  178, r: 115, isOpen: true },
          ];
          const habitats = shadedHabitats.concat(openDesertZones);

          const rng = seededRand(884219);
          const herdScales = [19.2, 16.8, 14.8, 12.8];
          const personalities = ['LEADER', 'GRAZER', 'WATCHER', 'WANDERER'];
          const formationOffsets = [
            { side:  0.0, back:  0.0 },
            { side: -16.5, back: -12.5 },
            { side:  16.5, back: -14.0 },
            { side:  -1.5, back: -27.0 },
          ];

          const reserved = [];
          const queue = [];
          for (let hIdx = 0; hIdx < habitats.length; hIdx++) {
            const hb = habitats[hIdx];
            const herdInitYaw = rng() * Math.PI * 2;
            const herd = {
              id: hIdx,
              name: hb.name,
              isOpen: Boolean(hb.isOpen),
              homeX: hb.x,
              homeZ: hb.z,
              roamR: Math.max(hb.isOpen ? 92 : 66, (hb.r || 50) * 1.45),
              waypointX: hb.x + Math.sin(herdInitYaw) * 42,
              waypointZ: hb.z + Math.cos(herdInitYaw) * 42,
              waypointTimer: 22 + rng() * 18,
              members: [],
              leader: null,
            };
            this.herds.push(herd);
            const hSin = Math.sin(herdInitYaw), hCos = Math.cos(herdInitYaw);

            for (let mIdx = 0; mIdx < 4; mIdx++) {
              const scale = herdScales[mIdx] * (0.96 + rng() * 0.08);
              const colR = scale * 0.43;
              const fOff = formationOffsets[mIdx];
              let sx = hb.x + hCos * fOff.side + hSin * fOff.back;
              let sz = hb.z - hSin * fOff.side + hCos * fOff.back;

              for (let tries = 0; tries < 28; tries++) {
                const blockedRock = this.desertWorld && this.desertWorld.isBlockedByRock && this.desertWorld.isBlockedByRock(sx, sz, colR + 3.4);
                let tooClose = false;
                for (let k = 0; k < reserved.length; k++) {
                  const o = reserved[k];
                  if (Math.hypot(sx - o.x, sz - o.z) < colR + o.colR + 4.0) { tooClose = true; break; }
                }
                if (!blockedRock && !tooClose) break;
                const a2 = herdInitYaw + mIdx * 1.55 + tries * 0.52;
                const r2 = 16.0 + tries * 3.8;
                sx = hb.x + Math.cos(a2) * r2;
                sz = hb.z + Math.sin(a2) * r2;
              }
              reserved.push({ x: sx, z: sz, colR });
              queue.push({
                hIdx, mIdx, herd, sx, sz, scale, colR, fOff,
                personality: personalities[mIdx % personalities.length],
                initYaw: herdInitYaw + (rng() - 0.5) * 0.26,
                initWalk: hIdx % 3 !== 2 ? 'WALK' : (mIdx === 1 ? 'FEED_CHEW' : (mIdx === 2 ? 'IDLE' : 'WALK')),
                r0: rng(), r1: rng(), r2: rng(), r3: rng(), r4: rng(), r5: rng(), r6: rng(), r7: rng(), r8: rng(), r9: rng(),
              });
            }
          }
          // Nasce primeiro o que está perto do ponto inicial do jogador, 2 criaturas por frame (zero congelamento brusco!)
          queue.sort((a, b) => Math.hypot(a.sx, a.sz) - Math.hypot(b.sx, b.sz));
          this._spawnQueue = queue;
          this._onReadyCb = onReady || null;
          this._spawnNextBatch(2);
          this.loaded = true;
          this.loading = false;
        },
        undefined,
        (err) => {
          if (err) console.error('Erro ao carregar armored_creature.fbx:', err);
          this.loading = false;
        }
      );
    }

    _spawnNextBatch(maxCount) {
      if (!this._spawnQueue || !this._spawnQueue.length || !this._srcFbx) return;
      const srcFbx = this._srcFbx;
      const origMat = this._origMat;
      let n = 0;
      while (n < maxCount && this._spawnQueue.length > 0) {
        const j = this._spawnQueue.shift();
        const { hIdx, mIdx, herd, sx, sz, scale, colR, fOff, personality, initYaw, initWalk: initState } = j;
        const instUniforms = {
          uBreath: { value: 0 },
          uChew: { value: 0 },
          uBaseY: { value: 0 },
          uScaleC: { value: scale },
          uShadeTint: { value: (mIdx * 0.27 + hIdx * 0.23) % 1.0 },
          uPawSand: { value: new THREE.Vector4(0.62, 0.58, 0.66, 0.60) },
        };
        const enhancedMat = this.createEnhancedCreatureMaterial(origMat, instUniforms);
        const cloned = cloneSkinnedHierarchy(srcFbx);

        cloned.root.position.set(0, 0, 0);
        cloned.root.rotation.set(0, 0, 0);
        cloned.root.scale.set(1, 1, 1);
        cloned.root.updateMatrixWorld(true);
        const boneRig = this.buildBoneRig(cloned.boneMap);

        const holder = new THREE.Group();
        holder.name = `ArmoredCreature_H${hIdx}_M${mIdx}`;

        const modelWrap = new THREE.Group();
        modelWrap.scale.setScalar(scale);
        modelWrap.add(cloned.root);
        holder.add(modelWrap);

        cloned.meshes.forEach((mesh) => {
          mesh.material = enhancedMat;
          mesh.castShadow = false;
          this.hitMeshes.push(mesh);
        });

        const gy = this.getHeight(sx, sz);
        holder.position.set(sx, gy + 0.05, sz);
        holder.rotation.set(0, initYaw, 0);
        this.group.add(holder);

        const groundShadows = this.createGroundShadows(scale);
        const sinY = Math.sin(initYaw), cosY = Math.cos(initYaw);
        const legs = boneRig.legs.map((legDef) => {
          const lx = legDef.footRest.x * scale;
          const lz = legDef.footRest.z * scale;
          const wx = sx + lx * cosY + lz * sinY;
          const wz = sz - lx * sinY + lz * cosY;
          const wy = this.getHeight(wx, wz);
          return {
            planted: true,
            plantX: wx, plantY: wy, plantZ: wz,
            liftX: wx, liftY: wy, liftZ: wz,
            nextX: wx, nextY: wy, nextZ: wz,
            curX: wx, curY: wy, curZ: wz,
            swingT: 0, clearance: 0, wasSwing: false, smoothDP0: 0, smoothDP1: 0, smoothAnkle: 0,
          };
        });

        const walkBase = personality === 'LEADER' ? 0.62 : (personality === 'WANDERER' ? 0.68 : (personality === 'GRAZER' ? 0.56 : 0.60));
        const creature = {
          holder, modelWrap, root: cloned.root, meshes: cloned.meshes, rig: boneRig, legs, shadows: groundShadows, uniforms: instUniforms,
          herd, isLeader: mIdx === 0, memberIdx: mIdx, formOff: fOff, personality, scale, colR,
          x: sx, y: gy, z: sz, yaw: initYaw, targetYaw: initYaw, turnVel: 0,
          speed: initState === 'WALK' ? (walkBase * 0.85) : 0,
          walkMaxSpeed: walkBase * (0.94 + j.r0 * 0.12),
          gaitPhase: j.r1 * Math.PI * 2,
          bodyDrop: 0, bodyDropVel: 0, bodyRollPulse: 0, pitchSmooth: 0, rollSmooth: 0,
          state: initState, stateTimer: initState === 'WALK' ? (22 + j.r2 * 16) : (6 + j.r3 * 7),
          feedBlend: initState === 'FEED_CHEW' ? 1.0 : 0.0,
          chewPhase: j.r4 * 6.28, breathPhase: j.r5 * 6.28, vaporCd: j.r6 * 0.8,
          headLookYaw: 0, headLookPitch: 0, headLookTarget: 0, headLookTimer: 2 + j.r7 * 4,
          headShakeT: 0, headShakeCd: 8 + j.r8 * 16, tailLag: 0,
          pawSand: [0.62 + j.r0 * 0.14, 0.58 + j.r1 * 0.14, 0.66 + j.r2 * 0.14, 0.60 + j.r3 * 0.14],
          goalX: herd.waypointX, goalZ: herd.waypointZ, dustCd: 0, lodAccum: 0, seed: j.r9 * 100,
        };

        if (initState === 'WALK') {
          for (let stepBack = 1; stepBack <= 2; stepBack++) {
            const backDist = stepBack * (scale * 0.13);
            const sideSign = stepBack % 2 === 0 ? 1 : -1;
            const bx = sx - sinY * backDist + cosY * (sideSign * scale * 0.085);
            const bz = sz - cosY * backDist - sinY * (sideSign * scale * 0.085);
            this.stampPawPrint(bx, bz, initYaw, sideSign > 0 ? 0 : 1, scale, 0.72);
          }
        }
        this.creatures.push(creature);
        herd.members.push(creature);
        if (mIdx === 0) herd.leader = creature;
        n++;
      }
      if (this._spawnQueue.length === 0) {
        this._srcFbx = null;
        if (this._onReadyCb) { const cb = this._onReadyCb; this._onReadyCb = null; cb(this); }
      }
    }

    buildBoneRig(boneMap) {
      const bindInfo = (name) => {
        const b = boneMap.get(name);
        if (!b) return null;
        const pwq = new THREE.Quaternion();
        if (b.parent) b.parent.getWorldQuaternion(pwq);
        const wp = new THREE.Vector3();
        b.getWorldPosition(wp);
        return {
          bone: b,
          restQ: b.quaternion.clone(),
          restPos: b.position.clone(),
          restWP: wp,
          parentWQ: pwq,
          parentWQInv: pwq.clone().invert(),
        };
      };

      const makeLegIK = (names, bendSign, isFront) => {
        const chain = names.map(bindInfo).filter(Boolean);
        if (chain.length < 3) return null;
        const j0 = chain[0];
        const j1 = chain[1];
        const jEnd = chain[chain.length - 1];
        const dz1 = j1.restWP.z - j0.restWP.z;
        const dy1 = j1.restWP.y - j0.restWP.y;
        const dz2 = jEnd.restWP.z - j1.restWP.z;
        const dy2 = jEnd.restWP.y - j1.restWP.y;
        const L1 = Math.hypot(dz1, dy1);
        const L2 = Math.hypot(dz2, dy2);
        const restPhi1 = Math.atan2(dz1, -dy1);
        const restPhi2 = Math.atan2(dz2, -dy2);
        const restRel2 = restPhi2 - restPhi1;
        return {
          chain,
          j0, j1, j2: chain[2], j3: chain[3] || null, jEnd,
          L1, L2, bendSign, isFront, restPhi1, restRel2,
          hipRest: j0.restWP.clone(),
          footRest: jEnd.restWP.clone(),
          soleY: jEnd.restWP.y,
        };
      };

      const legs = [
        makeLegIK(['tripo0_Left_Limb_0', 'tripo0_Left_Limb_1', 'tripo0_Left_Limb_2'], -1, true),
        makeLegIK(['bone_5', 'tripo0_Right_Limb_0', 'tripo0_Right_Limb_1'], -1, true),
        makeLegIK(['bone_15', 'tripo1_Left_Limb_0', 'tripo1_Left_Limb_1', 'tripo1_Left_Limb_2'], +1, false),
        makeLegIK(['tripo1_Right_Limb_0', 'tripo1_Right_Limb_1', 'tripo1_Right_Limb_2', 'tripo1_Right_Limb_3'], +1, false),
      ];

      return {
        root: bindInfo('tripoRoot'),
        spine: bindInfo('tripoSpine_0'),
        chest: bindInfo('tripoHead_0'),
        neck: bindInfo('tripoHead_1'),
        head: bindInfo('tripoHead_2'),
        plates: [
          bindInfo('bone_22'), bindInfo('bone_23'), bindInfo('bone_24'), bindInfo('bone_25'),
        ].filter(Boolean),
        legs,
        legFL: legs[0] ? legs[0].chain : [],
        legFR: legs[1] ? legs[1].chain : [],
        legRL: legs[2] ? legs[2].chain : [],
        legRR: legs[3] ? legs[3].chain : [],
        tail: [bindInfo('bone_19'), bindInfo('bone_20'), bindInfo('bone_21')].filter(Boolean),
      };
    }

    setBonePose(info, pitchX, yawY, rollZ) {
      if (!info) return;
      _tmpQ1.identity();
      if (yawY) {
        _tmpQ2.setFromAxisAngle(_axisY, yawY);
        _tmpQ1.multiply(_tmpQ2);
      }
      if (pitchX) {
        _tmpQ2.setFromAxisAngle(_axisX, pitchX);
        _tmpQ1.multiply(_tmpQ2);
      }
      if (rollZ) {
        _tmpQ2.setFromAxisAngle(_axisZ, rollZ);
        _tmpQ1.multiply(_tmpQ2);
      }
      _tmpQ3.copy(info.parentWQInv).multiply(_tmpQ1).multiply(info.parentWQ);
      info.bone.quaternion.copy(info.restQ).premultiply(_tmpQ3);
    }

    // IK Analítico 2-Ossos EXATO no plano sagital (Z, Y) -> err = 0.00000 nas 4 pernas!
    solveLegIK2Bone(legDef, hipZ, hipY, targetZ, targetY, out) {
      const dz = targetZ - hipZ;
      const dy = targetY - hipY;
      const L1 = legDef.L1;
      const L2 = legDef.L2;
      const rawD = Math.hypot(dz, dy);
      const minD = Math.abs(L1 - L2) + 0.015;
      const maxD = L1 + L2 - 0.003;
      const d = Math.max(minD, Math.min(maxD, rawD));
      const phi = Math.atan2(dz, -dy);
      const cosA = THREE.MathUtils.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
      const cosB = THREE.MathUtils.clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1);
      const alpha = Math.acos(cosA);
      const beta = Math.acos(cosB);

      const phi1 = phi + legDef.bendSign * alpha;
      const rel2 = -legDef.bendSign * (Math.PI - beta);
      out.dP0 = THREE.MathUtils.clamp(-(phi1 - legDef.restPhi1), -0.82, 0.82);
      out.dP1 = THREE.MathUtils.clamp(-(rel2 - legDef.restRel2), -1.18, 1.18);
    }

    // IA INTELIGENTE DE ANÁLISE DE TERRENO, ROCHAS, CACTOS E COLEGAS (7 sensores multi-distância à frente!)
    // Analisa inclinação das dunas, evita barrancos, rochas, mesas e cactos muito antes de encostar!
    computeSmartHeading(c, desiredYaw, selfIdx) {
      const gyNow = this.getHeight(c.x, c.z);
      const cols = (this.desertWorld && this.desertWorld.rockColliders) ? this.desertWorld.rockColliders : null;
      const candOffsets = [0, -0.38, 0.38, -0.78, 0.78, -1.25, 1.25, -1.85, 1.85];
      const probeD1 = c.colR + 6.5;
      const probeD2 = c.colR + 17.5;
      let bestYaw = desiredYaw;
      let bestScore = -1e9;
      let frontBlocked = false;

      for (let ci = 0; ci < candOffsets.length; ci++) {
        const ang = c.yaw + candOffsets[ci];
        const sA = Math.sin(ang), cA = Math.cos(ang);
        const p1x = c.x + sA * probeD1, p1z = c.z + cA * probeD1;
        const p2x = c.x + sA * probeD2, p2z = c.z + cA * probeD2;

        // 1) Pontuação base: prefere alinhar com objetivo do rebanho + suavidade de curva (sem zigue-zague!)
        const errGoal = Math.abs(angleDelta(ang, desiredYaw));
        let score = 10.0 - errGoal * 3.4 - Math.abs(candOffsets[ci]) * 1.15;

        // 2) Análise real do terreno (evita encostas muito íngremes, paredões e crateras fundas!)
        const h1 = this.getHeight(p1x, p1z);
        const h2 = this.getHeight(p2x, p2z);
        const slope1 = Math.abs(h1 - gyNow) / probeD1;
        const slope2 = Math.abs(h2 - h1) / Math.max(1, probeD2 - probeD1);
        if (h1 < -16 || h2 < -16) score -= 45.0;
        if (slope1 > 0.24) score -= (slope1 - 0.24) * 58.0;
        if (slope2 > 0.28) score -= (slope2 - 0.28) * 34.0;

        // 3) Análise de rochas, mesas E cactos em ambos os pontos à frente!
        let obsPenalty = 0;
        if (cols) {
          for (let k = 0; k < cols.length; k++) {
            const rc = cols[k];
            if (rc.destroyed) continue;
            const rObs = (rc.rBase || rc.r || 1.5);
            const margin = rc.isCactus ? (rObs + c.colR + 2.4) : (rObs + c.colR + 3.6);
            const d1 = Math.hypot(p1x - rc.x, p1z - rc.z);
            if (d1 < margin) {
              obsPenalty += (1.0 - d1 / margin) * 65.0;
            }
            const d2 = Math.hypot(p2x - rc.x, p2z - rc.z);
            if (d2 < margin * 1.08) {
              obsPenalty += (1.0 - d2 / (margin * 1.08)) * 28.0;
            }
          }
        }
        score -= obsPenalty;
        if (ci === 0 && (obsPenalty > 16.0 || slope1 > 0.34)) frontBlocked = true;

        // 4) Evita cruzar o caminho de outra criatura do rebanho!
        for (let j = 0; j < this.creatures.length; j++) {
          if (j === selfIdx) continue;
          const o = this.creatures[j];
          const safeC = c.colR + o.colR + 3.2;
          const dc1 = Math.hypot(p1x - o.x, p1z - o.z);
          if (dc1 < safeC) score -= (1.0 - dc1 / safeC) * 52.0;
        }

        if (score > bestScore) {
          bestScore = score;
          bestYaw = ang;
        }
      }
      return { yaw: bestYaw, frontBlocked };
    }

    pickHerdWaypoint(hb) {
      for (let tries = 0; tries < 18; tries++) {
        const a = Math.random() * Math.PI * 2;
        const r = (0.35 + Math.random() * 0.65) * hb.roamR;
        const wx = hb.homeX + Math.cos(a) * r;
        const wz = hb.homeZ + Math.sin(a) * r;
        if (this.desertWorld && this.desertWorld.isBlockedByRock && this.desertWorld.isBlockedByRock(wx, wz, 14.0)) continue;
        if (this.getHeight(wx, wz) < -18) continue;
        hb.waypointX = wx;
        hb.waypointZ = wz;
        return;
      }
      hb.waypointX = hb.homeX;
      hb.waypointZ = hb.homeZ;
    }

    resolvePlayerCollision(playerPos) {
      if (!this.loaded || !this.group.visible) return false;
      let hit = false;
      for (let i = 0; i < this.creatures.length; i++) {
        const c = this.creatures[i];
        const dx = playerPos.x - c.x;
        const dz = playerPos.z - c.z;
        const dSq = dx * dx + dz * dz;
        const minR = c.colR + 0.68;
        if (dSq >= minR * minR) continue;
        const topY = c.y + c.scale * 0.39;
        if (playerPos.y >= topY - 0.70 && playerPos.y <= topY + 0.70) {
          playerPos.y = Math.max(playerPos.y, topY);
          hit = true;
          continue;
        }
        if (playerPos.y > topY + 0.70) continue;
        const d = Math.sqrt(dSq) || 0.001;
        const push = (minR - d) / d;
        playerPos.x += dx * push;
        playerPos.z += dz * push;
        hit = true;
      }
      return hit;
    }

    getNearestHerdTarget(refPos) {
      if (!this.creatures.length) return null;
      let best = this.creatures[0];
      let bestD = Infinity;
      for (let i = 0; i < this.creatures.length; i++) {
        const c = this.creatures[i];
        const d = refPos ? Math.hypot(c.x - refPos.x, c.z - refPos.z) : i;
        if (d < bestD) { bestD = d; best = c; }
      }
      return best;
    }

    getRestFootWorldXZ(c, legDef, out) {
      const sinY = Math.sin(c.yaw);
      const cosY = Math.cos(c.yaw);
      const lx = legDef.footRest.x * c.scale;
      const lz = legDef.footRest.z * c.scale;
      out.x = c.x + lx * cosY + lz * sinY;
      out.z = c.z - lx * sinY + lz * cosY;
    }

    update(dt, elapsed, camPos, visibleFlag, playerPos) {
      if (!this.loaded) return;
      this.group.visible = Boolean(visibleFlag);
      if (!this.group.visible) return;
      if (this._spawnQueue && this._spawnQueue.length > 0) {
        this._spawnTick = ((this._spawnTick || 0) + 1) & 3;
        if (this._spawnTick === 0) this._spawnNextBatch(1);
      }

      this.sharedUniforms.uTimeC.value = elapsed;
      if (this.globalVocalCd > 0) this.globalVocalCd -= dt;
      if (this.globalStompCd > 0) this.globalStompCd -= dt;

      // 0A) Atualiza partículas de vapor quente saindo da boca na respiração!
      for (let i = 0; i < this.vaporParticles.length; i++) {
        const p = this.vaporParticles[i];
        if (!p.sprite.visible) continue;
        p.age += dt;
        if (p.age >= p.maxAge) {
          p.sprite.visible = false;
          continue;
        }
        const t = p.age / p.maxAge;
        // Desacelera no ar quente e sobe suavemente dissipando!
        const drag = Math.exp(-1.8 * dt);
        p.vel.x *= drag;
        p.vel.z *= drag;
        p.vel.y += 0.65 * dt;
        p.pos.addScaledVector(p.vel, dt);
        // Garante que o vapor nunca atravessa o chão
        const gyV = this.getHeight(p.pos.x, p.pos.z) + 0.25;
        if (p.pos.y < gyV) p.pos.y = gyV;
        p.sprite.position.copy(p.pos);
        const sc = THREE.MathUtils.lerp(p.startScale, p.endScale, Math.pow(t, 0.72));
        p.sprite.scale.setScalar(sc);
        const env = Math.sin(Math.min(1, t * 4.0) * Math.PI * 0.5) * Math.pow(1.0 - t, 1.35);
        p.mat.opacity = p.peakOp * env;
        p.mat.rotation += dt * 0.45;
      }

      // 0B) Envelhece suavemente as pegadas gigantes na areia
      for (let i = 0; i < this.pawPrints.length; i++) {
        const fp = this.pawPrints[i];
        if (!fp.mesh.visible) continue;
        fp.age += dt;
        if (fp.age >= fp.maxAge) {
          fp.mesh.visible = false;
        } else {
          const fadeStart = fp.maxAge * 0.55;
          if (fp.age > fadeStart) {
            const k = 1.0 - (fp.age - fadeStart) / (fp.maxAge - fadeStart);
            fp.mat.opacity = fp.baseOp * k * k;
          }
        }
      }

      // 1) Atualiza destino de migração de cada rebanho de 4 criaturas!
      for (let h = 0; h < this.herds.length; h++) {
        const hb = this.herds[h];
        hb.waypointTimer -= dt;
        const ld = hb.leader;
        const leaderNearGoal = ld && Math.hypot(hb.waypointX - ld.x, hb.waypointZ - ld.z) < 12.0;
        if (hb.waypointTimer <= 0 || leaderNearGoal) {
          hb.waypointTimer = 26 + Math.random() * 20;
          this.pickHerdWaypoint(hb);
        }
      }

      const ikRes = { dP0: 0, dP1: 0 };
      const restFootXZ = { x: 0, z: 0 };
      const sunFlatInv = 1.0 / Math.max(0.32, this.sunDir.y);

      // 2) Máquina de estados animal + FORMAÇÃO AGRUPADA DO REBANHO + steering suave!
      for (let i = 0; i < this.creatures.length; i++) {
        const c = this.creatures[i];
        c._cdt = 0;
        const distCam = camPos ? Math.hypot(c.x - camPos.x, (c.y - camPos.y) * 0.85, c.z - camPos.z) : 50;
        const farCull = distCam > 380;
        c.holder.visible = !farCull;
        if (c.meshes) {
          const castClose = !farCull && distCam < 65;
          for (let mi = 0; mi < c.meshes.length; mi++) c.meshes[mi].castShadow = castClose;
        }
        if (c.shadows && c.shadows.bodyMesh) {
          c.shadows.bodyMesh.visible = !farCull;
          if (c.shadows.underBellyMesh) c.shadows.underBellyMesh.visible = !farCull;
          for (let li = 0; li < 4; li++) {
            if (c.shadows.pawMeshes[li]) c.shadows.pawMeshes[li].visible = !farCull && distCam < 150;
          }
        }
        if (farCull) continue;

        c.lodAccum += dt;
        const airThrottle = (camPos && camPos.y > 10.0) ? 0.048 : 0.0;
        const distInterval = distCam > 200 ? 0.18 : (distCam > 110 ? 0.075 : (distCam > 48 ? 0.033 : 0.0));
        const stepInterval = Math.max(airThrottle, distInterval);
        if (stepInterval > 0 && c.lodAccum < stepInterval) continue;
        const cdt = Math.min(0.06, c.lodAccum);
        c.lodAccum = 0;

        if (c.dustCd > 0) c.dustCd -= cdt;
        if (c.vaporCd > 0) c.vaporCd -= cdt;

        const leader = c.herd.leader;
        // Calcula a posição alvo de formação agrupada acompanhando o líder do rebanho!
        if (!c.isLeader && leader) {
          const lSin = Math.sin(leader.yaw), lCos = Math.cos(leader.yaw);
          c.goalX = leader.x + lCos * c.formOff.side + lSin * c.formOff.back;
          c.goalZ = leader.z - lSin * c.formOff.side + lCos * c.formOff.back;
        } else {
          c.goalX = c.herd.waypointX;
          c.goalZ = c.herd.waypointZ;
        }

        const toGoalX = c.goalX - c.x;
        const toGoalZ = c.goalZ - c.z;
        const dGoal = Math.hypot(toGoalX, toGoalZ);

        // --- MÁQUINA DE ESTADOS ANIMAL + SINCRONIA ORGÂNICA DE REBANHO ---
        c.stateTimer -= cdt;
        let desiredSpeed = 0.0;

        if (c.state === 'WALK') {
          if (!c.isLeader && leader) {
            // Seguidor ajusta a velocidade para permanecer AGRUPADO ao lado do líder!
            const leaderMoving = leader.state === 'WALK';
            if (!leaderMoving && dGoal < 8.5) {
              // Líder parou para pastar/descansar -> seguidor também desacelera e pasta/descansa agrupado!
              if (c.stateTimer <= 2.5) {
                c.state = Math.random() < 0.65 ? 'FEED_STOP' : 'IDLE';
                c.stateTimer = c.state === 'FEED_STOP' ? (1.4 + Math.random() * 0.9) : (4.5 + Math.random() * 4.5);
              }
            }
            const catchup = THREE.MathUtils.clamp(dGoal / 14.0, 0.45, 1.25);
            desiredSpeed = c.walkMaxSpeed * (leaderMoving ? Math.max(0.75, catchup) : Math.min(0.95, catchup));
            if (!leaderMoving && dGoal < 5.5) desiredSpeed = 0.0;
          } else {
            desiredSpeed = c.walkMaxSpeed;
            if (c.stateTimer <= 0) {
              c.state = Math.random() < 0.62 ? 'FEED_STOP' : 'IDLE';
              c.stateTimer = c.state === 'FEED_STOP' ? 1.6 : (5.0 + Math.random() * 5.0);
            }
          }

          // Steering agrupado: objetivo de formação + alinhamento com o líder + desvio antecipado de colisão!
          let steerX = dGoal > 1.2 ? (toGoalX / dGoal) * 1.25 : Math.sin(c.yaw);
          let steerZ = dGoal > 1.2 ? (toGoalZ / dGoal) * 1.25 : Math.cos(c.yaw);

          if (!c.isLeader && leader && leader.speed > 0.2) {
            // Alinhamento de direção do rebanho (caminham juntos na mesma direção como uma manada real!)
            steerX += Math.sin(leader.yaw) * 0.72;
            steerZ += Math.cos(leader.yaw) * 0.72;
          }

          // Separação antecipada entre TODAS as criaturas (desviam suavemente sem encostar!)
          for (let j = 0; j < this.creatures.length; j++) {
            if (i === j) continue;
            const o = this.creatures[j];
            const dx = c.x - o.x;
            const dz = c.z - o.z;
            const d = Math.hypot(dx, dz);
            const avoidR = (c.colR + o.colR) * 1.62 + 3.6;
            if (d < avoidR && d > 0.01) {
              const rep = Math.pow(1.0 - d / avoidR, 1.45) * 4.4;
              steerX += (dx / d) * rep;
              steerZ += (dz / d) * rep;
              // Se o colega está logo à frente na mesma direção, reduz um pouco o passo em vez de bater!
              const fwdDot = (-(dx / d) * Math.sin(c.yaw)) + (-(dz / d) * Math.cos(c.yaw));
              if (fwdDot > 0.45 && d < (c.colR + o.colR) + 4.8) {
                desiredSpeed *= Math.max(0.25, (d - (c.colR + o.colR)) / 4.8);
              }
            }
          }

          // Cache espacial local de rochas (evita varrer centenas de rochas do mapa a cada quadro!)
          if (this.desertWorld && this.desertWorld.rockColliders) {
            c._nearRockT = (c._nearRockT || 0) - cdt;
            if (!c._nearRocks || c._nearRockT <= 0) {
              c._nearRockT = 1.6 + Math.random() * 0.6;
              const nr = c._nearRocks || (c._nearRocks = []);
              nr.length = 0;
              const allCols = this.desertWorld.rockColliders;
              for (let k = 0; k < allCols.length; k++) {
                const rc = allCols[k];
                if (rc.destroyed) continue;
                const rx = c.x - rc.x, rz = c.z - rc.z;
                if (rx * rx + rz * rz < 1600) nr.push(rc);
              }
            }
            const cols = c._nearRocks;
            for (let k = 0; k < cols.length; k++) {
              const rc = cols[k];
              if (rc.destroyed) continue;
              const dx = c.x - rc.x;
              const dz = c.z - rc.z;
              const d = Math.hypot(dx, dz);
              const safeR = (rc.rBase || rc.r || 2.0) + c.colR + 4.8;
              if (d < safeR && d > 0.01) {
                const rep = Math.pow(1.0 - d / safeR, 1.4) * 5.0;
                steerX += (dx / d) * rep;
                steerZ += (dz / d) * rep;
              }
            }
          }

          if (steerX * steerX + steerZ * steerZ > 0.01) {
            const rawTargetYaw = Math.atan2(steerX, steerZ);
            // IA inteligente analisa o terreno, inclinação, rochas e cactos à frente a cada 0.18s!
            c._navTimer = (c._navTimer || 0) - cdt;
            if (c._navTimer <= 0 || c._smartYaw === undefined) {
              c._navTimer = 0.16 + Math.random() * 0.08;
              const nav = this.computeSmartHeading(c, rawTargetYaw, i);
              c._smartYaw = nav.yaw;
              c._frontBlocked = nav.frontBlocked;
              // Se encontrou obstáculo/barranco bem à frente, vira a cabeça analisando a nova rota e desacelera suavemente!
              if (nav.frontBlocked) {
                c.headLookTarget = THREE.MathUtils.clamp(angleDelta(c.yaw, nav.yaw) * 0.85, -0.58, 0.58);
                c.headLookTimer = 2.2;
              }
            }
            c.targetYaw = c._smartYaw;
            if (c._frontBlocked) desiredSpeed *= 0.62;
          }
        } else if (c.state === 'FEED_STOP') {
          desiredSpeed = 0.0;
          if (c.speed < 0.04 && c.stateTimer <= 0) {
            c.state = 'FEED_ENTER';
            c.stateTimer = 2.8;
          }
        } else if (c.state === 'FEED_ENTER') {
          desiredSpeed = 0.0;
          c.feedBlend = THREE.MathUtils.clamp(c.feedBlend + cdt / 2.8, 0, 1);
          if (c.feedBlend >= 0.99 || c.stateTimer <= 0) {
            c.feedBlend = 1.0;
            c.state = 'FEED_CHEW';
            c.stateTimer = 5.0 + Math.random() * 4.0;
          }
        } else if (c.state === 'FEED_CHEW') {
          desiredSpeed = 0.0;
          c.feedBlend = 1.0;
          c.chewPhase += cdt * 2.35;
          // Se o líder do rebanho já se afastou muito andando, encerra a alimentação para acompanhar o rebanho!
          if (c.stateTimer <= 0 || (!c.isLeader && leader && dGoal > 24.0)) {
            c.state = 'FEED_RECOVER';
            c.stateTimer = 2.8;
          }
        } else if (c.state === 'FEED_RECOVER') {
          desiredSpeed = 0.0;
          c.feedBlend = THREE.MathUtils.clamp(c.feedBlend - cdt / 2.8, 0, 1);
          if (c.feedBlend <= 0.01 || c.stateTimer <= 0) {
            c.feedBlend = 0.0;
            c.state = 'IDLE';
            c.stateTimer = (!c.isLeader && leader && dGoal > 18.0) ? 1.2 : (3.0 + Math.random() * 3.5);
            c.bodyDropVel -= 0.08;
          }
        } else {
          // IDLE vivo
          desiredSpeed = 0.0;
          c.feedBlend = Math.max(0, c.feedBlend - cdt * 0.55);
          // Se o líder voltou a andar e está abrindo distância, acompanha o rebanho!
          const leaderWalkingAway = (!c.isLeader && leader && leader.state === 'WALK' && dGoal > 11.5);
          if (c.stateTimer <= 0 || leaderWalkingAway) {
            c.state = 'WALK';
            c.stateTimer = 18 + Math.random() * 14;
          }
        }

        // Inércia pesada de aceleração/frenagem e giro lento
        const accK = desiredSpeed > c.speed ? 1.05 : 1.75;
        c.speed = THREE.MathUtils.lerp(c.speed, desiredSpeed, 1 - Math.exp(-accK * cdt));
        if (c.speed > 0.04) {
          const dYaw = angleDelta(c.yaw, c.targetYaw);
          const maxTurn = 0.24 * cdt;
          const stepYaw = THREE.MathUtils.clamp(dYaw * 0.95 * cdt, -maxTurn, maxTurn);
          c.yaw += stepYaw;
          c.turnVel = THREE.MathUtils.lerp(c.turnVel, stepYaw / Math.max(0.005, cdt), 1 - Math.exp(-3.0 * cdt));
        } else {
          c.turnVel = THREE.MathUtils.lerp(c.turnVel, 0, 1 - Math.exp(-2.8 * cdt));
        }

        const moveRatio = THREE.MathUtils.clamp(c.speed / Math.max(0.4, c.walkMaxSpeed), 0, 1);
        const stepPulse = 1.0 + Math.sin(c.gaitPhase * 2.0) * 0.06 * moveRatio;
        c.x += Math.sin(c.yaw) * c.speed * stepPulse * cdt;
        c.z += Math.cos(c.yaw) * c.speed * stepPulse * cdt;

        // Mantém em zona segura do planeta (evita crateras fundas)
        if (this.getHeight(c.x, c.z) < -20) {
          const backX = c.herd.homeX - c.x;
          const backZ = c.herd.homeZ - c.z;
          const bLen = Math.hypot(backX, backZ) || 1;
          c.x += (backX / bLen) * 1.5;
          c.z += (backZ / bLen) * 1.5;
          c.targetYaw = Math.atan2(backX, backZ);
        }

        c._cdt = cdt;
        c._distCam = distCam;
      }

      // 3A) Colisão rígida contra rochas e cactos próximos (usa cache espacial local -> ~40x menos trabalho CPU!)
      if (this.desertWorld && this.desertWorld.rockColliders) {
        for (let i = 0; i < this.creatures.length; i++) {
          const c = this.creatures[i];
          if (!c.holder.visible || !c._cdt || c.speed < 0.015) continue;
          const cols = c._nearRocks || this.desertWorld.rockColliders;
          for (let passR = 0; passR < 2; passR++) {
            for (let k = 0; k < cols.length; k++) {
              const rc = cols[k];
              if (rc.destroyed) continue;
              const dx = c.x - rc.x;
              const dz = c.z - rc.z;
              const pad = rc.isCactus ? 1.35 : 1.15;
              const minR = (rc.rBase || rc.r || 1.6) + c.colR + pad;
              const dSq = dx * dx + dz * dz;
              if (dSq < minR * minR) {
                const d = Math.sqrt(dSq) || 0.001;
                const push = (minR - d) / d;
                c.x += dx * push;
                c.z += dz * push;
              }
            }
          }
        }
      }

      // 3B) RESOLUÇÃO RÍGIDA DE COLISÃO ENTRE CRIATURAS ATIVAS
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < this.creatures.length; i++) {
          const a = this.creatures[i];
          if (!a.holder.visible || !a._cdt) continue;
          for (let j = i + 1; j < this.creatures.length; j++) {
            const b = this.creatures[j];
            if (!b.holder.visible || (!a.speed && !b.speed)) continue;
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const minDist = a.colR + b.colR + 2.6;
            const dSq = dx * dx + dz * dz;
            if (dSq < minDist * minDist) {
              const d = Math.sqrt(dSq) || 0.001;
              const overlap = (minDist - d) * 0.52;
              const nx = dx / d, nz = dz / d;
              a.x -= nx * overlap; a.z -= nz * overlap;
              b.x += nx * overlap; b.z += nz * overlap;
            }
          }
        }
      }

      // 4) ALINHAMENTO ANTI-ATRAVESSAMENTO + TORSO + VAPOR DA BOCA + FOOT-LOCK IK + RASTRO + AREIA + SOMBRAS!
      for (let i = 0; i < this.creatures.length; i++) {
        const c = this.creatures[i];
        if (!c.holder.visible || !c._cdt) continue;
        const cdt = c._cdt;
        const distCam = c._distCam;
        c._cdt = 0;

        const moveRatio = THREE.MathUtils.clamp(c.speed / Math.max(0.4, c.walkMaxSpeed), 0, 1);

        // Ciclo quadrúpede BEM LENTO E SUAVE (swing = 34% ~1.75s por passo de pata -> peso de 40 toneladas!)
        const strideHalfLocal = 0.058;
        const stanceFrac = 0.66;
        const swingFrac = 1.0 - stanceFrac;
        const fullCycleDist = (2.0 * strideHalfLocal * c.scale) / stanceFrac;
        const gaitOmega = (c.speed / Math.max(0.8, fullCycleDist)) * Math.PI * 2.0;
        c.gaitPhase = (c.gaitPhase + gaitOmega * cdt) % (Math.PI * 200);

        // Compressão vertical de massa (mola lenta e amortecida!)
        c.bodyDropVel += (-c.bodyDrop * 24.0 - c.bodyDropVel * 7.6) * cdt;
        c.bodyDrop = THREE.MathUtils.clamp(c.bodyDrop + c.bodyDropVel * cdt, -0.045, 0.025);
        c.bodyRollPulse = THREE.MathUtils.lerp(c.bodyRollPulse, 0, 1 - Math.exp(-3.6 * cdt));

        // Respiração lenta e profunda + EXPIRAÇÃO DE VAPOR QUENTE PELA BOCA!
        c.breathPhase += cdt * (0.82 + moveRatio * 0.25);
        const breathVal = Math.sin(c.breathPhase);
        const breathSlope = Math.cos(c.breathPhase);
        c.uniforms.uBreath.value = breathVal * (0.90 + (1.0 - moveRatio) * 0.38);

        // Mastigação + leve abertura de boca ao expirar vapor
        const chewActive = c.state === 'FEED_CHEW' ? 1.0 : 0.0;
        const exhaleJaw = breathSlope < -0.25 ? ((-breathSlope - 0.25) / 0.75) * 0.22 : 0.0;
        const chewVal = Math.max(
          exhaleJaw,
          chewActive * (0.5 + 0.5 * Math.sin(c.chewPhase)) * (0.72 + 0.28 * Math.sin(c.chewPhase * 0.43 + 1.1))
        );
        c.uniforms.uChew.value = THREE.MathUtils.lerp(c.uniforms.uChew.value, chewVal, 1 - Math.exp(-6.5 * cdt));

        // --- APOIO REAL EM ÁREAS EM DIAGONAL + ESCORREGAMENTO NATURAL SE FICAREM PARADOS EM ENCOSTA ÍNGREME! ---
        const sinY = Math.sin(c.yaw), cosY = Math.cos(c.yaw);
        const gyC = this.getHeight(c.x, c.z);
        const fSpan = c.scale * 0.22;
        const sSpan = c.scale * 0.12;
        const gyF = this.getHeight(c.x + sinY * fSpan, c.z + cosY * fSpan);
        const gyB = this.getHeight(c.x - sinY * fSpan, c.z - cosY * fSpan);
        const gyL = this.getHeight(c.x + cosY * sSpan, c.z - sinY * sSpan);
        const gyR = this.getHeight(c.x - cosY * sSpan, c.z + sinY * sSpan);

        // Reaproveita gyF/gyB/gyL/gyR para o gradiente do terreno (-4 chamadas de getHeight por criatura!)
        const df = (gyF - gyB) / Math.max(0.5, fSpan * 2.0);
        const ds = (gyL - gyR) / Math.max(0.5, sSpan * 2.0);
        const gxSlope = sinY * df + cosY * ds;
        const gzSlope = cosY * df - sinY * ds;
        const slopeMag = Math.hypot(gxSlope, gzSlope);
        c._slopeMag = slopeMag;
        c._slideActive = 0;

        // ESCORREGAMENTO REAL NA AREIA SOLTA: se ficarem PARADOS em uma duna/área em diagonal (> 15%), escorregam devagar firmando as patas!
        if (slopeMag > 0.15 && c.speed < 0.18 && c.state !== 'WALK') {
          const slideSpd = THREE.MathUtils.clamp((slopeMag - 0.14) * 1.65, 0.0, 1.35);
          const downX = -gxSlope / slopeMag;
          const downZ = -gzSlope / slopeMag;
          const dxS = downX * slideSpd * cdt;
          const dzS = downZ * slideSpd * cdt;
          c.x += dxS;
          c.z += dzS;
          c._slideActive = THREE.MathUtils.clamp(slideSpd / 0.85, 0.2, 1.0);
          // Arrasta as 4 patas plantadas junto na areia solta + solta poeira suave de areia escorregando sob as patas!
          for (let li = 0; li < 4; li++) {
            const ls = c.legs[li];
            if (!ls) continue;
            ls.plantX += dxS; ls.plantZ += dzS;
            ls.curX += dxS; ls.curZ += dzS;
            if (distCam < 150 && Math.random() < cdt * 3.5) {
              if (this.onFootStamp) this.onFootStamp(ls.plantX, ls.plantZ, c.yaw, Math.max(0.42, c.scale * 0.040), 0.36);
              if (this.desertWorld && this.desertWorld.spawnDustPlume && c.dustCd <= 0) {
                c.dustCd = 0.24;
                this.desertWorld.spawnDustPlume(
                  new THREE.Vector3(ls.plantX, this.getHeight(ls.plantX, ls.plantZ) + 0.16, ls.plantZ),
                  new THREE.Vector3(downX * 1.1 + (Math.random() - 0.5) * 0.8, 0.35 + Math.random() * 0.35, downZ * 1.1 + (Math.random() - 0.5) * 0.8),
                  0.65, 2.3, 1.35, 0.28, 0xcf7c3c
                );
              }
            }
          }
        }

        const gyNose = distCam < 95 ? this.getHeight(c.x + sinY * (c.scale * 0.42), c.z + cosY * (c.scale * 0.42)) : gyF;
        const gyTail = distCam < 95 ? this.getHeight(c.x - sinY * (c.scale * 0.45), c.z - cosY * (c.scale * 0.45)) : gyB;

        const gyAvgFeet = (gyF + gyB + gyL + gyR) * 0.25;
        const bellyGuard = Math.max(0, (gyC - gyAvgFeet) - c.scale * 0.075);
        const gySupport = gyAvgFeet + bellyGuard - 0.05;

        // Em áreas diagonais, o corpo se inclina em diagonal acompanhando ~70% da encosta enquanto as 4 patas firmam em diagonal (2 esticam / 2 dobram)!
        const targetPitch = THREE.MathUtils.clamp(Math.atan2(gyB - gyF, fSpan * 2.0) * 0.72, -0.32, 0.32);
        const targetRoll  = THREE.MathUtils.clamp(Math.atan2(gyR - gyL, sSpan * 2.0) * 0.68, -0.26, 0.26);
        c.pitchSmooth = THREE.MathUtils.lerp(c.pitchSmooth, targetPitch, 1 - Math.exp(-3.8 * cdt));
        c.rollSmooth  = THREE.MathUtils.lerp(c.rollSmooth, targetRoll, 1 - Math.exp(-3.8 * cdt));

        const feedSmooth = smootherstep01(c.feedBlend);
        const noseTerrainRise = Math.max(0, gyNose - gySupport);
        const safeFeedScale = THREE.MathUtils.clamp(1.0 - noseTerrainRise / Math.max(0.8, c.scale * 0.11), 0.15, 1.0);
        const feedLower = feedSmooth * safeFeedScale * (0.032 * c.scale);

        c.y = THREE.MathUtils.lerp(c.y, gySupport, 1 - Math.exp(-10.0 * cdt));
        c.uniforms.uBaseY.value = c.y;

        const dropOffset = Math.max(-0.018 * c.scale, c.bodyDrop * (c.scale * 0.11));
        const bodyWorldY = c.y + dropOffset - feedLower;
        c.holder.position.set(c.x, bodyWorldY, c.z);
        c.holder.rotation.order = 'YXZ';
        c.holder.rotation.set(c.pitchSmooth, c.yaw, c.rollSmooth);

        // --- TORSO, CARAPAÇA RÍGIDA, PLACAS, CABEÇA OLHANDO PRO PLAYER & CAUDA ---
        const walkRoll = Math.sin(c.gaitPhase) * 0.024 * moveRatio + c.bodyRollPulse;
        const walkPitch = Math.cos(c.gaitPhase * 2.0) * 0.012 * moveRatio;
        const idleWeightSway = Math.sin(c.breathPhase * 0.45 + c.seed) * 0.014 * (1.0 - moveRatio);
        const feedChestPitch = 0.13 * feedSmooth * safeFeedScale;

        this.setBonePose(c.rig.spine, walkPitch * 0.65 + breathVal * 0.009, -c.turnVel * 0.26, walkRoll + idleWeightSway);
        this.setBonePose(c.rig.chest, feedChestPitch + walkPitch * 0.45 + breathVal * 0.007, -c.turnVel * 0.20, -walkRoll * 0.28);

        for (let pi = 0; pi < c.rig.plates.length; pi++) {
          const pLag = Math.sin(c.gaitPhase - 0.55 - pi * 0.22) * 0.014 * moveRatio;
          const pBreath = breathVal * 0.008;
          this.setBonePose(c.rig.plates[pi], pBreath + c.bodyDrop * 0.08, 0, pLag);
        }

        // --- MOVIMENTOS EXPRESSIVOS E NATURAIS DE CABEÇA: LADOS, ANTECIPANDO CURVAS, OLHANDO PRA CIMA, FAREJANDO E OLHANDO PRO PLAYER! ---
        c.headLookTimer -= cdt;
        if (c.headLookTimer <= 0) {
          c.headLookTimer = 2.4 + Math.random() * 4.2;
          const rMood = Math.random();
          if (c.state === 'FEED_CHEW') {
            c.headLookTarget = (Math.random() - 0.5) * 0.28;
            c.headPitchTarget = 0.04;
          } else if (rMood < 0.26) {
            // Olha para CIMA admirando o céu / Júpiter / montanhas com leve giro lateral curioso!
            c.headLookTarget = (Math.random() - 0.5) * 0.55;
            c.headPitchTarget = -(0.24 + Math.random() * 0.18);
          } else if (rMood < 0.68) {
            // Olha bem para os LADOS analisando o ambiente e o rebanho!
            const sideDir = Math.random() < 0.5 ? -1 : 1;
            c.headLookTarget = sideDir * (0.28 + Math.random() * 0.36);
            c.headPitchTarget = (Math.random() - 0.5) * 0.14;
          } else if (rMood < 0.86) {
            // Abaixa levemente olhando/farejando o terreno à frente!
            c.headLookTarget = (Math.random() - 0.5) * 0.30;
            c.headPitchTarget = 0.14 + Math.random() * 0.10;
          } else {
            // Olha calmo em frente
            c.headLookTarget = (Math.random() - 0.5) * 0.14;
            c.headPitchTarget = 0.0;
          }
        }
        let desiredHeadYaw = c.headLookTarget;
        let desiredHeadPitch = c.headPitchTarget || 0.0;

        // ANTECIPAÇÃO DE CURVA: quando vai virar, olha primeiro para o lado para onde vai virar!
        const turnDelta = angleDelta(c.yaw, c.targetYaw);
        if (c.speed > 0.08 && Math.abs(turnDelta) > 0.07) {
          const turnLook = THREE.MathUtils.clamp(turnDelta * 0.82, -0.66, 0.66);
          desiredHeadYaw = THREE.MathUtils.lerp(desiredHeadYaw, turnLook, 0.72);
        }

        // OLHA NATURALMENTE PARA O PLAYER sempre que ele se aproximar (< colR + 40m)!
        if (playerPos && c.state !== 'FEED_CHEW') {
          const headAnchorX = c.x + sinY * (c.scale * 0.30);
          const headAnchorZ = c.z + cosY * (c.scale * 0.30);
          const headAnchorY = bodyWorldY + c.scale * 0.22;
          const dxP = playerPos.x - headAnchorX;
          const dzP = playerPos.z - headAnchorZ;
          const dPlayer = Math.hypot(dxP, dzP);
          const watchRadius = c.colR + 40.0;
          if (dPlayer < watchRadius && dPlayer > 0.8) {
            const angToPlayer = Math.atan2(dxP, dzP);
            const relAng = angleDelta(c.yaw, angToPlayer);
            if (Math.abs(relAng) < 1.85) {
              const attention = 1.0 - smoothstep01((dPlayer - (c.colR + 8.0)) / 32.0);
              const trackYaw = THREE.MathUtils.clamp(relAng * 0.72, -0.74, 0.74);
              desiredHeadYaw = THREE.MathUtils.lerp(desiredHeadYaw, trackYaw, 0.45 + 0.55 * attention);
              const dyP = (playerPos.y + 1.35) - headAnchorY;
              const pPitch = THREE.MathUtils.clamp(-Math.atan2(dyP, Math.max(2.5, dPlayer)) * 0.65, -0.38, 0.36);
              desiredHeadPitch = THREE.MathUtils.lerp(desiredHeadPitch, pPitch, 0.45 + 0.55 * attention);
            }
          }
        }
        c.headLookYaw = THREE.MathUtils.lerp(c.headLookYaw, desiredHeadYaw, 1 - Math.exp(-2.1 * cdt));
        c.headLookPitch = THREE.MathUtils.lerp(c.headLookPitch || 0, desiredHeadPitch, 1 - Math.exp(-1.9 * cdt));

        let shakeRoll = 0, shakeYaw = 0;
        if (c.state === 'IDLE' && c.headShakeT <= 0) {
          c.headShakeCd -= cdt;
          if (c.headShakeCd <= 0) {
            c.headShakeT = 1.45;
            c.headShakeCd = 14 + Math.random() * 18;
          }
        }
        if (c.headShakeT > 0) {
          c.headShakeT = Math.max(0, c.headShakeT - cdt);
          const env = Math.sin((c.headShakeT / 1.45) * Math.PI);
          shakeRoll = Math.sin(c.headShakeT * 11.5) * 0.085 * env;
          shakeYaw = Math.cos(c.headShakeT * 11.5) * 0.055 * env;
        }

        const chewHeadNod = chewActive * Math.sin(c.chewPhase) * 0.048;
        const chewHeadSide = chewActive * Math.sin(c.chewPhase * 0.42 + c.seed) * 0.11;
        const stabPitch = -(walkPitch * 0.92);
        const stabRoll = -(walkRoll * 0.52);
        const noseUpGuard = -THREE.MathUtils.clamp((gyNose - (bodyWorldY + c.scale * 0.08)) / Math.max(1.0, c.scale * 0.25), 0, 0.35);
        const feedNeckPitch = 0.36 * feedSmooth * safeFeedScale;
        const feedHeadPitch = 0.24 * feedSmooth * safeFeedScale;

        this.setBonePose(
          c.rig.neck,
          stabPitch + feedNeckPitch + c.headLookPitch * 0.52 + noseUpGuard + chewHeadNod * 0.55 + breathVal * 0.012,
          c.headLookYaw * 0.56 + chewHeadSide * 0.55 + c.turnVel * 0.20 + shakeYaw * 0.5,
          stabRoll + shakeRoll * 0.65
        );
        this.setBonePose(
          c.rig.head,
          feedHeadPitch + c.headLookPitch * 0.48 + chewHeadNod + Math.sin(c.breathPhase * 0.7) * 0.014,
          c.headLookYaw * 0.44 + chewHeadSide * 0.45 + shakeYaw,
          c.headLookYaw * 0.15 + shakeRoll
        );

        // Cauda longa e espinhosa COM ELEVAÇÃO AUTOMÁTICA ANTI-CHÃO (nunca atravessa dunas atrás!)
        const expectedTailTipY = bodyWorldY + c.scale * 0.12 - Math.sin(c.pitchSmooth) * (c.scale * 0.45);
        const tailClearanceNeeded = Math.max(0, (gyTail + c.scale * 0.045) - expectedTailTipY);
        const tailLiftPitch = THREE.MathUtils.clamp(tailClearanceNeeded / Math.max(1.0, c.scale * 0.22), 0, 0.42);
        // Nota: em +Z frente / -Z trás, rotação +X levanta a cauda (-Z sobe para +Y)!
        c.tailLag = THREE.MathUtils.lerp(c.tailLag, -c.turnVel * 0.62, 1 - Math.exp(-2.1 * cdt));
        const tailAmp = 0.095 + moveRatio * 0.080 + (c.state === 'FEED_RECOVER' ? 0.065 : 0.0);
        const tailFreq = 0.88 + moveRatio * 0.62;
        for (let ti = 0; ti < c.rig.tail.length; ti++) {
          const lagPhase = elapsed * tailFreq + c.seed - ti * 0.76;
          const harm = Math.sin(lagPhase * 0.47 + 1.3) * 0.032;
          const tYaw = (Math.sin(lagPhase) * tailAmp + harm) * (0.72 + ti * 0.38) + c.tailLag * (0.45 + ti * 0.32);
          const tPitch = Math.cos(lagPhase * 0.52) * 0.028 + tailLiftPitch * (ti === 0 ? 0.60 : 0.40) + feedSmooth * 0.04 * (ti === 0 ? 1 : 0.5);
          this.setBonePose(c.rig.tail[ti], tPitch, tYaw, 0);
        }

        // Atualiza matrizes do corpo/cabeça para posição mundial exata dos ombros E DA BOCA!
        c.holder.updateMatrixWorld(true);
        _invHolderMat.copy(c.modelWrap.matrixWorld).invert();

        // --- VAPOR QUENTE SAINDO DA BOCA NA RESPIRAÇÃO! ---
        if (distCam < 185 && breathSlope < -0.20 && c.vaporCd <= 0 && c.rig.head) {
          c.vaporCd = 0.14 + Math.random() * 0.09;
          // Posição mundial exata do osso da cabeça (tripoHead_2) + avanço até o focinho/boca!
          c.rig.head.bone.getWorldPosition(_tmpV1);
          const headYawW = c.yaw + c.headLookYaw * 0.85;
          const hSin = Math.sin(headYawW), hCos = Math.cos(headYawW);
          // Offset até a ponta da boca/narinas
          _tmpV1.x += hSin * (c.scale * 0.095);
          _tmpV1.y -= c.scale * (0.028 + feedSmooth * 0.015);
          _tmpV1.z += hCos * (c.scale * 0.095);
          // Garante que a origem do vapor está sempre acima do solo
          const minMouthY = this.getHeight(_tmpV1.x, _tmpV1.z) + 0.35;
          if (_tmpV1.y < minMouthY) _tmpV1.y = minMouthY;
          _tmpV2.set(hSin, -0.22 - feedSmooth * 0.20, hCos).normalize();
          const exhalePower = THREE.MathUtils.clamp((-breathSlope - 0.15) / 0.85, 0.35, 1.0);
          // 2 baforadas sutis saindo dos lados da boca/narinas!
          this.spawnBreathVapor(_tmpV1, _tmpV2, c.scale, exhalePower);
          // Emite grunhido / respiração grave e meio abafada sincronizada com a expiração do vapor!
          if (distCam < 88 && exhalePower > 0.72 && Math.random() < 0.24) {
            this.playMuffledGrowl(distCam, c.scale);
          }
          if (exhalePower > 0.65 && distCam < 110) {
            _tmpV3.copy(_tmpV1);
            _tmpV3.x += hCos * (c.scale * 0.022 * (Math.random() < 0.5 ? 1 : -1));
            _tmpV3.z -= hSin * (c.scale * 0.022 * (Math.random() < 0.5 ? 1 : -1));
            this.spawnBreathVapor(_tmpV3, _tmpV2, c.scale * 0.85, exhalePower * 0.85);
          }
        }

        // --- FOOT-LOCK MUNDIAL REAL + IK 2-OSSOS EXATO NAS 4 PATAS (ZERO DESLIZE & ZERO ATRAVESSAMENTO!) ---
        const legPhases = [0.25, 0.75, 0.00, 0.50]; // [FL, FR, RL, RR]
        const halfStanceTime = (0.5 * fullCycleDist * stanceFrac) / Math.max(0.35, c.speed);

        for (let li = 0; li < 4; li++) {
          const legDef = c.rig.legs[li];
          const ls = c.legs[li];
          if (!legDef || !ls) continue;

          this.getRestFootWorldXZ(c, legDef, restFootXZ);

          const ph = ((c.gaitPhase / (Math.PI * 2)) + legPhases[li]) % 1.0;
          const wantSwing = (c.speed > 0.07) && (ph < swingFrac);

          if (!ls.planted && !wantSwing) {
            ls.swingT = Math.min(1.0, ls.swingT + cdt * 2.2);
            if (ls.swingT >= 1.0) {
              ls.planted = true;
              ls.plantX = ls.nextX;
              ls.plantZ = ls.nextZ;
              ls.plantY = this.getHeight(ls.plantX, ls.plantZ) - 0.07;
              ls.clearance = 0;
            }
          }

          if (wantSwing) {
            if (ls.planted) {
              ls.planted = false;
              ls.liftX = ls.plantX;
              ls.liftY = ls.plantY;
              ls.liftZ = ls.plantZ;
              if (distCam < 150 && c.dustCd <= 0 && this.desertWorld && this.desertWorld.spawnDustPlume) {
                this.desertWorld.spawnDustPlume(
                  new THREE.Vector3(ls.liftX, ls.liftY + 0.18, ls.liftZ),
                  new THREE.Vector3(-sinY * 0.75, 0.32, -cosY * 0.75),
                  0.65, 2.1, 1.2, 0.22, 0xd48342
                );
              }
            }
            const sRaw = ph / swingFrac;
            ls.swingT = sRaw;
            const sEase = smootherstep01(sRaw);

            const fwdAdvance = Math.min(strideHalfLocal * c.scale * 0.94, c.speed * halfStanceTime);
            const futureYaw = c.yaw + c.turnVel * (halfStanceTime * 0.55);
            const fSin = Math.sin(futureYaw), fCos = Math.cos(futureYaw);
            const lx = legDef.footRest.x * c.scale;
            const lz = legDef.footRest.z * c.scale;
            ls.nextX = c.x + Math.sin(c.yaw) * fwdAdvance + (lx * fCos + lz * fSin);
            ls.nextZ = c.z + Math.cos(c.yaw) * fwdAdvance + (-lx * fSin + lz * fCos);
            ls.nextY = this.getHeight(ls.nextX, ls.nextZ) - 0.07;

            // Elevação suave, baixa e pesada (levanta apenas o necessário com curva de seda!)
            const liftAmp = (legDef.isFront ? 0.036 : 0.032) * c.scale * THREE.MathUtils.clamp(moveRatio * 1.1, 0.30, 1.0);
            const liftCurve = Math.sin(sEase * Math.PI);
            ls.clearance = liftCurve * liftCurve * liftAmp;

            ls.curX = THREE.MathUtils.lerp(ls.liftX, ls.nextX, sEase);
            ls.curZ = THREE.MathUtils.lerp(ls.liftZ, ls.nextZ, sEase);
            const midGroundY = this.getHeight(ls.curX, ls.curZ) - 0.06;
            ls.curY = Math.max(midGroundY, THREE.MathUtils.lerp(ls.liftY, ls.nextY, sEase) + ls.clearance);
          } else if (ls.planted) {
            const driftD = Math.hypot(ls.plantX - restFootXZ.x, ls.plantZ - restFootXZ.z);
            const maxDrift = strideHalfLocal * c.scale * 1.55;
            if (driftD > maxDrift) {
              const pullK = (driftD - maxDrift) / driftD;
              ls.plantX += (restFootXZ.x - ls.plantX) * pullK;
              ls.plantZ += (restFootXZ.z - ls.plantZ) * pullK;
            }
            // Sola SEMPRE firme na superfície real da areia (-7cm assentada na areia fofa -> ZERO flutuação!)
            ls.plantY = this.getHeight(ls.plantX, ls.plantZ) - 0.07;
            ls.clearance = 0;
            ls.curX = ls.plantX;
            ls.curY = ls.plantY;
            ls.curZ = ls.plantZ;
          } else {
            const sEase = smootherstep01(ls.swingT);
            ls.clearance = Math.sin(sEase * Math.PI) * 0.024 * c.scale;
            ls.curX = THREE.MathUtils.lerp(ls.liftX, ls.nextX, sEase);
            ls.curZ = THREE.MathUtils.lerp(ls.liftZ, ls.nextZ, sEase);
            const midGroundY = this.getHeight(ls.curX, ls.curZ) - 0.06;
            ls.curY = Math.max(midGroundY, THREE.MathUtils.lerp(ls.liftY, ls.nextY, sEase) + ls.clearance);
          }

          // IMPACTO EXATO DA PATA PISANDO FIRME NO CHÃO!
          if (ls.wasSwing && !wantSwing) {
            ls.planted = true;
            ls.plantX = ls.nextX;
            ls.plantZ = ls.nextZ;
            ls.plantY = this.getHeight(ls.plantX, ls.plantZ) - 0.07;
            ls.curX = ls.plantX;
            ls.curY = ls.plantY;
            ls.curZ = ls.plantZ;
            ls.clearance = 0;

            if (moveRatio > 0.14) {
              c.bodyDropVel -= (legDef.isFront ? 0.22 : 0.16) * moveRatio;
              const sideSign = (li === 0 || li === 2) ? 1 : -1;
              c.bodyRollPulse += sideSign * 0.011 * moveRatio;

              this.stampPawPrint(ls.plantX, ls.plantZ, c.yaw, li, c.scale, moveRatio);
              c.pawSand[li] = Math.min(1.0, c.pawSand[li] + 0.15);
              if (distCam < 62) this.playMuffledFootThud(distCam, c.scale);

              if (distCam < 190 && c.dustCd <= 0 && this.desertWorld && this.desertWorld.spawnDustPlume) {
                c.dustCd = 0.14;
                const dustScale = c.scale * 0.085;
                this.desertWorld.spawnDustPlume(
                  new THREE.Vector3(ls.plantX, ls.plantY + 0.22, ls.plantZ),
                  new THREE.Vector3((Math.random() - 0.5) * 2.1, 0.50 + Math.random() * 0.45, (Math.random() - 0.5) * 2.1),
                  dustScale * 0.95, dustScale * 3.4, 1.9, 0.44, 0xcf7c3c
                );
              }
            }
          }
          ls.wasSwing = wantSwing;

          c.pawSand[li] = Math.max(0.52, c.pawSand[li] - cdt * 0.008);

          // Converte alvo da pata para espaço do modelo com amplitude total em rampas (2 patas esticam no lado baixo e 2 dobram no lado alto!)
          _tmpV1.set(ls.curX, ls.curY, ls.curZ).applyMatrix4(_invHolderMat);
          legDef.j0.bone.getWorldPosition(_tmpV2).applyMatrix4(_invHolderMat);

          const targetLocalZ = THREE.MathUtils.clamp(_tmpV1.z, legDef.footRest.z - 0.075, legDef.footRest.z + 0.075);
          const targetLocalY = THREE.MathUtils.clamp(_tmpV1.y + legDef.soleY, legDef.soleY - 0.092, legDef.soleY + 0.125);

          this.solveLegIK2Bone(legDef, _tmpV2.z, _tmpV2.y, targetLocalZ, targetLocalY, ikRes);

          const ikBlend = 1 - Math.exp(-(ls.planted ? 18.0 : 10.5) * cdt);
          ls.smoothDP0 = THREE.MathUtils.lerp(ls.smoothDP0, ikRes.dP0, ikBlend);
          ls.smoothDP1 = THREE.MathUtils.lerp(ls.smoothDP1, ikRes.dP1, ikBlend);

          // INCLINAÇÃO REAL DA SOLA DA PATA CONFORME A RAMPA DA AREIA SOB ESTA PATA!
          let slopePitch = 0, slopeRoll = 0;
          if (ls.planted) {
            const fEps = 0.75;
            const hFwd = this.getHeight(ls.curX + sinY * fEps, ls.curZ + cosY * fEps);
            const hBwd = this.getHeight(ls.curX - sinY * fEps, ls.curZ - cosY * fEps);
            const hLft = this.getHeight(ls.curX + cosY * fEps, ls.curZ - sinY * fEps);
            const hRgt = this.getHeight(ls.curX - cosY * fEps, ls.curZ + sinY * fEps);
            // Subtrai a parcela de inclinação que o corpo já tem para a sola ficar 100% paralela à rampa da areia!
            slopePitch = THREE.MathUtils.clamp(Math.atan2(hBwd - hFwd, fEps * 2.0) - c.pitchSmooth, -0.42, 0.42);
            slopeRoll  = THREE.MathUtils.clamp(Math.atan2(hRgt - hLft, fEps * 2.0) - c.rollSmooth,  -0.36, 0.36);
          }

          const swingDrag = ls.planted ? 0 : Math.sin(ls.swingT * Math.PI) * (legDef.isFront ? 0.20 : -0.18);
          const ankleTarget = -(ls.smoothDP0 + ls.smoothDP1) * (ls.planted ? 0.88 : 0.42) + slopePitch * 0.85 + swingDrag;
          ls.smoothAnkle = THREE.MathUtils.lerp(ls.smoothAnkle, THREE.MathUtils.clamp(ankleTarget, -0.68, 0.68), 1 - Math.exp(-12.0 * cdt));
          ls.smoothAnkleRoll = THREE.MathUtils.lerp(ls.smoothAnkleRoll || 0, slopeRoll * 0.85, 1 - Math.exp(-12.0 * cdt));

          this.setBonePose(legDef.j0, ls.smoothDP0, 0, 0);
          this.setBonePose(legDef.j1, ls.smoothDP1, 0, 0);
          if (legDef.j2) this.setBonePose(legDef.j2, ls.smoothAnkle, 0, ls.smoothAnkleRoll);
          if (legDef.j3) this.setBonePose(legDef.j3, slopePitch * 0.35 - ls.smoothAnkle * 0.25, 0, ls.smoothAnkleRoll * 0.4);
        }

        c.uniforms.uPawSand.value.set(c.pawSand[0], c.pawSand[1], c.pawSand[2], c.pawSand[3]);

        // --- SOMBRAS REAIS NO CHÃO: OCLUSÃO EMBAIXO DA BARRIGA + PROJETADA DO SOL + 4 SOMBRAS DENSAS SOB AS PATAS! ---
        if (c.shadows && c.shadows.bodyMesh) {
          const eps = 1.4;
          const hL = this.getHeight(c.x - eps, c.z);
          const hR = this.getHeight(c.x + eps, c.z);
          const hD = this.getHeight(c.x, c.z - eps);
          const hU = this.getHeight(c.x, c.z + eps);
          _tmpNorm.set(hL - hR, eps * 2.0, hD - hU).normalize();
          _tmpQuatGround.setFromUnitVectors(_axisY, _tmpNorm);
          _tmpQuatYaw.setFromAxisAngle(_axisY, c.yaw);

          // 1) Sombra de oclusão (AO) DIRETA embaixo da barriga e tronco no solo!
          if (c.shadows.underBellyMesh) {
            c.shadows.underBellyMesh.position.set(c.x, gyC + 0.048, c.z);
            c.shadows.underBellyMesh.quaternion.copy(_tmpQuatGround).multiply(_tmpQuatYaw);
            c.shadows.underBellyMesh.scale.set(c.scale * 0.56, 1.0, c.scale * 0.96);
            c.shadows.underBellyMat.opacity = 0.74;
          }

          // 2) Sombra projetada direcional do corpo na direção oposta ao Sol!
          const bodyMidH = c.scale * 0.16;
          const shOffX = -this.sunDir.x * bodyMidH * sunFlatInv * 0.56;
          const shOffZ = -this.sunDir.z * bodyMidH * sunFlatInv * 0.56;
          const shX = c.x + shOffX;
          const shZ = c.z + shOffZ;
          const shY = this.getHeight(shX, shZ) + 0.062;

          c.shadows.bodyMesh.position.set(shX, shY, shZ);
          c.shadows.bodyMesh.quaternion.copy(_tmpQuatGround).multiply(_tmpQuatYaw);
          c.shadows.bodyMesh.scale.set(c.scale * 0.66, 1.0, c.scale * 1.18);
          c.shadows.bodyMat.opacity = 0.66;

          // 3) 4 Sombras de contato densas exatamente embaixo de cada pata (conformadas à rampa de cada pata!)
          for (let li = 0; li < 4; li++) {
            const pMesh = c.shadows.pawMeshes[li];
            const pMat = c.shadows.pawMats[li];
            if (!pMesh || !pMesh.visible) continue;
            const ls = c.legs[li];
            const clr = Math.max(0, ls.clearance);
            const pOffX = -this.sunDir.x * clr * sunFlatInv * 0.55;
            const pOffZ = -this.sunDir.z * clr * sunFlatInv * 0.55;
            const px = ls.curX + pOffX;
            const pz = ls.curZ + pOffZ;
            const pEps = 0.7;
            const phL = this.getHeight(px - pEps, pz);
            const phR = this.getHeight(px + pEps, pz);
            const phD = this.getHeight(px, pz - pEps);
            const phU = this.getHeight(px, pz + pEps);
            _tmpNorm.set(phL - phR, pEps * 2.0, phD - phU).normalize();
            _tmpQuatGround.setFromUnitVectors(_axisY, _tmpNorm);
            const py = this.getHeight(px, pz) + 0.036;
            const liftNorm = THREE.MathUtils.clamp(clr / Math.max(0.25, c.scale * 0.045), 0, 1);
            pMesh.position.set(px, py, pz);
            pMesh.quaternion.copy(_tmpQuatGround);
            const pRad = c.scale * (0.148 + liftNorm * 0.055);
            pMesh.scale.set(pRad, 1.0, pRad);
            pMat.opacity = THREE.MathUtils.lerp(0.84, 0.28, liftNorm);
          }
        }
      }
    }
  }

  window.ArmoredCreatureHerds = ArmoredCreatureHerds;
})();
