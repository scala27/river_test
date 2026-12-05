/**
 * 治水雲庫 V2.17.1 — ① 年度核定全維度複選狀態與過濾引擎模組
 */
(function (global) {
  "use strict";

  const BASE_EXEC_STATUSES = ["未發包", "招標中", "決標待開工", "施工中", "已完工", "已決算"];
  const EXEC_LABELS = {
    "未發包": "未發包", "招標中": "招標中", "決標待開工": "決標待開工",
    "施工中": "施工中", "已完工": "已完工", "已決算": "已決算 / 已結案", "撤案": "撤案"
  };
  const FALLBACK_NATURES = ["河川", "區排", "調適", "環境", "整建", "維修"];
  const FALLBACK_CATS = ["工程", "維修改善工程", "委託設計/監造", "用地取得", "用地先期作業", "橋梁改建/補助", "補助案件", "逕流分擔/補助"];
  const FALLBACK_BRANCHES = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "水規分署"];

  const state = {
    natures: new Set(), categories: new Set(), execStatuses: new Set(), phases: new Set(), branches: new Set()
  };

  let mountEl = null;
  let includeWithdrawnFlag = false;
  let onChangeCb = null;
  let getKeywordCb = null;
  let openDimKey = null;
  let globalBound = false;

  const DIMENSIONS = [
    {
      key: "natures", allLabel: "全部性質", shortLabel: "性質",
      getOptions: () => (typeof v2GetCurrentNaturesList === "function" ? v2GetCurrentNaturesList() : FALLBACK_NATURES),
      formatOption: (v) => String(v)
    },
    {
      key: "categories", allLabel: "全部類別", shortLabel: "類別",
      getOptions: () => (typeof v2GetCategoriesList === "function" ? v2GetCategoriesList() : FALLBACK_CATS),
      formatOption: (v) => String(v)
    },
    {
      key: "execStatuses", allLabel: "全部執行狀態", shortLabel: "執行狀態",
      getOptions: (inc) => ((inc !== undefined ? inc : includeWithdrawnFlag) ? BASE_EXEC_STATUSES.concat(["撤案"]) : BASE_EXEC_STATUSES.slice()),
      formatOption: (v) => EXEC_LABELS[v] || String(v)
    },
    {
      key: "phases", allLabel: "全部階段", shortLabel: "階段",
      getOptions: () => ["先期", "增辦"],
      formatOption: (v) => String(v)
    },
    {
      key: "branches", allLabel: "全部分署", shortLabel: "分署",
      getOptions: () => (typeof V2_BRANCH_KEYS !== "undefined" && Array.isArray(V2_BRANCH_KEYS) ? V2_BRANCH_KEYS : FALLBACK_BRANCHES),
      formatOption: (v) => (typeof v2DisplayBranch === "function" ? v2DisplayBranch(v) : String(v))
    }
  ];

  function escHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function getDimByKey(key) { return DIMENSIONS.find(d => d.key === key) || null; }

  function getValidOptions(dim, incOverride) {
    const raw = dim.getOptions(incOverride);
    return Array.isArray(raw) ? raw.map(v => String(v || "").trim()).filter(Boolean) : [];
  }

  function getMatchedCount(dim, incOverride) {
    const set = state[dim.key];
    if (!set || set.size === 0) return { matched: 0, total: 0 };
    const opts = getValidOptions(dim, incOverride);
    let matched = 0;
    for (let i = 0; i < opts.length; i++) if (set.has(opts[i])) matched++;
    return { matched, total: opts.length };
  }

  function isPartialFilter(dim, incOverride) {
    const { matched, total } = getMatchedCount(dim, incOverride);
    return total > 0 && matched > 0 && matched < total;
  }

  function getButtonLabel(dim) {
    const { matched, total } = getMatchedCount(dim);
    return (total > 0 && matched > 0 && matched < total) ? `${dim.shortLabel} (${matched})` : dim.allLabel;
  }

  function readKeyword(keyword) {
    if (keyword !== undefined) return String(keyword || "").trim();
    if (typeof getKeywordCb === "function") return String(getKeywordCb() || "").trim();
    const el = document.getElementById("txtAppKeyword");
    return el ? String(el.value || "").trim() : "";
  }

  function hasActiveFilters(keyword) {
    return readKeyword(keyword).length > 0 || DIMENSIONS.some(dim => isPartialFilter(dim));
  }

  function getContainer() {
    if (mountEl && document.contains(mountEl)) return mountEl;
    const found = document.getElementById("appFilterMount");
    if (found) mountEl = found;
    return mountEl;
  }

  function syncClearButton(keyword) {
    const box = getContainer();
    const btn = box ? box.querySelector("#btnApprClearFilters") : document.getElementById("btnApprClearFilters");
    if (btn) btn.classList.toggle("hidden", !hasActiveFilters(keyword));
  }

  function syncDimButtonUI(dimKey) {
    const box = getContainer();
    const dim = getDimByKey(dimKey);
    if (!box || !dim) return;
    const btn = box.querySelector(`[data-ms-toggle="${dimKey}"]`);
    if (!btn) return;
    btn.classList.toggle("is-filtered", isPartialFilter(dim));
    const labelEl = btn.querySelector(".appr-ms-label");
    if (labelEl) labelEl.textContent = getButtonLabel(dim);
  }

  function syncOpenPanelsUI() {
    const box = getContainer();
    if (!box) return;
    box.querySelectorAll(".appr-ms-panel").forEach(panel => {
      const key = panel.getAttribute("data-ms-panel");
      const isOpen = key === openDimKey;
      panel.classList.toggle("hidden", !isOpen);
      const btn = box.querySelector(`[data-ms-toggle="${key}"]`);
      if (btn) btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
    });
  }

  function closeAllPanels() {
    if (!openDimKey) return;
    openDimKey = null;
    syncOpenPanelsUI();
  }

  function render() {
    const box = getContainer();
    if (!box) return;
    const html = DIMENSIONS.map(dim => {
      const opts = getValidOptions(dim);
      const set = state[dim.key];
      const partial = isPartialFilter(dim);
      const isOpen = openDimKey === dim.key;
      const itemsHtml = opts.map(opt => {
        const checked = set.has(opt) ? " checked" : "";
        return `<label class="appr-ms-item"><input type="checkbox" data-ms-chk="${dim.key}" value="${escHtml(opt)}"${checked} /><span>${escHtml(dim.formatOption(opt))}</span></label>`;
      }).join("");
      return `<div class="appr-ms-wrap" data-dim="${dim.key}">`
        + `<button type="button" class="appr-ms-btn${partial ? " is-filtered" : ""}" data-ms-toggle="${dim.key}" aria-expanded="${isOpen ? "true" : "false"}">`
        + `<span class="appr-ms-label">${escHtml(getButtonLabel(dim))}</span><span class="appr-ms-caret" aria-hidden="true">&#9662;</span></button>`
        + `<div class="appr-ms-panel${isOpen ? "" : " hidden"}" data-ms-panel="${dim.key}">`
        + `<div class="appr-ms-actions"><button type="button" class="appr-ms-act-btn" data-ms-act="all" data-dim="${dim.key}">全選</button>`
        + `<button type="button" class="appr-ms-act-btn" data-ms-act="clear" data-dim="${dim.key}">清空</button></div>`
        + `<div class="appr-ms-list">${itemsHtml}</div></div></div>`;
    }).join("");
    const clearHidden = hasActiveFilters() ? "" : " hidden";
    box.innerHTML = `${html}<button type="button" id="btnApprClearFilters" class="appr-clear-btn${clearHidden}">清除篩選</button>`;
  }

  function triggerChange() {
    syncClearButton();
    if (typeof onChangeCb === "function") onChangeCb();
  }

  function handleContainerClick(e) {
    if (e.target.closest("#btnApprClearFilters")) {
      e.preventDefault();
      resetAll(document.getElementById("txtAppKeyword"));
      return;
    }
    const toggleBtn = e.target.closest("[data-ms-toggle]");
    if (toggleBtn) {
      e.preventDefault();
      const key = toggleBtn.getAttribute("data-ms-toggle");
      openDimKey = openDimKey === key ? null : key;
      syncOpenPanelsUI();
      return;
    }
    const actBtn = e.target.closest("[data-ms-act]");
    if (!actBtn) return;
    e.preventDefault();
    const act = actBtn.getAttribute("data-ms-act");
    const key = actBtn.getAttribute("data-dim");
    const dim = getDimByKey(key);
    if (!dim) return;
    state[key].clear();
    if (act === "all") getValidOptions(dim).forEach(opt => state[key].add(opt));
    const box = getContainer();
    if (box) box.querySelectorAll(`input[data-ms-chk="${key}"]`).forEach(chk => { chk.checked = state[key].has(chk.value); });
    syncDimButtonUI(key);
    triggerChange();
  }

  function handleContainerChange(e) {
    const chk = e.target.closest("input[data-ms-chk]");
    if (!chk) return;
    const key = chk.getAttribute("data-ms-chk");
    if (!state[key]) return;
    if (chk.checked) state[key].add(chk.value);
    else state[key].delete(chk.value);
    syncDimButtonUI(key);
    triggerChange();
  }

  function bindGlobalEventsOnce() {
    if (globalBound) return;
    globalBound = true;
    document.addEventListener("click", (e) => {
      if (!openDimKey) return;
      const box = getContainer();
      if (!box || !box.contains(e.target)) closeAllPanels();
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && openDimKey) closeAllPanels(); });
  }

  function mount(containerEl, opts) {
    if (!containerEl) return;
    const cfg = opts || {};
    mountEl = containerEl;
    includeWithdrawnFlag = Boolean(cfg.includeWithdrawn);
    if (!includeWithdrawnFlag) state.execStatuses.delete("撤案");
    onChangeCb = typeof cfg.onChange === "function" ? cfg.onChange : null;
    getKeywordCb = typeof cfg.getKeyword === "function" ? cfg.getKeyword : null;
    if (containerEl.dataset.apprFilterBound !== "1") {
      containerEl.dataset.apprFilterBound = "1";
      containerEl.addEventListener("click", handleContainerClick);
      containerEl.addEventListener("change", handleContainerChange);
    }
    bindGlobalEventsOnce();
    render();
  }

  function syncIncludeWithdrawn(includeWithdrawn) {
    includeWithdrawnFlag = Boolean(includeWithdrawn);
    if (!includeWithdrawnFlag) state.execStatuses.delete("撤案");
    render();
  }

  function toggleCategory(cat) {
    const target = typeof v2NormCat === "function" ? v2NormCat(cat) : String(cat || "").trim();
    if (state.categories.size === 1 && state.categories.has(target)) {
      state.categories.clear();
    } else {
      state.categories.clear();
      if (target) state.categories.add(target);
    }
    render();
  }

  function clearCategory() { state.categories.clear(); render(); }
  function getSingleActiveCategory() { return state.categories.size === 1 ? Array.from(state.categories)[0] : "ALL"; }

  function resetAll(keywordEl) {
    DIMENSIONS.forEach(dim => state[dim.key].clear());
    if (keywordEl && "value" in keywordEl) keywordEl.value = "";
    openDimKey = null;
    render();
    triggerChange();
  }

  function matchExecStatus(row, stage) {
    if (stage === "撤案") return state.execStatuses.has("撤案");
    const st = typeof resolveCaseExecutionStatus === "function" ? String(resolveCaseExecutionStatus(row).code || "").trim() : "";
    if (st === "撤案") return state.execStatuses.has("撤案");
    if (st === "已決算" || st === "已結案") return state.execStatuses.has("已決算");
    return state.execStatuses.has(st);
  }

  function filterRows(rows, includeWithdrawn, keyword, extraOpts) {
    if (!Array.isArray(rows)) return [];
    const incWithdrawn = Boolean(includeWithdrawn);
    const kw = String(keyword || "").trim().toLowerCase();
    const extra = extraOpts || {};
    const yearStr = extra.year !== undefined && extra.year !== null ? String(extra.year).trim() : "";
    const pureEngOnly = Boolean(extra.pureEngOnly);
    const fNature = isPartialFilter(DIMENSIONS[0]);
    const fCat = isPartialFilter(DIMENSIONS[1]);
    const fExec = isPartialFilter(DIMENSIONS[2], incWithdrawn);
    const fPhase = isPartialFilter(DIMENSIONS[3]);
    const fBranch = isPartialFilter(DIMENSIONS[4]);

    return rows.filter(c => {
      if (!c) return false;
      const stage = String(c.lifecycle_stage || "").trim();
      if (stage === "已結案入庫" || (!incWithdrawn && stage === "撤案")) return false;
      if (yearStr && String(c["核定年度"] || "").trim() !== yearStr) return false;
      if (pureEngOnly && (typeof v2IsPureEngineering === "function" ? !v2IsPureEngineering(c) : false)) return false;
      if (fNature) {
        let ok = false;
        for (const n of state.natures) {
          if (typeof v2MatchNatureFilter === "function" ? v2MatchNatureFilter(c["性質"], n) : String(c["性質"] || "").trim() === n) { ok = true; break; }
        }
        if (!ok) return false;
      }
      if (fCat) {
        const catVal = typeof v2NormCat === "function" ? v2NormCat(c["類別"]) : String(c["類別"] || "").trim();
        if (!state.categories.has(catVal)) return false;
      }
      if (fPhase) {
        const pv = String(c["核定梯次"] || "先期").trim();
        if (!(state.phases.has(pv) || (pv === "期中" && state.phases.has("增辦")))) return false;
      }
      if (fBranch) {
        const brVal = typeof v2NormBranch === "function" ? v2NormBranch(c["分署"]) : String(c["分署"] || "").trim();
        if (!state.branches.has(brVal)) return false;
      }
      if (fExec && !matchExecStatus(c, stage)) return false;
      if (kw) {
        const hay = `${c.case_uid || ""} ${c["案件名稱"] || ""} ${c["工程編號"] || ""} ${c["前次工程編號"] || ""} ${c["縣市"] || ""} ${c["鄉鎮"] || ""} ${c["水系"] || ""} ${c["溪別"] || ""} ${c["地方關切"] || ""}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }

  global.WraApprovalFilter = {
    state, mount, syncIncludeWithdrawn, syncClearButton,
    toggleCategory, clearCategory, getSingleActiveCategory,
    resetAll, hasActiveFilters, filterRows
  };
})(window);
