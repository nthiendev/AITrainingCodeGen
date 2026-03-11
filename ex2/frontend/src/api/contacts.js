const API_BASE = '';

export async function checkHealth() {
  const res = await fetch(`${API_BASE}/api/health`);
  if (!res.ok) throw new Error('Cannot reach backend server.');
  return res.json();
}

export async function searchContacts(params) {
  const res = await fetch(`${API_BASE}/api/contacts/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function getDepartments() {
  const res = await fetch(`${API_BASE}/api/contacts/departments`);
  if (!res.ok) return [];
  return res.json();
}

export async function getGrades() {
  const res = await fetch(`${API_BASE}/api/contacts/grades`);
  if (!res.ok) return [];
  return res.json();
}

export async function getIndustries() {
  const res = await fetch(`${API_BASE}/api/contacts/industries`);
  if (!res.ok) return [];
  return res.json();
}
