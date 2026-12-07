import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAnalytics, isSupported as isAnalyticsSupported } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-analytics.js';
import {
  getAuth,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  initializeFirestore,
  collection,
  addDoc,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
  increment
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyBrUctyM3AdoFcYYxN28dM1rkMi2Y5375s',
  authDomain: 'nxtgen-build.firebaseapp.com',
  projectId: 'nxtgen-build',
  storageBucket: 'nxtgen-build.firebasestorage.app',
  messagingSenderId: '119684731090',
  appId: '1:119684731090:web:a407e986ad602376421d0b',
  measurementId: 'G-5VNWHTTESV'
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

isAnalyticsSupported()
  .then(ok => {
    if (ok) getAnalytics(app);
  })
  .catch(() => {});

const APP_VERSION = '2.0';
let currentUser = null;
let syncedUidForPageLoad = null;
let explicitAuthInProgress = false;

const authGate = document.getElementById('authGate');
const authLoadingBox = document.getElementById('authLoadingBox');
const authCard = document.getElementById('authCard');
const appShell = document.getElementById('appShell');
const authGoogleBtn = document.getElementById('authGoogleBtn');
const authMessage = document.getElementById('authMessage');
const authUserBox = document.getElementById('authUserBox');
const authUserLabel = document.getElementById('authUserLabel');
const authSyncStatus = document.getElementById('authSyncStatus');
const signOutBtn = document.getElementById('signOutBtn');

function setAuthMessage(text, type = 'error') {
  if (!authMessage) return;
  if (!text) {
    authMessage.textContent = '';
    authMessage.className = 'auth-message hidden';
    return;
  }
  authMessage.textContent = text;
  authMessage.className = `auth-message ${type}`;
}

function setBusy(busy) {
  if (authGoogleBtn) authGoogleBtn.disabled = busy;
}

function friendlyAuthError(err) {
  const code = err?.code || '';
  const map = {
    'auth/too-many-requests': 'Too many attempts. Please wait a minute and try again.',
    'auth/popup-closed-by-user': 'Google sign-in popup was closed before completing.',
    'auth/cancelled-popup-request': 'Sign-in was cancelled. Click Continue with Google to retry.',
    'auth/unauthorized-domain': 'This domain is not authorized in Firebase Authentication settings.',
    'auth/network-request-failed': 'Network error. Check your internet connection and retry.'
  };
  return map[code] || err?.message || 'Google sign-in failed. Please try again.';
}

function getClampedAppStats() {
  try {
    const raw = window.NxtGenApp?.getStats?.() || {};
    const clampInt = (v, min, max) => {
      const n = Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : 0;
      return Math.min(max, Math.max(min, n));
    };
    return {
      answeredCount: clampInt(raw.answered, 0, 171),
      completedRoomsCount: clampInt(raw.completedRooms, 0, 12),
      nokCount: clampInt(raw.nok, 0, 171)
    };
  } catch (e) {
    return { answeredCount: 0, completedRoomsCount: 0, nokCount: 0 };
  }
}

function sanitizeProviders(user) {
  const list = (user.providerData || [])
    .map(p => String(p?.providerId || '').trim().slice(0, 64))
    .filter(Boolean);
  return list.slice(0, 5);
}

function setSyncStatus(text, state = '') {
  if (!authSyncStatus) return;
  authSyncStatus.textContent = text;
  authSyncStatus.className = `auth-sync-status ${state}`.trim();
}

function notifySyncError(label, err) {
  const code = err?.code || '';
  const msg = err?.message || String(err);
  console.warn(`[NxtGenAuth] ${label} failed:`, code, msg);
  setSyncStatus(code || 'sync err', 'error');
  const toast = document.getElementById('toastBanner');
  if (toast) {
    toast.textContent = `Firestore ${label} error (${code || 'unknown'}): ${msg}`;
    toast.classList.remove('hidden');
  }
}

async function syncUserDoc(user, { isLogin = false, eventName = 'google_login', incrementPdf = false } = {}) {
  if (!user) return;
  setSyncStatus('Syncing…', 'pending');
  const stats = getClampedAppStats();
  const cleanEmail = String(user.email || '').trim().slice(0, 254);
  const rawName = user.displayName || (cleanEmail ? cleanEmail.split('@')[0] : 'Inspector');
  const cleanName = String(rawName).trim().slice(0, 120);
  const providers = sanitizeProviders(user);
  const safeEvent = String(eventName || 'activity').slice(0, 64);

  const userTask = (async () => {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email: cleanEmail,
        displayName: cleanName,
        providers,
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
        loginCount: 1,
        pdfExportCount: incrementPdf ? 1 : 0,
        answeredCount: stats.answeredCount,
        completedRoomsCount: stats.completedRoomsCount,
        nokCount: stats.nokCount,
        lastEvent: safeEvent,
        appVersion: APP_VERSION
      });
    } else {
      const updates = {
        email: cleanEmail,
        displayName: cleanName,
        providers,
        lastActiveAt: serverTimestamp(),
        answeredCount: stats.answeredCount,
        completedRoomsCount: stats.completedRoomsCount,
        nokCount: stats.nokCount,
        lastEvent: safeEvent,
        appVersion: APP_VERSION
      };
      if (isLogin) {
        updates.lastLoginAt = serverTimestamp();
        updates.loginCount = increment(1);
      }
      if (incrementPdf) {
        updates.pdfExportCount = increment(1);
      }
      await updateDoc(userRef, updates);
    }
  })();

  const tasks = [{ label: 'users sync', promise: userTask }];
  if (isLogin) {
    const localTime = new Date().toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'medium'
    }).slice(0, 64);
    tasks.push({
      label: 'loginLogs write',
      promise: addDoc(collection(db, 'loginLogs'), {
        uid: user.uid,
        email: cleanEmail,
        displayName: cleanName,
        provider: providers[0] || 'google.com',
        event: safeEvent,
        loginAt: serverTimestamp(),
        localTime,
        appVersion: APP_VERSION
      })
    });
  }

  const results = await Promise.allSettled(tasks.map(t => t.promise));
  let hasError = false;
  results.forEach((res, idx) => {
    if (res.status === 'rejected') {
      hasError = true;
      notifySyncError(tasks[idx].label, res.reason);
    }
  });
  if (!hasError) {
    setSyncStatus('Tracked ✓', 'ok');
  }
}

function showSignedInUI(user) {
  authGate?.classList.add('hidden');
  appShell?.classList.remove('hidden');
  if (authUserBox && authUserLabel) {
    const label = user.displayName || user.email || 'Signed In';
    authUserLabel.textContent = label;
    authUserLabel.title = user.email ? `${label} (${user.email})` : label;
    authUserBox.classList.remove('hidden');
  }
  requestAnimationFrame(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

function showSignedOutUI() {
  appShell?.classList.add('hidden');
  authUserBox?.classList.add('hidden');
  authGate?.classList.remove('hidden');
  authLoadingBox?.classList.add('hidden');
  authCard?.classList.remove('hidden');
}

authGoogleBtn?.addEventListener('click', async () => {
  setAuthMessage('');
  setBusy(true);
  explicitAuthInProgress = true;
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    syncedUidForPageLoad = cred.user.uid;
    await syncUserDoc(cred.user, { isLogin: true, eventName: 'google_login' });
  } catch (err) {
    if (err?.code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, googleProvider);
      return;
    }
    setAuthMessage(friendlyAuthError(err), 'error');
  } finally {
    explicitAuthInProgress = false;
    setBusy(false);
  }
});

signOutBtn?.addEventListener('click', async () => {
  try {
    syncedUidForPageLoad = null;
    await signOut(auth);
  } catch (err) {
    console.warn('[NxtGenAuth] Sign out failed:', err);
  }
});

getRedirectResult(auth).catch(err => {
  if (err) setAuthMessage(friendlyAuthError(err), 'error');
});

let authResolved = false;
const authSessionTimeout = setTimeout(() => {
  if (!authResolved) {
    showSignedOutUI();
  }
}, 3500);

onAuthStateChanged(auth, async user => {
  authResolved = true;
  clearTimeout(authSessionTimeout);
  currentUser = user;
  if (user) {
    showSignedInUI(user);
    if (!explicitAuthInProgress && syncedUidForPageLoad !== user.uid) {
      syncedUidForPageLoad = user.uid;
      await syncUserDoc(user, { isLogin: true, eventName: 'session_login' });
    }
  } else {
    syncedUidForPageLoad = null;
    showSignedOutUI();
  }
});

window.NxtGenAuth = {
  getUser: () => currentUser,
  trackUsage: (eventName, options = {}) => {
    if (!currentUser) return Promise.resolve();
    return syncUserDoc(currentUser, {
      isLogin: false,
      eventName,
      incrementPdf: eventName === 'pdf_export' || Boolean(options.incrementPdf)
    });
  }
};
