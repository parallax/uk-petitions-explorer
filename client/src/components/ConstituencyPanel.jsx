export default function ConstituencyPanel({ data, mapData, onClose, onPetitionSelect }) {
  const { constituency, topPetitions } = data;

  // Find this constituency's current map data for context
  const currentMapEntry = mapData?.constituencies?.find(c => c.ons_code === constituency.ons_code);

  return (
    <div className="constituency-panel">
      <div className="panel-header">
        <div>
          <h2>{constituency.name}</h2>
          <div className="panel-meta">
            {constituency.mp && <span>MP: {constituency.mp}</span>}
            {constituency.electorate && (
              <span> · Electorate: {constituency.electorate.toLocaleString()}</span>
            )}
          </div>
        </div>
        <button className="panel-close" onClick={onClose}>✕</button>
      </div>
      <div className="panel-body">
        {currentMapEntry && (
          <div className="panel-stat">
            <div className="panel-stat-label">
              {currentMapEntry.pct_of_electorate
                ? 'Signatures as % of electorate (selected petition/theme)'
                : 'Signatures (selected petition/theme)'}
            </div>
            <div className="panel-stat-value">
              {currentMapEntry.pct_of_electorate
                ? `${currentMapEntry.pct_of_electorate.toFixed(2)}%`
                : currentMapEntry.signature_count?.toLocaleString()}
            </div>
          </div>
        )}

        <div className="panel-section-title">
          Top petitions in this constituency
        </div>
        {topPetitions.map(p => (
          <div
            key={p.id}
            className="panel-petition-item"
            onClick={() => onPetitionSelect(p.id)}
          >
            <div className="panel-petition-action">{p.action}</div>
            <div className="panel-petition-stats">
              {p.pct_of_electorate && (
                <span className="panel-petition-pct">{p.pct_of_electorate.toFixed(2)}% local</span>
              )}
              <span>{p.local_signatures.toLocaleString()} local</span>
              <span>{p.total_signatures.toLocaleString()} total</span>
              <span className={`state-badge ${p.state}`}>{p.state}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
