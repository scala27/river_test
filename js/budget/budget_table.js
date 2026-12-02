/**
 * 治水雲庫 V2 — 案件經費登載全寬 11 欄主表與分頁模組
 * 每頁固定 50 筆，依 v2BudgetDisplayUnit 動態切換元／千元顯示
 */

let v2BudgetPage = 1;
const V2_BUDGET_PAGE_SIZE = 50;

const V2_BUDGET_TABLE_FEE_COLS = [
  { key: "work", field: "work_fee", shortLabel: "工作費" },
  { key: "other", field: "other_fee", shortLabel: "其他費" },
  { key: "air", field: "air_fee", shortLabel: "空污費" },
  { key: "mgmt", field: "mgmt_fee", shortLabel: "工管費" },
  { key: "land", field: "land_fee", shortLabel: "用地費" }
];

function setV2BudgetPage(page) {
  const target = parseInt(page, 10) || 1;
  v2BudgetPage = Math.max(1, target);
  renderBudgetMainTable();
  const card = document.querySelector("#budgetTableContainer .bud-table-card");
  if (card && typeof card.scrollIntoView === "function") {
    card.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

function syncV2BudgetPageForUid(uid, filteredList) {
  const list = Array.isArray(filteredList) ? filteredList : getFilteredBudgetCases();
  const idx = list.findIndex(c => c.case_uid === uid);
  if (idx < 0) return v2BudgetPage;
  const targetPage = Math.floor(idx / V2_BUDGET_PAGE_SIZE) + 1;
  v2BudgetPage = targetPage;
  return targetPage;
}

function buildBudgetPaginationItems(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = new Set([1, totalPages, currentPage, currentPage - 1, currentPage + 1]);
  const sorted = Array.from(pages).filter(p => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  const items = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
      items.push("...");
    }
    items.push(sorted[i]);
  }
  return items;
}

function buildPendingNoticeCountMap() {
  const map = {};
  (v2BudgetPlanned || []).forEach(p => {
    if (p.status === "待確認" && p.case_uid) {
      map[p.case_uid] = (map[p.case_uid] || 0) + 1;
    }
  });
  return map;
}

function renderBudgetAmountCell(yuanVal, extraCls = "") {
  const n = Number(yuanVal) || 0;
  const isZero = Math.abs(n) < 0.0001;
  const clsParts = ["bud-num"];
  if (isZero) clsParts.push("is-muted");
  if (extraCls) clsParts.push(extraCls);
  return `<td class="${clsParts.join(" ")}">${formatBudgetAmount(n)}</td>`;
}

function renderBudgetMainTableRow(c, pendingCountMap, canEdit) {
  const uid = String(c.case_uid || "");
  const uidAttr = escapeHtmlAttr(uid);
  const selected = uid !== "" && uid === v2BudgetSelectedUid;
  const comp = computeV2CaseLatestBudget(c);
  const isNonCtrl = isV2NonControlledCase(c);
  const hStatus = calcV2HandlingStatus(c, comp);
  const entryMeta = getV2CaseEntryStatusMeta(c, comp);
  const pendingCnt = pendingCountMap[uid] || 0;

  const feeCellsHtml = V2_BUDGET_TABLE_FEE_COLS.map(fc => {
    if (isNonCtrl) {
      return `<td class="bud-num is-muted">-</td>`;
    }
    const val = Number(comp.summary[fc.field]) || 0;
    const negCls = fc.key === "air" && val < 0 ? "is-neg" : "";
    return renderBudgetAmountCell(val, negCls);
  }).join("");

  const totalCellHtml = isNonCtrl
    ? `<td class="bud-num is-muted">-</td>`
    : renderBudgetAmountCell(comp.summary.total_fee, "is-total");

  const codeText = String(c["工程編號"] || "").trim() || "編號待補";
  const handlingTag = hStatus !== "一般案件"
    ? `<span class="bud-subtag">${escapeHtmlAttr(hStatus)}</span>`
    : "";
  const awardDate = entryMeta.key === "AWARDED_UNREPORTED"
    ? String(c["實際決標日"] || "").trim()
    : "";

  const btnCls = canEdit ? "bud-action-btn is-cta" : "bud-action-btn is-view";
  const btnLabel = canEdit ? "登載" : "檢視";

  return `
    <tr class="bud-row${selected ? " is-selected" : ""}" data-case-uid="${uidAttr}" onclick="openV2BudgetDrawer('${uidAttr}')">
      <td class="whitespace-nowrap">
        <div class="font-bold text-[#2E1A47] leading-tight">${escapeHtmlAttr(c["核定年度"] || "-")}年</div>
        <div class="text-[11px] text-[#786F82] leading-tight mt-0.5">${escapeHtmlAttr(v2DisplayBranch(c["分署"]))}</div>
      </td>
      <td class="min-w-0">
        <div class="bud-name" title="${escapeHtmlAttr(c["案件名稱"] || "")}">${escapeHtmlAttr(c["案件名稱"] || "-")}</div>
        <div class="flex items-center gap-1.5 mt-0.5 min-w-0">
          <span class="bud-code" title="${escapeHtmlAttr(codeText)}">${escapeHtmlAttr(codeText)}</span>
          ${handlingTag}
        </div>
      </td>
      <td>
        <div class="flex flex-wrap items-center gap-1">
          <span class="bud-badge ${entryMeta.cls}">${entryMeta.label}</span>
          ${pendingCnt > 0 ? `<span class="bud-badge is-notice">通知 ${pendingCnt}</span>` : ""}
        </div>
        ${awardDate ? `<div class="bud-award-date">決標 ${escapeHtmlAttr(awardDate)}</div>` : ""}
      </td>
      ${renderBudgetAmountCell(comp.approvedYuan)}
      ${feeCellsHtml}
      ${totalCellHtml}
      <td class="text-center whitespace-nowrap">
        <button type="button" onclick="event.stopPropagation(); openV2BudgetDrawer('${uidAttr}')" class="${btnCls}">${btnLabel}</button>
      </td>
    </tr>
  `;
}

function renderBudgetPaginationBar(totalCount, totalPages, startIdx, endIdx) {
  const rangeText = totalCount > 0
    ? `顯示第 ${(startIdx + 1).toLocaleString()}–${endIdx.toLocaleString()} 筆 / 共 ${totalCount.toLocaleString()} 筆`
    : "顯示第 0 筆 / 共 0 筆";

  const items = buildBudgetPaginationItems(v2BudgetPage, totalPages);
  const pageBtnsHtml = items.map(item => {
    if (item === "...") {
      return `<span class="px-1.5 text-[#786F82] select-none">…</span>`;
    }
    const isActive = item === v2BudgetPage;
    return `<button type="button" onclick="setV2BudgetPage(${item})" class="bud-page-btn${isActive ? " is-active" : ""}" ${isActive ? 'aria-current="page"' : ""}>${item}</button>`;
  }).join("");

  return `
    <div class="bud-pagination">
      <div class="text-xs text-[#5B4B6B] font-medium">${rangeText}</div>
      <div class="flex items-center gap-1">
        <button type="button" onclick="setV2BudgetPage(${v2BudgetPage - 1})" class="bud-page-btn" ${v2BudgetPage <= 1 ? "disabled" : ""}>上一頁</button>
        ${pageBtnsHtml}
        <button type="button" onclick="setV2BudgetPage(${v2BudgetPage + 1})" class="bud-page-btn" ${v2BudgetPage >= totalPages ? "disabled" : ""}>下一頁</button>
      </div>
    </div>
  `;
}

function renderBudgetMainTable() {
  const host = document.getElementById("budgetTableContainer");
  if (!host) return;

  const list = getFilteredBudgetCases();
  const totalCount = list.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / V2_BUDGET_PAGE_SIZE));
  if (v2BudgetPage > totalPages) v2BudgetPage = totalPages;
  if (v2BudgetPage < 1) v2BudgetPage = 1;

  const startIdx = (v2BudgetPage - 1) * V2_BUDGET_PAGE_SIZE;
  const endIdx = Math.min(startIdx + V2_BUDGET_PAGE_SIZE, totalCount);
  const pageRows = list.slice(startIdx, endIdx);

  const unitLbl = getBudgetUnitLabel();
  const canEdit = typeof canEditBudget === "function" ? canEditBudget() : Boolean(adminPasscode);
  const pendingCountMap = buildPendingNoticeCountMap();

  const tbodyHtml = pageRows.length
    ? pageRows.map(c => renderBudgetMainTableRow(c, pendingCountMap, canEdit)).join("")
    : `<tr><td colspan="11" class="py-12 text-center text-[#786F82] text-xs">查無符合篩選條件之案件</td></tr>`;

  const feeHeaderHtml = V2_BUDGET_TABLE_FEE_COLS.map(fc => `
    <th class="bud-num whitespace-nowrap">${fc.shortLabel}<span class="block text-[10px] font-normal opacity-75">（${unitLbl}）</span></th>
  `).join("");

  host.innerHTML = `
    <div class="bud-table-card">
      <div class="overflow-x-auto">
        <table class="bud-main-table w-full border-collapse">
          <colgroup>
            <col style="width:82px;" /><col /><col style="width:118px;" />
            <col style="width:96px;" /><col style="width:92px;" /><col style="width:88px;" />
            <col style="width:84px;" /><col style="width:84px;" /><col style="width:88px;" />
            <col style="width:102px;" /><col style="width:68px;" />
          </colgroup>
          <thead>
            <tr>
              <th class="text-left whitespace-nowrap">年度/分署</th>
              <th class="text-left">案件名稱/工程編號</th>
              <th class="text-left whitespace-nowrap">登帳狀態</th>
              <th class="bud-num whitespace-nowrap">核定經費<span class="block text-[10px] font-normal opacity-75">（${unitLbl}）</span></th>
              ${feeHeaderHtml}
              <th class="bud-num whitespace-nowrap">目前總經費<span class="block text-[10px] font-normal opacity-75">（${unitLbl}）</span></th>
              <th class="text-center whitespace-nowrap">操作</th>
            </tr>
          </thead>
          <tbody>
            ${tbodyHtml}
          </tbody>
        </table>
      </div>
      ${renderBudgetPaginationBar(totalCount, totalPages, startIdx, endIdx)}
    </div>
  `;
}
