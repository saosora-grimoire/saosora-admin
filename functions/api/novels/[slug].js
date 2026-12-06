import { jsonResponse, parseJsonBody, HttpError } from "../../lib/http.js";
import { getGitHubConfig, getRepoFile, putRepoFile } from "../../lib/github.js";
import {
  parseFrontMatter,
  padNovelId,
  serializeNovelMarkdown,
} from "../../lib/markdown.js";
import {
  normalizeR2Renames,
  renameScanSlugsInR2,
  rewriteCoverPathForRenames,
} from "../../lib/r2.js";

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

function validateSlug(slug) {
  const clean = String(slug || "").trim();
  if (!clean || !/^[a-z0-9][a-z0-9-]*$/i.test(clean)) {
    throw new HttpError("Slug de novela inválido.", 400);
  }
  return clean;
}

export async function onRequestGet(context) {
  const slug = validateSlug(context.params.slug);
  const cfg = getGitHubConfig(context.env);
  const filePath = `content/novelas/${slug}.md`;

  const file = await getRepoFile(cfg, filePath);
  const { data, body } = parseFrontMatter(file.content);
  const normalized = normalizeDates(data);
  normalized.id = padNovelId(normalized.id);

  return jsonResponse({
    slug,
    sha: file.sha,
    path: file.path,
    novel: normalized,
    body,
  });
}

export async function onRequestPut(context) {
  const slug = validateSlug(context.params.slug);
  const cfg = getGitHubConfig(context.env);
  const payload = await parseJsonBody(context.request);

  if (!payload.sha) {
    throw new HttpError(
      "Falta el SHA del archivo para evitar sobrescrituras.",
      400,
    );
  }

  const rawNovel = payload.novel || payload;
  const r2Renames = normalizeR2Renames(payload.r2Renames);
  const novelData =
    r2Renames.length > 0 && rawNovel.portada
      ? {
          ...rawNovel,
          portada: rewriteCoverPathForRenames(rawNovel.portada, r2Renames),
        }
      : rawNovel;

  if (
    r2Renames.length > 0 &&
    padNovelId(novelData.id) !== "000" &&
    !context.env.IMG_BUCKET
  ) {
    throw new HttpError(
      "Falta el binding R2 IMG_BUCKET en Cloudflare Pages.",
      500,
    );
  }

  const markdown = serializeNovelMarkdown(novelData, payload.body || "");
  const filePath = `content/novelas/${slug}.md`;
  const commitMsg = `chore(novelas): actualizar ${slug}`;

  const result = await putRepoFile(
    cfg,
    filePath,
    markdown,
    commitMsg,
    context.data.user,
    payload.sha,
  );
  const r2Result = await renameScanSlugsInR2(
    context.env.IMG_BUCKET,
    novelData.id,
    r2Renames,
  );

  return jsonResponse({
    ok: true,
    slug,
    path: filePath,
    sha: result?.content?.sha || null,
    commitSha: result?.commit?.sha || null,
    r2Moved: r2Result.moved,
  });
}
