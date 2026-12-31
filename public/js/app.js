import { api } from "./api.js?v=1.5";
import { mountNovelsPanel } from "./panels/novels.js?v=1.10";
import { mountDonationsPanel } from "./panels/donations.js?v=1.3";
import { mountAboutPanel } from "./panels/about.js?v=1.2";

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
  {
    id: "about",
    label: "Sobre mí",
    mount: mountAboutPanel,
  },
];

const panelRoot = document.getElementById("panelRoot");
const panelNav = document.getElementById("panelNav");
const userBadge = document.getElementById("userBadge");
const repoBadge = document.getElementById("repoBadge");
const themeToggle = document.getElementById("themeToggle");
const backToTopBtn = document.getElementById("backToTopBtn");
const toastRegion = document.getElementById("toastRegion");

const appState = {
  user: null,
  coversBaseURL: "https://img.saosoragrimoire.com",
  activePanelId: null,
};

const TOAST_DURATION_MS = 5500;
let lastExternalFocus = null;

function createToastAnnouncer(politeness) {
  const el = document.createElement("div");
  el.className = "visuallyHidden";
  el.setAttribute("aria-live", politeness);
  el.setAttribute("aria-atomic", "true");
  return el;
}

const politeAnnouncer = createToastAnnouncer("polite");
const assertiveAnnouncer = createToastAnnouncer("assertive");
toastRegion.append(politeAnnouncer, assertiveAnnouncer);

toastRegion.addEventListener("focusin", (event) => {
  if (
    event.relatedTarget instanceof HTMLElement &&
    !toastRegion.contains(event.relatedTarget)
  ) {
    lastExternalFocus = event.relatedTarget;
  }
});

function announceToast(message, type) {
  const target = type === "error" ? assertiveAnnouncer : politeAnnouncer;
  target.textContent = "";
  window.setTimeout(() => {
    target.textContent = String(message || "");
  }, 30);
}

export function notify(message, type = "info") {
  const triggerEl =
    document.activeElement instanceof HTMLElement &&
    !toastRegion.contains(document.activeElement) &&
    document.activeElement !== document.body
      ? document.activeElement
      : null;

  const toast = document.createElement("div");
  toast.className = `toast ${type === "success" ? "isSuccess" : type === "error" ? "isError" : ""}`;

  const text = document.createElement("span");
  text.textContent = message;

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "btn btnSm";
  closeBtn.textContent = "×";
  closeBtn.ariaLabel = "Cerrar aviso";

  let remainingMs = TOAST_DURATION_MS;
  let timerId = null;
  let timerStartedAt = 0;
  let isHovered = false;
  let isFocused = false;
  let isDismissed = false;

  const clearTimer = () => {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  };

  const pauseTimer = () => {
    if (timerId === null) return;
    clearTimer();
    remainingMs = Math.max(0, remainingMs - (Date.now() - timerStartedAt));
  };

  const dismiss = async () => {
    if (isDismissed) return;
    isDismissed = true;
    clearTimer();

    const hadFocusInside = toast.contains(document.activeElement);
    if (hadFocusInside) {
      const remaining = [
        ...toastRegion.querySelectorAll(".toast:not([data-closing])"),
      ].filter((el) => el !== toast);
      const nextToast = remaining[0];
      if (nextToast) {
        nextToast.querySelector("button")?.focus({ preventScroll: true });
      } else {
        const focusTarget = [lastExternalFocus, triggerEl].find(
          (el) => el && el.isConnected && !el.disabled,
        );
        focusTarget?.focus({ preventScroll: true });
      }
    }

    toast.setAttribute("data-closing", "");
    const animations = toast.getAnimations ? toast.getAnimations() : [];
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 400)),
      ]);
    }
    toast.remove();
  };

  const resumeTimer = () => {
    if (isDismissed || isHovered || isFocused || timerId !== null) return;
    if (remainingMs <= 0) {
      dismiss();
      return;
    }
    timerStartedAt = Date.now();
    timerId = setTimeout(dismiss, remainingMs);
  };

  closeBtn.addEventListener("click", dismiss);
  toast.addEventListener("mouseenter", () => {
    isHovered = true;
    pauseTimer();
  });
  toast.addEventListener("mouseleave", () => {
    isHovered = false;
    resumeTimer();
  });
  toast.addEventListener("focusin", () => {
    isFocused = true;
    pauseTimer();
  });
  toast.addEventListener("focusout", (event) => {
    if (!toast.contains(event.relatedTarget)) {
      isFocused = false;
      resumeTimer();
    }
  });

  toast.append(text, closeBtn);
  toastRegion.appendChild(toast);
  announceToast(message, type);
  resumeTimer();
}

function renderNav() {
  const navButtons = PANEL_REGISTRY.map((panel) => {
    const btn = document.createElement("button");
    btn.type = "button";
    const isActive = panel.id === appState.activePanelId;
    btn.className = `panelNavBtn ${isActive ? "isActive" : ""}`;
    if (isActive) {
      btn.setAttribute("aria-current", "page");
    }
    btn.textContent = panel.label;
    btn.addEventListener("click", () => navigateTo(panel.id));
    return btn;
  });
  panelNav.replaceChildren(...navButtons);
}

async function navigateTo(panelId) {
  const panel =
    PANEL_REGISTRY.find((p) => p.id === panelId) || PANEL_REGISTRY[0];
  if (!panel) return;

  appState.activePanelId = panel.id;
  if (window.location.hash !== `#${panel.id}`) {
    history.replaceState(null, "", `#${panel.id}`);
  }
  renderNav();

  const loadingBox = document.createElement("div");
  loadingBox.className = "loadingState glassSurface";
  const loadingText = document.createElement("p");
  loadingText.textContent = "Cargando módulo…";
  loadingBox.appendChild(loadingText);
  panelRoot.replaceChildren(loadingBox);
  try {
    await panel.mount(panelRoot, {
      user: appState.user,
      coversBaseURL: appState.coversBaseURL,
      notify,
    });
  } catch (err) {
    const card = document.createElement("div");
    card.className = "card";
    const msg = document.createElement("p");
    msg.className = "textDanger";
    msg.textContent = `Error cargando el panel: ${err.message}`;
    card.appendChild(msg);
    panelRoot.replaceChildren(card);
  }
}

themeToggle.addEventListener("click", () => {
  window.themeController?.toggleTheme();
});

function initBackToTop() {
  if (!backToTopBtn) return;

  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  );

  backToTopBtn.addEventListener("click", () => {
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion.matches ? "auto" : "smooth",
    });
    if (document.activeElement === backToTopBtn) {
      panelRoot.focus({ preventScroll: true });
    }
  });

  backToTopBtn.addEventListener("focusout", (event) => {
    if (event.relatedTarget) return;
    window.requestAnimationFrame(() => {
      if (
        document.activeElement === document.body &&
        getComputedStyle(backToTopBtn).visibility === "hidden"
      ) {
        panelRoot.focus({ preventScroll: true });
      }
    });
  });

  if (!CSS.supports("container-type", "scroll-state")) {
    const SCROLL_THRESHOLD_PX = 240;
    let rafPending = false;

    const syncVisibility = () => {
      rafPending = false;
      const shouldShow = window.scrollY > SCROLL_THRESHOLD_PX;
      backToTopBtn.classList.toggle("isVisible", shouldShow);
      if (!shouldShow && document.activeElement === backToTopBtn) {
        panelRoot.focus({ preventScroll: true });
      }
    };

    window.addEventListener(
      "scroll",
      () => {
        if (rafPending) return;
        rafPending = true;
        window.requestAnimationFrame(syncVisibility);
      },
      { passive: true },
    );

    syncVisibility();
  }
}

initBackToTop();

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
    userBadge.textContent =
      me.user.email + (me.user.isDevBypass ? " (local)" : "");
    repoBadge.textContent = me.contentRepo || "saosora-grimoire";
  } catch (err) {
    userBadge.textContent = "Sin sesión";
    notify(err.message || "No se pudo verificar la sesión.", "error");
  }

  const initialPanel =
    window.location.hash.replace(/^#/, "") || PANEL_REGISTRY[0].id;
  await navigateTo(initialPanel);
}

bootstrap();
