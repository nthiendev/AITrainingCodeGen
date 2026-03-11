function pageRange(cur, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = [1];
  if (cur > 3) pages.push('…');
  for (let p = Math.max(2, cur - 1); p <= Math.min(total - 1, cur + 1); p++) pages.push(p);
  if (cur < total - 2) pages.push('…');
  pages.push(total);
  return pages;
}

export default function Pagination({ total, page, pageSize, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  const info = total === 0 ? '' : `Showing ${start}–${end} of ${total}`;

  return (
    <div className="pagination">
      <div className="info">{info}</div>
      <div className="page-btns">
        <button className="page-btn" disabled={page === 1} onClick={() => onPageChange(1)}>«</button>
        <button className="page-btn" disabled={page === 1} onClick={() => onPageChange(page - 1)}>‹</button>
        {pageRange(page, totalPages).map((p, i) =>
          p === '…'
            ? <span key={`ellipsis-${i}`} style={{ padding: '0 4px' }}>…</span>
            : <button
                key={p}
                className={`page-btn${p === page ? ' active' : ''}`}
                onClick={() => onPageChange(p)}
              >{p}</button>
        )}
        <button className="page-btn" disabled={page === totalPages} onClick={() => onPageChange(page + 1)}>›</button>
        <button className="page-btn" disabled={page === totalPages} onClick={() => onPageChange(totalPages)}>»</button>
      </div>
    </div>
  );
}
