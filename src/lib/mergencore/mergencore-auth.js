/**
 * MergenCore Web Drop-In Auth SDK (Zero dependencies)
 * Canonical project: mergen-core
 * Strictly Monochrome Black & White Branding.
 */

export const MERGEN_CORE_CONFIG = {
  projectId: 'mergen-core',
  apiKey: 'AIzaSyCQGUBYFr3yF8QiKXeuiZH2PA0BtUP_AUs',
  portalUrl: 'https://mergen-core.web.app',
  firestoreBaseUrl: 'https://firestore.googleapis.com/v1/projects/mergen-core/databases/(default)/documents',
  authBaseUrl: 'https://identitytoolkit.googleapis.com/v1',
  tokenBaseUrl: 'https://securetoken.googleapis.com/v1',
};

export const MERGEN_RETICLE_SVG = `
<svg width="18" height="18" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <path d="M7 19V7H19M45 7H57V19M57 45V57H45M19 57H7V45" stroke="currentColor" stroke-width="3" stroke-linecap="square"/>
  <path d="M32 14L46 42L32 35L18 42L32 14Z" stroke="currentColor" stroke-width="3" stroke-linejoin="miter"/>
  <circle cx="32" cy="47" r="3.6" fill="currentColor"/>
</svg>`.trim();

export function normalizeHandle(raw) {
  return String(raw || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '');
}

export function isValidHandle(handle) {
  return /^[a-z0-9_]{3,24}$/.test(handle);
}

/**
 * Evaluates per-app device quota policy.
 * @param {Record<string, any>} existingDevices
 * @param {string} currentDeviceId
 * @param {number} maxDevices - 0 means unlimited
 */
export function enforceDevicePolicy(existingDevices, currentDeviceId, maxDevices = 0) {
  const devices = existingDevices && typeof existingDevices === 'object' ? existingDevices : {};
  if (Object.prototype.hasOwnProperty.call(devices, currentDeviceId)) {
    return { allowed: true, reason: 'existing_device' };
  }
  const limit = Number(maxDevices || 0);
  if (limit <= 0) {
    return { allowed: true, reason: 'unlimited' };
  }
  const activeCount = Object.keys(devices).length;
  if (activeCount < limit) {
    return { allowed: true, reason: 'slot_available' };
  }
  return {
    allowed: false,
    reason: 'quota_exceeded',
    activeCount,
    maxDevices: limit,
  };
}

export function toFirestoreValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (typeof value === 'string') return { stringValue: value };
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map((item) => toFirestoreValue(item)) } };
  }
  if (typeof value === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(value) };
}

export function fromFirestoreValue(val) {
  if (!val || typeof val !== 'object') return null;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    const arr = val.arrayValue?.values || [];
    return arr.map(fromFirestoreValue);
  }
  if ('mapValue' in val) {
    const out = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return null;
}

export function fromFirestoreDocument(doc) {
  const fields = doc?.fields || {};
  const out = {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = fromFirestoreValue(v);
  }
  return out;
}

function getOrCreateWebDeviceId() {
  try {
    const key = 'mergencore_sdk_device_id';
    const cur = localStorage.getItem(key);
    if (cur && cur.startsWith('WEB-')) return cur;
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    const id = `WEB-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
    localStorage.setItem(key, id);
    return id;
  } catch {
    return 'WEB-CLIENT01';
  }
}

async function resolveEmail(identifier) {
  const trimmed = String(identifier || '').trim();
  if (!trimmed) throw new Error('Kullanıcı adı veya e-posta giriniz.');
  if (trimmed.includes('@') && !trimmed.startsWith('@')) return trimmed;

  const handle = normalizeHandle(trimmed);
  if (!isValidHandle(handle)) throw new Error('Geçersiz @kullaniciadi formatı.');

  const resp = await fetch(`${MERGEN_CORE_CONFIG.firestoreBaseUrl}/usernames/${encodeURIComponent(handle)}`);
  if (!resp.ok) throw new Error(`@${handle} hesabı bulunamadı.`);
  const data = fromFirestoreDocument(await resp.json());
  if (!data.email) throw new Error(`@${handle} e-posta kaydı eksik.`);
  return data.email;
}

export async function loginWithMergenCore(identifier, password, options = {}) {
  const appId = options.appId || 'mergen_thirdparty_web';
  const appName = options.appName || appId;
  const maxDevices = Number(options.maxDevices ?? 0);
  const allowSelfDeviceReset = options.allowSelfDeviceReset ?? true;

  const email = await resolveEmail(identifier);
  const authResp = await fetch(
    `${MERGEN_CORE_CONFIG.authBaseUrl}/accounts:signInWithPassword?key=${MERGEN_CORE_CONFIG.apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  const authJson = await authResp.json();
  if (!authResp.ok) {
    throw new Error(authJson?.error?.message || 'Giriş başarısız.');
  }

  const uid = authJson.localId;
  const idToken = authJson.idToken;
  const refreshToken = authJson.refreshToken;

  const userResp = await fetch(`${MERGEN_CORE_CONFIG.firestoreBaseUrl}/users/${uid}`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!userResp.ok) throw new Error('MergenCore kullanıcı profili okunamadı.');
  const userDoc = fromFirestoreDocument(await userResp.json());

  if (userDoc.globalStatus === 'suspended' || userDoc.globalStatus === 'banned') {
    throw new Error('Bu MergenCore hesabı askıya alınmıştır.');
  }

  const deviceId = getOrCreateWebDeviceId();
  const apps = userDoc.apps && typeof userDoc.apps === 'object' ? { ...userDoc.apps } : {};
  const currentApp = apps[appId] || {
    appName,
    status: 'active',
    tier: userDoc.globalRole || 'member',
    maxDevices,
    allowSelfDeviceReset,
    devices: {},
  };

  if (currentApp.status === 'suspended' || currentApp.status === 'banned') {
    throw new Error(`${appName} erişiminiz askıya alınmıştır.`);
  }

  const quota = enforceDevicePolicy(currentApp.devices, deviceId, currentApp.maxDevices ?? maxDevices);
  if (!quota.allowed) {
    throw new Error(
      `[CİHAZ LİMİTİ] ${appName} en fazla ${quota.maxDevices} cihaz destekler. Eski cihazı mergen-core.web.app panelinden kaldırın.`
    );
  }

  const nowIso = new Date().toISOString();
  const prevDev = currentApp.devices?.[deviceId];
  apps[appId] = {
    ...currentApp,
    appName: currentApp.appName || appName,
    maxDevices: currentApp.maxDevices ?? maxDevices,
    allowSelfDeviceReset: currentApp.allowSelfDeviceReset ?? allowSelfDeviceReset,
    devices: {
      ...(currentApp.devices || {}),
      [deviceId]: {
        name: navigator.userAgent.slice(0, 48),
        platform: 'Web SDK',
        lastSeen: nowIso,
        registeredAt: prevDev?.registeredAt || nowIso,
      },
    },
  };

  const patchResp = await fetch(
    `${MERGEN_CORE_CONFIG.firestoreBaseUrl}/users/${uid}?updateMask.fieldPaths=apps&updateMask.fieldPaths=lastLoginAt`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fields: {
          apps: toFirestoreValue(apps),
          lastLoginAt: toFirestoreValue(nowIso),
        },
      }),
    }
  );
  if (!patchResp.ok) throw new Error('Uygulama oturum kaydı güncellenemedi.');

  // Append activity ledger event (best effort)
  const evId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  fetch(`${MERGEN_CORE_CONFIG.firestoreBaseUrl}/users/${uid}/activity?documentId=${evId}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      fields: {
        type: toFirestoreValue('APP_LOGIN'),
        appId: toFirestoreValue(appId),
        platform: toFirestoreValue('Web SDK'),
        detail: toFirestoreValue(`${appName} uygulamasına giriş yapıldı.`),
        timestamp: toFirestoreValue(nowIso),
      },
    }),
  }).catch(() => {});

  const session = { ...userDoc, apps, lastLoginAt: nowIso, idToken, refreshToken, deviceId };
  try {
    localStorage.setItem(`mergencore_session_${appId}`, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
  return session;
}

export async function restoreMergenSession(options = {}) {
  const appId = options.appId || 'mergen_thirdparty_web';
  try {
    const raw = localStorage.getItem(`mergencore_session_${appId}`);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (!saved?.refreshToken || !saved?.uid) return null;

    const tokResp = await fetch(
      `${MERGEN_CORE_CONFIG.tokenBaseUrl}/token?key=${MERGEN_CORE_CONFIG.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(saved.refreshToken)}`,
      }
    );
    if (!tokResp.ok) return null;
    const tok = await tokResp.json();
    const idToken = tok.id_token;
    const refreshToken = tok.refresh_token;

    const userResp = await fetch(`${MERGEN_CORE_CONFIG.firestoreBaseUrl}/users/${saved.uid}`, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!userResp.ok) return null;
    const profile = fromFirestoreDocument(await userResp.json());
    if (profile.globalStatus !== 'active') return null;

    const updated = { ...profile, idToken, refreshToken, deviceId: saved.deviceId };
    localStorage.setItem(`mergencore_session_${appId}`, JSON.stringify(updated));
    return updated;
  } catch {
    return null;
  }
}

export function openAuthModal(options = {}) {
  const polarity = options.polarity === 'paper' ? 'paper' : 'obsidian';
  const overlay = document.createElement('div');
  overlay.className = 'mc-sdk-modal-overlay';

  overlay.innerHTML = `
    <div class="mc-sdk-modal" data-polarity="${polarity}" role="dialog" aria-modal="true" aria-label="MergenCore ile Giriş Yap">
      <div class="mc-sdk-modal-head">
        <div class="mc-sdk-brand">
          ${MERGEN_RETICLE_SVG}
          <span>MERGENCORE // OTURUM AÇ</span>
        </div>
        <button type="button" class="mc-sdk-close" aria-label="Kapat">×</button>
      </div>
      <div class="mc-sdk-field">
        <label for="mc-sdk-id">@KULLANICI ADI VEYA E-POSTA</label>
        <input id="mc-sdk-id" type="text" placeholder="@kullaniciadi veya email" autocomplete="username" />
      </div>
      <div class="mc-sdk-field">
        <label for="mc-sdk-pw">PAROLA</label>
        <input id="mc-sdk-pw" type="password" placeholder="••••••" autocomplete="current-password" />
      </div>
      <div class="mc-sdk-alert" hidden></div>
      <button type="button" class="mc-sdk-submit">MERGENCORE İLE GİRİŞ YAP →</button>
      <a class="mc-sdk-portal-link" href="${MERGEN_CORE_CONFIG.portalUrl}" target="_blank" rel="noopener">
        Hesabın yok mu? MergenCore Portalından Oluştur ↗
      </a>
    </div>
  `;

  const close = () => overlay.remove();
  overlay.querySelector('.mc-sdk-close').addEventListener('click', close);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });

  const idInput = overlay.querySelector('#mc-sdk-id');
  const pwInput = overlay.querySelector('#mc-sdk-pw');
  const alertBox = overlay.querySelector('.mc-sdk-alert');
  const submitBtn = overlay.querySelector('.mc-sdk-submit');

  const submit = async () => {
    alertBox.hidden = true;
    submitBtn.disabled = true;
    submitBtn.textContent = 'DOĞRULANIYOR...';
    try {
      const user = await loginWithMergenCore(idInput.value, pwInput.value, options);
      close();
      if (typeof options.onSuccess === 'function') options.onSuccess(user);
    } catch (err) {
      alertBox.textContent = `[ERR] ${err.message || 'Giriş yapılamadı.'}`;
      alertBox.hidden = false;
      if (typeof options.onError === 'function') options.onError(err);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'MERGENCORE İLE GİRİŞ YAP →';
    }
  };

  submitBtn.addEventListener('click', submit);
  pwInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') void submit();
  });

  document.body.appendChild(overlay);
  idInput.focus();
}

export function mountButton(target, options = {}) {
  const el = typeof target === 'string' ? document.querySelector(target) : target;
  if (!el) throw new Error('MergenCore mountButton hedef elementi bulunamadı.');

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'mc-sdk-btn';
  btn.setAttribute('data-polarity', options.polarity === 'paper' ? 'paper' : 'obsidian');
  btn.innerHTML = `${MERGEN_RETICLE_SVG}<span>${options.label || 'MergenCore ile Giriş Yap'}</span>`;
  btn.addEventListener('click', () => openAuthModal(options));

  el.innerHTML = '';
  el.appendChild(btn);
  return btn;
}

export const MergenCore = {
  config: MERGEN_CORE_CONFIG,
  mountButton,
  openAuthModal,
  login: loginWithMergenCore,
  restoreSession: restoreMergenSession,
  normalizeHandle,
  isValidHandle,
  enforceDevicePolicy,
};

if (typeof window !== 'undefined') {
  window.MergenCore = MergenCore;
}
