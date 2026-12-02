/**
 * 治水雲庫 V2 — 右側抽屜單案經費工作台與作業頁籤渲染模組
 */

function renderBudgetWorkbenchArea() {
  const panel = document.getElementById("budgetWorkbenchPanel");
  if (!panel) return;

  const caseObj = (v2ActiveCases || []).find(c => c.case_uid === v2BudgetSelectedUid);
  if (!caseObj) {
    panel.innerHTML = `
      <div class="bg-white border border-[#E6E0D4] rounded-lg p-10 text-center text-xs text-[#786F82]">
        請由主表選取案件以檢視或登載經費帳本
      </div>
    `;
    return;
  }

  if (v2BudgetDraft.caseUid !== caseObj.case_uid) {
    resetV2BudgetDraftForCase(caseObj.case_uid);
  }

  const comp = computeV2CaseLatestBudget(caseObj);
  const hStatus = calcV2HandlingStatus(caseObj, comp);
  const isNonCtrl = isV2NonControlledCase(caseObj);
  const unitLbl = getBudgetUnitLabel();

  const casePlanned = v2BudgetPlanned.filter(p => p.case_uid === caseObj.case_uid);
  const pendingPlanned = casePlanned.filter(p => p.status === "待確認");
  const caseCross = v2BudgetCrossYear.filter(x => x.case_uid === caseObj.case_uid);
  const caseAudits = v2BudgetAuditLogs.filter(a => a.case_uid === caseObj.case_uid);

  const locText = [caseObj["縣市"], caseObj["鄉鎮"], caseObj["水系"], caseObj["溪別"]].filter(Boolean).join(" / ") || "-";
  const normalizedNature = (typeof formatAppendixToNature === "function" ? formatAppendixToNature(caseObj["性質"]) : String(caseObj["性質"] || "").trim()) || "-";
  const completionDate = String(caseObj["實際完工日"] || "").trim();
  const prevCodesStr = String(caseObj["前次工程編號"] || "").trim();
  const reapprLogStr = String(caseObj["重新核定歷程"] || "").trim();
  const mainCode = String(caseObj["工程編號"] || "").trim() || "待補登";
  const docNo = String(caseObj["核定文號"] || "").trim();

  // 1. 2 行緊湊案件資訊條（皇家深紫底 ＋ 芥末暖黃左邊框）
  const metaParts = [
    escapeHtmlAttr(v2DisplayBranch(caseObj["分署"])),
    `${escapeHtmlAttr(normalizedNature)} / ${escapeHtmlAttr(caseObj["類別"] || "-")}`,
    escapeHtmlAttr(locText),
    `<span class="font-mono text-white">主編號：${escapeHtmlAttr(mainCode)}</span>${prevCodesStr ? ` <span class="px-1 py-0.2 rounded bg-white/15 text-[#E9D5FF] font-mono text-[10px]" title="${escapeHtmlAttr(reapprLogStr)}">原：${escapeHtmlAttr(prevCodesStr)}</span>` : ""}`
  ];
  if (docNo) metaParts.push(`<span class="font-mono">文號：${escapeHtmlAttr(docNo)}</span>`);
  if (completionDate) metaParts.push(`<span class="text-emerald-300 font-mono">完工：${escapeHtmlAttr(completionDate)}</span>`);
  if (isNonCtrl) metaParts.push(`<span class="text-[#FACC15]">非控管案件不建立正式五費目帳本</span>`);

  const summaryBarHtml = `
    <div class="bud-compact-summary">
      <div class="bud-compact-row1">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
          <span class="px-1.5 py-0.5 rounded bg-white/15 font-mono text-[11px] text-white shrink-0">${escapeHtmlAttr(caseObj.case_uid)}</span>
          <span class="px-1.5 py-0.5 rounded bg-[#EAB308] text-[#2E1A47] font-bold text-[10px] shrink-0">${getV2CaseControlNature(caseObj)}</span>
          <span class="px-1.5 py-0.5 rounded bg-white/15 text-white font-semibold text-[10px] shrink-0">${escapeHtmlAttr(hStatus)}</span>
          ${comp.isSettled ? `<span class="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold text-[10px] shrink-0">已決算</span>` : ""}
          <span class="text-sm font-bold text-white leading-snug break-words">${escapeHtmlAttr(caseObj["案件名稱"])}</span>
        </div>
        <div class="flex items-center gap-3 shrink-0 text-right">
          <div>
            <span class="text-[10px] text-[#E9D5FF]/80 mr-1">核定</span>
            <span class="bud-num text-xs font-bold text-white">${formatBudgetAmount(comp.approvedYuan)}</span>
            <span class="text-[10px] text-[#E9D5FF]/80 ml-0.5">${unitLbl}</span>
          </div>
          ${!isNonCtrl ? `
            <div class="pl-3 border-l border-white/20">
              <span class="text-[10px] text-[#E9D5FF]/80 mr-1">目前總經費</span>
              <span class="bud-num text-sm font-bold text-[#FACC15]">${formatBudgetAmount(comp.summary.total_fee)}</span>
              <span class="text-[10px] text-[#E9D5FF]/80 ml-0.5">${unitLbl}</span>
            </div>
          ` : ""}
        </div>
      </div>
      <div class="bud-compact-row2">
        ${metaParts.join(`<span class="text-white/35">｜</span>`)}
      </div>
    </div>
  `;

  // 2. 各年度最新有效經費與跨年度整合表
  let annualTableHtml = "";
  if (isNonCtrl) {
    const usableYuan = Math.round((parseFloat(caseObj["可支用經費_千元"]) || 0) * 1000);
    annualTableHtml = `
      <div class="bg-white border border-[#E6E0D4] rounded-lg p-3 text-xs space-y-2">
        <div class="font-bold text-[#2E1A47] flex items-center justify-between">
          <span>非控管案件參考經費摘要（單位：${unitLbl}）</span>
          <span class="text-[11px] text-[#786F82]">不計入正式預算帳本</span>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div class="bg-[#FAF8F5] border border-[#E6E0D4] rounded p-2.5">
            <div class="text-[#5B4B6B]">核定參考經費</div>
            <div class="text-base font-bold font-mono text-[#2E1A47] tabular-nums mt-0.5">${formatBudgetAmount(comp.approvedYuan)} ${unitLbl}</div>
          </div>
          <div class="bg-[#FAF8F5] border border-[#E6E0D4] rounded p-2.5">
            <div class="text-[#5B4B6B]">當年度可支用參考經費</div>
            <div class="text-base font-bold font-mono text-[#2E1A47] tabular-nums mt-0.5">${formatBudgetAmount(usableYuan)} ${unitLbl}</div>
          </div>
        </div>
      </div>
    `;
  } else {
    const crossByFromYear = {};
    caseCross.forEach(x => { crossByFromYear[parseInt(x.from_year, 10)] = x; });

    const tableRowsHtml = comp.rows.map(r => {
      const cy = crossByFromYear[r.fund_year];
      const isSettledYr = comp.isSettled && comp.settledYear && r.fund_year >= comp.settledYear;

      let cyContinue = "-";
      let cyNoBudget = "-";
      let cyRelist = "-";
      if (isSettledYr) {
        cyContinue = "已決算";
      } else if (cy) {
        if (cy.cross_mode === "續列後續年度") cyContinue = `續列 → ${cy.to_year}`;
        else if (cy.cross_mode === "次年無經費未決算") cyNoBudget = "次年無經費";
        else if (cy.cross_mode === "改列其他年度新案") cyRelist = `改列 ${cy.relist_year || cy.to_year}`;
      }

      const rowBg = r.is_placeholder
        ? "bg-amber-50/70"
        : (r.is_refund ? "bg-rose-50/70" : "bg-white");

      const feeCellsHtml = V2_FEE_KEYS.map(fk => {
        const val = r[fk.field];
        const negCls = fk.key === "air" && val < 0 ? "text-rose-700 font-bold" : "";
        return `<td class="px-2 py-1.5 text-right font-mono tabular-nums ${negCls}">${formatBudgetAmount(val)}</td>`;
      }).join("");

      return `
        <tr class="${rowBg} hover:bg-[#FAF8F5]">
          <td class="px-2 py-1.5 font-bold text-[#2E1A47] whitespace-nowrap">${escapeHtmlAttr(r.year_label)}</td>
          <td class="px-2 py-1.5 font-mono text-[#5B4B6B] whitespace-nowrap">${escapeHtmlAttr(r.year_project_code || "-")}</td>
          ${feeCellsHtml}
          <td class="px-2 py-1.5 text-right font-mono tabular-nums font-bold bg-[#FAF8F5] text-[#2E1A47]">${formatBudgetAmount(r.total_fee)}</td>
          <td class="px-2 py-1.5 text-center text-[11px] bg-[#eaf4ff]/70 text-[#1f4d73] whitespace-nowrap">${escapeHtmlAttr(cyContinue)}</td>
          <td class="px-2 py-1.5 text-center text-[11px] bg-[#fff4e8]/70 text-[#6a4a10] whitespace-nowrap">${escapeHtmlAttr(cyNoBudget)}</td>
          <td class="px-2 py-1.5 text-center text-[11px] bg-[#f2ecff]/70 text-[#50357e] whitespace-nowrap">${escapeHtmlAttr(cyRelist)}</td>
        </tr>
      `;
    }).join("");

    annualTableHtml = `
      <div class="bg-white border border-[#E6E0D4] rounded-lg p-3 space-y-2 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="font-bold text-[#2E1A47]">各年度最新有效經費與跨年度整合表（單位：${unitLbl}）</div>
          ${comp.isUsingPlaceholder ? `<span class="bud-badge is-placeholder">核定經費暫代顯示（尚無分錄登帳）</span>` : ""}
        </div>
        <div class="overflow-x-auto border border-[#E6E0D4] rounded">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr>
                <th class="px-2 py-2 whitespace-nowrap">年度 / 階段</th>
                <th class="px-2 py-2 whitespace-nowrap">年度工程編號</th>
                ${V2_FEE_KEYS.map(fk => `<th class="px-2 py-2 text-right whitespace-nowrap">${fk.label}</th>`).join("")}
                <th class="px-2 py-2 text-right whitespace-nowrap">合計</th>
                <th class="px-2 py-2 text-center whitespace-nowrap">延續續列</th>
                <th class="px-2 py-2 text-center whitespace-nowrap">次年無經費</th>
                <th class="px-2 py-2 text-center whitespace-nowrap">改列新案</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#E6E0D4]">
              ${tableRowsHtml || `<tr><td colspan="11" class="py-6 text-center text-[#786F82]">尚無年度經費資料</td></tr>`}
              <tr class="bg-[#FAF8F5] font-bold text-[#2E1A47]">
                <td class="px-2 py-2" colspan="2">合計</td>
                ${V2_FEE_KEYS.map(fk => `<td class="px-2 py-2 text-right font-mono tabular-nums">${formatBudgetAmount(comp.summary[fk.field])}</td>`).join("")}
                <td class="px-2 py-2 text-right font-mono tabular-nums bg-[#F3E8FF]/60 text-[#2E1A47]">${formatBudgetAmount(comp.summary.total_fee)}</td>
                <td class="px-2 py-2" colspan="3"></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // 3. 四大作業頁籤區
  const tabsHtml = !isNonCtrl ? renderBudgetWorkbenchTabs(caseObj, comp, casePlanned, pendingPlanned, caseAudits, unitLbl) : "";

  panel.innerHTML = summaryBarHtml + annualTableHtml + tabsHtml;
}

function renderBudgetWorkbenchTabs(caseObj, comp, casePlanned, pendingPlanned, caseAudits, unitLbl) {
  const tabDefs = [
    { key: "planned", label: "1. 預計增減通知", badge: pendingPlanned.length },
    { key: "revision", label: "2. 正式變更／結算", badge: 0 },
    { key: "settlement", label: "3. 空污退回與決算", badge: comp.refundEntries.length + comp.settlementEntries.length },
    { key: "history", label: "4. 經費歷程與稽核", badge: comp.allValidEntries.length }
  ];

  const tabBar = tabDefs.map(t => {
    const active = v2BudgetActiveTab === t.key;
    const isAccent = t.key === "planned";
    const tabCls = `bud-drawer-tab${active ? " is-active" : ""}${isAccent ? " is-accent" : ""}`;
    return `
      <button type="button" onclick="setV2BudgetActiveTab('${t.key}')" class="${tabCls}">
        <span>${t.label}</span>
        ${t.badge > 0 ? `<span class="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${active ? "bg-[#EAB308] text-[#2E1A47]" : "bg-[#F3E8FF] text-[#2E1A47]"}">${t.badge}</span>` : ""}
      </button>
    `;
  }).join("");

  let bodyHtml = "";
  if (v2BudgetActiveTab === "planned") {
    bodyHtml = renderPlannedNoticeTab(caseObj, comp, casePlanned, unitLbl);
  } else if (v2BudgetActiveTab === "revision") {
    bodyHtml = renderOfficialRevisionTab(caseObj, comp);
  } else if (v2BudgetActiveTab === "settlement") {
    bodyHtml = renderSettlementAndRefundTab(caseObj, comp, unitLbl);
  } else {
    bodyHtml = renderHistoryAndAuditTab(caseObj, comp, caseAudits, unitLbl);
  }

  return `
    <div class="pt-1">
      <div class="flex flex-wrap items-center gap-1">${tabBar}</div>
      <div class="bg-white border border-[#E6E0D4] rounded-b-lg rounded-tr-lg p-3">
        ${bodyHtml}
      </div>
    </div>
  `;
}
