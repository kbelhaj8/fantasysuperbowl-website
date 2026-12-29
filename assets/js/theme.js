/* Fantasy Superbowl - light/dark mode.
   Loaded in <head> so the mode is applied before the page paints.
   Light is the default. The header button switches modes, and the choice is saved in this browser.
   ?mode=dark or ?mode=light in the URL also works. */
(function () {
  var root = document.documentElement, mode = "light";
  try { var saved = localStorage.getItem("fsb-mode"); if (saved === "dark" || saved === "light") mode = saved; } catch (e) {}
  var fromUrl = new URLSearchParams(location.search).get("mode");
  if (fromUrl === "dark" || fromUrl === "light") mode = fromUrl;

  function apply() {
    root.setAttribute("data-mode", mode);
    var b = document.querySelector(".mode-toggle");
    if (b) {
      var dark = mode === "dark";
      b.textContent = dark ? "☀" : "☾";
      b.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
      b.title = b.getAttribute("aria-label");
    }
  }
  apply();
  window.FSBMode = {
    apply: apply,
    toggle: function () {
      mode = mode === "dark" ? "light" : "dark";
      try { localStorage.setItem("fsb-mode", mode); } catch (e) {}
      apply();
    }
  };
})();
