import React from "https://esm.sh/react@18.2.0";
import ReactDOM from "https://esm.sh/react-dom@18.2.0";
import {
  doc,
  getDoc,
  onSnapshot,
  updateDoc,
  collection,
  Timestamp,
  query,
  getDocs,
  setDoc,
  addDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
const { useState, useEffect, useRef } = React;
const SUPERSTRUCTURE_TEAMS_DOC_PATH = "settings/superstructureGroups";
const getCategoryDrawColor = (categoryId) => {
  if (!window.categoryDrawColors || !categoryId) return "#3B82F6";
  const color = window.categoryDrawColors[categoryId];
  if (color && color !== "#3B82F6") return color;
  return "#3B82F6";
};
const listeners = new Set();
const NotificationPortal = () => {
  const [notification, setNotification] = React.useState(null);
  useEffect(() => {
    let timer;
    const unsubscribe = subscribe((notif) => {
      setNotification(notif);
      clearTimeout(timer);
      timer = setTimeout(() => setNotification(null), 5000);
    });
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, []);
  if (!notification) return null;
  const typeClasses = {
    success: "bg-green-600",
    error: "bg-red-600",
    info: "bg-blue-600",
    default: "bg-gray-700",
  }[notification.type || "default"];
  return ReactDOM.createPortal(
    React.createElement(
      "div",
      {
        key: notification.id,
        className: `fixed top-4 left-1/2 -translate-x-1/2 px-6 py-3 rounded-lg shadow-2xl text-white text-center z-[9999] transition-all duration-400 ease-in-out opacity-100 scale-100 translate-y-0 ${typeClasses}`,
      },
      notification.message,
    ),
    document.body,
  );
};
export const notify = (message, type = "info") => {
  const id = Date.now() + Math.random();
  listeners.forEach((cb) =>
    cb({
      id,
      message,
      type,
    }),
  );
};
export const subscribe = (cb) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const AddTeamsGroupApp = (props) => {
  const teamsWithoutGroupRef = React.useRef(null);
  const [allTeams, setAllTeams] = useState([]);
  const [userTeamsData, setUserTeamsData] = useState([]);
  const [superstructureTeams, setSuperstructureTeams] = useState({});
  const [allGroupsByCategoryId, setAllGroupsByCategoryId] = useState({});
  const [categoryIdToNameMap, setCategoryIdToNameMap] = useState({});
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [categoryGroupTypeFilter, setCategoryGroupTypeFilter] = useState("all");
  const [selectedTeamName, setSelectedTeamName] = useState("");
  const selectableTeamNames = allTeams
    .filter((t) => t.teamName && !(t.category && t.teamName.includes(t.category)))
    .map((t) => t.teamName);
  const normalizeTeamName = (name) => {
    const match = name.match(/^(.*\S)\s+.$/);
    return match ? match[1] : name;
  };
  const teamSelectOptions = [
    ...new Set(selectableTeamNames.map((name) => normalizeTeamName(name))),
  ].sort((a, b) => a.localeCompare(b));
  const [selectedGroupName, setSelectedGroupName] = useState("");
  const [uiNotification, setUiNotification] = useState(null);
  const [teamToEdit, setTeamToEdit] = useState(null);
  const [isInitialHashReadComplete, setIsInitialHashReadComplete] =
    useState(false);
  const getCurrentUserEmail = async () => {
    if (window.globalUserProfileData?.id) {
      const privateSnap = await getDoc(
        doc(window.db, "usersprivate", window.globalUserProfileData.id),
      );
      if (privateSnap.exists()) {
        return privateSnap.data().email || null;
      }
    }
    return window.globalUserProfileData?.email || null;
  };
  const [showCategoryPrefix, setShowCategoryPrefix] = useState(true);
  const [selectedGroupType, setSelectedGroupType] = useState("");
  const [hasNotifiedMapping, setHasNotifiedMapping] = useState(false);
  const prevAllTeamsLengthRef = useRef(0);
  const [isSwapping, setIsSwapping] = useState(false);
  const [matchesData, setMatchesData] = useState([]);
  const [accommodations, setAccommodations] = useState([]);
  const [teamAccommodations, setTeamAccommodations] = useState(new Map());
  const handleSwapTeams = async (
    teamToSwap,
    targetGroupName,
    targetTeamName,
  ) => {
    if (!window.db || !teamToSwap || !targetTeamName) return;
    setIsSwapping(true);
    try {
      const categoryName = teamToSwap.category;
      const sourceGroupName = teamToSwap.groupName;
      const targetTeam = allTeams.find(
        (t) =>
          t.category === categoryName &&
          t.groupName === targetGroupName &&
          t.teamName === targetTeamName,
      );
      if (!targetTeam) {
        notify("Cieľový tím sa nenašiel.", "error");
        return;
      }
      const isSameGroup = sourceGroupName === targetGroupName;
      if (isSameGroup) {
        if (
          teamToSwap.isSuperstructureTeam &&
          targetTeam.isSuperstructureTeam
        ) {
          const superstructureDocRef = doc(
            window.db,
            ...SUPERSTRUCTURE_TEAMS_DOC_PATH.split("/"),
          );
          const docSnap = await getDoc(superstructureDocRef);
          const data = docSnap.exists() ? docSnap.data() : {};
          let teams = [...(data[categoryName] || [])];
          const sourceIndex = teams.findIndex((t) => t.id === teamToSwap.id);
          const targetIndex = teams.findIndex((t) => t.id === targetTeam.id);
          if (sourceIndex === -1 || targetIndex === -1) {
            notify("Jeden z tímov sa nenašiel.", "error");
            return;
          }
          const sourceOrder = teams[sourceIndex].order;
          const targetOrder = teams[targetIndex].order;
          const newSourceTeam = {
            ...teams[sourceIndex],
            order: teams[targetIndex].order,
          };
          const newTargetTeam = {
            ...teams[targetIndex],
            order: teams[sourceIndex].order,
          };
          const newTeams = [...teams];
          newTeams[sourceIndex] = newSourceTeam;
          newTeams[targetIndex] = newTargetTeam;
          await updateDoc(superstructureDocRef, {
            [categoryName]: newTeams,
          });
          const swapMessage = `Výmena poradia tímov v kategórii ${categoryName} v skupine ${sourceGroupName}: '${sourceOrder}. ${teamToSwap.teamName}' ↔ '${targetOrder}. ${targetTeam.teamName}'`;
          await createTeamAssignmentNotification("swap_teams_same_group", {
            id: teamToSwap.id,
            teamName: teamToSwap.teamName,
            category: categoryName,
            groupName: sourceGroupName,
            oldOrder: sourceOrder,
            newOrder: targetOrder,
            targetTeamName: targetTeam.teamName,
            targetOldOrder: targetOrder,
            targetNewOrder: sourceOrder,
            message: swapMessage,
          });
          notify(
            `Výmena poradia tímov v kategórii ${categoryName} v rovnakej skupine ${sourceGroupName}: '${sourceOrder}. ${teamToSwap.teamName}' ↔ '${targetOrder}. ${targetTeam.teamName}'`,
            "success",
          );
        } else if (
          !teamToSwap.isSuperstructureTeam &&
          !targetTeam.isSuperstructureTeam
        ) {
          if (teamToSwap.uid === targetTeam.uid) {
            const userRef = doc(window.db, "users", teamToSwap.uid);
            const userSnap = await getDoc(userRef);
            const userData = userSnap.data();
            let teams = [...(userData.teams?.[categoryName] || [])];
            const sourceIndex = teams.findIndex((t) => t.id === teamToSwap.id);
            const targetIndex = teams.findIndex((t) => t.id === targetTeam.id);
            if (sourceIndex === -1 || targetIndex === -1) {
              notify("Jeden z tímov sa nenašiel.", "error");
              return;
            }
            const sourceOrder = teams[sourceIndex].order;
            const targetOrder = teams[targetIndex].order;
            const newSourceTeam = {
              ...teams[sourceIndex],
              order: teams[targetIndex].order,
            };
            const newTargetTeam = {
              ...teams[targetIndex],
              order: teams[sourceIndex].order,
            };
            const newTeams = [...teams];
            newTeams[sourceIndex] = newSourceTeam;
            newTeams[targetIndex] = newTargetTeam;
            await updateDoc(userRef, {
              [`teams.${categoryName}`]: newTeams,
            });
            const swapMessage = `Výmena poradia tímov v kategórii ${categoryName} v skupine ${sourceGroupName}: '${sourceOrder}. ${teamToSwap.teamName}' ↔ '${targetOrder}. ${targetTeam.teamName}'`;
            await createTeamAssignmentNotification(
              "swap_teams_same_group_user",
              {
                id: teamToSwap.id,
                teamName: teamToSwap.teamName,
                category: categoryName,
                groupName: sourceGroupName,
                oldOrder: sourceOrder,
                newOrder: targetOrder,
                targetTeamName: targetTeam.teamName,
                targetOldOrder: targetOrder,
                targetNewOrder: sourceOrder,
                uid: teamToSwap.uid,
                message: swapMessage,
              },
            );
            notify(
              `Poradia boli vymenené v skupine ${sourceGroupName}: ${teamToSwap.teamName} (${sourceOrder} → ${targetOrder}), ${targetTeam.teamName} (${targetOrder} → ${sourceOrder})`,
              "success",
            );
          } else {
            const sourceUserRef = doc(window.db, "users", teamToSwap.uid);
            const targetUserRef = doc(window.db, "users", targetTeam.uid);
            const [sourceUserSnap, targetUserSnap] = await Promise.all([
              getDoc(sourceUserRef),
              getDoc(targetUserRef),
            ]);
            if (!sourceUserSnap.exists() || !targetUserSnap.exists()) {
              notify("Jeden z používateľov už neexistuje.", "error");
              return;
            }
            let sourceUserData = sourceUserSnap.data();
            let targetUserData = targetUserSnap.data();
            let sourceTeams = [...(sourceUserData.teams?.[categoryName] || [])];
            let targetTeams = [...(targetUserData.teams?.[categoryName] || [])];
            const sourceIndex = sourceTeams.findIndex(
              (t) => t.id === teamToSwap.id,
            );
            const targetIndex = targetTeams.findIndex(
              (t) => t.id === targetTeam.id,
            );
            if (sourceIndex === -1 || targetIndex === -1) {
              notify("Jeden z tímov sa nenašiel.", "error");
              return;
            }
            const sourceOrder = sourceTeams[sourceIndex].order;
            const targetOrder = targetTeams[targetIndex].order;
            const newSourceTeam = {
              ...sourceTeams[sourceIndex],
              order: targetOrder,
            };
            const newTargetTeam = {
              ...targetTeams[targetIndex],
              order: sourceOrder,
            };
            const newSourceTeams = [...sourceTeams];
            const newTargetTeams = [...targetTeams];
            newSourceTeams[sourceIndex] = newSourceTeam;
            newTargetTeams[targetIndex] = newTargetTeam;
            await Promise.all([
              updateDoc(sourceUserRef, {
                [`teams.${categoryName}`]: newSourceTeams,
              }),
              updateDoc(targetUserRef, {
                [`teams.${categoryName}`]: newTargetTeams,
              }),
            ]);
            const swapMessage = `Výmena poradia tímov v kategórii ${categoryName} v skupine ${sourceGroupName}: '${sourceOrder}. ${teamToSwap.teamName}' ↔ '${targetOrder}. ${targetTeam.teamName}'`;
            await createTeamAssignmentNotification(
              "swap_teams_same_group_cross_user",
              {
                id: teamToSwap.id,
                teamName: teamToSwap.teamName,
                category: categoryName,
                groupName: sourceGroupName,
                oldOrder: sourceOrder,
                newOrder: targetOrder,
                targetTeamName: targetTeam.teamName,
                targetOldOrder: targetOrder,
                targetNewOrder: sourceOrder,
                sourceUid: teamToSwap.uid,
                targetUid: targetTeam.uid,
                message: swapMessage,
              },
            );
            notify(
              `Poradia boli vymenené v skupine ${sourceGroupName} medzi tímami rôznych používateľov: ${teamToSwap.teamName} (${sourceOrder} → ${targetOrder}), ${targetTeam.teamName} (${targetOrder} → ${sourceOrder})`,
              "success",
            );
          }
        }
      } else {
        if (
          teamToSwap.isSuperstructureTeam &&
          targetTeam.isSuperstructureTeam
        ) {
          const superstructureDocRef = doc(
            window.db,
            ...SUPERSTRUCTURE_TEAMS_DOC_PATH.split("/"),
          );
          const docSnap = await getDoc(superstructureDocRef);
          const data = docSnap.exists() ? docSnap.data() : {};
          let teams = [...(data[categoryName] || [])];
          const sourceIndex = teams.findIndex((t) => t.id === teamToSwap.id);
          const targetIndex = teams.findIndex((t) => t.id === targetTeam.id);
          if (sourceIndex === -1 || targetIndex === -1) {
            notify("Jeden z tímov sa nenašiel.", "error");
            return;
          }
          const sourceOrder = teams[sourceIndex].order;
          const targetOrder = teams[targetIndex].order;
          const sourceGroup = teams[sourceIndex].groupName;
          const targetGroup = teams[targetIndex].groupName;
          const newSourceTeam = {
            ...teams[sourceIndex],
            groupName: targetGroup,
            order: targetOrder,
          };
          const newTargetTeam = {
            ...teams[targetIndex],
            groupName: sourceGroup,
            order: sourceOrder,
          };
          const newTeams = [...teams];
          newTeams[sourceIndex] = newSourceTeam;
          newTeams[targetIndex] = newTargetTeam;
          await updateDoc(superstructureDocRef, {
            [categoryName]: newTeams,
          });
          const swapMessage = `Výmena tímov v kategórii ${categoryName}: '${sourceGroup} ${sourceOrder}. ${teamToSwap.teamName}' ↔ '${targetGroup} ${targetOrder}. ${targetTeam.teamName}'`;
          await createTeamAssignmentNotification("swap_teams", {
            id: teamToSwap.id,
            teamName: teamToSwap.teamName,
            category: categoryName,
            groupName: targetGroup,
            order: targetOrder,
            oldGroup: sourceGroup,
            oldOrder: sourceOrder,
            message: swapMessage,
          });
          notify(
            `Tímy boli vymenené v kategórii ${categoryName}: ${sourceGroup} ${sourceOrder}. ${teamToSwap.teamName}' ↔ '${targetGroup} ${targetOrder}. ${targetTeam.teamName}`,
            "success",
          );
        } else if (
          !teamToSwap.isSuperstructureTeam &&
          !targetTeam.isSuperstructureTeam &&
          teamToSwap.uid === targetTeam.uid
        ) {
          const userRef = doc(window.db, "users", teamToSwap.uid);
          const userSnap = await getDoc(userRef);
          const userData = userSnap.data();
          let teams = [...(userData.teams?.[categoryName] || [])];
          const sourceIndex = teams.findIndex((t) => t.id === teamToSwap.id);
          const targetIndex = teams.findIndex((t) => t.id === targetTeam.id);
          if (sourceIndex === -1 || targetIndex === -1) {
            notify("Jeden z tímov sa nenašiel.", "error");
            return;
          }
          const sourceOrder = teams[sourceIndex].order;
          const targetOrder = teams[targetIndex].order;
          const sourceGroup = teams[sourceIndex].groupName;
          const targetGroup = teams[targetIndex].groupName;
          const newSourceTeam = {
            ...teams[sourceIndex],
            groupName: targetGroup,
            order: targetOrder,
          };
          const newTargetTeam = {
            ...teams[targetIndex],
            groupName: sourceGroup,
            order: sourceOrder,
          };
          const newTeams = [...teams];
          newTeams[sourceIndex] = newSourceTeam;
          newTeams[targetIndex] = newTargetTeam;
          await updateDoc(userRef, {
            [`teams.${categoryName}`]: newTeams,
          });
          const swapMessage = `Výmena tímov v kategórii ${categoryName}: '${sourceGroup} ${sourceOrder}. ${teamToSwap.teamName}' ↔ '${targetGroup} ${targetOrder}. ${targetTeam.teamName}'`;
          await createTeamAssignmentNotification("swap_teams", {
            id: teamToSwap.id,
            teamName: teamToSwap.teamName,
            category: categoryName,
            groupName: targetGroup,
            order: targetOrder,
            oldGroup: sourceGroup,
            oldOrder: sourceOrder,
            message: swapMessage,
          });
          notify(
            `Tímy boli vymenené v kategórii ${categoryName}: ${sourceGroup} ${sourceOrder}. ${teamToSwap.teamName}' ↔ '${targetGroup} ${targetOrder}. ${targetTeam.teamName}`,
            "success",
          );
        } else if (
          !teamToSwap.isSuperstructureTeam &&
          !targetTeam.isSuperstructureTeam &&
          teamToSwap.uid !== targetTeam.uid
        ) {
          const sourceUserRef = doc(window.db, "users", teamToSwap.uid);
          const targetUserRef = doc(window.db, "users", targetTeam.uid);
          const [sourceUserSnap, targetUserSnap] = await Promise.all([
            getDoc(sourceUserRef),
            getDoc(targetUserRef),
          ]);
          if (!sourceUserSnap.exists() || !targetUserSnap.exists()) {
            notify("Jeden z používateľov už neexistuje.", "error");
            return;
          }
          let sourceUserData = sourceUserSnap.data();
          let targetUserData = targetUserSnap.data();
          let sourceTeams = [...(sourceUserData.teams?.[categoryName] || [])];
          let targetTeams = [...(targetUserData.teams?.[categoryName] || [])];
          const sourceIndex = sourceTeams.findIndex(
            (t) => t.id === teamToSwap.id,
          );
          const targetIndex = targetTeams.findIndex(
            (t) => t.id === targetTeam.id,
          );
          if (sourceIndex === -1 || targetIndex === -1) {
            notify("Jeden z tímov sa nenašiel.", "error");
            return;
          }
          const sourceOrder = sourceTeams[sourceIndex].order;
          const targetOrder = targetTeams[targetIndex].order;
          const sourceGroup = sourceTeams[sourceIndex].groupName;
          const targetGroup = targetTeams[targetIndex].groupName;
          const newSourceTeam = {
            ...sourceTeams[sourceIndex],
            groupName: targetGroup,
            order: targetOrder,
          };
          const newTargetTeam = {
            ...targetTeams[targetIndex],
            groupName: sourceGroup,
            order: sourceOrder,
          };
          const newSourceTeams = [...sourceTeams];
          const newTargetTeams = [...targetTeams];
          newSourceTeams[sourceIndex] = newSourceTeam;
          newTargetTeams[targetIndex] = newTargetTeam;
          await Promise.all([
            updateDoc(sourceUserRef, {
              [`teams.${categoryName}`]: newSourceTeams,
            }),
            updateDoc(targetUserRef, {
              [`teams.${categoryName}`]: newTargetTeams,
            }),
          ]);
          const swapMessage = `Výmena tímov v kategórii ${categoryName}: '${sourceGroup} ${sourceOrder}. ${teamToSwap.teamName}' ↔ '${targetGroup} ${targetOrder}. ${targetTeam.teamName}'`;
          await createTeamAssignmentNotification("swap_teams", {
            id: teamToSwap.id,
            teamName: teamToSwap.teamName,
            category: categoryName,
            groupName: targetGroup,
            order: targetOrder,
            oldGroup: sourceGroup,
            oldOrder: sourceOrder,
            message: swapMessage,
          });
          notify(
            `Tímy boli vymenené v kategórii ${categoryName}: ${sourceGroup} ${sourceOrder}. ${teamToSwap.teamName}' ↔ '${targetGroup} ${targetOrder}. ${targetTeam.teamName}`,
            "success",
          );
        } else {
          notify(
            "Nie je možné vymeniť tím medzi superstructure a používateľským tímom.",
            "error",
          );
          return;
        }
      }
      setTimeout(() => {
        setAllTeams((prev) => [...prev]);
        if (
          window.matchTracker &&
          typeof window.matchTracker.refreshTeamNameMappings === "function"
        ) {
          window.matchTracker.refreshTeamNameMappings();
        }
      }, 100);
    } catch (err) {
      notify("Nepodarilo sa vymeniť tímy: " + err.message, "error");
    } finally {
      setIsSwapping(false);
    }
  };
  const teamExistsInBasicGroup = (teamName, categoryName, currentGroupName) => {
    if (!teamName || !categoryName || !currentGroupName) return false;
    let teamNameWithoutCategory = teamName;
    if (categoryName && teamName.startsWith(categoryName + " ")) {
      teamNameWithoutCategory = teamName
        .substring(categoryName.length + 1)
        .trim();
    } else {
      teamNameWithoutCategory = teamName;
    }
    const match = teamNameWithoutCategory.match(
      /(\d+)([A-ZÁÄČĎÉÍĽĹŇÓÔŘŔŠŤÚŮÝŽ])$/,
    );
    if (!match) {
      return false;
    }
    const teamNumber = match[1];
    const teamLetter = match[2];
    const categoryId = Object.keys(categoryIdToNameMap).find(
      (id) => categoryIdToNameMap[id] === categoryName,
    );
    if (!categoryId) {
      return false;
    }
    const groupsInCategory = allGroupsByCategoryId[categoryId] || [];
    const targetGroup = groupsInCategory.find(
      (g) => g.name.slice(-1) === teamLetter,
    );
    if (!targetGroup) {
      return false;
    }
    const teamsInTargetGroup = allTeams.filter(
      (t) => t.category === categoryName && t.groupName === targetGroup.name,
    );
    const teamExists = teamsInTargetGroup.some(
      (t) => t.order === parseInt(teamNumber, 10),
    );
    if (teamExists) {
      return true;
    } else {
      return false;
    }
  };
  const handleDeleteGap = async (categoryName, groupName, gapPosition) => {
    if (!window.db || !categoryName || !groupName || gapPosition == null)
      return;
    const trimmedGroup = (groupName || "").trim();
    try {
      const categoryId = Object.keys(categoryIdToNameMap).find(
        (id) => categoryIdToNameMap[id] === categoryName,
      );
      const groupInfo =
        categoryId && allGroupsByCategoryId[categoryId]
          ? allGroupsByCategoryId[categoryId].find(
              (g) => g.name.trim() === trimmedGroup,
            )
          : null;
      const isSuperstructureGroup = groupInfo?.type === "nadstavbová skupina";
      let affectedCount = 0;
      if (isSuperstructureGroup) {
        const docRef = doc(
          window.db,
          ...SUPERSTRUCTURE_TEAMS_DOC_PATH.split("/"),
        );
        const snap = await getDoc(docRef);
        if (!snap.exists()) {
          notify("Nenašli sa nadstavbové skupiny v databáze.", "error");
          return;
        }
        const data = snap.data() || {};
        let teams = [...(data[categoryName] || [])];
        const inGroup = teams.filter(
          (t) => t.groupName && t.groupName.trim() === trimmedGroup,
        );
        if (inGroup.length === 0) {
          notify(
            `V nadstavbovej skupine „${trimmedGroup}“ neboli nájdené žiadne tímy.`,
            "info",
          );
          return;
        }
        const teamsToShift = inGroup
          .filter((t) => typeof t.order === "number" && t.order > gapPosition)
          .sort((a, b) => (a.order || 0) - (b.order || 0));
        affectedCount = teamsToShift.length;
        for (const team of teamsToShift) {
          const newOrder = (team.order || 0) - 1;
          const updatedTeam = {
            ...team,
            order: newOrder,
          };
          const teamIndex = teams.findIndex(
            (t) =>
              t.teamName === team.teamName &&
              (t.id && team.id ? t.id === team.id : true),
          );
          if (teamIndex !== -1) {
            teams[teamIndex] = updatedTeam;
          }
          await createTeamAssignmentNotification("change_order_global", {
            id: team.id,
            teamName: team.teamName,
            category: categoryName,
            groupName: trimmedGroup,
            oldOrder: team.order,
            newOrder: newOrder,
          });
        }
        try {
          await updateDoc(docRef, {
            [categoryName]: teams,
          });
        } catch (err) {}
      } else {
        const usersSnap = await getDocs(collection(window.db, "users"));
        for (const userDoc of usersSnap.docs) {
          const userData = userDoc.data();
          let teamsInCategory = userData.teams?.[categoryName] || [];
          if (teamsInCategory.length === 0) continue;
          const inGroup = teamsInCategory.filter(
            (t) => t.groupName && t.groupName.trim() === trimmedGroup,
          );
          if (inGroup.length === 0) continue;
          const teamsToShift = inGroup
            .filter((t) => typeof t.order === "number" && t.order > gapPosition)
            .sort((a, b) => (a.order || 0) - (b.order || 0));
          if (teamsToShift.length === 0) continue;
          affectedCount += teamsToShift.length;
          for (const team of teamsToShift) {
            const newOrder = (team.order || 0) - 1;
            const teamIndex = teamsInCategory.findIndex(
              (t) =>
                t.teamName === team.teamName &&
                (t.order ?? null) === (team.order ?? null),
            );
            if (teamIndex !== -1) {
              teamsInCategory[teamIndex] = {
                ...teamsInCategory[teamIndex],
                order: newOrder,
              };
              await createTeamAssignmentNotification("change_order_user", {
                id: team.id,
                teamName: team.teamName,
                category: categoryName,
                groupName: trimmedGroup,
                oldOrder: team.order,
                newOrder: newOrder,
              });
            }
          }
          try {
            const userRef = doc(window.db, "users", userDoc.id);
            await updateDoc(userRef, {
              [`teams.${categoryName}`]: teamsInCategory,
            });
          } catch (err) {}
        }
      }
      if (affectedCount > 0) {
        notify(
          `Voľné miesto na pozícii ${gapPosition} v skupine „${trimmedGroup}“ (${categoryName}) bolo odstránené. Posunulo sa ${affectedCount} tímov (ako pri manuálnej editácii).`,
          "success",
        );
      } else {
        notify(
          `V skupine „${trimmedGroup}“ (${categoryName}) neboli nájdené tímy na posunutie.`,
          "info",
        );
      }
    } catch (err) {
      notify("Nepodarilo sa odstrániť voľné miesto v poradí.", "error");
    }
  };
  const createTeamAssignmentNotification = async (action, team) => {
    if (!window.db) return;
    let message = "";
    let category = team.category || "?";
    let group = team.groupName || "bez skupiny";
    let teamName = team.teamName || "Neznámy tím";
    if (team.message) {
      message = team.message;
    } else {
      let orderText =
        team.order != null && group !== "bez skupiny"
          ? ` (poradie: ${team.order})`
          : "";
      switch (action) {
        case "assign_global":
          message = `Pre tím ${teamName} zmena: Skupina z 'bez skupiny' na '${group} (poradie: ${team.newOrder})'`;
          break;
        case "change_group_global":
          message = `Pre tím ${teamName} zmena: Skupina z '${team.oldGroup || "bez skupiny"} (poradie: ${team.oldOrder || "-"})' na '${group} (poradie: ${team.newOrder || "?"})'`;
          break;
        case "assign_user":
          message = `Pre tím ${teamName} zmena: Skupina z 'bez skupiny' na '${group} (poradie: ${team.newOrder})'`;
          break;
        case "change_group_user":
          message = `Pre tím ${teamName} zmena: Skupina z '${team.oldGroup || "bez skupiny"} (poradie: ${team.oldOrder || "-"})' na '${group} (poradie: ${team.newOrder || "?"})'`;
          break;
        case "add_new_global":
          message = `V kategórii ${category} vytvorený nový tím '${teamName}' a priradený do skupiny '${group} ${team.order ? ` s poradím: ${team.order}` : ""}'`;
          break;
        case "unassign_global":
          message = `Z kategórie ${category} a skupiny '${team.oldGroup || group} (poradie: ${team.order})' bol odstránený tím '${teamName}'`;
          break;
        case "unassign_user":
          message = `Z kategórie ${category} a skupiny '${team.oldGroup || group} (poradie: ${team.oldOrder})' bol odstránený tím '${teamName}'`;
          break;
        case "change_order_global":
          message = `Pre tím ${teamName} zmena: Poradie z '${team.oldOrder || "?"}' na '${team.newOrder || "?"}'`;
          break;
        case "change_order_user":
          message = `Pre tím ${teamName} zmena: Poradie z '${team.oldOrder || "?"}' na '${team.newOrder || "?"}'`;
          break;
        case "change_team_name":
          message = `Pre tím ${teamName} zmena: Názov tímu z '${team.oldTeamName}' na '${teamName}'`;
          break;
        default:
          message = `zmena tímu ${teamName} (${action})`;
      }
    }
    try {
      const currentUserEmail = await getCurrentUserEmail();
      const notificationsRef = collection(window.db, "notifications");
      await addDoc(notificationsRef, {
        userEmail: currentUserEmail || "",
        performedBy: currentUserEmail || null,
        changes: [message],
        timestamp: serverTimestamp(),
        relatedTeamId: team.id ?? null,
        relatedCategory: category,
        relatedGroup: group || null,
        actionType: action,
        oldGroup: team.oldGroup || null,
        newGroup: team.groupName || null,
        oldOrder: team.oldOrder || null,
        newOrder: team.newOrder || team.order || null,
      });
    } catch (err) {}
  };
  useEffect(() => {
    if (allTeams.length > 0) {
      setTimeout(() => {
        setAllTeams((prevTeams) => [...prevTeams]);
        if (
          window.matchTracker &&
          typeof window.matchTracker.refreshTeamNameMappings === "function"
        ) {
          window.matchTracker.refreshTeamNameMappings();
        }
      }, 50);
    }
  }, [
    selectedCategoryId,
    selectedGroupName,
    selectedGroupType,
    showCategoryPrefix,
  ]);
  useEffect(() => {
    const handleResize = () => {
      setAllTeams((prev) => [...prev]);
    };
    const handleZoomChange = () => {
      setAllTeams((prev) => [...prev]);
    };
    window.addEventListener("resize", handleResize);
    window.addEventListener("zoomchange", handleZoomChange);
    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("zoomchange", handleZoomChange);
    };
  }, []);
  useEffect(() => {
    let isMounted = true;
    let hasApplied = false;
    const forceRerender = () => {
      if (isMounted && !hasApplied) {
        setAllTeams((prevTeams) => [...prevTeams]);
        hasApplied = true;
      }
    };
    const checkAndApplyMapping = () => {
      if (
        window.matchTracker &&
        typeof window.matchTracker.getTeamNameByDisplayId === "function"
      ) {
        forceRerender();
        return true;
      }
      return false;
    };
    if (checkAndApplyMapping()) return;
    const handleTeamNameMappingReady = () => {
      forceRerender();
    };
    window.addEventListener("teamNameMappingReady", handleTeamNameMappingReady);
    const interval = setInterval(() => {
      if (
        window.matchTracker &&
        typeof window.matchTracker.getTeamNameByDisplayId === "function"
      ) {
        clearInterval(interval);
        forceRerender();
      }
    }, 2000);
    return () => {
      isMounted = false;
      window.removeEventListener(
        "teamNameMappingReady",
        handleTeamNameMappingReady,
      );
      clearInterval(interval);
    };
  }, []);
  useEffect(() => {
    let timer;
    const unsubscribe = subscribe((notification) => {
      setUiNotification(notification);
      clearTimeout(timer);
      timer = setTimeout(() => {
        setUiNotification(null);
      }, 5000);
    });
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, []);
  const handleDeleteTeam = async (teamToDelete) => {
    if (!window.db || !teamToDelete || !teamToDelete.isSuperstructureTeam) {
      notify("Možno odstrániť len nadstavbové tímy.", "error");
      return;
    }
    const superstructureDocRef = doc(
      window.db,
      ...SUPERSTRUCTURE_TEAMS_DOC_PATH.split("/"),
    );
    try {
      const docSnap = await getDoc(superstructureDocRef);
      const globalTeamsData = docSnap.exists() ? docSnap.data() : {};
      let teams = globalTeamsData[teamToDelete.category] || [];
      const teamIndex = teams.findIndex((t) => t.id === teamToDelete.id);
      if (teamIndex === -1) {
        notify("Odstraňovaný tím sa nenašiel.", "error");
        return;
      }
      const originalGroup = teamToDelete.groupName;
      const originalOrder = teamToDelete.order;
      teams.splice(teamIndex, 1);
      await setDoc(
        superstructureDocRef,
        {
          ...globalTeamsData,
          [teamToDelete.category]: teams,
        },
        {
          merge: true,
        },
      );
      await createTeamAssignmentNotification("unassign_global", {
        id: teamToDelete.id,
        teamName: teamToDelete.teamName,
        category: teamToDelete.category,
        groupName: teamToDelete.groupName,
        order: teamToDelete.order,
        oldOrder: originalOrder,
      });
      notify(
        `Tím '${teamToDelete.teamName}' bol odstránený zo skupiny. Ostatné tímy zostávajú s pôvodnými poradovými číslami.`,
        "success",
      );
    } catch (error) {
      notify("Nepodarilo sa odstrániť tím zo skupiny.", "error");
    }
  };
  const handleUnassignUserTeam = async (team) => {
    if (!window.db || !team?.uid) return;
    try {
      const userRef = doc(window.db, "users", team.uid);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        notify(`Používateľ '${team.uid}' už neexistuje.`, "error");
        return;
      }
      const userData = userSnap.data();
      const categoryName = team.category;
      const teamsInCategory = [...(userData.teams?.[categoryName] || [])];
      const teamIndex = teamsInCategory.findIndex(
        (t) => t.teamName === team.teamName,
      );
      if (teamIndex === -1) {
        notify("Tím sa nenašiel v profile používateľa.", "error");
        return;
      }
      const originalTeam = teamsInCategory[teamIndex];
      const oldGroup = originalTeam.groupName;
      const oldOrder = originalTeam.order;
      teamsInCategory[teamIndex] = {
        ...teamsInCategory[teamIndex],
        groupName: null,
        order: null,
      };
      await updateDoc(userRef, {
        [`teams.${categoryName}`]: teamsInCategory,
      });
      await createTeamAssignmentNotification("unassign_user", {
        id: team.id,
        teamName: team.teamName,
        category: team.category,
        groupName: oldGroup,
        oldGroup: oldGroup,
        oldOrder: oldOrder,
        order: oldOrder,
      });
      notify(
        `Tím '${team.teamName}' bol presunutý medzi tímy bez skupiny.`,
        "success",
      );
    } catch (err) {
      notify("Nepodarilo sa presunúť tím medzi tímy bez skupiny.", "error");
    }
  };
  const [isConfirming, setIsConfirming] = useState(false);
  const handleUpdateAnyTeam = async ({
    categoryId,
    groupName,
    teamName,
    order,
    originalTeam,
  }) => {
    if (!window.db || !originalTeam) return;
    const categoryName = categoryIdToNameMap[categoryId];
    if (!categoryName) return;
    const finalTeamName = originalTeam.isSuperstructureTeam
      ? teamName.trim()
      : teamName.trim();
    if (originalTeam.isSuperstructureTeam) {
      const superstructureDocRef = doc(
        window.db,
        ...SUPERSTRUCTURE_TEAMS_DOC_PATH.split("/"),
      );
      try {
        const docSnap = await getDoc(superstructureDocRef);
        if (!docSnap.exists()) return;
        const data = docSnap.data() || {};
        const oldCategory = originalTeam.category;
        let oldTeams = [...(data[oldCategory] || [])];
        const idx = oldTeams.findIndex((t) => t.id === originalTeam.id);
        if (idx === -1) {
          notify("Pôvodný tím sa nenašiel.", "error");
          return;
        }
        oldTeams.splice(idx, 1);
        const categoryChanged = oldCategory !== categoryName;
        const groupChanged = originalTeam.groupName !== (groupName || null);
        let targetTeams = categoryChanged
          ? [...(data[categoryName] || [])]
          : oldTeams;
        let newOrder = null;
        const newGroup = groupName || null;
        if (newGroup) {
          const inGroup = targetTeams.filter((t) => t.groupName === newGroup);
          const max = inGroup.reduce((m, t) => Math.max(m, t.order || 0), 0);
          newOrder =
            originalTeam.groupName === newGroup &&
            !categoryChanged &&
            !groupChanged
              ? (originalTeam.order ?? max + 1)
              : max + 1;
          if (order != null && !isNaN(order)) {
            newOrder = parseInt(order, 10);
          }
        }
        const updatedTeam = {
          id: originalTeam.id,
          teamName: teamName.trim(),
          groupName: newGroup,
          order: newOrder,
        };
        targetTeams.push(updatedTeam);
        const updatePayload = {
          [oldCategory]: oldTeams,
        };
        if (categoryChanged) updatePayload[categoryName] = targetTeams;
        else updatePayload[oldCategory] = targetTeams;
        await updateDoc(superstructureDocRef, updatePayload);
        let action;
        let notificationData = {
          id: originalTeam.id,
          teamName: teamName.trim(),
          category: categoryName,
          groupName: newGroup || null,
          oldGroup: originalTeam.groupName || null,
          oldOrder: originalTeam.order || null,
          newOrder: newOrder,
          oldTeamName: originalTeam.teamName || null,
        };
        if (groupChanged || categoryChanged) {
          action = originalTeam.groupName
            ? "change_group_global"
            : "assign_global";
          notificationData.message = `Pre tím ${teamName.trim()} zmena: Skupina z '${originalTeam.groupName || "bez skupiny"} (poradie: ${originalTeam.order || "-"})' na '${newGroup || "bez skupiny"}  (poradie: ${newOrder || "-"})'`;
        } else if (
          newOrder !== originalTeam.order &&
          newGroup === originalTeam.groupName
        ) {
          action = "change_order_global";
          notificationData.oldOrder = originalTeam.order;
          notificationData.newOrder = newOrder;
          notificationData.message = `Pre tím ${teamName.trim()} zmena: Poradie z '${originalTeam.order || "?"}' na '${newOrder || "?"}'`;
        } else if (
          teamName.trim() !==
          originalTeam.teamName.replace(
            new RegExp(`^${originalTeam.category} `),
            "",
          )
        ) {
          action = "change_team_name";
          notificationData.oldTeamName = originalTeam.teamName;
          notificationData.message = `Pre tím ${teamName.trim()} zmena: Názov tímu z '${originalTeam.teamName}' na '${teamName.trim()}'`;
        } else {
          action = "change_group_global";
          notificationData.message = `Pre tím ${teamName.trim()} zmena: Skupina z '${originalTeam.groupName || "bez skupiny"}' na '${newGroup || "bez skupiny"}'`;
        }
        await createTeamAssignmentNotification(action, notificationData);
        notify(
          `Tím '${finalTeamName}' bol ${groupName ? "zaradený/upravený" : "odstránený zo skupiny"} v kategórii '${categoryName}'.`,
          "success",
        );
      } catch (err) {
        notify("Nepodarilo sa aktualizovať tím.", "error");
      }
    } else {
      if (!originalTeam?.uid) return;
      const userRef = doc(window.db, "users", originalTeam.uid);
      try {
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists()) {
          notify("Používateľ už neexistuje.", "error");
          return;
        }
        const userData = userSnap.data();
        const teamsInCategory = [
          ...(userData.teams?.[originalTeam.category] || []),
        ];
        const teamIndex = teamsInCategory.findIndex(
          (t) => t.teamName === originalTeam.teamName,
        );
        if (teamIndex === -1) {
          notify(
            "Tím sa nenašiel v profile používateľa (podľa názvu).",
            "error",
          );
          return;
        }
        const oldGroup = teamsInCategory[teamIndex].groupName;
        const oldOrder = teamsInCategory[teamIndex].order;
        let newOrder = null;
        const newGroup = groupName || null;
        if (groupName) {
          const othersInGroup = teamsInCategory.filter(
            (t) =>
              t.groupName === newGroup && t.teamName !== originalTeam.teamName,
          );
          const max = othersInGroup.reduce(
            (m, t) => Math.max(m, t.order || 0),
            0,
          );
          newOrder = order != null ? parseInt(order, 10) : max + 1;
        }
        teamsInCategory[teamIndex] = {
          ...teamsInCategory[teamIndex],
          teamName: teamName.trim(),
          groupName: newGroup,
          order: newOrder,
        };
        await updateDoc(userRef, {
          [`teams.${originalTeam.category}`]: teamsInCategory,
        });
        let action;
        let notificationData = {
          id: originalTeam.id,
          teamName: teamName.trim(),
          category: originalTeam.category,
          groupName: newGroup || null,
          oldGroup: oldGroup || null,
          oldOrder: oldOrder || null,
          newOrder: newOrder,
          oldTeamName: originalTeam.teamName || null,
        };
        const groupChanged = oldGroup !== newGroup;
        if (groupChanged) {
          action = oldGroup ? "change_group_user" : "assign_user";
          notificationData.message = `Pre tím ${teamName.trim()} zmena: Skupina z '${oldGroup || "bez skupiny"} (poradie: ${oldOrder || "-"})' na '${newGroup || "bez skupiny"} (poradie: ${newOrder || "?"})'`;
        } else if (newOrder !== oldOrder && newGroup === oldGroup) {
          action = "change_order_user";
          notificationData.oldOrder = oldOrder;
          notificationData.newOrder = newOrder;
          notificationData.message = `Pre tím ${teamName.trim()} zmena: Poradie z '${oldOrder || "?"}' na '${newOrder || "?"}'`;
        } else if (teamName.trim() !== originalTeam.teamName) {
          action = "change_team_name";
          notificationData.oldTeamName = originalTeam.teamName;
          notificationData.message = `Pre tím ${teamName.trim()} zmena: Názov tímu z '${originalTeam.teamName}' na '${teamName.trim()}'`;
        } else {
          action = "change_group_user";
          notificationData.message = `Pre tím ${teamName.trim()} zmena: Skupina z '${oldGroup || "bez skupiny"}' na '${newGroup || "bez skupiny"}'`;
        }
        await createTeamAssignmentNotification(action, notificationData);
        notify(
          `Tím '${finalTeamName}' bol ${groupName ? "zaradený/upravený" : "odstránený zo skupiny"} v kategórii '${categoryName}'.`,
          "success",
        );
      } catch (err) {
        notify(
          "Nepodarilo sa aktualizovať zaradenie tímu do skupiny.",
          "error",
        );
      }
    }
  };
  useEffect(() => {
    if (!window.db) return;
    const unsubscribeUsers = onSnapshot(
      query(collection(window.db, "users")),
      (querySnapshot) => {
        let userTeamsList = [];
        querySnapshot.forEach((doc) => {
          const userData = doc.data();
          if (userData && userData.teams) {
            Object.entries(userData.teams).forEach(
              ([categoryName, teamArray]) => {
                if (Array.isArray(teamArray)) {
                  teamArray.forEach((team) => {
                    if (team.teamName) {
                      const hasGroup =
                        team.groupName && team.groupName.trim() !== "";
                      userTeamsList.push({
                        uid: doc.id,
                        category: categoryName,
                        id: team.id,
                        teamName: team.teamName,
                        groupName: team.groupName || null,
                        order: hasGroup ? (team.order ?? 0) : null,
                        isSuperstructureTeam: false,
                      });
                    }
                  });
                }
              },
            );
          }
        });
        setUserTeamsData(userTeamsList);
      },
    );
    const unsubscribeSuperstructure = onSnapshot(
      doc(window.db, ...SUPERSTRUCTURE_TEAMS_DOC_PATH.split("/")),
      (docSnap) => {
        setSuperstructureTeams(docSnap.exists() ? docSnap.data() : {});
      },
    );
    const unsubscribeCategories = onSnapshot(
      doc(window.db, "settings", "categories"),
      (docSnap) => {
        const categoryIdToName = {};
        const categoryDrawColors = {};
        if (docSnap.exists()) {
          const categoryData = docSnap.data();
          Object.entries(categoryData).forEach(
            ([categoryId, categoryObject]) => {
              if (categoryObject && categoryObject.name) {
                categoryIdToName[categoryId] = categoryObject.name;
              }
              if (categoryObject && categoryObject.drawColor) {
                categoryDrawColors[categoryId] = categoryObject.drawColor;
              }
            },
          );
        }
        window.categoryDrawColors = categoryDrawColors;
        setCategoryIdToNameMap(categoryIdToName);
      },
    );
    const unsubscribeGroups = onSnapshot(
      doc(window.db, "settings", "groups"),
      (docSnap) => {
        const groupsByCategoryId = {};
        if (docSnap.exists()) {
          const groupData = docSnap.data();
          Object.entries(groupData).forEach(([categoryId, groupArray]) => {
            if (Array.isArray(groupArray)) {
              groupsByCategoryId[categoryId] = groupArray.map((group) => ({
                name: group.name,
                type: group.type,
              }));
            }
          });
        }
        setAllGroupsByCategoryId(groupsByCategoryId);
      },
    );
    const unsubscribeMatches = onSnapshot(
      collection(window.db, "matches"),
      (snapshot) => {
        const loadedMatches = [];
        snapshot.forEach((doc) => {
          const data = doc.data();
          loadedMatches.push({
            id: doc.id,
            ...data,
          });
        });
        setMatchesData(loadedMatches);
      },
      (error) => {},
    );
    const unsubscribePlaces = onSnapshot(
      collection(window.db, "places"),
      (snapshot) => {
        const loadedAccommodations = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (data.type === "ubytovanie") {
            loadedAccommodations.push({
              id: docSnap.id,
              name: data.name,
              headerColor: data.headerColor || "#1e40af",
              headerTextColor: data.headerTextColor || "#000000",
            });
          }
        });
        setAccommodations(loadedAccommodations);
      },
    );
    const unsubscribeUsersForAcc = onSnapshot(
      collection(window.db, "users"),
      (snapshot) => {
        const teamAccommodationMap = new Map();
        snapshot.forEach((userDoc) => {
          const userData = userDoc.data() || {};
          const userTeams = userData.teams;
          if (userTeams && typeof userTeams === "object") {
            Object.entries(userTeams).forEach(([category, teamArray]) => {
              if (!Array.isArray(teamArray)) return;
              teamArray.forEach((team) => {
                if (!team?.teamName) return;
                const accommodationName = team.accommodation?.name;
                if (accommodationName) {
                  if (team.id) {
                    teamAccommodationMap.set(team.id, accommodationName);
                  } else {
                    teamAccommodationMap.set(team.teamName, accommodationName);
                  }
                }
              });
            });
          }
        });
        setTeamAccommodations(teamAccommodationMap);
      },
    );
    return () => {
      unsubscribeUsers();
      unsubscribeSuperstructure();
      unsubscribeCategories();
      unsubscribeGroups();
      unsubscribeMatches();
      unsubscribePlaces();
      unsubscribeUsersForAcc();
    };
  }, []);
  useEffect(() => {
    const globalTeamsList = Object.entries(superstructureTeams).flatMap(
      ([categoryName, teamArray]) =>
        (teamArray || []).map((team) => ({
          uid: "global",
          category: categoryName,
          id: team.id || crypto.randomUUID(),
          teamName: team.teamName,
          groupName: team.groupName || null,
          order: team.groupName ? (team.order ?? 0) : null,
          isSuperstructureTeam: true,
        })),
    );
    setAllTeams([...userTeamsData, ...globalTeamsList]);
  }, [userTeamsData, superstructureTeams]);
  useEffect(() => {
    const readHash = () => {
      const hash = window.location.hash.substring(1);
      if (!hash) {
        setSelectedCategoryId("");
        setSelectedGroupName("");
        return;
      }
      const [catSlug, groupSlug] = hash.split("/");
      const catName = decodeURIComponent(catSlug).replace(/-/g, " ");
      const groupName = groupSlug
        ? decodeURIComponent(groupSlug).replace(/-/g, " ")
        : "";
      const catId = Object.entries(categoryIdToNameMap).find(
        ([, name]) => name === catName,
      )?.[0];
      setSelectedCategoryId(catId || "");
      setSelectedGroupName(groupName);
    };
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, [categoryIdToNameMap]);
  useEffect(() => {
    if (!isInitialHashReadComplete) return;
    const catName = categoryIdToNameMap[selectedCategoryId];
    if (!catName) {
      window.location.replace("#");
      return;
    }
    let hash = encodeURIComponent(catName.replace(/ /g, "-"));
    if (selectedGroupName) {
      hash += `/${encodeURIComponent(selectedGroupName.replace(/ /g, "-"))}`;
    }
    window.location.replace(`#${hash}`);
  }, [
    selectedCategoryId,
    selectedGroupName,
    categoryIdToNameMap,
    isInitialHashReadComplete,
  ]);
  const handleCategorySelect = (e) => {
    const id = e.target.value;
    setSelectedCategoryId(id);
    setSelectedGroupType("");
    setSelectedGroupName("");
    setCategoryGroupTypeFilter("all");
    const name = categoryIdToNameMap[id];
    window.location.replace(
      name ? `#${encodeURIComponent(name.replace(/ /g, "-"))}` : "#",
    );
  };
  const handleGroupSelect = (e) => {
    const group = e.target.value;
    if (group === "__basic__" || group === "__superstructure__") {
      setSelectedGroupName("");
      setCategoryGroupTypeFilter(
        group === "__basic__" ? "basic" : "superstructure",
      );
      const filterCatName = categoryIdToNameMap[selectedCategoryId];
      if (filterCatName) {
        window.location.replace(
          `#${encodeURIComponent(filterCatName.replace(/ /g, "-"))}`,
        );
      }
      return;
    }
    setCategoryGroupTypeFilter("all");
    setSelectedGroupName(group);
    const catName = categoryIdToNameMap[selectedCategoryId];
    if (!catName) return;
    let hash = `#${encodeURIComponent(catName.replace(/ /g, "-"))}`;
    if (group) hash += `/${encodeURIComponent(group.replace(/ /g, "-"))}`;
    window.location.replace(hash);
  };
  const getGroupColorClass = (type) => {
    switch (type) {
      case "základná skupina":
        return "bg-green-100";
      case "nadstavbová skupina":
        return "bg-blue-100";
      default:
        return "bg-white";
    }
  };
  const hasMatchesInGroup = (categoryName, groupName) => {
    if (!matchesData || matchesData.length === 0) return false;
    return matchesData.some(
      (match) =>
        match.categoryName === categoryName && match.groupName === groupName,
    );
  };
  const getCleanTeamName = (team, categoryName) => {
    if (!team.teamName) return "";
    if (categoryName && team.teamName.startsWith(categoryName + " ")) {
      return team.teamName.substring(categoryName.length + 1).trim();
    }
    return team.teamName;
  };
  const getTeamAccommodationColor = (team, categoryName) => {
    if (!team) return "#ffff00";
    const teamName = team.teamName;
    const cleanTeamName = getCleanTeamName(team, categoryName);
    const accommodationName =
      teamAccommodations?.get(team.id) ||
      teamAccommodations?.get(teamName) ||
      teamAccommodations?.get(cleanTeamName);
    if (teamName.includes(categoryName)) {
      return "#ffff00";
    }
    if (accommodationName) {
      const accommodation = accommodations?.find(
        (a) => a.name === accommodationName,
      );
      if (accommodation && accommodation.headerColor) {
        return accommodation.headerColor;
      }
      return "#ffff00";
    }
    return "#ffff00";
  };
  const renderTeamList = (
    teamsToRender,
    targetGroupId,
    targetCategoryId,
    isWithoutGroup = false,
  ) => {
    const teamBoxStyle = {
      backgroundColor: "#ffffff",
      color: "#000000",
    };
    const getCleanDisplayName = (team) => {
      if (team.isSuperstructureTeam) {
        if (showCategoryPrefix) {
          return team.teamName;
        }
        if (team.category && team.teamName.startsWith(team.category + " ")) {
          return team.teamName.substring(team.category.length + 1).trim();
        }
        return team.teamName;
      }
      let name = team.teamName;
      if (team.category && name.startsWith(team.category + " ")) {
        name = name.substring(team.category.length + 1).trim();
      }
      return name;
    };
    const getMappedTeamName = (team, displayName) => {
      if (!team.isSuperstructureTeam) return displayName;
      const isInSuperstructureGroup =
        team.groupName &&
        allGroupsByCategoryId[targetCategoryId]?.some(
          (g) => g.name === team.groupName && g.type === "nadstavbová skupina",
        );
      if (!isInSuperstructureGroup) return displayName;
      if (
        window.matchTracker &&
        typeof window.matchTracker.getTeamNameByDisplayId === "function"
      ) {
        try {
          let currentName = team.teamName;
          let mappedName =
            window.matchTracker.getTeamNameByDisplayId(currentName);
          if (mappedName && mappedName !== currentName) {
            currentName = mappedName;
            const secondMappedName =
              window.matchTracker.getTeamNameByDisplayId(currentName);
            if (secondMappedName && secondMappedName !== currentName) {
              currentName = secondMappedName;
            }
            return currentName;
          }
        } catch (e) {}
      }
      if (window.__teamNameMapping) {
        let currentName = team.teamName;
        let mappedName = window.__teamNameMapping[currentName]?.teamName;
        if (mappedName && mappedName !== currentName) {
          currentName = mappedName;
          const secondMappedName =
            window.__teamNameMapping[currentName]?.teamName;
          if (secondMappedName && secondMappedName !== currentName) {
            currentName = secondMappedName;
          }
          if (currentName !== team.teamName) {
            return currentName;
          }
        }
      }
      return displayName;
    };
    const getTeamAccommodationColor = (team, categoryName) => {
      if (!team) return "#ffff00";
      const teamName = team.teamName;
      const cleanTeamName = getCleanDisplayName(team);
      const accommodationName =
        teamAccommodations?.get(team.id) ||
        teamAccommodations?.get(teamName) ||
        teamAccommodations?.get(cleanTeamName);
      if (teamName.includes(categoryName)) {
        return "#ffff00";
      }
      if (accommodationName) {
        const accommodation = accommodations?.find(
          (a) => a.name === accommodationName,
        );
        if (accommodation && accommodation.headerColor) {
          return accommodation.headerColor;
        }
        return "#ffff00";
      }
      return "#ffff00";
    };
    if (isWithoutGroup) {
      const sortedTeams = [...teamsToRender].sort((a, b) =>
        a.teamName.localeCompare(b.teamName),
      );
      const items = sortedTeams.map((team, idx) => {
        let display = getCleanDisplayName(team);
        if (!selectedCategoryId) {
          display = `${team.category}: ${display}`;
        }
        const categoryName =
          categoryIdToNameMap[targetCategoryId] || team.category || "";
        return React.createElement(
          "li",
          {
            key:
              team.id ||
              `${team.uid || "g"}-${team.teamName}-${team.groupName || ""}-${idx}`,
            className: `flex justify-between items-center px-4 py-3 rounded-lg border shadow-sm ${team.isSuperstructureTeam ? "bg-yellow-50" : "bg-white"}`,
            style: teamBoxStyle,
          },
          React.createElement(
            "span",
            {
              className: "flex-grow",
            },
            display,
          ),
        );
      });
      return React.createElement(
        "ul",
        {
          className: "space-y-2",
        },
        ...items,
      );
    }
    const categoryName = categoryIdToNameMap[targetCategoryId];
    const groupHasMatches =
      categoryName && targetGroupId
        ? hasMatchesInGroup(categoryName, targetGroupId)
        : false;
    const sortedTeams = [...teamsToRender].sort((a, b) => {
      const oa = typeof a.order === "number" ? a.order : Infinity;
      const ob = typeof b.order === "number" ? b.order : Infinity;
      return oa - ob;
    });
    const usedOrders = new Set(
      sortedTeams
        .map((t) => t.order)
        .filter((o) => Number.isInteger(o) && o >= 1),
    );
    const maxOrder = usedOrders.size > 0 ? Math.max(...usedOrders) : 0;
    const items = [];
    for (let pos = 1; pos <= maxOrder; pos++) {
      const teamsAtThisPosition = sortedTeams.filter((t) => t.order === pos);
      const hasDuplicate = teamsAtThisPosition.length > 1;
      if (teamsAtThisPosition.length === 0) {
        if (!groupHasMatches) {
          items.push(
            React.createElement(
              "li",
              {
                key: `missing-${targetGroupId || "global"}-${pos}`,
                className:
                  "flex items-center justify-between px-4 py-3 rounded-lg border-2 border-dashed border-gray-400 bg-gray-50/60 italic text-gray-500 text-sm",
              },
              React.createElement(
                "div",
                {
                  className: "flex items-center space-x-3 flex-grow",
                },
                React.createElement(
                  "span",
                  {
                    className: "text-center flex-grow",
                  },
                  `V skupine chýba tím s poradovým číslom ${pos}.`,
                ),
              ),
            ),
          );
        }
      } else {
        teamsAtThisPosition.forEach((team, teamIdx) => {
          let displayName = getCleanDisplayName(team);
          const textColor = hasDuplicate ? "font-semibold" : "";
          let mappedDisplayName = getMappedTeamName(team, displayName);
          const isSuperstructureTeam = team.isSuperstructureTeam;
          const isInSuperstructureGroup =
            team.groupName &&
            allGroupsByCategoryId[targetCategoryId]?.some(
              (g) =>
                g.name === team.groupName && g.type === "nadstavbová skupina",
            );
          let additionalClasses = "";
          let title = "";
          let existsInBasic = true;
          if (isSuperstructureTeam && isInSuperstructureGroup) {
            existsInBasic = teamExistsInBasicGroup(
              team.teamName,
              team.category,
              team.groupName,
            );
            if (!existsInBasic) {
              additionalClasses = "font-bold";
              title = "Tím nemá zástupcu v základnej skupine!";
            }
          }
          const showAccommodationCircle = !(
            isInSuperstructureGroup &&
            team.teamName &&
            team.teamName.includes(categoryName)
          );
          items.push(
            React.createElement(
              "li",
              {
                key: team.id || `team-${pos}-${team.teamName}-${teamIdx}`,
                className: `flex justify-between items-center px-4 py-3 rounded-lg border shadow-sm ${team.isSuperstructureTeam ? (existsInBasic === false ? "bg-orange-50" : "bg-yellow-50") : "bg-white"} ${hasDuplicate ? "border-red-300" : ""}`,
                style: teamBoxStyle,
              },
              React.createElement(
                "div",
                {
                  className: "flex items-center space-x-3 flex-grow",
                },
                React.createElement(
                  "span",
                  {
                    className: `flex-grow ${textColor} ${additionalClasses} ${normalizeTeamName(team.teamName) === selectedTeamName ? "font-bold" : ""}`,
                    title: title,
                  },
                  `${pos}. ${mappedDisplayName}`,
                ),
              ),
            ),
          );
        });
      }
    }
    sortedTeams
      .filter((t) => typeof t.order === "number" && t.order > maxOrder)
      .forEach((team) => {
        let displayName = getCleanDisplayName(team);
        let mappedDisplayName = getMappedTeamName(team, displayName);
        const isSuperstructureTeam = team.isSuperstructureTeam;
        const isInSuperstructureGroup =
          team.groupName &&
          allGroupsByCategoryId[targetCategoryId]?.some(
            (g) =>
              g.name === team.groupName && g.type === "nadstavbová skupina",
          );
        let additionalClasses = "";
        let title = "";
        let existsInBasic = true;
        if (isSuperstructureTeam && isInSuperstructureGroup) {
          existsInBasic = teamExistsInBasicGroup(
            team.teamName,
            team.category,
            team.groupName,
          );
          if (!existsInBasic) {
            additionalClasses = "font-bold";
            title = "Tím nemá zástupcu v základnej skupine!";
          }
        }
        const showAccommodationCircle = !(
          isInSuperstructureGroup &&
          team.teamName &&
          team.teamName.includes(categoryName)
        );
        items.push(
          React.createElement(
            "li",
            {
              key: team.id || `extra-${team.order}-${team.teamName}`,
              className: `flex justify-between items-center px-4 py-3 rounded-lg border shadow-sm ${team.isSuperstructureTeam && existsInBasic === false ? "bg-orange-50 border-orange-300" : "bg-orange-50/70 border-orange-300"}`,
              style: teamBoxStyle,
            },
            React.createElement(
              "div",
              {
                className: "flex items-center space-x-3 flex-grow",
              },
              React.createElement(
                "span",
                {
                  className: `flex-grow ${additionalClasses} ${normalizeTeamName(team.teamName) === selectedTeamName ? "font-bold" : ""}`,
                  title: title,
                },
                `${team.order}. ${mappedDisplayName} (vyššie ako aktuálne maximum)`,
              ),
            ),
          ),
        );
      });
    return React.createElement(
      "ul",
      {
        className: "space-y-2",
      },
      ...items,
    );
  };
  const renderGroupedCategories = () => {
    if (Object.keys(allGroupsByCategoryId).length === 0) {
      return React.createElement(
        "div",
        {
          className: "w-full max-w-xl mx-auto",
        },
        React.createElement(
          "p",
          {
            className: "text-center text-gray-500",
          },
          "Žiadne skupiny neboli nájdené.",
        ),
      );
    }
    const sortedCategoryEntries = Object.entries(categoryIdToNameMap).sort(
      ([, a], [, b]) => a.localeCompare(b),
    );
    return React.createElement(
      "div",
      {
        className: "flex flex-col gap-8 w-full",
      },
      sortedCategoryEntries.map(([categoryId, categoryName], index) => {
        const groups = (allGroupsByCategoryId[categoryId] || []).filter(
          (g) =>
            !selectedTeamName ||
            allTeams.some(
              (t) =>
                t.category === categoryName &&
                t.groupName === g.name &&
                normalizeTeamName(t.teamName) === selectedTeamName,
            ),
        );
        const teamsInThisCategory = allTeams.filter(
          (team) => team.category === categoryName,
        );
        const basicGroups = groups.filter((g) => g.type === "základná skupina");
        const superstructureGroups = groups.filter(
          (g) => g.type === "nadstavbová skupina",
        );
        const sortedBasicGroups = [...basicGroups].sort((a, b) =>
          a.name.localeCompare(b.name),
        );
        const sortedSuperstructureGroups = [...superstructureGroups].sort(
          (a, b) => a.name.localeCompare(b.name),
        );
        const calculateMaxTeamCount = (groupList) => {
          if (groupList.length === 0) return 0;
          let maxCount = 0;
          groupList.forEach((group) => {
            const teamsInGroup = allTeams.filter(
              (t) => t.category === categoryName && t.groupName === group.name,
            );
            const usedOrders = new Set(
              teamsInGroup
                .map((t) => t.order)
                .filter((o) => Number.isInteger(o) && o >= 1),
            );
            const maxOrder = usedOrders.size > 0 ? Math.max(...usedOrders) : 0;
            const count = Math.max(teamsInGroup.length, maxOrder);
            maxCount = Math.max(maxCount, count);
          });
          return maxCount;
        };
        const maxBasicTeams = calculateMaxTeamCount(basicGroups);
        const maxSuperTeams = calculateMaxTeamCount(superstructureGroups);
        const teamHeight = 65;
        const baseCardHeight = 140;
        const basicBoxHeight = Math.max(
          baseCardHeight + Math.max(0, maxBasicTeams - 1) * teamHeight - teamHeight / 2,
          300,
        );
        const superstructureBoxHeight = Math.max(
          baseCardHeight + Math.max(0, maxSuperTeams - 1) * teamHeight - teamHeight / 2,
          300,
        );
        if (selectedTeamName && groups.length === 0) return null;
        return React.createElement(
          "div",
          {
            key: index,
            className: `${!selectedCategoryId ? "" : "bg-white rounded-xl shadow-xl"} p-6 mb-6 w-full`,
          },
          sortedBasicGroups.length > 0 &&
            React.createElement(
              "div",
              {
                className: "mb-8",
              },
              React.createElement(
                "h4",
                {
                  className:
                    "text-xl font-semibold mb-4 text-gray-700 text-center",
                },
                "Základné skupiny",
              ),
              React.createElement(
                "div",
                {
                  className: "flex flex-wrap gap-6 pb-4 zoom-groups-container",
                  style: {
                    overflow: "visible",
                    alignItems: "flex-start",
                    justifyContent: "center",
                  },
                },
                sortedBasicGroups.map((group, groupIndex) => {
                  const teamsInGroup = allTeams.filter(
                    (t) =>
                      t.category === categoryName && t.groupName === group.name,
                  );
                  const usedOrders = new Set(
                    teamsInGroup
                      .map((t) => t.order)
                      .filter((o) => Number.isInteger(o) && o >= 1),
                  );
                  const maxOrderInGroup =
                    usedOrders.size > 0 ? Math.max(...usedOrders) : 0;
                  const countForGroup = Math.max(
                    teamsInGroup.length,
                    maxOrderInGroup,
                  );
                  const calculatedHeight =
                    baseCardHeight + countForGroup * teamHeight;
                  const minHeight = Math.max(calculatedHeight, 300);
                  return React.createElement(
                    "div",
                    {
                      key: `basic-${groupIndex}`,
                      className: "zoom-group-box",
                      style: {
                        width: "380px",
                        minWidth: "380px",
                        maxWidth: "380px",
                        height: `${basicBoxHeight}px`,
                        minHeight: `${basicBoxHeight}px`,
                      },
                    },
                    React.createElement(
                      "div",
                      {
                        className:
                          "flex flex-col rounded-xl shadow-xl p-6 h-full bg-green-100",
                      },
                      React.createElement(
                        "table",
                        {
                          className: "w-full mb-1 rounded-lg overflow-hidden",
                          style: {
                            backgroundColor: getCategoryDrawColor(categoryId),
                            color: "#000000",
                          },
                        },
                        React.createElement(
                          "tbody",
                          null,
                          React.createElement(
                            "tr",
                            null,
                            React.createElement(
                              "td",
                              {
                                rowSpan: 2,
                                className: "px-1.5 py-1 text-center text-lg font-semibold",
                                style: {
                                  verticalAlign: "middle",
                                },
                              },
                              categoryName,
                            ),
                            React.createElement(
                              "td",
                              {
                                className: "px-1.5 pt-1 text-center text-lg font-semibold",
                              },
                              group.name,
                            ),
                          ),
                          React.createElement(
                            "tr",
                            null,
                            React.createElement(
                              "td",
                              {
                                className: "px-1.5 pb-1 text-center text-xs",
                              },
                              group.type,
                            ),
                          ),
                        ),
                      ),

                      React.createElement(
                        "div",
                        {
                          className: "mt-2 space-y-1 overflow-hidden",
                        },
                        renderTeamList(teamsInGroup, group.name, categoryId),
                      ),
                    ),
                  );
                }),
              ),
            ),
          sortedSuperstructureGroups.length > 0 &&
            React.createElement(
              "div",
              null,
              React.createElement(
                "h4",
                {
                  className:
                    "text-xl font-semibold mb-4 text-gray-700 text-center",
                },
                "Nadstavbové skupiny",
              ),
              React.createElement(
                "div",
                {
                  className: "flex flex-wrap gap-6 pb-4 zoom-groups-container",
                  style: {
                    overflow: "visible",
                    alignItems: "flex-start",
                    justifyContent: "center",
                  },
                },
                sortedSuperstructureGroups.map((group, groupIndex) => {
                  const teamsInGroup = allTeams.filter(
                    (t) =>
                      t.category === categoryName && t.groupName === group.name,
                  );
                  const usedOrders = new Set(
                    teamsInGroup
                      .map((t) => t.order)
                      .filter((o) => Number.isInteger(o) && o >= 1),
                  );
                  const maxOrderInGroup =
                    usedOrders.size > 0 ? Math.max(...usedOrders) : 0;
                  const countForGroup = Math.max(
                    teamsInGroup.length,
                    maxOrderInGroup,
                  );
                  const calculatedHeight =
                    baseCardHeight + countForGroup * teamHeight;
                  const minHeight = Math.max(calculatedHeight, 300);
                  return React.createElement(
                    "div",
                    {
                      key: `super-${groupIndex}`,
                      className: "zoom-group-box",
                      style: {
                        width: "380px",
                        minWidth: "380px",
                        maxWidth: "380px",
                        height: `${superstructureBoxHeight}px`,
                        minHeight: `${superstructureBoxHeight}px`,
                      },
                    },
                    React.createElement(
                      "div",
                      {
                        className:
                          "flex flex-col rounded-xl shadow-xl p-6 h-full bg-blue-100",
                      },
                      React.createElement(
                        "table",
                        {
                          className: "w-full mb-1 rounded-lg overflow-hidden",
                          style: {
                            backgroundColor: getCategoryDrawColor(categoryId),
                            color: "#000000",
                          },
                        },
                        React.createElement(
                          "tbody",
                          null,
                          React.createElement(
                            "tr",
                            null,
                            React.createElement(
                              "td",
                              {
                                rowSpan: 2,
                                className: "px-1.5 py-1 text-center text-lg font-semibold",
                                style: {
                                  verticalAlign: "middle",
                                },
                              },
                              categoryName,
                            ),
                            React.createElement(
                              "td",
                              {
                                className: "px-1.5 pt-1 text-center text-lg font-semibold",
                              },
                              group.name,
                            ),
                          ),
                          React.createElement(
                            "tr",
                            null,
                            React.createElement(
                              "td",
                              {
                                className: "px-1.5 pb-1 text-center text-xs",
                              },
                              group.type,
                            ),
                          ),
                        ),
                      ),

                      React.createElement(
                        "div",
                        {
                          className: "mt-2 space-y-1 overflow-hidden",
                        },
                        renderTeamList(teamsInGroup, group.name, categoryId),
                      ),
                    ),
                  );
                }),
              ),
            ),
          basicGroups.length === 0 &&
            superstructureGroups.length === 0 &&
            React.createElement(
              "p",
              {
                className: "text-center text-gray-500 py-4",
              },
              "V tejto kategórii nie sú žiadne skupiny.",
            ),
        );
      }),
    );
  };
  const renderSingleCategoryView = () => {
    const categoryName =
      categoryIdToNameMap[selectedCategoryId] || "Neznáma kategória";
    let groups = allGroupsByCategoryId[selectedCategoryId] || [];
    if (selectedGroupName) {
      groups = groups.filter((g) => g.name === selectedGroupName);
    }
    if (selectedTeamName) {
      groups = groups.filter((g) =>
        allTeams.some(
          (t) =>
            t.category === categoryName &&
            t.groupName === g.name &&
            normalizeTeamName(t.teamName) === selectedTeamName,
        ),
      );
    }
    const basicGroups = groups.filter((g) => g.type === "základná skupina");
    const superstructureGroups = groups.filter(
      (g) => g.type === "nadstavbová skupina",
    );
    const showBasicGroups = categoryGroupTypeFilter !== "superstructure";
    const showSuperstructureGroups = categoryGroupTypeFilter !== "basic";
    const sortedBasicGroups = showBasicGroups
      ? [...basicGroups].sort((a, b) => a.name.localeCompare(b.name))
      : [];
    const sortedSuperstructureGroups = showSuperstructureGroups
      ? [...superstructureGroups].sort((a, b) => a.name.localeCompare(b.name))
      : [];
    const teamsWithoutGroupForCategory = selectedCategoryId
      ? allTeams
          .filter((t) => t.category === categoryName && !t.groupName)
          .sort((a, b) => a.teamName.localeCompare(b.teamName))
      : [];
    const getBoxWidth = () => {
      if (typeof window !== "undefined") {
        const width = window.innerWidth;
        if (width < 768) return "95vw";
        if (width < 1024) return "45vw";
        if (width < 1280) return "35vw";
        return "380px";
      }
      return "380px";
    };
    const boxWidth = getBoxWidth();
    const hasTeamsWithoutGroup = teamsWithoutGroupForCategory.length > 0;
    const calculateMaxTeamCount = (groupList) => {
      if (groupList.length === 0) return 0;
      let maxCount = 0;
      groupList.forEach((group) => {
        const teamsInGroup = allTeams.filter(
          (t) => t.category === categoryName && t.groupName === group.name,
        );
        const usedOrders = new Set(
          teamsInGroup
            .map((t) => t.order)
            .filter((o) => Number.isInteger(o) && o >= 1),
        );
        const maxOrder = usedOrders.size > 0 ? Math.max(...usedOrders) : 0;
        const count = Math.max(teamsInGroup.length, maxOrder);
        maxCount = Math.max(maxCount, count);
      });
      return maxCount;
    };
    const maxBasicTeams = calculateMaxTeamCount(basicGroups);
    const maxSuperTeams = calculateMaxTeamCount(superstructureGroups);
    const teamHeight = 65;
    const baseCardHeight = 140;
    const basicBoxHeight = Math.max(
      baseCardHeight + Math.max(0, maxBasicTeams - 1) * teamHeight - teamHeight / 2,
      300,
    );
    const superstructureBoxHeight = Math.max(
      baseCardHeight + Math.max(0, maxSuperTeams - 1) * teamHeight - teamHeight / 2,
      300,
    );
    return React.createElement(
      "div",
      {
        className: "w-full min-w-0 overflow-x-auto zoom-responsive",
        style: {
          overflowX: "auto",
          scrollbarWidth: "thin",
          scrollbarColor: "#cbd5e0 #f1f5f9",
        },
      },
      React.createElement(
        "div",
        {
          className: `flex min-w-max px-4 pb-6 zoom-content ${!hasTeamsWithoutGroup ? "justify-center" : ""}`,
          style: {
            minWidth: "min-content",
            transition: "all 0.3s ease",
          },
        },
        hasTeamsWithoutGroup &&
          React.createElement(
            "div",
            {
              ref: teamsWithoutGroupRef,
              className:
                "bg-white rounded-xl shadow-xl p-6 mr-8 flex-shrink-0 zoom-box flex flex-col",
              style: {
                width: boxWidth,
                minWidth: boxWidth,
                maxWidth: boxWidth,
                transition:
                  "width 0.3s ease, min-width 0.3s ease, max-width 0.3s ease",
              },
            },
            React.createElement(
              "h3",
              {
                className:
                  "text-2xl font-semibold mb-4 text-center flex-shrink-0",
              },
              `Tímy bez skupiny v\u00A0kategórii: ${categoryName}`,
            ),
            React.createElement(
              "div",
              {
                className: "flex-grow overflow-y-auto min-h-0",
              },
              renderTeamList(
                teamsWithoutGroupForCategory,
                null,
                selectedCategoryId,
                true,
              ),
            ),
          ),
        React.createElement(
          "div",
          {
            className: `flex-grow min-w-0 flex flex-col ${!hasTeamsWithoutGroup ? "items-center" : ""}`,
          },
          sortedBasicGroups.length > 0 &&
            React.createElement(
              React.Fragment,
              null,
              React.createElement(
                "h3",
                {
                  className:
                    "text-2xl font-semibold mb-4 text-gray-800 whitespace-nowrap text-center",
                },
                "Základné skupiny",
              ),
              React.createElement(
                "div",
                {
                  className: "flex flex-wrap mb-8 pb-4 zoom-groups-container",
                  style: {
                    gap: "1.5rem",
                    alignItems: "flex-start",
                    justifyContent: "center",
                  },
                },
                sortedBasicGroups.map((group, groupIndex) => {
                  const teamsInGroup = allTeams.filter(
                    (t) =>
                      t.category === categoryName && t.groupName === group.name,
                  );
                  const usedOrders = new Set(
                    teamsInGroup
                      .map((t) => t.order)
                      .filter((o) => Number.isInteger(o) && o >= 1),
                  );
                  const maxOrderInGroup =
                    usedOrders.size > 0 ? Math.max(...usedOrders) : 0;
                  const countForGroup = Math.max(
                    teamsInGroup.length,
                    maxOrderInGroup,
                  );
                  const calculatedHeight =
                    baseCardHeight + countForGroup * teamHeight;
                  const minHeight = Math.max(calculatedHeight, 300);
                  return React.createElement(
                    "div",
                    {
                      key: `basic-${groupIndex}`,
                      className: "zoom-group-box",
                      style: {
                        width: boxWidth,
                        minWidth: boxWidth,
                        maxWidth: boxWidth,
                        height: `${basicBoxHeight}px`,
                        minHeight: `${basicBoxHeight}px`,
                        transition:
                          "width 0.3s ease, min-width 0.3s ease, max-width 0.3s ease, height 0.3s ease",
                      },
                    },
                    React.createElement(
                      "div",
                      {
                        className:
                          "flex flex-col rounded-xl shadow-xl p-6 h-full bg-green-100",
                      },
                      React.createElement(
                        "table",
                        {
                          className: "w-full mb-1 rounded-lg overflow-hidden",
                          style: {
                            backgroundColor: getCategoryDrawColor(selectedCategoryId),
                            color: "#000000",
                          },
                        },
                        React.createElement(
                          "tbody",
                          null,
                          React.createElement(
                            "tr",
                            null,
                            React.createElement(
                              "td",
                              {
                                rowSpan: 2,
                                className: "px-1.5 py-1 text-center text-lg font-semibold",
                                style: {
                                  verticalAlign: "middle",
                                },
                              },
                              categoryName,
                            ),
                            React.createElement(
                              "td",
                              {
                                className: "px-1.5 pt-1 text-center text-lg font-semibold",
                              },
                              group.name,
                            ),
                          ),
                          React.createElement(
                            "tr",
                            null,
                            React.createElement(
                              "td",
                              {
                                className: "px-1.5 pb-1 text-center text-xs",
                              },
                              group.type,
                            ),
                          ),
                        ),
                      ),

                      React.createElement(
                        "div",
                        {
                          className: "mt-2 space-y-1 overflow-hidden",
                        },
                        renderTeamList(
                          teamsInGroup,
                          group.name,
                          selectedCategoryId,
                        ),
                      ),
                    ),
                  );
                }),
              ),
            ),
          sortedSuperstructureGroups.length > 0 &&
            React.createElement(
              React.Fragment,
              null,
              React.createElement(
                "h3",
                {
                  className:
                    "text-2xl font-semibold mb-4 text-gray-800 whitespace-nowrap text-center",
                },
                "Nadstavbové skupiny",
              ),
              React.createElement(
                "div",
                {
                  className: "flex flex-wrap pb-4 zoom-groups-container",
                  style: {
                    gap: "1.5rem",
                    alignItems: "flex-start",
                    justifyContent: "center",
                  },
                },
                sortedSuperstructureGroups.map((group, groupIndex) => {
                  const teamsInGroup = allTeams.filter(
                    (t) =>
                      t.category === categoryName && t.groupName === group.name,
                  );
                  const usedOrders = new Set(
                    teamsInGroup
                      .map((t) => t.order)
                      .filter((o) => Number.isInteger(o) && o >= 1),
                  );
                  const maxOrderInGroup =
                    usedOrders.size > 0 ? Math.max(...usedOrders) : 0;
                  const countForGroup = Math.max(
                    teamsInGroup.length,
                    maxOrderInGroup,
                  );
                  const calculatedHeight =
                    baseCardHeight + countForGroup * teamHeight;
                  const minHeight = Math.max(calculatedHeight, 300);
                  return React.createElement(
                    "div",
                    {
                      key: `super-${groupIndex}`,
                      className: "zoom-group-box",
                      style: {
                        width: boxWidth,
                        minWidth: boxWidth,
                        maxWidth: boxWidth,
                        height: `${superstructureBoxHeight}px`,
                        minHeight: `${superstructureBoxHeight}px`,
                        transition:
                          "width 0.3s ease, min-width 0.3s ease, max-width 0.3s ease, height 0.3s ease",
                      },
                    },
                    React.createElement(
                      "div",
                      {
                        className:
                          "flex flex-col rounded-xl shadow-xl p-6 h-full bg-blue-100",
                      },
                      React.createElement(
                        "table",
                        {
                          className: "w-full mb-1 rounded-lg overflow-hidden",
                          style: {
                            backgroundColor: getCategoryDrawColor(selectedCategoryId),
                            color: "#000000",
                          },
                        },
                        React.createElement(
                          "tbody",
                          null,
                          React.createElement(
                            "tr",
                            null,
                            React.createElement(
                              "td",
                              {
                                rowSpan: 2,
                                className: "px-1.5 py-1 text-center text-lg font-semibold",
                                style: {
                                  verticalAlign: "middle",
                                },
                              },
                              categoryName,
                            ),
                            React.createElement(
                              "td",
                              {
                                className: "px-1.5 pt-1 text-center text-lg font-semibold",
                              },
                              group.name,
                            ),
                          ),
                          React.createElement(
                            "tr",
                            null,
                            React.createElement(
                              "td",
                              {
                                className: "px-1.5 pb-1 text-center text-xs",
                              },
                              group.type,
                            ),
                          ),
                        ),
                      ),

                      React.createElement(
                        "div",
                        {
                          className: "mt-2 space-y-1 overflow-hidden",
                        },
                        renderTeamList(
                          teamsInGroup,
                          group.name,
                          selectedCategoryId,
                        ),
                      ),
                    ),
                  );
                }),
              ),
            ),
          sortedBasicGroups.length === 0 &&
            sortedSuperstructureGroups.length === 0 &&
            React.createElement(
              "div",
              {
                className: "min-w-96",
                style: {
                  minWidth: boxWidth,
                },
              },
              React.createElement(
                "p",
                {
                  className: "text-center text-gray-500 py-8",
                },
                "Žiadne skupiny v tejto kategórii.",
              ),
            ),
        ),
      ),
    );
  };
  const teamsWithoutGroup = selectedCategoryId
    ? allTeams
        .filter(
          (t) =>
            t.category === categoryIdToNameMap[selectedCategoryId] &&
            !t.groupName,
        )
        .sort((a, b) => a.teamName.localeCompare(b.teamName))
    : allTeams
        .filter((t) => !t.groupName)
        .sort((a, b) => a.teamName.localeCompare(b.teamName));
  const teamsInGroups = selectedCategoryId
    ? allTeams.filter(
        (t) =>
          t.category === categoryIdToNameMap[selectedCategoryId] && t.groupName,
      )
    : allTeams.filter((t) => t.groupName);
  const sortedCategoryEntries = Object.entries(categoryIdToNameMap).sort(
    ([, a], [, b]) => a.localeCompare(b),
  );
  const availableGroupsForSelect = (
    allGroupsByCategoryId[selectedCategoryId] || []
  ).sort((a, b) => a.name.localeCompare(b.name));
  const uiNotificationClasses = `fixed top-4 left-1/2 -translate-x-1/2 px-6 py-3 rounded-lg shadow-2xl text-white text-center z-[9999] transition-all duration-400 ease-in-out ${uiNotification ? "opacity-100 scale-100 translate-y-0" : "opacity-0 scale-95 -translate-y-4 pointer-events-none"}`;
  let typeClasses = "";
  switch (uiNotification?.type) {
    case "success":
      typeClasses = "bg-green-500";
      break;
    case "error":
      typeClasses = "bg-red-500";
      break;
    case "info":
      typeClasses = "bg-blue-500";
      break;
    default:
      typeClasses = "bg-gray-700";
  }
  const fabBaseClasses =
    "fixed bottom-8 right-8 p-5 rounded-full shadow-2xl transform focus:outline-none";
  useEffect(() => {
    const addGlobalStyles = () => {
      if (document.getElementById("group-cards-styles")) return;
      const style = document.createElement("style");
      style.id = "group-cards-styles";
      style.textContent = `
                .zoom-group-box > div > div:last-child {
                    overflow: visible !important;
                    max-height: none !important;
                }
                .zoom-groups-container {
                    align-items: flex-start !important;
                    justify-content: center !important;
                    width: 100% !important;
                }
                .zoom-group-box {
                    display: flex !important;
                    flex-direction: column !important;
                    width: 380px !important;
                    min-width: 380px !important;
                    max-width: 380px !important;
                }
                .zoom-group-box > div {
                    flex: 1 !important;
                    display: flex !important;
                    flex-direction: column !important;
                }
                .overflow-y-auto,
                .overflow-y-scroll {
                    overflow-y: visible !important;
                }
                .flex-grow {
                    flex-grow: 1 !important;
                }
                .zoom-responsive {
                    overflow-x: visible !important;
                }
                .zoom-content {
                    min-width: auto !important;
                    width: 100% !important;
                }
                `;
      document.head.appendChild(style);
    };
    addGlobalStyles();
    return () => {
      const style = document.getElementById("group-cards-styles");
      if (style) {
        document.head.removeChild(style);
      }
    };
  }, []);
  useEffect(() => {
    if (hasNotifiedMapping) return;
    if (
      window.__teamNameMapping &&
      Object.keys(window.__teamNameMapping).length > 0
    ) {
      setHasNotifiedMapping(true);
      const currentMappings = window.__teamNameMapping || {};
      const mappingsCount = Object.keys(currentMappings).length;
      const event = new CustomEvent("superstructureTeamsMappingReady", {
        detail: {
          mappings: currentMappings,
          mappingsCount: mappingsCount,
          timestamp: Date.now(),
          source: "AddTeamsGroupApp",
        },
      });
      window.dispatchEvent(event);
    }
  }, []);
  return React.createElement(
    "div",
    {
      className: "flex flex-col w-full relative text-[87.5%]",
    },
    React.createElement(NotificationPortal, null),
    React.createElement(
      "div",
      {
        className: "w-full px-4 py-4 flex flex-col md:flex-row gap-4",
      },
      React.createElement(
        "div",
        { className: "flex-1 min-w-0" },
        React.createElement(
          "label",
          { className: "block text-center text-lg font-semibold mb-2" },
          "Vyberte kategóriu",
        ),
        React.createElement(
          "select",
          {
            className:
              "w-full px-4 py-2 rounded-lg border-2 border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors",
            value: selectedCategoryId,
            onChange: handleCategorySelect,
          },
          React.createElement("option", { value: "" }, "Všetky kategórie"),
          sortedCategoryEntries.map(([id, name]) =>
            React.createElement("option", { key: id, value: id }, name),
          ),
        ),
      ),
      React.createElement(
        "div",
        { className: "flex-1 min-w-0" },
        React.createElement(
          "label",
          { className: "block text-center text-lg font-semibold mb-2" },
          "Vyberte skupinu",
        ),
        React.createElement(
          "select",
          {
            className: `w-full px-4 py-2 rounded-lg border-2 border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors duration-200 ${!selectedCategoryId ? "opacity-50" : ""}`,
            value:
              selectedGroupName ||
              (categoryGroupTypeFilter === "basic"
                ? "__basic__"
                : categoryGroupTypeFilter === "superstructure"
                  ? "__superstructure__"
                  : ""),
            onChange: handleGroupSelect,
            disabled: !selectedCategoryId,
          },
          React.createElement(
            "option",
            { value: "" },
            "Zobraziť všetky skupiny",
          ),
          React.createElement(
            "option",
            { value: "__basic__" },
            "Iba základné skupiny",
          ),
          React.createElement(
            "option",
            { value: "__superstructure__" },
            "Iba nadstavbové skupiny",
          ),
          availableGroupsForSelect.map((group, index) =>
            React.createElement(
              "option",
              { key: index, value: group.name },
              `${group.name} (${group.type})`,
            ),
          ),
        ),
      ),
      React.createElement(
        "div",
        { className: "flex-1 min-w-0" },
        React.createElement(
          "label",
          { className: "block text-center text-lg font-semibold mb-2" },
          "Vyberte tím",
        ),
        React.createElement(
          "select",
          {
            className:
              "w-full px-4 py-2 rounded-lg border-2 border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors",
            value: selectedTeamName,
            onChange: (e) => setSelectedTeamName(e.target.value),
          },
          React.createElement("option", { value: "" }, "Všetky tímy"),
          teamSelectOptions.map((name, index) =>
            React.createElement("option", { key: index, value: name }, name),
          ),
        ),
      ),
    ),
    selectedCategoryId
      ? renderSingleCategoryView()
      : React.createElement(
          "div",
          {
            className:
              "flex flex-col lg:flex-row justify-center space-x-0 lg:space-x-4 w-full px-4",
          },
          teamsWithoutGroup.length > 0 &&
            React.createElement(
              "div",
              {
                className:
                  "w-full lg:w-1/4 max-w-sm bg-white rounded-xl shadow-xl p-8 mb-6 flex-shrink-0",
              },
              React.createElement(
                "h3",
                {
                  className: "text-2xl font-semibold mb-4 text-center",
                },
                "Zoznam všetkých tímov",
              ),
              renderTeamList(teamsWithoutGroup, null, null, true),
            ),
          React.createElement(
            "div",
            {
              className: `flex-grow min-w-0 ${teamsWithoutGroup.length === 0 ? "w-full" : ""}`,
            },
            renderGroupedCategories(),
          ),
        ),
  );
};
const handleDataUpdateAndRender = (event) => {
  const userProfileData = event?.detail || null;
  const rootElement = document.getElementById("root");
  if (
    !rootElement ||
    typeof ReactDOM === "undefined" ||
    typeof React === "undefined"
  ) {
    return;
  }
  try {
    const root = ReactDOM.createRoot(rootElement);
    root.render(
      React.createElement(AddTeamsGroupApp, {
        userProfileData: userProfileData || null,
      }),
    );
  } catch (error) {
    rootElement.innerHTML = `
            <div class="text-center py-16">
                <p class="text-red-600 text-lg">Chyba pri načítaní aplikácie</p>
                <p class="text-gray-500 text-sm">${error.message}</p>
            </div>
        `;
  }
};
window.addEventListener("globalDataUpdated", handleDataUpdateAndRender);
const rootElement = document.getElementById("root");
if (
  rootElement &&
  typeof ReactDOM !== "undefined" &&
  typeof React !== "undefined"
) {
  const root = ReactDOM.createRoot(rootElement);
  root.render(
    React.createElement(AddTeamsGroupApp, {
      userProfileData: window.globalUserProfileData || null,
    }),
  );
}
