import { CATEGORY_IDS, VERIFICATION_STATUSES } from '../config.js';

const AADHAAR_PATTERN = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/;

export function containsDisallowedSensitiveData(text) {
  if (!text) return false;
  return AADHAAR_PATTERN.test(String(text));
}

export function parseNullableNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : NaN;
}

export function validateInstitutionInput(payload, { isUpdate = false } = {}) {
  const errors = [];

  if (!isUpdate || payload.official_name_en !== undefined) {
    const name = String(payload.official_name_en || '').trim();
    if (name.length < 2 || name.length > 200) {
      errors.push('official_name_en must be between 2 and 200 characters.');
    }
  }

  if (!isUpdate || payload.category !== undefined) {
    if (!CATEGORY_IDS.includes(payload.category)) {
      errors.push(`category must be one of: ${CATEGORY_IDS.join(', ')}`);
    }
  }

  if (!isUpdate || payload.mandal_id !== undefined) {
    if (!payload.mandal_id || typeof payload.mandal_id !== 'string') {
      errors.push('mandal_id is required.');
    }
  }

  if (payload.verification_status !== undefined) {
    if (!VERIFICATION_STATUSES.includes(payload.verification_status)) {
      errors.push(`verification_status must be one of: ${VERIFICATION_STATUSES.join(', ')}`);
    }
  }

  const lat = parseNullableNumber(payload.latitude);
  const lng = parseNullableNumber(payload.longitude);
  if (Number.isNaN(lat) || (lat !== null && (lat < -90 || lat > 90))) {
    errors.push('latitude must be a valid number between -90 and 90.');
  }
  if (Number.isNaN(lng) || (lng !== null && (lng < -180 || lng > 180))) {
    errors.push('longitude must be a valid number between -180 and 180.');
  }

  if (payload.verification_status === 'verified') {
    const sourceUrl = String(payload.source_url || '').trim();
    if (!sourceUrl) {
      errors.push('A valid source_url is required before marking a record as verified.');
    }
  }

  for (const field of ['notes', 'address', 'services', 'public_phone']) {
    if (containsDisallowedSensitiveData(payload[field])) {
      errors.push(`Disallowed sensitive 12-digit identifier detected in ${field}. Never store Aadhaar or personal IDs.`);
    }
  }

  return errors;
}

export function findDuplicateInstitution(db, {
  institutionId = null,
  officialCode = null,
  mandalId,
  category,
  officialNameEn
}) {
  if (officialCode && officialCode.trim()) {
    const byCode = db.prepare(`
      SELECT institution_id, official_name_en FROM institutions
      WHERE LOWER(official_code) = LOWER(?) AND institution_id != COALESCE(?, '')
      LIMIT 1
    `).get(officialCode.trim(), institutionId);
    if (byCode) return byCode;
  }

  if (mandalId && category && officialNameEn) {
    const byName = db.prepare(`
      SELECT institution_id, official_name_en FROM institutions
      WHERE mandal_id = ? AND category = ? AND LOWER(TRIM(official_name_en)) = LOWER(TRIM(?))
        AND institution_id != COALESCE(?, '')
      LIMIT 1
    `).get(mandalId, category, officialNameEn, institutionId);
    if (byName) return byName;
  }

  return null;
}
