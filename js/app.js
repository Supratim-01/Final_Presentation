(function () {
  'use strict';

  const modules = {};
  let activeModule = 'projections';
  let currentSlideIdx = 0;

  function fitDeckStage() {
    const stage = document.getElementById('deckStage');
    if (!stage) return;
    const viewport = document.querySelector('.deck-viewport');
    const viewWidth = window.visualViewport?.width || window.innerWidth;
    const viewHeight = window.visualViewport?.height || window.innerHeight;

    // Keep every screen on the same centered 16:9 presentation canvas.
    // The slide itself scrolls internally when a lesson has more content.
    document.body.classList.remove('responsive-lecture');
    stage.style.position = 'absolute';
    stage.style.left = '50%';
    stage.style.top = '50%';
    stage.style.width = '1920px';
    stage.style.height = '1080px';
    stage.style.transformOrigin = 'center center';
    const scale = Math.max(0.1, Math.min(viewWidth / 1920, viewHeight / 1080));
    viewport?.style.setProperty('--deck-scale', scale.toFixed(4));
    stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
    const fontScale = document.body.classList.contains('super-expanded') ? '2.6' : '1.42';
    document.body.style.setProperty('--deck-font-scale', fontScale);
    stage.style.setProperty('--deck-font-scale', fontScale);
    requestAnimationFrame(updateScrollControls);
  }

  function getScrollTargets() {
    const activeSlide = document.querySelector('.slide.active');
    const teacherBanner = document.getElementById('teacher-banner');
    const viewport = document.getElementById('deckViewport');
    return [teacherBanner, activeSlide, viewport].filter((target) =>
      target && target.clientHeight > 0 && target.scrollHeight - target.clientHeight > 4
    );
  }

  function toggleSuperExpand(force) {
    const enabled = typeof force === 'boolean' ? force : !document.body.classList.contains('super-expanded');
    document.body.classList.toggle('super-expanded', enabled);
    const stage = document.getElementById('deckStage');
    const button = document.getElementById('btn-super-expand');
    const fontScale = enabled ? '2.6' : '1.42';
    document.body.style.setProperty('--deck-font-scale', fontScale);
    stage?.style.setProperty('--deck-font-scale', fontScale);
    if (button) {
      button.textContent = enabled ? 'Normal Size' : 'Super Expand';
      button.setAttribute('aria-pressed', String(enabled));
      button.title = enabled ? 'Restore the standard presentation text size' : 'Make all slide text much larger for viewing from the back of a room';
    }
    requestAnimationFrame(updateScrollControls);
  }

  function toggleLabExpanded(force) {
    const enabled = typeof force === 'boolean' ? force : !document.body.classList.contains('lab-expanded');
    document.body.classList.toggle('lab-expanded', enabled);
    const stageContent = document.getElementById('stage-content');
    const button = document.getElementById('btn-lab-expand');
    if (enabled) stageContent?.style.setProperty('--deck-font-scale', '2.6');
    else stageContent?.style.removeProperty('--deck-font-scale');
    if (button) {
      button.textContent = enabled ? '↔ Standard Lab' : '↔ Enlarge Lab';
      button.setAttribute('aria-pressed', String(enabled));
      button.title = enabled ? 'Restore standard lab panel widths and text size' : 'Widen the lab controls and enlarge lab text';
    }
    requestAnimationFrame(() => modules[activeModule]?.resize?.());
  }

  function updateScrollControls() {
    const controls = document.getElementById('scroll-controls');
    const up = document.getElementById('btn-scroll-up');
    const down = document.getElementById('btn-scroll-down');
    if (!controls || !up || !down) return;
    const targets = getScrollTargets();
    controls.classList.toggle('hidden', targets.length === 0);
    up.disabled = !targets.some((target) => target.scrollTop > 4);
    down.disabled = !targets.some((target) => target.scrollTop < target.scrollHeight - target.clientHeight - 4);
  }

  function scrollLecture(direction) {
    const targets = getScrollTargets();
    const target = targets.find((item) => direction > 0
      ? item.scrollTop < item.scrollHeight - item.clientHeight - 4
      : item.scrollTop > 4
    );
    if (!target) return;
    target.scrollBy({ top: direction * Math.min(target.clientHeight * 0.78, 720), behavior: 'smooth' });
  }

  function toggleLab(force) {
    const open = typeof force === 'boolean' ? force : !document.body.classList.contains('lab-open');
    document.body.classList.toggle('lab-open', open);
    document.getElementById('btn-back-lesson')?.classList.toggle('hidden', !open);
    const openBtn = document.getElementById('btn-open-lab');
    if (openBtn) openBtn.textContent = open ? 'Lab Open' : 'Open Lab ↓';
    requestAnimationFrame(() => {
      const target = document.body.classList.contains('responsive-lecture')
        ? document.getElementById(open ? 'stage-content' : 'teacher-banner')
        : null;
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      modules[activeModule]?.resize?.();
      updateScrollControls();
    });
  }

  // The lesson sequence is deliberately limited to the supplied syllabus.
  const lesson = (title,module,summary,why,steps,advantage,disadvantage,apply,analogy,tryText) => ({
    title,module,summary,why,steps:Array.isArray(steps)?steps:[steps],advantage,disadvantage,apply,
    analogy: `Analogy: ${analogy}`,
    tryText: `<strong>Try this:</strong> ${tryText}`
  });
  const SLIDES = [
    lesson('Projection: Mapping 3D to 2D','projections','A projection converts each point in a three-dimensional scene into a point on a two-dimensional view plane. The path from the point to the plane defines the projection.','Displays and drawings are flat, so projection is the step that turns a 3D scene into a view we can show.',['<strong>Step 1:</strong> Choose a 3D point P.','<strong>Step 2:</strong> Choose the projection direction or projection center.','<strong>Step 3:</strong> Intersect the projector with the view plane to obtain P′.'],'Provides a consistent way to turn a 3D scene into a 2D image.','Some spatial depth information is lost in the 2D image.',()=>modules.projections?.setPreset('orthographic',{ortho:'iso'}),'A camera making a flat photograph','Rotate the house and compare its 3D vertices with the projected 2D result.'),
    lesson('Parallel vs. Perspective Projection','projections','Parallel projection uses projectors that stay parallel, so object size does not change with depth. Perspective projection sends projectors toward a finite center of projection (COP), so distant objects appear smaller and parallel directions may converge.','This comparison helps you choose between a measurable technical view and a view that communicates depth like a camera.',['<strong>Step 1:</strong> Trace the projectors: parallel rays stay side by side; perspective rays meet at the COP.','<strong>Step 2:</strong> Compare equal objects at different depths: parallel keeps their projected size; perspective makes the farther one smaller.','<strong>Step 3:</strong> Choose parallel for measurement, or perspective for natural depth and convergence.'],'Parallel projection preserves scale consistently; perspective projection shows depth in a familiar way.','Parallel views can look flatter; perspective lengths vary with depth and are harder to measure.',()=>{ modules.projections?.setPreset('orthographic',{ortho:'iso'}); document.querySelector('#proj-info-tabs [data-ptab="compare"]')?.click(); },'An engineering drawing beside a camera photograph','Open the lab and compare the Parallel vs. Perspective table, then switch between Orthographic and Perspective.'),
    lesson('Orthographic Projection','projections','Projectors are parallel and meet the view plane at right angles. Coordinates along the viewing direction are removed, so the projected image does not shrink with distance.','Use it when the shape and dimensions in a front, top, or side view need to remain easy to compare.',['<strong>Step 1:</strong> Set all projectors parallel to one another.','<strong>Step 2:</strong> Aim them perpendicular to the view plane.','<strong>Step 3:</strong> Drop the depth coordinate: (x,y,z) → (x,y).'],'Parallel edges and face dimensions stay consistent.','Depth is not shown by size reduction, so the view can look less realistic.',()=>modules.projections?.setPreset('orthographic',{ortho:'front'}),'A front, top, or side engineering drawing','Use the Front, Top, and Side camera presets.'),
    lesson('Axonometric Projection','projections','Axonometric projection is a parallel projection that shows more than one principal face in a single view. Isometric, dimetric, and trimetric views differ in how the three axes are foreshortened.','It lets a viewer read several sides of an object while keeping parallel edges parallel.',['<strong>Step 1:</strong> Rotate the object relative to the view plane.','<strong>Step 2:</strong> Project parallel rays onto the plane.','<strong>Step 3:</strong> Compare axis foreshortening: equal in isometric, two equal in dimetric, generally different in trimetric.'],'Shows multiple faces without perspective convergence.','Foreshortening means lengths along the axes may not match true lengths.',()=>modules.projections?.setPreset('axonometric',{ortho:'iso'}),'A technical illustration viewed from a corner','Rotate the viewport; the isometric preset shows three axes together.'),
    lesson('Oblique Projection','projections','Oblique projection keeps the front face parallel to the view plane and sends depth projectors at an angle. Cavalier uses full depth (f = 1); Cabinet shortens depth (commonly f = 0.5).','It adds depth to a front-facing drawing using a simple slanted depth direction.',['<strong>Step 1:</strong> Draw the front face at its true shape.','<strong>Step 2:</strong> Send depth edges along parallel slanted lines.','<strong>Step 3:</strong> Choose a depth factor f to control their length.'],'The front face stays true to shape and is straightforward to draw.','Slanted depth can distort the apparent shape.',()=>modules.projections?.setPreset('oblique',{f:0.5,alpha:45}),'A cabinet sketch with receding edges','Switch the depth factor between 1 and 0.5 in the projection controls.'),
    lesson('Perspective Projection','projections','Perspective projectors meet at a finite center of projection. Points farther from the view plane appear smaller; parallel directions can converge in the image.','It represents depth in a way familiar from viewing the world through a camera.',['<strong>Step 1:</strong> Place the center of projection at a finite distance d.','<strong>Step 2:</strong> Connect scene points to that center.','<strong>Step 3:</strong> Use similar triangles: xₚ = d·x/z, yₚ = d·y/z.'],'Communicates depth through size change and convergence.','Image sizes depend on depth, so direct measurement is less convenient.',()=>modules.projections?.setPreset('perspective',{vp:1,d:4.5}),'Railway tracks appearing to meet in the distance','Move the object depth control and observe its projected size.'),
    lesson('Projection Types · Comparison Table','projections','Orthographic, axonometric, oblique, and perspective projection differ in projector direction, depth cues, and how well dimensions can be measured.','A single comparison makes it easier to select the projection that fits a technical drawing or a realistic view.',['<strong>Step 1:</strong> Check whether projectors stay parallel or converge at a finite center.','<strong>Step 2:</strong> Compare depth cues and whether object size changes with distance.','<strong>Step 3:</strong> Match the method to the goal: measurement, showing multiple faces, or realistic depth.'],'The table highlights each method’s best use at a glance.','A compact comparison cannot show every variation within each projection family.',()=>{ modules.projections?.setPreset('orthographic',{ortho:'iso'}); document.querySelector('#proj-info-tabs [data-ptab="compare"]')?.click(); },'A quick reference chart beside four engineering sketches','Open the lab to see the house projected with the comparison table ready.'),
    lesson('Illumination: How Surfaces Receive Light','illumination','An illumination model estimates the light reflected from a surface toward a viewer. This lecture focuses on ambient, diffuse, and specular reflection combined by the Phong model.','These models explain how graphics represent surface brightness and shape.',['<strong>Step 1:</strong> Identify the light reaching the surface.','<strong>Step 2:</strong> Apply the ambient, diffuse, and specular terms.','<strong>Step 3:</strong> Combine the contributions to estimate the reflected intensity.'],'Gives a structured way to reason about surface brightness.','The models simplify real light transport.',()=>modules.illumination?.setPreset({ka:.2,kd:.7,ks:.3,n:24,vectors:true}),'Adjusting a lamp to see the shape of an object','Move the light and inspect how the sphere changes.'),
    lesson('Ambient Light','illumination','Ambient light is a constant background contribution that does not depend on the surface orientation or light direction. A simple term is Iₐₘᵦ = kₐ Iₐ.','It provides a baseline brightness to surfaces even when direct light does not reach them.',['<strong>Step 1:</strong> Choose ambient intensity Iₐ.','<strong>Step 2:</strong> Choose the surface ambient coefficient kₐ.','<strong>Step 3:</strong> Multiply them to get the ambient contribution.'],'Simple, uniform fill keeps dark regions visible.','It has no directional cues, so by itself it does not show surface shape well.',()=>modules.illumination?.setPreset({ka:.4,ia:.8,kd:0,ks:0,vectors:false}),'Room light that seems to come from everywhere','Set diffuse and specular terms low and change the ambient control.'),
    lesson('Diffuse Reflection','illumination','Diffuse reflection models light scattered from a matte surface. Its brightness depends on the angle between the surface normal N and light direction L: Iₐᵢff = k_d I_p max(0, N·L).','It explains why a matte surface looks brightest when facing a light and darker at a grazing angle.',['<strong>Step 1:</strong> Find the unit normal N at the point.','<strong>Step 2:</strong> Find the direction L toward the light.','<strong>Step 3:</strong> Multiply light strength by max(0, N·L).'],'Produces clear matte shape cues with a simple calculation.','It does not model a sharp mirror-like highlight.',()=>modules.illumination?.setPreset({ka:.12,ia:.8,kd:.9,ks:0,vectors:true}),'A matte wall lit straight on or from the side','Drag the light and observe the N·L readout.'),
    lesson('Specular Reflection & Phong Model','illumination','The Phong illumination model adds ambient, diffuse, and specular contributions. The specular term uses the reflected direction R and viewing direction V, raised to shininess exponent n.','The combined terms model background fill, matte response, and a view-dependent highlight.',['<strong>Step 1:</strong> Compute ambient and diffuse contributions.','<strong>Step 2:</strong> Reflect L about N to obtain R.','<strong>Step 3:</strong> Add the specular term kₛIₚ max(0,R·V)ⁿ.'],'One equation describes several recognizable brightness effects.','The exponent and coefficients are approximations that need tuning.',()=>modules.illumination?.setPreset({ka:.18,ia:.8,kd:.65,ks:.85,n:48,vectors:true}),'A highlight moving across a polished surface','Change shininess n and move the light to see the highlight shift.'),
    lesson('Illumination Terms · Comparison Table','illumination','Ambient, diffuse, and specular terms contribute different kinds of light; the Phong model combines them.','Use this table to connect each equation term to the visual effect it creates on a surface.',['<strong>Step 1:</strong> Ambient adds a constant base contribution.','<strong>Step 2:</strong> Diffuse depends on the surface-to-light angle.','<strong>Step 3:</strong> Specular depends on the reflection and viewer directions; Phong combines all three.'],'Separating the terms makes the source of each shading cue easier to understand.','Each term simplifies real lighting, so the combined model remains an approximation.',()=>modules.illumination?.setPreset({ka:.2,ia:.8,kd:.7,ks:.3,n:24,vectors:true}),'A lighting recipe card showing fill, matte response, and highlights','Open the lab and adjust the ambient, diffuse, and specular controls.'),
    lesson('Color Models: Four Ways to Describe Color','colors','A color model assigns numbers to a color. This lesson covers the four syllabus models: RGB, YIQ, HSV, and CMY.','Different coordinate systems describe color for different tasks: adding light, separating luminance and chrominance, selecting hue and brightness, or subtracting light.',['<strong>Step 1:</strong> Choose one of the four models.','<strong>Step 2:</strong> Read its components as coordinates for the color.','<strong>Step 3:</strong> Compare how RGB, YIQ, HSV, and CMY describe the same sample.'],'The same color can be represented with coordinates suited to different uses.','A model conversion changes coordinates, and not every set of controls is equally intuitive.',()=>modules.colors?.setPreset({view:'both3d',lab:'rgb',r:210,g:120,b:90}),'Four coordinate labels describing the same point','Open the color lab and switch between the RGB and HSV controls.'),
    lesson('RGB Color Model','colors','RGB describes color by the intensities of red, green, and blue light. It is an additive model: combining the three primaries at full intensity produces white.','It matches how color is produced by display pixels.',['<strong>Step 1:</strong> Choose red, green, and blue channel values.','<strong>Step 2:</strong> Combine their emitted light.','<strong>Step 3:</strong> Read the result as a color coordinate (R,G,B).'],'Directly matches display hardware and supports intuitive channel mixing.','The same RGB values can look different on displays with different characteristics.',()=>modules.colors?.setPreset({view:'both3d',lab:'rgb',r:210,g:120,b:90}),'Three colored spotlights overlapping on a wall','Move the RGB sliders and locate the color in the cube.'),
    lesson('YIQ Color Model','colors','YIQ represents color with luminance Y and two chrominance components I and Q. A linear transform converts RGB values to YIQ coordinates.','Separating luminance from chrominance makes brightness and color information distinct in the representation.',['<strong>Step 1:</strong> Start with RGB channel values.','<strong>Step 2:</strong> Apply the RGB-to-YIQ matrix.','<strong>Step 3:</strong> Read Y as luminance and I,Q as chrominance coordinates.'],'Separates brightness from color information.','I and Q are less intuitive to adjust directly than RGB channels.',()=>modules.colors?.setPreset({view:'yiq'}),'A grayscale image paired with color information','Use the YIQ panel to inspect the luminance and chrominance values.'),
    lesson('HSV Color Model','colors','HSV describes a color using Hue, Saturation, and Value. Hue selects a color angle; saturation controls distance from gray; value controls brightness.','Its coordinates are convenient for choosing a color by its appearance.',['<strong>Step 1:</strong> Pick hue H around the color wheel.','<strong>Step 2:</strong> Set saturation S from gray to vivid.','<strong>Step 3:</strong> Set value V from black to bright.'],'Separates color family, vividness, and brightness into understandable controls.','HSV is a different coordinate description of RGB, not a separate display primary system.',()=>modules.colors?.setPreset({view:'both3d',lab:'hsv',r:210,g:120,b:90}),'Selecting a paint color by hue and vividness','Adjust H, S, and V and watch the color-space locator.'),
    lesson('CMY Color Model','colors','CMY describes cyan, magenta, and yellow amounts for a subtractive process. In normalized values, C = 1−R, M = 1−G, and Y = 1−B.','It describes color by the portions of white light absorbed by cyan, magenta, and yellow filters or inks.',['<strong>Step 1:</strong> Start with normalized RGB values.','<strong>Step 2:</strong> Compute C=1−R, M=1−G, and Y=1−B.','<strong>Step 3:</strong> Interpret the result as subtractive color components.'],'Maps naturally to cyan, magenta, and yellow colorants.','Subtractive mixing depends on the colorants and the surface they are applied to.',()=>modules.colors?.setPreset({view:'cmy'}),'Colored filters removing parts of white light','Open the color mixer and compare additive RGB with CMY absorption.'),
    lesson('Color Models · Comparison Table','colors','RGB, YIQ, HSV, and CMY describe color with different coordinates and processes.','Compare the models to choose the one that best fits displays, signal components, color picking, or printing.',['<strong>Step 1:</strong> Identify each model’s components.','<strong>Step 2:</strong> Decide whether it describes emitted light, luminance/chrominance, appearance, or absorbed light.','<strong>Step 3:</strong> Match the model to its common use.'],'Each model makes a different part of color easier to work with.','Coordinates that are intuitive in one task may be awkward in another.',()=>modules.colors?.setPreset({view:'both3d',lab:'rgb',r:210,g:120,b:90}),'A color swatch with four different coordinate labels','Open the color lab to convert the same sample between models.'),
    lesson('Key-frame Animation','animation','Key-frame animation stores selected poses or values at chosen times. The in-between frames are generated by interpolation.','A few meaningful poses can define motion over time without manually specifying every frame.',['<strong>Step 1:</strong> Set an object pose at a key time.','<strong>Step 2:</strong> Set another pose later in the timeline.','<strong>Step 3:</strong> Interpolate between key poses and play the result.'],'Communicates motion with a small set of important poses.','Motion between keys depends on interpolation and key placement.',()=>modules.animation?.reset?.(),'A flipbook with only its important poses drawn','Set or drag keyframes on the timeline, then play the motion.'),
    lesson('Key-frame Animation · Comparison Table','animation','A key-frame stores a chosen pose; an in-between frame is generated between key poses. Both are needed to form a complete animated sequence.','Seeing the two frame roles side by side clarifies what the animator controls and what interpolation supplies.',['<strong>Step 1:</strong> Set the key poses and their times.','<strong>Step 2:</strong> Choose how values interpolate between those poses.','<strong>Step 3:</strong> Play the generated frames and adjust the keys if motion feels wrong.'],'Key-frames give direct artistic control while interpolation fills the sequence.','Sparse or poorly timed keys can produce unintended movement.',()=>modules.animation?.reset?.(),'A flipbook with marked key poses and the pages between them','Open the animation lab and move or add a key on the timeline.')
  ];

  function renderTex(el, tex, displayMode = true) {
    if (!el || typeof katex === 'undefined') return;
    try {
      katex.render(tex, el, { displayMode, throwOnError: false });
    } catch (e) {
      el.textContent = tex;
    }
  }

  function renderInlineMath(root) {
    if (!root || typeof katex === 'undefined') return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    const nodes = [];
    let node;
    while ((node = walker.nextNode())) {
      if (node.parentElement && ['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE'].includes(node.parentElement.tagName)) continue;
      if (node.nodeValue && node.nodeValue.includes('$')) nodes.push(node);
    }
    nodes.forEach((textNode) => {
      const str = textNode.nodeValue;
      const regex = /\$\$([^$]+)\$\$|\$([^$\n]+)\$/g;
      if (!regex.test(str)) return;
      regex.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let lastIdx = 0;
      let match;
      while ((match = regex.exec(str)) !== null) {
        if (match.index > lastIdx) {
          frag.appendChild(document.createTextNode(str.slice(lastIdx, match.index)));
        }
        const span = document.createElement('span');
        const isBlock = Boolean(match[1]);
        const tex = (match[1] || match[2]).trim();
        try {
          katex.render(tex, span, { displayMode: isBlock, throwOnError: false });
        } catch (e) {
          span.textContent = match[0];
        }
        frag.appendChild(span);
        lastIdx = regex.lastIndex;
      }
      if (lastIdx < str.length) {
        frag.appendChild(document.createTextNode(str.slice(lastIdx)));
      }
      textNode.parentNode.replaceChild(frag, textNode);
    });
  }

  function updateTeacherBanner(slideIdx) {
    const slide = SLIDES[slideIdx];
    if (!slide) return;
    const badge = document.getElementById('teacher-slide-badge');
    const heading = document.getElementById('teacher-slide-heading');
    const analogy = document.getElementById('teacher-analogy');
    const summary = document.getElementById('teacher-summary');
    const why = document.getElementById('teacher-why');
    const stepsEl = document.getElementById('teacher-steps');
    const tryEl = document.getElementById('teacher-try');
    const advantageEl = document.getElementById('teacher-advantage');
    const disadvantageEl = document.getElementById('teacher-disadvantage');
    const tradeoffs = document.getElementById('teacher-tradeoffs');
    const projectionTree = document.getElementById('projection-taxonomy');
    const projectionCompareCards = document.getElementById('projection-compare-cards');
    const isProjectionComparison = slide.title === 'Parallel vs. Perspective Projection';
    const comparisonPanelByTitle = {
      'Projection Types · Comparison Table': 'projection-types-summary',
      'Illumination Terms · Comparison Table': 'illumination-summary',
      'Color Models · Comparison Table': 'color-models-summary',
      'Key-frame Animation · Comparison Table': 'animation-summary'
    };
    const activeComparisonPanel = comparisonPanelByTitle[slide.title] || '';
    const isTopicComparison = Boolean(activeComparisonPanel);

    if (badge) badge.textContent = `LESSON ${slideIdx + 1} / ${SLIDES.length}`;
    if (heading) heading.textContent = slide.title;
    if (analogy) analogy.textContent = slide.analogy;
    if (summary) summary.textContent = slide.summary;
    if (why) why.textContent = slide.why || 'This idea helps us choose the right way to create, shade, or display a scene.';
    if (stepsEl) {
      stepsEl.innerHTML = slide.steps.map((s) => `<li>${s}</li>`).join('');
    }
    if (tryEl) tryEl.innerHTML = slide.tryText;
    if (advantageEl) advantageEl.textContent = slide.advantage || '';
    if (disadvantageEl) disadvantageEl.textContent = slide.disadvantage || '';
    tradeoffs?.classList.toggle('hidden', isProjectionComparison || isTopicComparison);
    projectionTree?.classList.toggle('hidden', !(slide.module === 'projections' && slideIdx === 0));
    projectionCompareCards?.classList.toggle('hidden', !isProjectionComparison);
    document.querySelectorAll('.topic-comparison-slide').forEach((panel) => {
      panel.classList.toggle('hidden', panel.id !== activeComparisonPanel);
    });
  }

  function switchModule(modName) {
    if (!modules[modName]) return;
    activeModule = modName;
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.module === modName);
    });
    document.querySelectorAll('.module').forEach((sec) => {
      const isActive = sec.id === `module-${modName}`;
      sec.classList.toggle('active', isActive);
      sec.classList.toggle('visible', isActive);
    });
    requestAnimationFrame(() => {
      modules[modName].onActivate?.();
      modules[modName].resize?.();
    });
  }

  function goToSlide(idx) {
    if (document.body.classList.contains('lab-open')) toggleLab(false);
    currentSlideIdx = (idx + SLIDES.length) % SLIDES.length;
    document.getElementById('deckViewport')?.scrollTo({ top: 0, behavior: 'smooth' });
    const slide = SLIDES[currentSlideIdx];
    switchModule(slide.module);
    requestAnimationFrame(() => document.querySelector('.slide.active')?.scrollTo({ top: 0, behavior: 'smooth' }));
    updateTeacherBanner(currentSlideIdx);
    requestAnimationFrame(() => {
      slide.apply?.();
      modules[slide.module]?.resize?.();
    });
    updatePresenterUI();
  }

  function updatePresenterUI() {
    const slide = SLIDES[currentSlideIdx];
    const counter = document.getElementById('slide-counter');
    const title = document.getElementById('slide-title');
    if (counter) counter.textContent = `${currentSlideIdx + 1} / ${SLIDES.length}`;
    if (title) title.textContent = slide.title;
    document.querySelectorAll('.slide-dot').forEach((dot, i) => {
      dot.classList.toggle('active', i === currentSlideIdx);
    });
  }

  function toggleHideUI(force) {
    const next = typeof force === 'boolean' ? force : !document.body.classList.contains('ui-hidden');
    document.body.classList.toggle('ui-hidden', next);
    document.getElementById('btn-show-ui')?.classList.toggle('hidden', !next);
    const lbl = document.getElementById('hide-ui-label');
    if (lbl) lbl.textContent = next ? 'Show UI' : 'Hide UI';
    requestAnimationFrame(() => {
      modules[activeModule]?.resize?.();
    });
  }

  function toggleTeacherGuide(force) {
    const banner = document.getElementById('teacher-banner');
    const btn = document.getElementById('btn-teacher');
    if (!banner) return;
    const shouldShow = typeof force === 'boolean' ? force : banner.classList.contains('hidden');
    banner.classList.toggle('hidden', !shouldShow);
    btn?.classList.toggle('active-toggle', shouldShow);
    requestAnimationFrame(() => {
      modules[activeModule]?.resize?.();
    });
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  function setupTooltips() {
    const tipEl = document.getElementById('tooltip');
    if (!tipEl) return;
    let activeTarget = null;

    document.addEventListener('pointerover', (e) => {
      const target = e.target.closest('[data-tip]');
      if (!target) return;
      activeTarget = target;
      tipEl.textContent = target.dataset.tip;
      tipEl.classList.remove('hidden');
      positionTip(e);
    });

    document.addEventListener('pointermove', (e) => {
      if (!activeTarget || tipEl.classList.contains('hidden')) return;
      positionTip(e);
    });

    document.addEventListener('pointerout', (e) => {
      if (activeTarget && !activeTarget.contains(e.relatedTarget)) {
        activeTarget = null;
        tipEl.classList.add('hidden');
      }
    });

    function positionTip(e) {
      const pad = 14;
      const rect = tipEl.getBoundingClientRect();
      let x = e.clientX + pad;
      let y = e.clientY + pad;
      if (x + rect.width > window.innerWidth - 10) x = e.clientX - rect.width - pad;
      if (y + rect.height > window.innerHeight - 10) y = e.clientY - rect.height - pad;
      tipEl.style.left = `${Math.max(8, x)}px`;
      tipEl.style.top = `${Math.max(8, y)}px`;
    }
  }

  function initPresenterDots() {
    const dotsWrap = document.getElementById('slide-dots');
    if (!dotsWrap) return;
    dotsWrap.innerHTML = '';
    SLIDES.forEach((s, i) => {
      const dot = document.createElement('button');
      dot.className = 'slide-dot' + (i === 0 ? ' active' : '');
      dot.title = `${i + 1}. ${s.title}`;
      dot.setAttribute('aria-label', s.title);
      dot.addEventListener('click', () => goToSlide(i));
      dotsWrap.appendChild(dot);
    });
  }

  function bindGlobalEvents() {
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mod = btn.dataset.module;
        const firstSlide = SLIDES.findIndex((s) => s.module === mod);
        if (firstSlide >= 0) {
          goToSlide(firstSlide);
        } else switchModule(mod);
      });
    });

    document.getElementById('btn-teacher')?.addEventListener('click', () => toggleTeacherGuide());
    document.getElementById('btn-teacher-collapse')?.addEventListener('click', (e) => {
      const banner = document.getElementById('teacher-banner');
      if (!banner) return;
      const isCompact = banner.classList.toggle('compact');
      e.target.textContent = isCompact ? 'Expand' : 'Compact';
      requestAnimationFrame(() => modules[activeModule]?.resize?.());
    });
    document.getElementById('btn-super-expand')?.addEventListener('click', () => toggleSuperExpand());
    document.getElementById('btn-lab-expand')?.addEventListener('click', () => toggleLabExpanded());

    document.getElementById('btn-hide-ui')?.addEventListener('click', () => toggleHideUI());
    document.getElementById('btn-show-ui')?.addEventListener('click', () => toggleHideUI(false));
    document.getElementById('btn-fullscreen')?.addEventListener('click', toggleFullscreen);
    document.getElementById('btn-open-lab')?.addEventListener('click', () => toggleLab(true));
    document.getElementById('btn-back-lesson')?.addEventListener('click', () => toggleLab(false));
    document.getElementById('btn-scroll-up')?.addEventListener('click', () => scrollLecture(-1));
    document.getElementById('btn-scroll-down')?.addEventListener('click', () => scrollLecture(1));
    document.getElementById('deckViewport')?.addEventListener('scroll', updateScrollControls, { passive: true });
    document.getElementById('teacher-banner')?.addEventListener('scroll', updateScrollControls, { passive: true });
    document.querySelectorAll('.slide').forEach((slide) => slide.addEventListener('scroll', updateScrollControls, { passive: true }));

    const modal = document.getElementById('notes-modal');
    document.getElementById('btn-notes')?.addEventListener('click', () => modal?.classList.remove('hidden'));
    document.getElementById('btn-close-notes')?.addEventListener('click', () => modal?.classList.add('hidden'));
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });

    document.getElementById('slide-prev')?.addEventListener('click', () => goToSlide(currentSlideIdx - 1));
    document.getElementById('slide-next')?.addEventListener('click', () => goToSlide(currentSlideIdx + 1));

    window.addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      const viewport = document.querySelector('.deck-viewport');
      if (e.key === 'PageDown') {
        e.preventDefault();
        scrollLecture(1);
      } else if (e.key === 'PageUp') {
        e.preventDefault();
        scrollLecture(-1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        viewport?.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (e.key === 'End') {
        e.preventDefault();
        viewport?.scrollTo({ top: viewport.scrollHeight, behavior: 'smooth' });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToSlide(currentSlideIdx + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToSlide(currentSlideIdx - 1);
      } else if (e.key === 't' || e.key === 'T') {
        toggleTeacherGuide();
      } else if (e.key === 'h' || e.key === 'H') {
        toggleHideUI();
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      } else if (e.key === 'n' || e.key === 'N') {
        modal?.classList.toggle('hidden');
      } else if (e.key === 'Escape') {
        modal?.classList.add('hidden');
        if (document.body.classList.contains('ui-hidden')) toggleHideUI(false);
      } else if (e.key === '1') goToSlide(SLIDES.findIndex((s) => s.module === 'projections'));
      else if (e.key === '2') goToSlide(SLIDES.findIndex((s) => s.module === 'illumination'));
      else if (e.key === '3') goToSlide(SLIDES.findIndex((s) => s.module === 'colors'));
      else if (e.key === '4') goToSlide(SLIDES.findIndex((s) => s.module === 'animation'));
    });

    window.addEventListener('resize', () => {
      fitDeckStage();
      modules[activeModule]?.resize?.();
      requestAnimationFrame(updateScrollControls);
    });
    window.visualViewport?.addEventListener('resize', () => { fitDeckStage(); modules[activeModule]?.resize?.(); });
  }

  window.CGApp = {
    registerModule(name, api) {
      modules[name] = api;
    },
    switchModule,
    renderTex,
    renderInlineMath,
    getActiveModule: () => activeModule
  };

  document.addEventListener('DOMContentLoaded', () => {
    fitDeckStage();
    renderInlineMath(document.body);
    setupTooltips();
    initPresenterDots();
    bindGlobalEvents();

    Object.values(modules).forEach((m) => m.init?.());
    updateTeacherBanner(currentSlideIdx);
    updatePresenterUI();
    requestAnimationFrame(updateScrollControls);
    modules[activeModule]?.onActivate?.();
    modules[activeModule]?.resize?.();
  });
})();
