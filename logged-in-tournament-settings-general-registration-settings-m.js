import {
  doc,
  onSnapshot,
  setDoc,
  Timestamp,
  getDoc,
  collection,
  getDocs,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
const calculateDaysDuration = (startDate, endDate) => {
  if (
    !startDate ||
    !endDate ||
    isNaN(startDate.getTime()) ||
    isNaN(endDate.getTime())
  ) {
    return 0;
  }
  const startOfDay = new Date(startDate);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(endDate);
  endOfDay.setHours(0, 0, 0, 0);
  const diffTime = Math.abs(endOfDay.getTime() - startOfDay.getTime());
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
  return diffDays;
};
const checkIfClubExists = async (db) => {
  if (!db) return false;
  try {
    const usersCollectionRef = collection(db, "users");
    const querySnapshot = await getDocs(usersCollectionRef);
    let clubExists = false;
    querySnapshot.forEach((doc) => {
      const userData = doc.data();
      if (userData.role === "club") {
        clubExists = true;
      }
    });
    return clubExists;
  } catch (error) {
    console.error("Chyba pri kontrole existencie klubov:", error);
    return false;
  }
};
export function GeneralRegistrationSettings({
  db,
  userProfileData,
  tournamentStartDate,
  setTournamentStartDate,
  tournamentEndDate,
  setTournamentEndDate,
  showNotification,
  sendAdminNotification,
  formatToDatetimeLocal,
  formatDateForDisplay,
}) {
  const [registrationStartDate, setRegistrationStartDate] = React.useState("");
  const [registrationEndDate, setRegistrationEndDate] = React.useState("");
  const [dataEditDeadline, setDataEditDeadline] = React.useState("");
  const [rosterEditDeadline, setRosterEditDeadline] = React.useState("");
  const [arrivalDate, setArrivalDate] = React.useState("");
  const [clubExists, setClubExists] = React.useState(false);
  const isFrozenForEditing = React.useMemo(() => {
    const now = new Date();
    const regStart = registrationStartDate
      ? new Date(registrationStartDate)
      : null;
    return regStart instanceof Date && !isNaN(regStart) && now >= regStart;
  }, [registrationStartDate]);
  React.useEffect(() => {
    if (!db) return;
    const checkClubExistence = async () => {
      const exists = await checkIfClubExists(db);
      setClubExists(exists);
    };
    checkClubExistence();
    const usersCollectionRef = collection(db, "users");
    const unsubscribe = onSnapshot(
      usersCollectionRef,
      () => {
        checkClubExistence();
      },
      (error) => {
        console.error("Chyba pri sledovaní zmien v používateľoch:", error);
      },
    );
    return () => {
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, [db]);
  React.useEffect(() => {
    let unsubscribeSettings;
    const fetchSettings = async () => {
      if (!db || !userProfileData || userProfileData.role !== "admin") {
        return;
      }
      try {
        const settingsDocRef = doc(db, "settings", "registration");
        unsubscribeSettings = onSnapshot(
          settingsDocRef,
          (docSnapshot) => {
            if (docSnapshot.exists()) {
              const data = docSnapshot.data();
              setRegistrationStartDate(
                data.registrationStartDate
                  ? formatToDatetimeLocal(data.registrationStartDate.toDate())
                  : "",
              );
              setRegistrationEndDate(
                data.registrationEndDate
                  ? formatToDatetimeLocal(data.registrationEndDate.toDate())
                  : "",
              );
              setDataEditDeadline(
                data.dataEditDeadline
                  ? formatToDatetimeLocal(data.dataEditDeadline.toDate())
                  : "",
              );
              setRosterEditDeadline(
                data.rosterEditDeadline
                  ? formatToDatetimeLocal(data.rosterEditDeadline.toDate())
                  : "",
              );
              setTournamentStartDate(
                data.tournamentStart
                  ? formatToDatetimeLocal(data.tournamentStart.toDate())
                  : "",
              );
              setTournamentEndDate(
                data.tournamentEnd
                  ? formatToDatetimeLocal(data.tournamentEnd.toDate())
                  : "",
              );
              setArrivalDate(
                data.arrivalDate
                  ? formatToDatetimeLocal(data.arrivalDate.toDate())
                  : "",
              );
            } else {
              setRegistrationStartDate("");
              setRegistrationEndDate("");
              setDataEditDeadline("");
              setRosterEditDeadline("");
              setTournamentStartDate("");
              setTournamentEndDate("");
              setArrivalDate("");
            }
          },
          (error) => {
            showNotification(
              `Chyba pri načítaní nastavení: ${error.message}`,
              "error",
            );
          },
        );
        return () => {
          if (unsubscribeSettings) {
            unsubscribeSettings();
          }
        };
      } catch (e) {
        showNotification(
          `Chyba pri nastavovaní poslucháča pre nastavenia: ${e.message}`,
          "error",
        );
      }
    };
    fetchSettings();
  }, [
    db,
    userProfileData,
    setTournamentStartDate,
    setTournamentEndDate,
    showNotification,
    formatToDatetimeLocal,
  ]);
  const handleUpdateRegistrationSettings = async (e) => {
    e.preventDefault();
    if (!db || !userProfileData || userProfileData.role !== "admin") {
      showNotification(
        "Nemáte oprávnenie na zmenu nastavení registrácie.",
        "error",
      );
      return;
    }
    try {
      const regStart = registrationStartDate
        ? new Date(registrationStartDate)
        : null;
      const regEnd = registrationEndDate ? new Date(registrationEndDate) : null;
      const dataEditDead = dataEditDeadline ? new Date(dataEditDeadline) : null;
      const rosterEditDead = rosterEditDeadline
        ? new Date(rosterEditDeadline)
        : null;
      const tourStart = tournamentStartDate
        ? new Date(tournamentStartDate)
        : null;
      const tourEnd = tournamentEndDate ? new Date(tournamentEndDate) : null;
      const arrival = arrivalDate ? new Date(arrivalDate) : null;
      if (regStart && regEnd && regStart >= regEnd) {
        showNotification(
          "Dátum začiatku registrácie musí byť pred dátumom konca registrácie.",
          "error",
        );
        return;
      }
      if (dataEditDead && regEnd && dataEditDead < regEnd) {
        showNotification(
          "Dátum uzávierky úprav dát nemôže byť pred dátumom konca registrácie.",
          "error",
        );
        return;
      }
      if (rosterEditDead && dataEditDead && rosterEditDead < dataEditDead) {
        showNotification(
          "Dátum uzávierky úprav súpisiek nemôže byť pred dátumom uzávierky úprav používateľských dát.",
          "error",
        );
        return;
      }
      if (tourStart && tourEnd && tourStart >= tourEnd) {
        showNotification(
          "Dátum začiatku turnaja musí byť pred dátumom konca turnaja.",
          "error",
        );
        return;
      }
      const settingsDocRef = doc(db, "settings", "registration");
      const oldSettingsDoc = await getDoc(settingsDocRef);
      const oldData = oldSettingsDoc.exists() ? oldSettingsDoc.data() : {};
      let changes = [];
      let tournamentDurationChanged = false;
      if (
        (oldData.registrationStartDate
          ? oldData.registrationStartDate.toMillis()
          : null) !==
        (regStart ? Timestamp.fromDate(regStart).toMillis() : null)
      ) {
        changes.push(
          `Dátum začiatku registrácie z '${formatDateForDisplay(oldData.registrationStartDate)}' na '${formatDateForDisplay(regStart)}'`,
        );
      }
      if (
        (oldData.registrationEndDate
          ? oldData.registrationEndDate.toMillis()
          : null) !== (regEnd ? Timestamp.fromDate(regEnd).toMillis() : null)
      ) {
        changes.push(
          `Dátum konca registrácie z '${formatDateForDisplay(oldData.registrationEndDate)}' na '${formatDateForDisplay(regEnd)}'`,
        );
      }
      if (
        (oldData.dataEditDeadline
          ? oldData.dataEditDeadline.toMillis()
          : null) !==
        (dataEditDead ? Timestamp.fromDate(dataEditDead).toMillis() : null)
      ) {
        changes.push(
          `Uzávierka úprav dát z '${formatDateForDisplay(oldData.dataEditDeadline)}' na '${formatDateForDisplay(dataEditDead)}'`,
        );
      }
      if (
        (oldData.rosterEditDeadline
          ? oldData.rosterEditDeadline.toMillis()
          : null) !==
        (rosterEditDead ? Timestamp.fromDate(rosterEditDead).toMillis() : null)
      ) {
        changes.push(
          `Uzávierka úprav súpisiek z '${formatDateForDisplay(oldData.rosterEditDeadline)}' na '${formatDateForDisplay(rosterEditDead)}'`,
        );
      }
      if (
        (oldData.arrivalDate ? oldData.arrivalDate.toMillis() : null) !==
        (arrival ? Timestamp.fromDate(arrival).toMillis() : null)
      ) {
        changes.push(
          `Dátum príchodu na turnaj z '${formatDateForDisplay(oldData.arrivalDate)}' na '${formatDateForDisplay(arrival)}'`,
        );
      }
      const oldTournamentStart = oldData.tournamentStart
        ? oldData.tournamentStart.toDate()
        : null;
      const oldTournamentEnd = oldData.tournamentEnd
        ? oldData.tournamentEnd.toDate()
        : null;
      if (
        (oldData.tournamentStart
          ? oldData.tournamentStart.toMillis()
          : null) !==
        (tourStart ? Timestamp.fromDate(tourStart).toMillis() : null)
      ) {
        changes.push(
          `Dátum začiatku turnaja z '${formatDateForDisplay(oldData.tournamentStart)}' na '${formatDateForDisplay(tourStart)}'`,
        );
      }
      if (
        (oldData.tournamentEnd ? oldData.tournamentEnd.toMillis() : null) !==
        (tourEnd ? Timestamp.fromDate(tourEnd).toMillis() : null)
      ) {
        changes.push(
          `Dátum konca turnaja z '${formatDateForDisplay(oldData.tournamentEnd)}' na '${formatDateForDisplay(tourEnd)}'`,
        );
      }
      const oldDurationDays = calculateDaysDuration(
        oldTournamentStart,
        oldTournamentEnd,
      );
      const newDurationDays = calculateDaysDuration(tourStart, tourEnd);
      if (oldDurationDays !== newDurationDays) {
        tournamentDurationChanged = true;
      }
      await setDoc(settingsDocRef, {
        registrationStartDate: regStart ? Timestamp.fromDate(regStart) : null,
        registrationEndDate: regEnd ? Timestamp.fromDate(regEnd) : null,
        dataEditDeadline: dataEditDead
          ? Timestamp.fromDate(dataEditDead)
          : null,
        rosterEditDeadline: rosterEditDead
          ? Timestamp.fromDate(rosterEditDead)
          : null,
        tournamentStart: tourStart ? Timestamp.fromDate(tourStart) : null,
        tournamentEnd: tourEnd ? Timestamp.fromDate(tourEnd) : null,
        arrivalDate: arrival ? Timestamp.fromDate(arrival) : null,
      });
      showNotification(
        "Nastavenia registrácie úspešne aktualizované!",
        "success",
      );
      if (changes.length > 0) {
        sendAdminNotification({
          type: "updateSettings",
          data: {
            changesMade: changes.join("; "),
          },
        });
      }
      if (tournamentDurationChanged) {
        setTimeout(() => {
          showNotification(
            "Skontrolujte nastavenia balíčkov (stravovanie a občerstvenie).",
            "error",
          );
        }, 7000);
      }
    } catch (e) {
      showNotification(
        `Chyba pri aktualizácii nastavenia: ${e.message}`,
        "error",
      );
    }
  };
  const createInput = (
    id,
    value,
    onChange,
    label,
    disabled = false,
    hint = null,
  ) => {
    const inputProps = {
      type: "datetime-local",
      id: id,
      className: disabled
        ? "shadow-sm appearance-none border rounded-md w-full py-2 px-2.5 sm:py-2 sm:px-3 text-sm sm:text-base text-gray-700 leading-tight bg-gray-100 cursor-not-allowed"
        : "shadow-sm appearance-none border rounded-md w-full py-2 px-2.5 sm:py-2 sm:px-3 text-sm sm:text-base text-gray-700 leading-tight focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200",
      value: value,
      onChange: onChange,
      disabled: disabled,
      readOnly: disabled,
      style: disabled
        ? {
            cursor: "not-allowed",
          }
        : {},
    };
    return React.createElement(
      "div",
      {
        className: "space-y-1",
      },
      React.createElement(
        "label",
        {
          className:
            "block text-xs sm:text-sm font-semibold text-gray-700 leading-snug",
          htmlFor: id,
        },
        label,
      ),
      React.createElement("input", inputProps),
      hint &&
        React.createElement(
          "p",
          {
            className:
              "text-[10px] sm:text-xs text-amber-600 flex items-start gap-1 leading-snug mt-0.5",
          },
          React.createElement("i", {
            className: "fa-solid fa-lock mt-0.5 shrink-0",
          }),
          hint,
        ),
    );
  };
  const renderSimpleInput = (id, value, onChange, label) =>
    React.createElement(
      "div",
      {
        className: "space-y-1",
      },
      React.createElement(
        "label",
        {
          className:
            "block text-xs sm:text-sm font-semibold text-gray-700 leading-snug",
          htmlFor: id,
        },
        label,
      ),
      React.createElement("input", {
        type: "datetime-local",
        id: id,
        className:
          "shadow-sm appearance-none border rounded-md w-full py-2 px-2.5 sm:py-2 sm:px-3 text-sm sm:text-base text-gray-700 leading-tight focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200",
        value: value,
        onChange: onChange,
      }),
    );
  const renderSectionTitle = (title) =>
    React.createElement(
      "h3",
      {
        className:
          "text-[11px] sm:text-xs font-bold text-gray-500 uppercase tracking-wider pt-2 pb-1 border-b border-gray-100 mb-2",
      },
      title,
    );
  return React.createElement(
    "form",
    {
      onSubmit: handleUpdateRegistrationSettings,
      className:
        "space-y-3 sm:space-y-4 p-3 sm:p-6 border border-gray-200 rounded-lg shadow-sm",
    },
    React.createElement(
      "h2",
      {
        className:
          "text-lg sm:text-2xl font-semibold text-gray-700 mb-1 sm:mb-4",
      },
      "Všeobecné nastavenia registrácie",
    ),
    renderSectionTitle("Registrácia"),
    React.createElement(
      "div",
      {
        className: "space-y-3",
      },
      renderSimpleInput(
        "reg-start-date",
        registrationStartDate,
        (e) => setRegistrationStartDate(e.target.value),
        "Dátum a čas začiatku registrácie",
      ),
      renderSimpleInput(
        "reg-end-date",
        registrationEndDate,
        (e) => setRegistrationEndDate(e.target.value),
        "Dátum a čas konca registrácie",
      ),
    ),
    renderSectionTitle("Uzávierky"),
    React.createElement(
      "div",
      {
        className: "space-y-3",
      },
      renderSimpleInput(
        "data-edit-deadline",
        dataEditDeadline,
        (e) => setDataEditDeadline(e.target.value),
        "Uzávierka úprav používateľských údajov",
      ),
      renderSimpleInput(
        "roster-edit-deadline",
        rosterEditDeadline,
        (e) => setRosterEditDeadline(e.target.value),
        "Uzávierka úprav súpisiek klubov/tímov",
      ),
    ),
    renderSectionTitle("Turnaj"),
    React.createElement(
      "div",
      {
        className: "space-y-3",
      },
      createInput(
        "arrival-date",
        arrivalDate,
        (e) => setArrivalDate(e.target.value),
        "Dátum a čas príchodu na turnaj",
        clubExists,
        clubExists ? "Zamknuté – existujú kluby s prihlásenými tímami." : null,
      ),
      createInput(
        "tournament-start",
        tournamentStartDate,
        (e) => setTournamentStartDate(e.target.value),
        "Dátum a čas – začiatok turnaja",
        clubExists,
        clubExists ? "Zamknuté – existujú kluby s prihlásenými tímami." : null,
      ),
      createInput(
        "tournament-end",
        tournamentEndDate,
        (e) => setTournamentEndDate(e.target.value),
        "Dátum a čas – koniec turnaja",
        clubExists,
        clubExists ? "Zamknuté – existujú kluby s prihlásenými tímami." : null,
      ),
    ),
    React.createElement(
      "div",
      {
        className: "pt-1 sm:pt-2",
      },
      React.createElement(
        "button",
        {
          type: "submit",
          className:
            "bg-blue-500 hover:bg-blue-700 active:bg-blue-800 text-white font-bold py-2.5 sm:py-2 px-4 rounded-md sm:rounded-lg focus:outline-none w-full transition-colors duration-200 touch-manipulation text-sm sm:text-base",
        },
        "Aktualizovať nastavenia",
      ),
    ),
  );
}
