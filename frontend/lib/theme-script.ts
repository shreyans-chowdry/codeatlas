export const themeInitScript = `(() => {
  let theme;
  try { theme = localStorage.getItem("codeatlas-theme"); } catch {}
  document.documentElement.dataset.theme = theme === "dark" || theme === "light"
    ? theme : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
})();`;
