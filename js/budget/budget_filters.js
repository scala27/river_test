/**
 * 治水雲庫 V2 — 案件經費登載草稿、勾稽與年度口徑篩選模組
 * 預設顯示口徑為「110 年度以後（含 110～116 年度）」，並提供歷史舊案與全部年度切換
 */

function getPostedAmountForYear(comp, fundYear) {
  const y = parseInt(fundYear, 10);
  const rec = comp.yearMap ? comp.yearMap[y] : null;
  if (!rec) {
    return { work_fee: 0, other_fee: 0, air_fee: 0, mgmt_fee: 0, land_fee: 0, total_fee: 0 };
  }
  return {
    work_fee: Number(rec.work_fee) || 0,
    other_fee: Number(rec.other_fee) || 0,
    air_fee: Number(rec.air_fee) || 0,
    mgmt_fee: Number(rec.mgmt_fee) || 0,
    land_fee: Number(rec.land_fee) || 0,
    total_fee: Number(rec.total_fee) || 0
  };
}

function resetV2BudgetDraftForCase(uid) {
  const caseObj = (v2ActiveCases || []).find(c => c.case_uid === uid);
  const today = getTodayIsoDate();
  if (!caseObj) {
    v2BudgetDraft.caseUid = "";
    return;
  }

  const comp = computeV2CaseLatestBudget(caseObj);
  const postedYears = Object.keys(comp.yearMap || {}).map(Number).sort((a, b) => a - b);
  const baseYear = postedYears.length
    ? postedYears[postedYears.length - 1]
    : (parseInt(caseObj["核定年度"], 10) || (new Date().getFullYear() - 1911));

  let suggestedStage = "原始登帳";
  if (postedYears.length > 0) {
    const nonSettleOrders = comp.allValidEntries
      .filter(e => e.entry_type !== "空污費退回" && e.entry_type !== "決算")
      .map(e => Number(e.stage_order) || 0);
    const maxStageOrder = nonSettleOrders.length ? Math.max(...nonSettleOrders) : 0;
    if (maxStageOrder === 0) suggestedStage = "第1次變更";
    else if (maxStageOrder < 6) suggestedStage = `第${maxStageOrder + 1}次變更`;
    else suggestedStage = "結算";
  }

  const baseAmt = getPostedAmountForYear(comp, baseYear);

  v2BudgetDraft = {
    caseUid: uid,
    plannedEditId: "",
    plannedDate: today,
    plannedDocNo: "",
    plannedTargetYear: baseYear,
    plannedStage: "第1次變更",
    plannedStatus: "待確認",
    plannedAfter: { work: "", other: "", air: "", mgmt: "", land: "" },
    plannedInc: { work: "", other: "", air: "", mgmt: "", land: "" },
    plannedRemark: "",
    revStage: suggestedStage,
    revDocDate: today,
    revDocNo: "",
    revAffectsLatest: true,
    revRemark: "",
    revLinkedNoticeIds: getActiveStageLinkedNoticeIds(uid, suggestedStage),
    revRows: buildInitialRevisionRows(caseObj, comp),
    refundYear: baseYear,
    refundDate: today,
    refundDocNo: "",
    refundAmount: "",
    refundRemark: "",
    completionDate: String(caseObj["實際完工日"] || "").trim(),
    settleYear: baseYear,
    settleDate: today,
    settleDocNo: "",
    settleWork: String(baseAmt.work_fee),
    settleOther: String(baseAmt.other_fee),
    settleAir: String(baseAmt.air_fee),
    settleMgmt: String(baseAmt.mgmt_fee),
    settleLand: String(baseAmt.land_fee),
    settleRemark: ""
  };
}

function buildInitialRevisionRows(caseObj, comp) {
  const postedYears = Object.keys(comp.yearMap || {}).map(Number).sort((a, b) => a - b);
  if (postedYears.length > 0) {
    return postedYears.map(y => {
      const r = comp.yearMap[y];
      return {
        fund_year: y,
        year_project_code: r.year_project_code || caseObj["工程編號"] || "",
        work_fee: String(Math.round(r.work_fee || 0)),
        other_fee: String(Math.round(r.other_fee || 0)),
        air_fee: String(Math.round(r.air_fee || 0)),
        mgmt_fee: String(Math.round(r.mgmt_fee || 0)),
        land_fee: String(Math.round(r.land_fee || 0)),
        remark: ""
      };
    });
  }
  const baseYear = parseInt(caseObj["核定年度"], 10) || (new Date().getFullYear() - 1911);
  return [{
    fund_year: baseYear,
    year_project_code: caseObj["工程編號"] || "",
    work_fee: "0",
    other_fee: "0",
    air_fee: "0",
    mgmt_fee: "0",
    land_fee: "0",
    remark: ""
  }];
}

function getActiveStageVersionGroupIds(uid, stageLabel) {
  return new Set(
    v2BudgetEntries
      .filter(e => e.case_uid === uid && e.entry_type === stageLabel && String(e.status || "有效") !== "作廢")
      .map(e => String(e.version_group_id || "").trim())
      .filter(Boolean)
  );
}

function getActiveStageLinkedNoticeIds(uid, stageLabel) {
  const activeVerIds = getActiveStageVersionGroupIds(uid, stageLabel);
  if (!activeVerIds.size) return [];
  return v2BudgetPlanned
    .filter(p => p.case_uid === uid && activeVerIds.has(String(p.linked_version_group_id || "").trim()))
    .map(p => p.notice_id);
}

function getLinkablePlannedNotices(uid, stageLabel) {
  const activeVerIds = getActiveStageVersionGroupIds(uid, stageLabel);
  return v2BudgetPlanned.filter(p => {
    if (p.case_uid !== uid) return false;
    const st = String(p.status || "待確認").trim();
    if (st === "取消" || st === "改由其他文號確認") return false;
    const lv = String(p.linked_version_group_id || "").trim();
    return (st === "待確認" && !lv) || (lv && activeVerIds.has(lv));
  });
}

function isRevisionDeltaAllowed(actualDelta, plannedDelta) {
  if (Math.abs(plannedDelta) < 0.0001) return true;
  if (plannedDelta >= 0) return actualDelta <= plannedDelta + 0.0001;
  return actualDelta >= plannedDelta - 0.0001;
}

function calcV2HandlingStatus(caseObj, computedBudget) {
  const execStatus = String(caseObj["執行狀態"] || "").trim();
  if (execStatus.includes("解約")) return "解約";
  if (execStatus.includes("暫緩")) return "暫緩辦理";
  const hasAward = Boolean(String(caseObj["實際決標日"] || "").trim());
  const hasBasis = (parseFloat(caseObj["核定經費_千元"]) || 0) > 0 || Boolean(String(caseObj["工程編號"] || "").trim());
  if (hasBasis && !hasAward && !computedBudget.hasPostedFees) {
    return "尚未決標";
  }
  return "一般案件";
}

function matchBudgetYearScope(caseObj, yearScope) {
  const scope = String(yearScope || V2_BUDGET_SCOPE_RECENT).trim();
  if (scope === "ALL") return true;
  const rawYr = String(caseObj?.["核定年度"] || "").trim();
  const yrNum = parseInt(rawYr, 10) || 0;
  if (scope === V2_BUDGET_SCOPE_RECENT) return yrNum >= V2_BUDGET_RECENT_MIN_YEAR;
  if (scope === V2_BUDGET_SCOPE_LEGACY) return yrNum > 0 && yrNum < V2_BUDGET_RECENT_MIN_YEAR;
  return rawYr === scope;
}

function syncBudgetNavBadge() {
  const recentCnt = (v2ActiveCases || []).filter(c =>
    c.lifecycle_stage !== "撤案" &&
    c.lifecycle_stage !== "已結案入庫" &&
    matchBudgetYearScope(c, V2_BUDGET_SCOPE_RECENT)
  ).length;
  const navBudget = document.getElementById("navBadgeBudget");
  const bCnt = document.getElementById("lblStage2BudgetCount");
  if (navBudget) navBudget.textContent = recentCnt;
  if (bCnt) bCnt.textContent = recentCnt;
}

function getV2CaseEntryStatusMeta(caseObj, comp) {
  if (isV2NonControlledCase(caseObj)) {
    return { key: "NON_CONTROLLED", label: "非控管", cls: "is-nonctrl" };
  }
  if (comp && comp.isSettled) {
    return { key: "SETTLED", label: "已決算", cls: "is-settled" };
  }
  if (comp && Array.isArray(comp.allValidEntries) && comp.allValidEntries.length > 0) {
    return { key: "POSTED", label: "已登帳", cls: "is-posted" };
  }
  return { key: "PLACEHOLDER", label: "核定暫代", cls: "is-placeholder" };
}

function getBudgetFilters() {
  return {
    year: document.getElementById("selBudYear")?.value || V2_BUDGET_SCOPE_RECENT,
    branch: document.getElementById("selBudBranch")?.value || "ALL",
    nature: document.getElementById("selBudControlNature")?.value || "CONTROLLED",
    status: document.getElementById("selBudHandlingStatus")?.value || "ALL",
    entryStatus: document.getElementById("selBudEntryStatus")?.value || "ALL",
    kw: normalizeText(document.getElementById("txtBudKeyword")?.value || "").trim()
  };
}

function getBudgetScopedSummaryCounts(yearScope) {
  const activeList = (v2ActiveCases || []).filter(c => c.lifecycle_stage !== "撤案");
  const scopedList = activeList.filter(c => matchBudgetYearScope(c, yearScope));
  const scopedUidSet = new Set(scopedList.map(c => c.case_uid));
  const controlledCount = scopedList.filter(c => !isV2NonControlledCase(c)).length;
  const pendingPlannedCount = (v2BudgetPlanned || []).filter(
    p => p.status === "待確認" && scopedUidSet.has(p.case_uid)
  ).length;
  return { controlledCount, pendingPlannedCount };
}

function updateBudgetWarSummaryBadges() {
  const { year } = getBudgetFilters();
  const { controlledCount, pendingPlannedCount } = getBudgetScopedSummaryCounts(year);
  const ctrlEl = document.getElementById("lblBudControlledCount");
  const pendEl = document.getElementById("lblBudPendingPlannedCount");
  if (ctrlEl) ctrlEl.textContent = `控管案件 ${controlledCount.toLocaleString()} 筆`;
  if (pendEl) pendEl.textContent = `待確認通知 ${pendingPlannedCount.toLocaleString()} 筆`;
}

function getFilteredBudgetCases() {
  const { year, branch, nature, status, entryStatus, kw } = getBudgetFilters();
  const kwUpper = kw.toUpperCase();
  const isFullCode = V2_FULL_CODE_REGEX.test(kwUpper);

  const activeList = (v2ActiveCases || []).filter(c => c.lifecycle_stage !== "撤案");
  const pendingUidSet = entryStatus === "HAS_NOTICE"
    ? new Set((v2BudgetPlanned || []).filter(p => p.status === "待確認").map(p => p.case_uid))
    : null;
  const needComp = status !== "ALL" || (entryStatus !== "ALL" && entryStatus !== "HAS_NOTICE");

  return activeList.filter(c => {
    if (!matchBudgetYearScope(c, year)) return false;
    if (branch !== "ALL" && v2NormBranch(c["分署"]) !== branch) return false;

    const isNonCtrl = isV2NonControlledCase(c);
    if (nature === "CONTROLLED" && isNonCtrl) return false;
    if (nature === "NON_CONTROLLED" && !isNonCtrl) return false;

    if (entryStatus === "HAS_NOTICE" && !pendingUidSet.has(c.case_uid)) return false;

    if (needComp) {
      const comp = computeV2CaseLatestBudget(c);
      if (status !== "ALL" && calcV2HandlingStatus(c, comp) !== status) return false;
      if (entryStatus !== "ALL" && entryStatus !== "HAS_NOTICE") {
        const meta = getV2CaseEntryStatusMeta(c, comp);
        if (meta.key !== entryStatus) return false;
      }
    }

    if (kw) {
      const caseCodes = [String(c["工程編號"] || "").trim().toUpperCase()];
      v2BudgetEntries.forEach(e => {
        if (e.case_uid === c.case_uid && e.year_project_code) {
          caseCodes.push(String(e.year_project_code).trim().toUpperCase());
        }
      });

      if (isFullCode) {
        if (!caseCodes.includes(kwUpper)) return false;
      } else {
        const kwLower = kw.toLowerCase();
        const hay = `${c.case_uid} ${c["案件名稱"]} ${caseCodes.join(" ")} ${c["縣市"]} ${c["溪別"] || ""} ${c["水系"]}`.toLowerCase();
        if (!hay.includes(kwLower)) return false;
      }
    }
    return true;
  });
}
