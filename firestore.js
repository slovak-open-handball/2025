export * from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

import {
  addDoc as firestoreAddDoc,
  deleteDoc as firestoreDeleteDoc,
  runTransaction as firestoreRunTransaction,
  setDoc as firestoreSetDoc,
  updateDoc as firestoreUpdateDoc,
  writeBatch as firestoreWriteBatch,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const isDataUsageReference = (reference) => {
  const path =
    typeof reference?.path === "string"
      ? reference.path.replace(/^\/+|\/+$/g, "")
      : "";
  return /(^|\/)dataUsage(\/|$)/.test(path);
};

const notifyDataUsageTracker = (references) => {
  if (
    typeof window === "undefined" ||
    !references.some((reference) => !isDataUsageReference(reference))
  ) {
    return;
  }
  try {
    const tracker = window.dataUsageTracker;
    if (!tracker || typeof tracker.persist !== "function") {
      window.__dataUsageWritePending = true;
      return;
    }
    const result = tracker.persist({ force: true });
    if (result && typeof result.then === "function") {
      result
        .then((persisted) => {
          if (persisted === null) {
            window.__dataUsageWritePending = true;
          }
        })
        .catch(() => {});
    } else if (result === null) {
      window.__dataUsageWritePending = true;
    }
  } catch (e) {}
};

const wrapWrite = async (write, reference) => {
  const result = await write();
  notifyDataUsageTracker([reference]);
  return result;
};

export const setDoc = (...args) =>
  wrapWrite(() => firestoreSetDoc(...args), args[0]);

export const updateDoc = (...args) =>
  wrapWrite(() => firestoreUpdateDoc(...args), args[0]);

export const addDoc = (...args) =>
  wrapWrite(() => firestoreAddDoc(...args), args[0]);

export const deleteDoc = (...args) =>
  wrapWrite(() => firestoreDeleteDoc(...args), args[0]);

const wrapWriteCollection = (collection, references) => {
  let proxy;
  const wrapMethod = (method) => (...args) => {
    references.push(args[0]);
    collection[method](...args);
    return proxy;
  };
  proxy = new Proxy(collection, {
    get(target, property) {
      if (["set", "update", "delete"].includes(property)) {
        return wrapMethod(property);
      }
      if (property === "commit") {
        return async (...args) => {
          const result = await target.commit(...args);
          notifyDataUsageTracker(references);
          return result;
        };
      }
      const value = target[property];
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return proxy;
};

export const writeBatch = (...args) =>
  wrapWriteCollection(firestoreWriteBatch(...args), []);

const wrapTransaction = (transaction, references) => {
  let proxy;
  const wrapMethod = (method) => (...args) => {
    references.push(args[0]);
    transaction[method](...args);
    return proxy;
  };
  proxy = new Proxy(transaction, {
    get(target, property) {
      if (["set", "update", "delete"].includes(property)) {
        return wrapMethod(property);
      }
      const value = target[property];
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return proxy;
};

export const runTransaction = async (
  db,
  updateFunction,
  options,
) => {
  const references = [];
  const result = await firestoreRunTransaction(
    db,
    (transaction) =>
      updateFunction(wrapTransaction(transaction, references)),
    options,
  );
  notifyDataUsageTracker(references);
  return result;
};
