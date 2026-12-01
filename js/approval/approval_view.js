/**
 * 治水雲庫 V2 — ① 年度核定篩選器、摘要卡片與主視圖渲染模組
 */
function getApprovalFilters() {
  const latestYr = getLatestApprovedYear();
  return {
    year: latestYr,
    includeCancelled: Boolean(document.getElementById("chkAppIncludeCancelled")?.checked),
    nature: document.getElementById("selAppNature")?.value || "ALL",
    category: document.getElementById("selAppCategory")?.value || "ALL",
    phase: document.getElementById("selAppPhase")?.value || "ALL",
    branch: document.getElementById("selAppBranch")?.value || "ALL",
    execStatus: document.getElementById("selAppExecStatus")?.value || "ALL",
    pureEngOnly: Boolean(v2AppPureEngOnly),
    kw: normalizeText(document.getElementById("txtAppKeyword")?.value || "").toLowerCase()
  };
}

function toggleApprovalCategoryFilter(cat) {
  const sel = document.getElementById("selAppCategory");
  if (!sel) return;
  if (sel.value === cat) {
    sel.value = "ALL";
  } else {
    sel.value = cat;
    v2AppPureEngOnly = false;
  }
  renderApprovalTableBody();
}

function onApprovalCategorySelectChange() {
  const sel = document.getElementById("selAppCategory");
  if (sel && sel.value !== "ALL") {
    v2AppPureEngOnly = false;
  }
  renderApprovalTableBody();
}

function toggleApprovalPureEngFilter() {
  v2AppPureEngOnly = !v2AppPureEngOnly;
  if (v2AppPureEngOnly) {
    const sel = document.getElementById("selAppCategory");
    if (sel) sel.value = "ALL";
  }
  renderApprovalTableBody();
}

function toggleApprovalKpiCards(checked) {
  v2AppShowKpiCards = Boolean(checked);
  const kpiWrap = document.getElementById("approvalKpiWrap");
  if (kpiWrap) kpiWrap.classList.toggle("hidden", !v2AppShowKpiCards);
}

function openApprovalColumnConfig() {
  if (window.V2ApprovalColumns && typeof window.V2ApprovalColumns.openPanel === "function") {
    window.V2ApprovalColumns.openPanel(() => renderApprovalTableBody());
  }
}

function updateApprovalSummaryCards(selectedYear) {
  const targetYr = (selectedYear && selectedYear !== "ALL") ? String(selectedYear) : getLatestApprovedYear();
  const baseList = (v2ActiveCases || []).filter(c =>
    c.lifecycle_stage !== "撤案" &&
    c.lifecycle_stage !== "已結案入庫" &&
    String(c["核定年度"] || "").trim() === targetYr
  );
  const pureStats = typeof getYearPureEngStats === "function"
    ? getYearPureEngStats(targetYr)
    : (() => {
        const list = baseList.filter(v2IsPureEngineering);
        const active = list.filter(c => String(c.lifecycle_stage || "").trim() !== "已結案").length;
        const closed = list.filter(c => String(c.lifecycle_stage || "").trim() === "已結案").length;
        const zengban = list.filter(c => {
          const p = String(c?.["核定梯次"] || "先期").trim() || "先期";
          return p === "增辦" || p === "期中";
        }).length;
        return {
          totalCount: list.length,
          activeCount: active,
          closedCount: closed,
          xianqiCount: list.length - zengban,
          zengbanCount: zengban
        };
      })();
  const totalBudgetYi = baseList.reduce((acc, c) => acc + (parseFloat(c["核定經費_千元"]) || 0), 0) / 100000;

  const titleEl = document.getElementById("lblAppCardTotalTitle");
  if (titleEl) titleEl.textContent = `${targetYr} 年度核定總覽`;

  const totalCntEl = document.getElementById("valAppCardTotalCnt");
  if (totalCntEl) totalCntEl.textContent = `${baseList.length.toLocaleString()} 件`;

  const totalBudgetEl = document.getElementById("valAppCardTotalBudget");
  if (totalBudgetEl) totalBudgetEl.textContent = `${totalBudgetYi.toFixed(2)} 億元`;

  const pureCntEl = document.getElementById("valAppCardPureCnt");
  if (pureCntEl) pureCntEl.textContent = `${pureStats.totalCount.toLocaleString()} 件`;

  const pureBreakdownEl = document.getElementById("valAppCardPureBreakdown");
  if (pureBreakdownEl) {
    pureBreakdownEl.textContent = `先期 ${pureStats.xianqiCount.toLocaleString()} 件 / 增辦 ${pureStats.zengbanCount.toLocaleString()} 件`;
  }

  const pureCard = document.getElementById("cardAppPureEng");
  if (pureCard) {
    pureCard.classList.toggle("is-active", Boolean(v2AppPureEngOnly));
    pureCard.setAttribute("aria-pressed", v2AppPureEngOnly ? "true" : "false");
  }

  const catGrid = document.getElementById("appCatGrid");
  if (catGrid) {
    const catList = v2GetCategoriesList();
    const catStats = {};
    catList.forEach(cat => { catStats[cat] = { count: 0, budgetThousand: 0 }; });
    baseList.forEach(c => {
      const cat = v2NormCat(c["類別"]);
      if (!catStats[cat]) catStats[cat] = { count: 0, budgetThousand: 0 };
      catStats[cat].count += 1;
      catStats[cat].budgetThousand += (parseFloat(c["核定經費_千元"]) || 0);
    });

    const activeCat = document.getElementById("selAppCategory")?.value || "ALL";
    catGrid.innerHTML = catList.map(cat => {
      const st = catStats[cat] || { count: 0, budgetThousand: 0 };
      const yi = st.budgetThousand / 100000;
      const isActive = activeCat === cat;
      return `
        <button type="button" data-cat="${escapeHtmlAttr(cat)}" onclick="toggleApprovalCategoryFilter('${escapeHtmlAttr(cat)}')"
          class="approval-cat-cell text-left ${isActive ? "is-active" : ""}" aria-pressed="${isActive ? "true" : "false"}">
          <div class="text-[11px] font-bold text-[#1D3557] truncate" title="${escapeHtmlAttr(cat)}">${escapeHtmlAttr(cat)}</div>
          <div class="text-[11px] text-[#1D3557]/75 tabular-nums mt-0.5"><span class="font-bold text-[#004E89]">${st.count.toLocaleString()} 件</span> / ${yi.toFixed(2)} 億</div>
        </button>
      `;
    }).join("");
  }
}

function renderApprovalView() {
  const container = document.getElementById("viewApproval");
  if (!container) return;

  const latestYr = getLatestApprovedYear();
  const prev = getApprovalFilters();
  const prevRawKw = document.getElementById("txtAppKeyword")?.value || "";
  const isAdmin = canEditApproval();
  const catList = v2GetCategoriesList();
  const natureList = v2GetCurrentNaturesList();

  container.innerHTML = `
    <!-- 2:6:2 三欄資訊卡（固定鎖定最新核定年度，預設隱藏） -->
    <div id="approvalKpiWrap" class="${v2AppShowKpiCards ? "" : "hidden"}">
      <div class="approval-kpi-grid mb-2.5 text-xs">
        <!-- 左側主卡 22% -->
        <div class="bg-[#ED6D35] text-white rounded-md px-3.5 py-2.5 shadow-xs flex flex-col justify-between">
          <div id="lblAppCardTotalTitle" class="text-[11px] font-bold text-white/90">${latestYr} 年度核定總覽</div>
          <div class="mt-2 space-y-1">
            <div id="valAppCardTotalCnt" class="text-2xl font-bold leading-tight tabular-nums">- 件</div>
            <div class="text-[11px] text-white/90 flex items-baseline gap-1">
              <span>核定總預算</span>
              <span id="valAppCardTotalBudget" class="text-sm font-bold text-white tabular-nums">- 億元</span>
            </div>
          </div>
        </div>

        <!-- 中間寬卡 58%：8 大類別分布 -->
        <div class="bg-[#FAF3E0] border border-[#1D3557]/15 rounded-md px-3 py-2 flex flex-col justify-center">
          <div id="appCatGrid" class="approval-cat-grid"></div>
        </div>

        <!-- 右側卡片 20%：工程管考案件（可點擊快篩） -->
        <div id="cardAppPureEng" role="button" tabindex="0" onclick="toggleApprovalPureEngFilter()"
          onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();toggleApprovalPureEngFilter();}"
          class="approval-kpi-clickable bg-[#FAF3E0] border border-[#1D3557]/15 rounded-md px-3.5 py-2.5 flex flex-col justify-between">
          <div class="text-[11px] font-bold text-[#1D3557]/80">工程管考案件</div>
          <div class="mt-2 space-y-1">
            <div id="valAppCardPureCnt" class="text-2xl font-bold text-[#004E89] leading-tight tabular-nums">- 件</div>
            <div id="valAppCardPureBreakdown" class="text-[11px] text-[#1D3557]/75 tabular-nums whitespace-nowrap">先期 - 件 / 增辦 - 件</div>
          </div>
        </div>
      </div>
    </div>

    <!-- 篩選與操作列 -->
    <div class="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs">
      <div class="flex flex-wrap items-center gap-2">
        <select id="selAppNature" onchange="renderApprovalTableBody()" class="border border-[#1D3557]/20 rounded px-2 py-1 bg-white text-[#1D3557]">
          <option value="ALL">全部性質</option>
          ${natureList.map(nat => `<option value="${escapeHtmlAttr(nat)}">${escapeHtmlAttr(nat)}</option>`).join("")}
        </select>
        <select id="selAppCategory" onchange="onApprovalCategorySelectChange()" class="border border-[#1D3557]/20 rounded px-2 py-1 bg-white text-[#1D3557]">
          <option value="ALL">全部類別</option>
          ${catList.map(cat => `<option value="${escapeHtmlAttr(cat)}">${escapeHtmlAttr(cat)}</option>`).join("")}
        </select>
        <select id="selAppExecStatus" onchange="renderApprovalTableBody()" class="border border-[#1D3557]/20 rounded px-2 py-1 bg-white text-[#1D3557]">
          <option value="ALL">全部執行狀態</option>
          <option value="未發包">未發包 / 待執行</option>
          <option value="招標中">招標中</option>
          <option value="決標待開工">決標待開工</option>
          <option value="施工中">施工中</option>
          <option value="已完工">已完工</option>
          <option value="已決算">已決算 / 已結案</option>
        </select>
        <select id="selAppPhase" onchange="renderApprovalTableBody()" class="border border-[#1D3557]/20 rounded px-2 py-1 bg-white text-[#1D3557]">
          <option value="ALL">全部階段</option>
          <option value="先期">先期</option>
          <option value="增辦">增辦</option>
        </select>
        <select id="selAppBranch" onchange="renderApprovalTableBody()" class="border border-[#1D3557]/20 rounded px-2 py-1 bg-white text-[#1D3557]">
          <option value="ALL">全部分署</option>
          ${V2_BRANCH_KEYS.map(b => `<option value="${b}">${v2DisplayBranch(b)}</option>`).join("")}
        </select>
        <input id="txtAppKeyword" type="text" oninput="renderApprovalTableBody()" placeholder="案名 / 編號 / 縣市 / 溪別" class="border border-[#1D3557]/20 rounded px-2 py-1 bg-white w-44" />
      </div>

      <div class="flex flex-wrap items-center gap-2">
        ${isAdmin ? `
          <button type="button" onclick="openV2ApprovalCreateModal()" class="px-3 py-1 rounded bg-white hover:bg-[#FAF3E0] text-[#1D3557] border border-[#1D3557]/25 font-bold transition">+ 新增</button>
          <button type="button" onclick="openV2PullFromMasterModal()" class="px-3 py-1 rounded bg-white hover:bg-[#FAF3E0] text-[#004E89] border border-[#004E89]/35 font-bold transition">帶入年度</button>
          <button type="button" onclick="triggerV2ApprovalExcelInput()" class="px-3 py-1 rounded bg-[#ED6D35] hover:bg-[#D65A24] text-white font-bold transition">↑ 匯入 Excel</button>
        ` : `<span class="text-[11px] text-[#1D3557]/60">唯讀檢視（僅系統管理可匯入與編輯）</span>`}
      </div>
    </div>

    <!-- 主表格（動態個人化欄位 + 介接執行狀態） -->
    <div class="flex flex-wrap items-center justify-end gap-3 mb-1">
      <label class="inline-flex items-center gap-1 text-[11px] text-[#1D3557]/75 cursor-pointer select-none">
        <input id="chkAppShowKpi" type="checkbox" onchange="toggleApprovalKpiCards(this.checked)" class="rounded border-[#1D3557]/30 accent-[#ED6D35]" />
        <span>顯示統計卡片</span>
      </label>
      <label class="inline-flex items-center gap-1 text-[11px] text-[#1D3557]/75 cursor-pointer select-none">
        <input id="chkAppIncludeCancelled" type="checkbox" onchange="renderApprovalTableBody()" class="rounded border-[#1D3557]/30 accent-[#ED6D35]" />
        <span>含撤案</span>
      </label>
      <span class="text-[11px] text-[#1D3557]/55">單位：千元</span>
      <button type="button" onclick="openApprovalColumnConfig()" class="btn-col-config" title="自訂顯示欄位與順序" aria-label="自訂顯示欄位與順序">
        <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="3"></circle>
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
        </svg>
        <span>欄位</span>
      </button>
    </div>
    <div class="overflow-x-auto bg-white border border-[#1D3557]/15 rounded">
      <table class="w-full text-left border-collapse text-xs">
        <thead id="theadApproval" class="sticky top-0 z-10"></thead>
        <tbody id="tbodyApproval" class="divide-y divide-slate-200"></tbody>
      </table>
    </div>
  `;

  const selNatureEl = document.getElementById("selAppNature");
  if (selNatureEl) selNatureEl.value = (prev.nature === "ALL" || natureList.includes(prev.nature)) ? prev.nature : "ALL";
  if (document.getElementById("selAppCategory")) document.getElementById("selAppCategory").value = prev.category;
  if (document.getElementById("selAppExecStatus")) document.getElementById("selAppExecStatus").value = prev.execStatus;
  if (document.getElementById("selAppPhase")) document.getElementById("selAppPhase").value = prev.phase;
  if (document.getElementById("selAppBranch")) document.getElementById("selAppBranch").value = prev.branch;
  if (document.getElementById("chkAppShowKpi")) document.getElementById("chkAppShowKpi").checked = v2AppShowKpiCards;
  if (document.getElementById("chkAppIncludeCancelled")) document.getElementById("chkAppIncludeCancelled").checked = prev.includeCancelled;
  if (document.getElementById("txtAppKeyword")) document.getElementById("txtAppKeyword").value = prevRawKw || prev.kw;

  renderApprovalTableBody();
}
