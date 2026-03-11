import { useState, useCallback, useEffect, useRef } from 'react';
import LoginPage from './components/LoginPage';
import TopBar from './components/TopBar';
import SearchForm from './components/SearchForm';
import ResultsCard from './components/ResultsCard';
import Toast from './components/Toast';
import { checkHealth, searchContacts, getDepartments, getGrades, getIndustries } from './api/contacts';

const INITIAL_FORM = {
  contactID: '', name: '', email: '',
  jobFunction: '', jobLevel: '', orgName: '',
  city: '', state: '', industry: '',
};

export default function App() {
  const [currentUser, setCurrentUser]   = useState(null);
  const [form, setForm]                 = useState(INITIAL_FORM);
  const [dropdowns, setDropdowns]       = useState({ departments: [], grades: [], industries: [] });
  const [results, setResults]           = useState(null);
  const [sortState, setSortState]       = useState({ col: 'pid', dir: 'asc' });
  const [levelFilter, setLevelFilter]   = useState('');
  const [pageSize, setPageSize]         = useState(10);
  const [loading, setLoading]           = useState(false);
  const [toasts, setToasts]             = useState([]);
  const [status, setStatus]             = useState('Ready');

  const addToast = useCallback((msg, type = 'info') => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, msg, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3000);
  }, []);

  // Keep a ref to the latest fetch function so the keydown handler doesn't go stale
  const doSearchRef = useRef(null);

  const fetchPage = useCallback(async (page, overrides = {}) => {
    const effectiveLevelFilter = overrides.levelFilter !== undefined ? overrides.levelFilter : levelFilter;
    const effectivePageSize    = overrides.pageSize    !== undefined ? overrides.pageSize    : pageSize;
    const effectiveSort        = overrides.sortState   !== undefined ? overrides.sortState   : sortState;
    const effectiveForm        = overrides.form        !== undefined ? overrides.form        : form;

    const params = {
      ...effectiveForm,
      jobLevel: effectiveLevelFilter || effectiveForm.jobLevel,
      page,
      pageSize: effectivePageSize,
      sortCol: effectiveSort.col,
      sortDir: effectiveSort.dir,
    };

    setLoading(true);
    setStatus('Querying tbl_contact…');
    try {
      const result = await searchContacts(params);
      setResults(result);
      setStatus(`Query complete — ${result.total} record(s) found`);
      addToast(`Found ${result.total} record(s).`, result.total > 0 ? 'success' : 'info');
    } catch (err) {
      setStatus(`Error: ${err.message}`);
      addToast(`Query failed: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [form, levelFilter, pageSize, sortState, addToast]);

  // Run a fresh search (resets level filter)
  const handleSearch = useCallback(() => {
    setLevelFilter('');
    fetchPage(1, { levelFilter: '' });
  }, [fetchPage]);

  useEffect(() => { doSearchRef.current = handleSearch; }, [handleSearch]);

  // Global Enter key → search
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Enter' && currentUser) doSearchRef.current?.();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [currentUser]);

  const handleLogin = async (user, pass) => {
    if (!user || !pass) throw new Error('Please enter both fields.');
    if (pass.length < 4) throw new Error('Invalid credentials.');
    await checkHealth();
    setCurrentUser(user);
    setStatus(`Logged in as ${user}`);
    addToast(`Welcome, ${user}!`, 'success');
    // Load dropdowns
    const [departments, grades, industries] = await Promise.all([
      getDepartments(), getGrades(), getIndustries(),
    ]);
    setDropdowns({ departments, grades, industries });
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setResults(null);
    setForm(INITIAL_FORM);
    setLevelFilter('');
    setStatus('Ready');
  };

  const handleSort = useCallback((col, forceDir) => {
    setSortState(prev => {
      const dir = forceDir ?? (prev.col === col && prev.dir === 'asc' ? 'desc' : 'asc');
      const next = { col, dir };
      fetchPage(1, { sortState: next });
      return next;
    });
  }, [fetchPage]);

  const handleLevelFilter = useCallback((level) => {
    setLevelFilter(level);
    fetchPage(1, { levelFilter: level });
  }, [fetchPage]);

  const handlePageChange = useCallback((page) => fetchPage(page), [fetchPage]);

  const handlePageSizeChange = useCallback((size) => {
    setPageSize(size);
    fetchPage(1, { pageSize: size });
  }, [fetchPage]);

  const handleExportCsv = useCallback(async () => {
    if (!results || results.total === 0) { addToast('No data to export.', 'error'); return; }
    addToast('Preparing export…', 'info');
    try {
      const res = await searchContacts({
        ...form,
        jobLevel: levelFilter || form.jobLevel,
        page: 1, pageSize: 10000,
        sortCol: sortState.col, sortDir: sortState.dir,
      });
      const cols = [
        'pid','full_name','first_name','last_name','work_email','personal_email',
        'job_title','job_function','job_level','org_name','org_domain',
        'address1_city','address1_state','job_start_date','compensation',
        'industry','linkedin_url','phone_1_dd','phone_mobile',
      ];
      const csv = [
        cols.join(','),
        ...res.data.map(r => cols.map(c => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(',')),
      ].join('\r\n');
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href = url;
      a.download = `Salutary_Export_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      addToast(`Exported ${res.data.length} records.`, 'success');
      setStatus(`Exported ${res.data.length} records`);
    } catch (err) {
      addToast(`Export failed: ${err.message}`, 'error');
    }
  }, [results, form, levelFilter, sortState, addToast]);

  if (!currentUser) {
    return (
      <>
        <LoginPage onLogin={handleLogin} />
        <div className="toast-container">
          {toasts.map(t => <Toast key={t.id} msg={t.msg} type={t.type} />)}
        </div>
      </>
    );
  }

  return (
    <>
      <div className="app">
        <TopBar user={currentUser} onLogout={handleLogout} />
        <main>
          <SearchForm
            form={form}
            dropdowns={dropdowns}
            loading={loading}
            hasResults={results?.total > 0}
            onChange={(field, value) => setForm(prev => ({ ...prev, [field]: value }))}
            onSearch={handleSearch}
            onClear={() => setForm(INITIAL_FORM)}
            onExport={handleExportCsv}
          />
          {results && (
            <ResultsCard
              results={results}
              sortState={sortState}
              levelFilter={levelFilter}
              grades={dropdowns.grades}
              loading={loading}
              pageSize={pageSize}
              onSort={handleSort}
              onLevelFilter={handleLevelFilter}
              onPageChange={handlePageChange}
              onPageSizeChange={handlePageSizeChange}
            />
          )}
        </main>
        <div className="status-bar">
          <span>{status}</span>
          <span>DB: salarysql58 · Salutary · tbl_contact | User: {currentUser}</span>
        </div>
      </div>
      <div className="toast-container">
        {toasts.map(t => <Toast key={t.id} msg={t.msg} type={t.type} />)}
      </div>
    </>
  );
}
