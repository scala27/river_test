/**
 * 治水雲庫 V2 — ② 工程進度管考階段判別、統計拆分與 6 欄排序模組
 * 須於 index.html 中載入於 js/progress/progress_core.js 之前
 */

/**
 * 取得案件核定梯次顯示標籤（空白預設為「先期」，與 ① 年度核定一致）
 */
function getProgressPhaseLabel(c) {
  return String(c?.["核定梯次"] || "先期").trim() || "先期";
}

/**
 * 取得案件階段歸類鍵值（「增辦」與「期中」歸為「增辦」，其餘歸為「先期」）
 */
function getProgressPhaseKey(c) {
  const label = getProgressPhaseLabel(c);
  return (label === "增辦" || label === "期中") ? "增辦" : "先期";
}

/**
 * 依階段模式過濾案件列表（"先期" 僅留先期、"增辦" 僅留增辦、"ALL" 留全部）
 */
function filterProgressCasesByPhase(cases, phaseMode) {
  const list = Array.isArray(cases) ? cases : [];
  if (!phaseMode || phaseMode === "ALL") return list.slice();
  if (phaseMode === "增辦") {
    return list.filter(c => getProgressPhaseKey(c) === "增辦");
  }
  return list.filter(c => getProgressPhaseKey(c) === "先期");
}

/**
 * 拆分先期與增辦件數與明細清單（確保 xianqiCount + zengbanCount === total）
 */
function getProgressPhaseBreakdown(cases) {
  const list = Array.isArray(cases) ? cases : [];
  const xianqiList = [];
  const zengbanList = [];
  list.forEach(c => {
    if (getProgressPhaseKey(c) === "增辦") zengbanList.push(c);
    else xianqiList.push(c);
  });
  return {
    total: list.length,
    xianqiCount: xianqiList.length,
    zengbanCount: zengbanList.length,
    xianqiList,
    zengbanList
  };
}

/**
 * 統計四狀態執行件數（未發包、已決標待開工、施工中、已完工）
 */
function getProgressStageCounts(cases) {
  const list = Array.isArray(cases) ? cases : [];
  const counts = { total: list.length, prebid: 0, awarded: 0, building: 0, done: 0 };
  list.forEach(c => {
    const st = deriveClientProgressStage(c);
    if (st === "未發包") counts.prebid++;
    else if (st === "已決標待開工") counts.awarded++;
    else if (st === "施工中") counts.building++;
    else if (st === "已完工") counts.done++;
  });
  return counts;
}

const PROGRESS_STAGE_ORDER = { "未發包": 1, "已決標待開工": 2, "施工中": 3, "已完工": 4 };
let progressSortState = { key: null, dir: null };

function toggleProgressSort(key) {
  if (progressSortState.key !== key) progressSortState = { key, dir: "asc" };
  else if (progressSortState.dir === "asc") progressSortState = { key, dir: "desc" };
  else progressSortState = { key: null, dir: null };
  renderProgressTableBody();
}

function getProgressSortIndicator(key) {
  if (progressSortState.key !== key) return "⇅";
  return progressSortState.dir === "asc" ? "▲" : (progressSortState.dir === "desc" ? "▼" : "⇅");
}

function getProgressBranchOrder(c) {
  const key = v2NormBranch(c["分署"]);
  return (typeof CHINESE_NUM_ORDER !== "undefined" && CHINESE_NUM_ORDER[key]) || 99;
}

function compareProgressEngCode(a, b) {
  const cmp = String(a["工程編號"] || "").localeCompare(String(b["工程編號"] || ""), "zh-Hant", { numeric: true });
  return cmp !== 0 ? cmp : String(a.case_uid || "").localeCompare(String(b.case_uid || ""), "zh-Hant", { numeric: true });
}

function compareProgressDefault(a, b) {
  const sDiff = (PROGRESS_STAGE_ORDER[deriveClientProgressStage(a)] || 99) - (PROGRESS_STAGE_ORDER[deriveClientProgressStage(b)] || 99);
  if (sDiff !== 0) return sDiff;
  const bDiff = getProgressBranchOrder(a) - getProgressBranchOrder(b);
  return bDiff !== 0 ? bDiff : compareProgressEngCode(a, b);
}

function compareProgressDate(valA, valB, mult) {
  if (!valA && !valB) return 0;
  if (!valA) return 1;
  if (!valB) return -1;
  return valA.localeCompare(valB) * mult;
}

function sortProgressRows(rows) {
  const { key, dir } = progressSortState;
  const mult = dir === "desc" ? -1 : 1;
  const dateFieldMap = {
    bid_date: ["實際決標日", "預定決標日"],
    start_date: ["實際開工日", "預定開工日"],
    end_date: ["實際完工日", "預定完工日"]
  };
  return rows.slice().sort((a, b) => {
    if (!key || !dir) return compareProgressDefault(a, b);
    let diff = 0;
    if (key === "branch") diff = (getProgressBranchOrder(a) - getProgressBranchOrder(b)) * mult;
    else if (key === "eng_code") diff = compareProgressEngCode(a, b) * mult;
    else if (key === "stage") {
      diff = ((PROGRESS_STAGE_ORDER[deriveClientProgressStage(a)] || 99) - (PROGRESS_STAGE_ORDER[deriveClientProgressStage(b)] || 99)) * mult;
    } else if (dateFieldMap[key]) {
      const [actF, planF] = dateFieldMap[key];
      diff = compareProgressDate(String(a[actF] || a[planF] || "").trim(), String(b[actF] || b[planF] || "").trim(), mult);
    }
    return diff !== 0 ? diff : compareProgressDefault(a, b);
  });
}
