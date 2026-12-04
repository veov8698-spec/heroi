(() => {
  'use strict';

  const _physCamFwd = new THREE.Vector3();
  const _physCamRight = new THREE.Vector3();
  const _physCamDir3D = new THREE.Vector3();
  const _physCamUp3D = new THREE.Vector3();
  const _physCamRight3D = new THREE.Vector3();
  const _physMoveDir = new THREE.Vector3();
  const _camRightVec = new THREE.Vector3();
  const _camEffRightVec = new THREE.Vector3();
  const _camHorseFwdVec = new THREE.Vector3();
  const _camDesiredUp = new THREE.Vector3();
  const _camRawFocus = new THREE.Vector3();
  const _camDesiredOff = new THREE.Vector3();
  const _camDesiredPos = new THREE.Vector3();
  const _camLagVec = new THREE.Vector3();
  const _camPosTmp = new THREE.Vector3();
  const _camUpUnitY = new THREE.Vector3(0, 1, 0);
  const _handTmpPH = new THREE.Vector3();
  const _handTmpPI = new THREE.Vector3();
  const _handTmpPM = new THREE.Vector3();
  const _handTmpPP = new THREE.Vector3();
  const _handFrames = {
    '-1': { handFwd: new THREE.Vector3(), across: new THREE.Vector3(), palmIn: new THREE.Vector3(), fingerAxis: new THREE.Vector3(), valid: false },
    '1':  { handFwd: new THREE.Vector3(), across: new THREE.Vector3(), palmIn: new THREE.Vector3(), fingerAxis: new THREE.Vector3(), valid: false },
  };
  const _footPuffPos = new THREE.Vector3();
  const _flyRigRight = new THREE.Vector3();
  const _flyRigUp = new THREE.Vector3();
  const _flyRigFwd = new THREE.Vector3();
  const _flySurgeQ = new THREE.Quaternion();

  // Personagens/trajes (Guerreiro Ferido + Guerreiro Original + Herói com Traje + Cibernético + upload livre do Mixamo)
  const CHARACTER_CATALOG = {
    hero_scarred: {
      name: 'Guerreiro Ferido',
      bodyFile: 'models/warrior_scarred_body.glb',
      headFile: 'models/warrior_scarred_head.glb',
      isWarriorOriginal: true,
      isWarriorScarred: true,
    },
    hero_original: {
      name: 'Guerreiro Original',
      bodyFile: 'models/warrior_body.fbx',
      headFile: 'models/warrior_head.fbx',
      isWarriorOriginal: true,
    },
    hero_trage: { name: 'Herói com Traje',   file: 'models/hero_trage.glb' },
    hero_cyber: { name: 'Traje Cibernético', file: 'models/hero_cyber.glb' },
    hero_peacock: {
      name: 'Peacock (Combate)',
      file: 'models/peacock/peacock.glb',
      animsFile: 'models/peacock/peacock_anims.json',
      isPeacock: true,
    },
  };

  const TINT_PRESETS = {
    original: null,
    crimson:  new THREE.Color(0xef4444),
    obsidian: new THREE.Color(0x334155),
    cobalt:   new THREE.Color(0x3b82f6),
    gold:     new THREE.Color(0xfacc15),
    emerald:  new THREE.Color(0x10b981),
  };

  const CAMERA_MODES = [
    { name: '3ª Pessoa',   dist: 4.5, height: 1.50, side: 0.42, fov: 60 },
    { name: 'Close Traje', dist: 1.50, height: 1.54, side: 0.10, fov: 46 },
    { name: 'Heroica',     dist: 5.6, height: 1.08, side: 0.70, fov: 66 },
    { name: 'Ampla Voo',   dist: 7.2, height: 1.75, side: 0.00, fov: 68 },
  ];

  // Direção do Sol na OUTRA direção do planeta (Sul-Sudeste +Z, oposto a Júpiter que fica no Norte -Z -> ilumina Júpiter e o Olho do Tornado!)
  const DESERT_SUN_DIR = new THREE.Vector3(0.46, 0.28, 0.842).normalize();

  // Referências globais opcionais para plataformas de cânion e buracos/crateras 3D escavados na areia
  let _desertWorldRef = null;
  let _carvableGroundRef = null;

  // Amostra a profundidade real do buraco do laser ou cratera de pouso em (x, z) -> ZERO personagem flutuando!
  function sampleCarvedGroundOffset(x, z) {
    const gd = _carvableGroundRef;
    if (!gd || !gd.burnData) return 0;
    const half = gd.burnSize * 0.5;
    const lx = x - gd.burnOriginX;
    const lz = z - gd.burnOriginZ;
    if (Math.abs(lx) >= half - 1.5 || Math.abs(lz) >= half - 1.5) return 0;
    const sz = gd.texSize;
    const fx = ((lx + half) / gd.burnSize) * sz - 0.5;
    const fy = ((lz + half) / gd.burnSize) * sz - 0.5;
    const x0 = Math.max(0, Math.min(sz - 2, Math.floor(fx)));
    const y0 = Math.max(0, Math.min(sz - 2, Math.floor(fy)));
    const tx = THREE.MathUtils.clamp(fx - x0, 0, 1);
    const ty = THREE.MathUtils.clamp(fy - y0, 0, 1);
    const d = gd.burnData;
    const i00 = (y0 * sz + x0) * 4;
    const i10 = (y0 * sz + x0 + 1) * 4;
    const i01 = ((y0 + 1) * sz + x0) * 4;
    const i11 = ((y0 + 1) * sz + x0 + 1) * 4;
    const r0 = d[i00] * (1 - tx) + d[i10] * tx;
    const r1 = d[i01] * (1 - tx) + d[i11] * tx;
    const b0 = d[i00 + 2] * (1 - tx) + d[i10 + 2] * tx;
    const b1 = d[i01 + 2] * (1 - tx) + d[i11 + 2] * tx;
    const rNorm = (r0 * (1 - ty) + r1 * ty) / 255.0;
    const bNorm = (b0 * (1 - ty) + b1 * ty) / 255.0;
    return -rNorm * 2.65 + bNorm * 0.36;
  }

  // Deserto Escaldante Monumental Procedural (7.2 km x 7.2 km — VASTAS PLANÍCIES PLANAS, GRANDES MONTANHAS & PENHASCOS SINUOSOS!)
  function getIslandBaseHeight(x, z) {
    const r = Math.hypot(x, z);
    // Dobra orgânica S-curve para cristas de dunas realistas esculpidas pelo vento
    const warp1 = Math.sin(x * 0.0115 + z * 0.0085) * 14.0;
    const warp2 = Math.cos(z * 0.014 - x * 0.009) * 9.5;
    const u1 = (x * 0.024 + z * 0.017) + warp1 * 0.032;
    const u2 = (z * 0.031 - x * 0.019) + warp2 * 0.028;

    const ridge1 = 1.0 - Math.abs(Math.sin(u1));
    const ridge2 = 1.0 - Math.abs(Math.sin(u2 + 0.9));
    const swell = Math.sin(x * 0.013 - z * 0.011) * 0.5 + 0.5;
    const macroWave = Math.sin(x * 0.0042 + z * 0.0036 + Math.cos(z * 0.0028) * 1.6) * 0.5 + 0.5;
    const rawDunes = (ridge1 * ridge1 * 3.2 + ridge2 * ridge2 * 1.45 + swell * 1.4 + macroWave * 3.8) - 3.4;

    // 1) VASTAS PLANÍCIES / BACIAS PLANAS DO DESERTO alternadas com campos de dunas suaves!
    const basinWave = Math.sin(x * 0.0048 + Math.cos(z * 0.0042) * 1.8) * Math.cos(z * 0.0046 - Math.sin(x * 0.0039) * 1.6);
    const flatPlainMask = Math.max(
      1.0 - THREE.MathUtils.smoothstep(r, 28.0, 96.0),
      THREE.MathUtils.smoothstep(basinWave, -0.15, 0.52) * 0.84
    );
    const duneAmp = THREE.MathUtils.lerp(0.92, 0.14, flatPlainMask);
    let h = rawDunes * duneAmp;

    // 2) GRANDES ESCARPAS E PLATÔS DE PENHASCO CURVOS (paredões sinuosos que sobem +48m..+82m com topo plano caminhável!)
    if (r > 155.0 && r < 1150.0) {
      const escEnv = THREE.MathUtils.smoothstep(r, 155.0, 265.0) * (1.0 - THREE.MathUtils.smoothstep(r, 880.0, 1150.0));
      const escCurve = Math.sin(x * 0.0034 + Math.cos(z * 0.0039) * 2.2 + Math.sin((x - z) * 0.0022) * 1.4)
        + 0.45 * Math.cos(z * 0.0052 - x * 0.0028);
      const angToSun0 = (x * DESERT_SUN_DIR.x + z * DESERT_SUN_DIR.z) / Math.max(1.0, r);
      if (angToSun0 < 0.78) {
        const tier1 = THREE.MathUtils.smoothstep(escCurve, 0.52, 0.72);
        const tier2 = THREE.MathUtils.smoothstep(escCurve, 0.88, 1.06);
        const plateauH = (tier1 * 44.0 + tier2 * 36.0) * escEnv;
        h += plateauH;
      }
    }

    // 3) ALGUMAS MONTANHAS GRANDES E IMPONENTES (separadas por grandes vales planos abertos!)
    if (r > 260.0) {
      const mt = THREE.MathUtils.clamp((r - 260.0) / 540.0, 0, 1);
      const env = mt * mt * (3.0 - 2.0 * mt);
      const bigWarp = Math.sin(x * 0.0036 - z * 0.0031) * 1.75;
      const peakCluster = Math.pow(Math.max(0.0, Math.sin(x * 0.0029 + z * 0.0023 + bigWarp) * Math.cos(z * 0.0026 - x * 0.0021)), 1.85);
      const dA = 1.0 - Math.abs(Math.sin(x * 0.0058 + z * 0.0048 + bigWarp));
      const angToSun = (x * DESERT_SUN_DIR.x + z * DESERT_SUN_DIR.z) / Math.max(1.0, r);
      const sunPass = 1.0 - 0.55 * Math.pow(Math.max(0, angToSun), 3.0);
      h += env * peakCluster * (65.0 + dA * dA * 95.0) * sunPass;
    }

    // 4) CORDILHEIRAS MONUMENTAIS LONGÍNQUAS NO HORIZONTE (r > 980m)
    if (r > 980.0) {
      const ft = THREE.MathUtils.clamp((r - 980.0) / 1400.0, 0, 1);
      const fEnv = ft * ft * (3.0 - 2.0 * ft);
      const megaR = 1.0 - Math.abs(Math.sin(x * 0.0022 - z * 0.0019 + Math.sin(z * 0.0014) * 1.9));
      const megaR2 = 0.5 + 0.5 * Math.cos(x * 0.0016 + z * 0.0020);
      const angToSun = (x * DESERT_SUN_DIR.x + z * DESERT_SUN_DIR.z) / Math.max(1.0, r);
      const sunPass2 = 1.0 - 0.45 * Math.pow(Math.max(0, angToSun), 4.0);
      h += fEnv * (megaR * megaR * 145.0 + megaR2 * 48.0) * sunPass2;
    }

    // 5) GRANDE PENHASCO / DESFILADEIRO SINUOSO EM FERRADURA & BRAÇOS RAMIFICADOS (NUNCA em linha reta!)
    if (Math.abs(x) < 460.0 && z < -45.0 && z > -390.0) {
      // Curva principal em Ferradura (Horseshoe Meander) com promontórios e baías irregulares!
      const cZ = -172.0
        + Math.sin(x * 0.0085) * 74.0
        + Math.cos(x * 0.019 + 0.7) * 32.0
        + Math.sin(x * 0.037 - 1.1) * 14.0;
      const wallCrag = Math.sin(x * 0.068 + z * 0.058) * 9.5 + Math.cos(x * 0.13 - z * 0.11) * 4.5;
      const dcMain = Math.abs(z - cZ) + wallCrag * 0.65;
      const halfW = 46.0 + Math.sin(x * 0.017) * 17.0 + Math.cos(z * 0.022) * 11.0;

      // Braço tributário curvo serpenteando para Noroeste a partir de (x=-75, z=-150)
      const tBr = THREE.MathUtils.clamp((-z - 135.0) / 195.0, 0.0, 1.0);
      const brX = -75.0 - tBr * 165.0 + Math.sin(tBr * Math.PI * 2.2) * 48.0;
      const dcBranch = (z < -125.0 && z > -340.0)
        ? (Math.abs(x - brX) + wallCrag * 0.55 + (1.0 - Math.sin(tBr * Math.PI)) * 18.0)
        : 999.0;

      const dc = Math.min(dcMain, dcBranch * 1.12);
      if (dc < halfW + 22.0) {
        const lenMask = 1.0 - THREE.MathUtils.smoothstep(Math.abs(x), 310.0, 445.0);
        const dropT = 1.0 - THREE.MathUtils.smoothstep(dc, halfW - 16.0, halfW + 15.0);
        const strataStep = dropT + Math.sin(dropT * Math.PI * 3.0) * 0.038 * dropT * (1.0 - dropT);
        const abyssFloor = -84.0 + Math.sin(x * 0.055 + z * 0.04) * 2.2;
        h = THREE.MathUtils.lerp(h, abyssFloor, THREE.MathUtils.clamp(strataStep * lenMask, 0, 1));
      }
    }

    // 6) GRANDE ANFITEATRO / ABISMO RECORTADO LESTE (x=168, z=116 -> formato orgânico multi-lóbulo com enseadas!)
    {
      const dx1 = x - 168.0, dz1 = z - 116.0;
      const d1 = Math.hypot(dx1, dz1);
      if (d1 < 112.0) {
        const a1 = Math.atan2(dz1, dx1);
        const rim1 = 66.0 + Math.sin(a1 * 3.0 + 0.4) * 16.0 + Math.cos(a1 * 5.0) * 9.5 + Math.sin(a1 * 9.0) * 4.5;
        const drop1 = 1.0 - THREE.MathUtils.smoothstep(d1, rim1 - 15.0, rim1 + 13.0);
        const step1 = drop1 + Math.sin(drop1 * Math.PI * 3.0) * 0.035 * drop1 * (1.0 - drop1);
        const floor1 = -86.0 + Math.sin(x * 0.06 - z * 0.05) * 1.8;
        h = THREE.MathUtils.lerp(h, floor1, THREE.MathUtils.clamp(step1, 0, 1));
      }
    }

    // 7) DESFILADEIRO CURVO OESTE (x=-245, z=75 -> cânion em arco de meia-lua -76m!)
    {
      const bendZ = (z - 75.0);
      const bendX = (x + 245.0) - (bendZ * bendZ) * 0.0055;
      const dx2 = bendX / 1.32, dz2 = bendZ / 1.08;
      const d2 = Math.hypot(dx2, dz2);
      if (d2 < 96.0) {
        const a2 = Math.atan2(dz2, dx2);
        const rim2 = 58.0 + Math.sin(a2 * 3.0 + 1.2) * 13.0 + Math.cos(a2 * 6.0) * 6.5;
        const drop2 = 1.0 - THREE.MathUtils.smoothstep(d2, rim2 - 14.0, rim2 + 13.0);
        const floor2 = -76.0 + Math.cos(x * 0.05 + z * 0.05) * 2.0;
        h = THREE.MathUtils.lerp(h, floor2, THREE.MathUtils.clamp(drop2, 0, 1));
      }
    }

    // 8) 6 GRANDES CRATERAS / BURACOS VULCÂNICOS PROFUNDOS ESPALHADOS PELO CENÁRIO DE IO (longe dos rios e mares de enxofre!)
    {
      const extraCraters = [
        [340, -310, 74, -96, 1.1],
        [480, -490, 82, -102, 2.7],
        [-115, 395, 70, -86, 4.2],
        [-585, -365, 84, -98, 5.8],
        [155,  560, 68, -84, 7.3],
        [695, -245, 76, -94, 8.9],
      ];
      for (let ci = 0; ci < extraCraters.length; ci++) {
        const cx = extraCraters[ci][0], cz = extraCraters[ci][1];
        const rad = extraCraters[ci][2], depth = extraCraters[ci][3], sd = extraCraters[ci][4];
        const dx = x - cx, dz = z - cz;
        const dd = Math.hypot(dx, dz);
        if (dd < rad * 1.65) {
          const ang = Math.atan2(dz, dx);
          const rimR = rad * (1.0 + 0.17 * Math.sin(ang * 3.0 + sd) + 0.11 * Math.cos(ang * 5.0 - sd) + 0.06 * Math.sin(ang * 8.0 + sd * 1.4));
          const rimLift = Math.exp(-Math.pow((dd - rimR * 1.04) / (rad * 0.24), 2.0)) * 12.5;
          const drop = 1.0 - THREE.MathUtils.smoothstep(dd, rimR * 0.62, rimR * 1.02);
          const stepped = drop + Math.sin(drop * Math.PI * 3.0) * 0.036 * drop * (1.0 - drop);
          const floorH = depth + Math.sin(x * 0.055 + sd) * 2.4 + Math.cos(z * 0.055 - sd) * 2.0;
          h = THREE.MathUtils.lerp(h + rimLift, floorH, THREE.MathUtils.clamp(stepped, 0, 1));
        }
      }
    }

    // 9) PLANÍCIE VULCÂNICA PLANA AO REDOR DO MEGA VULCÃO (1850, -980) -> SEM montanhas/escarpas/crateras invadindo a planície!
    {
      const dxV = x - 1850.0;
      const dzV = z + 980.0;
      const dV = Math.hypot(dxV, dzV);
      if (dV < 2050.0) {
        const flatV = 1.0 - THREE.MathUtils.smoothstep(dV, 1540.0, 2050.0);
        const microRipple = Math.sin(x * 0.014 + z * 0.011) * 0.55 + Math.cos(z * 0.018 - x * 0.012) * 0.38;
        h = THREE.MathUtils.lerp(h, microRipple, flatV);
      }
    }

    // 10) GRANDES MARES / OCEANOS DE ENXOFRE (2 bacias costeiras escavadas abaixo de y = -3.8m com praias suaves!)
    {
      // A) Grande Mar de Enxofre Leste-Sul (beirando a planície vulcânica, ~2.1 km x 1.5 km!)
      const sx1 = (x - 1380.0) / 960.0;
      const sz1 = (z - 680.0) / 680.0;
      const ang1 = Math.atan2(sz1, sx1);
      const coastWarp1 = 1.0 + 0.16 * Math.sin(ang1 * 3.0 + 0.7) + 0.10 * Math.cos(ang1 * 5.0 - 1.2) + 0.06 * Math.sin(ang1 * 8.0);
      const r1 = Math.hypot(sx1, sz1) / coastWarp1;
      if (r1 < 1.32) {
        const basin1 = 1.0 - THREE.MathUtils.smoothstep(r1, 0.72, 1.24);
        const floor1 = -16.5 + Math.sin(x * 0.018 + z * 0.015) * 1.4;
        h = THREE.MathUtils.lerp(h, floor1, basin1);
      }

      // B) Mar / Lagoa Sulfúrica Sudoeste (na planície aberta sudoeste, ~1.5 km x 1.2 km!)
      const sx2 = (x + 1180.0) / 740.0;
      const sz2 = (z - 560.0) / 580.0;
      const ang2 = Math.atan2(sz2, sx2);
      const coastWarp2 = 1.0 + 0.18 * Math.sin(ang2 * 3.0 - 1.4) + 0.11 * Math.cos(ang2 * 6.0 + 0.5);
      const r2 = Math.hypot(sx2, sz2) / coastWarp2;
      if (r2 < 1.32) {
        const basin2 = 1.0 - THREE.MathUtils.smoothstep(r2, 0.72, 1.24);
        const floor2 = -15.0 + Math.cos(x * 0.02 - z * 0.016) * 1.3;
        h = THREE.MathUtils.lerp(h, floor2, basin2);
      }

      // C) 3 RIOS SINUOSOS DE ENXOFRE ESCAVADOS DIRETAMENTE NO TERRENO (áreas abertas + vale fechado — ZERO água flutuando!)
      //    Rio 1 (Área Aberta Leste): serpenteia de (260, 120) -> (940, 520) desembocando no Mar de Enxofre Leste-Sul!
      if (x > 210 && x < 1020 && z > 40 && z < 640) {
        const t1 = THREE.MathUtils.clamp((x - 260.0) / 680.0, 0.0, 1.0);
        const cz1 = 120.0 + t1 * 400.0 + Math.sin(t1 * Math.PI * 2.4) * 58.0 + Math.cos(t1 * Math.PI * 4.5) * 18.0;
        const hw1 = 22.0 + t1 * 18.0 + Math.sin(t1 * 9.0) * 4.0;
        const d1 = Math.abs(z - cz1);
        const endFade1 = THREE.MathUtils.smoothstep(x, 225.0, 295.0);
        if (d1 < hw1 + 26.0 && endFade1 > 0.001) {
          const bank1 = (1.0 - THREE.MathUtils.smoothstep(d1, hw1 * 0.52, hw1 + 22.0)) * endFade1;
          const bed1 = -7.8 + Math.sin(x * 0.05 + z * 0.04) * 0.5;
          h = THREE.MathUtils.lerp(h, Math.min(h, bed1), bank1);
        }
      }
      //    Rio 2 (Área Aberta Sudoeste): serpenteia de (-230, 190) -> (-790, 480) desembocando no Mar de Enxofre Sudoeste!
      if (x < -180 && x > -870 && z > 100 && z < 600) {
        const t2 = THREE.MathUtils.clamp((-x - 230.0) / 560.0, 0.0, 1.0);
        const cz2 = 190.0 + t2 * 290.0 + Math.sin(t2 * Math.PI * 2.1 + 0.8) * 48.0;
        const hw2 = 20.0 + t2 * 16.0 + Math.cos(t2 * 8.0) * 3.5;
        const d2 = Math.abs(z - cz2);
        const endFade2 = THREE.MathUtils.smoothstep(-x, 195.0, 265.0);
        if (d2 < hw2 + 24.0 && endFade2 > 0.001) {
          const bank2 = (1.0 - THREE.MathUtils.smoothstep(d2, hw2 * 0.52, hw2 + 20.0)) * endFade2;
          const bed2 = -7.6 + Math.cos(x * 0.045 - z * 0.05) * 0.45;
          h = THREE.MathUtils.lerp(h, Math.min(h, bed2), bank2);
        }
      }
      //    Rio 3 (Vale Fechado / Garganta Noroeste): serpenteia encaixado entre paredões de (-560, -140) -> (-260, -490)!
      if (x < -190 && x > -640 && z < -90 && z > -550) {
        const t3 = THREE.MathUtils.clamp((-z - 140.0) / 350.0, 0.0, 1.0);
        const cx3 = -540.0 + t3 * 270.0 + Math.sin(t3 * Math.PI * 2.2 - 0.5) * 42.0;
        const hw3 = 18.0 + Math.sin(t3 * Math.PI) * 9.0;
        const d3 = Math.abs(x - cx3);
        const endFade3 = THREE.MathUtils.smoothstep(-z, 115.0, 175.0) * (1.0 - THREE.MathUtils.smoothstep(-z, 465.0, 525.0));
        if (d3 < hw3 + 22.0 && endFade3 > 0.001) {
          const bank3 = (1.0 - THREE.MathUtils.smoothstep(d3, hw3 * 0.48, hw3 + 18.0)) * endFade3;
          const bed3 = -8.4 + Math.sin(z * 0.06) * 0.4;
          h = THREE.MathUtils.lerp(h, Math.min(h, bed3), bank3);
        }
      }
    }

    return h;
  }

  function getDesertNormal(x, z, out) {
    const eps = 0.55;
    const hL = getIslandBaseHeight(x - eps, z);
    const hR = getIslandBaseHeight(x + eps, z);
    const hD = getIslandBaseHeight(x, z - eps);
    const hU = getIslandBaseHeight(x, z + eps);
    out.set(hL - hR, 2.0 * eps, hD - hU).normalize();
    return out;
  }

  function getGroundHeight(x, z, currentY) {
    let h = getIslandBaseHeight(x, z) + sampleCarvedGroundOffset(x, z);
    if (window._ioVolcanoRef && window._ioVolcanoRef.getSurfaceHeight) {
      const vh = window._ioVolcanoRef.getSurfaceHeight(x, z);
      if (vh > h) h = vh;
    }
    if (_desertWorldRef && _desertWorldRef.getPlatformHeight) {
      const ph = _desertWorldRef.getPlatformHeight(x, z, currentY);
      if (ph > h) h = ph;
    }
    return h;
  }

  // Raycast analítico ultra-rápido sobre as dunas do deserto (<0.02ms -> ZERO travamento no Laser!)
  function raycastGroundAnalytic(origin, dir, minDist, maxDist, outPt) {
    const steps = 56;
    const stepD = (maxDist - minDist) / steps;
    let prevT = minDist;
    let prevDiff = (origin.y + dir.y * prevT) - getIslandBaseHeight(origin.x + dir.x * prevT, origin.z + dir.z * prevT);
    if (prevDiff <= 0) {
      const fx = origin.x + dir.x * prevT;
      const fz = origin.z + dir.z * prevT;
      outPt.set(fx, getIslandBaseHeight(fx, fz), fz);
      return true;
    }
    for (let i = 1; i <= steps; i++) {
      const t = minDist + i * stepD;
      const px = origin.x + dir.x * t;
      const py = origin.y + dir.y * t;
      const pz = origin.z + dir.z * t;
      const diff = py - getIslandBaseHeight(px, pz);
      if (diff <= 0 && prevDiff > 0) {
        let lo = prevT, hi = t;
        for (let b = 0; b < 6; b++) {
          const mid = 0.5 * (lo + hi);
          const mx = origin.x + dir.x * mid;
          const my = origin.y + dir.y * mid;
          const mz = origin.z + dir.z * mid;
          if (my - getIslandBaseHeight(mx, mz) <= 0) hi = mid;
          else lo = mid;
        }
        const hitT = 0.5 * (lo + hi);
        const fx = origin.x + dir.x * hitT;
        const fz = origin.z + dir.z * hitT;
        outPt.set(fx, getIslandBaseHeight(fx, fz), fz);
        return true;
      }
      prevT = t;
      prevDiff = diff;
    }
    return false;
  }

  const ENABLE_PROCEDURAL_FISTS = false; // Mãos 100% padrão da animação (sem curvar dedos por código)

  const _qLookYaw = new THREE.Quaternion();
  const _qLookPitch = new THREE.Quaternion();
  const _qParentWorld = new THREE.Quaternion();
  const _qParentInv = new THREE.Quaternion();
  const _qWorldDelta = new THREE.Quaternion();
  const _qLocalDelta = new THREE.Quaternion();
  const _axisY = new THREE.Vector3(0, 1, 0);
  const _axisX = new THREE.Vector3(1, 0, 0);
  const _heroFwd = new THREE.Vector3();
  const _heroRight = new THREE.Vector3();
  const _headFwd = new THREE.Vector3();
  const _headRight = new THREE.Vector3();
  const _headUp = new THREE.Vector3();
  const _eyeL = new THREE.Vector3();
  const _eyeR = new THREE.Vector3();
  const _laserTarget = new THREE.Vector3();
  const _beamMid = new THREE.Vector3();
  const _bonePosA = new THREE.Vector3();
  const _bonePosB = new THREE.Vector3();
  const _boneDir = new THREE.Vector3();
  const _palmIn = new THREE.Vector3();
  const _curlAxis = new THREE.Vector3();
  const _screenCenter = new THREE.Vector2(0, 0);

  class HeroIslandApp {
    constructor() {
      this.wrap = document.getElementById('canvas-wrap');
      this.loadingOverlay = document.getElementById('loading-overlay');
      this.loadingBar = document.getElementById('loading-bar');
      this.loadingStatus = document.getElementById('loading-status');
      this.tacticalReticle = document.getElementById('tactical-reticle');
      this.tacticalSvg = document.getElementById('tactical-svg');
      this.laserDofOverlay = document.getElementById('laser-dof-overlay');
      this.laserVignette = document.getElementById('laser-vignette');
      this.speedBlurOverlay = document.getElementById('speed-blur-overlay');
      this.renderScale = 1.0;
      this.prevLaserFiring = false;
      this.laserHold = 0;
      this.perfEma = 0;
      this.perfCooldown = 3.0;
      this.stretchBurst = 0;
      this.stretchSmooth = 0;
      this.wasFlyFast = false;
      this.frameCount = 0;
      this.stridePhase = 0;
      this.walkBobAmp = 0;
      this.stepThump = 0;
      this.stepThumpVel = 0;
      this.landCamDip = 0;
      this.landCamDipVel = 0;
      this.landFovKick = 0;
      this.footGroundAdjust = 0;
      this.footSoleOffset = 0.085;
      this.footCalibrated = false;
      this.footState = [{ wasAir: false, cd: 0 }, { wasAir: false, cd: 0 }];
      this.leftFootBone = null;
      this.rightFootBone = null;
      this.leftToeBone = null;
      this.rightToeBone = null;

      this.hudMode = document.getElementById('hud-mode');
      this.hudAnim = document.getElementById('hud-anim');
      this.hudChar = document.getElementById('hud-char');
      this.hudSpeed = document.getElementById('hud-speed');
      this.hudAlt = document.getElementById('hud-alt');
      this.hudFps = document.getElementById('hud-fps');
      this.stateDot = document.getElementById('state-dot');

      this.keys = {};
      this.pointerLocked = false;
      this.isDragging = false;
      this.lastMouse = { x: 0, y: 0 };

      // Estado do Herói
      this.pos = new THREE.Vector3(0, getGroundHeight(0, 0, 0), 0);
      this.vel = new THREE.Vector3(0, 0, 0);
      this.heroYaw = Math.PI; // Olhando para o Norte (-Z) com câmera atrás (+Z)
      this.visualPitch = 0;
      this.visualRoll = 0;
      this.isGrounded = true;
      this.isFlying = false;
      this.strafeMode = true;
      this.actionLockTimer = 0;
      this.previewClip = null;
      this.previewTimer = 0;
      this.lastSpaceTap = -10;
      this.sprintHoldTime = 0;
      this.landGraceTimer = 0;
      this.jumpAnimTimer = 0;
      this.runBrakeTimer = 0;
      this.runDustTimer = 0;
      this.prevGroundSpeed = 0;
      this.peakAirY = 0;

      // Curva de voo em tempo real (-1 esquerda .. +1 direita)
      this.flightCurve = 0;
      this.prevCamYaw = 0;

      // Câmera 3ª Pessoa cinematográfica ultra-fluida alinhada atrás do herói olhando para o Norte (-Z)
      this.camModeIdx = 0;
      this.camYaw = 0;
      this.camPitch = 0.22;
      this.camDist = CAMERA_MODES[0].dist;
      this.camDistSmooth = CAMERA_MODES[0].dist;
      this.camSideSmooth = CAMERA_MODES[0].side;
      this.camHeightSmooth = CAMERA_MODES[0].height;
      this.camRollSmooth = 0;
      this.camUpSmooth = new THREE.Vector3(0, 1, 0);
      this.heroFlyQuat = new THREE.Quaternion();
      this.isInvertedFlight = false;
      this._flyRight = new THREE.Vector3();
      this._flyUp = new THREE.Vector3();
      this._flyFwd = new THREE.Vector3();
      this._flyMat = new THREE.Matrix4();
      this._flyQuatTarget = new THREE.Quaternion();
      this._flyRollQ = new THREE.Quaternion();
      this._axisX = new THREE.Vector3(1, 0, 0);
      this._axisZ = new THREE.Vector3(0, 0, 1);
      this.camPosSmooth = new THREE.Vector3(0, 2.5, 4.5);
      this.camInitialized = false;
      this.recoilDustTimer = 0;
      this.shakeTrauma = 0;
      this.camTarget = new THREE.Vector3(0, 1.50, 0);

      // Personagem, Cache & Física da Capa (inicia na skin padrão Guerreiro Original; fere nos tornados de Júpiter e regenera!)
      this.currentCharId = 'hero_original';
      this.lastHumanCharId = 'hero_original';
      this.currentTint = 'original';
      this.scarredHeadMesh = null;
      this.bodyDamage = 0.0;
      this.regenActive = false;
      this.regenDelayTimer = 0.0;
      this.regenBlendSmooth = 0.0;
      this._preloadingScarred = false;
      this.charCache = new Map();
      this.heroRoot = new THREE.Group();
      // Personagem levemente maior (+8%) para presença mais imponente a pé e montado!
      this.heroRoot.scale.setScalar(1.08);
      this.heroModel = null;
      this.activeCapeSim = null;
      this.activeCapeSims = [];
      this.activeJeanRipUniforms = null;
      this.isSupersonic2 = false;
      this.super2Blend = 0;
      this.shiftHoldFlightTime = 0;
      this.wasFlightShift = false;
      this.reboostPoseTimer = 0;
      this.reboostReadyTimer = 0;
      this.reboostZoomBlend = 0;
      this.pulseShockTimer = 0;
      this.pulseShockDur = 0.28;
      this.pulseShockStrength = 0;
      this.pulseShockCenter = new THREE.Vector2(0.5, 0.5);
      // Menu Principal 3D Dark Vermelho/Preto Tático (inicia aberto sobre o personagem de costas mostrando o símbolo!)
      this.menuMode = true;
      this.menuBlend = 1.0;
      this.menuMouseX = 0;
      this.menuMouseY = 0;
      this.mouseSensitivity = 1.0;
      this.qualityPreset = 'high';
      this.audioMuted = false;
      if (document && document.body) document.body.classList.add('in-main-menu');
      this.lastShiftTap = -10;
      this.spaceBlend = 0;
      this.cloudPassBlend = 0;
      this.wetLensAmt = 0;
      this.stormIntensity = 0;
      this.impactFrameTimer = 0;
      this.impactFrameDur = 0.10;
      this.impactFrameStrength = 0;
      this.hitStopTimer = 0;
      this.impactScreenPos = new THREE.Vector2(0.5, 0.5);
      // Uniforme global compartilhado para o Efeito Cinematográfico de Equipar Traje (Sangue Espiral Orgânico!)
      window.__SUIT_MORPH_UNIFORMS__ = {
        uMorphProg: { value: 0.0 },
        uMorphTime: { value: 0.0 },
      };
      this.suitMorphUniforms = window.__SUIT_MORPH_UNIFORMS__;
      this.suitMorphState = null;
      this.referenceScene = null;
      this.referencePromise = null;
      this.headBone = null;
      this.neckBone = null;
      this.spine1Bone = null;
      this.spine2Bone = null;
      this.leftArmBone = null;
      this.rightArmBone = null;
      this.leftForeArmBone = null;
      this.rightForeArmBone = null;
      this.leftHandBone = null;
      this.rightHandBone = null;
      this.leftPalmRefBone = null;
      this.rightPalmRefBone = null;
      this.leftIndex1Bone = null;
      this.leftMiddle1Bone = null;
      this.leftPinky1Bone = null;
      this.rightIndex1Bone = null;
      this.rightMiddle1Bone = null;
      this.rightPinky1Bone = null;
      this.fingerBones = [];
      this.proceduralSaves = [];
      this.headLookYaw = 0;
      this.headLookPitch = 0;
      this.idleFistClock = 0;
      this.idleFistBlend = 0;
      this.hoverTuckBlend = 0;

      // Sistema de Laser Cinemático & Voo Supersônico / Pouso
      this.laserToggle = false;
      this.laserMouseHeld = false;
      this.isLaserFiring = false;
      this.laserStanceBlend = 0;
      this.laserCamBlend = 0;
      this.laserRaycaster = new THREE.Raycaster();
      this.laserRayTargets = [];
      this.laserFX = null;
      this.flightFX = null;

      this.mixer = null;
      this.actions = {};
      this.activeAction = null;
      this.activeAnimName = '';
      this.referenceClips = [];

      // FX
      this.skyRings = [];
      this.clouds = [];
      this.windParticles = null;
      this.shockRing = null;
      this.shockAge = 99;
      this.oceanMesh = null;

      this.gltfLoader = new THREE.GLTFLoader();
      this.fbxLoader = new THREE.FBXLoader();

      this.fpsAccum = 0;
      this.fpsFrames = 0;
      this.clock = new THREE.Clock();

      // ARQUITETURA SEPARADA MENU vs MAPA (v112):
      // O boot abre DIRETO no Menu Principal Dark (sem tela azul de loading e SEM construir/renderizar o mapa pesado!).
      // O mapa completo só é construído e renderizado quando o jogador clica em INICIAR JOGO!
      this.worldInitialized = false;
      this.worldInitializing = false;
      this._initialHeroReady = false;
      this.summonHandBlend = 0;
      this.morphHeadPitch = 0;

      this.initThree();
      this.initMenuStudio();
      this.initInputAndUI();

      window.__HERO_ISLAND__ = this;

      this.loadCharacter('hero_original', true);
      this.animate = this.animate.bind(this);
      requestAnimationFrame(this.animate);
    }

    setLoading(pct, text) {
      // Atualiza a barra tática do menu caso o mapa esteja sendo preparado
      const fill = document.getElementById('menu-wp-fill');
      const lbl  = document.getElementById('menu-wp-label');
      const pEl  = document.getElementById('menu-wp-pct');
      if (fill) fill.style.width = `${Math.round(pct)}%`;
      if (lbl && text) lbl.textContent = text.toUpperCase();
      if (pEl) pEl.textContent = `${Math.round(pct)}%`;
    }

    hideLoading() {
      if (this.loadingOverlay) this.loadingOverlay.classList.add('hidden');
    }

    initThree() {
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x070304);
      // Neblina volumétrica real por altura/distância/profundidade nos shaders (ZERO névoa uniforme flat!)
      this.scene.fog = null;

      this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.15, 26000);

      this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.0));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      if ('outputEncoding' in this.renderer) this.renderer.outputEncoding = THREE.sRGBEncoding;
      if ('outputColorSpace' in this.renderer) this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 0.86;

      this.wrap.appendChild(this.renderer.domElement);

      window.addEventListener('resize', () => {
        const aspect = window.innerWidth / window.innerHeight;
        this.camera.aspect = aspect;
        this.camera.updateProjectionMatrix();
        if (this.menuCamera) {
          this.menuCamera.aspect = aspect;
          this.menuCamera.updateProjectionMatrix();
        }
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.0) * this.renderScale);
        this.renderer.setSize(window.innerWidth, window.innerHeight);
      });
    }

    // ESTÚDIO DARK ISOLADO DO MENU PRINCIPAL (ZERO mapa carregado no boot -> abre instantâneo a 60–144 FPS!)
    initMenuStudio() {
      this.menuScene = new THREE.Scene();
      this.menuScene.background = new THREE.Color(0x050203);
      this.menuScene.fog = new THREE.FogExp2(0x050203, 0.115);

      this.menuCamera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 45);
      this.menuCamera.position.set(-0.62, 1.46, 2.22);
      this.menuCamera.lookAt(-0.54, 1.38, 0);

      // Piso tático escuro minimalista + anel carmesim sutil sob o personagem
      const floorGeo = new THREE.CircleGeometry(11, 36);
      floorGeo.rotateX(-Math.PI / 2);
      const floorMat = new THREE.MeshStandardMaterial({
        color: 0x0b0506,
        roughness: 0.78,
        metalness: 0.24,
      });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.receiveShadow = true;
      this.menuScene.add(floor);

      const ringGeo = new THREE.RingGeometry(0.92, 0.96, 48);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xdc1424,
        transparent: true,
        opacity: 0.30,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.008;
      this.menuScene.add(ring);

      // Aura carmesim difusa atrás da silhueta do personagem para recorte cinematográfico dark!
      const glowC = document.createElement('canvas');
      glowC.width = 128; glowC.height = 128;
      const gCtx = glowC.getContext('2d');
      const grad = gCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
      grad.addColorStop(0.0, 'rgba(220, 18, 36, 0.42)');
      grad.addColorStop(0.45, 'rgba(130, 8, 20, 0.16)');
      grad.addColorStop(1.0, 'rgba(5, 2, 3, 0.0)');
      gCtx.fillStyle = grad;
      gCtx.fillRect(0, 0, 128, 128);
      const glowTex = new THREE.CanvasTexture(glowC);
      const backGlow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }));
      backGlow.position.set(0.05, 1.32, -1.65);
      backGlow.scale.set(4.6, 4.6, 1);
      this.menuScene.add(backGlow);

      // Sombreamento escuro dramático (chiaroscuro) no player + luz carmesim recortando as costas e o símbolo!
      this.menuStudioHemi = new THREE.HemisphereLight(0x28181c, 0x050203, 0.34);
      this.menuScene.add(this.menuStudioHemi);

      this.menuStudioKey = new THREE.DirectionalLight(0xcdd6e2, 0.78);
      this.menuStudioKey.position.set(3.4, 4.2, 1.4);
      this.menuStudioKey.castShadow = true;
      this.menuStudioKey.shadow.mapSize.set(1024, 1024);
      this.menuStudioKey.shadow.camera.near = 0.5;
      this.menuStudioKey.shadow.camera.far = 14;
      this.menuStudioKey.shadow.camera.left = -2.4;
      this.menuStudioKey.shadow.camera.right = 2.4;
      this.menuStudioKey.shadow.camera.top = 2.8;
      this.menuStudioKey.shadow.camera.bottom = -0.6;
      this.menuStudioKey.shadow.bias = -0.0004;
      this.menuScene.add(this.menuStudioKey);

      this.menuStudioRim = new THREE.SpotLight(0xf21628, 8.8, 12.0, Math.PI * 0.36, 0.72, 1.25);
      this.menuStudioRim.position.set(1.25, 2.20, 2.05);
      this.menuStudioRim.target.position.set(0, 1.36, 0);
      this.menuScene.add(this.menuStudioRim);
      this.menuScene.add(this.menuStudioRim.target);

      this.menuStudioEdge = new THREE.PointLight(0x7a0a16, 2.2, 7.5, 1.8);
      this.menuStudioEdge.position.set(-1.55, 1.55, 0.85);
      this.menuScene.add(this.menuStudioEdge);

      this.menuScene.add(this.heroRoot);
      this.heroRoot.position.set(0, 0, 0);
      this.heroRoot.rotation.set(0, Math.PI, 0);
    }

    // Transfere heroRoot e capas físicas ativas perfeitamente entre o Estúdio do Menu e o Mapa 3D!
    _syncHeroSceneParent(targetScene) {
      if (!targetScene) return;
      if (this.heroRoot && this.heroRoot.parent !== targetScene) {
        targetScene.add(this.heroRoot);
      }
      if (this.activeCapeSims) {
        for (let i = 0; i < this.activeCapeSims.length; i++) {
          const m = this.activeCapeSims[i] && this.activeCapeSims[i].mesh;
          if (m && m.parent !== targetScene) targetScene.add(m);
        }
      }
    }

    // Constrói e aquece 100% do Mapa 3D SOB DEMANDA apenas quando o usuário clica em INICIAR JOGO!
    async initWorldMap() {
      if (this.worldInitialized) return;
      if (this.worldInitializing) return;
      this.worldInitializing = true;
      const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 12)));

      try {
        this.setLoading(12, 'Gerando atmosfera, Júpiter e iluminação...');
        await nextFrame();
        this.initSkyAndLights();
        this.baseSandTileTex = this.createDesertSandTextures(1);
        this.buildIslandEnvironment();

        this.setLoading(36, 'Construindo deserto, vulcões de enxofre e fósseis...');
        await nextFrame();
        if (window.IoVolcanoSystem) {
          this.ioVolcano = new window.IoVolcanoSystem(this.scene, getIslandBaseHeight, DESERT_SUN_DIR);
          window._ioVolcanoRef = this.ioVolcano;
        }
        if (window.GiantFossilsSystem) {
          this.giantFossils = new window.GiantFossilsSystem(this.scene, getIslandBaseHeight, DESERT_SUN_DIR);
        }
        if (window.DesertWorldBuilder) {
          this.desertWorld = new window.DesertWorldBuilder(this.scene, getIslandBaseHeight, DESERT_SUN_DIR, this.desertUniforms, this.baseSandTileTex);
          if (this.desertWorld.setTrueGroundFn) {
            this.desertWorld.setTrueGroundFn((x, z) => getIslandBaseHeight(x, z) + sampleCarvedGroundOffset(x, z));
          }
          _desertWorldRef = this.desertWorld;
        }

        this.setLoading(62, 'Inicializando criaturas, órbita espacial e efeitos...');
        await nextFrame();
        if (window.ArmoredCreatureHerds) {
          this.creatureHerds = new window.ArmoredCreatureHerds(
            this.scene,
            getIslandBaseHeight,
            this.desertWorld,
            DESERT_SUN_DIR,
            (wx, wz, yaw, r, str) => this.stampSandTrail(wx, wz, yaw, r, str, false)
          );
          this.creatureHerds.loadAndSpawn(this.fbxLoader);
        }
        this.initFlightFX();
        this.initBloodMorphFX();
        this.initJumpSandFX();
        this.initHeroElectricFX();
        // Júpiter Interior sob demanda ao subir ao espaço; Verme Voryx pré-carrega agora para compilar no loading (0 travada no voo!)
        this.jupiterAtmo = null;
        this.krazothBoss = null;
        this.ensureJupiterSystems(true, true);
        if (window.SolarZoomCinematic) {
          this.solarZoom = new window.SolarZoomCinematic(this.scene, DESERT_SUN_DIR);
        }

        this.setLoading(80, 'Montando laser, voo, cavalo, dragão e pós-processamento...');
        await nextFrame();
        if (window.HeroLaserSystem) {
          this.laserFX = new window.HeroLaserSystem(this.scene, getGroundHeight, this.carvableGroundData);
          if (this.audioMuted && this.laserFX.audioCtx && this.laserFX.audioCtx.state === 'running') {
            this.laserFX.audioCtx.suspend().catch(() => {});
          }
        }
        const warmAudio = () => { if (this.laserFX && !this.audioMuted) this.laserFX.ensureAudio(); };
        window.addEventListener('pointerdown', warmAudio, { once: true });
        window.addEventListener('keydown', warmAudio, { once: true });
        if (window.HeroFlightVFX) {
          this.flightFX = new window.HeroFlightVFX(this.scene, getGroundHeight);
        }
        if (window.HeroHorseSystem) {
          this.horseSystem = new window.HeroHorseSystem(
            this.scene,
            getGroundHeight,
            DESERT_SUN_DIR,
            this.flightFX,
            (wx, wz, r, str) => this.stampSandTrail(wx, wz, this.horseSystem ? this.horseSystem.yaw : 0, r, str, false)
          );
        }
        if (window.HeroDragonSystem) {
          this.dragonSystem = new window.HeroDragonSystem(
            this.scene,
            getGroundHeight,
            DESERT_SUN_DIR,
            this.flightFX,
            this.laserFX,
            (impactPos, str) => {
              const dist = this.pos.distanceTo(impactPos);
              const prox = THREE.MathUtils.clamp(1.0 - dist / 90.0, 0.15, 1.0);
              this.shakeTrauma = Math.max(this.shakeTrauma, str * prox);
              if (str >= 0.8) {
                if (this.desertWorld && this.desertWorld.shatterBouldersAtLanding) {
                  this.desertWorld.shatterBouldersAtLanding(impactPos, 5.2, str * 1.4, this.getRockDestructCallbacks());
                }
                this.lensDust = Math.min(1.0, (this.lensDust || 0) + 0.36 * prox);
                this.landCamDipVel = Math.min(this.landCamDipVel || 0, -2.4 * prox);
                const blastDir = this.pos.clone().sub(impactPos).setY(0.2).normalize();
                for (let i = 0; i < this.activeCapeSims.length; i++) {
                  this.activeCapeSims[i].triggerImpulse(16.0 * prox, 6.5 * prox, blastDir);
                }
              }
            },
            (wx, wz, yaw, r, str) => this.stampSandTrail(wx, wz, yaw, r, str, false)
          );
          if (this.dragonSystem.setCinematicEventCallback) {
            this.dragonSystem.setCinematicEventCallback((evType, evPos, str) => {
              const s = THREE.MathUtils.clamp(str || 1.2, 0.7, 2.4);
              if (evType === 'supersonic_charge') {
                this.shakeTrauma = Math.max(this.shakeTrauma, 0.42);
              } else if (evType === 'supersonic_boom') {
                this.triggerImpactFrame(0.115, 1.38, evPos);
                if (this.triggerPulseShock) this.triggerPulseShock(1.68, 0.36, evPos);
                this.hitStopTimer = Math.max(this.hitStopTimer || 0, 0.048);
                this.stretchBurst = Math.max(this.stretchBurst || 0, 1.55);
                this.landFovKick = -7.5;
                this.shakeTrauma = Math.max(this.shakeTrauma, 1.38);
              } else if (evType === 'dive_snap') {
                this.triggerImpactFrame(0.098, 1.28, evPos);
                if (this.triggerPulseShock) this.triggerPulseShock(1.48, 0.34, evPos);
                this.hitStopTimer = Math.max(this.hitStopTimer || 0, 0.040);
                this.stretchBurst = Math.max(this.stretchBurst || 0, 1.20);
                this.shakeTrauma = Math.max(this.shakeTrauma, 1.22);
              } else if (evType === 'dive_land') {
                // Impacto colossal ao descer/pousar rápido: CRATERA GIGANTE + MUITA POEIRA + onda de choque + Impact Frame!
                if (s >= 1.55) this.triggerImpactFrame(0.14, 1.48, evPos);
                if (this.triggerPulseShock) this.triggerPulseShock(1.88, 0.46, evPos);
                if (this.laserFX && this.laserFX.stampLandingCrater) {
                  this.laserFX.stampLandingCrater(evPos, Math.min(3.5, s * 1.75));
                }
                if (this.flightFX && this.flightFX.spawnPuff && this.flightFX.dustTex) {
                  const nPl = 26;
                  for (let k = 0; k < nPl; k++) {
                    const a = (k / nPl) * Math.PI * 2 + Math.random() * 0.25;
                    const outV = 8.0 + Math.random() * 14.0 * Math.min(1.8, s * 0.8);
                    const upV = 6.5 + Math.random() * 12.0 * Math.min(1.8, s * 0.75);
                    this.flightFX.spawnPuff(
                      new THREE.Vector3(evPos.x + Math.cos(a) * (2.5 + Math.random() * 5.0), evPos.y + 0.45, evPos.z + Math.sin(a) * (2.5 + Math.random() * 5.0)),
                      new THREE.Vector3(Math.cos(a) * outV, upV, Math.sin(a) * outV),
                      this.flightFX.dustTex,
                      k % 3 === 0 ? 0xeaa65a : (k % 2 === 0 ? 0xd98b3e : 0xb86628),
                      2.4, 11.5 + Math.random() * 4.5, 2.2 + Math.random() * 1.1, 0.82, 1.15, -0.85
                    );
                  }
                }
                if (this.desertWorld && this.desertWorld.shatterBouldersAtLanding) {
                  this.desertWorld.shatterBouldersAtLanding(evPos, 11.5, s * 1.8, this.getRockDestructCallbacks());
                }
                this.hitStopTimer = Math.max(this.hitStopTimer || 0, 0.068);
                this.landingSlowMoTimer = Math.max(this.landingSlowMoTimer || 0, 0.30);
                this.shakeTrauma = Math.max(this.shakeTrauma, 1.85);
              }
            });
          }
        }
        this.initSummonHandGlow();
        if (window.HeatDistortionAura) {
          this.heatAura = new window.HeatDistortionAura(this.renderer);
        }

        this.setLoading(93, 'Pré-aquecendo Traje [K] e compilando shaders na GPU...');
        await nextFrame();
        // Transfere o herói para a cena do mapa e pré-aquece o traje + altar + todos os shaders!
        this._syncHeroSceneParent(this.scene);
        this.pos.set(0, getGroundHeight(0, 0, 0), 0);
        this.heroYaw = Math.PI;
        this.camYaw = 0;
        this.camPitch = 0.20;
        this.camInitialized = false;
        this.applyHeroTransform();
        try {
          if (this.referenceScene && this.referenceClips && !this.charCache.has('hero_trage')) {
            const suitData = this.prepareModel(this.referenceScene, this.referenceClips, { isWarriorOriginal: false });
            this.charCache.set('hero_trage', suitData);
          }
          if (this._ensureSuitBloodBoneAltar) this._ensureSuitBloodBoneAltar();
        } catch (e) { console.warn('Pre-warm traje:', e); }
        this.updateCamera(0.016);
        await nextFrame();
        this.warmUpAllShaders();
        this.warmupPending = 0;

        setTimeout(() => { if (this.worldInitialized && !this.menuMode) this.preloadScarredWarriorSilent(); }, 8000);

        this.worldInitialized = true;
        this.setLoading(100, 'Mapa pronto! Entrando em campo...');
      } finally {
        this.worldInitializing = false;
      }
    }

    // Carrega e compila os shaders de Júpiter + VORYX sob demanda (no chão carrega só o Verme Abissal assíncrono para silhueta no horizonte sem pesar o boot!)
    ensureJupiterSystems(startPreload = true, bossOnlyOnGround = false) {
      let createdAtmo = false;
      if (!bossOnlyOnGround && !this.jupiterAtmo && window.JupiterAtmosphereSystem) {
        this.jupiterAtmo = new window.JupiterAtmosphereSystem(this.scene);
        createdAtmo = true;
      }
      if (!this.krazothBoss && window.KrazothJupiterBoss) {
        this.krazothBoss = new window.KrazothJupiterBoss(this.scene);
        if (this.krazothBoss.setAudioMuted) this.krazothBoss.setAudioMuted(this.audioMuted);
      }
      if (createdAtmo && this.renderer && this.camera && this.jupiterAtmo && this.jupiterAtmo.approachGroup) {
        // Compila apenas o grupo leve de aproximação num mini-scene isolado (<1ms em vez de travar varrendo o deserto inteiro!)
        try {
          const miniScene = new THREE.Scene();
          const prevParent = this.jupiterAtmo.approachGroup.parent;
          const prevApp = this.jupiterAtmo.approachGroup.visible;
          this.jupiterAtmo.approachGroup.visible = true;
          miniScene.add(this.jupiterAtmo.approachGroup);
          this.renderer.compile(miniScene, this.camera);
          if (prevParent) prevParent.add(this.jupiterAtmo.approachGroup);
          this.jupiterAtmo.approachGroup.visible = prevApp;
        } catch (_) {}
      }
      if (startPreload && this.krazothBoss && this.krazothBoss.preload) {
        this.krazothBoss.preload();
      }
    }

    ensureIoMoonLoaded() {
      if (this._ioMoonTexRequested || !this.homePlanetUniforms) return;
      this._ioMoonTexRequested = true;
      const applyTex = (tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = 4;
        if ('encoding' in tex && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
        tex.needsUpdate = true;
        this.homePlanetUniforms.tIoSurface.value = tex;
      };
      if (typeof fetch === 'function' && typeof createImageBitmap === 'function') {
        fetch('textures/io_moon_4k.jpg?v=87')
          .then((r) => r.blob())
          .then((b) => createImageBitmap(b, { imageOrientation: 'flipY' }))
          .then((bmp) => applyTex(new THREE.Texture(bmp)))
          .catch(() => {
            const tl = new THREE.TextureLoader();
            const fb = tl.load('textures/io_moon_4k.jpg?v=87', () => applyTex(fb));
          });
      } else {
        const texLoader = new THREE.TextureLoader();
        const ioMoonTex = texLoader.load('textures/io_moon_4k.jpg?v=87', () => applyTex(ioMoonTex));
      }
    }

    // Pré-aquece SOMENTE os shaders ativos do planeta/deserto e Traje [K] (ZERO compilação de áreas invisíveis de Júpiter/Terra 4K no boot!)
    warmUpAllShaders() {
      const changed = [];
      let tempSuitModel = null;
      const suitCached = this.charCache && this.charCache.get('hero_trage');
      if (suitCached && suitCached.model && suitCached.model.parent !== this.heroRoot && suitCached.model.parent !== this.scene) {
        tempSuitModel = suitCached.model;
        tempSuitModel.visible = true;
        this.scene.add(tempSuitModel);
      }
      const skipRoots = new Set();
      if (this.solarZoom && this.solarZoom.group) skipRoots.add(this.solarZoom.group);
      if (this.homePlanetGroup) skipRoots.add(this.homePlanetGroup);
      if (this.jupiterAtmo && this.jupiterAtmo.group) skipRoots.add(this.jupiterAtmo.group);
      if (this.jupiterAtmo && this.jupiterAtmo.approachGroup) skipRoots.add(this.jupiterAtmo.approachGroup);
      if (this.krazothBoss && this.krazothBoss.sharkRoot) skipRoots.add(this.krazothBoss.sharkRoot);

      const walkWarm = (o) => {
        if (!o || o.isLight || skipRoots.has(o)) return;
        if (!o.visible && o !== this.giantPlanetMesh) {
          changed.push([o, o.visible, o.frustumCulled]);
          o.visible = true;
        }
        const ch = o.children;
        for (let i = 0; i < ch.length; i++) walkWarm(ch[i]);
      };
      walkWarm(this.scene);

      if (this.sunLight && this.sunLight.shadow) this.sunLight.shadow.bias = -0.00028;
      if (this.macroSunLight && this.macroSunLight.shadow) this.macroSunLight.shadow.bias = -0.00034;

      const prevEyeI = this.laserFX && this.laserFX.eyeLight ? this.laserFX.eyeLight.intensity : 0;
      const prevImpI = this.laserFX && this.laserFX.impactLight ? this.laserFX.impactLight.intensity : 0;
      if (this.laserFX && this.laserFX.eyeLight) this.laserFX.eyeLight.intensity = 1.0;
      if (this.laserFX && this.laserFX.impactLight) this.laserFX.impactLight.intensity = 1.0;
      if (this.carvableGroundData) {
        if (this.carvableGroundData.burnTex) this.carvableGroundData.burnTex.needsUpdate = true;
        if (this.carvableGroundData.trackTex) this.carvableGroundData.trackTex.needsUpdate = true;
      }
      try {
        this.renderer.compile(this.scene, this.camera);
        if (this.heatAura) {
          this.heatAura.setBeam(new THREE.Vector3(0, 1.6, 0), new THREE.Vector3(0, 0, -6), 1.0, true);
          this.heatAura.renderSceneWithHeatMirage(0.016, this.scene, this.camera, this.pos, 1.0, 0.4, 0.2);
          this.heatAura.setBeam(new THREE.Vector3(0, 1.6, 0), new THREE.Vector3(0, 0, -6), 0.0, false);
        } else {
          this.renderer.render(this.scene, this.camera);
        }
      } catch (_) {}
      if (tempSuitModel) {
        this.scene.remove(tempSuitModel);
      }
      if (this.laserFX && this.laserFX.eyeLight) this.laserFX.eyeLight.intensity = prevEyeI;
      if (this.laserFX && this.laserFX.impactLight) this.laserFX.impactLight.intensity = prevImpI;
      for (let i = 0; i < changed.length; i++) {
        changed[i][0].visible = changed[i][1];
        changed[i][0].frustumCulled = changed[i][2];
      }
    }

    // Resolução dinâmica ágil e estável: adapta escala GPU automaticamente mesmo no voo se FPS cair!
    updateAdaptiveResolution(rawDt) {
      if (this.isLaserFiring || (this.laserFX && this.laserFX.intensity > 0.05)) return;
      if (this.suitMorphState && this.suitMorphState.active) return;
      if (this.menuMode || (this.menuBlend || 0) > 0.05) return;
      if (this.jupEntryCut && this.jupEntryCut.active) return;
      if (this.spaceAscentCut && this.spaceAscentCut.active) return;
      const sb = this.spaceBlend || 0;
      if (sb > 0.02 && sb < 0.98) return;
      const jb = this.jupiterAtmo ? (this.jupiterAtmo.interiorBlend || 0) : 0;
      if (jb > 0.02 && jb < 0.95) return;
      if (this.krazothBoss && this.krazothBoss.cutsceneActive) return;
      this.perfEma = this.perfEma ? this.perfEma + (rawDt - this.perfEma) * 0.14 : rawDt;
      if (this.heatAura) {
        this.heatAura.lowPerfMode = (this.perfEma > 0.0185 || this.renderScale < 0.96);
      }
      this.perfCooldown -= rawDt;
      if (this.perfCooldown > 0) return;
      let next = this.renderScale;
      if (this.perfEma > 0.030 && this.renderScale > 0.62) next = Math.max(0.62, this.renderScale - 0.12);
      else if (this.perfEma > 0.022 && this.renderScale > 0.66) next = Math.max(0.66, this.renderScale - 0.10);
      else if (this.perfEma < 0.0155 && this.renderScale < 1.0) next = Math.min(1.0, this.renderScale + 0.06);
      if (Math.abs(next - this.renderScale) > 0.001) {
        this.renderScale = next;
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.0) * next);
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        if (this.heatAura) this.heatAura.lowPerfMode = (this.perfEma > 0.0185 || next < 0.96);
        this.perfCooldown = 2.6;
        this.perfEma = 0;
      } else {
        this.perfCooldown = 1.2;
      }
    }

    // Mapa IBL procedural de Deserto Dourado Escaldante (reflexo solar quente + rebote ocre da areia!)
    buildRealisticEnvironment() {
      if (!THREE.PMREMGenerator) return;
      try {
        const w = 256, h = 128;
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0.00, '#6a96ba');
        grad.addColorStop(0.26, '#c4b8a4');
        grad.addColorStop(0.45, '#f6c37d');
        grad.addColorStop(0.51, '#e89b4c');
        grad.addColorStop(0.64, '#8c4c1f');
        grad.addColorStop(1.00, '#4a240e');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Sol baixo amarelo-alaranjado brilhante no horizonte
        const sunGrad = ctx.createRadialGradient(w * 0.56, h * 0.44, 1, w * 0.56, h * 0.44, 38);
        sunGrad.addColorStop(0.00, 'rgba(255, 254, 232, 1.0)');
        sunGrad.addColorStop(0.22, 'rgba(255, 210, 110, 0.92)');
        sunGrad.addColorStop(0.55, 'rgba(255, 146, 52, 0.45)');
        sunGrad.addColorStop(1.00, 'rgba(255, 130, 40, 0.0)');
        ctx.fillStyle = sunGrad;
        ctx.fillRect(0, 0, w, h);

        const eqTex = new THREE.CanvasTexture(c);
        eqTex.mapping = THREE.EquirectangularReflectionMapping;
        if ('encoding' in eqTex && THREE.sRGBEncoding) eqTex.encoding = THREE.sRGBEncoding;
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        pmrem.compileEquirectangularShader();
        const envRT = pmrem.fromEquirectangular(eqTex);
        this.scene.environment = envRT.texture;
        eqTex.dispose();
        pmrem.dispose();
      } catch (_) {}
    }

    initSkyAndLights() {
      this.buildRealisticEnvironment();

      // Domo atmosférico + Espaço Sideral 3D Infinito SEM COSTURA (ZERO linha de divisão!) + Nuvens Volumétricas Realistas!
      const skyGeo = new THREE.SphereGeometry(22000, 48, 32);
      const skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          // CÉU VISTO DO PLANETA NO MESMO ESTILO DO ESPAÇO: PRETO PROFUNDO COM LARANJA-ESCURO/COBRE & ESTRELAS!
          topColor:     { value: new THREE.Color(0x040204) },
          midColor:     { value: new THREE.Color(0x160704) },
          horizonColor: { value: new THREE.Color(0x4c1b09) },
          sunGlowColor: { value: new THREE.Color(0xd65b18) },
          sunDir:       { value: DESERT_SUN_DIR.clone() },
          uTime:        { value: 0 },
          uSpaceBlend:  { value: 0 },
          uZoomSpaceBlend: { value: 0 },
          uSunScale:    { value: 1.0 },
        },
        vertexShader: [
          'varying vec3 vWorldPos;',
          'void main() {',
          '  // Direção pura a partir do centro do skyDome (= camera.position) -> Sol e estrelas 100% cravados no centro do flare em qualquer lugar do espaço!',
          '  vWorldPos = position;',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform vec3 topColor;',
          'uniform vec3 midColor;',
          'uniform vec3 horizonColor;',
          'uniform vec3 sunGlowColor;',
          'uniform vec3 sunDir;',
          'uniform float uTime;',
          'uniform float uSpaceBlend;',
          'uniform float uZoomSpaceBlend;',
          'uniform float uSunScale;',
          'varying vec3 vWorldPos;',
          'float cHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float cNoise(vec2 p){',
          '  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f);',
          '  return mix(mix(cHash(i), cHash(i+vec2(1.0,0.0)), u.x), mix(cHash(i+vec2(0.0,1.0)), cHash(i+vec2(1.0,1.0)), u.x), u.y);',
          '}',
          'float cFbm(vec2 p){',
          '  float v = 0.0; float a = 0.50;',
          '  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);',
          '  for (int i = 0; i < 5; i++) {',
          '    v += a * cNoise(p);',
          '    p = rot * p * 2.06 + vec2(17.1, 31.7);',
          '    a *= 0.50;',
          '  }',
          '  return v;',
          '}',
          '// Funções 3D puras na esfera unitária (ZERO atan/asin -> ZERO linha vertical de divisão em 360° no espaço!)',
          'float cHash3(vec3 p) {',
          '  p = fract(p * vec3(443.897, 441.423, 437.195));',
          '  p += dot(p, p.yzx + 19.19);',
          '  return fract((p.x + p.y) * p.z);',
          '}',
          'vec3 cHash33(vec3 p) {',
          '  p = fract(p * vec3(0.1031, 0.1030, 0.0973));',
          '  p += dot(p, p.yxz + 33.33);',
          '  return fract((p.xxy + p.yxx) * p.zyx);',
          '}',
          'float cNoise3(vec3 p) {',
          '  vec3 i = floor(p);',
          '  vec3 f = fract(p);',
          '  f = f * f * (3.0 - 2.0 * f);',
          '  float n000 = cHash3(i);',
          '  float n100 = cHash3(i + vec3(1.0, 0.0, 0.0));',
          '  float n010 = cHash3(i + vec3(0.0, 1.0, 0.0));',
          '  float n110 = cHash3(i + vec3(1.0, 1.0, 0.0));',
          '  float n001 = cHash3(i + vec3(0.0, 0.0, 1.0));',
          '  float n101 = cHash3(i + vec3(1.0, 0.0, 1.0));',
          '  float n011 = cHash3(i + vec3(0.0, 1.0, 1.0));',
          '  float n111 = cHash3(i + vec3(1.0, 1.0, 1.0));',
          '  return mix(',
          '    mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),',
          '    mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),',
          '    f.z',
          '  );',
          '}',
          'float cFbm3D(vec3 p) {',
          '  float v = 0.0; float a = 0.50;',
          '  for (int i = 0; i < 4; i++) {',
          '    v += a * cNoise3(p);',
          '    p = p * 2.04 + vec3(13.7, -9.3, 21.1);',
          '    a *= 0.50;',
          '  }',
          '  return v;',
          '}',
          'vec3 starLayer3D(vec3 dir, float scale, float density, float time) {',
          '  vec3 p = dir * scale;',
          '  vec3 id = floor(p);',
          '  vec3 f = fract(p) - 0.5;',
          '  vec3 rnd = cHash33(id);',
          '  float exists = step(1.0 - density, rnd.x);',
          '  vec3 offset = (rnd - 0.5) * 0.58;',
          '  float dist = length(f - offset);',
          '  float twinkle = 0.78 + 0.22 * sin(time * (1.8 + rnd.y * 4.2) + rnd.z * 62.8);',
          '  float core = smoothstep(0.13, 0.0, dist) * exists * twinkle;',
          '  float halo = exp(-dist * 12.0) * exists * 0.40 * twinkle;',
          '  vec3 sCol = mix(vec3(0.74, 0.86, 1.0), vec3(1.0, 0.89, 0.72), rnd.y);',
          '  return sCol * (core * 1.40 + halo);',
          '}',
          'void main() {',
          '  vec3 d = normalize(vWorldPos);',
          '  vec3 sDir = normalize(sunDir);',
          '  float spB = clamp(uSpaceBlend, 0.0, 1.0);',
          '  float h = clamp(d.y, 0.0, 1.0);',
          '  // CÉU DA SUPERFÍCIE NO MESMO VISUAL DO ESPAÇO (PRETO PROFUNDO + NEBULOSA LARANJA-COBRE + ESTRELAS — ZERO CÉU AZUL!)',
          '  vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.16, h));',
          '  vec3 upperMid = vec3(0.025, 0.010, 0.010);',
          '  col = mix(col, upperMid, smoothstep(0.10, 0.34, h));',
          '  col = mix(col, topColor, smoothstep(0.28, 0.72, h));',
          '  float sunDot = max(dot(d, sDir), 0.0);',
          '  float horizGlow = exp(-abs(d.y - 0.08) * 7.5) * pow(sunDot, 2.5);',
          '  col = mix(col, sunGlowColor * 0.82, clamp(horizGlow * 0.34, 0.0, 0.38));',
          '  float zB = clamp(uZoomSpaceBlend, 0.0, 1.0);',
          '  vec3 spaceVoid = mix(vec3(0.006, 0.003, 0.005), vec3(0.0018, 0.0028, 0.0085), zB);',
          '  col = mix(col, spaceVoid, smoothstep(0.04, 0.82, max(spB, zB)));',
          '  // Nuvens altas de GASES DE ENXOFRE AMARELADO visíveis da superfície cortando o céu acima do deserto!',
          '  float cMask = 0.0;',
          '  float horizFade = smoothstep(0.03, 0.22, d.y) * (1.0 - smoothstep(0.18, 0.68, spB));',
          '  vec3 cloudCol = vec3(0.0);',
          '  if (d.y > 0.02 && horizFade > 0.01 && zB < 0.5) {',
          '    vec2 skyPlane = d.xz / (d.y + 0.22);',
          '    vec2 sUv = skyPlane * 0.42 + vec2(uTime * 0.0085, -uTime * 0.0055);',
          '    float sc1 = cFbm3D(vec3(sUv, uTime * 0.003));',
          '    float sc2 = cFbm3D(vec3(sUv * 2.15 + vec2(sc1 * 1.9, -sc1 * 1.5), 2.4));',
          '    float scBillow = clamp((sc2 - sc1) * 2.3 + 0.54, 0.0, 1.0);',
          '    cMask = smoothstep(0.44, 0.78, sc1 * 0.56 + sc2 * 0.44);',
          '    vec3 sulfCShadow = vec3(0.30, 0.23, 0.045);',
          '    vec3 sulfCMid    = vec3(0.78, 0.64, 0.16);',
          '    vec3 sulfCLit    = vec3(1.00, 0.90, 0.40);',
          '    cloudCol = mix(sulfCShadow, sulfCMid, smoothstep(0.20, 0.72, scBillow));',
          '    cloudCol = mix(cloudCol, sulfCLit, pow(max(sunDot, 0.0), 2.5) * 0.62 + smoothstep(0.66, 0.94, sc2) * 0.46);',
          '  }',
          '  // Nebulosa cósmica 3D laranja-escuro/cobre + estrelas visíveis TANTO NA SUPERFÍCIE quanto no ESPAÇO!',
          '  float effSp = max(spB, zB);',
          '  float spaceVisAtmo = smoothstep(0.01, 0.22, d.y) * (1.0 - pow(sunDot, 2.6) * 0.65);',
          '  float spaceVisFull = max(spaceVisAtmo, smoothstep(0.04, 0.55, effSp) * (1.0 - pow(sunDot, 10.0) * 0.45));',
          '  if (spaceVisFull > 0.01) {',
          '    float nebW = cFbm3D(d * 3.1 + vec3(1.4, -2.8, 4.2));',
          '    float nebFilament = cFbm3D(d * 6.4 + vec3(nebW * 1.9, -nebW * 1.5, nebW * 1.2));',
          '    float cosmicBand = exp(-pow((d.y + 0.06 - d.x * 0.24 + d.z * 0.16) * 2.5, 2.0));',
          '    float ridgeNeb = pow(clamp(1.0 - abs(nebFilament - 0.50) * 3.4, 0.0, 1.0), 2.3);',
          '    // Nebulosa preto + laranja-escuro/cobre SEMPRE ativa na superfície e no espaço (idêntica à foto do espaço!)',
          '    float nebPresence = mix(0.92, 1.0, spB);',
          '    vec3 jupCosmicNeb = (vec3(0.46, 0.14, 0.032) * smoothstep(0.30, 0.78, nebW) * 0.50 + vec3(0.94, 0.34, 0.080) * ridgeNeb * 0.44) * (0.30 + 0.85 * cosmicBand) * nebPresence;',
          '    // Paleta espacial do Super Zoom: azul profundo, violeta e roxo sutis preservando centro limpo!',
          '    float sideClear = smoothstep(0.992, 0.84, sunDot);',
          '    vec3 blueVioletNeb = (vec3(0.055, 0.115, 0.36) * smoothstep(0.30, 0.80, nebW) * 0.55 + vec3(0.24, 0.085, 0.42) * ridgeNeb * 0.46) * (0.30 + 0.70 * cosmicBand) * sideClear * zB;',
          '    vec3 cosmicNeb = mix(jupCosmicNeb, blueVioletNeb, zB);',
          '    vec3 stars = starLayer3D(d, 86.0, 0.16 + 0.06 * effSp + 0.05 * zB, uTime) * (0.86 + 0.36 * effSp);',
          '    stars += starLayer3D(d + vec3(0.31, -0.17, 0.43), 46.0, 0.075 + 0.025 * effSp, uTime * 1.15) * (1.12 + 0.32 * effSp);',
          '    stars += starLayer3D(d + vec3(-0.57, 0.29, -0.19), 26.0, 0.026 + 0.012 * effSp, uTime * 0.85) * (1.28 + 0.28 * effSp);',
          '    col += (cosmicNeb + stars) * spaceVisFull;',
          '  }',
          '  if (cMask > 0.004) {',
          '    col = mix(col, cloudCol, cMask * 0.78 * horizFade * (1.0 - zB));',
          '  }',
          '  // Sol com ESCALA DINÂMICA (uSunScale): grande no início do zoom -> diminui progressivamente à distância!',
          '  float sSc = max(0.24, uSunScale);',
          '  float sunAng = acos(clamp(sunDot, -1.0, 1.0));',
          '  float scaledDot = cos(min(3.14159, sunAng / sSc));',
          '  float sDotPos = max(scaledDot, 0.0);',
          '  float sunPower = mix(1.0, 0.82, smoothstep(0.95, 0.35, sSc));',
          '  col += vec3(1.0, 0.52, 0.14) * pow(sDotPos, 16.0) * (0.20 + 0.16 * effSp) * sunPower;',
          '  col += vec3(1.0, 0.74, 0.26) * pow(sDotPos, 92.0) * (0.34 + 0.26 * effSp) * sunPower;',
          '  col += vec3(1.0, 0.90, 0.62) * pow(sDotPos, 520.0) * (0.60 + 0.40 * effSp) * sunPower;',
          '  float discR = 0.044 * sSc;',
          '  float sunDisc = 1.0 - smoothstep(discR * 0.68, discR * 1.04, sunAng);',
          '  col += vec3(1.0, 0.95, 0.82) * sunDisc * (0.95 + 0.50 * effSp);',
          '  if (effSp > 0.02 && sunDot > 0.35) {',
          '    vec3 sunRight = normalize(cross(vec3(0.0, 1.0, 0.0), sDir));',
          '    vec3 sunUp = cross(sDir, sunRight);',
          '    float sx = dot(d - sDir * sunDot, sunRight);',
          '    float sy = dot(d - sDir * sunDot, sunUp);',
          '    float anamStreak = exp(-abs(sy) * (165.0 / max(0.55, sSc))) * exp(-abs(sx) * (5.2 / max(0.55, sSc))) * smoothstep(0.45, 0.99, sunDot);',
          '    col += vec3(1.0, 0.66, 0.28) * anamStreak * effSp * 0.50 * sunPower;',
          '  }',
          '  if (d.y < 0.0 && effSp < 0.98) {',
          '    col = mix(col, vec3(0.68, 0.38, 0.16), smoothstep(0.0, -0.18, d.y) * (1.0 - smoothstep(0.10, 0.78, effSp)));',
          '  }',
          '  gl_FragColor = vec4(col, 1.0);',
          '}',
        ].join('\n'),
      });
      this.skyDome = new THREE.Mesh(skyGeo, skyMat);
      this.skyDome.renderOrder = -20;
      this.scene.add(this.skyDome);

      // JÚPITER GIGANTESCO & MUITO PRÓXIMO AO PLANETA (domina o céu preto-e-laranja com escala titânica!)
      const planetDir = new THREE.Vector3(0.18, 0.34, -0.922).normalize();
      this.surfacePlanetDir = planetDir.clone();
      this.spacePlanetDir = new THREE.Vector3(0.38, 0.12, -0.916).normalize();
      this.giantPlanetGroup = new THREE.Group();
      this.scene.add(this.giantPlanetGroup);

      // Campo 3D de 2.400 Estrelas Reais Cintilantes no Espaço Profundo (cobre 360°!)
      {
        const starCount = 2400;
        const sPos = new Float32Array(starCount * 3);
        const sCol = new Float32Array(starCount * 3);
        for (let i = 0; i < starCount; i++) {
          const az = Math.random() * Math.PI * 2;
          const isLower = i >= 1600;
          const el = isLower
            ? -(0.04 + Math.random() * (Math.PI * 0.44))
            : (0.11 + Math.pow(Math.random(), 0.78) * (Math.PI * 0.48 - 0.11));
          const rS = 19800;
          const sx = Math.cos(el) * Math.sin(az) * rS;
          const sy = Math.sin(el) * rS;
          const sz = Math.cos(el) * Math.cos(az) * rS;
          sPos[i * 3] = sx;
          sPos[i * 3 + 1] = sy;
          sPos[i * 3 + 2] = sz;
          const sDot = (sx * DESERT_SUN_DIR.x + sy * DESERT_SUN_DIR.y + sz * DESERT_SUN_DIR.z) / rS;
          const sunDim = Math.max(0.08, 1.0 - Math.pow(Math.max(0, sDot), 1.6) * 0.85) * (isLower ? 0.85 : THREE.MathUtils.smoothstep(el, 0.11, 0.34));
          const temp = Math.random();
          const br = (0.55 + Math.pow(Math.random(), 2.1) * 0.72) * sunDim;
          if (temp < 0.32) {
            sCol[i * 3] = 0.76 * br; sCol[i * 3 + 1] = 0.88 * br; sCol[i * 3 + 2] = 1.00 * br;
          } else if (temp < 0.72) {
            sCol[i * 3] = 1.00 * br; sCol[i * 3 + 1] = 0.97 * br; sCol[i * 3 + 2] = 0.92 * br;
          } else {
            sCol[i * 3] = 1.00 * br; sCol[i * 3 + 1] = 0.82 * br; sCol[i * 3 + 2] = 0.56 * br;
          }
        }
        const starGeo = new THREE.BufferGeometry();
        starGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
        starGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
        // Textura circular suave para estrelas distantes (ZERO quadrado branco!)
        const stC = document.createElement('canvas');
        stC.width = 32; stC.height = 32;
        const stCtx = stC.getContext('2d');
        const stG = stCtx.createRadialGradient(16, 16, 0.5, 16, 16, 15);
        stG.addColorStop(0.0, 'rgba(255,255,255,1.0)');
        stG.addColorStop(0.32, 'rgba(255,255,255,0.68)');
        stG.addColorStop(0.70, 'rgba(220,235,255,0.14)');
        stG.addColorStop(1.0, 'rgba(0,0,0,0.0)');
        stCtx.fillStyle = stG;
        stCtx.fillRect(0, 0, 32, 32);
        const starDotTex = new THREE.CanvasTexture(stC);

        const starMat = new THREE.PointsMaterial({
          map: starDotTex,
          size: 22,
          sizeAttenuation: true,
          vertexColors: true,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        });
        this.spaceStars = new THREE.Points(starGeo, starMat);
        this.spaceStars.renderOrder = -19;
        this.giantPlanetGroup.add(this.spaceStars);
      }

      // (Partículas brancas próximas ao jogador REMOVIDAS — espaço 100% limpo e profundo com estrelas apenas distantes!)
      this.spaceParallaxStars = null;

      const texLoader = new THREE.TextureLoader();
      // Novo Júpiter (Jupiter_diff.jpg enviado pelo usuário) com alta nitidez!
      const planetTex = texLoader.load('textures/jupiter_new.jpg?v=101');
      planetTex.wrapS = THREE.RepeatWrapping;
      planetTex.wrapT = THREE.ClampToEdgeWrapping;
      planetTex.generateMipmaps = true;
      planetTex.minFilter = THREE.LinearMipmapLinearFilter;
      planetTex.magFilter = THREE.LinearFilter;
      planetTex.anisotropy = 16;
      if ('encoding' in planetTex && THREE.sRGBEncoding) planetTex.encoding = THREE.sRGBEncoding;

      // JÚPITER COLOSSAL MUITO MAIOR E BEM PRÓXIMO AO PLANETA (ocupa arco titânico no céu e na órbita!)
      const planetDist = 12800;
      const planetRad = 10200;
      this.planetDist = planetDist;
      this.jupSpaceRad = planetRad;
      this.homeSpaceRad = 3650;
      this.homeSpaceCenter = new THREE.Vector3(0, -2350, 0);
      this.jupSpaceCenter = new THREE.Vector3(6400, 3800, -15200);
      const planetGeo = new THREE.SphereGeometry(planetRad, 72, 52);
      this.planetUniforms = {
        tPlanet: { value: planetTex },
        uSunDirP: { value: DESERT_SUN_DIR.clone() },
        uTimeP: { value: 0 },
        uSpaceBlend: { value: 0 },
        uJupProximity: { value: 0 },
        uJupVis: { value: 1 },
        uSkyHorizon: { value: new THREE.Color(0x4c1b09) },
        uSkyMid: { value: new THREE.Color(0x160704) },
        uSkyTop: { value: new THREE.Color(0x040204) },
      };
      const planetMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: true,
        depthTest: true,
        fog: false,
        uniforms: this.planetUniforms,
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
          'uniform sampler2D tPlanet;',
          'uniform vec3 uSunDirP;',
          'uniform float uTimeP;',
          'uniform float uSpaceBlend;',
          'uniform float uJupProximity;',
          'uniform float uJupVis;',
          'uniform vec3 uSkyHorizon;',
          'uniform vec3 uSkyMid;',
          'uniform vec3 uSkyTop;',
          'varying vec2 vUv;',
          'varying vec3 vNormW;',
          'varying vec3 vPosW;',
          'varying vec3 vLocalDir;',
          'float pHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float pNoise(vec2 p){',
          '  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f);',
          '  return mix(mix(pHash(i), pHash(i+vec2(1.0,0.0)), u.x), mix(pHash(i+vec2(0.0,1.0)), pHash(i+vec2(1.0,1.0)), u.x), u.y);',
          '}',
          'float pFbm(vec2 p){',
          '  float v = 0.0; float a = 0.54;',
          '  for (int i = 0; i < 3; i++) { v += a * pNoise(p); p = p * 2.07 + vec2(13.1, 7.7); a *= 0.48; }',
          '  return v;',
          '}',
          '// Ruído 3D ESFÉRICO isótropo (ZERO esticamento nos polos e ZERO costura mesmo colado em Júpiter!)',
          'float jH3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }',
          'float jN3(vec3 p){',
          '  vec3 i = floor(p), f = fract(p), u = f*f*(3.0-2.0*f);',
          '  float a = mix(mix(jH3(i), jH3(i+vec3(1,0,0)), u.x), mix(jH3(i+vec3(0,1,0)), jH3(i+vec3(1,1,0)), u.x), u.y);',
          '  float b = mix(mix(jH3(i+vec3(0,0,1)), jH3(i+vec3(1,0,1)), u.x), mix(jH3(i+vec3(0,1,1)), jH3(i+vec3(1,1,1)), u.x), u.y);',
          '  return mix(a, b, u.z);',
          '}',
          'float jFbm3(vec3 p){',
          '  float v = 0.0, a = 0.54;',
          '  for (int i = 0; i < 3; i++) { v += a * jN3(p); p = p * 2.04 + vec3(9.3, 13.7, 5.1); a *= 0.48; }',
          '  return v;',
          '}',
          'float jFbm3Fast(vec3 p){',
          '  return jN3(p) * 0.66 + jN3(p * 2.12 + vec3(7.1, 11.3, 4.7)) * 0.34;',
          '}',
          '// Amostragem direta com Mipmaps + Anisotropia (5x mais rapida que 5-tap manual e zero serrilhado!)',
          'vec3 sampleJupiterSoft(vec2 uv) {',
          '  return texture2D(tPlanet, vec2(uv.x, clamp(uv.y, 0.002, 0.998))).rgb;',
          '}',
          '// Campo tangencial estacionário de vórtice/ciclone (proporcional na esfera via cosLat -> ZERO esticamento!)',
          'vec2 pVortexVel(vec2 uv, vec2 center, vec2 rad, float strength, float cosLat) {',
          '  vec2 d = uv - center;',
          '  d.x -= floor(d.x + 0.5);',
          '  vec2 dn = vec2((d.x * 2.0 * cosLat) / rad.x, d.y / rad.y);',
          '  float r2 = dot(dn, dn);',
          '  if (r2 >= 1.0) return vec2(0.0);',
          '  float fall = (1.0 - r2) * (1.0 - r2) * smoothstep(0.0, 0.08, r2);',
          '  vec2 tang = vec2(-dn.y, dn.x) / max(0.22, sqrt(r2));',
          '  return vec2(tang.x * rad.x / (2.0 * cosLat), tang.y * rad.y) * strength * fall;',
          '}',
          'void main() {',
          '  vec3 nW = normalize(vNormW);',
          '  vec3 viewDir = normalize(cameraPosition - vPosW);',
          '  vec3 skyRay = normalize(vPosW - cameraPosition);',
          '  float spB = clamp(uSpaceBlend, 0.0, 1.0);',
          '  vec3 realSun = normalize(uSunDirP);',
          '  vec3 sunD = normalize(mix(realSun, normalize(vec3(0.68, 0.20, 0.70)), 0.38 + 0.16 * spB));',
          '  vec3 refUpP = abs(nW.y) > 0.96 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);',
          '  vec3 tU = normalize(cross(refUpP, nW));',
          '  vec3 tV = normalize(cross(nW, tU));',
          '  vec3 lDir = normalize(vLocalDir);',
          '  float prox = clamp(uJupProximity, 0.0, 1.0);',
          '  float lat = asin(clamp(lDir.y, -0.999, 0.999));',
          '  float cosLat = max(0.26, cos(lat));',
          '  // Rotação rígida ULTRA-LENTA de Júpiter (mantém o Olho Tornado e as faixas mais ricas virados diretamente para o player!)',
          '  vec2 baseUv = vec2(vUv.x + uTimeP * 0.00010, clamp(vUv.y, 0.002, 0.998));',
          '  // Grande Mancha Vermelha ALINHADA EXATAMENTE ao olho real da textura jupiter_new.jpg (u=0.245, v=0.365)!',
          '  vec2 grsCenter = vec2(0.245, 0.365);',
          '  vec2 grsRadArc = vec2(0.135, 0.088);',
          '  vec2 grsD = vec2(baseUv.x - grsCenter.x, baseUv.y - grsCenter.y);',
          '  grsD.x -= floor(grsD.x + 0.5);',
          '  vec2 grsN = vec2((grsD.x * 2.0 * cosLat) / grsRadArc.x, grsD.y / grsRadArc.y);',
          '  float grsR = length(grsN);',
          '  // Ruído 3D ESFÉRICO otimizado (2x mais rápido preservando 100% da nitidez da nova textura 4K!)',
          '  float rot3 = uTimeP * 0.0018;',
          '  float cR3 = cos(rot3), sR3 = sin(rot3);',
          '  vec3 lRot = vec3(lDir.x * cR3 - lDir.z * sR3, lDir.y, lDir.x * sR3 + lDir.z * cR3);',
          '  vec3 p3A = vec3(lRot.x * 7.5, lRot.y * 12.5, lRot.z * 7.5);',
          '  float w3A = jFbm3Fast(p3A);',
          '  float w3B = jFbm3Fast(p3A * 2.05 + vec3(w3A * 1.45, -w3A * 0.55, w3A * 1.35) + vec3(uTimeP * 0.012, 0.0, -uTimeP * 0.010));',
          '  float w3Fine = jN3(lRot * 24.0 + vec3(w3B * 1.8, w3A * 0.9, -w3B * 1.5));',
          '  // ADVECTION DUAL-PHASE (2 fases cíclicas com crossfade): nuvens e redemoinhos fluem eternamente SEM NUNCA esticar a textura!',
          '  float jetBand = sin(lat * 16.0) * 0.52 + cos(lat * 8.0) * 0.34 + sin(lat * 30.0) * 0.14;',
          '  vec2 flowVel = vec2((jetBand * 0.012 + (w3A - 0.5) * 0.008) / cosLat, (w3B - 0.5) * 0.0042);',
          '  flowVel += pVortexVel(baseUv, grsCenter,        vec2(0.18, 0.12),  0.22, cosLat);',
          '  flowVel += pVortexVel(baseUv, vec2(0.62, 0.44), vec2(0.11, 0.075), -0.18, cosLat);',
          '  flowVel += pVortexVel(baseUv, vec2(0.05, 0.35), vec2(0.10, 0.068),  0.16, cosLat);',
          '  flowVel += pVortexVel(baseUv, vec2(0.82, 0.58), vec2(0.11, 0.072), -0.17, cosLat);',
          '  flowVel += pVortexVel(baseUv, vec2(0.42, 0.62), vec2(0.10, 0.068),  0.16, cosLat);',
          '  float cyc = uTimeP * 0.065;',
          '  float ph0 = fract(cyc);',
          '  float ph1 = fract(cyc + 0.5);',
          '  float bl0 = abs(2.0 * ph0 - 1.0);',
          '  float wPh = bl0 * bl0 * (3.0 - 2.0 * bl0);',
          '  vec2 uvA = vec2(baseUv.x - flowVel.x * (ph0 - 0.5), clamp(baseUv.y - flowVel.y * (ph0 - 0.5), 0.002, 0.998));',
          '  vec2 uvB = vec2(baseUv.x - flowVel.x * (ph1 - 0.5), clamp(baseUv.y - flowVel.y * (ph1 - 0.5), 0.002, 0.998));',
          '  vec3 junoTex = mix(sampleJupiterSoft(uvA), sampleJupiterSoft(uvB), wPh);',
          '  // Gradiente isótropo na esfera em 2 amostras rápidas (4 fetches totais em vez de 6 -> 33% menos banda de textura!)',
          '  float epsU = 0.0018 / cosLat;',
          '  float epsV = 0.0036;',
          '  vec2 uvG = wPh < 0.5 ? uvA : uvB;',
          '  vec3 junoTexU = sampleJupiterSoft(uvG + vec2(epsU, 0.0));',
          '  vec3 junoTexV = sampleJupiterSoft(uvG + vec2(0.0, epsV));',
          '  // Mistura esférica 3D nos polos -> ZERO esticamento polar!',
          '  float polarMask = smoothstep(0.68, 0.92, abs(lDir.y));',
          '  vec3 junoCol = junoTex;',
          '  if (polarMask > 0.01) {',
          '    vec3 polarCol = mix(vec3(0.16, 0.22, 0.30), vec3(0.48, 0.35, 0.24), smoothstep(0.24, 0.78, w3B));',
          '    polarCol = mix(polarCol, vec3(0.76, 0.74, 0.70), smoothstep(0.56, 0.88, w3A) * 0.45);',
          '    junoCol = mix(junoCol, polarCol, polarMask * 0.88);',
          '  }',
          '  // PRESERVA A RIQUEZA NATURAL DE REDEMOINHOS DE gas_giant_4k.jpg + REALÇA PALETA DA REFERÊNCIA (azul-ardósia/azul-gelo + nuvens densas creme-brancas + caramelo/cobre)!',
          '  float jLuma  = clamp(dot(junoCol, vec3(0.30, 0.50, 0.20)), 0.0, 1.0);',
          '  float jLumaU = clamp(dot(junoTexU, vec3(0.30, 0.50, 0.20)), 0.0, 1.0);',
          '  float jLumaV = clamp(dot(junoTexV, vec3(0.30, 0.50, 0.20)), 0.0, 1.0);',
          '  // Detecta zonas naturalmente azuladas na própria textura + reforça festões azul-ardósia/azul-gelo na zona equatorial!',
          '  float natBlue = clamp((junoCol.b - junoCol.r) * 2.8 + 0.15, 0.0, 1.0);',
          '  float eqBlueZone = exp(-pow((vUv.y - 0.51) / 0.085, 2.0));',
          '  float northBlue  = exp(-pow((vUv.y - 0.70) / 0.055, 2.0)) * 0.72;',
          '  float southBlue  = exp(-pow((vUv.y - 0.29) / 0.050, 2.0)) * 0.65;',
          '  float blueMask = clamp((eqBlueZone * 0.95 + northBlue + southBlue) * (0.42 + 0.58 * w3B) * (1.0 - smoothstep(1.30, 0.65, grsR)) + natBlue * 0.55, 0.0, 0.95);',
          '  vec3 jUmber   = vec3(0.24, 0.115, 0.052);',
          '  vec3 jCaramel = vec3(0.68, 0.35, 0.135);',
          '  vec3 jOchre   = vec3(0.84, 0.59, 0.34);',
          '  vec3 jCream   = vec3(0.92, 0.88, 0.82);',
          '  float bt = smoothstep(0.08, 0.94, jLuma);',
          '  vec3 warmCol = mix(jUmber, jCaramel, smoothstep(0.0, 0.38, bt));',
          '  warmCol = mix(warmCol, jOchre, smoothstep(0.34, 0.68, bt));',
          '  warmCol = mix(warmCol, jCream, smoothstep(0.64, 0.96, bt));',
          '  vec3 slateBlue = vec3(0.22, 0.35, 0.49);',
          '  vec3 iceBlue   = vec3(0.56, 0.72, 0.85);',
          '  vec3 mistWhite = vec3(0.88, 0.92, 0.96);',
          '  vec3 blueCol = mix(slateBlue, iceBlue, smoothstep(0.18, 0.74, bt * 0.70 + w3A * 0.30));',
          '  blueCol = mix(blueCol, mistWhite, smoothstep(0.72, 0.96, bt * 0.75 + w3Fine * 0.25) * 0.75);',
          '  // Preserva 94% das faixas reais de jupiter_new.jpg com micro-contraste rico nas tempestades e redemoinhos!',
          '  vec3 gradedJup = mix(warmCol, blueCol, blueMask * 0.14);',
          '  vec3 sharpTex = pow(max(junoCol, vec3(0.001)), vec3(1.12)) * vec3(1.12, 1.06, 1.00);',
          '  junoCol = mix(sharpTex, gradedJup, 0.08);',
          '  float cloudPuff = smoothstep(0.62, 0.94, w3A * 0.52 + w3B * 0.32 + w3Fine * 0.26) * smoothstep(0.36, 0.86, jLuma);',
          '  junoCol = mix(junoCol, jCream, cloudPuff * 0.10);',
          '  // GRANDE MANCHA VERMELHA (REALÇA O OLHO REAL DA TEXTURA + ESPIRAL DE TORNADO PROFUNDO BEM VISÍVEL!)',
          '  float grsHeight = 0.0;',
          '  if (grsR < 2.15) {',
          '    float grsAng = atan(grsN.y, grsN.x);',
          '    float swirlAng = grsAng + (1.0 - smoothstep(0.0, 1.55, grsR)) * 5.6 - uTimeP * 0.26;',
          '    float spirA = pFbm(vec2(cos(swirlAng) * grsR * 2.8 + 4.1, sin(swirlAng) * grsR * 2.8 - 2.3));',
          '    float spirB = pFbm(vec2(grsR * 5.6 - uTimeP * 0.09 + spirA * 1.40, swirlAng * 1.7));',
          '    float rings = sin(grsR * 24.0 + spirA * 5.4 - uTimeP * 0.62) * 0.5 + 0.5;',
          '    float haloMask  = smoothstep(1.75, 0.88, grsR) * smoothstep(0.48, 0.98, grsR);',
          '    float outerRing = smoothstep(1.18, 0.58, grsR);',
          '    float coreEye   = smoothstep(0.76, 0.12, grsR);',
          '    grsHeight = outerRing * (0.65 + 0.45 * rings);',
          '    vec3 grsCream   = vec3(0.92, 0.82, 0.68);',
          '    vec3 grsAmber   = vec3(0.88, 0.42, 0.12);',
          '    vec3 grsCrimson = vec3(0.74, 0.24, 0.055);',
          '    vec3 grsDeepEye = vec3(0.46, 0.12, 0.028);',
          '    vec3 eyeCol = mix(grsAmber, grsCrimson, smoothstep(0.16, 0.84, spirB * 0.58 + rings * 0.42));',
          '    eyeCol = mix(eyeCol, grsDeepEye, coreEye * (0.48 + 0.52 * (1.0 - spirA)));',
          '    eyeCol = mix(eyeCol, grsCream, smoothstep(0.70, 0.95, rings * spirA) * (1.0 - coreEye * 0.72) * 0.42);',
          '    float topArc = exp(-pow((grsN.y - 1.08 + 0.16 * grsN.x * grsN.x) / 0.36, 2.0)) * smoothstep(1.9, 0.52, abs(grsN.x));',
          '    junoCol = mix(junoCol, mix(vec3(0.48, 0.18, 0.06), grsCream, spirA * 0.55), topArc * 0.42);',
          '    junoCol = mix(junoCol, mix(grsCream, grsAmber, spirB * 0.50), haloMask * 0.45);',
          '    junoCol = mix(junoCol, eyeCol, outerRing * 0.68);',
          '  }',
          '  // RELEVO VOLUMÉTRICO 3D REAL DAS NUVENS DENSAS (sombra suave entre camadas altas e baixas, ZERO esticamento e ZERO branco estourado!)',
          '  float dHU = clamp((jLumaU - jLuma) * 3.4 + (w3A - w3B) * 0.55 + (w3Fine - 0.5) * 0.30, -0.36, 0.36);',
          '  float dHV = clamp((jLumaV - jLuma) * 3.6 + (w3B - w3Fine) * 0.45 + grsHeight * 0.24, -0.36, 0.36);',
          '  vec3 nCloud = normalize(nW - tU * dHU * 0.85 - tV * dHV * 0.85);',
          '  float ndlSphere = dot(nW, sunD);',
          '  float ndlCloud  = dot(nCloud, sunD);',
          '  float sphereDayMask = smoothstep(-0.15, 0.32, ndlSphere);',
          '  float cloudRelief = mix(0.76, 1.18, smoothstep(-0.24, 0.52, ndlCloud - ndlSphere + 0.26));',
          '  // Exposição fílmica equilibrada (preserva 100% do detalhe das nuvens mesmo no lado mais iluminado pelo Sol!)',
          '  float dayLight = pow(smoothstep(-0.10, 0.92, ndlSphere), 0.88) * sphereDayMask * mix(1.0, cloudRelief, 0.82);',
          '  float terminatorBand = exp(-pow((ndlSphere - 0.03) * 4.0, 2.0)) * smoothstep(-0.18, 0.32, ndlSphere);',
          '  vec3 twilightScat = vec3(0.50, 0.23, 0.085) * terminatorBand * (0.20 + 0.14 * spB);',
          '  float limbCos = clamp(dot(nW, viewDir), 0.0, 1.0);',
          '  float limbDark = pow(limbCos, 0.26);',
          '  // LUZ LEVE E ELEGANTE NAS BORDAS DE JÚPITER (contorno fino luminoso dourado-creme + leve tom azul-celeste igual à foto!)',
          '  float fresAtmo = pow(max(1.0 - limbCos, 0.0001), 4.2);',
          '  float thinRimLine = exp(-pow((limbCos - 0.036) * 28.0, 2.0)) + pow(max(1.0 - limbCos, 0.0), 10.0) * 0.55;',
          '  float backSunEdge = pow(max(dot(skyRay, realSun), 0.0), 6.0);',
          '  float rimSunMask = smoothstep(-0.06, 0.48, ndlSphere);',
          '  vec3 rimBlueTint   = vec3(0.62, 0.78, 0.95);',
          '  vec3 rimGoldenEdge = vec3(0.98, 0.76, 0.48);',
          '  vec3 rimAtmoCol = mix(rimBlueTint, rimGoldenEdge, clamp(0.60 + backSunEdge * 0.55 - blueMask * 0.25, 0.0, 1.0));',
          '  float nightFloor = mix(0.022, 0.008, spB);',
          '  vec3 litCol = junoCol * (nightFloor + dayLight * (0.98 + 0.06 * spB)) * limbDark + twilightScat;',
          '  // Compressão suave de altas luzes -> ZERO branco estourado mesmo em close-up na órbita!',
          '  litCol = litCol / (vec3(1.0) + max(litCol - vec3(0.76), vec3(0.0)) * 0.78);',
          '  litCol += rimAtmoCol * (fresAtmo * (0.24 + 0.16 * spB) + thinRimLine * (0.34 + 0.22 * spB)) * max(rimSunMask, backSunEdge * 0.72 * smoothstep(-0.12, 0.30, ndlSphere));',
          '  // Mistura atmosférica escura-cobre combinando com o céu preto-e-laranja da superfície!',
          '  vec3 finalCol = litCol;',
          '  float dustW1 = 0.0;',
          '  if (spB < 0.96) {',
          '    float hSky = clamp(skyRay.y, 0.0, 1.0);',
          '    vec3 atmCol = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.18, hSky));',
          '    atmCol = mix(atmCol, uSkyTop, smoothstep(0.16, 0.58, hSky));',
          '    float atmScatter = mix(0.28, 0.02, smoothstep(0.0, 0.34, hSky)) * (1.0 - spB);',
          '    finalCol = mix(litCol, atmCol, clamp(atmScatter, 0.0, 0.32));',
          '    if (hSky < 0.14) {',
          '      float azim = atan(skyRay.x, skyRay.z);',
          '      dustW1 = pFbm(vec2(azim * 7.5 + uTimeP * 0.010, skyRay.y * 26.0));',
          '      float desertHazeBand = exp(-hSky * 16.0) * 0.45 * (1.0 - spB);',
          '      finalCol = mix(finalCol, vec3(0.32, 0.12, 0.045), desertHazeBand);',
          '    }',
          '  }',
          '  float edgeAA = smoothstep(0.0, 0.032, limbCos);',
          '  float horizCut = mix(smoothstep(-0.025, 0.042 + dustW1 * 0.028, skyRay.y), 1.0, smoothstep(0.15, 0.65, spB));',
          '  float visAlpha = edgeAA * horizCut * clamp(uJupVis, 0.0, 1.0);',
          '  if (visAlpha < 0.005) discard;',
          '  gl_FragColor = vec4(finalCol, visAlpha);',
          '}',
        ].join('\n'),
      });
      this.giantPlanetMesh = new THREE.Mesh(planetGeo, planetMat);
      this.giantPlanetMesh.position.copy(planetDir).multiplyScalar(planetDist);
      // Orientação calibrada para o OLHO TORNADO (u=0.245, v=0.365) e as faixas mais detalhadas ficarem BEM DE FRENTE, acima do horizonte e iluminados pelo Sol!
      this.giantPlanetMesh.rotation.set(-0.22, -0.52, 0.14);
      this.giantPlanetMesh.renderOrder = -15;
      this.giantPlanetGroup.add(this.giantPlanetMesh);

      // Fina camada luminosa atmosférica externa contornando a curvatura de Júpiter (azul-celeste Juno + coroa dourada do Sol atrás!)
      const haloGeo = new THREE.SphereGeometry(planetRad * 1.032, 48, 36);
      const haloMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        blending: THREE.AdditiveBlending,
        fog: false,
        uniforms: {
          uSunDirP: this.planetUniforms.uSunDirP,
          uSpaceBlend: this.planetUniforms.uSpaceBlend,
        },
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
          'uniform vec3 uSunDirP;',
          'uniform float uSpaceBlend;',
          'varying vec3 vNormW;',
          'varying vec3 vPosW;',
          'void main() {',
          '  vec3 nW = normalize(vNormW);',
          '  vec3 viewD = normalize(cameraPosition - vPosW);',
          '  vec3 skyRay = normalize(vPosW - cameraPosition);',
          '  vec3 effSunH = normalize(mix(normalize(uSunDirP), normalize(vec3(0.76, 0.24, 0.60)), 0.35 + 0.15 * clamp(uSpaceBlend, 0.0, 1.0)));',
          '  float backSun = pow(max(dot(skyRay, normalize(uSunDirP)), 0.0), 5.0);',
          '  float ndv = clamp(dot(-nW, viewD), 0.0, 1.0);',
          '  float thinArc = pow(ndv, 5.4) * smoothstep(0.0, 0.24, ndv) * smoothstep(0.0, 0.35, 1.0 - ndv);',
          '  float sunSide = smoothstep(-0.04, 0.65, dot(nW, effSunH));',
          '  float horizCut = mix(smoothstep(-0.01, 0.10, skyRay.y), 1.0, smoothstep(0.15, 0.65, uSpaceBlend));',
          '  vec3 col = mix(vec3(0.56, 0.78, 1.06), vec3(1.12, 0.84, 0.50), clamp(backSun * 1.2 + (1.0 - uSpaceBlend) * 0.42, 0.0, 1.0));',
          '  gl_FragColor = vec4(col * thinArc * (0.04 + (0.52 + 0.46 * uSpaceBlend) * max(sunSide, backSun * sunSide)) * horizCut, 1.0);',
          '}',
        ].join('\n'),
      });
      this.giantPlanetHalo = new THREE.Mesh(haloGeo, haloMat);
      this.giantPlanetHalo.position.copy(this.giantPlanetMesh.position);
      this.giantPlanetHalo.renderOrder = -16;
      this.giantPlanetGroup.add(this.giantPlanetHalo);

      // (Planeta menor na frente de Júpiter REMOVIDO conforme solicitado — vista limpa e colossal de Júpiter!)

      // LUA DE ENXOFRE DE JÚPITER (IO) 4K: placeholder mínimo no deserto; baixa textura 4K só ao subir para a órbita espacial!
      const ioPlaceholder = new THREE.DataTexture(new Uint8Array([196, 152, 84, 255]), 1, 1, THREE.RGBAFormat);
      ioPlaceholder.needsUpdate = true;

      this.homePlanetGroup = new THREE.Group();
      this.homePlanetGroup.visible = false;
      this.homePlanetUniforms = {
        tIoSurface: { value: ioPlaceholder },
        uSunDirH: { value: DESERT_SUN_DIR.clone() },
        uTimeH: { value: 0 },
        uHomeAlpha: { value: 0 },
      };

      const homeRad = 3650;
      const homeSurfGeo = new THREE.SphereGeometry(homeRad, 64, 48);
      const homeSurfMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: true,
        fog: false,
        uniforms: this.homePlanetUniforms,
        vertexShader: [
          'varying vec3 vNormW;',
          'varying vec3 vPosW;',
          'varying vec3 vLocalDir;',
          'void main() {',
          '  vLocalDir = normalize(position);',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  vPosW = wp.xyz;',
          '  vNormW = normalize(mat3(modelMatrix) * normal);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform sampler2D tIoSurface;',
          'uniform vec3 uSunDirH;',
          'uniform float uTimeH;',
          'uniform float uHomeAlpha;',
          'varying vec3 vNormW;',
          'varying vec3 vPosW;',
          'varying vec3 vLocalDir;',
          '// Amostragem 4K sem costura em 360° (esférica equiretangular + triplanar nos polos e costura -> ZERO ruído artificial e ZERO esticamento!)',
          'vec3 sampleIo4K(vec3 d) {',
          '  vec3 n = normalize(d);',
          '  float lon = atan(n.z, n.x);',
          '  float u = lon / 6.2831853 + 0.5;',
          '  float v = asin(clamp(n.y, -0.999, 0.999)) / 3.14159265 + 0.5;',
          '  vec3 colA = texture2D(tIoSurface, vec2(u, clamp(v, 0.015, 0.985))).rgb;',
          '  // Crossfade invisível na linha da costura longitudinal (u próximo de 0 ou 1)',
          '  float seamDist = min(u, 1.0 - u);',
          '  if (seamDist < 0.08) {',
          '    vec3 colB = texture2D(tIoSurface, vec2(fract(u + 0.5), clamp(v, 0.015, 0.985))).rgb;',
          '    colA = mix(colB, colA, smoothstep(0.0, 0.08, seamDist));',
          '  }',
          '  // Mistura planar suave nos polos para ZERO beliscão polar!',
          '  float polarM = smoothstep(0.76, 0.96, abs(n.y));',
          '  if (polarM > 0.005) {',
          '    vec2 pUv = clamp(n.xz * 0.42 + 0.5, 0.02, 0.98);',
          '    vec3 colP = texture2D(tIoSurface, pUv).rgb;',
          '    colA = mix(colA, colP, polarM);',
          '  }',
          '  return colA;',
          '}',
          'void main() {',
          '  if (uHomeAlpha < 0.01) discard;',
          '  vec3 nW = normalize(vNormW);',
          '  vec3 lDir = normalize(vLocalDir);',
          '  vec3 viewD = normalize(cameraPosition - vPosW);',
          '  vec3 sunD = normalize(uSunDirH);',
          '  vec3 refUp = abs(nW.y) > 0.96 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);',
          '  vec3 tU = normalize(cross(refUp, nW));',
          '  vec3 tV = normalize(cross(nW, tU));',
          '  vec3 alb = sampleIo4K(lDir);',
          '  // Relevo 3D ultra-nítido calculado direto do gradiente da textura 4K real (ZERO bolotas artificiais!)',
          '  float eps = 0.0022;',
          '  float l0 = dot(alb, vec3(0.32, 0.52, 0.16));',
          '  float lU = dot(sampleIo4K(normalize(lDir + tU * eps)), vec3(0.32, 0.52, 0.16));',
          '  float lV = dot(sampleIo4K(normalize(lDir + tV * eps)), vec3(0.32, 0.52, 0.16));',
          '  float gU = clamp((lU - l0) * 5.2, -0.35, 0.35);',
          '  float gV = clamp((lV - l0) * 5.2, -0.35, 0.35);',
          '  vec3 nRelief = normalize(nW - tU * gU * 0.72 - tV * gV * 0.72);',
          '  // Gradeamento cromático deserto vulcânico alaranjado/âmbar/terracota (combinando com o deserto lá embaixo!)',
          '  vec3 albLin = pow(max(alb, vec3(0.001)), vec3(1.12));',
          '  vec3 desertOrange = vec3(albLin.r * 1.18 + albLin.g * 0.10, pow(max(albLin.g, 0.001), 1.32) * 0.56 + albLin.r * 0.12, pow(max(albLin.b, 0.001), 1.48) * 0.22 + albLin.r * 0.03);',
          '  alb = mix(albLin * vec3(1.14, 0.68, 0.34), desertOrange, 0.78);',
          '  float ndlSphere = dot(nW, sunD);',
          '  float ndlRelief = dot(nRelief, sunD);',
          '  float daySphere = smoothstep(-0.14, 0.28, ndlSphere);',
          '  float day = smoothstep(-0.10, 0.88, ndlRelief) * daySphere;',
          '  float twi = exp(-pow((ndlSphere - 0.02) * 3.8, 2.0)) * smoothstep(-0.22, 0.36, ndlSphere);',
          '  float limb = clamp(dot(nW, viewD), 0.0, 1.0);',
          '  float fres = pow(max(1.0 - limb, 0.0001), 3.4);',
          '  float thinRim = exp(-pow((limb - 0.048) * 20.0, 2.0)) + pow(max(1.0 - limb, 0.0), 7.2) * 0.72;',
          '  float sunSideBloom = pow(smoothstep(-0.18, 0.84, ndlSphere), 1.25);',
          '  vec3 atmoRim = mix(vec3(1.18, 0.48, 0.14), vec3(1.52, 1.06, 0.56), smoothstep(0.05, 0.80, ndlSphere));',
          '  vec3 col = alb * (0.026 + day * 1.14) * pow(limb, 0.18) + vec3(0.92, 0.42, 0.10) * twi * 0.30;',
          '  col = col / (vec3(1.0) + max(col - vec3(0.86), vec3(0.0)) * 0.58);',
          '  // Leve bloom solar quente nas bordas iluminadas do planeta!',
          '  col += atmoRim * (fres * 0.34 + thinRim * 0.64) * sunSideBloom;',
          '  float edgeAA = smoothstep(0.0, 0.028, limb);',
          '  gl_FragColor = vec4(col, uHomeAlpha * edgeAA);',
          '}',
        ].join('\n'),
      });
      this.homePlanetMesh = new THREE.Mesh(homeSurfGeo, homeSurfMat);
      this.homePlanetMesh.rotation.set(1.28, 0.55, 0.18);
      this.homePlanetMesh.renderOrder = -14;
      this.homePlanetGroup.add(this.homePlanetMesh);

      // Plumas vulcânicas sutis de dióxido de enxofre (SO2) elevando-se sobre a superfície de Io
      const homeCloudsGeo = new THREE.SphereGeometry(homeRad * 1.018, 44, 30);
      const homeCloudsMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        fog: false,
        uniforms: this.homePlanetUniforms,
        vertexShader: [
          'varying vec3 vNormW;',
          'varying vec3 vPosW;',
          'varying vec3 vLocalDir;',
          'void main() {',
          '  vLocalDir = normalize(position);',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  vPosW = wp.xyz;',
          '  vNormW = normalize(mat3(modelMatrix) * normal);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform vec3 uSunDirH;',
          'uniform float uTimeH;',
          'uniform float uHomeAlpha;',
          'varying vec3 vNormW;',
          'varying vec3 vPosW;',
          'varying vec3 vLocalDir;',
          'float hcH3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }',
          'float hcN3(vec3 p){',
          '  vec3 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f);',
          '  float a=mix(mix(hcH3(i),hcH3(i+vec3(1,0,0)),u.x),mix(hcH3(i+vec3(0,1,0)),hcH3(i+vec3(1,1,0)),u.x),u.y);',
          '  float b=mix(mix(hcH3(i+vec3(0,0,1)),hcH3(i+vec3(1,0,1)),u.x),mix(hcH3(i+vec3(0,1,1)),hcH3(i+vec3(1,1,1)),u.x),u.y);',
          '  return mix(a,b,u.z);',
          '}',
          'float hcFbm3(vec3 p){ return hcN3(p) * 0.65 + hcN3(p * 2.04 + vec3(6.3, 9.7, 4.1)) * 0.35; }',
          'void main() {',
          '  if (uHomeAlpha < 0.01) discard;',
          '  vec3 lDir = normalize(vLocalDir);',
          '  // Plumas vulcânicas tênues de enxofre branco-amarelado (sem cobrir as crateras de Io!)',
          '  float w = hcFbm3(lDir * 4.2 + vec3(uTimeH * 0.008, 0.0, -uTimeH * 0.006));',
          '  float dens = smoothstep(0.60, 0.88, hcFbm3(lDir * 6.4 + vec3(w * 1.4, -w * 1.1, w * 1.2) + vec3(uTimeH * 0.012, 0.0, 0.0)));',
          '  if (dens < 0.02) discard;',
          '  vec3 nW = normalize(vNormW);',
          '  float ndl = dot(nW, normalize(uSunDirH));',
          '  float day = smoothstep(-0.16, 0.58, ndl);',
          '  vec3 col = mix(vec3(0.10, 0.05, 0.02), vec3(0.98, 0.72, 0.44), day);',
          '  float limb = clamp(dot(nW, normalize(cameraPosition - vPosW)), 0.0, 1.0);',
          '  gl_FragColor = vec4(col, dens * 0.22 * uHomeAlpha * smoothstep(0.0, 0.14, limb));',
          '}',
        ].join('\n'),
      });
      this.homePlanetClouds = new THREE.Mesh(homeCloudsGeo, homeCloudsMat);
      this.homePlanetClouds.rotation.set(1.28, 0.55, 0.18);
      this.homePlanetClouds.renderOrder = -13;
      this.homePlanetGroup.add(this.homePlanetClouds);

      // Leve bloom solar alaranjado/dourado abraçando as bordas iluminadas do planeta no espaço!
      const homeHaloGeo = new THREE.SphereGeometry(homeRad * 1.088, 44, 32);
      const homeHaloMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
        uniforms: this.homePlanetUniforms,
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
          'uniform vec3 uSunDirH;',
          'uniform float uHomeAlpha;',
          'varying vec3 vNormW;',
          'varying vec3 vPosW;',
          'void main() {',
          '  if (uHomeAlpha < 0.01) discard;',
          '  vec3 nW = normalize(vNormW);',
          '  vec3 viewD = normalize(cameraPosition - vPosW);',
          '  float ndv = clamp(dot(-nW, viewD), 0.0, 1.0);',
          '  float outerBloom = pow(ndv, 3.8) * smoothstep(0.0, 0.26, ndv) * smoothstep(0.0, 0.42, 1.0 - ndv);',
          '  float tightRim = pow(ndv, 8.5) * smoothstep(0.0, 0.35, 1.0 - ndv);',
          '  float sunSide = smoothstep(-0.22, 0.78, dot(nW, normalize(uSunDirH)));',
          '  vec3 warmOrange = vec3(1.18, 0.48, 0.12);',
          '  vec3 solarGold = vec3(1.68, 1.16, 0.54);',
          '  vec3 col = mix(warmOrange, solarGold, pow(sunSide, 1.25));',
          '  float glow = (outerBloom * 0.58 + tightRim * 0.65) * (0.08 + 0.96 * pow(sunSide, 1.35));',
          '  gl_FragColor = vec4(col * glow * uHomeAlpha, 1.0);',
          '}',
        ].join('\n'),
      });
      this.homePlanetHalo = new THREE.Mesh(homeHaloGeo, homeHaloMat);
      this.homePlanetHalo.renderOrder = -12;
      this.homePlanetGroup.add(this.homePlanetHalo);
      this.homePlanetGroup.position.set(0, -4450, -950);
      this.giantPlanetGroup.add(this.homePlanetGroup);

      // Camada 3D de NUVENS VOLUMÉTRICAS REALISTAS flutuando sobre o deserto (visíveis do solo e atravessáveis no voo!)
      const cc = document.createElement('canvas');
      cc.width = 256; cc.height = 128;
      const cctx = cc.getContext('2d');
      cctx.clearRect(0, 0, 256, 128);
      const puffs = [
        [128, 72, 62, 0.44], [86, 76, 46, 0.38], [172, 74, 48, 0.38],
        [110, 56, 42, 0.46], [148, 58, 40, 0.42], [60, 82, 32, 0.30], [198, 82, 30, 0.28],
      ];
      for (let i = 0; i < puffs.length; i++) {
        const [px, py, pr, pa] = puffs[i];
        const cg = cctx.createRadialGradient(px, py - pr * 0.2, pr * 0.08, px, py, pr);
        cg.addColorStop(0.0, `rgba(255, 245, 228, ${pa})`);
        cg.addColorStop(0.55, `rgba(236, 214, 188, ${pa * 0.64})`);
        cg.addColorStop(0.85, `rgba(196, 170, 148, ${pa * 0.22})`);
        cg.addColorStop(1.0, 'rgba(180, 152, 130, 0.0)');
        cctx.fillStyle = cg;
        cctx.beginPath(); cctx.arc(px, py, pr, 0, Math.PI * 2); cctx.fill();
      }
      const skyCloudTex = new THREE.CanvasTexture(cc);
      if ('encoding' in skyCloudTex && THREE.sRGBEncoding) skyCloudTex.encoding = THREE.sRGBEncoding;
      this.skyClouds = [];
      const skySulfColors = [0xd8bc38, 0xa88a20, 0xeed254, 0x7c6416];
      for (let i = 0; i < 62; i++) {
        const cMat = new THREE.SpriteMaterial({
          map: skyCloudTex,
          // Gases/nuvens de ENXOFRE AMARELADO bem visíveis da superfície pairando sobre o deserto e vulcões!
          color: skySulfColors[i % skySulfColors.length],
          transparent: true,
          opacity: 0.30 + Math.random() * 0.22,
          depthWrite: false,
          fog: false,
        });
        const sp = new THREE.Sprite(cMat);
        const wSc = 380 + Math.random() * 540;
        const hSc = 110 + Math.random() * 145;
        sp.scale.set(wSc, hSc, 1);
        const ang = (i / 62) * Math.PI * 2 + Math.random() * 0.35;
        const dist = 260 + Math.random() * 3400;
        // Nuvens amarelas de enxofre visíveis olhando do chão (680m..1680m) e atravessáveis no voo!
        sp.position.set(Math.cos(ang) * dist, 680 + Math.random() * 1000, Math.sin(ang) * dist);
        this.scene.add(sp);
        this.skyClouds.push({ sp, spd: 6.0 + Math.random() * 7.5 });
      }

      // Camada densa de GASES DE ENXOFRE AMARELADO na subida (1050m..1850m): cobre a visão voando para o espaço!
      this.ascentClouds = [];
      const ascSulfColors = [0xf2d84c, 0xd4b22a, 0x9c861e, 0xe8cc3e];
      for (let i = 0; i < 46; i++) {
        const aMat = new THREE.SpriteMaterial({
          map: skyCloudTex,
          color: ascSulfColors[i % ascSulfColors.length],
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
          fog: false,
        });
        const sp = new THREE.Sprite(aMat);
        const baseW = 120 + Math.random() * 185;
        const baseH = 56 + Math.random() * 82;
        sp.scale.set(baseW, baseH, 1);
        const ang = (i / 46) * Math.PI * 2 + Math.random() * 0.4;
        const rad = 18 + Math.random() * 195;
        const yAlt = 1080 + (i / 46) * 760 + (Math.random() - 0.5) * 48;
        sp.position.set(Math.cos(ang) * rad, yAlt, Math.sin(ang) * rad);
        sp.visible = false;
        this.scene.add(sp);
        this.ascentClouds.push({
          sp,
          baseW,
          baseH,
          baseY: yAlt,
          baseOp: 0.56 + Math.random() * 0.30,
          spdX: (Math.random() - 0.5) * 10.0 + 5.0,
          spdZ: (Math.random() - 0.5) * 8.0,
        });
      }

      // Banco de nuvens sulfúricas amareladas na frente da base de Júpiter no horizonte (deixando o topo e o olho nítidos!)
      this.planetClouds = [];
      const pAz = Math.atan2(planetDir.x, planetDir.z);
      for (let i = 0; i < 16; i++) {
        const near = i % 3 === 0;
        const dist = near ? 4200 + Math.random() * 1400 : 5600 + Math.random() * 1800;
        const az = pAz + (Math.random() - 0.5) * 1.15;
        const el = (near ? 0.04 : 0.06) + Math.random() * (near ? 0.18 : 0.24);
        const cMat = new THREE.SpriteMaterial({
          map: skyCloudTex,
          color: i % 2 === 0 ? 0xe4c64c : 0xb8962a,
          transparent: true,
          opacity: near ? 0.36 + Math.random() * 0.16 : 0.28 + Math.random() * 0.16,
          depthWrite: false,
          fog: false,
        });
        const sp = new THREE.Sprite(cMat);
        const wSc = (near ? 1400 : 1950) + Math.random() * 1300;
        sp.scale.set(wSc, wSc * (0.16 + Math.random() * 0.08), 1);
        sp.position.set(Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
        sp.renderOrder = -10;
        this.giantPlanetGroup.add(sp);
        this.planetClouds.push({ sp, spd: 2.0 + Math.random() * 3.0, dir: i % 2 === 0 ? 1 : -1 });
      }

      // Iluminação natural rica e equilibrada: céu quente + bounce alaranjado da areia do deserto + sombras Dual-Cascade!
      const hemi = new THREE.HemisphereLight(0xffddb8, 0xa84b1c, 0.50);
      this.hemiLight = hemi;
      this.scene.add(hemi);

      // Sol Unificado Single-Cascade (116x116m em 1024px): brilhante sem estourar branco e 56% menos fill-rate de sombra na GPU!
      const sun = new THREE.DirectionalLight(0xffcb82, 2.38);
      sun.position.copy(DESERT_SUN_DIR).multiplyScalar(240);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 20;
      sun.shadow.camera.far = 560;
      const sd = 58;
      sun.shadow.camera.left = -sd;
      sun.shadow.camera.right = sd;
      sun.shadow.camera.top = sd;
      sun.shadow.camera.bottom = -sd;
      sun.shadow.bias = -0.00032;
      sun.shadow.normalBias = 0.048;
      sun.shadow.radius = 2.0;
      this.sunLight = sun;
      this.sunBaseIntensity = 2.38;
      this.scene.add(sun);
      this.scene.add(sun.target);

      this.macroSunLight = null;
      this.macroSunBaseIntensity = 0;

      const rim = new THREE.DirectionalLight(0xe5b892, 0.42);
      rim.position.set(-DESERT_SUN_DIR.x * 85, 44, -DESERT_SUN_DIR.z * 85);
      this.rimLight = rim;
      this.scene.add(rim);

      // Luzes dramáticas exclusivas do Menu Principal Dark Vermelho/Preto (sombreamento escuro chiaroscuro + recorte carmesim no símbolo!)
      const menuRim = new THREE.SpotLight(0xeb1426, 0, 14.0, Math.PI * 0.38, 0.72, 1.35);
      menuRim.position.set(1.6, 2.3, 1.8);
      this.menuRimLight = menuRim;
      this.scene.add(menuRim);
      this.scene.add(menuRim.target);

      const menuKey = new THREE.DirectionalLight(0xc2cad6, 0);
      menuKey.position.set(4.0, 5.5, 2.2);
      this.menuKeyLight = menuKey;
      this.scene.add(menuKey);
      this.scene.add(menuKey.target);

      // Luz pré-alocada para os bosses espaciais (evita recompilar 100% dos shaders ao adicionar luz depois do boot!)
      this.bossAuraLight = new THREE.PointLight(0xffb830, 0.0, 760, 1.45);
      this.scene.add(this.bossAuraLight);
      this.scene.userData = this.scene.userData || {};
      this.scene.userData.bossAuraLight = this.bossAuraLight;

      this.crimsonWorldBlend = 0;
    }

    createMicroGrainTexture(baseHex, variance, repeat) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, 256, 256);
      const img = ctx.getImageData(0, 0, 256, 256);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const n = (Math.random() - 0.5) * variance;
        d[i] = Math.max(0, Math.min(255, d[i] + n));
        d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
        d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
      }
      ctx.putImageData(img, 0, 0);
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeat, repeat);
      return tex;
    }

    // Texturas PBR de alta definição de AREIA DO DESERTO com cache em canvas único (4x menos cálculo na entrada!)
    createDesertSandTextures(repeatCount) {
      if (this._sandTexBase) {
        const albedo = this._sandTexBase.albedo.clone();
        albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
        albedo.repeat.set(repeatCount, repeatCount);
        albedo.anisotropy = 8;
        albedo.needsUpdate = true;

        const normalMap = this._sandTexBase.normalMap.clone();
        normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
        normalMap.repeat.set(repeatCount, repeatCount);
        normalMap.anisotropy = 8;
        normalMap.needsUpdate = true;
        return { albedo, normalMap };
      }

      const s = 512;
      const hField = new Float32Array(s * s);
      const grainField = new Float32Array(s * s);
      const TWO_PI = Math.PI * 2;

      // 1) Gera heightfield suave e natural de areia eólica (ondulações delicadas + variação orgânica + micro-grãos, SEM listras duras!)
      for (let y = 0; y < s; y++) {
        const ny = y / s;
        for (let x = 0; x < s; x++) {
          const nx = x / s;
          const idx = y * s + x;
          const w1 = Math.sin((nx * 2.0 + ny * 1.0) * TWO_PI) * 0.58 + Math.cos((nx * 3.0 - ny * 2.0) * TWO_PI) * 0.32;
          const w2 = Math.sin((nx * 5.0 + ny * 3.0) * TWO_PI) * 0.22;
          const ph = (ny * 18.0 + nx * 6.0 + w1 + w2) * TWO_PI;
          const asym = Math.sin(ph) + 0.16 * Math.sin(ph * 2.0 - 0.55);
          const fineRip = Math.sin((ny * 36.0 - nx * 14.0 + w1 * 0.9) * TWO_PI) * 0.14;
          const softPatch = 0.55 + 0.45 * Math.sin((nx * 1.0 - ny * 1.0) * TWO_PI + w1);
          const g = (Math.random() - 0.5);
          grainField[idx] = g;
          hField[idx] = (asym * 0.26 + fineRip * 0.12) * softPatch + g * 0.14;
        }
      }

      // 2) Albedo rico de areia (dourado-mel na crista, ocre/canela suave nos sulcos + micro-grãos minerais!)
      const c = document.createElement('canvas');
      c.width = s; c.height = s;
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(s, s);
      const d = img.data;

      // 3) Tangent-Space Normal Map real calculado por gradiente Sobel (ondulações aveludadas de areia!)
      const nc = document.createElement('canvas');
      nc.width = s; nc.height = s;
      const nctx = nc.getContext('2d');
      const nimg = nctx.createImageData(s, s);
      const nd = nimg.data;

      const nStrength = 1.38;
      for (let y = 0; y < s; y++) {
        const ym = (y - 1 + s) % s;
        const yp = (y + 1) % s;
        for (let x = 0; x < s; x++) {
          const xm = (x - 1 + s) % s;
          const xp = (x + 1) % s;
          const idx = y * s + x;
          const h = hField[idx];
          const g = grainField[idx];
          const speck = Math.abs(g) > 0.45 ? (g > 0 ? 14 : -18) : 0;
          const t = THREE.MathUtils.clamp(h * 0.58 + 0.52, 0, 1);
          const p4 = idx * 4;
          d[p4]     = Math.max(0, Math.min(255, (202 + t * 28) + g * 14 + speck));
          d[p4 + 1] = Math.max(0, Math.min(255, (140 + t * 22) + g * 11 + speck * 0.8));
          d[p4 + 2] = Math.max(0, Math.min(255, (78  + t * 16) + g * 8  + speck * 0.5));
          d[p4 + 3] = 255;

          const dhdx = (hField[y * s + xp] - hField[y * s + xm]) * nStrength;
          const dhdy = (hField[yp * s + x] - hField[ym * s + x]) * nStrength;
          const invL = 1.0 / Math.hypot(dhdx, dhdy, 1.0);
          nd[p4]     = Math.round(((-dhdx * invL) * 0.5 + 0.5) * 255);
          nd[p4 + 1] = Math.round(((-dhdy * invL) * 0.5 + 0.5) * 255);
          nd[p4 + 2] = Math.round(((invL) * 0.5 + 0.5) * 255);
          nd[p4 + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      nctx.putImageData(nimg, 0, 0);

      const albedo = new THREE.CanvasTexture(c);
      albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
      albedo.repeat.set(repeatCount, repeatCount);
      albedo.anisotropy = 8;
      if ('encoding' in albedo && THREE.sRGBEncoding) albedo.encoding = THREE.sRGBEncoding;

      const normalMap = new THREE.CanvasTexture(nc);
      normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
      normalMap.repeat.set(repeatCount, repeatCount);
      normalMap.anisotropy = 8;

      this._sandTexBase = { albedo, normalMap };
      return { albedo, normalMap };
    }

    // Avalia densidade de sombra de nuvem em (x, z) no tempo atual (mesma função na GPU e na CPU para escurecer o herói!)
    sampleDesertCloudShadow(x, z, t) {
      const u = x * 0.0092 - t * 0.016;
      const v = z * 0.0092 - t * 0.007;
      const w1 = Math.sin(u * 1.15 + Math.cos(v * 0.85) * 1.4) * Math.cos(v * 1.05 - Math.sin(u * 0.72) * 1.2);
      const w2 = Math.sin(u * 2.3 - v * 1.7 + 1.2) * 0.5 + 0.5;
      const val = (w1 * 0.5 + 0.5) * 0.68 + w2 * 0.32;
      return THREE.MathUtils.smoothstep(val, 0.58, 0.80);
    }

    buildIslandEnvironment() {
      // DESERTO MONUMENTAL EXPANDIDO 3-TIER (14.8km Macro + 640m Mid-LOD + 72m Deformável Ultra-Fino -> 4x MAIOR!)
      const size = 14800;
      const segs = 300;
      const tileMeters = 7.5;
      const geo = new THREE.PlaneGeometry(size, size, segs, segs);
      geo.rotateX(-Math.PI / 2);

      const cliffLoader = new THREE.TextureLoader();
      const terrainCliffTex = cliffLoader.load('textures/cliff_side_diff.jpg?v=36');
      terrainCliffTex.wrapS = THREE.RepeatWrapping;
      terrainCliffTex.wrapT = THREE.RepeatWrapping;
      terrainCliffTex.anisotropy = 8;
      if ('encoding' in terrainCliffTex && THREE.sRGBEncoding) terrainCliffTex.encoding = THREE.sRGBEncoding;
      const terrainCliffNor = cliffLoader.load('textures/cliff_side_nor.jpg?v=36');
      terrainCliffNor.wrapS = THREE.RepeatWrapping;
      terrainCliffNor.wrapT = THREE.RepeatWrapping;
      terrainCliffNor.anisotropy = 8;

      const posAttr = geo.attributes.position;
      const normAttr = geo.attributes.normal;
      const normArr = normAttr.array;
      const colors = new Float32Array(posAttr.count * 3);
      const cValley = new THREE.Color(0xb86f36);
      const cMid    = new THREE.Color(0xdc9c5a);
      const cCrest  = new THREE.Color(0xf0c17a);
      const tmpC = new THREE.Color();
      const tmpN = new THREE.Vector3();

      for (let i = 0; i < posAttr.count; i++) {
        const x = posAttr.getX(i);
        const z = posAttr.getZ(i);
        const hVal = getIslandBaseHeight(x, z);
        posAttr.setY(i, hVal);

        getDesertNormal(x, z, tmpN);
        normArr[i * 3]     = tmpN.x;
        normArr[i * 3 + 1] = tmpN.y;
        normArr[i * 3 + 2] = tmpN.z;
        const sunFace = THREE.MathUtils.clamp(tmpN.dot(DESERT_SUN_DIR) * 0.68 + 0.50, 0, 1);
        const crestT = THREE.MathUtils.clamp((hVal + 4.0) / 56.0, 0, 1);
        tmpC.copy(cValley).lerp(cMid, sunFace);
        tmpC.lerp(cCrest, Math.min(1, crestT * 0.50 + Math.pow(sunFace, 2.4) * 0.30));

        colors[i * 3] = tmpC.r;
        colors[i * 3 + 1] = tmpC.g;
        colors[i * 3 + 2] = tmpC.b;
      }
      normAttr.needsUpdate = true;
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      // DataTexture pura 512x512 RGBA para o Laser (180x180m móvel em espaço mundial -> funciona em TODO o mapa de 4.8 km!)
      const burnTexSize = 512;
      const burnSize = 180;
      const burnData = new Uint8Array(burnTexSize * burnTexSize * 4);
      const burnTex = new THREE.DataTexture(burnData, burnTexSize, burnTexSize, THREE.RGBAFormat);
      burnTex.flipY = false;
      burnTex.generateMipmaps = false;
      burnTex.minFilter = THREE.LinearFilter;
      burnTex.magFilter = THREE.LinearFilter;
      burnTex.needsUpdate = true;
      const burnShiftBuf = new Uint8Array(burnTexSize * burnTexSize * 4);

      const burnUniforms = {
        uBurnMap: { value: burnTex },
        uBurnOrigin: { value: new THREE.Vector2(0, 0) },
        uBurnSize: { value: burnSize },
        uBurnTime: { value: 0 },
      };

      this.desertUniforms = {
        uSunDirD: { value: DESERT_SUN_DIR },
        uCloudTime: { value: 0 },
        uMorphGroundPos: { value: new THREE.Vector3(0, -9999, 0) },
        uMorphGroundProg: { value: 0 },
        uCrimsonWorld: { value: 0 },
      };
      this.terrainHoleUniforms = {
        uMidOrigin: { value: new THREE.Vector2(0, 0) },
        uMidHoleHalf: { value: 286.0 },
        uCarveOrigin: { value: new THREE.Vector2(0, 0) },
        uCarveHoleHalf: { value: 33.4 },
      };

      // Shader unificado AAA aplicado nos 3 níveis do deserto (outerMat + midMat + carvableMat):
      // - Recorte limpo (discard) entre camadas: ZERO camada fantasma flutuando sobre outra duna / ZERO atravessamento de solo!
      // - Rocha estratificada real (Poly Haven cliff_side) automática nos paredões verticais de cânions/penhascos!
      // - Fade suave dos ripples à distância + Neblina Volumétrica por Altura, Profundidade de Vale & Sol!
      const injectDesertShader = (shader, holeOriginUniform, holeHalfUniform, isOuterFar = false) => {
        shader.uniforms.uSunDirD = this.desertUniforms.uSunDirD;
        shader.uniforms.uCloudTime = this.desertUniforms.uCloudTime;
        shader.uniforms.uMorphGroundPos = this.desertUniforms.uMorphGroundPos;
        shader.uniforms.uMorphGroundProg = this.desertUniforms.uMorphGroundProg;
        shader.uniforms.uCrimsonWorld = this.desertUniforms.uCrimsonWorld;
        shader.uniforms.uBurnMap = burnUniforms.uBurnMap;
        shader.uniforms.uBurnOrigin = burnUniforms.uBurnOrigin;
        shader.uniforms.uBurnSize = burnUniforms.uBurnSize;
        shader.uniforms.uBurnTime = burnUniforms.uBurnTime;
        shader.uniforms.uCliffTex = { value: terrainCliffTex };
        shader.uniforms.uCliffNor = { value: terrainCliffNor };
        const hasHole = Boolean(holeOriginUniform && holeHalfUniform);
        if (hasHole) {
          shader.uniforms.uHoleOrigin = holeOriginUniform;
          shader.uniforms.uHoleHalf = (typeof holeHalfUniform === 'object' && holeHalfUniform !== null)
            ? holeHalfUniform
            : { value: holeHalfUniform };
        }
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform sampler2D uBurnMap;\nuniform vec2 uBurnOrigin;\nuniform float uBurnSize;\nvarying vec3 vSandWPos;\nvarying vec3 vSandWNorm;')
          .replace('#include <begin_vertex>', [
            '#include <begin_vertex>',
            !isOuterFar ? [
              'vec3 dsWpB = (modelMatrix * vec4(transformed, 1.0)).xyz;',
              'vec2 dsBUvV = (dsWpB.xz - uBurnOrigin) / uBurnSize + 0.5;',
              'float dsInBV = step(0.01, dsBUvV.x) * step(dsBUvV.x, 0.99) * step(0.01, dsBUvV.y) * step(dsBUvV.y, 0.99);',
              'if (dsInBV > 0.5) {',
              '  vec4 dsBrnV = texture2D(uBurnMap, clamp(dsBUvV, 0.0, 1.0));',
              '  transformed.y += (-dsBrnV.r * 2.65 + dsBrnV.b * 0.36);',
              '}',
            ].join('\n') : '',
            'vSandWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
            'vSandWNorm = normalize(mat3(modelMatrix) * objectNormal);',
          ].join('\n'));
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', [
            '#include <common>',
            'varying vec3 vSandWPos;',
            'varying vec3 vSandWNorm;',
            'uniform vec3 uSunDirD;',
            'uniform float uCloudTime;',
            'uniform vec3 uMorphGroundPos;',
            'uniform float uMorphGroundProg;',
            'uniform float uCrimsonWorld;',
            'uniform sampler2D uBurnMap;',
            'uniform vec2 uBurnOrigin;',
            'uniform float uBurnSize;',
            'uniform float uBurnTime;',
            'uniform sampler2D uCliffTex;',
            'uniform sampler2D uCliffNor;',
            'float dsSteepVar;',
            'float dsWindCreepVar;',
            'float dsFoamMaskVar;',
            'float dsBloodCrustVar;',
            'float dsFoamBumpH;',
            'float dsBloodBumpH;',
            hasHole ? 'uniform vec2 uHoleOrigin;\nuniform float uHoleHalf;' : '',
            'float dsHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
            'vec2 dsHash2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }',
            'float dsNoise(vec2 p){',
            '  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);',
            '  return mix(mix(dsHash(i), dsHash(i + vec2(1.0, 0.0)), u.x), mix(dsHash(i + vec2(0.0, 1.0)), dsHash(i + vec2(1.0, 1.0)), u.x), u.y);',
            '}',
            !isOuterFar ? [
              '// Voronoi celular 2D OTIMIZADO 2x2 (4 celulas em vez de 9 -> 2.25x mais rapido no shader e compilador HLSL!)',
              'vec2 dsFoamCell(vec2 p) {',
              '  vec2 n = floor(p); vec2 f = fract(p); vec2 s = step(0.5, f) * 2.0 - 1.0;',
              '  float md1 = 8.0; float md2 = 8.0;',
              '  for (int j = 0; j <= 1; j++) {',
              '    for (int i = 0; i <= 1; i++) {',
              '      vec2 g = vec2(float(i), float(j)) * s;',
              '      vec2 o = 0.16 + 0.68 * dsHash2(n + g);',
              '      vec2 r = g + o - f;',
              '      float d = dot(r, r);',
              '      if (d < md1) { md2 = md1; md1 = d; }',
              '      else if (d < md2) { md2 = d; }',
              '    }',
              '  }',
              '  float d1 = sqrt(md1); float d2 = sqrt(md2);',
              '  return vec2(d1, d2 - d1);',
              '}',
            ].join('\n') : '',
            'float dsCloud(vec2 wp, float t){',
            '  float cu = wp.x * 0.0092 - t * 0.016;',
            '  float cv = wp.y * 0.0092 - t * 0.007;',
            '  float cw1 = sin(cu * 1.15 + cos(cv * 0.85) * 1.4) * cos(cv * 1.05 - sin(cu * 0.72) * 1.2);',
            '  float cw2 = sin(cu * 2.3 - cv * 1.7 + 1.2) * 0.5 + 0.5;',
            '  return smoothstep(0.58, 0.80, (cw1 * 0.5 + 0.5) * 0.68 + cw2 * 0.32);',
            '}',
          ].join('\n'))
          .replace('#include <map_fragment>', [
            hasHole ? 'if (uHoleHalf > 0.01 && max(abs(vSandWPos.x - uHoleOrigin.x), abs(vSandWPos.z - uHoleOrigin.y)) < uHoleHalf) discard;' : '',
            '// TEXTURA DE AREIA MULTI-PADRAO ORGANICA COM LOD DE DISTANCIA (65% menos ALU no sobrevoo mantendo 100% do visual!)',
            'vec2 dsWUv = vSandWPos.xz;',
            'float dsCamDist = length(cameraPosition - vSandWPos);',
            'bool dsNear = dsCamDist < 105.0;',
            'float dsWarpA = dsNoise(dsWUv * 0.032 + vec2(1.7, -2.3));',
            'float dsWarpB = dsNoise(dsWUv * 0.068 - vec2(3.1, 1.4));',
            'vec2 dsUv1 = (dsWUv + vec2(dsWarpA * 3.6, dsWarpB * 3.6)) * 0.125;',
            'vec3 dsTex1 = mapTexelToLinear(texture2D(map, dsUv1)).rgb;',
            'float dsSmoothPlain = smoothstep(0.45, 0.86, dsNoise(dsWUv * 0.024 - vec2(4.1, 6.2)));',
            'vec3 dsMultiSand = dsTex1;',
            'float dsGrainFine = 0.5;',
            'if (dsNear) {',
            '  vec2 dsUv2 = vec2(dsWUv.x * 0.682 - dsWUv.y * 0.731, dsWUv.x * 0.731 + dsWUv.y * 0.682) * 0.195 + vec2(dsWarpB * 0.45, -dsWarpA * 0.45);',
            '  vec3 dsTex2 = mapTexelToLinear(texture2D(map, dsUv2)).rgb;',
            '  float dsPatternZone = smoothstep(0.22, 0.78, dsNoise(dsWUv * 0.016 + vec2(5.2, -3.7)));',
            '  dsMultiSand = mix(dsTex1, dsTex2, dsPatternZone * 0.72);',
            '  dsGrainFine = dsNoise(dsWUv * 3.8) * 0.6 + dsNoise(dsWUv * 11.5) * 0.4;',
            '}',
            'vec3 dsFlatSand = vec3(dot(dsMultiSand, vec3(0.35, 0.48, 0.17))) * vec3(1.50, 0.72, 0.24) * (0.90 + 0.22 * dsGrainFine);',
            'diffuseColor.rgb = mix(dsMultiSand, dsFlatSand, dsSmoothPlain * 0.68);',
            '// Tom de areia quente alaranjada + TEXTURA DE ENXOFRE VULCÂNICO (partes brancas/lavanda, enxofre amarelo-ouro, laranja vivo e espuma porosa grotesca!)',
            'diffuseColor.rgb *= vec3(1.14, 0.80, 0.48);',
            '// Macro-zonas orgânicas de Enxofre de Io (ZERO repetição, ZERO esticamento!)',
            'vec2 dsSulfW = dsWUv * 0.022 + vec2(dsWarpA * 1.45, -dsWarpB * 1.35);',
            'float dsSulfN1 = dsNoise(dsSulfW);',
            'float dsSulfN2 = dsNoise(dsWUv * 0.064 + vec2(dsWarpB * 2.1, dsWarpA * 1.8));',
            'float dsSulfFine = dsNear ? (dsNoise(dsWUv * 0.38 + vec2(3.4, -2.1)) * 0.62 + dsGrainFine * 0.38) : dsSulfN2;',
            '// 1) Manchas e veios de ENXOFRE AMARELO-OURO / LIMÃO VULCÂNICO',
            'float dsYellowSulf = smoothstep(0.46, 0.78, dsSulfN1 * 0.58 + dsSulfN2 * 0.42 + (dsSulfFine - 0.5) * 0.22);',
            'vec3 dsSulfYellowCol = mix(vec3(0.68, 0.54, 0.09), vec3(0.95, 0.78, 0.16), smoothstep(0.22, 0.82, dsSulfFine));',
            'diffuseColor.rgb = mix(diffuseColor.rgb, dsSulfYellowCol * (0.72 + 0.52 * dot(dsMultiSand, vec3(0.35, 0.48, 0.17))), dsYellowSulf * 0.56);',
            '// 2) PARTES BRANCAS / GEADA MINERAL DE SO2 & SAL (com leve toque branco-lavanda/creme igual às imagens de Io!)',
            'float dsWhiteZone = dsNoise(dsWUv * 0.019 - vec2(6.3, -4.8) + vec2(dsWarpB * 1.6, -dsWarpA * 1.4));',
            'float dsWhiteMask = smoothstep(0.56, 0.84, dsWhiteZone * 0.66 + dsSulfN2 * 0.34 + (dsSulfFine - 0.5) * 0.26);',
            'vec3 dsWhiteMineral = mix(vec3(0.84, 0.82, 0.78), vec3(0.78, 0.79, 0.88), smoothstep(0.42, 0.84, dsWarpA));',
            'diffuseColor.rgb = mix(diffuseColor.rgb, dsWhiteMineral * (0.76 + 0.36 * dsGrainFine), dsWhiteMask * 0.68);',
            '// 3) CROSTAS ALARANJADAS-FERRUGEM INTENSAS (depósitos de óxido/enxofre quente!)',
            'float dsOrangeSpot = smoothstep(0.60, 0.88, dsNoise(dsWUv * 0.028 + vec2(-5.1, 7.2) + vec2(dsWarpA * 1.3)));',
            'vec3 dsOrangeSulf = vec3(0.92, 0.32, 0.065) * (0.72 + 0.46 * dsSulfFine);',
            'diffuseColor.rgb = mix(diffuseColor.rgb, dsOrangeSulf, dsOrangeSpot * 0.54);',
            'dsFoamMaskVar = 0.0;',
            'dsFoamBumpH = 0.0;',
            !isOuterFar ? [
              'float dsFoamZone = dsNoise(dsWUv * 0.052 + vec2(2.8, 5.4) + vec2(dsWarpA * 1.2, dsWarpB * 1.2));',
              'float dsFoamMask = smoothstep(0.46, 0.76, dsFoamZone * 0.70 + dsWhiteMask * 0.25 + dsYellowSulf * 0.18) * smoothstep(78.0, 18.0, dsCamDist);',
              'dsFoamMaskVar = dsFoamMask;',
              'if (dsFoamMask > 0.02) {',
              '  vec2 fW = vec2(dsNoise(dsWUv * 0.42), dsNoise(dsWUv * 0.42 + vec2(4.7, -3.1))) * 0.35;',
              '  vec2 fBig = dsFoamCell(dsWUv * 2.15 + fW);',
              '  vec2 fMid = dsFoamCell(dsWUv * 6.40 - fW * 1.4);',
              '  float fPit = clamp((1.0 - smoothstep(0.06, 0.38, fBig.x)) * 0.78 + (1.0 - smoothstep(0.06, 0.34, fMid.x)) * 0.48, 0.0, 1.0);',
              '  float fWeb = clamp((1.0 - smoothstep(0.0, 0.22, fBig.y)) * 0.80 + (1.0 - smoothstep(0.0, 0.24, fMid.y)) * 0.55, 0.0, 1.0);',
              '  float fBubRim = exp(-pow((fBig.x - 0.34) * 9.0, 2.0)) * 0.65 + exp(-pow((fMid.x - 0.30) * 10.0, 2.0)) * 0.40;',
              '  dsFoamBumpH = fWeb * 0.44 + fBubRim * 0.30 - fPit * 0.65;',
              '  vec3 fPoreDark = vec3(0.18, 0.11, 0.045) * (0.75 + 0.45 * dsGrainFine);',
              '  vec3 fFoamBody = mix(vec3(0.86, 0.78, 0.54), vec3(0.95, 0.92, 0.84), smoothstep(0.25, 0.85, fWeb + dsWhiteMask * 0.45));',
              '  fFoamBody = mix(fFoamBody, vec3(0.94, 0.66, 0.24), dsOrangeSpot * 0.42 + dsYellowSulf * 0.28);',
              '  vec3 fCrustCol = mix(fFoamBody * (0.80 + 0.34 * fWeb + 0.22 * fBubRim), fPoreDark, fPit * 0.84);',
              '  diffuseColor.rgb = mix(diffuseColor.rgb, fCrustCol, dsFoamMask * 0.86);',
              '}',
            ].join('\n') : '',
            '// 5) ÁREAS ESCURAS PODRES, MOFO AVERMELHADO/ROXO/OLIVA & CROSTA ORGÂNICA REALISTA DE SANGUE NO SOLO',
            'float dsRotMacro = dsNoise(dsWUv * 0.026 + vec2(-3.8, 4.9) + vec2(dsWarpA * 1.6, -dsWarpB * 1.5));',
            'float dsRotDetail = dsNoise(dsWUv * 0.095 - vec2(dsWarpB * 2.2, dsWarpA * 1.8));',
            'float dsRotMask = smoothstep(0.40, 0.72, dsRotMacro * 0.62 + dsRotDetail * 0.38 + (dsSulfFine - 0.5) * 0.28);',
            'float dsMoldVein = smoothstep(0.32, 0.78, dsNoise(dsWUv * 0.26 + vec2(dsWarpA * 2.6, dsWarpB * 2.2)));',
            'float dsBloodSpore = ' + (!isOuterFar ? '(dsNoise(dsWUv * 0.62 + vec2(2.3, -4.1)) * 0.58 + dsGrainFine * 0.42)' : 'dsRotDetail') + ';',
            'vec3 dsDarkRot   = vec3(0.042, 0.011, 0.010);',
            'vec3 dsRedMold   = vec3(0.38, 0.025, 0.022);',
            'vec3 dsPurpleFng = vec3(0.28, 0.16, 0.30);',
            'vec3 dsOliveRot  = vec3(0.18, 0.16, 0.052);',
            'vec3 dsBloodCrustCol = mix(dsDarkRot, dsRedMold, smoothstep(0.20, 0.76, dsMoldVein * 0.74 + dsBloodSpore * 0.26));',
            'dsBloodCrustCol = mix(dsBloodCrustCol, dsPurpleFng, smoothstep(0.60, 0.88, dsRotDetail) * 0.54);',
            'dsBloodCrustCol = mix(dsBloodCrustCol, dsOliveRot, smoothstep(0.46, 0.72, dsRotMacro) * (1.0 - dsMoldVein) * 0.45);',
            'dsBloodCrustVar = 0.0;',
            'dsBloodBumpH = 0.0;',
            !isOuterFar ? [
              'float dsBloodCrustAmt = dsRotMask * smoothstep(0.30, 0.74, dsMoldVein * 0.55 + dsBloodSpore * 0.45);',
              'if (dsBloodCrustAmt > 0.02 && dsCamDist < 58.0) {',
              '  vec2 bCell = dsFoamCell(dsWUv * 3.6 + vec2(dsWarpB * 0.5, -dsWarpA * 0.5));',
              '  float bCrk = 1.0 - smoothstep(0.0, 0.20, bCell.y);',
              '  float bScab = smoothstep(0.14, 0.48, bCell.x);',
              '  dsBloodBumpH = bScab * 0.45 - bCrk * 0.62;',
              '  dsBloodCrustCol = mix(dsBloodCrustCol * (0.54 + 0.52 * bScab), vec3(0.52, 0.020, 0.018), bCrk * 0.72);',
              '}',
              'dsBloodCrustVar = clamp(dsBloodCrustAmt * smoothstep(46.0, 12.0, dsCamDist), 0.0, 1.0);',
            ].join('\n') : '',
            'diffuseColor.rgb = mix(diffuseColor.rgb, dsBloodCrustCol * (0.72 + 0.48 * dsBloodSpore), dsRotMask * 0.86);',
            '// 6) ÁREAS VERDES & MOFO VERDE-ESCURO / MUSGO SULFÚRICO NA SUPERFÍCIE (orgânico e 100% maleável!)',
            'float dsGreenMacro = dsNoise(dsWUv * 0.021 + vec2(8.4, -7.2) + vec2(dsWarpB * 1.6, dsWarpA * 1.5));',
            'float dsGreenDet   = dsNoise(dsWUv * 0.092 + vec2(-2.9, 5.1) - vec2(dsWarpA * 2.1, -dsWarpB * 1.8));',
            'float dsGreenSpore = dsNoise(dsWUv * 0.48 + vec2(-4.3, 3.6)) * 0.62 + dsGrainFine * 0.38;',
            'float dsGreenMask  = smoothstep(0.46, 0.78, dsGreenMacro * 0.64 + dsGreenDet * 0.36 + (dsGreenSpore - 0.5) * 0.24) * (1.0 - dsRotMask * 0.45);',
            'vec3 dsDeepGreenMold = vec3(0.032, 0.095, 0.028);',
            'vec3 dsMossGreen     = vec3(0.115, 0.245, 0.055);',
            'vec3 dsToxicSulfGrn  = vec3(0.24, 0.32, 0.075);',
            'vec3 dsGreenCol = mix(dsDeepGreenMold, dsMossGreen, smoothstep(0.24, 0.76, dsGreenDet * 0.65 + dsGreenSpore * 0.35));',
            'dsGreenCol = mix(dsGreenCol, dsToxicSulfGrn, smoothstep(0.66, 0.92, dsGreenSpore) * 0.55);',
            'diffuseColor.rgb = mix(diffuseColor.rgb, dsGreenCol * (0.78 + 0.44 * dsGreenSpore), dsGreenMask * 0.82);',
            '// 7) RIOS E REGIÕES DE LAVA SOLIDIFICADA DE IO (preto vulcânico, basalto cinza-escuro, marrom-ferrugem, enxofre e cinza mineral — fiel à referência!)',
            'float dsLavaReg  = dsNoise(dsWUv * 0.0085 + vec2(dsWarpA * 1.9, -dsWarpB * 1.8) + vec2(3.7, -6.4));',
            'float dsLavaFlow = dsNoise(dsWUv * 0.032 + vec2(dsWarpB * 2.4, dsWarpA * 2.1));',
            'float dsLavaMask = smoothstep(0.54, 0.78, dsLavaReg * 0.68 + dsLavaFlow * 0.32);',
            'if (dsLavaMask > 0.02) {',
            '  float dsPahoehoe = sin(dsWUv.x * 0.75 + dsWUv.y * 0.55 + dsWarpA * 8.5 + dsLavaFlow * 6.0) * 0.5 + 0.5;',
            '  float dsLCrack = 0.0;',
            !isOuterFar ? [
              '  if (dsCamDist < 95.0) {',
              '    vec2 dsLCell = dsFoamCell(dsWUv * 0.42 + vec2(dsWarpA * 0.45, -dsWarpB * 0.45));',
              '    dsLCrack = (1.0 - smoothstep(0.02, 0.16, dsLCell.y)) * smoothstep(95.0, 48.0, dsCamDist);',
              '  }',
            ].join('\n') : '',
            '  vec3 dsLavaBlack = vec3(0.024, 0.023, 0.025);',
            '  vec3 dsLavaGray  = vec3(0.095, 0.090, 0.086);',
            '  vec3 dsLavaRust  = vec3(0.24, 0.082, 0.032);',
            '  vec3 dsLavaAsh   = vec3(0.36, 0.34, 0.30);',
            '  vec3 dsLavaSulf  = vec3(0.78, 0.64, 0.11);',
            '  vec3 dsSolidCol = mix(dsLavaBlack, dsLavaGray, smoothstep(0.22, 0.78, dsPahoehoe * 0.62 + dsGrainFine * 0.38));',
            '  dsSolidCol = mix(dsSolidCol, dsLavaRust, smoothstep(0.58, 0.88, dsLavaFlow) * 0.56);',
            '  dsSolidCol = mix(dsSolidCol, dsLavaAsh, smoothstep(0.70, 0.94, dsSulfFine) * 0.36);',
            '  dsSolidCol = mix(dsSolidCol, dsLavaSulf, dsLCrack * 0.65);',
            '  diffuseColor.rgb = mix(diffuseColor.rgb, dsSolidCol, dsLavaMask * 0.92);',
            '}',
            '// Crosta orgânica de sangue viva sob os pés durante a Transformação do Guerreiro Sombrio!',
            !isOuterFar ? [
              'if (uMorphGroundProg > 0.01) {',
              '  float dMG = length(vSandWPos.xz - uMorphGroundPos.xz);',
              '  float mgRad = 2.4 + uMorphGroundProg * 6.8;',
              '  float mgZone = (1.0 - smoothstep(mgRad * 0.42, mgRad, dMG + (dsSulfFine - 0.5) * 1.4)) * uMorphGroundProg;',
              '  if (mgZone > 0.01) {',
              '    vec2 mCell = dsFoamCell(vSandWPos.xz * 2.8 + vec2(dsWarpA * 0.4));',
              '    float mEdge = 1.0 - smoothstep(0.0, 0.22, mCell.y);',
              '    vec3 mBloodFloor = mix(vec3(0.04, 0.005, 0.006), vec3(0.44, 0.018, 0.018), mEdge);',
              '    diffuseColor.rgb = mix(diffuseColor.rgb, mBloodFloor, clamp(mgZone * 0.92, 0.0, 0.92));',
              '    dsBloodCrustVar = max(dsBloodCrustVar, clamp(mgZone, 0.0, 1.0));',
              '  }',
              '}',
            ].join('\n') : '',
            'float dsFarT = smoothstep(32.0, 165.0, dsCamDist);',
            '// ANIMACAO VIVA DA AREIA SE MOVENDO COM O VENTO (pula micro-ondas longe para voo 60fps!)',
            'if (dsFarT < 0.96) {',
            '  vec2 dsWindFlow1 = dsWUv * vec2(0.16, 0.32) - vec2(uCloudTime * 1.15, uCloudTime * 0.44);',
            '  float dsWindSheet = smoothstep(0.44, 0.86, dsNoise(dsWindFlow1));',
            '  float dsWindRipple = sin(dsWUv.x * 2.2 + dsWUv.y * 0.9 - uCloudTime * 4.2 + dsWarpA * 5.0) * 0.5 + 0.5;',
            '  dsWindCreepVar = dsWindSheet * (0.55 + 0.45 * dsWindRipple) * (1.0 - dsFarT);',
            '  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.12 + vec3(0.055, 0.036, 0.012), dsWindCreepVar * 0.36);',
            '} else { dsWindCreepVar = 0.0; }',
            'float dsLumaAvg = dot(diffuseColor.rgb, vec3(0.30, 0.58, 0.12));',
            'vec3 dsVelvet = mix(diffuseColor.rgb, vec3(dsLumaAvg * 1.34, dsLumaAvg * 0.84, dsLumaAvg * 0.34), 0.42);',
            'diffuseColor.rgb = mix(diffuseColor.rgb, dsVelvet, dsFarT * 0.48);',
            'float dsM0 = dsNoise(vSandWPos.xz * 0.0085 + vec2(7.3, -4.1));',
            'float dsM1 = dsNoise(vSandWPos.xz * 0.032);',
            'float dsM2 = dsNoise(vSandWPos.xz * 0.14 + vec2(3.1, 1.7));',
            'diffuseColor.rgb *= mix(0.84, 1.13, dsM0 * 0.38 + dsM1 * 0.42 + dsM2 * 0.20);',
            '// PENHASCOS & PAREDOES DE CRATERAS MELHORADOS: Triplanar Multi-Escala + Estratos + Borda de Areia Organica!',
            'vec3 dsNW = normalize(vSandWNorm);',
            'float dsSteep = smoothstep(0.85, 0.48, abs(dsNW.y));',
            'dsSteepVar = dsSteep;',
            'if (dsSteep > 0.01) {',
            '  float cBlendX = pow(abs(dsNW.x), 3.0) / max(0.001, pow(abs(dsNW.x), 3.0) + pow(abs(dsNW.z), 3.0));',
            '  vec3 cTxLo = mapTexelToLinear(texture2D(uCliffTex, vSandWPos.zy * 0.022)).rgb;',
            '  vec3 cTzLo = mapTexelToLinear(texture2D(uCliffTex, vSandWPos.xy * 0.022)).rgb;',
            '  vec3 cTxHi = mapTexelToLinear(texture2D(uCliffTex, vSandWPos.zy * 0.088 + vec2(0.31, 0.17))).rgb;',
            '  vec3 cTzHi = mapTexelToLinear(texture2D(uCliffTex, vSandWPos.xy * 0.088 + vec2(0.17, 0.43))).rgb;',
            '  vec3 cliffLo = mix(cTzLo, cTxLo, cBlendX);',
            '  vec3 cliffHi = mix(cTzHi, cTxHi, cBlendX);',
            '  vec3 cliffCol = mix(cliffLo, cliffLo * (0.58 + cliffHi * 0.88), 0.62) * vec3(1.16, 0.92, 0.74);',
            '  float cStrata = sin(vSandWPos.y * 0.44 + vSandWPos.x * 0.028 + dsM1 * 2.8) * 0.5 + 0.5;',
            '  cliffCol *= mix(0.64, 1.16, cStrata);',
            '  float cDepthAO = mix(0.55, 1.0, smoothstep(-85.0, -4.0, vSandWPos.y));',
            '  diffuseColor.rgb = mix(diffuseColor.rgb, cliffCol * cDepthAO, dsSteep);',
            '}',
            'float dsCloudShade = dsCloud(vSandWPos.xz, uCloudTime);',
            '// Sombra densa projetada pelo paredão de nuvens da Tempestade de Areia (Haboob em x=-780, z=-680, angle=0.46)!',
            'vec2 dsStRel = vSandWPos.xz - vec2(-780.0, -680.0);',
            'float dsStX = dsStRel.x * 0.89605 - dsStRel.y * (-0.44395);',
            'float dsStZ = dsStRel.x * (-0.44395) + dsStRel.y * 0.89605;',
            'float dsStRad = length(vec2(dsStX / 680.0, dsStZ / 270.0));',
            'float dsStWave = dsNoise(vSandWPos.xz * 0.012 - vec2(uCloudTime * 0.06, uCloudTime * 0.025));',
            'float dsStormShade = (1.0 - smoothstep(0.55, 1.18, dsStRad)) * (0.58 + 0.42 * dsStWave);',
            'float dsTotalShade = clamp(max(dsCloudShade * 0.74, dsStormShade * 0.86), 0.0, 0.90);',
            'diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.36, 0.38), dsTotalShade);',
            '// Sistema progressivo de escuridão em cavernas/desfiladeiros fundos longe da luz solar (edge0 < edge1 válido em GLSL/HLSL!)',
            'float dsCavDepth = 1.0 - smoothstep(-82.0, -14.0, vSandWPos.y);',
            'diffuseColor.rgb *= mix(1.0, 0.10, pow(dsCavDepth, 0.78));',
            !isOuterFar ? [
              'vec2 dsBUv = (vSandWPos.xz - uBurnOrigin) / uBurnSize + 0.5;',
              'float dsInB = step(0.01, dsBUv.x) * step(dsBUv.x, 0.99) * step(0.01, dsBUv.y) * step(dsBUv.y, 0.99);',
              'if (dsInB > 0.5) {',
              '  vec4 bSamp = texture2D(uBurnMap, dsBUv);',
              '  float bDepth = bSamp.r;',
              '  float bRim = bSamp.b;',
              '  if (bDepth > 0.005 || bRim > 0.01) {',
              '    float rockMacro = dsNoise(vSandWPos.xz * 4.2);',
              '    float rockMicro = dsNoise(vSandWPos.xz * 11.5);',
              '    float crag = rockMacro * 0.62 + rockMicro * 0.38;',
              '    vec3 turnedSand = diffuseColor.rgb * (0.76 + 0.30 * crag);',
              '    diffuseColor.rgb = mix(diffuseColor.rgb, turnedSand, clamp(bRim * 0.85, 0.0, 0.78));',
              '    vec3 innerWallSand = vec3(0.24, 0.12, 0.048) * (0.55 + 0.65 * crag);',
              '    vec3 pitBottom = vec3(0.045, 0.026, 0.015) * (0.55 + crag * 0.90);',
              '    vec3 holeCol = mix(innerWallSand, pitBottom, smoothstep(0.18, 0.78, bDepth));',
              '    float aoCavity = mix(1.0, 0.30, smoothstep(0.10, 0.90, bDepth));',
              '    diffuseColor.rgb = mix(diffuseColor.rgb, holeCol * aoCavity, smoothstep(0.015, 0.55, bDepth) * 0.94);',
              '  }',
              '}',
            ].join('\n') : '',
          ].join('\n'))
          .replace('#include <normal_fragment_maps>', [
            '// Normal Multi-Padrao com LOD de distancia (pula 4 noises + 2 normal fetches quando longe no voo!)',
            'if (dsFarT < 0.96) {',
            '  vec2 nUv1 = (vSandWPos.xz + vec2(dsWarpA * 3.6, dsWarpB * 3.6)) * 0.125;',
            '  vec2 nS1 = texture2D(normalMap, nUv1).xy * 2.0 - 1.0;',
            '  vec2 nMix = nS1 * (1.0 - dsSmoothPlain * 0.62) * (1.0 - dsFarT * 0.88);',
            '  vec3 windN = vec3(nMix.x * 0.68, 1.0, nMix.y * 0.68);',
            '  vec3 sandVN = normalize((viewMatrix * vec4(normalize(windN + vSandWNorm * 0.85), 0.0)).xyz);',
            '  normal = normalize(mix(geometryNormal, sandVN, 0.88 * (1.0 - dsFarT * 0.85)));',
            '}',
            !isOuterFar ? [
              '// Relevo 3D OTIMIZADO via derivadas de tela Mikkelsen (ZERO chamadas extras de Voronoi -> 2x mais rapido no compilador e GPU!)',
              'float surfMixAmt = max(dsFoamMaskVar * 0.90, dsBloodCrustVar * 0.76) * (1.0 - dsSteepVar);',
              'if (surfMixAmt > 0.02) {',
              '  float surfH = dsFoamBumpH * dsFoamMaskVar + dsBloodBumpH * dsBloodCrustVar;',
              '  vec3 dPdx = dFdx(vSandWPos);',
              '  vec3 dPdy = dFdy(vSandWPos);',
              '  vec3 dsSurfR1 = cross(dPdy, vSandWNorm);',
              '  vec3 dsSurfR2 = cross(vSandWNorm, dPdx);',
              '  float det = dot(dPdx, dsSurfR1);',
              '  if (abs(det) > 1e-6) {',
              '    vec3 surfGrad = sign(det) * (dFdx(surfH) * dsSurfR1 + dFdy(surfH) * dsSurfR2);',
              '    vec3 reliefWN = normalize(abs(det) * vSandWNorm - 0.14 * surfGrad);',
              '    vec3 reliefVN = normalize((viewMatrix * vec4(reliefWN, 0.0)).xyz);',
              '    normal = normalize(mix(normal, reliefVN, clamp(surfMixAmt, 0.0, 0.90)));',
              '  }',
              '}',
            ].join('\n') : '',
            'if (dsSteepVar > 0.02) {',
            '  float cBX = pow(abs(vSandWNorm.x), 3.0) / max(0.001, pow(abs(vSandWNorm.x), 3.0) + pow(abs(vSandWNorm.z), 3.0));',
            '  vec3 cnX = texture2D(uCliffNor, vSandWPos.zy * 0.045).xyz * 2.0 - 1.0;',
            '  vec3 cnZ = texture2D(uCliffNor, vSandWPos.xy * 0.045).xyz * 2.0 - 1.0;',
            '  vec3 cnW = normalize(vSandWNorm + mix(vec3(cnZ.x, cnZ.y, 0.0), vec3(0.0, cnX.y, cnX.x), cBX) * 0.85);',
            '  vec3 cnV = normalize((viewMatrix * vec4(cnW, 0.0)).xyz);',
            '  normal = normalize(mix(normal, cnV, dsSteepVar * 0.92));',
            '}',
            !isOuterFar ? [
              'if (dsInB > 0.5) {',
              '  float bEps = 1.5 / 512.0;',
              '  vec4 bC = texture2D(uBurnMap, dsBUv);',
              '  if (bC.r > 0.005 || bC.b > 0.005) {',
              '    vec4 bL = texture2D(uBurnMap, dsBUv - vec2(bEps, 0.0));',
              '    vec4 bR = texture2D(uBurnMap, dsBUv + vec2(bEps, 0.0));',
              '    vec4 bD = texture2D(uBurnMap, dsBUv - vec2(0.0, bEps));',
              '    vec4 bU = texture2D(uBurnMap, dsBUv + vec2(0.0, bEps));',
              '    float hL = -bL.r * 2.65 + bL.b * 0.36;',
              '    float hR = -bR.r * 2.65 + bR.b * 0.36;',
              '    float hD = -bD.r * 2.65 + bD.b * 0.36;',
              '    float hU = -bU.r * 2.65 + bU.b * 0.36;',
              '    vec3 holeWN = normalize(vec3((hL - hR) * 1.45, 1.0, (hD - hU) * 1.45));',
              '    vec3 holeVN = normalize((viewMatrix * vec4(holeWN, 0.0)).xyz);',
              '    normal = normalize(mix(normal, holeVN, clamp(bC.r * 1.45 + bC.b * 1.10, 0.0, 0.94)));',
              '  }',
              '}',
            ].join('\n') : '',
          ].join('\n'))
          .replace('#include <emissivemap_fragment>', !isOuterFar ? [
            '#include <emissivemap_fragment>',
            'vec2 dsBUvE = (vSandWPos.xz - uBurnOrigin) / uBurnSize + 0.5;',
            'float dsInBE = step(0.01, dsBUvE.x) * step(dsBUvE.x, 0.99) * step(0.01, dsBUvE.y) * step(dsBUvE.y, 0.99);',
            'if (dsInBE > 0.5) {',
            '  vec4 bSampE = texture2D(uBurnMap, dsBUvE);',
            '  float bDepthE = bSampE.r;',
            '  float bHeat = bSampE.g;',
            '  float cavityMask = smoothstep(0.10, 0.46, bDepthE);',
            '  float hEff = bHeat * cavityMask;',
            '  if (hEff > 0.02) {',
            '    float nA = dsNoise(vSandWPos.xz * 3.4 + vec2(uBurnTime * 0.45, -uBurnTime * 0.32));',
            '    float nB = dsNoise(vSandWPos.xz * 7.8 - vec2(uBurnTime * 0.72, uBurnTime * 0.55));',
            '    float cracks = smoothstep(0.30, 0.78, nA * 0.58 + nB * 0.52);',
            '    float crustMask = mix(0.22, 1.0, cracks);',
            '    float coreHot = pow(max(hEff, 0.0001), 1.35);',
            '    vec3 darkEmber = vec3(0.90, 0.08, 0.01);',
            '    vec3 moltenOrange = vec3(1.90, 0.44, 0.05);',
            '    vec3 whiteHot = vec3(2.45, 1.55, 0.55);',
            '    vec3 lavaCol = mix(darkEmber, moltenOrange, cracks);',
            '    lavaCol = mix(lavaCol, whiteHot, smoothstep(0.62, 0.96, hEff * cracks));',
            '    totalEmissiveRadiance += lavaCol * coreHot * crustMask * 0.96;',
            '  }',
            '}',
            '// Rachaduras incandescentes vermelho-sangue irradiando sob os pés do Guerreiro Sombrio na transformação!',
            'if (uMorphGroundProg > 0.01) {',
            '  float dMGe = length(vSandWPos.xz - uMorphGroundPos.xz);',
            '  float rMGe = 2.2 + uMorphGroundProg * 6.5;',
            '  float zMGe = (1.0 - smoothstep(rMGe * 0.25, rMGe, dMGe)) * uMorphGroundProg;',
            '  if (zMGe > 0.01) {',
            '    vec2 mcE = dsFoamCell(vSandWPos.xz * 2.8);',
            '    float crackE = pow(1.0 - smoothstep(0.0, 0.16, mcE.y), 1.8);',
            '    float ringE = exp(-pow((dMGe - rMGe * 0.62) * 1.4, 2.0));',
            '    float pulseE = 0.72 + 0.28 * sin(uCloudTime * 8.0 - dMGe * 2.2);',
            '    totalEmissiveRadiance += vec3(1.85, 0.09, 0.05) * (crackE * 1.25 + ringE * 0.95) * zMGe * pulseE;',
            '  }',
            '}',
          ].join('\n') : '#include <emissivemap_fragment>')
          .replace('#include <dithering_fragment>', [
            'vec3 dsToCam = vSandWPos - cameraPosition;',
            'float dsDistD = length(dsToCam);',
            'vec3 dsRayD = dsToCam / max(0.001, dsDistD);',
            'vec3 dsView = -dsRayD;',
            'float dsCSh = dsCloud(vSandWPos.xz, uCloudTime);',
            'float dsGl = dsHash(floor(vSandWPos.xz * 34.0 + dsView.xz * 2.5));',
            'float dsSpark = smoothstep(0.988, 0.999, dsGl) * smoothstep(55.0, 2.5, dsDistD) * (1.0 - dsCSh);',
            'gl_FragColor.rgb += vec3(1.0, 0.84, 0.50) * (dsSpark * 0.32);',
            'float dsSunDot = max(dot(dsRayD, normalize(uSunDirD)), 0.0);',
            'float dsAvgY = 0.5 * (cameraPosition.y + vSandWPos.y);',
            'float dsHeightDen = exp(-max(0.0, dsAvgY + 42.0) * 0.0046);',
            'float dsValleyPool = exp(-max(0.0, vSandWPos.y + 52.0) * 0.015) * smoothstep(35.0, 260.0, dsDistD) * 0.52;',
            'float dsDistFog = 1.0 - exp(-max(0.0, dsDistD - 220.0) * (0.00010 + 0.00016 * dsHeightDen));',
            'float dsCavD = 1.0 - smoothstep(-78.0, -14.0, vSandWPos.y);',
            'float dsCavFogExtra = dsCavD * smoothstep(14.0, 115.0, dsDistD) * 0.54;',
            'float dsFogAmt = clamp(max(max(dsDistFog, dsValleyPool * 0.65), dsCavFogExtra), 0.0, 0.92);',
            'vec3 dsFogBase = mix(vec3(0.70, 0.47, 0.30), vec3(0.86, 0.60, 0.36), smoothstep(-60.0, 140.0, vSandWPos.y));',
            'vec3 dsFogSun = vec3(0.99, 0.72, 0.44);',
            'vec3 dsFogCol = mix(dsFogBase, dsFogSun, pow(dsSunDot, 2.6) * 0.72);',
            'dsFogCol = mix(dsFogCol, vec3(0.024, 0.012, 0.008), (1.0 - smoothstep(-72.0, -14.0, vSandWPos.y)) * 0.92);',
            'gl_FragColor.rgb *= mix(1.0, 0.34, dsCavD);',
            'gl_FragColor.rgb = mix(gl_FragColor.rgb, dsFogCol, dsFogAmt);',
            '// CENÁRIO VERMELHO-SANGUE DRAMÁTICO DURANTE A TRANSFORMAÇÃO DO GUERREIRO SOMBRIO!',
            'if (uCrimsonWorld > 0.005) {',
            '  float cLuma = dot(gl_FragColor.rgb, vec3(0.32, 0.54, 0.14));',
            '  vec3 crimsonGrade = vec3(cLuma * 1.48 + 0.06, cLuma * 0.14, cLuma * 0.12);',
            '  vec3 crimsonFog   = mix(vec3(0.24, 0.015, 0.02), vec3(0.68, 0.045, 0.035), clamp(dsFogAmt + pow(dsSunDot, 2.0) * 0.5, 0.0, 1.0));',
            '  vec3 redScene = mix(crimsonGrade, crimsonFog, clamp(dsFogAmt * 0.85 + 0.14, 0.0, 0.92));',
            '  gl_FragColor.rgb = mix(gl_FragColor.rgb, redScene, clamp(uCrimsonWorld, 0.0, 1.0));',
            '}',
            '#include <dithering_fragment>',
          ].join('\n'));
      };

      const outerSand = this.createDesertSandTextures(size / tileMeters);
      const outerMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: outerSand.albedo,
        normalMap: outerSand.normalMap,
        normalScale: new THREE.Vector2(0.72, 0.72),
        roughness: 0.98,
        metalness: 0.0,
        envMapIntensity: 0.05,
      });
      outerMat.customProgramCacheKey = () => 'desert_outer_v143';
      outerMat.onBeforeCompile = (shader) => injectDesertShader(shader, this.terrainHoleUniforms.uMidOrigin, this.terrainHoleUniforms.uMidHoleHalf, true);

      const island = new THREE.Mesh(geo, outerMat);
      island.receiveShadow = true;
      this.islandMesh = island;
      this.scene.add(island);

      // Anel intermediário LOD 640x640m (136x136 -> -50% custo no rebuild, mantendo dunas lisas!)
      const mSize = 640;
      const mSegs = 136;
      const mGeo = new THREE.PlaneGeometry(mSize, mSize, mSegs, mSegs);
      mGeo.rotateX(-Math.PI / 2);
      const mCols = new Float32Array(mGeo.attributes.position.count * 3);
      mGeo.setAttribute('color', new THREE.BufferAttribute(mCols, 3));
      const midSand = this.createDesertSandTextures(mSize / tileMeters);
      this.midSandTextures = midSand;
      const midMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: midSand.albedo,
        normalMap: midSand.normalMap,
        normalScale: new THREE.Vector2(0.72, 0.72),
        roughness: 0.98,
        metalness: 0.0,
        envMapIntensity: 0.05,
      });
      midMat.customProgramCacheKey = () => 'desert_mid_v143';
      midMat.onBeforeCompile = (shader) => injectDesertShader(shader, this.terrainHoleUniforms.uCarveOrigin, this.terrainHoleUniforms.uCarveHoleHalf);
      const midMesh = new THREE.Mesh(mGeo, midMat);
      midMesh.receiveShadow = true;
      midMesh.frustumCulled = false;
      this.scene.add(midMesh);
      this.midDesertData = { mesh: midMesh, size: mSize, segs: mSegs, tileMeters, originX: 0, originZ: 0, cValley, cMid, cCrest };
      this.rebuildMidDesertGeometry(0, 0);

      // Malha local 3D DEFORMÁVEL 72x72m (156x156 = 0.46m/vértice + uTrackMap 512x512 -> -51% vértices e -75% upload GPU!)
      const cSize = 72;
      const cSegs = 156;
      const cGeo = new THREE.PlaneGeometry(cSize, cSize, cSegs, cSegs);
      cGeo.rotateX(-Math.PI / 2);
      const cPos = cGeo.attributes.position;
      const cCols = new Float32Array(cPos.count * 3);
      const baseY = new Float32Array(cPos.count);
      cGeo.setAttribute('color', new THREE.BufferAttribute(cCols, 3));

      const centerSand = this.createDesertSandTextures(cSize / tileMeters);
      this.sandTextures = centerSand;

      // Buffer GPU de Deformação de Areia 512x512 (R = profundidade afundada, G = borda deslocada pra cima!)
      const trackSize = 512;
      const trackCanvas = document.createElement('canvas');
      trackCanvas.width = trackCanvas.height = trackSize;
      const trackCtx = trackCanvas.getContext('2d');
      trackCtx.fillStyle = '#000'; trackCtx.fillRect(0, 0, trackSize, trackSize);
      const trackTex = new THREE.CanvasTexture(trackCanvas);
      trackTex.generateMipmaps = false;
      trackTex.minFilter = THREE.LinearFilter; trackTex.magFilter = THREE.LinearFilter;

      const trackScratch = document.createElement('canvas');
      trackScratch.width = trackScratch.height = trackSize;
      const trackScratchCtx = trackScratch.getContext('2d');

      const carvableMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: centerSand.albedo,
        normalMap: centerSand.normalMap,
        normalScale: new THREE.Vector2(0.72, 0.72),
        roughness: 0.98,
        metalness: 0.0,
        envMapIntensity: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1.5,
        polygonOffsetUnits: -1.5,
      });
      this._injectDesertShaderFn = injectDesertShader;
      carvableMat.customProgramCacheKey = () => 'desert_carvable_v143';
      carvableMat.onBeforeCompile = (shader) => {
        if (this._injectDesertShaderFn) this._injectDesertShaderFn(shader);
        shader.uniforms.uTrackMap = { value: trackTex };
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform sampler2D uTrackMap;\nvarying vec2 vTrackUv;')
          .replace('#include <begin_vertex>', [
            '#include <begin_vertex>',
            'vec4 dsTrkV = texture2D(uTrackMap, uv);',
            'float dsTrkEdge = smoothstep(0.0, 0.09, uv.x) * smoothstep(1.0, 0.91, uv.x) * smoothstep(0.0, 0.09, uv.y) * smoothstep(1.0, 0.91, uv.y);',
            'transformed.y += (-dsTrkV.r * 0.115 + dsTrkV.g * 0.052) * dsTrkEdge;',
          ].join('\n'))
          .replace('#include <uv_vertex>', '#include <uv_vertex>\nvTrackUv = uv;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec2 vTrackUv;\nuniform sampler2D uTrackMap;')
          .replace(
            '#include <roughnessmap_fragment>',
            [
              // RASTRO DO PÉ 3D NA AREIA DO DESERTO (injetado após a textura da areia porque injectDesertShader já consumiu <map_fragment>!)
              'vec4 trkC = texture2D(uTrackMap, vTrackUv);',
              'float trkD = trkC.r;',
              'float trkR = trkC.g;',
              'if (trkD > 0.008 || trkR > 0.008) {',
              '  float trkPx = 0.001953125;',
              '  vec4 tL = texture2D(uTrackMap, vTrackUv + vec2(-trkPx, 0.0));',
              '  vec4 tR = texture2D(uTrackMap, vTrackUv + vec2( trkPx, 0.0));',
              '  vec4 tD = texture2D(uTrackMap, vTrackUv + vec2(0.0, -trkPx));',
              '  vec4 tU = texture2D(uTrackMap, vTrackUv + vec2(0.0,  trkPx));',
              '  float hL = -tL.r * 0.22 + tL.g * 0.11;',
              '  float hR = -tR.r * 0.22 + tR.g * 0.11;',
              '  float hD = -tD.r * 0.22 + tD.g * 0.11;',
              '  float hU = -tU.r * 0.22 + tU.g * 0.11;',
              '  vec3 trkN = normalize(vec3((hL - hR) * 8.5, 0.14, (hU - hD) * 8.5));',
              '  float trkSun = dot(trkN, normalize(uSunDirD));',
              '  float trkShade = clamp(0.58 + trkSun * 0.68, 0.26, 1.30);',
              '  vec3 deepSand = diffuseColor.rgb * vec3(0.46, 0.34, 0.22);',
              '  diffuseColor.rgb = mix(diffuseColor.rgb, deepSand, smoothstep(0.03, 0.72, trkD) * 0.82);',
              '  diffuseColor.rgb *= mix(1.0, trkShade, clamp((trkD + trkR) * 1.65, 0.0, 1.0));',
              '  diffuseColor.rgb += vec3(0.14, 0.072, 0.026) * smoothstep(0.05, 0.78, trkR) * max(0.0, trkSun);',
              '}',
              '#include <roughnessmap_fragment>',
            ].join('\n')
          );
      };

      const pad = new THREE.Mesh(cGeo, carvableMat);
      pad.receiveShadow = true;
      pad.frustumCulled = false;
      this.scene.add(pad);
      this.laserRayTargets.push(pad);
      this.carvableGroundData = {
        mesh: pad,
        size: cSize,
        segs: cSegs,
        tileMeters,
        originX: 0,
        originZ: 0,
        baseY,
        cValley,
        cMid,
        cCrest,
        texSize: burnTexSize,
        burnSize,
        burnOriginX: 0,
        burnOriginZ: 0,
        burnData,
        burnTex,
        burnShiftBuf,
        trackSize,
        trackCanvas,
        trackCtx,
        trackTex,
        trackScratch,
        trackScratchCtx,
        trackDirty: false,
        trackUploadTimer: 0,
        trackHealTimer: 0,
        uniforms: burnUniforms,
      };
      _carvableGroundRef = this.carvableGroundData;
      this.rebuildCarvablePatchGeometry(0, 0);
      this.prevFootTrackPos = [null, null];
      this.prevBodyTrackPos = null;
    }

    // Normais ultra-rápidas O(N) em grade regular PlaneGeometry (15x mais rápido que geo.computeVertexNormals() e 0 GC!)
    _computeGridNormalsAndColors(posAttr, normAttr, colAttr, segs, size, cValley, cMid, cCrest) {
      const cols = segs + 1;
      const step2 = (size / segs) * 2.0;
      const pArr = posAttr.array;
      const nArr = normAttr.array;
      const cArr = colAttr.array;
      const sx = DESERT_SUN_DIR.x, sy = DESERT_SUN_DIR.y, sz = DESERT_SUN_DIR.z;
      const vR = cValley.r, vG = cValley.g, vB = cValley.b;
      const mR = cMid.r, mG = cMid.g, mB = cMid.b;
      const crR = cCrest.r, crG = cCrest.g, crB = cCrest.b;
      for (let iz = 0; iz <= segs; iz++) {
        const izPrev = iz > 0 ? iz - 1 : 0;
        const izNext = iz < segs ? iz + 1 : segs;
        const dzSpan = (iz === 0 || iz === segs) ? step2 * 0.5 : step2;
        const rowOff = iz * cols;
        const prevRowOff = izPrev * cols;
        const nextRowOff = izNext * cols;
        for (let ix = 0; ix <= segs; ix++) {
          const idx = rowOff + ix;
          const k = idx * 3;
          const ixPrev = ix > 0 ? ix - 1 : 0;
          const ixNext = ix < segs ? ix + 1 : segs;
          const dxSpan = (ix === 0 || ix === segs) ? step2 * 0.5 : step2;
          const yL = pArr[(rowOff + ixPrev) * 3 + 1];
          const yR = pArr[(rowOff + ixNext) * 3 + 1];
          const yD = pArr[(prevRowOff + ix) * 3 + 1];
          const yU = pArr[(nextRowOff + ix) * 3 + 1];
          const nx = (yL - yR) / dxSpan;
          const nz = (yD - yU) / dzSpan;
          const invLen = 1.0 / Math.sqrt(nx * nx + 1.0 + nz * nz);
          const fnx = nx * invLen, fny = invLen, fnz = nz * invLen;
          nArr[k] = fnx; nArr[k + 1] = fny; nArr[k + 2] = fnz;

          const y0 = pArr[k + 1];
          const dotS = fnx * sx + fny * sy + fnz * sz;
          const sunFace = dotS * 0.68 + 0.50 < 0 ? 0 : (dotS * 0.68 + 0.50 > 1 ? 1 : dotS * 0.68 + 0.50);
          const crestT = (y0 + 4.0) / 56.0 < 0 ? 0 : ((y0 + 4.0) / 56.0 > 1 ? 1 : (y0 + 4.0) / 56.0);
          const crMix = Math.min(1, crestT * 0.50 + sunFace * sunFace * Math.sqrt(sunFace) * 0.30);
          const bR = vR + (mR - vR) * sunFace;
          const bG = vG + (mG - vG) * sunFace;
          const bB = vB + (mB - vB) * sunFace;
          cArr[k]     = bR + (crR - bR) * crMix;
          cArr[k + 1] = bG + (crG - bG) * crMix;
          cArr[k + 2] = bB + (crB - bB) * crMix;
        }
      }
      normAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    }

    // Recalcula o anel intermediário LOD 640x640m em (ox, oz) fundindo suas bordas no deserto 4800m
    rebuildMidDesertGeometry(ox, oz) {
      const md = this.midDesertData;
      if (!md || !md.mesh) return;
      const geo = md.mesh.geometry;
      const posAttr = geo.attributes.position;
      const pArr = posAttr.array;
      const half = md.size * 0.5;
      for (let i = 0; i < posAttr.count; i++) {
        const k = i * 3;
        const lx = pArr[k];
        const lz = pArr[k + 2];
        const edgeDist = Math.max(Math.abs(lx), Math.abs(lz));
        const skirt = THREE.MathUtils.smoothstep(edgeDist, half - 32.0, half);
        pArr[k + 1] = getIslandBaseHeight(ox + lx, oz + lz) - skirt * 0.45;
      }
      posAttr.needsUpdate = true;
      this._computeGridNormalsAndColors(posAttr, geo.attributes.normal, geo.attributes.color, md.segs, md.size, md.cValley, md.cMid, md.cCrest);
      md.originX = ox;
      md.originZ = oz;
      md.mesh.position.set(ox, 0, oz);
      if (this.terrainHoleUniforms) this.terrainHoleUniforms.uMidOrigin.value.set(ox, oz);
      if (this.midSandTextures) {
        this.midSandTextures.albedo.offset.set(ox / md.tileMeters, -oz / md.tileMeters);
        this.midSandTextures.normalMap.offset.set(ox / md.tileMeters, -oz / md.tileMeters);
      }
    }

    // Recalcula a malha local 72x72m em (ox, oz) na altura EXATA do terreno
    rebuildCarvablePatchGeometry(ox, oz) {
      const gd = this.carvableGroundData;
      if (!gd || !gd.mesh) return;
      const geo = gd.mesh.geometry;
      const posAttr = geo.attributes.position;
      const pArr = posAttr.array;
      const baseY = gd.baseY;
      const half = gd.size * 0.5;
      for (let i = 0; i < posAttr.count; i++) {
        const k = i * 3;
        const lx = pArr[k];
        const lz = pArr[k + 2];
        const edgeDist = Math.max(Math.abs(lx), Math.abs(lz));
        const skirt = THREE.MathUtils.smoothstep(edgeDist, half - 2.6, half);
        const y0 = getIslandBaseHeight(ox + lx, oz + lz) - skirt * 0.08;
        pArr[k + 1] = y0;
        baseY[i] = y0;
      }
      posAttr.needsUpdate = true;
      this._computeGridNormalsAndColors(posAttr, geo.attributes.normal, geo.attributes.color, gd.segs, gd.size, gd.cValley, gd.cMid, gd.cCrest);
      gd.originX = ox;
      gd.originZ = oz;
      gd.mesh.position.set(ox, 0, oz);
      if (this.terrainHoleUniforms) this.terrainHoleUniforms.uCarveOrigin.value.set(ox, oz);
      if (this.sandTextures) {
        this.sandTextures.albedo.offset.set(ox / gd.tileMeters, -oz / gd.tileMeters);
        this.sandTextures.normalMap.offset.set(ox / gd.tileMeters, -oz / gd.tileMeters);
      }
    }

    // Recentraliza malha deformável SOMENTE quando a pé/montado no solo (NUNCA reconstrói 87.000 vértices enquanto está VOANDO -> 0ms de travamento no voo!)
    maybeRecenterCarvableSand(wx, wz, altAboveG, fastAirFlight) {
      const flyingAny = this.isFlying || Boolean(this.dragonSystem && this.dragonSystem.isMounted && this.dragonSystem.isMountedFlying);
      if (flyingAny) return;
      let didMidRebuild = false;
      if (this.midDesertData) {
        const md = this.midDesertData;
        if ((altAboveG === undefined || altAboveG < 145.0) && (Math.abs(wx - md.originX) >= 115.0 || Math.abs(wz - md.originZ) >= 115.0)) {
          const mox = Math.round(wx / 45.0) * 45.0;
          const moz = Math.round(wz / 45.0) * 45.0;
          if (mox !== md.originX || moz !== md.originZ) {
            this.rebuildMidDesertGeometry(mox, moz);
            didMidRebuild = true;
          }
        }
      }
      if (didMidRebuild) return; // Nunca reconstrói ambas as malhas no mesmo frame (zero engasgo ao andar!)
      const gd = this.carvableGroundData;
      if (!gd) return;
      if (fastAirFlight || (altAboveG !== undefined && altAboveG > 18.0)) return;
      const dx = wx - gd.originX;
      const dz = wz - gd.originZ;
      if (Math.abs(dx) < 18.0 && Math.abs(dz) < 18.0) return;
      const shiftX = Math.round(dx / 4.5) * 4.5;
      const shiftZ = Math.round(dz / 4.5) * 4.5;
      if (shiftX === 0 && shiftZ === 0) return;

      const pxPerM = gd.trackSize / gd.size;
      const sx = -Math.round(shiftX * pxPerM);
      const sy = -Math.round(shiftZ * pxPerM);
      gd.trackScratchCtx.clearRect(0, 0, gd.trackSize, gd.trackSize);
      gd.trackScratchCtx.drawImage(gd.trackCanvas, 0, 0);
      gd.trackCtx.fillStyle = '#000';
      gd.trackCtx.fillRect(0, 0, gd.trackSize, gd.trackSize);
      gd.trackCtx.drawImage(gd.trackScratch, sx, sy);
      gd.trackTex.needsUpdate = true;
      this.rebuildCarvablePatchGeometry(gd.originX + shiftX, gd.originZ + shiftZ);
    }

    // Esculpe deformação 3D real (R = sulco/pegada afundada, G = borda de areia deslocada) no terreno deformável!
    stampSandTrail(wx, wz, yaw, radius, strength = 1.0, isBoot = true) {
      const gd = this.carvableGroundData;
      if (!gd || !gd.trackCtx) return;
      const lx = wx - gd.originX;
      const lz = wz - gd.originZ;
      const half = gd.size * 0.5;
      if (Math.abs(lx) > half - 2.0 || Math.abs(lz) > half - 2.0) return;
      const pxPerM = gd.trackSize / gd.size;
      const px = ((lx + half) / gd.size) * gd.trackSize;
      const py = ((lz + half) / gd.size) * gd.trackSize;
      const rPx = Math.max(2.0, radius * pxPerM);
      const s = THREE.MathUtils.clamp(strength, 0.25, 1.4);
      const ctx = gd.trackCtx;
      ctx.save();
      ctx.translate(px, py);
      if (isBoot) ctx.rotate(-yaw);
      ctx.globalCompositeOperation = 'screen';

      // 1) Borda elevada de areia empurrada para fora (canal VERDE -> sobe +10.5cm na GPU + brilho solar!)
      const rimR = rPx * 1.85;
      const rimG = ctx.createRadialGradient(0, 0, rPx * 0.52, 0, 0, rimR);
      const gPeak = Math.min(255, Math.round(175 * s));
      rimG.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
      rimG.addColorStop(0.45, `rgba(0, ${gPeak}, 0, 0.92)`);
      rimG.addColorStop(0.76, `rgba(0, ${Math.round(gPeak * 0.45)}, 0, 0.55)`);
      rimG.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = rimG;
      if (isBoot) {
        ctx.save();
        ctx.scale(0.86, 1.38);
        ctx.beginPath(); ctx.arc(0, 0, rimR, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else {
        ctx.beginPath(); ctx.arc(0, 0, rimR, 0, Math.PI * 2); ctx.fill();
      }

      // 2) Cavidade 3D afundada na areia (canal VERMELHO -> afunda -20cm na GPU + sombra real!)
      const rPeak = Math.min(255, Math.round(230 * s));
      const cavG = ctx.createRadialGradient(0, 0, 0, 0, 0, rPx * 1.05);
      cavG.addColorStop(0.0, `rgba(${rPeak}, 0, 0, 0.96)`);
      cavG.addColorStop(0.62, `rgba(${Math.round(rPeak * 0.72)}, 0, 0, 0.80)`);
      cavG.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = cavG;
      if (isBoot) {
        ctx.save();
        ctx.scale(0.76, 1.36);
        ctx.beginPath(); ctx.arc(0, 0, rPx * 1.05, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else {
        ctx.beginPath(); ctx.arc(0, 0, rPx * 1.05, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      gd.trackDirty = true;
    }

    // Liga duas posições com um sulco contínuo arrastado na areia (quando o pé desliza/anda rápido!)
    stampSandDragSegment(x0, z0, x1, z1, radius, strength) {
      const dist = Math.hypot(x1 - x0, z1 - z0);
      if (dist < 0.04 || dist > 2.6) return;
      const steps = Math.max(1, Math.min(8, Math.ceil(dist / 0.14)));
      const yaw = Math.atan2(x1 - x0, z1 - z0);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        this.stampSandTrail(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, yaw, radius, strength, false);
      }
    }

    createCarvableArenaTexture(worldSize) {
      const s = 1024;
      const c = document.createElement('canvas');
      c.width = s; c.height = s;
      const ctx = c.getContext('2d');
      const half = s * 0.5;
      // Base externa terrosa combinando perfeitamente com a ilha ao redor
      ctx.fillStyle = '#405035';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 14000; i++) {
        const x = Math.random() * s, y = Math.random() * s;
        const g = 58 + Math.floor(Math.random() * 28);
        ctx.fillStyle = `rgba(${g - 4},${g + 12},${g - 14},0.32)`;
        ctx.fillRect(x, y, 3, 3);
      }
      // Disco central de concreto tático (raio 14.5m -> px)
      const padR = (14.5 / worldSize) * s;
      ctx.save();
      ctx.beginPath(); ctx.arc(half, half, padR, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = '#313840';
      ctx.fillRect(half - padR, half - padR, padR * 2, padR * 2);
      for (let i = 0; i < 6500; i++) {
        const x = half - padR + Math.random() * padR * 2;
        const y = half - padR + Math.random() * padR * 2;
        const v = 38 + Math.floor(Math.random() * 38);
        ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.34)`;
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
      ctx.lineWidth = 2.5;
      [0.32, 0.64, 0.94].forEach((f) => { ctx.beginPath(); ctx.arc(half, half, padR * f, 0, Math.PI * 2); ctx.stroke(); });
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.16)';
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath(); ctx.moveTo(half, half); ctx.lineTo(half + Math.cos(a) * padR * 0.96, half + Math.sin(a) * padR * 0.96); ctx.stroke();
      }
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 20px Segoe UI, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('N', half, half - padR * 0.85);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText('S', half, half + padR * 0.85);
      ctx.fillText('L', half + padR * 0.85, half);
      ctx.fillText('O', half - padR * 0.85, half);
      ctx.restore();
      // Borda discreta do anel de concreto
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.72)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(half, half, padR, 0, Math.PI * 2); ctx.stroke();

      const tex = new THREE.CanvasTexture(c);
      tex.anisotropy = 8;
      if ('encoding' in tex && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
      return tex;
    }

    createTestPadTexture() {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#2d333b';
      ctx.fillRect(0, 0, 512, 512);
      // Granulado realista de concreto desgastado (sem aspecto chapado/cartoon!)
      for (let i = 0; i < 4800; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const v = 32 + Math.floor(Math.random() * 42);
        ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.35)`;
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
      ctx.lineWidth = 3;
      [75, 150, 225].forEach((r) => { ctx.beginPath(); ctx.arc(256, 256, r, 0, Math.PI * 2); ctx.stroke(); });
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.16)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath(); ctx.moveTo(256, 256); ctx.lineTo(256 + Math.cos(a) * 240, 256 + Math.sin(a) * 240); ctx.stroke();
      }
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 30px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('N', 256, 34);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText('S', 256, 478);
      ctx.fillText('L', 478, 256);
      ctx.fillText('O', 34, 256);
      const tex = new THREE.CanvasTexture(c);
      tex.anisotropy = 8;
      return tex;
    }

    initFlightFX() {
      // 1) AREIAS VOANDO NO DESERTO (420 grãos dourados levados continuamente pelo vento sobre as dunas!)
      const sandCount = 420;
      const sGeo = new THREE.BufferGeometry();
      const sArr = new Float32Array(sandCount * 3);
      for (let i = 0; i < sandCount; i++) {
        sArr[i * 3]     = (Math.random() - 0.5) * 44;
        sArr[i * 3 + 1] = Math.random() * 9.5;
        sArr[i * 3 + 2] = (Math.random() - 0.5) * 44;
      }
      sGeo.setAttribute('position', new THREE.BufferAttribute(sArr, 3));
      const wc = document.createElement('canvas');
      wc.width = 32; wc.height = 32;
      const wctx = wc.getContext('2d');
      const wg = wctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      wg.addColorStop(0.0, 'rgba(225, 162, 102, 0.48)');
      wg.addColorStop(0.55, 'rgba(210, 145, 86, 0.16)');
      wg.addColorStop(1.0, 'rgba(200, 135, 76, 0.0)');
      wctx.fillStyle = wg;
      wctx.fillRect(0, 0, 32, 32);
      const sandGrainTex = new THREE.CanvasTexture(wc);
      if ('encoding' in sandGrainTex && THREE.sRGBEncoding) sandGrainTex.encoding = THREE.sRGBEncoding;
      this.blowingSand = new THREE.Points(sGeo, new THREE.PointsMaterial({
        size: 0.055,
        map: sandGrainTex,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        color: 0xd48e4c,
      }));
      this.blowingSand.frustumCulled = false;
      this.scene.add(this.blowingSand);
      this.windParticles = null;

      // 1B) Véus rasantes de areia soprada pelas cristas das dunas (cor fiel da areia do chão!)
      const dc = document.createElement('canvas');
      dc.width = 128; dc.height = 64;
      const dctx = dc.getContext('2d');
      const dg = dctx.createRadialGradient(64, 32, 4, 64, 32, 60);
      dg.addColorStop(0.0, 'rgba(218, 144, 72, 0.36)');
      dg.addColorStop(0.55, 'rgba(194, 118, 52, 0.16)');
      dg.addColorStop(1.0, 'rgba(168, 96, 38, 0.0)');
      dctx.fillStyle = dg;
      dctx.fillRect(0, 0, 128, 64);
      const driftTex = new THREE.CanvasTexture(dc);
      if ('encoding' in driftTex && THREE.sRGBEncoding) driftTex.encoding = THREE.sRGBEncoding;
      this.sandDrifts = [];
      for (let i = 0; i < 18; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: driftTex,
          color: 0xd68a42,
          transparent: true,
          opacity: 0.32 + Math.random() * 0.22,
          depthWrite: false,
        }));
        const sx = 6.5 + Math.random() * 7.5;
        const sy = 1.4 + Math.random() * 1.4;
        sp.scale.set(sx, sy, 1);
        const rx = (Math.random() - 0.5) * 60;
        const rz = (Math.random() - 0.5) * 60;
        sp.position.set(rx, getIslandBaseHeight(rx, rz) + 0.55, rz);
        this.scene.add(sp);
        this.sandDrifts.push({ sp, speed: 5.5 + Math.random() * 5.0, offY: 0.45 + Math.random() * 0.9, phase: Math.random() * 6.28 });
      }

      // 2) PEGADAS 3D REALISTAS NA AREIA (tamanho real de bota, cavidade suave âmbar + bordinha arenosa, dissipam no vento!)
      const fc = document.createElement('canvas');
      fc.width = 64; fc.height = 128;
      const fctx = fc.getContext('2d');
      // Bordinha sutil de areia empurrada ao redor da sola
      const rimGrad = fctx.createRadialGradient(32, 64, 12, 32, 64, 48);
      rimGrad.addColorStop(0.0, 'rgba(116, 56, 22, 0.76)');
      rimGrad.addColorStop(0.55, 'rgba(146, 82, 36, 0.50)');
      rimGrad.addColorStop(0.78, 'rgba(248, 204, 138, 0.58)');
      rimGrad.addColorStop(1.0, 'rgba(220, 155, 86, 0.0)');
      fctx.fillStyle = rimGrad;
      fctx.fillRect(0, 0, 64, 128);
      // Desenho natural da bota (frente + calcanhar) em sombra âmbar profunda de areia
      const soleG = fctx.createRadialGradient(32, 40, 2, 32, 40, 22);
      soleG.addColorStop(0.0, 'rgba(74, 34, 12, 0.88)');
      soleG.addColorStop(0.7, 'rgba(116, 56, 22, 0.64)');
      soleG.addColorStop(1.0, 'rgba(165, 98, 46, 0.0)');
      fctx.fillStyle = soleG;
      fctx.beginPath(); fctx.ellipse(32, 40, 15, 25, 0, 0, Math.PI * 2); fctx.fill();
      const heelG = fctx.createRadialGradient(32, 92, 2, 32, 92, 16);
      heelG.addColorStop(0.0, 'rgba(72, 32, 11, 0.84)');
      heelG.addColorStop(0.7, 'rgba(114, 54, 20, 0.60)');
      heelG.addColorStop(1.0, 'rgba(165, 98, 46, 0.0)');
      fctx.fillStyle = heelG;
      fctx.beginPath(); fctx.ellipse(32, 92, 13, 17, 0, 0, Math.PI * 2); fctx.fill();
      const footPrintTex = new THREE.CanvasTexture(fc);
      if ('encoding' in footPrintTex && THREE.sRGBEncoding) footPrintTex.encoding = THREE.sRGBEncoding;

      // Geometria 3D realista tamanho de bota humana (26x44cm, relevo suave acima da malha escavável!)
      const fpGeo = new THREE.PlaneGeometry(0.26, 0.44, 6, 10);
      fpGeo.rotateX(-Math.PI / 2);
      const fpPos = fpGeo.attributes.position;
      for (let i = 0; i < fpPos.count; i++) {
        const px = fpPos.getX(i) / 0.13;
        const pz = fpPos.getZ(i) / 0.22;
        const r = Math.hypot(px, pz);
        let dy = 0;
        if (r < 0.60) {
          const t = 1.0 - r / 0.60;
          dy = -0.008 * t * t;
        } else if (r < 0.96) {
          const lip = Math.sin(((r - 0.60) / 0.36) * Math.PI);
          dy = 0.015 * lip;
        }
        fpPos.setY(i, dy);
      }
      fpGeo.computeVertexNormals();

      this.footprints = [];
      this.footprintHead = 0;
      for (let i = 0; i < 84; i++) {
        const m = new THREE.Mesh(fpGeo, new THREE.MeshStandardMaterial({
          map: footPrintTex,
          roughness: 0.94,
          metalness: 0.02,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -4,
        }));
        m.receiveShadow = true;
        m.visible = false;
        this.scene.add(m);
        this.footprints.push({ mesh: m, age: 99, maxAge: 14.0, baseOp: 0.92, baseScaleY: 1.0 });
      }
      this._fpNorm = new THREE.Vector3();
      this._fpQuat = new THREE.Quaternion();
      this._fpYawQ = new THREE.Quaternion();
      this.sandTrackVerts = [];

      // 3) Onda de choque suave de areia dourada no solo
      const sc = document.createElement('canvas');
      sc.width = 128; sc.height = 128;
      const sctx = sc.getContext('2d');
      const sg = sctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      sg.addColorStop(0.0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.60, 'rgba(255,255,255,0)');
      sg.addColorStop(0.78, 'rgba(246,204,142,0.58)');
      sg.addColorStop(0.90, 'rgba(232,175,102,0.22)');
      sg.addColorStop(1.0, 'rgba(255,255,255,0)');
      sctx.fillStyle = sg;
      sctx.fillRect(0, 0, 128, 128);
      const shockGeo = new THREE.PlaneGeometry(2.2, 2.2);
      shockGeo.rotateX(-Math.PI / 2);
      this.shockRing = new THREE.Mesh(shockGeo, new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(sc), color: 0xf5cc8d, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false,
      }));
      this.shockRing.visible = false;
      this.scene.add(this.shockRing);
    }

    // Estampa pegada 3D REAL diretamente na malha deformável GPU (uTrackMap) + molde 3D anatômico da pegada na areia!
    spawnSandFootprint(x, z, yaw, isLeft, strength = 1.0) {
      this.stampSandTrail(x, z, yaw, 0.24, THREE.MathUtils.clamp(0.95 + 0.38 * strength, 0.8, 1.45), true);
      if (this.footprints && this.footprints.length > 0) {
        const fp = this.footprints[this.footprintHead];
        this.footprintHead = (this.footprintHead + 1) % this.footprints.length;
        const gy = getGroundHeight(x, z, this.pos ? this.pos.y : 2);
        const hL = getGroundHeight(x - 0.16, z, gy);
        const hR = getGroundHeight(x + 0.16, z, gy);
        const hD = getGroundHeight(x, z - 0.16, gy);
        const hU = getGroundHeight(x, z + 0.16, gy);
        this._fpNorm.set(hL - hR, 0.32, hD - hU).normalize();
        this._fpQuat.setFromUnitVectors(_axisY, this._fpNorm);
        this._fpYawQ.setFromAxisAngle(_axisY, yaw + (isLeft ? 0.08 : -0.08));
        fp.mesh.position.set(x, gy + 0.014, z);
        fp.mesh.quaternion.copy(this._fpQuat).multiply(this._fpYawQ);
        fp.baseScaleY = THREE.MathUtils.clamp(0.85 + strength * 0.35, 0.8, 1.35);
        fp.mesh.scale.set(isLeft ? -1.05 : 1.05, fp.baseScaleY, 1.08);
        fp.mesh.material.color.setHex(0x8a4218);
        fp.baseOp = THREE.MathUtils.clamp(0.72 + strength * 0.18, 0.65, 0.90);
        fp.mesh.material.opacity = fp.baseOp;
        fp.mesh.visible = true;
        fp.age = 0;
        fp.maxAge = 16.0;
      }
    }

    carveSandFootstep3D(x, z, depth) {
      this.stampSandTrail(x, z, this.heroYaw || 0, 0.28, THREE.MathUtils.clamp(depth * 12.0, 0.5, 1.25), false);
    }

    // Ao andar/correr próximo de buracos do laser ou crateras, o personagem empurra areia com os pés cobrindo lentamente o buraco!
    pushSandIntoCraters(wx, wz, vx, vz, dt) {
      const gd = this.carvableGroundData;
      if (!gd || !gd.burnData) return;
      const gSpd = Math.hypot(vx, vz);
      if (gSpd < 0.35) return;
      const half = gd.burnSize * 0.5;
      const lx = wx - gd.burnOriginX;
      const lz = wz - gd.burnOriginZ;
      if (Math.abs(lx) > half - 3.0 || Math.abs(lz) > half - 3.0) return;

      const sz = gd.texSize;
      const pxPerM = sz / gd.burnSize;
      const cx = ((lx + half) / gd.burnSize) * sz;
      const cy = ((lz + half) / gd.burnSize) * sz;
      const radM = 2.35;
      const rPx = Math.ceil(radM * pxPerM);
      const minX = Math.max(1, Math.floor(cx - rPx));
      const maxX = Math.min(sz - 2, Math.ceil(cx + rPx));
      const minY = Math.max(1, Math.floor(cy - rPx));
      const maxY = Math.min(sz - 2, Math.ceil(cy + rPx));

      const data = gd.burnData;
      const dirX = vx / gSpd;
      const dirZ = vz / gSpd;
      const fillRate = Math.min(1.0, (0.42 + gSpd * 0.16) * dt);
      let modified = false;
      let holeSumX = 0, holeSumZ = 0, holeCnt = 0;

      for (let py = minY; py <= maxY; py++) {
        const dyPx = py - cy;
        const rowOff = py * sz;
        for (let px = minX; px <= maxX; px++) {
          const dxPx = px - cx;
          const dPx = Math.hypot(dxPx, dyPx);
          if (dPx > rPx) continue;
          const idx = (rowOff + px) * 4;
          const rVal = data[idx];
          const bVal = data[idx + 2];
          if (rVal > 4 || bVal > 6) {
            const wDist = 1.0 - dPx / rPx;
            // Empurra mais forte na direção em que os pés estão avançando!
            const align = dPx > 0.1 ? ((dxPx * dirX + dyPx * dirZ) / dPx) * 0.45 + 0.65 : 1.0;
            const factor = wDist * Math.max(0.25, align) * fillRate;
            if (rVal > 0) {
              const dropR = Math.max(1, Math.round(rVal * factor * 0.58 + 14 * factor));
              data[idx] = Math.max(0, rVal - dropR);
              // Esfria a brasa ao jogar areia por cima!
              if (data[idx + 1] > 0) data[idx + 1] = Math.max(0, data[idx + 1] - Math.round(dropR * 1.4));
              holeSumX += (px / sz - 0.5) * gd.burnSize + gd.burnOriginX;
              holeSumZ += (py / sz - 0.5) * gd.burnSize + gd.burnOriginZ;
              holeCnt++;
            }
            if (bVal > 0) {
              const dropB = Math.max(1, Math.round(bVal * factor * 0.72 + 12 * factor));
              data[idx + 2] = Math.max(0, bVal - dropB);
            }
            modified = true;
          }
        }
      }

      if (modified) {
        this._burnPushTimer = (this._burnPushTimer || 0) + dt;
        if (this._burnPushTimer >= 0.05) {
          this._burnPushTimer = 0;
          gd.burnTex.needsUpdate = true;
        }
        this._sandSlideFxTimer = (this._sandSlideFxTimer || 0) + dt;
        if (holeCnt > 0 && this._sandSlideFxTimer >= 0.10 && this.flightFX && this.flightFX.spawnSandSlideIntoHole) {
          this._sandSlideFxTimer = 0;
          const hx = holeSumX / holeCnt;
          const hz = holeSumZ / holeCnt;
          const toHoleX = hx - wx, toHoleZ = hz - wz;
          const len = Math.max(0.01, Math.hypot(toHoleX, toHoleZ));
          this.flightFX.spawnSandSlideIntoHole(
            new THREE.Vector3(wx + (toHoleX / len) * 0.45, getGroundHeight(wx, wz, this.pos.y), wz + (toHoleZ / len) * 0.45),
            toHoleX / len,
            toHoleZ / len
          );
        }
      }
    }

    triggerLandingShockwave(strength = 1.0) {
      const s = THREE.MathUtils.clamp(strength, 0.45, 3.0);
      // 0) Parte/destrói pedras do chão (boulders) atingidas no pouso ANTES de medir a altura do chão -> ZERO herói flutuando!
      if (this.desertWorld && this.desertWorld.shatterBouldersAtLanding) {
        const brokenB = this.desertWorld.shatterBouldersAtLanding(this.pos, Math.max(2.6, 2.2 + s * 2.2), s, this.getRockDestructCallbacks());
        if (brokenB > 0) {
          this.pos.y = getGroundHeight(this.pos.x, this.pos.z, this.pos.y);
          this.applyHeroTransform();
        }
      }
      // 1) Escava a cratera 3D real no terreno e AJUSTA a altura Y do herói para o fundo real -> ZERO FLUTUAR!
      if (this.laserFX) {
        if (s >= 0.65 && this.laserFX.stampLandingCrater) {
          this.laserFX.stampLandingCrater(this.pos, s);
          const craterGroundY = getGroundHeight(this.pos.x, this.pos.z, this.pos.y);
          this.pos.y = craterGroundY;
          this.applyHeroTransform();
        }
        if (this.laserFX.playHeavyLanding) this.laserFX.playHeavyLanding(Math.min(1.35, s));
      }
      if (this.shockRing) {
        this.shockAge = 0;
        this.shockRing.visible = true;
        this.shockRing.position.set(this.pos.x, this.pos.y + 0.12, this.pos.z);
        this.shockRing.scale.set(1, 1, 1);
        this.shockRing.material.opacity = 0.92 * Math.min(1, s);
      }
      if (this.flightFX) {
        this.flightFX.triggerCinematicLanding(this.pos, s);
      }
      this.stampSandTrail(this.pos.x, this.pos.z, this.heroYaw, 0.85 + 0.65 * Math.min(2.2, s), 1.35 * Math.min(1.6, s), false);
      // Impulso físico forte para a capa levantar dramaticamente com o impacto do pouso robusto!
      _heroFwd.set(Math.sin(this.heroYaw), 0, Math.cos(this.heroYaw)).normalize();
      for (let i = 0; i < this.activeCapeSims.length; i++) {
        this.activeCapeSims[i].triggerImpulse(18.5 * Math.min(1.8, s), 6.8 * Math.min(1.8, s), _heroFwd);
      }
      // Impact Frame Cinematográfico + Hit-Stop + respingo de poeira na tela no pouso robusto!
      if (s >= 0.55) {
        const impDur = 0.115 + Math.min(0.065, s * 0.028);
        const impStr = THREE.MathUtils.clamp(0.88 + s * 0.34, 0.85, 1.5);
        this.triggerImpactFrame(impDur, impStr, new THREE.Vector3(this.pos.x, this.pos.y + 0.85, this.pos.z));
        this.hitStopTimer = Math.max(this.hitStopTimer || 0, 0.062);
        this.landingSlowMoTimer = Math.max(this.landingSlowMoTimer || 0, 0.24);
        this.lensDust = Math.min(1.0, (this.lensDust || 0) + 0.30 + Math.min(0.38, s * 0.16));
      }
      // Peso cinematográfico na câmera: afunda com o impacto + tremor forte + kick de FOV!
      this.landCamDipVel = -3.25 * Math.min(1.75, s);
      this.landFovKick = -6.2 * Math.min(1.65, s);
      this.shakeTrauma = Math.max(this.shakeTrauma, 1.38 * Math.min(1.55, s));
    }

    // ==========================================================
    // CARREGAMENTO & TROCA DE PERSONAGEM / TRAJE + CAPA FÍSICA
    // ==========================================================
    ensureReferenceRig() {
      if (this.referenceScene && this.referenceClips && this.referenceClips.length > 0) {
        return Promise.resolve({ scene: this.referenceScene, clips: this.referenceClips });
      }
      if (this.referencePromise) return this.referencePromise;
      this.referencePromise = new Promise((resolve, reject) => {
        this.gltfLoader.load(
          'models/hero_trage.glb?v=28',
          (gltf) => {
            this.referenceScene = gltf.scene;
            this.referenceClips = gltf.animations || [];
            resolve({ scene: this.referenceScene, clips: this.referenceClips });
          },
          undefined,
          (err) => reject(err)
        );
      });
      return this.referencePromise;
    }

    // Retargeting matemático exato em Espaço Mundial: T-pose (hero_trage.glb) -> A-pose (warrior_body.fbx)
    retargetClipsWorldSpace(srcRoot, srcClips, tgtRoot) {
      const normBone = (name) => name.split(':').pop().replace(/^mixamorig[\d_:]*/i, '').toLowerCase();
      const srcBones = new Map();
      const tgtBones = new Map();
      const srcSaved = [];

      // Garante srcRoot limpo em (0,0,0) e salva estado original de cada osso para restaurar depois
      const origRootPos = srcRoot.position.clone();
      const origRootQuat = srcRoot.quaternion.clone();
      const origRootScale = srcRoot.scale.clone();
      srcRoot.position.set(0, 0, 0);
      srcRoot.quaternion.identity();
      srcRoot.scale.set(1, 1, 1);

      srcRoot.traverse((n) => {
        if (n.isBone) {
          srcBones.set(normBone(n.name), n);
          srcSaved.push({ b: n, p: n.position.clone(), q: n.quaternion.clone(), s: n.scale.clone() });
        }
      });
      // Garante pose de repouso limpa em srcRoot (reseta se já tiver sido animado)
      srcRoot.traverse((n) => {
        if (n.isSkinnedMesh && n.skeleton && typeof n.skeleton.pose === 'function') {
          n.skeleton.pose();
        }
      });
      srcRoot.updateMatrixWorld(true);

      tgtRoot.traverse((n) => {
        if (n.isBone) tgtBones.set(normBone(n.name), n);
      });
      tgtRoot.updateMatrixWorld(true);

      const commonKeys = [];
      tgtBones.forEach((_, k) => {
        if (srcBones.has(k)) commonKeys.push(k);
      });

      // Ordena hierarquicamente (pais antes de filhos)
      const boneDepth = (b) => { let d = 0, p = b.parent; while (p) { d++; p = p.parent; } return d; };
      commonKeys.sort((a, b) => boneDepth(tgtBones.get(a)) - boneDepth(tgtBones.get(b)));

      const srcRestWQ = new Map();
      const tgtRestWQ = new Map();
      const tgtTPoseWQ = new Map();
      const tmpP1 = new THREE.Vector3();
      const tmpP2 = new THREE.Vector3();
      const tmpDirS = new THREE.Vector3();
      const tmpDirT = new THREE.Vector3();
      const qAlign = new THREE.Quaternion();

      for (let i = 0; i < commonKeys.length; i++) {
        const k = commonKeys[i];
        const qS = new THREE.Quaternion();
        const qT = new THREE.Quaternion();
        srcBones.get(k).getWorldQuaternion(qS);
        tgtBones.get(k).getWorldQuaternion(qT);
        srcRestWQ.set(k, qS);
        tgtRestWQ.set(k, qT);
        tgtTPoseWQ.set(k, qT.clone());
      }

      // Alinha cadeias completas de membros (braços, mãos 3D com palma, pernas E pés!) do A-pose do Guerreiro para o T-pose exato do Traje!
      const limbPairs = [
        ['leftarm', 'leftforearm'],
        ['leftforearm', 'lefthand'],
        ['rightarm', 'rightforearm'],
        ['rightforearm', 'righthand'],
        ['leftupleg', 'leftleg'],
        ['leftleg', 'leftfoot'],
        ['leftfoot', 'lefttoebase'],
        ['lefttoebase', 'lefttoe_end'],
        ['rightupleg', 'rightleg'],
        ['rightleg', 'rightfoot'],
        ['rightfoot', 'righttoebase'],
        ['righttoebase', 'righttoe_end'],
      ];
      for (let i = 0; i < limbPairs.length; i++) {
        const [pKey, cKey] = limbPairs[i];
        if (!srcBones.has(pKey) || !srcBones.has(cKey) || !tgtBones.has(pKey) || !tgtBones.has(cKey)) continue;
        srcBones.get(pKey).getWorldPosition(tmpP1);
        srcBones.get(cKey).getWorldPosition(tmpP2);
        tmpDirS.subVectors(tmpP2, tmpP1);
        tgtBones.get(pKey).getWorldPosition(tmpP1);
        tgtBones.get(cKey).getWorldPosition(tmpP2);
        tmpDirT.subVectors(tmpP2, tmpP1);
        if (tmpDirS.lengthSq() > 1e-6 && tmpDirT.lengthSq() > 1e-6) {
          tmpDirS.normalize();
          tmpDirT.normalize();
          qAlign.setFromUnitVectors(tmpDirT, tmpDirS);
          tgtTPoseWQ.get(pKey).premultiply(qAlign);
        }
      }
      // Alinhamento ortonormal 3D COMPLETO das MÃOS (alinha direção dos dedos E orientação da palma index->pinky -> ZERO pulso torcido!)
      const alignHandBasis = (handKey, midKey, idxKey, pnkKey, foreKey) => {
        if (!srcBones.has(handKey) || !tgtBones.has(handKey)) return;
        const makeBasisQ = (bonesMap) => {
          const bH = bonesMap.get(handKey);
          const bM = bonesMap.get(midKey);
          const bI = bonesMap.get(idxKey);
          const bP = bonesMap.get(pnkKey);
          if (!bH || !bM || !bI || !bP) return null;
          const pH = new THREE.Vector3(), pM = new THREE.Vector3(), pI = new THREE.Vector3(), pP = new THREE.Vector3();
          bH.getWorldPosition(pH); bM.getWorldPosition(pM); bI.getWorldPosition(pI); bP.getWorldPosition(pP);
          const yAx = pM.sub(pH);
          const xRaw = pP.sub(pI);
          if (yAx.lengthSq() < 1e-7 || xRaw.lengthSq() < 1e-7) return null;
          yAx.normalize();
          const zAx = new THREE.Vector3().crossVectors(xRaw, yAx);
          if (zAx.lengthSq() < 1e-7) return null;
          zAx.normalize();
          const xAx = new THREE.Vector3().crossVectors(yAx, zAx).normalize();
          const m = new THREE.Matrix4().makeBasis(xAx, yAx, zAx);
          return new THREE.Quaternion().setFromRotationMatrix(m);
        };
        const qS = makeBasisQ(srcBones);
        const qT = makeBasisQ(tgtBones);
        if (qS && qT) {
          const qHandFull = qS.clone().multiply(qT.clone().invert());
          tgtTPoseWQ.get(handKey).premultiply(qHandFull);
        } else if (srcBones.has(foreKey) && tgtBones.has(foreKey)) {
          const qF = tgtTPoseWQ.get(foreKey).clone().multiply(tgtRestWQ.get(foreKey).clone().invert());
          tgtTPoseWQ.get(handKey).premultiply(qF);
        }
      };
      alignHandBasis('lefthand', 'lefthandmiddle1', 'lefthandindex1', 'lefthandpinky1', 'leftforearm');
      alignHandBasis('righthand', 'righthandmiddle1', 'righthandindex1', 'righthandpinky1', 'rightforearm');

      // Escala de deslocamento do quadril (Hips) proporcional à altura real do Guerreiro
      const srcHips = srcBones.get('hips');
      const tgtHips = tgtBones.get('hips');
      const srcHipsRestW = new THREE.Vector3();
      const tgtHipsRestW = new THREE.Vector3();
      const tgtHipsParentInvM = new THREE.Matrix4();
      const tgtHipsParentWQ = new THREE.Quaternion();
      let hipScale = 1.0;
      if (srcHips && tgtHips) {
        srcHips.getWorldPosition(srcHipsRestW);
        tgtHips.getWorldPosition(tgtHipsRestW);
        if (srcHipsRestW.y > 0.05) hipScale = tgtHipsRestW.y / srcHipsRestW.y;
        if (tgtHips.parent) {
          tgtHips.parent.updateMatrixWorld(true);
          tgtHipsParentInvM.copy(tgtHips.parent.matrixWorld).invert();
          tgtHips.parent.getWorldQuaternion(tgtHipsParentWQ);
        }
      }

      // Mapeia pai comum de cada osso para calcular rotação local limpa
      const parentKeyOf = new Map();
      const parentFallbackWQ = new Map();
      for (let i = 0; i < commonKeys.length; i++) {
        const k = commonKeys[i];
        const tb = tgtBones.get(k);
        let p = tb.parent;
        let foundKey = null;
        while (p) {
          if (p.isBone) {
            const pk = normBone(p.name);
            if (tgtTPoseWQ.has(pk)) { foundKey = pk; break; }
          }
          p = p.parent;
        }
        parentKeyOf.set(k, foundKey);
        if (!foundKey && tb.parent) {
          const pwq = new THREE.Quaternion();
          tb.parent.getWorldQuaternion(pwq);
          parentFallbackWQ.set(k, pwq);
        }
      }

      const retargetedClips = [];
      const tmpMixer = new THREE.AnimationMixer(srcRoot);
      const qSrcAnim = new THREE.Quaternion();
      const qSrcRestInv = new THREE.Quaternion();
      const qDelta = new THREE.Quaternion();
      const qParentInv = new THREE.Quaternion();
      const qLocal = new THREE.Quaternion();
      const curSrcHipsW = new THREE.Vector3();
      const tgtHipsW = new THREE.Vector3();
      const tgtHipsLocal = new THREE.Vector3();

      for (let ci = 0; ci < srcClips.length; ci++) {
        const clip = srcClips[ci];
        const dur = Math.max(0.033, clip.duration || 0.033);
        const steps = Math.max(2, Math.min(72, Math.ceil(dur * 28)));
        const times = new Float32Array(steps + 1);
        const quatBuffers = new Map();
        const prevQuats = new Map();
        for (let bi = 0; bi < commonKeys.length; bi++) {
          quatBuffers.set(commonKeys[bi], new Float32Array((steps + 1) * 4));
          prevQuats.set(commonKeys[bi], null);
        }
        const hipsPosBuf = (srcHips && tgtHips) ? new Float32Array((steps + 1) * 3) : null;

        tmpMixer.stopAllAction();
        const act = tmpMixer.clipAction(clip);
        act.reset();
        act.setLoop(THREE.LoopOnce, 1);
        act.clampWhenFinished = true;
        act.play();

        const tgtAnimWQ = new Map();
        for (let si = 0; si <= steps; si++) {
          const t = (si / steps) * dur;
          times[si] = t;
          tmpMixer.setTime(t);
          srcRoot.updateMatrixWorld(true);

          for (let bi = 0; bi < commonKeys.length; bi++) {
            const k = commonKeys[bi];
            srcBones.get(k).getWorldQuaternion(qSrcAnim);
            qSrcRestInv.copy(srcRestWQ.get(k)).invert();
            qDelta.copy(qSrcAnim).multiply(qSrcRestInv);
            const tAnim = qDelta.clone().multiply(tgtTPoseWQ.get(k));
            tgtAnimWQ.set(k, tAnim);

            const pk = parentKeyOf.get(k);
            const pWQ = pk ? tgtAnimWQ.get(pk) : (parentFallbackWQ.get(k) || tgtHipsParentWQ);
            qParentInv.copy(pWQ).invert();
            qLocal.copy(qParentInv).multiply(tAnim).normalize();

            // Para o Guerreiro Original:
            // - Pescoço/Cabeça sincronizados para nunca desprender;
            // - Dedos mantêm 100% da postura anatômica limpa natural do Guerreiro (evita dedos torcidos/dobrados dentro da palma!);
            // - Pulsos (lefthand/righthand) suavizados em relação ao antebraço para mãos naturais sem quebrar o punho!
            if (k === 'head') {
              qLocal.slerp(tgtBones.get(k).quaternion, 0.72).normalize();
            } else if (k === 'neck') {
              qLocal.slerp(tgtBones.get(k).quaternion, 0.25).normalize();
            } else if ((k.startsWith('lefthand') || k.startsWith('righthand')) && k !== 'lefthand' && k !== 'righthand') {
              qLocal.copy(tgtBones.get(k).quaternion);
            } else if (k === 'lefthand' || k === 'righthand') {
              qLocal.slerp(tgtBones.get(k).quaternion, 0.58).normalize();
            }

            // Continuidade hemisférica de quaternion (impede 100% giro súbito 360°!)
            const pq = prevQuats.get(k);
            if (pq && pq.dot(qLocal) < 0) {
              qLocal.x = -qLocal.x; qLocal.y = -qLocal.y; qLocal.z = -qLocal.z; qLocal.w = -qLocal.w;
            }
            if (!pq) prevQuats.set(k, qLocal.clone());
            else pq.copy(qLocal);

            const buf = quatBuffers.get(k);
            buf[si * 4] = qLocal.x;
            buf[si * 4 + 1] = qLocal.y;
            buf[si * 4 + 2] = qLocal.z;
            buf[si * 4 + 3] = qLocal.w;
          }

          if (hipsPosBuf) {
            srcHips.getWorldPosition(curSrcHipsW);
            tgtHipsW.set(
              tgtHipsRestW.x + (curSrcHipsW.x - srcHipsRestW.x) * hipScale,
              tgtHipsRestW.y + (curSrcHipsW.y - srcHipsRestW.y) * hipScale,
              tgtHipsRestW.z + (curSrcHipsW.z - srcHipsRestW.z) * hipScale
            );
            tgtHipsLocal.copy(tgtHipsW).applyMatrix4(tgtHipsParentInvM);
            hipsPosBuf[si * 3] = tgtHipsLocal.x;
            hipsPosBuf[si * 3 + 1] = tgtHipsLocal.y;
            hipsPosBuf[si * 3 + 2] = tgtHipsLocal.z;
          }
        }
        tmpMixer.uncacheClip(clip);

        const newTracks = [];
        for (let bi = 0; bi < commonKeys.length; bi++) {
          const k = commonKeys[bi];
          // Remove tracks apenas na cabeça/pescoço (cabeça estática sem rig próprio; todo o corpo + ombros + braços + mãos + dedos + pernas recebem 100% das 33 animações do Traje!)
          if (k === 'head' || k === 'neck' || k === 'headtop_end') continue;
          const bName = tgtBones.get(k).name;
          newTracks.push(new THREE.QuaternionKeyframeTrack(`${bName}.quaternion`, times, quatBuffers.get(k)));
        }
        if (hipsPosBuf) {
          newTracks.push(new THREE.VectorKeyframeTrack(`${tgtHips.name}.position`, times, hipsPosBuf));
        }
        retargetedClips.push(new THREE.AnimationClip(clip.name, dur, newTracks));
      }

      // Restaura srcRoot intacto para que hero_trage funcione 100% perfeito quando selecionado!
      tmpMixer.stopAllAction();
      for (let i = 0; i < srcSaved.length; i++) {
        const s = srcSaved[i];
        s.b.position.copy(s.p);
        s.b.quaternion.copy(s.q);
        s.b.scale.copy(s.s);
      }
      srcRoot.position.copy(origRootPos);
      srcRoot.quaternion.copy(origRootQuat);
      srcRoot.scale.copy(origRootScale);
      srcRoot.updateMatrixWorld(true);

      return retargetedClips;
    }

    // Constrói tiras e fios soltos 3D de calça jeans rasgada ancorados DIRETAMENTE nos vértices reais da malha das pernas (ZERO flutuando!)
    buildJeanRipThreads(bodyFbx, warriorUniforms) {
      let bodyMesh = null;
      bodyFbx.traverse((n) => {
        if (n.isSkinnedMesh && !bodyMesh) bodyMesh = n;
      });
      if (!bodyMesh || !bodyMesh.skeleton || !bodyMesh.geometry) return;

      const geo = bodyMesh.geometry;
      const posAttr = geo.attributes.position;
      const normAttr = geo.attributes.normal;
      const skinIdx = geo.attributes.skinIndex;
      const skinWgt = geo.attributes.skinWeight;
      const bones = bodyMesh.skeleton.bones;
      if (!posAttr || !normAttr || !skinIdx || !skinWgt || !bones) return;

      // Textura realista de retalho/tira rasgada de jeans azul-índigo desgastado com fios brancos e poeira nas pontas!
      const tc = document.createElement('canvas');
      tc.width = 64; tc.height = 128;
      const tctx = tc.getContext('2d');
      tctx.clearRect(0, 0, 64, 128);
      const g = tctx.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0.0, '#2e4159');
      g.addColorStop(0.45, '#3b5068');
      g.addColorStop(0.80, '#786652');
      g.addColorStop(1.0, '#b08659');
      tctx.fillStyle = g;
      tctx.beginPath();
      tctx.moveTo(18, 0);
      tctx.lineTo(46, 0);
      tctx.lineTo(42, 46);
      tctx.lineTo(48, 86);
      tctx.lineTo(35, 124);
      tctx.lineTo(28, 94);
      tctx.lineTo(19, 122);
      tctx.lineTo(14, 72);
      tctx.lineTo(20, 34);
      tctx.closePath();
      tctx.fill();
      tctx.strokeStyle = 'rgba(232, 220, 200, 0.88)';
      tctx.lineWidth = 1.8;
      for (let i = 0; i < 14; i++) {
        const fy = 18 + i * 7.2;
        tctx.beginPath();
        tctx.moveTo(14 + Math.random() * 12, fy);
        tctx.lineTo(38 + Math.random() * 14, fy + (Math.random() - 0.5) * 4);
        tctx.stroke();
      }
      const ripTex = new THREE.CanvasTexture(tc);
      if ('encoding' in ripTex && THREE.sRGBEncoding) ripTex.encoding = THREE.sRGBEncoding;

      const ripMat = new THREE.MeshStandardMaterial({
        map: ripTex,
        alphaTest: 0.24,
        side: THREE.DoubleSide,
        roughness: 0.92,
        metalness: 0.02,
        envMapIntensity: 0.45,
      });
      ripMat.customProgramCacheKey = () => 'warrior_jean_rips_v48';
      ripMat.onBeforeCompile = (shader) => {
        shader.uniforms.uRipTime = warriorUniforms.uTimeW;
        shader.uniforms.uRipWind = warriorUniforms.uRipWind;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uRipTime;\nuniform float uRipWind;\nattribute float aRipPhase;')
          .replace('#include <begin_vertex>', [
            '#include <begin_vertex>',
            'float ripFlex = clamp(1.0 - uv.y, 0.0, 1.0);',
            'ripFlex = ripFlex * ripFlex;',
            'float ripWave1 = sin(uRipTime * (6.2 + uRipWind * 4.5) + aRipPhase + position.y * 22.0);',
            'float ripWave2 = cos(uRipTime * (11.5 + uRipWind * 6.0) + aRipPhase * 1.7);',
            'float ripAmp = (0.008 + 0.022 * uRipWind) * ripFlex;',
            'transformed.z += (ripWave1 * 0.72 + ripWave2 * 0.28) * ripAmp;',
            'transformed.x += (ripWave2 * 0.55 + 0.25 * uRipWind) * ripAmp;',
          ].join('\n'));
      };

      bodyFbx.updateMatrixWorld(true);
      const meshWorldM = bodyMesh.matrixWorld;
      const bodyInvM = bodyFbx.matrixWorld.clone().invert();
      const meshToNative = new THREE.Matrix4().multiplyMatrices(bodyInvM, meshWorldM);
      const normM = new THREE.Matrix3().getNormalMatrix(meshToNative);

      // Coleta vértices reais da superfície externa da calça (joelhos, coxas e barras rasgadas)
      const candidates = [];
      const vP = new THREE.Vector3();
      const vN = new THREE.Vector3();
      const legAllowed = new Set(['leftupleg', 'leftleg', 'rightupleg', 'rightleg']);
      for (let i = 0; i < posAttr.count; i += 3) {
        vP.fromBufferAttribute(posAttr, i).applyMatrix4(meshToNative);
        // Região dos rasgos da calça (entre barras Y=0.14 e meio da coxa Y=0.47)
        if (vP.y < 0.145 || vP.y > 0.465) continue;
        // Evita o vão interno entre as pernas para nunca ficar retalho atravessando entre uma perna e outra
        if (Math.abs(vP.z) < 0.055) continue;
        vN.fromBufferAttribute(normAttr, i).applyMatrix3(normM).normalize();
        // Prefere laterais, frente e trás externos das pernas (não apontando para dentro entre as pernas)
        const sideSign = vP.z < 0 ? -1 : 1;
        if (vN.z * sideSign < -0.35) continue;

        // Descobre o osso dominante deste vértice
        let bestW = -1, bestIdx = 0;
        const ws = [skinWgt.getX(i), skinWgt.getY(i), skinWgt.getZ(i), skinWgt.getW(i)];
        const is = [skinIdx.getX(i), skinIdx.getY(i), skinIdx.getZ(i), skinIdx.getW(i)];
        for (let k = 0; k < 4; k++) {
          if (ws[k] > bestW) { bestW = ws[k]; bestIdx = is[k]; }
        }
        const b = bones[bestIdx];
        if (!b) continue;
        const short = b.name.split(':').pop().replace(/^mixamorig[\d_:]*/i, '').toLowerCase();
        if (!legAllowed.has(short)) continue;
        candidates.push({ p: vP.clone(), n: vN.clone(), bone: b });
      }
      if (!candidates.length) return;

      let seed = 4242;
      const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

      // Seleciona 22 pontos bem espaçados direto na superfície real dos rasgos das pernas!
      const chosen = [];
      const minSpacingSq = 0.042 * 0.042;
      for (let tries = 0; tries < 800 && chosen.length < 22; tries++) {
        const c = candidates[Math.floor(rand() * candidates.length)];
        let tooClose = false;
        for (let j = 0; j < chosen.length; j++) {
          if (chosen[j].p.distanceToSquared(c.p) < minSpacingSq) { tooClose = true; break; }
        }
        if (!tooClose) chosen.push(c);
      }

      const bodyWorldM = bodyFbx.matrixWorld;
      const boneInvM = new THREE.Matrix4();
      const desiredW = new THREE.Matrix4();
      const localM = new THREE.Matrix4();
      const tmpPos = new THREE.Vector3();
      const tmpQuat = new THREE.Quaternion();
      const tmpScl = new THREE.Vector3();
      const upVec = new THREE.Vector3(0, 1, 0);
      const tRight = new THREE.Vector3();
      const tUp = new THREE.Vector3();
      const basisM = new THREE.Matrix4();

      for (let i = 0; i < chosen.length; i++) {
        const c = chosen[i];
        const isThread = (i % 3 === 0);
        const w = isThread ? (0.009 + rand() * 0.007) : (0.018 + rand() * 0.014);
        const h = isThread ? (0.036 + rand() * 0.026) : (0.044 + rand() * 0.032);
        const gStrip = new THREE.PlaneGeometry(w, h, 2, 5);
        gStrip.translate(0, -h * 0.5, 0);
        const phaseArr = new Float32Array(gStrip.attributes.position.count).fill(rand() * Math.PI * 2);
        gStrip.setAttribute('aRipPhase', new THREE.BufferAttribute(phaseArr, 1));

        const stripMesh = new THREE.Mesh(gStrip, ripMat);
        stripMesh.name = 'Warrior_Jean_Rip';
        stripMesh.castShadow = true;
        stripMesh.receiveShadow = true;
        stripMesh.frustumCulled = false;

        // Ancora a tira rente (+2mm) à superfície real do jeans, pendendo para baixo ao longo da perna!
        const anchorP = c.p.clone().addScaledVector(c.n, 0.0025);
        const outDir = c.n.clone().setY(0);
        if (outDir.lengthSq() < 1e-4) outDir.set(1, 0, 0);
        outDir.normalize();
        tRight.crossVectors(upVec, outDir).normalize();
        tUp.crossVectors(outDir, tRight).normalize();
        basisM.makeBasis(tRight, tUp, outDir);
        basisM.setPosition(anchorP);

        c.bone.updateMatrixWorld(true);
        boneInvM.copy(c.bone.matrixWorld).invert();
        desiredW.multiplyMatrices(bodyWorldM, basisM);
        localM.multiplyMatrices(boneInvM, desiredW);
        localM.decompose(tmpPos, tmpQuat, tmpScl);
        stripMesh.position.copy(tmpPos);
        stripMesh.quaternion.copy(tmpQuat);
        stripMesh.scale.copy(tmpScl);
        c.bone.add(stripMesh);
      }
    }

    // Monta o Guerreiro Original: encaixa cabeça exatamente no pescoço/mixamorigHead + PBR + rasgos 3D + retargeting 33 animações!
    assembleWarriorOriginal(bodyFbx, headFbx, refScene, refClips) {
      const warriorRoot = new THREE.Group();
      warriorRoot.name = 'WarriorOriginalRoot';

      const convertToPBR = (mat, isHead, isSkinned) => {
        if (!mat) return mat;
        if (mat.isMeshStandardMaterial) {
          if (isSkinned) mat.skinning = true;
          return mat;
        }
        const map = mat.map || null;
        if (map && 'encoding' in map && THREE.sRGBEncoding) map.encoding = THREE.sRGBEncoding;
        const std = new THREE.MeshStandardMaterial({
          name: isHead ? 'Warrior_Head_Mat' : 'Warrior_Body_Mat',
          color: new THREE.Color(0xffffff),
          map,
          normalMap: mat.normalMap || null,
          bumpMap: mat.bumpMap || map,
          bumpScale: isHead ? 0.016 : 0.028,
          roughness: 0.74,
          metalness: 0.03,
          side: THREE.DoubleSide,
          // CRÍTICO no Three.js r128: skinning: true OBRIGATÓRIO para o SkinnedMesh receber 100% das 33 animações do Traje!
          skinning: Boolean(isSkinned || (mat && mat.skinning)),
        });
        std.userData.isWarriorHead = Boolean(isHead);
        return std;
      };

      // 1) Corpo do Guerreiro: gira -90° Y (+X -> +Z, mesma frente do hero_trage!) e escala 1.62m até o topo do pescoço
      bodyFbx.rotation.set(0, -Math.PI / 2, 0);
      bodyFbx.scale.setScalar(1.62);
      bodyFbx.traverse((n) => {
        if (n.isMesh) {
          const isSk = Boolean(n.isSkinnedMesh);
          n.material = Array.isArray(n.material)
            ? n.material.map((m) => convertToPBR(m, false, isSk))
            : convertToPBR(n.material, false, isSk);
        }
      });
      warriorRoot.add(bodyFbx);
      warriorRoot.updateMatrixWorld(true);

      // 1B) Preserva 100% dos skinWeights e normais suaves originais do corpo (como leftshoulder/rightshoulder/neck/head
      //     não recebem tracks no retargeting, 100% do pescoço + clavícula + cabeça estática se movem como UM ÚNICO BLOCO RÍGIDO com Spine2!).
      //     Apenas afunila sutilmente a pontinha cortada superior (Y>0.968) para embutir dentro da cabeça sem atravessar o queixo.
      {
        let bMesh = null;
        bodyFbx.traverse((n) => { if (n.isSkinnedMesh && !bMesh) bMesh = n; });
        if (bMesh && bMesh.geometry && bMesh.geometry.attributes.position) {
          const pA = bMesh.geometry.attributes.position;
          const bInv = bodyFbx.matrixWorld.clone().invert();
          const m2n = new THREE.Matrix4().multiplyMatrices(bInv, bMesh.matrixWorld);
          bMesh.userData.bodyNormMat = m2n.clone();
          const n2m = m2n.clone().invert();
          const v = new THREE.Vector3();
          for (let i = 0; i < pA.count; i++) {
            v.fromBufferAttribute(pA, i).applyMatrix4(m2n);
            if (v.y > 0.968) {
              const t = THREE.MathUtils.clamp((v.y - 0.968) / 0.032, 0, 1);
              const shrink = 1.0 - t * 0.40;
              v.x = -0.012 + (v.x - (-0.012)) * shrink;
              v.z =  0.002 + (v.z -  0.002) * shrink;
              v.y = Math.min(v.y, 0.986);
              v.applyMatrix4(n2m);
              pA.setXYZ(i, v.x, v.y, v.z);
            }
          }
          pA.needsUpdate = true;
          // NAO chama computeVertexNormals() em geometria nao-indexada -> mantem 100% smooth shading original do corpo!
        }
      }

      // Centraliza pés em Y=0 e centro X/Z em (0, 0)
      const bodyBox = new THREE.Box3().setFromObject(bodyFbx);
      const bCx = 0.5 * (bodyBox.min.x + bodyBox.max.x);
      const bCz = 0.5 * (bodyBox.min.z + bodyBox.max.z);
      bodyFbx.position.set(-bCx, -bodyBox.min.y, -bCz);
      warriorRoot.updateMatrixWorld(true);

      // 2) Cabeça do Guerreiro: 100% ESTÁTICA sem rig próprio, soldada diretamente ao osso sólido do tronco superior (mixamorigSpine2)!
      headFbx.updateMatrixWorld(true);
      let headSrcMesh = null;
      headFbx.traverse((n) => {
        if (n.isMesh && !headSrcMesh) headSrcMesh = n;
      });
      let bodySpine2Bone = null;
      let bodyNeckBone = null;
      let bodyHeadBone = null;
      bodyFbx.traverse((n) => {
        if (n.isBone) {
          const s = n.name.split(':').pop().replace(/^mixamorig[\d_:]*/i, '').toLowerCase();
          if (s === 'spine2' || s === 'upperchest') bodySpine2Bone = n;
          else if (s === 'neck') bodyNeckBone = n;
          else if (s === 'head') bodyHeadBone = n;
        }
      });

      const attachBone = bodyNeckBone || bodySpine2Bone || bodyHeadBone;
      if (headSrcMesh && attachBone) {
        const bakedGeo = headSrcMesh.geometry.clone();
        bakedGeo.applyMatrix4(headSrcMesh.matrixWorld);
        // LIMPEZA CIRURGICA DA ABA TRASEIRA + AFUNILAMENTO SUAVE DA BORDA INFERIOR DA NUCA (encaixa invisível dentro do pescoço/trapézio!):
        const hpA = bakedGeo.attributes.position;
        if (hpA) {
          for (let i = 0; i < hpA.count; i++) {
            let hx = hpA.getX(i), hy = hpA.getY(i), hz = hpA.getZ(i);
            let changed = false;
            if (hy < 0.28 && hx < -0.13) {
              const lowT = THREE.MathUtils.clamp((0.28 - hy) / 0.22, 0, 1);
              const backT = THREE.MathUtils.clamp((-0.13 - hx) / 0.22, 0, 1);
              const pull = lowT * backT;
              hx = THREE.MathUtils.lerp(hx, -0.06, pull * 0.96);
              hy = THREE.MathUtils.lerp(hy,  0.18, pull * 0.65);
              hz = THREE.MathUtils.lerp(hz, -0.015, pull * 0.72);
              changed = true;
            }
            // Suaviza levemente a borda inferior da nuca para encaixar sem degrau sobre o pescoço/trapézio do corpo
            if (hy < 0.12) {
              const bT = THREE.MathUtils.clamp((0.12 - hy) / 0.16, 0, 1);
              const flare = 1.0 + bT * 0.04;
              hx = -0.01 + (hx - (-0.01)) * flare;
              hz = -0.01 + (hz - (-0.01)) * flare;
              changed = true;
            }
            if (changed) hpA.setXYZ(i, hx, hy, hz);
          }
          hpA.needsUpdate = true;
          bakedGeo.computeVertexNormals();
        }
        bakedGeo.computeBoundingBox();
        bakedGeo.computeBoundingSphere();

        const rawHeadMat = Array.isArray(headSrcMesh.material) ? headSrcMesh.material[0] : headSrcMesh.material;
        const headStdMat = convertToPBR(rawHeadMat, true, false);
        headStdMat.userData.headMinY = bakedGeo.boundingBox ? bakedGeo.boundingBox.min.y : 0.0;
        headStdMat.transparent = true;
        headStdMat.depthWrite = true;
        const staticHeadMesh = new THREE.Mesh(bakedGeo, headStdMat);
        staticHeadMesh.name = 'Warrior_Head_Static';
        staticHeadMesh.castShadow = true; // projeta auto-sombreamento realista do queixo/cabeça no pescoço e ombros!
        staticHeadMesh.receiveShadow = true;
        staticHeadMesh.renderOrder = 2;
        staticHeadMesh.frustumCulled = false;

        // Encaixe anatômico CIRÚRGICO em espaço nativo de bodyFbx (cabeça um pouquinho mais alta para pescoço firme e proporção heróica!):
        const headInBody = new THREE.Matrix4().compose(
          new THREE.Vector3(0.008, 0.943, 0.003),
          new THREE.Quaternion(),
          new THREE.Vector3(0.190, 0.190, 0.190)
        );
        const desiredHeadWorld = new THREE.Matrix4().multiplyMatrices(bodyFbx.matrixWorld, headInBody);
        attachBone.updateMatrixWorld(true);
        const invAttachWorld = attachBone.matrixWorld.clone().invert();
        const localHeadM = new THREE.Matrix4().multiplyMatrices(invAttachWorld, desiredHeadWorld);
        localHeadM.decompose(staticHeadMesh.position, staticHeadMesh.quaternion, staticHeadMesh.scale);
        attachBone.add(staticHeadMesh);
        warriorRoot.updateMatrixWorld(true);
      }

      // 3) Uniforms compartilhados do Guerreiro (suor + vento nos rasgos + sujeira + raiva + dano/cicatrização orgânica!)
      if (!this.warriorUniforms) {
        this.warriorUniforms = {
          uTimeW: { value: 0 },
          uRipWind: { value: 1.0 },
          uBodyGrime: { value: 0.52 },
          uSweatAmt: { value: 0.0 },
          uRageAmt: { value: 1.0 },
          uDamageLevel: { value: 0.0 },
          uRegenActive: { value: 0.0 },
        };
      }

      // 4) Tiras e fios 3D animados dos rasgos da calça jeans!
      this.buildJeanRipThreads(bodyFbx, this.warriorUniforms);

      // 5) Retargeting exato de todas as 33 animações do herói (T-pose -> A-pose)
      const retargetedClips = this.retargetClipsWorldSpace(refScene, refClips, warriorRoot);
      return { scene: warriorRoot, clips: retargetedClips, warriorUniforms: this.warriorUniforms };
    }

    // Monta o Novo Guerreiro Ferido (corpo + cabeça GLB): encaixe anatômico no pescoço, pele realista igual ao Original,
    // feridas vermelho mais escuro, expressão facial de raiva animada e suporte ao vapor da boca + 33 animações!
    assembleWarriorScarred(bodyGltf, headGltf, refScene, refClips) {
      const warriorRoot = new THREE.Group();
      warriorRoot.name = 'WarriorScarredRoot';

      const bodyScene = bodyGltf.scene || bodyGltf;
      const headScene = headGltf.scene || headGltf;

      const convertToPBR = (mat, isHead, isSkinned) => {
        if (!mat) return mat;
        const map = mat.map || null;
        if (map && 'encoding' in map && THREE.sRGBEncoding) map.encoding = THREE.sRGBEncoding;
        const std = new THREE.MeshStandardMaterial({
          name: isHead ? 'Warrior_Scarred_Head_Mat' : 'Warrior_Scarred_Body_Mat',
          color: new THREE.Color(0xffffff),
          map,
          normalMap: mat.normalMap || null,
          bumpMap: mat.bumpMap || map,
          bumpScale: isHead ? 0.022 : 0.032,
          roughness: 0.72,
          metalness: 0.02,
          side: THREE.DoubleSide,
          // CRÍTICO: usar SOMENTE isSkinned! A cabeça estática (new THREE.Mesh) NÃO tem skeleton — herdar mat.skinning=true zerava as normais deixando a cabeça preta!
          skinning: Boolean(isSkinned),
        });
        std.userData.isWarriorHead = Boolean(isHead);
        std.userData.isWarriorScarred = true;
        return std;
      };

      // 1) Corpo: gira -90° Y (+X -> +Z, mesma frente do herói) e escala 1.88 (max.y=0.861 -> 1.62m até o topo do pescoço!)
      bodyScene.rotation.set(0, -Math.PI / 2, 0);
      bodyScene.scale.setScalar(1.88);
      bodyScene.traverse((n) => {
        if (n.isMesh) {
          const isSk = Boolean(n.isSkinnedMesh);
          n.material = Array.isArray(n.material)
            ? n.material.map((m) => convertToPBR(m, false, isSk))
            : convertToPBR(n.material, false, isSk);
        }
      });
      warriorRoot.add(bodyScene);
      warriorRoot.updateMatrixWorld(true);

      // Afunila suavemente apenas a borda superior cortada do pescoço do corpo (y > 0.835) para encaixar invisível dentro da cabeça!
      {
        let bMesh = null;
        bodyScene.traverse((n) => { if (n.isSkinnedMesh && !bMesh) bMesh = n; });
        if (bMesh && bMesh.geometry && bMesh.geometry.attributes.position) {
          const pA = bMesh.geometry.attributes.position;
          const bInv = bodyScene.matrixWorld.clone().invert();
          const m2n = new THREE.Matrix4().multiplyMatrices(bInv, bMesh.matrixWorld);
          bMesh.userData.bodyNormMat = m2n.clone();
          const n2m = m2n.clone().invert();
          const v = new THREE.Vector3();
          for (let i = 0; i < pA.count; i++) {
            v.fromBufferAttribute(pA, i).applyMatrix4(m2n);
            if (v.y > 0.832) {
              const t = THREE.MathUtils.clamp((v.y - 0.832) / 0.030, 0, 1);
              const shrink = 1.0 - t * 0.28;
              v.x = 0.002 + (v.x - 0.002) * shrink;
              v.z = -0.002 + (v.z - (-0.002)) * shrink;
              v.applyMatrix4(n2m);
              pA.setXYZ(i, v.x, v.y, v.z);
            }
          }
          pA.needsUpdate = true;
        }
      }

      // Centraliza pés em Y = 0 e centro X/Z em (0, 0)
      const bodyBox = new THREE.Box3().setFromObject(bodyScene);
      const bCx = 0.5 * (bodyBox.min.x + bodyBox.max.x);
      const bCz = 0.5 * (bodyBox.min.z + bodyBox.max.z);
      bodyScene.position.set(-bCx, -bodyBox.min.y, -bCz);
      warriorRoot.updateMatrixWorld(true);

      // 2) Cabeça estática soldada diretamente no osso Neck/Spine2 do corpo (sem rig próprio -> 0 tremor!)
      headScene.updateMatrixWorld(true);
      let headSrcMesh = null;
      headScene.traverse((n) => {
        if (n.isMesh && !headSrcMesh) headSrcMesh = n;
      });
      let bodySpine2Bone = null;
      let bodyNeckBone = null;
      let bodyHeadBone = null;
      bodyScene.traverse((n) => {
        if (n.isBone) {
          const s = n.name.split(':').pop().replace(/^mixamorig[\d_:]*/i, '').toLowerCase();
          if (s === 'spine2' || s === 'upperchest') bodySpine2Bone = n;
          else if (s === 'neck') bodyNeckBone = n;
          else if (s === 'head') bodyHeadBone = n;
        }
      });

      const attachBone = bodyNeckBone || bodySpine2Bone || bodyHeadBone;
      let staticHeadMesh = null;
      if (headSrcMesh && attachBone) {
        // CRÍTICO: Desintercala POSITION e UV para Float32Array limpo antes de editar e chamar computeVertexNormals()!
        // O GLB otimizado usa InterleavedBufferAttribute com NORMAL em Int8Array (5120) — chamar computeVertexNormals()
        // diretamente sobre o Int8Array zerava todas as normais para (0,0,0), deixando a cabeça 100% preta!
        const srcGeo = headSrcMesh.geometry;
        const srcPos = srcGeo.attributes.position;
        const srcUv = srcGeo.attributes.uv;
        const bakedGeo = new THREE.BufferGeometry();
        const posArr = new Float32Array(srcPos.count * 3);
        for (let i = 0; i < srcPos.count; i++) {
          posArr[i * 3]     = srcPos.getX(i);
          posArr[i * 3 + 1] = srcPos.getY(i);
          posArr[i * 3 + 2] = srcPos.getZ(i);
        }
        bakedGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
        if (srcUv) {
          const uvArr = new Float32Array(srcUv.count * 2);
          for (let i = 0; i < srcUv.count; i++) {
            uvArr[i * 2]     = srcUv.getX(i);
            uvArr[i * 2 + 1] = srcUv.getY(i);
          }
          bakedGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
        }
        if (srcGeo.index) {
          const idxArr = srcGeo.index.array;
          const idxCopy = new (idxArr.constructor)(idxArr.length);
          idxCopy.set(idxArr);
          bakedGeo.setIndex(new THREE.BufferAttribute(idxCopy, 1));
        }
        bakedGeo.applyMatrix4(headSrcMesh.matrixWorld);
        // LIMPEZA CIRÚRGICA DA ABA TRASEIRA DA NUCA + ENCAIXE ANATÔMICO NO TRAPÉZIO (igual à imagem de referência!):
        // Remove completamente o bico/colarinho triangular atrás da orelha/nuca (hy<0.50, hx<-0.04) para a nuca descer limpa no trapézio!
        const hpA = bakedGeo.attributes.position;
        if (hpA) {
          for (let i = 0; i < hpA.count; i++) {
            let hx = hpA.getX(i), hy = hpA.getY(i), hz = hpA.getZ(i);
            let changed = false;
            if (hy < 0.50 && hx < -0.04) {
              const lowT = THREE.MathUtils.clamp((0.50 - hy) / 0.34, 0, 1);
              const backT = THREE.MathUtils.clamp((-0.04 - hx) / 0.24, 0, 1);
              const pull = lowT * backT;
              hx = THREE.MathUtils.lerp(hx, -0.055, pull * 0.96);
              hy = THREE.MathUtils.lerp(hy,  0.22, pull * 0.25);
              hz = THREE.MathUtils.lerp(hz,  0.00, pull * 0.48);
              changed = true;
            }
            if (hy < 0.18) {
              const bT = THREE.MathUtils.clamp((0.18 - hy) / 0.18, 0, 1);
              hx = THREE.MathUtils.lerp(hx, 0.030, bT * 0.62);
              hz = THREE.MathUtils.lerp(hz, 0.000, bT * 0.44);
              changed = true;
            }
            if (changed) hpA.setXYZ(i, hx, hy, hz);
          }
          hpA.needsUpdate = true;
        }
        bakedGeo.computeVertexNormals();
        bakedGeo.computeBoundingBox();
        bakedGeo.computeBoundingSphere();

        const rawHeadMat = Array.isArray(headSrcMesh.material) ? headSrcMesh.material[0] : headSrcMesh.material;
        const headStdMat = convertToPBR(rawHeadMat, true, false);
        headStdMat.userData.headMinY = bakedGeo.boundingBox ? bakedGeo.boundingBox.min.y : 0.0;
        headStdMat.transparent = true;
        headStdMat.depthWrite = true;
        staticHeadMesh = new THREE.Mesh(bakedGeo, headStdMat);
        staticHeadMesh.name = 'Warrior_Scarred_Head_Static';
        staticHeadMesh.castShadow = true;
        staticHeadMesh.receiveShadow = true;
        staticHeadMesh.renderOrder = 2;
        staticHeadMesh.frustumCulled = false;

        // Encaixe anatômico MAIS PARA FRENTE (+X=0.034) e encaixado entre os trapézios (Y=0.792) exatamente como na referência!
        const qTilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.048);
        const headInBody = new THREE.Matrix4().compose(
          new THREE.Vector3(0.034, 0.792, 0.002),
          qTilt,
          new THREE.Vector3(0.166, 0.166, 0.166)
        );
        const desiredHeadWorld = new THREE.Matrix4().multiplyMatrices(bodyScene.matrixWorld, headInBody);
        attachBone.updateMatrixWorld(true);
        const invAttachWorld = attachBone.matrixWorld.clone().invert();
        const localHeadM = new THREE.Matrix4().multiplyMatrices(invAttachWorld, desiredHeadWorld);
        localHeadM.decompose(staticHeadMesh.position, staticHeadMesh.quaternion, staticHeadMesh.scale);
        attachBone.add(staticHeadMesh);
        warriorRoot.updateMatrixWorld(true);
      }

      if (!this.warriorUniforms) {
        this.warriorUniforms = {
          uTimeW: { value: 0 },
          uRipWind: { value: 1.0 },
          uBodyGrime: { value: 0.52 },
          uSweatAmt: { value: 0.0 },
          uRageAmt: { value: 1.0 },
        };
      }

      const retargetedClips = this.retargetClipsWorldSpace(refScene, refClips, warriorRoot);
      return { scene: warriorRoot, clips: retargetedClips, warriorUniforms: this.warriorUniforms, scarredHeadMesh: staticHeadMesh };
    }

    loadCharacter(charId, isInitial = false) {
      const entry = CHARACTER_CATALOG[charId];
      if (!entry) return;
      this.currentCharId = charId;
      if (charId === 'hero_original' || charId === 'hero_scarred') this.lastHumanCharId = charId;

      document.querySelectorAll('.char-card').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.char === charId);
      });
      if (this.hudChar) this.hudChar.textContent = entry.name;

      if (this.charCache.has(charId)) {
        this.mountCharacterData(this.charCache.get(charId));
        return;
      }

      const finishInitialLoading = () => {
        if (!isInitial) return;
        this._initialHeroReady = true;
        this._syncHeroSceneParent(this.menuMode ? this.menuScene : this.scene);
        if (this.menuMode && this.heroRoot) {
          this.heroRoot.position.set(0, 0, 0);
          this.heroRoot.rotation.set(0, Math.PI, 0);
        }
        if (this._syncMenuReadout) this._syncMenuReadout();
      };

      if (entry.isWarriorScarred) {
        if (isInitial) {
          this.setLoading(22, 'Carregando Guerreiro Ferido (Corpo + Cabeça + 33 Animações)...');
        } else if (this.hudChar) {
          this.hudChar.textContent = `${entry.name} (montando rig...)`;
        }
        const loadGltfAsync = (url) => new Promise((resolve, reject) => {
          this.gltfLoader.load(url, resolve, undefined, reject);
        });
        Promise.all([
          loadGltfAsync(`${entry.bodyFile}?v=70`),
          loadGltfAsync(`${entry.headFile}?v=70`),
          this.ensureReferenceRig(),
        ]).then(([bodyGltf, headGltf, refRig]) => {
          if (isInitial) this.setLoading(76, 'Encaixando cabeça, expressão de raiva, pele realista e 33 animações...');
          const assembled = this.assembleWarriorScarred(bodyGltf, headGltf, refRig.scene, refRig.clips);
          const data = this.prepareModel(assembled.scene, assembled.clips, {
            isWarriorOriginal: true,
            isWarriorScarred: true,
            scarredHeadMesh: assembled.scarredHeadMesh,
          });
          this.charCache.set(charId, data);
          if (this.currentCharId === charId) {
            this.mountCharacterData(data);
            if (this.hudChar) this.hudChar.textContent = entry.name;
          }
          finishInitialLoading();
        }).catch((err) => {
          console.error('Erro ao carregar Guerreiro Ferido:', err);
          if (this.hudChar) this.hudChar.textContent = `Erro: ${entry.name}`;
          if (isInitial) this.loadCharacter('hero_original', true);
        });
        return;
      }

      if (entry.isWarriorOriginal) {
        if (isInitial) {
          this.setLoading(22, 'Carregando Guerreiro Original (Corpo + Cabeça + 33 Animações)...');
        } else if (this.hudChar) {
          this.hudChar.textContent = `${entry.name} (montando rig...)`;
        }
        const loadFbxAsync = (url) => new Promise((resolve, reject) => {
          this.fbxLoader.load(url, resolve, undefined, reject);
        });
        Promise.all([
          loadFbxAsync(`${entry.bodyFile}?v=46`),
          loadFbxAsync(`${entry.headFile}?v=46`),
          this.ensureReferenceRig(),
        ]).then(([bodyFbx, headFbx, refRig]) => {
          if (isInitial) this.setLoading(76, 'Encaixando cabeça, retargeting 33 animações e shaders PBR...');
          const assembled = this.assembleWarriorOriginal(bodyFbx, headFbx, refRig.scene, refRig.clips);
          const data = this.prepareModel(assembled.scene, assembled.clips, { isWarriorOriginal: true });
          this.charCache.set(charId, data);
          if (this.currentCharId === charId) {
            this.mountCharacterData(data);
            if (this.hudChar) this.hudChar.textContent = entry.name;
          }
          finishInitialLoading();
        }).catch((err) => {
          console.error('Erro ao carregar Guerreiro Original:', err);
          if (this.hudChar) this.hudChar.textContent = `Erro: ${entry.name}`;
          // Fallback automático para Herói com Traje caso algo falhe
          if (isInitial) this.loadCharacter('hero_trage', true);
        });
        return;
      }

      if (entry.isPeacock) {
        if (this.hudChar) this.hudChar.textContent = `${entry.name} (carregando 34 animações...)`;
        Promise.all([
          new Promise((res, rej) => this.gltfLoader.load(`${entry.file}?v=104`, res, undefined, rej)),
          fetch(`${entry.animsFile}?v=104`).then((r) => r.json()),
        ]).then(([gltf, animsJson]) => {
          const clips = this.buildPeacockClips(animsJson);
          const data = this.prepareModel(gltf.scene, clips, { isWarriorOriginal: false, isPeacock: true });
          this.charCache.set(charId, data);
          if (this.currentCharId === charId) {
            this.mountCharacterData(data);
            if (this.hudChar) this.hudChar.textContent = entry.name;
            this.showActionToast('Peacock pronto! LMB/1: Combo Leve • Q/2: Pesado • RMB/3: Magia • 4: Vitória • 5: Provocar');
          }
          finishInitialLoading();
        }).catch((err) => {
          console.error('Erro ao carregar Peacock:', err);
          if (this.hudChar) this.hudChar.textContent = `Erro: ${entry.name}`;
        });
        return;
      }

      if (isInitial) {
        this.setLoading(30, `Carregando ${entry.name} + Física da Capa & 33 Animações...`);
      } else if (this.hudChar) {
        this.hudChar.textContent = `${entry.name} (carregando...)`;
      }

      this.gltfLoader.load(
        `${entry.file}?v=28`,
        (gltf) => {
          const data = this.prepareModel(gltf.scene, gltf.animations, { isWarriorOriginal: false });
          this.charCache.set(charId, data);
          if (charId === 'hero_trage' && gltf.animations.length > 0) {
            this.referenceScene = gltf.scene;
            this.referenceClips = gltf.animations;
          }
          if (this.currentCharId === charId) {
            this.mountCharacterData(data);
            if (this.hudChar) this.hudChar.textContent = entry.name;
          }
          finishInitialLoading();
        },
        (xhr) => {
          if (isInitial && xhr.total > 0) {
            const pct = 30 + Math.round((xhr.loaded / xhr.total) * 65);
            this.setLoading(pct, `Carregando ${entry.name} (${pct}%)...`);
          }
        },
        (err) => {
          console.error('Erro ao carregar personagem:', charId, err);
          if (this.hudChar) this.hudChar.textContent = `Erro: ${entry.name}`;
          if (isInitial) setTimeout(() => this.hideLoading(), 1200);
        }
      );
    }

    // Constrói os 34 AnimationClips reais do Peacock (combate + locomoção + expressões) com aliases padrão do motor!
    buildPeacockClips(animsJson) {
      const byName = {};
      const allClips = [];
      for (const [name, info] of Object.entries(animsJson || {})) {
        const tracks = [];
        for (const [bn, vals] of Object.entries(info.pos || {})) {
          tracks.push(new THREE.VectorKeyframeTrack(bn + '.position', info.times, vals));
        }
        for (const [bn, vals] of Object.entries(info.quat || {})) {
          tracks.push(new THREE.QuaternionKeyframeTrack(bn + '.quaternion', info.times, vals));
        }
        const clip = new THREE.AnimationClip(name, info.duration, tracks);
        byName[name] = clip;
        allClips.push(clip);
      }
      const addAlias = (alias, srcName) => {
        const src = byName[srcName];
        if (!src) return;
        const cl = src.clone();
        cl.name = alias;
        allClips.push(cl);
      };
      addAlias('Idle', 'stance');
      addAlias('Walk_Fwd', 'walk_loop');
      addAlias('Walk_Bwd', 'walk_loop');
      addAlias('Walk_Left', 'walk_loop');
      addAlias('Walk_Right', 'walk_loop');
      addAlias('Run_Fwd', 'walk_loop');
      addAlias('Run_Bwd', 'walk_loop');
      addAlias('Run_Left', 'walk_loop');
      addAlias('Run_Right', 'walk_loop');
      addAlias('Sprint_Fwd', 'walk_loop');
      addAlias('Jump', 'drop_in');
      addAlias('Jump_Run', 'drop_in');
      addAlias('Jump_Bwd', 'drop_in');
      addAlias('Fall', 'drop_in');
      addAlias('Land', 'trans_1');
      addAlias('Hero_Land', 'trans_1');
      addAlias('Flight_Idle', 'idle_loop');
      addAlias('Flight_Hover', 'idle_loop2');
      addAlias('Flight_Fast', 'idle_loop');
      addAlias('Flight_CurveL', 'small_left');
      addAlias('Flight_CurveR', 'small_right');
      addAlias('Flight_DodgeL', 'small_left');
      addAlias('Flight_DodgeR', 'small_right');
      return allClips;
    }

    // Sistema completo de COMBATE do Peacock (respeita 100% a duração e fluidez real de CADA animação sem cortar nem acelerar!)
    triggerPeacockAttack(tier, exactClip) {
      if (this.currentCharId !== 'hero_peacock' || !this.actions) return false;
      if (this.horseSystem && this.horseSystem.isMounted) return false;
      if (this.dragonSystem && this.dragonSystem.isMounted) return false;

      // Protege contra spam acelerado cortando o início do golpe: só encadeia após 42% da animação atual (ou se for golpe específico)!
      if (!exactClip && this.peacockAttackTimer > 0 && this.peacockAttackTotal > 0) {
        const doneFrac = 1.0 - (this.peacockAttackTimer / this.peacockAttackTotal);
        if (doneFrac < 0.42) return false;
      }

      const lightSeq = ['small_center', 'small_left', 'small_right', 'small_down', 'small_down2'];
      const heavySeq = ['big_center_2', 'big_left_2', 'big_down_2'];
      const magicSeq = ['magic_end', 'react_special'];
      const emoteSeq = ['talk_a', 'talk_b', 'dizzy', 'idle_loop2', 'death_universal'];

      let clipName = exactClip || 'small_center';
      let tScale = 1.0; // velocidade 100% fiel ao clipe original (sem acelerar artificialmente!)
      let lunge = 1.6;
      let ringCol = 0x38bdf8;
      let ringRad = 3.0;
      let shake = 0.18;

      if (!exactClip) {
        if (tier === 'light') {
          clipName = lightSeq[(this.peacockLightIdx || 0) % lightSeq.length];
          this.peacockLightIdx = (this.peacockLightIdx || 0) + 1;
        } else if (tier === 'heavy') {
          clipName = heavySeq[(this.peacockHeavyIdx || 0) % heavySeq.length];
          this.peacockHeavyIdx = (this.peacockHeavyIdx || 0) + 1;
          lunge = 2.8;
          ringCol = 0xf59e0b;
          ringRad = 5.0;
          shake = 0.48;
        } else if (tier === 'magic') {
          clipName = magicSeq[(this.peacockMagicIdx || 0) % magicSeq.length];
          this.peacockMagicIdx = (this.peacockMagicIdx || 0) + 1;
          lunge = 0.8;
          ringCol = 0xc026d3;
          ringRad = 6.8;
          shake = 0.58;
        } else if (tier === 'victory') {
          clipName = 'victory';
          lunge = 0;
          shake = 0.05;
        } else {
          clipName = emoteSeq[(this.peacockEmoteIdx || 0) % emoteSeq.length];
          this.peacockEmoteIdx = (this.peacockEmoteIdx || 0) + 1;
          lunge = 0;
          shake = 0.04;
        }
      } else {
        lunge = /^(big_|small_)/.test(exactClip) ? 1.8 : 0;
        shake = /^big_|magic/.test(exactClip) ? 0.42 : 0.12;
      }

      const act = this.actions[clipName];
      if (!act) return false;
      const dur = (act.getClip().duration || 1.5) / tScale;
      // RESPEITA A DURAÇÃO COMPLETA REAL DA ANIMAÇÃO (zero corte precoce!)
      this.peacockAttackTotal = dur;
      this.peacockAttackTimer = dur * 0.96;
      this.playAnim(clipName, 0.12, THREE.LoopOnce, tScale);
      if (lunge > 0 && !this.isFlying) {
        const fx = Math.sin(this.heroYaw), fz = Math.cos(this.heroYaw);
        this.vel.x = fx * lunge;
        this.vel.z = fz * lunge;
      }
      if (shake > 0.1) this.shakeTrauma = Math.max(this.shakeTrauma, shake);
      if (lunge > 0 && this.flightFX && this.flightFX.spawnRing) {
        this.flightFX.spawnRing(new THREE.Vector3(this.pos.x, this.pos.y + 0.35, this.pos.z), null, ringCol, 0.4, ringRad, 0.42, 0.65);
      }
      if (this.laserFX && this.laserFX.playFootstep && tier === 'light') this.laserFX.playFootstep(0.85);
      if (this.laserFX && this.laserFX.playHeavyLanding && (tier === 'heavy' || tier === 'magic')) this.laserFX.playHeavyLanding(0.68);
      if (this.hudAnim) this.hudAnim.textContent = clipName.toUpperCase();
      return true;
    }

    prepareModel(sceneObj, clips, opts = {}) {
      const isWarrior = Boolean(opts && opts.isWarriorOriginal);
      const isScarred = Boolean(opts && opts.isWarriorScarred);
      const scarredHeadMesh = (opts && opts.scarredHeadMesh) || null;
      const originalColors = new Map();
      const capeSkinnedList = [];
      let headBone = null;
      let neckBone = null;
      let spine1Bone = null;
      let spine2Bone = null;
      let hipsBone = null;
      let leftUpLegBone = null;
      let rightUpLegBone = null;
      let leftLegBone = null;
      let rightLegBone = null;
      let leftArmBone = null;
      let rightArmBone = null;
      let leftForeArmBone = null;
      let rightForeArmBone = null;
      let leftHandBone = null;
      let rightHandBone = null;
      let leftPalmRefBone = null;
      let rightPalmRefBone = null;
      let leftIndex1Bone = null;
      let leftMiddle1Bone = null;
      let leftPinky1Bone = null;
      let rightIndex1Bone = null;
      let rightMiddle1Bone = null;
      let rightPinky1Bone = null;
      let leftFootBone = null;
      let rightFootBone = null;
      let leftToeBone = null;
      let rightToeBone = null;
      const fingerBones = [];

      let eyeGlowMat = null;

      sceneObj.traverse((node) => {
        if (node.isBone) {
          // Three.js GLTFLoader sanitiza ':' -> 'mixamorig:Head' vira 'mixamorigHead'!
          const short = node.name.split(':').pop().replace(/^(mixamorig[\d_:]*|b_MF_)/i, '').toLowerCase();
          if (short === 'head') headBone = node;
          else if (short === 'neck') neckBone = node;
          else if (short === 'spine1' || short === 'spine_01' || short === 'spine_02' || short === 'chest') spine1Bone = node;
          else if (short === 'spine2' || short === 'spine_03' || short === 'upperchest') spine2Bone = node;
          else if (short === 'hips' || short === 'pelvis') hipsBone = node;
          else if (short === 'leftupleg' || short === 'thigh_l') leftUpLegBone = node;
          else if (short === 'rightupleg' || short === 'thigh_r') rightUpLegBone = node;
          else if (short === 'leftleg' || short === 'calf_l') leftLegBone = node;
          else if (short === 'rightleg' || short === 'calf_r') rightLegBone = node;
          else if (short === 'leftarm' || short === 'upperarm_l') leftArmBone = node;
          else if (short === 'rightarm' || short === 'upperarm_r') rightArmBone = node;
          else if (short === 'leftforearm' || short === 'forearm_l') leftForeArmBone = node;
          else if (short === 'rightforearm' || short === 'forearm_r') rightForeArmBone = node;
          else if (short === 'lefthand' || short === 'hand_l') leftHandBone = node;
          else if (short === 'righthand' || short === 'hand_r') rightHandBone = node;
          else if (short === 'leftfoot' || short === 'foot_l') leftFootBone = node;
          else if (short === 'rightfoot' || short === 'foot_r') rightFootBone = node;
          else if (short === 'lefttoebase' || short === 'lefttoe' || short === 'ball_l' || short === 'toe_l') leftToeBone = node;
          else if (short === 'righttoebase' || short === 'righttoe' || short === 'ball_r' || short === 'toe_r') rightToeBone = node;
          else if (/(thumb|index|middle|ring|pinky)[123]$/.test(short)) {
            const side = short.startsWith('left') ? -1 : 1;
            const isThumb = short.includes('thumb');
            const seg = parseInt(short.slice(-1), 10) || 1;
            if (short === 'lefthandindex1') leftIndex1Bone = node;
            if (short === 'lefthandmiddle1') leftMiddle1Bone = node;
            if (short === 'lefthandpinky1') leftPinky1Bone = node;
            if (short === 'righthandindex1') rightIndex1Bone = node;
            if (short === 'righthandmiddle1') rightMiddle1Bone = node;
            if (short === 'righthandpinky1') rightPinky1Bone = node;
            if (short === 'lefthandring1' || (!leftPalmRefBone && short === 'lefthandmiddle1')) leftPalmRefBone = node;
            if (short === 'righthandring1' || (!rightPalmRefBone && short === 'righthandmiddle1')) rightPalmRefBone = node;
            fingerBones.push({ bone: node, side, isThumb, seg });
          }
        }
        if (node.isMesh) {
          node.castShadow = true;
          node.receiveShadow = true;
          node.frustumCulled = false;
          if (node.name === 'Warrior_Jean_Rip') return;
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          mats.forEach((m) => {
            if (m) {
              m.side = THREE.DoubleSide;
              m.vertexColors = false;
              const isInnerHood = (m.name || '').includes('Hero_Hood_Interior');
              const isWhiteEyes = (m.name || '').includes('Hero_White_Eyes');
              if (isWhiteEyes) {
                m.color.setHex(0xf4f8ff);
                m.emissive = new THREE.Color(0xeef6ff);
                m.emissiveIntensity = 2.4;
                m.roughness = 0.12;
                m.metalness = 0.0;
                m.toneMapped = false;
                eyeGlowMat = m;
                node.visible = false;
              } else if (isInnerHood) {
                m.color.setHex(0x000000);
                if (m.emissive) m.emissive.setHex(0x000000);
                m.envMapIntensity = 0.0;
                m.customProgramCacheKey = () => 'hero_inner_hood_v145';
                m.onBeforeCompile = (shader) => {
                  shader.fragmentShader = shader.fragmentShader.replace(
                    '#include <dithering_fragment>',
                    'gl_FragColor = vec4(0.0, 0.0, 0.0, gl_FragColor.a);\n#include <dithering_fragment>'
                  );
                };
                m.roughness = 1.0;
                m.metalness = 0.0;
              } else if (isWarrior) {
                // SHADER PBR AAA DO GUERREIRO ORIGINAL:
                // - Sombreamento muscular realista + Subsurface Scattering quente na pele
                // - Camada de Suor brilhante animada escorrendo pela pele (roughness 0.18..0.32 + brilho solar)
                // - Ondulação orgânica nos rasgos da calça jeans
                // - Poeira & sujeira de areia sujando o corpo inteiro (pés, pernas, calça, braços, tronco e rosto!)
                const isHeadMesh = Boolean(m.userData && m.userData.isWarriorHead) || node.name === 'Warrior_Head_Static' || node.name === 'Warrior_Scarred_Head_Static';
                const isScarredMat = isScarred || Boolean(m.userData && m.userData.isWarriorScarred);
                node.renderOrder = isHeadMesh ? 2 : 0;
                if (isHeadMesh) {
                  m.transparent = true;
                  m.depthWrite = true;
                }
                const headMinYVal = (m.userData && m.userData.headMinY !== undefined) ? m.userData.headMinY : 0.0;
                m.envMapIntensity = isScarredMat ? 0.46 : 0.54;
                if (!this.heroSunUniforms) {
                  this.heroSunUniforms = {
                    uHeroSunDir: { value: DESERT_SUN_DIR },
                    uHeroSunAmt: { value: 1.0 },
                    uDustAmt: { value: 0.25 },
                    uDustBaseY: { value: 0.0 },
                  };
                }
                if (!this.warriorUniforms) {
                  this.warriorUniforms = {
                    uTimeW: { value: 0 },
                    uRipWind: { value: 1.0 },
                    uBodyGrime: { value: 0.52 },
                    uSweatAmt: { value: 0.0 },
                    uRageAmt: { value: 1.0 },
                    uDamageLevel: { value: 0.0 },
                    uRegenActive: { value: 0.0 },
                  };
                }
                if (!this.warriorUniforms.uRageAmt) this.warriorUniforms.uRageAmt = { value: 1.0 };
                if (!this.warriorUniforms.uDamageLevel) this.warriorUniforms.uDamageLevel = { value: 0.0 };
                if (!this.warriorUniforms.uRegenActive) this.warriorUniforms.uRegenActive = { value: 0.0 };
                const hsu = this.heroSunUniforms;
                const wu = this.warriorUniforms;
                const smu = this.suitMorphUniforms;
                if (!this.backBrandTex) {
                  const tl = new THREE.TextureLoader();
                  this.backBrandTex = tl.load('textures/back_scar_brand.png?v=64');
                  this.backBrandTex.wrapS = THREE.ClampToEdgeWrapping;
                  this.backBrandTex.wrapT = THREE.ClampToEdgeWrapping;
                  this.backBrandTex.anisotropy = 8;
                  if ('encoding' in this.backBrandTex && THREE.sRGBEncoding) this.backBrandTex.encoding = THREE.sRGBEncoding;
                }
                const backBrandTex = this.backBrandTex;
                const bodyNormMat = (node.userData && node.userData.bodyNormMat) ? node.userData.bodyNormMat : new THREE.Matrix4();
                m.customProgramCacheKey = () => 'hero_warrior_unified_v144';
                m.onBeforeCompile = (shader) => {
                  shader.uniforms.uHeroSunDir = hsu.uHeroSunDir;
                  shader.uniforms.uHeroSunAmt = hsu.uHeroSunAmt;
                  shader.uniforms.uDustAmt = hsu.uDustAmt;
                  shader.uniforms.uDustBaseY = hsu.uDustBaseY;
                  shader.uniforms.uTimeW = wu.uTimeW;
                  shader.uniforms.uRipWind = wu.uRipWind;
                  shader.uniforms.uBodyGrime = wu.uBodyGrime;
                  shader.uniforms.uSweatAmt = wu.uSweatAmt;
                  shader.uniforms.uRageAmt = wu.uRageAmt;
                  shader.uniforms.uDamageLevel = wu.uDamageLevel;
                  shader.uniforms.uRegenActive = wu.uRegenActive;
                  shader.uniforms.uIsHead = { value: isHeadMesh ? 1.0 : 0.0 };
                  shader.uniforms.uIsScarred = { value: isScarredMat ? 1.0 : 0.0 };
                  shader.uniforms.uHeadMinY = { value: headMinYVal };
                  shader.uniforms.uMorphProg = smu.uMorphProg;
                  shader.uniforms.uMorphTime = smu.uMorphTime;
                  shader.uniforms.uBackBrandTex = { value: backBrandTex };
                  shader.uniforms.uBodyNormMat = { value: bodyNormMat };

                  shader.vertexShader = shader.vertexShader
                    .replace('#include <common>', [
                      '#include <common>',
                      'uniform float uTimeW;',
                      'uniform float uRipWind;',
                      'uniform float uIsHead;',
                      'uniform float uIsScarred;',
                      'uniform float uRageAmt;',
                      'uniform float uMorphProg;',
                      'uniform float uMorphTime;',
                      'uniform mat4 uBodyNormMat;',
                      'varying vec3 vHeroWPos;',
                      'varying vec3 vHeroWNorm;',
                      'varying vec3 vHeroLPos;',
                      'varying vec3 vBodyNormPos;',
                      'varying vec3 vBodyNormDir;',
                      'varying float vRageTension;',
                    ].join('\n'))
                    .replace('#include <begin_vertex>', [
                      '#include <begin_vertex>',
                      'vHeroLPos = position;',
                      'vBodyNormPos = (uBodyNormMat * vec4(position, 1.0)).xyz;',
                      'vBodyNormDir = normalize(mat3(uBodyNormMat) * objectNormal);',
                      'vRageTension = 0.0;',
                      // EXPRESSÃO FACIAL DE RAIVA ANIMADA (sobrancelhas/glabela em V furioso + rosnado + mandíbula exalando vapor!)
                      'if (uIsScarred > 0.5 && uIsHead > 0.5) {',
                      '  float brPh = uTimeW * 2.15;',
                      '  float exhaleW = pow(max(0.0, sin(brPh)), 1.35);',
                      '  float rageW = clamp((0.68 + 0.32 * sin(brPh - 0.35) + 0.12 * sin(uTimeW * 5.6)) * uRageAmt, 0.25, 1.65);',
                      '  vRageTension = rageW;',
                      '  float frontF = smoothstep(0.14, 0.30, position.x);',
                      '  // 1) Sobrancelhas & testa franzidas em V de fúria intensa',
                      '  float browBand = exp(-pow((position.y - 0.62) / 0.088, 2.0)) * frontF;',
                      '  float innerBrow = exp(-pow(abs(position.z) / 0.11, 2.0));',
                      '  float outerBrow = exp(-pow((abs(position.z) - 0.17) / 0.068, 2.0));',
                      '  transformed.y -= browBand * innerBrow * 0.038 * rageW;',
                      '  transformed.y += browBand * outerBrow * 0.018 * rageW;',
                      '  transformed.x += browBand * innerBrow * 0.020 * rageW;',
                      '  transformed.z -= sign(position.z) * browBand * innerBrow * 0.015 * rageW;',
                      '  // 2) Rosnado no lábio superior e narinas dilatando ao soltar vapor',
                      '  float snarlZ = exp(-pow((position.y - 0.335) / 0.056, 2.0)) * exp(-pow(abs(position.z) / 0.12, 2.0)) * smoothstep(0.18, 0.32, position.x);',
                      '  transformed.y += snarlZ * (0.016 * rageW + 0.013 * exhaleW);',
                      '  transformed.x += snarlZ * (0.011 * exhaleW);',
                      '  transformed.z += sign(position.z) * snarlZ * 0.009 * exhaleW;',
                      '  // 3) Mandíbula & queixo abrindo e cerrando em respiração pesada furiosa (sincronizado com o vapor da boca!)',
                      '  float jawZ = smoothstep(0.305, 0.18, position.y) * smoothstep(0.06, 0.175, position.y) * smoothstep(0.10, 0.28, position.x) * exp(-pow(abs(position.z) / 0.175, 2.0));',
                      '  float jawOpen = 0.014 * rageW + 0.036 * exhaleW;',
                      '  transformed.y -= jawZ * jawOpen;',
                      '  transformed.x -= jawZ * jawOpen * 0.30;',
                      '  // 4) Bochechas tensas acompanhando o rosnado',
                      '  float cheekZ = exp(-pow((position.y - 0.43) / 0.085, 2.0)) * exp(-pow((abs(position.z) - 0.155) / 0.085, 2.0)) * smoothstep(0.12, 0.28, position.x);',
                      '  transformed.y += cheekZ * 0.014 * rageW;',
                      '}',
                      // (Vibração ripZone REMOVIDA do corpo -> 100% firme sem nenhuma parte do corpo tremendo!)
                      // Derretimento orgânico em espiral ao equipar o traje!
                      'if (uMorphProg > 0.01) {',
                      '  float mAng = atan(position.z, position.x);',
                      '  float mDrip = sin(position.y * 22.0 - uMorphTime * 16.0 + mAng * 3.0);',
                      '  transformed += objectNormal * (mDrip * 0.016 * uMorphProg);',
                      '  transformed.y -= pow(uMorphProg, 1.5) * (0.018 + 0.012 * mDrip);',
                      '}',
                    ].join('\n'))
                    .replace('#include <skinning_vertex>', [
                      '#include <skinning_vertex>',
                      'vHeroWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
                      'vHeroWNorm = normalize(mat3(modelMatrix) * objectNormal);',
                    ].join('\n'));

                  shader.fragmentShader = shader.fragmentShader
                    .replace('#include <common>', [
                      '#include <common>',
                      'uniform vec3 uHeroSunDir;',
                      'uniform float uHeroSunAmt;',
                      'uniform float uDustAmt;',
                      'uniform float uDustBaseY;',
                      'uniform float uTimeW;',
                      'uniform float uBodyGrime;',
                      'uniform float uSweatAmt;',
                      'uniform float uIsHead;',
                      'uniform float uIsScarred;',
                      'uniform float uHeadMinY;',
                      'uniform float uDamageLevel;',
                      'uniform float uRegenActive;',
                      'uniform float uMorphProg;',
                      'uniform float uMorphTime;',
                      'uniform sampler2D uBackBrandTex;',
                      'varying vec3 vHeroWPos;',
                      'varying vec3 vHeroWNorm;',
                      'varying vec3 vHeroLPos;',
                      'varying vec3 vBodyNormPos;',
                      'varying vec3 vBodyNormDir;',
                      'varying float vRageTension;',
                      'float wSkinVar;',
                      'float wWoundVar;',
                      'float wScabVar;',
                      'float wSweatVar;',
                      'float wDustVar;',
                      'float wBrandAlphaVar;',
                      'float wNeckFeatherVar;',
                      'vec2 wBrandUvVar;',
                      'float hdHash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }',
                      'float hdNoise(vec3 p){',
                      '  vec3 i = floor(p); vec3 f = fract(p); vec3 u = f * f * (3.0 - 2.0 * f);',
                      '  float a = mix(mix(hdHash(i), hdHash(i + vec3(1.0,0.0,0.0)), u.x), mix(hdHash(i + vec3(0.0,1.0,0.0)), hdHash(i + vec3(1.0,1.0,0.0)), u.x), u.y);',
                      '  float b = mix(mix(hdHash(i + vec3(0.0,0.0,1.0)), hdHash(i + vec3(1.0,0.0,1.0)), u.x), mix(hdHash(i + vec3(0.0,1.0,1.0)), hdHash(i + vec3(1.0,1.0,1.0)), u.x), u.y);',
                      '  return mix(a, b, u.z);',
                      '}',
                    ].join('\n'))
                    .replace('#include <map_fragment>', [
                      '#include <map_fragment>',
                      // 1) Detecta pele humana vs calça jeans azul-escura / feridas / cabelo escuro
                      'wNeckFeatherVar = 1.0;',
                      'wWoundVar = 0.0;',
                      'wScabVar = 0.0;',
                      'vec3 wOrigRGB = diffuseColor.rgb;',
                      'float wWarmth = wOrigRGB.r - wOrigRGB.b;',
                      'float wSkinMask = smoothstep(0.025, 0.12, wWarmth) * smoothstep(0.06, 0.22, wOrigRGB.r);',
                      'wSkinVar = wSkinMask;',
                      'if (uIsScarred > 0.5) {',
                      '  // MODELO FERIDO (GUERREIRO DILACERADO): menos cartoon + pele igual ao Original + feridas vermelho escuro + cicatrização celular orgânica!',
                      '  float sMaxGB = max(wOrigRGB.g, wOrigRGB.b);',
                      '  float sRedEx = wOrigRGB.r - sMaxGB;',
                      '  float sRedRat = wOrigRGB.r / max(sMaxGB, 0.004);',
                      '  float sJeans = smoothstep(0.76, 0.96, wOrigRGB.b / max(wOrigRGB.r, 0.005));',
                      '  float sTeeth = smoothstep(0.28, 0.44, wOrigRGB.g) * smoothstep(0.22, 0.36, wOrigRGB.b) * (1.0 - smoothstep(0.04, 0.12, wOrigRGB.r - wOrigRGB.b));',
                      '  float ratLo = uIsHead > 0.5 ? 4.30 : 2.35;',
                      '  float ratHi = uIsHead > 0.5 ? 6.80 : 3.75;',
                      '  float sWoundA = smoothstep(0.036, 0.115, sRedEx) * smoothstep(ratLo, ratHi, sRedRat) * (1.0 - sJeans) * (1.0 - sTeeth);',
                      '  float sWoundB = smoothstep(0.016, 0.052, sRedEx) * smoothstep(ratLo + 0.7, ratHi + 1.0, sRedRat) * (1.0 - smoothstep(0.050, 0.15, sMaxGB)) * (1.0 - sJeans);',
                      '  wWoundVar = clamp(max(sWoundA, sWoundB), 0.0, 1.0);',
                      '  float sCleanSkin = clamp(wSkinMask * (1.0 - wWoundVar) * (1.0 - sJeans) * (1.0 - sTeeth), 0.0, 1.0);',
                      '  wSkinVar = clamp(wSkinMask * (1.0 - sJeans) * (1.0 - sTeeth), 0.0, 1.0);',
                      '  float pFreq = uIsHead > 0.5 ? 58.0 : 125.0;',
                      '  float poreLo = hdNoise(vHeroLPos * pFreq);',
                      '  float poreHi = hdNoise(vHeroLPos * (pFreq * 2.45) + vec3(3.1, 1.7, 5.3));',
                      '  float microSkin = 0.88 + 0.22 * (poreLo * 0.55 + poreHi * 0.45);',
                      '  vec3 skinGain = uIsHead > 0.5 ? vec3(0.58, 0.82, 0.54) : vec3(0.68, 0.74, 0.54);',
                      '  vec3 origMatchedSkin = wOrigRGB * skinGain * microSkin;',
                      '  float skL = dot(origMatchedSkin, vec3(0.299, 0.587, 0.114));',
                      '  origMatchedSkin = mix(vec3(skL * 1.12, skL * 0.86, skL * 0.66), origMatchedSkin, 0.78);',
                      '  diffuseColor.rgb = mix(diffuseColor.rgb, origMatchedSkin, sCleanSkin);',
                      '  if (uIsHead > 0.5) {',
                      '    float sNeckZ = 1.0 - smoothstep(uHeadMinY + 0.01, uHeadMinY + 0.19, vHeroLPos.y);',
                      '    wNeckFeatherVar = smoothstep(uHeadMinY + 0.006, uHeadMinY + 0.135, vHeroLPos.y);',
                      '    vec3 neckTarget = vec3(0.24, 0.125, 0.078);',
                      '    diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, neckTarget, 0.42), sNeckZ * sCleanSkin);',
                      '    float glabella = exp(-pow((vHeroLPos.y - 0.60) / 0.055, 2.0)) * exp(-pow(vHeroLPos.z / 0.048, 2.0)) * smoothstep(0.22, 0.34, vHeroLPos.x);',
                      '    diffuseColor.rgb *= (1.0 - glabella * clamp(vRageTension * 0.28, 0.0, 0.36));',
                      '  }',
                      '  if (wWoundVar > 0.01) {',
                      '    float wTexN = hdNoise(vHeroLPos * (uIsHead > 0.5 ? 42.0 : 95.0)) * 0.55 + hdNoise(vHeroLPos * (uIsHead > 0.5 ? 110.0 : 220.0)) * 0.45;',
                      '    vec3 deepClot    = vec3(0.045, 0.003, 0.003);',
                      '    vec3 darkCrimson = vec3(0.160, 0.011, 0.010);',
                      '    float wDepth = clamp(wOrigRGB.r * 2.05, 0.20, 1.0) * smoothstep(0.14, 0.88, wTexN);',
                      '    vec3 realWound = mix(deepClot, darkCrimson, wDepth);',
                      '    // REGENERAÇÃO CELULAR ORGÂNICA MULTI-CAMADA SOBRE AS FERIDAS ABERTAS (fibras -> crosta -> pele nova cicatrizando!)',
                      '    float scHealP = clamp((0.96 - uDamageLevel) / 0.54, 0.0, 1.0) * uRegenActive;',
                      '    if (scHealP > 0.01) {',
                      '      float cellA = hdNoise(vHeroLPos * (uIsHead > 0.5 ? 16.0 : 24.0) + vec3(0.0, -uTimeW * 0.12, 0.0));',
                      '      float cellB = hdNoise(vHeroLPos * (uIsHead > 0.5 ? 52.0 : 88.0) + vec3(cellA * 2.2));',
                      '      float hVal = cellA * 0.62 + cellB * 0.38;',
                      '      float pulseH = 0.5 + 0.5 * sin(uTimeW * 4.4 + cellA * 9.0);',
                      '      // 1) Fibras rosadas vivas de granulação costurando as bordas',
                      '      float granF = smoothstep(0.75 - scHealP * 0.95, 0.95 - scHealP * 0.95, hVal);',
                      '      // 2) Crosta escura seca na transição',
                      '      float scabF = smoothstep(0.55 - scHealP * 0.88, 0.78 - scHealP * 0.88, hVal) * (1.0 - smoothstep(0.78 - scHealP * 0.88, 0.96 - scHealP * 0.88, hVal));',
                      '      // 3) Pele nova regenerada crescendo por cima da ferida!',
                      '      float skinF = smoothstep(0.84 - scHealP * 0.96, 1.02 - scHealP * 0.96, hVal);',
                      '      vec3 granCol = mix(vec3(0.28, 0.042, 0.036), vec3(0.42, 0.11, 0.085), cellB * (0.72 + 0.28 * pulseH));',
                      '      vec3 scabCol = vec3(0.085, 0.022, 0.016) * (0.75 + 0.45 * cellB);',
                      '      vec3 freshSkin = vec3(0.32, 0.175, 0.118) * (0.86 + 0.24 * cellB);',
                      '      realWound = mix(realWound, granCol, clamp(granF * 0.88, 0.0, 0.88));',
                      '      realWound = mix(realWound, scabCol, clamp(scabF * 0.82, 0.0, 0.82));',
                      '      realWound = mix(realWound, freshSkin, clamp(skinF * 0.94, 0.0, 0.94));',
                      '      wScabVar = max(wScabVar, scabF * wWoundVar);',
                      '      wWoundVar *= (1.0 - skinF * 0.88);',
                      '    }',
                      '    diffuseColor.rgb = mix(diffuseColor.rgb, realWound, clamp(max(wWoundVar, wScabVar) * 0.92, 0.0, 0.92));',
                      '  }',
                      '  diffuseColor.rgb *= mix(1.0, 0.78, sTeeth);',
                      '} else if (uIsHead > 0.5) {',
                      '  // COLOR MATCH + EFEITO BORRÃO/ESFUMADO NA BASE DO PESCOÇO (remove 100% a linha entre cabeça e corpo!)',
                      '  float neckZone = 1.0 - smoothstep(uHeadMinY + 0.02, uHeadMinY + 0.26, vHeroLPos.y);',
                      '  wNeckFeatherVar = smoothstep(uHeadMinY + 0.012, uHeadMinY + 0.185, vHeroLPos.y);',
                      '  #ifdef USE_MAP',
                      '  if (neckZone > 0.02) {',
                      '    float bRad = 0.0085 * neckZone;',
                      '    vec3 blurS = (',
                      '      mapTexelToLinear(texture2D(map, vUv + vec2(bRad, 0.0))).rgb +',
                      '      mapTexelToLinear(texture2D(map, vUv - vec2(bRad, 0.0))).rgb +',
                      '      mapTexelToLinear(texture2D(map, vUv + vec2(0.0, bRad))).rgb +',
                      '      mapTexelToLinear(texture2D(map, vUv - vec2(0.0, bRad))).rgb',
                      '    ) * 0.25;',
                      '    diffuseColor.rgb = mix(diffuseColor.rgb, blurS, neckZone * 0.82);',
                      '  }',
                      '  #endif',
                      '  float backNeckFade = smoothstep(uHeadMinY + 0.05, uHeadMinY + 0.34, vHeroLPos.y) * smoothstep(-0.18, 0.06, vHeroLPos.x);',
                      '  vec3 faceGain = vec3(1.10, 1.16, 1.12);',
                      '  vec3 napeGain = vec3(1.06, 1.04, 1.00);',
                      '  vec3 headSkinMatched = diffuseColor.rgb * mix(napeGain, faceGain, mix(0.28, 1.0, backNeckFade));',
                      '  vec3 bodyNeckTone = vec3(0.28, 0.145, 0.092);',
                      '  headSkinMatched = mix(headSkinMatched, mix(headSkinMatched, bodyNeckTone, 0.52), neckZone);',
                      '  diffuseColor.rgb = mix(diffuseColor.rgb, min(headSkinMatched, vec3(0.42, 0.25, 0.19)), wSkinMask);',
                      '} else {',
                      '  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.84, 0.80, 0.78), wSkinMask * 0.75);',
                      '}',
                      // Sombreamento muscular volumétrico AAA (suavizado na emenda do pescoço para não criar linha escura!)
                      'float aoLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));',
                      'float muscleCrevice = smoothstep(0.03, 0.29, aoLuma);',
                      'float neckAoEase = uIsHead > 0.5 ? smoothstep(uHeadMinY + 0.02, uHeadMinY + 0.25, vHeroLPos.y) : 1.0;',
                      'diffuseColor.rgb *= mix(1.0, mix(mix(0.60, 0.42, wSkinMask), 1.02, muscleCrevice), neckAoEase * (1.0 - wWoundVar * 0.5));',
                      'float muscHighlight = smoothstep(0.26, 0.56, aoLuma) * wSkinMask * (1.0 - wWoundVar);',
                      'diffuseColor.rgb *= mix(1.0, 1.03, muscHighlight);',
                      // 1A-2) MÚLTIPLAS TEXTURAS ORGÂNICAS DE FERIMENTO & CICATRIZAÇÃO PROGRESSIVA NO GUERREIRO ORIGINAL (uDamageLevel > 0.01)!
                      // - Perto do tornado (subindo): abre arranhões, escoriações e lacerações sangrentas progressivas na pele!
                      // - Regenerando (descendo): 4 camadas de pele cicatrizando (carne viva -> tecido de granulação rosado -> crosta seca -> pele nova com cicatriz -> pele normal!)
                      'if (uIsScarred < 0.5 && uDamageLevel > 0.01 && wSkinMask > 0.15) {',
                      '  float dScale = uIsHead > 0.5 ? 10.5 : 14.5;',
                      '  float dMacro = hdNoise(vHeroLPos * dScale + vec3(2.3, 1.1, 4.7));',
                      '  float dSlash = 1.0 - abs(hdNoise(vHeroLPos * vec3(dScale * 2.8, dScale * 0.9, dScale * 2.8) + vec3(dMacro * 2.4)) * 2.0 - 1.0);',
                      '  float dCell  = hdNoise(vHeroLPos * (dScale * 5.2) + vec3(dMacro * 3.1, -uTimeW * 0.15 * uRegenActive, dSlash * 1.8));',
                      '  float dFine  = hdNoise(vHeroLPos * (dScale * 12.5));',
                      '  float dField = dMacro * 0.44 + pow(dSlash, 2.2) * 0.36 + dCell * 0.20;',
                      '  float dmgCut = clamp(uDamageLevel * 1.42, 0.0, 1.0);',
                      '  // Zona 1: Ferida aberta / carne lacerada vermelho-escuro no núcleo',
                      '  float openM = smoothstep(1.04 - dmgCut * 0.88, 1.16 - dmgCut * 0.88, dField) * smoothstep(0.14, 0.50, uDamageLevel);',
                      '  // Zona 2: Borda de crosta/casquinha escura áspera + tecido de granulação rosado fechando (máximo durante regeneração!)',
                      '  float ringM = smoothstep(0.92 - dmgCut * 0.92, 1.04 - dmgCut * 0.92, dField) * (1.0 - openM * 0.85) * smoothstep(0.06, 0.36, uDamageLevel);',
                      '  // Zona 3: Pele nova rosada/cicatrizada crescendo logo atrás da crosta (visível até 0.02!)',
                      '  float scarM = smoothstep(0.76 - dmgCut * 0.94, 0.94 - dmgCut * 0.94, dField) * (1.0 - max(openM, ringM)) * smoothstep(0.01, 0.22, uDamageLevel);',
                      '  float healPulse = 0.5 + 0.5 * sin(uTimeW * 4.6 + dMacro * 11.0);',
                      '  vec3 lacerCol  = mix(vec3(0.055, 0.004, 0.004), vec3(0.19, 0.014, 0.012), dCell * 0.7 + dFine * 0.3);',
                      '  vec3 scabDry   = vec3(0.11, 0.028, 0.018) * (0.70 + 0.50 * dFine);',
                      '  vec3 granLive  = vec3(0.38, 0.088, 0.070) * (0.78 + 0.22 * healPulse);',
                      '  vec3 ringCol   = mix(vec3(0.24, 0.032, 0.025), mix(scabDry, granLive, smoothstep(0.35, 0.72, dCell)), uRegenActive);',
                      '  vec3 newSkinC  = mix(diffuseColor.rgb * vec3(1.14, 0.84, 0.78), vec3(0.36, 0.18, 0.145), 0.42 + 0.18 * dFine);',
                      '  diffuseColor.rgb = mix(diffuseColor.rgb, newSkinC, clamp(scarM * (0.48 + 0.34 * uRegenActive), 0.0, 0.78));',
                      '  diffuseColor.rgb = mix(diffuseColor.rgb, ringCol,  clamp(ringM * 0.88, 0.0, 0.88));',
                      '  diffuseColor.rgb = mix(diffuseColor.rgb, lacerCol, clamp(openM * 0.94, 0.0, 0.94));',
                      '  wWoundVar = max(wWoundVar, openM * 0.90);',
                      '  wScabVar  = max(wScabVar, ringM * uRegenActive * 0.90);',
                      '}',
                      // 1B) TATUAGEM / MARCA DE QUEIMADURA MAIOR E LOGO ABAIXO DA NUCA (apenas no Guerreiro Original!)
                      'wBrandAlphaVar = 0.0;',
                      'wBrandUvVar = vec2(-1.0);',
                      'if (uIsScarred < 0.5 && uIsHead < 0.5 && wSkinMask > 0.25) {',
                      '  float backMask = smoothstep(-0.10, -0.42, normalize(vBodyNormDir).x) * smoothstep(-0.002, -0.042, vBodyNormPos.x);',
                      '  if (backMask > 0.01) {',
                      '    vec2 bUv = vec2((vBodyNormPos.z - 0.002) / 0.30 + 0.5, (vBodyNormPos.y - 0.805) / 0.35 + 0.5);',
                      '    if (bUv.x > 0.01 && bUv.x < 0.99 && bUv.y > 0.01 && bUv.y < 0.99) {',
                      '      vec4 brS = texture2D(uBackBrandTex, bUv);',
                      '      // Halo sutil de pele avermelhada/queimada ao redor da cicatriz para integrar 100% naturalmente na pele!',
                      '      float haloA = 0.25 * (',
                      '        texture2D(uBackBrandTex, clamp(bUv + vec2(0.014, 0.0), 0.0, 1.0)).a +',
                      '        texture2D(uBackBrandTex, clamp(bUv - vec2(0.014, 0.0), 0.0, 1.0)).a +',
                      '        texture2D(uBackBrandTex, clamp(bUv + vec2(0.0, 0.014), 0.0, 1.0)).a +',
                      '        texture2D(uBackBrandTex, clamp(bUv - vec2(0.0, 0.014), 0.0, 1.0)).a);',
                      '      float edgeFade = smoothstep(0.01, 0.06, bUv.x) * smoothstep(0.99, 0.94, bUv.x) * smoothstep(0.01, 0.06, bUv.y) * smoothstep(0.99, 0.94, bUv.y);',
                      '      float bA = brS.a * backMask * edgeFade;',
                      '      float hA = haloA * (1.0 - brS.a * 0.65) * backMask * edgeFade;',
                      '      // Pele levemente irritada/queimada nas margens',
                      '      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.96, 0.56, 0.44), clamp(hA * 0.58, 0.0, 0.58));',
                      '      if (bA > 0.01) {',
                      '        wBrandAlphaVar = bA;',
                      '        wBrandUvVar = bUv;',
                      '        vec3 brLin = mapTexelToLinear(brS).rgb;',
                      '        // Funde cor de carne queimada/carbonizada com a iluminação e poros reais da pele (ZERO aspecto de adesivo!)',
                      '        vec3 burnedFlesh = mix(brLin * vec3(0.72, 0.52, 0.48), diffuseColor.rgb * brLin * 2.15, 0.42);',
                      '        diffuseColor.rgb = mix(diffuseColor.rgb, burnedFlesh, clamp(bA * 0.94, 0.0, 0.94));',
                      '      }',
                      '    }',
                      '  }',
                      '}',
                      // 2) Camada de suor REMOVIDA conforme solicitado -> pele seca e natural!
                      'wSweatVar = 0.0;',
                      // 3) Poeira e Sujeira de Areia realista: preserva o jeans desgastado + sujeira real nos pés, barras, joelhos, braços e tronco!
                      'float dustH = max(0.0, vHeroWPos.y - uDustBaseY);',
                      'float dustFoot = 1.0 - smoothstep(0.02, 0.36, dustH);',
                      'float dustPants = (1.0 - smoothstep(0.22, 0.92, dustH)) * 0.48;',
                      'float dp1 = hdNoise(vHeroLPos * 9.5 + vec3(1.3, 2.7, 0.9));',
                      'float dp2 = hdNoise(vHeroLPos * 26.0 + vec3(4.1, 0.5, 3.3));',
                      'float dpPatch = smoothstep(0.38, 0.80, dp1 * 0.58 + dp2 * 0.42);',
                      'float bodySmudge = smoothstep(0.48, 0.85, hdNoise(vHeroLPos * 14.0 + vec3(-2.1, 3.4, 1.7)) * 0.65 + dp2 * 0.35) * (uIsHead > 0.5 ? 0.28 : 0.46);',
                      'float gritHi = hdHash(floor(vHeroLPos * 185.0));',
                      'float gritMed = hdNoise(vHeroLPos * 68.0);',
                      'float gritDots = smoothstep(0.46, 0.90, gritHi * 0.62 + gritMed * 0.38);',
                      'float grimePwr = clamp(uBodyGrime + uDustAmt * 0.48, 0.20, 0.95);',
                      'float lowerSand = (dustFoot * 0.64 + dustPants * dpPatch * 0.52) * (0.58 + 0.42 * gritDots) * (0.55 + 0.45 * grimePwr);',
                      'float upperSand = bodySmudge * grimePwr * (0.38 + 0.62 * gritDots);',
                      'float dustCap = mix(0.44, 0.62, dustFoot);',
                      'float dustMask = clamp(max(lowerSand, upperSand), 0.0, dustCap);',
                      'wDustVar = dustMask;',
                      'vec3 sandDark = vec3(0.30, 0.11, 0.030);',
                      'vec3 sandMid  = vec3(0.56, 0.23, 0.065);',
                      'vec3 sandHi   = vec3(0.80, 0.38, 0.120);',
                      'vec3 sandCol  = mix(sandDark, sandMid, gritMed);',
                      'sandCol = mix(sandCol, sandHi, smoothstep(0.68, 0.96, gritHi) * 0.72);',
                      'diffuseColor.rgb = mix(diffuseColor.rgb, sandCol, dustMask);',
                      // Derretimento orgânico em PRETO OBSIDIANA + VEIOS SANGUE-CARMESIM ESCURO ao equipar/retirar o traje!
                      'if (uMorphProg > 0.01) {',
                      '  float bmAng = atan(vHeroLPos.z, vHeroLPos.x);',
                      '  float bmN = hdNoise(vHeroWPos * 6.4 + vec3(sin(uMorphTime * 5.2 + bmAng * 2.0), -uMorphTime * 4.4, cos(uMorphTime * 5.2 + bmAng * 2.0)));',
                      '  float bmVein = smoothstep(0.42, 0.78, hdNoise(vHeroWPos * 14.0 + vec3(bmN * 2.4, -uMorphTime * 5.0, bmN * 1.8)));',
                      '  float bmSwirl = smoothstep(0.05, 0.82, uMorphProg * 1.32 + (bmN - 0.5) * 0.65);',
                      '  vec3 symBlack = vec3(0.012, 0.002, 0.003);',
                      '  vec3 bloodDeep = vec3(0.36, 0.008, 0.012);',
                      '  vec3 bloodRich = mix(symBlack, bloodDeep, bmVein * 0.82 + bmN * 0.25);',
                      '  diffuseColor.rgb = mix(diffuseColor.rgb, bloodRich, clamp(bmSwirl * uMorphProg * 1.25, 0.0, 1.0));',
                      '}',
                    ].join('\n'))
                    .replace('#include <roughnessmap_fragment>', [
                      '#include <roughnessmap_fragment>',
                      // Calça jeans fosca (0.88), pele seca natural (0.68), feridas úmidas sutis (0.24 -> sem brilho saturado!), crostas secas (0.94)!
                      'float baseR = mix(0.88, 0.68, wSkinVar);',
                      'if (wWoundVar > 0.04) baseR = mix(baseR, 0.24, wWoundVar * 0.82);',
                      'if (wScabVar > 0.04) baseR = mix(baseR, 0.94, wScabVar * 0.90);',
                      'float dustRoughW = wDustVar * (1.0 - wWoundVar * 0.72);',
                      'roughnessFactor = mix(baseR, 0.97, clamp(dustRoughW * 1.55, 0.0, 1.0));',
                      'if (wBrandAlphaVar > 0.04) roughnessFactor = mix(roughnessFactor, 0.42, wBrandAlphaVar * 0.65);',
                      'if (uMorphProg > 0.01) roughnessFactor = mix(roughnessFactor, 0.06, clamp(uMorphProg * 1.30, 0.0, 1.0));',
                    ].join('\n'))
                    .replace('#include <normal_fragment_maps>', [
                      '#include <normal_fragment_maps>',
                      // Micro-poros 3D + relevo afundado nas feridas e crostas ásperas de cicatrização!
                      'if (uIsScarred > 0.5 || wWoundVar > 0.03 || wScabVar > 0.03) {',
                      '  float nFreq = uIsHead > 0.5 ? 64.0 : 140.0;',
                      '  vec3 pp = vHeroLPos * nFreq;',
                      '  float p0 = hdNoise(pp);',
                      '  float px = hdNoise(pp + vec3(0.32, 0.0, 0.0)) - p0;',
                      '  float py = hdNoise(pp + vec3(0.0, 0.32, 0.0)) - p0;',
                      '  float pz = hdNoise(pp + vec3(0.0, 0.0, 0.32)) - p0;',
                      '  float scarBump = max(wWoundVar * 1.25, wScabVar * 1.55);',
                      '  float nStr = mix(uIsScarred > 0.5 ? 0.42 : 0.0, scarBump, clamp(max(wWoundVar, wScabVar), 0.0, 1.0)) * (0.35 + 0.65 * wSkinVar);',
                      '  normal = normalize(normal + vec3(px, py, pz) * nStr);',
                      '}',
                      // Relevo 3D esculpido na pele pela queimadura/cicatriz nas costas (afunda fendas + borda realçada ao Sol!)',
                      'if (wBrandAlphaVar > 0.02 && wBrandUvVar.x > 0.0) {',
                      '  float bStep = 0.0055;',
                      '  float bL = texture2D(uBackBrandTex, clamp(wBrandUvVar - vec2(bStep, 0.0), 0.0, 1.0)).a;',
                      '  float bR = texture2D(uBackBrandTex, clamp(wBrandUvVar + vec2(bStep, 0.0), 0.0, 1.0)).a;',
                      '  float bD = texture2D(uBackBrandTex, clamp(wBrandUvVar - vec2(0.0, bStep), 0.0, 1.0)).a;',
                      '  float bU = texture2D(uBackBrandTex, clamp(wBrandUvVar + vec2(0.0, bStep), 0.0, 1.0)).a;',
                      '  normal = normalize(normal + vec3((bL - bR) * 1.35, (bD - bU) * 1.35, 0.0));',
                      '}',
                      // Micro-relevo de gotas de suor na pele + grãos ásperos de areia grudados!
                      'if (wSweatVar > 0.18) {',
                      '  vec3 sp = vHeroLPos * 72.0 + vec3(0.0, uTimeW * 0.22, 0.0);',
                      '  float s0 = hdNoise(sp);',
                      '  float sx = hdNoise(sp + vec3(0.28, 0.0, 0.0)) - s0;',
                      '  float sy = hdNoise(sp + vec3(0.0, 0.28, 0.0)) - s0;',
                      '  normal = normalize(normal + vec3(sx, sy, 0.0) * (wSweatVar * 0.42));',
                      '}',
                      'if (wDustVar > 0.03) {',
                      '  vec3 gp = vHeroLPos * 155.0;',
                      '  float g0 = hdNoise(gp);',
                      '  float gx = hdNoise(gp + vec3(0.35, 0.0, 0.0)) - g0;',
                      '  float gy = hdNoise(gp + vec3(0.0, 0.35, 0.0)) - g0;',
                      '  float gz = hdNoise(gp + vec3(0.0, 0.0, 0.35)) - g0;',
                      '  normal = normalize(normal + vec3(gx, gy, gz) * (wDustVar * 1.25));',
                      '}',
                    ].join('\n'))
                    .replace('#include <aomap_fragment>', [
                      '#include <aomap_fragment>',
                      // AUTO-SOMBREAMENTO MUSCULAR CINEMATOGRÁFICO (estilo Guerreiro Original) + BOUNCE NATURAL DA AREIA!
                      'vec3 aoNormW = normalize(vHeroWNorm);',
                      'float aoDown = clamp(normalize(normal).y * 0.5 + 0.5, 0.0, 1.0);',
                      'float aoSunWrap = smoothstep(-0.52, 0.46, dot(aoNormW, uHeroSunDir));',
                      'float aoViewConcav = pow(clamp(abs(dot(normalize(vViewPosition), normalize(normal))), 0.0, 1.0), 0.36);',
                      'float neckSmoothAO = uIsHead > 0.5 ? smoothstep(-0.05, 0.28, vHeroLPos.y) : 1.0;',
                      // Cavidades inferiores (sob peitoral, queixo, axilas, abdômen) recebem auto-sombreamento nítido e natural!
                      'float selfShadowCavity = smoothstep(-0.55, 0.35, aoNormW.y) * 0.45 + 0.55;',
                      'float volMuscleAO = mix(0.34, 1.00, aoDown * 0.46 + aoSunWrap * 0.54) * mix(0.76, 1.06, aoViewConcav) * selfShadowCavity;',
                      'reflectedLight.indirectDiffuse *= mix(1.0, volMuscleAO * 1.18, neckSmoothAO);',
                      'reflectedLight.indirectSpecular *= mix(0.42, 0.90, aoDown * 0.5 + aoSunWrap * 0.5);',
                      'reflectedLight.directDiffuse *= mix(0.58, 0.78, aoViewConcav);',
                      'reflectedLight.directSpecular *= 0.46;',
                      // Bounce quente natural da areia alaranjada iluminando suavemente a parte inferior das sombras!
                      'float desertBounce = clamp(-aoNormW.y * 0.55 + 0.45, 0.0, 1.0) * uHeroSunAmt;',
                      'reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.36, 0.14, 0.05) * desertBounce * 0.28;',
                    ].join('\n'))
                    .replace('#include <dithering_fragment>', [
                      'vec3 hViewW = normalize(cameraPosition - vHeroWPos);',
                      'vec3 hNormW = normalize(vHeroWNorm);',
                      'vec3 hHalfW = normalize(hViewW + uHeroSunDir);',
                      'float ndlW = dot(hNormW, uHeroSunDir);',
                      'float hFres = pow(max(1.0 - abs(dot(hNormW, hViewW)), 0.0001), 2.5);',
                      'float hSunSide = clamp(ndlW * 0.65 + 0.35, 0.0, 1.0);',
                      // Subsurface Scattering (SSS) quente natural no terminador da pele musculosa (sem estourar!)
                      'float sssBand = exp(-pow((ndlW - 0.06) * 2.6, 2.0)) * wSkinVar * (1.0 - wDustVar * 0.7);',
                      'gl_FragColor.rgb += vec3(0.42, 0.10, 0.03) * sssBand * 0.22 * uHeroSunAmt;',
                      // Recorte volumétrico controlado destacando a silhueta muscular
                      'float muscRim = hFres * smoothstep(-0.22, 0.68, ndlW) * wSkinVar * (1.0 - wDustVar * 0.55);',
                      'gl_FragColor.rgb += vec3(0.72, 0.42, 0.22) * muscRim * 0.16 * uHeroSunAmt;',
                      // Sem brilho especular de suor -> pele 100% fosca natural!
                      'float sweatSpec = 0.0;',
                      // Compressão suave de altas luzes na pele para preservar 100% da visibilidade do rosto, cicatrizes e anatomia sob o sol!
                      'gl_FragColor.rgb = gl_FragColor.rgb / (vec3(1.0) + max(gl_FragColor.rgb - vec3(0.45), vec3(0.0)) * 0.55);',
                      // Umidade SUTIL e ORGÂNICA nas feridas abertas (menos brilho/saturação -> sangue real sem parecer plástico/verniz!)
                      'if (wWoundVar > 0.06 && wScabVar < 0.5) {',
                      '  float wetTight = pow(max(dot(hNormW, hHalfW), 0.0001), 62.0);',
                      '  float wetMid   = pow(max(dot(hNormW, hHalfW), 0.0001), 20.0);',
                      '  float wetRim   = hFres * (0.25 + 0.75 * hSunSide);',
                      '  float wetEnv   = wWoundVar * (1.0 - wScabVar * 0.85) * (1.0 - wDustVar * 0.60);',
                      '  vec3 wetShine  = vec3(0.88, 0.64, 0.54) * wetTight * 0.24 + vec3(0.42, 0.09, 0.07) * wetMid * 0.10 + vec3(0.48, 0.14, 0.11) * wetRim * 0.08;',
                      '  gl_FragColor.rgb += wetShine * wetEnv * (0.35 + 0.65 * uHeroSunAmt);',
                      '}',
                      'float sweatBroad = pow(max(dot(hNormW, hHalfW), 0.0001), 14.0) * wSweatVar * (1.0 - wDustVar * 0.85) * 0.26;',
                      'float hSunRim = hFres * hSunSide * mix(0.32, 0.68, wSweatVar);',
                      'gl_FragColor.rgb += vec3(1.0, 0.86, 0.64) * (sweatSpec + sweatBroad + hSunRim * 0.65) * uHeroSunAmt;',
                      'if (uMorphProg > 0.01) {',
                      '  float mWet = pow(max(dot(hNormW, hHalfW), 0.0001), 38.0) * uMorphProg;',
                      '  gl_FragColor.rgb += vec3(0.85, 0.04, 0.05) * hFres * uMorphProg * 0.65 + vec3(1.0, 0.45, 0.40) * mWet * 0.85;',
                      '}',
                      'if (uIsHead > 0.5) {',
                      '  gl_FragColor.a *= wNeckFeatherVar;',
                      '  if (gl_FragColor.a < 0.015) discard;',
                      '}',
                      '#include <dithering_fragment>',
                    ].join('\n'));
                };
              } else {
                // Sombreamento PBR + Reflexo Solar Suave + Morph Orgânico de Sangue no Traje!
                m.envMapIntensity = 1.28;
                if (!this.heroSunUniforms) {
                  this.heroSunUniforms = {
                    uHeroSunDir: { value: DESERT_SUN_DIR },
                    uHeroSunAmt: { value: 1.0 },
                    uDustAmt: { value: 0.0 },
                    uDustBaseY: { value: 0.0 },
                  };
                }
                const hsu = this.heroSunUniforms;
                const smu2 = this.suitMorphUniforms;
                m.customProgramCacheKey = () => 'hero_suit_sun_v55';
                m.onBeforeCompile = (shader) => {
                  shader.uniforms.uHeroSunDir = hsu.uHeroSunDir;
                  shader.uniforms.uHeroSunAmt = hsu.uHeroSunAmt;
                  shader.uniforms.uDustAmt = hsu.uDustAmt;
                  shader.uniforms.uDustBaseY = hsu.uDustBaseY;
                  shader.uniforms.uMorphProg = smu2.uMorphProg;
                  shader.uniforms.uMorphTime = smu2.uMorphTime;
                  shader.vertexShader = shader.vertexShader
                    .replace('#include <common>', '#include <common>\nuniform float uMorphProg;\nuniform float uMorphTime;\nvarying vec3 vHeroWPos;\nvarying vec3 vHeroWNorm;\nvarying vec3 vHeroLPos;')
                    .replace('#include <begin_vertex>', [
                      '#include <begin_vertex>',
                      'vHeroLPos = position;',
                      'if (uMorphProg > 0.01) {',
                      '  float mS = sin(position.y * 20.0 - uMorphTime * 15.0 + atan(position.z, position.x) * 3.0);',
                      '  transformed += objectNormal * (mS * 0.018 * uMorphProg);',
                      '}',
                    ].join('\n'))
                    .replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvHeroWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvHeroWNorm = normalize(mat3(modelMatrix) * objectNormal);');
                  shader.fragmentShader = shader.fragmentShader
                    .replace('#include <common>', [
                      '#include <common>',
                      'uniform vec3 uHeroSunDir;',
                      'uniform float uHeroSunAmt;',
                      'uniform float uDustAmt;',
                      'uniform float uDustBaseY;',
                      'uniform float uMorphProg;',
                      'uniform float uMorphTime;',
                      'varying vec3 vHeroWPos;',
                      'varying vec3 vHeroWNorm;',
                      'varying vec3 vHeroLPos;',
                      'float hdHash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }',
                      'float hdNoise(vec3 p){',
                      '  vec3 i = floor(p); vec3 f = fract(p); vec3 u = f * f * (3.0 - 2.0 * f);',
                      '  float a = mix(mix(hdHash(i), hdHash(i + vec3(1.0,0.0,0.0)), u.x), mix(hdHash(i + vec3(0.0,1.0,0.0)), hdHash(i + vec3(1.0,1.0,0.0)), u.x), u.y);',
                      '  float b = mix(mix(hdHash(i + vec3(0.0,0.0,1.0)), hdHash(i + vec3(1.0,0.0,1.0)), u.x), mix(hdHash(i + vec3(0.0,1.0,1.0)), hdHash(i + vec3(1.0,1.0,1.0)), u.x), u.y);',
                      '  return mix(a, b, u.z);',
                      '}',
                    ].join('\n'))
                    .replace('#include <map_fragment>', [
                      '#include <map_fragment>',
                      'float aoLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));',
                      'diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.02, 0.32, aoLuma));',
                      'float dustH = max(0.0, vHeroWPos.y - uDustBaseY);',
                      'float dustBoot = 1.0 - smoothstep(0.02, 0.42, dustH);',
                      'float dustShin = (1.0 - smoothstep(0.24, 0.80, dustH)) * 0.56;',
                      'float dustHMask = max(dustBoot, dustShin);',
                      'float dp1 = hdNoise(vHeroLPos * 8.0 + vec3(1.3, 2.7, 0.9));',
                      'float dp2 = hdNoise(vHeroLPos * 22.0 + vec3(4.1, 0.5, 3.3));',
                      'float dpPatch = smoothstep(0.40, 0.78, dp1 * 0.60 + dp2 * 0.40 + dustBoot * 0.16);',
                      'float gritHi = hdHash(floor(vHeroLPos * 175.0));',
                      'float gritMed = hdNoise(vHeroLPos * 64.0);',
                      'float gritDots = smoothstep(0.46, 0.90, gritHi * 0.64 + gritMed * 0.36);',
                      'float looseSpecks = smoothstep(0.84, 0.98, gritHi) * dustHMask * 0.36;',
                      'float dustMask = clamp(dustHMask * uDustAmt * (dpPatch * 0.44 + dpPatch * gritDots * 0.52 + looseSpecks), 0.0, 0.58);',
                      'vec3 sandDark = vec3(0.30, 0.095, 0.024);',
                      'vec3 sandMid  = vec3(0.54, 0.195, 0.048);',
                      'vec3 sandHi   = vec3(0.78, 0.34, 0.092);',
                      'vec3 sandCol  = mix(sandDark, sandMid, gritMed);',
                      'sandCol = mix(sandCol, sandHi, smoothstep(0.72, 0.96, gritHi) * 0.72);',
                      'diffuseColor.rgb = mix(diffuseColor.rgb, sandCol, dustMask);',
                      'if (uMorphProg > 0.01) {',
                      '  float bmN2 = hdNoise(vHeroWPos * 6.2 + vec3(sin(uMorphTime * 5.0), -uMorphTime * 4.2, cos(uMorphTime * 5.0)));',
                      '  float bmV2 = smoothstep(0.40, 0.78, hdNoise(vHeroWPos * 14.0 + vec3(bmN2 * 2.2, -uMorphTime * 4.8, bmN2 * 1.6)));',
                      '  float bmM2 = smoothstep(0.05, 0.82, uMorphProg * 1.32 + (bmN2 - 0.5) * 0.62);',
                      '  vec3 bloodS = mix(vec3(0.012, 0.002, 0.003), vec3(0.38, 0.009, 0.012), bmV2 * 0.82 + bmN2 * 0.25);',
                      '  diffuseColor.rgb = mix(diffuseColor.rgb, bloodS, clamp(bmM2 * uMorphProg * 1.25, 0.0, 1.0));',
                      '}',
                    ].join('\n'))
                    .replace('#include <roughnessmap_fragment>', [
                      '#include <roughnessmap_fragment>',
                      'roughnessFactor = mix(roughnessFactor, 0.97, clamp(dustMask * 1.75, 0.0, 1.0));',
                      'if (uMorphProg > 0.01) roughnessFactor = mix(roughnessFactor, 0.07, clamp(uMorphProg * 1.25, 0.0, 1.0));',
                    ].join('\n'))
                    .replace('#include <normal_fragment_maps>', [
                      '#include <normal_fragment_maps>',
                      'if (dustMask > 0.02) {',
                      '  vec3 gp = vHeroLPos * 145.0;',
                      '  float g0 = hdNoise(gp);',
                      '  float gx = hdNoise(gp + vec3(0.35, 0.0, 0.0)) - g0;',
                      '  float gy = hdNoise(gp + vec3(0.0, 0.35, 0.0)) - g0;',
                      '  float gz = hdNoise(gp + vec3(0.0, 0.0, 0.35)) - g0;',
                      '  normal = normalize(normal + vec3(gx, gy, gz) * (dustMask * 1.35));',
                      '}',
                    ].join('\n'))
                    .replace('#include <aomap_fragment>', [
                      '#include <aomap_fragment>',
                      'float aoDown = clamp(normalize(normal).y * 0.5 + 0.5, 0.0, 1.0);',
                      'reflectedLight.indirectDiffuse *= mix(0.62, 1.0, aoDown);',
                      'reflectedLight.indirectSpecular *= mix(0.70, 1.0, aoDown);',
                    ].join('\n'))
                    .replace('#include <dithering_fragment>', [
                      'vec3 hViewW = normalize(cameraPosition - vHeroWPos);',
                      'vec3 hNormW = normalize(vHeroWNorm);',
                      'vec3 hHalfW = normalize(hViewW + uHeroSunDir);',
                      'float hFres = pow(max(1.0 - abs(dot(hNormW, hViewW)), 0.0001), 2.7);',
                      'float hSunSide = clamp(dot(hNormW, uHeroSunDir) * 0.65 + 0.35, 0.0, 1.0);',
                      'float hSunSpec = pow(max(dot(hNormW, hHalfW), 0.0001), 22.0) * 0.42;',
                      'float hSunRim = hFres * hSunSide * 0.42;',
                      'gl_FragColor.rgb += vec3(1.0, 0.78, 0.44) * (hSunRim + hSunSpec * 0.65) * uHeroSunAmt;',
                      'if (uMorphProg > 0.01) {',
                      '  float mWet2 = pow(max(dot(hNormW, hHalfW), 0.0001), 38.0) * uMorphProg;',
                      '  gl_FragColor.rgb += vec3(0.85, 0.04, 0.05) * hFres * uMorphProg * 0.65 + vec3(1.0, 0.45, 0.40) * mWet2 * 0.85;',
                      '}',
                      '#include <dithering_fragment>',
                    ].join('\n'));
                };
                if (m.map && !m.normalMap) {
                  m.bumpMap = m.map;
                  m.bumpScale = 0.018;
                }
              }
              if (!isWhiteEyes && !isInnerHood && m.color && !originalColors.has(m)) originalColors.set(m, m.color.clone());
            }
          });
          if (!isWarrior && node.isSkinnedMesh && (node.name.includes('Hero_Cape_Cloth') || (node.geometry && node.geometry.attributes && node.geometry.attributes.color))) {
            capeSkinnedList.push(node);
          }
        }
      });

      const capeSims = [];
      if (window.CapeClothSim) {
        for (let i = 0; i < capeSkinnedList.length; i++) {
          const sim = new window.CapeClothSim(this.scene, sceneObj, capeSkinnedList[i]);
          const cMat = sim.getMaterial();
          if (cMat) {
            cMat.envMapIntensity = (cMat.name || '').includes('Hero_Hood_Interior') ? 0.16 : 1.18;
            if (cMat.map && !cMat.normalMap) {
              cMat.bumpMap = cMat.map;
              cMat.bumpScale = 0.016;
            }
            if (cMat.color) originalColors.set(cMat, cMat.color.clone());
          }
          sim.mesh.visible = false;
          capeSims.push(sim);
        }
      }

      return {
        model: sceneObj,
        clips: clips || [],
        originalColors,
        capeSims,
        capeSim: capeSims[0] || null,
        headBone,
        neckBone,
        spine1Bone,
        spine2Bone,
        hipsBone,
        leftUpLegBone,
        rightUpLegBone,
        leftLegBone,
        rightLegBone,
        leftArmBone,
        rightArmBone,
        leftForeArmBone,
        rightForeArmBone,
        leftHandBone,
        rightHandBone,
        leftPalmRefBone,
        rightPalmRefBone,
        leftIndex1Bone,
        leftMiddle1Bone,
        leftPinky1Bone,
        rightIndex1Bone,
        rightMiddle1Bone,
        rightPinky1Bone,
        leftFootBone,
        rightFootBone,
        leftToeBone,
        rightToeBone,
        fingerBones,
        eyeGlowMat,
        scarredHeadMesh,
      };
    }

    mountCharacterData(data) {
      this.restoreProceduralBones();
      if (this.heroModel) this.heroRoot.remove(this.heroModel);
      for (let i = 0; i < this.activeCapeSims.length; i++) {
        if (this.activeCapeSims[i].mesh) this.activeCapeSims[i].mesh.visible = false;
      }
      if (this.mixer) this.mixer.stopAllAction();

      this.heroModel = data.model;
      this.heroOriginalColors = data.originalColors;
      this.eyeGlowMat = data.eyeGlowMat || null;
      this.scarredHeadMesh = data.scarredHeadMesh || null;
      this.activeCapeSims = data.capeSims || (data.capeSim ? [data.capeSim] : []);
      this.activeCapeSim = this.activeCapeSims[0] || null;
      this.headBone = data.headBone || null;
      this.neckBone = data.neckBone || null;
      this.spine1Bone = data.spine1Bone || null;
      this.spine2Bone = data.spine2Bone || null;
      this.hipsBone = data.hipsBone || null;
      this.leftUpLegBone = data.leftUpLegBone || null;
      this.rightUpLegBone = data.rightUpLegBone || null;
      this.leftLegBone = data.leftLegBone || null;
      this.rightLegBone = data.rightLegBone || null;
      this.leftArmBone = data.leftArmBone || null;
      this.rightArmBone = data.rightArmBone || null;
      this.leftForeArmBone = data.leftForeArmBone || null;
      this.rightForeArmBone = data.rightForeArmBone || null;
      this.leftHandBone = data.leftHandBone || null;
      this.rightHandBone = data.rightHandBone || null;
      this.leftPalmRefBone = data.leftPalmRefBone || null;
      this.rightPalmRefBone = data.rightPalmRefBone || null;
      this.leftIndex1Bone = data.leftIndex1Bone || null;
      this.leftMiddle1Bone = data.leftMiddle1Bone || null;
      this.leftPinky1Bone = data.leftPinky1Bone || null;
      this.rightIndex1Bone = data.rightIndex1Bone || null;
      this.rightMiddle1Bone = data.rightMiddle1Bone || null;
      this.rightPinky1Bone = data.rightPinky1Bone || null;
      this.leftFootBone = data.leftFootBone || null;
      this.rightFootBone = data.rightFootBone || null;
      this.leftToeBone = data.leftToeBone || null;
      this.rightToeBone = data.rightToeBone || null;
      this.footCalibrated = false;
      this.footGroundAdjust = 0;
      this.footState = [{ wasAir: false, cd: 0 }, { wasAir: false, cd: 0 }];
      this.fingerBones = data.fingerBones || [];
      this.warmupPending = 0;
      this.proceduralSaves = [];
      this.headLookYaw = 0;
      this.headLookPitch = 0;

      this.heroRoot.add(this.heroModel);
      this._syncHeroSceneParent(this.menuMode ? this.menuScene : this.scene);
      for (let i = 0; i < this.activeCapeSims.length; i++) {
        if (this.activeCapeSims[i].mesh) this.activeCapeSims[i].mesh.visible = true;
      }

      this.mixer = new THREE.AnimationMixer(this.heroModel);
      this.actions = {};
      data.clips.forEach((clip) => {
        this.actions[clip.name] = this.mixer.clipAction(clip);
      });

      this.activeAction = null;
      this.activeAnimName = '';
      this.applyTint(this.currentTint);
      this.playAnim(this.isFlying && !this.menuMode ? 'Flight_Idle' : 'Idle', 0.12);

      // Inicializa posição da capa/cintura/capuz colada exatamente na pose atual (no Estúdio do Menu ou no Mapa)!
      if (this.menuMode) {
        this.heroRoot.position.set(0, 0, 0);
        this.heroRoot.rotation.set(0, Math.PI, 0);
      } else {
        this.applyHeroTransform();
      }
      this.heroRoot.updateMatrixWorld(true);
      if (this.mixer) this.mixer.update(0.001);
      const capePos = this.menuMode ? new THREE.Vector3(0, 0, 0) : this.pos;
      for (let i = 0; i < this.activeCapeSims.length; i++) {
        this.activeCapeSims[i].resetToPose(capePos);
      }
      if (this._syncMenuReadout) this._syncMenuReadout();
    }

    applyTint(tintKey) {
      this.currentTint = tintKey;
      document.querySelectorAll('.tint-swatch').forEach((s) => {
        s.classList.toggle('active', s.dataset.tint === tintKey);
      });
      if (!this.heroOriginalColors) return;
      const targetColor = TINT_PRESETS[tintKey];
      this.heroOriginalColors.forEach((origCol, mat) => {
        if (!targetColor) mat.color.copy(origCol);
        else mat.color.copy(origCol).lerp(targetColor, 0.58);
      });
    }

    loadCustomUploadedModel(file) {
      const ext = file.name.split('.').pop().toLowerCase();
      const url = URL.createObjectURL(file);
      if (this.hudChar) this.hudChar.textContent = `Importando ${file.name}...`;

      const onLoaded = (obj, anims) => {
        URL.revokeObjectURL(url);
        const box = new THREE.Box3().setFromObject(obj);
        const h = Math.max(0.05, box.max.y - box.min.y);
        obj.scale.multiplyScalar(1.82 / h);
        obj.updateMatrixWorld(true);
        const box2 = new THREE.Box3().setFromObject(obj);
        const cx = 0.5 * (box2.min.x + box2.max.x);
        const cz = 0.5 * (box2.min.z + box2.max.z);
        obj.position.set(obj.position.x - cx, obj.position.y - box2.min.y, obj.position.z - cz);

        let useClips = (anims && anims.length > 2) ? anims : this.referenceClips;
        const boneNames = new Set();
        obj.traverse((n) => {
          if (n.isBone) {
            if (/^mixamorig\d+:/.test(n.name)) n.name = n.name.replace(/^mixamorig\d+:/, 'mixamorig:');
            boneNames.add(n.name);
          }
        });
        if (useClips === this.referenceClips) {
          useClips = this.referenceClips.map((c) => {
            const tracks = c.tracks.filter((tr) => {
              const b = tr.name.split('.')[0];
              if (!boneNames.has(b)) return false;
              if (tr.name.endsWith('.position') && !b.toLowerCase().includes('hips')) return false;
              return true;
            });
            return new THREE.AnimationClip(c.name, c.duration, tracks);
          });
        }

        const data = this.prepareModel(obj, useClips);
        this.currentCharId = 'custom_' + file.name;
        document.querySelectorAll('.char-card').forEach((btn) => btn.classList.remove('active'));
        this.mountCharacterData(data);
        if (this.hudChar) this.hudChar.textContent = `Custom: ${file.name.slice(0, 18)}`;
      };

      if (ext === 'fbx') this.fbxLoader.load(url, (fbx) => onLoaded(fbx, fbx.animations));
      else this.gltfLoader.load(url, (gltf) => onLoaded(gltf.scene, gltf.animations));
    }

    // ==========================================================
    // ANIMAÇÕES
    // ==========================================================
    playAnim(name, fade = 0.16, loopMode = THREE.LoopRepeat, timeScale = 1.0) {
      if (!this.mixer) return;
      const next = this.actions[name] || this.actions['Idle'];
      if (!next) return;

      if (this.activeAnimName === name && this.activeAction === next) {
        next.setEffectiveTimeScale(timeScale);
        if (!next.isRunning()) next.play();
        return;
      }

      const prev = this.activeAction;
      this.activeAction = next;
      this.activeAnimName = name;

      next.reset();
      next.enabled = true;
      next.setLoop(loopMode, loopMode === THREE.LoopOnce ? 1 : Infinity);
      next.clampWhenFinished = (loopMode === THREE.LoopOnce);
      next.setEffectiveTimeScale(timeScale);
      next.setEffectiveWeight(1.0);

      if (prev && prev !== next) prev.crossFadeTo(next, fade, false);
      else next.fadeIn(fade);
      next.play();

      if (this.hudAnim) this.hudAnim.textContent = name.toUpperCase();
      document.querySelectorAll('.anim-pill').forEach((p) => {
        p.classList.toggle('active', p.dataset.preview === name);
      });
    }

    // ==========================================================
    // CONTROLES DE VOO HEROICFLIGHT & POUSO
    // ==========================================================
    toggleFlight(forceState = null) {
      const nextFly = forceState !== null ? forceState : !this.isFlying;
      if (nextFly === this.isFlying) return;

      this.previewClip = null;
      this.isFlying = nextFly;

      if (this.isFlying) {
        const gY = getGroundHeight(this.pos.x, this.pos.z, this.pos.y);
        const altAbove = this.pos.y - gY;
        this.isGrounded = false;
        this.actionLockTimer = 0;
        this.vel.y = Math.max(this.vel.y, 12.0);
        this.peakAirY = this.pos.y + 4;
        // Ao pular para voar perto do solo: levanta forte coluna de poeira pra cima e pedrinhas 3D!
        if (altAbove < 5.8) {
          const nearFactor = THREE.MathUtils.clamp(1.0 - altAbove / 6.2, 0.45, 1.15);
          if (this.flightFX && this.flightFX.triggerFlightTakeoff) {
            this.flightFX.triggerFlightTakeoff(new THREE.Vector3(this.pos.x, gY, this.pos.z), nearFactor);
          }
          if (this.laserFX && this.laserFX.playTakeoffBoom) this.laserFX.playTakeoffBoom();
          _heroFwd.set(Math.sin(this.heroYaw), 0, Math.cos(this.heroYaw)).normalize();
          for (let i = 0; i < this.activeCapeSims.length; i++) {
            this.activeCapeSims[i].triggerImpulse(5.8 * nearFactor, 2.6, _heroFwd);
          }
          this.shakeTrauma = Math.max(this.shakeTrauma, 0.44 * nearFactor);
        }
        const movingNow = Boolean(this.keys['KeyW'] || this.keys['KeyS'] || this.keys['KeyA'] || this.keys['KeyD']);
        this.playAnim(movingNow ? 'Flight_Hover' : 'Flight_Idle', 0.16);
        this.updateModeBadge();
      } else {
        const gY = getGroundHeight(this.pos.x, this.pos.z, this.pos.y);
        const hSpd = Math.hypot(this.vel.x, this.vel.z);
        if (this.pos.y - gY < 2.6 && hSpd < 16 && this.vel.y > -10) {
          this.softLandingTouchdown();
        } else {
          this.startHeroLanding();
        }
      }
    }

    // Pouso suave voando lentamente até o solo: toca o chão andando/parando sem impacto brusco + leve poeira em volta!
    softLandingTouchdown() {
      const gY = getGroundHeight(this.pos.x, this.pos.z, this.pos.y);
      this.isFlying = false;
      this.isInvertedFlight = false;
      if (Math.cos(this.camPitch) < 0) {
        this.camYaw += Math.PI;
        this.camPitch = THREE.MathUtils.clamp(Math.PI - this.camPitch, -1.42, 1.46);
      } else {
        this.camPitch = THREE.MathUtils.clamp(this.camPitch, -1.42, 1.46);
      }
      this.isGrounded = true;
      this.actionLockTimer = 0;
      this.pos.y = gY;
      this.vel.y = 0;
      // Preserva impulso horizontal suave para entrar andando fluido!
      const hSpd = Math.hypot(this.vel.x, this.vel.z);
      if (hSpd > 6.8) {
        const sc = 6.8 / hSpd;
        this.vel.x *= sc;
        this.vel.z *= sc;
      }
      this.peakAirY = gY;
      this.visualPitch = 0;
      this.visualRoll = 0;
      this.flightCurve = 0;
      if (this.flightFX && this.flightFX.spawnSoftTouchdownDust) {
        this.flightFX.spawnSoftTouchdownDust(this.pos, this.vel);
      }
      // Se pousar diretamente em cima de pedras do chão, parte elas sob os pés do herói!
      if (this.desertWorld && this.desertWorld.shatterBouldersAtLanding) {
        const brokenB = this.desertWorld.shatterBouldersAtLanding(this.pos, 1.85, 0.85, this.getRockDestructCallbacks());
        if (brokenB > 0) {
          const newG = getGroundHeight(this.pos.x, this.pos.z, this.pos.y);
          this.pos.y = newG;
          this.peakAirY = newG;
        }
      }
      if (this.laserFX && this.laserFX.playFootstep) this.laserFX.playFootstep(0.75);
      this.stepThumpVel = Math.min(this.stepThumpVel, -0.45);
      this.playAnim(hSpd > 4.2 ? 'Run_Fwd' : (hSpd > 0.6 ? 'Walk_Fwd' : 'Idle'), 0.16);
      this.updateModeBadge();
    }

    startHeroLanding() {
      this.isFlying = false;
      this.isSupersonic2 = false;
      this.isInvertedFlight = false;
      if (Math.cos(this.camPitch) < 0) {
        this.camYaw += Math.PI;
        this.camPitch = THREE.MathUtils.clamp(Math.PI - this.camPitch, -1.42, 1.46);
      } else {
        this.camPitch = THREE.MathUtils.clamp(this.camPitch, -1.42, 1.46);
      }
      this.actionLockTimer = 1.15;
      this.visualPitch = 0;
      this.visualRoll = 0;
      this.flightCurve = 0;
      const gY = getGroundHeight(this.pos.x, this.pos.z, this.pos.y);
      this.landingDropHeight = Math.max(this.peakAirY - gY, this.pos.y - gY, 5.0);
      const impactScale = THREE.MathUtils.clamp(0.75 + Math.pow(Math.max(0, this.landingDropHeight - 4.0) / 28.0, 0.62) * 1.15, 0.75, 2.95);
      if (this.pos.y - gY > 1.2) {
        this.vel.set(0, -Math.min(72, 34 + this.landingDropHeight * 0.25), 0);
      } else {
        this.pos.y = gY;
        this.vel.set(0, 0, 0);
        this.isGrounded = true;
        this.triggerLandingShockwave(impactScale);
      }
      this.playAnim('Hero_Land', 0.12, THREE.LoopOnce, 0.95);
      this.updateModeBadge();
    }

    triggerAirDodge(dirSign) {
      if (!this.isFlying || this.actionLockTimer > 0) return;
      this.actionLockTimer = 0.55;
      const right = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw)).normalize();
      this.vel.addScaledVector(right, dirSign * 24);
      this.playAnim(dirSign < 0 ? 'Flight_DodgeL' : 'Flight_DodgeR', 0.10, THREE.LoopOnce, 1.35);
    }

    toggleSupersonic2(forceState = null) {
      // Montado no Dragão: ativa o Voo Supersônico do Dragão (idle pairando no ar -> impulso explosivo!)
      if (this.dragonSystem && this.dragonSystem.isMounted && this.dragonSystem.toggleSupersonicFlight) {
        const activeD = this.dragonSystem.toggleSupersonicFlight(forceState);
        const btnS2 = document.getElementById('btn-supersonic2');
        if (btnS2) btnS2.classList.toggle('active', activeD);
        return;
      }
      const next = forceState !== null ? Boolean(forceState) : !this.isSupersonic2;
      if (next && !this.isFlying) {
        this.toggleFlight(true);
      }
      const was = this.isSupersonic2;
      this.isSupersonic2 = next && this.isFlying;
      if (this.isSupersonic2 && !was) {
        const dir = this.vel.lengthSq() > 1
          ? this.vel.clone().normalize()
          : new THREE.Vector3(-Math.cos(this.camPitch) * Math.sin(this.camYaw), -Math.sin(this.camPitch), -Math.cos(this.camPitch) * Math.cos(this.camYaw)).normalize();
        if (this.flightFX && this.flightFX.triggerSupersonic2Boom) {
          this.flightFX.triggerSupersonic2Boom(this.pos, dir);
        }
        if (this.laserFX && this.laserFX.playTakeoffBoom) this.laserFX.playTakeoffBoom();
        this.shakeTrauma = Math.max(this.shakeTrauma, 0.78);
        this.stretchBurst = 1.35;
      }
      const btnS2 = document.getElementById('btn-supersonic2');
      if (btnS2) btnS2.classList.toggle('active', this.isSupersonic2);
      this.updateModeBadge();
    }

    toggleSpaceOrbit() {
      if (this.pos.y < 1800) {
        if (this.ensureIoMoonLoaded) this.ensureIoMoonLoaded();
        if (this.ensureJupiterSystems) this.ensureJupiterSystems(true);
        // CUTSCENE CINEMATOGRÁFICA DE ASCENSÃO ESPACIAL (v102): câmera bem atrás dele subindo até o espaço, revelando Júpiter à frente e ficando parado flutuando até o usuário mover!
        this.previewClip = null;
        this.isFlying = true;
        this.isGrounded = false;
        this.actionLockTimer = 0;
        this.orbitFloatHold = false;
        this.jupEntryCut = null;
        this.spaceAscentCut = {
          active: true,
          elapsed: 0,
          duration: 3.1,
          startPos: this.pos.clone(),
          endPos: new THREE.Vector3(0, 2950, 0),
          startYaw: this.heroYaw,
        };
        this.isSupersonic2 = false;
        this.vel.set(0, 65, 0);
        this.playAnim('Flight_Fast', 0.14);
        if (this.flightFX && this.flightFX.triggerCinematicLanding) this.flightFX.triggerCinematicLanding(this.pos, 2.2);
        if (this.laserFX && this.laserFX.playTakeoffBoom) this.laserFX.playTakeoffBoom();
        this.shakeTrauma = Math.max(this.shakeTrauma, 0.72);
      } else {
      // Retorna suavemente para o deserto!
        this.spaceAscentCut = null;
        this.jupEntryCut = null;
        this.inJupiterInteriorSession = false;
        this.orbitFloatHold = false;
        this.inDeepSpace = false;
        this.isSupersonic2 = false;
        this.isFlying = false;
        this.isGrounded = true;
        this.pos.set(0, getGroundHeight(0, 0, 0), 0);
        this.vel.set(0, 0, 0);
        this.heroYaw = Math.PI;
        this.camYaw = 0;
        this.camPitch = 0.22;
        this.camInitialized = false;
        this.playAnim('Idle', 0.16);
      }
      const btnOrb = document.getElementById('btn-orbit');
      if (btnOrb) btnOrb.classList.toggle('active', Boolean(this.inDeepSpace || (this.spaceAscentCut && this.spaceAscentCut.active)));
      if (this.solarZoom && this.solarZoom.active) this.solarZoom.cancelImmediate();
      this.updateModeBadge();
    }

    // SUPER ZOOM CINEMATOGRÁFICO EM DIREÇÃO AO SOL -> VIAGEM ESPACIAL -> TERRA 4K & LUA ESCURA (tecla Z ou botão!)
    toggleSolarZoom() {
      if (!this.solarZoom) return;
      if (this.solarZoom.active && !this.solarZoom.returning) {
        this.solarZoom.stopSmooth();
      } else {
        this.laserToggle = false;
        this.laserMouseHeld = false;
        this.solarZoom.start(this.camera.position, this.camera.quaternion, this.camera.fov);
      }
      const btnZ = document.getElementById('btn-solar-zoom');
      if (btnZ) btnZ.classList.toggle('active', Boolean(this.solarZoom.active && !this.solarZoom.returning));
      this.updateModeBadge();
    }

    // TRANSIÇÃO CINEMATOGRÁFICA MERGULHANDO NA ATMOSFERA DE JÚPITER (tecla J)!
    enterJupiterInterior() {
      if (!this.jupSpaceCenter) return;
      if (this.ensureIoMoonLoaded) this.ensureIoMoonLoaded();
      if (this.ensureJupiterSystems) this.ensureJupiterSystems(true);
      this.previewClip = null;
      this.spaceAscentCut = null;
      this.orbitFloatHold = false;
      this.jupCloudBurstTimer = 0;
      this.inDeepSpace = true;
      this.inJupiterInteriorSession = true;
      this.isFlying = true;
      this.isGrounded = false;
      this.isSupersonic2 = false;
      const jc = this.jupSpaceCenter;
      const jr = this.jupSpaceRad || 10200;
      const startP = new THREE.Vector3(jc.x, jc.y + 420, jc.z + jr + 1650);
      const endP   = new THREE.Vector3(jc.x, jc.y + 80,  jc.z + jr - 620);
      this.pos.copy(startP);
      this.vel.set(0, -18, -95);
      this.heroYaw = Math.PI;
      this.camYaw = 0.0;
      this.camPitch = 0.06;
      this.camInitialized = false;
      this.jupEntryCut = {
        active: true,
        elapsed: 0,
        duration: 2.65,
        startPos: startP,
        endPos: endP,
      };
      if (this.jupiterAtmo && this.jupiterAtmo.resetStormLayout) this.jupiterAtmo.resetStormLayout();
      if (this.krazothBoss && this.krazothBoss.preload) this.krazothBoss.preload();
      this.playAnim('Flight_Fast', 0.14);
      if (this.laserFX && this.laserFX.playTakeoffBoom) this.laserFX.playTakeoffBoom();
      this.shakeTrauma = Math.max(this.shakeTrauma, 0.58);
      this.updateModeBadge();
    }

    teleportToSandstorm() {
      this.previewClip = null;
      this.inDeepSpace = false;
      this.inJupiterInteriorSession = false;
      this.isSupersonic2 = false;
      this.isFlying = false;
      this.isGrounded = true;
      this.actionLockTimer = 0;
      // Posiciona de frente para a nova Tempestade de Areia em (+2250, +1950) Sudeste — BEM LONGE e oposta a Júpiter!
      const st = (this.desertWorld && this.desertWorld.stormOrigin) ? this.desertWorld.stormOrigin : { x: 2250, z: 1950 };
      const sx = st.x - 360, sz = st.z - 320;
      this.pos.set(sx, getGroundHeight(sx, sz, 20), sz);
      this.vel.set(0, 0, 0);
      this.heroYaw = Math.atan2(st.x - sx, st.z - sz);
      this.camYaw = Math.atan2(-(st.x - sx), -(st.z - sz));
      this.camPitch = 0.08;
      this.camInitialized = false;
      this.playAnim('Idle', 0.15);
      for (let i = 0; i < this.activeCapeSims.length; i++) this.activeCapeSims[i].resetToPose(this.pos);
      this.updateModeBadge();
    }

    teleportToVolcano() {
      this.previewClip = null;
      this.inDeepSpace = false;
      this.inJupiterInteriorSession = false;
      this.isSupersonic2 = false;
      this.isFlying = false;
      this.isGrounded = true;
      this.actionLockTimer = 0;
      // Posição cinematográfica na planície plana olhando o Mega Vulcão (760m) + Bolhas/Espuma + Mar de Enxofre à direita + Júpiter!
      const vc = (this.ioVolcano && this.ioVolcano.center) ? this.ioVolcano.center : { x: 1850, z: -980 };
      const sx = vc.x - 1220, sz = vc.z + 1040;
      this.pos.set(sx, getGroundHeight(sx, sz, 40), sz);
      this.vel.set(0, 0, 0);
      this.heroYaw = Math.atan2(vc.x - sx, vc.z - sz);
      this.camYaw = Math.atan2(-(vc.x - sx), -(vc.z - sz));
      this.camPitch = 0.08;
      this.camInitialized = false;
      this.playAnim('Idle', 0.15);
      for (let i = 0; i < this.activeCapeSims.length; i++) this.activeCapeSims[i].resetToPose(this.pos);
      this.updateModeBadge();
    }

    triggerDragonSummon() {
      if (!this.dragonSystem || this.inDeepSpace) return;
      const res = this.dragonSystem.summonOrDismiss(this.pos, this.heroYaw, this.fbxLoader);
      if (this.hudChar) {
        if (res === 'loading') this.hudChar.textContent = 'Chamando Dragão (carregando)...';
        else if (res === 'summoning') this.hudChar.textContent = 'Dragão Descendo do Céu!';
        else if (res === 'dismissing') this.hudChar.textContent = 'Dragão Decolando!';
      }
    }

    teleportToCreatures() {
      if (!this.creatureHerds) return;
      const target = this.creatureHerds.getNearestHerdTarget(this.pos);
      if (!target) return;
      this.previewClip = null;
      this.inDeepSpace = false;
      this.isSupersonic2 = false;
      this.isFlying = false;
      this.isGrounded = true;
      this.actionLockTimer = 0;
      const standDist = (target.colR || 7.0) + 17.5;
      const sideAng = target.yaw + 0.72;
      const offX = target.x + Math.sin(sideAng) * standDist;
      const offZ = target.z + Math.cos(sideAng) * standDist;
      this.pos.set(offX, getGroundHeight(offX, offZ, 10), offZ);
      this.vel.set(0, 0, 0);
      this.heroYaw = Math.atan2(target.x - offX, target.z - offZ);
      this.camYaw = Math.atan2(-(target.x - offX), -(target.z - offZ));
      this.camPitch = 0.12;
      this.camInitialized = false;
      this.playAnim('Idle', 0.15);
      for (let i = 0; i < this.activeCapeSims.length; i++) this.activeCapeSims[i].resetToPose(this.pos);
      this.updateModeBadge();
    }

    updateModeBadge() {
      if (!this.hudMode || !this.stateDot) return;
      if (this.solarZoom && this.solarZoom.active && !this.solarZoom.returning) {
        this.hudMode.textContent = 'SUPER ZOOM ESPACIAL • SOL, TERRA & LUA';
        this.hudMode.className = 'accent-cyan';
        this.stateDot.style.background = '#60a5fa';
        return;
      }
      if (this.jupiterAtmo && this.jupiterAtmo.interiorBlend > 0.35) {
        this.hudMode.textContent = 'INTERIOR DE JÚPITER • TEMPESTADE DE TORNADOS';
        this.hudMode.className = 'accent-red';
        this.stateDot.style.background = '#f97316';
        return;
      }
      if (this.spaceBlend > 0.65) {
        this.hudMode.textContent = this.isSupersonic2
          ? 'ÓRBITA ESPACIAL • SUPERSÔNICO 2'
          : 'ÓRBITA ESPACIAL (FORA DO PLANETA)';
        this.hudMode.className = this.isSupersonic2 ? 'accent-red' : 'accent-amber';
        this.stateDot.style.background = this.isSupersonic2 ? '#ef4444' : '#f59e0b';
        this.stateDot.style.boxShadow = this.isSupersonic2 ? '0 0 10px #ef4444' : '0 0 8px #f59e0b';
      } else if (this.isFlying && this.isSupersonic2) {
        this.hudMode.textContent = 'SUPERSÔNICO 2 (MACH 2 VERMELHO)';
        this.hudMode.className = 'accent-red';
        this.stateDot.style.background = '#ef4444';
        this.stateDot.style.boxShadow = '0 0 10px #ef4444';
      } else if (this.isFlying) {
        this.hudMode.textContent = this.isInvertedFlight
          ? 'VOO INVERTIDO (PONTA-CABEÇA 360°)'
          : 'VOO HEROICFLIGHT (SUPERMAN)';
        this.hudMode.className = 'accent-amber';
        this.stateDot.style.background = '#f59e0b';
        this.stateDot.style.boxShadow = '0 0 8px #f59e0b';
      } else {
        this.hudMode.textContent = this.strafeMode ? 'SOLO (8 DIREÇÕES MIXAMO)' : 'SOLO (LIVRE 360°)';
        this.hudMode.className = 'accent-cyan';
        this.stateDot.style.background = '#22c55e';
        this.stateDot.style.boxShadow = '0 0 8px #22c55e';
      }
    }

    // ==========================================================
    // ENTRADAS (AUTO CURSOR OCULTO 360° + TECLADO + UI)
    // ==========================================================
    request360Lock() {
      if (this.menuMode) return;
      if (!this.pointerLocked && this.wrap && this.wrap.requestPointerLock) {
        try {
          const p = this.wrap.requestPointerLock();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (_) {}
      }
    }

    triggerPulseShock(strength, dur, worldOrigin) {
      this.pulseShockStrength = Math.max(this.pulseShockStrength || 0, strength || 0.9);
      this.pulseShockDur = dur || 0.28;
      this.pulseShockTimer = this.pulseShockDur;
      if (!this.pulseShockCenter) this.pulseShockCenter = new THREE.Vector2(0.5, 0.5);
      if (worldOrigin && this.camera) {
        const p = worldOrigin.clone();
        p.y += 1.25;
        p.project(this.camera);
        this.pulseShockCenter.set(
          THREE.MathUtils.clamp(p.x * 0.5 + 0.5, 0.12, 0.88),
          THREE.MathUtils.clamp(p.y * 0.5 + 0.5, 0.12, 0.88)
        );
      } else {
        this.pulseShockCenter.set(0.5, 0.5);
      }
    }

    async exitMainMenu() {
      if (!this.menuMode || this.worldInitializing) return;
      const btnStart = document.getElementById('btn-menu-start');
      const wpBox    = document.getElementById('menu-world-progress');

      // Na 1ª vez que clicar em INICIAR JOGO, constrói e compila o mapa 3D completo sob demanda!
      if (!this.worldInitialized) {
        if (btnStart) btnStart.classList.add('is-busy');
        if (wpBox) wpBox.classList.remove('hidden');
        // Aguarda o personagem inicial se ainda estiver finalizando o download (caso clique nos 1ºs ms!)
        let waitMs = 0;
        while (!this.heroModel && waitMs < 8000) {
          this.setLoading(6, 'Sincronizando modelo do herói...');
          await new Promise((r) => setTimeout(r, 60));
          waitMs += 60;
        }
        await this.initWorldMap();
        if (btnStart) btnStart.classList.remove('is-busy');
        if (wpBox) wpBox.classList.add('hidden');
      } else {
        // Mapa já pronto em memória -> retorno INSTANTÂNEO (0ms!) para onde o jogador estava!
        this._syncHeroSceneParent(this.scene);
        if (this._savedWorldPos) {
          this.pos.copy(this._savedWorldPos);
          this.heroYaw = this._savedWorldYaw !== undefined ? this._savedWorldYaw : Math.PI;
        }
        this.applyHeroTransform();
        for (let i = 0; i < this.activeCapeSims.length; i++) {
          this.activeCapeSims[i].resetToPose(this.pos);
        }
      }

      this.menuMode = false;
      this.menuBlend = 0.0;
      if (this.renderer) this.renderer.toneMappingExposure = 0.96;
      const overlay = document.getElementById('main-menu-overlay');
      if (overlay) overlay.classList.add('menu-hidden');
      const setPanel = document.getElementById('menu-settings-panel');
      const navMain = document.getElementById('menu-nav-main');
      const storyNotice = document.getElementById('menu-story-notice');
      if (setPanel) setPanel.classList.add('hidden');
      if (navMain) navMain.classList.remove('hidden');
      if (storyNotice) storyNotice.classList.add('hidden');
      document.body.classList.remove('in-main-menu');
      if (!this.audioMuted && this.laserFX && this.laserFX.ensureAudio) this.laserFX.ensureAudio();
      this.camYaw = this.heroYaw - Math.PI;
      this.camPitch = 0.20;
      this.camInitialized = false;
      setTimeout(() => {
        if (!this.menuMode) this.request360Lock();
      }, 220);
    }

    enterMainMenu() {
      if (this.worldInitialized) {
        this._savedWorldPos = this.pos.clone();
        this._savedWorldYaw = this.heroYaw;
      }
      this.menuMode = true;
      this.menuBlend = 1.0;
      this.keys = {};
      this.laserMouseHeld = false;
      this.laserToggle = false;
      this.isLaserFiring = false;
      this.isDragging = false;
      if (this.pointerLocked && document.exitPointerLock) {
        try { document.exitPointerLock(); } catch (_) {}
      }
      // Isola o herói de volta no Estúdio Dark separado (pausa 100% do mapa -> 0 custo de GPU!)
      this._syncHeroSceneParent(this.menuScene);
      if (this.heroRoot) {
        this.heroRoot.position.set(0, 0, 0);
        this.heroRoot.rotation.set(0, Math.PI, 0);
        this.heroRoot.visible = true;
      }
      for (let i = 0; i < this.activeCapeSims.length; i++) {
        this.activeCapeSims[i].resetToPose(new THREE.Vector3(0, 0, 0));
      }
      if (this.renderer) this.renderer.toneMappingExposure = 0.86;
      const startLbl = document.querySelector('#btn-menu-start .menu-btn-label');
      const startDesc = document.querySelector('#btn-menu-start .menu-btn-desc');
      if (this.worldInitialized && startLbl) {
        startLbl.textContent = 'CONTINUAR JOGO';
        if (startDesc) startDesc.textContent = 'Retornar imediatamente ao campo';
      }
      const panel = document.getElementById('selector-panel');
      const gearBtn = document.getElementById('btn-toggle-panel');
      if (panel) panel.classList.add('collapsed');
      if (gearBtn) gearBtn.classList.remove('active');
      const overlay = document.getElementById('main-menu-overlay');
      if (overlay) overlay.classList.remove('menu-hidden');
      document.body.classList.add('in-main-menu');
      this._syncMenuReadout();
    }

    _syncMenuReadout() {
      const el = document.getElementById('menu-char-readout');
      const entry = CHARACTER_CATALOG[this.currentCharId];
      if (el && entry) {
        el.textContent = `${entry.name.toUpperCase()} • SÍMBOLO ATIVO`;
      }
      document.querySelectorAll('.menu-char-pill').forEach((b) => {
        b.classList.toggle('active', b.dataset.menuChar === this.currentCharId);
      });
    }

    applyQualityPreset(preset) {
      this.qualityPreset = preset || 'high';
      const scaleMap = { high: 1.0, balanced: 0.85, performance: 0.72 };
      const targetScale = scaleMap[this.qualityPreset] || 1.0;
      this.renderScale = targetScale;
      if (this.renderer) {
        const dprCap = this.qualityPreset === 'high' ? 1.15 : (this.qualityPreset === 'balanced' ? 1.0 : 0.88);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, dprCap) * targetScale);
        this.renderer.setSize(window.innerWidth, window.innerHeight);
      }
      document.querySelectorAll('#menu-quality-row .menu-seg-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.quality === this.qualityPreset);
      });
    }

    setAudioMuted(muted) {
      this.audioMuted = Boolean(muted);
      const btn = document.getElementById('btn-menu-audio');
      if (btn) {
        btn.classList.toggle('active', !this.audioMuted);
        btn.textContent = this.audioMuted ? 'MUDO' : 'LIGADO';
      }
      if (this.laserFX && this.laserFX.audioCtx) {
        if (this.audioMuted && this.laserFX.audioCtx.state === 'running') {
          this.laserFX.audioCtx.suspend().catch(() => {});
        } else if (!this.audioMuted && this.laserFX.audioCtx.state === 'suspended') {
          this.laserFX.audioCtx.resume().catch(() => {});
        }
      }
      if (this.krazothBoss && this.krazothBoss.setAudioMuted) {
        this.krazothBoss.setAudioMuted(this.audioMuted);
      }
    }

    initInputAndUI() {
      // Eventos do Menu Principal Dark Vermelho/Preto Tático
      const btnMenuStart = document.getElementById('btn-menu-start');
      if (btnMenuStart) btnMenuStart.addEventListener('click', () => this.exitMainMenu());

      const btnMenuStory = document.getElementById('btn-menu-story');
      const storyNotice = document.getElementById('menu-story-notice');
      if (btnMenuStory && storyNotice) {
        btnMenuStory.addEventListener('click', () => {
          storyNotice.classList.toggle('hidden');
        });
      }

      const btnMenuSettings = document.getElementById('btn-menu-settings');
      const btnMenuSettingsClose = document.getElementById('btn-menu-settings-close');
      const menuNavMain = document.getElementById('menu-nav-main');
      const menuSettingsPanel = document.getElementById('menu-settings-panel');
      if (btnMenuSettings && menuSettingsPanel && menuNavMain) {
        btnMenuSettings.addEventListener('click', () => {
          menuNavMain.classList.add('hidden');
          if (storyNotice) storyNotice.classList.add('hidden');
          menuSettingsPanel.classList.remove('hidden');
          this._syncMenuReadout();
        });
      }
      if (btnMenuSettingsClose && menuSettingsPanel && menuNavMain) {
        btnMenuSettingsClose.addEventListener('click', () => {
          menuSettingsPanel.classList.add('hidden');
          menuNavMain.classList.remove('hidden');
        });
      }

      document.querySelectorAll('#menu-quality-row .menu-seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => this.applyQualityPreset(btn.dataset.quality));
      });

      const sensRange = document.getElementById('menu-sens-range');
      const sensVal = document.getElementById('menu-sens-val');
      if (sensRange) {
        sensRange.addEventListener('input', () => {
          this.mouseSensitivity = parseFloat(sensRange.value) || 1.0;
          if (sensVal) sensVal.textContent = this.mouseSensitivity.toFixed(2) + 'x';
        });
      }

      const btnMenuAudio = document.getElementById('btn-menu-audio');
      if (btnMenuAudio) {
        btnMenuAudio.addEventListener('click', () => this.setAudioMuted(!this.audioMuted));
      }

      document.querySelectorAll('#menu-char-row .menu-char-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cid = btn.dataset.menuChar;
          if (!cid) return;
          if (cid === 'hero_scarred') { this.bodyDamage = 1.0; this.regenActive = false; }
          else if (cid === 'hero_original') { this.bodyDamage = 0.0; this.regenActive = false; }
          this.loadCharacter(cid);
          this._syncMenuReadout();
        });
      });

      const btnOpenMenu = document.getElementById('btn-open-menu');
      if (btnOpenMenu) btnOpenMenu.addEventListener('click', () => this.enterMainMenu());

      window.addEventListener('keydown', (e) => {
        if (this.menuMode) {
          if (e.code === 'Escape' && menuSettingsPanel && !menuSettingsPanel.classList.contains('hidden')) {
            menuSettingsPanel.classList.add('hidden');
            if (menuNavMain) menuNavMain.classList.remove('hidden');
          } else if (e.code === 'Enter' && (!menuSettingsPanel || menuSettingsPanel.classList.contains('hidden'))) {
            this.exitMainMenu();
          }
          return;
        }
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        const firstDown = !this.keys[e.code];
        this.keys[e.code] = true;

        if (e.code === 'Tab') {
          e.preventDefault();
          if (this.pointerLocked) document.exitPointerLock();
          else this.request360Lock();
          return;
        }

        if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight'].includes(e.code)) {
          this.previewClip = null;
        }

        if (firstDown && e.code === 'Space') {
          // MONTADO NO DRAGÃO: Espaço no chão DECOLA imediatamente com o Dragão (não ativa pulo/voo do herói!)
          if (this.dragonSystem && this.dragonSystem.isMounted) {
            if (!this.dragonSystem.isMountedFlying) {
              this.dragonSystem.requestMountedTakeoff();
              this.shakeTrauma = Math.max(this.shakeTrauma, 0.75);
              this.showActionToast('Dragão nos Céus! WASD/Mouse voar • Espaço subir • Ctrl/C mergulhar • Shift turbo • L/RMB fogo!');
            }
            return;
          }
          const now = performance.now() * 0.001;
          if (now - this.lastSpaceTap < 0.30) {
            this.toggleFlight();
            this.lastSpaceTap = -10;
          } else {
            this.lastSpaceTap = now;
            if (!this.isFlying && this.isGrounded && this.actionLockTimer <= 0) {
              const fIn = (this.keys['KeyW'] ? 1 : 0) - (this.keys['KeyS'] ? 1 : 0);
              const rIn = (this.keys['KeyD'] ? 1 : 0) - (this.keys['KeyA'] ? 1 : 0);
              const shift = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
              const gSpd = Math.hypot(this.vel.x, this.vel.z);
              const isBwdJump = fIn < -0.25 && Boolean(this.actions['Jump_Bwd']);
              const isRunJump = !isBwdJump && (gSpd > 2.8 || (shift && (fIn > 0.1 || Math.abs(rIn) > 0.1))) && Boolean(this.actions['Jump_Run']);

              if (isBwdJump) {
                this.vel.y = 8.9;
                const bwdX = Math.sin(this.camYaw);
                const bwdZ = Math.cos(this.camYaw);
                const curBwd = this.vel.x * bwdX + this.vel.z * bwdZ;
                if (curBwd < 5.6) {
                  this.vel.x += bwdX * (5.6 - curBwd);
                  this.vel.z += bwdZ * (5.6 - curBwd);
                }
                this.jumpAnimTimer = 0.78;
                this.playAnim('Jump_Bwd', 0.05, THREE.LoopOnce, 1.05);
              } else if (isRunJump) {
                this.vel.y = 9.9;
                if (fIn > 0.1 && gSpd < 7.8) {
                  const fwdX = -Math.sin(this.camYaw);
                  const fwdZ = -Math.cos(this.camYaw);
                  this.vel.x = fwdX * 8.2;
                  this.vel.z = fwdZ * 8.2;
                }
                this.jumpAnimTimer = 0.84;
                this.playAnim('Jump_Run', 0.04, THREE.LoopOnce, 1.04);
              } else {
                this.vel.y = 9.4;
                this.jumpAnimTimer = 0.72;
                this.playAnim('Jump', 0.06, THREE.LoopOnce, 1.05);
              }
              this.isGrounded = false;
              this.peakAirY = this.pos.y;
              this.triggerJumpFootSand(true);
              if (this.flightFX && this.flightFX.spawnJumpTakeoff) this.flightFX.spawnJumpTakeoff(this.pos);
              if (this.laserFX && this.laserFX.playFootstep) this.laserFX.playFootstep(0.85);
            }
          }
        }

        if (firstDown && e.code === 'KeyF') this.toggleFlight();
        if (firstDown && e.code === 'KeyX') this.toggleSupersonic2();
        if (firstDown && e.code === 'KeyO') this.toggleSpaceOrbit();
        if (firstDown && e.code === 'KeyJ') this.enterJupiterInterior();
        if (firstDown && e.code === 'KeyZ') this.toggleSolarZoom();
        if (firstDown && e.code === 'KeyT') this.teleportToSandstorm();
        if (firstDown && e.code === 'KeyU') this.teleportToVolcano();
        if (firstDown && e.code === 'KeyN') this.triggerDragonSummon();
        if (firstDown && e.code === 'KeyB') this.teleportToCreatures();
        if (firstDown && e.code === 'KeyK') this.triggerSuitEquipMorph();
        if (firstDown && e.code === 'KeyH') this.triggerTestDamageRegen();
        if (firstDown && ((e.code === 'KeyC' && !this.isFlying) || e.code === 'KeyM')) this.triggerHorsePortalSummon();
        // Atalho MANUAL para Turbo (Mach 2): duplo toque rápido no Shift liga/desliga (ou tecla X) — NUNCA ativa sozinho!
        if (firstDown && (e.code === 'ShiftLeft' || e.code === 'ShiftRight') && this.isFlying) {
          const nowS = performance.now() * 0.001;
          if (nowS - this.lastShiftTap < 0.34) {
            this.toggleSupersonic2();
            this.lastShiftTap = -10;
          } else {
            this.lastShiftTap = nowS;
          }
        }
        if (firstDown && e.code === 'KeyQ') {
          if (this.dragonSystem && this.dragonSystem.isMounted && this.dragonSystem.triggerAttack) {
            this.dragonSystem.triggerAttack();
          } else if (this.currentCharId === 'hero_peacock' && !this.isFlying) {
            this.triggerPeacockAttack('heavy');
          } else {
            this.triggerAirDodge(-1);
          }
        }
        if (firstDown && this.currentCharId === 'hero_peacock' && !this.isFlying) {
          if (e.code === 'Digit1') this.triggerPeacockAttack('light');
          else if (e.code === 'Digit2') this.triggerPeacockAttack('heavy');
          else if (e.code === 'Digit3') this.triggerPeacockAttack('magic');
          else if (e.code === 'Digit4') this.triggerPeacockAttack('victory');
          else if (e.code === 'Digit5') this.triggerPeacockAttack('emote');
        }
        if (firstDown && this.dragonSystem && this.dragonSystem.isMounted && this.dragonSystem.triggerAttack) {
          if (e.code === 'Digit1') this.dragonSystem.triggerAttack('bite');
          else if (e.code === 'Digit2') this.dragonSystem.triggerAttack('tailwhip');
          else if (e.code === 'Digit3') this.dragonSystem.triggerAttack('wingswipe');
          else if (e.code === 'Digit4') this.dragonSystem.triggerAttack('roar');
        }
        if (firstDown && e.code === 'KeyE') {
          if (this.dragonSystem && this.dragonSystem.isMounted) {
            this.toggleMountDragon();
          } else if (this.horseSystem && this.horseSystem.isMounted) {
            this.toggleMountHorse();
          } else if (!this.isFlying && this.dragonSystem && this.dragonSystem.canMount && this.dragonSystem.canMount(this.pos)) {
            this.toggleMountDragon();
          } else if (!this.isFlying && this.horseSystem && this.horseSystem.isActive()) {
            this.toggleMountHorse();
          } else {
            this.triggerAirDodge(1);
          }
        }
        if (firstDown && e.code === 'KeyV') this.cycleCameraMode();
        if (firstDown && e.code === 'KeyG') this.toggleStrafeMode();

        if (firstDown && e.code === 'KeyP') {
          const panel = document.getElementById('selector-panel');
          const gearBtn = document.getElementById('btn-toggle-panel');
          if (panel) {
            const willOpen = panel.classList.contains('collapsed');
            panel.classList.toggle('collapsed');
            if (gearBtn) gearBtn.classList.toggle('active', willOpen);
            if (willOpen && this.pointerLocked) document.exitPointerLock();
          }
        }

        if (firstDown && e.code === 'KeyR') {
          this.pos.set(0, getGroundHeight(0, 0, 0), 0);
          this.vel.set(0, 0, 0);
          this.heroYaw = Math.PI;
          this.camYaw = 0;
          this.camPitch = 0.22;
          this.camRollSmooth = 0;
          this.camInitialized = false;
          this.isFlying = false;
          this.isSupersonic2 = false;
          this.inDeepSpace = false;
          this.super2Blend = 0;
          this.spaceBlend = 0;
          this.isGrounded = true;
          this.actionLockTimer = 0;
          this.visualPitch = 0;
          this.visualRoll = 0;
          this.flightCurve = 0;
          this.previewClip = null;
          this.laserToggle = false;
          this.laserMouseHeld = false;
          const btnL = document.getElementById('btn-laser');
          if (btnL) btnL.classList.remove('active');
          const btnS2 = document.getElementById('btn-supersonic2');
          if (btnS2) btnS2.classList.remove('active');
          const btnOrb = document.getElementById('btn-orbit');
          if (btnOrb) btnOrb.classList.remove('active');
          if (this.solarZoom) this.solarZoom.cancelImmediate();
          const btnZ = document.getElementById('btn-solar-zoom');
          if (btnZ) btnZ.classList.remove('active');
          this.updateModeBadge();
          this.playAnim('Idle', 0.15);
          for (let i = 0; i < this.activeCapeSims.length; i++) this.activeCapeSims[i].resetToPose(this.pos);
          if (this.flightFX) this.flightFX.resetTrails(this.pos);
          if (this.laserFX && this.laserFX.resetCarvedGround) this.laserFX.resetCarvedGround();
          if (this.midDesertData) this.rebuildMidDesertGeometry(0, 0);
          this.rebuildCarvablePatchGeometry(0, 0);
          this.prevFootTrackPos = [null, null];
          this.prevBodyTrackPos = null;
        }
        // Tecla Y: alterna Boss de Júpiter entre Serpente Colossal (VORYX) e Tubarão Boca Fechada (KRAZOTH)!
        if (firstDown && e.code === 'KeyY') {
          this.toggleJupiterBoss();
        }
      });

      window.addEventListener('keyup', (e) => {
        this.keys[e.code] = false;
      });

      // Botão Esquerdo: ativa Câmera 360° (cursor oculto) ou dispara Laser se já travado em 360°;
      // Botão Direito: segura para disparar Laser Cinemático (+ arrasto livre se não estiver em 360°)!
      this.wrap.addEventListener('mousedown', (e) => {
        if (this.menuMode) return;
        if (e.button === 2) {
          if (this.currentCharId === 'hero_peacock' && !this.isFlying && !(this.dragonSystem && this.dragonSystem.isMounted)) {
            this.triggerPeacockAttack('magic');
          } else {
            this.laserMouseHeld = true;
          }
          this.isDragging = true;
          this.lastMouse.x = e.clientX;
          this.lastMouse.y = e.clientY;
        } else if (e.button === 0) {
          if (this.pointerLocked) {
            if (this.dragonSystem && this.dragonSystem.isMounted && this.dragonSystem.triggerAttack) {
              this.dragonSystem.triggerAttack();
            } else if (this.currentCharId === 'hero_peacock' && !this.isFlying) {
              this.triggerPeacockAttack('light');
            } else {
              this.laserMouseHeld = true;
            }
          } else {
            this.request360Lock();
            this.isDragging = true;
            this.lastMouse.x = e.clientX;
            this.lastMouse.y = e.clientY;
          }
        }
      });
      window.addEventListener('mouseup', (e) => {
        if (e.button === 0 || e.button === 2) {
          this.laserMouseHeld = false;
          this.isDragging = false;
        }
      });
      window.addEventListener('blur', () => {
        this.laserMouseHeld = false;
        this.isDragging = false;
      });
      this.wrap.addEventListener('contextmenu', (e) => e.preventDefault());

      window.addEventListener('mousemove', (e) => {
        if (this.menuMode) {
          this.menuMouseX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2.0;
          this.menuMouseY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2.0;
          return;
        }
        if (this.solarZoom && this.solarZoom.active && !this.solarZoom.returning) {
          if (this.pointerLocked) {
            this.solarZoom.addLookOffset(e.movementX, e.movementY);
          } else if (this.isDragging) {
            const dx = e.clientX - this.lastMouse.x;
            const dy = e.clientY - this.lastMouse.y;
            this.lastMouse.x = e.clientX;
            this.lastMouse.y = e.clientY;
            this.solarZoom.addLookOffset(dx * 1.4, dy * 1.4);
          }
          return;
        }
        const sens = this.mouseSensitivity || 1.0;
        if (this.pointerLocked) {
          const yawSign = (this.isFlying && Math.cos(this.camPitch) < 0) ? -1 : 1;
          this.camYaw -= e.movementX * 0.0024 * sens * yawSign;
          this.camPitch += e.movementY * 0.0020 * sens;
          if (this.isFlying) {
            if (this.camPitch > Math.PI) this.camPitch -= Math.PI * 2;
            else if (this.camPitch < -Math.PI) this.camPitch += Math.PI * 2;
          } else {
            this.camPitch = THREE.MathUtils.clamp(this.camPitch, -1.42, 1.46);
          }
        } else if (this.isDragging) {
          const dx = e.clientX - this.lastMouse.x;
          const dy = e.clientY - this.lastMouse.y;
          this.lastMouse.x = e.clientX;
          this.lastMouse.y = e.clientY;
          const yawSign = (this.isFlying && Math.cos(this.camPitch) < 0) ? -1 : 1;
          this.camYaw -= dx * 0.0052 * sens * yawSign;
          this.camPitch += dy * 0.0042 * sens;
          if (this.isFlying) {
            if (this.camPitch > Math.PI) this.camPitch -= Math.PI * 2;
            else if (this.camPitch < -Math.PI) this.camPitch += Math.PI * 2;
          } else {
            this.camPitch = THREE.MathUtils.clamp(this.camPitch, -1.42, 1.46);
          }
        }
      });

      this.wrap.addEventListener('wheel', (e) => {
        if (this.menuMode) return;
        // Zoom livre no Dragão (scroll aproxima até ver escamas/cabeça e afasta até enquadrar envergadura inteira em 360°!)
        if (this.dragonSystem && this.dragonSystem.isMounted) {
          this.dragonCamZoom = THREE.MathUtils.clamp((this.dragonCamZoom || 1.0) + e.deltaY * 0.00095, 0.42, 2.20);
          return;
        }
        // Olhando para o Sol no espaço e rolando o scroll para afastar -> ativa o Super Zoom cinematográfico automaticamente!
        if (this.solarZoom && this.spaceBlend > 0.35 && this.camera) {
          const camD = new THREE.Vector3();
          this.camera.getWorldDirection(camD);
          if (!this.solarZoom.active && e.deltaY > 0 && this.camDist >= 11.0 && camD.dot(DESERT_SUN_DIR) > 0.72) {
            this.toggleSolarZoom();
            return;
          }
          if (this.solarZoom.active && !this.solarZoom.returning && e.deltaY < -35) {
            this.toggleSolarZoom();
            return;
          }
        }
        this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.0028, 0.55, 16.0);
      }, { passive: true });

      document.addEventListener('pointerlockchange', () => {
        this.pointerLocked = (document.pointerLockElement === this.wrap);
        if (!this.pointerLocked) this.laserMouseHeld = false;
        document.body.classList.toggle('cursor-locked', this.pointerLocked);
        const btn = document.getElementById('btn-lock-mouse');
        if (btn) btn.textContent = this.pointerLocked ? '🔓 Liberar [ESC]' : '🎯 Mira 360°';
      });

      const gearBtn = document.getElementById('btn-toggle-panel');
      if (gearBtn) {
        gearBtn.addEventListener('click', () => {
          const panel = document.getElementById('selector-panel');
          if (!panel) return;
          const willOpen = panel.classList.contains('collapsed');
          panel.classList.toggle('collapsed');
          gearBtn.classList.toggle('active', willOpen);
        });
      }
      document.getElementById('btn-cam-mode').addEventListener('click', () => this.cycleCameraMode());
      document.getElementById('btn-loco-mode').addEventListener('click', () => this.toggleStrafeMode());
      const btnLaser = document.getElementById('btn-laser');
      if (btnLaser) {
        btnLaser.addEventListener('click', () => {
          this.laserToggle = !this.laserToggle;
          btnLaser.classList.toggle('active', this.laserToggle);
        });
      }
      const btnSuper2 = document.getElementById('btn-supersonic2');
      if (btnSuper2) btnSuper2.addEventListener('click', () => this.toggleSupersonic2());
      const btnOrbit = document.getElementById('btn-orbit');
      if (btnOrbit) btnOrbit.addEventListener('click', () => this.toggleSpaceOrbit());
      const btnSolarZoom = document.getElementById('btn-solar-zoom');
      if (btnSolarZoom) btnSolarZoom.addEventListener('click', () => this.toggleSolarZoom());
      const btnStorm = document.getElementById('btn-storm');
      if (btnStorm) btnStorm.addEventListener('click', () => this.teleportToSandstorm());
      const btnVolcano = document.getElementById('btn-volcano');
      if (btnVolcano) btnVolcano.addEventListener('click', () => this.teleportToVolcano());
      const btnDragon = document.getElementById('btn-dragon');
      if (btnDragon) btnDragon.addEventListener('click', () => this.triggerDragonSummon());
      const btnCreatures = document.getElementById('btn-creatures');
      if (btnCreatures) btnCreatures.addEventListener('click', () => this.teleportToCreatures());
      const btnJupBoss = document.getElementById('btn-jupiter-boss');
      if (btnJupBoss) btnJupBoss.addEventListener('click', () => this.toggleJupiterBoss());
      const btnEquipSuit = document.getElementById('btn-equip-suit');
      if (btnEquipSuit) btnEquipSuit.addEventListener('click', () => this.triggerSuitEquipMorph());
      const btnTestRegen = document.getElementById('btn-test-regen');
      if (btnTestRegen) btnTestRegen.addEventListener('click', () => this.triggerTestDamageRegen());
      document.getElementById('btn-lock-mouse').addEventListener('click', () => {
        if (this.pointerLocked) document.exitPointerLock();
        else this.request360Lock();
      });

      document.querySelectorAll('.char-card').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cid = btn.dataset.char;
          const isHumanA = this.currentCharId === 'hero_original' || this.currentCharId === 'hero_scarred';
          const isHumanB = cid === 'hero_original' || cid === 'hero_scarred';
          if (cid === 'hero_scarred') {
            this.bodyDamage = 1.0;
            this.regenActive = false;
            this.regenDelayTimer = 5.0;
          } else if (cid === 'hero_original') {
            this.bodyDamage = 0.0;
            this.regenActive = false;
            this.regenDelayTimer = 0.0;
          }
          if (cid && cid !== this.currentCharId && ((isHumanA && cid === 'hero_trage') || (this.currentCharId === 'hero_trage' && isHumanB))) {
            this.triggerSuitEquipMorph(cid);
          } else {
            this.loadCharacter(cid);
          }
        });
      });

      document.querySelectorAll('.tint-swatch').forEach((sw) => {
        sw.addEventListener('click', () => this.applyTint(sw.dataset.tint));
      });

      document.getElementById('custom-model-input').addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (file) this.loadCustomUploadedModel(file);
        e.target.value = '';
      });

      document.querySelectorAll('.anim-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          const clip = btn.dataset.preview;
          const isFlightClip = clip.startsWith('Flight_');
          if (isFlightClip) {
            this.isFlying = true;
            if (this.pos.y < 8) this.pos.y = 14;
            this.vel.set(0, 0, 0);
            this.flightCurve = clip === 'Flight_CurveL' ? -1 : (clip === 'Flight_CurveR' ? 1 : 0);
            this.updateModeBadge();
          } else if (clip === 'Hero_Land') {
            this.isFlying = false;
            this.pos.y = getGroundHeight(this.pos.x, this.pos.z, this.pos.y);
            this.isGrounded = true;
            this.vel.set(0, 0, 0);
            this.flightCurve = 0;
            this.triggerLandingShockwave();
            this.updateModeBadge();
          } else {
            this.isFlying = false;
            this.pos.y = getGroundHeight(this.pos.x, this.pos.z, this.pos.y);
            this.isGrounded = true;
            this.vel.set(0, 0, 0);
            this.flightCurve = 0;
            this.updateModeBadge();
          }
          this.previewClip = clip;
          this.previewTimer = 5.0;
          const once = (clip === 'Hero_Land' || clip === 'Jump' || clip === 'Jump_Run' || clip === 'Jump_Bwd' || clip === 'Run_Stop');
          if (clip === 'Run_Stop') {
            this.isFlying = false;
            this.pos.y = getGroundHeight(this.pos.x, this.pos.z, this.pos.y);
            this.isGrounded = true;
            _heroFwd.set(Math.sin(this.heroYaw), 0, Math.cos(this.heroYaw)).normalize();
            if (this.flightFX) this.flightFX.triggerRunBrakeDust(this.pos, _heroFwd);
            for (let i = 0; i < this.activeCapeSims.length; i++) {
              this.activeCapeSims[i].triggerImpulse(7.2, -5.8, _heroFwd);
            }
          }
          this.playAnim(clip, 0.14, once ? THREE.LoopOnce : THREE.LoopRepeat);
        });
      });

      this.updateModeBadge();
    }

    toggleJupiterBoss() {
      if (!this.krazothBoss && this.ensureJupiterSystems) this.ensureJupiterSystems(false);
      if (!this.krazothBoss || !this.krazothBoss.toggleBossType) return;
      const inJup = Boolean(this.jupiterAtmo && this.jupiterAtmo.interiorBlend > 0.20);
      const next = this.krazothBoss.toggleBossType(inJup ? this.pos : null, this.heroYaw);
      const btn = document.getElementById('btn-jupiter-boss');
      if (btn) {
        btn.textContent = next === 'serpent'
          ? '🪱 Boss: Verme Abissal [Espaço] [Y]'
          : '🦈 Boss Júpiter: Tubarão [Y]';
      }
      const nameEl = document.getElementById('krazoth-name-text');
      if (nameEl) nameEl.textContent = this.krazothBoss.bossTitle || (next === 'serpent' ? 'VORYX' : 'KRAZOTH');
    }

    cycleCameraMode() {
      this.camModeIdx = (this.camModeIdx + 1) % CAMERA_MODES.length;
      const cfg = CAMERA_MODES[this.camModeIdx];
      this.camDist = cfg.dist;
      document.getElementById('btn-cam-mode').textContent = `🎥 ${cfg.name} [V]`;
    }

    toggleStrafeMode() {
      this.strafeMode = !this.strafeMode;
      document.getElementById('btn-loco-mode').textContent = this.strafeMode ? '🧭 8-Dir [G]' : '🧭 Livre 360° [G]';
      this.updateModeBadge();
    }

    // ==========================================================
    // FÍSICA & MÁQUINA DE ESTADOS (8-DIR + VOO + CURVA VOANDO!)
    // ==========================================================
    pickDirectionalClip(isRunning, isSprint, fIn, rIn) {
      if (isSprint && fIn > 0.3) {
        if (rIn < -0.3 && this.actions['Sprint_FwdLeft']) return 'Sprint_FwdLeft';
        if (rIn > 0.3 && this.actions['Sprint_FwdRight']) return 'Sprint_FwdRight';
        if (this.actions['Sprint_Fwd']) return 'Sprint_Fwd';
      }
      const prefix = isRunning ? 'Run' : 'Walk';
      if (fIn > 0.3 && rIn < -0.3) return `${prefix}_FwdLeft`;
      if (fIn > 0.3 && rIn > 0.3)  return `${prefix}_FwdRight`;
      if (fIn < -0.3 && rIn < -0.3) return `${prefix}_BwdLeft`;
      if (fIn < -0.3 && rIn > 0.3)  return `${prefix}_BwdRight`;
      if (fIn > 0.3)  return `${prefix}_Fwd`;
      if (fIn < -0.3) return `${prefix}_Bwd`;
      if (rIn < -0.3) return `${prefix}_Left`;
      if (rIn > 0.3)  return `${prefix}_Right`;
      return 'Idle';
    }

    updatePhysics(dt) {
      // Durante a cutscene cinematográfica de Zoom no Planeta, congela física/inputs do herói para ele NÃO parecer ir junto!
      if (this.solarZoom && this.solarZoom.active) {
        this.vel.multiplyScalar(Math.max(0, 1 - dt * 10.0));
        return;
      }
      if (this.actionLockTimer > 0) this.actionLockTimer = Math.max(0, this.actionLockTimer - dt);
      if (this.landGraceTimer > 0) this.landGraceTimer = Math.max(0, this.landGraceTimer - dt);
      if (this.jumpAnimTimer > 0) this.jumpAnimTimer = Math.max(0, this.jumpAnimTimer - dt);

      // Mede taxa angular de giro da câmera (para ativar animação de curva voando com o mouse 360°!)
      const yawDelta = angleDelta(this.prevCamYaw, this.camYaw);
      const yawRate = yawDelta / Math.max(0.005, dt); // + = girando pra esquerda, - = girando pra direita
      this.prevCamYaw = this.camYaw;

      if (this.previewClip) {
        this.previewTimer -= dt;
        const targetPitch = (this.previewClip === 'Flight_Fast' || this.previewClip === 'Flight_CurveL' || this.previewClip === 'Flight_CurveR') ? 0.10 : 0;
        const targetRoll = this.previewClip === 'Flight_CurveL' ? 0.16 : (this.previewClip === 'Flight_CurveR' ? -0.16 : 0);
        this.visualPitch = THREE.MathUtils.lerp(this.visualPitch, targetPitch, 1 - Math.exp(-8 * dt));
        this.visualRoll = THREE.MathUtils.lerp(this.visualRoll, targetRoll, 1 - Math.exp(-8 * dt));
        // Simula vento forte e rastro de poeira durante preview de voo Superman/Curva/Corrida/Sprint!
        if (this.previewClip === 'Flight_Fast' || this.previewClip === 'Flight_CurveL' || this.previewClip === 'Flight_CurveR') {
          this.vel.set(Math.sin(this.heroYaw) * 34, 0, Math.cos(this.heroYaw) * 34);
        } else if (this.previewClip.startsWith('Run_') && this.previewClip !== 'Run_Stop') {
          this.vel.set(Math.sin(this.heroYaw) * 8.2, 0, Math.cos(this.heroYaw) * 8.2);
          this.runDustTimer += dt;
          if (this.flightFX && this.runDustTimer >= 0.08) {
            this.runDustTimer = 0;
            this.flightFX.spawnRunDust(this.pos, this.vel, false);
          }
        } else if (this.previewClip.startsWith('Sprint_')) {
          this.vel.set(Math.sin(this.heroYaw) * 11.4, 0, Math.cos(this.heroYaw) * 11.4);
          this.runDustTimer += dt;
          if (this.flightFX && this.runDustTimer >= 0.055) {
            this.runDustTimer = 0;
            this.flightFX.spawnRunDust(this.pos, this.vel, true);
          }
        } else if (this.previewClip.startsWith('Walk_')) {
          this.vel.set(Math.sin(this.heroYaw) * 3.4, 0, Math.cos(this.heroYaw) * 3.4);
        } else {
          this.vel.set(0, 0, 0);
        }
        this.applyHeroTransform();
        if (this.previewTimer <= 0 && (this.previewClip === 'Hero_Land' || this.previewClip === 'Jump' || this.previewClip === 'Jump_Run' || this.previewClip === 'Jump_Bwd' || this.previewClip === 'Run_Stop')) {
          this.previewClip = null;
          this.vel.set(0, 0, 0);
        }
        return;
      }

      const fIn = (this.keys['KeyW'] ? 1 : 0) - (this.keys['KeyS'] ? 1 : 0);
      const rIn = (this.keys['KeyD'] ? 1 : 0) - (this.keys['KeyA'] ? 1 : 0);
      const shift = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']);

      const camFwd = _physCamFwd.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)).normalize();
      const camRight = _physCamRight.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw)).normalize();

      // MONTARIA ATIVA NO DRAGÃO COLOSSAL (Caminhada + Voo Cinematográfico 3ª Pessoa + Baforada de Fogo!)
      if (this.dragonSystem && this.dragonSystem.isMounted) {
        const upIn = (this.keys['Space'] ? 1 : 0) - ((this.keys['ControlLeft'] || this.keys['KeyC']) ? 1 : 0);
        const camHeading = Math.atan2(-Math.sin(this.camYaw), -Math.cos(this.camYaw));
        const fireHeld = Boolean(this.keys['KeyL'] || this.laserMouseHeld || this.laserToggle);
        this._dragonRideInput = { fIn, rIn, upIn, shift, camHeading, camPitch: this.camPitch, fireHeld };
        this._horseRideInput = null;
        this.isFlying = false;
        this.isGrounded = !this.dragonSystem.isMountedFlying;
        if (this.dragonSystem.getRiderSeatTransform) {
          this.dragonSystem.getRiderSeatTransform(this.pos);
          this.pos.y -= 0.96;
        }
        this.heroYaw = this.dragonSystem.yaw;
        this.vel.copy(this.dragonSystem.vel);
        this.playAnim('Idle', 0.22);
        this.applyHeroTransform();
        return;
      } else {
        this._dragonRideInput = null;
      }

      // MONTARIA ATIVA NO CAVALO DO HERÓI (WASD andar, Shift galopar, E desmontar, F/Espaço voar!)
      if (this.horseSystem && this.horseSystem.isMounted) {
        if (this.isFlying) {
          this.horseSystem.isMounted = false;
        } else {
          this._horseRideInput = { fIn, rIn, shift, camFwd, camRight };
          if (this.horseSystem.getSaddleTransform) {
            this.horseSystem.getSaddleTransform(this.pos);
            this.pos.y -= 0.92; // Quadril apoiado na sela ajustado p/ escala 1.08x!
          }
          this.heroYaw = this.horseSystem.yaw;
          this.vel.copy(this.horseSystem.vel);
          this.isGrounded = true;
          this.playAnim('Idle', 0.22);
          this.applyHeroTransform();
          return;
        }
      } else {
        this._horseRideInput = null;
      }

      if (this.isFlying) {
        // =================== VOO HEROICFLIGHT 360° + LOOP DE PONTA-CABEÇA ===================
        const upIn = (this.keys['Space'] ? 1 : 0) - ((this.keys['ControlLeft'] || this.keys['KeyC']) ? 1 : 0);
        const cpCam = Math.cos(this.camPitch);
        const spCam = Math.sin(this.camPitch);
        const camDir3D = _physCamDir3D.set(-cpCam * Math.sin(this.camYaw), -spCam, -cpCam * Math.cos(this.camYaw)).normalize();
        const camUp3D = _physCamUp3D.set(-spCam * Math.sin(this.camYaw), cpCam, -spCam * Math.cos(this.camYaw)).normalize();
        const camRight3D = _physCamRight3D.crossVectors(camDir3D, camUp3D).normalize();
        const wasInv = this.isInvertedFlight;
        this.isInvertedFlight = cpCam < -0.02;
        if (this.isInvertedFlight !== wasInv) this.updateModeBadge();

        // Separa deslocamento direcional (WASD) de elevação vertical pura (Espaço / C / Ctrl):
        // Quando o player sobe ou desce parado no ar (sem WASD), ele sobe EM PÉ na pose Flight_Idle (NUNCA deitado!)
        const hasHorizInput = (fIn !== 0 || rIn !== 0);
        const moveDir = _physMoveDir.set(0, 0, 0);
        if (fIn !== 0) moveDir.addScaledVector(camDir3D, fIn);
        if (rIn !== 0) moveDir.addScaledVector(camRight3D, rIn);
        if (upIn !== 0) {
          if (hasHorizInput || this.isInvertedFlight) moveDir.addScaledVector(camUp3D, upIn * 0.9);
          else moveDir.y += upIn;
        }

        const hasInput = moveDir.lengthSq() > 0.001;
        if (hasInput) moveDir.normalize();

        // SUPERSÔNICO 2 (TURBO MACH 2): 100% MANUAL (duplo toque no Shift ou tecla X) — NUNCA ativa sozinho ao segurar Shift!
        const isFastBase = shift && hasHorizInput && (fIn > 0 || moveDir.length() > 0.4);
        this.shiftHoldFlightTime = 0;
        const activeSuper2 = this.isSupersonic2 && (hasInput || this.keys['KeyW'] || this.spaceBlend > 0.15);
        this.super2Blend = THREE.MathUtils.lerp(this.super2Blend, activeSuper2 ? 1.0 : 0.0, 1 - Math.exp(-(activeSuper2 ? 5.2 : 4.0) * dt));

        // CUTSCENE 1 (v102): Ascensão cinematográfica pro espaço com câmera colada atrás -> para flutuando olhando Júpiter até o player mover!
        if (this.spaceAscentCut && this.spaceAscentCut.active) {
          const sc = this.spaceAscentCut;
          sc.elapsed += dt;
          const u = THREE.MathUtils.clamp(sc.elapsed / sc.duration, 0, 1);
          // Curva suave: arranque explosivo vertical + desaceleração majestosa na órbita!
          const ease = u < 0.72 ? Math.pow(u / 0.72, 2.0) * 0.84 : (0.84 + THREE.MathUtils.smoothstep(u, 0.72, 1.0) * 0.16);
          const prevP = this.pos.clone();
          this.pos.lerpVectors(sc.startPos, sc.endPos, ease);
          this.vel.subVectors(this.pos, prevP).divideScalar(Math.max(0.008, dt));
          if (u > 0.35) this.inDeepSpace = true;

          // Olha direto para Júpiter colossal à frente!
          const jupYaw = this.jupSpaceCenter ? Math.atan2(this.jupSpaceCenter.x - this.pos.x, this.jupSpaceCenter.z - this.pos.z) : (Math.PI - 0.12);
          this.heroYaw = lerpAngle(this.heroYaw, jupYaw, 1 - Math.exp(-3.8 * dt));
          // Câmera BEM ATRÁS dele acompanhando a subida e revelando Júpiter!
          const behindCamYaw = jupYaw + Math.PI;
          this.camYaw = lerpAngle(this.camYaw, behindCamYaw, 1 - Math.exp(-4.5 * dt));
          this.camPitch = THREE.MathUtils.lerp(this.camPitch, THREE.MathUtils.lerp(-0.28, 0.04, THREE.MathUtils.smoothstep(u, 0.35, 1.0)), 1 - Math.exp(-4.2 * dt));
          this.camDist = THREE.MathUtils.lerp(this.camDist, THREE.MathUtils.lerp(3.15, 4.35, u), 1 - Math.exp(-4.0 * dt));
          this.fastFlightBlend = 1.0 - THREE.MathUtils.smoothstep(u, 0.72, 0.96);
          this.shakeTrauma = Math.max(this.shakeTrauma, (1.0 - u) * 0.28);

          // Corpo sobe quase vertical (nariz pra cima) -> nivela suavemente em órbita encarando Júpiter!
          const pitchUp = THREE.MathUtils.lerp(-1.18, 0.0, THREE.MathUtils.smoothstep(u, 0.55, 0.98));
          this.heroFlyQuat.setFromEuler(new THREE.Euler(pitchUp, this.heroYaw, 0, 'YXZ'));
          if (u > 0.78) this.playAnim('Flight_Idle', 0.28);
          else this.playAnim('Flight_Fast', 0.14);

          if (u >= 1.0) {
            sc.active = false;
            this.spaceAscentCut = null;
            this.orbitFloatHold = true; // FICA PARADO FLUTUANDO OLHANDO JÚPITER ATÉ O JOGADOR MOVER!
            this.vel.set(0, 0, 0);
            this.inDeepSpace = true;
            this.playAnim('Flight_Idle', 0.22);
            this.updateModeBadge();
          }
          this.applyHeroTransform();
          return;
        }

        // CUTSCENE 2 (v102): Transição cinematográfica mergulhando nas nuvens de Júpiter!
        if (this.jupEntryCut && this.jupEntryCut.active) {
          const jc = this.jupEntryCut;
          jc.elapsed += dt;
          const u = THREE.MathUtils.clamp(jc.elapsed / jc.duration, 0, 1);
          const ease = u * u * (3 - 2 * u);
          const prevP = this.pos.clone();
          this.pos.lerpVectors(jc.startPos, jc.endPos, ease);
          this.vel.subVectors(this.pos, prevP).divideScalar(Math.max(0.008, dt));
          this.heroYaw = Math.PI;
          this.camYaw = lerpAngle(this.camYaw, 0.0, 1 - Math.exp(-5.0 * dt));
          this.camPitch = THREE.MathUtils.lerp(this.camPitch, 0.08, 1 - Math.exp(-4.0 * dt));
          this.camDist = THREE.MathUtils.lerp(this.camDist, THREE.MathUtils.lerp(3.1, 4.4, u), 1 - Math.exp(-4.0 * dt));
          this.fastFlightBlend = 1.0 - THREE.MathUtils.smoothstep(u, 0.75, 1.0);
          this.shakeTrauma = Math.max(this.shakeTrauma, Math.sin(u * Math.PI) * 0.45);
          this.heroFlyQuat.setFromEuler(new THREE.Euler(0.32 * (1 - u), this.heroYaw, Math.sin(u * Math.PI * 2) * 0.12, 'YXZ'));
          if (u > 0.80) this.playAnim('Flight_Idle', 0.25);
          else this.playAnim('Flight_Fast', 0.14);
          if (u >= 1.0) {
            jc.active = false;
            this.jupEntryCut = null;
            this.vel.set(0, 0, -6);
            this.playAnim('Flight_Idle', 0.22);
          }
          this.applyHeroTransform();
          return;
        }

        // Em órbita logo após a cutscene: fica PARADO FLUTUANDO olhando Júpiter até qualquer tecla de movimento!
        if (this.orbitFloatHold) {
          if (hasInput || shift) {
            this.orbitFloatHold = false;
          } else {
            this.vel.set(0, Math.sin(performance.now() * 0.0022) * 0.22, 0);
            this.pos.y += this.vel.y * dt;
            this.fastFlightBlend = THREE.MathUtils.lerp(this.fastFlightBlend, 0, 1 - Math.exp(-6 * dt));
            this.heroFlyQuat.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.heroYaw, 0, 'YXZ')), 1 - Math.exp(-6 * dt));
            this.playAnim('Flight_Idle', 0.22);
            this.applyHeroTransform();
            return;
          }
        }

        const isFast = isFastBase || activeSuper2;
        const jupIntNow = (this.jupiterAtmo && this.jupiterAtmo.interiorBlend) ? this.jupiterAtmo.interiorBlend : 0;
        const jupDeepSlow = (this.jupiterAtmo && jupIntNow > 0.25) ? (this.jupiterAtmo.deepFlightSlow || 1.0) : 1.0;
        const jupUpBoost = (this.jupiterAtmo && jupIntNow > 0.15) ? (this.jupiterAtmo.upExitBoost || 1.0) : 1.0;
        const altBoost = this.inDeepSpace ? 1.0 : THREE.MathUtils.smoothstep(this.pos.y, 360, 2400);
        // No espaço aberto, permite alcançar o Verme Abissal colossau até 28+ km mantendo controle suave perto do planeta!
        let spaceOrbitBoost = 1.0;
        if (this.inDeepSpace && jupIntNow < 0.25) {
          const dHomeOut = this.homeSpaceCenter ? Math.max(0, this.pos.distanceTo(this.homeSpaceCenter) - (this.homeSpaceRad || 3650)) : 3000;
          const altOutJ = this.jupSpaceCenter ? Math.max(0, this.pos.distanceTo(this.jupSpaceCenter) - (this.jupSpaceRad || 10200)) : dHomeOut;
          const farSpan = Math.min(altOutJ, dHomeOut);
          spaceOrbitBoost = 1.0 + THREE.MathUtils.smoothstep(farSpan, 400, 7500) * 3.4;
        }
        const spaceSpdFactor = THREE.MathUtils.lerp(1.0, 0.16, jupIntNow) * jupDeepSlow * spaceOrbitBoost;
        const topSpeed = (activeSuper2
          ? THREE.MathUtils.lerp(105, 680, altBoost)
          : (isFastBase ? THREE.MathUtils.lerp(46, 360, altBoost) : (hasHorizInput ? THREE.MathUtils.lerp(18, 190, altBoost) : THREE.MathUtils.lerp(15, 145, altBoost)))) * spaceSpdFactor;
        const flyInputVec = hasInput ? moveDir : (activeSuper2 ? _physCamRight3D.copy(camDir3D) : null);
        const targetVel = flyInputVec
          ? flyInputVec.multiplyScalar(topSpeed)
          : _physMoveDir.set(0, Math.sin(performance.now() * 0.0024) * 0.45, 0);
        // SUBINDO MUITO PRA CIMA EM JÚPITER -> ganha empuxo ascendente e rompe as nuvens para sair fora e ver o planeta lá de cima!
        const climbingUpJup = jupIntNow > 0.15 && (upIn > 0 || (flyInputVec && flyInputVec.y > 0.30));
        if (climbingUpJup && jupUpBoost > 1.02) {
          targetVel.y = Math.max(targetVel.y * jupUpBoost, 115.0 * jupUpBoost * jupDeepSlow);
        }
        if ((this.jupCloudBurstTimer || 0) > 0) {
          this.jupCloudBurstTimer = Math.max(0, this.jupCloudBurstTimer - dt);
          const burstF = Math.min(1.0, this.jupCloudBurstTimer / 0.75);
          targetVel.y = Math.max(targetVel.y, 290.0 + 540.0 * burstF);
          targetVel.z += 160.0 * burstF;
        }
        if (this.jupiterAtmo && jupIntNow > 0.05) {
          targetVel.add(this.jupiterAtmo.windPush);
        }

        this.vel.lerp(targetVel, 1 - Math.exp(-((flyInputVec ? 5.8 : 4.2) + this.super2Blend * 1.4) * dt));
        // Sub-stepping contínuo contra o corpo da Serpente em voo para JAMAIS atravessar mesmo em alta velocidade!
        const flyStepLen = this.vel.length() * dt;
        const canGuardBossFly = Boolean(this.inDeepSpace && this.krazothBoss && !this.krazothBoss.cutsceneActive && this.krazothBoss.resolvePlayerCollision && !this.onKrazothBack);
        if (canGuardBossFly && flyStepLen > 1.2) {
          const nSub = Math.min(4, Math.ceil(flyStepLen / 1.1));
          const subDt = dt / nSub;
          for (let s = 0; s < nSub; s++) {
            this.pos.addScaledVector(this.vel, subDt);
            this.krazothBoss.resolvePlayerCollision(this.pos, false, this.vel);
          }
        } else {
          this.pos.addScaledVector(this.vel, dt);
        }

        // SAÍDA PELO TOPO DE JÚPITER: só dispara intencionalmente bem acima (+3400m), saindo FORA da esfera do planeta (+950m) com retorno 100% limpo!
        this._jupExitCooldown = Math.max(0, (this._jupExitCooldown || 0) - dt);
        if (this.jupiterAtmo && this.jupiterAtmo.topExitReady && this.jupSpaceCenter && this.vel.y > 12.0) {
          const jc = this.jupSpaceCenter;
          const jr = this.jupSpaceRad || 10200;
          const rStart = jr + 950;
          this.pos.set(jc.x, jc.y + rStart * 0.848, jc.z + rStart * 0.530);
          if (this.jupiterAtmo.seamlessShift) this.jupiterAtmo.seamlessShift(this.pos);
          this.jupiterAtmo._arenaBaseSet = false;
          this.jupiterAtmo.topExitReady = false;
          this.inJupiterInteriorSession = false;
          this._jupExitCooldown = 3.5;
          this.jupCloudBurstTimer = 0.85;
          this.vel.set(0, 240, 110);
          this.shakeTrauma = Math.max(this.shakeTrauma, 0.42);
          if (this.laserFX && this.laserFX.playTakeoffBoom) this.laserFX.playTakeoffBoom();
        }

        // COLISÃO & POUSO NAS COSTAS DO BOSS (tanto no Espaço com o Verme Abissal quanto em Júpiter com o Tubarão!)
        if (this.inDeepSpace && this.krazothBoss && this.krazothBoss.root && this.krazothBoss.root.visible) {
          if (this.krazothBoss.cutsceneActive) {
            if (this.krazothBoss.activeBossType === 'serpent') {
              const cFwd = this.krazothBoss._cutHeroFwd || _physMoveDir.set(Math.sin(this.heroYaw), 0, Math.cos(this.heroYaw));
              const cutSlow = (this.krazothBoss.cutsceneTimeScale !== undefined) ? this.krazothBoss.cutsceneTimeScale : 1.0;
              this.heroYaw = Math.atan2(cFwd.x, cFwd.z);
              this.vel.set(cFwd.x * (14.5 * cutSlow), 0, cFwd.z * (14.5 * cutSlow));
              this.playAnim('Flight_Fast', 0.16);
            } else {
              this.vel.multiplyScalar(Math.max(0, 1 - dt * 5.0));
            }
          } else {
            const backLand = this.krazothBoss.tryLandOnBack ? this.krazothBoss.tryLandOnBack(this.pos, this.vel, !hasHorizInput || this.vel.y < -1.0) : null;
            if (backLand) {
              this.pos.y = backLand.surfaceY;
              this.vel.set(0, 0, 0);
              this.isFlying = false;
              this.isGrounded = true;
              this.onKrazothBack = true;
              this.krazothBoss.playerOnBack = true;
              this.flightCurve = 0;
              this.peakAirY = this.pos.y;
              this.updateModeBadge();
            } else if (this.krazothBoss.resolvePlayerCollision) {
              this.onKrazothBack = false;
              this.krazothBoss.playerOnBack = false;
              this.krazothBoss.resolvePlayerCollision(this.pos, false, this.vel);
            }
          }
        }
        if (!this.inDeepSpace && this.pos.y < 760 && this.desertWorld) {
          const canBreachRock = (this.vel.length() >= 22.0 || (this.super2Blend || 0) > 0.08);
          if (this.desertWorld.resolveRockCollision) {
            this.desertWorld.resolveRockCollision(this.pos, canBreachRock);
          }
          if (this.pos.y < 85 && this.ioVolcano && this.ioVolcano.resolveIsletCollision) {
            this.ioVolcano.resolveIsletCollision(this.pos);
          }
          if (this.pos.y < 65 && this.creatureHerds && this.creatureHerds.resolvePlayerCollision) {
            this.creatureHerds.resolvePlayerCollision(this.pos);
          }
          if (this.desertWorld.updateSupersonicBreach) {
            this.desertWorld.updateSupersonicBreach(dt, this.pos, this.vel, true, this.super2Blend || 0, this.getRockDestructCallbacks());
          }
        }
        // No espaço e planeta: cenário ultra-amplo sem barreira invisível próxima nos lados!
        if (!this.inDeepSpace && this.spaceBlend < 0.25) {
          const flyDist = Math.hypot(this.pos.x, this.pos.z);
          if (flyDist > 18000) {
            const fClamp = 18000 / flyDist;
            this.pos.x *= fClamp;
            this.pos.z *= fClamp;
          }
        }
        // Colisão suave na esfera do Nosso Planeta (quando orbitando o lado escuro/inferior fora da entrada do deserto)
        if (this.inDeepSpace && this.homeSpaceCenter) {
          const dHome = this.pos.distanceTo(this.homeSpaceCenter);
          const nearDesertEntry = (this.pos.y > 100 && Math.hypot(this.pos.x, this.pos.z) < 6600);
          if (!nearDesertEntry && dHome < this.homeSpaceRad + 150) {
            const pushN = _physMoveDir.subVectors(this.pos, this.homeSpaceCenter).normalize();
            this.pos.copy(this.homeSpaceCenter).addScaledVector(pushN, this.homeSpaceRad + 150);
          }
        }
        // No núcleo de Júpiter: SEM parede esférica invisível! Permite voar livremente por todo o planeta!
        const groundLimitY = this.inDeepSpace ? -250000 : (this.spaceBlend > 0.70 ? -250000 : getGroundHeight(this.pos.x, this.pos.z, this.pos.y));
        this.pos.y = THREE.MathUtils.clamp(this.pos.y, groundLimitY, 250000);
        this.peakAirY = Math.max(this.peakAirY, this.pos.y);

        const horizSpdSq = this.vel.x * this.vel.x + this.vel.z * this.vel.z;
        const horizSpd = Math.sqrt(horizSpdSq);
        if (this.isLaserFiring) {
          const aimYaw = Math.atan2(camDir3D.x, camDir3D.z);
          this.heroYaw = lerpAngle(this.heroYaw, aimYaw, 1 - Math.exp(-13 * dt));
        } else if (horizSpdSq > 4.0) {
          const desiredYaw = Math.atan2(this.vel.x, this.vel.z);
          this.heroYaw = lerpAngle(this.heroYaw, desiredYaw, 1 - Math.exp(-8.5 * dt));
        }

        // Combina comando lateral (A/D) + giro de mouse 360° para ativar Animação de Curva Voando (voo original clássico!)
        const mouseTurn = THREE.MathUtils.clamp(-yawRate * 0.55, -1.0, 1.0);
        const rawCurve = hasHorizInput ? THREE.MathUtils.clamp(rIn * 0.95 + mouseTurn * 0.85, -1.0, 1.0) : 0.0;
        this.flightCurve = THREE.MathUtils.lerp(this.flightCurve, rawCurve, 1 - Math.exp(-8.5 * dt));

        const spd = this.vel.length();
        // Orientação 3D completa sem Gimbal Lock (voo clássico original):
        // - Ao pairar/subir parado (sem WASD e não invertido), mantém tronco 100% EM PÉ
        // - Ao voar com WASD ou passar o limite de ponta-cabeça, alinha ao vetor 3D do voo/loop!
        if (this.isLaserFiring) {
          this._flyFwd.copy(camDir3D);
        } else if (hasHorizInput && horizSpd > 1.8) {
          this._flyFwd.copy(this.vel).normalize();
        } else if (this.isInvertedFlight) {
          this._flyFwd.copy(camDir3D);
        } else {
          this._flyFwd.set(Math.sin(this.heroYaw), 0, Math.cos(this.heroYaw)).normalize();
        }
        const loopWeight = this.isInvertedFlight
          ? 1.0
          : (hasHorizInput ? ((Math.abs(spCam) > 0.55 || spd > 8.0) ? 1.0 : 0.25) : 0.0);
        this._flyUp.set(0, 1, 0).lerp(camUp3D, loopWeight);
        if (this._flyUp.lengthSq() < 1e-4) this._flyUp.copy(camUp3D);
        this._flyUp.normalize();
        // Ortogonaliza base (+X direita, +Y cabeça/costas, +Z frente do herói)
        this._flyRight.crossVectors(this._flyUp, this._flyFwd);
        if (this._flyRight.lengthSq() < 1e-4) this._flyRight.copy(camRight3D).negate();
        else this._flyRight.normalize();
        this._flyUp.crossVectors(this._flyFwd, this._flyRight).normalize();
        this._flyMat.makeBasis(this._flyRight, this._flyUp, this._flyFwd);
        this._flyQuatTarget.setFromRotationMatrix(this._flyMat);
        const targetRoll = -this.flightCurve * (isFast ? 0.36 : 0.28);
        this.visualRoll = THREE.MathUtils.lerp(this.visualRoll, targetRoll, 1 - Math.exp(-7.5 * dt));
        this.visualPitch = 0;
        this._flyRollQ.setFromAxisAngle(this._axisZ, this.visualRoll);
        this._flyQuatTarget.multiply(this._flyRollQ);
        this.heroFlyQuat.slerp(this._flyQuatTarget, 1 - Math.exp(-8.5 * dt));

        // Efeito cinematográfico de RE-IMPULSO no voo:
        // Soltou Shift voando rápido -> breve pose Flight_Idle + pancada de vento ao redor + câmera aproxima!
        // Voltou a segurar Shift -> pancada de vento explosiva + câmera ESTICA de volta disparando no ar!
        const shiftFlyingNow = Boolean(shift && hasHorizInput);
        if (this.reboostPoseTimer > 0) this.reboostPoseTimer = Math.max(0, this.reboostPoseTimer - dt);
        if (this.reboostReadyTimer > 0) this.reboostReadyTimer = Math.max(0, this.reboostReadyTimer - dt);
        if (this.wasFlightShift && !shiftFlyingNow && spd > 14.0) {
          this.reboostPoseTimer = 0.52;
          this.reboostReadyTimer = 1.65;
          if (this.flightFX && this.flightFX.triggerWindPulse) {
            this.flightFX.triggerWindPulse(this.pos, this.vel, false);
          }
          this.triggerPulseShock(0.75, 0.28, this.pos);
          this.shakeTrauma = Math.max(this.shakeTrauma, 0.38);
          for (let i = 0; i < this.activeCapeSims.length; i++) {
            this.activeCapeSims[i].triggerImpulse(3.4, -2.6, this._flyFwd);
          }
        } else if (!this.wasFlightShift && shiftFlyingNow && this.reboostReadyTimer > 0) {
          this.reboostPoseTimer = 0;
          this.reboostReadyTimer = 0;
          this.stretchBurst = 1.30;
          this.landFovKick = 9.5;
          this.shakeTrauma = Math.max(this.shakeTrauma, 0.68);
          if (this.flightFX && this.flightFX.triggerWindPulse) {
            this.flightFX.triggerWindPulse(this.pos, this._flyFwd, true);
          }
          this.triggerPulseShock(1.10, 0.30, this.pos);
          if (this.laserFX && this.laserFX.playTakeoffBoom) this.laserFX.playTakeoffBoom();
          for (let i = 0; i < this.activeCapeSims.length; i++) {
            this.activeCapeSims[i].triggerImpulse(6.2, 4.2, this._flyFwd);
          }
        }
        this.wasFlightShift = shiftFlyingNow;

        // Escolhe animação de voo: quando sobe/desce parado (sem WASD) ou no breve re-impulso, permanece em Flight_Idle!
        if (this.actionLockTimer <= 0) {
          if (this.reboostPoseTimer > 0 && !shiftFlyingNow) {
            this.playAnim('Flight_Idle', 0.16);
          } else if (isFast || (hasHorizInput && spd > 22)) {
            if (this.flightCurve < -0.26 && this.actions['Flight_CurveL']) {
              this.playAnim('Flight_CurveL', 0.18);
            } else if (this.flightCurve > 0.26 && this.actions['Flight_CurveR']) {
              this.playAnim('Flight_CurveR', 0.18);
            } else {
              this.playAnim('Flight_Fast', 0.18);
            }
          } else if (hasHorizInput) {
            if (this.flightCurve < -0.45 && this.actions['Flight_CurveL']) {
              this.playAnim('Flight_CurveL', 0.22);
            } else if (this.flightCurve > 0.45 && this.actions['Flight_CurveR']) {
              this.playAnim('Flight_CurveR', 0.22);
            } else {
              this.playAnim('Flight_Hover', 0.22);
            }
          } else {
            this.playAnim('Flight_Idle', 0.26);
          }
        }

        const gY = getGroundHeight(this.pos.x, this.pos.z, this.pos.y);
        const altAbove = this.pos.y - gY;

        // Sobrevoando próximo ao chão (alt < 14.5m): ergue cortinas dinâmicas de poeira pra cima e deixa sulco/rastro físico!
        if (altAbove > 0.08 && altAbove < 14.5 && this.flightFX && this.flightFX.spawnLowFlightGroundDust) {
          const prox = THREE.MathUtils.clamp(1.0 - altAbove / 14.5, 0.14, 1.0);
          this.lowFlightDustTimer = (this.lowFlightDustTimer || 0) + dt;
          const interval = THREE.MathUtils.lerp(0.056, 0.018, Math.min(1, prox * 0.72 + (spd / 32) * 0.52));
          if (this.lowFlightDustTimer >= interval) {
            this.lowFlightDustTimer = 0;
            this.flightFX.spawnLowFlightGroundDust(new THREE.Vector3(this.pos.x, gY, this.pos.z), this.vel, prox);
          }
          // Estampa marcas leves e espaçadas apenas quando voando devagar sobre o patch local visível (ZERO flood de Canvas 1024x1024 no voo!)
          if (horizSpd > 2.0 && horizSpd < 23.0 && this.carvableGroundData && this.carvableGroundData.mesh && this.carvableGroundData.mesh.visible) {
            if (!this.prevLowFlightTrackPos) {
              this.prevLowFlightTrackPos = { x: this.pos.x, z: this.pos.z };
            } else {
              const dSkim = Math.hypot(this.pos.x - this.prevLowFlightTrackPos.x, this.pos.z - this.prevLowFlightTrackPos.z);
              if (dSkim >= 3.2 && dSkim < 11.0) {
                const dirX = (this.pos.x - this.prevLowFlightTrackPos.x) / dSkim;
                const dirZ = (this.pos.z - this.prevLowFlightTrackPos.z) / dSkim;
                const sideX = -dirZ, sideZ = dirX;
                const spdW = Math.min(1.0, horizSpd / 16.0);
                const spreadW = 1.65 + (1.0 - prox) * 1.35;
                const lat = (Math.random() - 0.5) * 2.0 * spreadW;
                const back = -Math.random() * (dSkim + 1.2);
                const rad = (1.05 + Math.random() * 1.15) * (0.85 + (1.0 - prox) * 0.45);
                const str = (0.20 + Math.random() * 0.22) * prox * spdW;
                this.stampSandTrail(
                  this.pos.x + dirX * back + sideX * lat,
                  this.pos.z + dirZ * back + sideZ * lat,
                  Math.random() * Math.PI * 2,
                  rad,
                  str,
                  false
                );
                this.prevLowFlightTrackPos.x = this.pos.x;
                this.prevLowFlightTrackPos.z = this.pos.z;
              } else if (dSkim >= 11.0) {
                this.prevLowFlightTrackPos.x = this.pos.x;
                this.prevLowFlightTrackPos.z = this.pos.z;
              }
            }
          }
        } else {
          this.prevLowFlightTrackPos = null;
        }

        // Toque no chão durante voo:
        // - Descida lenta/suave -> pousa andando fluido soltando leve poeira em volta!
        // - Mergulho rápido / alta velocidade -> pouso heroico pesado e robusto!
        if (this.pos.y <= gY + 0.22 && (upIn < 0 || this.vel.y < -0.6)) {
          this.pos.y = gY;
          if (this.vel.y <= -12.5 || spd >= 22) {
            this.startHeroLanding();
          } else {
            this.softLandingTouchdown();
          }
          this.applyHeroTransform();
          return;
        }
      } else {
        // =================== MODO SOLO (LOCOMOÇÃO 8-DIR MIXAMO + PULO) ===================
        if (this.isSupersonic2) {
          this.isSupersonic2 = false;
          const btnS2 = document.getElementById('btn-supersonic2');
          if (btnS2) btnS2.classList.remove('active');
        }
        this.super2Blend = THREE.MathUtils.lerp(this.super2Blend, 0, 1 - Math.exp(-6 * dt));
        this.shiftHoldFlightTime = 0;
        this.flightCurve = THREE.MathUtils.lerp(this.flightCurve, 0, 1 - Math.exp(-10 * dt));
        const gY = getGroundHeight(this.pos.x, this.pos.z, this.pos.y);

        if (this.actionLockTimer > 0) {
          if (this.pos.y > gY + 0.02) {
            this.vel.y -= 62 * dt;
            this.pos.y += this.vel.y * dt;
            if (this.pos.y <= gY) {
              this.pos.y = gY;
              this.vel.set(0, 0, 0);
              this.isGrounded = true;
              const dropH = Math.max(this.landingDropHeight || 8, this.peakAirY - gY, 5.0);
              const impactScale = THREE.MathUtils.clamp(0.75 + Math.pow(Math.max(0, dropH - 4.0) / 28.0, 0.62) * 1.15, 0.75, 2.95);
              this.triggerLandingShockwave(impactScale);
              this.peakAirY = this.pos.y;
            }
          } else {
            this.pos.y = gY;
          }
          this.applyHeroTransform();
          return;
        }

        // Locomoção a pé independente da rotação da câmera: girar a câmera 360° enquanto anda/corre NÃO interfere na direção do player!
        const hasKeyIn = (fIn !== 0 || rIn !== 0);
        if (this.isLaserFiring || this.strafeMode) {
          this.groundMoveRefYaw = this.camYaw;
        } else if (hasKeyIn && !this._wasGroundMoving) {
          this.groundMoveRefYaw = this.camYaw;
        }
        this._wasGroundMoving = hasKeyIn;
        const refYaw = (this.groundMoveRefYaw !== undefined) ? this.groundMoveRefYaw : this.camYaw;
        const refFwd = _physCamDir3D.set(-Math.sin(refYaw), 0, -Math.cos(refYaw));
        const refRight = _physCamUp3D.set(Math.cos(refYaw), 0, -Math.sin(refYaw));
        const inputVec = _physMoveDir.set(0, 0, 0);
        inputVec.addScaledVector(refFwd, fIn);
        inputVec.addScaledVector(refRight, rIn);
        const hasMove = inputVec.lengthSq() > 0.001;
        if (hasMove) inputVec.normalize();

        if (shift && hasMove && fIn > 0) this.sprintHoldTime += dt;
        else this.sprintHoldTime = 0;

        if (this.runBrakeTimer > 0) this.runBrakeTimer = Math.max(0, this.runBrakeTimer - dt);

        // Detecta PARADA BRUSCA NORMAL CORRENDO (transição limpa para Idle + rajada de vento e poeira, SEM levantar braço!)
        const curHorizSpd = Math.hypot(this.vel.x, this.vel.z);
        if (this.isGrounded && !hasMove && this.prevGroundSpeed > 5.8 && this.runBrakeTimer <= 0) {
          this.runBrakeTimer = 0.42;
          this.playAnim('Idle', 0.22);
          _heroFwd.set(Math.sin(this.heroYaw), 0, Math.cos(this.heroYaw)).normalize();
          if (this.flightFX) this.flightFX.triggerRunBrakeDust(this.pos, _heroFwd);
          for (let i = 0; i < this.activeCapeSims.length; i++) {
            this.activeCapeSims[i].triggerImpulse(3.6, -2.8, _heroFwd);
          }
          this.shakeTrauma = Math.max(this.shakeTrauma, 0.22);
        }
        if (hasMove && this.runBrakeTimer > 0) this.runBrakeTimer = 0;

        const isSprint = shift && this.sprintHoldTime > 0.32 && fIn > 0;
        // ARRASTO VISCOSO REAL NA ÁGUA DENSA DE ENXOFRE: quando o player anda em rios/mares de enxofre, fica bem mais lento!
        const sulfurDepth = (this.ioVolcano && this.ioVolcano.getSulfurWaterDepth && this.isGrounded)
          ? this.ioVolcano.getSulfurWaterDepth(this.pos.x, this.pos.z)
          : 0;
        const inSulfurWater = sulfurDepth > 0.08;
        const waterSlowMul = inSulfurWater
          ? THREE.MathUtils.lerp(0.64, 0.28, THREE.MathUtils.clamp((sulfurDepth - 0.08) / 1.12, 0, 1))
          : 1.0;
        this._sulfurWaterSlow = waterSlowMul;
        const rawTargetSpeed = hasMove ? (isSprint ? 17.5 : (shift ? 10.8 : 3.4)) : 0;
        const targetSpeed = rawTargetSpeed * waterSlowMul;

        // (Sem círculos repetitivos em volta do player: o rastro realista atrás do movimento é desenhado direto no shader de io_volcano.js!)

        let targetVx = hasMove ? inputVec.x * targetSpeed : 0;
        let targetVz = hasMove ? inputVec.z * targetSpeed : 0;

        // RECUO CINEMATOGRÁFICO DO LASER NO SOLO: empurra o herói lentamente para trás pela força dos feixes + poeira nos pés!
        const laserPwrNow = (this.isLaserFiring && this.isGrounded && this.laserFX) ? this.laserFX.intensity : 0;
        if (laserPwrNow > 0.15) {
          const backX = -Math.sin(this.heroYaw);
          const backZ = -Math.cos(this.heroYaw);
          const recoilSpd = (hasMove ? 0.55 : 1.32) * laserPwrNow;
          targetVx += backX * recoilSpd;
          targetVz += backZ * recoilSpd;
          this.recoilDustTimer += dt;
          if (this.recoilDustTimer >= 0.085 && this.flightFX) {
            this.recoilDustTimer = 0;
            this.flightFX.spawnRunDust(this.pos, new THREE.Vector3(-backX * 5.2, 0, -backZ * 5.2), false);
          }
        }

        // Na parada brusca, desacelera com derrapada realista (accel=6.2) em vez de travar seco!
        const accel = hasMove ? 14 : (laserPwrNow > 0.15 ? 8.5 : (this.runBrakeTimer > 0 ? 6.2 : 18));
        this.vel.x = THREE.MathUtils.lerp(this.vel.x, targetVx, 1 - Math.exp(-accel * dt));
        this.vel.z = THREE.MathUtils.lerp(this.vel.z, targetVz, 1 - Math.exp(-accel * dt));
        this.prevGroundSpeed = this.isGrounded ? curHorizSpd : 0;

        // Rastro contínuo de poeira atrás dos pés correndo / em sprint!
        if (this.isGrounded && curHorizSpd > 4.6 && this.flightFX) {
          this.runDustTimer += dt;
          const dustInterval = isSprint ? 0.040 : 0.068;
          if (this.runDustTimer >= dustInterval) {
            this.runDustTimer = 0;
            this.flightFX.spawnRunDust(this.pos, this.vel, isSprint);
          }
        }

        if (!this.isGrounded) {
          this.vel.y -= 23.5 * dt;
          this.peakAirY = Math.max(this.peakAirY, this.pos.y);
        }

        this.pos.x += this.vel.x * dt;
        this.pos.z += this.vel.z * dt;
        this.pos.y += this.vel.y * dt;
        if (this.desertWorld && this.desertWorld.resolveRockCollision) {
          this.desertWorld.resolveRockCollision(this.pos);
        }
        if (this.ioVolcano && this.ioVolcano.resolveIsletCollision) {
          this.ioVolcano.resolveIsletCollision(this.pos);
        }
        if (this.creatureHerds && this.creatureHerds.resolvePlayerCollision) {
          this.creatureHerds.resolvePlayerCollision(this.pos);
        }
        if (this.giantFossils && this.giantFossils.resolvePlayerCollision) {
          this.giantFossils.resolvePlayerCollision(this.pos);
        }

        // Suporte real de plataforma móvel em cima das costas gigantes da Serpente/Tubarão dentro de Júpiter!
        let krazothBackSurf = null;
        if (this.inDeepSpace && this.krazothBoss && this.krazothBoss.getBackWalkSurface) {
          krazothBackSurf = this.krazothBoss.getBackWalkSurface(this.pos);
          if (this.onKrazothBack && krazothBackSurf && krazothBackSurf.carryDelta) {
            this.pos.add(krazothBackSurf.carryDelta);
            krazothBackSurf = this.krazothBoss.getBackWalkSurface(this.pos);
          } else if (this.onKrazothBack && this.krazothBoss.backCarryDelta) {
            this.pos.add(this.krazothBoss.backCarryDelta);
            krazothBackSurf = this.krazothBoss.getBackWalkSurface(this.pos);
          }
          if (krazothBackSurf && krazothBackSurf.supported) {
            this.onKrazothBack = true;
            this.krazothBoss.playerOnBack = true;
          } else {
            this.onKrazothBack = false;
            this.krazothBoss.playerOnBack = false;
            if (this.krazothBoss.resolvePlayerCollision) {
              this.krazothBoss.resolvePlayerCollision(this.pos, false, this.vel);
            }
          }
        } else {
          this.onKrazothBack = false;
          if (this.krazothBoss) this.krazothBoss.playerOnBack = false;
        }

        const distCenter = Math.hypot(this.pos.x, this.pos.z);
        if (!this.inDeepSpace && distCenter > 18000) {
          const clampScale = 18000 / distCenter;
          this.pos.x *= clampScale;
          this.pos.z *= clampScale;
        }

        const onBackNow = Boolean(krazothBackSurf && krazothBackSurf.supported);
        const newGroundY = onBackNow
          ? krazothBackSurf.surfaceY
          : (this.inDeepSpace ? -250000 : getGroundHeight(this.pos.x, this.pos.z, this.pos.y));
        // Impede 100% atravessar o dorso quando a serpente sobe/ondula sob os pés do jogador!
        if (onBackNow && this.pos.y < newGroundY) {
          this.pos.y = newGroundY;
          if (this.vel.y < 0) this.vel.y = 0;
          this.isGrounded = true;
          this.peakAirY = newGroundY;
        }
        // Se saiu andando pelas bordas reais das escamas em Júpiter e começou a cair, ativa voo suavemente!
        if (this.inDeepSpace && !onBackNow && this.vel.y < -14.0) {
          this.isFlying = true;
          this.isGrounded = false;
          this.onKrazothBack = false;
          this.updateModeBadge();
        }
        const stepDownTol = onBackNow ? 6.5 : 1.35;
        const airLeaveTol = onBackNow ? 1.85 : 0.18;
        if (this.pos.y <= newGroundY + 0.04 && this.vel.y <= 0) {
          const dropH = onBackNow ? Math.min(1.0, this.peakAirY - newGroundY) : (this.peakAirY - newGroundY);
          this.pos.y = newGroundY;
          this.vel.y = 0;
          if (!this.isGrounded) {
            this.isGrounded = true;
            this.jumpAnimTimer = 0;
            if (dropH > 4.2) {
              this.startHeroLanding();
              this.applyHeroTransform();
              return;
            } else if (dropH > 1.35) {
              this.triggerLandingShockwave(0.48);
              if (!hasMove) {
                this.landGraceTimer = 0.28;
                this.playAnim('Land', 0.08, THREE.LoopOnce, 1.15);
              }
            } else if (dropH > 0.35) {
              if (this.desertWorld && this.desertWorld.shatterBouldersAtLanding) {
                const brokenB = this.desertWorld.shatterBouldersAtLanding(this.pos, 1.45, 0.72, this.getRockDestructCallbacks());
                if (brokenB > 0) this.pos.y = getGroundHeight(this.pos.x, this.pos.z, this.pos.y);
              }
              if (this.flightFX && this.flightFX.spawnFootstepPuff) this.flightFX.spawnFootstepPuff(this.pos, 5.5, false);
              if (this.laserFX && this.laserFX.playFootstep) this.laserFX.playFootstep(0.75);
              this.stepThumpVel = Math.min(this.stepThumpVel, -0.42);
            }
          }
          this.peakAirY = this.pos.y;
        } else if (this.isGrounded && this.vel.y <= 0 && (this.pos.y - newGroundY) > 0 && (this.pos.y - newGroundY) < stepDownTol) {
          // Mantém os pés colados nas escamas curvas/inclinadas da serpente em movimento e nas encostas sem flutuar!
          this.pos.y = newGroundY;
          this.vel.y = 0;
          this.peakAirY = newGroundY;
        } else if (this.pos.y > newGroundY + airLeaveTol) {
          this.isGrounded = false;
        }

        // Câmera 360° livre ao redor quando parado! O corpo só vira ao andar/correr ou ao disparar o Laser!
        if (this.isLaserFiring) {
          const camHeading = Math.atan2(camFwd.x, camFwd.z);
          this.heroYaw = lerpAngle(this.heroYaw, camHeading, 1 - Math.exp(-14 * dt));
        } else if (this.strafeMode) {
          if (hasMove) {
            const camHeading = Math.atan2(camFwd.x, camFwd.z);
            this.heroYaw = lerpAngle(this.heroYaw, camHeading, 1 - Math.exp(-13 * dt));
          }
        } else if (hasMove) {
          const moveYaw = Math.atan2(inputVec.x, inputVec.z);
          this.heroYaw = lerpAngle(this.heroYaw, moveYaw, 1 - Math.exp(-12 * dt));
        }

        // Leve inclinação para trás nos calcanhares durante a parada brusca correndo!
        const brakeTilt = this.runBrakeTimer > 0 ? -0.14 * (this.runBrakeTimer / 0.46) : 0;
        this.visualPitch = THREE.MathUtils.lerp(this.visualPitch, brakeTilt, 1 - Math.exp(-12 * dt));
        this.visualRoll = THREE.MathUtils.lerp(this.visualRoll, 0, 1 - Math.exp(-12 * dt));

        if (this.peacockAttackTimer > 0) this.peacockAttackTimer = Math.max(0, this.peacockAttackTimer - dt);
        const morphActive = Boolean(this.suitMorphState && this.suitMorphState.active);
        if (!this.isGrounded) {
          if (this.vel.y < -8.8 && this.jumpAnimTimer <= 0) this.playAnim('Fall', 0.16);
        } else if (this.landGraceTimer <= 0 && this.runBrakeTimer <= 0 && !(this.peacockAttackTimer > 0) && !morphActive) {
          const waterAnimMul = (this._sulfurWaterSlow !== undefined && this._sulfurWaterSlow < 0.99) ? (0.48 + 0.52 * this._sulfurWaterSlow) : 1.0;
          const runTScale = (isSprint ? 1.44 : (shift ? 1.22 : 1.0)) * waterAnimMul;
          if (!hasMove) this.playAnim('Idle', 0.20, THREE.LoopRepeat, 1.0);
          else if (this.strafeMode) this.playAnim(this.pickDirectionalClip(shift, isSprint, fIn, rIn), 0.14, THREE.LoopRepeat, runTScale);
          else this.playAnim(isSprint ? 'Sprint_Fwd' : (shift ? 'Run_Fwd' : 'Walk_Fwd'), 0.15, THREE.LoopRepeat, runTScale);
        }
      }

      this.applyHeroTransform();
    }

    applyHeroTransform() {
      this.heroRoot.position.copy(this.pos);
      if (this.isFlying) {
        this.heroRoot.quaternion.copy(this.heroFlyQuat);
        if (this.heroModel) {
          const tClk = this.clock ? this.clock.elapsedTime : 0;
          const hoverBobAmp = 1.0 - THREE.MathUtils.smoothstep(this.vel.length(), 4.0, 18.0);
          this.heroModel.position.y = Math.sin(tClk * 2.15) * 0.065 * hoverBobAmp;
          this.heroModel.rotation.set(0, 0, 0);
        }
      } else {
        this.heroRoot.rotation.set(0, this.heroYaw, 0, 'YXZ');
        this.heroFlyQuat.copy(this.heroRoot.quaternion);
        if (this.heroModel) {
          const fY = this.morphFloatY || 0;
          const cDrop = (this.morphRiseCrouch || 0) * 0.52;
          this.heroModel.position.y = (fY > 0.02 ? fY : (this.footGroundAdjust - cDrop));
          this.heroModel.rotation.set(this.visualPitch + (this.morphSwayPitch || 0), 0, this.visualRoll + (this.morphSwayRoll || 0), 'YXZ');
        }
      }
    }

    // Mantém os pés pisando FIRME no chão (sem flutuar nem afundar!) + detecta cada pisada real (L/R) com poeira, som e peso!
    updateFootGrounding(dt) {
      if (!this.heroModel || !this.leftFootBone || !this.rightFootBone) return;
      if (!this.isGrounded || this.isFlying || (this.currentCharId === 'hero_peacock' && (this.peacockAttackTimer || 0) > 0)) {
        this.footGroundAdjust = THREE.MathUtils.lerp(this.footGroundAdjust, 0, 1 - Math.exp(-12 * dt));
        this.heroModel.position.y = this.footGroundAdjust;
        this.footState[0].wasAir = true;
        this.footState[1].wasAir = true;
        return;
      }

      const gY = getGroundHeight(this.pos.x, this.pos.z, this.pos.y);
      // Remove temporariamente o ajuste anterior para ler a altura real dos ossos dos pés na animação atual
      const prevAdj = this.heroModel.position.y;
      this.heroModel.position.y = 0;
      this.heroRoot.updateMatrixWorld(true);

      this.leftFootBone.getWorldPosition(_bonePosA);
      let lY = _bonePosA.y;
      const lX = _bonePosA.x, lZ = _bonePosA.z;
      if (this.leftToeBone) {
        this.leftToeBone.getWorldPosition(_bonePosB);
        if (_bonePosB.y < lY) lY = _bonePosB.y;
      }

      this.rightFootBone.getWorldPosition(_bonePosA);
      let rY = _bonePosA.y;
      const rX = _bonePosA.x, rZ = _bonePosA.z;
      if (this.rightToeBone) {
        this.rightToeBone.getWorldPosition(_bonePosB);
        if (_bonePosB.y < rY) rY = _bonePosB.y;
      }

      // Altura real do terreno SOB CADA PÉ (em subidas/descidas de duna o pé de cima não atravessa mais o chão!)
      const gL = getGroundHeight(lX, lZ, lY);
      const gR = getGroundHeight(rX, rZ, rY);
      const rawMinRel = Math.min(lY - gL, rY - gR);
      // Auto-calibra a espessura exata da sola da bota quando parado em Idle
      if (!this.footCalibrated && this.activeAnimName === 'Idle') {
        this.footSoleOffset = THREE.MathUtils.clamp(rawMinRel, 0.03, 0.14);
        this.footCalibrated = true;
      }

      // Pés AFUNDANDO levemente na areia fofa do deserto (-4.4cm andando, -6.2cm correndo -> pisada realista!)
      const gSpd = Math.hypot(this.vel.x, this.vel.z);
      const sandSink = 0.044 + THREE.MathUtils.clamp((gSpd - 2.0) / 8.0, 0, 1) * 0.020;
      const lClear = (lY - gL) - this.footSoleOffset;
      const rClear = (rY - gR) - this.footSoleOffset;
      const minClear = Math.min(lClear, rClear);
      const targetAdj = THREE.MathUtils.clamp(-minClear - sandSink, -0.18, 0.08);
      this.footGroundAdjust = THREE.MathUtils.lerp(prevAdj, targetAdj, 1 - Math.exp(-22 * dt));
      this.heroModel.position.y = this.footGroundAdjust;
      this.heroRoot.updateMatrixWorld(true);

      // Detecta pisada firme real de cada pé (esquerdo / direito) + deformação contínua de sulco na areia ao andar/correr!
      const isSprint = gSpd > 8.6;
      const moveDir = gSpd > 0.2 ? _heroFwd.set(this.vel.x / gSpd, 0, this.vel.z / gSpd) : _heroFwd.set(Math.sin(this.heroYaw), 0, Math.cos(this.heroYaw));
      const feet = [
        { clear: lClear, x: lX, z: lZ, st: this.footState[0] },
        { clear: rClear, x: rX, z: rZ, st: this.footState[1] },
      ];
      for (let i = 0; i < 2; i++) {
        const f = feet[i];
        if (f.st.cd > 0) f.st.cd -= dt;
        // Arrasto contínuo dos pés na areia fofa -> deforma e abre rastro 3D visível a cada passo!
        if (gSpd > 0.45 && f.clear <= 0.11 && this.actionLockTimer <= 0) {
          const prev = this.prevFootTrackPos && this.prevFootTrackPos[i];
          if (prev) {
            const dStep = Math.hypot(f.x - prev.x, f.z - prev.z);
            if (dStep >= 0.13 && dStep < 1.8) {
              this.stampSandDragSegment(prev.x, prev.z, f.x, f.z, isSprint ? 0.24 : 0.20, isSprint ? 0.82 : 0.62);
              prev.x = f.x; prev.z = f.z;
            } else if (dStep >= 1.8) {
              prev.x = f.x; prev.z = f.z;
            }
          } else if (this.prevFootTrackPos) {
            this.prevFootTrackPos[i] = { x: f.x, z: f.z };
          }
        } else if (this.prevFootTrackPos) {
          this.prevFootTrackPos[i] = null;
        }
        if (f.clear > 0.085) {
          f.st.wasAir = true;
        } else if (f.st.wasAir && f.clear <= 0.045 && f.st.cd <= 0 && gSpd > 0.55 && this.actionLockTimer <= 0) {
          f.st.wasAir = false;
          f.st.cd = isSprint ? 0.19 : 0.25;
          const spdNorm = THREE.MathUtils.clamp(gSpd / 10.5, 0.28, 1.0);
          if (this.flightFX && this.flightFX.spawnFootstepPuff) {
            this.flightFX.spawnFootstepPuff(_footPuffPos.set(f.x, gY, f.z), gSpd, isSprint, moveDir);
          }
          // Estampa pegada 3D real afundada na areia (com borda elevada e dissipação pelo vento!)
          this.spawnSandFootprint(f.x, f.z, this.heroYaw, i === 0, 0.90 + 0.38 * spdNorm);
          if (this.laserFX && this.laserFX.playFootstep) {
            this.laserFX.playFootstep(spdNorm);
          }
          // Peso sutil e firme na câmera a cada pisada!
          this.stepThumpVel = Math.min(this.stepThumpVel, -(0.22 + 0.34 * spdNorm));
        }
      }
      // Garante rastro 3D contínuo mesmo em giros/corridas rápidas ou derrapadas + empurra areia cobrindo buracos próximos!
      if (gSpd > 0.35 && this.actionLockTimer <= 0) {
        this.pushSandIntoCraters(this.pos.x, this.pos.z, this.vel.x, this.vel.z, dt);
      }
      if (gSpd > 0.55 && this.actionLockTimer <= 0) {
        if (!this.prevBodyTrackPos) {
          this.prevBodyTrackPos = { x: this.pos.x, z: this.pos.z };
        } else {
          const bd = Math.hypot(this.pos.x - this.prevBodyTrackPos.x, this.pos.z - this.prevBodyTrackPos.z);
          if (bd >= 0.28) {
            const sideOff = 0.15 * ((Math.floor(this.stridePhase * 2) % 2 === 0) ? 1 : -1);
            const sx = -Math.cos(this.heroYaw) * sideOff;
            const sz =  Math.sin(this.heroYaw) * sideOff;
            this.stampSandTrail(this.pos.x + sx, this.pos.z + sz, this.heroYaw, 0.25, isSprint ? 0.95 : 0.72, true);
            this.prevBodyTrackPos.x = this.pos.x;
            this.prevBodyTrackPos.z = this.pos.z;
          }
        }
      } else {
        this.prevBodyTrackPos = null;
      }
    }

    // Restaura todos os ossos modificados proceduralmente ANTES do AnimationMixer (impede 100% giro acumulado 360°!)
    restoreProceduralBones() {
      for (let i = 0; i < this.proceduralSaves.length; i++) {
        const s = this.proceduralSaves[i];
        s.bone.quaternion.copy(s.q);
      }
      this.proceduralSaves.length = 0;
    }

    // Aplica rotação em espaço mundial convertida para o espaço local do osso pai (funciona em qualquer rig Tripo3D/Mixamo!)
    applyWorldBoneDelta(bone, worldAxis, angleRad) {
      if (!bone || !bone.parent || Math.abs(angleRad) < 0.0002) return;
      let alreadySaved = false;
      for (let i = 0; i < this.proceduralSaves.length; i++) {
        if (this.proceduralSaves[i].bone === bone) {
          alreadySaved = true;
          break;
        }
      }
      if (!alreadySaved) {
        this.proceduralSaves.push({ bone, q: bone.quaternion.clone() });
      }
      bone.parent.updateWorldMatrix(true, false);
      bone.parent.getWorldQuaternion(_qParentWorld);
      _qParentInv.copy(_qParentWorld).invert();
      _qWorldDelta.setFromAxisAngle(worldAxis, angleRad);
      _qLocalDelta.copy(_qParentInv).multiply(_qWorldDelta).multiply(_qParentWorld);
      bone.quaternion.premultiply(_qLocalDelta);
      bone.updateMatrixWorld(true);
    }

    // Olhar Tático com trava anatômica (vira pros lados onde você olha, mas TRAVA para nunca girar 360° nem olhar para trás!)
    // + Postura Cinemática do Laser (inclina o tronco um pouco pra frente + fecha as duas mãos em punhos firmes!)
    applyProceduralPose(dt) {
      if (!this.heroModel || this.actionLockTimer > 0) return;
      // Peacock usa 100% animações nativas do rig próprio (sem sobrescrever mãos/braços/tronco humanos quando a pé!)
      if (this.currentCharId === 'hero_peacock' && !(this.horseSystem && this.horseSystem.isMounted) && !(this.dragonSystem && this.dragonSystem.isMounted)) {
        return;
      }

      this.heroRoot.updateMatrixWorld(true);
      _heroFwd.set(Math.sin(this.heroYaw), 0, Math.cos(this.heroYaw)).normalize();
      // Direita real do herói em mundo (+Y up): heroFwd x +Y = (-cos(yaw), 0, sin(yaw))
      _heroRight.set(-Math.cos(this.heroYaw), 0, Math.sin(this.heroYaw)).normalize();

      // 1) POSTURA DE LASER + HOVER PARADO NO AR (braços mais fechados e punho bem fechado!) + CICLO NATURAL NO SOLO!
      const stanceTarget = this.isLaserFiring ? 1.0 : 0.0;
      this.laserStanceBlend = THREE.MathUtils.lerp(this.laserStanceBlend, stanceTarget, 1 - Math.exp(-(this.isLaserFiring ? 11 : 8) * dt));
      const lb = this.laserStanceBlend;

      // No voo parado no ar (Flight_Idle), aproxima bem os braços junto ao corpo (ZERO braços afastados!) e mantém punhos fechados;
      // ao voar para frente/curvas (Flight_Hover / Flight_Fast / Flight_CurveL / Flight_CurveR), preserva 100% o voo clássico original!
      const isHoverIdle = !this.isLaserFiring && this.isFlying && this.activeAnimName === 'Flight_Idle';
      this.hoverTuckBlend = THREE.MathUtils.lerp(this.hoverTuckBlend, isHoverIdle ? 1.0 : 0.0, 1 - Math.exp(-10.0 * dt));
      const ht = this.hoverTuckBlend;
      this.flyRigBlend = 0;

      // Quando parado no solo (Idle), fecha e abre os punhos suavemente de tempos em tempos!
      const isGroundIdle = !this.isLaserFiring && !this.isFlying && this.vel.lengthSq() < 0.8 && this.activeAnimName === 'Idle';
      if (isGroundIdle) {
        this.idleFistClock = (this.idleFistClock + dt) % 6.4;
        let cyc = 0.0;
        if (this.idleFistClock >= 2.8 && this.idleFistClock < 3.4) cyc = (this.idleFistClock - 2.8) / 0.6;
        else if (this.idleFistClock >= 3.4 && this.idleFistClock < 4.6) cyc = 1.0;
        else if (this.idleFistClock >= 4.6 && this.idleFistClock < 5.4) cyc = 1.0 - (this.idleFistClock - 4.6) / 0.8;
        const smoothCyc = cyc * cyc * (3 - 2 * cyc);
        this.idleFistBlend = THREE.MathUtils.lerp(this.idleFistBlend, smoothCyc * 0.96, 1 - Math.exp(-10 * dt));
      } else {
        this.idleFistBlend = THREE.MathUtils.lerp(this.idleFistBlend, 0.0, 1 - Math.exp(-10 * dt));
      }

      if (lb > 0.005) {
        // Postura de laser: SEM abrir os braços (mantém a pose da animação); só uma leve inclinação do tronco para frente
        const lean1 = (this.isGrounded ? -0.05 : -0.10) * lb;
        const lean2 = (this.isGrounded ? -0.08 : -0.13) * lb;
        this.applyWorldBoneDelta(this.spine1Bone, _heroRight, lean1);
        this.applyWorldBoneDelta(this.spine2Bone, _heroRight, lean2);
      } else if (ht > 0.01) {
        // Puxa ambos os braços bem rentes às laterais do tronco no idle no ar (Flight_Idle) -> ZERO braço afastado!
        const tuckRad = 0.36 * ht;
        this.applyWorldBoneDelta(this.leftArmBone, _heroFwd, -tuckRad);
        this.applyWorldBoneDelta(this.rightArmBone, _heroFwd, tuckRad);
        this.applyWorldBoneDelta(this.leftForeArmBone, _heroRight, 0.16 * ht);
        this.applyWorldBoneDelta(this.rightForeArmBone, _heroRight, 0.16 * ht);
      } else if (this.idleFistBlend > 0.05) {
        this.applyWorldBoneDelta(this.leftForeArmBone, _heroRight, 0.07 * this.idleFistBlend);
        this.applyWorldBoneDelta(this.rightForeArmBone, _heroRight, 0.07 * this.idleFistBlend);
      }

      // Atualiza matrizes dos braços/mãos antes de calcular eixos reais das palmas para fechar os punhos com perfeição!
      // Guerreiro Ferido (hero_scarred): mãos SEMPRE FECHADAS em punhos cerrados de fúria!
      // Guerreiro Original (hero_original) já tem mãos esculpidas -> mantém sem dobra extra.
      const fistAmt = this.currentCharId === 'hero_scarred'
        ? 1.0
        : ((ENABLE_PROCEDURAL_FISTS && this.currentCharId !== 'hero_original') ? Math.max(lb, ht, this.idleFistBlend) : 0);
      if (fistAmt > 0.008 && this.fingerBones.length > 0) {
        this.heroRoot.updateMatrixWorld(true);
        // Calcula base anatômica real de cada palma usando objetos pré-alocados (ZERO GC por frame!)
        const fillHandFrame = (side, handB, idxB, midB, pnkB) => {
          const out = _handFrames[side];
          if (!handB || !idxB || !midB || !pnkB) { out.valid = false; return null; }
          handB.getWorldPosition(_handTmpPH);
          idxB.getWorldPosition(_handTmpPI);
          midB.getWorldPosition(_handTmpPM);
          pnkB.getWorldPosition(_handTmpPP);
          out.handFwd.subVectors(_handTmpPM, _handTmpPH).normalize();
          out.across.subVectors(_handTmpPP, _handTmpPI).normalize(); // Indicador -> Mindinho
          out.palmIn.crossVectors(out.handFwd, out.across);
          if (side < 0) out.palmIn.negate();
          if (out.palmIn.lengthSq() < 1e-5) out.palmIn.copy(_heroRight).multiplyScalar(side < 0 ? 1 : -1);
          else out.palmIn.normalize();
          out.fingerAxis.crossVectors(out.handFwd, out.palmIn).normalize();
          out.valid = true;
          return out;
        };
        const hfLeft = fillHandFrame('-1', this.leftHandBone, this.leftIndex1Bone, this.leftMiddle1Bone, this.leftPinky1Bone);
        const hfRight = fillHandFrame('1', this.rightHandBone, this.rightIndex1Bone, this.rightMiddle1Bone, this.rightPinky1Bone);
        const handFrame = { '-1': hfLeft, '1': hfRight };

        // Ordena por segmento (1 -> 2 -> 3) para propagar corretamente a rotação da base até a ponta de cada dedo!
        for (let segPass = 1; segPass <= 3; segPass++) {
          for (let i = 0; i < this.fingerBones.length; i++) {
            const fb = this.fingerBones[i];
            if (fb.seg !== segPass) continue;
            const b = fb.bone;
            const hf = handFrame[fb.side];

            if (!fb.isThumb && hf) {
              // Todos os 4 dedos dobram firmes sobre o eixo real da palma (no Guerreiro Ferido fecha mais forte para punho bem cerrado!)
              const isScFist = this.currentCharId === 'hero_scarred';
              const curlDeg = isScFist
                ? (fb.seg === 1 ? 102 : (fb.seg === 2 ? 112 : 92))
                : (fb.seg === 1 ? 82 : (fb.seg === 2 ? 92 : 70));
              this.applyWorldBoneDelta(b, hf.fingerAxis, THREE.MathUtils.degToRad(curlDeg) * fistAmt);
              b.updateMatrixWorld(true);
            } else {
              // Dedão: no Guerreiro Ferido usa alinhamento vetorial direto PARA DENTRO por cima dos dedos dobrados (ZERO dedão bugado pra fora!)
              b.getWorldPosition(_bonePosA);
              if (b.children && b.children.length > 0) {
                b.children[0].getWorldPosition(_bonePosB);
                _boneDir.subVectors(_bonePosB, _bonePosA);
              } else {
                _boneDir.copy(hf ? hf.handFwd : new THREE.Vector3(0, -1, 0));
              }
              if (_boneDir.lengthSq() < 1e-6) _boneDir.set(0, -1, 0);
              else _boneDir.normalize();

              const isScFist = this.currentCharId === 'hero_scarred';
              if (hf && isScFist) {
                // Direção alvo geométrica exata entrando na palma e cruzando para o lado do dedo médio/mindinho!
                if (fb.seg === 1) {
                  _palmIn.copy(hf.across).multiplyScalar(0.88)
                    .addScaledVector(hf.palmIn, 0.78)
                    .addScaledVector(hf.handFwd, 0.22)
                    .normalize();
                } else if (fb.seg === 2) {
                  _palmIn.copy(hf.across).multiplyScalar(0.95)
                    .addScaledVector(hf.palmIn, 0.65)
                    .addScaledVector(hf.handFwd, -0.18)
                    .normalize();
                } else {
                  _palmIn.copy(hf.across).multiplyScalar(0.75)
                    .addScaledVector(hf.palmIn, 0.85)
                    .addScaledVector(hf.handFwd, -0.32)
                    .normalize();
                }
                const dotT = THREE.MathUtils.clamp(_boneDir.dot(_palmIn), -0.999, 0.999);
                const angT = Math.acos(dotT);
                _curlAxis.crossVectors(_boneDir, _palmIn);
                if (_curlAxis.lengthSq() > 1e-5 && angT > 0.02) {
                  _curlAxis.normalize();
                  const blendT = fb.seg === 1 ? 0.94 : (fb.seg === 2 ? 0.92 : 0.88);
                  this.applyWorldBoneDelta(b, _curlAxis, angT * blendT * fistAmt);
                  b.updateMatrixWorld(true);
                }
              } else {
                if (hf) {
                  _palmIn.copy(hf.across).multiplyScalar(fb.seg === 1 ? 0.78 : 0.56)
                    .addScaledVector(hf.palmIn, fb.seg === 1 ? 0.58 : 0.80)
                    .normalize();
                } else {
                  _palmIn.copy(_heroRight).multiplyScalar(fb.side < 0 ? 1 : -1);
                }
                _curlAxis.crossVectors(_boneDir, _palmIn);
                if (_curlAxis.lengthSq() > 1e-5) {
                  _curlAxis.normalize();
                  const curlDeg = fb.seg === 1 ? 46 : (fb.seg === 2 ? 48 : 42);
                  this.applyWorldBoneDelta(b, _curlAxis, THREE.MathUtils.degToRad(curlDeg) * fistAmt);
                  b.updateMatrixWorld(true);
                }
              }
            }
          }
        }
      }

      // 1B) GESTO DE ERGUER A MÃO DIREITA PARA ABRIR O PORTAL DO CAVALO (só com traje!)
      const isRaisingHand = Boolean(
        this.horseSystem &&
        (this.horseSystem.state === 'gesture' || this.horseSystem.state === 'portal_open')
      );
      this.summonHandBlend = THREE.MathUtils.lerp(this.summonHandBlend || 0, isRaisingHand ? 1.0 : 0.0, 1 - Math.exp(-(isRaisingHand ? 7.5 : 5.0) * dt));
      if (this.summonHandBlend > 0.01 && this.rightArmBone) {
        const sh = this.summonHandBlend;
        this.applyWorldBoneDelta(this.rightArmBone, _heroRight, -1.78 * sh);
        this.applyWorldBoneDelta(this.rightArmBone, _axisY, -0.24 * sh);
        if (this.rightForeArmBone) {
          this.applyWorldBoneDelta(this.rightForeArmBone, _heroRight, -0.32 * sh);
        }
        if (this.spine2Bone) {
          this.applyWorldBoneDelta(this.spine2Bone, _axisY, -0.18 * sh);
        }
      }

      // 1B2) POSE CINEMATOGRÁFICA DA NOVA TRANSFORMAÇÃO DO TRAJE (v101):
      //      - Levitação balançando com braços ligeiramente levantados pro lado!
      //      - Agachamento de impacto -> levantando lentamente revelando o Traje!
      if ((this.morphArmSpread || 0) > 0.01) {
        const ms = this.morphArmSpread;
        const sw = Math.sin((this.clock ? this.clock.elapsedTime : 0) * 3.1) * 0.09 * ms;
        if (this.leftArmBone) {
          this.applyWorldBoneDelta(this.leftArmBone, _heroFwd, -0.78 * ms + sw);
          this.applyWorldBoneDelta(this.leftArmBone, _axisY, 0.22 * ms);
        }
        if (this.rightArmBone) {
          this.applyWorldBoneDelta(this.rightArmBone, _heroFwd, 0.78 * ms + sw);
          this.applyWorldBoneDelta(this.rightArmBone, _axisY, -0.22 * ms);
        }
        if (this.leftForeArmBone) this.applyWorldBoneDelta(this.leftForeArmBone, _heroFwd, -0.18 * ms);
        if (this.rightForeArmBone) this.applyWorldBoneDelta(this.rightForeArmBone, _heroFwd, 0.18 * ms);
        if (this.spine1Bone) this.applyWorldBoneDelta(this.spine1Bone, _heroRight, 0.16 * ms);
        if (this.spine2Bone) this.applyWorldBoneDelta(this.spine2Bone, _heroRight, 0.18 * ms);
        if (this.leftUpLegBone) this.applyWorldBoneDelta(this.leftUpLegBone, _heroRight, 0.18 * ms);
        if (this.rightUpLegBone) this.applyWorldBoneDelta(this.rightUpLegBone, _heroRight, 0.28 * ms);
        if (this.leftLegBone) this.applyWorldBoneDelta(this.leftLegBone, _heroRight, -0.35 * ms);
        if (this.rightLegBone) this.applyWorldBoneDelta(this.rightLegBone, _heroRight, -0.52 * ms);
      }
      if ((this.morphRiseCrouch || 0) > 0.01) {
        const mc = this.morphRiseCrouch;
        // Agachado pesado do impacto no chão sangrento -> ergue tronco, pernas e cabeça lentamente!
        if (this.spine1Bone) this.applyWorldBoneDelta(this.spine1Bone, _heroRight, -0.52 * mc);
        if (this.spine2Bone) this.applyWorldBoneDelta(this.spine2Bone, _heroRight, -0.38 * mc);
        if (this.leftUpLegBone) this.applyWorldBoneDelta(this.leftUpLegBone, _heroRight, -0.92 * mc);
        if (this.rightUpLegBone) this.applyWorldBoneDelta(this.rightUpLegBone, _heroRight, -0.68 * mc);
        if (this.leftLegBone) this.applyWorldBoneDelta(this.leftLegBone, _heroRight, 1.38 * mc);
        if (this.rightLegBone) this.applyWorldBoneDelta(this.rightLegBone, _heroRight, 1.15 * mc);
        if (this.leftArmBone) this.applyWorldBoneDelta(this.leftArmBone, _heroRight, -0.45 * mc);
        if (this.rightArmBone) this.applyWorldBoneDelta(this.rightArmBone, _heroRight, -0.55 * mc);
      }

      // 1C) POSE DE MONTARIA REALISTA E 100% CENTRALIZADA (CAVALO OU DRAGÃO COLOSSAL!)
      const isRidingHorse = Boolean(this.horseSystem && this.horseSystem.isMounted);
      const isRidingDragon = Boolean(this.dragonSystem && this.dragonSystem.isMounted);
      if (isRidingHorse || isRidingDragon) {
        const gFrac = isRidingDragon
          ? (this.dragonSystem.isMountedFlying ? THREE.MathUtils.clamp((this.dragonSystem.airSpeed || 0) / 55.0, 0.35, 1.0) : 0.15)
          : (this.horseSystem.gallopBlend || 0);
        const bob = isRidingDragon
          ? Math.sin((this.dragonSystem.stateTimer || 0) * 4.8) * 0.035 * gFrac
          : Math.sin(this.horseSystem.gaitPhase || 0) * 0.040 * gFrac;
        this.heroRoot.updateMatrixWorld(true);

        // 1) CENTRALIZAÇÃO ABSOLUTA DO QUADRIL NO MEIO DA MONTARIA (zera torção Y e deslocamento lateral X do Idle!)
        if (this.hipsBone && this.leftUpLegBone && this.rightUpLegBone) {
          const pLU = new THREE.Vector3(), pRU = new THREE.Vector3(), pHipW = new THREE.Vector3();
          this.leftUpLegBone.getWorldPosition(pLU);
          this.rightUpLegBone.getWorldPosition(pRU);
          const hipSide = pRU.sub(pLU);
          hipSide.y = 0;
          if (hipSide.lengthSq() > 1e-5) {
            hipSide.normalize();
            const twistAng = Math.atan2(hipSide.dot(_heroFwd), hipSide.dot(_heroRight));
            if (Math.abs(twistAng) > 0.002) {
              this.applyWorldBoneDelta(this.hipsBone, _axisY, -twistAng);
              this.hipsBone.updateMatrixWorld(true);
            }
          }
          this.hipsBone.getWorldPosition(pHipW);
          const latErr = pHipW.sub(this.pos).dot(_heroRight);
          if (Math.abs(latErr) > 0.002 && this.hipsBone.parent) {
            const parentScale = new THREE.Vector3();
            this.hipsBone.parent.getWorldScale(parentScale);
            const avgS = Math.max(1e-4, (parentScale.x + parentScale.y + parentScale.z) / 3);
            const corrVec = _heroRight.clone().multiplyScalar(-latErr / avgS);
            const pRotInv = this.hipsBone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
            corrVec.applyQuaternion(pRotInv);
            this.hipsBone.position.add(corrVec);
            this.hipsBone.updateMatrixWorld(true);
          }
        }

        const aimBoneToWorldDir = (bone, childBone, targetDirW) => {
          if (!bone || !childBone) return;
          bone.updateMatrixWorld(true);
          childBone.updateMatrixWorld(true);
          const pA = new THREE.Vector3(), pB = new THREE.Vector3();
          bone.getWorldPosition(pA);
          childBone.getWorldPosition(pB);
          const curDir = pB.sub(pA);
          if (curDir.lengthSq() < 1e-6) return;
          curDir.normalize();
          const tDir = targetDirW.clone().normalize();
          const dot = THREE.MathUtils.clamp(curDir.dot(tDir), -0.9995, 0.9995);
          const ang = Math.acos(dot);
          if (ang < 0.002) return;
          const ax = new THREE.Vector3().crossVectors(curDir, tDir);
          if (ax.lengthSq() < 1e-6) return;
          ax.normalize();
          this.applyWorldBoneDelta(bone, ax, ang);
          bone.updateMatrixWorld(true);
        };

        // 2) PERNAS 100% SIMÉTRICAS (no dragão abrem um pouco mais para abraçar o dorso escamoso largo!)
        const thighOut = isRidingDragon ? 0.62 : 0.46;
        const thighFwd = 0.66 + gFrac * 0.08;
        const thighDn  = -0.58 + gFrac * 0.04;
        const dirThighL = _heroRight.clone().multiplyScalar(-thighOut).addScaledVector(_heroFwd, thighFwd).addScaledVector(_axisY, thighDn);
        const dirThighR = _heroRight.clone().multiplyScalar( thighOut).addScaledVector(_heroFwd, thighFwd).addScaledVector(_axisY, thighDn);
        aimBoneToWorldDir(this.leftUpLegBone, this.leftLegBone, dirThighL);
        aimBoneToWorldDir(this.rightUpLegBone, this.rightLegBone, dirThighR);

        const shinOut = isRidingDragon ? 0.28 : 0.16;
        const shinBack = -0.32 - gFrac * 0.12;
        const shinDn = -0.93;
        const dirShinL = _heroRight.clone().multiplyScalar(-shinOut).addScaledVector(_heroFwd, shinBack).addScaledVector(_axisY, shinDn);
        const dirShinR = _heroRight.clone().multiplyScalar( shinOut).addScaledVector(_heroFwd, shinBack).addScaledVector(_axisY, shinDn);
        aimBoneToWorldDir(this.leftLegBone, this.leftFootBone, dirShinL);
        aimBoneToWorldDir(this.rightLegBone, this.rightFootBone, dirShinR);

        // 3) TRONCO INCLINADO PRA FRENTE (mais aerodinâmico no voo do dragão!)
        const leanExtra = isRidingDragon ? (0.14 + gFrac * 0.16) : 0.0;
        if (this.spine1Bone) this.applyWorldBoneDelta(this.spine1Bone, _heroRight, -0.26 - gFrac * 0.22 - leanExtra - bob);
        if (this.spine2Bone) this.applyWorldBoneDelta(this.spine2Bone, _heroRight, -0.16 - gFrac * 0.14 - leanExtra * 0.5);
        if (this.neckBone) this.applyWorldBoneDelta(this.neckBone, _heroRight, 0.20 + gFrac * 0.14 + leanExtra * 0.7);
        if (this.headBone) this.applyWorldBoneDelta(this.headBone, _heroRight, 0.14 + gFrac * 0.12 + leanExtra * 0.4);

        // 4) BRAÇOS SIMÉTRICOS SEGURANDO A CRINA DO CAVALO OU OS ESPINHOS DO PESCOÇO DO DRAGÃO!
        const armAimFwd = 0.56 + gFrac * 0.14;
        const armAimDn  = isRidingDragon ? -0.68 : -0.78;
        const dirArmL = _heroRight.clone().multiplyScalar(isRidingDragon ? -0.30 : -0.22).addScaledVector(_heroFwd, armAimFwd).addScaledVector(_axisY, armAimDn);
        const dirArmR = _heroRight.clone().multiplyScalar(isRidingDragon ?  0.30 :  0.22).addScaledVector(_heroFwd, armAimFwd).addScaledVector(_axisY, armAimDn);
        aimBoneToWorldDir(this.leftArmBone, this.leftForeArmBone, dirArmL);
        aimBoneToWorldDir(this.rightArmBone, this.rightForeArmBone, dirArmR);

        const fArmL = _heroRight.clone().multiplyScalar( 0.26).addScaledVector(_heroFwd, 0.88).addScaledVector(_axisY, -0.36);
        const fArmR = _heroRight.clone().multiplyScalar(-0.26).addScaledVector(_heroFwd, 0.88).addScaledVector(_axisY, -0.36);
        aimBoneToWorldDir(this.leftForeArmBone, this.leftHandBone, fArmL);
        aimBoneToWorldDir(this.rightForeArmBone, this.rightHandBone, fArmR);
      }

      // 2) OLHAR TÁTICO DA CABEÇA & PESCOÇO COM TRAVA ANATÔMICA (NUNCA GIRA 360° NEM OLHA PRA TRÁS!)
      if (!this.headBone) return;
      const camHeading = Math.atan2(-Math.sin(this.camYaw), -Math.cos(this.camYaw));
      const rawYaw = angleDelta(this.heroYaw, camHeading); // [-PI .. +PI]
      const absYaw = Math.abs(rawYaw);

      let targetYaw = 0;
      if (this.isLaserFiring) {
        // Durante o laser, trava o olhar firme na direção da mira (clamp seguro ±48°)
        targetYaw = THREE.MathUtils.clamp(rawYaw, -0.84, 0.84);
      } else if (absYaw <= 1.85) {
        // Até ~106°: vira a cabeça pro lado que você olha, mas TRAVA no limite anatômico de ±58° (1.01 rad)!
        targetYaw = THREE.MathUtils.clamp(rawYaw, -1.01, 1.01);
      } else if (absYaw < 2.25) {
        // Zona de transição suave ao girar a câmera pra frente do rosto: volta suavemente para frente (0°) sem estalo!
        const fade = 1.0 - (absYaw - 1.85) / 0.40;
        targetYaw = Math.sign(rawYaw) * 1.01 * fade;
      } else {
        // Câmera diretamente na frente olhando para o rosto: cabeça fica natural olhando pra frente!
        targetYaw = 0.0;
      }

      // Pitch vertical anatômico: compensa leve inclinação do tronco no laser e limita [-26° .. +30°]
      const rawPitch = -this.camPitch * (this.isLaserFiring ? 0.85 : 0.55) + 0.18 * lb;
      const targetPitch = (absYaw > 2.15 && !this.isLaserFiring)
        ? 0.0
        : THREE.MathUtils.clamp(rawPitch, -0.46, 0.52);

      const smooth = 1 - Math.exp(-10.5 * dt);
      this.headLookYaw = THREE.MathUtils.lerp(this.headLookYaw, targetYaw, smooth);
      this.headLookPitch = THREE.MathUtils.lerp(this.headLookPitch, targetPitch, smooth);

      if (this.currentCharId === 'hero_original' || this.currentCharId === 'hero_scarred') {
        // Cabeça dos Guerreiros Humanos 100% ESTÁTICA soldada ao pescoço (sem rig nem rotação procedural na cabeça!)
        return;
      } else {
        const mPitch = this.morphHeadPitch || 0;
        const totPitch = this.headLookPitch + mPitch;
        if (this.neckBone) {
          this.applyWorldBoneDelta(this.neckBone, _axisY, this.headLookYaw * 0.38);
          this.applyWorldBoneDelta(this.neckBone, _heroRight, totPitch * 0.38);
        }
        this.applyWorldBoneDelta(this.headBone, _axisY, this.headLookYaw * 0.62);
        this.applyWorldBoneDelta(this.headBone, _heroRight, totPitch * 0.62);
      }
    }

    updateLaser(dt) {
      const onDragon = Boolean(this.dragonSystem && this.dragonSystem.isMounted);
      this.isLaserFiring = Boolean(
        !onDragon &&
        (this.keys['KeyL'] || this.laserMouseHeld || this.laserToggle) &&
        this.actionLockTimer <= 0 &&
        this.headBone
      );

      // Atualiza visual do botão HUD e dos overlays cinemáticos (desfoque leve atrás + vinheta)
      const btnLaser = document.getElementById('btn-laser');
      if (btnLaser) btnLaser.classList.toggle('active', this.isLaserFiring);
      if (this.laserDofOverlay) this.laserDofOverlay.classList.toggle('active', this.isLaserFiring);
      if (this.laserVignette) this.laserVignette.classList.toggle('active', this.isLaserFiring);

      if (!this.laserFX || !this.headBone) return;

      // Calcula posição exata dos dois olhos em mundo acompanhando cabeça + olhar + inclinação do laser!
      this.headBone.getWorldPosition(_bonePosA);
      const totalYaw = this.heroYaw + this.headLookYaw;
      const totalPitch = this.headLookPitch - 0.22 * this.laserStanceBlend;
      const cp = Math.cos(totalPitch);
      const sp = Math.sin(totalPitch);
      _headFwd.set(Math.sin(totalYaw) * cp, sp, Math.cos(totalYaw) * cp).normalize();
      _headRight.crossVectors(_headFwd, _axisY);
      if (_headRight.lengthSq() < 1e-5) _headRight.set(1, 0, 0);
      else _headRight.normalize();
      _headUp.crossVectors(_headRight, _headFwd).normalize();

      // Origem dos olhos esquerdo e direito (alinhada exatamente aos olhos do Guerreiro / Herói!)
      const isHumanEye = this.currentCharId === 'hero_original' || this.currentCharId === 'hero_scarred';
      const eyeFwdOff = isHumanEye ? 0.105 : (this.currentCharId === 'hero_trage' ? 0.102 : 0.105);
      const eyeUpOff  = this.currentCharId === 'hero_scarred' ? 0.118 : (this.currentCharId === 'hero_original' ? 0.106 : (this.currentCharId === 'hero_trage' ? 0.050 : 0.088));
      const eyeSep    = isHumanEye ? 0.032 : (this.currentCharId === 'hero_trage' ? 0.024 : 0.034);

      _eyeL.copy(_bonePosA)
        .addScaledVector(_headFwd, eyeFwdOff)
        .addScaledVector(_headUp, eyeUpOff)
        .addScaledVector(_headRight, -eyeSep);
      _eyeR.copy(_bonePosA)
        .addScaledVector(_headFwd, eyeFwdOff)
        .addScaledVector(_headUp, eyeUpOff)
        .addScaledVector(_headRight, eyeSep);

      // Fumaça orgânica preta e cinza escorrendo continuamente de dentro do capuz!
      if (this.flightFX && this.flightFX.updateHoodSmoke) {
        const emitHood = this.currentCharId === 'hero_trage';
        this.flightFX.updateHoodSmoke(
          dt,
          emitHood ? _bonePosA : null,
          _headFwd,
          _headUp,
          this.vel,
          this.laserFX ? this.laserFX.intensity : 0
        );
      }

      // Raycast analítico ultra-rápido contra o solo E contra TODAS as rochas (para derreter rochas com o Laser!)
      let hitGround = false;
      let hitRockInfo = null;
      if (this.isLaserFiring || this.laserFX.intensity > 0.03) {
        this.laserRaycaster.setFromCamera(_screenCenter, this.camera);
        const camDir = this.laserRaycaster.ray.direction;
        const camOrig = this.laserRaycaster.ray.origin;
        const minRayDist = Math.max(1.5, this.camera.position.distanceTo(_bonePosA) + 0.65);

        const groundPt = this._tmpLaserGroundPt || (this._tmpLaserGroundPt = new THREE.Vector3());
        const hitG = raycastGroundAnalytic(camOrig, camDir, minRayDist, 240, groundPt);
        const groundDist = hitG ? camOrig.distanceTo(groundPt) : 9999;

        const rHit = (this.desertWorld && this.desertWorld.raycastRocks && this.spaceBlend < 0.45)
          ? this.desertWorld.raycastRocks(camOrig, camDir, minRayDist, Math.min(240, groundDist + 1.0))
          : null;

        if (rHit && rHit.dist < groundDist) {
          _laserTarget.copy(rHit.point);
          hitRockInfo = rHit;
          hitGround = false;
          if (this.isLaserFiring && this.desertWorld.applyLaserMelt) {
            this.desertWorld.applyLaserMelt(rHit.rock, rHit.point, rHit.normal, dt, this.getRockDestructCallbacks(), camDir, rHit.chunk);
          }
        } else if (hitG) {
          _laserTarget.copy(groundPt);
          hitGround = true;
        } else {
          _laserTarget.copy(camOrig).addScaledVector(camDir, 135);
          const gH = getGroundHeight(_laserTarget.x, _laserTarget.z, _laserTarget.y);
          if (_laserTarget.y <= gH + 0.2) {
            _laserTarget.y = gH;
            hitGround = true;
          }
        }

        // Micro-tremor cinemático constante enquanto dispara o laser
        if (this.isLaserFiring) {
          this.shakeTrauma = Math.max(this.shakeTrauma, hitRockInfo ? 0.28 : 0.22);
        }
      }

      // Quando acerta rocha: passa hitGround=false para não cavar o solo errado, mas ativa calor/clarão no ponto da rocha!
      const hitAnySurface = hitGround || Boolean(hitRockInfo);
      this.laserFX.update(
        dt,
        this.isLaserFiring,
        _eyeL,
        _eyeR,
        _laserTarget,
        hitGround,
        this.pos,
        this.isGrounded,
        _headFwd
      );
      // Quando acerta rocha com laser: posiciona a luz de impacto quente + brilho incandescente na parede da rocha!
      if (hitRockInfo && this.laserFX && this.laserFX.impactLight) {
        this.laserFX.impactLight.position.copy(_laserTarget).addScaledVector(hitRockInfo.normal, 0.55);
        this.laserFX.impactLight.intensity = 10.5 * this.laserFX.intensity;
      }
      if (this.heatAura && this.heatAura.setBeam) {
        _beamMid.addVectors(_eyeL, _eyeR).multiplyScalar(0.5);
        this.heatAura.setBeam(_beamMid, _laserTarget, this.laserFX.intensity, hitAnySurface);
      }

      // Olhos brancos no rosto acendem em vermelho-fogo incandescente durante o Laser!
      if (this.eyeGlowMat) {
        const li = this.laserFX.intensity;
        if (li > 0.02) {
          this.eyeGlowMat.color.setRGB(1.0, THREE.MathUtils.lerp(0.97, 0.30, li), THREE.MathUtils.lerp(1.0, 0.08, li));
          this.eyeGlowMat.emissive.setRGB(1.0, THREE.MathUtils.lerp(0.96, 0.16, li), THREE.MathUtils.lerp(1.0, 0.04, li));
          this.eyeGlowMat.emissiveIntensity = 2.4 + li * 2.4;
        } else {
          this.eyeGlowMat.color.setHex(0xf4f8ff);
          this.eyeGlowMat.emissive.setHex(0xeef6ff);
          this.eyeGlowMat.emissiveIntensity = 2.4;
        }
      }
    }

    updateCamera(dt) {
      // CÂMERA 3ª PESSOA CINEMATOGRÁFICA E SUPER ESTABILIZADA NO DRAGÃO COLOSSAL!
      if (this.dragonSystem && this.dragonSystem.isMounted) {
        const dSys = this.dragonSystem;
        const dFly = Boolean(dSys.isMountedFlying);
        const dSpd = dFly ? (dSys.airSpeed || 0) : Math.abs(dSys.speed || 0);
        const fastD = dFly ? THREE.MathUtils.clamp((dSpd - 28.0) / 52.0, 0, 1) : 0;

        const dSuperB = dFly ? (dSys.superBlend || 0) : 0;
        const dDiveB = dFly ? (dSys.diveTuckBlend || 0) : 0;
        const dChargeT = (dFly && (dSys.superChargeTimer || 0) > 0)
          ? (1.0 - dSys.superChargeTimer / Math.max(0.1, dSys.superChargeDur || 0.56))
          : 0.0;
        const dBoostP = dFly ? (dSys.superBoostPulse || 0) : 0;
        // Speed blur dinâmico nas bordas em mergulho rápido e voo supersônico do dragão!
        if (this.speedBlurOverlay) {
          const blurAmt = dFly ? THREE.MathUtils.clamp(fastD * 0.08 + dDiveB * 0.16 + dSuperB * 0.24 + dBoostP * 0.18, 0, 0.36) : 0.0;
          this.speedBlurOverlay.style.opacity = blurAmt.toFixed(3);
        }

        // Enquadramento cinematográfico: aproxima durante a carga idle no ar, estica no impulso supersônico + mergulho!
        const dGroundMove = !dFly ? THREE.MathUtils.clamp(dSpd / 5.5, 0, 1.4) : 0;
        const dRunF = !dFly ? (dSys.groundRunFrac || 0) : 0;
        const dStrPh = dSys.groundStridePhase || 0;
        const dStepImp = !dFly ? (dSys.groundStepImpulse || 0) : 0;
        const dZoom = this.dragonCamZoom || 1.0;
        // Solo: câmera mais próxima (11.6m) e mais por cima (5.4m) bem cinematográfica com zoom livre no scroll!
        const tgtDist = (dFly ? (14.4 + fastD * 2.4 + dSuperB * 3.8 + dDiveB * 2.2 + dBoostP * 2.6 - dChargeT * 3.8) : (11.6 + dRunF * 1.7)) * dZoom;
        const tgtLift = dFly
          ? ((8.4 + fastD * 0.9 - dChargeT * 1.4) * Math.min(1.35, 0.45 + 0.55 * dZoom))
          : ((5.4 + dRunF * 0.6) * Math.min(1.35, 0.45 + 0.55 * dZoom));
        this.camDistSmooth = THREE.MathUtils.lerp(this.camDistSmooth || tgtDist, tgtDist, 1 - Math.exp(-(dChargeT > 0 ? 7.5 : 4.6) * dt));
        // FOV dinâmico no voo do dragão: fecha levemente na carga idle e abre +16° no impulso supersônico / mergulho!
        const dFovTgt = dFly
          ? THREE.MathUtils.clamp(56.0 + fastD * 6.0 + dDiveB * 8.5 + dSuperB * 14.5 + dBoostP * 7.5 - dChargeT * 7.0, 48.0, 82.0)
          : (56.0 + dRunF * 3.5);
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, dFovTgt, 1 - Math.exp(-(dBoostP > 0.1 ? 8.0 : 4.5) * dt));
        this.camera.updateProjectionMatrix();

        // Suaviza o Y do pivô da raiz do dragão (NUNCA acompanha o sacolejo do osso da sela/espinha nas batidas de asa -> voo 100% estabilizado!)
        const rawAnchorY = dSys.pos.y + (dFly ? 6.5 : 5.2);
        if (this._dragonCamAnchorY === undefined || !this.camInitialized) {
          this._dragonCamAnchorY = rawAnchorY;
        } else {
          this._dragonCamAnchorY = THREE.MathUtils.lerp(this._dragonCamAnchorY, rawAnchorY, 1 - Math.exp(-(dFly ? 4.8 : 7.5) * dt));
        }

        // Calcula o quanto a câmera está atrás do dragão vs orbitando 360° em volta (de lado/frente centraliza o pivô no corpo do dragão!)
        let dOrbitAng = (this.camYaw + Math.PI) - dSys.yaw;
        while (dOrbitAng > Math.PI) dOrbitAng -= Math.PI * 2;
        while (dOrbitAng < -Math.PI) dOrbitAng += Math.PI * 2;
        const behindFactor = 1.0 - THREE.MathUtils.smoothstep(Math.abs(dOrbitAng), 0.35, 1.15);

        // Câmera DIAGONAL cinematográfica olhando pra ele e pra frente -> MIRA NO MEIO DA TELA 100% LIVRE (não em cima do dragão!)
        const effDPitch = THREE.MathUtils.clamp(this.camPitch + (dFly ? 0.11 : 0.09) * behindFactor, -1.25, 1.38);
        const cp = Math.cos(effDPitch);
        const sp = Math.sin(effDPitch);
        // Desloca levemente o ângulo em diagonal 3/4 quando seguindo por trás (ao orbitar 360° volta ao pivô central!)
        const diagYaw = this.camYaw + (dFly ? 0.16 : 0.20) * behindFactor;
        const fwdD = new THREE.Vector3(Math.sin(dSys.yaw), 0, Math.cos(dSys.yaw));
        const camRightH = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
        const leadAmt = (dFly ? (11.5 + fastD * 4.5 + dSuperB * 3.5) : (6.8 + dRunF * 2.2)) * behindFactor;
        const sideOff = (dFly ? 5.6 : 4.2) * behindFactor;

        // Balanço pesado cinematográfico da câmera sincronizado com cada pisada colossal do dragão no solo!
        const gBobY = !dFly ? (Math.cos(dStrPh * 2.0) * (0.24 + dRunF * 0.28) * Math.min(1, dGroundMove) - dStepImp * 0.34) : 0;
        const gBobX = !dFly ? (Math.sin(dStrPh) * (0.28 + dRunF * 0.24) * Math.min(1, dGroundMove)) : 0;

        // Foco projetado à frente e deslocado lateralmente: dragão enquadrado na esquerda/diagonal e MIRA no centro livre mirando pra frente!
        const rawFocus = new THREE.Vector3(
          dSys.pos.x + fwdD.x * leadAmt + camRightH.x * (sideOff + gBobX * 0.5),
          this._dragonCamAnchorY + (dFly ? (1.4 + (dSys.vertSpeed || 0) * 0.032) : (0.85 + gBobY * 0.65)),
          dSys.pos.z + fwdD.z * leadAmt + camRightH.z * (sideOff + gBobX * 0.5)
        );
        const camBasePivot = new THREE.Vector3(
          dSys.pos.x + camRightH.x * (sideOff * 0.65 + gBobX),
          this._dragonCamAnchorY + gBobY,
          dSys.pos.z + camRightH.z * (sideOff * 0.65 + gBobX)
        );
        const desiredCam = new THREE.Vector3(
          camBasePivot.x + this.camDistSmooth * cp * Math.sin(diagYaw),
          camBasePivot.y + this.camDistSmooth * sp + tgtLift * behindFactor + (dFly ? 2.2 * (1.0 - behindFactor) : 0),
          camBasePivot.z + this.camDistSmooth * cp * Math.cos(diagYaw)
        );

        if (!this.camInitialized) {
          this.camTarget.copy(rawFocus);
          this.camPosSmooth.copy(desiredCam);
          this.camInitialized = true;
        } else {
          // Estabilização estilo gimbal cinematográfico (firme no voo, balanço pesado orgânico no solo!)
          this.camTarget.lerp(rawFocus, 1 - Math.exp(-(dFly ? 6.2 : 8.5) * dt));
          this.camPosSmooth.lerp(desiredCam, 1 - Math.exp(-(dFly ? 4.8 : 7.2) * dt));
        }

        const camPos = this.camPosSmooth.clone();
        const gAtCam = getGroundHeight(camPos.x, camPos.z, camPos.y);
        if (camPos.y < gAtCam + 2.2) camPos.y = gAtCam + 2.2;

        // Micro tremor cinematográfico nas passadas pesadas do dragão no chão!
        if (!dFly && dStepImp > 0.05) {
          const sStp = dStepImp * (0.14 + dRunF * 0.16);
          camPos.x += (Math.random() - 0.5) * sStp;
          camPos.y += (Math.random() - 0.5) * sStp;
        }

        if (this.shakeTrauma > 0.005) {
          const s = Math.min(dFly ? 0.12 : 0.28, this.shakeTrauma * this.shakeTrauma * (dFly ? 0.14 : 0.30));
          camPos.x += (Math.random() - 0.5) * s;
          camPos.y += (Math.random() - 0.5) * s;
          this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.4);
        }

        this.camUpSmooth.lerp(new THREE.Vector3(0, 1, 0), 1 - Math.exp(-9.0 * dt)).normalize();
        this.camera.up.copy(this.camUpSmooth);
        this.camera.position.copy(camPos);
        this.camera.lookAt(this.camTarget);

        // Banking sutil no voo OU balanço lateral pesado de cinema nas passadas no solo!
        const gStepRoll = !dFly ? (Math.sin(dStrPh) * (0.026 + dRunF * 0.032) * Math.min(1, dGroundMove)) : 0;
        const tgtRoll = dFly ? THREE.MathUtils.clamp((dSys.bankRoll || 0) * 0.11, -0.085, 0.085) : gStepRoll;
        this.camRollSmooth = THREE.MathUtils.lerp(this.camRollSmooth || 0, tgtRoll, 1 - Math.exp(-(dFly ? 3.8 : 6.2) * dt));
        if (Math.abs(this.camRollSmooth) > 0.0004) this.camera.rotateZ(this.camRollSmooth);
        this.camera.updateMatrixWorld(true);

        const tgtFov = dFly ? (54 + fastD * 6.0) : (54 + dRunF * 6.5);
        if (Math.abs(this.camera.fov - tgtFov) > 0.04) {
          this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, tgtFov, 1 - Math.exp(-3.4 * dt));
          this.camera.updateProjectionMatrix();
        }
        return;
      }

      const cfg = CAMERA_MODES[this.camModeIdx];
      const flySpd = this.isFlying ? this.vel.length() : 0;
      const fastFrac = this.isFlying ? THREE.MathUtils.clamp((flySpd - 14) / 34, 0, 1) : 0;
      const gSpd = !this.isFlying ? Math.hypot(this.vel.x, this.vel.z) : 0;

      // Câmera cinematográfica ultra-fluida:
      // - No Laser: desliza suavemente perto do ombro direito enquadrando o capuz, braços e raio vermelho/preto!
      // - No Voo: acompanha com inércia elástica suave, antecipa a direção do voo, afasta no supersônico e inclina (banking) nas curvas!
      const laserCamTarget = this.isLaserFiring ? 1.0 : 0.0;
      this.laserCamBlend = THREE.MathUtils.lerp(this.laserCamBlend, laserCamTarget, 1 - Math.exp(-(this.isLaserFiring ? 6.0 : 4.5) * dt));
      const lc = this.laserCamBlend;

      const s2 = this.super2Blend || 0;
      const cpB = this.cloudPassBlend || 0;
      // No espaço: impede a câmera de se afastar demais do player e acompanha rapidamente!
      const spaceCamT = this.inDeepSpace ? 1.0 : THREE.MathUtils.smoothstep(this.spaceBlend || 0, 0.22, 0.70);
      // Re-impulso cinematográfico no voo: ao soltar Shift e fazer breve pose idle, aproxima a câmera; ao acelerar, estica de volta!
      const reboostTgt = (this.isFlying && (this.reboostPoseTimer || 0) > 0) ? 1.0 : 0.0;
      this.reboostZoomBlend = THREE.MathUtils.lerp(this.reboostZoomBlend || 0, reboostTgt, 1 - Math.exp(-(reboostTgt > 0 ? 8.5 : 5.2) * dt));
      const rbZ = this.reboostZoomBlend;
      // Zoom próximo no solo centraliza rosto/peito; no VOO cria câmera cinematográfica over-the-shoulder bem próxima do ombro!
      const closeZoomT = (!this.isFlying && lc < 0.2) ? (1.0 - THREE.MathUtils.smoothstep(this.camDist, 0.55, 2.2)) : 0.0;
      const flyCloseTgt = (this.isFlying && lc < 0.2) ? (1.0 - THREE.MathUtils.smoothstep(this.camDist, 0.85, 2.75)) : 0.0;
      this.flyCloseZoomBlend = THREE.MathUtils.lerp(this.flyCloseZoomBlend || 0, flyCloseTgt, 1 - Math.exp(-6.5 * dt));
      const fcz = this.flyCloseZoomBlend;
      const speedDistAdd = (fastFrac * 4.2 + s2 * 1.45 + cpB * 2.25) * (1.0 - spaceCamT * 0.62) * (1.0 - fcz * 0.72);
      const rawBaseDist = Math.max(1.55, this.camDist + speedDistAdd + (this.isFlying ? 0.68 : 0) - rbZ * 1.55 + (this.stretchBurst || 0) * (0.95 * (1.0 - spaceCamT * 0.55)));
      const shoulderZoomDist = THREE.MathUtils.clamp(this.camDist * 1.10 + fastFrac * 0.22 + s2 * 0.12, 0.96, 1.65);
      const baseDist = THREE.MathUtils.lerp(rawBaseDist, shoulderZoomDist, fcz);
      // Câmera cinematográfica over-the-shoulder no laser e no zoom de voo: enquadra bem próximo ao ombro direito!
      this.laserHold = this.isLaserFiring ? this.laserHold + dt : Math.max(0, this.laserHold - dt * 3.0);
      const creepT = THREE.MathUtils.clamp(this.laserHold / 2.4, 0, 1);
      const creep = creepT * creepT * (3 - 2 * creepT);
      const targetDist = THREE.MathUtils.lerp(baseDist, 2.52 - 0.22 * creep, lc);
      const rawSide = cfg.side * (1 - fastFrac * 0.45) * (1 - cpB * 0.40) * (1 - closeZoomT * 0.94);
      const flyShoulderSide = THREE.MathUtils.lerp(0.68, 0.78, fastFrac) * (1.0 - Math.max(0, -this.flightCurve || 0) * 0.14);
      const baseSide = THREE.MathUtils.lerp(rawSide, flyShoulderSide, fcz);
      const baseHeight = THREE.MathUtils.lerp(cfg.height + (this.isFlying ? 0.55 : 0) + cpB * 0.25, 1.60, closeZoomT);
      const targetSide = THREE.MathUtils.lerp(baseSide, 0.88 + 0.09 * creep, lc);
      const targetHeight = THREE.MathUtils.lerp(baseHeight, 1.54, lc);

      const springK = this.isFlying ? 5.8 : 9.5;
      const alphaParam = 1 - Math.exp(-springK * dt);
      // Escala proporcional do herói em Júpiter (0.36x): reduz proporcionalmente a distância e altura da câmera
      // para que o personagem mantenha o TAMANHO NORMAL na tela, mas a Serpente pareça ~3x MAIOR (>8 km aparentes)!
      const jupSc = this._jupHeroScale || 1.0;
      const desiredNear = jupSc < 0.75 ? 0.05 : 0.15;
      if (Math.abs(this.camera.near - desiredNear) > 0.005) {
        this.camera.near = desiredNear;
        this.camera.updateProjectionMatrix();
      }
      this.camDistSmooth = THREE.MathUtils.lerp(this.camDistSmooth, targetDist * jupSc, alphaParam);
      this.camSideSmooth = THREE.MathUtils.lerp(this.camSideSmooth, targetSide * jupSc, alphaParam);
      this.camHeightSmooth = THREE.MathUtils.lerp(this.camHeightSmooth, targetHeight * jupSc, alphaParam);

      if ((fastFrac > 0.40 || s2 > 0.05 || cpB > 0.04) && !this.isLaserFiring) {
        const jupDamp = (this.jupiterAtmo && (this.jupiterAtmo.interiorBlend || 0) > 0.25) ? 0.28 : 1.0;
        this.shakeTrauma = Math.max(this.shakeTrauma, (0.16 * fastFrac + 0.22 * s2 + 0.20 * cpB) * jupDamp);
      }

      const rightVec = _camRightVec.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));

      // Balanço suave cinemático da câmera ao andar/correr + BALANÇO CINEMATOGRÁFICO EQUESTRE NO GALOPE DO CAVALO!
      const isRidingHorseCam = Boolean(this.horseSystem && this.horseSystem.isMounted);
      const horseGFrac = isRidingHorseCam ? THREE.MathUtils.clamp(this.horseSystem.gallopBlend || 0, 0, 1) : 0;
      const horseWFrac = isRidingHorseCam ? THREE.MathUtils.clamp(this.horseSystem.walkBlend || 0, 0, 1) : 0;
      const horseStrPh = isRidingHorseCam ? (this.horseSystem.gallopStridePhase || 0) : 0;
      const horseSteer = isRidingHorseCam ? (this.horseSystem.steerTurn || 0) : 0;

      const isGroundMove = !this.isFlying && !isRidingHorseCam && this.isGrounded && gSpd > 0.45 && this.actionLockTimer <= 0;
      const moveWeight = isGroundMove ? THREE.MathUtils.clamp((gSpd - 0.35) / 5.5, 0.25, 1.0) * (1 - lc * 0.85) : 0;
      this.walkBobAmp = THREE.MathUtils.lerp(this.walkBobAmp, moveWeight, 1 - Math.exp(-8.0 * dt));
      if (isGroundMove) {
        const strideHz = gSpd > 8.6 ? 3.45 : (gSpd > 5.0 ? 2.75 : 1.92);
        this.stridePhase += dt * strideHz * Math.PI * 2;
      }
      // Molas amortecidas para peso de pisada (stepThump) e impacto do pouso robusto (landCamDip)
      this.stepThumpVel += (-this.stepThump * 120 - this.stepThumpVel * 16) * dt;
      this.stepThump = THREE.MathUtils.clamp(this.stepThump + this.stepThumpVel * dt, -0.09, 0.04);
      this.landCamDipVel += (-this.landCamDip * 54 - this.landCamDipVel * 10.5) * dt;
      this.landCamDip = THREE.MathUtils.clamp(this.landCamDip + this.landCamDipVel * dt, -0.52, 0.14);
      this.landFovKick = THREE.MathUtils.lerp(this.landFovKick || 0, 0, 1 - Math.exp(-6.5 * dt));

      // Estabilidade cinematográfica equestre (v101): câmera 3/4 MEIO DE LADO mostrando cavalo+cavaleiro e olhando pra frente, ultra-estável!
      const horseBobY = isRidingHorseCam
        ? (Math.sin(horseStrPh - 0.35) * 0.022 * horseGFrac + Math.sin(horseStrPh) * 0.008 * horseWFrac) * (1 - lc)
        : 0;
      const horseBobX = isRidingHorseCam
        ? (Math.sin(horseStrPh * 0.5 + 0.4) * 0.012 * horseGFrac) * (1 - lc)
        : 0;
      const horseCamRoll = isRidingHorseCam
        ? (-horseSteer * (0.024 + 0.018 * horseGFrac)) * (1 - lc)
        : 0;

      const walkBobY = (Math.cos(this.stridePhase * 2) * 0.036) * this.walkBobAmp + horseBobY + this.stepThump + this.landCamDip;
      const walkBobX = Math.sin(this.stridePhase) * 0.028 * this.walkBobAmp + horseBobX;
      const walkRoll = Math.sin(this.stridePhase) * 0.0085 * this.walkBobAmp + horseCamRoll;

      // Ao galopar de cavalo, desloca suavemente o ângulo em 3/4 lateral (+0.48 rad ~28°) + foco à frente mostrando cavalo+herói de lado e o caminho adiante!
      this.horseSideCamBlend = THREE.MathUtils.lerp(this.horseSideCamBlend || 0, isRidingHorseCam ? horseGFrac * (1 - lc) : 0, 1 - Math.exp(-3.4 * dt));
      const hSideB = this.horseSideCamBlend;
      const effCamYaw = this.camYaw + hSideB * 0.48;
      const effRightVec = _camEffRightVec.set(Math.cos(effCamYaw), 0, -Math.sin(effCamYaw));
      const horseFwdVec = isRidingHorseCam && this.horseSystem
        ? _camHorseFwdVec.set(Math.sin(this.horseSystem.yaw || 0), 0, Math.cos(this.horseSystem.yaw || 0))
        : _camHorseFwdVec.set(0, 0, 0);

      const cp = Math.cos(this.camPitch);
      const sp = Math.sin(this.camPitch);
      // Up contínuo 360° sem Gimbal Lock: no voo, passar do zênite vira suavemente de ponta-cabeça!
      const desiredUp = this.isFlying
        ? _camDesiredUp.set(-sp * Math.sin(effCamYaw), cp, -sp * Math.cos(effCamYaw)).normalize()
        : _camUpUnitY;
      if (this.camUpSmooth.dot(desiredUp) < -0.95) {
        this.camUpSmooth.addScaledVector(effRightVec, 0.08).normalize();
      }
      this.camUpSmooth.lerp(desiredUp, 1 - Math.exp(-(this.isFlying ? 12.0 : 9.0) * dt)).normalize();
      const sideSign = this.isFlying && cp < 0 ? -1 : 1;

      // Antecipação cinematográfica suave de olhar na direção do voo + câmera mais alta no voo!
      this.cineSwayClock = (this.cineSwayClock || 0) + dt * (this.isFlying ? (1.2 + fastFrac * 1.8 + s2 * 1.4) : 0.65);
      const cineSwayX = (this.isFlying ? Math.sin(this.cineSwayClock * 1.7) * 0.035 * (1 - lc) * (1 - fcz * 0.6) : 0) * jupSc;
      const cineSwayY = (this.isFlying ? Math.cos(this.cineSwayClock * 1.3) * 0.028 * (1 - lc) * (1 - fcz * 0.6) : 0) * jupSc;
      const leadScale = this.isFlying ? (0.048 + fastFrac * 0.016) * (1 - lc) * (1.0 - spaceCamT * 0.78) * (1.0 - fcz * 0.65) : (gSpd > 1.2 && !isRidingHorseCam ? 0.024 * (1 - lc) : 0.0);
      // Limita o vetor de antecipação para que em hipervelocidade espacial a câmera NUNCA fuja longe do player!
      const maxLead = THREE.MathUtils.lerp(2.6, 0.85, spaceCamT) * (1.0 - fcz * 0.55) * jupSc;
      let leadX = this.vel.x * leadScale * jupSc;
      let leadY = this.vel.y * leadScale * 0.55 * jupSc;
      let leadZ = this.vel.z * leadScale * jupSc;
      const leadLen = Math.hypot(leadX, leadY, leadZ);
      if (leadLen > maxLead && leadLen > 1e-4) {
        const ls = maxLead / leadLen;
        leadX *= ls; leadY *= ls; leadZ *= ls;
      }
      const flyShoulderFocusY = THREE.MathUtils.lerp(1.52, 1.22, fastFrac);
      const focusUpOff = this.isFlying ? (THREE.MathUtils.lerp(THREE.MathUtils.lerp(1.82, flyShoulderFocusY, fcz), 1.58, lc) * jupSc) : (this.camHeightSmooth - hSideB * 0.16 * jupSc);
      const horseLookFwd = hSideB * 2.15 * jupSc;
      const horseSideShift = hSideB * 0.55 * jupSc;
      const horseExtraDist = hSideB * 1.35 * jupSc;
      const rawFocus = _camRawFocus.set(
        this.pos.x + effRightVec.x * (this.camSideSmooth * sideSign + walkBobX * jupSc + cineSwayX - horseSideShift) + horseFwdVec.x * horseLookFwd + leadX,
        this.pos.y + focusUpOff + walkBobY * 0.55 * jupSc + cineSwayY + leadY,
        this.pos.z + effRightVec.z * (this.camSideSmooth * sideSign + walkBobX * jupSc + cineSwayX - horseSideShift) + horseFwdVec.z * horseLookFwd + leadZ
      );

      // Eleva suavemente a posição da câmera um pouco mais pra cima durante o voo (alinha direto ao ombro quando em close zoom)!
      const flyCamLift = (this.isFlying ? (0.48 * (1 - lc) * (1.0 - fcz * 0.90)) : 0) * jupSc;
      const camDNow = this.camDistSmooth + horseExtraDist;
      const desiredOffset = _camDesiredOff.set(
        camDNow * cp * Math.sin(effCamYaw) + this.camUpSmooth.x * flyCamLift,
        camDNow * sp + walkBobY * 0.30 * jupSc + this.camUpSmooth.y * flyCamLift,
        camDNow * cp * Math.cos(effCamYaw) + this.camUpSmooth.z * flyCamLift
      );
      const desiredCamPos = _camDesiredPos.copy(rawFocus).add(desiredOffset);

      if (!this.camInitialized) {
        this.camTarget.copy(rawFocus);
        this.camPosSmooth.copy(desiredCamPos);
        this.camInitialized = true;
      } else {
        // Estabilização extra no cavalo + acompanhamento RÁPIDO e colado ao player no espaço (ZERO câmera ficando pra trás!)
        const focusK = this.isFlying ? THREE.MathUtils.lerp(9.6, 30.0, spaceCamT) : (isRidingHorseCam ? 7.5 : 15.0);
        const posK = this.isFlying ? THREE.MathUtils.lerp(7.2, 28.0, spaceCamT) : (isRidingHorseCam ? 6.8 : 12.8);
        this.camTarget.lerp(rawFocus, 1 - Math.exp(-focusK * dt));
        this.camPosSmooth.lerp(desiredCamPos, 1 - Math.exp(-posK * dt));
        if (spaceCamT > 0.15) {
          const maxLag = THREE.MathUtils.lerp(3.2, 0.95, spaceCamT) * jupSc;
          const lagVec = _camLagVec.subVectors(this.camPosSmooth, desiredCamPos);
          const lagLen = lagVec.length();
          if (lagLen > maxLag) {
            this.camPosSmooth.copy(desiredCamPos).addScaledVector(lagVec, maxLag / lagLen);
          }
          const tLag = _camLagVec.subVectors(this.camTarget, rawFocus);
          const tLen = tLag.length();
          if (tLen > maxLag * 0.65) {
            this.camTarget.copy(rawFocus).addScaledVector(tLag, (maxLag * 0.65) / tLen);
          }
        }
      }

      const camPos = _camPosTmp.copy(this.camPosSmooth);
      if (this.spaceBlend < 0.45) {
        const groundAtCam = getIslandBaseHeight(camPos.x, camPos.z);
        if (camPos.y < groundAtCam + 0.34) camPos.y = groundAtCam + 0.34;
      }

      // Turbulência física real na câmera (suavizada dentro de Júpiter para não tremer demais ao voar!)
      const jupFlyDamp = (this.jupiterAtmo && (this.jupiterAtmo.interiorBlend || 0) > 0.25)
        ? THREE.MathUtils.lerp(1.0, 0.22, this.jupiterAtmo.interiorBlend)
        : 1.0;
      const stShake = this.stormIntensity || 0;
      const tnShake = this.tornadoIntensity || 0;
      if ((stShake > 0.04 || tnShake > 0.02) && !this.isLaserFiring) {
        const tClk = this.clock ? this.clock.elapsedTime : 0;
        const amp = (stShake * 0.10 + tnShake * 0.34) * jupSc * jupFlyDamp;
        camPos.x += (Math.sin(tClk * 17.3) * 0.55 + Math.cos(tClk * 29.1) * 0.45) * amp;
        camPos.y += (Math.cos(tClk * 19.7) * 0.52 + Math.sin(tClk * 33.4) * 0.48) * amp * 0.85;
        camPos.z += (Math.sin(tClk * 14.9 + 1.4) * 0.50) * amp;
      }

      // Tremor cinematográfico aerodinâmico ao voar (bem suave e estável em Júpiter!)
      if (this.isFlying && !this.isLaserFiring && !this.menuMode) {
        const tFly = this.clock ? this.clock.elapsedTime : 0;
        const flyShakePower = (THREE.MathUtils.clamp((flySpd - 6.0) / 30.0, 0, 1.0) * 0.72 + s2 * 0.50 + (this.stretchBurst || 0) * 0.35) * jupFlyDamp;
        if (flyShakePower > 0.02) {
          const ampF = flyShakePower * 0.075 * jupSc;
          camPos.x += (Math.sin(tFly * 16.4) * 0.52 + Math.cos(tFly * 28.7) * 0.32 + Math.sin(tFly * 44.2) * 0.16) * ampF;
          camPos.y += (Math.cos(tFly * 19.9) * 0.50 + Math.sin(tFly * 32.3) * 0.34 + Math.cos(tFly * 49.1) * 0.16) * ampF;
          camPos.z += (Math.sin(tFly * 14.6 + 1.1) * 0.54 + Math.cos(tFly * 26.2) * 0.46) * ampF * 0.60;
        }
      }

      if (this.shakeTrauma > 0.005) {
        const jupShakeCap = jupFlyDamp < 0.9 ? 0.32 : 1.0;
        const s = this.shakeTrauma * this.shakeTrauma * (this.isLaserFiring ? 0.22 : 0.34) * jupSc * jupShakeCap;
        const tS = this.clock ? this.clock.elapsedTime : 0;
        camPos.x += (jupFlyDamp < 0.9 ? Math.sin(tS * 21.0) * 0.5 : (Math.random() - 0.5)) * s;
        camPos.y += (jupFlyDamp < 0.9 ? Math.cos(tS * 17.5) * 0.5 : (Math.random() - 0.5)) * s;
        this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.4);
      }

      this.camera.up.copy(this.camUpSmooth);
      this.camera.position.copy(camPos);
      this.camera.lookAt(this.camTarget);

      // CUTSCENE CINEMATOGRÁFICA DO PORTAL DO CAVALO (câmera baixa em 3/4 mostrando portal surgindo e cavalo saindo lentamente!)
      if (this.horseSystem && this.horseSystem.getCutsceneCamera) {
        if (!this._horseCutPos) {
          this._horseCutPos = new THREE.Vector3();
          this._horseCutLook = new THREE.Vector3();
        }
        const cutBlend = this.horseSystem.getCutsceneCamera(this._horseCutPos, this._horseCutLook);
        if (cutBlend > 0.005) {
          const curLook = this.camTarget.clone().lerp(this._horseCutLook, cutBlend);
          this.camera.position.lerp(this._horseCutPos, cutBlend);
          this.camera.lookAt(curLook);
        }
      }
      // CUTSCENE CINEMATOGRÁFICA DE KRAZOTH DENTRO DE JÚPITER (surge lentamente atrás -> passa colossal indo à frente!)
      if (this.krazothBoss && this.krazothBoss.getCutsceneCamera) {
        if (!this._krazCutPos) {
          this._krazCutPos = new THREE.Vector3();
          this._krazCutLook = new THREE.Vector3();
        }
        const kBlend = this.krazothBoss.getCutsceneCamera(this._krazCutPos, this._krazCutLook, this.pos);
        if (kBlend > 0.005) {
          const curLook = this.camTarget.clone().lerp(this._krazCutLook, kBlend);
          this.camera.position.lerp(this._krazCutPos, kBlend);
          this.camera.lookAt(curLook);
        }
      }

      // Inclinação aerodinâmica cinematográfica (Dutch Angle / Banking) nas curvas de voo + balanço caótico dentro do tornado!
      const tNowC = this.clock ? this.clock.elapsedTime : 0;
      const cloudRoll = cpB > 0.01 ? Math.sin((this.cineSwayClock || 0) * 0.95) * 0.048 * cpB : 0;
      const flyMicroRoll = (this.isFlying && !this.isLaserFiring && !this.menuMode)
        ? (Math.sin(tNowC * 19.2) * 0.0075 + Math.cos(tNowC * 33.6) * 0.0045) * (THREE.MathUtils.clamp((flySpd - 10) / 28, 0, 1) + s2 * 0.7)
        : 0;
      const stormRoll = (stShake > 0.04 || tnShake > 0.02) && !this.isLaserFiring
        ? (Math.sin(tNowC * 6.8) * 0.045 + Math.cos(tNowC * 11.4) * 0.035) * (stShake * 0.45 + tnShake * 1.45)
        : 0;
      const targetRoll = (this.isFlying && !this.isLaserFiring)
        ? THREE.MathUtils.clamp(-this.flightCurve * 0.145 * (1.0 + fcz * 0.25) * (0.50 + fastFrac * 0.50 + s2 * 0.25) + cloudRoll + stormRoll + flyMicroRoll, -0.24, 0.24)
        : THREE.MathUtils.clamp(walkRoll + stormRoll, -0.16, 0.16);
      this.camRollSmooth = THREE.MathUtils.lerp(this.camRollSmooth, targetRoll, 1 - Math.exp(-6.2 * dt));
      if (Math.abs(this.camRollSmooth) > 0.0003) {
        this.camera.rotateZ(this.camRollSmooth);
      }
      this.camera.updateMatrixWorld(true);

      const runFovBoost = !this.isFlying
        ? (isRidingHorseCam ? (horseGFrac * 8.5 + horseWFrac * 2.0) : THREE.MathUtils.clamp((gSpd - 4.5) / 6.8, 0, 1) * 9.0)
        : 0;
      const rawFlyFov = cfg.fov + fastFrac * 19 + s2 * 13.5 + cpB * 11.5 + runFovBoost + (this.stretchBurst || 0) * 14 + (this.landFovKick || 0) - rbZ * 8.5;
      const baseFov = this.isFlying
        ? THREE.MathUtils.lerp(rawFlyFov, 49.0 + fastFrac * 8.5 + s2 * 5.0, fcz * 0.72)
        : rawFlyFov;
      let targetFov = THREE.MathUtils.lerp(baseFov, 47 - 5 * creep, lc);

      // CÂMERA DO MENU PRINCIPAL 3D: posicionada nas COSTAS do personagem exibindo o SÍMBOLO VERMELHO na direita da tela!
      const menuTgt = this.menuMode ? 1.0 : 0.0;
      this.menuBlend = THREE.MathUtils.lerp(this.menuBlend !== undefined ? this.menuBlend : 0, menuTgt, 1 - Math.exp(-(this.menuMode ? 5.5 : 3.6) * dt));
      if (this.menuBlend > 0.002) {
        const mB = this.menuBlend * this.menuBlend * (3.0 - 2.0 * this.menuBlend);
        const hBackX = -Math.sin(this.heroYaw);
        const hBackZ = -Math.cos(this.heroYaw);
        const hRightX = -Math.cos(this.heroYaw);
        const hRightZ =  Math.sin(this.heroYaw);
        const tM = this.clock ? this.clock.elapsedTime : 0;
        const pX = (this.menuMouseX || 0) * 0.14 + Math.sin(tM * 0.72) * 0.032;
        const pY = -(this.menuMouseY || 0) * 0.07 + Math.cos(tM * 0.54) * 0.022;
        // Mira à esquerda do herói (-hRight) para enquadrá-lo perfeitamente no LADO DIREITO da tela de costas!
        const mLook = new THREE.Vector3(
          this.pos.x + hRightX * (-0.54 + pX * 0.35),
          this.pos.y + 1.38 + pY * 0.45,
          this.pos.z + hRightZ * (-0.54 + pX * 0.35)
        );
        const mCam = new THREE.Vector3(
          this.pos.x + hBackX * 2.18 + hRightX * (-0.64 + pX),
          this.pos.y + 1.46 + pY,
          this.pos.z + hBackZ * 2.18 + hRightZ * (-0.64 + pX)
        );
        const curLookM = this.camTarget.clone().lerp(mLook, mB);
        this.camera.position.lerp(mCam, mB);
        this.camera.up.set(0, 1, 0);
        this.camera.lookAt(curLookM);
        this.camera.updateMatrixWorld(true);
        targetFov = THREE.MathUtils.lerp(targetFov, 44.0, mB);
      }

      if (Math.abs(this.camera.fov - targetFov) > 0.04) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-5.5 * dt));
        this.camera.updateProjectionMatrix();
      }
      // Super Zoom Cinematográfico em Direção ao Sol -> Viagem Espacial -> Terra 4K & Lua Escura (câmera lenta fluida!)
      if (this.solarZoom && this.solarZoom.active) {
        const normalPos = this.camera.position.clone();
        const normalQuat = this.camera.quaternion.clone();
        const normalFov = this.camera.fov;
        const stillActive = this.solarZoom.update(dt, this.clock.elapsedTime, this.camera, normalPos, normalQuat, normalFov);
        this.camera.updateMatrixWorld(true);
        if (!stillActive) {
          const btnZ = document.getElementById('btn-solar-zoom');
          if (btnZ) btnZ.classList.remove('active');
          this.updateModeBadge();
        }
      }

      // Desfoque de movimento radial progressivo na corrida rápida / sprint e voo supersônico 1 & 2!
      if (this.speedBlurOverlay) {
        const runBlur = !this.isFlying ? THREE.MathUtils.clamp((gSpd - 5.2) / 5.8, 0, 1) * 0.88 : 0;
        const flyBlur = this.isFlying ? THREE.MathUtils.clamp((flySpd - 22) / 24, 0, 1) * 0.80 + s2 * 0.35 : 0;
        const blurAmt = this.isLaserFiring ? 0 : Math.min(1.0, Math.max(runBlur, flyBlur));
        this.speedBlurOverlay.style.opacity = blurAmt.toFixed(3);
      }
    }

    updateFXAndHUD(dt, elapsed) {
      // OTIMIZAÇÃO CRÍTICA DE VOO (SUPER VOO 2, DRAGÃO E ESPAÇO): calcula altitude AGL e modo de voo rápido 1x!
      const nearDesertSurface = !this.inDeepSpace && (this.spaceBlend || 0) < 0.72;
      const altAboveG = nearDesertSurface ? Math.max(0, this.pos.y - getIslandBaseHeight(this.pos.x, this.pos.z)) : 9999;
      const dragonFlyingNow = Boolean(this.dragonSystem && this.dragonSystem.isMounted && this.dragonSystem.isMountedFlying);
      const fastAirFlight = dragonFlyingNow || (this.super2Blend || 0) > 0.08 || (this.isFlying && this.vel.length() > 26);

      // 1) Areias voando continuamente no vento quente do deserto (ocultas acima de 38m no ar!)
      if (nearDesertSurface && altAboveG < 38.0 && this.blowingSand) {
        const pAttr = this.blowingSand.geometry.attributes.position;
        const arr = pAttr.array;
        const windGust = 1.0 + 0.35 * Math.sin(elapsed * 0.75) + 0.18 * Math.cos(elapsed * 1.9);
        const wx = 8.4 * windGust * dt;
        const wz = 3.2 * windGust * dt;
        const cx = this.pos.x;
        const cz = this.pos.z;
        for (let i = 0; i < pAttr.count; i++) {
          const k = i * 3;
          let x = arr[k] + wx;
          let y = arr[k + 1] + Math.sin(elapsed * 2.4 + i) * 0.25 * dt;
          let z = arr[k + 2] + wz;
          if (x - cx > 22) x -= 44; else if (x - cx < -22) x += 44;
          if (z - cz > 22) z -= 44; else if (z - cz < -22) z += 44;
          const gH = getIslandBaseHeight(x, z);
          if (y < gH + 0.08 || y > gH + 9.5) y = gH + 0.15 + ((i * 0.6180339) % 1) * 6.5;
          arr[k] = x; arr[k + 1] = y; arr[k + 2] = z;
        }
        pAttr.needsUpdate = true;
      }

      // 1B) Véus rasantes de areia deslizando sobre as cristas das dunas!
      if (nearDesertSurface && this.sandDrifts) {
        const cx = this.pos.x;
        const cz = this.pos.z;
        for (let i = 0; i < this.sandDrifts.length; i++) {
          const dr = this.sandDrifts[i];
          const p = dr.sp.position;
          p.x += dr.speed * dt;
          p.z += dr.speed * 0.38 * dt;
          if (p.x - cx > 32) p.x -= 64; else if (p.x - cx < -32) p.x += 64;
          if (p.z - cz > 32) p.z -= 64; else if (p.z - cz < -32) p.z += 64;
          p.y = getIslandBaseHeight(p.x, p.z) + dr.offY + Math.sin(elapsed * 1.4 + dr.phase) * 0.25;
        }
      }

      // 1C) Areia física realista subindo e caindo seguindo os 2 pés do personagem no pulo!
      this.updateJumpFootSand(dt);

      // 2) Pegadas 3D na areia se achatando e dissipando suavemente com o vento do deserto!
      if (nearDesertSurface && this.footprints) {
        for (let i = 0; i < this.footprints.length; i++) {
          const fp = this.footprints[i];
          if (fp.age >= fp.maxAge) continue;
          fp.age += dt;
          if (fp.age >= fp.maxAge) {
            fp.mesh.visible = false;
          } else if (fp.age > 5.5) {
            const fadeT = (fp.age - 5.5) / (fp.maxAge - 5.5);
            const k = (1 - fadeT) * (1 - fadeT);
            fp.mesh.material.opacity = fp.baseOp * k;
            fp.mesh.scale.y = Math.max(0.08, (fp.baseScaleY || 1.0) * k);
          }
        }
      }

      // 2B) Recentralização dinâmica do solo deformável + upload GPU a 30Hz (pula em Super Voo 2 / Voo Dragão / alto no ar -> ZERO engasgo!)
      if (nearDesertSurface) {
        this.maybeRecenterCarvableSand(this.pos.x, this.pos.z, altAboveG, fastAirFlight);
        if (!fastAirFlight && altAboveG < 24.0 && this.carvableGroundData && this.carvableGroundData.trackTex) {
          const gd = this.carvableGroundData;
          gd.trackHealTimer = (gd.trackHealTimer || 0) + dt;
          if (gd.trackHealTimer >= 1.15) {
            gd.trackHealTimer = 0;
            gd.trackCtx.save();
            gd.trackCtx.globalCompositeOperation = 'source-over';
            gd.trackCtx.fillStyle = 'rgba(0, 0, 0, 0.012)';
            gd.trackCtx.fillRect(0, 0, gd.trackSize, gd.trackSize);
            gd.trackCtx.restore();
            gd.trackDirty = true;
          }
          gd.trackUploadTimer = (gd.trackUploadTimer || 0) + dt;
          if (gd.trackDirty && gd.trackUploadTimer >= 0.10) {
            gd.trackUploadTimer = 0;
            gd.trackDirty = false;
            gd.trackTex.needsUpdate = true;
          }
        }
      }

      // 3) Sombras de nuvens & Tempestade de Areia + Transição Cinematográfica ULTRA-SUAVE saindo do planeta para o Espaço e Júpiter!
      const prevSpaceHigh = this.spaceBlend > 0.65;
      const dHomeOrb = this.homeSpaceCenter ? this.pos.distanceTo(this.homeSpaceCenter) : 99999;
      const inDesertEntryZone = (this.pos.y > -200 && this.pos.y < 2550 && Math.hypot(this.pos.x, this.pos.z) < 6800);
      if (this.pos.y > 2750 || (!inDesertEntryZone && this.spaceBlend > 0.85)) {
        this.inDeepSpace = true;
      } else if (this.inDeepSpace && inDesertEntryZone && this.pos.y < 2100 && dHomeOrb < (this.homeSpaceRad || 3650) + 2100) {
        this.inDeepSpace = false;
      }
      const targetSpaceBlend = this.inDeepSpace ? 1.0 : THREE.MathUtils.smoothstep(this.pos.y, 1120, 2900);
      this.spaceBlend = THREE.MathUtils.lerp(this.spaceBlend || 0, targetSpaceBlend, 1 - Math.exp(-3.4 * dt));
      const zAct = Boolean(this.solarZoom && this.solarZoom.active);
      const zSpB = zAct ? (this.solarZoom.spaceBlend || 0) : 0;
      const zWarp = zAct ? (this.solarZoom.warpSpeed || 0) : 0;
      const zSunSc = zAct ? (this.solarZoom.sunScale || 1.0) : 1.0;
      const effSpB = Math.max(this.spaceBlend, zSpB);
      // Ajusta camera.far dinamicamente (110km na superfície para ver o Verme 26.9km no espaço -> 180km em órbita / Super Zoom!)
      const targetFar = effSpB > 0.15 ? 180000 : 110000;
      if (this.camera && Math.abs(this.camera.far - targetFar) > 500) {
        this.camera.far = targetFar;
        this.camera.updateProjectionMatrix();
      }
      if ((this.spaceBlend > 0.65) !== prevSpaceHigh) {
        const btnOrb = document.getElementById('btn-orbit');
        if (btnOrb) btnOrb.classList.toggle('active', this.spaceBlend > 0.65);
        this.updateModeBadge();
      }
      const spB = this.spaceBlend;
      // TRANSIÇÃO 100% LIMPA SUPERFÍCIE -> ESPAÇO (ZERO superfície + Lua aparecendo juntas bugadas!):
      // A superfície oculta exatamente ao atravessar o pico das nuvens altas (spB = 0.56), ANTES da Lua Io começar a aparecer (spB = 0.58)!
      const hideHeroForZoom = Boolean(this.solarZoom && this.solarZoom.active && this.solarZoom.hideHero);
      const surfaceVisible = spB < 0.56 && !hideHeroForZoom && zSpB < 0.04;
      // OTIMIZAÇÃO DE GPU ZERO-STUTTER NA TRANSIÇÃO SOLO -> CÉU -> ESPAÇO E VOO RÁPIDO:
      // Pausa o render pass da ShadowMap acima de 125m de altitude, no espaço ou em Júpiter (ZERO recompilação de shader!)
      if (this.renderer && this.renderer.shadowMap && this.renderer.shadowMap.enabled) {
        const needLiveShadows = surfaceVisible && altAboveG < 125.0 && effSpB < 0.12 && !this.inJupiterInterior && !zAct;
        if (!needLiveShadows) {
          this.renderer.shadowMap.autoUpdate = false;
        } else if (fastAirFlight) {
          this.renderer.shadowMap.autoUpdate = false;
          this._shadowSkipTick = ((this._shadowSkipTick || 0) + 1) & 1;
          if (this._shadowSkipTick === 0) this.renderer.shadowMap.needsUpdate = true;
        } else {
          this.renderer.shadowMap.autoUpdate = true;
        }
      }
      if (this.heroRoot) this.heroRoot.visible = !hideHeroForZoom && zSpB < 0.06;
      if (this.flightFX && this.flightFX.group) this.flightFX.group.visible = !hideHeroForZoom;
      if (this.dragonSystem && this.dragonSystem.group) {
        if (hideHeroForZoom) {
          if (this._dragonVisBeforeZoom === undefined) this._dragonVisBeforeZoom = this.dragonSystem.group.visible;
          this.dragonSystem.group.visible = false;
        } else if (this._dragonVisBeforeZoom !== undefined) {
          this.dragonSystem.group.visible = this._dragonVisBeforeZoom;
          this._dragonVisBeforeZoom = undefined;
        }
      }
      if (this.horseSystem && this.horseSystem.group) {
        if (hideHeroForZoom) {
          if (this._horseVisBeforeZoom === undefined) this._horseVisBeforeZoom = this.horseSystem.group.visible;
          this.horseSystem.group.visible = false;
        } else if (this._horseVisBeforeZoom !== undefined) {
          this.horseSystem.group.visible = this._horseVisBeforeZoom;
          this._horseVisBeforeZoom = undefined;
        }
      }
      if (this.islandMesh) this.islandMesh.visible = surfaceVisible;
      if (this.midDesertData && this.midDesertData.mesh) {
        const md = this.midDesertData;
        const inMid = Math.abs(this.pos.x - md.originX) < 235.0 && Math.abs(this.pos.z - md.originZ) < 235.0;
        const showMid = surfaceVisible && altAboveG < 145.0 && inMid;
        md.mesh.visible = showMid;
        if (this.terrainHoleUniforms && this.terrainHoleUniforms.uMidHoleHalf) {
          this.terrainHoleUniforms.uMidHoleHalf.value = showMid ? 286.0 : 0.0;
        }
      }
      if (this.carvableGroundData && this.carvableGroundData.mesh) {
        const gd = this.carvableGroundData;
        const inCarve = Math.abs(this.pos.x - gd.originX) < 28.0 && Math.abs(this.pos.z - gd.originZ) < 28.0;
        const showMidNow = Boolean(this.midDesertData && this.midDesertData.mesh && this.midDesertData.mesh.visible);
        const showCarve = surfaceVisible && showMidNow && !fastAirFlight && (!this.isFlying || altAboveG < 10.0) && altAboveG < 20.0 && inCarve;
        gd.mesh.visible = showCarve;
        if (this.terrainHoleUniforms && this.terrainHoleUniforms.uCarveHoleHalf) {
          this.terrainHoleUniforms.uCarveHoleHalf.value = showCarve ? 33.4 : 0.0;
        }
      }
      if (this.desertWorld && this.desertWorld.group) {
        this.desertWorld.group.visible = surfaceVisible;
        if (surfaceVisible && this.desertWorld.updateFlightLOD) {
          this.desertWorld.updateFlightLOD(this.pos, altAboveG, this.isFlying || dragonFlyingNow, this.vel.length());
        }
      }
      if (this.giantFossils && this.giantFossils.group) {
        this.giantFossils.group.visible = surfaceVisible && !this.inDeepSpace;
        if (this.giantFossils.boneInstMeshes) {
          const castFossils = surfaceVisible && altAboveG < 42.0 && !fastAirFlight;
          for (let fi = 0; fi < this.giantFossils.boneInstMeshes.length; fi++) {
            this.giantFossils.boneInstMeshes[fi].castShadow = castFossils;
          }
        }
      }
      // Inicializa Verme Abissal escalonado (~2.7s após criar as criaturas -> zero sobrecarga na entrada ou caminhada!)
      if ((spB > 0.14 || this.inDeepSpace || this.pos.y > 1120) && this.ensureIoMoonLoaded) this.ensureIoMoonLoaded();
      const wantSpaceAtmo = (spB > 0.16 || this.inDeepSpace || this.pos.y > 1200);
      if (this.ensureJupiterSystems && wantSpaceAtmo) {
        this.ensureJupiterSystems(true, false);
      }
      // Oculta criaturas pequenas em alta altitude indo pro espaço (economia real de CPU+GPU!)
      const showCreatures = surfaceVisible && altAboveG < 220.0;
      if (this.creatureHerds && !this.menuMode) this.creatureHerds.update(dt, elapsed, this.camera.position, showCreatures, this.pos);
      if (this.blowingSand) this.blowingSand.visible = !this.menuMode && spB < 0.28 && zSpB < 0.10 && altAboveG < 34.0;
      if (this.sandDrifts) {
        const showDrifts = spB < 0.28 && zSpB < 0.10 && altAboveG < 90.0;
        for (let i = 0; i < this.sandDrifts.length; i++) this.sandDrifts[i].sp.visible = showDrifts;
      }

      // Campo físico real da Tempestade de Areia & Tornados (sucção, vento tangencial, tremor de câmera e poeira grudando na tela!)
      const tornField = (this.desertWorld && this.desertWorld.sampleTornadoField && effSpB < 0.85)
        ? this.desertWorld.sampleTornadoField(this.pos.x, this.pos.y, this.pos.z, elapsed)
        : null;
      this.stormIntensity = tornField
        ? tornField.stormIn * (1.0 - effSpB)
        : ((this.desertWorld && this.desertWorld.sampleSandstormIntensity) ? this.desertWorld.sampleSandstormIntensity(this.pos.x, this.pos.z, this.pos.y) * (1.0 - effSpB) : 0);
      this.tornadoIntensity = tornField ? tornField.tornadoIn * (1.0 - effSpB) : 0;
      const stI = this.stormIntensity;
      const tornI = this.tornadoIntensity;
      if ((stI > 0.04 || tornI > 0.02) && !this.isLaserFiring) {
        this.shakeTrauma = Math.max(this.shakeTrauma, 0.24 * stI + 0.72 * tornI);
      }
      // Força física real do tornado/tempestade empurrando e girando o herói + agitando fortemente a capa!
      if (tornField && (tornI > 0.04 || stI > 0.25) && !(this.horseSystem && this.horseSystem.isMounted) && this.actionLockTimer <= 0) {
        const pushScale = this.isFlying ? 0.45 : 0.22;
        this.vel.x += tornField.windX * pushScale * dt;
        this.vel.z += tornField.windZ * pushScale * dt;
        if (tornI > 0.20) {
          if (this.isFlying) {
            this.vel.y += tornField.windY * 0.40 * dt;
          } else if (tornI > 0.55) {
            // Perto do olho do tornado no chão: rajada forte puxando de lado + poeira nos pés!
            this.pos.x += tornField.windX * 0.14 * dt;
            this.pos.z += tornField.windZ * 0.14 * dt;
          }
        }
        // Rajada contínua na capa dentro do tornado!
        if (this.activeCapeSims && this.activeCapeSims.length && (tornI > 0.10 || stI > 0.35)) {
          const wDir = new THREE.Vector3(tornField.windX, tornField.windY * 0.5, tornField.windZ);
          if (wDir.lengthSq() > 0.1) {
            wDir.normalize();
            for (let ci = 0; ci < this.activeCapeSims.length; ci++) {
              this.activeCapeSims[ci].triggerImpulse((1.2 + tornI * 4.2) * dt * 15, (0.6 + tornI * 2.4) * dt * 15, wDir);
            }
          }
        }
      }
      // Acúmulo orgânico de POEIRA GRUDANDO NA TELA (dentro da tempestade/tornado acumula rápido; fora limpa aos poucos no vento!)
      if (stI > 0.05 || tornI > 0.02) {
        const targetDust = Math.min(1.0, stI * 0.62 + tornI * 0.92);
        const curDust = this.lensDust || 0;
        if (curDust < targetDust) {
          this.lensDust = Math.min(targetDust, curDust + dt * (0.28 * stI + 0.78 * tornI));
        }
      } else if ((this.lensDust || 0) > 0.001) {
        const cleanSpd = 0.13 + (this.isFlying ? 0.20 : 0.0) + (effSpB > 0.3 ? 0.35 : 0.0);
        this.lensDust = Math.max(0.0, (this.lensDust || 0) - dt * cleanSpd);
      }

      if (this.desertUniforms) this.desertUniforms.uCloudTime.value = elapsed;
      if (this.skyDome && this.skyDome.material && this.skyDome.material.uniforms) {
        if (this.skyDome.material.uniforms.uTime) this.skyDome.material.uniforms.uTime.value = elapsed;
        if (this.skyDome.material.uniforms.uSpaceBlend) this.skyDome.material.uniforms.uSpaceBlend.value = spB;
        if (this.skyDome.material.uniforms.uZoomSpaceBlend) this.skyDome.material.uniforms.uZoomSpaceBlend.value = zSpB;
        if (this.skyDome.material.uniforms.uSunScale) this.skyDome.material.uniforms.uSunScale.value = zSunSc;
      }
      // Atualiza APROXIMAÇÃO + INTERIOR APOCALÍPTICO DE JÚPITER ANTES DAS LUZES (para remover 100% da luz solar lá dentro!)
      let jupInt = 0;
      let jupBlur = 0;
      let jupWet = 0;
      if (this.jupiterAtmo && this.jupSpaceCenter) {
        if (!this.inDeepSpace || spB < 0.25) this.inJupiterInteriorSession = false;
        const jupRadNow = this.jupSpaceRad || 10200;
        const altJupEntry = this.pos.distanceTo(this.jupSpaceCenter) - jupRadNow;
        this.jupiterAtmo.update(dt, elapsed, this.pos, this.jupSpaceCenter, jupRadNow, spB, Boolean(this.inJupiterInteriorSession));
        jupInt = this.jupiterAtmo.interiorBlend || 0;
        // Travamento limpo ao mergulhar em Júpiter (se não estiver no cooldown de saída): impede loop de "só nuvens / preso fora"!
        if ((this._jupExitCooldown || 0) <= 0 && this.inDeepSpace && (jupInt > 0.65 || altJupEntry < -140)) {
          this.inJupiterInteriorSession = true;
        }
        jupBlur = this.jupiterAtmo.transitionBlur || 0;
        jupWet = this.jupiterAtmo.wetLens || 0;
        if (this.jupiterAtmo.windShake > 0.02 && !this.isLaserFiring) {
          this.shakeTrauma = Math.max(this.shakeTrauma, this.jupiterAtmo.windShake);
        }
      } else {
        this.inJupiterInteriorSession = false;
      }
      // Personagem em escala menor dentro de Júpiter (0.36x); no espaço sideral mantém escala 1.0!
      const mB = this.menuBlend || 0;
      const targetJupScale = THREE.MathUtils.lerp(1.0, 0.36, jupInt * (1.0 - mB));
      this._jupHeroScale = THREE.MathUtils.lerp(this._jupHeroScale || 1.0, targetJupScale, 1 - Math.exp(-5.0 * dt));
      if (this.heroRoot) {
        this.heroRoot.scale.setScalar(1.08 * this._jupHeroScale);
      }

      // Atualiza Boss (Verme Abissal colossau no Espaço / Órbita visível já da superfície do planeta, e Tubarão KRAZOTH dentro de Júpiter!)
      if (this.krazothBoss) {
        let visJupC = this.jupSpaceCenter;
        if (this.surfacePlanetDir && this.jupSpaceCenter && this.camera) {
          const orbT = THREE.MathUtils.smoothstep(spB, 0.08, 0.92);
          const camPosW = this.camera.position;
          const surfJupW = (this._tmpVisJupSurf || (this._tmpVisJupSurf = new THREE.Vector3()))
            .copy(this.surfacePlanetDir).multiplyScalar(this.planetDist || 12800).add(camPosW);
          visJupC = (this._tmpVisJupW || (this._tmpVisJupW = new THREE.Vector3()))
            .lerpVectors(surfJupW, this.jupSpaceCenter, orbT);
        }
        const spaceCtx = {
          inDeepSpace: Boolean(this.inDeepSpace),
          spaceBlend: spB,
          jupCenter: this.jupSpaceCenter,
          visJupCenter: visJupC,
          jupRad: this.jupSpaceRad || 10200,
          homeCenter: this.homeSpaceCenter,
          homeRad: this.homeSpaceRad || 3650,
        };
        this.krazothBoss.update(dt, elapsed, this.pos, this.heroYaw, this.jupiterAtmo, this.camera, spaceCtx);
        if (!this.isLaserFiring) {
          const bossShake = Math.max(
            this.krazothBoss.playerProximity > 0.05 ? this.krazothBoss.playerProximity * 0.12 : 0,
            this.krazothBoss.tailSnapShake || 0
          );
          if (bossShake > 0.005) this.shakeTrauma = Math.max(this.shakeTrauma, bossShake);
        }
        if (!this._krazOverlayEl) {
          this._krazOverlayEl = document.getElementById('krazoth-cinematic');
          this._krazTitleEl = document.getElementById('krazoth-title');
          this._krazNameEl = document.getElementById('krazoth-name-text');
        }
        if (this._krazOverlayEl) {
          const activeCut = Boolean(this.krazothBoss.cutsceneActive);
          this._krazOverlayEl.classList.toggle('is-active', activeCut);
          if (this._krazNameEl && this.krazothBoss.bossTitle) {
            this._krazNameEl.textContent = this.krazothBoss.bossTitle;
          }
          if (this._krazTitleEl) {
            const tf = this.krazothBoss.titleVisibleFrac || 0;
            this._krazTitleEl.style.opacity = tf.toFixed(3);
            this._krazTitleEl.style.transform = `translate(-50%, ${(-(1 - tf) * 12).toFixed(1)}px) scale(${(0.96 + tf * 0.04).toFixed(3)})`;
          }
        }
      }
      // Sistema progressivo de escuridão em cavernas profundas (min < max válido em THREE.MathUtils.smoothstep -> 0.0 na superfície, 1.0 no abismo -78m!)
      const rawCavY = this.camera ? Math.min(this.pos.y, this.camera.position.y) : this.pos.y;
      const rawCavDark = (!this.inDeepSpace && spB < 0.25 && !this.menuMode)
        ? (1.0 - THREE.MathUtils.smoothstep(rawCavY, -78.0, -14.0))
        : 0.0;
      this.cavernDark = THREE.MathUtils.lerp(this.cavernDark || 0, rawCavDark, 1 - Math.exp(-3.8 * dt));
      const cavD = this.cavernDark;
      if (this.heatAura && this.heatAura.setCavernDarkness) {
        this.heatAura.setCavernDarkness(cavD);
      }

      // Controle cinematográfico de exposição AAA: superfície ensolarada clara e vibrante, escurecendo apenas em Júpiter e cavernas fundas!
      if (this.renderer) {
        const calmBonus = (this.jupiterAtmo && this.jupiterAtmo.calmZoneFactor) ? this.jupiterAtmo.calmZoneFactor * 0.04 : 0;
        const subCloudDark = (this.jupiterAtmo && this.jupiterAtmo.subCloudFactor) ? this.jupiterAtmo.subCloudFactor : 0;
        const jupExp = THREE.MathUtils.lerp(0.82 + calmBonus, 0.58, subCloudDark);
        const gameExp = THREE.MathUtils.lerp(0.96, jupExp, jupInt) * (1.0 - cavD * 0.34);
        const targetExp = THREE.MathUtils.lerp(gameExp, 0.52, mB);
        this.renderer.toneMappingExposure = THREE.MathUtils.lerp(this.renderer.toneMappingExposure || 0.96, targetExp, 1 - Math.exp(-4.5 * dt));
      }

      if (this.sunLight) {
        // OTIMIZAÇÃO DE SOMBRAS NO SOBREVOO, SUBIDA AO ESPAÇO, DRAGÃO & JÚPITER (corta até 45% de custo GPU!)
        const onDragonFly = Boolean(this.dragonSystem && this.dragonSystem.isMounted && this.dragonSystem.isMountedFlying);
        const onDragonSuper = onDragonFly && Boolean(this.dragonSystem.isSupersonic);
        const flySpdSh = this.isFlying ? this.vel.length() : 0;
        const needSunShadow = !this.menuMode && (jupInt < 0.30) && (spB < 0.38) && (cavD < 0.85) && (altAboveG < (this.isFlying ? 52.0 : 96.0)) && !(this.isFlying && flySpdSh > 32.0) && !onDragonSuper;
        const needMacroShadow = false;
        // Mantém castShadow = true FIXO e controla frustum via shadow.bias = 2.0 (0 recompilações de shader no voo!)
        if (this.sunLight.shadow) {
          this.sunLight.shadow.bias = needSunShadow ? -0.00032 : 2.0;
          if (needSunShadow) {
            const lowGpu = Boolean(this.heatAura && this.heatAura.lowPerfMode);
            const throttleSun = lowGpu || fastAirFlight || onDragonFly || this.isFlying || (this.frameCount > 30 && (this.perfEma || 0) > 0.0185);
            this.sunLight.shadow.autoUpdate = !throttleSun;
            const shMod = (onDragonFly || fastAirFlight) ? 5 : (this.isFlying ? 4 : (lowGpu ? 3 : 2));
            if (throttleSun && ((this.frameCount % shMod) === 0)) {
              this.sunLight.shadow.needsUpdate = true;
            }
          } else {
            this.sunLight.shadow.autoUpdate = false;
          }
        }
        const sx = Math.round(this.pos.x * 1.0);
        const sy = Math.round(this.pos.y * 1.0);
        const sz = Math.round(this.pos.z * 1.0);
        this.sunLight.target.position.set(sx, sy, sz);
        this.sunLight.position.set(
          sx + DESERT_SUN_DIR.x * 240,
          sy + DESERT_SUN_DIR.y * 240,
          sz + DESERT_SUN_DIR.z * 240
        );
        // Quando entra em cavernas, interior de Júpiter ou Menu Dark: atenua o Sol progressivamente longe da luz!
        const noSunJup = 1.0 - THREE.MathUtils.smoothstep(jupInt, 0.05, 0.75);
        const menuDarkMul = 1.0 - mB * 0.88;
        const cavSunMul = 1.0 - cavD * 0.92;
        const heroCloudShade = Math.max(this.sampleDesertCloudShadow(this.pos.x, this.pos.z, elapsed), stI * 0.85) * (1.0 - spB);
        const spaceSunBoost = 1.0 + spB * 0.32;
        const targetSunI = (this.sunBaseIntensity || 2.38) * (1.0 - heroCloudShade * 0.48) * spaceSunBoost * noSunJup * menuDarkMul * cavSunMul;
        this.sunLight.intensity = THREE.MathUtils.lerp(this.sunLight.intensity, targetSunI, 1 - Math.exp(-4.5 * dt));
        if (this.macroSunLight) {
          if (this.macroSunLight.shadow) {
            this.macroSunLight.shadow.bias = needMacroShadow ? -0.00034 : 2.0;
            this.macroSunLight.shadow.autoUpdate = false;
          }
          const mx = Math.round(this.pos.x * 0.25) * 4.0;
          const my = Math.round(this.pos.y * 0.25) * 4.0;
          const mz = Math.round(this.pos.z * 0.25) * 4.0;
          if (needMacroShadow && this.macroSunLight.shadow) {
            const macroStep = (fastAirFlight || onDragonFly || this.isFlying) ? 10 : 4;
            const gridChanged = mx !== this._lastMacroX || mz !== this._lastMacroZ;
            if (gridChanged || (this.frameCount % macroStep === 0)) {
              this.macroSunLight.shadow.needsUpdate = true;
              this._lastMacroX = mx;
              this._lastMacroZ = mz;
            }
          }
          this.macroSunLight.target.position.set(mx, my, mz);
          this.macroSunLight.position.set(
            mx + DESERT_SUN_DIR.x * 380,
            my + DESERT_SUN_DIR.y * 380,
            mz + DESERT_SUN_DIR.z * 380
          );
          const targetMacroI = (this.macroSunBaseIntensity || 1.66) * (1.0 - heroCloudShade * 0.48) * spaceSunBoost * noSunJup * (1.0 - mB * 0.92) * (1.0 - cavD * 0.92);
          this.macroSunLight.intensity = THREE.MathUtils.lerp(this.macroSunLight.intensity, targetMacroI, 1 - Math.exp(-4.5 * dt));
        }
        if (this.hemiLight) {
          const gameHemi = THREE.MathUtils.lerp(0.42 * (1.0 - stI * 0.18), 0.28, jupInt) * (1.0 - cavD * 0.78);
          const targetHemi = THREE.MathUtils.lerp(gameHemi, 0.075, mB);
          this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, targetHemi, 1 - Math.exp(-4.5 * dt));
        }
        if (this.rimLight) {
          this.rimLight.intensity = THREE.MathUtils.lerp(this.rimLight.intensity, THREE.MathUtils.lerp(0.46 * (1.0 - cavD * 0.84), 0.04, mB), 1 - Math.exp(-4.5 * dt));
        }
        // Luzes exclusivas do Menu Dark: recorte carmesim nas costas/símbolo + chiaroscuro escuro lateral!
        if (this.menuRimLight && this.menuKeyLight) {
          if (mB > 0.005) {
            const hBackX = -Math.sin(this.heroYaw);
            const hBackZ = -Math.cos(this.heroYaw);
            const hRightX = -Math.cos(this.heroYaw);
            const hRightZ =  Math.sin(this.heroYaw);
            this.menuRimLight.position.set(
              this.pos.x + hBackX * 1.95 + hRightX * 1.25,
              this.pos.y + 2.25,
              this.pos.z + hBackZ * 1.95 + hRightZ * 1.25
            );
            this.menuRimLight.target.position.set(this.pos.x, this.pos.y + 1.38, this.pos.z);
            this.menuRimLight.intensity = mB * (6.8 + Math.sin(elapsed * 2.4) * 0.55);

            this.menuKeyLight.position.set(
              this.pos.x + hBackX * 0.65 + hRightX * 3.8,
              this.pos.y + 3.4,
              this.pos.z + hBackZ * 0.65 + hRightZ * 3.8
            );
            this.menuKeyLight.target.position.set(this.pos.x, this.pos.y + 1.25, this.pos.z);
            this.menuKeyLight.intensity = mB * 0.54;
          } else {
            this.menuRimLight.intensity = 0;
            this.menuKeyLight.intensity = 0;
          }
        }
        if (this.heroSunUniforms) {
          this.heroSunUniforms.uHeroSunAmt.value = THREE.MathUtils.lerp(
            this.heroSunUniforms.uHeroSunAmt.value,
            (1.0 - heroCloudShade * 0.78) * (1.0 + spB * 0.25) * noSunJup * (1.0 - mB * 0.80),
            1 - Math.exp(-4.0 * dt)
          );
        }
      }
      // Poeira corporal + Suor brilhante + Vento nos rasgos da calça jeans do Guerreiro Original!
      if (this.heroSunUniforms) {
        const hu = this.heroSunUniforms;
        const dSpd = Math.hypot(this.vel.x, this.vel.z);
        const groundedMove = this.isGrounded && !this.isFlying && dSpd > 0.6;
        const dustFloor = (this.currentCharId === 'hero_original' || this.currentCharId === 'hero_scarred') ? 0.34 : 0.0;
        if (stI > 0.08) hu.uDustAmt.value = Math.min(1.0, hu.uDustAmt.value + dt * (0.35 + stI * 0.55));
        else if (groundedMove) hu.uDustAmt.value = Math.min(0.92, hu.uDustAmt.value + dt * (0.06 + 0.22 * Math.min(1, dSpd / 8.5)));
        else if (!this.isGrounded && !this.isFlying) hu.uDustAmt.value = Math.max(dustFloor, hu.uDustAmt.value - dt * 0.16);
        else hu.uDustAmt.value = Math.max(dustFloor, hu.uDustAmt.value - dt * (this.isFlying ? 0.22 : 0.05));
        hu.uDustBaseY.value = this.isFlying ? getGroundHeight(this.pos.x, this.pos.z, this.pos.y) : this.pos.y;
      }
      if (this.warriorUniforms) {
        const wu = this.warriorUniforms;
        wu.uTimeW.value = elapsed;
        const spdNow = this.vel.length();
        const targetWind = THREE.MathUtils.clamp(0.45 + spdNow * 0.065 + stI * 2.2 + (this.super2Blend || 0) * 2.5, 0.35, 3.6);
        wu.uRipWind.value = THREE.MathUtils.lerp(wu.uRipWind.value, targetWind, 1 - Math.exp(-6.0 * dt));
        wu.uBodyGrime.value = THREE.MathUtils.lerp(wu.uBodyGrime.value, 0.48 + stI * 0.42, 1 - Math.exp(-2.5 * dt));
        if (wu.uRageAmt) {
          const targetRage = THREE.MathUtils.clamp(1.0 + (this.isLaserFiring ? 0.50 : 0.0) + Math.min(0.40, spdNow * 0.012) + (this.super2Blend || 0) * 0.45, 0.85, 1.65);
          wu.uRageAmt.value = THREE.MathUtils.lerp(wu.uRageAmt.value, targetRage, 1 - Math.exp(-4.5 * dt));
        }
      }
      if (this.heatAura && this.heatAura.setSunAtmosphere) {
        let sunClear = 1.0;
        const cPos = this.camera.position;
        if (spB < 0.65) {
          for (let s = 1; s <= 6; s++) {
            const dist = s * 75.0;
            const rx = cPos.x + DESERT_SUN_DIR.x * dist;
            const ry = cPos.y + DESERT_SUN_DIR.y * dist;
            const rz = cPos.z + DESERT_SUN_DIR.z * dist;
            const diff = ry - getIslandBaseHeight(rx, rz);
            if (diff < 6.0) {
              sunClear = Math.min(sunClear, THREE.MathUtils.clamp((diff + 4.0) / 10.0, 0.0, 1.0));
            }
          }
        }
        // Na tempestade de areia Mad Max (ou quando vista de longe na frente do Sol!), o paredão denso BLOQUEIA 100% a luz do Sol!
        const stormSunBlock = (spB < 0.60 && this.desertWorld && this.desertWorld.rayOccludesSun)
          ? this.desertWorld.rayOccludesSun(cPos, DESERT_SUN_DIR)
          : 0;
        const volcSunBlock = (spB < 0.60 && this.ioVolcano && this.ioVolcano.rayOccludesSun)
          ? this.ioVolcano.rayOccludesSun(cPos, DESERT_SUN_DIR)
          : 0;
        const totalStormBlock = Math.max(stI * 0.96, stormSunBlock * 0.98, volcSunBlock * 0.85);
        sunClear *= (1.0 - totalStormBlock);
        if (this.sunLight && totalStormBlock > 0.05) {
          this.sunLight.intensity *= (1.0 - totalStormBlock * 0.72);
        }
        if (this.macroSunLight && totalStormBlock > 0.05) {
          this.macroSunLight.intensity *= (1.0 - totalStormBlock * 0.72);
        }
        // Oclusão real do Sol pelo corpo/capa do herói: se você olhar pro player e ele estiver na frente do Sol, ele TAMPA o sol!
        if (sunClear > 0.01) {
          const rayToSphereRatio = (px, py, pz, rad) => {
            const ox = px - cPos.x, oy = py - cPos.y, oz = pz - cPos.z;
            const proj = ox * DESERT_SUN_DIR.x + oy * DESERT_SUN_DIR.y + oz * DESERT_SUN_DIR.z;
            if (proj <= 0.15) return 99.0;
            const dx = ox - DESERT_SUN_DIR.x * proj;
            const dy = oy - DESERT_SUN_DIR.y * proj;
            const dz = oz - DESERT_SUN_DIR.z * proj;
            return Math.hypot(dx, dy, dz) / rad;
          };
          let minRatio = 99.0;
          if (this.headBone) {
            this.headBone.getWorldPosition(_bonePosA);
            minRatio = Math.min(minRatio, rayToSphereRatio(_bonePosA.x, _bonePosA.y + 0.04, _bonePosA.z, 0.24));
          }
          minRatio = Math.min(minRatio, rayToSphereRatio(this.pos.x, this.pos.y + 1.48, this.pos.z, 0.36));
          minRatio = Math.min(minRatio, rayToSphereRatio(this.pos.x, this.pos.y + 1.12, this.pos.z, 0.42));
          minRatio = Math.min(minRatio, rayToSphereRatio(this.pos.x, this.pos.y + 0.65, this.pos.z, 0.38));
          const heroVis = THREE.MathUtils.smoothstep(minRatio, 0.72, 1.30);
          sunClear *= heroVis;
        }
        // Oclusão real do Sol por Júpiter e Nosso Planeta no espaço (o flare NUNCA atravessa o meio do planeta!)
        if (sunClear > 0.01 && spB > 0.15) {
          const checkPlanetBlock = (ctr, rad) => {
            if (!ctr || !rad) return 1.0;
            const ox = ctr.x - cPos.x, oy = ctr.y - cPos.y, oz = ctr.z - cPos.z;
            const proj = ox * DESERT_SUN_DIR.x + oy * DESERT_SUN_DIR.y + oz * DESERT_SUN_DIR.z;
            if (proj <= 0) return 1.0;
            const dx = ox - DESERT_SUN_DIR.x * proj;
            const dy = oy - DESERT_SUN_DIR.y * proj;
            const dz = oz - DESERT_SUN_DIR.z * proj;
            const ratio = Math.hypot(dx, dy, dz) / rad;
            return THREE.MathUtils.smoothstep(ratio, 0.96, 1.04);
          };
          if (this.giantPlanetMesh && this.giantPlanetMesh.visible) {
            const jW = (this._tmpSunJupW || (this._tmpSunJupW = new THREE.Vector3())).addVectors(this.giantPlanetGroup.position, this.giantPlanetMesh.position);
            sunClear *= checkPlanetBlock(jW, this.jupSpaceRad || 6600);
          }
          if (this.homePlanetGroup && this.homePlanetGroup.visible) {
            const hW = (this._tmpSunHomeW || (this._tmpSunHomeW = new THREE.Vector3())).addVectors(this.giantPlanetGroup.position, this.homePlanetGroup.position);
            sunClear *= checkPlanetBlock(hW, this.homeSpaceRad || 3650);
          }
        }
        // Modera brilho/flare do Sol: no Super Zoom mantém reflexo solar lateral cinematográfico brilhando ao lado da borda da Terra; ZERA dentro de Júpiter!
        const zoomSunFlareMul = zAct ? THREE.MathUtils.clamp(0.56 + zSunSc * 0.34, 0.52, 1.0) : 1.0;
        sunClear *= THREE.MathUtils.lerp(0.68, zAct ? 0.68 : 0.44, effSpB) * zoomSunFlareMul * (1.0 - THREE.MathUtils.smoothstep(jupInt, 0.05, 0.55));
        this.heatAura.setSunAtmosphere(DESERT_SUN_DIR, sunClear);
      }

      // Transição Cinematográfica pelas Nuvens ALTAS (bem acima das rochas grandes: y=1120..1860m) E entrada/ventania dentro de Júpiter!
      {
        const cloudIn = !this.inDeepSpace && !zAct ? THREE.MathUtils.smoothstep(this.pos.y, 1120, 1380) : 0;
        const cloudOut = !this.inDeepSpace && !zAct ? (1.0 - THREE.MathUtils.smoothstep(this.pos.y, 1580, 1860)) : 0;
        const targetCloudPass = Math.max(cloudIn * cloudOut, jupBlur);
        this.cloudPassBlend = THREE.MathUtils.lerp(this.cloudPassBlend || 0, targetCloudPass, 1 - Math.exp(-5.0 * dt));
        if (cloudIn * cloudOut > 0.08) {
          this.wetLensAmt = Math.min(1.0, (this.wetLensAmt || 0) + dt * (0.75 + cloudIn * cloudOut * 1.15));
        } else {
          this.wetLensAmt = Math.max(0.0, (this.wetLensAmt || 0) - dt * (effSpB > 0.35 ? 0.24 : 0.36));
        }
      }
      const effWetLens = Math.max(this.wetLensAmt || 0, jupWet) * (1.0 - zSpB);
      if (this.heatAura && this.heatAura.setSpaceAndSupersonic) {
        // Motion Blur direcional cinematográfico (BEM SUAVE no dragão para enxergar todos os detalhes nitidamente!)
        const onDragonNow = Boolean(this.dragonSystem && this.dragonSystem.isMounted);
        const prevY = this._mbPrevCamYaw !== undefined ? this._mbPrevCamYaw : this.camYaw;
        const prevP = this._mbPrevCamPitch !== undefined ? this._mbPrevCamPitch : this.camPitch;
        const camAngSpd = Math.hypot(angleDelta(prevY, this.camYaw), this.camPitch - prevP) / Math.max(0.008, dt);
        this._mbPrevCamYaw = this.camYaw;
        this._mbPrevCamPitch = this.camPitch;
        let targetMb = 0.0;
        if (onDragonNow) {
          const dAir = this.dragonSystem.isMountedFlying ? (this.dragonSystem.airSpeed || 0) : 0;
          const dSup = this.dragonSystem.isMountedFlying ? (this.dragonSystem.superBlend || 0) : 0;
          const dDiv = this.dragonSystem.isMountedFlying ? (this.dragonSystem.diveTuckBlend || 0) : 0;
          const dFast = THREE.MathUtils.clamp((dAir - 36.0) / 52.0, 0, 1);
          const dCamMb = THREE.MathUtils.clamp((camAngSpd - 0.65) / 4.2, 0, 1) * 0.08;
          targetMb = (this.isLaserFiring || zAct) ? 0.0 : Math.min(0.68, Math.max(dCamMb, dFast * 0.18 + dDiv * 0.24 + dSup * 0.34));
        } else {
          // Só ativa Motion Blur GPU em giros MUITO rápidos, sprint máximo ou hipervelocidade (evita engasgo ao virar câmera/correr normal!)
          const camMb = THREE.MathUtils.clamp((camAngSpd - 3.2) / 5.0, 0, 1) * 0.28;
          const runMb = !this.isFlying ? THREE.MathUtils.clamp((Math.hypot(this.vel.x, this.vel.z) - 9.6) / 6.0, 0, 1) * 0.45 : 0;
          const flyMb = this.isFlying ? THREE.MathUtils.clamp((this.vel.length() - 28.0) / 42.0, 0, 1) * 0.62 + (this.super2Blend || 0) * 0.25 : 0;
          targetMb = (this.isLaserFiring || zAct || (this.heatAura && this.heatAura.lowPerfMode)) ? 0.0 : Math.min(0.85, Math.max(camMb, runMb, flyMb));
        }
        this.motionBlurSmooth = THREE.MathUtils.lerp(this.motionBlurSmooth || 0, targetMb, 1 - Math.exp(-7.5 * dt));
        this.heatAura.setSpaceAndSupersonic(effSpB, this.super2Blend || 0, stI, this.motionBlurSmooth, this.cloudPassBlend || 0, effWetLens, jupInt);
        if (this.heatAura.setLensDust) {
          this.heatAura.setLensDust((this.lensDust || 0) * (1.0 - zSpB), tornI);
        }
      }
      // Desfoque de fundo (Depth-of-Field) DESATIVADO durante o Laser e quando a câmera se aproxima!
      if (this.heatAura && this.heatAura.setCloseDepthOfField) {
        this.closeDofSmooth = 0;
        this.heatAura.setCloseDepthOfField(4.5, 0.0);
      }
      if (this.desertWorld) {
        if (this.desertWorld.setSpaceFade) this.desertWorld.setSpaceFade(effSpB);
        if (surfaceVisible && this.desertWorld.update) this.desertWorld.update(dt, elapsed, this.pos, stI, this.getRockDestructCallbacks());
      }
      if (this.ioVolcano) {
        const volcEffSpace = this.inDeepSpace ? 1.0 : effSpB;
        if (this.ioVolcano.setSpaceFade) this.ioVolcano.setSpaceFade(volcEffSpace);
        if (this.ioVolcano.group) this.ioVolcano.group.visible = !this.inDeepSpace && effSpB < 0.48 && !hideHeroForZoom;
        if (volcEffSpace < 0.48 && altAboveG < 380.0 && !hideHeroForZoom && this.ioVolcano.update) {
          const onHorse = Boolean(this.horseSystem && this.horseSystem.isMounted && this.horseSystem.pos);
          const waterPos = onHorse ? this.horseSystem.pos : this.pos;
          const waterVel = onHorse ? this.horseSystem.vel : this.vel;
          this.ioVolcano.update(dt, elapsed, waterPos, waterVel);
        }
      }
      if (this.skyDome) {
        this.skyDome.position.copy(this.camera.position);
        this.skyDome.visible = jupInt < 0.92;
      }
      if (this.giantPlanetGroup) {
        this.giantPlanetGroup.position.copy(this.camera.position);
        if (this.spaceStars) this.spaceStars.visible = jupInt < 0.85;
        const orbitT = THREE.MathUtils.smoothstep(spB, 0.08, 0.92);
        const zoomHideOld = 1.0 - THREE.MathUtils.smoothstep(zSpB, 0.04, 0.30);
        const jupVis = (1.0 - THREE.MathUtils.smoothstep(jupInt, 0.35, 0.90)) * zoomHideOld;
        const camP = this.camera.position;

        // Distância real do jogador à superfície dos 2 planetas (para detalhe progressivo & ordenação 360°!)
        const distCamJup = this.jupSpaceCenter ? camP.distanceTo(this.jupSpaceCenter) : 14000;
        const distCamHome = this.homeSpaceCenter ? camP.distanceTo(this.homeSpaceCenter) : 4500;
        const altJup = distCamJup - (this.jupSpaceRad || 6600);
        const jupProx = orbitT * (1.0 - THREE.MathUtils.smoothstep(altJup, 350, 9500));

        if (this.planetUniforms) {
          this.planetUniforms.uTimeP.value = elapsed;
          this.planetUniforms.uSpaceBlend.value = spB;
          if (this.planetUniforms.uJupProximity) this.planetUniforms.uJupProximity.value = jupProx;
          if (this.planetUniforms.uJupVis) this.planetUniforms.uJupVis.value = jupVis;
        }
        // JÚPITER COLOSSAL EM POSIÇÃO 3D REAL NO ESPAÇO: pode se aproximar, mergulhar nele, afastar MUITO ou dar a volta 360°!
        if (this.giantPlanetMesh && this.surfacePlanetDir && this.jupSpaceCenter) {
          // Júpiter girando devagar e majestoso (com o Olho do Tornado inicialmente voltado para o nosso planeta!)
          this.giantPlanetMesh.rotation.y += dt * 0.00035;
          this.giantPlanetMesh.visible = jupVis > 0.01;
          const surfPos = (this._tmpPlanetDir || (this._tmpPlanetDir = new THREE.Vector3()))
            .copy(this.surfacePlanetDir).multiplyScalar(this.planetDist || 13200);
          const spaceRel = (this._tmpJupRel || (this._tmpJupRel = new THREE.Vector3()))
            .subVectors(this.jupSpaceCenter, camP);
          this.giantPlanetMesh.position.lerpVectors(surfPos, spaceRel, orbitT);
          this.giantPlanetMesh.scale.setScalar(1.0);
          if (this.giantPlanetHalo) {
            this.giantPlanetHalo.visible = jupVis > 0.05;
            this.giantPlanetHalo.position.copy(this.giantPlanetMesh.position);
            this.giantPlanetHalo.scale.setScalar(1.0);
          }
        }
        // LUA IO 4K EM POSIÇÃO 3D REAL NO ESPAÇO: SÓ aparece após a superfície já ter sumido (spB >= 0.58 -> ZERO sobreposição bugada!)
        if (this.homePlanetGroup && this.homePlanetUniforms && this.homeSpaceCenter) {
          const homeAlpha = THREE.MathUtils.smoothstep(spB, 0.58, 0.82) * jupVis;
          this.homePlanetGroup.visible = homeAlpha > 0.01;
          this.homePlanetUniforms.uHomeAlpha.value = homeAlpha;
          this.homePlanetUniforms.uTimeH.value = elapsed;
          const homeRel = (this._tmpHomeRel || (this._tmpHomeRel = new THREE.Vector3()))
            .subVectors(this.homeSpaceCenter, camP);
          const surfHome = (this._tmpHomeSurf || (this._tmpHomeSurf = new THREE.Vector3()))
            .set(0, -4450, 0);
          this.homePlanetGroup.position.lerpVectors(surfHome, homeRel, orbitT);
          // Rotação planetária contínua visível no espaço (nuvens um pouco mais rápidas para paralaxe atmosférica!)
          if (this.homePlanetMesh) {
            this.homePlanetMesh.rotation.y += dt * 0.032;
            this.homePlanetMesh.rotation.z += dt * 0.008;
          }
          if (this.homePlanetClouds) {
            this.homePlanetClouds.rotation.y += dt * 0.048;
            this.homePlanetClouds.rotation.z += dt * 0.012;
          }
        }
        // Ordenação de profundidade 360° real: quem estiver mais perto da câmera sempre aparece na frente do planeta mais distante!
        if (this.giantPlanetMesh && this.homePlanetMesh && orbitT > 0.4) {
          const jupNearer = distCamJup < distCamHome;
          this.giantPlanetMesh.renderOrder = jupNearer ? -12 : -15;
          if (this.giantPlanetHalo) this.giantPlanetHalo.renderOrder = jupNearer ? -13 : -16;
          this.homePlanetMesh.renderOrder = jupNearer ? -15 : -12;
          if (this.homePlanetClouds) this.homePlanetClouds.renderOrder = jupNearer ? -14 : -11;
        }
        if (this.planetClouds) {
          const pcVis = 1.0 - THREE.MathUtils.smoothstep(effSpB, 0.06, 0.42);
          for (let i = 0; i < this.planetClouds.length; i++) {
            const pc = this.planetClouds[i];
            pc.sp.visible = pcVis > 0.02;
            pc.sp.position.x += pc.spd * pc.dir * dt;
            if (pc.sp.position.x > 3000) pc.sp.position.x -= 6000; else if (pc.sp.position.x < -3000) pc.sp.position.x += 6000;
          }
        }
      }
      // Estrelas / Poeira Estelar 3D de Paralaxe no Espaço Infinito (ocultas dentro da tempestade de Júpiter!)
      if (this.spaceParallaxStars) {
        const pVis = spB > 0.06 && jupInt < 0.65;
        this.spaceParallaxStars.visible = pVis;
        if (pVis) {
          this.spaceParallaxStars.material.opacity = THREE.MathUtils.smoothstep(spB, 0.06, 0.55) * (1.0 - jupInt) * 0.92;
          const pAttr = this.spaceParallaxStars.geometry.attributes.position;
          const arr = pAttr.array;
          const px = this.pos.x, py = this.pos.y, pz = this.pos.z;
          for (let i = 0; i < pAttr.count; i++) {
            const k = i * 3;
            let sx = arr[k], sy = arr[k + 1], sz = arr[k + 2];
            if (sx - px > 160) sx -= 320; else if (sx - px < -160) sx += 320;
            if (sy - py > 160) sy -= 320; else if (sy - py < -160) sy += 320;
            if (sz - pz > 160) sz -= 320; else if (sz - pz < -160) sz += 320;
            arr[k] = sx; arr[k + 1] = sy; arr[k + 2] = sz;
          }
          pAttr.needsUpdate = true;
        }
      }
      // Nuvens de Subida Cinematográficas (bem acima das rochas grandes: 1120m..1880m!)
      if (this.ascentClouds) {
        const showAsc = !zAct && this.pos.y > 920 && this.pos.y < 2150;
        const cx = this.pos.x, cy = this.pos.y, cz = this.pos.z;
        const envOp = THREE.MathUtils.smoothstep(cy, 960, 1220) * (1.0 - THREE.MathUtils.smoothstep(cy, 1680, 2060));
        for (let i = 0; i < this.ascentClouds.length; i++) {
          const ac = this.ascentClouds[i];
          ac.sp.visible = showAsc && envOp > 0.01;
          if (!ac.sp.visible) continue;
          const p = ac.sp.position;
          p.x += ac.spdX * dt;
          p.z += ac.spdZ * dt;
          if (p.x - cx > 210) p.x -= 420; else if (p.x - cx < -210) p.x += 420;
          if (p.z - cz > 210) p.z -= 420; else if (p.z - cz < -210) p.z += 420;
          const dy = Math.abs(p.y - cy);
          const nearT = 1.0 - THREE.MathUtils.smoothstep(dy, 16, 220);
          const sc = 1.0 + nearT * 0.55;
          ac.sp.scale.set(ac.baseW * sc, ac.baseH * sc, 1);
          ac.sp.material.opacity = ac.baseOp * envOp * (0.28 + 0.72 * nearT);
        }
      }
      if (this.skyClouds) {
        const cx = this.pos.x;
        const cz = this.pos.z;
        const scVis = effSpB < 0.35 && !zAct;
        for (let i = 0; i < this.skyClouds.length; i++) {
          const c = this.skyClouds[i];
          c.sp.visible = scVis;
          const p = c.sp.position;
          p.x += c.spd * dt;
          p.z += c.spd * 0.36 * dt;
          if (p.x - cx > 3800) p.x -= 7600; else if (p.x - cx < -3800) p.x += 7600;
          if (p.z - cz > 3800) p.z -= 7600; else if (p.z - cz < -3800) p.z += 7600;
        }
      }

      if (this.shockRing && this.shockRing.visible) {
        this.shockAge += dt;
        const t = this.shockAge / 0.55;
        if (t >= 1) this.shockRing.visible = false;
        else {
          const sc = 1 + t * 9.5;
          this.shockRing.scale.set(sc, sc, sc);
          this.shockRing.material.opacity = (1 - t) * 0.85;
        }
      }

      // Atualiza visual da Seta Tática Central (oculta durante Cutscene de Zoom no Planeta ou Cutscene do Boss!)
      if (this.tacticalReticle && this.tacticalSvg) {
        const hideReticle = Boolean((this.solarZoom && this.solarZoom.active) || (this.krazothBoss && this.krazothBoss.cutsceneActive));
        this.tacticalReticle.style.opacity = hideReticle ? '0' : '';
        const isFast = this.isFlying && (this.vel.length() > 24 || this.activeAnimName === 'Flight_Fast' || this.activeAnimName === 'Flight_CurveL' || this.activeAnimName === 'Flight_CurveR');
        this.tacticalReticle.classList.toggle('laser-mode', this.isLaserFiring);
        this.tacticalReticle.classList.toggle('flight-mode', !this.isLaserFiring && this.isFlying && !isFast);
        this.tacticalReticle.classList.toggle('flight-fast', !this.isLaserFiring && isFast);
        const tiltDeg = (this.flightCurve * 26).toFixed(1);
        const scale = this.isLaserFiring ? 1.18 : (isFast ? 1.12 : 1.0);
        this.tacticalSvg.style.transform = `rotate(${tiltDeg}deg) scale(${scale})`;
      }

      if (this.hudSpeed) this.hudSpeed.textContent = String(Math.round(this.vel.length() * 3.6));
      if (this.hudAlt) this.hudAlt.textContent = Math.max(0, this.pos.y - getGroundHeight(this.pos.x, this.pos.z, this.pos.y)).toFixed(1);

      this.fpsAccum += dt;
      this.fpsFrames++;
      if (this.fpsAccum >= 0.25) {
        if (this.hudFps) this.hudFps.textContent = String(Math.round(this.fpsFrames / this.fpsAccum));
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }
    }

    // =========================================================================
    // TRANSFORMAÇÃO ORGÂNICA REALISTA EM PRETO-OBSIDIANA & VERMELHO-SANGUE + VAPOR SUAVE NO HUMANO (v57)
    // =========================================================================
    initBloodMorphFX() {
      this.bloodSwirlGroup = new THREE.Group();
      this.bloodSwirlGroup.name = 'BloodSuitEquipSwirl';
      this.bloodSwirlGroup.visible = false;
      this.scene.add(this.bloodSwirlGroup);

      this.bloodFxUniforms = {
        uBTime: { value: 0.0 },
        uBProg: { value: 0.0 },
        uBSunDir: { value: DESERT_SUN_DIR.clone() },
      };

      // Shader orgânico simbiótico molhado: PRETO-OBSIDIANA viscoso com VEIOS VERMELHO-SANGUE ESCURO fluindo e brilho úmido real!
      this.bloodTendrilMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: this.bloodFxUniforms,
        vertexShader: [
          'uniform float uBTime;',
          'uniform float uBProg;',
          'attribute float aPhase;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'varying float vPhase;',
          'void main() {',
          '  vUv = uv;',
          '  vPhase = aPhase;',
          '  vec3 p = position;',
          '  // Pulsação orgânica viva ao longo de cada filamento simbiótico!',
          '  float pulse = sin(uv.x * 18.0 - uBTime * 9.5 + aPhase) * 0.5 + 0.5;',
          '  float taper = sin(clamp(uv.x, 0.0, 1.0) * 3.14159265);',
          '  p += normal * (pulse * 0.011 * taper * (0.5 + uBProg));',
          '  vec4 wp = modelMatrix * vec4(p, 1.0);',
          '  vWPos = wp.xyz;',
          '  vWNorm = normalize(mat3(modelMatrix) * normal);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uBTime;',
          'uniform float uBProg;',
          'uniform vec3 uBSunDir;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'varying float vPhase;',
          'float bh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float bn(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(bh(i),bh(i+vec2(1,0)),u.x),mix(bh(i+vec2(0,1)),bh(i+vec2(1,1)),u.x),u.y); }',
          'void main() {',
          '  float tipFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.84, vUv.x);',
          '  float flow1 = bn(vec2(vUv.x * 11.0 - uBTime * 3.6 + vPhase, vUv.y * 4.5));',
          '  float flow2 = bn(vec2(vUv.x * 24.0 - uBTime * 5.2, vUv.y * 9.0 + flow1 * 2.2));',
          '  float vein = smoothstep(0.44, 0.80, flow1 * 0.58 + flow2 * 0.42);',
          '  vec3 nW = normalize(vWNorm);',
          '  vec3 vD = normalize(cameraPosition - vWPos);',
          '  vec3 hD = normalize(vD + normalize(uBSunDir));',
          '  float ndl = clamp(dot(nW, normalize(uBSunDir)) * 0.5 + 0.5, 0.0, 1.0);',
          '  float fres = pow(max(1.0 - abs(dot(nW, vD)), 0.0001), 2.6);',
          '  float spec = pow(max(dot(nW, hD), 0.0001), 48.0);',
          '  // Preto viscoso profundo + veios carmesim-sangue escuro orgânicos (NUNCA rosa nem plástico claro!)',
          '  vec3 blackInk = vec3(0.015, 0.004, 0.006);',
          '  vec3 darkBlood = vec3(0.38, 0.012, 0.016);',
          '  vec3 rimCrimson = vec3(0.68, 0.028, 0.032);',
          '  vec3 col = mix(blackInk, darkBlood, vein * 0.85) * (0.45 + 0.72 * ndl);',
          '  col += rimCrimson * fres * (0.45 + 0.55 * vein);',
          '  col += vec3(0.95, 0.42, 0.38) * spec * (0.55 + 0.45 * vein);',
          '  float alpha = tipFade * clamp(uBProg * 1.45, 0.0, 0.96);',
          '  if (alpha < 0.02) discard;',
          '  gl_FragColor = vec4(col, alpha);',
          '}',
        ].join('\n'),
      });

      // Helper: gera filamento orgânico AFILADO (nasce fino como fio, engrossa irregularmente e termina em ponta fina!)
      const makeTaperedTendrilGeo = (curve, segsU, segsR, maxRad, phaseVal) => {
        const frames = curve.computeFrenetFrames(segsU, false);
        const pos = [], norm = [], uvs = [], phases = [], idx = [];
        const P = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), tmp = new THREE.Vector3();
        for (let i = 0; i <= segsU; i++) {
          const u = i / segsU;
          curve.getPointAt(u, P);
          N.copy(frames.normals[i]);
          B.copy(frames.binormals[i]);
          const env = Math.pow(Math.sin(u * Math.PI), 0.72);
          const bulb = 0.72 + 0.38 * Math.sin(u * 14.0 + phaseVal) + 0.18 * Math.cos(u * 27.0 - phaseVal * 1.7);
          const rad = Math.max(0.0018, maxRad * env * bulb);
          for (let j = 0; j <= segsR; j++) {
            const v = j / segsR;
            const a = v * Math.PI * 2;
            const pinch = 0.84 + 0.22 * Math.sin(a * 3.0 + u * 10.0 + phaseVal);
            tmp.set(0, 0, 0).addScaledVector(N, Math.cos(a)).addScaledVector(B, Math.sin(a));
            pos.push(P.x + tmp.x * rad * pinch, P.y + tmp.y * rad * pinch, P.z + tmp.z * rad * pinch);
            norm.push(tmp.x, tmp.y, tmp.z);
            uvs.push(u, v);
            phases.push(phaseVal);
          }
        }
        const stride = segsR + 1;
        for (let i = 0; i < segsU; i++) {
          for (let j = 0; j < segsR; j++) {
            const a = i * stride + j, b = a + stride, c = b + 1, d = a + 1;
            idx.push(a, b, d, b, c, d);
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
        g.setIndex(idx);
        g.computeVertexNormals();
        return g;
      };

      // 26 Filamentos orgânicos sinuosos e finos grudando no contorno do corpo (preto + sangue escuro!)
      this.bloodTendrils = [];
      for (let i = 0; i < 26; i++) {
        const pts = [];
        const turns = 1.15 + (i % 4) * 0.42;
        const baseA = (i / 26) * Math.PI * 2;
        const dirSign = i % 2 === 0 ? 1 : -1;
        const rBase = 0.20 + (i % 5) * 0.062;
        const h0 = 0.04 + (i % 5) * 0.09;
        const h1 = 1.52 + (i % 4) * 0.13;
        for (let s = 0; s <= 20; s++) {
          const t = s / 20;
          const wiggle = Math.sin(t * 9.0 + i * 1.7) * 0.22;
          const a = baseA + t * turns * Math.PI * 2 * dirSign + wiggle;
          const bodyEnv = 0.56 + 0.44 * Math.sin(t * Math.PI) + 0.26 * Math.exp(-Math.pow((t - 0.74) * 5.2, 2));
          const rad = rBase * bodyEnv * (0.82 + 0.28 * Math.cos(t * 11.0 + i));
          pts.push(new THREE.Vector3(Math.cos(a) * rad, THREE.MathUtils.lerp(h0, h1, t), Math.sin(a) * rad));
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        const maxR = i % 3 === 0 ? 0.024 : 0.015;
        const geo = makeTaperedTendrilGeo(curve, 32, 6, maxR, i * 1.13);
        const mesh = new THREE.Mesh(geo, this.bloodTendrilMat);
        this.bloodSwirlGroup.add(mesh);
        this.bloodTendrils.push({
          mesh,
          spinSpd: dirSign * (2.9 + (i % 5) * 0.85),
          phase: i * 0.72,
        });
      }

      // Véu/Casulo orgânico líquido em espiral (preto-obsidiana + veias carmesim envolvendo a silhueta!)
      const cocoonGeo = new THREE.CylinderGeometry(0.32, 0.34, 1.82, 24, 20, true);
      cocoonGeo.translate(0, 0.94, 0);
      const cp = cocoonGeo.attributes.position;
      for (let i = 0; i < cp.count; i++) {
        const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i);
        const t = y / 1.82;
        const waist = 0.78 + 0.34 * Math.exp(-Math.pow((t - 0.72) * 4.5, 2)) - 0.14 * Math.exp(-Math.pow((t - 0.48) * 5.5, 2));
        cp.setXYZ(i, x * waist, y, z * waist);
      }
      cocoonGeo.computeVertexNormals();
      this.bloodCocoonMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: this.bloodFxUniforms,
        vertexShader: [
          'uniform float uBTime;',
          'uniform float uBProg;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'void main() {',
          '  vUv = uv;',
          '  vec3 p = position;',
          '  float sw = sin(uv.y * 12.0 - uBTime * 6.5 + uv.x * 12.566) * 0.045 * uBProg;',
          '  p += normal * sw;',
          '  vec4 wp = modelMatrix * vec4(p, 1.0);',
          '  vWPos = wp.xyz;',
          '  vWNorm = normalize(mat3(modelMatrix) * normal);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uBTime;',
          'uniform float uBProg;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'float ch(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float cn(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(ch(i),ch(i+vec2(1,0)),u.x),mix(ch(i+vec2(0,1)),ch(i+vec2(1,1)),u.x),u.y); }',
          'void main() {',
          '  vec2 swUv = vec2(vUv.x * 6.0 + vUv.y * 2.8 - uBTime * 1.4, vUv.y * 5.5 - uBTime * 1.8);',
          '  float n1 = cn(swUv);',
          '  float n2 = cn(swUv * 2.3 + vec2(n1 * 2.0, -n1 * 1.6));',
          '  float f = n1 * 0.56 + n2 * 0.44;',
          '  float vMask = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.84, vUv.y);',
          '  float cut = smoothstep(0.68 - uBProg * 0.52, 0.86 - uBProg * 0.35, f);',
          '  float alpha = cut * vMask * uBProg * 0.86;',
          '  if (alpha < 0.02) discard;',
          '  vec3 nW = normalize(vWNorm);',
          '  vec3 vD = normalize(cameraPosition - vWPos);',
          '  float fres = pow(max(1.0 - abs(dot(nW, vD)), 0.0001), 2.2);',
          '  vec3 col = mix(vec3(0.015, 0.002, 0.004), vec3(0.46, 0.014, 0.018), smoothstep(0.42, 0.82, n2));',
          '  col += vec3(0.65, 0.03, 0.035) * fres * 0.65;',
          '  gl_FragColor = vec4(col, alpha);',
          '}',
        ].join('\n'),
      });
      this.bloodCocoonMesh = new THREE.Mesh(cocoonGeo, this.bloodCocoonMat);
      this.bloodSwirlGroup.add(this.bloodCocoonMesh);

      // Textura circular suave para gotículas orgânicas (ZERO quadradinho rosa!)
      const dropC = document.createElement('canvas');
      dropC.width = 64; dropC.height = 64;
      const dCtx = dropC.getContext('2d');
      const dGrad = dCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
      dGrad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
      dGrad.addColorStop(0.45, 'rgba(255,255,255,0.85)');
      dGrad.addColorStop(0.80, 'rgba(220,220,220,0.22)');
      dGrad.addColorStop(1.0, 'rgba(0,0,0,0.0)');
      dCtx.fillStyle = dGrad;
      dCtx.fillRect(0, 0, 64, 64);
      const bloodDropTex = new THREE.CanvasTexture(dropC);

      // 180 Gotículas/névoa orgânica REDONDAS em mistura de PRETO OBSIDIANA + VERMELHO-SANGUE ESCURO!
      const nDrop = 180;
      const dPos = new Float32Array(nDrop * 3);
      const dCol = new Float32Array(nDrop * 3);
      this.bloodDropMeta = [];
      for (let i = 0; i < nDrop; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 0.24 + Math.random() * 0.72;
        const y = Math.random() * 1.92;
        dPos[i * 3] = Math.cos(a) * r;
        dPos[i * 3 + 1] = y;
        dPos[i * 3 + 2] = Math.sin(a) * r;
        const isBlack = (i % 5) < 2;
        dCol[i * 3]     = isBlack ? 0.04 : (0.42 + Math.random() * 0.26);
        dCol[i * 3 + 1] = isBlack ? 0.01 : 0.015;
        dCol[i * 3 + 2] = isBlack ? 0.015 : 0.022;
        this.bloodDropMeta.push({ a, r, y, spd: (2.6 + Math.random() * 4.2) * (i % 2 === 0 ? 1 : -1), vy: 0.42 + Math.random() * 1.05 });
      }
      const dGeo = new THREE.BufferGeometry();
      dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
      dGeo.setAttribute('color', new THREE.BufferAttribute(dCol, 3));
      this.bloodDropMat = new THREE.PointsMaterial({
        map: bloodDropTex,
        vertexColors: true,
        size: 0.16,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.90,
        alphaTest: 0.02,
        depthWrite: false,
      });
      this.bloodDrops = new THREE.Points(dGeo, this.bloodDropMat);
      this.bloodDrops.visible = false; // Removido: sem bolinhas girando infantis na transformação!
      this.bloodSwirlGroup.add(this.bloodDrops);

      this.bloodMorphLight = new THREE.PointLight(0x9b0a18, 0.0, 11.0, 2.0);
      this.bloodMorphLight.position.set(0, 1.1, 0);
      this.scene.add(this.bloodMorphLight);

      // =========================================================================
      // TRANSFORMAÇÃO ÉPICA DO GUERREIRO SOMBRIO v85 (4 CENAS FIÉIS À IMAGEM!):
      // 1) 44 Fragmentos Metálicos Negros emergindo do solo e acoplando no corpo
      // 2) 6 Arcos de Raios Vermelhos 3D cercando o corpo inteiro
      // 3) Grande Anel Eclipse / Explosão Circular Vermelha expandindo atrás das costas
      // 4) 140 Faíscas Vermelhas ascendentes desde a Cena 1
      // =========================================================================
      this.morphArmorShards = [];
      const shardGeo = new THREE.OctahedronGeometry(0.11, 0);
      shardGeo.scale(1.45, 0.42, 0.95);
      const shardMat = new THREE.MeshStandardMaterial({
        color: 0x0b0a0e,
        emissive: 0x8a0812,
        emissiveIntensity: 0.75,
        roughness: 0.26,
        metalness: 0.88,
      });
      this.morphShardMat = shardMat;
      this.morphShardGroup = new THREE.Group();
      this.morphShardGroup.visible = false;
      this.bloodSwirlGroup.add(this.morphShardGroup);
      // Pontos-alvo no corpo (braços, peito, ombros, pernas, capuz)
      const bodySlots = [
        [0, 1.32, 0.16], [0, 1.25, -0.16], [0.34, 1.46, 0.04], [-0.34, 1.46, 0.04],
        [0.42, 1.05, 0.06], [-0.42, 1.05, 0.06], [0.18, 0.65, 0.08], [-0.18, 0.65, 0.08],
        [0.16, 0.25, 0.06], [-0.16, 0.25, 0.06], [0, 1.68, 0.0],
      ];
      for (let i = 0; i < 44; i++) {
        const m = new THREE.Mesh(shardGeo, shardMat);
        const a = (i / 44) * Math.PI * 2 + (i % 3) * 0.4;
        const startR = 1.65 + (i % 7) * 0.42;
        const slot = bodySlots[i % bodySlots.length];
        const sc = 0.55 + (i % 5) * 0.26;
        m.scale.set(sc, sc * (0.7 + (i % 3) * 0.25), sc);
        this.morphShardGroup.add(m);
        this.morphArmorShards.push({
          mesh: m,
          a,
          startR,
          target: new THREE.Vector3(slot[0], slot[1], slot[2]),
          spin: new THREE.Vector3(2.8 + (i % 4), 3.4 + (i % 3), 2.2 + (i % 5)),
          orbitSpd: (i % 2 === 0 ? 1 : -1) * (2.6 + (i % 5) * 0.65),
          delay: (i % 8) * 0.032,
        });
      }

      // 6 Arcos de Raios Vermelhos 3D cintilando ao redor do corpo na Cena 3
      this.morphRedBolts = [];
      this.morphBoltGroup = new THREE.Group();
      this.morphBoltGroup.visible = false;
      this.bloodSwirlGroup.add(this.morphBoltGroup);
      this.morphBoltMat = new THREE.LineBasicMaterial({
        color: 0xff2233,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      for (let b = 0; b < 6; b++) {
        const segs = 14;
        const arr = new Float32Array(segs * 3);
        const bg = new THREE.BufferGeometry();
        bg.setAttribute('position', new THREE.BufferAttribute(arr, 3));
        const ln = new THREE.Line(bg, this.morphBoltMat);
        this.morphBoltGroup.add(ln);
        this.morphRedBolts.push({ line: ln, segs, phase: b * 1.15, ang: (b / 6) * Math.PI * 2 });
      }

      // Grande Anel Eclipse / Explosão Circular Vermelha expandindo atrás das costas (Cena 4 — igual à 4ª coluna da referência!)
      this.morphEclipseUniforms = {
        uETime: { value: 0 },
        uEProg: { value: 0 },
      };
      const eclipseGeo = new THREE.PlaneGeometry(8.6, 8.6, 1, 1);
      const eclipseMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        fog: false,
        uniforms: this.morphEclipseUniforms,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: [
          'uniform float uETime;',
          'uniform float uEProg;',
          'varying vec2 vUv;',
          'float eh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float en(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(eh(i),eh(i+vec2(1,0)),u.x),mix(eh(i+vec2(0,1)),eh(i+vec2(1,1)),u.x),u.y); }',
          'void main() {',
          '  if (uEProg < 0.01) discard;',
          '  vec2 c = (vUv - 0.5) * 2.0;',
          '  float r = length(c);',
          '  if (r > 1.0) discard;',
          '  float ang = atan(c.y, c.x);',
          '  float n1 = en(vec2(ang * 4.5 + uETime * 0.9, r * 5.0 - uETime * 1.4));',
          '  float n2 = en(vec2(ang * 9.0 - uETime * 1.3, r * 9.5 + n1 * 2.0));',
          '  // Grande anel eclipse carmesim afiado + explosão circular expandindo!',
          '  float ringR = mix(0.24, 0.72, smoothstep(0.0, 0.72, uEProg));',
          '  float ringLine = exp(-pow((r - ringR + (n1 - 0.5) * 0.045) * 22.0, 2.0));',
          '  float corona = exp(-pow((r - ringR) * 5.2, 2.0)) * (0.55 + 0.45 * n2);',
          '  float burstR = mix(0.05, 0.96, uEProg);',
          '  float shockRing = exp(-pow((r - burstR) * 14.0, 2.0)) * (1.0 - uEProg * 0.65);',
          '  float innerCloud = smoothstep(ringR, 0.08, r) * (0.22 + 0.52 * n2) * 0.42;',
          '  float fadeOut = smoothstep(0.0, 0.16, uEProg) * (1.0 - smoothstep(0.72, 1.0, uEProg));',
          '  vec3 deepRed = vec3(0.78, 0.03, 0.035);',
          '  vec3 hotCore = vec3(2.20, 0.32, 0.18);',
          '  vec3 col = deepRed * (corona * 0.95 + innerCloud + shockRing * 0.85) + hotCore * (ringLine * 1.55 + shockRing * 0.65);',
          '  float alpha = clamp((ringLine + corona * 0.68 + shockRing * 0.65 + innerCloud) * fadeOut, 0.0, 1.0);',
          '  gl_FragColor = vec4(col * alpha, alpha);',
          '}',
        ].join('\n'),
      });
      this.morphEclipseMesh = new THREE.Mesh(eclipseGeo, eclipseMat);
      this.morphEclipseMesh.visible = false;
      this.morphEclipseMesh.renderOrder = 6;
      this.scene.add(this.morphEclipseMesh);

      // 140 Faíscas Vermelhas Flutuantes (Cena 1 -> Clímax!)
      const nSpkM = 140;
      const smPos = new Float32Array(nSpkM * 3);
      const smCol = new Float32Array(nSpkM * 3);
      this.morphSparkMeta = [];
      for (let i = 0; i < nSpkM; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 0.35 + Math.random() * 2.4;
        const y = Math.random() * 2.8;
        smPos[i * 3] = Math.cos(a) * r; smPos[i * 3 + 1] = y; smPos[i * 3 + 2] = Math.sin(a) * r;
        smCol[i * 3] = 1.0; smCol[i * 3 + 1] = 0.14 + Math.random() * 0.25; smCol[i * 3 + 2] = 0.08;
        this.morphSparkMeta.push({ a, r, y, vy: 0.75 + Math.random() * 1.9, spd: (i % 2 === 0 ? 1 : -1) * (1.2 + Math.random() * 2.4) });
      }
      const smGeo = new THREE.BufferGeometry();
      smGeo.setAttribute('position', new THREE.BufferAttribute(smPos, 3));
      smGeo.setAttribute('color', new THREE.BufferAttribute(smCol, 3));
      this.morphSparkMat = new THREE.PointsMaterial({
        map: bloodDropTex,
        vertexColors: true,
        size: 0.11,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      this.morphSparkPoints = new THREE.Points(smGeo, this.morphSparkMat);
      this.bloodSwirlGroup.add(this.morphSparkPoints);

      // VAPOR SUAVE SAINDO DO CORPO QUANDO SE TRANSFORMA EM HUMANO (hero_original)!
      const stC = document.createElement('canvas');
      stC.width = 128; stC.height = 128;
      const sCtx = stC.getContext('2d');
      const sGrad = sCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
      sGrad.addColorStop(0.0, 'rgba(245,248,255,0.44)');
      sGrad.addColorStop(0.42, 'rgba(232,238,248,0.22)');
      sGrad.addColorStop(0.78, 'rgba(218,224,234,0.06)');
      sGrad.addColorStop(1.0, 'rgba(210,218,228,0.0)');
      sCtx.fillStyle = sGrad;
      sCtx.fillRect(0, 0, 128, 128);
      this.humanSteamTex = new THREE.CanvasTexture(stC);
      this.humanSteamGroup = new THREE.Group();
      this.humanSteamGroup.visible = false;
      this.scene.add(this.humanSteamGroup);
      this.humanSteamSprites = [];
      this.humanSteamTimer = 0;
      for (let i = 0; i < 30; i++) {
        const spMat = new THREE.SpriteMaterial({
          map: this.humanSteamTex,
          color: 0xf4f7fc,
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
          fog: false,
        });
        const sp = new THREE.Sprite(spMat);
        this.humanSteamGroup.add(sp);
        this.humanSteamSprites.push({
          sp,
          age: (i / 30) * 1.9,
          life: 1.45 + (i % 5) * 0.24,
          ox: (Math.random() - 0.5) * 0.46,
          oy: 0.85 + Math.random() * 0.68,
          oz: (Math.random() - 0.5) * 0.28,
          vx: (Math.random() - 0.5) * 0.16,
          vy: 0.42 + Math.random() * 0.34,
          vz: (Math.random() - 0.5) * 0.16,
          baseS: 0.26 + Math.random() * 0.24,
          endS: 0.88 + Math.random() * 0.55,
          spin: (Math.random() - 0.5) * 0.55,
        });
      }

      // VAPOR QUENTE SAINDO DA BOCA DO GUERREIRO FERIDO (sincronizado com a respiração pesada / expressão de raiva!)
      this.mouthSteamGroup = new THREE.Group();
      this.mouthSteamGroup.name = 'ScarredMouthSteam';
      this.mouthSteamGroup.visible = false;
      this.scene.add(this.mouthSteamGroup);
      this.mouthSteamSprites = [];
      this._mouthWorldPos = new THREE.Vector3();
      this._mouthWorldTip = new THREE.Vector3();
      this._mouthFwdDir = new THREE.Vector3(0, 0, 1);
      this._mouthRightDir = new THREE.Vector3(1, 0, 0);
      this._mouthSpawnAcc = 0;
      this._mouthNextIdx = 0;
      for (let i = 0; i < 24; i++) {
        const msMat = new THREE.SpriteMaterial({
          map: this.humanSteamTex,
          color: 0xf6f2ec,
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
          fog: false,
        });
        const sp = new THREE.Sprite(msMat);
        sp.visible = false;
        this.mouthSteamGroup.add(sp);
        this.mouthSteamSprites.push({
          sp,
          active: false,
          age: 0,
          life: 0.95 + (i % 5) * 0.14,
          vel: new THREE.Vector3(),
          baseS: 0.032 + (i % 3) * 0.010,
          endS: 0.22 + (i % 4) * 0.055,
          spin: (i % 2 === 0 ? 1 : -1) * (0.9 + (i % 3) * 0.45),
        });
      }

      // VÓRTICE CINEMATOGRÁFICO DE POEIRA & AREIA GIRANDO EM TORNO DO PERSONAGEM NA TRANSFORMAÇÃO (v65)
      const sdC = document.createElement('canvas');
      sdC.width = 128; sdC.height = 128;
      const sdCtx = sdC.getContext('2d');
      const sdGrad = sdCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
      sdGrad.addColorStop(0.0, 'rgba(222,168,108,0.68)');
      sdGrad.addColorStop(0.38, 'rgba(196,136,78,0.42)');
      sdGrad.addColorStop(0.74, 'rgba(154,96,52,0.14)');
      sdGrad.addColorStop(1.0, 'rgba(120,72,38,0.0)');
      sdCtx.fillStyle = sdGrad;
      sdCtx.fillRect(0, 0, 128, 128);
      this.morphSandTex = new THREE.CanvasTexture(sdC);

      this.morphSandGroup = new THREE.Group();
      this.morphSandGroup.name = 'CinematicMorphSandVortex';
      this.morphSandGroup.visible = false;
      this.scene.add(this.morphSandGroup);

      // 260 partículas/grãos de areia dourada & poeira girando em redemoinho crescente
      const nSand = 260;
      const msPos = new Float32Array(nSand * 3);
      const msCol = new Float32Array(nSand * 3);
      this.morphSandMeta = [];
      for (let i = 0; i < nSand; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 0.85 + Math.pow(Math.random(), 0.72) * 5.8;
        const y = Math.random() * 4.2;
        msPos[i * 3] = Math.cos(a) * r;
        msPos[i * 3 + 1] = y;
        msPos[i * 3 + 2] = Math.sin(a) * r;
        const shade = 0.72 + Math.random() * 0.28;
        msCol[i * 3]     = 0.86 * shade;
        msCol[i * 3 + 1] = 0.62 * shade;
        msCol[i * 3 + 2] = 0.36 * shade;
        this.morphSandMeta.push({
          a,
          baseR: r,
          y,
          maxY: 2.2 + Math.random() * 3.4,
          spd: 2.4 + (1.0 / (0.35 + r * 0.25)) * 2.6 + Math.random() * 1.4,
          vy: 0.65 + Math.random() * 1.65,
        });
      }
      const msGeo = new THREE.BufferGeometry();
      msGeo.setAttribute('position', new THREE.BufferAttribute(msPos, 3));
      msGeo.setAttribute('color', new THREE.BufferAttribute(msCol, 3));
      this.morphSandPointsMat = new THREE.PointsMaterial({
        map: this.morphSandTex,
        vertexColors: true,
        size: 0.36,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        fog: false,
      });
      this.morphSandPoints = new THREE.Points(msGeo, this.morphSandPointsMat);
      this.morphSandGroup.add(this.morphSandPoints);

      // 20 nuvens/plumas volumosas de poeira & areia girando ao redor da base e do corpo!
      this.morphSandPlumes = [];
      for (let i = 0; i < 20; i++) {
        const spMat = new THREE.SpriteMaterial({
          map: this.morphSandTex,
          color: i % 3 === 0 ? 0xd49b5c : (i % 3 === 1 ? 0xb87b42 : 0xe4b678),
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
          fog: false,
        });
        const sp = new THREE.Sprite(spMat);
        this.morphSandGroup.add(sp);
        const r = 1.05 + (i / 20) * 4.4;
        this.morphSandPlumes.push({
          sp,
          a: (i / 20) * Math.PI * 2,
          baseR: r,
          y: 0.15 + (i % 5) * 0.42,
          spd: 2.6 + (1.0 / (0.5 + r * 0.22)) * 2.4,
          scale: 1.45 + (i % 4) * 0.68,
          spin: (i % 2 === 0 ? 1 : -1) * (1.2 + (i % 3) * 0.45),
        });
      }
    }

    triggerSuitEquipMorph(targetCharId) {
      const isCurrentlyHuman = this.currentCharId === 'hero_original' || this.currentCharId === 'hero_scarred';
      const nextId = targetCharId || (isCurrentlyHuman ? 'hero_trage' : (this.lastHumanCharId || 'hero_scarred'));
      if (nextId === this.currentCharId || (this.suitMorphState && this.suitMorphState.active)) return;

      const ensureTargetReady = (cb) => {
        if (this.charCache.has(nextId)) { cb(); return; }
        const entry = CHARACTER_CATALOG[nextId];
        if (!entry) return;
        if (entry.isWarriorScarred) {
          const loadGltf = (u) => new Promise((res, rej) => this.gltfLoader.load(u, res, undefined, rej));
          Promise.all([loadGltf(`${entry.bodyFile}?v=70`), loadGltf(`${entry.headFile}?v=70`), this.ensureReferenceRig()])
            .then(([bGltf, hGltf, refRig]) => {
              const asm = this.assembleWarriorScarred(bGltf, hGltf, refRig.scene, refRig.clips);
              this.charCache.set(nextId, this.prepareModel(asm.scene, asm.clips, {
                isWarriorOriginal: true,
                isWarriorScarred: true,
                scarredHeadMesh: asm.scarredHeadMesh,
              }));
              cb();
            }).catch(() => this.loadCharacter(nextId));
        } else if (entry.isWarriorOriginal) {
          const loadFbx = (u) => new Promise((res, rej) => this.fbxLoader.load(u, res, undefined, rej));
          Promise.all([loadFbx(`${entry.bodyFile}?v=46`), loadFbx(`${entry.headFile}?v=46`), this.ensureReferenceRig()])
            .then(([bFbx, hFbx, refRig]) => {
              const asm = this.assembleWarriorOriginal(bFbx, hFbx, refRig.scene, refRig.clips);
              this.charCache.set(nextId, this.prepareModel(asm.scene, asm.clips, { isWarriorOriginal: true }));
              cb();
            }).catch(() => this.loadCharacter(nextId));
        } else if (nextId === 'hero_trage' && this.referenceScene && this.referenceClips) {
          // ZERO rede extra: reaproveita referenceScene já carregado no boot!
          const data = this.prepareModel(this.referenceScene, this.referenceClips, { isWarriorOriginal: false });
          this.charCache.set(nextId, data);
          cb();
        } else {
          this.gltfLoader.load(`${entry.file}?v=28`, (gltf) => {
            const data = this.prepareModel(gltf.scene, gltf.animations, { isWarriorOriginal: false });
            this.charCache.set(nextId, data);
            if (nextId === 'hero_trage' && gltf.animations.length > 0) {
              this.referenceScene = gltf.scene;
              this.referenceClips = gltf.animations;
            }
            cb();
          }, undefined, () => this.loadCharacter(nextId));
        }
      };

      ensureTargetReady(() => {
        const isEquippingSuit = (nextId === 'hero_trage');
        if (isEquippingSuit && this._ensureSuitBloodBoneAltar) this._ensureSuitBloodBoneAltar();
        this.suitMorphState = {
          active: true,
          targetCharId: nextId,
          isEquippingSuit,
          elapsed: 0,
          // Nova transformação cinematográfica 100% WebGL 60 FPS (sem DOM blur/filter travando!)
          duration: isEquippingSuit ? 2.35 : 1.25,
          swapped: false,
          scene2Burst: false,
          scene4Burst: false,
          impactDone: false,
          startPitch: this.camPitch,
          startDist: this.camDist,
        };
        if (this.bloodSwirlGroup) this.bloodSwirlGroup.visible = true;
        if (this.morphShardGroup) this.morphShardGroup.visible = false;
        if (this.morphBoltGroup) this.morphBoltGroup.visible = false;
        if (this.morphEclipseMesh) this.morphEclipseMesh.visible = false;
        if (this.morphSandGroup) this.morphSandGroup.visible = false;
        if (this.laserFX && this.laserFX.playTakeoffBoom) this.laserFX.playTakeoffBoom();
        this.triggerPulseShock(0.85, 0.28, this.pos);
        this.shakeTrauma = Math.max(this.shakeTrauma, 0.42);
      });
    }

    initSummonHandGlow() {
      const c = document.createElement('canvas');
      c.width = 64; c.height = 64;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0.0, 'rgba(255, 220, 210, 1.0)');
      g.addColorStop(0.35, 'rgba(220, 24, 34, 0.85)');
      g.addColorStop(0.75, 'rgba(110, 6, 14, 0.25)');
      g.addColorStop(1.0, 'rgba(20, 0, 4, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c);
      this.summonHandSprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }));
      this.summonHandSprite.visible = false;
      this.scene.add(this.summonHandSprite);
      this.summonHandLight = new THREE.PointLight(0xd91024, 0, 7.0, 2.0);
      this.scene.add(this.summonHandLight);
    }

    showActionToast(msg) {
      let el = document.getElementById('hero-action-toast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'hero-action-toast';
        el.style.cssText = 'position:fixed;bottom:78px;left:50%;transform:translateX(-50%);padding:10px 20px;border-radius:10px;background:rgba(18,5,8,0.88);border:1px solid rgba(215,38,48,0.68);color:#ffe8e2;font:600 13px/1.35 system-ui,sans-serif;letter-spacing:0.4px;box-shadow:0 6px 26px rgba(0,0,0,0.6),0 0 18px rgba(185,18,30,0.35);z-index:900;pointer-events:none;transition:opacity 0.28s ease;opacity:0;';
        document.body.appendChild(el);
      }
      el.textContent = msg;
      el.style.opacity = '1';
      if (this._toastTimer) clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => { el.style.opacity = '0'; }, 3200);
    }

    triggerHorsePortalSummon() {
      if (!this.horseSystem) return;
      if (this.inDeepSpace || this.inJupiterInterior) {
        this.showActionToast('Pouse na superfície para abrir o Portal do Cavalo!');
        return;
      }
      // RESTRIÇÃO SOLICITADA: Só invoca o Cavalo pelo Portal quando estiver COM O TRAJE SOMBRIO!
      if (this.currentCharId !== 'hero_trage') {
        this.showActionToast('Vista o Traje Sombrio (tecla K) para invocar o Cavalo pelo Portal!');
        return;
      }
      if (this.horseSystem.isMounted) {
        this.horseSystem.isMounted = false;
      }
      if (this.horseSystem.isActive() && this.horseSystem.pos.distanceTo(this.pos) < 8.0) {
        this.horseSystem.dismissIntoPortal();
        this.showActionToast('Portal Sombrio aberto — recolhendo o Cavalo...');
        return;
      }
      const ok = this.horseSystem.summonFromPortal(this.pos, this.heroYaw);
      if (ok) {
        this.shakeTrauma = Math.max(this.shakeTrauma, 0.35);
        if (this.laserFX && this.laserFX.playTakeoffBoom) this.laserFX.playTakeoffBoom();
        this.showActionToast('Portal Sombrio aberto! Pressione E perto do Cavalo para montar e Shift para galopar.');
      }
    }

    toggleMountHorse() {
      if (!this.horseSystem || !this.horseSystem.isActive()) return;
      if (this.horseSystem.isMounted) {
        this.horseSystem.isMounted = false;
        const sideX = -Math.cos(this.horseSystem.yaw) * 1.45;
        const sideZ =  Math.sin(this.horseSystem.yaw) * 1.45;
        this.pos.set(
          this.horseSystem.pos.x + sideX,
          getGroundHeight(this.horseSystem.pos.x + sideX, this.horseSystem.pos.z + sideZ, this.horseSystem.pos.y),
          this.horseSystem.pos.z + sideZ
        );
        this.vel.set(0, 0, 0);
        this.showActionToast('Você desmontou do Cavalo.');
        return;
      }
      const dist = Math.hypot(this.pos.x - this.horseSystem.pos.x, this.pos.z - this.horseSystem.pos.z);
      if (dist <= 4.8) {
        this.horseSystem.isMounted = true;
        this.isFlying = false;
        this.showActionToast('Montado! WASD para andar • Shift para galopar • E para desmontar.');
      } else {
        this.showActionToast('Aproxime-se do Cavalo para montar (tecla E).');
      }
    }

    toggleMountDragon() {
      if (!this.dragonSystem || !this.dragonSystem.loaded) return;
      if (this.dragonSystem.isMounted) {
        const wasFlying = this.dragonSystem.dismount();
        if (wasFlying) {
          // Salto heróico no ar -> ativa voo livre imediatamente para não cair feio!
          this.isFlying = true;
          this.isGrounded = false;
          this.pos.y += 2.2;
          this.vel.set(Math.sin(this.heroYaw) * 12, 4.0, Math.cos(this.heroYaw) * 12);
          this.showActionToast('Você saltou do Dragão no ar (Voo Livre ativado)!');
        } else {
          const sideX = -Math.cos(this.dragonSystem.yaw) * 6.5;
          const sideZ =  Math.sin(this.dragonSystem.yaw) * 6.5;
          this.pos.set(
            this.dragonSystem.pos.x + sideX,
            getGroundHeight(this.dragonSystem.pos.x + sideX, this.dragonSystem.pos.z + sideZ, this.dragonSystem.pos.y),
            this.dragonSystem.pos.z + sideZ
          );
          this.vel.set(0, 0, 0);
          this.isGrounded = true;
          this.showActionToast('Você desmontou do Dragão.');
        }
        this.updateModeBadge();
        return;
      }
      if (this.dragonSystem.canMount && this.dragonSystem.canMount(this.pos)) {
        if (this.horseSystem && this.horseSystem.isMounted) this.horseSystem.isMounted = false;
        this.dragonSystem.mount();
        this.isFlying = false;
        this.isGrounded = true;
        this.showActionToast('🐉 Montado no Dragão! [Espaço] Voar • WASD/Mouse pilotar • [Shift] Turbo • [Ctrl/C] Mergulhar • [L/RMB] Fogo • [E] Desmontar!');
        this.updateModeBadge();
      } else {
        this.showActionToast('Aproxime-se do Dragão pousado para montar (tecla E).');
      }
    }

    // Pré-carrega o Guerreiro Ferido silenciosamente em background para a transição perto do tornado de Júpiter ser instantânea (0ms)!
    preloadScarredWarriorSilent() {
      if (this.charCache.has('hero_scarred') || this._preloadingScarred) return;
      const entry = CHARACTER_CATALOG.hero_scarred;
      if (!entry) return;
      this._preloadingScarred = true;
      const loadGltf = (u) => new Promise((res, rej) => this.gltfLoader.load(u, res, undefined, rej));
      Promise.all([
        loadGltf(`${entry.bodyFile}?v=70`),
        loadGltf(`${entry.headFile}?v=70`),
        this.ensureReferenceRig(),
      ]).then(([bGltf, hGltf, refRig]) => {
        const asm = this.assembleWarriorScarred(bGltf, hGltf, refRig.scene, refRig.clips);
        const data = this.prepareModel(asm.scene, asm.clips, {
          isWarriorOriginal: true,
          isWarriorScarred: true,
          scarredHeadMesh: asm.scarredHeadMesh,
        });
        this.charCache.set('hero_scarred', data);
        this._preloadingScarred = false;
      }).catch(() => {
        this._preloadingScarred = false;
      });
    }

    // Troca instantânea e fluida entre Guerreiro Original <-> Guerreiro Ferido preservando animação, tempo do clipe e voo!
    swapHumanDamageModel(targetCharId) {
      if (this.currentCharId === targetCharId || !this.charCache.has(targetCharId)) return;
      const prevAnim = this.activeAnimName || (this.isFlying ? 'Flight_Idle' : 'Idle');
      const prevTime = this.activeAction ? this.activeAction.time : 0;
      const entry = CHARACTER_CATALOG[targetCharId];
      this.currentCharId = targetCharId;
      this.lastHumanCharId = targetCharId;
      document.querySelectorAll('.char-card').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.char === targetCharId);
      });
      if (this.hudChar && entry) this.hudChar.textContent = entry.name;
      this.mountCharacterData(this.charCache.get(targetCharId));
      if (this.actions && this.actions[prevAnim]) {
        this.playAnim(prevAnim, 0.05);
        if (this.activeAction) this.activeAction.time = prevTime;
      }
      // Pulso de vapor quente + impacto suave na transição biológica!
      this.humanSteamTimer = Math.max(this.humanSteamTimer || 0, 5.5);
      this.shakeTrauma = Math.max(this.shakeTrauma, 0.34);
    }

    // Atalho [H] / Botão na Engrenagem para testar instantaneamente o ciclo completo de ferimento -> regeneração orgânica!
    triggerTestDamageRegen() {
      const isArmored = this.currentCharId === 'hero_trage' || this.currentCharId === 'hero_cyber';
      if (isArmored) return; // Com traje nada acontece!
      if (!this.charCache.has('hero_scarred')) {
        this.preloadScarredWarriorSilent();
      }
      if (this.bodyDamage < 0.5) {
        this.bodyDamage = 1.0;
        this.regenActive = false;
        this.regenDelayTimer = 3.2;
        if (this.charCache.has('hero_scarred')) {
          this.swapHumanDamageModel('hero_scarred');
        } else {
          this.loadCharacter('hero_scarred');
        }
      } else {
        // Acelera o início imediato da regeneração orgânica
        this.regenDelayTimer = 0.0;
        this.regenActive = true;
      }
    }

    // =========================================================================
    // POEIRA NATURAL DE AREIA SUBINDO E CAINDO DOS 2 PÉS NO PULO & POUSO (v82 — SEM pontinhos/bolinhas!)
    // =========================================================================
    initJumpSandFX() {
      this.jumpSandTrailTimer = 0;
      this._jumpSandAccum = 0;
      this._wasJumpAir = false;
    }

    getHeroFeetWorldPositions(outL, outR) {
      if (this.heroRoot) this.heroRoot.updateMatrixWorld(true);
      if (this.leftFootBone && this.rightFootBone) {
        this.leftFootBone.getWorldPosition(outL);
        this.rightFootBone.getWorldPosition(outR);
      } else {
        const s = Math.sin(this.heroYaw || 0), c = Math.cos(this.heroYaw || 0);
        outL.set(this.pos.x + c * 0.16, this.pos.y + 0.08, this.pos.z - s * 0.16);
        outR.set(this.pos.x - c * 0.16, this.pos.y + 0.08, this.pos.z + s * 0.16);
      }
    }

    triggerJumpFootSand(isTakeoff) {
      if (this.inDeepSpace || (this.spaceBlend || 0) > 0.35 || !this.flightFX || !this.flightFX.spawnPuff) return;
      const fL = _bonePosA, fR = _bonePosB;
      this.getHeroFeetWorldPositions(fL, fR);
      const feet = [fL, fR];
      const perFoot = isTakeoff ? 4 : 5;
      for (let fi = 0; fi < 2; fi++) {
        const f = feet[fi];
        const gy = getGroundHeight(f.x, f.z, f.y);
        for (let k = 0; k < perFoot; k++) {
          const ang = Math.random() * Math.PI * 2;
          const rad = 0.05 + Math.random() * 0.18;
          const spOut = isTakeoff ? (0.45 + Math.random() * 0.95) : (0.95 + Math.random() * 1.85);
          const upV = isTakeoff
            ? (1.1 + Math.random() * 1.6 + Math.max(0, this.vel.y) * 0.22)
            : (0.45 + Math.random() * 0.95);
          this.flightFX.spawnPuff(
            new THREE.Vector3(f.x + Math.cos(ang) * rad, Math.max(gy + 0.05, f.y - 0.02), f.z + Math.sin(ang) * rad),
            new THREE.Vector3(Math.cos(ang) * spOut + this.vel.x * 0.28, upV, Math.sin(ang) * spOut + this.vel.z * 0.28),
            this.flightFX.dustTex,
            k % 2 === 0 ? 0xd98a42 : 0xc07030,
            isTakeoff ? 0.28 : 0.42,
            isTakeoff ? 1.25 : 1.95,
            0.78 + Math.random() * 0.45,
            isTakeoff ? 0.38 : 0.46,
            1.65,
            -0.35
          );
        }
      }
      if (isTakeoff) {
        this.jumpSandTrailTimer = 0.52;
        this._wasJumpAir = true;
      }
    }

    updateJumpFootSand(dt) {
      if (this.inDeepSpace || (this.spaceBlend || 0) > 0.40) return;
      if (this._wasJumpAir && this.isGrounded && !this.isFlying) {
        this._wasJumpAir = false;
        this.triggerJumpFootSand(false);
      }
      // Poeira macia e sutil caindo dos 2 pés durante o início do pulo (visual de poeira natural, nunca bolinhas!)
      if (this.jumpSandTrailTimer > 0 && !this.isGrounded && !this.isFlying && this.flightFX && this.flightFX.spawnPuff) {
        this.jumpSandTrailTimer = Math.max(0, this.jumpSandTrailTimer - dt);
        const fL = _bonePosA, fR = _bonePosB;
        this.getHeroFeetWorldPositions(fL, fR);
        const frac = THREE.MathUtils.clamp(this.jumpSandTrailTimer / 0.52, 0, 1);
        this._jumpSandAccum += dt * (8 + 14 * frac);
        while (this._jumpSandAccum >= 1.0) {
          this._jumpSandAccum -= 1.0;
          const f = (Math.random() < 0.5) ? fL : fR;
          this.flightFX.spawnPuff(
            new THREE.Vector3(f.x + (Math.random() - 0.5) * 0.12, f.y - 0.04, f.z + (Math.random() - 0.5) * 0.12),
            new THREE.Vector3(
              this.vel.x * 0.30 + (Math.random() - 0.5) * 0.55,
              this.vel.y * 0.25 - 0.85,
              this.vel.z * 0.30 + (Math.random() - 0.5) * 0.55
            ),
            this.flightFX.dustTex,
            0xd4843e,
            0.22,
            0.95,
            0.62 + Math.random() * 0.32,
            0.26 * frac,
            1.75,
            -1.45
          );
        }
      } else if (this.isGrounded) {
        this.jumpSandTrailTimer = 0;
      }
    }

    // =========================================================================
    // ARCOS ELÉTRICOS BEM DE LEVE EM VOLTA DO CORPO APÓS RAIO EM JÚPITER (SUMINDO SUAVEMENTE!)
    // =========================================================================
    initHeroElectricFX() {
      this.lightningAfterglow = 0;
      this.heroArcCount = 12;
      this.heroArcSegs = 6;
      const totalVerts = this.heroArcCount * this.heroArcSegs * 2;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(totalVerts * 3), 3));
      this.heroElectricMat = new THREE.LineBasicMaterial({
        color: 0xdbeeff,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      this.heroElectricLines = new THREE.LineSegments(geo, this.heroElectricMat);
      this.heroElectricLines.frustumCulled = false;
      this.heroElectricLines.visible = false;
      this.heroElectricLines.renderOrder = 7;
      this.heroRoot.add(this.heroElectricLines);
      this._electricFlickTimer = 0;
    }

    updateHeroElectricFX(dt, elapsed) {
      if (!this.heroElectricLines) return;
      if (this.lightningAfterglow > 0.001) {
        // Desvanece suavemente em ~7 segundos!
        this.lightningAfterglow = Math.max(0, this.lightningAfterglow - dt * 0.145);
      }
      const g = this.lightningAfterglow || 0;
      if (g <= 0.015 || !this.heroRoot || !this.heroRoot.visible) {
        this.heroElectricLines.visible = false;
        this.heroElectricMat.opacity = 0;
        return;
      }
      this.heroElectricLines.visible = true;
      this._electricFlickTimer -= dt;
      // Redesenha os mini-arcos elétricos ao redor do tronco/ombros/braços a ~18Hz (piscando bem de leve e espaçando ao sumir!)
      if (this._electricFlickTimer <= 0) {
        this._electricFlickTimer = 0.045 + (1.0 - g) * 0.095;
        const pAttr = this.heroElectricLines.geometry.attributes.position;
        const arr = pAttr.array;
        const activeArcs = Math.max(2, Math.round(this.heroArcCount * g));
        let cursor = 0;
        for (let a = 0; a < activeArcs; a++) {
          const y0 = 0.42 + Math.random() * 1.18;
          const y1 = THREE.MathUtils.clamp(y0 + (Math.random() - 0.5) * 0.46, 0.32, 1.72);
          const ang0 = Math.random() * Math.PI * 2;
          const ang1 = ang0 + (Math.random() - 0.5) * 1.5;
          const rad0 = 0.24 + Math.random() * 0.18;
          const rad1 = 0.24 + Math.random() * 0.18;
          let px = Math.cos(ang0) * rad0, py = y0, pz = Math.sin(ang0) * rad0;
          const ex = Math.cos(ang1) * rad1, ey = y1, ez = Math.sin(ang1) * rad1;
          for (let s = 1; s <= this.heroArcSegs; s++) {
            const f = s / this.heroArcSegs;
            let nx = THREE.MathUtils.lerp(px, ex, 1 / (this.heroArcSegs - s + 1));
            let ny = THREE.MathUtils.lerp(py, ey, 1 / (this.heroArcSegs - s + 1));
            let nz = THREE.MathUtils.lerp(pz, ez, 1 / (this.heroArcSegs - s + 1));
            if (s < this.heroArcSegs) {
              nx += (Math.random() - 0.5) * 0.09;
              ny += (Math.random() - 0.5) * 0.07;
              nz += (Math.random() - 0.5) * 0.09;
            }
            arr[cursor++] = px; arr[cursor++] = py; arr[cursor++] = pz;
            arr[cursor++] = nx; arr[cursor++] = ny; arr[cursor++] = nz;
            px = nx; py = ny; pz = nz;
          }
        }
        this.heroElectricLines.geometry.setDrawRange(0, cursor / 3);
        pAttr.needsUpdate = true;
      }
      // Opacidade BEM DE LEVE e cintilante sumindo gradualmente!
      const flick = 0.55 + 0.45 * Math.sin(elapsed * 44.0 + Math.sin(elapsed * 13.0) * 3.0);
      this.heroElectricMat.opacity = Math.min(0.42, g * g * 0.46 * flick);
      // Tom levemente dourado-azul claro combinando com os raios de Júpiter
      this.heroElectricMat.color.setRGB(
        THREE.MathUtils.lerp(0.95, 0.80, g),
        THREE.MathUtils.lerp(0.84, 0.92, g),
        1.0
      );
    }

    // SISTEMA DE DANO PERTO DOS TORNADOS & RAIOS DE JÚPITER + REGENERAÇÃO ORGÂNICA EM MÚLTIPLOS ESTÁGIOS!
    // - Com traje (hero_trage / hero_cyber): 100% IMUNE na pele (só leves faíscas transitórias se um raio atingir!).
    // - Sem traje (hero_original / hero_scarred): perto do tornado OU atingido por raio em Júpiter fere o corpo,
    //   esquenta soltando vapor + raios bem de leve em volta sumindo, e depois regenera organicamente!
    updateTornadoDamageAndRegen(dt, elapsed) {
      const isArmored = this.currentCharId === 'hero_trage' || this.currentCharId === 'hero_cyber';

      // Consome evento de RAIO GIGANTE AMARELADO DE JÚPITER atingindo o personagem + FLASH NA TELA!
      if (this.jupiterAtmo && this.jupiterAtmo.heroStrikeEvent) {
        this.jupiterAtmo.heroStrikeEvent = false;
        this.shakeTrauma = Math.max(this.shakeTrauma, 0.96);
        this.jupYellowFlash = 1.0;
        if (this.laserFX && this.laserFX.playHeavyLanding) this.laserFX.playHeavyLanding(1.35);
        if (isArmored) {
          this.lightningAfterglow = Math.max(this.lightningAfterglow || 0, 0.72);
        } else {
          if (!this.charCache.has('hero_scarred')) this.preloadScarredWarriorSilent();
          this.bodyDamage = Math.min(1.0, (this.bodyDamage || 0) + 0.65);
          this.regenDelayTimer = 3.6;
          this.regenActive = false;
          this.lightningAfterglow = 1.0;
          this.humanSteamTimer = Math.max(this.humanSteamTimer || 0, 8.2);
          if (this.bodyDamage >= 0.56 && this.currentCharId === 'hero_original' && this.charCache.has('hero_scarred')) {
            this.swapHumanDamageModel('hero_scarred');
          }
          if (this.hudChar) this.hudChar.textContent = `Atingido por Raio (${Math.round(this.bodyDamage * 100)}%)`;
        }
      }

      // FLASH AMARELADO NA TELA DOS RAIOS DE JÚPITER + ESCURIDÃO DE GÁS DENSO NOS TORNADOS / PROFUNDEZAS!
      {
        this.jupYellowFlash = Math.max(0, (this.jupYellowFlash || 0) - dt * 3.8);
        const fA = Math.max(this.jupYellowFlash, (this.jupiterAtmo && this.jupiterAtmo.heroStrikeFlash) ? this.jupiterAtmo.heroStrikeFlash * 0.85 : 0);
        let fEl = document.getElementById('jup-lightning-flash');
        if (!fEl && fA > 0.01) {
          fEl = document.createElement('div');
          fEl.id = 'jup-lightning-flash';
          fEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:88;opacity:0;background:radial-gradient(circle at 50% 42%, rgba(255,252,205,0.96) 0%, rgba(255,212,68,0.82) 48%, rgba(190,115,15,0.42) 100%);mix-blend-mode:screen;';
          document.body.appendChild(fEl);
        }
        if (fEl) fEl.style.opacity = THREE.MathUtils.clamp(fA, 0, 1).toFixed(3);

        const tDark = (this.jupiterAtmo && this.jupiterAtmo.insideTornadoDarkness) ? this.jupiterAtmo.insideTornadoDarkness : 0;
        const dGas = (this.jupiterAtmo && this.jupiterAtmo.deepGasObscure) ? this.jupiterAtmo.deepGasObscure : 0;
        const krazCutNow = Boolean(this.krazothBoss && this.krazothBoss.cutsceneActive);
        // Bem menos opaco para ver perfeitamente dentro de Júpiter!
        const gasAmt = THREE.MathUtils.clamp(Math.max(tDark, dGas), 0, krazCutNow ? 0.08 : 0.44);
        let gEl = document.getElementById('jup-gas-obscure-overlay');
        if (!gEl && gasAmt > 0.01) {
          gEl = document.createElement('div');
          gEl.id = 'jup-gas-obscure-overlay';
          gEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:44;opacity:0;';
          document.body.appendChild(gEl);
        }
        if (gEl) {
          const isTorn = tDark >= dGas;
          gEl.style.background = isTorn
            ? 'radial-gradient(circle at 50% 50%, rgba(28,14,8,0.28) 0%, rgba(16,8,4,0.56) 72%, rgba(8,4,2,0.72) 100%)'
            : 'radial-gradient(circle at 50% 70%, rgba(112,56,18,0.18) 0%, rgba(56,24,8,0.42) 68%, rgba(22,9,4,0.58) 100%)';
          gEl.style.opacity = gasAmt.toFixed(3);
        }
      }

      // Atualiza arcos elétricos sutis ao redor do corpo sumindo suavemente!
      this.updateHeroElectricFX(dt, elapsed);

      if (isArmored) {
        this.regenBlendSmooth = THREE.MathUtils.lerp(this.regenBlendSmooth || 0, 0.0, 1 - Math.exp(-5 * dt));
        if (this.warriorUniforms) {
          if (this.warriorUniforms.uDamageLevel) this.warriorUniforms.uDamageLevel.value = 0.0;
          if (this.warriorUniforms.uRegenActive) this.warriorUniforms.uRegenActive.value = 0.0;
        }
        return;
      }

      const inJup = Boolean(this.jupiterAtmo && this.jupiterAtmo.interiorBlend > 0.32);
      const tornDanger = inJup ? (this.jupiterAtmo.nearTornadoIntensity || 0) : 0;

      if (tornDanger > 0.12) {
        // Garante que o modelo ferido esteja carregado se ainda não terminou
        if (!this.charCache.has('hero_scarred')) this.preloadScarredWarriorSilent();
        // Dano progressivo acelerado quanto mais colado no tornado de Júpiter!
        this.bodyDamage = Math.min(1.0, this.bodyDamage + dt * (0.14 + tornDanger * 0.28));
        this.regenDelayTimer = 2.6;
        this.regenActive = false;
        this.shakeTrauma = Math.max(this.shakeTrauma, 0.18 + tornDanger * 0.36);

        // Cruzou 0.56 -> transição orgânica instantânea para o corpo/cabeça dilacerados (hero_scarred)!
        if (this.bodyDamage >= 0.56 && this.currentCharId === 'hero_original' && this.charCache.has('hero_scarred')) {
          this.swapHumanDamageModel('hero_scarred');
        }
      } else if (this.bodyDamage > 0.0005) {
        // Longe dos tornados -> pausa breve de 2.6s e inicia REGENERAÇÃO ORGÂNICA REALISTA!
        if (this.regenDelayTimer > 0) {
          this.regenDelayTimer = Math.max(0, this.regenDelayTimer - dt);
          this.regenActive = false;
        } else {
          this.regenActive = true;
          // ~19s de regeneração completa (1.0 -> 0.0) para apreciar cada camada de pele se reconstruindo!
          this.bodyDamage = Math.max(0.0, this.bodyDamage - dt * 0.052);
          // Vapor quente orgânico saindo do corpo durante toda a cicatrização celular!
          this.humanSteamTimer = Math.max(this.humanSteamTimer || 0, 1.8);

          // Cruzou 0.44 descendo -> transição suave de volta para hero_original com crostas, granulação e pele nova fechando!
          if (this.bodyDamage <= 0.44 && this.currentCharId === 'hero_scarred' && this.charCache.has('hero_original')) {
            this.swapHumanDamageModel('hero_original');
          }
          if (this.bodyDamage <= 0.001) {
            this.bodyDamage = 0.0;
            this.regenActive = false;
          }
        }
      } else {
        this.regenActive = false;
      }

      this.regenBlendSmooth = THREE.MathUtils.lerp(this.regenBlendSmooth || 0, this.regenActive ? 1.0 : 0.0, 1 - Math.exp(-3.5 * dt));
      if (this.warriorUniforms) {
        if (this.warriorUniforms.uDamageLevel) this.warriorUniforms.uDamageLevel.value = this.bodyDamage;
        if (this.warriorUniforms.uRegenActive) this.warriorUniforms.uRegenActive.value = this.regenBlendSmooth;
      }
      // Atualiza status sutil na HUD quando ferido ou regenerando
      if (this.hudChar && (this.currentCharId === 'hero_original' || this.currentCharId === 'hero_scarred')) {
        const pct = Math.round(this.bodyDamage * 100);
        if (tornDanger > 0.12 && pct > 2) {
          this.hudChar.textContent = `Tornado Ferindo (${pct}%)`;
        } else if (this.regenActive && pct > 1) {
          this.hudChar.textContent = `Regenerando Pele (${100 - pct}%)`;
        } else if (pct === 0 && this.currentCharId === 'hero_original') {
          this.hudChar.textContent = 'Guerreiro Original';
        }
      }
    }

    updateSuitEquipMorph(dt, elapsed) {
      // Atualiza VAPOR QUENTE SAINDO DA BOCA do Guerreiro Ferido (sincronizado com a expressão de raiva / respiração pesada!)
      if (this.mouthSteamGroup && this.mouthSteamSprites) {
        const showMouthSteam = this.currentCharId === 'hero_scarred' && this.heroRoot && this.heroRoot.visible && this.scarredHeadMesh;
        this.mouthSteamGroup.visible = Boolean(showMouthSteam);
        if (showMouthSteam) {
          this.scarredHeadMesh.updateMatrixWorld(true);
          // Coordenada local exata da boca na cabeça (x=+0.355 frente, y=0.275 boca, z=0.0 centro)
          this._mouthWorldPos.set(0.365, 0.275, 0.0).applyMatrix4(this.scarredHeadMesh.matrixWorld);
          this._mouthWorldTip.set(1.365, 0.275, 0.0).applyMatrix4(this.scarredHeadMesh.matrixWorld);
          this._mouthFwdDir.subVectors(this._mouthWorldTip, this._mouthWorldPos).normalize();
          this._mouthRightDir.crossVectors(this._mouthFwdDir, _axisY);
          if (this._mouthRightDir.lengthSq() < 1e-4) this._mouthRightDir.set(1, 0, 0);
          else this._mouthRightDir.normalize();

          // Sincronizado com a fase exata de abertura da mandíbula (sin(elapsed * 2.15))!
          const exhale = Math.max(0, Math.sin(elapsed * 2.15));
          const spawnRate = exhale > 0.12 ? (14.0 + exhale * 20.0) : 2.2;
          this._mouthSpawnAcc += dt * spawnRate;
          while (this._mouthSpawnAcc >= 1.0) {
            this._mouthSpawnAcc -= 1.0;
            const ms = this.mouthSteamSprites[this._mouthNextIdx];
            this._mouthNextIdx = (this._mouthNextIdx + 1) % this.mouthSteamSprites.length;
            ms.active = true;
            ms.age = 0;
            ms.life = 0.78 + Math.random() * 0.42;
            const spreadR = (Math.random() - 0.5) * 0.032;
            const spreadU = (Math.random() - 0.5) * 0.022;
            ms.sp.position.copy(this._mouthWorldPos)
              .addScaledVector(this._mouthRightDir, spreadR)
              .addScaledVector(_axisY, spreadU);
            const fwdSpd = 0.48 + exhale * 0.55 + Math.random() * 0.25;
            ms.vel.copy(this._mouthFwdDir).multiplyScalar(fwdSpd)
              .addScaledVector(this._mouthRightDir, (Math.random() - 0.5) * 0.22)
              .addScaledVector(_axisY, 0.16 + Math.random() * 0.20)
              .addScaledVector(this.vel, 0.42);
            ms.sp.visible = true;
            ms.sp.material.rotation = Math.random() * Math.PI * 2;
          }

          for (let i = 0; i < this.mouthSteamSprites.length; i++) {
            const ms = this.mouthSteamSprites[i];
            if (!ms.active) continue;
            ms.age += dt;
            if (ms.age >= ms.life) {
              ms.active = false;
              ms.sp.visible = false;
              ms.sp.material.opacity = 0;
              continue;
            }
            const p = ms.age / ms.life;
            // Desacelera o jato frontal e sobe suavemente dissipando como baforada de ar quente real!
            const drag = Math.exp(-2.1 * dt);
            ms.vel.x *= drag;
            ms.vel.z *= drag;
            ms.vel.y += 0.34 * dt;
            ms.sp.position.addScaledVector(ms.vel, dt);
            const sc = THREE.MathUtils.lerp(ms.baseS, ms.endS, Math.pow(p, 0.72));
            ms.sp.scale.set(sc * 1.15, sc, 1);
            ms.sp.material.rotation += ms.spin * dt;
            const env = THREE.MathUtils.smoothstep(p, 0.0, 0.16) * (1.0 - THREE.MathUtils.smoothstep(p, 0.28, 1.0));
            ms.sp.material.opacity = env * 0.34;
          }
        }
      }

      // Atualiza VAPOR SUAVE saindo do corpo humano após se transformar em Guerreiro Humano!
      if (this.humanSteamGroup && this.humanSteamSprites) {
        if (this.currentCharId !== 'hero_original' && this.currentCharId !== 'hero_scarred') {
          this.humanSteamTimer = Math.max(0, (this.humanSteamTimer || 0) - dt * 2.5);
        } else if ((this.humanSteamTimer || 0) > 0) {
          this.humanSteamTimer = Math.max(0, this.humanSteamTimer - dt);
        }
        const steamEnv = THREE.MathUtils.smoothstep(this.humanSteamTimer || 0, 0.0, 2.4);
        this.humanSteamGroup.visible = steamEnv > 0.01;
        if (this.humanSteamGroup.visible) {
          for (let i = 0; i < this.humanSteamSprites.length; i++) {
            const st = this.humanSteamSprites[i];
            st.age += dt;
            if (st.age >= st.life) {
              st.age = 0;
              const yaw = this.heroYaw || 0;
              const cy = Math.cos(yaw), sy = Math.sin(yaw);
              const lx = (Math.random() - 0.5) * 0.52;
              const lz = (Math.random() - 0.5) * 0.28;
              st.ox = this.pos.x + lx * cy + lz * sy;
              st.oy = this.pos.y + 0.82 + Math.random() * 0.72;
              st.oz = this.pos.z - lx * sy + lz * cy;
              st.sp.position.set(st.ox, st.oy, st.oz);
            } else {
              st.sp.position.x += (st.vx + Math.sin(elapsed * 2.2 + i) * 0.08) * dt;
              st.sp.position.y += st.vy * dt;
              st.sp.position.z += (st.vz + Math.cos(elapsed * 2.0 + i) * 0.08) * dt;
            }
            const p = st.age / st.life;
            const sc = THREE.MathUtils.lerp(st.baseS, st.endS, p);
            st.sp.scale.set(sc, sc * 1.25, 1);
            st.sp.material.rotation += st.spin * dt;
            const fade = Math.sin(p * Math.PI) * (1.0 - p * 0.35);
            st.sp.material.opacity = fade * steamEnv * 0.42;
          }
        }
      }

      // Altar 3D persistente de SANGUE + CRÂNIO E OSSOS com textura real de osso no chão após o impacto da transformação!
      if (this.suitBloodAltar && this.suitBloodAltar.visible) {
        this.suitBloodAltarTimer = (this.suitBloodAltarTimer || 0) + dt;
        const life = 24.0;
        if (this.suitBloodAltarUniforms) {
          this.suitBloodAltarUniforms.uTime.value = elapsed;
          const fadeIn = THREE.MathUtils.smoothstep(this.suitBloodAltarTimer, 0.0, 0.35);
          const fadeOut = 1.0 - THREE.MathUtils.smoothstep(this.suitBloodAltarTimer, life - 3.5, life);
          this.suitBloodAltarUniforms.uAlpha.value = fadeIn * fadeOut;
        }
        if (this.suitBloodAltarTimer >= life) {
          this.suitBloodAltar.visible = false;
        }
      }

      // NOVA TRANSFORMAÇÃO 100% WEBGL (ZERO backdrop-filter / wrap.style.filter / blur DOM -> 60 FPS CRAVADOS!)
      const setTransformOverlays = (redDistort) => {
        // Apenas uma vinheta CSS GPU-composited ultra-leve (apenas opacity, ZERO blur, ZERO mix-blend-mode, ZERO filter no canvas!)
        let ov = document.getElementById('suit-red-distort-overlay');
        if (!ov && redDistort > 0.01) {
          ov = document.createElement('div');
          ov.id = 'suit-red-distort-overlay';
          ov.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:46;opacity:0;background:radial-gradient(ellipse 68% 68% at 50% 50%, rgba(185,12,24,0.0) 32%, rgba(120,6,14,0.38) 76%, rgba(18,0,3,0.72) 100%);will-change:opacity;';
          document.body.appendChild(ov);
        }
        if (ov) ov.style.opacity = THREE.MathUtils.clamp(redDistort, 0, 1).toFixed(3);
      };

      const st = this.suitMorphState;
      const updateCrimsonAtmosphere = (targetCrimson) => {
        this.crimsonWorldBlend = THREE.MathUtils.lerp(this.crimsonWorldBlend || 0, targetCrimson, 1 - Math.exp(-(targetCrimson > (this.crimsonWorldBlend || 0) ? 5.2 : 3.2) * dt));
        const cb = this.crimsonWorldBlend;
        if (this.desertUniforms && this.desertUniforms.uCrimsonWorld) {
          this.desertUniforms.uCrimsonWorld.value = cb;
        }
        if (this.sunLight) this.sunLight.color.setHex(0xffcb82).lerp(new THREE.Color(0xff1e24), cb * 0.90);
        if (this.macroSunLight) this.macroSunLight.color.setHex(0xffca7e).lerp(new THREE.Color(0xc81218), cb * 0.90);
        if (this.hemiLight) {
          this.hemiLight.color.setHex(0xffddb8).lerp(new THREE.Color(0x9e0c14), cb * 0.92);
          this.hemiLight.groundColor.setHex(0xa84b1c).lerp(new THREE.Color(0x2e0406), cb * 0.92);
        }
        if (this.rimLight) this.rimLight.color.setHex(0xe5b892).lerp(new THREE.Color(0xff2832), cb * 0.92);
      };
      if (!st || !st.active) {
        updateCrimsonAtmosphere(0);
        setTransformOverlays(0);
        this.morphFloatY = THREE.MathUtils.lerp(this.morphFloatY || 0, 0, 1 - Math.exp(-8 * dt));
        this.morphArmSpread = THREE.MathUtils.lerp(this.morphArmSpread || 0, 0, 1 - Math.exp(-8 * dt));
        this.morphRiseCrouch = THREE.MathUtils.lerp(this.morphRiseCrouch || 0, 0, 1 - Math.exp(-6 * dt));
        this.morphSwayRoll = THREE.MathUtils.lerp(this.morphSwayRoll || 0, 0, 1 - Math.exp(-8 * dt));
        this.morphSwayPitch = THREE.MathUtils.lerp(this.morphSwayPitch || 0, 0, 1 - Math.exp(-8 * dt));
        if (this.suitMorphUniforms.uMorphProg.value > 0.001) {
          this.suitMorphUniforms.uMorphProg.value = Math.max(0, this.suitMorphUniforms.uMorphProg.value - dt * 3.2);
        }
        if (this.desertUniforms && this.desertUniforms.uMorphGroundProg.value > 0.001) {
          this.desertUniforms.uMorphGroundProg.value = Math.max(0, this.desertUniforms.uMorphGroundProg.value - dt * 1.8);
        }
        this.morphHeadPitch = THREE.MathUtils.lerp(this.morphHeadPitch || 0, 0, 1 - Math.exp(-6 * dt));
        return;
      }
      st.elapsed += dt;
      const t = THREE.MathUtils.clamp(st.elapsed / st.duration, 0, 1);
      this.suitMorphUniforms.uMorphTime.value = elapsed;

      const isEpic4Act = Boolean(st.isEquippingSuit);
      const targetRedScene = isEpic4Act
        ? (t < 0.78 ? THREE.MathUtils.smoothstep(t, 0.02, 0.24) : (1.0 - THREE.MathUtils.smoothstep(t, 0.78, 1.0)))
        : (Math.sin(t * Math.PI) * 0.65);
      updateCrimsonAtmosphere(targetRedScene);

      // =========================================================================
      // TRANSFORMAÇÃO RECRIADA CINEMATOGRÁFICA 100% WEBGL (60 FPS CRAVADOS!):
      // ATO 1 (0.00–0.40): Levitação dramática com braços abertos + espiral carmesim + câmera sobe orbitando!
      // ATO 2 (0.40–0.47): Queda explosiva -> Impact Frame WebGL + Onda de Choque Refrativa + Troca instantânea!
      // ATO 3 (0.47–1.00): Agachado na cratera erguendo-se lento com dolly-in heroico revelando o Traje Sombrio!
      // =========================================================================
      const swapT = isEpic4Act ? 0.43 : 0.46;

      if (isEpic4Act) {
        let redDist = 0;
        if (t < 0.37) {
          const u1 = THREE.MathUtils.smoothstep(t, 0.0, 0.37);
          redDist = u1 * 0.72;
          this.morphFloatY = u1 * 1.85 + Math.sin(elapsed * 4.2) * 0.09 * u1;
          this.morphSwayRoll = Math.sin(elapsed * 3.1) * 0.09 * u1;
          this.morphSwayPitch = -0.11 * u1;
          this.morphArmSpread = THREE.MathUtils.smoothstep(t, 0.04, 0.28);
          this.morphRiseCrouch = 0;
          this.morphHeadPitch = -0.32 * u1;
          this.camYaw += dt * 0.95;
          this.camDist = THREE.MathUtils.lerp(this.camDist, 3.35, Math.min(1, dt * 4.2));
          this.camPitch = THREE.MathUtils.lerp(this.camPitch, -0.10, Math.min(1, dt * 4.2));
        } else if (t < 0.48) {
          const dropU = THREE.MathUtils.clamp((t - 0.37) / 0.06, 0, 1);
          const slamEase = dropU * dropU * dropU;
          this.morphFloatY = THREE.MathUtils.lerp(1.85, 0.0, slamEase);
          this.morphSwayRoll = 0;
          this.morphSwayPitch = THREE.MathUtils.lerp(-0.11, 0.18, dropU);
          this.morphArmSpread = 1.0 - dropU;
          this.morphRiseCrouch = dropU >= 0.98 ? 1.0 : 0.0;
          this.morphHeadPitch = 0.36 * dropU;
          redDist = 0.85;
          this.camDist = THREE.MathUtils.lerp(this.camDist, 3.85, Math.min(1, dt * 9.0));
          this.camPitch = THREE.MathUtils.lerp(this.camPitch, 0.08, Math.min(1, dt * 9.0));
        } else {
          const u3 = THREE.MathUtils.clamp((t - 0.48) / 0.52, 0, 1);
          const riseE = u3 * u3 * (3 - 2 * u3);
          this.morphFloatY = 0;
          this.morphSwayRoll = 0;
          this.morphSwayPitch = 0;
          this.morphArmSpread = 0;
          this.morphRiseCrouch = 1.0 - riseE;
          this.morphHeadPitch = THREE.MathUtils.lerp(0.36, -0.08, THREE.MathUtils.smoothstep(u3, 0.22, 0.85)) * (1.0 - THREE.MathUtils.smoothstep(u3, 0.85, 1.0));
          redDist = 0.55 * (1.0 - u3);
          this.camYaw += dt * (0.95 * Math.sin(u3 * Math.PI) + 0.24);
          this.camDist = THREE.MathUtils.lerp(3.85, 2.95, riseE);
          this.camPitch = THREE.MathUtils.lerp(0.12, 0.02, riseE);
        }
        setTransformOverlays(redDist);

        if (this.desertUniforms) {
          this.desertUniforms.uMorphGroundPos.value.copy(this.pos);
          const gProg = t < 0.42 ? THREE.MathUtils.smoothstep(t, 0.05, 0.42) * 0.45 : (t < 0.86 ? 1.0 : (1.0 - THREE.MathUtils.smoothstep(t, 0.86, 1.0)));
          this.desertUniforms.uMorphGroundProg.value = gProg;
        }
      } else {
        setTransformOverlays(Math.sin(t * Math.PI) * 0.42);
        const camSpinEnv = Math.sin(t * Math.PI);
        this.camYaw += dt * (1.85 * camSpinEnv + 0.36);
        const targetPitch = THREE.MathUtils.lerp(st.startPitch !== undefined ? st.startPitch : 0.14, 0.08, camSpinEnv * 0.72);
        this.camPitch = THREE.MathUtils.lerp(this.camPitch, targetPitch, Math.min(1, dt * 4.5));
      }

      let morphP;
      if (t < swapT - 0.04) {
        morphP = THREE.MathUtils.smoothstep(t, 0.04, swapT - 0.04);
      } else if (t < swapT + 0.08) {
        morphP = 1.0;
      } else {
        morphP = 1.0 - THREE.MathUtils.smoothstep(t, swapT + 0.08, 1.0);
      }
      this.suitMorphUniforms.uMorphProg.value = morphP;

      // PULSO DE ENERGIA CARMESIM (t >= 0.22)
      if (isEpic4Act && !st.scene2Burst && t >= 0.22) {
        st.scene2Burst = true;
        this.shakeTrauma = Math.max(this.shakeTrauma, 0.50);
        this.triggerPulseShock(0.95, 0.28, this.pos);
        if (this.flightFX) {
          this.flightFX.spawnRing(new THREE.Vector3(this.pos.x, this.pos.y + 0.14, this.pos.z), null, 0xa80b18, 0.35, 6.2, 0.50, 0.65);
        }
      }

      // IMPACTO & TROCA INSTANTÂNEA PRO TRAJE (100% WebGL -> 0ms de congelada!)
      if (!st.swapped && t >= swapT) {
        st.swapped = true;
        this.loadCharacter(st.targetCharId);
        if (isEpic4Act) {
          this._spawnSuitBloodBoneAltar(this.pos, this.heroYaw);
          this.triggerImpactFrame(0.085, 1.12, this.pos);
          this.triggerPulseShock(1.42, 0.34, this.pos);
          if (this.flightFX) {
            this.flightFX.spawnRing(new THREE.Vector3(this.pos.x, this.pos.y + 0.14, this.pos.z), null, 0xc80a18, 0.65, 13.5, 0.72, 0.85);
            this.flightFX.spawnRing(new THREE.Vector3(this.pos.x, this.pos.y + 0.24, this.pos.z), null, 0xd89658, 1.1, 16.5, 0.92, 0.72);
            if (this.flightFX.spawnPuff && this.flightFX.dustTex) {
              // 10 puffs leves com assinatura correta (pos, vel, tex, tintHex, ...) -> 0 stall!
              for (let pi = 0; pi < 10; pi++) {
                const pa = (pi / 10) * Math.PI * 2 + Math.random() * 0.25;
                const pd = 0.8 + Math.random() * 2.6;
                this.flightFX.spawnPuff(
                  new THREE.Vector3(this.pos.x + Math.cos(pa) * pd, this.pos.y + 0.35, this.pos.z + Math.sin(pa) * pd),
                  new THREE.Vector3(Math.cos(pa) * (5.2 + Math.random() * 4.5), 2.4 + Math.random() * 2.8, Math.sin(pa) * (5.2 + Math.random() * 4.5)),
                  this.flightFX.dustTex,
                  pi % 2 === 0 ? 0xd28a4e : 0x7c161c,
                  1.4, 5.2, 1.15, 0.62, 1.8, -1.0
                );
              }
            }
          }
        } else {
          this.triggerPulseShock(1.05, 0.28, this.pos);
        }
        if (st.targetCharId === 'hero_original' || st.targetCharId === 'hero_scarred') {
          this.humanSteamTimer = 11.5;
          if (this.humanSteamSprites) {
            for (let i = 0; i < this.humanSteamSprites.length; i++) {
              const s = this.humanSteamSprites[i];
              s.age = (i / this.humanSteamSprites.length) * s.life;
              s.sp.position.set(this.pos.x + (Math.random() - 0.5) * 0.48, this.pos.y + 0.85 + Math.random() * 0.72, this.pos.z + (Math.random() - 0.5) * 0.28);
            }
          }
        }
        this.shakeTrauma = Math.max(this.shakeTrauma, 1.05);
        this.landFovKick = -7.0;
        if (this.laserFX && this.laserFX.playHeavyLanding) this.laserFX.playHeavyLanding(1.35);
        _heroFwd.set(Math.sin(this.heroYaw), 0, Math.cos(this.heroYaw)).normalize();
        for (let i = 0; i < this.activeCapeSims.length; i++) {
          this.activeCapeSims[i].triggerImpulse(12.5, 6.2, _heroFwd);
        }
      }

      // CLÍMAX FINAL (t >= 0.78): anel carmesim e rajada heroica na capa!
      if (isEpic4Act && !st.scene4Burst && t >= 0.78) {
        st.scene4Burst = true;
        this.shakeTrauma = Math.max(this.shakeTrauma, 0.58);
        if (this.flightFX) {
          this.flightFX.spawnRing(new THREE.Vector3(this.pos.x, this.pos.y + 0.18, this.pos.z), null, 0xd81020, 0.65, 10.5, 0.55, 0.78);
        }
        _heroFwd.set(Math.sin(this.heroYaw), 0, Math.cos(this.heroYaw)).normalize();
        for (let i = 0; i < this.activeCapeSims.length; i++) {
          this.activeCapeSims[i].triggerImpulse(10.0, 5.2, _heroFwd);
        }
      }

      if (this.bloodSwirlGroup) {
        this.bloodSwirlGroup.visible = true;
        this.bloodSwirlGroup.position.copy(this.pos);
        if (this.bloodFxUniforms) {
          this.bloodFxUniforms.uBTime.value = elapsed;
          this.bloodFxUniforms.uBProg.value = morphP;
        }
        const radScale = t < swapT
          ? THREE.MathUtils.lerp(1.48, 0.82, THREE.MathUtils.smoothstep(t, 0.0, swapT))
          : THREE.MathUtils.lerp(0.82, 0.60, THREE.MathUtils.smoothstep(t, swapT, 1.0));
        const yScale = THREE.MathUtils.lerp(0.24, 1.02, Math.sin(t * Math.PI));
        this.bloodSwirlGroup.scale.set(radScale, Math.max(0.18, yScale), radScale);
        this.bloodDropMat.opacity = 0;
        if (this.bloodDrops) this.bloodDrops.visible = false;
        if (this.morphSparkPoints) this.morphSparkPoints.visible = false;
        if (this.morphSandPoints) this.morphSandPoints.visible = false;
        if (this.morphShardGroup) this.morphShardGroup.visible = false;
        if (this.bloodMorphLight) {
          this.bloodMorphLight.position.set(this.pos.x, this.pos.y + 1.1, this.pos.z);
          this.bloodMorphLight.intensity = morphP * 8.0;
        }

        for (let i = 0; i < this.bloodTendrils.length; i++) {
          const td = this.bloodTendrils[i];
          td.mesh.rotation.y += td.spinSpd * (0.95 + morphP * 1.75) * dt;
          td.mesh.position.y = Math.sin(elapsed * 7.5 + td.phase) * 0.05;
        }

        // Shards desativados na transformação leve (60 FPS!)
        if (false && isEpic4Act && this.morphShardGroup && this.morphArmorShards) {
          const showShards = t >= 0.20 && t <= 0.62;
          this.morphShardGroup.visible = showShards;
          if (showShards) {
            const pAll = THREE.MathUtils.clamp((t - 0.20) / 0.38, 0, 1);
            if (this.morphShardMat) {
              this.morphShardMat.emissiveIntensity = 0.55 + Math.sin(pAll * Math.PI) * 1.65;
            }
            for (let i = 0; i < this.morphArmorShards.length; i++) {
              const sh = this.morphArmorShards[i];
              const pS = THREE.MathUtils.clamp((pAll - sh.delay) / Math.max(0.15, 1.0 - sh.delay), 0, 1);
              const eS = pS * pS * (3 - 2 * pS);
              // Sobe do chão em espiral e fecha em cima dos braços, peito, ombros e pernas!
              const ang = sh.a + elapsed * sh.orbitSpd * (1.0 - eS * 0.45);
              const curR = THREE.MathUtils.lerp(sh.startR, 0.08, eS);
              const ox = THREE.MathUtils.lerp(Math.cos(ang) * curR, sh.target.x, eS);
              const oy = THREE.MathUtils.lerp(0.05 + Math.sin(eS * Math.PI) * 1.6, sh.target.y, eS);
              const oz = THREE.MathUtils.lerp(Math.sin(ang) * curR, sh.target.z, eS);
              sh.mesh.position.set(ox, oy, oz);
              sh.mesh.rotation.x += sh.spin.x * dt;
              sh.mesh.rotation.y += sh.spin.y * dt;
              sh.mesh.rotation.z += sh.spin.z * dt;
              const scFade = pS < 0.85 ? THREE.MathUtils.smoothstep(pS, 0.0, 0.16) : (1.0 - THREE.MathUtils.smoothstep(pS, 0.85, 1.0));
              sh.mesh.visible = scFade > 0.02;
            }
          }
        }

        // CENA 3: 6 Arcos de Raios Vermelhos 3D cercando o corpo inteiro!
        if (isEpic4Act && this.morphBoltGroup && this.morphRedBolts) {
          const boltEnv = t >= 0.44 && t <= 0.88
            ? Math.sin(THREE.MathUtils.clamp((t - 0.44) / 0.44, 0, 1) * Math.PI)
            : 0;
          this.morphBoltGroup.visible = boltEnv > 0.02;
          if (boltEnv > 0.02) {
            this.morphBoltMat.opacity = boltEnv * (0.65 + 0.35 * Math.sin(elapsed * 42.0));
            for (let b = 0; b < this.morphRedBolts.length; b++) {
              const rb = this.morphRedBolts[b];
              const bAttr = rb.line.geometry.attributes.position;
              const bArr = bAttr.array;
              const baseAng = rb.ang + elapsed * (b % 2 === 0 ? 3.2 : -2.8);
              for (let s = 0; s < rb.segs; s++) {
                const u = s / (rb.segs - 1);
                const a = baseAng + u * 2.4 + Math.sin(elapsed * 28.0 + s * 2.7 + rb.phase) * 0.32;
                const rad = 0.58 + 0.48 * Math.sin(u * Math.PI) + (Math.random() - 0.5) * 0.18;
                bArr[s * 3]     = Math.cos(a) * rad;
                bArr[s * 3 + 1] = 0.08 + u * 1.95 + (Math.random() - 0.5) * 0.12;
                bArr[s * 3 + 2] = Math.sin(a) * rad;
              }
              bAttr.needsUpdate = true;
            }
          }
        }
      }

      // CENA 4: Grande Anel Eclipse / Explosão Circular Vermelha expandindo atrás das costas (voltado p/ câmera!)
      if (isEpic4Act && this.morphEclipseMesh) {
        const showEclipse = t >= 0.74;
        this.morphEclipseMesh.visible = showEclipse;
        if (showEclipse) {
          const eProg = THREE.MathUtils.clamp((t - 0.74) / 0.26, 0, 1);
          this.morphEclipseUniforms.uETime.value = elapsed;
          this.morphEclipseUniforms.uEProg.value = eProg;
          // Posiciona logo atrás das costas do guerreiro em relação à câmera (silhueta idêntica à referência!)
          const camDir = new THREE.Vector3().subVectors(this.pos, this.camera.position).setY(0);
          if (camDir.lengthSq() > 0.001) camDir.normalize();
          else camDir.set(0, 0, -1);
          this.morphEclipseMesh.position.set(
            this.pos.x + camDir.x * 1.85,
            this.pos.y + 1.85,
            this.pos.z + camDir.z * 1.85
          );
          this.morphEclipseMesh.lookAt(this.camera.position);
        }
      }

      // VÓRTICE DE POEIRA & AREIA GIRANDO EM TORNO DO PERSONAGEM (só na superfície do planeta!)
      if (this.morphSandGroup) {
        const showSand = !this.inDeepSpace && !this.inJupiterInterior;
        this.morphSandGroup.visible = showSand;
        if (showSand) {
          this.morphSandGroup.position.copy(this.pos);
          const sandEnv = Math.sin(t * Math.PI);
          const burstBoost = Math.exp(-Math.pow((t - swapT) * 4.5, 2));
          const vortexStr = Math.min(1.0, sandEnv * 1.15 + burstBoost * 0.35);
          const radiusMult = t < swapT
            ? THREE.MathUtils.lerp(1.25, 0.68, THREE.MathUtils.smoothstep(t, 0.0, swapT))
            : THREE.MathUtils.lerp(0.72, 1.55, THREE.MathUtils.smoothstep(t, swapT, 1.0));

          if (this.morphSandPoints && this.morphSandMeta) {
            this.morphSandPointsMat.opacity = vortexStr * 0.85;
            const sAttr = this.morphSandPoints.geometry.attributes.position;
            const sArr = sAttr.array;
            for (let i = 0; i < this.morphSandMeta.length; i++) {
              const m = this.morphSandMeta[i];
              m.a += m.spd * (0.75 + vortexStr * 1.65) * dt;
              m.y = (m.y + m.vy * (0.65 + burstBoost * 1.4) * dt) % m.maxY;
              const hFrac = m.y / m.maxY;
              const rr = m.baseR * radiusMult * (0.76 + hFrac * 0.58);
              sArr[i * 3]     = Math.cos(m.a) * rr;
              sArr[i * 3 + 1] = m.y + 0.06;
              sArr[i * 3 + 2] = Math.sin(m.a) * rr;
            }
            sAttr.needsUpdate = true;
          }

          if (this.morphSandPlumes) {
            for (let i = 0; i < this.morphSandPlumes.length; i++) {
              const pl = this.morphSandPlumes[i];
              pl.a += pl.spd * (0.7 + vortexStr * 1.5) * dt;
              const rr = pl.baseR * radiusMult * (0.82 + burstBoost * 0.35);
              const py = pl.y + Math.sin(elapsed * 3.8 + i) * 0.24 + burstBoost * 0.65;
              pl.sp.position.set(Math.cos(pl.a) * rr, py, Math.sin(pl.a) * rr);
              const sc = pl.scale * (0.78 + vortexStr * 0.65 + burstBoost * 0.52);
              pl.sp.scale.set(sc * 1.35, sc * 0.92, 1);
              pl.sp.material.rotation += pl.spin * dt;
              pl.sp.material.opacity = vortexStr * 0.52;
            }
          }
        }
      }

      if (t >= 1.0) {
        st.active = false;
        this.suitMorphState = null;
        this.suitMorphUniforms.uMorphProg.value = 0.0;
        this.morphHeadPitch = 0;
        this.morphFloatY = 0;
        this.morphArmSpread = 0;
        this.morphRiseCrouch = 0;
        this.morphSwayRoll = 0;
        this.morphSwayPitch = 0;
        setTransformOverlays(0, 0, 1, 0, elapsed);
        if (this.desertUniforms) this.desertUniforms.uMorphGroundProg.value = 0.0;
        if (this.bloodSwirlGroup) this.bloodSwirlGroup.visible = false;
        if (this.morphShardGroup) this.morphShardGroup.visible = false;
        if (this.morphBoltGroup) this.morphBoltGroup.visible = false;
        if (this.morphEclipseMesh) this.morphEclipseMesh.visible = false;
        if (this.morphSandGroup) this.morphSandGroup.visible = false;
        if (this.bloodMorphLight) this.bloodMorphLight.intensity = 0.0;
      }
    }

    // Pré-constrói o Altar Sangrento 3D oculto durante o boot -> ZERO compilação de shader ou congelada ao apertar K!
    _ensureSuitBloodBoneAltar() {
      if (this.suitBloodAltar) return;
      this._spawnSuitBloodBoneAltar(new THREE.Vector3(0, -100, 0), 0, true);
    }

    // Constrói e posiciona no chão o Altar Sangrento 3D: chão vermelho com textura de sangue viscoso + CRÂNIO esculpido e ossos com textura real de osso!
    _spawnSuitBloodBoneAltar(centerPos, yaw, prewarmOnly = false) {
      if (!this.suitBloodAltar) {
        const grp = new THREE.Group();
        grp.name = 'SuitTransformBloodBoneAltar';
        const tl = new THREE.TextureLoader();
        const boneTex = tl.load('textures/fossil_bone_moss.jpg?v=100');
        boneTex.wrapS = boneTex.wrapT = THREE.RepeatWrapping;
        if ('encoding' in boneTex && THREE.sRGBEncoding) boneTex.encoding = THREE.sRGBEncoding;
        const boneNor = tl.load('textures/cliff_side_nor.jpg?v=37');
        boneNor.wrapS = boneNor.wrapT = THREE.RepeatWrapping;

        // 1) CHÃO VERMELHO COM TEXTURA REALISTA DE SANGUE VISCOSO BRILHANTE + VEIOS E RESPINGOS!
        this.suitBloodAltarUniforms = { uTime: { value: 0 }, uAlpha: { value: 1 } };
        const poolGeo = new THREE.CircleGeometry(7.8, 64);
        poolGeo.rotateX(-Math.PI / 2);
        const poolMat = new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
          uniforms: this.suitBloodAltarUniforms,
          vertexShader: 'varying vec2 vUv; varying vec3 vWPos; void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWPos = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }',
          fragmentShader: [
            'uniform float uTime; uniform float uAlpha; varying vec2 vUv; varying vec3 vWPos;',
            'float bh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
            'float bn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(bh(i),bh(i+vec2(1,0)),u.x),mix(bh(i+vec2(0,1)),bh(i+vec2(1,1)),u.x),u.y); }',
            'float bfbm(vec2 p){ float v=0.0, a=0.52; for(int i=0;i<4;i++){ v+=a*bn(p); p=p*2.12+vec2(5.7,3.1); a*=0.48; } return v; }',
            'void main(){',
            '  if (uAlpha < 0.01) discard;',
            '  vec2 c = (vUv - 0.5) * 2.0;',
            '  float r = length(c);',
            '  float ang = atan(c.y, c.x);',
            '  float n1 = bfbm(c * 4.5 + vec2(0.4, -0.3));',
            '  float n2 = bfbm(c * 13.0 + vec2(n1 * 2.0, -uTime * 0.08));',
            '  float splat = sin(ang * 9.0 + n1 * 4.0) * 0.14 + (n1 - 0.5) * 0.42;',
            '  float edge = 1.0 - smoothstep(0.46 + splat, 0.92 + splat, r);',
            '  float droplets = smoothstep(0.68, 0.86, bfbm(c * 18.0)) * (1.0 - smoothstep(0.60, 0.98, r));',
            '  float mask = clamp(edge + droplets * 0.65, 0.0, 1.0);',
            '  if (mask < 0.02) discard;',
            '  // Textura de sangue espesso/viscoso (centro coagulado escuro + bordas vermelho vivo + reflexo úmido!)',
            '  vec3 deepBlood = vec3(0.14, 0.004, 0.006);',
            '  vec3 richBlood = vec3(0.58, 0.015, 0.018);',
            '  vec3 wetShine  = vec3(1.15, 0.22, 0.18);',
            '  vec3 col = mix(deepBlood, richBlood, smoothstep(0.20, 0.85, n2 * 0.7 + (1.0 - r) * 0.35));',
            '  float spec = pow(clamp(n2 * 1.15 - 0.22, 0.0, 1.0), 4.0) * edge;',
            '  col += wetShine * spec * 0.55;',
            '  gl_FragColor = vec4(col, mask * 0.92 * uAlpha);',
            '}',
          ].join('\n'),
        });
        const poolMesh = new THREE.Mesh(poolGeo, poolMat);
        poolMesh.position.y = 0.06;
        poolMesh.renderOrder = 3;
        grp.add(poolMesh);

        // 2) MATERIAL REALISTA DE OSSO (fossil_bone_moss.jpg + normal map + respingo de sangue!)
        const boneMat = new THREE.MeshStandardMaterial({
          map: boneTex, normalMap: boneNor, normalScale: new THREE.Vector2(1.3, 1.3),
          color: new THREE.Color(0xe6d4b8), roughness: 0.72, metalness: 0.05,
        });
        const darkSocketMat = new THREE.MeshStandardMaterial({ color: 0x160304, roughness: 0.9 });

        // 3) CRÂNIO 3D ESCULPIDO SEMI-ENTERRADO NO SANGUE À FRENTE DO PERSONAGEM!
        const buildSkull = (sc) => {
          const sk = new THREE.Group();
          const cran = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 16), boneMat);
          cran.scale.set(0.92, 1.02, 1.12);
          cran.position.set(0, 0.16, -0.02);
          sk.add(cran);
          // Arcada zigomática / maxilar superior + dentes
          const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.22), boneMat);
          jaw.position.set(0, 0.03, 0.12);
          sk.add(jaw);
          for (let ti = -2; ti <= 2; ti++) {
            const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.055, 0.03), boneMat);
            tooth.position.set(ti * 0.042, -0.05, 0.22);
            sk.add(tooth);
          }
          // Órbitas oculares profundas e cavidade nasal escuras!
          for (const s of [-1, 1]) {
            const eye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), darkSocketMat);
            eye.scale.set(1.05, 0.85, 0.65);
            eye.position.set(s * 0.088, 0.13, 0.205);
            sk.add(eye);
            const brow = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.07), boneMat);
            brow.position.set(s * 0.085, 0.205, 0.21);
            brow.rotation.z = -s * 0.18;
            sk.add(brow);
          }
          const nose = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.085, 4), darkSocketMat);
          nose.position.set(0, 0.065, 0.23);
          sk.add(nose);
          sk.scale.setScalar(sc);
          return sk;
        };

        // Crânio principal em destaque no chão ensanguentado + 2 crânios menores semi-enterrados!
        const mainSkull = buildSkull(1.38);
        mainSkull.position.set(0.55, 0.12, 1.25);
        mainSkull.rotation.set(-0.28, -0.62, 0.34);
        grp.add(mainSkull);

        const skull2 = buildSkull(1.05);
        skull2.position.set(-1.35, 0.06, 0.72);
        skull2.rotation.set(0.18, 0.88, -0.45);
        grp.add(skull2);

        // 4) OSSOS E COSTELAS ESPALHADOS E CRAVADOS NO CHÃO SANGRENTO COM TEXTURA REAL DE OSSO!
        const longBoneGeo = new THREE.CylinderGeometry(0.042, 0.052, 0.88, 8, 2);
        const ribGeo = new THREE.TorusGeometry(0.42, 0.036, 7, 16, Math.PI * 0.78);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + 0.35;
          const dist = 1.05 + (i % 4) * 0.72;
          const bm = new THREE.Mesh(i % 2 === 0 ? ribGeo : longBoneGeo, boneMat);
          bm.position.set(Math.cos(a) * dist, 0.08 + (i % 3) * 0.06, Math.sin(a) * dist);
          bm.rotation.set((i % 3 - 1) * 0.55, a + 0.6, (i % 2 ? 0.9 : -0.7));
          bm.scale.setScalar(0.85 + (i % 3) * 0.35);
          bm.castShadow = true;
          bm.receiveShadow = true;
          grp.add(bm);
        }

        this.scene.add(grp);
        this.suitBloodAltar = grp;
      }

      if (prewarmOnly) {
        this.suitBloodAltar.visible = false;
        this.suitBloodAltarTimer = 999;
        return;
      }

      const gy = getGroundHeight(centerPos.x, centerPos.z, centerPos.y);
      this.suitBloodAltar.position.set(centerPos.x, gy + 0.02, centerPos.z);
      this.suitBloodAltar.rotation.set(0, yaw || 0, 0);
      this.suitBloodAltar.visible = true;
      this.suitBloodAltarTimer = 0;
    }

    triggerImpactFrame(duration, strength, worldPos) {
      this.impactFrameDur = Math.max(0.06, duration || 0.095);
      this.impactFrameTimer = this.impactFrameDur;
      this.impactFrameStrength = THREE.MathUtils.clamp(strength || 1.0, 0.5, 1.5);
      this.hitStopTimer = Math.max(this.hitStopTimer || 0, 0.052);
      this.stretchBurst = Math.max(this.stretchBurst || 0, 0.85 * this.impactFrameStrength);
      if (worldPos && this.camera) {
        const p = worldPos.clone().project(this.camera);
        if (p.z < 1.0 && p.z > -1.0) {
          this.impactScreenPos.set(
            THREE.MathUtils.clamp(p.x * 0.5 + 0.5, 0.15, 0.85),
            THREE.MathUtils.clamp(p.y * 0.5 + 0.5, 0.15, 0.85)
          );
        } else {
          this.impactScreenPos.set(0.5, 0.5);
        }
      }
    }

    getRockDestructCallbacks() {
      if (this._rockDestructCbs) return this._rockDestructCbs;
      this._rockDestructCbs = {
        onImpactFrame: (dur, strength, pos) => {
          this.triggerImpactFrame(dur, strength, pos);
        },
        onRockBreachFX: (pos, dir, scale, isExit) => {
          const s = THREE.MathUtils.clamp(scale || 1.2, 0.7, 2.8);
          if (this.flightFX) {
            this.flightFX.triggerCinematicLanding(pos, s * (isExit ? 1.25 : 0.85));
            if (isExit && this.flightFX.triggerSupersonic2Boom && dir) {
              this.flightFX.triggerSupersonic2Boom(pos, dir);
            }
          }
          // Onda de choque refrativa cinematográfica + micro hit-stop pesado no impacto da rocha!
          if (this.triggerPulseShock) {
            this.triggerPulseShock(isExit ? 1.48 : 1.05, isExit ? 0.34 : 0.26, pos);
          }
          if (!this.isLaserFiring) {
            this.hitStopTimer = Math.max(this.hitStopTimer || 0, isExit ? 0.055 : 0.032);
            this.rockBreachWakeTimer = Math.max(this.rockBreachWakeTimer || 0, isExit ? 2.85 : 1.45);
            this.rockBreachWakeMax = 2.85;
          }
          if (this.laserFX && this.laserFX.playHeavyLanding) {
            this.laserFX.playHeavyLanding(Math.min(1.45, s * 0.92));
          }
          this.shakeTrauma = Math.max(this.shakeTrauma, isExit ? 1.45 : 1.02);
          this.landFovKick = Math.min(this.landFovKick || 0, isExit ? -7.2 : -4.2);
        },
        onRockInsideTick: (pos) => {
          this.shakeTrauma = Math.max(this.shakeTrauma, 0.68);
          this.rockBreachWakeTimer = Math.max(this.rockBreachWakeTimer || 0, 1.85);
          if (this.flightFX && this.flightFX.spawnRunDust) {
            this.flightFX.spawnRunDust(pos, this.vel, true);
          }
        },
        onRockCollapse: (pos, scale) => {
          const s = THREE.MathUtils.clamp(scale || 1.5, 0.8, 3.0);
          if (this.flightFX) this.flightFX.triggerCinematicLanding(pos, s * 1.35);
          if (this.triggerPulseShock) {
            this.triggerPulseShock(1.60, 0.44, pos);
          }
          if (this.laserFX) {
            if (this.laserFX.stampLandingCrater) this.laserFX.stampLandingCrater(pos, s * 1.08);
            if (this.laserFX.playHeavyLanding) this.laserFX.playHeavyLanding(1.45);
          }
          const camD = this.camera ? this.camera.position.distanceTo(pos) : 20;
          const prox = THREE.MathUtils.clamp(1.0 - camD / 180, 0.28, 1.0);
          // Breve pulso de câmera lenta cinematográfica no instante em que a rocha parte e começa a despencar!
          if (prox > 0.32) {
            this.landingSlowMoTimer = Math.max(this.landingSlowMoTimer || 0, 0.34);
          }
          this.shakeTrauma = Math.max(this.shakeTrauma, 1.48 * prox);
          this.landFovKick = Math.min(this.landFovKick || 0, -5.0 * prox);
        },
        onChunkGroundImpact: (hitPos, impactScale) => {
          const s = THREE.MathUtils.clamp(impactScale || 1.0, 0.65, 2.8);
          // Levanta GRANDE nuvem de poeira e areia + abre BURACO / CRATERA REAL + onda de choque no impacto dos blocos no chão!
          if (this.flightFX) this.flightFX.triggerCinematicLanding(hitPos, s * 1.12);
          if (this.triggerPulseShock && s >= 0.85) {
            this.triggerPulseShock(Math.min(1.22, 0.58 * s), 0.28, hitPos);
          }
          if (this.laserFX) {
            if (this.laserFX.stampLandingCrater) this.laserFX.stampLandingCrater(hitPos, s * 0.96);
            if (this.laserFX.playHeavyLanding) this.laserFX.playHeavyLanding(Math.min(1.35, s * 0.72));
          }
          const camD = this.camera ? this.camera.position.distanceTo(hitPos) : 30;
          const prox = THREE.MathUtils.clamp(1.0 - camD / 160, 0.16, 1.0);
          this.shakeTrauma = Math.max(this.shakeTrauma, 0.95 * s * prox);
        },
      };
      return this._rockDestructCbs;
    }

    animate() {
      requestAnimationFrame(this.animate);
      const rawDt = this.clock.getDelta();
      // Micro Hit-Stop + Slow-Mo cinematográfico no Impact Frame do pouso ou quebra de rochas!
      let timeScale = 1.0;
      if (this.hitStopTimer > 0) {
        this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
        timeScale = 0.14;
      } else if ((this.landingSlowMoTimer || 0) > 0) {
        this.landingSlowMoTimer = Math.max(0, this.landingSlowMoTimer - rawDt);
        const smFrac = 1.0 - THREE.MathUtils.clamp(this.landingSlowMoTimer / 0.24, 0, 1);
        timeScale = THREE.MathUtils.lerp(0.36, 1.0, smFrac * smFrac);
      }
      if (this.impactFrameTimer > 0) {
        this.impactFrameTimer = Math.max(0, this.impactFrameTimer - rawDt);
      }
      const dt = Math.min(rawDt, 0.05) * timeScale;
      const elapsed = this.clock.elapsedTime;

      // =========================================================================
      // MODO MENU PRINCIPAL SEPARADO DO MAPA (renderiza SOMENTE o Estúdio Dark!)
      // ZERO deserto, ZERO vulcão, ZERO Júpiter, ZERO pós-processamento -> 60-144 FPS!
      // =========================================================================
      if (this.menuMode || !this.worldInitialized) {
        this.restoreProceduralBones();
        if (this.mixer) this.mixer.update(dt);
        if (this.heroRoot) {
          this.heroRoot.position.set(0, 0, 0);
          this.heroRoot.rotation.set(0, Math.PI, 0);
          this.heroRoot.visible = true;
          this.heroRoot.updateMatrixWorld(true);
        }
        if (this.activeAnimName && this.activeAnimName !== 'Idle' && this.actions && this.actions.Idle) {
          this.playAnim('Idle', 0.22);
        }
        // Capa física suave no estúdio do menu caso o usuário escolha o Traje Sombrio nas Configurações!
        if (this.activeCapeSims && this.activeCapeSims.length > 0) {
          const zPos = this._menuZeroPos || (this._menuZeroPos = new THREE.Vector3(0, 0, 0));
          const zVel = this._menuZeroVel || (this._menuZeroVel = new THREE.Vector3(0, 0, 0));
          const mFwd = this._menuFwd || (this._menuFwd = new THREE.Vector3(0, 0, -1));
          const mRgt = this._menuRgt || (this._menuRgt = new THREE.Vector3(1, 0, 0));
          for (let i = 0; i < this.activeCapeSims.length; i++) {
            this.activeCapeSims[i].externalCapsules = null;
            this.activeCapeSims[i].stormTurbulence = 0.08;
            this.activeCapeSims[i].update(dt, zPos, zVel, mFwd, mRgt, 0.0, false, 0, 0);
          }
        }
        // Câmera do Estúdio do Menu: personagem na DIREITA de costas mostrando o símbolo vermelho com paralaxe fluida!
        if (this.menuCamera && this.menuScene) {
          const pX = (this.menuMouseX || 0) * 0.14 + Math.sin(elapsed * 0.72) * 0.028;
          const pY = -(this.menuMouseY || 0) * 0.07 + Math.cos(elapsed * 0.54) * 0.020;
          const tx = -0.62 + pX;
          const ty = 1.46 + pY;
          this.menuCamera.position.x = THREE.MathUtils.lerp(this.menuCamera.position.x, tx, 1 - Math.exp(-6.5 * dt));
          this.menuCamera.position.y = THREE.MathUtils.lerp(this.menuCamera.position.y, ty, 1 - Math.exp(-6.5 * dt));
          this.menuCamera.position.z = 2.22;
          this.menuCamera.lookAt(-0.54 + pX * 0.30, 1.38 + pY * 0.40, 0);
          if (this.menuStudioRim) {
            this.menuStudioRim.intensity = 8.4 + Math.sin(elapsed * 2.3) * 0.65;
          }
          this.renderer.render(this.menuScene, this.menuCamera);
        }
        this.frameCount++;
        return;
      }

      // 1) Restaura overrides procedurais ANTES do mixer (garante ZERO giro acumulado na cabeça!)
      this.restoreProceduralBones();
      if (this.mixer) this.mixer.update(dt);

      // 2) Física de movimento + Câmera (antes do Laser para raycast usar câmera já enquadrada no ombro!)
      this.isLaserFiring = Boolean((this.keys['KeyL'] || this.laserMouseHeld || this.laserToggle) && this.actionLockTimer <= 0);

      // Transições suaves do laser: balanço fluido da capa + tremor de câmera + ONDA RÁPIDA DE DISTORÇÃO EM VOLTA TIPO IMPACTO!
      if (this.isLaserFiring !== this.prevLaserFiring) {
        _heroFwd.set(Math.sin(this.heroYaw), 0, Math.cos(this.heroYaw)).normalize();
        for (let i = 0; i < this.activeCapeSims.length; i++) {
          if (this.isLaserFiring) this.activeCapeSims[i].triggerImpulse(2.6, 4.4, _heroFwd);
          else this.activeCapeSims[i].triggerImpulse(2.0, -3.2, _heroFwd);
        }
        if (this.isLaserFiring) {
          this.triggerPulseShock(1.22, 0.28, this.pos);
          this.shakeTrauma = Math.max(this.shakeTrauma, 0.56);
        } else {
          this.shakeTrauma = Math.max(this.shakeTrauma, 0.36);
        }
        this.prevLaserFiring = this.isLaserFiring;
      }
      this.updatePhysics(dt);

      // ESTICADA CINEMATOGRÁFICA DE TELA ao ativar o voo rápido (burst + warp sustentado + kick de FOV)
      {
        const flySpdNow = this.isFlying ? this.vel.length() : 0;
        const flyFastNow = this.isFlying && (flySpdNow > 24 || this.activeAnimName === 'Flight_Fast');
        if (flyFastNow && !this.wasFlyFast) {
          this.stretchBurst = 1.0;
          this.shakeTrauma = Math.max(this.shakeTrauma, 0.5);
        }
        this.wasFlyFast = flyFastNow;
        this.stretchBurst = Math.max(0, this.stretchBurst - dt * 1.25);
        const sustained = flyFastNow ? THREE.MathUtils.clamp((flySpdNow - 20) / 28, 0, 1) * 0.5 : 0;
        // Correndo no chão: esticada suave de velocidade (sprint ~0.32)
        const gRunSpd = !this.isFlying ? Math.hypot(this.vel.x, this.vel.z) : 0;
        const groundRun = THREE.MathUtils.clamp((gRunSpd - 6.0) / 5.4, 0, 1) * 0.32;
        this.stretchSmooth = THREE.MathUtils.lerp(this.stretchSmooth, Math.max(sustained, groundRun), 1 - Math.exp(-3.2 * dt));
      }
      this.updateCamera(dt);

      // 3) Olhar Tático + Postura de Laser + Pés firmes no solo (pula grounding de pé quando voando ou montado!)
      this.applyProceduralPose(dt);
      this.heroRoot.updateMatrixWorld(true);
      const isMountedAny = Boolean((this.dragonSystem && this.dragonSystem.isMounted) || (this.horseSystem && this.horseSystem.isMounted));
      if (!this.isFlying && !isMountedAny) {
        this.updateFootGrounding(dt);
      }

      // 4) Laser Cinemático Vermelho/Preto + Raios nos olhos + Rastro no chão + Poeira + Fagulhas!
      this.updateLaser(dt);

      // 5) Rastro Cinematográfico do Voo saindo EXATAMENTE das 2 Mãos e 2 Pés (mesmo de ponta-cabeça 360°!)
      _heroFwd.set(Math.sin(this.heroYaw), 0, Math.cos(this.heroYaw)).normalize();
      _heroRight.set(-Math.cos(this.heroYaw), 0, Math.sin(this.heroYaw)).normalize();
      if (this.flightFX) {
        if (!this._limbWorldCache) {
          this._limbWorldCache = {
            leftHand: new THREE.Vector3(),
            rightHand: new THREE.Vector3(),
            leftFoot: new THREE.Vector3(),
            rightFoot: new THREE.Vector3(),
            torso: new THREE.Vector3(),
            bodyUp: new THREE.Vector3(0, 1, 0),
          };
        }
        const lc = this._limbWorldCache;
        lc.bodyUp.copy(this.isFlying ? this._flyUp : _axisY);
        const bRight = this.isFlying ? this._flyRight : _heroRight;
        if (this.leftHandBone) this.leftHandBone.getWorldPosition(lc.leftHand);
        else lc.leftHand.copy(this.pos).addScaledVector(bRight, -0.36).addScaledVector(lc.bodyUp, 1.15);

        if (this.rightHandBone) this.rightHandBone.getWorldPosition(lc.rightHand);
        else lc.rightHand.copy(this.pos).addScaledVector(bRight, 0.36).addScaledVector(lc.bodyUp, 1.15);

        const lFootRef = this.leftToeBone || this.leftFootBone;
        if (lFootRef) lFootRef.getWorldPosition(lc.leftFoot);
        else lc.leftFoot.copy(this.pos).addScaledVector(bRight, -0.18).addScaledVector(lc.bodyUp, 0.08);

        const rFootRef = this.rightToeBone || this.rightFootBone;
        if (rFootRef) rFootRef.getWorldPosition(lc.rightFoot);
        else lc.rightFoot.copy(this.pos).addScaledVector(bRight, 0.18).addScaledVector(lc.bodyUp, 0.08);

        if (this.spine2Bone || this.spine1Bone) (this.spine2Bone || this.spine1Bone).getWorldPosition(lc.torso);
        else lc.torso.copy(this.pos).addScaledVector(lc.bodyUp, 0.95);

        this.flightFX.update(dt, this.pos, this.vel, bRight, this.isFlying, () => {
          // Callback de PARADA BRUSCA NO AR: estremece levemente a câmera e joga a capa suavemente no vento!
          this.shakeTrauma = Math.max(this.shakeTrauma, 0.52);
          for (let i = 0; i < this.activeCapeSims.length; i++) {
            this.activeCapeSims[i].triggerImpulse(3.8, -3.0, _heroFwd);
          }
        }, lc, this.camera.position, this.super2Blend || 0, this.spaceBlend || 0);
        // Efeito desfoque limpo nas pernas correndo (pula completamente voando ou montado no dragão/cavalo!)
        if (this.flightFX.updateLegRunBlur && !this.isFlying && !isMountedAny) {
          this.flightFX.updateLegRunBlur(dt, lc.leftFoot, lc.rightFoot, this.pos, this.vel, this.isGrounded && !this.isFlying, lc.leftHand, lc.rightHand);
        }
      }

      // 5B) Cavalo do Herói & Dragão Colossal Invocável [N] (com Montaria & Voo 3ª Pessoa sem tremor!)
      if (this.dragonSystem) {
        this.dragonSystem.update(dt, elapsed, this.pos, this._dragonRideInput);
        if (this.dragonSystem.isMounted && this.dragonSystem.getRiderSeatTransform) {
          this.dragonSystem.getRiderSeatTransform(this.pos);
          this.pos.y -= 0.96;
          this.heroYaw = this.dragonSystem.yaw;
          this.vel.copy(this.dragonSystem.vel);
          this.applyHeroTransform();
          // Inclinação sutil acompanhando o pitch/roll do dorso do dragão em voo!
          if (this.heroRoot && this.dragonSystem.isMountedFlying) {
            this.heroRoot.rotation.order = 'YXZ';
            this.heroRoot.rotation.set(
              (this.dragonSystem.pitchSmooth || 0) * 0.55,
              this.heroYaw,
              (this.dragonSystem.bankRoll || 0) * 0.55
            );
          }
        }
      }
      if (this.horseSystem) {
        this.horseSystem.update(dt, elapsed, this.pos, this.heroYaw, this._horseRideInput, this._limbWorldCache);
        // Sincroniza a posição do cavaleiro no MESMO frame pós-update do cavalo -> ZERO lag de 1 frame e ZERO tremor cavalgando!
        if (this.horseSystem.isMounted && this.horseSystem.getSaddleTransform) {
          this.horseSystem.getSaddleTransform(this.pos);
          this.pos.y -= 0.93;
          this.heroYaw = this.horseSystem.yaw;
          this.vel.copy(this.horseSystem.vel);
          this.applyHeroTransform();
        }
      }
      if (this.summonHandSprite && this.summonHandLight) {
        const sh = this.summonHandBlend || 0;
        if (sh > 0.02 && this._limbWorldCache) {
          this.summonHandSprite.visible = true;
          this.summonHandSprite.position.copy(this._limbWorldCache.rightHand);
          const pulse = 0.42 + 0.14 * Math.sin(elapsed * 14.0);
          this.summonHandSprite.scale.setScalar(pulse * sh);
          this.summonHandSprite.material.opacity = sh * 0.92;
          this.summonHandLight.position.copy(this._limbWorldCache.rightHand);
          this.summonHandLight.intensity = sh * 4.5;
        } else {
          this.summonHandSprite.visible = false;
          this.summonHandLight.intensity = 0;
        }
      }

      // 5A) Poeira rochosa saindo e SEGUINDO o player ao atravessar rocha, dissipando suavemente no ar!
      if ((this.rockBreachWakeTimer || 0) > 0 && this.desertWorld && this.desertWorld.spawnDustPlume) {
        this.rockBreachWakeTimer = Math.max(0, this.rockBreachWakeTimer - dt);
        this._breachWakeEmit = (this._breachWakeEmit || 0) + dt;
        const wakeFrac = THREE.MathUtils.clamp(this.rockBreachWakeTimer / (this.rockBreachWakeMax || 2.85), 0, 1);
        const interval = THREE.MathUtils.lerp(0.085, 0.036, wakeFrac);
        if (this._breachWakeEmit >= interval && wakeFrac > 0.03) {
          this._breachWakeEmit = 0;
          const vSpd = this.vel.length();
          const backDir = vSpd > 0.8 ? _physCamDir3D.copy(this.vel).normalize().negate() : _physCamDir3D.copy(_heroFwd).negate();
          const spawnP = _physCamUp3D.copy(this.pos);
          spawnP.y += 0.95;
          spawnP.addScaledVector(backDir, 0.85 + Math.random() * 0.9);
          spawnP.x += (Math.random() - 0.5) * 1.1;
          spawnP.y += (Math.random() - 0.5) * 0.9;
          spawnP.z += (Math.random() - 0.5) * 1.1;
          // Herda parte da velocidade do player para a poeira segui-lo em esteira e depois desacelerar/dissipar!
          const dustVel = this.vel.clone().multiplyScalar(0.32 * wakeFrac)
            .add(new THREE.Vector3((Math.random() - 0.5) * 3.8, 1.2 + Math.random() * 2.4, (Math.random() - 0.5) * 3.8));
          this.desertWorld.spawnDustPlume(
            spawnP,
            dustVel,
            1.35 + wakeFrac * 1.2,
            5.2 + wakeFrac * 3.8,
            1.45 + wakeFrac * 1.05,
            0.56 * wakeFrac,
            0xd4a478
          );
        }
      }

      // 5B) Dano nos Tornados de Júpiter & Regeneração Orgânica + Sequência de Equipar/Alternar Traje!
      this.updateTornadoDamageAndRegen(dt, elapsed);
      this.updateSuitEquipMorph(dt, elapsed);

      // 6) Física Real Verlet + Colisão Corporal na Capa + Colisão com o Dorso/Garupa do Cavalo quando montado!
      if (this.activeCapeSims.length > 0) {
        const gY = getGroundHeight(this.pos.x, this.pos.z, this.pos.y);
        const laserPwr = this.laserFX ? this.laserFX.intensity : 0;
        if (!this._capeHorseCols) this._capeHorseCols = [];
        let mountCols = null;
        if (this.dragonSystem && this.dragonSystem.isMounted && this.dragonSystem.getCapeDragonColliders) {
          mountCols = this.dragonSystem.getCapeDragonColliders(this._capeHorseCols);
        } else if (this.horseSystem && this.horseSystem.isMounted && this.horseSystem.getCapeHorseColliders) {
          mountCols = this.horseSystem.getCapeHorseColliders(this._capeHorseCols);
        }
        const capeStormTurb = Math.max((this.stormIntensity || 0) * 0.42, this.tornadoIntensity || 0);
        const capeFlyMode = this.isFlying || Boolean(this.dragonSystem && this.dragonSystem.isMounted && this.dragonSystem.isMountedFlying);
        for (let i = 0; i < this.activeCapeSims.length; i++) {
          this.activeCapeSims[i].externalCapsules = (mountCols && mountCols.length > 0) ? mountCols : null;
          this.activeCapeSims[i].stormTurbulence = capeStormTurb;
          this.activeCapeSims[i].update(dt, this.pos, this.vel, _heroFwd, _heroRight, gY, capeFlyMode, this.flightCurve, laserPwr);
        }
      }

      this.updateFXAndHUD(dt, elapsed);

      // 7) Pós-processamento: Bloom Controlado + Warp Super Zoom + Distorção sutil de aceleração (LIMPO no dragão para nitidez máxima!)
      if (this.heatAura) {
        const onDragonPost = Boolean(this.dragonSystem && this.dragonSystem.isMounted);
        const laserBoost = this.laserFX ? this.laserFX.intensity : 0;
        const s2Boost = onDragonPost ? 0 : (this.super2Blend || 0);
        const groundSpd = (!this.isFlying && !onDragonPost) ? Math.hypot(this.vel.x, this.vel.z) : 0;
        const prevGSpd = this._prevRunSpd || 0;
        const rawRunAccel = (!onDragonPost && !this.isFlying && this.isGrounded)
          ? THREE.MathUtils.clamp((groundSpd - prevGSpd) / Math.max(0.01, dt) / 14.0 + Math.max(0, (groundSpd - 8.0) / 10.0) * 0.45, 0, 1)
          : 0;
        this._prevRunSpd = groundSpd;
        this.runAccelSmooth = THREE.MathUtils.lerp(this.runAccelSmooth || 0, rawRunAccel, 1 - Math.exp(-7.5 * dt));

        let speedBoost = 0;
        const dSupPost = (onDragonPost && this.dragonSystem.isMountedFlying) ? (this.dragonSystem.superBlend || 0) : 0;
        const dDivePost = (onDragonPost && this.dragonSystem.isMountedFlying) ? (this.dragonSystem.diveTuckBlend || 0) : 0;
        const dPulsePost = (onDragonPost && this.dragonSystem.isMountedFlying) ? (this.dragonSystem.superBoostPulse || 0) : 0;
        if (onDragonPost) {
          const dAirSpd = this.dragonSystem.isMountedFlying ? (this.dragonSystem.airSpeed || 0) : 0;
          speedBoost = THREE.MathUtils.clamp((dAirSpd - 34.0) / 72.0, 0, 0.36) + dSupPost * 0.48 + dDivePost * 0.26;
        } else {
          speedBoost = this.isFlying
            ? THREE.MathUtils.clamp((this.vel.length() - 20) / 28, 0, 0.85) + s2Boost * 0.45
            : THREE.MathUtils.clamp((groundSpd - 6.0) / 5.5, 0, 0.55);
        }
        // Bloom extremamente controlado na Área Calma/Júpiter para não lavar escamas nem cegar o céu dourado
        const jupCalmBloom = (this.jupiterAtmo && this.jupiterAtmo.calmCloudBloom) ? Math.min(0.11, this.jupiterAtmo.calmCloudBloom * 0.32) : 0;
        const bloomBoost = Math.max(jupCalmBloom, laserBoost, (!onDragonPost && this.isFlying) ? speedBoost * 0.42 + s2Boost * 0.30 : (dSupPost * 0.28 + dPulsePost * 0.32));
        const stretchTotal = onDragonPost
          ? Math.min(0.95, this.stretchSmooth * 0.15 + this.stretchBurst * 0.95 + dSupPost * 0.52 + dDivePost * 0.34 + dPulsePost * 0.65)
          : Math.max(this.stretchSmooth, this.stretchBurst * 1.2, s2Boost * 0.88);
        if (this.heatAura.setImpactFrame) {
          const impFrac = this.impactFrameTimer > 0 ? THREE.MathUtils.clamp(this.impactFrameTimer / Math.max(0.05, this.impactFrameDur), 0, 1) : 0;
          this.heatAura.setImpactFrame(impFrac, this.impactScreenPos.x, this.impactScreenPos.y);
        }
        if (this.heatAura.setZoomWarp) {
          const warpZ = (this.solarZoom && this.solarZoom.active) ? (this.solarZoom.warpSpeed || 0) : 0;
          this.heatAura.setZoomWarp(warpZ, this.runAccelSmooth || 0);
        }
        // Distorção visível de vento no voo + Onda de choque rápida em volta (Laser / Pancada de vento do Re-impulso!)
        if (this.heatAura.setShockAndWind) {
          let pulseProg = 0;
          let pulseStr = 0;
          if ((this.pulseShockTimer || 0) > 0) {
            this.pulseShockTimer = Math.max(0, this.pulseShockTimer - rawDt);
            const durS = Math.max(0.08, this.pulseShockDur || 0.28);
            pulseProg = 1.0 - (this.pulseShockTimer / durS);
            pulseStr = this.pulseShockStrength || 1.0;
          } else {
            this.pulseShockStrength = 0;
          }
          const dFlyAirSpd = (onDragonPost && this.dragonSystem && this.dragonSystem.isMountedFlying) ? (this.dragonSystem.airSpeed || 0) : 0;
          const krazDist = this.krazothBoss ? (this.krazothBoss.wakeDistort || 0) : 0;
          const flyWindDist = Math.max(krazDist, (!this.menuMode && onDragonPost && dFlyAirSpd > 14)
            ? THREE.MathUtils.clamp((dFlyAirSpd - 14.0) / 44.0, 0, 0.72) + dSupPost * 0.38 + dDivePost * 0.28
            : ((!onDragonPost && !this.menuMode && this.isFlying)
              ? THREE.MathUtils.clamp((this.vel.length() - 6.0) / 26.0, 0, 1.0) * 0.88 + s2Boost * 0.36
              : 0.0));
          const pc = this.pulseShockCenter || { x: 0.5, y: 0.5 };
          this.heatAura.setShockAndWind(pulseProg, pulseStr, pc.x, pc.y, flyWindDist);
        }
        if (this.heatAura.setBodyHeat) {
          const isHumanVis = (this.currentCharId === 'hero_scarred' || this.currentCharId === 'hero_original') && this.heroRoot && this.heroRoot.visible;
          const elecHeat = this.lightningAfterglow || 0;
          const heatLevel = isHumanVis
            ? THREE.MathUtils.clamp(
                (this.currentCharId === 'hero_scarred' ? Math.max(0.75, this.bodyDamage) : this.bodyDamage * 0.90) + (this.regenActive ? 0.35 : 0.0) + elecHeat * 0.85,
                0.0, 1.0
              )
            : (elecHeat * 0.45);
          this.heatAura.setBodyHeat(heatLevel, this.camera.position.distanceTo(this.pos));
        }
        this.heatAura.renderSceneWithHeatMirage(dt, this.scene, this.camera, this.pos, Math.max(laserBoost, speedBoost), bloomBoost, stretchTotal);
      } else {
        this.renderer.render(this.scene, this.camera);
      }

      // Resolução adaptativa rápida desde os primeiros quadros
      this.frameCount++;
      if (this.frameCount > 4) this.updateAdaptiveResolution(rawDt);
    }
  }

  function angleDelta(a, b) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }

  function lerpAngle(a, b, t) {
    return a + angleDelta(a, b) * t;
  }

  window.addEventListener('DOMContentLoaded', () => {
    new HeroIslandApp();
  });
})();
