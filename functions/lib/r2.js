import { HttpError } from "./http.js";
import { padNovelId } from "./markdown.js";

export function sanitizeR2Segment(val) {
  return String(val || "")
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "");
}

export function normalizeR2Renames(renames) {
  if (!Array.isArray(renames)) return [];
  const out = [];
  for (const item of renames) {
    const from = sanitizeR2Segment(item?.from);
    const to = sanitizeR2Segment(item?.to);
    if (!from || !to || from === to) continue;
    out.push({ from, to });
  }
  return out;
}

export function rewriteCoverPathForRenames(portada, renames) {
  const clean = String(portada || "")
    .trim()
    .replace(/^\/+/, "");
  if (!clean) return clean;
  for (const { from, to } of normalizeR2Renames(renames)) {
    const prefix = `${from}/`;
    if (clean.startsWith(prefix)) {
      return `${to}/${clean.slice(prefix.length)}`;
    }
  }
  return clean;
}

async function listKeysByPrefix(bucket, prefix) {
  const keys = [];
  let cursor = undefined;
  let truncated = true;
  while (truncated) {
    const listed = await bucket.list({ prefix, cursor, limit: 1000 });
    for (const obj of listed.objects || []) {
      keys.push(obj.key);
    }
    truncated = Boolean(listed.truncated);
    cursor = listed.cursor;
  }
  return keys;
}

async function copyAndDeletePrefix(bucket, fromPrefix, toPrefix) {
  const keys = await listKeysByPrefix(bucket, fromPrefix);
  if (keys.length === 0) return 0;

  for (const oldKey of keys) {
    const rel = oldKey.slice(fromPrefix.length);
    const newKey = `${toPrefix}${rel}`;
    const obj = await bucket.get(oldKey);
    if (!obj) continue;
    const body = await obj.arrayBuffer();
    await bucket.put(newKey, body, {
      httpMetadata: obj.httpMetadata,
      customMetadata: obj.customMetadata,
    });
  }

  for (let i = 0; i < keys.length; i += 1000) {
    await bucket.delete(keys.slice(i, i + 1000));
  }

  return keys.length;
}

/**
 * Moves R2 objects under `<novelId>/<from>/` to `<novelId>/<to>/` for each rename.
 * Stages via a temporary prefix when a target slug collides with another rename's source.
 */
export async function renameScanSlugsInR2(bucket, rawNovelId, rawRenames) {
  const renames = normalizeR2Renames(rawRenames);
  const novelId = padNovelId(rawNovelId);
  if (renames.length === 0 || novelId === "000") {
    return { moved: 0, renames: [] };
  }

  if (!bucket) {
    throw new HttpError(
      "Falta el binding R2 IMG_BUCKET en Cloudflare Pages.",
      500,
    );
  }

  const hasOverlap = renames.some((r, idx) =>
    renames.some(
      (other, oIdx) =>
        idx !== oIdx && (r.to === other.from || r.from === other.to),
    ),
  );

  let moved = 0;
  if (!hasOverlap) {
    for (const { from, to } of renames) {
      moved += await copyAndDeletePrefix(
        bucket,
        `${novelId}/${from}/`,
        `${novelId}/${to}/`,
      );
    }
    return { moved, renames };
  }

  const stageId = `_tmp/rename-${crypto.randomUUID()}`;
  const staged = [];
  for (let i = 0; i < renames.length; i += 1) {
    const { from, to } = renames[i];
    const tmpPrefix = `${stageId}/${i}/`;
    const count = await copyAndDeletePrefix(
      bucket,
      `${novelId}/${from}/`,
      tmpPrefix,
    );
    if (count > 0) {
      staged.push({ tmpPrefix, toPrefix: `${novelId}/${to}/` });
    }
  }
  for (const { tmpPrefix, toPrefix } of staged) {
    moved += await copyAndDeletePrefix(bucket, tmpPrefix, toPrefix);
  }

  return { moved, renames };
}
