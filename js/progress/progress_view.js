/**
 * 治水雲庫 V2 — ② 工程進度管考視圖渲染模組
 * 負責主次先期／增辦戰情橫幅、階段與多維篩選列、7 欄排序表頭與 12 欄管考列表
 */

const PROG_SORT_KEYS = ["branch", "eng_code", "stage", "control_date", "bid_date", "start_date", "end_date"];

function buildProgressWarBannerHtml(ctx) {
  const {
    latestYr, xianqiCounts, zengbanCount, isBranchUser, isHq, myBranchKey, monthLabel,
    deadlineDay, reminderDay, overdueDay, isAutoEnabled, pendingCnt,
    signedBranchSet, activeBranches, curMonth
  } = ctx;

  const leftHtml = `
    <div class="prog-war-left">
      <span class="prog-war-title">${escapeHtmlAttr(latestYr)} 年度先期管考（<span class="tabular-nums">${xianqiCounts.total}</span> 件）</span>
      <button type="button" class="prog-stat-chip is-prebid" data-prog-stage="未發包" onclick="quickFilterProgressStage('未發包')">未發包 <span class="prog-chip-num">${xianqiCounts.prebid}</span></button>
      <button type="button" class="prog-stat-chip" data-prog-stage="已決標待開工" onclick="quickFilterProgressStage('已決標待開工')">已決標待開工 <span class="prog-chip-num">${xianqiCounts.awarded}</span></button>
      <button type="button" class="prog-stat-chip" data-prog-stage="施工中" onclick="quickFilterProgressStage('施工中')">施工中 <span class="prog-chip-num">${xianqiCounts.building}</span></button>
      <button type="button" class="prog-stat-chip" data-prog-stage="已完工" onclick="quickFilterProgressStage('已完工')">已完工 <span class="prog-chip-num">${xianqiCounts.done}</span></button>
      <span class="prog-war-divider" aria-hidden="true"></span>
      <button type="button" id="btnProgZengbanToggle" class="prog-zengban-btn" onclick="toggleProgressZengbanMode()">增辦案件 <span class="tabular-nums">${zengbanCount}</span> 件</button>
    </div>`;

  if (isBranchUser) {
    const mySignRecord = (v2ProgressSignoffs || []).find(
      s => String(s.roc_month).trim() === curMonth && v2NormBranch(s.branch_key) === myBranchKey
    );
    const signTag = mySignRecord
      ? `<span class="px-1.5 py-0.5 rounded bg-[#EDF5F0] text-[#2F644C] border border-[#2F644C]/30 text-[11px] font-bold" title="簽認時間：${escapeHtmlAttr(mySignRecord.signed_at || "")}">已簽認</span>`
      : `<span class="px-1.5 py-0.5 rounded bg-[#FEF7E6] text-[#8A5A12] border border-[#B87D28]/35 text-[11px] font-bold">尚未簽認</span>`;

    return `
      <div class="prog-war-banner">
        ${leftHtml}
        <div class="prog-war-right">
          <span class="px-1.5 py-0.5 rounded bg-[#005F99] text-white text-[11px] font-bold">${v2DisplayBranch(myBranchKey)}</span>
          <span class="text-[11px] text-slate-600 whitespace-nowrap">${monthLabel}期限 ${deadlineDay} 日</span>
          <button type="button" onclick="quickFilterProgressAlert('PENDING')" class="px-2 py-0.5 rounded bg-white/80 hover:bg-[#005F99] text-[#005F99] hover:text-white border border-[#005F99]/35 text-[11px] font-bold transition whitespace-nowrap">待處理 <span class="tabular-nums">${pendingCnt}</span> 件</button>
          <button type="button" onclick="openLineReminderModal()" class="px-2 py-0.5 rounded bg-white/80 hover:bg-[#005F99] text-[#1D3557] hover:text-white border border-[#005F99]/30 text-[11px] font-bold transition whitespace-nowrap">LINE 催報</button>
          ${signTag}
          <button type="button" onclick="submitBranchMonthSignoff()" class="tab-primary-btn px-2.5 py-0.5 rounded text-[11px] font-bold whitespace-nowrap">確認完成本月填報</button>
        </div>
      </div>`;
  }

  const signedCount = activeBranches.filter(b => signedBranchSet.has(b)).length;
  const unsignedNames = activeBranches.filter(b => !signedBranchSet.has(b)).map(b => v2DisplayBranch(b));
  const unsignedTitle = unsignedNames.length
    ? `未簽認分署：${unsignedNames.join("、")}`
    : "全數分署皆已完成本月簽認";
  const schedSummary = typeof formatProgressScheduleSummary === "function"
    ? formatProgressScheduleSummary()
    : (isAutoEnabled ? `${reminderDay}/${deadlineDay}/${overdueDay} 日 09:00` : "已停用");
  const schedBadgeCls = isAutoEnabled ? "prog-sched-badge" : "prog-sched-badge is-disabled";

  return `
    <div class="prog-war-banner">
      ${leftHtml}
      <div class="prog-war-right">
        <span class="text-[11px] font-bold text-[#1D3557] whitespace-nowrap" title="${escapeHtmlAttr(unsignedTitle)}">${monthLabel}簽認 <strong class="text-[#005F99] tabular-nums">${signedCount} / ${activeBranches.length}</strong> 分署</span>
        ${isHq ? `
          <button type="button" id="btnProgControlDateModal" onclick="openBatchControlDateModal()" class="px-2 py-0.5 rounded bg-white hover:bg-[#005F99] text-[#005F99] hover:text-white border border-[#005F99] text-[11px] font-bold transition whitespace-nowrap">管控日設定</button>
          <div id="progNotifyDropdownWrap" class="prog-notify-wrap">
            <button type="button" id="btnProgNotifyMenu" onclick="toggleProgNotifyMenu(event)" aria-haspopup="true" aria-expanded="false" class="px-2 py-0.5 rounded bg-[#005F99] hover:bg-[#004A78] text-white text-[11px] font-bold transition whitespace-nowrap">稽催通報 ▾</button>
            <div id="progNotifyMenu" class="prog-notify-menu hidden" role="menu">
              <button type="button" role="menuitem" onclick="closeProgNotifyMenu(); openBranchContactsModal();" class="prog-notify-item"><span>分署窗口設定</span></button>
              <button type="button" role="menuitem" onclick="closeProgNotifyMenu(); openLineReminderModal();" class="prog-notify-item"><span>LINE 催報</span></button>
              <button type="button" role="menuitem" onclick="closeProgNotifyMenu(); triggerSendProgressEmail('reminder');" class="prog-notify-item"><span>發送提醒信</span></button>
              <button type="button" role="menuitem" onclick="closeProgNotifyMenu(); triggerSendProgressEmail('overdue');" class="prog-notify-item is-overdue"><span>發送逾期稽催</span></button>
              <div class="prog-notify-divider" role="separator"></div>
              <button type="button" role="menuitem" onclick="closeProgNotifyMenu(); openProgressScheduleModal();" class="prog-notify-item"><span>自動排程設定</span><span id="lblMenuSchedSummary" class="${schedBadgeCls}">${escapeHtmlAttr(schedSummary)}</span></button>
            </div>
          </div>
        ` : `
          <button type="button" onclick="openLineReminderModal()" class="px-2 py-0.5 rounded bg-white/80 hover:bg-[#005F99] text-[#1D3557] hover:text-white border border-[#005F99]/30 text-[11px] font-bold transition whitespace-nowrap">LINE 催報</button>
        `}
      </div>
    </div>`;
}

function renderProgressView() {
  const container = document.getElementById("viewProgress");
  if (!container) return;

  ensureV2ProgressModals();
  if (typeof ensureV2NotifyModals === "function") ensureV2NotifyModals();
  if (typeof syncProgressNavBadge === "function") syncProgressNavBadge();

  const prev = getProgressFilters();
  const isHq = isProgressHeadquartersAdmin();
  const isBranchUser = v2AuthState.role === "branch" && Boolean(v2AuthState.branch);
  const myBranchKey = isBranchUser ? v2NormBranch(v2AuthState.branch) : "";
  const allEng = getAllPureEngActiveCases();
  const scopedEng = isBranchUser ? allEng.filter(c => v2NormBranch(c["分署"]) === myBranchKey) : allEng;
  const todayStr = getTodayIsoDateStr();
  const curMonth = getProgressCurrentRocMonth();
  const mParts = curMonth.split("-");
  const monthLabel = mParts.length === 2 ? `${mParts[0]} 年 ${parseInt(mParts[1], 10)} 月` : curMonth;
  const latestYr = allEng.reduce((max, c) => {
    const y = parseInt(c["核定年度"], 10);
    return Number.isFinite(y) && y > max ? y : max;
  }, 0) || (parseInt(mParts[0], 10) || 115);

  const phaseInfo = typeof getProgressPhaseBreakdown === "function"
    ? getProgressPhaseBreakdown(scopedEng)
    : { total: scopedEng.length, xianqiCount: scopedEng.length, zengbanCount: 0, xianqiList: scopedEng, zengbanList: [] };
  const xianqiCounts = typeof getProgressStageCounts === "function"
    ? getProgressStageCounts(phaseInfo.xianqiList)
    : { total: phaseInfo.xianqiCount, prebid: 0, awarded: 0, building: 0, done: 0 };
  const zengbanCount = phaseInfo.zengbanCount;
  const scopedAllCount = phaseInfo.total;

  const pendingCnt = scopedEng.filter(
    c => !isProgressCompletedCase(c) && checkCasePendingIssues(c, todayStr, curMonth).length > 0
  ).length;
  const signedBranchSet = new Set(
    (v2ProgressSignoffs || []).filter(s => String(s.roc_month).trim() === curMonth).map(s => v2NormBranch(s.branch_key))
  );
  const notifyScopedEng = typeof getProgressNotifyScopedCases === "function" ? getProgressNotifyScopedCases() : allEng;
  const activeBranches = V2_BRANCH_KEYS.filter(b => notifyScopedEng.some(c => v2NormBranch(c["分署"]) === b));

  const bannerHtml = buildProgressWarBannerHtml({
    latestYr, xianqiCounts, zengbanCount, isBranchUser, isHq, myBranchKey, monthLabel, curMonth,
    pendingCnt, signedBranchSet, activeBranches,
    deadlineDay: parseInt(v2ProgressSettings.deadline_day, 10) || 5,
    reminderDay: parseInt(v2ProgressSettings.reminder_day, 10) || 1,
    overdueDay: parseInt(v2ProgressSettings.overdue_day, 10) || 6,
    isAutoEnabled: String(v2ProgressSettings.auto_enabled) === "1"
  });

  const branchSelectDisabled = isBranchUser ? "disabled" : "";
  const effectiveBranchVal = isBranchUser ? myBranchKey : prev.branch;
  const validPhases = ["先期", "增辦", "ALL"];
  const validStages = ["ALL", "未發包", "已決標待開工", "施工中", "已完工"];
  const validAlerts = ["ALL", "OVERDUE_CONTROL", "PENDING", "NO_PLAN_DATE"];

  container.innerHTML = `
    ${bannerHtml}
    <div class="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs">
      <div class="flex flex-wrap items-center gap-2">
        <select id="selProgPhase" onchange="onProgressPhaseChange()" class="border border-[#1D3557]/20 rounded px-2 py-1 bg-white text-[#1D3557] font-bold">
          <option value="先期">先期案件（預設）</option>
          <option value="增辦">增辦案件</option>
          <option value="ALL">全部階段（${scopedAllCount} 件）</option>
        </select>
        <select id="selProgBranch" onchange="renderProgressTableBody()" ${branchSelectDisabled} class="border border-[#1D3557]/20 rounded px-2 py-1 bg-white text-[#1D3557] disabled:bg-slate-100">
          <option value="ALL">全部分署</option>
          ${V2_BRANCH_KEYS.map(b => `<option value="${b}">${v2DisplayBranch(b)}</option>`).join("")}
        </select>
        <select id="selProgStage" onchange="renderProgressTableBody()" class="border border-[#1D3557]/20 rounded px-2 py-1 bg-white text-[#1D3557]">
          <option value="ALL">全部執行狀態</option>
          <option value="未發包">未發包</option>
          <option value="已決標待開工">已決標待開工</option>
          <option value="施工中">施工中</option>
          <option value="已完工">已完工</option>
        </select>
        <select id="selProgAlert" onchange="renderProgressTableBody()" class="border border-[#1D3557]/20 rounded px-2 py-1 bg-white text-[#1D3557]">
          <option value="ALL">全部預警篩選</option>
          <option value="OVERDUE_CONTROL">逾管控日</option>
          <option value="PENDING">待補期程或本月未更新</option>
          <option value="NO_PLAN_DATE">尚未填預定決標或完工日</option>
        </select>
        <input id="txtProgKeyword" type="text" oninput="renderProgressTableBody()" placeholder="案名 / 工程編號 / PCC 案號" class="border border-[#1D3557]/20 rounded px-2 py-1 bg-white w-52" />
      </div>
      <div class="flex items-center gap-2.5">
        <span id="lblProgRowCount" class="font-bold text-[#1D3557] tabular-nums whitespace-nowrap">共 0 件</span>
        <button type="button" onclick="exportProgressExcel()" class="tab-primary-btn px-3 py-1 rounded font-bold whitespace-nowrap">匯出進度管考表</button>
      </div>
    </div>

    <div class="prog-table-wrap">
      <table class="prog-table" style="min-width:1180px;">
        <colgroup>
          <col style="width:58px;" />
          <col style="width:76px;" />
          <col style="width:62px;" />
          <col />
          <col style="width:162px;" />
          <col style="width:92px;" />
          <col style="width:84px;" />
          <col style="width:104px;" />
          <col style="width:104px;" />
          <col style="width:104px;" />
          <col style="width:88px;" />
          <col style="width:52px;" />
        </colgroup>
        <thead class="sticky top-0 z-10">
          <tr>
            <th>年度/階段</th>
            <th>性質/類別</th>
            <th class="prog-th-sort" onclick="toggleProgressSort('branch')">分署別<span id="progSortArrow_branch" class="prog-sort-arrow">⇅</span></th>
            <th class="text-left">案件名稱</th>
            <th class="prog-th-sort" onclick="toggleProgressSort('eng_code')">工程編號<span id="progSortArrow_eng_code" class="prog-sort-arrow">⇅</span></th>
            <th class="prog-th-sort" onclick="toggleProgressSort('stage')">執行狀態<span id="progSortArrow_stage" class="prog-sort-arrow">⇅</span></th>
            <th class="prog-th-sort" onclick="toggleProgressSort('control_date')">管控日<span id="progSortArrow_control_date" class="prog-sort-arrow">⇅</span></th>
            <th class="prog-th-sort" onclick="toggleProgressSort('bid_date')">決標日<span id="progSortArrow_bid_date" class="prog-sort-arrow">⇅</span></th>
            <th class="prog-th-sort" onclick="toggleProgressSort('start_date')">開工日<span id="progSortArrow_start_date" class="prog-sort-arrow">⇅</span></th>
            <th class="prog-th-sort" onclick="toggleProgressSort('end_date')">完工日<span id="progSortArrow_end_date" class="prog-sort-arrow">⇅</span></th>
            <th>更新狀態</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody id="tbodyProgress"></tbody>
      </table>
    </div>`;

  const selPhase = document.getElementById("selProgPhase");
  if (selPhase) selPhase.value = validPhases.includes(prev.phase) ? prev.phase : "先期";
  if (document.getElementById("selProgBranch")) document.getElementById("selProgBranch").value = effectiveBranchVal;
  if (document.getElementById("selProgStage")) {
    document.getElementById("selProgStage").value = validStages.includes(prev.stage) ? prev.stage : "ALL";
  }
  if (document.getElementById("selProgAlert")) {
    document.getElementById("selProgAlert").value = validAlerts.includes(prev.alert) ? prev.alert : "ALL";
  }
  if (document.getElementById("txtProgKeyword")) document.getElementById("txtProgKeyword").value = prev.kw;
  renderProgressTableBody();
}

function syncProgressPhaseUi() {
  const activePhase = (document.getElementById("selProgPhase") || {}).value || "先期";
  const zengbanBtn = document.getElementById("btnProgZengbanToggle");
  if (zengbanBtn) {
    const isZengban = activePhase === "增辦";
    zengbanBtn.classList.toggle("is-active", isZengban);
    zengbanBtn.setAttribute("aria-pressed", isZengban ? "true" : "false");
  }
}

function syncProgressStageChips() {
  const activeStage = (document.getElementById("selProgStage") || {}).value || "ALL";
  document.querySelectorAll("#viewProgress .prog-stat-chip[data-prog-stage]").forEach(btn => {
    btn.classList.toggle("is-active", btn.getAttribute("data-prog-stage") === activeStage);
  });
}

function syncProgressSortArrows() {
  PROG_SORT_KEYS.forEach(key => {
    const el = document.getElementById(`progSortArrow_${key}`);
    if (!el) return;
    const arrow = typeof getProgressSortIndicator === "function" ? getProgressSortIndicator(key) : "⇅";
    const isActive = Boolean(
      (typeof progressSortState !== "undefined" && progressSortState && progressSortState.key === key && progressSortState.dir)
      || (arrow && arrow !== "⇅")
    );
    el.textContent = arrow || "⇅";
    el.classList.toggle("is-active", isActive);
  });
}

function renderProgressTableBody() {
  const tbody = document.getElementById("tbodyProgress");
  if (!tbody) return;

  syncProgressPhaseUi();
  syncProgressStageChips();
  syncProgressSortArrows();

  const rows = getFilteredProgressRows();
  const countEl = document.getElementById("lblProgRowCount");
  if (countEl) countEl.textContent = `共 ${rows.length.toLocaleString()} 件`;

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="12" class="py-8 text-center text-slate-400">無符合條件的工程管考案件</td></tr>`;
    return;
  }

  const todayStr = getTodayIsoDateStr();
  const curMonth = getProgressCurrentRocMonth();

  tbody.innerHTML = rows.map(c => {
    const derivedSt = deriveClientProgressStage(c);
    const isDoneCase = derivedSt === "已完工" || isProgressCompletedCase(c);
    const issues = isDoneCase ? [] : checkCasePendingIssues(c, todayStr, curMonth);
    const overdueIssues = issues.filter(i => i.startsWith("逾"));
    const missingIssues = issues.filter(i => !i.startsWith("逾") && i !== "本月未更新");
    const isUpdatedThisMonth = String(c["最後更新月份"] || "").trim() === curMonth;
    const canEdit = canEditSingleProgressCase(c);
    const pccId = String(c["pcc_tender_id"] || "").trim();
    const engCode = String(c["工程編號"] || "-").trim();
    const locMeta = [c["縣市"], c["溪別"]].filter(Boolean).join("・") || "-";
    const phaseLabel = typeof getProgressPhaseLabel === "function"
      ? getProgressPhaseLabel(c)
      : (String(c["核定梯次"] || "先期").trim() || "先期");
    const phaseKey = typeof getProgressPhaseKey === "function"
      ? getProgressPhaseKey(c)
      : ((phaseLabel === "增辦" || phaseLabel === "期中") ? "增辦" : "先期");
    const phaseBadgeCls = phaseKey === "增辦" ? "is-zengban" : "is-xianqi";
    const natureLabel = (typeof v2NormNature === "function" ? v2NormNature(c["性質"]) : String(c["性質"] || "").trim()) || "-";
    const catLabel = String(c["類別"] || "").trim() || "-";

    let updateCellHtml = "";
    if (isDoneCase) {
      updateCellHtml = `<span class="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 border border-slate-200 text-[10px] font-medium">已完工</span>`;
    } else {
      const monthBadge = isUpdatedThisMonth
        ? `<span class="inline-block px-1.5 py-0.5 rounded bg-[#EDF5F0] text-[#2F644C] border border-[#2F644C]/25 text-[10px] font-bold">本月已更</span>`
        : `<span class="inline-block px-1.5 py-0.5 rounded bg-[#FEF7E6] text-[#8A5A12] border border-[#B87D28]/35 text-[10px] font-bold">待更新</span>`;
      const warnTag = overdueIssues.length
        ? `<div><span class="prog-overdue-tag" title="${escapeHtmlAttr(issues.join("、"))}">${escapeHtmlAttr(overdueIssues[0])}${overdueIssues.length > 1 ? ` (+${overdueIssues.length - 1})` : ""}</span></div>`
        : (missingIssues.length
            ? `<div class="text-[10px] text-rose-700 font-medium mt-0.5 truncate" title="${escapeHtmlAttr(issues.join("、"))}">${escapeHtmlAttr(missingIssues[0])}${missingIssues.length > 1 ? ` (+${missingIssues.length - 1})` : ""}</div>`
            : "");
      updateCellHtml = `${monthBadge}${warnTag}`;
    }

    return `
      <tr>
        <td class="text-center whitespace-nowrap">
          <div class="font-bold text-[#1D3557] tabular-nums leading-tight">${escapeHtmlAttr(c["核定年度"])}</div>
          <div class="mt-0.5"><span class="prog-phase-badge ${phaseBadgeCls}">${escapeHtmlAttr(phaseLabel)}</span></div>
        </td>
        <td class="text-center whitespace-nowrap">
          <div class="font-medium text-[#1D3557] leading-tight">${escapeHtmlAttr(natureLabel)}</div>
          <div class="text-[10px] text-slate-500 truncate mt-0.5" title="${escapeHtmlAttr(catLabel)}">${escapeHtmlAttr(catLabel)}</div>
        </td>
        <td class="text-center font-bold whitespace-nowrap">${v2DisplayBranch(c["分署"])}</td>
        <td class="prog-name-cell text-left">
          <div class="font-bold text-[#1D3557] leading-snug break-words" title="${escapeHtmlAttr(c["案件名稱"])}">${escapeHtmlAttr(c["案件名稱"])}</div>
          <div class="text-[10px] text-slate-500 truncate tabular-nums">${escapeHtmlAttr(locMeta)}｜核定 ${formatIntThousand(c["核定經費_千元"])} 千元</div>
        </td>
        <td class="text-center font-mono text-[11px]">
          <div class="truncate" title="${escapeHtmlAttr(engCode)}">${escapeHtmlAttr(engCode)}</div>
          ${pccId ? `<div class="text-[10px] text-slate-500 truncate" title="PCC：${escapeHtmlAttr(pccId)}">PCC:${escapeHtmlAttr(pccId)}</div>` : ""}
        </td>
        <td class="text-center whitespace-nowrap">${getProgressStageBadgeHtml(derivedSt)}</td>
        <td class="prog-control-cell">${formatControlDateCell(c, todayStr)}</td>
        <td class="prog-date-cell">${formatDualDateCell(c["預定決標日"], c["實際決標日"], todayStr)}</td>
        <td class="prog-date-cell">${formatDualDateCell(c["預定開工日"], c["實際開工日"], todayStr)}</td>
        <td class="prog-date-cell">${formatDualDateCell(c["預定完工日"], c["實際完工日"], todayStr)}</td>
        <td class="text-center">${updateCellHtml}</td>
        <td class="text-center whitespace-nowrap">
          <button type="button" onclick="openProgressEditModal('${escapeHtmlAttr(c.case_uid)}')" class="prog-action-btn${canEdit ? " is-editable" : ""}">${canEdit ? "填報" : "檢視"}</button>
        </td>
      </tr>`;
  }).join("");
}
