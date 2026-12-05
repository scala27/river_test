/**
 * 治水雲庫 V2.17 — 行動端折疊篩選器、表格轉卡片流、圖表適配與 SW 註冊
 * 嚴格桌面零侵入（僅 max-width: 768px 啟用）；暴露 window.WraMobileHelper
 */
(function () {
  "use strict";

  const TABS = [
    { id: "viewProposed", title: "會前提報", findFilter: (v) => v.querySelector(".prop-toolbar") },
    { id: "viewApproval", title: "年度核定", findFilter: (v) => v.querySelector("#appFilterMount, #selAppNature")?.closest("#viewApproval > div") || null },
    { id: "viewProgress", title: "進度管考", findFilter: (v) => v.querySelector("#selProgPhase")?.closest("#viewProgress > div") || null },
    { id: "viewBudget", title: "經費登載", findFilter: (v) => v.querySelector(".bud-filterbar") },
    { id: "viewEcology", title: "生態檢核", findFilter: (v) => v.querySelector("#selEcoPeriod")?.closest("#ecoListWorkspace > div") || null },
    { id: "viewHistory", title: "歷年總庫", findFilter: (v) => v.querySelector("#globalFilterBar") }
  ];

  const mq = window.matchMedia("(max-width: 768px)");
  const drawerOpen = {};
  let propChartVisible = false;
  let observer = null;
  let debounceTimer = null;
  let isMutating = false;

  const isMobile = () => mq.matches;
  const clean = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();
  const esc = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const hasVal = (v) => { const s = clean(v); return Boolean(s && s !== "-" && s !== "—"); };

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    const reg = () => navigator.serviceWorker.register("./sw.js").catch(() => {});
    if (document.readyState === "complete") reg();
    else window.addEventListener("load", reg, { once: true });
  }

  function countActiveFilters(filterEl) {
    if (!filterEl) return 0;
    let cnt = 0;
    filterEl.querySelectorAll("select").forEach((s) => {
      const v = String(s.value || "").trim();
      if (v && v !== "ALL" && v !== "RECENT_110_PLUS" && v !== "CONTROLLED" && v !== "ACTIVE_UNSETTLED") cnt += 1;
    });
    filterEl.querySelectorAll("input[type='text'], input[type='search']").forEach((i) => { if (clean(i.value)) cnt += 1; });
    filterEl.querySelectorAll(".appr-ms-btn.is-filtered, .prop-ms-btn.is-filtered").forEach(() => { cnt += 1; });
    filterEl.querySelectorAll("input[type='checkbox']").forEach((c) => {
      if (c.id !== "chkAll" && !c.closest(".appr-ms-panel, .prop-ms-panel") && c.checked) cnt += 1;
    });
    return cnt;
  }

  function buildColMap(table) {
    const thead = table.querySelector("thead");
    const rows = thead ? thead.querySelectorAll("tr") : [];
    const ths = rows.length ? Array.from(rows[rows.length - 1].querySelectorAll("th")) : [];
    const m = { year: -1, branch: -1, name: -1, location: -1, budget: -1, spend: -1, status: -1, concern: -1, note: -1, code: -1, vendor: -1, budgetLabel: "經費", spendLabel: "" };
    const stripParen = (s) => s.replace(/[（(][^（）()]*[）)]/g, "").trim();
    ths.forEach((th, i) => {
      const t = clean(th.textContent);
      if (!t) return;
      if (m.year < 0 && /年度|期別/.test(t)) m.year = i;
      if (m.branch < 0 && /分署|單位/.test(t)) m.branch = i;
      if (m.name < 0 && /案件名稱|案名|計畫名稱|工程名稱/.test(t)) m.name = i;
      if (m.location < 0 && /縣市|溪別|水系|地點|鄉鎮/.test(t) && i !== m.name) m.location = i;
      if (m.budget < 0 && /提報經費|核定經費|預算金額|總經費/.test(t)) { m.budget = i; m.budgetLabel = stripParen(t) || "經費"; }
      else if (m.spend < 0 && /可支用|決算|執行經費|決標金額|合計|小計/.test(t)) { m.spend = i; m.spendLabel = stripParen(t) || "可支用"; }
      if (m.status < 0 && /比對狀態|執行狀態|辦理情形|登帳狀態|狀態|階段|進度/.test(t)) m.status = i;
      if (m.concern < 0 && /地方關切|關切/.test(t)) m.concern = i;
      if (m.note < 0 && /備註|說明/.test(t)) m.note = i;
      if (m.code < 0 && /工程編號|編號/.test(t)) m.code = i;
      if (m.vendor < 0 && /執行廠商|廠商/.test(t)) m.vendor = i;
    });
    return m;
  }

  function readCell(td) {
    if (!td) return { full: "", main: "", sub: "" };
    const mainEl = td.querySelector(".prop-cell-main, .bud-name, .font-bold");
    const subEl = td.querySelector(".prop-cell-sub, .bud-code, .text-\\[11px\\]");
    const full = clean(td.textContent);
    const main = mainEl ? clean(mainEl.textContent) : full;
    const sub = subEl ? clean(subEl.textContent) : "";
    return { full, main, sub: sub === main ? "" : sub };
  }

  function parseRowData(tr, m) {
    const tds = Array.from(tr.children).filter((el) => el.tagName === "TD" && !el.classList.contains("mob-card-shell"));
    if (!tds.length || (tds.length === 1 && Number(tds[0].getAttribute("colspan") || 1) > 1)) return null;
    const pick = (i) => (i >= 0 && i < tds.length ? readCell(tds[i]) : { full: "", main: "", sub: "" });

    const yc = pick(m.year), bc = pick(m.branch), nc = pick(m.name), lc = pick(m.location);
    const bud = pick(m.budget), spd = pick(m.spend), st = pick(m.status), nt = pick(m.note), cc = pick(m.concern);
    const branch = (m.branch >= 0 ? bc.full : "") || yc.sub || "-";
    let note = nt.main || nt.full;
    let localConcern = m.concern >= 0 && m.concern !== m.note ? cc.full : nt.sub;
    if (m.concern === m.note) { note = nt.main; localConcern = nt.sub; }

    return {
      tds,
      year: yc.main || yc.full || "-",
      branch,
      status: st.main || st.full || "",
      name: nc.main || nc.full || pick(0).full || "未命名案件",
      location: lc.full || nc.sub || pick(m.code).full || pick(m.vendor).full || "",
      budgetLabel: m.budgetLabel || "經費",
      budgetText: bud.main || bud.full || "",
      spendLabel: m.spendLabel || "",
      spendText: spd.main || spd.full || "",
      localConcern: localConcern || "",
      note: note || ""
    };
  }

  function buildCardHtml(d) {
    const stHtml = hasVal(d.status) ? `<span class="mob-card-status">${esc(d.status)}</span>` : "";
    const subHtml = hasVal(d.location) ? `<div class="mob-card-sub">${esc(d.location)}</div>` : "";
    const leftM = hasVal(d.budgetText) ? `<span>${esc(d.budgetLabel)} <strong>${esc(d.budgetText)}</strong> 千元</span>` : `<span>${esc(d.budgetLabel)} -</span>`;
    const rightM = d.spendLabel && hasVal(d.spendText) ? `<span>${esc(d.spendLabel)} <strong>${esc(d.spendText)}</strong> 千元</span>` : "";
    const cHtml = hasVal(d.localConcern) ? `<div class="mob-drawer-item"><strong>地方關切：</strong>${esc(d.localConcern)}</div>` : "";
    const nHtml = hasVal(d.note) && clean(d.note) !== clean(d.localConcern) ? `<div class="mob-drawer-item"><strong>備註：</strong>${esc(d.note)}</div>` : "";
    const empty = !cHtml && !nHtml ? `<div class="mob-drawer-item">無額外備註或關切事項</div>` : "";

    return `<div class="mob-card-top"><span>${esc(d.year)}｜${esc(d.branch)}</span>${stHtml}</div>` +
      `<div class="mob-card-title">${esc(d.name)}</div>${subHtml}` +
      `<div class="mob-card-money">${leftM}${rightM}</div>` +
      `<div class="mob-card-drawer">${cHtml}${nHtml}${empty}<button type="button" class="mob-card-copy-btn">複製 LINE 摘要</button></div>`;
  }

  function enhanceTable(table) {
    if (!table || table.classList.contains("prop-alloc-table") || table.closest("#viewCounty, #viewBranch")) return [];
    const tbody = table.querySelector("tbody");
    if (!tbody) return [];
    const colMap = buildColMap(table);
    const cards = [];

    Array.from(tbody.children).forEach((tr) => {
      if (tr.tagName !== "TR") return;
      const data = parseRowData(tr, colMap);
      if (!data) return;
      cards.push(data);

      const sig = `${data.year}|${data.branch}|${data.name}|${data.budgetText}|${data.spendText}|${data.status}|${data.localConcern}|${data.note}`;
      let shell = tr.querySelector(":scope > td.mob-card-shell");
      if (shell && tr.dataset.mobSig === sig) return;

      data.tds.forEach((td) => td.classList.add("mob-orig-td"));
      tr.classList.add("mob-enhanced-row");
      tr.dataset.mobSig = sig;
      if (!shell) {
        shell = document.createElement("td");
        shell.className = "mob-card-shell";
        shell.setAttribute("colspan", "99");
        tr.appendChild(shell);
      }
      shell.innerHTML = buildCardHtml(data);
      shell._mobCardData = data;

      if (!shell.dataset.mobClickBound) {
        shell.dataset.mobClickBound = "1";
        shell.addEventListener("click", (e) => {
          if (e.target.closest(".mob-card-copy-btn")) {
            e.stopPropagation();
            const LC = window.WraMobileLineCopy;
            if (LC && shell._mobCardData) LC.copyText(LC.formatSingleCaseSummary(shell._mobCardData), "已複製單案 LINE 摘要");
            return;
          }
          e.stopPropagation();
          tr.classList.toggle("is-expanded");
        });
      }
    });
    return cards;
  }

  function extractTableCards(viewEl) {
    if (!viewEl) return [];
    const all = [];
    viewEl.querySelectorAll("table").forEach((tbl) => {
      if (tbl.classList.contains("prop-alloc-table") || tbl.closest("#viewCounty, #viewBranch")) return;
      const tbody = tbl.querySelector("tbody");
      if (!tbody) return;
      const colMap = buildColMap(tbl);
      Array.from(tbody.children).forEach((tr) => {
        if (tr.tagName !== "TR") return;
        const shell = tr.querySelector(":scope > td.mob-card-shell");
        if (shell && shell._mobCardData) { all.push(shell._mobCardData); return; }
        const parsed = parseRowData(tr, colMap);
        if (parsed) all.push(parsed);
      });
    });
    return all;
  }

  function syncFilterBar(tab, viewEl) {
    const filterEl = tab.findFilter(viewEl);
    if (!filterEl || !filterEl.parentNode) return;
    const isOpen = Boolean(drawerOpen[tab.id]);

    filterEl.classList.add("mob-filter-drawer");
    filterEl.classList.toggle("is-collapsed", !isOpen);

    let bar = filterEl.previousElementSibling;
    if (!bar || !bar.classList.contains("mob-bar") || bar.dataset.mobTab !== tab.id) {
      bar = document.createElement("div");
      bar.className = "mob-bar";
      bar.dataset.mobTab = tab.id;
      bar.innerHTML = `<button type="button" class="mob-filter-toggle"></button><button type="button" class="mob-line-batch-btn">複製 LINE 彙整</button>`;
      filterEl.parentNode.insertBefore(bar, filterEl);

      bar.querySelector(".mob-filter-toggle").addEventListener("click", () => {
        drawerOpen[tab.id] = !drawerOpen[tab.id];
        syncFilterBar(tab, viewEl);
      });
      bar.querySelector(".mob-line-batch-btn").addEventListener("click", () => {
        const LC = window.WraMobileLineCopy;
        if (!LC) return;
        LC.copyText(LC.formatBatchSummary(tab.title, extractTableCards(viewEl)), `已複製「${tab.title}」LINE 彙整`);
      });
    }

    const cnt = countActiveFilters(filterEl);
    const btn = bar.querySelector(".mob-filter-toggle");
    if (btn) {
      btn.classList.toggle("is-open", isOpen);
      btn.textContent = isOpen ? `收合篩選 (已選 ${cnt} 項) ▴` : `篩選條件 (已選 ${cnt} 項) ▾`;
    }
    if (!filterEl.dataset.mobFilterBound) {
      filterEl.dataset.mobFilterBound = "1";
      const onUpd = () => { if (isMobile()) syncFilterBar(tab, viewEl); };
      filterEl.addEventListener("change", onUpd);
      filterEl.addEventListener("input", onUpd);
    }
  }

  function redrawProposedChart(viewEl) {
    const WC = window.WraProposedCharts, WP = window.WraProposed, WF = window.WraProposedFilter;
    if (!WC || typeof WC.drawActiveChart !== "function" || !WP || !WP.state) return;
    const st = WP.state, allRows = Array.isArray(st.rows) ? st.rows : [], yr = st.activeYear || "";
    const yearRows = yr ? allRows.filter((r) => String(r.year || "").trim() === yr) : allRows;
    const enriched = typeof WP.compareProposedRows === "function" ? (WP.compareProposedRows(yearRows, yr).enrichedRows || yearRows) : yearRows;
    const filtered = (WF && typeof WF.filterRows === "function") ? WF.filterRows(enriched) : enriched;
    requestAnimationFrame(() => WC.drawActiveChart(viewEl, filtered, yr));
  }

  function syncProposedChartLayout(viewEl) {
    const layout = viewEl.querySelector(".prop-dual-layout");
    if (!layout || !layout.parentNode) return;
    const leftBox = layout.querySelector(".prop-dual-left");
    const rightBox = layout.querySelector(".prop-dual-right");

    let btn = layout.previousElementSibling;
    if (!btn || !btn.classList.contains("mob-chart-toggle-btn")) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mob-chart-toggle-btn";
      layout.parentNode.insertBefore(btn, layout);
      btn.addEventListener("click", () => {
        propChartVisible = !propChartVisible;
        syncProposedChartLayout(viewEl);
        if (propChartVisible) redrawProposedChart(viewEl);
      });
    }

    btn.textContent = propChartVisible ? "返回數據排行表" : "切換圖表檢視";
    if (leftBox) leftBox.classList.toggle("mob-chart-box-hidden", propChartVisible);
    if (rightBox) rightBox.classList.toggle("mob-chart-box-hidden", !propChartVisible);
  }

  function refresh() {
    if (!isMobile()) { teardown(); return; }
    if (isMutating) return;
    isMutating = true;
    try {
      TABS.forEach((tab) => {
        const viewEl = document.getElementById(tab.id);
        if (!viewEl) return;
        syncFilterBar(tab, viewEl);
        viewEl.querySelectorAll("table").forEach((tbl) => enhanceTable(tbl));
        if (tab.id === "viewProposed") syncProposedChartLayout(viewEl);
      });
    } finally { isMutating = false; }
  }

  function teardown() {
    if (isMutating) return;
    isMutating = true;
    try {
      document.querySelectorAll(".mob-bar, .mob-chart-toggle-btn, td.mob-card-shell").forEach((el) => el.remove());
      document.querySelectorAll(".mob-filter-drawer").forEach((el) => el.classList.remove("mob-filter-drawer", "is-collapsed"));
      document.querySelectorAll(".mob-chart-box-hidden").forEach((el) => el.classList.remove("mob-chart-box-hidden"));
      document.querySelectorAll(".mob-orig-td").forEach((el) => el.classList.remove("mob-orig-td"));
      document.querySelectorAll(".mob-enhanced-row").forEach((el) => { el.classList.remove("mob-enhanced-row", "is-expanded"); delete el.dataset.mobSig; });
    } finally { isMutating = false; }
  }

  function scheduleRefresh() {
    if (isMutating) return;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => (isMobile() ? refresh() : teardown()), 80);
  }

  function init() {
    registerServiceWorker();
    const onChange = () => (isMobile() ? refresh() : teardown());
    if (typeof mq.addEventListener === "function") mq.addEventListener("change", onChange);
    else if (typeof mq.addListener === "function") mq.addListener(onChange);

    if (observer) observer.disconnect();
    observer = new MutationObserver(scheduleRefresh);
    TABS.forEach((tab) => { const el = document.getElementById(tab.id); if (el) observer.observe(el, { childList: true, subtree: true }); });
    if (isMobile()) refresh();
  }

  window.WraMobileHelper = { init, refresh, teardown, isMobile, extractTableCards };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else setTimeout(init, 0);
})();
