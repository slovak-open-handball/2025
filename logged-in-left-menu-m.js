import {
  getFirestore,
  doc,
  updateDoc,
  setDoc,
  collection,
  query,
  where,
  getDocs,
  onSnapshot,
} from "./firestore.js";
let leftMenuOpen = false;
let leftMenuEl = null;
let leftMenuButtonEl = null;
let leftMenuReady = false;
let unsubscribeNotifications = null;
const getColorForRole = (role) => {
  switch (role) {
    case "admin":
      return "#47b3ff";
    case "hall":
      return "#b06835";
    case "club":
      return "#9333EA";
    case "hostel":
      return "#007800";
    case "volunteer":
      return "#FFAC1C";
    default:
      return "#1D4ED8";
  }
};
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
const checkPageVisibility = async (db, pageId) => {
  const defaultVisible = ["category-creation", "group-creation"].includes(
    pageId,
  );
  try {
    const pagesSnapshot = await getDocs(collection(db, "pages"));
    let isVisible = defaultVisible;
    pagesSnapshot.forEach((d) => {
      if (d.id === pageId) {
        const data = d.data();
        isVisible =
          data.visible !== undefined ? data.visible === true : defaultVisible;
      }
    });
    return isVisible;
  } catch (error) {
    return false;
  }
};
const updateMenuText = (userProfileData) => {
  const myDataLinkSpan = document.querySelector(
    '#menu-placeholder a[href="logged-in-my-data"] .whitespace-nowrap',
  );
  if (myDataLinkSpan && userProfileData) {
    myDataLinkSpan.textContent =
      userProfileData.role === "club" ? "Kontaktná osoba" : "Moje údaje";
  }
  const sourceMenu = document.querySelector("#menu-placeholder #left-menu");
  if (sourceMenu) {
    const sourceMyDataSpan = sourceMenu.querySelector(
      'a[href="logged-in-my-data"] .whitespace-nowrap',
    );
    if (sourceMyDataSpan && userProfileData) {
      sourceMyDataSpan.textContent =
        userProfileData.role === "club" ? "Kontaktná osoba" : "Moje údaje";
    }
  }
};
const applyRoleBasedVisibility = async (userProfileData) => {
  if (!userProfileData || !userProfileData.role) return;
  const db = window.db;
  const allIds = [
    "add-categories-link",
    "add-groups-link",
    "tournament-settings-link",
    "all-registrations-link",
    "all-users-link",
    "notifications-link",
    "team-rosters-link",
    "teams-in-groups-link",
    "map-link",
    "teams-accommodation-link",
    "teams-in-hostel-link",
    "matches-link",
    "matches-hall-link",
    "catering-link",
    "teams-link",
    "export-link",
    "data-usage-link",
    "transport-link",
  ];
  allIds.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
  });
  if (userProfileData.role === "admin") {
    const showIds = [
      "tournament-settings-link",
      "all-registrations-link",
      "all-users-link",
      "notifications-link",
      "teams-in-groups-link",
      "map-link",
      "teams-accommodation-link",
      "matches-link",
      "catering-link",
      "export-link",
      "data-usage-link",
      "transport-link",
    ];
    showIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.remove("hidden");
    });
    if (db) {
      const isCategoryVisible = await checkPageVisibility(
        db,
        "category-creation",
      );
      const el = document.getElementById("add-categories-link");
      if (el) {
        if (isCategoryVisible) {
          el.classList.remove("hidden");
        } else {
          el.classList.add("hidden");
        }
      }
      const isGroupVisible = await checkPageVisibility(
        db,
        "group-creation",
      );
      const groupEl = document.getElementById("add-groups-link");
      if (groupEl) {
        if (isGroupVisible) {
          groupEl.classList.remove("hidden");
        } else {
          groupEl.classList.add("hidden");
        }
      }
    }
  } else if (userProfileData.role === "club") {
    const teamRostersLink = document.getElementById("team-rosters-link");
    if (teamRostersLink) teamRostersLink.classList.remove("hidden");
    const teamsLink = document.getElementById("teams-link");
    if (teamsLink) teamsLink.classList.remove("hidden");
  } else if (userProfileData.role === "hall") {
    const matchesHallLink = document.getElementById("matches-hall-link");
    if (matchesHallLink) matchesHallLink.classList.remove("hidden");
  } else if (userProfileData.role === "hostel") {
    const teamsInHostelLink = document.getElementById("teams-in-hostel-link");
    if (teamsInHostelLink) teamsInHostelLink.classList.remove("hidden");
  }
};
const updateUnreadBadge = (count) => {
  const isAdmin =
    window.globalUserProfileData &&
    window.globalUserProfileData.role === "admin";
  const fabBadge = document.getElementById("left-fab-badge");
  if (fabBadge) {
    if (isAdmin && count > 0) {
      fabBadge.textContent = count > 99 ? "99+" : count;
      fabBadge.style.display = "flex";
    } else {
      fabBadge.style.display = "none";
    }
  }
  const itemBadge = document.querySelector(
    '#left-floating-menu-items a[data-source-id="notifications-link"] .menu-item-badge',
  );
  if (itemBadge) {
    if (isAdmin && count > 0) {
      itemBadge.textContent = count > 99 ? "99+" : count;
      itemBadge.style.display = "inline-flex";
    } else {
      itemBadge.style.display = "none";
    }
  }
};
const loadUnreadNotificationsCount = async () => {
  const isAdmin =
    window.globalUserProfileData &&
    window.globalUserProfileData.role === "admin";
  if (!isAdmin) {
    updateUnreadBadge(0);
    return;
  }
  const userId = window.globalUserProfileData?.id;
  const db = window.db;
  if (!userId || !db) return;
  try {
    const notificationsRef = collection(db, "notifications");
    const querySnapshot = await getDocs(notificationsRef);
    let unreadCount = 0;
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      const seenBy = data.seenBy || [];
      const deletedBy = data.deletedBy || [];
      if (!seenBy.includes(userId) && !deletedBy.includes(userId)) {
        unreadCount++;
      }
    });
    updateUnreadBadge(unreadCount);
  } catch (error) {
    try {
      const userNotificationsRef = collection(
        db,
        "users",
        userId,
        "notifications",
      );
      const q = query(userNotificationsRef, where("read", "==", false));
      const querySnapshot = await getDocs(q);
      updateUnreadBadge(querySnapshot.size);
    } catch (fallbackError) {
      try {
        if (window.notificationsData) {
          const unreadCount = window.notificationsData.filter(
            (n) => !n.read && !n.deletedByMe,
          ).length;
          updateUnreadBadge(unreadCount);
        }
      } catch (globalError) {}
    }
  }
};
const setupNotificationsListener = () => {
  const isAdmin =
    window.globalUserProfileData &&
    window.globalUserProfileData.role === "admin";
  if (!isAdmin) {
    if (unsubscribeNotifications) {
      unsubscribeNotifications();
      unsubscribeNotifications = null;
    }
    return;
  }
  const userId = window.globalUserProfileData?.id;
  const db = window.db;
  if (!userId || !db) return;
  if (unsubscribeNotifications) {
    unsubscribeNotifications();
    unsubscribeNotifications = null;
  }
  try {
    unsubscribeNotifications = onSnapshot(
      collection(db, "notifications"),
      (snapshot) => {
        let unreadCount = 0;
        snapshot.forEach((doc) => {
          const data = doc.data();
          const seenBy = data.seenBy || [];
          const deletedBy = data.deletedBy || [];
          if (!seenBy.includes(userId) && !deletedBy.includes(userId)) {
            unreadCount++;
          }
        });
        updateUnreadBadge(unreadCount);
      },
      (error) => {},
    );
  } catch (e) {}
};
const ensureLeftMenuStyles = () => {
  if (document.getElementById("left-floating-menu-styles")) return;
  const style = document.createElement("style");
  style.id = "left-floating-menu-styles";
  style.textContent = `
        @keyframes leftMenuItemsIn {
            from { opacity: 0; transform: translateY(10px) scale(0.95); }
            to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes leftMenuItemsOut {
            from { opacity: 1; transform: translateY(0) scale(1); }
            to   { opacity: 0; transform: translateY(10px) scale(0.95); }
        }
        @keyframes leftFabPulse {
            0%, 100% { box-shadow: 0 0 0 0 rgba(var(--left-fab-color-rgb, 29, 78, 216), 0.5); }
            50%      { box-shadow: 0 0 0 16px rgba(var(--left-fab-color-rgb, 29, 78, 216), 0); }
        }
        #left-floating-fab {
            position: fixed;
            top: 16px;
            left: 20px;
            z-index: 9998;
            width: 60px;
            height: 60px;
            border-radius: 50%;
            cursor: pointer;
            display: none;
            align-items: center;
            justify-content: center;
            color: var(--left-fab-role-color, #1D4ED8);
            font-size: 26px;
            background: #ffffff;
            border: 2px solid var(--left-fab-role-color, #1D4ED8);
            box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
            transition: transform 0.25s ease, box-shadow 0.25s ease, background 0.25s ease, border-color 0.25s ease;
            animation: leftFabPulse 2.5s ease-in-out infinite;
            --left-fab-color-rgb: 29, 78, 216;
        }
        #left-floating-fab:hover {
            transform: scale(1.08);
            box-shadow: 0 12px 32px rgba(0, 0, 0, 0.22);
        }
        #left-floating-fab.active {
            background: #ffffff;
            border-color: #DC2626;
            color: #DC2626;
            animation: none;
        }
        #left-floating-fab .fab-icon {
            position: relative;
            width: 26px;
            height: 20px;
            display: inline-block;
            pointer-events: none;
        }
        #left-floating-fab .fab-icon .bar {
            position: absolute;
            left: 0;
            width: 100%;
            height: 3px;
            background: currentColor;
            border-radius: 2px;
            transition: transform 0.3s ease, top 0.3s ease, opacity 0.3s ease;
        }
        #left-floating-fab .fab-icon .bar1 { top: 0; }
        #left-floating-fab .fab-icon .bar2 { top: 8.5px; }
        #left-floating-fab .fab-icon .bar3 { top: 17px; }
        #left-floating-fab.active .fab-icon .bar1 {
            top: 8.5px;
            transform: rotate(45deg);
        }
        #left-floating-fab.active .fab-icon .bar2 {
            opacity: 0;
            transform: scaleX(0);
        }
        #left-floating-fab.active .fab-icon .bar3 {
            top: 8.5px;
            transform: rotate(-45deg);
        }
        #left-floating-fab .fab-badge {
            position: absolute;
            top: -4px;
            right: -4px;
            min-width: 20px;
            height: 20px;
            padding: 0 6px;
            background: #dc2626;
            color: #fff;
            font-size: 11px;
            font-weight: 700;
            border-radius: 9999px;
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: 0 2px 6px rgba(220, 38, 38, 0.5);
            pointer-events: none;
            border: 2px solid #fff;
        }
        #left-floating-menu-items {
            position: fixed;
            top: 86px;
            left: 22px;
            z-index: 9997;
            display: none;
            flex-direction: column;
            align-items: flex-start;
            gap: 8px;
            max-height: calc(100vh - 170px);
            overflow-y: auto;
            padding-right: 8px;
            animation: leftMenuItemsIn 0.25s ease-out forwards;
        }
        #left-floating-menu-items.open { display: flex; }
        #left-floating-menu-items.closing { animation: leftMenuItemsOut 0.2s ease-in forwards; }
        #left-floating-menu-items::-webkit-scrollbar { width: 6px; }
        #left-floating-menu-items::-webkit-scrollbar-thumb {
            background: rgba(0,0,0,0.2);
            border-radius: 3px;
        }
        #left-floating-menu-items a,
        #left-floating-menu-items button {
            box-sizing: border-box;
            display: flex;
            align-items: center;
            justify-content: flex-start;
            min-width: 220px;
            padding: 11px 17px;
            border-radius: 9999px;
            background: #fff;
            color: var(--left-item-role-color, #1D4ED8);
            font-weight: 600;
            font-size: 14px;
            text-decoration: none;
            border: 2px solid var(--left-item-role-color, #1D4ED8);
            box-shadow: 0 4px 14px rgba(0,0,0,0.12);
            cursor: pointer;
            transition: transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease, color 0.15s ease, filter 0.15s ease, border-color 0.15s ease;
            white-space: nowrap;
        }
        #left-floating-menu-items a svg,
        #left-floating-menu-items button svg {
            color: inherit;
            stroke: currentColor;
        }
        #left-floating-menu-items a svg *,
        #left-floating-menu-items button svg * {
            stroke: currentColor;
        }
        #left-floating-menu-items a:hover,
        #left-floating-menu-items button:hover {
            transform: translateY(-2px);
            box-shadow: 0 8px 20px rgba(0,0,0,0.18);
        }
        #left-floating-menu-items a.fab-active,
        #left-floating-menu-items button.fab-active {
            background: var(--left-item-role-color, #1D4ED8) !important;
            color: #fff !important;
            border-color: var(--left-item-role-color, #1D4ED8) !important;
            filter: brightness(1.1) saturate(1.1);
            box-shadow: 0 0 0 3px rgba(255,255,255,0.9), 0 8px 22px rgba(0,0,0,0.28);
            font-weight: 700;
            position: relative;
        }
        #left-floating-menu-items a.fab-active::before,
        #left-floating-menu-items button.fab-active::before {
            content: '';
            position: absolute;
            left: -8px;
            top: 50%;
            transform: translateY(-50%);
            width: 4px;
            height: 60%;
            border-radius: 2px;
            background: var(--left-item-role-color, #1D4ED8);
            box-shadow: 0 0 8px var(--left-item-role-color, #1D4ED8);
        }
        #left-floating-menu-items .left-menu-logout {
            --left-item-role-color: #DC2626;
        }
        #left-floating-menu-items .menu-item-badge {
            display: none;
            align-items: center;
            justify-content: center;
            min-width: 20px;
            height: 20px;
            padding: 0 6px;
            margin-left: auto;
            background: #dc2626;
            color: #fff;
            font-size: 11px;
            font-weight: 700;
            border-radius: 9999px;
        }
        #left-floating-menu-backdrop {
            position: fixed;
            inset: 0;
            z-index: 9996;
            background: rgba(0, 0, 0, 0.25);
            backdrop-filter: blur(2px);
            display: none;
        }
        #left-floating-menu-backdrop.open { display: block; }
        @media (max-width: 480px) {
            #left-floating-menu-items a,
            #left-floating-menu-items button {
                box-sizing: border-box;
                min-width: 200px;
                font-size: 13px;
                padding: 9px 15px;
            }
            #left-floating-fab {
                width: 54px;
                height: 54px;
                font-size: 23px;
                top: 10px;
                left: 16px;
            }
            #left-floating-fab .fab-icon { width: 24px; height: 18px; }
            #left-floating-fab .fab-icon .bar2 { top: 7.5px; }
            #left-floating-fab .fab-icon .bar3 { top: 15px; }
            #left-floating-fab.active .fab-icon .bar1,
            #left-floating-fab.active .fab-icon .bar3 {
                top: 7.5px;
            }
            #left-floating-menu-items {
                top: 74px;
                left: 18px;
                max-height: calc(100vh - 150px);
            }
        }
    `;
  document.head.appendChild(style);
};
const applyLeftFabColor = () => {
  if (!leftMenuButtonEl) return;
  const role =
    window.globalUserProfileData && window.globalUserProfileData.role
      ? window.globalUserProfileData.role
      : null;
  const baseColor = getColorForRole(role);
  leftMenuButtonEl.style.setProperty("--left-fab-role-color", baseColor);
  let h = baseColor.replace("#", "");
  if (h.length === 3)
    h = h
      .split("")
      .map((c) => c + c)
      .join("");
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  leftMenuButtonEl.style.setProperty(
    "--left-fab-color-rgb",
    `${r}, ${g}, ${b}`,
  );
};
const updateLeftFabVisibility = () => {
  if (!leftMenuButtonEl) return;
  if (leftMenuReady) {
    const hasItems = leftMenuEl && leftMenuEl.children.length > 0;
    leftMenuButtonEl.style.display = hasItems ? "flex" : "none";
  } else {
    leftMenuButtonEl.style.display = "none";
  }
};
const getMatchKeysForSourceId = (sourceId, href) => {
  switch (sourceId) {
    case "add-categories-link":
      return ["add-categories"];
    case "add-groups-link":
      return ["add-groups"];
    case "tournament-settings-link":
      return ["logged-in-tournament-settings", "tournament-settings"];
    case "all-registrations-link":
      return ["all-registrations"];
    case "all-users-link":
      return ["users"];
    case "notifications-link":
      return ["notifications"];
    case "team-rosters-link":
      return ["rosters"];
    case "teams-in-groups-link":
      return ["teams-in-groups"];
    case "map-link":
      return ["map"];
    case "teams-accommodation-link":
      return ["teams-in-accommodation"];
    case "teams-in-hostel-link":
      return ["teams-in-hostel"];
    case "matches-link":
      return ["matches"];
    case "matches-hall-link":
      return ["matches-hall"];
    case "catering-link":
      return ["catering"];
    case "data-usage-link":
      return ["data-usage"];
    case "export-link":
      return ["export"];
    case "transport-link":
      return ["transport"];
    case "teams-link":
      return ["logged-in-teams"];
    default:
      if (href && href !== "#") {
        if (href === "logged-in-my-data") return ["my-data"];
        return [href];
      }
      return null;
  }
};
const highlightActiveMenuItem = () => {
  if (!leftMenuEl) return;
  const currentPath = window.location.pathname;
  const items = leftMenuEl.querySelectorAll("a, button");
  items.forEach((item) => {
    item.classList.remove("fab-active");
    const sourceId = item.dataset.sourceId || "";
    const href = item.getAttribute("href") || "";
    const matchKeys = getMatchKeysForSourceId(sourceId, href);
    if (!matchKeys) return;
    if (sourceId === "matches-link" && currentPath.includes("matches-hall")) {
      return;
    }
    if (sourceId === "matches-hall-link") {
      const hasMatchesHall = currentPath.includes("matches-hall");
      if (!hasMatchesHall) return;
    }
    const isActive = matchKeys.some((key) => key && currentPath.includes(key));
    if (isActive) {
      item.classList.add("fab-active");
    }
  });
};
const performLogout = async () => {
  closeLeftMenu();
  if (typeof window.handleLogout === "function") {
    try {
      await window.handleLogout();
      return;
    } catch (e) {}
  }
  const headerLogoutBtn = document.getElementById("logout-button");
  if (headerLogoutBtn) {
    headerLogoutBtn.click();
  }
};
const createLogoutMenuItem = () => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "left-menu-logout";
  btn.dataset.sourceId = "logout-button";
  const iconWrapper = document.createElement("span");
  iconWrapper.style.cssText =
    "display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;margin-right:10px;flex-shrink:0;";
  iconWrapper.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
            <polyline points="16 17 21 12 16 7"></polyline>
            <line x1="21" y1="12" x2="9" y2="12"></line>
        </svg>
    `;
  const textSpan = document.createElement("span");
  textSpan.textContent = "Odhlásenie";
  btn.appendChild(iconWrapper);
  btn.appendChild(textSpan);
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    performLogout();
  });
  return btn;
};
const rebuildLeftMenuItems = () => {
  if (!leftMenuEl) return;
  leftMenuEl.innerHTML = "";
  const sourceMenu = document.querySelector("#menu-placeholder #left-menu");
  if (!sourceMenu) {
    updateLeftFabVisibility();
    return;
  }
  const role =
    window.globalUserProfileData && window.globalUserProfileData.role
      ? window.globalUserProfileData.role
      : null;
  const baseColor = getColorForRole(role);
  const allItems = sourceMenu.querySelectorAll("a, button");
  let logoutInserted = false;
  allItems.forEach((item) => {
    if (item.classList.contains("hidden")) return;
    if (item.style.display === "none") return;
    const text = item.textContent.trim();
    if (!text) return;
    if (item.id === "menu-toggle-button") return;
    const isMyDataLink =
      item.tagName === "A" && item.getAttribute("href") === "logged-in-my-data";
    if (isMyDataLink && !logoutInserted) {
      leftMenuEl.appendChild(createLogoutMenuItem());
      logoutInserted = true;
    }
    let el;
    if (item.tagName === "A") {
      el = document.createElement("a");
      el.href = item.getAttribute("href") || "#";
    } else {
      el = document.createElement("button");
      el.type = "button";
    }
    const svg = item.querySelector("svg");
    const spanText = item.querySelector(".whitespace-nowrap");
    const iconWrapper = document.createElement("span");
    iconWrapper.style.cssText =
      "display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;margin-right:10px;flex-shrink:0;";
    if (svg) {
      const clonedSvg = svg.cloneNode(true);
      clonedSvg.style.width = "20px";
      clonedSvg.style.height = "20px";
      iconWrapper.appendChild(clonedSvg);
    }
    const textSpan = document.createElement("span");
    textSpan.textContent = spanText ? spanText.textContent.trim() : text;
    el.appendChild(iconWrapper);
    el.appendChild(textSpan);
    if (item.id === "notifications-link") {
      const badge = document.createElement("span");
      badge.className = "menu-item-badge";
      el.appendChild(badge);
    }
    el.dataset.sourceId = item.id || "";
    el.style.setProperty("--left-item-role-color", baseColor);
    el.addEventListener("click", () => closeLeftMenu());
    leftMenuEl.appendChild(el);
  });
  if (!logoutInserted) {
    leftMenuEl.appendChild(createLogoutMenuItem());
  }
  updateLeftFabVisibility();
  highlightActiveMenuItem();
};
const openLeftMenu = () => {
  if (!leftMenuEl || !leftMenuButtonEl) return;
  leftMenuOpen = true;
  highlightActiveMenuItem();
  leftMenuEl.classList.remove("closing");
  leftMenuEl.classList.add("open");
  leftMenuButtonEl.classList.add("active");
  leftMenuButtonEl.style.background = "";
  const backdrop = document.getElementById("left-floating-menu-backdrop");
  if (backdrop) backdrop.classList.add("open");
  leftMenuButtonEl.setAttribute("aria-expanded", "true");
  leftMenuButtonEl.setAttribute("aria-label", "Zavrieť menu");
};
const closeLeftMenu = () => {
  if (!leftMenuEl || !leftMenuButtonEl) return;
  if (!leftMenuOpen) return;
  leftMenuOpen = false;
  leftMenuEl.classList.add("closing");
  leftMenuButtonEl.classList.remove("active");
  const backdrop = document.getElementById("left-floating-menu-backdrop");
  if (backdrop) backdrop.classList.remove("open");
  leftMenuButtonEl.setAttribute("aria-expanded", "false");
  leftMenuButtonEl.setAttribute("aria-label", "Otvoriť menu");
  applyLeftFabColor();
  setTimeout(() => {
    if (!leftMenuOpen) {
      leftMenuEl.classList.remove("open", "closing");
    }
  }, 220);
};
const toggleLeftMenu = () => {
  if (leftMenuOpen) closeLeftMenu();
  else openLeftMenu();
};
const createLeftFloatingMenu = () => {
  if (document.getElementById("left-floating-fab")) return;
  if (window.parent && window.parent !== window) return;
  ensureLeftMenuStyles();
  const backdrop = document.createElement("div");
  backdrop.id = "left-floating-menu-backdrop";
  backdrop.addEventListener("click", closeLeftMenu);
  document.body.appendChild(backdrop);
  leftMenuEl = document.createElement("div");
  leftMenuEl.id = "left-floating-menu-items";
  document.body.appendChild(leftMenuEl);
  leftMenuButtonEl = document.createElement("button");
  leftMenuButtonEl.id = "left-floating-fab";
  leftMenuButtonEl.style.display = "none";
  leftMenuButtonEl.setAttribute("aria-label", "Otvoriť menu");
  leftMenuButtonEl.setAttribute("aria-expanded", "false");
  leftMenuButtonEl.innerHTML = `
        <span class="fab-icon">
            <span class="bar bar1"></span>
            <span class="bar bar2"></span>
            <span class="bar bar3"></span>
        </span>
        <span id="left-fab-badge" class="fab-badge" style="display:none;"></span>
    `;
  leftMenuButtonEl.addEventListener("click", toggleLeftMenu);
  document.body.appendChild(leftMenuButtonEl);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && leftMenuOpen) closeLeftMenu();
  });
  window.addEventListener("popstate", () => {
    highlightActiveMenuItem();
  });
  window.addEventListener("pageshow", () => {
    highlightActiveMenuItem();
  });
  rebuildLeftMenuItems();
  applyLeftFabColor();
  updateLeftFabVisibility();
};
const loadLeftMenuHtml = async () => {
  const menuPlaceholder = document.getElementById("menu-placeholder");
  if (!menuPlaceholder) return;
  if (menuPlaceholder.querySelector("#left-menu")) {
    const existingMenu = menuPlaceholder.querySelector("#left-menu");
    if (existingMenu) existingMenu.style.display = "none";
    return;
  }
  try {
    const response = await fetch("logged-in-left-menu.html");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const html = await response.text();
    menuPlaceholder.innerHTML = html;
    const existingMenu = menuPlaceholder.querySelector("#left-menu");
    if (existingMenu) existingMenu.style.display = "none";
  } catch (e) {}
};
const loadLeftMenu = async (userProfileData) => {
  if (!userProfileData || !userProfileData.id) {
    leftMenuReady = false;
    updateLeftFabVisibility();
    if (unsubscribeNotifications) {
      unsubscribeNotifications();
      unsubscribeNotifications = null;
    }
    return;
  }
  createLeftFloatingMenu();
  await loadLeftMenuHtml();
  updateMenuText(userProfileData);
  await applyRoleBasedVisibility(userProfileData);
  leftMenuReady = true;
  rebuildLeftMenuItems();
  highlightActiveMenuItem();
  applyLeftFabColor();
  updateLeftFabVisibility();
  await loadUnreadNotificationsCount();
  setupNotificationsListener();
};
window.addEventListener("globalDataUpdated", (event) =>
  loadLeftMenu(event.detail),
);
if (window.globalUserProfileData) {
  loadLeftMenu(window.globalUserProfileData);
}
