function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderMarkdownPreview(raw, allowLinks) {
  const escaped = escapeHtml(raw);
  const paragraphs = escaped.split(/\n{2,}/).filter((p) => p.trim() !== "");
  if (paragraphs.length === 0) {
    return '<p class="textMuted">Sin contenido.</p>';
  }

  return paragraphs
    .map((block) => {
      let html = block
        .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\*([^*\n]+)\*/g, "<em>$1</em>");

      if (allowLinks) {
        html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, text, url) => {
          return `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`;
        });
      }

      return `<p>${html.replace(/\n/g, "<br />")}</p>`;
    })
    .join("");
}

function wrapSelection(textarea, prefix, suffix, placeholder) {
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? textarea.value.length;
  const selected = textarea.value.slice(start, end) || placeholder;
  const next =
    textarea.value.slice(0, start) + prefix + selected + suffix + textarea.value.slice(end);
  textarea.value = next;
  textarea.focus();
  const cursorStart = start + prefix.length;
  textarea.setSelectionRange(cursorStart, cursorStart + selected.length);
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
}

export function createMarkdownField({
  id,
  label,
  value = "",
  allowLinks = false,
  rows = 4,
  placeholder = "",
  onChange,
}) {
  const wrapper = document.createElement("div");
  wrapper.className = "fieldGroup";

  const labelEl = document.createElement("label");
  labelEl.className = "fieldLabel";
  labelEl.htmlFor = id;
  labelEl.textContent = label;
  wrapper.appendChild(labelEl);

  const editor = document.createElement("div");
  editor.className = "mdEditor";

  const toolbar = document.createElement("div");
  toolbar.className = "mdToolbar";

  const toolsLeft = document.createElement("div");
  toolsLeft.className = "mdToolsLeft";

  const boldBtn = document.createElement("button");
  boldBtn.type = "button";
  boldBtn.className = "btn btnSm";
  boldBtn.innerHTML = "<strong>B</strong>";
  boldBtn.title = "Negrita (**texto**)";

  const italicBtn = document.createElement("button");
  italicBtn.type = "button";
  italicBtn.className = "btn btnSm";
  italicBtn.innerHTML = "<em>I</em>";
  italicBtn.title = "Cursiva (*texto*)";

  toolsLeft.append(boldBtn, italicBtn);

  let linkBtn = null;
  if (allowLinks) {
    linkBtn = document.createElement("button");
    linkBtn.type = "button";
    linkBtn.className = "btn btnSm";
    linkBtn.textContent = "Enlace";
    linkBtn.title = "Insertar enlace ([texto](url))";
    toolsLeft.appendChild(linkBtn);
  }

  const previewBtn = document.createElement("button");
  previewBtn.type = "button";
  previewBtn.className = "btn btnSm";
  previewBtn.textContent = "Vista previa";

  toolbar.append(toolsLeft, previewBtn);

  const textarea = document.createElement("textarea");
  textarea.id = id;
  textarea.className = "textarea";
  textarea.rows = rows;
  textarea.placeholder = placeholder;
  textarea.value = value || "";

  const preview = document.createElement("div");
  preview.className = "mdPreview";
  preview.hidden = true;

  let isPreview = false;

  boldBtn.addEventListener("click", () => wrapSelection(textarea, "**", "**", "texto"));
  italicBtn.addEventListener("click", () => wrapSelection(textarea, "*", "*", "texto"));
  if (linkBtn) {
    linkBtn.addEventListener("click", () => {
      const url = window.prompt("URL del enlace (https://...):", "https://");
      if (!url) return;
      wrapSelection(textarea, "[", `](${url.trim()})`, "texto del enlace");
    });
  }

  previewBtn.addEventListener("click", () => {
    isPreview = !isPreview;
    if (isPreview) {
      preview.innerHTML = renderMarkdownPreview(textarea.value, allowLinks);
      textarea.hidden = true;
      preview.hidden = false;
      previewBtn.textContent = "Editar";
    } else {
      preview.hidden = true;
      textarea.hidden = false;
      previewBtn.textContent = "Vista previa";
    }
  });

  textarea.addEventListener("input", () => {
    if (onChange) onChange(textarea.value);
  });

  editor.append(toolbar, textarea, preview);
  wrapper.appendChild(editor);

  return {
    element: wrapper,
    getValue: () => textarea.value,
    setValue: (nextVal) => {
      textarea.value = nextVal || "";
      if (isPreview) preview.innerHTML = renderMarkdownPreview(textarea.value, allowLinks);
    },
  };
}
