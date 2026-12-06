function createInlineTokenRegex(allowLinks) {
  return allowLinks
    ? /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/g
    : /\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/g;
}

function appendInlineNodes(parent, text, allowLinks) {
  const regex = createInlineTokenRegex(allowLinks);
  let lastIndex = 0;
  for (const match of text.matchAll(regex)) {
    if (match.index > lastIndex) {
      parent.appendChild(
        document.createTextNode(text.slice(lastIndex, match.index)),
      );
    }
    if (allowLinks && match[1] !== undefined && match[2] !== undefined) {
      let safeHref = null;
      try {
        const parsed = new URL(match[2]);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
          safeHref = parsed.href;
        }
      } catch {
        safeHref = null;
      }
      if (safeHref) {
        const a = document.createElement("a");
        a.href = safeHref;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        appendInlineNodes(a, match[1], false);
        parent.appendChild(a);
      } else {
        parent.appendChild(document.createTextNode(match[0]));
      }
    } else {
      const strongText = allowLinks ? match[3] : match[1];
      const emText = allowLinks ? match[4] : match[2];
      if (strongText !== undefined) {
        const strong = document.createElement("strong");
        appendInlineNodes(strong, strongText, allowLinks);
        parent.appendChild(strong);
      } else if (emText !== undefined) {
        const em = document.createElement("em");
        appendInlineNodes(em, emText, allowLinks);
        parent.appendChild(em);
      }
    }
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    parent.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}

function renderMarkdownPreviewNodes(raw, allowLinks) {
  const paragraphs = String(raw || "")
    .split(/\n{2,}/)
    .filter((p) => p.trim() !== "");
  if (paragraphs.length === 0) {
    const empty = document.createElement("p");
    empty.className = "textMuted";
    empty.textContent = "Sin contenido.";
    return [empty];
  }

  return paragraphs.map((block) => {
    const p = document.createElement("p");
    const lines = block.split("\n");
    lines.forEach((line, idx) => {
      if (idx > 0) p.appendChild(document.createElement("br"));
      appendInlineNodes(p, line, allowLinks);
    });
    return p;
  });
}

function wrapSelection(textarea, prefix, suffix, placeholder) {
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? textarea.value.length;
  const selected = textarea.value.slice(start, end) || placeholder;
  const next =
    textarea.value.slice(0, start) +
    prefix +
    selected +
    suffix +
    textarea.value.slice(end);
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
  const boldLabel = document.createElement("strong");
  boldLabel.textContent = "B";
  boldBtn.appendChild(boldLabel);
  boldBtn.setAttribute("aria-label", "Negrita");
  boldBtn.title = "Negrita (**texto**)";

  const italicBtn = document.createElement("button");
  italicBtn.type = "button";
  italicBtn.className = "btn btnSm";
  const italicLabel = document.createElement("em");
  italicLabel.textContent = "I";
  italicBtn.appendChild(italicLabel);
  italicBtn.setAttribute("aria-label", "Cursiva");
  italicBtn.title = "Cursiva (*texto*)";

  toolsLeft.append(boldBtn, italicBtn);

  let linkBtn = null;
  if (allowLinks) {
    linkBtn = document.createElement("button");
    linkBtn.type = "button";
    linkBtn.className = "btn btnSm";
    linkBtn.textContent = "Enlace";
    linkBtn.setAttribute("aria-label", "Insertar enlace");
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

  boldBtn.addEventListener("click", () =>
    wrapSelection(textarea, "**", "**", "texto"),
  );
  italicBtn.addEventListener("click", () =>
    wrapSelection(textarea, "*", "*", "texto"),
  );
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
      preview.replaceChildren(
        ...renderMarkdownPreviewNodes(textarea.value, allowLinks),
      );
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
      if (isPreview) {
        preview.replaceChildren(
          ...renderMarkdownPreviewNodes(textarea.value, allowLinks),
        );
      }
    },
  };
}
