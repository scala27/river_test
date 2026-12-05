/**
 * 治水雲庫 V2 — ④ 生態檢核編輯彈窗、即時超額預警與儲存模組
 */

function updateEcoModalYearLabels() {
  const sYr = parseInt(document.getElementById("ecoEdStartYr")?.value, 10) || 115;
  const eRaw = parseInt(document.getElementById("ecoEdEndYr")?.value, 10);
  const eYr = (eRaw && eRaw >= sYr) ? eRaw : sYr;
  const isSingleYear = sYr === eYr;

  if (document.getElementById("lblEcoYear1Code")) document.getElementById("lblEcoYear1Code").textContent = isSingleYear ? `工程編號（${sYr}年度）` : `第1年工程編號（${sYr}年度）`;
  if (document.getElementById("lblEcoYear2Code")) document.getElementById("lblEcoYear2Code").textContent = `第2年工程編號（${eYr}年度）`;
  if (document.getElementById("lblEcoYear1Appr")) document.getElementById("lblEcoYear1Appr").textContent = isSingleYear ? `核定經費（${sYr}年度）` : `第1年核定經費（${sYr}年度）`;
  if (document.getElementById("lblEcoYear2Appr")) document.getElementById("lblEcoYear2Appr").textContent = `第2年核定經費（${eYr}年度）`;
  if (document.getElementById("lblEcoYear1Exec")) document.getElementById("lblEcoYear1Exec").textContent = isSingleYear ? `執行經費（${sYr}年度）` : `第1年執行經費（${sYr}年度）`;
  if (document.getElementById("lblEcoYear2Exec")) document.getElementById("lblEcoYear2Exec").textContent = `第2年執行經費（${eYr}年度）`;
  if (document.getElementById("lblEcoAutoCloseHint")) document.getElementById("lblEcoAutoCloseHint").textContent = `${eYr + 1911}-12-31`;

  document.getElementById("wrapEcoYear2Code")?.classList.toggle("hidden", isSingleYear);
  document.getElementById("wrapEcoYear2Appr")?.classList.toggle("hidden", isSingleYear);
  document.getElementById("wrapEcoYear2Exec")?.classList.toggle("hidden", isSingleYear);
  updateEcoOverLimitWarning();
}

function updateEcoOverLimitWarning() {
  const sYr = parseInt(document.getElementById("ecoEdStartYr")?.value, 10) || 115;
  const eRaw = parseInt(document.getElementById("ecoEdEndYr")?.value, 10);
  const isSingleYear = !(eRaw && eRaw > sYr);

  const limit = Number(document.getElementById("ecoEdPurchase")?.value) || 0;
  const y1 = Number(document.getElementById("ecoEdYear1Exec")?.value) || 0;
  const y2 = isSingleYear ? 0 : (Number(document.getElementById("ecoEdYear2Exec")?.value) || 0);
  const execTotal = Number((y1 + y2).toFixed(3));
  const isOver = isEcoOverProcurementLimit(limit, execTotal);

  const alertEl = document.getElementById("ecoOverLimitAlert");
  if (alertEl) {
    alertEl.classList.toggle("hidden", !isOver);
  }
  return { limit, execTotal, isOver };
}

function openV2EcoEditModal(ecoUid) {
  ensureV2EcologicalModals();
  const isAdmin = canManageEcologicalAll();
  const target = ecoUid ? (v2EcologicalCases || []).find(x => x.eco_uid === ecoUid) : null;
  if (!target && !isAdmin) return alert("僅「系統管理」可新增生態檢核案件");
  if (target && !canEditSingleEcologicalCase(target)) return alert("無此案件編輯權限");

  const defaultStart = new Date().getFullYear() - 1911;
  const parsed = target ? parseEcoStartEndFromRecord(target) : { startYr: defaultStart, endYr: defaultStart + 1 };
  const life = target ? getEcoLifecycleInfo(target) : { status: getEcoTodayStr() > `${defaultStart + 1 + 1911}-12-31` ? "已結案" : "執行中" };
  const apprBrk = target ? getEcoApprovedBreakdown(target) : { a1: 0, a2: 0 };
  const execBrk = target ? getEcoExecBreakdown(target) : { y1: 0, y2: 0 };
  const codeBrk = target ? getEcoCodeBreakdown(target) : { c1: "", c2: "" };

  document.getElementById("ecoEdModalTitle").textContent = target ? "編輯生態檢核案件" : "新增生態檢核案件";
  document.getElementById("ecoEdUid").value = target ? target.eco_uid : "";
  document.getElementById("ecoEdStatus").value = life.status;
  document.getElementById("ecoEdStartYr").value = parsed.startYr;
  document.getElementById("ecoEdEndYr").value = parsed.endYr;
  document.getElementById("ecoEdBranch").value = target ? v2DisplayBranch(target["分署別"]) : "一分署";
  document.getElementById("ecoEdPlanName").value = target ? (target["計畫名稱"] || "") : "";
  document.getElementById("ecoEdVendor").value = target ? (target["執行廠商"] || "") : "";
  document.getElementById("ecoEdYear1Code").value = codeBrk.c1;
  document.getElementById("ecoEdYear2Code").value = codeBrk.c2;
  document.getElementById("ecoEdYear1Appr").value = apprBrk.a1;
  document.getElementById("ecoEdYear2Appr").value = apprBrk.a2;

  const bAmt = target ? (parseFloat(target["預算金額_千元"]) || 0) : 0;
  const pAmt = target ? getEcoProcurementAmount(target) : 0;
  const aAmt = target ? (parseFloat(target["決標金額_千元"]) || 0) : 0;
  const aDate = target ? String(target["決標公告日"] || "").trim() : "";

  document.getElementById("ecoEdBudget").value = bAmt;
  document.getElementById("ecoEdAwardAmt").value = aAmt;
  document.getElementById("ecoEdPurchase").value = pAmt;
  document.getElementById("ecoEdAwardDate").value = aDate;
  const hasAnyBidFilled = bAmt > 0 || pAmt > 0 || aAmt > 0 || Boolean(aDate);
  const rawExt = target ? String(target["後續擴充"] || "").trim() : "";
  document.getElementById("ecoEdExtension").value = (hasAnyBidFilled && rawExt === "否") ? "否" : "是";

  document.getElementById("ecoEdYear1Exec").value = execBrk.y1;
  document.getElementById("ecoEdYear2Exec").value = execBrk.y2;
  document.getElementById("ecoEdRemark").value = target ? (target["備註"] || "") : "";

  updateEcoModalYearLabels();
  ["ecoEdStatus", "ecoEdStartYr", "ecoEdEndYr", "ecoEdBranch", "ecoEdPlanName", "ecoEdYear1Appr", "ecoEdYear2Appr"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.disabled = !isAdmin;
  });

  document.getElementById("btnDeleteV2EcoCase")?.classList.toggle("hidden", !(target && isAdmin));
  document.getElementById("modalV2EcoEdit").classList.remove("hidden");
}

function onEcoStartYrInput() {
  const s = parseInt(document.getElementById("ecoEdStartYr")?.value, 10);
  if (s >= 100 && s <= 150 && document.getElementById("ecoEdEndYr")) {
    const e = s + 1;
    document.getElementById("ecoEdEndYr").value = e;
    if (document.getElementById("ecoEdStatus")) {
      document.getElementById("ecoEdStatus").value = getEcoTodayStr() > `${e + 1911}-12-31` ? "已結案" : "執行中";
    }
  }
  updateEcoModalYearLabels();
}

function syncEcoCaseInMemoryCache(record, createdUid) {
  if (!record) return;
  const uid = String(record.eco_uid || createdUid || "").trim();
  const merged = Object.assign({}, record, uid ? { eco_uid: uid } : {});
  if (!Array.isArray(v2EcologicalCases)) v2EcologicalCases = [];
  const idx = uid ? v2EcologicalCases.findIndex(x => x.eco_uid === uid) : -1;
  if (idx >= 0) {
    v2EcologicalCases[idx] = Object.assign({}, v2EcologicalCases[idx], merged);
  } else {
    v2EcologicalCases.unshift(merged);
  }
}

async function saveV2EcoCase() {
  const ecoUid = document.getElementById("ecoEdUid").value.trim();
  const startYr = parseInt(document.getElementById("ecoEdStartYr").value, 10);
  const endRaw = parseInt(document.getElementById("ecoEdEndYr").value, 10);
  const endYr = (endRaw && endRaw >= startYr) ? endRaw : startYr;
  if (!startYr || endYr < startYr) return alert("請輸入正確的起迄年度");

  const overCheck = updateEcoOverLimitWarning();
  if (overCheck.isOver) {
    const confirmed = window.confirm("目前2年度執行經費累加已超過採購金額上限，請確認是否超過採購金額上限並繼續儲存？");
    if (!confirmed) return;
  }

  const isSingleYear = startYr === endYr;
  const a1 = Number(document.getElementById("ecoEdYear1Appr").value) || 0;
  const a2 = isSingleYear ? 0 : (Number(document.getElementById("ecoEdYear2Appr").value) || 0);
  const y1 = Number(document.getElementById("ecoEdYear1Exec").value) || 0;
  const y2 = isSingleYear ? 0 : (Number(document.getElementById("ecoEdYear2Exec").value) || 0);
  const budgetAmt = Number(document.getElementById("ecoEdBudget").value) || 0;
  const awardAmt = Number(document.getElementById("ecoEdAwardAmt").value) || 0;
  const purchaseAmt = Number(document.getElementById("ecoEdPurchase").value) || 0;

  const record = {
    eco_uid: ecoUid,
    "執行狀態": document.getElementById("ecoEdStatus")?.value || "執行中",
    "年度": isSingleYear ? `${startYr}` : `${startYr}-${endYr}`,
    "起年": startYr, "迄年": endYr,
    "分署別": document.getElementById("ecoEdBranch").value.trim(),
    "計畫名稱": document.getElementById("ecoEdPlanName").value.trim(),
    "執行廠商": document.getElementById("ecoEdVendor").value.trim(),
    "第1年核定經費_千元": a1, "第2年核定經費_千元": a2, "核定經費_千元": Number((a1 + a2).toFixed(3)),
    "預算金額_千元": budgetAmt,
    "決標金額_千元": awardAmt,
    "採購金額_千元": purchaseAmt,
    "採購金額(契約上限(含後擴))": purchaseAmt,
    "採購金額(契約上限(含後擴))_千元": purchaseAmt,
    "採購金額": purchaseAmt,
    procurement_amount: purchaseAmt,
    "決標公告日": document.getElementById("ecoEdAwardDate").value.trim(),
    "後續擴充": document.getElementById("ecoEdExtension").value || "是",
    "第1年執行經費_千元": y1, "第2年執行經費_千元": y2, "執行經費_千元": Number((y1 + y2).toFixed(3)),
    "第1年工程編號": document.getElementById("ecoEdYear1Code").value.trim(),
    "第2年工程編號": isSingleYear ? "" : document.getElementById("ecoEdYear2Code").value.trim(),
    "備註": document.getElementById("ecoEdRemark").value.trim()
  };

  const btn = document.getElementById("btnSaveV2EcoCase");
  if (btn) { btn.disabled = true; btn.textContent = "儲存中..."; }
  try {
    const res = await window.fetchGasWithRetry(GAS_API_URL, {
      method: "POST",
      body: JSON.stringify({ action: "v2_save_ecological_case", role: v2AuthState.role, branch: v2AuthState.branch, passcode: v2AuthState.passcode, record })
    }, 3);
    const json = await res.json();
    if (json.status === "success") {
      syncEcoCaseInMemoryCache(record, json.eco_uid || json.uid || "");
      renderEcologicalView();
      document.getElementById("modalV2EcoEdit").classList.add("hidden");
      window.WraIdbCache?.updateCachedSheetData?.("ecological_cases", v2EcologicalCases);
      alert(json.message || "儲存成功");
      window.WraIdbCache?.triggerBackgroundSync?.("lifecycle");
    } else alert(json.message || "儲存失敗");
  } catch (err) {
    alert("儲存失敗：" + err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "儲存"; }
  }
}

async function deleteV2EcoCase() {
  const ecoUid = document.getElementById("ecoEdUid").value.trim();
  if (!ecoUid || !canManageEcologicalAll() || !confirm(`確定刪除生態檢核案件 ${ecoUid}？`)) return;
  const btn = document.getElementById("btnDeleteV2EcoCase");
  if (btn) { btn.disabled = true; btn.textContent = "刪除中..."; }
  try {
    const res = await window.fetchGasWithRetry(GAS_API_URL, {
      method: "POST",
      body: JSON.stringify({ action: "v2_delete_ecological_case", passcode: v2AuthState.passcode, eco_uid: ecoUid })
    }, 3);
    const json = await res.json();
    if (json.status === "success") {
      v2EcologicalCases = (v2EcologicalCases || []).filter(x => x.eco_uid !== ecoUid);
      renderEcologicalView();
      document.getElementById("modalV2EcoEdit").classList.add("hidden");
      window.WraIdbCache?.updateCachedSheetData?.("ecological_cases", v2EcologicalCases);
      alert(json.message || "已刪除");
      window.WraIdbCache?.triggerBackgroundSync?.("lifecycle");
    } else alert(json.message || "刪除失敗");
  } catch (err) {
    alert("刪除失敗：" + err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "刪除此筆"; }
  }
}

function ensureV2EcologicalModals() {
  if (!document.getElementById("modalV2EcoEdit")) {
    const branchOpts = V2_BRANCH_KEYS.map(b => `<option value="${v2DisplayBranch(b)}">${v2DisplayBranch(b)}</option>`).join("");
    const d = document.createElement("div");
    d.innerHTML = `
      <div id="modalV2EcoEdit" class="hidden fixed inset-0 bg-[#1D3557]/65 flex items-center justify-center z-50 p-4">
        <div class="bg-[#F7F5F0] rounded-lg shadow-xl p-5 w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-3 text-xs">
          <div class="flex items-center justify-between border-b border-[#1D3557]/15 pb-2">
            <h2 id="ecoEdModalTitle" class="text-base font-bold text-[#1D3557]">編輯生態檢核案件</h2>
            <button type="button" onclick="document.getElementById('modalV2EcoEdit').classList.add('hidden')" class="text-xs font-bold text-[#1D3557]/60">✕</button>
          </div>
          <input type="hidden" id="ecoEdUid" />
          <div class="bg-white border border-[#1D3557]/12 rounded p-3 space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-1">
              <span class="font-bold text-[#004E89]">1. 基本資料</span>
              <div class="flex items-center gap-2 text-[11px]">
                <span class="text-[#1D3557]/65">結案基準日：<strong id="lblEcoAutoCloseHint" class="font-mono text-[#004E89]"></strong></span>
                <select id="ecoEdStatus" class="border border-[#1D3557]/25 rounded px-2 py-0.5 bg-[#FAF3E0] font-bold text-[#1D3557]"><option value="執行中">執行中</option><option value="已結案">已結案</option></select>
              </div>
            </div>
            <div class="grid grid-cols-3 gap-2.5">
              <div><label class="font-bold block mb-1">第1年年度 (民國)</label><input id="ecoEdStartYr" type="number" oninput="onEcoStartYrInput()" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1 font-mono" /></div>
              <div><label class="font-bold block mb-1">第2年年度 (單年度填同上)</label><input id="ecoEdEndYr" type="number" oninput="updateEcoModalYearLabels()" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1 font-mono" /></div>
              <div><label class="font-bold block mb-1">分署別</label><select id="ecoEdBranch" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1">${branchOpts}</select></div>
            </div>
            <div><label class="font-bold block mb-1">案名</label><input id="ecoEdPlanName" type="text" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1" /></div>
            <div><label class="font-bold block mb-1 text-[#004E89]">執行廠商</label><input id="ecoEdVendor" type="text" class="w-full border border-[#004E89]/35 bg-white rounded px-2 py-1" /></div>
            <div class="grid grid-cols-2 gap-2.5">
              <div><label id="lblEcoYear1Code" class="font-bold block mb-1">第1年工程編號</label><input id="ecoEdYear1Code" type="text" class="w-full border border-[#1D3557]/25 bg-white rounded px-2 py-1 font-mono" /></div>
              <div id="wrapEcoYear2Code"><label id="lblEcoYear2Code" class="font-bold block mb-1 text-[#004E89]">第2年工程編號</label><input id="ecoEdYear2Code" type="text" class="w-full border border-[#004E89]/35 bg-white rounded px-2 py-1 font-mono" /></div>
            </div>
          </div>
          <div class="bg-white border border-[#1D3557]/12 rounded p-3 space-y-2.5">
            <div class="font-bold text-[#004E89] border-b border-slate-100 pb-1">2. 核定經費（單位：千元）</div>
            <div class="grid grid-cols-2 gap-2.5">
              <div><label id="lblEcoYear1Appr" class="font-bold block mb-1">第1年核定經費</label><input id="ecoEdYear1Appr" type="number" step="0.001" class="w-full border border-[#1D3557]/25 bg-white rounded px-2 py-1 font-mono font-bold" /></div>
              <div id="wrapEcoYear2Appr"><label id="lblEcoYear2Appr" class="font-bold block mb-1 text-[#004E89]">第2年核定經費</label><input id="ecoEdYear2Appr" type="number" step="0.001" class="w-full border border-[#004E89]/35 bg-white rounded px-2 py-1 font-mono font-bold" /></div>
            </div>
          </div>
          <div class="bg-white border border-[#1D3557]/12 rounded p-3 space-y-2.5">
            <div class="font-bold text-[#004E89] border-b border-slate-100 pb-1">3. 招(決)標資訊（單位：千元）</div>
            <div class="grid grid-cols-3 gap-2.5">
              <div><label class="font-bold block mb-1">預算金額</label><input id="ecoEdBudget" type="number" step="0.001" class="w-full border border-[#1D3557]/25 bg-white rounded px-2 py-1 font-mono" /></div>
              <div><label class="font-bold block mb-1 text-[#ED6D35]">決標金額</label><input id="ecoEdAwardAmt" type="number" step="0.001" class="w-full border border-[#ED6D35]/45 bg-white rounded px-2 py-1 font-mono font-bold" /></div>
              <div><label class="font-bold block mb-1 text-[#004E89]">採購金額(契約上限(含後擴))</label><input id="ecoEdPurchase" type="number" step="0.001" oninput="updateEcoOverLimitWarning()" class="w-full border border-[#004E89]/35 bg-white rounded px-2 py-1 font-mono" /></div>
            </div>
            <div class="grid grid-cols-2 gap-2.5">
              <div><label class="font-bold block mb-1 text-[#004E89]">決標公告日</label><input id="ecoEdAwardDate" type="date" class="w-full border border-[#004E89]/35 bg-white rounded px-2 py-1 font-mono" /></div>
              <div><label class="font-bold block mb-1 text-[#ED6D35]">是否訂有後續擴充</label><select id="ecoEdExtension" class="w-full border border-[#ED6D35]/45 bg-white rounded px-2 py-1 font-bold text-[#1D3557]"><option value="是" selected>是</option><option value="否">否</option></select></div>
            </div>
          </div>
          <div class="bg-white border border-[#1D3557]/12 rounded p-3 space-y-2.5">
            <div class="font-bold text-[#004E89] border-b border-slate-100 pb-1">4. 執行情形（單位：千元）</div>
            <div class="grid grid-cols-2 gap-2.5">
              <div><label id="lblEcoYear1Exec" class="font-bold block mb-1">第1年執行經費</label><input id="ecoEdYear1Exec" type="number" step="0.001" oninput="updateEcoOverLimitWarning()" class="w-full border border-[#1D3557]/25 bg-white rounded px-2 py-1 font-mono font-bold" /></div>
              <div id="wrapEcoYear2Exec"><label id="lblEcoYear2Exec" class="font-bold block mb-1 text-[#004E89]">第2年執行經費</label><input id="ecoEdYear2Exec" type="number" step="0.001" oninput="updateEcoOverLimitWarning()" class="w-full border border-[#004E89]/35 bg-white rounded px-2 py-1 font-mono font-bold" /></div>
            </div>
            <div id="ecoOverLimitAlert" class="hidden px-2.5 py-1.5 rounded bg-[#FEF2F2] border border-[#FCA5A5] text-[#B91C1C] font-bold text-xs">⚠ 請確認是否超過採購金額上限</div>
          </div>
          <div class="bg-white border border-[#1D3557]/12 rounded p-3 space-y-1.5">
            <label class="font-bold block text-[#004E89]">5. 備註</label>
            <textarea id="ecoEdRemark" rows="2" class="w-full border border-[#1D3557]/20 bg-white rounded px-2 py-1"></textarea>
          </div>
          <div class="flex items-center justify-between pt-1">
            <button type="button" id="btnDeleteV2EcoCase" onclick="deleteV2EcoCase()" class="hidden px-3 py-1.5 bg-rose-50 text-rose-700 border border-rose-200 rounded font-bold">刪除此筆</button>
            <div class="flex gap-2 ml-auto">
              <button type="button" onclick="document.getElementById('modalV2EcoEdit').classList.add('hidden')" class="px-3 py-1.5 bg-white border border-[#1D3557]/20 rounded font-bold">取消</button>
              <button type="button" id="btnSaveV2EcoCase" onclick="saveV2EcoCase()" class="px-4 py-1.5 bg-[#ED6D35] text-white rounded font-bold">儲存</button>
            </div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(d.firstElementChild);
  }
  if (!document.getElementById("modalV2EcoBatch")) {
    const d = document.createElement("div");
    d.innerHTML = `<div id="modalV2EcoBatch" class="hidden fixed inset-0 bg-[#1D3557]/65 flex items-center justify-center z-50 p-4"><div class="bg-[#F7F5F0] rounded-lg shadow-xl p-5 w-full max-w-4xl max-h-[90vh] overflow-y-auto space-y-3 text-xs"><div class="flex items-center justify-between border-b border-[#1D3557]/15 pb-2"><h2 class="text-base font-bold text-[#1D3557]">一次建立 2 年 1 期一～十分署生態檢核案件表</h2><button type="button" onclick="document.getElementById('modalV2EcoBatch').classList.add('hidden')" class="text-xs font-bold">✕</button></div><div class="flex items-center gap-3 bg-[#FAF3E0] border border-[#1D3557]/15 rounded p-2.5"><label class="font-bold">期別起始年度：</label><input id="ecoBatchStartYr" type="number" onchange="document.getElementById('ecoBatchEndYr').value = parseInt(this.value,10)+1; renderEcoBatchPeriodTable();" class="w-20 border border-[#1D3557]/25 bg-white rounded px-2 py-1 font-mono font-bold" /><span>至</span><input id="ecoBatchEndYr" type="number" onchange="renderEcoBatchPeriodTable()" class="w-20 border border-[#1D3557]/25 bg-white rounded px-2 py-1 font-mono font-bold" /></div><div class="overflow-x-auto bg-white border border-[#1D3557]/15 rounded"><table class="w-full text-xs border-collapse"><thead><tr><th class="p-2 text-center">分署別</th><th class="p-2 text-left">案名</th><th class="p-2 text-right">第1年核定(千元)</th><th class="p-2 text-right">第2年核定(千元)</th><th class="p-2 text-center">第1年工程編號</th></tr></thead><tbody id="tbodyEcoBatch" class="divide-y divide-slate-200"></tbody></table></div><div class="flex justify-end gap-2 pt-2"><button type="button" onclick="document.getElementById('modalV2EcoBatch').classList.add('hidden')" class="px-3 py-1.5 bg-white border border-[#1D3557]/20 rounded font-bold">取消</button><button type="button" id="btnSubmitEcoBatch" onclick="submitV2EcoBatchPeriod()" class="px-4 py-1.5 bg-[#ED6D35] text-white rounded font-bold">確認寫入 10 分署案件</button></div></div></div>`;
    document.body.appendChild(d.firstElementChild);
  }
  if (!document.getElementById("modalV2EcoImport")) {
    const d = document.createElement("div");
    d.innerHTML = `<div id="modalV2EcoImport" class="hidden fixed inset-0 bg-[#1D3557]/65 flex items-center justify-center z-50 p-4"><div class="bg-[#F7F5F0] rounded-lg shadow-xl p-5 w-full max-w-3xl space-y-3 text-xs"><h2 class="text-base font-bold text-[#ED6D35]">生態檢核案件 Excel 匯入預覽</h2><p id="lblV2EcoImportSummary" class="font-bold text-[#1D3557]"></p><div class="max-h-72 overflow-y-auto bg-white border border-[#1D3557]/15 rounded"><table class="w-full text-xs border-collapse"><thead><tr><th class="p-2 text-center">年度</th><th class="p-2 text-center">分署別</th><th class="p-2 text-left">案名</th><th class="p-2 text-right">核定經費(千元)</th></tr></thead><tbody id="tbodyV2EcoImport" class="divide-y divide-slate-200"></tbody></table></div><div class="flex justify-end gap-2 pt-2"><button type="button" onclick="document.getElementById('modalV2EcoImport').classList.add('hidden')" class="px-3 py-1.5 bg-white border border-[#1D3557]/20 rounded font-bold">取消</button><button type="button" id="btnConfirmV2EcoImport" onclick="confirmV2EcoExcelImport()" class="px-4 py-1.5 bg-[#ED6D35] text-white rounded font-bold">確認匯入</button></div></div></div>`;
    document.body.appendChild(d.firstElementChild);
  }
}
