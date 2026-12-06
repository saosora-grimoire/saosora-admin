import yaml from "js-yaml";
import { HttpError } from "./http.js";

const FRONT_MATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

export function parseFrontMatter(rawText) {
  const match = String(rawText || "").match(FRONT_MATTER_RE);
  if (!match) {
    throw new HttpError(
      "El archivo Markdown no tiene un bloque YAML válido.",
      422,
    );
  }
  const data = yaml.load(match[1]) || {};
  return {
    data,
    body: match[2] || "",
  };
}

export function padNovelId(rawId) {
  const digits = String(rawId ?? "").replace(/\D/g, "");
  if (!digits) return "000";
  return digits.slice(-3).padStart(3, "0");
}

function cleanString(val) {
  return String(val ?? "").trim();
}

function cleanOptionalMultiline(val) {
  return String(val ?? "")
    .replace(/\r\n/g, "\n")
    .trim();
}

function normalizeVolume(vol) {
  const out = {};
  const num = Number(vol.numero);
  out.numero = Number.isFinite(num) ? num : 0;

  const variante = cleanString(vol.variante);
  if (variante) out.variante = variante;

  if (
    vol.orden !== undefined &&
    vol.orden !== null &&
    String(vol.orden).trim() !== ""
  ) {
    const ord = Number(vol.orden);
    if (Number.isFinite(ord)) out.orden = ord;
  }

  const sufijoPortada = cleanString(vol.sufijoPortada);
  if (sufijoPortada) out.sufijoPortada = sufijoPortada;

  const archivoPortada = cleanString(vol.archivoPortada).replace(
    /\.(avif|jpg|jpeg)$/i,
    "",
  );
  if (archivoPortada) out.archivoPortada = archivoPortada;

  out.estado =
    cleanString(vol.estado) === "no publicado" ? "no publicado" : "publicado";

  const fecha = cleanString(vol.fechaActualizacion);
  if (fecha) out.fechaActualizacion = fecha;

  const creditos = {};
  const traductor = cleanString(vol.creditos?.traductor);
  const grupoCred = cleanString(vol.creditos?.grupo);
  const maquetador = cleanString(vol.creditos?.maquetador);
  if (traductor) creditos.traductor = traductor;
  if (grupoCred) creditos.grupo = grupoCred;
  if (maquetador) creditos.maquetador = maquetador;
  if (Object.keys(creditos).length > 0) {
    out.creditos = creditos;
  }

  const patreon = cleanString(vol.patreon);
  const mediafire = cleanString(vol.mediafire);
  if (patreon) {
    out.patreon = patreon;
  } else {
    out.mediafire = mediafire || "#";
  }

  return out;
}

export function normalizeNovelPayload(input) {
  const doc = {};

  doc.title = cleanString(input.title);
  if (!doc.title)
    throw new HttpError("El título de la novela es obligatorio.", 400);

  doc.description = cleanString(input.description);
  if (input.draft === true) doc.draft = true;

  doc.id = padNovelId(input.id);

  const nombreCoreano = cleanString(input.nombreCoreano);
  const nombreChino = cleanString(input.nombreChino);
  const nombreJapones = cleanString(input.nombreJapones);
  if (nombreCoreano) {
    doc.nombreCoreano = nombreCoreano;
  } else if (nombreChino) {
    doc.nombreChino = nombreChino;
  } else if (nombreJapones) {
    doc.nombreJapones = nombreJapones;
  } else if (
    Object.hasOwn(input, "nombreCoreano") &&
    !Object.hasOwn(input, "nombreJapones")
  ) {
    doc.nombreCoreano = "";
  } else if (
    Object.hasOwn(input, "nombreChino") &&
    !Object.hasOwn(input, "nombreJapones")
  ) {
    doc.nombreChino = "";
  } else {
    doc.nombreJapones = "";
  }

  doc.nombreIngles = cleanString(input.nombreIngles);
  doc.autor = cleanString(input.autor);
  doc.ilustrador = cleanString(input.ilustrador);
  doc.demografia = cleanString(input.demografia);

  const generos = Array.isArray(input.generos)
    ? [...new Set(input.generos.map(cleanString).filter(Boolean))]
    : [];
  doc.generos = generos;

  doc.portada = cleanString(input.portada)
    .replace(/^\/+/, "")
    .replace(/\.(avif|jpg|jpeg)$/i, "");

  if (cleanString(input.estado).toLowerCase() === "finalizado") {
    doc.estado = "finalizado";
  }
  if (input.sinTraduccion === true) {
    doc.sinTraduccion = true;
  }
  if (input.contenidoAdulto === true) {
    doc.contenidoAdulto = true;
  }

  const relacionadas = Array.isArray(input.relacionadas)
    ? [
        ...new Set(
          input.relacionadas
            .map((r) => padNovelId(r))
            .filter((r) => r !== "000"),
        ),
      ]
    : [];
  if (relacionadas.length > 0) {
    doc.relacionadas = relacionadas;
  }

  const nota = cleanOptionalMultiline(input.nota);
  if (nota) {
    doc.nota = `${nota}\n`;
  }

  const sinopsis = cleanOptionalMultiline(input.sinopsis);
  doc.sinopsis = sinopsis ? `${sinopsis}\n` : "";

  const descargas = Array.isArray(input.descargas)
    ? input.descargas
        .map((group) => {
          const g = { grupo: cleanString(group.grupo) };
          const slugGrupo = cleanString(group.slugGrupo).replace(
            /^\/+|\/+$/g,
            "",
          );
          if (slugGrupo) g.slugGrupo = slugGrupo;
          g.volumenes = Array.isArray(group.volumenes)
            ? group.volumenes.map(normalizeVolume)
            : [];
          return g;
        })
        .filter((g) => g.grupo || g.volumenes.length > 0)
    : [];

  if (descargas.length > 0) {
    doc.descargas = descargas;
  }

  return doc;
}

function dumpYamlFrontMatter(doc) {
  return yaml.dump(doc, {
    lineWidth: -1,
    noRefs: true,
    quotingType: '"',
    forceQuotes: false,
  });
}

export function serializeNovelMarkdown(input, body = "") {
  const doc = normalizeNovelPayload(input);
  const dumped = dumpYamlFrontMatter(doc);
  const suffix = body && body.trim() ? `\n${body.trim()}\n` : "";
  return `---\n${dumped}---${suffix ? suffix : "\n"}`;
}

export function serializeDonationsMarkdown(
  existingData,
  historialDonaciones,
  body = "",
) {
  const cleanedHistory = (
    Array.isArray(historialDonaciones) ? historialDonaciones : []
  ).map((item) => {
    const entry = {
      monto: cleanString(item.monto),
      fecha: cleanString(item.fecha),
    };
    const mensaje = cleanString(item.mensaje);
    if (mensaje) entry.mensaje = mensaje;
    return entry;
  });

  const doc = {
    title: existingData?.title || "Donaciones",
    description:
      existingData?.description ||
      "Apoya las maquetaciones de novelas ligeras en formato ePub de Saosora mediante PayPal o suscripción mensual en Patreon.",
    historialDonaciones: cleanedHistory,
  };

  const dumped = dumpYamlFrontMatter(doc);
  const suffix = body && body.trim() ? `\n${body.trim()}\n` : "";
  return `---\n${dumped}---${suffix ? suffix : "\n"}`;
}

export function serializeAboutMarkdown(existingData, payload) {
  const doc = {
    ...(existingData && typeof existingData === "object" ? existingData : {}),
    title: cleanString(payload?.title) || "Sobre mí",
  };
  const description = cleanString(payload?.description);
  if (description) {
    doc.description = description;
  } else {
    delete doc.description;
  }

  const dumped = dumpYamlFrontMatter(doc);
  const cleanBody = cleanOptionalMultiline(payload?.body);
  return cleanBody
    ? `---\n${dumped}---\n\n${cleanBody}\n`
    : `---\n${dumped}---\n`;
}
