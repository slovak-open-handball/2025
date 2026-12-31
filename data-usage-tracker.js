import {
  doc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import {
  getDayKey,
  getNextMidnightDelay,
  getStartOfDay,
} from "./data-usage-utils.js";

const DATA_USAGE_STATE_PREFIX = "soh_data_usage_state_v2_";
const DATA_USAGE_TAB_KEY = "soh_data_usage_tab_id_v2";
const DATA_USAGE_THROTTLE_PREFIX = "soh_data_usage_throttle_v2_";
const DATA_USAGE_PERSIST_INTERVAL_MS = 60 * 60 * 1000;
const DATA_USAGE_MAX_DAILY_WRITES = 24;
const DATA_USAGE_RETRY_INTERVAL_MS = 5 * 60 * 1000;
const DATA_USAGE_MAX_RETRY_INTERVAL_MS = 60 * 60 * 1000;
const DATA_USAGE_STATE_SAVE_DELAY_MS = 250;
const DATA_USAGE_PENDING_DAYS = 35;

if (!window.dataUsageTracker) {
  let stateCacheKey = null;
  let stateCache = null;
  let stateSaveTimer = null;
  let collectTimer = null;
  let persistTimer = null;
  let persistTimerDue = null;
  let persistPromise = null;
  let forcePersistRequested = false;
  let persistenceFailed = false;
  let persistenceFailures = 0;
  let retryAt = 0;
  let pageInstanceId = null;
  let midnightTimer = null;
  let memoryThrottle = { day: "", lastAt: 0, count: 0 };
  const fallbackTabId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const asNumber = (value) => {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : 0;
  };

  const createPending = () => ({
    totalBytes: 0,
    resourceCount: 0,
    unknownCount: 0,
    pageCount: 0,
    categories: {},
    lastUpdated: 0,
  });

  const createState = () => ({
    version: 2,
    page: null,
    pending: {},
    totals: {},
  });

  const normalizeCategories = (categories) => {
    const result = {};
    Object.entries(
      categories && typeof categories === "object" ? categories : {},
    ).forEach(([name, value]) => {
      result[name] = {
        bytes: asNumber(value?.bytes),
        count: asNumber(value?.count),
        unknownCount: asNumber(value?.unknownCount),
      };
    });
    return result;
  };

  const normalizePending = (value) => {
    const pending = createPending();
    if (!value || typeof value !== "object") return pending;
    pending.totalBytes = asNumber(value.totalBytes);
    pending.resourceCount = asNumber(value.resourceCount);
    pending.unknownCount = asNumber(value.unknownCount);
    pending.pageCount = asNumber(value.pageCount);
    pending.categories = normalizeCategories(value.categories);
    pending.lastUpdated = asNumber(value.lastUpdated);
    return pending;
  };

  const normalizePage = (value) => {
    if (!value || typeof value !== "object") return null;
    return {
      key: typeof value.key === "string" ? value.key : "",
      path: typeof value.path === "string" ? value.path : "",
      day: typeof value.day === "string" ? value.day : "",
      instanceId:
        typeof value.instanceId === "string" ? value.instanceId : "",
      collectedAt: asNumber(value.collectedAt),
      totalBytes: asNumber(value.totalBytes),
      resourceCount: asNumber(value.resourceCount),
      unknownCount: asNumber(value.unknownCount),
      categories: normalizeCategories(value.categories),
    };
  };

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

  const getContext = () => {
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
    const uid = user.uid;
    const tabId = getTabId();
    return {
      db,
      uid,
      tabId,
      stateKey: `${DATA_USAGE_STATE_PREFIX}${uid}_${tabId}`,
      throttleKey: `${DATA_USAGE_THROTTLE_PREFIX}${uid}`,
    };
  };

  const readState = (context) => {
    try {
      const parsed = JSON.parse(
        window.localStorage.getItem(context.stateKey),
      );
      if (parsed?.version !== 2) return createState();
      const state = createState();
      state.page = normalizePage(parsed.page);
      Object.entries(
        parsed.pending && typeof parsed.pending === "object"
          ? parsed.pending
          : {},
      ).forEach(([day, value]) => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
          state.pending[day] = normalizePending(value);
        }
      });
      Object.entries(
        parsed.totals && typeof parsed.totals === "object"
          ? parsed.totals
          : {},
      ).forEach(([day, value]) => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
          state.totals[day] = normalizePending(value);
        }
      });
      return state;
    } catch (e) {
      return createState();
    }
  };

  const getState = (context) => {
    if (stateCacheKey !== context.stateKey) {
      stateCacheKey = context.stateKey;
      stateCache = readState(context);
    }
    return stateCache;
  };

  const saveState = (context, state) => {
    try {
      window.localStorage.setItem(context.stateKey, JSON.stringify(state));
    } catch (e) {}
  };

  const scheduleStateSave = (context) => {
    const state = getState(context);
    clearTimeout(stateSaveTimer);
    stateSaveTimer = setTimeout(() => {
      stateSaveTimer = null;
      if (stateCacheKey === context.stateKey) {
        saveState(context, state);
      }
    }, DATA_USAGE_STATE_SAVE_DELAY_MS);
  };

  const flushStateSave = () => {
    clearTimeout(stateSaveTimer);
    stateSaveTimer = null;
    if (stateCacheKey) {
      saveState({ stateKey: stateCacheKey }, stateCache);
    }
  };

  const getPagePath = () =>
    (window.location?.pathname || "/").replace(/\.html$/, "");

  const getPageInstanceId = () => {
    if (!pageInstanceId) {
      const timeOrigin = window.performance?.timeOrigin || Date.now();
      const random = Math.random().toString(36).slice(2);
      pageInstanceId = `${String(timeOrigin).replace(/[^a-zA-Z0-9_-]/g, "_")}_${random}`;
    }
    return pageInstanceId;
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

  const createPageSnapshot = () => {
    const perf = window.performance;
    if (!perf || typeof perf.getEntriesByType !== "function") return null;
    const now = Date.now();
    const day = getDayKey(now);
    if (!day) return null;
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
      key: "",
      path: getPagePath(),
      day,
      instanceId: getPageInstanceId(),
      collectedAt: now,
      totalBytes: 0,
      resourceCount: 0,
      unknownCount: 0,
      categories: {},
    };
    page.key = `${page.instanceId}_${day}_${encodeURIComponent(page.path)}`;
    const navigationEntries = perf.getEntriesByType("navigation") || [];
    if (navigationEntries[0] && isFromCurrentDay(navigationEntries[0])) {
      addEntry(page, navigationEntries[0], "document");
    }
    const resources = perf.getEntriesByType("resource") || [];
    resources.forEach((entry) => {
      if (isFirebaseServiceResource(entry)) return;
      if (isFromCurrentDay(entry)) addEntry(page, entry);
    });
    return page;
  };

  const getDelta = (current, previous) => {
    const delta = {
      totalBytes: Math.max(
        0,
        asNumber(current.totalBytes) - asNumber(previous?.totalBytes),
      ),
      resourceCount: Math.max(
        0,
        asNumber(current.resourceCount) -
          asNumber(previous?.resourceCount),
      ),
      unknownCount: Math.max(
        0,
        asNumber(current.unknownCount) - asNumber(previous?.unknownCount),
      ),
      categories: {},
    };
    const names = new Set([
      ...Object.keys(current.categories || {}),
      ...Object.keys(previous?.categories || {}),
    ]);
    names.forEach((name) => {
      const currentCategory = current.categories?.[name] || {};
      const previousCategory = previous?.categories?.[name] || {};
      const categoryDelta = {
        bytes: Math.max(
          0,
          asNumber(currentCategory.bytes) -
            asNumber(previousCategory.bytes),
        ),
        count: Math.max(
          0,
          asNumber(currentCategory.count) -
            asNumber(previousCategory.count),
        ),
        unknownCount: Math.max(
          0,
          asNumber(currentCategory.unknownCount) -
            asNumber(previousCategory.unknownCount),
        ),
      };
      if (
        categoryDelta.bytes ||
        categoryDelta.count ||
        categoryDelta.unknownCount
      ) {
        delta.categories[name] = categoryDelta;
      }
    });
    return delta;
  };

  const addDelta = (pending, delta, pageCount, timestamp) => {
    pending.totalBytes += delta.totalBytes;
    pending.resourceCount += delta.resourceCount;
    pending.unknownCount += delta.unknownCount;
    pending.pageCount += pageCount;
    pending.lastUpdated = Math.max(pending.lastUpdated, timestamp);
    Object.entries(delta.categories).forEach(([name, value]) => {
      if (!pending.categories[name]) {
        pending.categories[name] = {
          bytes: 0,
          count: 0,
          unknownCount: 0,
        };
      }
      pending.categories[name].bytes += value.bytes;
      pending.categories[name].count += value.count;
      pending.categories[name].unknownCount += value.unknownCount;
    });
  };

  const hasPendingUsage = (pending) =>
    asNumber(pending?.totalBytes) > 0 ||
    asNumber(pending?.resourceCount) > 0 ||
    asNumber(pending?.unknownCount) > 0;

  const subtractPending = (pending, snapshot) => {
    ["totalBytes", "resourceCount", "unknownCount", "pageCount"].forEach(
      (field) => {
        pending[field] = Math.max(
          0,
          asNumber(pending[field]) - asNumber(snapshot[field]),
        );
      },
    );
    Object.keys(pending.categories).forEach((name) => {
      const current = pending.categories[name];
      const removed = snapshot.categories?.[name] || {};
      current.bytes = Math.max(
        0,
        asNumber(current.bytes) - asNumber(removed.bytes),
      );
      current.count = Math.max(
        0,
        asNumber(current.count) - asNumber(removed.count),
      );
      current.unknownCount = Math.max(
        0,
        asNumber(current.unknownCount) - asNumber(removed.unknownCount),
      );
      if (!current.bytes && !current.count && !current.unknownCount) {
        delete pending.categories[name];
      }
    });
  };

  const pruneState = (state) => {
    const cutoff = getDayKey(
      Date.now() - DATA_USAGE_PENDING_DAYS * 24 * 60 * 60 * 1000,
    );
    Object.keys(state.pending).forEach((day) => {
      if (day < cutoff && !hasPendingUsage(state.pending[day])) {
        delete state.pending[day];
      }
    });
    Object.keys(state.totals).forEach((day) => {
      if (day < cutoff) delete state.totals[day];
    });
  };

  const collectPage = () => {
    const context = getContext();
    if (!context) return null;
    const page = createPageSnapshot();
    if (!page) return null;
    const state = getState(context);
    const previous =
      state.page?.instanceId === page.instanceId &&
      state.page?.day === page.day
        ? state.page
        : null;
    const delta = getDelta(page, previous);
    const isNewPath =
      !previous || previous.path !== page.path || previous.day !== page.day;
    const pending = state.pending[page.day] || createPending();
    const totals = state.totals[page.day] || createPending();
    addDelta(pending, delta, isNewPath ? 1 : 0, page.collectedAt);
    addDelta(totals, delta, isNewPath ? 1 : 0, page.collectedAt);
    state.pending[page.day] = pending;
    state.totals[page.day] = totals;
    state.page = page;
    pruneState(state);
    scheduleStateSave(context);
    return state;
  };

  const getSessionUsage = () => {
    const context = getContext();
    if (!context) return createPending();
    const state = collectPage() || getState(context);
    return normalizePending(state.totals[getDayKey()] || createPending());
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

  const readThrottle = (context) => {
    try {
      const parsed = JSON.parse(
        window.localStorage.getItem(context.throttleKey),
      );
      if (parsed?.version === 2) {
        return {
          version: 2,
          day:
            typeof parsed.day === "string" ? parsed.day : getDayKey(),
          lastAt: asNumber(parsed.lastAt),
          count: asNumber(parsed.count),
        };
      }
    } catch (e) {}
    return { version: 2, day: getDayKey(), lastAt: 0, count: 0 };
  };

  const getThrottleForToday = (context) => {
    const today = getDayKey();
    const shared = readThrottle(context);
    const memory =
      memoryThrottle.day === today ? memoryThrottle : { lastAt: 0, count: 0 };
    const sharedToday = shared.day === today ? shared : { lastAt: 0, count: 0 };
    return {
      version: 2,
      day: today,
      lastAt: Math.max(sharedToday.lastAt, memory.lastAt),
      count: Math.max(sharedToday.count, memory.count),
    };
  };

  const writeThrottle = (context, value) => {
    memoryThrottle = value;
    try {
      window.localStorage.setItem(context.throttleKey, JSON.stringify(value));
    } catch (e) {}
  };

  const claimPersist = (context, now) => {
    const throttle = getThrottleForToday(context);
    if (throttle.count >= DATA_USAGE_MAX_DAILY_WRITES) return false;
    if (
      throttle.lastAt > 0 &&
      now - throttle.lastAt < DATA_USAGE_PERSIST_INTERVAL_MS
    ) {
      return false;
    }
    writeThrottle(context, {
      version: 2,
      day: getDayKey(now),
      lastAt: now,
      count: throttle.count + 1,
    });
    return true;
  };

  const recordPersistAttempt = (context, now, countAttempt = true) => {
    const throttle = getThrottleForToday(context);
    writeThrottle(context, {
      version: 2,
      day: getDayKey(now),
      lastAt: now,
      count: countAttempt ? throttle.count + 1 : throttle.count,
    });
  };

  const getLockKey = (context) => `${context.throttleKey}_lock`;

  const acquirePersistLock = (context) => {
    try {
      const now = Date.now();
      const existing = JSON.parse(
        window.localStorage.getItem(getLockKey(context)),
      );
      if (
        existing &&
        existing.owner !== context.tabId &&
        asNumber(existing.expiresAt) > now
      ) {
        return false;
      }
      window.localStorage.setItem(
        getLockKey(context),
        JSON.stringify({
          owner: context.tabId,
          expiresAt: now + 10000,
        }),
      );
      return true;
    } catch (e) {
      return true;
    }
  };

  const releasePersistLock = (context) => {
    try {
      const existing = JSON.parse(
        window.localStorage.getItem(getLockKey(context)),
      );
      if (existing?.owner === context.tabId) {
        window.localStorage.removeItem(getLockKey(context));
      }
    } catch (e) {}
  };

  const selectPendingDay = (state) =>
    Object.keys(state.pending)
      .filter((day) => hasPendingUsage(state.pending[day]))
      .sort()[0] || null;

  const buildWriteData = (day, snapshot, now) => {
    const data = {
      day,
      clientUpdatedAt: now,
      updatedAt: serverTimestamp(),
    };
    const addIncrement = (target, field, value) => {
      const number = asNumber(value);
      if (number > 0) target[field] = increment(number);
    };
    addIncrement(data, "totalBytes", snapshot.totalBytes);
    addIncrement(data, "resourceCount", snapshot.resourceCount);
    addIncrement(data, "unknownCount", snapshot.unknownCount);
    addIncrement(data, "pageCount", snapshot.pageCount);
    const categories = {};
    Object.entries(snapshot.categories || {}).forEach(([name, value]) => {
      const category = {};
      addIncrement(category, "bytes", value.bytes);
      addIncrement(category, "count", value.count);
      addIncrement(category, "unknownCount", value.unknownCount);
      if (Object.keys(category).length > 0) categories[name] = category;
    });
    if (Object.keys(categories).length > 0) data.categories = categories;
    return data;
  };

  const writeDailyUsage = async (context, day, snapshot, now) => {
    const reference = doc(
      context.db,
      "usersprivate",
      context.uid,
      "dataUsage",
      `day_${day}`,
    );
    const data = buildWriteData(day, snapshot, now);
    try {
      await updateDoc(reference, data);
    } catch (error) {
      const missingDocument =
        error?.code === "not-found" ||
        (typeof error?.message === "string" &&
          error.message.includes("No document to update"));
      if (!missingDocument) throw error;
      await setDoc(reference, data, { merge: true });
    }
  };

  const schedulePersist = () => {
    const context = getContext();
    const state = context ? getState(context) : null;
    const throttle = context ? getThrottleForToday(context) : null;
    if (
      !context ||
      !state ||
      !selectPendingDay(state) ||
      throttle.count >= DATA_USAGE_MAX_DAILY_WRITES
    ) {
      clearTimeout(persistTimer);
      persistTimer = null;
      persistTimerDue = null;
      return;
    }
    const now = Date.now();
    let earliest = now;
    if (throttle.lastAt > 0) {
      earliest = Math.max(
        earliest,
        throttle.lastAt + DATA_USAGE_PERSIST_INTERVAL_MS,
      );
    }
    if (retryAt > now) earliest = Math.max(earliest, retryAt);
    const delay = Math.max(0, earliest - now);
    const due = now + delay;
    if (
      persistTimer &&
      persistTimerDue !== null &&
      persistTimerDue <= due
    ) {
      return;
    }
    clearTimeout(persistTimer);
    persistTimerDue = due;
    persistTimer = setTimeout(() => {
      persistTimer = null;
      persistTimerDue = null;
      persistCurrentUserUsage();
    }, delay);
    if (
      typeof persistTimer === "object" &&
      typeof persistTimer.unref === "function"
    ) {
      persistTimer.unref();
    }
  };

  const persistCurrentUserUsage = async (options = {}) => {
    const force = options?.force === true;
    const context = getContext();
    if (!context) return null;
    if (persistPromise) {
      if (force) forcePersistRequested = true;
      return persistPromise;
    }
    collectPage();
    const state = getState(context);
    const day = selectPendingDay(state);
    if (!day) {
      schedulePersist();
      return null;
    }
    const now = Date.now();
    let lockAcquired = false;
    if (force) {
      recordPersistAttempt(context, now, false);
    } else {
      if (!acquirePersistLock(context)) {
        schedulePersist();
        return null;
      }
      lockAcquired = true;
      if (!claimPersist(context, now)) {
        releasePersistLock(context);
        schedulePersist();
        return null;
      }
    }
    const snapshot = normalizePending(state.pending[day]);
    persistPromise = (async () => {
      await Promise.resolve();
      try {
        const currentContext = getContext();
        if (!currentContext || currentContext.uid !== context.uid) {
          return null;
        }
        await writeDailyUsage(context, day, snapshot, now);
        subtractPending(state.pending[day], snapshot);
        persistenceFailed = false;
        persistenceFailures = 0;
        retryAt = 0;
        saveState(context, state);
        return true;
      } catch (e) {
        persistenceFailed = true;
        persistenceFailures += 1;
        retryAt =
          Date.now() +
          Math.min(
            DATA_USAGE_RETRY_INTERVAL_MS * 2 ** (persistenceFailures - 1),
            DATA_USAGE_MAX_RETRY_INTERVAL_MS,
          );
        return false;
      } finally {
        if (lockAcquired) releasePersistLock(context);
        persistPromise = null;
        if (forcePersistRequested) {
          forcePersistRequested = false;
          persistCurrentUserUsage({ force: true });
        } else {
          schedulePersist();
        }
      }
    })();
    return persistPromise;
  };

  const handleActivity = () => {
    collectPage();
    if (window.__dataUsageWritePending && getContext()) {
      window.__dataUsageWritePending = false;
      clearTimeout(persistTimer);
      persistTimer = null;
      persistTimerDue = null;
      persistCurrentUserUsage({ force: true });
      return;
    }
    schedulePersist();
  };

  window.dataUsageTracker = {
    refresh: getSessionUsage,
    getConnectionInfo,
    persist: async (options) => {
      collectPage();
      return persistCurrentUserUsage(options);
    },
    getPersistenceStatus: () => ({ failed: persistenceFailed }),
  };

  const scheduleMidnightReset = () => {
    clearTimeout(midnightTimer);
    midnightTimer = setTimeout(() => {
      if (!window.dataUsageTracker) return;
      handleActivity();
      scheduleMidnightReset();
    }, getNextMidnightDelay());
    if (
      typeof midnightTimer === "object" &&
      typeof midnightTimer.unref === "function"
    ) {
      midnightTimer.unref();
    }
  };

  handleActivity();
  if (window.__dataUsageWritePending && getContext()) {
    window.__dataUsageWritePending = false;
    clearTimeout(persistTimer);
    persistTimer = null;
    persistTimerDue = null;
    persistCurrentUserUsage({ force: true });
  }
  scheduleMidnightReset();
  window.addEventListener("load", handleActivity);
  window.addEventListener("pageshow", handleActivity);
  window.addEventListener("globalDataUpdated", (event) => {
    if (event.detail) {
      handleActivity();
    } else {
      flushStateSave();
      clearTimeout(persistTimer);
      persistTimer = null;
      persistTimerDue = null;
    }
  });
  window.addEventListener("pagehide", flushStateSave);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) flushStateSave();
  });

  if (typeof window.PerformanceObserver === "function") {
    try {
      const observer = new window.PerformanceObserver((list) => {
        if (list.getEntries().every(isFirebaseServiceResource)) return;
        clearTimeout(collectTimer);
        collectTimer = setTimeout(() => {
          collectTimer = null;
          handleActivity();
        }, 250);
      });
      observer.observe({ type: "resource", buffered: true });
    } catch (e) {}
  }
}
