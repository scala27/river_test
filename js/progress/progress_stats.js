/**
 * 治水雲庫 V2 — ② 工程進度管考階段判別、管控日檢核、統計拆分與 7 欄排序模組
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

/**
 * 取得案件發包管控日（優先讀取案件本身欄位，空白則回退查詢 v2ApprovalProgressMap）
 */
function getProgressControlDate(c) {
  const direct = String(c?.["管控日"] || "").trim();
  if (direct) return direct;
  const uid = String(c?.case_uid || "").trim();
  if (uid && typeof v2ApprovalProgressMap !== "undefined" && v2ApprovalProgressMap) {
    const mapped = String(v2ApprovalProgressMap[uid]?.["管控日"] || "").trim();
    if (mapped) return mapped;
  }
  return "";
}

/**
 * 判定案件是否已逾發包管控日（僅限未發包且無實際決標日之案件）
 */
function isProgressControlOverdue(c, todayStr) {
  if (deriveClientProgressStage(c) !== "未發包") return false;
  if (String(c?.["實際決標日"] || "").trim()) return false;
  const ctrl = getProgressControlDate(c);
  const today = String(todayStr || "").trim()
    || (typeof getTodayIsoDateStr === "function" ? getTodayIsoDateStr() : "");
  return Boolean(ctrl && today && today > ctrl);
}

/**
 * 格式化管控日儲存格 HTML（未設定顯示 -、已逾管控日以赤紅粗體顯示）
 */
function formatControlDateCell(c, todayStr) {
  const ctrl = getProgressControlDate(c);
  if (!ctrl) return `<div class="font-mono tabular-nums text-slate-400">-</div>`;
  if (isProgressControlOverdue(c, todayStr)) {
    return `<div class="font-mono tabular-nums text-rose-700 font-bold" title="已逾發包管控日">${escapeHtmlAttr(ctrl)}</div>`;
  }
  return `<div class="font-mono tabular-nums text-slate-700 font-medium">${escapeHtmlAttr(ctrl)}</div>`;
}

/** 渲染雙行期程儲存格（預定／實際，逾期預定日以赤紅粗體標示） */
function formatDualDateCell(planDate, actDate, todayStr) {
  const p = String(planDate || "").trim();
  const a = String(actDate || "").trim();
  const isOverduePlan = Boolean(p && p < todayStr && !a);
  const pHtml = p
    ? `<div class="font-mono tabular-nums ${isOverduePlan ? "text-rose-700 font-bold" : "text-slate-500"}">預：${escapeHtmlAttr(p)}</div>`
    : `<div class="font-mono tabular-nums text-slate-400">預：-</div>`;
  const aHtml = a
    ? `<div class="font-mono tabular-nums text-slate-700 font-medium">實：${escapeHtmlAttr(a)}</div>`
    : `<div class="font-mono tabular-nums text-slate-400">實：-</div>`;
  return `${pHtml}${aHtml}`;
}

/** 稽催通報下拉選單展開／收合控制（點擊外部或按 Esc 自動收合） */
function closeProgNotifyMenu() {
  const menu = document.getElementById("progNotifyMenu");
  const btn = document.getElementById("btnProgNotifyMenu");
  if (menu) menu.classList.add("hidden");
  if (btn) btn.setAttribute("aria-expanded", "false");
}

function toggleProgNotifyMenu(event) {
  if (event) event.stopPropagation();
  const menu = document.getElementById("progNotifyMenu");
  const btn = document.getElementById("btnProgNotifyMenu");
  if (!menu) return;
  const willOpen = menu.classList.contains("hidden");
  menu.classList.toggle("hidden", !willOpen);
  if (btn) btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
}

if (typeof document !== "undefined" && typeof window !== "undefined" && !window._progNotifyMenuBound) {
  window._progNotifyMenuBound = true;
  document.addEventListener("click", e => {
    const wrap = document.getElementById("progNotifyDropdownWrap");
    if (wrap && !wrap.contains(e.target)) closeProgNotifyMenu();
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeProgNotifyMenu(); });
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
    } else if (key === "control_date") {
      diff = compareProgressDate(getProgressControlDate(a), getProgressControlDate(b), mult);
    } else if (dateFieldMap[key]) {
      const [actF, planF] = dateFieldMap[key];
      diff = compareProgressDate(String(a[actF] || a[planF] || "").trim(), String(b[actF] || b[planF] || "").trim(), mult);
    }
    return diff !== 0 ? diff : compareProgressDefault(a, b);
  });
}
