function extractFallbackErrorMessage(text, status) {
  const raw = String(text || "").trim();
  if (!raw) {
    return `Error HTTP ${status}`;
  }
  const looksLikeHtml =
    /^<!doctype\s+html/i.test(raw) ||
    /^<html[\s>]/i.test(raw) ||
    /<\/(html|head|body|script)>/i.test(raw);
  if (looksLikeHtml) {
    if (status === 401 || status === 403) {
      return `Sesión expirada o sin acceso (HTTP ${status}). Recarga la página e inicia sesión nuevamente.`;
    }
    return `Error del servidor (HTTP ${status}). Intenta nuevamente en unos momentos.`;
  }
  return raw.length > 240 ? `${raw.slice(0, 240)}…` : raw;
}

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      ...(options.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...(options.headers || {}),
    },
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: extractFallbackErrorMessage(text, res.status) };
  }

  if (!res.ok) {
    const err = new Error(
      data?.error || extractFallbackErrorMessage(text, res.status),
    );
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
    apiFetch(`/api/novels/${encodeURIComponent(slug)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  listCovers: (id) => apiFetch(`/api/covers/${encodeURIComponent(id)}`),
  uploadCover: (formData, options = {}) =>
    apiFetch("/api/covers/upload", {
      ...options,
      method: "POST",
      body: formData,
    }),
  checkCoverStatus: (baseKey, tmpKey, options = {}) => {
    const params = new URLSearchParams({
      baseKey: baseKey || "",
      tmpKey: tmpKey || "",
    });
    return apiFetch(`/api/covers/status?${params.toString()}`, options);
  },
  getDonations: () => apiFetch("/api/donations"),
  updateDonations: (payload) =>
    apiFetch("/api/donations", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  getAbout: () => apiFetch("/api/about"),
  updateAbout: (payload) =>
    apiFetch("/api/about", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
};
