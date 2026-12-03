(() => {
  const STORAGE_KEY = "themePreference";
  const root = document.documentElement;
  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");

  function getSavedTheme() {
    try {
      const value = localStorage.getItem(STORAGE_KEY);
      return value === "dark" || value === "light" ? value : null;
    } catch {
      return null;
    }
  }

  function resolveInitialTheme() {
    return getSavedTheme() || (darkQuery.matches ? "dark" : "light");
  }

  function applyTheme(theme) {
    const valid = theme === "light" ? "light" : "dark";
    root.dataset.theme = valid;
    const metaScheme = document.querySelector('meta[name="color-scheme"]');
    if (metaScheme) metaScheme.content = valid;
    const metaColor = document.querySelector('meta[name="theme-color"]');
    if (metaColor) metaColor.content = valid === "dark" ? "#0b0d11" : "#f5f5f7";
    return valid;
  }

  applyTheme(resolveInitialTheme());

  window.themeController = {
    getTheme: () => (root.dataset.theme === "light" ? "light" : "dark"),
    setTheme(theme) {
      const applied = applyTheme(theme);
      try {
        localStorage.setItem(STORAGE_KEY, applied);
      } catch {
        // Ignorar errores de almacenamiento
      }
      return applied;
    },
    toggleTheme() {
      const next = this.getTheme() === "dark" ? "light" : "dark";
      return this.setTheme(next);
    },
  };
})();
