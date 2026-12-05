/**
 * 治水雲庫 V2.16.4 — 第 0 站「會前提報」全維度複選篩選引擎
 * 統一命名空間：window.WraProposedFilter
 */
(function () {
  "use strict";

  const NATURE_OPTIONS = ["河川", "區排", "海岸", "維修"];
  const FALLBACK_CATEGORIES = [
    "工程", "委託設計/監造", "用地先期作業", "用地取得",
    "橋梁改建/補助", "逕流分擔/補助", "維修改善工程", "補助案件"
  ];
  const FALLBACK_BRANCHES = [
    { key: "", label: "全署" }, { key: "一分署", label: "一河" }, { key: "二分署", label: "二河" },
    { key: "三分署", label: "三河" }, { key: "四分署", label: "四河" }, { key: "五分署", label: "五河" },
    { key: "六分署", label: "六河" }, { key: "七分署", label: "七河" }, { key: "八分署", label: "八河" },
    { key: "九分署", label: "九河" }, { key: "十分署", label: "十河" }, { key: "水規分署", label: "水規" }
  ];
  const STATUS_OPTIONS = [
    { key: "PENDING", label: "待會後比對" },
    { key: "REPEAT", label: "疑似前期未發包重複" },
    { key: "APPROVED", label: "會後已核列" },
    { key: "UNAPPROVED", label: "未獲核列" }
  ];

  function getCategoryOptions() {
    const std = window.WraProposed && window.WraProposed.STANDARD_CATEGORIES;
    return (Array.isArray(std) && std.length) ? std.slice() : FALLBACK_CATEGORIES.slice();
  }

  const CATEGORY_OPTIONS = getCategoryOptions();
  const ALL_STATUS_KEYS = STATUS_OPTIONS.map((o) => o.key);

  const state = {
    selectedBranches: new Set(),
    selectedNatures: new Set(NATURE_OPTIONS),
    selectedCategories: new Set(CATEGORY_OPTIONS),
    selectedStatuses: new Set(ALL_STATUS_KEYS),
    keyword: "",
    openMenu: ""
  };

  let outsideBound = false;
  let lastOnChange = null;

  const escHtml = (v) => String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

  const fmtNum = (n) => (Number.isFinite(Number(n)) ? Math.round(Number(n)).toLocaleString("zh-TW") : "0");

  function getGroupConfig(groupKey) {
    if (groupKey === "nature") {
      return {
        label: "性質",
        allLabel: "全部性質",
        options: NATURE_OPTIONS.map((v) => ({ key: v, label: v })),
        selected: state.selectedNatures
      };
    }
    if (groupKey === "category") {
      const cats = getCategoryOptions();
      return {
        label: "類別",
        allLabel: "全部類別",
        options: cats.map((v) => ({ key: v, label: v })),
        selected: state.selectedCategories
      };
    }
    return {
      label: "比對狀態",
      allLabel: "全部比對狀態",
      options: STATUS_OPTIONS,
      selected: state.selectedStatuses
    };
  }

  function toggleBranch(branchKey) {
    const key = String(branchKey || "").trim();
    if (!key) {
      state.selectedBranches.clear();
      return;
    }
    if (state.selectedBranches.has(key)) state.selectedBranches.delete(key);
    else state.selectedBranches.add(key);
  }

  function toggleStatusQuick(statusKey) {
    const key = String(statusKey || "").trim();
    if (!key) return;
    if (state.selectedStatuses.size === 1 && state.selectedStatuses.has(key)) {
      state.selectedStatuses.clear();
      ALL_STATUS_KEYS.forEach((k) => state.selectedStatuses.add(k));
    } else {
      state.selectedStatuses.clear();
      state.selectedStatuses.add(key);
    }
  }

  function applyFilters(enrichedRows, includeBranch) {
    const list = Array.isArray(enrichedRows) ? enrichedRows : [];
    const selB = state.selectedBranches;
    const selN = state.selectedNatures;
    const selC = state.selectedCategories;
    const selS = state.selectedStatuses;

    if (selN.size === 0 || selC.size === 0 || selS.size === 0) return [];

    const cats = getCategoryOptions();
    const allNatures = NATURE_OPTIONS.every((n) => selN.has(n));
    const allCats = cats.every((c) => selC.has(c));
    const allStatuses = ALL_STATUS_KEYS.every((k) => selS.has(k));
    const kw = String(state.keyword || "").trim().toLowerCase();

    return list.filter((r) => {
      if (includeBranch && selB.size > 0 && !selB.has(r.branch)) return false;
      if (!allNatures && !selN.has(r.nature)) return false;
      if (!allCats && !selC.has(r.category)) return false;
      if (!allStatuses) {
        const cmpKey = r.compareStatus || "PENDING";
        const hitRepeat = selS.has("REPEAT") && Boolean(r.isRepeatUncontracted);
        const hitStatus = selS.has(cmpKey);
        if (!hitRepeat && !hitStatus) return false;
      }
      if (kw) {
        const hay = `${r.name || ""} ${r.branch || ""} ${r.nature || ""} ${r.category || ""} ${r.city || ""} ${r.town || ""} ${r.riverSystem || ""} ${r.river || ""} ${r.note || ""} ${r.localConcern || ""} ${r.approvedCode || ""} ${r.repeatMatchCode || ""} ${r.repeatMatchName || ""}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }

  function filterRows(enrichedRows) { return applyFilters(enrichedRows, true); }
  function filterRowsWithoutBranch(enrichedRows) { return applyFilters(enrichedRows, false); }

  function hasActiveFilters() {
    if (state.selectedBranches.size > 0) return true;
    if (String(state.keyword || "").trim() !== "") return true;
    const cats = getCategoryOptions();
    if (!NATURE_OPTIONS.every((n) => state.selectedNatures.has(n))) return true;
    if (!cats.every((c) => state.selectedCategories.has(c))) return true;
    if (!ALL_STATUS_KEYS.every((k) => state.selectedStatuses.has(k))) return true;
    return false;
  }

  function renderBranchStripHtml(branches, stats) {
    const items = (Array.isArray(branches) && branches.length)
      ? branches
      : ((window.WraProposed && Array.isArray(window.WraProposed.BRANCH_STRIP_ITEMS) && window.WraProposed.BRANCH_STRIP_ITEMS.length)
        ? window.WraProposed.BRANCH_STRIP_ITEMS
        : FALLBACK_BRANCHES);
    const bCounts = (stats && stats.branchCounts) || {};
    const totalCnt = (stats && Number.isFinite(Number(stats.totalCount)))
      ? Number(stats.totalCount)
      : (Number(bCounts[""]) || 0);

    const cells = items.map((b) => {
      const isAll = !b.key;
      const isActive = isAll ? (state.selectedBranches.size === 0) : state.selectedBranches.has(b.key);
      const cnt = isAll ? totalCnt : (bCounts[b.key] || 0);
      return `<button type="button" class="prop-branch-cell${isActive ? " is-active" : ""}" data-branch="${escHtml(b.key)}" aria-pressed="${isActive ? "true" : "false"}">` +
        `<span class="prop-branch-name">${escHtml(b.label)}</span>` +
        `<span class="prop-branch-cnt">${fmtNum(cnt)}</span></button>`;
    }).join("");

    return `<div class="prop-branch-strip" role="group" aria-label="分署複選篩選">${cells}</div>`;
  }

  function renderMultiSelectHtml(groupKey) {
    const cfg = getGroupConfig(groupKey);
    const count = cfg.options.filter((o) => cfg.selected.has(o.key)).length;
    const isAll = count === cfg.options.length;
    const isOpen = state.openMenu === groupKey;
    const summary = isAll ? cfg.allLabel : (count === 0 ? `${cfg.label} (0)` : `${cfg.label} (${count})`);

    let panelHtml = "";
    if (isOpen) {
      const itemsHtml = cfg.options.map((o) => {
        const checked = cfg.selected.has(o.key) ? " checked" : "";
        return `<label class="prop-ms-item"><input type="checkbox" data-ms-check="${escHtml(groupKey)}" value="${escHtml(o.key)}"${checked} /><span>${escHtml(o.label)}</span></label>`;
      }).join("");
      panelHtml = `<div class="prop-ms-panel" data-ms-panel="${escHtml(groupKey)}">` +
        `<div class="prop-ms-head">` +
          `<button type="button" class="prop-ms-action" data-ms-action="all" data-ms-group="${escHtml(groupKey)}">全選</button>` +
          `<button type="button" class="prop-ms-action" data-ms-action="none" data-ms-group="${escHtml(groupKey)}">清空</button>` +
        `</div><div class="prop-ms-list">${itemsHtml}</div></div>`;
    }

    return `<div class="prop-ms-wrap" data-ms-group="${escHtml(groupKey)}">` +
      `<button type="button" class="prop-ms-btn${!isAll ? " is-filtered" : ""}" data-ms-toggle="${escHtml(groupKey)}" aria-expanded="${isOpen ? "true" : "false"}">` +
        `<span>${escHtml(summary)}</span><span class="prop-ms-caret" aria-hidden="true">${isOpen ? "▲" : "▼"}</span>` +
      `</button>${panelHtml}</div>`;
  }

  function renderFilterControlsHtml(years, targetYear) {
    const yList = Array.isArray(years) ? years : [];
    const yr = String(targetYear || "");
    const yearOpts = yList.length
      ? yList.map((y) => `<option value="${escHtml(y)}"${String(y) === yr ? " selected" : ""}>${escHtml(y)} 年度</option>`).join("")
      : `<option value="">尚無年度</option>`;

    return `<select id="propSelYear" class="prop-select" aria-label="提報年度">${yearOpts}</select>` +
      renderMultiSelectHtml("nature") +
      renderMultiSelectHtml("category") +
      renderMultiSelectHtml("status") +
      `<input id="propTxtKeyword" type="text" class="prop-input" value="${escHtml(state.keyword || "")}" placeholder="搜尋案名／縣市／溪別／備註" />`;
  }

  function handleGlobalOutsideClick(e) {
    if (!state.openMenu) return;
    if (e.target && typeof e.target.closest === "function" && e.target.closest(".prop-ms-wrap")) return;
    state.openMenu = "";
    if (typeof lastOnChange === "function") lastOnChange();
  }

  function handleGlobalEsc(e) {
    if (e.key !== "Escape" || !state.openMenu) return;
    state.openMenu = "";
    if (typeof lastOnChange === "function") lastOnChange();
  }

  function ensureGlobalListeners() {
    if (outsideBound) return;
    outsideBound = true;
    document.addEventListener("click", handleGlobalOutsideClick);
    document.addEventListener("keydown", handleGlobalEsc);
  }

  function bindFilterEvents(container, onChange) {
    if (!container) return;
    const trigger = typeof onChange === "function" ? onChange : function () {};
    lastOnChange = trigger;
    ensureGlobalListeners();

    container.querySelectorAll(".prop-branch-cell").forEach((btn) => {
      btn.addEventListener("click", () => {
        toggleBranch(btn.getAttribute("data-branch") || "");
        trigger();
      });
    });

    container.querySelectorAll("[data-ms-toggle]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const grp = btn.getAttribute("data-ms-toggle") || "";
        state.openMenu = (state.openMenu === grp) ? "" : grp;
        trigger();
      });
    });

    container.querySelectorAll("[data-ms-action]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const grp = btn.getAttribute("data-ms-group") || "";
        const act = btn.getAttribute("data-ms-action") || "";
        const cfg = getGroupConfig(grp);
        cfg.selected.clear();
        if (act === "all") cfg.options.forEach((o) => cfg.selected.add(o.key));
        trigger();
      });
    });

    container.querySelectorAll("input[data-ms-check]").forEach((chk) => {
      chk.addEventListener("change", (e) => {
        e.stopPropagation();
        const grp = chk.getAttribute("data-ms-check") || "";
        const val = chk.value;
        const cfg = getGroupConfig(grp);
        if (chk.checked) cfg.selected.add(val);
        else cfg.selected.delete(val);
        trigger();
      });
    });

    const selYear = container.querySelector("#propSelYear");
    if (selYear) {
      selYear.addEventListener("change", (e) => {
        if (window.WraProposed && window.WraProposed.state) {
          window.WraProposed.state.activeYear = e.target.value;
        }
        state.openMenu = "";
        trigger();
      });
    }

    const txtKw = container.querySelector("#propTxtKeyword");
    if (txtKw) {
      txtKw.addEventListener("input", (e) => {
        state.keyword = e.target.value;
        if (window.WraProposed && window.WraProposed.state) {
          window.WraProposed.state.keyword = e.target.value;
        }
        trigger();
      });
    }
  }

  window.WraProposedFilter = {
    NATURE_OPTIONS,
    CATEGORY_OPTIONS,
    STATUS_OPTIONS,
    state,
    toggleBranch,
    toggleStatusQuick,
    filterRows,
    filterRowsWithoutBranch,
    hasActiveFilters,
    renderBranchStripHtml,
    renderFilterControlsHtml,
    bindFilterEvents
  };
})();
