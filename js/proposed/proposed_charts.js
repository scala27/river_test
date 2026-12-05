/**
 * 治水雲庫 V2.16.6 — 第 0 站「會前提報」分配表與三子頁籤圖表控制器
 * 統一命名空間：window.WraProposedCharts（繪圖委派至 window.WraProposedChartCanvas）
 */
(function () {
  "use strict";

  const SUBTABS = [
    { key: "detail", label: "案件明細" }, { key: "county", label: "縣市經費" },
    { key: "structure", label: "經費結構" }, { key: "branch", label: "分署經費" }
  ];
  const COUNTY_ORDER = [
    "宜蘭縣", "基隆市", "臺北市", "新北市", "桃園市", "新竹縣", "新竹市",
    "苗栗縣", "臺中市", "南投縣", "彰化縣", "雲林縣", "嘉義縣", "嘉義市",
    "臺南市", "高雄市", "屏東縣", "臺東縣", "花蓮縣", "澎湖縣", "金門縣", "連江縣"
  ];
  const COUNTY_SET = new Set(COUNTY_ORDER);
  const BRANCH_MAIN = ["一分署", "二分署", "三分署", "四分署", "五分署", "六分署", "七分署", "八分署", "九分署", "十分署"];
  const OTHER_COUNTY = "未填列/跨縣市";

  const state = { activeSubTab: "detail", metricMode: "proposedBudget", leftCollapsed: false };
  let toastTimer = null;

  const escHtml = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const fmtNum = (n) => (Number.isFinite(Number(n)) ? Math.round(Number(n)).toLocaleString("zh-TW") : "0");
  const fmtYi = (thousand) => ((Number(thousand) || 0) / 100000).toFixed(2);
  const round2 = (n) => Math.round(n * 100) / 100;
  const getMetricVal = (r) => Number(state.metricMode === "estSpend" ? r.estSpend : r.proposedBudget) || 0;
  const getMetricLabel = () => (state.metricMode === "estSpend" ? "首年預估可支用" : "提報總經費需求");

  function aggregateByCounty(rows) {
    const map = new Map();
    COUNTY_ORDER.forEach((c) => map.set(c, { label: c, count: 0, amountThousand: 0 }));
    map.set(OTHER_COUNTY, { label: OTHER_COUNTY, count: 0, amountThousand: 0 });
    let totalAmt = 0;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i], val = getMetricVal(r);
      totalAmt += val;
      const norm = String(r.city || "").trim().replace(/台/g, "臺");
      const rec = map.get(COUNTY_SET.has(norm) ? norm : OTHER_COUNTY);
      rec.count += 1;
      rec.amountThousand += val;
    }
    const items = [];
    COUNTY_ORDER.forEach((c) => {
      const rec = map.get(c);
      if (rec.count > 0) items.push({ label: rec.label, count: rec.count, amountThousand: round2(rec.amountThousand) });
    });
    const other = map.get(OTHER_COUNTY);
    if (other.count > 0) items.push({ label: other.label, count: other.count, amountThousand: round2(other.amountThousand) });
    return { items, totalAmt: round2(totalAmt) };
  }

  function aggregateByBranch(rows) {
    const map = new Map();
    BRANCH_MAIN.forEach((b) => map.set(b, { label: b, count: 0, amountThousand: 0 }));
    map.set("水規分署", { label: "水規分署", count: 0, amountThousand: 0 });
    let totalAmt = 0;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i], val = getMetricVal(r);
      totalAmt += val;
      const key = String(r.branch || "").trim() || "其他單位";
      if (!map.has(key)) map.set(key, { label: key, count: 0, amountThousand: 0 });
      const rec = map.get(key);
      rec.count += 1;
      rec.amountThousand += val;
    }
    const items = BRANCH_MAIN.map((b) => {
      const rec = map.get(b);
      return { label: rec.label, count: rec.count, amountThousand: round2(rec.amountThousand) };
    });
    const wrpi = map.get("水規分署");
    if (wrpi && wrpi.count > 0) items.push({ label: wrpi.label, count: wrpi.count, amountThousand: round2(wrpi.amountThousand) });
    map.forEach((rec, key) => {
      if (!BRANCH_MAIN.includes(key) && key !== "水規分署" && rec.count > 0) {
        items.push({ label: rec.label, count: rec.count, amountThousand: round2(rec.amountThousand) });
      }
    });
    return { items, totalAmt: round2(totalAmt) };
  }

  function aggregateByKey(rows, keyFn) {
    const map = new Map();
    let totalAmt = 0;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i], key = keyFn(r), val = getMetricVal(r);
      totalAmt += val;
      if (!map.has(key)) map.set(key, { label: key, count: 0, amount: 0 });
      const rec = map.get(key);
      rec.count += 1;
      rec.amount += val;
    }
    const items = Array.from(map.values())
      .map((d) => ({ label: d.label, count: d.count, amount: round2(d.amount), pct: totalAmt > 0 ? (d.amount / totalAmt) * 100 : 0 }))
      .sort((a, b) => (b.amount - a.amount) || (b.count - a.count));
    return { items, totalAmt: round2(totalAmt) };
  }

  function renderSubTabsHtml() {
    const btns = SUBTABS.map((t) => {
      const act = state.activeSubTab === t.key;
      return `<button type="button" class="prop-subtab-btn${act ? " is-active" : ""}" data-subtab="${t.key}" role="tab" aria-selected="${act ? "true" : "false"}">${t.label}</button>`;
    }).join("");
    return `<div class="prop-subtabs" role="tablist" aria-label="會前提報檢視分頁">${btns}</div>`;
  }

  function renderAllocTableHtml(items, totalCount, totalAmt, unitHeader) {
    const body = items.map((d, idx) =>
      `<tr><td>${idx + 1}</td><td>${escHtml(d.label)}</td><td class="prop-num">${fmtNum(d.count)}</td><td class="prop-num">${fmtYi(d.amountThousand)}</td></tr>`
    ).join("");
    return `<table class="prop-alloc-table">` +
      `<thead><tr><th>順序</th><th>${escHtml(unitHeader)}</th><th class="prop-num">案件數</th><th class="prop-num">總經費(億元)</th></tr></thead>` +
      `<tbody>${body}</tbody>` +
      `<tfoot><tr><td colspan="2">【全臺合計】</td><td class="prop-num">${fmtNum(totalCount)}</td><td class="prop-num">${fmtYi(totalAmt)}</td></tr></tfoot>` +
      `</table>`;
  }

  function renderChartSectionHtml(filteredRows, targetYear) {
    const rows = Array.isArray(filteredRows) ? filteredRows : [];
    const yrTxt = targetYear ? `${escHtml(targetYear)} 年度 ` : "";
    const tabMeta = SUBTABS.find((t) => t.key === state.activeSubTab) || SUBTABS[1];
    const isDual = state.activeSubTab === "county" || state.activeSubTab === "branch";
    const toggleBtn = isDual
      ? `<button type="button" id="propBtnToggleLeft" class="prop-btn"${rows.length ? "" : " disabled"}>${state.leftCollapsed ? "展開左側表" : "收合左側表"}</button>`
      : "";

    const headHtml = `<div class="prop-chart-head">` +
      `<div class="prop-chart-title">${yrTxt}${escHtml(tabMeta.label)}分析（${getMetricLabel()}）</div>` +
      `<div class="prop-chart-tools">` +
        `<div class="prop-metric-switch" role="group" aria-label="統計金額口徑">` +
          `<button type="button" class="prop-metric-btn${state.metricMode === "proposedBudget" ? " is-active" : ""}" data-metric="proposedBudget">提報總經費需求</button>` +
          `<button type="button" class="prop-metric-btn${state.metricMode === "estSpend" ? " is-active" : ""}" data-metric="estSpend">首年預估可支用</button>` +
        `</div>` +
        toggleBtn +
        `<button type="button" id="propBtnCopyChart" class="prop-btn"${rows.length ? "" : " disabled"}>複製圖片</button>` +
        `<button type="button" id="propBtnDownloadChart" class="prop-btn prop-btn-primary"${rows.length ? "" : " disabled"}>另存 PNG</button>` +
        `<span id="propChartToast" class="prop-chart-toast" aria-live="polite"></span>` +
      `</div></div>`;

    if (!rows.length) {
      return `<div class="prop-chart-card">${headHtml}<div class="prop-empty">目前篩選條件下無可繪製之統計資料</div></div>`;
    }

    let bodyHtml = "";
    if (isDual) {
      const isCounty = state.activeSubTab === "county";
      const { items, totalAmt } = isCounty ? aggregateByCounty(rows) : aggregateByBranch(rows);
      const activeUnits = items.filter((d) => d.count > 0).length;
      const unitCol = isCounty ? "縣市別" : "分署別";
      const unitLabel = isCounty ? "縣市數" : "單位數";
      const kpiText = `合計提報: ${fmtYi(totalAmt)} 億元｜總案件數: ${fmtNum(rows.length)} 筆｜${unitLabel}: ${fmtNum(activeUnits)} 個`;

      bodyHtml = `<div class="prop-dual-layout">` +
        `<div class="prop-dual-left${state.leftCollapsed ? " is-collapsed" : ""}">${renderAllocTableHtml(items, rows.length, totalAmt, unitCol)}</div>` +
        `<div class="prop-dual-right">` +
          `<div class="prop-dual-kpi">${kpiText}</div>` +
          `<div class="prop-chart-canvas-box"><canvas id="propChartCanvas" class="prop-chart-canvas"></canvas></div>` +
        `</div></div>`;
    } else {
      bodyHtml = `<div class="prop-chart-grid-equal">` +
        `<div class="prop-chart-canvas-box"><div class="prop-chart-subtitle">性質別經費結構</div><canvas id="propChartCanvasNature" class="prop-chart-canvas"></canvas></div>` +
        `<div class="prop-chart-canvas-box"><div class="prop-chart-subtitle">8 大工程類別經費結構</div><canvas id="propChartCanvasCategory" class="prop-chart-canvas"></canvas></div>` +
        `</div>`;
    }
    return `<div class="prop-chart-card">${headHtml}${bodyHtml}</div>`;
  }

  function drawActiveChart(container, filteredRows, targetYear) {
    if (!container || state.activeSubTab === "detail") return;
    const rows = Array.isArray(filteredRows) ? filteredRows : [];
    const engine = window.WraProposedChartCanvas;
    if (!rows.length || !engine) return;

    const yr = targetYear ? `${targetYear} 年度 ` : "";
    const subDual = `口徑：${getMetricLabel()}｜共 ${fmtNum(rows.length)} 筆`;
    const subBar = `口徑：${getMetricLabel()}（單位：千元）｜篩選共 ${fmtNum(rows.length)} 件`;

    if (state.activeSubTab === "county") {
      const cv = container.querySelector("#propChartCanvas");
      if (cv) engine.drawDualChart(cv, aggregateByCounty(rows).items, { title: `${yr}各縣市會前提報經費與案件數雙圖`, subtitle: subDual });
    } else if (state.activeSubTab === "branch") {
      const cv = container.querySelector("#propChartCanvas");
      if (cv) engine.drawDualChart(cv, aggregateByBranch(rows).items, { title: `${yr}各分署會前提報經費與案件數雙圖`, subtitle: subDual });
    } else if (state.activeSubTab === "structure") {
      const cvN = container.querySelector("#propChartCanvasNature");
      const cvC = container.querySelector("#propChartCanvasCategory");
      if (cvN) {
        const { items } = aggregateByKey(rows, (r) => String(r.nature || "").trim() || "其他");
        engine.drawHorizontalBars(cvN, items, { title: `${yr}性質別經費結構`, subtitle: subBar, useMultiColor: true });
      }
      if (cvC) {
        const { items } = aggregateByKey(rows, (r) => String(r.category || "").trim() || "工程");
        engine.drawHorizontalBars(cvC, items, { title: `${yr}8 大工程類別經費結構`, subtitle: subBar, useMultiColor: true });
      }
    }
  }

  function buildExportCanvas(canvasEl) {
    let list = [];
    if (Array.isArray(canvasEl)) list = canvasEl.filter(Boolean);
    else if (canvasEl instanceof HTMLCanvasElement) list = [canvasEl];
    else {
      const root = document.getElementById("viewProposed") || document;
      list = state.activeSubTab === "structure"
        ? [root.querySelector("#propChartCanvasNature"), root.querySelector("#propChartCanvasCategory")].filter(Boolean)
        : [root.querySelector("#propChartCanvas")].filter(Boolean);
    }
    if (!list.length) return null;
    if (list.length === 1) return list[0];
    const gap = 32, out = document.createElement("canvas");
    out.width = list.reduce((s, c) => s + c.width, 0) + gap * (list.length + 1);
    out.height = Math.max(...list.map((c) => c.height)) + gap * 2;
    const ctx = out.getContext("2d");
    ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, out.width, out.height);
    let x = gap;
    list.forEach((c) => { ctx.drawImage(c, x, gap); x += c.width + gap; });
    return out;
  }

  function showToast(msg) {
    const el = document.getElementById("propChartToast");
    if (!el) return;
    el.textContent = msg;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.textContent = ""; }, 2600);
  }

  async function copyChartImage(canvasEl) {
    const target = buildExportCanvas(canvasEl);
    if (!target) return false;
    if (!navigator.clipboard || typeof navigator.clipboard.write !== "function" || typeof ClipboardItem === "undefined") {
      showToast("此瀏覽器不支援剪貼簿圖片寫入，請改用另存 PNG"); return false;
    }
    try {
      const blob = await new Promise((resolve) => target.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("無法產生圖片");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      showToast("已複製高解析圖表至剪貼簿"); return true;
    } catch (_) {
      showToast("複製失敗，請改用另存 PNG"); return false;
    }
  }

  function downloadChartPng(canvasEl, filename) {
    const target = buildExportCanvas(canvasEl);
    if (!target) return false;
    const link = document.createElement("a");
    link.href = target.toDataURL("image/png");
    link.download = filename || `治水雲庫_會前提報圖表_${state.activeSubTab}.png`;
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
    showToast("已另存 PNG 圖表"); return true;
  }

  function bindChartEvents(container, filteredRows, targetYear, onRefresh) {
    if (!container) return;
    const refresh = typeof onRefresh === "function" ? onRefresh : function () {};

    container.querySelectorAll("[data-subtab]").forEach((btn) => btn.addEventListener("click", () => {
      const tab = btn.getAttribute("data-subtab") || "detail";
      if (state.activeSubTab !== tab) { state.activeSubTab = tab; refresh(); }
    }));
    container.querySelectorAll("[data-metric]").forEach((btn) => btn.addEventListener("click", () => {
      const mode = btn.getAttribute("data-metric") || "proposedBudget";
      if (state.metricMode !== mode) { state.metricMode = mode; refresh(); }
    }));
    container.querySelector("#propBtnToggleLeft")?.addEventListener("click", () => {
      state.leftCollapsed = !state.leftCollapsed; refresh();
    });

    const getTargets = () => (state.activeSubTab === "structure"
      ? [container.querySelector("#propChartCanvasNature"), container.querySelector("#propChartCanvasCategory")].filter(Boolean)
      : container.querySelector("#propChartCanvas"));

    container.querySelector("#propBtnCopyChart")?.addEventListener("click", () => copyChartImage(getTargets()));
    container.querySelector("#propBtnDownloadChart")?.addEventListener("click", () => {
      const tabMeta = SUBTABS.find((t) => t.key === state.activeSubTab) || SUBTABS[1];
      downloadChartPng(getTargets(), `治水雲庫_${targetYear || "全部"}年度_會前提報_${tabMeta.label}_${getMetricLabel()}.png`);
    });
  }

  window.WraProposedCharts = { state, renderSubTabsHtml, renderChartSectionHtml, drawActiveChart, copyChartImage, downloadChartPng, bindChartEvents };
})();
