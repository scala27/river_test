/**
 * 治水雲庫 V2.17 — 行動端 LINE 純文字摘要引擎與一鍵複製工具
 * 暴露命名空間：window.WraMobileLineCopy
 */
(function () {
  "use strict";

  const STRUCT_LEN_RE = new RegExp(
    "(?:(?:新設|新建|修復|改建|加高|整建|改善|辦理|施作|興建|防災|應急|復建|清疏|疏濬)?(?:堤防|護岸|水防道路|防汛道路|水門|抽水站|抽水機|滯洪池|排水路|區排|箱涵|護坡|丁壩|固床工|擋土牆|防洪牆|引水路|渠道|橋梁|便橋|河道|堤頂|坡面|胸牆|拋石|蛇籠|塊石|鋼板樁|基樁|疏濬|清疏))" +
    "\\s*(?:約|長|總長|長度|面積|體積|共|計|約長)?\\s*" +
    "\\d+(?:[.,]\\d+)?(?:\\s*[~～至-]\\s*\\d+(?:[.,]\\d+)?)?\\s*" +
    "(?:平方公尺|立方公尺|萬立方公尺|萬m3|萬m³|公里|公尺|公頃|m²|m2|m³|m3|㎡|km|KM|m|M|米|座|處|組|扇|支|段|處所)",
    "g"
  );
  const LOOSE_LEN_RE = /(?:長度|總長|面積|高度|寬度)\s*(?:約|計)?\s*\d+(?:[.,]\d+)?\s*(?:平方公尺|立方公尺|公里|公尺|公頃|m²|m2|m³|m3|㎡|km|m|M|米)/g;

  let toastTimer = null;

  function cleanText(val) {
    return String(val == null ? "" : val).replace(/\s+/g, " ").trim();
  }

  function hasMeaningfulText(val) {
    const s = cleanText(val);
    return Boolean(s && s !== "-" && s !== "—" && s !== "無" && s !== "N/A");
  }

  function parseAmountThousand(val) {
    if (typeof val === "number") return Number.isFinite(val) ? val : 0;
    const raw = String(val == null ? "" : val).replace(/,/g, "");
    const m = raw.match(/-?\d+(?:\.\d+)?/);
    if (!m) return 0;
    const n = parseFloat(m[0]);
    return Number.isFinite(n) ? n : 0;
  }

  function formatThousand(n) {
    const v = Number(n) || 0;
    return Math.round(v).toLocaleString("zh-TW");
  }

  function stripStructureLength(str) {
    const raw = cleanText(str);
    if (!raw) return "";
    let out = raw.replace(STRUCT_LEN_RE, "").replace(LOOSE_LEN_RE, "");
    out = out
      .replace(/[（(]\s*[、,，;；/｜\s]*[）)]/g, "")
      .replace(/\s*[、,，;；/｜]{2,}\s*/g, "、")
      .replace(/^[\s、,，;；:：/｜\-]+|[\s、,，;；:：/｜\-]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    return out;
  }

  function formatSingleCaseSummary(cardData) {
    const d = cardData || {};
    const year = cleanText(d.year) || "-";
    const branch = cleanText(d.branch) || "-";
    const name = cleanText(d.name) || "未命名案件";
    const lines = [`【${year}｜${branch}】${name}`];

    if (hasMeaningfulText(d.location)) {
      lines.push(`地點：${cleanText(d.location)}`);
    }

    const bLabel = cleanText(d.budgetLabel) || "經費";
    const bText = cleanText(d.budgetText) || "0";
    const sLabel = cleanText(d.spendLabel);
    const sText = cleanText(d.spendText);
    if (sLabel && hasMeaningfulText(sText)) {
      lines.push(`經費：${bLabel} ${bText} 千元（${sLabel} ${sText} 千元）`);
    } else {
      lines.push(`經費：${bLabel} ${bText} 千元`);
    }

    if (hasMeaningfulText(d.status)) {
      lines.push(`狀態：${cleanText(d.status)}`);
    }

    const concernRaw = cleanText(d.localConcern);
    const concernClean = hasMeaningfulText(concernRaw) ? (stripStructureLength(concernRaw) || concernRaw) : "";
    if (concernClean) {
      lines.push(`地方關切：${concernClean}`);
    }

    const noteRaw = cleanText(d.note);
    if (hasMeaningfulText(noteRaw) && noteRaw !== concernRaw) {
      let noteClean = stripStructureLength(noteRaw) || noteRaw;
      if (noteClean && noteClean !== concernClean) {
        if (noteClean.length > 80) noteClean = `${noteClean.slice(0, 79)}…`;
        lines.push(`備註：${noteClean}`);
      }
    }

    return lines.join("\n");
  }

  function formatBatchSummary(tabTitle, cards) {
    const list = Array.isArray(cards) ? cards : [];
    const title = cleanText(tabTitle) || "治水雲庫";
    if (!list.length) {
      return `【治水雲庫｜${title}】\n目前篩選清單無案件資料。`;
    }

    let totalThousand = 0;
    let concernCount = 0;
    const statusMap = new Map();

    for (let i = 0; i < list.length; i++) {
      const c = list[i] || {};
      totalThousand += parseAmountThousand(c.budgetText);
      if (hasMeaningfulText(c.localConcern)) concernCount += 1;
      const st = hasMeaningfulText(c.status) ? cleanText(c.status) : "未標註";
      statusMap.set(st, (statusMap.get(st) || 0) + 1);
    }

    const totalYi = (totalThousand / 100000).toFixed(2);
    const statusSummary = Array.from(statusMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([k, v]) => `${k} ${v} 件`)
      .join("、");

    const lines = [
      `【治水雲庫｜${title}彙整】`,
      `總件數：${list.length.toLocaleString("zh-TW")} 件（地方關切 ${concernCount} 件）`,
      `總經費：${formatThousand(totalThousand)} 千元（約 ${totalYi} 億元）`,
      `狀態統計：${statusSummary}`,
      "",
      "重點案件（地方關切優先、經費由大至小）："
    ];

    const ranked = list.slice().sort((a, b) => {
      const ca = hasMeaningfulText(a && a.localConcern) ? 1 : 0;
      const cb = hasMeaningfulText(b && b.localConcern) ? 1 : 0;
      if (cb !== ca) return cb - ca;
      return parseAmountThousand(b && b.budgetText) - parseAmountThousand(a && a.budgetText);
    });

    const topN = ranked.slice(0, 10);
    for (let i = 0; i < topN.length; i++) {
      const c = topN[i] || {};
      const br = cleanText(c.branch) || "-";
      const nm = cleanText(c.name) || "未命名案件";
      const amt = cleanText(c.budgetText) || "0";
      const flag = hasMeaningfulText(c.localConcern) ? "［關切］" : "";
      lines.push(`${i + 1}. ${flag}[${br}] ${nm}｜${amt} 千元`);
    }

    if (list.length > 10) {
      lines.push(`（...其餘 ${list.length - 10} 筆請見治水雲庫系統）`);
    }

    return lines.join("\n");
  }

  function showToast(msg) {
    let el = document.querySelector(".mob-toast");
    if (!el) {
      el = document.createElement("div");
      el.className = "mob-toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.textContent = msg || "已複製至剪貼簿";
    el.style.display = "block";
    el.style.opacity = "1";
    el.style.transition = "opacity 0.25s ease";

    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.style.opacity = "0";
      setTimeout(() => {
        if (el.style.opacity === "0") el.style.display = "none";
      }, 260);
    }, 2200);
  }

  function fallbackCopy(str) {
    const ta = document.createElement("textarea");
    ta.value = str;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-9999px";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try {
      ta.setSelectionRange(0, str.length);
    } catch (_) {}
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (_) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  async function copyText(text, toastMsg) {
    const str = String(text == null ? "" : text);
    if (!str) return false;
    let copied = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(str);
        copied = true;
      } catch (_) {
        copied = fallbackCopy(str);
      }
    } else {
      copied = fallbackCopy(str);
    }
    showToast(copied ? (toastMsg || "已複製，可直接貼至 LINE") : "複製失敗，請手動選取文字");
    return copied;
  }

  window.WraMobileLineCopy = {
    stripStructureLength,
    formatSingleCaseSummary,
    formatBatchSummary,
    copyText
  };
})();
