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

  const btn = document.getElementById("btnSaveProgressEdit");
  if (btn) { btn.disabled = true; btn.textContent = "儲存中..."; }
  try {
    const res = await fetch(GAS_API_URL, {
      method: "POST",
      body: JSON.stringify({
        action: "v2_progress_update", role: v2AuthState.role,
        branch: v2AuthState.branch, passcode: v2AuthState.passcode, record
      })
    });
    const json = await res.json();
    if (json.status === "success") {
      let msg = json.message || "期程已儲存";
      if (record["實際完工日"]) {
        try {
          const closeRes = await fetch(GAS_API_URL, {
            method: "POST",
            body: JSON.stringify({
              action: "v2_update_approval",
              passcode: v2AuthState.passcode,
              record: { case_uid: uid, lifecycle_stage: "已結案" }
            })
          });
          const closeJson = await closeRes.json();
          msg += closeJson.status === "success"
            ? "\n已填報實際完工日，執行狀態已更新為『已完工』（本年度案件仍保留於進度管考清單中）。"
            : "\n已填報實際完工日，執行狀態已更新為『已完工』（本年度案件仍保留於進度管考清單中；主表結案狀態待系統管理同步）。";
        } catch (_) {
          msg += "\n已填報實際完工日，執行狀態已更新為『已完工』（本年度案件仍保留於進度管考清單中；主表結案同步連線逾時，請稍後核對）。";
        }
      }
      document.getElementById("modalV2ProgressEdit").classList.add("hidden");
      alert(msg);
      await loadV2LifecycleData(false);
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

  document.getElementById("selSchedAutoEnabled").value = String(v2ProgressSettings.auto_enabled) === "0" ? "0" : "1";
  document.getElementById("selSchedReminderDay").innerHTML = buildDayOptionsHtml(v2ProgressSettings.reminder_day || 1);
  document.getElementById("selSchedDeadlineDay").innerHTML = buildDayOptionsHtml(v2ProgressSettings.deadline_day || 5);
  document.getElementById("selSchedOverdueDay").innerHTML = buildDayOptionsHtml(v2ProgressSettings.overdue_day || 6);
  document.getElementById("chkSchedOverdueRepeat").checked = String(v2ProgressSettings.overdue_daily_repeat) !== "0";

  const tbody = document.getElementById("tbodyBranchContacts");
  if (tbody) {
    tbody.innerHTML = V2_BRANCH_KEYS.map(k => {
      const found = (v2BranchContacts || []).find(x => v2NormBranch(x.branch_key) === k) || {};
      return `
        <tr>
          <td class="p-1.5 font-bold text-center whitespace-nowrap">${v2DisplayBranch(k)}</td>
          <td class="p-1.5"><input data-bkey="${k}" data-field="contact_name" type="text" value="${escapeHtmlAttr(found.contact_name || "")}" placeholder="承辦人姓名" class="w-full border border-[#1D3557]/20 rounded px-2 py-1" /></td>
          <td class="p-1.5"><input data-bkey="${k}" data-field="contact_email" type="email" value="${escapeHtmlAttr(found.contact_email || "")}" placeholder="分署窗口 Email" class="w-full border border-[#1D3557]/20 rounded px-2 py-1 font-mono" /></td>
          <td class="p-1.5"><input data-bkey="${k}" data-field="cc_email" type="text" value="${escapeHtmlAttr(found.cc_email || "")}" placeholder="署本部稽催 CC Email" class="w-full border border-[#1D3557]/20 rounded px-2 py-1 font-mono" /></td>
        </tr>`;
    }).join("");
  }

  const defaultUrl = (v2BranchContacts[0] && v2BranchContacts[0].system_url) || window.location.href.split("#")[0];
  const urlInp = document.getElementById("txtBranchContactSysUrl");
  if (urlInp) urlInp.value = defaultUrl;
  document.getElementById("modalBranchContacts").classList.remove("hidden");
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

  const settings = {
    auto_enabled: document.getElementById("selSchedAutoEnabled")?.value || "1",
    reminder_day: document.getElementById("selSchedReminderDay")?.value || "1",
    deadline_day: document.getElementById("selSchedDeadlineDay")?.value || "5",
    overdue_day: document.getElementById("selSchedOverdueDay")?.value || "6",
    overdue_daily_repeat: document.getElementById("chkSchedOverdueRepeat")?.checked ? "1" : "0"
  };

  const btn = document.getElementById("btnSaveBranchContacts");
  if (btn) { btn.disabled = true; btn.textContent = "儲存中..."; }
  try {
    const res = await fetch(GAS_API_URL, {
      method: "POST",
      body: JSON.stringify({ action: "v2_save_branch_contacts", passcode: v2AuthState.passcode, contacts, settings })
    });
    const json = await res.json();
    if (json.status === "success") {
      document.getElementById("modalBranchContacts").classList.add("hidden");
      alert(json.message);
      await loadV2LifecycleData(false);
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
            <div class="font-bold text-[#005F99] border-b border-slate-100 pb-1">1. 關鍵期程填報（決標、開工、完工）</div>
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
            <h2 class="text-base font-bold text-[#1D3557]">月報自動通報排程與各分署窗口 Email 設定</h2>
            <button type="button" onclick="document.getElementById('modalBranchContacts').classList.add('hidden')" class="text-xs font-bold text-[#1D3557]/60 hover:text-[#1D3557]">關閉</button>
          </div>
          <div class="bg-[#FAF3E0] border border-[#005F99]/20 rounded p-3 space-y-2.5">
            <div class="font-bold text-[#005F99]">1. 每月自動通報與稽催日期規則（管考人員可隨時調整）</div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div><label class="font-bold block mb-1 text-[#1D3557]">自動發信排程狀態</label><select id="selSchedAutoEnabled" class="w-full border border-[#1D3557]/25 bg-white rounded px-2 py-1 font-bold text-[#1D3557]"><option value="1">啟用自動排程</option><option value="0">暫停（僅手動發信）</option></select></div>
              <div><label class="font-bold block mb-1 text-[#005F99]">每月例行提醒日</label><select id="selSchedReminderDay" class="w-full border border-[#1D3557]/25 bg-white rounded px-2 py-1"></select></div>
              <div><label class="font-bold block mb-1 text-[#1D3557]">每月填報截止日</label><select id="selSchedDeadlineDay" class="w-full border border-[#1D3557]/25 bg-white rounded px-2 py-1"></select></div>
              <div><label class="font-bold block mb-1 text-[#ED6D35]">每月逾期稽催日</label><select id="selSchedOverdueDay" class="w-full border border-[#1D3557]/25 bg-white rounded px-2 py-1"></select></div>
            </div>
            <label class="inline-flex items-center gap-1.5 cursor-pointer font-medium text-[#1D3557] pt-1">
              <input id="chkSchedOverdueRepeat" type="checkbox" class="rounded accent-[#005F99]" />
              <span>逾期稽催日後，每日持續自動稽催尚未完成簽認之分署（直到該分署簽認完成為止）</span>
            </label>
            <div class="flex items-center gap-2 pt-1 border-t border-[#1D3557]/10">
              <label class="font-bold shrink-0">信件內附系統網址：</label>
              <input id="txtBranchContactSysUrl" type="text" class="flex-1 border border-[#1D3557]/20 bg-white rounded px-2 py-1 font-mono" />
            </div>
          </div>
          <div class="overflow-x-auto bg-white border border-[#1D3557]/15 rounded">
            <table class="w-full text-xs border-collapse">
              <thead>
                <tr>
                  <th class="p-2 text-center">分署別</th>
                  <th class="p-2 text-left">承辦窗口姓名</th>
                  <th class="p-2 text-left">收件人 Email（必填才會發信）</th>
                  <th class="p-2 text-left">副本 CC Email（署本部管考人員）</th>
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
}
