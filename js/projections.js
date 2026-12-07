(function () {
  'use strict';

  const VIEW_PLANE_Z = 1.45;

  const state = {
    mode: 'orthographic', // 'orthographic' | 'oblique' | 'perspective'
    orthoView: 'iso',     // 'iso' | 'front' | 'top' | 'side'
    obliqueF: 1.0,
    obliqueAlpha: 45,
    perspPoints: 1,       // 1 | 2 | 3
    perspD: 4.5,
    perspFov: 52,
    showRays: true,
    showVP: true,
    useCubePyramid: false,
    tx: 0,
    ty: 0,
    tz: 0
  };
  let lastParallelMode = 'orthographic';

  let scene, camera, renderer, controls;
  let modelGroup, viewPlaneGroup, copMarker, rayLinesGroup, projectedOnPlaneGroup;
  let canvas2D, ctx2D;
  let initialized = false;

  // Build local-space geometry definitions (vertices + edges + colored faces)
  function getModelDef(useCubePyramid) {
    if (!useCubePyramid) {
      // Classic 3D House Assembly
      const v = [
        new THREE.Vector3(-0.75, -0.55,  0.75), // 0 front-bottom-left
        new THREE.Vector3( 0.75, -0.55,  0.75), // 1 front-bottom-right
        new THREE.Vector3( 0.75,  0.35,  0.75), // 2 front-top-right
        new THREE.Vector3(-0.75,  0.35,  0.75), // 3 front-top-left
        new THREE.Vector3(-0.75, -0.55, -0.75), // 4 back-bottom-left
        new THREE.Vector3( 0.75, -0.55, -0.75), // 5 back-bottom-right
        new THREE.Vector3( 0.75,  0.35, -0.75), // 6 back-top-right
        new THREE.Vector3(-0.75,  0.35, -0.75), // 7 back-top-left
        new THREE.Vector3( 0.00,  0.95,  0.75), // 8 front-roof-peak
        new THREE.Vector3( 0.00,  0.95, -0.75), // 9 back-roof-peak
        // Front door detail
        new THREE.Vector3(-0.22, -0.55,  0.76), // 10
        new THREE.Vector3( 0.22, -0.55,  0.76), // 11
        new THREE.Vector3( 0.22,  0.05,  0.76), // 12
        new THREE.Vector3(-0.22,  0.05,  0.76)  // 13
      ];
      // Edge tuples: [idxA, idxB, axisTag ('x'|'y'|'z'|'roof')]
      const edges = [
        [0, 1, 'x'], [3, 2, 'x'], [4, 5, 'x'], [7, 6, 'x'],
        [0, 3, 'y'], [1, 2, 'y'], [4, 7, 'y'], [5, 6, 'y'],
        [0, 4, 'z'], [1, 5, 'z'], [2, 6, 'z'], [3, 7, 'z'],
        [3, 8, 'roof'], [2, 8, 'roof'], [7, 9, 'roof'], [6, 9, 'roof'], [8, 9, 'z'],
        [10, 13, 'y'], [13, 12, 'x'], [12, 11, 'y']
      ];
      const tris = [
        // Front wall + gable
        [0, 1, 2, 0x5f7247], [0, 2, 3, 0x5f7247], [3, 2, 8, 0xdfa77f],
        // Back wall + gable
        [5, 4, 7, 0x9a542f], [5, 7, 6, 0x9a542f], [6, 7, 9, 0x5f7247],
        // Left & Right walls
        [4, 0, 3, 0xb98557], [4, 3, 7, 0xb98557],
        [1, 5, 6, 0xb98557], [1, 6, 2, 0xb98557],
        // Roof slopes
        [3, 8, 9, 0xdfa77f], [3, 9, 7, 0xdfa77f],
        [8, 2, 6, 0x5f7247], [8, 6, 9, 0x5f7247],
        // Floor
        [4, 5, 1, 0x6b6a60], [4, 1, 0, 0x6b6a60]
      ];
      return { v, edges, tris, rayVerts: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] };
    } else {
      // Cube-Pyramid Assembly
      const v = [
        new THREE.Vector3(-0.7, -0.65,  0.7), // 0
        new THREE.Vector3( 0.7, -0.65,  0.7), // 1
        new THREE.Vector3( 0.7,  0.35,  0.7), // 2
        new THREE.Vector3(-0.7,  0.35,  0.7), // 3
        new THREE.Vector3(-0.7, -0.65, -0.7), // 4
        new THREE.Vector3( 0.7, -0.65, -0.7), // 5
        new THREE.Vector3( 0.7,  0.35, -0.7), // 6
        new THREE.Vector3(-0.7,  0.35, -0.7), // 7
        new THREE.Vector3( 0.0,  1.15,  0.0)  // 8 apex
      ];
      const edges = [
        [0, 1, 'x'], [3, 2, 'x'], [4, 5, 'x'], [7, 6, 'x'],
        [0, 3, 'y'], [1, 2, 'y'], [4, 7, 'y'], [5, 6, 'y'],
        [0, 4, 'z'], [1, 5, 'z'], [2, 6, 'z'], [3, 7, 'z'],
        [3, 8, 'roof'], [2, 8, 'roof'], [6, 8, 'roof'], [7, 8, 'roof']
      ];
      const tris = [
        [0, 1, 2, 0x5f7247], [0, 2, 3, 0x5f7247],
        [5, 4, 7, 0x9a542f], [5, 7, 6, 0x9a542f],
        [4, 0, 3, 0xb98557], [4, 3, 7, 0xb98557],
        [1, 5, 6, 0xb98557], [1, 6, 2, 0xb98557],
        [3, 2, 8, 0xdfa77f], [2, 6, 8, 0x5f7247],
        [6, 7, 8, 0x5f7247], [7, 3, 8, 0xdfa77f]
      ];
      return { v, edges, tris, rayVerts: [0, 1, 2, 3, 4, 5, 6, 7, 8] };
    }
  }

  function getModelEuler() {
    const e = new THREE.Euler(0, 0, 0, 'YXZ');
    if (state.mode === 'orthographic' || state.mode === 'axonometric') {
      if (state.orthoView === 'iso') {
        e.set(THREE.MathUtils.degToRad(35.264), THREE.MathUtils.degToRad(-45), 0, 'YXZ');
      } else if (state.orthoView === 'front') {
        e.set(0, 0, 0, 'YXZ');
      } else if (state.orthoView === 'top') {
        e.set(THREE.MathUtils.degToRad(90), 0, 0, 'YXZ');
      } else if (state.orthoView === 'side') {
        e.set(0, THREE.MathUtils.degToRad(-90), 0, 'YXZ');
      }
    } else if (state.mode === 'oblique') {
      e.set(0, 0, 0, 'YXZ');
    } else if (state.mode === 'perspective') {
      if (state.perspPoints === 1) {
        e.set(0, 0, 0, 'YXZ');
      } else if (state.perspPoints === 2) {
        e.set(0, THREE.MathUtils.degToRad(-40), 0, 'YXZ');
      } else {
        e.set(THREE.MathUtils.degToRad(26), THREE.MathUtils.degToRad(-38), 0, 'YXZ');
      }
    }
    return e;
  }

  function buildScene() {
    const wrap = document.getElementById('proj-3d-wrap');
    canvas2D = document.getElementById('proj-2d-canvas');
    if (!wrap || !canvas2D) return;
    ctx2D = canvas2D.getContext('2d');

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(45, Math.max(1, wrap.clientWidth) / Math.max(1, wrap.clientHeight), 0.1, 100);
    camera.position.set(5.4, 3.3, 6.2);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(Math.max(1, wrap.clientWidth), Math.max(1, wrap.clientHeight));
    wrap.appendChild(renderer.domElement);

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.target.set(0, 0.1, 0.5);

    scene.add(new THREE.AmbientLight(0xffffff, 0.7));
    const dir = new THREE.DirectionalLight(0xffffff, 0.8);
    dir.position.set(4, 6, 5);
    scene.add(dir);

    // Subtle floor grid & world axes
    const grid = new THREE.GridHelper(10, 20, 0x99958b, 0xd7d4cb);
    grid.position.y = -1.6;
    scene.add(grid);

    const axes = new THREE.AxesHelper(2.0);
    axes.position.set(-2.6, -1.58, -2.6);
    scene.add(axes);

    // View Plane at z = VIEW_PLANE_Z
    viewPlaneGroup = new THREE.Group();
    const vpW = 5.6;
    const vpH = 4.2;
    const vpGeo = new THREE.PlaneGeometry(vpW, vpH);
    const vpMat = new THREE.MeshBasicMaterial({
      color: 0x5f7247,
      transparent: true,
      opacity: 0.11,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const vpMesh = new THREE.Mesh(vpGeo, vpMat);
    vpMesh.position.set(0, 0, VIEW_PLANE_Z);

    const vpBorder = new THREE.LineSegments(
      new THREE.EdgesGeometry(vpGeo),
      new THREE.LineBasicMaterial({ color: 0x5f7247, transparent: true, opacity: 0.75 })
    );
    vpBorder.position.copy(vpMesh.position);
    viewPlaneGroup.add(vpMesh, vpBorder);
    scene.add(viewPlaneGroup);

    // COP Marker (Amber sphere + ring)
    copMarker = new THREE.Group();
    const copSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 20, 20),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    const copHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.24, 24),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
    );
    copMarker.add(copSphere, copHalo);
    scene.add(copMarker);

    modelGroup = new THREE.Group();
    rayLinesGroup = new THREE.Group();
    projectedOnPlaneGroup = new THREE.Group();
    scene.add(modelGroup, rayLinesGroup, projectedOnPlaneGroup);

    initialized = true;
    rebuildAndUpdate();
    animate();
  }

  function projectPoint(worldPt) {
    if (state.mode === 'orthographic' || state.mode === 'axonometric') {
      return { x: worldPt.x, y: worldPt.y, valid: true };
    }
    if (state.mode === 'oblique') {
      const a = THREE.MathUtils.degToRad(state.obliqueAlpha);
      const dz = VIEW_PLANE_Z - worldPt.z;
      const f = state.obliqueF;
      return {
        x: worldPt.x + f * dz * Math.cos(a),
        y: worldPt.y + f * dz * Math.sin(a),
        valid: true
      };
    }
    // Perspective: COP at (0, 0, VIEW_PLANE_Z + d)
    const d = state.perspD;
    const copZ = VIEW_PLANE_Z + d;
    const denom = copZ - worldPt.z; // positive when object is behind COP
    if (denom <= 0.15) return { x: worldPt.x, y: worldPt.y, valid: false };
    const scale = d / denom;
    return {
      x: worldPt.x * scale,
      y: worldPt.y * scale,
      valid: true
    };
  }

  function computeVanishingPoints(euler) {
    if (state.mode !== 'perspective') return [];
    const d = state.perspD;
    const rotMat = new THREE.Matrix4().makeRotationFromEuler(euler);
    const axes = [
      { vec: new THREE.Vector3(1, 0, 0), label: 'VPx', color: '#f87171', tag: 'x' },
      { vec: new THREE.Vector3(0, 1, 0), label: 'VPy', color: '#5f7247', tag: 'y' },
      { vec: new THREE.Vector3(0, 0, 1), label: 'VPz', color: '#fbbf24', tag: 'z' }
    ];
    const vps = [];
    axes.forEach((ax) => {
      const w = ax.vec.clone().applyMatrix4(rotMat).normalize();
      if (Math.abs(w.z) > 0.04) {
        // Choose direction pointing into scene (-Z)
        const dir = w.z > 0 ? w.clone().negate() : w.clone();
        const t = d / Math.abs(dir.z);
        vps.push({
          x: dir.x * t,
          y: dir.y * t,
          label: ax.label,
          color: ax.color,
          tag: ax.tag
        });
      }
    });
    return vps;
  }

  function rebuildAndUpdate() {
    if (!initialized) return;

    const def = getModelDef(state.useCubePyramid);
    const euler = getModelEuler();
    const translation = new THREE.Vector3(state.tx, state.ty, state.tz - 0.35);

    // 1. Rebuild 3D Model Group
    while (modelGroup.children.length) modelGroup.remove(modelGroup.children[0]);
    const xform = new THREE.Matrix4().compose(
      translation,
      new THREE.Quaternion().setFromEuler(euler),
      new THREE.Vector3(1, 1, 1)
    );

    const worldVerts = def.v.map((pt) => pt.clone().applyMatrix4(xform));

    // Faces mesh
    const positions = [];
    const colors = [];
    def.tris.forEach(([a, b, c, hex]) => {
      const col = new THREE.Color(hex);
      [worldVerts[a], worldVerts[b], worldVerts[c]].forEach((p) => {
        positions.push(p.x, p.y, p.z);
        colors.push(col.r, col.g, col.b);
      });
    });
    const faceGeo = new THREE.BufferGeometry();
    faceGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    faceGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    faceGeo.computeVertexNormals();
    const faceMat = new THREE.MeshPhongMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide
    });
    modelGroup.add(new THREE.Mesh(faceGeo, faceMat));

    // Edges of 3D model
    const edgePos = [];
    def.edges.forEach(([a, b]) => {
      edgePos.push(
        worldVerts[a].x, worldVerts[a].y, worldVerts[a].z,
        worldVerts[b].x, worldVerts[b].y, worldVerts[b].z
      );
    });
    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePos, 3));
    modelGroup.add(new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: 0x343832 })));

    // 2. Project vertices onto View Plane
    const projVerts = worldVerts.map(projectPoint);

    // Projected silhouette on the 3D View Plane
    while (projectedOnPlaneGroup.children.length) projectedOnPlaneGroup.remove(projectedOnPlaneGroup.children[0]);
    const projEdgePos = [];
    def.edges.forEach(([a, b]) => {
      const pa = projVerts[a];
      const pb = projVerts[b];
      if (pa.valid && pb.valid) {
        projEdgePos.push(pa.x, pa.y, VIEW_PLANE_Z + 0.015, pb.x, pb.y, VIEW_PLANE_Z + 0.015);
      }
    });
    const projEdgeGeo = new THREE.BufferGeometry();
    projEdgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(projEdgePos, 3));
    projectedOnPlaneGroup.add(
      new THREE.LineSegments(projEdgeGeo, new THREE.LineBasicMaterial({ color: 0xdfa77f }))
    );

    // 3. COP & Dashed Projection Rays
    const copPos = new THREE.Vector3(0, 0, VIEW_PLANE_Z + state.perspD);
    copMarker.visible = state.mode === 'perspective';
    copMarker.position.copy(copPos);

    while (rayLinesGroup.children.length) rayLinesGroup.remove(rayLinesGroup.children[0]);
    if (state.showRays) {
      const rayMat = new THREE.LineDashedMaterial({
        color: 0xf59e0b,
        dashSize: 0.14,
        gapSize: 0.09,
        transparent: true,
        opacity: 0.78
      });
      def.rayVerts.forEach((idx) => {
        const start = worldVerts[idx];
        const pv = projVerts[idx];
        if (!pv.valid) return;
        const end = state.mode === 'perspective'
          ? copPos
          : new THREE.Vector3(pv.x, pv.y, VIEW_PLANE_Z + 0.9);
        const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
        const line = new THREE.Line(geo, rayMat);
        line.computeLineDistances();
        rayLinesGroup.add(line);
      });
    }

    // 4. Render 2D Canvas + Theory Math + Live Step-by-Step Walkthrough
    draw2DProjection(def, projVerts, euler);
    updateProjectionMath(worldVerts, projVerts);
  }

  function draw2DProjection(def, projVerts, euler) {
    if (!ctx2D || !canvas2D) return;
    const rect = canvas2D.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(260, Math.floor(rect.width));
    const h = Math.max(220, Math.floor(rect.height));
    if (canvas2D.width !== w * dpr || canvas2D.height !== h * dpr) {
      canvas2D.width = w * dpr;
      canvas2D.height = h * dpr;
    }

    ctx2D.save();
    ctx2D.scale(dpr, dpr);
    ctx2D.clearRect(0, 0, w, h);

    // Compute world-to-2D scale
    const vps = state.showVP ? computeVanishingPoints(euler) : [];
    let span = 2.6;
    if (state.mode === 'perspective') {
      // Scale smoothly with FOV slider
      span = 2.4 * Math.tan(THREE.MathUtils.degToRad(state.perspFov * 0.5)) / Math.tan(THREE.MathUtils.degToRad(26));
      span = Math.max(1.8, Math.min(4.8, span * 1.45));
    } else if (state.mode === 'oblique') {
      span = 3.1;
    }

    // Center slightly shifted in oblique so receding face fits nicely
    let cxWorld = 0;
    let cyWorld = 0;
    if (state.mode === 'oblique') {
      const a = THREE.MathUtils.degToRad(state.obliqueAlpha);
      cxWorld = state.obliqueF * VIEW_PLANE_Z * Math.cos(a) * 0.65;
      cyWorld = state.obliqueF * VIEW_PLANE_Z * Math.sin(a) * 0.65;
    }

    const pxPerUnit = Math.min(w, h) / (span * 2);
    const toPx = (wx, wy) => ({
      x: w * 0.5 + (wx - cxWorld) * pxPerUnit,
      y: h * 0.5 - (wy - cyWorld) * pxPerUnit
    });

    // Subtle 2D grid
    ctx2D.strokeStyle = 'rgba(39, 42, 36, 0.14)';
    ctx2D.lineWidth = 1;
    for (let g = -6; g <= 6; g++) {
      const p1 = toPx(g, -6);
      const p2 = toPx(g, 6);
      ctx2D.beginPath(); ctx2D.moveTo(p1.x, p1.y); ctx2D.lineTo(p2.x, p2.y); ctx2D.stroke();
      const q1 = toPx(-6, g);
      const q2 = toPx(6, g);
      ctx2D.beginPath(); ctx2D.moveTo(q1.x, q1.y); ctx2D.lineTo(q2.x, q2.y); ctx2D.stroke();
    }

    // Horizon Line in Perspective Mode
    if (state.mode === 'perspective' && state.showVP) {
      const hy = toPx(0, 0).y;
      ctx2D.save();
      ctx2D.setLineDash([6, 5]);
      ctx2D.strokeStyle = 'rgba(95, 114, 71, 0.34)';
      ctx2D.beginPath();
      ctx2D.moveTo(10, hy);
      ctx2D.lineTo(w - 10, hy);
      ctx2D.stroke();
      ctx2D.fillStyle = 'rgba(95, 114, 71, 0.95)';
      ctx2D.font = '700 16px Inter, sans-serif';
      ctx2D.fillText('HORIZON LINE (y = 0)', 14, hy - 8);
      ctx2D.restore();

      // Dashed convergence lines from projected edges to matching Vanishing Points
      vps.forEach((vp) => {
        const vpPx = toPx(vp.x, vp.y);
        ctx2D.save();
        ctx2D.setLineDash([4, 4]);
        ctx2D.strokeStyle = vp.color + '88';
        ctx2D.lineWidth = 1.6;
        def.edges.forEach(([a, b, tag]) => {
          if (tag !== vp.tag) return;
          const pa = toPx(projVerts[a].x, projVerts[a].y);
          const pb = toPx(projVerts[b].x, projVerts[b].y);
          ctx2D.beginPath();
          ctx2D.moveTo(pa.x, pa.y);
          ctx2D.lineTo(vpPx.x, vpPx.y);
          ctx2D.moveTo(pb.x, pb.y);
          ctx2D.lineTo(vpPx.x, vpPx.y);
          ctx2D.stroke();
        });
        ctx2D.restore();
      });
    }

    // Draw Projected Edges
    ctx2D.lineWidth = 3.2;
    def.edges.forEach(([a, b, tag]) => {
      const pa = projVerts[a];
      const pb = projVerts[b];
      if (!pa.valid || !pb.valid) return;
      const p1 = toPx(pa.x, pa.y);
      const p2 = toPx(pb.x, pb.y);
      ctx2D.strokeStyle = tag === 'roof' ? '#8a6417' : '#5f7247';
      ctx2D.beginPath();
      ctx2D.moveTo(p1.x, p1.y);
      ctx2D.lineTo(p2.x, p2.y);
      ctx2D.stroke();
    });

    // Draw Projected Vertices
    projVerts.forEach((pv, i) => {
      if (!pv.valid || i > 9) return;
      const p = toPx(pv.x, pv.y);
      ctx2D.fillStyle = '#5f7247';
      ctx2D.beginPath();
      ctx2D.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      ctx2D.fill();
    });

    // Draw Vanishing Point Markers
    if (state.mode === 'perspective' && state.showVP) {
      vps.forEach((vp) => {
        const vpPx = toPx(vp.x, vp.y);
        const clampedX = Math.max(22, Math.min(w - 46, vpPx.x));
        const clampedY = Math.max(24, Math.min(h - 22, vpPx.y));
        const isOffscreen = Math.abs(vpPx.x - clampedX) > 2 || Math.abs(vpPx.y - clampedY) > 2;

        ctx2D.fillStyle = vp.color;
        ctx2D.beginPath();
        ctx2D.arc(clampedX, clampedY, isOffscreen ? 5.5 : 7, 0, Math.PI * 2);
        ctx2D.fill();
        ctx2D.font = '800 16px JetBrains Mono, monospace';
        ctx2D.fillText(isOffscreen ? `${vp.label} →` : vp.label, clampedX + 10, clampedY - 7);
      });
    }

    ctx2D.restore();

    const vpBadge = document.getElementById('proj-vp-badge');
    if (vpBadge) {
      if (state.mode === 'orthographic') vpBadge.textContent = `Ortho · ${state.orthoView.toUpperCase()}`;
      else if (state.mode === 'axonometric') vpBadge.textContent = `Axonometric · ${state.orthoView.toUpperCase()}`;
      else if (state.mode === 'oblique') {
        const label = Math.abs(state.obliqueF - 1) < 0.06 ? 'Cavalier' : Math.abs(state.obliqueF - 0.5) < 0.06 ? 'Cabinet' : 'Custom Oblique';
        vpBadge.textContent = `${label} · f=${state.obliqueF.toFixed(2)}`;
      } else {
        vpBadge.textContent = `${state.perspPoints}-Point · d=${state.perspD.toFixed(1)}`;
      }
    }
  }

  function updateProjectionMath(worldVerts, projVerts) {
    const mathEl = document.getElementById('proj-matrix-math');
    const noteEl = document.getElementById('proj-formula-note');
    const walkEl = document.getElementById('proj-step-walkthrough');
    if (!mathEl) return;

    // Sample back-top-right corner (index 6) so Z-depth effect is clearly visible!
    const sampleIdx = 6;
    const wPt = worldVerts?.[sampleIdx] || new THREE.Vector3(0.75, 0.35, -1.1);
    const pPt = projVerts?.[sampleIdx] || { x: wPt.x, y: wPt.y };

    if (state.mode === 'orthographic' || state.mode === 'axonometric') {
      window.CGApp.renderTex(
        mathEl,
        String.raw`M_{\text{ortho}} = \begin{bmatrix} 1 & 0 & 0 & 0 \\ 0 & 1 & 0 & 0 \\ 0 & 0 & 0 & 0 \\ 0 & 0 & 0 & 1 \end{bmatrix}`
      );
      if (noteEl) noteEl.textContent = 'Discards Z-depth after view rotation. Projectors are normal (90°) to the View Plane.';
      if (walkEl) {
        walkEl.innerHTML = `
          <div class="calc-step">
            <div class="calc-step-title">Step 1 · Take 3D Corner (after ${state.orthoView.toUpperCase()} rotation)</div>
            <div class="calc-step-body">P = (x, y, z) = (${wPt.x.toFixed(2)}, ${wPt.y.toFixed(2)}, ${wPt.z.toFixed(2)})</div>
          </div>
          <div class="calc-step">
            <div class="calc-step-title">Step 2 · Cast Parallel Ray at 90° (Drop Z)</div>
            <div class="calc-step-body">x_p = x = ${wPt.x.toFixed(2)},  y_p = y = ${wPt.y.toFixed(2)}</div>
          </div>
          <div class="calc-step emerald">
            <div class="calc-step-title">Step 3 · Final 2D Point on View Plane</div>
            <div class="calc-step-body">(x_p, y_p) = (${pPt.x.toFixed(2)}, ${pPt.y.toFixed(2)})</div>
            <div class="calc-step-note">Parallel lines stay parallel and lengths on aligned faces stay 100% true!</div>
          </div>`;
      }
    } else if (state.mode === 'oblique') {
      const aRad = THREE.MathUtils.degToRad(state.obliqueAlpha);
      const cosA = Math.cos(aRad);
      const sinA = Math.sin(aRad);
      const fx = (state.obliqueF * cosA).toFixed(2);
      const fy = (state.obliqueF * sinA).toFixed(2);
      const beta = THREE.MathUtils.radToDeg(Math.atan2(1, state.obliqueF)).toFixed(1);
      const dz = VIEW_PLANE_Z - wPt.z;
      const dx = state.obliqueF * dz * cosA;
      const dy = state.obliqueF * dz * sinA;
      const styleName = Math.abs(state.obliqueF - 1) < 0.06 ? 'Cavalier (full depth)' : Math.abs(state.obliqueF - 0.5) < 0.06 ? 'Cabinet (half depth)' : 'Custom Oblique';

      window.CGApp.renderTex(
        mathEl,
        String.raw`M_{\text{obl}} = \begin{bmatrix} 1 & 0 & ${fx} & 0 \\ 0 & 1 & ${fy} & 0 \\ 0 & 0 & 0 & 0 \\ 0 & 0 & 0 & 1 \end{bmatrix}`
      );
      if (noteEl) {
        noteEl.textContent = `${styleName}: projector angle β = ${beta}° (f = cot β = ${state.obliqueF.toFixed(2)}), receding α = ${state.obliqueAlpha}°.`;
      }
      if (walkEl) {
        walkEl.innerHTML = `
          <div class="calc-step">
            <div class="calc-step-title">Step 1 · Measure Depth Δz Behind View Plane (z_p = ${VIEW_PLANE_Z})</div>
            <div class="calc-step-body">Δz = ${VIEW_PLANE_Z.toFixed(2)} - (${wPt.z.toFixed(2)}) = ${dz.toFixed(2)}</div>
          </div>
          <div class="calc-step amber">
            <div class="calc-step-title">Step 2 · Apply Oblique Shear (f = ${state.obliqueF.toFixed(2)}, α = ${state.obliqueAlpha}°)</div>
            <div class="calc-step-body">Δx = ${state.obliqueF.toFixed(2)} × ${dz.toFixed(2)} × cos(${state.obliqueAlpha}°) = ${dx.toFixed(2)}<br/>Δy = ${state.obliqueF.toFixed(2)} × ${dz.toFixed(2)} × sin(${state.obliqueAlpha}°) = ${dy.toFixed(2)}</div>
          </div>
          <div class="calc-step emerald">
            <div class="calc-step-title">Step 3 · Add Shear to Original (x, y)</div>
            <div class="calc-step-body">(x_p, y_p) = (${wPt.x.toFixed(2)}+${dx.toFixed(2)}, ${wPt.y.toFixed(2)}+${dy.toFixed(2)}) = (${pPt.x.toFixed(2)}, ${pPt.y.toFixed(2)})</div>
          </div>`;
      }
    } else {
      const d = state.perspD;
      const copZ = VIEW_PLANE_Z + d;
      const denom = copZ - wPt.z;
      const scale = d / Math.max(0.15, denom);
      const invD = (1 / d).toFixed(2);
      window.CGApp.renderTex(
        mathEl,
        String.raw`M_{\text{persp}} = \begin{bmatrix} 1 & 0 & 0 & 0 \\ 0 & 1 & 0 & 0 \\ 0 & 0 & 1 & 0 \\ 0 & 0 & \frac{1}{${d.toFixed(1)}} & 0 \end{bmatrix} \;\Rightarrow\; x_p = \frac{x}{z/${d.toFixed(1)}}`
      );
      if (noteEl) {
        noteEl.textContent = `Homogeneous divide by w = z/d (1/d ≈ ${invD}). ${state.perspPoints} principal axis/axes intersect the View Plane.`;
      }
      if (walkEl) {
        walkEl.innerHTML = `
          <div class="calc-step">
            <div class="calc-step-title">Step 1 · Distance from COP to Back Corner</div>
            <div class="calc-step-body">d = ${d.toFixed(1)},  z_dist = COP_z - z = ${denom.toFixed(2)}</div>
          </div>
          <div class="calc-step amber">
            <div class="calc-step-title">Step 2 · Similar Triangles Perspective Divide</div>
            <div class="calc-step-body">scale = d / z_dist = ${d.toFixed(1)} / ${denom.toFixed(2)} = ${scale.toFixed(3)}</div>
            <div class="calc-step-note">Farther vertices have larger z_dist → smaller scale!</div>
          </div>
          <div class="calc-step emerald">
            <div class="calc-step-title">Step 3 · Final Projected 2D Point (${state.perspPoints}-Point)</div>
            <div class="calc-step-body">(x_p, y_p) = (${wPt.x.toFixed(2)}×${scale.toFixed(3)}, ${wPt.y.toFixed(2)}×${scale.toFixed(3)}) = (${pPt.x.toFixed(2)}, ${pPt.y.toFixed(2)})</div>
          </div>`;
      }
    }
  }

  function setModeUI(mode) {
    state.mode = mode;
    const family = mode === 'perspective' ? 'perspective' : 'parallel';
    if (family === 'parallel') lastParallelMode = mode;
    document.querySelectorAll('#proj-family-group [data-family]').forEach((button) => {
      const selected = button.dataset.family === family;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-selected', String(selected));
    });
    document.getElementById('parallel-proj-types')?.classList.toggle('hidden', family !== 'parallel');
    document.querySelectorAll('#proj-type-group .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.proj === mode);
    });
    document.getElementById('sub-orthographic')?.classList.toggle('hidden', !['orthographic','axonometric'].includes(mode));
    document.getElementById('sub-oblique')?.classList.toggle('hidden', mode !== 'oblique');
    document.getElementById('sub-perspective')?.classList.toggle('hidden', mode !== 'perspective');
  }

  function bindEvents() {
    document.querySelectorAll('#proj-family-group [data-family]').forEach((button) => {
      button.addEventListener('click', () => {
        const mode = button.dataset.family === 'perspective' ? 'perspective' : lastParallelMode;
        setModeUI(mode);
        rebuildAndUpdate();
      });
    });

    document.querySelectorAll('#proj-type-group .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        setModeUI(btn.dataset.proj);
        rebuildAndUpdate();
      });
    });

    document.querySelectorAll('#sub-orthographic [data-ortho]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.orthoView = btn.dataset.ortho;
        document.querySelectorAll('#sub-orthographic [data-ortho]').forEach((b) => b.classList.toggle('active', b === btn));
        rebuildAndUpdate();
      });
    });

    const fSlider = document.getElementById('oblique-f');
    const aSlider = document.getElementById('oblique-alpha');
    const updateObliqueBadges = () => {
      document.getElementById('oblique-f-val').textContent = state.obliqueF.toFixed(2);
      document.getElementById('oblique-alpha-val').textContent = `${state.obliqueAlpha}°`;
      document.getElementById('btn-cavalier').classList.toggle('active', Math.abs(state.obliqueF - 1) < 0.03);
      document.getElementById('btn-cabinet').classList.toggle('active', Math.abs(state.obliqueF - 0.5) < 0.03);
    };

    document.getElementById('btn-cavalier')?.addEventListener('click', () => {
      state.obliqueF = 1.0; state.obliqueAlpha = 45;
      fSlider.value = 1.0; aSlider.value = 45;
      updateObliqueBadges(); rebuildAndUpdate();
    });
    document.getElementById('btn-cabinet')?.addEventListener('click', () => {
      state.obliqueF = 0.5; state.obliqueAlpha = 45;
      fSlider.value = 0.5; aSlider.value = 45;
      updateObliqueBadges(); rebuildAndUpdate();
    });
    fSlider?.addEventListener('input', () => {
      state.obliqueF = parseFloat(fSlider.value);
      updateObliqueBadges(); rebuildAndUpdate();
    });
    aSlider?.addEventListener('input', () => {
      state.obliqueAlpha = parseInt(aSlider.value, 10);
      updateObliqueBadges(); rebuildAndUpdate();
    });

    document.querySelectorAll('#persp-points-group .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.perspPoints = parseInt(btn.dataset.vp, 10);
        document.querySelectorAll('#persp-points-group .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        rebuildAndUpdate();
      });
    });

    const dSlider = document.getElementById('persp-d');
    const fovSlider = document.getElementById('persp-fov');
    dSlider?.addEventListener('input', () => {
      state.perspD = parseFloat(dSlider.value);
      document.getElementById('persp-d-val').textContent = state.perspD.toFixed(1);
      rebuildAndUpdate();
    });
    fovSlider?.addEventListener('input', () => {
      state.perspFov = parseInt(fovSlider.value, 10);
      document.getElementById('persp-fov-val').textContent = `${state.perspFov}°`;
      rebuildAndUpdate();
    });

    document.getElementById('toggle-rays')?.addEventListener('change', (e) => {
      state.showRays = e.target.checked; rebuildAndUpdate();
    });
    document.getElementById('toggle-vp')?.addEventListener('change', (e) => {
      state.showVP = e.target.checked; rebuildAndUpdate();
    });
    document.getElementById('toggle-model-shape')?.addEventListener('change', (e) => {
      state.useCubePyramid = e.target.checked; rebuildAndUpdate();
    });

    ['x', 'y', 'z'].forEach((axis) => {
      const el = document.getElementById(`trans-${axis}`);
      el?.addEventListener('input', () => {
        state[`t${axis}`] = parseFloat(el.value);
        document.getElementById(`trans-${axis}-val`).textContent = state[`t${axis}`].toFixed(1);
        rebuildAndUpdate();
      });
    });

    document.querySelectorAll('#proj-info-tabs .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.ptab;
        document.querySelectorAll('#proj-info-tabs .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.getElementById('proj-tab-steps')?.classList.toggle('hidden', tab !== 'steps');
        document.getElementById('proj-tab-compare')?.classList.toggle('hidden', tab !== 'compare');
      });
    });
  }

  function animate() {
    requestAnimationFrame(animate);
    if (window.CGApp.getActiveModule() !== 'projections') return;
    controls.update();
    renderer.render(scene, camera);
  }

  function resize() {
    if (!renderer || !camera) return;
    const wrap = document.getElementById('proj-3d-wrap');
    if (wrap && wrap.clientWidth > 0 && wrap.clientHeight > 0) {
      camera.aspect = wrap.clientWidth / wrap.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(wrap.clientWidth, wrap.clientHeight);
    }
    rebuildAndUpdate();
  }

  window.CGApp.registerModule('projections', {
    init() {
      buildScene();
      bindEvents();
    },
    setPreset(mode, opts = {}) {
      setModeUI(mode);
      if ((mode === 'orthographic' || mode === 'axonometric') && opts.ortho) {
        state.orthoView = opts.ortho;
        document.querySelectorAll('#sub-orthographic [data-ortho]').forEach((b) => {
          b.classList.toggle('active', b.dataset.ortho === opts.ortho);
        });
      }
      if (mode === 'oblique') {
        if (typeof opts.f === 'number') {
          state.obliqueF = opts.f;
          document.getElementById('oblique-f').value = opts.f;
          document.getElementById('oblique-f-val').textContent = opts.f.toFixed(2);
          document.getElementById('btn-cavalier').classList.toggle('active', Math.abs(opts.f - 1) < 0.03);
          document.getElementById('btn-cabinet').classList.toggle('active', Math.abs(opts.f - 0.5) < 0.03);
        }
        if (typeof opts.alpha === 'number') {
          state.obliqueAlpha = opts.alpha;
          document.getElementById('oblique-alpha').value = opts.alpha;
          document.getElementById('oblique-alpha-val').textContent = `${opts.alpha}°`;
        }
      }
      if (mode === 'perspective') {
        if (opts.vp) {
          state.perspPoints = opts.vp;
          document.querySelectorAll('#persp-points-group .seg-btn').forEach((b) => {
            b.classList.toggle('active', parseInt(b.dataset.vp, 10) === opts.vp);
          });
        }
        if (opts.d) {
          state.perspD = opts.d;
          document.getElementById('persp-d').value = opts.d;
          document.getElementById('persp-d-val').textContent = opts.d.toFixed(1);
        }
      }
      rebuildAndUpdate();
    },
    resize,
    onActivate() {
      resize();
    }
  });
})();
