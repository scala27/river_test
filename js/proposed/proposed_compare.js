/**
 * 治水雲庫 V2.16 — 第 0 站「會前提報」雙引擎智慧比對與稽核匯出模組
 * 引擎一：前期（targetYear - 1）未發包案件重複提報預警
 * 引擎二：同年度（targetYear）提報 vs 正式核定自動差額稽核
 */
(function () {
  "use strict";

  const WraProposed = (window.WraProposed = window.WraProposed || {});

  const cleanStr = (v) => String(v === undefined || v === null ? "" : v).normalize("NFKC").trim();

  function toBranchKey(raw) {
    if (typeof WraProposed.normalizeProposedBranch === "function") return WraProposed.normalizeProposedBranch(raw);
    const s = cleanStr(raw).replace(/\s+/g, "");
    if (!s) return "";
    if (/水規|水利規劃/.test(s)) return "水規分署";
    const m = s.match(/^第?([一二三四五六七八九十])(?:河川分署|河川局|河|分署)?$/);
    if (m) return `${m[1]}分署`;
    const base = typeof v2NormBranch === "function" ? cleanStr(v2NormBranch(s)) : s;
    return base || s;
  }

  function stripCoreName(rawName) {
    let s = cleanStr(rawName).replace(/台/g, "臺").replace(/^1\d{2}\s*年度?/, "").trim();
    if (typeof getCoreProjectName === "function") s = cleanStr(getCoreProjectName(s));
    return s
      .replace(/^1\d{2}\s*年度?/, "")
      .replace(/[（(][^）)]*[）)]/g, "")
      .replace(/[\s\-_—－·．.,、/\\]/g, "")
      .trim();
  }

  const GENERIC_TERMS_RE = /1\d{2}\s*年度?|構造物維修改善工程|維修改善工程|新建工程|改善工程|防護工程|治理工程|護岸工程|堤防工程|整建工程|應急工程|復建工程|疏濬工程|清疏工程|用地先期作業|用地先期|用地取得|先期作業|委託設計監造|委託設計|委託監造|設計技術服務|第[一二三四五六七八九十\d]+期|[一二三四五六七八九十]+標|[A-Z]標|工程|計畫/g;

  function normalizeRiver(raw) {
    return cleanStr(raw).replace(/台/g, "臺").replace(/[\s\-_]/g, "");
  }

  function extractProperTokens(rawName, riverNorm) {
    let s = cleanStr(rawName).replace(/台/g, "臺").replace(GENERIC_TERMS_RE, "");
    if (riverNorm) s = s.split(riverNorm).join("");
    return s.replace(/[（()）\[\]【】\s\-_—－·．.,、/\\~～]/g, "").trim();
  }

  function calcTokenScore(a, b) {
    if (!a || !b || a.length < 2 || b.length < 2) return 0;
    if (a === b) return 1;
    if (Math.min(a.length, b.length) >= 3 && (a.includes(b) || b.includes(a))) return 0.92;
    const freq = new Map();
    for (let i = 0; i < a.length; i++) freq.set(a[i], (freq.get(a[i]) || 0) + 1);
    let common = 0;
    for (let i = 0; i < b.length; i++) {
      const cnt = freq.get(b[i]) || 0;
      if (cnt > 0) { common++; freq.set(b[i], cnt - 1); }
    }
    const uni = (2 * common) / (a.length + b.length);
    const biSet = new Set();
    for (let i = 0; i < a.length - 1; i++) biSet.add(a.slice(i, i + 2));
    let biHit = 0;
    for (let i = 0; i < b.length - 1; i++) { if (biSet.has(b.slice(i, i + 2))) biHit++; }
    const bi = (2 * biHit) / Math.max(1, (a.length - 1) + (b.length - 1));
    return bi >= 0.4 ? Math.max(uni, (uni + bi) / 2) : (uni * 0.65);
  }

  function getUncontractedStatus(c, progMap) {
    const stage = cleanStr(c.lifecycle_stage);
    if (stage === "撤案" || stage === "已結案" || stage === "已結案入庫") return "";
    const uid = cleanStr(c.case_uid);
    const code = cleanStr(c["工程編號"]);
    const prog = (uid && progMap[uid]) || (code && progMap[code]) || null;
    if (!prog) return "未發包";
    const status = cleanStr(prog["執行狀態"] || prog.status);
    if (status.includes("未發包")) return status;
    const hasAward = Boolean(cleanStr(prog.actual_award_date || prog["實際決標日"] || prog["實際開工日"] || prog["實際完工日"]));
    if (hasAward) return "";
    return !["施工中", "已完工", "決標待開工", "已結案"].includes(status) ? (status || "未發包") : "";
  }

  function getActiveCasesSafe() {
    if (typeof v2ActiveCases !== "undefined" && Array.isArray(v2ActiveCases)) return v2ActiveCases;
    return Array.isArray(window.v2ActiveCases) ? window.v2ActiveCases : [];
  }

  function getProgressMapSafe() {
    if (typeof v2ApprovalProgressMap !== "undefined" && v2ApprovalProgressMap) return v2ApprovalProgressMap;
    return (window.v2ApprovalProgressMap && typeof window.v2ApprovalProgressMap === "object") ? window.v2ApprovalProgressMap : {};
  }

  function buildPrevUncontractedIndex(activeCases, progMap, prevYear) {
    const byBranchRiver = new Map();
    if (!prevYear) return byBranchRiver;
    for (let i = 0; i < activeCases.length; i++) {
      const c = activeCases[i];
      if (cleanStr(c["核定年度"]) !== prevYear) continue;
      const unStatus = getUncontractedStatus(c, progMap);
      if (!unStatus) continue;
      const brKey = toBranchKey(c["分署"]);
      const river = normalizeRiver(c["溪別"] || c["排水名稱"]);
      if (!brKey || !river) continue;
      const key = `${brKey}|${river}`;
      const item = {
        code: cleanStr(c["工程編號"] || c.case_uid),
        name: cleanStr(c["案件名稱"]),
        proper: extractProperTokens(c["案件名稱"], river),
        river,
        status: unStatus,
        budget: parseFloat(c["核定經費_千元"]) || 0
      };
      if (!byBranchRiver.has(key)) byBranchRiver.set(key, []);
      byBranchRiver.get(key).push(item);
    }
    return byBranchRiver;
  }

  function buildYearApprovedIndex(activeCases, targetYear) {
    const byBranchCore = new Map();
    const byCoreOnly = new Map();
    let count = 0;
    if (!targetYear) return { byBranchCore, byCoreOnly, hasData: false };
    for (let i = 0; i < activeCases.length; i++) {
      const c = activeCases[i];
      if (cleanStr(c["核定年度"]) !== targetYear || cleanStr(c.lifecycle_stage) === "撤案") continue;
      count++;
      const core = stripCoreName(c["案件名稱"]);
      if (!core) continue;
      const brKey = toBranchKey(c["分署"]);
      const rec = { code: cleanStr(c["工程編號"] || c.case_uid), budget: parseFloat(c["核定經費_千元"]) || 0 };
      if (brKey && !byBranchCore.has(`${brKey}|${core}`)) byBranchCore.set(`${brKey}|${core}`, rec);
      if (!byCoreOnly.has(core)) byCoreOnly.set(core, rec);
    }
    return { byBranchCore, byCoreOnly, hasData: count > 0 };
  }

  function findRepeatMatch(row, rowRiver, candidates) {
    if (!rowRiver || !candidates || !candidates.length) return null;
    const proper = extractProperTokens(row.name, rowRiver);
    if (proper.length < 2) return null;
    let best = null, bestScore = 0;
    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i];
      if (!cand.river || cand.river !== rowRiver) continue;
      const score = calcTokenScore(proper, cand.proper);
      if (score >= 0.72 && score > bestScore) {
        bestScore = score;
        best = {
          code: cand.code,
          name: cand.name,
          budget: cand.budget,
          status: cand.status || "未發包",
          reason: `同分署同溪別核心專有名詞重疊 (${Math.round(score * 100)}%)`
        };
      }
    }
    return best;
  }

  function compareProposedRows(rows, targetYear) {
    const list = Array.isArray(rows) ? rows : [];
    const yr = cleanStr(targetYear);
    const yrNum = parseInt(yr, 10);
    const prevYear = Number.isFinite(yrNum) && yrNum > 1 ? String(yrNum - 1) : "";

    const activeCases = getActiveCasesSafe();
    const progMap = getProgressMapSafe();
    const prevIndex = buildPrevUncontractedIndex(activeCases, progMap, prevYear);
    const apprIndex = buildYearApprovedIndex(activeCases, yr);

    const branchCounts = { "": 0 };
    (WraProposed.BRANCH_STRIP_ITEMS || []).forEach((b) => { if (b.key) branchCounts[b.key] = 0; });

    let totalBudget = 0, totalEstSpend = 0, repeatCount = 0;
    let approvedCount = 0, unapprovedCount = 0, pendingCount = 0;

    const enrichedRows = list.map((row) => {
      const brKey = toBranchKey(row.branch);
      const coreName = stripCoreName(row.name);
      const rowRiver = normalizeRiver(row.river);

      totalBudget += Number(row.proposedBudget) || 0;
      totalEstSpend += Number(row.estSpend) || 0;
      branchCounts[""] = (branchCounts[""] || 0) + 1;
      if (brKey) branchCounts[brKey] = (branchCounts[brKey] || 0) + 1;

      const repeatHit = (brKey && rowRiver) ? findRepeatMatch(row, rowRiver, prevIndex.get(`${brKey}|${rowRiver}`)) : null;
      const isRepeatUncontracted = Boolean(repeatHit);
      if (isRepeatUncontracted) repeatCount++;

      let compareStatus = "PENDING", approvedCode = "", approvedBudget = 0, diffAmount = 0;
      if (apprIndex.hasData) {
        const matched = apprIndex.byBranchCore.get(`${brKey}|${coreName}`) || apprIndex.byCoreOnly.get(coreName);
        if (matched) {
          compareStatus = "APPROVED";
          approvedCode = matched.code;
          approvedBudget = matched.budget;
          diffAmount = Math.round((approvedBudget - (Number(row.proposedBudget) || 0)) * 100) / 100;
          approvedCount++;
        } else {
          compareStatus = "UNAPPROVED";
          unapprovedCount++;
        }
      } else {
        pendingCount++;
      }

      return Object.assign({}, row, {
        isRepeatUncontracted,
        repeatMatchCode: repeatHit ? repeatHit.code : "",
        repeatMatchName: repeatHit ? repeatHit.name : "",
        repeatMatchBudget: repeatHit ? repeatHit.budget : 0,
        repeatMatchStatus: repeatHit ? repeatHit.status : "",
        repeatReason: repeatHit ? repeatHit.reason : "",
        compareStatus, approvedCode, approvedBudget, diffAmount
      });
    });

    return {
      enrichedRows,
      stats: {
        totalCount: enrichedRows.length,
        totalBudget: Math.round(totalBudget * 100) / 100,
        totalEstSpend: Math.round(totalEstSpend * 100) / 100,
        repeatCount, approvedCount, unapprovedCount, pendingCount,
        hasYearApprovedData: apprIndex.hasData,
        branchCounts
      }
    };
  }

  function exportCompareExcel(enrichedRows, year) {
    if (typeof XLSX === "undefined") { alert("尚未載入 XLSX 匯出元件"); return false; }
    const list = Array.isArray(enrichedRows) ? enrichedRows : [];
    if (!list.length) { alert("目前無可匯出之提報案件"); return false; }
    const statusLabel = { APPROVED: "已核列", UNAPPROVED: "未獲核列", PENDING: "待審查" };
    const sheetRows = list.map((r) => ({
      "年度": r.year || "",
      "分署": r.branch || "",
      "性質": r.nature || "",
      "類別": r.category || "",
      "縣市": r.city || "",
      "鄉鎮": r.town || "",
      "水系": r.riverSystem || "",
      "溪別": r.river || "",
      "案件名稱": r.name || "",
      "提報經費_千元": Number(r.proposedBudget) || 0,
      "預估可支用_千元": Number(r.estSpend) || 0,
      "智慧比對狀態": statusLabel[r.compareStatus] || "待審查",
      "前期未發包預警": r.isRepeatUncontracted ? (r.repeatReason || "疑似重複提報") : "",
      "疑似重複前期編號": r.repeatMatchCode || "",
      "對應115核定案名": r.repeatMatchName || "",
      "正式核定編號": r.approvedCode || "",
      "正式核定經費_千元": r.compareStatus === "APPROVED" ? (Number(r.approvedBudget) || 0) : "",
      "核定差額_千元": r.compareStatus === "APPROVED" ? (Number(r.diffAmount) || 0) : "",
      "地方關切": r.localConcern || "",
      "備註": r.note || ""
    }));
    const ws = XLSX.utils.json_to_sheet(sheetRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "會前提報智慧比對");
    XLSX.writeFile(wb, `治水雲庫_${cleanStr(year) || "全部"}年度_會前提報智慧比對結果.xlsx`);
    return true;
  }

  Object.assign(WraProposed, { compareProposedRows, exportCompareExcel });
})();
