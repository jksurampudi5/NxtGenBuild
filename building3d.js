// NxtGen Build — Realistic 3D Architectural Building Cutaway & 2D Fallback Engine
// Note: Uses procedural PBR-style textures and detailed architectural fixtures for the 12 inspection zones.
(() => {
  const container = document.getElementById('building3d');
  const fallback2d = document.getElementById('fallback2d');
  if (!container) return;

  const ROOMS = [
    { sec: 'sec-2',  short: '2. Living Room',       x: -5.2, z: -3.6, w: 9.2, d: 6.0, type: 'living',   texType: 'wood',     baseHex: 0xe6d3b3 },
    { sec: 'sec-6',  short: '6. Kitchen',           x:  2.4, z: -3.6, w: 5.8, d: 6.0, type: 'kitchen',  texType: 'tile',     baseHex: 0xe2e8f0 },
    { sec: 'sec-10', short: '10. Utility',          x:  7.0, z: -3.6, w: 3.2, d: 6.0, type: 'utility',  texType: 'tile',     baseHex: 0xdce4ee },
    { sec: 'sec-9',  short: '9. Balcony',           x: 10.2, z: -1.1, w: 3.0, d: 11.0, type: 'balcony', texType: 'stone',    baseHex: 0xd6bfa9 },
    { sec: 'sec-1',  short: '1. Entrance',          x: -8.2, z:  1.1, w: 3.2, d: 3.2, type: 'entrance', texType: 'stone',    baseHex: 0xded5c5 },
    { sec: 'sec-7',  short: '7. Master Toilet',     x: -4.7, z:  1.1, w: 3.6, d: 3.2, type: 'toilet',   texType: 'bathTile', baseHex: 0xcbe0e6 },
    { sec: 'sec-8',  short: '8. Common Toilet',     x: -0.9, z:  1.1, w: 3.8, d: 3.2, type: 'toilet',   texType: 'bathTile', baseHex: 0xcbe0e6 },
    { sec: 'sec-11', short: '11. Electrical / MEP', x:  4.9, z:  1.1, w: 7.4, d: 3.2, type: 'mep',      texType: 'concrete', baseHex: 0xd7dfe9 },
    { sec: 'sec-3',  short: '3. Master Bedroom',    x: -6.2, z:  5.0, w: 7.2, d: 4.4, type: 'bedroom',  texType: 'wood',     baseHex: 0xe3d1b7 },
    { sec: 'sec-4',  short: '4. Children Bedroom',  x:  0.5, z:  5.0, w: 6.0, d: 4.4, type: 'bedroom',  texType: 'wood',     baseHex: 0xe0d2be },
    { sec: 'sec-5',  short: '5. Guest Bedroom',     x:  6.1, z:  5.0, w: 5.0, d: 4.4, type: 'bedroom',  texType: 'wood',     baseHex: 0xe2d4bf },
    { sec: 'sec-12', short: '12. Final Cleaning',   x: 10.2, z:  5.8, w: 3.0, d: 2.8, type: 'final',    texType: 'tile',     baseHex: 0xdfe6ee }
  ];

  const NEUTRAL_FLOOR = 0x334155;
  const STATUS_OVERRIDES = {
    'in-progress': { floor: 0xfde047, edge: 0x3b82f6 },
    'completed':   { floor: 0x22c55e, edge: 0x4ade80 },
    'has-snags':   { floor: 0xef4444, edge: 0xf87171 },
    'editing':     { floor: 0xf59e0b, edge: 0xfbbf24 },
    'active':      { floor: 0xfef08a, edge: 0x60a5fa }
  };

  let viewMode = '3d';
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

  // Procedural Architectural Floor Textures
  function createFloorTexture(kind) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);

    if (kind === 'wood') {
      ctx.strokeStyle = 'rgba(120, 82, 48, 0.22)';
      ctx.lineWidth = 2;
      for (let y = 0; y < 256; y += 32) {
        ctx.fillStyle = y % 64 === 0 ? 'rgba(160, 120, 75, 0.08)' : 'rgba(130, 95, 55, 0.04)';
        ctx.fillRect(0, y, 256, 32);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(256, y);
        ctx.stroke();
        const stagger = (y / 32) % 2 === 0 ? 64 : 160;
        ctx.beginPath();
        ctx.moveTo(stagger, y);
        ctx.lineTo(stagger, y + 32);
        ctx.stroke();
      }
    } else if (kind === 'tile' || kind === 'bathTile') {
      const step = kind === 'bathTile' ? 32 : 64;
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= 256; i += step) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
      }
    } else if (kind === 'stone') {
      ctx.strokeStyle = 'rgba(100, 85, 70, 0.2)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= 256; i += 64) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.03)';
      for (let x = 0; x < 256; x += 16) {
        for (let y = 0; y < 256; y += 16) {
          if ((x + y) % 32 === 0) ctx.fillRect(x, y, 8, 8);
        }
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    return tex;
  }

  const textures = {
    wood: createFloorTexture('wood'),
    tile: createFloorTexture('tile'),
    bathTile: createFloorTexture('bathTile'),
    stone: createFloorTexture('stone'),
    concrete: createFloorTexture('concrete')
  };

  // Three.js Scene Setup (Night Architectural Mode)
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05080f);

  const camera = new THREE.PerspectiveCamera(36, Math.max(container.clientWidth, 300) / Math.max(container.clientHeight, 300), 0.1, 200);
  const DEFAULT_TARGET = new THREE.Vector3(0.8, 0, 0.4);
  const CAM_DIR = new THREE.Vector3(0, 1, 0.24).normalize();

  function getFitCameraPosition() {
    const aspect = Math.max(container.clientWidth, 300) / Math.max(container.clientHeight, 300);
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const distV = (16.6 / 2) / Math.tan(vFov / 2);
    const distH = (25.0 / 2) / Math.tan(hFov / 2);
    const dist = Math.max(distV, distH) * 1.02;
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
  controls.enabled = false;

  // Night Architectural Lighting Setup
  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.48));
  const sun = new THREE.DirectionalLight(0xf8fafc, 0.58);
  sun.position.set(16, 28, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 70;
  sun.shadow.camera.left = -18;
  sun.shadow.camera.right = 18;
  sun.shadow.camera.top = 18;
  sun.shadow.camera.bottom = -18;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const hoverLight = new THREE.PointLight(0x60a5fa, 0, 12, 1.5);
  hoverLight.position.set(0, 3.2, 0);
  scene.add(hoverLight);

  // Warm indoor light that illuminates the current active/next room
  const activeLight = new THREE.PointLight(0xfde68a, 0, 14, 1.3);
  activeLight.position.set(0, 2.8, 0);
  scene.add(activeLight);

  // Exterior Concrete Foundation Slab & Structural Apron (Dark Night Slate)
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(25.2, 0.35, 16.8),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 })
  );
  apron.position.set(0.8, -0.45, 0.4);
  apron.receiveShadow = true;
  scene.add(apron);

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(24.0, 0.45, 15.8),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 })
  );
  plinth.position.set(0.8, -0.18, 0.4);
  plinth.receiveShadow = true;
  scene.add(plinth);

  // Materials (Night Architectural Palette)
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.65 });
  const wallCapMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
  const mullionMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.4, roughness: 0.4 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.34, roughness: 0.08, metalness: 0.1 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8, roughness: 0.2 });
  const fabricNavy = new THREE.MeshStandardMaterial({ color: 0x2c4257, roughness: 0.85 });
  const duvetMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85 });
  const pillowMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 });
  const rugMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.95 });
  const walnutMat = new THREE.MeshStandardMaterial({ color: 0x7c4a28, roughness: 0.55 });
  const graniteMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.15 });
  const whitePorcelain = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });

  function addBox(parent, w, h, d, x, y, z, mat, cast = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function addWall(x, z, w, d, h = 2.05, mat = wallMat, withCap = true) {
    const g = new THREE.Group();
    const mesh = addBox(g, w, h, d, x, h / 2, z, mat);
    if (withCap && mat === wallMat) {
      addBox(g, w + 0.02, 0.06, d + 0.02, x, h + 0.02, z, wallCapMat, false);
    }
    const edges = new THREE.EdgesGeometry(mesh.geometry);
    mesh.add(new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.45 })));
    scene.add(g);
    return g;
  }

  function addWindow(x, z, len, horizontal = true) {
    const g = new THREE.Group();
    const t = 0.18;
    const w = horizontal ? len : t;
    const d = horizontal ? t : len;
    addBox(g, w, 1.05, d, x, 1.35, z, glassMat, false);
    // Top & bottom window sill/frame
    addBox(g, w + 0.04, 0.08, d + 0.04, x, 0.82, z, mullionMat, false);
    addBox(g, w + 0.04, 0.08, d + 0.04, x, 1.88, z, mullionMat, false);
    // Center mullion
    addBox(g, horizontal ? 0.06 : w + 0.04, 1.06, horizontal ? d + 0.04 : 0.06, x, 1.35, z, mullionMat, false);
    scene.add(g);
  }

  function addArchitecturalFixtures(room) {
    const g = new THREE.Group();
    const { x, z, type } = room;

    if (type === 'living') {
      // Woven area rug
      addBox(g, 4.6, 0.03, 3.2, x - 1.2, 0.16, z - 0.3, rugMat, false);
      // L-shaped sectional sofa + back cushions
      addBox(g, 4.0, 0.42, 1.25, x - 1.3, 0.36, z - 1.65, fabricNavy);
      addBox(g, 4.0, 0.42, 0.25, x - 1.3, 0.72, z - 2.15, fabricNavy);
      addBox(g, 1.25, 0.42, 2.3, x - 2.68, 0.36, z - 0.65, fabricNavy);
      // Coffee table
      addBox(g, 1.8, 0.32, 1.0, x - 1.1, 0.31, z + 0.1, walnutMat);
      // TV console + flatscreen
      addBox(g, 2.8, 0.48, 0.55, x + 2.1, 0.38, z - 2.2, walnutMat);
      addBox(g, 1.9, 0.95, 0.08, x + 2.1, 1.15, z - 2.4, mullionMat);
    } else if (type === 'bedroom') {
      // Wardrobe unit along wall
      addBox(g, 0.65, 1.75, 2.3, x - room.w / 2 + 0.55, 1.02, z - 0.6, walnutMat);
      // Bed frame + mattress + duvet + pillows + nightstands
      addBox(g, 2.55, 0.28, 3.05, x + 0.35, 0.28, z + 0.2, walnutMat);
      addBox(g, 2.4, 0.24, 2.85, x + 0.35, 0.52, z + 0.22, duvetMat);
      addBox(g, 2.4, 0.14, 1.25, x + 0.35, 0.62, z + 0.95, fabricNavy);
      addBox(g, 0.9, 0.14, 0.52, x - 0.25, 0.68, z - 0.9, pillowMat);
      addBox(g, 0.9, 0.14, 0.52, x + 0.95, 0.68, z - 0.9, pillowMat);
      addBox(g, 2.65, 0.95, 0.16, x + 0.35, 0.62, z - 1.36, walnutMat);
      // Side tables
      addBox(g, 0.5, 0.46, 0.5, x - 1.25, 0.37, z - 1.15, walnutMat);
      addBox(g, 0.5, 0.46, 0.5, x + 1.95, 0.37, z - 1.15, walnutMat);
    } else if (type === 'kitchen') {
      // L-shaped granite counter with sink & 4-burner hob
      addBox(g, 4.4, 0.86, 0.92, x, 0.57, z - 2.15, graniteMat);
      addBox(g, 0.92, 0.86, 3.4, x + 1.85, 0.57, z - 0.55, graniteMat);
      // Stainless sink + faucet
      addBox(g, 1.05, 0.06, 0.62, x - 0.8, 1.02, z - 2.15, chromeMat, false);
      // Stove glass cooktop
      addBox(g, 1.1, 0.05, 0.65, x + 1.85, 1.02, z + 0.2, mullionMat, false);
      // Fridge unit
      addBox(g, 0.95, 1.75, 0.95, x - 2.15, 1.02, z - 2.05, chromeMat);
    } else if (type === 'toilet') {
      // Vanity counter + ceramic basin + WC + glass shower screen
      addBox(g, 1.45, 0.72, 0.65, x - 0.65, 0.5, z - 1.0, walnutMat);
      addBox(g, 0.72, 0.12, 0.48, x - 0.65, 0.9, z - 1.0, whitePorcelain);
      addBox(g, 0.54, 0.44, 0.72, x + 0.95, 0.36, z - 0.9, whitePorcelain);
      addBox(g, 0.54, 0.42, 0.22, x + 0.95, 0.72, z - 1.18, whitePorcelain);
      addBox(g, 0.06, 1.65, 1.45, x + 0.2, 0.95, z + 0.65, glassMat, false);
    } else if (type === 'utility') {
      // Washer + utility sink
      addBox(g, 0.95, 0.92, 0.92, x - 0.6, 0.6, z - 1.8, whitePorcelain);
      addBox(g, 0.55, 0.55, 0.06, x - 0.6, 0.6, z - 1.32, mullionMat, false);
      addBox(g, 1.1, 0.82, 0.72, x + 0.65, 0.55, z - 1.9, chromeMat);
    } else if (type === 'entrance') {
      // Main heavy teak entrance door + brass handle
      addBox(g, 0.24, 1.98, 1.45, x - 1.52, 1.12, z, walnutMat);
      addBox(g, 0.32, 0.12, 0.18, x - 1.52, 1.1, z + 0.45, chromeMat, false);
    } else if (type === 'mep') {
      // Distribution board (DB) cabinet
      addBox(g, 1.35, 0.95, 0.22, x - 1.5, 1.25, z - 1.35, chromeMat);
    } else if (type === 'balcony') {
      // Stainless steel railing posts & handrail + outdoor chairs
      for (let pz = -5.5; pz <= 3.5; pz += 2.2) {
        addBox(g, 0.08, 1.1, 0.08, x + 1.42, 0.68, z + pz, chromeMat);
      }
      addBox(g, 0.1, 0.07, 10.6, x + 1.42, 1.24, z, chromeMat, false);
      addBox(g, 0.85, 0.45, 0.85, x, 0.36, z - 1.8, walnutMat);
      addBox(g, 0.85, 0.45, 0.85, x, 0.36, z + 0.6, walnutMat);
    }
    scene.add(g);
  }

  // Build interactive rooms & architectural shell
  const roomMeshes = [];
  const labelOverlay = document.createElement('div');
  labelOverlay.className = 'labels-overlay';
  container.appendChild(labelOverlay);

  ROOMS.forEach(r => {
    const floorGeo = new THREE.BoxGeometry(r.w - 0.14, 0.14, r.d - 0.14);
    const floorMat = new THREE.MeshStandardMaterial({
      color: r.baseHex,
      map: textures[r.texType] || null,
      roughness: r.texType === 'tile' || r.texType === 'bathTile' ? 0.35 : 0.72
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(r.x, 0.07, r.z);
    floor.receiveShadow = true;
    floor.userData = { room: r };

    const edgeGeo = new THREE.EdgesGeometry(floorGeo);
    const edgeLine = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: 0x475569 }));
    floor.add(edgeLine);
    floor.userData.edgeLine = edgeLine;

    const wallH = r.type === 'balcony' ? 1.1 : 2.05;
    const wMat = r.type === 'balcony' ? glassMat : wallMat;
    const t = 0.16;

    // Partition walls with realistic doorway openings
    addWall(r.x, r.z - r.d / 2, r.w * 0.68, t, wallH, wMat);
    addWall(r.x - r.w / 2, r.z, t, r.d * 0.74, wallH, wMat);
    if (r.type === 'balcony' || r.type === 'final') {
      addWall(r.x + r.w / 2, r.z, t, r.d, wallH, r.type === 'balcony' ? glassMat : wallMat);
    }
    if (r.sec === 'sec-3' || r.sec === 'sec-4' || r.sec === 'sec-5' || r.sec === 'sec-12') {
      addWall(r.x, r.z + r.d / 2, r.w, t, wallH, wallMat);
      addWindow(r.x, r.z + r.d / 2, r.w * 0.45, true);
    }

    addArchitecturalFixtures(r);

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

  // Outer North perimeter structural wall + framed windows
  addWall(0.8, -6.7, 23.4, 0.24, 2.15, wallMat);
  addWindow(-5.2, -6.7, 4.2, true);
  addWindow(2.4, -6.7, 2.8, true);
  addWindow(7.0, -6.7, 1.8, true);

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
        hoverLight.intensity = 1.9;
      }
      renderer.domElement.style.cursor = 'pointer';
    } else {
      hoverLight.intensity = 0;
      renderer.domElement.style.cursor = 'default';
    }
    updateAllVisuals();
  }

  function updateAllVisuals() {
    let activeRoomObj = null;
    roomMeshes.forEach(mesh => {
      const r = mesh.userData.room;
      const st = roomStatuses[r.sec] || 'not-started';
      const unlocked = unlockedMap[r.sec] !== false;
      const isHovered = r.sec === hoveredSecId && unlocked;
      const isSelected = r.sec === selectedSecId;
      const isRec = r.sec === recommendedSecId && st !== 'completed' && st !== 'has-snags';
      if (isRec) activeRoomObj = r;

      let palette = null;
      if (st === 'has-snags') palette = STATUS_OVERRIDES['has-snags'];
      else if (st === 'completed') palette = STATUS_OVERRIDES.completed;
      else if (st === 'editing') palette = STATUS_OVERRIDES.editing;
      else if (st === 'in-progress') palette = STATUS_OVERRIDES['in-progress'];
      else if (isRec) palette = STATUS_OVERRIDES.active;

      mesh.material.color.setHex(palette ? palette.floor : NEUTRAL_FLOOR);
      mesh.userData.edgeLine.material.color.setHex(palette ? palette.edge : 0x94a3b8);

      if (isHovered) {
        mesh.material.emissive.setHex(st === 'has-snags' ? 0xf87171 : 0x38bdf8);
        mesh.material.emissiveIntensity = 0.45;
      } else if (st === 'has-snags') {
        mesh.material.emissive.setHex(0xdc2626);
        mesh.material.emissiveIntensity = 0.34;
      } else if (isSelected) {
        mesh.material.emissive.setHex(0x2563eb);
        mesh.material.emissiveIntensity = 0.25;
      } else if (st === 'editing') {
        mesh.material.emissive.setHex(0xf59e0b);
        mesh.material.emissiveIntensity = 0.24;
      } else if (st === 'completed') {
        mesh.material.emissive.setHex(0x16a34a);
        mesh.material.emissiveIntensity = 0.14;
      } else if (isRec || st === 'in-progress') {
        mesh.material.emissive.setHex(0xfacc15);
        mesh.material.emissiveIntensity = 0.22;
      } else {
        mesh.material.emissive.setHex(0x000000);
        mesh.material.emissiveIntensity = 0;
      }

      const lbl = mesh.userData.labelEl;
      if (lbl) {
        lbl.classList.toggle('is-completed', st === 'completed');
        lbl.classList.toggle('is-snags', st === 'has-snags');
        lbl.classList.toggle('is-progress', st === 'in-progress');
        lbl.classList.toggle('is-editing', st === 'editing');
        lbl.classList.toggle('is-recommended', isRec);
        lbl.classList.toggle('is-selected', isSelected);
        lbl.classList.toggle('is-hovered', isHovered);
        lbl.classList.toggle('is-locked', !unlocked);
      }
    });

    if (activeRoomObj) {
      activeLight.position.set(activeRoomObj.x, 2.8, activeRoomObj.z);
    } else {
      activeLight.intensity = 0;
    }

    document.querySelectorAll('.room-2d-zone').forEach(el => {
      const sec = el.dataset.sec;
      const st = roomStatuses[sec] || 'not-started';
      const unlocked = unlockedMap[sec] !== false;
      el.classList.remove('not-started', 'in-progress', 'completed', 'has-snags', 'editing', 'recommended', 'selected', 'locked');
      el.classList.add(st);
      if (!unlocked) el.classList.add('locked');
      if (sec === recommendedSecId && st !== 'completed' && st !== 'has-snags') el.classList.add('recommended');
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

  function animate(now) {
    requestAnimationFrame(animate);
    if (controls.enabled) controls.update();

    const pulse = 0.5 + 0.5 * Math.sin((now || performance.now()) * 0.005);
    const w = container.clientWidth;
    const h = container.clientHeight;
    let hasActive = false;

    roomMeshes.forEach(mesh => {
      const r = mesh.userData.room;
      const st = roomStatuses[r.sec] || 'not-started';
      const isRec = r.sec === recommendedSecId && st !== 'completed' && st !== 'has-snags';
      const isHovered = r.sec === hoveredSecId && unlockedMap[r.sec] !== false;
      const targetY = isHovered ? 0.48 : 0.07;
      mesh.position.y += (targetY - mesh.position.y) * 0.22;

      if (st === 'has-snags' && !isHovered) {
        mesh.material.emissive.setHex(0xef4444);
        mesh.material.emissiveIntensity = 0.24 + pulse * 0.34;
      } else if (isRec && !isHovered) {
        hasActive = true;
        mesh.material.emissive.setHex(0xfacc15);
        mesh.material.emissiveIntensity = 0.14 + pulse * 0.26;
      }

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

    if (hasActive) {
      activeLight.intensity = 1.3 + pulse * 1.3;
    }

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
