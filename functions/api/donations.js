import { jsonResponse, parseJsonBody, HttpError } from "../lib/http.js";
import { getGitHubConfig, getRepoFile, putRepoFile } from "../lib/github.js";
import {
  parseFrontMatter,
  serializeDonationsMarkdown,
} from "../lib/markdown.js";

const DONATIONS_PATH = "content/donaciones/_index.md";

function normalizeDates(obj) {
  if (obj instanceof Date) return obj.toISOString().slice(0, 10);
  if (Array.isArray(obj)) return obj.map(normalizeDates);
  if (obj && typeof obj === "object") {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = normalizeDates(v);
    }
    return out;
  }
  return obj;
}

export async function onRequestGet(context) {
  const cfg = getGitHubConfig(context.env);
  const file = await getRepoFile(cfg, DONATIONS_PATH);
  const { data, body } = parseFrontMatter(file.content);
  const normalized = normalizeDates(data);

  return jsonResponse({
    sha: file.sha,
    path: file.path,
    title: normalized.title || "Donaciones",
    description: normalized.description || "",
    historialDonaciones: Array.isArray(normalized.historialDonaciones)
      ? normalized.historialDonaciones
      : [],
    body,
  });
}

export async function onRequestPut(context) {
  const cfg = getGitHubConfig(context.env);
  const payload = await parseJsonBody(context.request);

  if (!payload.sha) {
    throw new HttpError(
      "Falta el SHA del archivo para evitar sobrescrituras.",
      400,
    );
  }
  if (!Array.isArray(payload.historialDonaciones)) {
    throw new HttpError("historialDonaciones debe ser un arreglo.", 400);
  }

  const file = await getRepoFile(cfg, DONATIONS_PATH);
  const { data, body } = parseFrontMatter(file.content);
  const markdown = serializeDonationsMarkdown(
    data,
    payload.historialDonaciones,
    body,
  );

  const result = await putRepoFile(
    cfg,
    DONATIONS_PATH,
    markdown,
    "chore(donaciones): actualizar historial de donaciones",
    context.data.user,
    payload.sha,
  );

  return jsonResponse({
    ok: true,
    path: DONATIONS_PATH,
    sha: result?.content?.sha || null,
    commitSha: result?.commit?.sha || null,
  });
}
