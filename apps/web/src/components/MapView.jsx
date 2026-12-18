import { useEffect, useRef, useState } from 'react';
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
  const gpsWatchRef = useRef(null);
  const trackLineRef = useRef(null);
  const currentPositionRef = useRef(null);
  const [tripFrom, setTripFrom] = useState('');
  const [tripTo, setTripTo] = useState('');
  const [tripPurpose, setTripPurpose] = useState('Government work');
  const [tracking, setTracking] = useState(false);
  const [trackPoints, setTrackPoints] = useState(0);
  const [gpsError, setGpsError] = useState('');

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
      if (gpsWatchRef.current !== null) navigator.geolocation?.clearWatch(gpsWatchRef.current);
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

  function startTracking() {
    if (!navigator.geolocation) {
      setGpsError('GPS location is not available in this browser.');
      return;
    }
    setGpsError('');
    setTrackPoints(0);
    const map = mapInstanceRef.current;
    trackLineRef.current?.remove();
    currentPositionRef.current?.remove();
    trackLineRef.current = L.polyline([], { color: '#1677ff', weight: 5 }).addTo(map);
    setTracking(true);
    gpsWatchRef.current = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const point = [coords.latitude, coords.longitude];
        trackLineRef.current?.addLatLng(point);
        setTrackPoints((count) => count + 1);
        currentPositionRef.current?.setLatLng(point);
        if (!currentPositionRef.current) {
          currentPositionRef.current = L.circleMarker(point, {
            radius: 8, color: '#fff', weight: 3, fillColor: '#1677ff', fillOpacity: 1
          }).addTo(map).bindPopup('Current GPS position');
        }
        map.panTo(point);
      },
      (error) => {
        setGpsError(error.code === 1 ? 'Location permission was denied.' : 'Could not get your GPS location. Check that location is enabled.');
        stopTracking();
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
    );
  }

  function stopTracking() {
    if (gpsWatchRef.current !== null) {
      navigator.geolocation?.clearWatch(gpsWatchRef.current);
      gpsWatchRef.current = null;
    }
    setTracking(false);
  }

  return (
    <div className="card">
      <section aria-label="GPS trip tracker" style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '0.85rem', marginBottom: '0.85rem' }}>
        <h3 style={{ margin: '0 0 0.6rem' }}>GPS trip tracker</h3>
        <div className="search-row">
          <input aria-label="Trip starting location" value={tripFrom} onChange={(e) => setTripFrom(e.target.value)} placeholder="From (e.g. Hukumpeta)" disabled={tracking} />
          <input aria-label="Trip destination" value={tripTo} onChange={(e) => setTripTo(e.target.value)} placeholder="To (e.g. Ganneruputtu)" disabled={tracking} />
          <input aria-label="Trip purpose" value={tripPurpose} onChange={(e) => setTripPurpose(e.target.value)} placeholder="Purpose (e.g. Government work)" disabled={tracking} />
          {tracking ? (
            <button type="button" className="btn btn-danger" onClick={stopTracking}>Stop GPS tracking</button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={startTracking}>Start GPS tracking</button>
          )}
        </div>
        {tracking && <p role="status" className="muted" style={{ marginBottom: 0 }}>Tracking {tripFrom || 'starting point'} to {tripTo || 'destination'} · {tripPurpose || 'Purpose not specified'} · {trackPoints} GPS points recorded on this map.</p>}
        {gpsError && <p role="alert" style={{ color: 'var(--danger, #a32121)', marginBottom: 0 }}>{gpsError}</p>}
        <p className="muted" style={{ margin: '0.45rem 0 0', fontSize: '0.85rem' }}>Your live location is requested only after you start tracking. The route stays in this page and is not saved or sent to a server.</p>
      </section>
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
