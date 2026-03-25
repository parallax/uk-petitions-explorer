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
  const [stateFilter, setStateFilter] = useState('open');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('signatures');
  const [totalPetitions, setTotalPetitions] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingMap, setLoadingMap] = useState(false);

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
