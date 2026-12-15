import { useState } from 'react';
import { apiRequest } from '../api.js';
import { pickText } from '../i18n.js';

export function CorrectionModal({ institution, lang, t, onClose }) {
  const [fieldName, setFieldName] = useState('public_phone');
  const [suggestedValue, setSuggestedValue] = useState('');
  const [evidenceNote, setEvidenceNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await apiRequest('/corrections', {
        method: 'POST',
        body: {
          institution_id: institution.institution_id,
          field_name: fieldName,
          suggested_value: suggestedValue,
          evidence_note: evidenceNote
        }
      });
      setSuccess(t.reportSuccess);
      setSuggestedValue('');
      setEvidenceNote('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <h3 style={{ marginTop: 0 }}>{t.reportTitle}</h3>
        <p className="muted" style={{ marginTop: 0 }}>
          {pickText(lang, institution.official_name_en, institution.official_name_te)}
        </p>
        <div className="disclaimer-bar" style={{ borderRadius: 6, marginBottom: '0.75rem', textAlign: 'left' }}>
          {t.reportPrivacy}
        </div>
        {success ? (
          <div>
            <p className="badge badge-verified" style={{ padding: '0.5rem 0.75rem', fontSize: '0.9rem' }}>
              {success}
            </p>
            <div style={{ marginTop: '1rem', textAlign: 'right' }}>
              <button type="button" className="btn btn-primary" onClick={onClose}>
                OK
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: '0.75rem' }}>
              <label>{t.fieldNeedingFix}</label>
              <select value={fieldName} onChange={(e) => setFieldName(e.target.value)}>
                <option value="public_phone">Public Phone Number</option>
                <option value="address">Address</option>
                <option value="office_hours">Office Hours</option>
                <option value="services">Services</option>
                <option value="official_name_en">Official Name (English)</option>
                <option value="official_name_te">Official Name (Telugu)</option>
                <option value="coordinates">Map Coordinates</option>
                <option value="website">Official Website</option>
                <option value="status_closed_or_merged">Closed / Merged / Renamed</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div style={{ marginBottom: '0.75rem' }}>
              <label>{t.suggestedValue}</label>
              <textarea
                rows={3}
                required
                value={suggestedValue}
                onChange={(e) => setSuggestedValue(e.target.value)}
              />
            </div>
            <div style={{ marginBottom: '0.75rem' }}>
              <label>{t.evidenceNote}</label>
              <input
                type="text"
                value={evidenceNote}
                onChange={(e) => setEvidenceNote(e.target.value)}
                placeholder="e.g., Official department notice / website URL"
              />
            </div>
            {error && <p style={{ color: '#a11b1b', fontSize: '0.88rem' }}>{error}</p>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn" onClick={onClose}>
                {t.cancel}
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? '...' : t.submitReport}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
