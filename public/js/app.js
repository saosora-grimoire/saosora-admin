import { api } from "./api.js?v=1.3";
import { mountNovelsPanel } from "./panels/novels.js?v=1.3";
import { mountDonationsPanel } from "./panels/donations.js?v=1.3";

/**
 * Registro modular de paneles: para agregar un panel futuro,
 * basta con añadir una entrada aquí y su módulo en /js/panels/.
 */
const PANEL_REGISTRY = [
  {
    id: "novels",
    label: "Novelas",
    mount: mountNovelsPanel,
  },
  {
    id: "donations",
    label: "Donaciones",
    mount: mountDonationsPanel,
  },
];

const panelRoot = document.getElementById("panelRoot");
const panelNav = document.getElementById("panelNav");
const userBadge = document.getElementById("userBadge");
const repoBadge = document.getElementById("repoBadge");
const themeToggle = document.getElementById("themeToggle");
const toastRegion = document.getElementById("toastRegion");

const appState = {
  user: null,
  coversBaseURL: "https://img.saosoragrimoire.com",
  activePanelId: null,
};

export function notify(message, type = "info") {
  const toast = document.createElement("div");
  toast.className = `toast ${type === "success" ? "isSuccess" : type === "error" ? "isError" : ""}`;
  toast.role = type === "error" ? "alert" : "status";

  const text = document.createElement("span");
  text.textContent = message;

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "btn btnSm";
  closeBtn.textContent = "×";
  closeBtn.ariaLabel = "Cerrar aviso";
  closeBtn.addEventListener("click", () => toast.remove());

  toast.append(text, closeBtn);
  toastRegion.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 5500);
}

function renderNav() {
  panelNav.innerHTML = "";
  for (const panel of PANEL_REGISTRY) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `panelNavBtn ${panel.id === appState.activePanelId ? "isActive" : ""}`;
    btn.textContent = panel.label;
    btn.addEventListener("click", () => navigateTo(panel.id));
    panelNav.appendChild(btn);
  }
}

async function navigateTo(panelId) {
  const panel = PANEL_REGISTRY.find((p) => p.id === panelId) || PANEL_REGISTRY[0];
  if (!panel) return;

  appState.activePanelId = panel.id;
  if (window.location.hash !== `#${panel.id}`) {
    history.replaceState(null, "", `#${panel.id}`);
  }
  renderNav();

  panelRoot.innerHTML = '<div class="loadingState glassSurface"><p>Cargando módulo…</p></div>';
  try {
    await panel.mount(panelRoot, {
      user: appState.user,
      coversBaseURL: appState.coversBaseURL,
      notify,
    });
  } catch (err) {
    panelRoot.innerHTML = `<div class="card"><p style="color:var(--colorDanger)">Error cargando el panel: ${err.message}</p></div>`;
  }
}

themeToggle.addEventListener("click", () => {
  window.themeController?.toggleTheme();
});

window.addEventListener("hashchange", () => {
  const target = window.location.hash.replace(/^#/, "");
  if (target && target !== appState.activePanelId) {
    navigateTo(target);
  }
});

async function bootstrap() {
  try {
    const me = await api.getMe();
    appState.user = me.user;
    appState.coversBaseURL = me.coversBaseURL || appState.coversBaseURL;
    userBadge.textContent = me.user.email + (me.user.isDevBypass ? " (local)" : "");
    repoBadge.textContent = me.contentRepo || "saosora-grimoire";
  } catch (err) {
    userBadge.textContent = "Sin sesión";
    notify(err.message || "No se pudo verificar la sesión.", "error");
  }

  const initialPanel = window.location.hash.replace(/^#/, "") || PANEL_REGISTRY[0].id;
  await navigateTo(initialPanel);
}

bootstrap();
