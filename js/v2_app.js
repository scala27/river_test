let allRecords = [], filteredRecords = [], deduplicatedRecords = [];
let mergedDuplicateRecords = [], zeroBudgetRecords = [];
let detailAuditMode = "all", adminPasscode = "", selectedCountyForChart = "【全臺合計】";
let detailSortAsc = {}, isResizingCol = false, currentMainTab = "approval";

function $(id) { return document.getElementById(id); }

window.addEventListener("DOMContentLoaded", () => {
  if (typeof initMobileLayout === "function") initMobileLayout();
  initCategoryCheckboxes();
  if (typeof initDetailColumnResizer === "function") initDetailColumnResizer();
  if (window.WraMasterV14?.initColumnPopover) window.WraMasterV14.initColumnPopover();
  if (typeof initCharts === "function") initCharts();
  document.addEventListener("click", (e) => {
    const topMenu = $("topMenuContainer");
    if (topMenu && !topMenu.contains(e.target)) closeTopMenu();
    const catWrap = $("categoryDropdownWrapper");
    if (catWrap && !catWrap.contains(e.target)) $("categoryDropdownPanel")?.classList.add("hidden");
  });
  reloadAllV2Data(false);
});

async function reloadAllV2Data(forceNotify) {
  if (forceNotify && window.WraIdbCache?.clearAuthCache) {
    await window.WraIdbCache.clearAuthCache();
  }
  const remoteVersions = (!forceNotify && window.WraIdbCache?.fetchRemoteVersions)
    ? await window.WraIdbCache.fetchRemoteVersions()
    : null;
  await Promise.all([loadAllData(false, remoteVersions), loadV2LifecycleData(false, remoteVersions)]);
  window.WraMasterV14?.invalidateSettlementCache?.();
  if (typeof renderDetailTable === "function") renderDetailTable();
  if (forceNotify) alert(`同步完成（活水 ${v2ActiveCases.length} 筆、歷年 ${allRecords.length} 筆）`);
}

function switchMainTab(tab) {
  currentMainTab = tab;
  const map = {
    approval: ["mainTabApproval", "viewApproval", "navBadgeApproved"],
    progress: ["mainTabProgress", "viewProgress", "navBadgePureEng"],
    budget: ["mainTabBudget", "viewBudget", "navBadgeBudget"],
    ecology: ["mainTabEcology", "viewEcology", "navBadgeEcology"],
    history: ["mainTabHistory", "viewHistory", null]
  };
  Object.keys(map).forEach(k => {
    const [btnId, viewId, badgeId] = map[k];
    const active = k === tab;
    $(viewId)?.classList.toggle("hidden", !active);
    const btn = $(btnId);
    if (btn) {
      btn.classList.toggle("bg-[#1D3557]", active);
      btn.classList.toggle("text-white", active);
      btn.classList.toggle("shadow-xs", active);
      btn.classList.toggle("text-[#1D3557]/75", !active);
      btn.classList.toggle("hover:text-[#1D3557]", !active);
    }
    const badge = badgeId ? $(badgeId) : null;
    if (badge) {
      badge.classList.remove("bg-[#ED6D35]", "text-white", "bg-[#1D3557]/12", "bg-[#1D3557]/10", "text-[#1D3557]");
      badge.classList.add(...(active ? ["bg-[#ED6D35]", "text-white"] : ["bg-[#1D3557]/12", "text-[#1D3557]"]));
    }
  });
  if (tab === "progress" && typeof renderProgressView === "function") renderProgressView();
  if (tab === "budget" && typeof renderBudgetView === "function") renderBudgetView();
  if (tab === "ecology" && typeof renderEcologicalView === "function") renderEcologicalView();
  if (tab !== "history") {
    $("kpiSection")?.classList.add("hidden");
    syncHistoryKpiToggleState(false);
  } else {
    const sec = $("kpiSection");
    syncHistoryKpiToggleState(Boolean(sec && !sec.classList.contains("hidden")));
    setTimeout(() => { if (typeof renderActiveCharts === "function") renderActiveCharts(); }, 30);
  }
}

function switchHistorySubTab(sub) {
  ["Detail", "County", "Trend", "Branch"].forEach(name => {
    $(`view${name}`)?.classList.add("hidden");
    const btn = $(`tabBtn${name}`);
    if (btn) {
      btn.classList.remove("bg-[#004E89]", "text-white", "is-active");
      btn.classList.add("bg-white", "text-[#1D3557]");
    }
  });
  const cap = sub.charAt(0).toUpperCase() + sub.slice(1);
  $(`view${cap}`)?.classList.remove("hidden");
  const activeBtn = $(`tabBtn${cap}`);
  if (activeBtn) {
    activeBtn.classList.remove("bg-white", "text-[#1D3557]");
    activeBtn.classList.add("bg-[#004E89]", "text-white", "is-active");
  }
  setTimeout(() => { if (typeof renderActiveCharts === "function") renderActiveCharts(); }, 30);
}

function toggleTopMenu(e) { if (e?.stopPropagation) e.stopPropagation(); $("topMenuDropdown")?.classList.toggle("hidden"); }
function closeTopMenu() { $("topMenuDropdown")?.classList.add("hidden"); }

function syncHistoryKpiToggleState(isOpen) {
  const lbl = $("menuToggleKpiLabel");
  if (lbl) lbl.textContent = isOpen ? "隱藏統計卡片" : "顯示統計卡片";
  const btn = $("btnHistoryToggleKpi");
  if (btn) {
    btn.classList.toggle("bg-[#004E89]", isOpen);
    btn.classList.toggle("text-white", isOpen);
    btn.classList.toggle("bg-white", !isOpen);
    btn.classList.toggle("text-[#1D3557]", !isOpen);
    btn.setAttribute("aria-pressed", isOpen ? "true" : "false");
  }
}

function toggleKpiSection() {
  if (currentMainTab !== "history") switchMainTab("history");
  const sec = $("kpiSection");
  if (!sec) return;
  syncHistoryKpiToggleState(!sec.classList.toggle("hidden"));
  if (typeof renderActiveCharts === "function") setTimeout(() => renderActiveCharts(), 30);
}

function toggleCategoryDropdown(e) { if (e) e.stopPropagation(); $("categoryDropdownPanel")?.classList.toggle("hidden"); }

function initCategoryCheckboxes() {
  const container = $("categoryCheckboxes");
  if (!container) return;
  container.innerHTML = CATEGORIES_LIST.map(cat =>
    `<label class="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-[#FAF3E0] cursor-pointer text-[#1D3557]"><input type="checkbox" class="cat-chk rounded accent-[#ED6D35]" value="${cat}" checked onchange="onSingleCategoryChange()" /><span>${cat}</span></label>`
  ).join("");
  updateCategoryDropdownLabel();
}

function updateCategoryDropdownLabel() {
  const chks = Array.from(document.querySelectorAll(".cat-chk"));
  const checked = chks.filter(c => c.checked);
  const lbl = $("lblCategorySummary");
  if (!lbl) return;
  if (checked.length === chks.length) lbl.textContent = `全部類別 (${chks.length})`;
  else if (checked.length === 0) lbl.textContent = "未選取 (0)";
  else if (checked.length === 1) lbl.textContent = checked[0].value;
  else lbl.textContent = `已選 ${checked.length} 項`;
}

function toggleAllCategories(checked) {
  document.querySelectorAll(".cat-chk").forEach(el => { el.checked = checked; });
  updateCategoryDropdownLabel();
  applyFilters();
}

function onSingleCategoryChange() {
  const chks = Array.from(document.querySelectorAll(".cat-chk"));
  if ($("chkAll")) $("chkAll").checked = chks.every(c => c.checked);
  updateCategoryDropdownLabel();
  applyFilters();
}

async function loadAllData(forceNotify, prefetchedVersions) {
  const tip = $("syncStatusTooltip"), icon = $("iconSyncCloud");
  if (tip) tip.textContent = "同步中...";
  if (icon) { icon.classList.add("animate-pulse", "text-[#ED6D35]"); icon.classList.remove("text-emerald-300", "text-rose-400"); }
  try {
    const idb = window.WraIdbCache;
    const authMode = idb ? idb.getAuthMode() : "guest";
    const versions = (!forceNotify && prefetchedVersions !== undefined)
      ? prefetchedVersions
      : (!forceNotify && idb ? await idb.fetchRemoteVersions() : null);
    const remoteVer = versions?.projects_master || "";
    const cached = (!forceNotify && idb && remoteVer)
      ? await idb.getCachedSheet(authMode, "projects_master", remoteVer)
      : null;

    if (Array.isArray(cached)) {
      allRecords = cached;
      populateDropdownOptions();
      applyFilters();
      if (icon) { icon.classList.remove("animate-pulse", "text-[#ED6D35]"); icon.classList.add("text-emerald-300"); }
      if (tip) tip.textContent = `已同步 (${allRecords.length} 筆｜快取)`;
      return;
    }

    const fetcher = typeof fetchGasWithRetry === "function" ? fetchGasWithRetry : fetch;
    const res = await fetcher(GAS_API_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (json.status !== "success") throw new Error(json.message || "API 回傳異常");
    allRecords = (json.data || []).map(r => ({
      ...r,
      "年度": normalizeText(r["年度"]),
      "類別": normalizeCategoryName(r["類別"]),
      "附表": normalizeText(r["附表"]),
      "分署": normalizeText(r["分署"]).replace("水規所", "水規分署"),
      "縣市": normalizeText(r["縣市"]).replace(/台/g, "臺"),
      "鄉鎮": normalizeText(r["鄉鎮"]).replace(/台/g, "臺"),
      "水系": normalizeText(r["水系"]),
      "溪別": normalizeText(r["溪別"]),
      "案件名稱": normalizeText(r["案件名稱"]),
      "工程編號": normalizeText(r["工程編號"]),
      "座標點位": normalizeText(r["座標點位"]),
      "備註資訊": normalizeText(r["備註資訊"]),
      "地方關切": normalizeText(r["地方關切"]),
      "核定經費_千元": parseFloat(r["核定經費_千元"]) || 0,
      "可支用經費_千元": parseFloat(r["可支用經費_千元"]) || 0
    }));
    const saveVer = remoteVer || json.version || "";
    if (idb && saveVer) idb.setCachedSheet(authMode, "projects_master", saveVer, allRecords);
    populateDropdownOptions();
    applyFilters();
    if (icon) { icon.classList.remove("animate-pulse", "text-[#ED6D35]"); icon.classList.add("text-emerald-300"); }
    if (tip) tip.textContent = `已同步 (${allRecords.length} 筆)`;
    if (forceNotify) alert(`同步完成，共 ${allRecords.length} 筆。`);
  } catch (err) {
    if (icon) { icon.classList.remove("animate-pulse", "text-[#ED6D35]"); icon.classList.add("text-rose-400"); }
    if (tip) tip.textContent = `連線失敗：${err.message}`;
  }
}

function populateDropdownOptions() {
  const years = Array.from(new Set(allRecords.map(r => String(r["年度"]).trim()).filter(Boolean))).sort((a, b) => Number(b) - Number(a));
  const yearList = years.length ? years : ["115", "114", "113", "112", "111", "110"];
  const selStart = $("selYearStart"), selEnd = $("selYearEnd");
  if (!selStart || !selEnd) return;
  const opts = yearList.map(y => `<option value="${y}">${y}</option>`).join("");
  selStart.innerHTML = opts;
  selEnd.innerHTML = opts;
  selStart.value = yearList[0];
  selEnd.value = yearList[0];
  if ($("filterNature")) $("filterNature").value = "ALL";
  onDimensionChange();
}

function onYearChange() {
  if (parseInt($("selYearStart").value, 10) > parseInt($("selYearEnd").value, 10)) $("selYearEnd").value = $("selYearStart").value;
  applyFilters();
}

function onDimensionChange() {
  const dim = $("selDimension")?.value || "branch";
  const branches = Array.from(new Set(allRecords.map(r => r["分署"]).filter(Boolean)))
    .sort((a, b) => (CHINESE_NUM_ORDER[a] || 99) - (CHINESE_NUM_ORDER[b] || 99));
  const isBranch = dim === "branch";
  if ($("lblTarget")) $("lblTarget").textContent = isBranch ? "分署" : "縣市";
  if ($("lblSubFilter")) $("lblSubFilter").textContent = isBranch ? "縣市" : "分署";
  $("selTarget").innerHTML = (isBranch ? ["全部分署", ...branches] : ["全部縣市", ...STD_22_COUNTIES]).map(v => `<option value="${v}">${v}</option>`).join("");
  $("selSubFilter").innerHTML = (isBranch ? ["全部縣市", ...STD_22_COUNTIES] : ["全部分署", ...branches]).map(v => `<option value="${v}">${v}</option>`).join("");
  applyFilters();
}

function getYearRangeLabel() {
  const s = $("selYearStart")?.value || "", e = $("selYearEnd")?.value || "";
  return s === e ? `(${s}年度)` : `(${s}-${e}年度)`;
}

function getAllYearsInRange() {
  const s = parseInt($("selYearStart")?.value || "110", 10), e = parseInt($("selYearEnd")?.value || "115", 10);
  const list = [];
  for (let y = s; y <= e; y++) list.push(String(y));
  return list;
}

function setDetailAuditMode(mode) { detailAuditMode = mode; if (typeof renderDetailTable === "function") renderDetailTable(); }

function applyFilters() {
  detailAuditMode = "all";
  const sY = parseInt($("selYearStart")?.value || "0", 10);
  const eY = parseInt($("selYearEnd")?.value || "999", 10);
  const dim = $("selDimension")?.value || "branch";
  const target = $("selTarget")?.value || (dim === "branch" ? "全部分署" : "全部縣市");
  const sub = $("selSubFilter")?.value || (dim === "branch" ? "全部縣市" : "全部分署");
  const natureFilter = $("filterNature")?.value || "ALL";
  const kw = normalizeText($("txtKeyword")?.value || "").toLowerCase();
  const onlyConcern = Boolean($("chkOnlyConcern")?.checked);
  const selectedCats = Array.from(document.querySelectorAll(".cat-chk:checked")).map(c => c.value);
  const isAllBranch = v => !v || v === "全部分署" || v === "【全部分署】";
  const isAllCounty = v => !v || v === "全部縣市" || v === "【全部縣市】";

  filteredRecords = allRecords.filter(r => {
    const yr = parseInt(r["年度"], 10);
    if (yr < sY || yr > eY || !selectedCats.includes(r["類別"])) return false;
    if (natureFilter !== "ALL") {
      const rawNature = normalizeText(r["附表"] || r["性質"] || "");
      const natureText = typeof formatAppendixToNature === "function" ? formatAppendixToNature(r["附表"] || r["性質"] || "") : rawNature;
      if (natureText !== natureFilter) return false;
    }
    if (onlyConcern && !r["地方關切"]) return false;
    if (dim === "branch") {
      if (!isAllBranch(target) && r["分署"] !== target) return false;
      if (!isAllCounty(sub) && !r["縣市"].includes(sub)) return false;
    } else {
      if (!isAllCounty(target) && !r["縣市"].includes(target)) return false;
      if (!isAllBranch(sub) && r["分署"] !== sub) return false;
    }
    if (kw && !`${r["案件名稱"]} ${r["水系"]} ${r["溪別"] || ""} ${r["工程編號"]} ${r["備註資訊"]} ${r["地方關切"]}`.toLowerCase().includes(kw)) return false;
    return true;
  });

  zeroBudgetRecords = filteredRecords.filter(r => r["核定經費_千元"] <= 0);
  mergedDuplicateRecords = [];
  deduplicatedRecords = filteredRecords;

  updateKpiCards();
  if (typeof renderDetailTable === "function") renderDetailTable();
  if (typeof renderCountyTable === "function") renderCountyTable();
  if (typeof renderBranchTable === "function") renderBranchTable();
  if (typeof renderActiveCharts === "function") renderActiveCharts();
}

function updateKpiCards() {
  const sumAmt = arr => arr.reduce((acc, r) => acc + r["核定經費_千元"], 0) / 100000;
  $("kpiTotalCnt").textContent = `案件數: ${deduplicatedRecords.length.toLocaleString()} 筆`;
  $("kpiTotalAmt").textContent = `核定經費: ${sumAmt(deduplicatedRecords).toFixed(2)} 億元`;
  const eng = deduplicatedRecords.filter(r => getMajorCategory(r["類別"]) === "工程類");
  const engG = eng.filter(r => r["類別"] === "工程" || r["類別"] === "維修改善工程");
  const engD = eng.filter(r => r["類別"] === "委託設計/監造");
  $("kpiEngCnt").textContent = `案件數: ${eng.length.toLocaleString()} 筆`;
  $("kpiEngAmt").textContent = `核定經費: ${sumAmt(eng).toFixed(2)} 億元`;
  $("kpiEngSub").innerHTML = `├─ 一般工程: ${engG.length} 筆 / ${sumAmt(engG).toFixed(2)} 億元<br>└─ 委託設計/監造: ${engD.length} 筆 / ${sumAmt(engD).toFixed(2)} 億元`;
  const land = deduplicatedRecords.filter(r => getMajorCategory(r["類別"]) === "用地類");
  $("kpiLandCnt").textContent = `案件數: ${land.length.toLocaleString()} 筆`;
  $("kpiLandAmt").textContent = `核定經費: ${sumAmt(land).toFixed(2)} 億元`;
  const sub = deduplicatedRecords.filter(r => getMajorCategory(r["類別"]) === "補助類");
  $("kpiSubCnt").textContent = `案件數: ${sub.length.toLocaleString()} 筆`;
  $("kpiSubAmt").textContent = `核定經費: ${sumAmt(sub).toFixed(2)} 億元`;
  $("kpiCountyCnt").textContent = `案件數: ${deduplicatedRecords.length.toLocaleString()} 筆`;
  $("kpiCountyAmt").textContent = `核定經費: ${sumAmt(deduplicatedRecords).toFixed(2)} 億元`;
}
