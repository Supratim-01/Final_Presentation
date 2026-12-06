(function () {
  'use strict';

  const STAGES = [
    {
      title: 'Stage 01: 3D Modeling & Coordinate Space',
      chip: 'Pipeline Preview: 3D Modeling Space',
      module: 'projections',
      body: 'Every 3D scene begins with vertices (x, y, z) defined in a 3D coordinate system (+X right, +Y up, +Z out of screen). To move objects without changing their shape, we apply 3D Translation.',
      analogy: 'Teacher Analogy: Imagine placing a toy house on a table and sliding it 2 steps right (+X) and 1 step up (+Y). Every corner moves by the exact same offset!',
      steps: [
        '<strong>Step 1 — Define Vertices:</strong> Record each corner of the house as (x, y, z) coordinates.',
        '<strong>Step 2 — Connect Topology:</strong> Join vertices with edges and triangles to build walls and roof.',
        '<strong>Step 3 — 3D Translation:</strong> Add translation vector T = (tx, ty, tz) to every point: P\' = P + T.'
      ],
      tex: String.raw`P' = \begin{bmatrix} x' \\ y' \\ z' \\ 1 \end{bmatrix} = \begin{bmatrix} 1 & 0 & 0 & t_x \\ 0 & 1 & 0 & t_y \\ 0 & 0 & 1 & t_z \\ 0 & 0 & 0 & 1 \end{bmatrix} \begin{bmatrix} x \\ y \\ z \\ 1 \end{bmatrix}`,
      caption: '3D wireframe mesh in world coordinates (+X Red, +Y Green, +Z Blue) with live 3D translation offset.'
    },
    {
      title: 'Stage 02: View & Projection Transformation',
      chip: 'Pipeline Preview: 3D → 2D Projection',
      module: 'projections',
      body: 'Monitors are flat 2D rectangles, so we must project 3D coordinates onto a 2D View Plane using rays called Projectors.',
      analogy: 'Teacher Analogy: Think of shining a flashlight behind a wireframe cube to cast its 2D shadow onto a wall—parallel sunlight makes Parallel Projection; a close bulb makes Perspective!',
      steps: [
        '<strong>Step 1 — Choose COP:</strong> Place Center of Projection at ∞ (Parallel) or finite distance d (Perspective).',
        '<strong>Step 2 — Cast Rays:</strong> Trace dashed projector lines from every 3D corner through the cyan View Plane.',
        '<strong>Step 3 — Compute (x_p, y_p):</strong> Drop Z (Orthographic), shear Z (Oblique), or divide by z/d (Perspective).'
      ],
      tex: String.raw`x_p = \frac{x}{z / d}, \qquad y_p = \frac{y}{z / d} \qquad (\text{Perspective with COP distance } d)`,
      caption: 'Projection rays mapping 3D object vertices onto the translucent cyan View Plane.'
    },
    {
      title: 'Stage 03: Illumination & Shading Models',
      chip: 'Pipeline Preview: Phong Illumination',
      module: 'illumination',
      body: 'Reflected brightness at any point depends on 3 factors: Light Source (Point, Parallel, Distributed), Surface material & roughness, and Observer position.',
      analogy: 'Teacher Analogy: A chalk wall looks matte from every angle (Diffuse), while a polished car hood flashes a bright white glare only when you look at the right reflection angle (Specular)!',
      steps: [
        '<strong>Step 1 — Ambient (I_a·k_a):</strong> Add uniform indirect bounce light so shadows aren\'t pure black.',
        '<strong>Step 2 — Diffuse (N·L):</strong> Multiply by cos(θ) so faces turned toward the bulb shine brighter.',
        '<strong>Step 3 — Specular (R·V)ⁿ:</strong> Add glossy highlight where reflected ray R aligns with viewer V.'
      ],
      tex: String.raw`I = I_a k_a + f_{att} I_p \left[ k_d (\mathbf{N} \cdot \mathbf{L}) + k_s (\mathbf{R} \cdot \mathbf{V})^n \right]`,
      caption: 'Orbiting point light illuminating the 3D solid with ambient, diffuse, and glossy specular highlights.'
    },
    {
      title: 'Stage 04: Color Models & Device Output',
      chip: 'Pipeline Preview: Color Space Mapping',
      module: 'colors',
      body: 'Once brightness is computed, colors are stored in a standard Color Model matched to the device: RGB for glowing screens, CMYK for ink printers, HSV for artists, and YIQ for TV broadcast.',
      analogy: 'Teacher Analogy: Your phone screen mixes Red+Green+Blue light starting from a black screen (Additive), while a printer mixes Cyan+Magenta+Yellow ink on white paper (Subtractive)!',
      steps: [
        '<strong>Step 1 — RGB (Displays):</strong> Add Red, Green, Blue channels from (0,0,0) Black to (255,255,255) White.',
        '<strong>Step 2 — CMYK (Print):</strong> Subtract inks from white paper using CMY = 1 − RGB.',
        '<strong>Step 3 — HSV & YIQ:</strong> Convert to Hue/Saturation/Value for perception or Luminance Y + IQ for TV.'
      ],
      tex: String.raw`\text{CMY} = 1 - \text{RGB}, \qquad Y = 0.299R + 0.587G + 0.114B`,
      caption: 'Live color encoding across Additive RGB and Perceptual HSV hue transitions.'
    }
  ];

  let scene, camera, renderer, controls, animId;
  let currentStage = 0;
  let wireGroup, solidGroup, projGroup, lightOrb, pointLight, ambLight;
  let initialized = false;

  function buildScene() {
    const wrap = document.getElementById('overview-canvas-wrap');
    if (!wrap) return;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(45, Math.max(1, wrap.clientWidth) / Math.max(1, wrap.clientHeight), 0.1, 100);
    camera.position.set(4.5, 3.3, 5.2);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(Math.max(1, wrap.clientWidth), Math.max(1, wrap.clientHeight));
    wrap.appendChild(renderer.domElement);

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;

    // Grid & Axes
    const grid = new THREE.GridHelper(8, 16, 0x334155, 0x1e293b);
    grid.position.y = -1.1;
    scene.add(grid);

    const axes = new THREE.AxesHelper(2.4);
    axes.position.set(-2.2, -1.08, -2.2);
    scene.add(axes);

    // Wireframe House (Stage 0 & 1)
    wireGroup = new THREE.Group();
    const boxGeo = new THREE.BoxGeometry(1.6, 1.2, 1.8);
    const boxEdges = new THREE.EdgesGeometry(boxGeo);
    const wireMat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
    const houseBaseWire = new THREE.LineSegments(boxEdges, wireMat);
    wireGroup.add(houseBaseWire);

    const roofGeo = new THREE.ConeGeometry(1.35, 0.9, 4);
    roofGeo.rotateY(Math.PI / 4);
    const roofEdges = new THREE.EdgesGeometry(roofGeo);
    const roofWire = new THREE.LineSegments(roofEdges, new THREE.LineBasicMaterial({ color: 0x10b981 }));
    roofWire.position.y = 1.05;
    wireGroup.add(roofWire);
    scene.add(wireGroup);

    // Solid Shaded Group (Stage 2 & 3)
    solidGroup = new THREE.Group();
    const baseMat = new THREE.MeshPhongMaterial({ color: 0x0ea5e9, shininess: 64, specular: 0xffffff });
    const baseMesh = new THREE.Mesh(boxGeo, baseMat);
    const roofMat = new THREE.MeshPhongMaterial({ color: 0x10b981, shininess: 48, specular: 0xe2e8f0 });
    const roofMesh = new THREE.Mesh(roofGeo, roofMat);
    roofMesh.position.y = 1.05;

    const sphereGeo = new THREE.SphereGeometry(0.55, 32, 24);
    const sphereMat = new THREE.MeshPhongMaterial({ color: 0x38bdf8, shininess: 80, specular: 0xffffff });
    const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
    sphereMesh.position.set(1.65, -0.05, 0.3);

    solidGroup.add(baseMesh, roofMesh, sphereMesh);
    solidGroup.userData = { baseMat, roofMat, sphereMat };
    scene.add(solidGroup);

    // Projection Plane & Rays (Stage 1)
    projGroup = new THREE.Group();
    const planeGeo = new THREE.PlaneGeometry(3.2, 2.5);
    const planeMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide
    });
    const planeMesh = new THREE.Mesh(planeGeo, planeMat);
    planeMesh.position.set(0, 0.3, 2.0);
    const planeBorder = new THREE.LineSegments(
      new THREE.EdgesGeometry(planeGeo),
      new THREE.LineBasicMaterial({ color: 0x38bdf8 })
    );
    planeBorder.position.copy(planeMesh.position);
    projGroup.add(planeMesh, planeBorder);

    const cop = new THREE.Vector3(0, 0.35, 4.3);
    const copDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    copDot.position.copy(cop);
    projGroup.add(copDot);

    const corners = [
      new THREE.Vector3(-0.8, -0.6, -0.9),
      new THREE.Vector3(0.8, -0.6, -0.9),
      new THREE.Vector3(-0.8, 0.6, -0.9),
      new THREE.Vector3(0.8, 0.6, -0.9),
      new THREE.Vector3(0, 1.5, 0)
    ];
    corners.forEach((pt) => {
      const rayGeo = new THREE.BufferGeometry().setFromPoints([pt, cop]);
      const rayLine = new THREE.Line(
        rayGeo,
        new THREE.LineDashedMaterial({ color: 0xf59e0b, dashSize: 0.15, gapSize: 0.1 })
      );
      rayLine.computeLineDistances();
      projGroup.add(rayLine);
    });
    scene.add(projGroup);

    // Lighting
    ambLight = new THREE.AmbientLight(0x38bdf8, 0.35);
    scene.add(ambLight);

    pointLight = new THREE.PointLight(0xffffff, 1.25, 25);
    pointLight.position.set(3, 3.2, 3);
    scene.add(pointLight);

    lightOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    lightOrb.position.copy(pointLight.position);
    scene.add(lightOrb);

    initialized = true;
    setStage(0);
    animate();
  }

  function setStage(idx) {
    currentStage = idx;
    const data = STAGES[idx];
    if (!data) return;

    document.querySelectorAll('#pipeline-flow .pipe-card').forEach((card, i) => {
      card.classList.toggle('active', i === idx);
    });

    const titleEl = document.getElementById('stage-detail-title');
    const bodyEl = document.getElementById('stage-detail-body');
    const analogyEl = document.getElementById('stage-detail-analogy');
    const stepsEl = document.getElementById('stage-detail-steps');
    const mathEl = document.getElementById('stage-detail-math');
    const chipEl = document.getElementById('overview-stage-chip');
    const capEl = document.getElementById('overview-caption');
    const jumpBtn = document.getElementById('stage-jump-btn');

    if (titleEl) titleEl.textContent = data.title;
    if (bodyEl) bodyEl.textContent = data.body;
    if (analogyEl) analogyEl.textContent = data.analogy;
    if (stepsEl) stepsEl.innerHTML = data.steps.map((s) => `<li>${s}</li>`).join('');
    if (mathEl) window.CGApp.renderTex(mathEl, data.tex, true);
    if (chipEl) chipEl.textContent = data.chip;
    if (capEl) capEl.textContent = data.caption;
    if (jumpBtn) {
      jumpBtn.onclick = () => window.CGApp.switchModule(data.module);
    }

    if (!initialized) return;
    wireGroup.visible = idx === 0 || idx === 1;
    projGroup.visible = idx === 1;
    solidGroup.visible = idx === 2 || idx === 3;
    lightOrb.visible = idx === 2 || idx === 3;

    if (idx !== 3) {
      solidGroup.userData.baseMat.color.setHex(0x0ea5e9);
      solidGroup.userData.roofMat.color.setHex(0x10b981);
      solidGroup.userData.sphereMat.color.setHex(0x38bdf8);
    }
  }

  function animate() {
    animId = requestAnimationFrame(animate);
    if (window.CGApp.getActiveModule() !== 'overview') return;

    const t = performance.now() * 0.001;
    if (currentStage === 0) {
      wireGroup.position.x = Math.sin(t * 1.1) * 0.45;
      wireGroup.position.y = Math.cos(t * 0.9) * 0.15;
    } else {
      wireGroup.position.set(0, 0, 0);
    }

    if (currentStage === 2 || currentStage === 3) {
      const lx = Math.cos(t * 0.9) * 3.2;
      const lz = Math.sin(t * 0.9) * 3.2;
      pointLight.position.set(lx, 2.4 + Math.sin(t * 1.4) * 0.5, lz);
      lightOrb.position.copy(pointLight.position);
    }

    if (currentStage === 3) {
      const hue = (t * 0.12) % 1;
      solidGroup.userData.baseMat.color.setHSL(hue, 0.8, 0.55);
      solidGroup.userData.roofMat.color.setHSL((hue + 0.33) % 1, 0.8, 0.55);
      solidGroup.userData.sphereMat.color.setHSL((hue + 0.66) % 1, 0.8, 0.55);
    }

    controls.update();
    renderer.render(scene, camera);
  }

  function resize() {
    if (!renderer || !camera) return;
    const wrap = document.getElementById('overview-canvas-wrap');
    if (!wrap || wrap.clientWidth === 0 || wrap.clientHeight === 0) return;
    camera.aspect = wrap.clientWidth / wrap.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(wrap.clientWidth, wrap.clientHeight);
  }

  window.CGApp.registerModule('overview', {
    init() {
      buildScene();
      document.querySelectorAll('#pipeline-flow .pipe-card').forEach((card) => {
        card.addEventListener('click', () => setStage(Number(card.dataset.stage)));
      });
    },
    setStage,
    resize,
    onActivate() {
      resize();
    }
  });
})();
