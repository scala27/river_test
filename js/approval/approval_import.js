/**
 * 治水雲庫 V2 — ① 年度核定歷史庫拉入與 Excel 批次匯入模組
 */
function openV2PullFromMasterModal() {
  if (!canEditApproval()) return alert("僅「系統管理」身分可執行此操作");
  ensureV2ApprovalModals();
  const years = Array.from(new Set((allRecords || []).map(r => String(r["年度"])).filter(Boolean))).sort().reverse();
  const sel = document.getElementById("selV2PullMasterYear");
  sel.innerHTML = years.map(y => `<option value="${y}">${y} 年度</option>`).join("");
  if (years.includes("115")) sel.value = "115";
  updateV2PullMasterPreview();
  document.getElementById("modalV2PullMaster").classList.remove("hidden");
}

function updateV2PullMasterPreview() {
  const yr = document.getElementById("selV2PullMasterYear")?.value || "";
  const list = (allRecords || []).filter(r => String(r["年度"]) === yr && (parseFloat(r["核定經費_千元"]) || 0) > 0);
  const sumYi = list.reduce((acc, r) => acc + (parseFloat(r["核定經費_千元"]) || 0), 0) / 100000;
  const lbl = document.getElementById("lblV2PullMasterCount");
  if (lbl) lbl.textContent = `${yr} 年度共 ${list.length} 件（合計 ${sumYi.toFixed(2)} 億元）`;
}

async function confirmV2PullFromMaster() {
  const yr = document.getElementById("selV2PullMasterYear")?.value || "";
  const phase = document.getElementById("selV2PullMasterPhase")?.value || "先期";
  const list = (allRecords || []).filter(r => String(r["年度"]) === yr && (parseFloat(r["核定經費_千元"]) || 0) > 0);
  if (!list.length) return alert("無可帶入案件");

  const payloadRecords = list.map(r => ({
    "核定年度": String(r["年度"]),
    "分署": r["分署"],
    "性質": typeof formatAppendixToNature === "function" ? formatAppendixToNature(r["附表"]) : r["附表"],
    "類別": normalizeCategoryName(r["類別"]),
    "縣市": r["縣市"],
    "鄉鎮": r["鄉鎮"] || "",
    "水系": r["水系"],
    "溪別": r["溪別"] || "",
    "案件名稱": r["案件名稱"],
    "核定經費_千元": parseFloat(r["核定經費_千元"]) || 0,
    "可支用經費_千元": parseFloat(r["可支用經費_千元"]) || 0,
    "工程編號": r["工程編號"] || "",
    "座標點位": r["座標點位"] || "",
    "堤防_m": parseFloat(r["堤防_m"]) || 0,
    "護岸_m": parseFloat(r["護岸_m"]) || 0,
    "水門_座": Math.round(parseFloat(r["水門_座"]) || 0),
    "水防道路_m2": parseFloat(r["水防道路_m2"]) || 0,
    "其他結構說明": r["其他結構說明"] || "",
    "備註資訊": r["備註資訊"] || "",
    "地方關切": r["地方關切"] || ""
  }));

  const btn = document.getElementById("btnConfirmV2PullMaster");
  if (btn) { btn.disabled = true; btn.textContent = "寫入中..."; }
  try {
    const res = await window.fetchGasWithRetry(GAS_API_URL, {
      method: "POST",
      body: JSON.stringify({
        action: "v2_import_approval",
        passcode: v2AuthState.passcode,
        phase,
        records: payloadRecords
      })
    }, 3);
    const json = await res.json();
    if (json.status === "success") {
      document.getElementById("modalV2PullMaster").classList.add("hidden");
      alert(json.message);
      window.WraIdbCache?.triggerBackgroundSync?.("all");
    } else {
      alert(json.message || "帶入失敗");
    }
  } catch (err) {
    alert("帶入失敗：" + err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "確認帶入"; }
  }
}

function triggerV2ApprovalExcelInput() {
  if (!canEditApproval()) return alert("僅「系統管理」身分可匯入 Excel");
  const inp = document.getElementById("fileV2ApprovalExcel");
  if (!inp) return alert("找不到檔案上傳元件");
  inp.click();
}

function onV2ImportBindChange(idx, val) {
  if (v2PendingApprovalImport[idx]) {
    v2PendingApprovalImport[idx].target_case_uid = String(val || "").trim();
  }
}

function renderV2ImportPreviewTable() {
  const tbody = document.getElementById("tbodyV2AppImport");
  if (!tbody) return;

  tbody.innerHTML = v2PendingApprovalImport.map((r, idx) => {
    const brKey = v2NormBranch(r["分署"]);
    const yr = String(r["核定年度"] || "").trim();
    const sameBranchCases = (v2ActiveCases || []).filter(c =>
      c.lifecycle_stage !== "撤案" &&
      String(c["核定年度"] || "").trim() !== yr &&
      v2NormBranch(c["分署"]) === brKey
    );

    const isLinked = Boolean(r.target_case_uid);
    const rowBg = isLinked ? "bg-[#FAF3E0]" : "bg-white";

    const optsHtml = [
      `<option value="" ${!isLinked ? "selected" : ""}>新案件（配發新 case_uid）</option>`,
      ...sameBranchCases.map(c => {
        const sel = r.target_case_uid === c.case_uid ? "selected" : "";
        const autoTag = (r._autoMatchedUid === c.case_uid) ? "【偵測同案】" : "";
        return `<option value="${escapeHtmlAttr(c.case_uid)}" ${sel}>${autoTag}跨年重核定 → ${escapeHtmlAttr(c.case_uid)} (${escapeHtmlAttr(c["核定年度"])}年｜${escapeHtmlAttr(c["工程編號"] || "無編號")}｜${escapeHtmlAttr(String(c["案件名稱"] || "").slice(0, 16))})</option>`;
      })
    ].join("");

    return `
      <tr class="${rowBg}">
        <td class="p-1.5 text-center whitespace-nowrap">${escapeHtmlAttr(r["核定年度"])}</td>
        <td class="p-1.5 text-center whitespace-nowrap">${escapeHtmlAttr(r["分署"])}</td>
        <td class="p-1.5 text-center whitespace-nowrap">${escapeHtmlAttr(r["縣市"] || "")}${escapeHtmlAttr(r["鄉鎮"] || "")}</td>
        <td class="p-1.5 text-center whitespace-nowrap">${escapeHtmlAttr(r["水系"] || "-")} / ${escapeHtmlAttr(r["溪別"] || "-")}</td>
        <td class="p-1.5">${escapeHtmlAttr(r["案件名稱"])}</td>
        <td class="p-1.5 text-right font-mono whitespace-nowrap">${r["核定經費_千元"].toLocaleString()}</td>
        <td class="p-1.5">
          <select onchange="onV2ImportBindChange(${idx}, this.value); renderV2ImportPreviewTable();"
                  class="w-full max-w-[250px] border ${isLinked ? "border-[#ED6D35] font-bold text-[#ED6D35]" : "border-[#1D3557]/20 text-[#1D3557]"} rounded px-1.5 py-1 bg-white text-[11px]">
            ${optsHtml}
          </select>
        </td>
      </tr>
    `;
  }).join("");
}

function handleV2ApprovalExcelSelect(event) {
  const file = event.target.files[0];
  if (!file) return;
  const yearMatch = file.name.match(/(1\d{2})/);
  const defaultYear = yearMatch ? yearMatch[1] : String(new Date().getFullYear() - 1911);

  const reader = new FileReader();
  reader.onload = e => {
    const wb = XLSX.read(new Uint8Array(e.target.result), { type: "array" });
    const parsed = [];
    let fallbackCnt = 0;
    let concernCnt = 0;
    let autoReapproveCnt = 0;

    wb.SheetNames.forEach((sheetName, idx) => {
      const meta = wb.Workbook?.Sheets?.[idx];
      if (meta && meta.Hidden && meta.Hidden !== 0) return;
      if (sheetName.includes("總表") || sheetName.includes("目錄")) return;

      const matrix = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: "" });
      if (!matrix.length) return;

      let headerIdx = -1;
      for (let i = 0; i < Math.min(10, matrix.length); i++) {
        if ((matrix[i] || []).map(cleanExcelHeaderText).some(h => h.includes("案件名稱") || h.includes("工程名稱"))) {
          headerIdx = i; break;
        }
      }
      if (headerIdx === -1) return;

      let isDual = false;
      if (headerIdx + 1 < matrix.length) {
        const nextClean = (matrix[headerIdx + 1] || []).map(cleanExcelHeaderText);
        if (nextClean.some(h => ["核定經費", "可支用", "建造物名稱", "堤防", "護岸", "改善長度", "意見", "116年", "115年"].some(k => h.includes(k)))) {
          isDual = true;
        }
      }

      const r1 = matrix[headerIdx] || [];
      const r2 = isDual ? (matrix[headerIdx + 1] || []) : [];
      const headers = [];
      for (let c = 0; c < Math.max(r1.length, r2.length); c++) {
        const h1 = cleanExcelHeaderText(r1[c]);
        const h2 = cleanExcelHeaderText(r2[c]);
        headers.push({ comb: h2 || h1, h1, h2 });
      }
      const findCol = (preds, excludeIndices = []) => {
        for (const p of preds) {
          for (let c = 0; c < headers.length; c++) {
            if (excludeIndices.includes(c)) continue;
            if (p(headers[c])) return c;
          }
        }
        return -1;
      };

      const cYear = findCol([h => h.comb === "年度"]);
      const cCat = findCol([h => h.comb === "類別"]);
      const cApp = findCol([h => h.comb === "附表" || h.comb === "性質"]);
      const cBranch = findCol([h => ["分署", "分署別", "執行單位"].includes(h.comb)]);
      const cCounty = findCol([h => h.comb === "縣市" || h.comb === "縣市別"]);
      const cTown = findCol([
        h => ["鄉鎮", "鄉鎮市區", "鄉鎮別", "鄉鎮市", "行政區"].includes(h.comb),
        h => h.comb.includes("鄉鎮") || h.h1.includes("鄉鎮")
      ], [cCounty]);

      const cWater = findCol([
        h => h.comb === "水系" || h.h1 === "水系" || h.h2 === "水系",
        h => h.comb.includes("水系") && !h.comb.includes("溪別")
      ]);
      const cStream = findCol([
        h => h.comb === "溪別" || h.h1 === "溪別" || h.h2 === "溪別",
        h => h.comb.includes("溪別") || h.h1.includes("溪別"),
        h => ["排水名稱", "海岸名稱", "河川名稱"].includes(h.comb)
      ], [cWater]);

      const cName = findCol([h => h.comb === "案件名稱" || h.comb === "工程名稱"]);
      const cApproved = findCol([h => h.comb.includes("核定經費")]);
      const cReq = findCol([h => h.comb.includes("經費需求")]);
      const cUsable = findCol([h => h.comb.includes("可支用經費")]);
      const cCode = findCol([h => h.comb.includes("工程編號")]);
      const cCoords = findCol([h => h.comb.includes("座標點位")]);
      const cLevee = findCol([h => h.comb === "堤防_m", h => h.comb.includes("堤防")]);
      const cRevet = findCol([h => h.comb === "護岸_m", h => h.comb.includes("護岸")]);
      const cGate = findCol([h => h.comb === "水門_座", h => h.comb.includes("水門")]);
      const cRoad = findCol([h => h.comb === "水防道路_m2", h => h.comb.includes("水防道路")]);
      const cOther = findCol([h => h.comb === "其他結構說明", h => h.comb === "其他"]);
      const cRemark = findCol([h => h.comb === "備註資訊" || h.comb === "備註"]);
      const cConcern = findCol([h => h.comb.includes("地方關切") || h.comb.includes("民代關切")]);

      for (let r = headerIdx + (isDual ? 2 : 1); r < matrix.length; r++) {
        const row = matrix[r] || [];
        const getV = i => (i >= 0 && i < row.length ? row[i] : "");
        const pName = normalizeText(getV(cName));
        const bName = normalizeText(getV(cBranch)).replace("水規所", "水規分署");
        if (!pName || !bName || ["合計", "小計", "總計"].some(k => pName.includes(k) || bName.includes(k))) continue;

        let approvedVal = parseExcelNumber(getV(cApproved));
        const reqVal = parseExcelNumber(getV(cReq));
        if (approvedVal <= 0 && reqVal > 0) { approvedVal = reqVal; fallbackCnt++; }

        const remarkText = normalizeText(getV(cRemark));
        let concernText = normalizeText(getV(cConcern));
        if (!concernText && remarkText && typeof extractConcernFromRemark === "function") {
          concernText = extractConcernFromRemark(remarkText);
          if (concernText) concernCnt++;
        }

        const itemObj = {
          "核定年度": normalizeText(getV(cYear) || defaultYear),
          "分署": bName,
          "性質": formatAppendixToNature(normalizeText(getV(cApp) || sheetName)),
          "類別": normalizeCategoryName(getV(cCat) || "工程"),
          "縣市": normalizeText(getV(cCounty)).replace(/台/g, "臺"),
          "鄉鎮": normalizeText(getV(cTown)).replace(/台/g, "臺"),
          "水系": normalizeText(getV(cWater)),
          "溪別": normalizeText(getV(cStream)),
          "案件名稱": pName,
          "核定經費_千元": approvedVal,
          "可支用經費_千元": parseExcelNumber(getV(cUsable)),
          "工程編號": normalizeText(getV(cCode)),
          "座標點位": normalizeText(getV(cCoords)),
          "堤防_m": parseExcelNumber(getV(cLevee)),
          "護岸_m": parseExcelNumber(getV(cRevet)),
          "水門_座": Math.round(parseExcelNumber(getV(cGate))),
          "水防道路_m2": parseExcelNumber(getV(cRoad)),
          "其他結構說明": normalizeText(getV(cOther)),
          "備註資訊": remarkText,
          "地方關切": concernText,
          target_case_uid: "",
          _autoMatchedUid: ""
        };

        const cand = findCrossYearCandidateForImport(itemObj);
        if (cand) {
          itemObj.target_case_uid = cand.case_uid;
          itemObj._autoMatchedUid = cand.case_uid;
          autoReapproveCnt++;
        }

        parsed.push(itemObj);
      }
    });

    v2PendingApprovalImport = parsed;
    ensureV2ApprovalModals();
    document.getElementById("lblV2AppImportSummary").textContent =
      `《${file.name}》共 ${parsed.length} 件（偵測跨年重核定舊案 ${autoReapproveCnt} 件、需求代核定 ${fallbackCnt} 件、地方關切 ${concernCnt} 件）`;
    renderV2ImportPreviewTable();
    document.getElementById("modalV2AppImport").classList.remove("hidden");
    event.target.value = "";
  };
  reader.readAsArrayBuffer(file);
}

async function confirmV2ApprovalImport() {
  if (!v2PendingApprovalImport.length) return;
  const phase = document.getElementById("selV2ImportPhase")?.value || "先期";
  const btn = document.getElementById("btnConfirmV2AppImport");
  if (btn) { btn.disabled = true; btn.textContent = "寫入中..."; }
  try {
    const cleanRecords = v2PendingApprovalImport.map(r => {
      const copy = { ...r };
      delete copy._autoMatchedUid;
      return copy;
    });

    const res = await window.fetchGasWithRetry(GAS_API_URL, {
      method: "POST",
      body: JSON.stringify({
        action: "v2_import_approval",
        passcode: v2AuthState.passcode,
        phase,
        records: cleanRecords
      })
    }, 3);
    const json = await res.json();
    if (json.status === "success") {
      document.getElementById("modalV2AppImport").classList.add("hidden");
      alert(json.message);
      window.WraIdbCache?.triggerBackgroundSync?.("all");
    } else {
      alert(json.message || "匯入失敗");
    }
  } catch (err) {
    alert("寫入失敗：" + err.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "確認匯入"; }
  }
}
