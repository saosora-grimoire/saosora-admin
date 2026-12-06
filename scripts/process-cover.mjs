import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import sharp from "sharp";
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Procesa un buffer de imagen en memoria generando .avif y .jpg desde una fuente maestra .raw().
 * @param {Buffer} inputBuffer
 * @returns {Promise<{ avifBuffer: Buffer, jpgBuffer: Buffer, width: number, height: number }>}
 */
export async function processCoverBuffer(inputBuffer) {
  const { data: masterRaw, info } = await sharp(inputBuffer)
    .rotate()
    .flatten({ background: "#ffffff" })
    .toColourspace("srgb")
    .resize({
      width: 700,
      withoutEnlargement: true,
      kernel: sharp.kernel.lanczos3,
    })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const rawOptions = {
    raw: {
      width: info.width,
      height: info.height,
      channels: info.channels,
    },
  };

  const [jpgBuffer, avifBuffer] = await Promise.all([
    sharp(masterRaw, rawOptions)
      .jpeg({
        quality: 75,
        mozjpeg: true,
        progressive: true,
        optimizeScans: true,
        trellisQuantisation: true,
        overshootDeringing: true,
        quantisationTable: 3,
        chromaSubsampling: "4:2:0",
      })
      .toBuffer(),
    sharp(masterRaw, rawOptions)
      .avif({
        quality: 55,
        effort: 4,
        chromaSubsampling: "4:2:0",
      })
      .toBuffer(),
  ]);

  return {
    avifBuffer,
    jpgBuffer,
    width: info.width,
    height: info.height,
  };
}

function sanitizeSegment(value, pattern) {
  return String(value || "")
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .replace(pattern, "");
}

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

async function runCli() {
  const args = process.argv.slice(2);
  const localIdx = args.indexOf("--local-test");
  if (localIdx !== -1) {
    const inputPath = args[localIdx + 1];
    const outDir = args[localIdx + 2] || ".";
    if (!inputPath) throw new Error("Uso: --local-test <inputPath> [outDir]");
    const inputBuffer = await fs.readFile(inputPath);
    const { avifBuffer, jpgBuffer, width, height } =
      await processCoverBuffer(inputBuffer);
    await fs.mkdir(outDir, { recursive: true });
    await fs.writeFile(path.join(outDir, "test-cover.avif"), avifBuffer);
    await fs.writeFile(path.join(outDir, "test-cover.jpg"), jpgBuffer);
    console.log(
      `OK ${width}x${height} | avif=${avifBuffer.length}B | jpg=${jpgBuffer.length}B`,
    );
    return;
  }

  const {
    R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY,
    R2_BUCKET_NAME = "img",
    TMP_KEY,
    NOVEL_ID,
    SCAN_SLUG,
    FILE_NAME,
  } = process.env;

  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
    throw new Error(
      "Faltan credenciales R2_ACCOUNT_ID, R2_ACCESS_KEY_ID o R2_SECRET_ACCESS_KEY.",
    );
  }
  if (!TMP_KEY || !NOVEL_ID || !SCAN_SLUG || !FILE_NAME) {
    throw new Error(
      "Faltan variables de entrada: TMP_KEY, NOVEL_ID, SCAN_SLUG o FILE_NAME.",
    );
  }

  const novelId = sanitizeSegment(NOVEL_ID, /[^0-9]/g).padStart(3, "0");
  const scanSlug = sanitizeSegment(SCAN_SLUG, /[^a-zA-Z0-9._-]/g);
  const fileName = sanitizeSegment(
    FILE_NAME.replace(/\.(avif|jpg|jpeg|png|webp)$/i, ""),
    /[^a-zA-Z0-9._-]/g,
  );

  if (!novelId || !scanSlug || !fileName) {
    throw new Error(
      `Ruta destino inválida: ${novelId}/${scanSlug}/${fileName}`,
    );
  }

  const baseKey = `${novelId}/${scanSlug}/${fileName}`;
  const s3 = new S3Client({
    region: "auto",
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
    },
  });

  try {
    console.log(`Descargando temporal: ${TMP_KEY}`);
    const obj = await s3.send(
      new GetObjectCommand({ Bucket: R2_BUCKET_NAME, Key: TMP_KEY }),
    );
    const inputBuffer = await streamToBuffer(obj.Body);

    console.log(
      `Procesando portada (${inputBuffer.length} bytes) -> ${baseKey}.{avif,jpg}`,
    );
    const { avifBuffer, jpgBuffer, width, height } =
      await processCoverBuffer(inputBuffer);
    console.log(
      `Procesado ${width}x${height} | AVIF: ${avifBuffer.length} B | JPG: ${jpgBuffer.length} B`,
    );

    await Promise.all([
      s3.send(
        new PutObjectCommand({
          Bucket: R2_BUCKET_NAME,
          Key: `${baseKey}.avif`,
          Body: avifBuffer,
          ContentType: "image/avif",
          CacheControl: "public, max-age=31536000, immutable",
        }),
      ),
      s3.send(
        new PutObjectCommand({
          Bucket: R2_BUCKET_NAME,
          Key: `${baseKey}.jpg`,
          Body: jpgBuffer,
          ContentType: "image/jpeg",
          CacheControl: "public, max-age=31536000, immutable",
        }),
      ),
    ]);

    console.log(`Subida completada en R2: ${baseKey}.avif y ${baseKey}.jpg`);
  } finally {
    try {
      await s3.send(
        new DeleteObjectCommand({ Bucket: R2_BUCKET_NAME, Key: TMP_KEY }),
      );
      console.log(`Temporal eliminado: ${TMP_KEY}`);
    } catch (cleanupErr) {
      console.warn(
        `No se pudo eliminar temporal ${TMP_KEY}:`,
        cleanupErr.message,
      );
    }
  }
}

const isMainModule =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  runCli().catch((err) => {
    console.error("Error procesando portada:", err);
    process.exit(1);
  });
}
