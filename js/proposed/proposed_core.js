/**
 * 治水雲庫 V2.16 — 第 0 站「會前提報」核心資料狀態、IndexedDB 快取與 Excel 匯入模組
 * 統一命名空間：window.WraProposed
 */
(function () {
  "use strict";

  const CACHE_SHEET_KEY = "cases_proposed";
  const CACHE_VER_TAG = "latest";

  const BRANCH_STRIP_ITEMS = [
    { key: "", label: "全署" }, { key: "一分署", label: "一河" }, { key: "二分署", label: "二河" },
    { key: "三分署", label: "三河" }, { key: "四分署", label: "四河" }, { key: "五分署", label: "五河" },
    { key: "六分署", label: "六河" }, { key: "七分署", label: "七河" }, { key: "八分署", label: "八河" },
    { key: "九分署", label: "九河" }, { key: "十分署", label: "十河" }, { key: "水規分署", label: "水規" }
  ];

  const STANDARD_CATEGORIES = [
    "工程", "委託設計/監造", "用地先期作業", "用地取得",
    "橋梁改建/補助", "逕流分擔/補助", "維修改善工程", "補助案件"
  ];

  const state = {
    rows: [], years: [], activeYear: "", activeBranch: "",
    activeNature: "", activeCategory: "", activeCompare: "",
    keyword: "", loading: false, lastSync: "", syncNote: ""
  };

  const cleanStr = (v) => String(v === undefined || v === null ? "" : v).normalize("NFKC").trim();

  function parseCleanNumber(val) {
    if (typeof val === "number") return Number.isFinite(val) ? val : 0;
    const s = cleanStr(val).replace(/[,，\s$￥元千元]/g, "");
    if (!s || s === "-") return 0;
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : 0;
  }

  function normalizeYear(raw) {
    const m = cleanStr(raw).match(/(\d{2,3})/);
    return m ? m[1] : "";
  }

  function normalizeProposedBranch(raw) {
    const s = cleanStr(raw).replace(/\s+/g, "");
    if (!s) return "";
    if (/水規|水利規劃/.test(s)) return "水規分署";
    const m = s.match(/^第?([一二三四五六七八九十])(?:河川分署|河川局|河|分署)?$/);
    if (m) return `${m[1]}分署`;
    const base = typeof v2NormBranch === "function" ? cleanStr(v2NormBranch(s)) : s;
    if (/水規|水利規劃/.test(base)) return "水規分署";
    const m2 = base.match(/^第?([一二三四五六七八九十])(?:河川分署|河川局|河|分署)?$/);
    return m2 ? `${m2[1]}分署` : (base || s);
  }

  function normalizeProposedCategory(rawCat, sheetName, caseName) {
    const cat = cleanStr(rawCat), sn = cleanStr(sheetName), nm = cleanStr(caseName);
    if (/附表\s*[5五]|構造物維修/.test(sn) || cat.includes("維修") || /構造物維修改善|維修改善工程/.test(nm)) return "維修改善工程";
    if (/委託設計|委託監造|設計技術服務/.test(cat) || /委託設計|委託監造|設計技術服務/.test(nm)) return "委託設計/監造";
    if (/[橋][梁樑]/.test(cat) || /[橋][梁樑]/.test(nm)) return "橋梁改建/補助";
    if (cat.includes("逕流分擔") || nm.includes("逕流分擔")) return "逕流分擔/補助";
    if (cat.includes("補助") || nm.includes("補助")) return "補助案件";
    if (cat.includes("用地先期")) return "用地先期作業";
    if (cat.includes("用地取得")) return "用地取得";
    return "工程";
  }

  function normalizeProposedRow(raw, idx) {
    const r = raw && typeof raw === "object" ? raw : {};
    const year = normalizeYear(r.year ?? r["提報年度"] ?? r["年度"] ?? r["核定年度"]);
    const branch = normalizeProposedBranch(r.branch ?? r["分署別"] ?? r["分署"]);
    const name = cleanStr(r.name ?? r["案件名稱"] ?? r["工程名稱"]);
    const rawCat = cleanStr(r.category ?? r["類別"]);
    const rawNature = cleanStr(r.nature ?? r["性質"] ?? r["附表"]);
    const sheetHint = cleanStr(r.sheetName ?? r["附表"] ?? rawNature);
    const category = normalizeProposedCategory(rawCat, sheetHint, name);
    const nature = (category === "維修改善工程" || /附表\s*[5五]|構造物維修/.test(sheetHint))
      ? "維修"
      : (rawNature && typeof formatAppendixToNature === "function" ? formatAppendixToNature(rawNature) : rawNature);
    const city = cleanStr(r.city ?? r["縣市"] ?? r["縣市別"]).replace(/台/g, "臺");
    const town = cleanStr(r.town ?? r["鄉鎮"] ?? r["鄉鎮市"] ?? r["鄉鎮市區"]);
    const riverSystem = cleanStr(r.riverSystem ?? r["水系"] ?? r["水系名稱"]);
    const river = cleanStr(r.river ?? r["溪別"] ?? r["排水名稱"] ?? r["海岸名稱"]);
    const proposedBudget = parseCleanNumber(r.proposedBudget ?? r["提報經費_千元"] ?? r["核定經費_千元"] ?? r["經費(千元)"]);
    const estSpend = parseCleanNumber(r.estSpend ?? r["預估可支用_千元"] ?? r["可支用經費_千元"]);
    const localConcern = cleanStr(r.localConcern ?? r["地方關切"]);
    const note = cleanStr(r.note ?? r["提報備註"] ?? r["備註"] ?? r["備註資訊"]);
    const updatedAt = cleanStr(r.updatedAt ?? r.updated_at ?? r["更新時間"]);
    const id = cleanStr(r.id ?? r.proposed_id) || `prop_${year || "0"}_${idx || 0}_${name.slice(0, 12)}`;
    return {
      id, year, branch, nature, category, city, town,
      riverSystem, river, name, proposedBudget, estSpend, localConcern, note, updatedAt,
      "提報年度": year, "分署": branch, "性質": nature, "類別": category,
      "縣市": city, "鄉鎮": town, "水系": riverSystem, "溪別": river,
      "案件名稱": name, "提報經費_千元": proposedBudget, "預估可支用_千元": estSpend,
      "地方關切": localConcern, "提報備註": note
    };
  }

  function syncYearsAndBadge() {
    const yearSet = new Set();
    state.rows.forEach((r) => { if (r.year) yearSet.add(r.year); });
    state.years = Array.from(yearSet).sort((a, b) => (parseInt(b, 10) || 0) - (parseInt(a, 10) || 0));
    if (!state.activeYear || (state.years.length && !state.years.includes(state.activeYear))) {
      state.activeYear = state.years[0] || "";
    }
    const badge = document.getElementById("navBadgeProposed");
    if (badge) {
      const cnt = state.activeYear ? state.rows.filter((r) => r.year === state.activeYear).length : state.rows.length;
      badge.textContent = String(cnt);
    }
  }

  const triggerRender = () => window.WraProposed?.renderProposedView?.();

  async function readIdbCache() {
    const idb = window.WraIdbCache;
    if (!idb || typeof idb.getCachedSheet !== "function") return null;
    return idb.getCachedSheet(idb.getAuthMode ? idb.getAuthMode() : "guest", CACHE_SHEET_KEY, CACHE_VER_TAG);
  }

  async function writeIdbCache(rows, version) {
    const idb = window.WraIdbCache;
    if (!idb || typeof idb.setCachedSheet !== "function") return false;
    const mode = idb.getAuthMode ? idb.getAuthMode() : "guest";
    return idb.setCachedSheet(mode, CACHE_SHEET_KEY, CACHE_VER_TAG, {
      rows: Array.isArray(rows) ? rows : [], version: String(version || Date.now()), lastSync: state.lastSync
    });
  }

  function getAuthTokens() {
    const st = (typeof v2AuthState !== "undefined" && v2AuthState) ? v2AuthState : (window.v2AuthState || {});
    const key = cleanStr(st.passcode || st.auth_token || st.admin_key);
    return { passcode: key, auth_token: key, admin_key: key };
  }

  const gasFetch = (url, opts) => (typeof window.fetchGasWithRetry === "function" ? window.fetchGasWithRetry : window.fetch)(url, opts, 3);

  async function syncProposedFromBackend(forceRemote) {
    const force = Boolean(forceRemote);
    let hadValidCache = false;
    if (!force) {
      try {
        const cached = await readIdbCache();
        const cachedRows = Array.isArray(cached) ? cached : (cached && Array.isArray(cached.rows) ? cached.rows : null);
        if (cachedRows && cachedRows.length > 0) {
          state.rows = cachedRows.map((r, i) => normalizeProposedRow(r, i));
          state.lastSync = (cached && cached.lastSync) ? String(cached.lastSync) : state.lastSync;
          state.syncNote = "已載入本機快取，背景同步中...";
          hadValidCache = true;
          syncYearsAndBadge();
          triggerRender();
        }
      } catch (_) {}
    } else {
      try {
        const idb = window.WraIdbCache;
        if (idb && typeof idb.setCachedSheet === "function") {
          const mode = idb.getAuthMode ? idb.getAuthMode() : "guest";
          await idb.setCachedSheet(mode, CACHE_SHEET_KEY, CACHE_VER_TAG, { rows: [], version: "0", lastSync: "" });
        }
      } catch (_) {}
    }

    state.loading = true;
    if (!hadValidCache) triggerRender();

    try {
      if (typeof GAS_API_URL === "undefined" || !GAS_API_URL) throw new Error("未設定 GAS_API_URL");
      const sep = GAS_API_URL.includes("?") ? "&" : "?";
      const res = await gasFetch(`${GAS_API_URL}${sep}action=v2_get_proposed&t=${Date.now()}`, { method: "GET" });
      if (!res || !res.ok) throw new Error(`HTTP ${res ? res.status : "ERR"}`);
      let json = null;
      try { json = JSON.parse(await res.text()); } catch (_) { throw new Error("後端尚未回傳有效 JSON"); }

      if (!json || (json.status !== "success" && json.ok !== true)) {
        const msg = cleanStr(json && (json.message || json.error)) || "後端尚未部署 v2_get_proposed";
        state.syncNote = hadValidCache ? `雲端暫不可用（${msg}），顯示快取` : `雲端尚未就緒：${msg}`;
        return { ok: false, fallback: true, message: msg, rows: state.rows };
      }

      const rawList = Array.isArray(json.proposed) ? json.proposed
        : (Array.isArray(json.records) ? json.records
          : (Array.isArray(json.cases) ? json.cases
            : (Array.isArray(json.rows) ? json.rows
              : (Array.isArray(json.data) ? json.data : []))));
      state.rows = rawList.map((r, i) => normalizeProposedRow(r, i));
      state.lastSync = new Date().toLocaleTimeString("zh-TW", { hour12: false });
      state.syncNote = "";
      syncYearsAndBadge();
      if (state.rows.length > 0) await writeIdbCache(state.rows, json.version || Date.now());
      return { ok: true, rows: state.rows };
    } catch (err) {
      const reason = cleanStr(err && err.message) || "連線異常";
      state.syncNote = hadValidCache ? `背景同步失敗（${reason}），顯示快取` : `尚無雲端資料（${reason}）`;
      syncYearsAndBadge();
      return { ok: false, fallback: true, message: reason, rows: state.rows };
    } finally {
      state.loading = false;
      triggerRender();
    }
  }

  async function postProposedAction(bodyObj, fallbackMsg) {
    const res = await gasFetch(GAS_API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(Object.assign({}, bodyObj, getAuthTokens()))
    });
    if (!res || !res.ok) throw new Error(`HTTP ${res ? res.status : "ERR"}`);
    const json = await res.json();
    if (!json || (json.status !== "success" && json.ok !== true)) {
      throw new Error(cleanStr(json && json.message) || fallbackMsg);
    }
    return json;
  }

  async function importProposedYear(year, rows) {
    const yr = normalizeYear(year);
    if (!yr) throw new Error("提報年度無效");
    const normRows = (Array.isArray(rows) ? rows : []).map((r, i) => normalizeProposedRow(Object.assign({}, r, { year: yr }), i + 1));
    const json = await postProposedAction({ action: "v2_import_proposed", year: yr, rows: normRows }, "匯入失敗");
    state.rows = state.rows.filter((r) => r.year !== yr).concat(normRows);
    state.activeYear = yr;
    state.lastSync = new Date().toLocaleTimeString("zh-TW", { hour12: false });
    state.syncNote = "";
    syncYearsAndBadge();
    await writeIdbCache(state.rows, json.version || Date.now());
    triggerRender();
    return json;
  }

  async function clearProposedYear(year) {
    const yr = normalizeYear(year);
    if (!yr) throw new Error("提報年度無效");
    const json = await postProposedAction({ action: "v2_clear_proposed_year", year: yr }, "清空年度失敗");
    state.rows = state.rows.filter((r) => r.year !== yr);
    state.lastSync = new Date().toLocaleTimeString("zh-TW", { hour12: false });
    state.syncNote = "";
    syncYearsAndBadge();
    await writeIdbCache(state.rows, json.version || Date.now());
    triggerRender();
    return json;
  }

  window.WraProposed = Object.assign(window.WraProposed || {}, {
    state, BRANCH_STRIP_ITEMS, STANDARD_CATEGORIES, parseCleanNumber, normalizeYear,
    normalizeProposedBranch, normalizeBranchFull: normalizeProposedBranch,
    normalizeProposedCategory, normalizeProposedRow,
    syncProposedFromBackend, loadProposedData: syncProposedFromBackend,
    importProposedYear, clearProposedYear
  });
})();
