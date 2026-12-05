/**
 * 治水雲庫 V2.16.1 — 第 0 站「會前提報」多附表雙列表頭與單表 Excel 解析模組
 * 支援《116年-先期.xlsx》多附表雙列表頭（Row 2 + Row 3）與一般平表相容解析
 */
(function () {
  "use strict";

  const WP = (window.WraProposed = window.WraProposed || {});

  const LOCAL_CONCERN_RE = /(立法委員|立委|議員|陳情|署長|交辦|顧問)/;
  const SUMMARY_NOISE_RE = /^(小計|合計|總計|總計金額|合\s*計|總\s*計|小\s*計)$/;

  const FLAT_ALIASES = {
    year: ["年度", "提報年度", "核定年度", "計畫年度"],
    branch: ["分署", "分署別", "執行機關", "單位"],
    nature: ["性質", "附表", "附表性質", "計畫性質"],
    category: ["類別", "案件類別", "工程類別"],
    city: ["縣市", "縣市別", "所在縣市"],
    town: ["鄉鎮", "鄉鎮市", "鄉鎮市區", "鄉鎮區"],
    riverSystem: ["水系", "水系名稱"],
    river: ["溪別", "排水名稱", "海岸名稱", "溪別、區排或海岸名稱", "河川/排水", "河川名稱"],
    name: ["案件名稱", "工程名稱", "計畫名稱", "案名"],
    proposedBudget: ["提報經費_千元", "核定經費_千元", "經費需求(千元)", "經費(千元)", "提報經費(千元)", "提報經費", "核定經費"],
    estSpend: ["預估可支用_千元", "可支用經費_千元", "預估可支用(千元)", "預估可支用", "可支用經費"],
    localConcern: ["地方關切", "關切事項", "地方建議"],
    note: ["提報備註", "備註", "備註資訊", "說明"]
  };

  const cleanStr = (v) => String(v === undefined || v === null ? "" : v).normalize("NFKC").trim();
  const compactHeader = (v) => cleanStr(v).replace(/[\r\n\s]+/g, "");

  function parseNum(v) {
    if (typeof WP.parseCleanNumber === "function") return WP.parseCleanNumber(v);
    if (typeof v === "number") return Number.isFinite(v) ? v : 0;
    const s = cleanStr(v).replace(/[,，\s$￥元千元]/g, "");
    if (!s || s === "-") return 0;
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : 0;
  }

  function normYear(v) {
    if (typeof WP.normalizeYear === "function") return WP.normalizeYear(v);
    const m = cleanStr(v).match(/(\d{2,3})/);
    return m ? m[1] : "";
  }

  function inferNatureFromSheet(sheetName, basinVal, category) {
    const sn = compactHeader(sheetName);
    if (category === "維修改善工程" || /附表[5五]|構造物維修/.test(sn)) return "維修";
    if (/附表[1一]/.test(sn)) return "河川";
    if (/附表[2二]/.test(sn)) return "區排";
    if (/附表[3三]/.test(sn)) return "海岸";
    if (/附表[4四]/.test(sn)) return cleanStr(basinVal) || "環境";
    return cleanStr(basinVal);
  }

  function extractLocalConcern(noteText) {
    const raw = cleanStr(noteText);
    if (!raw || !LOCAL_CONCERN_RE.test(raw)) return "";
    const parts = raw.split(/[。\r\n；;]+/).map((s) => s.trim()).filter((s) => s && LOCAL_CONCERN_RE.test(s));
    const joined = (parts.length ? parts.join("；") : raw).replace(/\s+/g, " ").trim();
    return joined.length > 60 ? `${joined.slice(0, 58)}...` : joined;
  }

  function findDualHeaderRow(matrix) {
    const limit = Math.min(matrix.length, 10);
    for (let r = 0; r < limit; r++) {
      const row = (matrix[r] || []).map(compactHeader);
      const hasIdx = row.some((c) => c === "項次" || c.includes("項次"));
      const hasName = row.some((c) => c.includes("案件名稱"));
      if (hasIdx && hasName) return r;
    }
    return -1;
  }

  function buildDualColMap(rMain, rSub) {
    const len = Math.max(rMain.length, rSub.length);
    const main = Array.from({ length: len }, (_, i) => compactHeader(rMain[i]));
    const sub = Array.from({ length: len }, (_, i) => compactHeader(rSub[i]));
    const find = (fn) => {
      for (let i = 0; i < len; i++) { if (fn(main[i], sub[i], i)) return i; }
      return -1;
    };
    const nameCol = find((m) => m.includes("案件名稱"));
    const estCol = find((m, s) => (/\(A\)|（A）/.test(s) || (/^\d{2,3}年/.test(s) && !s.includes("可支用")) || s.includes("當年")) && !s.includes("可支用"));
    const totalCol = find((m) => m.includes("經費需求")) >= 0
      ? find((m) => m.includes("經費需求"))
      : (find((m, s) => m.includes("提報經費") || m.includes("核定經費") || s.includes("核定經費")) >= 0
        ? find((m, s) => m.includes("提報經費") || m.includes("核定經費") || s.includes("核定經費"))
        : estCol);

    const detectedYearFromSub = estCol >= 0 ? normYear(sub[estCol]) : "";
    return {
      detectedYearFromSub,
      idx: find((m) => m === "項次" || m.includes("項次")),
      category: find((m) => m === "類別" || m.includes("類別")),
      branch: find((m) => m === "分署別" || m === "分署" || m.includes("分署")),
      city: find((m) => m === "縣市" || m.includes("縣市")),
      town: find((m) => m.includes("鄉鎮市") || m.includes("鄉鎮")),
      basin: find((m) => m.includes("流域別")),
      riverSystem: find((m) => m === "水系" || m.includes("水系")),
      river: find((m) => m.includes("溪別、區排或海岸名稱") || m === "溪別" || m.includes("排水名稱") || m.includes("海岸名稱") || m.includes("溪別")),
      name: nameCol,
      proposedBudget: totalCol,
      estSpend: estCol,
      opinion: find((m, s, i) => i > nameCol && (s === "意見" || s.includes("意見"))),
      localConcern: find((m) => m.includes("地方關切")),
      note: find((m) => m === "備註" || m === "提報備註") >= 0
        ? find((m) => m === "備註" || m === "提報備註")
        : find((m, s, i) => i > nameCol && m.includes("備註"))
    };
  }

  function isPositiveInt(val) {
    const s = cleanStr(val);
    if (!s) return false;
    const n = Number(s);
    return Number.isFinite(n) && n > 0 && Number.isInteger(n);
  }

  function parseDualSheet(sheetName, matrix, defaultYear, startSeq) {
    const hdrIdx = findDualHeaderRow(matrix);
    if (hdrIdx < 0) return null;
    const map = buildDualColMap(matrix[hdrIdx] || [], matrix[hdrIdx + 1] || []);
    const sheetYear = map.detectedYearFromSub || defaultYear;
    const isDrainOrCoast = /附表[2二3三]/.test(compactHeader(sheetName));
    const parsed = [];

    for (let r = hdrIdx + 2; r < matrix.length; r++) {
      const cells = matrix[r] || [];
      if (map.idx >= 0 && !isPositiveInt(cells[map.idx])) continue;
      const name = map.name >= 0 ? cleanStr(cells[map.name]) : "";
      if (!name || SUMMARY_NOISE_RE.test(name)) continue;

      const rawCat = map.category >= 0 ? cells[map.category] : "";
      const category = typeof WP.normalizeProposedCategory === "function"
        ? WP.normalizeProposedCategory(rawCat, sheetName, name)
        : cleanStr(rawCat);
      const basinVal = map.basin >= 0 ? cleanStr(cells[map.basin]) : "";
      const nature = inferNatureFromSheet(sheetName, basinVal, category);
      const rawNote = map.note >= 0 ? cleanStr(cells[map.note]) : "";
      const opinion = map.opinion >= 0 ? cleanStr(cells[map.opinion]) : "";
      const mergedNote = opinion ? (rawNote ? `[初擬：${opinion}] ${rawNote}` : `[初擬：${opinion}]`) : rawNote;
      const explicitLC = map.localConcern >= 0 ? cleanStr(cells[map.localConcern]) : "";
      const localConcern = explicitLC || extractLocalConcern(rawNote || mergedNote);
      const rawBranch = map.branch >= 0 ? cells[map.branch] : "";
      const branch = typeof WP.normalizeProposedBranch === "function" ? WP.normalizeProposedBranch(rawBranch) : cleanStr(rawBranch);

      const draft = {
        year: sheetYear,
        sheetName,
        branch,
        nature,
        category,
        city: map.city >= 0 ? cells[map.city] : "",
        town: map.town >= 0 ? cells[map.town] : "",
        riverSystem: (!isDrainOrCoast && map.riverSystem >= 0) ? cells[map.riverSystem] : "",
        river: map.river >= 0 ? cells[map.river] : "",
        name,
        proposedBudget: map.proposedBudget >= 0 ? parseNum(cells[map.proposedBudget]) : 0,
        estSpend: map.estSpend >= 0 ? parseNum(cells[map.estSpend]) : 0,
        localConcern,
        note: mergedNote
      };
      const norm = typeof WP.normalizeProposedRow === "function"
        ? WP.normalizeProposedRow(draft, startSeq + parsed.length)
        : draft;
      parsed.push(norm);
    }
    return { sheetName, detectedYear: map.detectedYearFromSub, rows: parsed };
  }

  function matchFlatHeader(cellText) {
    const clean = compactHeader(cellText);
    if (!clean) return "";
    const keys = Object.keys(FLAT_ALIASES);
    for (let i = 0; i < keys.length; i++) {
      if (FLAT_ALIASES[keys[i]].some((a) => clean === a.replace(/\s+/g, ""))) return keys[i];
    }
    for (let i = 0; i < keys.length; i++) {
      if (FLAT_ALIASES[keys[i]].some((a) => clean.includes(a.replace(/\s+/g, "")))) return keys[i];
    }
    return "";
  }

  function parseFlatFallback(wb, fileYear) {
    const sheetName = wb.SheetNames[0];
    const matrix = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: "" });
    let headerIdx = -1, bestMap = {}, bestScore = 0;
    for (let r = 0; r < Math.min(matrix.length, 12); r++) {
      const colMap = {};
      (matrix[r] || []).forEach((cell, cIdx) => {
        const f = matchFlatHeader(cell);
        if (f && colMap[f] === undefined) colMap[f] = cIdx;
      });
      const score = Object.keys(colMap).length;
      if (score > bestScore && (colMap.name !== undefined || score >= 3)) {
        bestScore = score; headerIdx = r; bestMap = colMap;
      }
    }
    if (headerIdx < 0 || bestMap.name === undefined) {
      throw new Error("無法偵測有效表頭（需包含「案件名稱」欄位）");
    }
    const rows = [];
    for (let r = headerIdx + 1; r < matrix.length; r++) {
      const cells = matrix[r] || [];
      const first = cleanStr(cells[0]);
      const draft = { sheetName };
      Object.keys(bestMap).forEach((f) => { draft[f] = cells[bestMap[f]]; });
      if (typeof WP.normalizeProposedBranch === "function") draft.branch = WP.normalizeProposedBranch(draft.branch);
      if (typeof WP.normalizeProposedCategory === "function") {
        draft.category = WP.normalizeProposedCategory(draft.category, sheetName, draft.name);
      }
      if (draft.category === "維修改善工程") draft.nature = "維修";
      if (!draft.localConcern && draft.note) draft.localConcern = extractLocalConcern(draft.note);
      const norm = typeof WP.normalizeProposedRow === "function"
        ? WP.normalizeProposedRow(draft, rows.length + 1)
        : draft;
      if (!norm.name || SUMMARY_NOISE_RE.test(first) || SUMMARY_NOISE_RE.test(norm.name) || SUMMARY_NOISE_RE.test(norm.branch)) continue;
      rows.push(norm);
    }
    return { rows, detectedYear: fileYear, sheetSummary: [{ sheet: sheetName, count: rows.length }] };
  }

  function parseProposedExcelFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error("未選擇 Excel 檔案"));
      if (typeof XLSX === "undefined") return reject(new Error("未載入 XLSX 解析引擎"));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("讀取檔案失敗"));
      reader.onload = (ev) => {
        try {
          const wb = XLSX.read(new Uint8Array(ev.target.result), { type: "array" });
          if (!wb.SheetNames || !wb.SheetNames.length) return reject(new Error("工作簿中無可用工作表"));
          const fileYear = normYear(file.name);
          const dualRows = [], sheetSummary = [];
          let dualMatchedSheets = 0, subHeaderYear = "";

          wb.SheetNames.forEach((sn) => {
            const matrix = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: "" });
            if (!matrix.length) return;
            const res = parseDualSheet(sn, matrix, fileYear, dualRows.length + 1);
            if (!res) return;
            dualMatchedSheets++;
            if (!subHeaderYear && res.detectedYear) subHeaderYear = res.detectedYear;
            sheetSummary.push({ sheet: sn, count: res.rows.length });
            res.rows.forEach((item) => dualRows.push(item));
          });

          let rawParsed = dualRows, modeYear = fileYear || subHeaderYear;
          if (dualMatchedSheets === 0) {
            const flat = parseFlatFallback(wb, fileYear);
            rawParsed = flat.rows;
            modeYear = flat.detectedYear;
            sheetSummary.push(...flat.sheetSummary);
          }
          if (!rawParsed.length) return reject(new Error("解析後無有效提報案件（已自動略過空白與小計／總計列）"));

          const yearCount = {};
          rawParsed.forEach((r) => { if (r.year) yearCount[r.year] = (yearCount[r.year] || 0) + 1; });
          const detectedYear = Object.keys(yearCount).sort((a, b) => yearCount[b] - yearCount[a])[0]
            || modeYear
            || String(new Date().getFullYear() - 1911 + 1);

          let missingBranch = 0, localConcernCount = 0;
          const rows = rawParsed.map((item, i) => {
            if (!item.branch) missingBranch++;
            if (item.localConcern) localConcernCount++;
            const y = item.year || detectedYear;
            return Object.assign({}, item, {
              year: y, id: `prop_${y}_${i + 1}`,
              "提報年度": y, "分署": item.branch || "", "性質": item.nature || "",
              "類別": item.category || "", "縣市": item.city || "", "鄉鎮": item.town || "",
              "水系": item.riverSystem || "", "溪別": item.river || "", "案件名稱": item.name || "",
              "提報經費_千元": item.proposedBudget || 0, "預估可支用_千元": item.estSpend || 0,
              "地方關切": item.localConcern || "", "提報備註": item.note || ""
            });
          });

          const warnings = [];
          if (missingBranch > 0) warnings.push(`有 ${missingBranch} 筆案件缺少分署欄位`);
          const totalBudget = Math.round(rows.reduce((s, r) => s + r.proposedBudget, 0) * 100) / 100;
          const totalEstSpend = Math.round(rows.reduce((s, r) => s + r.estSpend, 0) * 100) / 100;
          resolve({ year: detectedYear, rows, totalBudget, totalEstSpend, localConcernCount, sheetSummary, warnings });
        } catch (err) {
          reject(err);
        }
      };
      reader.readAsArrayBuffer(file);
    });
  }

  WP.extractLocalConcern = extractLocalConcern;
  WP.parseProposedExcelFile = parseProposedExcelFile;
})();
