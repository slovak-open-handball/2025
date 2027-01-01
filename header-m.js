import {
  getAuth,
  signOut,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  onSnapshot,
  collection,
  query,
  updateDoc,
  setDoc,
  arrayUnion,
  arrayRemove,
  getDoc,
  getDocs,
  Timestamp,
} from "./firestore.js";
import { countryDialCodes } from "./countryDialCodes.js";
let registrationCheckIntervalId = null;
let unsubscribeFromNotifications = null;
let unsubscribeFromUserSettings = null;
let unsubscribeFromPagesVisibility = null;
let unsubscribeFromAccommodationVisibility = null;
window.isRegistrationDataLoaded = false;
window.isCategoriesDataLoaded = false;
let isFirestoreListenersSetup = false;
window.areCategoriesLoaded = false;
let notificationListenerSetupCount = 0;
let currentDisplayNotifications = false;
let currentUserId = null;
let shownNotificationIds = new Set();
let pagesVisibility = {};
let accommodationVisibility = null;
let registrationDates = null;
let hasCategories = false;
const isReallyLoggedIn = () => {
  if (!window.globalUserProfileData) return false;
  if (window.isAnonymousUser === true) return false;
  if (window.globalUserProfileData.role === "anonymous") return false;
  return true;
};
window.showGlobalNotification = (message, type = "success") => {
  let notificationElement = document.getElementById("global-notification");
  if (!notificationElement) {
    notificationElement = document.createElement("div");
    notificationElement.id = "global-notification";
    notificationElement.className = `
      fixed top-4 left-1/2 transform -translate-x-1/2 z-[100]
      p-4 rounded-lg shadow-lg text-white font-semibold transition-all duration-300 ease-in-out
      flex items-center space-x-2
      opacity-0 pointer-events-none
    `;
    document.body.appendChild(notificationElement);
  }
  notificationElement.classList.remove("bg-red-600", "bg-[#3A8D41]");
  if (type === "success") {
    notificationElement.classList.add("bg-[#3A8D41]");
  } else {
    notificationElement.classList.add("bg-red-600");
  }
  setTimeout(() => {
    notificationElement.classList.add("opacity-100", "pointer-events-auto");
  }, 10);
  setTimeout(() => {
    notificationElement.classList.remove("opacity-100", "pointer-events-auto");
  }, 7500);
};
const formatPhoneNumber = (phoneNumber) => {
  const cleaned = phoneNumber.replace(/[^+\d]/g, "");
  let number = cleaned;
  const sortedDialCodes = countryDialCodes.sort(
    (a, b) => b.dialCode.length - a.dialCode.length,
  );
  let dialCode = "";
  for (const code of sortedDialCodes) {
    if (number.startsWith(code.dialCode)) {
      dialCode = code.dialCode;
      number = number.substring(dialCode.length);
      break;
    }
  }
  if (!dialCode) return phoneNumber;
  number = number.replace(/\s/g, "");
  let formattedNumber = "";
  while (number.length > 0) {
    formattedNumber += number.substring(0, 3);
    number = number.substring(3);
    if (number.length > 0) formattedNumber += " ";
  }
  return `${dialCode} ${formattedNumber}`.trim();
};
const formatNotificationMessage = (text) => {
  if (Array.isArray(text)) {
    return text.map((item) => formatNotificationMessage(item)).join("<br>");
  }
  const parts = text.split("'");
  if (parts.length < 3) return text;
  let formattedText = parts[0];
  for (let i = 1; i < parts.length; i++) {
    if (i % 2 === 1) {
      const pairIndex = Math.floor(i / 2) + 1;
      if (pairIndex % 2 === 1) {
        formattedText += `<em>${parts[i]}</em>`;
      } else {
        formattedText += `<strong>${parts[i]}</strong>`;
      }
    } else {
      formattedText += parts[i];
    }
  }
  formattedText = formattedText.replace(
    /(<em>|\+?[0-9\s]+<\/em>)/g,
    (match) => {
      if (match.includes("+")) {
        const number = match.replace(/<\/?em>/g, "");
        return `<em>${formatPhoneNumber(number)}</em>`;
      }
      return match;
    },
  );
  formattedText = formattedText.replace(
    /(<strong>|\+?[0-9\s]+<\/strong>)/g,
    (match) => {
      if (match.includes("+")) {
        const number = match.replace(/<\/?strong>/g, "");
        return `<strong>${formatPhoneNumber(number)}</strong>`;
      }
      return match;
    },
  );
  return formattedText;
};
const showDatabaseNotification = (message, type = "info") => {
  if (Array.isArray(message)) message = message.join("<br>");
  let notificationContainer = document.getElementById("notification-container");
  if (!notificationContainer) {
    notificationContainer = document.createElement("div");
    notificationContainer.id = "notification-container";
    notificationContainer.className = `
            fixed top-4 right-4 z-[100]
            flex flex-col space-y-2
        `;
    document.body.appendChild(notificationContainer);
  }
  const notificationId = `db-notification-${Date.now()}`;
  const notificationElement = document.createElement("div");
  notificationElement.id = notificationId;
  notificationElement.className = `
        bg-gray-800 text-white p-4 pr-10 rounded-lg shadow-lg
        transform translate-x-full transition-all duration-500 ease-out
        flex flex-col items-start space-y-1
    `;
  const icon = type === "success" ? "✅" : type === "error" ? "❌" : "🔔";
  const formattedMessage = formatNotificationMessage(message);
  notificationElement.innerHTML = `
        <div class="flex items-start space-x-2 w-full">
            <span>${icon}</span>
            <div class="flex-1">${formattedMessage}</div>
            <button onclick="document.getElementById('${notificationId}').remove()" class="absolute top-1 right-1 text-gray-400 hover:text-white">&times;</button>
        </div>
    `;
  notificationContainer.appendChild(notificationElement);
  setTimeout(
    () => notificationElement.classList.remove("translate-x-full"),
    10,
  );
  setTimeout(() => {
    notificationElement.classList.add("translate-x-full");
    setTimeout(() => notificationElement.remove(), 500);
  }, 7000);
};
const handleLogout = async () => {
  window.isLoggingOut = true;
  try {
    const auth = getAuth();
    const user = auth.currentUser;
    if (user) {
      try {
        const db = window.db || getFirestore(auth.app);
        let sessionId = null;
        try {
          sessionId =
            typeof window.getSessionId === "function"
              ? window.getSessionId()
              : localStorage.getItem("soh_session_id");
        } catch (e) {}
        const logoutData = {
          lastLogoutAt: Timestamp.now(),
        };
        if (sessionId) {
          logoutData.activeSessionIds = arrayRemove(sessionId);
        }
        await setDoc(doc(db, "users", user.uid), logoutData, { merge: true });
      } catch (error) {}
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
    await signOut(auth);
    if (unsubscribeFromNotifications) {
      unsubscribeFromNotifications();
      unsubscribeFromNotifications = null;
    }
    if (unsubscribeFromUserSettings) {
      unsubscribeFromUserSettings();
      unsubscribeFromUserSettings = null;
    }
    if (unsubscribeFromPagesVisibility) {
      unsubscribeFromPagesVisibility();
      unsubscribeFromPagesVisibility = null;
    }
    shownNotificationIds.clear();
    currentUserId = null;
    currentDisplayNotifications = false;
    window.location.href = "login";
  } catch (error) {
    window.showGlobalNotification(
      "Chyba pri odhlásení. Skúste to znova.",
      "error",
    );
  } finally {
    window.isLoggingOut = false;
  }
};
window.handleLogout = handleLogout;
const openLoginModal = () => {
  if (document.getElementById("login-modal-overlay")) return;
  if (!document.getElementById("login-modal-animations")) {
    const styleEl = document.createElement("style");
    styleEl.id = "login-modal-animations";
    styleEl.textContent = `
            @keyframes loginModalOverlayIn { from { opacity: 0; } to { opacity: 1; } }
            @keyframes loginModalOverlayOut { from { opacity: 1; } to { opacity: 0; } }
            @keyframes loginModalBoxIn { from { transform: translateY(-100vh); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
            @keyframes loginModalBoxOut { from { transform: translateY(0); opacity: 1; } to { transform: translateY(-100vh); opacity: 0; } }
        `;
    document.head.appendChild(styleEl);
  }
  const overlay = document.createElement("div");
  overlay.id = "login-modal-overlay";
  overlay.style.cssText = `
        position: fixed; inset: 0; background: rgba(0, 0, 0, 0.6);
        z-index: 99999; display: flex; align-items: center; justify-content: center;
        padding: 20px; backdrop-filter: blur(3px);
        animation: loginModalOverlayIn 0.3s ease-out forwards;
    `;
  const modal = document.createElement("div");
  modal.style.cssText = `
        position: relative; width: 100%; max-width: 480px; height: 70vh; max-height: 440px;
        background: #fff; border-radius: 16px; box-shadow: 0 20px 60px rgba(0,0,0,0.4);
        overflow: hidden; display: flex; flex-direction: column;
        animation: loginModalBoxIn 0.35s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    `;
  const closeBtn = document.createElement("button");
  closeBtn.innerHTML = "✕";
  closeBtn.setAttribute("aria-label", "Zavrieť");
  closeBtn.style.cssText = `
        position: absolute; top: 10px; right: 12px; z-index: 2;
        width: 36px; height: 36px; border: none; border-radius: 50%;
        background: rgba(0,0,0,0.08); color: #333; font-size: 20px;
        cursor: pointer; line-height: 1;
    `;
  closeBtn.onmouseover = () => (closeBtn.style.background = "rgba(0,0,0,0.18)");
  closeBtn.onmouseout = () => (closeBtn.style.background = "rgba(0,0,0,0.08)");
  const iframe = document.createElement("iframe");
  iframe.src = "login";
  iframe.style.cssText = `width: 100%; height: 100%; border: none; flex: 1;`;
  modal.appendChild(closeBtn);
  modal.appendChild(iframe);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  document.body.style.overflow = "hidden";
  let isClosing = false;
  const closeModal = () => {
    if (isClosing) return;
    isClosing = true;
    modal.style.animation =
      "loginModalBoxOut 0.35s cubic-bezier(0.55, 0, 0.55, 0.2) forwards";
    overlay.style.animation = "loginModalOverlayOut 0.35s ease-in forwards";
    setTimeout(() => {
      overlay.remove();
      document.body.style.overflow = "";
    }, 350);
  };
  closeBtn.addEventListener("click", closeModal);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeModal();
  });
  const escHandler = (e) => {
    if (e.key === "Escape") {
      closeModal();
      document.removeEventListener("keydown", escHandler);
    }
  };
  document.addEventListener("keydown", escHandler);
  window.addEventListener("message", function onMessage(e) {
    if (e.source !== iframe.contentWindow) return;
    if (e.data && e.data.type === "login-success") {
      window.removeEventListener("message", onMessage);
      modal.style.animation =
        "loginModalBoxOut 0.35s cubic-bezier(0.55, 0, 0.55, 0.2) forwards";
      overlay.style.animation = "loginModalOverlayOut 0.35s ease-in forwards";
      setTimeout(() => {
        overlay.remove();
        document.body.style.overflow = "";
        window.location.reload();
      }, 350);
    }
  });
};
window.openLoginModal = openLoginModal;
const headerRoleColors = {
  admin: "#47b3ff",
  hall: "#b06835",
  club: "#9333EA",
  hostel: "#007800",
  volunteer: "#FFAC1C",
};
const ensureRoleSpinnerStyles = () => {
  if (document.getElementById("role-spinner-styles")) return;
  const style = document.createElement("style");
  style.id = "role-spinner-styles";
  style.textContent = `
    .animate-spin.border-blue-500 {
      border-color: var(--soh-role-color, #1D4ED8);
    }
  `;
  document.head.appendChild(style);
};
ensureRoleSpinnerStyles();
const getHeaderColorByRole = (role) => {
  const color = headerRoleColors[role] || "#1D4ED8";
  document.documentElement.style.setProperty("--soh-role-color", color);
  return color;
};
const getHeaderHoverTextColorByRole = (role) => {
  const headerColor = headerRoleColors[role] || "#1D4ED8";
  let hex = headerColor.replace("#", "");
  if (hex.length === 3)
    hex = hex
      .split("")
      .map((c) => c + c)
      .join("");
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  const mix = 0.5;
  const nr = Math.round(r + (255 - r) * mix);
  const ng = Math.round(g + (255 - g) * mix);
  const nb = Math.round(b + (255 - b) * mix);
  const toHex = (v) => v.toString(16).padStart(2, "0");
  return `#${toHex(nr)}${toHex(ng)}${toHex(nb)}`;
};
let fabVisibilityReady = false;
const applyFabColor = () => {
  if (!floatingButtonEl) return;
  if (floatingMenuOpen) {
    floatingButtonEl.style.background = "";
    return;
  }
  const role =
    isReallyLoggedIn() && window.globalUserProfileData
      ? window.globalUserProfileData.role
      : null;
  const baseColor = getHeaderColorByRole(role);
  const darken = (hex, factor) => {
    let h = hex.replace("#", "");
    if (h.length === 3)
      h = h
        .split("")
        .map((c) => c + c)
        .join("");
    const r = parseInt(h.substring(0, 2), 16);
    const g = parseInt(h.substring(2, 4), 16);
    const b = parseInt(h.substring(4, 6), 16);
    const nr = Math.round(r * factor);
    const ng = Math.round(g * factor);
    const nb = Math.round(b * factor);
    const toHex = (v) => v.toString(16).padStart(2, "0");
    return `#${toHex(nr)}${toHex(ng)}${toHex(nb)}`;
  };
  const dark = darken(baseColor, 0.75);
  floatingButtonEl.style.background = `linear-gradient(135deg, ${dark}, ${baseColor})`;
  let h = baseColor.replace("#", "");
  if (h.length === 3)
    h = h
      .split("")
      .map((c) => c + c)
      .join("");
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  floatingButtonEl.style.setProperty("--fab-color-rgb", `${r}, ${g}, ${b}`);
};
const updateFabVisibility = () => {
  if (!floatingButtonEl) return;
  if (fabVisibilityReady) {
    const hasItems = floatingMenuEl && floatingMenuEl.children.length > 0;
    floatingButtonEl.style.display = hasItems ? "flex" : "none";
  } else {
    floatingButtonEl.style.display = "none";
  }
};
const setupUserSettingsListener = (userId) => {
  if (!window.db || !userId) return null;
  if (unsubscribeFromUserSettings) {
    unsubscribeFromUserSettings();
    unsubscribeFromUserSettings = null;
  }
  const userDocRef = doc(window.db, "users", userId);
  return onSnapshot(
    userDocRef,
    (docSnap) => {
      if (docSnap.exists()) {
        const userData = docSnap.data();
        currentDisplayNotifications = userData.hasOwnProperty(
          "displayNotifications",
        )
          ? userData.displayNotifications
          : false;
        if (window.globalUserProfileData) {
          window.globalUserProfileData.displayNotifications =
            currentDisplayNotifications;
        }
      }
    },
    (error) => {},
  );
};
const loadInitialDisplayNotifications = async (userId) => {
  if (currentUserId === userId && currentDisplayNotifications !== false) {
    return currentDisplayNotifications;
  }
  if (!window.db || !userId) return false;
  try {
    const userDocRef = doc(window.db, "users", userId);
    const userSnap = await getDoc(userDocRef);
    if (userSnap.exists()) {
      const userData = userSnap.data();
      const initialValue = userData.displayNotifications || false;
      currentDisplayNotifications = initialValue;
      return initialValue;
    }
  } catch (e) {}
  return false;
};
const loadPagesVisibility = async () => {
  if (!window.db) return;
  try {
    const pagesRef = collection(window.db, "pages");
    const pagesSnapshot = await getDocs(pagesRef);
    pagesVisibility = {};
    if (!pagesSnapshot.empty) {
      pagesSnapshot.forEach((doc) => {
        const data = doc.data();
        pagesVisibility[doc.id] = {
          visible: data.visible !== undefined ? data.visible : false,
          label: data.label || doc.id,
        };
      });
    }
    updateNavigationLinks();
  } catch (error) {}
};
const setupPagesVisibilityListener = () => {
  if (!window.db) return;
  if (unsubscribeFromPagesVisibility) {
    unsubscribeFromPagesVisibility();
    unsubscribeFromPagesVisibility = null;
  }
  if (unsubscribeFromAccommodationVisibility) {
    unsubscribeFromAccommodationVisibility();
    unsubscribeFromAccommodationVisibility = null;
  }
  accommodationVisibility = null;
  const pagesRef = collection(window.db, "pages");
  unsubscribeFromPagesVisibility = onSnapshot(
    pagesRef,
    (snapshot) => {
      pagesVisibility = {};
      snapshot.forEach((doc) => {
        const data = doc.data();
        pagesVisibility[doc.id] = {
          visible: data.visible !== undefined ? data.visible : false,
          label: data.label || doc.id,
        };
      });
      updateNavigationLinks();
    },
    (error) => {},
  );
  unsubscribeFromAccommodationVisibility = onSnapshot(
    doc(window.db, "settings", "accommodation"),
    (snapshot) => {
      const data = snapshot.exists() ? snapshot.data() : {};
      const types = Array.isArray(data.types) ? data.types : [];
      accommodationVisibility =
        types.length > 0
          ? types.some((type) => type && type.isPublic !== false)
          : data.isPublic === true;
      updateNavigationLinks();
    },
    (error) => {},
  );
};
const updateNavigationLinks = () => {
  if (Object.keys(pagesVisibility).length === 0) {
    rebuildFloatingMenuItems();
    return;
  }
  const publicNavLinks = document.querySelectorAll("[data-page]");
  publicNavLinks.forEach((link) => {
    const pageId = link.getAttribute("data-page");
    const pageConfig = pagesVisibility[pageId];
    let isVisible = pageConfig && pageConfig.visible === true;
    if (pageId === "accommodation") {
      isVisible =
        pageConfig?.visible !== false && accommodationVisibility === true;
    }
    if ((pageId === "volunteer-register" || pageId === "hostel-register") && isReallyLoggedIn()) {
      isVisible = false;
    }
    if (pageId === "tables") {
      const matchesConfig = pagesVisibility["matches"];
      isVisible = matchesConfig && matchesConfig.visible === true;
    }
    if (pageId === "teams") {
      const teamsInGroupsConfig = pagesVisibility["teams-in-groups"];
      isVisible = teamsInGroupsConfig && teamsInGroupsConfig.visible === true;
    }
    if (pageId === "statistics") {
      const rostersConfig = pagesVisibility["rosters"];
      isVisible = rostersConfig && rostersConfig.visible === true;
    }
    if (isVisible) {
      link.classList.remove("hidden");
      link.style.display = "";
      link.dataset.visible = "true";
    } else {
      link.classList.add("hidden");
      link.style.display = "none";
      link.dataset.visible = "false";
    }
  });
  updateRegistrationLinkVisibility(window.globalUserProfileData);
  rebuildFloatingMenuItems();
};
const initializeNavigationVisibility = () => {
  const publicNavLinks = document.querySelectorAll("[data-page]");
  publicNavLinks.forEach((link) => {
    link.classList.add("hidden");
    link.style.display = "none";
  });
  const homeLink = document.getElementById("home-link");
  if (homeLink) {
    homeLink.classList.remove("hidden");
    homeLink.style.display = "";
  }
  const registerLink = document.getElementById("register-link");
  if (registerLink) {
    registerLink.classList.add("hidden");
    registerLink.style.display = "none";
  }
};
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
const hasAccessToPage = (userRole, currentPage) => {
  if (!userRole || !currentPage) return false;
  if (!roleAccess[userRole]) return false;
  return roleAccess[userRole].includes(currentPage);
};
const checkCurrentPageAccess = () => {
  const currentPath = window.location.pathname;
  const currentPage = currentPath.split("/").pop().replace(/\.html$/, "");

  if (
    (currentPage === "admin-register" && window.isRegisteringAdmin) ||
    (currentPage === "hostel-register" && window.isRegisteringHostel)
  ) {
    return true;
  }

  if (currentPage.startsWith("logged-in-")) {
    if (
      currentPage === "logged-in-my-data" &&
      !isReallyLoggedIn() &&
      window.auth?.currentUser &&
      window.isAnonymousUser !== true
    ) {
      return true;
    }
    if (isReallyLoggedIn()) {
      const userRole = window.globalUserProfileData.role;
      if (!hasAccessToPage(userRole, currentPage)) {
        window.location.href = "logged-in-my-data";
        return false;
      }
      return true;
    }
  }

  if (
    isReallyLoggedIn() &&
    window.globalUserProfileData?.role === "admin" &&
    ["admin-register", "hostel-register", "volunteer-register"].includes(currentPage)
  ) {
    if (pagesVisibility[currentPage]?.visible === false) {
      window.location.href = "index";
      return false;
    }
    return true;
  }
  if (isReallyLoggedIn() && window.globalUserProfileData?.role === "admin") {
    return true;
  }
  const allowedPages = ["", "index", "login", "admin-register"];
  if (allowedPages.includes(currentPage)) return true;
  if (currentPage === "statistics") {
    const rostersConfig = pagesVisibility["rosters"];
    if (rostersConfig) {
      if (rostersConfig.visible === false) {
        window.location.href = "index";
        return false;
      }
      return true;
    }
    return true;
  }
  if (currentPage === "transport") {
    const transportConfig = pagesVisibility["transport"];
    if (transportConfig) {
      if (transportConfig.visible === false) {
        window.location.href = "index";
        return false;
      }
      return true;
    }
    return false;
  }
  if (currentPage === "catering") {
    const cateringConfig = pagesVisibility["catering"];
    if (cateringConfig) {
      if (cateringConfig.visible === false) {
        window.location.href = "index";
        return false;
      }
      return true;
    }
    return false;
  }
  const pageConfig = pagesVisibility[currentPage];
  if (!pageConfig) return true;
  if (pageConfig.visible === false) {
    window.location.href = "index";
    return false;
  }
  return true;
};
const updateHeaderRegistrationText = (isRegistrationOpenNow) => {
  const registrationHeaderLink = document.getElementById(
    "registration-header-link",
  );
  if (!registrationHeaderLink) return;
  registrationHeaderLink.classList.add("hidden");
  if (!hasCategories) return;
  if (isReallyLoggedIn()) return;
  if (isRegistrationOpenNow) {
    registrationHeaderLink.classList.remove("hidden");
    registrationHeaderLink.textContent = "Registrácia klubov/tímov";
    registrationHeaderLink.href = "register";
  }
};
const isRegistrationOpen = () => {
  if (!hasCategories) return false;
  if (
    !registrationDates ||
    !registrationDates.registrationStartDate ||
    !registrationDates.registrationEndDate
  )
    return false;
  const now = new Date();
  const registrationStart = registrationDates.registrationStartDate.toDate();
  const registrationEnd = registrationDates.registrationEndDate.toDate();
  return now >= registrationStart && now <= registrationEnd;
};
const updateRegistrationLinkVisibility = (userProfileData) => {
  const registerLink = document.getElementById("register-link");
  if (registerLink) {
    const isRegistrationOpenNow = isRegistrationOpen();
    const shouldShowRegisterLink =
      hasCategories && isRegistrationOpenNow && !isReallyLoggedIn();
    if (shouldShowRegisterLink) {
      registerLink.classList.remove("hidden");
      registerLink.href = "register";
    } else {
      registerLink.classList.add("hidden");
    }
  }
  updateHeaderRegistrationText(isRegistrationOpen());
  rebuildFloatingMenuItems();
};
const updateHeaderLinks = (userProfileData) => {
  if (window.isGlobalAuthReady) {
    fabVisibilityReady = true;
  }
  rebuildFloatingMenuItems();
  applyFabColor();
  updateFabVisibility();
  getHeaderColorByRole(userProfileData?.role);
  const headerElement = document.querySelector("header");
  if (!headerElement) return;
  const authLink = document.getElementById("auth-link");
  const profileLink = document.getElementById("profile-link");
  if (!authLink || !profileLink) return;
  updateNavigationLinks();
  checkCurrentPageAccess();
  updateHeaderRegistrationText(isRegistrationOpen());
  if (
    window.location.pathname.includes("register") ||
    window.location.pathname.includes("logged-in-registration")
  ) {
    headerElement.style.backgroundColor = "#1D4ED8";
    headerElement.classList.remove("invisible");
    authLink.classList.remove("hidden");
    profileLink.classList.add("hidden");
    const registerLink = document.getElementById("register-link");
    if (registerLink) registerLink.classList.add("hidden");
    const registrationHeaderText = document.getElementById(
      "registration-header-text",
    );
    if (registrationHeaderText) registrationHeaderText.classList.add("hidden");
    return;
  }
  if (
    window.isGlobalAuthReady &&
    window.isRegistrationDataLoaded &&
    window.isCategoriesDataLoaded
  ) {
    const isLoggedIn = isReallyLoggedIn();
    if (isLoggedIn) {
      authLink.classList.add("hidden");
      profileLink.classList.remove("hidden");
      headerElement.style.backgroundColor = getHeaderColorByRole(
        userProfileData.role,
      );
      if (userProfileData.id && currentUserId !== userProfileData.id) {
        currentUserId = userProfileData.id;
        loadInitialDisplayNotifications(userProfileData.id)
          .then(() => {
            if (unsubscribeFromUserSettings) {
              unsubscribeFromUserSettings();
              unsubscribeFromUserSettings = null;
            }
            unsubscribeFromUserSettings = setupUserSettingsListener(
              userProfileData.id,
            );
            if (unsubscribeFromNotifications) {
              unsubscribeFromNotifications();
              unsubscribeFromNotifications = null;
            }
            shownNotificationIds.clear();
            if (userProfileData.role === "admin") {
              setupNotificationListenerForAdmin(userProfileData);
            }
          })
          .catch((error) => {});
      }
    } else {
      authLink.classList.remove("hidden");
      profileLink.classList.add("hidden");
      headerElement.style.backgroundColor = getHeaderColorByRole(null);
      if (unsubscribeFromNotifications) {
        unsubscribeFromNotifications();
        unsubscribeFromNotifications = null;
      }
      if (unsubscribeFromUserSettings) {
        unsubscribeFromUserSettings();
        unsubscribeFromUserSettings = null;
      }
      shownNotificationIds.clear();
      currentUserId = null;
      currentDisplayNotifications = false;
    }
    updateRegistrationLinkVisibility(userProfileData);
    updateHeaderRegistrationText(isRegistrationOpen());
    headerElement.classList.remove("invisible");
  }
  updateFabVisibility();
};
const initializeNavHoverStyles = () => {
  const navLinks = document.querySelectorAll("header a, header button");
  const defaultHoverTextColor = getHeaderHoverTextColorByRole(null);
  navLinks.forEach((link) => {
    link._mouseEnterHandler = function () {
      this.style.color = defaultHoverTextColor;
    };
    link._mouseLeaveHandler = function () {
      this.style.color = "";
    };
    link.addEventListener("mouseenter", link._mouseEnterHandler);
    link.addEventListener("mouseleave", link._mouseLeaveHandler);
  });
};
const setupNotificationListenerForAdmin = (userProfileData) => {
  if (unsubscribeFromNotifications) return;
  if (!userProfileData || userProfileData.role !== "admin") return;
  if (window.isAnonymousUser === true) return;
  notificationListenerSetupCount++;
  if (!window.db) return;
  const notificationsCollectionRef = collection(window.db, "notifications");
  unsubscribeFromNotifications = onSnapshot(
    notificationsCollectionRef,
    async (snapshot) => {
      const auth = getAuth();
      const userId = auth.currentUser ? auth.currentUser.uid : null;
      if (!userId) return;
      if (window.isAnonymousUser === true) return;
      let unreadCount = 0;
      snapshot.docs.forEach((doc) => {
        const seenBy = doc.data().seenBy || [];
        if (!seenBy.includes(userId)) unreadCount++;
      });
      if (window.globalUserProfileData) {
        window.globalUserProfileData.unreadNotificationCount = unreadCount;
        window.dispatchEvent(
          new CustomEvent("globalDataUpdated", {
            detail: window.globalUserProfileData,
          }),
        );
      }
      if (!currentDisplayNotifications) return;
      if (unreadCount >= 3) {
        const message =
          unreadCount >= 5
            ? `Máte ${unreadCount} nových neprečítaných upozornení.`
            : `Máte ${unreadCount} nové neprečítané upozornenia.`;
        showDatabaseNotification(message, "info");
      }
      snapshot.docChanges().forEach(async (change) => {
        if (change.type === "added" && currentDisplayNotifications) {
          const newNotification = change.doc.data();
          const notificationId = change.doc.id;
          const seenBy = newNotification.seenBy || [];
          if (
            !seenBy.includes(userId) &&
            !shownNotificationIds.has(notificationId)
          ) {
            shownNotificationIds.add(notificationId);
            let msg =
              newNotification.changes ||
              newNotification.message ||
              newNotification.content ||
              "Nová notifikácia";
            if (Array.isArray(msg)) msg = msg.join("<br>");
            if (newNotification.userEmail) {
              msg = `Používateľ ${newNotification.userEmail}: ${msg}`;
            }
            showDatabaseNotification(msg, newNotification.type || "info");
            try {
              await updateDoc(doc(window.db, "notifications", notificationId), {
                seenBy: arrayUnion(userId),
              });
            } catch (e) {}
          }
        }
      });
    },
    (error) => {},
  );
};
const setupFirestoreListeners = () => {
  if (!window.db) return;
  if (isFirestoreListenersSetup) return;
  try {
    const registrationDocRef = doc(window.db, "settings", "registration");
    onSnapshot(
      registrationDocRef,
      (docSnap) => {
        registrationDates = docSnap.exists() ? docSnap.data() : null;
        window.registrationDates = registrationDates;
        window.isRegistrationDataLoaded = true;
        updateHeaderRegistrationText(isRegistrationOpen());
        updateRegistrationLinkVisibility(window.globalUserProfileData);
        updateHeaderLinks(window.globalUserProfileData);
      },
      (error) => {
        window.isRegistrationDataLoaded = true;
        updateHeaderLinks(window.globalUserProfileData);
      },
    );
    const categoriesDocRef = doc(window.db, "settings", "categories");
    onSnapshot(
      categoriesDocRef,
      (docSnap) => {
        if (docSnap.exists()) {
          const categories = docSnap.data();
          hasCategories = Object.keys(categories).length > 0;
        } else {
          hasCategories = false;
        }
        window.hasCategories = hasCategories;
        window.isCategoriesDataLoaded = true;
        window.areCategoriesLoaded = true;
        window.dispatchEvent(new CustomEvent("categoriesLoaded"));
        updateHeaderRegistrationText(isRegistrationOpen());
        updateRegistrationLinkVisibility(window.globalUserProfileData);
        updateHeaderLinks(window.globalUserProfileData);
      },
      (error) => {
        window.isCategoriesDataLoaded = true;
        window.areCategoriesLoaded = true;
        window.dispatchEvent(new CustomEvent("categoriesLoaded"));
        updateHeaderLinks(window.globalUserProfileData);
      },
    );
    setupPagesVisibilityListener();
    loadPagesVisibility();
    if (registrationCheckIntervalId) clearInterval(registrationCheckIntervalId);
    registrationCheckIntervalId = setInterval(() => {
      if (registrationDates) {
        updateHeaderRegistrationText(isRegistrationOpen());
        updateRegistrationLinkVisibility(window.globalUserProfileData);
      }
    }, 1000);
    window.addEventListener("beforeunload", () => {
      if (registrationCheckIntervalId)
        clearInterval(registrationCheckIntervalId);
      if (unsubscribeFromNotifications) unsubscribeFromNotifications();
      if (unsubscribeFromUserSettings) unsubscribeFromUserSettings();
      if (unsubscribeFromPagesVisibility) unsubscribeFromPagesVisibility();
      if (unsubscribeFromAccommodationVisibility)
        unsubscribeFromAccommodationVisibility();
    });
    isFirestoreListenersSetup = true;
  } catch (error) {}
};
let floatingMenuOpen = false;
let floatingMenuEl = null;
let floatingButtonEl = null;
const ensureFloatingMenuStyles = () => {
  if (document.getElementById("floating-menu-styles")) return;
  const style = document.createElement("style");
  style.id = "floating-menu-styles";
  style.textContent = `
        @keyframes floatingMenuItemsIn {
            from { opacity: 0; transform: translate(-50%, 20px) scale(0.8); }
            to   { opacity: 1; transform: translate(-50%, 0) scale(1); }
        }
        @keyframes floatingMenuItemsOut {
            from { opacity: 1; transform: translate(-50%, 0) scale(1); }
            to   { opacity: 0; transform: translate(-50%, 20px) scale(0.8); }
        }
        @keyframes floatingFabPulse {
            0%, 100% { box-shadow: 0 0 0 0 rgba(var(--fab-color-rgb, 29, 78, 216), 0.5); }
            50%      { box-shadow: 0 0 0 16px rgba(var(--fab-color-rgb, 29, 78, 216), 0); }
        }
        @keyframes floatingMenuOverlayIn {
            from { opacity: 0; }
            to   { opacity: 1; }
        }
        #floating-fab {
            position: fixed; bottom: 44px; left: 50%; transform: translateX(-50%);
            z-index: 10001; width: 60px; height: 60px; border-radius: 50%;
            border: none; cursor: pointer; display: none; align-items: center; justify-content: center;
            color: #fff; font-size: 26px;
            background: linear-gradient(135deg, #1D4ED8, #3B82F6);
            box-shadow: 0 8px 24px rgba(29, 78, 216, 0.4);
            transition: transform 0.25s ease, box-shadow 0.25s ease, background 0.25s ease;
            animation: floatingFabPulse 2.5s ease-in-out infinite;
            --fab-color-rgb: 29, 78, 216;
        }
        #floating-fab:hover {
            transform: translateX(-50%) scale(1.08);
            box-shadow: 0 12px 32px rgba(29, 78, 216, 0.55);
        }
        #floating-fab.active {
            background: linear-gradient(135deg, #DC2626, #EF4444);
            animation: none;
        }
        #floating-fab .fab-icon {
            position: relative;
            width: 26px;
            height: 20px;
            display: inline-block;
            pointer-events: none;
        }
        #floating-fab .fab-icon .bar {
            position: absolute;
            left: 0;
            width: 100%;
            height: 3px;
            background: #fff;
            border-radius: 2px;
            transition: transform 0.3s ease, top 0.3s ease, opacity 0.3s ease;
        }
        #floating-fab .fab-icon .bar1 { top: 0; }
        #floating-fab .fab-icon .bar2 { top: 8.5px; }
        #floating-fab .fab-icon .bar3 { top: 17px; }
        #floating-fab.active .fab-icon .bar1 {
            top: 8.5px;
            transform: rotate(45deg);
        }
        #floating-fab.active .fab-icon .bar2 {
            opacity: 0;
            transform: scaleX(0);
        }
        #floating-fab.active .fab-icon .bar3 {
            top: 8.5px;
            transform: rotate(-45deg);
        }
        #floating-menu-items {
            position: fixed; bottom: 120px; left: 50%; transform: translateX(-50%);
            z-index: 9997; display: none; flex-direction: column-reverse;
            align-items: center; gap: 8px;
            animation: floatingMenuItemsIn 0.25s ease-out forwards;
        }
        #floating-menu-items.open { display: flex; }
        #floating-menu-items.closing { animation: floatingMenuItemsOut 0.2s ease-in forwards; }
        #floating-menu-items a,
        #floating-menu-items button {
            display: flex; align-items: center; justify-content: center;
            min-width: 220px; padding: 12px 18px; border-radius: 9999px;
            background: #fff; color: #1f2937; font-weight: 600; font-size: 14px;
            text-decoration: none; border: 1px solid rgba(0,0,0,0.06);
            box-shadow: 0 4px 14px rgba(0,0,0,0.12);
            cursor: pointer;
            transition: transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease, filter 0.15s ease;
            white-space: nowrap;
        }
        #floating-menu-items a:hover,
        #floating-menu-items button:hover {
            transform: translateY(-2px);
            box-shadow: 0 8px 20px rgba(0,0,0,0.18);
        }
        #floating-menu-items .fab-colored {
            color: #fff !important;
            border-color: transparent !important;
        }
        #floating-menu-items .fab-colored:hover {
            filter: brightness(1.12);
        }
        #floating-menu-items .fab-danger {
            background: linear-gradient(135deg, #DC2626, #EF4444) !important;
            color: #fff !important;
            border-color: transparent !important;
        }
        #floating-menu-items .fab-danger:hover {
            filter: brightness(1.12);
        }
        #floating-menu-backdrop {
            position: fixed; inset: 0; z-index: 9996;
            background: rgba(0, 0, 0, 0.25); backdrop-filter: blur(2px);
            display: none; animation: floatingMenuOverlayIn 0.2s ease-out forwards;
        }
        #floating-menu-backdrop.open { display: block; }
        @media (max-width: 480px) {
            #floating-menu-items a,
            #floating-menu-items button {
                min-width: 200px; font-size: 13px; padding: 10px 16px;
            }
            #floating-fab { width: 54px; height: 54px; font-size: 23px; bottom: 38px; }
            #floating-fab .fab-icon { width: 24px; height: 18px; }
            #floating-fab .fab-icon .bar2 { top: 7.5px; }
            #floating-fab .fab-icon .bar3 { top: 15px; }
            #floating-fab.active .fab-icon .bar1,
            #floating-fab.active .fab-icon .bar3 {
                top: 7.5px;
            }
            #floating-menu-items { bottom: 104px; }
        }
    `;
  document.head.appendChild(style);
};
const rebuildFloatingMenuItems = () => {
  if (!floatingMenuEl) return;
  floatingMenuEl.innerHTML = "";
  const headerEl = document.querySelector("header");
  if (!headerEl) {
    updateFabVisibility();
    return;
  }
  const role =
    isReallyLoggedIn() && window.globalUserProfileData
      ? window.globalUserProfileData.role
      : null;
  const baseColor = getHeaderColorByRole(role);
  const allItems = Array.from(headerEl.querySelectorAll("a, button")).reverse();
  allItems.forEach((item) => {
    if (item.classList.contains("hidden")) return;
    if (item.style.display === "none") return;
    if (!item.textContent.trim()) return;
    if (item.id === "logout-button") return;
    let el;
    if (item.tagName === "A") {
      el = document.createElement("a");
      el.href = item.getAttribute("href") || "#";
    } else {
      el = document.createElement("button");
      el.type = "button";
    }
    el.textContent = item.textContent.trim();
    el.dataset.sourceId = item.id || "";
    el.style.background = baseColor;
    el.classList.add("fab-colored");
    if (item.id === "auth-link") {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        closeFloatingMenu();
        openLoginModal();
      });
    } else {
      el.addEventListener("click", () => closeFloatingMenu());
    }
    floatingMenuEl.appendChild(el);
  });
  updateFabVisibility();
};
const openFloatingMenu = () => {
  if (!floatingMenuEl || !floatingButtonEl) return;
  floatingMenuOpen = true;
  floatingMenuEl.classList.remove("closing");
  floatingMenuEl.classList.add("open");
  floatingButtonEl.classList.add("active");
  floatingButtonEl.style.background = "";
  const backdrop = document.getElementById("floating-menu-backdrop");
  if (backdrop) backdrop.classList.add("open");
  floatingButtonEl.setAttribute("aria-expanded", "true");
  floatingButtonEl.setAttribute("aria-label", "Zavrieť menu");
};
const closeFloatingMenu = () => {
  if (!floatingMenuEl || !floatingButtonEl) return;
  if (!floatingMenuOpen) return;
  floatingMenuOpen = false;
  floatingMenuEl.classList.add("closing");
  floatingButtonEl.classList.remove("active");
  const backdrop = document.getElementById("floating-menu-backdrop");
  if (backdrop) backdrop.classList.remove("open");
  floatingButtonEl.setAttribute("aria-expanded", "false");
  floatingButtonEl.setAttribute("aria-label", "Otvoriť menu");
  applyFabColor();
  setTimeout(() => {
    if (!floatingMenuOpen) {
      floatingMenuEl.classList.remove("open", "closing");
    }
  }, 220);
};
const toggleFloatingMenu = () => {
  if (floatingMenuOpen) closeFloatingMenu();
  else openFloatingMenu();
};
const createFloatingMenu = () => {
  if (document.getElementById("floating-fab")) return;
  if (window.parent && window.parent !== window) {
    const headerEl = document.querySelector("header");
    if (headerEl) headerEl.style.display = "none";
    return;
  }
  ensureFloatingMenuStyles();
  const backdrop = document.createElement("div");
  backdrop.id = "floating-menu-backdrop";
  backdrop.addEventListener("click", closeFloatingMenu);
  document.body.appendChild(backdrop);
  floatingMenuEl = document.createElement("div");
  floatingMenuEl.id = "floating-menu-items";
  document.body.appendChild(floatingMenuEl);
  floatingButtonEl = document.createElement("button");
  floatingButtonEl.id = "floating-fab";
  floatingButtonEl.style.display = "none";
  floatingButtonEl.setAttribute("aria-label", "Otvoriť menu");
  floatingButtonEl.setAttribute("aria-expanded", "false");
  floatingButtonEl.innerHTML = `
        <span class="fab-icon">
            <span class="bar bar1"></span>
            <span class="bar bar2"></span>
            <span class="bar bar3"></span>
        </span>
    `;
  floatingButtonEl.addEventListener("click", toggleFloatingMenu);
  document.body.appendChild(floatingButtonEl);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && floatingMenuOpen) closeFloatingMenu();
  });
  rebuildFloatingMenuItems();
  applyFabColor();
  updateFabVisibility();
};
const loadHeaderHtml = async () => {
  const placeholder = document.getElementById("header-placeholder");
  if (!placeholder) return;
  if (placeholder.querySelector("header")) {
    placeholder.querySelector("header").style.display = "none";
    return;
  }
  try {
    const response = await fetch("header.html");
    if (!response.ok) throw new Error("HTTP " + response.status);
    const html = await response.text();
    placeholder.innerHTML = html;
    const headerEl = placeholder.querySelector("header");
    if (headerEl) {
      headerEl.style.display = "none";
    }
  } catch (e) {}
};
const ensureVolunteerRegistrationLink = () => {
  const header = document.querySelector("#header-placeholder header");
  if (!header || header.querySelector("#public-volunteer-register-link")) {
    return;
  }
  const container =
    header.querySelector("#registration-header-link")?.parentElement ||
    header.querySelector("div");
  if (!container) return;
  const link = document.createElement("a");
  link.id = "public-volunteer-register-link";
  link.href = "volunteer-register";
  link.className =
    "text-lg font-semibold transition-colors duration-200 hidden";
  link.dataset.page = "volunteer-register";
  link.textContent = "Registrácia dobrovoľníkov";
  container.appendChild(link);
};
window.loadHeaderAndScripts = async () => {
  try {
    await loadHeaderHtml();
    ensureVolunteerRegistrationLink();
    createFloatingMenu();
    const authLinkEl = document.getElementById("auth-link");
    if (authLinkEl) {
      authLinkEl.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        openLoginModal();
      });
    }
    initializeNavigationVisibility();
    initializeNavHoverStyles();
    const registrationHeaderText = document.getElementById(
      "registration-header-text",
    );
    if (registrationHeaderText) registrationHeaderText.classList.add("hidden");
    const waitForDb = (timeout = 5000) =>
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
    const dbReady = await waitForDb();
    if (!dbReady || !window.db) return;
    window.addEventListener("globalDataUpdated", (event) => {
      window.isGlobalAuthReady = true;
      setupFirestoreListeners();
      updateHeaderLinks(event.detail);
    });
    if (window.isGlobalAuthReady) {
      setupFirestoreListeners();
      updateHeaderLinks(window.globalUserProfileData);
    }
  } catch (error) {}
};
if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", window.loadHeaderAndScripts);
} else {
  window.loadHeaderAndScripts();
}
