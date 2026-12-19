import {
  arrayRemove,
  arrayUnion,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  updateDoc,
  addDoc,
  collection,
  Timestamp,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
const { useState, useEffect } = React;
window.showGlobalNotification = (message, type = "success") => {
  let notificationElement = document.getElementById("global-notification");
  if (!notificationElement) {
    notificationElement = document.createElement("div");
    notificationElement.id = "global-notification";
    notificationElement.className =
      "fixed top-4 left-1/2 -translate-x-1/2 px-4 py-3 rounded-lg shadow-xl z-[99999] opacity-0 transition-opacity duration-300 max-w-[90vw] text-sm text-center";
    document.body.appendChild(notificationElement);
  }
  const baseClasses =
    "fixed top-4 left-1/2 -translate-x-1/2 px-4 py-3 rounded-lg shadow-xl z-[99999] transition-all duration-500 ease-in-out transform max-w-[90vw] text-sm text-center";
  let typeClasses = "";
  switch (type) {
    case "success":
      typeClasses = "bg-green-500 text-white";
      break;
    case "error":
      typeClasses = "bg-red-500 text-white";
      break;
    case "info":
      typeClasses = "bg-blue-500 text-white";
      break;
    default:
      typeClasses = "bg-gray-700 text-white";
  }
  notificationElement.className = `${baseClasses} ${typeClasses} opacity-0 scale-95`;
  notificationElement.textContent = message;
  setTimeout(() => {
    notificationElement.className = `${baseClasses} ${typeClasses} opacity-100 scale-100`;
  }, 10);
  setTimeout(() => {
    notificationElement.className = `${baseClasses} ${typeClasses} opacity-0 scale-95`;
  }, 5000);
};
const createAccommodationNotification = async (action, data) => {
  if (!window.db) return;
  const currentUserEmail = window.globalUserProfileData?.email || null;
  let message = "";
  const {
    teamName,
    accommodationName,
    category,
    teamId,
    userId,
    totalPeople,
    oldAccommodation,
    newAccommodation,
  } = data;
  switch (action) {
    case "assign_accommodation":
      message = `Tím ${teamName} (${category}) bol priradený do ubytovne '''${accommodationName}'`;
      break;
    case "change_accommodation":
      message = `Tím ${teamName} (${category}) bol presunutý z ubytovne '${oldAccommodation}' do '${newAccommodation}'`;
      break;
    case "remove_accommodation":
      message = `Tím ${teamName} (${category}) bol odstránený z ubytovne '''${oldAccommodation}'`;
      break;
    case "update_accommodation_color":
      message = `Bola zmenená farba ubytovne '''${accommodationName}'`;
      break;
    default:
      message = `Zmena v ubytovaní: ${action}`;
  }
  try {
    const notificationsRef = collection(window.db, "notifications");
    await addDoc(notificationsRef, {
      userEmail: currentUserEmail || "",
      performedBy: currentUserEmail || null,
      changes: [message],
      timestamp: serverTimestamp(),
      relatedTeamId: teamId || null,
      relatedUserId: userId || null,
      relatedCategory: category || null,
      relatedAccommodation: accommodationName || null,
      actionType: action,
      teamName: teamName || null,
      accommodationName: accommodationName || null,
      totalPeople: totalPeople || null,
      oldAccommodation: oldAccommodation || null,
      newAccommodation: newAccommodation || null,
    });
  } catch (err) {}
};
const calculatePeopleWithAccommodation = (team) => {
  if (!team || !team.fullTeamData) return 0;
  const teamData = team.fullTeamData;
  let totalWithAccommodation = 0;
  const teamHasAccommodation =
    teamData.accommodation?.type &&
    teamData.accommodation.type !== "bez ubytovania";
  const hasAccommodation = (member) => {
    if (member.accommodation?.type) {
      if (member.accommodation.type === "bez ubytovania") {
        return false;
      }
      return true;
    }
    return teamHasAccommodation;
  };
  if (Array.isArray(teamData.playerDetails)) {
    teamData.playerDetails.forEach((player) => {
      if (hasAccommodation(player)) totalWithAccommodation++;
    });
  }
  if (Array.isArray(teamData.womenTeamMemberDetails)) {
    teamData.womenTeamMemberDetails.forEach((member) => {
      if (hasAccommodation(member)) totalWithAccommodation++;
    });
  }
  if (Array.isArray(teamData.menTeamMemberDetails)) {
    teamData.menTeamMemberDetails.forEach((member) => {
      if (hasAccommodation(member)) totalWithAccommodation++;
    });
  }
  if (Array.isArray(teamData.driverDetailsFemale)) {
    teamData.driverDetailsFemale.forEach((driver) => {
      if (hasAccommodation(driver)) totalWithAccommodation++;
    });
  }
  if (Array.isArray(teamData.driverDetailsMale)) {
    teamData.driverDetailsMale.forEach((driver) => {
      if (hasAccommodation(driver)) totalWithAccommodation++;
    });
  }
  return totalWithAccommodation;
};
const TeamsAccommApp = ({ userProfileData }) => {
  const [accommodations, setAccommodations] = useState([]);
  const [allTeams, setAllTeams] = useState([]);
  const [selectedPlaceForEdit, setSelectedPlaceForEdit] = useState(null);
  const [isColorModalOpen, setIsColorModalOpen] = useState(false);
  const [newHeaderColor, setNewHeaderColor] = useState("#1e40af");
  const [newHeaderTextColor, setNewHeaderTextColor] = useState("#000000");
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [availableAccommodations, setAvailableAccommodations] = useState([]);
  const [selectedAccommodationId, setSelectedAccommodationId] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedAccommodationFilter, setSelectedAccommodationFilter] =
    useState("");
  const [selectedTeamNameFilter, setSelectedTeamNameFilter] = useState("");
  const [isRemoveModalOpen, setIsRemoveModalOpen] = useState(false);
  const [teamToRemove, setTeamToRemove] = useState(null);
  const [viewMode, setViewMode] = useState("accommodation");
  const [categorySettings, setCategorySettings] = useState({});
  const [accommodationTypes, setAccommodationTypes] = useState([]);
  const [globalIsPublic, setGlobalIsPublic] = useState(true);
  const [isUpdatingPublic, setIsUpdatingPublic] = useState(false);
  const getUrlParams = () => {
    const params = new URLSearchParams(window.location.search);
    return {
      viewMode: params.get("view") || "accommodation",
      category: params.get("category") || "",
      accommodation: params.get("accommodation") || "",
      teamName: params.get("team") || "",
    };
  };
  const updateUrlParams = (params) => {
    const urlParams = new URLSearchParams(window.location.search);
    if (params.viewMode) urlParams.set("view", params.viewMode);
    if (params.category) urlParams.set("category", params.category);
    else if (params.category === "") urlParams.delete("category");
    if (params.accommodation)
      urlParams.set("accommodation", params.accommodation);
    else if (params.accommodation === "") urlParams.delete("accommodation");
    if (params.teamName) urlParams.set("team", params.teamName);
    else if (params.teamName === "") urlParams.delete("team");
    const newUrl = `${window.location.pathname}${urlParams.toString() ? "?" + urlParams.toString() : ""}${window.location.hash}`;
    window.history.replaceState({}, "", newUrl);
  };
  useEffect(() => {
    if (!window.db) return;
    const unsubscribe = onSnapshot(
      doc(window.db, "settings", "categories"),
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          const settingsMap = {};
          Object.entries(data).forEach(([id, catData]) => {
            if (catData.name) {
              settingsMap[catData.name] = {
                drawColor: catData.drawColor || "#3b82f6",
                transportColor: catData.transportColor || "#10b981",
              };
            }
          });
          setCategorySettings(settingsMap);
          window.categorySettingsData = settingsMap;
        }
      },
    );
    return () => unsubscribe();
  }, [window.db]);
  useEffect(() => {
    if (!window.db) return;
    const unsubscribe = onSnapshot(
      doc(window.db, "settings", "accommodation"),
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          const sortedTypes = (data.types || [])
            .slice()
            .sort((a, b) => a.type.localeCompare(b.type));
          setAccommodationTypes(sortedTypes);
          if (sortedTypes.length > 0 && sortedTypes[0].isPublic !== undefined) {
            setGlobalIsPublic(sortedTypes[0].isPublic);
          }
        } else {
          setAccommodationTypes([]);
        }
      },
      () => {},
    );
    return () => unsubscribe();
  }, []);
  const handleGlobalToggleAccommodationPublic = async (isPublic) => {
    if (!window.db || userProfileData?.role !== "admin") {
      window.showGlobalNotification(
        "Nemáte oprávnenie na zmenu nastavení ubytovania.",
        "error",
      );
      return;
    }
    if (isUpdatingPublic || accommodationTypes.length === 0) return;
    setIsUpdatingPublic(true);
    try {
      const accommodationDocRef = doc(window.db, "settings", "accommodation");
      for (const accommodation of accommodationTypes) {
        await updateDoc(accommodationDocRef, {
          types: arrayRemove(accommodation),
        });
        await updateDoc(accommodationDocRef, {
          types: arrayUnion({
            ...accommodation,
            isPublic: isPublic,
          }),
        });
      }
      setGlobalIsPublic(isPublic);
      window.showGlobalNotification(
        `Všetky ubytovne boli ${isPublic ? "zverejnené" : "skryté"}.`,
        "success",
      );
      const currentUserEmail =
        window.auth?.currentUser?.email ||
        window.globalUserProfileData?.email ||
        "";
      if (currentUserEmail) {
        await addDoc(collection(window.db, "notifications"), {
          userEmail: currentUserEmail,
          changes: [
            `Používateľ ${isPublic ? "zverejnil názov ubytovne" : "zrušil zverejnenie názvu ubytovne"}`,
          ],
          timestamp: Timestamp.fromDate(new Date()),
          recipientId: "all_admins",
        });
      }
    } catch (e) {
      window.showGlobalNotification(
        `Chyba pri zmene viditeľnosti ubytovní: ${e.message}`,
        "error",
      );
    } finally {
      setIsUpdatingPublic(false);
    }
  };
  useEffect(() => {
    const params = getUrlParams();
    setViewMode(params.viewMode);
    setSelectedCategory(params.category);
    setSelectedAccommodationFilter(params.accommodation);
    setSelectedTeamNameFilter(params.teamName);
  }, []);
  useEffect(() => {
    updateUrlParams({
      viewMode,
    });
  }, [viewMode]);
  useEffect(() => {
    updateUrlParams({
      category: selectedCategory,
      accommodation: selectedAccommodationFilter,
      teamName: selectedTeamNameFilter,
    });
  }, [selectedCategory, selectedAccommodationFilter, selectedTeamNameFilter]);
  useEffect(() => {
    const handlePopState = () => {
      const params = getUrlParams();
      setViewMode(params.viewMode);
      setSelectedCategory(params.category);
      setSelectedAccommodationFilter(params.accommodation);
      setSelectedTeamNameFilter(params.teamName);
    };
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);
  useEffect(() => {
    if (!window.db) return;
    const unsubscribe = onSnapshot(
      collection(window.db, "places"),
      (snapshot) => {
        const places = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (data.type !== "ubytovanie") return;
          places.push({
            id: docSnap.id,
            name: data.name || "(bez názvu)",
            accommodationType: data.accommodationType || null,
            capacity: data.capacity ?? null,
            headerColor: data.headerColor || "#1e40af",
            headerTextColor: data.headerTextColor || "#000000",
            assignedTeams: [],
          });
        });
        setAccommodations(places);
      },
      (err) => {},
    );
    return () => unsubscribe();
  }, []);
  useEffect(() => {
    if (!window.db) return;
    const unsubscribe = onSnapshot(
      collection(window.db, "users"),
      (snapshot) => {
        const teams = [];
        snapshot.forEach((doc) => {
          const data = doc.data() || {};
          if (data.teams && typeof data.teams === "object") {
            Object.entries(data.teams).forEach(([category, teamArray]) => {
              if (!Array.isArray(teamArray)) return;
              teamArray.forEach((team) => {
                if (!team?.teamName) return;
                const accomType = team.accommodation?.type?.trim?.() || "";
                const hasAccommodation =
                  accomType !== "" &&
                  accomType.toLowerCase() !== "bez ubytovania";
                if (!hasAccommodation) return;
                const playerCount = Array.isArray(team.playerDetails)
                  ? team.playerDetails.length
                  : 0;
                const womenRTCount = Array.isArray(team.womenTeamMemberDetails)
                  ? team.womenTeamMemberDetails.length
                  : 0;
                const menRTCount = Array.isArray(team.menTeamMemberDetails)
                  ? team.menTeamMemberDetails.length
                  : 0;
                const femaleDrivers = Array.isArray(team.driverDetailsFemale)
                  ? team.driverDetailsFemale.length
                  : 0;
                const maleDrivers = Array.isArray(team.driverDetailsMale)
                  ? team.driverDetailsMale.length
                  : 0;
                const totalPeople =
                  playerCount +
                  womenRTCount +
                  menRTCount +
                  femaleDrivers +
                  maleDrivers;
                const peopleWithAccommodation =
                  calculatePeopleWithAccommodation({
                    category,
                    teamName: team.teamName.trim(),
                    fullTeamData: team,
                    userId: doc.id,
                    teamId:
                      team.teamId ||
                      team.teamName.toLowerCase().replace(/\s+/g, "-"),
                    assignedPlace: team.accommodation?.name || null,
                  });
                teams.push({
                  category,
                  teamName: team.teamName.trim(),
                  accommodation: accomType,
                  totalPeople,
                  peopleWithAccommodation,
                  fullTeamData: team,
                  userId: doc.id,
                  teamId:
                    team.teamId ||
                    team.teamName.toLowerCase().replace(/\s+/g, "-"),
                  assignedPlace: team.accommodation?.name || null,
                  teamPath: {
                    userId: doc.id,
                    category: category,
                    teamIndex: teamArray.indexOf(team),
                  },
                });
              });
            });
          }
        });
        setAllTeams(teams);
      },
      () => {},
    );
    return () => unsubscribe();
  }, []);
  const normalizeTeamName = (teamName) => {
    if (!teamName) return teamName;
    const trimmed = teamName.trim();
    const lastChar = trimmed.slice(-1);
    const secondLastChar = trimmed.slice(-2, -1);
    if (/^[A-Z]$/.test(lastChar) && secondLastChar === " ") {
      return trimmed.slice(0, -2).trim();
    }
    if (/^[A-Z]$/.test(lastChar)) {
      return trimmed.slice(0, -1).trim();
    }
    return trimmed;
  };
  const uniqueTeamNames = [
    ...new Set(
      allTeams.map((team) => {
        const normalized = normalizeTeamName(team.teamName);
        return normalized || team.teamName;
      }),
    ),
  ]
    .sort((a, b) =>
      a.localeCompare(b, "sk", {
        sensitivity: "base",
      }),
    )
    .filter((name) => name !== "");
  const teamMatchesFilter = (team, filter) => {
    if (!filter) return true;
    const normalizedTeamName = normalizeTeamName(team.teamName);
    const normalizedFilter = normalizeTeamName(filter);
    if (normalizedTeamName === normalizedFilter) {
      return true;
    }
    if (team.teamName === filter) {
      return true;
    }
    return false;
  };
  const sortTeams = (teams) => {
    return [...teams].sort((a, b) => {
      const categoryCompare = a.category.localeCompare(b.category, "sk", {
        sensitivity: "base",
      });
      if (categoryCompare !== 0) return categoryCompare;
      return a.teamName.localeCompare(b.teamName, "sk", {
        sensitivity: "base",
      });
    });
  };
  const unassignedTeams = sortTeams(
    allTeams.filter((team) => !team.assignedPlace),
  );
  const assignedTeams = sortTeams(
    allTeams.filter((team) => team.assignedPlace),
  );
  const categories = [...new Set(allTeams.map((team) => team.category))].sort();
  const filteredUnassignedTeams = unassignedTeams.filter((team) => {
    if (selectedCategory && team.category !== selectedCategory) return false;
    if (
      selectedTeamNameFilter &&
      !teamMatchesFilter(team, selectedTeamNameFilter)
    )
      return false;
    return true;
  });
  const filteredAssignedTeams = assignedTeams.filter((team) => {
    if (selectedCategory && team.category !== selectedCategory) return false;
    if (
      selectedTeamNameFilter &&
      !teamMatchesFilter(team, selectedTeamNameFilter)
    )
      return false;
    if (selectedAccommodationFilter) {
      const selectedAccommodation = accommodations.find(
        (a) => a.id === selectedAccommodationFilter,
      );
      if (!selectedAccommodation) return false;
      return team.assignedPlace === selectedAccommodation.name;
    }
    return true;
  });
  const getActualCapacity = (placeId) => {
    const place = accommodations.find((p) => p.id === placeId);
    if (!place)
      return {
        used: 0,
        remaining: null,
      };
    const allTeamsInPlace = assignedTeams.filter(
      (team) => team.assignedPlace === place.name,
    );
    const usedCapacity = allTeamsInPlace.reduce(
      (sum, team) => sum + team.peopleWithAccommodation,
      0,
    );
    const remainingCapacity =
      place.capacity !== null ? place.capacity - usedCapacity : null;
    return {
      used: usedCapacity,
      remaining: remainingCapacity,
    };
  };
  const getFilteredTeamsPeopleCount = (teamsArray) => {
    return teamsArray.reduce((sum, team) => sum + (team.totalPeople || 0), 0);
  };
  const getFilteredTeamsPeopleWithAccommodationCount = (teamsArray) => {
    return teamsArray.reduce(
      (sum, team) => sum + (team.peopleWithAccommodation || 0),
      0,
    );
  };
  const accommodationsWithTeams = accommodations
    .filter((place) => {
      if (selectedAccommodationFilter) {
        return place.id === selectedAccommodationFilter;
      }
      return true;
    })
    .map((place) => {
      const allTeamsInPlace = sortTeams(
        assignedTeams.filter((team) => team.assignedPlace === place.name),
      );
      const filteredTeamsInPlace = sortTeams(
        assignedTeams.filter((team) => {
          if (team.assignedPlace !== place.name) return false;
          if (selectedCategory && team.category !== selectedCategory)
            return false;
          if (
            selectedTeamNameFilter &&
            !teamMatchesFilter(team, selectedTeamNameFilter)
          )
            return false;
          return true;
        }),
      );
      const actualCapacity = getActualCapacity(place.id);
      return {
        ...place,
        allAssignedTeams: allTeamsInPlace,
        filteredAssignedTeams: filteredTeamsInPlace,
        usedCapacity: actualCapacity.used,
        remainingCapacity: actualCapacity.remaining,
      };
    })
    .filter((place) => {
      if (
        (selectedCategory || selectedTeamNameFilter) &&
        place.filteredAssignedTeams.length === 0
      ) {
        return false;
      }
      return true;
    });
  const getTeamAccommodationColor = (team) => {
    if (!team.assignedPlace) return null;
    const accommodation = accommodations.find(
      (place) => place.name === team.assignedPlace,
    );
    if (!accommodation) return null;
    return accommodation.headerColor || "#1e40af";
  };
  const getTeamAccommodationTextColor = (team) => {
    if (!team.assignedPlace) return null;
    const accommodation = accommodations.find(
      (place) => place.name === team.assignedPlace,
    );
    if (!accommodation) return null;
    return accommodation.headerTextColor || "#ffffff";
  };
  const categoriesData = categories.map((category) => {
    const teamsInCategory = allTeams.filter(
      (team) => team.category === category,
    );
    const assignedTeamsInCategory = teamsInCategory.filter(
      (team) => team.assignedPlace,
    );
    const unassignedTeamsInCategory = teamsInCategory.filter(
      (team) => !team.assignedPlace,
    );
    const totalPeople = teamsInCategory.reduce(
      (sum, team) => sum + (team.totalPeople || 0),
      0,
    );
    const peopleWithAccommodation = teamsInCategory.reduce(
      (sum, team) => sum + (team.peopleWithAccommodation || 0),
      0,
    );
    const assignedPeople = assignedTeamsInCategory.reduce(
      (sum, team) => sum + (team.peopleWithAccommodation || 0),
      0,
    );
    const unassignedPeople = unassignedTeamsInCategory.reduce(
      (sum, team) => sum + (team.peopleWithAccommodation || 0),
      0,
    );
    return {
      name: category,
      teams: teamsInCategory,
      assignedTeams: assignedTeamsInCategory,
      unassignedTeams: unassignedTeamsInCategory,
      totalTeams: teamsInCategory.length,
      totalPeople,
      peopleWithAccommodation,
      assignedPeople,
      unassignedPeople,
      assignedTeamsCount: assignedTeamsInCategory.length,
      unassignedTeamsCount: unassignedTeamsInCategory.length,
    };
  });
  const filteredCategoriesData = categoriesData.filter((categoryData) => {
    if (selectedCategory && categoryData.name !== selectedCategory)
      return false;
    if (selectedTeamNameFilter) {
      const hasMatchingTeam = categoryData.teams.some((team) =>
        teamMatchesFilter(team, selectedTeamNameFilter),
      );
      if (!hasMatchingTeam) return false;
    }
    if (selectedAccommodationFilter) {
      const selectedAccommodation = accommodations.find(
        (a) => a.id === selectedAccommodationFilter,
      );
      if (!selectedAccommodation) return false;
      const hasTeamInAccommodation = categoryData.assignedTeams.some(
        (team) => team.assignedPlace === selectedAccommodation.name,
      );
      if (!hasTeamInAccommodation) return false;
    }
    return true;
  });
  const openEditModal = (place) => {
    setSelectedPlaceForEdit(place);
    setNewHeaderColor(place.headerColor || "#1e40af");
    setNewHeaderTextColor(place.headerTextColor || "#000000");
    setIsColorModalOpen(true);
  };
  const saveHeaderColor = async () => {
    if (!selectedPlaceForEdit || !window.db) return;
    try {
      const placeRef = doc(window.db, "places", selectedPlaceForEdit.id);
      await updateDoc(placeRef, {
        headerColor: newHeaderColor,
        headerTextColor: newHeaderTextColor,
      });
      setAccommodations((prev) =>
        prev.map((p) =>
          p.id === selectedPlaceForEdit.id
            ? {
                ...p,
                headerColor: newHeaderColor,
                headerTextColor: newHeaderTextColor,
              }
            : p,
        ),
      );
      await createAccommodationNotification("update_accommodation_color", {
        accommodationName: selectedPlaceForEdit.name,
        newHeaderColor: newHeaderColor,
        newHeaderTextColor: newHeaderTextColor,
      });
      window.showGlobalNotification(
        "Farba hlavičky bola aktualizovaná",
        "success",
      );
    } catch (err) {
      window.showGlobalNotification("Nepodarilo sa uložiť farbu", "error");
    }
    setIsColorModalOpen(false);
    setSelectedPlaceForEdit(null);
  };
  const openAssignModal = async (team) => {
    setSelectedTeam(team);
    setIsLoading(true);
    const filteredAccommodations = accommodations.filter(
      (place) =>
        place.accommodationType &&
        team.accommodation &&
        place.accommodationType
          .toLowerCase()
          .includes(team.accommodation.toLowerCase()),
    );
    setAvailableAccommodations(filteredAccommodations);
    if (team.assignedPlace) {
      const assignedPlace = filteredAccommodations.find(
        (p) => p.name === team.assignedPlace,
      );
      if (assignedPlace) {
        setSelectedAccommodationId(assignedPlace.id);
      }
    } else {
      setSelectedAccommodationId("");
    }
    setIsLoading(false);
    setIsAssignModalOpen(true);
  };
  const saveAccommodationAssignment = async () => {
    if (!selectedTeam || !selectedAccommodationId || !window.db) return;
    const selectedPlace = availableAccommodations.find(
      (p) => p.id === selectedAccommodationId,
    );
    if (!selectedPlace) return;
    setIsLoading(true);
    try {
      const userRef = doc(window.db, "users", selectedTeam.userId);
      const userDoc = await getDoc(userRef);
      if (!userDoc.exists()) {
        throw new Error("Používateľský dokument neexistuje");
      }
      const userData = userDoc.data();
      const teams = userData.teams || {};
      const teamArray = teams[selectedTeam.category] || [];
      const oldAccommodation = selectedTeam.assignedPlace;
      const updatedTeamArray = teamArray.map((teamItem) => {
        if (teamItem.teamName === selectedTeam.teamName) {
          return {
            ...teamItem,
            accommodation: {
              ...teamItem.accommodation,
              name: selectedPlace.name,
            },
          };
        }
        return teamItem;
      });
      await updateDoc(userRef, {
        [`teams.${selectedTeam.category}`]: updatedTeamArray,
      });
      if (oldAccommodation) {
        await createAccommodationNotification("change_accommodation", {
          teamName: selectedTeam.teamName,
          category: selectedTeam.category,
          teamId: selectedTeam.teamId,
          userId: selectedTeam.userId,
          totalPeople: selectedTeam.peopleWithAccommodation,
          oldAccommodation: oldAccommodation,
          newAccommodation: selectedPlace.name,
        });
      } else {
        await createAccommodationNotification("assign_accommodation", {
          teamName: selectedTeam.teamName,
          category: selectedTeam.category,
          teamId: selectedTeam.teamId,
          userId: selectedTeam.userId,
          totalPeople: selectedTeam.peopleWithAccommodation,
          accommodationName: selectedPlace.name,
        });
      }
      window.showGlobalNotification(
        `Tím "${selectedTeam.teamName}" bol priradený do ubytovne "${selectedPlace.name}"`,
        "success",
      );
      setIsAssignModalOpen(false);
      setSelectedTeam(null);
      setSelectedAccommodationId("");
    } catch (err) {
      window.showGlobalNotification("Nepodarilo sa priradiť ubytovňu", "error");
    } finally {
      setIsLoading(false);
    }
  };
  const openRemoveConfirmation = (team) => {
    setTeamToRemove(team);
    setIsRemoveModalOpen(true);
  };
  const removeTeamAssignment = async () => {
    if (!teamToRemove || !window.db) return;
    setIsLoading(true);
    try {
      const userRef = doc(window.db, "users", teamToRemove.userId);
      const userDoc = await getDoc(userRef);
      if (!userDoc.exists()) {
        throw new Error("Používateľský dokument neexistuje");
      }
      const userData = userDoc.data();
      const teams = userData.teams || {};
      const teamArray = teams[teamToRemove.category] || [];
      const updatedTeamArray = teamArray.map((teamItem) => {
        if (teamItem.teamName === teamToRemove.teamName) {
          return {
            ...teamItem,
            accommodation: {
              ...teamItem.accommodation,
              name: null,
            },
          };
        }
        return teamItem;
      });
      await updateDoc(userRef, {
        [`teams.${teamToRemove.category}`]: updatedTeamArray,
      });
      await createAccommodationNotification("remove_accommodation", {
        teamName: teamToRemove.teamName,
        category: teamToRemove.category,
        teamId: teamToRemove.teamId,
        userId: teamToRemove.userId,
        totalPeople: teamToRemove.peopleWithAccommodation,
        oldAccommodation: teamToRemove.assignedPlace,
      });
      window.showGlobalNotification(
        `Priradenie tímu "${teamToRemove.teamName}" bolo odstránené`,
        "success",
      );
      setIsRemoveModalOpen(false);
      setTeamToRemove(null);
    } catch (err) {
      window.showGlobalNotification(
        "Nepodarilo sa odstrániť priradenie",
        "error",
      );
    } finally {
      setIsLoading(false);
    }
  };
  const resetFilters = () => {
    setSelectedCategory("");
    setSelectedAccommodationFilter("");
    setSelectedTeamNameFilter("");
  };
  const getFilterDescription = () => {
    const filters = [];
    if (selectedCategory) {
      filters.push(`Kategória: ${selectedCategory}`);
    }
    if (selectedAccommodationFilter) {
      const accommodation = accommodations.find(
        (a) => a.id === selectedAccommodationFilter,
      );
      filters.push(
        `Ubytovňa: ${accommodation?.name || selectedAccommodationFilter}`,
      );
    }
    if (selectedTeamNameFilter) {
      filters.push(`Tím: ${selectedTeamNameFilter}`);
    }
    return filters.join(" + ");
  };
  const hexToRgb = (hex) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgb(${r}, ${g}, ${b})`;
  };
  const hexToHsl = (hex) => {
    let r = parseInt(hex.slice(1, 3), 16) / 255;
    let g = parseInt(hex.slice(3, 5), 16) / 255;
    let b = parseInt(hex.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h,
      s,
      l = (max + min) / 2;
    if (max === min) {
      h = s = 0;
    } else {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r:
          h = (g - b) / d + (g < b ? 6 : 0);
          break;
        case g:
          h = (b - r) / d + 2;
          break;
        case b:
          h = (r - g) / d + 4;
          break;
      }
      h /= 6;
    }
    h = Math.round(h * 360);
    s = Math.round(s * 100);
    l = Math.round(l * 100);
    return `hsl(${h}, ${s}%, ${l}%)`;
  };
  return React.createElement(
    "div",
    {
      className: "min-h-screen bg-gray-50 py-4 px-3 relative",
    },
    React.createElement(
      "div",
      {
        className: "max-w-7xl mx-auto h-full",
      },
      React.createElement(
        "div",
        {
          className: "mb-4 bg-white rounded-xl shadow p-3",
        },
        React.createElement(
          "div",
          {
            className: "flex items-center justify-between gap-2",
          },
          React.createElement(
            "span",
            {
              className: "text-sm font-semibold text-gray-700",
            },
            "Zobrazenie:",
          ),
          React.createElement(
            "div",
            {
              className: "flex items-center gap-2",
            },
            React.createElement(
              "span",
              {
                className: `text-xs font-medium ${viewMode === "accommodation" ? "text-blue-600" : "text-gray-500"}`,
              },
              "ubytovne",
            ),
            React.createElement(
              "button",
              {
                onClick: () => {
                  const newMode =
                    viewMode === "accommodation" ? "category" : "accommodation";
                  setViewMode(newMode);
                },
                className:
                  "relative inline-flex h-7 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500",
                style: {
                  width: "64px",
                  backgroundColor: "#d1d5db",
                },
              },
              React.createElement("span", {
                className: "inline-block h-5 w-5 rounded-full transition-transform",
                style: {
                  backgroundColor: "#22c55e",
                  transform:
                    viewMode === "category"
                      ? "translateX(40px)"
                      : "translateX(4px)",
                },
              }),
            ),
            React.createElement(
              "span",
              {
                className: `text-xs font-medium ${viewMode === "category" ? "text-blue-600" : "text-gray-500"}`,
              },
              "kategórie",
            ),
          ),
        ),
        userProfileData?.role === "admin" &&
          React.createElement(
            "div",
            {
              className:
                "flex items-center justify-between gap-2 mt-3 pt-3 border-t border-gray-100",
            },
            React.createElement(
              "span",
              {
                className: "text-xs font-medium text-gray-700",
              },
              "Zverejnenie ubytovne",
            ),
            React.createElement(
              "div",
              {
                className: "flex items-center gap-2",
              },
              React.createElement(
                "button",
                {
                  type: "button",
                  onClick: () =>
                    handleGlobalToggleAccommodationPublic(!globalIsPublic),
                  disabled: isUpdatingPublic || accommodationTypes.length === 0,
                  className:
                    "relative inline-flex h-7 w-12 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-green-500",
                  style: {
                    backgroundColor: globalIsPublic ? "#22c55e" : "#d1d5db",
                    opacity:
                      isUpdatingPublic || accommodationTypes.length === 0
                        ? 0.5
                        : 1,
                  },
                },
                React.createElement("span", {
                  className: `inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${globalIsPublic ? "translate-x-6" : "translate-x-1"}`,
                }),
              ),
              React.createElement(
                "span",
                {
                  className: "text-xs text-gray-500",
                },
                globalIsPublic ? "Zverejnené" : "Nezverejnené",
              ),
            ),
          ),
      ),
      React.createElement(
        "div",
        {
          className: "mb-4 bg-white rounded-xl shadow p-4",
        },
        React.createElement(
          "div",
          {
            className: "flex flex-col gap-3",
          },
          React.createElement(
            "div",
            {
              className: "w-full",
            },
            React.createElement(
              "label",
              {
                className: "block text-xs font-medium text-gray-700 mb-1",
                htmlFor: "category-filter",
              },
              "Kategória",
            ),
            React.createElement(
              "select",
              {
                id: "category-filter",
                value: selectedCategory,
                onChange: (e) => setSelectedCategory(e.target.value),
                className:
                  "w-full px-3 py-2.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500",
              },
              React.createElement(
                "option",
                {
                  value: "",
                },
                "Všetky kategórie",
              ),
              categories.map((category) =>
                React.createElement(
                  "option",
                  {
                    key: category,
                    value: category,
                  },
                  category,
                ),
              ),
            ),
          ),
          React.createElement(
            "div",
            {
              className: "w-full",
            },
            React.createElement(
              "label",
              {
                className: "block text-xs font-medium text-gray-700 mb-1",
                htmlFor: "accommodation-filter",
              },
              "Ubytovňa",
            ),
            React.createElement(
              "select",
              {
                id: "accommodation-filter",
                value: selectedAccommodationFilter,
                onChange: (e) => setSelectedAccommodationFilter(e.target.value),
                className:
                  "w-full px-3 py-2.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500",
              },
              React.createElement(
                "option",
                {
                  value: "",
                },
                "Všetky ubytovne",
              ),
              accommodations.map((place) =>
                React.createElement(
                  "option",
                  {
                    key: place.id,
                    value: place.id,
                  },
                  place.name,
                ),
              ),
            ),
          ),
          React.createElement(
            "div",
            {
              className: "w-full",
            },
            React.createElement(
              "label",
              {
                className: "block text-xs font-medium text-gray-700 mb-1",
                htmlFor: "team-name-filter",
              },
              "Tím",
            ),
            React.createElement(
              "select",
              {
                id: "team-name-filter",
                value: selectedTeamNameFilter,
                onChange: (e) => setSelectedTeamNameFilter(e.target.value),
                className:
                  "w-full px-3 py-2.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500",
              },
              React.createElement(
                "option",
                {
                  value: "",
                },
                "Všetky tímy",
              ),
              uniqueTeamNames.map((teamName) =>
                React.createElement(
                  "option",
                  {
                    key: teamName,
                    value: teamName,
                  },
                  teamName,
                ),
              ),
            ),
          ),
          React.createElement(
            "button",
            {
              onClick: resetFilters,
              className:
                "w-full px-4 py-2.5 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-lg transition font-medium text-sm",
            },
            "Zrušiť filtre",
          ),
        ),
        (selectedCategory ||
          selectedAccommodationFilter ||
          selectedTeamNameFilter) &&
          React.createElement(
            "div",
            {
              className: "mt-3 pt-3 border-t border-gray-200",
            },
            React.createElement(
              "div",
              {
                className: "flex flex-wrap gap-2",
              },
              selectedCategory &&
                React.createElement(
                  "span",
                  {
                    className:
                      "px-2.5 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-medium flex items-center gap-1",
                  },
                  selectedCategory,
                  React.createElement(
                    "button",
                    {
                      onClick: () => setSelectedCategory(""),
                      className:
                        "ml-1 text-blue-600 hover:text-blue-800 text-base leading-none",
                    },
                    "×",
                  ),
                ),
              selectedAccommodationFilter &&
                React.createElement(
                  "span",
                  {
                    className:
                      "px-2.5 py-1 bg-green-100 text-green-800 rounded-full text-xs font-medium flex items-center gap-1 max-w-full",
                  },
                  React.createElement(
                    "span",
                    {
                      className: "truncate max-w-[150px]",
                    },
                    accommodations.find(
                      (a) => a.id === selectedAccommodationFilter,
                    )?.name || selectedAccommodationFilter,
                  ),
                  React.createElement(
                    "button",
                    {
                      onClick: () => setSelectedAccommodationFilter(""),
                      className:
                        "ml-1 text-green-600 hover:text-green-800 text-base leading-none",
                    },
                    "×",
                  ),
                ),
              selectedTeamNameFilter &&
                React.createElement(
                  "span",
                  {
                    className:
                      "px-2.5 py-1 bg-purple-100 text-purple-800 rounded-full text-xs font-medium flex items-center gap-1 max-w-full",
                  },
                  React.createElement(
                    "span",
                    {
                      className: "truncate max-w-[150px]",
                    },
                    selectedTeamNameFilter,
                  ),
                  React.createElement(
                    "button",
                    {
                      onClick: () => setSelectedTeamNameFilter(""),
                      className:
                        "ml-1 text-purple-600 hover:text-purple-800 text-base leading-none",
                    },
                    "×",
                  ),
                ),
            ),
          ),
      ),
      viewMode === "accommodation"
        ? React.createElement(
            "div",
            {
              className: "flex flex-col gap-4",
            },
            filteredUnassignedTeams.length > 0 &&
              React.createElement(
                "div",
                {
                  className: "w-full",
                },
                React.createElement(
                  "div",
                  {
                    className: "bg-white rounded-xl shadow overflow-hidden",
                  },
                  React.createElement(
                    "div",
                    {
                      className: "bg-green-700 text-white px-4 py-3",
                    },
                    React.createElement(
                      "h2",
                      {
                        className: "text-base font-bold leading-tight",
                      },
                      `Bez priradenia (${filteredUnassignedTeams.length})`,
                    ),
                  ),
                  React.createElement(
                    "div",
                    {
                      className: "p-3 max-h-[50vh] overflow-y-auto",
                    },
                    React.createElement(
                      "ul",
                      {
                        className: "space-y-2",
                      },
                      filteredUnassignedTeams.map((team, i) => {
                        let categoryColor = "#6b7280";
                        if (
                          window.categorySettingsData &&
                          window.categorySettingsData[team.category]
                        ) {
                          if (
                            window.categorySettingsData[team.category].drawColor
                          ) {
                            categoryColor =
                              window.categorySettingsData[team.category]
                                .drawColor;
                          }
                        }
                        const getContrastColor = (hexColor) => {
                          const r = parseInt(hexColor.slice(1, 3), 16);
                          const g = parseInt(hexColor.slice(3, 5), 16);
                          const b = parseInt(hexColor.slice(5, 7), 16);
                          const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
                          return luminance > 128 ? "#000000" : "#ffffff";
                        };
                        const textColor = getContrastColor(categoryColor);
                        return React.createElement(
                          "li",
                          {
                            key: i,
                            className:
                              "py-2.5 px-3 rounded border-l-4 border-green-500 flex items-start gap-2",
                            style: {
                              backgroundColor: categoryColor,
                              color: textColor,
                            },
                          },
                          React.createElement(
                            "div",
                            {
                              className: "flex-grow min-w-0",
                            },
                            React.createElement(
                              "div",
                              {
                                className: "font-medium text-sm break-words",
                                style: {
                                  color: textColor,
                                },
                              },
                              `${team.category}: ${team.teamName}`,
                            ),
                            React.createElement(
                              "div",
                              {
                                className: "text-xs mt-0.5",
                                style: {
                                  color: textColor,
                                  opacity: 0.85,
                                },
                              },
                              `${team.peopleWithAccommodation} z ${team.totalPeople} osôb • ${team.accommodation}`,
                            ),
                          ),
                          React.createElement(
                            "button",
                            {
                              onClick: () => openAssignModal(team),
                              className:
                                "p-2 rounded-full flex-shrink-0 min-w-[40px] min-h-[40px] flex items-center justify-center",
                              style: {
                                color: textColor,
                                backgroundColor: "rgba(255,255,255,0.2)",
                              },
                            },
                            React.createElement(
                              "svg",
                              {
                                className: "w-5 h-5",
                                fill: "none",
                                stroke: "currentColor",
                                viewBox: "0 0 24 24",
                                strokeWidth: "2",
                              },
                              React.createElement("path", {
                                strokeLinecap: "round",
                                strokeLinejoin: "round",
                                d: "M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z",
                              }),
                            ),
                          ),
                        );
                      }),
                    ),
                  ),
                ),
              ),
            React.createElement(
              "div",
              {
                className: "w-full",
              },
              React.createElement(
                "div",
                {
                  className: "h-full flex flex-col",
                },
                accommodationsWithTeams.length === 0
                  ? React.createElement(
                      "div",
                      {
                        className: "bg-white rounded-xl shadow p-6 text-center",
                      },
                      React.createElement(
                        "p",
                        {
                          className: "text-gray-500 text-sm",
                        },
                        selectedCategory ||
                          selectedAccommodationFilter ||
                          selectedTeamNameFilter
                          ? "Žiadne ubytovacie miesta pre zvolené filtre"
                          : "Zatiaľ žiadne ubytovacie miesta...",
                      ),
                    )
                  : React.createElement(
                      "div",
                      {
                        className: "flex flex-col gap-4",
                      },
                      accommodationsWithTeams.map((place) => {
                        const minHeight = 200;
                        return React.createElement(
                          "div",
                          {
                            key: place.id,
                            className:
                              "bg-white rounded-xl shadow overflow-hidden flex flex-col min-w-0",
                          },
                          React.createElement(
                            "div",
                            {
                              className:
                                "px-4 py-3 relative flex items-start justify-between gap-2 flex-shrink-0 min-w-0",
                              style: {
                                backgroundColor: place.headerColor,
                                color: place.headerTextColor || "#000000",
                              },
                            },
                            React.createElement(
                              "div",
                              {
                                className: "flex-grow min-w-0",
                              },
                              React.createElement(
                                "h3",
                                {
                                  className:
                                    "text-base font-bold break-words leading-tight",
                                },
                                place.name || "Ubytovacie miesto",
                              ),
                              React.createElement(
                                "div",
                                {
                                  className: "text-xs opacity-90 mt-0.5",
                                },
                                `${place.allAssignedTeams.length} tímov • ${place.usedCapacity} osôb`,
                              ),
                            ),
                          ),
                          React.createElement(
                            "div",
                            {
                              className:
                                "p-3 flex-grow overflow-hidden flex flex-col min-w-0",
                              style: {
                                minHeight: `${minHeight}px`,
                              },
                            },
                            React.createElement(
                              "div",
                              {
                                className: "space-y-2 flex-shrink-0 min-w-0",
                              },
                              React.createElement(
                                "p",
                                {
                                  className:
                                    "text-gray-700 text-xs break-words",
                                },
                                React.createElement(
                                  "span",
                                  {
                                    className: "font-semibold",
                                  },
                                  "Typ: ",
                                ),
                                place.accommodationType || "neurčený",
                              ),
                              place.capacity !== null &&
                                React.createElement(
                                  "p",
                                  {
                                    className: "text-gray-700 text-xs",
                                  },
                                  React.createElement(
                                    "span",
                                    {
                                      className: "font-semibold",
                                    },
                                    "Kapacita: ",
                                  ),
                                  `${place.usedCapacity} / ${place.capacity} osôb`,
                                ),
                              place.remainingCapacity !== null &&
                                React.createElement(
                                  "p",
                                  {
                                    className: `text-xs font-medium ${place.remainingCapacity < 0 ? "text-red-600" : "text-gray-700"}`,
                                  },
                                  React.createElement(
                                    "span",
                                    {
                                      className: "font-semibold",
                                    },
                                    "Zostáva: ",
                                  ),
                                  `${place.remainingCapacity} osôb`,
                                ),
                            ),
                            place.filteredAssignedTeams.length > 0 &&
                              React.createElement(
                                "div",
                                {
                                  className:
                                    "mt-2 flex-grow overflow-hidden flex flex-col min-w-0",
                                },
                                React.createElement(
                                  "h4",
                                  {
                                    className:
                                      "font-semibold text-gray-800 mb-2 text-xs",
                                  },
                                  `Priradené (${place.filteredAssignedTeams.length})`,
                                ),
                                React.createElement(
                                  "ul",
                                  {
                                    className: "space-y-1.5 pr-1 min-w-0",
                                  },
                                  place.filteredAssignedTeams.map(
                                    (team, index) => {
                                      let categoryColor = "#6b7280";
                                      if (
                                        window.categorySettingsData &&
                                        window.categorySettingsData[
                                          team.category
                                        ]
                                      ) {
                                        if (
                                          window.categorySettingsData[
                                            team.category
                                          ].drawColor
                                        ) {
                                          categoryColor =
                                            window.categorySettingsData[
                                              team.category
                                            ].drawColor;
                                        }
                                      }
                                      const getContrastColor = (hexColor) => {
                                        const r = parseInt(
                                          hexColor.slice(1, 3),
                                          16,
                                        );
                                        const g = parseInt(
                                          hexColor.slice(3, 5),
                                          16,
                                        );
                                        const b = parseInt(
                                          hexColor.slice(5, 7),
                                          16,
                                        );
                                        const luminance =
                                          0.299 * r + 0.587 * g + 0.114 * b;
                                        return luminance > 128
                                          ? "#000000"
                                          : "#ffffff";
                                      };
                                      const textColor =
                                        getContrastColor(categoryColor);
                                      return React.createElement(
                                        "li",
                                        {
                                          key: index,
                                          className:
                                            "py-2 px-2.5 rounded border border-gray-200 flex items-center justify-between gap-2 min-w-0",
                                          style: {
                                            backgroundColor: categoryColor,
                                            color: textColor,
                                          },
                                        },
                                        React.createElement(
                                          "div",
                                          {
                                            className: "min-w-0 flex-grow",
                                          },
                                          React.createElement(
                                            "div",
                                            {
                                              className:
                                                "font-medium text-xs break-words",
                                              style: {
                                                color: textColor,
                                              },
                                            },
                                            `${team.category}: ${team.teamName}`,
                                          ),
                                          React.createElement(
                                            "div",
                                            {
                                              className: "text-[10px] mt-0.5",
                                              style: {
                                                color: textColor,
                                                opacity: 0.8,
                                              },
                                            },
                                            `${team.peopleWithAccommodation} z ${team.totalPeople} osôb`,
                                          ),
                                        ),
                                        React.createElement(
                                          "div",
                                          {
                                            className:
                                              "flex items-center gap-1 flex-shrink-0",
                                          },
                                          React.createElement(
                                            "button",
                                            {
                                              onClick: () =>
                                                openAssignModal(team),
                                              className:
                                                "p-2 rounded-full min-w-[36px] min-h-[36px] flex items-center justify-center",
                                              style: {
                                                color: textColor,
                                                backgroundColor:
                                                  "rgba(255,255,255,0.2)",
                                              },
                                            },
                                            React.createElement(
                                              "svg",
                                              {
                                                className: "w-3.5 h-3.5",
                                                fill: "none",
                                                stroke: "currentColor",
                                                viewBox: "0 0 24 24",
                                                strokeWidth: "2",
                                              },
                                              React.createElement("path", {
                                                strokeLinecap: "round",
                                                strokeLinejoin: "round",
                                                d: "M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z",
                                              }),
                                            ),
                                          ),
                                          React.createElement(
                                            "button",
                                            {
                                              onClick: () =>
                                                openRemoveConfirmation(team),
                                              className:
                                                "p-2 rounded-full min-w-[36px] min-h-[36px] flex items-center justify-center",
                                              style: {
                                                color: textColor,
                                                backgroundColor:
                                                  "rgba(255,255,255,0.2)",
                                              },
                                            },
                                            React.createElement(
                                              "svg",
                                              {
                                                className: "w-3.5 h-3.5",
                                                fill: "none",
                                                stroke: "currentColor",
                                                viewBox: "0 0 24 24",
                                                strokeWidth: "2",
                                              },
                                              React.createElement("path", {
                                                strokeLinecap: "round",
                                                strokeLinejoin: "round",
                                                d: "M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16",
                                              }),
                                            ),
                                          ),
                                        ),
                                      );
                                    },
                                  ),
                                ),
                              ),
                          ),
                        );
                      }),
                    ),
              ),
            ),
          )
        : React.createElement(
            "div",
            {
              className: "flex flex-col gap-4",
            },
            filteredCategoriesData.length === 0
              ? React.createElement(
                  "div",
                  {
                    className: "bg-white rounded-xl shadow p-6 text-center",
                  },
                  React.createElement(
                    "p",
                    {
                      className: "text-gray-500 text-sm",
                    },
                    selectedCategory ||
                      selectedAccommodationFilter ||
                      selectedTeamNameFilter
                      ? "Žiadne kategórie pre zvolené filtre"
                      : "Zatiaľ žiadne kategórie s tímami...",
                  ),
                )
              : filteredCategoriesData.map((category) => {
                  let categoryColor = "#3b82f6";
                  if (
                    window.categorySettingsData &&
                    window.categorySettingsData[category.name]
                  ) {
                    if (window.categorySettingsData[category.name].drawColor) {
                      categoryColor =
                        window.categorySettingsData[category.name].drawColor;
                    }
                  }
                  const getContrastColor = (hexColor) => {
                    const r = parseInt(hexColor.slice(1, 3), 16);
                    const g = parseInt(hexColor.slice(3, 5), 16);
                    const b = parseInt(hexColor.slice(5, 7), 16);
                    const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
                    return luminance > 128 ? "#000000" : "#ffffff";
                  };
                  const categoryTextColorContrast =
                    getContrastColor(categoryColor);
                  return React.createElement(
                    "div",
                    {
                      key: category.name,
                      className:
                        "bg-white rounded-xl shadow overflow-hidden flex flex-col min-w-0",
                    },
                    React.createElement(
                      "div",
                      {
                        className:
                          "px-4 py-3 flex items-start justify-between gap-2 flex-shrink-0 min-w-0",
                        style: {
                          backgroundColor: categoryColor,
                          color: categoryTextColorContrast,
                        },
                      },
                      React.createElement(
                        "div",
                        {
                          className: "flex-grow min-w-0",
                        },
                        React.createElement(
                          "h3",
                          {
                            className:
                              "text-base font-bold break-words leading-tight",
                          },
                          category.name,
                        ),
                        React.createElement(
                          "div",
                          {
                            className: "text-[11px] opacity-90 mt-0.5",
                          },
                          `${category.assignedTeamsCount} z ${category.totalTeams} tímov • ${category.assignedPeople} z ${category.peopleWithAccommodation} osôb`,
                        ),
                      ),
                      React.createElement(
                        "div",
                        {
                          className:
                            "flex-shrink-0 text-[10px] font-medium bg-white px-2 py-0.5 rounded-full whitespace-nowrap",
                          style: {
                            color: "#000000",
                          },
                        },
                        `${category.totalTeams} tímov`,
                      ),
                    ),
                    React.createElement(
                      "div",
                      {
                        className: "p-3 flex-grow flex flex-col min-w-0",
                      },
                      category.unassignedTeams.length > 0 &&
                        (selectedTeamNameFilter
                          ? category.unassignedTeams.filter((team) =>
                              teamMatchesFilter(team, selectedTeamNameFilter),
                            ).length > 0
                          : true) &&
                        React.createElement(
                          "div",
                          {
                            className: "mb-3 flex-shrink-0 min-w-0",
                          },
                          React.createElement(
                            "h4",
                            {
                              className:
                                "font-semibold text-gray-800 mb-2 pb-1 border-b border-gray-200 text-xs",
                            },
                            `Nepriradené (${category.unassignedTeamsCount})`,
                          ),
                          React.createElement(
                            "ul",
                            {
                              className: "space-y-1.5 min-w-0",
                            },
                            category.unassignedTeams
                              .filter(
                                (team) =>
                                  !selectedTeamNameFilter ||
                                  teamMatchesFilter(
                                    team,
                                    selectedTeamNameFilter,
                                  ),
                              )
                              .map((team, index) => {
                                let teamCategoryColor = "#6b7280";
                                if (
                                  window.categorySettingsData &&
                                  window.categorySettingsData[team.category]
                                ) {
                                  if (
                                    window.categorySettingsData[team.category]
                                      .drawColor
                                  ) {
                                    teamCategoryColor =
                                      window.categorySettingsData[team.category]
                                        .drawColor;
                                  }
                                }
                                const teamTextColor =
                                  getContrastColor(teamCategoryColor);
                                return React.createElement(
                                  "li",
                                  {
                                    key: `${team.teamId}-${index}`,
                                    className:
                                      "py-2 px-2.5 rounded border border-gray-200 flex items-center justify-between gap-2 min-w-0",
                                    style: {
                                      backgroundColor: teamCategoryColor,
                                      color: teamTextColor,
                                    },
                                  },
                                  React.createElement(
                                    "div",
                                    {
                                      className: "min-w-0 flex-grow",
                                    },
                                    React.createElement(
                                      "div",
                                      {
                                        className:
                                          "font-medium text-xs break-words",
                                        style: {
                                          color: teamTextColor,
                                        },
                                      },
                                      `${team.category}: ${team.teamName}`,
                                    ),
                                    React.createElement(
                                      "div",
                                      {
                                        className: "text-[10px] mt-0.5",
                                        style: {
                                          color: teamTextColor,
                                          opacity: 0.8,
                                        },
                                      },
                                      `${team.peopleWithAccommodation} z ${team.totalPeople} osôb`,
                                    ),
                                  ),
                                  React.createElement(
                                    "button",
                                    {
                                      onClick: () => openAssignModal(team),
                                      className:
                                        "p-2 rounded-full flex-shrink-0 min-w-[36px] min-h-[36px] flex items-center justify-center",
                                      style: {
                                        color: teamTextColor,
                                        backgroundColor:
                                          "rgba(255,255,255,0.2)",
                                      },
                                    },
                                    React.createElement(
                                      "svg",
                                      {
                                        className: "w-3.5 h-3.5",
                                        fill: "none",
                                        stroke: "currentColor",
                                        viewBox: "0 0 24 24",
                                        strokeWidth: "2",
                                      },
                                      React.createElement("path", {
                                        strokeLinecap: "round",
                                        strokeLinejoin: "round",
                                        d: "M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z",
                                      }),
                                    ),
                                  ),
                                );
                              }),
                          ),
                        ),
                      category.assignedTeams.length > 0 &&
                        (selectedAccommodationFilter || selectedTeamNameFilter
                          ? category.assignedTeams.filter((team) => {
                              if (selectedAccommodationFilter) {
                                const selectedAccommodation =
                                  accommodations.find(
                                    (a) => a.id === selectedAccommodationFilter,
                                  );
                                if (!selectedAccommodation) return false;
                                return (
                                  team.assignedPlace ===
                                  selectedAccommodation.name
                                );
                              }
                              if (selectedTeamNameFilter) {
                                return teamMatchesFilter(
                                  team,
                                  selectedTeamNameFilter,
                                );
                              }
                              return true;
                            }).length > 0
                          : true) &&
                        React.createElement(
                          "div",
                          {
                            className: "flex-grow flex flex-col min-w-0",
                          },
                          React.createElement(
                            "h4",
                            {
                              className:
                                "font-semibold text-gray-800 mb-2 text-xs flex-shrink-0",
                            },
                            `Priradené (${category.assignedTeamsCount})`,
                          ),
                          React.createElement(
                            "ul",
                            {
                              className: "space-y-1.5 flex-grow pr-1 min-w-0",
                            },
                            category.assignedTeams
                              .filter((team) => {
                                if (selectedAccommodationFilter) {
                                  const selectedAccommodation =
                                    accommodations.find(
                                      (a) =>
                                        a.id === selectedAccommodationFilter,
                                    );
                                  if (!selectedAccommodation) return false;
                                  return (
                                    team.assignedPlace ===
                                    selectedAccommodation.name
                                  );
                                }
                                if (selectedTeamNameFilter) {
                                  return teamMatchesFilter(
                                    team,
                                    selectedTeamNameFilter,
                                  );
                                }
                                return true;
                              })
                              .sort((a, b) => {
                                if (a.assignedPlace !== b.assignedPlace) {
                                  return a.assignedPlace.localeCompare(
                                    b.assignedPlace,
                                    "sk",
                                    {
                                      sensitivity: "base",
                                    },
                                  );
                                }
                                return a.teamName.localeCompare(
                                  b.teamName,
                                  "sk",
                                  {
                                    sensitivity: "base",
                                  },
                                );
                              })
                              .map((team, index) => {
                                let teamCategoryColor = "#6b7280";
                                if (
                                  window.categorySettingsData &&
                                  window.categorySettingsData[team.category]
                                ) {
                                  if (
                                    window.categorySettingsData[team.category]
                                      .drawColor
                                  ) {
                                    teamCategoryColor =
                                      window.categorySettingsData[team.category]
                                        .drawColor;
                                  }
                                }
                                const teamTextColor =
                                  getContrastColor(teamCategoryColor);
                                const teamColor =
                                  getTeamAccommodationColor(team);
                                return React.createElement(
                                  "li",
                                  {
                                    key: `${team.teamId}-${index}`,
                                    className:
                                      "py-2 px-2.5 rounded border border-gray-200 flex items-center justify-between gap-2 min-w-0",
                                    style: {
                                      backgroundColor: teamCategoryColor,
                                      color: teamTextColor,
                                    },
                                  },
                                  React.createElement(
                                    "div",
                                    {
                                      className: "min-w-0 flex-grow",
                                    },
                                    React.createElement(
                                      "div",
                                      {
                                        className:
                                          "font-medium text-xs break-words",
                                        style: {
                                          color: teamTextColor,
                                        },
                                      },
                                      `${team.category}: ${team.teamName}`,
                                    ),
                                    React.createElement(
                                      "div",
                                      {
                                        className: "text-[10px] mt-0.5",
                                        style: {
                                          color: teamTextColor,
                                          opacity: 0.8,
                                        },
                                      },
                                      team.assignedPlace,
                                    ),
                                  ),
                                  React.createElement(
                                    "div",
                                    {
                                      className:
                                        "flex items-center gap-1 flex-shrink-0",
                                    },
                                    React.createElement(
                                      "div",
                                      {
                                        className:
                                          "w-7 h-7 flex-shrink-0 flex items-center justify-center text-[10px] font-bold rounded",
                                        style: {
                                          backgroundColor:
                                            teamColor || "#6b7280",
                                          color:
                                            getTeamAccommodationTextColor(
                                              team,
                                            ) || "#000000",
                                        },
                                      },
                                      team.peopleWithAccommodation,
                                    ),
                                    React.createElement(
                                      "button",
                                      {
                                        onClick: () => openAssignModal(team),
                                        className:
                                          "p-2 rounded-full min-w-[36px] min-h-[36px] flex items-center justify-center",
                                        style: {
                                          color: teamTextColor,
                                          backgroundColor:
                                            "rgba(255,255,255,0.2)",
                                        },
                                      },
                                      React.createElement(
                                        "svg",
                                        {
                                          className: "w-3.5 h-3.5",
                                          fill: "none",
                                          stroke: "currentColor",
                                          viewBox: "0 0 24 24",
                                          strokeWidth: "2",
                                        },
                                        React.createElement("path", {
                                          strokeLinecap: "round",
                                          strokeLinejoin: "round",
                                          d: "M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z",
                                        }),
                                      ),
                                    ),
                                    React.createElement(
                                      "button",
                                      {
                                        onClick: () =>
                                          openRemoveConfirmation(team),
                                        className:
                                          "p-2 rounded-full min-w-[36px] min-h-[36px] flex items-center justify-center",
                                        style: {
                                          color: teamTextColor,
                                          backgroundColor:
                                            "rgba(255,255,255,0.2)",
                                        },
                                      },
                                      React.createElement(
                                        "svg",
                                        {
                                          className: "w-3.5 h-3.5",
                                          fill: "none",
                                          stroke: "currentColor",
                                          viewBox: "0 0 24 24",
                                          strokeWidth: "2",
                                        },
                                        React.createElement("path", {
                                          strokeLinecap: "round",
                                          strokeLinejoin: "round",
                                          d: "M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16",
                                        }),
                                      ),
                                    ),
                                  ),
                                );
                              }),
                          ),
                        ),
                    ),
                  );
                }),
          ),
    ),
    isRemoveModalOpen &&
      React.createElement(
        "div",
        {
          className:
            "fixed inset-0 bg-black bg-opacity-50 flex items-end sm:items-center justify-center z-[10000]",
          onClick: (e) => {
            if (e.target === e.currentTarget) setIsRemoveModalOpen(false);
          },
        },
        React.createElement(
          "div",
          {
            className:
              "bg-white rounded-t-2xl sm:rounded-xl shadow-2xl p-5 w-full sm:max-w-md mx-0 sm:mx-4 max-h-[90vh] overflow-y-auto",
          },
          React.createElement("div", {
            className:
              "w-12 h-1 bg-gray-300 rounded-full mx-auto mb-4 sm:hidden",
          }),
          React.createElement(
            "h3",
            {
              className: "text-lg font-bold text-gray-900 mb-2",
            },
            "Odstrániť priradenie",
          ),
          React.createElement(
            "p",
            {
              className: "text-sm text-gray-600 break-words",
            },
            [
              "Odstrániť priradenie tímu ",
              React.createElement(
                "span",
                {
                  key: "team-name",
                  className: "font-bold text-gray-800",
                },
                `${teamToRemove?.category}: ${teamToRemove?.teamName}`,
              ),
              " z ubytovne ",
              React.createElement(
                "span",
                {
                  key: "accommodation-name",
                  className: "font-bold text-gray-800",
                },
                teamToRemove?.assignedPlace,
              ),
              "?",
            ],
          ),
          React.createElement(
            "div",
            {
              className:
                "mt-3 p-3 bg-yellow-50 border border-yellow-200 rounded-lg",
            },
            React.createElement(
              "p",
              {
                className: "text-xs text-yellow-700",
              },
              React.createElement("strong", null, "Upozornenie: "),
              "tím sa odstráni z tejto ubytovne, ale zostane v systéme.",
            ),
          ),
          React.createElement(
            "div",
            {
              className: "flex flex-col-reverse sm:flex-row gap-2 mt-5",
            },
            React.createElement(
              "button",
              {
                onClick: () => {
                  setIsRemoveModalOpen(false);
                  setTeamToRemove(null);
                },
                disabled: isLoading,
                className:
                  "w-full sm:w-auto px-5 py-3 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 transition disabled:opacity-50 text-sm font-medium",
              },
              "Zrušiť",
            ),
            React.createElement(
              "button",
              {
                onClick: removeTeamAssignment,
                disabled: isLoading,
                className: `w-full sm:w-auto px-5 py-3 text-white rounded-lg transition text-sm font-medium ${!isLoading ? "bg-red-600 hover:bg-red-700" : "bg-red-400 cursor-not-allowed"}`,
              },
              isLoading ? "Odstraňujem..." : "Áno, odstrániť",
            ),
          ),
        ),
      ),
    isAssignModalOpen &&
      React.createElement(
        "div",
        {
          className:
            "fixed inset-0 bg-black bg-opacity-50 flex items-end sm:items-center justify-center z-[10000]",
          onClick: (e) => {
            if (e.target === e.currentTarget) setIsAssignModalOpen(false);
          },
        },
        React.createElement(
          "div",
          {
            className:
              "bg-white rounded-t-2xl sm:rounded-xl shadow-2xl p-5 w-full sm:max-w-md mx-0 sm:mx-4 max-h-[90vh] overflow-y-auto flex flex-col",
          },
          React.createElement("div", {
            className:
              "w-12 h-1 bg-gray-300 rounded-full mx-auto mb-3 sm:hidden flex-shrink-0",
          }),
          React.createElement(
            "h3",
            {
              className: "text-base font-bold text-gray-900 mb-1 flex-shrink-0",
            },
            "Priradiť ubytovňu",
          ),
          React.createElement(
            "p",
            {
              className: "text-sm text-gray-600 mb-3 break-words flex-shrink-0",
            },
            `${selectedTeam?.category}: ${selectedTeam?.teamName}`,
          ),
          React.createElement(
            "div",
            {
              className: "mb-4 p-3 bg-gray-50 rounded-lg flex-shrink-0",
            },
            React.createElement(
              "p",
              {
                className: "text-xs text-gray-600",
              },
              `Typ: ${selectedTeam?.accommodation}`,
            ),
            React.createElement(
              "p",
              {
                className: "text-xs text-gray-600",
              },
              `Celkom osôb: ${selectedTeam?.totalPeople || 0} • s ubytovaním: ${selectedTeam?.peopleWithAccommodation || 0}`,
            ),
          ),
          React.createElement(
            "div",
            {
              className: "mb-4 flex-grow min-h-0",
            },
            React.createElement(
              "label",
              {
                className: "block text-xs font-medium text-gray-700 mb-2",
              },
              "Vyberte ubytovňu",
            ),
            isLoading
              ? React.createElement(
                  "div",
                  {
                    className: "flex justify-center py-6",
                  },
                  React.createElement("div", {
                    className:
                      "animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500",
                  }),
                )
              : availableAccommodations.length === 0
                ? React.createElement(
                    "div",
                    {
                      className:
                        "bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-center",
                    },
                    React.createElement(
                      "p",
                      {
                        className: "text-yellow-700 text-xs",
                      },
                      `Žiadne dostupné ubytovne pre typ "${selectedTeam?.accommodation}"`,
                    ),
                  )
                : React.createElement(
                    "div",
                    {
                      className: "space-y-2",
                    },
                    availableAccommodations.map((place) => {
                      const actualCapacity = getActualCapacity(place.id);
                      const canAccommodate =
                        place.capacity === null ||
                        (actualCapacity.remaining !== null &&
                          actualCapacity.remaining >=
                            (selectedTeam?.peopleWithAccommodation || 0));
                      return React.createElement(
                        "div",
                        {
                          key: place.id,
                          onClick: () =>
                            canAccommodate &&
                            setSelectedAccommodationId(place.id),
                          className: `p-3 rounded-lg border-2 transition-all ${selectedAccommodationId === place.id ? "border-blue-500 bg-blue-50" : "border-gray-200"} ${!canAccommodate ? "opacity-60 cursor-not-allowed" : "cursor-pointer active:bg-gray-50"}`,
                        },
                        React.createElement(
                          "div",
                          {
                            className: "flex items-start gap-2",
                          },
                          React.createElement(
                            "div",
                            {
                              className: `w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5 flex-shrink-0 ${selectedAccommodationId === place.id ? "border-blue-500 bg-blue-500" : "border-gray-400"}`,
                            },
                            selectedAccommodationId === place.id &&
                              React.createElement(
                                "svg",
                                {
                                  className: "w-3 h-3 text-white",
                                  fill: "none",
                                  stroke: "currentColor",
                                  viewBox: "0 0 24 24",
                                  strokeWidth: "3",
                                },
                                React.createElement("path", {
                                  strokeLinecap: "round",
                                  strokeLinejoin: "round",
                                  d: "M5 13l4 4L19 7",
                                }),
                              ),
                          ),
                          React.createElement(
                            "div",
                            {
                              className: "flex-grow min-w-0",
                            },
                            React.createElement(
                              "div",
                              {
                                className:
                                  "font-medium text-sm text-gray-900 break-words",
                              },
                              place.name,
                            ),
                            React.createElement(
                              "div",
                              {
                                className:
                                  "text-xs text-gray-600 mt-0.5 break-words",
                              },
                              `Typ: ${place.accommodationType || "neurčený"}`,
                            ),
                            place.capacity !== null &&
                              React.createElement(
                                "div",
                                {
                                  className: `text-xs font-medium mt-1 ${actualCapacity.remaining < 0 ? "text-red-600" : actualCapacity.remaining < (selectedTeam?.peopleWithAccommodation || 0) ? "text-orange-600" : "text-green-600"}`,
                                },
                                `${actualCapacity.used}/${place.capacity} osôb`,
                                actualCapacity.remaining !== null &&
                                  React.createElement(
                                    "span",
                                    {
                                      className: "ml-1",
                                    },
                                    actualCapacity.remaining >= 0
                                      ? `(zostáva ${actualCapacity.remaining})`
                                      : `(prekročená o ${Math.abs(actualCapacity.remaining)})`,
                                  ),
                              ),
                            !canAccommodate &&
                              React.createElement(
                                "div",
                                {
                                  className:
                                    "text-xs text-red-600 mt-1 font-medium",
                                },
                                `Nedostatočná kapacita (${selectedTeam?.peopleWithAccommodation || 0} osôb)`,
                              ),
                          ),
                        ),
                      );
                    }),
                  ),
          ),
          React.createElement(
            "div",
            {
              className:
                "flex flex-col-reverse sm:flex-row gap-2 mt-2 flex-shrink-0",
            },
            React.createElement(
              "button",
              {
                onClick: () => setIsAssignModalOpen(false),
                disabled: isLoading,
                className:
                  "w-full sm:w-auto px-5 py-3 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 transition disabled:opacity-50 text-sm font-medium",
              },
              "Zrušiť",
            ),
            React.createElement(
              "button",
              {
                onClick: saveAccommodationAssignment,
                disabled: !selectedAccommodationId || isLoading,
                className: `w-full sm:w-auto px-5 py-3 rounded-lg transition border-2 text-sm font-medium ${selectedAccommodationId && !isLoading ? "bg-green-600 hover:bg-green-700 text-white border-green-600" : "bg-white text-green-600 border-green-600 cursor-not-allowed"}`,
              },
              isLoading
                ? "Ukladám..."
                : selectedTeam?.assignedPlace
                  ? "Zmeniť"
                  : "Priradiť",
            ),
          ),
        ),
      ),
  );
};
const handleDataUpdateAndRender = (event) => {
  const userProfileData = event.detail;
  const rootElement = document.getElementById("root");
  if (userProfileData) {
    if (
      rootElement &&
      typeof ReactDOM !== "undefined" &&
      typeof React !== "undefined"
    ) {
      const root = ReactDOM.createRoot(rootElement);
      root.render(
        React.createElement(TeamsAccommApp, {
          userProfileData,
        }),
      );
    }
  } else {
    if (
      rootElement &&
      typeof ReactDOM !== "undefined" &&
      typeof React !== "undefined"
    ) {
      const root = ReactDOM.createRoot(rootElement);
      root.render(
        React.createElement(
          "div",
          {
            className: "flex justify-center items-center h-full pt-16",
          },
          React.createElement("div", {
            className:
              "animate-spin rounded-full h-32 w-32 border-b-4 border-blue-500",
          }),
        ),
      );
    }
  }
};
window.addEventListener("globalDataUpdated", handleDataUpdateAndRender);
if (window.globalUserProfileData) {
  handleDataUpdateAndRender({
    detail: window.globalUserProfileData,
  });
} else {
  const rootElement = document.getElementById("root");
  if (
    rootElement &&
    typeof ReactDOM !== "undefined" &&
    typeof React !== "undefined"
  ) {
    const root = ReactDOM.createRoot(rootElement);
    root.render(
      React.createElement(
        "div",
        {
          className: "flex justify-center items-center h-full pt-16",
        },
        React.createElement("div", {
          className:
            "animate-spin rounded-full h-32 w-32 border-b-4 border-blue-500",
        }),
      ),
    );
  }
}
