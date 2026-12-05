/**
 * 治水雲庫 V2.14 — ⑤ 歷年總庫「決算經費跨表動態關聯引擎（SSOT）」與「WYSIWYG Excel 匯出器」
 * 掛載介面：window.WraMasterV14
 */
(function initWraMasterBudgetLink() {
  "use strict";

  const root = (window.WraMasterV14 = window.WraMasterV14 || {});
  const VOID_STATUSES = new Set(["作廢", "VOID", "DELETED", "已刪除"]);
  const CODE_SPLIT_RE = /[\r\n、,;；／]+/;
  const EMPTY_SETTLEMENT = { amountK: null, displayText: "-", tooltip: "尚無決算資料", hasSettlement: false };

  let _settlementIndex = null;
  let _activeStageIndex = null;
  let _cacheFlushScheduled = false;

  const normText = (v) => (v === null || v === undefined ? "" : String(v).normalize("NFKC").trim());
  const normYear = (v) => { const s = normText(v).replace(/年度?$/, "").trim(); return (!s || s === "-") ? "" : s; };
  const normCode = (v) => { const s = normText(v).toUpperCase(); return (!s || s === "-") ? "" : s; };
  const splitEngCodes = (raw) => { const s = normText(raw); return (!s || s === "-") ? [] : s.split(CODE_SPLIT_RE).map(normCode).filter(Boolean); };

  // 嚴格防撞號：年度或工程編號任一為空或「-」時，禁止建立複合鍵
  function makeCompositeKey(yearVal, codeVal) {
    const y = normYear(yearVal);
    const c = normCode(codeVal);
    return (y && c) ? `${y}::${c}` : "";
  }

  function isVoidEntry(entry) {
    const st = normText(entry && entry.status != null ? entry.status : "有效");
    return VOID_STATUSES.has(st) || VOID_STATUSES.has(st.toUpperCase());
  }

  function isSettlementEntry(entry) {
    const et = normText(entry && entry.entry_type);
    return et === "決算" || et.toUpperCase() === "SETTLEMENT";
  }

  function getEntryAmountYuan(e) {
    const feeSum = (Number(e.work_fee) || 0) + (Number(e.other_fee) || 0) +
      (Number(e.air_fee) || 0) + (Number(e.mgmt_fee) || 0) + (Number(e.land_fee) || 0);
    if (feeSum !== 0) return feeSum;
    const tot = Number(e.total_fee) || 0;
    return tot > 0 ? tot : 0;
  }

  function scheduleCacheAutoFlush() {
    if (_cacheFlushScheduled) return;
    _cacheFlushScheduled = true;
    Promise.resolve().then(() => {
      _settlementIndex = null;
      _activeStageIndex = null;
      _cacheFlushScheduled = false;
    });
  }

  function invalidateSettlementCache() {
    _settlementIndex = null;
    _activeStageIndex = null;
  }

  function getActiveCasesList() {
    return (typeof v2ActiveCases !== "undefined" && Array.isArray(v2ActiveCases)) ? v2ActiveCases : [];
  }

  function buildActiveUidMap() {
    const map = new Map();
    getActiveCasesList().forEach((c) => {
      const uid = normText(c && c.case_uid);
      if (uid) map.set(uid, c);
    });
    return map;
  }

  function addKeyUidLink(keyToUids, yearVal, rawCode, uid) {
    splitEngCodes(rawCode).forEach((code) => {
      const k = makeCompositeKey(yearVal, code);
      if (!k) return;
      if (!keyToUids.has(k)) keyToUids.set(k, new Set());
      keyToUids.get(k).add(uid);
    });
  }

  function extractFallbackBudgetYuan(rec) {
    if (!rec || typeof rec !== "object") return 0;
    const status = normText(rec["經費狀態"] || rec.budget_status || rec.status);
    if (!status.includes("決算")) return 0;
    for (const f of ["決算經費_千元", "決算金額_千元", "settlement_amount_k"]) {
      const v = parseFloat(rec[f]);
      if (!Number.isNaN(v) && v > 0) return Math.round(v * 1000);
    }
    for (const f of ["決算金額_元", "決算總額_元", "決算金額", "settlement_amount"]) {
      const v = parseFloat(rec[f]);
      if (!Number.isNaN(v) && v > 0) return Math.round(v);
    }
    return 0;
  }

  function buildSettlementIndex() {
    if (_settlementIndex) return _settlementIndex;

    const byUid = new Map();
    const keyToUids = new Map();
    const keyDirectYuan = new Map();
    const activeByUid = buildActiveUidMap();
    const entries = (typeof v2BudgetEntries !== "undefined" && Array.isArray(v2BudgetEntries)) ? v2BudgetEntries : [];

    if (entries.length > 0) {
      // 主來源 SSOT：v2BudgetEntries 有資料時為唯一事實來源（作廢即時退回無決算）
      entries.forEach((e) => {
        if (!e || isVoidEntry(e) || !isSettlementEntry(e)) return;
        const amtYuan = getEntryAmountYuan(e);
        const uid = normText(e.case_uid);
        if (uid) {
          byUid.set(uid, (byUid.get(uid) || 0) + amtYuan);
          addKeyUidLink(keyToUids, e.fund_year, e.year_project_code, uid);
          const ac = activeByUid.get(uid);
          if (ac) addKeyUidLink(keyToUids, ac["核定年度"] || ac["年度"], ac["工程編號"], uid);
        } else {
          splitEngCodes(e.year_project_code).forEach((code) => {
            const k = makeCompositeKey(e.fund_year, code);
            if (k) keyDirectYuan.set(k, (keyDirectYuan.get(k) || 0) + amtYuan);
          });
        }
      });
    } else if (typeof v2BudgetMap !== "undefined" && v2BudgetMap && typeof v2BudgetMap === "object") {
      // 相容備援：僅於 v2BudgetEntries 為空時讀取 cases_budget
      Object.keys(v2BudgetMap).forEach((rawUid) => {
        const uid = normText(rawUid);
        const yuan = extractFallbackBudgetYuan(v2BudgetMap[rawUid]);
        if (!uid || yuan <= 0) return;
        byUid.set(uid, yuan);
        const ac = activeByUid.get(uid);
        if (ac) addKeyUidLink(keyToUids, ac["核定年度"] || ac["年度"], ac["工程編號"], uid);
      });
    }

    const byKey = new Map();
    keyToUids.forEach((uidSet, k) => {
      let sum = keyDirectYuan.get(k) || 0;
      uidSet.forEach((u) => { if (byUid.has(u)) sum += byUid.get(u); });
      byKey.set(k, sum);
    });
    keyDirectYuan.forEach((val, k) => { if (!byKey.has(k)) byKey.set(k, val); });

    _settlementIndex = { byUid, byKey };
    scheduleCacheAutoFlush();
    return _settlementIndex;
  }

  function getSettlementInfo(masterRow) {
    if (!masterRow || typeof masterRow !== "object") return { ...EMPTY_SETTLEMENT };
    const index = buildSettlementIndex();
    let matched = false;
    let totalYuan = 0;

    // 第 1 順位：case_uid 精準配對
    const uid = normText(masterRow.case_uid);
    if (uid && index.byUid.has(uid)) {
      matched = true;
      totalYuan = index.byUid.get(uid);
    }

    // 第 2 順位：年度 + 工程編號 複合鍵比對（支援多筆編號拆分，嚴格防撞號）
    if (!matched) {
      const rowYear = normYear(masterRow["年度"] || masterRow["核定年度"]);
      const codes = splitEngCodes(masterRow["工程編號"]);
      if (rowYear && codes.length > 0) {
        for (let i = 0; i < codes.length; i++) {
          const key = makeCompositeKey(rowYear, codes[i]);
          if (key && index.byKey.has(key)) {
            matched = true;
            totalYuan = index.byKey.get(key);
            break;
          }
        }
      }
    }

    if (!matched) return { ...EMPTY_SETTLEMENT };
    const amountK = Math.round(totalYuan / 1000);
    return {
      amountK,
      displayText: amountK.toLocaleString("en-US"),
      tooltip: "來源：案件經費登載",
      hasSettlement: true
    };
  }

  function buildActiveStageIndex() {
    if (_activeStageIndex) return _activeStageIndex;
    const byUid = new Map();
    const byKey = new Map();
    getActiveCasesList().forEach((c) => {
      if (!c) return;
      const stage = normText(c["核定梯次"] || c["階段"]);
      if (!stage || stage === "-") return;
      const uid = normText(c.case_uid);
      if (uid && !byUid.has(uid)) byUid.set(uid, stage);
      const yr = normYear(c["核定年度"] || c["年度"]);
      splitEngCodes(c["工程編號"]).forEach((code) => {
        const k = makeCompositeKey(yr, code);
        if (k && !byKey.has(k)) byKey.set(k, stage);
      });
    });
    _activeStageIndex = { byUid, byKey };
    scheduleCacheAutoFlush();
    return _activeStageIndex;
  }

  function getCaseStageFromActive(masterRow) {
    if (!masterRow || typeof masterRow !== "object") return "";
    const direct = normText(masterRow["核定梯次"] || masterRow["階段"]);
    if (direct && direct !== "-") return direct;

    const idx = buildActiveStageIndex();
    const uid = normText(masterRow.case_uid);
    if (uid && idx.byUid.has(uid)) return idx.byUid.get(uid);

    const rowYear = normYear(masterRow["年度"] || masterRow["核定年度"]);
    const codes = splitEngCodes(masterRow["工程編號"]);
    if (rowYear && codes.length > 0) {
      for (let i = 0; i < codes.length; i++) {
        const k = makeCompositeKey(rowYear, codes[i]);
        if (k && idx.byKey.has(k)) return idx.byKey.get(k);
      }
    }
    return "";
  }

  function toMoneyCellValue(rawVal, allowBlank) {
    if (rawVal === null || rawVal === undefined || rawVal === "" || rawVal === "-") return allowBlank ? "" : 0;
    const cleaned = typeof rawVal === "string" ? rawVal.replace(/,/g, "").trim() : rawVal;
    if (cleaned === "" || cleaned === "-") return allowBlank ? "" : 0;
    const n = Number(cleaned);
    return Number.isNaN(n) ? (allowBlank ? "" : 0) : n;
  }

  const FALLBACK_EXPORT_META = {
    branch: { header: "分署", wch: 10, fn: (r) => normText(r["分署"]) },
    approved_budget: { header: "核定經費_千元", wch: 14, isMoney: true, fn: (r) => toMoneyCellValue(r["核定經費_千元"], false) },
    settlement_budget: { header: "決算經費_千元", wch: 14, isMoney: true, fn: (r) => { const s = getSettlementInfo(r); return s.hasSettlement ? s.amountK : ""; } },
    eng_code: { header: "工程編號", wch: 24, fn: (r) => normText(r["工程編號"]) },
    usable_budget: { header: "可支用經費_千元", wch: 14, isMoney: true, fn: (r) => toMoneyCellValue(r["可支用經費_千元"], false) },
    remark: { header: "備註資訊", wch: 24, fn: (r) => normText(r["備註資訊"]) },
    concern: { header: "地方關切", wch: 22, fn: (r) => normText(r["地方關切"]) },
    water_system: { header: "水系", wch: 14, fn: (r) => normText(r["水系"]) },
    town: { header: "鄉鎮", wch: 12, fn: (r) => normText(r["鄉鎮"]) },
    coords: { header: "座標點位", wch: 22, fn: (r) => normText(r["座標點位"]) },
    levee_m: { header: "堤防(m)", wch: 11, fn: (r) => normText(r["堤防_m"] ?? r["堤防(m)"]) },
    revet_m: { header: "護岸(m)", wch: 11, fn: (r) => normText(r["護岸_m"] ?? r["護岸(m)"]) },
    gate_cnt: { header: "水門(座)", wch: 11, fn: (r) => normText(r["水門_座"] ?? r["水門(座)"]) },
    road_m2: { header: "水防道路(m²)", wch: 13, fn: (r) => normText(r["水防道路_m2"] ?? r["水防道路(m²)"]) },
    other_struct: { header: "其他結構", wch: 18, fn: (r) => normText(r["其他結構"] ?? r["其他構造物"]) }
  };

  function buildColumnExportSpecs(activeCols) {
    const specs = [];
    activeCols.forEach((col) => {
      if (!col) return;
      const key = col.key || col.id || "";
      if (key === "action") return;
      if (key === "year_phase") {
        specs.push({ header: "年度", wch: 8, isMoney: false, getValue: (r) => normText(r["年度"]) });
        specs.push({ header: "階段", wch: 10, isMoney: false, getValue: (r) => getCaseStageFromActive(r) });
        return;
      }
      if (key === "nature_cat") {
        specs.push({ header: "性質", wch: 10, isMoney: false, getValue: (r) => (typeof formatAppendixToNature === "function" ? formatAppendixToNature(r["附表"]) : normText(r["性質"] || r["附表"])) });
        specs.push({ header: "類別", wch: 14, isMoney: false, getValue: (r) => normText(r["類別"]) });
        return;
      }
      if (key === "name_loc") {
        specs.push({ header: "案件名稱", wch: 36, isMoney: false, getValue: (r) => normText(r["案件名稱"]) });
        specs.push({ header: "縣市", wch: 10, isMoney: false, getValue: (r) => normText(r["縣市"]) });
        specs.push({ header: "溪別", wch: 14, isMoney: false, getValue: (r) => normText(r["溪別"]) });
        return;
      }
      const meta = FALLBACK_EXPORT_META[key];
      const header = (meta && meta.header) || col.exportHeader || col.label || key;
      const isMoney = Boolean((meta && meta.isMoney) || key === "approved_budget" || key === "settlement_budget" || key === "usable_budget");
      specs.push({
        header,
        wch: (meta && meta.wch) || 14,
        isMoney,
        getValue: (r) => {
          if (key === "settlement_budget") {
            const info = getSettlementInfo(r);
            return info.hasSettlement ? info.amountK : "";
          }
          if (typeof col.exportValue === "function") {
            const val = col.exportValue(r);
            return isMoney ? toMoneyCellValue(val, key === "settlement_budget") : (val == null ? "" : val);
          }
          return meta ? meta.fn(r) : normText(r[col.field || header]);
        }
      });
    });
    return specs;
  }

  function exportMasterExcel(filteredRows) {
    if (typeof XLSX === "undefined") return alert("尚未載入 SheetJS 元件，無法匯出 Excel");
    const rows = Array.isArray(filteredRows)
      ? filteredRows
      : ((typeof filteredRecords !== "undefined" && Array.isArray(filteredRecords)) ? filteredRecords : []);
    if (!rows.length) return alert("目前無可匯出的查詢明細資料");

    const activeCols = (typeof root.getActiveColumns === "function")
      ? root.getActiveColumns()
      : [{ key: "year_phase" }, { key: "nature_cat" }, { key: "branch" }, { key: "name_loc" }, { key: "approved_budget" }, { key: "settlement_budget" }, { key: "eng_code" }];
    const specs = buildColumnExportSpecs(activeCols);
    if (!specs.length) return alert("目前無可匯出的欄位設定");

    const aoa = [specs.map((s) => s.header)];
    rows.forEach((r) => aoa.push(specs.map((s) => s.getValue(r))));
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = specs.map((s) => ({ wch: s.wch }));
    specs.forEach((spec, cIdx) => {
      if (!spec.isMoney) return;
      for (let rIdx = 1; rIdx <= rows.length; rIdx++) {
        const cell = ws[XLSX.utils.encode_cell({ r: rIdx, c: cIdx })];
        if (cell && typeof cell.v === "number" && !Number.isNaN(cell.v)) {
          cell.t = "n";
          cell.z = "#,##0";
        }
      }
    });

    const d = new Date();
    const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "歷年查詢明細");
    XLSX.writeFile(wb, `治水雲庫_歷年查詢明細_${stamp}.xlsx`);
  }

  root.getSettlementInfo = getSettlementInfo;
  root.invalidateSettlementCache = invalidateSettlementCache;
  root.getCaseStageFromActive = getCaseStageFromActive;
  root.exportMasterExcel = exportMasterExcel;
})();
