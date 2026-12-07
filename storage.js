// Persistent browser storage & workflow state engine for NxtGen Build
(() => {
  const STORAGE_KEY = 'nxtgen_pdi_v2';

  const defaultState = () => ({
    meta: {
      tower: 'TOWER A',
      flat: 'F05',
      date: new Date().toISOString().slice(0, 10),
      inspector: ''
    },
    items: {},        // { [sno]: { status: 'OK'|'NOK'|'NA'|'', remarks: '', snagId: '', location: '', photos: [dataUrl], qcStatus: 'Pending'|... } }
    submittedRooms: {}, // { [secId]: true }
    editingRooms: {},   // { [secId]: true }
    qcChecks: {},       // { [idx]: boolean }
    clearance: {
      handoverConfirmed: false,
      inspectorSign: '',
      customerSign: '',
      qcNotes: ''
    },
    lastSaved: null
  });

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return { ...defaultState(), ...parsed, meta: { ...defaultState().meta, ...(parsed.meta || {}) }, clearance: { ...defaultState().clearance, ...(parsed.clearance || {}) } };
      }
      // Migrate v1 state if present
      const v1 = localStorage.getItem('nxtgen_pdi_state');
      if (v1) {
        const old = JSON.parse(v1);
        const migrated = defaultState();
        migrated.items = old.items || {};
        migrated.qcChecks = old.qc || {};
        return migrated;
      }
    } catch (e) {
      console.warn('Failed to load saved inspection state:', e);
    }
    return defaultState();
  }

  function saveState(state) {
    state.lastSaved = new Date().toISOString();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return { ok: true, timestamp: state.lastSaved };
    } catch (e) {
      console.error('Storage quota exceeded or unavailable:', e);
      return { ok: false, error: e.message };
    }
  }

  function isSubmittedStatus(status) {
    return status === 'completed' || status === 'has-snags';
  }

  function getRawRoomStatus(sec, state) {
    const total = sec.items.length;
    let answered = 0;
    let ok = 0, nok = 0, na = 0, unresolvedNok = 0;
    sec.items.forEach(item => {
      const entry = state.items[item.sno];
      const st = entry?.status;
      if (st === 'OK') { ok++; answered++; }
      else if (st === 'NOK') {
        nok++;
        answered++;
        if (entry.qcStatus !== 'Closed by QC') unresolvedNok++;
      }
      else if (st === 'NA') { na++; answered++; }
    });

    const isSubmitted = !!state.submittedRooms[sec.id];
    const isEditing = !!state.editingRooms[sec.id];
    const isAllAnswered = answered === total && total > 0;

    let status = 'not-started';
    if (isEditing) {
      status = 'editing';
    } else if (isSubmitted && isAllAnswered) {
      status = unresolvedNok > 0 ? 'has-snags' : 'completed';
    } else if (answered > 0) {
      status = unresolvedNok > 0 ? 'has-snags' : 'in-progress';
    }

    return { status, answered, total, ok, nok, na, unresolvedNok };
  }

  function getRoomStatus(sec, state) {
    const raw = getRawRoomStatus(sec, state);
    const allSecs = (typeof window !== 'undefined' && window.CHECKLIST_SECTIONS) || [];
    const idx = allSecs.findIndex(s => s.id === sec.id);
    if (idx > 0 && isSubmittedStatus(raw.status)) {
      for (let i = 0; i < idx; i++) {
        if (!isSubmittedStatus(getRawRoomStatus(allSecs[i], state).status)) {
          return { ...raw, status: raw.answered > 0 ? (raw.unresolvedNok > 0 ? 'has-snags' : 'in-progress') : 'not-started' };
        }
      }
    }
    return raw;
  }

  function getNextRecommendedSection(sections, state) {
    for (const sec of sections) {
      const info = getRoomStatus(sec, state);
      if (!state.submittedRooms[sec.id] || info.answered < info.total) return sec;
    }
    return null;
  }

  function isRoomUnlocked(sec, sections, state) {
    const info = getRoomStatus(sec, state);
    if (isSubmittedStatus(info.status) || info.status === 'editing') return true;
    const nextSec = getNextRecommendedSection(sections, state);
    return !nextSec || nextSec.id === sec.id;
  }

  function computeDashboardStats(sections, state) {
    let totalPoints = 0, answered = 0, ok = 0, nok = 0, na = 0;
    let completedRooms = 0, inProgressRooms = 0, notStartedRooms = 0;

    sections.forEach(sec => {
      totalPoints += sec.items.length;
      const r = getRoomStatus(sec, state);
      answered += r.answered;
      ok += r.ok;
      nok += r.nok;
      na += r.na;
      if (isSubmittedStatus(r.status) && state.submittedRooms[sec.id] && r.answered === r.total) completedRooms++;
      else if (r.answered > 0 || r.status === 'editing') inProgressRooms++;
      else notStartedRooms++;
    });

    const remaining = totalPoints - answered;
    const percent = totalPoints ? Math.round((answered / totalPoints) * 100) : 0;
    const allCompleted = completedRooms === sections.length && sections.length > 0;

    return {
      totalPoints,
      answered,
      ok,
      nok,
      na,
      remaining,
      completedRooms,
      inProgressRooms,
      notStartedRooms,
      percent,
      allCompleted
    };
  }

  function compressImageFile(file, maxDim = 900, quality = 0.72) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = reject;
        img.src = ev.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function resetState() {
    const fresh = defaultState();
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem('nxtgen_pdi_state');
    } catch (e) { /* ignore */ }
    saveState(fresh);
    return fresh;
  }

  window.PDIStorage = {
    loadState,
    saveState,
    resetState,
    getRoomStatus,
    getNextRecommendedSection,
    isRoomUnlocked,
    computeDashboardStats,
    compressImageFile
  };
})();
