export const toUsageDate = (value) => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value.toDate === "function") {
    const date = value.toDate();
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (typeof value.seconds === "number") {
    const date = new Date(
      value.seconds * 1000 + (Number(value.nanoseconds) || 0) / 1e6,
    );
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const getUsageTimestamp = (document) => {
  const clientTimestamp = Number(document?.clientUpdatedAt);
  if (Number.isFinite(clientTimestamp) && clientTimestamp > 0) {
    return clientTimestamp;
  }
  const clientDate = toUsageDate(document?.clientUpdatedAt);
  if (clientDate && clientDate.getTime() > 0) return clientDate.getTime();
  return toUsageDate(document?.updatedAt)?.getTime() || 0;
};

export const getDayKey = (value = Date.now()) => {
  const date = toUsageDate(value);
  if (!date) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const getDocumentDay = (document) => {
  if (
    typeof document?.day === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(document.day)
  ) {
    return document.day;
  }
  const timestamp = getUsageTimestamp(document);
  return timestamp ? getDayKey(timestamp) : "";
};

export const getStartOfDay = (value = Date.now()) => {
  const date = toUsageDate(value);
  if (!date) return 0;
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
};

export const getNextMidnightDelay = (value = Date.now()) => {
  const date = toUsageDate(value);
  if (!date) return 60000;
  const nextMidnight = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + 1,
  );
  return Math.max(nextMidnight.getTime() - date.getTime(), 1000);
};

export const getDailyUsage = (documents = []) => {
  const days = new Map();
  documents.forEach((document) => {
    const day = getDocumentDay(document);
    if (!day) return;
    const timestamp = getUsageTimestamp(document);
    const current = days.get(day) || {
      day,
      totalBytes: 0,
      resourceCount: 0,
      unknownCount: 0,
      pageCount: 0,
      lastUpdated: 0,
    };
    current.totalBytes += Number(document.totalBytes) || 0;
    current.resourceCount += Number(document.resourceCount) || 0;
    current.unknownCount += Number(document.unknownCount) || 0;
    current.pageCount += Number(document.pageCount) || 1;
    current.lastUpdated = Math.max(current.lastUpdated, timestamp);
    days.set(day, current);
  });
  return Array.from(days.values()).sort((a, b) =>
    a.day.localeCompare(b.day),
  );
};
