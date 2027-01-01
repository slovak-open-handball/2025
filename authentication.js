import "./data-usage-tracker.js";

import "./modal-close.js";

window.isGlobalAuthReady = false;
window.globalUserProfileData = null;
window.auth = null;
window.db = null;
window.showGlobalNotification = null;
window.reauthenticateWithCredential = null;
window.as = null;
window.EmailAuthProvider = null;
window.verifyBeforeUpdateEmail = null;
window.isRegisteringAdmin = false;
window.isRegisteringHostel = false;
const detectDeviceInfo = () => {
  const ua = navigator.userAgent || "";
  const platform = navigator.platform || "";
  const touchPoints = navigator.maxTouchPoints || 0;
  const screenW = window.screen?.width || 0;
  const screenH = window.screen?.height || 0;
  const viewportW = window.innerWidth || 0;
  const viewportH = window.innerHeight || 0;
  const pixelRatio = window.devicePixelRatio || 1;
  let deviceType = "desktop";
  const isMobileUA =
    /Android|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const isTabletUA = /iPad|Android(?!.*Mobile)|Tablet|PlayBook|Silk/i.test(ua);
  const isIPadOS = /Macintosh/i.test(ua) && touchPoints > 1;
  if (isIPadOS || isTabletUA) {
    deviceType = "tablet";
  } else if (isMobileUA) {
    deviceType = "mobile";
  }
  let os = "Neznámy";
  if (/Windows NT 10/i.test(ua)) os = "Windows 10/11";
  else if (/Windows NT 6\.3/i.test(ua)) os = "Windows 8.1";
  else if (/Windows NT 6\.2/i.test(ua)) os = "Windows 8";
  else if (/Windows NT 6\.1/i.test(ua)) os = "Windows 7";
  else if (/Windows/i.test(ua)) os = "Windows (iný)";
  else if (/Android/i.test(ua)) {
    const m = ua.match(/Android\s([\d.]+)/);
    os = m ? `Android ${m[1]}` : "Android";
  } else if (/iPhone|iPad|iPod/i.test(ua) || isIPadOS) {
    const m = ua.match(/OS\s([\d_]+)/);
    os = m ? `iOS/iPadOS ${m[1].replace(/_/g, ".")}` : "iOS/iPadOS";
  } else if (/Mac OS X/i.test(ua)) {
    const m = ua.match(/Mac OS X\s([\d_.]+)/);
    os = m ? `macOS ${m[1].replace(/_/g, ".")}` : "macOS";
  } else if (/CrOS/i.test(ua)) os = "ChromeOS";
  else if (/Linux/i.test(ua)) os = "Linux";
  let browser = "Neznámy";
  if (/Edg\//i.test(ua)) {
    const m = ua.match(/Edg\/([\d.]+)/);
    browser = `Edge ${m ? m[1] : ""}`.trim();
  } else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) {
    const m = ua.match(/OPR\/([\d.]+)/);
    browser = `Opera ${m ? m[1] : ""}`.trim();
  } else if (/Firefox\//i.test(ua)) {
    const m = ua.match(/Firefox\/([\d.]+)/);
    browser = `Firefox ${m ? m[1] : ""}`.trim();
  } else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua) && !/OPR\//i.test(ua)) {
    const m = ua.match(/Chrome\/([\d.]+)/);
    browser = `Chrome ${m ? m[1] : ""}`.trim();
  } else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) {
    const m = ua.match(/Version\/([\d.]+)/);
    browser = `Safari ${m ? m[1] : ""}`.trim();
  } else if (/SamsungBrowser/i.test(ua)) {
    const m = ua.match(/SamsungBrowser\/([\d.]+)/);
    browser = `Samsung Internet ${m ? m[1] : ""}`.trim();
  }
  const orientation = viewportW > viewportH ? "landscape" : "portrait";
  const hasTouch = touchPoints > 0 || "ontouchstart" in window;
  const hasMouse = window.matchMedia?.("(pointer: fine)")?.matches ?? false;
  return {
    deviceType,
    os,
    browser,
    platform,
    hasTouch,
    hasMouse,
    orientation,
    screen: `${screenW}x${screenH}`,
    viewport: `${viewportW}x${viewportH}`,
    pixelRatio,
    userAgent: ua,
  };
};
const logDeviceInfo = () => {
  const info = detectDeviceInfo();
  const emoji =
    info.deviceType === "mobile"
      ? "📱"
      : info.deviceType === "tablet"
        ? "💻"
        : "🖥️";
  window.deviceInfo = info;
  return info;
};
const setupDeviceInfoWatcher = () => {
  let resizeTimer = null;
  const debouncedResize = () => {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => logDeviceInfo(), 300);
  };
  window.addEventListener("resize", debouncedResize);
  window.addEventListener("orientationchange", () => {
    setTimeout(() => logDeviceInfo(), 300);
  });
  if (window.matchMedia) {
    const dprQuery = window.matchMedia(
      `(resolution: ${window.devicePixelRatio}dppx)`,
    );
    const dprListener = () => {
      logDeviceInfo();
      dprQuery.removeEventListener?.("change", dprListener);
      setupDeviceInfoWatcher._dpr = null;
      attachDprListener();
    };
    const attachDprListener = () => {
      const q = window.matchMedia(
        `(resolution: ${window.devicePixelRatio}dppx)`,
      );
      q.addEventListener?.("change", dprListener);
    };
    attachDprListener();
    const orientQuery = window.matchMedia("(orientation: portrait)");
    orientQuery.addEventListener?.("change", () => {
      logDeviceInfo();
    });
    const pointerQuery = window.matchMedia("(pointer: fine)");
    pointerQuery.addEventListener?.("change", () => {
      logDeviceInfo();
    });
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      logDeviceInfo();
    }
  });
  document.addEventListener("fullscreenchange", () => {
    logDeviceInfo();
  });
  if (window.screen?.addEventListener) {
    window.screen.addEventListener("change", () => {
      logDeviceInfo();
    });
  }
};
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signOut,
  signInWithEmailAndPassword,
  reauthenticateWithCredential,
  updateEmail,
  EmailAuthProvider,
  verifyBeforeUpdateEmail,
  applyActionCode,
  checkActionCode,
  verifyPasswordResetCode,
  confirmPasswordReset,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  onSnapshot,
  collection,
  getDocs,
  query,
  where,
  updateDoc,
  setDoc,
  arrayUnion,
  arrayRemove,
  serverTimestamp,
  deleteField,
} from "./firestore.js";
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app-check.js";
import { _a1, _a2 } from "./z.js";
const GOOGLE_APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbx7_Bz9yEKegZpq5oFb_HohifBGr12DbW5XaEQP2IsyFafuQk1JSovr4325KjSGwg/exec";
let app;
let db;
let auth;
let _ac;
let pageVisibilityCache = null;
let pageVisibilityCacheTime = null;
const PAGE_VISIBILITY_CACHE_TTL = 60000;
let pageVisibilityUnsubscribe = null;
let pageAccommodationUnsubscribe = null;
let currentPageVisibilityListenerActive = false;
let registrationLogoutTimeout = null;
const appId = typeof __app_id !== "undefined" ? __app_id : "default-app-id";
const initialAuthToken =
  typeof __initial_auth_token !== "undefined" ? __initial_auth_token : null;
const getFileNameFromPath = (path) => {
  if (!path || path === "/" || /^\/\d{4}\/?$/.test(path)) {
    return "index";
  }
  const parts = path.split("/").filter(Boolean);
  const fileName = parts[parts.length - 1] || "";
  return fileName.replace(/\.html$/, "");
};
const isReallyLoggedIn = () => {
  if (!window.globalUserProfileData) return false;
  if (window.isAnonymousUser === true) return false;
  if (window.globalUserProfileData.role === "anonymous") return false;
  return true;
};
const isGuestOnlyPage = () => {
  if (!isHtmlPage()) {
    return false;
  }
  const currentPath = window.location.pathname;
  const fileName = getFileNameFromPath(currentPath);
  const result = guestOnlyPages.includes(fileName);
  return result;
};
const hasAccessToPage = (userRole, currentPage) => {
  if (!userRole || !currentPage) return false;
  if (!roleAccess[userRole]) {
    return false;
  }
  const allowedPages = roleAccess[userRole];
  const hasAccess = allowedPages.includes(currentPage);
  return hasAccess;
};
const _g = () => {
  const s = _d(_a2);
  if (!s) {
    return null;
  }
  return s;
};
const isOnLoginPage = () => {
  if (!isHtmlPage()) {
    return false;
  }
  const currentPath = window.location.pathname;
  const fileName = getFileNameFromPath(currentPath);
  const result = fileName === "login";
  return result;
};
const getPostLoginRedirectPath = (userProfileData) => {
  const params = new URLSearchParams(window.location.search);
  const requestedPage =
    params.get("redirect") || window.location.hash.replace(/^#/, "");
  const page = requestedPage ? requestedPage.replace(/\.html$/, "") : "";
  if (
    !page.startsWith("logged-in-") ||
    !/^[a-z0-9-]+$/.test(page)
  ) {
    if (userProfileData?.role === "hall") {
      return `${appBasePath}/logged-in-matches-hall`;
    }
    return `${appBasePath}/logged-in-my-data`;
  }
  return `${appBasePath}/${page}`;
};
let sessionIdCache = null;
const getSessionId = () => {
  if (sessionIdCache) return sessionIdCache;
  try {
    const stored = localStorage.getItem("soh_session_id");
    if (stored) {
      sessionIdCache = stored;
      return sessionIdCache;
    }
  } catch (e) {}
  sessionIdCache =
    window.crypto?.randomUUID?.() ||
    `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  try {
    localStorage.setItem("soh_session_id", sessionIdCache);
  } catch (e) {}
  return sessionIdCache;
};
window.getSessionId = getSessionId;
const ensureActiveSession = async (user) => {
  if (!user || !db || window.isLoggingOut) return;
  const userRef = doc(db, "users", user.uid);
  try {
    const snapshot = await getDoc(userRef);
    if (window.isLoggingOut || auth.currentUser?.uid !== user.uid) return;
    const data = snapshot.exists() ? snapshot.data() : {};
    if (data.remoteLogoutAt) return;
    const sessionId = getSessionId();
    if (
      Array.isArray(data.activeSessionIds) &&
      data.activeSessionIds.includes(sessionId)
    )
      return;
    await setDoc(
      userRef,
      {
        activeSessionIds: arrayUnion(sessionId),
      },
      { merge: true },
    );
  } catch (e) {}
};
const recordLogin = async (user) => {
  if (!user || !db || window.isLoggingOut) return;
  const sessionId = getSessionId();
  try {
    await setDoc(
      doc(db, "users", user.uid),
      {
        lastLoginAt: serverTimestamp(),
        remoteLogoutAt: deleteField(),
        activeSessionIds: arrayUnion(sessionId),
      },
      { merge: true },
    );
  } catch (e) {}
};
const isPageVisibleInSettings = async (pageId) => {
  if (isReallyLoggedIn() && window.globalUserProfileData?.role === "admin") {
    return true;
  }
  const settings = await loadPageVisibilitySettings();
  if (!settings) {
    return false;
  }
  if (pageId === "tables") {
    return settings["matches"] !== undefined ? settings["matches"] : false;
  }
  if (pageId === "teams") {
    return settings["teams-in-groups"] !== undefined
      ? settings["teams-in-groups"]
      : false;
  }
  if (pageId === "statistics") {
    return settings["rosters"] !== undefined ? settings["rosters"] : false;
  }
  if (pageId === "catering" || pageId === "transport") {
    return settings[pageId] !== undefined ? settings[pageId] : false;
  }
  if (settings[pageId] === undefined) {
    return false;
  }
  const isVisible = settings[pageId];
  return isVisible;
};
const checkRegistrationTimer = (userProfileData) => {
  if (registrationLogoutTimeout) {
    clearTimeout(registrationLogoutTimeout);
    registrationLogoutTimeout = null;
  }
  if (!isOnRegistrationPage()) {
    return;
  }
  if (!userProfileData || !userProfileData.registrationDate) {
    return;
  }
  let registrationTimestamp;
  if (userProfileData.registrationDate.seconds) {
    registrationTimestamp = userProfileData.registrationDate.seconds * 1000;
  } else if (typeof userProfileData.registrationDate === "number") {
    registrationTimestamp = userProfileData.registrationDate;
  } else {
    return;
  }
  const currentTime = Date.now();
  const expiryTime = registrationTimestamp + 20000;
  const timeUntilExpiry = expiryTime - currentTime;
  if (timeUntilExpiry > 0) {
    registrationLogoutTimeout = setTimeout(async () => {
      try {
        const currentUser = auth.currentUser;
        await recordLogout(currentUser);
        await signOut(auth);
        window.globalUserProfileData = null;
        window.dispatchEvent(
          new CustomEvent("globalDataUpdated", {
            detail: null,
          }),
        );
        window.location.href = `${appBasePath}/login?status=registration_expired`;
      } catch (error) {
        window.location.href = `${appBasePath}/login`;
      }
    }, timeUntilExpiry);
  } else {
    if (isOnRegistrationPage()) {
      const targetPath = `${appBasePath}/logged-in-my-data`;
      window.location.href = targetPath;
    }
  }
};
const isOnRegistrationPage = () => {
  if (!isHtmlPage()) {
    return false;
  }
  const currentPath = window.location.pathname;
  const fileName = getFileNameFromPath(currentPath);
  const registrationPages = [
    "register",
    "admin-register",
    "hostel-register",
    "volunteer-register",
  ];
  const result = registrationPages.includes(fileName);
  return result;
};
const loadPageVisibilitySettings = async () => {
  if (!db) return null;
  const now = Date.now();
  if (
    pageVisibilityCache &&
    pageVisibilityCacheTime &&
    now - pageVisibilityCacheTime < PAGE_VISIBILITY_CACHE_TTL
  ) {
    return pageVisibilityCache;
  }
  try {
    const pagesRef = collection(db, "pages");
    const pagesSnapshot = await getDocs(pagesRef);
    const visibilitySettings = {};
    let matchesVisible = false;
    let teamsInGroupsVisible = false;
    let rostersVisible = false;
    let cateringVisible = false;
    let transportVisible = false;
    pagesSnapshot.forEach((doc) => {
      const data = doc.data();
      if (data.visible === false) {
        visibilitySettings[doc.id] = false;
        if (doc.id === "matches") {
          matchesVisible = false;
        }
        if (doc.id === "teams-in-groups") {
          teamsInGroupsVisible = false;
        }
        if (doc.id === "rosters") {
          rostersVisible = false;
        }
        if (doc.id === "catering") {
          cateringVisible = false;
        }
        if (doc.id === "transport") {
          transportVisible = false;
        }
      } else if (data.visible === true) {
        visibilitySettings[doc.id] = true;
        if (doc.id === "matches") {
          matchesVisible = true;
        }
        if (doc.id === "teams-in-groups") {
          teamsInGroupsVisible = true;
        }
        if (doc.id === "rosters") {
          rostersVisible = true;
        }
        if (doc.id === "catering") {
          cateringVisible = true;
        }
        if (doc.id === "transport") {
          transportVisible = true;
        }
      }
    });
    const accommodationSnapshot = await getDoc(
      doc(db, "settings", "accommodation"),
    );
    const accommodationData = accommodationSnapshot.exists()
      ? accommodationSnapshot.data()
      : {};
    const accommodationTypes = accommodationData.types;
    const accommodationIsPublic =
      Array.isArray(accommodationTypes) && accommodationTypes.length > 0
        ? accommodationTypes.every((type) => type && type.isPublic === true)
        : accommodationData.isPublic === true;
    visibilitySettings["accommodation"] = accommodationIsPublic;
    visibilitySettings["tables"] = matchesVisible;
    visibilitySettings["teams"] = teamsInGroupsVisible;
    visibilitySettings["statistics"] = rostersVisible;
    visibilitySettings["catering"] = cateringVisible;
    visibilitySettings["transport"] = transportVisible;
    pageVisibilityCache = visibilitySettings;
    pageVisibilityCacheTime = now;
    return visibilitySettings;
  } catch (error) {
    return null;
  }
};
const isHtmlPage = () => {
  const currentPath = window.location.pathname;
  return currentPath.includes("");
};
const recordLogout = async (user) => {
  if (!user || !db) return;
  const sessionId = getSessionId();
  try {
    await setDoc(
      doc(db, "users", user.uid),
      {
        lastLogoutAt: serverTimestamp(),
        activeSessionIds: arrayRemove(sessionId),
      },
      { merge: true },
    );
  } catch (e) {}
};
const isPrivatePage = () => {
  return !isPublicPage();
};
const isAppCheckSupported = () => {
  try {
    return typeof window !== "undefined" && typeof localStorage !== "undefined";
  } catch (e) {
    return false;
  }
};
const setupPageVisibilityListener = () => {
  if (!db) {
    return;
  }
  if (pageVisibilityUnsubscribe) {
    pageVisibilityUnsubscribe();
    pageVisibilityUnsubscribe = null;
    currentPageVisibilityListenerActive = false;
  }
  if (pageAccommodationUnsubscribe) {
    pageAccommodationUnsubscribe();
    pageAccommodationUnsubscribe = null;
  }
  const pagesRef = collection(db, "pages");
  pageVisibilityUnsubscribe = onSnapshot(
    pagesRef,
    (snapshot) => {
      const visibilitySettings = {};
      let matchesVisible = false;
      let teamsInGroupsVisible = false;
      let rostersVisible = false;
      let cateringVisible = false;
      let transportVisible = false;
      snapshot.forEach((doc) => {
        const data = doc.data();
        if (data.visible === false) {
          visibilitySettings[doc.id] = false;
          if (doc.id === "matches") {
            matchesVisible = false;
          }
          if (doc.id === "teams-in-groups") {
            teamsInGroupsVisible = false;
          }
          if (doc.id === "rosters") {
            rostersVisible = false;
          }
          if (doc.id === "catering") {
            cateringVisible = false;
          }
          if (doc.id === "transport") {
            transportVisible = false;
          }
        } else if (data.visible === true) {
          visibilitySettings[doc.id] = true;
          if (doc.id === "matches") {
            matchesVisible = true;
          }
          if (doc.id === "teams-in-groups") {
            teamsInGroupsVisible = true;
          }
          if (doc.id === "rosters") {
            rostersVisible = true;
          }
          if (doc.id === "catering") {
            cateringVisible = true;
          }
          if (doc.id === "transport") {
            transportVisible = true;
          }
        }
      });
      visibilitySettings["tables"] = matchesVisible;
      visibilitySettings["teams"] = teamsInGroupsVisible;
      visibilitySettings["statistics"] = rostersVisible;
      visibilitySettings["catering"] = cateringVisible;
      visibilitySettings["transport"] = transportVisible;
      pageVisibilityCache = null;
      pageVisibilityCacheTime = null;
      checkCurrentPageVisibility();
    },
    (error) => {},
  );
  pageAccommodationUnsubscribe = onSnapshot(
    doc(db, "settings", "accommodation"),
    () => {
      pageVisibilityCache = null;
      pageVisibilityCacheTime = null;
      checkCurrentPageVisibility();
    },
    (error) => {},
  );
  currentPageVisibilityListenerActive = true;
};
const getAppBasePath = () => {
  const appYearMatch = appId.match(/(\d{4})/);
  const appYear = appYearMatch ? appYearMatch[1] : "2025";
  return `/${appYear}`;
};
const _d = (x) => {
  try {
    return atob(x);
  } catch (e) {
    return null;
  }
};
window.recaptchaSiteKey = _g();
const checkPageVisibilityForUser = async (pageName, userProfileData) => {
  if (
    userProfileData &&
    userProfileData.role === "admin" &&
    !["admin-register", "hostel-register", "volunteer-register"].includes(pageName)
  ) {
    return true;
  }
  const settings = await loadPageVisibilitySettings();
  if (!settings) {
    return false;
  }
  const pageId = pageName.replace("", "");
  let isVisible;
  if (pageId === "tables") {
    isVisible = settings["matches"] !== undefined ? settings["matches"] : false;
  } else if (pageId === "teams") {
    isVisible =
      settings["teams-in-groups"] !== undefined
        ? settings["teams-in-groups"]
        : false;
  } else if (pageId === "statistics") {
    isVisible = settings["rosters"] !== undefined ? settings["rosters"] : false;
  } else if (pageId === "catering" || pageId === "transport") {
    isVisible = settings[pageId] !== undefined ? settings[pageId] : false;
  } else {
    if (settings[pageId] === undefined) {
      return false;
    }
    isVisible = settings[pageId];
  }
  return isVisible;
};
const isPublicPage = () => {
  if (!isHtmlPage()) {
    return true;
  }
  const currentPath = window.location.pathname;
  const fileName = getFileNameFromPath(currentPath);
  const result = publicPages.includes(fileName);
  return result;
};
const redirectHiddenRegistrationPage = async () => {
  if (!isHtmlPage()) {
    return false;
  }
  const fileName = getFileNameFromPath(window.location.pathname);
  if (!["admin-register", "hostel-register", "volunteer-register"].includes(fileName)) {
    return false;
  }
  if (
    (fileName === "admin-register" && window.isRegisteringAdmin) ||
    (fileName === "hostel-register" && window.isRegisteringHostel)
  ) {
    return false;
  }
  const settings = await loadPageVisibilitySettings();
  if (!settings) {
    return false;
  }
  if (fileName === "admin-register" && db) {
    let hasAdminCount = false;
    try {
      const adminCountSnapshot = await getDoc(
        doc(db, "settings", "adminCount"),
      );
      hasAdminCount =
        adminCountSnapshot.exists() &&
        adminCountSnapshot.data().count !== undefined &&
        adminCountSnapshot.data().count !== null;
    } catch (error) {}
    const hasAdminRegisterVisibility =
      settings["admin-register"] !== undefined;
    if (hasAdminCount && !hasAdminRegisterVisibility) {
      window.location.href = `${appBasePath}/index`;
      return true;
    }
    if (!hasAdminCount && !hasAdminRegisterVisibility) {
      return false;
    }
  }
  if (
    (fileName === "volunteer-register" || fileName === "hostel-register") &&
    settings[fileName] !== true
  ) {
    window.location.href = `${appBasePath}/index`;
    return true;
  }
  if (settings[fileName] !== false) {
    return false;
  }
  window.location.href = `${appBasePath}/index`;
  return true;
};
const checkCurrentPageVisibility = async () => {
  if (!isHtmlPage()) {
    return;
  }
  if (await redirectHiddenRegistrationPage()) {
    return;
  }
  const currentPath = window.location.pathname;
  const fileName = getFileNameFromPath(currentPath);
  if (
    (fileName === "admin-register" && window.isRegisteringAdmin) ||
    (fileName === "hostel-register" && window.isRegisteringHostel)
  ) {
    return;
  }
  if (
    isReallyLoggedIn() &&
    window.globalUserProfileData?.role === "admin" &&
    !["admin-register", "hostel-register", "volunteer-register"].includes(fileName)
  ) {
    return;
  }
  if (isOnLoginPage()) {
    return;
  }
  if (fileName === "index") {
    return;
  }
  if (!isPublicPage()) {
    return;
  }
  if (
    fileName === "accommodation" &&
    (!window.isGlobalAuthReady ||
      (auth?.currentUser && !window.globalUserProfileData))
  ) {
    return;
  }
  const allowedForLoggedIn = [
    "map",
    "matches",
    "teams-in-groups",
    "tables",
    "teams",
    "statistics",
    "catering",
    "transport",
  ];
  if (allowedForLoggedIn.includes(fileName)) {
    const isLoggedIn = isReallyLoggedIn();
    if (isLoggedIn) {
      const userProfileData = window.globalUserProfileData;
    }
  }
  const settings = await loadPageVisibilitySettings();
  if (!settings) {
    window.location.href = `${appBasePath}/index`;
    return;
  }
  const pageId = fileName.replace("", "");
  let isVisible;
  if (pageId === "tables") {
    isVisible = settings["matches"] !== undefined ? settings["matches"] : false;
  } else if (pageId === "teams") {
    isVisible =
      settings["teams-in-groups"] !== undefined
        ? settings["teams-in-groups"]
        : false;
  } else if (pageId === "statistics") {
    isVisible = settings["rosters"] !== undefined ? settings["rosters"] : false;
  } else if (pageId === "catering" || pageId === "transport") {
    isVisible = settings[pageId] !== undefined ? settings[pageId] : false;
  } else {
    if (settings[pageId] === undefined) {
      window.location.href = `${appBasePath}/index`;
      return;
    }
    isVisible = settings[pageId];
  }
  if (!isVisible) {
    if (fileName === "accommodation") {
      window.location.href = `${appBasePath}/index`;
    } else {
      const loginUrl = `${appBasePath}/login?redirect=${encodeURIComponent(fileName)}`;
      window.location.href = loginUrl;
    }
    return;
  }
};
const isPageAccessibleForGuest = async () => {
  if (!isHtmlPage()) {
    return true;
  }
  if (isReallyLoggedIn() && window.globalUserProfileData?.role === "admin") {
    return true;
  }
  if (isOnLoginPage()) {
    return true;
  }
  const currentPath = window.location.pathname;
  const fileName = getFileNameFromPath(currentPath);
  if (fileName === "map") {
    const isLoggedIn = isReallyLoggedIn();
    if (isLoggedIn) {
      return true;
    }
  }
  if (fileName === "matches") {
    const isLoggedIn = isReallyLoggedIn();
    if (isLoggedIn) {
      return true;
    }
  }
  if (fileName === "teams-in-groups") {
    const isLoggedIn = isReallyLoggedIn();
    if (isLoggedIn) {
      return true;
    }
  }
  if (fileName === "tables") {
    const isLoggedIn = isReallyLoggedIn();
    if (isLoggedIn) {
      return true;
    }
    const isVisible = await isPageVisibleInSettings("tables");
    return isVisible;
  }
  if (fileName === "catering") {
    const isLoggedIn = isReallyLoggedIn();
    if (isLoggedIn) {
      return true;
    }
    const isVisible = await isPageVisibleInSettings("catering");
    return isVisible;
  }
  if (fileName === "transport") {
    const isLoggedIn = isReallyLoggedIn();
    if (isLoggedIn) {
      return true;
    }
    const isVisible = await isPageVisibleInSettings("transport");
    return isVisible;
  }
  if (!publicPages.includes(fileName)) {
    return false;
  }
  if (fileName === "index") {
    return true;
  }
  const pageId = fileName.replace("", "");
  const isVisible = await isPageVisibleInSettings(pageId);
  if (!isVisible) {
    return false;
  }
  return true;
};
const _f = () => {
  const s = _d(_a1);
  if (!s) {
    throw new Error("init failed");
  }
  try {
    return JSON.parse(s);
  } catch (e) {}
};
let lastSeenAuthUserId = null;
const recordLogoutForUser = async (uid) => {
  if (!uid || !db) return;
  const sessionId = getSessionId();
  try {
    await setDoc(
      doc(db, `users/${uid}`),
      {
        lastLogoutAt: serverTimestamp(),
        activeSessionIds: arrayRemove(sessionId),
      },
      { merge: true },
    );
  } catch (e) {}
};
const handleAuthState = async () => {
  onAuthStateChanged(auth, async (user) => {
    window.isGlobalAuthReady = true;
    if (await redirectHiddenRegistrationPage()) {
      return;
    }
    if (user) {
      lastSeenAuthUserId = user.uid;
      await ensureActiveSession(user);
      if (sessionStorage.getItem("loginJustPerformed") === "1") {
        await recordLogin(user);
        sessionStorage.removeItem("loginJustPerformed");
      }
      const userDocRef = doc(db, `users/${user.uid}`);
      const loadUserProfileData = async (retries = 0) => {
        const MAX_RETRIES = 10;
        const RETRY_DELAY = 500;
        try {
          const docSnap = await getDoc(userDocRef);
          if (!docSnap.exists()) {
            if (retries < MAX_RETRIES) {
              await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY));
              return loadUserProfileData(retries + 1);
            } else {
              try {
                await recordLogout(auth.currentUser);
                await signOut(auth);
                window.globalUserProfileData = null;
                window.dispatchEvent(
                  new CustomEvent("globalDataUpdated", {
                    detail: null,
                  }),
                );
                window.location.href = `${appBasePath}/login?status=profile_not_found`;
              } catch (signOutError) {
                window.location.href = `${appBasePath}/login?status=error`;
              }
              return;
            }
          }
          if (window.unsubscribeUserDoc) {
            window.unsubscribeUserDoc();
          }
          window.unsubscribeUserDoc = onSnapshot(
            userDocRef,
            async (snapshot) => {
              if (snapshot.exists()) {
                const userProfileData = {
                  id: snapshot.id,
                  ...snapshot.data(),
                };
                if (userProfileData.remoteLogoutAt) {
                  signOut(auth).then(() => {
                    window.globalUserProfileData = null;
                    window.dispatchEvent(
                      new CustomEvent("globalDataUpdated", {
                        detail: null,
                      }),
                    );
                    window.location.href = `${appBasePath}/login?status=remote_logout`;
                  });
                  return;
                }
                if (
                  ((window.isRegisteringAdmin &&
                    userProfileData.role === "admin") ||
                    (window.isRegisteringHostel &&
                      userProfileData.role === "hostel")) &&
                  (userProfileData.approved === false ||
                    userProfileData.approved === true)
                ) {
                  window.globalUserProfileData = userProfileData;
                  window.dispatchEvent(
                    new CustomEvent("globalDataUpdated", {
                      detail: userProfileData,
                    }),
                  );
                  if (
                    window.isRegisteringAdmin &&
                    userProfileData.role === "admin"
                  ) {
                    checkRegistrationTimer(userProfileData);
                  }
                  return;
                }
                if (
                  (userProfileData.role === "admin" ||
                    userProfileData.role === "hostel") &&
                  userProfileData.approved === false
                ) {
                  recordLogout(auth.currentUser).finally(() => {
                    signOut(auth).then(() => {
                      window.globalUserProfileData = null;
                      window.dispatchEvent(
                        new CustomEvent("globalDataUpdated", {
                          detail: null,
                        }),
                      );
                      const redirect = new URLSearchParams(
                        window.location.search,
                      ).get("redirect");
                      const loginParams = new URLSearchParams({
                        status:
                          userProfileData.role === "hostel"
                            ? "unapproved_hostel"
                            : "unapproved_admin",
                      });
                      if (redirect) {
                        loginParams.set("redirect", redirect);
                      }
                      window.location.href = `${appBasePath}/login?${loginParams.toString()}`;
                    });
                  });
                  return;
                } else if (userProfileData.approved === true) {
                  const targetPathMyData = `${appBasePath}/logged-in-my-data`;
                  const currentPage = getFileNameFromPath(
                    window.location.pathname,
                  );
                  const userRole = userProfileData.role;
                  const isCurrentPagePublic = isPublicPage();
                  const isCurrentPageGuestOnly = isGuestOnlyPage();
                  const isOnRegPage = isOnRegistrationPage();
                  checkRegistrationTimer(userProfileData);
                  if (isOnRegPage) {
                    window.globalUserProfileData = userProfileData;
                    window.dispatchEvent(
                      new CustomEvent("globalDataUpdated", {
                        detail: userProfileData,
                      }),
                    );
                    return;
                  }
                  if (isCurrentPageGuestOnly) {
                    window.location.href = getPostLoginRedirectPath(userProfileData);
                    return;
                  }
                  if (isOnLoginPage()) {
                    window.location.href = getPostLoginRedirectPath(userProfileData);
                    return;
                  }
                  if (
                    isHtmlPage() &&
                    !isCurrentPagePublic &&
                    !hasAccessToPage(userRole, currentPage)
                  ) {
                    if (!(
                      userRole === "admin" && publicPages.includes(currentPage)
                    )) {
                      window.location.href = targetPathMyData;
                      return;
                    }
                  }
                  if (
                    isCurrentPagePublic &&
                    publicPages.includes(currentPage) &&
                    currentPage !== "index"
                  ) {
                    const isVisible = await checkPageVisibilityForUser(
                      currentPage,
                      userProfileData,
                    );
                    if (!isVisible) {
                      if (currentPage === "accommodation") {
                        window.location.href = `${appBasePath}/index`;
                      } else {
                        window.location.href = `${appBasePath}/login?redirect=${encodeURIComponent(currentPage)}`;
                      }
                      return;
                    }
                  }
                }
                window.globalUserProfileData = userProfileData;
                window.dispatchEvent(
                  new CustomEvent("globalDataUpdated", {
                    detail: userProfileData,
                  }),
                );
              } else {
                window.globalUserProfileData = null;
                window.dispatchEvent(
                  new CustomEvent("globalDataUpdated", {
                    detail: null,
                  }),
                );
              }
            },
            (error) => {
              window.globalUserProfileData = null;
              window.dispatchEvent(
                new CustomEvent("globalDataUpdated", {
                  detail: null,
                }),
              );
            },
          );
        } catch (error) {
          window.globalUserProfileData = null;
          window.dispatchEvent(
            new CustomEvent("globalDataUpdated", {
              detail: null,
            }),
          );
        }
      };
      loadUserProfileData();
    } else {
      if (lastSeenAuthUserId) {
        const uidToRecord = lastSeenAuthUserId;
        lastSeenAuthUserId = null;
        await recordLogoutForUser(uidToRecord);
      }
      window.globalUserProfileData = null;
      window.dispatchEvent(
        new CustomEvent("globalDataUpdated", {
          detail: null,
        }),
      );
      if (registrationLogoutTimeout) {
        clearTimeout(registrationLogoutTimeout);
        registrationLogoutTimeout = null;
      }
      if (!isHtmlPage()) {
        return;
      }
      const currentFileName = getFileNameFromPath(window.location.pathname);
      const isAccessible = await isPageAccessibleForGuest();
      if (!isAccessible) {
        if (currentFileName.startsWith("logged-in-")) {
          const loginUrl = `${appBasePath}/login?redirect=${encodeURIComponent(currentFileName)}`;
          window.location.href = loginUrl;
        } else {
          const indexUrl = `${appBasePath}/index`;
          window.location.href = indexUrl;
        }
        return;
      }
      if (isGuestOnlyPage()) {
        return;
      }
    }
    window.addEventListener("beforeunload", () => {
      if (window.unsubscribeUserDoc) {
        window.unsubscribeUserDoc();
      }
      if (registrationLogoutTimeout) {
        clearTimeout(registrationLogoutTimeout);
      }
      if (pageVisibilityUnsubscribe) {
        pageVisibilityUnsubscribe();
        pageVisibilityUnsubscribe = null;
        currentPageVisibilityListenerActive = false;
      }
      if (pageAccommodationUnsubscribe) {
        pageAccommodationUnsubscribe();
        pageAccommodationUnsubscribe = null;
      }
    });
  });
};
const _init = () => {
  try {
    const _cfg = _f();
    app = initializeApp(_cfg);
    db = getFirestore(app);
    auth = getAuth(app);
    window.app = app;
    window.db = db;
    window.auth = auth;
    window.firebaseConfig = _cfg;
    const _k = _g();
    const appCheckPages = [
      "register",
      "admin-register",
      "hostel-register",
      "volunteer-register",
    ];
    const isRegistrationPage = appCheckPages.includes(
      getFileNameFromPath(window.location.pathname),
    );
    if (_k && isAppCheckSupported() && isRegistrationPage) {
      try {
        _ac = initializeAppCheck(app, {
          provider: new ReCaptchaEnterpriseProvider(_k),
          isTokenAutoRefreshEnabled: true,
        });
      } catch (e) {}
    }
    window.reauthenticateWithCredential = reauthenticateWithCredential;
    window.updateEmail = updateEmail;
    window.EmailAuthProvider = EmailAuthProvider;
    window.verifyBeforeUpdateEmail = verifyBeforeUpdateEmail;
    window.appCheck = _ac;
    window.applyActionCode = applyActionCode;
    window.checkActionCode = checkActionCode;
    window.verifyPasswordResetCode = verifyPasswordResetCode;
    window.confirmPasswordReset = confirmPasswordReset;
    window.dispatchEvent(new CustomEvent("dbInitialized"));
  } catch (e) {}
};
_init();
const appBasePath = getAppBasePath();
const publicPages = [
  "account",
  "admin-register",
  "hostel-register",
  "index",
  "login",
  "register",
  "volunteer-register",
  "teams-in-groups",
  "matches",
  "map",
  "accommodation",
  "tables",
  "teams",
  "statistics",
  "catering",
  "transport",
];
const guestOnlyPages = [
  "login",
  "register",
  "admin-register",
  "hostel-register",
  "volunteer-register",
];
const roleAccess = {
  admin: [
    "logged-in-my-data",
    "logged-in-add-categories",
    "logged-in-add-groups",
    "logged-in-teams-in-groups",
    "logged-in-map",
    "logged-in-teams-in-accommodation",
    "logged-in-matches",
    "logged-in-catering",
    "logged-in-transport",
    "logged-in-tournament-settings",
    "logged-in-all-registrations",
    "logged-in-users",
    "logged-in-notifications",
    "logged-in-export",
    "logged-in-data-usage",
  ],
  club: ["logged-in-my-data", "logged-in-rosters", "logged-in-teams"],
  hall: ["logged-in-my-data", "logged-in-matches-hall"],
  volunteer: ["logged-in-my-data"],
  hostel: ["logged-in-my-data", "logged-in-teams-in-hostel"],
};
window.addEventListener("DOMContentLoaded", async () => {
  logDeviceInfo();
  setupDeviceInfoWatcher();
  handleAuthState();
  const checkAndSetupListener = () => {
    if (db && auth) {
      setupPageVisibilityListener();
    } else {
      setTimeout(checkAndSetupListener, 500);
    }
  };
  setTimeout(checkAndSetupListener, 1000);
});
