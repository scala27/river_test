/**
 * 治水雲庫 V2 — ④ 生態檢核主視圖與明細表格渲染模組
 */

function renderEcologicalView() {
  const container = document.getElementById("viewEcology");
  if (!container) return;

  ensureV2EcologicalModals();
  const prev = getEcologicalFilters();
  const isAdmin = canManageEcologicalAll();
  const activeCases = (v2EcologicalCases || []).filter(c => getEcoLifecycleInfo(c).status === "執行中");
  const closedCases = (v2EcologicalCases || []).filter(c => getEcoLifecycleInfo(c).status === "已結案");

  const navBadge = document.getElementById("navBadgeEcology");
  if (navBadge) navBadge.textContent = activeCases.length;

  const isChartTab = currentEcoSubTab === "charts";
  const targetPool = currentEcoSubTab === "closed" ? closedCases : activeCases;
  const periods = Array.from(new Set(targetPool.map(c => String(c["年度"]).trim()).filter(Boolean))).sort().reverse();

  container.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#1D3557]/15 pb-2.5 mb-2.5 text-xs">
      <div class="flex items-center gap-1.5 overflow-x-auto">
        <button type="button" onclick="switchEcoSubTab('active')" class="px-3 py-1 rounded font-bold whitespace-nowrap transition flex items-center gap-1.5 ${currentEcoSubTab === "active" ? "bg-[#004E89] text-white" : "bg-white text-[#1D3557] border border-[#1D3557]/15 hover:bg-[#FAF3E0]"}">
          <span>執行中案件</span>
          <span class="px-1.5 py-0.2 rounded-full text-[10px] font-mono ${currentEcoSubTab === "active" ? "bg-[#ED6D35] text-white" : "bg-[#1D3557]/12 text-[#1D3557]"}">${activeCases.length}</span>
        </button>
        <button type="button" onclick="switchEcoSubTab('closed')" class="px-3 py-1 rounded font-bold whitespace-nowrap transition flex items-center gap-1.5 ${currentEcoSubTab === "closed" ? "bg-[#004E89] text-white" : "bg-white text-[#1D3557] border border-[#1D3557]/15 hover:bg-[#FAF3E0]"}">
          <span>已結案歷史檔</span>
          <span class="px-1.5 py-0.2 rounded-full text-[10px] font-mono ${currentEcoSubTab === "closed" ? "bg-[#ED6D35] text-white" : "bg-[#1D3557]/12 text-[#1D3557]"}">${closedCases.length}</span>
        </button>
        <button type="button" onclick="switchEcoSubTab('charts')" class="px-3 py-1 rounded font-bold whitespace-nowrap transition ${currentEcoSubTab === "charts" ? "bg-[#004E89] text-white" : "bg-white text-[#1D3557] border border-[#1D3557]/15 hover:bg-[#FAF3E0]"}">
          統計分析圖表
        </button>
      </div>

      ${!isChartTab ? `
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="exportEcologicalExcel()" class="px-3 py-1 rounded bg-white hover:bg-[#FAF3E0] text-[#004E89] border border-[#004E89]/35 font-bold transition">匯出明細表</button>
          ${isAdmin ? `
            <button type="button" onclick="openV2EcoEditModal('')" class="px-3 py-1 rounded bg-white hover:bg-[#FAF3E0] text-[#1D3557] border border-[#1D3557]/25 font-bold transition">+ 單筆新增</button>
            <button type="button" onclick="openV2EcoBatchPeriodModal()" class="px-3 py-1 rounded bg-[#004E89] hover:bg-[#1D3557] text-white font-bold transition">建立2年1期10分署表</button>
            <button type="button" onclick="triggerV2EcoExcelInput()" class="px-3 py-1 rounded bg-[#ED6D35] hover:bg-[#D65A24] text-white font-bold transition">匯入核定 Excel</button>
          ` : ""}
        </div>
      ` : ""}
    </div>
    <input type="file" id="fileV2EcoExcel" accept=".xlsx,.xls,.xlsm" class="hidden" onchange="handleV2EcoExcelSelect(event)" />

    <div id="ecoListWorkspace" class="${isChartTab ? "hidden" : ""}">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-1.5 text-xs">
        <div class="flex flex-wrap items-center gap-2">
          <select id="selEcoPeriod" onchange="renderEcologicalView()" class="border border-[#1D3557]/20 rounded px-2 py-1 bg-white text-[#1D3557] font-bold">
            <option value="ALL">全部期別年度</option>
            ${periods.map(p => `<option value="${escapeHtmlAttr(p)}">${escapeHtmlAttr(p)} 年度</option>`).join("")}
          </select>
          <select id="selEcoBranch" onchange="renderEcologicalView()" class="border border-[#1D3557]/20 rounded px-2 py-1 bg-white text-[#1D3557]">
            <option value="ALL">全部分署別</option>
            ${V2_BRANCH_KEYS.map(b => `<option value="${b}">${v2DisplayBranch(b)}</option>`).join("")}
          </select>
          <input id="txtEcoKeyword" type="text" oninput="renderEcologicalTableBody()" placeholder="年度 / 案名 / 廠商 / 工程編號 / 備註" class="border border-[#1D3557]/20 rounded px-2 py-1 bg-white w-56" />
        </div>
        <div class="flex items-center gap-3 text-[11px] text-[#1D3557]/65">
          <span id="lblEcoListCount">顯示 0 筆</span>
          <span class="font-medium">單位：千元</span>
        </div>
      </div>

      <div class="overflow-x-auto bg-white border border-[#1D3557]/15 rounded">
        <table class="w-full text-left border-collapse text-xs">
          <thead class="sticky top-0 z-10">
            <tr>
              <th class="px-2 py-2 text-center whitespace-nowrap">年度</th>
              <th class="px-2 py-2 text-center whitespace-nowrap">分署別</th>
              <th class="px-2.5 py-2 min-w-[240px]">案名</th>
              <th class="px-2.5 py-2 min-w-[205px]">執行廠商</th>
              <th class="px-2.5 py-2 text-center whitespace-nowrap">核定經費</th>
              <th class="px-2.5 py-2 text-right whitespace-nowrap">決標金額</th>
              <th class="px-2.5 py-2 text-right whitespace-nowrap">採購金額(契約上限(含後擴))</th>
              <th class="px-2.5 py-2 text-center whitespace-nowrap">執行經費</th>
              <th class="px-2 py-2 text-center whitespace-nowrap">工程編號</th>
              <th class="px-2 py-2 w-28 max-w-[115px] text-center whitespace-nowrap">備註</th>
              <th class="px-2 py-2 text-center whitespace-nowrap">操作</th>
            </tr>
          </thead>
          <tbody id="tbodyEcological" class="divide-y divide-slate-200"></tbody>
        </table>
      </div>
    </div>

    <div id="ecoChartsWorkspace" class="${isChartTab ? "" : "hidden"}"></div>
  `;

  if (!isChartTab) {
    if (document.getElementById("selEcoPeriod") && (prev.period === "ALL" || periods.includes(prev.period))) {
      document.getElementById("selEcoPeriod").value = prev.period;
    }
    if (document.getElementById("selEcoBranch")) document.getElementById("selEcoBranch").value = prev.branch;
    if (document.getElementById("txtEcoKeyword")) document.getElementById("txtEcoKeyword").value = prev.kw;
    renderEcologicalTableBody();
  } else if (typeof renderEcologicalChartsWorkspace === "function") {
    renderEcologicalChartsWorkspace();
  }
}

function renderEcoCompactRemarkCell(rawRemark) {
  const txt = String(rawRemark || "").trim();
  if (!txt || txt === "-") return `<div class="text-center text-slate-400">-</div>`;
  const safe = escapeHtmlAttr(txt);
  if (txt.length <= 8) return `<div class="w-24 truncate text-[#1D3557]/85" title="${safe}">${safe}</div>`;
  return `
    <div class="w-24 flex items-center gap-0.5">
      <div class="cell-preview truncate flex-1 text-[#1D3557]/85" title="${safe}">${safe}</div>
      <button type="button" onclick="toggleCellExpand(this)" title="展開/收合備註" class="shrink-0 text-slate-400 hover:text-[#ED6D35]">▾</button>
    </div>
  `;
}

function renderEcologicalTableBody() {
  const tbody = document.getElementById("tbodyEcological");
  if (!tbody) return;
  const rows = getFilteredEcologicalRows();

  const cntLbl = document.getElementById("lblEcoListCount");
  if (cntLbl) cntLbl.textContent = `${currentEcoSubTab === "closed" ? "已結案" : "執行中"}共 ${rows.length} 筆`;

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="11" class="py-8 text-center text-slate-400">目前無符合條件之生態檢核案件</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map((c, idx) => {
    const { startYr, endYr, isSingleYear } = parseEcoStartEndFromRecord(c);
    const life = getEcoLifecycleInfo(c);
    const { a1, a2 } = getEcoApprovedBreakdown(c);
    const { y1, y2 } = getEcoExecBreakdown(c);
    const { c1, c2 } = getEcoCodeBreakdown(c);
    const overInfo = getEcoOverLimitStatus(c);
    const isOver = overInfo.isOver;

    const budget = parseFloat(c["預算金額_千元"]) || 0;
    const purchase = overInfo.limit;
    const award = parseFloat(c["決標金額_千元"]) || 0;
    const awardDate = String(c["決標公告日"] || "").trim();
    const extRaw = String(c["後續擴充"] || "").trim();
    const hasBidData = budget > 0 || purchase > 0 || award > 0 || Boolean(awardDate);
    const hasExt = hasBidData ? (extRaw !== "否") : (extRaw === "是");
    const canEdit = canEditSingleEcologicalCase(c);
    const periodLabel = isSingleYear ? `${startYr}` : `${startYr}-${endYr}`;
    const planTitle = String(c["計畫名稱"] || "").trim() || `${periodLabel}年${v2DisplayBranch(c["分署別"])}轄區生態檢核委託服務案(開口合約)`;

    const bidSubInfos = [];
    if (budget > 0 || purchase > 0 || extRaw === "是" || extRaw === "否") {
      bidSubInfos.push(`預算 ${formatIntThousand(budget)}`);
      if (hasExt) bidSubInfos.push(`含後續擴充`);
    }

    const rowCls = isOver
      ? "bg-[#FEF2F2] hover:bg-[#FEE2E2] border-l-4 border-l-[#B91C1C]"
      : (idx % 2 === 0 ? "bg-[#F7F5F0]/75 hover:bg-[#FAF3E0]/75" : "bg-white hover:bg-[#FAF3E0]/75");
    const overTitleAttr = isOver ? ` title="請確認是否超過採購金額上限"` : "";

    const yearCellHtml = isSingleYear
      ? `<div class="font-bold text-[#1D3557]">${startYr}</div>`
      : `<div class="font-bold text-[#1D3557] leading-tight">${startYr}</div><div class="font-bold text-[#004E89] leading-tight mt-0.5">${endYr}</div>`;

    const apprCellHtml = isSingleYear
      ? `<div class="min-w-[96px] flex items-center justify-between gap-2 text-[11px] text-[#1D3557]"><span>${startYr}年：</span><strong>${formatIntThousand(a1)}</strong></div>`
      : `<div class="min-w-[96px] flex items-center justify-between gap-2 text-[11px] text-[#1D3557] leading-tight"><span>${startYr}年：</span><strong>${formatIntThousand(a1)}</strong></div>
         <div class="min-w-[96px] flex items-center justify-between gap-2 text-[11px] text-[#004E89] leading-tight mt-0.5"><span>${endYr}年：</span><strong>${formatIntThousand(a2)}</strong></div>`;

    const execNumCls1 = isOver ? "text-[#B91C1C] font-bold" : "text-[#1D3557]";
    const execNumCls2 = isOver ? "text-[#B91C1C] font-bold" : "text-[#004E89]";
    const execCellHtml = (isSingleYear
      ? `<div class="min-w-[96px] flex items-center justify-between gap-2 text-[11px] ${execNumCls1}"><span>${startYr}年：</span><strong>${formatIntThousand(y1)}</strong></div>`
      : `<div class="min-w-[96px] flex items-center justify-between gap-2 text-[11px] ${execNumCls1} leading-tight"><span>${startYr}年：</span><strong>${formatIntThousand(y1)}</strong></div>
         <div class="min-w-[96px] flex items-center justify-between gap-2 text-[11px] ${execNumCls2} leading-tight mt-0.5"><span>${endYr}年：</span><strong>${formatIntThousand(y2)}</strong></div>`)
      + (isOver ? `<div class="text-[10px] font-bold text-[#B91C1C] mt-0.5">▲ 超逾採購上限</div>` : "");

    const codeCellHtml = isSingleYear
      ? (c1 ? `<div class="text-[11px] text-[#1D3557]">${escapeHtmlAttr(c1)}</div>` : `<span class="text-[11px] text-rose-600">待補登</span>`)
      : (`<div class="text-[11px] leading-tight">${c1 ? `<span class="text-[#1D3557]">${escapeHtmlAttr(c1)}</span>` : `<span class="text-rose-600">待補登</span>`}</div>` +
         `<div class="text-[11px] leading-tight mt-0.5">${c2 ? `<span class="text-[#004E89]">${escapeHtmlAttr(c2)}</span>` : `<span class="text-slate-400">-</span>`}</div>`);

    return `
      <tr class="${rowCls}"${overTitleAttr}>
        <td class="px-2 py-2 text-center whitespace-nowrap font-mono">${yearCellHtml}</td>
        <td class="px-2 py-2 text-center font-bold whitespace-nowrap">${v2DisplayBranch(c["分署別"])}</td>
        <td class="px-2.5 py-2">
          <div class="font-bold text-[#1D3557]">${escapeHtmlAttr(planTitle)}</div>
          ${life.status === "已結案" ? `<div class="text-[10px] text-[#1D3557]/55 mt-0.5">結案基準日：${escapeHtmlAttr(life.closeDate)}</div>` : ""}
        </td>
        <td class="px-2.5 py-2">
          <div>${c["執行廠商"] ? `<span class="font-medium text-[#1D3557]">${escapeHtmlAttr(c["執行廠商"])}</span>` : `<span class="text-slate-400">待填執行廠商</span>`}</div>
          ${bidSubInfos.length ? `<div class="text-[10px] text-[#004E89] mt-0.5 whitespace-nowrap">${bidSubInfos.join("｜")}</div>` : ""}
        </td>
        <td class="px-2.5 py-2 font-mono whitespace-nowrap">${apprCellHtml}</td>
        <td class="px-2.5 py-2 text-right font-mono whitespace-nowrap">
          ${award > 0 ? `<div class="font-bold text-[#ED6D35]">${formatIntThousand(award)}</div>` : `<div class="text-slate-400">-</div>`}
          ${awardDate ? `<div class="text-[10px] text-[#1D3557]/60 mt-0.5">${escapeHtmlAttr(awardDate)}</div>` : ""}
        </td>
        <td class="px-2.5 py-2 text-right font-mono whitespace-nowrap"${overTitleAttr}>
          ${purchase > 0 ? `<div class="font-bold ${isOver ? "text-[#B91C1C]" : "text-[#004E89]"}">${formatIntThousand(purchase)}</div>` : `<div class="text-slate-400">-</div>`}
        </td>
        <td class="px-2.5 py-2 font-mono whitespace-nowrap"${overTitleAttr}>${execCellHtml}</td>
        <td class="px-2 py-2 text-center font-mono whitespace-nowrap">${codeCellHtml}</td>
        <td class="px-2 py-2 w-28 max-w-[115px]">${renderEcoCompactRemarkCell(c["備註"])}</td>
        <td class="px-2 py-2 text-center whitespace-nowrap">
          ${canEdit
            ? `<button type="button" onclick="openV2EcoEditModal('${c.eco_uid}')" class="px-2.5 py-1 rounded bg-[#FAF3E0] hover:bg-[#ED6D35] text-[#1D3557] hover:text-white border border-[#1D3557]/20 font-bold text-[11px] transition">編輯</button>`
            : `<span class="text-[11px] text-slate-400">唯讀</span>`
          }
        </td>
      </tr>
    `;
  }).join("");
}
