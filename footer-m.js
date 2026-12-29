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

const setMobileFooterStyles = () => {
  const footer = document.getElementById("site-footer");
  if (!footer) return;
  footer.style.display = "flex";
  footer.style.alignItems = "center";
  footer.style.justifyContent = "center";
  footer.style.flexWrap = "nowrap";
  footer.style.gap = "8px";
  footer.style.fontSize = "12px";
  footer.style.whiteSpace = "nowrap";
  const yearContainer = document.getElementById("footer-year")?.parentElement;
  if (yearContainer) {
    yearContainer.style.margin = "0";
    yearContainer.style.fontSize = "12px";
    yearContainer.style.whiteSpace = "nowrap";
  }
  const linksContainer = document.getElementById("footer-links");
  if (linksContainer) {
    linksContainer.style.marginTop = "0";
    linksContainer.style.fontSize = "12px";
    linksContainer.style.flexWrap = "nowrap";
    linksContainer.style.gap = "8px";
    linksContainer.style.whiteSpace = "nowrap";
    linksContainer.style.alignItems = "center";
    linksContainer.style.justifyContent = "center";
  }
};

const renderFooterLinks = (rulesUrl, reglementUrl) => {
  const linksContainer = document.getElementById("footer-links");
  if (!linksContainer) return;
  setMobileFooterStyles();
  const yearContainer = document.getElementById("footer-year")?.parentElement;
  if (yearContainer && yearContainer.parentElement !== linksContainer) {
    linksContainer.appendChild(yearContainer);
  }
  linksContainer.querySelectorAll("a").forEach((link) => link.remove());
  const links = [
    { label: "Pravidlá turnaja", url: normalizeFooterUrl(rulesUrl) },
    { label: "Reglement turnaja", url: normalizeFooterUrl(reglementUrl) },
  ].filter((link) => link.url);
  linksContainer.style.display =
    links.length === 0 && !yearContainer ? "none" : "flex";
  links.forEach(({ label, url }) => {
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.className = "text-blue-300 underline hover:text-blue-200";
    link.textContent = label;
    if (label === "Pravidlá turnaja" && yearContainer) {
      linksContainer.insertBefore(link, yearContainer);
    } else {
      linksContainer.appendChild(link);
    }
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
