import { jsonResponse, HttpError } from "../../lib/http.js";

export async function onRequestGet(context) {
  const { env, request } = context;
  if (!env.IMG_BUCKET) {
    throw new HttpError(
      "Falta el binding R2 IMG_BUCKET en Cloudflare Pages.",
      500,
    );
  }

  const url = new URL(request.url);
  const baseKey = String(url.searchParams.get("baseKey") || "")
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .replace(/\.(avif|jpg|jpeg)$/i, "");
  const tmpKey = String(url.searchParams.get("tmpKey") || "").trim();

  if (!baseKey) {
    throw new HttpError("Falta parámetro baseKey.", 400);
  }

  const [avifHead, jpgHead, tmpHead] = await Promise.all([
    env.IMG_BUCKET.head(`${baseKey}.avif`),
    env.IMG_BUCKET.head(`${baseKey}.jpg`),
    tmpKey ? env.IMG_BUCKET.head(tmpKey) : Promise.resolve(null),
  ]);

  const ready = Boolean(avifHead && jpgHead);
  return jsonResponse({
    baseKey,
    ready,
    hasAvif: Boolean(avifHead),
    hasJpg: Boolean(jpgHead),
    tmpPending: Boolean(tmpHead),
  });
}
