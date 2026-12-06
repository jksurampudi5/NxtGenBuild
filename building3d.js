// NxtGen Build — 3D Architectural Dollhouse & 2D Fallback Engine
// Note: Uses sample apartment geometry organized by the 12 inspection zones until a dimensioned client CAD/BIM plan is supplied.
(() => {
  const container = document.getElementById('building3d');
  const fallback2d = document.getElementById('fallback2d');
  if (!container) return;

  // Architectural room definitions (x, z center; w, d size in meters-scale units)
  const ROOMS = [
    { sec: 'sec-2',  short: '2. Living Room',       x: -5.2, z: -3.6, w: 9.2, d: 6.0, type: 'living' },
    { sec: 'sec-6',  short: '6. Kitchen',           x:  2.4, z: -3.6, w: 5.8, d: 6.0, type: 'kitchen' },
    { sec: 'sec-10', short: '10. Utility',          x:  7.0, z: -3.6, w: 3.2, d: 6.0, type: 'utility' },
    { sec: 'sec-9',  short: '9. Balcony',           x: 10.2, z: -1.1, w: 3.0, d: 11.0, type: 'balcony' },
    { sec: 'sec-1',  short: '1. Entrance',          x: -8.2, z:  1.1, w: 3.2, d: 3.2, type: 'entrance' },
    { sec: 'sec-7',  short: '7. Master Toilet',     x: -4.7, z:  1.1, w: 3.6, d: 3.2, type: 'toilet' },
    { sec: 'sec-8',  short: '8. Common Toilet',     x: -0.9, z:  1.1, w: 3.8, d: 3.2, type: 'toilet' },
    { sec: 'sec-11', short: '11. Electrical / MEP', x:  4.9, z:  1.1, w: 7.4, d: 3.2, type: 'mep' },
    { sec: 'sec-3',  short: '3. Master Bedroom',    x: -6.2, z:  5.0, w: 7.2, d: 4.4, type: 'bedroom' },
    { sec: 'sec-4',  short: '4. Children Bedroom',  x:  0.5, z:  5.0, w: 6.0, d: 4.4, type: 'bedroom' },
    { sec: 'sec-5',  short: '5. Guest Bedroom',     x:  6.1, z:  5.0, w: 5.0, d: 4.4, type: 'bedroom' },
    { sec: 'sec-12', short: '12. Final Cleaning',   x: 10.2, z:  5.8, w: 3.0, d: 2.8, type: 'final' }
  ];

  const STATUS_COLORS = {
    'not-started': { floor: 0xf8fafc, edge: 0x64748b },
    'in-progress': { floor: 0xdbeafe, edge: 0x2563eb },
    'completed':   { floor: 0xdcfce7, edge: 0x16a34a },
    'editing':     { floor: 0xfef3c7, edge: 0xd97706 }
  };

  let viewMode = 'dollhouse'; // 'dollhouse' | 'orbit' | 'room' | '2d'
  let selectedSecId = null;
  let recommendedSecId = 'sec-1';
  let roomStatuses = {};

  // Build 2D fallback SVG dynamically so it stays synced with ROOMS
  function build2DFallback() {
    if (!fallback2d) return;
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '-11.5 -7.5 24 15.5');
    svg.setAttribute('class', 'fallback-svg');

    ROOMS.forEach(r => {
      const g = document.createElementNS(svgNS, 'g');
      g.setAttribute('class', 'room-2d-zone');
      g.dataset.sec = r.sec;

      const rect = document.createElementNS(svgNS, 'rect');
      rect.setAttribute('x', r.x - r.w / 2 + 0.12);
      rect.setAttribute('y', r.z - r.d / 2 + 0.12);
      rect.setAttribute('width', r.w - 0.24);
      rect.setAttribute('height', r.d - 0.24);
      rect.setAttribute('rx', '0.25');
      g.appendChild(rect);

      const text = document.createElementNS(svgNS, 'text');
      text.setAttribute('x', r.x);
      text.setAttribute('y', r.z - 0.2);
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('class', 'room-2d-label');
      text.textContent = r.short;
      g.appendChild(text);

      const stat = document.createElementNS(svgNS, 'text');
      stat.setAttribute('x', r.x);
      stat.setAttribute('y', r.z + 0.55);
      stat.setAttribute('text-anchor', 'middle');
      stat.setAttribute('class', 'room-2d-stat');
      stat.setAttribute('id', `stat2d-${r.sec}`);
      stat.textContent = '0/0';
      g.appendChild(stat);

      g.addEventListener('click', () => {
        selectRoom(r.sec);
      });
      svg.appendChild(g);
    });
    fallback2d.innerHTML = '';
    fallback2d.appendChild(svg);
  }

  build2DFallback();

  // Check WebGL availability
  let webglAvailable = false;
  try {
    const testCanvas = document.createElement('canvas');
    webglAvailable = !!(typeof THREE !== 'undefined' && (testCanvas.getContext('webgl') || testCanvas.getContext('experimental-webgl')));
  } catch (e) {
    webglAvailable = false;
  }

  if (!webglAvailable) {
    container.classList.add('hidden');
    fallback2d?.classList.remove('hidden');
    window.Building3D = {
      setRoomStatus: updateRoomVisual,
      setRecommended: secId => { recommendedSecId = secId; },
      setViewMode: () => {},
      selectRoom
    };
    return;
  }

  // Three.js Scene Setup
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf1f5f9);

  const camera = new THREE.PerspectiveCamera(40, Math.max(container.clientWidth, 300) / Math.max(container.clientHeight, 300), 0.1, 200);
  const DEFAULT_CAM = new THREE.Vector3(15.5, 19.5, 19.5);
  const DEFAULT_TARGET = new THREE.Vector3(0.8, 0, 0.5);
  camera.position.copy(DEFAULT_CAM);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.target.copy(DEFAULT_TARGET);
  controls.maxPolarAngle = Math.PI / 2.15;
  controls.minPolarAngle = 0.2;
  controls.minDistance = 8;
  controls.maxDistance = 42;
  controls.enablePan = true;

  // Architectural Studio Lighting
  const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.85);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffffff, 0.68);
  sun.position.set(16, 26, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 1024;
  sun.shadow.mapSize.height = 1024;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 70;
  sun.shadow.camera.left = -18;
  sun.shadow.camera.right = 18;
  sun.shadow.camera.top = 18;
  sun.shadow.camera.bottom = -18;
  scene.add(sun);

  // Subtle architectural base grid & concrete plinth
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(23.8, 0.45, 15.6),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.9 })
  );
  plinth.position.set(0.8, -0.24, 0.4);
  plinth.receiveShadow = true;
  scene.add(plinth);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4 });
  const furnMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.7 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.65 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.32, roughness: 0.1 });

  function addWall(x, z, w, d, h = 2.1, mat = wallMat) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const edges = new THREE.EdgesGeometry(geo);
    mesh.add(new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.55 })));
    scene.add(mesh);
    return mesh;
  }

  function addFurniture(room) {
    const g = new THREE.Group();
    const { x, z, type } = room;
    if (type === 'living') {
      // L-sofa + coffee table
      const sofa = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.65, 1.3), furnMat);
      sofa.position.set(x - 1.5, 0.35, z - 1.4);
      sofa.castShadow = true;
      const table = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.38, 1.0), woodMat);
      table.position.set(x - 1.5, 0.22, z + 0.2);
      g.add(sofa, table);
    } else if (type === 'bedroom') {
      // Queen bed + headboard + side tables
      const bed = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.48, 3.0), furnMat);
      bed.position.set(x, 0.26, z + 0.2);
      bed.castShadow = true;
      const head = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.9, 0.18), woodMat);
      head.position.set(x, 0.45, z - 1.3);
      g.add(bed, head);
    } else if (type === 'kitchen') {
      // L-shaped kitchen counter
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.85, 0.9), woodMat);
      c1.position.set(x, 0.44, z - 2.1);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.85, 3.2), woodMat);
      c2.position.set(x + 1.8, 0.44, z - 0.6);
      g.add(c1, c2);
    } else if (type === 'toilet') {
      // Vanity + WC block
      const vanity = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.75, 0.65), woodMat);
      vanity.position.set(x - 0.5, 0.38, z - 0.9);
      const wc = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.75), wallMat);
      wc.position.set(x + 0.9, 0.25, z - 0.8);
      g.add(vanity, wc);
    } else if (type === 'entrance') {
      // Main Door frame highlight
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.95, 1.3), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.5 }));
      door.position.set(x - 1.5, 0.98, z);
      g.add(door);
    }
    scene.add(g);
  }

  // Build interactive room floors, architectural partition walls, doorways & balcony glass
  const roomMeshes = [];
  const labelOverlay = document.createElement('div');
  labelOverlay.className = 'labels-overlay';
  container.appendChild(labelOverlay);

  ROOMS.forEach(r => {
    // Clickable floor slab for each room
    const floorGeo = new THREE.BoxGeometry(r.w - 0.16, 0.12, r.d - 0.16);
    const floorMat = new THREE.MeshStandardMaterial({ color: STATUS_COLORS['not-started'].floor, roughness: 0.75 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(r.x, 0.06, r.z);
    floor.receiveShadow = true;
    floor.userData = { room: r };

    // Crisp room boundary outline
    const edgeGeo = new THREE.EdgesGeometry(floorGeo);
    const edgeLine = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: STATUS_COLORS['not-started'].edge }));
    floor.add(edgeLine);
    floor.userData.edgeLine = edgeLine;

    // Partition walls (cutaway architectural height with doorway gaps)
    const wallH = r.type === 'balcony' ? 1.05 : 1.95;
    const wMat = r.type === 'balcony' ? glassMat : wallMat;
    const t = 0.14;

    // Top / bottom / left / right partition walls with doorway openings
    addWall(r.x, r.z - r.d / 2, r.w * 0.65, t, wallH, wMat); // North wall with gap
    addWall(r.x - r.w / 2, r.z, t, r.d * 0.72, wallH, wMat); // West wall with gap
    if (r.type === 'balcony' || r.type === 'final') {
      addWall(r.x + r.w / 2, r.z, t, r.d, wallH, r.type === 'balcony' ? glassMat : wallMat);
    }
    if (r.sec === 'sec-3' || r.sec === 'sec-4' || r.sec === 'sec-5' || r.sec === 'sec-12') {
      // South exterior wall with window trim
      addWall(r.x, r.z + r.d / 2, r.w, t, wallH, wallMat);
      addWall(r.x, r.z + r.d / 2, r.w * 0.45, t + 0.06, 0.9, glassMat);
    }

    addFurniture(r);

    // Floating compact room label
    const lbl = document.createElement('button');
    lbl.type = 'button';
    lbl.className = 'room-3d-label';
    lbl.innerHTML = `<span class="lbl-name">${r.short}</span><small id="stat-${r.sec}">0/0</small>`;
    lbl.addEventListener('click', e => {
      e.stopPropagation();
      selectRoom(r.sec);
    });
    labelOverlay.appendChild(lbl);
    floor.userData.labelEl = lbl;

    scene.add(floor);
    roomMeshes.push(floor);
  });

  // Outer perimeter base wall framing
  addWall(0.8, -6.7, 23.2, 0.22, 2.05, trimMat);

  // Smooth Camera Animation State
  let camAnim = null;
  function animateCameraTo(targetPos, lookAtPos, duration = 600) {
    camAnim = {
      startPos: camera.position.clone(),
      endPos: targetPos.clone(),
      startTarget: controls.target.clone(),
      endTarget: lookAtPos.clone(),
      startTime: performance.now(),
      duration
    };
  }

  function setViewMode(mode) {
    viewMode = mode;
    document.querySelectorAll('.view-mode-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });

    if (mode === '2d') {
      container.classList.add('hidden');
      fallback2d?.classList.remove('hidden');
      return;
    }

    container.classList.remove('hidden');
    fallback2d?.classList.add('hidden');

    if (mode === 'dollhouse') {
      selectedSecId = null;
      document.getElementById('roomInfoCard')?.classList.add('hidden');
      animateCameraTo(DEFAULT_CAM, DEFAULT_TARGET);
    } else if (mode === 'orbit') {
      controls.enabled = true;
    }
  }

  function selectRoom(secId) {
    const mesh = roomMeshes.find(m => m.userData.room.sec === secId);
    if (!mesh) return;
    selectedSecId = secId;
    const r = mesh.userData.room;

    if (viewMode !== '2d') {
      setViewMode('room');
      const targetLook = new THREE.Vector3(r.x, 0.4, r.z);
      const targetCam = new THREE.Vector3(r.x + 4.5, 9.5, r.z + 7.5);
      animateCameraTo(targetCam, targetLook, 550);
    }

    updateAllVisuals();
    if (window.onRoomSelected) {
      window.onRoomSelected(secId);
    }
  }

  function updateRoomVisual(secId, status) {
    roomStatuses[secId] = status;
    updateAllVisuals();
  }

  function updateAllVisuals() {
    roomMeshes.forEach(mesh => {
      const sec = mesh.userData.room.sec;
      const st = roomStatuses[sec] || 'not-started';
      const palette = STATUS_COLORS[st] || STATUS_COLORS['not-started'];

      mesh.material.color.setHex(palette.floor);
      mesh.userData.edgeLine.material.color.setHex(palette.edge);

      const isSelected = sec === selectedSecId;
      const isRec = sec === recommendedSecId && st !== 'completed';
      mesh.material.emissive.setHex(isSelected ? 0x1d4ed8 : (isRec ? 0x0ea5e9 : 0x000000));
      mesh.material.emissiveIntensity = isSelected ? 0.18 : (isRec ? 0.08 : 0);

      const lbl = mesh.userData.labelEl;
      if (lbl) {
        lbl.classList.toggle('is-completed', st === 'completed');
        lbl.classList.toggle('is-progress', st === 'in-progress');
        lbl.classList.toggle('is-editing', st === 'editing');
        lbl.classList.toggle('is-recommended', isRec);
        lbl.classList.toggle('is-selected', isSelected);
      }
    });

    // Sync 2D fallback classes too
    document.querySelectorAll('.room-2d-zone').forEach(el => {
      const sec = el.dataset.sec;
      const st = roomStatuses[sec] || 'not-started';
      el.classList.remove('not-started', 'in-progress', 'completed', 'editing', 'recommended', 'selected');
      el.classList.add(st);
      if (sec === recommendedSecId && st !== 'completed') el.classList.add('recommended');
      if (sec === selectedSecId) el.classList.add('selected');
    });
  }

  // Raycasting for hover & click
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  let hoveredMesh = null;

  renderer.domElement.addEventListener('pointermove', e => {
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(roomMeshes);

    if (hoveredMesh && (!hits.length || hits[0].object !== hoveredMesh)) {
      hoveredMesh = null;
      renderer.domElement.style.cursor = 'grab';
      updateAllVisuals();
    }
    if (hits.length) {
      hoveredMesh = hits[0].object;
      renderer.domElement.style.cursor = 'pointer';
      if (hoveredMesh.userData.room.sec !== selectedSecId) {
        hoveredMesh.material.emissive.setHex(0x3b82f6);
        hoveredMesh.material.emissiveIntensity = 0.14;
      }
    }
  });

  let downPos = { x: 0, y: 0 };
  renderer.domElement.addEventListener('pointerdown', e => {
    downPos = { x: e.clientX, y: e.clientY };
    camAnim = null; // user took manual control
  });

  renderer.domElement.addEventListener('pointerup', e => {
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    if (dist > 6) return;
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(roomMeshes);
    if (hits.length) {
      selectRoom(hits[0].object.userData.room.sec);
    }
  });

  // Toolbar Zoom & View Mode buttons
  document.getElementById('zoomInBtn')?.addEventListener('click', () => {
    camera.position.lerp(controls.target, 0.18);
  });
  document.getElementById('zoomOutBtn')?.addEventListener('click', () => {
    const offset = camera.position.clone().sub(controls.target).multiplyScalar(1.22);
    if (offset.length() <= 40) camera.position.copy(controls.target).add(offset);
  });
  document.getElementById('zoomResetBtn')?.addEventListener('click', () => {
    setViewMode('dollhouse');
  });

  document.querySelectorAll('.view-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => setViewMode(btn.dataset.mode));
  });

  window.addEventListener('resize', () => {
    if (!container.clientWidth || !container.clientHeight) return;
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
  });

  function animate(now) {
    requestAnimationFrame(animate);
    if (camAnim) {
      const t = Math.min(1, (now - camAnim.startTime) / camAnim.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
      controls.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
      if (t >= 1) camAnim = null;
    }
    controls.update();
    renderer.render(scene, camera);

    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w && h) {
      roomMeshes.forEach(mesh => {
        const r = mesh.userData.room;
        const pos = new THREE.Vector3(r.x, 1.55, r.z);
        pos.project(camera);
        const x = (pos.x * 0.5 + 0.5) * w;
        const y = (-pos.y * 0.5 + 0.5) * h;
        const lbl = mesh.userData.labelEl;
        lbl.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
        lbl.style.display = pos.z < 1 ? 'flex' : 'none';
      });
    }
  }
  requestAnimationFrame(animate);

  window.Building3D = {
    setRoomStatus: updateRoomVisual,
    setRecommended: secId => { recommendedSecId = secId; updateAllVisuals(); },
    setViewMode,
    selectRoom
  };
})();
