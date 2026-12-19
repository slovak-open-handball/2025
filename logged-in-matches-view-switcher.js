(function () {
  function getInitialViewMode() {
    const urlParams = new URLSearchParams(window.location.search);
    const urlView = urlParams.get("view");
    if (urlView === "matches" || urlView === "spider") {
      localStorage.setItem("preferredViewMode", urlView);
      return urlView;
    }
    const savedMode = localStorage.getItem("preferredViewMode");
    return savedMode === "spider" ? "spider" : "matches";
  }
  function getDeviceMode() {
    const t = window.deviceInfo?.deviceType || "desktop";
    return t === "mobile" || t === "tablet" ? "mobile" : "desktop";
  }
  window.currentViewMode = getInitialViewMode();
  function loadViewScript() {
    const scriptId = "view-mode-script";
    const oldScript = document.getElementById(scriptId);
    if (oldScript) {
      oldScript.remove();
    }
    const script = document.createElement("script");
    script.id = scriptId;
    script.type = "module";
    const deviceMode = getDeviceMode();
    const suffix = deviceMode === "mobile" ? "-m" : "";
    if (window.currentViewMode === "matches") {
      script.src = "logged-in-matches" + suffix + ".js";
    } else {
      script.src = "logged-in-spider" + suffix + ".js";
    }
    if (deviceMode === "mobile") {
      script.onerror = function () {
        const fallbackScript = document.createElement("script");
        fallbackScript.id = scriptId;
        fallbackScript.type = "module";
        if (window.currentViewMode === "matches") {
          fallbackScript.src = "logged-in-matches.js";
        } else {
          fallbackScript.src = "logged-in-spider.js";
        }
        document.body.appendChild(fallbackScript);
      };
    }
    document.body.appendChild(script);
  }
  function initWhenReady() {
    if (window.deviceInfo) {
      loadViewScript();
    } else {
      const start = Date.now();
      const timeout = 5000;
      const tick = () => {
        if (window.deviceInfo) {
          loadViewScript();
        } else if (Date.now() - start < timeout) {
          setTimeout(tick, 50);
        } else {
          loadViewScript();
        }
      };
      tick();
    }
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initWhenReady);
  } else {
    initWhenReady();
  }
  window.switchViewMode = function (mode) {
    if (mode === window.currentViewMode) return;
    window.currentViewMode = mode;
    localStorage.setItem("preferredViewMode", mode);
    const url = new URL(window.location.href);
    url.searchParams.set("view", mode);
    window.location.href = url.toString();
  };
  function updateActiveViewButton() {
    const mode = window.currentViewMode || "matches";
    const matchesBtn = document.querySelector(
      '.view-mode-btn[onclick*="matches"]',
    );
    const spiderBtn = document.querySelector(
      '.view-mode-btn[onclick*="spider"]',
    );
    if (!matchesBtn || !spiderBtn) {
      const allButtons = document.querySelectorAll(".view-mode-btn");
      allButtons.forEach((btn) => {
        if (btn.textContent.includes("Zápasy")) {
          btn.classList.toggle("active", mode === "matches");
        } else if (btn.textContent.includes("Pavúk")) {
          btn.classList.toggle("active", mode === "spider");
        }
      });
    } else {
      if (matchesBtn && spiderBtn) {
        matchesBtn.classList.toggle("active", mode === "matches");
        spiderBtn.classList.toggle("active", mode === "spider");
      }
    }
  }
  document.addEventListener("DOMContentLoaded", updateActiveViewButton);
  window.addEventListener("viewModeChanged", updateActiveViewButton);
  if (
    document.readyState === "complete" ||
    document.readyState === "interactive"
  ) {
    setTimeout(updateActiveViewButton, 100);
  }
})();
