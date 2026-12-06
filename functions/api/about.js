import { jsonResponse, parseJsonBody, HttpError } from "../lib/http.js";
import { getGitHubConfig, getRepoFile, putRepoFile } from "../lib/github.js";
import {
  parseFrontMatter,
  serializeAboutMarkdown,
} from "../lib/markdown.js";

const ABOUT_PATH = "content/sobre-mi/_index.md";

export async function onRequestGet(context) {
  const cfg = getGitHubConfig(context.env);
  const file = await getRepoFile(cfg, ABOUT_PATH);
  const { data, body } = parseFrontMatter(file.content);

  return jsonResponse({
    sha: file.sha,
    path: file.path,
    title:
      typeof data.title === "string" && data.title.trim()
        ? data.title.trim()
        : "Sobre mí",
    description:
      typeof data.description === "string" ? data.description.trim() : "",
    body: String(body || "")
      .replace(/\r\n/g, "\n")
      .replace(/^\n+/, ""),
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
  if (typeof payload.body !== "string") {
    throw new HttpError("El contenido Markdown (body) debe ser texto.", 400);
  }

  const file = await getRepoFile(cfg, ABOUT_PATH);
  const { data } = parseFrontMatter(file.content);
  const markdown = serializeAboutMarkdown(data, payload);

  const result = await putRepoFile(
    cfg,
    ABOUT_PATH,
    markdown,
    "chore(sobre-mi): actualizar página sobre mí",
    context.data.user,
    payload.sha,
  );

  return jsonResponse({
    ok: true,
    path: ABOUT_PATH,
    sha: result?.content?.sha || null,
    commitSha: result?.commit?.sha || null,
  });
}
