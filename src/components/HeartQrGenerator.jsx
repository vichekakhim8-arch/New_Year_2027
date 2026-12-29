import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import {
  ACCENTS,
  DEFAULT_SETTINGS,
  getCleanViewerUrl,
  isPublicViewerUrl,
  normalizeViewerUrl,
} from "../lib/settings.js";

const createQrMatrix = QRCode.create || QRCode.default?.create;
const LOCAL_PREVIEW_QR_URL = "https://example.com/?view=1";

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawHeartIcon(ctx, cx, cy, size, fillStyle) {
  const s = size;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.78);
  ctx.bezierCurveTo(-s * 0.18, s * 0.58, -s * 0.96, s * 0.08, -s * 0.92, -s * 0.36);
  ctx.bezierCurveTo(-s * 0.88, -s * 0.78, -s * 0.34, -s * 0.88, 0, -s * 0.44);
  ctx.bezierCurveTo(s * 0.34, -s * 0.88, s * 0.88, -s * 0.78, s * 0.92, -s * 0.36);
  ctx.bezierCurveTo(s * 0.96, s * 0.08, s * 0.18, s * 0.58, 0, s * 0.78);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFourPointSparkle(ctx, cx, cy, r, fillStyle) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.moveTo(0, -r * 2.1);
  ctx.quadraticCurveTo(0, 0, r * 2.1, 0);
  ctx.quadraticCurveTo(0, 0, 0, r * 2.1);
  ctx.quadraticCurveTo(0, 0, -r * 2.1, 0);
  ctx.quadraticCurveTo(0, 0, 0, -r * 2.1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Traces the symmetric romantic heart silhouette on a virtual 1000 × 1240 design grid.
 * Engineered with wide upper lobes and generous side clearance so the 424 × 424
 * QR + 4.5-module quiet zone sits 100% inside the heart with >= 48u margin everywhere.
 */
function traceHeartSilhouette(ctx) {
  ctx.beginPath();
  ctx.moveTo(500, 244);
  // Right upper lobe & outer curve
  ctx.bezierCurveTo(556, 144, 748, 128, 858, 246);
  ctx.bezierCurveTo(958, 354, 912, 566, 762, 750);
  ctx.bezierCurveTo(666, 866, 566, 944, 500, 1006);
  // Left lower taper & upper lobe mirror
  ctx.bezierCurveTo(434, 944, 334, 866, 238, 750);
  ctx.bezierCurveTo(88, 566, 42, 354, 142, 246);
  ctx.bezierCurveTo(252, 128, 444, 144, 500, 244);
  ctx.closePath();
}

function wrapTextLines(ctx, text, maxWidth, maxLines = 2) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        for (let j = i + 1; j < words.length; j++) {
          const nextTry = `${current} ${words[j]}`;
          if (ctx.measureText(nextTry + "…").width <= maxWidth) {
            current = nextTry;
          } else {
            current = `${current}…`;
            break;
          }
        }
        break;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function formatDisplayHost(rawUrl) {
  const trimmedUrl = String(rawUrl || "").trim();
  if (trimmedUrl === LOCAL_PREVIEW_QR_URL) {
    return "Hosted Production URL required";
  }
  if (!isPublicViewerUrl(trimmedUrl)) {
    return "Hosted Production URL required";
  }
  if (/^(blob:|data:)/i.test(trimmedUrl)) {
    return "Viewer Surprise Link · ?view=1";
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "file:") return "Viewer Surprise Link · ?view=1";
    const cleanPath = parsed.pathname === "/" ? "" : parsed.pathname.replace(/\/$/, "");
    const label = `${parsed.host}${cleanPath}`;
    return label.length > 42 ? `${label.slice(0, 39)}…` : label;
  } catch {
    const trimmed = String(rawUrl || "").trim();
    return trimmed.length > 42 ? `${trimmed.slice(0, 39)}…` : trimmed;
  }
}

/**
 * Renders the scannable Error Correction Level H Heart QR Greeting Card onto a canvas.
 * Virtual coordinate space: 1000 × 1240 (4 : 4.96 portrait card).
 */
export function renderHeartQrCard(
  canvas,
  {
    url,
    caption = "Scan for our 2027 surprise ♥",
    yearText = "2027",
    titleText = "Happy New Year 2027",
    accentRgb = "244, 114, 182",
    cardColors,
    pixelWidth = 720,
  }
) {
  if (!canvas || !createQrMatrix) return false;

  const safeUrl = normalizeViewerUrl(url);
  if (!isPublicViewerUrl(safeUrl)) return false;
  let qr;
  try {
    qr = createQrMatrix(safeUrl, { errorCorrectionLevel: "H" });
  } catch {
    return false;
  }

  const VW = 1000;
  const VH = 1240;
  const scale = pixelWidth / VW;
  const W = Math.round(VW * scale);
  const H = Math.round(VH * scale);

  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;

  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.scale(scale, scale);

  const colors = cardColors || {
    cardBackground: "#1c0a24",
    heartAccent: "#f3a6c8",
    qrDots: "#fff0f6",
    quietZone: "#fff5f7",
  };

  // 1. Rich plum greeting card surface
  const bgGrad = ctx.createRadialGradient(500, 520, 60, 500, 620, 880);
  bgGrad.addColorStop(0, colors.cardBackground);
  bgGrad.addColorStop(0.72, colors.cardBackground);
  bgGrad.addColorStop(1, "#100510");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, VW, VH);

  // Soft romantic ambient blush glow behind the heart silhouette
  const blushGrad = ctx.createRadialGradient(500, 540, 80, 500, 540, 490);
  blushGrad.addColorStop(0, `rgba(${accentRgb}, 0.15)`);
  blushGrad.addColorStop(0.65, `rgba(${accentRgb}, 0.05)`);
  blushGrad.addColorStop(1, `rgba(${accentRgb}, 0)`);
  ctx.fillStyle = blushGrad;
  ctx.fillRect(0, 0, VW, VH);

  // 2. Delicate Double Stationery Frame & Corner Sparkles
  drawRoundedRect(ctx, 32, 32, VW - 64, VH - 64, 28);
  ctx.strokeStyle = colors.heartAccent;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.globalAlpha = 1;

  drawRoundedRect(ctx, 46, 46, VW - 92, VH - 92, 20);
  ctx.strokeStyle = colors.heartAccent;
  ctx.globalAlpha = 0.58;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.globalAlpha = 1;

  const cornerPts = [
    [72, 72],
    [VW - 72, 72],
    [72, VH - 72],
    [VW - 72, VH - 72],
  ];
  cornerPts.forEach(([sx, sy]) => {
    drawFourPointSparkle(ctx, sx, sy, 5.5, "rgba(142, 46, 98, 0.35)");
  });

  // 3. Top Stationery Eyebrow & Script Title
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f5d8e6";
  ctx.font = '600 18px "Montserrat", system-ui, sans-serif';
  ctx.fillText("A   R O M A N T I C   S U R P R I S E", 500, 88);

  const cleanHeader = String(titleText || "Happy New Year 2027").slice(0, 36);
  ctx.fillStyle = "#fff9fb";
  ctx.font = '400 48px "Great Vibes", "Playfair Display", Georgia, serif';
  ctx.fillText(cleanHeader, 500, 134);

  // 4. Clean Heart Silhouette Frame (Soft Drop Shadow + Pure Ivory Fill + Subtle Heart Border)
  ctx.save();
  ctx.shadowColor = "rgba(58, 12, 45, 0.12)";
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 12;
  traceHeartSilhouette(ctx);
  ctx.fillStyle = colors.cardBackground;
  ctx.fill();
  ctx.restore();

  // Outer subtle heart border
  traceHeartSilhouette(ctx);
  ctx.strokeStyle = colors.heartAccent;
  ctx.globalAlpha = 0.92;
  ctx.lineWidth = 4.2;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Inner delicate hairline heart border
  ctx.save();
  ctx.translate(500, 560);
  ctx.scale(0.972, 0.972);
  ctx.translate(-500, -560);
  traceHeartSilhouette(ctx);
  ctx.strokeStyle = colors.heartAccent;
  ctx.globalAlpha = 0.52;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.restore();

  // Tiny decorative sparkles tucked safely in the upper heart lobes (well outside quiet zone)
  drawFourPointSparkle(ctx, 248, 232, 4.8, colors.heartAccent);
  drawFourPointSparkle(ctx, 752, 232, 4.8, colors.heartAccent);
  drawHeartIcon(ctx, 212, 262, 6.5, colors.heartAccent);
  drawHeartIcon(ctx, 788, 262, 6.5, colors.heartAccent);

  // 5. High-Contrast Level-H QR Matrix + Protected Quiet Zone
  const N = qr.modules.size;
  const quietModules = 4.5;
  const totalModules = N + quietModules * 2;
  const qrBoxSize = 424;
  const qrBoxX = 500 - qrBoxSize / 2; // 288
  const qrBoxY = 514 - qrBoxSize / 2; // 302

  // Guaranteed high-contrast solid ivory quiet-zone pad
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 18);
  ctx.fillStyle = colors.quietZone;
  ctx.fill();

  const cell = qrBoxSize / totalModules;
  const originX = qrBoxX + quietModules * cell;
  const originY = qrBoxY + quietModules * cell;

  const darkInk = colors.qrDots;
  const coreInk = colors.qrDots;

  // Center heart emblem safeguard: < 2.3% area (Level H tolerates up to 30%)
  const centerIdx = (N - 1) / 2;
  const badgeRadiusMod = Math.max(2.0, Math.min(2.9, N * 0.082));

  const isFinderZone = (r, c) =>
    (r < 8 && c < 8) || (r < 8 && c >= N - 8) || (r >= N - 8 && c < 8);

  const isCenterBadgeZone = (r, c) =>
    Math.hypot(r - centerIdx, c - centerIdx) < badgeRadiusMod;

  // 5a. Draw crisp, undistorted 3 Corner Finder Patterns (7×7 outer, 5×5 light, 3×3 core)
  const drawFinderPattern = (startRow, startCol) => {
    const fx = originX + startCol * cell;
    const fy = originY + startRow * cell;

    // Outer 7×7 dark frame (subtle corner rounding preserves 1:1:3:1:1 scanline ratio)
    drawRoundedRect(ctx, fx, fy, 7 * cell, 7 * cell, cell * 1.15);
    ctx.fillStyle = darkInk;
    ctx.fill();

    // Middle 5×5 clean ivory separator ring
    drawRoundedRect(ctx, fx + cell, fy + cell, 5 * cell, 5 * cell, cell * 0.68);
    ctx.fillStyle = colors.quietZone;
    ctx.fill();

    // Inner 3×3 solid dark rose-plum core
    drawRoundedRect(ctx, fx + 2 * cell, fy + 2 * cell, 3 * cell, 3 * cell, cell * 0.52);
    ctx.fillStyle = coreInk;
    ctx.fill();
  };

  drawFinderPattern(0, 0);
  drawFinderPattern(0, N - 7);
  drawFinderPattern(N - 7, 0);

  // 5b. Draw high-density rounded-square QR data & timing modules
  const dotScale = 0.88;
  const dotPad = ((1 - dotScale) * cell) / 2;
  const dotSize = cell * dotScale;
  const dotRadius = cell * 0.28;

  ctx.fillStyle = darkInk;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (isFinderZone(r, c) || isCenterBadgeZone(r, c)) continue;
      if (!qr.modules.get(r, c)) continue;
      const mx = originX + c * cell + dotPad;
      const my = originY + r * cell + dotPad;
      drawRoundedRect(ctx, mx, my, dotSize, dotSize, dotRadius);
      ctx.fill();
    }
  }

  // 5c. Crisp Center Heart Emblem inside small circular ivory halo
  const centerPxX = originX + (N / 2) * cell;
  const centerPxY = originY + (N / 2) * cell;
  const badgePxR = (badgeRadiusMod + 0.35) * cell;

  ctx.beginPath();
  ctx.arc(centerPxX, centerPxY, badgePxR, 0, Math.PI * 2);
  ctx.fillStyle = colors.quietZone;
  ctx.fill();
  ctx.strokeStyle = colors.heartAccent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = Math.max(1.2, cell * 0.14);
  ctx.stroke();
  ctx.globalAlpha = 1;

  drawHeartIcon(ctx, centerPxX, centerPxY + badgePxR * 0.04, badgePxR * 0.62, colors.heartAccent);

  // 6. Lower Heart Crest ("2027 ♥" tucked neatly inside the bottom taper of the heart)
  ctx.strokeStyle = colors.heartAccent;
  ctx.globalAlpha = 0.62;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(415, 792);
  ctx.lineTo(585, 792);
  ctx.stroke();
  ctx.globalAlpha = 1;

  const cleanYear = String(yearText || "2027").slice(0, 8);
  ctx.fillStyle = "#f8d6bd";
  ctx.font = 'italic 700 30px "Playfair Display", Georgia, serif';
  ctx.fillText(`${cleanYear} ♥`, 500, 838);

  // 7. Editable Romantic Short Caption Below the Heart
  const displayCaption = String(caption || "").trim() || DEFAULT_SETTINGS.qrCaption;
  ctx.fillStyle = "#fff0f6";
  ctx.font = 'italic 700 38px "Playfair Display", Georgia, serif';
  const captionLines = wrapTextLines(ctx, displayCaption, 820, 2);
  if (captionLines.length === 1) {
    ctx.fillText(captionLines[0], 500, 1082);
  } else if (captionLines.length >= 2) {
    ctx.fillText(captionLines[0], 500, 1062);
    ctx.fillText(captionLines[1], 500, 1110);
  }

  // 8. Subtle Clean URL / Host Footer
  ctx.fillStyle = "#e8c4b8";
  ctx.font = '500 18px "Montserrat", system-ui, sans-serif';
  ctx.fillText(formatDisplayHost(safeUrl), 500, 1168);

  ctx.restore();
  return true;
}

const fieldClass =
  "mt-1.5 w-full rounded-xl border border-pink-300/25 bg-[rgba(19,7,19,0.75)] px-3.5 py-2.5 text-base text-white placeholder:text-pink-100/30 focus:border-[var(--accent)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]";
const labelClass = "block text-[11px] font-semibold uppercase tracking-[0.16em] text-pink-100/75";
const btnSecondary =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-pink-300/35 bg-white/5 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-pink-50 transition hover:bg-white/10";
const btnAccent =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#24091f] shadow-[0_0_14px_var(--accent-glow)] transition hover:brightness-110";

const QR_COLOR_PRESETS = {
  darkPlum: {
    label: "Dark Plum",
    cardBackground: "#1c0a24",
    heartAccent: "#f3a6c8",
    qrDots: "#fff0f6",
    quietZone: "#fff5f7",
  },
  blushCream: {
    label: "Blush Cream",
    cardBackground: "#f7eee8",
    heartAccent: "#b85c7a",
    qrDots: "#351020",
    quietZone: "#fffaf7",
  },
  classic: {
    label: "Classic High-Contrast",
    cardBackground: "#ffffff",
    heartAccent: "#111111",
    qrDots: "#000000",
    quietZone: "#ffffff",
  },
};

function getRelativeLuminance(hex) {
  const normalized = /^#[0-9a-f]{6}$/i.test(String(hex)) ? String(hex).slice(1) : "000000";
  const channels = [0, 2, 4].map((offset) => {
    const value = parseInt(normalized.slice(offset, offset + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function getContrastRatio(firstHex, secondHex) {
  const first = getRelativeLuminance(firstHex);
  const second = getRelativeLuminance(secondHex);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

export default function HeartQrGenerator({ settings, update, onCopyText }) {
  const defaultViewerUrl = useMemo(() => {
    const current = normalizeViewerUrl(getCleanViewerUrl());
    return isPublicViewerUrl(current) ? current : "";
  }, []);
  const [targetUrl, setTargetUrl] = useState(
    () =>
      isPublicViewerUrl(settings.qrTargetUrl)
        ? normalizeViewerUrl(settings.qrTargetUrl)
        : defaultViewerUrl
  );
  const [previewOpen, setPreviewOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [fontTick, setFontTick] = useState(0);

  const inlineCanvasRef = useRef(null);
  const modalCanvasRef = useRef(null);

  const activeAccent = ACCENTS[settings.accent] || ACCENTS.pink;
  const captionValue = settings.qrCaption ?? DEFAULT_SETTINGS.qrCaption;
  const effectiveUrl = isPublicViewerUrl(targetUrl)
    ? normalizeViewerUrl(targetUrl)
    : "";
  const isLocalPreview = !effectiveUrl;
  const cardColors = useMemo(
    () => ({
      ...DEFAULT_SETTINGS.qrCardColors,
      ...(settings.qrCardColors || {}),
    }),
    [settings.qrCardColors]
  );
  const contrastRatio = getContrastRatio(cardColors.qrDots, cardColors.quietZone);

  // Re-render canvas once web fonts (Playfair Display / Great Vibes / Montserrat) settle
  useEffect(() => {
    let mounted = true;
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (mounted) setFontTick((t) => t + 1);
      });
    }
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const persistedUrl = String(settings.qrTargetUrl || "").trim();
    if (isPublicViewerUrl(persistedUrl)) {
      setTargetUrl(normalizeViewerUrl(persistedUrl));
    }
  }, [settings.qrTargetUrl]);

  const renderOptions = useMemo(
    () => ({
      url: effectiveUrl || LOCAL_PREVIEW_QR_URL,
      caption: captionValue,
      yearText: settings.midnightYear || "2027",
      titleText: settings.title || "Happy New Year 2027",
      accentRgb: activeAccent.rgb,
      cardColors,
    }),
    [effectiveUrl, captionValue, settings.midnightYear, settings.title, activeAccent.rgb, cardColors]
  );

  // Keep inline preview canvas crisp and live-synced
  useEffect(() => {
    if (inlineCanvasRef.current) {
      renderHeartQrCard(inlineCanvasRef.current, {
        ...renderOptions,
        pixelWidth: 560,
      });
    }
  }, [renderOptions, fontTick]);

  // Keep full-size modal preview canvas crisp when open
  useEffect(() => {
    if (!previewOpen) return;
    if (modalCanvasRef.current) {
      renderHeartQrCard(modalCanvasRef.current, {
        ...renderOptions,
        pixelWidth: 880,
      });
    }
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        setPreviewOpen(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [previewOpen, renderOptions, fontTick]);

  // Helper to ensure pasted hosted URLs carry ?view=1 when desired
  const ensureViewerQueryParam = (rawUrl) => {
    const normalized = normalizeViewerUrl(rawUrl);
    return isPublicViewerUrl(normalized) ? normalized : "";
  };

  const handleCopyViewerUrl = useCallback(async () => {
    if (!effectiveUrl) {
      setStatusMsg("Deploy to a public URL (e.g., Vercel/GitHub Pages) first so your partner's phone can connect.");
      return;
    }
    const urlToCopy = ensureViewerQueryParam(effectiveUrl);
    if (urlToCopy !== targetUrl) {
      setTargetUrl(urlToCopy);
      update({ qrTargetUrl: urlToCopy });
    }
    const ok = await onCopyText(urlToCopy);
    setStatusMsg(
      ok
        ? "✓ Viewer Link (?view=1) copied! Ready to share or test."
        : `Viewer Link: ${urlToCopy}`
    );
  }, [effectiveUrl, targetUrl, onCopyText, defaultViewerUrl]);

  const handleDownloadHighResPng = useCallback(() => {
    if (!effectiveUrl) {
      setStatusMsg("Deploy to a public URL (e.g., Vercel/GitHub Pages) first so your partner's phone can connect.");
      return;
    }
    try {
      const exportCanvas = document.createElement("canvas");
      const ok = renderHeartQrCard(exportCanvas, {
        ...renderOptions,
        pixelWidth: 1600, // High-Res 1600 × 1984 print & share greeting card
      });
      if (!ok) {
        setStatusMsg("Please enter a shorter or valid URL to generate the QR code.");
        return;
      }

      const triggerDataUrlDownload = (href) => {
        const a = document.createElement("a");
        a.href = href;
        a.download = "happy-new-year-2027-heart-qr.png";
        document.body.appendChild(a);
        a.click();
        a.remove();
      };

      if (exportCanvas.toBlob) {
        exportCanvas.toBlob((blob) => {
          if (!blob) {
            triggerDataUrlDownload(exportCanvas.toDataURL("image/png"));
            return;
          }
          const blobUrl = URL.createObjectURL(blob);
          triggerDataUrlDownload(blobUrl);
          setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
        }, "image/png");
      } else {
        triggerDataUrlDownload(exportCanvas.toDataURL("image/png"));
      }
      setStatusMsg("✓ High-Res Heart QR Card PNG (1600×1984) downloaded!");
    } catch {
      setStatusMsg("Could not generate PNG. Check the target URL length.");
    }
  }, [renderOptions, effectiveUrl]);

  return (
    <div className="space-y-4 border-t border-pink-300/15 pt-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className={labelClass}>Heart QR Code Card Generator</span>
          <p className="mt-1 text-[11px] leading-relaxed text-pink-100/65">
            Generates a high-contrast <strong className="font-semibold text-pink-100">Level H</strong> scannable Heart QR greeting card for your hosted <code className="whitespace-nowrap text-pink-200">?view=1</code> link.
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-pink-300/30 bg-white/[0.06] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-pink-100/90">
          ECC · H
        </span>
      </div>

      {/* Editable Target URL */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="heart-qr-url" className={labelClass}>
            Hosted Production URL
          </label>
          <div className="flex items-center gap-2.5">
            {targetUrl !== defaultViewerUrl && (
              <button
                type="button"
                onClick={() => {
                  setTargetUrl(defaultViewerUrl);
                  update({ qrTargetUrl: "" });
                }}
                className="text-[10px] font-semibold uppercase tracking-wider text-pink-200/80 hover:text-white hover:underline"
              >
                Reset Default
              </button>
            )}
          </div>
        </div>
        <input
          id="heart-qr-url"
          type="url"
          inputMode="url"
          spellCheck={false}
          value={targetUrl}
          onChange={(e) => {
            const raw = e.target.value;
            const normalized = normalizeViewerUrl(raw);
            setTargetUrl(normalized || raw);
            update({ qrTargetUrl: isPublicViewerUrl(normalized) ? normalized : "" });
          }}
          placeholder="https://your-app.vercel.app/"
          className={fieldClass}
        />
        <p className="mt-1.5 text-[10px] leading-relaxed text-pink-100/55">
          Enter a public <strong className="text-pink-100/75">HTTPS</strong> app URL. It is automatically normalized to include <code> ?view=1</code>.
        </p>
      </div>

      {/* Editable Card Caption */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="heart-qr-caption" className={labelClass}>
            Card Caption
          </label>
          {captionValue !== DEFAULT_SETTINGS.qrCaption && (
            <button
              type="button"
              onClick={() => update({ qrCaption: DEFAULT_SETTINGS.qrCaption })}
              className="text-[10px] font-semibold uppercase tracking-wider text-pink-200/80 hover:text-white hover:underline"
            >
              Reset Caption
            </button>
          )}
        </div>
        <input
          id="heart-qr-caption"
          type="text"
          maxLength={65}
          value={captionValue}
          onChange={(e) => update({ qrCaption: e.target.value })}
          placeholder="Scan for our 2027 surprise ♥"
          className={fieldClass}
        />
      </div>

      {/* Theme-matched Heart QR card colors */}
      <div className="space-y-3 rounded-xl border border-pink-300/15 bg-black/10 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className={labelClass}>Heart QR Card Colors</span>
          <span className="text-[10px] tabular-nums text-pink-100/55">
            Contrast {contrastRatio.toFixed(1)}:1
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {Object.entries(QR_COLOR_PRESETS).map(([key, preset]) => (
            <button
              key={key}
              type="button"
              onClick={() =>
                update({
                  qrCardColors: {
                    cardBackground: preset.cardBackground,
                    heartAccent: preset.heartAccent,
                    qrDots: preset.qrDots,
                    quietZone: preset.quietZone,
                  },
                })
              }
              className="min-h-[38px] whitespace-nowrap rounded-full border border-pink-300/25 bg-white/[0.06] px-2 py-1.5 text-[10px] font-semibold text-pink-50/90 transition hover:border-pink-200/50 hover:bg-white/10"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          {[
            ["cardBackground", "Card background"],
            ["heartAccent", "Heart outline & accents"],
            ["qrDots", "QR matrix dots"],
            ["quietZone", "Quiet-zone backing"],
          ].map(([key, label]) => (
            <label key={key} className="flex min-w-0 items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.04] px-2 py-1.5">
              <input
                type="color"
                value={cardColors[key]}
                onChange={(e) =>
                  update({
                    qrCardColors: {
                      ...cardColors,
                      [key]: e.target.value,
                    },
                  })
                }
                className="h-7 w-7 shrink-0 cursor-pointer rounded-md border-0 bg-transparent p-0"
                aria-label={label}
              />
              <span className="min-w-0 truncate text-[10px] text-pink-100/75">{label}</span>
            </label>
          ))}
        </div>

        {contrastRatio < 7 && (
          <p className="text-[11px] text-amber-200/90">
            Low contrast — verify scan with phone camera
          </p>
        )}
      </div>

      {/* Live Inline Card Thumbnail (click to open full-size modal) */}
      <div className="flex flex-col items-center rounded-2xl border border-white/10 bg-[rgba(12,4,14,0.55)] p-3.5">
        {isLocalPreview && (
          <span className="mb-2 rounded-full border border-amber-200/30 bg-amber-200/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.16em] text-amber-100">
            Local Preview
          </span>
        )}
        <button
          type="button"
          onClick={() => setPreviewOpen(true)}
          aria-label="Preview full-size Heart QR Greeting Card"
          className="group relative overflow-hidden rounded-xl shadow-[0_14px_34px_rgba(0,0,0,0.55)] transition-transform duration-300 hover:scale-[1.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <canvas
            ref={inlineCanvasRef}
            className="block h-auto w-[210px] rounded-xl sm:w-[236px]"
          />
          <span className="pointer-events-none absolute inset-x-0 bottom-2 mx-auto w-fit rounded-full bg-[#1b0719]/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-pink-100 opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
            Click to enlarge
          </span>
        </button>
      </div>

      {/* Primary Required Actions: Preview Heart QR, Copy Viewer Link (?view=1), Download PNG (High-Res) */}
      {isLocalPreview && (
        <p className="text-center text-[11px] leading-relaxed text-amber-100/90">
          Deploy to a public URL (e.g., Vercel/GitHub Pages) first so your partner's phone can connect.
        </p>
      )}
      <div
        className="grid gap-1.5 sm:gap-2"
        style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}
      >
        <button
          type="button"
          onClick={() => setPreviewOpen(true)}
          className={btnSecondary + " h-[48px] min-w-0 px-1 text-center text-[9px] leading-[1.15] sm:px-2 sm:text-[10px]"}
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
            aria-hidden="true"
          >
            <path d="M8 13.6C4.2 10.9 2 8.7 2 6.2 2 4.3 3.5 3 5.2 3c1.1 0 2.1.6 2.8 1.5C8.7 3.6 9.7 3 10.8 3 12.5 3 14 4.3 14 6.2c0 2.5-2.2 4.7-6 7.4z" />
          </svg>
          <span className="min-w-0 break-words">PREVIEW<br className="sm:hidden" /> HEART QR</span>
        </button>

        <button
          type="button"
          onClick={handleCopyViewerUrl}
          disabled={isLocalPreview}
          className={btnSecondary + " h-[48px] min-w-0 px-1 text-center text-[9px] leading-[1.15] disabled:cursor-not-allowed disabled:opacity-40 sm:px-2 sm:text-[10px]"}
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
            aria-hidden="true"
          >
            <path
              d="M6.8 9.2l2.4-2.4M5.4 10.6l-1.1 1.1a2.2 2.2 0 01-3.1-3.1l1.8-1.8a2.2 2.2 0 013.1 0M10.6 5.4l1.1-1.1a2.2 2.2 0 013.1 3.1l-1.8 1.8a2.2 2.2 0 01-3.1 0"
              strokeLinecap="round"
            />
          </svg>
          <span className="min-w-0 break-words">COPY<br className="sm:hidden" /> VIEWER LINK</span>
        </button>

        <button
          type="button"
          onClick={handleDownloadHighResPng}
          disabled={isLocalPreview}
          className={btnAccent + " h-[48px] min-w-0 px-1 text-center text-[9px] leading-[1.15] disabled:cursor-not-allowed disabled:opacity-40 sm:px-2 sm:text-[10px]"}
        >
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            className="h-3.5 w-3.5 shrink-0"
            aria-hidden="true"
          >
            <path d="M8 2.5v7.8M5 7.6L8 10.7l3-3.1M3 13.2h10" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="min-w-0 break-words">DOWNLOAD PNG</span>
        </button>
      </div>

      {statusMsg && <p className="text-xs text-pink-200/95">{statusMsg}</p>}

      {/* Full-Size Scannable Heart QR Preview Modal */}
      {previewOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Heart QR Greeting Card Preview"
            onClick={() => setPreviewOpen(false)}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-[rgba(10,3,12,0.86)] p-4 backdrop-blur-md"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="section-enter flex max-h-[92dvh] w-full max-w-[440px] flex-col items-center rounded-2xl border border-white/15 bg-[linear-gradient(180deg,#1f0b1e,#130514)] p-4 shadow-[0_28px_80px_rgba(0,0,0,0.7)] sm:p-5"
            >
              <div className="mb-3 flex w-full items-center justify-between">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.28em] text-pink-200/70">
                    Scannable Card · Level H
                  </p>
                  <h3 className="font-serif-x text-lg font-bold text-white">Heart QR Preview</h3>
                  {isLocalPreview && (
                    <span className="mt-1 inline-block rounded-full border border-amber-200/30 bg-amber-200/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.16em] text-amber-100">
                      Local Preview
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  aria-label="Close QR preview"
                  className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-white/90 transition hover:bg-white/10"
                >
                  ✕ Close
                </button>
              </div>

              <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden">
                <canvas
                  ref={modalCanvasRef}
                  className="max-h-[64dvh] w-auto max-w-full rounded-xl shadow-[0_18px_45px_rgba(0,0,0,0.6)]"
                />
              </div>

              <p className="mt-2.5 text-center text-[11px] text-pink-100/65">
                Point any iPhone or Android camera at the card to test scanning.
              </p>

              <div className="mt-3 flex w-full flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopyViewerUrl}
                  disabled={isLocalPreview}
                  className={btnSecondary + " flex-1 disabled:cursor-not-allowed disabled:opacity-40"}
                >
                  Copy Viewer Link (?VIEW=1)
                </button>
                <button
                  type="button"
                  onClick={handleDownloadHighResPng}
                  disabled={isLocalPreview}
                  className={btnAccent + " flex-1 disabled:cursor-not-allowed disabled:opacity-40"}
                >
                  Download PNG (High-Res)
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
