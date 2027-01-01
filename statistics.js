import React from "https://esm.sh/react@18.2.0";
import ReactDOM from "https://esm.sh/react-dom@18.2.0";
import {
  doc,
  getDoc,
  onSnapshot,
  updateDoc,
  collection,
  query,
  getDocs,
  setDoc,
  addDoc,
  serverTimestamp,
  where,
} from "./firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
const { useState, useEffect, useRef, useCallback, useMemo } = React;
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
export const subscribe = (cb) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const slovakCollator = new Intl.Collator("sk", {
  sensitivity: "base",
  ignorePunctuation: true,
  numeric: false,
});
const loadTeamMembers = (teamName, categoryName, onUpdate, onMappedName) => {
  if (!window.db || !teamName || !categoryName) {
    if (onUpdate) onUpdate([]);
    if (onMappedName) onMappedName(teamName);
    return () => {};
  }
  const actualTeamName = teamName;
  if (onMappedName) {
    onMappedName(actualTeamName);
  }
  const usersRef = collection(window.db, "users");
  const unsubscribe = onSnapshot(
    usersRef,
    (usersSnapshot) => {
      const membersMap = new Map();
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
            if (
              foundTeam.playerDetails &&
              Array.isArray(foundTeam.playerDetails)
            ) {
              foundTeam.playerDetails.forEach((player, idx) => {
                const uniqueKey = `${actualTeamName}_${categoryName}_Hrac_${player.firstName || ""}_${player.lastName || ""}_${player.jerseyNumber || idx}`;
                if (!membersMap.has(uniqueKey)) {
                  membersMap.set(uniqueKey, {
                    type: "Hráč",
                    firstName: player.firstName || "",
                    lastName: player.lastName || "",
                    jerseyNumber: player.jerseyNumber || "",
                    registrationNumber: player.registrationNumber || "",
                    userId: userId,
                    originalIndex: idx,
                    dbArrayName: "playerDetails",
                    teamName: actualTeamName,
                    categoryName: categoryName,
                  });
                }
              });
            }
            if (
              foundTeam.menTeamMemberDetails &&
              Array.isArray(foundTeam.menTeamMemberDetails)
            ) {
              foundTeam.menTeamMemberDetails.forEach((member, idx) => {
                const uniqueKey = `${actualTeamName}_${categoryName}_RT_M_${member.firstName || ""}_${member.lastName || ""}_${member.jerseyNumber || idx}`;
                if (!membersMap.has(uniqueKey)) {
                  membersMap.set(uniqueKey, {
                    type: "Člen RT (muž)",
                    firstName: member.firstName || "",
                    lastName: member.lastName || "",
                    jerseyNumber: "",
                    registrationNumber: member.registrationNumber || "",
                    userId: userId,
                    originalIndex: idx,
                    dbArrayName: "menTeamMemberDetails",
                    teamName: actualTeamName,
                    categoryName: categoryName,
                  });
                }
              });
            }
            if (
              foundTeam.womenTeamMemberDetails &&
              Array.isArray(foundTeam.womenTeamMemberDetails)
            ) {
              foundTeam.womenTeamMemberDetails.forEach((member, idx) => {
                const uniqueKey = `${actualTeamName}_${categoryName}_RT_Z_${member.firstName || ""}_${member.lastName || ""}_${member.jerseyNumber || idx}`;
                if (!membersMap.has(uniqueKey)) {
                  membersMap.set(uniqueKey, {
                    type: "Člen RT (žena)",
                    firstName: member.firstName || "",
                    lastName: member.lastName || "",
                    jerseyNumber: "",
                    registrationNumber: member.registrationNumber || "",
                    userId: userId,
                    originalIndex: idx,
                    dbArrayName: "womenTeamMemberDetails",
                    teamName: actualTeamName,
                    categoryName: categoryName,
                  });
                }
              });
            }
            break;
          }
        }
      }
      const members = Array.from(membersMap.values());
      const rtMembers = members.filter((m) => m.type !== "Hráč");
      const players = members.filter((m) => m.type === "Hráč");
      const sortedMembers = [...rtMembers, ...players];
      if (onUpdate) onUpdate(sortedMembers);
    },
    (error) => {
      if (onUpdate) onUpdate([]);
    },
  );
  return unsubscribe;
};
const forceUpdateUI = () => {
  const rootElement = document.getElementById("root");
  if (
    rootElement &&
    typeof ReactDOM !== "undefined" &&
    typeof React !== "undefined"
  ) {
    try {
      const userProfileData = window.globalUserProfileData || null;
      const root = ReactDOM.createRoot(rootElement);
      root.render(
        React.createElement(TeamsOverviewApp, {
          userProfileData: userProfileData,
        }),
      );
    } catch (error) {}
  }
};
window.forceUpdateUI = forceUpdateUI;
const TeamStatsCollector = ({ teamName, categoryName, onStatsUpdate }) => {
  const [rosterData, setRosterData] = useState([]);
  const [unsubscribe, setUnsubscribe] = useState(null);
  const [membersStats, setMembersStats] = useState({});
  useEffect(() => {
    let timeoutId = null;
    let unsub = null;
    const loadRoster = () => {
      const handleMembersUpdate = (members) => {
        console.error("DIAG roster snapshot, members:", members.length);
        setRosterData((prev) =>
          JSON.stringify(prev) === JSON.stringify(members) ? prev : members,
        );
      };
      try {
        unsub = loadTeamMembers(teamName, categoryName, handleMembersUpdate);
        setUnsubscribe(() => unsub);
      } catch (error) {
        setRosterData([]);
      }
    };
    loadRoster();
    return () => {
      if (unsub) {
        try {
          unsub();
        } catch (e) {}
      }
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [teamName, categoryName]);
  const convertIdentifierToDisplayName = (identifier) => {
    if (!identifier) return identifier;
    if (
      window.teamManager &&
      typeof window.teamManager.getTeamNameByDisplayIdSync === "function"
    ) {
      try {
        const convertedName =
          window.teamManager.getTeamNameByDisplayIdSync(identifier);
        if (convertedName && convertedName !== identifier) {
          return convertedName;
        }
      } catch (err) {}
    }
    return identifier;
  };
  const teamNameContainsCategory = (teamNameToCheck, categoryNameToCheck) => {
    if (!teamNameToCheck || !categoryNameToCheck) return false;
    return teamNameToCheck.includes(categoryNameToCheck);
  };
  useEffect(() => {
    console.error(
      "DIAG main effect START, rosterData:",
      rosterData ? rosterData.length : "null",
    );
    if (!rosterData || rosterData.length === 0 || !window.db) {
      setMembersStats({});
      if (onStatsUpdate) onStatsUpdate(teamName, {});
      return;
    }
    const currentTeamName = teamName;
    const currentCategoryName = categoryName;
    if (!currentTeamName || !currentCategoryName) {
      setMembersStats({});
      if (onStatsUpdate) onStatsUpdate(teamName, {});
      return;
    }
    const matchesRef = collection(window.db, "matches");
    const matchesQuery = query(matchesRef);
    let matchIds = new Set();
    let isFirstLoad = true;
    let matchTeamMap = {};
    let eventsUnsubscribe = null;
    let unsubscribeMatches = null;
    let isCancelled = false;
    let matchTrackerReadyListener = null;
    let mappingIncomplete = false;
    let previousMatchStatuses = {};
    let matchTrackerWasReady = false;
    let matchTrackerReadyHandled = false;
    const teamNameContainsCategory = (teamNameToCheck, categoryNameToCheck) => {
      if (!teamNameToCheck || !categoryNameToCheck) return false;
      return teamNameToCheck.includes(categoryNameToCheck);
    };
    const categoryMatches = (matchCat, currentCat) => {
      if (!matchCat || !currentCat) return false;
      if (matchCat === currentCat) return true;
      if (
        window.categoriesData &&
        window.categoriesData[matchCat] === currentCat
      )
        return true;
      return false;
    };
    const mapMatchTeamName = async (matchTeamName, categoryNameForMapping) => {
      if (!matchTeamName) {
        return {
          mapped: matchTeamName,
          incomplete: false,
          reason: null,
        };
      }
      if (
        !window.matchTracker ||
        typeof window.matchTracker.getTeamNameByDisplayId !== "function"
      ) {
        return {
          mapped: matchTeamName,
          incomplete: true,
          reason: "tracker_missing",
        };
      }
      if (
        typeof window.matchTracker.isDataReady === "function" &&
        !window.matchTracker.isDataReady()
      ) {
        return {
          mapped: matchTeamName,
          incomplete: true,
          reason: "tracker_not_ready",
        };
      }
      try {
        const mapped =
          await window.matchTracker.getTeamNameByDisplayId(matchTeamName);
        if (mapped && mapped !== matchTeamName) {
          return {
            mapped,
            incomplete: false,
            reason: null,
          };
        }
        const containsCategory = teamNameContainsCategory(
          matchTeamName,
          categoryNameForMapping,
        );
        if (containsCategory) {
          return {
            mapped: matchTeamName,
            incomplete: true,
            reason: "group_not_ready",
          };
        }
        return {
          mapped: matchTeamName,
          incomplete: false,
          reason: null,
        };
      } catch (err) {
        return {
          mapped: matchTeamName,
          incomplete: true,
          reason: "error",
        };
      }
    };
    const calculateStatsFromEvents = (eventsSnapshot) => {
      const stats = {};
      const statsByDbKey = new Map();
      rosterData.forEach((member) => {
        const memberKey = `${member.type}_${member.originalIndex}`;
        stats[memberKey] = {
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
          teamName: member.teamName,
          categoryName: member.categoryName,
        };
        if (member.categoryName === currentCategoryName) {
          statsByDbKey.set(
            `${member.dbArrayName}|${member.originalIndex}`,
            memberKey,
          );
        }
      });
      eventsSnapshot.forEach((doc) => {
        const eventData = doc.data();
        const matchId = eventData.matchId;
        if (
          eventData.categoryName &&
          eventData.categoryName !== currentCategoryName
        ) {
          return;
        }
        const matchInfo = matchTeamMap[matchId];
        if (!matchInfo) {
          return;
        }
        let isOurTeam = false;
        const homeTeam = matchInfo.homeTeam || "";
        const awayTeam = matchInfo.awayTeam || "";
        if (eventData.team === "home") {
          if (
            homeTeam === currentTeamName &&
            categoryMatches(matchInfo.homeCategory, currentCategoryName)
          ) {
            isOurTeam = true;
          }
        } else if (eventData.team === "away") {
          if (
            awayTeam === currentTeamName &&
            categoryMatches(matchInfo.awayCategory, currentCategoryName)
          ) {
            isOurTeam = true;
          }
        }
        if (!isOurTeam) {
          return;
        }
        let foundMemberKey = null;
        const eventMemberTypeKey =
          eventData.memberTypeKey || eventData.memberType || "";
        const eventMemberIndex = eventData.memberIndex;
        if (eventMemberIndex === undefined || eventMemberIndex === null) {
          return;
        }
        foundMemberKey =
          statsByDbKey.get(`${eventMemberTypeKey}|${eventMemberIndex}`) || null;
        if (!foundMemberKey) {
          const typeMapping = {
            players: "playerDetails",
            playerDetails: "players",
            menTeamMemberDetails: "menTeamMemberDetails",
            womenTeamMemberDetails: "womenTeamMemberDetails",
          };
          const mappedType =
            typeMapping[eventMemberTypeKey] || eventMemberTypeKey;
          foundMemberKey =
            statsByDbKey.get(`${mappedType}|${eventMemberIndex}`) || null;
        }
        if (!foundMemberKey) {
          return;
        }
        const stat = stats[foundMemberKey];
        switch (eventData.eventType) {
          case "goal":
            stat.goals++;
            if (eventData.eventSubtype === "converted_penalty") {
              stat.convertedPenalties++;
            }
            break;
          case "penalty":
            stat.missedPenalties++;
            break;
          case "card":
            if (eventData.eventSubtype === "yellow") {
              stat.yellowCards++;
            } else if (eventData.eventSubtype === "red") {
              stat.redCards++;
            } else if (eventData.eventSubtype === "blue") {
              stat.blueCards++;
            }
            break;
          case "exclusion":
            stat.exclusions++;
            break;
        }
      });
      return stats;
    };
    const computeEventsHash = (events) => {
      if (!events || events.length === 0) return "empty";
      const sorted = [...events].sort((a, b) => {
        const aId = a.id || "";
        const bId = b.id || "";
        return aId.localeCompare(bId);
      });
      return sorted
        .map((e) => {
          const id = e.id || "";
          const type = e.eventType || "";
          const subtype = e.eventSubtype || "";
          const team = e.team || "";
          const memberIdx = e.memberIndex ?? "";
          const memberTypeKey = e.memberTypeKey || e.memberType || "";
          return `${id}|${type}|${subtype}|${team}|${memberIdx}|${memberTypeKey}`;
        })
        .join(";");
    };
    const updateLocalEventsCache = (eventsSnapshot) => {
      let anyChange = false;
      const eventsByMatch = new Map();
      eventsSnapshot.forEach((doc) => {
        const data = doc.data();
        const matchId = data.matchId;
        if (!matchId) return;
        if (!eventsByMatch.has(matchId)) {
          eventsByMatch.set(matchId, []);
        }
        eventsByMatch.get(matchId).push({
          id: doc.id,
          ...data,
        });
      });
      for (const [matchId, newEvents] of eventsByMatch.entries()) {
        const oldEvents = localEventsCache.get(matchId) || [];
        const oldHash = computeEventsHash(oldEvents);
        const newHash = computeEventsHash(newEvents);
        if (oldHash !== newHash) {
          anyChange = true;
          localEventsCache.set(matchId, newEvents);
        }
      }
      for (const matchId of localEventsCache.keys()) {
        if (!eventsByMatch.has(matchId)) {
          anyChange = true;
          localEventsCache.delete(matchId);
        }
      }
      return anyChange;
    };
    const setupEventsListener = (matchIdsArray) => {
      console.error(
        "DIAG setupEventsListener, matchIds:",
        matchIdsArray.length,
      );
      if (eventsUnsubscribe) {
        try {
          eventsUnsubscribe();
        } catch (e) {}
        eventsUnsubscribe = null;
      }
      if (matchIdsArray.length === 0) {
        const emptyStats = {};
        rosterData.forEach((member) => {
          const memberKey = `${member.type}_${member.originalIndex}`;
          emptyStats[memberKey] = {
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
            teamName: member.teamName,
            categoryName: member.categoryName,
          };
        });
        setMembersStats(emptyStats);
        if (onStatsUpdate) onStatsUpdate(teamName, emptyStats);
        return;
      }
      const chunkSize = 10;
      const chunks = [];
      for (let i = 0; i < matchIdsArray.length; i += chunkSize) {
        chunks.push(matchIdsArray.slice(i, i + chunkSize));
      }
      const listeners = [];
      const chunkStatsCache = new Map();
      chunks.forEach((chunk, chunkIndex) => {
        const eventsRef = collection(window.db, "matchEvents");
        const eventsQuery = query(eventsRef, where("matchId", "in", chunk));
        const listener = onSnapshot(
          eventsQuery,
          (eventsSnapshot) => {
            console.error(
              "DIAG chunk listener, chunk:",
              chunkIndex,
              "docs:",
              eventsSnapshot.size,
            );
            const hasChange = updateLocalEventsCache(eventsSnapshot);
            console.error("DIAG chunk", chunkIndex, "hasChange:", hasChange);
            if (!hasChange) {
              return;
            }
            chunkStatsCache.set(
              chunkIndex,
              calculateStatsFromEvents(eventsSnapshot),
            );
            const combinedStats = {};
            chunkStatsCache.forEach((chunkStats) => {
              Object.entries(chunkStats).forEach(([memberKey, stat]) => {
                if (!combinedStats[memberKey]) {
                  combinedStats[memberKey] = {
                    goals: 0,
                    convertedPenalties: 0,
                    missedPenalties: 0,
                    yellowCards: 0,
                    redCards: 0,
                    blueCards: 0,
                    exclusions: 0,
                    dbArrayName: stat.dbArrayName,
                    dbIndex: stat.dbIndex,
                    name: stat.name,
                    jerseyNumber: stat.jerseyNumber,
                    memberType: stat.memberType,
                    teamName: stat.teamName,
                    categoryName: stat.categoryName,
                  };
                }
                combinedStats[memberKey].goals += stat.goals;
                combinedStats[memberKey].convertedPenalties +=
                  stat.convertedPenalties;
                combinedStats[memberKey].missedPenalties +=
                  stat.missedPenalties;
                combinedStats[memberKey].yellowCards += stat.yellowCards;
                combinedStats[memberKey].redCards += stat.redCards;
                combinedStats[memberKey].blueCards += stat.blueCards;
                combinedStats[memberKey].exclusions += stat.exclusions;
              });
            });
            const finalStats = {};
            Object.entries(combinedStats).forEach(([memberKey, stat]) => {
              finalStats[memberKey] = {
                goals: stat.goals || 0,
                convertedPenalties: stat.convertedPenalties || 0,
                missedPenalties: stat.missedPenalties || 0,
                yellowCards: stat.yellowCards || 0,
                redCards: stat.redCards || 0,
                blueCards: stat.blueCards || 0,
                exclusions: stat.exclusions || 0,
                dbArrayName: stat.dbArrayName,
                dbIndex: stat.dbIndex,
                name: stat.name,
                jerseyNumber: stat.jerseyNumber,
                memberType: stat.memberType,
                teamName: stat.teamName,
                categoryName: stat.categoryName,
              };
            });
            setMembersStats(finalStats);
            if (onStatsUpdate) onStatsUpdate(teamName, finalStats);
          },
          (error) => {},
        );
        listeners.push(listener);
      });
      eventsUnsubscribe = () => {
        listeners.forEach((listener) => {
          try {
            listener();
          } catch (e) {}
        });
      };
    };
    let pendingSnapshot = null;
    let pendingProcessResolve = null;
    let retryTimeoutId = null;
    let mappingPollInterval = null;
    let globalEventsUnsubscribe = null;
    let globalEventsDebounceId = null;
    const localEventsCache = new Map();
    let lastEventsHash = "";
    const processMatches = async (matchesSnapshot, forceRemap = false) => {
      if (isCancelled) return;
      const isMatchTrackerReady =
        typeof window.matchTracker?.isDataReady === "function" &&
        window.matchTracker.isDataReady();
      if (!isMatchTrackerReady && !matchTrackerWasReady) {
        pendingSnapshot = matchesSnapshot;
        return;
      }
      if (isMatchTrackerReady && !matchTrackerWasReady) {
        matchTrackerWasReady = true;
      }
      const newMatchIds = new Set();
      const newMatchTeamMap = {};
      const rawMatches = [];
      matchesSnapshot.forEach((doc) => {
        rawMatches.push({
          id: doc.id,
          data: doc.data(),
        });
      });
      let hasNewCompletedMatch = false;
      rawMatches.forEach(({ id: matchId, data: matchData }) => {
        const currentStatus = matchData.status || "scheduled";
        const previousStatus = previousMatchStatuses[matchId];
        if (currentStatus === "completed" && previousStatus !== "completed") {
          hasNewCompletedMatch = true;
        }
      });
      const shouldRemap =
        forceRemap || hasNewCompletedMatch || mappingIncomplete;
      if (!shouldRemap) {
        rawMatches.forEach(({ id: matchId, data: matchData }) => {
          previousMatchStatuses[matchId] = matchData.status || "scheduled";
        });
        return;
      }
      if (!isFirstLoad && mappingIncomplete && hasNewCompletedMatch) {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      mappingIncomplete = false;
      let retryableIncomplete = false;
      const previousMatchTeamMap = matchTeamMap || {};
      const mappedMatches = await Promise.all(
        rawMatches.map(async ({ id: matchId, data: matchData }) => {
          const convertedHome = convertIdentifierToDisplayName(
            matchData.homeTeamIdentifier,
          );
          const convertedAway = convertIdentifierToDisplayName(
            matchData.awayTeamIdentifier,
          );
          const homeCategory =
            matchData.homeCategory ||
            matchData.categoryName ||
            matchData.categoryId ||
            "";
          const awayCategory =
            matchData.awayCategory ||
            matchData.categoryName ||
            matchData.categoryId ||
            "";
          const homeContainsCategory = teamNameContainsCategory(
            convertedHome,
            homeCategory,
          );
          const awayContainsCategory = teamNameContainsCategory(
            convertedAway,
            awayCategory,
          );
          const [homeResult, awayResult] = await Promise.all([
            mapMatchTeamName(convertedHome, homeCategory),
            mapMatchTeamName(convertedAway, awayCategory),
          ]);
          return {
            matchId,
            matchData,
            convertedHome,
            convertedAway,
            homeCategory,
            awayCategory,
            homeContainsCategory,
            awayContainsCategory,
            homeResult,
            awayResult,
          };
        }),
      );
      for (const mapped of mappedMatches) {
        if (isCancelled) return;
        const {
          matchId,
          matchData,
          homeCategory,
          awayCategory,
          homeResult,
          awayResult,
        } = mapped;
        let convertedHome = mapped.convertedHome;
        let convertedAway = mapped.convertedAway;
        const homeIncomplete =
          mapped.homeContainsCategory && homeResult.incomplete;
        const awayIncomplete =
          mapped.awayContainsCategory && awayResult.incomplete;
        if (homeIncomplete) {
          mappingIncomplete = true;
          if (
            homeResult.reason === "tracker_not_ready" ||
            homeResult.reason === "error" ||
            homeResult.reason === "tracker_missing"
          ) {
            retryableIncomplete = true;
          }
        }
        if (awayIncomplete) {
          mappingIncomplete = true;
          if (
            awayResult.reason === "tracker_not_ready" ||
            awayResult.reason === "error" ||
            awayResult.reason === "tracker_missing"
          ) {
            retryableIncomplete = true;
          }
        }
        const homeMapped =
          homeResult.mapped &&
          homeResult.mapped !== matchData.homeTeamIdentifier;
        const awayMapped =
          awayResult.mapped &&
          awayResult.mapped !== matchData.awayTeamIdentifier;
        let finalHome = homeResult.mapped;
        let finalAway = awayResult.mapped;
        if (!homeMapped && previousMatchTeamMap[matchId]) {
          const oldHome = previousMatchTeamMap[matchId].homeTeam;
          if (
            oldHome &&
            oldHome !== matchData.homeTeamIdentifier &&
            oldHome !== convertedHome
          ) {
            finalHome = oldHome;
          }
        }
        if (!awayMapped && previousMatchTeamMap[matchId]) {
          const oldAway = previousMatchTeamMap[matchId].awayTeam;
          if (
            oldAway &&
            oldAway !== matchData.awayTeamIdentifier &&
            oldAway !== convertedAway
          ) {
            finalAway = oldAway;
          }
        }
        convertedHome = finalHome;
        convertedAway = finalAway;
        newMatchTeamMap[matchId] = {
          homeTeam: convertedHome,
          awayTeam: convertedAway,
          homeCategory: homeCategory,
          awayCategory: awayCategory,
          rawMatchData: matchData,
        };
        const isHomeMatch =
          convertedHome === currentTeamName &&
          categoryMatches(homeCategory, currentCategoryName);
        const isAwayMatch =
          convertedAway === currentTeamName &&
          categoryMatches(awayCategory, currentCategoryName);
        if (isHomeMatch || isAwayMatch) {
          newMatchIds.add(matchId);
        }
      }
      rawMatches.forEach(({ id: matchId, data: matchData }) => {
        previousMatchStatuses[matchId] = matchData.status || "scheduled";
      });
      matchTeamMap = newMatchTeamMap;
      isFirstLoad = false;
      const newMatchIdsArray = Array.from(newMatchIds);
      const oldMatchIdsArray = Array.from(matchIds);
      const matchIdsChanged =
        newMatchIdsArray.length !== oldMatchIdsArray.length ||
        newMatchIdsArray.some((id) => !oldMatchIdsArray.includes(id));
      matchIds = newMatchIds;
      if (matchIdsChanged) {
        setupEventsListener(newMatchIdsArray);
      }
      if (retryableIncomplete && !isCancelled) {
        if (retryTimeoutId) clearTimeout(retryTimeoutId);
        retryTimeoutId = setTimeout(() => {
          if (isCancelled) return;
          getDocs(matchesQuery)
            .then((snapshot) => {
              processMatches(snapshot, true).catch((err) => {});
            })
            .catch((err) => {});
        }, 5000);
      }
    };
    unsubscribeMatches = onSnapshot(
      matchesQuery,
      (matchesSnapshot) => {
        processMatches(matchesSnapshot).catch((err) => {});
      },
      (error) => {},
    );
    let readyCheckInterval = null;
    let readyCheckAttempts = 0;
    const MAX_READY_ATTEMPTS = 600;
    const handleMatchTrackerReady = () => {
      if (isCancelled) return;
      if (matchTrackerReadyHandled) return;
      matchTrackerReadyHandled = true;
      matchTrackerWasReady = true;
      if (typeof readyCheckInterval !== "undefined" && readyCheckInterval) {
        clearInterval(readyCheckInterval);
        readyCheckInterval = null;
      }
      if (pendingSnapshot) {
        const snap = pendingSnapshot;
        pendingSnapshot = null;
        processMatches(snap, true).catch((err) => {});
      } else {
        getDocs(matchesQuery)
          .then((snapshot) => {
            processMatches(snapshot, true).catch((err) => {});
          })
          .catch((err) => {});
      }
    };
    window.addEventListener("matchTrackerReady", handleMatchTrackerReady);
    matchTrackerReadyListener = handleMatchTrackerReady;
    const checkTrackerReady = () => {
      if (isCancelled) {
        if (readyCheckInterval) {
          clearInterval(readyCheckInterval);
          readyCheckInterval = null;
        }
        return;
      }
      if (matchTrackerReadyHandled) {
        if (readyCheckInterval) {
          clearInterval(readyCheckInterval);
          readyCheckInterval = null;
        }
        return;
      }
      if (
        typeof window.matchTracker?.isDataReady === "function" &&
        window.matchTracker.isDataReady()
      ) {
        matchTrackerReadyHandled = true;
        matchTrackerWasReady = true;
        if (readyCheckInterval) {
          clearInterval(readyCheckInterval);
          readyCheckInterval = null;
        }
        if (pendingSnapshot) {
          const snap = pendingSnapshot;
          pendingSnapshot = null;
          processMatches(snap, true).catch((err) => {});
        } else {
          getDocs(matchesQuery)
            .then((snapshot) => {
              processMatches(snapshot, true).catch((err) => {});
            })
            .catch((err) => {});
        }
        return;
      }
      readyCheckAttempts++;
      if (readyCheckAttempts >= MAX_READY_ATTEMPTS) {
        if (readyCheckInterval) {
          clearInterval(readyCheckInterval);
          readyCheckInterval = null;
        }
      }
    };
    checkTrackerReady();
    if (!matchTrackerReadyHandled) {
      readyCheckInterval = setInterval(checkTrackerReady, 100);
    }
    const checkMappingChanges = async () => {
      if (isCancelled) return;
      if (!matchTrackerWasReady) return;
      let hasUnmappedMatches = false;
      for (const matchId in matchTeamMap) {
        const info = matchTeamMap[matchId];
        if (!info) continue;
        const homeCategory = info.homeCategory || "";
        const awayCategory = info.awayCategory || "";
        if (
          info.homeTeam &&
          teamNameContainsCategory(info.homeTeam, homeCategory)
        ) {
          hasUnmappedMatches = true;
          break;
        }
        if (
          info.awayTeam &&
          teamNameContainsCategory(info.awayTeam, awayCategory)
        ) {
          hasUnmappedMatches = true;
          break;
        }
      }
      if (!hasUnmappedMatches) return;
      try {
        const snapshot = await getDocs(matchesQuery);
        await processMatches(snapshot, true);
      } catch (err) {}
    };
    mappingPollInterval = setInterval(checkMappingChanges, 5000);
    const scheduleGlobalRemap = () => {
      if (isCancelled) return;
      if (!matchTrackerWasReady) return;
      let hasChange = false;
      try {
        const eventsRef = collection(window.db, "matchEvents");
        hasChange = true;
      } catch (e) {
        hasChange = true;
      }
      if (!hasChange) {
        return;
      }
      if (globalEventsDebounceId) {
        clearTimeout(globalEventsDebounceId);
      }
      globalEventsDebounceId = setTimeout(() => {
        if (isCancelled) return;
        if (!matchTrackerWasReady) return;
        getDocs(matchesQuery)
          .then((snapshot) => {
            processMatches(snapshot, true).catch((err) => {});
          })
          .catch((err) => {});
      }, 200);
    };
    const eventsRef = collection(window.db, "matchEvents");
    const eventsQuery = query(eventsRef);
    globalEventsUnsubscribe = onSnapshot(
      eventsQuery,
      (snapshot) => {
        if (isCancelled) return;
        console.error(
          "DIAG global events snapshot, docs:",
          snapshot.size,
        );
        scheduleGlobalRemap();
      },
      (error) => {},
    );
    return () => {
      console.error("DIAG main effect CLEANUP");
      isCancelled = true;
      pendingSnapshot = null;
      if (retryTimeoutId) {
        clearTimeout(retryTimeoutId);
        retryTimeoutId = null;
      }
      if (globalEventsUnsubscribe) {
        try {
          globalEventsUnsubscribe();
        } catch (e) {}
        globalEventsUnsubscribe = null;
      }
      if (globalEventsDebounceId) {
        clearTimeout(globalEventsDebounceId);
        globalEventsDebounceId = null;
      }
      if (mappingPollInterval) {
        clearInterval(mappingPollInterval);
        mappingPollInterval = null;
      }
      if (readyCheckInterval) {
        clearInterval(readyCheckInterval);
        readyCheckInterval = null;
      }
      if (matchTrackerReadyListener) {
        window.removeEventListener(
          "matchTrackerReady",
          matchTrackerReadyListener,
        );
        matchTrackerReadyListener = null;
      }
      if (unsubscribeMatches) {
        try {
          unsubscribeMatches();
        } catch (e) {}
        unsubscribeMatches = null;
      }
      if (eventsUnsubscribe) {
        try {
          eventsUnsubscribe();
        } catch (e) {}
        eventsUnsubscribe = null;
      }
      localEventsCache.clear();
      lastEventsHash = "";
    };
  }, [rosterData, teamName, categoryName]);
  return null;
};
const ROSTERS_CACHE_KEY = "rosters_table_cache_v1";
const saveToLocalStorage = (data) => {
  try {
    localStorage.setItem(ROSTERS_CACHE_KEY, JSON.stringify(data));
  } catch (e) {}
};
const loadFromLocalStorage = () => {
  try {
    const raw = localStorage.getItem(ROSTERS_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
};
const RostersTable = ({ isRostersVisible }) => {
  const [allTeams, setAllTeams] = useState([]);
  const [allMembersData, setAllMembersData] = useState([]);
  const [allStatsData, setAllStatsData] = useState({});
  const [unsubscribes, setUnsubscribes] = useState([]);
  const [isStatsReady, setIsStatsReady] = useState(false);
  const [totalTeamsCount, setTotalTeamsCount] = useState(0);
  const [statsReceivedCount, setStatsReceivedCount] = useState(0);
  const [receivedTeams, setReceivedTeams] = useState(new Set());
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [categoryColors, setCategoryColors] = useState({});
  const [statsUpdateTrigger, setStatsUpdateTrigger] = useState(0);
  const tableContainerRef = useRef(null);
  const [maxTableHeight, setMaxTableHeight] = useState("60vh");
  const [cachedDisplayMembers, setCachedDisplayMembers] = useState(null);
  const [cachedSelectedCategory, setCachedSelectedCategory] = useState(null);
  const [isCacheLoaded, setIsCacheLoaded] = useState(false);
  const [resultEntryMode, setResultEntryMode] = useState("manual");
  const [matchProgressByCategory, setMatchProgressByCategory] = useState({});
  useEffect(() => {
    const cached = loadFromLocalStorage();
    if (cached && cached.displayMembers && cached.displayMembers.length > 0) {
      setCachedDisplayMembers(cached.displayMembers);
      setCachedSelectedCategory(cached.selectedCategory || null);
    }
    setIsCacheLoaded(true);
  }, []);
  const getUniqueCategoriesWithIds = useCallback(() => {
    const categoriesMap = new Map();
    allTeams.forEach((team) => {
      if (team.category) {
        if (!categoriesMap.has(team.category)) {
          let categoryId = null;
          if (window.categoriesData) {
            for (const [id, name] of Object.entries(window.categoriesData)) {
              if (name === team.category) {
                categoryId = id;
                break;
              }
            }
          }
          categoriesMap.set(team.category, {
            name: team.category,
            id: categoryId,
          });
        }
      }
    });
    return Array.from(categoriesMap.values()).sort((a, b) =>
      slovakCollator.compare(a.name, b.name),
    );
  }, [allTeams]);
  useEffect(() => {
    if (!window.db) return;
    const loadCategoryColors = async () => {
      try {
        const settingsRef = doc(window.db, "settings", "categories");
        const settingsSnap = await getDoc(settingsRef);
        if (settingsSnap.exists()) {
          const data = settingsSnap.data();
          const colors = {};
          Object.entries(data).forEach(([catId, catData]) => {
            if (catData.drawColor) colors[catId] = catData.drawColor;
            if (catData.name) {
              if (!window.categoriesData) window.categoriesData = {};
              window.categoriesData[catId] = catData.name;
            }
          });
          setCategoryColors(colors);
          window.categoryDrawColors = colors;
        }
      } catch (err) {}
    };
    loadCategoryColors();
  }, []);
  useEffect(() => {
    if (!window.db) return;
    const settingsRef = doc(window.db, "settings", "table");
    const unsubscribe = onSnapshot(
      settingsRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          setResultEntryMode(data.resultEntryMode || "manual");
        }
      },
      (error) => {},
    );
    return () => {
      unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (!window.db || !isRostersVisible) {
      setMatchProgressByCategory({});
      return;
    }
    const categories = getUniqueCategoriesWithIds();
    if (categories.length === 0) {
      setMatchProgressByCategory({});
      return;
    }
    setMatchProgressByCategory({});
    const categoryVariants = new Map();
    categories.forEach((category) => {
      const variants = new Set([category.name]);
      if (category.id) variants.add(category.id);
      Object.entries(window.categoriesData || {}).forEach(([id, name]) => {
        if (
          id === category.name ||
          name === category.name ||
          id === category.id
        ) {
          variants.add(id);
          variants.add(name);
        }
      });
      categoryVariants.set(category.name, variants);
    });
    const matchesRef = collection(window.db, "matches");
    const unsubscribe = onSnapshot(
      query(matchesRef),
      (snapshot) => {
        const progress = {};
        categories.forEach((category) => {
          progress[category.name] = { played: 0, total: 0, goals: 0 };
        });
        snapshot.forEach((matchDoc) => {
          const match = matchDoc.data();
          const matchCategories = [
            match.homeCategory,
            match.awayCategory,
            match.categoryName,
            match.categoryId,
          ].filter(Boolean);
          categories.forEach((category) => {
            const variants = categoryVariants.get(category.name);
            const belongsToCategory = matchCategories.some((matchCategory) =>
              variants.has(matchCategory),
            );
            if (!belongsToCategory) return;
            progress[category.name].total += 1;
            if (match.status === "completed") {
              progress[category.name].played += 1;
            }
            const homeScore = Number(match.homeScore);
            const awayScore = Number(match.awayScore);
            const hasScore =
              match.homeScore !== "" &&
              match.homeScore !== null &&
              match.homeScore !== undefined &&
              match.awayScore !== "" &&
              match.awayScore !== null &&
              match.awayScore !== undefined &&
              Number.isFinite(homeScore) &&
              Number.isFinite(awayScore);
            if (hasScore) {
              progress[category.name].goals += homeScore + awayScore;
            }
          });
        });
        setMatchProgressByCategory(progress);
      },
      (error) => {},
    );
    return () => {
      unsubscribe();
    };
  }, [getUniqueCategoriesWithIds, categoryColors, isRostersVisible]);
  const updateTableHeight = useCallback(() => {
    if (tableContainerRef.current) {
      const rect = tableContainerRef.current.getBoundingClientRect();
      const topOffset = rect.top || 0;
      const calculatedMaxHeight = window.innerHeight - topOffset - 80;
      setMaxTableHeight(`${Math.max(calculatedMaxHeight, 200)}px`);
    }
  }, []);
  const getLighterColor = (color) => {
    if (!color) return "#E5E7EB";
    const hex = color.replace("#", "");
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    const lighterR = Math.min(255, Math.floor(r + (255 - r) * 0.85));
    const lighterG = Math.min(255, Math.floor(g + (255 - g) * 0.85));
    const lighterB = Math.min(255, Math.floor(b + (255 - b) * 0.85));
    return `#${lighterR.toString(16).padStart(2, "0")}${lighterG.toString(16).padStart(2, "0")}${lighterB.toString(16).padStart(2, "0")}`;
  };
  const getContrastColor = (hexColor) => {
    if (!hexColor) return "#1F2937";
    const hex = hexColor.replace("#", "");
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.5 ? "#1F2937" : "#FFFFFF";
  };
  useEffect(() => {
    const handleResize = () => requestAnimationFrame(updateTableHeight);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [updateTableHeight]);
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
                      userTeamsList.push({
                        uid: doc.id,
                        category: categoryName,
                        id: team.id,
                        teamName: team.teamName,
                        groupName: team.groupName || null,
                        order: team.order ?? null,
                        isSuperstructureTeam: false,
                      });
                    }
                  });
                }
              },
            );
          }
        });
        setAllTeams((prev) =>
          JSON.stringify(prev) === JSON.stringify(userTeamsList)
            ? prev
            : userTeamsList,
        );
      },
    );
    return () => {
      if (unsubscribeUsers) unsubscribeUsers();
    };
  }, []);
  const getUniqueTeams = useCallback(() => {
    const teamsMap = new Map();
    allTeams.forEach((team) => {
      if (selectedCategory && team.category !== selectedCategory) return;
      const key = `${team.teamName}_${team.category}`;
      if (!teamsMap.has(key)) {
        teamsMap.set(key, {
          teamName: team.teamName,
          category: team.category,
        });
      }
    });
    return Array.from(teamsMap.values());
  }, [allTeams, selectedCategory]);
  const resetAllData = useCallback(() => {
    unsubscribes.forEach((unsub) => {
      try {
        unsub();
      } catch (e) {}
    });
    setUnsubscribes([]);
    setAllMembersData([]);
    setAllStatsData({});
    setTotalTeamsCount(0);
    setStatsReceivedCount(0);
    setIsStatsReady(false);
    setReceivedTeams(new Set());
    setStatsUpdateTrigger(0);
  }, [unsubscribes]);
  useEffect(() => {
    unsubscribes.forEach((unsub) => {
      try {
        unsub();
      } catch (e) {}
    });
    setUnsubscribes([]);
    setAllMembersData([]);
    setAllStatsData({});
    setTotalTeamsCount(0);
    setStatsReceivedCount(0);
    setIsStatsReady(false);
    setReceivedTeams(new Set());
    setStatsUpdateTrigger(0);
    if (
      resultEntryMode === "manual" ||
      !window.db ||
      !selectedCategory ||
      allTeams.length === 0
    ) {
      return;
    }
    const uniqueTeams = getUniqueTeams();
    const sortedTeams = uniqueTeams.sort((a, b) =>
      slovakCollator.compare(a.teamName, b.teamName),
    );
    if (sortedTeams.length === 0) {
      return;
    }
    setTotalTeamsCount(sortedTeams.length);
    const membersMap = new Map();
    const loadedTeamsSet = new Set();
    let loadedCount = 0;
    const totalTeams = sortedTeams.length;
    const newUnsubscribes = [];
    sortedTeams.forEach((teamGroup) => {
      const teamName = teamGroup.teamName;
      const categoryName = teamGroup.category;
      const teamKey = `${teamName}_${categoryName}`;
      const handleMembersUpdate = (members) => {
        members.forEach((m) => {
          const uniqueKey = `${teamName}_${categoryName}_${m.type}_${m.firstName || ""}_${m.lastName || ""}_${m.jerseyNumber || m.originalIndex}`;
          if (!membersMap.has(uniqueKey)) {
            membersMap.set(uniqueKey, {
              ...m,
              teamNameDisplay: teamName,
              categoryNameDisplay: categoryName,
              uniqueTeamKey: teamKey,
            });
          }
        });
        if (!loadedTeamsSet.has(teamKey)) {
          loadedTeamsSet.add(teamKey);
          loadedCount++;
        }
        if (loadedCount === totalTeams) {
          const newMembers = Array.from(membersMap.values());
          setAllMembersData((prev) =>
            JSON.stringify(prev) === JSON.stringify(newMembers)
              ? prev
              : newMembers,
          );
        }
      };
      try {
        const unsub = loadTeamMembers(
          teamName,
          categoryName,
          handleMembersUpdate,
        );
        newUnsubscribes.push(unsub);
      } catch (error) {
        if (!loadedTeamsSet.has(teamKey)) {
          loadedTeamsSet.add(teamKey);
          loadedCount++;
        }
        if (loadedCount === totalTeams) {
          const newMembers = Array.from(membersMap.values());
          setAllMembersData((prev) =>
            JSON.stringify(prev) === JSON.stringify(newMembers)
              ? prev
              : newMembers,
          );
        }
      }
    });
    setUnsubscribes(newUnsubscribes);
    return () => {
      newUnsubscribes.forEach((unsub) => {
        try {
          unsub();
        } catch (e) {}
      });
    };
  }, [allTeams, selectedCategory, resultEntryMode]);
  const handleStatsUpdate = (teamName, stats, categoryName) => {
    const uniqueKey = `${teamName}_${categoryName}`;
    setAllStatsData((prev) => ({
      ...prev,
      [uniqueKey]: stats,
    }));
    setStatsUpdateTrigger((prev) => prev + 1);
    setReceivedTeams((prev) => {
      const newSet = new Set(prev);
      const teamKey = `${teamName}_${categoryName}`;
      if (!newSet.has(teamKey)) {
        newSet.add(teamKey);
        setStatsReceivedCount((prevCount) => {
          const newCount = prevCount + 1;
          if (newCount >= totalTeamsCount && totalTeamsCount > 0) {
            setIsStatsReady(true);
          }
          return newCount;
        });
      }
      return newSet;
    });
  };
  const renderStatsCollectors = () => {
    if (
      !isRostersVisible ||
      resultEntryMode === "manual" ||
      !selectedCategory ||
      allTeams.length === 0
    )
      return null;
    const uniqueTeams = getUniqueTeams();
    const sortedTeams = uniqueTeams.sort((a, b) =>
      slovakCollator.compare(a.teamName, b.teamName),
    );
    return sortedTeams.map((teamGroup) =>
      React.createElement(TeamStatsCollector, {
        key: `${teamGroup.category}_${teamGroup.teamName}`,
        teamName: teamGroup.teamName,
        categoryName: teamGroup.category,
        onStatsUpdate: (teamName, stats) =>
          handleStatsUpdate(teamName, stats, teamGroup.category),
      }),
    );
  };
  const displayMembers = useMemo(() => {
    if (!selectedCategory) {
      return [];
    }
    if (allMembersData.length > 0) {
      const filteredMembers = allMembersData.filter(
        (member) => member.categoryNameDisplay === selectedCategory,
      );
      const membersWithStats = filteredMembers.map((member) => {
        const key = `${member.teamNameDisplay}_${member.categoryNameDisplay}`;
        const teamStats = allStatsData[key] || {};
        const memberKey = `${member.type}_${member.originalIndex}`;
        const stats = teamStats[memberKey] || {
          goals: 0,
        };
        return {
          ...member,
          goals: Number(stats.goals || 0),
        };
      });
      const goalsScorers = membersWithStats.filter((m) => m.goals > 0);
      const nonScorers = membersWithStats.filter((m) => m.goals === 0);
      goalsScorers.sort((a, b) => {
        if (b.goals !== a.goals) return b.goals - a.goals;
        const teamCompare = slovakCollator.compare(
          a.teamNameDisplay,
          b.teamNameDisplay,
        );
        if (teamCompare !== 0) return teamCompare;
        return slovakCollator.compare(
          `${a.firstName} ${a.lastName}`,
          `${b.firstName} ${b.lastName}`,
        );
      });
      nonScorers.sort((a, b) => {
        const teamCompare = slovakCollator.compare(
          a.teamNameDisplay,
          b.teamNameDisplay,
        );
        if (teamCompare !== 0) return teamCompare;
        const nameCompare = slovakCollator.compare(
          `${a.firstName} ${a.lastName}`,
          `${b.firstName} ${b.lastName}`,
        );
        if (nameCompare !== 0) return nameCompare;
        const aNum = parseInt(a.jerseyNumber) || 999;
        const bNum = parseInt(b.jerseyNumber) || 999;
        return aNum - bNum;
      });
      const result = [...goalsScorers, ...nonScorers];
      if (result.length > 0 && isStatsReady) {
        saveToLocalStorage({
          displayMembers: result,
          selectedCategory: selectedCategory,
          savedAt: Date.now(),
        });
      }
      return result;
    }
    if (cachedDisplayMembers && cachedDisplayMembers.length > 0) {
      const filtered = cachedDisplayMembers.filter(
        (m) => m.categoryNameDisplay === selectedCategory,
      );
      if (filtered.length > 0) {
        return filtered;
      }
    }
    return [];
  }, [
    allMembersData,
    allStatsData,
    isStatsReady,
    statsUpdateTrigger,
    selectedCategory,
    cachedDisplayMembers,
  ]);
  const categoryEventTotals = useMemo(() => {
    const totals = {
      goals: 0,
      convertedPenalties: 0,
      missedPenalties: 0,
      yellowCards: 0,
      redCards: 0,
      blueCards: 0,
      exclusions: 0,
    };
    if (!selectedCategory || allMembersData.length === 0) return totals;
    allMembersData
      .filter((member) => member.categoryNameDisplay === selectedCategory)
      .forEach((member) => {
        const key = `${member.teamNameDisplay}_${member.categoryNameDisplay}`;
        const teamStats = allStatsData[key] || {};
        const memberKey = `${member.type}_${member.originalIndex}`;
        const stats = teamStats[memberKey] || {};
        totals.goals += Number(stats.goals || 0);
        totals.convertedPenalties += Number(stats.convertedPenalties || 0);
        totals.missedPenalties += Number(stats.missedPenalties || 0);
        totals.yellowCards += Number(stats.yellowCards || 0);
        totals.redCards += Number(stats.redCards || 0);
        totals.blueCards += Number(stats.blueCards || 0);
        totals.exclusions += Number(stats.exclusions || 0);
      });
    return totals;
  }, [allMembersData, allStatsData, selectedCategory]);
  useEffect(() => {
    const timer = setTimeout(updateTableHeight, 100);
    return () => clearTimeout(timer);
  }, [allMembersData, isStatsReady, displayMembers, updateTableHeight]);
  const handleCategoryFilter = (category) => {
    const newCategory = selectedCategory === category ? null : category;
    resetAllData();
    setSelectedCategory(newCategory);
  };
  const renderMatchProgressCircle = (category, showCategoryName = false) => {
    const { played = 0, total = 0 } =
      matchProgressByCategory[category.name] || {};
    const percentage = total > 0 ? Math.round((played / total) * 100) : 0;
    const color = categoryColors[category.id] || "#6B7280";
    const radius = 52;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference * (1 - percentage / 100);
    return React.createElement(
      "div",
      {
        key: category.name,
        className: "flex flex-col items-center w-32",
        title: category.name,
      },
      showCategoryName
        ? React.createElement(
            "p",
            {
              className: "mb-2 text-sm font-medium text-gray-700 text-center",
            },
            category.name,
          )
        : null,
      React.createElement(
        "div",
        {
          className: "relative w-32 h-32",
        },
        React.createElement(
          "svg",
          {
            className: "w-full h-full",
            style: { transform: "rotate(-90deg)" },
            viewBox: "0 0 120 120",
            role: "img",
            "aria-label": `${category.name}: ${played} z ${total} odohratých zápasov, ${percentage} %`,
          },
          React.createElement("circle", {
            cx: "60",
            cy: "60",
            r: radius,
            fill: "none",
            stroke: "#E5E7EB",
            strokeWidth: 10,
          }),
          React.createElement("circle", {
            cx: "60",
            cy: "60",
            r: radius,
            fill: "none",
            stroke: color,
            strokeWidth: 10,
            strokeLinecap: "round",
            strokeDasharray: circumference,
            strokeDashoffset: dashOffset,
            style: { transition: "stroke-dashoffset 500ms ease" },
          }),
        ),
        React.createElement(
          "div",
          {
            className:
              "absolute inset-0 flex flex-col items-center justify-center",
          },
          React.createElement(
            "span",
            {
              className: "text-2xl font-bold text-gray-800",
            },
            `${percentage}%`,
          ),
          React.createElement(
            "span",
            {
              className: "text-xs text-gray-500",
            },
            "odohraté",
          ),
        ),
      ),
      React.createElement(
        "p",
        {
          className: "mt-2 text-sm font-semibold text-gray-700",
        },
        `${played} / ${total} zápasov`,
      ),
    );
  };
  const renderMatchProgress = () => {
    if (!isRostersVisible) return null;
    const categories = getUniqueCategoriesWithIds();
    if (categories.length === 0) return null;
    if (resultEntryMode === "manual") {
      return React.createElement(
        "div",
        {
          className: "flex flex-col items-center gap-4 py-4 mb-4",
        },
        categories.map((category) => {
          const { goals = 0 } = matchProgressByCategory[category.name] || {};
          return React.createElement(
            "div",
            {
              key: category.name,
              className:
                "flex items-center justify-center gap-4 w-full max-w-md",
            },
            renderMatchProgressCircle(category, true),
            React.createElement(
              "div",
              {
                className: "flex flex-col items-center min-w-16",
              },
              React.createElement(
                "span",
                {
                  className: "text-2xl font-bold text-gray-800",
                },
                String(goals),
              ),
              React.createElement(
                "span",
                {
                  className: "text-xs text-gray-500",
                },
                "gólov",
              ),
            ),
          );
        }),
      );
    }
    if (!selectedCategory) return null;
    const selected = categories.find(
      (category) => category.name === selectedCategory,
    );
    if (!selected) return null;
    const totals = categoryEventTotals;
    const totalPenalties =
      totals.convertedPenalties + totals.missedPenalties;
    const renderStatIcon = (iconClass, value) =>
      React.createElement(
        "div",
        { className: "flex flex-col items-center" },
        React.createElement("i", { className: iconClass }),
        React.createElement(
          "span",
          { className: "text-xs mt-0.5 font-semibold text-gray-700" },
          String(value),
        ),
      );
    return React.createElement(
      "div",
      {
        className: "flex flex-wrap items-center justify-center gap-4 py-4 mb-4",
      },
      renderMatchProgressCircle(selected),
      React.createElement(
        "div",
        { className: "flex flex-row items-center gap-3" },
        renderStatIcon(
          "fa-solid fa-futbol text-green-600 text-sm",
          totals.goals,
        ),
        renderStatIcon(
          "fa-solid fa-futbol text-teal-500 text-sm",
          `${totals.convertedPenalties}/${totalPenalties}`,
        ),
        renderStatIcon(
          "fa-solid fa-square text-yellow-500 text-sm",
          totals.yellowCards,
        ),
        renderStatIcon(
          "fa-solid fa-square text-red-600 text-sm",
          totals.redCards,
        ),
        renderStatIcon(
          "fa-solid fa-square text-blue-500 text-sm",
          totals.blueCards,
        ),
        renderStatIcon(
          "fa-solid fa-clock text-orange-500 text-sm",
          totals.exclusions,
        ),
      ),
    );
  };
  const renderTable = () => {
    if (!isRostersVisible) {
      return React.createElement(
        "div",
        {
          className: "text-center py-12 text-gray-500",
        },
        "Súpisky tímov nie sú momentálne dostupné.",
      );
    }
    if (resultEntryMode === "manual") {
      return null;
    }
    if (!selectedCategory) {
      return React.createElement(
        "div",
        {
          className: "text-center py-12 text-gray-500",
        },
        "Vyberte kategóriu pre zobrazenie štatistík.",
      );
    }
    if (allMembersData.length === 0) {
      const progressText = `Načítavanie...`;
      return React.createElement(
        "div",
        {
          className: "text-center py-8",
        },
        React.createElement("div", {
          className:
            "animate-spin rounded-full h-32 w-32 border-b-4 border-blue-500 mx-auto",
        }),
        React.createElement(
          "p",
          {
            className: "text-sm text-gray-500 mt-2",
          },
          progressText,
        ),
      );
    }
    if (displayMembers.length === 0) {
      return React.createElement(
        "div",
        {
          className: "text-center py-8 text-gray-500",
        },
        `Žiadni členovia v kategórii: ${selectedCategory}`,
      );
    }
    const goalRankMap = new Map();
    let currentRank = 1;
    displayMembers.forEach((member) => {
      const key = `${member.teamNameDisplay}_${member.categoryNameDisplay}_${member.type}_${member.originalIndex}`;
      if (member.goals > 0) {
        goalRankMap.set(key, currentRank);
        currentRank++;
      }
    });
    return React.createElement(
      "div",
      {
        className:
          "w-full overflow-x-auto overflow-y-auto relative shadow-lg rounded-lg",
        ref: tableContainerRef,
        style: {
          maxHeight: maxTableHeight,
        },
      },
      React.createElement(
        "table",
        {
          className: "w-full border-collapse bg-white text-sm",
          style: {
            minWidth: "900px",
          },
        },
        React.createElement(
          "thead",
          {
            className: "bg-gray-100 sticky top-0 z-20",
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
              "#",
            ),
            React.createElement(
              "th",
              {
                className:
                  "px-2 py-2 text-left text-xs font-medium text-gray-500",
                style: {
                  width: "40px",
                },
              },
              "č. dresu",
            ),
            React.createElement(
              "th",
              {
                className:
                  "px-2 py-2 text-left text-xs font-medium text-gray-500",
              },
              "Meno a priezvisko",
            ),
            React.createElement(
              "th",
              {
                className:
                  "px-2 py-2 text-left text-xs font-medium text-gray-500",
              },
              "Tím",
            ),
            React.createElement(
              "th",
              {
                className:
                  "px-2 py-2 text-left text-xs font-medium text-gray-500",
              },
              "Kategória",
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
          ),
        ),
        React.createElement(
          "tbody",
          {
            className: "divide-y divide-gray-100",
          },
          displayMembers.map((member, idx) => {
            const fullName =
              `${member.firstName || ""} ${member.lastName || ""}`.trim() ||
              "Neznámy";
            const teamStatsKey = `${member.teamNameDisplay}_${member.categoryNameDisplay}`;
            const teamStats = allStatsData[teamStatsKey] || {};
            const memberKey = `${member.type}_${member.originalIndex}`;
            const stats = teamStats[memberKey] || {
              goals: 0,
              convertedPenalties: 0,
              missedPenalties: 0,
              yellowCards: 0,
              redCards: 0,
              blueCards: 0,
              exclusions: 0,
            };
            const totalPenalties =
              (stats.convertedPenalties || 0) + (stats.missedPenalties || 0);
            const penaltiesDisplay =
              totalPenalties > 0
                ? `${stats.convertedPenalties || 0}/${totalPenalties}`
                : "";
            const rowClass =
              idx % 2 === 0
                ? "bg-white hover:bg-blue-50"
                : "bg-gray-50 hover:bg-blue-50";
            const uniqueMemberKey = `${member.teamNameDisplay}_${member.categoryNameDisplay}_${member.type}_${member.originalIndex}`;
            const rank = goalRankMap.get(uniqueMemberKey) || "";
            return React.createElement(
              "tr",
              {
                key: uniqueMemberKey,
                className: `${rowClass} transition-colors duration-150`,
              },
              React.createElement(
                "td",
                {
                  className: "px-2 py-2 text-center text-xs text-gray-400",
                },
                rank,
              ),
              React.createElement(
                "td",
                {
                  className:
                    "px-2 py-2 font-mono font-medium text-gray-700 text-center text-xs",
                },
                member.jerseyNumber || "",
              ),
              React.createElement(
                "td",
                {
                  className: "px-2 py-2 text-gray-800 text-sm",
                },
                fullName,
              ),
              React.createElement(
                "td",
                {
                  className: "px-2 py-2 text-gray-600 text-xs",
                },
                member.teamNameDisplay,
              ),
              React.createElement(
                "td",
                {
                  className: "px-2 py-2 text-gray-600 text-xs",
                },
                member.categoryNameDisplay,
              ),
              React.createElement(
                "td",
                {
                  className:
                    "px-2 py-2 text-center font-bold text-green-600 text-sm",
                },
                Number(stats.goals || 0) > 0 ? stats.goals : "",
              ),
              React.createElement(
                "td",
                {
                  className:
                    "px-2 py-2 text-center font-medium text-teal-600 text-sm",
                },
                penaltiesDisplay,
              ),
              React.createElement(
                "td",
                {
                  className:
                    "px-2 py-2 text-center font-bold text-yellow-600 text-sm",
                },
                (stats.yellowCards || 0) > 0 ? stats.yellowCards : "",
              ),
              React.createElement(
                "td",
                {
                  className:
                    "px-2 py-2 text-center font-bold text-red-600 text-sm",
                },
                (stats.redCards || 0) > 0 ? stats.redCards : "",
              ),
              React.createElement(
                "td",
                {
                  className:
                    "px-2 py-2 text-center font-bold text-blue-600 text-sm",
                },
                (stats.blueCards || 0) > 0 ? stats.blueCards : "",
              ),
              React.createElement(
                "td",
                {
                  className:
                    "px-2 py-2 text-center font-bold text-orange-600 text-sm",
                },
                (stats.exclusions || 0) > 0 ? stats.exclusions : "",
              ),
            );
          }),
        ),
        React.createElement(
          "tfoot",
          {
            className: "bg-gray-200 font-semibold",
          },
          React.createElement(
            "tr",
            null,
            React.createElement(
              "td",
              {
                colSpan: "11",
                className: "px-2 py-2 text-center text-xs text-gray-600",
              },
              `Počet členov v kategórii ${selectedCategory}: ${displayMembers.length}`,
            ),
          ),
        ),
      ),
    );
  };
  const renderCategoryFilters = () => {
    if (!isRostersVisible || resultEntryMode === "manual") return null;
    const categories = getUniqueCategoriesWithIds();
    if (categories.length === 0) return null;
    return React.createElement(
      "div",
      {
        className: "mb-4 flex flex-wrap gap-2 items-center",
      },
      React.createElement(
        "span",
        {
          className: "text-sm font-medium text-gray-700 mr-2",
        },
        "Filtrovať podľa kategórie:",
      ),
      categories.map((category) => {
        const isActive = selectedCategory === category.name;
        const color = categoryColors[category.id] || "#6B7280";
        const lighterColor = getLighterColor(color);
        return React.createElement(
          "button",
          {
            key: category.name,
            onClick: () => handleCategoryFilter(category.name),
            className: `px-3 py-1.5 text-sm rounded-full transition-all duration-200 ${isActive ? "text-white shadow-md scale-105" : "text-gray-700 hover:opacity-80"}`,
            style: {
              backgroundColor: isActive ? color : lighterColor,
              color: isActive
                ? "#FFFFFF"
                : getContrastColor(lighterColor) || "#1F2937",
            },
          },
          category.name,
        );
      }),
    );
  };
  return React.createElement(
    React.Fragment,
    null,
    renderStatsCollectors(),
    renderCategoryFilters(),
    renderMatchProgress(),
    renderTable(),
  );
};
const TeamsOverviewApp = (props) => {
  const [uiNotification, setUiNotification] = useState(null);
  const [isRostersVisible, setIsRostersVisible] = useState(
    window.pagesVisibility &&
      window.pagesVisibility["rosters"] &&
      window.pagesVisibility["rosters"].visible === true,
  );
  useEffect(() => {
    if (!window.db) return;
    const updateRostersVisibility = () => {
      const visible =
        window.pagesVisibility &&
        window.pagesVisibility["rosters"] &&
        window.pagesVisibility["rosters"].visible === true;
      setIsRostersVisible(visible);
    };
    updateRostersVisibility();
    const pagesRef = collection(window.db, "pages");
    const unsubscribe = onSnapshot(
      pagesRef,
      (snapshot) => {
        let rostersVisible = false;
        snapshot.forEach((doc) => {
          if (doc.id === "rosters") {
            const data = doc.data();
            rostersVisible = data.visible === true;
          }
        });
        if (!window.pagesVisibility) window.pagesVisibility = {};
        window.pagesVisibility["rosters"] = {
          visible: rostersVisible,
        };
        setIsRostersVisible(rostersVisible);
      },
      (error) => {},
    );
    return () => {
      if (unsubscribe) unsubscribe();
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
  return React.createElement(
    "div",
    {
      className: "flex flex-col w-full p-4 relative text-[87.5%]",
    },
    React.createElement(NotificationPortal, null),
    React.createElement(
      "div",
      {
        className: "mb-6",
      },
      React.createElement(
        "h1",
        {
          className: "text-3xl font-bold text-gray-800 text-center",
        },
        "Štatistiky",
      ),
    ),
    React.createElement(
      "div",
      {
        className: "bg-white rounded-xl shadow-xl p-4",
      },
      React.createElement(RostersTable, {
        isRostersVisible: isRostersVisible,
      }),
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
      React.createElement(TeamsOverviewApp, {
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
    React.createElement(TeamsOverviewApp, {
      userProfileData: window.globalUserProfileData || null,
    }),
  );
}
