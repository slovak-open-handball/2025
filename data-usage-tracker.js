const DATA_USAGE_STORAGE_KEY = "soh_data_usage_session_v1";

if (!window.dataUsageTracker) {
  let pages = {};
  let collectTimer = null;

  const readPages = () => {
    try {
      const stored = window.sessionStorage.getItem(DATA_USAGE_STORAGE_KEY);
      if (!stored) return;
      const parsed = JSON.parse(stored);
      if (
        parsed?.version === 1 &&
        parsed.pages &&
        typeof parsed.pages === "object" &&
        !Array.isArray(parsed.pages)
      ) {
        pages = parsed.pages;
      }
    } catch (e) {}
  };

  const savePages = () => {
    try {
      window.sessionStorage.setItem(
        DATA_USAGE_STORAGE_KEY,
        JSON.stringify({ version: 1, pages }),
      );
    } catch (e) {}
  };

  const getPagePath = () =>
    (window.location?.pathname || "/").replace(/\.html$/, "");

  const getCategory = (entry) => {
    const type = entry.initiatorType || "";
    const name = typeof entry.name === "string" ? entry.name : "";
    if (type === "fetch" || type === "xmlhttprequest") return "api";
    if (type === "script") return "script";
    if (type === "img" || type === "image") return "image";
    if (
      type === "css" ||
      (type === "link" && /\.css(?:$|\?)/.test(name))
    )
      return "styles";
    if (type === "font" || /\.(?:woff2?|ttf|otf)(?:$|\?)/.test(name))
      return "fonts";
    if (type === "beacon") return "beacon";
    if (type === "navigation") return "document";
    return "other";
  };

  const getSize = (entry) => {
    const transferSize = Number(entry.transferSize);
    if (transferSize > 0) return { bytes: transferSize, known: true };
    const encodedBodySize = Number(entry.encodedBodySize);
    if (encodedBodySize > 0) return { bytes: encodedBodySize, known: true };
    return { bytes: 0, known: false };
  };

  const addEntry = (page, entry, categoryOverride = null) => {
    const category = categoryOverride || getCategory(entry);
    if (!page.categories[category]) {
      page.categories[category] = { bytes: 0, count: 0, unknownCount: 0 };
    }
    const size = getSize(entry);
    page.categories[category].bytes += size.bytes;
    page.categories[category].count += 1;
    page.totalBytes += size.bytes;
    page.resourceCount += 1;
    if (!size.known) {
      page.categories[category].unknownCount += 1;
      page.unknownCount += 1;
    }
  };

  const collectPage = () => {
    const perf = window.performance;
    if (!perf || typeof perf.getEntriesByType !== "function") return;
    const page = {
      path: getPagePath(),
      collectedAt: Date.now(),
      totalBytes: 0,
      resourceCount: 0,
      unknownCount: 0,
      categories: {},
    };
    const navigationEntries = perf.getEntriesByType("navigation") || [];
    if (navigationEntries[0]) {
      addEntry(page, navigationEntries[0], "document");
    }
    const resources = perf.getEntriesByType("resource") || [];
    resources.forEach((entry) => addEntry(page, entry));
    pages[page.path] = page;
    savePages();
  };

  const getSessionUsage = () => {
    readPages();
    collectPage();
    const result = {
      totalBytes: 0,
      resourceCount: 0,
      unknownCount: 0,
      pageCount: 0,
      categories: {},
      lastUpdated: 0,
    };
    Object.values(pages).forEach((page) => {
      result.pageCount += 1;
      result.totalBytes += Number(page.totalBytes) || 0;
      result.resourceCount += Number(page.resourceCount) || 0;
      result.unknownCount += Number(page.unknownCount) || 0;
      result.lastUpdated = Math.max(
        result.lastUpdated,
        Number(page.collectedAt) || 0,
      );
      Object.entries(page.categories || {}).forEach(([category, value]) => {
        if (!result.categories[category]) {
          result.categories[category] = {
            bytes: 0,
            count: 0,
            unknownCount: 0,
          };
        }
        result.categories[category].bytes += Number(value.bytes) || 0;
        result.categories[category].count += Number(value.count) || 0;
        result.categories[category].unknownCount +=
          Number(value.unknownCount) || 0;
      });
    });
    return result;
  };

  const getConnectionInfo = () => {
    const connection =
      window.navigator?.connection ||
      window.navigator?.mozConnection ||
      window.navigator?.webkitConnection;
    if (!connection) return null;
    return {
      effectiveType: connection.effectiveType || null,
      downlink:
        typeof connection.downlink === "number" ? connection.downlink : null,
      saveData: connection.saveData === true,
    };
  };

  window.dataUsageTracker = {
    refresh: getSessionUsage,
    getConnectionInfo,
  };

  readPages();
  collectPage();
  window.addEventListener("load", collectPage);
  window.addEventListener("pageshow", collectPage);

  if (typeof window.PerformanceObserver === "function") {
    try {
      const observer = new window.PerformanceObserver(() => {
        clearTimeout(collectTimer);
        collectTimer = setTimeout(collectPage, 250);
      });
      observer.observe({ type: "resource", buffered: true });
    } catch (e) {}
  }
}
