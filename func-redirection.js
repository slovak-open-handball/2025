// func-redirection.js
import {
    collection,
    getDocs
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
const waitForDb = (timeoutMs = 15000, intervalMs = 200) => {
    return new Promise((resolve, reject) => {
        if (window.db) {
            resolve(window.db);
            return;
        }
        const startTime = Date.now();
        const onDbInitialized = () => {
            if (window.db) {
                cleanup();
                resolve(window.db);
            }
        };
        const cleanup = () => {
            window.removeEventListener("dbInitialized", onDbInitialized);
            clearInterval(intervalId);
            clearTimeout(timeoutId);
        };
        window.addEventListener("dbInitialized", onDbInitialized);
        const intervalId = setInterval(() => {
            if (window.db) {
                cleanup();
                resolve(window.db);
                return;
            }
            if (Date.now() - startTime > timeoutMs) {
                cleanup();
                reject(new Error("Timeout: window.db nebola inicializovaná do " + timeoutMs + " ms."));
            }
        }, intervalMs);
        const timeoutId = setTimeout(() => {
            cleanup();
            reject(new Error("Timeout: window.db nebola inicializovaná do " + timeoutMs + " ms."));
        }, timeoutMs);
    });
};
const slugify = (text) => {
    if (!text) return "";
    const DASH_MARKER = "___DASH_SEP___";
    let s = String(text).trim().replace(/\s+-\s+/g, DASH_MARKER);
    s = s
        .replace(/\s+/g, "-")
        .replace(/[^\w\-áäčďéíĺľňóôŕšťúůýžÁÄČĎÉĹĽŇÓÔŔŠŤÚŮÝŽ]/g, "")
        .replace(/-+/g, "-")
        .replace(/^-+|-+$/g, "");
    s = s.split(DASH_MARKER).join("---");
    return s;
};
const buildTeamUrl = (categoryName, teamName) => {
    const categorySlug = slugify(categoryName);
    const teamSlug = slugify(teamName);
    return `teams#category=${categorySlug}&team=${teamSlug}`;
};
let allTeamsFlat = [];
let teamNameToCategoriesMap = new Map();
let knownCategoryNames = [];
let variantNameToCategoriesMap = new Map();
const textContainsKnownCategory = (text) => {
    if (!text) return null;
    const trimmed = String(text).trim();
    if (!trimmed) return null;
    if (knownCategoryNames.includes(trimmed)) return trimmed;
    const sorted = [...knownCategoryNames].sort((a, b) => b.length - a.length);
    for (const cat of sorted) {
        if (trimmed.includes(cat)) return cat;
    }
    return null;
};
const findCategoryFromMatchesData = (teamNameText, contextElement) => {
    if (!teamNameText) return null;
    try {
        const matchesData = window.matchesData || window.allMatches || [];
        if (!Array.isArray(matchesData) || matchesData.length === 0) return null;
        let matchId = null;
        let current = contextElement;
        while (current && current !== document.body) {
            if (current.dataset && current.dataset.matchId) {
                matchId = current.dataset.matchId;
                break;
            }
            current = current.parentNode;
        }
        if (matchId) {
            const found = matchesData.find(m => m.id === matchId);
            if (found) {
                const cat = found.categoryName ||
                    (found.categoryId && window.categoriesData ? window.categoriesData[found.categoryId] : null);
                if (cat) {
                    const verified = textContainsKnownCategory(cat);
                    if (verified) return verified;
                    return cat;
                }
            }
        }
        const trimmed = String(teamNameText).trim();
        for (const m of matchesData) {
            const home = m.homeTeamName || m.homeTeamIdentifier || '';
            const away = m.awayTeamName || m.awayTeamIdentifier || '';
            if (home === trimmed || away === trimmed) {
                const cat = m.categoryName ||
                    (m.categoryId && window.categoriesData ? window.categoriesData[m.categoryId] : null);
                if (cat) {
                    const verified = textContainsKnownCategory(cat);
                    if (verified) return verified;
                    return cat;
                }
            }
        }
    } catch (e) {}
    return null;
};
const findCategoryFromHeadings = (element, rootElement) => {
    let current = element;
    while (current && current !== rootElement) {
        const tag = current.nodeName?.toUpperCase();
        if (tag === "H1" || tag === "H2" || tag === "H3" || tag === "H4") {
            const found = textContainsKnownCategory(current.textContent);
            if (found) return found;
        }
        if (current.querySelector) {
            const heading = current.querySelector("h1, h2, h3, h4");
            if (heading) {
                const found = textContainsKnownCategory(heading.textContent);
                if (found) return found;
            }
        }
        current = current.parentNode;
    }
    return null;
};
const findCategoryFromTableRow = (element, rootElement) => {
    let current = element;
    while (current && current !== rootElement) {
        if (current.nodeName?.toUpperCase() === "TR") {
            const cells = current.querySelectorAll("td, th");
            for (const cell of cells) {
                const found = textContainsKnownCategory(cell.textContent);
                if (found) return found;
            }
            return null;
        }
        current = current.parentNode;
    }
    return null;
};
const findCategoryFromGroupTableHeader = (element, rootElement) => {
    let current = element;
    while (current && current !== rootElement) {
        const cls = current.className || "";
        if (typeof cls === "string" && /rounded-(xl|lg)/.test(cls) && /(shadow|border)/.test(cls)) {
            const header = current.querySelector(".px-6.py-4.border-b");
            if (header) {
                const h3 = header.querySelector("h3");
                if (h3) {
                    const text = (h3.textContent || "").trim();
                    const direct = textContainsKnownCategory(text);
                    if (direct) return direct;
                    const parts = text.split(/\s+-\s+/);
                    for (const part of parts) {
                        const found = textContainsKnownCategory(part);
                        if (found) return found;
                    }
                }
            }
            const heading = current.querySelector("h1, h2, h3, h4");
            if (heading) {
                const text = (heading.textContent || "").trim();
                const direct = textContainsKnownCategory(text);
                if (direct) return direct;
                const parts = text.split(/\s+-\s+/);
                for (const part of parts) {
                    const found = textContainsKnownCategory(part);
                    if (found) return found;
                }
            }
            return null;
        }
        current = current.parentNode;
    }
    return null;
};
const decodeFromURL = (text) => {
    if (!text) return '';
    try {
        return decodeURIComponent(text).replace(/-/g, ' ');
    } catch (e) {
        return text.replace(/-/g, ' ');
    }
};
const findCategoryFromUrlHash = () => {
    try {
        const hash = window.location.hash;
        if (!hash || hash === '#') return null;
        if (hash.startsWith('#match/')) return null;
        const params = new URLSearchParams(hash.substring(1));
        const category = params.get('category');
        if (category) {
            const decoded = decodeFromURL(category);
            const found = textContainsKnownCategory(decoded);
            if (found) return found;
            const found2 = textContainsKnownCategory(category);
            if (found2) return found2;
            return decoded;
        }
    } catch (e) {}
    return null;
};
const findCategoryFromActiveFilterButton = () => {
    try {
        const filterContainer = document.querySelector('.mb-6.space-y-3');
        if (!filterContainer) return null;
        const buttons = filterContainer.querySelectorAll('button');
        for (const btn of buttons) {
            const cls = btn.className || '';
            if (typeof cls === 'string' && cls.includes('text-white') && cls.includes('shadow-md')) {
                const text = (btn.textContent || '').trim();
                if (text === 'Všetky kategórie' || text.includes('Playoff')) continue;
                const found = textContainsKnownCategory(text);
                if (found) return found;
            }
        }
    } catch (e) {}
    return null;
};
const findCategoryFromGradientBox = (element, rootElement) => {
    let current = element;
    while (current && current !== rootElement) {
        const cls = current.className || "";
        if (typeof cls === "string" && /bg-gradient-to-r/.test(cls)) {
            let parent = current.parentNode;
            let safety = 0;
            while (parent && parent !== rootElement && safety < 5) {
                const parentCls = parent.className || "";
                if (typeof parentCls === "string" && /rounded-(xl|lg)/.test(parentCls)) {
                    const header = parent.querySelector(".bg-gray-50");
                    if (header) {
                        const found = textContainsKnownCategory(header.textContent);
                        if (found) return found;
                    }
                    const found = textContainsKnownCategory(parent.textContent);
                    if (found) return found;
                }
                parent = parent.parentNode;
                safety++;
            }
            const found = textContainsKnownCategory(current.textContent);
            if (found) return found;
        }
        current = current.parentNode;
    }
    return null;
};
const findCategoryFromBox = (element, rootElement) => {
    let current = element;
    while (current && current !== rootElement) {
        const cls = current.className || "";
        if (typeof cls === "string" && /rounded-(xl|lg)/.test(cls) && /(shadow|border)/.test(cls)) {
            const header = current.querySelector(".bg-gray-50");
            if (header) {
                const found = textContainsKnownCategory(header.textContent);
                if (found) return found;
            }
            const heading = current.querySelector("h1, h2, h3, h4");
            if (heading) {
                const found = textContainsKnownCategory(heading.textContent);
                if (found) return found;
            }
            const found = textContainsKnownCategory(current.textContent);
            if (found) return found;
            return null;
        }
        current = current.parentNode;
    }
    return null;
};
const findCategoryFromUpperBox = (element, rootElement) => {
    let current = element;
    let safety = 0;
    while (current && current !== rootElement && safety < 15) {
        let sibling = current.previousElementSibling;
        let siblingSafety = 0;
        while (sibling && siblingSafety < 20) {
            const cls = sibling.className || "";
            if (typeof cls === "string" && /rounded-(xl|lg)/.test(cls)) {
                const header = sibling.querySelector(".bg-gray-50");
                if (header) {
                    const found = textContainsKnownCategory(header.textContent);
                    if (found) return found;
                }
                const heading = sibling.querySelector("h1, h2, h3, h4");
                if (heading) {
                    const found = textContainsKnownCategory(heading.textContent);
                    if (found) return found;
                }
                const found = textContainsKnownCategory(sibling.textContent);
                if (found) return found;
            }
            sibling = sibling.previousElementSibling;
            siblingSafety++;
        }
        current = current.parentNode;
        safety++;
    }
    return null;
};
const findCategoryContextForElement = (element, rootElement, teamNameText) => {
    if (!element) return null;
    let cat = findCategoryFromHeadings(element, rootElement);
    if (cat) return cat;
    cat = findCategoryFromTableRow(element, rootElement);
    if (cat) return cat;
    cat = findCategoryFromGroupTableHeader(element, rootElement);
    if (cat) return cat;
    cat = findCategoryFromUrlHash();
    if (cat) return cat;
    cat = findCategoryFromActiveFilterButton();
    if (cat) return cat;
    cat = findCategoryFromGradientBox(element, rootElement);
    if (cat) return cat;
    cat = findCategoryFromUpperBox(element, rootElement);
    if (cat) return cat;
    cat = findCategoryFromBox(element, rootElement);
    if (cat) return cat;
    cat = findCategoryFromMatchesData(teamNameText, element);
    if (cat) return cat;
    return null;
};
const getTeamUrlForContext = (teamName, contextCategory) => {
    if (contextCategory) {
        const cats = variantNameToCategoriesMap.get(teamName);
        if (cats && cats.has(contextCategory)) {
            return buildTeamUrl(contextCategory, teamName);
        }
    }
    const cats = variantNameToCategoriesMap.get(teamName);
    if (cats && cats.size > 0) {
        const firstCat = cats.values().next().value;
        return buildTeamUrl(firstCat, teamName);
    }
    const originalCats = teamNameToCategoriesMap.get(teamName);
    if (originalCats && originalCats.size > 0) {
        const firstCat = originalCats.values().next().value;
        return buildTeamUrl(firstCat, teamName);
    }
    return buildTeamUrl("", teamName);
};
const makeTeamNamesClickable = () => {
    if (!allTeamsFlat.length) return;
    const allVariants = new Set();
    allTeamsFlat.forEach(t => allVariants.add(t.teamName));
    variantNameToCategoriesMap.forEach((cats, name) => allVariants.add(name));
    const variantsSorted = [...allVariants].sort((a, b) => b.length - a.length);
    const escapedNames = variantsSorted.map(t =>
        t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    );
    if (escapedNames.length === 0) return;
    const teamNameRegex = new RegExp(`(${escapedNames.join("|")})`, "g");
    const rootElement = document.getElementById("root") || document.body;
    const walker = document.createTreeWalker(
        rootElement,
        NodeFilter.SHOW_TEXT, {
            acceptNode: (node) => {
                if (!node.nodeValue || !node.nodeValue.trim()) {
                    return NodeFilter.FILTER_REJECT;
                }
                let parent = node.parentNode;
                while (parent && parent !== rootElement) {
                    const tag = parent.nodeName?.toUpperCase();
                    if (tag === "A" || tag === "SCRIPT" || tag === "STYLE" || tag === "TEXTAREA" || tag === "INPUT") {
                        return NodeFilter.FILTER_REJECT;
                    }
                    parent = parent.parentNode;
                }
                return NodeFilter.FILTER_ACCEPT;
            }
        }
    );
    const textNodes = [];
    while (walker.nextNode()) {
        textNodes.push(walker.currentNode);
    }
    textNodes.forEach((textNode) => {
        const text = textNode.nodeValue;
        if (!text) return;
        teamNameRegex.lastIndex = 0;
        if (!teamNameRegex.test(text)) return;
        teamNameRegex.lastIndex = 0;
        const parts = [];
        let lastIndex = 0;
        let match;
        while ((match = teamNameRegex.exec(text)) !== null) {
            const matchedName = match[0];
            const matchIndex = match.index;
            if (matchIndex > lastIndex) {
                parts.push({
                    type: "text",
                    value: text.slice(lastIndex, matchIndex)
                });
            }
            const contextCategory = findCategoryContextForElement(
                textNode.parentNode,
                rootElement,
                matchedName
            );
            const url = getTeamUrlForContext(matchedName, contextCategory);
            parts.push({
                type: "link",
                value: matchedName,
                url
            });
            lastIndex = matchIndex + matchedName.length;
        }
        if (lastIndex < text.length) {
            parts.push({
                type: "text",
                value: text.slice(lastIndex)
            });
        }
        if (parts.length === 0) return;
        const fragment = document.createDocumentFragment();
        parts.forEach(part => {
            if (part.type === "link") {
                const a = document.createElement("a");
                a.href = part.url;
                a.textContent = part.value;
                a.style.color = "inherit";
                a.style.textDecoration = "none";
                a.style.font = "inherit";
                a.style.cursor = "pointer";
                a.dataset.teamLinkified = "1";
                fragment.appendChild(a);
            } else {
                fragment.appendChild(document.createTextNode(part.value));
            }
        });
        const parent = textNode.parentNode;
        if (parent) {
            parent.replaceChild(fragment, textNode);
        }
    });
};
const buildVariantNameMap = async () => {
    variantNameToCategoriesMap = new Map();
    teamNameToCategoriesMap.forEach((cats, name) => {
        if (!variantNameToCategoriesMap.has(name)) {
            variantNameToCategoriesMap.set(name, new Set());
        }
        cats.forEach(c => variantNameToCategoriesMap.get(name).add(c));
    });
    const tryMap = async (name, categoryName) => {
        try {
            if (window.matchTracker && typeof window.matchTracker.getTeamNameByDisplayId === 'function') {
                const mapped = await window.matchTracker.getTeamNameByDisplayId(name);
                if (mapped && mapped !== name && mapped !== 'null' && mapped !== 'undefined') {
                    if (!variantNameToCategoriesMap.has(mapped)) {
                        variantNameToCategoriesMap.set(mapped, new Set());
                    }
                    variantNameToCategoriesMap.get(mapped).add(categoryName);
                }
            }
        } catch (e) {}
        try {
            if (window.teamManager && typeof window.teamManager.getTeamNameByDisplayIdSync === 'function') {
                const mapped = window.teamManager.getTeamNameByDisplayIdSync(name);
                if (mapped && mapped !== name) {
                    if (!variantNameToCategoriesMap.has(mapped)) {
                        variantNameToCategoriesMap.set(mapped, new Set());
                    }
                    variantNameToCategoriesMap.get(mapped).add(categoryName);
                }
            }
        } catch (e) {}
    };
    const promises = [];
    teamNameToCategoriesMap.forEach((cats, name) => {
        cats.forEach(cat => {
            promises.push(tryMap(name, cat));
        });
    });
    await Promise.all(promises);
    try {
        if (window.teamNames && typeof window.teamNames === 'object') {
            Object.entries(window.teamNames).forEach(([key, val]) => {
                if (!val || typeof val !== 'string') return;
                const cats = teamNameToCategoriesMap.get(key) || teamNameToCategoriesMap.get(val);
                if (cats) {
                    if (!variantNameToCategoriesMap.has(val)) {
                        variantNameToCategoriesMap.set(val, new Set());
                    }
                    cats.forEach(c => variantNameToCategoriesMap.get(val).add(c));
                }
            });
        }
    } catch (e) {}
};
export const loadAllTeamsFromUsers = async () => {
    let db;
    try {
        db = await waitForDb();
    } catch (err) {
        return null;
    }
    try {
        const usersRef = collection(db, "users");
        const snapshot = await getDocs(usersRef);
        if (snapshot.empty) {
            return [];
        }
        const teamsByCategory = {};
        let totalTeams = 0;
        let totalUsers = 0;
        snapshot.forEach((userDoc) => {
            const userData = userDoc.data() || {};
            const uid = userDoc.id;
            const email = userData.email || "(bez e-mailu)";
            const teams = userData.teams;
            if (!teams || typeof teams !== "object") return;
            totalUsers++;
            Object.entries(teams).forEach(([categoryName, teamArray]) => {
                if (!Array.isArray(teamArray)) return;
                if (!teamsByCategory[categoryName]) teamsByCategory[categoryName] = [];
                teamArray.forEach((team) => {
                    if (!team || !team.teamName) return;
                    teamsByCategory[categoryName].push({
                        teamName: team.teamName,
                        uid: uid,
                        email: email,
                        groupName: team.groupName || null,
                        order: team.order ?? null,
                        teamId: team.id || null,
                    });
                    totalTeams++;
                });
            });
        });
        const sortedCategories = Object.keys(teamsByCategory).sort((a, b) =>
            a.localeCompare(b, "sk")
        );
        sortedCategories.forEach((categoryName) => {
            const teams = teamsByCategory[categoryName];
            const sortedTeams = [...teams].sort((a, b) => {
                const ga = a.groupName || "zzz";
                const gb = b.groupName || "zzz";
                if (ga !== gb) return ga.localeCompare(gb, "sk");
                const oa = a.order ?? Infinity;
                const ob = b.order ?? Infinity;
                if (oa !== ob) return oa - ob;
                return a.teamName.localeCompare(b.teamName, "sk");
            });
            sortedTeams.forEach((team, index) => {
                const group = team.groupName ? `[${team.groupName}]` : "[bez skupiny]";
                const order = team.order != null ? `${team.order}.` : "–";
                const url = buildTeamUrl(categoryName, team.teamName);
            });
        });
        const flatList = [];
        sortedCategories.forEach((categoryName) => {
            teamsByCategory[categoryName].forEach((team) => {
                flatList.push({
                    category: categoryName,
                    group: team.groupName || "",
                    order: team.order ?? "",
                    teamName: team.teamName,
                    url: buildTeamUrl(categoryName, team.teamName),
                });
            });
        });
        allTeamsFlat = [];
        teamNameToCategoriesMap = new Map();
        knownCategoryNames = [...sortedCategories];
        sortedCategories.forEach((categoryName) => {
            teamsByCategory[categoryName].forEach((team) => {
                allTeamsFlat.push({
                    teamName: team.teamName,
                    categoryName: categoryName,
                    url: buildTeamUrl(categoryName, team.teamName),
                });
                if (!teamNameToCategoriesMap.has(team.teamName)) {
                    teamNameToCategoriesMap.set(team.teamName, new Set());
                }
                teamNameToCategoriesMap.get(team.teamName).add(categoryName);
            });
        });
        await buildVariantNameMap();
        const runLinkification = () => {
            try {
                makeTeamNamesClickable();
            } catch (e) {}
        };
        runLinkification();
        setTimeout(runLinkification, 500);
        setTimeout(runLinkification, 1500);
        setTimeout(runLinkification, 3000);
        setTimeout(runLinkification, 5000);
        if (window.MutationObserver) {
            const observer = new MutationObserver(() => {
                clearTimeout(window.__teamLinkifyTimer);
                window.__teamLinkifyTimer = setTimeout(runLinkification, 300);
            });
            const rootElement = document.getElementById("root") || document.body;
            observer.observe(rootElement, {
                childList: true,
                subtree: true,
                characterData: true,
            });
            window.__teamLinkifyObserver = observer;
        }
        window.addEventListener('hashchange', () => {
            clearTimeout(window.__teamLinkifyHashTimer);
            window.__teamLinkifyHashTimer = setTimeout(runLinkification, 300);
        });
        return {
            teamsByCategory,
            flatList,
            totalTeams,
            totalUsers
        };
    } catch (error) {
        return null;
    }
};
if (typeof window !== "undefined") {
    window.loadAllTeamsFromUsers = loadAllTeamsFromUsers;
    window.buildTeamUrl = buildTeamUrl;
    window.slugify = slugify;
    window.makeTeamNamesClickable = makeTeamNamesClickable;
    window.buildVariantNameMap = buildVariantNameMap;
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => {
            loadAllTeamsFromUsers();
        });
    } else {
        loadAllTeamsFromUsers();
    }
}
