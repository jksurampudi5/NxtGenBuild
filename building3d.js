(() => {
  const container = document.getElementById('building3d');
  if (!container || typeof THREE === 'undefined') return;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0f172a);

  const camera = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, 0.1, 200);
  camera.position.set(16, 22, 20);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  container.appendChild(renderer.domElement);

  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI / 2.15;
  controls.minDistance = 12;
  controls.maxDistance = 48;

  // Lighting
  scene.add(new THREE.AmbientLight(0xffffff, 0.72));
  const dirLight = new THREE.DirectionalLight(0xffffff, 0.75);
  dirLight.position.set(18, 30, 14);
  dirLight.castShadow = true;
  scene.add(dirLight);

  // Base concrete slab
  const slabGeo = new THREE.BoxGeometry(24, 0.5, 16);
  const slabMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  const slab = new THREE.Mesh(slabGeo, slabMat);
  slab.position.set(0, -0.25, 0);
  slab.receiveShadow = true;
  scene.add(slab);

  // Translucent glass-top roof
  const glassGeo = new THREE.BoxGeometry(24.2, 0.12, 16.2);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.18,
    roughness: 0.1,
    metalness: 0.1
  });
  const glassRoof = new THREE.Mesh(glassGeo, glassMat);
  glassRoof.position.set(0, 2.75, 0);
  scene.add(glassRoof);

  // Glass roof wireframe border
  const roofEdges = new THREE.EdgesGeometry(glassGeo);
  const roofLine = new THREE.LineSegments(roofEdges, new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.5 }));
  roofLine.position.copy(glassRoof.position);
  scene.add(roofLine);

  // 12 Rooms layout (x, z, w, d)
  const rooms = [
    { sec: 'sec-2',  label: '2. LIVING ROOM',       x: -6.5, z: -4.2, w: 9.5, d: 6.2 },
    { sec: 'sec-6',  label: '6. KITCHEN',           x:  2.0, z: -4.2, w: 6.5, d: 6.2 },
    { sec: 'sec-10', label: '10. UTILITY',          x:  7.2, z: -4.2, w: 3.2, d: 6.2 },
    { sec: 'sec-9',  label: '9. BALCONY',           x: 10.4, z: -1.4, w: 2.6, d: 11.8 },
    { sec: 'sec-1',  label: '1. ENTRANCE',          x: -9.5, z:  0.8, w: 3.5, d: 3.2 },
    { sec: 'sec-7',  label: '7. MASTER TOILET',     x: -5.5, z:  0.8, w: 3.8, d: 3.2 },
    { sec: 'sec-8',  label: '8. COMMON TOILET',     x: -1.3, z:  0.8, w: 3.8, d: 3.2 },
    { sec: 'sec-11', label: '11. ELECTRICAL / MEP', x:  4.8, z:  0.8, w: 7.8, d: 3.2 },
    { sec: 'sec-3',  label: '3. MASTER BEDROOM',    x: -7.5, z:  4.9, w: 7.5, d: 4.6 },
    { sec: 'sec-4',  label: '4. CHILDREN BEDROOM',  x: -0.2, z:  4.9, w: 6.4, d: 4.6 },
    { sec: 'sec-5',  label: '5. GUEST BEDROOM',     x:  5.8, z:  4.9, w: 5.0, d: 4.6 },
    { sec: 'sec-12', label: '12. FINAL CLEANING',   x: 10.4, z:  5.8, w: 2.6, d: 2.8 }
  ];

  const roomMeshes = [];
  const labelOverlay = document.createElement('div');
  labelOverlay.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;';
  container.appendChild(labelOverlay);

  const wallHeight = 2.4;
  rooms.forEach(r => {
    const geo = new THREE.BoxGeometry(r.w - 0.18, wallHeight, r.d - 0.18);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.78,
      roughness: 0.4
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(r.x, wallHeight / 2, r.z);
    mesh.userData = { sec: r.sec, baseColor: 0xf8fafc };

    const edges = new THREE.EdgesGeometry(geo);
    const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0x475569 }));
    mesh.add(line);

    const lbl = document.createElement('div');
    lbl.className = 'room-3d-label';
    lbl.innerHTML = `<span>${r.label}</span><small id="stat-${r.sec}">0/0</small>`;
    labelOverlay.appendChild(lbl);
    mesh.userData.labelEl = lbl;

    scene.add(mesh);
    roomMeshes.push(mesh);
  });

  // Raycasting for hover & click
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  let hovered = null;

  renderer.domElement.addEventListener('pointermove', e => {
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(roomMeshes);
    if (hovered && (!hits.length || hits[0].object !== hovered)) {
      hovered.material.emissive.setHex(0x000000);
      hovered = null;
      renderer.domElement.style.cursor = 'grab';
    }
    if (hits.length) {
      hovered = hits[0].object;
      hovered.material.emissive.setHex(0x1d4ed8);
      renderer.domElement.style.cursor = 'pointer';
    }
  });

  let downPos = { x: 0, y: 0 };
  renderer.domElement.addEventListener('pointerdown', e => {
    downPos = { x: e.clientX, y: e.clientY };
  });
  renderer.domElement.addEventListener('pointerup', e => {
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    if (dist > 6) return; // was a drag/orbit, not a click
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(roomMeshes);
    if (hits.length && window.openRoomModal) {
      window.openRoomModal(hits[0].object.userData.sec);
    }
  });

  // Zoom / Reset buttons
  document.getElementById('zoomInBtn')?.addEventListener('click', () => {
    camera.position.multiplyScalar(0.85);
  });
  document.getElementById('zoomOutBtn')?.addEventListener('click', () => {
    camera.position.multiplyScalar(1.15);
  });
  document.getElementById('zoomResetBtn')?.addEventListener('click', () => {
    camera.position.set(16, 22, 20);
    controls.target.set(0, 0, 0);
  });

  window.update3DRoomStatus = (secId, status) => {
    const mesh = roomMeshes.find(m => m.userData.sec === secId);
    if (!mesh) return;
    const colors = {
      'not-started': 0xf8fafc,
      'in-progress': 0xbfdbfe,
      'completed': 0x86efac,
      'editing': 0xfde68a
    };
    mesh.material.color.setHex(colors[status] || 0xf8fafc);
  };

  window.addEventListener('resize', () => {
    if (!container.clientWidth) return;
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
  });

  function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);

    const w = container.clientWidth;
    const h = container.clientHeight;
    roomMeshes.forEach(mesh => {
      const pos = mesh.position.clone();
      pos.y += 1.35;
      pos.project(camera);
      const x = (pos.x * 0.5 + 0.5) * w;
      const y = (-pos.y * 0.5 + 0.5) * h;
      const lbl = mesh.userData.labelEl;
      lbl.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
      lbl.style.display = pos.z < 1 ? 'flex' : 'none';
    });
  }
  animate();
})();
