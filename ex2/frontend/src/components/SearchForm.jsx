export default function SearchForm({ form, dropdowns, loading, hasResults, onChange, onSearch, onClear, onExport }) {
  return (
    <div className="card">
      <div className="card-title">🔍 Search Contacts</div>
      <div className="search-grid">
        <div className="field-group">
          <label>PID</label>
          <input
            type="text"
            placeholder="e.g. 123456"
            value={form.contactID}
            onChange={e => onChange('contactID', e.target.value)}
          />
        </div>
        <div className="field-group">
          <label>Name</label>
          <input
            type="text"
            placeholder="First, last or full name"
            value={form.name}
            onChange={e => onChange('name', e.target.value)}
          />
        </div>
        <div className="field-group">
          <label>Email</label>
          <input
            type="text"
            placeholder="work or personal"
            value={form.email}
            onChange={e => onChange('email', e.target.value)}
          />
        </div>
        <div className="field-group">
          <label>Job Function</label>
          <select value={form.jobFunction} onChange={e => onChange('jobFunction', e.target.value)}>
            <option value="">All Functions</option>
            {dropdowns.departments.map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
        <div className="field-group">
          <label>Job Level</label>
          <select value={form.jobLevel} onChange={e => onChange('jobLevel', e.target.value)}>
            <option value="">All Levels</option>
            {dropdowns.grades.map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
        <div className="field-group">
          <label>Organisation</label>
          <input
            type="text"
            placeholder="Company name"
            value={form.orgName}
            onChange={e => onChange('orgName', e.target.value)}
          />
        </div>
        <div className="field-group">
          <label>City</label>
          <input
            type="text"
            placeholder="e.g. Chicago"
            value={form.city}
            onChange={e => onChange('city', e.target.value)}
          />
        </div>
        <div className="field-group">
          <label>State (2-letter)</label>
          <input
            type="text"
            placeholder="e.g. IL"
            maxLength={2}
            style={{ textTransform: 'uppercase' }}
            value={form.state}
            onChange={e => onChange('state', e.target.value)}
          />
        </div>
        <div className="field-group">
          <label>Industry</label>
          <select value={form.industry} onChange={e => onChange('industry', e.target.value)}>
            <option value="">All Industries</option>
            {dropdowns.industries.map(v => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
      </div>
      <div className="search-actions">
        <button className="btn btn-primary" onClick={onSearch} disabled={loading}>
          <span className={`spinner${loading ? ' active' : ''}`} />
          <span>Search</span>
        </button>
        <button className="btn btn-secondary" onClick={onClear}>Clear</button>
        <button className="btn btn-success" onClick={onExport} disabled={!hasResults}>
          ⬇ Export CSV
        </button>
        <span style={{ marginLeft: 'auto', fontSize: '12px', color: 'var(--muted)', alignSelf: 'center' }}>
          All fields optional · combined with AND logic
        </span>
      </div>
    </div>
  );
}
