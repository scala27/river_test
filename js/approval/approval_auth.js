/**
 * 治水雲庫 V2 — ① 年度核定登入權限控制與生命週期資料載入模組
 */
// ========== 登入彈窗控制（獨立接管） ==========
function openAdminModal() {
  const modal = document.getElementById("modalAdmin");
  if (!modal) return alert("找不到登入視窗元件，請確認 index.html 是否已更新");
  modal.classList.remove("hidden");
  switchLoginRole(v2SelectedLoginRole || "admin");
}

function closeAdminModal() {
  document.getElementById("modalAdmin")?.classList.add("hidden");
}

function switchLoginRole(role) {
  v2SelectedLoginRole = ["admin", "budget", "progress", "branch"].includes(role) ? role : "admin";
  const roles = [
    { key: "admin", btnId: "btnRoleAdmin", panelId: "panelRoleAdmin", activeBg: "bg-[#ED6D35]", inputId: "inputAdminPass" },
    { key: "budget", btnId: "btnRoleBudget", panelId: "panelRoleBudget", activeBg: "bg-[#004E89]", inputId: "inputBudgetPass" },
    { key: "progress", btnId: "btnRoleProgress", panelId: "panelRoleProgress", activeBg: "bg-[#004E89]", inputId: "inputProgressPass" },
    { key: "branch", btnId: "btnRoleBranch", panelId: "panelRoleBranch", activeBg: "bg-[#1D3557]", inputId: "inputBranchPass" }
  ];

  roles.forEach(r => {
    const active = r.key === v2SelectedLoginRole;
    const btn = document.getElementById(r.btnId);
    const panel = document.getElementById(r.panelId);
    if (btn) {
      btn.classList.remove("bg-[#ED6D35]", "bg-[#004E89]", "bg-[#1D3557]", "text-white", "text-[#1D3557]");
      if (active) {
        btn.classList.add(r.activeBg, "text-white");
      } else {
        btn.classList.add("text-[#1D3557]");
      }
    }
    if (panel) panel.classList.toggle("hidden", !active);
    if (active && r.inputId) {
      setTimeout(() => document.getElementById(r.inputId)?.focus(), 30);
    }
  });
}

async function submitV2Login() {
  const role = v2SelectedLoginRole;
  let passcode = "";
  let branch = "";

  if (role === "admin") {
    passcode = document.getElementById("inputAdminPass")?.value.trim() || "";
  } else if (role === "budget") {
    passcode = document.getElementById("inputBudgetPass")?.value.trim() || "";
  } else if (role === "progress") {
    passcode = document.getElementById("inputProgressPass")?.value.trim() || "";
  } else if (role === "branch") {
    branch = document.getElementById("selLoginBranch")?.value || "";
    passcode = document.getElementById("inputBranchPass")?.value.trim() || "";
  }

  if (!passcode) return alert("請輸入登入密碼");

  const btn = document.getElementById("btnSubmitV2Login");
  if (btn) { btn.disabled = true; btn.textContent = "驗證中..."; }

  try {
    const fetcher = typeof fetchGasWithRetry === "function" ? fetchGasWithRetry : fetch;
    const res = await fetcher(GAS_API_URL, {
      method: "POST",
      body: JSON.stringify({ action: "verify_login", role, branch, passcode })
    });
    const json = await res.json();
    if (json.status === "success") {
      if (window.WraIdbCache?.clearAuthCache) await window.WraIdbCache.clearAuthCache();
      v2AuthState = {
        role: json.role || role,
        passcode,
        branch: json.branch || branch || "",
        label: json.label || "已登入"
      };

      adminPasscode = (v2AuthState.role === "admin" || v2AuthState.role === "budget") ? passcode : "";
      branchSession = v2AuthState.role === "branch" ? { branch: v2AuthState.branch, passcode } : { branch: "", passcode: "" };

      ["inputAdminPass", "inputBudgetPass", "inputProgressPass", "inputBranchPass"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = "";
      });

      closeAdminModal();
      syncV2AuthUI();

      if ((v2AuthState.role === "progress" || v2AuthState.role === "branch") && typeof switchMainTab === "function") {
        switchMainTab("progress");
      }

      alert(`${v2AuthState.label} 登入成功`);
    } else {
      alert(json.message || "密碼錯誤");
    }
  } catch (err) {
    alert("連線失敗：" + err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "確認登入"; }
  }
}

function submitAdminLogin() {
  v2SelectedLoginRole = "admin";
  submitV2Login();
}

function submitBranchLogin() {
  v2SelectedLoginRole = "branch";
  submitV2Login();
}

function logoutV2Role() {
  if (window.WraIdbCache?.clearAuthCache) window.WraIdbCache.clearAuthCache();
  v2AuthState = { role: "guest", passcode: "", branch: "", label: "檢視模式" };
  adminPasscode = "";
  branchSession = { branch: "", passcode: "" };
  syncV2AuthUI();
}

function logoutAdmin() {
  logoutV2Role();
}

function logoutBranch() {
  logoutV2Role();
}

function syncV2AuthUI() {
  const isLoggedIn = v2AuthState.role !== "guest";
  const isSystemAdmin = canEditApproval();

  document.getElementById("menuAdminLogin")?.classList.toggle("hidden", isLoggedIn);
  document.getElementById("menuRoleLogout")?.classList.toggle("hidden", !isLoggedIn);
  document.getElementById("menuImportExcel")?.classList.toggle("hidden", !isSystemAdmin);
  document.getElementById("adminIndicatorDot")?.classList.toggle("hidden", !isLoggedIn);

  const lblLogout = document.getElementById("lblRoleLogoutText");
  if (lblLogout && isLoggedIn) {
    lblLogout.textContent = `${v2AuthState.label} (登出)`;
  }

  const quickBtn = document.getElementById("btnQuickLoginTrigger");
  if (quickBtn) {
    if (isLoggedIn) {
      quickBtn.textContent = "登出";
      quickBtn.onclick = () => logoutV2Role();
    } else {
      quickBtn.textContent = "身分登入";
      quickBtn.onclick = () => openAdminModal();
    }
  }

  const badge = document.getElementById("v2AuthStatusBadge");
  if (badge) {
    if (v2AuthState.role === "admin") {
      badge.innerHTML = `<span class="px-2 py-0.5 rounded bg-[#ED6D35] text-white">系統管理</span>`;
    } else if (v2AuthState.role === "budget") {
      badge.innerHTML = `<span class="px-2 py-0.5 rounded bg-[#004E89] text-white border border-white/25">經費登載</span>`;
    } else if (v2AuthState.role === "progress") {
      badge.innerHTML = `<span class="px-2 py-0.5 rounded bg-[#004E89] text-white border border-white/25">工程管考</span>`;
    } else if (v2AuthState.role === "branch") {
      badge.innerHTML = `<span class="px-2 py-0.5 rounded bg-[#FAF3E0] text-[#1D3557]">${escapeHtmlAttr(v2AuthState.label)}</span>`;
    } else {
      badge.textContent = "檢視模式";
    }
  }

  renderApprovalView();
  if (typeof renderProgressView === "function" && currentMainTab === "progress") {
    renderProgressView();
  }
  if (typeof renderBudgetView === "function" && currentMainTab === "budget") {
    renderBudgetView();
  }
  if (typeof renderEcologicalView === "function" && currentMainTab === "ecology") {
    renderEcologicalView();
  }
  if (typeof renderDetailTable === "function" && currentMainTab === "history") {
    renderDetailTable();
  }
}

async function loadV2LifecycleData(forceNotify, prefetchedVersions) {
  ensureV2ApprovalModals();
  const container = document.getElementById("viewApproval");
  if (container && !v2LifecycleLoaded) {
    container.innerHTML = `<div class="py-10 text-center text-xs text-[#1D3557]/60">載入中...</div>`;
  }
  try {
    const idb = window.WraIdbCache;
    const authMode = idb ? idb.getAuthMode() : "guest";
    const versions = (!forceNotify && prefetchedVersions !== undefined)
      ? prefetchedVersions
      : (!forceNotify && idb ? await idb.fetchRemoteVersions() : null);
    const metaVer = idb ? idb.buildLifecycleCompositeVersion(versions) : "";
    let json = null;

    if (!forceNotify && idb && metaVer) {
      const [cAppr, cProg, cEntries, cBud, cEco, cMeta] = await Promise.all([
        idb.getCachedSheet(authMode, "cases_approved", versions.cases_approved),
        idb.getCachedSheet(authMode, "cases_progress", versions.cases_progress),
        idb.getCachedSheet(authMode, "budget_entries", versions.budget_entries),
        idb.getCachedSheet(authMode, "cases_budget", versions.cases_budget),
        idb.getCachedSheet(authMode, "ecological_cases", versions.ecological_cases),
        idb.getCachedSheet(authMode, "lifecycle_meta", metaVer)
      ]);
      if (cAppr && cProg && cEntries && cBud && cEco && cMeta) {
        json = Object.assign({ status: "success" }, cMeta, {
          active: cAppr, progress: cProg, budgetEntries: cEntries, budget: cBud, ecologicalCases: cEco
        });
      }
    }

    if (!json) {
      const fetcher = typeof fetchGasWithRetry === "function" ? fetchGasWithRetry : fetch;
      const res = await fetcher(`${GAS_API_URL}?type=lifecycle`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      json = await res.json();
      if (json.status !== "success") throw new Error(json.message || "讀取失敗");
      const vMap = versions || json.versions || {};
      const saveMetaVer = idb ? idb.buildLifecycleCompositeVersion(vMap) : "";
      if (idb && saveMetaVer) {
        const metaObj = {
          currentMonth: json.currentMonth || "", branchContacts: json.branchContacts || [],
          progressSignoffs: json.progressSignoffs || [], progressSettings: json.progressSettings || {},
          budgetPlanned: json.budgetPlanned || [], budgetCrossYear: json.budgetCrossYear || [],
          budgetAuditLogs: json.budgetAuditLogs || []
        };
        idb.setCachedSheet(authMode, "cases_approved", vMap.cases_approved, json.active || json.approved || []);
        idb.setCachedSheet(authMode, "cases_progress", vMap.cases_progress, json.progress || []);
        idb.setCachedSheet(authMode, "budget_entries", vMap.budget_entries, json.budgetEntries || []);
        idb.setCachedSheet(authMode, "cases_budget", vMap.cases_budget, json.budget || []);
        idb.setCachedSheet(authMode, "ecological_cases", vMap.ecological_cases, json.ecologicalCases || []);
        idb.setCachedSheet(authMode, "lifecycle_meta", saveMetaVer, metaObj);
      }
    }

    v2ActiveCases = json.active || json.approved || [];
    v2BudgetMap = {};
    (json.budget || []).forEach(b => { v2BudgetMap[b.case_uid] = b; });

    // 同步建立進度管考與經費分錄對照表，供①年度核定案件即時介接執行狀態
    v2ApprovalProgressMap = {};
    (json.progress || []).forEach(p => {
      if (p.case_uid) v2ApprovalProgressMap[String(p.case_uid).trim()] = p;
    });

    v2ApprovalLedgerMap = {};
    (json.budgetEntries || []).forEach(e => {
      if (String(e.status || "").trim() === "VOID") return;
      const uid = String(e.case_uid || "").trim();
      if (!uid) return;
      if (!v2ApprovalLedgerMap[uid]) v2ApprovalLedgerMap[uid] = { hasEntries: false, isSettled: false };
      v2ApprovalLedgerMap[uid].hasEntries = true;
      if (String(e.entry_type || "").trim() === "SETTLEMENT") {
        v2ApprovalLedgerMap[uid].isSettled = true;
      }
    });

    v2CurrentMonth = json.currentMonth || "";
    v2LifecycleLoaded = true;

    if (typeof initV2ProgressData === "function") {
      initV2ProgressData(json);
    }
    if (typeof initV2BudgetData === "function") {
      initV2BudgetData(json);
    }
    if (typeof initV2EcologicalData === "function") {
      initV2EcologicalData(json);
    }

    const latestYr = getLatestApprovedYear();
    const currentYearActiveList = v2ActiveCases.filter(c =>
      c.lifecycle_stage !== "撤案" &&
      c.lifecycle_stage !== "已結案入庫" &&
      String(c["核定年度"]) === latestYr
    );
    const allActiveList = v2ActiveCases.filter(c => c.lifecycle_stage !== "撤案" && c.lifecycle_stage !== "已結案入庫");
    // ② 工程進度管考主頁籤徽章與最新年度純工程「先期」件數同步，避免初始載入數字跳動
    const pureEngCount = getYearPureEngStats(latestYr).xianqiCount;
    const ecoCount = (json.ecologicalCases || []).length;

    const navApproved = document.getElementById("navBadgeApproved");
    const navPureEng = document.getElementById("navBadgePureEng");
    const navBudget = document.getElementById("navBadgeBudget");
    const navEcology = document.getElementById("navBadgeEcology");
    const pCnt = document.getElementById("lblStage2ProgressCount");
    const bCnt = document.getElementById("lblStage2BudgetCount");

    // ① 年度核定案件主頁籤徽章顯示「當年度（最新年度）」核定件數
    if (navApproved) navApproved.textContent = currentYearActiveList.length;
    if (navPureEng) navPureEng.textContent = pureEngCount;
    if (navBudget) navBudget.textContent = allActiveList.length;
    if (navEcology) navEcology.textContent = ecoCount;
    if (pCnt) pCnt.textContent = pureEngCount;
    if (bCnt) bCnt.textContent = allActiveList.length;

    renderApprovalView();
    if (typeof renderProgressView === "function" && currentMainTab === "progress") {
      renderProgressView();
    }
    if (typeof renderBudgetView === "function" && currentMainTab === "budget") {
      renderBudgetView();
    }
    if (typeof renderEcologicalView === "function" && currentMainTab === "ecology") {
      renderEcologicalView();
    }
    if (forceNotify) alert(`資料已更新（共 ${v2ActiveCases.length} 件）`);
  } catch (err) {
    if (container) container.innerHTML = `<div class="py-8 text-center text-xs text-rose-600">載入失敗：${escapeHtmlAttr(err.message)}</div>`;
  }
}

function getYearPureEngStats(targetYear) {
  const yr = String((targetYear && targetYear !== "ALL") ? targetYear : (getLatestApprovedYear() || "")).trim();
  const pureEngList = (v2ActiveCases || []).filter(c => {
    const st = String(c.lifecycle_stage || "").trim();
    return st !== "撤案"
      && st !== "已結案入庫"
      && String(c["核定年度"] || "").trim() === yr
      && v2IsPureEngineering(c);
  });
  const activeCount = pureEngList.filter(c => String(c.lifecycle_stage || "").trim() !== "已結案").length;
  const closedCount = pureEngList.filter(c => String(c.lifecycle_stage || "").trim() === "已結案").length;
  const zengbanCount = pureEngList.filter(c => {
    if (typeof getProgressPhaseKey === "function") return getProgressPhaseKey(c) === "增辦";
    const phase = String(c?.["核定梯次"] || "先期").trim() || "先期";
    return phase === "增辦" || phase === "期中";
  }).length;
  const xianqiCount = pureEngList.length - zengbanCount;
  return {
    totalCount: pureEngList.length,
    activeCount,
    closedCount,
    xianqiCount,
    zengbanCount
  };
}
