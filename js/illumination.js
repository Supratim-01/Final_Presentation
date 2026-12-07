(function () {
  'use strict';

  const state = {
    shadeMode: 'phong', // 'flat' | 'gouraud' | 'phong'
    detail: 3,          // 1 (low) | 2 (med) | 3 (high)
    lightType: 'point', // 'point' | 'warn'
    lightAz: 42,
    lightEl: 36,
    lightDist: 5.2,
    ka: 0.20,
    ia: 0.80,
    kd: 0.70,
    ks: 0.85,
    ip: 1.00,
    n: 32,
    warnPower: 8,
    ambColor: '#f0d7a8',
    surfColor: '#0ea5e9',
    specColor: '#ffffff',
    showVectors: true,
    useAttenuation: false,
    fixedEye: true,
    eyeAz: -28
  };

  let scene, camera, renderer, controls;
  let sphereMesh, torusMesh, polyMesh;
  let lightGroup, bulbMesh, sunGroup, tubeGroup;
  let eyeGroup;
  let arrowN, arrowL, arrowR, arrowV, sampleDot;
  let sampleDir = new THREE.Vector3(0.18, 0.35, 0.92).normalize();
  let isDraggingLight = false;
  let raycaster = new THREE.Raycaster();
  let pointer = new THREE.Vector2();
  let initialized = false;

  const SPHERE_CENTER = new THREE.Vector3(0, 0.35, 0);
  const SPHERE_RADIUS = 1.15;

  // Shared GLSL lighting function
  const GLSL_PHONG_FN = `
    vec3 evalLight(vec3 P, vec3 N, vec3 V, vec3 lPos, vec3 surfCol, vec3 specCol, float kd, float ks, float ip, float shininess, bool useAtten) {
      vec3 L_raw = (uLightType == 1) ? normalize(uLightPos - vec3(0.0, 0.35, 0.0)) : (lPos - P);
      float dist = length(lPos - P);
      vec3 L = normalize(L_raw);
      float att = (useAtten && uLightType != 1) ? (1.0 / (1.0 + 0.035 * dist * dist)) : 1.0;
      float ndotl = max(dot(N, L), 0.0);
      float warnBeam = 1.0;
      if (uLightType == 3) {
        vec3 axis = normalize(vec3(0.0, 0.35, 0.0) - uLightPos);
        float cosGamma = max(dot(axis, normalize(P - uLightPos)), 0.0);
        warnBeam = pow(cosGamma, uWarnPower);
      }
      vec3 diff = surfCol * (kd * ip * ndotl);
      vec3 spec = vec3(0.0);
      if (ndotl > 0.0) {
        vec3 R = reflect(-L, N);
        float rdotv = max(dot(R, V), 0.0);
        spec = specCol * (ks * ip * pow(rdotv, shininess));
      }
      return att * warnBeam * (diff + spec);
    }

    vec3 computePhongTotal(vec3 P, vec3 N, vec3 V) {
      vec3 amb = uAmbColor * uSurfColor * (uKa * uIa);
      if (uLightType == 2) {
        // Distributed area source (3 samples along tubelight bar)
        vec3 acc = vec3(0.0);
        acc += evalLight(P, N, V, uLightPos + vec3(-0.85, 0.0, 0.0), uSurfColor, uSpecColor, uKd, uKs, uIp, uShininess, uUseAtten);
        acc += evalLight(P, N, V, uLightPos, uSurfColor, uSpecColor, uKd, uKs, uIp, uShininess, uUseAtten);
        acc += evalLight(P, N, V, uLightPos + vec3( 0.85, 0.0, 0.0), uSurfColor, uSpecColor, uKd, uKs, uIp, uShininess, uUseAtten);
        return amb + acc / 3.0;
      }
      return amb + evalLight(P, N, V, uLightPos, uSurfColor, uSpecColor, uKd, uKs, uIp, uShininess, uUseAtten);
    }
  `;

  const GOURAUD_VERT = `
    uniform vec3 uLightPos;
    uniform vec3 uViewPos;
    uniform int uLightType;
    uniform vec3 uAmbColor;
    uniform vec3 uSurfColor;
    uniform vec3 uSpecColor;
    uniform float uKa;
    uniform float uIa;
    uniform float uKd;
    uniform float uKs;
    uniform float uIp;
    uniform float uShininess;
    uniform float uWarnPower;
    uniform bool uUseAtten;
    varying vec3 vColor;
    ${GLSL_PHONG_FN}
    void main() {
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vec3 N = normalize(mat3(modelMatrix) * normal);
      vec3 V = normalize(uViewPos - worldPos.xyz);
      vColor = computePhongTotal(worldPos.xyz, N, V);
      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `;

  const GOURAUD_FRAG = `
    varying vec3 vColor;
    void main() {
      gl_FragColor = vec4(clamp(vColor, 0.0, 1.0), 1.0);
    }
  `;

  const PHONG_VERT = `
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;
    void main() {
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldPos = worldPos.xyz;
      vWorldNormal = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `;

  const PHONG_FRAG = `
    uniform vec3 uLightPos;
    uniform vec3 uViewPos;
    uniform int uLightType;
    uniform vec3 uAmbColor;
    uniform vec3 uSurfColor;
    uniform vec3 uSpecColor;
    uniform float uKa;
    uniform float uIa;
    uniform float uKd;
    uniform float uKs;
    uniform float uIp;
    uniform float uShininess;
    uniform float uWarnPower;
    uniform bool uUseAtten;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;
    ${GLSL_PHONG_FN}
    void main() {
      vec3 N = normalize(vWorldNormal);
      vec3 V = normalize(uViewPos - vWorldPos);
      vec3 col = computePhongTotal(vWorldPos, N, V);
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `;

  let sharedUniforms;

  function makeShaderMaterial(mode) {
    // Flat and Phong share per-pixel shader on non-indexed (flat) vs smooth geometry
    if (mode === 'gouraud') {
      return new THREE.ShaderMaterial({
        uniforms: sharedUniforms,
        vertexShader: GOURAUD_VERT,
        fragmentShader: GOURAUD_FRAG
      });
    }
    return new THREE.ShaderMaterial({
      uniforms: sharedUniforms,
      vertexShader: PHONG_VERT,
      fragmentShader: PHONG_FRAG
    });
  }

  function buildGeometries() {
    const segMap = {
      1: { sw: 10, sh: 8, tr: 10, tt: 16, pd: 0 },
      2: { sw: 18, sh: 14, tr: 16, tt: 26, pd: 0 },
      3: { sw: 48, sh: 36, tr: 28, tt: 52, pd: 1 }
    };
    const cfg = segMap[state.detail];

    let sGeo = new THREE.SphereGeometry(SPHERE_RADIUS, cfg.sw, cfg.sh);
    let tGeo = new THREE.TorusGeometry(0.75, 0.28, cfg.tr, cfg.tt);
    let pGeo = new THREE.IcosahedronGeometry(0.9, cfg.pd);

    if (state.shadeMode === 'flat') {
      sGeo = sGeo.toNonIndexed(); sGeo.computeVertexNormals();
      tGeo = tGeo.toNonIndexed(); tGeo.computeVertexNormals();
      pGeo = pGeo.toNonIndexed(); pGeo.computeVertexNormals();
    } else {
      // Faceted low-poly stays faceted even in Phong/Gouraud so presenter can compare!
      pGeo = pGeo.toNonIndexed(); pGeo.computeVertexNormals();
    }

    const mat = makeShaderMaterial(state.shadeMode);

    if (sphereMesh) {
      sphereMesh.geometry.dispose();
      sphereMesh.geometry = sGeo;
      sphereMesh.material = mat;
    } else {
      sphereMesh = new THREE.Mesh(sGeo, mat);
      sphereMesh.position.copy(SPHERE_CENTER);
      scene.add(sphereMesh);
    }

    if (torusMesh) {
      torusMesh.geometry.dispose();
      torusMesh.geometry = tGeo;
      torusMesh.material = mat;
    } else {
      torusMesh = new THREE.Mesh(tGeo, mat);
      torusMesh.position.set(-2.35, 0.35, -0.35);
      torusMesh.rotation.set(0.5, 0.4, 0);
      scene.add(torusMesh);
    }

    if (polyMesh) {
      polyMesh.geometry.dispose();
      polyMesh.geometry = pGeo;
      polyMesh.material = mat;
    } else {
      polyMesh = new THREE.Mesh(pGeo, mat);
      polyMesh.position.set(2.35, 0.35, -0.35);
      scene.add(polyMesh);
    }
  }

  function buildScene() {
    const wrap = document.getElementById('illum-canvas-wrap');
    if (!wrap) return;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(45, Math.max(1, wrap.clientWidth) / Math.max(1, wrap.clientHeight), 0.1, 100);
    camera.position.set(0.4, 2.2, 7.2);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(Math.max(1, wrap.clientWidth), Math.max(1, wrap.clientHeight));
    wrap.appendChild(renderer.domElement);

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.target.set(0, 0.3, 0);

    sharedUniforms = {
      uLightPos: { value: new THREE.Vector3(2.8, 3.0, 2.8) },
      uViewPos: { value: new THREE.Vector3(0, 1.5, 5.5) },
      uLightType: { value: 0 },
      uAmbColor: { value: new THREE.Color(state.ambColor) },
      uSurfColor: { value: new THREE.Color(state.surfColor) },
      uSpecColor: { value: new THREE.Color(state.specColor) },
      uKa: { value: state.ka },
      uIa: { value: state.ia },
      uKd: { value: state.kd },
      uKs: { value: state.ks },
      uIp: { value: state.ip },
      uShininess: { value: state.n },
      uWarnPower: { value: state.warnPower },
      uUseAtten: { value: state.useAttenuation }
    };

    // Floor Grid
    const grid = new THREE.GridHelper(12, 24, 0x334155, 0x1e293b);
    grid.position.y = -1.15;
    scene.add(grid);

    buildGeometries();

    // Light Visual Markers (Point Bulb, Parallel Sun, Distributed Tubelight)
    lightGroup = new THREE.Group();
    bulbMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 20, 20),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    const bulbHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.25 })
    );
    bulbMesh.add(bulbHalo);
    lightGroup.add(bulbMesh);

    sunGroup = new THREE.Group();
    const sunCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 20, 20),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    sunGroup.add(sunCore);
    for (let i = -1; i <= 1; i++) {
      const rayGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(i * 0.45, 0, 0),
        new THREE.Vector3(i * 0.45, -1.1, 0)
      ]);
      sunGroup.add(new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ color: 0xfbbf24 })));
    }
    sunGroup.visible = false;
    lightGroup.add(sunGroup);

    tubeGroup = new THREE.Group();
    const tubeBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 1.9, 16),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    tubeBar.rotation.z = Math.PI / 2;
    tubeGroup.add(tubeBar);
    tubeGroup.visible = false;
    lightGroup.add(tubeGroup);

    scene.add(lightGroup);

    // Observer / Camera Eye Marker
    eyeGroup = new THREE.Group();
    const sclera = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 18, 18),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );
    sclera.scale.set(1.1, 0.85, 0.85);
    const iris = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xfb7185 })
    );
    iris.position.z = 0.14;
    const eyeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.34, 24),
      new THREE.MeshBasicMaterial({ color: 0xfb7185, side: THREE.DoubleSide })
    );
    eyeGroup.add(sclera, iris, eyeRing);
    scene.add(eyeGroup);

    // Sample point dot + 4 Vector Arrows (N, L, R, V)
    sampleDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    scene.add(sampleDot);

    arrowN = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1.25, 0xb8c39a, 0.2, 0.1);
    arrowL = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1.35, 0xf59e0b, 0.2, 0.1);
    arrowR = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1.25, 0x10b981, 0.2, 0.1);
    arrowV = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1.35, 0xfb7185, 0.2, 0.1);
    scene.add(arrowN, arrowL, arrowR, arrowV);

    setupPointerDrag(wrap);
    initialized = true;
    updateAll();
    animate();
  }

  function setupPointerDrag(wrap) {
    const dom = renderer.domElement;

    dom.addEventListener('pointerdown', (e) => {
      const rect = dom.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const lightHits = raycaster.intersectObject(lightGroup, true);
      if (lightHits.length > 0) {
        isDraggingLight = true;
        controls.enabled = false;
        dom.style.cursor = 'grabbing';
        return;
      }

      // Click on sphere moves vector sample point P
      const sphereHits = raycaster.intersectObject(sphereMesh, false);
      if (sphereHits.length > 0) {
        sampleDir.copy(sphereHits[0].point).sub(SPHERE_CENTER).normalize();
        updateAll();
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!isDraggingLight) return;
      const rect = dom.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      // Intersect ray with sphere of radius lightDist around SPHERE_CENTER
      const sphere = new THREE.Sphere(SPHERE_CENTER, state.lightDist);
      const hitPt = new THREE.Vector3();
      if (raycaster.ray.intersectSphere(sphere, hitPt)) {
        const rel = hitPt.sub(SPHERE_CENTER);
        const r = rel.length();
        const el = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(rel.y / r, -0.98, 0.98)));
        const az = THREE.MathUtils.radToDeg(Math.atan2(rel.x, rel.z));
        state.lightEl = Math.round(THREE.MathUtils.clamp(el, -20, 85));
        state.lightAz = Math.round(az);
        document.getElementById('light-az').value = state.lightAz;
        document.getElementById('light-el').value = state.lightEl;
        updateAll();
      }
    });

    window.addEventListener('pointerup', () => {
      if (isDraggingLight) {
        isDraggingLight = false;
        controls.enabled = true;
        dom.style.cursor = 'default';
      }
    });
  }

  function getLightPosition() {
    const az = THREE.MathUtils.degToRad(state.lightAz);
    const el = THREE.MathUtils.degToRad(state.lightEl);
    const r = state.lightDist;
    return new THREE.Vector3(
      SPHERE_CENTER.x + r * Math.cos(el) * Math.sin(az),
      SPHERE_CENTER.y + r * Math.sin(el),
      SPHERE_CENTER.z + r * Math.cos(el) * Math.cos(az)
    );
  }

  function getObserverPosition() {
    if (!state.fixedEye) return camera.position.clone();
    const az = THREE.MathUtils.degToRad(state.eyeAz);
    return new THREE.Vector3(
      SPHERE_CENTER.x + 4.4 * Math.sin(az),
      SPHERE_CENTER.y + 1.15,
      SPHERE_CENTER.z + 4.4 * Math.cos(az)
    );
  }

  function updateAll() {
    if (!initialized) return;

    const lPos = getLightPosition();
    const vPos = getObserverPosition();

    // Update Uniforms
    sharedUniforms.uLightPos.value.copy(lPos);
    sharedUniforms.uViewPos.value.copy(vPos);
    sharedUniforms.uLightType.value = state.lightType === 'parallel' ? 1 : state.lightType === 'distributed' ? 2 : state.lightType === 'warn' ? 3 : 0;
    sharedUniforms.uAmbColor.value.set(state.ambColor);
    sharedUniforms.uSurfColor.value.set(state.surfColor);
    sharedUniforms.uSpecColor.value.set(state.specColor);
    sharedUniforms.uKa.value = state.ka;
    sharedUniforms.uIa.value = state.ia;
    sharedUniforms.uKd.value = state.kd;
    sharedUniforms.uKs.value = state.ks;
    sharedUniforms.uIp.value = state.ip;
    sharedUniforms.uShininess.value = state.n;
    sharedUniforms.uWarnPower.value = state.warnPower;
    document.getElementById('warn-power-row')?.classList.toggle('hidden', state.lightType !== 'warn');
    const warnPowerValue = document.getElementById('warn-power-val');
    if (warnPowerValue) warnPowerValue.textContent = `${state.warnPower}`;
    sharedUniforms.uUseAtten.value = state.useAttenuation;

    // Position light visual icon
    lightGroup.position.copy(lPos);
    bulbMesh.visible = state.lightType === 'point' || state.lightType === 'warn';
    sunGroup.visible = state.lightType === 'parallel';
    tubeGroup.visible = state.lightType === 'distributed';
    if (state.lightType === 'parallel') {
      sunGroup.lookAt(SPHERE_CENTER);
    }

    // Position Observer Eye
    eyeGroup.visible = state.fixedEye;
    eyeGroup.position.copy(vPos);
    eyeGroup.lookAt(SPHERE_CENTER);

    // Update Slider Badges
    document.getElementById('light-az-val').textContent = `${state.lightAz}°`;
    document.getElementById('light-el-val').textContent = `${state.lightEl}°`;
    document.getElementById('light-dist-val').textContent = state.lightDist.toFixed(1);
    document.getElementById('ka-val').textContent = state.ka.toFixed(2);
    document.getElementById('ia-val').textContent = state.ia.toFixed(2);
    document.getElementById('kd-val').textContent = state.kd.toFixed(2);
    document.getElementById('ks-val').textContent = state.ks.toFixed(2);
    document.getElementById('ip-val').textContent = state.ip.toFixed(2);
    document.getElementById('n-val').textContent = `${state.n}`;
    document.getElementById('eye-az-val').textContent = `${state.eyeAz}°`;
    const detailNames = { 1: 'Low (10×8)', 2: 'Med (18×14)', 3: 'High (48×36)' };
    document.getElementById('mesh-detail-val').textContent = detailNames[state.detail];

    const shadeLabel = state.shadeMode.charAt(0).toUpperCase() + state.shadeMode.slice(1);
    document.getElementById('illum-stage-badge').textContent = state.lightType === 'warn' ? 'Warn Spotlight · Drag the Yellow Light' : 'Phong Illumination Model · Drag the Yellow Light';

    // Update 3D Vector Arrows at sample point P
    const P = SPHERE_CENTER.clone().addScaledVector(sampleDir, SPHERE_RADIUS);
    const N = sampleDir.clone().normalize();
    const L = state.lightType === 'parallel'
      ? lPos.clone().sub(SPHERE_CENTER).normalize()
      : lPos.clone().sub(P).normalize();
    const V = vPos.clone().sub(P).normalize();
    const ndotl = N.dot(L);
    const R = N.clone().multiplyScalar(2 * ndotl).sub(L).normalize();

    sampleDot.position.copy(P);
    sampleDot.visible = state.showVectors;
    arrowN.visible = state.showVectors;
    arrowL.visible = state.showVectors;
    arrowV.visible = state.showVectors;
    arrowR.visible = state.showVectors && ndotl > 0;

    arrowN.position.copy(P); arrowN.setDirection(N);
    arrowL.position.copy(P); arrowL.setDirection(L);
    arrowV.position.copy(P); arrowV.setDirection(V);
    arrowR.position.copy(P); arrowR.setDirection(R);

    // Live Metrics & KaTeX Formula
    const thetaDeg = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(ndotl, -1, 1)));
    const rdotv = ndotl > 0 ? Math.max(R.dot(V), 0) : 0;
    const phiDeg = ndotl > 0 ? THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(rdotv, -1, 1))) : 90;
    const dist = lPos.distanceTo(P);
    const fatt = (state.useAttenuation && state.lightType !== 'parallel')
      ? 1 / (1 + 0.035 * dist * dist)
      : 1.0;

    const iAmb = state.ka * state.ia;
    const iDiff = fatt * state.ip * state.kd * Math.max(ndotl, 0);
    const iSpec = ndotl > 0 ? fatt * state.ip * state.ks * Math.pow(rdotv, state.n) : 0;
    const iTot = iAmb + iDiff + iSpec;

    document.getElementById('val-theta').textContent = `${thetaDeg.toFixed(1)}°`;
    document.getElementById('val-phi').textContent = `${phiDeg.toFixed(1)}°`;
    document.getElementById('val-itotal').textContent = iTot.toFixed(2);
    document.getElementById('phong-live-breakdown').textContent =
      `I_amb=${iAmb.toFixed(2)} + I_diff=${iDiff.toFixed(2)} + I_spec=${iSpec.toFixed(2)} (f_att=${fatt.toFixed(2)})`;

    const eqEl = document.getElementById('phong-eq-math');
    window.CGApp.renderTex(
      eqEl,
      String.raw`I = I_a k_a + f_{att} I_p \left[ k_d (\mathbf{N}\cdot\mathbf{L}) + k_s (\mathbf{R}\cdot\mathbf{V})^n \right]`
    );

    const walkEl = document.getElementById('phong-step-walkthrough');
    if (walkEl) {
      const cosTheta = Math.max(ndotl, 0);
      const cosPhi = rdotv;
      const specPow = Math.pow(cosPhi, state.n);
      walkEl.innerHTML = `
        <div class="calc-step">
          <div class="calc-step-title">Step 1 · Ambient Light (Indirect Bounce)</div>
          <div class="calc-step-body">I_amb = k_a × I_a = ${state.ka.toFixed(2)} × ${state.ia.toFixed(2)} = ${iAmb.toFixed(3)}</div>
          <div class="calc-step-note">Constant everywhere on the surface—doesn't depend on angle!</div>
        </div>
        <div class="calc-step amber">
          <div class="calc-step-title">Step 2 · Diffuse Reflection (Lambert's Cosine Law)</div>
          <div class="calc-step-body">cos(θ) = N·L = cos(${thetaDeg.toFixed(1)}°) = ${cosTheta.toFixed(3)}<br/>I_diff = f_att·I_p·k_d·cos(θ) = ${fatt.toFixed(2)}×${state.ip.toFixed(2)}×${state.kd.toFixed(2)}×${cosTheta.toFixed(3)} = ${iDiff.toFixed(3)}</div>
          <div class="calc-step-note">${ndotl <= 0 ? 'Surface faces away from light (θ ≥ 90°), so diffuse = 0.' : 'Brightest when Light L aligns with Normal N (θ = 0°).'}</div>
        </div>
        <div class="calc-step emerald">
          <div class="calc-step-title">Step 3 · Specular Highlight (Phong Model)</div>
          <div class="calc-step-body">cos(φ) = R·V = cos(${phiDeg.toFixed(1)}°) = ${cosPhi.toFixed(3)}<br/>I_spec = f_att·I_p·k_s·(${cosPhi.toFixed(3)})^${state.n} = ${fatt.toFixed(2)}×${state.ip.toFixed(2)}×${state.ks.toFixed(2)}×${specPow.toFixed(3)} = ${iSpec.toFixed(3)}</div>
          <div class="calc-step-note">Higher shininess n=${state.n} shrinks the highlight cone around R.</div>
        </div>
        <div class="calc-step">
          <div class="calc-step-title">Step 4 · Total Reflected Intensity</div>
          <div class="calc-step-body">I = ${iAmb.toFixed(3)} + ${iDiff.toFixed(3)} + ${iSpec.toFixed(3)} = ${iTot.toFixed(3)}</div>
        </div>`;
    }
  }

  function drawHalftone() {
    const canvas=document.getElementById('halftone-canvas'); if(!canvas)return;
    const ctx=canvas.getContext('2d'), mode=document.getElementById('halftone-mode')?.value||'halftone';
    const scale=Number(document.getElementById('halftone-scale')?.value||9), w=canvas.width,h=canvas.height;
    ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);
    if(mode==='halftone'){
      const step=scale*2.2; for(let y=step/2;y<h;y+=step)for(let x=step/2;x<w;x+=step){const g=x/w;const radius=(1-g)*scale*.9;ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fillStyle='#242720';ctx.fill();}
    } else {
      const bayer=[[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]], cell=scale;
      for(let y=0;y<h;y+=cell)for(let x=0;x<w;x+=cell){const lum=x/w;let dark;if(mode==='threshold')dark=lum<.5;else dark=lum<(bayer[Math.floor(y/cell)%4][Math.floor(x/cell)%4]+.5)/16;ctx.fillStyle=dark?'#20221f':'#fff';ctx.fillRect(x,y,cell,cell);}
    }
    ctx.fillStyle='#333';ctx.font='700 14px sans-serif';ctx.fillText('DARK TONE',10,h-10);ctx.textAlign='right';ctx.fillText('LIGHT TONE',w-10,h-10);ctx.textAlign='left';
  }

  function bindEvents() {
    window.CGApp.renderTex(document.getElementById('warn-eq-math'), String.raw`I_{Warn}=I_s f_{att}\,\max(0,\cos\gamma)^p`);
    drawHalftone();
    document.getElementById('halftone-mode')?.addEventListener('change',drawHalftone);
    document.getElementById('halftone-scale')?.addEventListener('input',drawHalftone);
    document.querySelectorAll('#shading-mode-group .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.shadeMode = btn.dataset.shade;
        document.querySelectorAll('#shading-mode-group .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        buildGeometries();
        updateAll();
      });
    });

    document.getElementById('warn-power')?.addEventListener('input', (e) => { state.warnPower = parseInt(e.target.value,10); updateAll(); });

    document.getElementById('mesh-detail')?.addEventListener('input', (e) => {
      state.detail = parseInt(e.target.value, 10);
      buildGeometries();
      updateAll();
    });

    document.querySelectorAll('#light-type-group .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.lightType = btn.dataset.ltype;
        document.querySelectorAll('#light-type-group .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        updateAll();
      });
    });

    const sliderMap = [
      ['light-az', 'lightAz', parseInt],
      ['light-el', 'lightEl', parseInt],
      ['light-dist', 'lightDist', parseFloat],
      ['ka-slider', 'ka', parseFloat],
      ['ia-slider', 'ia', parseFloat],
      ['kd-slider', 'kd', parseFloat],
      ['ks-slider', 'ks', parseFloat],
      ['ip-slider', 'ip', parseFloat],
      ['n-slider', 'n', parseInt],
      ['eye-az', 'eyeAz', parseInt]
    ];
    sliderMap.forEach(([id, key, parser]) => {
      document.getElementById(id)?.addEventListener('input', (e) => {
        state[key] = parser(e.target.value, 10);
        updateAll();
      });
    });

    [
      ['amb-color', 'ambColor'],
      ['surf-color', 'surfColor'],
      ['spec-color', 'specColor']
    ].forEach(([id, key]) => {
      document.getElementById(id)?.addEventListener('input', (e) => {
        state[key] = e.target.value;
        updateAll();
      });
    });

    document.getElementById('toggle-vectors')?.addEventListener('change', (e) => {
      state.showVectors = e.target.checked; updateAll();
    });
    document.getElementById('toggle-attenuation')?.addEventListener('change', (e) => {
      state.useAttenuation = e.target.checked; updateAll();
    });
    document.getElementById('toggle-fixed-eye')?.addEventListener('change', (e) => {
      state.fixedEye = e.target.checked;
      document.getElementById('eye-az-row')?.classList.toggle('hidden', !state.fixedEye);
      updateAll();
    });

    // Theory sidebar tabs (Live Steps | Notes & Theory | PDF Problems)
    document.querySelectorAll('#illum-info-tabs .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.itab;
        document.querySelectorAll('#illum-info-tabs .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        ['live', 'notes', 'problems'].forEach((t) => {
          document.getElementById(`illum-tab-${t}`)?.classList.toggle('hidden', t !== tab);
        });
      });
    });

    // Worked Examples from PDF Notes
    document.querySelectorAll('[data-ex]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ex = btn.dataset.ex;
        if (ex === 'amb1') {
          setPreset({ ka: 0.4, ia: 0.8, kd: 0.0, ks: 0.0 });
        } else if (ex === 'amb2') {
          setPreset({ ka: 0.25, ia: 1.2, kd: 0.0, ks: 0.0 });
        } else if (ex === 'diff1') {
          setPreset({ ka: 0.0, kd: 0.6, ks: 0.0, ip: 1.0, lightAz: 45, lightEl: 40 });
        } else if (ex === 'spec1') {
          setPreset({ ka: 0.1, kd: 0.2, ks: 0.5, ip: 1.0, n: 4 });
        }
      });
    });
  }

  function setPreset(opts = {}) {
    if (opts.lightType) { state.lightType = opts.lightType; document.querySelectorAll('#light-type-group .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.ltype === opts.lightType)); }
    if (typeof opts.warnPower === 'number') { state.warnPower = opts.warnPower; const el = document.getElementById('warn-power'); if (el) el.value = opts.warnPower; }
    if (opts.shade) {
      state.shadeMode = opts.shade;
      document.querySelectorAll('#shading-mode-group .seg-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.shade === opts.shade);
      });
    }
    if (opts.detail) {
      state.detail = opts.detail;
      document.getElementById('mesh-detail').value = opts.detail;
    }
    const map = [
      ['ka', 'ka-slider'],
      ['ia', 'ia-slider'],
      ['kd', 'kd-slider'],
      ['ks', 'ks-slider'],
      ['ip', 'ip-slider'],
      ['n', 'n-slider'],
      ['lightAz', 'light-az'],
      ['lightEl', 'light-el']
    ];
    map.forEach(([k, id]) => {
      if (typeof opts[k] === 'number') {
        state[k] = opts[k];
        const el = document.getElementById(id);
        if (el) el.value = opts[k];
      }
    });
    if (typeof opts.vectors === 'boolean') {
      state.showVectors = opts.vectors;
      document.getElementById('toggle-vectors').checked = opts.vectors;
    }
    if (initialized) {
      buildGeometries();
      updateAll();
    }
  }

  function animate() {
    requestAnimationFrame(animate);
    if (window.CGApp.getActiveModule() !== 'illumination') return;
    controls.update();
    if (!state.fixedEye) {
      sharedUniforms.uViewPos.value.copy(camera.position);
      updateAll();
    }
    renderer.render(scene, camera);
  }

  function resize() {
    if (!renderer || !camera) return;
    const wrap = document.getElementById('illum-canvas-wrap');
    if (!wrap || wrap.clientWidth === 0 || wrap.clientHeight === 0) return;
    camera.aspect = wrap.clientWidth / wrap.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(wrap.clientWidth, wrap.clientHeight);
  }

  window.CGApp.registerModule('illumination', {
    init() {
      buildScene();
      bindEvents();
    },
    setPreset,
    resize,
    onActivate() {
      resize();
    }
  });
})();
