export default function TopBar({ user, onLogout }) {
  return (
    <div className="top-bar">
      <div className="top-bar-left">
        <span style={{ fontSize: '20px' }}>🗄️</span>
        <div>
          <h1>Salutary Contact Search</h1>
          <div className="sub">salarysql58 · Salutary · dbo.tbl_contact</div>
        </div>
      </div>
      <div className="top-bar-right">
        <div className="badge">
          <div className="dot" />
          <span>{user}</span>
        </div>
        <button className="btn-logout" onClick={onLogout}>Sign Out</button>
      </div>
    </div>
  );
}
