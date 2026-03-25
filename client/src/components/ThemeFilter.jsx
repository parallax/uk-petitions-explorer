export default function ThemeFilter({ themes, selectedTheme, onSelect }) {
  if (!themes.length) return null;

  return (
    <div className="themes-section">
      <div className="themes-label">Themes</div>
      <div className="theme-chips">
        {themes.map(t => (
          <button
            key={t.id}
            className={`theme-chip ${selectedTheme === t.id ? 'active' : ''}`}
            style={{ color: t.color, borderColor: selectedTheme === t.id ? t.color : 'transparent' }}
            onClick={() => onSelect(t.id)}
            title={`${t.name} (${t.petition_count} petitions)`}
          >
            {t.name}
          </button>
        ))}
      </div>
    </div>
  );
}
