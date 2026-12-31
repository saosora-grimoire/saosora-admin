import { api } from "../api.js?v=1.5";
import { createMarkdownField } from "../components/markdownField.js?v=1.6";
import { createCoverUploader } from "../components/coverUploader.js?v=1.3";
import {
  createFieldGroup,
  createFieldId,
} from "../components/formField.js?v=1.3";

function slugify(text) {
  return String(text || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function padNovelId(rawId) {
  const digits = String(rawId ?? "").replace(/\D/g, "");
  if (!digits) return "000";
  return digits.slice(-3).padStart(3, "0");
}

function normalizeSearchText(text) {
  return String(text || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function getGroupScanSlug(group) {
  const raw =
    String(group?.slugGrupo || "").trim() || slugify(group?.grupo || "");
  return raw.replace(/^\/+|\/+$/g, "").replace(/[^a-zA-Z0-9._-]/g, "");
}

function rewriteCoverPath(portada, renames) {
  const clean = String(portada || "")
    .trim()
    .replace(/^\/+/, "");
  if (!clean) return clean;
  for (const { from, to } of renames) {
    const prefix = `${from}/`;
    if (clean.startsWith(prefix)) {
      return `${to}/${clean.slice(prefix.length)}`;
    }
  }
  return clean;
}

function defaultVolumeCoverName(vol) {
  if (vol.archivoPortada) return vol.archivoPortada;
  const numStr = String(vol.numero ?? 1);
  const parts = numStr.split(".");
  const intPart = String(Number.parseInt(parts[0] || "0", 10) || 0).padStart(
    2,
    "0",
  );
  const base = parts.length > 1 ? `v${intPart}.${parts[1]}` : `v${intPart}`;
  return `${base}${vol.sufijoPortada || ""}`;
}

const ORIGINAL_NAME_OPTIONS = [
  {
    field: "nombreJapones",
    originLabel: "Japonesa",
    nameLabel: "Nombre japonés",
  },
  {
    field: "nombreCoreano",
    originLabel: "Coreana",
    nameLabel: "Nombre coreano",
  },
  {
    field: "nombreChino",
    originLabel: "China",
    nameLabel: "Nombre chino",
  },
];

function resolveOriginalNameField(novel) {
  for (const opt of ORIGINAL_NAME_OPTIONS) {
    if (String(novel?.[opt.field] || "").trim()) {
      return opt.field;
    }
  }
  if (
    novel &&
    Object.hasOwn(novel, "nombreCoreano") &&
    !Object.hasOwn(novel, "nombreJapones")
  ) {
    return "nombreCoreano";
  }
  if (
    novel &&
    Object.hasOwn(novel, "nombreChino") &&
    !Object.hasOwn(novel, "nombreJapones")
  ) {
    return "nombreChino";
  }
  return "nombreJapones";
}

function createEmptyNovel(nextId) {
  const today = new Date().toISOString().slice(0, 10);
  return {
    title: "",
    description: "",
    draft: false,
    id: nextId || "001",
    nombreJapones: "",
    nombreIngles: "",
    autor: "",
    ilustrador: "",
    demografia: "",
    generos: [],
    portada: "",
    estado: "",
    sinTraduccion: false,
    contenidoAdulto: false,
    relacionadas: [],
    nota: "",
    sinopsis: "",
    descargas: [
      {
        grupo: "",
        slugGrupo: "",
        volumenes: [
          {
            numero: 1,
            estado: "publicado",
            fechaActualizacion: today,
            creditos: { traductor: "", maquetador: "Saosora" },
            mediafire: "",
          },
        ],
      },
    ],
  };
}

export async function mountNovelsPanel(root, { coversBaseURL, notify }) {
  const state = {
    novels: [],
    demografias: [],
    generos: [],
    nextId: "001",
    search: "",
    selectedSlug: null,
    isNew: false,
    sha: null,
    novel: null,
    r2Covers: [],
    initialGroupSlugs: new WeakMap(),
    collapsedVolumes: new WeakSet(),
    mobileView: "list",
  };

  const layout = document.createElement("div");
  layout.className = "novelsLayout";
  layout.dataset.mobileView = state.mobileView;

  function setMobileView(view) {
    state.mobileView = view;
    layout.dataset.mobileView = view;
  }

  const sidebar = document.createElement("aside");
  sidebar.className = "card novelsSidebar";

  const editorContainer = document.createElement("section");
  editorContainer.className = "card editorCard";
  const initialMsg = document.createElement("p");
  initialMsg.className = "textSecondary";
  initialMsg.textContent = "Selecciona una novela o crea una nueva.";
  editorContainer.replaceChildren(initialMsg);

  layout.append(sidebar, editorContainer);
  root.replaceChildren(layout);

  async function loadCatalog() {
    const data = await api.listNovels();
    state.novels = data.novels || [];
    state.demografias = data.demografias || [];
    state.generos = data.generos || [];
    state.nextId = data.nextId || "001";
    renderSidebar();
  }

  function renderSidebar() {
    sidebar.replaceChildren();

    const top = document.createElement("div");
    top.className = "sidebarTop";

    const heading = document.createElement("h1");
    heading.className = "sidebarTitle";
    heading.textContent = `Novelas (${state.novels.length})`;

    const newBtn = document.createElement("button");
    newBtn.type = "button";
    newBtn.className = "btn btnPrimary btnSm pressable";
    newBtn.textContent = "+ Nueva";
    newBtn.addEventListener("click", () => {
      state.isNew = true;
      state.selectedSlug = "";
      state.sha = null;
      state.novel = createEmptyNovel(state.nextId);
      state.r2Covers = [];
      state.initialGroupSlugs = new WeakMap();
      setMobileView("editor");
      renderSidebar();
      renderEditor();
      if (window.matchMedia("(max-width: 47.99rem)").matches) {
        window.scrollTo(0, 0);
      }
    });

    top.append(heading, newBtn);

    let continueBtn = null;
    if (state.novel && state.mobileView === "list") {
      continueBtn = document.createElement("button");
      continueBtn.type = "button";
      continueBtn.className = "btn btnSm mobileOnly mobileContinueBtn";
      const labelTitle = state.isNew
        ? "Nueva novela"
        : state.novel.title || state.selectedSlug;
      continueBtn.textContent = `Continuar editando: ${labelTitle} →`;
      continueBtn.addEventListener("click", () => {
        setMobileView("editor");
        renderSidebar();
        window.scrollTo(0, 0);
      });
    }

    const searchInput = document.createElement("input");
    searchInput.type = "search";
    searchInput.className = "input";
    searchInput.placeholder = "Buscar por título, ID, original o inglés…";
    searchInput.setAttribute(
      "aria-label",
      "Buscar novelas por título, ID, nombre original o nombre inglés",
    );
    searchInput.value = state.search;

    const list = document.createElement("div");
    list.className = "novelsList";

    function populateList() {
      list.replaceChildren();
      const q = normalizeSearchText(state.search);
      const filtered = state.novels.filter(
        (n) =>
          !q ||
          normalizeSearchText(n.title).includes(q) ||
          normalizeSearchText(n.slug).includes(q) ||
          normalizeSearchText(n.id).includes(q) ||
          normalizeSearchText(n.nombreJapones).includes(q) ||
          normalizeSearchText(n.nombreCoreano).includes(q) ||
          normalizeSearchText(n.nombreChino).includes(q) ||
          normalizeSearchText(n.nombreIngles).includes(q),
      );
      for (const n of filtered) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `novelListItem ${!state.isNew && state.selectedSlug === n.slug ? "isSelected" : ""}`;

        const titleSpan = document.createElement("span");
        titleSpan.className = "novelListTitle";
        titleSpan.textContent = n.title;

        const idSpan = document.createElement("span");
        idSpan.className = "novelListId";
        idSpan.textContent = n.id;

        btn.append(titleSpan, idSpan);
        btn.addEventListener("click", () => openNovel(n.slug));
        list.appendChild(btn);
      }
    }

    searchInput.addEventListener("input", () => {
      state.search = searchInput.value;
      populateList();
    });

    populateList();
    if (continueBtn) {
      sidebar.append(top, continueBtn, searchInput, list);
    } else {
      sidebar.append(top, searchInput, list);
    }
  }

  async function refreshCovers(novelId) {
    if (!novelId || novelId === "000") {
      state.r2Covers = [];
      return;
    }
    try {
      const res = await api.listCovers(novelId);
      state.r2Covers = res.items || [];
    } catch {
      state.r2Covers = [];
    }
  }

  async function openNovel(slug) {
    setMobileView("editor");
    const loadingMsg = document.createElement("p");
    loadingMsg.className = "textSecondary";
    loadingMsg.textContent = "Cargando ficha de novela…";
    editorContainer.replaceChildren(loadingMsg);
    try {
      const data = await api.getNovel(slug);
      state.isNew = false;
      state.selectedSlug = slug;
      state.sha = data.sha;
      state.novel = data.novel;
      state.initialGroupSlugs = new WeakMap();
      for (const group of data.novel.descargas || []) {
        const slugVal = getGroupScanSlug(group);
        if (slugVal) state.initialGroupSlugs.set(group, slugVal);
      }
      await refreshCovers(data.novel.id);
      renderSidebar();
      renderEditor();
      if (window.matchMedia("(max-width: 47.99rem)").matches) {
        window.scrollTo(0, 0);
      }
    } catch (err) {
      if (!state.novel) setMobileView("list");
      notify(err.message || "Error al abrir la novela.", "error");
    }
  }

  function renderEditor({ focusTarget = null } = {}) {
    const novel = state.novel;
    if (!novel) return;

    editorContainer.replaceChildren();

    // Header
    const header = document.createElement("div");
    header.className = "editorHeader";

    const headerTop = document.createElement("div");
    headerTop.className = "editorHeaderTop mobileOnly";

    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "btn btnSm";
    backBtn.textContent = "← Novelas";
    backBtn.addEventListener("click", () => {
      setMobileView("list");
      renderSidebar();
      window.scrollTo(0, 0);
    });

    const mobileSaveBtn = document.createElement("button");
    mobileSaveBtn.type = "button";
    mobileSaveBtn.className = "btn btnPrimary btnSm pressable";
    mobileSaveBtn.textContent = state.isNew ? "Crear" : "Guardar";

    headerTop.append(backBtn, mobileSaveBtn);

    const titleRow = document.createElement("div");
    titleRow.className = "editorHeaderTitleRow";

    const h2 = document.createElement("h2");
    h2.className = "editorTitle";
    h2.id = createFieldId("novel-editor-title");
    h2.textContent = state.isNew
      ? "Nueva novela"
      : novel.title || state.selectedSlug;

    const headerBadges = document.createElement("div");
    headerBadges.className = "editorHeaderBadges";
    if (!state.isNew) {
      const slugBadge = document.createElement("span");
      slugBadge.className = "badge mono";
      slugBadge.textContent = `${state.selectedSlug}.md`;
      headerBadges.appendChild(slugBadge);
    }
    titleRow.append(h2, headerBadges);
    header.append(headerTop, titleRow);
    editorContainer.appendChild(header);

    const form = document.createElement("form");
    form.className = "editorForm";
    form.noValidate = true;
    form.setAttribute("aria-labelledby", h2.id);
    form.addEventListener("submit", (event) => event.preventDefault());
    editorContainer.appendChild(form);

    // Basic metadata
    const duplicateAlert = document.createElement("div");
    duplicateAlert.className = "duplicateAlert";
    duplicateAlert.setAttribute("role", "alert");
    duplicateAlert.hidden = true;
    form.appendChild(duplicateAlert);

    const findNewNovelConflict = (rawSlug, rawId) => {
      if (!state.isNew) return null;
      const targetSlug = slugify(rawSlug);
      if (targetSlug) {
        const existingBySlug = state.novels.find(
          (n) => n.slug.toLowerCase() === targetSlug.toLowerCase(),
        );
        if (existingBySlug) {
          return {
            type: "slug",
            novel: existingBySlug,
            message: `Ya existe una novela con el archivo "${existingBySlug.slug}.md" (${existingBySlug.title}, ID ${existingBySlug.id}). Ábrela para editarla o cambia el slug.`,
          };
        }
      }

      const normalizedId = padNovelId(rawId);
      if (normalizedId !== "000") {
        const existingById = state.novels.find((n) => n.id === normalizedId);
        if (existingById) {
          return {
            type: "id",
            novel: existingById,
            message: `El ID "${normalizedId}" ya está en uso por "${existingById.title}" (${existingById.slug}.md). Usa otro ID o edita esa novela.`,
          };
        }
      }
      return null;
    };

    const syncDuplicateAlert = () => {
      const conflict = findNewNovelConflict(
        state.selectedSlug || novel.title,
        novel.id,
      );
      if (!conflict) {
        duplicateAlert.hidden = true;
        duplicateAlert.replaceChildren();
        return;
      }

      const msg = document.createElement("p");
      msg.className = "duplicateAlertText";
      msg.textContent = conflict.message;

      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "btn btnSm";
      openBtn.textContent = "Abrir novela existente";
      openBtn.addEventListener("click", () => openNovel(conflict.novel.slug));

      duplicateAlert.replaceChildren(msg, openBtn);
      duplicateAlert.hidden = false;
    };

    const basicGrid = document.createElement("div");
    basicGrid.className = "formGrid2";

    const makeTextField = (
      label,
      value,
      onInput,
      {
        mono = false,
        placeholder = "",
        required = false,
        idPrefix = "novel-field",
      } = {},
    ) => {
      const inp = document.createElement("input");
      inp.type = "text";
      inp.className = `input ${mono ? "inputMono" : ""}`;
      inp.value = value || "";
      inp.placeholder = placeholder;
      inp.required = required;
      inp.addEventListener("input", () => onInput(inp.value, inp));
      const group = createFieldGroup(label, inp, createFieldId(idPrefix));
      return { group, input: inp };
    };

    let slugManual = false;
    let slugFieldObj = null;

    const titleField = makeTextField(
      "Título *",
      novel.title,
      (v) => {
        novel.title = v;
        if (state.isNew && !slugManual && slugFieldObj) {
          state.selectedSlug = slugify(v);
          slugFieldObj.input.value = state.selectedSlug;
        }
        syncDuplicateAlert();
      },
      { required: true, idPrefix: "novel-title" },
    );
    basicGrid.appendChild(titleField.group);

    if (state.isNew) {
      slugFieldObj = makeTextField(
        "Nombre de archivo (slug .md) *",
        state.selectedSlug,
        (v) => {
          slugManual = true;
          state.selectedSlug = slugify(v);
          syncDuplicateAlert();
        },
        {
          mono: true,
          placeholder: "mi-novela-ligera",
          required: true,
          idPrefix: "novel-slug",
        },
      );
      basicGrid.appendChild(slugFieldObj.group);
    }

    const idField = makeTextField(
      "ID (3 dígitos) *",
      novel.id,
      (v) => {
        novel.id = v;
        syncDuplicateAlert();
      },
      { mono: true, placeholder: "001", required: true, idPrefix: "novel-id" },
    );
    idField.input.addEventListener("change", async () => {
      await refreshCovers(novel.id);
      renderCoverSection();
    });
    basicGrid.appendChild(idField.group);
    syncDuplicateAlert();

    let activeOriginField = resolveOriginalNameField(novel);
    const getOriginOption = (field) =>
      ORIGINAL_NAME_OPTIONS.find((opt) => opt.field === field) ||
      ORIGINAL_NAME_OPTIONS[0];

    const originSelect = document.createElement("select");
    originSelect.className = "select";
    for (const opt of ORIGINAL_NAME_OPTIONS) {
      const optionEl = document.createElement("option");
      optionEl.value = opt.field;
      optionEl.textContent = opt.originLabel;
      originSelect.appendChild(optionEl);
    }
    originSelect.value = activeOriginField;
    basicGrid.appendChild(
      createFieldGroup(
        "Origen de la novela",
        originSelect,
        createFieldId("novel-origin"),
      ),
    );

    const originalNameField = makeTextField(
      getOriginOption(activeOriginField).nameLabel,
      novel[activeOriginField],
      (v) => {
        novel[activeOriginField] = v;
      },
      { idPrefix: "novel-title-origin" },
    );
    const originalNameLabel = originalNameField.group.querySelector("label");

    originSelect.addEventListener("change", () => {
      const nextField = originSelect.value;
      const currentValue = originalNameField.input.value;
      for (const opt of ORIGINAL_NAME_OPTIONS) {
        delete novel[opt.field];
      }
      activeOriginField = nextField;
      novel[activeOriginField] = currentValue;
      if (originalNameLabel) {
        originalNameLabel.textContent =
          getOriginOption(activeOriginField).nameLabel;
      }
    });

    basicGrid.appendChild(originalNameField.group);
    basicGrid.appendChild(
      makeTextField(
        "Nombre inglés",
        novel.nombreIngles,
        (v) => {
          novel.nombreIngles = v;
        },
        { idPrefix: "novel-title-en" },
      ).group,
    );
    basicGrid.appendChild(
      makeTextField(
        "Autor",
        novel.autor,
        (v) => {
          novel.autor = v;
        },
        { idPrefix: "novel-author" },
      ).group,
    );
    basicGrid.appendChild(
      makeTextField(
        "Ilustrador",
        novel.ilustrador,
        (v) => {
          novel.ilustrador = v;
        },
        { idPrefix: "novel-illustrator" },
      ).group,
    );

    form.appendChild(basicGrid);

    // Description SEO
    const descField = document.createElement("div");
    descField.className = "fieldGroup";
    const descHeader = document.createElement("div");
    descHeader.className = "sectionTitleRow";
    const descAreaId = createFieldId("novel-description");
    const descLabel = document.createElement("label");
    descLabel.className = "fieldLabel";
    descLabel.htmlFor = descAreaId;
    descLabel.textContent = "Descripción SEO (meta description)";
    const genDescBtn = document.createElement("button");
    genDescBtn.type = "button";
    genDescBtn.className = "btn btnSm";
    genDescBtn.textContent = "Generar automáticamente";

    const descArea = document.createElement("textarea");
    descArea.className = "textarea";
    descArea.id = descAreaId;
    descArea.rows = 2;
    descArea.value = novel.description || "";
    descArea.addEventListener("input", () => {
      novel.description = descArea.value;
    });

    genDescBtn.addEventListener("click", () => {
      const titleText = (novel.title || "").trim() || "esta novela";
      const topGenres = (Array.isArray(novel.generos) ? novel.generos : [])
        .slice(0, 3)
        .map((g) => String(g).trim().toLowerCase())
        .filter(Boolean);

      let genrePhrase = "esta novela ligera";
      if (topGenres.length === 1) {
        genrePhrase = `esta novela ligera de ${topGenres[0]}`;
      } else if (topGenres.length === 2) {
        genrePhrase = `esta novela ligera de ${topGenres[0]} y ${topGenres[1]}`;
      } else if (topGenres.length === 3) {
        genrePhrase = `esta novela ligera de ${topGenres[0]}, ${topGenres[1]} y ${topGenres[2]}`;
      }

      const generated = `Lee ${titleText} en español. Descarga los volúmenes traducidos de ${genrePhrase}. Maquetación de calidad por Saosora.`;
      novel.description = generated;
      descArea.value = generated;
    });

    descHeader.append(descLabel, genDescBtn);
    descField.append(descHeader, descArea);
    form.appendChild(descField);

    // Toggles (Finalizada, +18, Sin traducción, Borrador)
    const togglesBar = document.createElement("div");
    togglesBar.className = "togglesBar";

    const makeToggle = (label, checked, onChange) => {
      const lbl = document.createElement("label");
      lbl.className = "toggleRow";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = Boolean(checked);
      cb.addEventListener("change", () => onChange(cb.checked));
      const span = document.createElement("span");
      span.textContent = label;
      lbl.append(cb, span);
      return lbl;
    };

    togglesBar.append(
      makeToggle(
        "Novela finalizada",
        String(novel.estado || "").toLowerCase() === "finalizado",
        (c) => {
          novel.estado = c ? "finalizado" : "";
        },
      ),
      makeToggle("Contenido +18", novel.contenidoAdulto === true, (c) => {
        novel.contenidoAdulto = c;
      }),
      makeToggle(
        "Sin traducción (original en español)",
        novel.sinTraduccion === true,
        (c) => {
          novel.sinTraduccion = c;
        },
      ),
      makeToggle("Borrador (draft)", novel.draft === true, (c) => {
        novel.draft = c;
      }),
    );
    form.appendChild(togglesBar);

    // Demografía (4 predefinidas + manual)
    const demoGroup = document.createElement("div");
    demoGroup.className = "fieldGroup";
    const demoLabel = document.createElement("label");
    demoLabel.className = "fieldLabel";
    demoLabel.textContent = "Demografía";

    const demoRow = document.createElement("div");
    demoRow.className = "formGrid2";
    const demoSelect = document.createElement("select");
    demoSelect.className = "select";
    demoSelect.id = createFieldId("novel-demographic");
    demoLabel.htmlFor = demoSelect.id;

    const emptyOpt = document.createElement("option");
    emptyOpt.value = "";
    emptyOpt.textContent = "— Seleccionar demografía —";
    demoSelect.appendChild(emptyOpt);

    for (const d of state.demografias) {
      const opt = document.createElement("option");
      opt.value = d;
      opt.textContent = d;
      demoSelect.appendChild(opt);
    }
    const customOpt = document.createElement("option");
    customOpt.value = "__custom__";
    customOpt.textContent = "Otra (escribir manualmente)…";
    demoSelect.appendChild(customOpt);

    const demoCustomInput = document.createElement("input");
    demoCustomInput.type = "text";
    demoCustomInput.className = "input";
    demoCustomInput.placeholder = "Escribe una nueva demografía…";
    demoCustomInput.setAttribute("aria-label", "Nueva demografía");

    const isKnownDemo =
      !novel.demografia || state.demografias.includes(novel.demografia);
    demoSelect.value = isKnownDemo ? novel.demografia || "" : "__custom__";
    demoCustomInput.hidden = isKnownDemo;
    if (!isKnownDemo) demoCustomInput.value = novel.demografia;

    demoSelect.addEventListener("change", () => {
      if (demoSelect.value === "__custom__") {
        demoCustomInput.hidden = false;
        demoCustomInput.focus();
        novel.demografia = demoCustomInput.value;
      } else {
        demoCustomInput.hidden = true;
        novel.demografia = demoSelect.value;
      }
    });
    demoCustomInput.addEventListener("input", () => {
      novel.demografia = demoCustomInput.value;
    });

    demoRow.append(demoSelect, demoCustomInput);
    demoGroup.append(demoLabel, demoRow);
    form.appendChild(demoGroup);

    // Géneros (predefinidos + agregar manual)
    const genresGroup = document.createElement("div");
    genresGroup.className = "fieldGroup";
    const genresLabel = document.createElement("span");
    genresLabel.className = "fieldLabel";
    genresLabel.textContent = "Géneros";

    const selectedGenres = new Set(
      Array.isArray(novel.generos) ? novel.generos : [],
    );
    const allGenres = [...new Set([...state.generos, ...selectedGenres])].sort(
      (a, b) => a.localeCompare(b, "es", { sensitivity: "base" }),
    );

    const chipsWrap = document.createElement("div");
    chipsWrap.className = "chipsWrap";

    function renderGenreChips() {
      chipsWrap.replaceChildren();
      for (const g of allGenres) {
        const chip = document.createElement("button");
        chip.type = "button";
        const isSelected = selectedGenres.has(g);
        chip.className = `chipBtn ${isSelected ? "isSelected" : ""}`;
        chip.setAttribute("aria-pressed", String(isSelected));
        chip.textContent = g;
        chip.addEventListener("click", () => {
          const nextSelected = !selectedGenres.has(g);
          if (nextSelected) selectedGenres.add(g);
          else selectedGenres.delete(g);
          novel.generos = [...selectedGenres];
          chip.classList.toggle("isSelected", nextSelected);
          chip.setAttribute("aria-pressed", String(nextSelected));
        });
        chipsWrap.appendChild(chip);
      }
    }
    renderGenreChips();

    const addGenreRow = document.createElement("div");
    addGenreRow.className = "inlineAddRow";
    const newGenreInput = document.createElement("input");
    newGenreInput.type = "text";
    newGenreInput.className = "input";
    newGenreInput.placeholder = "Agregar nuevo género…";
    newGenreInput.setAttribute("aria-label", "Nuevo género");
    const addGenreBtn = document.createElement("button");
    addGenreBtn.type = "button";
    addGenreBtn.className = "btn btnSm";
    addGenreBtn.textContent = "Agregar";
    addGenreBtn.addEventListener("click", () => {
      const val = newGenreInput.value.trim();
      if (!val) return;
      if (!allGenres.includes(val)) allGenres.push(val);
      selectedGenres.add(val);
      novel.generos = [...selectedGenres];
      newGenreInput.value = "";
      renderGenreChips();
    });
    addGenreRow.append(newGenreInput, addGenreBtn);

    genresGroup.append(genresLabel, chipsWrap, addGenreRow);
    form.appendChild(genresGroup);

    // Series relacionadas
    const relGroup = document.createElement("div");
    relGroup.className = "fieldGroup";
    const relLabel = document.createElement("span");
    relLabel.className = "fieldLabel";
    relLabel.textContent = "Series relacionadas (IDs de 3 dígitos)";

    const relChips = document.createElement("div");
    relChips.className = "chipsWrap";
    novel.relacionadas = Array.isArray(novel.relacionadas)
      ? novel.relacionadas
      : [];

    const relSearchBox = document.createElement("div");
    relSearchBox.className = "relSearchBox";

    const addRelRow = document.createElement("div");
    addRelRow.className = "inlineAddRow relSearchRow";
    const relInput = document.createElement("input");
    relInput.type = "search";
    relInput.className = "input";
    relInput.autocomplete = "off";
    relInput.placeholder = "Buscar por nombre o ID (ej. 004)…";
    relInput.setAttribute(
      "aria-label",
      "Buscar serie relacionada por nombre o ID",
    );

    const addRelBtn = document.createElement("button");
    addRelBtn.type = "button";
    addRelBtn.className = "btn btnSm";
    addRelBtn.textContent = "Añadir";
    addRelRow.append(relInput, addRelBtn);

    const relResults = document.createElement("div");
    relResults.className = "relResults";
    relResults.hidden = true;

    let activeRelIndex = -1;

    function renderRelChips({ focusIndex = null } = {}) {
      relChips.replaceChildren();
      novel.relacionadas.forEach((relId, idx) => {
        const match = state.novels.find((n) => n.id === relId);
        const badge = document.createElement("button");
        badge.type = "button";
        badge.className = "chipBtn isSelected mono";
        badge.textContent = match
          ? `${relId} · ${match.title} ×`
          : `${relId} ×`;
        badge.setAttribute("aria-label", `Quitar serie relacionada ${relId}`);
        badge.addEventListener("click", () => {
          const hadFocus = document.activeElement === badge;
          novel.relacionadas = novel.relacionadas.filter((id) => id !== relId);
          if (novel.relacionadas.length > 0) {
            renderRelChips({
              focusIndex: hadFocus
                ? Math.min(idx, novel.relacionadas.length - 1)
                : null,
            });
          } else {
            renderRelChips();
            if (hadFocus) relInput.focus({ preventScroll: true });
          }
          if (!relResults.hidden) renderRelResults();
        });
        relChips.appendChild(badge);
        if (focusIndex === idx) {
          badge.focus({ preventScroll: true });
        }
      });
    }

    function addRelatedId(rawId) {
      const digits = String(rawId || "").replace(/\D/g, "");
      if (!digits) return false;
      const clean = digits.padStart(3, "0");
      if (!clean || clean === "000" || clean === novel.id) return false;
      if (!novel.relacionadas.includes(clean)) {
        novel.relacionadas.push(clean);
      }
      const wasFocusInResults = relResults.contains(document.activeElement);
      relInput.value = "";
      activeRelIndex = -1;
      relResults.hidden = true;
      renderRelChips();
      if (wasFocusInResults) {
        relInput.focus({ preventScroll: true });
      }
      return true;
    }

    function findRelatedMatches(query) {
      const raw = String(query || "").trim();
      if (!raw) return [];
      const norm = normalizeSearchText(raw);
      const digits = raw.replace(/\D/g, "");
      const paddedDigits = digits ? digits.padStart(3, "0") : "";

      const matches = state.novels.filter((n) => {
        if (n.id === novel.id) return false;
        const titleNorm = normalizeSearchText(n.title);
        const slugNorm = normalizeSearchText(n.slug);
        if (norm && (titleNorm.includes(norm) || slugNorm.includes(norm)))
          return true;
        if (n.id.includes(raw)) return true;
        if (digits && (n.id.includes(digits) || n.id === paddedDigits))
          return true;
        return false;
      });

      matches.sort((a, b) => {
        const aExactId =
          digits && (a.id === raw || a.id === paddedDigits) ? 0 : 1;
        const bExactId =
          digits && (b.id === raw || b.id === paddedDigits) ? 0 : 1;
        if (aExactId !== bExactId) return aExactId - bExactId;

        const aStarts =
          norm && normalizeSearchText(a.title).startsWith(norm) ? 0 : 1;
        const bStarts =
          norm && normalizeSearchText(b.title).startsWith(norm) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;

        return a.title.localeCompare(b.title, "es");
      });

      return matches.slice(0, 15);
    }

    function updateActiveResult(items) {
      items.forEach((btn, idx) => {
        btn.classList.toggle("isActive", idx === activeRelIndex);
      });
      if (activeRelIndex >= 0 && items[activeRelIndex]) {
        items[activeRelIndex].scrollIntoView({ block: "nearest" });
      }
    }

    function renderRelResults() {
      const raw = relInput.value.trim();
      if (!raw) {
        relResults.replaceChildren();
        relResults.hidden = true;
        activeRelIndex = -1;
        return;
      }

      const matches = findRelatedMatches(raw);
      relResults.replaceChildren();
      relResults.hidden = false;
      activeRelIndex = -1;

      if (matches.length === 0) {
        const empty = document.createElement("div");
        empty.className = "relResultsEmpty";
        const isNumeric = /^\d+$/.test(raw);
        if (isNumeric) {
          const clean = raw.padStart(3, "0");
          empty.textContent =
            clean === "000" || clean === novel.id
              ? "ID no válido para relacionar."
              : `Sin coincidencias en el catálogo. Pulsa «Añadir» para usar el ID ${clean}.`;
        } else {
          empty.textContent = "No se encontraron novelas.";
        }
        relResults.appendChild(empty);
        return;
      }

      for (const n of matches) {
        const isAdded = novel.relacionadas.includes(n.id);
        const item = document.createElement("button");
        item.type = "button";
        item.className = `relResultItem ${isAdded ? "isAdded" : ""}`;
        item.setAttribute(
          "aria-label",
          isAdded ? `${n.title}, Agregada, ${n.id}` : `${n.title}, ${n.id}`,
        );
        item.disabled = isAdded;

        const titleSpan = document.createElement("span");
        titleSpan.className = "novelListTitle";
        titleSpan.textContent = n.title;

        const metaSpan = document.createElement("span");
        metaSpan.className = "relResultMeta";

        if (isAdded) {
          const tagSpan = document.createElement("span");
          tagSpan.className = "relResultTag";
          tagSpan.textContent = "Agregada";
          metaSpan.appendChild(tagSpan);
        }

        const idSpan = document.createElement("span");
        idSpan.className = "novelListId";
        idSpan.textContent = n.id;
        metaSpan.appendChild(idSpan);

        item.append(titleSpan, metaSpan);
        item.addEventListener("click", () => {
          addRelatedId(n.id);
        });
        relResults.appendChild(item);
      }
    }

    function commitManualOrFirst() {
      const raw = relInput.value.trim();
      if (!raw) return;

      const enabledItems = [
        ...relResults.querySelectorAll(".relResultItem:not(:disabled)"),
      ];
      if (activeRelIndex >= 0 && enabledItems[activeRelIndex]) {
        enabledItems[activeRelIndex].click();
        return;
      }

      if (/^\d+$/.test(raw)) {
        addRelatedId(raw);
        return;
      }

      if (enabledItems.length === 1) {
        enabledItems[0].click();
      }
    }

    relInput.addEventListener("input", renderRelResults);
    relInput.addEventListener("focusin", () => {
      if (relInput.value.trim()) renderRelResults();
    });
    relInput.addEventListener("keydown", (e) => {
      if (e.isComposing) return;
      const enabledItems = [
        ...relResults.querySelectorAll(".relResultItem:not(:disabled)"),
      ];
      if (e.key === "ArrowDown") {
        if (enabledItems.length === 0) return;
        e.preventDefault();
        activeRelIndex = (activeRelIndex + 1) % enabledItems.length;
        updateActiveResult(enabledItems);
      } else if (e.key === "ArrowUp") {
        if (enabledItems.length === 0) return;
        e.preventDefault();
        activeRelIndex =
          activeRelIndex <= 0 ? enabledItems.length - 1 : activeRelIndex - 1;
        updateActiveResult(enabledItems);
      } else if (e.key === "Enter") {
        e.preventDefault();
        commitManualOrFirst();
      } else if (e.key === "Escape") {
        relResults.hidden = true;
        activeRelIndex = -1;
      }
    });

    relSearchBox.addEventListener("focusout", (e) => {
      if (!relSearchBox.contains(e.relatedTarget)) {
        relResults.hidden = true;
        activeRelIndex = -1;
      }
    });

    addRelBtn.addEventListener("click", () => {
      commitManualOrFirst();
      if (relInput.value.trim()) relInput.focus();
    });

    renderRelChips();
    relSearchBox.append(addRelRow, relResults);
    relGroup.append(relLabel, relChips, relSearchBox);
    form.appendChild(relGroup);

    // Portada principal (selector R2 + ruta manual)
    const coverSection = document.createElement("div");
    coverSection.className = "sectionBlock";
    form.appendChild(coverSection);

    function renderCoverSection({ focusRefresh = false } = {}) {
      coverSection.replaceChildren();
      const manualInputId = createFieldId("novel-cover-path");
      const row = document.createElement("div");
      row.className = "sectionTitleRow";
      const lbl = document.createElement("label");
      lbl.className = "fieldLabel";
      lbl.htmlFor = manualInputId;
      lbl.textContent = `Portada principal (R2: ${novel.id || "000"}/...)`;

      const refreshBtn = document.createElement("button");
      refreshBtn.type = "button";
      refreshBtn.className = "btn btnSm";
      refreshBtn.textContent = "Refrescar R2";
      refreshBtn.addEventListener("click", async () => {
        const hadFocus = document.activeElement === refreshBtn;
        refreshBtn.disabled = true;
        await refreshCovers(novel.id);
        renderCoverSection({ focusRefresh: hadFocus });
      });
      row.append(lbl, refreshBtn);

      const gallery = document.createElement("div");
      gallery.className = "coverGallery";
      gallery.setAttribute("role", "group");
      gallery.setAttribute(
        "aria-label",
        `Portadas disponibles en R2 para ${novel.id || "000"}`,
      );

      function syncCoverSelection() {
        for (const option of gallery.querySelectorAll(".coverOption")) {
          const isSelected = option.dataset.coverPath === novel.portada;
          option.classList.toggle("isSelected", isSelected);
          option.setAttribute("aria-pressed", String(isSelected));
        }
      }

      const manualInput = document.createElement("input");
      manualInput.type = "text";
      manualInput.id = manualInputId;
      manualInput.className = "input inputMono";
      manualInput.placeholder = "ej. onigiri-novels/v01";
      manualInput.value = novel.portada || "";
      manualInput.addEventListener("input", () => {
        novel.portada = manualInput.value;
        syncCoverSelection();
      });

      if (state.r2Covers.length === 0) {
        const emptyMsg = document.createElement("p");
        emptyMsg.className = "textMuted coverEmptyMsg";
        emptyMsg.textContent = "No se encontraron portadas en R2 para este ID.";
        coverSection.append(row, manualInput, emptyMsg);
        if (focusRefresh) refreshBtn.focus({ preventScroll: true });
        return;
      }

      for (const item of state.r2Covers) {
        const card = document.createElement("button");
        card.type = "button";
        const isSelected = novel.portada === item.path;
        card.className = `coverOption ${isSelected ? "isSelected" : ""}`;
        card.dataset.coverPath = item.path;
        card.setAttribute("aria-pressed", String(isSelected));

        const thumbFrame = document.createElement("div");
        thumbFrame.className = "coverThumbFrame";

        const picture = document.createElement("picture");
        if (item.hasAvif && item.avifUrl) {
          const source = document.createElement("source");
          source.setAttribute("srcset", String(item.avifUrl));
          source.setAttribute("type", "image/avif");
          picture.appendChild(source);
        }

        const img = document.createElement("img");
        img.className = "coverThumbImg";
        img.setAttribute(
          "src",
          String(item.hasJpg ? item.jpgUrl : item.avifUrl || ""),
        );
        img.setAttribute("alt", String(item.path || ""));
        img.setAttribute("loading", "lazy");
        picture.appendChild(img);

        thumbFrame.appendChild(picture);

        const pathSpan = document.createElement("span");
        pathSpan.className = "coverOptionPath";
        pathSpan.textContent = String(item.path || "");

        card.append(thumbFrame, pathSpan);
        card.addEventListener("click", () => {
          novel.portada = item.path;
          manualInput.value = item.path;
          syncCoverSelection();
        });
        gallery.appendChild(card);
      }

      coverSection.append(row, manualInput, gallery);
      if (focusRefresh) refreshBtn.focus({ preventScroll: true });
    }
    renderCoverSection();

    // Sinopsis (multilínea + negrita/cursiva, SIN links)
    const sinopsisField = createMarkdownField({
      id: "novelSinopsisInput",
      label: "Sinopsis (multilínea, negrita y cursiva — sin enlaces)",
      value: novel.sinopsis || "",
      allowLinks: false,
      rows: 6,
      onChange: (v) => {
        novel.sinopsis = v;
      },
    });
    form.appendChild(sinopsisField.element);

    // Nota encima de descargas (multilínea + negrita/cursiva + links)
    const notaField = createMarkdownField({
      id: "novelNotaInput",
      label:
        "Nota encima de descargas (opcional: multilínea, negrita, cursiva y enlaces)",
      value: novel.nota || "",
      allowLinks: true,
      rows: 3,
      placeholder: "Deja vacío si no hay nota.",
      onChange: (v) => {
        novel.nota = v;
      },
    });
    form.appendChild(notaField.element);

    // Descargas y Volúmenes
    const downloadsSection = document.createElement("div");
    downloadsSection.className = "sectionBlock";
    form.appendChild(downloadsSection);

    function renderDownloads(focusTarget = null) {
      downloadsSection.replaceChildren();
      novel.descargas = Array.isArray(novel.descargas) ? novel.descargas : [];

      const topRow = document.createElement("div");
      topRow.className = "sectionTitleRow";
      const title = document.createElement("h3");
      title.textContent = "Descargas y Volúmenes";
      const addGroupBtn = document.createElement("button");
      addGroupBtn.type = "button";
      addGroupBtn.className = "btn btnSm";
      addGroupBtn.textContent = "+ Agregar grupo de scan";
      addGroupBtn.addEventListener("click", () => {
        const hadFocus = document.activeElement === addGroupBtn;
        novel.descargas.push({
          grupo: "",
          slugGrupo: "",
          volumenes: [],
        });
        renderDownloads(hadFocus ? { type: "addGroup" } : null);
      });
      topRow.append(title, addGroupBtn);
      const reorderStatus = document.createElement("p");
      reorderStatus.className = "visually-hidden";
      reorderStatus.setAttribute("role", "status");
      downloadsSection.append(topRow, reorderStatus);

      const groupControls = [];

      novel.descargas.forEach((group, gIdx) => {
        const groupCard = document.createElement("div");
        groupCard.className = "scanGroupCard";

        const gHeader = document.createElement("div");
        gHeader.className = "formGrid2";

        const r2RenameHint = document.createElement("p");
        r2RenameHint.className = "textMuted r2RenameHint";

        const updateR2RenameHint = () => {
          const initialSlug = state.initialGroupSlugs.get(group);
          const currentSlug = getGroupScanSlug(group);
          if (
            initialSlug &&
            currentSlug &&
            initialSlug !== currentSlug &&
            novel.id &&
            novel.id !== "000"
          ) {
            r2RenameHint.textContent = `Al guardar se actualizarán las rutas en R2: ${novel.id}/${initialSlug}/ → ${novel.id}/${currentSlug}/`;
            r2RenameHint.hidden = false;
          } else {
            r2RenameHint.textContent = "";
            r2RenameHint.hidden = true;
          }
        };
        updateR2RenameHint();

        const gName = makeTextField(
          "Nombre del Scan (grupo)",
          group.grupo,
          (v) => {
            group.grupo = v;
            gSlug.input.placeholder = slugify(v) || "slug-del-scan";
            volumeUploaders.forEach((u) => u.refreshPath());
            updateR2RenameHint();
          },
          { idPrefix: "scan-name" },
        );

        const gSlug = makeTextField(
          "slugGrupo (opcional, kebab-case R2)",
          group.slugGrupo,
          (v) => {
            group.slugGrupo = v;
            volumeUploaders.forEach((u) => u.refreshPath());
            updateR2RenameHint();
          },
          {
            mono: true,
            placeholder: slugify(group.grupo) || "slug-del-scan",
            idPrefix: "scan-slug",
          },
        );

        gHeader.append(gName.group, gSlug.group);

        const gActions = document.createElement("div");
        gActions.className = "sectionTitleRow";
        const addVolBtn = document.createElement("button");
        addVolBtn.type = "button";
        addVolBtn.className = "btn btnSm btnPrimary";
        addVolBtn.textContent = "+ Agregar volumen";
        addVolBtn.addEventListener("click", () => {
          const hadFocus = document.activeElement === addVolBtn;
          const vols = group.volumenes || [];
          const lastNum =
            vols.length > 0 ? Number(vols[vols.length - 1].numero) || 0 : 0;
          vols.push({
            numero: Math.floor(lastNum) + 1,
            estado: "publicado",
            fechaActualizacion: new Date().toISOString().slice(0, 10),
            creditos: { traductor: "", maquetador: "Saosora" },
            mediafire: "",
          });
          group.volumenes = vols;
          renderDownloads(hadFocus ? { type: "addVolume", gIdx } : null);
        });

        const delGroupBtn = document.createElement("button");
        delGroupBtn.type = "button";
        delGroupBtn.className = "btn btnSm btnDanger";
        delGroupBtn.textContent = "Eliminar grupo";
        delGroupBtn.addEventListener("click", () => {
          const hadFocus = document.activeElement === delGroupBtn;
          novel.descargas.splice(gIdx, 1);
          renderDownloads(hadFocus ? { type: "deleteGroup", gIdx } : null);
        });
        gActions.append(addVolBtn, delGroupBtn);

        const grpCtrl = { addVolBtn, delGroupBtn, volDelBtns: [] };
        groupControls.push(grpCtrl);

        groupCard.append(gHeader, r2RenameHint, gActions);

        const volumeUploaders = [];
        const volumeItems = [];
        const getActiveScanSlug = () => getGroupScanSlug(group);

        function syncVolumeOrderButtons() {
          volumeItems.forEach((item, idx) => {
            item.moveUpBtn.disabled = idx === 0;
            item.moveDownBtn.disabled = idx === volumeItems.length - 1;
          });
        }

        function moveVolume(vol, delta) {
          const vols = group.volumenes || [];
          const idx = vols.indexOf(vol);
          const targetIdx = idx + delta;
          if (idx < 0 || targetIdx < 0 || targetIdx >= vols.length) return;

          const currentItem = volumeItems[idx];
          const otherItem = volumeItems[targetIdx];
          const clickedBtn =
            delta < 0 ? currentItem.moveUpBtn : currentItem.moveDownBtn;
          const fallbackBtn =
            delta < 0 ? currentItem.moveDownBtn : currentItem.moveUpBtn;
          const hadFocus = document.activeElement === clickedBtn;

          [vols[idx], vols[targetIdx]] = [vols[targetIdx], vols[idx]];
          [volumeItems[idx], volumeItems[targetIdx]] = [
            volumeItems[targetIdx],
            volumeItems[idx],
          ];
          grpCtrl.volDelBtns = volumeItems.map((item) => item.delVolBtn);

          const moveNode =
            typeof groupCard.moveBefore === "function"
              ? (node, ref) => groupCard.moveBefore(node, ref)
              : (node, ref) => groupCard.insertBefore(node, ref);

          if (delta < 0) {
            moveNode(currentItem.volCard, otherItem.volCard);
          } else {
            moveNode(otherItem.volCard, currentItem.volCard);
          }

          syncVolumeOrderButtons();

          if (hadFocus) {
            (!clickedBtn.disabled ? clickedBtn : fallbackBtn).focus({
              preventScroll: true,
            });
          }

          const volLabel = `Volumen ${vol.numero ?? ""}${vol.variante ? ` (${vol.variante})` : ""}`;
          reorderStatus.textContent = `${volLabel} movido a la posición ${targetIdx + 1} de ${vols.length}.`;
        }

        (group.volumenes || []).forEach((vol) => {
          vol.creditos = vol.creditos || {};
          const volCard = document.createElement("div");
          volCard.className = "volumeCard";

          const vHead = document.createElement("div");
          vHead.className = "volumeHeader";

          const isCollapsed = state.collapsedVolumes.has(vol);
          const vToggleBtn = document.createElement("button");
          vToggleBtn.type = "button";
          vToggleBtn.className = "volumeToggleBtn";
          vToggleBtn.setAttribute("aria-expanded", String(!isCollapsed));
          const vChevron = document.createElement("span");
          vChevron.className = "volumeChevron";
          vChevron.setAttribute("aria-hidden", "true");
          vChevron.textContent = isCollapsed ? "▸" : "▾";
          const vTitle = document.createElement("strong");
          const getVolLabel = () =>
            `Volumen ${vol.numero ?? ""}${vol.variante ? ` (${vol.variante})` : ""}`;
          vTitle.textContent = getVolLabel();
          vToggleBtn.append(vChevron, vTitle);

          const moveUpBtn = document.createElement("button");
          moveUpBtn.type = "button";
          moveUpBtn.className = "btn btnSm volumeMoveBtn";
          moveUpBtn.textContent = "↑";
          moveUpBtn.title = "Subir volumen";
          moveUpBtn.setAttribute("aria-label", `Subir ${getVolLabel()}`);
          moveUpBtn.addEventListener("click", () => moveVolume(vol, -1));

          const moveDownBtn = document.createElement("button");
          moveDownBtn.type = "button";
          moveDownBtn.className = "btn btnSm volumeMoveBtn";
          moveDownBtn.textContent = "↓";
          moveDownBtn.title = "Bajar volumen";
          moveDownBtn.setAttribute("aria-label", `Bajar ${getVolLabel()}`);
          moveDownBtn.addEventListener("click", () => moveVolume(vol, 1));

          const delVolBtn = document.createElement("button");
          delVolBtn.type = "button";
          delVolBtn.className = "btn btnSm btnDanger";
          delVolBtn.textContent = "Eliminar";
          delVolBtn.addEventListener("click", () => {
            const hadFocus = document.activeElement === delVolBtn;
            const currentIdx = group.volumenes.indexOf(vol);
            if (currentIdx !== -1) group.volumenes.splice(currentIdx, 1);
            renderDownloads(
              hadFocus
                ? { type: "deleteVolume", gIdx, vIdx: Math.max(0, currentIdx) }
                : null,
            );
          });
          grpCtrl.volDelBtns.push(delVolBtn);

          const vActions = document.createElement("div");
          vActions.className = "volumeHeaderActions";
          vActions.append(moveUpBtn, moveDownBtn, delVolBtn);
          vHead.append(vToggleBtn, vActions);

          volumeItems.push({
            vol,
            volCard,
            moveUpBtn,
            moveDownBtn,
            delVolBtn,
          });

          const volBody = document.createElement("div");
          volBody.className = "volumeBody";
          volBody.hidden = isCollapsed;

          vToggleBtn.addEventListener("click", () => {
            const nextCollapsed = !state.collapsedVolumes.has(vol);
            if (nextCollapsed) state.collapsedVolumes.add(vol);
            else state.collapsedVolumes.delete(vol);
            volBody.hidden = nextCollapsed;
            vChevron.textContent = nextCollapsed ? "▸" : "▾";
            vToggleBtn.setAttribute("aria-expanded", String(!nextCollapsed));
          });

          const rowA = document.createElement("div");
          rowA.className = "formGrid3";

          const numF = makeTextField(
            "Número",
            String(vol.numero ?? ""),
            (v) => {
              vol.numero = v === "" ? 0 : Number(v);
              vTitle.textContent = `Volumen ${vol.numero ?? ""}${vol.variante ? ` (${vol.variante})` : ""}`;
              uploader.setFileName(defaultVolumeCoverName(vol));
            },
            { mono: true, idPrefix: "volume-number" },
          );

          const varF = makeTextField(
            "Variante (opcional)",
            vol.variante || "",
            (v) => {
              vol.variante = v;
              vTitle.textContent = `Volumen ${vol.numero ?? ""}${vol.variante ? ` (${vol.variante})` : ""}`;
            },
            { placeholder: "Ex, +, Parte 2", idPrefix: "volume-variant" },
          );

          const ordF = makeTextField(
            "Orden (opcional)",
            vol.orden ?? "",
            (v) => {
              vol.orden = v;
            },
            { mono: true, placeholder: "1.01", idPrefix: "volume-order" },
          );

          const estadoSel = document.createElement("select");
          estadoSel.className = "select";
          estadoSel.replaceChildren(
            new Option("publicado", "publicado"),
            new Option("no publicado", "no publicado"),
          );
          estadoSel.value =
            vol.estado === "no publicado" ? "no publicado" : "publicado";
          estadoSel.addEventListener("change", () => {
            vol.estado = estadoSel.value;
          });
          const estadoGroup = createFieldGroup(
            "Estado",
            estadoSel,
            createFieldId("volume-state"),
          );

          const dateInp = document.createElement("input");
          dateInp.type = "date";
          dateInp.className = "input inputMono";
          dateInp.value = vol.fechaActualizacion || "";
          dateInp.addEventListener("input", () => {
            vol.fechaActualizacion = dateInp.value;
          });
          const dateGroup = createFieldGroup(
            "Fecha actualización",
            dateInp,
            createFieldId("volume-date"),
          );

          rowA.append(
            numF.group,
            varF.group,
            ordF.group,
            estadoGroup,
            dateGroup,
          );

          const rowB = document.createElement("div");
          rowB.className = "formGrid3";
          rowB.append(
            makeTextField(
              "Traductor",
              vol.creditos.traductor || "",
              (v) => {
                vol.creditos.traductor = v;
              },
              { idPrefix: "volume-translator" },
            ).group,
            makeTextField(
              "Joints crédito (opcional)",
              vol.creditos.grupo || "",
              (v) => {
                vol.creditos.grupo = v;
              },
              { idPrefix: "volume-credit-group" },
            ).group,
            makeTextField(
              "Maquetador",
              vol.creditos.maquetador || "Saosora",
              (v) => {
                vol.creditos.maquetador = v;
              },
              { idPrefix: "volume-layout" },
            ).group,
          );

          const rowC = document.createElement("div");
          rowC.className = "formGrid2";

          const linkTypeSel = document.createElement("select");
          linkTypeSel.className = "select";
          linkTypeSel.replaceChildren(
            new Option("MediaFire", "mediafire"),
            new Option("Patreon (exclusivo)", "patreon"),
          );
          let activePlatform = vol.patreon ? "patreon" : "mediafire";
          linkTypeSel.value = activePlatform;
          const linkTypeGroup = createFieldGroup(
            "Plataforma de descarga",
            linkTypeSel,
            createFieldId("volume-platform"),
          );

          const linkUrlField = makeTextField(
            activePlatform === "patreon"
              ? "Enlace Patreon"
              : "Enlace MediaFire",
            activePlatform === "patreon"
              ? vol.patreon || ""
              : vol.mediafire || "",
            (v) => {
              if (activePlatform === "patreon") {
                vol.patreon = v;
                vol.mediafire = "";
              } else {
                vol.mediafire = v;
                vol.patreon = "";
              }
            },
            {
              mono: true,
              placeholder:
                activePlatform === "patreon"
                  ? "https://www.patreon.com/posts/..."
                  : "https://www.mediafire.com/...",
              idPrefix: "volume-link",
            },
          );
          const linkUrlLabel = linkUrlField.group.querySelector(".fieldLabel");

          linkTypeSel.addEventListener("change", () => {
            const currentUrl = linkUrlField.input.value;
            activePlatform = linkTypeSel.value;
            if (activePlatform === "patreon") {
              vol.patreon = currentUrl;
              vol.mediafire = "";
              linkUrlLabel.textContent = "Enlace Patreon";
              linkUrlField.input.placeholder =
                "https://www.patreon.com/posts/...";
            } else {
              vol.mediafire = currentUrl;
              vol.patreon = "";
              linkUrlLabel.textContent = "Enlace MediaFire";
              linkUrlField.input.placeholder = "https://www.mediafire.com/...";
            }
          });

          rowC.append(linkTypeGroup, linkUrlField.group);

          const rowD = document.createElement("div");
          rowD.className = "formGrid2";
          const sufF = makeTextField(
            "sufijoPortada (opcional)",
            vol.sufijoPortada || "",
            (v) => {
              vol.sufijoPortada = v;
              uploader.setFileName(defaultVolumeCoverName(vol));
            },
            { mono: true, placeholder: "-ex", idPrefix: "volume-cover-suffix" },
          );
          const archF = makeTextField(
            "archivoPortada (opcional)",
            vol.archivoPortada || "",
            (v) => {
              vol.archivoPortada = v;
              uploader.setFileName(defaultVolumeCoverName(vol));
            },
            {
              mono: true,
              placeholder: "v01-esp",
              idPrefix: "volume-cover-file",
            },
          );
          rowD.append(sufF.group, archF.group);

          const uploader = createCoverUploader({
            getNovelId: () => novel.id,
            getScanSlug: getActiveScanSlug,
            initialFileName: defaultVolumeCoverName(vol),
            notify,
            onUploaded: async (res) => {
              if (!state.initialGroupSlugs.has(group)) {
                const uploadedSlug = getGroupScanSlug(group);
                if (uploadedSlug)
                  state.initialGroupSlugs.set(group, uploadedSlug);
              }
              await refreshCovers(novel.id);
              if (!novel.portada) {
                novel.portada = res.shortPath;
              }
              renderCoverSection();
            },
          });
          volumeUploaders.push(uploader);

          volBody.append(rowA, rowB, rowC, rowD, uploader.element);
          volCard.append(vHead, volBody);
          groupCard.appendChild(volCard);
        });

        syncVolumeOrderButtons();
        downloadsSection.appendChild(groupCard);
      });

      if (focusTarget) {
        let targetEl = null;
        if (focusTarget.type === "addGroup") {
          targetEl = addGroupBtn;
        } else if (focusTarget.type === "addVolume") {
          targetEl = groupControls[focusTarget.gIdx]?.addVolBtn;
        } else if (focusTarget.type === "deleteGroup") {
          if (groupControls.length > 0) {
            targetEl =
              groupControls[
                Math.min(focusTarget.gIdx, groupControls.length - 1)
              ].delGroupBtn;
          } else {
            targetEl = addGroupBtn;
          }
        } else if (focusTarget.type === "deleteVolume") {
          const grpCtrl = groupControls[focusTarget.gIdx];
          if (grpCtrl) {
            if (grpCtrl.volDelBtns.length > 0) {
              targetEl =
                grpCtrl.volDelBtns[
                  Math.min(focusTarget.vIdx, grpCtrl.volDelBtns.length - 1)
                ];
            } else {
              targetEl = grpCtrl.addVolBtn;
            }
          }
        }
        targetEl?.focus({ preventScroll: true });
      }
    }
    renderDownloads();

    // Save bar
    const saveBar = document.createElement("div");
    saveBar.className = "stickySaveBar";
    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "btn btnPrimary pressable";
    saveBtn.textContent = state.isNew
      ? "Crear novela y hacer commit"
      : "Guardar cambios en GitHub";

    saveBtn.addEventListener("click", async () => {
      const activeSaveTarget =
        document.activeElement === mobileSaveBtn
          ? "mobileSave"
          : document.activeElement === saveBtn
            ? "save"
            : null;
      let saved = false;
      saveBtn.disabled = true;
      saveBtn.setAttribute("aria-busy", "true");
      saveBtn.textContent = "Guardando…";
      mobileSaveBtn.disabled = true;
      mobileSaveBtn.setAttribute("aria-busy", "true");
      mobileSaveBtn.textContent = "Guardando…";
      try {
        const r2Renames = [];
        for (const group of novel.descargas || []) {
          const from = state.initialGroupSlugs.get(group);
          const to = getGroupScanSlug(group);
          if (from && to && from !== to) {
            r2Renames.push({ from, to });
          }
        }
        if (r2Renames.length > 0 && novel.portada) {
          novel.portada = rewriteCoverPath(novel.portada, r2Renames);
        }

        let r2Moved = 0;
        if (state.isNew) {
          const targetSlug = slugify(state.selectedSlug || novel.title);
          if (!targetSlug) {
            throw new Error(
              "Define un título o nombre de archivo (slug) válido.",
            );
          }
          const conflict = findNewNovelConflict(targetSlug, novel.id);
          if (conflict) {
            syncDuplicateAlert();
            throw new Error(conflict.message);
          }

          const res = await api.createNovel({
            slug: targetSlug,
            novel,
            r2Renames,
          });
          state.isNew = false;
          state.selectedSlug = res.slug;
          state.sha = res.sha;
          r2Moved = res.r2Moved || 0;
          notify(
            r2Moved > 0
              ? `Novela creada (${res.slug}.md) y ${r2Moved} archivo(s) actualizado(s) en R2`
              : `Novela creada (${res.slug}.md)`,
            "success",
          );
        } else {
          const res = await api.updateNovel(state.selectedSlug, {
            sha: state.sha,
            novel,
            r2Renames,
          });
          state.sha = res.sha;
          r2Moved = res.r2Moved || 0;
          notify(
            r2Moved > 0
              ? `Cambios guardados en ${state.selectedSlug}.md (${r2Moved} archivo(s) movido(s) en R2)`
              : `Cambios guardados en ${state.selectedSlug}.md`,
            "success",
          );
        }

        state.initialGroupSlugs = new WeakMap();
        for (const group of novel.descargas || []) {
          const slugVal = getGroupScanSlug(group);
          if (slugVal) state.initialGroupSlugs.set(group, slugVal);
        }
        if (r2Moved > 0) {
          await refreshCovers(novel.id);
        }

        await loadCatalog();
        saved = true;
        renderEditor({ focusTarget: activeSaveTarget });
      } catch (err) {
        notify(err.message || "Error al guardar la novela.", "error");
      } finally {
        saveBtn.disabled = false;
        saveBtn.removeAttribute("aria-busy");
        saveBtn.textContent = state.isNew
          ? "Crear novela y hacer commit"
          : "Guardar cambios en GitHub";
        mobileSaveBtn.disabled = false;
        mobileSaveBtn.removeAttribute("aria-busy");
        mobileSaveBtn.textContent = state.isNew ? "Crear" : "Guardar";
        if (
          !saved &&
          (!document.activeElement || document.activeElement === document.body)
        ) {
          if (activeSaveTarget === "save")
            saveBtn.focus({ preventScroll: true });
          else if (activeSaveTarget === "mobileSave")
            mobileSaveBtn.focus({ preventScroll: true });
        }
      }
    });

    mobileSaveBtn.addEventListener("click", () => saveBtn.click());

    saveBar.appendChild(saveBtn);
    editorContainer.appendChild(saveBar);

    if (
      focusTarget === "save" &&
      (!document.activeElement || document.activeElement === document.body)
    ) {
      saveBtn.focus({ preventScroll: true });
    } else if (
      focusTarget === "mobileSave" &&
      (!document.activeElement || document.activeElement === document.body)
    ) {
      mobileSaveBtn.focus({ preventScroll: true });
    }
  }

  await loadCatalog();
}
