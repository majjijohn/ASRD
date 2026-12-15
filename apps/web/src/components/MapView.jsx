import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { pickText } from '../i18n.js';

export function MapView({
  institutions,
  mandals,
  categories,
  selectedMandal,
  selectedCategory,
  onMandalChange,
  onCategoryChange,
  onSelectInstitution,
  lang,
  t
}) {
  const mapElRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const layerGroupRef = useRef(null);

  const mappable = institutions.filter(
    (inst) => Number.isFinite(inst.latitude) && Number.isFinite(inst.longitude)
  );

  useEffect(() => {
    if (!mapElRef.current || mapInstanceRef.current) return;
    const map = L.map(mapElRef.current).setView([18.0833, 82.6667], 9);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);
    const group = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const bounds = [];

    for (const inst of mappable) {
      const name = pickText(lang, inst.official_name_en, inst.official_name_te);
      const mandal = pickText(lang, inst.mandal_name_en, inst.mandal_name_te);
      const marker = L.circleMarker([inst.latitude, inst.longitude], {
        radius: 8,
        color: inst.verification_status === 'verified' ? '#136c3a' : '#0f3d5e',
        fillColor: inst.verification_status === 'verified' ? '#20a058' : '#0c7a8c',
        fillOpacity: 0.85,
        weight: 2
      });

      const container = document.createElement('div');
      container.innerHTML = `
        <strong>${escapeHtml(name)}</strong><br/>
        <span style="font-size:12px;color:#526477">${escapeHtml(mandal)} • ${escapeHtml(inst.category)}</span><br/>
        <span style="font-size:12px">${escapeHtml(inst.address || '')}</span><br/>
      `;
      const btn = document.createElement('button');
      btn.textContent = t.viewDetails;
      btn.style.cssText = 'margin-top:6px;padding:4px 8px;cursor:pointer;';
      btn.onclick = () => onSelectInstitution(inst);
      container.appendChild(btn);

      marker.bindPopup(container);
      marker.addTo(group);
      bounds.push([inst.latitude, inst.longitude]);
    }

    if (bounds.length > 0) {
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 14 });
    }
  }, [mappable, lang, t, onSelectInstitution]);

  return (
    <div className="card">
      <div className="search-row" style={{ marginBottom: '0.75rem' }}>
        <select
          value={selectedMandal}
          onChange={(e) => onMandalChange(e.target.value)}
          style={{ flex: '1 1 200px' }}
        >
          <option value="">{t.allMandals}</option>
          {mandals.map((m) => (
            <option key={m.mandal_id} value={m.mandal_id}>
              {pickText(lang, m.official_name_en, m.official_name_te)}
            </option>
          ))}
        </select>
        <select
          value={selectedCategory}
          onChange={(e) => onCategoryChange(e.target.value)}
          style={{ flex: '1 1 200px' }}
        >
          <option value="">{t.allCategories}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {pickText(lang, c.name_en, c.name_te)}
            </option>
          ))}
        </select>
      </div>
      <p className="muted" style={{ marginTop: 0 }}>
        Showing {mappable.length} mapped {t.institutionsCount} (records without verified GPS coordinates are listed in Directory).
      </p>
      <div ref={mapElRef} className="map-container" />
    </div>
  );
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
