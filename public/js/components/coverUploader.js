import { api } from "../api.js?v=1.3";
import { createFieldId } from "./formField.js?v=1.3";

const MAX_POLL_ATTEMPTS = 30;
const POLL_INTERVAL_MS = 3000;
const POLL_DEADLINE_MS = 95_000;

function sleep(ms, signal) {
  if (signal?.aborted) {
    return Promise.reject(signal.reason);
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timerId);
      reject(signal.reason);
    };
    const timerId = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export function createCoverUploader({
  getNovelId,
  getScanSlug,
  initialFileName = "v01",
  onUploaded,
  notify,
}) {
  const box = document.createElement("div");
  box.className = "coverUploader";

  const row1 = document.createElement("div");
  row1.className = "coverUploaderRow";

  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.className = "input inputMono coverUploaderName";
  nameInput.value = initialFileName;
  nameInput.placeholder = "ej. v01, v05.5-ex";
  nameInput.setAttribute(
    "aria-label",
    "Nombre base del archivo (sin extensión)",
  );

  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/*";
  fileInput.className = "visuallyHidden";
  fileInput.tabIndex = -1;
  fileInput.setAttribute("aria-hidden", "true");

  const pickBtn = document.createElement("button");
  pickBtn.type = "button";
  pickBtn.className = "btn btnSm";
  pickBtn.textContent = "Subir portada a R2";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn btnSm";
  cancelBtn.textContent = "Cancelar";
  cancelBtn.hidden = true;

  const progressEl = document.createElement("progress");
  progressEl.className = "coverUploaderProgress";
  progressEl.hidden = true;
  progressEl.setAttribute(
    "aria-label",
    "Progreso de subida y procesamiento de portada",
  );

  const pathLabel = document.createElement("span");
  pathLabel.className = "coverUploaderPath";
  pathLabel.id = createFieldId("cover-path");
  nameInput.setAttribute("aria-describedby", pathLabel.id);

  function updatePreviewPath() {
    const id = getNovelId() || "000";
    const scan = getScanSlug() || "scan";
    const file = (nameInput.value || "v01")
      .trim()
      .replace(/\.(avif|jpg|jpeg|png|webp)$/i, "");
    pathLabel.textContent = `Destino R2: ${id}/${scan}/${file}.{avif,jpg}`;
  }

  updatePreviewPath();
  nameInput.addEventListener("input", updatePreviewPath);

  pickBtn.addEventListener("click", () => {
    updatePreviewPath();
    fileInput.value = "";
    fileInput.click();
  });

  let activeAbortController = null;
  let focusPickOnCancel = false;

  cancelBtn.addEventListener("click", () => {
    focusPickOnCancel = document.activeElement === cancelBtn;
    activeAbortController?.abort(
      new DOMException("Subida cancelada.", "AbortError"),
    );
  });

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;

    const novelId = getNovelId();
    const scanSlug = getScanSlug();
    const fileName = nameInput.value
      .trim()
      .replace(/\.(avif|jpg|jpeg|png|webp)$/i, "");

    if (!novelId || novelId === "000" || !scanSlug || !fileName) {
      notify?.(
        "Define primero el ID de novela, el slug del scan y el nombre del archivo.",
        "error",
      );
      return;
    }

    const userAbort = new AbortController();
    activeAbortController = userAbort;

    pickBtn.disabled = true;
    pickBtn.setAttribute("aria-busy", "true");
    pickBtn.textContent = "Subiendo…";
    cancelBtn.hidden = false;
    progressEl.hidden = false;
    progressEl.removeAttribute("value");
    progressEl.max = MAX_POLL_ATTEMPTS;

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("novelId", novelId);
      formData.append("scanSlug", scanSlug);
      formData.append("fileName", fileName);

      const res = await api.uploadCover(formData, { signal: userAbort.signal });
      notify?.(
        `Procesando ${res.targetBaseKey}.{avif,jpg} en GitHub Actions…`,
        "info",
      );

      const deadlineSignal = AbortSignal.timeout(POLL_DEADLINE_MS);
      const pollSignal =
        typeof AbortSignal.any === "function"
          ? AbortSignal.any([userAbort.signal, deadlineSignal])
          : deadlineSignal;

      let ready = false;
      for (let attempt = 1; attempt <= MAX_POLL_ATTEMPTS; attempt += 1) {
        if (pollSignal.aborted) break;
        pickBtn.textContent = `Procesando en Actions (intento ${attempt}/${MAX_POLL_ATTEMPTS})…`;
        progressEl.value = attempt;
        await sleep(POLL_INTERVAL_MS, pollSignal);
        const status = await api.checkCoverStatus(
          res.targetBaseKey,
          res.tmpKey,
          {
            signal: pollSignal,
          },
        );
        if (status.ready) {
          ready = true;
          break;
        }
      }

      if (ready) {
        notify?.(`Portada lista en R2: ${res.targetBaseKey}`, "success");
        onUploaded?.(res);
      } else {
        notify?.(
          "El workflow sigue ejecutándose en GitHub Actions. Refresca las portadas en unos segundos.",
          "info",
        );
      }
    } catch (err) {
      if (err?.name === "TimeoutError") {
        notify?.(
          "El workflow sigue ejecutándose en GitHub Actions. Refresca las portadas en unos segundos.",
          "info",
        );
      } else if (err?.name === "AbortError") {
        notify?.("Comprobación de portada cancelada.", "info");
      } else {
        notify?.(err.message || "Error al subir portada.", "error");
      }
    } finally {
      activeAbortController = null;
      const shouldFocusPick =
        focusPickOnCancel || document.activeElement === cancelBtn;
      focusPickOnCancel = false;
      cancelBtn.hidden = true;
      progressEl.hidden = true;
      progressEl.removeAttribute("value");
      pickBtn.disabled = false;
      pickBtn.removeAttribute("aria-busy");
      pickBtn.textContent = "Subir portada a R2";
      if (shouldFocusPick) {
        pickBtn.focus({ preventScroll: true });
      }
    }
  });

  row1.append(nameInput, pickBtn, cancelBtn, fileInput);
  box.append(row1, progressEl, pathLabel);

  return {
    element: box,
    refreshPath: updatePreviewPath,
    setFileName: (name) => {
      nameInput.value = name;
      updatePreviewPath();
    },
  };
}
