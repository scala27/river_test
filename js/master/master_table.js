/**
 * 《治水雲庫 V2.14》⑤ 歷年總庫 — 雙行明細主表動態渲染、排序與欄寬管理
 */

const COL_WIDTH_STORAGE_KEY = "flood_projects_v2_col_widths";
let currentDetailSortField = "";

function formatIntThousand(val) {
  return Math.round(Number(val) || 0).toLocaleString();
}

function escapeHtmlAttr(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function renderCollapsibleCell(rawVal, thresholdLen, alignCenter = false) {
  const text = String(rawVal || "").trim();
  const alignCls = alignCenter ? "text-center" : "text-left";
  if (!text || text === "-") return `<div class="w-full text-center text-slate-400">-</div>`;
  const safeText = escapeHtmlAttr(text);
  if (text.length <= thresholdLen) {
    return `<div class="w-full truncate ${alignCls}" title="${safeText}">${safeText}</div>`;
  }
  return `
    <div class="relative group w-full flex items-center gap-0.5">
      <div class="cell-preview truncate flex-1 ${alignCls}" title="${safeText}">${safeText}</div>
      <button type="button" onclick="toggleCellExpand(this)" class="shrink-0 p-0.5 rounded text-slate-400 hover:text-[#ED6D35]">▾</button>
    </div>
  `;
}

function toggleCellExpand(btn) {
  const preview = btn.parentElement?.querySelector(".cell-preview");
  if (!preview) return;
  const expanded = preview.classList.toggle("truncate");
  preview.classList.toggle("whitespace-normal", !expanded);
  preview.classList.toggle("break-words", !expanded);
}

function toggleMasterCodeList(btn) {
  const list = btn.closest("div")?.parentElement?.querySelector(".master-code-list");
  if (!list) return;
  const isHidden = list.classList.toggle("hidden");
  btn.setAttribute("aria-expanded", isHidden ? "false" : "true");
}

function renderConcernCell(rawVal) {
  const text = String(rawVal || "").trim();
  if (!text || text === "-") return `<div class="w-full text-center text-slate-400">-</div>`;
  const safeText = escapeHtmlAttr(text);
  return `<div class="w-full truncate text-center" title="${safeText}"><span class="master-concern-pill">${safeText}</span></div>`;
}

function loadSavedColWidths() {
  try {
    const raw = localStorage.getItem(COL_WIDTH_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (e) {
    return {};
  }
}

function saveSingleColWidth(key, widthPx) {
  try {
    const map = loadSavedColWidths();
    map[key] = widthPx;
    localStorage.setItem(COL_WIDTH_STORAGE_KEY, JSON.stringify(map));
  } catch (e) { /* 忽略儲存例外 */ }
}

function getDetailSortIndicator(sortField) {
  if (!sortField || currentDetailSortField !== sortField) return "";
  return detailSortAsc[sortField] ? " ▲" : " ▼";
}

function renderDetailTable() {
  const isAdmin = typeof canEditHistory === "function" ? canEditHistory() : Boolean(adminPasscode);
  const displayRows = detailAuditMode === "merged"
    ? mergedDuplicateRecords
    : (detailAuditMode === "zero" ? zeroBudgetRecords : filteredRecords);

  if ($("lblDetailSummary")) {
    $("lblDetailSummary").textContent = `篩選 ${displayRows.length.toLocaleString()} 筆`;
  }
  if (typeof renderMobileDetailCards === "function") renderMobileDetailCards(displayRows);

  const cols = window.WraMasterV14 && typeof window.WraMasterV14.getActiveColumns === "function"
    ? window.WraMasterV14.getActiveColumns()
    : [];
  const savedWidths = loadSavedColWidths();

  const cg = $("detailColGroup");
  if (cg) {
    const colTags = cols.map(col => {
      const w = Number(savedWidths[col.key]) || col.width || 100;
      return `<col data-col-key="${col.key}" style="width: ${w}px;" />`;
    });
    if (isAdmin) colTags.push(`<col id="colActionWidth" data-col-key="action" style="width: 48px;" />`);
    cg.innerHTML = colTags.join("");
  }

  const thead = $("theadDetail");
  if (thead) {
    const thTags = cols.map(col => {
      const alignCls = col.align === "right" ? "text-right" : (col.align === "left" ? "text-left" : "text-center");
      const sortAttr = col.sortField ? `onclick="sortDetailTable('${escapeHtmlAttr(col.sortField)}')"` : "";
      const cursorCls = col.sortField ? "cursor-pointer" : "";
      const ind = getDetailSortIndicator(col.sortField);
      return `<th data-col-key="${col.key}" class="relative px-2 py-2 ${alignCls} ${cursorCls}" ${sortAttr}>${escapeHtmlAttr(col.label)}${ind}<span class="col-resizer" data-col-key="${col.key}"></span></th>`;
    });
    if (isAdmin) thTags.push(`<th id="thActionCol" data-col-key="action" class="px-1.5 py-2 text-center">操作</th>`);
    thead.innerHTML = `<tr>${thTags.join("")}</tr>`;
  }

  const tbody = $("tbodyDetail");
  if (!tbody) return;
  if (!displayRows.length) {
    const span = cols.length + (isAdmin ? 1 : 0);
    tbody.innerHTML = `<tr><td colspan="${Math.max(1, span)}" class="px-4 py-8 text-center text-slate-400">查無符合條件之歷年案件資料</td></tr>`;
    initDetailColumnResizer();
    return;
  }

  tbody.innerHTML = displayRows.map((r) => {
    const tds = cols.map(col => {
      const alignCls = col.align === "right" ? "text-right" : (col.align === "left" ? "text-left" : "text-center");
      const content = typeof col.renderCell === "function" ? col.renderCell(r) : "";
      return `<td class="px-2 py-1.5 ${alignCls}">${content}</td>`;
    });
    if (isAdmin) {
      const payload = JSON.stringify(r).replace(/'/g, "&#39;");
      tds.push(`<td class="px-1.5 py-1.5 text-center"><button type="button" onclick='openEditModal(${payload})' class="text-[#004E89] hover:text-[#ED6D35] font-bold" title="編輯案件">✎</button></td>`);
    }
    return `<tr>${tds.join("")}</tr>`;
  }).join("");

  initDetailColumnResizer();
}

function getNumericSortVal(rec, field) {
  const raw = rec[field];
  if (typeof raw === "number") return raw;
  const n = Number(String(raw || "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function sortDetailTable(field) {
  if (isResizingCol || !field) return;
  detailSortAsc[field] = !detailSortAsc[field];
  currentDetailSortField = field;
  const asc = detailSortAsc[field];
  const numFields = new Set(["核定經費_千元", "可支用經費_千元", "堤防_m", "護岸_m", "水門_座", "水防道路_m2"]);

  filteredRecords.sort((a, b) => {
    if (field === "settlement_budget") {
      const sa = window.WraMasterV14?.getSettlementInfo?.(a) || { hasSettlement: false, amountK: null };
      const sb = window.WraMasterV14?.getSettlementInfo?.(b) || { hasSettlement: false, amountK: null };
      if (!sa.hasSettlement && !sb.hasSettlement) return 0;
      if (!sa.hasSettlement) return 1;
      if (!sb.hasSettlement) return -1;
      const diff = (Number(sa.amountK) || 0) - (Number(sb.amountK) || 0);
      return asc ? diff : -diff;
    }
    if (field === "年度") {
      return asc ? (Number(a[field]) || 0) - (Number(b[field]) || 0) : (Number(b[field]) || 0) - (Number(a[field]) || 0);
    }
    if (field === "分署") {
      const oa = CHINESE_NUM_ORDER[a[field]] || 99;
      const ob = CHINESE_NUM_ORDER[b[field]] || 99;
      return asc ? oa - ob : ob - oa;
    }
    if (numFields.has(field) || typeof a[field] === "number") {
      const diff = getNumericSortVal(a, field) - getNumericSortVal(b, field);
      return asc ? diff : -diff;
    }
    const cmp = String(a[field] || "").localeCompare(String(b[field] || ""), "zh-Hant", { numeric: true });
    return asc ? cmp : -cmp;
  });

  renderDetailTable();
}

function resetDetailColumnWidths() {
  try { localStorage.removeItem(COL_WIDTH_STORAGE_KEY); } catch (e) {}
  const cg = $("detailColGroup");
  const cols = window.WraMasterV14?.getActiveColumns?.() || [];
  if (!cg || !cols.length) return;
  cols.forEach(c => {
    const colEl = cg.querySelector(`col[data-col-key="${c.key}"]`);
    if (colEl) colEl.style.width = `${c.width || 100}px`;
  });
}

function initDetailColumnResizer() {
  document.querySelectorAll("#tblDetail .col-resizer").forEach(handle => {
    handle.style.cssText = "position:absolute;right:0;top:0;bottom:0;width:7px;cursor:col-resize;z-index:30;border-right:1px solid rgba(15,23,42,0.12);";
    handle.addEventListener("click", e => e.stopPropagation());
    handle.addEventListener("mousedown", e => {
      e.preventDefault();
      e.stopPropagation();
      const key = handle.getAttribute("data-col-key");
      const col = $("detailColGroup")?.querySelector(`col[data-col-key="${key}"]`);
      if (!col) return;
      isResizingCol = true;
      const startX = e.pageX;
      const startW = col.getBoundingClientRect().width || 80;
      let latestW = startW;
      const onMove = mv => {
        latestW = Math.max(48, Math.round(startW + mv.pageX - startX));
        col.style.width = `${latestW}px`;
      };
      const onUp = () => {
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
        saveSingleColWidth(key, latestW);
        setTimeout(() => { isResizingCol = false; }, 50);
      };
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    });
  });
}
