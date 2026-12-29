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
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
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
  if (!dialCode) {
    return phoneNumber;
  }
  number = number.replace(/\s/g, "");
  let formattedNumber = "";
  while (number.length > 0) {
    formattedNumber += number.substring(0, 3);
    number = number.substring(3);
    if (number.length > 0) {
      formattedNumber += " ";
    }
  }
  return `${dialCode} ${formattedNumber}`.trim();
};
const formatNotificationMessage = (text) => {
  if (Array.isArray(text)) {
    return text.map((item) => formatNotificationMessage(item)).join("<br>");
  }
  const parts = text.split("'");
  if (parts.length < 3) {
    return text;
  }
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
  if (Array.isArray(message)) {
    message = message.join("<br>");
  }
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
  setTimeout(() => {
    notificationElement.classList.remove("translate-x-full");
  }, 10);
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
            @keyframes loginModalOverlayIn {
                from { opacity: 0; }
                to   { opacity: 1; }
            }
            @keyframes loginModalOverlayOut {
                from { opacity: 1; }
                to   { opacity: 0; }
            }
            @keyframes loginModalBoxIn {
                from { transform: translateY(-100vh); opacity: 0; }
                to   { transform: translateY(0);      opacity: 1; }
            }
            @keyframes loginModalBoxOut {
                from { transform: translateY(0);       opacity: 1; }
                to   { transform: translateY(-100vh);  opacity: 0; }
            }
        `;
    document.head.appendChild(styleEl);
  }
  const overlay = document.createElement("div");
  overlay.id = "login-modal-overlay";
  overlay.style.cssText = `
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.6);
        z-index: 99999;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        backdrop-filter: blur(3px);
        animation: loginModalOverlayIn 0.3s ease-out forwards;
    `;
  const modal = document.createElement("div");
  modal.style.cssText = `
        position: relative;
        width: 100%;
        max-width: 480px;
        height: 70vh;
        max-height: 440px;
        background: #fff;
        border-radius: 16px;
        box-shadow: 0 20px 60px rgba(0,0,0,0.4);
        overflow: hidden;
        display: flex;
        flex-direction: column;
        animation: loginModalBoxIn 0.35s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    `;
  const closeBtn = document.createElement("button");
  closeBtn.innerHTML = "✕";
  closeBtn.setAttribute("aria-label", "Zavrieť");
  closeBtn.style.cssText = `
        position: absolute;
        top: 10px;
        right: 12px;
        z-index: 2;
        width: 36px;
        height: 36px;
        border: none;
        border-radius: 50%;
        background: rgba(0,0,0,0.08);
        color: #333;
        font-size: 20px;
        cursor: pointer;
        line-height: 1;
    `;
  closeBtn.onmouseover = () => (closeBtn.style.background = "rgba(0,0,0,0.18)");
  closeBtn.onmouseout = () => (closeBtn.style.background = "rgba(0,0,0,0.08)");
  const iframe = document.createElement("iframe");
  iframe.src = "login";
  iframe.addEventListener("load", () => {
    try {
      const iframeFooter = iframe.contentDocument?.getElementById(
        "footer-placeholder",
      );
      if (iframeFooter) iframeFooter.style.display = "none";
    } catch (e) {}
  });
  iframe.style.cssText = `
        width: 100%;
        height: 100%;
        border: none;
        flex: 1;
    `;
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
  referee: "#007800",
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
  const headerColor = getHeaderColorByRole(role);
  let hex = headerColor.replace("#", "");
  if (hex.length === 3) {
    hex = hex
      .split("")
      .map((c) => c + c)
      .join("");
  }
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
const setupUserSettingsListener = (userId) => {
  if (!window.db || !userId) {
    return null;
  }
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
        if (userData.hasOwnProperty("displayNotifications")) {
          currentDisplayNotifications = userData.displayNotifications;
        } else {
          currentDisplayNotifications = false;
        }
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
  if (!window.db || !userId) {
    return false;
  }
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
  if (!window.db) {
    return;
  }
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
  if (!window.db) {
    return;
  }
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
    if (pageId === "volunteer-register" && isReallyLoggedIn()) {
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
    if (pageId === "catering") {
      isVisible = pageConfig && pageConfig.visible === true;
    }
    if (pageId === "transport") {
      isVisible = pageConfig && pageConfig.visible === true;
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
  const registerLink = document.getElementById("register-link");
  if (registerLink) {
    updateRegistrationLinkVisibility(window.globalUserProfileData);
  }
  const homeLink = document.getElementById("home-link");
  if (homeLink) {
    homeLink.classList.remove("hidden");
    homeLink.style.display = "";
  }
};
const initializeNavigationVisibility = () => {
  const publicNavLinks = document.querySelectorAll("[data-page]");
  publicNavLinks.forEach((link) => {
    const pageId = link.getAttribute("data-page");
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
  ],
  club: ["logged-in-my-data", "logged-in-rosters", "logged-in-teams"],
  hall: ["logged-in-my-data", "logged-in-matches-hall"],
  volunteer: ["logged-in-my-data"],
  referee: ["logged-in-my-data"],
};
const hasAccessToPage = (userRole, currentPage) => {
  if (!userRole || !currentPage) return false;
  if (!roleAccess[userRole]) return false;
  return roleAccess[userRole].includes(currentPage);
};
const checkCurrentPageAccess = () => {
  const currentPath = window.location.pathname;
  const currentPage = currentPath.split("/").pop().replace(/\.html$/, "");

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
    ["admin-register", "volunteer-register"].includes(currentPage)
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
  if (allowedPages.includes(currentPage)) {
    return true;
  }
  let pageId = currentPage;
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
  const pageConfig = pagesVisibility[pageId];
  if (!pageConfig) {
    return true;
  }
  if (pageConfig.visible === false) {
    window.location.href = "index";
    return false;
  }
  return true;
};
const getHoverColorByRole = (role) => {
  switch (role) {
    case "admin":
      return "#e3f2fd";
    case "hall":
      return "#fef3e2";
    case "club":
      return "#f3e5f5";
    case "referee":
      return "#e8f5e9";
    case "volunteer":
      return "#fff3e0";
    default:
      return "#e3f2fd";
  }
};
const updateHeaderRegistrationText = (isRegistrationOpen) => {
  const registrationHeaderLink = document.getElementById(
    "registration-header-link",
  );
  if (registrationHeaderLink) {
    registrationHeaderLink.classList.add("hidden");
  }
  if (!hasCategories) {
    registrationHeaderLink.classList.add("hidden");
    return;
  }
  const isLoggedIn = isReallyLoggedIn();
  if (isLoggedIn) {
    registrationHeaderLink.classList.add("hidden");
    return;
  }
  if (isRegistrationOpen) {
    registrationHeaderLink.classList.remove("hidden");
    registrationHeaderLink.textContent = "Registrácia klubov/tímov";
    registrationHeaderLink.href = "register";
  } else {
    registrationHeaderLink.classList.add("hidden");
  }
};
const isRegistrationOpen = () => {
  if (!hasCategories) {
    return false;
  }
  if (
    !registrationDates ||
    !registrationDates.registrationStartDate ||
    !registrationDates.registrationEndDate
  ) {
    return false;
  }
  const now = new Date();
  const registrationStart = registrationDates.registrationStartDate.toDate();
  const registrationEnd = registrationDates.registrationEndDate.toDate();
  return now >= registrationStart && now <= registrationEnd;
};
const updateHeaderLinks = (userProfileData) => {
  const authLink = document.getElementById("auth-link");
  const profileLink = document.getElementById("profile-link");
  const logoutButton = document.getElementById("logout-button");
  const headerElement = document.querySelector("header");
  const navLinks = document.querySelectorAll(
    "header a, header button:not(.header-nav-arrow)",
  );
  if (!authLink || !profileLink || !logoutButton || !headerElement) {
    return;
  }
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
    logoutButton.classList.add("hidden");
    const registerLink = document.getElementById("register-link");
    if (registerLink) {
      registerLink.classList.add("hidden");
    }
    const registrationHeaderText = document.getElementById(
      "registration-header-text",
    );
    if (registrationHeaderText) {
      registrationHeaderText.classList.add("hidden");
    }
    const hoverTextColor = getHeaderHoverTextColorByRole(null);
    navLinks.forEach((link) => {
      link.removeEventListener("mouseenter", link._mouseEnterHandler);
      link.removeEventListener("mouseleave", link._mouseLeaveHandler);
      link._mouseEnterHandler = function () {
        this.style.color = hoverTextColor;
      };
      link._mouseLeaveHandler = function () {
        this.style.color = "";
      };
      link.addEventListener("mouseenter", link._mouseEnterHandler);
      link.addEventListener("mouseleave", link._mouseLeaveHandler);
    });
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
      logoutButton.classList.remove("hidden");
      headerElement.style.backgroundColor = getHeaderColorByRole(
        userProfileData.role,
      );
      const hoverTextColor = getHeaderHoverTextColorByRole(
        userProfileData.role,
      );
      navLinks.forEach((link) => {
        link.removeEventListener("mouseenter", link._mouseEnterHandler);
        link.removeEventListener("mouseleave", link._mouseLeaveHandler);
        link._mouseEnterHandler = function () {
          this.style.color = hoverTextColor;
        };
        link._mouseLeaveHandler = function () {
          this.style.color = "";
        };
        link.addEventListener("mouseenter", link._mouseEnterHandler);
        link.addEventListener("mouseleave", link._mouseLeaveHandler);
      });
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
      logoutButton.classList.add("hidden");
      headerElement.style.backgroundColor = getHeaderColorByRole(null);
      const hoverTextColor = getHeaderHoverTextColorByRole(null);
      navLinks.forEach((link) => {
        link.removeEventListener("mouseenter", link._mouseEnterHandler);
        link.removeEventListener("mouseleave", link._mouseLeaveHandler);
        link._mouseEnterHandler = function () {
          this.style.color = hoverTextColor;
        };
        link._mouseLeaveHandler = function () {
          this.style.color = "";
        };
        link.addEventListener("mouseenter", link._mouseEnterHandler);
        link.addEventListener("mouseleave", link._mouseLeaveHandler);
      });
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
};
const initializeNavHoverStyles = () => {
  const navLinks = document.querySelectorAll(
    "header a, header button:not(.header-nav-arrow)",
  );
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
const updateRegistrationLinkVisibility = (userProfileData) => {
  const registerLink = document.getElementById("register-link");
  if (!registerLink) return;
  const isRegistrationOpenNow = isRegistrationOpen();
  const shouldShowRegisterLink =
    hasCategories && isRegistrationOpenNow && !isReallyLoggedIn();
  if (shouldShowRegisterLink) {
    registerLink.classList.remove("hidden");
    registerLink.href = "register";
  } else {
    registerLink.classList.add("hidden");
  }
};
const setupNotificationListenerForAdmin = (userProfileData) => {
  if (unsubscribeFromNotifications) {
    return;
  }
  if (!userProfileData || userProfileData.role !== "admin") {
    return;
  }
  if (window.isAnonymousUser === true) {
    return;
  }
  notificationListenerSetupCount++;
  if (!window.db) {
    return;
  }
  const notificationsCollectionRef = collection(window.db, "notifications");
  unsubscribeFromNotifications = onSnapshot(
    notificationsCollectionRef,
    async (snapshot) => {
      const auth = getAuth();
      const userId = auth.currentUser ? auth.currentUser.uid : null;
      if (!userId) {
        return;
      }
      if (window.isAnonymousUser === true) {
        return;
      }
      let unreadCount = 0;
      const allNotifications = snapshot.docs.map((doc) => ({
        id: doc.id,
        data: doc.data(),
      }));
      allNotifications.forEach((notification) => {
        const seenBy = notification.data.seenBy || [];
        if (!seenBy.includes(userId)) {
          unreadCount++;
        }
      });
      if (window.globalUserProfileData) {
        window.globalUserProfileData.unreadNotificationCount = unreadCount;
        window.dispatchEvent(
          new CustomEvent("globalDataUpdated", {
            detail: window.globalUserProfileData,
          }),
        );
      }
      if (!currentDisplayNotifications) {
        return;
      }
      if (unreadCount >= 3) {
        let message = "";
        if (unreadCount >= 5) {
          message = `Máte ${unreadCount} nových neprečítaných upozornení.`;
        } else {
          message = `Máte ${unreadCount} nové neprečítané upozornenia.`;
        }
        showDatabaseNotification(message, "info");
      }
      snapshot.docChanges().forEach(async (change) => {
        if (change.type === "added") {
          if (!currentDisplayNotifications) {
            return;
          }
          const newNotification = change.doc.data();
          const notificationId = change.doc.id;
          const seenBy = newNotification.seenBy || [];
          if (
            !seenBy.includes(userId) &&
            !shownNotificationIds.has(notificationId)
          ) {
            shownNotificationIds.add(notificationId);
            let changesMessage = "";
            if (newNotification.changes) {
              if (Array.isArray(newNotification.changes)) {
                changesMessage = newNotification.changes;
              } else {
                changesMessage = String(newNotification.changes);
              }
            } else if (newNotification.message) {
              changesMessage = newNotification.message;
            } else if (newNotification.content) {
              changesMessage = newNotification.content;
            } else {
              changesMessage = "Nová notifikácia";
            }
            if (newNotification.userEmail) {
              if (Array.isArray(changesMessage)) {
                changesMessage = `Používateľ ${newNotification.userEmail}:<br>${changesMessage.join("<br>")}`;
              } else {
                changesMessage = `Používateľ ${newNotification.userEmail}: ${changesMessage}`;
              }
            } else if (Array.isArray(changesMessage)) {
              changesMessage = changesMessage.join("<br>");
            }
            showDatabaseNotification(
              changesMessage,
              newNotification.type || "info",
            );
            const notificationDocRef = doc(
              window.db,
              "notifications",
              notificationId,
            );
            try {
              await updateDoc(notificationDocRef, {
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
  if (!window.db) {
    return;
  }
  if (isFirestoreListenersSetup) {
    return;
  }
  try {
    const registrationDocRef = doc(window.db, "settings", "registration");
    onSnapshot(
      registrationDocRef,
      (docSnap) => {
        if (docSnap.exists()) {
          registrationDates = docSnap.data();
          window.registrationDates = registrationDates;
        } else {
          registrationDates = null;
          window.registrationDates = null;
        }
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
          window.hasCategories = hasCategories;
        } else {
          hasCategories = false;
          window.hasCategories = false;
        }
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
    if (registrationCheckIntervalId) {
      clearInterval(registrationCheckIntervalId);
    }
    registrationCheckIntervalId = setInterval(() => {
      if (registrationDates) {
        updateHeaderRegistrationText(isRegistrationOpen());
        updateRegistrationLinkVisibility(window.globalUserProfileData);
      }
    }, 1000);
    window.addEventListener("beforeunload", () => {
      if (registrationCheckIntervalId) {
        clearInterval(registrationCheckIntervalId);
      }
      if (unsubscribeFromNotifications) {
        unsubscribeFromNotifications();
      }
      if (unsubscribeFromUserSettings) {
        unsubscribeFromUserSettings();
      }
      if (unsubscribeFromPagesVisibility) {
        unsubscribeFromPagesVisibility();
      }
      if (unsubscribeFromAccommodationVisibility) {
        unsubscribeFromAccommodationVisibility();
      }
    });
    isFirestoreListenersSetup = true;
  } catch (error) {}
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
const setupHeaderNavScroll = () => {
  if (document.getElementById("header-nav-scroll-wrapper")) return;
  const linkIds = [
    "public-teams-in-groups-link",
    "public-matches-link",
    "public-tables-link",
    "public-teams-link",
    "public-catering-link",
    "public-transport-link",
    "public-statistics-link",
    "public-map-link",
    "public-accommodation-link",
  ];
  const links = linkIds
    .map((id) => document.getElementById(id))
    .filter(Boolean);
  if (links.length === 0) return;
  const container = links[0].parentElement;
  if (!container || links.some((link) => link.parentElement !== container)) {
    return;
  }
  if (!document.getElementById("header-nav-scrollbar-style")) {
    const style = document.createElement("style");
    style.id = "header-nav-scrollbar-style";
    style.textContent = `
      #header-nav-scroll {
        scrollbar-width: none;
        -ms-overflow-style: none;
      }
      #header-nav-scroll::-webkit-scrollbar {
        display: none;
      }
      #header-nav-scroll a {
        flex-shrink: 0;
      }
    `;
    document.head.appendChild(style);
  }
  container.style.minWidth = "0";
  container.style.flex = "1";
  const wrapper = document.createElement("div");
  wrapper.id = "header-nav-scroll-wrapper";
  wrapper.style.cssText =
    "display:flex;align-items:center;flex:1 1 0%;min-width:0;max-width:100%;margin-left:8px;";
  const scrollBox = document.createElement("div");
  scrollBox.id = "header-nav-scroll";
  scrollBox.style.cssText =
    "display:flex;align-items:center;gap:24px;overflow-x:auto;overflow-y:hidden;scroll-behavior:smooth;scrollbar-width:none;-ms-overflow-style:none;flex:1 1 auto;min-width:0;";
  const createArrow = (direction) => {
    const button = document.createElement("button");
    button.type = "button";
    button.id = `header-nav-scroll-${direction}`;
    button.className = "header-nav-arrow";
    button.setAttribute("aria-controls", "header-nav-scroll");
    button.setAttribute(
      "aria-label",
      direction === "left"
        ? "Posunúť odkazy doľava"
        : "Posunúť odkazy doprava",
    );
    button.textContent = direction === "left" ? "‹" : "›";
    button.style.cssText =
      "flex-shrink:0;margin:0 8px;width:28px;height:28px;padding:0;border:none;border-radius:50%;background:rgba(255,255,255,0.2);color:#fff;font-size:20px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;";
    button.addEventListener("click", () => {
      const left = direction === "left" ? -200 : 200;
      if (scrollBox.scrollBy) {
        scrollBox.scrollBy({ left, behavior: "smooth" });
      } else {
        scrollBox.scrollLeft += left;
      }
    });
    let hoverScrollInterval = null;
    const scrollOnHover = () => {
      const left = direction === "left" ? -10 : 10;
      if (scrollBox.scrollBy) {
        scrollBox.scrollBy({ left, behavior: "auto" });
      } else {
        scrollBox.scrollLeft += left;
      }
    };
    const stopHoverScroll = () => {
      if (hoverScrollInterval !== null) {
        clearInterval(hoverScrollInterval);
        hoverScrollInterval = null;
      }
    };
    button.addEventListener("mouseenter", () => {
      stopHoverScroll();
      scrollOnHover();
      hoverScrollInterval = setInterval(scrollOnHover, 30);
    });
    button.addEventListener("mouseleave", stopHoverScroll);
    button.addEventListener("blur", stopHoverScroll);
    return button;
  };
  const leftArrow = createArrow("left");
  const rightArrow = createArrow("right");
  const updateArrowVisibility = () => {
    const canScrollLeft = scrollBox.scrollLeft > 0;
    const canScrollRight =
      scrollBox.scrollLeft + scrollBox.clientWidth <
      scrollBox.scrollWidth - 1;
    leftArrow.style.display = "flex";
    rightArrow.style.display = "flex";
    leftArrow.style.visibility = canScrollLeft ? "visible" : "hidden";
    rightArrow.style.visibility = canScrollRight ? "visible" : "hidden";
  };
  const scheduleArrowVisibilityUpdate = () => {
    updateArrowVisibility();
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(updateArrowVisibility);
    }
  };
  scrollBox.addEventListener("scroll", scheduleArrowVisibilityUpdate);
  if (typeof window !== "undefined") {
    window.addEventListener("resize", scheduleArrowVisibilityUpdate);
  }
  if (typeof MutationObserver !== "undefined") {
    const observer = new MutationObserver(scheduleArrowVisibilityUpdate);
    observer.observe(scrollBox, {
      attributes: true,
      childList: true,
      subtree: true,
      attributeFilter: ["class", "style"],
    });
  }
  scheduleArrowVisibilityUpdate();
  wrapper.appendChild(leftArrow);
  wrapper.appendChild(scrollBox);
  wrapper.appendChild(rightArrow);
  container.insertBefore(wrapper, links[0]);
  links.forEach((link) => scrollBox.appendChild(link));
};
window.loadHeaderAndScripts = async () => {
  try {
    const headerPlaceholder = document.getElementById("header-placeholder");
    const response = await fetch("header");
    if (!response.ok) throw new Error("Chyba pri načítaní header");
    const headerHtml = await response.text();
    if (headerPlaceholder) {
      headerPlaceholder.innerHTML = headerHtml;
    }
    ensureVolunteerRegistrationLink();
    setupHeaderNavScroll();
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
    if (registrationHeaderText) {
      registrationHeaderText.classList.add("hidden");
    }
    const logoutButton = document.getElementById("logout-button");
    if (logoutButton) {
      logoutButton.addEventListener("click", handleLogout);
    }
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
