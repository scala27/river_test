/**
 * 治水雲庫 V2.16.4 — 第 0 站「會前提報」前端總裝、主表／圖表分流、權限隔離與匯入預覽彈窗
 */
(function () {
  "use strict";

  const WP = (window.WraProposed = window.WraProposed || {});
  const FALLBACK_BRANCHES = [
    { key: "", label: "全署" }, { key: "一分署", label: "一河" }, { key: "二分署", label: "二河" }, { key: "三分署", label: "三河" }, { key: "四分署", label: "四河" }, { key: "五分署", label: "五河" },
    { key: "六分署", label: "六河" }, { key: "七分署", label: "七河" }, { key: "八分署", label: "八河" }, { key: "九分署", label: "九河" }, { key: "十分署", label: "十河" }, { key: "水規分署", label: "水規" }
  ];
  const OTHER_TABS = [
    ["mainTabApproval", "viewApproval", "navBadgeApproved"], ["mainTabProgress", "viewProgress", "navBadgePureEng"],
    ["mainTabBudget", "viewBudget", "navBadgeBudget"], ["mainTabEcology", "viewEcology", "navBadgeEcology"], ["mainTabHistory", "viewHistory", null]
  ];
  let hasRequestedLoad = false, lastFilteredRows = [], pendingImport = null;

  const escHtml = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const fmtNum = (n) => (Number.isFinite(Number(n)) ? Math.round(Number(n)).toLocaleString("zh-TW") : "0");
  const isAdmin = () => { const a = (typeof v2AuthState !== "undefined" && v2AuthState) || window.v2AuthState || null; return Boolean(a && a.loggedIn !== false && a.role === "admin"); };
  const getState = () => (WP.state || (WP.state = { rows: [], years: [], activeYear: "", loading: false, lastSync: "", syncNote: "" }));

  function computeYearDataset(st) {
    const allRows = Array.isArray(st.rows) ? st.rows : [];
    const years = (Array.isArray(st.years) && st.years.length)
      ? st.years
      : Array.from(new Set(allRows.map((r) => String(r.year || "").trim()).filter(Boolean))).sort((a, b) => Number(b) - Number(a));
    if (years.length && (!st.activeYear || !years.includes(st.activeYear))) st.activeYear = years[0];
    const targetYear = st.activeYear || "";
    const yearRows = targetYear ? allRows.filter((r) => String(r.year || "").trim() === targetYear) : allRows;
    const compared = typeof WP.compareProposedRows === "function"
      ? WP.compareProposedRows(yearRows, targetYear)
      : { enrichedRows: yearRows, stats: { totalCount: yearRows.length, totalBudget: yearRows.reduce((s, r) => s + (Number(r.proposedBudget) || 0), 0), totalEstSpend: yearRows.reduce((s, r) => s + (Number(r.estSpend) || 0), 0), repeatCount: 0, approvedCount: 0, unapprovedCount: 0, pendingCount: yearRows.length, hasYearApprovedData: false, branchCounts: {} } };
    return { years, targetYear, enrichedRows: compared.enrichedRows || [], stats: compared.stats || {} };
  }

  function renderCompareCell(r) {
    const out = [];
    if (r.isRepeatUncontracted) {
      const stTxt = r.repeatMatchStatus || "未發包";
      const budTxt = r.repeatMatchBudget ? `｜115核定 ${fmtNum(r.repeatMatchBudget)} 千元` : "";
      const tip = `${r.repeatMatchName || ""}${budTxt}${r.repeatReason ? `（${r.repeatReason}）` : ""}`;
      out.push(`<div title="${escHtml(tip)}"><span class="prop-badge prop-badge-repeat">疑似重複｜${escHtml(r.repeatMatchCode || "前期")}（${escHtml(stTxt)}）</span>` +
        (r.repeatMatchName ? `<div class="prop-repeat-name">${escHtml(r.repeatMatchName)}</div>` : "") + `</div>`);
    }
    const status = r.compareStatus || "PENDING";
    if (status === "APPROVED") {
      const diff = Number(r.diffAmount) || 0;
      const cls = diff > 0 ? "prop-diff-pos" : (diff < 0 ? "prop-diff-neg" : "prop-diff-zero");
      const txt = diff > 0 ? `+${fmtNum(diff)}` : (diff < 0 ? fmtNum(diff) : "0");
      out.push(`<div><span class="prop-badge prop-badge-approved">已核列 ${escHtml(r.approvedCode || "")}</span></div><div class="prop-cell-sub ${cls}">核定 ${fmtNum(r.approvedBudget)}（差額 ${txt}）</div>`);
    } else if (status === "UNAPPROVED") out.push(`<div><span class="prop-badge prop-badge-unapproved">未獲核列</span></div>`);
    else out.push(`<div><span class="prop-badge prop-badge-pending">待會後比對</span></div>`);
    return out.join("");
  }

  function renderTableHtml(rows, st) {
    if (st.loading && !rows.length) return `<div class="prop-empty">資料同步中，請稍候...</div>`;
    if (!rows.length) {
      const note = st.syncNote ? `<div class="prop-cell-sub" style="margin-top:6px;">${escHtml(st.syncNote)}</div>` : "";
      return `<div class="prop-empty">目前篩選條件下無會前提報案件${note}</div>`;
    }
    const tbody = rows.map((r) => {
      const loc = [r.city, r.town, r.river || r.riverSystem].filter(Boolean).join(" · ");
      return `<tr><td>${escHtml(r.year || "-")}</td><td>${escHtml(r.branch || "-")}</td>` +
        `<td><div class="prop-cell-main">${escHtml(r.nature || "-")}</div><div class="prop-cell-sub">${escHtml(r.category || "-")}</div></td>` +
        `<td><div class="prop-cell-main">${escHtml(r.name || "-")}</div><div class="prop-cell-sub">${escHtml(loc || "-")}</div></td>` +
        `<td class="prop-num">${fmtNum(r.proposedBudget)}</td><td class="prop-num">${fmtNum(r.estSpend)}</td>` +
        `<td>${renderCompareCell(r)}</td>` +
        `<td><div class="prop-cell-main">${escHtml(r.note || "-")}</div><div class="prop-cell-sub">${escHtml(r.localConcern || "")}</div></td></tr>`;
    }).join("");
    return `<div class="prop-table-wrap"><table class="prop-table"><thead><tr>` +
      `<th style="width:60px;">年度</th><th style="width:92px;">分署別</th><th style="width:108px;">性質／類別</th>` +
      `<th>案件名稱／縣市·溪別</th><th class="prop-num" style="width:112px;">提報經費(千元)</th>` +
      `<th class="prop-num" style="width:112px;">預估可支用(千元)</th><th style="width:235px;">智慧比對狀態與核定差額</th>` +
      `<th style="width:180px;">備註／地方關切</th></tr></thead><tbody>${tbody}</tbody></table></div>`;
  }

  function renderProposedView() {
    const container = document.getElementById("viewProposed");
    const st = getState(), WF = window.WraProposedFilter || null, WC = window.WraProposedCharts || null;
    const { years, targetYear, enrichedRows, stats } = computeYearDataset(st);
    const filtered = (WF && typeof WF.filterRows === "function") ? WF.filterRows(enrichedRows) : enrichedRows;
    lastFilteredRows = filtered;
    const badge = document.getElementById("navBadgeProposed");
    if (badge) badge.textContent = String(stats.totalCount || 0);
    if (!container) return;

    const ae = document.activeElement, keepKw = ae && ae.id === "propTxtKeyword";
    const selS = keepKw ? ae.selectionStart : null, selE = keepKw ? ae.selectionEnd : null;
    const branches = (Array.isArray(WP.BRANCH_STRIP_ITEMS) && WP.BRANCH_STRIP_ITEMS.length) ? WP.BRANCH_STRIP_ITEMS : FALLBACK_BRANCHES;
    const syncText = st.syncNote || (st.lastSync ? `同步：${st.lastSync}` : "");
    const isFiltered = Boolean(WF && typeof WF.hasActiveFilters === "function" && WF.hasActiveFilters());
    const filteredBudget = filtered.reduce((s, r) => s + (Number(r.proposedBudget) || 0), 0);
    const filteredRepeatCount = filtered.filter((r) => r.isRepeatUncontracted).length;
    const filteredApprovedCount = filtered.filter((r) => r.compareStatus === "APPROVED").length;
    const filteredUnapprovedCount = filtered.filter((r) => r.compareStatus === "UNAPPROVED").length;
    const baseRows = (WF && typeof WF.filterRowsWithoutBranch === "function") ? WF.filterRowsWithoutBranch(enrichedRows) : enrichedRows;
    const dynamicBranchCounts = { "": baseRows.length };
    baseRows.forEach((r) => { const b = String(r.branch || "").trim(); if (b) dynamicBranchCounts[b] = (dynamicBranchCounts[b] || 0) + 1; });
    const stripHtml = (WF && typeof WF.renderBranchStripHtml === "function") ? WF.renderBranchStripHtml(branches, { totalCount: baseRows.length, branchCounts: dynamicBranchCounts }) : "";
    const filterCtrlHtml = (WF && typeof WF.renderFilterControlsHtml === "function") ? WF.renderFilterControlsHtml(years, targetYear) : "";
    const subTabsHtml = (WC && typeof WC.renderSubTabsHtml === "function") ? WC.renderSubTabsHtml() : "";
    const activeSubTab = (WC && WC.state && WC.state.activeSubTab) || "detail";
    const isChartTab = activeSubTab !== "detail" && WC && typeof WC.renderChartSectionHtml === "function";
    const mainBodyHtml = isChartTab ? WC.renderChartSectionHtml(filtered, targetYear) : renderTableHtml(filtered, st);
    const adminBtns = isAdmin() ? `<button type="button" id="propBtnImport" class="prop-btn prop-btn-primary">匯入提報 Excel</button><button type="button" id="propBtnClearYear" class="prop-btn prop-btn-danger"${targetYear ? "" : " disabled"}>清空年度</button>` : "";
    const filterTagHtml = isFiltered ? `<span class="prop-filter-tag">篩選中</span>` : "";
    const countLabel = isFiltered ? "篩選提報件數" : "總提報件數";
    const countVal = isFiltered ? `${fmtNum(filtered.length)} / ${fmtNum(stats.totalCount || 0)} 件` : fmtNum(stats.totalCount || 0);
    const budgetLabel = isFiltered ? "篩選提報經費(千元)" : "總提報經費(千元)";
    const budgetVal = fmtNum(isFiltered ? filteredBudget : (stats.totalBudget || 0));

    container.dataset.rendered = "1";
    container.innerHTML = `<div class="prop-shell">` +
      `<div class="prop-ledger-bar"><div class="prop-ledger-left">` +
        `<div class="prop-ledger-title">會前提報總帳${targetYear ? `（${escHtml(targetYear)} 年度）` : ""}${filterTagHtml}${syncText ? `<span class="prop-sync-tag">${escHtml(syncText)}</span>` : ""}</div>` +
        `<div class="prop-ledger-metrics">` +
          `<div class="prop-metric-item"><span class="prop-metric-label">${countLabel}</span><span class="prop-metric-val">${countVal}</span></div>` +
          `<div class="prop-metric-item"><span class="prop-metric-label">${budgetLabel}</span><span class="prop-metric-val">${budgetVal}</span></div>` +
        `</div></div><div class="prop-ledger-right">` +
          `<button type="button" class="prop-alert-pill prop-alert-repeat" data-quick-compare="REPEAT">疑似前期未發包重複 ${fmtNum(filteredRepeatCount)}</button>` +
          `<button type="button" class="prop-alert-pill prop-alert-approved" data-quick-compare="APPROVED">會後已核列 ${fmtNum(filteredApprovedCount)}</button>` +
          `<button type="button" class="prop-alert-pill prop-alert-unapproved" data-quick-compare="UNAPPROVED">未獲核列 ${fmtNum(filteredUnapprovedCount)}</button>` +
        `</div></div>${stripHtml}` +
      `<div class="prop-toolbar"><div class="prop-toolbar-left">${filterCtrlHtml}</div>` +
      `<div class="prop-toolbar-right"><button type="button" id="propBtnExport" class="prop-btn prop-btn-ghost">匯出比對結果 Excel</button>${adminBtns}</div></div>` +
      `${subTabsHtml}${mainBodyHtml}</div>`;

    bindViewEvents(container, st, filtered, targetYear);
    if (isChartTab && typeof WC.drawActiveChart === "function") WC.drawActiveChart(container, filtered, targetYear);
    if (keepKw) { const kwEl = document.getElementById("propTxtKeyword"); if (kwEl) { kwEl.focus(); if (selS != null && selE != null) kwEl.setSelectionRange(selS, selE); } }
  }

  function bindViewEvents(container, st, filtered, targetYear) {
    const WF = window.WraProposedFilter || null, WC = window.WraProposedCharts || null;
    const onFilterChange = () => {
      const yrEl = document.getElementById("propSelYear");
      if (yrEl && yrEl.value && yrEl.value !== st.activeYear) st.activeYear = yrEl.value;
      renderProposedView();
    };
    if (WF && typeof WF.bindFilterEvents === "function") WF.bindFilterEvents(container, onFilterChange);
    if (WC && typeof WC.bindChartEvents === "function") WC.bindChartEvents(container, filtered, targetYear, renderProposedView);
    container.querySelectorAll("[data-quick-compare]").forEach((b) => b.addEventListener("click", () => {
      if (WF && typeof WF.toggleStatusQuick === "function") WF.toggleStatusQuick(b.getAttribute("data-quick-compare") || "");
      renderProposedView();
    }));
    document.getElementById("propBtnExport")?.addEventListener("click", () => {
      if (!lastFilteredRows.length) return alert("目前無可匯出之會前提報資料。");
      if (typeof WP.exportCompareExcel === "function") WP.exportCompareExcel(lastFilteredRows, st.activeYear);
      else alert("尚未載入匯出模組（proposed_compare.js）。");
    });
    document.getElementById("propBtnImport")?.addEventListener("click", openImportModal);
    document.getElementById("propBtnClearYear")?.addEventListener("click", handleClearYear);
  }

  async function handleClearYear() {
    if (!isAdmin()) return;
    const yr = getState().activeYear;
    if (!yr) return alert("請先選擇要清空的年度。");
    if (!confirm(`確定要清空「${yr} 年度」所有會前提報資料？此操作無法復原。`)) return;
    if (typeof WP.clearProposedYear !== "function") return alert("尚未載入同步模組（proposed_core.js）。");
    try { await WP.clearProposedYear(yr); alert(`已清空 ${yr} 年度會前提報資料。`); }
    catch (err) { alert(`清空失敗：${err && err.message ? err.message : err}`); }
  }

  function ensureImportModal() {
    let modal = document.getElementById("propImportModal");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "propImportModal"; modal.className = "prop-modal-backdrop hidden"; modal.style.display = "none";
    modal.innerHTML = `<div class="prop-modal" role="dialog" aria-modal="true" aria-labelledby="propImportTitle">` +
      `<div class="prop-modal-head"><span id="propImportTitle">匯入會前提報 Excel（同年度覆蓋寫入）</span><button type="button" id="propBtnCloseModal" class="prop-btn prop-btn-ghost">關閉</button></div>` +
      `<div class="prop-modal-body"><input type="file" id="propImportFileInput" accept=".xlsx,.xls,.xlsm" class="prop-input" style="width:100%;" />` +
      `<div id="propImportPreview" class="prop-preview-box">請選擇提報清冊 Excel 檔案（.xlsx / .xls / .xlsm）以預覽年度、筆數與前 5 筆樣本。</div></div>` +
      `<div class="prop-modal-foot"><button type="button" id="propBtnCancelImport" class="prop-btn prop-btn-ghost">取消</button>` +
      `<button type="button" id="propBtnConfirmImport" class="prop-btn prop-btn-primary" disabled>確認覆蓋匯入</button></div></div>`;
    document.body.appendChild(modal);
    modal.addEventListener("click", (e) => { if (e.target === modal) closeImportModal(); });
    document.getElementById("propBtnCloseModal").addEventListener("click", closeImportModal);
    document.getElementById("propBtnCancelImport").addEventListener("click", closeImportModal);
    document.getElementById("propImportFileInput").addEventListener("change", handleImportFileChange);
    document.getElementById("propBtnConfirmImport").addEventListener("click", handleConfirmImport);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && modal.style.display !== "none") closeImportModal(); });
    return modal;
  }

  function openImportModal() {
    if (!isAdmin()) return;
    pendingImport = null;
    const modal = ensureImportModal();
    const fi = document.getElementById("propImportFileInput"), pv = document.getElementById("propImportPreview"), ok = document.getElementById("propBtnConfirmImport");
    if (fi) fi.value = "";
    if (pv) pv.textContent = "請選擇提報清冊 Excel 檔案（.xlsx / .xls / .xlsm）以預覽年度、筆數與前 5 筆樣本。";
    if (ok) { ok.disabled = true; ok.textContent = "確認覆蓋匯入"; }
    modal.classList.remove("hidden"); modal.style.display = "flex";
  }

  function closeImportModal() {
    pendingImport = null;
    const modal = document.getElementById("propImportModal");
    if (modal) { modal.classList.add("hidden"); modal.style.display = "none"; }
  }

  async function handleImportFileChange(e) {
    const file = e.target.files && e.target.files[0];
    const pv = document.getElementById("propImportPreview"), ok = document.getElementById("propBtnConfirmImport");
    pendingImport = null;
    if (ok) ok.disabled = true;
    if (!file || !pv) return;
    if (typeof WP.parseProposedExcelFile !== "function") { pv.textContent = "錯誤：尚未載入解析模組（proposed_excel.js）。"; return; }
    pv.textContent = "解析檔案中，請稍候...";
    try {
      const res = await WP.parseProposedExcelFile(file), rows = Array.isArray(res.rows) ? res.rows : [];
      if (!rows.length) { pv.textContent = "解析完成，但未偵測到有效提報列，請檢查工作表表頭。"; return; }
      pendingImport = { year: String(res.year || rows[0].year || "").trim(), rows };
      const estVal = Number.isFinite(res.totalEstSpend) ? res.totalEstSpend : rows.reduce((s, r) => s + (Number(r.estSpend) || 0), 0);
      const lcCnt = Number.isFinite(res.localConcernCount) ? res.localConcernCount : rows.filter((r) => !!r.localConcern).length;
      const sheetInfo = Array.isArray(res.sheetSummary) && res.sheetSummary.length > 1
        ? `<div class="prop-cell-sub">附表分布：${res.sheetSummary.map((x) => `${escHtml(x.sheet)} ${x.count} 件`).join(" ／ ")}</div>` : "";
      const warns = (res.warnings || []).map((w) => `<div class="prop-cell-sub" style="color:#C2410C;">提醒：${escHtml(w)}</div>`).join("");
      const sample = rows.slice(0, 5).map((r) => `<tr><td>${escHtml(r.branch)}</td><td>${escHtml(r.nature)}/${escHtml(r.category)}</td><td>${escHtml(r.name)}</td><td class="prop-num">${fmtNum(r.proposedBudget)}</td></tr>`).join("");
      pv.innerHTML = `<div><strong>提報年度：</strong>${escHtml(pendingImport.year || "未指定")} 年度 ｜ <strong>總筆數：</strong>${fmtNum(rows.length)} 件 ｜ <strong>總經費需求：</strong>${fmtNum(res.totalBudget)} 千元 ｜ <strong>首年預估：</strong>${fmtNum(estVal)} 千元 ｜ <strong>地方關切：</strong>${fmtNum(lcCnt)} 筆</div>${sheetInfo}${warns}` +
        `<table class="prop-table" style="margin-top:8px;"><thead><tr><th>分署別</th><th>性質/類別</th><th>案件名稱（前 5 筆樣本）</th><th class="prop-num">提報經費(千元)</th></tr></thead><tbody>${sample}</tbody></table>`;
      if (ok) ok.disabled = !pendingImport.year;
    } catch (err) { pv.textContent = `解析失敗：${err && err.message ? err.message : err}`; }
  }

  async function handleConfirmImport() {
    if (!isAdmin() || !pendingImport || !pendingImport.rows.length) return;
    if (typeof WP.importProposedYear !== "function") return alert("尚未載入匯入模組（proposed_core.js）。");
    const ok = document.getElementById("propBtnConfirmImport");
    if (ok) { ok.disabled = true; ok.textContent = "寫入中..."; }
    try {
      const { year, rows } = pendingImport;
      await WP.importProposedYear(year, rows);
      closeImportModal();
      alert(`已成功匯入 ${year} 年度會前提報清冊（共 ${rows.length} 筆）。`);
    } catch (err) { alert(`匯入失敗：${err && err.message ? err.message : err}`); if (ok) { ok.disabled = false; ok.textContent = "確認覆蓋匯入"; } }
  }

  function setProposedTabActive(active) {
    const view = document.getElementById("viewProposed"), btn = document.getElementById("mainTabProposed"), badge = document.getElementById("navBadgeProposed");
    if (view) view.classList.toggle("hidden", !active);
    if (btn) {
      btn.classList.toggle("is-tab-active", active); btn.classList.toggle("text-[#1D3557]/75", !active);
      btn.classList.toggle("hover:text-[#1D3557]", !active); btn.setAttribute("aria-current", active ? "page" : "false");
    }
    if (badge) { badge.classList.toggle("is-tab-badge-active", active); if (!active) { badge.classList.remove("bg-[#ED6D35]", "text-white"); badge.classList.add("bg-[#1D3557]/12", "text-[#1D3557]"); } }
  }

  function activateProposedTab() {
    try { currentMainTab = "proposed"; } catch (_) {}
    OTHER_TABS.forEach(([btnId, viewId, badgeId]) => {
      document.getElementById(viewId)?.classList.add("hidden");
      const btn = document.getElementById(btnId), badge = badgeId ? document.getElementById(badgeId) : null;
      if (btn) { btn.classList.remove("is-tab-active", "bg-[#1D3557]", "text-white", "shadow-xs"); btn.classList.add("text-[#1D3557]/75", "hover:text-[#1D3557]"); btn.setAttribute("aria-current", "false"); }
      if (badge) { badge.classList.remove("is-tab-badge-active", "bg-[#ED6D35]", "text-white"); badge.classList.add("bg-[#1D3557]/12", "text-[#1D3557]"); }
    });
    document.getElementById("kpiSection")?.classList.add("hidden");
    if (typeof syncHistoryKpiToggleState === "function") syncHistoryKpiToggleState(false);
    setProposedTabActive(true);
    if (document.body) document.body.dataset.activeTab = "proposed";
    renderProposedView();
    const st = getState();
    const syncFn = WP.syncProposedFromBackend || WP.loadProposedData;
    if (!hasRequestedLoad && !st.rows.length && !st.loading && typeof syncFn === "function") { hasRequestedLoad = true; syncFn(false); }
  }

  function wrapIntegrations() {
    if (typeof window.switchMainTab === "function" && !window.switchMainTab.__v16ProposedWrapped) {
      const origSwitch = window.switchMainTab;
      const wrapped = function (tab) { if (tab === "proposed") return activateProposedTab(); setProposedTabActive(false); return origSwitch.apply(this, arguments); };
      wrapped.__v16ProposedWrapped = true; window.switchMainTab = wrapped;
    }
    if (typeof window.syncV2AuthUI === "function" && !window.syncV2AuthUI.__v16ProposedWrapped) {
      const origAuth = window.syncV2AuthUI;
      const wrappedAuth = function () {
        const res = origAuth.apply(this, arguments), view = document.getElementById("viewProposed");
        if (view && (view.dataset.rendered === "1" || !view.classList.contains("hidden"))) renderProposedView();
        return res;
      };
      wrappedAuth.__v16ProposedWrapped = true; window.syncV2AuthUI = wrappedAuth;
    }
    if (typeof window.reloadAllV2Data === "function" && !window.reloadAllV2Data.__v16ProposedWrapped) {
      const origReload = window.reloadAllV2Data;
      const wrappedReload = function (force) {
        const res = origReload.apply(this, arguments);
        const syncFn = WP.syncProposedFromBackend || WP.loadProposedData;
        if (typeof syncFn === "function") { hasRequestedLoad = true; syncFn(Boolean(force)); }
        return res;
      };
      wrappedReload.__v16ProposedWrapped = true; window.reloadAllV2Data = wrappedReload;
    }
  }

  function bootProposedSync() {
    wrapIntegrations();
    const st = getState(), syncFn = WP.syncProposedFromBackend || WP.loadProposedData;
    if (!hasRequestedLoad && !st.rows.length && !st.loading && typeof syncFn === "function") {
      hasRequestedLoad = true;
      syncFn(false);
    }
  }

  WP.isAdmin = isAdmin; WP.renderProposedView = renderProposedView; WP.openImportModal = openImportModal; WP.closeImportModal = closeImportModal;
  wrapIntegrations();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bootProposedSync);
  else setTimeout(bootProposedSync, 0);
})();
