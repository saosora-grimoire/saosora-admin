import { api } from "../api.js?v=1.4";
import {
  createFieldGroup,
  createFieldId,
} from "../components/formField.js?v=1.3";
import { createMarkdownField } from "../components/markdownField.js?v=1.6";

export async function mountAboutPanel(root, { notify }) {
  const state = {
    sha: null,
    title: "Sobre mí",
    description: "",
    body: "",
  };

  const card = document.createElement("section");
  card.className = "card";
  const loadingMsg = document.createElement("p");
  loadingMsg.className = "textSecondary";
  loadingMsg.textContent = "Cargando página Sobre mí…";
  card.replaceChildren(loadingMsg);
  root.replaceChildren(card);

  async function load() {
    const data = await api.getAbout();
    state.sha = data.sha;
    state.title = data.title || "Sobre mí";
    state.description = data.description || "";
    state.body = data.body || "";
    render();
  }

  function render() {
    card.replaceChildren();

    const header = document.createElement("div");
    header.className = "aboutHeader";

    const h1 = document.createElement("h1");
    h1.className = "aboutTitle";
    h1.id = createFieldId("about-title");
    h1.textContent = "Sobre mí";

    const sub = document.createElement("p");
    sub.className = "textSecondary aboutSubtitle";
    const subCode = document.createElement("code");
    subCode.className = "mono";
    subCode.textContent = "content/sobre-mi/_index.md";
    sub.append("Edita el encabezado y el contenido Markdown de ", subCode, ".");

    header.append(h1, sub);
    card.appendChild(header);

    const form = document.createElement("form");
    form.className = "aboutForm";
    form.noValidate = true;
    form.setAttribute("aria-labelledby", h1.id);

    const metaGrid = document.createElement("div");
    metaGrid.className = "aboutMetaGrid";

    const titleInp = document.createElement("input");
    titleInp.type = "text";
    titleInp.className = "input";
    titleInp.value = state.title;
    titleInp.placeholder = "Sobre mí";
    titleInp.required = true;
    titleInp.addEventListener("input", () => {
      state.title = titleInp.value;
    });
    const titleGrp = createFieldGroup(
      "Título de la página (H1)",
      titleInp,
      createFieldId("about-page-title"),
    );

    const descInp = document.createElement("textarea");
    descInp.className = "textarea aboutDescTextarea";
    descInp.rows = 2;
    descInp.value = state.description;
    descInp.placeholder =
      "Entradilla breve mostrada debajo del título principal (opcional)…";
    descInp.addEventListener("input", () => {
      state.description = descInp.value;
    });
    const descGrp = createFieldGroup(
      "Descripción / entradilla (opcional)",
      descInp,
      createFieldId("about-description"),
    );

    metaGrid.append(titleGrp, descGrp);
    form.appendChild(metaGrid);

    const shortcutHint = document.createElement("p");
    shortcutHint.id = createFieldId("about-md-hint");
    shortcutHint.className = "aboutShortcutHint textMuted";
    shortcutHint.textContent =
      "Atajos de teclado: Ctrl/Cmd + B (negrita), I (cursiva), K (enlace), E (código), Shift + X (tachado), Z (deshacer), Y / Shift + Z (rehacer). Admite emojis Unicode y shortcodes de Hugo.";

    const mdField = createMarkdownField({
      id: createFieldId("about-body"),
      label: "Contenido de la página (Markdown)",
      value: state.body,
      allowLinks: true,
      mode: "rich",
      rows: 18,
      placeholder:
        "Escribe aquí la presentación en Markdown (subtítulos ##, listas, citas, enlaces)…",
      describedBy: shortcutHint.id,
      onChange: (nextVal) => {
        state.body = nextVal;
      },
    });
    mdField.element.appendChild(shortcutHint);
    form.appendChild(mdField.element);

    const saveBar = document.createElement("div");
    saveBar.className = "stickySaveBar";
    const saveBtn = document.createElement("button");
    saveBtn.type = "submit";
    saveBtn.className = "btn btnPrimary pressable";
    saveBtn.textContent = "Guardar en GitHub";
    saveBar.appendChild(saveBtn);
    form.appendChild(saveBar);

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!state.title.trim()) {
        state.title = "Sobre mí";
        titleInp.value = state.title;
      }

      const hadFocus = document.activeElement === saveBtn;
      saveBtn.disabled = true;
      saveBtn.setAttribute("aria-busy", "true");
      saveBtn.textContent = "Guardando…";

      try {
        const res = await api.updateAbout({
          sha: state.sha,
          title: state.title,
          description: state.description,
          body: mdField.getValue(),
        });
        state.sha = res.sha;
        notify("Página Sobre mí actualizada.", "success");
      } catch (err) {
        notify(err.message || "Error al guardar Sobre mí.", "error");
      } finally {
        saveBtn.disabled = false;
        saveBtn.removeAttribute("aria-busy");
        saveBtn.textContent = "Guardar en GitHub";
        if (
          hadFocus &&
          (!document.activeElement || document.activeElement === document.body)
        ) {
          saveBtn.focus({ preventScroll: true });
        }
      }
    });

    card.appendChild(form);
  }

  await load();
}
