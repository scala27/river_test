/**
 * 治水雲庫 V2 — 案件經費登載主外殼（單列戰情工具列、篩選列與主表容器）
 */

let v2BudgetExportEventsBound = false;

function selectV2BudgetCase(uid) {
  if (!uid) return;
  if (typeof openV2BudgetDrawer === "function") {
    openV2BudgetDrawer(uid);
    return;
  }
  if (v2BudgetSelectedUid !== uid) {
    v2BudgetSelectedUid = uid;
    resetV2BudgetDraftForCase(uid);
  }
  renderBudgetCaseSelector();
  renderBudgetWorkbenchArea();
}

function renderBudgetCaseSelector() {
  if (typeof renderBudgetMainTable === "function") {
    renderBudgetMainTable();
  }
}

function onBudgetFilterChange() {
  if (typeof v2BudgetPage !== "undefined") {
    v2BudgetPage = 1;
  }
  updateBudgetWarSummaryBadges();
  if (typeof renderBudgetMainTable === "function") {
    renderBudgetMainTable();
  }
  if (typeof v2BudgetDrawerOpen !== "undefined" && v2BudgetDrawerOpen && typeof updateV2BudgetDrawerHeader === "function") {
    updateV2BudgetDrawerHeader();
  }
}

function toggleBudgetAwardedUnreportedFilter() {
  if (v2BudgetSubMode !== "workbench") {
    v2BudgetSubMode = "workbench";
    renderBudgetView();
  }
  const selEntry = document.getElementById("selBudEntryStatus");
  if (!selEntry) return;
  selEntry.value = selEntry.value === "AWARDED_UNREPORTED" ? "ACTIVE_UNSETTLED" : "AWARDED_UNREPORTED";
  onBudgetFilterChange();
}

function closeBudgetExportMenu() {
  const menu = document.getElementById("budgetExportMenu");
  const btn = document.getElementById("btnBudgetExportToggle");
  if (menu) menu.classList.add("hidden");
  if (btn) btn.setAttribute("aria-expanded", "false");
}

function toggleBudgetExportMenu(e) {
  if (e && typeof e.stopPropagation === "function") e.stopPropagation();
  const menu = document.getElementById("budgetExportMenu");
  const btn = document.getElementById("btnBudgetExportToggle");
  if (!menu) return;
  const isNowHidden = menu.classList.toggle("hidden");
  if (btn) btn.setAttribute("aria-expanded", isNowHidden ? "false" : "true");
}

function bindBudgetExportMenuEvents() {
  if (v2BudgetExportEventsBound) return;
  v2BudgetExportEventsBound = true;

  document.addEventListener("click", (e) => {
    const wrap = document.querySelector("#viewBudget .bud-export-wrap");
    if (wrap && !wrap.contains(e.target)) {
      closeBudgetExportMenu();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeBudgetExportMenu();
    }
  });
}

function renderBudgetView() {
  const container = document.getElementById("viewBudget");
  if (!container) return;

  if (typeof syncBudgetNavBadge === "function") syncBudgetNavBadge();

  const prev = getBudgetFilters();
  const activeList = (v2ActiveCases || []).filter(c => c.lifecycle_stage !== "撤案");
  const years = Array.from(new Set(activeList.map(c => String(c["核定年度"] || "").trim()).filter(Boolean)))
    .sort((a, b) => (parseInt(b, 10) || 0) - (parseInt(a, 10) || 0));

  const validYearScopes = [V2_BUDGET_SCOPE_RECENT, V2_BUDGET_SCOPE_LEGACY, "ALL", ...years];
  const effectiveYear = validYearScopes.includes(prev.year) ? prev.year : V2_BUDGET_SCOPE_RECENT;
  const validEntryScopes = ["ACTIVE_UNSETTLED", "AWARDED_UNREPORTED", "PLACEHOLDER", "POSTED", "SETTLED", "HAS_NOTICE", "ALL"];
  const effectiveEntryStatus = validEntryScopes.includes(prev.entryStatus) ? prev.entryStatus : "ACTIVE_UNSETTLED";
  const { controlledCount, pendingPlannedCount, awardedUnreportedCount } = getBudgetScopedSummaryCounts({
    ...prev,
    year: effectiveYear,
    entryStatus: effectiveEntryStatus
  });

  if (v2BudgetSubMode === "crossyear" && typeof v2BudgetDrawerOpen !== "undefined" && v2BudgetDrawerOpen && typeof closeV2BudgetDrawer === "function") {
    closeV2BudgetDrawer();
  }

  const exportMenuHtml = v2BudgetSubMode === "workbench" ? `
    <div class="bud-export-wrap relative">
      <button type="button" id="btnBudgetExportToggle" onclick="toggleBudgetExportMenu(event)" aria-expanded="false" class="bud-export-btn">
        匯出帳本 ▾
      </button>
      <div id="budgetExportMenu" class="bud-export-menu hidden" onclick="event.stopPropagation()">
        <div class="px-2.5 py-2 border-b border-[#E6E0D4] space-y-1">
          <label for="selBudLedgerScope" class="block text-[11px] font-bold text-[#5B4B6B]">帳本匯出範圍</label>
          <select id="selBudLedgerScope" onchange="setV2LedgerExportScope(this.value)" class="w-full border border-[#E6E0D4] rounded px-2 py-1 bg-white text-[#2E1A47] text-xs">
            <option value="filtered" ${v2LedgerExportScope === "filtered" ? "selected" : ""}>目前篩選控管案</option>
            <option value="current" ${v2LedgerExportScope === "current" ? "selected" : ""}>僅目前選取案件</option>
          </select>
        </div>
        <div class="py-1">
          <button type="button" onclick="closeBudgetExportMenu(); openV2LedgerPrintView();" class="bud-export-item">
            A4 列印 / PDF
          </button>
          <button type="button" onclick="closeBudgetExportMenu(); exportV2LedgerExcel();" class="bud-export-item">
            下載帳本 Excel
          </button>
        </div>
      </div>
    </div>
  ` : "";

  container.innerHTML = `
    <!-- 頂部單列戰情工具列 -->
    <div class="bud-topbar">
      <div class="bud-topbar-left">
        <div class="bud-mode-group">
          <button type="button" onclick="setV2BudgetSubMode('workbench')" class="bud-mode-btn${v2BudgetSubMode === "workbench" ? " is-active" : ""}">單案經費工作台</button>
          <button type="button" onclick="setV2BudgetSubMode('crossyear')" class="bud-mode-btn${v2BudgetSubMode === "crossyear" ? " is-active" : ""}">跨年度案件表</button>
        </div>
        <span id="lblBudControlledCount" class="bud-stat-pill">
          控管案件 ${controlledCount.toLocaleString()} 筆
        </span>
        <span id="lblBudPendingPlannedCount" class="bud-stat-pill is-alert">
          待確認通知 ${pendingPlannedCount.toLocaleString()} 筆
        </span>
        <button type="button" id="btnBudAwardedUnreported" onclick="toggleBudgetAwardedUnreportedFilter()" aria-pressed="${effectiveEntryStatus === "AWARDED_UNREPORTED" ? "true" : "false"}" class="bud-stat-pill is-warn-btn${effectiveEntryStatus === "AWARDED_UNREPORTED" ? " is-active" : ""}">
          已決標未報帳 ${awardedUnreportedCount.toLocaleString()} 筆
        </button>
      </div>

      <div class="bud-topbar-right">
        <div class="bud-unit-group" role="group" aria-label="金額顯示單位">
          <button type="button" onclick="setV2BudgetDisplayUnit('yuan')" class="bud-unit-btn${v2BudgetDisplayUnit === "yuan" ? " is-active" : ""}">元</button>
          <button type="button" onclick="setV2BudgetDisplayUnit('thousand')" class="bud-unit-btn${v2BudgetDisplayUnit === "thousand" ? " is-active" : ""}">千元</button>
        </div>
        ${exportMenuHtml}
      </div>
    </div>

    ${v2BudgetSubMode === "crossyear" ? renderCrossYearBatchView() : `
      <!-- 案件篩選列 -->
      <div class="bud-filterbar">
        <select id="selBudYear" onchange="onBudgetFilterChange()" class="border border-[#E6E0D4] rounded px-2 py-1 bg-white text-[#2E1A47] font-medium text-xs">
          <option value="${V2_BUDGET_SCOPE_RECENT}">110 年度以後（預設）</option>
          <option value="${V2_BUDGET_SCOPE_LEGACY}">110 年以前歷史舊案</option>
          <option value="ALL">全部年度</option>
          ${years.map(y => `<option value="${y}">${y} 年度</option>`).join("")}
        </select>
        <select id="selBudBranch" onchange="onBudgetFilterChange()" class="border border-[#E6E0D4] rounded px-2 py-1 bg-white text-[#2E1A47] text-xs">
          <option value="ALL">全部分署</option>
          ${V2_BRANCH_KEYS.map(b => `<option value="${b}">${v2DisplayBranch(b)}</option>`).join("")}
        </select>
        <select id="selBudControlNature" onchange="onBudgetFilterChange()" class="border border-[#E6E0D4] rounded px-2 py-1 bg-white text-[#2E1A47] font-medium text-xs">
          <option value="CONTROLLED">控管案件（預設）</option>
          <option value="NON_CONTROLLED">非控管案件</option>
          <option value="ALL">全部控管別</option>
        </select>
        <select id="selBudHandlingStatus" onchange="onBudgetFilterChange()" class="border border-[#E6E0D4] rounded px-2 py-1 bg-white text-[#2E1A47] text-xs">
          <option value="ALL">全部辦理情形</option>
          <option value="一般案件">一般案件</option>
          <option value="尚未決標">尚未決標</option>
          <option value="暫緩辦理">暫緩辦理</option>
          <option value="解約">解約</option>
        </select>
        <select id="selBudEntryStatus" onchange="onBudgetFilterChange()" class="border border-[#E6E0D4] rounded px-2 py-1 bg-white text-[#2E1A47] font-medium text-xs">
          <option value="ACTIVE_UNSETTLED">執行中未決算（預設）</option>
          <option value="AWARDED_UNREPORTED">已決標未報帳</option>
          <option value="PLACEHOLDER">待登帳(未發包)</option>
          <option value="POSTED">已登帳(未決算)</option>
          <option value="SETTLED">已決算</option>
          <option value="HAS_NOTICE">有待確認通知</option>
          <option value="ALL">全部登帳狀態</option>
        </select>
        <input id="txtBudKeyword" type="text" oninput="onBudgetFilterChange()" placeholder="案名 / 完整工程編號（精準比對）/ 縣市" class="border border-[#E6E0D4] rounded px-2.5 py-1 bg-white text-[#2E1A47] text-xs flex-1 min-w-[200px]" />
      </div>

      <!-- 全寬 11 欄主表容器 -->
      <div id="budgetTableContainer"></div>
    `}
  `;

  bindBudgetExportMenuEvents();

  if (v2BudgetSubMode === "workbench") {
    const selYear = document.getElementById("selBudYear");
    const selBranch = document.getElementById("selBudBranch");
    const selNature = document.getElementById("selBudControlNature");
    const selStatus = document.getElementById("selBudHandlingStatus");
    const selEntry = document.getElementById("selBudEntryStatus");
    const txtKw = document.getElementById("txtBudKeyword");

    if (selYear) selYear.value = effectiveYear;
    if (selBranch) selBranch.value = prev.branch;
    if (selNature) selNature.value = prev.nature;
    if (selStatus) selStatus.value = prev.status;
    if (selEntry) selEntry.value = effectiveEntryStatus;
    if (txtKw) txtKw.value = prev.kw;

    if (typeof renderBudgetMainTable === "function") {
      renderBudgetMainTable();
    }
    if (typeof refreshV2BudgetDrawerIfOpen === "function") {
      refreshV2BudgetDrawerIfOpen();
    }
  }
}
