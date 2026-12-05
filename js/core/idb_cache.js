/**
 * 治水雲庫 V2.15 — IndexedDB 雙層快取與 GAS 斷線自動重試引擎
 * 掛載於 window.WraIdbCache 與 window.fetchGasWithRetry
 */
(function () {
  "use strict";

  const DB_NAME = "WraCloudV2Cache";
  const DB_VERSION = 1;
  const STORE_NAME = "sheets_store";
  const RETRY_DELAYS_MS = [1200, 2500];
  const CORE_SHEET_KEYS = [
    "cases_approved",
    "cases_progress",
    "budget_entries",
    "cases_budget",
    "ecological_cases",
    "projects_master"
  ];

  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      if (typeof indexedDB === "undefined") return resolve(null);
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: "key" });
          }
        };
        req.onsuccess = (e) => resolve(e.target.result);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
    return dbPromise;
  }

  function getAuthMode() {
    if (typeof v2AuthState !== "undefined" && v2AuthState && v2AuthState.role && v2AuthState.role !== "guest") {
      return "auth";
    }
    return "guest";
  }

  function buildCacheKey(authMode, sheetKey) {
    const mode = authMode === "auth" ? "auth" : "guest";
    return `${mode}__${String(sheetKey || "").trim()}`;
  }

  async function getCachedSheet(authMode, sheetKey, remoteVersion) {
    if (remoteVersion === undefined || remoteVersion === null || String(remoteVersion).trim() === "") {
      return null;
    }
    const db = await openDb();
    if (!db) return null;
    const key = buildCacheKey(authMode, sheetKey);
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => {
          const rec = req.result;
          if (rec && String(rec.version) === String(remoteVersion) && rec.data !== undefined) {
            resolve(rec.data);
          } else {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function setCachedSheet(authMode, sheetKey, version, data) {
    if (version === undefined || version === null || String(version).trim() === "") return false;
    const db = await openDb();
    if (!db) return false;
    const key = buildCacheKey(authMode, sheetKey);
    const payload = {
      key,
      version: String(version),
      data,
      updatedAt: Date.now()
    };
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(payload);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  }

  async function clearAuthCache() {
    const db = await openDb();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  }

  function sanitizeFetchOptions(options) {
    if (!options || typeof options !== "object") return undefined;
    const next = Object.assign({}, options);
    const method = String(next.method || "GET").toUpperCase();
    if (method === "POST" && next.headers) {
      const cleanHeaders = {};
      const entries = next.headers instanceof Headers
        ? Array.from(next.headers.entries())
        : Object.entries(next.headers);
      entries.forEach(([k, v]) => {
        if (k.toLowerCase() === "content-type" && String(v || "").toLowerCase().includes("application/json")) {
          cleanHeaders[k] = "text/plain;charset=utf-8";
        } else {
          cleanHeaders[k] = v;
        }
      });
      next.headers = cleanHeaders;
    }
    return next;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function isRetryableError(err) {
    if (!err) return false;
    const msg = String(err.message || "");
    return err instanceof TypeError || /failed to fetch|network|load failed|fetch/i.test(msg);
  }

  const nativeFetch = typeof window.fetch === "function" ? window.fetch.bind(window) : null;

  async function fetchGasWithRetry(url, options, maxRetries = 3) {
    const safeOpts = sanitizeFetchOptions(options);
    const attempts = Math.max(1, Number(maxRetries) || 3);
    let lastErr = null;
    for (let i = 0; i < attempts; i++) {
      try {
        const res = await nativeFetch(url, safeOpts);
        return res;
      } catch (err) {
        lastErr = err;
        const canRetry = i < attempts - 1 && isRetryableError(err);
        if (!canRetry) throw err;
        const delay = RETRY_DELAYS_MS[i] || RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - 1];
        await sleep(delay);
      }
    }
    throw lastErr || new Error("Failed to fetch");
  }

  async function updateCachedSheetData(sheetKey, data) {
    const db = await openDb();
    if (!db) return false;
    const key = buildCacheKey(getAuthMode(), sheetKey);
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        const getReq = store.get(key);
        getReq.onsuccess = () => {
          const prev = getReq.result;
          const ver = (prev && prev.version) ? String(prev.version) : `local_${Date.now()}`;
          store.put({ key, version: ver, data, updatedAt: Date.now() });
        };
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  }

  function triggerBackgroundSync(scope = "lifecycle") {
    setTimeout(() => {
      Promise.resolve()
        .then(() => {
          if (scope === "all" && typeof reloadAllV2Data === "function") return reloadAllV2Data(false);
          if (scope === "master" && typeof loadAllData === "function") return loadAllData(false, null);
          if (typeof loadV2LifecycleData === "function") return loadV2LifecycleData(false, null);
          return null;
        })
        .catch(() => {});
    }, 60);
  }

  if (nativeFetch) {
    window.fetch = function (input, init) {
      const urlStr = typeof input === "string" ? input : (input && input.url ? input.url : "");
      if (typeof GAS_API_URL !== "undefined" && GAS_API_URL && urlStr.startsWith(GAS_API_URL)) {
        return fetchGasWithRetry(input, init, 3);
      }
      return nativeFetch(input, init);
    };
  }

  async function fetchRemoteVersions() {
    if (typeof GAS_API_URL === "undefined" || !GAS_API_URL) return null;
    try {
      const sep = GAS_API_URL.includes("?") ? "&" : "?";
      const res = await fetchGasWithRetry(`${GAS_API_URL}${sep}action=v2_get_data_versions`, undefined, 3);
      if (!res.ok) return null;
      const json = await res.json();
      if (!json || json.status !== "success") return null;
      const raw = (json.versions && typeof json.versions === "object") ? json.versions : json;
      const out = {};
      let found = 0;
      CORE_SHEET_KEYS.forEach((k) => {
        if (raw[k] !== undefined && raw[k] !== null && String(raw[k]).trim() !== "") {
          out[k] = String(raw[k]).trim();
          found++;
        }
      });
      return found > 0 ? out : null;
    } catch (_) {
      return null;
    }
  }

  function buildLifecycleCompositeVersion(versions) {
    if (!versions || typeof versions !== "object") return "";
    const keys = ["cases_approved", "cases_progress", "budget_entries", "cases_budget", "ecological_cases"];
    const parts = keys.map((k) => String(versions[k] || "").trim());
    return parts.every(Boolean) ? parts.join("|") : "";
  }

  window.fetchGasWithRetry = fetchGasWithRetry;
  window.WraIdbCache = {
    DB_NAME,
    STORE_NAME,
    CORE_SHEET_KEYS,
    getAuthMode,
    getCachedSheet,
    setCachedSheet,
    updateCachedSheetData,
    clearAuthCache,
    fetchRemoteVersions,
    buildLifecycleCompositeVersion,
    triggerBackgroundSync
  };
})();
