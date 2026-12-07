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

  // Optional Project Metadata Inputs (null-safe when hidden from topbar)
  const towerSelect = document.getElementById('towerSelect');
  const flatInput = document.getElementById('flatInput');
  const dateInput = document.getElementById('dateInput');
  const inspectorInput = document.getElementById('inspectorInput');
  const saveIndicator = document.getElementById('saveIndicator');

  if (towerSelect) towerSelect.value = state.meta.tower || 'TOWER A';
  if (flatInput) flatInput.value = state.meta.flat || 'F05';
  if (dateInput) dateInput.value = state.meta.date || new Date().toISOString().slice(0, 10);
  if (inspectorInput) inspectorInput.value = state.meta.inspector || '';

  function persist() {
    const res = Storage.saveState(state);
    if (!saveIndicator) return;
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

  [towerSelect, flatInput, dateInput, inspectorInput].filter(Boolean).forEach(el => {
    el.addEventListener('input', () => {
      if (towerSelect) state.meta.tower = towerSelect.value;
      if (flatInput) state.meta.flat = flatInput.value.trim();
      if (dateInput) state.meta.date = dateInput.value;
      if (inspectorInput) state.meta.inspector = inspectorInput.value.trim();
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

  // Called by Building3D when user clicks a room or its Open Inspection button in 3D or 2D
  window.onRoomSelected = secId => {
    openInspectionModal(secId);
  };

  function openInspectionModal(secId) {
    const sec = sections.find(s => s.id === secId);
    if (!sec) return;
    if (!Storage.isRoomUnlocked(sec, sections, state)) {
      const nextSec = Storage.getNextRecommendedSection(sections, state);
      showToast(`Sequential order required: complete ${nextSec ? `${nextSec.number}. ${nextSec.title}` : 'the current room'} first.`);
      return;
    }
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
      const entry = state.items[item.sno] || { status: '', remarks: '', snagId: '', location: '', qcStatus: 'Pending' };
      const isNok = entry.status === 'NOK';

      return `
        <div class="item-card ${entry.status ? 'status-' + entry.status.toLowerCase() : ''}" id="card-${item.sno}">
          <div class="item-top">
            <div>
              <div class="item-title"><span class="item-num">#${item.sno}</span> ${escapeAttr(item.point)}</div>
              <div class="item-criteria">${escapeAttr(item.criteria)}</div>
            </div>
            <div class="status-pills segmented-toggle">
              <button type="button" class="pill ok ${entry.status === 'OK' ? 'active' : ''}" data-sno="${item.sno}" data-status="OK" title="OK — Accepted">OK</button>
              <button type="button" class="pill nok ${entry.status === 'NOK' ? 'active' : ''}" data-sno="${item.sno}" data-status="NOK" title="NOK — Not OK">NOK</button>
              <button type="button" class="pill na ${entry.status === 'NA' ? 'active' : ''}" data-sno="${item.sno}" data-status="NA" title="NA — Not Applicable">NA</button>
            </div>
          </div>

          ${isNok ? `
          <div class="snag-details-box ${entry.remarks?.trim() ? 'is-filled' : ''}">
            <input class="nok-comment-input ${entry.remarks?.trim() ? 'is-filled' : ''}" type="text" placeholder="Comment required: describe what needs to be fixed..." value="${escapeAttr(entry.remarks)}" data-field="remarks" data-sno="${item.sno}" />
          </div>` : ''}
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
      if (!state.items[sno]) state.items[sno] = { status: '', remarks: '', snagId: '', location: '', qcStatus: 'Pending' };
      state.items[sno].status = state.items[sno].status === status ? '' : status;
      if (state.items[sno].status === 'NOK' && !state.items[sno].snagId) {
        state.items[sno].snagId = nextSnagId(sno);
      }
      persist();
      const sec = sections.find(s => s.id === activeSecId);
      if (sec) renderModalChecklist(sec);
      refreshAll();
    }
  });

  checklistEl.addEventListener('input', e => {
    const sno = Number(e.target.dataset.sno);
    const field = e.target.dataset.field;
    if (!sno || !field) return;
    if (!state.items[sno]) state.items[sno] = { status: '', remarks: '', snagId: '', location: '', qcStatus: 'Pending' };
    state.items[sno][field] = e.target.value;
    if (field === 'remarks') {
      const filled = e.target.value.trim().length > 0;
      e.target.classList.toggle('is-filled', filled);
      e.target.closest('.snag-details-box')?.classList.toggle('is-filled', filled);
      if (filled) document.getElementById(`card-${sno}`)?.classList.remove('missing-highlight');
    }
    persist();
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
      } else if (entry.status === 'NOK' && !entry.remarks?.trim()) {
        invalidNok.push(item.sno);
        card?.classList.add('missing-highlight');
      }
    });

    if (missing.length || invalidNok.length) {
      const msgs = [];
      if (missing.length) msgs.push(`Select OK, NOK, or NA for item(s): #${missing.slice(0, 5).join(', #')}${missing.length > 5 ? '...' : ''}`);
      if (invalidNok.length) msgs.push(`Add a comment describing the fix needed for NOK item(s): #${invalidNok.join(', #')}`);
      alertBox.textContent = msgs.join(' · ');
      alertBox.classList.remove('hidden');
      document.getElementById(`card-${missing[0] || invalidNok[0]}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    state.submittedRooms[sec.id] = true;
    delete state.editingRooms[sec.id];
    persist();

    document.getElementById('roomModal').classList.add('hidden');
    refreshAll();
    window.NxtGenAuth?.trackUsage('room_submitted');

    const nextSec = Storage.getNextRecommendedSection(sections, state);
    if (nextSec) {
      showToast(`${sec.title} completed! Next recommended: ${nextSec.number}. ${nextSec.title}`);
    } else {
      showToast('All 12 inspection sections completed! Your final PDF report is ready.');
    }
  });

  document.getElementById('markAllOkBtn').addEventListener('click', () => {
    const sec = sections.find(s => s.id === activeSecId);
    if (!sec) return;
    sec.items.forEach(item => {
      const existing = state.items[item.sno];
      if (!existing || !existing.status) {
        state.items[item.sno] = { status: 'OK', remarks: '', snagId: '', location: '', qcStatus: 'Pending' };
      }
    });
    persist();
    renderModalChecklist(sec);
    refreshAll();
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
      return `
        <tr>
          <td><strong>${escapeAttr(id)}</strong></td>
          <td>${escapeAttr(s.sec.title)}</td>
          <td>#${s.item.sno} ${escapeAttr(s.item.point)}</td>
          <td>${escapeAttr(s.entry.location) || '—'}</td>
          <td>${escapeAttr(s.entry.remarks) || '—'}</td>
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
    }).join('') : '<tr><td colspan="6" style="text-align:center;color:#64748b;">No snags logged yet. Select NOK on any inspection point to log a snag.</td></tr>';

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
    const unlockedMap = {};
    sections.forEach(sec => {
      const r = Storage.getRoomStatus(sec, state);
      unlockedMap[sec.id] = Storage.isRoomUnlocked(sec, sections, state);
      window.Building3D?.setRoomStatus(sec.id, r.status);
      const stat3d = document.getElementById(`stat-${sec.id}`);
      const stat2d = document.getElementById(`stat2d-${sec.id}`);
      const statText = unlockedMap[sec.id]
        ? `${r.answered}/${r.total}${r.unresolvedNok > 0 ? ` · ${r.unresolvedNok} NOK` : ''}`
        : `${r.answered}/${r.total} 🔒`;
      if (stat3d) stat3d.textContent = statText;
      if (stat2d) stat2d.textContent = statText;
    });
    window.Building3D?.setUnlockedRooms(unlockedMap);
    window.Building3D?.setRecommended(nextSec ? nextSec.id : null);

    // Next recommended indicator
    document.getElementById('nextRoomPrompt').textContent = nextSec
      ? `Next recommended: ${nextSec.number}. ${nextSec.title}`
      : 'All 12 rooms completed — Ready for Final QC & PDF';

    // Mobile quick-pick chips
    document.getElementById('mobileRoomList').innerHTML = sections.map(sec => {
      const r = Storage.getRoomStatus(sec, state);
      const unlocked = unlockedMap[sec.id];
      const recCls = nextSec && nextSec.id === sec.id ? 'recommended' : '';
      const lockCls = unlocked ? '' : 'locked';
      const lockIcon = unlocked ? '' : '🔒 ';
      return `<button type="button" class="room-chip-btn ${r.status} ${recCls} ${lockCls}" data-chip-sec="${sec.id}">${lockIcon}${sec.number}. ${escapeAttr(sec.title)} (${r.answered}/${r.total})</button>`;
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
      window.NxtGenAuth?.trackUsage('pdf_export');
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

  function handleResetAll() {
    if (!window.confirm('Reset all inspection responses, snags, and QC clearance back to zero?')) return;
    state = Storage.resetState();
    if (towerSelect) towerSelect.value = state.meta.tower;
    if (flatInput) flatInput.value = state.meta.flat;
    if (dateInput) dateInput.value = state.meta.date;
    if (inspectorInput) inspectorInput.value = state.meta.inspector;
    document.getElementById('roomModal').classList.add('hidden');
    window.Building3D?.setViewMode(document.getElementById('viewModeSelect')?.value || '3d');
    refreshAll();
    showToast('All inspection data has been reset. Start from 1. ENTRANCE / MAIN DOOR.');
  }

  document.getElementById('resetAllBtn')?.addEventListener('click', handleResetAll);
  document.getElementById('diagramResetBtn')?.addEventListener('click', handleResetAll);

  window.NxtGenApp = {
    getStats: () => Storage.computeDashboardStats(sections, state)
  };

  refreshAll();
})();
