import ThemeFilter from './ThemeFilter.jsx';
import PetitionList from './PetitionList.jsx';

export default function Sidebar({
  themes, petitions, totalPetitions, page, totalPages,
  selectedTheme, selectedPetition, stateFilter, searchQuery,
  dateFrom, dateTo, sortBy,
  onThemeSelect, onPetitionSelect, onStateChange, onSearch,
  onDateFromChange, onDateToChange, onSortChange, onPageChange,
}) {
  return (
    <aside className="sidebar">
      <div className="sidebar-search">
        <input
          type="search"
          placeholder="Search petitions…"
          value={searchQuery}
          onChange={e => onSearch(e.target.value)}
        />
        <div className="state-tabs">
          {['open', 'closed', 'all'].map(s => (
            <button
              key={s}
              className={`state-tab ${stateFilter === s ? 'active' : ''}`}
              onClick={() => onStateChange(s)}
            >
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
        <div className="date-filter">
          <div className="date-filter-row">
            <label>From</label>
            <input
              type="month"
              value={dateFrom}
              min="2024-07"
              max={dateTo || undefined}
              onChange={e => onDateFromChange(e.target.value)}
            />
            <label>To</label>
            <input
              type="month"
              value={dateTo}
              min={dateFrom || '2024-07'}
              onChange={e => onDateToChange(e.target.value)}
            />
            {(dateFrom || dateTo) && (
              <button className="date-clear" onClick={() => { onDateFromChange(''); onDateToChange(''); }}>✕</button>
            )}
          </div>
          <select
            className="sort-select"
            value={sortBy}
            onChange={e => onSortChange(e.target.value)}
          >
            <option value="signatures">Sort: most signatures</option>
            <option value="newest">Sort: newest first</option>
            <option value="oldest">Sort: oldest first</option>
          </select>
        </div>
      </div>
      <ThemeFilter
        themes={themes}
        selectedTheme={selectedTheme}
        onSelect={onThemeSelect}
      />
      <PetitionList
        petitions={petitions}
        total={totalPetitions}
        page={page}
        totalPages={totalPages}
        selectedPetition={selectedPetition}
        onSelect={onPetitionSelect}
        onPageChange={onPageChange}
      />
    </aside>
  );
}
