// =========================================================================
// MONUMENTAL LIVING DESERT WORLD BUILDER (v37)
// - Formações rochosas VARIADAS e orgânicas (ZERO floresta de cones pontudos!):
//   * Mesas/Buttes Monument-Valley de topo plano em degraus (120m -> 950m+)
//   * Maciços rochosos em camadas e blocos escarpados (150m -> 1100m+)
//   * Arcos naturais gigantes de arenito (como ponte natural de pedra!)
//   * Monólitos erodidos de topo arredondado & Pilares de cânion caminháveis
//   * 240+ rochas/matacões espalhados meio afundados e empoeirados na areia
// - Flora Viva do Deserto em regiões orgânicas (texturas realistas + vento):
//   * Cactos Saguaro canelados (pequenos 1.2m até COLOSSAIS 6m..11.5m maiores que o player!)
//   * Cactos Palma / Figueira-da-índia (Opuntia) com brotos
//   * 900+ tufos de grama dourada do deserto e 240+ arbustos animados pelo vento
//   * Poeira de areia na cor exata do chão grudada na base de cactos, gramas e rochas
// - Sombras realistas profundas atrás das rochas + customDepthMaterial para grama/arbustos
// - Neblina Volumétrica por Altura + Distância + In-Scattering Solar (ZERO névoa uniforme!)
// =========================================================================
(function () {
  'use strict';

  const _dwTmpFlyDir = new THREE.Vector3();
  const _dwTmpPrevPos = new THREE.Vector3();
  const _dwTmpProbePos = new THREE.Vector3();
  const _dwTmpSegStart = new THREE.Vector3();
  const _dwTmpSegVec = new THREE.Vector3();
  const _dwTmpSegDir = new THREE.Vector3();
  const _dwTmpBackStart = new THREE.Vector3();

  function seededRand(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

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

  function fbm2(x, y, octaves) {
    let v = 0, amp = 0.5, freq = 1.0;
    for (let i = 0; i < octaves; i++) {
      v += amp * noise2(x * freq, y * freq);
      freq *= 2.07;
      amp *= 0.5;
    }
    return v;
  }

  // Merge simples de BufferGeometries compatíveis (position, normal, uv, color) sem depender de BufferGeometryUtils!
  function mergeGeometriesSimple(geos) {
    let totalVerts = 0;
    let totalIdx = 0;
    const prepped = geos.map((g) => (g.index ? g : g));
    for (let i = 0; i < prepped.length; i++) {
      const g = prepped[i];
      totalVerts += g.attributes.position.count;
      totalIdx += g.index ? g.index.count : g.attributes.position.count;
    }
    const pos = new Float32Array(totalVerts * 3);
    const norm = new Float32Array(totalVerts * 3);
    const uv = new Float32Array(totalVerts * 2);
    const col = new Float32Array(totalVerts * 3);
    const idx = new Uint32Array(totalIdx);
    let vOff = 0, iOff = 0;
    for (let i = 0; i < prepped.length; i++) {
      const g = prepped[i];
      const pA = g.attributes.position;
      const nA = g.attributes.normal;
      const uA = g.attributes.uv;
      const cA = g.attributes.color;
      pos.set(pA.array, vOff * 3);
      if (nA) norm.set(nA.array, vOff * 3);
      if (uA) uv.set(uA.array, vOff * 2);
      if (cA) col.set(cA.array, vOff * 3);
      else col.fill(1.0, vOff * 3, (vOff + pA.count) * 3);
      if (g.index) {
        const ia = g.index.array;
        for (let k = 0; k < ia.length; k++) idx[iOff + k] = ia[k] + vOff;
        iOff += ia.length;
      } else {
        for (let k = 0; k < pA.count; k++) idx[iOff + k] = vOff + k;
        iOff += pA.count;
      }
      vOff += pA.count;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    return out;
  }

  // 1) MESA / BUTTE MONUMENT-VALLEY (base ampla de talude + paredão vertical em degraus + topo plano/irregular — 100% fechada, ZERO rasgo/cone!)
  function buildSteppedMesaGeometry(radSegs, hSegs, seed) {
    const geo = new THREE.CylinderGeometry(0.56, 1.12, 1.0, radSegs, hSegs, false);
    geo.translate(0, 0.5, 0);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const lobeA = 3 + (seed % 3);
    const lobeB = 5 + (seed % 4);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r0 = Math.hypot(x, z);
      const ang = Math.atan2(z, x);

      // Perfil SUPER VOLUMÉTRICO de Butte/Mesa: talude esculpido -> paredões com degraus salientes profundos -> contrafortes -> platô!
      let prof;
      if (y < 0.34) {
        const t = y / 0.34;
        const step0 = Math.sin(t * Math.PI * 2.0) * 0.065;
        prof = 1.28 - 0.54 * (t * t * (3 - 2 * t)) + step0;
      } else if (y < 0.88) {
        const t = (y - 0.34) / 0.54;
        // Degraus geológicos de arenito bem marcados e saliências angulares 3D reais!
        const bench = Math.sin(t * Math.PI * 5.0) * 0.095 + Math.cos(t * Math.PI * 9.0 + seed) * 0.042;
        const shelf = (Math.floor(t * 4.0) / 4.0) * -0.09;
        prof = 0.74 - t * 0.10 + bench + shelf;
      } else {
        const t = (y - 0.88) / 0.12;
        prof = 0.58 - t * 0.06;
      }

      const shape = 0.78 + 0.24 * Math.cos(ang * lobeA + seed) + 0.14 * Math.sin(ang * lobeB - seed * 1.7);
      // Contrafortes verticais angulares e fendas profundas na silhueta real da rocha!
      const buttress = Math.max(0.0, Math.cos(ang * 7.0 + seed * 1.3 + Math.sin(y * 4.0) * 0.35)) * 0.16 * (1.0 - y * 0.45);
      const flute = Math.sin(ang * 13.0 + fbm2(ang * 1.9 + seed, y * 3.5, 2) * 2.4) * 0.088;
      const strata = Math.sin(y * 28.0 + noise2(ang * 2.6, y * 5.2) * 1.8) * 0.068;
      const crag = (fbm2(Math.cos(ang) * 2.4 + seed * 2.3, Math.sin(ang) * 2.4 + y * 4.5, 3) - 0.5) * 0.34;

      if (r0 < 1e-4) {
        if (y > 0.5) {
          const topCenterY = 1.0 + (fbm2(seed * 1.7, -seed * 1.3, 2) - 0.5) * 0.055;
          pos.setXYZ(i, 0, topCenterY, 0);
        } else {
          pos.setXYZ(i, 0, 0, 0);
        }
      } else {
        const rad = Math.max(0.14, prof * (shape + buttress + flute + strata + crag));
        const topRelief = y > 0.995
          ? (fbm2(Math.cos(ang) * 2.0 + seed, Math.sin(ang) * 2.0 - seed, 2) - 0.5) * 0.065
          : 0;
        pos.setXYZ(i, (x / r0) * rad, y + topRelief, (z / r0) * rad);
      }

      const ao = THREE.MathUtils.clamp(0.40 + y * 0.34 + flute * 2.2 + strata * 1.8 + crag * 0.55, 0.22, 1.0);
      colors[i * 3] = ao; colors[i * 3 + 1] = ao; colors[i * 3 + 2] = ao;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }

  // 2) MACIÇO ROCHOSO EM BLOCOS & OMBROS ASSIMÉTRICOS (como Referência 4 atrás dos cactos — zero cone!)
  function buildBlockyMassifGeometry(radSegs, hSegs, seed) {
    const subParts = [];
    const rng = seededRand(seed * 7919 + 41);
    const nBlocks = 4;
    for (let b = 0; b < nBlocks; b++) {
      const g = new THREE.CylinderGeometry(0.42 + rng() * 0.20, 0.78 + rng() * 0.32, 1.0, Math.max(10, Math.floor(radSegs * 0.7)), Math.max(7, Math.floor(hSegs * 0.75)), false);
      g.translate(0, 0.5, 0);
      const hScale = b === 0 ? 1.0 : (0.50 + rng() * 0.38);
      const ox = b === 0 ? 0 : (rng() - 0.5) * 0.88;
      const oz = b === 0 ? 0 : (rng() - 0.5) * 0.88;
      const rScale = b === 0 ? 0.80 : (0.44 + rng() * 0.32);
      const pos = g.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const r0 = Math.hypot(x, z);
        const ang = Math.atan2(z, x);
        // Bloco escalonado volumétrico com lajes salientes e fendas esculpidas!
        const tier = Math.floor(y * 6.0) * 0.048 + Math.sin(y * 26.0 + b) * 0.045;
        const blocky = 0.82 + 0.24 * Math.cos(ang * 4.0 + seed + b * 1.9) + 0.14 * Math.sin(ang * 7.0 - b);
        const crag = (fbm2(Math.cos(ang) * 2.6 + seed + b * 3, Math.sin(ang) * 2.6 + y * 4.8, 3) - 0.5) * 0.42;
        const sc = rScale * Math.max(0.28, blocky + crag - tier);
        const nx = ox + x * sc;
        const nz = oz + z * sc;
        const ny = y < 0.005 ? 0 : (y * hScale + (y > 0.75 ? (fbm2(nx * 2.0, nz * 2.0, 2) - 0.5) * 0.085 : 0));
        pos.setXYZ(i, r0 < 1e-4 ? ox : nx, ny, r0 < 1e-4 ? oz : nz);
        const ao = THREE.MathUtils.clamp(0.36 + y * 0.38 + crag * 0.65 - Math.abs(Math.sin(y * 26.0 + b)) * 0.12, 0.20, 1.0);
        colors[i * 3] = ao; colors[i * 3 + 1] = ao; colors[i * 3 + 2] = ao;
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      g.computeVertexNormals();
      subParts.push(g);
    }
    return mergeGeometriesSimple(subParts);
  }

  // 3) ARCO NATURAL GIGANTE DE ARENITO (Referência 2 — ponte de pedra natural 100% fechada e escultural!)
  function buildNaturalArchGeometry(seed) {
    const parts = [];
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.05, -0.08,  0.04),
      new THREE.Vector3(-0.92,  0.46,  0.02),
      new THREE.Vector3(-0.42,  0.86, -0.03),
      new THREE.Vector3( 0.24,  1.06,  0.02),
      new THREE.Vector3( 0.78,  0.72,  0.04),
      new THREE.Vector3( 0.96, -0.08, -0.02),
    ]);
    const segLen = 24, segRad = 12;
    const frames = curve.computeFrenetFrames(segLen, false);
    const positions = [], normals = [], uvs = [], cols = [], indices = [];
    const P = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), tmp = new THREE.Vector3();

    for (let i = 0; i <= segLen; i++) {
      const t = i / segLen;
      curve.getPointAt(t, P);
      N.copy(frames.normals[i]);
      B.copy(frames.binormals[i]);
      // Base grossa nas duas pernas, vão mais fino no centro, saliência de penhasco assimétrica perto de t=0.62!
      const legThick = 0.24 + Math.pow(Math.abs(t - 0.5) * 2.0, 1.6) * 0.22;
      const ridgeCrest = Math.exp(-Math.pow((t - 0.60) * 6.5, 2.0)) * 0.14;
      for (let j = 0; j <= segRad; j++) {
        const u = j / segRad;
        const ang = u * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const facet = 0.88 + 0.14 * Math.cos(ang * 4.0 + seed) + (fbm2(t * 6.0 + seed, u * 4.0, 2) - 0.5) * 0.24;
        const rx = legThick * 1.18 * facet;
        const rz = legThick * 0.88 * facet;
        tmp.set(0, 0, 0).addScaledVector(N, ca * rx).addScaledVector(B, sa * rz);
        const vx = P.x + tmp.x;
        const vy = P.y + tmp.y + (tmp.y > 0 ? ridgeCrest : 0);
        const vz = P.z + tmp.z;
        positions.push(vx, vy, vz);
        tmp.normalize();
        normals.push(tmp.x, tmp.y, tmp.z);
        uvs.push(t * 4.0, u * 2.0);
        const ao = THREE.MathUtils.clamp(0.46 + vy * 0.38, 0.30, 1.0);
        cols.push(ao, ao, ao);
      }
    }
    const stride = segRad + 1;
    // Verifica sinal do produto vetorial no 1o quad para garantir 100% faces voltadas PARA FORA (nunca invertido!)
    let flipWinding = false;
    {
      const pA = new THREE.Vector3(positions[0], positions[1], positions[2]);
      const pB = new THREE.Vector3(positions[stride * 3], positions[stride * 3 + 1], positions[stride * 3 + 2]);
      const pD = new THREE.Vector3(positions[3], positions[4], positions[5]);
      const outN = new THREE.Vector3(normals[0], normals[1], normals[2]);
      const triN = new THREE.Vector3().subVectors(pB, pA).cross(new THREE.Vector3().subVectors(pD, pA));
      flipWinding = triN.dot(outN) < 0;
    }
    for (let i = 0; i < segLen; i++) {
      for (let j = 0; j < segRad; j++) {
        const a = i * stride + j;
        const b = a + stride;
        const c = b + 1;
        const d = a + 1;
        if (flipWinding) indices.push(a, d, b, b, d, c);
        else indices.push(a, b, d, b, c, d);
      }
    }
    const archGeo = new THREE.BufferGeometry();
    archGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    archGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    archGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    archGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    archGeo.setIndex(indices);
    archGeo.computeVertexNormals();
    parts.push(archGeo);

    // Dois pilares-base limpos ancorando as pontas do arco profundamente na areia!
    const legs = [{ x: -1.04, r: 0.44, h: 0.46 }, { x: 0.96, r: 0.50, h: 0.52 }];
    for (let l = 0; l < legs.length; l++) {
      const lg = buildSteppedMesaGeometry(12, 6, seed + l * 7);
      lg.scale(legs[l].r, legs[l].h, legs[l].r * 0.85);
      lg.translate(legs[l].x, -0.18, 0);
      parts.push(lg);
    }
    return mergeGeometriesSimple(parts);
  }

  // 4) TORRE / BUTTE ESTREITO DE ARENITO DE TOPO PLANO-IRREGULAR (Referência 2 — ZERO ponta cônica!)
  function buildWeatheredMonolithGeometry(radSegs, hSegs, seed) {
    const geo = new THREE.CylinderGeometry(0.38, 0.92, 1.0, radSegs, hSegs, false);
    geo.translate(0, 0.5, 0);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const leanX = (hash2(seed, 3.1) - 0.5) * 0.14;
    const leanZ = (hash2(seed, 9.7) - 0.5) * 0.14;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const r0 = Math.hypot(x, z);
      const ang = Math.atan2(z, x);
      // Base de talude -> corpo em degraus com ombro lateral -> topo chato/quebrado robusto (rTop >= 0.36, nunca cone!)
      let taper;
      if (y < 0.28) taper = 1.12 - (y / 0.28) * 0.48;
      else if (y < 0.72) taper = 0.64 - ((y - 0.28) / 0.44) * 0.18;
      else taper = 0.46 - ((y - 0.72) / 0.28) * 0.10;

      const shoulder = Math.exp(-Math.pow((y - 0.48) * 4.5, 2.0)) * Math.max(0, Math.cos(ang - seed)) * 0.30;
      const rib = Math.cos(ang * 5.0 + seed) * 0.11 + Math.sin(ang * 8.0 + y * 2.2) * 0.05;
      const crag = (fbm2(Math.cos(ang) * 2.1 + seed, Math.sin(ang) * 2.1 + y * 4.2, 3) - 0.5) * 0.20;

      if (r0 < 1e-4) {
        if (y > 0.5) pos.setXYZ(i, leanX, 1.0 + (fbm2(seed, -seed, 2) - 0.5) * 0.04, leanZ);
        else pos.setXYZ(i, 0, 0, 0);
      } else {
        const rad = Math.max(0.18, taper * (0.86 + rib + crag) + shoulder);
        const topJitter = y > 0.995 ? (fbm2(Math.cos(ang) * 2.0 + seed, Math.sin(ang) * 2.0, 2) - 0.5) * 0.05 : 0;
        pos.setXYZ(i, (x / r0) * rad + leanX * y * y, y + topJitter, (z / r0) * rad + leanZ * y * y);
      }

      const ao = THREE.MathUtils.clamp(0.45 + y * 0.34 + rib * 0.9, 0.30, 1.0);
      colors[i * 3] = ao; colors[i * 3 + 1] = ao; colors[i * 3 + 2] = ao;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }

  // 5) PILAR DE CÂNION PLANO (topo plano caminhável dentro dos abismos — 100% estanque!)
  function buildCanyonPillarGeometry(radSegs, hSegs, seed) {
    const geo = new THREE.CylinderGeometry(0.92, 1.08, 1.0, radSegs, hSegs, false);
    geo.translate(0, 0.5, 0);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const r0 = Math.hypot(x, z);
      const ang = Math.atan2(z, x);
      const flute = Math.sin(ang * 11.0 + seed) * 0.085 + Math.cos(ang * 19.0 - seed * 2.0) * 0.048;
      const ledge = Math.sin(y * 22.0 + noise2(ang * 1.5, y * 4.0) * 1.5) * 0.055;
      const belly = Math.exp(-Math.pow((y - 0.42) * 3.8, 2.0)) * Math.max(0, Math.sin(ang * 4.0 + seed)) * 0.16;
      const blockiness = 0.90 + 0.16 * Math.cos(ang * 4.0 + seed * 0.7);
      const baseFlare = y < 0.18 ? (1.0 - y / 0.18) * 0.26 : 0.0;
      if (r0 < 1e-4) {
        pos.setXYZ(i, 0, y > 0.5 ? 1.0 : 0.0, 0);
      } else {
        const sc = blockiness + flute + ledge + belly + baseFlare;
        const topJitter = y > 0.995 ? (noise2(Math.cos(ang) * 2.5 + seed, Math.sin(ang) * 2.5 - seed) - 0.5) * 0.022 : 0;
        pos.setXYZ(i, x * sc, y + topJitter, z * sc);
      }
      const ao = THREE.MathUtils.clamp(0.52 + y * 0.30 + flute * 1.4, 0.34, 1.0);
      colors[i * 3] = ao; colors[i * 3 + 1] = ao; colors[i * 3 + 2] = ao;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }

  // 6) ROCHA / MATACÃO ANGULAR NATURAL (facetas fraturadas de arenito, nunca esfera!)
  function buildDesertBoulderGeometry(detail, seed) {
    const geo = new THREE.IcosahedronGeometry(1.0, detail);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const v = new THREE.Vector3();
    const rng = seededRand(seed * 9187 + 13);
    const planes = [];
    for (let p = 0; p < 5; p++) {
      const n = new THREE.Vector3(rng() * 2 - 1, rng() * 1.4 - 0.4, rng() * 2 - 1).normalize();
      planes.push({ n, d: 0.60 + rng() * 0.34 });
    }
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n1 = fbm2(v.x * 2.1 + seed * 3.7, v.z * 2.1 + v.y * 2.8, 3);
      const strata = Math.sin(v.y * 9.5 + n1 * 2.4) * 0.08;
      v.multiplyScalar(0.78 + n1 * 0.44 + strata);
      for (let p = 0; p < planes.length; p++) {
        const proj = v.dot(planes[p].n);
        if (proj > planes[p].d) v.addScaledVector(planes[p].n, -(proj - planes[p].d) * 0.60);
      }
      v.y *= 0.74;
      pos.setXYZ(i, v.x, v.y, v.z);
      const ao = THREE.MathUtils.clamp(0.45 + (v.y + 0.8) * 0.34 + n1 * 0.20, 0.30, 1.0);
      colors[i * 3] = ao; colors[i * 3 + 1] = ao; colors[i * 3 + 2] = ao;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    // Suaviza normais entre vértices coincidentes da IcosahedronGeometry (elimina aspecto low-poly facetado branco!)
    geo.computeVertexNormals();
    const norm = geo.attributes.normal;
    const acc = new Map();
    for (let i = 0; i < pos.count; i++) {
      const k = Math.round(pos.getX(i) * 500) + ',' + Math.round(pos.getY(i) * 500) + ',' + Math.round(pos.getZ(i) * 500);
      let s = acc.get(k);
      if (!s) { s = [0, 0, 0]; acc.set(k, s); }
      s[0] += norm.getX(i); s[1] += norm.getY(i); s[2] += norm.getZ(i);
    }
    for (let i = 0; i < pos.count; i++) {
      const k = Math.round(pos.getX(i) * 500) + ',' + Math.round(pos.getY(i) * 500) + ',' + Math.round(pos.getZ(i) * 500);
      const s = acc.get(k);
      const len = Math.hypot(s[0], s[1], s[2]) || 1;
      norm.setXYZ(i, s[0] / len, s[1] / len, s[2] / len);
      // Tom orgânico mais profundo (evita estouro branco no sol forte)
      const ao = THREE.MathUtils.clamp(0.32 + (pos.getY(i) + 0.8) * 0.28, 0.26, 0.78);
      colors[i * 3] = ao * 1.05; colors[i * 3 + 1] = ao * 0.86; colors[i * 3 + 2] = ao * 0.72;
    }
    norm.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    return geo;
  }

  // 6B) BLOCO DE ROCHA FRATURADA 3D (casca externa marrom-ocre + PLANOS INTERNOS DE FRATURA BEM MAIS ESCUROS!)
  function buildFracturedChunkGeometry(seed) {
    const geo = new THREE.IcosahedronGeometry(1.0, 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const v = new THREE.Vector3();
    const rng = seededRand(seed * 6133 + 97);
    const cutPlanes = [];
    for (let p = 0; p < 4; p++) {
      const n = new THREE.Vector3(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1).normalize();
      cutPlanes.push({ n, d: 0.30 + rng() * 0.28, isInner: p < 2 });
    }
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n1 = fbm2(v.x * 2.6 + seed * 4.1, v.z * 2.6 + v.y * 3.1, 3);
      v.multiplyScalar(0.76 + n1 * 0.42);
      let innerDark = 0.0;
      for (let p = 0; p < cutPlanes.length; p++) {
        const proj = v.dot(cutPlanes[p].n);
        if (proj > cutPlanes[p].d) {
          v.addScaledVector(cutPlanes[p].n, -(proj - cutPlanes[p].d) * 0.88);
          if (cutPlanes[p].isInner) innerDark = Math.max(innerDark, 1.0);
        }
      }
      pos.setXYZ(i, v.x, v.y, v.z);
      const outerC = THREE.MathUtils.clamp(0.78 + n1 * 0.24, 0.70, 1.0);
      const shade = innerDark > 0.5 ? (0.19 + n1 * 0.08) : outerC;
      colors[i * 3]     = shade * (innerDark > 0.5 ? 0.90 : 1.05);
      colors[i * 3 + 1] = shade * (innerDark > 0.5 ? 0.76 : 0.82);
      colors[i * 3 + 2] = shade * (innerDark > 0.5 ? 0.70 : 0.65);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }

  // 7) BANCO / ACÚMULO 3D DE AREIA SOPRADA PELO VENTO NAS LATERAIS E QUINAS DAS ROCHAS (funde base da pedra ao deserto!)
  function buildSandDriftGeometry(seed) {
    const geo = new THREE.CylinderGeometry(0.46, 1.36, 1.0, 32, 7, false);
    geo.translate(0, 0.5, 0);
    const pos = geo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const r0 = Math.hypot(x, z);
      const ang = Math.atan2(z, x);
      // Rampa côncava orgânica de duna encostando nas laterais e quinas da rocha
      const windLobe = 0.78 + 0.28 * Math.cos(ang - seed * 1.3) + 0.14 * Math.sin(ang * 3.0 + seed) + 0.08 * Math.cos(ang * 5.0 - seed);
      const duneSlope = Math.pow(1.0 - y, 1.52);
      const rad = r0 < 1e-4 ? 0 : (0.48 + duneSlope * 0.88) * windLobe;
      const heightMod = 0.76 + 0.34 * Math.cos(ang - seed * 1.3) + (fbm2(Math.cos(ang) * 2.2 + seed, Math.sin(ang) * 2.2, 2) - 0.5) * 0.28;
      const ny = y < 0.01 ? -0.10 : (Math.pow(y, 1.25) * heightMod);
      if (r0 < 1e-4) pos.setXYZ(i, 0, y > 0.5 ? 0.65 : -0.10, 0);
      else pos.setXYZ(i, (x / r0) * rad, ny, (z / r0) * rad);
      const ao = THREE.MathUtils.clamp(0.82 + y * 0.18, 0.78, 1.0);
      cols[i * 3] = ao; cols[i * 3 + 1] = ao; cols[i * 3 + 2] = ao;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    return geo;
  }

  // =========================================================================
  // GEOMETRIAS E TEXTURAS REALISTAS DE FLORA DO DESERTO (SAGUARO SÓLIDO + ESPINHOS 3D, PALMA, GRAMA, ARBUSTO)
  // =========================================================================

  // Cria tronco ou braço canelado 100% SÓLIDO E FECHADO de Cacto Saguaro + gera espinhos 3D reais nas cristas!
  function makeRibbedCactusLimb(curvePts, radiusStart, radiusEnd, segsLen, segsRad, ribs, spineVertsOut) {
    const curve = new THREE.CatmullRomCurve3(curvePts);
    const frames = curve.computeFrenetFrames(segsLen, false);
    const positions = [];
    const normals = [];
    const uvs = [];
    const colors = [];
    const indices = [];
    const P = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), T = new THREE.Vector3(), tmp = new THREE.Vector3();
    const sDir = new THREE.Vector3(), sSide = new THREE.Vector3();

    for (let i = 0; i <= segsLen; i++) {
      const t = i / segsLen;
      curve.getPointAt(t, P);
      N.copy(frames.normals[i]);
      B.copy(frames.binormals[i]);
      T.copy(frames.tangents[i]);
      // Arredonda suavemente a ponta superior em domo hemisférico realista de cacto!
      let rBase = THREE.MathUtils.lerp(radiusStart, radiusEnd, t);
      if (t > 0.86) {
        const capT = (t - 0.86) / 0.14;
        rBase *= Math.sqrt(Math.max(0.008, 1.0 - capT * capT * 0.992));
      }
      const ribDepth = t > 0.91 ? 0.035 : 0.155;
      for (let j = 0; j <= segsRad; j++) {
        const u = j / segsRad;
        const ang = u * Math.PI * 2;
        const pleat = Math.cos(ang * ribs);
        const r = rBase * (1.0 + pleat * ribDepth);
        const ca = Math.cos(ang), sa = Math.sin(ang);
        tmp.set(0, 0, 0).addScaledVector(N, ca).addScaledVector(B, sa);
        positions.push(P.x + tmp.x * r, P.y + tmp.y * r, P.z + tmp.z * r);
        normals.push(tmp.x, tmp.y, tmp.z);
        uvs.push(u * 2.0, t * 4.5);
        // Vertex AO forte: sulcos fundos entre as costelas ficam mais escuros!
        const ao = 0.64 + pleat * 0.30;
        colors.push(ao, ao, ao);
      }

      // Gera aglomerados de espinhos 3D finíssimos ao longo das cristas das costelas!
      if (spineVertsOut && i >= 1 && i <= segsLen - 1 && (i % 2 === 1)) {
        const spineLen = radiusStart * 0.30;
        const spineW = radiusStart * 0.036;
        for (let rIdx = 0; rIdx < ribs; rIdx++) {
          const ang = (rIdx / ribs) * Math.PI * 2;
          const ca = Math.cos(ang), sa = Math.sin(ang);
          tmp.set(0, 0, 0).addScaledVector(N, ca).addScaledVector(B, sa).normalize();
          const rCrest = rBase * (1.0 + ribDepth * 0.95);
          const bx = P.x + tmp.x * rCrest;
          const by = P.y + tmp.y * rCrest;
          const bz = P.z + tmp.z * rCrest;
          // 3 espinhos em estrela saindo radialmente de cada aréola!
          for (let sp = 0; sp < 3; sp++) {
            const spread = (sp - 1) * 0.42;
            const tiltUp = sp === 1 ? 0.28 : -0.14;
            sSide.crossVectors(tmp, T).normalize();
            sDir.copy(tmp).addScaledVector(sSide, spread).addScaledVector(T, tiltUp).normalize();
            const tx = bx + sDir.x * spineLen;
            const ty = by + sDir.y * spineLen;
            const tz = bz + sDir.z * spineLen;
            const ox = sSide.x * spineW;
            const oy = sSide.y * spineW;
            const oz = sSide.z * spineW;
            spineVertsOut.push(
              bx - ox, by - oy, bz - oz,
              bx + ox, by + oy, bz + oz,
              tx, ty, tz
            );
          }
        }
      }
    }

    const stride = segsRad + 1;
    // Detecta automaticamente a orientação de winding correta para 100% das faces apontarem PARA FORA!
    let flipWinding = false;
    {
      const midI = Math.max(0, Math.floor(segsLen * 0.4)) * stride;
      const pA = new THREE.Vector3(positions[midI * 3], positions[midI * 3 + 1], positions[midI * 3 + 2]);
      const pB = new THREE.Vector3(positions[(midI + stride) * 3], positions[(midI + stride) * 3 + 1], positions[(midI + stride) * 3 + 2]);
      const pD = new THREE.Vector3(positions[(midI + 1) * 3], positions[(midI + 1) * 3 + 1], positions[(midI + 1) * 3 + 2]);
      const outN = new THREE.Vector3(normals[midI * 3], normals[midI * 3 + 1], normals[midI * 3 + 2]);
      const triN = new THREE.Vector3().subVectors(pB, pA).cross(new THREE.Vector3().subVectors(pD, pA));
      flipWinding = triN.dot(outN) < 0;
    }

    for (let i = 0; i < segsLen; i++) {
      for (let j = 0; j < segsRad; j++) {
        const a = i * stride + j;
        const b = a + stride;
        const c = b + 1;
        const d = a + 1;
        if (flipWinding) indices.push(a, d, b, b, d, c);
        else indices.push(a, b, d, b, c, d);
      }
    }

    // Fecha o polo do domo superior para o topo ficar 100% fechado e sólido!
    curve.getPointAt(1.0, P);
    T.copy(frames.tangents[segsLen]).normalize();
    const tipIdx = positions.length / 3;
    positions.push(P.x + T.x * radiusEnd * 0.14, P.y + T.y * radiusEnd * 0.14, P.z + T.z * radiusEnd * 0.14);
    normals.push(T.x, T.y, T.z);
    uvs.push(0.5, 4.5);
    colors.push(0.92, 0.92, 0.92);
    const lastRing = segsLen * stride;
    for (let j = 0; j < segsRad; j++) {
      if (flipWinding) indices.push(lastRing + j, lastRing + j + 1, tipIdx);
      else indices.push(lastRing + j, tipIdx, lastRing + j + 1);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // Saguaro completo 100% sólido + geometria separada de ESPINHOS 3D REAIS sincronizados!
  function buildSaguaroGeometryWithSpines(variant) {
    const parts = [];
    const spineVerts = [];
    // Tronco central canelado com leve curvatura orgânica (28 segs radiais para costelas super definidas!)
    parts.push(makeRibbedCactusLimb([
      new THREE.Vector3(0, -0.08, 0),
      new THREE.Vector3(0.01, 0.32, 0.005),
      new THREE.Vector3(-0.008, 0.68, -0.005),
      new THREE.Vector3(0, 1.0, 0),
    ], 0.098, 0.080, 16, 28, 14, spineVerts));

    const armSpecs = variant === 0
      ? [
          { y0: 0.38, ang: 0.3, out: 0.20, h: 0.40, r: 0.064 },
          { y0: 0.52, ang: 3.3, out: 0.18, h: 0.34, r: 0.058 },
        ]
      : (variant === 1
        ? [
            { y0: 0.30, ang: 0.2, out: 0.23, h: 0.48, r: 0.068 },
            { y0: 0.42, ang: 2.3, out: 0.20, h: 0.40, r: 0.062 },
            { y0: 0.55, ang: 4.4, out: 0.19, h: 0.33, r: 0.056 },
            { y0: 0.64, ang: 1.1, out: 0.14, h: 0.22, r: 0.048 },
          ]
        : [
            { y0: 0.46, ang: 1.2, out: 0.16, h: 0.26, r: 0.054 },
          ]);

    for (let i = 0; i < armSpecs.length; i++) {
      const a = armSpecs[i];
      const dx = Math.cos(a.ang), dz = Math.sin(a.ang);
      parts.push(makeRibbedCactusLimb([
        new THREE.Vector3(dx * 0.03, a.y0, dz * 0.03),
        new THREE.Vector3(dx * (a.out * 0.78), a.y0 - 0.01, dz * (a.out * 0.78)),
        new THREE.Vector3(dx * a.out, a.y0 + a.h * 0.26, dz * a.out),
        new THREE.Vector3(dx * (a.out * 0.96), a.y0 + a.h * 0.68, dz * (a.out * 0.96)),
        new THREE.Vector3(dx * (a.out * 0.92), a.y0 + a.h, dz * (a.out * 0.92)),
      ], a.r * 0.85, a.r * 0.88, 12, 20, 10, spineVerts));
    }

    const spineGeo = new THREE.BufferGeometry();
    spineGeo.setAttribute('position', new THREE.Float32BufferAttribute(spineVerts, 3));
    const spCnt = spineVerts.length / 3;
    const spCols = new Float32Array(spCnt * 3).fill(1.0);
    spineGeo.setAttribute('color', new THREE.BufferAttribute(spCols, 3));
    spineGeo.computeVertexNormals();
    return { bodyGeo: mergeGeometriesSimple(parts), spineGeo };
  }

  // Cacto Palma / Opuntia (Referência 3 — múltiplos discos achatados espinhosos com brotinhos no topo!)
  function buildPricklyPearGeometry() {
    const parts = [];
    const padSpecs = [
      { x: 0.00, y: 0.22, z: 0.00, sx: 0.22, sy: 0.30, sz: 0.055, rx: 0.05, ry: 0.2, rz: 0.08 },
      { x: -0.22, y: 0.44, z: 0.04, sx: 0.18, sy: 0.25, sz: 0.048, rx: 0.12, ry: 0.7, rz: 0.42 },
      { x:  0.22, y: 0.46, z: -0.05, sx: 0.19, sy: 0.26, sz: 0.048, rx: -0.10, ry: -0.5, rz: -0.38 },
      { x:  0.03, y: 0.54, z: 0.12, sx: 0.17, sy: 0.24, sz: 0.046, rx: 0.25, ry: 1.4, rz: 0.06 },
      { x: -0.34, y: 0.24, z: -0.14, sx: 0.19, sy: 0.24, sz: 0.050, rx: -0.14, ry: 2.1, rz: 0.32 },
      { x:  0.34, y: 0.22, z: 0.16, sx: 0.18, sy: 0.22, sz: 0.050, rx: 0.16, ry: -1.8, rz: -0.28 },
      { x: -0.14, y: 0.70, z: 0.08, sx: 0.14, sy: 0.19, sz: 0.042, rx: 0.10, ry: 0.4, rz: 0.22 },
      { x:  0.18, y: 0.72, z: -0.08, sx: 0.14, sy: 0.19, sz: 0.042, rx: -0.12, ry: -0.8, rz: -0.20 },
    ];
    for (let i = 0; i < padSpecs.length; i++) {
      const p = padSpecs[i];
      const g = new THREE.SphereGeometry(1.0, 10, 8);
      g.scale(p.sx, p.sy, p.sz);
      g.rotateX(p.rx); g.rotateY(p.ry); g.rotateZ(p.rz);
      g.translate(p.x, p.y, p.z);
      const cnt = g.attributes.position.count;
      const cols = new Float32Array(cnt * 3);
      const pos = g.attributes.position;
      for (let k = 0; k < cnt; k++) {
        const ao = THREE.MathUtils.clamp(0.55 + pos.getY(k) * 0.55, 0.45, 1.0);
        cols[k * 3] = ao; cols[k * 3 + 1] = ao; cols[k * 3 + 2] = ao;
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      parts.push(g);
    }
    return mergeGeometriesSimple(parts);
  }

  // Tufo 3D de Grama Dourada do Deserto (5 planos cruzados levemente curvados -> visual cheio de qualquer ângulo!)
  function buildGrassTuftGeometry() {
    const parts = [];
    const cards = 5;
    for (let c = 0; c < cards; c++) {
      const g = new THREE.PlaneGeometry(1.0, 1.0, 2, 3);
      g.translate(0, 0.5, 0);
      const pos = g.attributes.position;
      const cols = new Float32Array(pos.count * 3);
      const ang = (c / cards) * Math.PI + (c % 2) * 0.22;
      const lean = 0.16 + (c % 3) * 0.06;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i);
        // Curva orgânica das folhas caindo levemente para fora nas pontas
        const bend = y * y * lean;
        pos.setXYZ(i, x * (0.85 + y * 0.35), y, bend);
        // Raiz mais escura (AO), ponta mais iluminada!
        const ao = 0.42 + y * 0.58;
        cols[i * 3] = ao; cols[i * 3 + 1] = ao; cols[i * 3 + 2] = ao;
      }
      g.rotateY(ang);
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      g.computeVertexNormals();
      parts.push(g);
    }
    return mergeGeometriesSimple(parts);
  }

  // Textura PBR 512px nítida de pele de Cacto Saguaro (costelas profundas, epiderme cerosa, aréolas e espinhos finos — 4x mais leve no boot!)
  function createCactusTextures() {
    const s = 512;
    const c = document.createElement('canvas'); c.width = s; c.height = s;
    const ctx = c.getContext('2d');
    const nc = document.createElement('canvas'); nc.width = s; nc.height = s;
    const nctx = nc.getContext('2d');

    ctx.fillStyle = '#485e30';
    ctx.fillRect(0, 0, s, s);
    nctx.fillStyle = 'rgb(128,128,255)';
    nctx.fillRect(0, 0, s, s);

    // 7 costelas por tile (uv.x * 2 = 14 costelas perfeitamente alinhadas à geometria!)
    const ribs = 7;
    for (let x = 0; x < s; x++) {
      const ph = (x / s) * ribs * Math.PI * 2;
      const v = Math.cos(ph);
      const valley = Math.pow(Math.max(0, -v), 1.6);
      const crest = Math.pow(Math.max(0, v), 1.4);
      const r = THREE.MathUtils.clamp(Math.round(74 + crest * 28 - valley * 34), 26, 134);
      const g = THREE.MathUtils.clamp(Math.round(98 + crest * 34 - valley * 44), 36, 158);
      const b = THREE.MathUtils.clamp(Math.round(48 + crest * 16 - valley * 24), 18, 92);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x, 0, 1, s);

      const nx = Math.round((Math.sin(ph) * 0.48 + 0.5) * 255);
      nctx.fillStyle = `rgb(${nx},128,225)`;
      nctx.fillRect(x, 0, 1, s);
    }

    // Estrias orgânicas horizontais sutis de crescimento + manchas naturais de sol/desidratação
    const rng = seededRand(61823);
    for (let i = 0; i < 220; i++) {
      const y = rng() * s;
      ctx.strokeStyle = rng() < 0.5 ? 'rgba(34, 48, 20, 0.10)' : 'rgba(136, 152, 90, 0.08)';
      ctx.lineWidth = 1.0 + rng() * 1.6;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y + (rng() - 0.5) * 8); ctx.stroke();
    }

    // Aréolas feltro-acinzentadas + aglomerados radiais de espinhos afiados em cada crista!
    for (let r = 0; r < ribs; r++) {
      const cx = Math.round(((r + 0.0) / ribs) * s);
      for (let y = 7; y < s; y += 16) {
        ctx.fillStyle = 'rgba(36, 38, 22, 0.55)';
        ctx.beginPath(); ctx.arc(cx, y + 0.8, 2.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c8b896';
        ctx.beginPath(); ctx.arc(cx, y, 2.2, 0, Math.PI * 2); ctx.fill();
        nctx.fillStyle = 'rgb(128,165,255)';
        nctx.beginPath(); nctx.arc(cx, y, 2.4, 0, Math.PI * 2); nctx.fill();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + (y * 0.14);
          const len = 5.5 + (k % 3) * 3.0;
          ctx.strokeStyle = k % 2 === 0 ? 'rgba(244, 232, 198, 0.88)' : 'rgba(186, 162, 118, 0.72)';
          ctx.lineWidth = 0.85;
          ctx.beginPath(); ctx.moveTo(cx, y); ctx.lineTo(cx + Math.cos(a) * len, y + Math.sin(a) * len); ctx.stroke();
        }
      }
    }

    // Micro-porosidade cerosa + grãos sutis de poeira desértica
    for (let i = 0; i < 4200; i++) {
      const x = rng() * s, y = rng() * s;
      const pick = rng();
      ctx.fillStyle = pick < 0.4 ? 'rgba(188, 126, 68, 0.14)' : (pick < 0.75 ? 'rgba(26, 40, 18, 0.14)' : 'rgba(156, 174, 110, 0.10)');
      ctx.fillRect(x, y, 1.5, 1.5);
    }

    const albedo = new THREE.CanvasTexture(c);
    albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
    albedo.anisotropy = 8;
    if ('encoding' in albedo && THREE.sRGBEncoding) albedo.encoding = THREE.sRGBEncoding;
    const normal = new THREE.CanvasTexture(nc);
    normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
    normal.anisotropy = 8;
    return { albedo, normal };
  }

  // Textura Alpha 512px ULTRA-REALISTA de Capim Seco e Arbustos Lenhosos do Deserto (ZERO bolinhas/círculos!)
  function createDesertGrassTexture(isShrub) {
    const s = 512;
    const c = document.createElement('canvas'); c.width = s; c.height = s;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, s, s);
    const rng = seededRand(isShrub ? 4411 : 7722);

    if (!isShrub) {
      // 92 lâminas finas, afiadas e curvadas de capim seco / gramínea do deserto (visual botânico nítido!)
      for (let i = 0; i < 92; i++) {
        const baseX = s * (0.22 + rng() * 0.56);
        const spread = (rng() - 0.5) * s * 0.88;
        const topX = baseX + spread;
        const topY = s * (0.04 + Math.pow(rng(), 1.15) * 0.44);
        const ctrlX = (baseX + topX) * 0.5 + (rng() - 0.5) * 34;
        const ctrlY = s * (0.42 + rng() * 0.26);
        const halfW = 2.6 + rng() * 4.2;
        const grad = ctx.createLinearGradient(baseX, s, topX, topY);
        const warm = rng();
        if (warm < 0.36) {
          // Folhas verde-oliva seco desidratado
          grad.addColorStop(0.0, '#46321a');
          grad.addColorStop(0.42, '#696834');
          grad.addColorStop(0.78, '#9b8d4c');
          grad.addColorStop(1.0, '#cdb26b');
        } else if (warm < 0.74) {
          // Capim dourado-palha queimado de sol
          grad.addColorStop(0.0, '#5a3618');
          grad.addColorStop(0.46, '#a47036');
          grad.addColorStop(1.0, '#deb36a');
        } else {
          // Hastes secas acinzentadas/palha clara
          grad.addColorStop(0.0, '#4b331d');
          grad.addColorStop(0.50, '#856b42');
          grad.addColorStop(1.0, '#c7ad78');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(baseX - halfW, s);
        ctx.quadraticCurveTo(ctrlX - halfW * 0.38, ctrlY, topX, topY);
        ctx.quadraticCurveTo(ctrlX + halfW * 0.38, ctrlY, baseX + halfW, s);
        ctx.closePath();
        ctx.fill();

        // Micro-espiga fina na ponta de algumas hastes altas
        if (i % 6 === 0 && topY < s * 0.28) {
          ctx.strokeStyle = 'rgba(218, 186, 118, 0.82)';
          ctx.lineWidth = 1.6;
          for (let sp = 0; sp < 4; sp++) {
            const fy = topY + sp * 7;
            const fx = topX + (baseX - topX) * (sp * 0.03);
            ctx.beginPath();
            ctx.moveTo(fx, fy);
            ctx.lineTo(fx + (sp % 2 === 0 ? 6 : -6), fy - 8);
            ctx.stroke();
          }
        }
      }
      // Base densa fibrosa ancorando a moita na areia
      for (let i = 0; i < 28; i++) {
        const bx = s * (0.28 + rng() * 0.44);
        ctx.strokeStyle = 'rgba(72, 44, 20, 0.78)';
        ctx.lineWidth = 2.5 + rng() * 3.0;
        ctx.beginPath();
        ctx.moveTo(bx, s);
        ctx.lineTo(bx + (rng() - 0.5) * 42, s - 32 - rng() * 48);
        ctx.stroke();
      }
    } else {
      // ARBUSTO ÁRIDO REALISTA DO DESERTO (Creosote / Sagebrush / Espinheiro):
      // Galhos lenhosos ramificados tortuosos + centenas de micro-folhas lanceoladas pontudas (ZERO círculos/bolinhas!)
      const drawLeaf = (x, y, ang, len, wid, col) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(len * 0.38, -wid, len, 0);
        ctx.quadraticCurveTo(len * 0.38,  wid, 0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };

      const leafPalette = ['#4d572d', '#626d39', '#777e45', '#585d35', '#8a824e', '#3e4724', '#988856'];
      const drawTwig = (x0, y0, ang, len, thick, depth) => {
        const midX = x0 + Math.cos(ang) * len * 0.52 + (rng() - 0.5) * len * 0.22;
        const midY = y0 + Math.sin(ang) * len * 0.52 + (rng() - 0.5) * len * 0.14;
        const x1 = x0 + Math.cos(ang + (rng() - 0.5) * 0.35) * len;
        const y1 = y0 + Math.sin(ang + (rng() - 0.5) * 0.35) * len;

        // Ramo lenhoso seco
        ctx.strokeStyle = depth === 0 ? '#4a3422' : (depth === 1 ? '#5e452e' : '#70583c');
        ctx.lineWidth = thick;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(midX, midY, x1, y1);
        ctx.stroke();

        // Aglomerados densos de micro-folhas pontudas crescendo ao longo dos ramos secundários/terciários!
        if (depth >= 1) {
          const nLeaves = depth === 1 ? 14 : 18;
          for (let k = 0; k < nLeaves; k++) {
            const t = 0.16 + rng() * 0.84;
            const omt = 1 - t;
            const lx = omt * omt * x0 + 2 * omt * t * midX + t * t * x1 + (rng() - 0.5) * 14;
            const ly = omt * omt * y0 + 2 * omt * t * midY + t * t * y1 + (rng() - 0.5) * 14;
            const lAng = ang + (rng() - 0.5) * 2.1;
            const lLen = 10 + rng() * 14;
            const lWid = 2.2 + rng() * 2.6;
            const col = leafPalette[Math.floor(rng() * leafPalette.length)];
            drawLeaf(lx, ly, lAng, lLen, lWid, col);
          }
        }

        if (depth < 2) {
          const nSub = depth === 0 ? 3 : 2;
          for (let b = 0; b < nSub; b++) {
            const bt = 0.42 + (b / Math.max(1, nSub)) * 0.52;
            const omt = 1 - bt;
            const sx = omt * omt * x0 + 2 * omt * bt * midX + bt * bt * x1;
            const sy = omt * omt * y0 + 2 * omt * bt * midY + bt * bt * y1;
            const subAng = ang + (b % 2 === 0 ? 1 : -1) * (0.34 + rng() * 0.48);
            drawTwig(sx, sy, subAng, len * (0.58 + rng() * 0.24), Math.max(1.4, thick * 0.56), depth + 1);
          }
        }
      };

      // 11 troncos/ramos principais irradiando da raiz
      for (let i = 0; i < 11; i++) {
        const bx = s * (0.36 + rng() * 0.28);
        const baseAng = -Math.PI * 0.5 + (i / 10 - 0.5) * 1.42 + (rng() - 0.5) * 0.18;
        const len = s * (0.34 + rng() * 0.24);
        drawTwig(bx, s - 6, baseAng, len, 5.2 + rng() * 3.0, 0);
      }
      // Lâminas secas finas saindo da base do arbusto para fundir organicamente com a areia
      for (let i = 0; i < 24; i++) {
        const bx = s * (0.30 + rng() * 0.40);
        const lAng = -Math.PI * 0.5 + (rng() - 0.5) * 1.2;
        drawLeaf(bx, s - 4, lAng, 36 + rng() * 44, 3.0 + rng() * 2.5, rng() < 0.5 ? '#7c673b' : '#585c32');
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 8;
    if ('encoding' in tex && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  class DesertWorldBuilder {
    constructor(scene, getHeightFn, sunDir, desertUniforms, sandTex) {
      this.scene = scene;
      this.getHeight = getHeightFn;
      this.sunDir = sunDir.clone().normalize();
      this.desertUniforms = desertUniforms;
      this.sandTex = sandTex || null;
      this.windUniforms = { uWindTime: { value: 0 } };
      this.group = new THREE.Group();
      this.group.name = 'MonumentalDesertWorld';
      this.scene.add(this.group);

      this.rockColliders = [];
      this.megaColliders = [];
      this.colliderGrid = new Map();
      this.mesaPlatforms = [];
      this.rockDriftSpecs = [];
      this.mistSprites = [];
      this.godRays = [];
      this.stormCloudSprites = [];
      // Tempestades de areia posicionadas BEM LONGE e na direção OPOSTA a Júpiter (Júpiter fica em -Z; tempestades em +Z Sudeste/Sudoeste!)
      this.stormOrigin  = { x:  2250, z:  1950, angle: -0.58, halfLen: 720, halfWid: 280, roofH: 380 };
      this.stormOrigin2 = { x: -2450, z:  1850, angle:  0.62, halfLen: 640, halfWid: 260, roofH: 360 };

      // Sistema Avançado de Destruição de Rochas v57 (Túneis CSG DoubleSide SEM tubo flutuante + 24 Segmentos de Derretimento Escorrendo + Destroços Triplanar Realistas!)
      const maxTunnels = 10;
      const maxMelts = 24;
      const tA = [], tB = [], mA = [], mB = [];
      for (let i = 0; i < maxTunnels; i++) {
        tA.push(new THREE.Vector4(0, -9999, 0, 0));
        tB.push(new THREE.Vector4(0, -9999, 0, 0));
      }
      for (let i = 0; i < maxMelts; i++) {
        mA.push(new THREE.Vector4(0, -9999, 0, 0));
        mB.push(new THREE.Vector4(0, -9999, 0, 0));
      }
      this.destructUniforms = {
        uHasDestruct: { value: 0.0 },
        uTunnelsA: { value: tA },
        uTunnelsB: { value: tB },
        uMeltA:    { value: mA },
        uMeltB:    { value: mB },
      };
      this.tunnelOwners = new Array(maxTunnels).fill(null);
      this.tunnelLiners = new Array(maxTunnels).fill(null);
      this.meltOwners = new Array(maxMelts).fill(null);
      this.tunnelCursor = 0;
      this.meltCursor = 0;
      this.destructibleMeshes = [];
      this.rockByInstKey = new Map();
      this.rockRaycaster = new THREE.Raycaster();
      this._rayProxyMesh = new THREE.Mesh(
        new THREE.BufferGeometry(),
        new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
      );
      this._rayMat = new THREE.Matrix4();
      this._rayNormMat = new THREE.Matrix3();
      this._rayTmpDir = new THREE.Vector3();
      this._rayAxisX = new THREE.Vector3(1, 0.037, 0.019).normalize();
      this._prevHeroPos = null;
      this.fallingChunks = [];
      this.moltenDrops = [];
      this.dustPlumes = [];
      this.shakingRocks = new Set();
      this.pendingCollapses = [];
      this.activeBreach = null;
      this.lastMeltRock = null;
      this.lastMeltPt = new THREE.Vector3(9e5, 9e5, 9e5);
      this.lastMeltTime = -10;
      this.lastMeltIdx = -1;
      this.laserDrillState = null;
      this.trueGroundFn = null;
      this.maxRockTopY = 80;
      this._raySeenSet = new Set();
      this._lodSpines = [];
      this._lodGrass = [];
      this._lodShrubs = [];
      this._lodPears = [];
      this._lodCacti = [];
      this._lodDrifts = [];
      this._lodDeadTrees = [];
      this.destructGroup = new THREE.Group();
      this.destructGroup.name = 'RockDestructionFX';
      this.group.add(this.destructGroup);

      this.loadPBRTextures();
      this.buildMaterials();
      this.buildDestructionAssets();
      this.buildMonumentalFormations();
      this.buildHorizonMountainRanges();
      this.buildCanyonPillarsAndOasis();
      this.buildBoulders();
      this.buildDesertFlora();
      this.buildDesertLifeAndAtmosphere();
      this.buildValleyMistAndGodRays();
      this.buildSandstormRegion();
    }

    // Verifica se (x, z) com raio clearance invade ou beira qualquer abismo/penhasco/cratera usando amostragem real do terreno!
    isNearCraterOrCanyon(x, z, clearance) {
      if (window._ioVolcanoRef && window._ioVolcanoRef.isInsideVolcanoZone && window._ioVolcanoRef.isInsideVolcanoZone(x, z, clearance || 20)) {
        return true;
      }
      const pad = Math.max(14.0, (clearance || 0) + 16.0);
      const fp = this.sampleFootprintTerrain(x, z, pad);
      if (fp.minH < -6.0 || fp.drop > Math.max(3.8, pad * 0.22)) return true;
      return false;
    }

    // Empurra (x, z) para longe de qualquer cratera/penhasco sinuoso seguindo o gradiente real do terreno!
    pushOutOfCraters(x, z, radius) {
      let px = x, pz = z;
      const checkR = radius + 28.0;
      for (let step = 0; step < 12; step++) {
        const fp = this.sampleFootprintTerrain(px, pz, checkR);
        if (fp.minH >= -4.5 && fp.drop < Math.max(8.5, checkR * 0.18)) break;
        let bestAng = 0, bestScore = -1e9;
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          const tx = px + Math.cos(a) * 38.0;
          const tz = pz + Math.sin(a) * 38.0;
          const tfp = this.sampleFootprintTerrain(tx, tz, checkR * 0.85);
          const score = tfp.minH - tfp.drop * 0.65;
          if (score > bestScore) { bestScore = score; bestAng = a; }
        }
        px += Math.cos(bestAng) * 42.0;
        pz += Math.sin(bestAng) * 42.0;
      }
      return { x: px, z: pz };
    }

    // Amostra o terreno sob toda a pegada (footprint) da rocha para ancorar 100% da base abaixo do ponto mais baixo!
    sampleFootprintTerrain(x, z, radius) {
      const cH = this.getHeight(x, z);
      let minH = cH, maxH = cH;
      const rings = [0.55, 1.05];
      for (let rIdx = 0; rIdx < rings.length; rIdx++) {
        const rr = radius * rings[rIdx];
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const h = this.getHeight(x + Math.cos(a) * rr, z + Math.sin(a) * rr);
          if (h < minH) minH = h;
          if (h > maxH) maxH = h;
        }
      }
      return { centerH: cH, minH, maxH, drop: maxH - minH };
    }

    registerCollider(c) {
      this.rockColliders.push(c);
      if (c.topY !== undefined && c.topY > this.maxRockTopY) {
        this.maxRockTopY = c.topY;
      }
      const rMax = Math.max(c.boundR || 0, c.r || 0, c.rBase || 0) + 2.5;
      if (rMax > 56.0) {
        this.megaColliders.push(c);
        return;
      }
      const cell = 32;
      const x0 = Math.floor((c.x - rMax) / cell);
      const x1 = Math.floor((c.x + rMax) / cell);
      const z0 = Math.floor((c.z - rMax) / cell);
      const z1 = Math.floor((c.z + rMax) / cell);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const key = gx + ',' + gz;
          let arr = this.colliderGrid.get(key);
          if (!arr) { arr = []; this.colliderGrid.set(key, arr); }
          arr.push(c);
        }
      }
    }

    isBlockedByRock(x, z, margin) {
      const m = margin || 1.6;
      for (let i = 0; i < this.megaColliders.length; i++) {
        const c = this.megaColliders[i];
        const rr = (c.rBase || c.r) + m;
        const dx = x - c.x, dz = z - c.z;
        if (dx * dx + dz * dz < rr * rr) return true;
      }
      const cell = 32;
      const gx = Math.floor(x / cell);
      const gz = Math.floor(z / cell);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          const arr = this.colliderGrid.get((gx + ox) + ',' + (gz + oz));
          if (!arr) continue;
          for (let i = 0; i < arr.length; i++) {
            const c = arr[i];
            if (c.isCactus) continue;
            const rr = (c.rBase || c.r) + m;
            const dx = x - c.x, dz = z - c.z;
            if (dx * dx + dz * dz < rr * rr) return true;
          }
        }
      }
      return false;
    }

    loadPBRTextures() {
      const loader = new THREE.TextureLoader();
      const loadTex = (path, isSRGB) => {
        const t = loader.load(path);
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
        if (isSRGB && 'encoding' in t && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
        return t;
      };
      this.cliffDiff  = loadTex('textures/cliff_side_diff.jpg?v=37', true);
      this.cliffNor   = loadTex('textures/cliff_side_nor.jpg?v=37', false);
      this.cliffRough = loadTex('textures/cliff_side_rough.jpg?v=37', false);
      this.rockDiff   = loadTex('textures/rock_face_03_diff.jpg?v=37', true);
      this.rockNor    = loadTex('textures/rock_face_03_nor.jpg?v=37', false);
      this.rockRough  = loadTex('textures/rock_face_03_rough.jpg?v=37', false);
      this.cactusTex  = createCactusTextures();
      this.grassTex   = createDesertGrassTexture(false);
      this.shrubTex   = createDesertGrassTexture(true);
      if (!this.sandTex || !this.sandTex.albedo) {
        const sc = document.createElement('canvas'); sc.width = sc.height = 128;
        const sctx = sc.getContext('2d');
        sctx.fillStyle = '#d89856'; sctx.fillRect(0, 0, 128, 128);
        const st = new THREE.CanvasTexture(sc);
        st.wrapS = st.wrapT = THREE.RepeatWrapping;
        this.sandTex = { albedo: st, normalMap: st };
      }
    }

    // Shader PBR Triplanar de Rocha + Transição Realista de Areia/Sujeira na Base e Quinas + Distance-Based Dithering Fade & Atmospheric Fog!
    injectRockShader(mat, cacheKey, triScale, sandTopAmt, baseSandAmt, tintRGB, fadeStart, fadeEnd, isSandDrift, skipDestruct) {
      const sunDir = this.sunDir;
      const dUniforms = this.desertUniforms;
      const sandAlbedo = this.sandTex.albedo;
      const sandNormal = this.sandTex.normalMap;
      const fStart = fadeStart !== undefined ? fadeStart : 2350.0;
      const fEnd = fadeEnd !== undefined ? fadeEnd : 3480.0;
      const snapDrift = Boolean(isSandDrift);
      const enableDestruct = !snapDrift && !skipDestruct;
      mat.customProgramCacheKey = () => cacheKey;

      const GLSL_TERRAIN_H = [
        'float rSstep(float e0, float e1, float x){',
        '  float t = clamp((x - e0) / max(0.0001, e1 - e0), 0.0, 1.0);',
        '  return t * t * (3.0 - 2.0 * t);',
        '}',
        'float rTerrainH(vec2 p, vec3 sunD){',
        '  float x = p.x; float z = p.y;',
        '  float r = length(p);',
        '  float warp1 = sin(x * 0.0115 + z * 0.0085) * 14.0;',
        '  float warp2 = cos(z * 0.014 - x * 0.009) * 9.5;',
        '  float u1 = (x * 0.024 + z * 0.017) + warp1 * 0.032;',
        '  float u2 = (z * 0.031 - x * 0.019) + warp2 * 0.028;',
        '  float ridge1 = 1.0 - abs(sin(u1));',
        '  float ridge2 = 1.0 - abs(sin(u2 + 0.9));',
        '  float swell = sin(x * 0.013 - z * 0.011) * 0.5 + 0.5;',
        '  float macroWave = sin(x * 0.0042 + z * 0.0036 + cos(z * 0.0028) * 1.6) * 0.5 + 0.5;',
        '  float rawDunes = (ridge1 * ridge1 * 3.2 + ridge2 * ridge2 * 1.45 + swell * 1.4 + macroWave * 3.8) - 3.4;',
        '  float basinWave = sin(x * 0.0048 + cos(z * 0.0042) * 1.8) * cos(z * 0.0046 - sin(x * 0.0039) * 1.6);',
        '  float flatPlainMask = max(1.0 - rSstep(28.0, 96.0, r), rSstep(-0.15, 0.52, basinWave) * 0.84);',
        '  float h = rawDunes * mix(0.92, 0.14, flatPlainMask);',
        '  if (r > 155.0 && r < 1150.0) {',
        '    float escEnv = rSstep(155.0, 265.0, r) * (1.0 - rSstep(880.0, 1150.0, r));',
        '    float escCurve = sin(x * 0.0034 + cos(z * 0.0039) * 2.2 + sin((x - z) * 0.0022) * 1.4) + 0.45 * cos(z * 0.0052 - x * 0.0028);',
        '    float angToSun0 = (x * sunD.x + z * sunD.z) / max(1.0, r);',
        '    if (angToSun0 < 0.78) {',
        '      h += (rSstep(0.52, 0.72, escCurve) * 44.0 + rSstep(0.88, 1.06, escCurve) * 36.0) * escEnv;',
        '    }',
        '  }',
        '  if (r > 260.0) {',
        '    float env = rSstep(260.0, 800.0, r);',
        '    float bigWarp = sin(x * 0.0036 - z * 0.0031) * 1.75;',
        '    float pk = max(0.0, sin(x * 0.0029 + z * 0.0023 + bigWarp) * cos(z * 0.0026 - x * 0.0021));',
        '    float peakCluster = pow(pk, 1.85);',
        '    float dA = 1.0 - abs(sin(x * 0.0058 + z * 0.0048 + bigWarp));',
        '    float angToSun = (x * sunD.x + z * sunD.z) / max(1.0, r);',
        '    float sunPass = 1.0 - 0.55 * pow(max(0.0, angToSun), 3.0);',
        '    h += env * peakCluster * (65.0 + dA * dA * 95.0) * sunPass;',
        '  }',
        '  if (r > 980.0) {',
        '    float fEnv = rSstep(980.0, 2380.0, r);',
        '    float megaR = 1.0 - abs(sin(x * 0.0022 - z * 0.0019 + sin(z * 0.0014) * 1.9));',
        '    float megaR2 = 0.5 + 0.5 * cos(x * 0.0016 + z * 0.0020);',
        '    float angToSun = (x * sunD.x + z * sunD.z) / max(1.0, r);',
        '    float sunPass2 = 1.0 - 0.45 * pow(max(0.0, angToSun), 4.0);',
        '    h += fEnv * (megaR * megaR * 145.0 + megaR2 * 48.0) * sunPass2;',
        '  }',
        '  // Inclui os penhascos e crateras reais no rTerrainH para ZERO desencontro entre altura do solo e base das rochas!',
        '  if (abs(x) < 460.0 && z < -45.0 && z > -390.0) {',
        '    float cZ = -172.0 + sin(x * 0.0085) * 74.0 + cos(x * 0.019 + 0.7) * 32.0 + sin(x * 0.037 - 1.1) * 14.0;',
        '    float wallCrag = sin(x * 0.068 + z * 0.058) * 9.5 + cos(x * 0.13 - z * 0.11) * 4.5;',
        '    float dcMain = abs(z - cZ) + wallCrag * 0.65;',
        '    float halfW = 46.0 + sin(x * 0.017) * 17.0 + cos(z * 0.022) * 11.0;',
        '    float tBr = clamp((-z - 135.0) / 195.0, 0.0, 1.0);',
        '    float brX = -75.0 - tBr * 165.0 + sin(tBr * 3.14159265 * 2.2) * 48.0;',
        '    float dcBranch = (z < -125.0 && z > -340.0) ? (abs(x - brX) + wallCrag * 0.55 + (1.0 - sin(tBr * 3.14159265)) * 18.0) : 999.0;',
        '    float dc = min(dcMain, dcBranch * 1.12);',
        '    if (dc < halfW + 22.0) {',
        '      float lenMask = 1.0 - rSstep(310.0, 445.0, abs(x));',
        '      float dropT = 1.0 - rSstep(halfW - 16.0, halfW + 15.0, dc);',
        '      float strataStep = dropT + sin(dropT * 3.14159265 * 3.0) * 0.038 * dropT * (1.0 - dropT);',
        '      float abyssFloor = -84.0 + sin(x * 0.055 + z * 0.04) * 2.2;',
        '      h = mix(h, abyssFloor, clamp(strataStep * lenMask, 0.0, 1.0));',
        '    }',
        '  }',
        '  {',
        '    vec2 d1v = vec2(x - 168.0, z - 116.0);',
        '    float d1 = length(d1v);',
        '    if (d1 < 112.0) {',
        '      float a1 = atan(d1v.y, d1v.x);',
        '      float rim1 = 66.0 + sin(a1 * 3.0 + 0.4) * 16.0 + cos(a1 * 5.0) * 9.5 + sin(a1 * 9.0) * 4.5;',
        '      float drop1 = 1.0 - rSstep(rim1 - 15.0, rim1 + 13.0, d1);',
        '      float step1 = drop1 + sin(drop1 * 3.14159265 * 3.0) * 0.035 * drop1 * (1.0 - drop1);',
        '      h = mix(h, -86.0 + sin(x * 0.06 - z * 0.05) * 1.8, clamp(step1, 0.0, 1.0));',
        '    }',
        '  }',
        '  {',
        '    float bendZ = (z - 75.0);',
        '    float bendX = (x + 245.0) - (bendZ * bendZ) * 0.0055;',
        '    vec2 d2v = vec2(bendX / 1.32, bendZ / 1.08);',
        '    float d2 = length(d2v);',
        '    if (d2 < 96.0) {',
        '      float a2 = atan(d2v.y, d2v.x);',
        '      float rim2 = 58.0 + sin(a2 * 3.0 + 1.2) * 13.0 + cos(a2 * 6.0) * 6.5;',
        '      float drop2 = 1.0 - rSstep(rim2 - 14.0, rim2 + 13.0, d2);',
        '      h = mix(h, -76.0 + cos(x * 0.05 + z * 0.05) * 2.0, clamp(drop2, 0.0, 1.0));',
        '    }',
        '  }',
        '  return h;',
        '}',
      ].join('\n');

      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uRSunDir = { value: sunDir };
        shader.uniforms.uRCloudTime = dUniforms ? dUniforms.uCloudTime : { value: 0 };
        shader.uniforms.uRTriScale = { value: triScale };
        shader.uniforms.uRSandTop = { value: sandTopAmt };
        shader.uniforms.uRBaseSand = { value: baseSandAmt };
        shader.uniforms.uRTint = { value: new THREE.Vector3(tintRGB[0], tintRGB[1], tintRGB[2]) };
        shader.uniforms.uRSandMap = { value: sandAlbedo };
        shader.uniforms.uRSandNor = { value: sandNormal };
        shader.uniforms.uRFadeStart = { value: fStart };
        shader.uniforms.uRFadeEnd = { value: fEnd };
        if (enableDestruct && this.destructUniforms) {
          shader.uniforms.uHasDestruct = this.destructUniforms.uHasDestruct;
          shader.uniforms.uTunnelsA = this.destructUniforms.uTunnelsA;
          shader.uniforms.uTunnelsB = this.destructUniforms.uTunnelsB;
          shader.uniforms.uMeltA    = this.destructUniforms.uMeltA;
          shader.uniforms.uMeltB    = this.destructUniforms.uMeltB;
        }

        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', [
            '#include <common>',
            'uniform vec3 uRSunDir;',
            'varying vec3 vRWPos;',
            'varying vec3 vRWNorm;',
            'varying float vRLocalY;',
            'varying float vRGndY;',
            GLSL_TERRAIN_H,
          ].join('\n'))
          .replace('#include <begin_vertex>', [
            '#include <begin_vertex>',
            'vRLocalY = position.y;',
            'vec4 rWp4 = vec4(transformed, 1.0);',
            '#ifdef USE_INSTANCING',
            '  rWp4 = instanceMatrix * rWp4;',
            '  vec3 rInN = mat3(instanceMatrix) * objectNormal;',
            '#else',
            '  vec3 rInN = objectNormal;',
            '#endif',
            'rWp4 = modelMatrix * rWp4;',
            'float rBaseH = rTerrainH(rWp4.xz, uRSunDir);',
            snapDrift ? 'rWp4.y += rBaseH;' : '',
            'vRGndY = rBaseH;',
            'vRWPos = rWp4.xyz;',
            '// Normal em world-space exata via inversa-transposta (transformedNormal * viewMatrix) -> ZERO esticamento triplanar em escalas não-uniformes!',
            'vRWNorm = normalize((vec4(normalize(transformedNormal), 0.0) * viewMatrix).xyz);',
          ].join('\n'));

        if (snapDrift) {
          shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', [
            'vec4 mvPosition = viewMatrix * rWp4;',
            'gl_Position = projectionMatrix * mvPosition;',
          ].join('\n'));
        }

        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', [
            '#include <common>',
            'varying vec3 vRWPos;',
            'varying vec3 vRWNorm;',
            'varying float vRLocalY;',
            'varying float vRGndY;',
            'uniform vec3 uRSunDir;',
            'uniform float uRCloudTime;',
            'uniform float uRTriScale;',
            'uniform float uRSandTop;',
            'uniform float uRBaseSand;',
            'uniform vec3 uRTint;',
            'uniform sampler2D uRSandMap;',
            'uniform sampler2D uRSandNor;',
            'uniform float uRFadeStart;',
            'uniform float uRFadeEnd;',
            enableDestruct ? 'uniform float uHasDestruct;\nuniform vec4 uTunnelsA[10];\nuniform vec4 uTunnelsB[10];\nuniform vec4 uMeltA[24];\nuniform vec4 uMeltB[24];' : '',
            'float rSandMixVar;',
            'float rFootBlendVar;',
            'vec3 rDestructGlowVar;',
            'float rHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
            'float rNoise(vec2 p){',
            '  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);',
            '  return mix(mix(rHash(i), rHash(i + vec2(1.0, 0.0)), u.x), mix(rHash(i + vec2(0.0, 1.0)), rHash(i + vec2(1.0, 1.0)), u.x), u.y);',
            '}',
            'float rCloud(vec2 wp, float t){',
            '  float cu = wp.x * 0.0092 - t * 0.016;',
            '  float cv = wp.y * 0.0092 - t * 0.007;',
            '  float cw1 = sin(cu * 1.15 + cos(cv * 0.85) * 1.4) * cos(cv * 1.05 - sin(cu * 0.72) * 1.2);',
            '  float cw2 = sin(cu * 2.3 - cv * 1.7 + 1.2) * 0.5 + 0.5;',
            '  return smoothstep(0.58, 0.80, (cw1 * 0.5 + 0.5) * 0.68 + cw2 * 0.32);',
            '}',
          ].join('\n'))
          .replace('#include <map_fragment>', [
            'float rLodDist = length(vRWPos - cameraPosition);',
            'vec3 rNW = normalize(vRWNorm);',
            'vec3 rNabs = pow(abs(rNW), vec3(4.0));',
            'vec3 rW = rNabs / max(0.0001, rNabs.x + rNabs.y + rNabs.z);',
            '// PROJECAO TRIPLANAR MULTI-ESCALA COM LOD DE DISTANCIA (pula 3 fetches distantes -> muito mais leve na GPU!)',
            'float rMacro = rNoise(vRWPos.xz * 0.015 + vRWPos.y * 0.022);',
            'float rWarpR = (rMacro - 0.5) * 1.8;',
            'float scLo = uRTriScale * 0.48;',
            'vec3 rTxLo = mapTexelToLinear(texture2D(map, vRWPos.zy * scLo + vec2(rWarpR * 0.12, 0.0))).rgb;',
            'vec3 rTyLo = mapTexelToLinear(texture2D(map, vRWPos.xz * scLo + vec2(0.0, rWarpR * 0.12))).rgb;',
            'vec3 rTzLo = mapTexelToLinear(texture2D(map, vRWPos.xy * scLo + vec2(rWarpR * 0.12, 0.0))).rgb;',
            'vec3 rTri = rTxLo * rW.x + rTyLo * rW.y + rTzLo * rW.z;',
            'if (rLodDist < 260.0) {',
            '  float scHi = uRTriScale * 1.65;',
            '  vec3 rTxHi = mapTexelToLinear(texture2D(map, vRWPos.zy * scHi + vec2(0.37, 0.19))).rgb;',
            '  vec3 rTyHi = mapTexelToLinear(texture2D(map, vRWPos.xz * scHi + vec2(0.19, 0.53))).rgb;',
            '  vec3 rTzHi = mapTexelToLinear(texture2D(map, vRWPos.xy * scHi + vec2(0.61, 0.29))).rgb;',
            '  vec3 rTriHi = rTxHi * rW.x + rTyHi * rW.y + rTzHi * rW.z;',
            '  rTri = mix(rTri, rTri * (0.55 + rTriHi * 0.92), 0.65);',
            '}',
            '// Estratos sedimentares VOLUMÉTRICOS, fendas profundas e micro-facetas de arenito (ZERO parede lisa!):',
            'float rDip = vRWPos.y * 0.38 + vRWPos.x * 0.032 - vRWPos.z * 0.024 + rMacro * 4.2;',
            'float rStrata = sin(rDip) * 0.5 + 0.5;',
            'float rStrataFine = sin(rDip * 3.8 + rNoise(vRWPos.xz * 0.14) * 2.6) * 0.5 + 0.5;',
            'float rStrataLedge = smoothstep(0.18, 0.85, fract(rDip * 0.35 + rStrataFine * 0.25));',
            'float rCrackA = smoothstep(0.05, 0.26, abs(rNoise(vRWPos.xz * 0.20 + vRWPos.y * 0.28) - 0.5) * 2.0);',
            'float rCrackB = smoothstep(0.04, 0.20, abs(rNoise(vRWPos.xy * 0.55 - vRWPos.yz * 0.42) - 0.5) * 2.0);',
            'float rCrack = rCrackA * mix(0.62, 1.0, rCrackB);',
            'float rCavityShade = mix(0.42, 1.18, rStrata * 0.42 + rStrataFine * 0.24 + rStrataLedge * 0.18 + rMacro * 0.16) * mix(0.48, 1.0, rCrack);',
            'vec3 rBaseCol = rTri * uRTint * rCavityShade;',
            '// Altura real em metros acima da areia do deserto (com penhascos/crateras incluidos!)',
            'float rGroundY = vRGndY;',
            'float rHAbove = max(0.0, vRWPos.y - rGroundY);',
            'float rCornerWave = rNoise(vRWPos.xz * 0.09 + vec2(2.7, -1.9)) * 1.45 + rNoise(vRWPos.xz * 0.34) * 0.55;',
            'float rSkirtH = 1.45 + rCornerWave;',
            '// Saia de areia suave APENAS junto ao chao (nao vaza esticada para cima nas paredes verticais!)',
            'float rSlopeAllow = mix(0.45, 1.0, smoothstep(0.05, 0.55, rNW.y));',
            'float rWorldFootSand = pow(clamp(1.0 - smoothstep(0.10, rSkirtH, rHAbove), 0.0, 1.0), 1.35) * rSlopeAllow;',
            'float rGrit = rNoise(vRWPos.xz * 1.45 + vRWPos.y * 1.85);',
            'float rCrevNoise = rNoise(vRWPos.xz * 0.48 + vRWPos.y * 0.42) * 0.62 + rGrit * 0.38;',
            'float rWallDirt = (1.0 - smoothstep(0.45, rSkirtH + 3.8, rHAbove)) * smoothstep(0.38, 0.84, rCrevNoise + (1.0 - rStrata) * 0.20) * 0.56;',
            'float rTopSand = smoothstep(0.62, 0.92, rNW.y) * uRSandTop * 0.72;',
            'float rSandMix = clamp(max(rWorldFootSand * clamp(uRBaseSand, 0.0, 1.0), rTopSand * (0.72 + 0.34 * rGrit)), 0.0, 0.96);',
            'rSandMixVar = rSandMix;',
            'rFootBlendVar = clamp(rWorldFootSand * 0.72, 0.0, 0.72);',
            '// Mistura de areia multi-padrao (2 angulos rotacionados -> ZERO listra esticada na rocha!)',
            'vec2 rUvA = vec2(vRWPos.x, -vRWPos.z) * 0.115;',
            'vec2 rUvB = vec2(rUvA.x * 0.68 - rUvA.y * 0.73, rUvA.x * 0.73 + rUvA.y * 0.68) * 1.58;',
            'vec3 rGroundTex = mix(mapTexelToLinear(texture2D(uRSandMap, rUvA)).rgb, mapTexelToLinear(texture2D(uRSandMap, rUvB)).rgb, 0.46);',
            'float rSunFace = clamp(dot(normalize(mix(rNW, vec3(0.0, 1.0, 0.0), rFootBlendVar * 0.80)), normalize(uRSunDir)) * 0.68 + 0.50, 0.0, 1.0);',
            'vec3 rCValley = pow(vec3(0.72, 0.435, 0.212), vec3(2.2));',
            'vec3 rCMid    = pow(vec3(0.863, 0.612, 0.353), vec3(2.2));',
            'vec3 rCCrest  = pow(vec3(0.941, 0.757, 0.478), vec3(2.2));',
            'float rCrestT = clamp((rGroundY + 4.0) / 56.0, 0.0, 1.0);',
            'vec3 rGroundVertCol = mix(rCValley, rCMid, rSunFace);',
            'rGroundVertCol = mix(rGroundVertCol, rCCrest, min(1.0, rCrestT * 0.50 + pow(rSunFace, 2.4) * 0.30));',
            'float rM0 = rNoise(vRWPos.xz * 0.0085 + vec2(7.3, -4.1));',
            'float rM1 = rNoise(vRWPos.xz * 0.032);',
            'float rM2 = rNoise(vRWPos.xz * 0.14 + vec2(3.1, 1.7));',
            'vec3 rSandCol = rGroundTex * rGroundVertCol * mix(0.84, 1.13, rM0 * 0.38 + rM1 * 0.42 + rM2 * 0.20);',
            '// Harmoniza base de areia das rochas com tons quentes de ocre/enxofre escuro do deserto (SEM geada branca desconexa!)',
            'float rSulfM = smoothstep(0.52, 0.84, rNoise(vRWPos.xz * 0.022 + vec2(1.5, -1.2)));',
            'rSandCol = mix(rSandCol, vec3(0.58, 0.38, 0.12) * (0.70 + 0.34 * rM2), rSulfM * 0.32);',
            'vec3 rDirtyRockCol = mix(rBaseCol * 0.82, rSandCol * 0.84, 0.50);',
            'vec3 rWallLayered = mix(rBaseCol, rDirtyRockCol, clamp(rWallDirt * 0.90, 0.0, 0.68));',
            'diffuseColor.rgb = mix(rWallLayered, rSandCol, rSandMix);',
            'rDestructGlowVar = vec3(0.0);',
            enableDestruct ? [
              '// INTERIOR MAIS ESCURO AUTOMATICO DA PROPRIA ROCHA (DoubleSide -> quando o buraco abre, mostra o interior real da rocha SEM tubo flutuante!)',
              'if (!gl_FrontFacing) {',
              '  diffuseColor.rgb = rBaseCol * vec3(0.24, 0.19, 0.17);',
              '}',
              'if (uHasDestruct > 0.5 && rLodDist < 340.0) {',
              '// Ruido calculado 1x fora dos loops -> 6x mais rapido para compilar no FXC/ANGLE D3D11!',
              'float tunJag = rNoise(vRWPos.xy * 0.55 + vRWPos.yz * 0.55) * 0.34 + rNoise(vRWPos.xz * 1.45) * 0.18;',
              'float tunCrkN = rNoise(vRWPos.xz * 0.7) * 4.5;',
              '// 1) BURACOS / TUNEIS REAIS CSG + RACHADURAS ESCURAS RADIAIS NAS PAREDES DA ROCHA!',
              'for (int ti = 0; ti < 10; ti++) {',
              '  vec4 tA = uTunnelsA[ti];',
              '  if (tA.w > 0.05) {',
              '    vec4 tB = uTunnelsB[ti];',
              '    vec3 ab = tB.xyz - tA.xyz;',
              '    float ab2 = max(0.001, dot(ab, ab));',
              '    float proj = clamp(dot(vRWPos - tA.xyz, ab) / ab2, 0.0, 1.0);',
              '    vec3 clPt = tA.xyz + ab * proj;',
              '    float dTun = length(vRWPos - clPt);',
              '    float flare = mix(0.95, 1.32, smoothstep(0.55, 1.0, proj));',
              '    float holeR = tA.w * flare * (0.76 + tunJag);',
              '    if (dTun < holeR) discard;',
              '    if (dTun < tA.w * 2.55) {',
              '      float rimT = 1.0 - smoothstep(holeR, tA.w * 2.35, dTun);',
              '      vec3 offC = vRWPos - clPt;',
              '      float cAng = atan(offC.y, offC.x + offC.z);',
              '      float radCrack = smoothstep(0.76, 0.96, abs(sin(cAng * 7.0 + tunCrkN))) * (1.0 - smoothstep(holeR, tA.w * 2.50, dTun));',
              '      vec3 innerDarkRock = rBaseCol * vec3(0.22, 0.16, 0.14);',
              '      diffuseColor.rgb = mix(diffuseColor.rgb, innerDarkRock, clamp(rimT * 0.88 + radCrack * 0.85, 0.0, 0.96));',
              '      if (tB.w > 0.01) {',
              '        float hotEdge = pow(clamp(1.0 - smoothstep(holeR, holeR + tA.w * 0.42, dTun), 0.0, 1.0), 2.0) * tB.w;',
              '        rDestructGlowVar += mix(vec3(0.95, 0.18, 0.02), vec3(1.65, 0.72, 0.22), hotEdge) * hotEdge * 0.78;',
              '      }',
              '    }',
              '  }',
              '}',
              '// 2) RASTRO CONTINUO DE DERRETIMENTO DO LASER NAS ROCHAS (loop leve de distancia + sombreamento unico fora do loop!)',
              'float bestMeltNorm = 9.0;',
              'float bestMeltHeat = 0.0;',
              'float bestDripStr  = 0.0;',
              'for (int mi = 0; mi < 24; mi++) {',
              '  vec4 mA = uMeltA[mi];',
              '  if (mA.w > 0.05) {',
              '    vec4 mB = uMeltB[mi];',
              '    vec3 mab = mB.xyz - mA.xyz;',
              '    float mab2 = max(0.0004, dot(mab, mab));',
              '    float mProj = clamp(dot(vRWPos - mA.xyz, mab) / mab2, 0.0, 1.0);',
              '    vec3 mCl = mA.xyz + mab * mProj;',
              '    vec3 mDiff = vRWPos - mCl;',
              '    float invRad = 1.0 / max(0.05, mA.w);',
              '    float normD = length(mDiff) * invRad;',
              '    float dripHorizN = length(mDiff.xz) * invRad;',
              '    float dripDropN = (mCl.y - vRWPos.y) * invRad;',
              '    float inD = (dripDropN > 0.0 && dripDropN < 3.5 && dripHorizN < 0.72) ? (1.0 - dripDropN * 0.28) * (1.0 - dripHorizN * 1.35) : 0.0;',
              '    if (normD < bestMeltNorm) { bestMeltNorm = normD; bestMeltHeat = max(bestMeltHeat, mB.w); }',
              '    else if (normD < 1.75) { bestMeltHeat = max(bestMeltHeat, mB.w * 0.85); }',
              '    if (inD > bestDripStr) { bestDripStr = inD; bestMeltHeat = max(bestMeltHeat, mB.w); }',
              '  }',
              '}',
              'if (bestMeltNorm < 1.75 || bestDripStr > 0.02) {',
              '  float mN = rNoise(vRWPos.xz * 1.8 + vRWPos.y * 2.1 + vec2(0.0, uRCloudTime * 0.45));',
              '  float grooveCore = 1.0 - smoothstep(0.08, 0.58 + 0.28 * mN, bestMeltNorm);',
              '  float charHalo = 1.0 - smoothstep(0.45, 1.45 + 0.25 * mN, bestMeltNorm);',
              '  float dripNoise = rNoise(vec2(vRWPos.x * 2.8 + vRWPos.z * 2.8, vRWPos.y * 0.9 + uRCloudTime * 0.35));',
              '  float inDrip = clamp(bestDripStr * smoothstep(0.32, 0.75, dripNoise) * 1.35, 0.0, 1.0);',
              '  float totalMelt = max(grooveCore, inDrip * 0.85);',
              '  float totalChar = max(charHalo, inDrip * 0.95);',
              '  vec3 slagDark = vec3(0.025, 0.015, 0.012) * (0.7 + 0.5 * mN);',
              '  diffuseColor.rgb = mix(diffuseColor.rgb, slagDark, clamp(totalChar * 0.94, 0.0, 0.96));',
              '  if (bestMeltHeat > 0.01) {',
              '    float pulse = 0.85 + 0.15 * sin(uRCloudTime * 8.0 + mN * 6.28);',
              '    vec3 lavaCol = mix(vec3(1.15, 0.14, 0.01), vec3(2.55, 1.48, 0.46), pow(clamp(totalMelt, 0.0, 1.0), 1.45));',
              '    rDestructGlowVar += lavaCol * (totalMelt * 1.55 + totalChar * 0.16) * bestMeltHeat * pulse;',
              '  }',
              '}',
              '}',
            ].join('\n') : '',
            'float rCSh = rCloud(vRWPos.xz, uRCloudTime);',
            'diffuseColor.rgb *= mix(vec3(1.0), vec3(0.52, 0.48, 0.54), rCSh * 0.72);',
          ].join('\n'))
          .replace('#include <normal_fragment_maps>', [
            '// Normal Map TRIPLANAR MULTI-ESCALA + RELEVO VOLUMÉTRICO DE ESTRATOS E FENDAS (ZERO parede lisa mesmo de perto!)',
            'vec3 rNWn = normalize(vRWNorm);',
            'vec3 rNabn = pow(abs(rNWn), vec3(4.0));',
            'vec3 rWn = rNabn / max(0.0001, rNabn.x + rNabn.y + rNabn.z);',
            'float scN1 = uRTriScale * 0.72;',
            'vec3 nX1 = texture2D(normalMap, vRWPos.zy * scN1).xyz * 2.0 - 1.0;',
            'vec3 nY1 = texture2D(normalMap, vRWPos.xz * scN1).xyz * 2.0 - 1.0;',
            'vec3 nZ1 = texture2D(normalMap, vRWPos.xy * scN1).xyz * 2.0 - 1.0;',
            'vec3 nX = nX1, nY = nY1, nZ = nZ1;',
            'if (rLodDist < 140.0) {',
            '  float scN2 = uRTriScale * 2.35;',
            '  vec3 nX2 = texture2D(normalMap, vRWPos.zy * scN2 + vec2(0.31, 0.17)).xyz * 2.0 - 1.0;',
            '  vec3 nY2 = texture2D(normalMap, vRWPos.xz * scN2 + vec2(0.17, 0.43)).xyz * 2.0 - 1.0;',
            '  vec3 nZ2 = texture2D(normalMap, vRWPos.xy * scN2 + vec2(0.53, 0.29)).xyz * 2.0 - 1.0;',
            '  nX = normalize(nX1 * 0.65 + nX2 * 0.55);',
            '  nY = normalize(nY1 * 0.65 + nY2 * 0.55);',
            '  nZ = normalize(nZ1 * 0.65 + nZ2 * 0.55);',
            '} else {',
            '  nX = normalize(nX1); nY = normalize(nY1); nZ = normalize(nZ1);',
            '}',
            '// Relevo procedural equilibrado de degraus de arenito + fraturas 3D (volumétrico SEM virar espelho branco!)',
            'float rDipN = vRWPos.y * 0.38 + vRWPos.x * 0.032 - vRWPos.z * 0.024 + rNoise(vRWPos.xz * 0.015 + vRWPos.y * 0.022) * 4.2;',
            'float rLedgeSlopeY = cos(rDipN) * 0.22 + cos(rDipN * 3.8) * 0.12;',
            'float rCragStep = (rNoise(vRWPos.xz * 0.24 + vRWPos.y * 0.34) - rNoise(vRWPos.xz * 0.24 + vRWPos.y * 0.34 + vec2(0.18, 0.0))) * 1.15;',
            'vec3 rTriWorldN = normalize(',
            '  vec3(rNWn.x, nX.y * 0.85 + rNWn.y + rLedgeSlopeY, nX.x * 0.85 + rNWn.z + rCragStep) * rWn.x +',
            '  vec3(nY.x * 0.80 + rNWn.x + rCragStep, rNWn.y, nY.y * 0.80 + rNWn.z) * rWn.y +',
            '  vec3(nZ.x * 0.85 + rNWn.x + rCragStep, nZ.y * 0.85 + rNWn.y + rLedgeSlopeY, rNWn.z) * rWn.z',
            ');',
            'float rFaceSign = gl_FrontFacing ? 1.0 : -1.0;',
            'vec3 rTriViewN = normalize((viewMatrix * vec4(rTriWorldN * rFaceSign, 0.0)).xyz);',
            'normal = normalize(mix(normal, rTriViewN, 0.90));',
            'vec2 rSandNxy = (texture2D(uRSandNor, vec2(vRWPos.x, -vRWPos.z) * 0.115).xy * 2.0 - 1.0) * 0.5;',
            'vec3 rGroundUpView = normalize((viewMatrix * vec4(rSandNxy.x * 0.25, 1.0, rSandNxy.y * 0.25, 0.0)).xyz);',
            'if (gl_FrontFacing) normal = normalize(mix(normal, rGroundUpView, rFootBlendVar * 0.85));',
          ].join('\n'))
          .replace('#include <aomap_fragment>', [
            '#include <aomap_fragment>',
            'float rBackDark = mix(0.32, 1.04, smoothstep(-0.35, 0.38, dot(normalize(vRWNorm), normalize(uRSunDir))));',
            'float rBaseOcc = mix(0.70, 1.0, smoothstep(0.35, 4.5, max(0.0, vRWPos.y - vRGndY)));',
            'float rCavDepth = 1.0 - smoothstep(-82.0, -14.0, vRWPos.y);',
            'float rCavSun = mix(1.0, 0.08, pow(rCavDepth, 0.72));',
            'float rCavAmb = mix(1.0, 0.14, pow(rCavDepth, 0.78));',
            'reflectedLight.indirectDiffuse *= (gl_FrontFacing ? rBackDark * mix(rBaseOcc, 1.0, rFootBlendVar) : 0.42) * rCavAmb;',
            '// Controla exposição solar nas rochas mantendo brilho natural diurno sem estourar branco!',
            'reflectedLight.directDiffuse *= 0.82 * rCavSun;',
            'reflectedLight.directSpecular *= 0.06 * rCavSun;',
            'reflectedLight.indirectSpecular *= 0.12 * rCavAmb;',
          ].join('\n'))
          .replace('#include <dithering_fragment>', [
            'vec3 rToCam = vRWPos - cameraPosition;',
            'float rDist = length(rToCam);',
            'vec3 rRayD = rToCam / max(0.001, rDist);',
            'vec3 rSunN = normalize(uRSunDir);',
            'vec3 rNWFinal = normalize(vRWNorm);',
            'float rSunDot = max(dot(rRayD, rSunN), 0.0);',
            'float rNdlSun = dot(rNWFinal, rSunN);',
            'float rCavDith = 1.0 - smoothstep(-82.0, -14.0, vRWPos.y);',
            'float rCavSunD = mix(1.0, 0.08, pow(rCavDith, 0.74));',
            '// Iluminacao SOLAR DRAMATICA nas rochas: atenua progressivamente no fundo de cavernas longe da luz!',
            'float rSunRim = pow(max(1.0 - abs(dot(rNWFinal, -rRayD)), 0.0001), 2.1) * smoothstep(-0.12, 0.72, rNdlSun) * rCavSunD;',
            'float rStrataGlow = smoothstep(0.15, 0.88, rNdlSun) * (0.45 + 0.55 * smoothstep(0.25, 0.90, fract(vRWPos.y * 0.14))) * smoothstep(0.10, 0.65, abs(rNWFinal.x) + abs(rNWFinal.z)) * rCavSunD;',
            'float rSandBounce = smoothstep(0.35, -0.45, rNdlSun) * (1.0 - smoothstep(1.0, 28.0, max(0.0, vRWPos.y - vRGndY))) * mix(1.0, 0.15, rCavDith);',
            'if (gl_FrontFacing) {',
            '  gl_FragColor.rgb += vec3(1.00, 0.58, 0.20) * rSunRim * 0.42 * smoothstep(5200.0, 120.0, rDist);',
            '  gl_FragColor.rgb += vec3(0.96, 0.48, 0.16) * rStrataGlow * 0.22 * smoothstep(4600.0, 180.0, rDist);',
            '  gl_FragColor.rgb += vec3(0.46, 0.19, 0.06) * rSandBounce * 0.24;',
            '}',
            '// Compressão suave de altas luzes nas rochas -> ZERO mancha branca estourada longe ou perto!',
            'gl_FragColor.rgb = gl_FragColor.rgb / (vec3(1.0) + max(gl_FragColor.rgb - vec3(0.70), vec3(0.0)) * 0.52);',
            'gl_FragColor.rgb *= mix(1.0, 0.34, rCavDith);',
            'gl_FragColor.rgb += rDestructGlowVar;',
            'float rAvgY = 0.5 * (cameraPosition.y + vRWPos.y);',
            'float rHeightDensity = exp(-max(0.0, rAvgY + 42.0) * 0.0036);',
            'float rValleyPool = exp(-max(0.0, vRWPos.y + 45.0) * 0.013) * smoothstep(140.0, 720.0, rDist) * 0.36;',
            '// Perspectiva aérea cinematográfica em camadas douradas/terracota (ou escuridão abissal dentro de cavernas!)',
            'float rDistFog = 1.0 - exp(-max(0.0, rDist - 280.0) * (0.00010 + 0.00017 * rHeightDensity));',
            'float rFadeFogBoost = smoothstep(uRFadeStart * 0.78, uRFadeEnd, rDist) * 0.86;',
            'float rCavFogBoost = rCavDith * smoothstep(18.0, 130.0, rDist) * 0.56;',
            'float rFogAmt = clamp(max(max(max(rDistFog, rValleyPool), rFadeFogBoost), rCavFogBoost), 0.0, 0.90);',
            'vec3 rFogBase = mix(vec3(0.68, 0.40, 0.26), vec3(0.94, 0.64, 0.38), smoothstep(-40.0, 240.0, vRWPos.y));',
            'vec3 rFogHorizon = vec3(0.98, 0.68, 0.40);',
            'rFogBase = mix(rFogBase, rFogHorizon, smoothstep(260.0, 2200.0, rDist) * 0.66);',
            'vec3 rFogSun = vec3(1.00, 0.78, 0.48);',
            'vec3 rFogCol = mix(rFogBase, rFogSun, pow(rSunDot, 2.2) * 0.78);',
            'rFogCol = mix(rFogCol, vec3(0.024, 0.012, 0.008), (1.0 - smoothstep(-70.0, -14.0, vRWPos.y)) * 0.92);',
            'gl_FragColor.rgb = mix(gl_FragColor.rgb, rFogCol, rFogAmt);',
            '// Sistema de Distance-Based Dithering Fade (transição suave sem pop-in e sem transparência artificial):',
            'float rFadeVis = 1.0 - smoothstep(uRFadeStart, uRFadeEnd, rDist);',
            'if (rFadeVis < 0.999) {',
            '  float rDith = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));',
            '  if (rDith > rFadeVis) discard;',
            '}',
            '#include <dithering_fragment>',
          ].join('\n'));
      };
    }

    // Shader de Flora Viva (Vento + Poeira da cor do chão na base + Atmospheric Distance Fog + Distance-Based Dithering Fade!)
    injectFloraShader(mat, cacheKey, windAmp, sandBaseH, sandStrength, isCactus, fadeStart, fadeEnd) {
      const sunDir = this.sunDir;
      const dUniforms = this.desertUniforms;
      const wUniforms = this.windUniforms;
      const fStart = fadeStart !== undefined ? fadeStart : 240.0;
      const fEnd = fadeEnd !== undefined ? fadeEnd : 380.0;
      mat.customProgramCacheKey = () => 'desert_flora_unified_v144';
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uFSunDir = { value: sunDir };
        shader.uniforms.uFCloudTime = dUniforms ? dUniforms.uCloudTime : { value: 0 };
        shader.uniforms.uFWindTime = wUniforms.uWindTime;
        shader.uniforms.uFWindAmp = { value: windAmp };
        shader.uniforms.uFSandBaseH = { value: sandBaseH };
        shader.uniforms.uFSandStr = { value: sandStrength };
        shader.uniforms.uFIsCactus = { value: isCactus ? 1.0 : 0.0 };
        shader.uniforms.uFFadeStart = { value: fStart };
        shader.uniforms.uFFadeEnd = { value: fEnd };

        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', [
            '#include <common>',
            'uniform float uFWindTime;',
            'uniform float uFWindAmp;',
            'varying vec3 vFWPos;',
            'varying vec3 vFWNorm;',
            'varying float vFLocalY;',
          ].join('\n'))
          .replace('#include <begin_vertex>', [
            '#include <begin_vertex>',
            'vFLocalY = position.y;',
            'vec4 fWp0 = vec4(transformed, 1.0);',
            '#ifdef USE_INSTANCING',
            '  fWp0 = instanceMatrix * fWp0;',
            '  vec3 fInN = mat3(instanceMatrix) * objectNormal;',
            '#else',
            '  vec3 fInN = objectNormal;',
            '#endif',
            'vec3 fWBase = (modelMatrix * fWp0).xyz;',
            'float fGust = sin(uFWindTime * 2.4 + fWBase.x * 0.22 + fWBase.z * 0.14) + 0.45 * cos(uFWindTime * 4.3 - fWBase.x * 0.35 + fWBase.z * 0.28);',
            'float fFlex = clamp(position.y, 0.0, 1.0) * clamp(position.y, 0.0, 1.0);',
            'transformed.x += (0.55 + fGust * 0.55) * fFlex * uFWindAmp;',
            'transformed.z += (0.24 + fGust * 0.25) * fFlex * uFWindAmp;',
            'vec4 fWp1 = vec4(transformed, 1.0);',
            '#ifdef USE_INSTANCING',
            '  fWp1 = instanceMatrix * fWp1;',
            '#endif',
            'vFWPos = (modelMatrix * fWp1).xyz;',
            'vFWNorm = normalize(mat3(modelMatrix) * fInN);',
          ].join('\n'));

        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', [
            '#include <common>',
            'varying vec3 vFWPos;',
            'varying vec3 vFWNorm;',
            'varying float vFLocalY;',
            'uniform vec3 uFSunDir;',
            'uniform float uFCloudTime;',
            'uniform float uFSandBaseH;',
            'uniform float uFSandStr;',
            'uniform float uFIsCactus;',
            'uniform float uFFadeStart;',
            'uniform float uFFadeEnd;',
            'float fHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
            'float fNoise(vec2 p){',
            '  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);',
            '  return mix(mix(fHash(i), fHash(i + vec2(1.0, 0.0)), u.x), mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), u.x), u.y);',
            '}',
            'float fCloud(vec2 wp, float t){',
            '  float cu = wp.x * 0.0092 - t * 0.016;',
            '  float cv = wp.y * 0.0092 - t * 0.007;',
            '  float cw1 = sin(cu * 1.15 + cos(cv * 0.85) * 1.4) * cos(cv * 1.05 - sin(cu * 0.72) * 1.2);',
            '  float cw2 = sin(cu * 2.3 - cv * 1.7 + 1.2) * 0.5 + 0.5;',
            '  return smoothstep(0.58, 0.80, (cw1 * 0.5 + 0.5) * 0.68 + cw2 * 0.32);',
            '}',
          ].join('\n'))
          .replace('#include <map_fragment>', [
            '#include <map_fragment>',
            'float fGrit = fNoise(vFWPos.xz * 2.8 + vFWPos.y * 4.5);',
            'float fBaseDust = (1.0 - smoothstep(0.0, uFSandBaseH, vFLocalY)) * uFSandStr;',
            'float fCrevDust = smoothstep(0.52, 0.90, fGrit) * 0.24 * uFIsCactus;',
            'float fSandM = clamp((fBaseDust + fCrevDust) * (0.55 + 0.70 * fGrit), 0.0, 0.76);',
            'vec3 fSandCol = vec3(0.54, 0.23, 0.070) * (0.85 + 0.30 * fGrit);',
            'diffuseColor.rgb = mix(diffuseColor.rgb, fSandCol, fSandM);',
            'float fCSh = fCloud(vFWPos.xz, uFCloudTime);',
            'diffuseColor.rgb *= mix(vec3(1.0), vec3(0.56, 0.50, 0.54), fCSh * 0.68);',
          ].join('\n'))
          .replace('#include <aomap_fragment>', [
            '#include <aomap_fragment>',
            'float fBackDark = mix(0.54, 1.0, smoothstep(-0.30, 0.35, dot(normalize(vFWNorm), normalize(uFSunDir))));',
            'float fLowAO = mix(0.76, 1.0, smoothstep(0.0, 0.45, vFLocalY));',
            'reflectedLight.indirectDiffuse *= mix(fLowAO, fBackDark, uFIsCactus);',
          ].join('\n'))
          .replace('#include <dithering_fragment>', [
            'vec3 fToCam = vFWPos - cameraPosition;',
            'float fDist = length(fToCam);',
            'vec3 fRayD = fToCam / max(0.001, fDist);',
            'float fSunDot = max(dot(fRayD, normalize(uFSunDir)), 0.0);',
            'float fAvgY = 0.5 * (cameraPosition.y + vFWPos.y);',
            'float fHD = exp(-max(0.0, fAvgY + 42.0) * 0.0046);',
            'float fVPool = exp(-max(0.0, vFWPos.y + 52.0) * 0.015) * smoothstep(35.0, 260.0, fDist) * 0.52;',
            'float fDFog = 1.0 - exp(-max(0.0, fDist - 65.0) * (0.00032 + 0.00050 * fHD));',
            'float fFadeFogBoost = smoothstep(uFFadeStart * 0.65, uFFadeEnd, fDist) * 0.90;',
            'float fFogA = clamp(max(max(fDFog, fVPool), fFadeFogBoost), 0.0, 0.97);',
            'vec3 fFogB = mix(vec3(0.72, 0.48, 0.30), vec3(0.90, 0.62, 0.37), smoothstep(-60.0, 140.0, vFWPos.y));',
            'vec3 fFogHorizon = vec3(0.95, 0.65, 0.36);',
            'fFogB = mix(fFogB, fFogHorizon, smoothstep(110.0, 450.0, fDist) * 0.65);',
            'vec3 fFogC = mix(fFogB, vec3(0.99, 0.73, 0.44), pow(fSunDot, 2.5) * 0.74);',
            'gl_FragColor.rgb = mix(gl_FragColor.rgb, fFogC, fFogA);',
            '// Distance-Based Dithering Fade combinado com Atmospheric Distance Fog:',
            'float fFadeVis = 1.0 - smoothstep(uFFadeStart, uFFadeEnd, fDist);',
            'if (fFadeVis < 0.999) {',
            '  float fDith = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));',
            '  if (fDith > fFadeVis) discard;',
            '}',
            '#include <dithering_fragment>',
          ].join('\n'));
      };
    }

    buildMaterials() {
      // Penhascos, Mesas, Maciços & Arcos: DoubleSide + fosco real (SEM roughnessMap espelhado -> ZERO textura branca ao longe!)
      this.mesaMat = new THREE.MeshStandardMaterial({
        map: this.cliffDiff,
        normalMap: this.cliffNor,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughness: 0.96,
        metalness: 0.0,
        side: THREE.DoubleSide,
        vertexColors: true,
        envMapIntensity: 0.14,
        fog: false,
      });
      this.injectRockShader(this.mesaMat, 'desert_rock_destruct_v144', 0.020, 0.56, 0.92, [1.06, 0.78, 0.58], 7400.0, 9800.0, false);

      // Material dedicado para MONTANHAS COLOSSAIS NO HORIZONTE & PLATÔS DE DESERTO NO TOPO (visíveis até 6.8 km — sem loops de destruição!)
      this.horizonMountainMat = new THREE.MeshStandardMaterial({
        map: this.cliffDiff,
        normalMap: this.cliffNor,
        normalScale: new THREE.Vector2(1.30, 1.30),
        roughness: 0.95,
        metalness: 0.0,
        side: THREE.DoubleSide,
        vertexColors: false,
        envMapIntensity: 0.16,
        fog: false,
      });
      this.injectRockShader(this.horizonMountainMat, 'horizon_mountain_v144', 0.012, 0.88, 0.95, [1.08, 0.74, 0.52], 3800.0, 6800.0, false, true);

      this.pillarMat = new THREE.MeshStandardMaterial({
        map: this.cliffDiff,
        normalMap: this.cliffNor,
        normalScale: new THREE.Vector2(1.30, 1.30),
        roughness: 0.96,
        metalness: 0.0,
        side: THREE.DoubleSide,
        vertexColors: true,
        envMapIntensity: 0.14,
        fog: false,
      });
      this.injectRockShader(this.pillarMat, 'desert_rock_destruct_v144', 0.038, 0.68, 0.82, [1.14, 0.90, 0.72], 1850.0, 2650.0, false);

      this.boulderMat = new THREE.MeshStandardMaterial({
        map: this.cliffDiff,
        normalMap: this.cliffNor,
        normalScale: new THREE.Vector2(1.55, 1.55),
        roughness: 0.96,
        metalness: 0.02,
        side: THREE.DoubleSide,
        vertexColors: true,
        envMapIntensity: 0.12,
        fog: false,
      });
      // Arenito vulcânico escuro / terracota queimado 100% integrado à areia quente do deserto (sem pedras brancas!)
      this.injectRockShader(this.boulderMat, 'desert_rock_destruct_v144', 0.22, 0.22, 0.74, [0.56, 0.31, 0.17], 780.0, 1250.0, false);

      // Material de bancos 3D de areia acumulada nas quinas das rochas (100% MESMA TEXTURA E ONDAS DO CHAO NORMAL + snap ao terreno!)
      this.sandDriftMat = new THREE.MeshStandardMaterial({
        map: this.sandTex.albedo,
        normalMap: this.sandTex.normalMap,
        normalScale: new THREE.Vector2(0.72, 0.72),
        roughness: 0.90,
        metalness: 0.02,
        vertexColors: true,
        envMapIntensity: 0.24,
        fog: false,
      });
      this.injectRockShader(this.sandDriftMat, 'rock_sand_drift_v143', 0.1333333, 1.6, 1.6, [1.0, 1.0, 1.0], 340.0, 520.0, true);

      // Cactos Saguaro & Palma (100% sólidos + textura 1024px + poeira da cor do chão na base + Dithering Fade!)
      this.cactusMat = new THREE.MeshStandardMaterial({
        map: this.cactusTex.albedo,
        normalMap: this.cactusTex.normal,
        normalScale: new THREE.Vector2(1.25, 1.25),
        roughness: 0.84,
        metalness: 0.02,
        vertexColors: true,
        envMapIntensity: 0.24,
        fog: false,
      });
      this.injectFloraShader(this.cactusMat, 'desert_cactus_v45', 0.016, 0.34, 0.86, true, 275.0, 430.0);

      // Espinhos 3D reais nas costelas dos Saguaros (marfim-palha translúcido brilhando contra o sol!)
      this.cactusSpineMat = new THREE.MeshStandardMaterial({
        color: 0xe6d6ae,
        roughness: 0.70,
        metalness: 0.0,
        side: THREE.DoubleSide,
        vertexColors: true,
        envMapIntensity: 0.28,
        fog: false,
      });
      this.injectFloraShader(this.cactusSpineMat, 'desert_cactus_spines_v45', 0.016, 0.26, 0.55, false, 85.0, 145.0);

      // Grama dourada do deserto (alphaTest preservando lâminas + vento animado + Dithering Fade!)
      this.grassMat = new THREE.MeshStandardMaterial({
        map: this.grassTex,
        alphaTest: 0.22,
        side: THREE.DoubleSide,
        roughness: 0.90,
        metalness: 0.0,
        vertexColors: true,
        envMapIntensity: 0.20,
        fog: false,
      });
      this.injectFloraShader(this.grassMat, 'desert_grass_v45', 0.16, 0.36, 0.68, false, 145.0, 240.0);
      this.grassDepthMat = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: this.grassTex,
        alphaTest: 0.26,
        side: THREE.DoubleSide,
      });

      // Arbustos secos do deserto (sage-olive + vento suave + poeira na base + Dithering Fade!)
      this.shrubMat = new THREE.MeshStandardMaterial({
        map: this.shrubTex,
        alphaTest: 0.24,
        side: THREE.DoubleSide,
        roughness: 0.94,
        metalness: 0.0,
        vertexColors: true,
        envMapIntensity: 0.20,
        fog: false,
      });
      this.injectFloraShader(this.shrubMat, 'desert_shrub_v45', 0.085, 0.36, 0.72, false, 175.0, 285.0);
      this.shrubDepthMat = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: this.shrubTex,
        alphaTest: 0.28,
        side: THREE.DoubleSide,
      });
    }

    // Assets REALISTAS de Destruição de Rochas v57 (Textura Triplanar de Arenito + Interior Escuro — ZERO pedra amarela neon!)
    buildDestructionAssets() {
      this.chunkGeos = [
        buildFracturedChunkGeometry(11),
        buildFracturedChunkGeometry(29),
        buildFracturedChunkGeometry(47),
        buildFracturedChunkGeometry(73),
      ];
      const injectChunkTriplanar = (mat, key, hasMoltenVeins, tintRgb, uvScale) => {
        const sunDir = this.sunDir;
        const tR = tintRgb ? tintRgb[0] : 1.04;
        const tG = tintRgb ? tintRgb[1] : 0.75;
        const tB = tintRgb ? tintRgb[2] : 0.54;
        const uSc = uvScale !== undefined ? uvScale : 0.26;
        mat.customProgramCacheKey = () => key;
        mat.onBeforeCompile = (shader) => {
          shader.uniforms.uCSunDir = { value: sunDir };
          shader.uniforms.uCTint = { value: new THREE.Vector3(tR, tG, tB) };
          shader.uniforms.uCUvSc = { value: uSc };
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vCWPos;\nvarying vec3 vCWNorm;\nvarying vec3 vCLPos;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCLPos = position;\nvCWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvCWNorm = normalize(mat3(modelMatrix) * objectNormal);');
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform vec3 uCSunDir;\nuniform vec3 uCTint;\nuniform float uCUvSc;\nvarying vec3 vCWPos;\nvarying vec3 vCWNorm;\nvarying vec3 vCLPos;\nfloat chHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat chNoise(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(chHash(i),chHash(i+vec2(1,0)),u.x), mix(chHash(i+vec2(0,1)),chHash(i+vec2(1,1)),u.x), u.y); }')
            .replace('#include <map_fragment>', [
              // Textura TRIPLANAR real usando cliffDiff (MESMA textura estratificada das rochas, mesas e boulders!)
              'vec3 cNW = normalize(vCWNorm);',
              'vec3 cNa = pow(abs(cNW), vec3(4.0));',
              'vec3 cW = cNa / max(0.0001, cNa.x + cNa.y + cNa.z);',
              'vec3 cTx = mapTexelToLinear(texture2D(map, vCLPos.zy * uCUvSc)).rgb;',
              'vec3 cTy = mapTexelToLinear(texture2D(map, vCLPos.xz * uCUvSc)).rgb;',
              'vec3 cTz = mapTexelToLinear(texture2D(map, vCLPos.xy * uCUvSc)).rgb;',
              'vec3 cTri = cTx * cW.x + cTy * cW.y + cTz * cW.z;',
              'float cStrata = sin(vCLPos.y * 5.8 + chNoise(vCLPos.xz * 2.1) * 2.4) * 0.5 + 0.5;',
              'float cBand = mix(0.74, 1.10, cStrata);',
              'diffuseColor.rgb = cTri * uCTint * cBand;',
            ].join('\n'))
            .replace('#include <dithering_fragment>', [
              hasMoltenVeins
                ? 'float vN = chNoise(vCLPos.xz * 4.5 + vCLPos.y * 5.0); float vein = smoothstep(0.74, 0.94, vN) * (1.0 - smoothstep(0.28, 0.58, vColor.r)); gl_FragColor.rgb += vec3(1.6, 0.28, 0.03) * vein * 0.85;'
                : '',
              '#include <dithering_fragment>',
            ].join('\n'));
        };
      };

      // Destroços com a MESMA textura real (cliffDiff + cliffNor) e paleta idêntica a cada tipo de rocha (v112)!
      this.chunkMat = new THREE.MeshStandardMaterial({
        map: this.cliffDiff,
        normalMap: this.cliffNor,
        normalScale: new THREE.Vector2(1.25, 1.25),
        roughness: 0.96,
        metalness: 0.0,
        vertexColors: true,
        envMapIntensity: 0.14,
        fog: false,
      });
      injectChunkTriplanar(this.chunkMat, 'fractured_chunk_v112', false, [1.04, 0.75, 0.54], 0.24);

      this.boulderChunkMat = new THREE.MeshStandardMaterial({
        map: this.cliffDiff,
        normalMap: this.cliffNor,
        normalScale: new THREE.Vector2(1.45, 1.45),
        roughness: 0.96,
        metalness: 0.02,
        vertexColors: true,
        envMapIntensity: 0.12,
        fog: false,
      });
      injectChunkTriplanar(this.boulderChunkMat, 'fractured_boulder_chunk_v112', false, [0.58, 0.32, 0.18], 0.42);

      this.pillarChunkMat = new THREE.MeshStandardMaterial({
        map: this.cliffDiff,
        normalMap: this.cliffNor,
        normalScale: new THREE.Vector2(1.30, 1.30),
        roughness: 0.96,
        metalness: 0.0,
        vertexColors: true,
        envMapIntensity: 0.14,
        fog: false,
      });
      injectChunkTriplanar(this.pillarChunkMat, 'fractured_pillar_chunk_v112', false, [1.10, 0.86, 0.68], 0.28);

      // Material das PAREDES INTERNAS CIRCULARES DOS TÚNEIS PERFURADOS (BackSide + arenito triplanar + profundidade + calor de laser!)
      this.tunnelWallMat = new THREE.ShaderMaterial({
        side: THREE.FrontSide,
        fog: false,
        uniforms: {
          tRockDiff: { value: this.cliffDiff },
          uSunDirT: { value: this.sunDir.clone() },
          uTimeT: this.windUniforms.uWindTime,
        },
        vertexShader: [
          'attribute float aDepth;',
          'attribute float aHeat;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'varying float vDepth;',
          'varying float vHeat;',
          'void main() {',
          '  vDepth = aDepth;',
          '  vHeat = aHeat;',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  vWPos = wp.xyz;',
          '  vWNorm = normalize(mat3(modelMatrix) * normal);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform sampler2D tRockDiff;',
          'uniform vec3 uSunDirT;',
          'uniform float uTimeT;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'varying float vDepth;',
          'varying float vHeat;',
          'float tHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float tNoise(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(tHash(i),tHash(i+vec2(1,0)),u.x),mix(tHash(i+vec2(0,1)),tHash(i+vec2(1,1)),u.x),u.y); }',
          'void main() {',
          '  vec3 nW = normalize(vWNorm);',
          '  vec3 ab = pow(abs(nW), vec3(4.0));',
          '  vec3 w = ab / max(0.0001, ab.x + ab.y + ab.z);',
          '  float sc = 0.085;',
          '  vec3 tx = texture2D(tRockDiff, vWPos.zy * sc).rgb;',
          '  vec3 ty = texture2D(tRockDiff, vWPos.xz * sc).rgb;',
          '  vec3 tz = texture2D(tRockDiff, vWPos.xy * sc).rgb;',
          '  vec3 rockTex = tx * w.x + ty * w.y + tz * w.z;',
          '  float strata = sin(vWPos.y * 1.15 + tNoise(vWPos.xz * 0.25) * 3.2) * 0.5 + 0.5;',
          '  float crack = tNoise(vWPos.xy * 0.85 + vWPos.yz * 0.85);',
          '  float groove = tNoise(vWPos.xz * 1.9 + vWPos.y * 1.4);',
          '  vec3 wallCol = rockTex * vec3(0.76, 0.44, 0.28) * mix(0.58, 1.12, strata * 0.6 + crack * 0.4);',
          '  // Iluminacao realista interna: mais claro perto das 2 bocas, caverna profunda e sombria no miolo!',
          '  float mouthLight = mix(1.0, 0.28, clamp(vDepth, 0.0, 1.0));',
          '  float sunBounce = clamp(dot(nW, normalize(uSunDirT)) * 0.45 + 0.55, 0.15, 1.0);',
          '  vec3 lit = wallCol * mouthLight * (0.42 + 0.68 * sunBounce) * (0.72 + 0.36 * groove);',
          '  // Quando perfurado por laser ou supersonico quente: paredes internas chamuscadas com veios de lava incandescente!',
          '  if (vHeat > 0.02) {',
          '    float slag = smoothstep(0.20, 0.85, crack * 0.6 + groove * 0.4);',
          '    lit = mix(lit, vec3(0.04, 0.02, 0.015), vHeat * 0.62);',
          '    float pulse = 0.86 + 0.14 * sin(uTimeT * 7.5 + crack * 6.28);',
          '    vec3 glow = mix(vec3(1.15, 0.16, 0.02), vec3(2.35, 1.15, 0.30), slag) * pow(slag, 1.35) * vHeat * pulse;',
          '    lit += glow * 0.95;',
          '  }',
          '  gl_FragColor = vec4(lit, 1.0);',
          '}',
        ].join('\n'),
      });

      // Bloco recém-derretido pelo laser: mesma textura da rocha + veios sutis de brasa nas fendas!
      this.moltenChunkMat = new THREE.MeshStandardMaterial({
        map: this.cliffDiff,
        normalMap: this.cliffNor,
        normalScale: new THREE.Vector2(1.30, 1.30),
        roughness: 0.92,
        metalness: 0.04,
        vertexColors: true,
        envMapIntensity: 0.15,
        fog: false,
      });
      injectChunkTriplanar(this.moltenChunkMat, 'fractured_molten_chunk_v112', true, [0.80, 0.48, 0.32], 0.28);

      this.moltenDropGeo = new THREE.SphereGeometry(0.15, 6, 5);
      this.moltenDropMat = new THREE.MeshBasicMaterial({
        color: 0xff6b14,
        transparent: true,
        opacity: 0.94,
        fog: false,
      });

      // Textura procedural volumosa de poeira arenosa/fumaça de desabamento (estilo imagens de referência!)
      const dC = document.createElement('canvas');
      dC.width = 256; dC.height = 256;
      const dCtx = dC.getContext('2d');
      const dImg = dCtx.createImageData(256, 256);
      const dd = dImg.data;
      for (let py = 0; py < 256; py++) {
        for (let px = 0; px < 256; px++) {
          const nx = (px / 255) * 2 - 1;
          const ny = (py / 255) * 2 - 1;
          const r = Math.hypot(nx, ny);
          const n = fbm2(px * 0.032 + 4.1, py * 0.032 - 2.7, 4);
          const billow = Math.max(0, 1.0 - Math.pow(r / (0.72 + n * 0.34), 1.85));
          const alpha = THREE.MathUtils.clamp(billow * (0.45 + n * 0.75), 0, 1);
          const lit = THREE.MathUtils.clamp(0.76 - ny * 0.22 + (n - 0.5) * 0.24, 0.45, 1.0);
          const idx = (py * 256 + px) * 4;
          dd[idx]     = Math.round(216 * lit);
          dd[idx + 1] = Math.round(164 * lit);
          dd[idx + 2] = Math.round(118 * lit);
          dd[idx + 3] = Math.round(alpha * 255);
        }
      }
      dCtx.putImageData(dImg, 0, 0);
      this.debrisDustTex = new THREE.CanvasTexture(dC);
      if ('encoding' in this.debrisDustTex && THREE.sRGBEncoding) this.debrisDustTex.encoding = THREE.sRGBEncoding;

      this._tmpDummy = new THREE.Object3D();
    }

    // Formações Monumentais VARIADAS & ALEATÓRIAS: Mesas, Maciços em blocos, Arcos Naturais & Monólitos (ZERO cones repetitivos!)
    buildMonumentalFormations() {
      const rng = seededRand(20261137);
      const dummy = new THREE.Object3D();

      const mesaGeoHi   = buildSteppedMesaGeometry(30, 18, 2);
      const massifGeoHi = buildBlockyMassifGeometry(22, 14, 5);
      const monoGeoHi   = buildWeatheredMonolithGeometry(22, 15, 8);
      const archGeo     = buildNaturalArchGeometry(11);
      // LOD otimizado para o horizonte expandido (até 6000m, montanhas de até 1450m de altura!)
      const farMesaGeo   = buildSteppedMesaGeometry(16, 10, 13);
      const farMassifGeo = buildBlockyMassifGeometry(14, 9, 17);

      const mesaList = [];
      const massifList = [];
      const monoList = [];
      const archList = [];
      const farMesaList = [];
      const farMassifList = [];

      // 1) Landmarks icônicos ao redor dos vales abertos (composição cinematográfica estilo Monument Valley — corredor do sol limpo!)
      const landmarks = [
        // Grande Maciço Escarpado à direita/frente (enquadramento épico + sombras enormes!)
        { kind: 'massif', x:  235, z: -245, sx: 145, sy: 195, sz: 125 },
        { kind: 'mesa',   x:  410, z: -380, sx: 230, sy: 310, sz: 190 },
        // Grandes Arcos Naturais de Arenito (Referência 2!) enquadrando o céu dourado sem bloquear o sol!
        { kind: 'arch',   x: -160, z: -225, sx:  64, sy:  76, sz:  38, ry: 0.48 },
        { kind: 'arch',   x:  285, z:  210, sx:  82, sy:  96, sz:  46, ry: 2.25 },
        { kind: 'arch',   x: -340, z:  310, sx:  95, sy: 112, sz:  52, ry: 1.10 },
        // Torres/Buttes de Arenito de topo chato flanqueando o horizonte
        { kind: 'mono',   x: -295, z: -340, sx: 115, sy: 320, sz: 100 },
        { kind: 'mesa',   x: -440, z: -490, sx: 280, sy: 390, sz: 240 },
        { kind: 'massif', x:  490, z:  -75, sx: 220, sy: 330, sz: 195 },
        { kind: 'mesa',   x: -510, z:   80, sx: 260, sy: 340, sz: 220 },
        // Enquadramento monumental no lado do Planeta Gigante (Sul-Oeste -> corredor aberto no centro!)
        { kind: 'massif', x:  410, z:  470, sx: 240, sy: 380, sz: 210 },
        { kind: 'mono',   x: -460, z:  390, sx: 145, sy: 390, sz: 128 },
        { kind: 'mesa',   x:  120, z:  640, sx: 290, sy: 290, sz: 240 },
        // Afloramentos médios variados em primeiro/médio plano (blocos & mesas baixas, projetando sombra longa!)
        { kind: 'massif', x:   72, z:  -52, sx:  28, sy:  32, sz:  24 },
        { kind: 'mesa',   x:  -78, z:  -62, sx:  38, sy:  26, sz:  32 },
        { kind: 'mono',   x:   98, z:   52, sx:  24, sy:  42, sz:  22 },
        { kind: 'massif', x:  -88, z:   78, sx:  34, sy:  36, sz:  28 },
        { kind: 'mesa',   x:  135, z:  -12, sx:  46, sy:  38, sz:  38 },
        { kind: 'massif', x: -130, z:  -16, sx:  40, sy:  46, sz:  34 },
      ];
      for (let i = 0; i < landmarks.length; i++) {
        const l = landmarks[i];
        const entry = { x: l.x, z: l.z, sx: l.sx, sy: l.sy, sz: l.sz, ry: l.ry !== undefined ? l.ry : rng() * Math.PI * 2 };
        if (l.kind === 'mesa') mesaList.push(entry);
        else if (l.kind === 'massif') massifList.push(entry);
        else if (l.kind === 'mono') monoList.push(entry);
        else if (l.kind === 'arch') archList.push(entry);
      }

      // 2 GRANDES REGIÕES VASTAS SEM ROCHAS (Mares de Dunas Abertas + Planície Plana do Mega Vulcão!)
      const isOpenDunePlain = (x, z) => {
        // 1) Grande Mar de Dunas & Planície Vulcânica Leste-Nordeste (x: +360..+3800, z: -2600..+1250)
        if (x > 360 && x < 3800 && z > -2600 && z < 1250) return true;
        // 2) Grande Planície Dourada Sudoeste (x: -360..-3400, z: +360..+3300)
        if (x < -360 && x > -3400 && z > 360 && z < 3300) return true;
        if (window._ioVolcanoRef && window._ioVolcanoRef.isInsideVolcanoZone && window._ioVolcanoRef.isInsideVolcanoZone(x, z, 180)) {
          return true;
        }
        return false;
      };
      this.isOpenDunePlain = isOpenDunePlain;

      // 2) Formações em média e longa distância (265m..2650m): mundo EXPANDIDO 4x maior com vastas regiões SEM ROCHA!
      for (let i = 0; i < 44; i++) {
        const ang = (i / 44) * Math.PI * 2 + (rng() - 0.5) * 0.22;
        const dist = 265 + Math.pow(rng(), 0.85) * 2380;
        const x = Math.cos(ang) * dist;
        const z = Math.sin(ang) * dist;
        if (isOpenDunePlain(x, z)) continue;
        const gy = this.getHeight(x, z);
        if (gy < -20) continue;
        const sunAlign = (x * this.sunDir.x + z * this.sunDir.z) / dist;
        if (sunAlign > 0.86) continue;

        const isGiantMtn = (i % 4 === 0);
        const pick = rng();
        if (pick < 0.46) {
          const h = isGiantMtn ? (185 + rng() * 270) : (58 + Math.pow(rng(), 1.2) * 210);
          const w = Math.min(h * (isGiantMtn ? (0.74 + rng() * 0.42) : (0.56 + rng() * 0.36)), dist * 0.25);
          mesaList.push({ x, z, sx: w, sy: h, sz: w * (0.68 + rng() * 0.45), ry: rng() * 6.28 });
        } else if (pick < 0.82) {
          const h = isGiantMtn ? (210 + rng() * 310) : (72 + Math.pow(rng(), 1.2) * 240);
          const w = Math.min(h * (isGiantMtn ? (0.68 + rng() * 0.38) : (0.50 + rng() * 0.32)), dist * 0.25);
          massifList.push({ x, z, sx: w, sy: h, sz: w * (0.72 + rng() * 0.42), ry: rng() * 6.28 });
        } else {
          const h = 95 + Math.pow(rng(), 1.15) * 280;
          const w = Math.min(h * (0.30 + rng() * 0.18), dist * 0.18);
          monoList.push({ x, z, sx: w, sy: h, sz: w * (0.78 + rng() * 0.36), ry: rng() * 6.28 });
        }
      }

      // 3) MEGAMONTANHAS, MESAS TITÂNICAS & MACIÇOS DE 300m A 920m NO HORIZONTE EXPANDIDO (2600m..6600m — SEMPRE BEM ABAIXO DAS NUVENS DE 1520m+!)
      for (let i = 0; i < 64; i++) {
        const ang = (i / 64) * Math.PI * 2 + (rng() - 0.5) * 0.15;
        const dist = 2600 + rng() * 4000;
        const x = Math.cos(ang) * dist;
        const z = Math.sin(ang) * dist;
        if (isOpenDunePlain(x, z)) continue;
        const sunAlign = (x * this.sunDir.x + z * this.sunDir.z) / dist;
        if (sunAlign > 0.88) continue;
        const h = 300 + Math.pow(rng(), 1.15) * 620;
        const w = Math.min(h * (0.48 + rng() * 0.34), dist * 0.22);
        const entry = { x, z, sx: w, sy: h, sz: w * (0.74 + rng() * 0.38), ry: rng() * 6.28 };
        if (i % 2 === 0) farMesaList.push(entry);
        else farMassifList.push(entry);
      }

      const mountInst = (geo, list, castSh, colKind) => {
        if (!list.length) return;
        const safeList = [];
        for (let i = 0; i < list.length; i++) {
          const it = list[i];
          const radM = Math.max(it.sx, it.sz);
          const sampleR = colKind === 'arch' ? radM * 1.68 : radM * 1.24;
          // NUNCA nascer mesa/maciço/arco/monólito dentro da planície plana do Mega Vulcão!
          if (window._ioVolcanoRef && window._ioVolcanoRef.isInsideVolcanoZone && window._ioVolcanoRef.isInsideVolcanoZone(it.x, it.z, sampleR + 120)) {
            continue;
          }
          // Garante que NENHUMA mesa, macico ou arco fique dentro ou na borda de crateras/penhascos!
          if (Math.hypot(it.x, it.z) < 1200) {
            const safePos = this.pushOutOfCraters(it.x, it.z, sampleR);
            it.x = safePos.x;
            it.z = safePos.z;
          }
          const fp = this.sampleFootprintTerrain(it.x, it.z, sampleR);
          if (Math.hypot(it.x, it.z) < 1000 && (fp.minH < -8.0 || fp.drop > Math.max(16.0, sampleR * 0.42))) {
            continue;
          }
          it._fp = fp;
          it._radM = radM;
          safeList.push(it);
        }
        if (!safeList.length) return;
        if (!geo.boundingSphere) geo.computeBoundingSphere();
        if (!geo.boundingBox) geo.computeBoundingBox();
        const inst = new THREE.InstancedMesh(geo, this.mesaMat, safeList.length);
        inst.castShadow = castSh;
        inst.receiveShadow = true;
        inst.frustumCulled = false;
        this.destructibleMeshes.push(inst);
        for (let i = 0; i < safeList.length; i++) {
          const it = safeList[i];
          const radM = it._radM;
          const fp = it._fp;
          const extraDrop = Math.max(0, fp.centerH - fp.minH);
          const effSy = it.sy + extraDrop;
          // Enterra bem fundo (-22% da altura, minimo -4m) -> IMPOSSIVEL mostrar fundo ou flutuar!
          const baseY = fp.minH - Math.max(4.0, effSy * 0.22);
          const rotX = (rng() - 0.5) * 0.08;
          const rotZ = (rng() - 0.5) * 0.08;
          dummy.position.set(it.x, baseY, it.z);
          // Leve inclinacao geologica dinamica variada para silhuetas menos rigidas
          dummy.rotation.set(rotX, it.ry, rotZ);
          dummy.scale.set(it.sx, effSy, it.sz);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);

          if (colKind === 'arch') {
            const rk = {
              x: it.x, z: it.z,
              baseY, topY: baseY + effSy * 1.24,
              boundR: radM * 1.65,
              rBase: radM * 0.55,
              rTop: radM * 0.35,
              r: radM * 0.55,
              kind: 'arch',
              inst, instIdx: i,
              meshX: it.x, meshY: baseY, meshZ: it.z,
              rotX, rotY: it.ry, rotZ,
              sx: it.sx, sy: effSy, sz: it.sz,
              integrity: 1.0, destroyed: false, shakeTime: 0, shakeAmp: 0, breachCount: 0, lastBreachTime: -10,
            };
            this.registerCollider(rk);
            this.rockByInstKey.set(inst.uuid + ':' + i, rk);
          } else if (colKind) {
            const rBase = radM * (colKind === 'mesa' ? 0.68 : (colKind === 'massif' ? 0.66 : 0.60));
            const rTop = radM * (colKind === 'mesa' ? 0.44 : (colKind === 'massif' ? 0.44 : 0.34));
            const boundR = radM * (colKind === 'massif' ? 1.42 : (colKind === 'mesa' ? 1.32 : 1.22));
            const topY = baseY + effSy * 1.02;
            let platRef = null;
            if (colKind === 'mesa' && effSy < 450) {
              platRef = { x: it.x, z: it.z, r: rTop * 0.96, topY: baseY + effSy * 0.98, destroyed: false };
              this.mesaPlatforms.push(platRef);
            }
            const rk = {
              x: it.x, z: it.z, baseY, topY, boundR, rBase, rTop, r: rBase,
              kind: colKind,
              inst, instIdx: i,
              meshX: it.x, meshY: baseY, meshZ: it.z,
              rotX, rotY: it.ry, rotZ,
              sx: it.sx, sy: effSy, sz: it.sz,
              integrity: 1.0, destroyed: false, shakeTime: 0, shakeAmp: 0, breachCount: 0, lastBreachTime: -10,
              platformRef: platRef,
            };
            this.registerCollider(rk);
            this.rockByInstKey.set(inst.uuid + ':' + i, rk);
          }
        }
        inst.instanceMatrix.needsUpdate = true;
        this.group.add(inst);
      };

      mountInst(mesaGeoHi, mesaList, true, 'mesa');
      mountInst(massifGeoHi, massifList, true, 'massif');
      mountInst(monoGeoHi, monoList, true, 'mono');
      mountInst(archGeo, archList, true, 'arch');
      mountInst(farMesaGeo, farMesaList, false, 'mesa');
      mountInst(farMassifGeo, farMassifList, false, 'massif');
    }

    // =========================================================================
    // CADEIA MONUMENTAL DE MONTANHAS ENORMES NO HORIZONTE + PLATÔS DE DESERTO NO TOPO (v82)
    // Inspirado nas referências de cânions/cordilheiras douradas: pináculos recortados estratificados
    // de 165m..430m ao redor do horizonte + 6 PLATÔS ALTOS DE DESERTO pousáveis lá em cima com flora e rochas!
    // =========================================================================
    buildHorizonMountainRanges() {
      const rng = seededRand(824197);
      this.horizonMountainsGroup = new THREE.Group();
      this.horizonMountainsGroup.name = 'HorizonMountainRanges';
      this.group.add(this.horizonMountainsGroup);

      // Geometria esculpida de Maciço Catedral / Pináculos Estratificados (estratos horizontais + torres recortadas!)
      const buildSpireRidgeGeo = (seed, hasFlatPlateau) => {
        const radSegs = 40, hSegs = 18;
        const g = new THREE.CylinderGeometry(hasFlatPlateau ? 0.66 : 0.16, 1.0, 1.0, radSegs, hSegs, false);
        g.translate(0, 0.5, 0);
        const vp = g.attributes.position;
        for (let i = 0; i < vp.count; i++) {
          let x = vp.getX(i), y = vp.getY(i), z = vp.getZ(i);
          const ang = Math.atan2(z, x);
          const rCur = Math.hypot(x, z);
          const isCap = y > 0.992 && rCur < (hasFlatPlateau ? 0.65 : 0.15);

          // Perfil de penhasco em degraus sedimentares reais (talude na base -> degraus verticais escarpados!)
          const talus = Math.pow(Math.max(0, 1.0 - y / 0.34), 1.8) * 0.42;
          const stepShelf = Math.sin(y * Math.PI * 10.0 + seed) * 0.042 * (1.0 - y * 0.35);
          const crag = (fbm2(Math.cos(ang) * 2.4 + seed, Math.sin(ang) * 2.4 + y * 3.2, 3) - 0.5) * 0.34;
          const fluted = Math.sin(ang * 9.0 + seed * 1.7) * 0.08 + Math.cos(ang * 15.0 - seed) * 0.045;
          const radMul = Math.max(0.28, 1.0 + talus + stepShelf + crag + fluted);

          if (!isCap) {
            x *= radMul;
            z *= radMul;
          } else if (hasFlatPlateau) {
            // Topo plano de deserto alto com dunas sutis lá em cima!
            y = 1.0 + (fbm2(x * 3.5 + seed, z * 3.5 - seed, 2) - 0.5) * 0.025;
          }

          // Para cadeias com pináculos recortados (tipo catedral / Monument Valley), ergue picos irregulares na borda!
          if (!hasFlatPlateau && y > 0.45) {
            const spirePeak = Math.pow((y - 0.45) / 0.55, 1.4) * (
              Math.max(0, Math.sin(ang * 5.0 + seed)) * 0.24 +
              Math.max(0, Math.cos(ang * 11.0 - seed * 1.3)) * 0.14
            );
            y += spirePeak;
          }
          vp.setXYZ(i, x, y, z);
        }
        g.computeVertexNormals();
        g.computeBoundingSphere();
        if (g.boundingSphere) g.boundingSphere.radius *= 1.15;
        return g;
      };

      const ridgeGeos = [
        buildSpireRidgeGeo(1.7, false),
        buildSpireRidgeGeo(4.3, false),
        buildSpireRidgeGeo(7.9, false),
      ];
      const plateauGeos = [
        buildSpireRidgeGeo(2.5, true),
        buildSpireRidgeGeo(6.1, true),
      ];

      // A) 6 GRANDES PLATÔS ALTOS DE DESERTO LÁ EM CIMA DAS MONTANHAS (outra área de deserto pousável!)
      const highPlateaus = [
        { x: -640, z: -560, rx: 195, rz: 165, h: 158, rot:  0.42 },
        { x:  690, z: -480, rx: 215, rz: 175, h: 178, rot: -0.35 },
        { x: -780, z:  460, rx: 220, rz: 185, h: 165, rot:  0.75 },
        { x:  760, z:  640, rx: 200, rz: 170, h: 188, rot: -0.62 },
        { x:  -90, z: -980, rx: 255, rz: 195, h: 215, rot:  0.18 },
        { x:  140, z:  960, rx: 235, rz: 180, h: 192, rot: -0.24 },
      ];
      this.highDesertPlateaus = [];
      for (let i = 0; i < highPlateaus.length; i++) {
        const hp = highPlateaus[i];
        if (window._ioVolcanoRef && window._ioVolcanoRef.isInsideVolcanoZone && window._ioVolcanoRef.isInsideVolcanoZone(hp.x, hp.z, Math.max(hp.rx, hp.rz) + 180)) {
          continue;
        }
        const gy = this.getHeight(hp.x, hp.z);
        const baseY = gy - 14.0;
        const m = new THREE.Mesh(plateauGeos[i % plateauGeos.length], this.horizonMountainMat);
        m.position.set(hp.x, baseY, hp.z);
        m.rotation.y = hp.rot;
        m.scale.set(hp.rx, hp.h, hp.rz);
        m.castShadow = false;
        m.receiveShadow = true;
        m.frustumCulled = true;
        m.updateMatrixWorld(true);
        this.horizonMountainsGroup.add(m);

        const topY = baseY + hp.h;
        const walkR = Math.min(hp.rx, hp.rz) * 0.62;
        const platRef = { x: hp.x, z: hp.z, r: walkR, topY, destroyed: false };
        this.mesaPlatforms.push(platRef);
        this.highDesertPlateaus.push({ x: hp.x, z: hp.z, r: walkR, topY });
        const hpRad = Math.max(hp.rx, hp.rz);
        this.registerCollider({
          x: hp.x, z: hp.z, baseY, topY: topY + 1.5,
          boundR: hpRad * 1.48, rBase: hpRad * 1.05, rTop: walkR * 1.05, r: hpRad * 0.92,
          kind: 'plateau', mesh: m,
          meshX: hp.x, meshY: baseY, meshZ: hp.z,
          rotX: 0, rotY: hp.rot, rotZ: 0,
          sx: hp.rx, sy: hp.h, sz: hp.rz,
          integrity: 1.0, destroyed: false, shakeTime: 0, shakeAmp: 0, breachCount: 0, lastBreachTime: -10,
          platformRef: platRef,
        });

        // Espalha rochas lá em cima no platô de deserto alto (todas com colisão real + destrutíveis!)
        for (let rk = 0; rk < 5; rk++) {
          const a = (rk / 5) * Math.PI * 2 + rng() * 0.6;
          const d = walkR * (0.22 + rng() * 0.52);
          const rxP = hp.x + Math.cos(a) * d;
          const rzP = hp.z + Math.sin(a) * d;
          const bMesh = new THREE.Mesh(ridgeGeos[rk % ridgeGeos.length], this.horizonMountainMat);
          const bsc = 8 + rng() * 14;
          const bsx = bsc * 1.2;
          const bsy = bsc * (0.9 + rng() * 0.8);
          const bsz = bsc;
          const bry = rng() * Math.PI * 2;
          bMesh.position.set(rxP, topY - 2.0, rzP);
          bMesh.scale.set(bsx, bsy, bsz);
          bMesh.rotation.y = bry;
          bMesh.updateMatrixWorld(true);
          this.horizonMountainsGroup.add(bMesh);
          const bRad = Math.max(bsx, bsz);
          this.registerCollider({
            x: rxP, z: rzP, baseY: topY - 2.5, topY: topY - 2.0 + bsy * 1.15,
            boundR: bRad * 1.52, rBase: bRad * 1.02, rTop: bRad * 0.35, r: bRad * 0.85,
            kind: 'massif', mesh: bMesh,
            meshX: rxP, meshY: topY - 2.0, meshZ: rzP,
            rotX: 0, rotY: bry, rotZ: 0,
            sx: bsx, sy: bsy, sz: bsz,
            integrity: 1.0, destroyed: false, shakeTime: 0, shakeAmp: 0, breachCount: 0, lastBreachTime: -10,
          });
        }
      }

      // B) 22 CORDILHEIRAS & MONTANHAS GIGANTES COM PINÁCULOS EM 360° NO HORIZONTE (todas com colisão exata!)
      const innerCount = 10;
      for (let i = 0; i < innerCount; i++) {
        const a = (i / innerCount) * Math.PI * 2 + 0.16 + (rng() - 0.5) * 0.14;
        const dist = 1080 + rng() * 340;
        const mx = Math.cos(a) * dist;
        const mz = Math.sin(a) * dist;
        // Evita tampar diretamente a tempestade de areia principal ou invadir a planície do Mega Vulcão!
        if (Math.hypot(mx - this.stormOrigin.x, mz - this.stormOrigin.z) < 750) continue;
        if (window._ioVolcanoRef && window._ioVolcanoRef.isInsideVolcanoZone && window._ioVolcanoRef.isInsideVolcanoZone(mx, mz, 360)) continue;
        const gy = this.getHeight(mx, mz);
        const h = 215 + rng() * 145;
        const rx = 185 + rng() * 125;
        const rz = 120 + rng() * 95;
        const mry = a + Math.PI * 0.5 + (rng() - 0.5) * 0.45;
        const m = new THREE.Mesh(ridgeGeos[i % ridgeGeos.length], this.horizonMountainMat);
        m.position.set(mx, gy - 22, mz);
        m.rotation.y = mry;
        m.scale.set(rx, h, rz);
        m.frustumCulled = true;
        m.updateMatrixWorld(true);
        this.horizonMountainsGroup.add(m);
        const mRad = Math.max(rx, rz);
        this.registerCollider({
          x: mx, z: mz, baseY: gy - 24, topY: gy - 22 + h * 1.25,
          boundR: mRad * 1.55, rBase: mRad * 1.04, rTop: mRad * 0.34, r: mRad * 0.88,
          kind: 'massif', mesh: m,
          meshX: mx, meshY: gy - 22, meshZ: mz,
          rotX: 0, rotY: mry, rotZ: 0,
          sx: rx, sy: h, sz: rz,
          integrity: 1.0, destroyed: false, shakeTime: 0, shakeAmp: 0, breachCount: 0, lastBreachTime: -10,
        });
      }

      const outerCount = 14;
      for (let i = 0; i < outerCount; i++) {
        const a = (i / outerCount) * Math.PI * 2 + 0.38 + (rng() - 0.5) * 0.12;
        const dist = 1880 + rng() * 680;
        const mx = Math.cos(a) * dist;
        const mz = Math.sin(a) * dist;
        if (Math.hypot(mx - this.stormOrigin.x, mz - this.stormOrigin.z) < 720) continue;
        if (window._ioVolcanoRef && window._ioVolcanoRef.isInsideVolcanoZone && window._ioVolcanoRef.isInsideVolcanoZone(mx, mz, 460)) continue;
        const gy = this.getHeight(mx, mz);
        const h = 290 + rng() * 190;
        const rx = 280 + rng() * 190;
        const rz = 165 + rng() * 125;
        const mry = a + Math.PI * 0.5 + (rng() - 0.5) * 0.4;
        const m = new THREE.Mesh(ridgeGeos[(i + 1) % ridgeGeos.length], this.horizonMountainMat);
        m.position.set(mx, gy - 32, mz);
        m.rotation.y = mry;
        m.scale.set(rx, h, rz);
        m.frustumCulled = true;
        m.updateMatrixWorld(true);
        this.horizonMountainsGroup.add(m);
        const mRad = Math.max(rx, rz);
        this.registerCollider({
          x: mx, z: mz, baseY: gy - 34, topY: gy - 32 + h * 1.25,
          boundR: mRad * 1.55, rBase: mRad * 1.04, rTop: mRad * 0.34, r: mRad * 0.88,
          kind: 'massif', mesh: m,
          meshX: mx, meshY: gy - 32, meshZ: mz,
          rotX: 0, rotY: mry, rotZ: 0,
          sx: rx, sy: h, sz: rz,
          integrity: 1.0, destroyed: false, shakeTime: 0, shakeAmp: 0, breachCount: 0, lastBreachTime: -10,
        });
      }
    }

    // =========================================================================
    // CENÁRIO MAIS VIVO: ÁRVORES SECAS RETORCIDAS NAS ROCHAS + AVES PLANANDO NO CÉU + NÉVOA DOURADA NOS VALES (v82)
    // =========================================================================
    buildDesertLifeAndAtmosphere() {
      const rng = seededRand(552189);

      // 1) ÁRVORES SECAS RETORCIDAS ESCULTURAIS (estilo cânion da Imagem 2 — silhueta dramática contra o Sol!)
      const buildDeadTreeGeo = () => {
        const parts = [];
        const addBranch = (pts, r0, r1) => {
          const curve = new THREE.CatmullRomCurve3(pts);
          const geo = new THREE.TubeGeometry(curve, 8, 1.0, 6, false);
          const pos = geo.attributes.position;
          const uv = geo.attributes.uv;
          const center = new THREE.Vector3();
          for (let i = 0; i < pos.count; i++) {
            const t = uv.getX(i);
            curve.getPointAt(THREE.MathUtils.clamp(t, 0, 1), center);
            const r = THREE.MathUtils.lerp(r0, r1, t);
            pos.setXYZ(
              i,
              center.x + (pos.getX(i) - center.x) * r,
              center.y + (pos.getY(i) - center.y) * r,
              center.z + (pos.getZ(i) - center.z) * r
            );
          }
          geo.computeVertexNormals();
          parts.push(geo);
        };
        // Tronco retorcido
        addBranch([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0.22, 1.4, 0.10),
          new THREE.Vector3(-0.18, 2.9, -0.08),
          new THREE.Vector3(0.15, 4.3, 0.14),
        ], 0.24, 0.08);
        // 4 galhos principais esculturais + sub-galhos secos
        addBranch([new THREE.Vector3(0.05, 2.2, 0.02), new THREE.Vector3(1.1, 3.1, 0.45), new THREE.Vector3(2.1, 4.2, 0.72), new THREE.Vector3(2.6, 5.0, 0.55)], 0.11, 0.02);
        addBranch([new THREE.Vector3(-0.12, 2.7, -0.05), new THREE.Vector3(-1.25, 3.6, -0.35), new THREE.Vector3(-2.2, 4.7, -0.10), new THREE.Vector3(-2.65, 5.5, 0.20)], 0.11, 0.02);
        addBranch([new THREE.Vector3(0.08, 3.5, 0.08), new THREE.Vector3(0.65, 4.6, -0.95), new THREE.Vector3(1.15, 5.7, -1.65)], 0.08, 0.018);
        addBranch([new THREE.Vector3(0.14, 4.1, 0.12), new THREE.Vector3(-0.35, 5.1, 0.95), new THREE.Vector3(-0.65, 6.1, 1.55)], 0.075, 0.015);
        addBranch([new THREE.Vector3(1.1, 3.1, 0.45), new THREE.Vector3(1.55, 4.1, -0.25)], 0.05, 0.012);
        addBranch([new THREE.Vector3(-1.25, 3.6, -0.35), new THREE.Vector3(-1.75, 4.5, 0.65)], 0.05, 0.012);

        // Merge manual em BufferGeometry único
        let vCount = 0, iCount = 0;
        for (let p = 0; p < parts.length; p++) {
          vCount += parts[p].attributes.position.count;
          iCount += parts[p].index ? parts[p].index.count : parts[p].attributes.position.count;
        }
        const mergedPos = new Float32Array(vCount * 3);
        const mergedNor = new Float32Array(vCount * 3);
        const mergedIdx = new Uint32Array(iCount);
        let vOff = 0, iOff = 0;
        for (let p = 0; p < parts.length; p++) {
          const g = parts[p];
          const pa = g.attributes.position.array;
          const na = g.attributes.normal.array;
          mergedPos.set(pa, vOff * 3);
          mergedNor.set(na, vOff * 3);
          if (g.index) {
            const ia = g.index.array;
            for (let k = 0; k < ia.length; k++) mergedIdx[iOff++] = ia[k] + vOff;
          } else {
            for (let k = 0; k < g.attributes.position.count; k++) mergedIdx[iOff++] = k + vOff;
          }
          vOff += g.attributes.position.count;
          g.dispose();
        }
        const out = new THREE.BufferGeometry();
        out.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
        out.setAttribute('normal', new THREE.BufferAttribute(mergedNor, 3));
        out.setIndex(new THREE.BufferAttribute(mergedIdx, 1));
        return out;
      };

      const deadTreeGeo = buildDeadTreeGeo();
      const deadTreeMat = new THREE.MeshStandardMaterial({
        color: 0x3b2416,
        roughness: 0.94,
        metalness: 0.02,
      });
      const treeSpots = [];
      // Árvores secas dramáticas nas bordas das mesas, cânions e habitats + nos platôs altos das montanhas!
      for (let i = 0; i < 36; i++) {
        let tx, tz, ty;
        if (i < 12 && this.highDesertPlateaus && this.highDesertPlateaus.length) {
          const hp = this.highDesertPlateaus[i % this.highDesertPlateaus.length];
          const a = rng() * Math.PI * 2;
          const d = hp.r * (0.35 + rng() * 0.55);
          tx = hp.x + Math.cos(a) * d;
          tz = hp.z + Math.sin(a) * d;
          ty = hp.topY - 0.35;
        } else {
          const a = (i / 24) * Math.PI * 2 + (rng() - 0.5) * 0.4;
          const d = 48 + rng() * 340;
          tx = Math.cos(a) * d;
          tz = Math.sin(a) * d;
          ty = this.getHeight(tx, tz) - 0.35;
          if (ty < -12) continue;
        }
        treeSpots.push({ x: tx, y: ty, z: tz, sc: 0.85 + rng() * 1.15, rot: rng() * Math.PI * 2 });
      }
      if (treeSpots.length) {
        const treeInst = new THREE.InstancedMesh(deadTreeGeo, deadTreeMat, treeSpots.length);
        treeInst.castShadow = true;
        treeInst.receiveShadow = true;
        const dummy = new THREE.Object3D();
        let maxD = 30;
        for (let i = 0; i < treeSpots.length; i++) {
          const s = treeSpots[i];
          dummy.position.set(s.x, s.y, s.z);
          dummy.rotation.set((rng() - 0.5) * 0.14, s.rot, (rng() - 0.5) * 0.14);
          dummy.scale.setScalar(s.sc);
          dummy.updateMatrix();
          treeInst.setMatrixAt(i, dummy.matrix);
          const d = Math.hypot(s.x, s.y, s.z) + s.sc * 8.0;
          if (d > maxD) maxD = d;
        }
        deadTreeGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 40, 0), maxD + 40);
        treeInst.frustumCulled = true;
        treeInst.instanceMatrix.needsUpdate = true;
        this.group.add(treeInst);
        this._lodDeadTrees.push(treeInst);
      }

      // 2) BANDOS DE AVES / FALCÕES DO DESERTO PLANANDO ALTO EM CÍRCULOS NO CÉU (deixa o deserto vivo!)
      this.desertBirds = [];
      const wingGeo = new THREE.BufferGeometry();
      wingGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
        0, 0, 0.45,   -1.35, 0.08, -0.25,   0, 0, -0.45,
        0, 0, 0.45,    0, 0, -0.45,          1.35, 0.08, -0.25,
      ]), 3));
      wingGeo.computeVertexNormals();
      const birdMat = new THREE.MeshBasicMaterial({ color: 0x26140c, side: THREE.DoubleSide });
      this.birdGroup = new THREE.Group();
      this.birdGroup.name = 'DesertSoaringBirds';
      this.group.add(this.birdGroup);

      const flockCenters = [
        { x: -70, z: -90, y: 68 },
        { x: 140, z: -60, y: 86 },
        { x: -160, z: 120, y: 95 },
        { x: 85, z: 165, y: 78 },
      ];
      for (let i = 0; i < 24; i++) {
        const fc = flockCenters[i % flockCenters.length];
        const bm = new THREE.Mesh(wingGeo, birdMat);
        const sc = 0.75 + rng() * 0.55;
        bm.scale.setScalar(sc);
        this.birdGroup.add(bm);
        this.desertBirds.push({
          mesh: bm,
          cx: fc.x + (rng() - 0.5) * 45,
          cz: fc.z + (rng() - 0.5) * 45,
          cy: fc.y + (rng() - 0.5) * 28,
          rad: 28 + rng() * 48,
          ang: rng() * Math.PI * 2,
          spd: (0.14 + rng() * 0.14) * (i % 2 === 0 ? 1 : -1),
          flapPhase: rng() * 6.28,
          sc,
        });
      }

      // 3) VÉUS LUMINOSOS DE NÉVOA DOURADA SOLAR NOS VALES ENTRE AS MONTANHAS DISTANTES (estilo Imagem 3!)
      const mc = document.createElement('canvas');
      mc.width = 256; mc.height = 128;
      const mctx = mc.getContext('2d');
      const mg = mctx.createRadialGradient(128, 64, 8, 128, 64, 120);
      mg.addColorStop(0.0, 'rgba(255, 198, 124, 0.36)');
      mg.addColorStop(0.55, 'rgba(244, 152, 74, 0.18)');
      mg.addColorStop(1.0, 'rgba(232, 128, 52, 0.0)');
      mctx.fillStyle = mg;
      mctx.fillRect(0, 0, 256, 128);
      const hazeTex = new THREE.CanvasTexture(mc);
      if ('encoding' in hazeTex && THREE.sRGBEncoding) hazeTex.encoding = THREE.sRGBEncoding;

      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + 0.12;
        const d = 540 + rng() * 680;
        const hx = Math.cos(a) * d;
        const hz = Math.sin(a) * d;
        const hy = this.getHeight(hx, hz) + 26 + rng() * 32;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: hazeTex,
          transparent: true,
          opacity: 0.42 + rng() * 0.18,
          depthWrite: false,
          fog: false,
        }));
        sp.position.set(hx, hy, hz);
        sp.scale.set(420 + rng() * 280, 95 + rng() * 65, 1);
        this.group.add(sp);
        this.mistSprites.push({ sp, baseX: hx, amp: 24 + rng() * 22, spd: 0.08 + rng() * 0.07, phase: rng() * 6.28 });
      }
    }

    buildCanyonPillarsAndOasis() {
      const pillarGeo = buildCanyonPillarGeometry(22, 12, 3);
      const dummy = new THREE.Object3D();
      const pillars = [
        { x: -18, z: -135, r: 14.5, topY:  8.5, rot: 0.4 },
        { x:  24, z: -158, r: 16.5, topY: 14.0, rot: 1.9 },
        { x: -64, z: -162, r: 18.0, topY: 16.5, rot: 2.7 },
        { x:  72, z: -132, r: 15.0, topY: 11.0, rot: 0.9 },
        { x: -112, z: -195, r: 21.0, topY: 22.0, rot: 3.4 },
        { x:  124, z: -176, r: 19.5, topY: 18.5, rot: 4.8 },
        { x:  152, z:  102, r: 14.0, topY: 12.0, rot: 1.1 },
        { x:  184, z:  128, r: 12.5, topY:  9.5, rot: 2.5 },
        { x: -232, z:   58, r: 17.0, topY: 16.0, rot: 0.6 },
        { x: -265, z:   92, r: 15.5, topY: 11.5, rot: 3.1 },
      ];
      if (!pillarGeo.boundingSphere) pillarGeo.computeBoundingSphere();
      if (!pillarGeo.boundingBox) pillarGeo.computeBoundingBox();
      const inst = new THREE.InstancedMesh(pillarGeo, this.pillarMat, pillars.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      inst.frustumCulled = false;
      this.destructibleMeshes.push(inst);
      for (let i = 0; i < pillars.length; i++) {
        const p = pillars[i];
        const fp = this.sampleFootprintTerrain(p.x, p.z, p.r * 1.18);
        const floorY = Math.min(-92.0, fp.minH - 14.0);
        const h = Math.max(45, p.topY - floorY);
        dummy.position.set(p.x, floorY, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.set(p.r, h, p.r * 0.92);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        const topY = floorY + h;
        const platRef = { x: p.x, z: p.z, r: p.r * 0.90, topY, destroyed: false };
        this.mesaPlatforms.push(platRef);
        const rk = {
          x: p.x, z: p.z, baseY: floorY, topY: topY + 0.2, boundR: p.r * 1.32, rBase: p.r * 0.94, rTop: p.r * 0.86, r: p.r * 0.92,
          kind: 'pillar', inst, instIdx: i,
          meshX: p.x, meshY: floorY, meshZ: p.z,
          rotX: 0, rotY: p.rot, rotZ: 0,
          sx: p.r, sy: h, sz: p.r * 0.92,
          integrity: 1.0, destroyed: false, shakeTime: 0, shakeAmp: 0, breachCount: 0, lastBreachTime: -10,
          platformRef: platRef,
        };
        this.registerCollider(rk);
        this.rockByInstKey.set(inst.uuid + ':' + i, rk);
      }
      inst.instanceMatrix.needsUpdate = true;
      this.group.add(inst);
      // Poças antigas flutuantes removidas (substituídas pelos Rios e Mares de Enxofre 100% escavados no terreno em io_volcano.js!)
    }

    // 240+ Rochas e Matacões Naturais Espalhados (meio afundados na areia + sombra projetada pelo sol!)
    buildBoulders() {
      const rng = seededRand(887733);
      const dummy = new THREE.Object3D();
      const bGeoA = buildDesertBoulderGeometry(3, 11);
      const bGeoB = buildDesertBoulderGeometry(3, 29);
      const bListA = [];
      const bListB = [];

      for (let i = 0; i < 48; i++) {
        const ang = (i / 48) * Math.PI * 2 + (rng() - 0.5) * 0.28;
        const dist = 11 + rng() * 54;
        const x = Math.cos(ang) * dist;
        const z = Math.sin(ang) * dist;
        const sc = 0.65 + Math.pow(rng(), 1.55) * 4.4;
        if (this.isNearCraterOrCanyon(x, z, sc * 1.6)) continue;
        (i % 2 === 0 ? bListA : bListB).push({ x, z, sc, rx: rng() * 0.25, ry: rng() * 6.28, rz: rng() * 0.25 });
      }
      for (let c = 0; c < 48; c++) {
        const cAng = rng() * Math.PI * 2;
        const cDist = 52 + rng() * 440;
        const cx = Math.cos(cAng) * cDist;
        const cz = Math.sin(cAng) * cDist;
        const nInCluster = 3 + Math.floor(rng() * 5);
        for (let k = 0; k < nInCluster; k++) {
          const x = cx + (rng() - 0.5) * 26;
          const z = cz + (rng() - 0.5) * 26;
          if (Math.hypot(x, z) < 10) continue;
          if (this.isOpenDunePlain && this.isOpenDunePlain(x, z)) continue;
          const sc = (k === 0 ? 2.6 : 0.7) + Math.pow(rng(), 1.5) * (k === 0 ? 7.2 : 2.8);
          if (this.isNearCraterOrCanyon(x, z, sc * 1.6)) continue;
          ((c + k) % 2 === 0 ? bListA : bListB).push({ x, z, sc, rx: rng() * 0.25, ry: rng() * 6.28, rz: rng() * 0.25 });
        }
      }

      const mountBoulders = (geo, list) => {
        if (!list.length) return;
        const filtered = [];
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          const fp = this.sampleFootprintTerrain(b.x, b.z, b.sc * 1.45);
          // Rejeita rochas em encostas abruptas / bordas de crateras / penhascos -> ZERO rocha flutuando ou em cratera!
          if (fp.minH < -5.0 || fp.drop > Math.max(1.10, b.sc * 0.30)) continue;
          b.fp = fp;
          filtered.push(b);
        }
        if (!filtered.length) return;
        if (!geo.boundingSphere) geo.computeBoundingSphere();
        if (!geo.boundingBox) geo.computeBoundingBox();
        const inst = new THREE.InstancedMesh(geo, this.boulderMat, filtered.length);
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.frustumCulled = false;
        this.destructibleMeshes.push(inst);
        for (let i = 0; i < filtered.length; i++) {
          const b = filtered[i];
          const gy = b.fp.minH;
          const sx = b.sc * (0.85 + rng() * 0.44);
          const sy = b.sc * (0.52 + rng() * 0.45);
          const sz = b.sc * (0.85 + rng() * 0.44);
          const sink = sy * (0.44 + rng() * 0.18);
          const cy = gy + sy * 0.38 - sink;
          dummy.position.set(b.x, cy, b.z);
          dummy.rotation.set(b.rx, b.ry, b.rz);
          dummy.scale.set(sx, sy, sz);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
          // TODAS as rochas e pedras do chão têm colisão física real e são destrutíveis (ZERO pedra atravessável!)
          {
            const rad = Math.max(sx, sz) * 0.84;
            const topY = cy + sy * 0.88;
            let platRef = null;
            if (b.sc >= 1.15 && b.fp.drop < 1.0) {
              platRef = { x: b.x, z: b.z, r: rad * 0.74, topY: cy + sy * 0.68, destroyed: false };
              this.mesaPlatforms.push(platRef);
            }
            const rk = {
              x: b.x, z: b.z, baseY: gy - 1.5, topY, boundR: Math.max(sx, sz) * 1.32, rBase: rad * 0.96, rTop: rad * 0.72, r: rad,
              kind: 'boulder', inst, instIdx: i,
              meshX: b.x, meshY: cy, meshZ: b.z,
              rotX: b.rx, rotY: b.ry, rotZ: b.rz,
              sx, sy, sz,
              integrity: 1.0, destroyed: false, shakeTime: 0, shakeAmp: 0, breachCount: 0, lastBreachTime: -10,
              platformRef: platRef,
            };
            this.registerCollider(rk);
            this.rockByInstKey.set(inst.uuid + ':' + i, rk);
          }
        }
        inst.instanceMatrix.needsUpdate = true;
        this.group.add(inst);
      };
      mountBoulders(bGeoA, bListA);
      mountBoulders(bGeoB, bListB);
    }

    // Bancos 3D orgânicos de areia soprada pelo vento acumulando nas laterais e quinas das rochas (aderidos ao relevo do chão na GPU)!
    buildRockSandDrifts() {
      if (!this.rockDriftSpecs.length) return;
      const driftGeo = buildSandDriftGeometry(4.2);
      const dummy = new THREE.Object3D();
      const inst = new THREE.InstancedMesh(driftGeo, this.sandDriftMat, this.rockDriftSpecs.length);
      inst.castShadow = false;
      inst.receiveShadow = true;
      let maxD = 40;
      for (let i = 0; i < this.rockDriftSpecs.length; i++) {
        const d = this.rockDriftSpecs[i];
        dummy.position.set(d.x, 0.0, d.z);
        dummy.rotation.set(0, d.ry, 0);
        dummy.scale.set(d.r, d.h, d.r * 0.92);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        const rDist = Math.hypot(d.x, d.z) + d.r * 2.5 + 80;
        if (rDist > maxD) maxD = rDist;
      }
      driftGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 15, 0), maxD);
      inst.frustumCulled = true;
      inst.instanceMatrix.needsUpdate = true;
      this.group.add(inst);
      this._lodDrifts.push(inst);
    }

    // Flora Viva do Deserto em regiões naturais: Cactos Saguaro (pequenos e COLOSSAIS!), Palma, Gramas & Arbustos ao Vento!
    buildDesertFlora() {
      const rng = seededRand(993317);
      const dummy = new THREE.Object3D();

      // 6 GRANDES ÁREAS FÉRTEIS SOMBREADAS COM MUITO MAIS CACTOS & MATOS (também servem de habitat natural dos rebanhos de 4 criaturas blindadas!)
      this.floraHabitats = [
        { name: 'Sombra da Mesa Oeste',    x:  -52, z:  -46, r: 44 },
        { name: 'Sombra da Mesa Leste',    x:  106, z:  -32, r: 48 },
        { name: 'Bosque de Cactos Norte',  x:  -28, z: -148, r: 58 },
        { name: 'Cânion Sombreado Sul-O',  x: -142, z:  112, r: 56 },
        { name: 'Oásis Seco Sudeste',      x:  175, z:  124, r: 60 },
        { name: 'Grandes Mesas Nordeste',  x:  220, z: -215, r: 64 },
      ];

      // Avalia se um ponto pertence a uma região fértil/vegetada do deserto (manchas naturais + 6 habitats — NUNCA dentro de rochas!)
      const isFloraRegion = (x, z, rockMargin) => {
        const d = Math.hypot(x, z);
        if (d < 8.5) return false; // mantém spawn limpo
        if (window._ioVolcanoRef && window._ioVolcanoRef.isInsideVolcanoZone && window._ioVolcanoRef.isInsideVolcanoZone(x, z, 60)) return false;
        if (this.isBlockedByRock(x, z, rockMargin !== undefined ? rockMargin : 2.2)) return false;
        const gy = this.getHeight(x, z);
        if (gy < -24 && gy > -72) return false; // evita paredão vertical de cânion
        const hx = Math.abs(this.getHeight(x + 1.5, z) - gy);
        const hz = Math.abs(this.getHeight(x, z + 1.5) - gy);
        if (Math.max(hx, hz) > 0.72) return false;
        for (let h = 0; h < this.floraHabitats.length; h++) {
          const hb = this.floraHabitats[h];
          if (Math.hypot(x - hb.x, z - hb.z) < hb.r) return true;
        }
        const n = fbm2(x * 0.0085 + 3.1, z * 0.0085 - 2.4, 2);
        return (d < 120 && n > 0.30) || (n > 0.42);
      };

      // 1) CACTOS SAGUARO 100% SÓLIDOS + ESPINHOS 3D REAIS (3 variantes: clássicos, colossais 4 braços 6m..11.5m, e jovens!)
      const sagPack0 = buildSaguaroGeometryWithSpines(0);
      const sagPack1 = buildSaguaroGeometryWithSpines(1);
      const sagPack2 = buildSaguaroGeometryWithSpines(2);
      const sagL0 = [], sagL1 = [], sagL2 = [];

      // Alguns Saguaros icônicos (incluindo COLOSSAIS 6m..10m maiores que o herói!) — sempre fora de qualquer rocha!
      const heroCacti = [
        { x:  16, z: -18, h:  5.8, v: 0 },
        { x:  24, z: -26, h:  9.2, v: 1 },
        { x:  13, z: -22, h:  1.8, v: 2 },
        { x: -22, z: -19, h:  7.6, v: 1 },
        { x: -16, z: -28, h:  2.4, v: 2 },
        { x:  29, z:  16, h:  8.4, v: 1 },
        { x: -28, z:  24, h:  6.4, v: 0 },
        { x:  38, z: -34, h: 10.6, v: 1 },
        { x: -42, z: -32, h:  9.8, v: 1 },
        { x:  48, z:  28, h:  7.2, v: 0 },
      ];
      for (let i = 0; i < heroCacti.length; i++) {
        const c = heroCacti[i];
        let cx = c.x, cz = c.z;
        for (let tries = 0; tries < 10 && this.isBlockedByRock(cx, cz, 2.6); tries++) {
          const a = tries * 0.85;
          cx = c.x + Math.cos(a) * (3.5 + tries * 1.4);
          cz = c.z + Math.sin(a) * (3.5 + tries * 1.4);
        }
        c.x = cx; c.z = cz;
        const target = c.v === 0 ? sagL0 : (c.v === 1 ? sagL1 : sagL2);
        target.push({ x: cx, z: cz, h: c.h, ry: rng() * 6.28 });
      }

      // Garante cactos abundantes dentro de CADA um dos 6 habitats sombreados!
      for (let h = 0; h < this.floraHabitats.length; h++) {
        const hb = this.floraHabitats[h];
        for (let k = 0; k < 22; k++) {
          const a = rng() * Math.PI * 2;
          const dist = 5 + Math.pow(rng(), 0.72) * (hb.r - 4);
          const x = hb.x + Math.cos(a) * dist;
          const z = hb.z + Math.sin(a) * dist;
          if (!isFloraRegion(x, z, 2.6)) continue;
          const r = rng();
          if (r < 0.28) sagL1.push({ x, z, h: 5.4 + rng() * 5.8, ry: rng() * 6.28 });
          else if (r < 0.68) sagL0.push({ x, z, h: 2.8 + rng() * 2.8, ry: rng() * 6.28 });
          else sagL2.push({ x, z, h: 1.2 + rng() * 1.5, ry: rng() * 6.28 });
        }
      }

      for (let i = 0; i < 420; i++) {
        const ang = rng() * Math.PI * 2;
        const dist = 14 + Math.pow(rng(), 0.82) * 520;
        const x = Math.cos(ang) * dist;
        const z = Math.sin(ang) * dist;
        if (!isFloraRegion(x, z, 2.5)) continue;
        const r = rng();
        if (r < 0.26) {
          sagL1.push({ x, z, h: 5.5 + Math.pow(rng(), 1.2) * 6.0, ry: rng() * 6.28 });
        } else if (r < 0.66) {
          sagL0.push({ x, z, h: 2.8 + rng() * 2.8, ry: rng() * 6.28 });
        } else {
          sagL2.push({ x, z, h: 1.1 + rng() * 1.6, ry: rng() * 6.28 });
        }
      }

      const mountSaguaro = (pack, list) => {
        if (!list.length) return;
        const inst = new THREE.InstancedMesh(pack.bodyGeo, this.cactusMat, list.length);
        inst.castShadow = true;
        inst.receiveShadow = true;
        const spineInst = new THREE.InstancedMesh(pack.spineGeo, this.cactusSpineMat, list.length);
        spineInst.castShadow = false;
        spineInst.receiveShadow = true;
        let maxD = 30;
        for (let i = 0; i < list.length; i++) {
          const s = list[i];
          const gy = this.getHeight(s.x, s.z);
          const thick = s.h * (0.85 + rng() * 0.25);
          dummy.position.set(s.x, gy - 0.10, s.z);
          dummy.rotation.set((rng() - 0.5) * 0.06, s.ry, (rng() - 0.5) * 0.06);
          dummy.scale.set(thick, s.h, thick);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
          spineInst.setMatrixAt(i, dummy.matrix);
          const d = Math.hypot(s.x, gy, s.z) + s.h + 15;
          if (d > maxD) maxD = d;
          // Colisão sólida em TODOS os Saguaros!
          const colR = Math.max(0.32, thick * 0.13);
          this.registerCollider({ x: s.x, z: s.z, baseY: gy - 0.5, topY: gy + s.h, rBase: colR, rTop: colR * 0.9, r: colR, isCactus: true });
        }
        pack.bodyGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 10, 0), maxD);
        pack.spineGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 10, 0), maxD);
        inst.frustumCulled = true;
        spineInst.frustumCulled = true;
        inst.instanceMatrix.needsUpdate = true;
        spineInst.instanceMatrix.needsUpdate = true;
        this.group.add(inst);
        this.group.add(spineInst);
        this._lodCacti.push(inst);
        this._lodSpines.push(spineInst);
      };
      mountSaguaro(sagPack0, sagL0);
      mountSaguaro(sagPack1, sagL1);
      mountSaguaro(sagPack2, sagL2);

      // 2) CACTOS PALMA / OPUNTIA (Referência 3 — agrupados perto de pedras e saguaros, com colisão!)
      const pearGeo = buildPricklyPearGeometry();
      const pearList = [];
      for (let i = 0; i < heroCacti.length; i++) {
        const c = heroCacti[i];
        if (i % 2 === 0) {
          const px = c.x + (rng() - 0.5) * 6.5, pz = c.z + (rng() - 0.5) * 6.5;
          if (!this.isBlockedByRock(px, pz, 1.2)) {
            pearList.push({ x: px, z: pz, sc: 1.05 + rng() * 0.95, ry: rng() * 6.28 });
          }
        }
      }
      for (let i = 0; i < 230; i++) {
        const ang = rng() * Math.PI * 2;
        const dist = 10 + Math.pow(rng(), 0.82) * 360;
        const x = Math.cos(ang) * dist;
        const z = Math.sin(ang) * dist;
        if (!isFloraRegion(x, z, 1.4)) continue;
        pearList.push({ x, z, sc: 0.75 + rng() * 1.45, ry: rng() * 6.28 });
      }
      if (pearList.length) {
        const pInst = new THREE.InstancedMesh(pearGeo, this.cactusMat, pearList.length);
        pInst.castShadow = false;
        pInst.receiveShadow = true;
        let maxD = 30;
        for (let i = 0; i < pearList.length; i++) {
          const p = pearList[i];
          const gy = this.getHeight(p.x, p.z);
          dummy.position.set(p.x, gy - 0.06, p.z);
          dummy.rotation.set((rng() - 0.5) * 0.12, p.ry, (rng() - 0.5) * 0.12);
          dummy.scale.set(p.sc, p.sc, p.sc);
          dummy.updateMatrix();
          pInst.setMatrixAt(i, dummy.matrix);
          const d = Math.hypot(p.x, gy, p.z) + p.sc * 4.0 + 10;
          if (d > maxD) maxD = d;
          if (p.sc >= 0.9) {
            this.registerCollider({ x: p.x, z: p.z, baseY: gy - 0.4, topY: gy + p.sc * 0.95, rBase: p.sc * 0.36, rTop: p.sc * 0.32, r: p.sc * 0.36, isCactus: true });
          }
        }
        pearGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 6, 0), maxD);
        pInst.frustumCulled = true;
        pInst.instanceMatrix.needsUpdate = true;
        this.group.add(pInst);
        this._lodPears.push(pInst);
      }

      // 3) 1100+ TUFOS DE GRAMA DOURADA DO DESERTO ANIMADOS AO VENTO (Referência 4 — ao redor dos cactos, pedras e regiões férteis!)
      const grassGeo = buildGrassTuftGeometry();
      const grassList = [];
      const nearShrubs = [];
      // Moitas garantidas ao redor dos Saguaros próximos e rochas da área inicial (com espaços abertos de areia entre elas!)
      for (let i = 0; i < heroCacti.length; i++) {
        const c = heroCacti[i];
        const nNear = 10 + Math.floor(rng() * 6);
        for (let k = 0; k < nNear; k++) {
          const a = rng() * Math.PI * 2;
          const r = 1.4 + rng() * 9.5;
          const x = c.x + Math.cos(a) * r;
          const z = c.z + Math.sin(a) * r;
          if (Math.hypot(x, z) < 5.0) continue;
          grassList.push({ x, z, sc: 0.72 + rng() * 1.15, ry: rng() * 6.28 });
        }
        for (let k = 0; k < 2; k++) {
          const a = rng() * Math.PI * 2;
          const r = 2.4 + rng() * 8.0;
          nearShrubs.push({ x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r, sc: 1.05 + rng() * 1.15, ry: rng() * 6.28 });
        }
      }
      // Pastos densos de grama & arbustos dentro dos 6 habitats sombreados (alimento natural das criaturas blindadas!)
      for (let h = 0; h < this.floraHabitats.length; h++) {
        const hb = this.floraHabitats[h];
        for (let k = 0; k < 85; k++) {
          const a = rng() * Math.PI * 2;
          const dist = Math.sqrt(rng()) * hb.r;
          const x = hb.x + Math.cos(a) * dist;
          const z = hb.z + Math.sin(a) * dist;
          if (!isFloraRegion(x, z, 1.4)) continue;
          grassList.push({ x, z, sc: 0.70 + rng() * 1.35, ry: rng() * 6.28 });
        }
        for (let k = 0; k < 34; k++) {
          const a = rng() * Math.PI * 2;
          const dist = Math.sqrt(rng()) * hb.r;
          const x = hb.x + Math.cos(a) * dist;
          const z = hb.z + Math.sin(a) * dist;
          if (!isFloraRegion(x, z, 1.8)) continue;
          nearShrubs.push({ x, z, sc: 0.90 + rng() * 1.55, ry: rng() * 6.28 });
        }
      }
      // Patches orgânicos em média/longa distância (10m..340m)
      for (let c = 0; c < 230; c++) {
        const ang = rng() * Math.PI * 2;
        const dist = 7 + Math.pow(rng(), 0.78) * 335;
        const cx = Math.cos(ang) * dist;
        const cz = Math.sin(ang) * dist;
        if (!isFloraRegion(cx, cz)) continue;
        const nTufts = 6 + Math.floor(rng() * 8);
        for (let k = 0; k < nTufts; k++) {
          const x = cx + (rng() - 0.5) * 14.0;
          const z = cz + (rng() - 0.5) * 14.0;
          if (Math.hypot(x, z) < 5.5) continue;
          const sc = 0.65 + Math.pow(rng(), 1.15) * 1.35;
          grassList.push({ x, z, sc, ry: rng() * 6.28 });
        }
      }
      if (grassList.length) {
        const gInst = new THREE.InstancedMesh(grassGeo, this.grassMat, grassList.length);
        gInst.castShadow = false;
        gInst.receiveShadow = true;
        let maxD = 30;
        for (let i = 0; i < grassList.length; i++) {
          const g = grassList[i];
          const gy = this.getHeight(g.x, g.z);
          dummy.position.set(g.x, gy - 0.04, g.z);
          dummy.rotation.set(0, g.ry, 0);
          dummy.scale.set(g.sc * (0.85 + rng() * 0.4), g.sc * (0.72 + rng() * 0.45), g.sc * (0.85 + rng() * 0.4));
          dummy.updateMatrix();
          gInst.setMatrixAt(i, dummy.matrix);
          const d = Math.hypot(g.x, gy, g.z) + 12;
          if (d > maxD) maxD = d;
        }
        grassGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 5, 0), maxD);
        gInst.frustumCulled = true;
        gInst.instanceMatrix.needsUpdate = true;
        this.group.add(gInst);
        this._lodGrass.push(gInst);
      }

      // 4) 500+ ARBUSTOS ÁRIDOS REALISTAS DO DESERTO (ramos lenhosos + micro-folhas pontudas balançando no vento!)
      const shrubList = nearShrubs.slice();
      for (let i = 0; i < 460; i++) {
        const ang = rng() * Math.PI * 2;
        const dist = 12 + Math.pow(rng(), 0.80) * 380;
        const x = Math.cos(ang) * dist;
        const z = Math.sin(ang) * dist;
        if (!isFloraRegion(x, z)) continue;
        shrubList.push({ x, z, sc: 0.85 + rng() * 1.65, ry: rng() * 6.28 });
      }
      if (shrubList.length) {
        const shrubGeo = grassGeo.clone();
        const sInst = new THREE.InstancedMesh(shrubGeo, this.shrubMat, shrubList.length);
        sInst.castShadow = false;
        sInst.receiveShadow = true;
        sInst.customDepthMaterial = this.shrubDepthMat;
        let maxD = 30;
        for (let i = 0; i < shrubList.length; i++) {
          const s = shrubList[i];
          const gy = this.getHeight(s.x, s.z);
          dummy.position.set(s.x, gy - 0.06, s.z);
          dummy.rotation.set(0, s.ry, 0);
          dummy.scale.set(s.sc * 1.15, s.sc * 0.85, s.sc * 1.15);
          dummy.updateMatrix();
          sInst.setMatrixAt(i, dummy.matrix);
          const d = Math.hypot(s.x, gy, s.z) + 14;
          if (d > maxD) maxD = d;
        }
        shrubGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 5, 0), maxD);
        sInst.frustumCulled = true;
        sInst.instanceMatrix.needsUpdate = true;
        this.group.add(sInst);
        this._lodShrubs.push(sInst);
      }
    }

    buildValleyMistAndGodRays() {
      const mc = document.createElement('canvas');
      mc.width = 256; mc.height = 128;
      const mctx = mc.getContext('2d');
      const mg = mctx.createRadialGradient(128, 64, 6, 128, 64, 122);
      mg.addColorStop(0.0, 'rgba(242, 186, 134, 0.34)');
      mg.addColorStop(0.48, 'rgba(226, 158, 102, 0.16)');
      mg.addColorStop(1.0, 'rgba(210, 136, 82, 0.0)');
      mctx.fillStyle = mg;
      mctx.fillRect(0, 0, 256, 128);
      const mistTex = new THREE.CanvasTexture(mc);
      if ('encoding' in mistTex && THREE.sRGBEncoding) mistTex.encoding = THREE.sRGBEncoding;

      const rng = seededRand(55123);
      const mistCenters = [
        { x: -120, y: -42, z: -185, sx: 220, sy: 65, op: 0.42 },
        { x:  -20, y: -48, z: -145, sx: 240, sy: 72, op: 0.46 },
        { x:   85, y: -44, z: -152, sx: 230, sy: 68, op: 0.42 },
        { x:  168, y: -46, z:  116, sx: 195, sy: 66, op: 0.44 },
        { x: -245, y: -40, z:   75, sx: 205, sy: 62, op: 0.40 },
      ];
      for (let i = 0; i < 20; i++) {
        const ang = (i / 20) * Math.PI * 2 + rng() * 0.25;
        const dist = 360 + rng() * 1150;
        const x = Math.cos(ang) * dist;
        const z = Math.sin(ang) * dist;
        const gy = this.getHeight(x, z);
        mistCenters.push({
          x, y: gy + 24 + rng() * 55, z,
          sx: 280 + rng() * 440,
          sy: 68 + rng() * 95,
          op: 0.20 + rng() * 0.18,
        });
      }
      for (let i = 0; i < mistCenters.length; i++) {
        const mcSpec = mistCenters[i];
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: mistTex,
          color: 0xf4c492,
          transparent: true,
          opacity: mcSpec.op,
          depthWrite: false,
          fog: false,
        }));
        sp.position.set(mcSpec.x, mcSpec.y, mcSpec.z);
        sp.scale.set(mcSpec.sx, mcSpec.sy, 1);
        this.group.add(sp);
        this.mistSprites.push({ sp, baseX: mcSpec.x, phase: rng() * 6.28, amp: 14 + rng() * 24, spd: 0.12 + rng() * 0.14 });
      }

      const rc = document.createElement('canvas');
      rc.width = 128; rc.height = 256;
      const rctx = rc.getContext('2d');
      const rg = rctx.createLinearGradient(0, 0, 0, 256);
      rg.addColorStop(0.0, 'rgba(255, 224, 168, 0.0)');
      rg.addColorStop(0.28, 'rgba(255, 204, 134, 0.15)');
      rg.addColorStop(0.70, 'rgba(248, 174, 96, 0.08)');
      rg.addColorStop(1.0, 'rgba(240, 150, 74, 0.0)');
      rctx.fillStyle = rg;
      rctx.fillRect(0, 0, 128, 256);
      rctx.globalCompositeOperation = 'destination-in';
      const hg = rctx.createLinearGradient(0, 0, 128, 0);
      hg.addColorStop(0.0, 'rgba(255,255,255,0)');
      hg.addColorStop(0.5, 'rgba(255,255,255,1)');
      hg.addColorStop(1.0, 'rgba(255,255,255,0)');
      rctx.fillStyle = hg;
      rctx.fillRect(0, 0, 128, 256);
      const rayTex = new THREE.CanvasTexture(rc);
      if ('encoding' in rayTex && THREE.sRGBEncoding) rayTex.encoding = THREE.sRGBEncoding;

      const rayGeo = new THREE.PlaneGeometry(1, 1);
      const rayMat = new THREE.MeshBasicMaterial({
        map: rayTex,
        color: 0xffd194,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
      });
      const raySpecs = [
        { x:  180, y: 155, z: -560, w: 190, h: 460 },
        { x:   60, y: 175, z: -720, w: 230, h: 520 },
        { x:  310, y: 185, z: -680, w: 210, h: 490 },
        { x: -110, y: 165, z: -610, w: 180, h: 440 },
        { x:  420, y: 210, z: -920, w: 260, h: 580 },
      ];
      for (let i = 0; i < raySpecs.length; i++) {
        const rs = raySpecs[i];
        const m = new THREE.Mesh(rayGeo, rayMat);
        m.position.set(rs.x, rs.y, rs.z);
        m.scale.set(rs.w, rs.h, 1);
        m.rotation.set(0.18, 0.24, -0.34);
        this.group.add(m);
        this.godRays.push(m);
      }
    }

    // REGIÃO MONUMENTAL DE TEMPESTADE DE AREIA (HABOOB COLOSSAL — Referência Imagem 3!):
    // Paredões volumétricos curvos de poeira densa subindo 360m no céu, nuvens sobrevoando fazendo sombras e ventania forte!
    buildSandstormRegion() {
      const st = this.stormOrigin;
      this.stormGroup = new THREE.Group();
      this.stormGroup.name = 'DesertSandstormRegion';
      this.group.add(this.stormGroup);

      this.stormUniforms = {
        uStormTime: { value: 0 },
        uSunDirS: { value: this.sunDir.clone() },
        uSpaceFade: { value: 1.0 },
      };

      // 1) PAREDÃO COLOSSAL DE AREIA DENSA ESTILO MAD MAX (Haboob Volumétrico 3D — qualidade dos gases de Júpiter na paleta da Terra!)
      //    - Técnica volumétrica sedosa idêntica aos gases densos de Júpiter (w1/w2 domain-warped + billowLight = ZERO ruído granulado!)
      //    - Paleta realista da Terra (areia dourada/cobre/âmbar/marrom-profundo estilo Mad Max!)
      //    - depthWrite: false + bordas super orgânicas + dissolve suave ao aproximar da câmera!
      const createHaboobWallMesh = (len, height, curlOver, seedOff, opScale, _writeDepth) => {
        const segL = 56, segH = 30;
        const geo = new THREE.PlaneGeometry(len, height, segL, segH);
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const lx = pos.getX(i);
          const ly = pos.getY(i);
          const u = lx / len + 0.5;
          const v = ly / height + 0.5;
          const baseRoller = Math.sin(Math.min(1, v / 0.25) * Math.PI) * (Math.sign(curlOver || 1) * 52.0) * (1.0 - Math.min(1, v / 0.30));
          const midScoop = -Math.sin(v * Math.PI) * (curlOver * 0.18);
          const overheadArch = Math.pow(Math.max(0, v - 0.32) / 0.68, 1.65) * (curlOver * 1.95);
          const waveAlong = Math.sin(u * Math.PI * 3.0 + seedOff) * 90.0 + Math.cos(u * Math.PI * 7.0 - seedOff) * 40.0;
          const billow = (fbm2(u * 6.5 + seedOff, v * 4.5, 3) - 0.5) * 78.0;
          const z = baseRoller + midScoop + overheadArch + waveAlong + billow;
          const y = v * height - 28.0;
          pos.setXYZ(i, lx, y, z);
        }
        geo.computeVertexNormals();

        const mat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          fog: false,
          uniforms: {
            uStormTime: this.stormUniforms.uStormTime,
            uSunDirS: this.stormUniforms.uSunDirS,
            uSpaceFade: this.stormUniforms.uSpaceFade,
            uSeed: { value: seedOff },
            uOpScale: { value: opScale },
          },
          vertexShader: [
            'uniform float uStormTime;',
            'uniform float uSeed;',
            'varying vec2 vUv;',
            'varying vec3 vWPos;',
            'varying vec3 vWNorm;',
            'void main() {',
            '  vUv = uv;',
            '  vec3 p = position;',
            '  float rollAnim = sin(uStormTime * 0.30 + uv.x * 6.0 + uv.y * 3.0 + uSeed) * 14.0 * (0.3 + 0.7 * uv.y);',
            '  p.z += rollAnim;',
            '  p.y += cos(uStormTime * 0.40 + uv.x * 5.0 - uv.y * 4.0 + uSeed) * 7.0 * uv.y;',
            '  vec4 wp = modelMatrix * vec4(p, 1.0);',
            '  vWPos = wp.xyz;',
            '  vWNorm = normalize(mat3(modelMatrix) * normal);',
            '  gl_Position = projectionMatrix * viewMatrix * wp;',
            '}',
          ].join('\n'),
          fragmentShader: [
            'uniform float uStormTime;',
            'uniform vec3 uSunDirS;',
            'uniform float uSpaceFade;',
            'uniform float uSeed;',
            'uniform float uOpScale;',
            'varying vec2 vUv;',
            'varying vec3 vWPos;',
            'varying vec3 vWNorm;',
            'float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453123); }',
            'float n3(vec3 p){',
            '  vec3 i = floor(p); vec3 f = fract(p); vec3 u = f*f*(3.0-2.0*f);',
            '  float a = mix(mix(h3(i), h3(i+vec3(1,0,0)), u.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), u.x), u.y);',
            '  float b = mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), u.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), u.x), u.y);',
            '  return mix(a, b, u.z);',
            '}',
            'float fbm3(vec3 p){',
            '  float v = 0.0; float a = 0.54;',
            '  for (int i = 0; i < 3; i++) { v += a * n3(p); p = p * 2.02 + vec3(7.1, 13.3, 5.7); a *= 0.48; }',
            '  return v;',
            '}',
            'void main() {',
            '  if (uSpaceFade < 0.01) discard;',
            '  // Gases densos sedosos (3 oitavas suaves + domain-warp estilo Júpiter -> ZERO ruído granulado ou listras!)',
            '  vec3 wind1 = vec3(-uStormTime * 0.075 + uSeed * 1.3, -uStormTime * 0.11, uStormTime * 0.045);',
            '  vec3 wind2 = vec3(uStormTime * 0.048, -uStormTime * 0.15, -uStormTime * 0.062);',
            '  vec3 wp = vWPos * 0.0028;',
            '  float w1 = fbm3(wp + wind1);',
            '  vec3 swirl = vec3(sin(w1 * 6.28), cos(w1 * 5.2), sin(w1 * 4.5 + 1.2)) * 0.65;',
            '  float w2 = fbm3(wp * 1.85 + swirl + wind2);',
            '  float w3 = fbm3(wp * 3.1 + vec3(w2 * 1.4, -w1 * 1.2, w2 * 1.1));',
            '  float gasD = clamp(w1 * 0.44 + w2 * 0.38 + w3 * 0.18, 0.0, 1.0);',
            '  float billowLight = clamp((w2 - w1) * 2.4 + 0.54, 0.0, 1.0);',
            '  float edgeX = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);',
            '  float edgeTop = smoothstep(1.0, 0.60, vUv.y + (w1 - 0.5) * 0.34);',
            '  float edgeBot = smoothstep(0.0, 0.12, vUv.y);',
            '  float camD = length(vWPos - cameraPosition);',
            '  float nearDissolve = smoothstep(50.0, 210.0, camD);',
            '  float farFade = 1.0 - smoothstep(6800.0, 10500.0, camD);',
            '  float bodyMask = smoothstep(0.20, 0.68, gasD + smoothstep(0.75, 0.12, vUv.y) * 0.24);',
            '  float alpha = clamp(bodyMask * edgeX * edgeTop * edgeBot * uOpScale * nearDissolve * farFade * uSpaceFade * 0.94, 0.0, 0.94);',
            '  if (alpha < 0.006) discard;',
            '  vec3 nW = normalize(vWNorm); if (!gl_FrontFacing) nW = -nW;',
            '  float ndl = clamp(dot(nW, normalize(uSunDirS)) * 0.52 + 0.48, 0.0, 1.0);',
            '  vec3 deepShadow = vec3(0.085, 0.036, 0.016);',
            '  vec3 warmUmber  = vec3(0.32, 0.145, 0.056);',
            '  vec3 rustSand   = vec3(0.64, 0.33, 0.13);',
            '  vec3 goldenSand = vec3(0.92, 0.60, 0.29);',
            '  float roofDark = smoothstep(0.36, 0.90, vUv.y);',
            '  float shade = clamp(gasD * 0.46 + billowLight * 0.34 + ndl * 0.32 - roofDark * 0.24, 0.0, 1.0);',
            '  vec3 col = mix(deepShadow, warmUmber, smoothstep(0.08, 0.40, shade));',
            '  col = mix(col, rustSand, smoothstep(0.34, 0.68, shade));',
            '  col = mix(col, goldenSand, smoothstep(0.62, 0.94, shade * (0.62 + 0.38 * ndl)));',
            '  // Relâmpagos secos suaves iluminando por dentro das nuvens densas!',
            '  float lCell = floor(vWPos.x * 0.0035 + uSeed);',
            '  float lTick = floor(uStormTime * 1.15 + lCell * 1.7);',
            '  float lFlash = step(0.93, fract(sin(dot(vec2(lCell, lTick), vec2(127.1, 311.7))) * 43758.5453)) * pow(1.0 - fract(uStormTime * 1.15 + lCell * 1.7), 4.0);',
            '  col += vec3(1.25, 0.70, 0.36) * lFlash * billowLight * smoothstep(0.28, 0.78, vUv.y) * 0.68;',
            '  gl_FragColor = vec4(col, alpha);',
            '}',
          ].join('\n'),
        });
        const m = new THREE.Mesh(geo, mat);
        m.frustumCulled = false;
        m.renderOrder = 2;
        return m;
      };

      // 1A) CAMADAS DE NUVENS DENSAS DE AREIA NO CÉU (estratos orgânicos horizontais tipo Júpiter -> NUNCA parece cúpula/bolha redonda no céu!)
      const createStormCanopyDome = (radX, radZ, domeH, seedOff) => {
        const grp = new THREE.Group();
        const strata = [
          { y: 315, rx: radX * 1.08, rz: radZ * 1.08, freq: 0.0016, op: 0.88, sd: seedOff },
          { y: 395, rx: radX * 1.32, rz: radZ * 1.32, freq: 0.0012, op: 0.78, sd: seedOff + 3.7 },
          { y: 470, rx: radX * 1.62, rz: radZ * 1.62, freq: 0.00095, op: 0.56, sd: seedOff + 7.4 },
        ];
        for (let s = 0; s < strata.length; s++) {
          const stCfg = strata[s];
          const g = new THREE.PlaneGeometry(stCfg.rx * 2.0, stCfg.rz * 2.0, 28, 28);
          g.rotateX(-Math.PI / 2);
          const vp = g.attributes.position;
          for (let i = 0; i < vp.count; i++) {
            const x = vp.getX(i), z = vp.getZ(i);
            const rN = Math.hypot(x / stCfg.rx, z / stCfg.rz);
            const und = (fbm2(x * 0.0014 + stCfg.sd, z * 0.0014 - stCfg.sd, 3) - 0.5) * 48.0;
            // Sobe muito levemente no centro e desce suavemente diluindo-se na atmosfera do deserto (ZERO borda dura de cúpula!)
            const gentle = (1.0 - Math.min(1.0, rN * rN)) * (32.0 + domeH * 0.06);
            vp.setXYZ(i, x, stCfg.y + gentle + und, z);
          }
          g.computeVertexNormals();
          const mat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            fog: false,
            uniforms: {
              uStormTime: this.stormUniforms.uStormTime,
              uSunDirS: this.stormUniforms.uSunDirS,
              uSpaceFade: this.stormUniforms.uSpaceFade,
              uSeed: { value: stCfg.sd },
              uFreq: { value: stCfg.freq },
              uOp: { value: stCfg.op },
              uRad: { value: new THREE.Vector2(stCfg.rx, stCfg.rz) },
            },
            vertexShader: [
              'varying vec3 vWPos;',
              'varying vec3 vLPos;',
              'void main() {',
              '  vLPos = position;',
              '  vec4 wp = modelMatrix * vec4(position, 1.0);',
              '  vWPos = wp.xyz;',
              '  gl_Position = projectionMatrix * viewMatrix * wp;',
              '}',
            ].join('\n'),
            fragmentShader: [
              'uniform float uStormTime;',
              'uniform vec3 uSunDirS;',
              'uniform float uSpaceFade;',
              'uniform float uSeed;',
              'uniform float uFreq;',
              'uniform float uOp;',
              'uniform vec2 uRad;',
              'varying vec3 vWPos;',
              'varying vec3 vLPos;',
              'float ch(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
              'float cn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(ch(i),ch(i+vec2(1,0)),u.x),mix(ch(i+vec2(0,1)),ch(i+vec2(1,1)),u.x),u.y); }',
              'float cf(vec2 p){ float v=0.0, a=0.52; for(int i=0;i<4;i++){ v+=a*cn(p); p=p*2.03+vec2(6.7,11.3); a*=0.48; } return v; }',
              'void main() {',
              '  if (uSpaceFade < 0.01) discard;',
              '  vec2 p = vWPos.xz * uFreq + vec2(-uStormTime * 0.028 + uSeed, uStormTime * 0.016);',
              '  float w1 = cf(p);',
              '  float w2 = cf(p * 1.9 + vec2(w1 * 2.1 - uStormTime * 0.02, -w1 * 1.7));',
              '  float w3 = cf(p * 3.4 + vec2(w2 * 1.5, w1 * 1.3));',
              '  float cloudD = clamp(w1 * 0.44 + w2 * 0.36 + w3 * 0.20, 0.0, 1.0);',
              '  float billow = clamp((w2 - w1) * 2.5 + 0.52, 0.0, 1.0);',
              '  // Borda radial 100% orgânica perturbada pelas próprias nuvens (transição fluida com o céu do deserto em qualquer altitude!)',
              '  float rN = length(vLPos.xz / uRad) + (w1 - 0.5) * 0.38;',
              '  float radFade = 1.0 - smoothstep(0.32, 0.96, rN);',
              '  if (radFade < 0.008) discard;',
              '  float camD = length(vWPos - cameraPosition);',
              '  float nearSoft = smoothstep(42.0, 165.0, camD);',
              '  float fromAbove = smoothstep(0.0, 140.0, cameraPosition.y - vWPos.y);',
              '  // Vista de baixo: teto denso escuro-ferrugem bloqueando o sol; vista de cima (voando alto): nuvens douradas/âmbar naturais se fundindo no horizonte!',
              '  vec3 underDark = vec3(0.075, 0.032, 0.014);',
              '  vec3 underMid  = vec3(0.36, 0.165, 0.068);',
              '  vec3 underLit  = vec3(0.76, 0.44, 0.19);',
              '  vec3 topShade  = vec3(0.38, 0.19, 0.085);',
              '  vec3 topGold   = vec3(0.92, 0.62, 0.32);',
              '  vec3 colUnder = mix(underDark, underMid, smoothstep(0.18, 0.72, cloudD) * (0.55 + 0.45 * billow));',
              '  colUnder = mix(colUnder, underLit, billow * smoothstep(0.45, 0.88, cloudD) * 0.62);',
              '  vec3 colTop = mix(topShade, topGold, smoothstep(0.18, 0.82, cloudD * 0.6 + billow * 0.5));',
              '  vec3 col = mix(colUnder, colTop, fromAbove);',
              '  float lt = floor(uStormTime * 1.1 + uSeed);',
              '  float lf = step(0.92, ch(vec2(lt, uSeed * 3.1))) * pow(1.0 - fract(uStormTime * 1.1 + uSeed), 5.0);',
              '  col += vec3(1.30, 0.74, 0.38) * lf * smoothstep(0.55, 0.88, w2) * 0.70;',
              '  float alpha = clamp(smoothstep(0.20, 0.72, cloudD) * radFade * nearSoft * uOp * uSpaceFade, 0.0, 0.92);',
              '  if (alpha < 0.008) discard;',
              '  gl_FragColor = vec4(col, alpha);',
              '}',
            ].join('\n'),
          });
          const m = new THREE.Mesh(g, mat);
          m.frustumCulled = false;
          m.renderOrder = 2;
          grp.add(m);
        }
        return grp;
      };

      // 1B) GASES DENSOS RASTEIROS DE AREIA NA BASE DO PAREDÃO (sedoso estilo Júpiter + borda orgânica + dissolve ao aproximar!)
      const createBaseRollerShelf = (len, depth, height, seedOff) => {
        const g = new THREE.PlaneGeometry(len, depth, 48, 16);
        g.rotateX(-Math.PI / 2);
        const vp = g.attributes.position;
        for (let i = 0; i < vp.count; i++) {
          const x = vp.getX(i), z = vp.getZ(i);
          const u = x / len + 0.5;
          const v = z / depth + 0.5;
          const arch = Math.sin(v * Math.PI);
          const puffs = fbm2(u * 9.0 + seedOff, v * 4.0, 3);
          const y = arch * height * (0.40 + 0.85 * puffs) - 10.0;
          vp.setXYZ(i, x, y, z);
        }
        g.computeVertexNormals();
        const mat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          fog: false,
          uniforms: {
            uStormTime: this.stormUniforms.uStormTime,
            uSunDirS: this.stormUniforms.uSunDirS,
            uSpaceFade: this.stormUniforms.uSpaceFade,
            uSeed: { value: seedOff },
          },
          vertexShader: [
            'uniform float uStormTime;',
            'uniform float uSeed;',
            'varying vec2 vUv;',
            'varying vec3 vWPos;',
            'varying vec3 vWNorm;',
            'void main() {',
            '  vUv = uv;',
            '  vec3 p = position;',
            '  p.y += sin(uStormTime * 0.75 + uv.x * 12.0 + uSeed) * 5.0 * sin(uv.y * 3.14159);',
            '  vec4 wp = modelMatrix * vec4(p, 1.0);',
            '  vWPos = wp.xyz;',
            '  vWNorm = normalize(mat3(modelMatrix) * normal);',
            '  gl_Position = projectionMatrix * viewMatrix * wp;',
            '}',
          ].join('\n'),
          fragmentShader: [
            'uniform float uStormTime;',
            'uniform vec3 uSunDirS;',
            'uniform float uSpaceFade;',
            'uniform float uSeed;',
            'varying vec2 vUv;',
            'varying vec3 vWPos;',
            'varying vec3 vWNorm;',
            'float rh3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }',
            'float rn3(vec3 p){',
            '  vec3 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f);',
            '  float a=mix(mix(rh3(i),rh3(i+vec3(1,0,0)),u.x),mix(rh3(i+vec3(0,1,0)),rh3(i+vec3(1,1,0)),u.x),u.y);',
            '  float b=mix(mix(rh3(i+vec3(0,0,1)),rh3(i+vec3(1,0,1)),u.x),mix(rh3(i+vec3(0,1,1)),rh3(i+vec3(1,1,1)),u.x),u.y);',
            '  return mix(a,b,u.z);',
            '}',
            'float rf3(vec3 p){ float v=0.0, a=0.54; for(int i=0;i<3;i++){ v+=a*rn3(p); p=p*2.02+vec3(6.1,4.3,8.7); a*=0.48; } return v; }',
            'void main() {',
            '  if (uSpaceFade < 0.01) discard;',
            '  // Gases densos suaves sem ruído granulado (escala larga + domain warp sedoso!)',
            '  vec3 wp = vWPos * 0.0052 + vec3(-uStormTime * 0.14 + uSeed, -uStormTime * 0.18, uStormTime * 0.09);',
            '  float w1 = rf3(wp);',
            '  float w2 = rf3(wp * 1.9 + vec3(sin(w1 * 6.28) * 0.6, cos(w1 * 5.2) * 0.5, sin(w1 * 4.4) * 0.6));',
            '  float gasD = clamp(w1 * 0.50 + w2 * 0.50, 0.0, 1.0);',
            '  float billow = clamp((w2 - w1) * 2.4 + 0.52, 0.0, 1.0);',
            '  float mask = smoothstep(0.0, 0.24, vUv.x) * smoothstep(1.0, 0.76, vUv.x) * smoothstep(0.0, 0.36, vUv.y) * smoothstep(1.0, 0.64, vUv.y);',
            '  float camD = length(vWPos - cameraPosition);',
            '  float nearDissolve = smoothstep(52.0, 195.0, camD);',
            '  float farF = 1.0 - smoothstep(5400.0, 8800.0, camD);',
            '  vec3 col = mix(vec3(0.28, 0.125, 0.048), vec3(0.86, 0.54, 0.25), clamp(gasD * 0.52 + billow * 0.48, 0.0, 1.0));',
            '  float a = clamp(smoothstep(0.22, 0.74, gasD) * mask * nearDissolve * 0.80 * farF * uSpaceFade, 0.0, 0.80);',
            '  if (a < 0.006) discard;',
            '  gl_FragColor = vec4(col, a);',
            '}',
          ].join('\n'),
        });
        const m = new THREE.Mesh(g, mat);
        m.frustumCulled = false;
        m.renderOrder = 3;
        return m;
      };

      // Monta o Paredão Monumental Mad Max (3 frentes curvas + teto cobrindo 100% do céu local + rolos ferventes na base!)
      const frontWallA = createHaboobWallMesh(2150, 560, 295, 0.4, 0.99, true);
      frontWallA.position.set(st.x, 0, st.z + 210);
      frontWallA.rotation.y = st.angle;
      this.stormGroup.add(frontWallA);

      const frontWallB = createHaboobWallMesh(2050, 620, 345, 3.1, 0.95, false);
      frontWallB.position.set(st.x - 110, 12, st.z - 65);
      frontWallB.rotation.y = st.angle + 0.07;
      this.stormGroup.add(frontWallB);

      const backWall = createHaboobWallMesh(2080, 540, -240, 5.7, 0.94, false);
      backWall.position.set(st.x - 220, 4, st.z - 310);
      backWall.rotation.y = st.angle - 0.05;
      this.stormGroup.add(backWall);

      const canopy1 = createStormCanopyDome(1240, 1080, 440, 1.3);
      canopy1.position.set(st.x - 80, 0, st.z - 40);
      canopy1.rotation.y = st.angle;
      this.stormGroup.add(canopy1);

      const rollers1 = createBaseRollerShelf(1950, 290, 96, 2.7);
      rollers1.position.set(st.x + 20, this.getHeight(st.x, st.z + 260) + 4, st.z + 275);
      rollers1.rotation.y = st.angle;
      this.stormGroup.add(rollers1);

      // 1C) TORNADOS DE AREIA VOLUMÉTRICOS DENSOS ESTILO MAD MAX / JÚPITER (fundindo-se no teto sem linha horizontal!)
      this.stormSuctionVortices = [];
      const buildSandTornadoGeo = (botR, midR, topR, h, seed) => {
        const g = new THREE.CylinderGeometry(1.0, 1.0, h, 32, 28, true);
        g.translate(0, h * 0.5, 0);
        const vp = g.attributes.position;
        const uv = g.attributes.uv;
        for (let i = 0; i < vp.count; i++) {
          const vx = vp.getX(i), vy = vp.getY(i), vz = vp.getZ(i);
          const hT = uv.getY(i);
          let r;
          if (hT < 0.16) {
            const tb = 1.0 - (hT / 0.16);
            r = THREE.MathUtils.lerp(botR, midR, hT / 0.16) + tb * tb * botR * 1.65;
          } else if (hT < 0.48) {
            r = THREE.MathUtils.lerp(midR, midR * 1.35, (hT - 0.16) / 0.32);
          } else {
            r = THREE.MathUtils.lerp(midR * 1.35, topR, Math.pow((hT - 0.48) / 0.52, 1.45));
          }
          const ang = Math.atan2(vz, vx);
          const crag = 1.0 + 0.18 * Math.sin(ang * 5.0 + hT * 14.0 + seed) + 0.10 * Math.cos(hT * 22.0 - seed);
          const bendX = Math.sin(hT * 3.6 + seed) * 18.0 * Math.sin(hT * Math.PI);
          const bendZ = Math.cos(hT * 3.0 - seed) * 15.0 * Math.sin(hT * Math.PI);
          vp.setXYZ(i, vx * r * crag + bendX, vy, vz * r * crag + bendZ);
        }
        g.computeVertexNormals();
        return g;
      };

      const makeSandTornadoMat = (isOuterWall) => new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
        uniforms: {
          uStormTime: this.stormUniforms.uStormTime,
          uSpaceFade: this.stormUniforms.uSpaceFade,
          uSunDirS: { value: this.sunDir.clone() },
        },
        vertexShader: [
          'uniform float uStormTime;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'void main() {',
          '  vUv = uv;',
          '  vec3 p = position;',
          '  float h = uv.y;',
          '  float ang = atan(p.z, p.x);',
          '  // Movimento vivo de fumaça densa em espiral (mesma arquitetura fluida dos tornados de Júpiter!)',
          '  float twist1 = sin(ang * 4.0 + h * 16.0 - uStormTime * ' + (isOuterWall ? '3.8' : '2.8') + ');',
          '  float twist2 = cos(ang * 7.0 - h * 22.0 + uStormTime * 2.4);',
          '  float rDisp = (twist1 * 0.088 + twist2 * 0.048) * (0.42 + 0.58 * sin(h * 3.14159));',
          '  p.x *= (1.0 + rDisp);',
          '  p.z *= (1.0 + rDisp);',
          '  float sway = sin(h * 3.14159);',
          '  p.x += sin(h * 3.2 - uStormTime * 0.62) * (10.0 + 18.0 * sway);',
          '  p.z += cos(h * 2.8 - uStormTime * 0.54) * (10.0 + 16.0 * sway);',
          '  vec4 wp = modelMatrix * vec4(p, 1.0);',
          '  vWPos = wp.xyz;',
          '  vWNorm = normalize(mat3(modelMatrix) * normal);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uStormTime;',
          'uniform float uSpaceFade;',
          'uniform vec3 uSunDirS;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'float th(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float tn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(th(i),th(i+vec2(1,0)),u.x),mix(th(i+vec2(0,1)),th(i+vec2(1,1)),u.x),u.y); }',
          'float tfbm(vec2 p){ float v=0.0, a=0.54; for(int i=0;i<3;i++){ v+=a*tn(p); p=p*2.04+vec2(7.3,13.1); a*=0.48; } return v; }',
          'void main() {',
          '  if (uSpaceFade < 0.01) discard;',
          '  // Fumaça densa e aveludada estilo Júpiter em paleta realista de areia/poeira da Terra (ZERO listras de madeira!)',
          '  vec3 relCam = vWPos - cameraPosition;',
          '  float camD = length(relCam);',
          '  float nearDetail = 1.0 - smoothstep(28.0, 260.0, camD);',
          '  float spSpd = ' + (isOuterWall ? '1.95' : '1.35') + ';',
          '  vec2 suv = vec2(vUv.x * 5.0 + vUv.y * 5.5 - uStormTime * spSpd, vUv.y * 7.0 - uStormTime * 0.92);',
          '  float n1 = tfbm(suv);',
          '  float n2 = tfbm(suv * 2.1 + vec2(sin(n1 * 6.28) * 0.65, cos(n1 * 5.4) * 0.55));',
          '  float nFine = nearDetail > 0.01 ? tfbm(suv * 4.4 + vec2(n2 * 2.2 - uStormTime * 0.85, -n1 * 1.8 - uStormTime * 0.5)) : 0.5;',
          '  float smokeD = clamp(n1 * 0.46 + n2 * 0.36 + mix(0.09, nFine * 0.24, nearDetail), 0.0, 1.0);',
          '  float billow = clamp((n2 - n1) * 2.4 + 0.54, 0.0, 1.0);',
          '  float microBevel = clamp((nFine - n2) * 2.0 * nearDetail + 0.5, 0.0, 1.0);',
          '  vec3 nW = normalize(vWNorm);',
          '  if (!gl_FrontFacing) nW = -nW;',
          '  vec3 vD = -relCam / max(0.001, camD);',
          '  float ndv = clamp(abs(dot(nW, vD)), 0.0, 1.0);',
          '  float rimMask = pow(1.0 - ndv, 1.85);',
          '  float sunSide = clamp(dot(nW, normalize(uSunDirS)) * 0.56 + 0.44, 0.0, 1.0);',
          '  float topDark = smoothstep(0.45, 0.95, vUv.y);',
          '  // Paleta de fumaça densa de poeira alaranjada escura (terracota queimada profunda, laranja escuro denso e borda quente ao sol!)',
          '  vec3 smokeCore = vec3(0.18, 0.052, 0.012);',
          '  vec3 smokeMid  = vec3(0.46, 0.155, 0.028);',
          '  vec3 smokeLit  = vec3(0.76, 0.295, 0.055);',
          '  vec3 smokeSun  = vec3(0.98, 0.50, 0.13);',
          '  vec3 col = mix(smokeCore, smokeMid, smoothstep(0.12, 0.68, smokeD) * (0.58 + 0.42 * billow));',
          '  col = mix(col, smokeLit, smoothstep(0.44, 0.88, smokeD * 0.55 + sunSide * 0.45) * (0.52 + 0.34 * microBevel));',
          '  col += smokeSun * sunSide * (0.14 + 0.42 * smokeD) * (0.25 + 0.85 * rimMask) * (1.0 - topDark * 0.40) * 0.46;',
          '  col *= mix(1.0, 0.80 + 0.34 * microBevel, nearDetail * 0.55);',
          '  float env = smoothstep(0.0, 0.09, vUv.y) * smoothstep(1.0, 0.78, vUv.y);',
          '  float nearFade = smoothstep(20.0, 76.0, camD);',
          '  float farF = 1.0 - smoothstep(6400.0, 10200.0, camD);',
          isOuterWall
            ? '  float a = clamp(pow(ndv, 0.42) * smoothstep(0.12, 0.58, smokeD) * env * nearFade * 0.90 * farF * uSpaceFade, 0.0, 0.92);'
            : '  float a = clamp(smoothstep(0.03, 0.22, ndv) * (0.64 + 0.36 * smoothstep(0.08, 0.56, smokeD)) * env * nearFade * 0.98 * farF * uSpaceFade, 0.0, 0.98);',
          '  if (a < 0.008) discard;',
          '  gl_FragColor = vec4(col, a);',
          '}',
        ].join('\n'),
      });

      const sandCoreMat = makeSandTornadoMat(false);
      const sandOuterMat = makeSandTornadoMat(true);
      const coreGeo = buildSandTornadoGeo(22, 34, 145, 445, 1.7);
      const outerGeo = buildSandTornadoGeo(38, 60, 210, 440, 4.9);

      // SAIA DE SUCÇÃO CONFORMADA AO RELEVO REAL DAS DUNAS (puxa areia acompanhando exatamente a proporção e o terreno do deserto!)
      const buildTerrainSuctionSkirtGeo = (cx, cz, innerR, outerR, liftH) => {
        const g = new THREE.CylinderGeometry(innerR, outerR, liftH, 36, 12, true);
        const vp = g.attributes.position;
        const uv = g.attributes.uv;
        for (let i = 0; i < vp.count; i++) {
          const t = uv.getY(i);
          const vx = vp.getX(i), vz = vp.getZ(i);
          const ang = Math.atan2(vz, vx);
          const curR = THREE.MathUtils.lerp(outerR, innerR, Math.pow(t, 0.72));
          const wx = cx + Math.cos(ang) * curR;
          const wz = cz + Math.sin(ang) * curR;
          const trueGy = this.getHeight(wx, wz);
          const lift = Math.pow(t, 2.2) * liftH + (1.0 - t) * 1.8;
          vp.setXYZ(i, wx, trueGy + lift, wz);
        }
        g.computeVertexNormals();
        return g;
      };
      const suctionSkirtMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
        uniforms: {
          uStormTime: this.stormUniforms.uStormTime,
          uSpaceFade: this.stormUniforms.uSpaceFade,
          uSunDirS: this.stormUniforms.uSunDirS,
        },
        vertexShader: [
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'void main() {',
          '  vUv = uv;',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  vWPos = wp.xyz;',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uStormTime;',
          'uniform float uSpaceFade;',
          'uniform vec3 uSunDirS;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'float sH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float sN(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(sH(i),sH(i+vec2(1,0)),u.x),mix(sH(i+vec2(0,1)),sH(i+vec2(1,1)),u.x),u.y); }',
          'float sF(vec2 p){ float v=0.0, a=0.52; for(int i=0;i<3;i++){ v+=a*sN(p); p=p*2.03+vec2(5.1,8.7); a*=0.48; } return v; }',
          'void main() {',
          '  if (uSpaceFade < 0.01) discard;',
          '  // Espirais sedosas de areia arrancadas rente às dunas reais e puxadas pro funil do tornado!',
          '  float angU = vUv.x * 8.0 + vUv.y * 4.5 - uStormTime * 0.85;',
          '  float pullV = vUv.y * 3.8 - uStormTime * 1.85;',
          '  float w1 = sF(vec2(angU, pullV));',
          '  float w2 = sF(vec2(angU * 1.8 + sin(w1 * 6.28) * 0.55, pullV * 1.5 - uStormTime * 0.65));',
          '  float gasD = clamp(w1 * 0.52 + w2 * 0.48, 0.0, 1.0);',
          '  float billow = clamp((w2 - w1) * 2.2 + 0.54, 0.0, 1.0);',
          '  float radialEnv = smoothstep(0.0, 0.34, vUv.y) * smoothstep(1.0, 0.62, vUv.y);',
          '  float camD = length(vWPos - cameraPosition);',
          '  float nearF = smoothstep(28.0, 95.0, camD);',
          '  float farF = 1.0 - smoothstep(4600.0, 7800.0, camD);',
          '  vec3 col = mix(vec3(0.46, 0.22, 0.085), vec3(0.94, 0.62, 0.30), clamp(gasD * 0.48 + billow * 0.52, 0.0, 1.0));',
          '  float a = clamp(smoothstep(0.24, 0.74, gasD) * radialEnv * 0.62 * nearF * farF * uSpaceFade, 0.0, 0.64);',
          '  if (a < 0.006) discard;',
          '  gl_FragColor = vec4(col, a);',
          '}',
        ].join('\n'),
      });

      const spawnDesertTornado = (vx, vz, sc, spinDir) => {
        const gy = this.getHeight(vx, vz);
        const grp = new THREE.Group();
        grp.position.set(vx, gy - 8, vz);
        grp.scale.set(sc, sc * 1.08, sc);
        const mCore = new THREE.Mesh(coreGeo, sandCoreMat);
        const mOuter = new THREE.Mesh(outerGeo, sandOuterMat);
        mCore.frustumCulled = false; mOuter.frustumCulled = false;
        mCore.renderOrder = 2; mOuter.renderOrder = 3;
        grp.add(mCore);
        grp.add(mOuter);
        this.stormGroup.add(grp);

        // Saia de sucção conformada ao relevo real do terreno ao redor do tornado (não flutua nem corta dunas!)
        const skirtGeo = buildTerrainSuctionSkirtGeo(vx, vz, 24 * sc, 165 * sc, 64 * sc);
        const mSkirt = new THREE.Mesh(skirtGeo, suctionSkirtMat);
        mSkirt.frustumCulled = false;
        mSkirt.renderOrder = 2;
        this.stormGroup.add(mSkirt);

        this.stormSuctionVortices.push({ mesh: grp, x: vx, z: vz, gy, sc, spin: spinDir * (0.40 + Math.random() * 0.20), spinDir });
      };

      // (Cortinas esticadas createGroundSuctionSheet REMOVIDAS -> zero paredes finas esticadas que o player atravessa sem efeito!)

      // A) 8 Tornados de Areia Volumosos integrados ao paredão da Tempestade 1 (-780, -680)
      const caV = Math.cos(st.angle), saV = Math.sin(st.angle);
      for (let i = 0; i < 8; i++) {
        const along = -st.halfLen * 0.78 + (i / 7) * st.halfLen * 1.56;
        const across = 95 + Math.sin(i * 2.1) * 80;
        const vx = st.x + along * caV - across * saV;
        const vz = st.z + along * saV + across * caV;
        spawnDesertTornado(vx, vz, 0.85 + (i % 3) * 0.24, i % 2 === 0 ? 1 : -1);
      }

      // B) SEGUNDA REGIÃO DE TEMPESTADE + PAREDÃO MAD MAX + TETO + ROLOS + 5 TORNADOS VOLUMOSOS em Sudoeste (-2450, +1850)
      const st2 = this.stormOrigin2 || { x: -2450, z: 1850, angle: 0.62 };
      const wall2 = createHaboobWallMesh(1850, 520, 250, 2.4, 0.98, true);
      wall2.position.set(st2.x, 0, st2.z);
      wall2.rotation.y = st2.angle;
      this.stormGroup.add(wall2);
      const canopy2 = createStormCanopyDome(1080, 960, 410, 4.7);
      canopy2.position.set(st2.x, 0, st2.z - 40);
      canopy2.rotation.y = st2.angle;
      this.stormGroup.add(canopy2);
      const rollers2 = createBaseRollerShelf(1680, 260, 88, 6.2);
      rollers2.position.set(st2.x, this.getHeight(st2.x, st2.z + 180) + 4, st2.z + 180);
      rollers2.rotation.y = st2.angle;
      this.stormGroup.add(rollers2);
      const ca2 = Math.cos(st2.angle), sa2 = Math.sin(st2.angle);
      for (let i = 0; i < 5; i++) {
        const along = -520 + (i / 4) * 1040;
        const across = 75 + Math.cos(i * 1.9) * 65;
        const vx = st2.x + along * ca2 - across * sa2;
        const vz = st2.z + along * sa2 + across * ca2;
        spawnDesertTornado(vx, vz, 1.05 + (i % 3) * 0.28, i % 2 === 0 ? -1 : 1);
      }

      // 2) Textura suave para partículas da ventania interna (ZERO sprites PNG planos no céu -> 100% nuvens volumétricas GLSL!)
      const sc = document.createElement('canvas');
      sc.width = 128; sc.height = 128;
      const sctx = sc.getContext('2d');
      const sg = sctx.createRadialGradient(64, 64, 4, 64, 64, 60);
      sg.addColorStop(0.0, 'rgba(210, 140, 76, 0.65)');
      sg.addColorStop(0.5, 'rgba(138, 76, 34, 0.35)');
      sg.addColorStop(1.0, 'rgba(62, 34, 14, 0.0)');
      sctx.fillStyle = sg;
      sctx.fillRect(0, 0, 128, 128);
      const stormPuffTex = new THREE.CanvasTexture(sc);
      if ('encoding' in stormPuffTex && THREE.sRGBEncoding) stormPuffTex.encoding = THREE.sRGBEncoding;

      const rng = seededRand(909771);
      this.stormCloudSprites = []; // Substituído 100% por cúpula + paredões + rolos volumétricos GLSL estilo Mad Max!

      // 3) Ventania Forte em Espiral dentro da tempestade e tornados (1600 partículas volumétricas de areia!)
      const nWind = 1600;
      const wPos = new Float32Array(nWind * 3);
      for (let i = 0; i < nWind; i++) {
        wPos[i * 3]     = (rng() - 0.5) * 64;
        wPos[i * 3 + 1] = rng() * 30;
        wPos[i * 3 + 2] = (rng() - 0.5) * 64;
      }
      const wGeo = new THREE.BufferGeometry();
      wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
      this.stormWindMat = new THREE.PointsMaterial({
        size: 1.35,
        map: stormPuffTex,
        color: 0xdca058,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        fog: false,
      });
      this.stormWindPoints = new THREE.Points(wGeo, this.stormWindMat);
      this.stormWindPoints.frustumCulled = false;
      this.stormGroup.add(this.stormWindPoints);

      // (Fios brancos tipo teia removidos — substituídos pelos rolos volumétricos densos de areia na base!)
      this.stormSuctionStreams = null;
      this.stormSuctionData = null;
    }

    // Verifica se o raio da câmera até o Sol atravessa o paredão ou teto da tempestade (mesmo visto de longe!) -> BLOQUEIA A LUZ DO SOL!
    rayOccludesSun(camPos, sunDir) {
      if (!camPos || !sunDir) return 0;
      const storms = [this.stormOrigin, this.stormOrigin2];
      let maxOcc = 0;
      for (let s = 0; s < storms.length; s++) {
        const st = storms[s];
        if (!st) continue;
        const ca = Math.cos(-st.angle), sa = Math.sin(-st.angle);
        const hLen = (st.halfLen || 720) * 1.48;
        const hWid = (st.halfWid || 280) * 2.15;
        const hRoof = 610.0;
        for (let step = 1; step <= 14; step++) {
          const dist = step * 310.0;
          const px = camPos.x + sunDir.x * dist;
          const py = camPos.y + sunDir.y * dist;
          const pz = camPos.z + sunDir.z * dist;
          if (py > hRoof + 90.0) break;
          const dx = px - st.x;
          const dz = pz - st.z;
          const lx = dx * ca - dz * sa;
          const lz = dx * sa + dz * ca;
          const rNorm = Math.hypot(lx / hLen, lz / hWid);
          if (rNorm < 1.15 && py > -60.0) {
            const hMask = 1.0 - THREE.MathUtils.smoothstep(py, hRoof * 0.68, hRoof * 1.08);
            const rMask = 1.0 - THREE.MathUtils.smoothstep(rNorm, 0.58, 1.12);
            maxOcc = Math.max(maxOcc, hMask * rMask);
            if (maxOcc >= 0.98) return 1.0;
          }
        }
      }
      return maxOcc;
    }

    // Avalia intensidade da tempestade de areia [0..1] em qualquer coordenada (x, z, y) nas 2 regiões de tempestade!
    sampleSandstormIntensity(x, z, y) {
      const evalOne = (st) => {
        if (!st) return 0;
        const dx = x - st.x;
        const dz = z - st.z;
        const ca = Math.cos(-st.angle), sa = Math.sin(-st.angle);
        const lx = dx * ca - dz * sa;
        const lz = dx * sa + dz * ca;
        const eX = Math.abs(lx) / st.halfLen;
        const eZ = Math.abs(lz) / st.halfWid;
        const radial = Math.hypot(eX, eZ);
        const horizMask = 1.0 - THREE.MathUtils.smoothstep(radial, 0.58, 1.15);
        if (horizMask <= 0.001) return 0;
        const altMask = y !== undefined ? (1.0 - THREE.MathUtils.smoothstep(y, st.roofH * 0.65, st.roofH * 1.15)) : 1.0;
        return horizMask * altMask;
      };
      return Math.max(evalOne(this.stormOrigin), evalOne(this.stormOrigin2));
    }

    // Campo físico real dos tornados e paredões de areia: calcula proximidade do funil, sucção, vórtice tangencial e corrente ascendente!
    sampleTornadoField(x, y, z, elapsed) {
      const stormIn = this.sampleSandstormIntensity(x, z, y);
      let tornadoIn = 0;
      let windX = 0, windY = 0, windZ = 0;
      let nearestDist = 9999;
      let spinDir = 1;
      const t = elapsed || 0;

      if (this.stormSuctionVortices && this.stormSuctionVortices.length) {
        for (let i = 0; i < this.stormSuctionVortices.length; i++) {
          const v = this.stormSuctionVortices[i];
          const dx = x - v.x;
          const dz = z - v.z;
          const r = Math.hypot(dx, dz);
          const sc = v.sc || 1.0;
          const maxH = 470 * sc;
          const relY = y - v.gy;
          if (relY < -40 || relY > maxH) continue;
          const outerR = 175 * sc;
          if (r >= outerR) continue;
          const hMask = 1.0 - THREE.MathUtils.smoothstep(relY, maxH * 0.72, maxH);
          const coreR = 46 * sc;
          const prox = (1.0 - THREE.MathUtils.smoothstep(r, coreR * 0.45, outerR)) * hMask;
          if (prox > tornadoIn) {
            tornadoIn = prox;
            nearestDist = r;
            spinDir = v.spinDir || (v.spin >= 0 ? 1 : -1);
          }
          if (prox > 0.01) {
            const invR = 1.0 / Math.max(1.5, r);
            const nx = dx * invR;
            const nz = dz * invR;
            const sDir = v.spinDir || (v.spin >= 0 ? 1 : -1);
            // Tangencial giratória + sucção radial moderada para o olho + corrente ascendente no núcleo!
            const tangStr = prox * (14.0 + 16.0 * prox) * (0.85 + 0.25 * Math.sin(t * 4.5 + i));
            const pullStr = prox * (r > coreR * 0.65 ? 9.5 : -4.5);
            const liftStr = prox * prox * 12.0;
            windX += (-nz * sDir) * tangStr - nx * pullStr;
            windZ += ( nx * sDir) * tangStr - nz * pullStr;
            windY += liftStr;
          }
        }
      }

      if (stormIn > 0.02) {
        const gust = 0.8 + 0.35 * Math.sin(t * 2.7) + 0.20 * Math.cos(t * 6.1);
        windX += stormIn * 6.5 * gust;
        windZ += stormIn * 3.8 * gust;
      }

      return { stormIn, tornadoIn, windX, windY, windZ, nearestDist, spinDir };
    }

    setSpaceFade(spaceBlend) {
      const vis = 1.0 - THREE.MathUtils.smoothstep(spaceBlend, 0.20, 0.56);
      if (this.stormUniforms) this.stormUniforms.uSpaceFade.value = vis;
      // Alinhado com surfaceVisible (spB < 0.56) -> ZERO deserto renderizando junto com o espaço!
      this.group.visible = spaceBlend < 0.56;
    }

    setTrueGroundFn(fn) {
      this.trueGroundFn = typeof fn === 'function' ? fn : null;
    }

    getTrueGroundY(x, z) {
      return this.trueGroundFn ? this.trueGroundFn(x, z) : this.getHeight(x, z);
    }

    getPlatformHeight(x, z, currentY) {
      let best = -1e9;
      for (let i = 0; i < this.mesaPlatforms.length; i++) {
        const p = this.mesaPlatforms[i];
        if (p.destroyed) continue;
        const dx = x - p.x, dz = z - p.z;
        if (dx * dx + dz * dz <= p.r * p.r) {
          if (currentY === undefined || currentY >= p.topY - 1.35) {
            if (p.topY > best) best = p.topY;
          }
        }
      }
      // Permite pisar e andar em cima dos grandes destroços de rochas caídos no chão!
      if (this.fallingChunks && this.fallingChunks.length) {
        for (let i = 0; i < this.fallingChunks.length; i++) {
          const ch = this.fallingChunks[i];
          if (!ch.settled || ch.radius < 0.72) continue;
          const cp = ch.mesh.position;
          const dx = x - cp.x, dz = z - cp.z;
          const r = ch.footR || ch.radius;
          if (dx * dx + dz * dz <= r * r) {
            const topY = cp.y + ch.radius * 0.78;
            if (currentY === undefined || currentY >= topY - 1.0) {
              if (topY > best) best = topY;
            }
          }
        }
      }
      return best;
    }

    getRockRadiusAtY(c, y) {
      const baseY = c.baseY !== undefined ? c.baseY : -100;
      const hSpan = Math.max(0.5, c.topY - baseY);
      const hFrac = THREE.MathUtils.clamp((y - baseY) / hSpan, 0, 1);
      return (c.rBase !== undefined && c.rTop !== undefined)
        ? THREE.MathUtils.lerp(c.rBase, c.rTop, hFrac)
        : c.r;
    }

    // Verifica se um ponto está dentro (ou próximo) de algum túnel já perfurado (permite passar dentro e evita túnel duplicado!)
    isInsideExistingTunnel(pos, extraPad) {
      if (!this.destructUniforms) return false;
      const pad = extraPad || 0;
      const tA = this.destructUniforms.uTunnelsA.value;
      const tB = this.destructUniforms.uTunnelsB.value;
      for (let i = 0; i < tA.length; i++) {
        const r = tA[i].w;
        if (r < 0.25) continue;
        const ax = tA[i].x, ay = tA[i].y, az = tA[i].z;
        const bx = tB[i].x - ax, by = tB[i].y - ay, bz = tB[i].z - az;
        const ab2 = bx * bx + by * by + bz * bz;
        if (ab2 < 0.01) continue;
        const proj = THREE.MathUtils.clamp(((pos.x - ax) * bx + (pos.y - ay) * by + (pos.z - az) * bz) / ab2, 0, 1);
        const dx = pos.x - (ax + bx * proj);
        const dy = pos.y - (ay + by * proj);
        const dz = pos.z - (az + bz * proj);
        const eff = r * 1.05 + pad;
        if (dx * dx + dy * dy + dz * dz < eff * eff) return true;
      }
      return false;
    }

    // Raycast 100% EXATO na malha visual real de UMA rocha (suporta InstancedMesh e Mesh individual!)
    intersectRockExactMesh(rock, worldOrigin, worldDir, minDist, maxDist, ignoreTunnels) {
      if (!rock || rock.destroyed) return [];
      let geo = null;
      if (rock.inst && rock.instIdx !== undefined) {
        const inst = rock.inst;
        inst.getMatrixAt(rock.instIdx, this._rayMat);
        if (inst.matrixWorld && !inst.matrixWorld.equals(new THREE.Matrix4())) {
          this._rayMat.premultiply(inst.matrixWorld);
        }
        geo = inst.geometry;
      } else if (rock.mesh && rock.mesh.visible) {
        rock.mesh.updateMatrixWorld(true);
        this._rayMat.copy(rock.mesh.matrixWorld);
        geo = rock.mesh.geometry;
      } else {
        return [];
      }
      this._rayProxyMesh.geometry = geo;
      this._rayProxyMesh.matrixWorld.copy(this._rayMat);
      this.rockRaycaster.ray.origin.copy(worldOrigin);
      this.rockRaycaster.ray.direction.copy(worldDir);
      this.rockRaycaster.near = minDist;
      this.rockRaycaster.far = maxDist;
      const raw = [];
      this._rayProxyMesh.raycast(this.rockRaycaster, raw);
      if (!raw.length) return [];
      this._rayNormMat.getNormalMatrix(this._rayMat);
      const out = [];
      for (let i = 0; i < raw.length; i++) {
        const h = raw[i];
        if (ignoreTunnels && this.isInsideExistingTunnel(h.point, 0.14)) continue;
        const wn = h.face ? h.face.normal.clone().applyMatrix3(this._rayNormMat).normalize() : worldDir.clone().negate();
        out.push({ dist: h.distance, point: h.point.clone(), normal: wn, rock });
      }
      out.sort((a, b) => a.dist - b.dist);
      return out;
    }

    // Winding-Number 3D EXATO: true SE E SOMENTE SE `pos` está literalmente dentro da malha visual sólida da rocha!
    isPointInsideRockMesh(rock, pos) {
      if (!rock || rock.destroyed || rock.isCactus || (!rock.inst && !rock.mesh)) return false;
      if (pos.y < rock.baseY - 0.35 || pos.y > rock.topY + 0.35) return false;
      const br = rock.boundR || Math.max(rock.rBase || 0, rock.r || 0) * 1.35;
      const dx = pos.x - rock.x, dz = pos.z - rock.z;
      if (dx * dx + dz * dz > br * br) return false;
      const hits = this.intersectRockExactMesh(rock, pos, this._rayAxisX, 0.002, br * 2.5 + 40, false);
      if (!hits.length) return false;
      let winding = 0;
      let lastDist = -1;
      for (let i = 0; i < hits.length; i++) {
        const h = hits[i];
        if (Math.abs(h.dist - lastDist) < 0.015) continue;
        lastDist = h.dist;
        winding += (h.normal.dot(this._rayAxisX) > 0 ? 1 : -1);
      }
      return winding > 0;
    }

    // Coleta candidatos de rochas cujo envelope amplo (boundR) contém (x,z)
    getRockCandidatesAt(x, z, extraR) {
      const pad = extraR || 1.2;
      const out = [];
      const seen = new Set();
      const test = (c) => {
        if (!c || c.destroyed || seen.has(c)) return;
        const rr = (c.boundR || Math.max(c.rBase || 0, c.r || 0) * 1.25) + pad;
        const dx = x - c.x, dz = z - c.z;
        if (dx * dx + dz * dz <= rr * rr) {
          seen.add(c);
          out.push(c);
        }
      };
      for (let i = 0; i < this.megaColliders.length; i++) test(this.megaColliders[i]);
      const cell = 32;
      const gx = Math.floor(x / cell);
      const gz = Math.floor(z / cell);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oz = -1; oz <= 1; oz++) {
          const arr = this.colliderGrid.get((gx + ox) + ',' + (gz + oz));
          if (!arr) continue;
          for (let i = 0; i < arr.length; i++) test(arr[i]);
        }
      }
      return out;
    }

    resolveRockCollision(pos, allowSupersonicBreach) {
      if (allowSupersonicBreach) return;
      if (pos.y > (this.maxRockTopY || 480) + 3.0) return;
      if (this.isInsideExistingTunnel(pos, 0.25)) return;
      const cands = this.getRockCandidatesAt(pos.x, pos.z, 1.35);
      if (!cands.length) return;
      const probe = new THREE.Vector3();
      const center = new THREE.Vector3();
      const outDir = new THREE.Vector3();
      for (let i = 0; i < cands.length; i++) {
        const c = cands[i];
        if (c.destroyed) continue;
        if (pos.y > c.topY - 0.10 || pos.y + 1.85 < c.baseY - 0.5) continue;
        // Cactos usam cilindro fino exato
        if (c.isCactus || (!c.inst && !c.mesh)) {
          const effR = this.getRockRadiusAtY(c, pos.y + 0.85);
          const dx = pos.x - c.x, dz = pos.z - c.z;
          const d2 = dx * dx + dz * dz;
          const minR = effR + 0.52;
          if (d2 < minR * minR && d2 > 1e-6) {
            const d = Math.sqrt(d2);
            pos.x += (dx / d) * (minR - d);
            pos.z += (dz / d) * (minR - d);
          }
          continue;
        }
        // Alturas reais dentro da rocha (joelho/pernas e tronco -> corrige boulders baixos onde y+0.95 passava por cima!)
        const minTestY = c.baseY + 0.12;
        const maxTestY = Math.max(minTestY + 0.05, c.topY - 0.08);
        const yLo = THREE.MathUtils.clamp(pos.y + 0.34, minTestY, maxTestY);
        const yHi = THREE.MathUtils.clamp(pos.y + 1.15, minTestY, maxTestY);

        if (c.kind === 'arch') {
          probe.set(pos.x, yHi, pos.z);
          if (!this.isPointInsideRockMesh(c, probe)) {
            probe.set(pos.x, yLo, pos.z);
            if (!this.isPointInsideRockMesh(c, probe)) continue;
          }
          let bestH = null;
          const dirs = [
            new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0),
            new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1),
          ];
          for (let d = 0; d < 4; d++) {
            const hs = this.intersectRockExactMesh(c, probe, dirs[d], 0.01, 28, true);
            if (hs.length && (!bestH || hs[0].dist < bestH.dist)) bestH = { dist: hs[0].dist, dir: dirs[d] };
          }
          if (bestH) {
            pos.x += bestH.dir.x * (bestH.dist + 0.52);
            pos.z += bestH.dir.z * (bestH.dist + 0.52);
          }
          continue;
        }
        const dx = pos.x - c.x, dz = pos.z - c.z;
        const dXZ = Math.hypot(dx, dz);
        if (dXZ < 1e-4) {
          outDir.set(1, 0, 0);
        } else {
          outDir.set(dx / dXZ, 0, dz / dXZ);
        }
        const maxRay = (c.boundR || c.r * 1.45) + 4.0;
        let exactWallR = 0;
        const sampleWallAtY = (testY) => {
          center.set(c.x, testY, c.z);
          const hs = this.intersectRockExactMesh(c, center, outDir, 0.02, maxRay, false);
          for (let k = 0; k < hs.length; k++) {
            if (hs[k].normal.dot(outDir) > 0 && hs[k].dist > exactWallR) exactWallR = hs[k].dist;
          }
        };
        sampleWallAtY(yLo);
        if (Math.abs(yHi - yLo) > 0.22) sampleWallAtY(yHi);

        // Fallback seguro se o centro estiver fora da casca (boulders muito achatados ou formas inclinadas)
        if (exactWallR <= 0.18) {
          const effR = this.getRockRadiusAtY(c, yLo);
          if (dXZ < effR + 0.52) {
            probe.set(pos.x, yLo, pos.z);
            if (this.isPointInsideRockMesh(c, probe) || dXZ < effR * 0.86 + 0.45) {
              exactWallR = Math.max(exactWallR, effR * 0.90);
            }
          }
        }
        if (exactWallR > 0.18 && dXZ < exactWallR + 0.52) {
          const push = (exactWallR + 0.52) - dXZ;
          pos.x += outDir.x * push;
          pos.z += outDir.z * push;
        }
      }

      // Colisão física real com os DESTROÇOS DE ROCHAS caídos (o jogador colide e pode escalar/empurrar em volta deles!)
      if (this.fallingChunks && this.fallingChunks.length) {
        for (let i = 0; i < this.fallingChunks.length; i++) {
          const ch = this.fallingChunks[i];
          if (ch.radius < 0.42) continue;
          const cp = ch.mesh.position;
          const topY = cp.y + ch.radius * 0.76;
          if (pos.y > topY - 0.18 || pos.y + 1.8 < cp.y - ch.radius * 0.9) continue;
          const dx = pos.x - cp.x, dz = pos.z - cp.z;
          const d2 = dx * dx + dz * dz;
          const minR = (ch.footR || ch.radius) * 0.92 + 0.45;
          if (d2 < minR * minR && d2 > 1e-6) {
            const d = Math.sqrt(d2);
            const push = minR - d;
            pos.x += (dx / d) * push;
            pos.z += (dz / d) * push;
          }
        }
      }
    }

    // =========================================================================
    // MOTOR AAA DE DESTRUIÇÃO & DERRETIMENTO DE ROCHAS (v57)
    // - Raycast e Winding-Number 100% EXATOS na malha visual real (ZERO colisão invisível!)
    // - Túneis CSG DoubleSide sem tubo flutuante + limpeza total ao explodir a rocha!
    // - Rastro contínuo de derretimento do laser com magma escorrendo para baixo!
    // - Destroços em 3 escalas + nuvens densas de poeira arenosa + física 100% aterrada!
    // =========================================================================
    findContainingRock(pos) {
      const cands = this.getRockCandidatesAt(pos.x, pos.z, 0.45);
      for (let i = 0; i < cands.length; i++) {
        const c = cands[i];
        if (c.destroyed || c.isCactus || (!c.inst && !c.mesh)) continue;
        if (this.isPointInsideRockMesh(c, pos)) return c;
      }
      return null;
    }

    // Two-Stage Exact Mesh Raycast contra rochas vivas (usa colliderGrid O(1) para raios curtos de voo supersônico!)
    raycastRocks(origin, dir, minDist, maxDist) {
      let bestHit = null;
      let bestT = maxDist;
      const candidates = [];

      const testSphere = (c) => {
        if (!c || c.destroyed || c.isCactus || (!c.inst && !c.mesh)) return;
        const midY = 0.5 * (c.baseY + c.topY);
        const halfH = Math.max(1.5, 0.5 * (c.topY - c.baseY) + 1.0);
        const bRad = Math.hypot(c.boundR || Math.max(c.rBase || 0, c.r || 0) * 1.35, halfH);
        const ocx = origin.x - c.x;
        const ocy = origin.y - midY;
        const ocz = origin.z - c.z;
        const bDot = ocx * dir.x + ocy * dir.y + ocz * dir.z;
        const cVal = ocx * ocx + ocy * ocy + ocz * ocz - bRad * bRad;
        if (cVal > 0 && bDot > 0) return;
        const disc = bDot * bDot - cVal;
        if (disc < 0) return;
        const tNear = Math.max(minDist, -bDot - Math.sqrt(disc));
        if (tNear >= bestT) return;
        candidates.push({ c, tNear });
      };

      // Estágio 1: Para segmentos curtos (voo supersônico maxDist <= 95m), consulta apenas o grid espacial 32x32m + megaColliders!
      if (maxDist <= 95.0 && this.colliderGrid) {
        const seen = this._raySeenSet;
        seen.clear();
        for (let i = 0; i < this.megaColliders.length; i++) {
          const mc = this.megaColliders[i];
          seen.add(mc);
          testSphere(mc);
        }
        const ex = origin.x + dir.x * maxDist;
        const ez = origin.z + dir.z * maxDist;
        const cell = 32;
        const gx0 = Math.floor(Math.min(origin.x, ex) / cell) - 1;
        const gx1 = Math.floor(Math.max(origin.x, ex) / cell) + 1;
        const gz0 = Math.floor(Math.min(origin.z, ez) / cell) - 1;
        const gz1 = Math.floor(Math.max(origin.z, ez) / cell) + 1;
        for (let gx = gx0; gx <= gx1; gx++) {
          for (let gz = gz0; gz <= gz1; gz++) {
            const arr = this.colliderGrid.get(gx + ',' + gz);
            if (!arr) continue;
            for (let k = 0; k < arr.length; k++) {
              const rc = arr[k];
              if (!seen.has(rc)) {
                seen.add(rc);
                testSphere(rc);
              }
            }
          }
        }
      } else {
        for (let i = 0; i < this.rockColliders.length; i++) {
          testSphere(this.rockColliders[i]);
        }
      }
      if (!candidates.length) return null;
      candidates.sort((a, b) => a.tNear - b.tNear);

      // Estágio 2: Interseção 100% EXATA na malha 3D real (ignora buracos CSG já perfurados!)
      for (let i = 0; i < candidates.length; i++) {
        if (candidates[i].tNear >= bestT) break;
        const hits = this.intersectRockExactMesh(candidates[i].c, origin, dir, minDist, bestT, true);
        if (hits.length && hits[0].dist < bestT) {
          bestT = hits[0].dist;
          bestHit = hits[0];
        }
      }

      // Estágio 3: Também testa DESTROÇOS caídos/caindo (fallingChunks) para que o laser possa esquentar e QUEBRAR os destroços!
      if (this.fallingChunks && this.fallingChunks.length) {
        for (let i = 0; i < this.fallingChunks.length; i++) {
          const ch = this.fallingChunks[i];
          if (ch.radius < 0.28) continue;
          const cp = ch.mesh.position;
          const r = Math.max(ch.footR || ch.radius, ch.radius) * 1.05;
          const ocx = origin.x - cp.x, ocy = origin.y - cp.y, ocz = origin.z - cp.z;
          const bDot = ocx * dir.x + ocy * dir.y + ocz * dir.z;
          const cVal = ocx * ocx + ocy * ocy + ocz * ocz - r * r;
          if (cVal > 0 && bDot > 0) continue;
          const disc = bDot * bDot - cVal;
          if (disc < 0) continue;
          const tHit = Math.max(minDist, -bDot - Math.sqrt(disc));
          if (tHit >= minDist && tHit < bestT) {
            bestT = tHit;
            const pt = new THREE.Vector3(origin.x + dir.x * tHit, origin.y + dir.y * tHit, origin.z + dir.z * tHit);
            const norm = pt.clone().sub(cp).normalize();
            bestHit = { dist: tHit, point: pt, normal: norm, rock: null, chunk: ch };
          }
        }
      }
      return bestHit;
    }

    // Constrói as PAREDES INTERNAS CIRCULARES REAIS de um túnel dentro da rocha (alinhadas exatamente às faces de entrada/saída via raycast na malha -> ZERO tubo flutuando para fora!)
    buildTunnelLinerMesh(rock, rawEntry, rawExit, radius, heat, isOpenEnd) {
      if (!this.tunnelWallMat || !rock || !rawEntry || !rawExit) return null;
      const axis = new THREE.Vector3().subVectors(rawExit, rawEntry);
      const totalLen = axis.length();
      if (totalLen < 0.45) return null;
      const dir = axis.clone().divideScalar(totalLen);
      const refUp = Math.abs(dir.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const uAx = new THREE.Vector3().crossVectors(refUp, dir).normalize();
      const vAx = new THREE.Vector3().crossVectors(dir, uAx).normalize();

      const rSegs = 28;
      const aSegs = Math.max(8, Math.min(18, Math.round(totalLen * 0.65) + 6));
      const padBack = 4.5;
      const colStart = new Float32Array(rSegs + 1);
      const colEnd = new Float32Array(rSegs + 1);
      const colValid = new Uint8Array(rSegs + 1);
      const rayOrig = new THREE.Vector3();

      // Para cada ângulo da circunferência, encontra o ponto EXATO da casca inclinada de entrada e saída da rocha!
      // Se um raio angular estiver FORA da malha real da rocha (ex: laser de raspão na quina), marca colValid=0 -> ZERO tubo esticado pra fora!
      let validCount = 0;
      for (let j = 0; j < rSegs; j++) {
        const th = (j / rSegs) * Math.PI * 2;
        const cT = Math.cos(th), sT = Math.sin(th);
        const probeR = radius * 0.86;
        rayOrig.copy(rawEntry)
          .addScaledVector(uAx, cT * probeR)
          .addScaledVector(vAx, sT * probeR)
          .addScaledVector(dir, -padBack);
        const hits = this.intersectRockExactMesh(rock, rayOrig, dir, 0.01, totalLen + padBack * 2.4, false);
        if (hits.length < 2) {
          colValid[j] = 0;
          colStart[j] = 0;
          colEnd[j] = 0;
          continue;
        }
        // Seleciona o primeiro par sólido (entrada -> primeira saída real da casca da rocha!)
        const d0 = hits[0].dist - padBack;
        const d1 = hits[1].dist - padBack;
        const s0 = Math.max(0.02, d0 + 0.12);
        const s1 = isOpenEnd
          ? Math.min(totalLen, d1 - 0.12)
          : Math.min(totalLen - 0.05, d1 - 0.14);
        if (s1 <= s0 + 0.16) {
          colValid[j] = 0;
          colStart[j] = 0;
          colEnd[j] = 0;
          continue;
        }
        colValid[j] = 1;
        colStart[j] = s0;
        colEnd[j] = s1;
        validCount++;
      }
      colValid[rSegs] = colValid[0];
      colStart[rSegs] = colStart[0];
      colEnd[rSegs] = colEnd[0];
      // Exige que mais da metade da circunferência esteja cercada por rocha sólida (ZERO tubo/casca flutuando fora da rocha!)
      if (validCount < Math.floor(rSegs * 0.52)) return null;

      const positions = [];
      const normals = [];
      const depths = [];
      const heats = [];
      const indices = [];
      const pt = new THREE.Vector3();
      const radDir = new THREE.Vector3();
      const hVal = THREE.MathUtils.clamp(heat || 0.0, 0.0, 1.2);

      const jagHash = (x, y) => {
        const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
        return s - Math.floor(s);
      };
      const jagNoise = (x, y) => {
        const ix = Math.floor(x), iy = Math.floor(y);
        const fx = x - ix, fy = y - iy;
        const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
        const a = jagHash(ix, iy) * (1 - ux) + jagHash(ix + 1, iy) * ux;
        const b = jagHash(ix, iy + 1) * (1 - ux) + jagHash(ix + 1, iy + 1) * ux;
        return a * (1 - uy) + b * uy;
      };

      for (let i = 0; i <= aSegs; i++) {
        const tA = i / aSegs;
        // Mantém o raio estritamente contido dentro da casca da rocha (ZERO flare vazando ou flutuando fora!)
        const flare = isOpenEnd
          ? THREE.MathUtils.lerp(0.86, 0.94, THREE.MathUtils.smoothstep(tA, 0.55, 1.0))
          : THREE.MathUtils.lerp(0.90, 0.78, tA * tA);
        const depthFac = isOpenEnd
          ? Math.sin(tA * Math.PI)
          : THREE.MathUtils.smoothstep(tA, 0.0, 0.85);
        for (let j = 0; j <= rSegs; j++) {
          const th = ((j % rSegs) / rSegs) * Math.PI * 2;
          const cT = Math.cos(th), sT = Math.sin(th);
          radDir.set(0, 0, 0).addScaledVector(uAx, cT).addScaledVector(vAx, sT);
          const sAxial = THREE.MathUtils.lerp(colStart[j], colEnd[j], tA);
          pt.copy(rawEntry).addScaledVector(dir, sAxial).addScaledVector(radDir, radius * flare);
          const jag = jagNoise(pt.x * 0.55 + pt.y * 0.55, pt.y * 0.55 + pt.z * 0.55) * 0.18
            + jagNoise(pt.x * 1.45, pt.z * 1.45) * 0.08;
          const holeR = radius * flare * (0.74 + jag);
          pt.copy(rawEntry).addScaledVector(dir, sAxial).addScaledVector(radDir, holeR);
          positions.push(pt.x, pt.y, pt.z);
          normals.push(-radDir.x, -radDir.y, -radDir.z);
          depths.push(depthFac);
          heats.push(isOpenEnd ? hVal : hVal * (0.45 + 0.75 * tA));
        }
      }

      const stride = rSegs + 1;
      for (let i = 0; i < aSegs; i++) {
        for (let j = 0; j < rSegs; j++) {
          // Só emite triângulos onde AMBAS as colunas estão estritamente dentro da rocha -> ZERO tubo flutuando fora da rocha!
          if (!colValid[j] || !colValid[j + 1]) continue;
          const a = i * stride + j;
          const b = a + stride;
          const c = b + 1;
          const d = a + 1;
          indices.push(a, b, d, b, c, d);
        }
      }
      if (!indices.length) return null;

      // Se o laser ainda está perfurando (não varou o outro lado), fecha o fundo circular incandescente APENAS nas fatias dentro da rocha!
      if (!isOpenEnd) {
        const capCenterIdx = positions.length / 3;
        const capCenter = rawExit.clone();
        positions.push(capCenter.x, capCenter.y, capCenter.z);
        normals.push(-dir.x, -dir.y, -dir.z);
        depths.push(0.45);
        heats.push(Math.max(1.0, hVal * 1.25));
        const lastRingStart = aSegs * stride;
        for (let j = 0; j < rSegs; j++) {
          if (!colValid[j] || !colValid[j + 1]) continue;
          indices.push(capCenterIdx, lastRingStart + j + 1, lastRingStart + j);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('aDepth', new THREE.Float32BufferAttribute(depths, 1));
      geo.setAttribute('aHeat', new THREE.Float32BufferAttribute(heats, 1));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      // Garante normais voltadas para dentro após computeVertexNormals
      const nA = geo.attributes.normal;
      for (let k = 0; k < nA.count; k++) {
        // Os vértices já têm winding para dentro; apenas normaliza para nitidez suave
        const nx = nA.getX(k), ny = nA.getY(k), nz = nA.getZ(k);
        const l = Math.hypot(nx, ny, nz) || 1;
        nA.setXYZ(k, nx / l, ny / l, nz / l);
      }
      const mesh = new THREE.Mesh(geo, this.tunnelWallMat);
      mesh.frustumCulled = false;
      mesh.receiveShadow = false;
      mesh.castShadow = false;
      return mesh;
    }

    // Atualiza ou substitui o liner circular interno de um slot de túnel específico
    setTunnelLinerAt(idx, rock, rawEntry, rawExit, radius, heat, isOpenEnd) {
      if (idx < 0 || idx >= this.tunnelLiners.length) return;
      if (this.tunnelLiners[idx]) {
        this.destructGroup.remove(this.tunnelLiners[idx]);
        if (this.tunnelLiners[idx].geometry) this.tunnelLiners[idx].geometry.dispose();
        this.tunnelLiners[idx] = null;
      }
      const liner = this.buildTunnelLinerMesh(rock, rawEntry, rawExit, radius, heat, isOpenEnd);
      if (liner) {
        this.destructGroup.add(liner);
        this.tunnelLiners[idx] = liner;
      }
    }

    // Grava buraco/túnel permanente CSG + paredes circulares internas vinculadas à rocha dona!
    stampTunnelCarve(rock, entryPos, exitPos, radius, heat, isOpenEnd, rawEntry, rawExit) {
      if (!this.destructUniforms) return -1;
      this.destructUniforms.uHasDestruct.value = 1.0;
      const idx = this.tunnelCursor % 10;
      this.tunnelCursor++;
      this.tunnelOwners[idx] = rock || null;
      this.destructUniforms.uTunnelsA.value[idx].set(entryPos.x, entryPos.y, entryPos.z, radius);
      this.destructUniforms.uTunnelsB.value[idx].set(exitPos.x, exitPos.y, exitPos.z, heat || 0.65);
      this.setTunnelLinerAt(idx, rock, rawEntry || entryPos, rawExit || exitPos, radius, heat || 0.0, isOpenEnd !== false);
      return idx;
    }

    // Limpa IMEDIATAMENTE todos os túneis, liners e derretimentos pertencentes a uma rocha removida!
    clearRockCarves(rock) {
      if (!this.destructUniforms || !rock) return;
      const tA = this.destructUniforms.uTunnelsA.value;
      const tB = this.destructUniforms.uTunnelsB.value;
      for (let i = 0; i < this.tunnelOwners.length; i++) {
        const ow = this.tunnelOwners[i];
        if (ow === rock || (ow && rock.inst && ow.inst === rock.inst && ow.instIdx === rock.instIdx)) {
          this.tunnelOwners[i] = null;
          tA[i].set(0, -9999, 0, 0);
          tB[i].set(0, -9999, 0, 0);
          if (this.tunnelLiners && this.tunnelLiners[i]) {
            this.destructGroup.remove(this.tunnelLiners[i]);
            if (this.tunnelLiners[i].geometry) this.tunnelLiners[i].geometry.dispose();
            this.tunnelLiners[i] = null;
          }
        }
      }
      const mA = this.destructUniforms.uMeltA.value;
      const mB = this.destructUniforms.uMeltB.value;
      for (let i = 0; i < this.meltOwners.length; i++) {
        const ow = this.meltOwners[i];
        if (ow === rock || (ow && rock.inst && ow.inst === rock.inst && ow.instIdx === rock.instIdx)) {
          this.meltOwners[i] = null;
          mA[i].set(0, -9999, 0, 0);
          mB[i].set(0, -9999, 0, 0);
        }
      }
      if (this.lastMeltRock === rock) {
        this.lastMeltRock = null;
        this.lastMeltIdx = -1;
      }
    }

    // Pluma volumosa de poeira arenosa/terracota estilo imagens de referência!
    spawnDustPlume(pos, vel, startScale, endScale, maxAge, opacity, tintHex) {
      if (!this.debrisDustTex) return;
      if (this.dustPlumes.length > 78) {
        const old = this.dustPlumes.shift();
        this.destructGroup.remove(old.sp);
        old.sp.material.dispose();
      }
      const mat = new THREE.SpriteMaterial({
        map: this.debrisDustTex,
        color: tintHex !== undefined ? tintHex : 0xdcb084,
        transparent: true,
        opacity: opacity !== undefined ? opacity : 0.62,
        depthWrite: false,
        fog: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.copy(pos);
      sp.scale.set(startScale, startScale, 1);
      mat.rotation = Math.random() * Math.PI * 2;
      this.destructGroup.add(sp);
      this.dustPlumes.push({
        sp,
        vel: vel ? vel.clone() : new THREE.Vector3(0, 1.5, 0),
        startScale,
        endScale,
        baseOp: opacity !== undefined ? opacity : 0.62,
        spin: (Math.random() - 0.5) * 0.45,
        age: 0,
        maxAge: maxAge || 2.8,
      });
    }

    // Retorna o material com a MESMA textura real da rocha que quebrou (mesas, pilares, boulders ou derretida!)
    getChunkMaterialForRock(rock, isMolten) {
      if (isMolten) return this.moltenChunkMat;
      if (rock && rock.kind === 'boulder' && this.boulderChunkMat) return this.boulderChunkMat;
      if (rock && rock.kind === 'pillar' && this.pillarChunkMat) return this.pillarChunkMat;
      return this.chunkMat;
    }

    // Lança blocos/lascas 3D fraturadas mantendo a MESMA textura da rocha + suporte a queda em câmera lenta pesada!
    spawnDebrisBurst(origin, dir, count, minScale, maxScale, speed, isMolten, canShatterOnLand, overrideMat, heavySlowFall) {
      const mat = overrideMat || (isMolten ? this.moltenChunkMat : this.chunkMat);
      const isSlow = Boolean(heavySlowFall);
      for (let i = 0; i < count; i++) {
        if (this.fallingChunks.length > 210) {
          const rem = this.fallingChunks.shift();
          this.destructGroup.remove(rem.mesh);
        }
        const geo = this.chunkGeos[(i + Math.floor(Math.random() * 4)) % this.chunkGeos.length];
        const mesh = new THREE.Mesh(geo, mat);
        const sc = minScale + Math.random() * (maxScale - minScale);
        const sx = sc * (0.76 + Math.random() * 0.52);
        const sy = sc * (0.58 + Math.random() * 0.48);
        const sz = sc * (0.76 + Math.random() * 0.52);
        mesh.scale.set(sx, sy, sz);
        mesh.position.copy(origin);
        mesh.position.x += (Math.random() - 0.5) * Math.max(0.9, sc * 0.7);
        mesh.position.y += (Math.random() - 0.5) * Math.max(0.8, sc * 0.5);
        mesh.position.z += (Math.random() - 0.5) * Math.max(0.9, sc * 0.7);
        mesh.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
        mesh.castShadow = sc > 0.65;
        mesh.receiveShadow = true;

        const spread = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.72 + 0.08, Math.random() - 0.5).normalize();
        const vel = new THREE.Vector3();
        if (dir && dir.lengthSq() > 0.01) {
          vel.copy(dir).multiplyScalar(speed * (0.48 + Math.random() * 0.72)).addScaledVector(spread, speed * 0.62);
        } else {
          vel.copy(spread).multiplyScalar(speed * (0.40 + Math.random() * 0.80));
        }
        vel.y += isSlow ? (0.4 + Math.random() * 1.4) : (2.8 + Math.random() * (speed * 0.28));

        this.destructGroup.add(mesh);
        const angSpd = isSlow ? 1.8 : 6.0;
        this.fallingChunks.push({
          mesh,
          vel,
          angVel: new THREE.Vector3((Math.random() - 0.5) * angSpd, (Math.random() - 0.5) * angSpd, (Math.random() - 0.5) * angSpd),
          radius: Math.min(sx, sy, sz) * 0.68,
          footR: Math.max(sx, sz) * 0.65,
          isMolten: Boolean(isMolten),
          chunkMat: mat,
          heavySlowFall: isSlow,
          fallScale: isSlow ? 0.44 : 1.0,
          canShatter: Boolean(canShatterOnLand),
          bounces: 0,
          settled: false,
          age: 0,
          maxAge: canShatterOnLand ? 28.0 : (isSlow ? 20.0 : 14.0),
        });
      }
    }

    // Quebra um destroço de rocha caído em pedaços menores mantendo a MESMA textura + nuvem de poeira arenosa!
    shatterChunk(chunk, pushDir, isMolten, callbacks) {
      if (!chunk || chunk._broken) return;
      chunk._broken = true;
      const idx = this.fallingChunks.indexOf(chunk);
      if (idx >= 0) this.fallingChunks.splice(idx, 1);
      const pos = chunk.mesh.position.clone();
      const rad = chunk.radius || 0.8;
      const matKeep = isMolten ? this.moltenChunkMat : (chunk.chunkMat || this.chunkMat);
      this.destructGroup.remove(chunk.mesh);

      // Nuvem densa de poeira arenosa na quebra do destroço
      for (let p = 0; p < 5; p++) {
        this.spawnDustPlume(
          pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * rad, 0.3, (Math.random() - 0.5) * rad)),
          new THREE.Vector3((Math.random() - 0.5) * 6, 2.0 + Math.random() * 3.5, (Math.random() - 0.5) * 6),
          Math.max(1.6, rad * 0.9), Math.max(6.5, rad * 3.4), 2.2, 0.68, 0xd8aa7e
        );
      }
      // Se o bloco era médio/grande, parte em 5-6 fragmentos menores com a MESMA textura também colidíveis e aterrados!
      if (rad > 0.62) {
        const subN = rad > 1.8 ? 6 : 5;
        this.spawnDebrisBurst(pos, pushDir, subN, Math.max(0.24, rad * 0.28), Math.max(0.48, rad * 0.52), 11.5, Boolean(isMolten), false, matKeep, false);
      } else {
        this.spawnDebrisBurst(pos, pushDir, 5, 0.12, 0.26, 13.0, false, false, matKeep, false);
      }
      if (callbacks && callbacks.onRockBreachFX) {
        callbacks.onRockBreachFX(pos, pushDir || new THREE.Vector3(0, 1, 0), THREE.MathUtils.clamp(rad * 0.55, 0.55, 1.4), false);
      }
    }

    // RASTRO DE DERRETIMENTO + PERFURAÇÃO FÍSICA POR LASER (se ficar mirando na mesma região, esquenta cada vez mais e ATRAVESSA formando buraco!)
    applyLaserMelt(rock, hitPos, hitNormal, dt, callbacks, laserDir, chunkHit) {
      // Caso 0: Laser atingiu um DESTROÇO caído -> esquenta, derrete e QUEBRA o destroço em pedaços menores!
      if (chunkHit && !chunkHit._broken) {
        chunkHit.hp = (chunkHit.hp !== undefined ? chunkHit.hp : 1.0) - dt * (1.45 / Math.max(0.55, chunkHit.radius * 0.6));
        chunkHit.mesh.material = this.moltenChunkMat;
        this._meltSmokeTimer = (this._meltSmokeTimer || 0) + dt;
        if (this._meltSmokeTimer >= 0.09) {
          this._meltSmokeTimer = 0;
          this.spawnDustPlume(hitPos.clone(), new THREE.Vector3((Math.random() - 0.5) * 2, 3.0, (Math.random() - 0.5) * 2), 1.2, 4.2, 1.5, 0.52, 0x9b6b52);
        }
        if (chunkHit.hp <= 0) {
          this.shatterChunk(chunkHit, laserDir ? laserDir.clone() : hitNormal.clone().negate(), true, callbacks);
        }
        return;
      }
      if (!rock || rock.destroyed) return;
      const now = performance.now() * 0.001;
      const mA = this.destructUniforms.uMeltA.value;
      const mB = this.destructUniforms.uMeltB.value;
      this.destructUniforms.uHasDestruct.value = 1.0;
      const baseRad = THREE.MathUtils.clamp(1.05 + Math.min(2.0, (rock.r || 4) * 0.045), 1.05, 3.0);

      // 1) Estampa SEGMENTOS CONTÍNUOS de rocha derretida com filetes de magma escorrendo verticalmente!
      const sameStroke = (this.lastMeltRock === rock) && ((now - this.lastMeltTime) < 0.45);
      const distLast = hitPos.distanceTo(this.lastMeltPt);
      if (!sameStroke || distLast > 5.5) {
        const idx = this.meltCursor % 24;
        this.meltCursor++;
        this.meltOwners[idx] = rock;
        mA[idx].set(hitPos.x, hitPos.y, hitPos.z, baseRad);
        mB[idx].set(hitPos.x, hitPos.y - 0.06, hitPos.z, 1.0);
        this.lastMeltIdx = idx;
        this.lastMeltRock = rock;
        this.lastMeltPt.copy(hitPos);
        this.lastMeltTime = now;
      } else if (distLast >= 0.48) {
        const idx = this.meltCursor % 24;
        this.meltCursor++;
        this.meltOwners[idx] = rock;
        mA[idx].set(this.lastMeltPt.x, this.lastMeltPt.y, this.lastMeltPt.z, baseRad);
        mB[idx].set(hitPos.x, hitPos.y, hitPos.z, 1.0);
        this.lastMeltIdx = idx;
        this.lastMeltPt.copy(hitPos);
        this.lastMeltTime = now;
      } else if (this.lastMeltIdx >= 0) {
        // Parado na mesma parte da rocha -> ESQUENTA progressivamente a região toda e alarga a zona incandescente!
        mA[this.lastMeltIdx].w = Math.min(baseRad * 1.95, mA[this.lastMeltIdx].w + dt * 0.85);
        mB[this.lastMeltIdx].w = 1.0;
        this.lastMeltTime = now;
      }

      // 1B) SISTEMA DE PERFURAÇÃO FÍSICA POR LASER: manter o laser na mesma área esquenta a rocha e COMEÇA A ATRAVESSAR FORMANDO UM BURACO!
      if (laserDir && laserDir.lengthSq() > 0.1) {
        const lDir = laserDir.clone().normalize();
        const ds = this.laserDrillState;
        const keepDrilling = ds && ds.rock === rock && (now - ds.lastTime) < 0.45 && hitPos.distanceTo(ds.entryPos) < 2.6;
        if (!keepDrilling) {
          // Mede a PRIMEIRA face de saída real da parede sólida nessa direção (NUNCA atravessa espaço vazio pra fora!)
          const allHits = this.intersectRockExactMesh(rock, hitPos.clone().addScaledVector(lDir, 0.25), lDir, 0.05, 220, false);
          let thickness = allHits.length ? Math.max(0.8, allHits[0].dist + 0.25) : 0;
          if (thickness > 0.75) {
            this.laserDrillState = {
              rock,
              entryPos: hitPos.clone(),
              dir: lDir.clone(),
              holdTime: dt,
              depth: 0.0,
              maxThickness: thickness,
              tunnelIdx: -1,
              pierced: false,
              lastTime: now,
            };
          } else {
            this.laserDrillState = null;
          }
        } else {
          ds.holdTime += dt;
          ds.lastTime = now;
          // Mantém o eixo do furo travado na direção inicial (impede o tubo de entortar e sair pra fora pela lateral!)
          // Após 0.35s esquentando a região, o laser começa a cavar e atravessar formando buraco circular com paredes incandescentes!
          if (ds.holdTime > 0.35) {
            const drillRate = 12.5 + Math.min(16.0, ds.holdTime * 4.5);
            ds.depth = Math.min(ds.maxThickness + 0.25, ds.depth + drillRate * dt);
            const boreRad = THREE.MathUtils.clamp(1.25 + (ds.holdTime - 0.35) * 0.45, 1.25, 2.45);
            const isNowPierced = ds.depth >= ds.maxThickness;
            const pStart = ds.entryPos.clone().addScaledVector(ds.dir, -0.35);
            const pTip = ds.entryPos.clone().addScaledVector(ds.dir, isNowPierced ? (ds.maxThickness + 0.35) : Math.min(ds.depth, ds.maxThickness - 0.12));
            const rawTip = ds.entryPos.clone().addScaledVector(ds.dir, Math.min(ds.depth, ds.maxThickness));
            if (ds.tunnelIdx < 0) {
              ds.tunnelIdx = this.stampTunnelCarve(rock, pStart, pTip, boreRad, 1.0, isNowPierced, ds.entryPos, rawTip);
              ds.lastLinerDepth = ds.depth;
            } else {
              this.tunnelOwners[ds.tunnelIdx] = rock;
              this.destructUniforms.uHasDestruct.value = 1.0;
              this.destructUniforms.uTunnelsA.value[ds.tunnelIdx].set(pStart.x, pStart.y, pStart.z, boreRad);
              this.destructUniforms.uTunnelsB.value[ds.tunnelIdx].set(pTip.x, pTip.y, pTip.z, 1.0);
              if (isNowPierced || Math.abs(ds.depth - (ds.lastLinerDepth || 0)) >= 1.1) {
                this.setTunnelLinerAt(ds.tunnelIdx, rock, ds.entryPos, rawTip, boreRad, 1.0, isNowPierced);
                ds.lastLinerDepth = ds.depth;
              }
            }
            // Quando ATRAVESSA 100% do outro lado da rocha -> abre a saída traseira + acumula dano estrutural de buracos!
            if (!ds.pierced && isNowPierced) {
              ds.pierced = true;
              const drillDir = ds.dir.clone();
              this.spawnDebrisBurst(rawTip, drillDir, 16, 0.28, 1.25, 22, true, false, this.getChunkMaterialForRock(rock, true), false);
              for (let p = 0; p < 6; p++) {
                this.spawnDustPlume(
                  rawTip.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.2, (Math.random() - 0.5) * 2.2, (Math.random() - 0.5) * 2.2)),
                  drillDir.clone().multiplyScalar(8 + Math.random() * 8).add(new THREE.Vector3(0, 3, 0)),
                  2.2, 10.0, 2.6, 0.74, 0xc87a52
                );
              }
              if (callbacks && callbacks.onRockBreachFX) callbacks.onRockBreachFX(rawTip, drillDir, 1.32, true);
              this.laserDrillState = null; // libera para o laser atravessar livremente o buraco circular recém-perfurado!
              // Acumula buracos estruturais na rocha -> ao atingir o limite ela racha e despenca em câmera lenta pesada!
              this.registerRockHoleDamage(rock, drillDir, true, callbacks);
            }
          }
        }
      }

      // 2) Gotas incandescentes de rocha derretida escorrendo pela parede + fumaça quente subindo!
      this._meltDropTimer = (this._meltDropTimer || 0) + dt;
      if (this._meltDropTimer >= 0.045 && this.moltenDrops.length < 56) {
        this._meltDropTimer = 0;
        const dm = new THREE.Mesh(this.moltenDropGeo, this.moltenDropMat);
        dm.position.copy(hitPos).addScaledVector(hitNormal, 0.18);
        const s = 0.55 + Math.random() * 1.05;
        dm.scale.set(s * 0.65, s * 1.75, s * 0.65);
        const v = hitNormal.clone().multiplyScalar(1.2 + Math.random() * 2.6);
        v.x += (Math.random() - 0.5) * 2.2;
        v.y += 0.4 + Math.random() * 2.0;
        v.z += (Math.random() - 0.5) * 2.2;
        this.destructGroup.add(dm);
        this.moltenDrops.push({ mesh: dm, vel: v, age: 0, maxAge: 1.5 + Math.random() * 1.1 });
      }
      this._meltSmokeTimer = (this._meltSmokeTimer || 0) + dt;
      if (this._meltSmokeTimer >= 0.11) {
        this._meltSmokeTimer = 0;
        this.spawnDustPlume(
          hitPos.clone().addScaledVector(hitNormal, 0.35),
          new THREE.Vector3((Math.random() - 0.5) * 1.8, 3.2 + Math.random() * 2.5, (Math.random() - 0.5) * 1.8),
          1.4, 5.2, 1.9, 0.46, 0x8f6b56
        );
      }

      // 3) Vibração local e lascas incandescentes na área derretida — NUNCA faz a rocha explodir e sumir do nada só por usar laser!
      this._meltDebrisTimer = (this._meltDebrisTimer || 0) + dt;
      if (this._meltDebrisTimer >= 0.28) {
        this._meltDebrisTimer = 0;
        this.spawnDebrisBurst(hitPos, hitNormal, 2, 0.24, 0.78, 6.2, true, false);
      }
    }

    // Atravessar rochas em Voo Supersônico: 100% na MALHA VISUAL REAL (ZERO túnel fantasma/duplicado/flutuante!)
    updateSupersonicBreach(dt, heroPos, heroVel, isFlying, super2Blend, callbacks) {
      const spd = heroVel ? heroVel.length() : 0;
      const isSuperSpeed = Boolean(isFlying && (spd >= 22.0 || (super2Blend || 0) > 0.08));
      if (!isSuperSpeed) {
        if (this.activeBreach) {
          const flyDir = spd > 0.5 ? _dwTmpFlyDir.copy(heroVel).divideScalar(spd) : _dwTmpFlyDir.set(0, 0, -1);
          this.finishSupersonicBreach(heroPos, flyDir, false, callbacks);
        }
        if (this._prevHeroPos) this._prevHeroPos.copy(heroPos);
        return false;
      }
      const flyDir = spd > 0.5 ? _dwTmpFlyDir.copy(heroVel).divideScalar(spd) : _dwTmpFlyDir.set(0, 0, -1);
      const prevPos = this._prevHeroPos
        ? _dwTmpPrevPos.copy(this._prevHeroPos)
        : _dwTmpPrevPos.copy(heroPos).addScaledVector(flyDir, -Math.max(0.5, spd * dt));
      if (!this._prevHeroPos) this._prevHeroPos = heroPos.clone();
      else this._prevHeroPos.copy(heroPos);

      // Acima do topo da montanha/rocha mais alta do mapa: zero colisão/raycast em voo alto!
      const maxTop = (this.maxRockTopY || 480) + 4.0;
      if (!this.activeBreach && heroPos.y > maxTop && prevPos.y > maxTop) {
        return false;
      }

      const now = performance.now() * 0.001;
      const probePos = _dwTmpProbePos.set(heroPos.x, heroPos.y + 0.9, heroPos.z);

      // Atravessar em alta velocidade / Supersônico também QUEBRA qualquer DESTROÇO caído no caminho!
      if (this.fallingChunks && this.fallingChunks.length) {
        for (let i = this.fallingChunks.length - 1; i >= 0; i--) {
          const ch = this.fallingChunks[i];
          if (ch._broken || ch.radius < 0.38) continue;
          const hitR = (ch.footR || ch.radius) + 1.15;
          if (probePos.distanceToSquared(ch.mesh.position) < hitR * hitR) {
            this.shatterChunk(ch, flyDir, false, callbacks);
          }
        }
      }

      // Se estamos dentro de ou muito próximos de um túnel já perfurado -> NUNCA cria túnel bugado em cima!
      if (!this.activeBreach && this.isInsideExistingTunnel(probePos, 2.2)) {
        return false;
      }

      const rockNow = this.findContainingRock(probePos);

      // Também faz swept-raycast prevPos -> heroPos caso a velocidade alta atravesse uma rocha fina num único frame!
      let sweptHit = null;
      if (!this.activeBreach && !rockNow) {
        _dwTmpSegStart.set(prevPos.x, prevPos.y + 0.9, prevPos.z);
        _dwTmpSegVec.subVectors(probePos, _dwTmpSegStart);
        const segLen = _dwTmpSegVec.length();
        if (segLen > 0.35 && segLen < 65.0) {
          _dwTmpSegDir.copy(_dwTmpSegVec).divideScalar(segLen);
          const hit = this.raycastRocks(_dwTmpSegStart, _dwTmpSegDir, 0.01, segLen);
          if (hit && !this.isInsideExistingTunnel(hit.point, 2.0)) {
            sweptHit = hit;
          }
        }
      }

      const targetRock = rockNow || (sweptHit ? sweptHit.rock : null);

      if (targetRock && (!this.activeBreach || this.activeBreach.rock !== targetRock)) {
        if (this.activeBreach) {
          this.finishSupersonicBreach(probePos, flyDir, (super2Blend || 0) > 0.1, callbacks);
        }
        if (now - (targetRock.lastBreachTime || -10) < 0.70) return false;

        // Calcula o ponto EXATO da parede visual onde o herói entrou!
        let exactEntry = sweptHit ? sweptHit.point.clone() : probePos.clone();
        if (!sweptHit) {
          const backStart = probePos.clone().addScaledVector(flyDir, -Math.max(4.0, spd * dt * 2.5));
          const hs = this.intersectRockExactMesh(targetRock, backStart, flyDir, 0.01, Math.max(6.0, spd * dt * 3.5), true);
          if (hs.length) exactEntry.copy(hs[0].point);
        }
        if (this.isInsideExistingTunnel(exactEntry, 1.9)) return false;

        const isS2 = (super2Blend || 0) > 0.12 || spd > 52;
        const rockRadAtEntry = this.getRockRadiusAtY(targetRock, exactEntry.y);
        const rawHoleRad = THREE.MathUtils.clamp(2.05 + (isS2 ? 0.95 : 0.0) + Math.min(1.5, (targetRock.r || 6) * 0.045), 1.95, 4.2);
        // Limita o raio do furo em relação à largura real da rocha (ZERO rocha cortada ao meio flutuando no ar!)
        const holeRad = Math.min(rawHoleRad, Math.max(1.75, rockRadAtEntry * 0.36));
        this.activeBreach = {
          rock: targetRock,
          entryPos: exactEntry,
          lastInsidePos: probePos.clone(),
          dir: flyDir.clone(),
          radius: holeRad,
          isSuper2: isS2,
          elapsed: 0,
          trailTimer: 0,
        };
        // Micro-tremor seco e rígido de rocha maciça (ZERO balanço mole/gelatinoso!)
        targetRock.shakeTime = Math.max(targetRock.shakeTime || 0, 0.28);
        targetRock.shakeMaxTime = 0.28;
        targetRock.shakeAmp = Math.max(targetRock.shakeAmp || 0, Math.min(0.14, 0.05 + (targetRock.r || 6) * 0.003));
        this.shakingRocks.add(targetRock);

        if (callbacks && callbacks.onImpactFrame) {
          callbacks.onImpactFrame(0.085, 1.0, exactEntry);
        }
        // Explosão cinematográfica de entrada com a MESMA textura da rocha + cone denso de poeira arenosa!
        const entryMat = this.getChunkMaterialForRock(targetRock, false);
        this.spawnDebrisBurst(exactEntry, flyDir.clone().negate(), 18, 0.30, 1.40, 24, false, false, entryMat, false);
        for (let p = 0; p < 6; p++) {
          this.spawnDustPlume(
            exactEntry.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.5, (Math.random() - 0.5) * 2.5, (Math.random() - 0.5) * 2.5)),
            flyDir.clone().negate().multiplyScalar(6 + Math.random() * 7).add(new THREE.Vector3((Math.random() - 0.5) * 4, 2.8, (Math.random() - 0.5) * 4)),
            2.8, 12.8, 2.6, 0.74, 0xd8a87c
          );
        }
        if (callbacks && callbacks.onRockBreachFX) {
          callbacks.onRockBreachFX(exactEntry, flyDir, isS2 ? 1.45 : 1.05, false);
        }

        // Qualquer pedra do chão (boulder) ou rocha fina (NUNCA montanha colossal!) estilhaça inteira na hora (ZERO pedaço flutuando!)
        if (!this.isColossalMountain(targetRock) && (targetRock.kind === 'boulder' || rockRadAtEntry < rawHoleRad * 2.15)) {
          this.shatterRock(targetRock, flyDir, false, callbacks);
          this.activeBreach = null;
          return true;
        }
        if (sweptHit && !rockNow) {
          this.finishSupersonicBreach(probePos, flyDir, isS2, callbacks);
        }
        return true;
      }

      if (this.activeBreach) {
        const br = this.activeBreach;
        br.elapsed += dt;
        br.trailTimer += dt;
        if (rockNow === br.rock) {
          br.lastInsidePos.copy(probePos);
          if (br.trailTimer >= 0.055) {
            br.trailTimer = 0;
            this.spawnDebrisBurst(probePos, flyDir.clone().negate(), 4, 0.22, 0.85, 15, false, false, this.getChunkMaterialForRock(br.rock, false), false);
            this.spawnDustPlume(probePos, flyDir.clone().negate().multiplyScalar(3.5), 2.2, 8.5, 1.8, 0.54, 0xc9966a);
            if (callbacks && callbacks.onRockInsideTick) callbacks.onRockInsideTick(probePos, br.isSuper2);
          }
          return true;
        } else {
          // SAIU DA MALHA VISUAL DA ROCHA!
          this.finishSupersonicBreach(probePos, flyDir, br.isSuper2, callbacks);
          return true;
        }
      }
      return false;
    }

    finishSupersonicBreach(exitProbePos, exitDir, isSuper2, callbacks) {
      const br = this.activeBreach;
      this.activeBreach = null;
      if (!br || !br.rock || br.rock.destroyed) return;
      const rock = br.rock;
      rock.lastBreachTime = performance.now() * 0.001;

      // Encontra o ponto EXATO da face de saída na malha real da rocha (ZERO túnel saindo no ar vazio!)
      let exactExit = br.lastInsidePos.clone();
      const segOut = new THREE.Vector3().subVectors(exitProbePos, br.lastInsidePos);
      const segOutLen = segOut.length();
      if (segOutLen > 0.08) {
        const hs = this.intersectRockExactMesh(rock, br.lastInsidePos, segOut.clone().normalize(), 0.01, segOutLen + 4.0, false);
        if (hs.length) exactExit.copy(hs[hs.length - 1].point);
      }

      const tunnelVec = new THREE.Vector3().subVectors(exactExit, br.entryPos);
      const tLen = tunnelVec.length();
      if (tLen < 0.85) {
        // Só raspou numa quina fina -> solta poeira/lascas com a mesma textura sem criar túnel esquisito!
        this.spawnDebrisBurst(exactExit, exitDir, 8, 0.25, 0.9, 16, false, false, this.getChunkMaterialForRock(rock, false), false);
        return;
      }
      const tDir = tunnelVec.clone().normalize();
      const midY = 0.5 * (br.entryPos.y + exactExit.y);
      const rockRadMid = this.getRockRadiusAtY(rock, midY);
      const hFracMid = THREE.MathUtils.clamp((midY - rock.baseY) / Math.max(1.0, rock.topY - rock.baseY), 0, 1);
      // Montanhas enormes NUNCA somem ao atravessar a base; só rochas pequenas/médias cortadas ao meio colapsam!
      const isColossal = this.isColossalMountain(rock);
      const wouldSeverRock = !isColossal && ((br.radius >= rockRadMid * 0.44) || (hFracMid < 0.22 && br.radius >= rockRadMid * 0.34) || (hFracMid > 0.86 && tLen < br.radius * 2.4));
      if (wouldSeverRock) {
        if (callbacks && callbacks.onImpactFrame) callbacks.onImpactFrame(0.11, 1.35, exactExit);
        if (callbacks && callbacks.onRockBreachFX) callbacks.onRockBreachFX(exactExit, tDir, isSuper2 ? 2.05 : 1.55, true);
        this.shatterRock(rock, tDir, false, callbacks);
        return;
      }
      // Folga mínima de 0.35m só para recorte limpo nas duas faces da casca DoubleSide!
      const pEntry = br.entryPos.clone().addScaledVector(tDir, -0.35);
      const pExit = exactExit.clone().addScaledVector(tDir, 0.35);

      // 1) Esculpe BURACO/TÚNEL CSG REAL + PAREDES CIRCULARES ROCHOSAS INTERNAS ATÉ O FINAL (alinhadas às faces reais da rocha!)
      this.stampTunnelCarve(rock, pEntry, pExit, br.radius, isSuper2 ? 0.62 : 0.12, true, br.entryPos, exactExit);

      // 2) IMPACT FRAME PRETO-E-BRANCO EXPLOSIVO NA SAÍDA!
      if (callbacks && callbacks.onImpactFrame) {
        callbacks.onImpactFrame(0.11, 1.35, exactExit);
      }

      // 3) Explosão AAA cinematográfica na saída: grandes blocos + lascas mantendo a MESMA textura da rocha + plumas densas!
      const exitMat = this.getChunkMaterialForRock(rock, false);
      this.spawnDebrisBurst(exactExit, tDir, 22, 0.52, Math.min(3.0, 1.05 + br.radius * 0.38), isSuper2 ? 36 : 26, false, true, exitMat, false);
      this.spawnDebrisBurst(exactExit, tDir, 22, 0.16, 0.56, isSuper2 ? 42 : 30, false, false, exitMat, false);
      for (let p = 0; p < 12; p++) {
        this.spawnDustPlume(
          exactExit.clone().add(new THREE.Vector3((Math.random() - 0.5) * br.radius * 1.5, (Math.random() - 0.5) * br.radius * 1.3, (Math.random() - 0.5) * br.radius * 1.5)),
          tDir.clone().multiplyScalar(12 + Math.random() * 19).add(new THREE.Vector3((Math.random() - 0.5) * 6, 2.2 + Math.random() * 4.8, (Math.random() - 0.5) * 6)),
          br.radius * 1.0, br.radius * 5.0, 3.2 + Math.random() * 1.3, 0.78, 0xdab084
        );
      }
      if (callbacks && callbacks.onRockBreachFX) {
        callbacks.onRockBreachFX(exactExit, tDir, isSuper2 ? 2.05 : 1.55, true);
      }

      // 4) Acumula buracos na rocha -> quanto mais buracos, mais ela racha/treme até QUEBRAR E DESPENCAR EM CÂMERA LENTA PESADA!
      this.registerRockHoleDamage(rock, tDir, false, callbacks);
    }

    // Montanhas enormes / platôs gigantes (r >= 38m ou altura >= 85m) NUNCA somem inteiras ao atravessar a base!
    isColossalMountain(rock) {
      if (!rock) return false;
      if (rock.kind === 'plateau') return true;
      const r = rock.r || rock.rBase || 0;
      const h = (rock.topY !== undefined && rock.baseY !== undefined) ? (rock.topY - rock.baseY) : 0;
      return r >= 38.0 || h >= 85.0;
    }

    // Limite progressivo de buracos antes do colapso estrutural conforme o porte da rocha
    getRockMaxBreaches(rock) {
      if (this.isColossalMountain(rock)) return Infinity;
      const r = rock ? (rock.r || 8) : 8;
      if (rock && rock.kind === 'boulder' && r < 4.2) return 1;
      if (r < 9.5) return 2;
      if (r < 22.0) return 3;
      return 4;
    }

    // Dano estrutural por buracos: cada buraco faz a rocha tremer + soltar pedaços do alto; rochas menores/médias colapsam, montanhas enormes permanecem de pé soltando avalanches!
    registerRockHoleDamage(rock, pushDir, isMolten, callbacks) {
      if (!rock || rock.destroyed) return;
      rock.breachCount = (rock.breachCount || 0) + 1;
      const isColossal = this.isColossalMountain(rock);
      const maxB = this.getRockMaxBreaches(rock);
      const dmgFrac = isColossal ? 0.35 : Math.min(1.0, rock.breachCount / Math.max(1, maxB));
      rock.integrity = isColossal ? 1.0 : Math.max(0, 1.0 - dmgFrac);
      // Micro-vibração seca e rígida de rocha pesada (ZERO balanço gelatinoso/mole!)
      const rigidDur = 0.26 + dmgFrac * 0.14;
      rock.shakeTime = Math.max(rock.shakeTime || 0, rigidDur);
      rock.shakeMaxTime = rigidDur;
      rock.shakeAmp = Math.max(rock.shakeAmp || 0, Math.min(0.14, (0.045 + Math.min(40, rock.r || 8) * 0.002) * (0.8 + dmgFrac * 0.5)));
      this.shakingRocks.add(rock);

      const matSame = this.getChunkMaterialForRock(rock, isMolten);
      const rRad = Math.max(2.0, rock.r || 6.0);
      const groundH = this.getTrueGroundY(rock.x, rock.z);
      const topRefY = Math.min(rock.topY, groundH + 68);

      if (isColossal || rock.breachCount < maxB) {
        // Montanha colossal permanece de pé (NUNCA some do nada!) e solta avalanche cinematográfica pesada da encosta!
        const dropCount = isColossal ? 8 : Math.min(7, 3 + rock.breachCount * 2);
        const dropR = Math.min(rRad * 0.45, 28.0);
        const dropPos = new THREE.Vector3(
          rock.x + (pushDir ? pushDir.x * dropR * 0.45 : 0),
          isColossal ? (groundH + 26 + Math.random() * 18) : (topRefY - Math.min(4.0, (topRefY - groundH) * 0.2)),
          rock.z + (pushDir ? pushDir.z * dropR * 0.45 : 0)
        );
        this.spawnDebrisBurst(dropPos, new THREE.Vector3(0, -0.5, 0), dropCount, Math.max(0.65, Math.min(1.8, rRad * 0.05)), Math.min(3.4, Math.max(1.4, rRad * 0.12)), 6.5, false, true, matSame, true);
        for (let p = 0; p < (isColossal ? 6 : 4); p++) {
          const a = Math.random() * Math.PI * 2;
          this.spawnDustPlume(
            new THREE.Vector3(dropPos.x + Math.cos(a) * Math.min(16, rRad * 0.35), dropPos.y - Math.random() * 6, dropPos.z + Math.sin(a) * Math.min(16, rRad * 0.35)),
            new THREE.Vector3(Math.cos(a) * 3.0, -0.8, Math.sin(a) * 3.0),
            Math.max(3.2, Math.min(8.5, rRad * 0.25)), Math.max(10.0, Math.min(24.0, rRad * 0.9)), 3.0, 0.68, 0xd8aa7e
          );
        }
        return;
      }

      // Atingiu o limite de buracos -> AGENDA COLAPSO ESTRUTURAL DRAMÁTICO (0.20s de vibração seca -> desaba pesadamente!)
      const existing = this.pendingCollapses ? this.pendingCollapses.find((pc) => pc.rock === rock) : null;
      if (existing) {
        existing.timer = 0;
        return;
      }
      rock.shakeTime = Math.max(rock.shakeTime || 0, 0.24);
      rock.shakeMaxTime = 0.24;
      rock.shakeAmp = Math.max(rock.shakeAmp || 0, Math.min(0.18, 0.08 + rRad * 0.003));
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * Math.PI * 2;
        this.spawnDustPlume(
          new THREE.Vector3(rock.x + Math.cos(a) * rRad * 0.5, groundH + (topRefY - groundH) * (0.25 + (p % 3) * 0.25), rock.z + Math.sin(a) * rRad * 0.5),
          new THREE.Vector3(Math.cos(a) * 4.5, 1.5, Math.sin(a) * 4.5),
          Math.max(3.2, rRad * 0.48), Math.max(12.0, rRad * 1.9), 3.0, 0.72, 0xd8aa7e
        );
      }
      if (!this.pendingCollapses) this.pendingCollapses = [];
      this.pendingCollapses.push({
        rock,
        dir: pushDir ? pushDir.clone().normalize() : new THREE.Vector3(0, -1, 0),
        isMolten: Boolean(isMolten),
        timer: 0.20,
        callbacks,
      });
    }

    // DESTRUIÇÃO DE PEDRAS DO CHÃO AO POUSAR NELAS (v113): parte boulders sob os pés em blocos com a MESMA textura terracota escura!
    shatterBouldersAtLanding(pos, impactRadius, strength, callbacks) {
      if (!pos) return 0;
      const impR = Math.max(1.2, impactRadius || 2.4);
      const s = THREE.MathUtils.clamp(strength || 1.0, 0.5, 2.8);
      const cands = this.getRockCandidatesAt(pos.x, pos.z, impR + 1.0);
      let broken = 0;
      for (let i = 0; i < cands.length; i++) {
        const c = cands[i];
        if (!c || c.destroyed || c.kind !== 'boulder') continue;
        const dx = c.x - pos.x;
        const dz = c.z - pos.z;
        const distXZ = Math.hypot(dx, dz);
        const reach = (c.r || 1.5) + impR;
        if (distXZ > reach) continue;
        if (pos.y > c.topY + 2.8 || pos.y + 1.5 < c.baseY - 2.0) continue;

        // Marca destruída imediatamente e libera a plataforma para o herói não flutuar no lugar da pedra!
        c.destroyed = true;
        if (c.platformRef) c.platformRef.destroyed = true;
        this.clearRockCarves(c);
        if (c.inst && c.instIdx !== undefined) {
          const d = this._tmpDummy;
          d.position.set(0, -9999, 0);
          d.rotation.set(0, 0, 0);
          d.scale.set(0, 0, 0);
          d.updateMatrix();
          c.inst.setMatrixAt(c.instIdx, d.matrix);
          c.inst.instanceMatrix.needsUpdate = true;
        }
        broken++;

        const matSame = this.getChunkMaterialForRock(c, false);
        const rRad = Math.max(0.85, c.r || 1.8);
        const groundH = this.getTrueGroundY(c.x, c.z);
        const centerY = Math.max(groundH + 0.35, 0.5 * (c.baseY + c.topY));
        const splitPieces = rRad < 1.6 ? 5 : (rRad < 3.2 ? 7 : 9);

        // Parte a pedra radialmente a partir do ponto de pouso do herói (blocos reais mantendo a MESMA textura terracota!)
        for (let k = 0; k < splitPieces; k++) {
          if (this.fallingChunks.length > 210) {
            const rem = this.fallingChunks.shift();
            this.destructGroup.remove(rem.mesh);
          }
          const ang = (k / splitPieces) * Math.PI * 2 + (Math.random() - 0.5) * 0.42;
          const ox = c.x + Math.cos(ang) * rRad * (0.28 + Math.random() * 0.38);
          const oz = c.z + Math.sin(ang) * rRad * (0.28 + Math.random() * 0.38);
          const oy = centerY + (Math.random() - 0.25) * Math.max(0.35, (c.sy || 1.0) * 0.45);
          const geo = this.chunkGeos[k % this.chunkGeos.length];
          const mesh = new THREE.Mesh(geo, matSame);
          const sc = THREE.MathUtils.clamp(rRad * (0.34 + Math.random() * 0.22), 0.36, 1.85);
          const sx = sc * (0.82 + Math.random() * 0.42);
          const sy = sc * (0.58 + Math.random() * 0.36);
          const sz = sc * (0.82 + Math.random() * 0.42);
          mesh.scale.set(sx, sy, sz);
          mesh.position.set(ox, oy, oz);
          mesh.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
          mesh.castShadow = sc > 0.52;
          mesh.receiveShadow = true;

          const outX = ox - pos.x;
          const outZ = oz - pos.z;
          const outL = Math.hypot(outX, outZ) || 1.0;
          const kickSpd = (5.5 + Math.random() * 6.5) * Math.min(1.65, 0.72 + s * 0.48);
          const vel = new THREE.Vector3(
            (outX / outL) * kickSpd + Math.cos(ang) * 2.2,
            (4.2 + Math.random() * 5.2) * Math.min(1.45, 0.75 + s * 0.38),
            (outZ / outL) * kickSpd + Math.sin(ang) * 2.2
          );
          this.destructGroup.add(mesh);
          this.fallingChunks.push({
            mesh,
            vel,
            angVel: new THREE.Vector3((Math.random() - 0.5) * 7.5, (Math.random() - 0.5) * 7.5, (Math.random() - 0.5) * 7.5),
            radius: Math.min(sx, sy, sz) * 0.66,
            footR: Math.max(sx, sz) * 0.64,
            isMolten: false,
            chunkMat: matSame,
            heavySlowFall: false,
            fallScale: 1.0,
            canShatter: sc > 0.95,
            isPrimaryCollapse: false,
            bounces: 0,
            settled: false,
            age: 0,
            maxAge: 22.0,
          });
        }

        // Lascas finas + nuvem densa de poeira da pedra partindo!
        const originPt = new THREE.Vector3(c.x, centerY, c.z);
        this.spawnDebrisBurst(originPt, new THREE.Vector3(0, 0.85, 0), Math.round(8 + rRad * 2.2), 0.14, Math.min(0.46, rRad * 0.22), 11.5 * Math.min(1.5, 0.8 + s * 0.35), false, false, matSame, false);
        for (let p = 0; p < 6; p++) {
          const pa = (p / 6) * Math.PI * 2 + Math.random() * 0.4;
          this.spawnDustPlume(
            new THREE.Vector3(c.x + Math.cos(pa) * rRad * 0.55, groundH + 0.45, c.z + Math.sin(pa) * rRad * 0.55),
            new THREE.Vector3(Math.cos(pa) * (4.2 + s * 2.2), 2.8 + Math.random() * 3.5, Math.sin(pa) * (4.2 + s * 2.2)),
            Math.max(1.8, rRad * 0.85), Math.max(6.8, rRad * 3.1), 2.5, 0.74, 0xd8aa7e
          );
        }
        if (callbacks && callbacks.onRockBreachFX) {
          callbacks.onRockBreachFX(originPt, new THREE.Vector3(0, 1, 0), THREE.MathUtils.clamp(rRad * 0.48, 0.72, 1.55), false);
        }
      }
      return broken;
    }

    // COLAPSO CINEMATOGRÁFICO EM CÂMERA LENTA PESADA (v112): mantém 100% a MESMA textura da rocha + despenca lá de cima pesadamente + quebra em mais pedaços ao colidir no chão!
    shatterRock(rock, pushDir, isMolten, callbacks) {
      if (!rock || rock.destroyed) return;
      rock.destroyed = true;
      if (rock.platformRef) rock.platformRef.destroyed = true;
      // Limpa IMEDIATAMENTE qualquer túnel ou mancha de derretimento desta rocha -> ZERO coisa flutuando no ar!
      this.clearRockCarves(rock);

      if (rock.inst && rock.instIdx !== undefined) {
        const d = this._tmpDummy;
        d.position.set(0, -9999, 0);
        d.rotation.set(0, 0, 0);
        d.scale.set(0, 0, 0);
        d.updateMatrix();
        rock.inst.setMatrixAt(rock.instIdx, d.matrix);
        rock.inst.instanceMatrix.needsUpdate = true;
      } else if (rock.mesh) {
        rock.mesh.visible = false;
      }

      const rRad = Math.max(1.8, rock.r || 4.0);
      const groundH = this.getTrueGroundY(rock.x, rock.z);
      const hSpan = Math.max(2.5, rock.topY - Math.max(rock.baseY, groundH));
      // Mantém altura contida (até 66m) para os blocos começarem a despencar imediatamente com peso real (ZERO bloco parecendo flutuar!)
      const effH = Math.min(hSpan, 66);
      const bigCount = rRad < 5.0 ? 8 : (rRad < 22.0 ? 12 : 16);
      const medCount = rRad < 5.0 ? 12 : 20;
      const smallCount = rRad < 5.0 ? 16 : 24;

      // Camada 1: GRANDES BLOCOS COLOSSAIS com a MESMA textura exata da rocha despencando em CÂMERA LENTA PESADA!
      const matBig = this.getChunkMaterialForRock(rock, isMolten);
      for (let i = 0; i < bigCount; i++) {
        const hFrac = 0.12 + (i / Math.max(1, bigCount - 1)) * 0.74;
        const ang = (i / bigCount) * Math.PI * 2 + Math.random() * 0.45;
        const radial = rRad * (0.14 + Math.random() * 0.48);
        const px = rock.x + Math.cos(ang) * radial;
        const pz = rock.z + Math.sin(ang) * radial;
        const localG = this.getTrueGroundY(px, pz);
        const py = localG + effH * hFrac + 0.6;

        const geo = this.chunkGeos[i % this.chunkGeos.length];
        const mesh = new THREE.Mesh(geo, matBig);
        const sc = THREE.MathUtils.clamp(rRad * (0.24 + Math.random() * 0.18), 1.05, 8.6);
        const sx = sc * (0.82 + Math.random() * 0.44);
        const sy = sc * (0.64 + Math.random() * 0.42);
        const sz = sc * (0.82 + Math.random() * 0.44);
        mesh.scale.set(sx, sy, sz);
        mesh.position.set(px, py, pz);
        mesh.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        // Já nasce caindo visivelmente com peso colossal (sem ficar parado no ar!)
        const outV = new THREE.Vector3(Math.cos(ang), -0.35, Math.sin(ang)).normalize();
        const vel = outV.multiplyScalar(2.8 + Math.min(8.5, rRad * 0.16) * (0.45 + Math.random() * 0.55));
        if (pushDir) vel.addScaledVector(pushDir, 3.2 + Math.random() * 3.0);
        vel.y = -(3.8 + Math.random() * 2.8);

        this.destructGroup.add(mesh);
        this.fallingChunks.push({
          mesh,
          vel,
          angVel: new THREE.Vector3((Math.random() - 0.5) * 0.95, (Math.random() - 0.5) * 0.95, (Math.random() - 0.5) * 0.95),
          radius: Math.min(sx, sy, sz) * 0.68,
          footR: Math.max(sx, sz) * 0.65,
          isMolten: Boolean(isMolten),
          chunkMat: matBig,
          heavySlowFall: true,
          fallScale: 0.46 + Math.random() * 0.10,
          dustTrailCd: 0.08 + Math.random() * 0.14,
          canShatter: true,
          isPrimaryCollapse: true,
          shatterDepth: 0,
          bounces: 0,
          settled: false,
          age: 0,
          maxAge: 34.0,
        });
      }

      // Camada 2 & 3: Cascata pesada de pedras médias + cascalho mantendo a MESMA textura da rocha em câmera lenta!
      const centerPos = new THREE.Vector3(rock.x, groundH + effH * 0.48, rock.z);
      this.spawnDebrisBurst(centerPos, pushDir, medCount, Math.max(0.50, rRad * 0.06), Math.min(3.8, rRad * 0.15), 11 + Math.min(12, rRad * 0.22), isMolten, true, matBig, true);
      this.spawnDebrisBurst(centerPos, pushDir, smallCount, 0.18, Math.min(0.95, rRad * 0.06 + 0.24), 14 + Math.min(14, rRad * 0.26), false, false, matBig, true);

      // Camada 4: Nuvens densas de poeira arenosa estilo avalanche cinematográfica!
      const dustCount = rRad < 6.0 ? 10 : 18;
      for (let p = 0; p < dustCount; p++) {
        const frac = p / dustCount;
        const a = Math.random() * Math.PI * 2;
        const dPos = new THREE.Vector3(
          rock.x + Math.cos(a) * rRad * (0.2 + Math.random() * 0.58),
          groundH + effH * (0.1 + frac * 0.80),
          rock.z + Math.sin(a) * rRad * (0.2 + Math.random() * 0.58)
        );
        this.spawnDustPlume(
          dPos,
          new THREE.Vector3(Math.cos(a) * (3 + Math.random() * 6), 1.8 + Math.random() * 4.2, Math.sin(a) * (3 + Math.random() * 6)),
          Math.max(3.6, rRad * 0.58), Math.max(13.5, rRad * 2.4), 4.0 + Math.random() * 1.8, 0.76, 0xd8aa7e
        );
      }

      if (callbacks && callbacks.onImpactFrame) {
        callbacks.onImpactFrame(0.11, 1.32, centerPos);
      }
      if (callbacks && callbacks.onRockCollapse) {
        callbacks.onRockCollapse(new THREE.Vector3(rock.x, groundH, rock.z), THREE.MathUtils.clamp(rRad / 6.0, 0.9, 3.0), isMolten);
      }
    }

    updateDestruction(dt, elapsed, callbacks) {
      // 0) Processa colapsos estruturais agendados (breve ruptura com tremor -> despenca em câmera lenta pesada!)
      if (this.pendingCollapses && this.pendingCollapses.length > 0) {
        for (let i = this.pendingCollapses.length - 1; i >= 0; i--) {
          const pc = this.pendingCollapses[i];
          if (!pc.rock || pc.rock.destroyed) {
            this.pendingCollapses.splice(i, 1);
            continue;
          }
          pc.timer -= dt;
          if (pc.timer <= 0) {
            this.pendingCollapses.splice(i, 1);
            this.shatterRock(pc.rock, pc.dir, pc.isMolten, pc.callbacks || callbacks);
          }
        }
      }

      // 1) Atualiza micro-vibração rígida e seca nas rochas atingidas (ZERO balanço mole ou gelatinoso!)
      if (this.shakingRocks && this.shakingRocks.size > 0) {
        const d = this._tmpDummy;
        const done = [];
        this.shakingRocks.forEach((rk) => {
          if (rk.destroyed || (!rk.inst && !rk.mesh)) {
            done.push(rk);
            return;
          }
          rk.shakeTime = Math.max(0, (rk.shakeTime || 0) - dt);
          const maxT = Math.max(0.12, rk.shakeMaxTime || 0.30);
          const decay = rk.shakeTime > 0 ? Math.pow(Math.min(1.0, rk.shakeTime / maxT), 2.0) : 0;
          const a = Math.min(0.18, rk.shakeAmp || 0.08) * decay;
          const seed = rk.instIdx !== undefined ? rk.instIdx : Math.round(rk.x * 0.1);
          const ox = a > 0.001 ? Math.sin(elapsed * 94.0 + seed) * a : 0;
          const oz = a > 0.001 ? Math.cos(elapsed * 112.0 - seed) * a : 0;
          if (rk.inst && rk.instIdx !== undefined) {
            d.position.set(rk.meshX + ox, rk.meshY, rk.meshZ + oz);
            d.rotation.set(rk.rotX || 0, rk.rotY || 0, rk.rotZ || 0);
            d.scale.set(rk.sx, rk.sy, rk.sz);
            d.updateMatrix();
            rk.inst.setMatrixAt(rk.instIdx, d.matrix);
            rk.inst.instanceMatrix.needsUpdate = true;
          } else if (rk.mesh) {
            rk.mesh.position.set(rk.meshX + ox, rk.meshY, rk.meshZ + oz);
            rk.mesh.updateMatrixWorld(true);
          }
          if (rk.shakeTime <= 0.001) {
            rk.shakeAmp = 0;
            done.push(rk);
          }
        });
        for (let i = 0; i < done.length; i++) this.shakingRocks.delete(done[i]);
      }

      // 2) Resfriamento gradual do rastro derretido (uMeltB.w) e bordas dos túneis (uTunnelsB.w)
      if (this.destructUniforms) {
        const mB = this.destructUniforms.uMeltB.value;
        for (let i = 0; i < mB.length; i++) {
          if (mB[i].w > 0.002) mB[i].w = Math.max(0, mB[i].w - dt * 0.038);
        }
        const tB = this.destructUniforms.uTunnelsB.value;
        for (let i = 0; i < tB.length; i++) {
          if (tB[i].w > 0.002) tB[i].w = Math.max(0, tB[i].w - dt * 0.085);
        }
      }

      // 3) Plumas volumosas de poeira arenosa se expandindo e dissipando suavemente!
      if (this.dustPlumes && this.dustPlumes.length) {
        for (let i = this.dustPlumes.length - 1; i >= 0; i--) {
          const dp = this.dustPlumes[i];
          dp.age += dt;
          const t = dp.age / dp.maxAge;
          if (t >= 1.0) {
            this.destructGroup.remove(dp.sp);
            dp.sp.material.dispose();
            this.dustPlumes.splice(i, 1);
            continue;
          }
          dp.vel.multiplyScalar(Math.max(0.1, 1.0 - dt * 1.15));
          dp.sp.position.addScaledVector(dp.vel, dt);
          dp.sp.position.x += dt * 1.6; // leve deriva do vento do deserto
          const sc = THREE.MathUtils.lerp(dp.startScale, dp.endScale, 1.0 - Math.pow(1.0 - t, 2.2));
          dp.sp.scale.set(sc, sc, 1);
          dp.sp.material.rotation += dp.spin * dt;
          const fadeIn = Math.min(1.0, t * 7.0);
          const fadeOut = 1.0 - THREE.MathUtils.smoothstep(t, 0.30, 1.0);
          dp.sp.material.opacity = dp.baseOp * fadeIn * fadeOut;
        }
      }

      // 4) Gotas incandescentes de rocha derretida escorrendo/caindo pelo laser
      if (this.moltenDrops && this.moltenDrops.length) {
        for (let i = this.moltenDrops.length - 1; i >= 0; i--) {
          const md = this.moltenDrops[i];
          md.age += dt;
          md.vel.y -= 26.0 * dt;
          md.mesh.position.addScaledVector(md.vel, dt);
          const gy = this.getHeight(md.mesh.position.x, md.mesh.position.z);
          if (md.mesh.position.y <= gy + 0.06 || md.age >= md.maxAge) {
            this.destructGroup.remove(md.mesh);
            this.moltenDrops.splice(i, 1);
          }
        }
      }

      // 5) Física 100% ATERRADA + CÂMERA LENTA PESADA nos megablocos caindo + QUEBRA EM MAIS PEDAÇOS ao colidir no chão!
      if (this.fallingChunks && this.fallingChunks.length) {
        const sampleMinTrueG = (px, pz, fr) => {
          const d = fr * 0.72;
          return Math.min(
            this.getTrueGroundY(px, pz),
            this.getTrueGroundY(px + fr, pz),
            this.getTrueGroundY(px - fr, pz),
            this.getTrueGroundY(px, pz + fr),
            this.getTrueGroundY(px, pz - fr),
            this.getTrueGroundY(px + d, pz + d),
            this.getTrueGroundY(px - d, pz + d),
            this.getTrueGroundY(px + d, pz - d),
            this.getTrueGroundY(px - d, pz - d)
          );
        };
        for (let i = this.fallingChunks.length - 1; i >= 0; i--) {
          const ch = this.fallingChunks[i];
          ch.age += dt;
          const px = ch.mesh.position.x, pz = ch.mesh.position.z;
          const fr = ch.footR || ch.radius;

          if (!ch.settled) {
            // Câmera lenta pesada nos blocos despencando: começa em 0.48x e acelera até 0.94x (peso real sem parecer flutuando!)
            const slowMul = ch.heavySlowFall
              ? THREE.MathUtils.lerp(ch.fallScale || 0.48, 0.94, Math.min(1.0, ch.age / 1.8))
              : 1.0;
            const effDt = dt * slowMul;
            const grav = ch.heavySlowFall ? 44.0 : 52.0;
            ch.vel.y -= grav * effDt;
            ch.mesh.position.addScaledVector(ch.vel, effDt);
            ch.mesh.rotation.x += ch.angVel.x * effDt;
            ch.mesh.rotation.y += ch.angVel.y * effDt;
            ch.mesh.rotation.z += ch.angVel.z * effDt;

            // Rastro contínuo de poeira e cascalho caindo de cada bloco colossal durante a descida em câmera lenta!
            if (ch.isPrimaryCollapse && ch.heavySlowFall) {
              ch.dustTrailCd = (ch.dustTrailCd || 0) - dt;
              if (ch.dustTrailCd <= 0) {
                ch.dustTrailCd = 0.20 + Math.random() * 0.16;
                this.spawnDustPlume(
                  ch.mesh.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * ch.radius, ch.radius * 0.4, (Math.random() - 0.5) * ch.radius)),
                  new THREE.Vector3(ch.vel.x * 0.15, 0.8 + Math.random() * 1.4, ch.vel.z * 0.15),
                  Math.max(1.6, ch.radius * 0.55), Math.max(6.2, ch.radius * 2.1), 2.2, 0.52, 0xd8aa7e
                );
              }
            }

            const g0 = this.getTrueGroundY(px, pz);
            const minG = sampleMinTrueG(px, pz, fr);
            const restY = minG - ch.radius * 0.24;
            const impactY = minG + ch.radius * 0.08;
            if (ch.mesh.position.y <= impactY) {
              const impactSpd = Math.abs(ch.vel.y);
              ch.bounces++;
              const matSame = ch.chunkMat || (ch.isMolten ? this.moltenChunkMat : this.chunkMat);

              // IMPACTO NO CHÃO -> o bloco pesado ESTILHAÇA E QUEBRA EM MAIS PEDAÇOS mantendo a MESMA textura + cratera + poeira!
              if (ch.canShatter && (impactSpd > 2.6 || ch.isPrimaryCollapse)) {
                const hitPos = new THREE.Vector3(px, g0, pz);
                const impactScale = THREE.MathUtils.clamp(ch.radius * 0.48 + impactSpd * 0.032, 0.85, 3.0);
                if (callbacks && callbacks.onChunkGroundImpact) {
                  callbacks.onChunkGroundImpact(hitPos, impactScale, ch.isMolten);
                }
                const dustN = ch.isPrimaryCollapse ? 6 : 4;
                for (let p = 0; p < dustN; p++) {
                  const da = (p / dustN) * Math.PI * 2 + Math.random() * 0.4;
                  this.spawnDustPlume(
                    hitPos.clone().add(new THREE.Vector3(Math.cos(da) * ch.radius * 0.65, 0.65, Math.sin(da) * ch.radius * 0.65)),
                    new THREE.Vector3(Math.cos(da) * (4.5 + Math.random() * 4.5), 2.8 + Math.random() * 4.6, Math.sin(da) * (4.5 + Math.random() * 4.5)),
                    Math.max(2.4, ch.radius * 1.05), Math.max(10.5, ch.radius * 4.4), 3.1, 0.76, 0xd8aa7e
                  );
                }
                // Quebra em 5-6 pedaços médios (os maiores ainda podem partir novamente!) + chuva de cascalho com a MESMA textura!
                const subCount = ch.isPrimaryCollapse ? (ch.radius > 2.6 ? 6 : 5) : 4;
                const allowSecondBreak = Boolean(ch.isPrimaryCollapse && ch.radius > 2.2 && (ch.shatterDepth || 0) < 1);
                this.spawnDebrisBurst(
                  hitPos.clone().add(new THREE.Vector3(0, ch.radius * 0.34, 0)),
                  new THREE.Vector3(ch.vel.x * 0.05, 0.52, ch.vel.z * 0.05).normalize(),
                  subCount,
                  Math.max(0.32, ch.radius * 0.28),
                  Math.max(0.68, ch.radius * 0.56),
                  9.5 + impactSpd * 0.30,
                  ch.isMolten,
                  allowSecondBreak,
                  matSame,
                  false
                );
                if (ch.isPrimaryCollapse) {
                  this.spawnDebrisBurst(
                    hitPos.clone().add(new THREE.Vector3(0, ch.radius * 0.22, 0)),
                    new THREE.Vector3(0, 0.65, 0),
                    7,
                    Math.max(0.14, ch.radius * 0.10),
                    Math.max(0.32, ch.radius * 0.22),
                    13.0 + impactSpd * 0.35,
                    false,
                    false,
                    matSame,
                    false
                  );
                }
                this.destructGroup.remove(ch.mesh);
                this.fallingChunks.splice(i, 1);
                continue;
              }

              // Quique curto pesado na areia -> depois enterra firmemente na areia real (ZERO flutuação!)
              if (ch.bounces <= 1 && impactSpd > 5.5) {
                ch.mesh.position.y = impactY;
                ch.vel.y = impactSpd * 0.16;
                ch.vel.x *= 0.36;
                ch.vel.z *= 0.36;
                ch.angVel.multiplyScalar(0.40);
                ch.heavySlowFall = false;
              } else {
                ch.vel.set(0, 0, 0);
                ch.angVel.set(0, 0, 0);
                ch.mesh.position.y = restY;
                ch.settled = true;
                ch.heavySlowFall = false;
              }
            }
          } else {
            // Se abrirem um buraco/cratera debaixo de um destroço parado, ele DESCOLA E CAI imediatamente na cratera (ZERO pedra flutuando!)
            const curMinG = sampleMinTrueG(px, pz, fr);
            const curRestY = curMinG - ch.radius * 0.24;
            if (ch.mesh.position.y > curRestY + 0.18 && ch.age <= ch.maxAge - 3.5) {
              ch.settled = false;
              ch.vel.y = -3.0;
            } else if (ch.age > ch.maxAge - 3.5) {
              ch.mesh.position.y -= dt * 0.45;
            }
          }
          if (ch.age >= ch.maxAge) {
            this.destructGroup.remove(ch.mesh);
            this.fallingChunks.splice(i, 1);
          }
        }
      }
    }

    // LOD Dinâmico de Voo: oculta detalhes sub-pixel (espinhos 3cm, grama, arbustos, dunas pequenas) no ar ou longe!
    updateFlightLOD(heroPos, altAboveG, isFlying, speed) {
      const distOrig = heroPos ? Math.hypot(heroPos.x, heroPos.z) : 0;
      const alt = altAboveG || 0;
      const spd = speed || 0;
      const fastFly = Boolean(isFlying && spd > 25);

      const showSpines = alt < 34.0 && distOrig < 210.0 && !fastFly;
      const showGrass  = alt < 58.0 && distOrig < 440.0 && !(fastFly && alt > 22.0);
      const showSmall  = alt < 105.0 && distOrig < 580.0;
      const showCacti  = alt < 250.0 && distOrig < 940.0;
      const showTrees  = alt < 280.0 && distOrig < 1350.0;

      for (let i = 0; i < this._lodSpines.length; i++) this._lodSpines[i].visible = showSpines;
      for (let i = 0; i < this._lodGrass.length; i++) this._lodGrass[i].visible = showGrass;
      for (let i = 0; i < this._lodPears.length; i++) this._lodPears[i].visible = showSmall;
      for (let i = 0; i < this._lodDrifts.length; i++) this._lodDrifts[i].visible = showSmall;
      for (let i = 0; i < this._lodShrubs.length; i++) {
        this._lodShrubs[i].visible = showSmall;
      }
      for (let i = 0; i < this._lodCacti.length; i++) {
        this._lodCacti[i].visible = showCacti;
        this._lodCacti[i].castShadow = alt < 65.0 && distOrig < 380.0;
      }
      for (let i = 0; i < this._lodDeadTrees.length; i++) {
        this._lodDeadTrees[i].visible = showTrees;
        this._lodDeadTrees[i].castShadow = alt < 55.0;
      }
      if (this.mistSprites) {
        const showMist = alt < 165.0;
        for (let i = 0; i < this.mistSprites.length; i++) this.mistSprites[i].sp.visible = showMist;
      }
      if (this.desertBirds) {
        const showBirds = alt < 220.0 && distOrig < 900.0;
        for (let i = 0; i < this.desertBirds.length; i++) this.desertBirds[i].mesh.visible = showBirds;
      }
    }

    update(dt, elapsed, heroPos, stormIntensity, destructCallbacks) {
      if (this.group && !this.group.visible) return;
      if (this.windUniforms) this.windUniforms.uWindTime.value = elapsed;
      if (this.stormUniforms) this.stormUniforms.uStormTime.value = elapsed;
      this.updateDestruction(dt, elapsed, destructCallbacks);

      const hx = heroPos ? heroPos.x : 0;
      const hy = heroPos ? heroPos.y : 0;
      const hz = heroPos ? heroPos.z : 0;
      const st1 = this.stormOrigin;
      const st2 = this.stormOrigin2;
      const dSt1 = st1 ? Math.hypot(hx - st1.x, hz - st1.z) : 9999;
      const dSt2 = st2 ? Math.hypot(hx - st2.x, hz - st2.z) : 9999;
      const minStormDist = Math.min(dSt1, dSt2);
      this._optTick = ((this._optTick || 0) + 1) & 1023;

      // OTIMIZAÇÃO SOLO -> CÉU: pula sprites rasos de névoa e aves quando o herói já subiu alto no voo (hy > 250m)!
      if (hy < 250.0) {
        for (let i = 0; i < this.mistSprites.length; i++) {
          const m = this.mistSprites[i];
          m.sp.position.x = m.baseX + Math.sin(elapsed * m.spd + m.phase) * m.amp;
        }
        if (this.desertBirds && this.desertBirds.length) {
          for (let i = 0; i < this.desertBirds.length; i++) {
            const b = this.desertBirds[i];
            b.ang += b.spd * dt;
            const bx = b.cx + Math.cos(b.ang) * b.rad;
            const bz = b.cz + Math.sin(b.ang) * b.rad;
            const by = b.cy + Math.sin(elapsed * 0.65 + b.flapPhase) * 4.5;
            b.mesh.position.set(bx, by, bz);
            const dirSign = b.spd >= 0 ? 1 : -1;
            const heading = Math.atan2(-Math.sin(b.ang) * dirSign, Math.cos(b.ang) * dirSign);
            b.mesh.rotation.set(0, heading, dirSign * 0.26);
            const flap = 0.72 + 0.34 * Math.sin(elapsed * 4.8 + b.flapPhase);
            b.mesh.scale.set(b.sc, b.sc * flap, b.sc);
          }
        }
      }
      // Nuvens e vórtices da tempestade só atualizam em CPU quando abaixo de 680m e num raio visível!
      if (hy < 680.0 && minStormDist < 2800.0) {
        if (this.stormCloudSprites && this.stormCloudSprites.length) {
          const st = this.stormOrigin;
          const ca = Math.cos(st.angle), sa = Math.sin(st.angle);
          const span = st.halfLen * 2.0;
          const spVis = this.stormUniforms ? this.stormUniforms.uSpaceFade.value : 1.0;
          for (let i = 0; i < this.stormCloudSprites.length; i++) {
            const c = this.stormCloudSprites[i];
            let a = c.baseAlong + elapsed * c.spd;
            a = ((a + st.halfLen) % span + span) % span - st.halfLen;
            const wx = st.x + a * ca - c.across * sa;
            const wz = st.z + a * sa + c.across * ca;
            const edgeFade = 1.0 - THREE.MathUtils.smoothstep(Math.abs(a), st.halfLen * 0.72, st.halfLen);
            c.sp.position.x = wx;
            c.sp.position.z = wz;
            c.sp.material.opacity = c.baseOp * edgeFade * spVis;
          }
        }
        if (this.stormSuctionVortices && this.stormSuctionVortices.length) {
          for (let i = 0; i < this.stormSuctionVortices.length; i++) {
            this.stormSuctionVortices[i].mesh.rotation.y += this.stormSuctionVortices[i].spin * dt;
          }
        }
      }
      // OTIMIZAÇÃO CRÍTICA: 560 filetes (2.800 getHeight/frame) SÓ rodam quando perto da tempestade (<1050m) e abaixo de 310m!
      if (this.stormSuctionStreams && this.stormSuctionData) {
        const spVis = this.stormUniforms ? this.stormUniforms.uSpaceFade.value : 1.0;
        const nearActiveStorm = spVis > 0.02 && hy < 310.0 && minStormDist < 1050.0;
        this.stormSuctionStreams.visible = nearActiveStorm;
        if (nearActiveStorm && (minStormDist < 520.0 || (this._optTick & 1) === 0)) {
          const stepDt = minStormDist < 520.0 ? dt : dt * 2.0;
          const distFade = 1.0 - THREE.MathUtils.smoothstep(minStormDist, 720.0, 1050.0);
          this.stormSuctionMat.opacity = 0.70 * spVis * distFade;
          const pAttr = this.stormSuctionStreams.geometry.attributes.position;
          const arr = pAttr.array;
          const segsPerStream = 5;
          const evalStreamPt = (d, phVal, idxSeed, out) => {
            const pCl = Math.max(0, Math.min(1, phVal));
            const u = 0.30 * pCl + 0.70 * pCl * pCl;
            const orig = d.orig;
            const ca = Math.cos(orig.angle), sa = Math.sin(orig.angle);
            const lx = d.along + Math.sin(elapsed * 1.1 + idxSeed * 0.37 + u * 4.2) * 18.0 * (1.0 - u * 0.6);
            const lz = d.side * (1.0 - u) * 530.0;
            const wx = orig.x + lx * ca + lz * sa;
            const wz = orig.z + (orig === this.stormOrigin ? 185 : 0) - lx * sa + lz * ca;
            const gy = this.getHeight(wx, wz);
            const climb = u > 0.56 ? Math.pow((u - 0.56) / 0.44, 2.5) * (135.0 + d.hBias * 75.0) : 0.0;
            const wy = gy + 1.1 + d.hBias * 3.8 + climb;
            out[0] = wx; out[1] = wy; out[2] = wz;
          };
          const ptA = [0, 0, 0], ptB = [0, 0, 0];
          for (let i = 0; i < this.stormSuctionData.length; i++) {
            const d = this.stormSuctionData[i];
            d.phase = (d.phase + d.spd * stepDt) % 1.0;
            const headP = d.phase;
            const tailP = Math.max(0.0, headP - d.lenSpan);
            evalStreamPt(d, tailP, i, ptA);
            for (let sg = 0; sg < segsPerStream; sg++) {
              const pNext = tailP + ((sg + 1) / segsPerStream) * (headP - tailP);
              evalStreamPt(d, pNext, i, ptB);
              const k = (i * segsPerStream + sg) * 6;
              arr[k]     = ptA[0]; arr[k + 1] = ptA[1]; arr[k + 2] = ptA[2];
              arr[k + 3] = ptB[0]; arr[k + 4] = ptB[1]; arr[k + 5] = ptB[2];
              ptA[0] = ptB[0]; ptA[1] = ptB[1]; ptA[2] = ptB[2];
            }
          }
          pAttr.needsUpdate = true;
        }
      }
      // Ventania forte em espiral de areia puxada das dunas reais ao redor do player e do tornado mais próximo!
      if (this.stormWindPoints && heroPos) {
        const sI = THREE.MathUtils.clamp(stormIntensity || 0, 0, 1);
        this.stormWindMat.opacity = Math.min(0.86, sI * 0.90);
        this.stormWindPoints.visible = sI > 0.015;
        if (sI > 0.015) {
          // Acha o tornado mais próximo do herói para puxar partículas de areia das dunas em espiral para cima!
          let nearV = null, nearD2 = 1e9;
          if (this.stormSuctionVortices) {
            for (let v = 0; v < this.stormSuctionVortices.length; v++) {
              const tv = this.stormSuctionVortices[v];
              const d2 = (tv.x - heroPos.x) * (tv.x - heroPos.x) + (tv.z - heroPos.z) * (tv.z - heroPos.z);
              if (d2 < nearD2) { nearD2 = d2; nearV = tv; }
            }
          }
          const nearTorn = nearV && nearD2 < 260 * 260;
          const pAttr = this.stormWindPoints.geometry.attributes.position;
          const arr = pAttr.array;
          const gust = 1.0 + 0.42 * Math.sin(elapsed * 2.8) + 0.25 * Math.cos(elapsed * 6.4);
          const vxBase = 48.0 * gust * dt;
          const vzBase = 24.0 * gust * dt;
          const cx = heroPos.x, cy = heroPos.y, cz = heroPos.z;
          for (let i = 0; i < pAttr.count; i++) {
            const k = i * 3;
            let x = arr[k], y = arr[k + 1], z = arr[k + 2];
            if (nearTorn && (i & 1) === 0) {
              // Metade das partículas acompanha a sucção real do tornado mais próximo, subindo em espiral do chão!
              const tx = x - nearV.x, tz = z - nearV.z;
              const dist = Math.hypot(tx, tz) + 0.5;
              const sDir = nearV.spinDir || 1;
              const tang = (24.0 + 36.0 * sI) * dt / Math.max(8.0, dist * 0.22);
              const pull = 12.0 * dt;
              x += (-tz / dist) * tang * sDir - (tx / dist) * pull;
              z += ( tx / dist) * tang * sDir - (tz / dist) * pull;
              y += (4.5 + 14.0 * Math.max(0, 1.0 - dist / 90.0)) * dt;
            } else {
              const dx = x - cx, dz = z - cz;
              const swirl = 0.85 * dt * sI;
              x += vxBase - dz * swirl;
              y += (3.2 * sI + Math.sin(elapsed * 5.2 + i) * 2.6) * dt;
              z += vzBase + dx * swirl;
            }
            if (x - cx > 34 || x - cx < -34 || z - cz > 34 || z - cz < -34 || y - cy > 26 || y - cy < -10) {
              x = cx + (((i * 0.754877) % 1) - 0.5) * 64;
              z = cz + (((i * 0.569840 + elapsed * 0.13) % 1) - 0.5) * 64;
              const gy = this.getHeight(x, z);
              y = Math.max(gy + 0.35, cy - 6) + (((i * 0.6180339) % 1) * 18);
            }
            arr[k] = x; arr[k + 1] = y; arr[k + 2] = z;
          }
          pAttr.needsUpdate = true;
        }
      }
    }
  }

  window.DesertWorldBuilder = DesertWorldBuilder;
})();
