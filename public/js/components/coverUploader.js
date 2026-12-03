import { api } from "../api.js";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
  nameInput.className = "input inputMono";
  nameInput.style.maxWidth = "12rem";
  nameInput.value = initialFileName;
  nameInput.placeholder = "ej. v01, v05.5-ex";
  nameInput.title = "Nombre base del archivo (sin extensión)";

  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/*";
  fileInput.className = "visuallyHidden";

  const pickBtn = document.createElement("button");
  pickBtn.type = "button";
  pickBtn.className = "btn btnSm";
  pickBtn.textContent = "Subir portada a R2";

  const pathLabel = document.createElement("span");
  pathLabel.className = "coverUploaderPath";

  function updatePreviewPath() {
    const id = getNovelId() || "000";
    const scan = getScanSlug() || "scan";
    const file = (nameInput.value || "v01").trim().replace(/\.(avif|jpg|jpeg|png|webp)$/i, "");
    pathLabel.textContent = `Destino R2: ${id}/${scan}/${file}.{avif,jpg}`;
  }

  updatePreviewPath();
  nameInput.addEventListener("input", updatePreviewPath);

  pickBtn.addEventListener("click", () => {
    updatePreviewPath();
    fileInput.value = "";
    fileInput.click();
  });

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;

    const novelId = getNovelId();
    const scanSlug = getScanSlug();
    const fileName = nameInput.value.trim().replace(/\.(avif|jpg|jpeg|png|webp)$/i, "");

    if (!novelId || novelId === "000" || !scanSlug || !fileName) {
      notify?.("Define primero el ID de novela, el slug del scan y el nombre del archivo.", "error");
      return;
    }

    pickBtn.disabled = true;
    pickBtn.textContent = "Subiendo…";

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("novelId", novelId);
      formData.append("scanSlug", scanSlug);
      formData.append("fileName", fileName);

      const res = await api.uploadCover(formData);
      pickBtn.textContent = "Procesando en Actions…";
      notify?.(`Procesando ${res.targetBaseKey}.{avif,jpg} en GitHub Actions…`, "info");

      let ready = false;
      for (let attempt = 0; attempt < 30; attempt += 1) {
        await sleep(3000);
        const status = await api.checkCoverStatus(res.targetBaseKey, res.tmpKey);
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
      notify?.(err.message || "Error al subir portada.", "error");
    } finally {
      pickBtn.disabled = false;
      pickBtn.textContent = "Subir portada a R2";
    }
  });

  row1.append(nameInput, pickBtn, fileInput);
  box.append(row1, pathLabel);

  return {
    element: box,
    refreshPath: updatePreviewPath,
    setFileName: (name) => {
      nameInput.value = name;
      updatePreviewPath();
    },
  };
}
