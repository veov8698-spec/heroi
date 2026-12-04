// =========================================================================
// MOTOR DE FÍSICA DE TECIDO VERLET PARA CAPA 3D COM COLISÃO COMPLETA
// - Pinos perfeitamente soldados aos ombros/capuz via skinning da Skeleton
// - 13 cápsulas dinâmicas atualizadas a cada frame (Torso, Quadril, Coxas,
//   Canelas, Pés/Botas, Braços e Antebraços) + Plano do Solo + Guarda Traseira
// - Vento natural da ilha + Arrasto aerodinâmico proporcional à velocidade
//   (Idle -> Andar -> Correr -> Voo Lento -> Voo Superman + Curvas!)
// =========================================================================
(function () {
  'use strict';

  const _v0 = new THREE.Vector3();
  const _v1 = new THREE.Vector3();
  const _v2 = new THREE.Vector3();
  const _v3 = new THREE.Vector3();
  const _ab = new THREE.Vector3();
  const _ap = new THREE.Vector3();
  const _closest = new THREE.Vector3();
  const _push = new THREE.Vector3();
  const _skinMat = new THREE.Matrix4();
  const _boneMat = new THREE.Matrix4();

  class CapeClothSim {
    constructor(scene, heroModel, capeSkinnedMesh) {
      this.scene = scene;
      this.heroModel = heroModel;
      this.srcSkinned = capeSkinnedMesh;
      this.skeleton = capeSkinnedMesh.skeleton;
      this.bindMatrix = capeSkinnedMesh.bindMatrix.clone();
      this.bindMatrixInverse = capeSkinnedMesh.bindMatrixInverse.clone();

      const srcGeo = capeSkinnedMesh.geometry;
      const posAttr = srcGeo.attributes.position;
      const idxAttr = srcGeo.index;
      const skinIdx = srcGeo.attributes.skinIndex;
      const skinWgt = srcGeo.attributes.skinWeight;
      const colAttr = srcGeo.attributes.color; // COLOR_0.r = ClothPin freedom [0..1]

      this.vertCount = posAttr.count;
      this.restPos = new Float32Array(posAttr.array.length);
      this.restPos.set(posAttr.array);

      this.skinIdx = skinIdx ? new Uint16Array(skinIdx.array) : null;
      this.skinWgt = skinWgt ? new Float32Array(skinWgt.array) : null;

      // Lê peso de liberdade [0 = fixado nos ombros/cinto, 1 = ponta livre] (R), saia frontal da cintura (G) e capuz (B)
      this.freedom = new Float32Array(this.vertCount);
      this.isWaistSkirt = new Uint8Array(this.vertCount);
      this.isHoodCloth = new Uint8Array(this.vertCount);
      for (let i = 0; i < this.vertCount; i++) {
        let f = 0.0;
        let g = 0.0;
        let b = 0.0;
        if (colAttr) {
          let rawR = colAttr.getX(i);
          let rawG = colAttr.getY(i);
          let rawB = colAttr.getZ(i);
          if (colAttr.array instanceof Uint16Array) { rawR /= 65535.0; rawG /= 65535.0; rawB /= 65535.0; }
          else if (colAttr.array instanceof Uint8Array) { rawR /= 255.0; rawG /= 255.0; rawB /= 255.0; }
          else if (rawR > 255.0 || rawG > 255.0 || rawB > 255.0) { rawR /= 65535.0; rawG /= 65535.0; rawB /= 65535.0; }
          else if (rawR > 1.01 || rawG > 1.01 || rawB > 1.01) { rawR /= 255.0; rawG /= 255.0; rawB /= 255.0; }
          f = rawR;
          g = rawG;
          b = rawB;
        }
        this.freedom[i] = f < 0.015 ? 0.0 : THREE.MathUtils.clamp(f, 0.0, 1.0);
        this.isWaistSkirt[i] = g > 0.35 ? 1 : 0;
        this.isHoodCloth[i] = b > 0.35 ? 1 : 0;
      }

      // Clona geometria para uma Mesh dedicada em Espaço Mundial (zero conflito com GPU skinning!)
      this.geo = srcGeo.clone();
      // Remove color attribute da visualização para o material não multiplicar o albedo por cinza!
      if (this.geo.attributes.color) {
        this.geo.deleteAttribute('color');
      }
      if (this.geo.attributes.skinIndex) this.geo.deleteAttribute('skinIndex');
      if (this.geo.attributes.skinWeight) this.geo.deleteAttribute('skinWeight');
      // Atributo aCapeFree [0 nos ombros .. 1 na ponta] para transição de iluminação 100% sem costura com o traje!
      this.geo.setAttribute('aCapeFree', new THREE.BufferAttribute(new Float32Array(this.freedom), 1));

      const matSrc = Array.isArray(capeSkinnedMesh.material) ? capeSkinnedMesh.material[0] : capeSkinnedMesh.material;
      this.material = matSrc ? matSrc.clone() : new THREE.MeshStandardMaterial({ color: 0x331111, roughness: 0.72 });
      this.material.vertexColors = false;
      this.material.side = THREE.DoubleSide;
      this.material.skinning = false;

      // Iluminação PBR UNIFICADA da Capa & Panos do Traje (ZERO divisão de cor entre ombros e capa + frente/verso coerentes + Morph de Sangue!)
      if (!(this.material.name || '').includes('Hero_Hood_Interior')) {
        const sunDir = new THREE.Vector3(0.46, 0.28, 0.842).normalize();
        const morphU = window.__SUIT_MORPH_UNIFORMS__ || { uMorphProg: { value: 0 }, uMorphTime: { value: 0 } };
        this.material.customProgramCacheKey = () => 'hero_cape_unified_v55';
        this.material.onBeforeCompile = (shader) => {
          shader.uniforms.uCapeSunDir = { value: sunDir };
          shader.uniforms.uMorphProg = morphU.uMorphProg;
          shader.uniforms.uMorphTime = morphU.uMorphTime;
          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              '#include <common>\nattribute float aCapeFree;\nuniform float uMorphProg;\nuniform float uMorphTime;\nvarying vec3 vCapeWorldPos;\nvarying vec3 vCapeWorldNorm;\nvarying float vCapeFree;'
            )
            .replace(
              '#include <begin_vertex>',
              [
                '#include <begin_vertex>',
                'vCapeFree = aCapeFree;',
                'if (uMorphProg > 0.01) {',
                '  float mWave = sin(transformed.y * 14.0 - uMorphTime * 15.0 + atan(transformed.z, transformed.x) * 3.0);',
                '  transformed += objectNormal * (mWave * 0.035 * uMorphProg);',
                '}',
                'vec4 capeWp = modelMatrix * vec4(transformed, 1.0);',
                'vCapeWorldPos = capeWp.xyz;',
                'vCapeWorldNorm = normalize(mat3(modelMatrix) * objectNormal);',
              ].join('\n')
            );
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              [
                '#include <common>',
                'uniform vec3 uCapeSunDir;',
                'uniform float uMorphProg;',
                'uniform float uMorphTime;',
                'varying vec3 vCapeWorldPos;',
                'varying vec3 vCapeWorldNorm;',
                'varying float vCapeFree;',
                'float cmHash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }',
                'float cmNoise(vec3 p){',
                '  vec3 i = floor(p); vec3 f = fract(p); vec3 u = f*f*(3.0-2.0*f);',
                '  float a = mix(mix(cmHash(i), cmHash(i+vec3(1,0,0)), u.x), mix(cmHash(i+vec3(0,1,0)), cmHash(i+vec3(1,1,0)), u.x), u.y);',
                '  float b = mix(mix(cmHash(i+vec3(0,0,1)), cmHash(i+vec3(1,0,1)), u.x), mix(cmHash(i+vec3(0,1,1)), cmHash(i+vec3(1,1,1)), u.x), u.y);',
                '  return mix(a, b, u.z);',
                '}',
              ].join('\n')
            )
            .replace(
              '#include <map_fragment>',
              [
                '#include <map_fragment>',
                // Mesmo contraste/AO PBR do restante do traje (elimina 100% a diferença de cor entre ombros e capa!)
                'float capeLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));',
                'diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.02, 0.32, capeLuma));',
                'if (uMorphProg > 0.01) {',
                '  float bSwirl = cmNoise(vCapeWorldPos * 4.5 + vec3(sin(uMorphTime * 4.0), -uMorphTime * 3.2, cos(uMorphTime * 4.0)));',
                '  float bMask = smoothstep(0.10, 0.85, uMorphProg * 1.25 + (bSwirl - 0.5) * 0.55);',
                '  vec3 bloodCol = mix(vec3(0.14, 0.004, 0.006), vec3(0.62, 0.02, 0.025), bSwirl);',
                '  diffuseColor.rgb = mix(diffuseColor.rgb, bloodCol, clamp(bMask * uMorphProg * 1.15, 0.0, 1.0));',
                '}',
              ].join('\n')
            )
            .replace(
              '#include <roughnessmap_fragment>',
              [
                '#include <roughnessmap_fragment>',
                'if (uMorphProg > 0.01) roughnessFactor = mix(roughnessFactor, 0.08, clamp(uMorphProg * 1.2, 0.0, 1.0));',
              ].join('\n')
            )
            .replace(
              '#include <dithering_fragment>',
              [
                'vec3 cViewW = normalize(cameraPosition - vCapeWorldPos);',
                // Normal orientada corretamente tanto na frente quanto atrás do pano (DoubleSide consistente sem cortes!)
                'vec3 cNormW = normalize(gl_FrontFacing ? vCapeWorldNorm : -vCapeWorldNorm);',
                'float ndvC = clamp(dot(cNormW, cViewW), 0.0, 1.0);',
                'float edgeGrazing = pow(max(1.0 - ndvC, 0.0001), 3.4);',
                'float sunFaceC = clamp(dot(cNormW, uCapeSunDir) * 0.55 + 0.45, 0.0, 1.0);',
                // Rim solar suave coerente com o traje, suavizado junto aos ombros (vCapeFree) -> ZERO faixa marrom chapada ou divisão!
                'float seamSmooth = smoothstep(0.0, 0.32, vCapeFree);',
                'float rimGold = edgeGrazing * sunFaceC * (0.14 + 0.12 * seamSmooth);',
                'gl_FragColor.rgb += vec3(1.0, 0.74, 0.44) * rimGold;',
                // Brilho líquido carmesim vivo durante a transformação de sangue em espiral!
                'if (uMorphProg > 0.01) {',
                '  vec3 cHalf = normalize(cViewW + uCapeSunDir);',
                '  float wetSp = pow(max(dot(cNormW, cHalf), 0.0), 36.0) * uMorphProg;',
                '  gl_FragColor.rgb += vec3(0.85, 0.06, 0.08) * edgeGrazing * uMorphProg * 0.55 + vec3(1.0, 0.55, 0.50) * wetSp * 0.75;',
                '}',
                '#include <dithering_fragment>',
              ].join('\n')
            );
        };
        this.material.needsUpdate = true;
      }

      this.mesh = new THREE.Mesh(this.geo, this.material);
      this.mesh.name = 'Hero_Cape_Dynamic_Cloth';
      this.mesh.castShadow = true;
      this.mesh.receiveShadow = true;
      this.mesh.frustumCulled = false;
      this.scene.add(this.mesh);

      // Oculta o SkinnedMesh original (ele continua na cena só para referência de matrizes, invisível)
      capeSkinnedMesh.visible = false;

      // Arrays de estado Verlet em Espaço Mundial
      this.curPos = new Float32Array(this.vertCount * 3);
      this.prevPos = new Float32Array(this.vertCount * 3);
      this.refPos = new Float32Array(this.vertCount * 3);

      // Mapa de deduplicação espacial (vértices com UV split na mesma posição física precisam mover juntos!)
      this.weldMaster = new Int32Array(this.vertCount);
      this.uniqueVerts = [];
      const spatialMap = new Map();
      for (let i = 0; i < this.vertCount; i++) {
        const kx = Math.round(this.restPos[i * 3] * 1000);
        const ky = Math.round(this.restPos[i * 3 + 1] * 1000);
        const kz = Math.round(this.restPos[i * 3 + 2] * 1000);
        const key = `${kx}_${ky}_${kz}`;
        if (spatialMap.has(key)) {
          const master = spatialMap.get(key);
          this.weldMaster[i] = master;
          // Se qualquer duplicata for pinada, trava o vértice mestre!
          if (this.freedom[i] === 0.0) this.freedom[master] = 0.0;
          if (this.isWaistSkirt[i]) this.isWaistSkirt[master] = 1;
          if (this.isHoodCloth[i]) this.isHoodCloth[master] = 1;
        } else {
          spatialMap.set(key, i);
          this.weldMaster[i] = i;
          this.uniqueVerts.push(i);
        }
      }

      // Constrói restrições estruturais (arestas dos triângulos) + molas de dobra (2-hop) nos vértices únicos
      const edgeSet = new Set();
      const edgesA = [];
      const edgesB = [];
      const edgesLen = [];
      const adj = new Map();

      const addEdge = (uRaw, vRaw) => {
        const u = this.weldMaster[uRaw];
        const v = this.weldMaster[vRaw];
        if (u === v) return;
        const a = u < v ? u : v;
        const b = u < v ? v : u;
        const k = a * 65536 + b;
        if (edgeSet.has(k)) return;
        edgeSet.add(k);
        if (this.freedom[a] === 0 && this.freedom[b] === 0) return;

        const dx = this.restPos[b * 3] - this.restPos[a * 3];
        const dy = this.restPos[b * 3 + 1] - this.restPos[a * 3 + 1];
        const dz = this.restPos[b * 3 + 2] - this.restPos[a * 3 + 2];
        const len = Math.hypot(dx, dy, dz);
        if (len < 1e-5) return;
        edgesA.push(a);
        edgesB.push(b);
        edgesLen.push(len);

        if (!adj.has(a)) adj.set(a, []);
        if (!adj.has(b)) adj.set(b, []);
        adj.get(a).push(b);
        adj.get(b).push(a);
      };

      if (idxAttr) {
        for (let t = 0; t < idxAttr.count; t += 3) {
          const i0 = idxAttr.getX(t);
          const i1 = idxAttr.getX(t + 1);
          const i2 = idxAttr.getX(t + 2);
          addEdge(i0, i1);
          addEdge(i1, i2);
          addEdge(i2, i0);
        }
      } else {
        for (let t = 0; t < this.vertCount; t += 3) {
          addEdge(t, t + 1);
          addEdge(t + 1, t + 2);
          addEdge(t + 2, t);
        }
      }

      // Molas de dobra suaves (2-hop) para dar volume orgânico à capa sem dobrar em papel fino
      const bendA = [];
      const bendB = [];
      const bendLen = [];
      adj.forEach((nbs, center) => {
        if (nbs.length >= 2) {
          const lim = Math.min(nbs.length, 6);
          for (let i = 0; i < lim; i++) {
            for (let j = i + 1; j < lim; j++) {
              const a = nbs[i] < nbs[j] ? nbs[i] : nbs[j];
              const b = nbs[i] < nbs[j] ? nbs[j] : nbs[i];
              const k = a * 65536 + b;
              if (edgeSet.has(k)) continue;
              edgeSet.add(k);
              if (this.freedom[a] === 0 && this.freedom[b] === 0) continue;
              const dx = this.restPos[b * 3] - this.restPos[a * 3];
              const dy = this.restPos[b * 3 + 1] - this.restPos[a * 3 + 1];
              const dz = this.restPos[b * 3 + 2] - this.restPos[a * 3 + 2];
              const len = Math.hypot(dx, dy, dz);
              if (len > 0.01 && len < 0.28) {
                bendA.push(a);
                bendB.push(b);
                bendLen.push(len);
              }
            }
          }
        }
      });

      this.edgesA = new Int32Array(edgesA);
      this.edgesB = new Int32Array(edgesB);
      this.edgesLen = new Float32Array(edgesLen);
      this.bendA = new Int32Array(bendA);
      this.bendB = new Int32Array(bendB);
      this.bendLen = new Float32Array(bendLen);

      // Pré-calcula âncora pinada e distância GEODÉSICA real ao longo das arestas SEPARADA por zona (capa traseira NUNCA ancora no cinto/capuz!)
      this.anchorIdx = new Int32Array(this.vertCount);
      this.anchorDist = new Float32Array(this.vertCount);
      for (let i = 0; i < this.vertCount; i++) { this.anchorIdx[i] = i; this.anchorDist[i] = 0.0; }

      // Constrói mapa de vizinhos com comprimento de aresta em repouso para Dijkstra geodésico por zona
      const weightedAdj = new Map();
      for (let e = 0; e < edgesA.length; e++) {
        const a = edgesA[e], b = edgesB[e], l = edgesLen[e];
        if (!weightedAdj.has(a)) weightedAdj.set(a, []);
        if (!weightedAdj.has(b)) weightedAdj.set(b, []);
        weightedAdj.get(a).push([b, l]);
        weightedAdj.get(b).push([a, l]);
      }

      const zoneOf = (ui) => (this.isHoodCloth[ui] ? 2 : (this.isWaistSkirt[ui] ? 1 : 0));
      for (let zone = 0; zone <= 2; zone++) {
        const distMap = new Map();
        const rootMap = new Map();
        const queue = [];
        for (let k = 0; k < this.uniqueVerts.length; k++) {
          const ui = this.uniqueVerts[k];
          if (zoneOf(ui) === zone && this.freedom[ui] === 0.0) {
            distMap.set(ui, 0.0);
            rootMap.set(ui, ui);
            queue.push(ui);
          }
        }
        // Relaxamento Bellman-Ford / SPFA leve na malha da capa (<1500 vértices -> <1ms no load!)
        let head = 0;
        const inQ = new Set(queue);
        while (head < queue.length) {
          const u = queue[head++];
          inQ.delete(u);
          const du = distMap.get(u);
          const ru = rootMap.get(u);
          const nbs = weightedAdj.get(u);
          if (!nbs) continue;
          for (let j = 0; j < nbs.length; j++) {
            const v = nbs[j][0];
            if (zoneOf(v) !== zone) continue;
            const nd = du + nbs[j][1];
            const prevD = distMap.has(v) ? distMap.get(v) : 1e9;
            if (nd + 1e-4 < prevD) {
              distMap.set(v, nd);
              rootMap.set(v, ru);
              if (!inQ.has(v)) { inQ.add(v); queue.push(v); }
            }
          }
        }
        distMap.forEach((d, ui) => {
          this.anchorIdx[ui] = rootMap.get(ui);
          this.anchorDist[ui] = d;
        });
      }

      // Mapeia ossos do corpo para construir 15 cápsulas dinâmicas de colisão (Three.js GLTFLoader remove ':' de 'mixamorig:Hips' -> 'mixamorigHips'!)
      this.bonesByName = {};
      if (this.skeleton && this.skeleton.bones) {
        this.skeleton.bones.forEach((b) => {
          this.bonesByName[b.name] = b;
          const clean = b.name.split(':').pop().replace(/^mixamorig[\d_:]*/i, '');
          if (clean) this.bonesByName[clean] = b;
        });
      }

      // Cápsulas anatômicas enxutas (impedem atravessar o corpo SEM estufar ou travar a fluidez da capa!)
      this.capsuleSpecs = [
        { a: 'Head',          b: 'Neck',          r: 0.112, rear: true },
        { a: 'Spine2',        b: 'Spine1',        r: 0.136, rear: true },
        { a: 'Spine1',        b: 'Hips',          r: 0.130, rear: true },
        { a: 'Hips',          b: 'LeftUpLeg',     r: 0.122, rear: true },
        { a: 'Hips',          b: 'RightUpLeg',    r: 0.122, rear: true },
        { a: 'LeftUpLeg',     b: 'LeftLeg',       r: 0.106, rear: true },
        { a: 'RightUpLeg',    b: 'RightLeg',      r: 0.106, rear: true },
        { a: 'LeftLeg',       b: 'LeftFoot',      r: 0.090, rear: true },
        { a: 'RightLeg',      b: 'RightFoot',     r: 0.090, rear: true },
        { a: 'LeftFoot',      b: 'LeftToeBase',   r: 0.084, rear: false },
        { a: 'RightFoot',     b: 'RightToeBase',  r: 0.084, rear: false },
        { a: 'LeftArm',       b: 'LeftForeArm',   r: 0.094, rear: false },
        { a: 'RightArm',      b: 'RightForeArm',  r: 0.094, rear: false },
        { a: 'LeftForeArm',   b: 'LeftHand',      r: 0.082, rear: false },
        { a: 'RightForeArm',  b: 'RightHand',     r: 0.082, rear: false },
      ];
      this.liveCapsules = this.capsuleSpecs.map(() => ({
        ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, r: 0.15, rear: true, valid: false
      }));

      this.boneMatrices = [];
      this.initialized = false;
      this.lastHeroPos = new THREE.Vector3();
      this.time = 0;
    }

    getMaterial() {
      return this.material;
    }

    computeSkinnedWorldRefs() {
      this.srcSkinned.updateMatrixWorld(true);
      this.skeleton.update();

      const bones = this.skeleton.bones;
      const invs = this.skeleton.boneInverses;
      const nBones = bones.length;
      while (this.boneMatrices.length < nBones) {
        this.boneMatrices.push(new THREE.Matrix4());
      }
      // worldBoneMat[b] = bones[b].matrixWorld * boneInverses[b] * bindMatrix
      for (let b = 0; b < nBones; b++) {
        this.boneMatrices[b].multiplyMatrices(bones[b].matrixWorld, invs[b]).multiply(this.bindMatrix);
      }

      const worldScale = this.srcSkinned.matrixWorld.getMaxScaleOnAxis();
      this.restScale = worldScale > 0.001 ? worldScale : 1.0;

      const uList = this.uniqueVerts;
      for (let k = 0; k < uList.length; k++) {
        const i = uList[k];
        const rx = this.restPos[i * 3];
        const ry = this.restPos[i * 3 + 1];
        const rz = this.restPos[i * 3 + 2];

        let wx = 0, wy = 0, wz = 0;
        if (this.skinIdx && this.skinWgt) {
          const base = i * 4;
          for (let j = 0; j < 4; j++) {
            const w = this.skinWgt[base + j];
            if (w <= 0.0001) continue;
            const bi = this.skinIdx[base + j];
            const e = this.boneMatrices[bi].elements;
            wx += (e[0] * rx + e[4] * ry + e[8] * rz + e[12]) * w;
            wy += (e[1] * rx + e[5] * ry + e[9] * rz + e[13]) * w;
            wz += (e[2] * rx + e[6] * ry + e[10] * rz + e[14]) * w;
          }
        } else {
          _v0.set(rx, ry, rz).applyMatrix4(this.srcSkinned.matrixWorld);
          wx = _v0.x; wy = _v0.y; wz = _v0.z;
        }
        this.refPos[i * 3] = wx;
        this.refPos[i * 3 + 1] = wy;
        this.refPos[i * 3 + 2] = wz;
      }
    }

    updateLiveCapsules() {
      for (let i = 0; i < this.capsuleSpecs.length; i++) {
        const sp = this.capsuleSpecs[i];
        const bA = this.bonesByName[sp.a];
        const bB = this.bonesByName[sp.b];
        const cap = this.liveCapsules[i];
        if (!bA || !bB) {
          cap.valid = false;
          continue;
        }
        _v0.setFromMatrixPosition(bA.matrixWorld);
        _v1.setFromMatrixPosition(bB.matrixWorld);
        cap.ax = _v0.x; cap.ay = _v0.y; cap.az = _v0.z;
        cap.bx = _v1.x; cap.by = _v1.y; cap.bz = _v1.z;
        cap.r = sp.r;
        cap.rear = sp.rear;
        cap.leg = /(UpLeg|Leg)$/.test(sp.a) && sp.a !== 'Hips';
        cap.valid = true;
      }
    }

    resetToPose(heroPos) {
      this.computeSkinnedWorldRefs();
      this.curPos.set(this.refPos);
      this.prevPos.set(this.refPos);
      this.lastHeroPos.copy(heroPos);
      this.smoothVel = new THREE.Vector3();
      this.smoothLaser = 0;
      this.smoothCurve = 0;
      this.initialized = true;
      this.writeGeometry();
    }

    // Impulso físico SUAVE e orgânico na capa (sem chicotadas bruscas ou dobras secas!)
    triggerImpulse(upwardStrength, backStrength, heroForward) {
      if (!this.initialized) return;
      const bx = heroForward ? -heroForward.x : 0;
      const bz = heroForward ? -heroForward.z : 1;
      const upClamped = THREE.MathUtils.clamp(upwardStrength, -6.5, 9.5);
      const bkClamped = THREE.MathUtils.clamp(backStrength, -5.5, 7.5);
      const uList = this.uniqueVerts;
      for (let k = 0; k < uList.length; k++) {
        const i = uList[k];
        const fr = this.freedom[i];
        if (fr <= 0.02 || this.isHoodCloth[i] === 1) continue;
        const idx = i * 3;
        // Curva suave fr*fr -> base próxima aos ombros quase não sofre tranco, ponta flutua fluida!
        const mul = (this.isWaistSkirt[i] === 1 ? 0.22 : 0.62) * (0.15 + 0.85 * fr * fr);
        this.prevPos[idx]     -= bx * bkClamped * mul * 0.014;
        this.prevPos[idx + 1] -= upClamped * mul * 0.014;
        this.prevPos[idx + 2] -= bz * bkClamped * mul * 0.014;
      }
    }

    update(dt, heroPos, heroVel, heroForward, heroRight, groundY, isFlying, flightCurve, laserIntensity) {
      if (!this.mesh || !this.mesh.visible) return;
      this.time += dt;

      this.computeSkinnedWorldRefs();
      this.updateLiveCapsules();

      // Se teletransportou muito rápido (ex: tecla R ou troca de animação instantânea), reseta suavemente sem explodir
      const moveJump = heroPos.distanceTo(this.lastHeroPos);
      if (!this.initialized || moveJump > 4.5) {
        this.resetToPose(heroPos);
        return;
      }
      this.lastHeroPos.copy(heroPos);

      // Filtra suavemente velocidade, curva e laser -> ELIMINA 100% dos trancos e movimentos bruscos da capa/panos!
      if (!this.smoothVel) this.smoothVel = new THREE.Vector3();
      const velAlpha = 1 - Math.exp(-5.2 * dt);
      this.smoothVel.lerp(heroVel, velAlpha);
      this.smoothLaser = THREE.MathUtils.lerp(this.smoothLaser || 0, laserIntensity || 0, 1 - Math.exp(-4.5 * dt));
      this.smoothCurve = THREE.MathUtils.lerp(this.smoothCurve || 0, flightCurve || 0, 1 - Math.exp(-4.8 * dt));
      const laserPwr = this.smoothLaser;
      const smCurve = this.smoothCurve;
      const sv = this.smoothVel;

      const speed = sv.length();
      // Direção aerodinâmica real 3D: no voo rápido acompanha suavemente o fluxo contrário à velocidade 3D!
      let backX = -heroForward.x;
      let backY = -heroForward.y;
      let backZ = -heroForward.z;
      if (isFlying && speed > 4.5) {
        const invS = 1.0 / speed;
        const fBlend = THREE.MathUtils.clamp((speed - 4.5) / 16.0, 0.0, 0.88);
        backX = THREE.MathUtils.lerp(backX, -sv.x * invS, fBlend);
        backY = THREE.MathUtils.lerp(backY, -sv.y * invS, fBlend);
        backZ = THREE.MathUtils.lerp(backZ, -sv.z * invS, fBlend);
        const bl = Math.hypot(backX, backY, backZ) || 1.0;
        backX /= bl; backY /= bl; backZ /= bl;
      }

      // Vento natural, fluido e solto (ondas longas e sedosas, SEM dobras rígidas nem vibração dura!)
      const speedNorm = THREE.MathUtils.clamp(speed / 13.0, 0.0, 4.0);
      const runFrac = !isFlying ? THREE.MathUtils.clamp((speed - 2.8) / 7.2, 0.0, 1.0) : 0.0;
      const superFrac = isFlying ? THREE.MathUtils.clamp((speed - 20.0) / 26.0, 0.0, 1.0) : 0.0;
      const laserWind = laserPwr * 11.5;

      const breezeBase = (isFlying
        ? (4.2 + Math.min(speed * 0.34, 13.5) + superFrac * 6.0)
        : (1.5 + speed * 0.48 + runFrac * 3.0)) + laserWind * 0.65;
      const waveAmp = (isFlying
        ? (2.6 + Math.min(speed * 0.11, 3.8) + superFrac * 2.4)
        : (1.05 + speed * 0.20 + runFrac * 1.45)) + laserPwr * 2.8;
      const waveFreq = (isFlying
        ? (4.1 + Math.min(speed * 0.10, 4.8) + superFrac * 2.0)
        : (2.0 + speed * 0.28 + runFrac * 1.25)) + laserPwr * 2.8;

      // Arrasto suave oposto à velocidade filtrada (sem esticões bruscos ao virar!)
      const dragScale = isFlying ? 0.38 : 0.44;
      const dragX = THREE.MathUtils.clamp(-sv.x * dragScale, -16, 16);
      const dragY = THREE.MathUtils.clamp(-sv.y * dragScale, -12, 12);
      const dragZ = THREE.MathUtils.clamp(-sv.z * dragScale, -16, 16);

      // Impulso lateral suave nas curvas de voo
      const curveSwing = (isFlying ? -smCurve * (4.6 + speed * 0.16) : 0);

      // 3 substeps com amortecimento sedoso e caimento natural
      const subSteps = 3;
      const subDt = Math.min(dt, 0.033) / subSteps;
      const dt2 = subDt * subDt;
      const damping = isFlying ? 0.958 : (runFrac > 0.3 ? 0.946 : 0.942);
      const gravityY = isFlying ? (speed > 14 ? -3.4 : -6.8) : (-15.8 + runFrac * 3.8);

      const uList = this.uniqueVerts;
      const nU = uList.length;

      // Posição do centro do quadril para referência de plano traseiro anti-clipping
      const hipsBone = this.bonesByName['Hips'] || this.bonesByName['Spine'];
      let hipX = heroPos.x, hipY = heroPos.y + 0.95, hipZ = heroPos.z;
      if (hipsBone) {
        _v2.setFromMatrixPosition(hipsBone.matrixWorld);
        hipX = _v2.x; hipY = _v2.y; hipZ = _v2.z;
      }

      for (let step = 0; step < subSteps; step++) {
        // 1) Integração Verlet + Vento + Gravidade + Arrasto
        for (let k = 0; k < nU; k++) {
          const i = uList[k];
          const fr = this.freedom[i];
          const idx = i * 3;
          if (fr === 0.0) {
            this.curPos[idx]     = this.refPos[idx];
            this.curPos[idx + 1] = this.refPos[idx + 1];
            this.curPos[idx + 2] = this.refPos[idx + 2];
            this.prevPos[idx]     = this.refPos[idx];
            this.prevPos[idx + 1] = this.refPos[idx + 1];
            this.prevPos[idx + 2] = this.refPos[idx + 2];
            continue;
          }

          const cx = this.curPos[idx];
          const cy = this.curPos[idx + 1];
          const cz = this.curPos[idx + 2];

          let vx = (cx - this.prevPos[idx]) * damping;
          let vy = (cy - this.prevPos[idx + 1]) * damping;
          let vz = (cz - this.prevPos[idx + 2]) * damping;

          // Limita velocidade máxima por substep -> movimentos sempre fluidos e naturais (zero estalo brusco!)
          const vMag = Math.hypot(vx, vy, vz);
          if (vMag > 0.15) {
            const sc = 0.15 / vMag;
            vx *= sc; vy *= sc; vz *= sc;
          }

          this.prevPos[idx] = cx;
          this.prevPos[idx + 1] = cy;
          this.prevPos[idx + 2] = cz;

          // Ondas viajantes orgânicas longas e fluidas + chicoteio insano (seguro!) dentro do tornado!
          const isSkirt = this.isWaistSkirt[i] === 1;
          const isHood = this.isHoodCloth[i] === 1;
          const turb = this.stormTurbulence || 0;
          const effFreq = waveFreq + turb * 16.5;
          const effAmp  = waveAmp + turb * 15.5;
          const phase1 = this.time * effFreq - fr * (3.4 + turb * 3.8) + (cx * 1.5 + cz * 1.4);
          const phase2 = this.time * (effFreq * 1.48) - fr * (5.6 + turb * 4.5) - (cx * 2.2 - cz * 1.9);

          let ax, ay, az;
          if (isHood) {
            // Leve movimento orgânico de vento no capuz, suave e sem trepidação
            const hPhase = this.time * (3.8 + speedNorm * 2.2 + laserPwr * 3.8 + turb * 12.0) + cx * 5.5 + cz * 4.8;
            const hAmp = (1.1 + speedNorm * 0.95 + laserPwr * 2.6 + turb * 4.2) * (0.35 + fr * 2.0);
            const springK = 62.0;
            const sx = (this.refPos[idx] - cx) * springK;
            const sy = (this.refPos[idx + 1] - cy) * springK;
            const sz = (this.refPos[idx + 2] - cz) * springK;
            const wB = (0.65 + Math.sin(hPhase) * 0.55) * hAmp;
            const wS = Math.cos(hPhase * 1.2 + 0.9) * hAmp * 0.45;
            const wU = Math.sin(hPhase * 1.5) * hAmp * 0.25;
            ax = sx + backX * wB + heroRight.x * wS;
            ay = sy + wU;
            az = sz + backZ * wB + heroRight.z * wS;
          } else if (isSkirt) {
            // Panos do corpo/cintura soltos, naturais e fluidos (zero dobra rígida nem tranco!)
            const skScale = 0.22 + 0.42 * fr;
            const skBack = (breezeBase * 0.28 + Math.sin(phase1) * effAmp * 0.34) * skScale;
            const skSide = (Math.sin(phase1 * 0.85 + 0.7) * effAmp * 0.36 + curveSwing * 0.18) * skScale;
            const skLift = (0.20 + laserPwr * 1.35 + turb * 4.5 + Math.sin(phase2) * (0.35 + turb * 2.8)) * skScale;
            // Mola gentil mantendo o caimento solto sem dobrar seco contra o quadril/coxas
            const springK = 16.5;
            const sx = (this.refPos[idx] - cx) * springK;
            const sy = (this.refPos[idx + 1] - cy) * springK;
            const sz = (this.refPos[idx + 2] - cz) * springK;
            ax = sx + backX * skBack + heroRight.x * skSide + dragX * skScale * 0.32;
            ay = sy + gravityY * 0.42 + skLift + dragY * skScale * 0.25;
            az = sz + backZ * skBack + heroRight.z * skSide + dragZ * skScale * 0.32;
          } else {
            // Ondas longas e sedosas na capa inteira + rajadas super rápidas e caóticas dentro do tornado (SEM quebrar malha!)
            const latCoord = (cx - hipX) * heroRight.x + (cz - hipZ) * heroRight.z;
            const phase3 = this.time * (effFreq * 1.88) - fr * (8.2 + turb * 5.2) + latCoord * 4.8;
            const laserBillow = laserPwr * (2.6 + Math.sin(this.time * 3.8 - fr * 4.2 + latCoord * 2.4) * 2.4);
            const tornGustB = turb * (8.5 + Math.sin(phase1 * 1.35 + latCoord * 3.5) * 14.0 + Math.cos(phase3 * 1.2) * 9.0);
            const tornGustS = turb * (Math.cos(phase1 * 1.65 - fr * 6.0) * 16.5 + Math.sin(phase2 * 1.9 + latCoord * 5.0) * 11.5);
            const tornGustU = turb * (6.8 + Math.sin(phase2 * 1.7 + latCoord * 4.2) * 12.5);
            const wBack = breezeBase + Math.sin(phase1) * effAmp * 0.82 + Math.cos(phase2) * effAmp * 0.42 + laserBillow + tornGustB;
            const wSide = (Math.sin(phase1 * 0.88 + 1.1) * effAmp * 0.72 + Math.cos(phase3) * effAmp * 0.36) + curveSwing + tornGustS;
            // Sustentação suave e gradual ao correr (levanta com curvatura orgânica sem dobrar em 90°!)
            const runLift = runFrac * (3.6 * fr + 1.1);
            const airFlutterY = isFlying
              ? (1.6 + Math.sin(phase1 * 1.05 + latCoord * 2.8) * (2.0 + superFrac * 3.8) + Math.cos(phase3) * (1.2 + superFrac * 2.6))
              : (0.35 + runLift + Math.sin(phase2) * (0.55 + speedNorm * 0.55));
            const wLift = airFlutterY + laserPwr * 3.2 + tornGustU;

            // Rampa contínua suave (0.32..1.0) garante que toda a capa se curve em arco suave sem quebrar no meio!
            const aeroMul = 0.32 + 0.68 * Math.pow(fr, 0.85);
            ax = (backX * wBack + heroRight.x * wSide + dragX) * aeroMul;
            ay = gravityY + (backY * wBack + wLift + dragY) * aeroMul;
            az = (backZ * wBack + heroRight.z * wSide + dragZ) * aeroMul;
          }

          this.curPos[idx]     = cx + vx + ax * dt2;
          this.curPos[idx + 1] = cy + vy + ay * dt2;
          this.curPos[idx + 2] = cz + vz + az * dt2;
        }

        // 2) Restrições Estruturais & Dobra anti-vinco (7 iterações no tornado -> ZERO estiramento ou quebra da malha!)
        const nE = this.edgesA.length;
        const nB = this.bendA.length;
        const solveIters = (this.stormTurbulence || 0) > 0.15 ? 7 : 5;
        for (let iter = 0; iter < solveIters; iter++) {
          for (let e = 0; e < nE; e++) {
            const a = this.edgesA[e];
            const b = this.edgesB[e];
            const fa = this.freedom[a];
            const fb = this.freedom[b];
            const ia = a * 3;
            const ib = b * 3;
            const dx = this.curPos[ib] - this.curPos[ia];
            const dy = this.curPos[ib + 1] - this.curPos[ia + 1];
            const dz = this.curPos[ib + 2] - this.curPos[ia + 2];
            const d = Math.hypot(dx, dy, dz);
            if (d < 1e-6) continue;
            const target = this.edgesLen[e] * this.restScale;
            const diff = (d - target) / d;
            // Mantém tensão firme e evita colapso/vinco duro na compressão (0.58 em vez de 0.30!)
            const stiff = d > target ? 0.90 : 0.58;
            if (fa === 0.0) {
              this.curPos[ib]     -= dx * diff * stiff;
              this.curPos[ib + 1] -= dy * diff * stiff;
              this.curPos[ib + 2] -= dz * diff * stiff;
            } else if (fb === 0.0) {
              this.curPos[ia]     += dx * diff * stiff;
              this.curPos[ia + 1] += dy * diff * stiff;
              this.curPos[ia + 2] += dz * diff * stiff;
            } else {
              const half = diff * stiff * 0.5;
              this.curPos[ia]     += dx * half;
              this.curPos[ia + 1] += dy * half;
              this.curPos[ia + 2] += dz * half;
              this.curPos[ib]     -= dx * half;
              this.curPos[ib + 1] -= dy * half;
              this.curPos[ib + 2] -= dz * half;
            }
          }

          // Molas de dobra orgânicas (3 iterações -> impede completamente dobras duras e vincos de papel!)
          if (iter < 3) {
            for (let bIdx = 0; bIdx < nB; bIdx++) {
              const a = this.bendA[bIdx];
              const b = this.bendB[bIdx];
              const fa = this.freedom[a];
              const fb = this.freedom[b];
              const ia = a * 3;
              const ib = b * 3;
              const dx = this.curPos[ib] - this.curPos[ia];
              const dy = this.curPos[ib + 1] - this.curPos[ia + 1];
              const dz = this.curPos[ib + 2] - this.curPos[ia + 2];
              const d = Math.hypot(dx, dy, dz);
              if (d < 1e-6) continue;
              const target = this.bendLen[bIdx] * this.restScale;
              const diff = ((d - target) / d) * 0.34;
              if (fa === 0.0) {
                this.curPos[ib]     -= dx * diff;
                this.curPos[ib + 1] -= dy * diff;
                this.curPos[ib + 2] -= dz * diff;
              } else if (fb === 0.0) {
                this.curPos[ia]     += dx * diff;
                this.curPos[ia + 1] += dy * diff;
                this.curPos[ia + 2] += dz * diff;
              } else {
                const half = diff * 0.5;
                this.curPos[ia]     += dx * half;
                this.curPos[ia + 1] += dy * half;
                this.curPos[ia + 2] += dz * half;
                this.curPos[ib]     -= dx * half;
                this.curPos[ib + 1] -= dy * half;
                this.curPos[ib + 2] -= dz * half;
              }
            }
          }

          // 3) Colisão com todas as 15 Cápsulas do Corpo (Tronco, Quadril, Coxas, Canelas, Pés e Braços) + Solo!
          for (let k = 0; k < nU; k++) {
            const i = uList[k];
            const fr = this.freedom[i];
            if (fr === 0.0) continue;
            const isSkirt = this.isWaistSkirt[i] === 1;
            const isHood = this.isHoodCloth[i] === 1;
            const idx = i * 3;
            let px = this.curPos[idx];
            let py = this.curPos[idx + 1];
            let pz = this.curPos[idx + 2];

            // Capuz tem apenas tether firme na cabeça (não empurra contra a cápsula da cabeça para não estufar!)
            if (isHood) {
              const rfx = this.refPos[idx];
              const rfy = this.refPos[idx + 1];
              const rfz = this.refPos[idx + 2];
              const tdx = px - rfx;
              const tdy = py - rfy;
              const tdz = pz - rfz;
              const tDist = Math.hypot(tdx, tdy, tdz);
              const maxHoodDev = 0.012 + fr * 0.14;
              if (tDist > maxHoodDev) {
                const s = maxHoodDev / tDist;
                px = rfx + tdx * s;
                py = rfy + tdy * s;
                pz = rfz + tdz * s;
              }
              this.curPos[idx] = px;
              this.curPos[idx + 1] = py;
              this.curPos[idx + 2] = pz;
              continue;
            }

            // Colisão com cada cápsula viva do esqueleto
            for (let c = 0; c < this.liveCapsules.length; c++) {
              const cap = this.liveCapsules[c];
              if (!cap.valid) continue;

              const abx = cap.bx - cap.ax;
              const aby = cap.by - cap.ay;
              const abz = cap.bz - cap.az;
              const l2 = abx * abx + aby * aby + abz * abz;
              let t = 0.0;
              if (l2 > 1e-7) {
                t = ((px - cap.ax) * abx + (py - cap.ay) * aby + (pz - cap.az) * abz) / l2;
                if (t < 0) t = 0; else if (t > 1) t = 1;
              }
              const cx = cap.ax + abx * t;
              const cy = cap.ay + aby * t;
              const cz = cap.az + abz * t;

              let dx = px - cx;
              let dy = py - cy;
              let dz = pz - cz;
              const distSq = dx * dx + dy * dy + dz * dz;
              // Para as abas frontais da cintura, usa raio exato da perna (evita empurrão exagerado!)
              const minR = isSkirt ? cap.r * 0.88 : cap.r * (cap.leg ? 1.62 : 1.14);
              if (distSq < minR * minR) {
                const dist = Math.sqrt(distSq);
                if (dist < 1e-5) {
                  dx = isSkirt ? heroForward.x : backX;
                  dy = 0.08;
                  dz = isSkirt ? heroForward.z : backZ;
                } else {
                  dx /= dist; dy /= dist; dz /= dist;
                }
                // Viés traseiro APENAS para a capa traseira (as abas frontais da cintura ficam NA FRENTE/LADOS das coxas!)
                if (!isSkirt) {
                  // Empurra SEMPRE para o lado onde o tecido nasceu na pose de referencia (nunca atravessa para dentro do corpo!)
                  const rdx = this.refPos[idx] - cx;
                  const rdy = this.refPos[idx + 1] - cy;
                  const rdz = this.refPos[idx + 2] - cz;
                  const rl = Math.hypot(rdx, rdy, rdz);
                  if (rl > 1e-4) {
                    dx = dx * 0.2 + (rdx / rl) * 0.8;
                    dy = dy * 0.2 + (rdy / rl) * 0.8;
                    dz = dz * 0.2 + (rdz / rl) * 0.8;
                    const nl0 = Math.hypot(dx, dy, dz) || 1.0;
                    dx /= nl0; dy /= nl0; dz /= nl0;
                  }
                }
                if (!isSkirt && cap.rear && !isFlying) {
                  const dotBack = dx * backX + dz * backZ;
                  if (dotBack < 0.05) {
                    dx = dx * 0.45 + backX * 0.85;
                    dz = dz * 0.45 + backZ * 0.85;
                    const nl = Math.hypot(dx, dy, dz) || 1.0;
                    dx /= nl; dy /= nl; dz /= nl;
                  }
                }
                px = cx + dx * (minR + 0.008);
                py = cy + dy * (minR + 0.008);
                pz = cz + dz * (minR + 0.008);
              }
            }

            // Colisão física com cápsulas externas (ex: dorso/garupa do cavalo quando montado -> capa apoiada EM CIMA do cavalo!)
            if (this.externalCapsules && this.externalCapsules.length > 0 && !isSkirt) {
              for (let e = 0; e < this.externalCapsules.length; e++) {
                const cap = this.externalCapsules[e];
                const abx = cap.bx - cap.ax;
                const aby = cap.by - cap.ay;
                const abz = cap.bz - cap.az;
                const l2 = abx * abx + aby * aby + abz * abz;
                let t = 0.0;
                if (l2 > 1e-7) {
                  t = ((px - cap.ax) * abx + (py - cap.ay) * aby + (pz - cap.az) * abz) / l2;
                  if (t < 0) t = 0; else if (t > 1) t = 1;
                }
                const cx = cap.ax + abx * t;
                const cy = cap.ay + aby * t;
                const cz = cap.az + abz * t;
                let dx = px - cx;
                let dy = py - cy;
                let dz = pz - cz;
                const distSq = dx * dx + dy * dy + dz * dz;
                const minR = cap.r;
                if (distSq < minR * minR) {
                  const dist = Math.sqrt(distSq);
                  if (dist < 1e-5) {
                    dx = backX * 0.25; dy = 0.96; dz = backZ * 0.25;
                  } else {
                    dx /= dist; dy /= dist; dz /= dist;
                  }
                  // Viés para CIMA quando apoiada na parte superior do dorso/garupa do cavalo!
                  if (cap.topSupport && dy < 0.48) {
                    dy = dy * 0.40 + 0.78;
                    const nl = Math.hypot(dx, dy, dz) || 1.0;
                    dx /= nl; dy /= nl; dz /= nl;
                  }
                  px = cx + dx * (minR + 0.015);
                  py = cy + dy * (minR + 0.015);
                  pz = cz + dz * (minR + 0.015);
                }
              }
            }

            // Guarda traseira de segurança no eixo frontal (apenas para a capa traseira!)
            if (!isSkirt && !isFlying) {
              const rx = px - hipX;
              const rz = pz - hipZ;
              const fwdDot = rx * heroForward.x + rz * heroForward.z;
              const latDot = Math.abs(rx * heroRight.x + rz * heroRight.z);
              if (fwdDot > -0.02 && latDot < 0.24 && py < hipY + 0.45) {
                const pushAmt = fwdDot + 0.05;
                px -= heroForward.x * pushAmt;
                pz -= heroForward.z * pushAmt;
              }
            }

            // Colisão com o solo da ilha
            const minGround = groundY + 0.05;
            if (py < minGround) {
              py = minGround;
            }

            // Limite geodésico real a partir da costura dos ombros (garante comprimento físico 100% real SEM prender nem quebrar a capa!)
            const anc = this.anchorIdx[i];
            const maxAnchorD = this.anchorDist[i] * this.restScale * 1.07;
            if (maxAnchorD > 0.01) {
              const ax0 = this.curPos[anc * 3];
              const ay0 = this.curPos[anc * 3 + 1];
              const az0 = this.curPos[anc * 3 + 2];
              const adx = px - ax0;
              const ady = py - ay0;
              const adz = pz - az0;
              const ad = Math.hypot(adx, ady, adz);
              if (ad > maxAnchorD) {
                const scA = maxAnchorD / ad;
                px = ax0 + adx * scA;
                py = ay0 + ady * scA;
                pz = az0 + adz * scA;
              }
            }

            // Tether suave APENAS para as abas frontais da cintura (a capa traseira fica 100% LIVRE e viva no vento e voo!)
            if (isSkirt) {
              const rfx = this.refPos[idx];
              const rfy = this.refPos[idx + 1];
              const rfz = this.refPos[idx + 2];
              const tdx = px - rfx;
              const tdy = py - rfy;
              const tdz = pz - rfz;
              const tDist = Math.hypot(tdx, tdy, tdz);
              const maxDev = 0.03 + fr * 0.22;
              if (tDist > maxDev) {
                const s = maxDev / tDist;
                px = rfx + tdx * s;
                py = rfy + tdy * s;
                pz = rfz + tdz * s;
              }
            }

            this.curPos[idx] = px;
            this.curPos[idx + 1] = py;
            this.curPos[idx + 2] = pz;
          }
        }
      }

      // Passe leve de suavização Laplaciana nos vértices livres -> elimina vincos duros mantendo caimento natural!
      if (!this._smSum || this._smSum.length !== this.curPos.length) {
        this._smSum = new Float32Array(this.curPos.length);
        this._smCnt = new Uint16Array(this.vertCount);
      }
      this._smSum.fill(0);
      this._smCnt.fill(0);
      const nEAll = this.edgesA.length;
      for (let e = 0; e < nEAll; e++) {
        const a = this.edgesA[e];
        const b = this.edgesB[e];
        const ia = a * 3;
        const ib = b * 3;
        this._smSum[ia]     += this.curPos[ib];
        this._smSum[ia + 1] += this.curPos[ib + 1];
        this._smSum[ia + 2] += this.curPos[ib + 2];
        this._smCnt[a]++;
        this._smSum[ib]     += this.curPos[ia];
        this._smSum[ib + 1] += this.curPos[ia + 1];
        this._smSum[ib + 2] += this.curPos[ia + 2];
        this._smCnt[b]++;
      }
      for (let k = 0; k < nU; k++) {
        const i = uList[k];
        if (this.freedom[i] <= 0.04 || this.isHoodCloth[i] === 1) continue;
        const cnt = this._smCnt[i];
        if (cnt < 2) continue;
        const idx = i * 3;
        const inv = 1.0 / cnt;
        const sm = this.isWaistSkirt[i] === 1 ? 0.14 : 0.11;
        this.curPos[idx]     += (this._smSum[idx] * inv - this.curPos[idx]) * sm;
        this.curPos[idx + 1] += (this._smSum[idx + 1] * inv - this.curPos[idx + 1]) * sm;
        this.curPos[idx + 2] += (this._smSum[idx + 2] * inv - this.curPos[idx + 2]) * sm;
      }

      this.writeGeometry();
    }

    writeGeometry() {
      const posAttr = this.geo.attributes.position;
      const arr = posAttr.array;
      for (let i = 0; i < this.vertCount; i++) {
        const m = this.weldMaster[i] * 3;
        const dst = i * 3;
        arr[dst]     = this.curPos[m];
        arr[dst + 1] = this.curPos[m + 1];
        arr[dst + 2] = this.curPos[m + 2];
      }
      posAttr.needsUpdate = true;
      this.geo.computeVertexNormals();
      // Suaviza normais através de costuras de UV (weldMaster) -> ZERO linha de quebra de iluminação na capa!
      const nAttr = this.geo.attributes.normal;
      if (nAttr) {
        const nArr = nAttr.array;
        if (!this._nSum || this._nSum.length !== nArr.length) this._nSum = new Float32Array(nArr.length);
        this._nSum.fill(0);
        for (let i = 0; i < this.vertCount; i++) {
          const m = this.weldMaster[i] * 3;
          const s = i * 3;
          this._nSum[m]     += nArr[s];
          this._nSum[m + 1] += nArr[s + 1];
          this._nSum[m + 2] += nArr[s + 2];
        }
        for (let i = 0; i < this.vertCount; i++) {
          const m = this.weldMaster[i] * 3;
          const d = i * 3;
          const nx = this._nSum[m], ny = this._nSum[m + 1], nz = this._nSum[m + 2];
          const nl = Math.hypot(nx, ny, nz) || 1.0;
          nArr[d] = nx / nl; nArr[d + 1] = ny / nl; nArr[d + 2] = nz / nl;
        }
        nAttr.needsUpdate = true;
      }
    }

    dispose() {
      if (this.mesh) {
        this.scene.remove(this.mesh);
        if (this.geo) this.geo.dispose();
        if (this.material) this.material.dispose();
      }
    }
  }

  window.CapeClothSim = CapeClothSim;
})();
