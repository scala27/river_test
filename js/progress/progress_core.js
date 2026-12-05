/**
 * 治水雲庫 V2 — ② 工程進度管考核心邏輯模組
 * 負責狀態推導、期程檢核、篩選資料、匯出 Excel 與月報簽認通報
 */

let v2BranchContacts = [];
let v2ProgressSignoffs = [];
let v2ProgressSettings = {
  auto_enabled: "1", reminder_day: "1", deadline_day: "5", overdue_day: "6",
  overdue_daily_repeat: "1", send_hour: "9", scope_mode: "initial",
  line_template: "", last_reminder_sent_date: "", last_overdue_sent_date: ""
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

  if (typeof isProgressControlOverdue === "function" && isProgressControlOverdue(c, todayStr)) {
    issues.push("逾管控日");
  }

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
    if (alert === "OVERDUE_CONTROL" && !(typeof isProgressControlOverdue === "function" && isProgressControlOverdue(c, todayStr))) {
      return false;
    }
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
    "管控日": getProgressControlDate(c),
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
    const res = await window.fetchGasWithRetry(GAS_API_URL, {
      method: "POST",
      body: JSON.stringify({
        action: "v2_branch_signoff_month", role: "branch", branch: bKey,
        passcode: v2AuthState.passcode, roc_month: curMonth, total_eng_count: myCases.length
      })
    }, 3);
    const json = await res.json();
    if (json.status === "success") { alert(json.message); window.WraIdbCache?.triggerBackgroundSync?.("lifecycle"); }
    else alert(json.message || "簽認失敗");
  } catch (err) {
    alert("簽認失敗：" + err.message);
  }
}

async function triggerSendProgressEmail(mode) {
  if (!isProgressHeadquartersAdmin()) return;
  const label = mode === "overdue"
    ? "逾期稽催信（寄送予未簽認或尚有缺漏／逾期分署並副知主管科長）"
    : "每月例行填報提醒信";
  if (!confirm(`確定立即寄發「${label}」？`)) return;
  try {
    const res = await window.fetchGasWithRetry(GAS_API_URL, {
      method: "POST",
      body: JSON.stringify({
        action: "v2_send_progress_emails", role: v2AuthState.role,
        passcode: v2AuthState.passcode, mode
      })
    }, 3);
    const json = await res.json();
    alert(json.message || "發送完成");
  } catch (err) {
    alert("發送失敗：" + err.message);
  }
}

/** 署端批次套用最新年度先期純工程案件之發包管控日 */
async function submitBatchControlDate() {
  if (!isProgressHeadquartersAdmin()) return;

  const dateVal = String(document.getElementById("txtBatchControlDate")?.value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
    alert("請先選擇有效的發包管控日（格式：YYYY-MM-DD）");
    return;
  }

  const mode = document.querySelector('input[name="batchControlMode"]:checked')?.value || "blank_only";
  const latestYr = String(getLatestApprovedYear() || "").trim();
  if (!latestYr) {
    alert("無法判斷最新核定年度，請重新整理資料後再試");
    return;
  }

  const modeDesc = mode === "overwrite_all"
    ? `覆蓋全部 ${latestYr} 年度先期純工程案件`
    : `僅填入尚未設定管控日之 ${latestYr} 年度先期純工程案件`;
  if (!confirm(`確定批次套用發包管控日？\n\n・目標範圍：${latestYr} 年度「先期」純工程案件\n・發包管控日：${dateVal}\n・套用模式：${modeDesc}`)) {
    return;
  }

  const btn = document.getElementById("btnSubmitBatchControlDate");
  const origText = btn ? btn.textContent : "執行批次套用";
  if (btn) { btn.disabled = true; btn.textContent = "套用中..."; }

  try {
    const res = await window.fetchGasWithRetry(GAS_API_URL, {
      method: "POST",
      body: JSON.stringify({
        action: "v2_batch_set_control_date",
        role: v2AuthState.role,
        passcode: v2AuthState.passcode,
        year: latestYr,
        stage: "先期",
        mode,
        control_date: dateVal
      })
    }, 3);
    const json = await res.json();
    if (json.status === "success") {
      document.getElementById("modalBatchControlDate")?.classList.add("hidden");
      alert(json.message || "批次套用管控日完成");
      window.WraIdbCache?.triggerBackgroundSync?.("lifecycle");
    } else {
      alert(json.message || "批次套用管控日失敗");
    }
  } catch (err) {
    alert("批次套用管控日失敗：" + err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = origText; }
  }
}
