/* Synchronous visual bootstrap.
 *
 * Fixes the layout family for this page load and selects its one layout
 * stylesheet before <body> is parsed. Each layout has exactly one theme:
 * iOS 18 on the phone, iPadOS on the desktop. The appearance is Light unless
 * Dark was chosen in Settings (js/store/appearance.js
 * owns that choice; the storage key and values here must match it).
 *
 * Phone detection uses a stable device signal rather than the viewport width,
 * so rotating a phone never turns it into the desktop UI. */
(function bootstrapVisualState() {
  "use strict";

  const root = document.documentElement;
  const THEMES = { mobile: "ios18", desktop: "ipados" };

  function automaticLayout() {
    if (navigator.userAgentData?.mobile === true) return "mobile";

    const userAgent = navigator.userAgent || "";
    if (/iPhone|iPod|Windows Phone/i.test(userAgent)) return "mobile";
    if (/Android/i.test(userAgent) && /Mobile/i.test(userAgent)) return "mobile";

    /* The fallback covers browsers without User-Agent Client Hints. Using the
       shortest screen side makes the result invariant under rotation. A touch
       laptop has a fine pointer or a much larger short side, so remains desktop. */
    const coarsePhone =
      window.matchMedia("(hover: none) and (pointer: coarse)").matches &&
      Math.min(window.screen.width, window.screen.height) <= 600;
    return coarsePhone ? "mobile" : "desktop";
  }

  const layout = automaticLayout();
  root.dataset.layout = layout;
  root.dataset.theme = THEMES[layout];
  let mode = "light";
  try {
    const saved = localStorage.getItem("svgPerf.appearance.v1") || "";
    // "dark-1" to "dark-8" are left over from the comparison variations.
    if (/^dark(?:-[1-8])?$/.test(saved)) mode = "dark";
  } catch (error) {
    /* Storage unavailable: Light. */
  }
  root.dataset.appearance = mode;
  root.dataset.colorMode = mode;
  root.style.colorScheme = mode;

  const layoutStylesheet = document.getElementById("app-layout-stylesheet");
  if (!layoutStylesheet) throw new Error("Layout stylesheet link is missing.");
  layoutStylesheet.href = "css/layouts/" + layout + ".css";
}());
