// NxtGen Build — 3D Architectural Dollhouse & 2D Fallback Engine
// Note: Uses sample apartment geometry organized by the 12 inspection zones until a dimensioned client CAD/BIM plan is supplied.
(() => {
  const container = document.getElementById('building3d');
  const fallback2d = document.getElementById('fallback2d');
  if (!container) return;

  // Architectural room definitions with distinct realistic floor tones
  const ROOMS = [
    { sec: 'sec-2',  short: '2. Living Room',       x: -5.2, z: -3.6, w: 9.2, d: 6.0, type: 'living',   baseHex: 0xe8d5b7 },
    { sec: 'sec-6',  short: '6. Kitchen',           x:  2.4, z: -3.6, w: 5.8, d: 6.0, type: 'kitchen',  baseHex: 0xdbe4ee },
    { sec: 'sec-10', short: '10. Utility',          x:  7.0, z: -3.6, w: 3.2, d: 6.0, type: 'utility',  baseHex: 0xd9e2ec },
    { sec: 'sec-9',  short: '9. Balcony',           x: 10.2, z: -1.1, w: 3.0, d: 11.0, type: 'balcony', baseHex: 0xd8bfa6 },
    { sec: 'sec-1',  short: '1. Entrance',          x: -8.2, z:  1.1, w: 3.2, d: 3.2, type: 'entrance', baseHex: 0xe2d9c8 },
    { sec: 'sec-7',  short: '7. Master Toilet',     x: -4.7, z:  1.1, w: 3.6, d: 3.2, type: 'toilet',   baseHex: 0xcce3e8 },
    { sec: 'sec-8',  short: '8. Common Toilet',     x: -0.9, z:  1.1, w: 3.8, d: 3.2, type: 'toilet',   baseHex: 0xcce3e8 },
    { sec: 'sec-11', short: '11. Electrical / MEP', x:  4.9, z:  1.1, w: 7.4, d: 3.2, type: 'mep',      baseHex: 0xd3dce6 },
    { sec: 'sec-3',  short: '3. Master Bedroom',    x: -6.2, z:  5.0, w: 7.2, d: 4.4, type: 'bedroom',  baseHex: 0xe3d2be },
    { sec: 'sec-4',  short: '4. Children Bedroom',  x:  0.5, z:  5.0, w: 6.0, d: 4.4, type: 'bedroom',  baseHex: 0xdfd4c6 },
    { sec: 'sec-5',  short: '5. Guest Bedroom',     x:  6.1, z:  5.0, w: 5.0, d: 4.4, type: 'bedroom',  baseHex: 0xe2d6c4 },
    { sec: 'sec-12', short: '12. Final Cleaning',   x: 10.2, z:  5.8, w: 3.0, d: 2.8, type: 'final',    baseHex: 0xdce4ed }
  ];

  const STATUS_OVERRIDES = {
    'in-progress': { floor: 0x93c5fd, edge: 0x1d4ed8 },
    'completed':   { floor: 0x86efac, edge: 0x15803d },
    'editing':     { floor: 0xfde047, edge: 0xb45309 }
  };

  let viewMode = '3d'; // '3d' (locked static) | '2d'
  let selectedSecId = null;
  let recommendedSecId = 'sec-1';
  let roomStatuses = {};
  let unlockedMap = {};
  let hoveredSecId = null;

  // Build 2D fallback SVG dynamically
  function build2DFallback() {
    if (!fallback2d) return;
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '-10.2 -6.8 22.1 14.3');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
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
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('class', 'room-2d-label');

      // Wrap long labels onto 2 lines so text always fits inside narrow rooms
      const parts = r.short.split(' ');
      if (r.short.length > 11 && parts.length >= 3) {
        const line1 = parts.slice(0, 2).join(' ');
        const line2 = parts.slice(2).join(' ');
        text.setAttribute('y', r.z - 0.35);
        const t1 = document.createElementNS(svgNS, 'tspan');
        t1.setAttribute('x', r.x);
        t1.textContent = line1;
        const t2 = document.createElementNS(svgNS, 'tspan');
        t2.setAttribute('x', r.x);
        t2.setAttribute('dy', '0.42');
        t2.textContent = line2;
        text.appendChild(t1);
        text.appendChild(t2);
      } else {
        text.setAttribute('y', r.z - 0.15);
        text.textContent = r.short;
      }
      g.appendChild(text);

      const stat = document.createElementNS(svgNS, 'text');
      stat.setAttribute('x', r.x);
      stat.setAttribute('y', r.short.length > 11 && parts.length >= 3 ? r.z + 0.55 : r.z + 0.4);
      stat.setAttribute('text-anchor', 'middle');
      stat.setAttribute('class', 'room-2d-stat');
      stat.setAttribute('id', `stat2d-${r.sec}`);
      stat.textContent = '0/0';
      g.appendChild(stat);

      g.addEventListener('click', () => selectRoom(r.sec));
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
      setUnlockedRooms: map => { unlockedMap = map || {}; },
      setViewMode: () => {},
      selectRoom
    };
    return;
  }

  // Three.js Scene Setup
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe9eef5);

  const camera = new THREE.PerspectiveCamera(36, Math.max(container.clientWidth, 300) / Math.max(container.clientHeight, 300), 0.1, 200);
  const DEFAULT_TARGET = new THREE.Vector3(0.8, 0, 0.4);
  const CAM_DIR = new THREE.Vector3(0, 1, 0.22).normalize();

  function getFitCameraPosition() {
    const aspect = Math.max(container.clientWidth, 300) / Math.max(container.clientHeight, 300);
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const distV = (16.4 / 2) / Math.tan(vFov / 2);
    const distH = (24.8 / 2) / Math.tan(hFov / 2);
    const dist = Math.max(distV, distH) * 1.03;
    return DEFAULT_TARGET.clone().addScaledVector(CAM_DIR, dist);
  }
  camera.position.copy(getFitCameraPosition());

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
  controls.minPolarAngle = 0.25;
  controls.minDistance = 10;
  controls.maxDistance = 42;
  controls.update();
  camera.lookAt(DEFAULT_TARGET);
  controls.enabled = false; // Locked by default in Dollhouse mode so building does NOT move!

  // Balanced Lighting so colors remain rich and never washed out
  const hemi = new THREE.HemisphereLight(0xffffff, 0x94a3b8, 0.65);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfffbeb, 0.72);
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

  // Hover spotlight that glows brightly over the hovered room
  const hoverLight = new THREE.PointLight(0x60a5fa, 0, 12, 1.5);
  hoverLight.position.set(0, 3.2, 0);
  scene.add(hoverLight);

  // Dark Architectural Plinth Base
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(24.0, 0.55, 15.8),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 })
  );
  plinth.position.set(0.8, -0.28, 0.4);
  plinth.receiveShadow = true;
  scene.add(plinth);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 });
  const sofaMat = new THREE.MeshStandardMaterial({ color: 0x334e68, roughness: 0.75 });
  const bedMat = new THREE.MeshStandardMaterial({ color: 0x5b7c99, roughness: 0.75 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x9c6b43, roughness: 0.6 });
  const counterMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, roughness: 0.1 });

  function addWall(x, z, w, d, h = 2.0, mat = wallMat) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const edges = new THREE.EdgesGeometry(geo);
    mesh.add(new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.65 })));
    scene.add(mesh);
    return mesh;
  }

  function addFurniture(room) {
    const g = new THREE.Group();
    const { x, z, type } = room;
    if (type === 'living') {
      const sofa = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.68, 1.35), sofaMat);
      sofa.position.set(x - 1.4, 0.36, z - 1.4);
      sofa.castShadow = true;
      const table = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.36, 1.0), woodMat);
      table.position.set(x - 1.4, 0.2, z + 0.25);
      table.castShadow = true;
      g.add(sofa, table);
    } else if (type === 'bedroom') {
      const bed = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.48, 3.0), bedMat);
      bed.position.set(x, 0.26, z + 0.2);
      bed.castShadow = true;
      const head = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.9, 0.2), woodMat);
      head.position.set(x, 0.46, z - 1.32);
      g.add(bed, head);
    } else if (type === 'kitchen') {
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.85, 0.9), counterMat);
      c1.position.set(x, 0.44, z - 2.1);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.85, 3.2), counterMat);
      c2.position.set(x + 1.8, 0.44, z - 0.6);
      g.add(c1, c2);
    } else if (type === 'toilet') {
      const vanity = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.75, 0.65), woodMat);
      vanity.position.set(x - 0.5, 0.38, z - 0.9);
      const wc = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.75), wallMat);
      wc.position.set(x + 0.9, 0.25, z - 0.8);
      g.add(vanity, wc);
    } else if (type === 'entrance') {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.95, 1.35), woodMat);
      door.position.set(x - 1.5, 0.98, z);
      g.add(door);
    }
    scene.add(g);
  }

  // Build clickable room floors, partition walls & labels
  const roomMeshes = [];
  const labelOverlay = document.createElement('div');
  labelOverlay.className = 'labels-overlay';
  container.appendChild(labelOverlay);

  ROOMS.forEach(r => {
    const floorGeo = new THREE.BoxGeometry(r.w - 0.16, 0.14, r.d - 0.16);
    const floorMat = new THREE.MeshStandardMaterial({ color: r.baseHex, roughness: 0.72 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(r.x, 0.07, r.z);
    floor.receiveShadow = true;
    floor.userData = { room: r };

    const edgeGeo = new THREE.EdgesGeometry(floorGeo);
    const edgeLine = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: 0x475569 }));
    floor.add(edgeLine);
    floor.userData.edgeLine = edgeLine;

    const wallH = r.type === 'balcony' ? 1.05 : 1.95;
    const wMat = r.type === 'balcony' ? glassMat : wallMat;
    const t = 0.14;

    addWall(r.x, r.z - r.d / 2, r.w * 0.65, t, wallH, wMat);
    addWall(r.x - r.w / 2, r.z, t, r.d * 0.72, wallH, wMat);
    if (r.type === 'balcony' || r.type === 'final') {
      addWall(r.x + r.w / 2, r.z, t, r.d, wallH, r.type === 'balcony' ? glassMat : wallMat);
    }
    if (r.sec === 'sec-3' || r.sec === 'sec-4' || r.sec === 'sec-5' || r.sec === 'sec-12') {
      addWall(r.x, r.z + r.d / 2, r.w, t, wallH, wallMat);
      addWall(r.x, r.z + r.d / 2, r.w * 0.45, t + 0.06, 0.9, glassMat);
    }

    addFurniture(r);

    const lbl = document.createElement('button');
    lbl.type = 'button';
    lbl.className = 'room-3d-label';
    lbl.innerHTML = `<span class="lbl-name">${r.short}</span><small id="stat-${r.sec}">0/0</small>`;
    lbl.addEventListener('pointerenter', () => setHoveredRoom(r.sec));
    lbl.addEventListener('pointerleave', () => setHoveredRoom(null));
    lbl.addEventListener('click', e => {
      e.stopPropagation();
      selectRoom(r.sec);
    });
    labelOverlay.appendChild(lbl);
    floor.userData.labelEl = lbl;

    scene.add(floor);
    roomMeshes.push(floor);
  });

  // Outer North perimeter structural wall
  addWall(0.8, -6.7, 23.2, 0.22, 2.05, trimMat);

  function setViewMode(mode) {
    viewMode = mode === '2d' ? '2d' : '3d';
    const sel = document.getElementById('viewModeSelect');
    if (sel && sel.value !== viewMode) sel.value = viewMode;

    if (viewMode === '2d') {
      container.classList.add('hidden');
      fallback2d?.classList.remove('hidden');
      return;
    }

    container.classList.remove('hidden');
    fallback2d?.classList.add('hidden');
    controls.enabled = false;
    camera.position.copy(getFitCameraPosition());
    controls.target.copy(DEFAULT_TARGET);
    camera.lookAt(DEFAULT_TARGET);
    renderer.domElement.style.cursor = 'default';
  }

  function selectRoom(secId) {
    const mesh = roomMeshes.find(m => m.userData.room.sec === secId);
    if (!mesh) return;
    selectedSecId = secId;
    updateAllVisuals();
    if (window.onRoomSelected) {
      window.onRoomSelected(secId);
    }
  }

  function updateRoomVisual(secId, status) {
    roomStatuses[secId] = status;
    updateAllVisuals();
  }

  function setHoveredRoom(secId) {
    if (secId && unlockedMap[secId] === false) {
      hoveredSecId = null;
      hoverLight.intensity = 0;
      renderer.domElement.style.cursor = 'not-allowed';
      updateAllVisuals();
      return;
    }
    hoveredSecId = secId;
    if (secId) {
      const mesh = roomMeshes.find(m => m.userData.room.sec === secId);
      if (mesh) {
        const r = mesh.userData.room;
        hoverLight.position.set(r.x, 3.0, r.z);
        hoverLight.intensity = 1.85;
      }
      renderer.domElement.style.cursor = 'pointer';
    } else {
      hoverLight.intensity = 0;
      renderer.domElement.style.cursor = 'default';
    }
    updateAllVisuals();
  }

  function updateAllVisuals() {
    roomMeshes.forEach(mesh => {
      const r = mesh.userData.room;
      const st = roomStatuses[r.sec] || 'not-started';
      const unlocked = unlockedMap[r.sec] !== false;
      const override = STATUS_OVERRIDES[st];

      mesh.material.color.setHex(override ? override.floor : r.baseHex);
      mesh.userData.edgeLine.material.color.setHex(override ? override.edge : 0x475569);

      const isHovered = r.sec === hoveredSecId && unlocked;
      const isSelected = r.sec === selectedSecId;
      const isRec = r.sec === recommendedSecId && st !== 'completed';
      if (isHovered) {
        mesh.material.emissive.setHex(0x38bdf8);
        mesh.material.emissiveIntensity = 0.42;
      } else if (isSelected) {
        mesh.material.emissive.setHex(0x2563eb);
        mesh.material.emissiveIntensity = 0.28;
      } else if (st === 'editing') {
        mesh.material.emissive.setHex(0xf59e0b);
        mesh.material.emissiveIntensity = 0.22;
      } else if (st === 'completed') {
        mesh.material.emissive.setHex(0x16a34a);
        mesh.material.emissiveIntensity = 0.14;
      } else if (st === 'in-progress' || isRec) {
        mesh.material.emissive.setHex(0x3b82f6);
        mesh.material.emissiveIntensity = 0.16;
      } else {
        mesh.material.emissive.setHex(0x000000);
        mesh.material.emissiveIntensity = 0;
      }

      const lbl = mesh.userData.labelEl;
      if (lbl) {
        lbl.classList.toggle('is-completed', st === 'completed');
        lbl.classList.toggle('is-progress', st === 'in-progress');
        lbl.classList.toggle('is-editing', st === 'editing');
        lbl.classList.toggle('is-recommended', isRec);
        lbl.classList.toggle('is-selected', isSelected);
        lbl.classList.toggle('is-hovered', isHovered);
        lbl.classList.toggle('is-locked', !unlocked);
      }
    });

    document.querySelectorAll('.room-2d-zone').forEach(el => {
      const sec = el.dataset.sec;
      const st = roomStatuses[sec] || 'not-started';
      const unlocked = unlockedMap[sec] !== false;
      el.classList.remove('not-started', 'in-progress', 'completed', 'editing', 'recommended', 'selected', 'locked');
      el.classList.add(st);
      if (!unlocked) el.classList.add('locked');
      if (sec === recommendedSecId && st !== 'completed') el.classList.add('recommended');
      if (sec === selectedSecId) el.classList.add('selected');
    });
  }

  // Raycasting for hover & click
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();

  renderer.domElement.addEventListener('pointermove', e => {
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(roomMeshes);

    const hitSec = hits.length ? hits[0].object.userData.room.sec : null;
    if (hitSec !== hoveredSecId) {
      setHoveredRoom(hitSec);
    }
  });
  renderer.domElement.addEventListener('pointerleave', () => setHoveredRoom(null));

  let downPos = { x: 0, y: 0 };
  renderer.domElement.addEventListener('pointerdown', e => {
    downPos = { x: e.clientX, y: e.clientY };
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

  // Zoom / Reset buttons work cleanly in both locked & orbit mode
  document.getElementById('zoomInBtn')?.addEventListener('click', () => {
    camera.position.lerp(controls.target, 0.18);
    camera.lookAt(controls.target);
  });
  document.getElementById('zoomOutBtn')?.addEventListener('click', () => {
    const offset = camera.position.clone().sub(controls.target).multiplyScalar(1.2);
    if (offset.length() <= 40) camera.position.copy(controls.target).add(offset);
    camera.lookAt(controls.target);
  });
  document.getElementById('zoomResetBtn')?.addEventListener('click', () => {
    selectedSecId = null;
    setViewMode('3d');
    updateAllVisuals();
  });

  document.getElementById('viewModeSelect')?.addEventListener('change', e => {
    setViewMode(e.target.value);
  });

  window.addEventListener('resize', () => {
    if (!container.clientWidth || !container.clientHeight) return;
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
    if (viewMode === '3d') {
      camera.position.copy(getFitCameraPosition());
      camera.lookAt(DEFAULT_TARGET);
    }
  });

  function animate() {
    requestAnimationFrame(animate);
    if (controls.enabled) controls.update();

    const w = container.clientWidth;
    const h = container.clientHeight;
    roomMeshes.forEach(mesh => {
      const r = mesh.userData.room;
      const isHovered = r.sec === hoveredSecId && unlockedMap[r.sec] !== false;
      const targetY = isHovered ? 0.48 : 0.07;
      mesh.position.y += (targetY - mesh.position.y) * 0.22;

      if (w && h) {
        const pos = new THREE.Vector3(r.x, mesh.position.y + 1.38, r.z);
        pos.project(camera);
        const x = (pos.x * 0.5 + 0.5) * w;
        const y = (-pos.y * 0.5 + 0.5) * h;
        const lbl = mesh.userData.labelEl;
        const scale = isHovered ? ' scale(1.09)' : '';
        lbl.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)${scale}`;
        lbl.style.display = pos.z < 1 ? 'flex' : 'none';
      }
    });

    renderer.render(scene, camera);
  }
  requestAnimationFrame(animate);

  window.Building3D = {
    setRoomStatus: updateRoomVisual,
    setRecommended: secId => { recommendedSecId = secId; updateAllVisuals(); },
    setUnlockedRooms: map => { unlockedMap = map || {}; updateAllVisuals(); },
    setViewMode,
    selectRoom
  };
})();
