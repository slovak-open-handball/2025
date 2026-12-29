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
    React.useState(false);
  const [tournamentReglementVisible, setTournamentReglementVisible] =
    React.useState(false);
  const [clubUrl, setClubUrl] = React.useState("");
  const [federationUrl, setFederationUrl] = React.useState("");
  const [clubVisible, setClubVisible] = React.useState(false);
  const [federationVisible, setFederationVisible] = React.useState(false);
  const [savingVisibility, setSavingVisibility] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const originalValuesRef = React.useRef({
    tournamentRulesUrl: "",
    tournamentReglementUrl: "",
    clubUrl: "",
    federationUrl: "",
  });
  const hasUnsavedChangesRef = React.useRef(false);
  React.useEffect(() => {
    const hasChanges =
      tournamentRulesUrl !== originalValuesRef.current.tournamentRulesUrl ||
      tournamentReglementUrl !==
        originalValuesRef.current.tournamentReglementUrl ||
      clubUrl !== originalValuesRef.current.clubUrl ||
      federationUrl !== originalValuesRef.current.federationUrl;
    hasUnsavedChangesRef.current = hasChanges;
  }, [tournamentRulesUrl, tournamentReglementUrl, clubUrl, federationUrl]);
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
          const loadedClub = data.clubUrl || "";
          const loadedFederation = data.federationUrl || "";
          const loadedRulesVisible = data.tournamentRulesVisible === true;
          const loadedReglementVisible =
            data.tournamentReglementVisible === true;
          const loadedClubVisible = data.clubVisible === true;
          const loadedFederationVisible = data.federationVisible === true;
          setTournamentRulesUrl(loadedRules);
          setTournamentReglementUrl(loadedReglement);
          setClubUrl(loadedClub);
          setFederationUrl(loadedFederation);
          setTournamentRulesVisible(loadedRulesVisible);
          setTournamentReglementVisible(loadedReglementVisible);
          setClubVisible(loadedClubVisible);
          setFederationVisible(loadedFederationVisible);
          originalValuesRef.current = {
            tournamentRulesUrl: loadedRules,
            tournamentReglementUrl: loadedReglement,
            clubUrl: loadedClub,
            federationUrl: loadedFederation,
          };
        } else {
          setTournamentRulesUrl("");
          setTournamentReglementUrl("");
          setClubUrl("");
          setFederationUrl("");
          setTournamentRulesVisible(false);
          setTournamentReglementVisible(false);
          setClubVisible(false);
          setFederationVisible(false);
          originalValuesRef.current = {
            tournamentRulesUrl: "",
            tournamentReglementUrl: "",
            clubUrl: "",
            federationUrl: "",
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
    const trimmedClub = clubUrl.trim();
    const trimmedFederation = federationUrl.trim();
    const urlRegex = /^(https?:\/\/)[^\s]+$/i;
    const urlsToValidate = [
      { label: "Pravidlá turnaja", value: trimmedRules },
      { label: "Reglement turnaja", value: trimmedReglement },
      { label: "Klub", value: trimmedClub },
      { label: "Zväz", value: trimmedFederation },
    ];
    const invalidUrl = urlsToValidate.find(
      ({ value }) => value && !urlRegex.test(value),
    );
    if (invalidUrl) {
      showNotification(
        `URL adresa pre ${invalidUrl.label} musí začínať http:// alebo https://`,
        "error",
      );
      return;
    }
    const originalRules = originalValuesRef.current.tournamentRulesUrl || "";
    const originalReglement =
      originalValuesRef.current.tournamentReglementUrl || "";
    const originalClub = originalValuesRef.current.clubUrl || "";
    const originalFederation =
      originalValuesRef.current.federationUrl || "";
    try {
      const docRef = doc(collection(db, "settings"), "urlLinks");
      await setDoc(
        docRef,
        {
          tournamentRulesUrl: trimmedRules,
          tournamentReglementUrl: trimmedReglement,
          clubUrl: trimmedClub,
          federationUrl: trimmedFederation,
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
        const additionalLinkChanges = [
          {
            label: "Klub",
            original: originalClub,
            updated: trimmedClub,
          },
          {
            label: "Zväz",
            original: originalFederation,
            updated: trimmedFederation,
          },
        ];
        additionalLinkChanges.forEach(({ label, original, updated }) => {
          if (original === updated) return;
          const isNew = original === "" && updated !== "";
          try {
            if (isNew) {
              sendAdminNotification({
                type: "createUrlLink",
                data: { label, url: updated },
              });
            } else {
              sendAdminNotification({
                type: "editUrlLink",
                data: {
                  originalLabel: label,
                  originalUrl: original,
                  newLabel: label,
                  newUrl: updated,
                },
              });
            }
          } catch (notifError) {
            console.error(
              `[UrlLinkSettings] Chyba pri odosielaní notifikácie (${label}):`,
              notifError,
            );
          }
        });
      } else {
        console.warn(
          "[UrlLinkSettings] sendAdminNotification nie je k dispozícii!",
        );
      }
      originalValuesRef.current = {
        tournamentRulesUrl: trimmedRules,
        tournamentReglementUrl: trimmedReglement,
        clubUrl: trimmedClub,
        federationUrl: trimmedFederation,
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
    const links = {
      rules: {
        field: "tournamentRulesVisible",
        currentVisible: tournamentRulesVisible,
        setVisible: setTournamentRulesVisible,
        label: "Pravidlá turnaja",
      },
      reglement: {
        field: "tournamentReglementVisible",
        currentVisible: tournamentReglementVisible,
        setVisible: setTournamentReglementVisible,
        label: "Reglement turnaja",
      },
      club: {
        field: "clubVisible",
        currentVisible: clubVisible,
        setVisible: setClubVisible,
        label: "Klub",
      },
      federation: {
        field: "federationVisible",
        currentVisible: federationVisible,
        setVisible: setFederationVisible,
        label: "Zväz",
      },
    };
    const link = links[linkType];
    if (!link) return;
    const newVisible = !link.currentVisible;
    link.setVisible(newVisible);
    setSavingVisibility(true);
    try {
      await setDoc(
        doc(collection(db, "settings"), "urlLinks"),
        {
          [link.field]: newVisible,
          updatedAt: Timestamp.fromDate(new Date()),
        },
        { merge: true },
      );
      if (sendAdminNotification) {
        const originalStatus = link.currentVisible ? "Zverejnený" : "Skrytý";
        const newStatus = newVisible ? "Zverejnený" : "Skrytý";
        await sendAdminNotification({
          type: "updateSettings",
          data: {
            changesMade: `Odkaz "${link.label}" bol zmenený z '${originalStatus}' na '${newStatus}'.`,
          },
        });
      }
      showNotification(
        `Odkaz "${link.label}" bol ${newVisible ? "zverejnený" : "skrytý"}.`,
        "success",
      );
    } catch (error) {
      link.setVisible(link.currentVisible);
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
          relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2
          ${isOn ? "bg-green-500" : "bg-gray-300"}
          ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}
        `,
      },
      React.createElement("span", {
        className: `
          inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-200
          ${isOn ? "translate-x-6" : "translate-x-1"}
        `,
      }),
    );
  };
  const renderVisibilityControl = (isVisible, onToggle) =>
    React.createElement(
      "div",
      { className: "flex items-center gap-3 shrink-0" },
      React.createElement(
        "span",
        {
          className: `text-sm ${isVisible ? "text-green-600" : "text-red-500"}`,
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
        className: "text-center py-8 text-gray-600",
      },
      "Načítavam URL adresy...",
    );
  }
  return React.createElement(
    "div",
    {
      className: "space-y-6",
    },
    React.createElement(
      "h2",
      {
        className: "text-2xl font-bold text-gray-800",
      },
      "Nastavenia odkazov na URL",
    ),
    React.createElement(
      "div",
      {
        className: "bg-gray-50 p-4 rounded-lg border border-gray-200 space-y-4",
      },
      React.createElement(
        "div",
        null,
        React.createElement(
          "label",
          {
            className: "block text-sm font-bold text-gray-700 mb-1",
          },
          "Pravidlá turnaja",
        ),
        React.createElement(
          "div",
          { className: "flex items-center gap-3" },
          React.createElement("input", {
            type: "url",
            value: tournamentRulesUrl,
            onChange: (e) => setTournamentRulesUrl(e.target.value),
            className:
              "flex-1 min-w-0 px-3 py-2 border rounded-lg focus:outline-none focus:border-blue-500",
            placeholder: "https://...",
          }),
          renderVisibilityControl(tournamentRulesVisible, () =>
            handleVisibilityToggle("rules"),
          ),
        ),
      ),
      React.createElement(
        "div",
        null,
        React.createElement(
          "label",
          {
            className: "block text-sm font-bold text-gray-700 mb-1",
          },
          "Reglement turnaja",
        ),
        React.createElement(
          "div",
          { className: "flex items-center gap-3" },
          React.createElement("input", {
            type: "url",
            value: tournamentReglementUrl,
            onChange: (e) => setTournamentReglementUrl(e.target.value),
            className:
              "flex-1 min-w-0 px-3 py-2 border rounded-lg focus:outline-none focus:border-blue-500",
            placeholder: "https://...",
          }),
          renderVisibilityControl(tournamentReglementVisible, () =>
            handleVisibilityToggle("reglement"),
          ),
        ),
      ),
      React.createElement(
        "div",
        null,
        React.createElement(
          "label",
          {
            className: "block text-sm font-bold text-gray-700 mb-1",
          },
          "Klub",
        ),
        React.createElement(
          "div",
          { className: "flex items-center gap-3" },
          React.createElement("input", {
            type: "url",
            value: clubUrl,
            onChange: (e) => setClubUrl(e.target.value),
            className:
              "flex-1 min-w-0 px-3 py-2 border rounded-lg focus:outline-none focus:border-blue-500",
            placeholder: "https://...",
          }),
          renderVisibilityControl(clubVisible, () =>
            handleVisibilityToggle("club"),
          ),
        ),
      ),
      React.createElement(
        "div",
        null,
        React.createElement(
          "label",
          {
            className: "block text-sm font-bold text-gray-700 mb-1",
          },
          "Zväz",
        ),
        React.createElement(
          "div",
          { className: "flex items-center gap-3" },
          React.createElement("input", {
            type: "url",
            value: federationUrl,
            onChange: (e) => setFederationUrl(e.target.value),
            className:
              "flex-1 min-w-0 px-3 py-2 border rounded-lg focus:outline-none focus:border-blue-500",
            placeholder: "https://...",
          }),
          renderVisibilityControl(federationVisible, () =>
            handleVisibilityToggle("federation"),
          ),
        ),
      ),
      React.createElement(
        "button",
        {
          onClick: saveUrls,
          className:
            "bg-green-500 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-lg w-full",
        },
        "Uložiť zmeny",
      ),
    ),
  );
}
