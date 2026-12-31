(() => {
  if (window.__sohModalCloseInitialized) return;
  window.__sohModalCloseInitialized = true;

  const ROOT_ATTRIBUTE = "data-soh-modal-root";
  const CLOSE_ATTRIBUTE = "data-soh-modal-close";
  const selector = [
    ".modal",
    "[role='dialog']",
    "[id*='modal'][id*='overlay']",
    "div.fixed.inset-0",
  ].join(",");
  const closeLabels = new Set([
    "zavrieť",
    "zatvoriť",
    "zavrieť modálne okno",
    "zatvoriť modálne okno",
    "close",
    "x",
    "×",
    "✕",
    "✖",
  ]);
  const cancelLabels = new Set(["zrušiť", "cancel", "nie", "späť", "back"]);
  const normalize = (value) =>
    (value || "").replace(/\s+/g, " ").trim().toLowerCase();
  const labels = (element) =>
    [
      element.getAttribute("aria-label"),
      element.getAttribute("title"),
      element.textContent,
    ].map(normalize).filter(Boolean);
  const isCloseControl = (element) =>
    labels(element).some((label) => closeLabels.has(label));
  const isCancelControl = (element) =>
    labels(element).some((label) => cancelLabels.has(label));
  const isDestructiveControl = (element) => {
    const elementLabels = labels(element);
    const hasDestructiveLabel = elementLabels.some((label) =>
      /odstr|zmaz|vymaz|delete|remove|trash/i.test(label),
    );
    const hasDestructiveStyle = Array.from(element.classList).some((name) =>
      /(^|-)red(-|$)/.test(name),
    );
    const hasSafeLabel = elementLabels.some(
      (label) => closeLabels.has(label) || cancelLabels.has(label),
    );
    return hasDestructiveLabel || (hasDestructiveStyle && !hasSafeLabel);
  };
  const isIconClose = (element) => {
    if (isDestructiveControl(element)) return false;
    const text = normalize(element.textContent);
    const accessibleLabels = [
      element.getAttribute("aria-label"),
      element.getAttribute("title"),
    ]
      .map(normalize)
      .filter(Boolean);
    const hasTimesIcon = Boolean(
      element.querySelector(
        "i.fa-times, i.fa-xmark, .fa-times, .fa-xmark, svg[data-icon='times'], svg[data-icon='xmark']",
      ),
    );
    const hasClosePath = Array.from(element.querySelectorAll("svg path")).some(
      (path) => {
        const data = path.getAttribute("d") || "";
        return /M6\s*18\s*L18\s*6|M6\s*6\s*l12\s*12|M18\s*6\s*L6\s*18|M19\s*6\s*L6\s*19/i.test(
          data,
        );
      },
    );
    const hasOtherAccessibleLabel = accessibleLabels.some(
      (label) => !closeLabels.has(label) && !cancelLabels.has(label),
    );
    return (
      ["x", "×", "✕", "✖"].includes(text) ||
      accessibleLabels.some((label) => closeLabels.has(label)) ||
      ((hasTimesIcon || hasClosePath) && !hasOtherAccessibleLabel)
    );
  };
  const isModalRoot = (element) => {
    if (element.id === "global-loader" || element.closest("#global-loader")) {
      return false;
    }
    if (
      element.id &&
      /backdrop/i.test(element.id) &&
      !/modal/i.test(element.id)
    ) {
      return false;
    }
    if (element.classList.contains("modal")) return true;
    if (element.getAttribute("role") === "dialog") return true;
    if (
      element.id &&
      /modal/i.test(element.id) &&
      /overlay/i.test(element.id)
    ) {
      return true;
    }
    if (
      !element.classList.contains("fixed") ||
      !element.classList.contains("inset-0")
    ) {
      return false;
    }
    return Array.from(element.classList).some((name) =>
      name.startsWith("bg-"),
    );
  };
  const getContent = (root) =>
    root.querySelector(".modal-content") ||
    root.querySelector("[role='dialog']") ||
    root.firstElementChild ||
    root;
  const getOwnedElements = (root, content, selectorText) =>
    Array.from(content.querySelectorAll(selectorText)).filter((element) => {
      const owner = element.closest(`[${ROOT_ATTRIBUTE}]`);
      return !owner || owner === root;
    });
  const makeKeyboardAccessible = (element) => {
    if (element.tagName === "BUTTON") return;
    element.setAttribute("role", "button");
    element.tabIndex = 0;
    if (element.hasAttribute("data-soh-keyboard")) return;
    element.setAttribute("data-soh-keyboard", "true");
    element.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        element.click();
      }
    });
  };
  const ensureCloseStyles = () => {
    if (document.getElementById("soh-modal-close-styles")) return;
    const style = document.createElement("style");
    style.id = "soh-modal-close-styles";
    style.textContent = `
      [data-soh-modal-close="true"] {
        background-color: #dc2626 !important;
        color: #ffffff !important;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  };
  const styleCloseButton = (element) => {
    if (element.textContent !== "X" || element.children.length > 0) {
      element.textContent = "X";
    }
    element.setAttribute("aria-label", "Zavrieť modálne okno");
    element.setAttribute("title", "Zavrieť");
    if (element.tagName === "BUTTON") element.type = "button";
    Object.assign(element.style, {
      position: "absolute",
      top: "8px",
      right: "8px",
      zIndex: "10000",
      width: "32px",
      height: "32px",
      padding: "0",
      border: "1px solid #b91c1c",
      borderRadius: "50%",
      backgroundColor: "#dc2626",
      color: "#ffffff",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: "18px",
      fontWeight: "700",
      lineHeight: "1",
      cursor: "pointer",
    });
    element.style.setProperty("background-color", "#dc2626", "important");
    element.style.setProperty("color", "#ffffff", "important");
    element.setAttribute(CLOSE_ATTRIBUTE, "true");
  };
  const closeModal = (root) => {
    const content = getContent(root);
    const candidates = getOwnedElements(
      root,
      content,
      "button, a, [role='button'], [onclick], .close, [data-close]",
    ).filter(
      (element) =>
        !element.hasAttribute(CLOSE_ATTRIBUTE) &&
        !element.disabled &&
        !isDestructiveControl(element) &&
        element.getAttribute("aria-hidden") !== "true",
    );
    const target =
      candidates.find(isCloseControl) ||
      candidates.find(
        (element) => element.tagName !== "A" && isCancelControl(element),
      );
    if (target) {
      target.click();
      return;
    }
    root.click();
    if (!root.isConnected) return;
    const openRoots = Array.from(document.querySelectorAll(selector))
      .filter(isModalRoot)
      .filter((element) => element.hasAttribute(ROOT_ATTRIBUTE))
      .filter((element) => {
        const style = window.getComputedStyle(element);
        return (
          !element.hidden &&
          style.display !== "none" &&
          style.visibility !== "hidden"
        );
      });
    if (openRoots[openRoots.length - 1] === root) {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    }
  };
  const processRoot = (root) => {
    const content = getContent(root);
    if (
      content !== root &&
      window.getComputedStyle(content).position === "static"
    ) {
      content.style.position = "relative";
    }
    const existingIcon = getOwnedElements(
      root,
      content,
      "button, a, [role='button'], [onclick], .close, [data-close], span",
    )
      .filter(
        (element) =>
          element.matches(
            "button, a, [role='button'], [onclick], .close, [data-close]",
          ) || element.closest("button, a"),
      )
      .find(isIconClose);
    if (existingIcon) {
      const closeElement = existingIcon.closest("button, a") || existingIcon;
      styleCloseButton(closeElement);
      makeKeyboardAccessible(closeElement);
      return;
    }
    if (
      getOwnedElements(root, content, `[${CLOSE_ATTRIBUTE}]`).length > 0
    ) {
      return;
    }
    const button = document.createElement("button");
    styleCloseButton(button);
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      closeModal(root);
    });
    content.appendChild(button);
  };
  const scan = () => {
    Array.from(document.querySelectorAll(selector))
      .filter(isModalRoot)
      .forEach((root) => {
        if (root.parentElement?.closest(`[${ROOT_ATTRIBUTE}]`)) return;
        root.setAttribute(ROOT_ATTRIBUTE, "true");
        processRoot(root);
      });
  };
  let scanTimer = null;
  let started = false;
  const scheduleScan = () => {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(scan, 50);
  };
  const start = () => {
    if (started) return;
    started = true;
    ensureCloseStyles();
    scan();
    const observer = new MutationObserver(scheduleScan);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
