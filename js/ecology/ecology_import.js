/**
 * 治水雲庫 V2 — ④ 生態檢核批次建表與 Excel 匯入模組
 */

function openV2EcoBatchPeriodModal() {
  if (!canManageEcologicalAll()) return alert("僅「系統管理」可執行此操作");
  ensureV2EcologicalModals();
  const sYr = new Date().getFullYear() - 1911;
  document.getElementById("ecoBatchStartYr").value = sYr;
  document.getElementById("ecoBatchEndYr").value = sYr + 1;
  renderEcoBatchPeriodTable();
  document.getElementById("modalV2EcoBatch").classList.remove("hidden");
}

function renderEcoBatchPeriodTable() {
  const sYr = parseInt(document.getElementById("ecoBatchStartYr")?.value, 10) || 115;
  const eYr = parseInt(document.getElementById("ecoBatchEndYr")?.value, 10) || (sYr + 1);
  const period = sYr === eYr ? `${sYr}` : `${sYr}-${eYr}`;
  const tbody = document.getElementById("tbodyEcoBatch");
  if (!tbody) return;
  tbody.innerHTML = V2_ECO_TEN_BRANCHES.map(k => {
    const brName = `第${k}河川分署`;
    const exist = (v2EcologicalCases || []).find(x => String(x["年度"]).trim() === period && v2NormBranch(x["分署別"]) === k);
    const apprBrk = exist ? getEcoApprovedBreakdown(exist) : { a1: 0, a2: 0 };
    const codeBrk = exist ? getEcoCodeBreakdown(exist) : { c1: "" };
    return `
      <tr>
        <td class="p-1.5 font-bold text-center whitespace-nowrap">${brName}</td>
        <td class="p-1.5"><input data-bkey="${k}" data-field="plan" type="text" value="${escapeHtmlAttr(exist ? exist["計畫名稱"] : `${period}年${brName}轄區生態檢核委託服務案(開口合約)`)}" class="w-full border border-[#1D3557]/20 rounded px-2 py-1" /></td>
        <td class="p-1.5"><input data-bkey="${k}" data-field="appr1" type="number" step="0.001" value="${apprBrk.a1}" class="w-24 border border-[#1D3557]/20 rounded px-2 py-1 text-right font-mono" /></td>
        <td class="p-1.5"><input data-bkey="${k}" data-field="appr2" type="number" step="0.001" value="${apprBrk.a2}" class="w-24 border border-[#1D3557]/20 rounded px-2 py-1 text-right font-mono" /></td>
        <td class="p-1.5"><input data-bkey="${k}" data-field="code1" type="text" value="${escapeHtmlAttr(codeBrk.c1)}" placeholder="第1年編號" class="w-32 border border-[#1D3557]/20 rounded px-2 py-1 font-mono" /></td>
      </tr>
    `;
  }).join("");
}

async function submitV2EcoBatchPeriod() {
  const sYr = parseInt(document.getElementById("ecoBatchStartYr")?.value, 10);
  const eYr = parseInt(document.getElementById("ecoBatchEndYr")?.value, 10) || sYr;
  if (!sYr || eYr < sYr) return alert("請輸入正確的起迄年度");
  const period = sYr === eYr ? `${sYr}` : `${sYr}-${eYr}`;
  const records = V2_ECO_TEN_BRANCHES.map(k => {
    const getV = f => document.querySelector(`#tbodyEcoBatch input[data-bkey="${k}"][data-field="${f}"]`)?.value.trim() || "";
    const a1 = parseFloat(getV("appr1")) || 0;
    const a2 = sYr === eYr ? 0 : (parseFloat(getV("appr2")) || 0);
    return {
      "年度": period, "起年": sYr, "迄年": eYr, "分署別": `${k}分署`, "計畫名稱": getV("plan"),
      "第1年核定經費_千元": a1, "第2年核定經費_千元": a2, "核定經費_千元": Number((a1 + a2).toFixed(3)),
      "後續擴充": "是", "第1年工程編號": getV("code1"), "第2年工程編號": ""
    };
  });
  const btn = document.getElementById("btnSubmitEcoBatch");
  if (btn) { btn.disabled = true; btn.textContent = "寫入中..."; }
  try {
    const res = await window.fetchGasWithRetry(GAS_API_URL, { method: "POST", body: JSON.stringify({ action: "v2_batch_import_ecological", passcode: v2AuthState.passcode, records }) }, 3);
    const json = await res.json();
    if (json.status === "success") { document.getElementById("modalV2EcoBatch").classList.add("hidden"); alert(json.message); window.WraIdbCache?.triggerBackgroundSync?.("lifecycle"); }
    else alert(json.message || "寫入失敗");
  } catch (err) { alert("寫入失敗：" + err.message); } finally { if (btn) { btn.disabled = false; btn.textContent = "確認寫入 10 分署案件"; } }
}

function triggerV2EcoExcelInput() {
  if (!canManageEcologicalAll()) return alert("僅「系統管理」可匯入 Excel");
  document.getElementById("fileV2EcoExcel")?.click();
}

function handleV2EcoExcelSelect(event) {
  const file = event.target.files[0];
  if (!file) return;
  const periodMatch = file.name.match(/(1\d{2})\s*[-~～]\s*(1\d{2})/);
  const defaultStart = periodMatch ? parseInt(periodMatch[1], 10) : (new Date().getFullYear() - 1911);
  const defaultEnd = periodMatch ? parseInt(periodMatch[2], 10) : (defaultStart + 1);
  const reader = new FileReader();
  reader.onload = e => {
    const wb = XLSX.read(new Uint8Array(e.target.result), { type: "array" });
    const parsed = [];
    wb.SheetNames.forEach(sheetName => {
      const matrix = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: "" });
      let headerIdx = -1;
      for (let i = 0; i < Math.min(10, matrix.length); i++) {
        const rowClean = (matrix[i] || []).map(cleanExcelHeaderText);
        if (rowClean.some(h => h.includes("單位") || h.includes("分署")) && rowClean.some(h => h.includes("計畫名稱") || h.includes("案件名稱") || h.includes("案名"))) { headerIdx = i; break; }
      }
      if (headerIdx === -1) return;
      const r1 = matrix[headerIdx] || [], r2 = matrix[headerIdx + 1] || [], headers = [];
      for (let c = 0; c < Math.max(r1.length, r2.length); c++) headers.push(cleanExcelHeaderText(r2[c]) || cleanExcelHeaderText(r1[c]));
      const findCol = fn => headers.findIndex(fn);
      const cBr = findCol(h => h.includes("單位") || h.includes("分署")), cPlan = findCol(h => h.includes("計畫名稱") || h.includes("案件名稱") || h.includes("案名"));
      const cAgree = findCol(h => h.includes("同意經費") || h.includes("核定經費")), cReq = findCol(h => h.includes("經費需求"));
      const cVendor = findCol(h => h.includes("廠商")), cCode = findCol(h => h.includes("工程編號")), cRemark = findCol(h => h.includes("備註"));
      for (let r = headerIdx + 1; r < matrix.length; r++) {
        const row = matrix[r] || [], brRaw = normalizeText(row[cBr]), planRaw = normalizeText(row[cPlan]);
        if (!brRaw || !planRaw || ["合計", "小計", "總計", "意見"].some(k => brRaw.includes(k) || planRaw.includes(k))) continue;
        const mPeriod = planRaw.match(/(1\d{2})\s*[-~～]\s*(1\d{2})/), mSingle = !mPeriod ? planRaw.match(/(1\d{2})年/) : null;
        const sYr = mPeriod ? parseInt(mPeriod[1], 10) : (mSingle ? parseInt(mSingle[1], 10) : defaultStart);
        const eYr = mPeriod ? parseInt(mPeriod[2], 10) : (mSingle ? sYr : defaultEnd);
        let amt = cAgree >= 0 ? parseExcelNumber(row[cAgree]) : 0;
        if (amt <= 0 && cReq >= 0) amt = parseExcelNumber(row[cReq]);
        parsed.push({
          "年度": sYr === eYr ? `${sYr}` : `${sYr}-${eYr}`, "起年": sYr, "迄年": eYr, "分署別": brRaw, "計畫名稱": planRaw,
          "執行廠商": cVendor >= 0 ? normalizeText(row[cVendor]) : "", "第1年核定經費_千元": amt, "第2年核定經費_千元": 0, "核定經費_千元": amt,
          "後續擴充": "是", "第1年工程編號": cCode >= 0 ? normalizeText(row[cCode]) : "", "第2年工程編號": "", "備註": cRemark >= 0 ? normalizeText(row[cRemark]) : ""
        });
      }
    });
    if (!parsed.length) return alert("未解析到符合格式的生態檢核案件");
    v2PendingEcoImport = parsed;
    ensureV2EcologicalModals();
    document.getElementById("lblV2EcoImportSummary").textContent = `《${file.name}》共解析 ${parsed.length} 筆`;
    document.getElementById("tbodyV2EcoImport").innerHTML = parsed.map(r => `<tr><td class="p-1.5 text-center font-mono">${escapeHtmlAttr(r["年度"])}</td><td class="p-1.5 text-center font-bold">${escapeHtmlAttr(r["分署別"])}</td><td class="p-1.5">${escapeHtmlAttr(r["計畫名稱"])}</td><td class="p-1.5 text-right font-mono">${r["核定經費_千元"].toLocaleString()}</td></tr>`).join("");
    document.getElementById("modalV2EcoImport").classList.remove("hidden");
    event.target.value = "";
  };
  reader.readAsArrayBuffer(file);
}

async function confirmV2EcoExcelImport() {
  if (!v2PendingEcoImport.length) return;
  const btn = document.getElementById("btnConfirmV2EcoImport");
  if (btn) { btn.disabled = true; btn.textContent = "寫入中..."; }
  try {
    const res = await window.fetchGasWithRetry(GAS_API_URL, { method: "POST", body: JSON.stringify({ action: "v2_batch_import_ecological", passcode: v2AuthState.passcode, records: v2PendingEcoImport }) }, 3);
    const json = await res.json();
    if (json.status === "success") { document.getElementById("modalV2EcoImport").classList.add("hidden"); alert(json.message); window.WraIdbCache?.triggerBackgroundSync?.("lifecycle"); }
    else alert(json.message || "匯入失敗");
  } catch (err) { alert("匯入失敗：" + err.message); } finally { if (btn) { btn.disabled = false; btn.textContent = "確認匯入"; } }
}
