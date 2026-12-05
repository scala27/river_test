/**
 * 治水雲庫 V2 — ① 年度核定案件新增、編輯與跨年重核定儲存模組
 */
function setV2EdNatureValue(rawNature) {
  const sel = document.getElementById("v2EdNature");
  if (!sel) return;
  Array.from(sel.querySelectorAll('option[data-legacy-nature="1"]')).forEach(opt => opt.remove());

  const currentList = v2GetCurrentNaturesList();
  const normVal = v2NormNature(rawNature);
  const targetVal = (normVal && normVal !== "-") ? normVal : "河川";

  if (!currentList.includes(targetVal)) {
    const opt = document.createElement("option");
    opt.value = targetVal;
    opt.textContent = targetVal;
    opt.setAttribute("data-legacy-nature", "1");
    sel.appendChild(opt);
  }
  sel.value = targetVal;
}

function openV2ApprovalCreateModal() {
  if (!canEditApproval()) return alert("僅「系統管理」身分可新增案件");
  ensureV2ApprovalModals();
  const rocYear = String(new Date().getFullYear() - 1911);
  document.getElementById("v2EdModalTitle").textContent = "新增核定案件";
  document.getElementById("v2EdUid").value = "";
  document.getElementById("v2EdUidBadge").textContent = "存檔後自動配發";
  document.getElementById("btnToggleReapprovePanel")?.classList.add("hidden");
  document.getElementById("v2ReapprovePanel")?.classList.add("hidden");
  document.getElementById("v2ReapproveHistoryBox")?.classList.add("hidden");

  document.getElementById("v2EdStage").value = "執行管考中";
  document.getElementById("v2EdYear").value = rocYear;
  document.getElementById("v2EdPhase").value = "先期";
  document.getElementById("v2EdDocNo").value = "";
  document.getElementById("v2EdCode").value = "";
  document.getElementById("v2EdBranch").value = "一分署";
  setV2EdNatureValue("河川");
  document.getElementById("v2EdCategory").value = "工程";
  document.getElementById("v2EdCounty").value = "";
  document.getElementById("v2EdTown").value = "";
  document.getElementById("v2EdWater").value = "";
  document.getElementById("v2EdStream").value = "";
  document.getElementById("v2EdName").value = "";
  document.getElementById("v2EdCoords").value = "";
  document.getElementById("v2EdApproved").value = 0;
  document.getElementById("v2EdUsable").value = 0;
  document.getElementById("v2EdLevee").value = 0;
  document.getElementById("v2EdRevet").value = 0;
  document.getElementById("v2EdGate").value = 0;
  document.getElementById("v2EdRoad").value = 0;
  document.getElementById("v2EdOther").value = "";
  document.getElementById("v2EdConcern").value = "";
  document.getElementById("v2EdRemark").value = "";
  document.getElementById("modalV2AppEdit").classList.remove("hidden");
}

function openV2ApprovalEditModal(uid) {
  if (!canEditApproval()) return alert("僅「系統管理」身分可編輯基本資料");
  ensureV2ApprovalModals();
  const c = v2ActiveCases.find(x => x.case_uid === uid);
  if (!c) return;

  document.getElementById("v2EdModalTitle").textContent = "編輯核定案件（完整資料）";
  document.getElementById("v2EdUid").value = uid;
  document.getElementById("v2EdUidBadge").textContent = uid;
  document.getElementById("btnToggleReapprovePanel")?.classList.remove("hidden");
  document.getElementById("v2ReapprovePanel")?.classList.add("hidden");

  const nextYr = String((parseInt(c["核定年度"], 10) || (new Date().getFullYear() - 1911)) + 1);
  if (document.getElementById("v2ReappYear")) document.getElementById("v2ReappYear").value = nextYr;
  if (document.getElementById("v2ReappPhase")) document.getElementById("v2ReappPhase").value = "先期";
  if (document.getElementById("v2ReappCode")) document.getElementById("v2ReappCode").value = "";
  if (document.getElementById("v2ReappDocNo")) document.getElementById("v2ReappDocNo").value = "";
  if (document.getElementById("v2ReappApproved")) document.getElementById("v2ReappApproved").value = c["核定經費_千元"] || 0;
  if (document.getElementById("v2ReappUsable")) document.getElementById("v2ReappUsable").value = c["可支用經費_千元"] || 0;
  if (document.getElementById("v2ReappRemark")) document.getElementById("v2ReappRemark").value = "";

  const prevCodes = String(c["前次工程編號"] || "").trim();
  const reapprLog = String(c["重新核定歷程"] || "").trim();
  const histBox = document.getElementById("v2ReapproveHistoryBox");
  if (histBox) {
    if (prevCodes || reapprLog) {
      histBox.classList.remove("hidden");
      document.getElementById("lblV2PrevCodes").textContent = prevCodes || "-";
      document.getElementById("lblV2ReapprLog").textContent = reapprLog || "-";
    } else {
      histBox.classList.add("hidden");
    }
  }

  document.getElementById("v2EdStage").value = c.lifecycle_stage === "撤案" ? "撤案" : (c.lifecycle_stage === "已結案" ? "已結案" : "執行管考中");
  document.getElementById("v2EdYear").value = c["核定年度"] || "";
  document.getElementById("v2EdPhase").value = c["核定梯次"] || "先期";
  document.getElementById("v2EdDocNo").value = c["核定文號"] || "";
  document.getElementById("v2EdCode").value = c["工程編號"] || "";
  document.getElementById("v2EdBranch").value = v2DisplayBranch(c["分署"]) === "-" ? "一分署" : v2DisplayBranch(c["分署"]);
  setV2EdNatureValue(c["性質"]);
  document.getElementById("v2EdCategory").value = c["類別"] || "工程";
  document.getElementById("v2EdCounty").value = c["縣市"] || "";
  document.getElementById("v2EdTown").value = c["鄉鎮"] || "";
  document.getElementById("v2EdWater").value = c["水系"] || "";
  document.getElementById("v2EdStream").value = c["溪別"] || "";
  document.getElementById("v2EdName").value = c["案件名稱"] || "";
  document.getElementById("v2EdCoords").value = c["座標點位"] || "";
  document.getElementById("v2EdApproved").value = c["核定經費_千元"] || 0;
  document.getElementById("v2EdUsable").value = c["可支用經費_千元"] || 0;
  document.getElementById("v2EdLevee").value = c["堤防_m"] || 0;
  document.getElementById("v2EdRevet").value = c["護岸_m"] || 0;
  document.getElementById("v2EdGate").value = c["水門_座"] || 0;
  document.getElementById("v2EdRoad").value = c["水防道路_m2"] || 0;
  document.getElementById("v2EdOther").value = c["其他結構說明"] || "";
  document.getElementById("v2EdConcern").value = c["地方關切"] || "";
  document.getElementById("v2EdRemark").value = c["備註資訊"] || "";
  document.getElementById("modalV2AppEdit").classList.remove("hidden");
}

function toggleV2ReapprovePanel() {
  document.getElementById("v2ReapprovePanel")?.classList.toggle("hidden");
}

async function submitV2ReapproveCase() {
  if (!canEditApproval()) return alert("僅「系統管理」身分可執行此操作");
  const uid = document.getElementById("v2EdUid").value.trim();
  if (!uid) return;
  const newYear = document.getElementById("v2ReappYear").value.trim();
  const newPhase = document.getElementById("v2ReappPhase").value;
  const newCode = document.getElementById("v2ReappCode").value.trim();
  const newDocNo = document.getElementById("v2ReappDocNo").value.trim();
  const newApproved = parseFloat(document.getElementById("v2ReappApproved").value) || 0;
  const newUsable = parseFloat(document.getElementById("v2ReappUsable").value) || 0;
  const remark = document.getElementById("v2ReappRemark").value.trim();

  if (!newYear) return alert("請輸入新核定年度");
  if (!confirm(`確認為案件 ${uid} 辦理 ${newYear} 年度重新核定換號？（原 case_uid 終身保留，舊工程編號將自動歸入前次工程編號，並同步更新工程進度管考）`)) return;

  const btn = document.getElementById("btnConfirmV2Reapprove");
  if (btn) { btn.disabled = true; btn.textContent = "處理中..."; }
  try {
    const res = await window.fetchGasWithRetry(GAS_API_URL, {
      method: "POST",
      body: JSON.stringify({
        action: "v2_reapprove_case",
        passcode: v2AuthState.passcode,
        record: {
          case_uid: uid,
          new_year: newYear,
          new_phase: newPhase,
          new_code: newCode,
          new_doc_no: newDocNo,
          new_approved_amt: newApproved,
          new_usable_amt: newUsable,
          reapprove_remark: remark
        }
      })
    }, 3);
    const json = await res.json();
    if (json.status === "success") {
      document.getElementById("modalV2AppEdit").classList.add("hidden");
      alert(json.message);
      window.WraIdbCache?.triggerBackgroundSync?.("all");
    } else {
      alert(json.message || "辦理失敗");
    }
  } catch (err) {
    alert("連線失敗：" + err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "確認辦理跨年重核定"; }
  }
}

async function saveV2ApprovalEdit() {
  const uid = document.getElementById("v2EdUid").value.trim();
  const isCreate = !uid;
  const nameVal = document.getElementById("v2EdName").value.trim();
  if (!nameVal) return alert("請輸入案件名稱");

  const record = {
    lifecycle_stage: document.getElementById("v2EdStage").value,
    "核定年度": document.getElementById("v2EdYear").value.trim(),
    "核定梯次": document.getElementById("v2EdPhase").value,
    "核定文號": document.getElementById("v2EdDocNo").value.trim(),
    "工程編號": document.getElementById("v2EdCode").value.trim(),
    "分署": document.getElementById("v2EdBranch").value.trim(),
    "性質": document.getElementById("v2EdNature").value.trim(),
    "類別": document.getElementById("v2EdCategory").value.trim(),
    "縣市": document.getElementById("v2EdCounty").value.trim().replace(/台/g, "臺"),
    "鄉鎮": document.getElementById("v2EdTown").value.trim().replace(/台/g, "臺"),
    "水系": document.getElementById("v2EdWater").value.trim(),
    "溪別": document.getElementById("v2EdStream").value.trim(),
    "案件名稱": nameVal,
    "座標點位": document.getElementById("v2EdCoords").value.trim(),
    "核定經費_千元": parseFloat(document.getElementById("v2EdApproved").value) || 0,
    "可支用經費_千元": parseFloat(document.getElementById("v2EdUsable").value) || 0,
    "堤防_m": parseFloat(document.getElementById("v2EdLevee").value) || 0,
    "護岸_m": parseFloat(document.getElementById("v2EdRevet").value) || 0,
    "水門_座": Math.round(parseFloat(document.getElementById("v2EdGate").value) || 0),
    "水防道路_m2": parseFloat(document.getElementById("v2EdRoad").value) || 0,
    "其他結構說明": document.getElementById("v2EdOther").value.trim(),
    "地方關切": document.getElementById("v2EdConcern").value.trim(),
    "備註資訊": document.getElementById("v2EdRemark").value.trim()
  };
  if (!isCreate) record.case_uid = uid;

  const btn = document.getElementById("btnSaveV2ApprovalEdit");
  if (btn) { btn.disabled = true; btn.textContent = "儲存中..."; }
  try {
    const res = await window.fetchGasWithRetry(GAS_API_URL, {
      method: "POST",
      body: JSON.stringify({
        action: isCreate ? "v2_create_approval" : "v2_update_approval",
        passcode: v2AuthState.passcode,
        record
      })
    }, 3);
    const json = await res.json();
    if (json.status === "success") {
      if (!isCreate) {
        const idx = (v2ActiveCases || []).findIndex(x => x.case_uid === uid);
        if (idx >= 0) v2ActiveCases[idx] = Object.assign({}, v2ActiveCases[idx], record);
      } else if (json.case_uid || json.uid) {
        v2ActiveCases.unshift(Object.assign({}, record, { case_uid: json.case_uid || json.uid }));
      }
      renderApprovalView();
      document.getElementById("modalV2AppEdit").classList.add("hidden");
      window.WraIdbCache?.updateCachedSheetData?.("cases_approved", v2ActiveCases);
      alert(json.message || "儲存成功");
      window.WraIdbCache?.triggerBackgroundSync?.("all");
    } else {
      alert(json.message || "儲存失敗");
    }
  } catch (err) {
    alert("儲存失敗：" + err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "儲存"; }
  }
}
