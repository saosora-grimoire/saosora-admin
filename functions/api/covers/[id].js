import { jsonResponse, HttpError } from "../../lib/http.js";
import { padNovelId } from "../../lib/markdown.js";

export async function onRequestGet(context) {
  const { env, params } = context;
  if (!env.IMG_BUCKET) {
    throw new HttpError(
      "Falta el binding R2 IMG_BUCKET en Cloudflare Pages.",
      500,
    );
  }

  const novelId = padNovelId(params.id);
  if (novelId === "000") {
    return jsonResponse({ coversBaseURL: "", items: [] });
  }

  const coversBaseURL = (
    env.COVERS_BASE_URL || "https://img.saosoragrimoire.com"
  ).replace(/\/+$/, "");
  const prefix = `${novelId}/`;
  const map = new Map();

  let cursor = undefined;
  let truncated = true;
  while (truncated) {
    const listed = await env.IMG_BUCKET.list({ prefix, cursor, limit: 1000 });
    for (const obj of listed.objects || []) {
      const rel = obj.key.slice(prefix.length);
      const match = rel.match(/^(.+)\.(avif|jpg|jpeg)$/i);
      if (!match) continue;
      const basePath = match[1];
      const ext = match[2].toLowerCase();
      const entry = map.get(basePath) || {
        path: basePath,
        hasAvif: false,
        hasJpg: false,
        avifUrl: `${coversBaseURL}/${novelId}/${basePath}.avif`,
        jpgUrl: `${coversBaseURL}/${novelId}/${basePath}.jpg`,
        size: 0,
      };
      if (ext === "avif") entry.hasAvif = true;
      else entry.hasJpg = true;
      entry.size = Math.max(entry.size, obj.size || 0);
      map.set(basePath, entry);
    }
    truncated = Boolean(listed.truncated);
    cursor = listed.cursor;
  }

  const items = [...map.values()].sort((a, b) =>
    a.path.localeCompare(b.path, "es", { numeric: true }),
  );

  return jsonResponse({
    novelId,
    coversBaseURL,
    items,
  });
}
