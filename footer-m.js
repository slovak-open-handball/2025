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

const ensureFooterSharedTooltip = (footer) => {
  let tooltip = document.getElementById("footer-info-tooltip");
  if (!tooltip) {
    tooltip = document.createElement("span");
    tooltip.id = "footer-info-tooltip";
    tooltip.setAttribute("role", "tooltip");
    tooltip.style.cssText =
      "visibility:hidden;position:absolute;right:8px;bottom:32px;background:#1f2937;color:#fff;padding:4px 8px;border-radius:4px;font-size:12px;white-space:pre-line;pointer-events:none;z-index:10;";
    footer.appendChild(tooltip);
  }
  return tooltip;
};

let footerTooltipHideTimeout = null;

const bindFooterTooltip = (element, tooltip, text) => {
  element.addEventListener("mouseenter", () => {
    clearTimeout(footerTooltipHideTimeout);
    tooltip.textContent = text;
    tooltip.style.visibility = "visible";
    footerTooltipHideTimeout = setTimeout(() => {
      tooltip.style.visibility = "hidden";
      footerTooltipHideTimeout = null;
    }, 3000);
  });
  element.addEventListener("mouseleave", () => {
    clearTimeout(footerTooltipHideTimeout);
    tooltip.style.visibility = "hidden";
  });
};

const ensureFooterInfoIcon = () => {
  const footer = document.getElementById("site-footer");
  if (!footer) return;
  const tooltip = ensureFooterSharedTooltip(footer);
  const existingInfoIcon = document.getElementById("footer-ai-info");
  if (!document.getElementById("footer-itus")) {
    const itus = document.createElement("span");
    itus.id = "footer-itus";
    itus.textContent = "iTiUS";
    itus.style.cssText =
      "position:absolute;right:48px;bottom:16px;font-size:12px;font-weight:700;line-height:24px;cursor:help;";
    bindFooterTooltip(
      itus,
      tooltip,
      "internetový\nTurnajový\ninformačný\nUniverzálny\nSystém",
    );
    footer.insertBefore(itus, existingInfoIcon);
  }
  if (existingInfoIcon) return;
  const infoIcon = document.createElement("div");
  infoIcon.id = "footer-ai-info";
  infoIcon.setAttribute("role", "img");
  infoIcon.setAttribute("aria-label", "Vytvorené s pomocou AI");
  infoIcon.style.cssText =
    "position:absolute;right:16px;bottom:16px;width:24px;height:24px;border:1px solid currentColor;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;cursor:help;";
  infoIcon.textContent = "i";
  bindFooterTooltip(
    infoIcon,
    tooltip,
    "Vytvorené\ns pomocou AI",
  );
  footer.appendChild(infoIcon);
};

const ensureFooterInfoColumn = () => {
  const footer = document.getElementById("site-footer");
  const infoIcon = document.getElementById("footer-ai-info");
  if (!footer || !infoIcon) return;
  let column = document.getElementById("footer-ai-info-column");
  if (!column) {
    column = document.createElement("div");
    column.id = "footer-ai-info-column";
    footer.appendChild(column);
  }
  column.style.cssText =
    "position:absolute;right:8px;top:4px;width:40px;height:12px;display:flex;align-items:center;justify-content:center;box-sizing:border-box;";
  if (infoIcon.parentElement !== column) {
    column.appendChild(infoIcon);
  }
  infoIcon.style.position = "relative";
  infoIcon.style.left = "auto";
  infoIcon.style.right = "auto";
  infoIcon.style.top = "auto";
  infoIcon.style.bottom = "auto";
  infoIcon.style.width = "12px";
  infoIcon.style.height = "12px";
  infoIcon.style.fontSize = "10px";
  infoIcon.style.lineHeight = "12px";
  infoIcon.style.flexShrink = "0";
};

const setMobileFooterStyles = () => {
  const footer = document.getElementById("site-footer");
  if (!footer) return;
  footer.style.position = "fixed";
  footer.style.left = "0";
  footer.style.right = "0";
  footer.style.bottom = "0";
  footer.style.height = "36px";
  footer.style.minHeight = "36px";
  footer.style.display = "block";
  footer.style.padding = "4px 8px";
  footer.style.boxSizing = "border-box";
  footer.style.fontSize = "12px";
  footer.style.whiteSpace = "normal";
  const yearContainer = document.getElementById("footer-year")?.parentElement;
  const linksContainer = document.getElementById("footer-links");
  if (yearContainer && yearContainer.parentElement !== footer) {
    footer.appendChild(yearContainer);
  }
  if (yearContainer) {
    yearContainer.style.position = "absolute";
    yearContainer.style.left = "8px";
    yearContainer.style.right = "auto";
    yearContainer.style.top = "20px";
    yearContainer.style.bottom = "auto";
    yearContainer.style.width = "40px";
    yearContainer.style.margin = "0";
    yearContainer.style.fontSize = "12px";
    yearContainer.style.lineHeight = "12px";
    yearContainer.style.textAlign = "left";
    yearContainer.style.whiteSpace = "nowrap";
  }
  if (linksContainer) {
    linksContainer.style.marginTop = "0";
    linksContainer.style.fontSize = "12px";
    linksContainer.style.display = "flex";
    linksContainer.style.flexDirection = "column";
    linksContainer.style.flexWrap = "nowrap";
    linksContainer.style.gap = "4px";
    linksContainer.style.whiteSpace = "nowrap";
    linksContainer.style.alignItems = "stretch";
    linksContainer.style.justifyContent = "flex-start";
    linksContainer.style.width = "100%";
    linksContainer.style.paddingLeft = "0px";
    linksContainer.style.paddingRight = "0px";
    linksContainer.style.boxSizing = "border-box";
  }
  ensureFooterInfoIcon();
  ensureFooterInfoColumn();
  const itus = document.getElementById("footer-itus");
  if (itus) {
    itus.style.position = "absolute";
    itus.style.left = "auto";
    itus.style.right = "8px";
    itus.style.top = "20px";
    itus.style.bottom = "auto";
    itus.style.width = "40px";
    itus.style.lineHeight = "12px";
    itus.style.textAlign = "center";
  }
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
    linksContainer.replaceChildren();
    linksContainer.style.display = "none";
    return;
  }
  setMobileFooterStyles();
  linksContainer.replaceChildren();
  const primaryLinks = additionalLinks
    .map((link) => ({
      ...link,
      url: normalizeFooterUrl(link.url),
    }))
    .filter((link) => link.url && link.visible);
  const secondaryLinks = [
    {
      label: "Reglement turnaja",
      url: normalizeFooterUrl(reglementUrl),
      visible: reglementVisible,
    },
    {
      label: "Pravidlá turnaja",
      url: normalizeFooterUrl(rulesUrl),
      visible: rulesVisible,
    },
  ].filter((link) => link.url && link.visible);
  linksContainer.style.display =
    primaryLinks.length + secondaryLinks.length === 0 ? "none" : "flex";
  const renderRow = (rowLinks, rowId, options = {}) => {
    const {
      centered = false,
      separated = true,
      rightLabel = null,
      padding = "0",
      grid = false,
    } = options;
    const row = document.createElement("div");
    row.id = rowId;
    row.style.cssText = grid
      ? `display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;min-height:12px;line-height:12px;white-space:nowrap;box-sizing:border-box;padding:${padding};`
      : `display:flex;align-items:center;justify-content:${centered ? "center" : "flex-start"};gap:8px;min-height:12px;line-height:12px;white-space:nowrap;box-sizing:border-box;padding:${padding};`;
    rowLinks.forEach(({ label, url }, index) => {
      if (index > 0 && separated) {
        const separator = document.createElement("span");
        separator.textContent = "•";
        separator.setAttribute("data-footer-separator", "true");
        separator.setAttribute("aria-hidden", "true");
        if (grid) {
          separator.style.gridColumn = "2";
          separator.style.gridRow = "1";
          separator.style.justifySelf = "center";
        }
        row.appendChild(separator);
      }
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.className = "text-blue-300 underline hover:text-blue-200";
      link.textContent = label;
      if (grid) {
        link.style.gridColumn = label === "Pravidlá turnaja" ? "3" : "1";
        link.style.gridRow = "1";
        link.style.justifySelf =
          label === "Pravidlá turnaja" ? "end" : "start";
      }
      if (label === rightLabel) {
        link.style.marginLeft = "auto";
      }
      row.appendChild(link);
    });
    linksContainer.appendChild(row);
  };
  renderRow(primaryLinks, "footer-mobile-primary-row", {
    separated: false,
    rightLabel: "Zväz",
    padding: "0 48px",
  });
  renderRow(secondaryLinks, "footer-mobile-secondary-row", {
    grid: true,
    padding: "0 48px",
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
            label: "Klub",
            url: data.clubUrl || "",
            visible: data.clubVisible === true,
          },
          {
            label: "Zväz",
            url: data.federationUrl || "",
            visible: data.federationVisible === true,
          },
        ],
      );
    },
    () => renderFooterLinks("", ""),
  );
};

const initFooter = () => {
  setMobileFooterStyles();
  setFooterYear();
  loadFooterLinks();
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initFooter);
} else {
  initFooter();
}
