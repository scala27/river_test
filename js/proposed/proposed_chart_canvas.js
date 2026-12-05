/**
 * 治水雲庫 V2.16.6 — 第 0 站「會前提報」上下同步雙圖與水平長條 Canvas 繪製引擎
 * 統一命名空間：window.WraProposedChartCanvas
 */
(function () {
  "use strict";

  const FONT = '"Inter", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  const C_NAVY = "#0F3D5E", C_ORANGE = "#EA580C", C_AREA = "rgba(234, 88, 12, 0.14)";
  const C_TEXT = "#0F172A", C_MUTED = "#64748B", C_GRID = "#E2E8F0", C_AXIS = "#CBD5E1";
  const PALETTE = ["#0F3D5E", "#EA580C", "#0D9488", "#2563EB", "#D97706", "#64748B", "#0284C7", "#475569"];

  const fmtNum = (n) => (Number.isFinite(Number(n)) ? Math.round(Number(n)).toLocaleString("zh-TW") : "0");
  const fmtYi = (yi) => (Number.isFinite(yi) ? yi : 0).toFixed(2);
  const fmtPct = (p) => `${(Number.isFinite(p) ? p : 0).toFixed(1)}%`;

  function measureBoxWidth(canvas, fallbackW) {
    const pw = canvas && canvas.parentElement ? canvas.parentElement.clientWidth - 20 : 0;
    return Math.max(360, pw > 120 ? pw : fallbackW);
  }

  function setupCanvas(canvas, cssW, cssH) {
    const dpr = Math.max(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.textBaseline = "middle";
    return ctx;
  }

  function niceMax(val, minTop) {
    const raw = Math.max(Number(val) || 0, minTop || 1);
    const exp = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / exp;
    const step = f <= 1 ? 1 : f <= 1.2 ? 1.2 : f <= 1.5 ? 1.5 : f <= 2 ? 2
      : f <= 2.5 ? 2.5 : f <= 3 ? 3 : f <= 4 ? 4 : f <= 5 ? 5 : f <= 6 ? 6 : f <= 8 ? 8 : 10;
    return step * exp;
  }

  function drawDualHeader(ctx, cssW, title, subtitle) {
    ctx.textAlign = "left";
    ctx.fillStyle = C_TEXT; ctx.font = `700 14px ${FONT}`;
    ctx.fillText(title || "會前提報經費與案件數雙圖分析", 16, 20);
    if (subtitle) {
      ctx.fillStyle = C_MUTED; ctx.font = `500 11px ${FONT}`;
      ctx.fillText(subtitle, 16, 38);
    }

    const legendY = 20;
    const legends = [
      { type: "line", color: C_ORANGE, label: "案件數 (筆)" },
      { type: "box", color: C_ORANGE, label: "最高經費" },
      { type: "box", color: C_NAVY, label: "一般經費 (億元)" }
    ];
    let rx = cssW - 16;
    ctx.font = `500 11px ${FONT}`;
    ctx.textAlign = "right";
    for (let i = 0; i < legends.length; i++) {
      const lg = legends[i];
      ctx.fillStyle = "#334155";
      ctx.fillText(lg.label, rx, legendY);
      const ix = rx - ctx.measureText(lg.label).width - 16;
      if (lg.type === "box") {
        ctx.fillStyle = lg.color;
        ctx.fillRect(ix, legendY - 5, 10, 10);
      } else {
        ctx.strokeStyle = lg.color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(ix - 2, legendY); ctx.lineTo(ix + 12, legendY); ctx.stroke();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath(); ctx.arc(ix + 5, legendY, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      rx = ix - 14;
    }
  }

  function formatAxisLabel(rawLabel, isCounty) {
    const s = String(rawLabel || "").trim();
    if (!isCounty) return s;
    if (!s || s.includes("未填列") || s.includes("跨縣市") || s.length > 3) return "未分配";
    return s;
  }

  function drawDualChart(canvasEl, rawItems, opts) {
    if (!canvasEl) return;
    const cfg = opts || {};
    const list = Array.isArray(rawItems) ? rawItems : [];
    const cssW = measureBoxWidth(canvasEl, 780);
    const compact = list.length > 14;
    const padLeft = 58, padRight = 24;
    const plotW = Math.max(240, cssW - padLeft - padRight);
    const slotW = list.length ? plotW / list.length : plotW;
    const isCountyMode = cfg.mode === "county"
      || String(cfg.title || "").includes("縣市")
      || list.some((d) => /[縣市]$/.test(String(d && d.label || "")));

    const topY = 74, topH = 228, midGap = 28;
    const botY = topY + topH + midGap, botH = 148;
    const padBottom = isCountyMode ? 62 : 34;
    const cssH = botY + botH + padBottom;

    const ctx = setupCanvas(canvasEl, cssW, cssH);
    drawDualHeader(ctx, cssW, cfg.title, cfg.subtitle);

    if (!list.length) {
      ctx.textAlign = "center"; ctx.fillStyle = C_MUTED; ctx.font = `500 13px ${FONT}`;
      ctx.fillText("無可繪製資料", cssW / 2, cssH / 2);
      return;
    }

    const items = list.map((d) => ({
      label: String(d.label || ""),
      yi: (Number(d.amountThousand) || 0) / 100000,
      count: Number(d.count) || 0
    }));
    const totalYi = items.reduce((s, d) => s + d.yi, 0);
    const maxYiRaw = Math.max(0, ...items.map((d) => d.yi));
    const maxYi = niceMax(maxYiRaw * 1.15, 0.5);
    const avgYi = items.length ? totalYi / items.length : 0;
    const maxCntRaw = Math.max(0, ...items.map((d) => d.count));
    const maxCnt = Math.max(4, Math.ceil(niceMax(maxCntRaw * 1.18, 4)));

    // 上半部：經費直立長條圖（億元）
    ctx.textAlign = "left"; ctx.fillStyle = "#334155"; ctx.font = `600 11px ${FONT}`;
    ctx.fillText("經費需求 (億元)", padLeft, topY - 14);

    for (let g = 0; g <= 4; g++) {
      const y = topY + (topH * g) / 4;
      ctx.strokeStyle = g === 4 ? C_AXIS : C_GRID; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padLeft, y); ctx.lineTo(padLeft + plotW, y); ctx.stroke();
      const v = maxYi * (1 - g / 4);
      ctx.fillStyle = C_MUTED; ctx.font = `500 10px ${FONT}`; ctx.textAlign = "right";
      ctx.fillText(v >= 10 ? v.toFixed(1) : v.toFixed(2), padLeft - 8, y);
    }

    const barW = Math.min(40, Math.max(10, slotW * (compact ? 0.58 : 0.52)));
    const topBaseY = topY + topH;
    const lblFont1 = compact ? `700 9px ${FONT}` : `700 10px ${FONT}`;
    const lblFont2 = compact ? `500 8.5px ${FONT}` : `500 9.5px ${FONT}`;

    items.forEach((d, idx) => {
      const cx = padLeft + slotW * idx + slotW / 2;
      const h = d.yi > 0 ? Math.max(2, (d.yi / maxYi) * topH) : 0;
      const y = topBaseY - h;
      const isMax = maxYiRaw > 0 && Math.abs(d.yi - maxYiRaw) < 1e-9;

      if (h > 0) {
        ctx.fillStyle = isMax ? C_ORANGE : C_NAVY;
        ctx.fillRect(cx - barW / 2, y, barW, h);
      }
      if (d.yi > 0) {
        const pct = totalYi > 0 ? (d.yi / totalYi) * 100 : 0;
        ctx.textAlign = "center";
        ctx.fillStyle = isMax ? C_ORANGE : C_TEXT; ctx.font = lblFont1;
        ctx.fillText(`${fmtYi(d.yi)}億`, cx, Math.max(topY + 4, y - 18));
        ctx.fillStyle = C_MUTED; ctx.font = lblFont2;
        ctx.fillText(`(${fmtPct(pct)})`, cx, Math.max(topY + 14, y - 7));
      }
    });

    // 全體平均值水平虛線與右側標籤
    if (totalYi > 0) {
      const avgY = topBaseY - (avgYi / maxYi) * topH;
      ctx.save();
      ctx.strokeStyle = C_ORANGE; ctx.lineWidth = 1.25; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(padLeft, avgY); ctx.lineTo(padLeft + plotW, avgY); ctx.stroke();
      ctx.restore();

      const avgTxt = `平均 ${fmtYi(avgYi)} 億`;
      ctx.font = `600 10px ${FONT}`;
      const tagW = ctx.measureText(avgTxt).width + 10;
      const tagX = padLeft + plotW - tagW - 2;
      const tagY = Math.max(topY + 10, avgY - 11);
      ctx.fillStyle = "#FFF7ED"; ctx.fillRect(tagX, tagY - 8, tagW, 16);
      ctx.strokeStyle = "#FDBA74"; ctx.lineWidth = 1; ctx.strokeRect(tagX, tagY - 8, tagW, 16);
      ctx.fillStyle = "#9A3412"; ctx.textAlign = "right";
      ctx.fillText(avgTxt, tagX + tagW - 5, tagY);
    }

    // 下半部：案件數面積折線圖（筆）
    ctx.textAlign = "left"; ctx.fillStyle = "#334155"; ctx.font = `600 11px ${FONT}`;
    ctx.fillText("提報案件數 (筆)", padLeft, botY - 12);

    const botBaseY = botY + botH;
    for (let g = 0; g <= 3; g++) {
      const y = botY + (botH * g) / 3;
      ctx.strokeStyle = g === 3 ? C_AXIS : C_GRID; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padLeft, y); ctx.lineTo(padLeft + plotW, y); ctx.stroke();
      ctx.fillStyle = C_MUTED; ctx.font = `500 10px ${FONT}`; ctx.textAlign = "right";
      ctx.fillText(fmtNum(Math.round(maxCnt * (1 - g / 3))), padLeft - 8, y);
    }

    const pts = items.map((d, idx) => ({
      x: padLeft + slotW * idx + slotW / 2,
      y: botBaseY - (d.count / maxCnt) * botH,
      count: d.count
    }));

    if (pts.length) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, botBaseY);
      pts.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(pts[pts.length - 1].x, botBaseY);
      ctx.closePath();
      ctx.fillStyle = C_AREA; ctx.fill();

      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = C_ORANGE; ctx.lineWidth = 2; ctx.stroke();

      pts.forEach((p) => {
        ctx.beginPath(); ctx.arc(p.x, p.y, compact ? 3 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = "#FFFFFF"; ctx.fill();
        ctx.strokeStyle = C_ORANGE; ctx.lineWidth = 2; ctx.stroke();
        if (p.count > 0 || !compact) {
          ctx.textAlign = "center";
          ctx.fillStyle = p.count > 0 ? "#9A3412" : "#94A3B8";
          ctx.font = compact ? `600 9px ${FONT}` : `600 10px ${FONT}`;
          ctx.fillText(p.count > 0 ? `${fmtNum(p.count)}筆` : "0", p.x, Math.max(botY + 6, p.y - 11));
        }
      });
    }

    // 最底部共用 X 軸標籤（縣市直式逐字堆疊／分署水平置中）
    items.forEach((d, idx) => {
      const cx = padLeft + slotW * idx + slotW / 2;
      const lbl = formatAxisLabel(d.label, isCountyMode);
      ctx.save();
      ctx.fillStyle = C_TEXT;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (isCountyMode) {
        ctx.font = compact ? `600 11px ${FONT}` : `600 11.5px ${FONT}`;
        const chars = Array.from(lbl);
        const stepY = 13.5;
        for (let ci = 0; ci < chars.length; ci++) {
          ctx.fillText(chars[ci], cx, botBaseY + 14 + ci * stepY);
        }
      } else {
        ctx.font = `600 11.5px ${FONT}`;
        ctx.fillText(lbl, cx, botBaseY + 16);
      }
      ctx.restore();
    });
  }

  function drawHorizontalBars(canvasEl, rawItems, opts) {
    if (!canvasEl) return;
    const cfg = opts || {};
    const list = (Array.isArray(rawItems) ? rawItems : []).slice(0, 16);
    const cssW = measureBoxWidth(canvasEl, 520);
    const rowH = 30, padTop = 58, padBottom = 16, padLeft = 108, padRight = 164;
    const cssH = Math.max(240, padTop + list.length * rowH + padBottom);
    const ctx = setupCanvas(canvasEl, cssW, cssH);

    ctx.textAlign = "left";
    ctx.fillStyle = C_TEXT; ctx.font = `700 14px ${FONT}`;
    ctx.fillText(cfg.title || "經費結構分析", 16, 20);
    ctx.fillStyle = C_MUTED; ctx.font = `500 11px ${FONT}`;
    ctx.fillText(cfg.subtitle || "", 16, 38);

    const maxAmt = Math.max(1, ...list.map((d) => Number(d.amount ?? d.amountThousand) || 0));
    const barAreaW = Math.max(80, cssW - padLeft - padRight);

    list.forEach((d, idx) => {
      const amt = Number(d.amount ?? d.amountThousand) || 0;
      const barY = padTop + idx * rowH + 6, barH = 18;
      const w = amt > 0 ? Math.max(3, (amt / maxAmt) * barAreaW) : 0;
      const lbl = String(d.label || "");

      ctx.fillStyle = C_TEXT; ctx.font = `600 12px ${FONT}`; ctx.textAlign = "right";
      ctx.fillText(lbl.length > 8 ? `${lbl.slice(0, 7)}…` : lbl, padLeft - 10, barY + barH / 2);
      ctx.fillStyle = "#F1F5F9"; ctx.fillRect(padLeft, barY, barAreaW, barH);
      if (w > 0) {
        ctx.fillStyle = cfg.useMultiColor ? PALETTE[idx % PALETTE.length] : C_NAVY;
        ctx.fillRect(padLeft, barY, w, barH);
      }
      ctx.fillStyle = "#334155"; ctx.font = `600 11px ${FONT}`; ctx.textAlign = "left";
      const valTxt = cfg.showYi ? `${fmtYi(amt / 100000)}億` : fmtNum(amt);
      ctx.fillText(`${valTxt} (${fmtNum(d.count)}件｜${fmtPct(d.pct)})`, padLeft + barAreaW + 8, barY + barH / 2);
    });
  }

  window.WraProposedChartCanvas = { drawDualChart, drawHorizontalBars };
})();
