/**
 * 治水雲庫 V2 — ② 工程進度管考核心邏輯模組
 * 負責狀態推導、期程檢核、篩選資料、匯出 Excel 與月報簽認通報
 */

let v2BranchContacts = [];
let v2ProgressSignoffs = [];
let v2ProgressSettings = {
  auto_enabled: "1", reminder_day: "1", deadline_day: "5", overdue_day: "6",
  overdue_daily_repeat: "1", last_reminder_sent_date: "", last_overdue_sent_date: ""
};

function initV2ProgressData(json) {
  v2BranchContacts = Array.isArray(json.branchContacts) ? json.branchContacts : [];
  v2ProgressSignoffs = Array.isArray(json.progressSignoffs) ? json.progressSignoffs : [];
  if (json.progressSettings && typeof json.progressSettings === "object") {
    v2ProgressSettings = Object.assign({}, v2ProgressSettings, json.progressSettings);
  }
  setTimeout(syncProgressNavBadge, 0);
}

function isProgressCompletedCase(c) {
  return Boolean(String(c?.["實際完工日"] || "").trim())
    || String(c?.["執行狀態"] || "").trim() === "已完工"
    || String(c?.lifecycle_stage || "").trim() === "已結案";
}

function syncProgressNavBadge() {
  const allEng = getAllPureEngActiveCases();
  const cnt = typeof filterProgressCasesByPhase === "function"
    ? filterProgressCasesByPhase(allEng, "先期").length
    : allEng.length;
  const navPureEng = document.getElementById("navBadgePureEng");
  const pCnt = document.getElementById("lblStage2ProgressCount");
  if (navPureEng) navPureEng.textContent = cnt;
  if (pCnt) pCnt.textContent = cnt;
}

function isProgressHeadquartersAdmin() {
  return v2AuthState.role === "admin" || v2AuthState.role === "progress";
}

function canEditSingleProgressCase(c) {
  const st = String(c?.lifecycle_stage || "").trim();
  if (st === "撤案" || st === "已結案入庫") return false;
  if (isProgressHeadquartersAdmin()) return true;
  if (v2AuthState.role === "branch" && v2AuthState.branch) {
    if (isProgressCompletedCase(c)) return false;
    return v2NormBranch(c["分署"]) === v2NormBranch(v2AuthState.branch);
  }
  return false;
}

function getTodayIsoDateStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getProgressCurrentRocMonth() {
  if (typeof v2CurrentMonth === "string" && v2CurrentMonth.trim()) return v2CurrentMonth.trim();
  const now = new Date();
  return `${now.getFullYear() - 1911}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/** 四狀態收斂推導：已完工 → 施工中 → 已決標待開工 → 未發包（原招標中歸入未發包） */
function deriveClientProgressStage(c) {
  if (isProgressCompletedCase(c)) return "已完工";
  if (String(c?.["實際開工日"] || "").trim()) return "施工中";
  if (String(c?.["實際決標日"] || "").trim()) return "已決標待開工";
  return "未發包";
}

function getProgressStageBadgeHtml(stage) {
  const map = { "未發包": "is-prebid", "已決標待開工": "is-awarded", "施工中": "is-building", "已完工": "is-done" };
  return `<span class="prog-stage-badge ${map[stage] || "is-prebid"}">${escapeHtmlAttr(stage)}</span>`;
}

/** 檢核單一工程案件之待補期程、逾期預警與本月更新狀態 */
function checkCasePendingIssues(c, todayStr, curMonth) {
  const issues = [];
  const stage = deriveClientProgressStage(c);
  if (stage === "已完工") return issues;

  const pBid = String(c["預定決標日"] || "").trim();
  const aBid = String(c["實際決標日"] || "").trim();
  const pStart = String(c["預定開工日"] || "").trim();
  const aStart = String(c["實際開工日"] || "").trim();
  const pEnd = String(c["預定完工日"] || "").trim();
  const aEnd = String(c["實際完工日"] || "").trim();

  if (pBid && pBid < todayStr && !aBid) issues.push("逾預定決標日");
  if (pStart && pStart < todayStr && !aStart) issues.push("逾預定開工日");
  if (pEnd && pEnd < todayStr && !aEnd) issues.push("逾預定完工日");
  if (!pBid) issues.push("缺預定決標日");
  if (!pEnd) issues.push("缺預定完工日");
  if (curMonth && String(c["最後更新月份"] || "").trim() !== curMonth) {
    issues.push("本月未更新");
  }
  return issues;
}

function getProgressFilters() {
  const defaultBranch = (v2AuthState.role === "branch" && v2AuthState.branch)
    ? v2NormBranch(v2AuthState.branch) : "ALL";
  return {
    phase: document.getElementById("selProgPhase")?.value || "先期",
    branch: document.getElementById("selProgBranch")?.value || defaultBranch,
    stage: document.getElementById("selProgStage")?.value || "ALL",
    alert: document.getElementById("selProgAlert")?.value || "ALL",
    kw: normalizeText(document.getElementById("txtProgKeyword")?.value || "").toLowerCase()
  };
}

/** 鎖定最新核定年度之全體純工程案件（含已完工，全年完整保留） */
function getAllPureEngActiveCases() {
  const latestYr = String(getLatestApprovedYear() || "").trim();
  return (v2ActiveCases || []).filter(c => {
    const st = String(c.lifecycle_stage || "").trim();
    return st !== "撤案"
      && st !== "已結案入庫"
      && String(c["核定年度"] || "").trim() === latestYr
      && v2IsPureEngineering(c);
  });
}

function onProgressPhaseChange() {
  renderProgressTableBody();
}

function toggleProgressZengbanMode() {
  const sel = document.getElementById("selProgPhase");
  if (!sel) return;
  sel.value = sel.value === "增辦" ? "先期" : "增辦";
  renderProgressTableBody();
}

function quickFilterProgressStage(stage) {
  const sel = document.getElementById("selProgStage");
  if (!sel) return;
  sel.value = sel.value === stage ? "ALL" : stage;
  renderProgressTableBody();
}

function quickFilterProgressAlert(alertMode) {
  const sel = document.getElementById("selProgAlert");
  if (!sel) return;
  sel.value = alertMode;
  renderProgressTableBody();
}

function getFilteredProgressRows() {
  const { phase, branch, stage, alert, kw } = getProgressFilters();
  const todayStr = getTodayIsoDateStr();
  const curMonth = getProgressCurrentRocMonth();
  const sourceRows = filterProgressCasesByPhase(getAllPureEngActiveCases(), phase);

  const filtered = sourceRows.filter(c => {
    if (branch !== "ALL" && v2NormBranch(c["分署"]) !== branch) return false;
    const derivedSt = deriveClientProgressStage(c);
    if (stage !== "ALL" && derivedSt !== stage) return false;

    const issues = checkCasePendingIssues(c, todayStr, curMonth);
    if (alert === "PENDING" && issues.length === 0) return false;
    if (alert === "NO_PLAN_DATE" && (derivedSt === "已完工"
      || (String(c["預定決標日"] || "").trim() && String(c["預定完工日"] || "").trim()))) {
      return false;
    }

    if (kw) {
      const hay = `${c.case_uid} ${c["工程編號"]} ${c["案件名稱"]} ${c["pcc_tender_id"] || ""} ${c["縣市"]} ${c["溪別"] || ""}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });

  return sortProgressRows(filtered);
}

function exportProgressExcel() {
  const rows = getFilteredProgressRows();
  if (!rows.length) return alert("目前無可匯出的案件資料");
  const data = rows.map(c => ({
    "核定年度": c["核定年度"],
    "階段": getProgressPhaseLabel(c),
    "性質": (typeof v2NormNature === "function" ? v2NormNature(c["性質"]) : c["性質"]) || "",
    "類別": c["類別"] || "",
    "分署別": v2DisplayBranch(c["分署"]),
    "案件名稱": c["案件名稱"],
    "工程編號": c["工程編號"] || "",
    "PCC 標案案號": c["pcc_tender_id"] || "",
    "核定經費_千元": parseFloat(c["核定經費_千元"]) || 0,
    "執行狀態": deriveClientProgressStage(c),
    "預定決標日": c["預定決標日"] || "",
    "實際決標日": c["實際決標日"] || "",
    "預定開工日": c["預定開工日"] || "",
    "實際開工日": c["實際開工日"] || "",
    "預定完工日": c["預定完工日"] || "",
    "實際完工日": c["實際完工日"] || "",
    "最後更新月份": c["最後更新月份"] || "",
    "最後更新者": c["最後更新者"] || ""
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "工程進度管考");
  XLSX.writeFile(wb, `治水雲庫V2_工程進度管考表_${getTodayIsoDateStr()}.xlsx`);
}

async function submitBranchMonthSignoff() {
  if (v2AuthState.role !== "branch" || !v2AuthState.branch) return;
  const bKey = v2NormBranch(v2AuthState.branch);
  const curMonth = getProgressCurrentRocMonth();
  const myCases = getAllPureEngActiveCases().filter(c => v2NormBranch(c["分署"]) === bKey);
  if (!confirm(`確認 ${v2DisplayBranch(bKey)} 已完成 ${curMonth} 月份共 ${myCases.length} 件純工程案件之期程填報？`)) return;

  try {
    const res = await fetch(GAS_API_URL, {
      method: "POST",
      body: JSON.stringify({
        action: "v2_branch_signoff_month", role: "branch", branch: bKey,
        passcode: v2AuthState.passcode, roc_month: curMonth, total_eng_count: myCases.length
      })
    });
    const json = await res.json();
    if (json.status === "success") { alert(json.message); await loadV2LifecycleData(false); }
    else alert(json.message || "簽認失敗");
  } catch (err) {
    alert("簽認失敗：" + err.message);
  }
}

function copyLineProgressReminder() {
  const curMonth = getProgressCurrentRocMonth();
  const mParts = curMonth.split("-");
  const monthLabel = mParts.length === 2 ? `${mParts[0]} 年 ${parseInt(mParts[1], 10)} 月` : curMonth;
  const deadlineDay = parseInt(v2ProgressSettings.deadline_day, 10) || 5;
  const todayStr = getTodayIsoDateStr();
  const allEng = getAllPureEngActiveCases();
  const signedSet = new Set(
    (v2ProgressSignoffs || []).filter(s => String(s.roc_month).trim() === curMonth).map(s => v2NormBranch(s.branch_key))
  );

  const lines = [];
  V2_BRANCH_KEYS.forEach(bKey => {
    const bCases = allEng.filter(c => v2NormBranch(c["分署"]) === bKey);
    if (!bCases.length) return;
    const isSigned = signedSet.has(bKey);
    const pending = bCases.filter(c => checkCasePendingIssues(c, todayStr, curMonth).length > 0).length;
    if (!isSigned || pending > 0) {
      lines.push(`・${v2DisplayBranch(bKey)}：${!isSigned ? "未簽認" : "已簽認"}${pending > 0 ? `（待補或未更新 ${pending} 件）` : ""}`);
    }
  });

  const sysUrl = window.location.href.split("#")[0];
  const msg = lines.length
    ? `【治水雲庫 V2｜${monthLabel}工程進度管考提醒】\n請各分署於每月 ${deadlineDay} 日前完成純工程案件期程填報，並點擊「確認完成本月填報」：\n${lines.join("\n")}\n系統網址：${sysUrl}`
    : `【治水雲庫 V2｜${monthLabel}工程進度管考通報】\n感謝各分署配合，全數分署皆已完成本月工程期程填報與簽認。`;

  navigator.clipboard.writeText(msg).then(() => {
    alert("已複製 LINE 群組催報摘要，可直接貼上群組發送。\n\n" + msg);
  }).catch(() => {
    prompt("請手動複製以下 LINE 催報摘要：", msg);
  });
}

async function triggerSendProgressEmail(mode) {
  if (!isProgressHeadquartersAdmin()) return;
  const label = mode === "overdue" ? "逾期稽催信（CC 署本部管考）" : "每月例行填報提醒信";
  if (!confirm(`確定立即向各分署窗口寄發「${label}」？`)) return;
  try {
    const res = await fetch(GAS_API_URL, {
      method: "POST",
      body: JSON.stringify({ action: "v2_send_progress_emails", passcode: v2AuthState.passcode, mode })
    });
    const json = await res.json();
    alert(json.message || "發送完成");
  } catch (err) {
    alert("發送失敗：" + err.message);
  }
}
