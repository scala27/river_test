/**
 * 治水雲庫 V2 — ① 年度核定排序、行內編號編輯與動態表格渲染模組
 */
function getApprovalBranchSortRank(rawBranch) {
  const norm = v2NormBranch(rawBranch);
  if (typeof CHINESE_NUM_ORDER !== "undefined") {
    const rank = CHINESE_NUM_ORDER[norm] || CHINESE_NUM_ORDER[String(rawBranch || "").trim()];
    if (rank) return rank;
  }
  const idx = V2_BRANCH_KEYS.indexOf(norm);
  return idx >= 0 ? idx + 1 : 99;
}

function getFilteredApprovalRows() {
  const { year, includeCancelled, nature, category, phase, branch, execStatus, pureEngOnly, kw } = getApprovalFilters();
  const baseRows = (window.WraApprovalFilter && typeof window.WraApprovalFilter.filterRows === "function")
    ? window.WraApprovalFilter.filterRows(v2ActiveCases || [], includeCancelled, kw, { year, pureEngOnly })
    : (v2ActiveCases || []).filter(c => {
        const stage = String(c.lifecycle_stage || "").trim();
        if (stage === "已結案入庫") return false;
        if (!includeCancelled && stage === "撤案") return false;

        if (String(c["核定年度"] || "").trim() !== year) return false;
        if (!v2MatchNatureFilter(c["性質"], nature)) return false;
        if (category !== "ALL" && v2NormCat(c["類別"]) !== category) return false;
        if (pureEngOnly && !v2IsPureEngineering(c)) return false;

        if (phase !== "ALL") {
          const phaseVal = String(c["核定梯次"] || "先期").trim();
          if (phase === "增辦") {
            if (phaseVal !== "增辦" && phaseVal !== "期中") return false;
          } else if (phaseVal !== phase) {
            return false;
          }
        }

        if (branch !== "ALL" && v2NormBranch(c["分署"]) !== branch) return false;

        if (execStatus !== "ALL") {
          const st = resolveCaseExecutionStatus(c).code;
          if (execStatus === "已決算") {
            if (st !== "已決算" && st !== "已結案") return false;
          } else if (st !== execStatus) {
            return false;
          }
        }

        if (kw) {
          const hay = `${c.case_uid} ${c["案件名稱"]} ${c["工程編號"]} ${c["前次工程編號"] || ""} ${c["縣市"]} ${c["鄉鎮"] || ""} ${c["水系"]} ${c["溪別"] || ""} ${c["地方關切"]}`.toLowerCase();
          if (!hay.includes(kw)) return false;
        }
        return true;
      });

  return [...baseRows].sort((a, b) => {
    const catA = V2_APPROVAL_CATEGORY_SORT_ORDER[v2NormCat(a["類別"])] || 99;
    const catB = V2_APPROVAL_CATEGORY_SORT_ORDER[v2NormCat(b["類別"])] || 99;
    if (catA !== catB) return catA - catB;

    const brA = getApprovalBranchSortRank(a["分署"]);
    const brB = getApprovalBranchSortRank(b["分署"]);
    if (brA !== brB) return brA - brB;

    const codeA = String(a["工程編號"] || a.case_uid || "").trim();
    const codeB = String(b["工程編號"] || b.case_uid || "").trim();
    const cmpCode = codeA.localeCompare(codeB, "zh-Hant", { numeric: true });
    if (cmpCode !== 0) return cmpCode;

    return String(a.case_uid || "").localeCompare(String(b.case_uid || ""), "zh-Hant", { numeric: true });
  });
}

function startInlineCodeEdit(uid) {
  if (!canEditApproval()) return;
  const c = v2ActiveCases.find(x => x.case_uid === uid);
  if (!c) return;
  const cell = document.getElementById(`codeCell_${uid}`);
  if (!cell) return;
  const curVal = (c["工程編號"] && c["工程編號"] !== "-") ? c["工程編號"] : "";
  cell.innerHTML = `
    <input id="inlineCodeInput_${uid}" type="text" value="${escapeHtmlAttr(curVal)}"
      placeholder="輸入後按 Enter"
      onkeydown="handleInlineCodeKey(event, '${uid}')"
      onblur="renderApprovalTableBody()"
      class="w-36 border border-[#ED6D35] rounded px-1.5 py-0.5 text-center font-mono text-xs bg-white text-[#1D3557] focus:outline-none" />
  `;
  const inp = document.getElementById(`inlineCodeInput_${uid}`);
  if (inp) { inp.focus(); inp.select(); }
}

async function handleInlineCodeKey(event, uid) {
  if (event.key === "Escape") {
    renderApprovalTableBody();
    return;
  }
  if (event.key !== "Enter") return;
  event.preventDefault();
  const inp = document.getElementById(`inlineCodeInput_${uid}`);
  if (!inp) return;
  const newCode = inp.value.trim();
  inp.disabled = true;

  try {
    const res = await window.fetchGasWithRetry(GAS_API_URL, {
      method: "POST",
      body: JSON.stringify({
        action: "v2_update_approval",
        passcode: v2AuthState.passcode,
        record: { case_uid: uid, "工程編號": newCode }
      })
    }, 3);
    const json = await res.json();
    if (json.status === "success") {
      const target = v2ActiveCases.find(x => x.case_uid === uid);
      if (target) target["工程編號"] = newCode;
      window.WraIdbCache?.updateCachedSheetData?.("cases_approved", v2ActiveCases);
      renderApprovalTableBody();
    } else {
      alert(json.message || "儲存失敗");
      renderApprovalTableBody();
    }
  } catch (err) {
    alert("儲存失敗：" + err.message);
    renderApprovalTableBody();
  } finally {
    if (inp) inp.disabled = false;
  }
}

function renderApprovalHeaderCell(col) {
  const key = col.key;
  const label = escapeHtmlAttr(col.label || key);
  if (key === "name_loc") {
    return `<th class="px-2 py-2 min-w-[230px]">${label}</th>`;
  }
  if (key === "approved_budget" || key === "usable_budget") {
    return `<th class="px-2 py-2 text-right whitespace-nowrap tabular-nums">${label}</th>`;
  }
  if (key === "remark") {
    return `<th class="px-2 py-2 min-w-[160px]">${label}</th>`;
  }
  return `<th class="px-2 py-2 text-center whitespace-nowrap">${label}</th>`;
}

function renderApprovalBodyCell(colKey, c, ctx) {
  switch (colKey) {
    case "year_phase":
      return `
        <td class="px-2 py-2 text-center whitespace-nowrap">
          <div class="font-bold text-[#1D3557] tabular-nums">${escapeHtmlAttr(c["核定年度"])}</div>
          <div class="text-[10px] ${c["核定梯次"] === "期中" || c["核定梯次"] === "增辦" ? "text-[#ED6D35]" : "text-[#1D3557]/55"}">${escapeHtmlAttr(c["核定梯次"] || "先期")}</div>
        </td>
      `;
    case "nature_cat": {
      const natureLabel = v2NormNature(c["性質"]);
      return `
        <td class="px-2 py-2 text-center whitespace-nowrap">
          <div>${escapeHtmlAttr(natureLabel || "-")}</div>
          <div class="text-[10px] text-[#1D3557]/60">${escapeHtmlAttr(c["類別"] || "-")}</div>
        </td>
      `;
    }
    case "branch":
      return `<td class="px-2 py-2 text-center font-bold whitespace-nowrap">${v2DisplayBranch(c["分署"])}</td>`;
    case "name_loc":
      return `
        <td class="px-2 py-2">
          <div class="font-bold text-[#1D3557]">
            ${escapeHtmlAttr(c["案件名稱"])}
            ${ctx.isCancelled ? `<span class="ml-1 px-1.5 py-0.2 rounded bg-slate-200 text-slate-600 text-[10px]">撤案</span>` : ""}
          </div>
          <div class="text-[10px] text-[#1D3557]/65">${escapeHtmlAttr(ctx.locSubText)}</div>
        </td>
      `;
    case "approved_budget":
      return `<td class="px-2 py-2 text-right font-mono font-bold text-[#1D3557] whitespace-nowrap tabular-nums">${formatIntThousand(c["核定經費_千元"])}</td>`;
    case "usable_budget":
      return `<td class="px-2 py-2 text-right font-mono text-[#1D3557] whitespace-nowrap tabular-nums">${formatIntThousand(c["可支用經費_千元"])}</td>`;
    case "eng_code":
      return `
        <td class="px-2 py-2 text-center whitespace-nowrap">
          ${ctx.codeCellHtml}
          ${c["核定文號"] ? `<div class="text-[10px] text-[#1D3557]/55">${escapeHtmlAttr(c["核定文號"])}</div>` : ""}
        </td>
      `;
    case "exec_status":
      return `
        <td class="px-2 py-2 text-center whitespace-nowrap">
          <span class="inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${ctx.execState.badgeCls}">${escapeHtmlAttr(ctx.execState.label)}</span>
        </td>
      `;
    case "concern":
      return `<td class="px-2 py-2 text-center">${c["地方關切"] ? `<span class="inline-block px-1.5 py-0.5 rounded bg-[#FAF3E0] text-[#004E89] border border-[#004E89]/25 text-[11px]">${escapeHtmlAttr(c["地方關切"])}</span>` : "-"}</td>`;
    case "action":
      return `<td class="px-2 py-2 text-center whitespace-nowrap"><button type="button" onclick="openV2ApprovalEditModal('${c.case_uid}')" class="btn-icon-edit" title="編輯" aria-label="編輯"><svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"></path></svg></button></td>`;
    case "county":
      return `
        <td class="px-2 py-2 text-center whitespace-nowrap">
          <div>${escapeHtmlAttr(ctx.countyText || "-")}</div>
          ${c["鄉鎮"] ? `<div class="text-[10px] text-[#1D3557]/60">${escapeHtmlAttr(c["鄉鎮"])}</div>` : ""}
        </td>
      `;
    case "water_system":
      return `<td class="px-2 py-2 text-center whitespace-nowrap">${escapeHtmlAttr(String(c["水系"] || "").trim() || "-")}</td>`;
    case "stream":
      return `<td class="px-2 py-2 text-center whitespace-nowrap">${escapeHtmlAttr(ctx.streamText || "-")}</td>`;
    case "remark":
      return `<td class="px-2 py-2 text-[#1D3557]/80 max-w-[240px] break-words">${escapeHtmlAttr(String(c["備註資訊"] || "").trim() || "-")}</td>`;
    case "prev_code":
      return `<td class="px-2 py-2 text-center font-mono text-[11px] text-[#004E89] whitespace-nowrap" title="${escapeHtmlAttr(c["重新核定歷程"] || "")}">${escapeHtmlAttr(ctx.prevCodeStr || "-")}</td>`;
    default:
      return `<td class="px-2 py-2 text-center">-</td>`;
  }
}

function renderApprovalTableBody() {
  const tbody = document.getElementById("tbodyApproval");
  if (!tbody) return;
  const filters = getApprovalFilters();
  const rows = getFilteredApprovalRows();
  updateApprovalSummaryCards(filters.year, rows);

  const isAdmin = canEditApproval();
  const cols = getApprovalVisibleColumns(isAdmin);
  const thead = document.getElementById("theadApproval");
  if (thead) {
    thead.innerHTML = `<tr>${cols.map(col => renderApprovalHeaderCell(col)).join("")}</tr>`;
  }

  const colSpan = Math.max(cols.length, 1);

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="${colSpan}" class="py-8 text-center text-slate-400">無符合條件的案件</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map((c, idx) => {
    const bg = idx % 2 === 0 ? "bg-[#F7F5F0]/75" : "bg-white";
    const isCancelled = c.lifecycle_stage === "撤案";

    const countyText = String(c["縣市"] || "").trim();
    const streamText = String(c["溪別"] || "").trim();
    const locSubText = [countyText, streamText].filter(Boolean).join(".") || "-";

    const hasCode = Boolean(c["工程編號"] && c["工程編號"] !== "-");
    const codeInner = hasCode
      ? `<span class="font-mono text-[#1D3557]">${escapeHtmlAttr(c["工程編號"])}</span>`
      : `<span class="text-[11px] text-rose-600 font-medium">待補登</span>`;

    const codeCellHtml = isAdmin
      ? `<div id="codeCell_${c.case_uid}" onclick="startInlineCodeEdit('${c.case_uid}')" title="點擊快速編輯工程編號" class="cursor-pointer px-1.5 py-0.5 rounded hover:bg-[#FAF3E0] inline-block transition">${codeInner}</div>`
      : `<div>${codeInner}</div>`;

    const prevCodeStr = String(c["前次工程編號"] || "").trim();
    const execState = resolveCaseExecutionStatus(c);
    const ctx = { isCancelled, countyText, streamText, locSubText, codeCellHtml, prevCodeStr, execState };

    return `
      <tr class="${bg} hover:bg-[#FAF3E0]/70 ${isCancelled ? "opacity-55" : ""}">
        ${cols.map(col => renderApprovalBodyCell(col.key, c, ctx)).join("")}
      </tr>
    `;
  }).join("");
}
