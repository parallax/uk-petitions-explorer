import { useState, useEffect, useCallback } from 'react';
import MapView from './components/Map.jsx';
import Sidebar from './components/Sidebar.jsx';
import ConstituencyPanel from './components/ConstituencyPanel.jsx';

export default function App() {
  const [petitions, setPetitions] = useState([]);
  const [themes, setThemes] = useState([]);
  const [selectedPetition, setSelectedPetition] = useState(null);
  const [selectedTheme, setSelectedTheme] = useState(null);
  const [mapData, setMapData] = useState(null);
  const [selectedConstituency, setSelectedConstituency] = useState(null);
  const [constituencyDetail, setConstituencyDetail] = useState(null);
  const [geojson, setGeojson] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [stateFilter, setStateFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('signatures');
  const [totalPetitions, setTotalPetitions] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingMap, setLoadingMap] = useState(false);
  const [lastFetched, setLastFetched] = useState(null);

  useEffect(() => {
    fetch('/data/constituencies.geojson')
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data) setGeojson(data); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch('/api/themes')
      .then(r => r.json())
      .then(setThemes)
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch('/api/status')
      .then(r => r.json())
      .then(d => { if (d.lastFetched) setLastFetched(new Date(d.lastFetched)); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams({ page, limit: 30 });
    if (selectedTheme) params.set('theme', selectedTheme);
    if (stateFilter && stateFilter !== 'all') params.set('state', stateFilter);
    if (searchQuery) params.set('q', searchQuery);
    if (dateFrom) params.set('dateFrom', dateFrom + '-01');
    if (dateTo) params.set('dateTo', dateTo);
    if (sortBy !== 'signatures') params.set('sort', sortBy);

    fetch(`/api/petitions?${params}`)
      .then(r => r.json())
      .then(d => {
        setPetitions(d.petitions || []);
        setTotalPetitions(d.total || 0);
        setTotalPages(d.pages || 1);
      })
      .catch(() => {});
  }, [selectedTheme, stateFilter, searchQuery, dateFrom, dateTo, sortBy, page]);

  useEffect(() => {
    setPage(1);
  }, [selectedTheme, stateFilter, searchQuery, dateFrom, dateTo, sortBy]);

  useEffect(() => {
    if (!selectedPetition && !selectedTheme) {
      setMapData(null);
      return;
    }
    setLoadingMap(true);
    const url = selectedPetition
      ? `/api/map/petition/${selectedPetition}`
      : `/api/map/theme/${selectedTheme}`;

    fetch(url)
      .then(r => r.json())
      .then(data => { setMapData(data); setLoadingMap(false); })
      .catch(() => setLoadingMap(false));
  }, [selectedPetition, selectedTheme]);

  const handleConstituencyClick = useCallback(async (onsCode) => {
    const res = await fetch(`/api/map/constituency/${onsCode}`);
    if (res.ok) {
      const data = await res.json();
      setSelectedConstituency(onsCode);
      setConstituencyDetail(data);
    }
  }, []);

  const activePetition = petitions.find(p => p.id === selectedPetition);
  const activeTheme = themes.find(t => t.id === selectedTheme);

  return (
    <div className="app-layout">
      <header className="app-header">
        <h1>UK Petitions Explorer</h1>
        <div className="header-divider" />
        {loadingMap && <span className="loading-badge">Loading map…</span>}
        {mapData && (
          <span className="map-context">
            {activePetition
              ? `Showing: ${activePetition.action.slice(0, 80)}…`
              : activeTheme
              ? `Theme: ${activeTheme.name}`
              : ''}
          </span>
        )}
        <div className="header-links">
          {lastFetched && (
            <>
              <span className="header-last-fetched">
                Data updated {lastFetched.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
              <div className="header-divider" />
            </>
          )}
          <a href="https://parall.ax" target="_blank" rel="noopener noreferrer" className="header-link">Made by Parallax</a>
          <div className="header-divider" />
          <a href="https://github.com/parallax/uk-petitions-explorer" target="_blank" rel="noopener noreferrer" className="header-link header-link-github" aria-label="GitHub">
            <svg height="16" width="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/>
            </svg>
          </a>
        </div>
      </header>
      <div className="app-body">
        <Sidebar
          themes={themes}
          petitions={petitions}
          totalPetitions={totalPetitions}
          page={page}
          totalPages={totalPages}
          selectedTheme={selectedTheme}
          selectedPetition={selectedPetition}
          stateFilter={stateFilter}
          searchQuery={searchQuery}
          dateFrom={dateFrom}
          dateTo={dateTo}
          sortBy={sortBy}
          onThemeSelect={id => {
            setSelectedTheme(prev => prev === id ? null : id);
            setSelectedPetition(null);
          }}
          onPetitionSelect={id => {
            setSelectedPetition(prev => prev === id ? null : id);
          }}
          onStateChange={setStateFilter}
          onSearch={setSearchQuery}
          onDateFromChange={setDateFrom}
          onDateToChange={setDateTo}
          onSortChange={setSortBy}
          onPageChange={setPage}
        />
        <main className="map-area">
          <MapView
            geojson={geojson}
            mapData={mapData}
            selectedConstituency={selectedConstituency}
            onConstituencyClick={handleConstituencyClick}
          />
          {!geojson && (
            <div className="map-notice">
              Constituency boundaries not loaded. Run <code>node cli.js setup</code> first.
            </div>
          )}
        </main>
      </div>
      {constituencyDetail && (
        <ConstituencyPanel
          data={constituencyDetail}
          mapData={mapData}
          onClose={() => { setSelectedConstituency(null); setConstituencyDetail(null); }}
          onPetitionSelect={id => {
            setSelectedPetition(id);
            setConstituencyDetail(null);
            setSelectedConstituency(null);
          }}
        />
      )}
    </div>
  );
}
