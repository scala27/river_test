/**
 * 治水雲庫 V2 — ② 工程進度管考彈窗模組
 * 負責單筆期程檢視／填報彈窗與通報排程及窗口設定彈窗
 */

function openProgressEditModal(uid) {
  ensureV2ProgressModals();
  const c = getAllPureEngActiveCases().find(x => x.case_uid === uid);
  if (!c) return;

  const canEdit = canEditSingleProgressCase(c);
  document.getElementById("progEdModalTitle").textContent = canEdit
    ? "工程進度管考填報" : "工程進度管考檢視（唯讀）";
  document.getElementById("progEdUid").value = uid;
  document.getElementById("progEdCaseHeader").innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <span class="font-mono text-[#005F99] font-bold">${escapeHtmlAttr(c["工程編號"] || uid)}</span>
        <span class="ml-1.5 px-1.5 py-0.5 rounded bg-[#1D3557] text-white text-[10px]">${v2DisplayBranch(c["分署"])}</span>
      </div>
      <div>${getProgressStageBadgeHtml(deriveClientProgressStage(c))}</div>
    </div>
    <div class="font-bold text-[#1D3557] text-sm mt-1">${escapeHtmlAttr(c["案件名稱"])}</div>`;

  const ctrlDateVal = typeof getProgressControlDate === "function"
    ? getProgressControlDate(c)
    : String(c["管控日"] || "").trim();
  const ctrlInput = document.getElementById("progEdControlDate");
  const ctrlHint = document.getElementById("progEdControlDateHint");
  const canEditCtrl = canEdit && isProgressHeadquartersAdmin();
  if (ctrlInput) {
    ctrlInput.value = ctrlDateVal;
    ctrlInput.disabled = !canEditCtrl;
  }
  if (ctrlHint) {
    const showBranchHint = v2AuthState.role === "branch" && !canEditCtrl;
    ctrlHint.classList.toggle("hidden", !showBranchHint);
  }

  document.getElementById("progEdPlanBid").value = c["預定決標日"] || "";
  document.getElementById("progEdActBid").value = c["實際決標日"] || "";
  document.getElementById("progEdPlanStart").value = c["預定開工日"] || "";
  document.getElementById("progEdActStart").value = c["實際開工日"] || "";
  document.getElementById("progEdPlanEnd").value = c["預定完工日"] || "";
  document.getElementById("progEdActEnd").value = c["實際完工日"] || "";
  document.getElementById("progEdPccId").value = c["pcc_tender_id"] || "";

  [
    "progEdPlanBid", "progEdActBid", "progEdPlanStart",
    "progEdActStart", "progEdPlanEnd", "progEdActEnd", "progEdPccId"
  ].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.disabled = !canEdit;
  });

  document.getElementById("btnSaveProgressEdit")?.classList.toggle("hidden", !canEdit);
  document.getElementById("modalV2ProgressEdit").classList.remove("hidden");
}

async function saveV2ProgressEdit() {
  const uid = document.getElementById("progEdUid").value.trim();
  if (!uid) return;

  // 維持 GAS 後端欄位 100% 相容，顯式補齊已停用欄位空值與零值
  const record = {
    case_uid: uid,
    "預定決標日": document.getElementById("progEdPlanBid").value.trim(),
    "實際決標日": document.getElementById("progEdActBid").value.trim(),
    "預定開工日": document.getElementById("progEdPlanStart").value.trim(),
    "實際開工日": document.getElementById("progEdActStart").value.trim(),
    "預定完工日": document.getElementById("progEdPlanEnd").value.trim(),
    "實際完工日": document.getElementById("progEdActEnd").value.trim(),
    "預定上網日": "",
    "實際上網日": "",
    "pcc_tender_id": document.getElementById("progEdPccId").value.trim(),
    "預定進度_%": 0,
    "實際進度_%": 0
  };
  const ctrlInput = document.getElementById("progEdControlDate");
  if ((v2AuthState.role === "admin" || v2AuthState.role === "progress") && ctrlInput) {
    record["管控日"] = ctrlInput.value.trim();
  }

  const btn = document.getElementById("btnSaveProgressEdit");
  if (btn) { btn.disabled = true; btn.textContent = "儲存中..."; }
  try {
    const res = await window.fetchGasWithRetry(GAS_API_URL, {
      method: "POST",
      body: JSON.stringify({
        action: "v2_progress_update", role: v2AuthState.role,
        branch: v2AuthState.branch, passcode: v2AuthState.passcode, record
      })
    }, 3);
    const json = await res.json();
    if (json.status === "success") {
      let msg = json.message || "期程已儲存";
      if (record["實際完工日"]) {
        try {
          const closeRes = await window.fetchGasWithRetry(GAS_API_URL, {
            method: "POST",
            body: JSON.stringify({
              action: "v2_update_approval",
              passcode: v2AuthState.passcode,
              record: { case_uid: uid, lifecycle_stage: "已結案" }
            })
          }, 3);
          const closeJson = await closeRes.json();
          msg += closeJson.status === "success"
            ? "\n已填報實際完工日，執行狀態已更新為『已完工』（本年度案件仍保留於進度管考清單中）。"
            : "\n已填報實際完工日，執行狀態已更新為『已完工』（本年度案件仍保留於進度管考清單中；主表結案狀態待系統管理同步）。";
        } catch (_) {
          msg += "\n已填報實際完工日，執行狀態已更新為『已完工』（本年度案件仍保留於進度管考清單中；主表結案同步連線逾時，請稍後核對）。";
        }
      }
      const target = (v2ActiveCases || []).find(x => x.case_uid === uid);
      if (target) Object.assign(target, record, record["實際完工日"] ? { lifecycle_stage: "已結案" } : {});
      if (typeof renderProgressView === "function") renderProgressView();
      document.getElementById("modalV2ProgressEdit").classList.add("hidden");
      window.WraIdbCache?.updateCachedSheetData?.("cases_approved", v2ActiveCases);
      alert(msg);
      window.WraIdbCache?.triggerBackgroundSync?.("lifecycle");
    } else {
      alert(json.message || "儲存失敗");
    }
  } catch (err) {
    alert("儲存失敗：" + err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "儲存期程"; }
  }
}

function buildDayOptionsHtml(selectedVal) {
  const sel = parseInt(selectedVal, 10) || 1;
  let out = "";
  for (let d = 1; d <= 28; d++) {
    out += `<option value="${d}" ${d === sel ? "selected" : ""}>每月 ${d} 日</option>`;
  }
  return out;
}

function openBranchContactsModal() {
  if (!isProgressHeadquartersAdmin()) return;
  ensureV2ProgressModals();

  const tbody = document.getElementById("tbodyBranchContacts");
  if (tbody) {
    tbody.innerHTML = V2_BRANCH_KEYS.map(k => {
      const found = (v2BranchContacts || []).find(x => v2NormBranch(x.branch_key) === k) || {};
      return `
        <tr>
          <td class="p-1.5 font-bold text-center whitespace-nowrap">${v2DisplayBranch(k)}</td>
          <td class="p-1.5"><input data-bkey="${k}" data-field="contact_name" type="text" value="${escapeHtmlAttr(found.contact_name || "")}" placeholder="承辦人姓名" class="w-full border border-[#1D3557]/20 rounded px-2 py-1" /></td>
          <td class="p-1.5"><input data-bkey="${k}" data-field="contact_email" type="email" value="${escapeHtmlAttr(found.contact_email || "")}" placeholder="分署窗口 Email" class="w-full border border-[#1D3557]/20 rounded px-2 py-1 font-mono" /></td>
          <td class="p-1.5"><input data-bkey="${k}" data-field="cc_email" type="text" value="${escapeHtmlAttr(found.cc_email || "")}" placeholder="分署主管科長 Email（僅逾期稽催副本 CC）" class="w-full border border-[#1D3557]/20 rounded px-2 py-1 font-mono" /></td>
        </tr>`;
    }).join("");
  }

  const defaultUrl = (v2BranchContacts[0] && v2BranchContacts[0].system_url) || window.location.href.split("#")[0];
  const urlInp = document.getElementById("txtBranchContactSysUrl");
  if (urlInp) urlInp.value = defaultUrl;
  document.getElementById("modalBranchContacts").classList.remove("hidden");
}

function openBatchControlDateModal() {
  if (!isProgressHeadquartersAdmin()) return;
  ensureV2ProgressModals();
  const yrLbl = document.getElementById("lblBatchControlYear");
  if (yrLbl) {
    const latestYr = typeof getLatestApprovedYear === "function" ? String(getLatestApprovedYear() || "").trim() : "";
    if (latestYr) yrLbl.textContent = latestYr;
  }
  document.getElementById("modalBatchControlDate").classList.remove("hidden");
}

async function saveBranchContactsSettings() {
  if (!isProgressHeadquartersAdmin()) return;
  const sysUrl = document.getElementById("txtBranchContactSysUrl")?.value.trim() || "";
  const contacts = V2_BRANCH_KEYS.map(k => {
    const getVal = f => document.querySelector(`#tbodyBranchContacts input[data-bkey="${k}"][data-field="${f}"]`)?.value.trim() || "";
    return {
      branch_key: k, contact_name: getVal("contact_name"),
      contact_email: getVal("contact_email"), cc_email: getVal("cc_email"), system_url: sysUrl
    };
  });

  const btn = document.getElementById("btnSaveBranchContacts");
  if (btn) { btn.disabled = true; btn.textContent = "儲存中..."; }
  try {
    const res = await window.fetchGasWithRetry(GAS_API_URL, {
      method: "POST",
      body: JSON.stringify({ action: "v2_save_branch_contacts", role: v2AuthState.role, passcode: v2AuthState.passcode, contacts })
    }, 3);
    const json = await res.json();
    if (json.status === "success") {
      document.getElementById("modalBranchContacts").classList.add("hidden");
      alert(json.message);
      window.WraIdbCache?.triggerBackgroundSync?.("lifecycle");
    } else {
      alert(json.message || "儲存失敗");
    }
  } catch (err) {
    alert("儲存失敗：" + err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "儲存設定"; }
  }
}

function ensureV2ProgressModals() {
  if (!document.getElementById("modalV2ProgressEdit")) {
    const d = document.createElement("div");
    d.innerHTML = `
      <div id="modalV2ProgressEdit" data-tab-key="progress" class="hidden fixed inset-0 bg-[#1D3557]/65 flex items-center justify-center z-50 p-4">
        <div class="bg-[#F7F5F0] rounded-lg shadow-xl p-5 w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-3 text-xs">
          <div class="flex items-center justify-between border-b border-[#1D3557]/15 pb-2">
            <h2 id="progEdModalTitle" class="text-base font-bold text-[#1D3557]">工程進度管考填報</h2>
            <button type="button" onclick="document.getElementById('modalV2ProgressEdit').classList.add('hidden')" class="text-xs font-bold text-[#1D3557]/60 hover:text-[#1D3557]">關閉</button>
          </div>
          <input type="hidden" id="progEdUid" />
          <div id="progEdCaseHeader" class="bg-[#FAF3E0] border border-[#005F99]/20 rounded p-2.5"></div>
          <div class="bg-white border border-[#1D3557]/15 rounded p-3 space-y-2.5">
            <div class="font-bold text-[#005F99] border-b border-slate-100 pb-1">1. 關鍵期程填報（管控日、決標、開工、完工）</div>
            <div class="pb-2 border-b border-slate-100">
              <label for="progEdControlDate" class="font-bold block mb-1 text-[#1D3557]">發包管控日</label>
              <div class="flex flex-wrap items-center gap-1.5">
                <input id="progEdControlDate" type="date" class="w-48 border border-[#005F99]/35 bg-white disabled:bg-slate-100 disabled:text-slate-500 rounded px-2 py-1 font-mono" />
                <span id="progEdControlDateHint" class="hidden text-[10px] text-amber-700 font-medium ml-1">（僅署端管考人員可調整管控日）</span>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div><label class="font-bold block mb-1 text-[#1D3557]">預定決標日期</label><input id="progEdPlanBid" type="date" class="w-full border border-[#1D3557]/25 bg-white rounded px-2 py-1 font-mono" /></div>
              <div><label class="font-bold block mb-1 text-[#005F99]">實際決標日期</label><input id="progEdActBid" type="date" class="w-full border border-[#005F99]/35 bg-white rounded px-2 py-1 font-mono" /></div>
              <div><label class="font-bold block mb-1 text-[#1D3557]">預定開工日期</label><input id="progEdPlanStart" type="date" class="w-full border border-[#1D3557]/25 bg-white rounded px-2 py-1 font-mono" /></div>
              <div><label class="font-bold block mb-1 text-[#005F99]">實際開工日期</label><input id="progEdActStart" type="date" class="w-full border border-[#005F99]/35 bg-white rounded px-2 py-1 font-mono" /></div>
              <div><label class="font-bold block mb-1 text-[#1D3557]">預定完工日期</label><input id="progEdPlanEnd" type="date" class="w-full border border-[#1D3557]/25 bg-white rounded px-2 py-1 font-mono" /></div>
              <div><label class="font-bold block mb-1 text-[#005F99]">實際完工日期</label><input id="progEdActEnd" type="date" class="w-full border border-[#005F99]/35 bg-white rounded px-2 py-1 font-mono" /></div>
            </div>
          </div>
          <div class="bg-white border border-[#1D3557]/15 rounded p-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <label for="progEdPccId" class="font-bold text-[#1D3557]">2. PCC 標案案號（選填）</label>
              <input id="progEdPccId" type="text" placeholder="保留供後續 API 介接" class="border border-[#1D3557]/20 rounded px-2 py-1 font-mono text-[11px] w-56" />
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-1">
            <button type="button" onclick="document.getElementById('modalV2ProgressEdit').classList.add('hidden')" class="px-3 py-1.5 bg-white border border-[#1D3557]/20 rounded font-bold">關閉</button>
            <button type="button" id="btnSaveProgressEdit" onclick="saveV2ProgressEdit()" class="tab-primary-btn px-4 py-1.5 rounded font-bold">儲存期程</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(d.firstElementChild);
  }

  if (!document.getElementById("modalBranchContacts")) {
    const d = document.createElement("div");
    d.innerHTML = `
      <div id="modalBranchContacts" data-tab-key="progress" class="hidden fixed inset-0 bg-[#1D3557]/65 flex items-center justify-center z-50 p-4">
        <div class="bg-[#F7F5F0] rounded-lg shadow-xl p-5 w-full max-w-4xl max-h-[90vh] overflow-y-auto space-y-3 text-xs">
          <div class="flex items-center justify-between border-b border-[#1D3557]/15 pb-2">
            <h2 class="text-base font-bold text-[#1D3557]">分署窗口與主管科長信箱設定</h2>
            <button type="button" onclick="document.getElementById('modalBranchContacts').classList.add('hidden')" class="text-xs font-bold text-[#1D3557]/60 hover:text-[#1D3557]">關閉</button>
          </div>
          <div class="bg-[#FAF3E0] border border-[#005F99]/20 rounded px-3 py-2 flex items-center gap-2">
            <label for="txtBranchContactSysUrl" class="font-bold shrink-0 text-[#1D3557]">信件內附系統網址：</label>
            <input id="txtBranchContactSysUrl" type="text" class="flex-1 border border-[#1D3557]/20 bg-white rounded px-2 py-1 font-mono" />
          </div>
          <div class="overflow-x-auto bg-white border border-[#1D3557]/15 rounded">
            <table class="w-full text-xs border-collapse">
              <thead>
                <tr>
                  <th class="p-2 text-center">分署別</th>
                  <th class="p-2 text-left">承辦窗口姓名</th>
                  <th class="p-2 text-left">收件人 Email（必填才會發信）</th>
                  <th class="p-2 text-left">分署主管科長 Email（僅逾期稽催副本 CC）</th>
                </tr>
              </thead>
              <tbody id="tbodyBranchContacts" class="divide-y divide-slate-200"></tbody>
            </table>
          </div>
          <div class="flex justify-end gap-2 pt-1">
            <button type="button" onclick="document.getElementById('modalBranchContacts').classList.add('hidden')" class="px-3 py-1.5 bg-white border border-[#1D3557]/20 rounded font-bold">取消</button>
            <button type="button" id="btnSaveBranchContacts" onclick="saveBranchContactsSettings()" class="tab-primary-btn px-4 py-1.5 rounded font-bold">儲存設定</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(d.firstElementChild);
  }

  if (!document.getElementById("modalBatchControlDate")) {
    const d = document.createElement("div");
    d.innerHTML = `
      <div id="modalBatchControlDate" data-tab-key="progress" class="hidden fixed inset-0 bg-[#1D3557]/65 flex items-center justify-center z-50 p-4">
        <div class="bg-[#F7F5F0] rounded-lg shadow-xl p-5 w-full max-w-lg space-y-3 text-xs">
          <div class="flex items-center justify-between border-b border-[#1D3557]/15 pb-2">
            <h2 class="text-base font-bold text-[#1D3557]">發包管控日批次設定</h2>
            <button type="button" onclick="document.getElementById('modalBatchControlDate').classList.add('hidden')" class="text-xs font-bold text-[#1D3557]/60 hover:text-[#1D3557]">關閉</button>
          </div>
          <div class="bg-white border border-[#005F99]/20 rounded p-3.5 space-y-3">
            <div>
              <label for="txtBatchControlDate" class="font-bold block mb-1 text-[#1D3557]">統一發包管控日（YYYY-MM-DD）</label>
              <input id="txtBatchControlDate" type="date" class="w-48 border border-[#005F99]/35 bg-white rounded px-2 py-1 font-mono" />
            </div>
            <div class="space-y-1.5 text-[#1D3557]">
              <div class="font-bold text-[#005F99]">套用模式</div>
              <label class="flex items-center gap-1.5 cursor-pointer"><input type="radio" name="batchControlMode" value="blank_only" checked class="accent-[#005F99]" /><span>僅填入尚未設定管控日之案件</span></label>
              <label class="flex items-center gap-1.5 cursor-pointer"><input type="radio" name="batchControlMode" value="overwrite_all" class="accent-[#005F99]" /><span>覆蓋全部 <span id="lblBatchControlYear">115</span> 年度先期案件</span></label>
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-1">
            <button type="button" onclick="document.getElementById('modalBatchControlDate').classList.add('hidden')" class="px-3 py-1.5 bg-white border border-[#1D3557]/20 rounded font-bold">取消</button>
            <button type="button" id="btnSubmitBatchControlDate" onclick="submitBatchControlDate()" class="tab-primary-btn px-4 py-1.5 rounded font-bold">執行批次套用</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(d.firstElementChild);
  }
}
