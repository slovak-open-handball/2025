import {
  doc,
  onSnapshot,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const setFooterYear = () => {
  const footerYear = document.getElementById("footer-year");
  if (!footerYear) return;
  const yearMatch = document.title.match(/\b(20\d{2})\b/);
  footerYear.textContent = yearMatch ? yearMatch[1] : "2025";
};

const normalizeFooterUrl = (value) =>
  typeof value === "string" ? value.trim() : "";

const bindFooterTooltipWithTimeout = (element, tooltip) => {
  let hideTimeout = null;
  element.addEventListener("mouseenter", () => {
    clearTimeout(hideTimeout);
    tooltip.style.visibility = "visible";
    hideTimeout = setTimeout(() => {
      tooltip.style.visibility = "hidden";
      hideTimeout = null;
    }, 3000);
  });
  element.addEventListener("mouseleave", () => {
    clearTimeout(hideTimeout);
    tooltip.style.visibility = "hidden";
  });
};

const ensureFooterInfoIcon = () => {
  const footer = document.getElementById("site-footer");
  if (!footer) return;
  const existingInfoIcon = document.getElementById("footer-ai-info");
  if (!document.getElementById("footer-itus")) {
    const itus = document.createElement("span");
    itus.id = "footer-itus";
    itus.textContent = "iTiUS";
    itus.style.cssText =
      "position:absolute;right:48px;bottom:4px;font-size:14px;font-weight:700;line-height:18px;cursor:help;";
    const itusTooltip = document.createElement("span");
    itusTooltip.id = "footer-itus-tooltip";
    itusTooltip.setAttribute("role", "tooltip");
    itusTooltip.textContent =
      "internetový Turnajový informačný Univerzálny Systém";
    itusTooltip.style.cssText =
      "visibility:hidden;position:absolute;right:0;bottom:18px;background:#1f2937;color:#fff;padding:4px 8px;border-radius:4px;font-size:12px;white-space:nowrap;pointer-events:none;z-index:10;";
    itus.appendChild(itusTooltip);
    bindFooterTooltipWithTimeout(itus, itusTooltip);
    footer.insertBefore(itus, existingInfoIcon);
  }
  if (existingInfoIcon) return;
  const infoIcon = document.createElement("div");
  infoIcon.id = "footer-ai-info";
  infoIcon.setAttribute("role", "img");
  infoIcon.setAttribute("aria-label", "Vytvorené s pomocou AI");
  infoIcon.style.cssText =
    "position:absolute;right:16px;bottom:7px;width:12px;height:12px;border:1px solid currentColor;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;cursor:help;";
  infoIcon.textContent = "i";
  const tooltip = document.createElement("span");
  tooltip.id = "footer-ai-tooltip";
  tooltip.setAttribute("role", "tooltip");
  tooltip.textContent = "Vytvorené s pomocou AI";
  tooltip.style.cssText =
    "visibility:hidden;position:absolute;right:0;bottom:15px;background:#1f2937;color:#fff;padding:4px 8px;border-radius:4px;font-size:12px;white-space:nowrap;pointer-events:none;z-index:10;";
  infoIcon.appendChild(tooltip);
  bindFooterTooltipWithTimeout(infoIcon, tooltip);
  footer.appendChild(infoIcon);
};

const setFooterLayout = () => {
  const footer = document.getElementById("site-footer");
  if (!footer) return;
  footer.style.position = "fixed";
  footer.style.left = "0";
  footer.style.right = "0";
  footer.style.bottom = "0";
  footer.style.height = "26px";
  footer.style.minHeight = "26px";
  footer.style.padding = "4px 16px";
  footer.style.boxSizing = "border-box";
  footer.style.display = "flex";
  footer.style.alignItems = "center";
  footer.style.justifyContent = "center";
  footer.style.flexWrap = "nowrap";
  footer.style.gap = "8px";
  footer.style.whiteSpace = "nowrap";
  const yearContainer = document.getElementById("footer-year")?.parentElement;
  const linksContainer = document.getElementById("footer-links");
  if (yearContainer && yearContainer.parentElement !== footer) {
    footer.appendChild(yearContainer);
  }
  if (yearContainer) {
    yearContainer.style.position = "absolute";
    yearContainer.style.left = "16px";
    yearContainer.style.bottom = "4px";
    yearContainer.style.margin = "0";
    yearContainer.style.lineHeight = "18px";
    yearContainer.style.whiteSpace = "nowrap";
  }
  if (linksContainer) {
    linksContainer.style.marginTop = "0";
    linksContainer.style.flexWrap = "nowrap";
    linksContainer.style.gap = "8px";
    linksContainer.style.whiteSpace = "nowrap";
    linksContainer.style.lineHeight = "18px";
    linksContainer.style.alignItems = "center";
    linksContainer.style.justifyContent = "center";
  }
  ensureFooterInfoIcon();
};

const renderFooterLinks = (
  rulesUrl,
  reglementUrl,
  rulesVisible = false,
  reglementVisible = false,
  additionalLinks = [],
) => {
  const linksContainer = document.getElementById("footer-links");
  if (!linksContainer) return;
  if (window.hideFooterUrlLinks) {
    linksContainer
      .querySelectorAll("a, [data-footer-separator]")
      .forEach((element) => element.remove());
    linksContainer.style.display = "none";
    return;
  }
  setFooterLayout();
  linksContainer
    .querySelectorAll("a, [data-footer-separator]")
    .forEach((element) => element.remove());
  const links = [
    ...additionalLinks.map((link) => ({
      ...link,
      url: normalizeFooterUrl(link.url),
    })),
    {
      label: "Pravidlá turnaja",
      url: normalizeFooterUrl(rulesUrl),
      visible: rulesVisible,
    },
    {
      label: "Reglement turnaja",
      url: normalizeFooterUrl(reglementUrl),
      visible: reglementVisible,
    },
  ].filter((link) => link.url && link.visible);
  linksContainer.style.display = links.length === 0 ? "none" : "flex";
  links.forEach(({ label, url }, index) => {
    if (index > 0) {
      const separator = document.createElement("span");
      separator.textContent = "•";
      separator.setAttribute("data-footer-separator", "true");
      separator.setAttribute("aria-hidden", "true");
      linksContainer.appendChild(separator);
    }
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.className = "text-blue-300 underline hover:text-blue-200";
    link.textContent = label;
    linksContainer.appendChild(link);
  });
};

const waitForFooterDb = (timeout = 5000) =>
  new Promise((resolve) => {
    if (window.db) return resolve(true);
    const handler = () => {
      window.removeEventListener("dbInitialized", handler);
      clearTimeout(timer);
      resolve(true);
    };
    const timer = setTimeout(() => {
      window.removeEventListener("dbInitialized", handler);
      resolve(false);
    }, timeout);
    window.addEventListener("dbInitialized", handler);
  });

const loadFooterLinks = async () => {
  if (window.hideFooterUrlLinks) {
    renderFooterLinks("", "");
    return;
  }
  const dbReady = await waitForFooterDb();
  if (!dbReady || !window.db) {
    renderFooterLinks("", "");
    return;
  }
  onSnapshot(
    doc(window.db, "settings", "urlLinks"),
    (snapshot) => {
      const data = snapshot.exists() ? snapshot.data() : {};
      renderFooterLinks(
        data.tournamentRulesUrl || "",
        data.tournamentReglementUrl || "",
        data.tournamentRulesVisible === true,
        data.tournamentReglementVisible === true,
        [
          {
            label: "Zväz",
            url: data.federationUrl || "",
            visible: data.federationVisible === true,
          },
          {
            label: "Klub",
            url: data.clubUrl || "",
            visible: data.clubVisible === true,
          },
        ],
      );
    },
    () => renderFooterLinks("", ""),
  );
};

const initFooter = () => {
  setFooterLayout();
  setFooterYear();
  loadFooterLinks();
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initFooter);
} else {
  initFooter();
}
