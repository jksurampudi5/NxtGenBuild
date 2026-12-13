// NxtGen Build — Realistic 3D Architectural House Visualization & 2D Fallback Engine
(() => {
  const container = document.getElementById('building3d');
  const fallback2d = document.getElementById('fallback2d');
  if (!container) return;

  const ROOMS = [
    { sec: 'sec-2',  short: '2. Living & Dining',    x: -5.2, z: -3.6, w: 9.2, d: 6.0, type: 'living',   texType: 'wood',     baseHex: 0xc9a97e },
    { sec: 'sec-6',  short: '6. Kitchen',           x:  2.4, z: -3.6, w: 5.8, d: 6.0, type: 'kitchen',  texType: 'tile',     baseHex: 0xcbd5e1 },
    { sec: 'sec-10', short: '11. Utility',          x:  7.0, z: -3.6, w: 3.2, d: 6.0, type: 'utility',  texType: 'tile',     baseHex: 0xbec9d6 },
    { sec: 'sec-9',  short: '10. Balcony',          x: 10.2, z: -1.1, w: 3.0, d: 11.0, type: 'balcony', texType: 'stone',    baseHex: 0xb89e84 },
    { sec: 'sec-1',  short: '1. Entrance',          x: -8.2, z:  1.1, w: 3.2, d: 3.2, type: 'entrance', texType: 'stone',    baseHex: 0xc4b8a6 },
    { sec: 'sec-7',  short: '7. Master Toilet',     x: -4.7, z:  1.1, w: 3.6, d: 3.2, type: 'toilet',   texType: 'bathTile', baseHex: 0x9ec0ca },
    { sec: 'sec-8',  short: '8. Children Toilet',   x: -0.9, z:  1.1, w: 3.8, d: 3.2, type: 'toilet',   texType: 'bathTile', baseHex: 0x9ec0ca },
    { sec: 'sec-guest-toilet', short: '9. Guest Toilet', x: 2.9, z: 1.1, w: 3.6, d: 3.2, type: 'toilet', texType: 'bathTile', baseHex: 0x9ec0ca },
    { sec: 'sec-11', short: '12. Electrical / MEP', x:  6.7, z:  1.1, w: 3.8, d: 3.2, type: 'mep',      texType: 'concrete', baseHex: 0x94a3b8 },
    { sec: 'sec-3',  short: '3. Master Bedroom',    x: -6.2, z:  5.0, w: 7.2, d: 4.4, type: 'bedroom',  texType: 'wood',     baseHex: 0xc5a57d },
    { sec: 'sec-4',  short: '4. Children Bedroom',  x:  0.5, z:  5.0, w: 6.0, d: 4.4, type: 'bedroom',  texType: 'wood',     baseHex: 0xc2a27c },
    { sec: 'sec-5',  short: '5. Guest Bedroom',     x:  6.1, z:  5.0, w: 5.0, d: 4.4, type: 'bedroom',  texType: 'wood',     baseHex: 0xc4a47e },
    { sec: 'sec-12', short: '13. Final Cleaning',   x: 10.2, z:  5.8, w: 3.0, d: 2.8, type: 'final',    texType: 'tile',     baseHex: 0xbec9d6 }
  ];

  const OVERLAY_STYLES = {
    'completed':   { tint: 0x22c55e, opacity: 0.34, edge: 0x4ade80 },
    'has-snags':   { tint: 0xef4444, opacity: 0.42, edge: 0xf87171 },
    'editing':     { tint: 0xf59e0b, opacity: 0.38, edge: 0xfbbf24 },
    'in-progress': { tint: 0xfde047, opacity: 0.30, edge: 0x60a5fa },
    'active':      { tint: 0xfef08a, opacity: 0.28, edge: 0x60a5fa }
  };

  let viewMode = '3d';
  let selectedSecId = null;
  let recommendedSecId = 'sec-1';
  let roomStatuses = {};
  let unlockedMap = {};
  let hoveredSecId = null;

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

  function createFloorTexture(kind) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);

    if (kind === 'wood') {
      ctx.strokeStyle = 'rgba(92, 58, 28, 0.34)';
      ctx.lineWidth = 2;
      for (let y = 0; y < 256; y += 32) {
        ctx.fillStyle = y % 64 === 0 ? 'rgba(140, 95, 50, 0.14)' : 'rgba(110, 72, 36, 0.06)';
        ctx.fillRect(0, y, 256, 32);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
        const stagger = (y / 32) % 2 === 0 ? 64 : 168;
        ctx.beginPath(); ctx.moveTo(stagger, y); ctx.lineTo(stagger, y + 32); ctx.stroke();
      }
    } else if (kind === 'tile' || kind === 'bathTile') {
      const step = kind === 'bathTile' ? 32 : 64;
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.32)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= 256; i += step) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
      }
    } else if (kind === 'stone') {
      ctx.strokeStyle = 'rgba(75, 62, 50, 0.28)';
      ctx.lineWidth = 2;
      for (let i = 0; i <= 256; i += 64) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.04)';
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

  // Three.js Scene Setup (Studio Architectural Night)
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05080f);

  const camera = new THREE.PerspectiveCamera(35, Math.max(container.clientWidth, 280) / Math.max(container.clientHeight, 280), 0.1, 200);
  const DEFAULT_TARGET = new THREE.Vector3(0.8, 0, 0.4);
  const CAM_DIR = new THREE.Vector3(0, 1, 0.26).normalize();

  function getFitCameraPosition() {
    const cw = Math.max(container.clientWidth, 260);
    const ch = Math.max(container.clientHeight, 240);
    const aspect = cw / ch;
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const distV = (17.2 / 2) / Math.tan(vFov / 2);
    const distH = (26.2 / 2) / Math.tan(hFov / 2);
    const pad = aspect < 1.1 ? 1.16 : 1.04;
    const dist = Math.max(distV, distH) * pad;
    return DEFAULT_TARGET.clone().addScaledVector(CAM_DIR, dist);
  }
  camera.position.copy(getFitCameraPosition());

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth, container.clientHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  container.appendChild(renderer.domElement);

  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.target.copy(DEFAULT_TARGET);
  controls.maxPolarAngle = Math.PI / 2.15;
  controls.minPolarAngle = 0.25;
  controls.minDistance = 10;
  controls.maxDistance = 56;
  controls.update();
  camera.lookAt(DEFAULT_TARGET);
  controls.enabled = false;

  // Architectural Studio Lighting
  scene.add(new THREE.HemisphereLight(0xe2e8f0, 0x0f172a, 0.56));
  const sun = new THREE.DirectionalLight(0xfffbeb, 0.76);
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

  const activeLight = new THREE.PointLight(0xfde68a, 0, 14, 1.3);
  activeLight.position.set(0, 2.8, 0);
  scene.add(activeLight);

  // Exterior Concrete Foundation Slab & Structural Apron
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

  // Realistic PBR Materials
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.65 });
  const wallCapMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
  const mullionMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.45, roughness: 0.35 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.36, roughness: 0.08, metalness: 0.12 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.18 });
  const fabricNavy = new THREE.MeshStandardMaterial({ color: 0x2c4257, roughness: 0.85 });
  const cushionAccent = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
  const duvetMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85 });
  const pillowMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 });
  const rugMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.95 });
  const walnutMat = new THREE.MeshStandardMaterial({ color: 0x7c4a28, roughness: 0.55 });
  const graniteMat = new THREE.MeshStandardMaterial({ color: 0x27303f, roughness: 0.3, metalness: 0.2 });
  const whitePorcelain = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
  const plantPotMat = new THREE.MeshStandardMaterial({ color: 0x9a5b3c, roughness: 0.8 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.75 });
  const lampShadeMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 0.25, roughness: 0.6 });

  function addBox(parent, w, h, d, x, y, z, mat, cast = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function addCyl(parent, rTop, rBot, h, x, y, z, mat, seg = 18) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function addPlant(parent, x, z, scale = 1) {
    addCyl(parent, 0.24 * scale, 0.18 * scale, 0.42 * scale, x, 0.35 * scale, z, plantPotMat);
    const f1 = new THREE.Mesh(new THREE.SphereGeometry(0.32 * scale, 12, 10), foliageMat);
    f1.position.set(x, 0.72 * scale, z);
    f1.castShadow = true;
    const f2 = new THREE.Mesh(new THREE.SphereGeometry(0.24 * scale, 12, 10), foliageMat);
    f2.position.set(x + 0.14 * scale, 0.9 * scale, z - 0.1 * scale);
    parent.add(f1, f2);
  }

  function addWall(x, z, w, d, h = 2.05, mat = wallMat, withCap = true) {
    const g = new THREE.Group();
    const mesh = addBox(g, w, h, d, x, h / 2, z, mat);
    if (withCap && mat === wallMat) {
      addBox(g, w + 0.02, 0.06, d + 0.02, x, h + 0.02, z, wallCapMat, false);
    }
    const edges = new THREE.EdgesGeometry(mesh.geometry);
    mesh.add(new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.4 })));
    scene.add(g);
    return g;
  }

  function addWindow(x, z, len, horizontal = true) {
    const g = new THREE.Group();
    const t = 0.18;
    const w = horizontal ? len : t;
    const d = horizontal ? t : len;
    addBox(g, w, 1.05, d, x, 1.35, z, glassMat, false);
    addBox(g, w + 0.04, 0.08, d + 0.04, x, 0.82, z, mullionMat, false);
    addBox(g, w + 0.04, 0.08, d + 0.04, x, 1.88, z, mullionMat, false);
    addBox(g, horizontal ? 0.06 : w + 0.04, 1.06, horizontal ? d + 0.04 : 0.06, x, 1.35, z, mullionMat, false);
    scene.add(g);
  }

  function addArchitecturalFixtures(room) {
    const g = new THREE.Group();
    const { x, z, type } = room;

    if (type === 'living') {
      addBox(g, 4.6, 0.03, 3.2, x - 1.2, 0.16, z - 0.3, rugMat, false);
      // L-sectional sofa with padded seat, back & throw pillows
      addBox(g, 4.0, 0.42, 1.25, x - 1.3, 0.36, z - 1.65, fabricNavy);
      addBox(g, 4.0, 0.42, 0.25, x - 1.3, 0.72, z - 2.15, fabricNavy);
      addBox(g, 1.25, 0.42, 2.3, x - 2.68, 0.36, z - 0.65, fabricNavy);
      addBox(g, 0.45, 0.32, 0.18, x - 2.4, 0.68, z - 1.85, cushionAccent);
      addBox(g, 0.45, 0.32, 0.18, x - 0.1, 0.68, z - 1.85, cushionAccent);
      // Round walnut coffee table with pedestal
      addCyl(g, 0.78, 0.78, 0.08, x - 1.1, 0.46, z + 0.15, walnutMat);
      addCyl(g, 0.14, 0.22, 0.3, x - 1.1, 0.28, z + 0.15, mullionMat);
      // TV console + flatscreen + potted corner plant
      addBox(g, 2.8, 0.48, 0.55, x + 2.1, 0.38, z - 2.2, walnutMat);
      addBox(g, 1.9, 0.95, 0.08, x + 2.1, 1.15, z - 2.4, mullionMat);
      addPlant(g, x + 3.85, z - 2.1, 1.05);
    } else if (type === 'bedroom') {
      addBox(g, 0.65, 1.75, 2.3, x - room.w / 2 + 0.55, 1.02, z - 0.6, walnutMat);
      addBox(g, 2.55, 0.28, 3.05, x + 0.35, 0.28, z + 0.2, walnutMat);
      addBox(g, 2.4, 0.24, 2.85, x + 0.35, 0.52, z + 0.22, duvetMat);
      addBox(g, 2.4, 0.14, 1.25, x + 0.35, 0.62, z + 0.95, fabricNavy);
      addBox(g, 0.9, 0.14, 0.52, x - 0.25, 0.68, z - 0.9, pillowMat);
      addBox(g, 0.9, 0.14, 0.52, x + 0.95, 0.68, z - 0.9, pillowMat);
      addBox(g, 2.65, 0.95, 0.16, x + 0.35, 0.62, z - 1.36, walnutMat);
      // Nightstands + glowing cylindrical bedside lamps
      addBox(g, 0.5, 0.46, 0.5, x - 1.25, 0.37, z - 1.15, walnutMat);
      addBox(g, 0.5, 0.46, 0.5, x + 1.95, 0.37, z - 1.15, walnutMat);
      addCyl(g, 0.16, 0.2, 0.26, x - 1.25, 0.74, z - 1.15, lampShadeMat, 14);
      addCyl(g, 0.16, 0.2, 0.26, x + 1.95, 0.74, z - 1.15, lampShadeMat, 14);
    } else if (type === 'kitchen') {
      addBox(g, 4.4, 0.86, 0.92, x, 0.57, z - 2.15, graniteMat);
      addBox(g, 0.92, 0.86, 3.4, x + 1.85, 0.57, z - 0.55, graniteMat);
      addBox(g, 1.05, 0.06, 0.62, x - 0.8, 1.02, z - 2.15, chromeMat, false);
      addCyl(g, 0.04, 0.04, 0.28, x - 0.8, 1.16, z - 2.4, chromeMat, 10);
      addBox(g, 1.1, 0.05, 0.65, x + 1.85, 1.02, z + 0.2, mullionMat, false);
      addBox(g, 0.95, 1.75, 0.95, x - 2.15, 1.02, z - 2.05, chromeMat);
    } else if (type === 'toilet') {
      // Vanity + oval ceramic basin + chrome faucet
      addBox(g, 1.45, 0.72, 0.65, x - 0.65, 0.5, z - 1.0, walnutMat);
      addCyl(g, 0.34, 0.26, 0.14, x - 0.65, 0.91, z - 1.0, whitePorcelain, 18);
      addCyl(g, 0.03, 0.03, 0.22, x - 0.65, 1.02, z - 1.22, chromeMat, 10);
      // Curved porcelain WC bowl + cistern
      addCyl(g, 0.28, 0.22, 0.42, x + 0.95, 0.35, z - 0.82, whitePorcelain, 18);
      addBox(g, 0.5, 0.44, 0.22, x + 0.95, 0.7, z - 1.16, whitePorcelain);
      // Glass shower screen
      addBox(g, 0.06, 1.65, 1.45, x + 0.2, 0.95, z + 0.65, glassMat, false);
    } else if (type === 'utility') {
      addBox(g, 0.95, 0.92, 0.92, x - 0.6, 0.6, z - 1.8, whitePorcelain);
      addCyl(g, 0.26, 0.26, 0.08, x - 0.6, 0.6, z - 1.33, mullionMat, 18);
      addBox(g, 1.1, 0.82, 0.72, x + 0.65, 0.55, z - 1.9, chromeMat);
    } else if (type === 'entrance') {
      addBox(g, 0.24, 1.98, 1.45, x - 1.52, 1.12, z, walnutMat);
      addBox(g, 0.32, 0.12, 0.18, x - 1.52, 1.1, z + 0.45, chromeMat, false);
    } else if (type === 'mep') {
      addBox(g, 1.35, 0.95, 0.22, x - 1.5, 1.25, z - 1.35, chromeMat);
    } else if (type === 'balcony') {
      for (let pz = -5.5; pz <= 3.5; pz += 2.2) {
        addCyl(g, 0.05, 0.05, 1.1, x + 1.42, 0.68, z + pz, chromeMat, 10);
      }
      addBox(g, 0.1, 0.07, 10.6, x + 1.42, 1.24, z, chromeMat, false);
      // Round outdoor bistro table & cylindrical lounge stools + plant
      addCyl(g, 0.48, 0.48, 0.06, x, 0.56, z - 0.6, walnutMat, 18);
      addCyl(g, 0.08, 0.14, 0.4, x, 0.34, z - 0.6, mullionMat, 12);
      addCyl(g, 0.32, 0.28, 0.42, x, 0.35, z - 1.75, walnutMat, 16);
      addCyl(g, 0.32, 0.28, 0.42, x, 0.35, z + 0.55, walnutMat, 16);
      addPlant(g, x + 0.55, z + 2.5, 0.95);
    }
    scene.add(g);
  }

  // Build interactive rooms, translucent status overlays, and architectural shell
  const roomMeshes = [];
  const labelOverlay = document.createElement('div');
  labelOverlay.className = 'labels-overlay';
  container.appendChild(labelOverlay);

  ROOMS.forEach(r => {
    // Textured realistic floor base (always preserves wood/tile/stone texture!)
    const floorGeo = new THREE.BoxGeometry(r.w - 0.14, 0.14, r.d - 0.14);
    const floorMat = new THREE.MeshStandardMaterial({
      color: r.baseHex,
      map: textures[r.texType] || null,
      roughness: r.texType === 'tile' || r.texType === 'bathTile' ? 0.32 : 0.72
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(r.x, 0.07, r.z);
    floor.receiveShadow = true;
    floor.userData = { room: r };

    // Translucent status glaze overlay on top of the floor texture
    const overlayGeo = new THREE.PlaneGeometry(r.w - 0.2, r.d - 0.2);
    const overlayMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const overlay = new THREE.Mesh(overlayGeo, overlayMat);
    overlay.rotation.x = -Math.PI / 2;
    overlay.position.y = 0.082;
    floor.add(overlay);
    floor.userData.overlay = overlay;

    // Glowing architectural perimeter border
    const edgeGeo = new THREE.EdgesGeometry(floorGeo);
    const edgeLine = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: 0x475569 }));
    floor.add(edgeLine);
    floor.userData.edgeLine = edgeLine;

    const wallH = r.type === 'balcony' ? 1.1 : 2.05;
    const wMat = r.type === 'balcony' ? glassMat : wallMat;
    const t = 0.16;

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

      let style = null;
      if (st === 'has-snags') style = OVERLAY_STYLES['has-snags'];
      else if (st === 'completed') style = OVERLAY_STYLES.completed;
      else if (st === 'editing') style = OVERLAY_STYLES.editing;
      else if (st === 'in-progress') style = OVERLAY_STYLES['in-progress'];
      else if (isRec) style = OVERLAY_STYLES.active;

      const ov = mesh.userData.overlay;
      if (style) {
        ov.material.color.setHex(style.tint);
        ov.material.opacity = style.opacity;
        mesh.userData.edgeLine.material.color.setHex(style.edge);
        mesh.material.color.setHex(r.baseHex);
      } else {
        ov.material.opacity = 0;
        mesh.userData.edgeLine.material.color.setHex(0x64748b);
        // Dim unlit future rooms subtly so active/completed rooms stand out cleanly
        mesh.material.color.setHex(unlocked ? r.baseHex : 0x566376);
      }

      if (isHovered) {
        mesh.material.emissive.setHex(st === 'has-snags' ? 0xf87171 : 0x38bdf8);
        mesh.material.emissiveIntensity = 0.25;
      } else if (st === 'has-snags') {
        mesh.material.emissive.setHex(0xdc2626);
        mesh.material.emissiveIntensity = 0.18;
      } else if (isSelected) {
        mesh.material.emissive.setHex(0x2563eb);
        mesh.material.emissiveIntensity = 0.14;
      } else if (st === 'editing') {
        mesh.material.emissive.setHex(0xf59e0b);
        mesh.material.emissiveIntensity = 0.14;
      } else if (st === 'completed') {
        mesh.material.emissive.setHex(0x16a34a);
        mesh.material.emissiveIntensity = 0.1;
      } else if (isRec || st === 'in-progress') {
        mesh.material.emissive.setHex(0xfacc15);
        mesh.material.emissiveIntensity = 0.12;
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
    if (offset.length() <= 54) camera.position.copy(controls.target).add(offset);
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

  function handleResize() {
    if (!container.clientWidth || !container.clientHeight) return;
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight, false);
    if (viewMode === '3d') {
      camera.position.copy(getFitCameraPosition());
      camera.lookAt(DEFAULT_TARGET);
    }
  }
  window.addEventListener('resize', handleResize);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(handleResize).observe(container);
  }
  setTimeout(handleResize, 60);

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
      const targetY = isHovered ? 0.44 : 0.07;
      mesh.position.y += (targetY - mesh.position.y) * 0.22;

      if (st === 'has-snags' && !isHovered) {
        mesh.userData.overlay.material.opacity = 0.28 + pulse * 0.24;
      } else if (isRec && !isHovered) {
        hasActive = true;
        mesh.userData.overlay.material.opacity = 0.18 + pulse * 0.22;
      }

      if (w && h) {
        const pos = new THREE.Vector3(r.x, mesh.position.y + 1.38, r.z);
        pos.project(camera);
        const rawX = (pos.x * 0.5 + 0.5) * w;
        const rawY = (-pos.y * 0.5 + 0.5) * h;
        const padX = w < 600 ? 40 : 56;
        const padY = 20;
        const x = Math.max(padX, Math.min(w - padX, rawX));
        const y = Math.max(padY, Math.min(h - padY, rawY));
        const lbl = mesh.userData.labelEl;
        const scale = isHovered ? ' scale(1.08)' : '';
        lbl.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)${scale}`;
        lbl.style.display = pos.z < 1 ? 'flex' : 'none';
      }
    });

    if (hasActive) {
      activeLight.intensity = 1.4 + pulse * 1.4;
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
