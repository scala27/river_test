/**
 * 治水雲庫 V2 — 年度核定案件（聚焦當年度核定明細 ＋ 動態介接執行狀態）＋ 四軌權限管理
 */

let v2ActiveCases = [];
let v2BudgetMap = {}; // { case_uid: budgetRecord }
let v2ApprovalProgressMap = {}; // { case_uid: progressRecord }
let v2ApprovalLedgerMap = {};   // { case_uid: { hasEntries, isSettled } }
let v2CurrentMonth = "";
let v2LifecycleLoaded = false;
let v2PendingApprovalImport = [];

// 四軌統一權限狀態
let v2AuthState = {
  role: "guest", // "guest" | "admin" | "budget" | "progress" | "branch"
  passcode: "",
  branch: "",
  label: "檢視模式"
};
let v2SelectedLoginRole = "admin";
let branchSession = { branch: "", passcode: "" };

const V2_BRANCH_KEYS = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "水規分署"];
const V2_PURE_ENG_CATEGORIES = ["工程", "維修改善工程"];
const V2_APPROVAL_CATEGORY_SORT_ORDER = {
  "工程": 1,
  "用地取得": 2,
  "用地先期作業": 3,
  "用地先期": 3,
  "委託設計/監造": 4,
  "橋梁改建/補助": 5,
  "逕流分擔/補助": 6,
  "補助案件": 7,
  "維修改善工程": 8
};
const V2_APPROVAL_FALLBACK_CATEGORIES = ["工程", "維修改善工程", "委託設計/監造", "用地取得", "用地先期作業", "橋梁改建/補助", "補助案件", "逕流分擔/補助"];
const V2_APPROVAL_FALLBACK_NATURES = ["河川", "區排", "調適", "環境", "整建", "維修"];
const V2_APPROVAL_FALLBACK_COLUMNS = [
  { key: "year_phase", label: "年度／階段", visible: true, locked: false },
  { key: "nature_cat", label: "性質／類別", visible: true, locked: false },
  { key: "branch", label: "分署別", visible: true, locked: false },
  { key: "name_loc", label: "案件名稱／縣市.溪別", visible: true, locked: true },
  { key: "approved_budget", label: "核定經費", visible: true, locked: false },
  { key: "usable_budget", label: "可支用經費", visible: true, locked: false },
  { key: "eng_code", label: "工程編號", visible: true, locked: false },
  { key: "exec_status", label: "狀態", visible: true, locked: false },
  { key: "concern", label: "地方關切", visible: true, locked: false },
  { key: "action", label: "操作", visible: true, locked: false, adminOnly: true }
];
let v2AppPureEngOnly = false;
let v2AppShowKpiCards = false;

function v2GetCategoriesList() {
  return (typeof CATEGORIES_LIST !== "undefined" && Array.isArray(CATEGORIES_LIST) && CATEGORIES_LIST.length)
    ? CATEGORIES_LIST
    : V2_APPROVAL_FALLBACK_CATEGORIES;
}

function v2GetCurrentNaturesList() {
  return (typeof V2_NATURE_LIST_CURRENT !== "undefined" && Array.isArray(V2_NATURE_LIST_CURRENT) && V2_NATURE_LIST_CURRENT.length)
    ? V2_NATURE_LIST_CURRENT
    : V2_APPROVAL_FALLBACK_NATURES;
}

function v2NormNature(raw) {
  if (typeof formatAppendixToNature === "function") return formatAppendixToNature(raw);
  return String(raw || "").trim();
}

function v2NormCat(raw) {
  if (typeof normalizeCategoryName === "function") return normalizeCategoryName(raw);
  return String(raw || "").trim() || "工程";
}

function v2MatchNatureFilter(rawNature, selectedNature) {
  if (!selectedNature || selectedNature === "ALL") return true;
  const normVal = typeof formatAppendixToNature === "function"
    ? formatAppendixToNature(rawNature)
    : String(rawNature || "").trim();
  return normVal === selectedNature;
}

function getApprovalVisibleColumns(isAdmin) {
  if (window.V2ApprovalColumns && typeof window.V2ApprovalColumns.getVisibleColumns === "function") {
    const cols = window.V2ApprovalColumns.getVisibleColumns(isAdmin);
    if (Array.isArray(cols) && cols.length) return cols;
  }
  return V2_APPROVAL_FALLBACK_COLUMNS.filter(col => col.visible && (isAdmin || !col.adminOnly));
}

// ========== 四軌權限判斷輔助函式 ==========
function canEditApproval() {
  return v2AuthState.role === "admin";
}

function canEditBudget() {
  return v2AuthState.role === "admin" || v2AuthState.role === "budget";
}

function canEditProgress() {
  return v2AuthState.role === "admin" || v2AuthState.role === "progress" || v2AuthState.role === "branch";
}

function canEditHistory() {
  return v2AuthState.role === "admin";
}

function v2IsPureEngineering(c) {
  return V2_PURE_ENG_CATEGORIES.includes(String(c["類別"] || "").trim());
}

function v2NormBranch(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (s.includes("水規")) return "水規分署";
  return s.replace(/^第/, "").replace(/河川分署$/, "").replace(/分署$/, "").trim();
}

function v2DisplayBranch(raw) {
  const k = v2NormBranch(raw);
  if (!k) return "-";
  return k === "水規分署" ? "水規分署" : `${k}分署`;
}

function v2GetNormalizedCoreName(rawName) {
  const base = typeof getCoreProjectName === "function"
    ? getCoreProjectName(rawName)
    : String(rawName || "").replace(/^1\d{2}年度?/, "").trim();
  return String(base || "")
    .replace(/（[^）]*）/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/[\s\-_．.]/g, "")
    .trim();
}

function getLatestApprovedYear() {
  const years = Array.from(new Set((v2ActiveCases || []).map(c => String(c["核定年度"] || "").trim()).filter(Boolean)))
    .sort((a, b) => (parseInt(b, 10) || 0) - (parseInt(a, 10) || 0));
  return years.length ? years[0] : String(new Date().getFullYear() - 1911);
}

/**
 * 動態介接執行狀態（整合 ② 工程進度管考 與 ③ 案件經費登載 帳務狀態）
 */
function resolveCaseExecutionStatus(c) {
  const stage = String(c.lifecycle_stage || "").trim();
  if (stage === "撤案") {
    return { code: "撤案", label: "撤案", badgeCls: "bg-slate-200 text-slate-600 border-slate-300" };
  }

  const uid = String(c.case_uid || "").trim();
  const ledgerInfo = v2ApprovalLedgerMap[uid] || {};
  const budSummary = v2BudgetMap[uid] || {};
  const prog = v2ApprovalProgressMap[uid] || null;

  // 1. 若經費登載已完成最終決算，優先顯示「已決算」
  if (ledgerInfo.isSettled || String(budSummary["經費狀態"] || "").includes("決算")) {
    return { code: "已決算", label: "已決算", badgeCls: "bg-slate-100 text-slate-700 border-slate-300" };
  }

  // 2. 純工程案件：依 ② 工程進度管考即時反映階段
  if (v2IsPureEngineering(c) && prog) {
    const pStatus = String(prog["執行狀態"] || "").trim();
    const actPct = parseFloat(prog["實際進度_%"]) || 0;
    if (pStatus === "已結案" || stage === "已結案" || stage === "已結案入庫") {
      return { code: "已結案", label: "已結案", badgeCls: "bg-slate-100 text-slate-700 border-slate-300" };
    }
    if (pStatus === "已完工" || prog["實際完工日"] || actPct >= 100) {
      return { code: "已完工", label: "已完工", badgeCls: "bg-emerald-50 text-emerald-700 border-emerald-300" };
    }
    if (pStatus === "施工中" || prog["實際開工日"] || actPct > 0) {
      return { code: "施工中", label: "施工中", badgeCls: "bg-[#ED6D35]/15 text-[#ED6D35] border-[#ED6D35]/40" };
    }
    if (pStatus === "決標待開工" || prog["實際決標日"]) {
      return { code: "決標待開工", label: "決標待開工", badgeCls: "bg-[#004E89]/12 text-[#004E89] border-[#004E89]/30" };
    }
    if (pStatus === "招標中" || prog["實際上網日"]) {
      return { code: "招標中", label: "招標中", badgeCls: "bg-amber-50 text-amber-700 border-amber-300" };
    }
    return { code: "未發包", label: "未發包", badgeCls: "bg-rose-50 text-rose-700 border-rose-200" };
  }

  // 3. 非純工程案件（設計監造、用地、補助）或歷史已結案
  if (stage === "已結案" || stage === "已結案入庫") {
    return { code: "已結案", label: "已結案", badgeCls: "bg-slate-100 text-slate-700 border-slate-300" };
  }
  if (ledgerInfo.hasEntries || (parseFloat(budSummary["發包或契約金額_千元"]) || 0) > 0) {
    return { code: "執行中", label: "經費執行中", badgeCls: "bg-[#004E89]/12 text-[#004E89] border-[#004E89]/30" };
  }
  return { code: "未發包", label: "核定待執行", badgeCls: "bg-slate-50 text-[#1D3557]/70 border-[#1D3557]/20" };
}

function findCrossYearCandidateForImport(rec) {
  const yr = String(rec["核定年度"] || "").trim();
  const brKey = v2NormBranch(rec["分署"]);
  const cat = String(rec["類別"] || "").trim();
  const core = v2GetNormalizedCoreName(rec["案件名稱"]);
  if (!brKey || !core || core.length < 4) return null;

  const candidates = (v2ActiveCases || []).filter(c => {
    if (c.lifecycle_stage === "撤案" || c.lifecycle_stage === "已結案入庫") return false;
    if (String(c["核定年度"] || "").trim() === yr) return false;
    if (v2NormBranch(c["分署"]) !== brKey) return false;
    if (String(c["類別"] || "").trim() !== cat) return false;
    return v2GetNormalizedCoreName(c["案件名稱"]) === core;
  });

  if (!candidates.length) return null;
  candidates.sort((a, b) => (parseInt(b["核定年度"], 10) || 0) - (parseInt(a["核定年度"], 10) || 0));
  return candidates[0];
}
