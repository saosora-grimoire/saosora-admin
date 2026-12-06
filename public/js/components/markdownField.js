const PUBLIC_SITE_ORIGIN = "https://saosoragrimoire.com";

function resolveSafeUrl(rawUrl, { allowMailto = false, allowRelative = true } = {}) {
  const value = String(rawUrl || "").trim();
  if (!value) return null;

  if (allowRelative && value.startsWith("/") && !value.startsWith("//")) {
    return `${PUBLIC_SITE_ORIGIN}${value}`;
  }

  try {
    const parsed = new URL(value);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
    if (allowMailto && parsed.protocol === "mailto:") {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

function isValidUrlInput(rawUrl, options = {}) {
  return resolveSafeUrl(rawUrl, options) !== null;
}

function createInlineTokenRegex(allowLinks, isRich) {
  if (isRich) {
    return /`([^`\n]+)`|!\[([^\]]*)\]\(([^\s)]+)\)|\[([^\]]+)\]\(([^\s)]+)\)|\*\*([^*\n]+)\*\*|~~([^~\n]+)~~|\*([^*\n]+)\*/g;
  }
  return allowLinks
    ? /\[([^\]]+)\]\(([^\s)]+)\)|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/g
    : /\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/g;
}

function appendInlineNodes(parent, text, allowLinks, isRich = false) {
  const regex = createInlineTokenRegex(allowLinks, isRich);
  let lastIndex = 0;

  for (const match of text.matchAll(regex)) {
    if (match.index > lastIndex) {
      parent.appendChild(
        document.createTextNode(text.slice(lastIndex, match.index)),
      );
    }

    if (isRich) {
      const [
        fullMatch,
        codeText,
        imgAlt,
        imgSrc,
        linkText,
        linkHref,
        strongText,
        delText,
        emText,
      ] = match;

      if (codeText !== undefined) {
        const code = document.createElement("code");
        code.textContent = codeText;
        parent.appendChild(code);
      } else if (imgSrc !== undefined) {
        const safeSrc = resolveSafeUrl(imgSrc, { allowRelative: true });
        if (safeSrc) {
          const img = document.createElement("img");
          img.src = safeSrc;
          img.alt = imgAlt || "";
          img.loading = "lazy";
          parent.appendChild(img);
        } else {
          parent.appendChild(document.createTextNode(fullMatch));
        }
      } else if (linkHref !== undefined && allowLinks) {
        const safeHref = resolveSafeUrl(linkHref, {
          allowMailto: true,
          allowRelative: true,
        });
        if (safeHref) {
          const a = document.createElement("a");
          a.href = safeHref;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          appendInlineNodes(a, linkText, false, true);
          parent.appendChild(a);
        } else {
          parent.appendChild(document.createTextNode(fullMatch));
        }
      } else if (strongText !== undefined) {
        const strong = document.createElement("strong");
        appendInlineNodes(strong, strongText, allowLinks, true);
        parent.appendChild(strong);
      } else if (delText !== undefined) {
        const del = document.createElement("del");
        appendInlineNodes(del, delText, allowLinks, true);
        parent.appendChild(del);
      } else if (emText !== undefined) {
        const em = document.createElement("em");
        appendInlineNodes(em, emText, allowLinks, true);
        parent.appendChild(em);
      } else {
        parent.appendChild(document.createTextNode(fullMatch));
      }
    } else if (allowLinks && match[1] !== undefined && match[2] !== undefined) {
      const safeHref = resolveSafeUrl(match[2], {
        allowMailto: false,
        allowRelative: false,
      });
      if (safeHref) {
        const a = document.createElement("a");
        a.href = safeHref;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        appendInlineNodes(a, match[1], false, false);
        parent.appendChild(a);
      } else {
        parent.appendChild(document.createTextNode(match[0]));
      }
    } else {
      const strongText = allowLinks ? match[3] : match[1];
      const emText = allowLinks ? match[4] : match[2];
      if (strongText !== undefined) {
        const strong = document.createElement("strong");
        appendInlineNodes(strong, strongText, allowLinks, false);
        parent.appendChild(strong);
      } else if (emText !== undefined) {
        const em = document.createElement("em");
        appendInlineNodes(em, emText, allowLinks, false);
        parent.appendChild(em);
      }
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parent.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}

function renderBasicPreviewNodes(raw, allowLinks) {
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
      appendInlineNodes(p, line, allowLinks, false);
    });
    return p;
  });
}

function splitTableRow(line) {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparatorLine(line) {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cells = splitTableRow(trimmed);
  return (
    cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell))
  );
}

function isBlockStart(lines, idx) {
  const line = lines[idx] || "";
  const trimmed = line.trim();
  if (!trimmed) return true;
  if (/^```/.test(trimmed)) return true;
  if (/^#{1,6}\s+/.test(trimmed)) return true;
  if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) return true;
  if (/^>\s?/.test(trimmed)) return true;
  if (/^\s*(?:[-*+]|\d+\.)\s+/.test(line)) return true;
  if (
    trimmed.includes("|") &&
    idx + 1 < lines.length &&
    isTableSeparatorLine(lines[idx + 1])
  ) {
    return true;
  }
  return false;
}

function parseListBlock(lines, startIdx, allowLinks) {
  const firstMatch = lines[startIdx].match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
  const baseIndent = firstMatch[1].length;
  const ordered = /\d+\./.test(firstMatch[2]);
  const listEl = document.createElement(ordered ? "ol" : "ul");
  let idx = startIdx;

  while (idx < lines.length) {
    const line = lines[idx];
    if (!line.trim()) break;
    const match = line.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
    if (!match) break;

    const indent = match[1].length;
    const itemOrdered = /\d+\./.test(match[2]);

    if (indent < baseIndent) break;

    if (indent > baseIndent && listEl.lastElementChild) {
      const nested = parseListBlock(lines, idx, allowLinks);
      listEl.lastElementChild.appendChild(nested.node);
      idx = nested.nextIndex;
      continue;
    }

    if (itemOrdered !== ordered) break;

    const li = document.createElement("li");
    appendInlineNodes(li, match[3], allowLinks, true);
    listEl.appendChild(li);
    idx += 1;
  }

  return { node: listEl, nextIndex: idx };
}

function renderRichPreviewNodes(raw, allowLinks) {
  const normalized = String(raw || "").replace(/\r\n/g, "\n");
  if (!normalized.trim()) {
    const empty = document.createElement("p");
    empty.className = "textMuted";
    empty.textContent = "Sin contenido.";
    return [empty];
  }

  const lines = normalized.split("\n");
  const nodes = [];
  let idx = 0;

  while (idx < lines.length) {
    const line = lines[idx];
    const trimmed = line.trim();

    if (!trimmed) {
      idx += 1;
      continue;
    }

    if (/^```/.test(trimmed)) {
      idx += 1;
      const codeLines = [];
      while (idx < lines.length && !/^```/.test(lines[idx].trim())) {
        codeLines.push(lines[idx]);
        idx += 1;
      }
      if (idx < lines.length) idx += 1;
      const pre = document.createElement("pre");
      const code = document.createElement("code");
      code.textContent = codeLines.join("\n");
      pre.appendChild(code);
      nodes.push(pre);
      continue;
    }

    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      nodes.push(document.createElement("hr"));
      idx += 1;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      const level = Math.min(6, Math.max(2, headingMatch[1].length));
      const heading = document.createElement(`h${level}`);
      appendInlineNodes(heading, headingMatch[2], allowLinks, true);
      nodes.push(heading);
      idx += 1;
      continue;
    }

    if (
      trimmed.includes("|") &&
      idx + 1 < lines.length &&
      isTableSeparatorLine(lines[idx + 1])
    ) {
      const headers = splitTableRow(line);
      idx += 2;
      const table = document.createElement("table");
      const thead = document.createElement("thead");
      const headRow = document.createElement("tr");
      headers.forEach((cell) => {
        const th = document.createElement("th");
        th.scope = "col";
        appendInlineNodes(th, cell, allowLinks, true);
        headRow.appendChild(th);
      });
      thead.appendChild(headRow);
      table.appendChild(thead);

      const tbody = document.createElement("tbody");
      while (
        idx < lines.length &&
        lines[idx].trim() &&
        lines[idx].includes("|")
      ) {
        const rowCells = splitTableRow(lines[idx]);
        const tr = document.createElement("tr");
        headers.forEach((_, colIdx) => {
          const td = document.createElement("td");
          appendInlineNodes(td, rowCells[colIdx] || "", allowLinks, true);
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
        idx += 1;
      }
      if (tbody.children.length > 0) {
        table.appendChild(tbody);
      }
      nodes.push(table);
      continue;
    }

    if (/^>\s?/.test(trimmed)) {
      const quoteLines = [];
      while (idx < lines.length && /^>\s?/.test(lines[idx].trim())) {
        quoteLines.push(lines[idx].trim().replace(/^>\s?/, ""));
        idx += 1;
      }
      const blockquote = document.createElement("blockquote");
      const innerNodes = renderRichPreviewNodes(
        quoteLines.join("\n"),
        allowLinks,
      );
      blockquote.append(...innerNodes);
      nodes.push(blockquote);
      continue;
    }

    if (/^\s*(?:[-*+]|\d+\.)\s+/.test(line)) {
      const parsedList = parseListBlock(lines, idx, allowLinks);
      nodes.push(parsedList.node);
      idx = parsedList.nextIndex;
      continue;
    }

    const paraLines = [];
    while (idx < lines.length && !isBlockStart(lines, idx)) {
      paraLines.push(lines[idx]);
      idx += 1;
    }
    const p = document.createElement("p");
    paraLines.forEach((paraLine, lineIdx) => {
      if (lineIdx > 0) p.appendChild(document.createElement("br"));
      appendInlineNodes(p, paraLine, allowLinks, true);
    });
    nodes.push(p);
  }

  return nodes;
}

const textareaHistoryMap = new WeakMap();
const MAX_HISTORY_ENTRIES = 120;
const HISTORY_COALESCE_MS = 600;

function setTextareaValuePreservingScroll(
  textarea,
  nextValue,
  selectStart,
  selectEnd,
) {
  const prevScrollTop = textarea.scrollTop;
  const prevWindowX = window.scrollX;
  const prevWindowY = window.scrollY;

  textarea.value = nextValue;
  const maxLen = nextValue.length;
  const start = Math.max(0, Math.min(selectStart, maxLen));
  const end = Math.max(start, Math.min(selectEnd, maxLen));
  textarea.setSelectionRange(start, end);
  textarea.focus({ preventScroll: true });
  textarea.scrollTop = prevScrollTop;

  if (window.scrollX !== prevWindowX || window.scrollY !== prevWindowY) {
    window.scrollTo({
      left: prevWindowX,
      top: prevWindowY,
      behavior: "instant",
    });
  }
}

function createHistoryController(textarea) {
  let entries = [
    {
      value: textarea.value,
      start: textarea.selectionStart ?? textarea.value.length,
      end: textarea.selectionEnd ?? textarea.value.length,
    },
  ];
  let index = 0;
  let lastSource = "init";
  let lastInputType = "";
  let lastInputAt = 0;
  let internalUpdate = false;

  const pushEntry = (value, start, end, { coalesce = false } = {}) => {
    const current = entries[index];
    if (current && current.value === value) {
      current.start = start;
      current.end = end;
      return;
    }

    if (index < entries.length - 1) {
      entries = entries.slice(0, index + 1);
    }

    if (coalesce && index > 0) {
      entries[index] = { value, start, end };
      return;
    }

    entries.push({ value, start, end });
    if (entries.length > MAX_HISTORY_ENTRIES) {
      entries.shift();
    }
    index = entries.length - 1;
  };

  const applyEntry = (entry) => {
    internalUpdate = true;
    try {
      setTextareaValuePreservingScroll(
        textarea,
        entry.value,
        entry.start,
        entry.end,
      );
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    } finally {
      internalUpdate = false;
    }
    lastSource = "history";
  };

  return {
    get isInternalUpdate() {
      return internalUpdate;
    },
    captureSelectionBeforeEdit() {
      const current = entries[index];
      if (!current) return;
      if (current.value === textarea.value) {
        current.start = textarea.selectionStart ?? current.start;
        current.end = textarea.selectionEnd ?? current.end;
      }
    },
    recordProgrammaticEdit(value, start, end) {
      pushEntry(value, start, end, { coalesce: false });
      lastSource = "format";
      lastInputType = "";
      lastInputAt = 0;
    },
    recordUserInput(event) {
      const now = Date.now();
      const inputType = event?.inputType || "insertText";
      const isBoundary =
        inputType === "insertLineBreak" ||
        inputType === "insertFromPaste" ||
        inputType === "deleteByCut" ||
        (inputType === "insertText" && event?.data === " ");
      const coalesce =
        !isBoundary &&
        lastSource === "typing" &&
        inputType === lastInputType &&
        now - lastInputAt < HISTORY_COALESCE_MS;

      pushEntry(
        textarea.value,
        textarea.selectionStart ?? textarea.value.length,
        textarea.selectionEnd ?? textarea.value.length,
        { coalesce },
      );
      lastSource = "typing";
      lastInputType = inputType;
      lastInputAt = now;
    },
    undo() {
      if (index <= 0) return false;
      index -= 1;
      applyEntry(entries[index]);
      return true;
    },
    redo() {
      if (index >= entries.length - 1) return false;
      index += 1;
      applyEntry(entries[index]);
      return true;
    },
    reset(value) {
      const clean = String(value || "");
      entries = [{ value: clean, start: clean.length, end: clean.length }];
      index = 0;
      lastSource = "init";
      lastInputType = "";
      lastInputAt = 0;
    },
  };
}

function updateTextareaRange(
  textarea,
  rangeStart,
  rangeEnd,
  replacement,
  selectStart,
  selectEnd,
) {
  const history = textareaHistoryMap.get(textarea);
  history?.captureSelectionBeforeEdit();

  const next =
    textarea.value.slice(0, rangeStart) +
    replacement +
    textarea.value.slice(rangeEnd);
  setTextareaValuePreservingScroll(textarea, next, selectStart, selectEnd);
  history?.recordProgrammaticEdit(
    next,
    textarea.selectionStart ?? selectStart,
    textarea.selectionEnd ?? selectEnd,
  );
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
}

function wrapSelection(textarea, prefix, suffix, placeholder) {
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? textarea.value.length;
  const val = textarea.value;
  const selected = val.slice(start, end);

  if (selected) {
    if (
      selected.startsWith(prefix) &&
      selected.endsWith(suffix) &&
      selected.length >= prefix.length + suffix.length
    ) {
      const inner = selected.slice(prefix.length, selected.length - suffix.length);
      updateTextareaRange(
        textarea,
        start,
        end,
        inner,
        start,
        start + inner.length,
      );
      return;
    }

    const before = val.slice(Math.max(0, start - prefix.length), start);
    const after = val.slice(end, end + suffix.length);
    if (before === prefix && after === suffix) {
      updateTextareaRange(
        textarea,
        start - prefix.length,
        end + suffix.length,
        selected,
        start - prefix.length,
        end - prefix.length,
      );
      return;
    }

    updateTextareaRange(
      textarea,
      start,
      end,
      prefix + selected + suffix,
      start + prefix.length,
      start + prefix.length + selected.length,
    );
    return;
  }

  updateTextareaRange(
    textarea,
    start,
    end,
    prefix + placeholder + suffix,
    start + prefix.length,
    start + prefix.length + placeholder.length,
  );
}

function toggleLinePrefix(textarea, prefix, { heading = false, ordered = false } = {}) {
  const val = textarea.value;
  const start = textarea.selectionStart ?? val.length;
  const end = textarea.selectionEnd ?? val.length;

  const lineStart = val.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
  let lineEnd = val.indexOf("\n", end);
  if (lineEnd === -1) lineEnd = val.length;

  const segment = val.slice(lineStart, lineEnd);
  const lines = segment.split("\n");
  const nonEmpty = lines.filter((line) => line.trim() !== "");

  let nextLines;
  if (nonEmpty.length === 0) {
    nextLines = [prefix + (heading ? "Subtítulo" : "")];
  } else if (heading) {
    const allHavePrefix = nonEmpty.every((line) => line.startsWith(prefix));
    nextLines = lines.map((line) => {
      if (!line.trim()) return line;
      if (allHavePrefix) return line.slice(prefix.length);
      return prefix + line.replace(/^#{1,6}\s+/, "");
    });
  } else if (ordered) {
    const allOrdered = nonEmpty.every((line) => /^\d+\.\s+/.test(line));
    let counter = 1;
    nextLines = lines.map((line) => {
      if (!line.trim()) return line;
      if (allOrdered) return line.replace(/^\d+\.\s+/, "");
      const clean = line.replace(/^(?:[-*+]\s+|\d+\.\s+)/, "");
      const result = `${counter}. ${clean}`;
      counter += 1;
      return result;
    });
  } else {
    const allHavePrefix = nonEmpty.every((line) => line.startsWith(prefix));
    nextLines = lines.map((line) => {
      if (!line.trim()) return line;
      if (allHavePrefix) return line.slice(prefix.length);
      if (prefix === "- ") {
        return prefix + line.replace(/^(?:[-*+]\s+|\d+\.\s+)/, "");
      }
      return prefix + line;
    });
  }

  const replacement = nextLines.join("\n");
  const newEnd = lineStart + replacement.length;
  const newStart =
    nonEmpty.length === 0 && heading
      ? lineStart + prefix.length
      : lineStart;
  updateTextareaRange(textarea, lineStart, lineEnd, replacement, newStart, newEnd);
}

function insertBlockSnippet(
  textarea,
  snippet,
  innerSelectOffset = null,
  innerSelectLength = 0,
) {
  const val = textarea.value;
  const start = textarea.selectionStart ?? val.length;
  const end = textarea.selectionEnd ?? val.length;

  const before = val.slice(0, start);
  const after = val.slice(end);
  const lead =
    before.length === 0
      ? ""
      : before.endsWith("\n\n")
        ? ""
        : before.endsWith("\n")
          ? "\n"
          : "\n\n";
  const trail =
    after.length === 0
      ? ""
      : after.startsWith("\n\n")
        ? ""
        : after.startsWith("\n")
          ? "\n"
          : "\n\n";

  const full = lead + snippet + trail;
  const selStart =
    innerSelectOffset !== null
      ? start + lead.length + innerSelectOffset
      : start + full.length;
  const selEnd =
    innerSelectOffset !== null ? selStart + innerSelectLength : selStart;

  updateTextareaRange(textarea, start, end, full, selStart, selEnd);
}

function openMediaInsertDialog({
  kind,
  initialText,
  allowRelative,
  onConfirm,
  onCancel,
}) {
  const isImage = kind === "image";
  const dialog = document.createElement("dialog");
  dialog.className = "mdDialog";
  dialog.setAttribute("closedby", "any");

  const titleId = `md-dialog-title-${Date.now()}`;
  const urlHelpId = `md-dialog-url-help-${Date.now()}`;
  const errorId = `md-dialog-error-${Date.now()}`;
  dialog.setAttribute("aria-labelledby", titleId);

  const form = document.createElement("form");
  form.className = "mdDialogForm";
  form.noValidate = true;

  const heading = document.createElement("h2");
  heading.id = titleId;
  heading.className = "mdDialogTitle";
  heading.textContent = isImage ? "Insertar imagen" : "Insertar enlace";

  const textGroup = document.createElement("div");
  textGroup.className = "fieldGroup";
  const textLabel = document.createElement("label");
  textLabel.className = "fieldLabel";
  textLabel.htmlFor = `${titleId}-text`;
  textLabel.textContent = isImage
    ? "Texto alternativo (descripción)"
    : "Texto visible del enlace";
  const textInput = document.createElement("input");
  textInput.type = "text";
  textInput.id = `${titleId}-text`;
  textInput.className = "input";
  textInput.value = initialText || "";
  textInput.placeholder = isImage
    ? "Descripción breve de la imagen"
    : "texto del enlace";
  textGroup.append(textLabel, textInput);

  const urlGroup = document.createElement("div");
  urlGroup.className = "fieldGroup";
  const urlLabel = document.createElement("label");
  urlLabel.className = "fieldLabel";
  urlLabel.htmlFor = `${titleId}-url`;
  urlLabel.textContent = "URL o ruta";
  const urlHelp = document.createElement("span");
  urlHelp.id = urlHelpId;
  urlHelp.className = "mdDialogHint textMuted";
  urlHelp.textContent = allowRelative
    ? "Acepta URL completa (https://...) o ruta interna (/novelas/, /img/...)."
    : "Debe comenzar con https:// o http://.";

  const urlInput = document.createElement("input");
  urlInput.type = "text";
  urlInput.id = `${titleId}-url`;
  urlInput.className = "input inputMono";
  urlInput.placeholder = allowRelative
    ? "https://... o /novelas/"
    : "https://...";
  urlInput.setAttribute("autocorrect", "off");
  urlInput.setAttribute("autocapitalize", "none");
  urlInput.spellcheck = false;
  urlInput.required = true;
  urlInput.setAttribute("aria-describedby", urlHelpId);

  const errorMsg = document.createElement("p");
  errorMsg.id = errorId;
  errorMsg.className = "mdDialogError textDanger";
  errorMsg.hidden = true;
  errorMsg.setAttribute("role", "alert");

  urlInput.addEventListener("input", () => {
    if (!errorMsg.hidden) {
      errorMsg.hidden = true;
      errorMsg.textContent = "";
      urlInput.removeAttribute("aria-invalid");
      urlInput.setAttribute("aria-describedby", urlHelpId);
    }
  });

  urlGroup.append(urlLabel, urlHelp, urlInput, errorMsg);

  const actions = document.createElement("div");
  actions.className = "mdDialogActions";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn pressable";
  cancelBtn.textContent = "Cancelar";

  const submitBtn = document.createElement("button");
  submitBtn.type = "submit";
  submitBtn.className = "btn btnPrimary pressable";
  submitBtn.textContent = isImage ? "Insertar imagen" : "Insertar enlace";

  actions.append(cancelBtn, submitBtn);
  form.append(heading, textGroup, urlGroup, actions);
  dialog.appendChild(form);

  let confirmed = false;

  const cleanup = () => {
    dialog.remove();
    if (!confirmed && onCancel) {
      onCancel();
    }
  };

  cancelBtn.addEventListener("click", () => {
    dialog.close();
  });

  let pointerDownOnBackdrop = false;
  dialog.addEventListener("pointerdown", (event) => {
    pointerDownOnBackdrop = event.target === dialog;
  });
  dialog.addEventListener("pointerup", (event) => {
    if (pointerDownOnBackdrop && event.target === dialog) {
      dialog.close();
    }
    pointerDownOnBackdrop = false;
  });

  dialog.addEventListener("close", cleanup, { once: true });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const rawUrl = urlInput.value.trim();
    if (
      !isValidUrlInput(rawUrl, {
        allowMailto: !isImage,
        allowRelative,
      })
    ) {
      errorMsg.textContent = allowRelative
        ? "Introduce una URL válida (https://...) o una ruta que empiece por /."
        : "Introduce una URL válida que empiece por https:// o http://.";
      errorMsg.hidden = false;
      urlInput.setAttribute("aria-invalid", "true");
      urlInput.setAttribute("aria-describedby", `${urlHelpId} ${errorId}`);
      urlInput.focus();
      return;
    }

    confirmed = true;
    const cleanText =
      textInput.value.trim() ||
      (isImage ? "imagen" : "texto del enlace");
    dialog.close();
    onConfirm({ text: cleanText, url: rawUrl });
  });

  document.body.appendChild(dialog);
  dialog.showModal();
  if (initialText) {
    urlInput.focus();
  } else {
    textInput.focus();
  }
}

function setupToolbarNavigation(toolbar) {
  if ("focusGroup" in HTMLElement.prototype) return;

  const getItems = () =>
    Array.from(toolbar.querySelectorAll("button")).filter(
      (btn) => !btn.hidden,
    );

  const initialItems = getItems();
  initialItems.forEach((btn, idx) => {
    btn.tabIndex = idx === 0 ? 0 : -1;
  });

  toolbar.addEventListener("focusin", ({ target }) => {
    const items = getItems();
    if (items.includes(target)) {
      items.forEach((btn) => {
        btn.tabIndex = btn === target ? 0 : -1;
      });
    }
  });

  toolbar.addEventListener("keydown", (event) => {
    const items = getItems();
    const currentIdx = items.indexOf(document.activeElement);
    if (currentIdx === -1) return;

    const rtl = getComputedStyle(toolbar).direction === "rtl";
    const stepMap = {
      ArrowRight: rtl ? -1 : 1,
      ArrowLeft: rtl ? 1 : -1,
    };

    let nextIdx = null;
    if (event.key in stepMap) {
      nextIdx = (currentIdx + stepMap[event.key] + items.length) % items.length;
    } else if (event.key === "Home") {
      nextIdx = 0;
    } else if (event.key === "End") {
      nextIdx = items.length - 1;
    }

    if (nextIdx !== null) {
      event.preventDefault();
      const nextBtn = items[nextIdx];
      items.forEach((btn) => {
        btn.tabIndex = btn === nextBtn ? 0 : -1;
      });
      nextBtn.focus();
    }
  });
}

function createToolbarSeparator() {
  const sep = document.createElement("span");
  sep.className = "mdToolbarSep";
  sep.setAttribute("role", "separator");
  sep.setAttribute("aria-orientation", "vertical");
  return sep;
}

export function createMarkdownField({
  id,
  label,
  value = "",
  allowLinks = false,
  mode = "basic",
  rows = 4,
  placeholder = "",
  describedBy = "",
  onChange,
}) {
  const isRich = mode === "rich";

  const wrapper = document.createElement("div");
  wrapper.className = "fieldGroup";

  const labelEl = document.createElement("label");
  labelEl.className = "fieldLabel";
  labelEl.htmlFor = id;
  labelEl.textContent = label;
  wrapper.appendChild(labelEl);

  const editor = document.createElement("div");
  editor.className = isRich ? "mdEditor mdEditorRich" : "mdEditor";

  const toolbar = document.createElement("div");
  toolbar.className = "mdToolbar";
  toolbar.setAttribute("role", "toolbar");
  toolbar.setAttribute("focusgroup", "toolbar wrap");
  toolbar.setAttribute("aria-label", "Formato Markdown");
  toolbar.setAttribute("aria-controls", id);

  const toolsLeft = document.createElement("div");
  toolsLeft.className = "mdToolsLeft";

  const formatButtons = [];

  const registerToolBtn = ({
    text,
    htmlNode = null,
    ariaLabel,
    title,
    onAction,
  }) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btnSm mdToolBtn pressable";
    if (htmlNode) {
      btn.appendChild(htmlNode);
    } else {
      btn.textContent = text;
    }
    btn.setAttribute("aria-label", ariaLabel);
    btn.title = title;
    btn.addEventListener("click", () => {
      if (btn.getAttribute("aria-disabled") === "true") return;
      onAction();
    });
    formatButtons.push(btn);
    return btn;
  };

  const inlineGroup = document.createElement("div");
  inlineGroup.className = "mdToolbarGroup";
  inlineGroup.setAttribute("role", "group");
  inlineGroup.setAttribute("aria-label", "Formato en línea");

  const boldLabel = document.createElement("strong");
  boldLabel.textContent = "B";
  const boldBtn = registerToolBtn({
    htmlNode: boldLabel,
    ariaLabel: "Negrita",
    title: "Negrita (**texto** · Ctrl+B)",
    onAction: () => wrapSelection(textarea, "**", "**", "texto"),
  });

  const italicLabel = document.createElement("em");
  italicLabel.textContent = "I";
  const italicBtn = registerToolBtn({
    htmlNode: italicLabel,
    ariaLabel: "Cursiva",
    title: "Cursiva (*texto* · Ctrl+I)",
    onAction: () => wrapSelection(textarea, "*", "*", "texto"),
  });

  inlineGroup.append(boldBtn, italicBtn);

  if (isRich) {
    const strikeLabel = document.createElement("del");
    strikeLabel.textContent = "S";
    const strikeBtn = registerToolBtn({
      htmlNode: strikeLabel,
      ariaLabel: "Tachado",
      title: "Tachado (~~texto~~ · Ctrl+Shift+X)",
      onAction: () => wrapSelection(textarea, "~~", "~~", "texto"),
    });

    const codeBtn = registerToolBtn({
      text: "</>",
      ariaLabel: "Código en línea",
      title: "Código en línea (`código` · Ctrl+E)",
      onAction: () => wrapSelection(textarea, "`", "`", "código"),
    });
    codeBtn.classList.add("mono");

    inlineGroup.append(strikeBtn, codeBtn);
  }

  toolsLeft.appendChild(inlineGroup);

  if (isRich) {
    toolsLeft.appendChild(createToolbarSeparator());

    const blocksGroup = document.createElement("div");
    blocksGroup.className = "mdToolbarGroup";
    blocksGroup.setAttribute("role", "group");
    blocksGroup.setAttribute("aria-label", "Encabezados y bloques");

    const h2Btn = registerToolBtn({
      text: "H2",
      ariaLabel: "Subtítulo H2",
      title: "Subtítulo H2 (## )",
      onAction: () => toggleLinePrefix(textarea, "## ", { heading: true }),
    });
    const h3Btn = registerToolBtn({
      text: "H3",
      ariaLabel: "Subtítulo H3",
      title: "Subtítulo H3 (### )",
      onAction: () => toggleLinePrefix(textarea, "### ", { heading: true }),
    });
    const h4Btn = registerToolBtn({
      text: "H4",
      ariaLabel: "Subtítulo H4",
      title: "Subtítulo H4 (#### )",
      onAction: () => toggleLinePrefix(textarea, "#### ", { heading: true }),
    });
    const ulBtn = registerToolBtn({
      text: "• Lista",
      ariaLabel: "Lista con viñetas",
      title: "Lista con viñetas (- )",
      onAction: () => toggleLinePrefix(textarea, "- "),
    });
    const olBtn = registerToolBtn({
      text: "1. Lista",
      ariaLabel: "Lista numerada",
      title: "Lista numerada (1. )",
      onAction: () => toggleLinePrefix(textarea, "1. ", { ordered: true }),
    });
    const quoteBtn = registerToolBtn({
      text: "Cita",
      ariaLabel: "Cita destacada",
      title: "Cita destacada (> )",
      onAction: () => toggleLinePrefix(textarea, "> "),
    });

    blocksGroup.append(h2Btn, h3Btn, h4Btn, ulBtn, olBtn, quoteBtn);
    toolsLeft.appendChild(blocksGroup);
  }

  const triggerLinkDialog = () => {
    const start = textarea.selectionStart ?? textarea.value.length;
    const end = textarea.selectionEnd ?? textarea.value.length;
    const selected = textarea.value.slice(start, end);
    openMediaInsertDialog({
      kind: "link",
      initialText: selected,
      allowRelative: isRich,
      onConfirm: ({ text, url }) => {
        const snippet = `[${text}](${url})`;
        updateTextareaRange(
          textarea,
          start,
          end,
          snippet,
          start + 1,
          start + 1 + text.length,
        );
      },
      onCancel: () => {
        textarea.setSelectionRange(start, end);
        textarea.focus({ preventScroll: true });
      },
    });
  };

  const triggerImageDialog = () => {
    const start = textarea.selectionStart ?? textarea.value.length;
    const end = textarea.selectionEnd ?? textarea.value.length;
    const selected = textarea.value.slice(start, end);
    openMediaInsertDialog({
      kind: "image",
      initialText: selected,
      allowRelative: true,
      onConfirm: ({ text, url }) => {
        const snippet = `![${text}](${url})`;
        updateTextareaRange(
          textarea,
          start,
          end,
          snippet,
          start + 2,
          start + 2 + text.length,
        );
      },
      onCancel: () => {
        textarea.setSelectionRange(start, end);
        textarea.focus({ preventScroll: true });
      },
    });
  };

  if (allowLinks || isRich) {
    toolsLeft.appendChild(createToolbarSeparator());

    const insertGroup = document.createElement("div");
    insertGroup.className = "mdToolbarGroup";
    insertGroup.setAttribute("role", "group");
    insertGroup.setAttribute("aria-label", "Insertar");

    if (allowLinks) {
      const linkBtn = registerToolBtn({
        text: "Enlace",
        ariaLabel: "Insertar enlace",
        title: "Insertar enlace ([texto](url) · Ctrl+K)",
        onAction: triggerLinkDialog,
      });
      insertGroup.appendChild(linkBtn);
    }

    if (isRich) {
      const imageBtn = registerToolBtn({
        text: "Imagen",
        ariaLabel: "Insertar imagen",
        title: "Insertar imagen (![alt](url))",
        onAction: triggerImageDialog,
      });
      const codeBlockBtn = registerToolBtn({
        text: "Bloque código",
        ariaLabel: "Insertar bloque de código",
        title: "Insertar bloque de código (```)",
        onAction: () =>
          insertBlockSnippet(textarea, "```\ncódigo\n```", 4, 6),
      });
      const tableBtn = registerToolBtn({
        text: "Tabla",
        ariaLabel: "Insertar tabla",
        title: "Insertar tabla Markdown",
        onAction: () =>
          insertBlockSnippet(
            textarea,
            "| Columna 1 | Columna 2 |\n| --- | --- |\n| Dato 1 | Dato 2 |",
            2,
            9,
          ),
      });
      const hrBtn = registerToolBtn({
        text: "—",
        ariaLabel: "Insertar separador horizontal",
        title: "Separador horizontal (---)",
        onAction: () => insertBlockSnippet(textarea, "---"),
      });

      insertGroup.append(imageBtn, codeBlockBtn, tableBtn, hrBtn);
    }

    toolsLeft.appendChild(insertGroup);
  }

  const previewBtn = document.createElement("button");
  previewBtn.type = "button";
  previewBtn.className = "btn btnSm mdPreviewBtn pressable";
  previewBtn.textContent = "Vista previa";
  previewBtn.setAttribute("aria-pressed", "false");

  toolbar.append(toolsLeft, previewBtn);

  const textarea = document.createElement("textarea");
  textarea.id = id;
  textarea.className = "textarea";
  textarea.rows = rows;
  textarea.placeholder = placeholder;
  textarea.value = value || "";
  if (describedBy) {
    textarea.setAttribute("aria-describedby", describedBy);
  }

  const history = createHistoryController(textarea);
  textareaHistoryMap.set(textarea, history);

  const preview = document.createElement("div");
  preview.className = isRich ? "mdPreview mdPreviewRich" : "mdPreview";
  preview.hidden = true;

  let isPreview = false;

  const renderPreview = () => {
    const nodes = isRich
      ? renderRichPreviewNodes(textarea.value, allowLinks)
      : renderBasicPreviewNodes(textarea.value, allowLinks);
    preview.replaceChildren(...nodes);
  };

  previewBtn.addEventListener("click", () => {
    isPreview = !isPreview;
    previewBtn.setAttribute("aria-pressed", String(isPreview));
    formatButtons.forEach((btn) => {
      if (isPreview) {
        btn.setAttribute("aria-disabled", "true");
      } else {
        btn.removeAttribute("aria-disabled");
      }
    });

    if (isPreview) {
      renderPreview();
      textarea.hidden = true;
      preview.hidden = false;
    } else {
      preview.hidden = true;
      textarea.hidden = false;
      textarea.focus({ preventScroll: true });
    }
  });

  textarea.addEventListener("beforeinput", (event) => {
    if (event.inputType === "historyUndo") {
      event.preventDefault();
      history.undo();
    } else if (event.inputType === "historyRedo") {
      event.preventDefault();
      history.redo();
    }
  });

  textarea.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    const mod = event.ctrlKey || event.metaKey;
    if (!mod || event.altKey) return;

    const key = event.key.toLowerCase();
    if (key === "z" && !event.shiftKey) {
      event.preventDefault();
      history.undo();
    } else if (
      (key === "y" && !event.shiftKey) ||
      (key === "z" && event.shiftKey)
    ) {
      event.preventDefault();
      history.redo();
    } else if (key === "b" && !event.shiftKey) {
      event.preventDefault();
      wrapSelection(textarea, "**", "**", "texto");
    } else if (key === "i" && !event.shiftKey) {
      event.preventDefault();
      wrapSelection(textarea, "*", "*", "texto");
    } else if (key === "k" && !event.shiftKey && allowLinks) {
      event.preventDefault();
      triggerLinkDialog();
    } else if (isRich && key === "e" && !event.shiftKey) {
      event.preventDefault();
      wrapSelection(textarea, "`", "`", "código");
    } else if (isRich && key === "x" && event.shiftKey) {
      event.preventDefault();
      wrapSelection(textarea, "~~", "~~", "texto");
    }
  });

  textarea.addEventListener("compositionend", () => {
    history.recordUserInput({ inputType: "insertCompositionText" });
    if (onChange) onChange(textarea.value);
  });

  textarea.addEventListener("input", (event) => {
    if (!history.isInternalUpdate && !event.isComposing) {
      history.recordUserInput(event);
    }
    if (onChange) onChange(textarea.value);
  });

  setupToolbarNavigation(toolbar);

  editor.append(toolbar, textarea, preview);
  wrapper.appendChild(editor);

  return {
    element: wrapper,
    getValue: () => textarea.value,
    setValue: (nextVal) => {
      textarea.value = nextVal || "";
      history.reset(textarea.value);
      if (isPreview) {
        renderPreview();
      }
    },
  };
}
