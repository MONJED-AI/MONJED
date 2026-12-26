(function () {
  try {
    var t = localStorage.getItem("monjed_theme");
    var dark = t !== "light";
    if (dark) document.documentElement.classList.add("dark");
    else document.documentElement.classList.remove("dark");
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
  } catch {
    /* ignore */
  }
})();
