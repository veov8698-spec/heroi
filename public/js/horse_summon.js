(function () {
  'use strict';
  // v101 — patas mais firmes/rígidas correndo + patas bem juntas paralelas sob o corpo
  const RUN_REAR_IN = 0.17, RUN_REAR_KNEE = 0.02, RUN_FRONT_IN = 0.13, RUN_FRONT_KNEE = 0.03;
  const GALLOP_HIND_REACH = 0.13, GALLOP_FORE_FOLD = 0.11;

  // =========================================================================
  // 1) PORTAL ORGÂNICO SOMBRIO-CARMESIM (v85)
  //    Fiel à referência: arcada negra cheia de garras/espinhos/tendões com
  //    veias vermelho-sangue, vórtice abissal negro-carmesim fluido, névoa
  //    avermelhada saindo das bordas e poça/crosta de sangue brilhante na base!
  // =========================================================================
  class BloodShadowPortal {
    constructor(scene, getGroundYFn) {
      this.scene = scene;
      this.getGroundY = getGroundYFn || (() => 0);

      this.group = new THREE.Group();
      this.group.name = 'DarkBloodHorsePortal';
      this.group.visible = false;
      this.scene.add(this.group);

      this.openAmount = 0; // 0 = fechado, 1 = totalmente aberto
      this.time = 0;
      this.portalPos = new THREE.Vector3();
      this.portalForward = new THREE.Vector3(0, 0, 1);

      this.uniforms = {
        uTime: { value: 0 },
        uOpen: { value: 0 },
      };

      this._buildPortalMeshes();
    }

    _makeSoftSmokeTex() {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
      g.addColorStop(0.0, 'rgba(255, 255, 255, 0.85)');
      g.addColorStop(0.38, 'rgba(215, 70, 75, 0.45)');
      g.addColorStop(0.75, 'rgba(110, 14, 18, 0.14)');
      g.addColorStop(1.0, 'rgba(20, 0, 2, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(c);
    }

    _buildPortalMeshes() {
      // A) RUPTURA NO TECIDO DO AR SANGRANDO -> ABRE VAZIO TOTALMENTE ESCURO -> FECHA A RUPTURA NO AR!
      const vortexGeo = new THREE.PlaneGeometry(5.6, 5.8, 36, 44);
      vortexGeo.translate(0, 2.55, 0);
      this.vortexMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
        uniforms: this.uniforms,
        vertexShader: [
          'uniform float uTime;',
          'uniform float uOpen;',
          'varying vec2 vUv;',
          'varying vec3 vLoc;',
          'void main() {',
          '  vUv = uv;',
          '  vec3 p = position;',
          '  // Tensão espacial puxando o tecido do ar ao rasgar!',
          '  float ripple = sin(uv.y * 12.0 - uTime * 4.5 + uv.x * 7.0) * 0.055 * smoothstep(0.0, 0.35, uOpen);',
          '  p.z += ripple;',
          '  vLoc = p;',
          '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform float uOpen;',
          'varying vec2 vUv;',
          'varying vec3 vLoc;',
          'float ph(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float pn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(ph(i),ph(i+vec2(1,0)),u.x),mix(ph(i+vec2(0,1)),ph(i+vec2(1,1)),u.x),u.y); }',
          'float pfbm(vec2 p){ float v=0.0, a=0.54; for(int i=0;i<4;i++){ v+=a*pn(p); p=p*2.08+vec2(7.3,4.1); a*=0.48; } return v; }',
          'void main() {',
          '  if (uOpen < 0.004) discard;',
          '  vec2 c = vec2((vUv.x - 0.5) * 2.0, (vUv.y - 0.46) * 2.0);',
          '  // FASE 1 (uOpen 0.00..0.38): Fenda vertical irregular rasgando o tecido do ar de cima a baixo!',
          '  // FASE 2 (uOpen 0.38..1.00): As bordas rasgadas se separam abrindo um PORTAL ABISSAL TOTALMENTE ESCURO com sangue escorrendo!',
          '  float crackGrow = smoothstep(0.01, 0.34, uOpen);',
          '  float wideOpen  = smoothstep(0.24, 0.96, uOpen);',
          '  // Linha central irregular e serrilhada da ruptura no ar',
          '  float jag1 = (pfbm(vec2(vUv.y * 5.8 + 1.3, uTime * 0.12)) - 0.5) * 0.24;',
          '  float jag2 = (pn(vec2(vUv.y * 19.0 - 2.1, uTime * 0.28)) - 0.5) * 0.065;',
          '  float tearCenterX = jag1 + jag2 * (1.0 - wideOpen * 0.45);',
          '  // Altura vertical da fenda (cresce a partir do centro rasgando para cima e para baixo até o solo!)',
          '  float yMin = mix(0.32, 0.01, crackGrow);',
          '  float yMax = mix(0.62, 0.95, crackGrow);',
          '  float yNorm = clamp((vUv.y - yMin) / max(0.05, yMax - yMin), 0.0, 1.0);',
          '  float yEnv = sin(yNorm * 3.14159265);',
          '  float yEnvPow = pow(max(0.0, yEnv), mix(0.65, 0.48, wideOpen));',
          '  // Largura da ruptura: fina como lâmina rasgando o ar -> abre em portal largo escuro!',
          '  float edgeRip = (pfbm(vec2(vUv.y * 11.0 - uTime * 0.35, sign(c.x - tearCenterX) * 2.7)) - 0.5) * 0.14;',
          '  float halfW = (0.014 + wideOpen * 0.62) * yEnvPow + edgeRip * (0.04 + wideOpen * 0.35) * yEnv;',
          '  float dx = abs(c.x - tearCenterX);',
          '  float signedD = dx - max(0.005, halfW);',
          '  float inVert = step(yMin - 0.03, vUv.y) * step(vUv.y, yMax + 0.03) * smoothstep(0.0, 0.06, vUv.y);',
          '  if (inVert < 0.01) discard;',
          '  // Interior: ABISMO COMPLETAMENTE ESCURO / NEGRO PROFUNDO (sem redemoinho infantil!)',
          '  float voidMask = smoothstep(0.025, -0.045, signedD) * smoothstep(0.08, 0.32, uOpen);',
          '  // Sangue escuro escorrendo das bordas rasgadas do ar (veios e gotas descendo pela gravidade!)',
          '  float bloodFlow = pfbm(vec2(c.x * 9.5, vUv.y * 7.5 + uTime * 1.15));',
          '  float dripStreaks = smoothstep(0.46, 0.84, pfbm(vec2(c.x * 26.0 + jag1 * 8.0, vUv.y * 5.2 + uTime * 1.75)));',
          '  float lipBand = exp(-pow(signedD / (0.045 + 0.035 * wideOpen), 2.0)) * yEnv;',
          '  float bleedOuter = smoothstep(0.24, -0.02, signedD) * smoothstep(-0.08, 0.04, signedD) * yEnv;',
          '  float bloodMask = clamp((lipBand * (0.75 + 0.65 * bloodFlow) + bleedOuter * dripStreaks * 0.92), 0.0, 1.0);',
          '  // Brilho de tensão cortante bem na fissura inicial quando o ar está rasgando',
          '  float tearEnergy = exp(-pow(signedD / 0.018, 2.0)) * yEnv * (1.25 - wideOpen * 0.45);',
          '  // Aura translúcida de distorção do tecido do ar em torno da fenda',
          '  float airWarp = exp(-pow(max(0.0, signedD) / (0.14 + wideOpen * 0.12), 2.0)) * yEnv * 0.55;',
          '  vec3 pureAbyss  = vec3(0.003, 0.001, 0.004);',
          '  vec3 darkBlood  = vec3(0.32, 0.006, 0.010);',
          '  vec3 freshBlood = vec3(1.18, 0.045, 0.035);',
          '  vec3 tearFlash  = vec3(2.20, 0.28, 0.16);',
          '  vec3 airShimmer = vec3(0.68, 0.16, 0.14);',
          '  // Névoa abissal muito sutil nas profundezas do vazio negro',
          '  float deepMist = pfbm(vec2(c.x * 3.8 + uTime * 0.18, vUv.y * 4.2 - uTime * 0.22));',
          '  vec3 insideCol = pureAbyss + vec3(0.055, 0.004, 0.008) * smoothstep(0.45, 0.92, deepMist) * (1.0 - smoothstep(-0.05, -0.22, signedD));',
          '  vec3 edgeCol = mix(darkBlood, freshBlood, clamp(bloodFlow * 1.15 + dripStreaks * 0.45, 0.0, 1.0));',
          '  vec3 col = mix(airShimmer * 0.65, edgeCol, clamp(bloodMask * 1.25, 0.0, 1.0));',
          '  col = mix(col, insideCol, voidMask);',
          '  col += tearFlash * tearEnergy * (0.70 + 0.45 * bloodFlow);',
          '  // Sangue escorrendo nas pontas inferiores da ruptura',
          '  float alpha = clamp(max(voidMask * 0.995, max(bloodMask * 0.96, max(tearEnergy * 0.95, airWarp * 0.55))) * inVert * smoothstep(0.0, 0.08, uOpen), 0.0, 0.995);',
          '  if (alpha < 0.01) discard;',
          '  gl_FragColor = vec4(col, alpha);',
          '}',
        ].join('\n'),
      });
      this.vortexMesh = new THREE.Mesh(vortexGeo, this.vortexMat);
      this.vortexMesh.renderOrder = 6;
      this.group.add(this.vortexMesh);

      // A2) ONDAS DE RUPTURA & REFRAÇÃO DO TECIDO DO AR AO REDOR DA FENDA!
      const distGeo = new THREE.PlaneGeometry(7.2, 6.8, 1, 1);
      distGeo.translate(0, 2.60, 0.08);
      this.distortMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        fog: false,
        uniforms: this.uniforms,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: [
          'uniform float uTime;',
          'uniform float uOpen;',
          'varying vec2 vUv;',
          'float dh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float dn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(dh(i),dh(i+vec2(1,0)),u.x),mix(dh(i+vec2(0,1)),dh(i+vec2(1,1)),u.x),u.y); }',
          'void main() {',
          '  if (uOpen < 0.01) discard;',
          '  vec2 c = (vUv - 0.5) * 2.0;',
          '  float rx = abs(c.x) / max(0.24, 0.24 + uOpen * 0.65);',
          '  float ry = abs(c.y) * 1.05;',
          '  float r = length(vec2(rx * 0.72, ry));',
          '  if (r > 1.05) discard;',
          '  float ang = atan(c.y, c.x);',
          '  float n1 = dn(vec2(ang * 6.0 - uTime * 2.2, r * 8.0 - uTime * 3.0));',
          '  float ripple = sin(r * 22.0 - uTime * 7.5 + n1 * 4.0) * 0.5 + 0.5;',
          '  float shockRing = smoothstep(0.22, 0.52, r) * (1.0 - smoothstep(0.62, 1.02, r));',
          '  // Fissuras secundárias elétricas/espaciais saindo do rasgo do ar!',
          '  float cracks = pow(smoothstep(0.62, 0.94, dn(vec2(ang * 14.0, r * 6.0 - uTime * 1.4))), 2.2) * (1.0 - r);',
          '  vec3 col = mix(vec3(0.55, 0.04, 0.06), vec3(1.45, 0.22, 0.14), ripple * n1 + cracks * 0.8);',
          '  float alpha = (shockRing * (0.16 + 0.34 * ripple * n1) + cracks * 0.45) * smoothstep(0.0, 0.18, uOpen) * 0.58;',
          '  gl_FragColor = vec4(col * alpha, alpha);',
          '}',
        ].join('\n'),
      });
      this.distortMesh = new THREE.Mesh(distGeo, this.distortMat);
      this.distortMesh.renderOrder = 7;
      this.group.add(this.distortMesh);

      // B) MOLDURA DE ESPINHOS OCULTA (substituída 100% pelo rasgo sangrando no tecido do ar!)
      this.frameGroup = new THREE.Group();
      this.frameGroup.visible = false;
      this.group.add(this.frameGroup);

      this.tendrilMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: true,
        side: THREE.DoubleSide,
        fog: false,
        uniforms: this.uniforms,
        vertexShader: [
          'uniform float uTime;',
          'uniform float uOpen;',
          'attribute float aSeed;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'varying float vSeed;',
          'void main() {',
          '  vUv = uv;',
          '  vSeed = aSeed;',
          '  vec3 p = position;',
          '  float pulse = sin(uTime * 3.8 + aSeed * 5.0 + uv.x * 12.0) * 0.028 * uOpen;',
          '  p += normal * pulse;',
          '  vec4 wp = modelMatrix * vec4(p, 1.0);',
          '  vWPos = wp.xyz;',
          '  vWNorm = normalize(mat3(modelMatrix) * normal);',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}',
        ].join('\n'),
        fragmentShader: [
          'uniform float uTime;',
          'uniform float uOpen;',
          'varying vec2 vUv;',
          'varying vec3 vWPos;',
          'varying vec3 vWNorm;',
          'varying float vSeed;',
          'float th(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float tn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(th(i),th(i+vec2(1,0)),u.x),mix(th(i+vec2(0,1)),th(i+vec2(1,1)),u.x),u.y); }',
          'void main() {',
          '  if (uOpen < 0.01) discard;',
          '  vec3 nW = normalize(vWNorm);',
          '  vec3 vD = normalize(cameraPosition - vWPos);',
          '  float fres = pow(max(1.0 - abs(dot(nW, vD)), 0.0001), 2.2);',
          '  float veinN = tn(vec2(vUv.x * 14.0 - uTime * 1.4 + vSeed, vUv.y * 5.0 + sin(vUv.x * 9.0) * 0.6));',
          '  float vein = smoothstep(0.56, 0.84, veinN);',
          '  vec3 obsBlack = vec3(0.028, 0.005, 0.008);',
          '  vec3 darkBlood = vec3(0.45, 0.015, 0.018);',
          '  vec3 glowRed = vec3(1.55, 0.10, 0.055);',
          '  vec3 col = mix(obsBlack, darkBlood, vein * 0.78);',
          '  col += glowRed * (fres * 0.82 + vein * 0.48 * (0.6 + 0.4 * sin(uTime * 5.0 + vSeed)));',
          '  float alpha = smoothstep(0.0, 0.20, uOpen);',
          '  gl_FragColor = vec4(col, alpha);',
          '}',
        ].join('\n'),
      });

      const makeSpikedTube = (pts, segU, segR, maxR, seedVal, taperBoth) => {
        const curve = new THREE.CatmullRomCurve3(pts);
        const frames = curve.computeFrenetFrames(segU, false);
        const pos = [], norm = [], uvs = [], seeds = [], idx = [];
        const P = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), tmp = new THREE.Vector3();
        for (let i = 0; i <= segU; i++) {
          const u = i / segU;
          curve.getPointAt(u, P);
          N.copy(frames.normals[i]);
          B.copy(frames.binormals[i]);
          const env = taperBoth
            ? Math.pow(Math.sin(u * Math.PI), 0.55)
            : Math.pow(1.0 - u, 1.15) * (0.45 + 0.55 * Math.min(1.0, u * 6.0));
          const organic = 0.72 + 0.34 * Math.sin(u * 15.0 + seedVal * 2.1);
          const rad = Math.max(0.004, maxR * env * organic);
          for (let j = 0; j <= segR; j++) {
            const a = (j / segR) * Math.PI * 2;
            const rib = 0.82 + 0.24 * Math.sin(a * 3.0 + u * 8.0 + seedVal);
            tmp.set(0, 0, 0).addScaledVector(N, Math.cos(a)).addScaledVector(B, Math.sin(a));
            pos.push(P.x + tmp.x * rad * rib, P.y + tmp.y * rad * rib, P.z + tmp.z * rad * rib);
            norm.push(tmp.x, tmp.y, tmp.z);
            uvs.push(u, j / segR);
            seeds.push(seedVal);
          }
        }
        const stride = segR + 1;
        for (let i = 0; i < segU; i++) {
          for (let j = 0; j < segR; j++) {
            const a = i * stride + j, b = a + stride, c = b + 1, d = a + 1;
            idx.push(a, b, d, b, c, d);
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
        g.setIndex(idx);
        g.computeVertexNormals();
        return g;
      };

      // Helper para contorno do arco gótico do portal
      const archPoint = (t, radMul, zOff) => {
        // t em [0..1] percorre base esq -> topo pontiagudo -> base dir
        const ang = Math.PI * (1.0 - t); // PI .. 0
        const rx = 1.65 * radMul;
        const ry = 2.42 * radMul;
        const x = Math.cos(ang) * rx * (1.0 - 0.18 * Math.pow(Math.sin(ang), 2.0));
        const y = Math.sin(ang) * ry + 2.05 + Math.pow(Math.sin(ang), 4.0) * 0.45;
        // Estica as pernas do arco até o chão (y=0)
        const legDrop = Math.pow(Math.abs(Math.cos(ang)), 2.2) * 2.15;
        return new THREE.Vector3(x, Math.max(0.0, y - legDrop), zOff);
      };

      // 14 tendões principais formando a moldura retorcida negra/vermelha
      for (let i = 0; i < 14; i++) {
        const pts = [];
        const radM = 0.92 + (i % 4) * 0.085;
        const zOff = ((i % 3) - 1) * 0.14;
        const segs = 18;
        for (let s = 0; s <= segs; s++) {
          const t = s / segs;
          const p = archPoint(t, radM, zOff);
          p.x += Math.sin(t * 14.0 + i * 1.7) * 0.11;
          p.y += Math.cos(t * 11.0 + i * 2.1) * 0.08;
          p.z += Math.sin(t * 10.0 + i * 2.7) * 0.10;
          pts.push(p);
        }
        const g = makeSpikedTube(pts, 28, 6, 0.14 - (i % 3) * 0.025, i * 1.37, true);
        this.frameGroup.add(new THREE.Mesh(g, this.tendrilMat));
      }

      // 28 garras e espinhos afiados projetando-se para fora e para cima do arco (igual à referência!)
      for (let i = 0; i < 28; i++) {
        const t = 0.03 + (i / 27) * 0.94;
        const base = archPoint(t, 1.02 + (i % 3) * 0.06, ((i % 2) - 0.5) * 0.14);
        const outDir = new THREE.Vector3(base.x, (base.y - 2.1) * 0.85, ((i % 5) - 2) * 0.15).normalize();
        const len = 0.48 + (i % 4) * 0.24 + (t > 0.42 && t < 0.58 ? 0.35 : 0);
        const curlDir = new THREE.Vector3(outDir.x * 0.65, outDir.y * 0.85 + 0.55, outDir.z + ((i % 2 === 0) ? 0.18 : -0.18)).normalize();
        const p0 = base.clone();
        const p1 = base.clone().addScaledVector(outDir, len * 0.48);
        const p2 = p1.clone().addScaledVector(curlDir, len * 0.62);
        const g = makeSpikedTube([p0, p1, p2], 12, 5, 0.095 + (i % 3) * 0.028, 30.0 + i * 1.9, false);
        this.frameGroup.add(new THREE.Mesh(g, this.tendrilMat));
      }

      // 14 raízes/garras cravadas na base esquerda e direita sobre a poça de sangue
      for (let i = 0; i < 14; i++) {
        const side = i < 7 ? -1 : 1;
        const k = i % 7;
        const a = (k / 6 - 0.5) * 1.85;
        const baseX = side * (1.55 + (k % 3) * 0.22);
        const p0 = new THREE.Vector3(baseX, 0.55 + (k % 2) * 0.35, Math.sin(a) * 0.35);
        const p1 = new THREE.Vector3(baseX + side * (0.45 + k * 0.08), 0.18, Math.sin(a) * 0.65);
        const p2 = new THREE.Vector3(baseX + side * (0.95 + k * 0.12), 0.02, Math.sin(a) * 1.05);
        const g = makeSpikedTube([p0, p1, p2], 10, 5, 0.11, 70.0 + i * 2.3, false);
        this.frameGroup.add(new THREE.Mesh(g, this.tendrilMat));
      }

      // C) POÇA / CROSTA ORGÂNICA DE SANGUE BRILHANTE NO CHÃO NA BASE DO PORTAL
      const poolGeo = new THREE.PlaneGeometry(5.8, 4.4, 1, 1);
      poolGeo.rotateX(-Math.PI / 2);
      this.poolMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        fog: false,
        uniforms: this.uniforms,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: [
          'uniform float uTime;',
          'uniform float uOpen;',
          'varying vec2 vUv;',
          'float bh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float bn(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(bh(i),bh(i+vec2(1,0)),u.x),mix(bh(i+vec2(0,1)),bh(i+vec2(1,1)),u.x),u.y); }',
          'void main() {',
          '  if (uOpen < 0.01) discard;',
          '  vec2 c = (vUv - 0.5) * 2.0;',
          '  float r = length(c);',
          '  float n1 = bn(c * 4.2 + vec2(uTime * 0.18, -uTime * 0.14));',
          '  float n2 = bn(c * 11.5 - vec2(n1 * 2.2));',
          '  float radMax = mix(0.10, 0.94, smoothstep(0.0, 0.72, uOpen));',
          '  float mask = smoothstep(radMax, radMax - 0.28, r + (n1 - 0.5) * 0.34);',
          '  if (mask < 0.01) discard;',
          '  float crack = pow(smoothstep(0.45, 0.82, n2), 1.8);',
          '  float centerGlow = exp(-r * r * 3.2);',
          '  vec3 darkCrust = vec3(0.06, 0.008, 0.010);',
          '  vec3 wetBlood  = vec3(0.48, 0.016, 0.020);',
          '  vec3 lavaRed   = vec3(1.65, 0.14, 0.06);',
          '  vec3 col = mix(darkCrust, wetBlood, smoothstep(0.25, 0.75, n1));',
          '  col += lavaRed * (crack * 0.85 + centerGlow * 0.92) * (0.75 + 0.25 * sin(uTime * 4.5));',
          '  gl_FragColor = vec4(col, mask * 0.92 * smoothstep(0.0, 0.22, uOpen));',
          '}',
        ].join('\n'),
      });
      this.poolMesh = new THREE.Mesh(poolGeo, this.poolMat);
      this.poolMesh.position.y = 0.07;
      this.poolMesh.renderOrder = 3;
      this.group.add(this.poolMesh);

      // D) NÉVOA / FUMAÇA AVERMELHADA-ESCURA SAINDO DAS BORDAS DO PORTAL (fiel à referência!)
      this.smokeTex = this._makeSoftSmokeTex();
      this.smokeSprites = [];
      for (let i = 0; i < 24; i++) {
        const spMat = new THREE.SpriteMaterial({
          map: this.smokeTex,
          color: i % 3 === 0 ? 0xaa1a22 : (i % 3 === 1 ? 0x52080d : 0xd63638),
          transparent: true,
          opacity: 0,
          depthWrite: false,
          fog: false,
        });
        const sp = new THREE.Sprite(spMat);
        this.group.add(sp);
        const t = (i + 0.5) / 24;
        const bp = archPoint(t, 1.05, 0);
        this.smokeSprites.push({
          sp,
          base: bp,
          age: (i / 24) * 1.8,
          life: 1.45 + (i % 5) * 0.24,
          vx: (bp.x > 0 ? 1 : -1) * (0.35 + (i % 4) * 0.18),
          vy: 0.45 + (i % 3) * 0.26,
          vz: ((i % 2 === 0 ? 1 : -1) * 0.22),
          baseS: 0.95 + (i % 4) * 0.35,
          endS: 2.35 + (i % 3) * 0.55,
          spin: (i % 2 === 0 ? 1 : -1) * 0.85,
        });
      }

      // D2) TAPETE DE FUMAÇA ESCURA / NEGRA RASTEIRA NO CHÃO SAINDO DO PORTAL SOB OS CASCOS DO CAVALO!
      const darkC = document.createElement('canvas');
      darkC.width = 128; darkC.height = 128;
      const dCtx = darkC.getContext('2d');
      const dG = dCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
      dG.addColorStop(0.0, 'rgba(14, 6, 8, 0.85)');
      dG.addColorStop(0.45, 'rgba(26, 8, 12, 0.52)');
      dG.addColorStop(0.78, 'rgba(42, 10, 14, 0.18)');
      dG.addColorStop(1.0, 'rgba(10, 2, 4, 0.0)');
      dCtx.fillStyle = dG;
      dCtx.fillRect(0, 0, 128, 128);
      this.darkSmokeTex = new THREE.CanvasTexture(darkC);
      this.groundSmokeSprites = [];
      for (let i = 0; i < 22; i++) {
        const gsMat = new THREE.SpriteMaterial({
          map: this.darkSmokeTex,
          color: i % 4 === 0 ? 0x3b0b10 : 0x160a0c,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          fog: false,
        });
        const sp = new THREE.Sprite(gsMat);
        this.group.add(sp);
        this.groundSmokeSprites.push({
          sp,
          age: (i / 22) * 2.2,
          life: 1.85 + (i % 5) * 0.28,
          ox: ((i % 7) - 3) * 0.45,
          vx: ((i % 5) - 2) * 0.38,
          vz: 1.35 + (i % 4) * 0.48,
          baseS: 1.35 + (i % 4) * 0.45,
          endS: 3.45 + (i % 3) * 0.75,
          spin: (i % 2 === 0 ? 1 : -1) * 0.65,
        });
      }

      // E) PROFUNDIDADE VOLUMÉTRICA 3D + ARCOS ELÉTRICOS CARMESINS + ANEL DE ONDA NO SOLO + LUZ CINEMATOGRÁFICA (v101)
      const tunGeo = new THREE.CylinderGeometry(1.75, 0.35, 3.6, 28, 12, true);
      tunGeo.rotateX(Math.PI / 2);
      tunGeo.translate(0, 2.38, -1.82);
      this.tunnelMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
        uniforms: this.uniforms,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: [
          'uniform float uTime; uniform float uOpen; varying vec2 vUv;',
          'float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
          'float n2(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),u.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),u.x),u.y); }',
          'void main(){',
          '  if (uOpen < 0.08) discard;',
          '  float d = vUv.y;',
          '  float swirl = n2(vec2(vUv.x * 10.0 + d * 4.5 - uTime * 0.9, d * 9.0 - uTime * 2.2));',
          '  float veins = smoothstep(0.54, 0.88, swirl) * (1.0 - d * 0.65);',
          '  vec3 col = mix(vec3(0.015, 0.002, 0.005), vec3(0.95, 0.08, 0.05), veins * 0.85);',
          '  float rim = smoothstep(0.0, 0.16, d) * (1.0 - smoothstep(0.76, 1.0, d));',
          '  float alpha = rim * smoothstep(0.15, 0.72, uOpen) * 0.88;',
          '  gl_FragColor = vec4(col, alpha);',
          '}',
        ].join('\n'),
      });
      this.tunnelMesh = new THREE.Mesh(tunGeo, this.tunnelMat);
      this.tunnelMesh.renderOrder = 5;
      this.group.add(this.tunnelMesh);

      // 6 arcos elétricos/fissuras carmesins 3D estalando em torno do rasgo do portal!
      this.portalBoltMat = new THREE.LineBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      this.portalBolts = [];
      for (let b = 0; b < 6; b++) {
        const segs = 12;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(segs * 3), 3));
        const ln = new THREE.Line(g, this.portalBoltMat);
        ln.frustumCulled = false;
        this.group.add(ln);
        this.portalBolts.push({ line: ln, segs, phase: b * 1.15, side: b % 2 === 0 ? 1 : -1 });
      }

      // Anel de distorção e brasas no chão expandindo quando o cavalo atravessa!
      const gRingGeo = new THREE.RingGeometry(0.6, 4.4, 48);
      gRingGeo.rotateX(-Math.PI / 2);
      gRingGeo.translate(0, 0.07, 0.55);
      this.groundWaveMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
        uniforms: this.uniforms,
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: [
          'uniform float uTime; uniform float uOpen; varying vec3 vP;',
          'void main(){',
          '  if (uOpen < 0.02) discard;',
          '  float r = length(vP.xz - vec2(0.0, 0.55)) / 4.4;',
          '  float w1 = exp(-pow((r - fract(uTime * 0.65)) * 12.0, 2.0));',
          '  float w2 = exp(-pow((r - fract(uTime * 0.65 + 0.5)) * 10.0, 2.0)) * 0.65;',
          '  float env = (1.0 - smoothstep(0.70, 1.0, r)) * smoothstep(0.0, 0.25, uOpen);',
          '  vec3 col = mix(vec3(0.85, 0.06, 0.05), vec3(1.85, 0.42, 0.20), w1);',
          '  float a = clamp((w1 + w2) * env * 0.68, 0.0, 0.85);',
          '  if (a < 0.01) discard;',
          '  gl_FragColor = vec4(col * a, a);',
          '}',
        ].join('\n'),
      });
      this.groundWaveMesh = new THREE.Mesh(gRingGeo, this.groundWaveMat);
      this.groundWaveMesh.renderOrder = 6;
      this.group.add(this.groundWaveMesh);

      this.sparkPoints = null;
      this.sparkMat = null;
      this.sparkMeta = [];
      this.light = new THREE.PointLight(0xd91824, 0.0, 28.0, 1.55);
      this.light.position.set(0, 2.4, 1.15);
      this.scene.add(this.light);
    }

    placeAt(pos, yaw) {
      const gy = this.getGroundY(pos.x, pos.z, pos.y);
      this.portalPos.set(pos.x, gy, pos.z);
      this.group.position.copy(this.portalPos);
      this.group.rotation.set(0, yaw, 0);
      this.portalForward.set(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
      if (this.light) {
        this.light.position.set(pos.x + Math.sin(yaw) * 1.15, gy + 2.4, pos.z + Math.cos(yaw) * 1.15);
      }
    }

    setOpen(openAmt) {
      this.openAmount = THREE.MathUtils.clamp(openAmt, 0, 1);
      this.uniforms.uOpen.value = this.openAmount;
      this.group.visible = this.openAmount > 0.004;
      // Mantém a moldura antiga oculta: o portal agora é o tecido do ar rasgando e sangrando!
      this.frameGroup.visible = false;
      if (this.tunnelMesh) {
        this.tunnelMesh.visible = this.openAmount > 0.08;
        const scX = 0.22 + THREE.MathUtils.smoothstep(this.openAmount, 0.15, 0.92) * 0.95;
        this.tunnelMesh.scale.set(scX, 0.65 + this.openAmount * 0.42, 1.0);
      }
      if (this.portalBoltMat) {
        this.portalBoltMat.opacity = this.openAmount > 0.05 ? (0.45 + 0.55 * Math.abs(Math.sin(this.time * 24.0))) * Math.min(1, this.openAmount * 1.4) : 0;
      }
      this.light.intensity = this.openAmount * 12.5;
    }

    update(dt) {
      if (!this.group.visible) return;
      this.time += dt;
      this.uniforms.uTime.value = this.time;
      const o = this.openAmount;
      const wideO = THREE.MathUtils.smoothstep(o, 0.24, 0.96);

      // Atualiza os 6 arcos elétricos/fissuras 3D carmesins em torno da fenda!
      if (this.portalBolts && this.portalBolts.length) {
        for (let b = 0; b < this.portalBolts.length; b++) {
          const pb = this.portalBolts[b];
          const attr = pb.line.geometry.attributes.position;
          const arr = attr.array;
          for (let s = 0; s < pb.segs; s++) {
            const u = s / (pb.segs - 1);
            const y = 0.25 + u * 4.45;
            const env = Math.sin(u * Math.PI);
            const edgeX = pb.side * (0.12 + wideO * 1.68 * env) + (Math.random() - 0.5) * 0.28 * env;
            const z = 0.18 + Math.sin(u * 9.0 + this.time * 16.0 + pb.phase) * 0.22 + (Math.random() - 0.5) * 0.18;
            arr[s * 3] = edgeX;
            arr[s * 3 + 1] = y + (Math.random() - 0.5) * 0.14;
            arr[s * 3 + 2] = z;
          }
          attr.needsUpdate = true;
        }
      }

      // Atualiza gotas/fios de sangue escuro escorrendo para baixo das bordas da ruptura no ar!
      for (let i = 0; i < this.smokeSprites.length; i++) {
        const s = this.smokeSprites[i];
        s.age += dt;
        if (s.age >= s.life) s.age -= s.life;
        const p = s.age / s.life;
        const side = (i % 2 === 0 ? 1 : -1);
        const startY = 0.65 + ((i * 0.618033) % 1) * 3.85;
        const edgeX = side * (0.08 + wideO * 1.45 * Math.sin(Math.min(1, startY / 4.6) * Math.PI));
        s.sp.position.set(
          edgeX + Math.sin(this.time * 2.4 + i) * 0.08,
          Math.max(0.08, startY - p * p * 2.25),
          s.base.z + (i % 3 - 1) * 0.08
        );
        const sc = THREE.MathUtils.lerp(0.28, 0.92, p) * (0.35 + 0.65 * o);
        s.sp.scale.set(sc * 0.42, sc * 1.45, 1);
        s.sp.material.rotation = 0;
        s.sp.material.opacity = Math.sin(p * Math.PI) * o * 0.56;
      }

      // Atualiza fumaça escura rasteira no chão avançando com o cavalo para fora do portal!
      if (this.groundSmokeSprites) {
        for (let i = 0; i < this.groundSmokeSprites.length; i++) {
          const g = this.groundSmokeSprites[i];
          g.age += dt;
          if (g.age >= g.life) g.age -= g.life;
          const p = g.age / g.life;
          g.sp.position.set(
            g.ox + g.vx * p * 1.4,
            0.22 + p * 0.45,
            0.15 + g.vz * p * 2.1
          );
          const sc = THREE.MathUtils.lerp(g.baseS, g.endS, p) * (0.45 + 0.55 * o);
          g.sp.scale.set(sc * 1.35, sc * 0.65, 1);
          g.sp.material.rotation += g.spin * dt;
          g.sp.material.opacity = Math.sin(p * Math.PI) * Math.min(1.0, o * 1.35) * 0.66;
        }
      }
    }
  }

  // =========================================================================
  // 2) SISTEMA COMPLETO DO CAVALO DO HERÓI (v85)
  //    - Carrega models/horse/cavalo_heroi.fbx (26 ossos -> completa 29 ossos
  //      adicionando 3 articulações reais na pata traseira direita!)
  //    - Animações esqueléticas: IDLE, WALK (4 tempos) e GALLOP (3 tempos +
  //      suspensão fiel à imagem de referência!)
  //    - Cauda 4 ossos + shader PBR realista com animação de CRINA, PELOS e
  //      PANOS + sombreamento cinematográfico + recorte 3D real no Portal!
  // =========================================================================
  class HeroHorseSystem {
    constructor(scene, getGroundYFn, sunDir, flightFX, carvableStampFn) {
      this.scene = scene;
      this.getGroundY = getGroundYFn || (() => 0);
      this.sunDir = (sunDir && sunDir.clone) ? sunDir.clone().normalize() : new THREE.Vector3(0.6, 0.5, -0.6).normalize();
      this.flightFX = flightFX || null;
      this.stampSandFn = carvableStampFn || null;

      this.portal = new BloodShadowPortal(scene, this.getGroundY);

      this.root = new THREE.Group();
      this.root.name = 'HeroWarHorseRoot';
      this.root.visible = false;
      this.scene.add(this.root);

      this.modelScale = 3.65; // 0.60 * 3.65 = 2.19m topo cabeça / ~1.58m cernelha — cavalo de guerra imponente!
      this.loaded = false;
      this.loading = false;
      this.pendingSummon = null;

      // Estados: 'hidden' | 'gesture' | 'portal_open' | 'emerge' | 'portal_close' | 'active' | 'dismiss_portal'
      this.state = 'hidden';
      this.stateTimer = 0;

      // Física e movimento
      this.pos = new THREE.Vector3();
      this.vel = new THREE.Vector3();
      this.yaw = 0;
      this.pitchSmooth = 0;
      this.rollSmooth = 0;
      this.speed = 0;
      this.isMounted = false;
      this.gaitPhase = 0;
      this.idleTime = 0;
      this.walkBlend = 0;
      this.gallopBlend = 0;
      this.hoofDustCd = 0;
      this.breathCd = 0;
      this.pawTapTimer = 0;

      // Posições de invocação
      this.emergeStart = new THREE.Vector3();
      this.emergeTarget = new THREE.Vector3();
      this.portalYaw = 0;

      // Uniforms do shader realista do cavalo (crina/pelos/panos + recorte do portal + sombreamento volumétrico!)
      this.horseShaderUniforms = {
        uHorseTime: { value: 0 },
        uHorseSpeed: { value: 0 },
        uHorseSunDir: { value: this.sunDir.clone() },
        uHorseRootPos: { value: new THREE.Vector3() },
        uHorseYaw: { value: 0 },
        uPortalClipActive: { value: 0 },
        uPortalPlanePos: { value: new THREE.Vector3() },
        uPortalPlaneNorm: { value: new THREE.Vector3(0, 0, 1) },
        uPortalGlowAmt: { value: 0 },
      };

      // Cache de ossos e eixos locais exatos
      this.rig = null;
      this.boneData = new Map();
      this._tmpQ = new THREE.Quaternion();
      this._tmpV = new THREE.Vector3();
      this._saddleWorld = new THREE.Vector3();
      this._muzzleWorld = new THREE.Vector3();

      this._buildContactShadow();
      this._buildBreathSteam();
      this._buildLeatherReins();
      this._buildLegMotionBlur();
      // Carregamento sob demanda ao acionar [C]/[M] -> evita baixar e parsear 4.95MB do cavalo na entrada pro mapa!
    }

    // Cordas de couro 3D reais (rédeas) ligando o freio do focinho às 2 mãos do guerreiro montado!
    _buildLeatherReins() {
      this.reinsGroup = new THREE.Group();
      this.reinsGroup.name = 'HorseLeatherReins';
      this.reinsGroup.visible = false;
      this.scene.add(this.reinsGroup);

      const leatherMat = new THREE.MeshStandardMaterial({
        color: 0x3b1f12,
        roughness: 0.72,
        metalness: 0.12,
      });
      const buckleMat = new THREE.MeshStandardMaterial({
        color: 0x262226,
        roughness: 0.35,
        metalness: 0.85,
      });

      this._reinSegs = 12;
      this._reinCurves = [];
      this._reinMeshes = [];
      this._reinRings = [];
      for (let side = 0; side < 2; side++) {
        const pts = [];
        for (let i = 0; i <= this._reinSegs; i++) pts.push(new THREE.Vector3());
        const curve = new THREE.CatmullRomCurve3(pts);
        const geo = new THREE.TubeGeometry(curve, 14, 0.015, 6, false);
        const mesh = new THREE.Mesh(geo, leatherMat);
        mesh.castShadow = true;
        mesh.frustumCulled = false;
        this.reinsGroup.add(mesh);
        this._reinCurves.push({ pts, curve });
        this._reinMeshes.push(mesh);

        // Argola metálica do freio na lateral do focinho
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.008, 6, 12), buckleMat);
        this.reinsGroup.add(ring);
        this._reinRings.push(ring);
      }
      // Alça/sobra de couro pendurada abaixo das mãos
      const tailGeo = new THREE.CylinderGeometry(0.011, 0.008, 0.38, 6);
      this._reinLoopMesh = new THREE.Mesh(tailGeo, leatherMat);
      this.reinsGroup.add(this._reinLoopMesh);
    }

    _updateLeatherReins(elapsed, leftHandPos, rightHandPos) {
      if (!this.reinsGroup || !this.root.visible || !this.rig || !this.rig.neck.length) {
        if (this.reinsGroup) this.reinsGroup.visible = false;
        return;
      }
      this.reinsGroup.visible = true;
      const muzzle = this.rig.neck[this.rig.neck.length - 1];
      const neckMid = this.rig.neck[Math.min(1, this.rig.neck.length - 1)];
      const bitCenter = this._muzzleWorld;
      muzzle.getWorldPosition(bitCenter);

      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      const rx = -fz, rz = fx;
      const gWave = Math.sin(elapsed * 14.0) * (0.012 + this.gallopBlend * 0.045);

      const saddleBase = this._saddleWorld;
      this.getSaddleTransform(saddleBase);

      for (let s = 0; s < 2; s++) {
        const sign = s === 0 ? -1 : 1; // 0 = esq, 1 = dir
        // Ponto do freio na lateral da boca do cavalo
        const p0 = new THREE.Vector3(
          bitCenter.x + fx * 0.05 + rx * sign * 0.14,
          bitCenter.y - 0.10,
          bitCenter.z + fz * 0.05 + rz * sign * 0.14
        );
        this._reinRings[s].position.copy(p0);
        this._reinRings[s].rotation.set(0, this.yaw + Math.PI * 0.5, 0);

        // Destino: mão esquerda/direita do guerreiro quando montado, ou encostado no topo do pescoço/sela quando desmontado!
        let pEnd;
        if (this.isMounted && leftHandPos && rightHandPos) {
          pEnd = (s === 0 ? leftHandPos : rightHandPos).clone();
        } else {
          const nkP = new THREE.Vector3();
          neckMid.getWorldPosition(nkP);
          pEnd = new THREE.Vector3(
            THREE.MathUtils.lerp(nkP.x, saddleBase.x, 0.58) + rx * sign * 0.18,
            THREE.MathUtils.lerp(nkP.y, saddleBase.y, 0.58) + 0.08,
            THREE.MathUtils.lerp(nkP.z, saddleBase.z, 0.58) + rz * sign * 0.18
          );
        }

        const cData = this._reinCurves[s];
        const sag = this.isMounted ? (0.12 - this.gallopBlend * 0.04) : 0.18;
        for (let i = 0; i <= this._reinSegs; i++) {
          const u = i / this._reinSegs;
          const arch = Math.sin(u * Math.PI);
          cData.pts[i].set(
            THREE.MathUtils.lerp(p0.x, pEnd.x, u) + rx * sign * arch * 0.05,
            THREE.MathUtils.lerp(p0.y, pEnd.y, u) - arch * sag + arch * gWave * (s === 0 ? 1 : -0.8),
            THREE.MathUtils.lerp(p0.z, pEnd.z, u) + rz * sign * arch * 0.05
          );
        }
        const newGeo = new THREE.TubeGeometry(cData.curve, 12, 0.015, 5, false);
        this._reinMeshes[s].geometry.dispose();
        this._reinMeshes[s].geometry = newGeo;
      }

      if (this.isMounted && leftHandPos && rightHandPos) {
        this._reinLoopMesh.visible = true;
        this._reinLoopMesh.position.set(
          (leftHandPos.x + rightHandPos.x) * 0.5 + fx * 0.06,
          (leftHandPos.y + rightHandPos.y) * 0.5 - 0.18,
          (leftHandPos.z + rightHandPos.z) * 0.5 + fz * 0.06
        );
        this._reinLoopMesh.rotation.set(0.25 + this.gallopBlend * 0.55, this.yaw, gWave * 4.0);
      } else {
        this._reinLoopMesh.visible = false;
      }
    }

    // Efeito de movimento (motion blur suave) seguindo as 4 pernas do cavalo durante a corrida/galope!
    _buildLegMotionBlur() {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 64;
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 32, 128, 32);
      g.addColorStop(0.0, 'rgba(30, 14, 14, 0.0)');
      g.addColorStop(0.35, 'rgba(95, 22, 24, 0.28)');
      g.addColorStop(0.78, 'rgba(175, 42, 32, 0.44)');
      g.addColorStop(1.0, 'rgba(220, 120, 75, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 64);
      const tex = new THREE.CanvasTexture(c);
      this.legBlurGroup = new THREE.Group();
      this.scene.add(this.legBlurGroup);
      this.legBlurs = [];
      for (let i = 0; i < 4; i++) {
        const geo = new THREE.PlaneGeometry(0.95, 0.42);
        const mat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const m = new THREE.Mesh(geo, mat);
        m.visible = false;
        m.frustumCulled = false;
        this.legBlurGroup.add(m);
        this.legBlurs.push({ mesh: m, prev: new THREE.Vector3(), hasPrev: false });
      }
    }

    _updateLegMotionBlur(dt) {
      if (!this.legBlurs || !this.rig || !this.root.visible) return;
      const chains = [this.rig.FL, this.rig.FR, this.rig.RL, this.rig.RR];
      const show = this.gallopBlend > 0.18 && this.speed > 6.5;
      const wp = new THREE.Vector3();
      const velDir = new THREE.Vector3();
      for (let i = 0; i < 4; i++) {
        const lb = this.legBlurs[i];
        const ch = chains[i];
        if (!show || !ch || ch.length < 3) {
          lb.mesh.visible = false;
          lb.hasPrev = false;
          continue;
        }
        ch[ch.length - 1].getWorldPosition(wp);
        if (!lb.hasPrev) {
          lb.prev.copy(wp);
          lb.hasPrev = true;
          lb.mesh.visible = false;
          continue;
        }
        velDir.subVectors(wp, lb.prev);
        const legSpd = velDir.length() / Math.max(0.004, dt);
        lb.prev.copy(wp);
        if (legSpd < 4.5) {
          lb.mesh.visible = false;
          continue;
        }
        lb.mesh.visible = true;
        velDir.normalize();
        const stretch = THREE.MathUtils.clamp(legSpd * 0.045, 0.45, 1.35);
        lb.mesh.position.copy(wp).addScaledVector(velDir, -stretch * 0.42);
        lb.mesh.position.y = Math.max(lb.mesh.position.y + 0.14, this.pos.y + 0.18);
        lb.mesh.scale.set(stretch, 0.85, 1);
        lb.mesh.rotation.set(0, this.yaw + Math.PI * 0.5, Math.atan2(velDir.y, Math.hypot(velDir.x, velDir.z)) * 0.5);
        lb.mesh.material.opacity = THREE.MathUtils.clamp((legSpd - 4.5) / 18.0, 0, 1) * this.gallopBlend * 0.42;
      }
    }

    _buildContactShadow() {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
      g.addColorStop(0.0, 'rgba(18, 8, 4, 0.72)');
      g.addColorStop(0.55, 'rgba(24, 11, 5, 0.36)');
      g.addColorStop(1.0, 'rgba(24, 11, 5, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      const tex = new THREE.CanvasTexture(c);
      const geo = new THREE.PlaneGeometry(2.05, 3.65);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      });
      this.shadowMesh = new THREE.Mesh(geo, mat);
      this.shadowMesh.position.y = 0.06;
      this.root.add(this.shadowMesh);
    }

    _buildBreathSteam() {
      const c = document.createElement('canvas');
      c.width = 64; c.height = 64;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0.0, 'rgba(245, 240, 232, 0.52)');
      g.addColorStop(0.55, 'rgba(225, 215, 204, 0.20)');
      g.addColorStop(1.0, 'rgba(210, 200, 190, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c);
      this.breathGroup = new THREE.Group();
      this.scene.add(this.breathGroup);
      this.breathPool = [];
      for (let i = 0; i < 12; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: tex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          fog: false,
        }));
        sp.visible = false;
        this.breathGroup.add(sp);
        this.breathPool.push({ sp, active: false, age: 0, life: 0.9, vel: new THREE.Vector3() });
      }
      this.breathIdx = 0;
    }

    preloadModel() {
      if (this.loaded || this.loading || typeof THREE.FBXLoader === 'undefined') return;
      this.loading = true;
      const loader = new THREE.FBXLoader();
      loader.load(
        'models/horse/cavalo_heroi.fbx?v=85',
        (fbx) => {
          this._setupHorseModel(fbx);
          this.loaded = true;
          this.loading = false;
          if (this.pendingSummon) {
            const fn = this.pendingSummon;
            this.pendingSummon = null;
            fn();
          }
        },
        undefined,
        (err) => {
          this.loading = false;
          console.warn('[HeroHorseSystem] Falha ao carregar cavalo_heroi.fbx:', err);
        }
      );
    }

    // Repara o rig & skinning do cavalo ANTES de escalar modelWrap (escala 1.0 -> erro ZERO na bind pose!):
    // 1) Desgruda vértices das patas traseiras que o auto-rigger prendeu nos ossos dianteiros (tripo0_*) ou na cauda (bone_19)!
    // 2) Completa a pata traseira direita (bone_25) com 3 ossos filhos reais (joelho/jarrete, canela, casco) sem grudar no pano!
    _upgradeRearRightLegRig(skinnedMesh, fbxRoot) {
      if (!skinnedMesh || !skinnedMesh.skeleton) return;
      const skel = skinnedMesh.skeleton;
      const bones = skel.bones;
      const idxOf = (n) => bones.findIndex((b) => b.name === n);
      const b25Idx = idxOf('bone_25');
      const rl1Idx = idxOf('tripo1_Left_Limb_1');
      const rl2Idx = idxOf('tripo1_Left_Limb_2');
      const rl3Idx = idxOf('tripo1_Left_Limb_3');
      const rl4Idx = idxOf('tripo1_Left_Limb_4');
      const hipsIdx = idxOf('tripo1_Left_Limb_0');
      const spineIdx = idxOf('tripoSpine_0');
      const b19Idx = idxOf('bone_19');
      if (b25Idx < 0 || rl1Idx < 0 || rl2Idx < 0 || rl3Idx < 0 || rl4Idx < 0) return;

      fbxRoot.updateMatrixWorld(true);
      const b25 = bones[b25Idx];
      const left2 = bones[rl2Idx];
      const left3 = bones[rl3Idx];
      const left4 = bones[rl4Idx];

      const wp2 = new THREE.Vector3(); left2.getWorldPosition(wp2); wp2.x = -Math.abs(wp2.x);
      const wp3 = new THREE.Vector3(); left3.getWorldPosition(wp3); wp3.x = -Math.abs(wp3.x);
      const wp4 = new THREE.Vector3(); left4.getWorldPosition(wp4); wp4.x = -Math.abs(wp4.x);

      const addChildAtWorld = (parentBone, name, worldTarget) => {
        parentBone.updateMatrixWorld(true);
        const child = new THREE.Bone();
        child.name = name;
        child.position.copy(parentBone.worldToLocal(worldTarget.clone()));
        parentBone.add(child);
        child.updateMatrixWorld(true);
        return child;
      };

      const rrKnee  = addChildAtWorld(b25, 'rearRight_Knee', wp2);
      const rrAnkle = addChildAtWorld(rrKnee, 'rearRight_Ankle', wp3);
      const rrHoof  = addChildAtWorld(rrAnkle, 'rearRight_Hoof', wp4);

      const idxKnee  = bones.length; bones.push(rrKnee);
      const idxAnkle = bones.length; bones.push(rrAnkle);
      const idxHoof  = bones.length; bones.push(rrHoof);

      // boneInverse EXATO: bone.matrixWorld * boneInverse * bindMatrix === mesh.matrixWorld -> 0.0000 de erro na bind pose!
      const invMat = (b) => {
        b.updateMatrixWorld(true);
        return new THREE.Matrix4()
          .copy(b.matrixWorld)
          .invert()
          .multiply(skinnedMesh.matrixWorld)
          .multiply(skinnedMesh.bindMatrixInverse);
      };
      skel.boneInverses.push(invMat(rrKnee), invMat(rrAnkle), invMat(rrHoof));
      skel.boneMatrices = new Float32Array(bones.length * 16);
      if (skel.boneTexture) {
        skel.boneTexture.dispose();
        skel.boneTexture = null;
      }

      const frontBoneSet = new Set([
        idxOf('tripo0_Left_Limb_0'), idxOf('tripo0_Left_Limb_1'), idxOf('tripo0_Left_Limb_2'), idxOf('tripo0_Left_Limb_3'),
        idxOf('tripo0_Right_Limb_0'), idxOf('tripo0_Right_Limb_1'), idxOf('tripo0_Right_Limb_2'), idxOf('tripo0_Right_Limb_3'),
      ]);
      const tailBoneSet = new Set([idxOf('tripoTail_0'), idxOf('tripoTail_1'), b19Idx, idxOf('bone_20')]);

      const geo = skinnedMesh.geometry;
      const posAttr = geo.attributes.position;
      const siAttr = geo.attributes.skinIndex;
      const swAttr = geo.attributes.skinWeight;
      if (!posAttr || !siAttr || !swAttr) return;

      const vW = new THREE.Vector3();
      const siArr = siAttr.array;
      const swArr = swAttr.array;
      const yKnee = wp2.y, yAnkle = wp3.y, yHoof = wp4.y;

      // Helper para atribuir uma cadeia de 4 segmentos de perna por altura Y
      const assignRearChain = (base4, y, chain) => {
        let a = chain[0], b = chain[1], bl = 0;
        if (y > yKnee + 0.025) {
          a = chain[0]; b = chain[0]; bl = 0;
        } else if (y > yAnkle + 0.015) {
          a = chain[0]; b = chain[1];
          bl = THREE.MathUtils.clamp((yKnee + 0.025 - y) / Math.max(0.04, (yKnee + 0.025) - (yAnkle + 0.015)), 0, 1);
        } else if (y > yHoof + 0.022) {
          a = chain[1]; b = chain[2];
          bl = THREE.MathUtils.clamp((yAnkle + 0.015 - y) / Math.max(0.03, (yAnkle + 0.015) - (yHoof + 0.022)), 0, 1);
        } else {
          a = chain[2]; b = chain[3];
          bl = THREE.MathUtils.clamp((yHoof + 0.022 - y) / 0.035, 0, 1);
        }
        siArr[base4] = a; siArr[base4 + 1] = b; siArr[base4 + 2] = 0; siArr[base4 + 3] = 0;
        swArr[base4] = 1.0 - bl; swArr[base4 + 1] = bl; swArr[base4 + 2] = 0; swArr[base4 + 3] = 0;
      };

      const chainRL = [rl1Idx, rl2Idx, rl3Idx, rl4Idx];
      const chainRR = [b25Idx, idxKnee, idxAnkle, idxHoof];

      for (let i = 0; i < posAttr.count; i++) {
        vW.fromBufferAttribute(posAttr, i).applyMatrix4(skinnedMesh.matrixWorld);
        const base4 = i * 4;

        // 1) CORRIGE BUG DO AUTO-RIGGER: vértices da metade traseira (z < -0.04) presos em ossos DIANTEIROS ou em bone_19 fora da cauda!
        let hasBadFront = false;
        let hasBadTail = false;
        let hasB25 = false;
        for (let k = 0; k < 4; k++) {
          const bi = siArr[base4 + k];
          const wt = swArr[base4 + k];
          if (wt <= 0.02) continue;
          if (vW.z < -0.04 && frontBoneSet.has(bi)) hasBadFront = true;
          if (vW.z > -0.255 && tailBoneSet.has(bi)) hasBadTail = true;
          if (bi === b25Idx && wt > 0.12) hasB25 = true;
        }

        if (hasBadFront || hasBadTail) {
          if (vW.z < -0.06 && vW.z > -0.255 && vW.y < 0.30 && Math.abs(vW.x) > 0.035) {
            assignRearChain(base4, vW.y, vW.x < 0 ? chainRR : chainRL);
          } else if (hipsIdx >= 0) {
            siArr[base4] = hipsIdx; siArr[base4 + 1] = 0; siArr[base4 + 2] = 0; siArr[base4 + 3] = 0;
            swArr[base4] = 1; swArr[base4 + 1] = 0; swArr[base4 + 2] = 0; swArr[base4 + 3] = 0;
          }
          continue;
        }

        // 2) DESGRUDA PANO / BARDA LATERAL DA PATA TRASEIRA DIREITA:
        //    Se o vértice está na saia/pano da barriga (z > -0.085) ou acima da garupa (y > 0.32), NÃO deixa esticar com a pata!
        if (hasB25) {
          if (vW.z > -0.085 || (vW.y > 0.29 && vW.x > -0.04)) {
            const bodyBone = (vW.z > -0.03 && spineIdx >= 0) ? spineIdx : hipsIdx;
            if (bodyBone >= 0) {
              siArr[base4] = bodyBone; siArr[base4 + 1] = 0; siArr[base4 + 2] = 0; siArr[base4 + 3] = 0;
              swArr[base4] = 1; swArr[base4 + 1] = 0; swArr[base4 + 2] = 0; swArr[base4 + 3] = 0;
            }
          } else if (vW.y < yKnee + 0.025 && vW.z <= -0.085 && vW.z >= -0.255) {
            // Pata traseira direita real -> subdivide suavemente nas 4 articulações (coxa -> jarrete -> canela -> casco)!
            assignRearChain(base4, vW.y, chainRR);
          }
        }
      }
      siAttr.needsUpdate = true;
      swAttr.needsUpdate = true;
    }

    _injectRealisticHorseShader(mat) {
      const uniforms = this.horseShaderUniforms;
      mat.customProgramCacheKey = () => 'hero_war_horse_volumetric_v87';
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uHorseTime = uniforms.uHorseTime;
        shader.uniforms.uHorseSpeed = uniforms.uHorseSpeed;
        shader.uniforms.uHorseSunDir = uniforms.uHorseSunDir;
        shader.uniforms.uHorseRootPos = uniforms.uHorseRootPos;
        shader.uniforms.uHorseYaw = uniforms.uHorseYaw;
        shader.uniforms.uPortalClipActive = uniforms.uPortalClipActive;
        shader.uniforms.uPortalPlanePos = uniforms.uPortalPlanePos;
        shader.uniforms.uPortalPlaneNorm = uniforms.uPortalPlaneNorm;
        shader.uniforms.uPortalGlowAmt = uniforms.uPortalGlowAmt;

        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', [
            '#include <common>',
            'uniform float uHorseTime;',
            'uniform float uHorseSpeed;',
            'uniform vec3 uHorseRootPos;',
            'uniform float uHorseYaw;',
            'varying vec3 vHorseWPos;',
            'varying vec3 vHorseWNorm;',
            'varying vec3 vHorseBodyPos;',
            'varying float vHorseHairMask;',
          ].join('\n'))
          .replace('#include <project_vertex>', [
            'vec3 hW = (modelMatrix * vec4(transformed, 1.0)).xyz;',
            '// Converte para espaço REAL do corpo do cavalo (Y = altura 0..2.2m, Z = frente-trás, X = esq-dir!)',
            'vec3 hRel = hW - uHorseRootPos;',
            'float hCy = cos(-uHorseYaw), hSy = sin(-uHorseYaw);',
            'vec3 hBody = vec3(hRel.x * hCy + hRel.z * hSy, hRel.y, -hRel.x * hSy + hRel.z * hCy);',
            '// Animação viva de VENTO NA CRINA (mesmo parado!), CAUDA e pontas dos PANOS (eixos reais -> ZERO deformação nas patas!)',
            'float hMane  = smoothstep(1.32, 1.78, hBody.y) * smoothstep(0.28, 0.85, hBody.z) * smoothstep(1.52, 0.92, hBody.z) * (1.0 - smoothstep(0.08, 0.28, abs(hBody.x)));',
            'float hTail  = smoothstep(-0.88, -1.25, hBody.z) * smoothstep(0.18, 1.30, hBody.y);',
            'float hCloth = smoothstep(0.30, 0.48, abs(hBody.x)) * smoothstep(0.42, 0.72, hBody.y) * smoothstep(1.38, 0.96, hBody.y) * smoothstep(-0.55, -0.15, hBody.z) * smoothstep(0.85, 0.45, hBody.z);',
            'float spdF = 0.55 + clamp(uHorseSpeed / 14.0, 0.0, 1.45);',
            'float wPh = uHorseTime * (4.6 + spdF * 5.8);',
            'vec3 swayBody = vec3(0.0);',
            'swayBody.x += (sin(wPh - hBody.z * 7.5 + hBody.y * 5.0) * 0.044 + sin(wPh * 1.7 + hBody.y * 9.0) * 0.018) * spdF * hMane;',
            'swayBody.y += cos(wPh * 1.25 - hBody.z * 6.0) * 0.024 * spdF * hMane;',
            'swayBody.z -= (0.018 + 0.026 * clamp(uHorseSpeed / 12.0, 0.0, 1.0)) * hMane;',
            'swayBody.x += sin(wPh * 1.15 + hBody.y * 6.5) * 0.036 * spdF * hTail;',
            'swayBody.x += sin(wPh * 1.4 - hBody.z * 5.5 + hBody.y * 4.5) * 0.032 * spdF * hCloth;',
            'swayBody.z -= (0.022 * spdF) * (hCloth * 0.8 + hMane * 0.6);',
            '// Volta swayBody para world-space',
            'float hCy2 = cos(uHorseYaw), hSy2 = sin(uHorseYaw);',
            'hW.x += swayBody.x * hCy2 + swayBody.z * hSy2;',
            'hW.y += swayBody.y;',
            'hW.z += -swayBody.x * hSy2 + swayBody.z * hCy2;',
            'vHorseWPos = hW;',
            'vHorseBodyPos = hBody;',
            'vHorseWNorm = normalize((vec4(normalize(transformedNormal), 0.0) * viewMatrix).xyz);',
            'vHorseHairMask = clamp(hMane + hTail * 0.85 + hCloth * 0.6, 0.0, 1.0);',
            'vec4 mvPosition = viewMatrix * vec4(hW, 1.0);',
            'gl_Position = projectionMatrix * mvPosition;',
          ].join('\n'));

        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', [
            '#include <common>',
            'uniform float uHorseTime;',
            'uniform vec3 uHorseSunDir;',
            'uniform float uPortalClipActive;',
            'uniform vec3 uPortalPlanePos;',
            'uniform vec3 uPortalPlaneNorm;',
            'uniform float uPortalGlowAmt;',
            'varying vec3 vHorseWPos;',
            'varying vec3 vHorseWNorm;',
            'varying vec3 vHorseBodyPos;',
            'varying float vHorseHairMask;',
            'float hTexBumpU;',
            'float hTexBumpV;',
            'float hCavityVar;',
            'float hhHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
            'float hhNoise(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(hhHash(i),hhHash(i+vec2(1,0)),u.x),mix(hhHash(i+vec2(0,1)),hhHash(i+vec2(1,1)),u.x),u.y); }',
          ].join('\n'))
          .replace('#include <map_fragment>', [
            // RECORTE ESPACIAL REAL DO PORTAL: tudo que está atrás da boca do portal é ocultado, revelando borda carmesim viva ao atravessar!
            'float hPortalEdgeGlow = 0.0;',
            'if (uPortalClipActive > 0.5) {',
            '  float pDist = dot(vHorseWPos - uPortalPlanePos, normalize(uPortalPlaneNorm));',
            '  float pJit = (hhNoise(vHorseWPos.xy * 6.5 + vec2(0.0, uHorseTime * 2.2)) - 0.5) * 0.10;',
            '  if (pDist + pJit < 0.0) discard;',
            '  hPortalEdgeGlow = exp(-max(0.0, pDist + pJit) * 10.5);',
            '}',
            '#include <map_fragment>',
            '// RELEVO VOLUMÉTRICO 3D DERIVADO DA PRÓPRIA TEXTURA 4K (fivelas, cintos, armadura, crina, pelos e rasgos saltam em 3D!)',
            '#ifdef USE_MAP',
            '  float hEpsUv = 0.0011;',
            '  vec3 hT0 = mapTexelToLinear(texture2D(map, vUv)).rgb;',
            '  vec3 hTU = mapTexelToLinear(texture2D(map, vUv + vec2(hEpsUv, 0.0))).rgb;',
            '  vec3 hTV = mapTexelToLinear(texture2D(map, vUv + vec2(0.0, hEpsUv))).rgb;',
            '  float hL0 = dot(hT0, vec3(0.32, 0.52, 0.16));',
            '  float hLU = dot(hTU, vec3(0.32, 0.52, 0.16));',
            '  float hLV = dot(hTV, vec3(0.32, 0.52, 0.16));',
            '  hTexBumpU = clamp((hLU - hL0) * 9.5, -1.0, 1.0);',
            '  hTexBumpV = clamp((hLV - hL0) * 9.5, -1.0, 1.0);',
            '  hCavityVar = smoothstep(0.02, 0.28, hL0);',
            '#else',
            '  hTexBumpU = 0.0; hTexBumpV = 0.0; hCavityVar = 0.5;',
            '#endif',
            '// Micro-fios de pelagem + textura de couro/aço escuro (ZERO poeira amarelada lavando o cavalo!)',
            'float furStrand = hhNoise(vec2(vHorseBodyPos.z * 32.0, vHorseBodyPos.y * 68.0 + vHorseBodyPos.x * 26.0));',
            'float leatherGrit = hhNoise(vec2(vHorseBodyPos.z * 14.0 + vHorseBodyPos.x * 14.0, vHorseBodyPos.y * 18.0));',
            'diffuseColor.rgb *= mix(0.84, 1.16, furStrand * 0.52 + leatherGrit * 0.48);',
            '// Contraste profundo e saturado preservando 100% do preto-obsidiana e vermelho-sangue da textura original!',
            'diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.0008)), vec3(1.18)) * 1.12;',
          ].join('\n'))
          .replace('#include <normal_fragment_maps>', [
            '#include <normal_fragment_maps>',
            '// NORMAL MAP VOLUMÉTRICO 3D REAL (tira 100% o aspecto liso: cintos, armaduras, músculos, pelos e rasgos ficam em 3D tátil!)',
            'vec3 hNw = normalize(vHorseWNorm);',
            'vec3 hRefUp = abs(hNw.y) > 0.94 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);',
            'vec3 hTanU = normalize(cross(hRefUp, hNw));',
            'vec3 hTanV = normalize(cross(hNw, hTanU));',
            'float furB1 = hhNoise(vec2(vHorseBodyPos.z * 42.0, vHorseBodyPos.y * 78.0)) - hhNoise(vec2(vHorseBodyPos.z * 42.0 + 0.16, vHorseBodyPos.y * 78.0));',
            'float furB2 = hhNoise(vec2(vHorseBodyPos.z * 42.0, vHorseBodyPos.y * 78.0)) - hhNoise(vec2(vHorseBodyPos.z * 42.0, vHorseBodyPos.y * 78.0 + 0.16));',
            'vec3 hVolWN = normalize(hNw - hTanU * (hTexBumpU * 0.82 + furB1 * 0.95) - hTanV * (hTexBumpV * 0.82 + furB2 * 0.95));',
            'vec3 hVolVN = normalize((viewMatrix * vec4(hVolWN, 0.0)).xyz);',
            'normal = normalize(mix(normal, hVolVN, 0.88));',
          ].join('\n'))
          .replace('#include <aomap_fragment>', [
            '#include <aomap_fragment>',
            '// AO volumétrico + controle das 2 luzes solares -> ZERO brilho amarelo/branco estourado na frente do cavalo!',
            'vec3 hNW = normalize(vHorseWNorm);',
            'float bellyAO = mix(0.44, 1.04, smoothstep(-0.55, 0.45, hNW.y));',
            'float legInnerAO = mix(0.68, 1.0, smoothstep(0.08, 0.42, abs(vHorseBodyPos.x)));',
            'float hAO = clamp(bellyAO * mix(legInnerAO, 1.0, smoothstep(0.85, 1.35, vHorseBodyPos.y)) * mix(0.76, 1.08, hCavityVar), 0.34, 1.06);',
            'reflectedLight.indirectDiffuse *= hAO * 0.82;',
            'reflectedLight.directDiffuse *= 0.62 * mix(0.74, 1.06, hAO);',
            'reflectedLight.directSpecular *= 0.28;',
            'reflectedLight.indirectSpecular *= 0.35;',
          ].join('\n'))
          .replace('#include <dithering_fragment>', [
            'vec3 hNFinal = normalize(vHorseWNorm);',
            'vec3 hViewD  = normalize(cameraPosition - vHorseWPos);',
            'vec3 hSunD   = normalize(uHorseSunDir);',
            'float hFres  = pow(max(1.0 - abs(dot(hNFinal, hViewD)), 0.0001), 3.4);',
            'float hSunF  = smoothstep(-0.08, 0.82, dot(hNFinal, hSunD));',
            '// Apenas rim-light fino e contido nas bordas (ZERO clarão amarelado cobrindo o cavalo!)',
            'gl_FragColor.rgb += vec3(0.92, 0.58, 0.34) * (hFres * hSunF * 0.16);',
            '// Compressão fílmica suave de highlights -> mantém 100% do detalhe preto/vermelho volumétrico!',
            'gl_FragColor.rgb = gl_FragColor.rgb / (vec3(1.0) + max(gl_FragColor.rgb - vec3(0.68), vec3(0.0)) * 0.72);',
            '// Brilho carmesim do portal na linha exata em que o cavalo atravessa a membrana dimensional!',
            'if (uPortalClipActive > 0.5 || uPortalGlowAmt > 0.01) {',
            '  gl_FragColor.rgb += vec3(1.55, 0.12, 0.07) * (hPortalEdgeGlow * 1.85 + hFres * uPortalGlowAmt * 0.55);',
            '}',
            '#include <dithering_fragment>',
          ].join('\n'));
      };
    }

    _setupHorseModel(fbx) {
      let mainSkinned = null;
      fbx.traverse((c) => {
        if (c.isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
          c.frustumCulled = false;
          if (c.isSkinnedMesh) mainSkinned = c;

          const mats = Array.isArray(c.material) ? c.material : [c.material];
          const newMats = mats.map((oldM) => {
            const m = new THREE.MeshStandardMaterial({
              map: oldM.map || null,
              normalMap: oldM.normalMap || null,
              color: new THREE.Color(0xffffff),
              roughness: 0.72,
              metalness: 0.22,
              skinning: Boolean(c.isSkinnedMesh),
            });
            if (m.map) {
              if ('encoding' in m.map && THREE.sRGBEncoding) m.map.encoding = THREE.sRGBEncoding;
              m.map.anisotropy = 16;
            }
            this._injectRealisticHorseShader(m);
            return m;
          });
          c.material = Array.isArray(c.material) ? newMats : newMats[0];
        }
      });

      // CRÍTICO: repara o rig & skinning ANTES de escalar modelWrap (em escala 1.0 -> ZERO erro de bindMatrix!)
      if (mainSkinned) {
        try {
          this._upgradeRearRightLegRig(mainSkinned, fbx);
        } catch (e) {
          console.warn('[HeroHorseSystem] Falha ao reparar pata traseira direita:', e);
        }
      }

      this.modelWrap = new THREE.Group();
      this.modelWrap.scale.setScalar(this.modelScale);
      this.modelWrap.add(fbx);
      this.root.add(this.modelWrap);

      // Garante pés exatamente rente ao chão (com folga de 4cm para impacto do galope nunca afundar)
      this.fbxRoot = fbx;
      this.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(this.modelWrap);
      if (isFinite(box.min.y)) {
        fbx.position.y -= (box.min.y - 0.04) / this.modelScale;
      }

      // Captura todos os ossos para referências de sela/cascos/freio e inicializa AnimationMixer com os 6 clipes do Sleipner!
      this.root.updateMatrixWorld(true);
      const byName = {};
      fbx.traverse((c) => {
        if (c.isBone) {
          byName[c.name] = c;
          this.boneData.set(c, {
            restPos: c.position.clone(),
            restQuat: c.quaternion.clone(),
          });
        }
      });

      this.mixer = new THREE.AnimationMixer(fbx);
      this.animActions = {};
      this.activeAnimName = null;
      this.idleCycleTimer = 0;
      this._loadSleipnerAnimations();

      this.rig = {
        root:  byName['tripoRoot'],
        hips:  byName['tripo1_Left_Limb_0'],
        rump:  byName['bone_16'],
        spine: byName['tripoSpine_0'],
        chest: byName['tripoHead_0'],
        neck:  [byName['tripoHead_1'], byName['tripoHead_2'], byName['tripoHead_3'], byName['tripoHead_4']].filter(Boolean),
        tail:  [byName['tripoTail_0'], byName['tripoTail_1'], byName['bone_19'], byName['bone_20']].filter(Boolean),
        FL:    [byName['tripo0_Left_Limb_0'],  byName['tripo0_Left_Limb_1'],  byName['tripo0_Left_Limb_2'],  byName['tripo0_Left_Limb_3']].filter(Boolean),
        FR:    [byName['tripo0_Right_Limb_0'], byName['tripo0_Right_Limb_1'], byName['tripo0_Right_Limb_2'], byName['tripo0_Right_Limb_3']].filter(Boolean),
        RL:    [byName['tripo1_Left_Limb_1'],  byName['tripo1_Left_Limb_2'],  byName['tripo1_Left_Limb_3'],  byName['tripo1_Left_Limb_4']].filter(Boolean),
        RR:    [byName['bone_25'],             byName['rearRight_Knee'],      byName['rearRight_Ankle'],     byName['rearRight_Hoof']].filter(Boolean),
      };
    }

    _resetBones() {
      this.boneData.forEach((d, b) => {
        b.position.copy(d.restPos);
        b.quaternion.copy(d.restQuat);
      });
    }

    _rotBone(bone, pitch, yaw, roll) {
      if (!bone) return;
      const d = this.boneData.get(bone);
      if (!d) return;
      if (pitch) {
        this._tmpQ.setFromAxisAngle(d.axPitch, pitch);
        bone.quaternion.multiply(this._tmpQ);
      }
      if (yaw) {
        this._tmpQ.setFromAxisAngle(d.axYaw, yaw);
        bone.quaternion.multiply(this._tmpQ);
      }
      if (roll) {
        this._tmpQ.setFromAxisAngle(d.axRoll, roll);
        bone.quaternion.multiply(this._tmpQ);
      }
    }

    // Inicia invocação cinematográfica do cavalo pelo portal à frente do herói!
    summonFromPortal(heroPos, heroYaw) {
      if (!this.loaded) {
        this.preloadModel();
        this.pendingSummon = () => this.summonFromPortal(heroPos, heroYaw);
        return true;
      }
      if (this.state === 'gesture' || this.state === 'portal_open' || this.state === 'emerge') {
        return false;
      }
      this.isMounted = false;

      const fwdX = Math.sin(heroYaw);
      const fwdZ = Math.cos(heroYaw);
      const rightX = -Math.cos(heroYaw);
      const rightZ = Math.sin(heroYaw);

      // Portal abre 6.6m à frente do guerreiro, virado DE FRENTE para ele!
      const pX = heroPos.x + fwdX * 6.6 + rightX * 0.45;
      const pZ = heroPos.z + fwdZ * 6.6 + rightZ * 0.45;
      const pY = this.getGroundY(pX, pZ, heroPos.y);
      this.portalYaw = heroYaw + Math.PI; // boca do portal aponta de volta para o guerreiro!
      this.portal.placeAt(new THREE.Vector3(pX, pY, pZ), this.portalYaw);

      // Direção em que o cavalo sai andando do portal (em direção ao herói, parando a ~2.5m dele!)
      const outX = Math.sin(this.portalYaw);
      const outZ = Math.cos(this.portalYaw);
      this.emergeStart.set(pX - outX * 2.55, pY, pZ - outZ * 2.55);
      this.emergeTarget.set(pX + outX * 3.85, this.getGroundY(pX + outX * 3.85, pZ + outZ * 3.85, pY), pZ + outZ * 3.85);

      this.pos.copy(this.emergeStart);
      this.yaw = this.portalYaw;
      this.vel.set(0, 0, 0);
      this.speed = 0;
      this.walkBlend = 0;
      this.gallopBlend = 0;
      this.root.visible = false;

      // Ativa plano de recorte exato na boca do portal
      this.horseShaderUniforms.uPortalPlanePos.value.set(pX, pY, pZ);
      this.horseShaderUniforms.uPortalPlaneNorm.value.set(outX, 0, outZ).normalize();
      this.horseShaderUniforms.uPortalClipActive.value = 1.0;
      this.horseShaderUniforms.uPortalGlowAmt.value = 1.0;

      this.state = 'gesture';
      this.stateTimer = 0;
      this.portal.setOpen(0);
      return true;
    }

    dismissIntoPortal() {
      if (this.state !== 'active' && this.state !== 'portal_close') return;
      this.isMounted = false;
      this.state = 'dismiss_portal';
      this.stateTimer = 0;
      const outX = Math.sin(this.yaw);
      const outZ = Math.cos(this.yaw);
      const pX = this.pos.x + outX * 2.2;
      const pZ = this.pos.z + outZ * 2.2;
      const pY = this.getGroundY(pX, pZ, this.pos.y);
      this.portal.placeAt(new THREE.Vector3(pX, pY, pZ), this.yaw + Math.PI);
      this.horseShaderUniforms.uPortalPlanePos.value.set(pX, pY, pZ);
      this.horseShaderUniforms.uPortalPlaneNorm.value.set(-outX, 0, -outZ).normalize();
    }

    isActive() {
      return this.state === 'active' || this.state === 'portal_close';
    }

    isSummoning() {
      return this.state === 'gesture' || this.state === 'portal_open' || this.state === 'emerge';
    }

    // Retorna câmera cinematográfica de cutscene durante abertura do portal e saída lenta do cavalo!
    getCutsceneCamera(outPos, outLook) {
      if (this.state !== 'gesture' && this.state !== 'portal_open' && this.state !== 'emerge' && this.state !== 'portal_close') {
        return 0;
      }
      const pPos = this.portal.portalPos;
      const outX = Math.sin(this.portalYaw);
      const outZ = Math.cos(this.portalYaw);
      const sideX = -outZ;
      const sideZ =  outX;

      let blend = 0;
      let drift = 0;
      if (this.state === 'gesture') {
        blend = THREE.MathUtils.smoothstep(this.stateTimer, 0.25, 1.15) * 0.65;
        drift = 0.0;
      } else if (this.state === 'portal_open') {
        const u = THREE.MathUtils.clamp(this.stateTimer / 1.95, 0, 1);
        blend = 0.65 + 0.35 * THREE.MathUtils.smoothstep(u, 0, 0.55);
        drift = u * 0.35;
      } else if (this.state === 'emerge') {
        const u = THREE.MathUtils.clamp(this.stateTimer / 3.55, 0, 1);
        blend = 1.0;
        drift = 0.35 + u * 0.65;
      } else if (this.state === 'portal_close') {
        const u = THREE.MathUtils.clamp(this.stateTimer / 1.55, 0, 1);
        blend = 1.0 - THREE.MathUtils.smoothstep(u, 0.10, 1.0);
        drift = 1.0;
      }

      // Câmera cinematográfica baixa (v101): ângulo dramático rasante em 3/4 acompanhando a ruptura abrindo e o cavalo saindo da névoa!
      const sideDist = THREE.MathUtils.lerp(2.4, 5.8, drift);
      const fwdDist  = THREE.MathUtils.lerp(6.4, 4.9, drift);
      const camH     = THREE.MathUtils.lerp(1.05, 1.92, drift);
      const cx = pPos.x + outX * fwdDist + sideX * sideDist;
      const cz = pPos.z + outZ * fwdDist + sideZ * sideDist;
      const cy = Math.max(this.getGroundY(cx, cz, pPos.y) + 0.55, pPos.y + camH);
      outPos.set(cx, cy, cz);

      if (this.state === 'emerge' || this.state === 'portal_close') {
        outLook.set(
          THREE.MathUtils.lerp(pPos.x, this.pos.x, 0.72),
          Math.max(pPos.y, this.pos.y) + 1.42,
          THREE.MathUtils.lerp(pPos.z, this.pos.z, 0.72)
        );
      } else {
        outLook.set(pPos.x, pPos.y + 2.05, pPos.z);
      }
      return blend;
    }

    getSaddleTransform(outPos) {
      // Posição ESTÁVEL no bolso real da sela (mais pra trás!) ancorada na raiz do cavalo -> ZERO tremor do player cavalgando!
      const localSaddle = this._localSaddle || (this._localSaddle = new THREE.Vector3());
      const gFrac = this.gallopBlend || 0;
      const smoothBounce = Math.sin((this.gaitPhase || 0) * 1.0) * 0.025 * gFrac;
      // Encaixa o guerreiro um pouco mais pra frente no centro do bolso da sela de couro!
      localSaddle.set(0.0, 1.88 + smoothBounce, -0.02);
      this.root.updateMatrixWorld(true);
      outPos.copy(localSaddle).applyMatrix4(this.root.matrixWorld);
      return outPos;
    }

    // Cápsulas 3D vivas do dorso/garupa/traseira do cavalo para colisão física da capa (capa apoiada EM CIMA do cavalo!)
    getCapeHorseColliders(outArr) {
      const list = outArr || [];
      list.length = 0;
      if (!this.isMounted || !this.root || !this.root.visible) return list;
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      const pSpine = this._cSpine || (this._cSpine = new THREE.Vector3());
      const pHips  = this._cHips  || (this._cHips  = new THREE.Vector3());
      const pRump  = this._cRump  || (this._cRump  = new THREE.Vector3());
      const pTail  = this._cTail  || (this._cTail  = new THREE.Vector3());

      if (this.rig && this.rig.spine && this.rig.hips && this.rig.rump) {
        this.rig.spine.getWorldPosition(pSpine);
        this.rig.hips.getWorldPosition(pHips);
        this.rig.rump.getWorldPosition(pRump);
        if (this.rig.tail && this.rig.tail[0]) this.rig.tail[0].getWorldPosition(pTail);
        else pTail.copy(pRump).addScaledVector(new THREE.Vector3(fx, -0.25, fz), -0.35);
      } else {
        pSpine.set(this.pos.x + fx * 0.10, this.pos.y + 1.48, this.pos.z + fz * 0.10);
        pHips.set(this.pos.x - fx * 0.38, this.pos.y + 1.50, this.pos.z - fz * 0.38);
        pRump.set(this.pos.x - fx * 0.85, this.pos.y + 1.46, this.pos.z - fz * 0.85);
        pTail.set(this.pos.x - fx * 1.18, this.pos.y + 1.32, this.pos.z - fz * 1.18);
      }
      // 3 cápsulas volumosas formando o dorso + sela traseira + garupa arredondada para a capa deslizar e apoiar por cima!
      list.push({ ax: pSpine.x - fx * 0.08, ay: pSpine.y - 0.02, az: pSpine.z - fz * 0.08, bx: pHips.x, by: pHips.y + 0.04, bz: pHips.z, r: 0.44, topSupport: true });
      list.push({ ax: pHips.x, ay: pHips.y + 0.03, az: pHips.z, bx: pRump.x, by: pRump.y + 0.02, bz: pRump.z, r: 0.47, topSupport: true });
      list.push({ ax: pRump.x, ay: pRump.y - 0.02, az: pRump.z, bx: pTail.x, by: pTail.y - 0.08, bz: pTail.z, r: 0.40, topSupport: true });
      return list;
    }

    _spawnBreathPuff() {
      if (!this.rig || !this.rig.neck.length) return;
      const muzzle = this.rig.neck[this.rig.neck.length - 1];
      muzzle.getWorldPosition(this._muzzleWorld);
      const b = this.breathPool[this.breathIdx];
      this.breathIdx = (this.breathIdx + 1) % this.breathPool.length;
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      b.sp.position.copy(this._muzzleWorld).add(new THREE.Vector3(fx * 0.16, -0.06, fz * 0.16));
      b.vel.set(fx * 1.15 + (Math.random() - 0.5) * 0.35, -0.18 + Math.random() * 0.25, fz * 1.15 + (Math.random() - 0.5) * 0.35);
      b.age = 0;
      b.life = 0.85 + Math.random() * 0.35;
      b.active = true;
      b.sp.visible = true;
    }

    _updateBreath(dt) {
      for (let i = 0; i < this.breathPool.length; i++) {
        const b = this.breathPool[i];
        if (!b.active) continue;
        b.age += dt;
        if (b.age >= b.life) {
          b.active = false;
          b.sp.visible = false;
          continue;
        }
        const p = b.age / b.life;
        b.sp.position.addScaledVector(b.vel, dt);
        b.vel.y += 0.35 * dt;
        b.vel.multiplyScalar(1 - Math.min(0.9, dt * 1.8));
        const sc = 0.12 + p * 0.42;
        b.sp.scale.set(sc, sc, 1);
        b.sp.material.opacity = Math.sin(p * Math.PI) * 0.36;
      }
    }

    // Carrega os 6 clipes reais do Sleipner retargetados em quaternion world-space (Idle, Idle_2, Walk, Trot, Canter, Gallop!)
    _loadSleipnerAnimations() {
      if (typeof fetch === 'undefined' || !this.mixer) return;
      fetch('models/horse/horse_retargeted_anims.json?v=88')
        .then((r) => r.json())
        .then((data) => {
          this._buildSleipnerClips(data);
        })
        .catch((err) => {
          console.warn('[HeroHorseSystem] Falha ao carregar horse_retargeted_anims.json:', err);
        });
    }

    _buildSleipnerClips(data) {
      if (!this.mixer || !data) return;
      // Helper de desfasamento temporal circular (garante galope intercalado real: 1 pata dianteira à frente e a outra atrás, e o mesmo nas traseiras!)
      const shiftQuatVals = (vals, shiftFrames) => {
        const N = vals.length / 4;
        const M = N - 1;
        if (M <= 1 || !shiftFrames) return vals;
        const out = new Array(vals.length);
        for (let k = 0; k < N; k++) {
          const src = (((k + shiftFrames) % M) + M) % M;
          let x = vals[src * 4], y = vals[src * 4 + 1], z = vals[src * 4 + 2], w = vals[src * 4 + 3];
          if (k > 0) {
            const dot = out[(k - 1) * 4] * x + out[(k - 1) * 4 + 1] * y + out[(k - 1) * 4 + 2] * z + out[(k - 1) * 4 + 3] * w;
            if (dot < 0) { x = -x; y = -y; z = -z; w = -w; }
          }
          out[k * 4] = x; out[k * 4 + 1] = y; out[k * 4 + 2] = z; out[k * 4 + 3] = w;
        }
        return out;
      };

      const names = Object.keys(data);
      for (let i = 0; i < names.length; i++) {
        const name = names[i];
        const info = data[name];
        const times = info.times;
        const tracks = [];
        if (info.rootPos && info.rootPos.length === times.length * 3) {
          tracks.push(new THREE.VectorKeyframeTrack('tripoRoot.position', times, info.rootPos));
        }
        const boneNames = Object.keys(info.tracks || {});
        for (let b = 0; b < boneNames.length; b++) {
          const bn = boneNames[b];
          let vals = info.tracks[bn];
          if (vals && vals.length === times.length * 4) {
            // GALOPE TRANSVERSO REAL de 4 tempos (v100): o clipe já traz a ordem RL -> RR -> FL -> FR (medido no Node).
            // Só ampliamos levemente o escalonamento dentro de cada par (~15% do ciclo: 7-8 frames de 48) como nas 3 referências.
            // Canter: usa o clipe original (3 tempos) sem deslocar patas (o shift antigo de ~40% virava marcha).
            if (name === 'Gallop') {
              if (/^tripo0_Right_Limb_/.test(bn)) vals = shiftQuatVals(vals, -3);
              else if (/^(bone_25|rearRight_)/.test(bn)) vals = shiftQuatVals(vals, -3);
            }
            tracks.push(new THREE.QuaternionKeyframeTrack(bn + '.quaternion', times, vals));
          }
        }
        const clip = new THREE.AnimationClip(name, info.duration, tracks);
        const action = this.mixer.clipAction(clip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        this.animActions[name] = action;
      }
      if (this.animActions.Idle) {
        this._playHorseAnim('Idle', 0.0, 1.0);
      }
    }

    _playHorseAnim(name, fadeSec, timeScale) {
      if (!this.animActions || !this.animActions[name]) return;
      const next = this.animActions[name];
      if (timeScale !== undefined) next.timeScale = timeScale;
      if (this.activeAnimName === name) return;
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

    // 100% Animações reais do Sleipner (Idle, Idle_2, Walk, Trot, Canter, Gallop) via THREE.AnimationMixer!
    _animateSkeleton(dt, elapsed, heroPos) {
      if (!this.mixer) return;
      // Reseta todos os ossos para bind pose ANTES do mixer -> IMPOSSÍVEL qualquer osso sem track acumular rotação 360°!
      this._resetBones();
      this.idleTime += dt;
      this.gaitPhase = (this.gaitPhase + dt * (2.5 + this.speed * 0.45)) % (Math.PI * 200);
      // Fase exata de passada do galope (sincroniza o leve salto baixo de suspensão + balanço cinematográfico da câmera!)
      const gSpeedHz = this.gallopBlend > 0.15 ? (2.15 + Math.max(0, this.speed - 8.0) * 0.14) : (1.35 + Math.abs(this.speed) * 0.16);
      this.gallopStridePhase = ((this.gallopStridePhase || 0) + dt * gSpeedHz * Math.PI * 2) % (Math.PI * 200);

      let targetAnim = 'Idle';
      let tScale = 1.0;

      if (this.state === 'emerge' || this.state === 'dismiss_portal') {
        if (Math.abs(this.speed) > 0.25) {
          targetAnim = 'Walk';
          tScale = THREE.MathUtils.clamp(Math.abs(this.speed) / 0.92, 1.35, 3.0);
        } else {
          targetAnim = 'Idle';
          tScale = 1.0;
        }
      } else if (Math.abs(this.speed) >= 10.6 && this.animActions.Gallop) {
        targetAnim = 'Gallop';
        // Sincronizado 1:1 com a passada real do galope para pisar firme no chão SEM deslizar!
        tScale = THREE.MathUtils.clamp(Math.abs(this.speed) / 3.45, 3.05, 4.35);
      } else if (Math.abs(this.speed) >= 7.2 && this.animActions.Canter) {
        targetAnim = 'Canter';
        tScale = THREE.MathUtils.clamp(Math.abs(this.speed) / 2.65, 2.55, 3.55);
      } else if (Math.abs(this.speed) >= 3.8 && this.animActions.Trot) {
        targetAnim = 'Trot';
        tScale = THREE.MathUtils.clamp(Math.abs(this.speed) / 1.65, 2.20, 3.15);
      } else if (Math.abs(this.speed) >= 0.22 && this.animActions.Walk) {
        targetAnim = 'Walk';
        const dirSign = this.speed >= 0 ? 1 : -1;
        // Walk real tem ~0.92 m/s de deslocamento de casco no apoio -> speed / 0.92 elimina 100% do deslize!
        tScale = dirSign * THREE.MathUtils.clamp(Math.abs(this.speed) / 0.92, 0.85, 3.25);
      } else if (this.isPivotingInPlace && this.animActions.Walk) {
        // Virando parado: passo cadenciado suave dos cascos em vez de girar deslizando como estátua!
        targetAnim = 'Walk';
        tScale = 1.15;
      } else {
        // Alterna organicamente entre Idle e Idle_2 do Sleipner quando parado!
        this.idleCycleTimer += dt;
        const useIdle2 = this.animActions.Idle_2 && ((this.idleCycleTimer % 14.0) > 7.5);
        targetAnim = useIdle2 ? 'Idle_2' : 'Idle';
        tScale = 1.0;
      }

      if (this.animActions[targetAnim]) {
        const fade = (targetAnim === 'Idle' || targetAnim === 'Idle_2') ? 0.38 : 0.20;
        this._playHorseAnim(targetAnim, fade, tScale);
      }
      this.mixer.update(dt);

      // PÓS-AJUSTE ANATÔMICO LIMPO SOBRE AS ANIMAÇÕES DO SLEIPNER:
      // 1) Junta as 4 patas para dentro (especialmente as 2 traseiras que no modelo original abrem demais em V, tanto parado quanto correndo!)
      // 2) Cabeça, pescoço e tronco dianteiro viram anatomicamente na direção da curva (tanto andando quanto virando parado!)
      // 3) Cauda viva levantada para trás balançando com onda orgânica no vento/galope!
      if (this.rig) {
        this.root.updateMatrixWorld(true);
        const _hQ = this._hRootQ || (this._hRootQ = new THREE.Quaternion());
        const _hFwd = this._hFwdV || (this._hFwdV = new THREE.Vector3());
        const _hRight = this._hRightV || (this._hRightV = new THREE.Vector3());
        const _hUp = this._hUpV || (this._hUpV = new THREE.Vector3());
        const _pQ = this._hParentQ || (this._hParentQ = new THREE.Quaternion());
        const _bQ = this._hBoneQ || (this._hBoneQ = new THREE.Quaternion());
        const _dQ = this._hDeltaQ || (this._hDeltaQ = new THREE.Quaternion());
        this.root.getWorldQuaternion(_hQ);
        _hFwd.set(0, 0, 1).applyQuaternion(_hQ).normalize();
        _hRight.set(1, 0, 0).applyQuaternion(_hQ).normalize();
        _hUp.set(0, 1, 0).applyQuaternion(_hQ).normalize();

        const applyBoneWorldRot = (bone, axisW, angleRad) => {
          if (!bone || !bone.parent || Math.abs(angleRad) < 1e-5) return;
          bone.parent.updateMatrixWorld(true);
          bone.parent.getWorldQuaternion(_pQ);
          bone.getWorldQuaternion(_bQ);
          _dQ.setFromAxisAngle(axisW, angleRad);
          _bQ.premultiply(_dQ);
          bone.quaternion.copy(_pQ).invert().multiply(_bQ).normalize();
          bone.updateMatrixWorld(true);
        };

        // 1) Adução das patas (aproxima para dentro ao redor do eixo frontal _hFwd: esquerda = negativo, direita = positivo!)
        const runAdd = Math.min(1, Math.abs(this.speed) / 10.0);
        // v100: ao correr as patas ficam BEM JUNTAS e paralelas debaixo do corpo (sem abrir em V)
        const rearIn  = 0.25 + runAdd * RUN_REAR_IN;
        const rearKneeIn = 0.06 + runAdd * RUN_REAR_KNEE;
        const frontIn = 0.11 + runAdd * RUN_FRONT_IN;
        const frontKneeIn = runAdd * RUN_FRONT_KNEE;
        if (this.rig.RL && this.rig.RL[0]) applyBoneWorldRot(this.rig.RL[0], _hFwd, -rearIn);
        if (this.rig.RL && this.rig.RL[1]) applyBoneWorldRot(this.rig.RL[1], _hFwd, -rearKneeIn);
        if (this.rig.RR && this.rig.RR[0]) applyBoneWorldRot(this.rig.RR[0], _hFwd,  rearIn);
        if (this.rig.RR && this.rig.RR[1]) applyBoneWorldRot(this.rig.RR[1], _hFwd,  rearKneeIn);
        if (this.rig.FL && this.rig.FL[0]) applyBoneWorldRot(this.rig.FL[0], _hFwd, -frontIn);
        if (this.rig.FR && this.rig.FR[0]) applyBoneWorldRot(this.rig.FR[0], _hFwd,  frontIn);
        if (frontKneeIn > 1e-4) {
          if (this.rig.FL && this.rig.FL[1]) applyBoneWorldRot(this.rig.FL[1], _hFwd, -frontKneeIn);
          if (this.rig.FR && this.rig.FR[1]) applyBoneWorldRot(this.rig.FR[1], _hFwd,  frontKneeIn);
        }

        // 1b) GALOPE REAL (3 referências): suspensão AGRUPADA (2 dianteiras dobradas sob o peito + 2 traseiras avançando sob a barriga)
        //     alternando com EXTENSÃO máxima (dianteiras à frente, traseiras estendidas atrás), com coluna/pescoço acompanhando.
        {
          const isG = this.activeAnimName === 'Gallop' && this.animActions.Gallop;
          this._gW = THREE.MathUtils.lerp(this._gW || 0, isG ? 1 : 0, 1 - Math.exp(-9 * dt));
          if (this._gW > 0.01 && isG) {
            const w = this._gW;
            const dur = this.animActions.Gallop.getClip().duration || 2;
            const ph = ((this.animActions.Gallop.time % dur) + dur) % dur / dur;
            const TAU = Math.PI * 2;
            const cyc = (off) => Math.cos(TAU * (ph - off));
            const gath = (off) => Math.max(0, -cyc(0.27 + off));      // 1 = agrupado
            const extn = (off) => Math.max(0, cyc(0.27 + off));        // 1 = estendido
            // traseiras avançam sob a barriga na fase agrupada (RL e RR escalonadas ~15%)
            if (this.rig.RL && this.rig.RL[0]) applyBoneWorldRot(this.rig.RL[0], _hRight, -GALLOP_HIND_REACH * w * gath(-0.02));
            if (this.rig.RR && this.rig.RR[0]) applyBoneWorldRot(this.rig.RR[0], _hRight, -GALLOP_HIND_REACH * w * gath(-0.10));
            // dianteiras dobram joelho/boleto sob o peito na fase agrupada (FL e FR escalonadas ~15%)
            const fl = gath(0.00), fr = gath(-0.08);
            if (this.rig.FL && this.rig.FL[1]) applyBoneWorldRot(this.rig.FL[1], _hRight, GALLOP_FORE_FOLD * w * fl);
            if (this.rig.FR && this.rig.FR[1]) applyBoneWorldRot(this.rig.FR[1], _hRight, GALLOP_FORE_FOLD * w * fr);
            if (this.rig.FL && this.rig.FL[2]) applyBoneWorldRot(this.rig.FL[2], _hRight, GALLOP_FORE_FOLD * 0.55 * w * fl);
            if (this.rig.FR && this.rig.FR[2]) applyBoneWorldRot(this.rig.FR[2], _hRight, GALLOP_FORE_FOLD * 0.55 * w * fr);
            // coluna: arqueia levemente (frente sobe) ao agrupar e estica (frente desce/alonga) na extensão
            if (this.rig.spine) applyBoneWorldRot(this.rig.spine, _hRight, w * (extn(0) * 0.05 - gath(0) * 0.07));
            if (this.rig.neck && this.rig.neck.length) {
              for (let ni = 0; ni < this.rig.neck.length; ni++) {
                applyBoneWorldRot(this.rig.neck[ni], _hRight, w * (extn(0.04) * 0.035 - gath(0.04) * 0.045));
              }
            }
          }
        }

        // 2) Curvatura anatômica LIMITADA da frente do cavalo (tronco + peito + pescoço + cabeça — trava rígida total ±38°, NUNCA gira 360°!)
        //    steerTurn > 0 = esquerda (+Y yaw), steerTurn < 0 = direita (-Y yaw)
        const stTurn = THREE.MathUtils.clamp(this.steerTurn || 0, -1.0, 1.0);
        if (Math.abs(stTurn) > 0.005) {
          const pivBoost = this.isPivotingInPlace ? 1.12 : 1.0;
          // Limite anatômico suave na frente: spine ±4.5°, chest ±6.3°, neck+head ±27° (soma total máxima ~38°!)
          if (this.rig.spine) applyBoneWorldRot(this.rig.spine, _hUp, THREE.MathUtils.clamp(stTurn * 0.08 * pivBoost, -0.10, 0.10));
          if (this.rig.chest) applyBoneWorldRot(this.rig.chest, _hUp, THREE.MathUtils.clamp(stTurn * 0.11 * pivBoost, -0.14, 0.14));
          if (this.rig.neck && this.rig.neck.length) {
            const nWeights = [0.10, 0.12, 0.12, 0.14];
            for (let ni = 0; ni < this.rig.neck.length; ni++) {
              const nb = this.rig.neck[ni];
              const w = (nWeights[ni] || 0.10) * pivBoost;
              applyBoneWorldRot(nb, _hUp, THREE.MathUtils.clamp(stTurn * w, -0.18, 0.18));
              if (ni >= 2) applyBoneWorldRot(nb, _hFwd, THREE.MathUtils.clamp(-stTurn * 0.045, -0.06, 0.06));
            }
          }
        }

        // Cauda natural: quando PARADO fica caída suavemente para trás com leve balanço pendular lateral (ZERO círculos!);
        // andando/galopando ergue para trás e ondula fluidamente ao vento!
        if (this.rig.tail && this.rig.tail.length) {
          const moveAmt = THREE.MathUtils.clamp(Math.abs(this.speed) / 7.0, 0, 1);
          const tailSpd = 1.45 + Math.abs(this.speed) * 0.46;
          this._tailClock = (this._tailClock || 0) + dt * tailSpd;
          const tClk = this._tailClock;
          const liftBase = 0.14 + moveAmt * 0.54;
          for (let ti = 0; ti < this.rig.tail.length; ti++) {
            const tb = this.rig.tail[ti];
            const frac = (ti + 1) / this.rig.tail.length;
            const wavePhase = tClk - ti * 0.72;
            // ZERO oscilação vertical quando parado (moveAmt=0 -> elimina 100% o movimento em círculo!)
            const liftOsc = Math.sin(wavePhase) * 0.13 * moveAmt * frac;
            const liftAng = (ti === 0 ? liftBase : liftBase * 0.30) + liftOsc;
            // Parado: pêndulo horizontal suave e calmo no mesmo plano; correndo: onda viva no vento!
            const idleSway = Math.sin(tClk * 0.75 - ti * 0.25) * 0.042 * frac;
            const runSway = Math.sin(wavePhase) * 0.22 * (0.45 + 0.55 * frac);
            const swayAng = THREE.MathUtils.lerp(idleSway, runSway, moveAmt);
            applyBoneWorldRot(tb, _hRight, liftAng);
            applyBoneWorldRot(tb, _hUp, swayAng);
          }
        }

        // v100: nenhum casco atravessa o chão (suspensão/dobra do galope): sobe o modelo só o necessário (casco-base >= 4cm)
        if (this.modelWrap) {
          this.root.updateMatrixWorld(true);
          const _fv = this._footV || (this._footV = new THREE.Vector3());
          let minY = 9;
          const legs = [this.rig.FL, this.rig.FR, this.rig.RL, this.rig.RR];
          for (let li = 0; li < legs.length; li++) {
            const hb = legs[li] && legs[li][legs[li].length - 1];
            if (!hb) continue;
            hb.getWorldPosition(_fv);
            this.root.worldToLocal(_fv);
            if (_fv.y < minY) minY = _fv.y;
          }
          const curLift = this.modelWrap.position.y || 0;
          const needLift = minY < 8 ? Math.max(0, 0.04 - (minY - curLift)) : 0;
          this._footLift = needLift > (this._footLift || 0) ? needLift : THREE.MathUtils.lerp(this._footLift || 0, needLift, 1 - Math.exp(-14 * dt));
          this.modelWrap.position.y = this._footLift;
        }
      }
    }

    _alignToTerrain(dt) {
      const gy = this.getGroundY(this.pos.x, this.pos.z, this.pos.y);
      // Leve movimento elástico de "pulo baixo" / suspensão natural no galope (16..20cm — NÃO pula alto!)
      const gFrac = THREE.MathUtils.clamp(this.gallopBlend || 0, 0, 1);
      const stridePh = this.gallopStridePhase || 0;
      const lowBoundY = Math.pow(Math.max(0, Math.sin(stridePh)), 1.45) * 0.19 * gFrac;
      const gallopRockPitch = Math.cos(stridePh) * 0.062 * gFrac;
      const turnBankRoll = THREE.MathUtils.clamp(-(this.steerTurn || 0) * 0.095 * gFrac, -0.11, 0.11);
      this.gallopLowBoundY = lowBoundY;

      this.pos.y = gy + lowBoundY;
      this.root.position.copy(this.pos);

      // Amostra terreno frente/trás e esq/dir para inclinar o cavalo nas dunas sem atravessar o chão!
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      const rx = -fz, rz = fx;
      const hF = this.getGroundY(this.pos.x + fx * 1.15, this.pos.z + fz * 1.15, gy);
      const hB = this.getGroundY(this.pos.x - fx * 1.15, this.pos.z - fz * 1.15, gy);
      const hR = this.getGroundY(this.pos.x + rx * 0.65, this.pos.z + rz * 0.65, gy);
      const hL = this.getGroundY(this.pos.x - rx * 0.65, this.pos.z - rz * 0.65, gy);

      const tPitch = THREE.MathUtils.clamp(-Math.atan2(hF - hB, 2.3), -0.45, 0.45) + gallopRockPitch;
      const tRoll  = THREE.MathUtils.clamp(Math.atan2(hR - hL, 1.3), -0.32, 0.32) + turnBankRoll;
      const sm = 1 - Math.exp(-8.5 * dt);
      this.pitchSmooth = THREE.MathUtils.lerp(this.pitchSmooth, tPitch, sm);
      this.rollSmooth  = THREE.MathUtils.lerp(this.rollSmooth,  tRoll,  sm);

      this.root.rotation.order = 'YXZ';
      this.root.rotation.set(this.pitchSmooth, this.yaw, this.rollSmooth);
    }

    _spawnHoofDust(isGallop) {
      if (!this.flightFX) return;
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      const chains = this.rig ? [this.rig.FL, this.rig.FR, this.rig.RL, this.rig.RR] : [];
      const hoofW = new THREE.Vector3();
      const count = isGallop ? 4 : 2;
      for (let i = 0; i < count; i++) {
        let px, pz;
        const ch = chains[i % Math.max(1, chains.length)];
        if (ch && ch.length > 0) {
          ch[ch.length - 1].getWorldPosition(hoofW);
          px = hoofW.x + (Math.random() - 0.5) * 0.18;
          pz = hoofW.z + (Math.random() - 0.5) * 0.18;
        } else {
          const rx = -fz, rz = fx;
          const side = (i % 2 === 0 ? -1 : 1) * 0.34;
          const fb = i < 2 ? 0.92 : -0.95;
          px = this.pos.x + fx * fb + rx * side;
          pz = this.pos.z + fz * fb + rz * side;
        }
        const py = this.getGroundY(px, pz, this.pos.y);
        if (this.flightFX.spawnPuff) {
          // Muita poeira natural densa erguendo alto atrás dos 4 cascos na corrida/galope!
          const backSpd = isGallop ? (4.6 + Math.random() * 3.2) : (1.2 + Math.random() * 0.8);
          const upSpd = isGallop ? (2.15 + Math.random() * 1.65) : (0.55 + Math.random() * 0.45);
          this.flightFX.spawnPuff(
            new THREE.Vector3(px, py + 0.09, pz),
            new THREE.Vector3(-fx * backSpd + (Math.random() - 0.5) * 1.35, upSpd, -fz * backSpd + (Math.random() - 0.5) * 1.35),
            this.flightFX.dustTex,
            i % 2 === 0 ? 0xd08e4a : 0xb47034,
            isGallop ? (0.64 + Math.random() * 0.34) : 0.32,
            isGallop ? (2.85 + Math.random() * 1.25) : 1.25,
            isGallop ? (1.05 + Math.random() * 0.45) : 0.58,
            isGallop ? 0.62 : 0.34,
            1.45,
            -0.38
          );
        }
        if (this.stampSandFn) {
          this.stampSandFn(px, pz, isGallop ? 0.46 : 0.34, isGallop ? 0.78 : 0.44);
        }
      }
    }

    update(dt, elapsed, heroPos, heroYaw, rideInput, riderHands) {
      this.horseShaderUniforms.uHorseTime.value = elapsed;
      this.horseShaderUniforms.uHorseRootPos.value.copy(this.pos);
      this.horseShaderUniforms.uHorseYaw.value = this.yaw;
      this.portal.update(dt);
      this._updateBreath(dt);

      if (this.state === 'hidden') {
        if (this.reinsGroup) this.reinsGroup.visible = false;
        this._updateLegMotionBlur(dt);
        return;
      }

      this.stateTimer += dt;

      // FASE 1: Herói ergue a mão -> fumaça escura rasteira e poça de sangue surgem devagar do solo!
      if (this.state === 'gesture') {
        const p = THREE.MathUtils.clamp(this.stateTimer / 1.15, 0, 1);
        this.portal.setOpen(THREE.MathUtils.smoothstep(p, 0.22, 1.0) * 0.28);
        if (this.stateTimer >= 1.15) {
          this.state = 'portal_open';
          this.stateTimer = 0;
        }
        return;
      }

      // FASE 2: Portal EMERGE LENTAMENTE DE BAIXO PARA CIMA com distorção espacial e fumaça escura!
      if (this.state === 'portal_open') {
        const p = THREE.MathUtils.clamp(this.stateTimer / 1.95, 0, 1);
        this.portal.setOpen(0.28 + 0.72 * THREE.MathUtils.smoothstep(p, 0, 1));
        if (this.stateTimer >= 1.95) {
          this.state = 'emerge';
          this.stateTimer = 0;
          this.root.visible = true;
        }
        return;
      }

      // FASE 3: CUTSCENE — Cavalo emerge LENTAMENTE e majestosamente de dentro do portal trazendo fumaça escura do chão!
      if (this.state === 'emerge') {
        this.portal.setOpen(1.0);
        const dur = 3.55;
        const p = THREE.MathUtils.clamp(this.stateTimer / dur, 0, 1);
        const eased = p < 0.86 ? (p / 0.86) * 0.92 : 0.92 + THREE.MathUtils.smoothstep(p, 0.86, 1.0) * 0.08;
        this.pos.lerpVectors(this.emergeStart, this.emergeTarget, eased);
        this.yaw = this.portalYaw;

        const walkTarget = p < 0.88 ? 0.85 : (0.85 * (1.0 - THREE.MathUtils.smoothstep(p, 0.88, 1.0)));
        this.walkBlend = THREE.MathUtils.lerp(this.walkBlend, walkTarget, 1 - Math.exp(-6.0 * dt));
        this.gallopBlend = THREE.MathUtils.lerp(this.gallopBlend, 0, 1 - Math.exp(-8.0 * dt));
        this.speed = walkTarget * 2.2;
        this.horseShaderUniforms.uHorseSpeed.value = this.speed;
        this.horseShaderUniforms.uPortalGlowAmt.value = 1.0 - p * 0.65;

        this._alignToTerrain(dt);
        this._animateSkeleton(dt, elapsed, heroPos);
        this._updateLeatherReins(elapsed, null, null);
        this.hoofDustCd -= dt;
        if (p > 0.25 && p < 0.92 && this.hoofDustCd <= 0) {
          this.hoofDustCd = 0.24;
          this._spawnHoofDust(false);
        }

        if (this.stateTimer >= dur) {
          this.horseShaderUniforms.uPortalClipActive.value = 0.0;
          this.state = 'portal_close';
          this.stateTimer = 0;
          this._spawnBreathPuff();
        }
        return;
      }

      // FASE 4: Portal desce suavemente de volta para o chão e fecha!
      if (this.state === 'portal_close') {
        const p = THREE.MathUtils.clamp(this.stateTimer / 1.55, 0, 1);
        const op = 1.0 - THREE.MathUtils.smoothstep(p, 0, 1);
        this.portal.setOpen(op);
        this.horseShaderUniforms.uPortalGlowAmt.value = op * 0.35;
        if (this.stateTimer >= 1.55) {
          this.portal.setOpen(0);
          this.horseShaderUniforms.uPortalGlowAmt.value = 0;
          this.state = 'active';
          this.stateTimer = 0;
        }
      }

      // FASE 5: Dispensar de volta no portal (quando jogador chamar dispensa)
      if (this.state === 'dismiss_portal') {
        const t = this.stateTimer;
        if (t < 0.75) {
          this.portal.setOpen(THREE.MathUtils.smoothstep(t, 0, 0.75));
          this.horseShaderUniforms.uPortalClipActive.value = 1.0;
          this.horseShaderUniforms.uPortalGlowAmt.value = t / 0.75;
        } else if (t < 2.25) {
          this.portal.setOpen(1.0);
          const sp = 3.2;
          this.pos.x += Math.sin(this.yaw) * sp * dt;
          this.pos.z += Math.cos(this.yaw) * sp * dt;
          this.walkBlend = THREE.MathUtils.lerp(this.walkBlend, 1.0, 1 - Math.exp(-8 * dt));
          this.gallopBlend = THREE.MathUtils.lerp(this.gallopBlend, 0, 1 - Math.exp(-8 * dt));
          this.speed = sp;
        } else {
          this.root.visible = false;
          const cl = 1.0 - THREE.MathUtils.smoothstep(t, 2.25, 3.15);
          this.portal.setOpen(cl);
          if (t >= 3.15) {
            this.portal.setOpen(0);
            this.horseShaderUniforms.uPortalClipActive.value = 0.0;
            this.state = 'hidden';
            return;
          }
        }
        this.horseShaderUniforms.uHorseSpeed.value = this.speed;
        this._alignToTerrain(dt);
        this._animateSkeleton(dt, elapsed, heroPos);
        return;
      }

      // ATIVO (MONTADO COM ÓRBITA DE CÂMERA 360° LIVRE + GIRO ANATÔMICO DE CABEÇA/TRONCO SEM DESLIZAR!)
      if (this.isMounted && rideInput) {
        const { fIn, rIn, shift } = rideInput;
        // steerTurn: +1 = esquerda (A, rIn=-1), -1 = direita (D, rIn=+1) -> vira cabeça/pescoço/tronco antes do corpo!
        const targetSteer = -rIn;
        this.steerTurn = THREE.MathUtils.lerp(this.steerTurn || 0, targetSteer, 1 - Math.exp(-7.5 * dt));
        const stoppedTurning = (fIn === 0 && Math.abs(this.speed) < 0.35 && rIn !== 0);
        this.isPivotingInPlace = stoppedTurning;

        if (rIn !== 0) {
          // Quando parado: primeiro vira cabeça+tronco da frente anatomicamente e só então pivota devagar com passos firmes!
          const turnEngage = stoppedTurning ? THREE.MathUtils.smoothstep(Math.abs(this.steerTurn), 0.28, 0.72) : 1.0;
          const turnRate = stoppedTurning ? (1.18 * turnEngage) : ((shift && fIn > 0) ? 1.80 : 2.25);
          this.yaw -= rIn * turnRate * dt;
        }
        let targetSpeed = 0;
        if (fIn > 0) {
          // Andar natural (2.45 m/s) casando 1:1 com a pisada do casco sem deslizar; galope (14.2 m/s)!
          targetSpeed = shift ? 14.2 : 2.45;
        } else if (fIn < 0) {
          targetSpeed = -1.85;
        }
        // Água densa de enxofre desacelera também o cavalo!
        if (window._ioVolcanoRef && window._ioVolcanoRef.getSulfurWaterDepth) {
          const wD = window._ioVolcanoRef.getSulfurWaterDepth(this.pos.x, this.pos.z);
          if (wD > 0.12) targetSpeed *= THREE.MathUtils.lerp(0.72, 0.45, THREE.MathUtils.clamp(wD / 1.4, 0, 1));
        }

        const accel = Math.abs(targetSpeed) > Math.abs(this.speed) ? 6.2 : 9.2;
        this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, 1 - Math.exp(-accel * dt));
        this.pos.x += Math.sin(this.yaw) * this.speed * dt;
        this.pos.z += Math.cos(this.yaw) * this.speed * dt;
        this.vel.set(Math.sin(this.yaw) * this.speed, 0, Math.cos(this.yaw) * this.speed);

        const absSpd = Math.abs(this.speed);
        const gT = THREE.MathUtils.smoothstep(absSpd, 6.2, 11.8);
        const wT = THREE.MathUtils.smoothstep(absSpd, 0.30, 2.4) * (1.0 - gT);
        this.walkBlend = THREE.MathUtils.lerp(this.walkBlend, wT, 1 - Math.exp(-8 * dt));
        this.gallopBlend = THREE.MathUtils.lerp(this.gallopBlend, gT, 1 - Math.exp(-7 * dt));
      } else {
        this.steerTurn = THREE.MathUtils.lerp(this.steerTurn || 0, 0, 1 - Math.exp(-6.0 * dt));
        this.isPivotingInPlace = false;
        // Desmontado: se o herói se afastar muito (>16m), o cavalo segue andando/galopando até parar a 4m!
        let targetSpeed = 0;
        if (heroPos) {
          const dx = heroPos.x - this.pos.x;
          const dz = heroPos.z - this.pos.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 16.0 || (this.speed > 1.2 && dist > 4.4)) {
            const targetYaw = Math.atan2(dx, dz);
            let dYaw = targetYaw - this.yaw;
            while (dYaw > Math.PI) dYaw -= Math.PI * 2;
            while (dYaw < -Math.PI) dYaw += Math.PI * 2;
            this.yaw += THREE.MathUtils.clamp(dYaw, -4.5 * dt, 4.5 * dt);
            targetSpeed = dist > 11.5 ? 16.5 : 4.6;
          }
        }
        this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, 1 - Math.exp(-5.5 * dt));
        this.pos.x += Math.sin(this.yaw) * this.speed * dt;
        this.pos.z += Math.cos(this.yaw) * this.speed * dt;
        this.vel.set(Math.sin(this.yaw) * this.speed, 0, Math.cos(this.yaw) * this.speed);

        const gT = THREE.MathUtils.smoothstep(this.speed, 7.5, 13.5);
        const wT = THREE.MathUtils.smoothstep(this.speed, 0.35, 3.2) * (1.0 - gT);
        this.walkBlend = THREE.MathUtils.lerp(this.walkBlend, wT, 1 - Math.exp(-7 * dt));
        this.gallopBlend = THREE.MathUtils.lerp(this.gallopBlend, gT, 1 - Math.exp(-6.5 * dt));
      }

      this.horseShaderUniforms.uHorseSpeed.value = this.speed;
      this._alignToTerrain(dt);
      this._animateSkeleton(dt, elapsed, heroPos);
      this.root.updateMatrixWorld(true);
      this._updateLegMotionBlur(dt);
      this._updateLeatherReins(elapsed, riderHands ? riderHands.leftHand : null, riderHands ? riderHands.rightHand : null);

      // Poeira densa dos 4 cascos + pegadas na areia ao andar/galopar!
      this.hoofDustCd -= dt;
      if (this.speed > 1.2 && this.hoofDustCd <= 0) {
        const isG = this.gallopBlend > 0.35;
        this.hoofDustCd = isG ? 0.042 : 0.20;
        this._spawnHoofDust(isG);
      }

      // Vapor suave das narinas no idle/galope!
      this.breathCd -= dt;
      if (this.breathCd <= 0) {
        this.breathCd = this.gallopBlend > 0.35 ? 0.55 : (2.4 + Math.random() * 1.4);
        this._spawnBreathPuff();
      }
    }
  }

  window.BloodShadowPortal = BloodShadowPortal;
  window.HeroHorseSystem = HeroHorseSystem;
})();
