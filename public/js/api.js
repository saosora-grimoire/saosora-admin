async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(options.headers || {}),
    },
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }

  if (!res.ok) {
    const err = new Error(data?.error || `Error HTTP ${res.status}`);
    err.status = res.status;
    err.details = data?.details;
    throw err;
  }
  return data;
}

export const api = {
  getMe: () => apiFetch("/api/me"),
  listNovels: () => apiFetch("/api/novels"),
  getNovel: (slug) => apiFetch(`/api/novels/${encodeURIComponent(slug)}`),
  createNovel: (payload) =>
    apiFetch("/api/novels", { method: "POST", body: JSON.stringify(payload) }),
  updateNovel: (slug, payload) =>
    apiFetch(`/api/novels/${encodeURIComponent(slug)}`, { method: "PUT", body: JSON.stringify(payload) }),
  listCovers: (id) => apiFetch(`/api/covers/${encodeURIComponent(id)}`),
  uploadCover: (formData) =>
    apiFetch("/api/covers/upload", { method: "POST", body: formData }),
  checkCoverStatus: (baseKey, tmpKey) =>
    apiFetch(
      `/api/covers/status?baseKey=${encodeURIComponent(baseKey)}&tmpKey=${encodeURIComponent(tmpKey || "")}`,
    ),
  getDonations: () => apiFetch("/api/donations"),
  updateDonations: (payload) =>
    apiFetch("/api/donations", { method: "PUT", body: JSON.stringify(payload) }),
};
