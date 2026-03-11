import Pagination from './Pagination';

const COLUMNS = [
  { key: 'pid',           label: 'PID' },
  { key: 'full_name',     label: 'Name' },
  { key: 'work_email',    label: 'Email' },
  { key: 'job_title',     label: 'Job Title' },
  { key: 'job_function',  label: 'Function' },
  { key: 'job_level',     label: 'Level' },
  { key: 'org_name',      label: 'Organisation' },
  { key: 'address1_city', label: 'City' },
  { key: 'compensation',  label: 'Compensation' },
];

const QUICK_SORTS = [
  { value: '',                    label: '— Select —' },
  { value: 'full_name-asc',       label: 'Name A→Z' },
  { value: 'full_name-desc',      label: 'Name Z→A' },
  { value: 'org_name-asc',        label: 'Org A→Z' },
  { value: 'job_level-asc',       label: 'Level ↑' },
  { value: 'compensation-desc',   label: 'Compensation ↓' },
  { value: 'address1_city-asc',   label: 'City A→Z' },
];

function esc(str) {
  return String(str ?? '');
}

export default function ResultsCard({
  results, sortState, levelFilter, grades, loading,
  pageSize, onSort, onLevelFilter, onPageChange, onPageSizeChange,
}) {
  const { total, page, data } = results;

  const handleQuickSort = (e) => {
    const val = e.target.value;
    if (!val) return;
    const [col, dir] = val.split('-');
    onSort(col, dir);
  };

  const sortIcon = (col) => {
    if (sortState.col !== col) return '⇅';
    return sortState.dir === 'asc' ? '↑' : '↓';
  };

  const thClass = (col) => {
    if (sortState.col !== col) return 'sortable';
    return `sortable ${sortState.dir === 'asc' ? 'sort-asc' : 'sort-desc'}`;
  };

  return (
    <div className="card">
      <div className="card-title">📋 Search Results</div>

      {/* Level chips */}
      <div className="filter-row">
        <span style={{ fontSize: '12px', color: 'var(--muted)', alignSelf: 'center' }}>Filter by Level:</span>
        <div
          className={`filter-chip${levelFilter === '' ? ' active' : ''}`}
          onClick={() => onLevelFilter('')}
        >All</div>
        {grades.map(v => (
          <div
            key={v}
            className={`filter-chip${levelFilter === v ? ' active' : ''}`}
            onClick={() => onLevelFilter(v)}
          >{v}</div>
        ))}
      </div>

      {/* Controls */}
      <div className="controls-row">
        <div className="left">
          <div className="result-count">
            <strong>{total}</strong> record(s) found
            {levelFilter && <> &nbsp;·&nbsp; Level <strong>{levelFilter}</strong></>}
          </div>
          <span className={`spinner${loading ? ' active' : ''}`} />
        </div>
        <div className="right">
          <label style={{ fontSize: '12px', color: 'var(--muted)' }}>Rows:</label>
          <select
            className="page-size-select"
            value={pageSize}
            onChange={e => onPageSizeChange(parseInt(e.target.value))}
          >
            {[10, 25, 50, 100].map(n => <option key={n} value={n}>{n}</option>)}
          </select>
          <label style={{ fontSize: '12px', color: 'var(--muted)', marginLeft: '8px' }}>Sort:</label>
          <select
            className="page-size-select"
            value={`${sortState.col}-${sortState.dir}`}
            onChange={handleQuickSort}
          >
            {QUICK_SORTS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              {COLUMNS.map(col => (
                <th
                  key={col.key}
                  className={thClass(col.key)}
                  onClick={() => onSort(col.key)}
                >
                  {col.label} <span className="sort-icon">{sortIcon(col.key)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((r, i) => {
              const email = r.work_email
                ? <a href={`mailto:${esc(r.work_email)}`} style={{ color: 'var(--brand2)', textDecoration: 'none' }}>{esc(r.work_email)}</a>
                : r.personal_email
                  ? <a href={`mailto:${esc(r.personal_email)}`} style={{ color: 'var(--muted)', textDecoration: 'none' }}>{esc(r.personal_email)}</a>
                  : '—';
              const comp = r.compensation
                ? <span className="badge-comp">${Number(r.compensation).toLocaleString()}</span>
                : <span style={{ color: 'var(--muted)' }}>—</span>;
              const city = [r.address1_city, r.address1_state].filter(Boolean).join(', ') || '—';

              return (
                <tr key={i}>
                  <td className="mono">{esc(r.pid)}</td>
                  <td><strong>{esc(r.full_name)}</strong></td>
                  <td>{email}</td>
                  <td style={{ maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                      title={esc(r.job_title)}>
                    {esc(r.job_title) || '—'}
                  </td>
                  <td>{r.job_function ? <span className="badge-func">{esc(r.job_function)}</span> : '—'}</td>
                  <td>{r.job_level ? <span className="badge-level">{esc(r.job_level)}</span> : '—'}</td>
                  <td>{esc(r.org_name) || '—'}</td>
                  <td>{city}</td>
                  <td>{comp}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Empty state */}
      {data.length === 0 && (
        <div className="empty-state">
          <span className="icon">🔎</span>
          <p>No records found</p>
          <small>Try broadening your search criteria.</small>
        </div>
      )}

      {/* Pagination */}
      {data.length > 0 && (
        <Pagination total={total} page={page} pageSize={pageSize} onPageChange={onPageChange} />
      )}
    </div>
  );
}
