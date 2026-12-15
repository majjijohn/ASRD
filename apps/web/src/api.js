const OFFLINE_BUNDLE_KEY = 'asr_directory_offline_bundle_v1';
const TOKEN_KEY = 'asr_directory_admin_token';
const APP_TOKEN_KEY = 'asr_directory_app_token';
const APP_USER_KEY = 'asr_directory_app_user';

export function getSavedToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setSavedToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function getSavedAppToken() {
  return localStorage.getItem(APP_TOKEN_KEY) || '';
}

export function setSavedAppToken(token) {
  if (token) {
    localStorage.setItem(APP_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(APP_TOKEN_KEY);
  }
}

export function getSavedAppUser() {
  try {
    const raw = localStorage.getItem(APP_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setSavedAppUser(account) {
  try {
    if (account) {
      localStorage.setItem(APP_USER_KEY, JSON.stringify(account));
    } else {
      localStorage.removeItem(APP_USER_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadOfflineBundle() {
  try {
    const raw = localStorage.getItem(OFFLINE_BUNDLE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveOfflineBundle(bundle) {
  try {
    localStorage.setItem(OFFLINE_BUNDLE_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage quota issues on constrained devices
  }
}

export async function apiRequest(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(`/api/v1${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const message = typeof payload === 'object' && payload?.error ? payload.error : 'Request failed';
    throw new Error(message);
  }
  return payload;
}

export function filterOfflineInstitutions(bundle, { mandalId, category, q, verifiedOnly }) {
  if (!bundle?.institutions) return [];
  const term = (q || '').trim().toLowerCase();
  return bundle.institutions.filter((inst) => {
    if (mandalId && inst.mandal_id !== mandalId) return false;
    if (category && inst.category !== category) return false;
    if (verifiedOnly && inst.verification_status !== 'verified') return false;
    if (!term) return true;
    return (
      inst.official_name_en.toLowerCase().includes(term) ||
      (inst.official_name_te || '').toLowerCase().includes(term) ||
      (inst.village_name_en || '').toLowerCase().includes(term) ||
      (inst.address || '').toLowerCase().includes(term) ||
      (inst.mandal_name_en || '').toLowerCase().includes(term)
    );
  });
}
