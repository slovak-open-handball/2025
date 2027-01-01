import {
  collection,
  getDocs,
  doc,
  getDoc,
  onSnapshot,
  updateDoc,
  Timestamp,
  addDoc,
  query,
  where,
  orderBy,
  deleteDoc,
} from "./firestore.js";
const { useState, useEffect, useRef } = React;
const formatMatchDateTime = (timestamp) => {
  if (!timestamp) return null;
  try {
    const date = timestamp.toDate();
    const hours = date.getHours().toString().padStart(2, "0");
    const minutes = date.getMinutes().toString().padStart(2, "0");
    return {
      time: `${hours}:${minutes}`,
      dateObj: date,
    };
  } catch (e) {
    return null;
  }
};
const formatDateHeader = (date) => {
  const days = [
    "Nedeľa",
    "Pondelok",
    "Utorok",
    "Streda",
    "Štvrtok",
    "Piatok",
    "Sobota",
  ];
  const dayName = days[date.getDay()];
  const day = date.getDate().toString().padStart(2, "0");
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const year = date.getFullYear();
  return `${dayName} ${day}. ${month}. ${year}`;
};
const ELIMINATION_COLORS = {
  backgroundColor: "#F3E8FF",
  textColor: "#6B21A5",
};
const REMOVAL_COLORS = {
  backgroundColor: "#FFEDD5",
  textColor: "#EA580C",
};
const getCategoryDrawColor = (categoryId) => {
  if (!window.categoryDrawColors || !categoryId) return "#3B82F6";
  const color = window.categoryDrawColors[categoryId];
  if (color && color !== "#3B82F6") return color;
  return "#3B82F6";
};
const getLighterColor = (color) => {
  const hex = color.replace("#", "");
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  const lighterR = Math.min(255, Math.floor(r + (255 - r) * 0.8));
  const lighterG = Math.min(255, Math.floor(g + (255 - g) * 0.8));
  const lighterB = Math.min(255, Math.floor(b + (255 - b) * 0.8));
  return `#${lighterR.toString(16).padStart(2, "0")}${lighterG.toString(16).padStart(2, "0")}${lighterB.toString(16).padStart(2, "0")}`;
};
const getGroupTypeColors = (groupName, categoryId, groupsData) => {
  let result = {
    backgroundColor: "#DCFCE7",
    textColor: "#166534",
  };
  if (!groupsData || !categoryId) return result;
  const categoryGroups = groupsData[categoryId] || [];
  const foundGroup = categoryGroups.find((g) => g.name === groupName);
  if (foundGroup) {
    if (foundGroup.type === "nadstavbová skupina") {
      result = {
        backgroundColor: "#DBEAFE",
        textColor: "#1E40AF",
      };
    } else if (foundGroup.type === "základná skupina") {
      result = {
        backgroundColor: "#DCFCE7",
        textColor: "#166534",
      };
    }
  }
  return result;
};
const isEliminationMatch = (match) => {
  if (match.isPlacementMatch) return true;
  if (
    match.matchType === "Playoff" ||
    match.matchType === "Semifinále" ||
    match.matchType === "Finále" ||
    match.matchType === "Štvrťfinále" ||
    match.matchType === "Osemfinále" ||
    (match.matchType && match.matchType.includes("finále")) ||
    (match.matchType && match.matchType.includes("miesto"))
  ) {
    return true;
  }
  return false;
};
const getMatchColors = (match, groupsData) => {
  if (isEliminationMatch(match)) {
    return ELIMINATION_COLORS;
  }
  if (match.groupName && match.categoryId) {
    return getGroupTypeColors(match.groupName, match.categoryId, groupsData);
  }
  return {
    backgroundColor: "#DCFCE7",
    textColor: "#166534",
  };
};
const getDisplayTeamName = (teamIdentifier) => {
  if (!teamIdentifier) return "???";
  if (
    window.teamManager &&
    typeof window.teamManager.getTeamNameByDisplayIdSync === "function"
  ) {
    const teamName =
      window.teamManager.getTeamNameByDisplayIdSync(teamIdentifier);
    if (teamName && teamName !== teamIdentifier) return teamName;
  }
  return teamIdentifier;
};
const resolveTeamNameViaTeamManager = async (teamIdentifier, categoryName) => {
  if (!teamIdentifier) return teamIdentifier;
  let intermediateName = teamIdentifier;
  if (
    window.teamManager &&
    typeof window.teamManager.getTeamNameByDisplayIdSync === "function"
  ) {
    try {
      const syncResult =
        window.teamManager.getTeamNameByDisplayIdSync(teamIdentifier);
      if (syncResult && syncResult !== teamIdentifier) {
        intermediateName = syncResult;
      }
    } catch (e) {}
  }
  if (
    window.matchTracker &&
    typeof window.matchTracker.getTeamNameByDisplayId === "function"
  ) {
    const shouldTryMatchTracker =
      !categoryName ||
      intermediateName.includes(categoryName) ||
      intermediateName !== teamIdentifier;
    if (shouldTryMatchTracker) {
      try {
        const asyncResult =
          await window.matchTracker.getTeamNameByDisplayId(intermediateName);
        if (
          asyncResult &&
          asyncResult !== intermediateName &&
          asyncResult !== "null"
        ) {
          return asyncResult;
        }
      } catch (e) {}
    }
  }
  if (intermediateName !== teamIdentifier) {
    return intermediateName;
  }
  return teamIdentifier;
};
const updateTeamNamesInMatches = async (
  matchesList,
  setTeamNames,
  currentTeamNames,
) => {
  if (
    !window.matchTracker ||
    typeof window.matchTracker.getTeamNameByDisplayId !== "function"
  ) {
    return;
  }
  const updatedNames = {};
  let needsUpdate = false;
  for (const match of matchesList) {
    let categoryName = match.categoryName;
    if (
      !categoryName &&
      match.categoryId &&
      window.categoriesData &&
      window.categoriesData[match.categoryId]
    ) {
      categoryName = window.categoriesData[match.categoryId];
    }
    if (!categoryName) {
      continue;
    }
    if (match.homeTeamIdentifier) {
      const currentDisplayName =
        currentTeamNames[match.homeTeamIdentifier] ||
        getDisplayTeamName(match.homeTeamIdentifier);
      if (currentDisplayName && currentDisplayName.includes(categoryName)) {
        try {
          const newName =
            await resolveTeamNameViaTeamManager(currentDisplayName);
          if (
            newName &&
            newName !== currentDisplayName &&
            newName !== updatedNames[match.homeTeamIdentifier]
          ) {
            updatedNames[match.homeTeamIdentifier] = newName;
            needsUpdate = true;
          }
        } catch (err) {}
      }
    }
    if (match.awayTeamIdentifier) {
      const currentDisplayName =
        currentTeamNames[match.awayTeamIdentifier] ||
        getDisplayTeamName(match.awayTeamIdentifier);
      if (currentDisplayName && currentDisplayName.includes(categoryName)) {
        try {
          const newName =
            await resolveTeamNameViaTeamManager(currentDisplayName);
          if (
            newName &&
            newName !== currentDisplayName &&
            newName !== updatedNames[match.awayTeamIdentifier]
          ) {
            updatedNames[match.awayTeamIdentifier] = newName;
            needsUpdate = true;
          }
        } catch (err) {}
      }
    }
  }
  if (needsUpdate) {
    setTeamNames((prev) => ({
      ...prev,
      ...updatedNames,
    }));
  }
};
const getCategoryNameById = (categoryId) => {
  if (!categoryId) return null;
  if (window.categoriesData && window.categoriesData[categoryId]) {
    return window.categoriesData[categoryId];
  }
  if (window.categoriesList) {
    const found = window.categoriesList.find((cat) => cat.id === categoryId);
    if (found) return found.name;
  }
  return null;
};
const loadTeamMembers = async (
  teamName,
  categoryName,
  onUpdate,
  onMappedName,
) => {
  if (!window.db || !teamName || !categoryName) {
    if (onUpdate) onUpdate([]);
    if (onMappedName) onMappedName(teamName);
    return () => {};
  }
  let actualTeamName = teamName;
  if (
    window.matchTracker &&
    typeof window.matchTracker.getTeamNameByDisplayId === "function"
  ) {
    try {
      const convertedName = await resolveTeamNameViaTeamManager(teamName);
      if (convertedName && convertedName !== teamName) {
        actualTeamName = convertedName;
        if (onMappedName) {
          onMappedName(actualTeamName);
        }
      } else {
        if (onMappedName) {
          onMappedName(teamName);
        }
      }
    } catch (err) {
      if (onMappedName) {
        onMappedName(teamName);
      }
    }
  } else {
    if (onMappedName) {
      onMappedName(teamName);
    }
  }
  const usersRef = collection(window.db, "users");
  const unsubscribe = onSnapshot(
    usersRef,
    (usersSnapshot) => {
      for (const userDoc of usersSnapshot.docs) {
        const userId = userDoc.id;
        const userData = userDoc.data();
        const teams = userData.teams || {};
        for (const [categoryKey, teamsArray] of Object.entries(teams)) {
          if (categoryKey !== categoryName) continue;
          const foundTeam = (teamsArray || []).find(
            (t) => t.teamName === actualTeamName,
          );
          if (foundTeam) {
            const members = [];
            if (
              foundTeam.playerDetails &&
              Array.isArray(foundTeam.playerDetails)
            ) {
              foundTeam.playerDetails.forEach((player, idx) => {
                members.push({
                  type: "Hráč",
                  firstName: player.firstName || "",
                  lastName: player.lastName || "",
                  jerseyNumber: player.jerseyNumber || "",
                  jerseyNumber2: player.jerseyNumber2 || "",
                  registrationNumber: player.registrationNumber || "",
                  userId: userId,
                  originalIndex: idx,
                });
              });
            }
            if (
              foundTeam.menTeamMemberDetails &&
              Array.isArray(foundTeam.menTeamMemberDetails)
            ) {
              foundTeam.menTeamMemberDetails.forEach((member, idx) => {
                members.push({
                  type: "Člen RT (muž)",
                  firstName: member.firstName || "",
                  lastName: member.lastName || "",
                  jerseyNumber: "",
                  registrationNumber: member.registrationNumber || "",
                  userId: userId,
                  originalIndex: idx,
                });
              });
            }
            if (
              foundTeam.womenTeamMemberDetails &&
              Array.isArray(foundTeam.womenTeamMemberDetails)
            ) {
              foundTeam.womenTeamMemberDetails.forEach((member, idx) => {
                members.push({
                  type: "Člen RT (žena)",
                  firstName: member.firstName || "",
                  lastName: member.lastName || "",
                  jerseyNumber: "",
                  registrationNumber: member.registrationNumber || "",
                  userId: userId,
                  originalIndex: idx,
                });
              });
            }
            if (
              foundTeam.driverDetailsMale &&
              Array.isArray(foundTeam.driverDetailsMale)
            ) {
              foundTeam.driverDetailsMale.forEach((driver, idx) => {
                members.push({
                  type: "Šofér (muž)",
                  firstName: driver.firstName || "",
                  lastName: driver.lastName || "",
                  jerseyNumber: "",
                  registrationNumber: driver.registrationNumber || "",
                  userId: userId,
                  originalIndex: idx,
                });
              });
            }
            if (
              foundTeam.driverDetailsFemale &&
              Array.isArray(foundTeam.driverDetailsFemale)
            ) {
              foundTeam.driverDetailsFemale.forEach((driver, idx) => {
                members.push({
                  type: "Šofér (žena)",
                  firstName: driver.firstName || "",
                  lastName: driver.lastName || "",
                  jerseyNumber: "",
                  registrationNumber: driver.registrationNumber || "",
                  userId: userId,
                  originalIndex: idx,
                });
              });
            }
            if (onUpdate) onUpdate(members);
            return;
          }
        }
      }
      if (onUpdate) onUpdate([]);
    },
    (error) => {
      if (onUpdate) onUpdate([]);
    },
  );
  return unsubscribe;
};
const ExclusionTimer = ({
  member,
  matchId,
  teamType,
  exclusionDuration,
  matchTimerRef,
  match,
}) => {
  const [exclusionEndTimeSeconds, setExclusionEndTimeSeconds] = useState(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isExcluded, setIsExcluded] = useState(false);
  const [currentMatchTime, setCurrentMatchTime] = useState(0);
  const [periodDurationSec, setPeriodDurationSec] = useState(0);
  const memberRef = useRef(member);
  useEffect(() => {
    memberRef.current = member;
  }, [member]);
  useEffect(() => {
    if (matchTimerRef?.current) {
      const timer = matchTimerRef.current;
      if (timer.getPeriodDuration) {
        setPeriodDurationSec(timer.getPeriodDuration());
      }
    } else if (match?.periodDuration) {
      setPeriodDurationSec(match.periodDuration * 60);
    } else if (match?.categoryId && window.categoriesData) {
      const categoryId = match.categoryId;
      if (window.categorySettings && window.categorySettings[categoryId]) {
        setPeriodDurationSec(
          window.categorySettings[categoryId].periodDuration * 60,
        );
      }
    }
  }, [matchTimerRef, match]);
  useEffect(() => {
    const updateMatchTime = () => {
      let totalTime = 0;
      if (matchTimerRef?.current) {
        const timer = matchTimerRef.current;
        if (timer.getTotalTime) {
          totalTime = timer.getTotalTime();
        } else if (timer.getPeriodTime) {
          const periodTime = timer.getPeriodTime();
          const currentPeriod = timer.getCurrentPeriod
            ? timer.getCurrentPeriod()
            : 1;
          totalTime = (currentPeriod - 1) * periodDurationSec + periodTime;
        }
      }
      if (totalTime === 0 && match) {
        if (match.manualTimeOffset) {
          totalTime = match.manualTimeOffset;
        }
        if (match.currentPeriod && match.currentPeriod > 1) {
          totalTime =
            (match.currentPeriod - 1) * periodDurationSec +
            (match.manualTimeOffset || 0);
        }
      }
      setCurrentMatchTime(totalTime);
    };
    updateMatchTime();
    const interval = setInterval(updateMatchTime, 100);
    if (window.db && matchId) {
      const matchRef = doc(window.db, "matches", matchId);
      const unsubscribe = onSnapshot(matchRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data.manualTimeOffset !== undefined) {
            updateMatchTime();
          }
        }
      });
      return () => {
        clearInterval(interval);
        unsubscribe();
      };
    }
    return () => clearInterval(interval);
  }, [matchTimerRef, match, matchId, periodDurationSec]);
  useEffect(() => {
    if (!window.db || !matchId || !member) return;
    const eventsRef = collection(window.db, "matchEvents");
    const q = query(eventsRef, where("matchId", "==", matchId));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      let latestExclusion = null;
      let latestReentry = null;
      let targetTypeKey = member.dbArrayName;
      let targetIndex = member.originalIndex;
      if (!targetTypeKey) {
        if (member.type === "Hráč") targetTypeKey = "playerDetails";
        else if (member.type === "Člen RT (muž)")
          targetTypeKey = "menTeamMemberDetails";
        else if (member.type === "Člen RT (žena)")
          targetTypeKey = "womenTeamMemberDetails";
        targetIndex =
          member.originalIndex !== undefined ? member.originalIndex : 0;
      }
      snapshot.forEach((doc) => {
        const event = doc.data();
        if (
          event.team === teamType &&
          event.memberTypeKey === targetTypeKey &&
          event.memberIndex === targetIndex
        ) {
          if (event.eventType === "exclusion") {
            if (
              !latestExclusion ||
              (event.totalTime || 0) > (latestExclusion.totalTime || 0)
            ) {
              latestExclusion = {
                totalTime: event.totalTime || 0,
                period: event.period || 1,
                docId: doc.id,
              };
            }
          } else if (event.eventType === "reentry") {
            if (
              !latestReentry ||
              (event.totalTime || 0) > (latestReentry.totalTime || 0)
            ) {
              latestReentry = {
                totalTime: event.totalTime || 0,
                docId: doc.id,
              };
            }
          }
        }
      });
      if (
        latestExclusion &&
        (!latestReentry || latestReentry.totalTime < latestExclusion.totalTime)
      ) {
        const exclusionStart = latestExclusion.totalTime;
        const exclusionEnd = exclusionStart + exclusionDuration * 60;
        setExclusionEndTimeSeconds(exclusionEnd);
        setIsExcluded(true);
      } else {
        setIsExcluded(false);
        setExclusionEndTimeSeconds(null);
      }
    });
    return () => unsubscribe();
  }, [matchId, teamType, member, exclusionDuration]);
  useEffect(() => {
    if (!isExcluded || exclusionEndTimeSeconds === null) {
      setRemainingSeconds(0);
      return;
    }
    const remaining = Math.max(0, exclusionEndTimeSeconds - currentMatchTime);
    setRemainingSeconds(remaining);
  }, [currentMatchTime, isExcluded, exclusionEndTimeSeconds]);
  if (!isExcluded || remainingSeconds <= 0) return null;
  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const timeDisplay =
    mins > 0 ? `${mins}:${secs.toString().padStart(2, "0")}` : `${secs}s`;
  return React.createElement(
    "div",
    {
      className:
        "mt-1 text-xs text-orange-600 bg-orange-50 rounded px-2 py-0.5 inline-block",
    },
    React.createElement("i", {
      className: "fa-solid fa-hourglass-half mr-1",
    }),
    `Zostáva: ${timeDisplay}`,
  );
};
const TeamMembersList = ({
  teamName,
  categoryName,
  teamType,
  timerRef,
  onMappedNameUpdate,
  matchId,
  periodDuration: propPeriodDuration,
  blueCardSuspensions: propBlueCardSuspensions,
  activeJerseyColor,
  onJerseyColorChange,
  jerseyColors,
}) => {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [mappedName, setMappedName] = useState(teamName);
  const [membersStats, setMembersStats] = useState({});
  const [exclusionDuration, setExclusionDuration] = useState(2);
  const [matchData, setMatchData] = useState(null);
  const [excludedMembers, setExcludedMembers] = useState({});
  const [currentTotalTime, setCurrentTotalTime] = useState(0);
  const [periodLengthSeconds, setPeriodLengthSeconds] = useState(0);
  const matchDataRef = useRef(matchData);
  const timerIntervalRef = useRef(null);
  const [rosterRemovals, setRosterRemovals] = useState({});
  const [matchStatus, setMatchStatusLocal] = useState(null);
  useEffect(() => {
    if (!window.db || !matchId) return;
    const removalsRef = collection(window.db, "matchEvents");
    const q = query(
      removalsRef,
      where("matchId", "==", matchId),
      where("eventType", "==", "roster_removal"),
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const removals = {};
      snapshot.forEach((doc) => {
        const event = doc.data();
        if (
          event.userId &&
          event.memberTypeKey &&
          event.memberIndex !== undefined
        ) {
          const key = `${event.userId}_${event.memberTypeKey}_${event.memberIndex}`;
          removals[key] = {
            isRemoved: true,
            eventId: doc.id,
            removedAt: event.totalTime || 0,
          };
        }
      });
      setRosterRemovals(removals);
    });
    return () => unsubscribe();
  }, [matchId]);
  useEffect(() => {
    if (!window.db || !matchId) return;
    const matchRef = doc(window.db, "matches", matchId);
    const unsubscribe = onSnapshot(matchRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setMatchData(data);
        if (data.status) {
          setMatchStatusLocal(data.status);
        }
        if (propPeriodDuration) {
          setPeriodLengthSeconds(propPeriodDuration * 60);
        } else if (data.periodDuration) {
          setPeriodLengthSeconds(data.periodDuration * 60);
        } else {
          const categoryId = data.categoryId;
          if (
            categoryId &&
            window.categorySettings &&
            window.categorySettings[categoryId]
          ) {
            const periodDuration =
              window.categorySettings[categoryId].periodDuration || 20;
            setPeriodLengthSeconds(periodDuration * 60);
          }
        }
      }
    });
    return () => unsubscribe();
  }, [matchId, propPeriodDuration]);
  useEffect(() => {
    matchDataRef.current = matchData;
  }, [matchData]);
  useEffect(() => {
    const updateGameTime = () => {
      const currentMatchData = matchDataRef.current;
      if (!currentMatchData) {
        return;
      }
      const periodLength = periodLengthSeconds;
      if (periodLength === 0) {
        return;
      }
      const currentPeriod = currentMatchData.currentPeriod || 1;
      let currentPeriodTime = currentMatchData.manualTimeOffset || 0;
      if (
        currentMatchData.status === "in-progress" &&
        currentMatchData.startedAt
      ) {
        const elapsed = Math.floor(
          (Date.now() - currentMatchData.startedAt.toDate().getTime()) / 1000,
        );
        currentPeriodTime = (currentMatchData.manualTimeOffset || 0) + elapsed;
        if (currentPeriodTime > periodLength) {
          currentPeriodTime = periodLength;
        }
      }
      const totalGameTime =
        (currentPeriod - 1) * periodLength + currentPeriodTime;
      setCurrentTotalTime((prev) => {
        if (Math.abs(prev - totalGameTime) >= 0.5) {
          return totalGameTime;
        }
        return prev;
      });
    };
    updateGameTime();
    const interval = setInterval(updateGameTime, 200);
    timerIntervalRef.current = interval;
    return () => {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    };
  }, [matchId, periodLengthSeconds]);
  useEffect(() => {
    const loadExclusionSettings = async () => {
      if (!window.db || !matchId) return;
      try {
        const matchRef = doc(window.db, "matches", matchId);
        const matchSnap = await getDoc(matchRef);
        if (matchSnap.exists()) {
          const matchData = matchSnap.data();
          const categoryId = matchData.categoryId;
          if (categoryId) {
            const settingsRef = doc(window.db, "settings", "categories");
            const settingsSnap = await getDoc(settingsRef);
            if (settingsSnap.exists()) {
              const categoryData = settingsSnap.data()[categoryId];
              if (categoryData && categoryData.exclusionTime) {
                setExclusionDuration(categoryData.exclusionTime);
              }
            }
          }
        }
      } catch (err) {}
    };
    loadExclusionSettings();
  }, [matchId]);
  useEffect(() => {
    if (!window.db || !matchId || members.length === 0) {
      return;
    }
    const eventsRef = collection(window.db, "matchEvents");
    const q = query(eventsRef, where("matchId", "==", matchId));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const excluded = {};
      const currentMatchData = matchDataRef.current;
      const periodLength =
        periodLengthSeconds || currentMatchData?.periodDuration * 60 || 1200;
      const currentPeriod = currentMatchData?.currentPeriod || 1;
      members.forEach((member) => {
        const uniqueKey = `${member.type}_${member.originalIndex}`;
        let targetTypeKey = member.dbArrayName;
        let targetIndex = member.originalIndex;
        if (!targetTypeKey) {
          if (member.type === "Hráč") targetTypeKey = "playerDetails";
          else if (member.type === "Člen RT (muž)")
            targetTypeKey = "menTeamMemberDetails";
          else if (member.type === "Člen RT (žena)")
            targetTypeKey = "womenTeamMemberDetails";
          targetIndex =
            member.originalIndex !== undefined ? member.originalIndex : 0;
        }
        const exclusions = [];
        snapshot.forEach((doc) => {
          const event = doc.data();
          if (
            event.team === teamType &&
            event.memberTypeKey === targetTypeKey &&
            event.memberIndex === targetIndex &&
            event.eventType === "exclusion"
          ) {
            const exclusionTotalTime = event.totalTime || 0;
            let exclusionPeriod = event.period || 1;
            if (!event.period && periodLength > 0) {
              exclusionPeriod =
                Math.floor(exclusionTotalTime / periodLength) + 1;
            }
            exclusions.push({
              totalTime: exclusionTotalTime,
              period: exclusionPeriod,
              docId: doc.id,
            });
          }
        });
        exclusions.sort((a, b) => a.totalTime - b.totalTime);
        if (exclusions.length === 0) {
          excluded[uniqueKey] = {
            isExcluded: false,
            remainingSeconds: 0,
            endTotalTime: 0,
          };
          return;
        }
        let totalPenaltyEndTotalTime = 0;
        const penaltyDurationSec = exclusionDuration * 60;
        for (let i = 0; i < exclusions.length; i++) {
          const exclusion = exclusions[i];
          const exclusionStartTotalTime = exclusion.totalTime;
          if (exclusionStartTotalTime >= totalPenaltyEndTotalTime) {
            totalPenaltyEndTotalTime =
              exclusionStartTotalTime + penaltyDurationSec;
          } else {
            totalPenaltyEndTotalTime =
              totalPenaltyEndTotalTime + penaltyDurationSec;
          }
        }
        const isCurrentlyExcluded = currentTotalTime < totalPenaltyEndTotalTime;
        if (isCurrentlyExcluded) {
          const remainingTotalSeconds = Math.max(
            0,
            Math.ceil(totalPenaltyEndTotalTime - currentTotalTime),
          );
          excluded[uniqueKey] = {
            isExcluded: true,
            remainingSeconds: remainingTotalSeconds,
            endTotalTime: totalPenaltyEndTotalTime,
            exclusionCount: exclusions.length,
          };
        } else {
          excluded[uniqueKey] = {
            isExcluded: false,
            remainingSeconds: 0,
            endTotalTime: 0,
          };
        }
      });
      setExcludedMembers(excluded);
    });
    return () => unsubscribe();
  }, [
    matchId,
    teamType,
    members,
    exclusionDuration,
    currentTotalTime,
    periodLengthSeconds,
    matchDataRef.current?.currentPeriod,
  ]);
  useEffect(() => {
    setLoading(true);
    setError(null);
    if (!teamName || !categoryName) {
      setLoading(false);
      return;
    }
    const handleMembersUpdate = (updatedMembers) => {
      const filteredMembers = updatedMembers.filter(
        (m) =>
          m.type === "Hráč" ||
          m.type === "Člen RT (muž)" ||
          m.type === "Člen RT (žena)",
      );
      const rtMembers = filteredMembers.filter((m) => m.type !== "Hráč");
      const players = filteredMembers.filter((m) => m.type === "Hráč");
      const sortedMembers = [...rtMembers, ...players];
      const membersWithOriginalIndex = sortedMembers.map(
        (member, displayIdx) => {
          let originalIndex =
            member.originalIndex !== undefined
              ? member.originalIndex
              : displayIdx;
          return {
            ...member,
            jerseyNumber: member.jerseyNumber || "",
            jerseyNumber2: member.jerseyNumber2 || "",
            originalIndex: originalIndex,
            dbArrayName:
              member.type === "Hráč"
                ? "playerDetails"
                : member.type === "Člen RT (muž)"
                  ? "menTeamMemberDetails"
                  : "womenTeamMemberDetails",
            userId: member.userId || null,
          };
        },
      );
      setMembers(membersWithOriginalIndex);
      setLoading(false);
      if (
        membersWithOriginalIndex.length > 0 &&
        onMappedNameUpdate &&
        typeof onMappedNameUpdate === "function"
      ) {
        onMappedNameUpdate(mappedName);
      }
    };
    const handleMappedName = (newMappedName) => {
      if (newMappedName !== mappedName) {
        setMappedName(newMappedName);
        if (onMappedNameUpdate && typeof onMappedNameUpdate === "function") {
          onMappedNameUpdate(newMappedName);
        }
      }
    };
    const unsubscribe = loadTeamMembers(
      teamName,
      categoryName,
      handleMembersUpdate,
      handleMappedName,
    );
    const timeoutId = setTimeout(() => setLoading(false), 5000);
    return () => {
      clearTimeout(timeoutId);
      if (unsubscribe && typeof unsubscribe === "function") unsubscribe();
    };
  }, [teamName, categoryName]);
  useEffect(() => {
    if (!window.db || !matchId) return;
    const eventsRef = collection(window.db, "matchEvents");
    const q = query(eventsRef, where("matchId", "==", matchId));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const newStats = {};
      members.forEach((member, idx) => {
        const memberKey = `${member.type}_${member.originalIndex}`;
        newStats[memberKey] = {
          goals: 0,
          convertedPenalties: 0,
          missedPenalties: 0,
          yellowCards: 0,
          redCards: 0,
          blueCards: 0,
          exclusions: 0,
          dbArrayName: member.dbArrayName,
          dbIndex: member.originalIndex,
          name: `${member.firstName} ${member.lastName}`.trim(),
          jerseyNumber: member.jerseyNumber || "",
          memberType: member.type,
        };
      });
      snapshot.forEach((doc) => {
        const event = doc.data();
        if (event.team !== teamType) return;
        let foundMemberKey = null;
        for (const [memberKey, stat] of Object.entries(newStats)) {
          if (
            stat.dbArrayName === event.memberTypeKey &&
            stat.dbIndex === event.memberIndex
          ) {
            foundMemberKey = memberKey;
            break;
          }
        }
        if (!foundMemberKey) return;
        const stat = newStats[foundMemberKey];
        switch (event.eventType) {
          case "goal":
            stat.goals++;
            if (event.eventSubtype === "converted_penalty") {
              stat.convertedPenalties++;
            }
            break;
          case "penalty":
            stat.missedPenalties++;
            break;
          case "card":
            if (event.eventSubtype === "yellow") stat.yellowCards++;
            else if (event.eventSubtype === "red") stat.redCards++;
            else if (event.eventSubtype === "blue") stat.blueCards++;
            break;
          case "exclusion":
            stat.exclusions++;
            break;
        }
      });
      setMembersStats(newStats);
    });
    return () => unsubscribe();
  }, [matchId, teamType, members]);
  const isPlayerSuspendedByBlueCard = (member) => {
    const suspensions = propBlueCardSuspensions || window.blueCardSuspensions;
    if (!suspensions) return false;
    const userId = member.userId;
    const dbArrayName =
      member.dbArrayName ||
      (member.type === "Hráč"
        ? "playerDetails"
        : member.type === "Člen RT (muž)"
          ? "menTeamMemberDetails"
          : "womenTeamMemberDetails");
    const originalIndex =
      member.originalIndex !== undefined ? member.originalIndex : 0;
    if (!userId) {
      return false;
    }
    const playerKey = `${userId}_${dbArrayName}_${originalIndex}`;
    const suspension = suspensions[playerKey];
    if (suspension && suspension.isExcludedByBlueCard) {
      return true;
    }
    return false;
  };
  const isPlayerRemovedFromRoster = (member, matchId, removals) => {
    if (!removals || !matchId) return false;
    const userId = member.userId;
    const dbArrayName =
      member.dbArrayName ||
      (member.type === "Hráč"
        ? "playerDetails"
        : member.type === "Člen RT (muž)"
          ? "menTeamMemberDetails"
          : "womenTeamMemberDetails");
    const originalIndex =
      member.originalIndex !== undefined ? member.originalIndex : 0;
    if (!userId) return false;
    const memberKey = `${userId}_${dbArrayName}_${originalIndex}`;
    const removal = removals[memberKey];
    if (removal && removal.isRemoved) {
      return true;
    }
    return false;
  };
  const getMemberIcon = (memberType) => {
    if (memberType === "Hráč") {
      return React.createElement("i", {
        className: "fa-solid fa-user text-gray-500 mr-2",
        style: {
          width: "16px",
        },
      });
    } else if (memberType === "Člen RT (muž)") {
      return React.createElement("i", {
        className: "fa-solid fa-user-tie text-blue-500 mr-2",
        style: {
          width: "16px",
        },
      });
    } else if (memberType === "Člen RT (žena)") {
      return React.createElement("i", {
        className: "fa-solid fa-user-tie text-red-500 mr-2",
        style: {
          width: "16px",
        },
      });
    }
    return React.createElement("i", {
      className: "fa-solid fa-user text-gray-500 mr-2",
      style: {
        width: "16px",
      },
    });
  };
  const getMemberStats = (member) => {
    const memberKey = `${member.type}_${member.originalIndex}`;
    const stats = membersStats[memberKey];
    if (!stats) {
      return {
        goals: 0,
        convertedPenalties: 0,
        missedPenalties: 0,
        yellowCards: 0,
        redCards: 0,
        blueCards: 0,
        exclusions: 0,
      };
    }
    return stats;
  };
  const handleMemberClick = async (member) => {
    if (!timerRef) {
      return;
    }
    const isSuspendedByBlue = isPlayerSuspendedByBlueCard(member);
    if (isSuspendedByBlue) {
      return;
    }
    if (getMemberStats(member)?.blueCards > 0) {
      return;
    }
    const timerCurrent = timerRef.current;
    let selectedActionsSet = new Set();
    if (timerCurrent && typeof timerCurrent.getSelectedActions === "function") {
      const actions = timerCurrent.getSelectedActions();
      if (actions && actions.size > 0) {
        selectedActionsSet = actions;
      }
    } else if (
      timerCurrent &&
      typeof timerCurrent.getSelectedAction === "function"
    ) {
      const action = timerCurrent.getSelectedAction();
      if (action) {
        selectedActionsSet.add(action);
      }
    } else if (typeof timerRef.getSelectedAction === "function") {
      const action = timerRef.getSelectedAction();
      if (action) {
        selectedActionsSet.add(action);
      }
    }
    if (selectedActionsSet.size === 0 && matchStatus === "scheduled") {
      const isRemoved = isPlayerRemovedFromRoster(
        member,
        matchId,
        rosterRemovals,
      );
      if (isRemoved) {
        const memberKey = `${member.userId}_${member.dbArrayName}_${member.originalIndex}`;
        const removalEvent = rosterRemovals[memberKey];
        if (removalEvent && removalEvent.eventId && window.db) {
          try {
            const eventRef = doc(
              window.db,
              "matchEvents",
              removalEvent.eventId,
            );
            await deleteDoc(eventRef);
          } catch (err) {}
        }
      } else {
        if (window.db && matchId) {
          try {
            const eventData = {
              matchId: matchId,
              totalTime: 0,
              periodTime: 0,
              period: 1,
              eventType: "roster_removal",
              eventSubtype: null,
              team: teamType,
              memberType: member.type,
              memberTypeKey: member.dbArrayName,
              memberIndex: member.originalIndex,
              userId: member.userId,
              categoryName: categoryName,
              createdAt: Timestamp.now(),
              timestamp: Timestamp.now(),
            };
            const eventsRef = collection(window.db, "matchEvents");
            await addDoc(eventsRef, eventData);
          } catch (err) {}
        }
      }
      return;
    }
    if (selectedActionsSet.has("goal") && member.type !== "Hráč") {
      return;
    }
    if (selectedActionsSet.has("7m") && member.type !== "Hráč") {
      return;
    }
    const uniqueKey = `${member.type}_${member.originalIndex}`;
    const exclusionInfo = excludedMembers[uniqueKey];
    if (exclusionInfo && exclusionInfo.isExcluded) {
      if (selectedActionsSet.has("goal")) {
        return;
      }
      if (selectedActionsSet.has("7m")) {
        return;
      }
    }
    if (selectedActionsSet.size === 0) {
      return;
    }
    const memberForSave = {
      type: member.type,
      name: `${member.firstName} ${member.lastName}`.trim(),
      index: member.originalIndex,
      typeKey: member.dbArrayName,
    };
    let success = false;
    if (timerCurrent && typeof timerCurrent.saveMatchEvent === "function") {
      success = await timerCurrent.saveMatchEvent(teamType, memberForSave);
    } else if (typeof timerRef.saveMatchEvent === "function") {
      success = await timerRef.saveMatchEvent(teamType, memberForSave);
    }
  };
  if (loading) {
    return React.createElement(
      "div",
      {
        className: "bg-white rounded-lg border border-gray-200 p-4 h-full",
      },
      React.createElement(
        "div",
        {
          className: "text-center py-4",
        },
        React.createElement("div", {
          className:
            "animate-spin rounded-full h-6 w-6 border-b-2 border-gray-400 mx-auto",
        }),
        React.createElement(
          "p",
          {
            className: "text-xs text-gray-400 mt-2",
          },
          "Načítavam členov...",
        ),
      ),
    );
  }
  if (error) {
    return React.createElement(
      "div",
      {
        className: "bg-white rounded-lg border border-gray-200 p-4 h-full",
      },
      React.createElement(
        "div",
        {
          className: "text-center py-4 text-red-500 text-sm",
        },
        "Nepodarilo sa načítať členov tímu",
      ),
    );
  }
  const displayTeamName = mappedName !== teamName ? mappedName : teamName;
  const showStatsColumns =
    !matchStatus || matchStatus === "scheduled" || matchStatus === "completed";
  const sortedPlayers = [...members.filter((m) => m.type === "Hráč")].sort(
    (a, b) => {
      const aNum =
        parseInt(
          activeJerseyColor === "home" ? a.jerseyNumber : a.jerseyNumber2,
        ) || 999;
      const bNum =
        parseInt(
          activeJerseyColor === "home" ? b.jerseyNumber : b.jerseyNumber2,
        ) || 999;
      return aNum - bNum;
    },
  );
  const rtMembers = members.filter((m) => m.type !== "Hráč");
  const allMembersSorted = [...sortedPlayers, ...rtMembers];
  const isMatchInProgress =
    matchStatus === "in-progress" || matchStatus === "paused";
  const showMemberGrid = matchStatus === "scheduled" || isMatchInProgress;
  const renderMemberGridButton = (member, idx) => {
    const jerseyDisplay =
      activeJerseyColor === "home"
        ? member.jerseyNumber || ""
        : member.jerseyNumber2 || "";
    const isRtMember = member.type !== "Hráč";
    const isRemovedFromRoster = isPlayerRemovedFromRoster(
      member,
      matchId,
      rosterRemovals,
    );
    const isSuspendedByBlue = isPlayerSuspendedByBlueCard(member);
    const uniqueKey = `${member.type}_${member.originalIndex}`;
    const exclusionInfo = excludedMembers[uniqueKey];
    const isExcludedNormally =
      matchStatus !== "completed" &&
      exclusionInfo?.isExcluded === true &&
      (exclusionInfo?.remainingSeconds || 0) > 0;
    const hasBlueCardThisMatch = getMemberStats(member)?.blueCards > 0;
    let isClickable = !isSuspendedByBlue && !hasBlueCardThisMatch;
    if (isRemovedFromRoster) {
      isClickable = matchStatus === "scheduled" && !hasBlueCardThisMatch;
    } else {
      isClickable = matchStatus !== "completed" && !hasBlueCardThisMatch;
    }
    const stateBgClass = hasBlueCardThisMatch || isSuspendedByBlue
      ? "bg-blue-100 cursor-not-allowed"
      : isRemovedFromRoster || isExcludedNormally
        ? "bg-orange-100"
        : "bg-white hover:bg-gray-50 cursor-pointer";
    const remainingSeconds = exclusionInfo?.remainingSeconds || 0;
    const exclMins = Math.floor(remainingSeconds / 60);
    const exclSecs = remainingSeconds % 60;
    const exclusionTimeDisplay =
      exclMins > 0
        ? `${exclMins}:${exclSecs.toString().padStart(2, "0")}`
        : `0:${exclSecs.toString().padStart(2, "0")}`;
    return React.createElement(
      "button",
      {
        key: `member-grid-${idx}`,
        onClick: () => {
          if (isRemovedFromRoster && matchStatus === "scheduled") {
            handleMemberClick(member);
          } else if (isClickable && !isRemovedFromRoster) {
            handleMemberClick(member);
          }
        },
        className: `flex flex-col items-center justify-center gap-0.5 px-1 py-2 border rounded-lg transition-colors border-gray-200 w-full ${stateBgClass}`,
        style: { position: "relative" },
      },
      jerseyDisplay
        ? React.createElement(
            "span",
            {
              className:
                "text-2xl font-bold font-mono text-gray-800 leading-none",
            },
            jerseyDisplay,
          )
        : null,
      React.createElement(
        "span",
        isRtMember
          ? {
              className: "font-bold text-gray-800 leading-none",
              style: { fontSize: "12px" },
            }
          : {
              className: "text-gray-600 text-center leading-tight",
              style: { fontSize: "6px" },
            },
        member.firstName || "",
      ),
      React.createElement(
        "span",
        isRtMember
          ? {
              className: "font-bold text-gray-800 leading-none",
              style: { fontSize: "12px" },
            }
          : {
              className: "text-gray-600 text-center leading-tight",
              style: { fontSize: "6px" },
            },
        member.lastName || "",
      ),
      isExcludedNormally &&
        React.createElement(
          "span",
          {
            style: {
              position: "absolute",
              top: "4px",
              right: "4px",
              backgroundColor: "#ea580c",
              color: "#ffffff",
              fontSize: "8px",
              fontWeight: "700",
              padding: "0.8px 4.8px",
              borderRadius: "9999px",
              lineHeight: "1.2",
            },
          },
          exclusionTimeDisplay,
        ),
    );
  };
  return React.createElement(
    "div",
    {
      className:
        "bg-white rounded-lg border border-gray-200 overflow-hidden h-full",
    },
    React.createElement(
      "div",
      {
        className:
          "bg-gray-50 px-3 sm:px-4 py-1 border-b border-gray-200 flex items-center justify-between gap-2",
      },
      React.createElement(
        "div",
        null,
        React.createElement(
          "h3",
          {
            className: "font-semibold text-gray-800 text-xs sm:text-sm",
            style:
              isMatchInProgress || matchStatus === "scheduled"
                ? { fontSize: "7px" }
                : undefined,
          },
          displayTeamName,
        ),
        React.createElement(
          "p",
          {
            className: "text-[10px] sm:text-xs text-gray-500",
            style:
              isMatchInProgress || matchStatus === "scheduled"
                ? { fontSize: "7px" }
                : undefined,
          },
          "Spolu: " + members.length + " členov",
        ),
      ),
      (jerseyColors?.home || jerseyColors?.away) &&
        (matchStatus === "scheduled"
          ? React.createElement(
              "div",
              {
                className:
                  "flex flex-col items-center gap-1 bg-white border border-gray-300 rounded-lg p-1",
              },
              jerseyColors.home &&
                React.createElement(
                  "button",
                  {
                    onClick: () => onJerseyColorChange("home"),
                    className: `px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${activeJerseyColor === "home" ? "bg-blue-500 text-white" : "text-gray-600 hover:bg-gray-100"}`,
                    title: `Farba dresov 1: ${jerseyColors.home}`,
                  },
                  jerseyColors.home,
                ),
              jerseyColors.away &&
                React.createElement(
                  "button",
                  {
                    onClick: () => onJerseyColorChange("away"),
                    className: `px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${activeJerseyColor === "away" ? "bg-blue-500 text-white" : "text-gray-600 hover:bg-gray-100"}`,
                    title: `Farba dresov 2: ${jerseyColors.away}`,
                  },
                  jerseyColors.away,
                ),
            )
          : React.createElement(
              "div",
              {
                className:
                  "flex items-center gap-1 bg-white border border-gray-300 rounded-full px-2 py-0.5",
                title:
                  activeJerseyColor === "home"
                    ? `Farba dresov 1: ${jerseyColors.home}`
                    : `Farba dresov 2: ${jerseyColors.away}`,
              },
              React.createElement("i", {
                className: "fa-solid fa-shirt text-gray-500 text-[10px]",
              }),
              React.createElement(
                "span",
                {
                  className: "text-[10px] sm:text-xs font-medium text-gray-700",
                  style: isMatchInProgress ? { fontSize: "7px" } : undefined,
                },
                activeJerseyColor === "home"
                  ? jerseyColors.home || "0"
                  : jerseyColors.away || "0",
              ),
            )),
    ),
    !showMemberGrid && React.createElement(
      "div",
      {
        className: "overflow-x-auto",
      },
      React.createElement(
        "table",
        {
          className: "min-w-full text-[11px] sm:text-xs",
        },
        React.createElement(
          "thead",
          {
            className: "bg-gray-100 sticky top-0",
          },
          React.createElement(
            "tr",
            {
              className: "border-b border-gray-200",
            },
            React.createElement(
              "th",
              {
                className:
                  "px-2 py-2 text-left text-xs font-medium text-gray-500",
                style: {
                  width: "30px",
                },
              },
              "",
            ),
            React.createElement(
              "th",
              {
                className:
                  "px-2 py-2 text-left text-xs font-medium text-gray-500",
                style: {
                  width: "45px",
                },
              },
              React.createElement("i", {
                className: "fa-solid fa-shirt text-gray-400 text-xs",
              }),
            ),
            React.createElement(
              "th",
              {
                className:
                  "px-2 py-2 text-left text-xs font-medium text-gray-500",
              },
              "Meno a priezvisko",
            ),
            showStatsColumns
              ? [
                  React.createElement(
                    "th",
                    {
                      className:
                        "px-2 py-2 text-center text-xs font-medium text-gray-500",
                      style: {
                        width: "45px",
                      },
                    },
                    React.createElement(
                      "div",
                      {
                        className: "flex flex-col items-center",
                      },
                      React.createElement("i", {
                        className: "fa-solid fa-futbol text-green-600 text-sm",
                      }),
                      React.createElement(
                        "span",
                        {
                          className: "text-xs mt-0.5",
                        },
                        "Gól",
                      ),
                    ),
                  ),
                  React.createElement(
                    "th",
                    {
                      className:
                        "px-2 py-2 text-center text-xs font-medium text-gray-500",
                      style: {
                        width: "55px",
                      },
                    },
                    React.createElement(
                      "div",
                      {
                        className: "flex flex-col items-center",
                      },
                      React.createElement("i", {
                        className: "fa-solid fa-futbol text-teal-500 text-sm",
                      }),
                      React.createElement(
                        "span",
                        {
                          className: "text-xs mt-0.5",
                        },
                        "7m",
                      ),
                    ),
                  ),
                  React.createElement(
                    "th",
                    {
                      className:
                        "px-2 py-2 text-center text-xs font-medium text-gray-500",
                      style: {
                        width: "45px",
                      },
                    },
                    React.createElement(
                      "div",
                      {
                        className: "flex flex-col items-center",
                      },
                      React.createElement("i", {
                        className: "fa-solid fa-square text-yellow-500 text-sm",
                      }),
                      React.createElement(
                        "span",
                        {
                          className: "text-xs mt-0.5",
                        },
                        "ŽK",
                      ),
                    ),
                  ),
                  React.createElement(
                    "th",
                    {
                      className:
                        "px-2 py-2 text-center text-xs font-medium text-gray-500",
                      style: {
                        width: "45px",
                      },
                    },
                    React.createElement(
                      "div",
                      {
                        className: "flex flex-col items-center",
                      },
                      React.createElement("i", {
                        className: "fa-solid fa-square text-red-600 text-sm",
                      }),
                      React.createElement(
                        "span",
                        {
                          className: "text-xs mt-0.5",
                        },
                        "ČK",
                      ),
                    ),
                  ),
                  React.createElement(
                    "th",
                    {
                      className:
                        "px-2 py-2 text-center text-xs font-medium text-gray-500",
                      style: {
                        width: "45px",
                      },
                    },
                    React.createElement(
                      "div",
                      {
                        className: "flex flex-col items-center",
                      },
                      React.createElement("i", {
                        className: "fa-solid fa-square text-blue-500 text-sm",
                      }),
                      React.createElement(
                        "span",
                        {
                          className: "text-xs mt-0.5",
                        },
                        "MK",
                      ),
                    ),
                  ),
                  React.createElement(
                    "th",
                    {
                      className:
                        "px-2 py-2 text-center text-xs font-medium text-gray-500",
                      style: {
                        width: "55px",
                      },
                    },
                    React.createElement(
                      "div",
                      {
                        className: "flex flex-col items-center",
                      },
                      React.createElement("i", {
                        className: "fa-solid fa-clock text-orange-500 text-sm",
                      }),
                      React.createElement(
                        "span",
                        {
                          className: "text-xs mt-0.5",
                        },
                        "Vylúč.",
                      ),
                    ),
                  ),
                ]
              : null,
          ),
        ),
        React.createElement(
          "tbody",
          {
            className: "divide-y divide-gray-100",
          },
          allMembersSorted.map((member, idx) => {
            const stats = getMemberStats(member);
            const fullName =
              (member.firstName + " " + member.lastName).trim() || "Neznámy";
            const jerseyDisplay =
              activeJerseyColor === "home"
                ? member.jerseyNumber || ""
                : member.jerseyNumber2 || "";
            const memberIcon =
              member.type === "Hráč"
                ? React.createElement("i", {
                    className: "fa-solid fa-user text-gray-500 text-sm",
                  })
                : member.type === "Člen RT (muž)"
                  ? React.createElement("i", {
                      className: "fa-solid fa-user-tie text-blue-500 text-sm",
                    })
                  : React.createElement("i", {
                      className: "fa-solid fa-user-tie text-red-500 text-sm",
                    });
            const totalPenalties =
              stats.convertedPenalties + stats.missedPenalties;
            const penaltiesDisplay =
              totalPenalties > 0
                ? `${stats.convertedPenalties}/${totalPenalties}`
                : "";
            const uniqueKey = `${member.type}_${member.originalIndex}`;
            const exclusionInfo = excludedMembers[uniqueKey];
            const isRemovedFromRoster = isPlayerRemovedFromRoster(
              member,
              matchId,
              rosterRemovals,
            );
            const isSuspendedByBlue = isPlayerSuspendedByBlueCard(member);
            const isExcludedNormally =
              matchStatus !== "completed" &&
              exclusionInfo?.isExcluded === true &&
              (exclusionInfo?.remainingSeconds || 0) > 0;
            const isExcluded =
              isRemovedFromRoster || isExcludedNormally || isSuspendedByBlue;
            let exclusionDisplayRow = null;
            let isClickable = !isSuspendedByBlue && !stats?.blueCards;
            if (isRemovedFromRoster) {
              isClickable = matchStatus === "scheduled" && !stats?.blueCards;
            } else {
              isClickable = matchStatus !== "completed" && !stats?.blueCards;
            }
            const cursorClass = isSuspendedByBlue
              ? "cursor-not-allowed"
              : isClickable
                ? "cursor-pointer"
                : "cursor-not-allowed";
            const hasBlueCardThisMatch = stats?.blueCards > 0;
            let rowClassName = `hover:bg-gray-50 transition-colors ${cursorClass}`;
            if (hasBlueCardThisMatch || isSuspendedByBlue) {
              rowClassName = `hover:bg-blue-50 transition-colors ${cursorClass} bg-blue-100`;
            } else if (isExcluded) {
              if (isRemovedFromRoster) {
                rowClassName = `hover:bg-orange-50 transition-colors ${cursorClass} opacity-80 bg-orange-100`;
              } else if (matchStatus === "completed") {
                rowClassName = `hover:bg-gray-50 transition-colors ${cursorClass}`;
              } else {
                rowClassName = `hover:bg-gray-50 transition-colors ${cursorClass} opacity-60 bg-gray-100`;
              }
            }
            if (isRemovedFromRoster) {
              exclusionDisplayRow = React.createElement(
                "tr",
                {
                  key: `removal-${idx}`,
                  className: "bg-orange-100",
                },
                React.createElement(
                  "td",
                  {
                    colSpan: showStatsColumns ? 9 : 3,
                    className: "px-2 py-1 text-center",
                  },
                  React.createElement(
                    "div",
                    {
                      className:
                        "text-xs text-orange-700 font-medium flex items-center justify-center gap-1",
                    },
                    React.createElement("i", {
                      className: "fa-solid fa-user-slash",
                    }),
                    React.createElement(
                      "span",
                      {},
                      "Pre tento zápas odstránený zo súpisky",
                    ),
                  ),
                ),
              );
            } else if (isExcludedNormally && matchStatus !== "completed") {
              const remainingSeconds = exclusionInfo.remainingSeconds;
              const mins = Math.floor(remainingSeconds / 60);
              const secs = remainingSeconds % 60;
              const timeDisplay =
                mins > 0
                  ? `${mins}:${secs.toString().padStart(2, "0")}`
                  : `0:${secs.toString().padStart(2, "0")}`;
              exclusionDisplayRow = React.createElement(
                "tr",
                {
                  key: `exclusion-${idx}`,
                  className: "bg-orange-50",
                },
                React.createElement(
                  "td",
                  {
                    colSpan: showStatsColumns ? 9 : 3,
                    className: "px-2 py-1 text-center",
                  },
                  React.createElement(
                    "div",
                    {
                      className:
                        "text-xs text-orange-600 font-medium flex items-center justify-center gap-1",
                    },
                    React.createElement("i", {
                      className: "fa-solid fa-hourglass-half",
                    }),
                    React.createElement("span", {}, `Zostáva: ${timeDisplay}`),
                  ),
                ),
              );
            } else if (isSuspendedByBlue) {
              const suspensions =
                propBlueCardSuspensions || window.blueCardSuspensions;
              const blueInfo =
                suspensions?.[
                  `${member.userId || ""}_${member.dbArrayName || ""}_${member.originalIndex || 0}`
                ];
              const remainingMatches = blueInfo?.remainingMatches || 0;
              exclusionDisplayRow = React.createElement(
                "tr",
                {
                  key: `blue-suspension-${idx}`,
                  className: "bg-blue-50",
                },
                React.createElement(
                  "td",
                  {
                    colSpan: showStatsColumns ? 9 : 3,
                    className: "px-2 py-1 text-center",
                  },
                  React.createElement(
                    "div",
                    {
                      className:
                        "text-xs text-blue-600 font-medium flex items-center justify-center gap-1",
                    },
                    React.createElement("i", {
                      className: "fa-solid fa-ban",
                    }),
                    React.createElement(
                      "span",
                      {},
                      `Vylúčenie za modrú kartu v predchádzajúcom zápase.`,
                    ),
                  ),
                ),
              );
            } else if (hasBlueCardThisMatch) {
              exclusionDisplayRow = React.createElement(
                "tr",
                {
                  key: `blue-current-${idx}`,
                  className: "bg-blue-50",
                },
                React.createElement(
                  "td",
                  {
                    colSpan: showStatsColumns ? 9 : 3,
                    className: "px-2 py-1 text-center",
                  },
                  React.createElement(
                    "div",
                    {
                      className:
                        "text-xs text-blue-600 font-medium flex items-center justify-center gap-1",
                    },
                    React.createElement("i", {
                      className: "fa-solid fa-ban",
                    }),
                    React.createElement(
                      "span",
                      {},
                      `Vylúčenie za modrú kartu v tomto zápase.`,
                    ),
                  ),
                ),
              );
            }
            const mainRow = React.createElement(
              "tr",
              {
                key: `member-${idx}`,
                className: rowClassName,
                onClick: () => {
                  if (isRemovedFromRoster && matchStatus === "scheduled") {
                    handleMemberClick(member);
                  } else if (isClickable && !isRemovedFromRoster) {
                    handleMemberClick(member);
                  }
                },
              },
              React.createElement(
                "td",
                {
                  className: "px-2 py-2 text-center",
                },
                memberIcon,
              ),
              React.createElement(
                "td",
                {
                  className:
                    "px-2 py-2 font-mono font-medium text-gray-700 text-center",
                },
                jerseyDisplay || "",
              ),
              React.createElement(
                "td",
                {
                  className: "px-2 py-2 text-gray-800",
                },
                fullName,
              ),
              showStatsColumns
                ? [
                    React.createElement(
                      "td",
                      {
                        className:
                          "px-2 py-2 text-center font-bold text-green-600",
                      },
                      stats.goals > 0 ? stats.goals : "",
                    ),
                    React.createElement(
                      "td",
                      {
                        className:
                          "px-2 py-2 text-center font-medium text-teal-600",
                      },
                      penaltiesDisplay,
                    ),
                    React.createElement(
                      "td",
                      {
                        className:
                          "px-2 py-2 text-center font-bold text-yellow-600",
                      },
                      stats.yellowCards > 0 ? stats.yellowCards : "",
                    ),
                    React.createElement(
                      "td",
                      {
                        className:
                          "px-2 py-2 text-center font-bold text-red-600",
                      },
                      stats.redCards > 0 ? stats.redCards : "",
                    ),
                    React.createElement(
                      "td",
                      {
                        className:
                          "px-2 py-2 text-center font-bold text-blue-600",
                      },
                      stats.blueCards > 0 ? stats.blueCards : "",
                    ),
                    React.createElement(
                      "td",
                      {
                        className:
                          "px-2 py-2 text-center font-bold text-orange-600",
                      },
                      stats.exclusions > 0 ? stats.exclusions : "",
                    ),
                  ]
                : null,
            );
            if (exclusionDisplayRow) {
              return React.createElement(
                React.Fragment,
                {
                  key: `fragment-${idx}`,
                },
                mainRow,
                exclusionDisplayRow,
              );
            }
            return mainRow;
          }),
        ),
      ),
    ),
    showMemberGrid &&
      React.createElement(
        "div",
        {
          className: "grid grid-cols-3 gap-2 p-2",
        },
        sortedPlayers.map((member, idx) => renderMemberGridButton(member, idx)),
        Array.from(
          { length: (3 - (sortedPlayers.length % 3)) % 3 },
          (_, i) =>
            React.createElement("div", {
              key: `member-filler-${i}`,
              className: "invisible",
            }),
        ),
        rtMembers.map((member, idx) => renderMemberGridButton(member, idx)),
      ),
    members.length === 0 &&
      React.createElement(
        "div",
        {
          className: "text-center py-8 text-gray-400 text-sm",
        },
        "Žiadni členovia tímu",
      ),
  );
};
const MatchTimer = React.forwardRef(
  (
    {
      match,
      matchId,
      onTimeUpdate,
      categorySettings,
      teamNames,
      onActionSelected,
      selectedAction: externalSelectedAction,
      resultEntryMode,
    },
    ref,
  ) => {
    const [isRunning, setIsRunning] = useState(false);
    const isManualResultMode = resultEntryMode === "manual";
    const [period, setPeriod] = useState(1);
    const [totalPeriods, setTotalPeriods] = useState(1);
    const [periodDuration, setPeriodDuration] = useState(20);
    const [displaySeconds, setDisplaySeconds] = useState(0);
    const [showEndMatchModal, setShowEndMatchModal] = useState(false);
    const [showForfeitModal, setShowForfeitModal] = useState(false);
    const [forfeitTeam, setForfeitTeam] = useState(null);
    const [selectedForfeitTeam, setSelectedForfeitTeam] = useState(null);
    const [showManualResultModal, setShowManualResultModal] = useState(false);
    const [manualHomeScore, setManualHomeScore] = useState("");
    const [manualAwayScore, setManualAwayScore] = useState("");
    const [modalLoadingMapping, setModalLoadingMapping] = useState(false);
    const [selectedAction, setSelectedAction] = useState(
      externalSelectedAction || null,
    );
    const [matchEvents, setMatchEvents] = useState([]);
    const [eventsLoading, setEventsLoading] = useState(true);
    const [selectedActions, setSelectedActions] = useState(new Set());
    const [externalActionSync, setExternalActionSync] = useState(null);
    const [showResetModal, setShowResetModal] = useState(false);
    const [resetLoading, setResetLoading] = useState(false);
    const intervalRef = useRef(null);
    const isRunningRef = useRef(false);
    const startTimeRef = useRef(null);
    const localStartOffsetRef = useRef(0);
    const periodDurationRef = useRef(periodDuration);
    const totalPeriodsRef = useRef(totalPeriods);
    const periodRef = useRef(period);
    const lastServerUpdateRef = useRef(0);
    const displaySecondsRef = useRef(0);
    const resetInProgressRef = useRef(false);
    const matchTimerRef = useRef(null);
    const [editingMode, setEditingMode] = React.useState(false);
    const [editingEvent, setEditingEvent] = React.useState(null);
    useEffect(() => {
      isRunningRef.current = isRunning;
    }, [isRunning]);
    useEffect(() => {
      if (!isRunning || !window.db || !matchId) return;
      const heartbeat = setInterval(() => {
        if (!isRunningRef.current || resetInProgressRef.current) return;
        updateDoc(doc(window.db, "matches", matchId), {
          manualTimeOffset: displaySecondsRef.current,
          startedAt: Timestamp.now(),
          status: "in-progress",
          updatedAt: Timestamp.now(),
        }).catch(() => {});
      }, 1000);
      return () => clearInterval(heartbeat);
    }, [isRunning, matchId]);
    useEffect(() => {
      periodDurationRef.current = periodDuration;
    }, [periodDuration]);
    useEffect(() => {
      totalPeriodsRef.current = totalPeriods;
    }, [totalPeriods]);
    useEffect(() => {
      periodRef.current = period;
    }, [period]);
    useEffect(() => {
      displaySecondsRef.current = displaySeconds;
    }, [displaySeconds]);
    const handleResetConfirm = async () => {
      setResetLoading(true);
      resetInProgressRef.current = true;
      try {
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        if (isRunningRef.current) {
          setIsRunning(false);
          isRunningRef.current = false;
          startTimeRef.current = null;
          localStartOffsetRef.current = 0;
        }
        await resetTime();
        setShowResetModal(false);
      } catch (err) {
        console.error("Potvrdenie resetu zlyhalo:", err);
      } finally {
        resetInProgressRef.current = false;
        setResetLoading(false);
      }
    };
    const getPeriodTime = (totalSeconds) => {
      return totalSeconds;
    };
    const getTotalTime = () => {
      return calculateTotalMatchTime();
    };
    const isEndOfPeriod = () => {
      const periodLength = periodDuration * 60;
      return displaySeconds >= periodLength;
    };
    const isEndOfMatch = () => {
      return period > totalPeriods;
    };
    useEffect(() => {
      if (onActionSelected && typeof onActionSelected === "function") {
        const singleAction =
          selectedActions.size === 1 ? Array.from(selectedActions)[0] : null;
        onActionSelected(singleAction);
      }
    }, [selectedActions, onActionSelected]);
    useEffect(() => {
      if (
        externalSelectedAction !== undefined &&
        externalSelectedAction !== externalActionSync
      ) {
        setExternalActionSync(externalSelectedAction);
        if (externalSelectedAction) {
          setSelectedActions(
            (prev) => new Set([...prev, externalSelectedAction]),
          );
        } else {
          setSelectedActions(new Set());
        }
      }
    }, [externalSelectedAction]);
    useEffect(() => {
      if (onActionSelected && typeof onActionSelected === "function") {
        onActionSelected(selectedAction);
      }
    }, [selectedAction, onActionSelected]);
    useEffect(() => {
      if (
        externalSelectedAction !== undefined &&
        externalSelectedAction !== selectedAction
      ) {
        setSelectedAction(externalSelectedAction);
      }
    }, [externalSelectedAction]);
    const handleActionClick = (action) => {
      setSelectedActions((prev) => {
        if (action === "7m" && prev.has("goal")) {
          const newSet = new Set();
          newSet.add("7m");
          return newSet;
        }
        if (action === "goal" && prev.has("7m")) {
          const newSet = new Set(prev);
          newSet.add("goal");
          return newSet;
        }
        const newSet = new Set();
        if (prev.has(action)) {
          return newSet;
        }
        newSet.add(action);
        return newSet;
      });
    };
    const isActionSelected = (action) => {
      return selectedActions.has(action);
    };
    const getActionButtonClass = (action) => {
      const baseClass =
        "px-5 py-2 rounded-lg font-semibold transition-colors text-sm cursor-pointer";
      const isActive = isActionSelected(action);
      const colorStyles = {
        goal: {
          bg: "bg-green-500",
          hover: "hover:bg-green-600",
          border: "border-green-500",
          text: "text-green-600",
        },
        "7m": {
          bg: "bg-teal-500",
          hover: "hover:bg-teal-600",
          border: "border-teal-500",
          text: "text-teal-600",
        },
        yellow: {
          bg: "bg-yellow-500",
          hover: "hover:bg-yellow-600",
          border: "border-yellow-500",
          text: "text-yellow-600",
        },
        red: {
          bg: "bg-red-600",
          hover: "hover:bg-red-700",
          border: "border-red-600",
          text: "text-red-700",
        },
        blue: {
          bg: "bg-blue-400",
          hover: "hover:bg-blue-500",
          border: "border-blue-500",
          text: "text-blue-600",
        },
        exclusion: {
          bg: "bg-orange-500",
          hover: "hover:bg-orange-600",
          border: "border-orange-500",
          text: "text-orange-600",
        },
      };
      const style = colorStyles[action];
      if (isActive) {
        return `${baseClass} ${style.bg} ${style.hover} text-white`;
      } else {
        return `${baseClass} bg-white border-2 ${style.border} ${style.text} hover:bg-gray-50`;
      }
    };
    const loadMatchEvents = async () => {
      if (!window.db || !matchId) return;
      try {
        const eventsRef = collection(window.db, "matchEvents");
        const q = query(
          eventsRef,
          where("matchId", "==", matchId),
          orderBy("timestamp", "desc"),
        );
        const querySnapshot = await getDocs(q);
        const events = [];
        querySnapshot.forEach((doc) => {
          events.push({
            id: doc.id,
            ...doc.data(),
          });
        });
        setMatchEvents(events);
      } catch (err) {
      } finally {
        setEventsLoading(false);
      }
    };
    useEffect(() => {
      if (!window.db || !matchId) return;
      loadMatchEvents();
      const eventsRef = collection(window.db, "matchEvents");
      const q = query(
        eventsRef,
        where("matchId", "==", matchId),
        orderBy("timestamp", "desc"),
      );
      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          const events = [];
          snapshot.forEach((doc) => {
            events.push({
              id: doc.id,
              ...doc.data(),
            });
          });
          setMatchEvents(events);
          setEventsLoading(false);
        },
        (error) => {
          setEventsLoading(false);
        },
      );
      return () => unsubscribe();
    }, [matchId]);
    const calculateTotalMatchTime = () => {
      const periodLengthSeconds = periodDuration * 60;
      const currentPeriodTime = displaySeconds;
      let totalTime = currentPeriodTime;
      if (period > 1) {
        totalTime = (period - 1) * periodLengthSeconds + currentPeriodTime;
      }
      return totalTime;
    };
    const saveMatchEventInternalWithAction = async (
      teamType,
      member,
      action,
    ) => {
      if (editingMode && editingEvent) {
        if (
          window.onEventEdited &&
          typeof window.onEventEdited === "function"
        ) {
          const success = await window.onEventEdited(
            teamType,
            member,
            editingEvent.id,
          );
          if (success) {
            setEditingMode(false);
            setEditingEvent(null);
            setSelectedActions(new Set());
          }
          return success;
        }
        return false;
      }
      if (selectedActions.size === 0 || !window.db || !matchId) {
        return false;
      }
      if (selectedActions.has("goal") && member.type !== "Hráč") {
        return false;
      }
      if (selectedActions.has("7m") && member.type !== "Hráč") {
        return false;
      }
      let totalMatchTime = displaySeconds;
      const periodLengthSeconds = periodDuration * 60;
      if (period > 1) {
        totalMatchTime = (period - 1) * periodLengthSeconds + displaySeconds;
      }
      const currentPeriodNum = period;
      const categoryNameForMatch =
        match.categoryName ||
        (match.categoryId && window.categoriesData
          ? window.categoriesData[match.categoryId]
          : null);
      let userId = null;
      let teamNameForSearch = null;
      if (teamType === "home") {
        teamNameForSearch =
          teamNames?.[match.homeTeamIdentifier] || match.homeTeamIdentifier;
      } else {
        teamNameForSearch =
          teamNames?.[match.awayTeamIdentifier] || match.awayTeamIdentifier;
      }
      if (window.db && teamNameForSearch && categoryNameForMatch) {
        try {
          const usersRef = collection(window.db, "users");
          const usersSnapshot = await getDocs(usersRef);
          for (const userDoc of usersSnapshot.docs) {
            const userData = userDoc.data();
            const teams = userData.teams || {};
            for (const [categoryKey, teamsArray] of Object.entries(teams)) {
              if (categoryKey !== categoryNameForMatch) continue;
              const foundTeam = (teamsArray || []).find(
                (t) => t.teamName === teamNameForSearch,
              );
              if (foundTeam) {
                let memberExists = false;
                if (member.typeKey === "playerDetails") {
                  if (
                    foundTeam.playerDetails &&
                    foundTeam.playerDetails[member.index]
                  ) {
                    memberExists = true;
                  }
                } else if (member.typeKey === "menTeamMemberDetails") {
                  if (
                    foundTeam.menTeamMemberDetails &&
                    foundTeam.menTeamMemberDetails[member.index]
                  ) {
                    memberExists = true;
                  }
                } else if (member.typeKey === "womenTeamMemberDetails") {
                  if (
                    foundTeam.womenTeamMemberDetails &&
                    foundTeam.womenTeamMemberDetails[member.index]
                  ) {
                    memberExists = true;
                  }
                }
                if (memberExists) {
                  userId = userDoc.id;
                  break;
                }
              }
            }
            if (userId) break;
          }
        } catch (err) {}
      }
      const savedEvents = [];
      for (const selectedAction of selectedActions) {
        let eventType = "";
        let eventSubtype = null;
        switch (selectedAction) {
          case "goal":
            eventType = "goal";
            break;
          case "7m":
            eventType = "penalty";
            eventSubtype = "7m";
            break;
          case "yellow":
            eventType = "card";
            eventSubtype = "yellow";
            break;
          case "red":
            eventType = "card";
            eventSubtype = "red";
            break;
          case "blue":
            eventType = "card";
            eventSubtype = "blue";
            break;
          case "exclusion":
            eventType = "exclusion";
            break;
          default:
            continue;
        }
        if (selectedActions.has("7m") && selectedActions.has("goal")) {
          if (selectedAction === "7m") {
            continue;
          }
          eventType = "goal";
          eventSubtype = "converted_penalty";
        }
        const eventData = {
          matchId: matchId,
          totalTime: totalMatchTime,
          periodTime: displaySeconds,
          period: currentPeriodNum,
          eventType: eventType,
          eventSubtype: eventSubtype,
          team: teamType,
          memberType: member.type,
          memberTypeKey: member.typeKey,
          memberIndex: member.index,
          userId: userId,
          categoryName: categoryNameForMatch,
          createdAt: Timestamp.now(),
          timestamp: Timestamp.now(),
        };
        try {
          const eventsRef = collection(window.db, "matchEvents");
          await addDoc(eventsRef, eventData);
          savedEvents.push(selectedAction);
        } catch (err) {}
      }
      if (savedEvents.length > 0) {
        setSelectedActions(new Set());
        if (onActionSelected && typeof onActionSelected === "function") {
          onActionSelected(null);
        }
        return true;
      }
      return false;
    };
    const saveMatchEvent = async (teamType, member) => {
      return await saveMatchEventInternalWithAction(
        teamType,
        member,
        selectedAction,
      );
    };
    React.useImperativeHandle(ref, () => ({
      saveMatchEvent: saveMatchEvent,
      getSelectedAction: () => {
        if (selectedActions.size > 0) {
          return Array.from(selectedActions)[0];
        }
        return null;
      },
      getSelectedActions: () => {
        return selectedActions;
      },
      isTimerRunning: () => {
        return isRunningRef.current;
      },
      saveEventWithAction: async (teamType, member, action) => {
        return await saveMatchEventInternalWithAction(teamType, member, action);
      },
      getTotalTime: () => {
        return calculateTotalMatchTime();
      },
      getCurrentPeriod: () => {
        return period;
      },
      setEditingMode: (isEditing, event) => {
        setEditingMode(isEditing);
        setEditingEvent(event);
        if (isEditing && event) {
          let actions = new Set();
          if (event.eventType === "goal") {
            if (event.eventSubtype === "converted_penalty") {
              actions.add("7m");
              actions.add("goal");
            } else {
              actions.add("goal");
            }
          } else if (event.eventType === "penalty") {
            actions.add("7m");
          } else if (event.eventType === "card") {
            if (event.eventSubtype === "yellow") actions.add("yellow");
            else if (event.eventSubtype === "red") actions.add("red");
            else if (event.eventSubtype === "blue") actions.add("blue");
          } else if (event.eventType === "exclusion") {
            actions.add("exclusion");
          }
          setSelectedActions(actions);
        }
      },
      clearEditingMode: () => {
        setEditingMode(false);
        setEditingEvent(null);
      },
      clearSelectedActions: () => {
        setSelectedActions(new Set());
      },
      setSelectedActions: (actions) => {
        setSelectedActions(actions);
      },
      setPeriodAndTime: (newPeriod, newTime) => {
        setPeriod(newPeriod);
        setDisplaySeconds(newTime);
        displaySecondsRef.current = newTime;
        periodRef.current = newPeriod;
      },
    }));
    const handleManualResultSubmit = async () => {
      const homeScoreInt = parseInt(manualHomeScore);
      const awayScoreInt = parseInt(manualAwayScore);
      if (isNaN(homeScoreInt) || isNaN(awayScoreInt)) {
        return;
      }
      if (homeScoreInt < 0 || awayScoreInt < 0) {
        return;
      }
      if (window.db && matchId) {
        try {
          if (isRunningRef.current) {
            stopLocalInterval();
            setIsRunning(false);
            isRunningRef.current = false;
          }
          const matchRef = doc(window.db, "matches", matchId);
          await updateDoc(matchRef, {
            homeScore: homeScoreInt,
            awayScore: awayScoreInt,
            finalScore: {
              home: homeScoreInt,
              away: awayScoreInt,
            },
            status: "completed",
            manualResultEntered: true,
            manualResultEnteredAt: Timestamp.now(),
            manualTimeOffset: displaySeconds,
            currentPeriod: period,
            startedAt: null,
            pausedAt: null,
            updatedAt: Timestamp.now(),
          });
          setShowManualResultModal(false);
          setManualHomeScore("");
          setManualAwayScore("");
          if (onTimeUpdate)
            onTimeUpdate({
              totalSeconds: displaySeconds,
              period,
              isRunning: false,
            });
          if (
            window.updateTeamNamesGlobally &&
            typeof window.updateTeamNamesGlobally === "function"
          ) {
            await window.updateTeamNamesGlobally();
          }
        } catch (err) {}
      }
    };
    const renderResetModal = () => {
      if (!showResetModal) return null;
      return React.createElement(
        "div",
        {
          className:
            "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50",
          onClick: () => !resetLoading && setShowResetModal(false),
        },
        React.createElement(
          "div",
          {
            className: "bg-white rounded-xl shadow-xl max-w-md w-full mx-4 p-6",
            onClick: (e) => e.stopPropagation(),
          },
          React.createElement(
            "h3",
            {
              className: "text-xl font-bold text-gray-800 mb-4",
            },
            "Resetovať zápas",
          ),
          React.createElement(
            "p",
            {
              className: "text-gray-600 mb-6",
            },
            "Naozaj chcete resetovať celý zápas? Všetky udalosti budú vymazané.",
          ),
          React.createElement(
            "div",
            {
              className: "flex gap-3 justify-end",
            },
            React.createElement(
              "button",
              {
                onClick: () => setShowResetModal(false),
                disabled: resetLoading,
                className:
                  "px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-800 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
              },
              "Zrušiť",
            ),
            React.createElement(
              "button",
              {
                onClick: handleResetConfirm,
                disabled: resetLoading,
                className:
                  "px-4 py-2 rounded-lg bg-yellow-500 hover:bg-yellow-700 text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2",
              },
              resetLoading &&
                React.createElement("div", {
                  className:
                    "animate-spin rounded-full h-5 w-5 border-b-2 border-white",
                }),
              resetLoading ? "Resetujem..." : "Potvrdiť reset",
            ),
          ),
        ),
      );
    };
    const renderManualResultModal = () => {
      if (!showManualResultModal) return null;
      const homeTeamDisplayName =
        teamNames?.[match.homeTeamIdentifier] ||
        getDisplayTeamName(match.homeTeamIdentifier);
      const awayTeamDisplayName =
        teamNames?.[match.awayTeamIdentifier] ||
        getDisplayTeamName(match.awayTeamIdentifier);
      if (modalLoadingMapping) {
        return React.createElement(
          "div",
          {
            className:
              "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50",
            onClick: () => {
              setShowManualResultModal(false);
              setManualHomeScore("");
              setManualAwayScore("");
            },
          },
          React.createElement(
            "div",
            {
              className:
                "bg-white rounded-xl shadow-xl max-w-2xl w-full mx-4 p-6 text-center",
              onClick: (e) => e.stopPropagation(),
            },
            React.createElement("div", {
              className:
                "animate-spin rounded-full h-32 w-32 border-b-4 border-blue-500 mx-auto mb-4",
            }),
            React.createElement(
              "p",
              {
                className: "text-gray-600",
              },
              "Načítavam názvy tímov...",
            ),
          ),
        );
      }
      return React.createElement(
        "div",
        {
          className:
            "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50",
          onClick: () => {
            setShowManualResultModal(false);
            setManualHomeScore("");
            setManualAwayScore("");
          },
        },
        React.createElement(
          "div",
          {
            className:
              "bg-white rounded-xl shadow-xl max-w-2xl w-full mx-4 p-6",
            onClick: (e) => e.stopPropagation(),
          },
          React.createElement(
            "h3",
            {
              className: "text-xl font-bold text-gray-800 mb-4 text-center",
            },
            "Zadať výsledok manuálne",
          ),
          React.createElement(
            "p",
            {
              className: "text-gray-600 mb-6 text-center text-sm",
            },
            "Zadajte konečný výsledok zápasu",
          ),
          React.createElement(
            "div",
            {
              className: "flex gap-6 mb-8",
            },
            React.createElement(
              "div",
              {
                className: "flex-1 text-center",
              },
              React.createElement(
                "label",
                {
                  className: "block text-base font-medium text-gray-700 mb-3",
                },
                homeTeamDisplayName,
              ),
              React.createElement("input", {
                type: "number",
                value: manualHomeScore,
                onChange: (e) => setManualHomeScore(e.target.value),
                className:
                  "w-full px-6 py-4 text-center text-3xl font-bold border-2 border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none",
                min: "0",
                step: "1",
              }),
            ),
            React.createElement(
              "div",
              {
                className:
                  "flex items-center justify-center text-3xl font-bold text-gray-400 px-2",
              },
              ":",
            ),
            React.createElement(
              "div",
              {
                className: "flex-1 text-center",
              },
              React.createElement(
                "label",
                {
                  className: "block text-base font-medium text-gray-700 mb-3",
                },
                awayTeamDisplayName,
              ),
              React.createElement("input", {
                type: "number",
                value: manualAwayScore,
                onChange: (e) => setManualAwayScore(e.target.value),
                className:
                  "w-full px-6 py-4 text-center text-3xl font-bold border-2 border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none",
                min: "0",
                step: "1",
              }),
            ),
          ),
          React.createElement(
            "div",
            {
              className: "flex gap-4",
            },
            React.createElement(
              "button",
              {
                onClick: () => {
                  setShowManualResultModal(false);
                  setManualHomeScore("");
                  setManualAwayScore("");
                },
                className:
                  "flex-1 py-3 rounded-xl bg-gray-200 hover:bg-gray-300 text-gray-800 font-medium transition-colors cursor-pointer text-center",
              },
              "Zrušiť",
            ),
            React.createElement(
              "button",
              {
                onClick: handleManualResultSubmit,
                disabled: manualHomeScore === "" || manualAwayScore === "",
                className: `flex-1 py-3 rounded-xl font-semibold transition-colors text-center ${manualHomeScore !== "" && manualAwayScore !== "" ? "bg-blue-600 hover:bg-blue-700 text-white cursor-pointer" : "bg-white text-blue-600 border-2 border-blue-600 cursor-not-allowed"}`,
              },
              "Potvrdiť",
            ),
          ),
        ),
      );
    };
    const handleForfeit = async () => {
      if (!window.db || !matchId || !selectedForfeitTeam) return;
      try {
        if (isRunningRef.current) {
          stopLocalInterval();
          setIsRunning(false);
          isRunningRef.current = false;
        }
        let homeScore = 0;
        let awayScore = 0;
        if (selectedForfeitTeam === "home") {
          homeScore = 10;
          awayScore = 0;
        } else if (selectedForfeitTeam === "away") {
          homeScore = 0;
          awayScore = 10;
        }
        const matchRef = doc(window.db, "matches", matchId);
        await updateDoc(matchRef, {
          homeScore: homeScore,
          awayScore: awayScore,
          status: "completed",
          isForfeit: true,
          forfeitTeam: selectedForfeitTeam,
          forfeitAt: Timestamp.now(),
          forfeitResult: {
            isForfeit: true,
            home: homeScore,
            away: awayScore,
            team: selectedForfeitTeam,
            timestamp: Timestamp.now(),
          },
          manualTimeOffset: 0,
          currentPeriod: 1,
          startedAt: null,
          pausedAt: null,
          updatedAt: Timestamp.now(),
        });
        setShowForfeitModal(false);
        setSelectedForfeitTeam(null);
        if (onTimeUpdate)
          onTimeUpdate({
            totalSeconds: 0,
            period: 1,
            isRunning: false,
          });
        if (
          window.updateTeamNamesGlobally &&
          typeof window.updateTeamNamesGlobally === "function"
        ) {
          await window.updateTeamNamesGlobally();
        }
      } catch (err) {}
    };
    const renderForfeitModal = () => {
      if (!showForfeitModal) return null;
      const homeTeamDisplayName =
        teamNames?.[match.homeTeamIdentifier] ||
        getDisplayTeamName(match.homeTeamIdentifier);
      const awayTeamDisplayName =
        teamNames?.[match.awayTeamIdentifier] ||
        getDisplayTeamName(match.awayTeamIdentifier);
      if (modalLoadingMapping) {
        return React.createElement(
          "div",
          {
            className:
              "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50",
            onClick: () => {
              setShowForfeitModal(false);
              setSelectedForfeitTeam(null);
            },
          },
          React.createElement(
            "div",
            {
              className:
                "bg-white rounded-xl shadow-xl max-w-2xl w-full mx-4 p-6 text-center",
              onClick: (e) => e.stopPropagation(),
            },
            React.createElement("div", {
              className:
                "animate-spin rounded-full h-32 w-32 border-b-4 border-blue-500 mx-auto mb-4",
            }),
            React.createElement(
              "p",
              {
                className: "text-gray-600",
              },
              "Načítavam názvy tímov...",
            ),
          ),
        );
      }
      return React.createElement(
        "div",
        {
          className:
            "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50",
          onClick: () => {
            setShowForfeitModal(false);
            setSelectedForfeitTeam(null);
          },
        },
        React.createElement(
          "div",
          {
            className:
              "bg-white rounded-xl shadow-xl max-w-2xl w-full mx-4 p-6",
            onClick: (e) => e.stopPropagation(),
          },
          React.createElement(
            "h3",
            {
              className: "text-2xl font-bold text-gray-800 mb-4 text-center",
            },
            "Kontumácia zápasu",
          ),
          React.createElement(
            "p",
            {
              className: "text-gray-600 mb-6 text-center text-base",
            },
            "Vyberte tím, v prospech ktorého sa zápas kontumuje (10:0)",
          ),
          React.createElement(
            "div",
            {
              className: "flex gap-6 mb-8",
            },
            React.createElement(
              "button",
              {
                onClick: () => setSelectedForfeitTeam("home"),
                className: `flex-1 py-4 rounded-xl font-bold transition-colors cursor-pointer text-center ${selectedForfeitTeam === "home" ? "bg-yellow-400 text-yellow-900 border-2 border-yellow-600" : "bg-gray-300 hover:bg-gray-400 text-gray-700"}`,
              },
              React.createElement(
                "span",
                {
                  className: "block text-lg font-bold",
                },
                "Domáci",
              ),
              React.createElement(
                "span",
                {
                  className: "block text-sm opacity-90 mt-1",
                },
                homeTeamDisplayName,
              ),
            ),
            React.createElement(
              "button",
              {
                onClick: () => setSelectedForfeitTeam("away"),
                className: `flex-1 py-4 rounded-xl font-bold transition-colors cursor-pointer text-center ${selectedForfeitTeam === "away" ? "bg-yellow-400 text-yellow-900 border-2 border-yellow-600" : "bg-gray-300 hover:bg-gray-400 text-gray-700"}`,
              },
              React.createElement(
                "span",
                {
                  className: "block text-lg font-bold",
                },
                "Hostia",
              ),
              React.createElement(
                "span",
                {
                  className: "block text-sm opacity-90 mt-1",
                },
                awayTeamDisplayName,
              ),
            ),
          ),
          React.createElement(
            "div",
            {
              className: "flex gap-4",
            },
            React.createElement(
              "button",
              {
                onClick: () => {
                  setShowForfeitModal(false);
                  setSelectedForfeitTeam(null);
                },
                className:
                  "flex-1 py-3 rounded-xl bg-gray-200 hover:bg-gray-300 text-gray-800 font-semibold transition-colors cursor-pointer text-center",
              },
              "Zrušiť",
            ),
            React.createElement(
              "button",
              {
                onClick: () => handleForfeit(),
                disabled: !selectedForfeitTeam,
                className: `flex-1 py-3 rounded-xl font-bold transition-colors text-center ${selectedForfeitTeam ? "bg-green-600 hover:bg-green-700 text-white cursor-pointer" : "bg-white text-green-600 border-2 border-green-600 cursor-not-allowed"}`,
              },
              "Potvrdiť",
            ),
          ),
        ),
      );
    };
    const renderEndMatchModal = () => {
      if (!showEndMatchModal) return null;
      return React.createElement(
        "div",
        {
          className:
            "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50",
          onClick: () => setShowEndMatchModal(false),
        },
        React.createElement(
          "div",
          {
            className: "bg-white rounded-xl shadow-xl max-w-md w-full mx-4 p-6",
            onClick: (e) => e.stopPropagation(),
          },
          React.createElement(
            "h3",
            {
              className: "text-xl font-bold text-gray-800 mb-4",
            },
            "Ukončiť zápas",
          ),
          React.createElement(
            "p",
            {
              className: "text-gray-600 mb-4",
            },
            "Naozaj chcete ukončiť tento zápas?",
          ),
          React.createElement(
            "div",
            {
              className: "flex gap-3 justify-end",
            },
            React.createElement(
              "button",
              {
                onClick: () => setShowEndMatchModal(false),
                className:
                  "px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-800 transition-colors cursor-pointer",
              },
              "Zrušiť",
            ),
            React.createElement(
              "button",
              {
                onClick: endMatch,
                className:
                  "px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer",
              },
              "Ukončiť zápas",
            ),
          ),
        ),
      );
    };
    const formatTime = (totalSeconds) => {
      const totalMins = Math.floor(Math.max(0, totalSeconds) / 60);
      const totalSecs = Math.max(0, totalSeconds) % 60;
      return `${totalMins.toString().padStart(2, "0")}:${totalSecs.toString().padStart(2, "0")}`;
    };
    const formatPeriodTime = (periodSeconds) => {
      const mins = Math.floor(periodSeconds / 60);
      const secs = periodSeconds % 60;
      return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
    };
    const updateDisplay = () => {
      if (!isRunningRef.current) return;
      const now = Date.now();
      const elapsed = Math.floor((now - startTimeRef.current) / 1000);
      const total = localStartOffsetRef.current + elapsed;
      const periodLength = periodDuration * 60;
      let clamped = Math.min(total, periodLength);
      setDisplaySeconds(clamped);
      displaySecondsRef.current = clamped;
      if (clamped >= periodLength && isRunningRef.current) {
        stopLocalInterval();
        setIsRunning(false);
        isRunningRef.current = false;
        if (window.db && matchId) {
          const matchRef = doc(window.db, "matches", matchId);
          updateDoc(matchRef, {
            manualTimeOffset: clamped,
            currentPeriod: periodRef.current,
            status: "paused",
            startedAt: null,
            pausedAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
          }).catch(() => {});
        }
        if (onTimeUpdate)
          onTimeUpdate({
            totalSeconds: clamped,
            period: periodRef.current,
            isRunning: false,
            periodEnded: true,
          });
      }
    };
    const startLocalInterval = (startSeconds) => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      startTimeRef.current = Date.now();
      localStartOffsetRef.current = startSeconds;
      intervalRef.current = setInterval(updateDisplay, 200);
    };
    const stopLocalInterval = () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      startTimeRef.current = null;
    };
    const stopTimerAndSave = async (isPeriodEnd = false) => {
      if (!isRunningRef.current) return;
      const finalSeconds = displaySeconds;
      stopLocalInterval();
      setIsRunning(false);
      isRunningRef.current = false;
      if (window.db && matchId) {
        try {
          lastServerUpdateRef.current = Date.now();
          const matchRef = doc(window.db, "matches", matchId);
          const periodLength = periodDuration * 60;
          const isMatchComplete =
            period >= totalPeriods && finalSeconds >= periodLength;
          if (isMatchComplete) {
            const eventsRef = collection(window.db, "matchEvents");
            const q = query(eventsRef, where("matchId", "==", matchId));
            const eventsSnapshot = await getDocs(q);
            let homeGoals = 0;
            let awayGoals = 0;
            eventsSnapshot.forEach((eventDoc) => {
              const event = eventDoc.data();
              if (event.eventType === "goal") {
                if (event.team === "home") homeGoals++;
                else if (event.team === "away") awayGoals++;
              }
            });
            await updateDoc(matchRef, {
              manualTimeOffset: finalSeconds,
              currentPeriod: period,
              status: "completed",
              startedAt: null,
              pausedAt: Timestamp.now(),
              updatedAt: Timestamp.now(),
              homeScore: homeGoals,
              awayScore: awayGoals,
              finalScore: {
                home: homeGoals,
                away: awayGoals,
              },
              completedAt: Timestamp.now(),
              resultCalculatedFromEvents: true,
            });
          } else {
            await updateDoc(matchRef, {
              manualTimeOffset: finalSeconds,
              currentPeriod: period,
              status: "paused",
              startedAt: null,
              pausedAt: Timestamp.now(),
              updatedAt: Timestamp.now(),
            });
          }
          if (onTimeUpdate)
            onTimeUpdate({
              totalSeconds: finalSeconds,
              period,
              isRunning: false,
              periodEnded: isPeriodEnd && !isMatchComplete,
            });
          setTimeout(() => {
            lastServerUpdateRef.current = 0;
          }, 300);
        } catch (err) {}
      }
    };
    const startTimer = async () => {
      if (match?.status === "completed") return;
      if (isRunningRef.current) return;
      const currentSeconds = displaySeconds;
      const periodLength = periodDuration * 60;
      if (currentSeconds >= periodLength) {
        return;
      }
      startLocalInterval(currentSeconds);
      setIsRunning(true);
      isRunningRef.current = true;
      if (window.db && matchId) {
        try {
          lastServerUpdateRef.current = Date.now();
          const matchRef = doc(window.db, "matches", matchId);
          await updateDoc(matchRef, {
            manualTimeOffset: currentSeconds,
            currentPeriod: period,
            startedAt: Timestamp.now(),
            status: "in-progress",
            pausedAt: null,
            updatedAt: Timestamp.now(),
          });
          if (onTimeUpdate)
            onTimeUpdate({
              totalSeconds: currentSeconds,
              period,
              isRunning: true,
            });
          setTimeout(() => {
            lastServerUpdateRef.current = 0;
          }, 300);
        } catch (err) {
          stopLocalInterval();
          setIsRunning(false);
          isRunningRef.current = false;
        }
      }
    };
    const addTime = (deltaSeconds) => {
      if (match?.status === "completed") return;
      let newSeconds = displaySeconds + deltaSeconds;
      const periodLength = periodDuration * 60;
      if (newSeconds < 0) newSeconds = 0;
      if (newSeconds > periodLength) newSeconds = periodLength;
      setDisplaySeconds(newSeconds);
      displaySecondsRef.current = newSeconds;
      if (newSeconds >= periodLength && isRunningRef.current) {
        stopTimerAndSave(true);
        return;
      }
      if (isRunningRef.current) {
        startTimeRef.current = Date.now();
        localStartOffsetRef.current = newSeconds;
      }
      if (window.db && matchId) {
        const status = isRunningRef.current ? "in-progress" : "paused";
        const updateData = {
          manualTimeOffset: newSeconds,
          currentPeriod: period,
          status: status,
          updatedAt: Timestamp.now(),
        };
        if (!isRunningRef.current) updateData.pausedAt = Timestamp.now();
        if (isRunningRef.current) updateData.startedAt = Timestamp.now();
        updateDoc(doc(window.db, "matches", matchId), updateData).catch(
          console.error,
        );
      }
    };
    useEffect(() => {
      if (!window.db || !matchId) return;
      const matchRef = doc(window.db, "matches", matchId);
      let isLocalUpdate = false;
      const unsubscribe = onSnapshot(
        matchRef,
        (docSnap) => {
          if (!docSnap.exists()) return;
          const data = docSnap.data();
          const serverStatus = data.status;
          let serverSeconds = data.manualTimeOffset || 0;
          let serverPeriod = data.currentPeriod || 1;
          if (serverPeriod !== periodRef.current) {
            setPeriod(serverPeriod);
            periodRef.current = serverPeriod;
          }
          if (serverStatus === "in-progress" && data.startedAt) {
            const now = Date.now();
            const elapsed = Math.floor(
              (now - data.startedAt.toDate().getTime()) / 1000,
            );
            const periodLength = periodDurationRef.current * 60;
            serverSeconds = Math.min(serverSeconds + elapsed, periodLength);
          }
          const currentDisplayValue = displaySecondsRef.current;
          const difference = Math.abs(serverSeconds - currentDisplayValue);
          if (difference > 0.5) {
            setDisplaySeconds(serverSeconds);
            displaySecondsRef.current = serverSeconds;
            if (isRunningRef.current && serverStatus === "in-progress") {
              stopLocalInterval();
              startLocalInterval(serverSeconds);
            }
            if (onTimeUpdate) {
              onTimeUpdate({
                totalSeconds: serverSeconds,
                period: serverPeriod,
                isRunning: isRunningRef.current,
              });
            }
          }
          if (serverStatus === "in-progress") {
            const periodLength = periodDurationRef.current * 60;
            if (serverSeconds >= periodLength) {
              if (isRunningRef.current) {
                stopLocalInterval();
                setIsRunning(false);
                isRunningRef.current = false;
              }
            } else if (!isRunningRef.current && !resetInProgressRef.current) {
              startLocalInterval(serverSeconds);
              setIsRunning(true);
              isRunningRef.current = true;
              if (onTimeUpdate)
                onTimeUpdate({
                  totalSeconds: serverSeconds,
                  period: serverPeriod,
                  isRunning: true,
                });
            }
          } else if (serverStatus === "paused") {
            if (isRunningRef.current) {
              stopLocalInterval();
              setIsRunning(false);
              isRunningRef.current = false;
              if (onTimeUpdate)
                onTimeUpdate({
                  totalSeconds: serverSeconds,
                  period: serverPeriod,
                  isRunning: false,
                });
            }
          } else if (serverStatus === "completed") {
            if (isRunningRef.current) {
              stopLocalInterval();
              setIsRunning(false);
              isRunningRef.current = false;
            }
          }
        },
        (error) => {},
      );
      return () => unsubscribe();
    }, [matchId]);
    useEffect(() => {
      if (!match) return;
      if (categorySettings) {
        if (categorySettings.periods !== undefined)
          setTotalPeriods(categorySettings.periods);
        if (categorySettings.periodDuration !== undefined)
          setPeriodDuration(categorySettings.periodDuration);
      }
      let initialPeriod = match.currentPeriod || 1;
      let initialSeconds = match.manualTimeOffset || 0;
      const periodLength = periodDuration * 60;
      setPeriod(initialPeriod);
      periodRef.current = initialPeriod;
      if (match.status === "in-progress" && match.startedAt) {
        const elapsed = Math.floor(
          (Date.now() - match.startedAt.toDate().getTime()) / 1000,
        );
        initialSeconds = Math.min(initialSeconds + elapsed, periodLength);
      }
      setDisplaySeconds(initialSeconds);
      displaySecondsRef.current = initialSeconds;
      if (match.status === "in-progress") {
        startLocalInterval(initialSeconds);
        setIsRunning(true);
        isRunningRef.current = true;
      } else {
        stopLocalInterval();
        setIsRunning(false);
        isRunningRef.current = false;
      }
      return () => stopLocalInterval();
    }, [match?.id, categorySettings]);
    const periodLength = periodDuration * 60;
    const isAtPeriodEnd = displaySeconds >= periodLength;
    const canSubtractMinute = () =>
      displaySeconds >= 60 && match?.status !== "completed" && !isAtPeriodEnd;
    const canAddMinute = () =>
      displaySeconds + 60 <= periodLength && match?.status !== "completed";
    const canSubtractSecond = () =>
      displaySeconds >= 1 && match?.status !== "completed" && !isAtPeriodEnd;
    const canAddSecond = () =>
      displaySeconds + 1 <= periodLength && match?.status !== "completed";
    const canReset = () => true;
    const addMinute = () => canAddMinute() && addTime(60);
    const subtractMinute = () => canSubtractMinute() && addTime(-60);
    const addSecond = () => canAddSecond() && addTime(1);
    const subtractSecond = () => canSubtractSecond() && addTime(-1);
    const toggleTimer = () => {
      if (match?.status === "completed") return;
      const periodLength = periodDuration * 60;
      const isAtPeriodEnd = displaySeconds >= periodLength;
      if (!isRunningRef.current && isAtPeriodEnd) {
        return;
      }
      isRunningRef.current ? stopTimerAndSave() : startTimer();
    };
    const resetTime = async () => {
      if (!canReset()) return;
      resetInProgressRef.current = true;
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      setIsRunning(false);
      isRunningRef.current = false;
      startTimeRef.current = null;
      localStartOffsetRef.current = 0;
      setDisplaySeconds(0);
      displaySecondsRef.current = 0;
      setPeriod(1);
      periodRef.current = 1;
      if (window.db && matchId) {
        try {
          lastServerUpdateRef.current = Date.now();
          const matchRef = doc(window.db, "matches", matchId);
          const matchSnap = await getDoc(matchRef);
          const currentMatchData = matchSnap.exists() ? matchSnap.data() : {};
          const eventsRef = collection(window.db, "matchEvents");
          const q = query(eventsRef, where("matchId", "==", matchId));
          const eventsSnapshot = await getDocs(q);
          const deletePromises = [];
          eventsSnapshot.forEach((eventDoc) => {
            deletePromises.push(
              deleteDoc(doc(window.db, "matchEvents", eventDoc.id)),
            );
          });
          if (deletePromises.length > 0) {
            await Promise.all(deletePromises);
          }
          const updateData = {
            manualTimeOffset: 0,
            currentPeriod: 1,
            status: "scheduled",
            startedAt: null,
            pausedAt: null,
            updatedAt: Timestamp.now(),
            homeScore: null,
            awayScore: null,
            isForfeit: null,
            forfeitTeam: null,
            forfeitAt: null,
            forfeitResult: null,
          };
          const fieldsToPreserve = [
            "hallId",
            "categoryId",
            "categoryName",
            "groupName",
            "homeTeamIdentifier",
            "awayTeamIdentifier",
            "matchType",
            "isPlacementMatch",
            "placementRank",
            "scheduledTime",
          ];
          fieldsToPreserve.forEach((field) => {
            if (currentMatchData[field] !== undefined) {
              updateData[field] = currentMatchData[field];
            }
          });
          await updateDoc(matchRef, updateData);
          if (onTimeUpdate)
            onTimeUpdate({
              totalSeconds: 0,
              period: 1,
              isRunning: false,
              resetComplete: true,
              resetEvents: true,
            });
          setTimeout(() => {
            lastServerUpdateRef.current = 0;
          }, 300);
        } catch (err) {
          console.error("Reset zápasu zlyhal:", err);
        }
      }
      resetInProgressRef.current = false;
    };
    const nextPeriod = async () => {
      if (match?.status === "completed") return;
      if (period >= totalPeriods) return;
      if (isRunningRef.current) {
        await stopTimerAndSave();
      }
      const newPeriodNum = period + 1;
      if (window.db && matchId) {
        try {
          const matchRef = doc(window.db, "matches", matchId);
          await updateDoc(matchRef, {
            currentPeriod: newPeriodNum,
            status: "paused",
            manualTimeOffset: 0,
            updatedAt: Timestamp.now(),
          });
          setPeriod(newPeriodNum);
          periodRef.current = newPeriodNum;
          setDisplaySeconds(0);
          displaySecondsRef.current = 0;
          if (onTimeUpdate)
            onTimeUpdate({
              totalSeconds: 0,
              period: newPeriodNum,
              isRunning: false,
            });
        } catch (err) {}
      }
    };
    const prevPeriod = async () => {
      if (match?.status === "completed") return;
      if (period <= 1) return;
      if (isRunningRef.current) {
        await stopTimerAndSave();
      }
      const newPeriodNum = period - 1;
      if (window.db && matchId) {
        try {
          const matchRef = doc(window.db, "matches", matchId);
          await updateDoc(matchRef, {
            currentPeriod: newPeriodNum,
            status: "paused",
            manualTimeOffset: 0,
            updatedAt: Timestamp.now(),
          });
          setPeriod(newPeriodNum);
          periodRef.current = newPeriodNum;
          setDisplaySeconds(0);
          displaySecondsRef.current = 0;
          if (onTimeUpdate)
            onTimeUpdate({
              totalSeconds: 0,
              period: newPeriodNum,
              isRunning: false,
            });
        } catch (err) {}
      }
    };
    const endMatch = async () => {
      if (window.db && matchId) {
        try {
          if (isRunningRef.current) {
            stopLocalInterval();
            setIsRunning(false);
            isRunningRef.current = false;
          }
          const eventsRef = collection(window.db, "matchEvents");
          const q = query(eventsRef, where("matchId", "==", matchId));
          const eventsSnapshot = await getDocs(q);
          let homeGoals = 0;
          let awayGoals = 0;
          eventsSnapshot.forEach((eventDoc) => {
            const event = eventDoc.data();
            if (event.eventType === "goal") {
              if (event.team === "home") {
                homeGoals++;
              } else if (event.team === "away") {
                awayGoals++;
              }
            }
          });
          const matchRef = doc(window.db, "matches", matchId);
          const matchSnap = await getDoc(matchRef);
          const currentMatchData = matchSnap.exists() ? matchSnap.data() : {};
          const updateData = {
            status: "completed",
            updatedAt: Timestamp.now(),
            homeScore: homeGoals,
            awayScore: awayGoals,
            finalScore: {
              home: homeGoals,
              away: awayGoals,
            },
            completedAt: Timestamp.now(),
            resultCalculatedFromEvents: true,
            currentPeriod: period,
          };
          const fieldsToPreserve = [
            "hallId",
            "categoryId",
            "categoryName",
            "groupName",
            "homeTeamIdentifier",
            "awayTeamIdentifier",
            "matchType",
            "isPlacementMatch",
            "placementRank",
            "scheduledTime",
            "manualTimeOffset",
          ];
          fieldsToPreserve.forEach((field) => {
            if (currentMatchData[field] !== undefined) {
              updateData[field] = currentMatchData[field];
            }
          });
          await updateDoc(matchRef, updateData);
          setShowEndMatchModal(false);
          if (onTimeUpdate)
            onTimeUpdate({
              totalSeconds: displaySeconds,
              period,
              isRunning: false,
              finalScore: {
                home: homeGoals,
                away: awayGoals,
              },
            });
          if (
            window.updateTeamNamesGlobally &&
            typeof window.updateTeamNamesGlobally === "function"
          ) {
            await window.updateTeamNamesGlobally();
          }
        } catch (err) {}
      }
    };
    const isMatchCompleted = match?.status === "completed";
    const isMinusMinuteDisabled = !canSubtractMinute();
    const isMinusSecondDisabled = !canSubtractSecond();
    const isPlusMinuteDisabled = !canAddMinute();
    const isPlusSecondDisabled = !canAddSecond();
    if (isMatchCompleted) {
      return React.createElement(
        "div",
        {
          className:
            "bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden",
        },
        !isManualResultMode &&
          React.createElement(
            "div",
            {
              className: "bg-gray-50 px-6 py-2 border-b border-gray-200",
            },
          React.createElement(
            "p",
            {
              className: "text-[10px] text-gray-500 mt-0.5",
            },
            `Trvanie periódy: ${periodDuration} min | Počet periód: ${totalPeriods}`,
          ),
        ),
        React.createElement(
          "div",
          {
            className: "p-6",
          },
          React.createElement(
            "div",
            {
              className: "text-center mb-4",
            },
            React.createElement(
              "div",
              {
                className:
                  "inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-green-50 text-green-700 text-sm",
              },
              React.createElement("i", {
                className: "fa-solid fa-flag-checkered",
              }),
              React.createElement(
                "span",
                {
                  className: "font-medium",
                },
                "Zápas bol ukončený",
              ),
            ),
          ),
          React.createElement(
            "div",
            {
              className: "flex flex-wrap items-center justify-center gap-2",
            },
            React.createElement(
              "button",
              {
                onClick: () => setShowResetModal(true),
                className:
                  "px-2.5 py-1 rounded font-medium transition-colors text-xs bg-yellow-500 hover:bg-yellow-600 text-white cursor-pointer",
              },
              React.createElement("i", {
                className: "fa-solid fa-arrow-rotate-left mr-1",
              }),
              "Reset",
            ),
          ),
        ),
        renderResetModal(),
      );
    }
    return React.createElement(
      "div",
      {
        className:
          "bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden",
      },
      !isManualResultMode &&
        React.createElement(
          "div",
          {
            className: "bg-gray-50 px-6 py-2 border-b border-gray-200",
          },
        React.createElement(
          "p",
          {
            className: "text-[10px] text-gray-500 mt-0.5",
          },
          `Trvanie periódy: ${periodDuration} min | Počet periód: ${totalPeriods}`,
        ),
      ),
      React.createElement(
        "div",
        {
          className: "px-6 pt-2 pb-6",
        },
        React.createElement(
          "div",
          {
            className: `flex flex-wrap items-center justify-center gap-1.5 mb-1 pt-1 ${isManualResultMode ? "" : "border-t border-gray-100"}`,
          },
          !isManualResultMode &&
            React.createElement(
              "button",
              {
                onClick: () => setShowEndMatchModal(true),
                className:
                  "px-2.5 py-1 rounded font-medium transition-colors text-xs bg-red-600 hover:bg-red-700 text-white cursor-pointer",
              },
            React.createElement("i", {
              className: "fa-solid fa-flag-checkered mr-1",
            }),
            "Ukončiť zápas",
          ),
          resultEntryMode === "manual" &&
            React.createElement(
              "button",
              {
                onClick: () => setShowManualResultModal(true),
                className:
                  "px-2.5 py-1 rounded font-medium transition-colors text-xs bg-blue-600 hover:bg-blue-700 text-white cursor-pointer",
              },
            React.createElement("i", {
              className: "fa-solid fa-pen-to-square mr-1",
            }),
            "Zadať výsledok manuálne",
          ),
          !isManualResultMode &&
            React.createElement(
              "button",
              {
                onClick: () => setShowForfeitModal(true),
                className:
                  "px-2.5 py-1 rounded font-medium transition-colors text-xs bg-purple-600 hover:bg-purple-700 text-white cursor-pointer",
              },
            React.createElement("i", {
              className: "fa-solid fa-gavel mr-1",
            }),
            "Kontumácia",
          ),
        ),
        !isManualResultMode &&
          React.createElement(
            "div",
            {
              className: "text-center mb-4",
            },
          React.createElement(
            "div",
            {
              className: "text-4xl font-mono font-bold text-gray-800",
            },
            formatTime(displaySeconds),
          ),
          React.createElement(
            "div",
            {
              className: "text-xs text-gray-500",
            },
            `Perióda ${period} / ${totalPeriods}`,
          ),
        ),
        !isManualResultMode &&
          React.createElement(
            "div",
            {
              className: "flex flex-wrap items-center justify-center gap-1.5 mb-1",
            },
          React.createElement(
            "button",
            {
              onClick: toggleTimer,
              disabled: isAtPeriodEnd,
              className: `px-2.5 py-1 rounded font-medium transition-colors text-xs ${isAtPeriodEnd ? "bg-gray-300 text-gray-500 cursor-not-allowed" : isRunning ? "bg-red-600 hover:bg-red-700 text-white cursor-pointer" : "bg-green-600 hover:bg-green-700 text-white cursor-pointer"}`,
            },
            React.createElement("i", {
              className: isRunning
                ? "fa-solid fa-stop mr-1"
                : "fa-solid fa-play mr-1",
            }),
            isRunning ? "Zastaviť" : "Spustiť",
          ),
          React.createElement(
            "span",
            {
              className: "text-gray-300 -mx-0.5 text-xs",
            },
            "|",
          ),
          React.createElement(React.Fragment, null,
            React.createElement(
              "button",
              {
                onClick: subtractMinute,
                disabled: isMinusMinuteDisabled,
                title: isMinusMinuteDisabled
                  ? displaySeconds < 60
                    ? "Nie je možné odpočítať minútu (menej ako 1 minúta)"
                    : ""
                  : "",
                className: `px-2 py-1 rounded font-medium transition-colors text-xs ${isMinusMinuteDisabled ? "bg-gray-100 text-gray-400 cursor-not-allowed" : "bg-gray-200 hover:bg-gray-300 text-gray-700 cursor-pointer"}`,
              },
              React.createElement("i", {
                className: "fa-solid fa-minus",
              }),
            ),
            React.createElement(
              "span",
              {
                className: "text-xs text-gray-600 px-0.5 font-medium",
              },
              "Min",
            ),
            React.createElement(
              "button",
              {
                onClick: addMinute,
                disabled: isPlusMinuteDisabled,
                title: isPlusMinuteDisabled
                  ? displaySeconds + 60 > periodLength
                    ? "Nie je možné pridať minútu (koniec periódy)"
                    : ""
                  : "",
                className: `px-2 py-1 rounded font-medium transition-colors text-xs ${isPlusMinuteDisabled ? "bg-gray-100 text-gray-400 cursor-not-allowed" : "bg-gray-200 hover:bg-gray-300 text-gray-700 cursor-pointer"}`,
              },
              React.createElement("i", {
                className: "fa-solid fa-plus",
              }),
            ),
            React.createElement(
              "span",
              {
                className: "text-gray-300 -mx-0.5 text-xs",
              },
              "|",
            ),
            React.createElement(
              "button",
              {
                onClick: subtractSecond,
                disabled: isMinusSecondDisabled,
                title: isMinusSecondDisabled
                  ? displaySeconds < 1
                    ? "Nie je možné odpočítať sekundu (menej ako 1 sekunda)"
                    : ""
                  : "",
                className: `px-2 py-1 rounded font-medium transition-colors text-xs ${isMinusSecondDisabled ? "bg-gray-100 text-gray-400 cursor-not-allowed" : "bg-gray-200 hover:bg-gray-300 text-gray-700 cursor-pointer"}`,
              },
              React.createElement("i", {
                className: "fa-solid fa-minus",
              }),
            ),
            React.createElement(
              "span",
              {
                className: "text-xs text-gray-600 px-0.5 font-medium",
              },
              "Sec",
            ),
            React.createElement(
              "button",
              {
                onClick: addSecond,
                disabled: isPlusSecondDisabled,
                title: isPlusSecondDisabled
                  ? displaySeconds + 1 > periodLength
                    ? "Nie je možné pridať sekundu (koniec periódy)"
                    : ""
                  : "",
                className: `px-2 py-1 rounded font-medium transition-colors text-xs ${isPlusSecondDisabled ? "bg-gray-100 text-gray-400 cursor-not-allowed" : "bg-gray-200 hover:bg-gray-300 text-gray-700 cursor-pointer"}`,
              },
              React.createElement("i", {
                className: "fa-solid fa-plus",
              }),
            ),
            React.createElement(
              "span",
              {
                className: "text-gray-300 -mx-0.5 text-xs",
              },
              "|",
            ),
            React.createElement(
              "button",
              {
                onClick: prevPeriod,
                disabled: period <= 1 || isRunning,
                title:
                  period <= 1
                    ? "Už ste na prvej perióde"
                    : isRunning
                      ? "Zastavte časovač pre prepnutie periódy"
                      : "",
                className: `px-2 py-1 rounded font-medium transition-colors text-xs ${period <= 1 || isRunning ? "bg-gray-100 text-gray-400 cursor-not-allowed" : "bg-gray-200 hover:bg-gray-300 text-gray-700 cursor-pointer"}`,
              },
              React.createElement("i", {
                className: "fa-solid fa-chevron-left",
              }),
            ),
            React.createElement(
              "span",
              {
                className: "text-xs text-gray-800 font-semibold px-0.5",
              },
              "Perióda",
            ),
            React.createElement(
              "button",
              {
                onClick: nextPeriod,
                disabled: period >= totalPeriods || isRunning,
                title:
                  period >= totalPeriods
                    ? "Už ste na poslednej perióde"
                    : isRunning
                      ? "Zastavte časovač pre prepnutie periódy"
                      : "",
                className: `px-2 py-1 rounded font-medium transition-colors text-xs ${period >= totalPeriods || isRunning ? "bg-gray-100 text-gray-400 cursor-not-allowed" : "bg-gray-200 hover:bg-gray-300 text-gray-700 cursor-pointer"}`,
              },
              React.createElement("i", {
                className: "fa-solid fa-chevron-right",
              }),
            ),
          ),
          React.createElement(
            "span",
            {
              className: "text-gray-300 -mx-0.5 text-xs",
            },
            "|",
          ),
          React.createElement(
            "button",
            {
              onClick: () => setShowResetModal(true),
              className:
                "px-2.5 py-1 rounded font-medium transition-colors text-xs bg-yellow-500 hover:bg-yellow-600 text-white cursor-pointer",
            },
            React.createElement("i", {
              className: "fa-solid fa-arrow-rotate-left mr-1",
            }),
            "Reset",
          ),
        ),
        !isManualResultMode &&
          React.createElement(
            "div",
            {
              className:
                "flex flex-wrap items-center justify-center gap-1.5 pt-2 border-t border-gray-100",
            },
          React.createElement(
            "button",
            {
              onClick: () => handleActionClick("goal"),
              className: getActionButtonClass("goal"),
            },
            "Gól",
          ),
          React.createElement(
            "button",
            {
              onClick: () => handleActionClick("7m"),
              className: getActionButtonClass("7m"),
            },
            "7m",
          ),
          React.createElement(
            "button",
            {
              onClick: () => handleActionClick("yellow"),
              className: getActionButtonClass("yellow"),
            },
            "ŽK",
          ),
          React.createElement(
            "button",
            {
              onClick: () => handleActionClick("red"),
              className: getActionButtonClass("red"),
            },
            "ČK",
          ),
          React.createElement(
            "button",
            {
              onClick: () => handleActionClick("blue"),
              className: getActionButtonClass("blue"),
            },
            "MK",
          ),
          React.createElement(
            "button",
            {
              onClick: () => handleActionClick("exclusion"),
              className: getActionButtonClass("exclusion"),
            },
            "Vylúčenie",
          ),
        ),
      ),
      renderEndMatchModal(),
      renderForfeitModal(),
      renderManualResultModal(),
      renderResetModal(),
    );
  },
);
const StickyMatchHeader = ({
  match,
  matchId,
  homeTeamName,
  awayTeamName,
  homeScore,
  awayScore,
  categoryName,
  categoryColor,
  lighterCategoryColor,
  matchColors,
  isResultAvailable,
  categorySettings,
}) => {
  const [isVisible, setIsVisible] = React.useState(false);
  const [currentHomeScore, setCurrentHomeScore] = React.useState(
    homeScore ?? 0,
  );
  const [currentAwayScore, setCurrentAwayScore] = React.useState(
    awayScore ?? 0,
  );
  const [displayTime, setDisplayTime] = React.useState(0);
  const [currentPeriod, setCurrentPeriod] = React.useState(1);
  const [totalPeriods, setTotalPeriods] = React.useState(1);
  const [periodDuration, setPeriodDuration] = React.useState(20);
  const [matchStatus, setMatchStatus] = React.useState(
    match?.status || "scheduled",
  );
  const [targetRect, setTargetRect] = React.useState({
    left: 0,
    width: 0,
  });
  const headerRef = React.useRef(null);
  const periodDurationRef = React.useRef(20);
  const totalPeriodsRef = React.useRef(1);
  const matchStartedAtRef = React.useRef(null);
  const matchManualOffsetRef = React.useRef(0);
  const matchCurrentPeriodRef = React.useRef(1);
  const matchStatusRef = React.useRef("scheduled");
  React.useEffect(() => {
    const handleScroll = () => {
      setIsVisible(window.scrollY > 150);
    };
    window.addEventListener("scroll", handleScroll, {
      passive: true,
    });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);
  React.useEffect(() => {
    const targetEl = document.getElementById("match-events-box");
    if (!targetEl) return;
    const leftMenu = document.getElementById("left-menu");
    const placeholder = document.querySelector(
      "#main-content-area > .flex-shrink-0",
    );
    let settleTimer = null;
    const updateRect = () => {
      const rect = targetEl.getBoundingClientRect();
      setTargetRect({
        left: rect.left,
        width: rect.width,
      });
    };
    const scheduleSettleMeasurements = () => {
      if (settleTimer) clearInterval(settleTimer);
      let elapsed = 0;
      settleTimer = setInterval(() => {
        updateRect();
        elapsed += 50;
        if (elapsed >= 350) {
          clearInterval(settleTimer);
          settleTimer = null;
        }
      }, 50);
    };
    updateRect();
    let resizeObserver = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        updateRect();
      });
      resizeObserver.observe(targetEl);
    }
    let menuObserver = null;
    if (leftMenu) {
      menuObserver = new MutationObserver(() => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            updateRect();
            scheduleSettleMeasurements();
          });
        });
      });
      menuObserver.observe(leftMenu, {
        attributes: true,
        attributeFilter: ["class", "style"],
      });
    }
    let placeholderObserver = null;
    if (placeholder) {
      placeholderObserver = new MutationObserver(() => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            updateRect();
            scheduleSettleMeasurements();
          });
        });
      });
      placeholderObserver.observe(placeholder, {
        attributes: true,
        attributeFilter: ["class", "style"],
      });
    }
    window.addEventListener("resize", updateRect);
    let lastDpr = window.devicePixelRatio;
    const checkZoom = () => {
      if (window.devicePixelRatio !== lastDpr) {
        lastDpr = window.devicePixelRatio;
        updateRect();
      }
    };
    const zoomInterval = setInterval(checkZoom, 300);
    return () => {
      if (resizeObserver) resizeObserver.disconnect();
      if (menuObserver) menuObserver.disconnect();
      if (placeholderObserver) placeholderObserver.disconnect();
      window.removeEventListener("resize", updateRect);
      clearInterval(zoomInterval);
      if (settleTimer) clearInterval(settleTimer);
    };
  }, []);
  React.useEffect(() => {
    if (!headerRef.current) return;
    if (isVisible) {
      headerRef.current.style.transform = "translateY(0)";
      headerRef.current.style.opacity = "1";
    } else {
      headerRef.current.style.transform = "translateY(-100%)";
      headerRef.current.style.opacity = "0";
    }
  }, [isVisible]);
  React.useEffect(() => {
    if (categorySettings) {
      if (categorySettings.periods !== undefined) {
        setTotalPeriods(categorySettings.periods);
        totalPeriodsRef.current = categorySettings.periods;
      }
      if (categorySettings.periodDuration !== undefined) {
        setPeriodDuration(categorySettings.periodDuration);
        periodDurationRef.current = categorySettings.periodDuration;
      }
    } else if (
      match?.categoryId &&
      window.categorySettings &&
      window.categorySettings[match.categoryId]
    ) {
      const cs = window.categorySettings[match.categoryId];
      if (cs.periods !== undefined) {
        setTotalPeriods(cs.periods);
        totalPeriodsRef.current = cs.periods;
      }
      if (cs.periodDuration !== undefined) {
        setPeriodDuration(cs.periodDuration);
        periodDurationRef.current = cs.periodDuration;
      }
    }
  }, [categorySettings, match?.categoryId]);
  React.useEffect(() => {
    if (!window.db || !matchId) return;
    const matchRef = doc(window.db, "matches", matchId);
    const unsubscribe = onSnapshot(
      matchRef,
      (docSnap) => {
        if (!docSnap.exists()) return;
        const data = docSnap.data();
        matchStartedAtRef.current = data.startedAt || null;
        matchManualOffsetRef.current = data.manualTimeOffset || 0;
        matchCurrentPeriodRef.current = data.currentPeriod || 1;
        matchStatusRef.current = data.status || "scheduled";
        setCurrentPeriod(data.currentPeriod || 1);
        setMatchStatus(data.status || "scheduled");
        if (data.homeScore !== undefined && data.homeScore !== null) {
          setCurrentHomeScore(data.homeScore);
        }
        if (data.awayScore !== undefined && data.awayScore !== null) {
          setCurrentAwayScore(data.awayScore);
        }
      },
      (error) => {},
    );
    return () => unsubscribe();
  }, [matchId]);
  React.useEffect(() => {
    if (!window.db || !matchId) return;
    const eventsRef = collection(window.db, "matchEvents");
    const q = query(eventsRef, where("matchId", "==", matchId));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        let homeGoals = 0;
        let awayGoals = 0;
        snapshot.forEach((eventDoc) => {
          const event = eventDoc.data();
          if (event.eventType === "goal") {
            if (event.team === "home") homeGoals++;
            else if (event.team === "away") awayGoals++;
          }
        });
        setCurrentHomeScore(homeGoals);
        setCurrentAwayScore(awayGoals);
      },
      (error) => {},
    );
    return () => unsubscribe();
  }, [matchId]);
  React.useEffect(() => {
    const updateTime = () => {
      const periodLength = periodDurationRef.current * 60;
      const currentPeriodNum = matchCurrentPeriodRef.current || 1;
      const status = matchStatusRef.current;
      let currentPeriodTime = matchManualOffsetRef.current || 0;
      if (status === "in-progress" && matchStartedAtRef.current) {
        const startedAtMs = matchStartedAtRef.current.toDate
          ? matchStartedAtRef.current.toDate().getTime()
          : new Date(matchStartedAtRef.current).getTime();
        const elapsed = Math.floor((Date.now() - startedAtMs) / 1000);
        currentPeriodTime = (matchManualOffsetRef.current || 0) + elapsed;
        if (currentPeriodTime > periodLength) currentPeriodTime = periodLength;
      }
      const totalTime =
        (currentPeriodNum - 1) * periodLength + currentPeriodTime;
      setDisplayTime(totalTime);
    };
    updateTime();
    const interval = setInterval(updateTime, 100);
    return () => clearInterval(interval);
  }, []);
  if (!isVisible) return null;
  const formatTime = (totalSeconds) => {
    const totalMins = Math.floor(Math.max(0, totalSeconds) / 60);
    const totalSecs = Math.max(0, totalSeconds) % 60;
    return `${totalMins.toString().padStart(2, "0")}:${totalSecs.toString().padStart(2, "0")}`;
  };
  const isCompleted = matchStatus === "completed";
  const showScore =
    isResultAvailable ||
    isCompleted ||
    currentHomeScore > 0 ||
    currentAwayScore > 0;
  if (targetRect.width === 0) return null;
  return React.createElement(
    "div",
    {
      ref: headerRef,
      className:
        "fixed z-40 bg-white shadow-md border border-gray-200 rounded-xl",
      style: {
        top: "0px",
        left: `${targetRect.left}px`,
        width: `${targetRect.width}px`,
        maxWidth: `${targetRect.width}px`,
        transform: isVisible ? "translateY(0)" : "translateY(-100%)",
        transition: "transform 0.5s ease, opacity 0.5s ease",
        opacity: isVisible ? 1 : 0,
      },
    },
    React.createElement(
      "div",
      {
        className: "px-4 py-3 flex items-center justify-between gap-4",
      },
      React.createElement("div", {
        className: "w-20",
      }),
      React.createElement(
        "div",
        {
          className: "flex items-center gap-2 flex-1 justify-center min-w-0",
        },
        React.createElement(
          "span",
          {
            className:
              "font-semibold text-gray-800 text-base truncate max-w-[22%] text-right",
          },
          homeTeamName,
        ),
        React.createElement(
          "div",
          {
            className:
              "px-3 py-1.5 rounded-lg font-bold text-xl whitespace-nowrap min-w-[40px] text-center",
            style: {
              backgroundColor: matchColors.backgroundColor,
              color: matchColors.textColor,
            },
          },
          showScore ? currentHomeScore : "0",
        ),
        React.createElement(
          "div",
          {
            className:
              "flex flex-col items-center justify-center px-2 min-w-[85px]",
          },
          React.createElement(
            "div",
            {
              className:
                "text-lg font-mono font-bold text-gray-800 whitespace-nowrap",
            },
            isCompleted ? "Koniec" : formatTime(displayTime),
          ),
          React.createElement(
            "div",
            {
              className: "text-xs font-medium text-gray-500 whitespace-nowrap",
            },
            `P${currentPeriod}/${totalPeriods}`,
          ),
        ),
        React.createElement(
          "div",
          {
            className:
              "px-3 py-1.5 rounded-lg font-bold text-xl whitespace-nowrap min-w-[40px] text-center",
            style: {
              backgroundColor: matchColors.backgroundColor,
              color: matchColors.textColor,
            },
          },
          showScore ? currentAwayScore : "0",
        ),
        React.createElement(
          "span",
          {
            className:
              "font-semibold text-gray-800 text-base truncate max-w-[22%] text-left",
          },
          awayTeamName,
        ),
      ),
      React.createElement("div", {
        className: "w-20",
      }),
    ),
  );
};
const PlayerDisplay = ({
  event,
  isHomeEvent,
  loadMemberDetails,
  teamNames,
  match,
  homeActiveJerseyColor,
  awayActiveJerseyColor,
}) => {
  const [memberData, setMemberData] = React.useState({
    name: "",
    jerseyNumber: "",
    jerseyNumber2: "",
  });
  const [loading, setLoading] = React.useState(true);
  const teamName = isHomeEvent
    ? teamNames?.[match.homeTeamIdentifier] ||
      getDisplayTeamName(match.homeTeamIdentifier)
    : teamNames?.[match.awayTeamIdentifier] ||
      getDisplayTeamName(match.awayTeamIdentifier);
  React.useEffect(() => {
    const loadData = async () => {
      const data = await loadMemberDetails(
        event.userId,
        event.categoryName,
        teamName,
        event.memberTypeKey,
        event.memberIndex,
        event.id,
      );
      setMemberData(data);
      setLoading(false);
    };
    loadData();
  }, [
    event.userId,
    event.categoryName,
    teamName,
    event.memberTypeKey,
    event.memberIndex,
  ]);
  if (loading)
    return React.createElement(
      "span",
      {
        className: "text-gray-400 text-xs",
      },
      "",
    );
  const displayName = memberData.name;
  const activeColorForTeam = isHomeEvent
    ? homeActiveJerseyColor
    : awayActiveJerseyColor;
  const jerseyNumber =
    activeColorForTeam === "home"
      ? memberData.jerseyNumber || ""
      : memberData.jerseyNumber2 || "";
  const jerseyBadge =
    jerseyNumber &&
    React.createElement(
      "span",
      {
        className:
          "inline-flex items-center justify-center bg-gray-100 text-gray-600 rounded-full w-6 h-6 text-xs font-mono font-bold flex-shrink-0",
      },
      jerseyNumber,
    );
  if (isHomeEvent) {
    return React.createElement(
      "div",
      {
        className: "flex items-center justify-start gap-2 min-w-0",
      },
      jerseyBadge,
      React.createElement(
        "span",
        {
          className:
            "text-gray-800 text-xs sm:text-sm truncate max-w-[110px] sm:max-w-none",
        },
        displayName,
      ),
    );
  }
  return React.createElement(
    "div",
    {
      className: "flex items-center justify-end gap-2 min-w-0",
    },
    React.createElement(
      "span",
      {
        className:
          "text-gray-800 text-xs sm:text-sm truncate max-w-[110px] sm:max-w-none",
      },
      displayName,
    ),
    jerseyBadge,
  );
};
const MatchDetailView = ({
  match,
  teamNames,
  onBack,
  hallInfo,
  categoryDrawColors,
  groupsData,
  allMatches,
  currentMatchIndex,
  onNavigate,
  onMatchUpdate,
}) => {
  const dateTime = formatMatchDateTime(match.scheduledTime);
  const [currentHomeScore, setCurrentHomeScore] = React.useState(
    match.homeScore,
  );
  const [currentAwayScore, setCurrentAwayScore] = React.useState(
    match.awayScore,
  );
  const isResultAvailable =
    currentHomeScore !== undefined &&
    currentHomeScore !== null &&
    currentAwayScore !== undefined &&
    currentAwayScore !== null;
  const homeTeamDisplay =
    teamNames[match.homeTeamIdentifier] ||
    getDisplayTeamName(match.homeTeamIdentifier);
  const awayTeamDisplay =
    teamNames[match.awayTeamIdentifier] ||
    getDisplayTeamName(match.awayTeamIdentifier);
  const categoryDisplayName =
    match.categoryName ||
    (match.categoryId && window.categoriesData
      ? window.categoriesData[match.categoryId]
      : null);
  const categoryColor = getCategoryDrawColor(match.categoryId);
  const lighterCategoryColor = getLighterColor(categoryColor);
  const matchColors = getMatchColors(match, groupsData);
  const matchTimerRef = React.useRef(null);
  const [categorySettings, setCategorySettings] = React.useState(null);
  const [loadingSettings, setLoadingSettings] = React.useState(true);
  const [currentMatchStatus, setCurrentMatchStatus] = React.useState(
    match.status || "scheduled",
  );
  const [homeTeamMappedName, setHomeTeamMappedName] =
    React.useState(homeTeamDisplay);
  const [awayTeamMappedName, setAwayTeamMappedName] =
    React.useState(awayTeamDisplay);
  const [showStickyHeader, setShowStickyHeader] = React.useState(false);
  const [matchEvents, setMatchEvents] = React.useState([]);
  const [eventsLoading, setEventsLoading] = React.useState(true);
  const [calculatedHomeScore, setCalculatedHomeScore] = React.useState(0);
  const [calculatedAwayScore, setCalculatedAwayScore] = React.useState(0);
  const [useCalculatedScore, setUseCalculatedScore] = React.useState(false);
  const [editingEventId, setEditingEventId] = React.useState(null);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] =
    React.useState(false);
  const [eventToDelete, setEventToDelete] = React.useState(null);
  const [deleteLoading, setDeleteLoading] = React.useState(false);
  const [blueCardSuspensions, setBlueCardSuspensions] = React.useState({});
  const [suspensionMatchesCount, setSuspensionMatchesCount] = React.useState(1);
  const [globalResultEntryMode, setGlobalResultEntryMode] =
    React.useState("manual");
  const [hallResultEntryMode, setHallResultEntryMode] =
    React.useState(null);
  const resultEntryMode =
    hallResultEntryMode || globalResultEntryMode || "manual";
  const [allMatchesForTeam, setAllMatchesForTeam] = React.useState([]);
  const [homeActiveJerseyColor, setHomeActiveJerseyColor] =
    React.useState("home");
  const [awayActiveJerseyColor, setAwayActiveJerseyColor] =
    React.useState("home");
  const [homeJerseyColors, setHomeJerseyColors] = React.useState({
    home: "",
    away: "",
  });
  const [awayJerseyColors, setAwayJerseyColors] = React.useState({
    home: "",
    away: "",
  });
  const [isMappingReady, setIsMappingReady] = React.useState(() => {
    try {
      return window.teamNameReplacer?.isMappingReady?.() === true;
    } catch (e) {
      return false;
    }
  });
  React.useEffect(() => {
    if (!window.db || !match.id) return;
    const eventsRef = collection(window.db, "matchEvents");
    const q = query(
      eventsRef,
      where("matchId", "==", match.id),
      where("eventType", "==", "jersey_color_change"),
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        let latestHome = null;
        let latestAway = null;
        snapshot.forEach((doc) => {
          const event = doc.data();
          const ts =
            event.timestamp?.toDate?.()?.getTime() ||
            event.createdAt?.toDate?.()?.getTime() ||
            0;
          if (event.team === "home") {
            if (!latestHome || ts > latestHome.ts) {
              latestHome = {
                ts,
                value: event.eventSubtype,
              };
            }
          } else if (event.team === "away") {
            if (!latestAway || ts > latestAway.ts) {
              latestAway = {
                ts,
                value: event.eventSubtype,
              };
            }
          }
        });
        if (
          latestHome &&
          (latestHome.value === "home" || latestHome.value === "away")
        ) {
          setHomeActiveJerseyColor(latestHome.value);
        }
        if (
          latestAway &&
          (latestAway.value === "home" || latestAway.value === "away")
        ) {
          setAwayActiveJerseyColor(latestAway.value);
        }
      },
      (error) => {},
    );
    return () => unsubscribe();
  }, [match.id]);
  React.useEffect(() => {
    if (!window.db || !categoryDisplayName) return;
    const loadColorsForTeam = async (teamDisplayName, setter) => {
      try {
        const usersRef = collection(window.db, "users");
        const usersSnapshot = await getDocs(usersRef);
        for (const userDoc of usersSnapshot.docs) {
          const userData = userDoc.data();
          const teams = userData.teams || {};
          for (const [categoryKey, teamsArray] of Object.entries(teams)) {
            if (categoryKey !== categoryDisplayName) continue;
            const foundTeam = (teamsArray || []).find(
              (t) => t.teamName === teamDisplayName,
            );
            if (foundTeam) {
              setter({
                home: foundTeam.jerseyHomeColor || "",
                away: foundTeam.jerseyAwayColor || "",
              });
              return;
            }
          }
        }
      } catch (err) {}
    };
    if (homeTeamDisplay && categoryDisplayName) {
      loadColorsForTeam(homeTeamDisplay, setHomeJerseyColors);
    }
    if (awayTeamDisplay && categoryDisplayName) {
      loadColorsForTeam(awayTeamDisplay, setAwayJerseyColors);
    }
  }, [homeTeamDisplay, awayTeamDisplay, categoryDisplayName]);
  React.useEffect(() => {
    setHomeTeamMappedName(homeTeamDisplay);
    setAwayTeamMappedName(awayTeamDisplay);
  }, [match.id]);
  React.useEffect(() => {
    if (isMappingReady) return;
    const categoryNameForMatch =
      match?.categoryName ||
      (match?.categoryId && window.categoriesData
        ? window.categoriesData[match.categoryId]
        : null);
    if (!categoryNameForMatch) return;
    const homeIsMapped =
      homeTeamDisplay && !homeTeamDisplay.includes(categoryNameForMatch);
    const awayIsMapped =
      awayTeamDisplay && !awayTeamDisplay.includes(categoryNameForMatch);
    if (homeIsMapped || awayIsMapped) {
      setIsMappingReady(true);
    }
  }, [
    homeTeamDisplay,
    awayTeamDisplay,
    match?.categoryName,
    match?.categoryId,
    isMappingReady,
  ]);
  React.useEffect(() => {
    try {
      if (window.teamNameReplacer?.isMappingReady?.() === true) {
        setIsMappingReady(true);
      }
    } catch (e) {}
    const handleMappingReady = () => {
      setIsMappingReady(true);
    };
    const handleTeamNamesReplaced = () => {
      setIsMappingReady(true);
    };
    window.addEventListener("teamNameMappingReady", handleMappingReady);
    window.addEventListener("teamNamesReplaced", handleTeamNamesReplaced);
    return () => {
      window.removeEventListener("teamNameMappingReady", handleMappingReady);
      window.removeEventListener("teamNamesReplaced", handleTeamNamesReplaced);
    };
  }, []);
  const loadSuspensionSettings = async () => {
    if (!window.db) return;
    try {
      const settingsRef = doc(window.db, "settings", "table");
      const settingsSnap = await getDoc(settingsRef);
      if (settingsSnap.exists()) {
        const data = settingsSnap.data();
        const matches = data.blueCardSuspensionMatches || 1;
        setSuspensionMatchesCount(matches);
      }
    } catch (err) {}
  };
  const loadTeamMatches = async (teamName, categoryName) => {
    if (!window.db || !teamName) {
      return [];
    }
    try {
      let resolvedTeamName = teamName;
      if (categoryName && teamName && teamName.includes(categoryName)) {
        if (
          window.matchTracker &&
          typeof window.matchTracker.getTeamNameByDisplayId === "function"
        ) {
          try {
            const mapped = await resolveTeamNameViaTeamManager(teamName);
            if (mapped && mapped !== teamName && mapped !== "null") {
              resolvedTeamName = mapped;
            } else {
              await new Promise((resolve) => setTimeout(resolve, 1000));
              const retryMapped = await resolveTeamNameViaTeamManager(teamName);
              if (
                retryMapped &&
                retryMapped !== teamName &&
                retryMapped !== "null"
              ) {
                resolvedTeamName = retryMapped;
              }
            }
          } catch (err) {}
        }
      }
      const matchesRef = collection(window.db, "matches");
      const matchesSnapshot = await getDocs(matchesRef);
      const teamMatches = [];
      for (const doc of matchesSnapshot.docs) {
        const matchData = doc.data();
        let matchCategoryName = matchData.categoryName;
        if (
          !matchCategoryName &&
          matchData.categoryId &&
          window.categoriesData
        ) {
          matchCategoryName = window.categoriesData[matchData.categoryId];
        }
        if (
          categoryName &&
          matchCategoryName &&
          matchCategoryName !== categoryName
        ) {
          continue;
        }
        let homeTeamName =
          matchData.homeTeamName || matchData.homeTeamIdentifier;
        let awayTeamName =
          matchData.awayTeamName || matchData.awayTeamIdentifier;
        const originalHome = homeTeamName;
        const originalAway = awayTeamName;
        if (
          homeTeamName &&
          matchCategoryName &&
          homeTeamName.includes(matchCategoryName)
        ) {
          if (
            window.matchTracker &&
            typeof window.matchTracker.getTeamNameByDisplayId === "function"
          ) {
            try {
              const mapped = await resolveTeamNameViaTeamManager(homeTeamName);
              if (mapped && mapped !== homeTeamName) {
                homeTeamName = mapped;
              }
            } catch (e) {}
          }
        }
        if (
          awayTeamName &&
          matchCategoryName &&
          awayTeamName.includes(matchCategoryName)
        ) {
          if (
            window.matchTracker &&
            typeof window.matchTracker.getTeamNameByDisplayId === "function"
          ) {
            try {
              const mapped = await resolveTeamNameViaTeamManager(awayTeamName);
              if (mapped && mapped !== awayTeamName) {
                awayTeamName = mapped;
              }
            } catch (e) {}
          }
        }
        const homeMatch = homeTeamName === resolvedTeamName;
        const awayMatch = awayTeamName === resolvedTeamName;
        if (homeMatch || awayMatch) {
          teamMatches.push({
            id: doc.id,
            ...matchData,
            homeTeamName,
            awayTeamName,
            scheduledTimeDate: matchData.scheduledTime?.toDate(),
          });
        }
      }
      teamMatches.sort((a, b) => {
        const timeA = a.scheduledTimeDate?.getTime() || 0;
        const timeB = b.scheduledTimeDate?.getTime() || 0;
        return timeA - timeB;
      });
      return teamMatches;
    } catch (err) {
      return [];
    }
  };
  const calculateBlueCardSuspensions = async () => {
    if (!window.db || !match.id) return;
    if (!isMappingReady) {
      return;
    }
    try {
      const categoryNameForMatch =
        match.categoryName ||
        (match.categoryId && window.categoriesData
          ? window.categoriesData[match.categoryId]
          : null);
      const homeTeamMatches = await loadTeamMatches(
        homeTeamDisplay,
        categoryNameForMatch,
      );
      const awayTeamMatches = await loadTeamMatches(
        awayTeamDisplay,
        categoryNameForMatch,
      );
      await calculateBlueCardSuspensionsRealTime(
        homeTeamMatches,
        awayTeamMatches,
        homeTeamDisplay,
        awayTeamDisplay,
      );
    } catch (err) {}
  };
  const resolveTeamNameForMatch = async (teamName, categoryName) => {
    if (!teamName) return teamName;
    if (
      window.matchTracker &&
      typeof window.matchTracker.getTeamNameByDisplayId === "function"
    ) {
      try {
        const mappedName = await resolveTeamNameViaTeamManager(teamName);
        if (mappedName && mappedName !== teamName) {
          return mappedName;
        }
      } catch (err) {}
    }
    return teamName;
  };
  const calculateBlueCardSuspensionsRealTime = async (
    homeTeamMatches,
    awayTeamMatches,
    homeTeamDisplayLocal,
    awayTeamDisplayLocal,
  ) => {
    if (!window.db || !match.id) return;
    try {
      const eventsRef = collection(window.db, "matchEvents");
      const eventsSnapshot = await getDocs(eventsRef);
      const usersSnapshot = await getDocs(collection(window.db, "users"));
      const suspensions = {};
      const currentMatchIndexHome = homeTeamMatches.findIndex(
        (m) => m.id === match.id,
      );
      const currentMatchIndexAway = awayTeamMatches.findIndex(
        (m) => m.id === match.id,
      );
      const categoryNameForMatch =
        match.categoryName ||
        (match.categoryId && window.categoriesData
          ? window.categoriesData[match.categoryId]
          : null);
      if (currentMatchIndexHome !== -1) {
        const resolvedHomeTeamName = await resolveTeamNameForMatch(
          homeTeamDisplayLocal,
          categoryNameForMatch,
        );
        let foundHomeTeamInUsers = false;
        for (const userDoc of usersSnapshot.docs) {
          const userData = userDoc.data();
          const teams = userData.teams || {};
          for (const [categoryKey, teamsArray] of Object.entries(teams)) {
            const foundTeam = (teamsArray || []).find(
              (t) => t.teamName === resolvedHomeTeamName,
            );
            if (foundTeam) {
              foundHomeTeamInUsers = true;
              const allMembers = [];
              if (
                foundTeam.playerDetails &&
                Array.isArray(foundTeam.playerDetails)
              ) {
                foundTeam.playerDetails.forEach((player, idx) => {
                  allMembers.push({
                    userId: userDoc.id,
                    memberTypeKey: "playerDetails",
                    memberIndex: idx,
                    name:
                      `${player.firstName || ""} ${player.lastName || ""}`.trim() ||
                      "Neznámy hráč",
                    jerseyNumber: player.jerseyNumber || "",
                    type: "Hráč",
                  });
                });
              }
              if (
                foundTeam.menTeamMemberDetails &&
                Array.isArray(foundTeam.menTeamMemberDetails)
              ) {
                foundTeam.menTeamMemberDetails.forEach((member, idx) => {
                  allMembers.push({
                    userId: userDoc.id,
                    memberTypeKey: "menTeamMemberDetails",
                    memberIndex: idx,
                    name:
                      `${member.firstName || ""} ${member.lastName || ""}`.trim() ||
                      "Neznámy člen RT",
                    jerseyNumber: "",
                    type: "Člen RT (muž)",
                  });
                });
              }
              if (
                foundTeam.womenTeamMemberDetails &&
                Array.isArray(foundTeam.womenTeamMemberDetails)
              ) {
                foundTeam.womenTeamMemberDetails.forEach((member, idx) => {
                  allMembers.push({
                    userId: userDoc.id,
                    memberTypeKey: "womenTeamMemberDetails",
                    memberIndex: idx,
                    name:
                      `${member.firstName || ""} ${member.lastName || ""}`.trim() ||
                      "Neznámy člen RT",
                    jerseyNumber: "",
                    type: "Člen RT (žena)",
                  });
                });
              }
              for (const member of allMembers) {
                const memberKey = `${userDoc.id}_${member.memberTypeKey}_${member.memberIndex}`;
                const blueCardEvents = [];
                eventsSnapshot.forEach((eventDoc) => {
                  const event = eventDoc.data();
                  if (
                    event.eventType === "card" &&
                    event.eventSubtype === "blue" &&
                    event.userId === member.userId &&
                    event.memberTypeKey === member.memberTypeKey &&
                    event.memberIndex === member.memberIndex
                  ) {
                    const matchIdOfEvent = event.matchId;
                    const matchIndex = homeTeamMatches.findIndex(
                      (m) => m.id === matchIdOfEvent,
                    );
                    if (
                      matchIndex !== -1 &&
                      matchIndex < currentMatchIndexHome
                    ) {
                      blueCardEvents.push({
                        matchIndex: matchIndex,
                        matchId: matchIdOfEvent,
                      });
                    }
                  }
                });
                if (blueCardEvents.length > 0) {
                  const lastBlueEvent =
                    blueCardEvents[blueCardEvents.length - 1];
                  const matchesSinceLastBlue =
                    currentMatchIndexHome - lastBlueEvent.matchIndex;
                  if (
                    matchesSinceLastBlue >= 1 &&
                    matchesSinceLastBlue <= suspensionMatchesCount
                  ) {
                    const remainingMatches =
                      suspensionMatchesCount - (matchesSinceLastBlue - 1);
                    suspensions[memberKey] = {
                      isExcludedByBlueCard: true,
                      remainingMatches: remainingMatches,
                      totalSuspensionMatches: suspensionMatchesCount,
                      playerName: member.name,
                      jerseyNumber: member.jerseyNumber,
                      memberType: member.type,
                      reason: `Modrá karta v zápase č. ${lastBlueEvent.matchIndex + 1}`,
                    };
                  }
                }
              }
              break;
            }
          }
          if (foundHomeTeamInUsers) break;
        }
      }
      if (currentMatchIndexAway !== -1) {
        const resolvedAwayTeamName = await resolveTeamNameForMatch(
          awayTeamDisplayLocal,
          categoryNameForMatch,
        );
        let foundAwayTeamInUsers = false;
        for (const userDoc of usersSnapshot.docs) {
          const userData = userDoc.data();
          const teams = userData.teams || {};
          for (const [categoryKey, teamsArray] of Object.entries(teams)) {
            const foundTeam = (teamsArray || []).find(
              (t) => t.teamName === resolvedAwayTeamName,
            );
            if (foundTeam) {
              foundAwayTeamInUsers = true;
              const allMembers = [];
              if (
                foundTeam.playerDetails &&
                Array.isArray(foundTeam.playerDetails)
              ) {
                foundTeam.playerDetails.forEach((player, idx) => {
                  allMembers.push({
                    userId: userDoc.id,
                    memberTypeKey: "playerDetails",
                    memberIndex: idx,
                    name:
                      `${player.firstName || ""} ${player.lastName || ""}`.trim() ||
                      "Neznámy hráč",
                    jerseyNumber: player.jerseyNumber || "",
                    type: "Hráč",
                  });
                });
              }
              if (
                foundTeam.menTeamMemberDetails &&
                Array.isArray(foundTeam.menTeamMemberDetails)
              ) {
                foundTeam.menTeamMemberDetails.forEach((member, idx) => {
                  allMembers.push({
                    userId: userDoc.id,
                    memberTypeKey: "menTeamMemberDetails",
                    memberIndex: idx,
                    name:
                      `${member.firstName || ""} ${member.lastName || ""}`.trim() ||
                      "Neznámy člen RT",
                    jerseyNumber: "",
                    type: "Člen RT (muž)",
                  });
                });
              }
              if (
                foundTeam.womenTeamMemberDetails &&
                Array.isArray(foundTeam.womenTeamMemberDetails)
              ) {
                foundTeam.womenTeamMemberDetails.forEach((member, idx) => {
                  allMembers.push({
                    userId: userDoc.id,
                    memberTypeKey: "womenTeamMemberDetails",
                    memberIndex: idx,
                    name:
                      `${member.firstName || ""} ${member.lastName || ""}`.trim() ||
                      "Neznámy člen RT",
                    jerseyNumber: "",
                    type: "Člen RT (žena)",
                  });
                });
              }
              for (const member of allMembers) {
                const memberKey = `${userDoc.id}_${member.memberTypeKey}_${member.memberIndex}`;
                const blueCardEvents = [];
                eventsSnapshot.forEach((eventDoc) => {
                  const event = eventDoc.data();
                  if (
                    event.eventType === "card" &&
                    event.eventSubtype === "blue" &&
                    event.userId === member.userId &&
                    event.memberTypeKey === member.memberTypeKey &&
                    event.memberIndex === member.memberIndex
                  ) {
                    const matchIdOfEvent = event.matchId;
                    const matchIndex = awayTeamMatches.findIndex(
                      (m) => m.id === matchIdOfEvent,
                    );
                    if (
                      matchIndex !== -1 &&
                      matchIndex < currentMatchIndexAway
                    ) {
                      blueCardEvents.push({
                        matchIndex: matchIndex,
                        matchId: matchIdOfEvent,
                      });
                    }
                  }
                });
                if (blueCardEvents.length > 0) {
                  const lastBlueEvent =
                    blueCardEvents[blueCardEvents.length - 1];
                  const matchesSinceLastBlue =
                    currentMatchIndexAway - lastBlueEvent.matchIndex;
                  if (
                    matchesSinceLastBlue >= 1 &&
                    matchesSinceLastBlue <= suspensionMatchesCount
                  ) {
                    const remainingMatches =
                      suspensionMatchesCount - (matchesSinceLastBlue - 1);
                    suspensions[memberKey] = {
                      isExcludedByBlueCard: true,
                      remainingMatches: remainingMatches,
                      totalSuspensionMatches: suspensionMatchesCount,
                      playerName: member.name,
                      jerseyNumber: member.jerseyNumber,
                      memberType: member.type,
                      reason: `Modrá karta v zápase č. ${lastBlueEvent.matchIndex + 1}`,
                    };
                  }
                }
              }
              break;
            }
          }
          if (foundAwayTeamInUsers) break;
        }
      }
      setBlueCardSuspensions(suspensions);
    } catch (err) {}
  };
  const handleDeleteEvent = async () => {
    if (!eventToDelete || !window.db) return;
    setDeleteLoading(true);
    try {
      const eventRef = doc(window.db, "matchEvents", eventToDelete.id);
      await deleteDoc(eventRef);
      setShowDeleteConfirmModal(false);
      setEventToDelete(null);
    } catch (err) {
    } finally {
      setDeleteLoading(false);
    }
  };
  const openDeleteConfirmModal = (event, e) => {
    e.stopPropagation();
    setEventToDelete(event);
    setShowDeleteConfirmModal(true);
  };
  const startEditingEvent = (event, e) => {
    e.stopPropagation();
    setEditingEventId(event.id);
    if (
      matchTimerRef.current &&
      typeof matchTimerRef.current.setEditingMode === "function"
    ) {
      matchTimerRef.current.setEditingMode(true, event);
    }
    if (
      matchTimerRef.current &&
      typeof matchTimerRef.current.setSelectedActions === "function"
    ) {
      let actions = new Set();
      if (event.eventType === "goal") {
        if (event.eventSubtype === "converted_penalty") {
          actions.add("7m");
          actions.add("goal");
        } else {
          actions.add("goal");
        }
      } else if (event.eventType === "penalty") {
        actions.add("7m");
      } else if (event.eventType === "card") {
        if (event.eventSubtype === "yellow") actions.add("yellow");
        else if (event.eventSubtype === "red") actions.add("red");
        else if (event.eventSubtype === "blue") actions.add("blue");
      } else if (event.eventType === "exclusion") {
        actions.add("exclusion");
      }
      matchTimerRef.current.setSelectedActions(actions);
    }
  };
  const saveEditedEvent = async (teamType, member, eventId) => {
    if (!window.db || !eventId) return false;
    try {
      const selectedActionsSet =
        matchTimerRef.current?.getSelectedActions() || new Set();
      if (selectedActionsSet.size === 0) return false;
      let newEventType = "";
      let newEventSubtype = null;
      if (selectedActionsSet.has("7m") && selectedActionsSet.has("goal")) {
        newEventType = "goal";
        newEventSubtype = "converted_penalty";
      } else if (selectedActionsSet.has("goal")) {
        newEventType = "goal";
      } else if (selectedActionsSet.has("7m")) {
        newEventType = "penalty";
        newEventSubtype = "7m";
      } else if (selectedActionsSet.has("yellow")) {
        newEventType = "card";
        newEventSubtype = "yellow";
      } else if (selectedActionsSet.has("red")) {
        newEventType = "card";
        newEventSubtype = "red";
      } else if (selectedActionsSet.has("blue")) {
        newEventType = "card";
        newEventSubtype = "blue";
      } else if (selectedActionsSet.has("exclusion")) {
        newEventType = "exclusion";
      } else {
        return false;
      }
      let userId = null;
      let categoryNameForMatch =
        match.categoryName ||
        (match.categoryId && window.categoriesData
          ? window.categoriesData[match.categoryId]
          : null);
      let teamNameForSearch = null;
      if (teamType === "home") {
        teamNameForSearch =
          teamNames?.[match.homeTeamIdentifier] || match.homeTeamIdentifier;
      } else {
        teamNameForSearch =
          teamNames?.[match.awayTeamIdentifier] || match.awayTeamIdentifier;
      }
      if (window.db && teamNameForSearch && categoryNameForMatch) {
        try {
          const usersRef = collection(window.db, "users");
          const usersSnapshot = await getDocs(usersRef);
          for (const userDoc of usersSnapshot.docs) {
            const userData = userDoc.data();
            const teams = userData.teams || {};
            for (const [categoryKey, teamsArray] of Object.entries(teams)) {
              if (categoryKey !== categoryNameForMatch) continue;
              const foundTeam = (teamsArray || []).find(
                (t) => t.teamName === teamNameForSearch,
              );
              if (foundTeam) {
                let memberExists = false;
                if (member.typeKey === "playerDetails") {
                  if (
                    foundTeam.playerDetails &&
                    foundTeam.playerDetails[member.index]
                  ) {
                    memberExists = true;
                  }
                } else if (member.typeKey === "menTeamMemberDetails") {
                  if (
                    foundTeam.menTeamMemberDetails &&
                    foundTeam.menTeamMemberDetails[member.index]
                  ) {
                    memberExists = true;
                  }
                } else if (member.typeKey === "womenTeamMemberDetails") {
                  if (
                    foundTeam.womenTeamMemberDetails &&
                    foundTeam.womenTeamMemberDetails[member.index]
                  ) {
                    memberExists = true;
                  }
                }
                if (memberExists) {
                  userId = userDoc.id;
                  break;
                }
              }
            }
            if (userId) break;
          }
        } catch (err) {}
      }
      const eventRef = doc(window.db, "matchEvents", eventId);
      await updateDoc(eventRef, {
        eventType: newEventType,
        eventSubtype: newEventSubtype,
        team: teamType,
        memberType: member.type,
        memberTypeKey: member.typeKey,
        memberIndex: member.index,
        userId: userId,
        categoryName: categoryNameForMatch,
        updatedAt: Timestamp.now(),
      });
      setEditingEventId(null);
      if (
        matchTimerRef.current &&
        typeof matchTimerRef.current.clearEditingMode === "function"
      ) {
        matchTimerRef.current.clearEditingMode();
      }
      if (
        matchTimerRef.current &&
        typeof matchTimerRef.current.clearSelectedActions === "function"
      ) {
        matchTimerRef.current.clearSelectedActions();
      }
      return true;
    } catch (err) {
      return false;
    }
  };
  const cancelEditing = () => {
    setEditingEventId(null);
    if (
      matchTimerRef.current &&
      typeof matchTimerRef.current.clearEditingMode === "function"
    ) {
      matchTimerRef.current.clearEditingMode();
    }
    if (
      matchTimerRef.current &&
      typeof matchTimerRef.current.clearSelectedActions === "function"
    ) {
      matchTimerRef.current.clearSelectedActions();
    }
  };
  const calculateGoalsFromEvents = (events) => {
    let homeGoals = 0;
    let awayGoals = 0;
    events.forEach((event) => {
      if (event.eventType === "goal") {
        if (event.team === "home") {
          homeGoals++;
        } else if (event.team === "away") {
          awayGoals++;
        }
      }
    });
    return {
      homeGoals,
      awayGoals,
    };
  };
  React.useEffect(() => {
    if (!match.id || !homeTeamDisplay || !awayTeamDisplay) return;
    if (!isMappingReady) {
      return;
    }
    const categoryNameForMatch =
      match.categoryName ||
      (match.categoryId && window.categoriesData
        ? window.categoriesData[match.categoryId]
        : null);
    if (
      categoryNameForMatch &&
      homeTeamDisplay.includes(categoryNameForMatch)
    ) {
      return;
    }
    if (
      categoryNameForMatch &&
      awayTeamDisplay.includes(categoryNameForMatch)
    ) {
      return;
    }
    calculateBlueCardSuspensions();
  }, [
    match.id,
    homeTeamDisplay,
    awayTeamDisplay,
    suspensionMatchesCount,
    teamNames,
    isMappingReady,
  ]);
  React.useEffect(() => {
    if (!window.db || !match.id) return;
    if (!isMappingReady) {
      return;
    }
    const eventsRef = collection(window.db, "matchEvents");
    const q = query(
      eventsRef,
      where("eventType", "==", "card"),
      where("eventSubtype", "==", "blue"),
    );
    const unsubscribe = onSnapshot(
      q,
      async (snapshot) => {
        if (match.homeTeamIdentifier && match.awayTeamIdentifier) {
          const categoryNameForMatch =
            match.categoryName ||
            (match.categoryId && window.categoriesData
              ? window.categoriesData[match.categoryId]
              : null);
          const homeTeamDisplayLocal =
            teamNames[match.homeTeamIdentifier] ||
            getDisplayTeamName(match.homeTeamIdentifier);
          const awayTeamDisplayLocal =
            teamNames[match.awayTeamIdentifier] ||
            getDisplayTeamName(match.awayTeamIdentifier);
          if (
            categoryNameForMatch &&
            homeTeamDisplayLocal.includes(categoryNameForMatch)
          ) {
            return;
          }
          if (
            categoryNameForMatch &&
            awayTeamDisplayLocal.includes(categoryNameForMatch)
          ) {
            return;
          }
          const homeTeamMatches = await loadTeamMatches(
            homeTeamDisplayLocal,
            categoryNameForMatch,
          );
          const awayTeamMatches = await loadTeamMatches(
            awayTeamDisplayLocal,
            categoryNameForMatch,
          );
          await calculateBlueCardSuspensionsRealTime(
            homeTeamMatches,
            awayTeamMatches,
            homeTeamDisplayLocal,
            awayTeamDisplayLocal,
          );
        }
      },
      (error) => {},
    );
    return () => {
      unsubscribe();
    };
  }, [
    match.id,
    match.homeTeamIdentifier,
    match.awayTeamIdentifier,
    teamNames,
    isMappingReady,
  ]);
  React.useEffect(() => {
    loadSuspensionSettings();
  }, []);
  const currentUserId = window.globalUserProfileData?.id;
  React.useEffect(() => {
    if (!window.db) return;
    const settingsRef = doc(window.db, "settings", "table");
    const unsubscribe = onSnapshot(
      settingsRef,
      (snap) => {
        const data = snap.exists() ? snap.data() : {};
        setGlobalResultEntryMode(data.resultEntryMode || "manual");
      },
      (error) => {},
    );
    return () => {
      unsubscribe();
    };
  }, []);
  React.useEffect(() => {
    if (!window.db) return;
    if (!currentUserId) {
      setHallResultEntryMode(null);
      return;
    }
    const userRef = doc(window.db, "users", currentUserId);
    const unsubscribe = onSnapshot(
      userRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setHallResultEntryMode(
            data.resultEntryMode === "online" ||
              data.resultEntryMode === "manual"
              ? data.resultEntryMode
              : null,
          );
        } else {
          setHallResultEntryMode(null);
        }
      },
      (error) => {},
    );
    return () => {
      unsubscribe();
    };
  }, [currentUserId]);
  React.useEffect(() => {
    if (match.id && homeTeamDisplay && awayTeamDisplay && isMappingReady) {
      calculateBlueCardSuspensions();
    }
  }, [
    match.id,
    homeTeamDisplay,
    awayTeamDisplay,
    suspensionMatchesCount,
    isMappingReady,
  ]);
  React.useEffect(() => {
    window.blueCardSuspensions = blueCardSuspensions;
    return () => {
      delete window.blueCardSuspensions;
    };
  }, [blueCardSuspensions]);
  React.useEffect(() => {
    window.onEventEdited = async (teamType, member, eventId) => {
      return await saveEditedEvent(teamType, member, eventId);
    };
    return () => {
      delete window.onEventEdited;
    };
  }, []);
  React.useEffect(() => {
    if (match.resetComplete || match.resetEvents) {
      setCalculatedHomeScore(0);
      setCalculatedAwayScore(0);
      setUseCalculatedScore(false);
    }
  }, [match.resetComplete, match.resetEvents]);
  React.useEffect(() => {
    const isMatchInProgress =
      currentMatchStatus === "in-progress" || currentMatchStatus === "paused";
    if (isMatchInProgress) {
      const { homeGoals, awayGoals } = calculateGoalsFromEvents(matchEvents);
      setCalculatedHomeScore(homeGoals);
      setCalculatedAwayScore(awayGoals);
      setUseCalculatedScore(true);
    } else {
      setUseCalculatedScore(false);
    }
  }, [matchEvents, currentMatchStatus]);
  const loadMatchEvents = async () => {
    if (!window.db || !match.id) return;
    try {
      const eventsRef = collection(window.db, "matchEvents");
      const q = query(
        eventsRef,
        where("matchId", "==", match.id),
        orderBy("timestamp", "desc"),
      );
      const querySnapshot = await getDocs(q);
      const events = [];
      querySnapshot.forEach((doc) => {
        events.push({
          id: doc.id,
          ...doc.data(),
        });
      });
      setMatchEvents(events);
    } catch (err) {
    } finally {
      setEventsLoading(false);
    }
  };
  React.useEffect(() => {
    if (!window.db || !match.id) return;
    loadMatchEvents();
    const eventsRef = collection(window.db, "matchEvents");
    const q = query(
      eventsRef,
      where("matchId", "==", match.id),
      orderBy("timestamp", "desc"),
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const events = [];
        snapshot.forEach((doc) => {
          events.push({
            id: doc.id,
            ...doc.data(),
          });
        });
        setMatchEvents(events);
        setEventsLoading(false);
      },
      (error) => {
        setEventsLoading(false);
      },
    );
    return () => unsubscribe();
  }, [match.id]);
  const getDisplayScore = () => {
    if (
      currentMatchStatus === "completed" &&
      currentHomeScore !== undefined &&
      currentHomeScore !== null
    ) {
      return {
        home: currentHomeScore,
        away: currentAwayScore,
      };
    }
    if (useCalculatedScore) {
      return {
        home: calculatedHomeScore,
        away: calculatedAwayScore,
      };
    }
    if (currentHomeScore !== undefined && currentHomeScore !== null) {
      return {
        home: currentHomeScore,
        away: currentAwayScore,
      };
    }
    return null;
  };
  const getMatchStatusText = () => {
    switch (currentMatchStatus) {
      case "in-progress":
        return "Práve prebieha";
      case "paused":
        return "Pozastavený";
      case "completed":
        return "Ukončený";
      case "scheduled":
      default:
        return "Naplánovaný";
    }
  };
  const getMatchStatusColor = () => {
    switch (currentMatchStatus) {
      case "in-progress":
        return "text-green-600 bg-green-50";
      case "paused":
        return "text-yellow-600 bg-yellow-50";
      case "completed":
        return "text-blue-600 bg-blue-50";
      case "scheduled":
      default:
        return "text-gray-500 bg-gray-50";
    }
  };
  const renderDeleteConfirmModal = () => {
    if (!showDeleteConfirmModal) return null;
    return React.createElement(
      "div",
      {
        className:
          "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50",
        onClick: () => !deleteLoading && setShowDeleteConfirmModal(false),
      },
      React.createElement(
        "div",
        {
          className: "bg-white rounded-xl shadow-xl max-w-md w-full mx-4 p-6",
          onClick: (e) => e.stopPropagation(),
        },
        React.createElement(
          "h3",
          {
            className: "text-xl font-bold text-gray-800 mb-4",
          },
          "Vymazať udalosť",
        ),
        React.createElement(
          "p",
          {
            className: "text-gray-600 mb-6",
          },
          "Naozaj chcete vymazať túto udalosť? Táto akcia je nevratná.",
        ),
        React.createElement(
          "div",
          {
            className: "flex gap-3 justify-end",
          },
          React.createElement(
            "button",
            {
              onClick: () => setShowDeleteConfirmModal(false),
              disabled: deleteLoading,
              className:
                "px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-800 transition-colors cursor-pointer disabled:opacity-50",
            },
            "Zrušiť",
          ),
          React.createElement(
            "button",
            {
              onClick: handleDeleteEvent,
              disabled: deleteLoading,
              className:
                "px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-2",
            },
            deleteLoading &&
              React.createElement("div", {
                className:
                  "animate-spin rounded-full h-5 w-5 border-b-2 border-white",
              }),
            deleteLoading ? "Mažem..." : "Potvrdiť vymazanie",
          ),
        ),
      ),
    );
  };
  const renderMatchEvents = () => {
    const [memberDataCache, setMemberDataCache] = React.useState({});
    const isMatchCompleted = currentMatchStatus === "completed";
    const loadMemberDetails = async (
      userId,
      categoryName,
      teamName,
      memberTypeKey,
      memberIndex,
      eventId,
    ) => {
      if (!memberTypeKey || memberIndex === undefined) {
        return {
          name: "Neznámy hráč",
          jerseyNumber: "",
          jerseyNumber2: "",
        };
      }
      const cacheKey = `${userId || "noid"}_${memberTypeKey}_${memberIndex}_${categoryName || ""}_${teamName || ""}`;
      if (memberDataCache[cacheKey]) {
        return memberDataCache[cacheKey];
      }
      const extractMember = (team) => {
        if (!team) return null;
        if (
          memberTypeKey === "playerDetails" &&
          team.playerDetails &&
          team.playerDetails[memberIndex]
        ) {
          return team.playerDetails[memberIndex];
        }
        if (
          memberTypeKey === "menTeamMemberDetails" &&
          team.menTeamMemberDetails &&
          team.menTeamMemberDetails[memberIndex]
        ) {
          return team.menTeamMemberDetails[memberIndex];
        }
        if (
          memberTypeKey === "womenTeamMemberDetails" &&
          team.womenTeamMemberDetails &&
          team.womenTeamMemberDetails[memberIndex]
        ) {
          return team.womenTeamMemberDetails[memberIndex];
        }
        return null;
      };
      const buildResult = (member) => {
        const data = {
          name:
            `${member.firstName || ""} ${member.lastName || ""}`.trim() ||
            "Neznámy hráč",
          jerseyNumber: member.jerseyNumber || "",
          jerseyNumber2: member.jerseyNumber2 || "",
        };
        setMemberDataCache((prev) => ({
          ...prev,
          [cacheKey]: data,
        }));
        return data;
      };
      try {
        if (userId) {
          const userSnap = await getDoc(doc(window.db, "users", userId));
          if (userSnap.exists()) {
            const teams = userSnap.data().teams || {};
            const candidates = [];
            for (const [categoryKey, teamsArray] of Object.entries(teams)) {
              for (const team of teamsArray || []) {
                const member = extractMember(team);
                if (member) {
                  candidates.push({
                    categoryKey,
                    teamName: team.teamName,
                    member,
                  });
                }
              }
            }
            if (candidates.length > 0) {
              let chosen = candidates.find(
                (c) =>
                  c.categoryKey === categoryName && c.teamName === teamName,
              );
              if (!chosen)
                chosen = candidates.find((c) => c.categoryKey === categoryName);
              if (!chosen) chosen = candidates[0];
              return buildResult(chosen.member);
            }
          }
        }
        const usersSnapshot = await getDocs(collection(window.db, "users"));
        if (categoryName && teamName) {
          for (const userDoc of usersSnapshot.docs) {
            const teams = userDoc.data().teams || {};
            for (const [categoryKey, teamsArray] of Object.entries(teams)) {
              if (categoryKey !== categoryName) continue;
              const team = (teamsArray || []).find(
                (t) => t.teamName === teamName,
              );
              if (team) {
                const member = extractMember(team);
                if (member) return buildResult(member);
              }
            }
          }
        }
        if (categoryName) {
          for (const userDoc of usersSnapshot.docs) {
            const teams = userDoc.data().teams || {};
            for (const [categoryKey, teamsArray] of Object.entries(teams)) {
              if (categoryKey !== categoryName) continue;
              for (const team of teamsArray || []) {
                const member = extractMember(team);
                if (member) return buildResult(member);
              }
            }
          }
        }
        for (const userDoc of usersSnapshot.docs) {
          const teams = userDoc.data().teams || {};
          for (const teamsArray of Object.values(teams)) {
            for (const team of teamsArray || []) {
              const member = extractMember(team);
              if (member) return buildResult(member);
            }
          }
        }
      } catch (err) {}
      return {
        name: "Neznámy hráč",
        jerseyNumber: "",
        jerseyNumber2: "",
      };
    };
    const getEventIcon = (eventType, eventSubtype) => {
      switch (eventType) {
        case "goal":
          if (eventSubtype === "converted_penalty") {
            return React.createElement("i", {
              className: "fa-solid fa-futbol text-green-600",
              style: {
                fontSize: "15px",
              },
            });
          }
          return React.createElement("i", {
            className: "fa-solid fa-futbol text-black",
            style: {
              fontSize: "15px",
            },
          });
        case "penalty":
          return React.createElement("i", {
            className: "fa-solid fa-futbol text-red-600",
            style: {
              fontSize: "15px",
            },
          });
        case "card":
          if (eventSubtype === "yellow")
            return React.createElement("i", {
              className: "fa-solid fa-square text-yellow-500",
              style: {
                fontSize: "15px",
              },
            });
          if (eventSubtype === "red")
            return React.createElement("i", {
              className: "fa-solid fa-square text-red-600",
              style: {
                fontSize: "15px",
              },
            });
          if (eventSubtype === "blue")
            return React.createElement("i", {
              className: "fa-solid fa-square text-blue-500",
              style: {
                fontSize: "15px",
              },
            });
          return React.createElement("i", {
            className: "fa-solid fa-id-card",
            style: {
              fontSize: "15px",
            },
          });
        case "exclusion":
          return React.createElement("i", {
            className: "fa-solid fa-clock text-orange-600",
            style: {
              fontSize: "15px",
            },
          });
        case "roster_removal":
          return React.createElement("i", {
            className: "fa-solid fa-user-slash text-orange-600",
            style: {
              fontSize: "15px",
            },
          });
        default:
          return React.createElement("i", {
            className: "fa-solid fa-circle-info",
            style: {
              fontSize: "15px",
            },
          });
      }
    };
    const formatMatchTime = (event) => {
      let seconds = event.totalTime;
      if (seconds === undefined || seconds === null) {
        seconds = event.matchTime;
      }
      if (seconds === undefined || seconds === null) {
        return "?:??";
      }
      const mins = Math.floor(seconds / 60);
      const secs = seconds % 60;
      return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
    };
    const getScoreAtEvent = (eventsSortedDesc, targetEvent) => {
      if (targetEvent.eventType !== "goal") return null;
      let homeGoals = 0;
      let awayGoals = 0;
      for (let i = eventsSortedDesc.length - 1; i >= 0; i--) {
        const event = eventsSortedDesc[i];
        if (event.id !== targetEvent.id && event.eventType === "goal") {
          if (event.team === "home") homeGoals++;
          else if (event.team === "away") awayGoals++;
        }
        if (event.id === targetEvent.id) {
          if (targetEvent.team === "home") homeGoals++;
          else if (targetEvent.team === "away") awayGoals++;
          break;
        }
      }
      return {
        home: homeGoals,
        away: awayGoals,
      };
    };
    const eventsSortedDesc = [...matchEvents]
      .filter(
        (event) =>
          event.eventType !== "roster_removal" &&
          event.eventType !== "jersey_color_change",
      )
      .sort((a, b) => {
        const timeA =
          a.totalTime !== undefined ? a.totalTime : a.matchTime || 0;
        const timeB =
          b.totalTime !== undefined ? b.totalTime : b.matchTime || 0;
        if (timeA !== timeB) return timeB - timeA;
        const timestampA =
          a.timestamp?.toDate?.()?.getTime() ||
          a.createdAt?.toDate?.()?.getTime() ||
          0;
        const timestampB =
          b.timestamp?.toDate?.()?.getTime() ||
          b.createdAt?.toDate?.()?.getTime() ||
          0;
        return timestampB - timestampA;
      });
    return React.createElement(
      "div",
      {
        className:
          "mt-3 mb-4 bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden",
      },
      React.createElement(
        "div",
        {
          id: "match-events-box",
          className: "bg-gray-50 px-4 sm:px-6 py-3 border-b border-gray-200",
        },
        React.createElement(
          "h3",
          {
            className:
              "font-semibold text-center text-gray-800 text-xs sm:text-sm",
          },
          "Udalosti zápasu",
        ),
      ),
      React.createElement(
        "div",
        {
          className: "w-full overflow-x-auto",
        },
        eventsLoading
          ? React.createElement(
              "div",
              {
                className: "text-center py-8 text-gray-400",
              },
              React.createElement("div", {
                className:
                  "animate-spin rounded-full h-6 w-6 border-b-2 border-gray-400 mx-auto",
              }),
              React.createElement(
                "p",
                {
                  className: "text-sm mt-2",
                },
                "Načítavam udalosti...",
              ),
            )
          : eventsSortedDesc.length === 0
            ? React.createElement(
                "div",
                {
                  className: "text-center py-8 text-gray-400",
                },
                React.createElement("i", {
                  className: "fa-regular fa-clock text-3xl mb-2 opacity-50",
                }),
                React.createElement(
                  "p",
                  {
                    className: "text-sm",
                  },
                  "Žiadne udalosti zápasu.",
                ),
              )
            : React.createElement(
                "table",
                {
                  className: "min-w-full divide-y divide-gray-100",
                },
                React.createElement(
                  "thead",
                  {
                    className: "bg-gray-50",
                  },
                  React.createElement(
                    "tr",
                    null,
                    React.createElement(
                      "th",
                      {
                        className:
                          "px-2 sm:px-4 py-2 text-center text-xs font-medium text-gray-500 w-20",
                      },
                      "Čas",
                    ),
                    React.createElement(
                      "th",
                      {
                        className:
                          "px-1 sm:px-2 py-2 text-center text-xs font-medium text-gray-500 w-10",
                      },
                      "Udalosť",
                    ),
                    React.createElement(
                      "th",
                      {
                        className:
                          "px-2 sm:px-4 py-2 text-center text-xs font-medium text-gray-500 w-16",
                      },
                      "Skóre",
                    ),
                    React.createElement(
                      "th",
                      {
                        className:
                          "px-2 sm:px-4 py-2 text-center text-xs font-medium text-gray-500",
                      },
                      "Meno a priezvisko",
                    ),
                  ),
                ),
                React.createElement(
                  "tbody",
                  {
                    className: "divide-y divide-gray-100",
                  },
                  eventsSortedDesc.map((event) => {
                    const isHomeEvent = event.team === "home";
                    const isGoal = event.eventType === "goal";
                    const score = isGoal
                      ? getScoreAtEvent(eventsSortedDesc, event)
                      : null;
                    const formattedTime = formatMatchTime(event);
                    const isEditing = editingEventId === event.id;
                    const playerCellClass = isHomeEvent
                      ? "px-2 sm:px-4 py-2 text-sm text-left"
                      : "px-2 sm:px-4 py-2 text-sm text-right";
                    const rowHoverClass = isMatchCompleted
                      ? "hover:bg-gray-50 transition-colors"
                      : "group hover:bg-blue-50 transition-colors cursor-pointer";
                    const rowClass = `${rowHoverClass} ${isEditing ? "bg-yellow-50 border-l-4 border-yellow-400" : ""}`;
                    return React.createElement(
                      "tr",
                      {
                        key: event.id,
                        className: rowClass,
                      },
                      React.createElement(
                        "td",
                        {
                          className:
                            "px-2 sm:px-4 py-2 text-center font-mono text-sm font-medium text-gray-600 whitespace-nowrap relative",
                        },
                        !isEditing
                          ? React.createElement(
                              "div",
                              {
                                className:
                                  "relative flex justify-center items-center min-w-[60px]",
                              },
                              React.createElement(
                                "span",
                                {
                                  className: "group-hover:hidden",
                                },
                                formattedTime,
                              ),
                              !isMatchCompleted &&
                                React.createElement(
                                  "div",
                                  {
                                    className:
                                      "hidden group-hover:flex items-center justify-center gap-3 absolute inset-0 bg-white rounded",
                                    style: {
                                      backgroundColor: "inherit",
                                    },
                                  },
                                  React.createElement(
                                    "button",
                                    {
                                      onClick: (e) =>
                                        startEditingEvent(event, e),
                                      className:
                                        "text-blue-500 hover:text-blue-700 p-1 rounded transition-colors cursor-pointer",
                                      title: "Upraviť udalosť",
                                    },
                                    React.createElement("i", {
                                      className: "fa-solid fa-pen text-base",
                                    }),
                                  ),
                                  React.createElement(
                                    "button",
                                    {
                                      onClick: (e) =>
                                        openDeleteConfirmModal(event, e),
                                      className:
                                        "text-red-500 hover:text-red-700 p-1 rounded transition-colors cursor-pointer",
                                      title: "Vymazať udalosť",
                                    },
                                    React.createElement("i", {
                                      className:
                                        "fa-solid fa-trash-can text-base",
                                    }),
                                  ),
                                ),
                            )
                          : React.createElement(
                              "div",
                              {
                                className:
                                  "flex items-center justify-center gap-2",
                                style: {
                                  backgroundColor: "#FEF3C7",
                                  padding: "4px 8px",
                                  borderRadius: "8px",
                                },
                              },
                              React.createElement(
                                "span",
                                {
                                  className:
                                    "text-yellow-700 font-semibold text-xs",
                                },
                                "EDIT",
                              ),
                              React.createElement(
                                "button",
                                {
                                  onClick: () => cancelEditing(),
                                  className:
                                    "text-gray-500 hover:text-gray-700 cursor-pointer",
                                  title: "Zrušiť editáciu",
                                },
                                React.createElement("i", {
                                  className: "fa-solid fa-times text-sm",
                                }),
                              ),
                            ),
                      ),
                      React.createElement(
                        "td",
                        {
                          className: "px-1 sm:px-2 py-2 text-center",
                        },
                        React.createElement(
                          "div",
                          {
                            className: "flex justify-center",
                          },
                          getEventIcon(event.eventType, event.eventSubtype),
                        ),
                      ),
                      React.createElement(
                        "td",
                        {
                          className:
                            "px-2 sm:px-4 py-2 text-center font-mono text-sm font-bold",
                        },
                        isGoal && score
                          ? React.createElement(
                              "span",
                              {
                                className:
                                  "inline-block px-2 py-0.5 rounded text-gray-800",
                              },
                              `${score.home}:${score.away}`,
                            )
                          : React.createElement(
                              "span",
                              {
                                className: "text-gray-300",
                              },
                              "",
                            ),
                      ),
                      React.createElement(
                        "td",
                        {
                          className: playerCellClass,
                        },
                        React.createElement(PlayerDisplay, {
                          event,
                          isHomeEvent,
                          loadMemberDetails,
                          teamNames,
                          match,
                          homeActiveJerseyColor,
                          awayActiveJerseyColor,
                        }),
                      ),
                    );
                  }),
                ),
              ),
      ),
    );
  };
  React.useEffect(() => {
    if (homeTeamMappedName !== homeTeamDisplay && match.homeTeamIdentifier) {
      if (onMatchUpdate) {
        onMatchUpdate(match.id, {
          updatedHomeTeamName: homeTeamMappedName,
          homeTeamIdentifier: match.homeTeamIdentifier,
        });
      }
      if (
        window.updateTeamNamesGlobally &&
        typeof window.updateTeamNamesGlobally === "function"
      ) {
        window.updateTeamNamesGlobally();
      }
    }
  }, [homeTeamMappedName]);
  React.useEffect(() => {
    if (awayTeamMappedName !== awayTeamDisplay && match.awayTeamIdentifier) {
      if (onMatchUpdate) {
        onMatchUpdate(match.id, {
          updatedAwayTeamName: awayTeamMappedName,
          awayTeamIdentifier: match.awayTeamIdentifier,
        });
      }
      if (
        window.updateTeamNamesGlobally &&
        typeof window.updateTeamNamesGlobally === "function"
      ) {
        window.updateTeamNamesGlobally();
      }
    }
  }, [awayTeamMappedName]);
  React.useEffect(() => {
    if (!window.db || !match.id) return;
    const matchRef = doc(window.db, "matches", match.id);
    const unsubscribe = onSnapshot(matchRef, (docSnap) => {
      if (docSnap.exists()) {
        const updatedMatch = docSnap.data();
        const newHomeScore = updatedMatch.homeScore;
        const newAwayScore = updatedMatch.awayScore;
        const newStatus = updatedMatch.status || "scheduled";
        setCurrentHomeScore(newHomeScore);
        setCurrentAwayScore(newAwayScore);
        setCurrentMatchStatus(newStatus);
        if (onMatchUpdate) {
          onMatchUpdate(match.id, {
            homeScore: newHomeScore,
            awayScore: newAwayScore,
            status: newStatus,
          });
        }
      }
    });
    return () => unsubscribe();
  }, [match.id]);
  React.useEffect(() => {
    if (!window.db || !match.id) return;
    const matchRef = doc(window.db, "matches", match.id);
    const unsubscribe = onSnapshot(
      matchRef,
      (docSnap) => {
        if (docSnap.exists()) {
          const updatedMatch = docSnap.data();
          const newStatus = updatedMatch.status || "scheduled";
          const oldStatus = currentMatchStatus;
          setCurrentMatchStatus(newStatus);
          if (onMatchUpdate) {
            onMatchUpdate(match.id, {
              status: newStatus,
            });
          }
        }
      },
      (error) => {},
    );
    return () => {
      unsubscribe();
    };
  }, [match.id]);
  React.useEffect(() => {
    const loadCategorySettings = async () => {
      if (!window.db || !match.categoryId) {
        setLoadingSettings(false);
        return;
      }
      try {
        const settingsRef = doc(window.db, "settings", "categories");
        const settingsSnap = await getDoc(settingsRef);
        if (settingsSnap.exists()) {
          const data = settingsSnap.data();
          const categoryData = data[match.categoryId];
          if (categoryData) {
            setCategorySettings({
              periods: categoryData.periods ?? 2,
              periodDuration: categoryData.periodDuration ?? 20,
              breakDuration: categoryData.breakDuration ?? 2,
              matchBreak: categoryData.matchBreak ?? 5,
              timeoutCount: categoryData.timeoutCount ?? 2,
              timeoutDuration: categoryData.timeoutDuration ?? 1,
              exclusionTime: categoryData.exclusionTime ?? 2,
            });
          } else {
            setCategorySettings({
              periods: 2,
              periodDuration: 20,
              breakDuration: 2,
              matchBreak: 5,
              timeoutCount: 2,
              timeoutDuration: 1,
              exclusionTime: 2,
            });
          }
        } else {
          setCategorySettings({
            periods: 2,
            periodDuration: 20,
            breakDuration: 2,
            matchBreak: 5,
            timeoutCount: 2,
            timeoutDuration: 1,
            exclusionTime: 2,
          });
        }
      } catch (err) {
        setCategorySettings({
          periods: 2,
          periodDuration: 20,
          breakDuration: 2,
          matchBreak: 5,
          timeoutCount: 2,
          timeoutDuration: 1,
          exclusionTime: 2,
        });
      } finally {
        setLoadingSettings(false);
      }
    };
    loadCategorySettings();
  }, [match.categoryId]);
  React.useEffect(() => {
    if (match.status && match.status !== currentMatchStatus) {
      setCurrentMatchStatus(match.status);
    }
  }, [match.status]);
  let groupInfo = null;
  if (match.groupName && !match.isPlacementMatch) {
    groupInfo = getGroupTypeColors(
      match.groupName,
      match.categoryId,
      groupsData,
    );
  }
  const formattedDate = dateTime?.dateObj
    ? formatDateHeader(dateTime.dateObj)
    : "Dátum neznámy";
  const hasPrevious = currentMatchIndex > 0;
  const hasNext = currentMatchIndex < allMatches.length - 1;
  const handleJerseyColorChange = async (newColor, teamType) => {
    if (newColor !== "home" && newColor !== "away") return;
    if (teamType !== "home" && teamType !== "away") return;
    if (teamType === "home") {
      setHomeActiveJerseyColor(newColor);
    } else {
      setAwayActiveJerseyColor(newColor);
    }
    if (!window.db || !match.id) return;
    try {
      const eventsRef = collection(window.db, "matchEvents");
      await addDoc(eventsRef, {
        matchId: match.id,
        eventType: "jersey_color_change",
        eventSubtype: newColor,
        team: teamType,
        categoryName: categoryDisplayName || match.categoryName || null,
        totalTime: 0,
        periodTime: 0,
        period: 1,
        createdAt: Timestamp.now(),
        timestamp: Timestamp.now(),
      });
    } catch (err) {}
  };
  const handleTimeUpdate = (timeData) => {
    if (onMatchUpdate) {
      onMatchUpdate(match.id, {
        timerMinutes: timeData.minutes,
        timerSeconds: timeData.seconds,
        currentPeriod: timeData.period,
        timerRunning: timeData.isRunning,
      });
    }
  };
  let finalDisplayScore = null;
  const isMatchInProgress =
    currentMatchStatus === "in-progress" || currentMatchStatus === "paused";
  if (isMatchInProgress && useCalculatedScore) {
    finalDisplayScore = {
      home: calculatedHomeScore,
      away: calculatedAwayScore,
    };
  } else if (
    currentMatchStatus === "completed" &&
    currentHomeScore !== undefined &&
    currentHomeScore !== null
  ) {
    finalDisplayScore = {
      home: currentHomeScore,
      away: currentAwayScore,
    };
  } else if (currentHomeScore !== undefined && currentHomeScore !== null) {
    finalDisplayScore = {
      home: currentHomeScore,
      away: currentAwayScore,
    };
  }
  const showScore = finalDisplayScore !== null;
  return React.createElement(
    "div",
    {
      className: `max-w-6xl mx-auto px-0 sm:px-4 py-4 sm:py-6${isMatchInProgress ? " pt-0" : ""}`,
    },
    !isMatchInProgress && React.createElement(
      "div",
      {
        className:
          "mb-3 mt-8 flex flex-wrap items-center justify-between gap-3",
      },
      React.createElement(
        "button",
        {
          onClick: onBack,
          className:
            "flex items-center gap-2 text-sm sm:text-base text-gray-600 hover:text-gray-900 transition-colors cursor-pointer",
        },
        React.createElement("i", {
          className: "fa-solid fa-arrow-left",
        }),
        React.createElement("span", {}, "Späť na zoznam zápasov"),
      ),
      React.createElement(
        "div",
        {
          className: "w-full flex justify-between",
        },
        React.createElement(
          "button",
          {
            onClick: () => hasPrevious && onNavigate("prev"),
            disabled: !hasPrevious,
            className: `flex items-center justify-center gap-1 w-[45%] px-2 py-1 rounded-lg text-xs sm:text-sm transition-colors ${hasPrevious ? "bg-blue-500 hover:bg-blue-600 text-white cursor-pointer" : "bg-gray-300 text-gray-500 cursor-not-allowed"}`,
          },
          React.createElement("i", {
            className: "fa-solid fa-chevron-left text-xs",
          }),
          React.createElement("span", {}, "Predchádzajúci"),
        ),
        React.createElement(
          "button",
          {
            onClick: () => hasNext && onNavigate("next"),
            disabled: !hasNext,
            className: `flex items-center justify-center gap-1 w-[45%] px-2 py-1 rounded-lg text-xs sm:text-sm transition-colors ${hasNext ? "bg-blue-500 hover:bg-blue-600 text-white cursor-pointer" : "bg-gray-300 text-gray-500 cursor-not-allowed"}`,
          },
          React.createElement("span", {}, "Nasledujúci"),
          React.createElement("i", {
            className: "fa-solid fa-chevron-right text-xs",
          }),
        ),
      ),
    ),
    !isMatchInProgress && React.createElement(
      "div",
      {
        className: "text-center mb-3",
      },
      React.createElement(
        "h1",
        {
          className: "text-xl sm:text-2xl font-bold text-gray-800",
        },
        "Detail zápasu",
      ),
      React.createElement(
        "div",
        {
          className: "flex items-center justify-center gap-2 mt-1",
        },
        React.createElement("i", {
          className: "fa-solid fa-location-dot text-blue-500 text-sm",
        }),
        React.createElement(
          "span",
          {
            className: "text-gray-600 text-sm",
          },
          hallInfo?.name || "Športová hala",
        ),
      ),
      React.createElement(
        "p",
        {
          className: "text-xs text-gray-400 mt-1",
        },
        `Zápas ${currentMatchIndex + 1} z ${allMatches.length}`,
      ),
    ),
    React.createElement(
      "div",
      {
        className:
          "bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden mb-3",
      },
      React.createElement(
        "div",
        {
          className: "bg-gray-50 px-3 sm:px-6 py-3 border-b border-gray-200",
        },
        React.createElement(
          "div",
          {
            className:
              "flex flex-wrap items-center justify-between gap-2 sm:gap-3",
          },
          React.createElement(
            "div",
            {
              className: "flex flex-wrap items-center gap-x-3 gap-y-1",
            },
            React.createElement(
              "div",
              {
                className: "flex items-center gap-2",
              },
              React.createElement("i", {
                className: "fa-regular fa-calendar text-gray-400",
              }),
              React.createElement(
                "span",
                {
                  className: "text-gray-700 text-xs sm:text-sm",
                },
                formattedDate,
              ),
            ),
            React.createElement(
              "div",
              {
                className: "flex items-center gap-2",
              },
              React.createElement("i", {
                className: "fa-regular fa-clock text-gray-400",
              }),
              React.createElement(
                "span",
                {
                  className: "font-mono text-gray-700 text-xs sm:text-sm",
                },
                dateTime?.time || "--:--",
              ),
            ),
            React.createElement(
              "div",
              {
                className: `inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${getMatchStatusColor()}`,
              },
              React.createElement("i", {
                className:
                  currentMatchStatus === "in-progress"
                    ? "fa-solid fa-play"
                    : currentMatchStatus === "paused"
                      ? "fa-solid fa-pause"
                      : currentMatchStatus === "completed"
                        ? "fa-solid fa-check"
                        : "fa-regular fa-clock",
              }),
              React.createElement("span", {}, getMatchStatusText()),
            ),
          ),
          React.createElement(
            "div",
            {
              className: "flex flex-wrap gap-2",
            },
            (match.categoryName || categoryDisplayName) &&
              React.createElement(
                "span",
                {
                  className: "inline-block text-xs px-2 py-0.5 rounded-full",
                  style: {
                    backgroundColor: lighterCategoryColor,
                    color: categoryColor,
                    fontWeight: "500",
                  },
                },
                match.categoryName || categoryDisplayName,
              ),
            match.groupName &&
              !match.isPlacementMatch &&
              React.createElement(
                "span",
                {
                  className: "inline-block text-xs px-2 py-0.5 rounded-full",
                  style: {
                    backgroundColor:
                      groupInfo?.backgroundColor || matchColors.backgroundColor,
                    color: groupInfo?.textColor || matchColors.textColor,
                    fontWeight: "500",
                  },
                },
                match.groupName,
              ),
            match.matchType &&
              !match.isPlacementMatch &&
              React.createElement(
                "span",
                {
                  className: "inline-block text-xs px-2 py-0.5 rounded-full",
                  style: {
                    backgroundColor: matchColors.backgroundColor,
                    color: matchColors.textColor,
                    fontWeight: "500",
                  },
                },
                match.matchType,
              ),
            match.isPlacementMatch &&
              React.createElement(
                "span",
                {
                  className: "inline-block text-xs px-2 py-0.5 rounded-full",
                  style: {
                    backgroundColor: ELIMINATION_COLORS.backgroundColor,
                    color: ELIMINATION_COLORS.textColor,
                    fontWeight: "500",
                  },
                },
                "o " + match.placementRank + ". miesto",
              ),
          ),
        ),
      ),
      React.createElement(
        "div",
        {
          className:
            "px-3 sm:px-6 py-4 sm:py-6 bg-gradient-to-r from-gray-50 to-white",
        },
        React.createElement(
          "div",
          {
            className: "grid grid-cols-3 gap-2 sm:gap-4 items-center",
          },
          React.createElement(
            "div",
            {
              className: "text-center min-w-0",
            },
            React.createElement(
              "div",
              {
                className: "text-[10px] sm:text-xs text-gray-500 mb-1",
              },
              "",
            ),
            React.createElement(
              "div",
              {
                className:
                  "text-sm sm:text-lg font-bold text-gray-800 break-words",
              },
              homeTeamDisplay,
            ),
          ),
          React.createElement(
            "div",
            {
              className: "text-center",
            },
            showScore && finalDisplayScore
              ? React.createElement(
                  "div",
                  {
                    className:
                      "flex items-center justify-center gap-2 sm:gap-3",
                  },
                  React.createElement(
                    "span",
                    {
                      className: "text-2xl sm:text-3xl font-bold text-gray-800",
                    },
                    finalDisplayScore.home,
                  ),
                  React.createElement(
                    "span",
                    {
                      className: "text-lg sm:text-xl text-gray-400",
                    },
                    ":",
                  ),
                  React.createElement(
                    "span",
                    {
                      className: "text-2xl sm:text-3xl font-bold text-gray-800",
                    },
                    finalDisplayScore.away,
                  ),
                )
              : React.createElement(
                  "div",
                  {
                    className: "text-center",
                  },
                  React.createElement(
                    "span",
                    {
                      className: "text-lg text-gray-400 font-medium",
                    },
                    "VS",
                  ),
                  React.createElement(
                    "div",
                    {
                      className: "text-xs text-gray-400 mt-1",
                    },
                    getMatchStatusText(),
                  ),
                ),
          ),
          React.createElement(
            "div",
            {
              className: "text-center min-w-0",
            },
            React.createElement(
              "div",
              {
                className: "text-[10px] sm:text-xs text-gray-500 mb-1",
              },
              "",
            ),
            React.createElement(
              "div",
              {
                className:
                  "text-sm sm:text-lg font-bold text-gray-800 break-words",
              },
              awayTeamDisplay,
            ),
          ),
        ),
      ),
    ),
    !loadingSettings &&
      React.createElement(MatchTimer, {
        ref: matchTimerRef,
        match: {
          ...match,
          status: currentMatchStatus,
          homeScore: currentHomeScore,
          awayScore: currentAwayScore,
        },
        matchId: match.id,
        onTimeUpdate: handleTimeUpdate,
        categorySettings: categorySettings,
        teamNames: teamNames,
        resultEntryMode: resultEntryMode,
      }),
    loadingSettings &&
      React.createElement(
        "div",
        {
          className:
            "bg-gradient-to-r from-gray-800 to-gray-900 rounded-xl p-4 text-white shadow-xl text-center",
        },
        React.createElement("div", {
          className:
            "animate-spin rounded-full h-8 w-8 border-b-2 border-white mx-auto",
        }),
        React.createElement(
          "p",
          {
            className: "text-sm mt-2",
          },
          "Načítavam nastavenia časovača...",
        ),
      ),
    resultEntryMode === "online" &&
      React.createElement(
        "div",
        {
          className:
            currentMatchStatus !== "completed"
              ? "grid grid-cols-2 gap-2 sm:gap-6 mt-1 sm:mt-6"
              : "grid grid-cols-1 md:grid-cols-2 gap-2 sm:gap-6 mt-1 sm:mt-6",
        },
      React.createElement(TeamMembersList, {
        key: `${match.id}-home`,
        teamName: homeTeamDisplay,
        categoryName: categoryDisplayName,
        teamType: "home",
        timerRef: matchTimerRef,
        onMappedNameUpdate: setHomeTeamMappedName,
        matchId: match.id,
        periodDuration: categorySettings?.periodDuration || 15,
        blueCardSuspensions: blueCardSuspensions,
        activeJerseyColor: homeActiveJerseyColor,
        onJerseyColorChange: (newColor) =>
          handleJerseyColorChange(newColor, "home"),
        jerseyColors: homeJerseyColors,
      }),
      React.createElement(TeamMembersList, {
        key: `${match.id}-away`,
        teamName: awayTeamDisplay,
        categoryName: categoryDisplayName,
        teamType: "away",
        timerRef: matchTimerRef,
        onMappedNameUpdate: setAwayTeamMappedName,
        matchId: match.id,
        periodDuration: categorySettings?.periodDuration || 15,
        blueCardSuspensions: blueCardSuspensions,
        activeJerseyColor: awayActiveJerseyColor,
        onJerseyColorChange: (newColor) =>
          handleJerseyColorChange(newColor, "away"),
        jerseyColors: awayJerseyColors,
      }),
    ),
    React.createElement(
      "div",
      {
        className:
          resultEntryMode === "online" && currentMatchStatus !== "scheduled"
            ? ""
            : "hidden",
      },
      renderMatchEvents(),
    ),
    renderDeleteConfirmModal(),
  );
};
const MatchesHallApp = () => {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [hallInfo, setHallInfo] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [teamNames, setTeamNames] = useState({});
  const [categoryDrawColors, setCategoryDrawColors] = useState({});
  const [groupsData, setGroupsData] = useState({});
  const [categoriesData, setCategoriesData] = useState({});
  const [categoriesList, setCategoriesList] = useState([]);
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [showingDetail, setShowingDetail] = useState(false);
  const [allMatchesList, setAllMatchesList] = useState([]);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const [matchStatuses, setMatchStatuses] = useState({});
  const [matchScoresFromEvents, setMatchScoresFromEvents] = useState({});
  const [hallNames, setHallNames] = useState({});
  const [selectedDay, setSelectedDay] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [selectedHall, setSelectedHall] = useState(null);
  const calculateGoalsFromEvents = (events) => {
    let homeGoals = 0;
    let awayGoals = 0;
    events.forEach((event) => {
      if (event.eventType === "goal") {
        if (event.team === "home") homeGoals++;
        else if (event.team === "away") awayGoals++;
      }
    });
    return {
      home: homeGoals,
      away: awayGoals,
    };
  };
  const createMatchHash = (homeTeamId, awayTeamId) => {
    const encodedHome = encodeURIComponent(homeTeamId.replace(/ /g, "-"));
    const encodedAway = encodeURIComponent(awayTeamId.replace(/ /g, "-"));
    return `#match/${encodedHome}/${encodedAway}`;
  };
  const parseMatchHash = () => {
    const hash = window.location.hash;
    const matchPattern = /^#match\/([^/]+)\/([^/]+)$/;
    const match = hash.match(matchPattern);
    if (match) {
      const homeTeamIdentifier = decodeURIComponent(match[1]).replace(
        /-/g,
        " ",
      );
      const awayTeamIdentifier = decodeURIComponent(match[2]).replace(
        /-/g,
        " ",
      );
      return {
        homeTeamIdentifier: homeTeamIdentifier,
        awayTeamIdentifier: awayTeamIdentifier,
      };
    }
    return null;
  };
  const findMatchByIdentifiers = (
    homeTeamIdentifier,
    awayTeamIdentifier,
    matchesList,
  ) => {
    return matchesList.findIndex(
      (match) =>
        match.homeTeamIdentifier === homeTeamIdentifier &&
        match.awayTeamIdentifier === awayTeamIdentifier,
    );
  };
  const updateUrlForMatch = (match) => {
    if (match && match.homeTeamIdentifier && match.awayTeamIdentifier) {
      const newHash = createMatchHash(
        match.homeTeamIdentifier,
        match.awayTeamIdentifier,
      );
      window.history.replaceState(null, "", newHash);
    }
  };
  const showMatchFromUrl = (matchesList) => {
    const urlMatch = parseMatchHash();
    if (urlMatch && matchesList.length > 0) {
      const matchIndex = findMatchByIdentifiers(
        urlMatch.homeTeamIdentifier,
        urlMatch.awayTeamIdentifier,
        matchesList,
      );
      if (matchIndex !== -1) {
        setSelectedMatch(matchesList[matchIndex]);
        setCurrentMatchIndex(matchIndex);
        setShowingDetail(true);
        setLoading(false);
        return true;
      }
    }
    setShowingDetail(false);
    setSelectedMatch(null);
    return false;
  };
  const setupMatchesRealTimeListener = (hallId) => {
    if (!window.db || !hallId) return;
    const matchesRef = collection(window.db, "matches");
    let localMatchStatuses = {};
    setMatchStatuses((prev) => {
      localMatchStatuses = {
        ...prev,
      };
      return prev;
    });
    let pendingUpdateTimeout = null;
    const unsubscribe = onSnapshot(
      matchesRef,
      (snapshot) => {
        const updatedStatuses = {};
        const updatedMatches = [];
        let hasMatchCompletedAnywhere = false;
        let completedMatchesList = [];
        snapshot.docChanges().forEach((change) => {
          const match = {
            id: change.doc.id,
            ...change.doc.data(),
          };
          const oldStatus = localMatchStatuses[match.id];
          const newStatus = match.status || "scheduled";
          if (
            change.type === "modified" &&
            oldStatus &&
            oldStatus !== "completed" &&
            newStatus === "completed"
          ) {
            hasMatchCompletedAnywhere = true;
            completedMatchesList.push({
              id: match.id,
              hallId: match.hallId,
              category: match.categoryName,
              group: match.groupName,
              oldStatus: oldStatus,
              newStatus: newStatus,
            });
          }
          localMatchStatuses[match.id] = newStatus;
          updatedStatuses[match.id] = newStatus;
          if (match.hallId === hallId) {
            updatedMatches.push(match);
            setMatches((prevMatches) => {
              const existingIndex = prevMatches.findIndex(
                (m) => m.id === match.id,
              );
              if (existingIndex !== -1) {
                const updatedPrevMatches = [...prevMatches];
                updatedPrevMatches[existingIndex] = {
                  ...updatedPrevMatches[existingIndex],
                  ...match,
                };
                return updatedPrevMatches;
              } else {
                return [...prevMatches, match];
              }
            });
            setAllMatchesList((prevList) => {
              const existingIndex = prevList.findIndex(
                (m) => m.id === match.id,
              );
              if (existingIndex !== -1) {
                const updatedList = [...prevList];
                updatedList[existingIndex] = {
                  ...updatedList[existingIndex],
                  ...match,
                };
                return updatedList;
              } else {
                return [...prevList, match];
              }
            });
          }
        });
        if (Object.keys(updatedStatuses).length > 0) {
          setMatchStatuses((prev) => ({
            ...prev,
            ...updatedStatuses,
          }));
        }
        if (hasMatchCompletedAnywhere) {
          if (pendingUpdateTimeout) {
            clearTimeout(pendingUpdateTimeout);
          }
          pendingUpdateTimeout = setTimeout(() => {
            if (
              window.updateTeamNamesGlobally &&
              typeof window.updateTeamNamesGlobally === "function"
            ) {
              window.updateTeamNamesGlobally();
            }
            pendingUpdateTimeout = null;
          }, 5000);
        }
        setMatches((prevMatches) => {
          return [...prevMatches].sort((a, b) => {
            if (!a.scheduledTime) return 1;
            if (!b.scheduledTime) return -1;
            try {
              const timeA = a.scheduledTime.toDate().getTime();
              const timeB = b.scheduledTime.toDate().getTime();
              return timeA - timeB;
            } catch (e) {
              return 0;
            }
          });
        });
        setAllMatchesList((prevList) => {
          return [...prevList].sort((a, b) => {
            if (!a.scheduledTime) return 1;
            if (!b.scheduledTime) return -1;
            try {
              const timeA = a.scheduledTime.toDate().getTime();
              const timeB = b.scheduledTime.toDate().getTime();
              return timeA - timeB;
            } catch (e) {
              return 0;
            }
          });
        });
      },
      (error) => {},
    );
    const cleanup = () => {
      if (pendingUpdateTimeout) {
        clearTimeout(pendingUpdateTimeout);
        pendingUpdateTimeout = null;
      }
    };
    return () => {
      cleanup();
      unsubscribe();
    };
  };
  const loadCategoryColors = async () => {
    if (!window.db) return;
    try {
      const settingsRef = doc(window.db, "settings", "categories");
      const settingsSnap = await getDoc(settingsRef);
      if (settingsSnap.exists()) {
        const data = settingsSnap.data();
        const colors = {};
        const categories = {};
        const list = [];
        Object.entries(data).forEach(([catId, catData]) => {
          if (catData.drawColor) {
            colors[catId] = catData.drawColor;
          }
          if (catData.name) {
            categories[catId] = catData.name;
            list.push({
              id: catId,
              name: catData.name,
            });
          }
        });
        setCategoryDrawColors(colors);
        setCategoriesData(categories);
        setCategoriesList(list);
        window.categoryDrawColors = colors;
        window.categoriesData = categories;
        window.categoriesList = list;
      }
    } catch (err) {}
  };
  const loadGroupsData = async () => {
    if (!window.db) return;
    try {
      const groupsRef = doc(window.db, "settings", "groups");
      const groupsSnap = await getDoc(groupsRef);
      if (groupsSnap.exists()) {
        const data = groupsSnap.data();
        setGroupsData(data);
        window.groupsData = data;
      }
    } catch (err) {}
  };
  const loadHallInfo = async (hallId) => {
    if (!window.db || !hallId) return;
    try {
      const hallRef = doc(window.db, "places", hallId);
      const hallSnap = await getDoc(hallRef);
      if (hallSnap.exists()) {
        setHallInfo({
          id: hallSnap.id,
          ...hallSnap.data(),
        });
      }
    } catch (err) {}
  };
  const processTeamNames = async (matches) => {
    const names = {
      ...teamNames,
    };
    let needsUpdate = false;
    for (const match of matches) {
      let categoryName = match.categoryName;
      if (
        !categoryName &&
        match.categoryId &&
        window.categoriesData &&
        window.categoriesData[match.categoryId]
      ) {
        categoryName = window.categoriesData[match.categoryId];
      }
      if (!categoryName) {
        continue;
      }
      if (match.homeTeamIdentifier) {
        const currentDisplayName =
          names[match.homeTeamIdentifier] ||
          getDisplayTeamName(match.homeTeamIdentifier);
        if (currentDisplayName && currentDisplayName.includes(categoryName)) {
          if (
            window.matchTracker &&
            typeof window.matchTracker.getTeamNameByDisplayId === "function"
          ) {
            try {
              const newName =
                await resolveTeamNameViaTeamManager(currentDisplayName);
              if (
                newName &&
                newName !== currentDisplayName &&
                newName !== names[match.homeTeamIdentifier]
              ) {
                names[match.homeTeamIdentifier] = newName;
                needsUpdate = true;
              }
            } catch (err) {}
          }
        } else if (!names[match.homeTeamIdentifier]) {
          names[match.homeTeamIdentifier] = currentDisplayName;
        }
      }
      if (match.awayTeamIdentifier) {
        const currentDisplayName =
          names[match.awayTeamIdentifier] ||
          getDisplayTeamName(match.awayTeamIdentifier);
        if (currentDisplayName && currentDisplayName.includes(categoryName)) {
          if (
            window.matchTracker &&
            typeof window.matchTracker.getTeamNameByDisplayId === "function"
          ) {
            try {
              const newName =
                await resolveTeamNameViaTeamManager(currentDisplayName);
              if (
                newName &&
                newName !== currentDisplayName &&
                newName !== names[match.awayTeamIdentifier]
              ) {
                names[match.awayTeamIdentifier] = newName;
                needsUpdate = true;
              }
            } catch (err) {}
          }
        } else if (!names[match.awayTeamIdentifier]) {
          names[match.awayTeamIdentifier] = currentDisplayName;
        }
      }
    }
    setTeamNames((prev) => {
      const merged = {
        ...prev,
        ...names,
      };
      const hasNewKeys = Object.keys(names).some((k) => !prev[k]);
      return hasNewKeys ? merged : prev;
    });
  };
  const loadMatches = async (hallId) => {
    if (!window.db) {
      setError("Databáza nie je inicializovaná");
      setLoading(false);
      return;
    }
    if (!hallId) {
      setError("Používateľ nemá priradenú žiadnu halu");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const matchesRef = collection(window.db, "matches");
      const querySnapshot = await getDocs(matchesRef);
      const hallMatches = [];
      const allStatuses = {};
      querySnapshot.forEach((doc) => {
        const match = {
          id: doc.id,
          ...doc.data(),
        };
        allStatuses[doc.id] = match.status || "scheduled";
        if (match.hallId === hallId) {
          hallMatches.push(match);
        }
      });
      hallMatches.sort((a, b) => {
        if (!a.scheduledTime) return 1;
        if (!b.scheduledTime) return -1;
        try {
          const timeA = a.scheduledTime.toDate().getTime();
          const timeB = b.scheduledTime.toDate().getTime();
          return timeA - timeB;
        } catch (e) {
          return 0;
        }
      });
      setMatches(hallMatches);
      setAllMatchesList(hallMatches);
      setMatchStatuses(allStatuses);
      await processTeamNames(hallMatches);
      const matchShown = showMatchFromUrl(hallMatches);
      if (!matchShown) {
        setLoading(false);
      }
      const unsubscribe = setupMatchesRealTimeListener(hallId);
      window.__matchesRealTimeUnsubscribe = unsubscribe;
    } catch (err) {
      setError("Nepodarilo sa načítať zápasy: " + err.message);
      setLoading(false);
    }
  };
  const globalUpdateTeamNames = async () => {
    if (allMatchesList.length > 0) {
      await updateTeamNamesInMatches(allMatchesList, setTeamNames, teamNames);
    }
  };
  useEffect(() => {
    window.updateTeamNamesGlobally = globalUpdateTeamNames;
    return () => {
      delete window.updateTeamNamesGlobally;
    };
  }, [allMatchesList, teamNames]);
  const handleDetailClick = (match, index) => {
    setSelectedMatch(match);
    setCurrentMatchIndex(index);
    setShowingDetail(true);
    updateUrlForMatch(match);
    window.scrollTo(0, 0);
  };
  const handleNavigateMatch = (direction) => {
    let newIndex;
    if (direction === "prev") {
      newIndex = currentMatchIndex - 1;
    } else {
      newIndex = currentMatchIndex + 1;
    }
    if (newIndex >= 0 && newIndex < allMatchesList.length) {
      const newMatch = allMatchesList[newIndex];
      setSelectedMatch(newMatch);
      setCurrentMatchIndex(newIndex);
      updateUrlForMatch(newMatch);
      window.scrollTo(0, 0);
    }
  };
  const refreshMatchInList = (matchId, updates) => {
    let teamNamesUpdates = {};
    if (updates.updatedHomeTeamName && updates.homeTeamIdentifier) {
      teamNamesUpdates[updates.homeTeamIdentifier] =
        updates.updatedHomeTeamName;
    }
    if (updates.updatedAwayTeamName && updates.awayTeamIdentifier) {
      teamNamesUpdates[updates.awayTeamIdentifier] =
        updates.updatedAwayTeamName;
    }
    if (Object.keys(teamNamesUpdates).length > 0) {
      setTeamNames((prev) => ({
        ...prev,
        ...teamNamesUpdates,
      }));
    }
    setMatches((prevMatches) =>
      prevMatches.map((m) =>
        m.id === matchId
          ? {
              ...m,
              ...updates,
            }
          : m,
      ),
    );
    setAllMatchesList((prevList) =>
      prevList.map((m) =>
        m.id === matchId
          ? {
              ...m,
              ...updates,
            }
          : m,
      ),
    );
    if (selectedMatch && selectedMatch.id === matchId) {
      setSelectedMatch((prev) => ({
        ...prev,
        ...updates,
      }));
    }
  };
  const handleMatchUpdate = (matchId, updates) => {
    if (updates.resetComplete) {
      refreshMatchInList(matchId, {
        homeScore: undefined,
        awayScore: undefined,
        status: "scheduled",
      });
    } else {
      refreshMatchInList(matchId, updates);
    }
  };
  const handleBackToList = () => {
    setSelectedMatch(null);
    setShowingDetail(false);
    setCurrentMatchIndex(0);
    window.history.replaceState(
      null,
      "",
      window.location.pathname + window.location.search,
    );
  };
  useEffect(() => {
    const handleHashChange = () => {
      if (allMatchesList.length > 0) {
        const urlMatch = parseMatchHash();
        if (urlMatch) {
          const matchIndex = findMatchByIdentifiers(
            urlMatch.homeTeamIdentifier,
            urlMatch.awayTeamIdentifier,
            allMatchesList,
          );
          if (
            matchIndex !== -1 &&
            (!showingDetail ||
              selectedMatch?.homeTeamIdentifier !== urlMatch.homeTeamIdentifier)
          ) {
            setSelectedMatch(allMatchesList[matchIndex]);
            setCurrentMatchIndex(matchIndex);
            setShowingDetail(true);
            window.scrollTo(0, 0);
          }
        } else if (showingDetail) {
          setSelectedMatch(null);
          setShowingDetail(false);
        }
      }
    };
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, [allMatchesList, showingDetail]);
  useEffect(() => {
    if (!window.db) return;
    const eventsRef = collection(window.db, "matchEvents");
    const unsubscribe = onSnapshot(
      eventsRef,
      (snapshot) => {
        const goalsByMatch = {};
        snapshot.forEach((doc) => {
          const event = doc.data();
          if (event.eventType === "goal") {
            if (!goalsByMatch[event.matchId]) {
              goalsByMatch[event.matchId] = {
                home: 0,
                away: 0,
              };
            }
            if (event.team === "home") {
              goalsByMatch[event.matchId].home++;
            } else if (event.team === "away") {
              goalsByMatch[event.matchId].away++;
            }
          }
        });
        setMatchScoresFromEvents((prev) => {
          const newScores = {};
          Object.keys(goalsByMatch).forEach((matchId) => {
            newScores[matchId] = goalsByMatch[matchId];
          });
          return newScores;
        });
      },
      (error) => {},
    );
    return () => {
      unsubscribe();
    };
  }, [window.db]);
  useEffect(() => {
    return () => {
      if (
        window.__matchesRealTimeUnsubscribe &&
        typeof window.__matchesRealTimeUnsubscribe === "function"
      ) {
        window.__matchesRealTimeUnsubscribe();
      }
    };
  }, []);
  useEffect(() => {
    if (!window.db || matches.length === 0) return;
    const loadHallNames = async () => {
      const hallIds = new Set();
      matches.forEach((match) => {
        if (match.hallId) hallIds.add(match.hallId);
      });
      const names = {
        ...hallNames,
      };
      let needsUpdate = false;
      for (const hallId of hallIds) {
        if (!names[hallId]) {
          try {
            const hallRef = doc(window.db, "places", hallId);
            const hallSnap = await getDoc(hallRef);
            if (hallSnap.exists()) {
              names[hallId] = hallSnap.data().name || "Športová hala";
            } else {
              names[hallId] = "Športová hala";
            }
          } catch (err) {
            names[hallId] = "Športová hala";
          }
          needsUpdate = true;
        }
      }
      if (needsUpdate) setHallNames(names);
    };
    loadHallNames();
  }, [matches]);
  useEffect(() => {
    const init = async () => {
      if (window.globalUserProfileData) {
        setUserProfile(window.globalUserProfileData);
        const hallId = window.globalUserProfileData.hallId;
        if (hallId) {
          await loadCategoryColors();
          await loadGroupsData();
          await loadHallInfo(hallId);
          await loadMatches(hallId);
        } else {
          setError("Používateľ nemá priradenú žiadnu halu");
          setLoading(false);
        }
      }
    };
    if (window.globalUserProfileData) {
      init();
    } else {
      window.addEventListener("globalDataUpdated", init);
      return () => window.removeEventListener("globalDataUpdated", init);
    }
  }, []);
  const getMatchesByDay = () => {
    const groups = {};
    matches.forEach((match) => {
      if (match.scheduledTime) {
        try {
          const date = match.scheduledTime.toDate();
          const dateKey = date.toDateString();
          if (!groups[dateKey]) {
            groups[dateKey] = {
              date: date,
              matches: [],
            };
          }
          groups[dateKey].matches.push(match);
        } catch (e) {}
      }
    });
    return Object.values(groups).sort((a, b) => a.date - b.date);
  };
  if (showingDetail && selectedMatch) {
    return React.createElement(MatchDetailView, {
      key: selectedMatch.id,
      match: selectedMatch,
      teamNames: teamNames,
      onBack: handleBackToList,
      hallInfo: hallInfo,
      categoryDrawColors: categoryDrawColors,
      groupsData: groupsData,
      allMatches: allMatchesList,
      currentMatchIndex: currentMatchIndex,
      onNavigate: handleNavigateMatch,
      onMatchUpdate: handleMatchUpdate,
    });
  }
  if (loading) {
    return React.createElement(
      "div",
      {
        className: "flex justify-center items-center py-16",
      },
      React.createElement("div", {
        className:
          "animate-spin rounded-full h-32 w-32 border-b-4 border-blue-500",
      }),
    );
  }
  if (error) {
    return React.createElement(
      "div",
      {
        className:
          "bg-yellow-50 border border-yellow-200 rounded-lg p-6 text-center m-4",
      },
      React.createElement("i", {
        className:
          "fa-solid fa-exclamation-triangle text-yellow-500 text-3xl mb-3",
      }),
      React.createElement(
        "p",
        {
          className: "text-yellow-700",
        },
        error,
      ),
    );
  }
  const groupMatchesByDay = (matchesList) => {
    const groups = {};
    matchesList.forEach((match) => {
      if (match.scheduledTime) {
        try {
          const date = match.scheduledTime.toDate();
          const dateKey = date.toDateString();
          if (!groups[dateKey]) {
            groups[dateKey] = {
              date: date,
              matches: [],
            };
          }
          groups[dateKey].matches.push(match);
        } catch (e) {}
      }
    });
    return Object.values(groups).sort((a, b) => a.date - b.date);
  };
  const allDays = groupMatchesByDay(matches);
  const uniqueCategories = [];
  const categoryMap = {};
  matches.forEach((match) => {
    let categoryName = match.categoryName;
    if (!categoryName && match.categoryId && categoriesData[match.categoryId]) {
      categoryName = categoriesData[match.categoryId];
    }
    if (!categoryName) return;
    const categoryKey = match.categoryId || categoryName;
    if (!categoryMap[categoryKey]) {
      categoryMap[categoryKey] = {
        id: match.categoryId || categoryName,
        name: categoryName,
      };
      uniqueCategories.push(categoryMap[categoryKey]);
    }
  });
  uniqueCategories.sort((a, b) =>
    a.name.localeCompare(b.name, "sk", {
      sensitivity: "base",
    }),
  );
  const uniqueHalls = [];
  const hallMap = {};
  matches.forEach((match) => {
    if (!match.hallId) return;
    const hallName = hallNames[match.hallId] || "Športová hala";
    if (!hallMap[match.hallId]) {
      hallMap[match.hallId] = {
        id: match.hallId,
        name: hallName,
      };
      uniqueHalls.push(hallMap[match.hallId]);
    }
  });
  uniqueHalls.sort((a, b) =>
    a.name.localeCompare(b.name, "sk", {
      sensitivity: "base",
    }),
  );
  const uniqueGroups = [];
  const groupMap = {};
  if (selectedCategory) {
    const categoryGroups = groupsData[selectedCategory] || [];
    categoryGroups.forEach((group) => {
      if (!groupMap[group.name]) {
        groupMap[group.name] = group;
        uniqueGroups.push(group);
      }
    });
    uniqueGroups.sort((a, b) =>
      a.name.localeCompare(b.name, "sk", {
        sensitivity: "base",
      }),
    );
  }
  let filteredMatches = [...matches];
  if (selectedDay !== null) {
    filteredMatches = filteredMatches.filter((match) => {
      if (!match.scheduledTime) return false;
      try {
        return match.scheduledTime.toDate().toDateString() === selectedDay;
      } catch (e) {
        return false;
      }
    });
  }
  if (selectedCategory !== null) {
    filteredMatches = filteredMatches.filter((match) => {
      if (match.categoryId === selectedCategory) return true;
      if (match.categoryName === selectedCategory) return true;
      if (
        match.categoryId &&
        categoriesData[match.categoryId] === selectedCategory
      )
        return true;
      return false;
    });
  }
  if (selectedGroup !== null) {
    if (selectedGroup === "__PLAYOFF__") {
      filteredMatches = filteredMatches.filter((match) =>
        isEliminationMatch(match),
      );
    } else {
      filteredMatches = filteredMatches.filter(
        (match) => match.groupName === selectedGroup,
      );
    }
  }
  if (selectedHall !== null) {
    filteredMatches = filteredMatches.filter((match) => {
      if (match.hallId === selectedHall) return true;
      const hallName = hallNames[match.hallId] || match.hallId;
      return (
        hallName === selectedHall || hallNames[match.hallId] === selectedHall
      );
    });
  }
  const hasFilters =
    selectedDay !== null ||
    selectedCategory !== null ||
    selectedGroup !== null ||
    selectedHall !== null;
  let displayMatches;
  let displayDays;
  if (hasFilters) {
    displayMatches = filteredMatches;
    displayDays = groupMatchesByDay(filteredMatches);
  } else {
    displayMatches = matches;
    displayDays = allDays;
  }
  return React.createElement(
    "div",
    {
      className: "max-w-7xl mx-auto px-0 sm:px-4 py-4 sm:py-6",
    },
    React.createElement(
      "div",
      {
        className: "mb-3 sm:mb-8 text-center",
      },
      React.createElement(
        "h1",
        {
          className: "text-xl sm:text-2xl font-bold text-gray-800",
        },
        "Zápasy",
      ),
    ),
    (allDays.length > 0 || uniqueHalls.length > 1) &&
      React.createElement(
        "div",
        {
          className:
            "mb-3 flex flex-wrap gap-3 justify-center items-center border-t border-gray-200 pt-3",
        },
        allDays.length > 0 &&
          React.createElement(
            "select",
            {
              value: selectedDay || "",
              onChange: (e) => setSelectedDay(e.target.value || null),
              className:
                "px-3 py-2 rounded-lg text-xs sm:text-sm font-medium bg-white border border-gray-300 text-gray-700 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500",
            },
            React.createElement(
              "option",
              {
                value: "",
              },
              "Všetky dni",
            ),
            allDays.map((dayGroup, index) =>
              React.createElement(
                "option",
                {
                  key: `day-option-${index}`,
                  value: dayGroup.date.toDateString(),
                },
                formatDateHeader(dayGroup.date),
              ),
            ),
          ),
        uniqueHalls.length > 1 &&
          React.createElement(
            "select",
            {
              value: selectedHall || "",
              onChange: (e) => setSelectedHall(e.target.value || null),
              className:
                "px-3 py-2 rounded-lg text-xs sm:text-sm font-medium bg-white border border-gray-300 text-gray-700 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500",
            },
            React.createElement(
              "option",
              {
                value: "",
              },
              "Všetky miesta",
            ),
            uniqueHalls.map((hall, index) =>
              React.createElement(
                "option",
                {
                  key: `hall-option-${index}`,
                  value: hall.id || hall.name,
                },
                hall.name,
              ),
            ),
          ),
        selectedCategory &&
          uniqueGroups.length > 0 &&
          React.createElement(
            "select",
            {
              value: selectedGroup || "",
              onChange: (e) => setSelectedGroup(e.target.value || null),
              className:
                "px-3 py-2 rounded-lg text-xs sm:text-sm font-medium bg-white border border-gray-300 text-gray-700 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500",
            },
            React.createElement(
              "option",
              {
                value: "",
              },
              "Všetky skupiny",
            ),
            React.createElement(
              "option",
              {
                value: "__PLAYOFF__",
              },
              "Playoff",
            ),
            uniqueGroups.map((group, index) =>
              React.createElement(
                "option",
                {
                  key: `group-option-${index}`,
                  value: group.name,
                },
                `${group.name} (${group.type || "skupina"})`,
              ),
            ),
          ),
      ),
    (() => {
      if (hasFilters && displayDays.length === 0) {
        const filterDescriptions = [];
        if (selectedDay) {
          const date = new Date(selectedDay);
          filterDescriptions.push(formatDateHeader(date));
        }
        if (selectedCategory) {
          const categoryName =
            categoriesData[selectedCategory] || selectedCategory;
          filterDescriptions.push(`kategória: ${categoryName}`);
        }
        if (selectedGroup) {
          let groupDisplay = selectedGroup;
          if (selectedGroup === "__PLAYOFF__") {
            groupDisplay = "Playoff";
          }
          filterDescriptions.push(`skupina: ${groupDisplay}`);
        }
        if (selectedHall) {
          const hallName = hallNames[selectedHall] || selectedHall;
          filterDescriptions.push(`miesto: ${hallName}`);
        }
        const filterText = filterDescriptions.join(", ");
        return React.createElement(
          "div",
          {
            className:
              "text-center py-12 bg-gray-50 rounded-xl border border-gray-200",
          },
          React.createElement("i", {
            className: "fa-solid fa-filter text-4xl mb-4 text-gray-400",
          }),
          React.createElement(
            "p",
            {
              className: "text-lg font-medium text-gray-700 mb-2",
            },
            "Pre zvolený filter neexistujú žiadne zápasy",
          ),
          React.createElement(
            "button",
            {
              onClick: () => {
                setSelectedDay(null);
                setSelectedCategory(null);
                setSelectedGroup(null);
                setSelectedHall(null);
              },
              className:
                "mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors cursor-pointer",
            },
            "Zrušiť všetky filtre",
          ),
        );
      }
      if (!hasFilters && displayDays.length === 0) {
        return React.createElement(
          "div",
          {
            className: "text-center py-12 text-gray-500 bg-gray-50 rounded-xl",
          },
          React.createElement("i", {
            className: "fa-solid fa-calendar-xmark text-5xl mb-3 opacity-50",
          }),
          React.createElement(
            "p",
            {
              className: "text-lg",
            },
            "Žiadne zápasy pre túto halu",
          ),
        );
      }
      const renderDetailButtonForCard = (match) => {
        const matchStatus =
          matchStatuses[match.id] || match.status || "scheduled";
        const isActive =
          matchStatus === "in-progress" || matchStatus === "paused";
        const buttonClass = isActive
          ? "bg-yellow-100 hover:bg-yellow-200 text-yellow-800 text-xs px-4 py-1.5 rounded-full transition-colors cursor-pointer"
          : "bg-gray-200 hover:bg-gray-300 text-gray-900 text-xs px-4 py-1.5 rounded-full transition-colors cursor-pointer";
        return React.createElement(
          "button",
          {
            onClick: () => {
              const matchIndexInAll = allMatchesList.findIndex(
                (m) => m.id === match.id,
              );
              if (matchIndexInAll !== -1) {
                handleDetailClick(match, matchIndexInAll);
              } else {
                handleDetailClick(match, currentMatchIndex);
              }
            },
            className: buttonClass,
            style: {
              fontWeight: "500",
            },
          },
          "Detail",
        );
      };
      const renderMatchCard = (match, keyPrefix) => {
        const dateTime = formatMatchDateTime(match.scheduledTime);
        const eventsScore = matchScoresFromEvents[match.id];
        const matchStatus =
          matchStatuses[match.id] || match.status || "scheduled";
        const isMatchInProgress =
          matchStatus === "in-progress" || matchStatus === "paused";
        const isMatchCompleted = matchStatus === "completed";
        const hasDbScore =
          match.homeScore !== undefined &&
          match.homeScore !== null &&
          match.awayScore !== undefined &&
          match.awayScore !== null;
        let displayHomeScore = null;
        let displayAwayScore = null;
        let showScore = false;
        if (isMatchInProgress) {
          if (eventsScore && (eventsScore.home > 0 || eventsScore.away > 0)) {
            displayHomeScore = eventsScore.home;
            displayAwayScore = eventsScore.away;
          } else {
            displayHomeScore = 0;
            displayAwayScore = 0;
          }
          showScore = true;
        } else if (hasDbScore) {
          displayHomeScore = match.homeScore;
          displayAwayScore = match.awayScore;
          showScore = true;
        }
        const homeTeamDisplay =
          teamNames[match.homeTeamIdentifier] ||
          getDisplayTeamName(match.homeTeamIdentifier);
        const awayTeamDisplay =
          teamNames[match.awayTeamIdentifier] ||
          getDisplayTeamName(match.awayTeamIdentifier);
        const matchHallName =
          hallNames[match.hallId] || hallInfo?.name || "Športová hala";
        const categoryColor = getCategoryDrawColor(match.categoryId);
        const lighterCategoryColor = getLighterColor(categoryColor);
        const matchColors = getMatchColors(match, groupsData);
        const infoTags = [];
        let categoryDisplayTag = match.categoryName;
        if (
          !categoryDisplayTag &&
          match.categoryId &&
          categoriesData[match.categoryId]
        ) {
          categoryDisplayTag = categoriesData[match.categoryId];
        }
        if (categoryDisplayTag) {
          infoTags.push(
            React.createElement(
              "span",
              {
                key: "category",
                className:
                  "inline-block text-xs px-2 py-0.5 rounded-full whitespace-nowrap",
                style: {
                  backgroundColor: lighterCategoryColor,
                  color: categoryColor,
                  fontWeight: "500",
                },
              },
              categoryDisplayTag,
            ),
          );
        }
        if (match.groupName && !match.isPlacementMatch) {
          let groupColors;
          if (isEliminationMatch(match)) {
            groupColors = ELIMINATION_COLORS;
          } else {
            groupColors = getGroupTypeColors(
              match.groupName,
              match.categoryId,
              groupsData,
            );
          }
          infoTags.push(
            React.createElement(
              "span",
              {
                key: "group",
                className:
                  "inline-block text-xs px-2 py-0.5 rounded-full whitespace-nowrap",
                style: {
                  backgroundColor: groupColors.backgroundColor,
                  color: groupColors.textColor,
                  fontWeight: "500",
                },
              },
              match.groupName,
            ),
          );
        }
        if (match.isPlacementMatch) {
          infoTags.push(
            React.createElement(
              "span",
              {
                key: "placement",
                className:
                  "inline-block text-xs px-2 py-0.5 rounded-full whitespace-nowrap",
                style: {
                  backgroundColor: ELIMINATION_COLORS.backgroundColor,
                  color: ELIMINATION_COLORS.textColor,
                  fontWeight: "500",
                },
              },
              `o ${match.placementRank}. miesto`,
            ),
          );
        }
        if (match.matchType && !match.isPlacementMatch) {
          infoTags.push(
            React.createElement(
              "span",
              {
                key: "type",
                className:
                  "inline-block text-xs px-2 py-0.5 rounded-full whitespace-nowrap",
                style: {
                  backgroundColor: matchColors.backgroundColor,
                  color: matchColors.textColor,
                  fontWeight: "500",
                },
              },
              match.matchType,
            ),
          );
        }
        return React.createElement(
          "div",
          {
            key: `${keyPrefix}-card`,
            className:
              "bg-white rounded-lg border border-gray-200 p-3 sm:p-4 hover:shadow-md transition-shadow",
          },
          React.createElement(
            "div",
            {
              className: "flex items-center justify-between gap-3",
            },
            React.createElement(
              "div",
              {
                className: "flex flex-col gap-0.5 min-w-0 flex-1",
              },
              React.createElement(
                "div",
                {
                  className:
                    "font-semibold text-gray-800 text-sm sm:text-base text-left truncate",
                },
                homeTeamDisplay,
              ),
              React.createElement(
                "div",
                {
                  className:
                    "font-semibold text-gray-800 text-sm sm:text-base text-left truncate",
                },
                awayTeamDisplay,
              ),
            ),
            showScore
              ? React.createElement(
                  "div",
                  {
                    className: "flex flex-col gap-0.5 flex-shrink-0",
                  },
                  React.createElement(
                    "span",
                    {
                      className:
                        "font-bold text-gray-800 text-lg sm:text-xl text-right",
                    },
                    displayHomeScore,
                  ),
                  React.createElement(
                    "span",
                    {
                      className:
                        "font-bold text-gray-800 text-lg sm:text-xl text-right",
                    },
                    displayAwayScore,
                  ),
                )
              : React.createElement(
                  "span",
                  {
                    className:
                      "text-gray-400 font-medium text-sm flex-shrink-0",
                  },
                  "VS",
                ),
          ),
          React.createElement(
            "div",
            {
              className:
                "flex items-center justify-between gap-3 mt-2 text-xs text-gray-500",
            },
            React.createElement(
              "div",
              {
                className: "flex items-center gap-1 flex-shrink-0",
              },
              React.createElement("i", {
                className: "fa-regular fa-clock",
              }),
              React.createElement(
                "span",
                {
                  className: "font-mono font-medium",
                },
                dateTime?.time || "--:--",
              ),
            ),
            React.createElement(
              "div",
              {
                className:
                  "flex items-center gap-1 min-w-0 justify-end text-right",
              },
              React.createElement(
                "span",
                {
                  className: "truncate",
                },
                matchHallName,
              ),
              React.createElement("i", {
                className:
                  "fa-solid fa-location-dot text-blue-400 flex-shrink-0",
              }),
            ),
          ),
          React.createElement(
            "div",
            {
              className:
                "flex flex-wrap items-center justify-between gap-2 mt-2 pt-2 border-t border-gray-100",
            },
            React.createElement(
              "div",
              {
                className: "flex flex-wrap gap-1",
              },
              infoTags,
            ),
            renderDetailButtonForCard(match),
          ),
        );
      };
      return React.createElement(
        "div",
        {
          className: "space-y-2",
        },
        displayDays.map((dayGroup, dayIndex) => {
          const dayDate = dayGroup.date;
          const dayMatches = dayGroup.matches;
          return React.createElement(
            "div",
            {
              key: `day-section-${dayIndex}`,
              className:
                "bg-white rounded-lg border border-gray-200 overflow-hidden",
            },
            React.createElement(
              "div",
              {
                className:
                  "bg-blue-50 px-3 sm:px-4 py-2 sm:py-3 border-b border-gray-200",
              },
              React.createElement(
                "div",
                {
                  className: "flex items-center gap-2",
                },
                React.createElement("i", {
                  className: "fa-regular fa-calendar text-blue-500 text-lg",
                }),
                React.createElement(
                  "span",
                  {
                    className:
                      "font-semibold text-gray-800 text-sm sm:text-base",
                  },
                  formatDateHeader(dayDate),
                ),
              ),
            ),
            React.createElement(
              "div",
              {
                className: "p-2 sm:p-3 flex flex-col gap-2 sm:gap-3",
              },
              dayMatches.map((match, matchIndex) =>
                renderMatchCard(match, `day-${dayIndex}-match-${matchIndex}`),
              ),
            ),
          );
        }),
      );
    })(),
  );
};
const renderApp = () => {
  const rootElement = document.getElementById("root");
  if (rootElement && ReactDOM) {
    const root = ReactDOM.createRoot(rootElement);
    root.render(React.createElement(MatchesHallApp));
  }
};
if (window.db && window.globalUserProfileData) {
  renderApp();
} else {
  window.addEventListener("globalDataUpdated", () => {
    if (window.db && window.globalUserProfileData) {
      renderApp();
    }
  });
  setTimeout(() => {
    if (window.db && window.globalUserProfileData) {
      renderApp();
    }
  }, 3000);
}
