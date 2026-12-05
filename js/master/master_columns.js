/**
 * 《治水雲庫 V2.14》⑤ 歷年總庫 — 自訂欄位定義、狀態管理與浮動設定面板
 * 掛載命名空間：window.WraMasterV14
 */
(function (global) {
  "use strict";

  const STORAGE_KEY = "wra_master_cols_v214";
  const SCHEMA_VERSION = 1;
  const ns = (global.WraMasterV14 = global.WraMasterV14 || {});

  function cleanVal(val) {
    const s = typeof normalizeText === "function" ? normalizeText(val) : String(val || "").trim();
    return s && s !== "-" ? s : "";
  }
  function esc(str) {
    if (typeof escapeHtmlAttr === "function") return escapeHtmlAttr(str);
    return String(str || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function fmtNum(val) {
    return typeof formatIntThousand === "function" ? formatIntThousand(val) : Math.round(Number(val) || 0).toLocaleString();
  }
  function readQtyVal(r, keys) {
    for (let i = 0; i < keys.length; i++) {
      const raw = r[keys[i]];
      if (raw !== undefined && raw !== null && String(raw).trim() !== "" && String(raw).trim() !== "-") {
        const n = Number(String(raw).replace(/,/g, ""));
        return Number.isFinite(n) ? n : String(raw).trim();
      }
    }
    return null;
  }
  function makeQtyCol(key, label, width, sortField, keys) {
    return {
      key, label, locked: false, defaultVisible: false, align: "right", width, sortField,
      renderCell(r) {
        const v = readQtyVal(r, keys);
        if (v === null) return `<div class="master-num-cell text-slate-400">-</div>`;
        return typeof v === "number"
          ? `<div class="master-num-cell">${v.toLocaleString()}</div>`
          : `<div class="master-num-cell truncate" title="${esc(v)}">${esc(v)}</div>`;
      },
      exportValue(r) { const v = readQtyVal(r, keys); return v === null ? "" : v; }
    };
  }
  function makeCollapsibleCol(key, label, align, width, sortField, fieldKeys, threshold, center) {
    return {
      key, label, locked: false, defaultVisible: false, align, width, sortField,
      renderCell(r) {
        const raw = fieldKeys.map(k => r[k]).find(v => v !== undefined && v !== null && String(v).trim() !== "") || "";
        return typeof renderCollapsibleCell === "function" ? renderCollapsibleCell(raw, threshold, center) : esc(cleanVal(raw) || "-");
      },
      exportValue(r) {
        const raw = fieldKeys.map(k => r[k]).find(v => v !== undefined && v !== null && String(v).trim() !== "") || "";
        return cleanVal(raw);
      }
    };
  }
  function getCaseStage(r) {
    const direct = cleanVal(r["階段"] || r["核定梯次"] || "");
    if (direct) return direct;
    return typeof ns.getCaseStageFromActive === "function" ? cleanVal(ns.getCaseStageFromActive(r)) : "";
  }
  function getNatureText(r) {
    const raw = r["附表"] || r["性質"] || "";
    const txt = typeof formatAppendixToNature === "function" ? formatAppendixToNature(raw) : cleanVal(raw);
    return txt && txt !== "-" ? txt : "";
  }
  function getLocSubText(r) {
    const county = cleanVal(r["縣市"]);
    const stream = cleanVal(r["溪別"]); // 嚴格讀取 r["溪別"]，絕不誤抓 r["水系"]
    if (county && stream) return `${county} · ${stream}`;
    return county || stream || "";
  }
  function getSettlementSafe(r) {
    if (typeof ns.getSettlementInfo === "function") {
      const info = ns.getSettlementInfo(r);
      if (info) return info;
    }
    return { amountK: null, displayText: "-", tooltip: "尚無決算資料", hasSettlement: false };
  }
  function renderEngCodeCell(r) {
    const codes = String(r["工程編號"] || "").split(/[\r\n、,;；／]+/).map(s => s.trim()).filter(s => s && s !== "-");
    if (!codes.length) return `<div class="w-full text-center text-slate-400">-</div>`;
    const main = esc(codes[0]);
    if (codes.length === 1) return `<div class="w-full truncate font-mono text-[11px]" title="${main}">${main}</div>`;
    const listHtml = codes.map(c => `<div class="truncate font-mono" title="${esc(c)}">${esc(c)}</div>`).join("");
    return `<div class="w-full"><div class="flex items-center gap-1 min-w-0"><span class="truncate font-mono text-[11px] flex-1" title="${esc(codes.join("、"))}">${main}</span><button type="button" class="master-code-toggle shrink-0" onclick="toggleMasterCodeList(this)" title="檢視全部 ${codes.length} 筆工程編號">+${codes.length - 1} ▾</button></div><div class="master-code-list hidden">${listHtml}</div></div>`;
  }

  const COLUMN_DEFS = [
    {
      key: "year_phase", label: "年度／階段", locked: true, defaultVisible: true, align: "center", width: 78, sortField: "年度",
      renderCell(r) {
        const yr = esc(cleanVal(r["年度"]) || "-");
        const st = esc(getCaseStage(r));
        return `<div class="master-cell-main">${yr}</div>${st ? `<div class="master-cell-sub">${st}</div>` : ""}`;
      },
      exportValue(r) { const yr = cleanVal(r["年度"]); const st = getCaseStage(r); return st ? `${yr} / ${st}` : yr; }
    },
    {
      key: "nature_cat", label: "性質／類別", locked: false, defaultVisible: true, align: "center", width: 98, sortField: "類別",
      renderCell(r) {
        const n = esc(getNatureText(r) || "-");
        const c = esc(cleanVal(r["類別"]));
        return `<div class="master-cell-main truncate" title="${n}">${n}</div>${c ? `<div class="master-cell-sub truncate" title="${c}">${c}</div>` : ""}`;
      },
      exportValue(r) { const n = getNatureText(r); const c = cleanVal(r["類別"]); return c ? `${n} / ${c}` : n; }
    },
    {
      key: "branch", label: "分署別", locked: false, defaultVisible: true, align: "center", width: 66, sortField: "分署",
      renderCell(r) { return `<div class="master-cell-main text-center">${esc(cleanVal(r["分署"]) || "-")}</div>`; },
      exportValue(r) { return cleanVal(r["分署"]); }
    },
    {
      key: "name_loc", label: "案件名稱／縣市·溪別", locked: true, defaultVisible: true, align: "left", width: 320, sortField: "案件名稱",
      renderCell(r) {
        const name = esc(cleanVal(r["案件名稱"]) || "-");
        const loc = esc(getLocSubText(r));
        return `<div class="master-cell-main truncate" title="${name}">${name}</div>${loc ? `<div class="master-cell-sub truncate" title="${loc}">${loc}</div>` : ""}`;
      },
      exportValue(r) { const name = cleanVal(r["案件名稱"]); const loc = getLocSubText(r); return loc ? `${name}（${loc}）` : name; }
    },
    {
      key: "approved_budget", label: "核定經費", locked: false, defaultVisible: true, align: "right", width: 96, sortField: "核定經費_千元",
      renderCell(r) { return `<div class="master-num-cell">${fmtNum(r["核定經費_千元"])}</div>`; },
      exportValue(r) { return Math.round(Number(r["核定經費_千元"]) || 0); }
    },
    {
      key: "settlement_budget", label: "決算經費", locked: false, defaultVisible: true, align: "right", width: 96, sortField: "settlement_budget",
      renderCell(r) {
        const info = getSettlementSafe(r);
        const cls = info.hasSettlement ? "master-num-cell master-settle-has" : "master-num-cell master-settle-none";
        const tip = esc(info.tooltip || (info.hasSettlement ? "來源：案件經費登載" : "尚無決算資料"));
        const txt = info.hasSettlement ? esc(info.displayText || fmtNum(info.amountK)) : "-";
        return `<div class="${cls}" title="${tip}">${txt}</div>`;
      },
      exportValue(r) { const info = getSettlementSafe(r); return info.hasSettlement ? info.amountK : ""; }
    },
    {
      key: "eng_code", label: "工程編號", locked: true, defaultVisible: true, align: "left", width: 158, sortField: "工程編號",
      renderCell(r) { return renderEngCodeCell(r); },
      exportValue(r) { return cleanVal(r["工程編號"]); }
    },
    {
      key: "usable_budget", label: "可支用經費", locked: false, defaultVisible: false, align: "right", width: 96, sortField: "可支用經費_千元",
      renderCell(r) { return `<div class="master-num-cell">${fmtNum(r["可支用經費_千元"])}</div>`; },
      exportValue(r) { return Math.round(Number(r["可支用經費_千元"]) || 0); }
    },
    makeCollapsibleCol("remark", "備註資訊", "left", 140, "備註資訊", ["備註資訊"], 14, false),
    {
      key: "concern", label: "地方關切", locked: false, defaultVisible: false, align: "center", width: 118, sortField: "地方關切",
      renderCell(r) { return typeof renderConcernCell === "function" ? renderConcernCell(r["地方關切"]) : esc(cleanVal(r["地方關切"]) || "-"); },
      exportValue(r) { return cleanVal(r["地方關切"]); }
    },
    makeCollapsibleCol("water_system", "水系", "center", 90, "水系", ["水系"], 6, true),
    makeCollapsibleCol("town", "鄉鎮", "center", 86, "鄉鎮", ["鄉鎮"], 5, true),
    makeQtyCol("levee_m", "堤防(m)", 84, "堤防_m", ["堤防_m", "堤防(m)", "堤防"]),
    makeQtyCol("revet_m", "護岸(m)", 84, "護岸_m", ["護岸_m", "護岸(m)", "護岸"]),
    makeQtyCol("gate_cnt", "水門(座)", 84, "水門_座", ["水門_座", "水門(座)", "水門"]),
    makeQtyCol("road_m2", "水防道路(m²)", 100, "水防道路_m2", ["水防道路_m2", "水防道路(m²)", "水防道路(m2)", "水防道路"]),
    makeCollapsibleCol("other_struct", "其他結構", "left", 120, "其他結構", ["其他結構", "其他構造物"], 10, false)
  ];

  const DEF_MAP = Object.create(null);
  COLUMN_DEFS.forEach(c => { DEF_MAP[c.key] = c; });

  function buildDefaultState() {
    const visible = {};
    COLUMN_DEFS.forEach(c => { visible[c.key] = c.locked ? true : Boolean(c.defaultVisible); });
    return { version: SCHEMA_VERSION, order: COLUMN_DEFS.map(c => c.key), visible };
  }

  function loadState() {
    const fallback = buildDefaultState();
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== SCHEMA_VERSION || !Array.isArray(parsed.order)) return fallback;
      const savedVis = parsed.visible && typeof parsed.visible === "object" ? parsed.visible : {};
      const order = [];
      const seen = Object.create(null);
      parsed.order.forEach(k => { if (DEF_MAP[k] && !seen[k]) { seen[k] = true; order.push(k); } });
      const visible = {};
      order.forEach(k => {
        const def = DEF_MAP[k];
        visible[k] = def.locked ? true : (k in savedVis ? Boolean(savedVis[k]) : Boolean(def.defaultVisible));
      });
      // 未來新增欄位：自動附加於尾端並預設展開
      COLUMN_DEFS.forEach(def => { if (!seen[def.key]) { order.push(def.key); visible[def.key] = true; } });
      return { version: SCHEMA_VERSION, order, visible };
    } catch (e) {
      return fallback;
    }
  }

  function saveState() {
    try {
      const safeVis = {};
      state.order.forEach(k => { const def = DEF_MAP[k]; if (def) safeVis[k] = def.locked ? true : Boolean(state.visible[k]); });
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: SCHEMA_VERSION, order: state.order.slice(), visible: safeVis }));
    } catch (e) { /* 忽略隱私模式或配額錯誤 */ }
  }

  let state = loadState();
  let popoverBound = false;

  function getActiveColumns() {
    const onlyConcern = Boolean(document.getElementById("chkOnlyConcern")?.checked);
    const active = [];
    state.order.forEach(k => {
      const def = DEF_MAP[k];
      if (!def) return;
      if (def.locked || Boolean(state.visible[k]) || (onlyConcern && k === "concern")) active.push(def);
    });
    return active;
  }

  function toggleColumnVisible(key) {
    const def = DEF_MAP[key];
    if (!def || def.locked) return;
    state.visible[key] = !state.visible[key];
    saveState();
    renderColumnPopover();
    if (typeof global.renderDetailTable === "function") global.renderDetailTable();
  }

  function moveColumnOrder(key, delta) {
    const idx = state.order.indexOf(key);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= state.order.length) return;
    const tmp = state.order[idx];
    state.order[idx] = state.order[target];
    state.order[target] = tmp;
    saveState();
    renderColumnPopover();
    if (typeof global.renderDetailTable === "function") global.renderDetailTable();
  }

  function resetColumns() {
    state = buildDefaultState();
    try { global.localStorage.removeItem(STORAGE_KEY); } catch (e) {}
    if (typeof global.resetDetailColumnWidths === "function") global.resetDetailColumnWidths();
    renderColumnPopover();
    if (typeof global.renderDetailTable === "function") global.renderDetailTable();
  }

  function renderColumnPopover() {
    const pop = document.getElementById("masterColPopover");
    if (!pop) return;
    const onlyConcern = Boolean(document.getElementById("chkOnlyConcern")?.checked);
    const rowsHtml = state.order.map((k, idx) => {
      const def = DEF_MAP[k];
      if (!def) return "";
      const checked = def.locked || Boolean(state.visible[k]);
      const badge = def.locked
        ? `<span class="master-col-lock" title="固定顯示欄位">鎖定</span>`
        : (!checked && onlyConcern && k === "concern" ? `<span class="master-col-lock" title="篩選地方關切時暫時展開">暫展</span>` : "");
      return `<div class="master-col-item"><label><input type="checkbox" ${checked ? "checked" : ""} ${def.locked ? "disabled" : ""} onchange="WraMasterV14.toggleColumnVisible('${k}')" /><span class="truncate">${esc(def.label)}</span>${badge}</label><div class="flex items-center gap-1 shrink-0"><button type="button" class="master-col-move" ${idx === 0 ? "disabled" : ""} onclick="WraMasterV14.moveColumnOrder('${k}', -1)" title="上移">↑</button><button type="button" class="master-col-move" ${idx === state.order.length - 1 ? "disabled" : ""} onclick="WraMasterV14.moveColumnOrder('${k}', 1)" title="下移">↓</button></div></div>`;
    }).join("");

    pop.innerHTML = `<div class="master-col-popover-hd"><span>欄位顯示與排序</span><button type="button" onclick="WraMasterV14.closeColumnPopover()" aria-label="關閉">✕</button></div><div class="master-col-popover-body">${rowsHtml}</div><div class="master-col-popover-ft"><button type="button" class="master-col-reset-btn" onclick="WraMasterV14.resetColumns()">恢復預設配置</button></div>`;
  }

  function closeColumnPopover() {
    document.getElementById("masterColPopover")?.classList.add("hidden");
    document.getElementById("btnMasterColConfig")?.setAttribute("aria-expanded", "false");
  }

  function toggleColumnPopover(e) {
    if (e && typeof e.stopPropagation === "function") e.stopPropagation();
    const pop = document.getElementById("masterColPopover");
    if (!pop) return;
    const willOpen = pop.classList.contains("hidden");
    if (willOpen) {
      renderColumnPopover();
      pop.classList.remove("hidden");
      document.getElementById("btnMasterColConfig")?.setAttribute("aria-expanded", "true");
    } else {
      closeColumnPopover();
    }
  }

  function initColumnPopover() {
    if (popoverBound) return;
    popoverBound = true;
    document.addEventListener("click", (e) => {
      const pop = document.getElementById("masterColPopover");
      if (!pop || pop.classList.contains("hidden")) return;
      const anchor = pop.closest(".master-col-anchor");
      if (anchor && !anchor.contains(e.target)) closeColumnPopover();
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeColumnPopover(); });
  }

  Object.assign(ns, {
    COLUMN_DEFS, getActiveColumns, toggleColumnVisible, moveColumnOrder,
    resetColumns, renderColumnPopover, toggleColumnPopover, closeColumnPopover, initColumnPopover
  });
})(window);
