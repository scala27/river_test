/**
 * 治水雲庫 V2 — ④ 生態檢核核心邏輯、採購上限檢核與匯出模組
 */

let v2EcologicalCases = [];
let v2PendingEcoImport = [];
let currentEcoSubTab = "active"; // "active" | "closed" | "charts"

const V2_ECO_TEN_BRANCHES = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
const V2_ECO_BRANCH_ORDER = {
  "一": 1, "二": 2, "三": 3, "四": 4, "五": 5,
  "六": 6, "七": 7, "八": 8, "九": 9, "十": 10,
  "水規分署": 11
};

const V2_ECO_PROCUREMENT_KEYS = [
  "採購金額(契約上限(含後擴))",
  "採購金額(契約上限(含後擴))_千元",
  "採購金額_千元",
  "採購金額",
  "procurement_amount"
];

function initV2EcologicalData(json) {
  v2EcologicalCases = Array.isArray(json.ecologicalCases) ? json.ecologicalCases : [];
}

function canManageEcologicalAll() {
  return v2AuthState.role === "admin";
}

function canEditSingleEcologicalCase(c) {
  if (canManageEcologicalAll()) return true;
  if (v2AuthState.role === "branch" && v2AuthState.branch) {
    return v2NormBranch(c["分署別"]) === v2NormBranch(v2AuthState.branch);
  }
  return false;
}

function getEcoTodayStr() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function parseEcoStartEndFromRecord(c) {
  const s = parseInt(c["起年"], 10);
  const e = parseInt(c["迄年"], 10);
  if (s && e) return { startYr: s, endYr: e, isSingleYear: s === e };
  const yrStr = String(c["年度"] || "").trim();
  const mRange = yrStr.match(/(1\d{2})\s*[-~～]\s*(1\d{2})/);
  if (mRange) {
    const sy = parseInt(mRange[1], 10);
    const ey = parseInt(mRange[2], 10);
    return { startYr: sy, endYr: ey, isSingleYear: sy === ey };
  }
  const fallback = parseInt(yrStr, 10) || (new Date().getFullYear() - 1911);
  return { startYr: fallback, endYr: fallback, isSingleYear: true };
}

function getEcoLifecycleInfo(c) {
  const { endYr } = parseEcoStartEndFromRecord(c);
  const closeDate = String(c["自動結案日"] || "").trim() || `${endYr + 1911}-12-31`;
  const rawStatus = String(c["執行狀態"] || "").trim();
  if (getEcoTodayStr() > closeDate) return { status: "已結案", closeDate };
  if (rawStatus === "已結案") return { status: "已結案", closeDate };
  return { status: "執行中", closeDate };
}

function getActiveEcologicalCount() {
  return (v2EcologicalCases || []).filter(c => getEcoLifecycleInfo(c).status === "執行中").length;
}

function getEcoProcurementAmount(c) {
  if (!c || typeof c !== "object") return 0;
  for (let i = 0; i < V2_ECO_PROCUREMENT_KEYS.length; i++) {
    const raw = c[V2_ECO_PROCUREMENT_KEYS[i]];
    if (raw !== undefined && raw !== null && String(raw).trim() !== "") {
      const cleaned = String(raw).replace(/,/g, "").trim();
      const num = Number(cleaned);
      if (!Number.isNaN(num)) return num;
    }
  }
  return 0;
}

function isEcoOverProcurementLimit(limitVal, execTotalVal) {
  const limit = Number(limitVal) || 0;
  const execTotal = Number(execTotalVal) || 0;
  return limit > 0 && execTotal > limit;
}

function getEcoOverLimitStatus(c) {
  const limit = getEcoProcurementAmount(c);
  const execBrk = getEcoExecBreakdown(c);
  const execTotal = Number((execBrk.y1 + execBrk.y2).toFixed(3));
  return {
    limit,
    execTotal,
    isOver: isEcoOverProcurementLimit(limit, execTotal)
  };
}

function getEcoApprovedBreakdown(c) {
  const { isSingleYear } = parseEcoStartEndFromRecord(c);
  const a1 = parseFloat(c["第1年核定經費_千元"]) || 0;
  const a2 = isSingleYear ? 0 : (parseFloat(c["第2年核定經費_千元"]) || 0);
  const rawTotal = parseFloat(c["核定經費_千元"]) || 0;
  if (a1 === 0 && a2 === 0 && rawTotal > 0) return { a1: rawTotal, a2: 0, total: rawTotal };
  return { a1, a2, total: Number((a1 + a2).toFixed(3)) };
}

function getEcoExecBreakdown(c) {
  const { isSingleYear } = parseEcoStartEndFromRecord(c);
  const y1 = parseFloat(c["第1年執行經費_千元"]) || 0;
  const y2 = isSingleYear ? 0 : (parseFloat(c["第2年執行經費_千元"]) || 0);
  const rawTotal = parseFloat(c["執行經費_千元"]) || 0;
  if (y1 === 0 && y2 === 0 && rawTotal > 0) return { y1: rawTotal, y2: 0, total: rawTotal };
  return { y1, y2, total: Number((y1 + y2).toFixed(3)) };
}

function getEcoCodeBreakdown(c) {
  const { isSingleYear } = parseEcoStartEndFromRecord(c);
  const rawLegacy = String(c["工程編號"] || "").trim();
  let c1 = String(c["第1年工程編號"] || "").trim();
  let c2 = isSingleYear ? "" : String(c["第2年工程編號"] || "").trim();
  if (!c1 && !c2 && rawLegacy) {
    const parts = rawLegacy.split("/").map(s => s.trim()).filter(Boolean);
    c1 = parts[0] || "";
    c2 = isSingleYear ? "" : (parts[1] || "");
  }
  return { c1, c2 };
}

function switchEcoSubTab(subTab) {
  currentEcoSubTab = ["active", "closed", "charts"].includes(subTab) ? subTab : "active";
  renderEcologicalView();
}

function getEcologicalFilters() {
  return {
    period: document.getElementById("selEcoPeriod")?.value || "ALL",
    branch: document.getElementById("selEcoBranch")?.value || "ALL",
    kw: normalizeText(document.getElementById("txtEcoKeyword")?.value || "").toLowerCase()
  };
}

function getFilteredEcologicalRows() {
  const { period, branch, kw } = getEcologicalFilters();
  const targetStatus = currentEcoSubTab === "closed" ? "已結案" : "執行中";

  return (v2EcologicalCases || [])
    .filter(c => {
      if (getEcoLifecycleInfo(c).status !== targetStatus) return false;
      if (period !== "ALL" && String(c["年度"]).trim() !== period) return false;
      if (branch !== "ALL" && v2NormBranch(c["分署別"]) !== branch) return false;
      if (kw) {
        const hay = `${c.eco_uid} ${c["年度"]} ${c["分署別"]} ${c["計畫名稱"] || ""} ${c["執行廠商"] || ""} ${c["第1年工程編號"] || ""} ${c["第2年工程編號"] || ""} ${c["工程編號"] || ""} ${c["備註"] || ""}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const pa = parseEcoStartEndFromRecord(a);
      const pb = parseEcoStartEndFromRecord(b);
      if (pb.startYr !== pa.startYr) return pb.startYr - pa.startYr;
      if (pb.endYr !== pa.endYr) return pb.endYr - pa.endYr;
      return (V2_ECO_BRANCH_ORDER[v2NormBranch(a["分署別"])] || 99) - (V2_ECO_BRANCH_ORDER[v2NormBranch(b["分署別"])] || 99);
    });
}

function exportEcologicalExcel() {
  const rows = getFilteredEcologicalRows();
  if (!rows.length) return alert("目前無可匯出的生態檢核案件");
  const data = rows.map(c => {
    const { startYr, endYr, isSingleYear } = parseEcoStartEndFromRecord(c);
    const life = getEcoLifecycleInfo(c);
    const { a1, a2 } = getEcoApprovedBreakdown(c);
    const { y1, y2 } = getEcoExecBreakdown(c);
    const { c1, c2 } = getEcoCodeBreakdown(c);
    return {
      "執行狀態": life.status,
      "自動結案日": life.closeDate,
      "年度": isSingleYear ? `${startYr}` : `${startYr}-${endYr}`,
      "分署別": v2DisplayBranch(c["分署別"]),
      "案名": c["計畫名稱"] || "",
      "執行廠商": c["執行廠商"] || "",
      "第1年工程編號": c1,
      "第2年工程編號": isSingleYear ? "" : c2,
      "第1年核定經費_千元": a1,
      "第2年核定經費_千元": isSingleYear ? 0 : a2,
      "預算金額_千元": parseFloat(c["預算金額_千元"]) || 0,
      "決標金額_千元": parseFloat(c["決標金額_千元"]) || 0,
      "採購金額(契約上限(含後擴))_千元": getEcoProcurementAmount(c),
      "決標公告日": String(c["決標公告日"] || "").trim(),
      "是否訂有後續擴充": String(c["後續擴充"] || "").trim() === "否" ? "否" : "是",
      "第1年執行經費_千元": y1,
      "第2年執行經費_千元": isSingleYear ? 0 : y2,
      "備註": c["備註"] || ""
    };
  });
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "生態檢核案件");
  XLSX.writeFile(wb, `治水雲庫V2_生態檢核_${currentEcoSubTab === "closed" ? "已結案歷史檔" : "執行中案件"}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
