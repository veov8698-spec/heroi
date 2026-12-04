// =========================================================================
// GIANT ANCIENT FOSSILS & COLOSSAL LEVIATHAN BONES (v96)
// - Costelas colossais curvadas (18m..54m de altura!), vértebras gigantes e crânios/presas
//   meio afundados na terra/areia e despontando pra fora pelo cenário inteiro!
// - Textura fotográfica real de osso fóssil com mofo/bolor (fossil_bone_moss.jpg + cliff_side_nor.jpg)
//   + sombreamento PBR com mofo concentrado nas fendas/sombra + areia subindo na base!
// - Colisão física sólida nas bases dos ossos (permite passar por baixo dos grandes arcos de costelas!)
// =========================================================================
(function () {
  'use strict';

  function hash2(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  // Geometria orgânica de COSTELA COLOSSAL (v100): winding EXTERNO correto + fratura serrilhada + miolo esponjoso (aMarrow)
  //  mode: 'whole' (inteira) | 'broken' (ponta estilhaçada) | 'chunk' (pedaço solto quebrado nas 2 pontas)
  function buildGiantRibGeometry(mode) {
    if (mode === true) mode = 'broken';
    if (!mode) mode = 'whole';
    const opt = mode === 'chunk' ? { t0: 0.30, t1: 0.58, jagA: true, jagB: true }
      : mode === 'broken' ? { t0: 0.0, t1: 0.72, jagA: false, jagB: true }
      : { t0: 0.0, t1: 1.0, jagA: false, jagB: false };
    const segLen = 24;
    const segRad = 14;
    const verts = [];
    const uvs = [];
    const marrow = [];
    const indices = [];

    const evalSpine = (t) => {
      const ang = t * Math.PI * 0.86;
      const x = Math.sin(ang) * 0.44 + (t * t) * 0.06;
      const y = -0.18 + Math.sin(t * Math.PI * 0.72) * 1.16 + t * 0.12;
      const z = Math.sin(t * Math.PI) * 0.12;
      return new THREE.Vector3(x, y, z);
    };
    const upRef = new THREE.Vector3(0, 0, 1);
    const tangent = new THREE.Vector3();
    const binorm = new THREE.Vector3();
    const norm = new THREE.Vector3();

    const sp = (opt.t1 - opt.t0) * 1.7 / segLen;
    const JAG_AMP = Math.min(0.07, 1.6 * sp);
    const jagOff = (a, seed) => {
      const saw = 0.5 + 0.5 * Math.sin(a * 3.0 + seed);
      const spike = 0.55 + 0.45 * Math.sin(a * 7.0 + seed * 2.3);
      const slope = 0.5 + 0.5 * Math.cos(a - seed);
      return Math.max(0, saw * spike * 0.65 + slope * 0.55);
    };
    const ringCenters = [];
    const ringTangents = [];
    const mAt = (i, fromEnd) => {
      const k = fromEnd ? (segLen - i) : i;
      return k === 0 ? 1.0 : (k === 1 ? 0.45 : (k === 2 ? 0.14 : 0.0));
    };

    for (let i = 0; i <= segLen; i++) {
      const f = i / segLen;
      const t = opt.t0 + f * (opt.t1 - opt.t0);
      const p = evalSpine(t);
      const pNext = evalSpine(Math.min(1.0, t + 0.01));
      const pPrev = evalSpine(Math.max(0.0, t - 0.01));
      tangent.subVectors(pNext, pPrev).normalize();
      norm.crossVectors(tangent, upRef).normalize();
      binorm.crossVectors(tangent, norm).normalize();
      ringCenters.push(p.clone());
      ringTangents.push(tangent.clone());

      let rx = THREE.MathUtils.lerp(0.115, 0.022, Math.pow(t, 0.82));
      if (t > 0.9) rx *= 1 - 0.55 * THREE.MathUtils.smoothstep(t, 0.9, 1.0);
      const rz = rx * 0.62;

      const wEnd = (opt.jagB && i > segLen - 4) ? (i - (segLen - 4)) / 4 : 0;
      const wBeg = (opt.jagA && i < 4) ? (4 - i) / 4 : 0;
      const mk = Math.max(opt.jagB ? mAt(i, true) : 0, opt.jagA ? mAt(i, false) : 0);

      for (let j = 0; j <= segRad; j++) {
        const a = (j / segRad) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const ridge = 1.0 + 0.16 * Math.pow(Math.max(0, ca), 3.0) - 0.09 * Math.sin(a * 3.0 + t * 8.0);
        let off = 0;
        if (wEnd > 0) off -= JAG_AMP * Math.pow(wEnd, 1.6) * jagOff(a, 1.3);
        if (wBeg > 0) off += JAG_AMP * Math.pow(wBeg, 1.6) * jagOff(a, 4.1);
        const px = p.x + (norm.x * ca * rx + binorm.x * sa * rz) * ridge + tangent.x * off;
        const py = p.y + (norm.y * ca * rx + binorm.y * sa * rz) * ridge + tangent.y * off;
        const pz = p.z + (norm.z * ca * rx + binorm.z * sa * rz) * ridge + tangent.z * off;
        verts.push(px, py, pz);
        uvs.push(j / segRad, t * 3.2);
        marrow.push(mk);
      }
    }

    const stride = segRad + 1;
    for (let i = 0; i < segLen; i++) {
      for (let j = 0; j < segRad; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = (i + 1) * stride + j;
        const d = c + 1;
        // Winding CORRETO (normais pra FORA): a,b,c + b,d,c
        indices.push(a, b, c, b, d, c);
      }
    }

    // Tampa na ponta final (normal +tangente) — miolo esponjoso levemente côncavo
    const lastRing = segLen * stride;
    const endC = ringCenters[segLen].clone().addScaledVector(ringTangents[segLen], opt.jagB ? -JAG_AMP * 0.55 : 0);
    const endIdx = verts.length / 3;
    verts.push(endC.x, endC.y, endC.z); uvs.push(0.5, 3.3); marrow.push(opt.jagB ? 1.0 : 0.0);
    for (let j = 0; j < segRad; j++) indices.push(lastRing + j, lastRing + j + 1, endIdx);
    // Tampa na base (normal -tangente) — fecha o volume (enterrada ou quebrada)
    const begC = ringCenters[0].clone().addScaledVector(ringTangents[0], opt.jagA ? JAG_AMP * 0.55 : 0);
    const begIdx = verts.length / 3;
    verts.push(begC.x, begC.y, begC.z); uvs.push(0.5, -0.1); marrow.push(opt.jagA ? 1.0 : 0.0);
    for (let j = 0; j < segRad; j++) indices.push(j + 1, j, begIdx);

    if (mode === 'chunk') {
      // Alinha o pedaço ao eixo +X e centraliza -> deitado/semi-enterrado na areia
      const mid = ringTangents[segLen >> 1].clone();
      const q = new THREE.Quaternion().setFromUnitVectors(mid, new THREE.Vector3(1, 0, 0));
      const c = new THREE.Vector3();
      for (let v = 0; v < verts.length; v += 3) c.x += verts[v], c.y += verts[v + 1], c.z += verts[v + 2];
      c.multiplyScalar(3 / verts.length);
      const tmp = new THREE.Vector3();
      for (let v = 0; v < verts.length; v += 3) {
        tmp.set(verts[v] - c.x, verts[v + 1] - c.y, verts[v + 2] - c.z).applyQuaternion(q);
        verts[v] = tmp.x; verts[v + 1] = tmp.y; verts[v + 2] = tmp.z;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('aMarrow', new THREE.Float32BufferAttribute(marrow, 1));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // Geometria de VÉRTEBRA COLOSSAL (corpo cilíndrico irregular + espinho dorsal + asas transversais!)
  function buildGiantVertebraGeometry() {
    const parts = [];
    // 1) Corpo vertebral robusto
    const body = new THREE.CylinderGeometry(0.46, 0.52, 0.72, 12, 3);
    body.rotateX(Math.PI / 2);
    const bp = body.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const vx = bp.getX(i), vy = bp.getY(i), vz = bp.getZ(i);
      const waist = 1.0 - 0.18 * Math.cos(vz * 4.2);
      bp.setXYZ(i, vx * waist, vy * waist * 0.92, vz);
    }
    parts.push(body);

    // 2) Processo espinhoso dorsal (espinha alta saindo pra cima)
    const spine = new THREE.ConeGeometry(0.24, 1.35, 7, 3);
    spine.scale(0.55, 1.0, 1.25);
    spine.rotateX(-0.24);
    spine.translate(0, 0.78, -0.10);
    parts.push(spine);

    // 3) Duas asas transversais laterais
    for (const s of [-1, 1]) {
      const wing = new THREE.ConeGeometry(0.20, 0.95, 6, 2);
      wing.rotateZ(-s * 1.18);
      wing.translate(s * 0.62, 0.15, 0);
      parts.push(wing);
    }

    return mergeSimpleGeos(parts);
  }

  // Geometria de PRESA / CHIFRE COLOSSAL DE LEVIATÃ saindo da terra
  function buildGiantTuskGeometry() {
    const segLen = 20;
    const segRad = 12;
    const verts = [];
    const uvs = [];
    const indices = [];
    const evalCurve = (t) => new THREE.Vector3(
      Math.pow(t, 1.7) * 0.36,
      -0.22 + t * 1.15 - Math.pow(t, 2.5) * 0.14,
      Math.sin(t * Math.PI * 0.85) * 0.28
    );
    const up = new THREE.Vector3(1, 0, 0);
    const tan = new THREE.Vector3(), nrm = new THREE.Vector3(), bin = new THREE.Vector3();
    for (let i = 0; i <= segLen; i++) {
      const t = i / segLen;
      const p = evalCurve(t);
      const pN = evalCurve(Math.min(1, t + 0.01));
      const pP = evalCurve(Math.max(0, t - 0.01));
      tan.subVectors(pN, pP).normalize();
      nrm.crossVectors(tan, up).normalize();
      bin.crossVectors(tan, nrm).normalize();
      const rad = THREE.MathUtils.lerp(0.16, 0.008, Math.pow(t, 0.92));
      for (let j = 0; j <= segRad; j++) {
        const a = (j / segRad) * Math.PI * 2;
        const flute = 1.0 + 0.08 * Math.sin(a * 6.0);
        const vx = p.x + (nrm.x * Math.cos(a) + bin.x * Math.sin(a)) * rad * flute;
        const vy = p.y + (nrm.y * Math.cos(a) + bin.y * Math.sin(a)) * rad * flute;
        const vz = p.z + (nrm.z * Math.cos(a) + bin.z * Math.sin(a)) * rad * flute;
        verts.push(vx, vy, vz);
        uvs.push(j / segRad, t * 3.0);
      }
    }
    const st = segRad + 1;
    for (let i = 0; i < segLen; i++) {
      for (let j = 0; j < segRad; j++) {
        const a = i * st + j, b = a + 1, c = (i + 1) * st + j, d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('aMarrow', new THREE.Float32BufferAttribute(new Array(verts.length / 3).fill(0), 1));
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function mergeSimpleGeos(geos) {
    let totalV = 0;
    const nonIdx = geos.map((g) => (g.index ? g.toNonIndexed() : g));
    for (const g of nonIdx) totalV += g.attributes.position.count;
    const pos = new Float32Array(totalV * 3);
    const uv = new Float32Array(totalV * 2);
    let off = 0;
    for (const g of nonIdx) {
      const p = g.attributes.position;
      const u = g.attributes.uv;
      pos.set(p.array, off * 3);
      if (u) uv.set(u.array, off * 2);
      off += p.count;
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setAttribute('aMarrow', new THREE.BufferAttribute(new Float32Array(totalV), 1));
    out.computeVertexNormals();
    return out;
  }

  class GiantFossilsSystem {
    constructor(scene, getGroundY, sunDir) {
      this.scene = scene;
      this.getGroundY = getGroundY;
      this.sunDir = sunDir ? sunDir.clone().normalize() : new THREE.Vector3(0.32, 0.165, -0.933).normalize();
      this.group = new THREE.Group();
      this.group.name = 'GiantFossilsSystem';
      this.scene.add(this.group);

      this.colliders = []; // cilindros sólidos nas bases das costelas/vértebras!
      this.boneTex = this._loadTex('textures/fossil_bone_moss.jpg?v=100', true);
      this.cliffNor = this._loadTex('textures/cliff_side_nor.jpg?v=37', false);
      this.boneMat = this._makeFossilBoneMat();

      this.buildAllFossilSites();
    }

    _loadTex(url, isColor) {
      if (typeof THREE === 'undefined' || !THREE.TextureLoader || typeof Image === 'undefined') {
        return new THREE.Texture();
      }
      const tex = new THREE.TextureLoader().load(url);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 16;
      if (isColor && 'encoding' in tex && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
      return tex;
    }

    // Material PBR FOTOGRÁFICO DE OSSO FÓSSIL ANTIGO DESGASTADO, CORROÍDO E MEIO ESCURO COM AREIA NA BASE!
    _makeFossilBoneMat() {
      const mat = new THREE.MeshStandardMaterial({
        map: this.boneTex,
        normalMap: this.cliffNor,
        normalScale: new THREE.Vector2(1.55, 1.55),
        roughness: 0.90,
        metalness: 0.05,
        color: new THREE.Color(0x9b8266),
      });

      const sunDir = this.sunDir;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uBoneTex = { value: this.boneTex };
        shader.uniforms.uSunDirF = { value: sunDir.clone() };
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            [
              '#include <common>',
              'varying vec3 vBoneWPos;',
              'varying vec3 vBoneWNorm;',
              'varying float vBoneBaseY;',
              'attribute float aMarrow;',
              'varying float vMarrow;',
            ].join('\n')
          )
          .replace(
            '#include <worldpos_vertex>',
            [
              '#include <worldpos_vertex>',
              'vec4 bWPos = modelMatrix * vec4(transformed, 1.0);',
              '#ifdef USE_INSTANCING',
              '  bWPos = modelMatrix * instanceMatrix * vec4(transformed, 1.0);',
              '  vBoneWNorm = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);',
              '  vBoneBaseY = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).y;',
              '#else',
              '  vBoneWNorm = normalize(mat3(modelMatrix) * objectNormal);',
              '  vBoneBaseY = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).y;',
              '#endif',
              'vBoneWPos = bWPos.xyz;',
              'vMarrow = aMarrow;',
            ].join('\n')
          );

        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            [
              '#include <common>',
              'uniform sampler2D uBoneTex;',
              'uniform vec3 uSunDirF;',
              'varying vec3 vBoneWPos;',
              'varying vec3 vBoneWNorm;',
              'varying float vBoneBaseY;',
              'varying float vMarrow;',
              'float bh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
              'float bn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(bh(i),bh(i+vec2(1,0)),u.x),mix(bh(i+vec2(0,1)),bh(i+vec2(1,1)),u.x),u.y); }',
              'float bfbm(vec2 p){ float v=0.0, a=0.52; for(int i=0;i<3;i++){ v+=a*bn(p); p=p*2.05+vec2(6.1,9.3); a*=0.48; } return v; }',
            ].join('\n')
          )
          .replace(
            '#include <map_fragment>',
            [
              '#include <map_fragment>',
              '// Triplanar fotográfico de osso fóssil (evita distorção UV nas costelas gigantes de 40m!)',
              'vec3 bN = normalize(vBoneWNorm);',
              'vec3 bTri = pow(abs(bN), vec3(4.0));',
              'bTri /= max(0.001, bTri.x + bTri.y + bTri.z);',
              'vec3 bLo = texture2D(uBoneTex, vBoneWPos.zy * 0.065).rgb * bTri.x + texture2D(uBoneTex, vBoneWPos.xz * 0.065).rgb * bTri.y + texture2D(uBoneTex, vBoneWPos.xy * 0.065).rgb * bTri.z;',
              'vec3 bHi = texture2D(uBoneTex, vBoneWPos.zy * 0.24).rgb * bTri.x + texture2D(uBoneTex, vBoneWPos.xz * 0.24).rgb * bTri.y + texture2D(uBoneTex, vBoneWPos.xy * 0.24).rgb * bTri.z;',
              'vec3 bonePhoto = mix(bLo, bLo * (0.56 + bHi * 0.88), 0.60);',
              '// Osso fóssil desgastado e meio escuro (sem branco estourado, mantendo textura óssea natural!)',
              'diffuseColor.rgb = mix(diffuseColor.rgb, bonePhoto * vec3(0.68, 0.56, 0.42), 0.84);',
              '// CORROSÃO ÁCIDA, POROS E RACHADURAS DE DESGASTE MILENAR (erosão porosa + fendas escuras no osso!)',
              'float corrMacro = bfbm(vBoneWPos.xz * 0.22 + vec2(vBoneWPos.y * 0.26, -vBoneWPos.z * 0.18));',
              'float corrPits  = bfbm(vBoneWPos.xy * 1.18 + vBoneWPos.zy * 0.94);',
              'float crackWave = bfbm(vBoneWPos.xy * 0.74 + vec2(vBoneWPos.z * 0.68, vBoneWPos.y * 0.34));',
              'float crackMask = 1.0 - smoothstep(0.0, 0.11, abs(crackWave - 0.50));',
              'float pitMask   = smoothstep(0.46, 0.82, corrPits * 0.62 + corrMacro * 0.38);',
              'float shadeBias = clamp(0.55 - dot(bN, normalize(uSunDirF)) * 0.50, 0.0, 1.0);',
              'vec3 corrodedDark = mix(vec3(0.23, 0.165, 0.11), vec3(0.37, 0.275, 0.185), corrMacro);',
              'diffuseColor.rgb = mix(diffuseColor.rgb, corrodedDark, clamp(pitMask * 0.58 + shadeBias * 0.18, 0.0, 0.72));',
              'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.14, 0.095, 0.062), crackMask * 0.68);',
              '// MOFO / CORROSÃO SULFÚRICA ÚMIDA nas fendas e parte inferior próxima da água ácida!',
              'float moldN = bfbm(vBoneWPos.xz * 0.14 + vec2(vBoneWPos.y * 0.16, -vBoneWPos.y * 0.11));',
              'float moldFine = bfbm(vBoneWPos.xy * 0.42 + vec2(vBoneWPos.z * 0.35));',
              'float lowMoist = 1.0 - smoothstep(0.0, 15.0, max(0.0, vBoneWPos.y - vBoneBaseY));',
              'float moldMask = smoothstep(0.40, 0.74, moldN * 0.62 + moldFine * 0.38 + shadeBias * 0.20 + lowMoist * 0.28);',
              'vec3 darkMold  = vec3(0.14, 0.13, 0.07);',
              'vec3 lichenCol = vec3(0.26, 0.22, 0.11);',
              'vec3 moldTint  = mix(darkMold, lichenCol, smoothstep(0.3, 0.8, moldFine));',
              'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.38 + moldTint * 0.65, moldMask * 0.64);',
              '// TERRA / AREIA DO DESERTO ACUMULADA NA BASE (osso realmente afundado saindo da terra/lama ácida!)',
              'float hAbove = vBoneWPos.y - vBoneBaseY;',
              'float buryNoise = (moldN - 0.5) * 2.2;',
              'float sandBlend = 1.0 - smoothstep(-0.8, 3.8 + buryNoise, hAbove);',
              'vec3 desertDirt = vec3(0.46, 0.27, 0.12);',
              'diffuseColor.rgb = mix(diffuseColor.rgb, desertDirt, clamp(sandBlend * 0.86, 0.0, 0.88));',
              '// AREIA ALARANJADA QUEIMADA impregnada em faces pra cima, fendas corroídas e metade inferior',
              'float dUp = clamp(bN.y, 0.0, 1.0);',
              'float dustN = bfbm(vBoneWPos.xz * 0.30 + vBoneWPos.y * 0.19);',
              'float dustF = bfbm(vBoneWPos.xy * 1.35 + vBoneWPos.zy * 0.85);',
              'float crev = 1.0 - smoothstep(0.28, 0.62, dot(bHi, vec3(0.30, 0.55, 0.15)));',
              'float lowDust = 1.0 - smoothstep(0.0, 22.0, max(0.0, hAbove));',
              'float dustMask = clamp(dUp * dUp * 0.72 + lowDust * 0.72 + crev * 0.58 + (dustN - 0.5) * 0.95 + 0.06, 0.0, 1.0);',
              'vec3 sandCol = mix(vec3(0.60, 0.29, 0.10), vec3(0.38, 0.17, 0.055), dustF) * (0.80 + 0.32 * dustN);',
              'diffuseColor.rgb = mix(diffuseColor.rgb, sandCol, clamp(dustMask * 0.66, 0.0, 0.76));',
              '// MIOLO ESPONJOSO da fratura (osso quebrado): marrom escuro corroído com poros',
              'float poro = bfbm(vBoneWPos.xy * 2.6 + vBoneWPos.zz * 1.7);',
              'vec3 marrowCol = mix(vec3(0.15, 0.08, 0.038), vec3(0.44, 0.29, 0.16), smoothstep(0.35, 0.78, poro));',
              'diffuseColor.rgb = mix(diffuseColor.rgb, marrowCol, smoothstep(0.30, 0.85, vMarrow));',
            ].join('\n')
          );
      };
      mat.customProgramCacheKey = () => 'fossil_bone_moss_v105';
      return mat;
    }

    buildAllFossilSites() {
      const ribWholeGeo = buildGiantRibGeometry('whole');
      const ribBrokenGeo = buildGiantRibGeometry('broken');
      const ribChunkGeo = buildGiantRibGeometry('chunk');
      const vertGeo = buildGiantVertebraGeometry();
      const tuskGeo = buildGiantTuskGeometry();

      // 12 GRANDES SÍTIOS FÓSSEIS COLOSSAIS (principalmente em ÁREAS ABERTAS pra ver de longe no horizonte!)
      const sites = [
        // Áreas abertas visíveis logo no início e em 360° pelo deserto!
        { x: -165, z: -265, yaw:  0.65, scale: 26, pairs: 7, len:  62, curve:  0.22, sink: 2.2 }, // Leviatã Norte-Oeste
        { x:  295, z:  285, yaw: -0.52, scale: 32, pairs: 8, len:  78, curve: -0.18, sink: 2.8 }, // Arco de Costelas Leste-Sul (perto do Rio 1!)
        { x: -345, z:  165, yaw:  1.15, scale: 28, pairs: 7, len:  68, curve:  0.26, sink: 2.4 }, // Esqueleto Aberto Oeste (perto do Rio 2!)
        { x:  490, z: -135, yaw: -0.88, scale: 38, pairs: 9, len:  92, curve:  0.15, sink: 3.4 }, // Titã Gigante na Planície Aberta Leste!
        // Planície Aberta Sudoeste (muito aberta -> silhuetas colossais de até 52m visíveis de km!)
        { x: -670, z:  415, yaw:  0.42, scale: 42, pairs: 9, len: 102, curve: -0.24, sink: 3.6 }, // Colosso à beira do Rio Sudoeste
        { x: -940, z:  980, yaw: -1.10, scale: 52, pairs: 10, len: 125, curve: 0.20, sink: 4.5 }, // TITÃ SUPREMO (52m de altura!)
        { x: -510, z:  790, yaw:  0.85, scale: 34, pairs: 7, len:  76, curve: -0.15, sink: 2.8 }, // Costelas meio enterradas no mar de dunas
        // Planície Leste / Costa do Mar de Enxofre & Caminho do Mega Vulcão!
        { x:  780, z:  240, yaw: -0.35, scale: 44, pairs: 9, len: 105, curve:  0.22, sink: 3.8 }, // Portal de Costelas perto do Mar de Enxofre!
        { x: 1080, z: -260, yaw:  0.95, scale: 48, pairs: 10, len: 118, curve: -0.18, sink: 4.2 }, // Leviatã na Planície Plana do Vulcão!
        { x: 1620, z:  120, yaw: -1.45, scale: 36, pairs: 8, len:  84, curve:  0.28, sink: 3.2 }, // Ossada mofada na margem do Mar de Enxofre!
        // Planícies Norte & Extremo Leste
        { x:  450, z: -560, yaw:  0.25, scale: 38, pairs: 8, len:  88, curve: -0.20, sink: 3.4 }, // Arcada do Horizonte Norte
        { x: -860, z:  720, yaw:  2.10, scale: 34, pairs: 7, len:  74, curve:  0.16, sink: 3.0 }, // Costelas emergindo da costa Sudoeste!
      ];

      const wholeList = [];
      const brokenList = [];
      const chunkList = [];
      const vertList = [];
      const tuskList = [];
      const dummy = new THREE.Object3D();

      for (let s = 0; s < sites.length; s++) {
        const st = sites[s];
        const fx = Math.sin(st.yaw), fz = Math.cos(st.yaw);
        const rx = -fz, rz = fx;

        // 1) Costelas em pares (algumas inteiras formando grandes arcos sobre o deserto, outras quebradas e caídas!)
        for (let p = 0; p < st.pairs; p++) {
          const u = st.pairs > 1 ? (p / (st.pairs - 1)) : 0.5;
          const along = (u - 0.5) * st.len;
          const bend = Math.sin(u * Math.PI) * st.len * st.curve * 0.25;
          const cx = st.x + fx * along + rx * bend;
          const cz = st.z + fz * along + rz * bend;
          // Perfil anatômico da caixa torácica: maior no meio (u=0.45), menor na frente e atrás!
          const ribProfile = 0.52 + 0.56 * Math.sin(Math.pow(u, 0.85) * Math.PI);
          const ribH = st.scale * ribProfile;
          const spreadHalf = ribH * 0.28;

          for (const side of [-1, 1]) {
            const rnd = hash2(s * 31 + p * 7, side * 19 + 3);
            // Deixa ~12% das costelas ausentes/soterradas para parecer fóssil natural, nunca simétrico artificial!
            if (rnd < 0.12) continue;
            const bx = cx + rx * side * spreadHalf;
            const bz = cz + rz * side * spreadHalf;
            const gy = this.getGroundY(bx, bz);
            const bury = st.sink * (0.7 + rnd * 0.8);
            const isBroken = rnd > 0.52;

            // Costela curva de fora para dentro (formando arco de caixa torácica!)
            const baseYaw = st.yaw + (side > 0 ? Math.PI : 0) + (rnd - 0.5) * 0.22;
            const tiltOut = (rnd - 0.45) * 0.28;
            const leanFwd = (u - 0.5) * 0.25 + (rnd - 0.5) * 0.16;

            const item = {
              x: bx, y: gy - bury, z: bz,
              rx: leanFwd, ry: baseYaw, rz: tiltOut,
              sx: ribH * (0.92 + rnd * 0.18),
              sy: ribH * (0.90 + rnd * 0.22),
              sz: ribH * (0.85 + rnd * 0.20),
            };
            if (isBroken) {
              brokenList.push(item);
              // Pedaço(s) da ponta que quebrou e caiu semi-enterrado na areia ao lado
              const nCh = 1 + (rnd > 0.80 ? 1 : 0);
              for (let k = 0; k < nCh; k++) {
                const r2 = hash2(s * 53 + p * 13 + k * 5, side * 7 + 1);
                const r3 = hash2(s * 29 + p * 3 + k, side * 11 + 4);
                const dist = ribH * (0.32 + 0.55 * r2);
                const cxp = bx + Math.cos(baseYaw) * dist + (r3 - 0.5) * ribH * 0.30;
                const czp = bz - Math.sin(baseYaw) * dist + (r2 - 0.5) * ribH * 0.30;
                const gyc = this.getGroundY(cxp, czp);
                const csc = ribH * (0.55 + 0.55 * r2);
                chunkList.push({ x: cxp, y: gyc - csc * 0.035, z: czp, rx: (r3 - 0.5) * 0.55, ry: r2 * 6.28, rz: (r2 - 0.5) * 0.6, sx: csc, sy: csc, sz: csc });
              }
            } else wholeList.push(item);

            // Colisão sólida apenas na base/tronco da costela (deixa o arco superior livre para passar por baixo!)
            this.colliders.push({ x: bx, z: bz, yMin: gy - 3, yMax: gy + ribH * 0.48, r: Math.max(1.6, ribH * 0.085) });
          }

          // 2) Vértebra gigante meio enterrada ligando as costelas!
          const gyV = this.getGroundY(cx, cz);
          const vScale = ribH * 0.24;
          vertList.push({
            x: cx, y: gyV - vScale * 0.28, z: cz,
            rx: (hash2(s * 11 + p, 5) - 0.5) * 0.28,
            ry: st.yaw + (hash2(s * 13 + p, 9) - 0.5) * 0.22,
            rz: (hash2(s * 17 + p, 2) - 0.5) * 0.25,
            sx: vScale, sy: vScale * 1.15, sz: vScale * 1.1,
          });
          this.colliders.push({ x: cx, z: cz, yMin: gyV - 2, yMax: gyV + vScale * 1.2, r: vScale * 0.55 });
        }

        // 2b) Estilhaços/pedaços de ossos espalhados pela areia ao redor do sítio
        for (let k = 0; k < 5; k++) {
          const r1 = hash2(s * 71 + k * 3, 17), r2 = hash2(s * 43 + k * 9, 23), r3 = hash2(s * 19 + k, 31);
          const along = (r1 - 0.5) * st.len * 1.15;
          const lat = (r2 - 0.5) * st.scale * 1.4;
          const cxp = st.x + fx * along + rx * lat;
          const czp = st.z + fz * along + rz * lat;
          const gyc = this.getGroundY(cxp, czp);
          const csc = st.scale * (0.30 + 0.45 * r3);
          chunkList.push({ x: cxp, y: gyc - csc * 0.04, z: czp, rx: (r2 - 0.5) * 0.7, ry: r1 * 6.28, rz: (r3 - 0.5) * 0.7, sx: csc, sy: csc, sz: csc });
        }

        // 3) Duas presas/chifres colossais de leviatã meio enterrados na ponta dianteira da ossada!
        const headAlong = st.len * 0.56;
        for (const side of [-1, 1]) {
          const tx = st.x + fx * headAlong + rx * side * (st.scale * 0.24);
          const tz = st.z + fz * headAlong + rz * side * (st.scale * 0.24);
          const gyT = this.getGroundY(tx, tz);
          const tSc = st.scale * 0.72;
          tuskList.push({
            x: tx, y: gyT - st.sink * 0.7, z: tz,
            rx: 0.32, ry: st.yaw + side * 0.45, rz: -side * 0.35,
            sx: tSc, sy: tSc, sz: tSc,
          });
          this.colliders.push({ x: tx, z: tz, yMin: gyT - 2, yMax: gyT + tSc * 0.5, r: Math.max(1.5, tSc * 0.11) });
        }
      }

      this.boneInstMeshes = [];
      const mountInst = (geo, list) => {
        if (!list.length) return;
        const inst = new THREE.InstancedMesh(geo, this.boneMat, list.length);
        inst.castShadow = true;
        inst.receiveShadow = true;
        let cx = 0, cy = 0, cz = 0;
        for (let i = 0; i < list.length; i++) {
          const it = list[i];
          cx += it.x; cy += it.y; cz += it.z;
          dummy.position.set(it.x, it.y, it.z);
          dummy.rotation.set(it.rx, it.ry, it.rz);
          dummy.scale.set(it.sx, it.sy, it.sz);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        }
        cx /= list.length; cy /= list.length; cz /= list.length;
        let maxR = 20;
        for (let i = 0; i < list.length; i++) {
          const it = list[i];
          const d = Math.hypot(it.x - cx, it.y - cy, it.z - cz) + Math.max(it.sx, it.sy, it.sz) * 2.2;
          if (d > maxR) maxR = d;
        }
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), maxR);
        inst.frustumCulled = true;
        inst.instanceMatrix.needsUpdate = true;
        this.group.add(inst);
        this.boneInstMeshes.push(inst);
      };

      mountInst(ribWholeGeo, wholeList);
      mountInst(ribBrokenGeo, brokenList);
      mountInst(ribChunkGeo, chunkList);
      mountInst(vertGeo, vertList);
      mountInst(tuskGeo, tuskList);
      this.totalBoneInstances = wholeList.length + brokenList.length + chunkList.length + vertList.length + tuskList.length;
    }

    resolvePlayerCollision(pos) {
      if (!pos || !this.colliders.length) return;
      const pR = 0.65;
      for (let i = 0; i < this.colliders.length; i++) {
        const c = this.colliders[i];
        if (pos.y > c.yMax || pos.y + 1.8 < c.yMin) continue;
        const dx = pos.x - c.x;
        const dz = pos.z - c.z;
        const minD = c.r + pR;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD && dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          const push = (minD - d) / d;
          pos.x += dx * push;
          pos.z += dz * push;
        }
      }
    }
  }

  window.GiantFossilsSystem = GiantFossilsSystem;
  window.__fossilBuilders = { buildGiantRibGeometry, buildGiantTuskGeometry, buildGiantVertebraGeometry };
})();
