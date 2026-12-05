/**
 * 治水雲庫 V2 — ② 工程進度管考稽催通報、LINE 範本編修與自動排程彈窗模組
 * 統一依 progressSettings.scope_mode 口徑計算統計，並支援跨裝置同步預設範本與排程參數
 */

const DEFAULT_LINE_REMINDER_TEMPLATE = [
  "【治水雲庫 V2｜{月份}工程進度管考提醒】",
  "納管範圍：{納管範圍}（已簽認 {已簽認數} / {應填分署數} 分署）",
  "請各分署於每月 {截止日} 日前完成純工程期程填報並點擊「確認完成本月填報」。",
  "未簽認分署：{未簽認分署}",
  "各分署待補／逾期統計：",
  "{逾期統計}"
].join("\n");

function getProgressNotifyScopeMode() {
  return String(v2ProgressSettings?.scope_mode || "initial").trim() === "all" ? "all" : "initial";
}

function getProgressNotifyScopedCases() {
  const allEng = getAllPureEngActiveCases();
  if (getProgressNotifyScopeMode() === "all") return allEng;
  return typeof filterProgressCasesByPhase === "function"
    ? filterProgressCasesByPhase(allEng, "先期")
    : allEng;
}

function formatProgressScheduleSummary() {
  if (String(v2ProgressSettings?.auto_enabled) === "0") return "已停用";
  const rDay = parseInt(v2ProgressSettings?.reminder_day, 10) || 1;
  const dDay = parseInt(v2ProgressSettings?.deadline_day, 10) || 5;
  const oDay = parseInt(v2ProgressSettings?.overdue_day, 10) || 6;
  const hr = parseInt(v2ProgressSettings?.send_hour, 10);
  const hourStr = String(Number.isFinite(hr) ? hr : 9).padStart(2, "0");
  return `${rDay}/${dDay}/${oDay} 日 ${hourStr}:00`;
}

function buildLineTemplateVars() {
  const curMonth = getProgressCurrentRocMonth();
  const mParts = curMonth.split("-");
  const monthLabel = mParts.length === 2 ? `${mParts[0]} 年 ${parseInt(mParts[1], 10)} 月` : curMonth;
  const deadlineDay = parseInt(v2ProgressSettings?.deadline_day, 10) || 5;
  const latestYr = String(getLatestApprovedYear() || (mParts[0] || "115")).trim();
  const scopeMode = getProgressNotifyScopeMode();
  const scopeLabel = scopeMode === "all" ? `${latestYr} 年度先期＋增辦純工程` : `${latestYr} 年度先期純工程`;
  const scopedCases = getProgressNotifyScopedCases();
  const todayStr = getTodayIsoDateStr();
  const signedSet = new Set(
    (v2ProgressSignoffs || []).filter(s => String(s.roc_month).trim() === curMonth).map(s => v2NormBranch(s.branch_key))
  );

  let activeBranchCount = 0;
  let signedBranchCount = 0;
  const unsignedNames = [];
  const detailLines = [];

  V2_BRANCH_KEYS.forEach(bKey => {
    const bCases = scopedCases.filter(c => v2NormBranch(c["分署"]) === bKey);
    if (!bCases.length) return;
    activeBranchCount++;
    const isSigned = signedSet.has(bKey);
    if (isSigned) signedBranchCount++;
    else unsignedNames.push(v2DisplayBranch(bKey));

    const pendingCnt = bCases.filter(c => !isProgressCompletedCase(c) && checkCasePendingIssues(c, todayStr, curMonth).length > 0).length;
    const overdueCtrlCnt = bCases.filter(c => typeof isProgressControlOverdue === "function" && isProgressControlOverdue(c, todayStr)).length;
    if (!isSigned || pendingCnt > 0 || overdueCtrlCnt > 0) {
      const notes = [];
      if (pendingCnt > 0) notes.push(`待補／未更新 ${pendingCnt} 件`);
      if (overdueCtrlCnt > 0) notes.push(`逾管控日 ${overdueCtrlCnt} 件`);
      detailLines.push(`・${v2DisplayBranch(bKey)}：${isSigned ? "已簽認" : "未簽認"}${notes.length ? `（${notes.join("、")}）` : ""}`);
    }
  });

  return {
    "月份": monthLabel,
    "截止日": String(deadlineDay),
    "納管範圍": scopeLabel,
    "未簽認分署": unsignedNames.length ? unsignedNames.join("、") : "無（全數已完成簽認）",
    "逾期統計": detailLines.length ? detailLines.join("\n") : "各分署均已完成填報且無缺漏或逾期項目。",
    "應填分署數": String(activeBranchCount),
    "已簽認數": String(signedBranchCount)
  };
}

function renderLineReminderMessage(templateStr) {
  const tpl = String(templateStr || "").trim() || DEFAULT_LINE_REMINDER_TEMPLATE;
  const vars = buildLineTemplateVars();
  const sysUrl = window.location.href.split("#")[0];
  let out = tpl.replace(/\{(月份|截止日|納管範圍|未簽認分署|逾期統計|應填分署數|已簽認數)\}/g, (_, k) => vars[k] ?? "");
  if (!out.includes(sysUrl) && !out.includes("系統網址")) {
    out += `\n系統網址：${sysUrl}`;
  }
  return out;
}

function openLineReminderModal() {
  ensureV2NotifyModals();
  const isHq = isProgressHeadquartersAdmin();
  const customTpl = String(v2ProgressSettings?.line_template || "").trim();
  const activeTpl = customTpl || DEFAULT_LINE_REMINDER_TEMPLATE;
  const scopeLabel = getProgressNotifyScopeMode() === "all" ? "先期＋增辦案件" : "僅先期案件（預設）";

  const scopeBadge = document.getElementById("lblLineModalScope");
  if (scopeBadge) scopeBadge.textContent = `納管範圍：${scopeLabel}`;
  const previewEl = document.getElementById("txtLinePreviewBody");
  if (previewEl) previewEl.value = renderLineReminderMessage(activeTpl);

  const tplSec = document.getElementById("secLineTemplateEditor");
  const tplInput = document.getElementById("txtLineDefaultTemplate");
  if (tplSec) {
    tplSec.classList.toggle("hidden", !isHq);
    tplSec.open = false;
  }
  if (tplInput) tplInput.value = activeTpl;
  document.getElementById("modalLineReminder").classList.remove("hidden");
}

function copyLineProgressReminder() {
  openLineReminderModal();
}

function refreshLinePreviewFromTemplateInput() {
  const tplInput = document.getElementById("txtLineDefaultTemplate");
  const previewEl = document.getElementById("txtLinePreviewBody");
  if (tplInput && previewEl) previewEl.value = renderLineReminderMessage(tplInput.value);
}

function copyLinePreviewToClipboard() {
  const msg = String(document.getElementById("txtLinePreviewBody")?.value || "").trim();
  if (!msg) return alert("無可複製之催報內容");
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    navigator.clipboard.writeText(msg).then(() => {
      alert("已複製 LINE 催報內容，可直接貼上群組發送。");
    }).catch(() => {
      prompt("請手動複製以下 LINE 催報內容：", msg);
    });
  } else {
    prompt("請手動複製以下 LINE 催報內容：", msg);
  }
}

async function saveLineDefaultTemplate(isReset) {
  if (!isProgressHeadquartersAdmin()) return;
  const tplInput = document.getElementById("txtLineDefaultTemplate");
  const payloadTpl = isReset ? "" : String(tplInput?.value || "").trim();
  if (isReset && !confirm("確定還原為系統預設 LINE 催報範本（將清除全署自訂預設範本）？")) return;
  if (!isReset && !payloadTpl) return alert("範本內容不可為空；若需清除請點擊「還原系統預設」");

  const btn = document.getElementById(isReset ? "btnResetLineTemplate" : "btnSaveLineTemplate");
  const orig = btn ? btn.textContent : "";
  if (btn) { btn.disabled = true; btn.textContent = "處理中..."; }
  try {
    const res = await window.fetchGasWithRetry(GAS_API_URL, {
      method: "POST",
      body: JSON.stringify({
        action: "v2_save_line_template", role: v2AuthState.role,
        passcode: v2AuthState.passcode, line_template: payloadTpl
      })
    }, 3);
    const json = await res.json();
    if (json.status === "success") {
      v2ProgressSettings.line_template = payloadTpl;
      if (typeof v2Data !== "undefined" && v2Data) v2Data.progressSettings = Object.assign({}, v2ProgressSettings);
      const nextTpl = payloadTpl || DEFAULT_LINE_REMINDER_TEMPLATE;
      if (tplInput) tplInput.value = nextTpl;
      const previewEl = document.getElementById("txtLinePreviewBody");
      if (previewEl) previewEl.value = renderLineReminderMessage(nextTpl);
      alert(json.message || (isReset ? "已還原系統預設範本" : "已儲存為全署共用預設範本"));
    } else {
      alert(json.message || "儲存範本失敗");
    }
  } catch (err) {
    alert("儲存範本失敗：" + err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = orig; }
  }
}

function buildHourOptionsHtml(selectedHour) {
  const sel = Number.isFinite(parseInt(selectedHour, 10)) ? parseInt(selectedHour, 10) : 9;
  let out = "";
  for (let h = 8; h <= 18; h++) {
    const label = `${String(h).padStart(2, "0")}:00`;
    out += `<option value="${h}" ${h === sel ? "selected" : ""}>${label}</option>`;
  }
  return out;
}

function openProgressScheduleModal() {
  if (!isProgressHeadquartersAdmin()) return;
  ensureV2NotifyModals();
  document.getElementById("chkSchedAutoEnabled").checked = String(v2ProgressSettings.auto_enabled) !== "0";
  document.getElementById("chkSchedOverdueRepeat").checked = String(v2ProgressSettings.overdue_daily_repeat) !== "0";
  document.getElementById("selSchedReminderDay").innerHTML = buildDayOptionsHtml(v2ProgressSettings.reminder_day || 1);
  document.getElementById("selSchedDeadlineDay").innerHTML = buildDayOptionsHtml(v2ProgressSettings.deadline_day || 5);
  document.getElementById("selSchedOverdueDay").innerHTML = buildDayOptionsHtml(v2ProgressSettings.overdue_day || 6);
  document.getElementById("selSchedSendHour").innerHTML = buildHourOptionsHtml(v2ProgressSettings.send_hour || 9);

  const scopeMode = getProgressNotifyScopeMode();
  document.querySelectorAll('input[name="schedScopeMode"]').forEach(el => {
    el.checked = el.value === scopeMode;
  });
  document.getElementById("modalProgressSchedule").classList.remove("hidden");
}

async function saveProgressScheduleSettings() {
  if (!isProgressHeadquartersAdmin()) return;
  const settings = {
    auto_enabled: document.getElementById("chkSchedAutoEnabled")?.checked ? "1" : "0",
    overdue_daily_repeat: document.getElementById("chkSchedOverdueRepeat")?.checked ? "1" : "0",
    reminder_day: document.getElementById("selSchedReminderDay")?.value || "1",
    deadline_day: document.getElementById("selSchedDeadlineDay")?.value || "5",
    overdue_day: document.getElementById("selSchedOverdueDay")?.value || "6",
    send_hour: document.getElementById("selSchedSendHour")?.value || "9",
    scope_mode: document.querySelector('input[name="schedScopeMode"]:checked')?.value || "initial"
  };

  const btn = document.getElementById("btnSaveProgressSchedule");
  if (btn) { btn.disabled = true; btn.textContent = "儲存中..."; }
  try {
    const res = await window.fetchGasWithRetry(GAS_API_URL, {
      method: "POST",
      body: JSON.stringify({
        action: "v2_save_progress_schedule", role: v2AuthState.role,
        passcode: v2AuthState.passcode, settings
      })
    }, 3);
    const json = await res.json();
    if (json.status === "success") {
      v2ProgressSettings = Object.assign({}, v2ProgressSettings, settings);
      if (typeof v2Data !== "undefined" && v2Data) v2Data.progressSettings = Object.assign({}, v2ProgressSettings);
      const badge = document.getElementById("lblMenuSchedSummary");
      if (badge) badge.textContent = formatProgressScheduleSummary();
      document.getElementById("modalProgressSchedule").classList.add("hidden");
      if (typeof renderProgressView === "function") renderProgressView();
      alert(json.message || "自動排程設定已儲存");
      window.WraIdbCache?.triggerBackgroundSync?.("lifecycle");
    } else {
      alert(json.message || "儲存排程失敗");
    }
  } catch (err) {
    alert("儲存排程失敗：" + err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "儲存排程設定"; }
  }
}

function ensureV2NotifyModals() {
  if (!document.getElementById("modalLineReminder")) {
    const d = document.createElement("div");
    d.innerHTML = `
      <div id="modalLineReminder" data-tab-key="progress" class="hidden fixed inset-0 bg-[#1D3557]/65 flex items-center justify-center z-50 p-4">
        <div class="bg-[#F7F5F0] rounded-lg shadow-xl p-5 w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-3 text-xs">
          <div class="flex items-center justify-between border-b border-[#1D3557]/15 pb-2">
            <div class="flex items-center gap-2">
              <h2 class="text-base font-bold text-[#1D3557]">LINE 催報預覽與範本編修</h2>
              <span id="lblLineModalScope" class="px-2 py-0.5 rounded bg-[#EBF2F7] text-[#005F99] text-[11px] font-bold"></span>
            </div>
            <button type="button" onclick="document.getElementById('modalLineReminder').classList.add('hidden')" class="text-xs font-bold text-[#1D3557]/60 hover:text-[#1D3557]">關閉</button>
          </div>
          <div class="bg-white border border-[#1D3557]/15 rounded p-3 space-y-2">
            <div class="flex items-center justify-between">
              <label for="txtLinePreviewBody" class="font-bold text-[#005F99]">本次發送內容（可直接微調後複製）</label>
              <button type="button" onclick="copyLinePreviewToClipboard()" class="tab-primary-btn px-3 py-1 rounded font-bold">一鍵複製 LINE 催報內容</button>
            </div>
            <textarea id="txtLinePreviewBody" rows="9" class="w-full border border-[#1D3557]/20 rounded p-2 font-mono text-[11px] leading-relaxed bg-[#FAF9F6] text-[#1D3557]"></textarea>
          </div>
          <details id="secLineTemplateEditor" class="hidden bg-[#FAF3E0] border border-[#005F99]/25 rounded p-3 space-y-2">
            <summary class="font-bold text-[#005F99] cursor-pointer select-none">全署共用預設範本設定（僅署端管理／管考人員可調整）</summary>
            <div class="text-[11px] text-[#1D3557]/80 pt-1">可用變數：<code class="font-mono">{月份}</code>、<code class="font-mono">{截止日}</code>、<code class="font-mono">{納管範圍}</code>、<code class="font-mono">{未簽認分署}</code>、<code class="font-mono">{逾期統計}</code>、<code class="font-mono">{應填分署數}</code>、<code class="font-mono">{已簽認數}</code></div>
            <textarea id="txtLineDefaultTemplate" rows="6" oninput="refreshLinePreviewFromTemplateInput()" class="w-full border border-[#005F99]/30 rounded p-2 font-mono text-[11px] leading-relaxed bg-white text-[#1D3557]"></textarea>
            <div class="flex items-center justify-end gap-2">
              <button type="button" id="btnResetLineTemplate" onclick="saveLineDefaultTemplate(true)" class="px-3 py-1 rounded bg-white hover:bg-slate-100 text-[#1D3557] border border-[#1D3557]/25 font-bold">還原系統預設</button>
              <button type="button" id="btnSaveLineTemplate" onclick="saveLineDefaultTemplate(false)" class="px-3 py-1 rounded bg-[#005F99] hover:bg-[#004A78] text-white font-bold">儲存為預設範本</button>
            </div>
          </details>
          <div class="flex justify-end pt-1">
            <button type="button" onclick="document.getElementById('modalLineReminder').classList.add('hidden')" class="px-3 py-1.5 bg-white border border-[#1D3557]/20 rounded font-bold">關閉</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(d.firstElementChild);
  }

  if (!document.getElementById("modalProgressSchedule")) {
    const d = document.createElement("div");
    d.innerHTML = `
      <div id="modalProgressSchedule" data-tab-key="progress" class="hidden fixed inset-0 bg-[#1D3557]/65 flex items-center justify-center z-50 p-4">
        <div class="bg-[#F7F5F0] rounded-lg shadow-xl p-5 w-full max-w-xl max-h-[90vh] overflow-y-auto space-y-3 text-xs">
          <div class="flex items-center justify-between border-b border-[#1D3557]/15 pb-2">
            <h2 class="text-base font-bold text-[#1D3557]">自動排程與稽催納管範圍設定</h2>
            <button type="button" onclick="document.getElementById('modalProgressSchedule').classList.add('hidden')" class="text-xs font-bold text-[#1D3557]/60 hover:text-[#1D3557]">關閉</button>
          </div>
          <div class="bg-white border border-[#1D3557]/15 rounded p-3.5 space-y-3">
            <div class="font-bold text-[#005F99]">1. 自動排程開關</div>
            <div class="space-y-1.5 text-[#1D3557]">
              <label class="flex items-center gap-1.5 cursor-pointer font-medium"><input id="chkSchedAutoEnabled" type="checkbox" class="rounded accent-[#005F99]" /><span>啟用每月自動排程</span></label>
              <label class="flex items-center gap-1.5 cursor-pointer font-medium"><input id="chkSchedOverdueRepeat" type="checkbox" class="rounded accent-[#005F99]" /><span>逾期稽催日後，每日重複催報尚未簽認或尚有缺漏之分署</span></label>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 border-t border-slate-100">
              <div><label for="selSchedReminderDay" class="font-bold block mb-1 text-[#005F99]">每月提醒日</label><select id="selSchedReminderDay" class="w-full border border-[#1D3557]/25 bg-white rounded px-2 py-1"></select></div>
              <div><label for="selSchedDeadlineDay" class="font-bold block mb-1 text-[#1D3557]">填報截止日</label><select id="selSchedDeadlineDay" class="w-full border border-[#1D3557]/25 bg-white rounded px-2 py-1"></select></div>
              <div><label for="selSchedOverdueDay" class="font-bold block mb-1 text-[#C2410C]">逾期稽催起始日</label><select id="selSchedOverdueDay" class="w-full border border-[#1D3557]/25 bg-white rounded px-2 py-1"></select></div>
              <div><label for="selSchedSendHour" class="font-bold block mb-1 text-[#1D3557]">每日發送時段</label><select id="selSchedSendHour" class="w-full border border-[#1D3557]/25 bg-white rounded px-2 py-1 font-mono"></select></div>
            </div>
          </div>
          <div class="bg-[#FAF3E0] border border-[#005F99]/20 rounded p-3.5 space-y-2">
            <div class="font-bold text-[#005F99]">2. 稽催納管範圍</div>
            <div class="flex flex-wrap items-center gap-4 text-[#1D3557]">
              <label class="inline-flex items-center gap-1.5 cursor-pointer font-medium"><input type="radio" name="schedScopeMode" value="initial" checked class="accent-[#005F99]" /><span>僅先期案件（預設）</span></label>
              <label class="inline-flex items-center gap-1.5 cursor-pointer font-medium"><input type="radio" name="schedScopeMode" value="all" class="accent-[#005F99]" /><span>先期＋增辦案件</span></label>
            </div>
            <div class="text-[11px] text-[#1D3557]/70">同步套用於自動排程、手動提醒／逾期信及 LINE 催報統計。</div>
          </div>
          <div class="flex justify-end gap-2 pt-1">
            <button type="button" onclick="document.getElementById('modalProgressSchedule').classList.add('hidden')" class="px-3 py-1.5 bg-white border border-[#1D3557]/20 rounded font-bold">取消</button>
            <button type="button" id="btnSaveProgressSchedule" onclick="saveProgressScheduleSettings()" class="tab-primary-btn px-4 py-1.5 rounded font-bold">儲存排程設定</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(d.firstElementChild);
  }
}
