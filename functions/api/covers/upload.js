import { jsonResponse, HttpError } from "../../lib/http.js";
import { getGitHubConfig, dispatchCoverWorkflow } from "../../lib/github.js";
import { padNovelId } from "../../lib/markdown.js";

function sanitizeSegment(val) {
  return String(val || "")
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "");
}

export async function onRequestPost(context) {
  const { env, request } = context;
  if (!env.IMG_BUCKET) {
    throw new HttpError(
      "Falta el binding R2 IMG_BUCKET en Cloudflare Pages.",
      500,
    );
  }

  const cfg = getGitHubConfig(env);
  const form = await request.formData();
  const file = form.get("file");
  const novelId = padNovelId(form.get("novelId"));
  const scanSlug = sanitizeSegment(form.get("scanSlug"));
  const fileName = sanitizeSegment(
    String(form.get("fileName") || "").replace(
      /\.(avif|jpg|jpeg|png|webp)$/i,
      "",
    ),
  );

  if (!file || typeof file.arrayBuffer !== "function") {
    throw new HttpError("Debes adjuntar un archivo de imagen.", 400);
  }
  if (novelId === "000" || !scanSlug || !fileName) {
    throw new HttpError("Faltan novelId, scanSlug o fileName válidos.", 400);
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new HttpError("La imagen supera el límite máximo de 25 MB.", 413);
  }

  const tmpKey = `_tmp/${crypto.randomUUID()}`;
  const buffer = await file.arrayBuffer();

  await env.IMG_BUCKET.put(tmpKey, buffer, {
    httpMetadata: {
      contentType: file.type || "application/octet-stream",
    },
  });

  await dispatchCoverWorkflow(cfg, {
    tmpKey,
    novelId,
    scanSlug,
    fileName,
  });

  return jsonResponse(
    {
      ok: true,
      tmpKey,
      targetBaseKey: `${novelId}/${scanSlug}/${fileName}`,
      shortPath: `${scanSlug}/${fileName}`,
    },
    202,
  );
}
