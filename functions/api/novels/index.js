import { jsonResponse, parseJsonBody, HttpError } from "../../lib/http.js";
import {
  getGitHubConfig,
  fetchAllNovelsViaGraphQL,
  putRepoFile,
} from "../../lib/github.js";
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

const DEFAULT_DEMOGRAFIAS = [
  "Shounen (Juvenil, Chicos)",
  "Seinen (Maduro, Adultos)",
  "Shoujo (Juvenil, Chicas)",
  "Josei (Maduro, Adultas)",
];

function slugifyFilename(input) {
  return String(input || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function onRequestGet(context) {
  const cfg = getGitHubConfig(context.env);
  const files = await fetchAllNovelsViaGraphQL(cfg);

  const novels = [];
  const genreSet = new Set();
  const demoSet = new Set(DEFAULT_DEMOGRAFIAS);
  let maxIdNum = 0;

  for (const file of files) {
    try {
      const { data } = parseFrontMatter(file.text);
      const id = padNovelId(data.id);
      const idNum = Number.parseInt(id, 10);
      if (Number.isFinite(idNum) && idNum > maxIdNum) {
        maxIdNum = idNum;
      }

      const demo = String(data.demografia || "").trim();
      if (demo) demoSet.add(demo);

      const generos = Array.isArray(data.generos)
        ? data.generos.map((g) => String(g).trim()).filter(Boolean)
        : [];
      for (const g of generos) genreSet.add(g);

      let totalVolumenes = 0;
      if (Array.isArray(data.descargas)) {
        for (const group of data.descargas) {
          if (Array.isArray(group.volumenes)) {
            totalVolumenes += group.volumenes.length;
          }
        }
      }

      novels.push({
        slug: file.slug,
        id,
        title: String(data.title || file.slug),
        nombreJapones: String(data.nombreJapones || ""),
        nombreCoreano: String(data.nombreCoreano || ""),
        nombreChino: String(data.nombreChino || ""),
        nombreIngles: String(data.nombreIngles || ""),
        autor: String(data.autor || ""),
        portada: String(data.portada || ""),
        estado: String(data.estado || ""),
        contenidoAdulto: data.contenidoAdulto === true,
        draft: data.draft === true,
        totalVolumenes,
      });
    } catch {
      novels.push({
        slug: file.slug,
        id: "000",
        title: file.slug,
        nombreJapones: "",
        nombreCoreano: "",
        nombreChino: "",
        nombreIngles: "",
        autor: "",
        portada: "",
        estado: "",
        contenidoAdulto: false,
        draft: false,
        totalVolumenes: 0,
      });
    }
  }

  novels.sort((a, b) =>
    a.title.localeCompare(b.title, "es", { sensitivity: "base" }),
  );

  return jsonResponse({
    novels,
    nextId: String(maxIdNum + 1).padStart(3, "0"),
    demografias: [...demoSet],
    generos: [...genreSet].sort((a, b) =>
      a.localeCompare(b, "es", { sensitivity: "base" }),
    ),
  });
}

export async function onRequestPost(context) {
  const cfg = getGitHubConfig(context.env);
  const body = await parseJsonBody(context.request);

  const rawSlug = body.slug || body.title;
  const slug = slugifyFilename(rawSlug);
  if (!slug) {
    throw new HttpError("El slug del archivo es inválido.", 400);
  }

  const rawNovel = body.novel || body;
  const r2Renames = normalizeR2Renames(body.r2Renames);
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

  const markdown = serializeNovelMarkdown(novelData);
  const filePath = `content/novelas/${slug}.md`;
  const commitMsg = `feat(novelas): crear ${slug}`;

  const result = await putRepoFile(
    cfg,
    filePath,
    markdown,
    commitMsg,
    context.data.user,
  );
  const r2Result = await renameScanSlugsInR2(
    context.env.IMG_BUCKET,
    novelData.id,
    r2Renames,
  );

  return jsonResponse(
    {
      ok: true,
      slug,
      path: filePath,
      sha: result?.content?.sha || null,
      commitSha: result?.commit?.sha || null,
      r2Moved: r2Result.moved,
    },
    201,
  );
}
