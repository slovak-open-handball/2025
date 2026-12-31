import {
  doc,
  setDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import {
  getDayKey,
  getNextMidnightDelay,
  getStartOfDay,
} from "./data-usage-utils.js";

const DATA_USAGE_STORAGE_KEY = "soh_data_usage_session_v1";
const DATA_USAGE_TAB_KEY = "soh_data_usage_tab_id";

if (!window.dataUsageTracker) {
  let pages = {};
  let collectTimer = null;
  let persistenceFailed = false;
  let pageInstanceId = null;
  let pageInstanceDay = null;
  let midnightTimer = null;
  let fallbackTabId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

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

  const getPageInstanceId = () => {
    if (!pageInstanceId) {
      const timeOrigin = window.performance?.timeOrigin || Date.now();
      pageInstanceId = String(timeOrigin).replace(/[^a-zA-Z0-9_-]/g, "_");
      pageInstanceDay = getDayKey(timeOrigin);
    }
    return pageInstanceId;
  };

  const getStoredPageDay = (page) =>
    page.day || (page.collectedAt ? getDayKey(page.collectedAt) : "");

  const getTabId = () => {
    try {
      const existing = window.sessionStorage.getItem(DATA_USAGE_TAB_KEY);
      if (existing) return existing;
      const id =
        window.crypto?.randomUUID?.() ||
        `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      window.sessionStorage.setItem(DATA_USAGE_TAB_KEY, id);
      return id;
    } catch (e) {
      return fallbackTabId;
    }
  };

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

  const isFirebaseServiceResource = (entry) => {
    const name = typeof entry?.name === "string" ? entry.name : "";
    return [
      "firestore.googleapis.com",
      "firebaseinstallations.googleapis.com",
      "identitytoolkit.googleapis.com",
      "securetoken.googleapis.com",
    ].some((host) => name.includes(`//${host}/`));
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
    const now = Date.now();
    const day = getDayKey(now);
    const dayStart = getStartOfDay(now);
    const timeOrigin = Number(perf.timeOrigin);
    const isFromCurrentDay = (entry) => {
      const startTime = Number(entry?.startTime);
      if (
        !Number.isFinite(startTime) ||
        !Number.isFinite(timeOrigin) ||
        timeOrigin <= 0
      ) {
        return true;
      }
      return timeOrigin + startTime >= dayStart;
    };
    const page = {
      path: getPagePath(),
      day,
      collectedAt: now,
      totalBytes: 0,
      resourceCount: 0,
      unknownCount: 0,
      categories: {},
    };
    const navigationEntries = perf.getEntriesByType("navigation") || [];
    if (navigationEntries[0] && isFromCurrentDay(navigationEntries[0])) {
      addEntry(page, navigationEntries[0], "document");
    }
    const resources = perf.getEntriesByType("resource") || [];
    resources.forEach((entry) => {
      if (isFirebaseServiceResource(entry)) return;
      if (isFromCurrentDay(entry)) addEntry(page, entry);
    });
    Object.keys(pages).forEach((path) => {
      if (getStoredPageDay(pages[path]) !== day) delete pages[path];
    });
    pages[page.path] = page;
    savePages();
  };

  const persistCurrentUserUsage = async () => {
    const db = window.db;
    const user = window.auth?.currentUser;
    const profile = window.globalUserProfileData;
    if (
      !db ||
      !user?.uid ||
      window.isLoggingOut === true ||
      !profile ||
      profile.approved !== true ||
      profile.role === "anonymous" ||
      (profile.id && profile.id !== user.uid)
    ) {
      return null;
    }
    try {
      const path = getPagePath();
      const currentDay = getDayKey();
      if (!pages[path] || getStoredPageDay(pages[path]) !== currentDay) {
        collectPage();
      }
      const page = pages[path];
      if (!page || getStoredPageDay(page) !== currentDay) return null;
      const tabId = getTabId();
      const instanceId = getPageInstanceId();
      const documentDay = getStoredPageDay(page) || currentDay;
      const daySuffix =
        documentDay === pageInstanceDay ? "" : `_day_${documentDay}`;
      const documentId = `session_${tabId}_time_${instanceId}${daySuffix}_page_${encodeURIComponent(page.path).replace(/%/g, "_")}`;
      await setDoc(
        doc(db, "usersprivate", user.uid, "dataUsage", documentId),
        {
          path: page.path,
          day: documentDay,
          sessionId: tabId,
          pageInstanceId: instanceId,
          totalBytes: page.totalBytes,
          resourceCount: page.resourceCount,
          unknownCount: page.unknownCount,
          categories: page.categories,
          clientUpdatedAt: page.collectedAt,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      persistenceFailed = false;
      return true;
    } catch (e) {
      persistenceFailed = true;
      return false;
    }
  };

  const collectAndPersist = () => {
    collectPage();
    persistCurrentUserUsage();
  };

  const getSessionUsage = () => {
    readPages();
    collectPage();
    const currentDay = getDayKey();
    const result = {
      totalBytes: 0,
      resourceCount: 0,
      unknownCount: 0,
      pageCount: 0,
      categories: {},
      lastUpdated: 0,
    };
    Object.values(pages).forEach((page) => {
      if (getStoredPageDay(page) !== currentDay) return;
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
    persist: async () => {
      collectPage();
      return persistCurrentUserUsage();
    },
    getPersistenceStatus: () => ({ failed: persistenceFailed }),
  };

  const scheduleMidnightReset = () => {
    clearTimeout(midnightTimer);
    midnightTimer = setTimeout(() => {
      if (!window.dataUsageTracker) return;
      collectAndPersist();
      scheduleMidnightReset();
    }, getNextMidnightDelay());
    if (
      typeof midnightTimer === "object" &&
      typeof midnightTimer.unref === "function"
    ) {
      midnightTimer.unref();
    }
  };

  readPages();
  collectAndPersist();
  scheduleMidnightReset();
  window.addEventListener("load", collectAndPersist);
  window.addEventListener("pageshow", collectAndPersist);
  window.addEventListener("globalDataUpdated", (event) => {
    if (event.detail) collectAndPersist();
  });

  if (typeof window.PerformanceObserver === "function") {
    try {
      const observer = new window.PerformanceObserver((list) => {
        if (list.getEntries().every(isFirebaseServiceResource)) return;
        clearTimeout(collectTimer);
        collectTimer = setTimeout(collectAndPersist, 250);
      });
      observer.observe({ type: "resource", buffered: true });
    } catch (e) {}
  }
}
