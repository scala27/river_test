/**
 * 治水雲庫 V2 — 案件經費右側 75% 寬幅滑出抽屜控制模組
 * 負責掛載單一 #budgetSlideDrawer 至 document.body、開關、Esc 關閉、上下案導覽與重載刷新
 */

let v2BudgetDrawerOpen = false;
let v2BudgetDrawerKeyBound = false;

function isAnyHigherBudgetModalOpen() {
  const modalIds = ["modalV2AppEdit", "modalAdmin", "modalEdit", "modalBranchContacts", "modalV2ProgressEdit"];
  return modalIds.some(id => {
    const el = document.getElementById(id);
    return Boolean(el && !el.classList.contains("hidden"));
  });
}

function bindV2BudgetDrawerKeyEvents() {
  if (v2BudgetDrawerKeyBound) return;
  v2BudgetDrawerKeyBound = true;
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!v2BudgetDrawerOpen) return;
    if (isAnyHigherBudgetModalOpen()) return;
    closeV2BudgetDrawer();
  });
}

function ensureV2BudgetDrawerMounted() {
  let root = document.getElementById("budgetSlideDrawer");
  if (!root) {
    root = document.createElement("div");
    root.id = "budgetSlideDrawer";
    root.setAttribute("aria-hidden", "true");
    root.innerHTML = `
      <div class="bud-drawer-backdrop" onclick="closeV2BudgetDrawer()"></div>
      <aside class="bud-drawer-panel" role="dialog" aria-modal="true" aria-label="單案經費登載工作台">
        <div class="bud-drawer-header">
          <div class="flex items-center gap-2 min-w-0">
            <button type="button" id="btnBudDrawerPrev" onclick="navigateV2BudgetDrawer(-1)" class="bud-drawer-nav-btn">
              ← 上一案
            </button>
            <span id="lblBudDrawerPosition" class="bud-drawer-pos px-1 whitespace-nowrap">
              第 0 / 0 案
            </span>
            <button type="button" id="btnBudDrawerNext" onclick="navigateV2BudgetDrawer(1)" class="bud-drawer-nav-btn">
              下一案 →
            </button>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button type="button" id="btnBudDrawerEditBase" onclick="editCurrentBudgetCaseBase()" class="bud-drawer-edit hidden" style="display:none;">
              編輯基本資料
            </button>
            <button type="button" id="btnBudDrawerClose" onclick="closeV2BudgetDrawer()" aria-label="關閉抽屜" class="bud-drawer-close">
              ✕ 關閉
            </button>
          </div>
        </div>
        <div class="bud-drawer-body">
          <div id="budgetWorkbenchPanel" class="space-y-2.5"></div>
        </div>
      </aside>
    `;
    document.body.appendChild(root);
  }
  bindV2BudgetDrawerKeyEvents();
  return root;
}

function scrollV2BudgetDrawerBodyTop() {
  const body = document.querySelector("#budgetSlideDrawer .bud-drawer-body");
  if (body) body.scrollTop = 0;
}

function updateV2BudgetDrawerHeader(filteredList) {
  const list = Array.isArray(filteredList) ? filteredList : getFilteredBudgetCases();
  const idx = list.findIndex(c => c.case_uid === v2BudgetSelectedUid);
  const posEl = document.getElementById("lblBudDrawerPosition");
  const prevBtn = document.getElementById("btnBudDrawerPrev");
  const nextBtn = document.getElementById("btnBudDrawerNext");
  const editBtn = document.getElementById("btnBudDrawerEditBase");

  if (posEl) {
    if (idx >= 0) {
      posEl.textContent = `第 ${idx + 1} / ${list.length} 案`;
    } else if (v2BudgetSelectedUid) {
      posEl.textContent = `篩選外（共 ${list.length} 案）`;
    } else {
      posEl.textContent = `第 0 / ${list.length} 案`;
    }
  }

  if (prevBtn) prevBtn.disabled = idx <= 0;
  if (nextBtn) nextBtn.disabled = idx < 0 || idx >= list.length - 1;

  if (editBtn) {
    const canEditBase = typeof canEditApproval === "function" ? canEditApproval() : Boolean(adminPasscode);
    const showEdit = Boolean(canEditBase && v2BudgetSelectedUid);
    editBtn.classList.toggle("hidden", !showEdit);
    editBtn.style.display = showEdit ? "" : "none";
  }
}

function editCurrentBudgetCaseBase() {
  if (!v2BudgetSelectedUid) return;
  if (typeof openV2ApprovalEditModal === "function") {
    openV2ApprovalEditModal(v2BudgetSelectedUid);
  }
}

function openV2BudgetDrawer(uid) {
  if (!uid) return;
  const root = ensureV2BudgetDrawerMounted();
  const changed = v2BudgetSelectedUid !== uid;
  v2BudgetSelectedUid = uid;
  if (changed || v2BudgetDraft.caseUid !== uid) {
    resetV2BudgetDraftForCase(uid);
  }

  const list = getFilteredBudgetCases();
  if (typeof syncV2BudgetPageForUid === "function") {
    syncV2BudgetPageForUid(uid, list);
  }

  v2BudgetDrawerOpen = true;
  root.classList.add("is-open");
  root.setAttribute("aria-hidden", "false");
  document.body.classList.add("overflow-hidden");

  if (typeof closeBudgetExportMenu === "function") {
    closeBudgetExportMenu();
  }

  updateV2BudgetDrawerHeader(list);
  renderBudgetWorkbenchArea();
  if (typeof renderBudgetMainTable === "function") {
    renderBudgetMainTable();
  }
  scrollV2BudgetDrawerBodyTop();
}

function closeV2BudgetDrawer() {
  v2BudgetDrawerOpen = false;
  const root = document.getElementById("budgetSlideDrawer");
  if (root) {
    root.classList.remove("is-open");
    root.setAttribute("aria-hidden", "true");
  }
  document.body.classList.remove("overflow-hidden");
}

function navigateV2BudgetDrawer(delta) {
  const step = Number(delta) || 0;
  if (!step) return;
  const list = getFilteredBudgetCases();
  if (!list.length) return;

  const idx = list.findIndex(c => c.case_uid === v2BudgetSelectedUid);
  const nextIdx = idx < 0 ? (step > 0 ? 0 : list.length - 1) : (idx + step);
  if (nextIdx < 0 || nextIdx >= list.length) return;

  const targetUid = list[nextIdx].case_uid;
  v2BudgetSelectedUid = targetUid;
  resetV2BudgetDraftForCase(targetUid);

  if (typeof syncV2BudgetPageForUid === "function") {
    syncV2BudgetPageForUid(targetUid, list);
  }
  if (typeof renderBudgetMainTable === "function") {
    renderBudgetMainTable();
  }
  updateV2BudgetDrawerHeader(list);
  renderBudgetWorkbenchArea();
  scrollV2BudgetDrawerBodyTop();
}

function refreshV2BudgetDrawerIfOpen() {
  if (!v2BudgetDrawerOpen) return;
  const caseObj = (v2ActiveCases || []).find(
    c => c.case_uid === v2BudgetSelectedUid && c.lifecycle_stage !== "撤案"
  );
  if (!caseObj) {
    closeV2BudgetDrawer();
    return;
  }
  const root = ensureV2BudgetDrawerMounted();
  root.classList.add("is-open");
  root.setAttribute("aria-hidden", "false");
  updateV2BudgetDrawerHeader();
  renderBudgetWorkbenchArea();
}
