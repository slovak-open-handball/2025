import {
  doc,
  onSnapshot,
  setDoc,
  Timestamp,
  collection,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
export function UrlLinkSettings({
  db,
  userProfileData,
  showNotification,
  sendAdminNotification,
}) {
  const [tournamentRulesUrl, setTournamentRulesUrl] = React.useState("");
  const [tournamentReglementUrl, setTournamentReglementUrl] =
    React.useState("");
  const [tournamentRulesVisible, setTournamentRulesVisible] =
    React.useState(true);
  const [tournamentReglementVisible, setTournamentReglementVisible] =
    React.useState(true);
  const [savingVisibility, setSavingVisibility] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const originalValuesRef = React.useRef({
    tournamentRulesUrl: "",
    tournamentReglementUrl: "",
  });
  const hasUnsavedChangesRef = React.useRef(false);
  React.useEffect(() => {
    const hasChanges =
      tournamentRulesUrl !== originalValuesRef.current.tournamentRulesUrl ||
      tournamentReglementUrl !==
        originalValuesRef.current.tournamentReglementUrl;
    hasUnsavedChangesRef.current = hasChanges;
  }, [tournamentRulesUrl, tournamentReglementUrl]);
  React.useEffect(() => {
    if (!db) return;
    const docRef = doc(collection(db, "settings"), "urlLinks");
    const unsubscribe = onSnapshot(
      docRef,
      (docSnap) => {
        if (hasUnsavedChangesRef.current) {
          console.log(
            "[UrlLinkSettings] onSnapshot ignorovaný – používateľ má neuložené zmeny",
          );
          return;
        }
        if (docSnap.exists()) {
          const data = docSnap.data();
          const loadedRules = data.tournamentRulesUrl || "";
          const loadedReglement = data.tournamentReglementUrl || "";
          const loadedRulesVisible = data.tournamentRulesVisible !== false;
          const loadedReglementVisible =
            data.tournamentReglementVisible !== false;
          setTournamentRulesUrl(loadedRules);
          setTournamentReglementUrl(loadedReglement);
          setTournamentRulesVisible(loadedRulesVisible);
          setTournamentReglementVisible(loadedReglementVisible);
          originalValuesRef.current = {
            tournamentRulesUrl: loadedRules,
            tournamentReglementUrl: loadedReglement,
          };
        } else {
          setTournamentRulesUrl("");
          setTournamentReglementUrl("");
          setTournamentRulesVisible(true);
          setTournamentReglementVisible(true);
          originalValuesRef.current = {
            tournamentRulesUrl: "",
            tournamentReglementUrl: "",
          };
        }
        setLoading(false);
      },
      (error) => {
        showNotification(
          `Chyba pri načítaní URL adries: ${error.message}`,
          "error",
        );
        setLoading(false);
      },
    );
    return () => unsubscribe();
  }, [db, showNotification]);
  const saveUrls = async () => {
    if (!db) return;
    const trimmedRules = tournamentRulesUrl.trim();
    const trimmedReglement = tournamentReglementUrl.trim();
    const urlRegex = /^(https?:\/\/)[^\s]+$/i;
    if (trimmedRules && !urlRegex.test(trimmedRules)) {
      showNotification(
        "URL adresa pre Pravidlá turnaja musí začínať http:// alebo https://",
        "error",
      );
      return;
    }
    if (trimmedReglement && !urlRegex.test(trimmedReglement)) {
      showNotification(
        "URL adresa pre Reglement turnaja musí začínať http:// alebo https://",
        "error",
      );
      return;
    }
    const originalRules = originalValuesRef.current.tournamentRulesUrl || "";
    const originalReglement =
      originalValuesRef.current.tournamentReglementUrl || "";
    try {
      const docRef = doc(collection(db, "settings"), "urlLinks");
      await setDoc(
        docRef,
        {
          tournamentRulesUrl: trimmedRules,
          tournamentReglementUrl: trimmedReglement,
          updatedAt: Timestamp.fromDate(new Date()),
        },
        {
          merge: true,
        },
      );
      console.log("[UrlLinkSettings] Uložené do Firestore.");
      console.log(
        "[UrlLinkSettings] sendAdminNotification je:",
        typeof sendAdminNotification,
      );
      console.log("[UrlLinkSettings] Pôvodné hodnoty:", {
        originalRules,
        originalReglement,
      });
      console.log("[UrlLinkSettings] Nové hodnoty:", {
        trimmedRules,
        trimmedReglement,
      });
      if (sendAdminNotification) {
        if (originalRules !== trimmedRules) {
          const isNewRules = originalRules === "" && trimmedRules !== "";
          console.log(
            `[UrlLinkSettings] Zmena Pravidiel turnaja: '${originalRules}' -> '${trimmedRules}' (typ: ${isNewRules ? "create" : "edit"})`,
          );
          try {
            if (isNewRules) {
              sendAdminNotification({
                type: "createUrlLink",
                data: {
                  label: "Pravidlá turnaja",
                  url: trimmedRules,
                },
              });
            } else {
              sendAdminNotification({
                type: "editUrlLink",
                data: {
                  originalLabel: "Pravidlá turnaja",
                  originalUrl: originalRules,
                  newLabel: "Pravidlá turnaja",
                  newUrl: trimmedRules,
                },
              });
            }
          } catch (notifError) {
            console.error(
              "[UrlLinkSettings] Chyba pri odosielaní notifikácie (Pravidlá):",
              notifError,
            );
          }
        }
        if (originalReglement !== trimmedReglement) {
          const isNewReglement =
            originalReglement === "" && trimmedReglement !== "";
          console.log(
            `[UrlLinkSettings] Zmena Reglementu turnaja: '${originalReglement}' -> '${trimmedReglement}' (typ: ${isNewReglement ? "create" : "edit"})`,
          );
          try {
            if (isNewReglement) {
              sendAdminNotification({
                type: "createUrlLink",
                data: {
                  label: "Reglement turnaja",
                  url: trimmedReglement,
                },
              });
            } else {
              sendAdminNotification({
                type: "editUrlLink",
                data: {
                  originalLabel: "Reglement turnaja",
                  originalUrl: originalReglement,
                  newLabel: "Reglement turnaja",
                  newUrl: trimmedReglement,
                },
              });
            }
          } catch (notifError) {
            console.error(
              "[UrlLinkSettings] Chyba pri odosielaní notifikácie (Reglement):",
              notifError,
            );
          }
        }
      } else {
        console.warn(
          "[UrlLinkSettings] sendAdminNotification nie je k dispozícii!",
        );
      }
      originalValuesRef.current = {
        tournamentRulesUrl: trimmedRules,
        tournamentReglementUrl: trimmedReglement,
      };
      showNotification("URL adresy boli úspešne uložené.", "success");
    } catch (error) {
      console.error("[UrlLinkSettings] Chyba pri ukladaní:", error);
      showNotification(
        `Chyba pri ukladaní URL adries: ${error.message}`,
        "error",
      );
    }
  };
  const handleVisibilityToggle = async (linkType) => {
    if (!db || savingVisibility) return;
    const isRules = linkType === "rules";
    const field = isRules
      ? "tournamentRulesVisible"
      : "tournamentReglementVisible";
    const currentVisible = isRules
      ? tournamentRulesVisible
      : tournamentReglementVisible;
    const newVisible = !currentVisible;
    const setVisible = isRules
      ? setTournamentRulesVisible
      : setTournamentReglementVisible;
    const label = isRules ? "Pravidlá turnaja" : "Reglement turnaja";
    setVisible(newVisible);
    setSavingVisibility(true);
    try {
      await setDoc(
        doc(collection(db, "settings"), "urlLinks"),
        {
          [field]: newVisible,
          updatedAt: Timestamp.fromDate(new Date()),
        },
        { merge: true },
      );
      if (sendAdminNotification) {
        const originalStatus = currentVisible ? "Zverejnený" : "Skrytý";
        const newStatus = newVisible ? "Zverejnený" : "Skrytý";
        await sendAdminNotification({
          type: "updateSettings",
          data: {
            changesMade: `Odkaz "${label}" bol zmenený z '${originalStatus}' na '${newStatus}'.`,
          },
        });
      }
      showNotification(
        `Odkaz "${label}" bol ${newVisible ? "zverejnený" : "skrytý"}.`,
        "success",
      );
    } catch (error) {
      setVisible(currentVisible);
      showNotification(
        `Chyba pri zmene viditeľnosti odkazu: ${error.message}`,
        "error",
      );
    } finally {
      setSavingVisibility(false);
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
  const renderVisibilityControl = (isVisible, onToggle) =>
    React.createElement(
      "div",
      { className: "flex items-center shrink-0 gap-2" },
      React.createElement(
        "span",
        {
          className: `text-[11px] sm:text-sm font-medium ${isVisible ? "text-green-600" : "text-red-500"} leading-tight`,
        },
        isVisible ? "Zverejnený" : "Skrytý",
      ),
      React.createElement(ToggleSwitch, {
        isOn: isVisible,
        onToggle,
        disabled: savingVisibility,
      }),
    );
  if (loading) {
    return React.createElement(
      "div",
      {
        className:
          "text-center py-6 sm:py-8 text-sm sm:text-base text-gray-600",
      },
      "Načítavam URL adresy...",
    );
  }
  const renderUrlInput = (
    label,
    value,
    onChange,
    isVisible,
    onToggleVisibility,
  ) =>
    React.createElement(
      "div",
      {
        className: "space-y-1",
      },
      React.createElement(
        "label",
        {
          className:
            "block text-xs sm:text-sm font-bold text-gray-700 leading-snug",
        },
        label,
      ),
      React.createElement(
        "div",
        { className: "flex items-center gap-2 sm:gap-3" },
        React.createElement("input", {
          type: "url",
          value: value,
          onChange: onChange,
          className:
            "flex-1 min-w-0 px-2.5 py-2 sm:px-3 sm:py-2 text-sm sm:text-base border border-gray-300 rounded-md focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 touch-manipulation",
          placeholder: "https://...",
          autoComplete: "off",
          autoCapitalize: "none",
          autoCorrect: "off",
          inputMode: "url",
          spellCheck: false,
        }),
        renderVisibilityControl(isVisible, onToggleVisibility),
      ),
    );
  return React.createElement(
    "div",
    {
      className: "space-y-3 sm:space-y-6",
    },
    React.createElement(
      "h2",
      {
        className: "text-lg sm:text-2xl font-bold text-gray-800 leading-tight",
      },
      "Nastavenia odkazov na URL",
    ),
    React.createElement(
      "div",
      {
        className:
          "bg-gray-50 p-3 sm:p-4 rounded-lg border border-gray-200 space-y-3 sm:space-y-4",
      },
      renderUrlInput(
        "Pravidlá turnaja",
        tournamentRulesUrl,
        (e) => setTournamentRulesUrl(e.target.value),
        tournamentRulesVisible,
        () => handleVisibilityToggle("rules"),
      ),
      renderUrlInput(
        "Reglement turnaja",
        tournamentReglementUrl,
        (e) => setTournamentReglementUrl(e.target.value),
        tournamentReglementVisible,
        () => handleVisibilityToggle("reglement"),
      ),
      React.createElement(
        "button",
        {
          onClick: saveUrls,
          className:
            "w-full bg-green-500 hover:bg-green-700 active:bg-green-800 text-white font-bold py-2.5 sm:py-2 px-4 rounded-md sm:rounded-lg text-sm sm:text-base transition-colors duration-200 touch-manipulation",
        },
        "Uložiť zmeny",
      ),
    ),
  );
}
