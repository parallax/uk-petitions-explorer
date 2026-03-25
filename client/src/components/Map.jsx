import { useMemo, useCallback, useRef } from 'react';
import { MapContainer, TileLayer, GeoJSON, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

const COLOR_SCALE = [
  '#f0f9ff', // near zero
  '#bae6fd',
  '#7dd3fc',
  '#38bdf8',
  '#0284c7',
  '#075985', // highest
];

const NO_DATA_COLOR = '#1e293b';
const NO_SIG_COLOR = '#263347';

function getColor(value, max) {
  if (!value || value === 0) return NO_SIG_COLOR;
  if (!max || max === 0) return NO_DATA_COLOR;
  // Logarithmic scale to surface smaller-but-significant areas
  const ratio = Math.log(1 + value) / Math.log(1 + max);
  const idx = Math.min(Math.floor(ratio * COLOR_SCALE.length), COLOR_SCALE.length - 1);
  return COLOR_SCALE[idx];
}

function getLegendItems(maxPct, hasElectorate) {
  if (!maxPct) return [];
  const steps = COLOR_SCALE.length;
  return COLOR_SCALE.map((color, i) => {
    const lo = (i / steps * maxPct).toFixed(2);
    const hi = ((i + 1) / steps * maxPct).toFixed(2);
    const label = hasElectorate
      ? i === 0 ? `< ${hi}%` : i === steps - 1 ? `> ${lo}%` : `${lo}–${hi}%`
      : i === 0 ? 'Low' : i === steps - 1 ? 'High' : '';
    return { color, label };
  }).filter(item => item.label);
}

function MapLegend({ mapData }) {
  const hasElectorate = mapData?.constituencies?.some(c => c.pct_of_electorate);
  const maxVal = hasElectorate ? mapData.maxPct : mapData?.maxCount;
  const items = getLegendItems(maxVal, hasElectorate);

  if (!mapData || items.length === 0) return null;

  return (
    <div className="map-legend">
      <h4>{hasElectorate ? '% of electorate' : 'Signature count'}</h4>
      {items.map((item, i) => (
        <div key={i} className="legend-row">
          <div className="legend-swatch" style={{ background: item.color }} />
          <span>{item.label}</span>
        </div>
      ))}
      <div className="legend-row">
        <div className="legend-swatch" style={{ background: NO_SIG_COLOR }} />
        <span>No signatures</span>
      </div>
    </div>
  );
}

export default function MapView({ geojson, mapData, selectedConstituency, onConstituencyClick }) {
  const geoJsonRef = useRef();

  const dataByCode = useMemo(() => {
    if (!mapData?.constituencies) return {};
    return Object.fromEntries(mapData.constituencies.map(c => [c.ons_code, c]));
  }, [mapData]);

  const hasElectorate = useMemo(
    () => mapData?.constituencies?.some(c => c.pct_of_electorate),
    [mapData]
  );

  const styleFeature = useCallback(
    (feature) => {
      const code = feature.properties.ons_code;
      const data = dataByCode[code];
      const max = hasElectorate ? mapData?.maxPct : mapData?.maxCount;
      const value = hasElectorate ? data?.pct_of_electorate : data?.signature_count;
      const fill = data === undefined && mapData ? '#1e293b' : getColor(value, max);
      const isSelected = code === selectedConstituency;

      return {
        fillColor: fill,
        fillOpacity: mapData ? 0.85 : 0.2,
        color: isSelected ? '#facc15' : '#0f172a',
        weight: isSelected ? 2 : 0.5,
      };
    },
    [dataByCode, mapData, hasElectorate, selectedConstituency]
  );

  const onEachFeature = useCallback(
    (feature, layer) => {
      const code = feature.properties.ons_code;
      const name = feature.properties.name;

      layer.on({
        click: () => onConstituencyClick(code),
        mouseover: (e) => {
          const data = dataByCode[code];
          let tip = name;
          if (data) {
            if (data.pct_of_electorate) {
              tip += ` — ${data.pct_of_electorate.toFixed(2)}% of electorate`;
            } else if (data.signature_count) {
              tip += ` — ${data.signature_count.toLocaleString()} signatures`;
            }
          }
          e.target.setStyle({ weight: 2, color: '#facc15' });
          layer.bindTooltip(tip, { sticky: true, className: 'map-tooltip' }).openTooltip();
        },
        mouseout: (e) => {
          geoJsonRef.current?.resetStyle(e.target);
          layer.closeTooltip();
        },
      });
    },
    [dataByCode, onConstituencyClick]
  );

  // Re-mount GeoJSON whenever data or selection changes so resetStyle always uses current styles
  const geoJsonKey = useMemo(
    () => `${mapData?.petition?.id ?? mapData?.theme?.id ?? 'none'}-${selectedConstituency}`,
    [mapData, selectedConstituency]
  );

  if (!geojson) return null;

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <MapContainer
        center={[54.5, -3]}
        zoom={6}
        className="map-container"
        zoomControl={true}
      >
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          maxZoom={19}
        />
        <GeoJSON
          key={geoJsonKey}
          ref={geoJsonRef}
          data={geojson}
          style={styleFeature}
          onEachFeature={onEachFeature}
        />
      </MapContainer>
      <MapLegend mapData={mapData} />
    </div>
  );
}
