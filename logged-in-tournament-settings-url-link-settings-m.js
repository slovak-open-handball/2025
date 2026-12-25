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
          setTournamentRulesUrl(loadedRules);
          setTournamentReglementUrl(loadedReglement);
          originalValuesRef.current = {
            tournamentRulesUrl: loadedRules,
            tournamentReglementUrl: loadedReglement,
          };
        } else {
          setTournamentRulesUrl("");
          setTournamentReglementUrl("");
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
  const renderUrlInput = (label, value, onChange) =>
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
      React.createElement("input", {
        type: "url",
        value: value,
        onChange: onChange,
        className:
          "w-full px-2.5 py-2 sm:px-3 sm:py-2 text-sm sm:text-base border border-gray-300 rounded-md focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 touch-manipulation",
        placeholder: "https://...",
        autoComplete: "off",
        autoCapitalize: "none",
        autoCorrect: "off",
        inputMode: "url",
        spellCheck: false,
      }),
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
      renderUrlInput("Pravidlá turnaja", tournamentRulesUrl, (e) =>
        setTournamentRulesUrl(e.target.value),
      ),
      renderUrlInput("Reglement turnaja", tournamentReglementUrl, (e) =>
        setTournamentReglementUrl(e.target.value),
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
