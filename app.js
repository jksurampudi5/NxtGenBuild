(() => {
  const sections = window.CHECKLIST_SECTIONS || [];
  const state = JSON.parse(localStorage.getItem('nxtgen_pdi_state') || '{}');
  if (!state.items) state.items = {};
  if (!state.qc) state.qc = {};

  let activeSecId = 'sec-2';

  const qcPoints = [
    'All applicable inspection points checked',
    'All identified snags rectified and physically verified by QC',
    'QC re-inspection completed',
    'MEP functional tests completed and records verified',
    'Toilet grid ceilings and service boxing checked',
    'Final cleaning completed',
    'Flat ready for handover within approved project scope'
  ];

  const sectionSelect = document.getElementById('sectionSelect');
  const checklistItems = document.getElementById('checklistItems');
  const activeSectionTitle = document.getElementById('activeSectionTitle');
  const dateInput = document.getElementById('dateInput');
  if (!dateInput.value) dateInput.valueAsDate = new Date();

  function save() {
    localStorage.setItem('nxtgen_pdi_state', JSON.stringify(state));
  }

  function populateSectionSelect() {
    sectionSelect.innerHTML = sections
      .map(s => `<option value="${s.id}">${s.number}. ${s.title} (${s.items.length})</option>`)
      .join('');
    sectionSelect.value = activeSecId;
  }

  function setActiveSection(secId) {
    activeSecId = secId;
    sectionSelect.value = secId;
    document.querySelectorAll('.room-zone').forEach(el => {
      el.classList.toggle('active', el.dataset.sec === secId);
    });
    renderChecklist();
  }

  function renderChecklist() {
    const sec = sections.find(s => s.id === activeSecId) || sections[0];
    if (!sec) return;
    activeSectionTitle.textContent = `${sec.number}. ${sec.title}`;

    checklistItems.innerHTML = sec.items.map(item => {
      const entry = state.items[item.sno] || { status: '', remarks: '', qcStatus: 'Pending' };
      return `
        <div class="item-card">
          <div class="item-top">
            <div>
              <div class="item-title">#${item.sno} · ${item.point}</div>
              <div class="item-criteria">${item.criteria}</div>
            </div>
            <div class="status-pills">
              <button class="pill ok ${entry.status === 'OK' ? 'active' : ''}" data-sno="${item.sno}" data-status="OK">OK</button>
              <button class="pill nok ${entry.status === 'NOK' ? 'active' : ''}" data-sno="${item.sno}" data-status="NOK">NOK</button>
              <button class="pill na ${entry.status === 'NA' ? 'active' : ''}" data-sno="${item.sno}" data-status="NA">NA</button>
            </div>
          </div>
          <div class="remarks-row">
            <input type="text" placeholder="Remarks / Snag ID / Exact Location..." value="${(entry.remarks || '').replace(/"/g, '&quot;')}" data-remark-sno="${item.sno}" />
          </div>
        </div>
      `;
    }).join('');
  }

  function updateStats() {
    let ok = 0, nok = 0, na = 0;
    sections.forEach(sec => {
      let done = 0;
      sec.items.forEach(item => {
        const st = state.items[item.sno]?.status;
        if (st === 'OK') { ok++; done++; }
        else if (st === 'NOK') { nok++; done++; }
        else if (st === 'NA') { na++; done++; }
      });
      const statEl = document.getElementById(`stat-${sec.id}`);
      if (statEl) statEl.textContent = `${done}/${sec.items.length}`;
    });

    document.getElementById('sumOk').textContent = ok;
    document.getElementById('sumNok').textContent = nok;
    document.getElementById('sumNa').textContent = na;
    document.getElementById('snagCountTab').textContent = nok;

    const total = 171;
    const pct = Math.round(((ok + nok + na) / total) * 100);
    document.getElementById('qcProgress').textContent = `${pct}%`;

    renderSnagRegister();
    renderQCClearance();
  }

  function renderSnagRegister() {
    const tbody = document.getElementById('snagTableBody');
    const tower = document.getElementById('towerSelect').value.replace('TOWER ', 'T');
    const flat = document.getElementById('flatInput').value || 'F05';
    const snags = [];

    sections.forEach(sec => {
      sec.items.forEach(item => {
        const entry = state.items[item.sno];
        if (entry && entry.status === 'NOK') {
          snags.push({ sec, item, entry });
        }
      });
    });

    let closed = 0;
    tbody.innerHTML = snags.length ? snags.map((s, idx) => {
      const snagId = `${tower}-${flat}-${String(idx + 1).padStart(3, '0')}`;
      const qcStatus = s.entry.qcStatus || 'Pending';
      if (qcStatus === 'Closed by QC') closed++;
      return `
        <tr>
          <td><strong>${snagId}</strong></td>
          <td>${s.sec.title}</td>
          <td>#${s.item.sno} ${s.item.point}</td>
          <td>${s.entry.remarks || '—'}</td>
          <td>
            <select data-qc-sno="${s.item.sno}">
              <option ${qcStatus === 'Pending' ? 'selected' : ''}>Pending</option>
              <option ${qcStatus === 'Rectified by Execution' ? 'selected' : ''}>Rectified by Execution</option>
              <option ${qcStatus === 'Rejected during Re-inspection' ? 'selected' : ''}>Rejected during Re-inspection</option>
              <option ${qcStatus === 'Closed by QC' ? 'selected' : ''}>Closed by QC</option>
            </select>
          </td>
        </tr>
      `;
    }).join('') : '<tr><td colspan="5" style="text-align:center;color:#64748b;">No snags logged yet. Mark any item NOK to auto-log it here.</td></tr>';

    document.getElementById('qcTotalSnags').textContent = snags.length;
    document.getElementById('qcClosed').textContent = closed;
    document.getElementById('qcPending').textContent = snags.length - closed;
  }

  function renderQCClearance() {
    const container = document.getElementById('qcChecklist');
    container.innerHTML = qcPoints.map((pt, i) => `
      <label class="item-card" style="display:flex;align-items:center;gap:10px;cursor:pointer;">
        <input type="checkbox" data-qc-idx="${i}" ${state.qc[i] ? 'checked' : ''} />
        <span>${pt}</span>
      </label>
    `).join('');
  }

  function openModal(secId) {
    setActiveSection(secId);
    document.getElementById('roomModal').classList.remove('hidden');
  }
  window.openRoomModal = openModal;

  function closeModal() {
    document.getElementById('roomModal').classList.add('hidden');
  }

  document.querySelectorAll('.room-zone').forEach(el => {
    el.addEventListener('click', () => openModal(el.dataset.sec));
  });

  document.getElementById('closeModalBtn').addEventListener('click', closeModal);
  document.getElementById('roomModal').addEventListener('click', e => {
    if (e.target.id === 'roomModal') closeModal();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModal();
  });

  sectionSelect.addEventListener('change', e => setActiveSection(e.target.value));

  checklistItems.addEventListener('click', e => {
    const btn = e.target.closest('.pill');
    if (!btn) return;
    const sno = btn.dataset.sno;
    const status = btn.dataset.status;
    if (!state.items[sno]) state.items[sno] = { status: '', remarks: '', qcStatus: 'Pending' };
    state.items[sno].status = state.items[sno].status === status ? '' : status;
    save();
    renderChecklist();
    updateStats();
  });

  checklistItems.addEventListener('input', e => {
    const sno = e.target.dataset.remarkSno;
    if (!sno) return;
    if (!state.items[sno]) state.items[sno] = { status: '', remarks: '', qcStatus: 'Pending' };
    state.items[sno].remarks = e.target.value;
    save();
  });

  document.getElementById('snagTableBody').addEventListener('change', e => {
    const sno = e.target.dataset.qcSno;
    if (!sno) return;
    state.items[sno].qcStatus = e.target.value;
    save();
    updateStats();
  });

  document.getElementById('qcChecklist').addEventListener('change', e => {
    const idx = e.target.dataset.qcIdx;
    if (idx === undefined) return;
    state.qc[idx] = e.target.checked;
    save();
  });

  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const target = tab.dataset.tab;
      ['inspection', 'snags', 'clearance'].forEach(id => {
        document.getElementById(`tab-${id}`).classList.toggle('hidden', id !== target);
      });
    });
  });

  let zoomLevel = 0.88;
  const floorplanSvg = document.getElementById('floorplan');
  function applyTransform() {
    floorplanSvg.style.transform = `perspective(1100px) rotateX(38deg) rotateZ(-18deg) scale(${zoomLevel})`;
  }
  document.getElementById('zoomInBtn').addEventListener('click', () => {
    zoomLevel = Math.min(1.6, +(zoomLevel + 0.12).toFixed(2));
    applyTransform();
  });
  document.getElementById('zoomOutBtn').addEventListener('click', () => {
    zoomLevel = Math.max(0.6, +(zoomLevel - 0.12).toFixed(2));
    applyTransform();
  });
  document.getElementById('zoomResetBtn').addEventListener('click', () => {
    zoomLevel = 0.88;
    applyTransform();
  });

  populateSectionSelect();
  renderChecklist();
  updateStats();
})();
