/**
 * 治水雲庫 V2 — 五大主頁籤 Nippon Colors 克制識別主題控制器
 * 安全包裝既有 window.switchMainTab，維持原邏輯並同步頁籤識別色狀態。
 */
(function () {
  "use strict";

  const TAB_THEME_MAP = {
    approval: { btnId: "mainTabApproval", badgeId: "navBadgeApproved", viewId: "viewApproval" },
    progress: { btnId: "mainTabProgress", badgeId: "navBadgePureEng", viewId: "viewProgress" },
    budget: { btnId: "mainTabBudget", badgeId: "navBadgeBudget", viewId: "viewBudget" },
    ecology: { btnId: "mainTabEcology", badgeId: "navBadgeEcology", viewId: "viewEcology" },
    history: { btnId: "mainTabHistory", badgeId: null, viewId: "viewHistory" }
  };

  function resolveTabKey(tab) {
    return Object.prototype.hasOwnProperty.call(TAB_THEME_MAP, tab) ? tab : "approval";
  }

  function applyMainTabTheme(tab) {
    const activeKey = resolveTabKey(tab);
    if (document.body) {
      document.body.dataset.activeTab = activeKey;
    }

    Object.keys(TAB_THEME_MAP).forEach((key) => {
      const cfg = TAB_THEME_MAP[key];
      const isActive = key === activeKey;
      const btn = document.getElementById(cfg.btnId);
      if (btn) {
        btn.classList.add("tab-nav-btn");
        btn.dataset.tabKey = key;
        btn.classList.toggle("is-tab-active", isActive);
        btn.setAttribute("aria-current", isActive ? "page" : "false");
      }

      if (cfg.badgeId) {
        const badge = document.getElementById(cfg.badgeId);
        if (badge) {
          badge.classList.toggle("is-tab-badge-active", isActive);
        }
      }

      const view = document.getElementById(cfg.viewId);
      if (view && !view.dataset.tabKey) {
        view.dataset.tabKey = key;
      }
    });
  }

  function wrapSwitchMainTab() {
    if (typeof window.switchMainTab !== "function") return;
    if (window.switchMainTab.__v2TabThemeWrapped) return;

    const originalSwitchMainTab = window.switchMainTab;
    const wrappedSwitchMainTab = function (tab) {
      const result = originalSwitchMainTab.apply(this, arguments);
      applyMainTabTheme(tab);
      return result;
    };
    wrappedSwitchMainTab.__v2TabThemeWrapped = true;
    window.switchMainTab = wrappedSwitchMainTab;
  }

  function initTabTheme() {
    wrapSwitchMainTab();
    const initialTab = typeof window.currentMainTab === "string" ? window.currentMainTab : "approval";
    applyMainTabTheme(initialTab);
  }

  window.applyMainTabTheme = applyMainTabTheme;
  wrapSwitchMainTab();

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initTabTheme);
  } else {
    initTabTheme();
  }
})();
