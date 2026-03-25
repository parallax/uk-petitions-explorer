function formatMonth(iso) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
}

export default function PetitionList({ petitions, total, page, totalPages, selectedPetition, onSelect, onPageChange }) {
  return (
    <div className="petitions-section">
      <div className="petition-list-header">
        <span>{total.toLocaleString()} petitions</span>
        <span>Page {page}/{totalPages}</span>
      </div>
      {petitions.map(p => (
        <div
          key={p.id}
          className={`petition-item ${selectedPetition === p.id ? 'active' : ''}`}
          onClick={() => onSelect(p.id)}
        >
          <div className="petition-action">{p.action}</div>
          <div className="petition-meta">
            <span className="sig-count">{p.signature_count.toLocaleString()} signatures</span>
            <span className={`state-badge ${p.state}`}>{p.state}</span>
            {p.opened_at && (
              <span className="petition-date">
                {formatMonth(p.opened_at)}
                {p.closed_at ? ` – ${formatMonth(p.closed_at)}` : ''}
              </span>
            )}
            <a
              className="petition-external-link"
              href={`https://petition.parliament.uk/petitions/${p.id}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={e => e.stopPropagation()}
            >↗</a>
          </div>
          {p.themes?.length > 0 && (
            <div className="petition-themes">
              {p.themes.map(t => (
                <span
                  key={t.id}
                  className="petition-theme-dot"
                  style={{ background: t.color }}
                  title={t.name}
                />
              ))}
            </div>
          )}
        </div>
      ))}
      {totalPages > 1 && (
        <div className="pagination">
          <button onClick={() => onPageChange(p => Math.max(1, p - 1))} disabled={page === 1}>←</button>
          <span>{page} / {totalPages}</span>
          <button onClick={() => onPageChange(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>→</button>
        </div>
      )}
    </div>
  );
}
