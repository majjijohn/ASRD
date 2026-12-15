export const TIMING_PRESETS = [
  '10:00 AM - 5:00 PM (Working Days)',
  '9:00 AM - 4:00 PM (Mon-Sat)',
  '9:30 AM - 4:30 PM (Mon-Sat)',
  '24 Hours (Open All Days)',
  '24 Hours Emergency / Casualty (OP: 9:00 AM - 4:00 PM)',
  '24 Hours Residential (School: 9:00 AM - 4:00 PM)'
];

function to12Hour(time24) {
  const [hStr, mStr] = String(time24 || '').split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isInteger(h) || !Number.isInteger(m)) return '';
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

/**
 * Format HTML time input values ("09:00", "16:00") into readable open-close hours.
 */
export function formatOpenCloseTiming(openTime24, closeTime24, daysNote = '') {
  const open12 = to12Hour(openTime24);
  const close12 = to12Hour(closeTime24);
  if (!open12 || !close12) return '';
  const suffix = daysNote.trim() ? ` (${daysNote.trim()})` : '';
  return `${open12} - ${close12}${suffix}`;
}

function parseMinutes12(hourStr, minStr, meridiem) {
  let hour = Number(hourStr);
  const min = Number(minStr);
  const upper = meridiem.toUpperCase();
  if (hour === 12) hour = 0;
  if (upper === 'PM') hour += 12;
  return hour * 60 + min;
}

/**
 * Derive live Open / Closed / 24-Hour status from an institution's office_hours string.
 */
export function getTimingStatus(officeHours, now = new Date()) {
  const text = String(officeHours || '').trim();
  if (!text || /not yet verified|not published/i.test(text)) {
    return { kind: 'unknown', label_en: '', label_te: '' };
  }

  if (/24\s*hours/i.test(text)) {
    return {
      kind: 'open24',
      label_en: 'Open 24 Hours',
      label_te: '24 గంటలు తెరిచి ఉంటుంది'
    };
  }

  const rangeMatch = text.match(/(\d{1,2}):(\d{2})\s*(AM|PM)\s*[-–]\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!rangeMatch) {
    return { kind: 'unknown', label_en: '', label_te: '' };
  }

  if (/(mon\s*[-–]\s*sat|working days)/i.test(text) && now.getDay() === 0) {
    return {
      kind: 'closed',
      label_en: 'Closed (Sunday)',
      label_te: 'మూసివేయబడింది (ఆదివారం)'
    };
  }

  const openMins = parseMinutes12(rangeMatch[1], rangeMatch[2], rangeMatch[3]);
  const closeMins = parseMinutes12(rangeMatch[4], rangeMatch[5], rangeMatch[6]);
  const nowMins = now.getHours() * 60 + now.getMinutes();

  const isOpen = closeMins > openMins
    ? nowMins >= openMins && nowMins < closeMins
    : nowMins >= openMins || nowMins < closeMins;

  if (isOpen) {
    return {
      kind: 'open',
      label_en: 'Open Now',
      label_te: 'ఇప్పుడు తెరిచి ఉంది'
    };
  }
  return {
    kind: 'closed',
    label_en: 'Closed Now',
    label_te: 'ఇప్పుడు మూసివేయబడింది'
  };
}
