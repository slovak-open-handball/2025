// teams.js
import React from "https://esm.sh/react@18.2.0";
import ReactDOM from "https://esm.sh/react-dom@18.2.0";
import { doc, getDoc, onSnapshot, updateDoc, collection, query, getDocs, setDoc, addDoc, serverTimestamp, where } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
const { useState, useEffect, useRef } = React;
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
    success: 'bg-green-600',
    error: 'bg-red-600',
    info: 'bg-blue-600',
    default: 'bg-gray-700'
  }[notification.type || 'default'];
  return ReactDOM.createPortal(
    React.createElement(
      'div',
      {
        key: notification.id,
        className: `fixed top-4 left-1/2 -translate-x-1/2 px-6 py-3 rounded-lg shadow-2xl text-white text-center z-[9999] transition-all duration-400 ease-in-out opacity-100 scale-100 translate-y-0 ${typeClasses}`
      },
      notification.message
    ),
    document.body
  );
};

export const subscribe = (cb) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

const slovakCollator = new Intl.Collator('sk', { 
    sensitivity: 'base',
    ignorePunctuation: true,
    numeric: false
});

const removeSuffix = (teamName) => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÁÄČĎÉÍĽĹŇÓÔŘŠŤÚÝŽ';
    const lettersLower = letters.toLowerCase();
    const allLetters = letters + lettersLower;
    
    if (teamName.length >= 2) {
        const lastChar = teamName[teamName.length - 1];
        const secondLastChar = teamName[teamName.length - 2];
        
        if (secondLastChar === ' ' && allLetters.includes(lastChar)) {
            return teamName.slice(0, -2).trim();
        }
    }
    
    return teamName;
};

// ============================================================
// POMOCNÉ FUNKCIE PRE KONTROLU 100% DOKONČENIA SKUPINY
// (rovnaká logika ako v matchTracker.isGroupFullyCompleted)
// ============================================================

// Získa posledné písmeno z názvu tímu (napr. "A-tím A" -> "A", "U12 D 3B" -> "B")
const getLastLetterFromTeamName = (teamName) => {
    if (!teamName) return null;
    const trimmed = String(teamName).trim();
    if (trimmed.length === 0) return null;
    const lastChar = trimmed[trimmed.length - 1];
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÁÄČĎÉÍĽĹŇÓÔŘŠŤÚÝŽabcdefghijklmnopqrstuvwxyzáäčďéíĺľňóôřšťúýž';
    return letters.includes(lastChar) ? lastChar.toUpperCase() : null;
};

// Nájde skupinu v groupsData, ktorej posledné písmeno názvu je zhodné s posledným znakom názvu tímu.
// groupsData formát: { [categoryId]: [ { name, type, ... }, ... ] }
const findGroupsByLastLetter = (teamName, categoryId, groupsData) => {
    const lastLetter = getLastLetterFromTeamName(teamName);
    if (!lastLetter) return [];
    if (!groupsData || !categoryId) return [];
    const categoryGroups = groupsData[categoryId] || [];
    return categoryGroups.filter(g => {
        if (!g || !g.name) return false;
        return g.name.trim().slice(-1).toUpperCase() === lastLetter;
    });
};

const isGroupFullyCompleted = (groupName, categoryName, allMatchesList) => {
    if (!groupName || !categoryName || !Array.isArray(allMatchesList) || allMatchesList.length === 0) {
        return true;
    }

    const groupLastLetter = String(groupName).trim().slice(-1).toUpperCase();
    if (!groupLastLetter) return true;

    const cleanCat = String(categoryName).replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
    const cleanCatLower = cleanCat.toLowerCase();

    const groupMatches = allMatchesList.filter(m => {
        if (!m || m.isPlacementMatch) return false;

        const mCat = String(m.categoryName || m.category || '').replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
        if (mCat !== cleanCatLower) return false;

        const mGroup = String(m.groupName || '').trim();
        if (!mGroup) return false;

        const mGroupLastLetter = mGroup.slice(-1).toUpperCase();
        return mGroupLastLetter === groupLastLetter;
    });

    if (groupMatches.length === 0) return true;

    const completedCount = groupMatches.filter(m => m.status === 'completed').length;
    return completedCount === groupMatches.length;
};

const getUnfinishedPriorityGroupsForDayMeal = async (
    dayKey,
    mealType,
    cateringAssignments,
    categoriesData,
    groupsData,
    allMatchesList,
    userTeams
) => {
    const result = [];
    if (!Array.isArray(cateringAssignments) || cateringAssignments.length === 0) return result;
    if (!categoriesData || !groupsData) return result;

    const ssForDayMeal = cateringAssignments.filter(a =>
        a &&
        a.isSuperstructure === true &&
        a.dayKey === dayKey &&
        a.mealType === mealType
    );
    if (ssForDayMeal.length === 0) return result;

    const seen = new Set();

    for (const ss of ssForDayMeal) {
        const ssCategory = String(ss.category || ss.categoryName || '').replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
        const rawPriorityTeamName = String(ss.teamName || '').trim();
        if (!rawPriorityTeamName) continue;

        // 🔥 1) Skús synchrónne mapovanie cez window.teamNames
        let priorityTeamName = rawPriorityTeamName;
        if (window.teamNames && typeof window.teamNames === 'object') {
            const candidate = window.teamNames[rawPriorityTeamName];
            if (candidate && String(candidate).trim() !== '') {
                priorityTeamName = String(candidate).trim();
            }
        }

        // 🔥 2) Ak synchrónne mapovanie zlyhalo, skús async cez matchTracker
        if (
            priorityTeamName === rawPriorityTeamName &&
            window.matchTracker &&
            typeof window.matchTracker.getTeamNameByDisplayId === 'function'
        ) {
            try {
                const mapped = await window.matchTracker.getTeamNameByDisplayId(rawPriorityTeamName);
                if (
                    mapped &&
                    mapped !== null &&
                    mapped !== undefined &&
                    String(mapped).trim() !== '' &&
                    String(mapped).trim() !== 'null' &&
                    String(mapped).trim() !== 'undefined' &&
                    String(mapped).trim() !== rawPriorityTeamName
                ) {
                    priorityTeamName = String(mapped).trim();
                }
            } catch (e) {
                // ignoruj chybu, použije sa pôvodný názov
            }
        }

        const priorityCategoryId = Object.keys(categoriesData).find(
            id => categoriesData[id] === ssCategory
        );
        if (!priorityCategoryId) continue;

        let priorityGroupNames = [];
        // 🔥 PREDNOSTNE použi ss.groupName (skupina, v ktorej tím REÁLNE hrá)
        if (ss.groupName && String(ss.groupName).trim() !== '') {
            priorityGroupNames = [String(ss.groupName).trim()];
        } else {
            // Fallback: použi posledné písmeno názvu tímu
            const groups = findGroupsByLastLetter(rawPriorityTeamName, priorityCategoryId, groupsData);
            priorityGroupNames = (groups || []).map(g => String(g.name || '').trim());
        }
        priorityGroupNames = priorityGroupNames.filter(Boolean);
        if (priorityGroupNames.length === 0) continue;

        for (const groupNameToCheck of priorityGroupNames) {
            const isCompleted = isGroupFullyCompleted(groupNameToCheck, ssCategory, allMatchesList);

            if (!isCompleted) {
                if (ss.isPriority !== true) {
                    continue;
                }
            
                const key = `${ssCategory}||${groupNameToCheck}`;
                if (!seen.has(key)) {
                    seen.add(key);
                    result.push({ categoryName: ssCategory, groupName: groupNameToCheck });
                }
            }
        }
    }

    return result;
};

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
    
    const usersRef = collection(window.db, 'users');
    
    const unsubscribe = onSnapshot(usersRef, (usersSnapshot) => {
        const members = [];
        let foundAnyTeam = false;
        let userCount = 0;        
        
        for (const userDoc of usersSnapshot.docs) {
            const userId = userDoc.id;
            const userData = userDoc.data();
            const teams = userData.teams || {};
            userCount++;            
            
            for (const [categoryKey, teamsArray] of Object.entries(teams)) {
                if (categoryKey !== categoryName) continue;                
                
                const foundTeam = (teamsArray || []).find(t => t.teamName === actualTeamName);
                
                if (foundTeam) {
                    foundAnyTeam = true;
                    
                    if (foundTeam.playerDetails && Array.isArray(foundTeam.playerDetails)) {
                        foundTeam.playerDetails.forEach((player, idx) => {
                            members.push({
                                type: 'Hráč',
                                firstName: player.firstName || '',
                                lastName: player.lastName || '',
                                jerseyNumber: player.jerseyNumber || '',
                                registrationNumber: player.registrationNumber || '',
                                userId: userId,
                                originalIndex: idx,
                                dbArrayName: 'playerDetails',
                                teamName: actualTeamName,
                                categoryName: categoryName
                            });
                        });
                    }
                    
                    if (foundTeam.menTeamMemberDetails && Array.isArray(foundTeam.menTeamMemberDetails)) {
                        foundTeam.menTeamMemberDetails.forEach((member, idx) => {
                            members.push({
                                type: 'Člen RT (muž)',
                                firstName: member.firstName || '',
                                lastName: member.lastName || '',
                                jerseyNumber: '',
                                registrationNumber: member.registrationNumber || '',
                                userId: userId,
                                originalIndex: idx,
                                dbArrayName: 'menTeamMemberDetails',
                                teamName: actualTeamName,
                                categoryName: categoryName
                            });
                        });
                    }
                    
                    if (foundTeam.womenTeamMemberDetails && Array.isArray(foundTeam.womenTeamMemberDetails)) {
                        foundTeam.womenTeamMemberDetails.forEach((member, idx) => {
                            members.push({
                                type: 'Člen RT (žena)',
                                firstName: member.firstName || '',
                                lastName: member.lastName || '',
                                jerseyNumber: '',
                                registrationNumber: member.registrationNumber || '',
                                userId: userId,
                                originalIndex: idx,
                                dbArrayName: 'womenTeamMemberDetails',
                                teamName: actualTeamName,
                                categoryName: categoryName
                            });
                        });
                    }
                    
                    break;
                }
            }
        }
        
        const rtMembers = members.filter(m => m.type !== 'Hráč');
        const players = members.filter(m => m.type === 'Hráč');
        const sortedMembers = [...rtMembers, ...players];        
        
        if (onUpdate) onUpdate(sortedMembers);
    }, (error) => {
        if (onUpdate) onUpdate([]);
    });
    
    return unsubscribe;
};

const debugMatches = async () => {
    if (!window.db) {
        return;
    }
    
    try {
        const matchesRef = collection(window.db, 'matches');
        const querySnapshot = await getDocs(matchesRef);        
        
        if (querySnapshot.size === 0) {
            return;
        }        
        
        querySnapshot.forEach((doc, index) => {
            const match = doc.data();
            
            let homeTeamDisplay = match.homeTeamIdentifier || 'N/A';
            let awayTeamDisplay = match.awayTeamIdentifier || 'N/A';
            
            if (window.teamManager && typeof window.teamManager.getTeamNameByDisplayIdSync === 'function') {
                try {
                    if (match.homeTeamIdentifier) {
                        const convertedHome = window.teamManager.getTeamNameByDisplayIdSync(match.homeTeamIdentifier);
                        if (convertedHome && convertedHome !== match.homeTeamIdentifier) {
                            homeTeamDisplay = `${match.homeTeamIdentifier} -> ${convertedHome}`;
                        } else {
                            homeTeamDisplay = match.homeTeamIdentifier;
                        }
                    }
                } catch (err) {
                }
                
                try {
                    if (match.awayTeamIdentifier) {
                        const convertedAway = window.teamManager.getTeamNameByDisplayIdSync(match.awayTeamIdentifier);
                        if (convertedAway && convertedAway !== match.awayTeamIdentifier) {
                            awayTeamDisplay = `${match.awayTeamIdentifier} -> ${convertedAway}`;
                        } else {
                            awayTeamDisplay = match.awayTeamIdentifier;
                        }
                    }
                } catch (err) {
                }
            }
        });
        
        let found = false;
        const searchTeamName = window.debugSearchTeamName || '';
        
        if (searchTeamName) {
            querySnapshot.forEach((doc) => {
                const match = doc.data();
                let homeConverted = match.homeTeamIdentifier;
                let awayConverted = match.awayTeamIdentifier;
                
                if (window.teamManager && typeof window.teamManager.getTeamNameByDisplayIdSync === 'function') {
                    try {
                        if (match.homeTeamIdentifier) {
                            const converted = window.teamManager.getTeamNameByDisplayIdSync(match.homeTeamIdentifier);
                            if (converted) homeConverted = converted;
                        }
                    } catch (e) {}
                    try {
                        if (match.awayTeamIdentifier) {
                            const converted = window.teamManager.getTeamNameByDisplayIdSync(match.awayTeamIdentifier);
                            if (converted) awayConverted = converted;
                        }
                    } catch (e) {}
                }
                
                if (homeConverted === searchTeamName || awayConverted === searchTeamName) {
                    found = true;
                }
            });
            
            if (!found) {                
                querySnapshot.forEach((doc) => {
                    const match = doc.data();
                    let homeConverted = match.homeTeamIdentifier || '';
                    let awayConverted = match.awayTeamIdentifier || '';
                    
                    if (window.teamManager && typeof window.teamManager.getTeamNameByDisplayIdSync === 'function') {
                        try {
                            if (match.homeTeamIdentifier) {
                                const converted = window.teamManager.getTeamNameByDisplayIdSync(match.homeTeamIdentifier);
                                if (converted) homeConverted = converted;
                            }
                        } catch (e) {}
                        try {
                            if (match.awayTeamIdentifier) {
                                const converted = window.teamManager.getTeamNameByDisplayIdSync(match.awayTeamIdentifier);
                                if (converted) awayConverted = converted;
                            }
                        } catch (e) {}
                    }
                    
                    if (homeConverted.includes(searchTeamName) || awayConverted.includes(searchTeamName)) {
                    }
                });
            }
        }  
    } catch (error) {}
};

setTimeout(() => {
    debugMatches();
}, 5000);

window.debugMatches = debugMatches;

const debugMatchEvents = async () => {
    if (!window.db) {
        return;
    }
    
    try {
        const eventsRef = collection(window.db, 'matchEvents');
        const querySnapshot = await getDocs(eventsRef);        
        
        if (querySnapshot.size === 0) {
            return;
        }
        
        const eventTypes = {};
        const eventSubtypes = {};
        const teamTypes = {};
        
        querySnapshot.forEach((doc) => {
            const event = doc.data();
            const type = event.eventType || 'unknown';
            eventTypes[type] = (eventTypes[type] || 0) + 1;
            
            if (event.eventSubtype) {
                const subtype = event.eventSubtype;
                eventSubtypes[subtype] = (eventSubtypes[subtype] || 0) + 1;
            }
            
            if (event.team) {
                const team = event.team;
                teamTypes[team] = (teamTypes[team] || 0) + 1;
            }
        });        
        
    } catch (error) {}
};

setTimeout(() => {
    debugMatchEvents();
}, 5000);

window.debugMatchEvents = debugMatchEvents;

const forceUpdateUI = () => {    
    const rootElement = document.getElementById('root');
    if (rootElement && typeof ReactDOM !== 'undefined' && typeof React !== 'undefined') {
        try {
            const userProfileData = window.globalUserProfileData || null;
            const root = ReactDOM.createRoot(rootElement);
            root.render(React.createElement(TeamsOverviewApp, { 
                userProfileData: userProfileData 
            }));
        } catch (error) {}
    }
};

window.forceUpdateUI = forceUpdateUI;

const formatMatchDateTime = (timestamp) => {
    if (!timestamp) return null;
    try {
        const date = timestamp.toDate();
        const hours = date.getHours().toString().padStart(2, '0');
        const minutes = date.getMinutes().toString().padStart(2, '0');
        return { time: `${hours}:${minutes}`, dateObj: date };
    } catch (e) {
        return null;
    }
};

const formatDateHeader = (date) => {
    const days = ['Nedeľa', 'Pondelok', 'Utorok', 'Streda', 'Štvrtok', 'Piatok', 'Sobota'];
    const dayName = days[date.getDay()];
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const year = date.getFullYear();
    return `${dayName} ${day}. ${month}. ${year}`;
};

const getDisplayTeamName = (teamIdentifier) => {
    if (!teamIdentifier) return '???';
    if (window.teamManager && typeof window.teamManager.getTeamNameByDisplayIdSync === 'function') {
        const teamName = window.teamManager.getTeamNameByDisplayIdSync(teamIdentifier);
        if (teamName && teamName !== teamIdentifier) return teamName;
    }
    return teamIdentifier;
};

const getCategoryDrawColor = (categoryId) => {
    if (!window.categoryDrawColors || !categoryId) return '#3B82F6';
    const color = window.categoryDrawColors[categoryId];
    if (color && color !== '#3B82F6') return color;
    return '#3B82F6';
};

const getLighterColor = (color) => {
    const hex = color.replace('#', '');
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    const lighterR = Math.min(255, Math.floor(r + (255 - r) * 0.8));
    const lighterG = Math.min(255, Math.floor(g + (255 - g) * 0.8));
    const lighterB = Math.min(255, Math.floor(b + (255 - b) * 0.8));
    return `#${lighterR.toString(16).padStart(2, '0')}${lighterG.toString(16).padStart(2, '0')}${lighterB.toString(16).padStart(2, '0')}`;
};

const getMatchColors = (match) => {
    if (match.isPlacementMatch) return { backgroundColor: '#F3E8FF', textColor: '#6B21A5' };
    if (match.matchType === 'Playoff' || match.matchType === 'Semifinále' || 
        match.matchType === 'Finále' || match.matchType === 'Štvrťfinále' ||
        (match.matchType && match.matchType.includes('finále')) ||
        match.matchType === 'o 3. miesto') {
        return { backgroundColor: '#F3E8FF', textColor: '#6B21A5' };
    }
    return { backgroundColor: '#DCFCE7', textColor: '#166534' };
};

const getGroupTypeColors = (groupName, categoryId, groupsData) => {
    let result = { backgroundColor: '#DCFCE7', textColor: '#166534' };
    if (!groupsData || !categoryId) return result;
    const categoryGroups = groupsData[categoryId] || [];
    const foundGroup = categoryGroups.find(g => g.name === groupName);
    if (foundGroup) {
        if (foundGroup.type === 'nadstavbová skupina') {
            result = { backgroundColor: '#DBEAFE', textColor: '#1E40AF' };
        } else if (foundGroup.type === 'základná skupina') {
            result = { backgroundColor: '#DCFCE7', textColor: '#166534' };
        }
    }
    return result;
};

const getTransportTypeLabel = (type) => {
    if (!type) return 'Presun';
    const map = {
        'inbound': 'Príchod',
        'outbound': 'Odchod',
        'transfer': 'Presun',
        'bus': 'Bus',
        'walk': 'Peši',
    };
    return map[type] || type;
};

const getTransportTypeColor = (type) => {
    const map = {
        'walk': { backgroundColor: '#FEF3C7', textColor: '#D97706' },
        'bus':  { backgroundColor: '#DBEAFE', textColor: '#2563EB' },
    };
    return map[type] || { backgroundColor: '#E5E7EB', textColor: '#374151' };
};

const formatTransportDateTime = (timestamp) => {
    if (!timestamp) return null;
    try {
        const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
        if (isNaN(date.getTime())) return null;
        const hours = date.getHours().toString().padStart(2, '0');
        const minutes = date.getMinutes().toString().padStart(2, '0');
        return { time: `${hours}:${minutes}`, dateObj: date };
    } catch (e) {
        return null;
    }
};

const lastRenderedEventsCache = {};

const TeamEventsList = ({ teamName, categoryName, categoryId, filter, refreshKey, isMatchesVisible, isCateringVisible, isLoadingEvents, setIsLoadingEvents }) => {
    // --- Matches state ---
    const [matches, setMatches] = useState([]);
    const [matchesLoading, setMatchesLoading] = useState(true);
    const [teamNames, setTeamNames] = useState({});
    const [matchStatuses, setMatchStatuses] = useState({});
    const [hallNames, setHallNames] = useState({});
    const [groupsData, setGroupsData] = useState({});
    const [matchScoresFromEvents, setMatchScoresFromEvents] = useState({});
    const [matchScoresFromDb, setMatchScoresFromDb] = useState({});
    const [categoriesData, setCategoriesData] = useState({});
    const [allMatchesList, setAllMatchesList] = useState([]);
    const prevStatusesRef = useRef({});
    const [cateringSettingsLoading, setCateringSettingsLoading] = useState(true);
    const [tournamentDaysLoading, setTournamentDaysLoading] = useState(true);
    const [packagesLoading, setPackagesLoading] = useState(true);
    const [cateringAssignmentsLoading, setCateringAssignmentsLoading] = useState(true);
    const [userTeamsLoading, setUserTeamsLoading] = useState(true);
    const [cateringTimes, setCateringTimes] = useState({});
    const [unitMinutes, setUnitMinutes] = useState('');
    const [tournamentDays, setTournamentDays] = useState([]);
    const [cateringAssignments, setCateringAssignments] = useState([]);
    const [packagesList, setPackagesList] = useState([]);
    const [userTeams, setUserTeams] = useState([]);
    const [teamNameMap, setTeamNameMap] = useState({});
    const teamNamesRef = useRef({});
    const [transports, setTransports] = useState([]);
    const [transportsLoading, setTransportsLoading] = useState(true);
    const [showTransportPage, setShowTransportPage ] = useState(false)
  
    useEffect(() => { 
        teamNamesRef.current = teamNames; 
    }, [teamNames]);

    useEffect(() => {
        if (!window.db || !teamName || !categoryName) return;
        if (allMatchesList.length === 0) return;

        const runMatchRemap = async () => {
            try {
                const currentNames = teamNamesRef.current || {};
                let changed = false;
                const updated = { ...currentNames };

                for (const match of allMatchesList) {
                    const identifiers = [match.homeTeamIdentifier, match.awayTeamIdentifier].filter(Boolean);
                    for (const identifier of identifiers) {
                        const currentDisplay = updated[identifier] || getDisplayTeamName(identifier) || identifier;
                        if (!currentDisplay) continue;
                        if (window.matchTracker && typeof window.matchTracker.getTeamNameByDisplayId === 'function') {
                            try {
                                const converted = await window.matchTracker.getTeamNameByDisplayId(currentDisplay);
                                if (converted && converted !== currentDisplay && converted !== updated[identifier]) {
                                    updated[identifier] = converted;
                                    changed = true;
                                }
                            } catch (e) {}
                        }
                    }
                }

                if (changed) {
                    setTeamNames(updated);
                    const filtered = filterMatches(allMatchesList, updated);
                    setMatches(filtered);
                }
            } catch (e) {}
        };

        runMatchRemap();
        const intervalId = setInterval(runMatchRemap, 800);
        return () => clearInterval(intervalId);
    }, [allMatchesList, teamName, categoryName]);

    const cateringAssignmentsRef = useRef([]);
    useEffect(() => { cateringAssignmentsRef.current = cateringAssignments; }, [cateringAssignments]);

    // --- Pomocné funkcie ---
    const cleanCategory = (cat) => String(cat || '').replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();

    const formatTimeOnly = (ts) => {
        if (ts == null || !isFinite(ts)) return '';
        const d = new Date(ts);
        return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    };

    const timeToMinutes = (t) => {
        if (!t || typeof t !== 'string') return null;
        const parts = t.split(':');
        if (parts.length < 2) return null;
        const h = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10);
        if (isNaN(h) || isNaN(m)) return null;
        return h * 60 + m;
    };

    const minutesToTime = (mins) => {
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    };

    const hasValidMealRange = (mealTimes, unitMinutes) => {
        if (!mealTimes) return false;
        const fromMin = timeToMinutes(mealTimes.from);
        const toMin = timeToMinutes(mealTimes.to);
        const unit = parseInt(unitMinutes, 10);
        if (fromMin == null || toMin == null) return false;
        if (isNaN(unit) || unit <= 0) return false;
        if (toMin - fromMin < unit) return false;
        return true;
    };

    const buildMealSlots = (from, to, unitMinutes) => {
        const fromMin = timeToMinutes(from);
        const toMin = timeToMinutes(to);
        const unit = parseInt(unitMinutes, 10);
        if (fromMin == null || toMin == null) return [];
        if (isNaN(unit) || unit <= 0) return [];
        const total = toMin - fromMin;
        if (total <= 0) return [];
        const count = Math.floor(total / unit);
        if (count <= 0) return [];
        const slots = [];
        for (let i = 0; i < count; i++) {
            const slotFrom = fromMin + i * unit;
            const slotTo = slotFrom + unit;
            slots.push({ from: minutesToTime(slotFrom), to: minutesToTime(slotTo), label: minutesToTime(slotFrom) });
        }
        return slots;
    };

    const buildTournamentDays = (arrivalDate, tournamentEnd) => {
        if (!arrivalDate || !tournamentEnd) return [];
        const start = new Date(arrivalDate);
        const end = new Date(tournamentEnd);
        if (isNaN(start.getTime()) || isNaN(end.getTime())) return [];
        start.setHours(0, 0, 0, 0);
        end.setHours(0, 0, 0, 0);
        if (start > end) return [];
        const days = [];
        const current = new Date(start);
        while (current <= end) {
            const y = current.getFullYear();
            const m = String(current.getMonth() + 1).padStart(2, '0');
            const d = String(current.getDate()).padStart(2, '0');
            const key = `${y}-${m}-${d}`;
            days.push({
                date: new Date(current), key,
                label: current.toLocaleDateString('sk-SK', { weekday: 'short', day: 'numeric', month: 'numeric' }),
                fullLabel: current.toLocaleDateString('sk-SK', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
                fullLabelNumeric: `${d}. ${m}. ${y}`,
            });
            current.setDate(current.getDate() + 1);
        }
        return days;
    };

    const getMappedNameForTeam = async (categoryName, teamName) => {
        if (!teamName) return teamName;
        const candidates = [];
        if (categoryName && !teamName.includes(categoryName)) {
            candidates.push(`${categoryName} ${teamName}`);
        }
        candidates.push(teamName);

        const isValidMappedValue = (val, input) => {
            if (val === null || val === undefined) return false;
            const s = String(val).trim();
            if (!s) return false;
            if (s === 'null' || s === 'undefined') return false;
            if (s === String(input)) return false;
            return true;
        };

        if (window.teamNames && typeof window.teamNames === 'object') {
            for (const key of candidates) {
                const val = window.teamNames[key];
                if (isValidMappedValue(val, key)) return val;
            }
        }

        if (window.matchTracker && typeof window.matchTracker.getTeamNameByDisplayId === 'function') {
            for (const key of candidates) {
                try {
                    const mapped = await window.matchTracker.getTeamNameByDisplayId(key);
                    if (isValidMappedValue(mapped, key)) return mapped;
                } catch (e) { }
            }
        }

        return teamName;
    };

    useEffect(() => {
        setMatchesLoading(true);
        setCateringSettingsLoading(true);
        setTournamentDaysLoading(true);
        setPackagesLoading(true);
        setCateringAssignmentsLoading(true);
        setUserTeamsLoading(true);
        setMatches([]);
        setAllMatchesList([]);
        setMatchScoresFromEvents({});
        setMatchScoresFromDb({});
        setUserTeams([]);
        setCateringAssignments([]);
        setPackagesList([]);
        setCateringTimes({});
        setTournamentDays([]);
        setTransports([]);
        setTransportsLoading(true);
        prevStatusesRef.current = {};
    }, [teamName, categoryName]);

    // 🔥 NOVÉ: Refresh pri zmene refreshKey (po skončení zápasu)
    useEffect(() => {
        if (!window.db || !teamName || !categoryName) return;
        if (refreshKey === undefined || refreshKey === 0) return;

        const refreshMatches = async () => {
            try {
                const matchesRef = collection(window.db, 'matches');
                const querySnapshot = await getDocs(matchesRef);

                const allMatches = [];
                const statuses = {};
                const scores = {};

                querySnapshot.forEach((doc) => {
                    const match = { id: doc.id, ...doc.data() };
                    allMatches.push(match);
                    statuses[doc.id] = match.status || 'scheduled';
                    if (match.homeScore !== undefined && match.awayScore !== undefined) {
                        scores[doc.id] = { home: match.homeScore, away: match.awayScore };
                    }
                });

                allMatches.sort((a, b) => {
                    if (!a.scheduledTime) return 1;
                    if (!b.scheduledTime) return -1;
                    try {
                        return a.scheduledTime.toDate().getTime() - b.scheduledTime.toDate().getTime();
                    } catch (e) { return 0; }
                });

                setMatchStatuses(statuses);
                setMatchScoresFromDb(scores);
                await loadHallNames(allMatches);

                let convertedNames = await convertTeamNames(allMatches);
                convertedNames = await refreshTeamNamesIfNeeded(allMatches, convertedNames);
                setTeamNames(convertedNames);
                setAllMatchesList(allMatches);

                const filtered = filterMatches(allMatches, convertedNames);
                setMatches(filtered);
                setMatchesLoading(false);
            } catch (err) {
                setMatchesLoading(false);
            }
        };

        refreshMatches();
    }, [refreshKey]);

    useEffect(() => {
        const loadGroups = async () => {
            if (!window.db) return;
            try {
                const groupsRef = doc(window.db, 'settings', 'groups');
                const groupsSnap = await getDoc(groupsRef);
                if (groupsSnap.exists()) {
                    const data = groupsSnap.data();
                    setGroupsData(data);
                    window.groupsData = data;
                }
            } catch (err) {}
        };
        loadGroups();
    }, []);

    useEffect(() => {
        const loadCategories = async () => {
            if (!window.db) return;
            try {
                const settingsRef = doc(window.db, 'settings', 'categories');
                const settingsSnap = await getDoc(settingsRef);
                if (settingsSnap.exists()) {
                    const data = settingsSnap.data();
                    const categories = {};
                    Object.entries(data).forEach(([catId, catData]) => {
                        if (catData.name) categories[catId] = catData.name;
                    });
                    setCategoriesData(categories);
                    window.categoriesData = categories;
                }
            } catch (err) {}
        };
        loadCategories();
    }, []);

    const loadHallNames = async (matchesList) => {
        const hallIds = new Set();
        matchesList.forEach(match => {
            if (match.hallId) hallIds.add(match.hallId);
        });
        const names = {};
        for (const hallId of hallIds) {
            try {
                const hallRef = doc(window.db, 'places', hallId);
                const hallSnap = await getDoc(hallRef);
                names[hallId] = hallSnap.exists() ? hallSnap.data().name : 'Športová hala';
            } catch (err) {
                names[hallId] = 'Športová hala';
            }
        }
        setHallNames(names);
    };

    const convertTeamNames = async (matchesList) => {
        const names = { ...teamNames };
        let needsUpdate = false;

        let attempts = 0;
        while (!window.matchTracker && attempts < 10) {
            await new Promise(resolve => setTimeout(resolve, 200));
            attempts++;
        }

        const teamIdentifiers = new Set();
        matchesList.forEach(match => {
            if (match.homeTeamIdentifier) teamIdentifiers.add(match.homeTeamIdentifier);
            if (match.awayTeamIdentifier) teamIdentifiers.add(match.awayTeamIdentifier);
        });

        if (window.matchTracker && typeof window.matchTracker.getTeamNameByDisplayId === 'function') {
            for (const identifier of teamIdentifiers) {
                const currentDisplayName = names[identifier] || getDisplayTeamName(identifier);
                if (currentDisplayName) {
                    try {
                        const convertedName = await window.matchTracker.getTeamNameByDisplayId(currentDisplayName);
                        if (convertedName && convertedName !== currentDisplayName && convertedName !== names[identifier]) {
                            names[identifier] = convertedName;
                            needsUpdate = true;
                        } else if (!names[identifier]) {
                            names[identifier] = currentDisplayName;
                        }
                    } catch (err) {
                        if (!names[identifier]) {
                            names[identifier] = currentDisplayName;
                        }
                    }
                } else if (!names[identifier]) {
                    names[identifier] = identifier;
                }
            }
        } else {
            for (const identifier of teamIdentifiers) {
                if (!names[identifier]) {
                    names[identifier] = getDisplayTeamName(identifier) || identifier;
                }
            }
        }

        if (needsUpdate) {
            setTeamNames(names);
        }

        return names;
    };

    const refreshTeamNamesIfNeeded = async (matchesList, currentNames) => {
        if (!window.matchTracker || typeof window.matchTracker.getTeamNameByDisplayId !== 'function') {
            return currentNames;
        }
        const updatedNames = { ...currentNames };
        let changed = false;

        for (const match of matchesList) {
            const homeDisplay = match._homeDisplay || updatedNames[match.homeTeamIdentifier] || getDisplayTeamName(match.homeTeamIdentifier) || match.homeTeamIdentifier;
            const awayDisplay = match._awayDisplay || updatedNames[match.awayTeamIdentifier] || getDisplayTeamName(match.awayTeamIdentifier) || match.awayTeamIdentifier;

            if (homeDisplay && categoryName && homeDisplay.includes(categoryName)) {
                try {
                    const converted = await window.matchTracker.getTeamNameByDisplayId(homeDisplay);
                    if (converted && converted !== homeDisplay && converted !== updatedNames[match.homeTeamIdentifier]) {
                        updatedNames[match.homeTeamIdentifier] = converted;
                        changed = true;
                    }
                } catch (e) { }
            }
            if (awayDisplay && categoryName && awayDisplay.includes(categoryName)) {
                try {
                    const converted = await window.matchTracker.getTeamNameByDisplayId(awayDisplay);
                    if (converted && converted !== awayDisplay && converted !== updatedNames[match.awayTeamIdentifier]) {
                        updatedNames[match.awayTeamIdentifier] = converted;
                        changed = true;
                    }
                } catch (e) { }
            }
        }

        return changed ? updatedNames : currentNames;
    };

    const filterMatches = (allMatches, names) => {
        const filtered = [];
        const cleanTeamName = removeSuffix(String(teamName).trim());

        // 1) PRESNÁ ZHODA – prioritne
        allMatches.forEach(match => {
            const homeName = names[match.homeTeamIdentifier] || getDisplayTeamName(match.homeTeamIdentifier) || match.homeTeamIdentifier;
            const awayName = names[match.awayTeamIdentifier] || getDisplayTeamName(match.awayTeamIdentifier) || match.awayTeamIdentifier;
    
            let matchCategory = match.categoryName;
            if (!matchCategory && match.categoryId && categoriesData[match.categoryId]) {
                matchCategory = categoriesData[match.categoryId];
            }

            if ((homeName === teamName || awayName === teamName) && matchCategory === categoryName) {
                filtered.push({
                    ...match,
                    _homeDisplay: homeName,
                    _awayDisplay: awayName
                });
            }
        });

        return filtered;
    };

    useEffect(() => {
        if (!window.db || !teamName || !categoryName) {
            setMatchesLoading(false);
            return;
        }

        const matchesRef = collection(window.db, 'matches');
        let unsubscribe = null;

        const processSnapshot = async (snapshot) => {
            const allMatches = [];
            const statuses = {};
            const scores = {};

            snapshot.forEach((doc) => {
                const match = { id: doc.id, ...doc.data() };
                allMatches.push(match);
                statuses[doc.id] = match.status || 'scheduled';
                if (match.homeScore !== undefined && match.awayScore !== undefined) {
                    scores[doc.id] = { home: match.homeScore, away: match.awayScore };
                }
            });

            allMatches.sort((a, b) => {
                if (!a.scheduledTime) return 1;
                if (!b.scheduledTime) return -1;
                try {
                    return a.scheduledTime.toDate().getTime() - b.scheduledTime.toDate().getTime();
                } catch (e) { return 0; }
            });

            const prevStatuses = prevStatusesRef.current;
            let anyCompleted = false;
            for (const [id, status] of Object.entries(statuses)) {
                if (status === 'completed' && prevStatuses[id] !== 'completed') {
                    anyCompleted = true;
                    break;
                }
            }
            prevStatusesRef.current = { ...statuses };

            setMatchStatuses(statuses);
            setMatchScoresFromDb(scores);
            await loadHallNames(allMatches);

            let convertedNames = await convertTeamNames(allMatches);

            // 🔥 VŽDY nastav teamNames (nielen keď anyCompleted)
            if (anyCompleted) {
                convertedNames = await refreshTeamNamesIfNeeded(allMatches, convertedNames);
            }
            setTeamNames(convertedNames);

            setAllMatchesList(allMatches);

            const filtered = filterMatches(allMatches, convertedNames);
            setMatches(filtered);
            setMatchesLoading(false);
        };

        const loadMatchesData = async () => {
            try {
                const querySnapshot = await getDocs(matchesRef);
                await processSnapshot(querySnapshot);
            } catch (err) {
                setMatchesLoading(false);
            }
        };

        loadMatchesData();

        unsubscribe = onSnapshot(matchesRef, async (snapshot) => {
            const allMatches = [];
            const statuses = {};
            const scores = {};

            snapshot.forEach((doc) => {
                const match = { id: doc.id, ...doc.data() };
                allMatches.push(match);
                statuses[doc.id] = match.status || 'scheduled';
                if (match.homeScore !== undefined && match.awayScore !== undefined) {
                    scores[doc.id] = { home: match.homeScore, away: match.awayScore };
                }
            });

            allMatches.sort((a, b) => {
                if (!a.scheduledTime) return 1;
                if (!b.scheduledTime) return -1;
                try {
                    return a.scheduledTime.toDate().getTime() - b.scheduledTime.toDate().getTime();
                } catch (e) { return 0; }
            });

            const prevStatuses = prevStatusesRef.current;
            let anyCompleted = false;
            for (const [id, status] of Object.entries(statuses)) {
                if (status === 'completed' && prevStatuses[id] !== 'completed') {
                    anyCompleted = true;
                    break;
                }
            }
            prevStatusesRef.current = { ...statuses };

            setMatchStatuses(statuses);
            setMatchScoresFromDb(scores);
            await loadHallNames(allMatches);

            let convertedNames = await convertTeamNames(allMatches);

            // 🔥 VŽDY nastav teamNames
            if (anyCompleted) {
                convertedNames = await refreshTeamNamesIfNeeded(allMatches, convertedNames);
            }
            setTeamNames(convertedNames);

            setAllMatchesList(allMatches);

            const filtered = filterMatches(allMatches, convertedNames);
            setMatches(filtered);
            setMatchesLoading(false);
        }, (error) => {
            setMatchesLoading(false);
        });

        return () => {
            if (unsubscribe) unsubscribe();
        };
    }, [teamName, categoryName, categoriesData, refreshKey]);

    useEffect(() => {
        if (!window.db || allMatchesList.length === 0) return;

        const eventsRef = collection(window.db, 'matchEvents');
        const unsubscribe = onSnapshot(eventsRef, (snapshot) => {
            const goalsByMatch = {};
            snapshot.forEach(doc => {
                const event = doc.data();
                if (event.eventType === 'goal') {
                    if (!goalsByMatch[event.matchId]) {
                        goalsByMatch[event.matchId] = { home: 0, away: 0 };
                    }
                    if (event.team === 'home') goalsByMatch[event.matchId].home++;
                    else if (event.team === 'away') goalsByMatch[event.matchId].away++;
                }
            });
            setMatchScoresFromEvents(goalsByMatch);
        });

        return () => unsubscribe();
    }, [allMatchesList]);

    useEffect(() => {
        if (!window.db) { setTournamentDaysLoading(false); return; }
        const settingsDocRef = doc(window.db, 'settings', 'registration');
        const unsub = onSnapshot(settingsDocRef, (snap) => {
            if (snap.exists()) {
                const data = snap.data();
                const arrivalDate = data.arrivalDate ? data.arrivalDate.toDate() : null;
                const tournamentEnd = data.tournamentEnd ? data.tournamentEnd.toDate() : null;
                setTournamentDays(buildTournamentDays(arrivalDate, tournamentEnd));
            } else {
                setTournamentDays([]);
            }
            setTournamentDaysLoading(false);
        }, () => { setTournamentDaysLoading(false); });
        return () => unsub();
    }, []);

    useEffect(() => {
        if (!window.db) { setCateringSettingsLoading(false); return; }
        const unsub = onSnapshot(doc(window.db, 'settings', 'catering'), (snap) => {
            if (snap.exists()) {
                const data = snap.data() || {};
                setCateringTimes(data.times || {});
                setUnitMinutes(data.unitMinutes != null ? String(data.unitMinutes) : '');
            } else {
                setCateringTimes({});
                setUnitMinutes('');
            }
            setCateringSettingsLoading(false);
        }, () => { setCateringSettingsLoading(false); });
        return () => unsub();
    }, []);

    // 🔥 Načítanie viditeľnosti stránky Doprava z pages/transport
    useEffect(() => {
        if (!window.db) { setShowTransportPage(false); return; }

        const unsub = onSnapshot(doc(window.db, 'pages', 'transport'), (snap) => {
            if (snap.exists()) {
                const data = snap.data() || {};
                setShowTransportPage(data.visible === true);
            } else {
                setShowTransportPage(false);
            }
        }, () => { setShowTransportPage(false); });
    
        return () => unsub();
    }, []);

    useEffect(() => {
        if (!window.db) { setPackagesLoading(false); return; }
        const unsub = onSnapshot(collection(window.db, 'settings', 'packages', 'list'), (snap) => {
            const items = [];
            snap.forEach((d) => {
                const data = d.data() || {};
                items.push({
                    id: d.id,
                    name: data.name || '',
                    price: data.price || 0,
                    meals: data.meals || {},
                    accommodationTypes: data.accommodationTypes || [],
                });
            });
            setPackagesList(items);
            setPackagesLoading(false);
        }, () => { setPackagesLoading(false); });
        return () => unsub();
    }, []);

    useEffect(() => {
        if (!window.db) { setCateringAssignmentsLoading(false); return; }
        const unsub = onSnapshot(collection(window.db, 'catering'), (snap) => {
            const items = [];
            snap.forEach((d) => items.push({ id: d.id, ...d.data() }));
            setCateringAssignments(items);
            setCateringAssignmentsLoading(false);
        }, () => { setCateringAssignmentsLoading(false); });
        return () => unsub();
    }, []);

    useEffect(() => {
        if (!window.db) { setUserTeamsLoading(false); return; }
        const unsub = onSnapshot(collection(window.db, 'users'), async () => {
            try {
                const usersRef = collection(window.db, 'users');
                const snap = await getDocs(usersRef);
                const teams = [];
                snap.forEach((userDoc) => {
                    const userData = userDoc.data() || {};
                    const userTeamsData = userData.teams;
                    if (!userTeamsData || typeof userTeamsData !== 'object') return;
                    Object.entries(userTeamsData).forEach(([categoryName, teamArray]) => {
                        if (!Array.isArray(teamArray)) return;
                        teamArray.forEach((team, teamIndex) => {
                            if (!team?.teamName) return;
                            const playersCount = Array.isArray(team.playerDetails) ? team.playerDetails.length : 0;
                            const menTeamMembersCount = Array.isArray(team.menTeamMemberDetails) ? team.menTeamMemberDetails.length : 0;
                            const womenTeamMembersCount = Array.isArray(team.womenTeamMemberDetails) ? team.womenTeamMemberDetails.length : 0;
                            const menDriversCount = Array.isArray(team.driverDetailsMale) ? team.driverDetailsMale.length : 0;
                            const womenDriversCount = Array.isArray(team.driverDetailsFemale) ? team.driverDetailsFemale.length : 0;
                            const cleanCat = cleanCategory(categoryName);
                            teams.push({
                                uid: userDoc.id,
                                teamIndex: teamIndex,
                                id: team.id || `${userDoc.id}-${cleanCat}-${teamIndex}`,
                                teamName: team.teamName,
                                category: cleanCat,
                                playersCount,
                                othersCount: menTeamMembersCount + womenTeamMembersCount + menDriversCount + womenDriversCount,
                                rawTeamData: team,
                                accommodationName: team.accommodation?.name || null,
                                packageName: team.packageDetails?.name || null,
                            });
                        });
                    });
                });
                setUserTeams(teams);
            } catch (err) {}
            setUserTeamsLoading(false);
        }, () => { setUserTeamsLoading(false); });
        return () => unsub();
    }, []);

    const triggerTeamNameRemap = async () => {
        const assignments = cateringAssignmentsRef.current || [];
        const pairsMap = new Map();
        assignments.forEach((a) => {
            if (a.isSuperstructure !== true) return;
            const cat = cleanCategory(a.category || a.categoryName || '');
            const tn = String(a.teamName || '').trim();
            if (!cat || !tn) return;
            const key = `${cat}||${tn}`;
            if (!pairsMap.has(key)) pairsMap.set(key, { category: cat, teamName: tn });
        });
        if (pairsMap.size === 0) return;
        const newMap = {};
        for (const [key, pair] of pairsMap.entries()) {
            try {
                const mapped = await getMappedNameForTeam(pair.category, pair.teamName);
                // 🔥 Uložíme VŽDY, aj keď mapped === pair.teamName (aby getMappedTeamName vedel,
                // že mapovanie už bolo skúšané a výsledok je totožný s pôvodným názvom)
                newMap[key] = mapped && String(mapped).trim() !== '' ? String(mapped).trim() : pair.teamName;
            } catch (e) {
                newMap[key] = pair.teamName;
            }
        }
        if (Object.keys(newMap).length > 0) {
            setTeamNameMap((prev) => {
                let changed = false;
                for (const k of Object.keys(newMap)) {
                    if (prev[k] !== newMap[k]) { changed = true; break; }
                }
                if (!changed) return prev;
                return { ...prev, ...newMap };
            });
        }
    };

    useEffect(() => {
        const runRemap = () => { triggerTeamNameRemap(); };
        runRemap();
        const intervalId = setInterval(runRemap, 800);
        return () => clearInterval(intervalId);
    }, []);

    useEffect(() => {
        if (!isLoadingEvents) return;
        const allLoaded =
            !matchesLoading &&
            !cateringSettingsLoading &&
            !tournamentDaysLoading &&
            !packagesLoading &&
            !cateringAssignmentsLoading &&
            !userTeamsLoading &&
            !transportsLoading;
        if (allLoaded) {
            setIsLoadingEvents(false);
        }
    }, [matchesLoading, cateringSettingsLoading, tournamentDaysLoading, packagesLoading, cateringAssignmentsLoading, userTeamsLoading, transportsLoading, isLoadingEvents, setIsLoadingEvents]);

    // --- Presne ako v catering.js ---
    const assignmentsBySlot = React.useMemo(() => {
        const map = new Map();
        (cateringAssignments || []).forEach((a) => {
            if (a.isSuperstructure === true) return;
            const cat = cleanCategory(a.category || a.categoryName || '');
            const key = `${a.teamUid}|${a.teamIndex}|${cat}|${a.dayKey}|${a.mealType}|${a.slotFrom}`;
            if (!map.has(key)) map.set(key, a);
        });
        return map;
    }, [cateringAssignments]);

    const daySlots = React.useMemo(() => {
        const result = {};
        (tournamentDays || []).forEach((day) => {
            const t = cateringTimes[day.key] || {};
            const lunchTimes = t.lunch || null;
            const dinnerTimes = t.dinner || null;
            result[day.key] = {
                lunch: hasValidMealRange(lunchTimes, unitMinutes) ? buildMealSlots(lunchTimes.from, lunchTimes.to, unitMinutes) : [],
                dinner: hasValidMealRange(dinnerTimes, unitMinutes) ? buildMealSlots(dinnerTimes.from, dinnerTimes.to, unitMinutes) : [],
            };
        });
        return result;
    }, [tournamentDays, cateringTimes, unitMinutes]);

    const findCateringAssignment = (team, dayKey, mealType, slotFrom) => {
        const cat = cleanCategory(team.category);
        const key = `${team.uid}|${team.teamIndex}|${cat}|${dayKey}|${mealType}|${slotFrom}`;
        return assignmentsBySlot.get(key) || null;
    };

        const findSuperstructureAssignmentForCell = async (team, dayKey, mealType, slotFrom) => {
        const teamCat = cleanCategory(team.category);
        const teamNameClean = String(team.teamName || '').trim();

        // 🔥 Nájdeme všetky superstructure záznamy pre danú bunku (bez mapovania)
        const candidates = cateringAssignments.filter((a) => {
            if (
                a.isSuperstructure !== true ||
                cleanCategory(a.clickedTeamCategory || a.category || '') !== teamCat ||
                a.dayKey !== dayKey ||
                a.mealType !== mealType ||
                a.slotFrom !== slotFrom
            ) {
                return false;
            }
            const rawPriorityName = String(a.teamName || '').trim();
            return !!rawPriorityName;
        });

        if (candidates.length === 0) return null;

        for (const a of candidates) {
            const rawPriorityName = String(a.teamName || '').trim();

            // 1) Skús priame porovnanie raw názvu
            if (rawPriorityName === teamNameClean) return a;

            // 2) Skús window.teamNames
            let mappedPriorityName = rawPriorityName;
            if (window.teamNames && typeof window.teamNames === 'object') {
                const candidate = window.teamNames[rawPriorityName];
                if (candidate && String(candidate).trim() !== '') {
                    mappedPriorityName = String(candidate).trim();
                }
            }
            if (mappedPriorityName === teamNameClean) return a;

            // 3) Skús teamNameMap (stav) – kľúč je `category||teamName`
            const catForMap = cleanCategory(a.category || a.categoryName || '');
            const key = `${catForMap}||${rawPriorityName}`;
            const valFromMap = teamNameMap[key];
            if (valFromMap && String(valFromMap).trim() !== '' && String(valFromMap).trim() !== 'null' && String(valFromMap).trim() !== 'undefined') {
                if (String(valFromMap).trim() === teamNameClean) return a;
            }

            // 4) Skús async matchTracker.getTeamNameByDisplayId
            if (window.matchTracker && typeof window.matchTracker.getTeamNameByDisplayId === 'function') {
                try {
                    const mapped = await window.matchTracker.getTeamNameByDisplayId(rawPriorityName);
                    if (
                        mapped &&
                        mapped !== null &&
                        mapped !== undefined &&
                        String(mapped).trim() !== '' &&
                        String(mapped).trim() !== 'null' &&
                        String(mapped).trim() !== 'undefined' &&
                        String(mapped).trim() !== rawPriorityName &&
                        String(mapped).trim() === teamNameClean
                    ) {
                        return a;
                    }
                } catch (e) {}
            }
        }

        return null;
    };

    const isTeamPrioritizedForDayMeal = async (team, dayKey, mealType) => {
        if (!team || !dayKey || !mealType) return false;
        const teamCat = cleanCategory(team.category);
        const teamNameClean = String(team.teamName || '').trim();
    
        for (const a of cateringAssignments) {
            if (
                a.isSuperstructure !== true ||
                a.dayKey !== dayKey ||
                a.mealType !== mealType ||
                cleanCategory(a.clickedTeamCategory || a.category || '') !== teamCat
            ) {
                continue;
            }
    
            const rawPriorityName = String(a.teamName || '').trim();
            if (!rawPriorityName) continue;

            // 1) Priame porovnanie
            if (rawPriorityName === teamNameClean) return true;
    
            // 2) window.teamNames
            let mappedPriorityName = rawPriorityName;
            if (window.teamNames && typeof window.teamNames === 'object') {
                const candidate = window.teamNames[rawPriorityName];
                if (candidate && String(candidate).trim() !== '') {
                    mappedPriorityName = String(candidate).trim();
                }
            }
            if (mappedPriorityName === teamNameClean) return true;

            // 3) teamNameMap
            const catForMap = cleanCategory(a.category || a.categoryName || '');
            const key = `${catForMap}||${rawPriorityName}`;
            const valFromMap = teamNameMap[key];
            if (valFromMap && String(valFromMap).trim() !== '' && String(valFromMap).trim() !== 'null' && String(valFromMap).trim() !== 'undefined') {
                if (String(valFromMap).trim() === teamNameClean) return true;
            }

            // 4) matchTracker async
            if (window.matchTracker && typeof window.matchTracker.getTeamNameByDisplayId === 'function') {
                try {
                    const mapped = await window.matchTracker.getTeamNameByDisplayId(rawPriorityName);
                    if (
                        mapped &&
                        mapped !== null &&
                        mapped !== undefined &&
                        String(mapped).trim() !== '' &&
                        String(mapped).trim() !== 'null' &&
                        String(mapped).trim() !== 'undefined' &&
                        String(mapped).trim() !== rawPriorityName &&
                        String(mapped).trim() === teamNameClean
                    ) {
                        return true;
                    }
                } catch (e) {}
            }
        }

        return false;
    };

    const getMappedTeamName = (category, teamName) => {
        if (!teamName) return teamName;
        const key = `${category}||${teamName}`;
        const val = teamNameMap[key];
        if (val === null || val === undefined) return teamName;
        const s = String(val).trim();
        if (!s || s === 'null' || s === 'undefined') return teamName;
        // Ak je namapovaná hodnota totožná s pôvodným názvom, vráť pôvodný názov
        // (nezmenené správanie, ale aspoň vieme, že mapovanie už bolo skúšané)
        return s;
    };

    const findSsTeamInUserTeamsByName = (ssCategory, searchName) => {
        if (!ssCategory || !searchName) return null;
        const catClean = cleanCategory(ssCategory);
        const searchClean = String(searchName).trim();

        let found = userTeams.find(t =>
            cleanCategory(t.category) === catClean &&
            String(t.teamName).trim() === searchClean
        );
        if (found) return found;

        if (searchClean.startsWith(catClean + ' ')) {
            const stripped = searchClean.substring(catClean.length + 1).trim();
            found = userTeams.find(t =>
                cleanCategory(t.category) === catClean &&
                String(t.teamName).trim() === stripped
            );
            if (found) return found;
        }

        found = userTeams.find(t => String(t.teamName).trim() === searchClean);
        if (found) return found;

        return null;
    };

    const teamHasMealInPackage = (team, dayKey, mealType) => {
        if (!team) return false;
        if (!team.packageName) return true;
        const pkg = packagesList.find(p => p.name === team.packageName);
        if (!pkg) return true;
        const mealsForDay = pkg.meals?.[dayKey];
        if (!mealsForDay) return false;
        const val = mealsForDay[mealType];
        return val === 1 || val === true;
    };

    // --- CATERING ROWS (async, používa matchTracker.getTeamNameByDisplayId) ---
    const [cateringRows, setCateringRows] = React.useState([]);

    React.useEffect(() => {
        let cancelled = false;

        const computeCateringRows = async () => {
            if (!teamName || !categoryName) {
                if (!cancelled) setCateringRows([]);
                return;
            }
            if (userTeams.length === 0) {
                if (!cancelled) setCateringRows([]);
                return;
            }

            const cleanCat = cleanCategory(categoryName);
            const cleanTeam = String(teamName).trim();

            const filteredTeams = cleanCat
                ? userTeams.filter((t) => cleanCategory(t.category) === cleanCat)
                : userTeams;

            const rows = [];

            // 🔥 Predpočítame si množinu blokovaných kombinácií "dayKey|mealType|categoryName|groupName".
            const blockedGroupDayMealKeys = new Set();

            for (const day of (tournamentDays || [])) {
                for (const mealType of ['lunch', 'dinner']) {
                    const blockedGroups = await getUnfinishedPriorityGroupsForDayMeal(
                        day.key,
                        mealType,
                        cateringAssignments,
                        categoriesData,
                        groupsData,
                        allMatchesList,
                        userTeams
                    );
                    blockedGroups.forEach(({ categoryName: cn, groupName }) => {
                        blockedGroupDayMealKeys.add(`${day.key}|${mealType}|${cn}|${groupName}`);
                    });
                }
            }

            if (cancelled) return;

            for (const team of filteredTeams) {
                for (const day of (tournamentDays || [])) {
                    for (const mealType of ['lunch', 'dinner']) {
                        const teamCategoryClean = cleanCategory(team.category);
                        const teamNameClean = String(team.teamName || '').trim();

                        const slots = daySlots[day.key]?.[mealType] || [];
                        if (slots.length === 0) continue;

                        // 🔥 NOVÉ: Zisti, v ktorých skupinách tento tím hrá (podľa posledného písmena názvu)
                        // a ak aspoň jedna z týchto skupín je blokovaná pre daný deň+typ, preskoč celý tím.
                        const teamCatId = Object.keys(categoriesData || {}).find(
                            id => categoriesData[id] === teamCategoryClean
                        );
                        if (teamCatId && groupsData) {
                            let teamGroupNames = [];
                            if (team.groupName) {
                                teamGroupNames = [String(team.groupName).trim()];
                            } else {
                                const teamGroups = findGroupsByLastLetter(teamNameClean, teamCatId, groupsData);
                                teamGroupNames = (teamGroups || []).map(g => String(g.name || '').trim());
                            }
                            teamGroupNames = teamGroupNames.filter(Boolean);

                            if (teamGroupNames.length > 0) {
                                const isBlocked = teamGroupNames.some(gName =>
                                    blockedGroupDayMealKeys.has(`${day.key}|${mealType}|${teamCategoryClean}|${gName}`)
                                );
                                if (isBlocked) {
                                    continue;
                                }
                            }
                        }

                        for (const slot of slots) {
                            const existing = findCateringAssignment(team, day.key, mealType, slot.from);
                            const ss = await findSuperstructureAssignmentForCell(team, day.key, mealType, slot.from);

                            if (existing) {
                                if (!teamHasMealInPackage(team, day.key, mealType)) continue;

                                const isPrioritized = await isTeamPrioritizedForDayMeal(team, day.key, mealType);

                                if (isPrioritized) {
                                    const teamCatId = Object.keys(categoriesData || {}).find(
                                        id => categoriesData[id] === teamCategoryClean
                                    );
                                    if (teamCatId && groupsData) {
                                        let teamGroupNames = [];
                                        if (team.groupName) {
                                            teamGroupNames = [String(team.groupName).trim()];
                                        } else {
                                            const teamGroups = findGroupsByLastLetter(teamNameClean, teamCatId, groupsData);
                                            teamGroupNames = (teamGroups || []).map(g => String(g.name || '').trim());
                                        }
                                        teamGroupNames = teamGroupNames.filter(Boolean);

                                        if (teamGroupNames.length > 0) {
                                            const blockedKeys = teamGroupNames.map(gName =>
                                                `${day.key}|${mealType}|${teamCategoryClean}|${gName}`
                                            );
                                            const isBlocked = blockedKeys.some(k => blockedGroupDayMealKeys.has(k));

                                            if (isBlocked) {
                                                continue;
                                            }
                                        }
                                    }
                                }

                                rows.push({
                                    key: `cat-${team.id}-${day.key}-${mealType}-${slot.from}-cl`,
                                    category: team.category,
                                    teamName: team.teamName,
                                    dayKey: day.key,
                                    dayLabel: day.fullLabelNumeric,
                                    daySort: day.date.getTime(),
                                    dateObj: day.date,
                                    mealType,
                                    mealTypeLabel: mealType === 'lunch' ? 'Obed' : 'Večera',
                                    slotFrom: slot.from,
                                    slotTo: slot.to,
                                    placeName: existing.placeName || '',
                                    type: 'classic',
                                    isPriority: false,
                                    kind: 'catering',
                                });
                                continue;
                            }

                            if (ss) {
                                const ssCategory = cleanCategory(ss.category || ss.categoryName || '');
                                const ssOriginalTeamName = String(ss.teamName || '').trim();

                                let ssMappedName = getMappedTeamName(ssCategory, ssOriginalTeamName);

                                if (
                                    ssMappedName === null ||
                                    ssMappedName === undefined ||
                                    String(ssMappedName).trim() === '' ||
                                    String(ssMappedName).trim() === 'null' ||
                                    String(ssMappedName).trim() === 'undefined'
                                ) {
                                    ssMappedName = ssOriginalTeamName;
                                }

                                // 🔥 VŽDY skús async cez matchTracker (aj keď getMappedTeamName niečo vrátil),
                                // aby sme mali garantované správne mapovanie pred finálnym filtrom
                                if (
                                    window.matchTracker &&
                                    typeof window.matchTracker.getTeamNameByDisplayId === 'function'
                                ) {
                                    try {
                                        const mapped = await window.matchTracker.getTeamNameByDisplayId(ssOriginalTeamName);
                                        if (
                                            mapped &&
                                            mapped !== null &&
                                            mapped !== undefined &&
                                            String(mapped).trim() !== '' &&
                                            String(mapped).trim() !== 'null' &&
                                            String(mapped).trim() !== 'undefined' &&
                                            String(mapped).trim() !== ssOriginalTeamName
                                        ) {
                                            ssMappedName = String(mapped).trim();
                                        }
                                    } catch (e) {}
                                }

                                const wasMapped = String(ssMappedName).trim() !== ssOriginalTeamName;

                                if (wasMapped) {
                                    const ssTeam = findSsTeamInUserTeamsByName(ssCategory, ssMappedName);
                                    if (!ssTeam) {
                                        continue;
                                    }
                                    if (!teamHasMealInPackage(ssTeam, day.key, mealType)) {
                                        continue;
                                    }
                                } else {
                                    const ssTeam = findSsTeamInUserTeamsByName(ssCategory, ssOriginalTeamName);
                                    if (ssTeam) {
                                        if (!teamHasMealInPackage(ssTeam, day.key, mealType)) {
                                            continue;
                                        }
                                    }
                                }

                                const priorityCatId = Object.keys(categoriesData || {}).find(
                                    id => categoriesData[id] === ssCategory
                                );
                                if (priorityCatId && groupsData) {
                                    let priorityGroupNames = [];

                                    // 🔥 PREDNOSTNE použi ss.groupName (skupina, v ktorej tím REÁLNE hrá)
                                    if (ss.groupName && String(ss.groupName).trim() !== '') {
                                        priorityGroupNames = [String(ss.groupName).trim()];
                                    } else {
                                        // Fallback: použi posledné písmeno pôvodného identifikátora
                                        const groups = findGroupsByLastLetter(ssOriginalTeamName, priorityCatId, groupsData);
                                        priorityGroupNames = (groups || []).map(g => String(g.name || '').trim());
                                    }
                                    priorityGroupNames = priorityGroupNames.filter(Boolean);

                                    if (priorityGroupNames.length > 0) {
                                        const isBlocked = priorityGroupNames.some(gName =>
                                            blockedGroupDayMealKeys.has(`${day.key}|${mealType}|${ssCategory}|${gName}`)
                                        );
                                        if (isBlocked) {
                                            continue;
                                        }
                                    }
                                }

                                rows.push({
                                    key: `cat-${team.id}-${day.key}-${mealType}-${slot.from}-ss-${ss.id}`,
                                    category: team.category,
                                    teamName: ssMappedName,
                                    originalTeamName: ssOriginalTeamName,
                                    dayKey: day.key,
                                    dayLabel: day.fullLabelNumeric,
                                    daySort: day.date.getTime(),
                                    dateObj: day.date,
                                    mealType,
                                    mealTypeLabel: mealType === 'lunch' ? 'Obed' : 'Večera',
                                    slotFrom: ss.slotFrom,
                                    slotTo: slot.to,
                                    placeName: ss.placeName || '',
                                    type: 'superstructure',
                                    isPriority: ss.isPriority === true,
                                    kind: 'catering',
                                });
                            }
                        }
                    }
                }
            }

            if (cancelled) return;

            const dedupMap = new Map();
            rows.forEach((row) => {
                const key = `${cleanCategory(row.category)}||${String(row.teamName).trim()}||${row.dayKey}||${row.mealType}`;
                const existing = dedupMap.get(key);
                if (!existing) {
                    dedupMap.set(key, row);
                    return;
                }
                if (existing.isPriority === true && row.isPriority !== true) return;
                if (row.isPriority === true && existing.isPriority !== true) {
                    dedupMap.set(key, row);
                    return;
                }
            });
            let dedupedRows = Array.from(dedupMap.values());

            dedupedRows = dedupedRows.filter((row) => {
                const rowTeam = String(row.teamName || '').trim();
                const rowOriginalTeam = String(row.originalTeamName || '').trim();
                const rowCat = cleanCategory(row.category);

                // 🔥 Pôvodná kontrola – row.teamName sa rovná zobrazenému tímu
                if (rowTeam === cleanTeam && rowCat === cleanCat) return true;
                if (cleanTeam.startsWith(cleanCat + ' ')) {
                    const stripped = cleanTeam.substring(cleanCat.length + 1).trim();
                    if (rowTeam === stripped && rowCat === cleanCat) return true;
                }

                // 🔥 NOVÉ: Ak ide o superstructure riadok a pôvodný identifikátor (napr. "U12 D 3E")
                // sa rovná zobrazenému tímu, riadok zobrazíme – aj keď bol namapovaný na iný názov.
                if (rowOriginalTeam && rowCat === cleanCat) {
                    if (rowOriginalTeam === cleanTeam) return true;
                    if (cleanTeam.startsWith(cleanCat + ' ')) {
                        const stripped = cleanTeam.substring(cleanCat.length + 1).trim();
                        if (rowOriginalTeam === stripped) return true;
                    }
                }

                return false;
            });

            if (!cancelled) setCateringRows(dedupedRows);
        };

        computeCateringRows();

        return () => { cancelled = true; };
    }, [teamName, categoryName, tournamentDays, cateringTimes, unitMinutes, cateringAssignments, packagesList, userTeams, teamNameMap, assignmentsBySlot, daySlots, groupsData, allMatchesList, categoriesData]);

    // ============================================================
    // NAČÍTANIE TRANSPORTOV – rovnaká logika ako v transport.js (timelineEvents)
    // ============================================================
    useEffect(() => {
        if (!window.db || !teamName || !categoryName) {
            setTransports([]);
            setTransportsLoading(false);
            return;
        }
    
        let unsubscribe = null;
        let cancelled = false;
        let timeoutId = null;
        let runId = 0;
        let dataReady = null;
    
        const refCache = (window.__transportRefCache = window.__transportRefCache || {});
    
        const cleanCat = cleanCategory(categoryName);
        const cleanTeam = String(teamName).trim();
    
        // --- Pomocné funkcie ---
        const normalizePlaceName = (name) => {
            if (!name) return '';
            return String(name).trim()
                .replace(/^zastávka\s+/i, '')
                .replace(/^zastavka\s+/i, '')
                .replace(/^ubytovanie\s+/i, '')
                .replace(/^ubytovňa\s+/i, '')
                .replace(/^ubytovna\s+/i, '')
                .replace(/^miesto\s+zrazu\s+/i, '')
                .replace(/^miesta\s+zrazu\s+/i, '')
                .trim();
        };
        const normPlace = (s) => normalizePlaceName(String(s || ''));
    
        const formatDateDDMMYYYY = (ts) => {
            if (!ts) return null;
            let d;
            if (typeof ts.toDate === 'function') d = ts.toDate();
            else if (ts instanceof Date) d = ts;
            else d = new Date(ts);
            if (isNaN(d.getTime())) return null;
            return `${String(d.getDate()).padStart(2, '0')}. ${String(d.getMonth() + 1).padStart(2, '0')}. ${d.getFullYear()}`;
        };
    
        const parseWhenRangeToTs = (when) => {
            if (!when) return null;
            const s = String(when);
            const regex = /(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/g;
            const found = [];
            let m;
            while ((m = regex.exec(s)) !== null) {
                const ts = new Date(
                    Number(m[3]), Number(m[2]) - 1, Number(m[1]),
                    m[4] != null ? Number(m[4]) : 0,
                    m[5] != null ? Number(m[5]) : 0,
                    0, 0
                ).getTime();
                if (isFinite(ts)) found.push(ts);
            }
            if (!found.length) return null;
            return { startTs: found[0], endTs: found.length > 1 ? found[1] : found[0] };
        };
    
        const KIND_PRIORITY = { match: 0, transfer: 1, catering: 2 };
    
        const getDayKeyFromTs = (ts) => {
            if (ts == null || !isFinite(ts)) return '';
            const d = new Date(ts);
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        };
    
        const extractDayKeyFromLabel = (label) => {
            const m = /(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/.exec(String(label || ''));
            if (!m) return '';
            return `${m[3]}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
        };
    
        // --- Referenčné dáta (cache medzi re-rendermi) ---
        let placesMap = refCache.placesMap || {};
        let busesMap = refCache.busesMap || {};
        let categoryMatchDurationsById = refCache.durationsById || {};
        let categoryMatchDurationsByName = refCache.durationsByName || {};
        let arrivalTimestamp = refCache.arrivalTimestamp ?? null;
        let firstTournamentDayKey = refCache.firstTournamentDayKey ?? null;
        let lastTournamentDayKey = refCache.lastTournamentDayKey ?? null;
        let teamAccommodation = '';
    
        const computeMatchDurationMs = (cat) => {
            if (!cat) return null;
            const periods = Number(cat.periods ?? 2);
            const periodDuration = Number(cat.periodDuration ?? 20);
            const breakDuration = Number(cat.breakDuration ?? 2);
            const totalMinutes = periods * periodDuration + (periods - 1) * breakDuration;
            if (!isFinite(totalMinutes) || totalMinutes <= 0) return null;
            return totalMinutes * 60 * 1000;
        };
    
        const loadMatchDurations = async () => {
            try {
                const catSnap = await getDoc(doc(window.db, 'settings', 'categories'));
                if (!catSnap.exists()) return;
                const data = catSnap.data() || {};
                const byId = {};
                const byName = {};
                Object.entries(data).forEach(([catId, catData]) => {
                    if (!catData) return;
                    const ms = computeMatchDurationMs(catData);
                    if (ms == null) return;
                    byId[catId] = ms;
                    if (catData.name) byName[String(catData.name).trim()] = ms;
                });
                categoryMatchDurationsById = byId;
                categoryMatchDurationsByName = byName;
                refCache.durationsById = byId;
                refCache.durationsByName = byName;
            } catch (e) {
                console.warn('[transports] categories duration load error:', e);
            }
        };
    
        // 🔥 settings/registration: príchod, prvý a posledný deň turnaja (ako v transport.js)
        const loadRegistration = async () => {
            try {
                const snap = await getDoc(doc(window.db, 'settings', 'registration'));
                if (!snap.exists()) return;
                const data = snap.data() || {};
                const toDate = (ts) => {
                    if (!ts) return null;
                    if (typeof ts.toDate === 'function') return ts.toDate();
                    if (ts instanceof Date) return ts;
                    const d = new Date(ts);
                    return isNaN(d.getTime()) ? null : d;
                };
                const dk = (d) => (d && !isNaN(d.getTime())) ? getDayKeyFromTs(d.getTime()) : null;
                const arr = toDate(data.arrivalDate);
                arrivalTimestamp = arr && !isNaN(arr.getTime()) ? arr.getTime() : null;
                firstTournamentDayKey = dk(toDate(data.tournamentStart));
                lastTournamentDayKey = dk(toDate(data.tournamentEnd));
                refCache.arrivalTimestamp = arrivalTimestamp;
                refCache.firstTournamentDayKey = firstTournamentDayKey;
                refCache.lastTournamentDayKey = lastTournamentDayKey;
            } catch (e) {
                console.warn('[transports] registration load error:', e);
            }
        };
    
        const loadPlacesAndBuses = async () => {
            try {
                const placesSnap = await getDocs(collection(window.db, 'places'));
                const mapP = {};
                placesSnap.forEach((d) => {
                    const data = d.data() || {};
                    mapP[d.id] = data.name || '';
                });
                placesMap = mapP;
                refCache.placesMap = mapP;
            } catch (e) {
                console.warn('[transports] places load error:', e);
            }
            try {
                const busesSnap = await getDocs(collection(window.db, 'transport'));
                const mapB = {};
                busesSnap.forEach((d) => {
                    const data = d.data() || {};
                    if (data.type === 'bus') {
                        const num = Number(data.number);
                        mapB[d.id] = data.name || (isFinite(num) ? `Bus ${num}` : 'Bus');
                    }
                });
                busesMap = mapB;
                if (Object.keys(mapB).length > 0) refCache.busesMap = mapB;
            } catch (e) {
                console.warn('[transports] buses load error:', e);
            }
        };
    
        const resolvePlaceNameById = (placeId) => {
            if (!placeId) return '';
            return placesMap[String(placeId)] || String(placeId);
        };
    
        const resolvePlaceIdByName = (placeName) => {
            if (!placeName) return null;
            const raw = String(placeName).trim();
            if (placesMap[raw]) return raw;
            const norm = normalizePlaceName(raw);
            const found = Object.entries(placesMap).find(([, name]) => normalizePlaceName(name) === norm);
            return found ? found[0] : null;
        };
    
        // 🔥 Rovnaké mapovanie názvu tímu ako v transport.js
        const resolveTeamNameForDisplay = async (identifier) => {
            if (!identifier) return identifier;
            const original = String(identifier).trim();
            let intermediate = original;
            try {
                if (window.teamManager && typeof window.teamManager.getTeamNameByDisplayIdSync === 'function') {
                    const syncRes = window.teamManager.getTeamNameByDisplayIdSync(original);
                    if (syncRes && String(syncRes).trim() !== '' && String(syncRes).trim() !== 'null') {
                        intermediate = String(syncRes).trim();
                    }
                }
            } catch (e) {}
            try {
                if (window.matchTracker && typeof window.matchTracker.getTeamNameByDisplayId === 'function') {
                    const asyncRes = await window.matchTracker.getTeamNameByDisplayId(intermediate);
                    if (
                        asyncRes &&
                        String(asyncRes).trim() !== '' &&
                        String(asyncRes).trim() !== 'null' &&
                        String(asyncRes).trim() !== intermediate
                    ) {
                        return String(asyncRes).trim();
                    }
                }
            } catch (e) {}
            return intermediate;
        };
    
        const loadTeamAccommodation = async (cat, teamNameRaw) => {
            const catClean = cleanCategory(cat);
            const teamClean = String(teamNameRaw || '').trim();
            try {
                const usersSnap = await getDocs(collection(window.db, 'users'));
                for (const userDoc of usersSnap.docs) {
                    const ud = userDoc.data() || {};
                    const teamsObj = ud.teams;
                    if (!teamsObj || typeof teamsObj !== 'object') continue;
                    for (const [categoryKey, arr] of Object.entries(teamsObj)) {
                        if (cleanCategory(categoryKey) !== catClean) continue;
                        if (!Array.isArray(arr)) continue;
                        for (const t of arr) {
                            const tName = String(t.teamName || '').trim();
                            if (tName !== teamClean && tName !== removeSuffix(teamClean)) continue;
                            const accomType = String(t.accommodation?.type || '').trim();
                            const accomName = String(t.accommodation?.name || '').trim();
                            const hasAccom = accomType !== '' && accomType.toLowerCase() !== 'bez ubytovania';
                            if (hasAccom && accomName) return accomName;
                            return '';
                        }
                    }
                }
            } catch (e) {
                console.warn('[transports] accommodation load error:', e);
            }
            return '';
        };
    
        // ============================================================
        // Pomocné funkcie na časy legov (kópia z transport.js)
        // ============================================================
        const getWalkingSegmentDisplayRange = (parent, segmentIndex) => {
            if (!parent || !Array.isArray(parent.segments)) return null;
            const segments = parent.segments;
            const currentSegment = segments[segmentIndex];
            if (!currentSegment || currentSegment.isWalking !== true) return null;
    
            const parentRange = parseWhenRangeToTs(parent.when);
    
            let previousBusIndex = -1;
            let previousBusEndTs = null;
            for (let i = segmentIndex - 1; i >= 0; i--) {
                const segment = segments[i];
                if (!segment || segment.isWalking === true) continue;
                if (segment.endTs != null) { previousBusIndex = i; previousBusEndTs = segment.endTs; break; }
                if (segment.startTs != null) { previousBusIndex = i; previousBusEndTs = segment.startTs; break; }
            }
    
            let nextBusIndex = segments.length;
            let nextBusStartTs = null;
            for (let i = segmentIndex + 1; i < segments.length; i++) {
                const segment = segments[i];
                if (!segment || segment.isWalking === true) continue;
                if (segment.startTs != null) { nextBusIndex = i; nextBusStartTs = segment.startTs; break; }
                if (segment.endTs != null) { nextBusIndex = i; nextBusStartTs = segment.endTs; break; }
            }
    
            const intervalStartTs = previousBusEndTs != null ? previousBusEndTs : (parentRange?.startTs ?? null);
            const intervalEndTs = nextBusStartTs != null ? nextBusStartTs : (parentRange?.endTs ?? null);
    
            if (intervalStartTs == null || intervalEndTs == null || intervalEndTs <= intervalStartTs) return null;
    
            const walkingIndexes = [];
            for (let i = previousBusIndex + 1; i < nextBusIndex; i++) {
                if (segments[i] && segments[i].isWalking === true) walkingIndexes.push(i);
            }
    
            const walkingCount = walkingIndexes.length || 1;
            const walkingPosition = Math.max(0, walkingIndexes.indexOf(segmentIndex));
            const partDuration = (intervalEndTs - intervalStartTs) / walkingCount;
    
            const displayStartTs = intervalStartTs + walkingPosition * partDuration;
            const displayEndTs = walkingPosition === walkingCount - 1
                ? intervalEndTs
                : displayStartTs + partDuration;
    
            return { startTs: displayStartTs, endTs: displayEndTs };
        };
    
        const getUnassignedSegmentDisplayRange = (parent, segmentIndex, routeIds, parentSegments) => {
            if (!parent) return null;
            const parentRange = parseWhenRangeToTs(parent.when);
            if (!parentRange || parentRange.startTs == null || parentRange.endTs == null) return null;
            if (parentRange.endTs <= parentRange.startTs) return null;
    
            const unassignedIndexes = [];
            for (let i = 0; i < routeIds.length - 1; i++) {
                const fromId = routeIds[i];
                const toId = routeIds[i + 1];
                if (fromId === toId) continue;
                const seg = parentSegments.find((s) => s && s.fromId === fromId && s.toId === toId) || null;
                const isWalking = !!(seg && seg.isWalking === true);
                const hasTimes = !!(seg && seg.startTs != null && seg.endTs != null && seg.endTs > seg.startTs);
                if (!isWalking && !hasTimes) unassignedIndexes.push(i);
            }
    
            if (unassignedIndexes.length === 0) return null;
            const position = unassignedIndexes.indexOf(segmentIndex);
            if (position === -1) return null;
    
            const count = unassignedIndexes.length;
            const isOnlySegment = (routeIds.length - 1) === 1;
            if (count === 1 && isOnlySegment) {
                return { startTs: parentRange.startTs, endTs: parentRange.endTs };
            }
    
            const partDuration = (parentRange.endTs - parentRange.startTs) / count;
            const displayStartTs = parentRange.startTs + position * partDuration;
            return { startTs: displayStartTs, endTs: displayStartTs + partDuration };
        };
    
        // ============================================================
        // applyImpliedWalkingTimesFromEvents (kópia z transport.js)
        // ============================================================
        const applyImpliedWalkingTimesFromEvents = (events) => {
            if (!Array.isArray(events) || events.length < 2) return events;
    
            const getEventStartEndTs = (ev) => {
                if (!ev) return null;
                if (ev.kind === 'match') {
                    const s = ev.startTs != null && isFinite(ev.startTs)
                        ? ev.startTs
                        : (ev.ts != null && isFinite(ev.ts) ? ev.ts : null);
                    if (s == null) return null;
                    const e = ev.endTs != null && isFinite(ev.endTs) && ev.endTs > s ? ev.endTs : s;
                    return { startTs: s, endTs: e };
                }
                if (ev.kind === 'catering') {
                    const m = /(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})/.exec(String(ev.label || ''));
                    const baseTs = ev.ts != null && isFinite(ev.ts) ? ev.ts : null;
                    if (m && baseTs != null) {
                        const d = new Date(baseTs);
                        const startTs = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Number(m[1]), Number(m[2]), 0, 0).getTime();
                        const endTs = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Number(m[3]), Number(m[4]), 0, 0).getTime();
                        return { startTs, endTs };
                    }
                    return baseTs != null ? { startTs: baseTs, endTs: baseTs } : null;
                }
                if (ev.kind === 'transfer') {
                    const legs = Array.isArray(ev.legs) ? ev.legs : [];
                    let s = null, e = null;
                    for (const leg of legs) {
                        if (leg.startTs != null && isFinite(leg.startTs)) s = s == null ? leg.startTs : Math.min(s, leg.startTs);
                        if (leg.endTs != null && isFinite(leg.endTs)) e = e == null ? leg.endTs : Math.max(e, leg.endTs);
                    }
                    if (s == null && ev.startTs != null && isFinite(ev.startTs)) s = ev.startTs;
                    if (s == null && ev.ts != null && isFinite(ev.ts)) s = ev.ts;
                    if (e == null && ev.endTs != null && isFinite(ev.endTs)) e = ev.endTs;
                    if (e == null) e = s;
                    if (s == null && e == null) return null;
                    return { startTs: s ?? e, endTs: e ?? s };
                }
                return null;
            };
    
            const getEventPlaces = (ev) => {
                if (!ev) return { from: null, to: null };
                if (ev.kind === 'match') {
                    const parts = String(ev.label || '').split('|').map((p) => p.trim());
                    const place = parts[1] || null;
                    return { from: place, to: place };
                }
                if (ev.kind === 'catering') {
                    const parts = String(ev.label || '').split('|').map((p) => p.trim());
                    const place = parts[2] || null;
                    return { from: place, to: place };
                }
                if (ev.kind === 'transfer') {
                    const legs = ev.legs || [];
                    const from = legs[0]?.fromName || ev.fromName || null;
                    const to = legs[legs.length - 1]?.toName || ev.toName || null;
                    return { from, to };
                }
                return { from: null, to: null };
            };
    
            const isWalkingTransferWithoutTime = (ev) => {
                if (!ev || ev.kind !== 'transfer') return false;
                const legs = ev.legs || [];
                if (legs.length === 0) return Boolean(ev.isWalking) && !ev.startTs && !ev.endTs;
                const allWalking = legs.every((l) => l.isWalking === true);
                const hasAnyTime = legs.some((l) => l.startTs != null && l.endTs != null && l.endTs > l.startTs);
                return allWalking && !hasAnyTime;
            };
    
            const getEffectiveDayKey = (ev) => {
                if (ev.dayKey) return String(ev.dayKey);
                const range = getEventStartEndTs(ev);
                if (range?.startTs != null && isFinite(range.startTs)) return getDayKeyFromTs(range.startTs);
                const fromLabel = extractDayKeyFromLabel(ev.label);
                if (fromLabel) return fromLabel;
                if (ev.when) {
                    const fromWhen = extractDayKeyFromLabel(ev.when);
                    if (fromWhen) return fromWhen;
                }
                return '';
            };
    
            const isFirstTournamentDay = (dk) => {
                if (firstTournamentDayKey && dk) return dk === firstTournamentDayKey;
                if (arrivalTimestamp && dk) return dk === getDayKeyFromTs(arrivalTimestamp);
                return false;
            };
    
            const getArrivalStartTsForDay = (dk, fallbackEndTs) => {
                if (!arrivalTimestamp || !isFinite(arrivalTimestamp) || !isFirstTournamentDay(dk)) return null;
                const arrDate = new Date(arrivalTimestamp);
                const baseDate = fallbackEndTs ? new Date(fallbackEndTs) : arrDate;
                return new Date(
                    baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(),
                    arrDate.getHours(), arrDate.getMinutes(), 0, 0
                ).getTime();
            };
    
            const buildUpdatedWalkingTransfer = (ev, startTs, endTs, dayKeyStr) => {
                const { from: walkFrom, to: walkTo } = getEventPlaces(ev);
                const startTimeStr = formatTimeOnly(startTs);
                const endTimeStr = formatTimeOnly(endTs);
                const timeRangeStr = `${startTimeStr} – ${endTimeStr}`;
                const dateStr = formatDateDDMMYYYY(startTs) || '';
                const catStr = ev.category || '-';
    
                const updatedLegs = (ev.legs && ev.legs.length > 0)
                    ? ev.legs.map((l) => ({
                        ...l,
                        startTs,
                        endTs,
                        startTime: startTimeStr,
                        endTime: endTimeStr,
                        timeLabel: timeRangeStr,
                        hasTimes: true,
                    }))
                    : [{
                        fromName: walkFrom,
                        toName: walkTo,
                        isWalking: true,
                        busName: null,
                        startTs,
                        endTs,
                        startTime: startTimeStr,
                        endTime: endTimeStr,
                        timeLabel: timeRangeStr,
                        hasTimes: true,
                    }];
    
                return {
                    ...ev,
                    ts: startTs,
                    startTs,
                    endTs,
                    sortTs: startTs,
                    dayKey: dayKeyStr || ev.dayKey || null,
                    timeLabel: timeRangeStr,
                    hasRealTimes: true,
                    isWalking: true,
                    busName: null,
                    title: `${walkFrom} → ${walkTo}`,
                    fromName: walkFrom,
                    toName: walkTo,
                    legs: updatedLegs,
                    label: `🚌 PRESUN PEŠI ${dateStr ? `${dateStr} ` : ''}${timeRangeStr} | ${walkFrom} → ${walkTo} | ${catStr}`,
                };
            };
    
            const sorted = events.slice().sort((a, b) => {
                const aTs = a.ts != null && isFinite(a.ts) ? a.ts : Number.POSITIVE_INFINITY;
                const bTs = b.ts != null && isFinite(b.ts) ? b.ts : Number.POSITIVE_INFINITY;
                if (aTs !== bTs) return aTs - bTs;
                return (KIND_PRIORITY[a.kind] ?? 9) - (KIND_PRIORITY[b.kind] ?? 9);
            });
    
            const accommodationName = teamAccommodation || 'bez ubytovania';
            const isWithoutAccommodation = !accommodationName || accommodationName === 'bez ubytovania';
    
            const usedWalkingIndexes = new Set();
            const assignments = new Map();
    
            if (isWithoutAccommodation) {
                const timedByDay = new Map();
                sorted.forEach((ev, idx) => {
                    if (isWalkingTransferWithoutTime(ev)) return;
                    const range = getEventStartEndTs(ev);
                    if (!range || range.startTs == null || range.endTs == null) return;
                    const dk = getEffectiveDayKey(ev) || getDayKeyFromTs(range.startTs);
                    if (!dk) return;
                    if (!timedByDay.has(dk)) timedByDay.set(dk, []);
                    timedByDay.get(dk).push({ ev, idx, range, places: getEventPlaces(ev) });
                });
    
                timedByDay.forEach((dayTimed, dk) => {
                    dayTimed.sort((a, b) => a.range.startTs - b.range.startTs || a.range.endTs - b.range.endTs);
                    const firstItem = dayTimed[0];
                    const lastItem = dayTimed[dayTimed.length - 1];
    
                    if (firstItem) {
                        const firstPlace = normPlace(firstItem.places.from || firstItem.places.to);
                        const startWalkIdx = sorted.findIndex((cand, k) => {
                            if (usedWalkingIndexes.has(k) || !isWalkingTransferWithoutTime(cand)) return false;
                            const candDk = getEffectiveDayKey(cand);
                            if (candDk && candDk !== dk) return false;
                            const { from: wFrom, to: wTo } = getEventPlaces(cand);
                            const nFrom = normPlace(wFrom);
                            const nTo = normPlace(wTo);
                            if (!nFrom || !nTo || nFrom === nTo) return false;
                            return Boolean(nFrom) && nTo === firstPlace;
                        });
    
                        if (startWalkIdx !== -1) {
                            const endTs = firstItem.range.startTs;
                            const arrivalStartTs = getArrivalStartTsForDay(dk, endTs);
                            const dObj = new Date(endTs);
                            const startTs = arrivalStartTs != null && arrivalStartTs < endTs
                                ? arrivalStartTs
                                : new Date(dObj.getFullYear(), dObj.getMonth(), dObj.getDate(), 0, 0, 0, 0).getTime();
                            if (endTs > startTs) {
                                usedWalkingIndexes.add(startWalkIdx);
                                assignments.set(startWalkIdx, { startTs, endTs, dayKey: dk });
                            }
                        }
                    }
    
                    if (lastItem) {
                        const lastPlace = normPlace(lastItem.places.to || lastItem.places.from);
                        const endWalkIdx = sorted.findIndex((cand, k) => {
                            if (usedWalkingIndexes.has(k) || !isWalkingTransferWithoutTime(cand)) return false;
                            const candDk = getEffectiveDayKey(cand);
                            if (candDk && candDk !== dk) return false;
                            const { from: wFrom, to: wTo } = getEventPlaces(cand);
                            const nFrom = normPlace(wFrom);
                            const nTo = normPlace(wTo);
                            if (!nFrom || !nTo || nFrom === nTo) return false;
                            return nFrom === lastPlace && Boolean(nTo);
                        });
    
                        if (endWalkIdx !== -1) {
                            const startTs = lastItem.range.endTs;
                            const dObj = new Date(startTs);
                            const endOfDayTs = new Date(dObj.getFullYear(), dObj.getMonth(), dObj.getDate(), 23, 59, 0, 0).getTime();
                            if (endOfDayTs > startTs) {
                                usedWalkingIndexes.add(endWalkIdx);
                                assignments.set(endWalkIdx, { startTs, endTs: endOfDayTs, dayKey: dk });
                            }
                        }
                    }
                });
            }
    
            for (let i = 0; i < sorted.length; i++) {
                const first = sorted[i];
                if (isWalkingTransferWithoutTime(first)) continue;
                const firstRange = getEventStartEndTs(first);
                if (!firstRange || firstRange.endTs == null) continue;
                const firstPlaces = getEventPlaces(first);
                const firstPlace = normPlace(firstPlaces.to || firstPlaces.from);
                if (!firstPlace) continue;
    
                let hasLaterEventOnSamePlace = false;
                for (let k = i + 1; k < sorted.length; k++) {
                    const later = sorted[k];
                    if (isWalkingTransferWithoutTime(later)) continue;
                    const laterRange = getEventStartEndTs(later);
                    if (!laterRange || laterRange.startTs == null) continue;
                    const laterPlaces = getEventPlaces(later);
                    const laterPlace = normPlace(laterPlaces.from || laterPlaces.to);
                    if (laterPlace === firstPlace && laterRange.endTs > firstRange.endTs) {
                        hasLaterEventOnSamePlace = true;
                        break;
                    }
                    if (laterPlace && laterPlace !== firstPlace) break;
                }
                if (hasLaterEventOnSamePlace) continue;
    
                for (let j = i + 1; j < sorted.length; j++) {
                    const second = sorted[j];
                    if (isWalkingTransferWithoutTime(second)) continue;
                    const secondRange = getEventStartEndTs(second);
                    if (!secondRange || secondRange.startTs == null) continue;
                    if (!(secondRange.startTs > firstRange.endTs)) continue;
    
                    const secondPlaces = getEventPlaces(second);
                    const secondPlace = normPlace(secondPlaces.from || secondPlaces.to);
                    if (!secondPlace || firstPlace === secondPlace) continue;
    
                    const gapDayKey = getEffectiveDayKey(first) || getEffectiveDayKey(second) || getDayKeyFromTs(firstRange.endTs);
                    const accommodationNorm = isWithoutAccommodation ? '' : normPlace(accommodationName);
    
                    const walkIdx = sorted.findIndex((cand, k) => {
                        if (usedWalkingIndexes.has(k)) return false;
                        if (!isWalkingTransferWithoutTime(cand)) return false;
                        const { from: wFrom, to: wTo } = getEventPlaces(cand);
                        const nFrom = normPlace(wFrom);
                        const nTo = normPlace(wTo);
                        if (!nFrom || !nTo || nFrom === nTo) return false;
                        if (nTo !== secondPlace) return false;
                        if (!isWithoutAccommodation) {
                            if (!accommodationNorm || nFrom !== accommodationNorm) return false;
                        } else {
                            if (nFrom !== firstPlace) return false;
                        }
                        return true;
                    });
    
                    if (walkIdx !== -1) {
                        usedWalkingIndexes.add(walkIdx);
                        assignments.set(walkIdx, {
                            startTs: firstRange.endTs,
                            endTs: secondRange.startTs,
                            dayKey: gapDayKey,
                        });
                    }
                    break;
                }
            }
    
            return sorted
                .map((ev, origIdx) => {
                    const assigned = assignments.get(origIdx);
                    if (!assigned) return ev;
                    return buildUpdatedWalkingTransfer(ev, assigned.startTs, assigned.endTs, assigned.dayKey);
                })
                .sort((a, b) => {
                    const aTs = a.ts != null && isFinite(a.ts) ? a.ts : Number.POSITIVE_INFINITY;
                    const bTs = b.ts != null && isFinite(b.ts) ? b.ts : Number.POSITIVE_INFINITY;
                    if (aTs !== bTs) return aTs - bTs;
                    return (KIND_PRIORITY[a.kind] ?? 9) - (KIND_PRIORITY[b.kind] ?? 9);
                });
        };
    
        // ============================================================
        // filterLastDayTransfersBeforeFirstAnchor (kópia z transport.js, pre jeden tím)
        // ============================================================
        const filterLastDayTransfersBeforeFirstAnchor = (anchorsList, transfersList) => {
            const hasAccom = teamAccommodation && teamAccommodation !== 'bez ubytovania';
            const normAccom = hasAccom ? normPlace(teamAccommodation) : '';
    
            const getEvDayKey = (ev) => {
                if (ev?.dayKey) return String(ev.dayKey);
                const ts = ev?.ts ?? ev?.sortTs ?? ev?.startTs;
                if (ts != null && isFinite(ts)) return getDayKeyFromTs(ts);
                return extractDayKeyFromLabel(ev?.label);
            };
            const getEvStartTs = (ev) => {
                const ts = ev?.ts ?? ev?.sortTs ?? ev?.startTs;
                return ts != null && isFinite(ts) ? ts : Number.POSITIVE_INFINITY;
            };
    
            const allEvs = [...anchorsList, ...transfersList];
            const lastDayKey = lastTournamentDayKey ||
                allEvs.reduce((maxDk, ev) => {
                    const dk = getEvDayKey(ev);
                    return dk && (!maxDk || dk > maxDk) ? dk : maxDk;
                }, '');
    
            const firstAnchorInLastDay = lastDayKey
                ? anchorsList
                    .filter((ev) => getEvDayKey(ev) === lastDayKey && isFinite(getEvStartTs(ev)))
                    .sort((a, b) => getEvStartTs(a) - getEvStartTs(b))[0] || null
                : null;
    
            if (!hasAccom || !lastDayKey || !firstAnchorInLastDay) return transfersList;
    
            const firstAnchorTs = getEvStartTs(firstAnchorInLastDay);
    
            return transfersList.filter((ev) => {
                if (getEvDayKey(ev) !== lastDayKey) return true;
                if (!(getEvStartTs(ev) < firstAnchorTs)) return true;
                const fromPlace = ev.legs?.[0]?.fromName || ev.fromName || '';
                return normPlace(fromPlace) === normAccom;
            });
        };
    
        // ============================================================
        // Zostavenie jedného presunu (parent) z trasy – ako timelineEvents v transport.js
        // ============================================================
        const buildTransferEvent = (parent) => {
            const stopsIds = Array.isArray(parent.intermediateStopIds) ? parent.intermediateStopIds.filter(Boolean) : [];
            const parentSegments = Array.isArray(parent.segments) ? parent.segments : [];
            const parentWhenRange = parseWhenRangeToTs(parent.when);
    
            const routeIdsRaw = [parent.fromId, ...stopsIds, parent.toId].filter(Boolean);
            const routeIds = [];
            routeIdsRaw.forEach((id) => {
                if (routeIds.length === 0 || routeIds[routeIds.length - 1] !== id) routeIds.push(id);
            });
            if (routeIds.length < 2) return null;
    
            const legs = [];
            let startTs = null, endTs = null;
            let hasRealTimes = false;
            let busName = null;
    
            for (let i = 0; i < routeIds.length - 1; i++) {
                const fromId = routeIds[i];
                const toId = routeIds[i + 1];
                if (fromId === toId) continue;
    
                const seg = parentSegments.find((s) => s && s.fromId === fromId && s.toId === toId) || null;
                const legWalking = !!(seg && seg.isWalking === true);
                const legHasTimes = !!(seg && seg.startTs != null && seg.endTs != null && seg.endTs > seg.startTs);
    
                let legStartTs = null, legEndTs = null;
                if (legWalking) {
                    const walkingRange = getWalkingSegmentDisplayRange(parent, i);
                    if (walkingRange) {
                        legStartTs = walkingRange.startTs;
                        legEndTs = walkingRange.endTs;
                    } else if (seg?.startTs != null) {
                        legStartTs = seg.startTs;
                        legEndTs = seg.endTs != null ? seg.endTs : seg.startTs + 60 * 1000;
                    }
                } else if (legHasTimes) {
                    legStartTs = seg.startTs;
                    legEndTs = seg.endTs;
                } else {
                    const unassignedRange = getUnassignedSegmentDisplayRange(parent, i, routeIds, parentSegments);
                    if (unassignedRange) {
                        legStartTs = unassignedRange.startTs;
                        legEndTs = unassignedRange.endTs;
                    }
                }
    
                const legBusId = seg?.busId ? String(seg.busId) : null;
                const legBusName = legBusId ? (busesMap[legBusId] || `Bus ${legBusId}`) : null;
    
                if (legStartTs != null && (startTs == null || legStartTs < startTs)) startTs = legStartTs;
                if (legEndTs != null && (endTs == null || legEndTs > endTs)) endTs = legEndTs;
                if (legHasTimes) hasRealTimes = true;
                if (!busName && legBusId) busName = legBusName;
    
                legs.push({
                    fromName: resolvePlaceNameById(fromId),
                    toName: resolvePlaceNameById(toId),
                    isWalking: legWalking,
                    busName: legBusName,
                    startTime: legStartTs != null ? formatTimeOnly(legStartTs) : '',
                    endTime: legEndTs != null ? formatTimeOnly(legEndTs) : '',
                    startTs: legStartTs,
                    endTs: legEndTs,
                    hasTimes: legHasTimes,
                });
            }
    
            if (legs.length === 0) return null;
    
            const overallIsWalking = legs.every((l) => l.isWalking);
            if (overallIsWalking && startTs != null && endTs == null) endTs = startTs + 60 * 1000;
    
            let dayKey = parent.dayKey || null;
            if (!dayKey && startTs != null) dayKey = getDayKeyFromTs(startTs);
            if (!dayKey && parentWhenRange) dayKey = getDayKeyFromTs(parentWhenRange.startTs);
    
            const fromName = resolvePlaceNameById(routeIds[0]);
            const toName = resolvePlaceNameById(routeIds[routeIds.length - 1]);
            const sortTs = startTs != null ? startTs : (parentWhenRange?.startTs ?? Number.POSITIVE_INFINITY);
    
            return {
                kind: 'transfer',
                key: parent.key,
                dayKey,
                sortTs,
                ts: sortTs,
                startTs,
                endTs,
                category: cleanCat,
                teamName: cleanTeam,
                fromName,
                toName,
                busName,
                isWalking: overallIsWalking,
                hasRealTimes,
                title: `${fromName} → ${toName}`,
                label: `🚌 PRESUN ${formatDateDDMMYYYY(sortTs) || ''} ${formatTimeOnly(sortTs)} | ${fromName} → ${toName} | ${cleanCat}`,
                legs,
            };
        };
    
        // 🔥 Z dokumentu transportTravelTimes zostaví parent presuny (rovnaký tvar ako savedTransfers v transport.js)
        const buildParentTransfers = (transfersObj) => {
            return Object.entries(transfersObj || {}).map(([key, v]) => {
                if (!v) return null;
                return {
                    key,
                    _parentKey: v._parentKey,
                    category: v.category || '',
                    categoryId: v.categoryId || null,
                    teamName: v.teamName || null,
                    when: v.when || '',
                    fromId: v.fromId || resolvePlaceIdByName(v.fromLocation),
                    toId: v.toId || resolvePlaceIdByName(v.toLocation),
                    dayKey: v.dayKey || null,
                    isWalking: v.isWalking === true,
                    intermediateStopIds: Array.isArray(v.intermediateStopIds)
                        ? v.intermediateStopIds
                        : (Array.isArray(v.intermediateStops)
                            ? v.intermediateStops.map(resolvePlaceIdByName).filter(Boolean)
                            : []),
                    segments: (v.segments || []).map((s) => ({
                        ...s,
                        fromId: s.fromId || resolvePlaceIdByName(s.from),
                        toId: s.toId || resolvePlaceIdByName(s.to),
                    })),
                };
            }).filter(Boolean);
        };
    
        // --- Spracovanie transferov ---
        const processTransfers = async (transfersObj) => {
            if (cancelled) return;
            const myRun = ++runId;
    
            if (dataReady) await dataReady;
            if (cancelled || myRun !== runId) return;
    
            teamAccommodation = await loadTeamAccommodation(categoryName, teamName);
            if (cancelled || myRun !== runId) return;
    
            const hasAccom = teamAccommodation && teamAccommodation !== 'bez ubytovania';
    
            // --- Zápasy a stravovanie tohto tímu (kotvy) ---
            const allMatches = (matches || []).map((m) => {
                let dateObj = null;
                try { if (m.scheduledTime) dateObj = m.scheduledTime.toDate(); } catch (e) {}
                if (!dateObj) return null;
                const place = hallNames[m.hallId] || m.hallName || '-';
                const startTs = dateObj.getTime();
                let durationMs = null;
                if (m.categoryId && categoryMatchDurationsById[m.categoryId] != null) {
                    durationMs = categoryMatchDurationsById[m.categoryId];
                } else {
                    const catName = String(m.categoryName || m.category || '').trim();
                    if (catName && categoryMatchDurationsByName[catName] != null) {
                        durationMs = categoryMatchDurationsByName[catName];
                    }
                }
                const endTs = durationMs != null ? startTs + durationMs : startTs + 60 * 60 * 1000;
                return {
                    kind: 'match',
                    teamName: cleanTeam,
                    category: cleanCat,
                    ts: startTs,
                    endTs,
                    dayKey: getDayKeyFromTs(startTs),
                    label: `🏐 ZÁPAS ${formatDateDDMMYYYY(dateObj)} ${formatTimeOnly(startTs)} | ${place} | ${cleanCat}`,
                    match: m,
                    place,
                };
            }).filter(Boolean);
    
            const allCatering = (cateringRows || []).map((row) => {
                if (!row.dateObj || !row.placeName) return null;
                const [hh, mm] = String(row.slotFrom || '0:0').split(':').map((x) => parseInt(x, 10));
                const [eh, em] = String(row.slotTo || '0:0').split(':').map((x) => parseInt(x, 10));
                const base = new Date(row.dateObj);
                const start = new Date(base.getFullYear(), base.getMonth(), base.getDate(), hh || 0, mm || 0).getTime();
                const end = new Date(base.getFullYear(), base.getMonth(), base.getDate(), eh || 0, em || 0).getTime();
                return {
                    kind: 'catering',
                    teamName: cleanTeam,
                    category: cleanCat,
                    ts: start,
                    endTs: end > start ? end : start,
                    dayKey: getDayKeyFromTs(start),
                    label: `🍽️ STRAVOVANIE ${formatDateDDMMYYYY(start)} ${formatTimeOnly(start)} – ${formatTimeOnly(end)} | ${row.mealTypeLabel} | ${row.placeName} | ${cleanCat}`,
                    row,
                    place: row.placeName,
                };
            }).filter(Boolean);
    
            const anchors = [...allMatches, ...allCatering];
    
            // --- Presuny tohto tímu ---
            const rawTransferEvents = [];
            for (const parent of buildParentTransfers(transfersObj)) {
                if (parent._parentKey && parent._parentKey !== parent.key) continue;
                if (cleanCategory(parent.category) !== cleanCat) continue;
    
                const rawTeamName = String(parent.teamName || '').trim();
                if (!rawTeamName) continue;
    
                const direct = rawTeamName === cleanTeam || rawTeamName === removeSuffix(cleanTeam);
                if (!direct) {
                    const mapped = await resolveTeamNameForDisplay(rawTeamName);
                    if (cancelled || myRun !== runId) return;
                    if (String(mapped || '').trim() !== cleanTeam) continue;
                }
    
                const ev = buildTransferEvent(parent);
                if (ev) rawTransferEvents.push(ev);
            }
    
            // 🔥 Pred prvou udalosťou dňa ostane len PRVÝ relevantný presun (celý),
            //    ostatné presuny pred ňou sa zahodia (ako v transport.js)
            const getPlaceFromAnchor = (ev) => {
                const parts = String(ev?.label || '').split('|').map((s) => s.trim());
                if (ev.kind === 'match') return parts[1] || null;
                if (ev.kind === 'catering') return parts[2] || null;
                return null;
            };
    
            const isTransferRelevantForFirstEvent = (legs, accommodationName, firstEventPlaceName) => {
                if (!Array.isArray(legs) || legs.length === 0) return false;
                const firstFrom = legs[0]?.fromName;
                const lastTo = legs[legs.length - 1]?.toName;
                if (!firstFrom || !lastTo) return false;
                const startOk = accommodationName
                    ? normPlace(firstFrom) === normPlace(accommodationName)
                    : true;
                const endOk = firstEventPlaceName
                    ? normPlace(lastTo) === normPlace(firstEventPlaceName)
                    : true;
                return startOk && endOk;
            };
    
            const byDay = new Map();
            for (const ev of rawTransferEvents) {
                const dk = ev.dayKey || '';
                if (!byDay.has(dk)) byDay.set(dk, []);
                byDay.get(dk).push(ev);
            }
    
            const filteredTransfers = [];
            for (const [dk, events] of byDay.entries()) {
                const firstEvent = anchors
                    .filter((a) => a.ts != null && isFinite(a.ts) && getDayKeyFromTs(a.ts) === dk)
                    .sort((a, b) => a.ts - b.ts)[0] || null;
                const firstEventPlace = firstEvent ? getPlaceFromAnchor(firstEvent) : null;
    
                if (!firstEvent && !hasAccom) {
                    filteredTransfers.push(...events);
                    continue;
                }
    
                const firstEventTs = firstEvent?.ts ?? Number.POSITIVE_INFINITY;
                const beforeFirst = [];
                const afterFirst = [];
                for (const ev of events) {
                    if (ev.sortTs < firstEventTs) beforeFirst.push(ev);
                    else afterFirst.push(ev);
                }
    
                if (beforeFirst.length <= 1) {
                    filteredTransfers.push(...events);
                    continue;
                }
    
                const matching = beforeFirst.filter((ev) =>
                    isTransferRelevantForFirstEvent(ev.legs, hasAccom ? teamAccommodation : null, firstEventPlace)
                );
    
                if (matching.length > 0) {
                    matching.sort((a, b) => a.sortTs - b.sortTs);
                    filteredTransfers.push(matching[0], ...afterFirst);
                } else {
                    filteredTransfers.push(...events);
                }
            }
    
            // 🔥 Doplnenie časov peších presunov (príchod, medzery medzi udalosťami)
            const resolved = applyImpliedWalkingTimesFromEvents([...anchors, ...filteredTransfers]);
            const updatedTransfers = resolved
                .filter((ev) => ev.kind === 'transfer')
                .map((ev) => ({
                    ...ev,
                    ts: ev.sortTs != null && isFinite(ev.sortTs) ? ev.sortTs : (ev.ts ?? Number.POSITIVE_INFINITY),
                }));
    
            // 🔥 Posledný deň: presuny pred prvou udalosťou musia začínať na ubytovaní
            const finalTransfers = filterLastDayTransfersBeforeFirstAnchor(anchors, updatedTransfers);

            // 🔥 Presun sa zobrazí LEN ak začína na mieste, kde skončila predchádzajúca udalosť
            //    (zápas/stravovanie) v ten istý deň, alebo na mieste, kde skončil iný už povolený presun
            //    (reťazenie presunov). Presuny pred prvou udalosťou dňa sa ponechávajú
            //    (tie rieši filter vyššie).
            const anchorsSorted = anchors
                .filter((a) => a.ts != null && isFinite(a.ts))
                .slice()
                .sort((a, b) => a.ts - b.ts);
            
            const getAnchorPlace = (a) => {
                const parts = String(a?.label || '').split('|').map((s) => s.trim());
                if (a.kind === 'match') return parts[1] || null;
                if (a.kind === 'catering') return parts[2] || null;
                return null;
            };
            
            const getEvStart = (ev) =>
                ev.startTs != null && isFinite(ev.startTs) ? ev.startTs : ev.sortTs;
            const getEvEnd = (ev) => {
                const s = getEvStart(ev);
                return ev.endTs != null && isFinite(ev.endTs) ? ev.endTs : s;
            };
            
            const transfersBetweenAnchorsOk = [];
            const sortedFinalTransfers = finalTransfers.slice().sort((a, b) => {
                const as = getEvStart(a), bs = getEvStart(b);
                return (as ?? Infinity) - (bs ?? Infinity);
            });
            
            for (const ev of sortedFinalTransfers) {
                const evStart = getEvStart(ev);
                if (evStart == null || !isFinite(evStart)) {
                    transfersBetweenAnchorsOk.push(ev);
                    continue;
                }
                const evDay = ev.dayKey || getDayKeyFromTs(evStart);
            
                // Najneskôr skončená udalosť pred začiatkom presunu (rovnaký deň);
                // ak viac udalostí končí v rovnakom čase, berú sa miesta všetkých
                let prevEnd = -Infinity;
                let prevPlaces = [];
                for (const a of anchorsSorted) {
                    if (getDayKeyFromTs(a.ts) !== evDay) continue;
                    const aEnd = a.endTs != null && isFinite(a.endTs) ? a.endTs : a.ts;
                    if (aEnd > evStart + 60 * 1000) continue;
                    if (aEnd > prevEnd) {
                        prevEnd = aEnd;
                        prevPlaces = [normPlace(getAnchorPlace(a))];
                    } else if (aEnd === prevEnd) {
                        prevPlaces.push(normPlace(getAnchorPlace(a)));
                    }
                }
            
                // Pred prvou udalosťou dňa nie je čo kontrolovať
                if (prevEnd === -Infinity) {
                    transfersBetweenAnchorsOk.push(ev);
                    continue;
                }

                const evEndTs = getEvEnd(ev);
                const hasNextAnchor = anchorsSorted.some(
                    (a) => getDayKeyFromTs(a.ts) === evDay && a.ts >= evEndTs - 60 * 1000
                );
                if (!hasNextAnchor) {
                    transfersBetweenAnchorsOk.push(ev);
                    continue;
                }
            
                const allowedFrom = new Set(prevPlaces.filter(Boolean));
            
                // Reťazenie: presun môže nadväzovať na už povolený presun po tej udalosti
                for (const k of transfersBetweenAnchorsOk) {
                    const kDay = k.dayKey || getDayKeyFromTs(getEvStart(k));
                    if (kDay !== evDay) continue;
                    const kStart = getEvStart(k);
                    const kEnd = getEvEnd(k);
                    if (kStart == null || kEnd == null) continue;
                    if (kStart >= prevEnd - 60 * 1000 && kEnd <= evStart + 60 * 1000) {
                        const kLegs = k.legs || [];
                        const kTo = normPlace(kLegs[kLegs.length - 1]?.toName || k.toName);
                        if (kTo) allowedFrom.add(kTo);
                    }
                }
            
                // Ak nepoznáme žiadne miesto, nemáme čo porovnať – ponechaj
                if (allowedFrom.size === 0) {
                    transfersBetweenAnchorsOk.push(ev);
                    continue;
                }
            
                const legs = ev.legs || [];
                const from = normPlace(legs[0]?.fromName || ev.fromName);
            
                if (allowedFrom.has(from)) {
                    transfersBetweenAnchorsOk.push(ev);
                }
                // inak: presun nezačína tam, kde skončila predchádzajúca udalosť → celý sa zahodí
            }
    
            transfersBetweenAnchorsOk.sort((a, b) => {
                if (a.sortTs !== b.sortTs) return a.sortTs - b.sortTs;
                return String(a.title).localeCompare(String(b.title), 'sk');
            });

            // 🔥 Peší presun, ktorý končí 23:59 (implikovaný koniec dňa) a prekrýva sa s nasledujúcim
            //    busovým presunom, sa skráti – jeho koniec sa nastaví na začiatok busu.
            const getTransferStartTs = (ev) =>
                ev.startTs != null && isFinite(ev.startTs) ? ev.startTs : ev.sortTs;
            
            const getTransferEndTs = (ev) =>
                ev.endTs != null && isFinite(ev.endTs) ? ev.endTs : getTransferStartTs(ev);
            
            const isEndOfDayTs = (ts) => {
                if (ts == null || !isFinite(ts)) return false;
                const d = new Date(ts);
                return d.getHours() === 23 && d.getMinutes() === 59;
            };
            
            const hasBusLeg = (ev) => (ev.legs || []).some((l) => l && l.isWalking !== true);
            
            const getFirstBusLegStartTs = (ev) => {
                let min = null;
                for (const l of (ev.legs || [])) {
                    if (!l || l.isWalking === true) continue;
                    if (l.startTs != null && isFinite(l.startTs)) {
                        min = min == null ? l.startTs : Math.min(min, l.startTs);
                    }
                }
                return min;
            };
            
            for (let i = 0; i < transfersBetweenAnchorsOk.length; i++) {
                const walk = transfersBetweenAnchorsOk[i];
                if (!walk || walk.isWalking !== true) continue;
            
                const walkStart = getTransferStartTs(walk);
                const walkEnd = getTransferEndTs(walk);
                if (walkStart == null || !isFinite(walkStart)) continue;
                if (!isEndOfDayTs(walkEnd)) continue;
            
                const walkDay = walk.dayKey || getDayKeyFromTs(walkStart);
            
                // najbližší bus, ktorý začína pred koncom pešieho presunu (a nie pred jeho začiatkom)
                let newEndTs = null;
                for (let j = 0; j < transfersBetweenAnchorsOk.length; j++) {
                    if (j === i) continue;
                    const other = transfersBetweenAnchorsOk[j];
                    if (!other || other.isWalking === true || !hasBusLeg(other)) continue;
            
                    const otherDay = other.dayKey || getDayKeyFromTs(getTransferStartTs(other));
                    if (otherDay !== walkDay) continue;
            
                    const busStart = getFirstBusLegStartTs(other) ?? getTransferStartTs(other);
                    if (busStart == null || !isFinite(busStart)) continue;
            
                    if (busStart > walkStart && busStart < walkEnd) {
                        if (newEndTs == null || busStart < newEndTs) newEndTs = busStart;
                    }
                }
            
                if (newEndTs == null) continue;
            
                const newEndTime = formatTimeOnly(newEndTs);
                const newStartTime = formatTimeOnly(walkStart);
                const newRange = `${newStartTime} – ${newEndTime}`;
            
                transfersBetweenAnchorsOk[i] = {
                    ...walk,
                    endTs: newEndTs,
                    timeLabel: newRange,
                    legs: (walk.legs || []).map((l) => ({
                        ...l,
                        endTs: newEndTs,
                        endTime: newEndTime,
                        timeLabel: newRange,
                    })),
                };
            }
    
            // --- Items: jeden riadok na leg, ale presun ostáva celý ---
            const items = [];
            for (const ev of transfersBetweenAnchorsOk) {
                const legs = ev.legs || [];
    
                let fallbackTs = ev.sortTs != null && isFinite(ev.sortTs) ? ev.sortTs : null;
                if (fallbackTs == null && ev.dayKey) {
                    const [y, mo, d] = String(ev.dayKey).split('-').map(Number);
                    if (y && mo && d) fallbackTs = new Date(y, mo - 1, d, 0, 0, 0, 0).getTime();
                }
    
                legs.forEach((leg, legIdx) => {
                    const baseTs = leg.startTs != null && isFinite(leg.startTs) ? leg.startTs : fallbackTs;
                    if (baseTs == null) return;
    
                    const dateObj = new Date(baseTs);
                    const timeLabel = leg.startTs != null && isFinite(leg.startTs) ? formatTimeOnly(leg.startTs) : '';
                    const timeRange = (leg.startTs != null && leg.endTs != null)
                        ? `${formatTimeOnly(leg.startTs)}–${formatTimeOnly(leg.endTs)}`
                        : timeLabel;
    
                    items.push({
                        id: `${ev.key}-leg${legIdx}`,
                        key: `${ev.key}-leg${legIdx}`,
                        parentKey: ev.key,
                        category: ev.category,
                        teamName: ev.teamName,
                        dayKey: ev.dayKey,
                        _dateObj: dateObj,
                        _timeLabel: timeLabel,
                        _startTs: leg.startTs,
                        _endTs: leg.endTs,
                        _legIdx: legIdx,
                        _timeRangeLabel: timeRange,
                        fromPlace: leg.fromName,
                        toPlace: leg.toName,
                        type: leg.isWalking ? 'walk' : 'bus',
                        vehicleNumber: leg.busName || '',
                        _leg: leg,
                        _typeLabel: leg.isWalking ? 'Peši' : (leg.busName || 'Bus'),
                    });
                });
            }
    
            if (cancelled || myRun !== runId) return;
    
            setTransports(items);
            setTransportsLoading(false);
        };
    
        dataReady = Promise.all([loadPlacesAndBuses(), loadMatchDurations(), loadRegistration()]);
    
        try {
            const ttRef = doc(window.db, 'settings', 'transportTravelTimes');
            unsubscribe = onSnapshot(ttRef, (snap) => {
                if (!snap.exists()) {
                    setTransports([]);
                    setTransportsLoading(false);
                    return;
                }
                const data = snap.data() || {};
                processTransfers(data.transfers || {});
            }, (err) => {
                console.warn('[transports] onSnapshot error:', err);
                setTransportsLoading(false);
            });
        } catch (e) {
            console.warn('[transports] init error:', e);
            setTransportsLoading(false);
        }
    
        timeoutId = setTimeout(() => {
            if (!cancelled) setTransportsLoading(false);
        }, 5000);
    
        return () => {
            cancelled = true;
            if (unsubscribe) {
                try { unsubscribe(); } catch (e) {}
            }
            if (timeoutId) clearTimeout(timeoutId);
        };
    }, [teamName, categoryName, matches, cateringRows, hallNames]);

    // ================= ZLÚČENIE =================

    const mergedRows = React.useMemo(() => {
        const rows = [];
    
        // 🔥 Pridaj zápasy len ak sú viditeľné a filter to dovoľuje
        const shouldShowMatches = isMatchesVisible && (filter === null || filter === 'matches');
        if (shouldShowMatches) {
            matches.forEach((match) => {
                let dateObj = null;
                try {
                    if (match.scheduledTime) dateObj = match.scheduledTime.toDate();
                } catch (e) {}
                if (!dateObj) return;
    
                const dateTime = formatMatchDateTime(match.scheduledTime);
                rows.push({
                    kind: 'match',
                    key: `match-${match.id}`,
                    dateObj,
                    timeMinutes: dateObj.getHours() * 60 + dateObj.getMinutes(),
                    timeLabel: dateTime?.time || '--:--',
                    match,
                });
            });
        }

        // 🔥 Pridaj stravovanie len ak je viditeľné a filter to dovoľuje
        const shouldShowCatering = isCateringVisible && (filter === null || filter === 'catering');
        if (shouldShowCatering) {
            cateringRows.forEach((row) => {
                rows.push({
                    kind: 'catering',
                    key: row.key,
                    dateObj: row.dateObj,
                    timeMinutes: (() => {
                        const t = timeToMinutes(row.slotFrom);
                        return t == null ? 0 : t;
                    })(),
                    timeLabel: row.slotFrom,
                    row,
                });
            });
        }

        // 🔥 Pridaj transporty – LEN ak je v DB nastavené showTransportPage  === true
        const shouldshowTransportPage =
            showTransportPage  === true &&
            (filter === null || filter === 'transports') &&
            transports.length > 0;
        if (shouldshowTransportPage) {
            // 🔥 Presuny sa zobrazujú celé, tak ako ich vrátil výpočet (bez skrývania jednotlivých legov a bez dedupu)
            transports.forEach((t) => {
                if (!t._dateObj) return;
                rows.push({
                    kind: 'transport',
                    key: `transport-${t.id}`,
                    dateObj: t._dateObj,
                    timeMinutes: t._dateObj.getHours() * 60 + t._dateObj.getMinutes(),
                    timeLabel: t._timeLabel,
                    transport: t,
                });
            });
        }

        // Zoraď chronologicky
        rows.sort((a, b) => {
            const da = a.dateObj ? new Date(a.dateObj.getFullYear(), a.dateObj.getMonth(), a.dateObj.getDate()).getTime() : 0;
            const db = b.dateObj ? new Date(b.dateObj.getFullYear(), b.dateObj.getMonth(), b.dateObj.getDate()).getTime() : 0;
            if (da !== db) return da - db;
            return a.timeMinutes - b.timeMinutes;
        });
    
        return rows;
    }, [matches, cateringRows, transports, filter, isMatchesVisible, isCateringVisible, showTransportPage ]);

    // Zoskupenie podľa dňa
    const displayDays = React.useMemo(() => {
        const groups = {};
        mergedRows.forEach((row) => {
            if (!row.dateObj) return;
            const dateKey = row.dateObj.toDateString();
            if (!groups[dateKey]) {
                groups[dateKey] = { date: row.dateObj, rows: [] };
            }
            groups[dateKey].rows.push(row);
        });
        return Object.values(groups).sort((a, b) => a.date - b.date);
    }, [mergedRows]);

    const loading = matchesLoading;

    // 🔥 Vypočítame, či sú všetky loadingy false
    const allLoaded =
        !matchesLoading &&
        !cateringSettingsLoading &&
        !tournamentDaysLoading &&
        !packagesLoading &&
        !cateringAssignmentsLoading &&
        !userTeamsLoading &&
        !transportsLoading;

    // 🔥 Zobrazíme loading, ak je isLoadingEvents true ALEBO nie sú načítané všetky dáta
    const cacheKey = `${teamName}|${categoryName}|${filter || ''}`;

    if (isLoadingEvents || !allLoaded) {
        // Ak už máme predtým zobrazený obsah (tiché obnovenie), ukáž ho namiesto loadingu
        if (lastRenderedEventsCache[cacheKey]) {
            return lastRenderedEventsCache[cacheKey];
        }
        return React.createElement(
            'div',
            { className: 'mt-4 bg-white rounded-xl shadow-xl p-6' },
            React.createElement(
                'div',
                { className: 'text-center text-gray-500 py-4' },
                React.createElement('div', { className: 'animate-spin rounded-full h-6 w-6 border-b-2 border-gray-400 mx-auto' }),
                React.createElement('p', { className: 'text-sm mt-2' }, 'Načítavam udalosti tímu...')
            )
        );
    }

    if (mergedRows.length === 0) {
        return React.createElement(
            'div',
            { className: 'mt-4 bg-white rounded-xl shadow-xl p-6' },
            React.createElement('h3', { className: 'text-lg font-semibold text-gray-700 mb-2' }, 'Udalosti tímu'),
            React.createElement('p', { className: 'text-gray-500 text-sm' }, 'Pre tento tím neboli nájdené žiadne udalosti.')
        );
    }

    // Pomocné funkcie pre zápasy
    const createMatchHash = (homeTeamId, awayTeamId) => {
        const encodedHome = encodeURIComponent(homeTeamId.replace(/ /g, '-'));
        const encodedAway = encodeURIComponent(awayTeamId.replace(/ /g, '-'));
        return `matches#match/${encodedHome}/${encodedAway}`;
    };

    const renderMatchRow = (entry, dayIndex, rowIndex) => {
        const match = entry.match;
        const dateTime = formatMatchDateTime(match.scheduledTime);
        const eventsScore = matchScoresFromEvents[match.id];
        const dbScore = matchScoresFromDb[match.id];
        const matchStatus = matchStatuses[match.id] || match.status || 'scheduled';
        const isMatchInProgress = matchStatus === 'in-progress' || matchStatus === 'paused';
        const isMatchCompleted = matchStatus === 'completed';
        const hasDbScore = dbScore && (dbScore.home !== undefined && dbScore.home !== null);

        let displayHomeScore = null, displayAwayScore = null, showScore = false;

        if (isMatchCompleted && hasDbScore) {
            displayHomeScore = dbScore.home;
            displayAwayScore = dbScore.away;
            showScore = true;
        } else if (isMatchInProgress) {
            if (eventsScore && (eventsScore.home > 0 || eventsScore.away > 0)) {
                displayHomeScore = eventsScore.home;
                displayAwayScore = eventsScore.away;
            } else {
                displayHomeScore = 0;
                displayAwayScore = 0;
            }
            showScore = true;
        } else if (hasDbScore) {
            displayHomeScore = dbScore.home;
            displayAwayScore = dbScore.away;
            showScore = true;
        }

        const homeTeamDisplay = teamNames[match.homeTeamIdentifier] || match._homeDisplay || getDisplayTeamName(match.homeTeamIdentifier) || match.homeTeamIdentifier;
        const awayTeamDisplay = teamNames[match.awayTeamIdentifier] || match._awayDisplay || getDisplayTeamName(match.awayTeamIdentifier) || match.awayTeamIdentifier;
        const matchHallName = hallNames[match.hallId] || 'Športová hala';
        const matchColors = getMatchColors(match);

        const infoTags = [];
        if (match.matchType && !match.isPlacementMatch && match.matchType !== 'o 3. miesto') {
            infoTags.push(
                React.createElement('span', {
                    key: 'type',
                    className: 'inline-block text-xs px-2 py-0.5 rounded-full whitespace-nowrap',
                    style: { backgroundColor: matchColors.backgroundColor, color: matchColors.textColor, fontWeight: '500' }
                }, match.matchType)
            );
        }
        if (match.isPlacementMatch || match.matchType === 'o 3. miesto') {
            infoTags.push(
                React.createElement('span', {
                    key: 'placement',
                    className: 'inline-block text-xs px-2 py-0.5 rounded-full whitespace-nowrap',
                    style: { backgroundColor: '#F3E8FF', color: '#6B21A5', fontWeight: '500' }
                }, match.isPlacementMatch ? `o ${match.placementRank}. miesto` : 'o 3. miesto')
            );
        }
        if (match.groupName && !match.isPlacementMatch && match.matchType !== 'Zápas o 3. miesto') {
            const groupColors = getGroupTypeColors(match.groupName, match.categoryId, groupsData);
            infoTags.push(
                React.createElement('span', {
                    key: 'group',
                    className: 'inline-block text-xs px-2 py-0.5 rounded-full whitespace-nowrap',
                    style: { backgroundColor: groupColors.backgroundColor, color: groupColors.textColor, fontWeight: '500' }
                }, match.groupName)
            );
        }

        return React.createElement(
            'tr',
            { key: entry.key, className: 'hover:bg-gray-50 transition-colors' },
            React.createElement(
                'td',
                { className: 'px-4 py-3 whitespace-nowrap' },
                React.createElement('span', { className: 'font-mono font-medium text-gray-700 text-sm' }, dateTime?.time || '--:--')
            ),
            React.createElement(
                'td',
                { className: 'px-4 py-3 whitespace-nowrap text-right' },
                React.createElement('span', { className: 'font-medium text-gray-800 text-sm' }, homeTeamDisplay)
            ),
            React.createElement(
                'td',
                { className: 'px-4 py-3 whitespace-nowrap text-center' },
                showScore ?
                    React.createElement(
                        'div',
                        { className: 'flex items-center justify-center gap-1' },
                        React.createElement('span', { className: 'font-bold text-gray-800' }, displayHomeScore),
                        React.createElement('span', { className: 'text-gray-400' }, ':'),
                        React.createElement('span', { className: 'font-bold text-gray-800' }, displayAwayScore)
                    ) :
                    React.createElement('span', { className: 'text-gray-400 font-medium text-sm' }, 'VS')
            ),
            React.createElement(
                'td',
                { className: 'px-4 py-3 whitespace-nowrap text-left' },
                React.createElement('span', { className: 'font-medium text-gray-800 text-sm' }, awayTeamDisplay)
            ),
            hasTransportRows
                ? React.createElement('td', { className: 'px-2 py-3' }, null)
                : null,
            React.createElement(
                'td',
                { className: 'px-4 py-3 whitespace-nowrap text-left' },
                React.createElement(
                    'div',
                    { className: 'flex items-center gap-1' },
                    React.createElement('i', { className: 'fa-solid fa-location-dot text-blue-400 text-xs' }),
                    React.createElement('span', { className: 'text-gray-600 text-sm max-w-32' }, matchHallName)
                )
            ),
            React.createElement(
                'td',
                { className: 'px-4 py-3' },
                React.createElement('div', { className: 'flex flex-wrap gap-1' }, infoTags)
            ),
            React.createElement(
                'td',
                { className: 'px-4 py-3 whitespace-nowrap text-center' },
                React.createElement(
                    'a',
                    {
                        href: createMatchHash(match.homeTeamIdentifier, match.awayTeamIdentifier),
                        className: (() => {
                            const isActive = matchStatus === 'in-progress' || matchStatus === 'paused';
                            return isActive
                                ? 'bg-yellow-100 hover:bg-yellow-200 text-yellow-800 text-xs px-3 py-1 rounded-full transition-colors inline-block'
                                : 'bg-gray-200 hover:bg-gray-300 text-gray-900 text-xs px-3 py-1 rounded-full transition-colors inline-block';
                        })(),
                        style: { fontWeight: '500', textDecoration: 'none' }
                    },
                    'Detail'
                )
            )
        );
    };

    const renderCateringRow = (entry, dayIndex, rowIndex) => {
        const row = entry.row;
        const isCateringOnly = (filter === 'catering');

        const cells = [];

        cells.push(
            React.createElement(
                'td',
                { key: 'time', className: 'px-4 py-3 whitespace-nowrap' },
                React.createElement('span', { className: 'font-mono font-medium text-gray-700 text-sm' }, row.slotFrom)
            )
        );

        if (isCateringOnly) {
            cells.push(
                React.createElement(
                    'td',
                    { key: 'mealType', className: 'px-4 py-3 whitespace-nowrap text-center', colSpan: 3 },
                    React.createElement(
                        'span',
                        {
                            className: 'inline-block text-xs px-2 py-0.5 rounded-full whitespace-nowrap',
                            style: {
                                backgroundColor: '#E5E7EB',
                                color: '#374151',
                                fontWeight: '500'
                            }
                        },
                        row.mealTypeLabel
                    )
                )
            );
        } else {
            cells.push(
                React.createElement(
                    'td',
                    { key: 'mealType', className: 'px-4 py-3 whitespace-nowrap text-center', colSpan: 3 },
                    React.createElement(
                        'span',
                        {
                            className: 'inline-block text-xs px-2 py-0.5 rounded-full whitespace-nowrap',
                            style: {
                                backgroundColor: '#E5E7EB',
                                color: '#374151',
                                fontWeight: '500'
                            }
                        },
                        row.mealTypeLabel
                    )
                )
            );
        }

        if (hasTransportRows) {
              cells.push(React.createElement('td', { key: 'direction', className: 'px-2 py-3' }, null));
        }

        cells.push(
            React.createElement(
                'td',
                { key: 'place', className: 'px-4 py-3 whitespace-nowrap text-left' },
                React.createElement(
                    'div',
                    { className: 'flex items-center gap-1' },
                    React.createElement('i', { className: 'fa-solid fa-location-dot text-blue-400 text-xs' }),
                    React.createElement('span', { className: 'text-gray-600 text-sm max-w-32' }, row.placeName || '–')
                )
            )
        );

        if (!isCateringOnly) {
            cells.push(React.createElement('td', { key: 'info', className: 'px-4 py-3' }, null));
            cells.push(React.createElement('td', { key: 'detail', className: 'px-4 py-3 whitespace-nowrap text-center' }, null));
        }

        return React.createElement(
            'tr',
            { key: entry.key, className: 'hover:bg-gray-50 transition-colors' },
            cells
        );
    };

    const renderTransportRow = (entry, dayIndex, rowIndex) => {
        const t = entry.transport;
        const leg = t._leg || {};
        const isCateringOnly = (filter === 'catering');

        // Typ: Peši / Bus / názov busu
        const typeLabel = t._typeLabel
            || (leg.isWalking
                ? 'Peši'
                : (leg.busName || 'Bus'));
        const typeColors = getTransportTypeColor(leg.isWalking ? 'walk' : 'bus');

        const fromPlace = leg.fromName || t.fromPlace || '–';
        const toPlace = leg.toName || t.toPlace || '–';

        // Čas začiatku a konca
        const startTime = leg.startTs != null && isFinite(leg.startTs)
            ? formatTimeOnly(leg.startTs)
            : (t._timeLabel || '--:--');
        const endTime = leg.endTs != null && isFinite(leg.endTs)
            ? formatTimeOnly(leg.endTs)
            : '--:--';

        // Spoločný render pre oba riadky
        const renderLegRow = (rowKind, timeStr, placeStr) => {
            const cells = [];

            // Čas
            cells.push(
                React.createElement(
                    'td',
                    { key: 'time', className: 'px-4 py-2 whitespace-nowrap' },
                    React.createElement(
                        'span',
                        { className: 'font-mono font-medium text-gray-700 text-sm' },
                        timeStr
                    )
                )
            );

            // Typ (Peši / Bus / názov busu) – colSpan 3
            cells.push(
                React.createElement(
                    'td',
                    { key: 'type', className: 'px-4 py-2 whitespace-nowrap text-center', colSpan: 3 },
                    rowKind === 'from'
                        ? React.createElement(
                              'span',
                              {
                                  className: 'inline-block text-xs px-2 py-0.5 rounded-full whitespace-nowrap',
                                  style: {
                                      backgroundColor: typeColors.backgroundColor,
                                      color: typeColors.textColor,
                                      fontWeight: '500',
                                  },
                              },
                              typeLabel
                          )
                        : null
                )
            );

            // Smer – "Odkiaľ:" v prvom riadku, "Kam:" v druhom
            cells.push(
                React.createElement(
                    'td',
                    { key: 'direction', className: 'px-2 py-2 whitespace-nowrap text-right' },
                    React.createElement(
                        'span',
                        { className: 'text-gray-500 text-sm font-medium' },
                        rowKind === 'from' ? 'Odkiaľ:' : 'Kam:'
                    )
                )
            );

            // Miesto – ikona miesta vždy (nie chodec)
            cells.push(
                React.createElement(
                    'td',
                    { key: 'place', className: 'px-4 py-2 whitespace-nowrap text-left' },
                    React.createElement(
                        'div',
                        { className: 'flex items-center gap-1' },
                        React.createElement('i', {
                            className: 'fa-solid fa-location-dot text-blue-400 text-xs',
                        }),
                        React.createElement(
                            'span',
                            { className: 'text-gray-600 text-sm max-w-48' },
                            placeStr
                        )
                    )
                )
            );

            if (!isCateringOnly) {
                const isWalkingRow = leg.isWalking === true || t.type === 'walk';

                // Info – pri pešom presune jedna spoločná bunka cez oba riadky (od / do)
                if (isWalkingRow) {
                    if (rowKind === 'from') {
                        cells.push(
                            React.createElement(
                                'td',
                                { key: 'info', className: 'px-4 py-2 align-middle', rowSpan: 2 },
                                React.createElement(
                                    'span',
                                    { className: 'text-gray-600 text-sm' },
                                    'Disponibilný čas na presun peši'
                                )
                            )
                        );
                    }
                    // v riadku 'to' sa bunka Info nepridáva, zaberá ju rowSpan z riadku 'from'
                } else {
                    cells.push(
                        React.createElement(
                            'td',
                            { key: 'info', className: 'px-4 py-2' },
                            null
                        )
                    );
                }

                cells.push(
                    React.createElement(
                        'td',
                        { key: 'detail', className: 'px-4 py-2 whitespace-nowrap text-center' },
                        null
                    )
                );
            }

            // 🔥 Ak ide o druhý riadok (čas konca + kam), potlač border medzi riadkami
            const isSecondRow = rowKind === 'to';
            const rowClass = isSecondRow
                ? 'transition-colors !border-t-0'
                : 'transition-colors';

            // 🔥 Spoločné zvýraznenie oboch riadkov presunu pri prechode myšou
            const setPairHover = (event, isHovered) => {
                const currentRow = event.currentTarget;
                const pairRow = isSecondRow
                    ? currentRow.previousElementSibling
                    : currentRow.nextElementSibling;

                currentRow.classList.toggle('bg-gray-50', isHovered);
                if (pairRow) pairRow.classList.toggle('bg-gray-50', isHovered);
            };

            return React.createElement(
                'tr',
                {
                    key: `${entry.key}-${rowKind}`,
                    className: rowClass,
                    onMouseEnter: (e) => setPairHover(e, true),
                    onMouseLeave: (e) => setPairHover(e, false),
                },
                cells
            );
        };

        // 🔥 Vráť DVA riadky – prvý čas začiatku + odkiaľ, druhý čas konca + kam
        return React.createElement(
            React.Fragment,
            { key: entry.key },
            renderLegRow('from', startTime, fromPlace),
            renderLegRow('to', endTime, toPlace)
        );
    };

    const isCateringOnly = (filter === 'catering');
    const isTransportOnly = mergedRows.length > 0 && mergedRows.every((r) => r.kind === 'transport');
    const hasTransportRows = mergedRows.some((r) => r.kind === 'transport');
    const dayHeaderColSpan = (isCateringOnly ? 5 : 7) + (hasTransportRows ? 1 : 0);

    const finalContent = React.createElement(
        'div',
        { className: 'mt-4 bg-white rounded-xl shadow-xl p-6 overflow-hidden' },
        React.createElement(
            'h3',
            { className: 'text-lg font-semibold text-gray-700 mb-4' },
            `Udalosti tímu: ${teamName}`
        ),
        React.createElement(
            'div',
            { className: 'overflow-x-auto' },
            React.createElement(
                'table',
                { className: 'min-w-full divide-y divide-gray-200' },
                React.createElement(
                    'thead',
                    { className: 'bg-gray-50' },
                    React.createElement(
                        'tr',
                        null,
                        React.createElement('th', { className: 'px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-24' }, 'Čas'),
                        isCateringOnly ? (
                            React.createElement('th', { className: 'px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider', colSpan: 3 }, 'Typ stravovania')
                        ) : isTransportOnly ? (
                            React.createElement('th', { className: 'px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider', colSpan: 3 }, 'Typ presunu')
                        ) : (
                            React.createElement(React.Fragment, null,
                                React.createElement('th', { className: 'px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider' }, 'Domáci'),
                                React.createElement('th', { className: 'px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider w-20' }, 'VS'),
                                React.createElement('th', { className: 'px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider' }, 'Hostia')
                            )
                        ),
                        hasTransportRows
                            ? React.createElement('th', { className: 'px-2 py-3 w-20' }, '')
                            : null,
                        React.createElement('th', { className: 'px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-32' }, 'Miesto'),
                        isCateringOnly ? null : React.createElement('th', { className: 'px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-48' }, 'Info'),
                        isCateringOnly ? null : React.createElement('th', { className: 'px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider w-20' }, '')
                    )
                ),
                React.createElement(
                    'tbody',
                    { className: 'divide-y divide-gray-100' },
                    displayDays.map((dayGroup, dayIndex) => {
                        const rows = [];
                        rows.push(
                            React.createElement(
                                'tr',
                                { key: `day-${dayIndex}`, className: 'bg-blue-50' },
                                React.createElement(
                                    'td',
                                    { colSpan: dayHeaderColSpan, className: 'px-4 py-3 text-left' },
                                    React.createElement(
                                        'div',
                                        { className: 'flex items-center gap-2' },
                                        React.createElement('i', { className: 'fa-regular fa-calendar text-blue-500' }),
                                        React.createElement('span', { className: 'font-semibold text-gray-800' }, formatDateHeader(dayGroup.date))
                                    )
                                )
                            )
                        );

                        dayGroup.rows.forEach((entry, rowIndex) => {
                            if (entry.kind === 'match') {
                                rows.push(renderMatchRow(entry, dayIndex, rowIndex));
                            } else if (entry.kind === 'transport') {
                                rows.push(renderTransportRow(entry, dayIndex, rowIndex));
                            } else {
                                rows.push(renderCateringRow(entry, dayIndex, rowIndex));
                            }
                        });

                        return rows;
                    }).flat()
                )
            )
        ),
        React.createElement(
            'div',
            { className: 'mt-3 pt-2 border-t border-gray-200 text-xs text-gray-400' },
            `Počet udalostí: ${mergedRows.length}`
        )
    );
    lastRenderedEventsCache[cacheKey] = finalContent;
    return finalContent;
};

const renderTeamDetails = () => {
    if (!selectedTeamDetails) return null;

    const categoryFromUrl = getCategoryFromUrl();
    const hasCategoryInUrl = !!categoryFromUrl;

    const sortedOccurrences = [...selectedTeamDetails.occurrences].sort((a, b) => {
        const categoryCompare = slovakCollator.compare(a.category, b.category);
        if (categoryCompare !== 0) return categoryCompare;
        return slovakCollator.compare(a.teamName, b.teamName);
    });

    let categoryId = null;
    const currentCategoryName = selectedTeamDetails.category || categoryFromUrl;
    if (currentCategoryName) {
        const foundId = Object.keys(categoryIdToNameMap).find(id => categoryIdToNameMap[id] === currentCategoryName);
        if (foundId) categoryId = foundId;
    }

    // Zistíme, či je nejaké tlačidlo modré (vybrané)
    // T.j. či máme vybranú kategóriu a tím
    const isAnyButtonSelected = hasCategoryInUrl && 
                                selectedTeamDetails.category !== null &&
                                selectedTeamDetails.category !== undefined;

    return React.createElement(
        'div',
        { className: 'w-full' },
        React.createElement(
            'div',
            { className: 'mb-6' },
            React.createElement(
                'div',
                { className: 'flex justify-between items-center' },
                React.createElement(
                    'div',
                    null,
                    React.createElement(
                        'button',
                        {
                            onClick: closeTeamDetails,
                            className: 'px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors flex items-center gap-2'
                        },
                        '← Späť na prehľad'
                    ),
                    React.createElement(
                        'h2',
                        { className: 'text-2xl font-bold text-gray-800 mt-4' },
                        `Tím: ${selectedTeamDetails.teamName}`
                    )
                )
            )
        ),
        React.createElement(
            'div',
            { className: 'bg-white rounded-xl shadow-xl p-6' },
            React.createElement(
                'h3',
                { className: 'text-lg font-semibold text-gray-700 mb-4' },
                'Tím v kategóriách:'
            ),
            React.createElement(
                'div',
                { className: 'flex flex-wrap gap-3 mt-2' },
                sortedOccurrences.map((occ, index) => {
                    let isSelected = false;
                    if (hasCategoryInUrl) {
                        if (selectedTeamDetails.category === null) {
                            isSelected = occ.teamName === selectedTeamDetails.teamName;
                        } else {
                            isSelected = occ.category === selectedTeamDetails.category && 
                                       occ.teamName === selectedTeamDetails.teamName;
                        }
                    }
                    const buttonLabel = `${occ.category} | ${occ.teamName}`;
                    return React.createElement(
                        'button',
                        {
                            key: index,
                            className: `px-4 py-2 rounded-lg transition-colors text-sm font-medium ${
                                hasCategoryInUrl && isSelected 
                                    ? 'bg-blue-500 text-white hover:bg-blue-600' 
                                    : 'bg-gray-300 text-gray-700 hover:bg-gray-400'
                            }`,
                            onClick: () => handleTeamOccurrenceClick(occ)
                        },
                        buttonLabel
                    );
                })
            ),
            React.createElement(
                'div',
                { className: 'mt-6 pt-4 border-t border-gray-200 text-sm text-gray-500' },
                `Celkový počet tímov: ${selectedTeamDetails.occurrences.length}`
            )
        ),
        // --- UDALOSTI TÍMU (zlúčené zápasy + stravovanie) ---
        (isAnyButtonSelected && (isCateringVisible || isMatchesVisible)) ? React.createElement(TeamEventsList, {
            teamName: selectedTeamDetails.teamName,
            categoryName: selectedTeamDetails.category || categoryFromUrl || '',
            categoryId: categoryId,
            filter: teamEventsFilter,
            refreshKey: matchesRefreshKey,
            isMatchesVisible: isMatchesVisible,
            isCateringVisible: isCateringVisible,
            isLoadingEvents: isLoadingEvents,
            setIsLoadingEvents: setIsLoadingEvents
        }) : null,
        renderTeamRoster()
    );
};

const TeamsOverviewApp = (props) => {
    const [allTeams, setAllTeams] = useState([]);
    const [categoryIdToNameMap, setCategoryIdToNameMap] = useState({});
    const [uiNotification, setUiNotification] = useState(null);    
    const [selectedCategoryId, setSelectedCategoryId] = useState('');
    const [selectedTeamNameFilter, setSelectedTeamNameFilter] = useState('');
    const [selectedTeamDetails, setSelectedTeamDetails] = useState(null);
    const [isInitialLoad, setIsInitialLoad] = useState(true);
    const [teamRoster, setTeamRoster] = useState([]);
    const [isLoadingRoster, setIsLoadingRoster] = useState(false);
    const [rosterTeamName, setRosterTeamName] = useState('');
    const [rosterCategoryName, setRosterCategoryName] = useState('');
    const [rosterUnsubscribe, setRosterUnsubscribe] = useState(null);
    const [membersStats, setMembersStats] = useState({});
    const [updateTrigger, setUpdateTrigger] = useState(0);
    const [matchesRefreshKey, setMatchesRefreshKey] = useState(0);
    const [teamEventsFilter, setTeamEventsFilter] = useState(null);
    const [isLoadingEvents, setIsLoadingEvents] = useState(false);
    const [showTransportPage, setshowTransportPage] = useState(false);

    // 🔥 NOVÉ: Stav pre priamu navigáciu z URL na detail tímu
    const [isUrlDetailLoading, setIsUrlDetailLoading] = useState(() => {
        // Ak URL obsahuje category aj team, budeme priamo zobrazovať detail
        const hash = window.location.hash;
        if (!hash || hash === '#') return false;
        try {
            const params = new URLSearchParams(hash.substring(1));
            return !!(params.get('category') || params.get('team'));
        } catch (e) {
            return false;
        }
    });

    const [isRostersVisible, setIsRostersVisible] = useState(
        window.pagesVisibility && 
        window.pagesVisibility['rosters'] && 
        window.pagesVisibility['rosters'].visible === true
    );

    const [isCateringVisible, setIsCateringVisible] = useState(
        window.pagesVisibility && 
        window.pagesVisibility['catering'] && 
        window.pagesVisibility['catering'].visible === true
    );

    const [isMatchesVisible, setIsMatchesVisible] = useState(
        window.pagesVisibility && 
        window.pagesVisibility['matches'] && 
        window.pagesVisibility['matches'].visible === true
    );

    useEffect(() => {
        if (!window.db) return;
        const unsub = onSnapshot(doc(window.db, 'pages', 'transport'), (snap) => {
            setshowTransportPage(snap.exists() && snap.data().visible === true);
        });
        return () => unsub();
    }, []);

    useEffect(() => {
        if (!window.db) return;

        const updateRostersVisibility = () => {
            const visible = window.pagesVisibility && 
                           window.pagesVisibility['rosters'] && 
                           window.pagesVisibility['rosters'].visible === true;
            setIsRostersVisible(visible);
        };

        updateRostersVisibility();

        const pagesRef = collection(window.db, 'pages');
        const unsubscribe = onSnapshot(pagesRef, (snapshot) => {
            let rostersVisible = false;
            let matchesVisible = false;
            let cateringVisible = false;
            
            snapshot.forEach((doc) => {
                if (doc.id === 'rosters') {
                    const data = doc.data();
                    rostersVisible = data.visible === true;
                }
                if (doc.id === 'matches') {
                    const data = doc.data();
                    matchesVisible = data.visible === true;
                }
                if (doc.id === 'catering') {
                    const data = doc.data();
                    cateringVisible = data.visible === true;
                }
            });
            
            if (!window.pagesVisibility) window.pagesVisibility = {};
            window.pagesVisibility['rosters'] = { visible: rostersVisible };
            window.pagesVisibility['matches'] = { visible: matchesVisible };
            window.pagesVisibility['catering'] = { visible: cateringVisible };
            
            setIsRostersVisible(rostersVisible);
            setIsMatchesVisible(matchesVisible);
            setIsCateringVisible(cateringVisible);
        }, (error) => {
        });

        return () => {
            if (unsubscribe) unsubscribe();
        };
    }, []);

    const completedStatusRef = useRef(null);
    const selectedTeamDetailsRef = useRef(null);

    useEffect(() => {
        selectedTeamDetailsRef.current = selectedTeamDetails;
    }, [selectedTeamDetails]);
    
    useEffect(() => {
        if (!window.db) return;
    
        let debounceTimer = null;
        const matchesRef = collection(window.db, 'matches');
    
        const unsubscribe = onSnapshot(matchesRef, (snapshot) => {
            // Aktuálny stav "completed" pre každý zápas
            const current = {};
            snapshot.forEach((d) => {
                current[d.id] = d.data().status === 'completed';
            });
    
            const prev = completedStatusRef.current;
            completedStatusRef.current = current;
    
            // Prvé načítanie len uloží východiskový stav, nič neobnovuje
            if (prev === null) return;
    
            // Zmena = niektorý zápas prešiel do "completed" alebo z neho von (napr. reset)
            const changed = Object.keys(current).some(
                (id) => (prev[id] || false) !== current[id]
            );
            if (!changed) return;
    
            // Debounce, aby hromadná zmena (viac zápasov naraz) spustila jedno obnovenie
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                // Zmena kľúča vynúti nové vytvorenie TeamEventsList (bez loading stavu)
                setMatchesRefreshKey((prevKey) => prevKey + 1);
            }, 300);
        }, () => {});

        return () => {
            clearTimeout(debounceTimer);
            unsubscribe();
        };
    }, []);

    const tableContainerRef = useRef(null);

    const [maxTableHeight, setMaxTableHeight] = useState('60vh');

    useEffect(() => {
        if (selectedTeamDetails) {
            document.body.style.overflow = '';
            document.documentElement.style.overflow = '';
        } else {
            document.body.style.overflow = 'hidden';
            document.documentElement.style.overflow = 'hidden';
        }
    
        return () => {
            document.body.style.overflow = '';
            document.documentElement.style.overflow = '';
        };
    }, [selectedTeamDetails]);

    useEffect(() => {
        const updateHeight = () => {
            if (tableContainerRef.current) {
                const rect = tableContainerRef.current.getBoundingClientRect();
                const calculatedMaxHeight = window.innerHeight - rect.top - 50; 
                setMaxTableHeight(`${Math.max(calculatedMaxHeight, 200)}px`);
            }
        };

        updateHeight();
        window.addEventListener('resize', updateHeight);
        return () => window.removeEventListener('resize', updateHeight);
    }, [allTeams, selectedCategoryId, selectedTeamNameFilter]);

    const COLUMN_WIDTHS = {
        teamName: { minWidth: '180px', maxWidth: '250px', width: '180px' },
        category: { minWidth: '80px', width: '80px' },
        total: { minWidth: '80px', width: '80px' }
    };

    const TOP_OFFSET = '0px'; 

    const convertIdentifierToDisplayName = (identifier) => {
        if (!identifier) return identifier;
        
        if (window.teamManager && typeof window.teamManager.getTeamNameByDisplayIdSync === 'function') {
            try {
                const convertedName = window.teamManager.getTeamNameByDisplayIdSync(identifier);
                if (convertedName && convertedName !== identifier) {
                    return convertedName;
                }
            } catch (err) {}
        }
        return identifier;
    };

    useEffect(() => {
        if (!window.db) return;
        
        const eventsRef = collection(window.db, 'matchEvents');
        const eventsQuery = query(eventsRef);
        
        const unsubscribe = onSnapshot(eventsQuery, (snapshot) => {
            
            if (selectedTeamDetails && teamRoster.length > 0) {
                setUpdateTrigger(prev => prev + 1);
            }
        }, (error) => {
        });

        return () => {
            if (unsubscribe) unsubscribe();
        };
    }, [selectedTeamDetails, teamRoster]);
    
    useEffect(() => {    
        if (!teamRoster || teamRoster.length === 0 || !window.db) {
            setMembersStats({});
            return;
        }
    
        const currentTeamName = rosterTeamName || selectedTeamDetails?.teamName || '';
        const currentCategoryName = rosterCategoryName || selectedTeamDetails?.category || '';
        
        if (!currentTeamName || !currentCategoryName) {
            setMembersStats({});
            return;
        }
    
        const matchesRef = collection(window.db, 'matches');
        const matchesQuery = query(matchesRef);
    
        let matchIds = new Set();
        let isFirstLoad = true;
    
        const getBaseTeamName = (teamName) => {
            if (!teamName) return teamName;
            const parts = teamName.trim().split(' ');
            if (parts.length >= 2) {
                const lastPart = parts[parts.length - 1];
                if (lastPart.length === 1 && /[A-ZÁÄČĎÉÍĽĹŇÓÔŘŠŤÚÝŽa-záäčďéíĺľňóôřšťúýž]/.test(lastPart)) {
                    return parts.slice(0, -1).join(' ');
                }
            }
            return teamName;
        };
    
        const calculateStatsFromEvents = (eventsSnapshot, chunkIndex) => {    
            const stats = {};
            teamRoster.forEach((member, idx) => {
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
                    jerseyNumber: member.jerseyNumber || '',
                    memberType: member.type,
                    teamName: member.teamName,
                    categoryName: member.categoryName
                };
            });
        
            eventsSnapshot.forEach((doc) => {
                const eventData = doc.data();
                const matchId = eventData.matchId;
                
                if (eventData.categoryName && eventData.categoryName !== currentCategoryName) {
                    return;
                }
                
                const matchInfo = matchTeamMap[matchId];
                if (!matchInfo) {
                    return;
                }
                
                let isOurTeam = false;
                if (eventData.team === 'home' && matchInfo.homeTeam === currentTeamName) {
                    isOurTeam = true;
                } else if (eventData.team === 'away' && matchInfo.awayTeam === currentTeamName) {
                    isOurTeam = true;
                } else {
                    return;
                }
        
                const matchTeamName = eventData.team === 'home' ? matchInfo.homeTeam : matchInfo.awayTeam;
                if (eventData.categoryName && matchTeamName && matchTeamName.includes(eventData.categoryName)) {
                    if (window.matchTracker && typeof window.matchTracker.getTeamNameByDisplayId === 'function') {
                        try {
                            window.matchTracker.getTeamNameByDisplayId(matchTeamName);
                        } catch (err) {
                        }
                    }
                }
                
                let foundMemberKey = null;
                for (const [memberKey, stat] of Object.entries(stats)) {
                    if (stat.dbArrayName === eventData.memberTypeKey && stat.dbIndex === eventData.memberIndex) {
                        foundMemberKey = memberKey;
                        break;
                    }
                }
                
                if (!foundMemberKey) {
                    return;
                }
                
                const stat = stats[foundMemberKey];
                
                switch (eventData.eventType) {
                    case 'goal':
                        stat.goals++;
                        if (eventData.eventSubtype === 'converted_penalty') {
                            stat.convertedPenalties++;
                        }
                        break;
                    case 'penalty':
                        stat.missedPenalties++;
                        break;
                    case 'card':
                        if (eventData.eventSubtype === 'yellow') {
                            stat.yellowCards++;
                        } else if (eventData.eventSubtype === 'red') {
                            stat.redCards++;
                        } else if (eventData.eventSubtype === 'blue') {
                            stat.blueCards++;
                        }
                        break;
                    case 'exclusion':
                        stat.exclusions++;
                        break;
                }
            });
                
            return stats;
        };
    
        let eventsUnsubscribe = null;
    
        const setupEventsListener = (matchIdsArray) => {
            
            if (eventsUnsubscribe) {
                try {
                    eventsUnsubscribe();
                } catch (e) {}
                eventsUnsubscribe = null;
            }
    
            if (matchIdsArray.length === 0) {
                const emptyStats = {};
                teamRoster.forEach((member, idx) => {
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
                        jerseyNumber: member.jerseyNumber || '',
                        memberType: member.type
                    };
                });
                setMembersStats(emptyStats);
                return;
            }
    
            const chunkSize = 10;
            const chunks = [];
            for (let i = 0; i < matchIdsArray.length; i += chunkSize) {
                chunks.push(matchIdsArray.slice(i, i + chunkSize));
            }
    
            const listeners = [];
            let processedChunks = 0;
            const combinedStats = {};
    
            chunks.forEach((chunk, index) => {
                
                const eventsRef = collection(window.db, 'matchEvents');
                const eventsQuery = query(
                    eventsRef,
                    where('matchId', 'in', chunk)
                );
    
                const listener = onSnapshot(eventsQuery, (eventsSnapshot) => {
                    
                    const chunkStats = calculateStatsFromEvents(eventsSnapshot, index + 1);
                    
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
                                memberType: stat.memberType
                            };
                        }
                        combinedStats[memberKey].goals += stat.goals;
                        combinedStats[memberKey].convertedPenalties += stat.convertedPenalties;
                        combinedStats[memberKey].missedPenalties += stat.missedPenalties;
                        combinedStats[memberKey].yellowCards += stat.yellowCards;
                        combinedStats[memberKey].redCards += stat.redCards;
                        combinedStats[memberKey].blueCards += stat.blueCards;
                        combinedStats[memberKey].exclusions += stat.exclusions;
                    });
    
                    processedChunks++;
    
                    if (processedChunks === chunks.length) {
                        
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
                                memberType: stat.memberType
                            };
                        });
                        setMembersStats(finalStats);
                        processedChunks = 0;
                        
                        Object.keys(combinedStats).forEach(key => {
                            combinedStats[key] = {
                                goals: 0,
                                convertedPenalties: 0,
                                missedPenalties: 0,
                                yellowCards: 0,
                                redCards: 0,
                                blueCards: 0,
                                exclusions: 0,
                                dbArrayName: combinedStats[key].dbArrayName,
                                dbIndex: combinedStats[key].dbIndex,
                                name: combinedStats[key].name,
                                jerseyNumber: combinedStats[key].jerseyNumber,
                                memberType: combinedStats[key].memberType
                            };
                        });
                    }
                }, (error) => {
                    processedChunks++;
                    if (processedChunks === chunks.length) {
                        processedChunks = 0;
                    }
                });
    
                listeners.push(listener);
            });
    
            eventsUnsubscribe = () => {
                listeners.forEach(listener => {
                    try {
                        listener();
                    } catch (e) {}
                });
            };
        };
    
        let unsubscribeMatches = null;
        let matchTeamMap = {};
    
        const teamNameContainsCategory = (teamName, categoryName) => {
            if (!teamName || !categoryName) return false;
            return teamName.includes(categoryName);
        };
        
        const mapMatchTeamName = async (matchTeamName, categoryName) => {
            if (!matchTeamName) return matchTeamName;
            if (teamNameContainsCategory(matchTeamName, categoryName)) {
                if (window.matchTracker && typeof window.matchTracker.getTeamNameByDisplayId === 'function') {
                    try {
                        const mapped = await window.matchTracker.getTeamNameByDisplayId(matchTeamName);
                        if (mapped) return mapped;
                    } catch (err) {
                    }
                }
            }
            return matchTeamName;
        };
        
        const processMatches = async (matchesSnapshot) => {
            const newMatchIds = new Set();
            const newMatchTeamMap = {};            
            
            const fullTeamName = currentTeamName;
            const categoryForMapping = currentCategoryName;
            
            const rawMatches = [];
            matchesSnapshot.forEach(doc => {
                rawMatches.push({ id: doc.id, data: doc.data() });
            });
            
            for (const { id: matchId, data: matchData } of rawMatches) {
                let convertedHome = convertIdentifierToDisplayName(matchData.homeTeamIdentifier);
                let convertedAway = convertIdentifierToDisplayName(matchData.awayTeamIdentifier);
                
                convertedHome = await mapMatchTeamName(convertedHome, categoryForMapping);
                convertedAway = await mapMatchTeamName(convertedAway, categoryForMapping);
                
                newMatchTeamMap[matchId] = {
                    homeTeam: convertedHome,
                    awayTeam: convertedAway
                };
                
                if (convertedHome === fullTeamName || convertedAway === fullTeamName) {
                    newMatchIds.add(matchId);
                }
            }
        
            matchTeamMap = newMatchTeamMap;
        
            const newMatchIdsArray = Array.from(newMatchIds);
            const oldMatchIdsArray = Array.from(matchIds);
            const matchIdsChanged = newMatchIdsArray.length !== oldMatchIdsArray.length || 
                                   newMatchIdsArray.some(id => !oldMatchIdsArray.includes(id));        
        
            if (matchIdsChanged || isFirstLoad) {
                matchIds = newMatchIds;
                isFirstLoad = false;
                setupEventsListener(newMatchIdsArray);
            }        
        };
        
        unsubscribeMatches = onSnapshot(matchesQuery, (matchesSnapshot) => {
            processMatches(matchesSnapshot).catch(() => {});
        }, (error) => {});
    
        unsubscribeMatches = onSnapshot(matchesQuery, (matchesSnapshot) => {
            processMatches(matchesSnapshot);
        }, (error) => {});
    
        return () => {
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
        };
    }, [teamRoster, rosterTeamName, rosterCategoryName, selectedTeamDetails, updateTrigger]);
    
    const loadTeamRoster = (teamName, categoryName) => {        
        if (rosterUnsubscribe) {
            try {
                rosterUnsubscribe();
            } catch (e) {
            }
            setRosterUnsubscribe(null);
        }
        
        if (!teamName || !categoryName) {
            setTeamRoster([]);
            setIsLoadingRoster(false);
            setRosterTeamName('');
            setRosterCategoryName('');
            setMembersStats({});
            return;
        }        
        
        setIsLoadingRoster(true);        
        setRosterTeamName(teamName);
        setRosterCategoryName(categoryName);
        
        const handleMembersUpdate = (members) => {
            setTeamRoster(members);
            setIsLoadingRoster(false);
        };
        
        try {
            const unsubscribe = loadTeamMembers(teamName, categoryName, handleMembersUpdate);
            setRosterUnsubscribe(() => unsubscribe);
        } catch (error) {
            setIsLoadingRoster(false);
            setTeamRoster([]);
            setMembersStats({});
        }
        
        const timeoutId = setTimeout(() => {
            setIsLoadingRoster(false);
        }, 5000);
        
        window.__rosterTimeoutId = timeoutId;
    };

    useEffect(() => {
        return () => {
            if (rosterUnsubscribe) {
                try {
                    rosterUnsubscribe();
                } catch (e) {}
                setRosterUnsubscribe(null);
            }
            if (window.__rosterTimeoutId) {
                clearTimeout(window.__rosterTimeoutId);
                window.__rosterTimeoutId = null;
            }
        };
    }, []);

  useEffect(() => {
        const categoryFromUrl = getCategoryFromUrl();
        const hasCategoryInUrl = !!categoryFromUrl;
        
        if (selectedTeamDetails && selectedTeamDetails.occurrences && selectedTeamDetails.occurrences.length > 0 && hasCategoryInUrl) {
            let selectedOcc = null;
            
            if (selectedTeamDetails.category && selectedTeamDetails.teamName) {
                selectedOcc = selectedTeamDetails.occurrences.find(
                    occ => occ.category === selectedTeamDetails.category && 
                           occ.teamName === selectedTeamDetails.teamName
                );
            }
            
            if (!selectedOcc) {
                const { teamName: teamNameFromUrl } = parseUrlHash();
                if (categoryFromUrl && teamNameFromUrl) {
                    selectedOcc = selectedTeamDetails.occurrences.find(
                        occ => occ.category === categoryFromUrl && 
                               occ.teamName === teamNameFromUrl
                    );
                }
            }
            
            if (!selectedOcc && categoryFromUrl) {
                selectedOcc = selectedTeamDetails.occurrences.find(
                    occ => occ.category === categoryFromUrl
                );
            }
            
            if (!selectedOcc && selectedTeamDetails.occurrences.length > 0) {
                selectedOcc = selectedTeamDetails.occurrences[0];
                setSelectedTeamDetails(prev => ({
                    ...prev,
                    teamName: selectedOcc.teamName,
                    category: selectedOcc.category
                }));
            }
            
            if (selectedOcc) {
                let categoryName = selectedOcc.category;
                if (categoryIdToNameMap[categoryName]) {
                    categoryName = categoryIdToNameMap[categoryName];
                }

                setIsLoadingEvents(true);
                
                if (window.__eventsLoadingTimeout) {
                    clearTimeout(window.__eventsLoadingTimeout);
                }
                window.__eventsLoadingTimeout = setTimeout(() => {
                    setIsLoadingEvents(false);
                    window.__eventsLoadingTimeout = null;
                }, 5000);
                
                loadTeamRoster(selectedOcc.teamName, categoryName);
                
                setIsUrlDetailLoading(false);
            }
        } else {
            if (rosterUnsubscribe) {
                try {
                    rosterUnsubscribe();
                } catch (e) {}
                setRosterUnsubscribe(null);
            }
            setTeamRoster([]);
            setIsLoadingRoster(false);
            setRosterTeamName('');
            setRosterCategoryName('');
            setMembersStats({});
            
            // 🔥 NOVÉ: Ak URL neobsahuje detail tímu, vypneme URL loading
            // (aby sa zobrazila tabuľka všetkých tímov)
            if (!selectedTeamDetails) {
                setIsUrlDetailLoading(false);
            }
        }
    }, [selectedTeamDetails, categoryIdToNameMap]);

    const updateUrlHash = (teamName, categoryName = null) => {
        let hashParts = [];
        if (categoryName) {
            const normalizedCategory = categoryName.replace(/\s+/g, ' ').trim();
            let encodedCategory = normalizedCategory.replace(/ - /g, '___TRIPLE_DASH___');
            encodedCategory = encodedCategory.replace(/ /g, '-');
            encodedCategory = encodedCategory.replace(/___TRIPLE_DASH___/g, '---');
            hashParts.push(`category=${encodeURIComponent(encodedCategory)}`);
        }
        if (teamName) {
            const normalizedTeam = teamName.replace(/\s+/g, ' ').trim();
            let encodedTeam = normalizedTeam.replace(/ - /g, '___TRIPLE_DASH___');
            encodedTeam = encodedTeam.replace(/ /g, '-');
            encodedTeam = encodedTeam.replace(/___TRIPLE_DASH___/g, '---');
            hashParts.push(`team=${encodeURIComponent(encodedTeam)}`);
        }
        
        if (hashParts.length > 0) {
            window.location.hash = hashParts.join('&');
        } else {
            window.location.hash = '';
        }
    };

    const parseUrlHash = () => {
        const hash = window.location.hash;
        if (hash && hash.startsWith('#')) {
            const params = hash.substring(1).split('&');
            const result = { teamName: null, categoryName: null };
            
            params.forEach(param => {
                const [key, value] = param.split('=');
                if (key === 'team') {
                    let decoded = decodeURIComponent(value);
                    decoded = decoded.replace(/---/g, '___TRIPLE_DASH___');
                    decoded = decoded.replace(/-/g, ' ');
                    decoded = decoded.replace(/___TRIPLE_DASH___/g, ' - ');
                    result.teamName = decoded.replace(/\s+/g, ' ').trim();
                } else if (key === 'category') {
                    let decoded = decodeURIComponent(value);
                    decoded = decoded.replace(/---/g, '___TRIPLE_DASH___');
                    decoded = decoded.replace(/-/g, ' ');
                    decoded = decoded.replace(/___TRIPLE_DASH___/g, ' - ');
                    result.categoryName = decoded.replace(/\s+/g, ' ').trim();
                }
            });
            
            return result;
        }
        return { teamName: null, categoryName: null };
    };

    const getCategoryFromUrl = () => {
        const { categoryName } = parseUrlHash();
        return categoryName;
    };

    useEffect(() => {
        if (allTeams.length > 0 && categoryIdToNameMap && Object.keys(categoryIdToNameMap).length > 0 && isInitialLoad) {
            const { teamName: teamNameFromUrl, categoryName: categoryNameFromUrl } = parseUrlHash();
            
            let categoryIdFromUrl = '';
            let categoryNameToStore = null;
            
            if (categoryNameFromUrl) {
                const categoryId = Object.keys(categoryIdToNameMap).find(id => categoryIdToNameMap[id] === categoryNameFromUrl);
                if (categoryId) {
                    categoryIdFromUrl = categoryId;
                    categoryNameToStore = categoryNameFromUrl;
                }
            }
            
            if (categoryIdFromUrl) {
                setSelectedCategoryId(categoryIdFromUrl);
            }
            
            if (teamNameFromUrl) {
                let teamOccurrences = allTeams
                    .filter(team => team.teamName === teamNameFromUrl)
                    .map(team => ({
                        category: team.category,
                        teamName: team.teamName,
                        uid: team.uid,
                        id: team.id,
                        groupName: team.groupName,
                        order: team.order
                    }));
        
                if (teamOccurrences.length === 0) {
                    const baseTeamNameFromUrl = removeSuffix(teamNameFromUrl);
                    teamOccurrences = allTeams
                        .filter(team => {
                            let cleanName = removeSuffix(team.teamName);
                            if (team.category && cleanName.startsWith(team.category + ' ')) {
                                cleanName = cleanName.substring(team.category.length + 1).trim();
                            }
                            cleanName = removeSuffix(cleanName);
                            return cleanName === baseTeamNameFromUrl;
                        })
                        .map(team => ({
                            category: team.category,
                            teamName: team.teamName,
                            uid: team.uid,
                            id: team.id,
                            groupName: team.groupName,
                            order: team.order
                        }));
                }
        
                if (teamOccurrences.length > 0) {                    
                    const baseTeamName = removeSuffix(teamNameFromUrl);
                    const allOccurrences = allTeams
                        .filter(team => {
                            let cleanName = removeSuffix(team.teamName);
                            if (team.category && cleanName.startsWith(team.category + ' ')) {
                                cleanName = cleanName.substring(team.category.length + 1).trim();
                            }
                            cleanName = removeSuffix(cleanName);
                            return cleanName === baseTeamName;
                        })
                        .map(team => ({
                            category: team.category,
                            teamName: team.teamName,
                            uid: team.uid,
                            id: team.id,
                            groupName: team.groupName,
                            order: team.order
                        }));
                    
                    let selectedTeamName = teamNameFromUrl;
                    if (categoryNameFromUrl) {
                        const exactMatch = teamOccurrences.find(occ => occ.category === categoryNameFromUrl);
                        if (exactMatch) {
                            selectedTeamName = exactMatch.teamName;
                        }
                    }

                    setIsLoadingEvents(true);

                    if (window.__eventsLoadingTimeout) {
                        clearTimeout(window.__eventsLoadingTimeout);
                    }
                    window.__eventsLoadingTimeout = setTimeout(() => {
                        setIsLoadingEvents(false);
                        window.__eventsLoadingTimeout = null;
                    }, 5000);
                    
                    setSelectedTeamDetails({
                        teamName: selectedTeamName,
                        category: categoryNameToStore,
                        occurrences: allOccurrences
                    });
                }
            }
            setIsInitialLoad(false);
        }
    }, [allTeams, categoryIdToNameMap, isInitialLoad]);

    useEffect(() => {
        if (!window.db) return;

        const unsubscribeUsers = onSnapshot(query(collection(window.db, 'users')), (querySnapshot) => {
            let userTeamsList = [];
            querySnapshot.forEach((doc) => {
                const userData = doc.data();
                if (userData && userData.teams) {
                    Object.entries(userData.teams).forEach(([categoryName, teamArray]) => {
                        if (Array.isArray(teamArray)) {
                            teamArray.forEach(team => {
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
                    });
                }
            });
            setAllTeams(userTeamsList);
        });

        const unsubscribeCategories = onSnapshot(doc(window.db, 'settings', 'categories'), (docSnap) => {
            const categoryIdToName = {};
            if (docSnap.exists()) {
                const categoryData = docSnap.data();
                Object.entries(categoryData).forEach(([categoryId, categoryObject]) => {
                    if (categoryObject && categoryObject.name) {
                        categoryIdToName[categoryId] = categoryObject.name;
                    }
                });
            }
            setCategoryIdToNameMap(categoryIdToName);
        });

        return () => {
            unsubscribeUsers();
            unsubscribeCategories();
        };
    }, []);

    useEffect(() => {
        const handleHashChange = () => {
            if (!isInitialLoad) {
                const { teamName: teamNameFromUrl, categoryName: categoryNameFromUrl } = parseUrlHash();
                
                let newCategoryId = '';
                if (categoryNameFromUrl) {
                    const categoryId = Object.keys(categoryIdToNameMap).find(id => categoryIdToNameMap[id] === categoryNameFromUrl);
                    if (categoryId) {
                        newCategoryId = categoryId;
                    }
                }
                
                setSelectedCategoryId(newCategoryId);
                
                if (teamNameFromUrl) {
                    let teamOccurrences = allTeams
                        .filter(team => team.teamName === teamNameFromUrl)
                        .map(team => ({
                            category: team.category,
                            teamName: team.teamName,
                            uid: team.uid,
                            id: team.id,
                            groupName: team.groupName,
                            order: team.order
                        }));
                    
                    if (teamOccurrences.length === 0) {
                        const baseTeamNameFromUrl = removeSuffix(teamNameFromUrl);
                        teamOccurrences = allTeams
                            .filter(team => {
                                let cleanName = removeSuffix(team.teamName);
                                if (team.category && cleanName.startsWith(team.category + ' ')) {
                                    cleanName = cleanName.substring(team.category.length + 1).trim();
                                }
                                cleanName = removeSuffix(cleanName);
                                return cleanName === baseTeamNameFromUrl;
                            })
                            .map(team => ({
                                category: team.category,
                                teamName: team.teamName,
                                uid: team.uid,
                                id: team.id,
                                groupName: team.groupName,
                                order: team.order
                            }));
                    }
                    
                    if (teamOccurrences.length > 0) {
                        const baseTeamName = removeSuffix(teamNameFromUrl);
                        const allOccurrences = allTeams
                            .filter(team => {
                                let cleanName = removeSuffix(team.teamName);
                                if (team.category && cleanName.startsWith(team.category + ' ')) {
                                    cleanName = cleanName.substring(team.category.length + 1).trim();
                                }
                                cleanName = removeSuffix(cleanName);
                                return cleanName === baseTeamName;
                            })
                            .map(team => ({
                                category: team.category,
                                teamName: team.teamName,
                                uid: team.uid,
                                id: team.id,
                                groupName: team.groupName,
                                order: team.order
                            }));
                        
                        let selectedTeamName = teamNameFromUrl;
                        if (categoryNameFromUrl) {
                            const exactMatch = teamOccurrences.find(occ => occ.category === categoryNameFromUrl);
                            if (exactMatch) {
                                selectedTeamName = exactMatch.teamName;
                            }
                        }

                        setIsLoadingEvents(true);

                        if (window.__eventsLoadingTimeout) {
                            clearTimeout(window.__eventsLoadingTimeout);
                        }
                        window.__eventsLoadingTimeout = setTimeout(() => {
                            setIsLoadingEvents(false);
                            window.__eventsLoadingTimeout = null;
                        }, 5000);
                        
                        setSelectedTeamDetails({
                            teamName: selectedTeamName,
                            category: categoryNameFromUrl || null,
                            occurrences: allOccurrences
                        });
                    } else {
                        setSelectedTeamDetails(null);
                    }
                } else {
                    setSelectedTeamDetails(null);
                }
            }
        };
    
        window.addEventListener('hashchange', handleHashChange);
        return () => window.removeEventListener('hashchange', handleHashChange);
    }, [allTeams, categoryIdToNameMap, isInitialLoad, selectedTeamDetails]);

    const getTableData = () => {
        if (allTeams.length === 0 || Object.keys(categoryIdToNameMap).length === 0) {
            return { teamNames: [], categoryNames: [], matrix: {} };
        }

        const categoryNames = Object.values(categoryIdToNameMap).sort((a, b) => slovakCollator.compare(a, b));
        
        const cleanedTeams = allTeams.map(team => ({
            ...team,
            cleanName: removeSuffix(team.teamName)
        }));
        
        const teamNamesSet = new Set();
        cleanedTeams.forEach(team => {
            let cleanName = team.cleanName;
            if (team.category && cleanName.startsWith(team.category + ' ')) {
                cleanName = cleanName.substring(team.category.length + 1).trim();
            }
            cleanName = removeSuffix(cleanName);
            
            if (selectedTeamNameFilter && !cleanName.toLowerCase().includes(selectedTeamNameFilter.toLowerCase())) {
                return;
            }
            teamNamesSet.add(cleanName);
        });
        
        const teamNames = Array.from(teamNamesSet).sort((a, b) => slovakCollator.compare(a, b));
        
        const matrix = {};
        teamNames.forEach(name => {
            matrix[name] = {};
            categoryNames.forEach(cat => {
                const count = cleanedTeams.filter(team => {
                    let cleanName = team.cleanName;
                    if (team.category && cleanName.startsWith(team.category + ' ')) {
                        cleanName = cleanName.substring(team.category.length + 1).trim();
                    }
                    cleanName = removeSuffix(cleanName);
                    return team.category === cat && cleanName === name;
                }).length;
                matrix[name][cat] = count;
            });
        });

        return { teamNames, categoryNames, matrix };
    };

    const { teamNames, categoryNames, matrix } = getTableData();
    const filteredCategoryNames = categoryNames;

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

    const handleCategoryHeaderClick = (categoryName) => {
        const categoryId = Object.keys(categoryIdToNameMap).find(id => categoryIdToNameMap[id] === categoryName);
        if (categoryId) {
            if (selectedCategoryId === categoryId) {
                setSelectedCategoryId('');
                if (selectedTeamDetails) {
                    const normalizedTeam = selectedTeamDetails.teamName.replace(/\s+/g, ' ').trim();
                    updateUrlHash(normalizedTeam, null);
                } else {
                    updateUrlHash(null);
                }
            } else {
                setSelectedCategoryId(categoryId);
                if (selectedTeamDetails) {
                    const normalizedTeam = selectedTeamDetails.teamName.replace(/\s+/g, ' ').trim();
                    updateUrlHash(normalizedTeam, categoryName);
                } else {
                    updateUrlHash(null, categoryName);
                }
            }
        }
    };

    const handleTeamNameClick = (teamName) => {
        const normalizedTeamName = teamName.replace(/\s+/g, ' ').trim();
        const currentCategoryName = selectedCategoryId ? categoryIdToNameMap[selectedCategoryId] : null;
        const baseTeamName = removeSuffix(normalizedTeamName);
        
        const teamOccurrences = allTeams
            .filter(team => {
                const cleanName = removeSuffix(team.teamName);
                return cleanName === baseTeamName;
            })
            .map(team => ({
                category: team.category,
                teamName: team.teamName,
                uid: team.uid,
                id: team.id,
                groupName: team.groupName,
                order: team.order
            }));
    
        if (teamOccurrences.length > 0) {
            setTeamEventsFilter(null);
            setTeamRoster([]);
            setMembersStats({});
            setIsLoadingRoster(true);
            setIsLoadingEvents(true);
          
            setSelectedTeamDetails({
                teamName: normalizedTeamName,
                category: currentCategoryName,
                occurrences: teamOccurrences
            });
            updateUrlHash(normalizedTeamName, currentCategoryName);
            
            if (window.__eventsLoadingTimeout) {
                clearTimeout(window.__eventsLoadingTimeout);
            }
            window.__eventsLoadingTimeout = setTimeout(() => {
                setIsLoadingEvents(false);
                window.__eventsLoadingTimeout = null;
            }, 5000);
        }
    };

    const closeTeamDetails = () => {
        const { categoryName: categoryNameFromUrl } = parseUrlHash();

        if (window.__eventsLoadingTimeout) {
            clearTimeout(window.__eventsLoadingTimeout);
            window.__eventsLoadingTimeout = null;
        }
        
        if (rosterUnsubscribe) {
            try {
                rosterUnsubscribe();
            } catch (e) {}
            setRosterUnsubscribe(null);
        }
      
        setTeamEventsFilter(null);  
        setSelectedTeamDetails(null);
        setTeamRoster([]);
        setRosterTeamName('');
        setRosterCategoryName('');
        setMembersStats({});
        setIsLoadingEvents(false);
        
        if (categoryNameFromUrl) {
            const categoryId = Object.keys(categoryIdToNameMap).find(id => categoryIdToNameMap[id] === categoryNameFromUrl);
            if (categoryId) {
                setSelectedCategoryId(categoryId);
            }
        } else {
            setSelectedCategoryId('');
        }
        
        updateUrlHash(null, categoryNameFromUrl || null);
    };

    const handleTeamOccurrenceClick = (occ) => {
        const normalizedTeamName = occ.teamName.replace(/\s+/g, ' ').trim();
        const normalizedCategory = occ.category.replace(/\s+/g, ' ').trim();        

        const hashParts = [];
        if (normalizedCategory) {
            let encodedCategory = normalizedCategory.replace(/ - /g, '___TRIPLE_DASH___');
            encodedCategory = encodedCategory.replace(/ /g, '-');
            encodedCategory = encodedCategory.replace(/___TRIPLE_DASH___/g, '---');
            hashParts.push(`category=${encodeURIComponent(encodedCategory)}`);
        }
        if (normalizedTeamName) {
            let encodedTeam = normalizedTeamName.replace(/ - /g, '___TRIPLE_DASH___');
            encodedTeam = encodedTeam.replace(/ /g, '-');
            encodedTeam = encodedTeam.replace(/___TRIPLE_DASH___/g, '---');
            hashParts.push(`team=${encodeURIComponent(encodedTeam)}`);
        }

        const newHash = hashParts.length > 0 ? `#${hashParts.join('&')}` : '';
        if (window.location.hash !== newHash) {
            window.history.replaceState(null, '', newHash);
        }

        const baseTeamName = removeSuffix(normalizedTeamName);
        const allOccurrences = allTeams
            .filter(team => {
                const cleanName = removeSuffix(team.teamName);
                return cleanName === baseTeamName;
            })
            .map(team => ({
                category: team.category,
                teamName: team.teamName,
                uid: team.uid,
                id: team.id,
                groupName: team.groupName,
                order: team.order
            }));
    
        // 🔥 VYČISTENIE OBSAHU A NASTAVENIE LOADING STAVOV
        setTeamEventsFilter(null);
        setTeamRoster([]);
        setMembersStats({});
        setIsLoadingRoster(true);
        setIsLoadingEvents(true);
    
        setSelectedTeamDetails({
            teamName: normalizedTeamName,
            category: normalizedCategory,
            occurrences: allOccurrences
        });
    
        let categoryName = occ.category;
        if (categoryIdToNameMap[categoryName]) {
            categoryName = categoryIdToNameMap[categoryName];
        }
        loadTeamRoster(occ.teamName, categoryName);
        
        // 🔥 FALLBACK: Ak sa TeamEventsList nevykreslí, po 8s vypneme loading.
        if (window.__eventsLoadingTimeout) {
            clearTimeout(window.__eventsLoadingTimeout);
        }
        window.__eventsLoadingTimeout = setTimeout(() => {
            setIsLoadingEvents(false);
            window.__eventsLoadingTimeout = null;
        }, 5000);
    };
        
    const renderTeamRoster = () => {
        const categoryFromUrl = getCategoryFromUrl();
        const hasCategoryInUrl = !!categoryFromUrl;
        
        if (!hasCategoryInUrl) {
            return null;
        }
        
        if (!isRostersVisible) {
            return null;
        }
        
        if (!selectedTeamDetails) return null;
        
        if (isLoadingRoster) {
            return React.createElement(
                'div',
                { className: 'mt-4 bg-white rounded-xl shadow-xl p-6' },
                React.createElement(
                    'div',
                    { className: 'text-center text-gray-500 py-4' },
                    React.createElement('div', { className: 'animate-spin rounded-full h-6 w-6 border-b-2 border-gray-400 mx-auto' }),
                    React.createElement('p', { className: 'text-sm mt-2' }, 'Načítavam súpisku tímu...')
                )
            );
        }
        
        const displayTeamName = rosterTeamName || selectedTeamDetails?.teamName || '';
        const displayCategoryName = rosterCategoryName || selectedTeamDetails?.category || '';
        
        if (!teamRoster || teamRoster.length === 0) {
            return React.createElement(
                'div',
                { className: 'mt-4 bg-white rounded-xl shadow-xl p-6' },
                React.createElement(
                    'h3',
                    { className: 'text-lg font-semibold text-gray-700 mb-2' },
                    `Súpiska tímu: ${displayTeamName}`
                ),
                React.createElement(
                    'p',
                    { className: 'text-gray-500' },
                    'Tento tím momentálne nemá žiadnych hráčov v súpiske.'
                )
            );
        }
        
        const players = teamRoster.filter(m => m.type === 'Hráč').sort((a, b) => {
            const aNum = parseInt(a.jerseyNumber) || 999;
            const bNum = parseInt(b.jerseyNumber) || 999;
            return aNum - bNum;
        });
        const rtMembers = teamRoster.filter(m => m.type !== 'Hráč');
        const sortedRoster = [...players, ...rtMembers];
        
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
                    exclusions: 0
                };
            }
            return stats;
        };        
        
        return React.createElement(
            'div',
            { className: 'mt-4 bg-white rounded-xl shadow-xl p-6 overflow-hidden' },
            React.createElement(
                'div',
                { className: 'flex justify-between items-center mb-4' },
                React.createElement(
                    'h3',
                    { className: 'text-lg font-semibold text-gray-700' },
                    `Súpiska tímu: ${displayTeamName}`
                ),
                React.createElement(
                    'span',
                    { className: 'text-sm text-gray-500' },
                    `Kategória: ${displayCategoryName}`
                )
            ),
            React.createElement(
                'div',
                { className: 'overflow-x-auto' },
                React.createElement(
                    'table',
                    { className: 'w-full border-collapse text-sm' },
                    React.createElement(
                        'thead',
                        { className: 'bg-gray-100 sticky top-0' },
                        React.createElement(
                            'tr',
                            { className: 'border-b border-gray-200' },
                            React.createElement('th', { className: 'px-2 py-2 text-left text-xs font-medium text-gray-500', style: { width: '30px' } }, ''),
                            React.createElement('th', { className: 'px-2 py-2 text-left text-xs font-medium text-gray-500', style: { width: '40px' } }, 'Č.'),
                            React.createElement('th', { className: 'px-2 py-2 text-left text-xs font-medium text-gray-500' }, 'Meno a priezvisko'),
                            React.createElement('th', { className: 'px-2 py-2 text-center text-xs font-medium text-gray-500', style: { width: '45px' } }, 
                                React.createElement('div', { className: 'flex flex-col items-center' },
                                    React.createElement('i', { className: 'fa-solid fa-futbol text-green-600 text-sm' }),
                                    React.createElement('span', { className: 'text-xs mt-0.5' }, 'Gól')
                                )
                            ),
                            React.createElement('th', { className: 'px-2 py-2 text-center text-xs font-medium text-gray-500', style: { width: '55px' } }, 
                                React.createElement('div', { className: 'flex flex-col items-center' },
                                    React.createElement('i', { className: 'fa-solid fa-futbol text-teal-500 text-sm' }),
                                    React.createElement('span', { className: 'text-xs mt-0.5' }, '7m')
                                )
                            ),
                            React.createElement('th', { className: 'px-2 py-2 text-center text-xs font-medium text-gray-500', style: { width: '45px' } }, 
                                React.createElement('div', { className: 'flex flex-col items-center' },
                                    React.createElement('i', { className: 'fa-solid fa-square text-yellow-500 text-sm' }),
                                    React.createElement('span', { className: 'text-xs mt-0.5' }, 'ŽK')
                                )
                            ),
                            React.createElement('th', { className: 'px-2 py-2 text-center text-xs font-medium text-gray-500', style: { width: '45px' } }, 
                                React.createElement('div', { className: 'flex flex-col items-center' },
                                    React.createElement('i', { className: 'fa-solid fa-square text-red-600 text-sm' }),
                                    React.createElement('span', { className: 'text-xs mt-0.5' }, 'ČK')
                                )
                            ),
                            React.createElement('th', { className: 'px-2 py-2 text-center text-xs font-medium text-gray-500', style: { width: '45px' } }, 
                                React.createElement('div', { className: 'flex flex-col items-center' },
                                    React.createElement('i', { className: 'fa-solid fa-square text-blue-500 text-sm' }),
                                    React.createElement('span', { className: 'text-xs mt-0.5' }, 'MK')
                                )
                            ),
                            React.createElement('th', { className: 'px-2 py-2 text-center text-xs font-medium text-gray-500', style: { width: '55px' } }, 
                                React.createElement('div', { className: 'flex flex-col items-center' },
                                    React.createElement('i', { className: 'fa-solid fa-clock text-orange-500 text-sm' }),
                                    React.createElement('span', { className: 'text-xs mt-0.5' }, 'Vylúč.')
                                )
                            )
                        )
                    ),
                    React.createElement(
                        'tbody',
                        { className: 'divide-y divide-gray-100' },
                        sortedRoster.map((member, index) => {
                            const fullName = `${member.firstName || ''} ${member.lastName || ''}`.trim() || 'Neznámy';
                            const stats = getMemberStats(member);
                            const totalPenalties = stats.convertedPenalties + stats.missedPenalties;
                            const penaltiesDisplay = totalPenalties > 0 ? `${stats.convertedPenalties}/${totalPenalties}` : '';                            
                            
                            const memberIcon = member.type === 'Hráč' 
                                ? React.createElement('i', { className: 'fa-solid fa-user text-gray-500 text-sm' })
                                : (member.type === 'Člen RT (muž)' 
                                    ? React.createElement('i', { className: 'fa-solid fa-user-tie text-blue-500 text-sm' })
                                    : (member.type === 'Člen RT (žena)'
                                        ? React.createElement('i', { className: 'fa-solid fa-user-tie text-red-500 text-sm' })
                                        : React.createElement('i', { className: 'fa-solid fa-user text-gray-400 text-sm' })));
                            
                            const rowClass = index % 2 === 0 ? 'bg-white hover:bg-gray-50' : 'bg-gray-50 hover:bg-gray-100';
                            
                            return React.createElement(
                                'tr',
                                { 
                                    key: `${member.type}_${member.originalIndex || index}`,
                                    className: `${rowClass} transition-colors cursor-default`
                                },
                                React.createElement('td', { className: 'px-2 py-2 text-center' }, memberIcon),
                                React.createElement('td', { className: 'px-2 py-2 font-mono font-medium text-gray-700 text-center' }, member.jerseyNumber || ''),
                                React.createElement('td', { className: 'px-2 py-2 text-gray-800' }, fullName),
                                React.createElement('td', { className: 'px-2 py-2 text-center font-bold text-green-600' }, stats.goals > 0 ? stats.goals : ''),
                                React.createElement('td', { className: 'px-2 py-2 text-center font-medium text-teal-600' }, penaltiesDisplay),
                                React.createElement('td', { className: 'px-2 py-2 text-center font-bold text-yellow-600' }, stats.yellowCards > 0 ? stats.yellowCards : ''),
                                React.createElement('td', { className: 'px-2 py-2 text-center font-bold text-red-600' }, stats.redCards > 0 ? stats.redCards : ''),
                                React.createElement('td', { className: 'px-2 py-2 text-center font-bold text-blue-600' }, stats.blueCards > 0 ? stats.blueCards : ''),
                                React.createElement('td', { className: 'px-2 py-2 text-center font-bold text-orange-600' }, stats.exclusions > 0 ? stats.exclusions : '')
                            );
                        })
                    )
                )
            ),
            React.createElement(
                'div',
                { className: 'mt-4 pt-3 border-t border-gray-200 text-xs text-gray-400' },
                `Počet členov: ${teamRoster.length}`
            )
        );
    };

    // 🔥 NOVÉ: Ak URL obsahuje detail tímu, ale ešte nemáme načítané dáta,
    // zobrazíme loading namiesto tabuľky všetkých tímov
    const { teamName: teamNameFromUrl, categoryName: categoryNameFromUrl } = parseUrlHash();
    const hasUrlDetail = !!(teamNameFromUrl || categoryNameFromUrl);
    const isWaitingForUrlDetail = hasUrlDetail && !selectedTeamDetails && (allTeams.length === 0 || Object.keys(categoryIdToNameMap).length === 0);

    // 🔥 ROZŠÍRENÁ PODMIENKA: Loading zobrazíme aj vtedy, ak:
    // 1) čakáme na URL detail (pôvodná podmienka), ALEBO
    // 2) máme vybraný tím (selectedTeamDetails) a ešte sa načítavajú udalosti tímu (isLoadingEvents)
    const shouldShowLoading = 
        isWaitingForUrlDetail || 
        (hasUrlDetail && selectedTeamDetails && (isLoadingEvents || isLoadingRoster));

    if (shouldShowLoading) {
        return React.createElement(
            'div',
            { className: 'flex items-center justify-center min-h-screen' },
            React.createElement(
                'div',
                { className: 'text-center text-gray-500' },
                React.createElement('div', { 
                    className: 'animate-spin rounded-full h-10 w-10 border-b-2 border-blue-500 mx-auto' 
                }),
                React.createElement('p', { className: 'text-sm mt-3' }, 'Načítavam...')
            )
        );
    }

    const renderTeamDetails = () => {
        if (!selectedTeamDetails) return null;
    
        const categoryFromUrl = getCategoryFromUrl();
        const hasCategoryInUrl = !!categoryFromUrl;
    
        const sortedOccurrences = [...selectedTeamDetails.occurrences].sort((a, b) => {
            const categoryCompare = slovakCollator.compare(a.category, b.category);
            if (categoryCompare !== 0) return categoryCompare;
            return slovakCollator.compare(a.teamName, b.teamName);
        });
    
        let categoryId = null;
        const currentCategoryName = selectedTeamDetails.category || categoryFromUrl;
        if (currentCategoryName) {
            const foundId = Object.keys(categoryIdToNameMap).find(id => categoryIdToNameMap[id] === currentCategoryName);
            if (foundId) categoryId = foundId;
        }
    
        const isAnyButtonSelected = hasCategoryInUrl && 
                                    selectedTeamDetails.category !== null &&
                                    selectedTeamDetails.category !== undefined;
    
        return React.createElement(
            'div',
            { className: 'w-full' },
            React.createElement(
                'div',
                { className: 'mb-6' },
                React.createElement(
                    'div',
                    { className: 'flex justify-between items-center' },
                    React.createElement(
                        'div',
                        null,
                        React.createElement(
                            'button',
                            {
                                onClick: closeTeamDetails,
                                className: 'px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors flex items-center gap-2'
                            },
                            '← Späť na prehľad'
                        ),
                        React.createElement(
                            'h2',
                            { className: 'text-2xl font-bold text-gray-800 mt-4' },
                            `Tím: ${selectedTeamDetails.teamName}`
                        )
                    )
                )
            ),
            React.createElement(
                'div',
                { className: 'bg-white rounded-xl shadow-xl p-6' },
                React.createElement(
                    'h3',
                    { className: 'text-lg font-semibold text-gray-700 mb-4' },
                    'Tím v kategóriách:'
                ),
                React.createElement(
                    'div',
                    { className: 'flex flex-wrap gap-3 mt-2' },
                    sortedOccurrences.map((occ, index) => {
                        let isSelected = false;
                        if (hasCategoryInUrl) {
                            if (selectedTeamDetails.category === null) {
                                isSelected = occ.teamName === selectedTeamDetails.teamName;
                            } else {
                                isSelected = occ.category === selectedTeamDetails.category && 
                                           occ.teamName === selectedTeamDetails.teamName;
                            }
                        }
                        const buttonLabel = `${occ.category} | ${occ.teamName}`;
                        return React.createElement(
                            'button',
                            {
                                key: index,
                                className: `px-4 py-2 rounded-lg transition-colors text-sm font-medium ${
                                    hasCategoryInUrl && isSelected 
                                        ? 'bg-blue-500 text-white hover:bg-blue-600' 
                                        : 'bg-gray-300 text-gray-700 hover:bg-gray-400'
                                }`,
                                onClick: () => handleTeamOccurrenceClick(occ)
                            },
                            buttonLabel
                        );
                    })
                ),
                React.createElement(
                    'div',
                    { className: 'mt-6 pt-4 border-t border-gray-200 text-sm text-gray-500' },
                    `Celkový počet tímov: ${selectedTeamDetails.occurrences.length}`
                )
            ),
            // --- BOX S PREPÍNAČOM ZÁPASY / STRAVOVANIE / DOPRAVA ---
            // Zobrazí sa len ak je viditeľná aspoň jedna z verejných stránok
            // (matches, catering alebo transports)
            (isCateringVisible || isMatchesVisible || showTransportPage ) ? React.createElement(
                'div',
                { className: 'bg-white rounded-xl shadow-xl p-4 mt-4' },
                React.createElement(
                    'div',
                    { className: 'flex flex-wrap gap-3' },
                    // Tlačidlo "Zápasy" sa zobrazí len ak je verejná stránka matches
                    isMatchesVisible ? React.createElement(
                        'button',
                        {
                            onClick: () => {
                                setTeamEventsFilter((prev) => prev === 'matches' ? null : 'matches');
                            },
                            className: `px-5 py-2 rounded-lg transition-colors text-sm font-medium ${
                                teamEventsFilter === 'matches'
                                    ? 'bg-blue-500 text-white hover:bg-blue-600'
                                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                            }`
                        },
                        'Zápasy'
                    ) : null,
                    // Tlačidlo "Stravovanie" sa zobrazí len ak je verejná stránka catering
                    isCateringVisible ? React.createElement(
                        'button',
                        {
                            onClick: () => {
                                setTeamEventsFilter((prev) => prev === 'catering' ? null : 'catering');
                            },
                            className: `px-5 py-2 rounded-lg transition-colors text-sm font-medium ${
                                teamEventsFilter === 'catering'
                                    ? 'bg-blue-500 text-white hover:bg-blue-600'
                                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                            }`
                        },
                        'Stravovanie'
                    ) : null,
                    // Tlačidlo "Doprava" sa zobrazí len ak je v DB nastavené showTransportPage  === true
                    showTransportPage  ? React.createElement(
                        'button',
                        {
                            onClick: () => {
                                setTeamEventsFilter((prev) => prev === 'transports' ? null : 'transports');
                            },
                            className: `px-5 py-2 rounded-lg transition-colors text-sm font-medium ${
                                teamEventsFilter === 'transports'
                                    ? 'bg-blue-500 text-white hover:bg-blue-600'
                                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                            }`
                        },
                        'Doprava'
                    ) : null
                ),
                // Textový popis pod tlačidlami – zobrazí sa len ak je aspoň jedno tlačidlo viditeľné
                React.createElement(
                    'div',
                    { className: 'mt-3 text-xs text-gray-500' },
                    teamEventsFilter === 'matches'
                        ? 'Zobrazené: iba zápasy'
                        : teamEventsFilter === 'catering'
                            ? 'Zobrazené: iba stravovanie'
                            : teamEventsFilter === 'transports'
                                ? 'Zobrazené: iba doprava'
                                : 'Zobrazené: všetky udalosti (chronologicky)'
                )
            ) : null,
            // --- UDALOSTI TÍMU (zlúčené zápasy + stravovanie) ---
            // Zobrazí sa len ak je vybraný tím a aspoň jedna z verejných stránok je viditeľná
            (isAnyButtonSelected && (isCateringVisible || isMatchesVisible)) ? React.createElement(TeamEventsList, {
                key: `${selectedTeamDetails.teamName}|${selectedTeamDetails.category || categoryFromUrl || ''}|${matchesRefreshKey}`,
                teamName: selectedTeamDetails.teamName,
                categoryName: selectedTeamDetails.category || categoryFromUrl || '',
                categoryId: categoryId,
                filter: teamEventsFilter,
                refreshKey: matchesRefreshKey,
                isMatchesVisible: isMatchesVisible,
                isCateringVisible: isCateringVisible,
                isLoadingEvents: isLoadingEvents,
                setIsLoadingEvents: setIsLoadingEvents
            }) : null,
            renderTeamRoster()
        );
    };

    const renderOverviewTable = () => {
        if (teamNames.length === 0 || filteredCategoryNames.length === 0) {
            return React.createElement(
                'div',
                { className: 'text-center py-16 text-gray-500' },
                'Žiadne údaje.'
            );
        }

        const getTotalForTeam = (teamName) => {
            let total = 0;
            filteredCategoryNames.forEach(cat => {
                total += (matrix[teamName]?.[cat] || 0);
            });
            return total;
        };

        let filteredTeamNames = teamNames;
        if (selectedCategoryId) {
            const selectedCategoryName = categoryIdToNameMap[selectedCategoryId];
            filteredTeamNames = teamNames.filter(teamName => {
                const count = matrix[teamName]?.[selectedCategoryName] || 0;
                return count > 0;
            });
        }

        const sortedTeamNames = filteredTeamNames;

        if (sortedTeamNames.length === 0) {
            return React.createElement(
                'div',
                { className: 'text-center py-16 text-gray-500' },
                'Žiadne tímy v tejto kategórii.'
            );
        }

        return React.createElement(
            'div',
            { 
                className: 'w-full overflow-x-auto overflow-y-auto relative shadow-lg rounded-lg',
                ref: tableContainerRef,
                style: { maxHeight: maxTableHeight }
            },
            React.createElement(
                'table',
                { 
                    className: 'w-full border-collapse bg-white',
                    style: { minWidth: '600px' }
                },
                React.createElement(
                    'thead',
                    { className: 'bg-gray-800 text-white' },
                    React.createElement(
                        'tr',
                        null,
                        React.createElement(
                            'th',
                            { 
                                className: 'px-4 py-3 text-left font-semibold sticky left-0 bg-gray-800 z-20 border-r border-gray-600',
                                style: { ...COLUMN_WIDTHS.teamName, top: TOP_OFFSET }
                            },
                            'Názov tímu'
                        ),
                        filteredCategoryNames.map((catName) => {
                            const isSelected = selectedCategoryId && categoryIdToNameMap[selectedCategoryId] === catName;
                            
                            return React.createElement(
                                'th',
                                { 
                                    key: catName,
                                    onClick: () => handleCategoryHeaderClick(catName),
                                    className: `px-4 py-3 text-center font-semibold whitespace-nowrap cursor-pointer hover:bg-gray-700 transition-colors duration-200 sticky z-10 border-r border-gray-600 ${isSelected ? 'bg-[#1d4ed8]' : 'bg-gray-800'}`,
                                    style: { ...COLUMN_WIDTHS.category, top: TOP_OFFSET },
                                    title: isSelected ? 'Kliknite pre zrušenie filtra' : 'Kliknite pre filtrovanie podľa tejto kategórie'
                                },
                                React.createElement(
                                    'span',
                                    { className: 'flex items-center justify-center gap-1' },
                                    catName,
                                    isSelected && React.createElement('span', { className: 'text-xs ml-1' }, '✕')
                                )
                            );
                        }),
                        React.createElement(
                            'th',
                            { 
                                className: 'px-4 py-3 text-center font-semibold bg-gray-700 whitespace-nowrap sticky z-10',
                                style: { ...COLUMN_WIDTHS.total, top: TOP_OFFSET }
                            },
                            'Celkom'
                        )
                    )
                ),
                React.createElement(
                    'tbody',
                    null,
                    sortedTeamNames.map((teamName, rowIndex) => {
                        const total = getTotalForTeam(teamName);
                        const isEvenRow = rowIndex % 2 === 0;
                        
                        return React.createElement(
                            'tr',
                            { 
                                key: teamName,
                                className: `${isEvenRow ? 'bg-white' : 'bg-gray-50'} hover:bg-blue-50 transition-colors duration-150`
                            },
                            React.createElement(
                                'td',
                                { 
                                    className: 'px-4 py-3 font-medium text-gray-800 sticky left-0 bg-inherit z-10 border-r border-gray-200 cursor-pointer hover:text-blue-600 hover:underline',
                                    style: COLUMN_WIDTHS.teamName,
                                    onClick: () => handleTeamNameClick(teamName)
                                },
                                teamName
                            ),
                            filteredCategoryNames.map((catName) => {
                                const count = matrix[teamName]?.[catName] || 0;
                                return React.createElement(
                                    'td',
                                    { 
                                        key: catName,
                                        className: 'px-4 py-3 text-center font-semibold border-r border-gray-200',
                                        style: COLUMN_WIDTHS.category
                                    },
                                    count > 0 ? count : ''
                                );
                            }),
                            React.createElement(
                                'td',
                                { 
                                    className: `px-4 py-3 text-center font-bold ${total > 0 ? 'text-gray-800' : 'text-gray-400'}`,
                                    style: COLUMN_WIDTHS.total
                                },
                                total > 0 ? total : ''
                            )
                        );
                    })
                ),
                React.createElement(
                    'tfoot',
                    { className: 'bg-gray-200 font-semibold' },
                    React.createElement(
                        'tr',
                        null,
                        React.createElement(
                            'td',
                            { 
                                className: 'px-4 py-3 text-left text-gray-700 sticky left-0 bottom-0 bg-gray-200 z-20 border-r border-gray-300 border-t border-gray-400',
                                style: { ...COLUMN_WIDTHS.teamName, bottom: 0 }
                            },
                            'Celkom tímov'
                        ),
                        filteredCategoryNames.map((catName) => {
                            let totalInCategory = 0;
                            sortedTeamNames.forEach(teamName => {
                                totalInCategory += (matrix[teamName]?.[catName] || 0);
                            });
                            
                            return React.createElement(
                                'td',
                                { 
                                    key: catName,
                                    className: 'px-4 py-3 text-center text-gray-700 sticky bottom-0 bg-gray-200 z-10 border-r border-gray-300 border-t border-gray-400',
                                    style: { ...COLUMN_WIDTHS.category, bottom: 0 }
                                },
                                totalInCategory
                            );
                        }),
                        React.createElement(
                            'td',
                            { 
                                className: 'px-4 py-3 text-center text-gray-700 bg-gray-300 sticky bottom-0 z-10 border-t border-gray-400',
                                style: { ...COLUMN_WIDTHS.total, bottom: 0 }
                            },
                            sortedTeamNames.reduce((sum, name) => sum + getTotalForTeam(name), 0)
                        )
                    )
                )
            )
        );
    };

    const renderFilters = () => {
        return React.createElement(
            'div',
            { className: 'flex flex-wrap gap-4 mb-6 items-end' },
            React.createElement(
                'div',
                { className: 'flex flex-col flex-1 min-w-[200px]' },
                React.createElement('label', { className: 'text-sm font-medium text-gray-600 mb-1' }, 'Hľadať tím'),
                React.createElement(
                    'input',
                    {
                        type: 'text',
                        value: selectedTeamNameFilter,
                        onChange: (e) => setSelectedTeamNameFilter(e.target.value),
                        placeholder: 'Zadajte názov tímu...',
                        className: 'px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500'
                    }
                )
            ),
            (selectedCategoryId || selectedTeamNameFilter) && React.createElement(
                'button',
                {
                    onClick: () => {
                        setSelectedCategoryId('');
                        setSelectedTeamNameFilter('');
                        if (selectedTeamDetails) {
                            const normalizedTeam = selectedTeamDetails.teamName.replace(/\s+/g, ' ').trim();
                            updateUrlHash(normalizedTeam, null);
                        } else {
                            updateUrlHash(null);
                        }
                    },
                    className: 'px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors'
                },
                'Vymazať filtre ✕'
            )
        );
    };

    const renderMainContent = () => {
        if (selectedTeamDetails) {
            return renderTeamDetails();
        }

        return React.createElement(
            React.Fragment,
            null,
            renderFilters(),
            React.createElement(
                'div',
                { className: 'bg-white rounded-xl shadow-xl p-4' },
                renderOverviewTable()
            )
        );
    };

    return React.createElement(
        'div',
        { className: 'flex flex-col w-full p-4 relative text-[87.5%]' },
        React.createElement(NotificationPortal, null),
        React.createElement(
            'div',
            { className: 'mb-6' },
            React.createElement(
                'h1',
                { className: 'text-3xl font-bold text-gray-800 text-center' },
                selectedTeamDetails ? `Detail tímu: ${selectedTeamDetails.teamName}` : 'Prehľad tímov podľa kategórií'
            ),
            React.createElement(
                'p',
                { className: 'text-center text-gray-500 mt-1' },
                selectedTeamDetails ? 'Kliknutím na tlačidlo vyberiete konkrétny tím' : 'Kliknite na názov tímu pre zobrazenie detailov'
            )
        ),
        renderMainContent()
    );
};

let isEmailSyncListenerSetup = false;

const handleDataUpdateAndRender = (event) => {
    const userProfileData = event?.detail || null;
    const rootElement = document.getElementById('root');
    
    if (!rootElement || typeof ReactDOM === 'undefined' || typeof React === 'undefined') {
        return;
    }

    try {
        const root = ReactDOM.createRoot(rootElement);
        root.render(React.createElement(TeamsOverviewApp, { 
            userProfileData: userProfileData || null 
        }));
        
        if (window.auth && window.db && !isEmailSyncListenerSetup && userProfileData) {
            onAuthStateChanged(window.auth, async (user) => {
                if (user) {
                    try {
                        const userProfileRef = doc(window.db, 'users', user.uid);
                        const docSnap = await getDoc(userProfileRef);
                        if (docSnap.exists()) {
                            const firestoreEmail = docSnap.data().email;
                            if (user.email !== firestoreEmail) {
                                await updateDoc(userProfileRef, { email: user.email });
                                const notificationsCollectionRef = collection(window.db, 'notifications');
                                await addDoc(notificationsCollectionRef, {
                                    userEmail: user.email,
                                    changes: `zmena: e-mailovej adresy z '${firestoreEmail}' na '${user.email}'.`,
                                    timestamp: new Date(),
                                });
                            }
                        }
                    } catch (error) {
                    }
                }
            });
            isEmailSyncListenerSetup = true;
        }
    } catch (error) {
        rootElement.innerHTML = `
            <div class="text-center py-16">
                <p class="text-red-600 text-lg">Chyba pri načítaní aplikácie</p>
                <p class="text-gray-500 text-sm">${error.message}</p>
            </div>
        `;
    }
};

window.addEventListener('globalDataUpdated', handleDataUpdateAndRender);

const rootElement = document.getElementById('root');
if (rootElement && typeof ReactDOM !== 'undefined' && typeof React !== 'undefined') {
    const root = ReactDOM.createRoot(rootElement);
    root.render(React.createElement(TeamsOverviewApp, { 
        userProfileData: window.globalUserProfileData || null 
    }));
}
