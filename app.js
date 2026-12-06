(() => {
  const sections = window.CHECKLIST_SECTIONS || [];
  const Storage = window.PDIStorage;
  let state = Storage.loadState();
  let activeSecId = null;
  let currentPdf = null;
  let currentPdfUrl = null;

  const qcPoints = [
    'All applicable inspection points checked',
    'All identified snags rectified and physically verified by QC',
    'QC re-inspection completed',
    'MEP functional tests completed and records verified',
    'Toilet grid ceilings and service boxing checked',
    'Final cleaning completed',
    'Flat ready for handover within approved project scope'
  ];

  // Bind Project Metadata Inputs
  const towerSelect = document.getElementById('towerSelect');
  const flatInput = document.getElementById('flatInput');
  const dateInput = document.getElementById('dateInput');
  const inspectorInput = document.getElementById('inspectorInput');
  const saveIndicator = document.getElementById('saveIndicator');

  towerSelect.value = state.meta.tower || 'TOWER A';
  flatInput.value = state.meta.flat || 'F05';
  dateInput.value = state.meta.date || new Date().toISOString().slice(0, 10);
  inspectorInput.value = state.meta.inspector || '';

  function persist() {
    const res = Storage.saveState(state);
    if (res.ok) {
      const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      saveIndicator.textContent = `Saved ${t}`;
      saveIndicator.style.background = '';
      saveIndicator.style.color = '';
    } else {
      saveIndicator.textContent = 'Storage Full';
      saveIndicator.style.background = '#fee2e2';
      saveIndicator.style.color = '#b91c1c';
    }
  }

  [towerSelect, flatInput, dateInput, inspectorInput].forEach(el => {
    el.addEventListener('input', () => {
      state.meta.tower = towerSelect.value;
      state.meta.flat = flatInput.value.trim();
      state.meta.date = dateInput.value;
      state.meta.inspector = inspectorInput.value.trim();
      persist();
      renderSnagRegister();
    });
  });

  function showToast(msg) {
    const toast = document.getElementById('toastBanner');
    toast.textContent = msg;
    toast.classList.remove('hidden');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => toast.classList.add('hidden'), 4500);
  }

  function escapeAttr(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  }

  function nextSnagId(sno) {
    const t = (state.meta.tower || 'TOWER A').replace('TOWER ', 'T');
    const f = state.meta.flat || 'F05';
    return `${t}-${f}-${String(sno).padStart(3, '0')}`;
  }

  // Called by Building3D when user clicks a room in 3D or 2D
  window.onRoomSelected = secId => {
    const sec = sections.find(s => s.id === secId);
    if (!sec) return;
    activeSecId = secId;
    const r = Storage.getRoomStatus(sec, state);

    const card = document.getElementById('roomInfoCard');
    document.getElementById('infoCardTitle').textContent = `${sec.number}. ${sec.title}`;
    const chip = document.getElementById('infoCardStatus');
    chip.textContent = r.status.replace('-', ' ');
    chip.className = `status-chip ${r.status}`;
    document.getElementById('infoCardProgress').textContent = `${r.answered} / ${r.total} items inspected (${r.ok} OK · ${r.nok} NOK · ${r.na} NA)`;
    card.classList.remove('hidden');
  };

  document.getElementById('infoCardOpenBtn').addEventListener('click', () => {
    if (activeSecId) openInspectionModal(activeSecId);
  });
  document.getElementById('infoCardCloseBtn').addEventListener('click', () => {
    document.getElementById('roomInfoCard').classList.add('hidden');
    window.Building3D?.setViewMode('dollhouse');
  });

  function openInspectionModal(secId) {
    const sec = sections.find(s => s.id === secId);
    if (!sec) return;
    activeSecId = secId;

    // If already submitted/completed, mark as EDITING while reopened
    const info = Storage.getRoomStatus(sec, state);
    if (info.status === 'completed' || state.submittedRooms[secId]) {
      state.editingRooms[secId] = true;
      persist();
      refreshAll();
    }

    document.getElementById('modalValidationAlert').classList.add('hidden');
    renderModalChecklist(sec);
    document.getElementById('roomModal').classList.remove('hidden');
  }

  function closeInspectionModal() {
    if (activeSecId && state.editingRooms[activeSecId]) {
      const sec = sections.find(s => s.id === activeSecId);
      const info = sec ? Storage.getRoomStatus({ ...sec }, { ...state, editingRooms: {} }) : null;
      if (info && info.answered === info.total && state.submittedRooms[activeSecId]) {
        delete state.editingRooms[activeSecId];
        persist();
      }
    }
    document.getElementById('roomModal').classList.add('hidden');
    refreshAll();
  }

  function renderModalChecklist(sec) {
    const info = Storage.getRoomStatus(sec, state);
    document.getElementById('activeSectionTitle').textContent = `${sec.number}. ${sec.title}`;
    const badge = document.getElementById('modalRoomBadge');
    badge.textContent = info.status.replace('-', ' ');
    badge.className = `status-chip ${info.status}`;
    document.getElementById('modalProgressText').textContent = `${info.answered} of ${info.total} answered`;

    const container = document.getElementById('checklistItems');
    container.innerHTML = sec.items.map(item => {
      const entry = state.items[item.sno] || { status: '', remarks: '', snagId: '', location: '', photos: [], qcStatus: 'Pending' };
      const isNok = entry.status === 'NOK';
      const thumbs = (entry.photos || []).map((p, idx) => `
        <div class="thumb-wrap">
          <img src="${p}" alt="Snag photo ${idx + 1}" />
          <button type="button" class="thumb-remove" data-remove-photo="${item.sno}:${idx}" title="Remove photo">&times;</button>
        </div>
      `).join('');

      return `
        <div class="item-card" id="card-${item.sno}">
          <div class="item-top">
            <div>
              <div class="item-title">#${item.sno} · ${escapeAttr(item.point)}</div>
              <div class="item-criteria">${escapeAttr(item.criteria)}</div>
            </div>
            <div class="status-pills">
              <button type="button" class="pill ok ${entry.status === 'OK' ? 'active' : ''}" data-sno="${item.sno}" data-status="OK">OK</button>
              <button type="button" class="pill nok ${entry.status === 'NOK' ? 'active' : ''}" data-sno="${item.sno}" data-status="NOK">NOK</button>
              <button type="button" class="pill na ${entry.status === 'NA' ? 'active' : ''}" data-sno="${item.sno}" data-status="NA">NA</button>
            </div>
          </div>

          <div class="remarks-row">
            <input type="text" placeholder="Remarks (optional for OK/NA, required for NOK)..." value="${escapeAttr(entry.remarks)}" data-field="remarks" data-sno="${item.sno}" />
          </div>

          <div class="snag-details-box ${isNok ? '' : 'hidden'}">
            <div class="snag-grid">
              <input type="text" placeholder="Snag ID (e.g. TA-F05-001)" value="${escapeAttr(entry.snagId || nextSnagId(item.sno))}" data-field="snagId" data-sno="${item.sno}" />
              <input type="text" placeholder="Exact Location (e.g. North wall near window)" value="${escapeAttr(entry.location)}" data-field="location" data-sno="${item.sno}" />
            </div>
            <div class="photo-row">
              <label class="photo-upload-label">
                + Attach Snag Photo
                <input type="file" accept="image/*" capture="environment" data-photo-sno="${item.sno}" />
              </label>
              <div class="photo-thumbs">${thumbs}</div>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  // Modal Checklist Event Delegation
  const checklistEl = document.getElementById('checklistItems');
  checklistEl.addEventListener('click', e => {
    const pill = e.target.closest('.pill');
    if (pill) {
      const sno = Number(pill.dataset.sno);
      const status = pill.dataset.status;
      if (!state.items[sno]) state.items[sno] = { status: '', remarks: '', snagId: '', location: '', photos: [], qcStatus: 'Pending' };
      state.items[sno].status = state.items[sno].status === status ? '' : status;
      if (state.items[sno].status === 'NOK' && !state.items[sno].snagId) {
        state.items[sno].snagId = nextSnagId(sno);
      }
      persist();
      const sec = sections.find(s => s.id === activeSecId);
      if (sec) renderModalChecklist(sec);
      refreshAll();
      return;
    }

    const rem = e.target.closest('.thumb-remove');
    if (rem) {
      const [sno, idx] = rem.dataset.removePhoto.split(':').map(Number);
      if (state.items[sno]?.photos) {
        state.items[sno].photos.splice(idx, 1);
        persist();
        const sec = sections.find(s => s.id === activeSecId);
        if (sec) renderModalChecklist(sec);
      }
    }
  });

  checklistEl.addEventListener('input', e => {
    const sno = Number(e.target.dataset.sno);
    const field = e.target.dataset.field;
    if (!sno || !field) return;
    if (!state.items[sno]) state.items[sno] = { status: '', remarks: '', snagId: '', location: '', photos: [], qcStatus: 'Pending' };
    state.items[sno][field] = e.target.value;
    persist();
  });

  checklistEl.addEventListener('change', async e => {
    const sno = Number(e.target.dataset.photoSno);
    if (!sno || !e.target.files?.[0]) return;
    try {
      const compressed = await Storage.compressImageFile(e.target.files[0]);
      if (!state.items[sno]) state.items[sno] = { status: 'NOK', remarks: '', snagId: nextSnagId(sno), location: '', photos: [], qcStatus: 'Pending' };
      if (!state.items[sno].photos) state.items[sno].photos = [];
      state.items[sno].photos.push(compressed);
      persist();
      const sec = sections.find(s => s.id === activeSecId);
      if (sec) renderModalChecklist(sec);
    } catch (err) {
      showToast('Could not process photo attachment.');
    }
  });

  // Submit Inspection (One-Room-at-a-Time Guided Workflow)
  document.getElementById('submitRoomBtn').addEventListener('click', () => {
    const sec = sections.find(s => s.id === activeSecId);
    if (!sec) return;
    const alertBox = document.getElementById('modalValidationAlert');
    const missing = [];
    const invalidNok = [];

    sec.items.forEach(item => {
      const entry = state.items[item.sno];
      const card = document.getElementById(`card-${item.sno}`);
      card?.classList.remove('missing-highlight');

      if (!entry || !entry.status) {
        missing.push(item.sno);
        card?.classList.add('missing-highlight');
      } else if (entry.status === 'NOK' && !entry.remarks?.trim() && !entry.location?.trim()) {
        invalidNok.push(item.sno);
        card?.classList.add('missing-highlight');
      }
    });

    if (missing.length || invalidNok.length) {
      const msgs = [];
      if (missing.length) msgs.push(`Select OK / NOK / NA for item(s): #${missing.slice(0, 5).join(', #')}${missing.length > 5 ? '...' : ''}`);
      if (invalidNok.length) msgs.push(`Add Exact Location or Remarks for NOK item(s): #${invalidNok.join(', #')}`);
      alertBox.textContent = msgs.join(' · ');
      alertBox.classList.remove('hidden');
      document.getElementById(`card-${missing[0] || invalidNok[0]}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    state.submittedRooms[sec.id] = true;
    delete state.editingRooms[sec.id];
    persist();

    document.getElementById('roomModal').classList.add('hidden');
    document.getElementById('roomInfoCard').classList.add('hidden');
    window.Building3D?.setViewMode('dollhouse');
    refreshAll();

    const nextSec = Storage.getNextRecommendedSection(sections, state);
    if (nextSec) {
      showToast(`${sec.title} completed! Next recommended: ${nextSec.number}. ${nextSec.title}`);
    } else {
      showToast('All 12 inspection sections completed! Your final PDF report is ready.');
    }
  });

  document.getElementById('closeModalBtn').addEventListener('click', closeInspectionModal);
  document.getElementById('cancelModalBtn').addEventListener('click', closeInspectionModal);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !document.getElementById('roomModal').classList.contains('hidden')) {
      closeInspectionModal();
    }
  });

  document.getElementById('openRecommendedBtn').addEventListener('click', () => {
    const nextSec = Storage.getNextRecommendedSection(sections, state) || sections[0];
    if (nextSec) {
      window.Building3D?.selectRoom(nextSec.id);
      openInspectionModal(nextSec.id);
    }
  });

  function renderSnagRegister() {
    const tbody = document.getElementById('snagTableBody');
    const snags = [];
    sections.forEach(sec => {
      sec.items.forEach(item => {
        const entry = state.items[item.sno];
        if (entry && entry.status === 'NOK') snags.push({ sec, item, entry });
      });
    });

    let closed = 0;
    tbody.innerHTML = snags.length ? snags.map(s => {
      const id = s.entry.snagId || nextSnagId(s.item.sno);
      const qcStatus = s.entry.qcStatus || 'Pending';
      if (qcStatus === 'Closed by QC') closed++;
      const photoBadge = s.entry.photos?.length ? `${s.entry.photos.length} photo(s)` : '—';
      return `
        <tr>
          <td><strong>${escapeAttr(id)}</strong></td>
          <td>${escapeAttr(s.sec.title)}</td>
          <td>#${s.item.sno} ${escapeAttr(s.item.point)}</td>
          <td>${escapeAttr(s.entry.location) || '—'}</td>
          <td>${escapeAttr(s.entry.remarks) || '—'}</td>
          <td>${photoBadge}</td>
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
    }).join('') : '<tr><td colspan="7" style="text-align:center;color:#64748b;">No snags logged yet. Select NOK on any inspection point to log a snag.</td></tr>';

    document.getElementById('snagCountTab').textContent = snags.length;
    document.getElementById('qcClosed').textContent = closed;
    document.getElementById('qcPending').textContent = snags.length - closed;
    return { totalSnags: snags.length, unresolvedSnags: snags.length - closed };
  }

  document.getElementById('snagTableBody').addEventListener('change', e => {
    const sno = Number(e.target.dataset.qcSno);
    if (!sno || !state.items[sno]) return;
    state.items[sno].qcStatus = e.target.value;
    persist();
    refreshAll();
  });

  function renderClearanceTab(stats, snagSummary) {
    document.getElementById('inspectionGateStatus').textContent = stats.allCompleted ? 'Inspection Completed' : `In Progress (${stats.completedRooms}/${sections.length} rooms)`;

    const handoverEl = document.getElementById('handoverGateStatus');
    const canClear = stats.allCompleted && snagSummary.unresolvedSnags === 0 && state.clearance.handoverConfirmed;
    handoverEl.textContent = canClear ? 'Property Cleared for Handover' : 'Not Cleared';
    handoverEl.style.color = canClear ? 'var(--ok)' : 'var(--nok)';

    document.getElementById('roomSummaryList').innerHTML = sections.map(sec => {
      const r = Storage.getRoomStatus(sec, state);
      return `
        <div class="room-sum-card">
          <span>${sec.number}. ${escapeAttr(sec.title)}</span>
          <span class="status-chip ${r.status}">${r.answered}/${r.total}</span>
        </div>
      `;
    }).join('');

    document.getElementById('qcChecklist').innerHTML = qcPoints.map((pt, i) => `
      <label class="item-card" style="display:flex;align-items:center;gap:10px;cursor:pointer;">
        <input type="checkbox" data-qc-idx="${i}" ${state.qcChecks[i] ? 'checked' : ''} />
        <span>${pt}</span>
      </label>
    `).join('');

    document.getElementById('inspectorSignInput').value = state.clearance.inspectorSign || '';
    document.getElementById('customerSignInput').value = state.clearance.customerSign || '';
    document.getElementById('confirmHandoverCheckbox').checked = !!state.clearance.handoverConfirmed;

    const noteEl = document.getElementById('handoverValidationMsg');
    if (!stats.allCompleted) {
      noteEl.textContent = 'Complete all 12 inspection sections before final handover clearance.';
    } else if (snagSummary.unresolvedSnags > 0) {
      noteEl.textContent = `${snagSummary.unresolvedSnags} unresolved snag(s) must be closed by QC before handover clearance.`;
    } else {
      noteEl.textContent = '';
    }
  }

  document.getElementById('qcChecklist').addEventListener('change', e => {
    const idx = e.target.dataset.qcIdx;
    if (idx === undefined) return;
    state.qcChecks[idx] = e.target.checked;
    persist();
  });

  document.getElementById('inspectorSignInput').addEventListener('input', e => {
    state.clearance.inspectorSign = e.target.value;
    persist();
  });
  document.getElementById('customerSignInput').addEventListener('input', e => {
    state.clearance.customerSign = e.target.value;
    persist();
  });
  document.getElementById('confirmHandoverCheckbox').addEventListener('change', e => {
    const stats = Storage.computeDashboardStats(sections, state);
    const snags = renderSnagRegister();
    if (e.target.checked && (!stats.allCompleted || snags.unresolvedSnags > 0)) {
      e.target.checked = false;
      showToast('Cannot clear for handover until all rooms are completed and all snags are Closed by QC.');
      return;
    }
    state.clearance.handoverConfirmed = e.target.checked;
    persist();
    refreshAll();
  });

  function refreshAll() {
    const stats = Storage.computeDashboardStats(sections, state);
    const nextSec = Storage.getNextRecommendedSection(sections, state);

    // Update 3D / 2D room visuals & labels
    sections.forEach(sec => {
      const r = Storage.getRoomStatus(sec, state);
      window.Building3D?.setRoomStatus(sec.id, r.status);
      const stat3d = document.getElementById(`stat-${sec.id}`);
      const stat2d = document.getElementById(`stat2d-${sec.id}`);
      if (stat3d) stat3d.textContent = `${r.answered}/${r.total}`;
      if (stat2d) stat2d.textContent = `${r.answered}/${r.total}`;
    });
    window.Building3D?.setRecommended(nextSec ? nextSec.id : null);

    // Next recommended indicator
    document.getElementById('nextRoomPrompt').textContent = nextSec
      ? `Next recommended: ${nextSec.number}. ${nextSec.title}`
      : 'All 12 rooms completed — Ready for Final QC & PDF';

    // Mobile quick-pick chips
    document.getElementById('mobileRoomList').innerHTML = sections.map(sec => {
      const r = Storage.getRoomStatus(sec, state);
      const recCls = nextSec && nextSec.id === sec.id ? 'recommended' : '';
      return `<button type="button" class="room-chip-btn ${r.status} ${recCls}" data-chip-sec="${sec.id}">${sec.number}. ${escapeAttr(sec.title)} (${r.answered}/${r.total})</button>`;
    }).join('');

    // Dashboard metrics & progress bar
    document.getElementById('sumTotal').textContent = stats.totalPoints;
    document.getElementById('sumAnswered').textContent = stats.answered;
    document.getElementById('sumOk').textContent = stats.ok;
    document.getElementById('sumNok').textContent = stats.nok;
    document.getElementById('sumNa').textContent = stats.na;
    document.getElementById('sumRemaining').textContent = stats.remaining;
    document.getElementById('sumRoomsDone').textContent = stats.completedRooms;
    document.getElementById('sumRoomsProg').textContent = stats.inProgressRooms;
    document.getElementById('sumRoomsNot').textContent = stats.notStartedRooms;
    document.getElementById('progressPercentLabel').textContent = `${stats.percent}% (${stats.answered} / ${stats.totalPoints})`;
    document.getElementById('progressBarFill').style.width = `${stats.percent}%`;

    // Completion Banner
    document.getElementById('completionBanner').classList.toggle('hidden', !stats.allCompleted);

    const snagSummary = renderSnagRegister();
    renderClearanceTab(stats, snagSummary);
  }

  document.getElementById('mobileRoomList').addEventListener('click', e => {
    const btn = e.target.closest('.room-chip-btn');
    if (!btn) return;
    const secId = btn.dataset.chipSec;
    window.Building3D?.selectRoom(secId);
    openInspectionModal(secId);
  });

  // Tab Switching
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

  // PDF Generation & Preview Modal
  async function openPdfModal() {
    try {
      const { doc, filename } = await window.PDFReport.buildPdfDoc(sections, state);
      currentPdf = { doc, filename };
      const blob = doc.output('blob');
      if (currentPdfUrl) URL.revokeObjectURL(currentPdfUrl);
      currentPdfUrl = URL.createObjectURL(blob);
      document.getElementById('pdfPreviewFrame').src = currentPdfUrl;
      document.getElementById('pdfModal').classList.remove('hidden');
    } catch (err) {
      showToast(err.message || 'Unable to generate PDF; falling back to browser print.');
      window.print();
    }
  }

  ['exportPdfTopBtn', 'bannerGeneratePdfBtn', 'clearancePdfBtn'].forEach(id => {
    document.getElementById(id)?.addEventListener('click', openPdfModal);
  });

  document.getElementById('pdfDownloadBtn').addEventListener('click', () => {
    if (currentPdf) currentPdf.doc.save(currentPdf.filename);
  });
  document.getElementById('pdfPrintBtn').addEventListener('click', () => {
    const frame = document.getElementById('pdfPreviewFrame');
    frame?.contentWindow?.focus();
    frame?.contentWindow?.print();
  });
  document.getElementById('pdfShareBtn').addEventListener('click', async () => {
    if (!currentPdf) return;
    const blob = currentPdf.doc.output('blob');
    const file = new File([blob], currentPdf.filename, { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ title: 'NxtGen Build Inspection Report', files: [file] });
      } catch (e) { /* cancelled */ }
    } else {
      showToast('Native file sharing is not supported in this browser; please use Download PDF.');
    }
  });
  document.getElementById('pdfCloseBtn').addEventListener('click', () => {
    document.getElementById('pdfModal').classList.add('hidden');
  });

  refreshAll();
})();
