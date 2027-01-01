import {
  collection,
  doc,
  setDoc,
  onSnapshot,
  Timestamp,
} from "./firestore.js";
const getVisibilityText = (page, visible = page.visible, lowercase = false) => {
  let text;
  if (page.id === "admin-register" || page.id === "hostel-register") {
    text = visible ? "Povolená" : "Zablokovaná";
  } else if (
    page.id === "category-creation" ||
    page.id === "group-creation"
  ) {
    text = visible ? "Zobrazená" : "Skrytá";
  } else {
    text = visible ? "Verejná" : "Skrytá";
  }
  return lowercase ? text.charAt(0).toLowerCase() + text.slice(1) : text;
};
const { useState, useEffect } = React;
function PagesSettings({
  db,
  userProfileData,
  showNotification,
  sendAdminNotification,
}) {
  const [pages, setPages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [accommodationTypes, setAccommodationTypes] = useState([]);
  const [globalIsPublic, setGlobalIsPublic] = useState(false);
  const [isUpdatingPublic, setIsUpdatingPublic] = useState(false);
  const [activeGroup, setActiveGroup] = useState("public");
  const registrationLimitOriginalValues = React.useRef({});
  const PAGE_DEFINITIONS = [
    {
      id: "admin-register",
      label: "Registrácia administrátora",
      defaultVisible: false,
      link: null,
    },
    {
      id: "hostel-register",
      label: "Registrácia ubytovne",
      defaultVisible: false,
      link: null,
    },
    {
      id: "category-creation",
      label: "Vytvorenie kategórií",
      defaultVisible: false,
      link: null,
    },
    {
      id: "group-creation",
      label: "Vytvorenie skupín",
      defaultVisible: true,
      link: null,
    },
    {
      id: "map",
      label: "Mapa",
      defaultVisible: false,
      link: "map",
    },
    {
      id: "teams-in-groups",
      label: "Rozlosovanie tímov do skupín",
      defaultVisible: false,
      link: "teams-in-groups",
    },
    {
      id: "matches",
      label: "Zápasy",
      defaultVisible: false,
      link: "matches",
    },
    {
      id: "catering",
      label: "Stravovanie",
      defaultVisible: false,
      link: "catering",
    },
    {
      id: "transport",
      label: "Doprava",
      defaultVisible: false,
      link: "transport",
    },
    {
      id: "rosters",
      label: "Súpisky/štatistiky",
      defaultVisible: false,
      link: null,
    },
    {
      id: "volunteer-register",
      label: "Registrácia dobrovoľníkov",
      defaultVisible: false,
      link: null,
    },
  ];
  const PRIVATE_PAGE_IDS = [
    "admin-register",
    "hostel-register",
    "category-creation",
    "group-creation",
  ];
  const PUBLIC_PAGE_IDS = [
    "map",
    "teams-in-groups",
    "matches",
    "catering",
    "transport",
    "rosters",
    "volunteer-register",
  ];
  const sortPagesByDefinition = (pagesArray) => {
    const orderMap = {};
    PAGE_DEFINITIONS.forEach((def, index) => {
      orderMap[def.id] = index;
    });
    return [...pagesArray].sort((a, b) => {
      const orderA = orderMap[a.id] !== undefined ? orderMap[a.id] : Infinity;
      const orderB = orderMap[b.id] !== undefined ? orderMap[b.id] : Infinity;
      return orderA - orderB;
    });
  };
  useEffect(() => {
    if (!db) return;
    setLoading(true);
    const pagesRef = collection(db, "pages");
    const unsubscribe = onSnapshot(
      pagesRef,
      (pagesSnapshot) => {
        try {
          if (pagesSnapshot.empty) {
            const defaultPages = PAGE_DEFINITIONS.map((page) => ({
              id: page.id,
              label: page.label,
              visible: page.defaultVisible || false,
              registrationLimit: null,
            }));
            setPages(defaultPages);
          } else {
            const pagesData = [];
            pagesSnapshot.forEach((doc) => {
              const data = doc.data();
              const pageDefinition = PAGE_DEFINITIONS.find(
                (page) => page.id === doc.id,
              );
              pagesData.push({
                id: doc.id,
                label: pageDefinition?.label || data.label || doc.id,
                visible:
                  data.visible !== undefined
                    ? data.visible
                    : pageDefinition?.defaultVisible || false,
                registrationLimit: data.registrationLimit ?? null,
              });
            });
            const existingIds = new Set(pagesData.map((p) => p.id));
            const missingPages = PAGE_DEFINITIONS.filter(
              (p) => !existingIds.has(p.id),
            ).map((p) => ({
              id: p.id,
              label: p.label,
              visible: p.defaultVisible || false,
              registrationLimit: null,
            }));
            const allPages = [...pagesData, ...missingPages];
            const sortedPages = sortPagesByDefinition(allPages);
            setPages(sortedPages);
          }
        } catch (error) {
          if (showNotification) {
            showNotification(
              `Chyba pri načítaní nastavení stránok: ${error.message}`,
              "error",
            );
          }
        } finally {
          setLoading(false);
        }
      },
      (error) => {
        setLoading(false);
        if (showNotification) {
          showNotification(
            `Chyba pri načítaní nastavení stránok: ${error.message}`,
            "error",
          );
        }
      },
    );
    return () => unsubscribe();
  }, [db, showNotification]);
  useEffect(() => {
    if (!db) return;
    const unsubscribe = onSnapshot(
      doc(db, "settings", "accommodation"),
      (snapshot) => {
        const data = snapshot.exists() ? snapshot.data() : {};
        const types = (data.types || [])
          .slice()
          .sort((a, b) => a.type.localeCompare(b.type));
        setAccommodationTypes(types);
        setGlobalIsPublic(
          types.length > 0 && types[0].isPublic !== undefined
            ? types[0].isPublic
            : data.isPublic === true,
        );
      },
      (error) => {
        if (showNotification) {
          showNotification(
            `Chyba pri načítaní ubytovania: ${error.message}`,
            "error",
          );
        }
      },
    );
    return () => unsubscribe();
  }, [db, showNotification]);
  const handleGlobalToggleAccommodationPublic = async (isPublic) => {
    if (!db || userProfileData?.role !== "admin") {
      if (showNotification) {
        showNotification(
          "Nemáte oprávnenie na zmenu nastavení ubytovania.",
          "error",
        );
      }
      return;
    }
    if (isUpdatingPublic) return;
    setIsUpdatingPublic(true);
    try {
      await setDoc(
        doc(db, "settings", "accommodation"),
        {
          types: accommodationTypes.map((accommodation) => ({
            ...accommodation,
            isPublic: isPublic,
          })),
          isPublic: isPublic,
        },
        { merge: true },
      );
      setGlobalIsPublic(isPublic);
      if (showNotification) {
        showNotification(
          `Všetky ubytovne boli ${isPublic ? "zverejnené" : "skryté"}.`,
          "success",
        );
      }
      if (sendAdminNotification) {
        const accommodationPage = {
          id: "accommodation",
          label: "Ubytovanie",
          visible: isPublic,
          originalVisible: !isPublic,
        };
        const originalStatus = getVisibilityText(
          accommodationPage,
          !isPublic,
          true,
        );
        const newStatus = getVisibilityText(
          accommodationPage,
          isPublic,
          true,
        );
        await sendAdminNotification({
          type: "updatePagesSettings",
          data: {
            changesMade: `Zmena viditeľnosti stránky: Ubytovanie: z '${originalStatus}' na '${newStatus}'`,
            changedPages: [accommodationPage],
            originalPages: pages,
          },
        });
      }
    } catch (error) {
      if (showNotification) {
        showNotification(
          `Chyba pri zmene viditeľnosti ubytovní: ${error.message}`,
          "error",
        );
      }
    } finally {
      setIsUpdatingPublic(false);
    }
  };
  const handleToggleVisibility = async (pageId) => {
    const pageToUpdate = pages.find((p) => p.id === pageId);
    if (!pageToUpdate) return;
    const registrationLimit = pageToUpdate.registrationLimit;
    const registrationLimitReached =
      (pageId === "admin-register" || pageId === "hostel-register") &&
      registrationLimit !== null &&
      registrationLimit !== undefined &&
      Number(registrationLimit) <= 0;
    const newVisible = registrationLimitReached
      ? false
      : !pageToUpdate.visible;
    setPages((prevPages) => {
      const updatedPages = prevPages.map((page) =>
        page.id === pageId
          ? {
              ...page,
              visible: newVisible,
            }
          : page,
      );
      return sortPagesByDefinition(updatedPages);
    });
    try {
      setSaving(true);
      const pageRef = doc(db, "pages", pageId);
      await setDoc(
        pageRef,
        {
          label: pageToUpdate.label,
          visible: newVisible,
          updatedAt: Timestamp.fromDate(new Date()),
        },
        {
          merge: true,
        },
      );
      if (sendAdminNotification) {
        const statusText = getVisibilityText(pageToUpdate, newVisible, true);
        const originalStatus = getVisibilityText(
          pageToUpdate,
          pageToUpdate.visible,
          true,
        );
        const changesDescription = `${pageToUpdate.label}: z '${originalStatus}' na '${statusText}'`;
        await sendAdminNotification({
          type: "updatePagesSettings",
          data: {
            changesMade: `Zmena viditeľnosti stránky: ${changesDescription}`,
            changedPages: [
              {
                id: pageId,
                label: pageToUpdate.label,
                visible: newVisible,
                originalVisible: pageToUpdate.visible,
              },
            ],
            originalPages: pages.map((p) => ({
              id: p.id,
              label: p.label,
              visible: p.id === pageId ? pageToUpdate.visible : p.visible,
            })),
          },
        });
      }
      if (showNotification) {
        showNotification(
          `Nastavenie stránky "${pageToUpdate.label}" bolo uložené!`,
          "success",
        );
      }
    } catch (error) {
      setPages((prevPages) => {
        const revertedPages = prevPages.map((page) =>
          page.id === pageId
            ? {
                ...page,
                visible: pageToUpdate.visible,
              }
            : page,
        );
        return sortPagesByDefinition(revertedPages);
      });
      if (showNotification) {
        showNotification(
          `Chyba pri ukladaní nastavenia stránky: ${error.message}`,
          "error",
        );
      }
    } finally {
      setSaving(false);
    }
  };
  const handleRegistrationLimitChange = (pageId, value) => {
    setPages((prevPages) =>
      prevPages.map((page) =>
        page.id === pageId
          ? { ...page, registrationLimit: value }
          : page,
      ),
    );
  };
  const handleRegistrationLimitSave = async (pageId, value) => {
    const pageToUpdate = pages.find((p) => p.id === pageId);
    if (!pageToUpdate || !db) return;
    const originalValue =
      registrationLimitOriginalValues.current[pageId] ??
      pageToUpdate.registrationLimit ??
      "";
    const normalizedValue = String(value).trim();
    const registrationLimit =
      normalizedValue === "" ? 0 : Number(normalizedValue);
    if (
      registrationLimit !== null &&
      (!Number.isInteger(registrationLimit) ||
        registrationLimit < 0 ||
        registrationLimit > 99)
    ) {
      handleRegistrationLimitChange(pageId, originalValue);
      delete registrationLimitOriginalValues.current[pageId];
      if (showNotification) {
        showNotification(
          "Počet registrácií musí byť celé číslo od 0 do 99.",
          "error",
        );
      }
      return;
    }
    const originalLimit = originalValue === "" ? 0 : Number(originalValue);
    if (originalLimit === registrationLimit) {
      delete registrationLimitOriginalValues.current[pageId];
      return;
    }
    const newVisible =
      registrationLimit === 0 ? false : pageToUpdate.visible;
    setPages((prevPages) =>
      prevPages.map((page) =>
        page.id === pageId
          ? { ...page, registrationLimit, visible: newVisible }
          : page,
      ),
    );
    try {
      setSaving(true);
      await setDoc(
        doc(db, "pages", pageId),
        {
          label: pageToUpdate.label,
          registrationLimit,
          visible: newVisible,
          updatedAt: Timestamp.fromDate(new Date()),
        },
        { merge: true },
      );
      const registrationType =
        pageId === "admin-register" ? "administrátora" : "ubytovne";
      const changeDescription = `Zmena povoleného počtu registrácii pre ${registrationType} z '${originalValue}' na '${registrationLimit ?? ""}'`;
      if (sendAdminNotification) {
        try {
          await sendAdminNotification({
            type: "updateSettings",
            data: { changesMade: changeDescription },
          });
        } catch (notificationError) {
          if (showNotification) {
            showNotification(
              `Upozornenie sa nepodarilo uložiť: ${notificationError.message}`,
              "error",
            );
          }
        }
      }
      if (showNotification) {
        showNotification(
          `Počet registrácií pre "${pageToUpdate.label}" bol uložený.`,
          "success",
        );
      }
    } catch (error) {
      setPages((prevPages) =>
        prevPages.map((page) =>
          page.id === pageId
            ? {
                ...page,
                registrationLimit: originalValue,
                visible: pageToUpdate.visible,
              }
            : page,
        ),
      );
      if (showNotification) {
        showNotification(
          `Chyba pri ukladaní počtu registrácií: ${error.message}`,
          "error",
        );
      }
    } finally {
      delete registrationLimitOriginalValues.current[pageId];
      setSaving(false);
    }
  };
  const ToggleSwitch = ({ isOn, onToggle, disabled }) => {
    return React.createElement(
      "button",
      {
        type: "button",
        onClick: onToggle,
        disabled: disabled,
        className: `
          relative inline-flex h-5 w-9 sm:h-6 sm:w-11 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 shrink-0 touch-manipulation
          ${isOn ? "bg-green-500" : "bg-gray-300"}
          ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}
        `,
      },
      React.createElement("span", {
        className: `
          inline-block h-3.5 w-3.5 sm:h-4 sm:w-4 transform rounded-full bg-white transition-transform duration-200
          ${isOn ? "translate-x-[18px] sm:translate-x-6" : "translate-x-1"}
        `,
      }),
    );
  };
  const renderAccommodationRow = () =>
    React.createElement(
      "div",
      {
        key: "accommodation",
        className:
          "flex items-start sm:items-center justify-between gap-2 p-2.5 sm:p-4 border-b border-gray-200",
      },
      React.createElement(
        "a",
        {
          href: "accommodation",
          target: "_blank",
          rel: "noopener noreferrer",
          className:
            "font-medium text-xs sm:text-base text-gray-800 hover:text-gray-600 leading-snug break-words touch-manipulation",
        },
        "Ubytovanie",
      ),
      React.createElement(
        "div",
        {
          className: "flex items-center shrink-0 pt-0.5 sm:pt-0 gap-2",
        },
        React.createElement(
          "span",
          {
            className: `text-[11px] sm:text-sm font-medium ${globalIsPublic ? "text-green-600" : "text-red-500"} leading-tight`,
          },
          globalIsPublic ? "Verejná" : "Skrytá",
        ),
        React.createElement(ToggleSwitch, {
          isOn: globalIsPublic,
          onToggle: () =>
            handleGlobalToggleAccommodationPublic(!globalIsPublic),
          disabled: saving || isUpdatingPublic,
        }),
      ),
    );
  const renderRegistrationLimitInput = (page) => {
    if (page.id !== "admin-register" && page.id !== "hostel-register") {
      return null;
    }
    return React.createElement(
      "div",
      {
        key: `${page.id}-registration-limit`,
        className:
          "flex items-center gap-2 px-2.5 pb-2.5 sm:px-4 sm:pb-4 -mt-1 sm:-mt-2 group-hover:bg-gray-100 transition-colors",
        style: { borderTopWidth: 0 },
      },
      React.createElement(
        "label",
        {
          htmlFor: `${page.id}-registration-limit`,
          className: "text-[10px] sm:text-xs text-gray-700 ml-2.5 sm:ml-4",
        },
        "Povolený počet registrácií:",
      ),
      React.createElement("input", {
        id: `${page.id}-registration-limit`,
        type: "number",
        min: 0,
        max: 99,
        step: 1,
        value: page.registrationLimit ?? 0,
        onFocus: () => {
          registrationLimitOriginalValues.current[page.id] =
            page.registrationLimit ?? "";
        },
        onChange: (event) =>
          handleRegistrationLimitChange(page.id, event.target.value),
        onBlur: (event) =>
          handleRegistrationLimitSave(page.id, event.target.value),
        onKeyDown: (event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        },
        disabled: saving,
        className:
          "ml-auto w-12 shrink-0 border border-gray-300 rounded-lg px-1.5 py-1 text-[10px] sm:text-xs text-gray-700",
      }),
    );
  };
  if (loading) {
    return React.createElement(
      "div",
      {
        className: "flex justify-center items-center py-8 sm:py-12",
      },
      React.createElement("div", {
        className:
          "animate-spin rounded-full h-32 w-32 border-b-4 border-blue-500",
      }),
    );
  }
  const filteredPages = pages.filter((page) =>
    activeGroup === "private"
      ? PRIVATE_PAGE_IDS.includes(page.id)
      : PUBLIC_PAGE_IDS.includes(page.id),
  );
  return React.createElement(
    "div",
    {
      className: "space-y-4 sm:space-y-6",
    },
    React.createElement(
      "div",
      {
        className: "flex flex-col gap-3 sm:gap-4",
      },
      React.createElement(
        "h2",
        {
          className:
            "text-lg sm:text-2xl font-bold text-gray-800 leading-tight",
        },
        "Nastavenia viditeľnosti webových stránok",
      ),
      React.createElement(
        "div",
        {
          className: "flex gap-2",
        },
        React.createElement(
          "button",
          {
            type: "button",
            onClick: () => setActiveGroup("public"),
            className: `px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg text-xs sm:text-base font-medium transition-colors touch-manipulation ${
              activeGroup === "public"
                ? "bg-blue-500 text-white"
                : "bg-gray-200 text-gray-700 hover:bg-gray-300 active:bg-gray-400"
            }`,
          },
          "Verejné stránky",
        ),
        React.createElement(
          "button",
          {
            type: "button",
            onClick: () => setActiveGroup("private"),
            className: `px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg text-xs sm:text-base font-medium transition-colors touch-manipulation ${
              activeGroup === "private"
                ? "bg-blue-500 text-white"
                : "bg-gray-200 text-gray-700 hover:bg-gray-300 active:bg-gray-400"
            }`,
          },
          "Súkromné stránky",
        ),
      ),
    ),
    React.createElement(
      "div",
      {
        className:
          "bg-gray-50 rounded-lg overflow-hidden border border-gray-200",
      },
      React.createElement(
        "div",
        {
          className: "grid grid-cols-1 divide-y divide-gray-200",
        },
        filteredPages.map((page) =>
          React.createElement(
            React.Fragment,
            { key: page.id },
            React.createElement(
              "div",
              { className: "group" },
              React.createElement(
                "div",
                {
                  className:
                    "flex items-start sm:items-center justify-between gap-2 p-2.5 sm:p-4 group-hover:bg-gray-100 transition-colors",
                },
                React.createElement(
                  "div",
                  {
                    className:
                      "flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-4 min-w-0 flex-1",
                  },
                  (() => {
                    const def = PAGE_DEFINITIONS.find(
                      (d) => d.id === page.id,
                    );
                    const link = def ? def.link : null;
                    return link
                      ? React.createElement(
                          "a",
                          {
                            href: link,
                            target: "_blank",
                            rel: "noopener noreferrer",
                            className:
                              "font-medium text-xs sm:text-base text-gray-800 hover:text-gray-600 active:text-gray-500 leading-snug break-words touch-manipulation",
                          },
                          page.label,
                        )
                      : React.createElement(
                          "span",
                          {
                            className:
                              "font-medium text-xs sm:text-base text-gray-800 leading-snug break-words",
                          },
                          page.label,
                        );
                  })(),
                ),
                React.createElement(
                  "div",
                  {
                    className:
                      "flex items-center shrink-0 pt-0.5 sm:pt-0 gap-2",
                  },
                  React.createElement(
                    "span",
                    {
                      className: `text-[11px] sm:text-sm font-medium ${page.visible ? "text-green-600" : "text-red-500"} leading-tight`,
                    },
                    getVisibilityText(page),
                  ),
                  React.createElement(ToggleSwitch, {
                    isOn: page.visible,
                    onToggle: () => handleToggleVisibility(page.id),
                    disabled:
                      saving ||
                      ((page.id === "admin-register" ||
                        page.id === "hostel-register") &&
                        page.registrationLimit !== null &&
                        page.registrationLimit !== undefined &&
                        Number(page.registrationLimit) <= 0),
                  }),
                ),
              ),
              renderRegistrationLimitInput(page),
            ),
            page.id === "map" ? renderAccommodationRow() : null,
          ),
        ),
      ),
    ),
  );
}
export { PagesSettings, getVisibilityText };
window.PagesSettings = PagesSettings;
