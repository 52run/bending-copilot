/**
 * app.js — bending-copilot 프론트엔드
 * - Solar Pro 4 해석 (서버리스)
 * - calc.js 계산
 * - SVG/작업지시서/스케치 생성
 * - localStorage k 보정
 */

(function () {
  "use strict";

  // ===========================================================================
  // DOM 참조
  // ===========================================================================
  const $ = (id) => document.getElementById(id);
  const textInput = $("textInput");
  const interpretBtn = $("interpretBtn");
  const segmentsInput = $("segmentsInput");
  const parseSegmentsBtn = $("parseSegmentsBtn");
  const materialSelect = $("materialSelect");
  const diameterInput = $("diameterInput");
  const pinRadiusInput = $("pinRadiusInput");
  const startDirSelect = $("startDirSelect");
  const missingHint = $("missingHint");
  const segmentEditorSection = $("segmentEditorSection");
  const segmentTableBody = $("segmentTableBody");
  const addSegmentBtn = $("addSegmentBtn");
  const addBendBtn = $("addBendBtn");
  const calcBtn = $("calcBtn");
  const resultSection = $("resultSection");
  const warningContainer = $("warningContainer");
  const resultLabel = $("resultLabel");
  const resultMaterial = $("resultMaterial");
  const resultDiameter = $("resultDiameter");
  const resultPinRadius = $("resultPinRadius");
  const resultK = $("resultK");
  const resultKSource = $("resultKSource");
  const svgPreviewContainer = $("svgPreviewContainer");
  const svgScaleContainer = $("svgScaleContainer");
  const printScaleBtn = $("printScaleBtn");
  const downloadScaleBtn = $("downloadScaleBtn");
  const commandsPre = $("commandsPre");
  const copyCmdsBtn = $("copyCmdsBtn");
  const worksheetPre = $("worksheetPre");
  const copyWorksheetBtn = $("copyWorksheetBtn");
  const printWorksheetBtn = $("printWorksheetBtn");
  const sketchPre = $("sketchPre");
  const viewSketchBtn = $("viewSketchBtn");
  const downloadSketchBtn = $("downloadSketchBtn");
  const view1to1Btn = $("view1to1Btn");
  const viewWorksheetBtn = $("viewWorksheetBtn");
  const handworkPrintBtn = $("handworkPrintBtn");
  handworkPrintBtn.addEventListener("click", () => {
    const wireSvg = wireAboveContainer ? wireAboveContainer.innerHTML : "";
    const scaleSvg = svgScaleContainer ? svgScaleContainer.innerHTML : "";
    const hintEl = document.getElementById("scalePrintHint");
    const hintHtml = hintEl ? hintEl.outerHTML : "";
    if (!wireSvg && !scaleSvg && !hintHtml) return;
    const win = window.open("", "_blank");
    if (!win) {
      alert("팝업이 차단되었습니다. 브라우저 설정에서 팝업을 허용해주세요.");
      return;
    }
    win.document.write(`<!DOCTYPE html><html><head><title>수작업용 인쇄 - bending-copilot</title>
      <style>
        @page { size: auto; margin: 0; }
        body { margin: 0; padding: 10mm; font-family: sans-serif; }
        svg { width: auto; height: auto; max-width: none; display: block; margin-bottom: 4mm; }
        .print-hint { color: #c0392b; font-size: 13px; font-weight: bold; margin-top: 2mm; }
      </style></head><body>
      ${wireSvg}
      <div style="margin-top:6mm;"></div>
      ${scaleSvg}
      ${hintHtml}
      <div class="print-hint">■ 100%(실제 크기)로 인쇄하고 10 mm 막대를 자로 확인하세요</div>
      </body></html>`);
    win.document.close();
    win.focus();
    win.print();
  });
  const wireAboveContainer = $("wireAboveContainer");
  const worksheetContainer = $("worksheetContainer");
  const handworkInner = $("handworkInner");
  const kValue = $("kValue");
  const kSource = $("kSource");
  const kInfoCard = $("kInfoCard");
  const previewShapeName = $("previewShapeName");
  const previewCutSize = $("previewCutSize");
  const previewMaterial = $("previewMaterial");
  const previewPinRadius = $("previewPinRadius");
  const previewK = $("previewK");
  const correctionTableBody = $("correctionTableBody");
  const saveCorrectionBtn = $("saveCorrectionBtn");
  const clearCorrectionBtn = $("clearCorrectionBtn");
  const correctionHistory = $("correctionHistory");
  const correctionHistoryList = $("correctionHistoryList");
  const stepsPerMm = $("stepsPerMm");
  const stepsPerDeg = $("stepsPerDeg");
  const feederPin = $("feederPin");
  const benderPin = $("benderPin");

  // ===========================================================================
  // 상태
  // ===========================================================================
  let currentSegments = []; // [{kind, length|angle}, ...] — 구간 표 UI와 계산 공유
  let lastResult = null; // 마지막 계산 결과

  // ===========================================================================
  // 유틸리티
  // ===========================================================================
  function show(el) { el.hidden = false; }
  function hide(el) { el.hidden = true; }
  function text(el, val) { if (val === undefined) return el.value; el.value = val; };

  function round2(v) { return Math.round(v * 100) / 100; }

  function formatLength(mm) {
    if (mm == null || isNaN(mm)) return "-";
    return round2(mm).toFixed(1);
  }

  function formatFeed(mm) {
    if (mm == null || isNaN(mm)) return "-";
    return round2(mm).toFixed(2);
  }

  function formatAngle(deg) {
    if (deg == null) return "-";
    const s = deg >= 0 ? "+" : "";
    return s + round2(deg).toFixed(1);
  }

  // ===========================================================================
  // 파라미터 유효성
  // ===========================================================================
  function getParams() {
    return {
      material: materialSelect.value || "",
      diameter: parseFloat(diameterInput.value),
      pinRadius: parseFloat(pinRadiusInput.value),
      startDirection: parseInt(startDirSelect.value, 10) || 90,
    };
  }

  function missingParams() {
    const p = getParams();
    const missing = [];
    if (!p.material) missing.push("재질");
    if (!p.diameter || isNaN(p.diameter) || p.diameter <= 0) missing.push("직경(mm)");
    if (!p.pinRadius || isNaN(p.pinRadius) || p.pinRadius <= 0) missing.push("핀 반경(mm)");
    return missing;
  }

  function updateMissingHint() {
    const missing = missingParams();
    if (missing.length) {
      missingHint.hidden = false;
      missingHint.textContent = `빠진 값: ${missing.join(", ")} — 계산 버튼이 비활성화됩니다.`;
      calcBtn.disabled = true;
    } else {
      missingHint.hidden = true;
      calcBtn.disabled = false;
    }
  }

  // 파라미터 입력 이벤트
  [materialSelect, diameterInput, pinRadiusInput].forEach((el) => {
    el.addEventListener("input", updateMissingHint);
    el.addEventListener("change", updateMissingHint);
  });
  startDirSelect.addEventListener("change", updateMissingHint);

  // ===========================================================================
  // 구간 표 UI
  // ===========================================================================
  function renderSegmentTable(segs) {
    segmentTableBody.innerHTML = "";
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      const tr = document.createElement("tr");
      const idx = document.createElement("td");
      idx.className = "center";
      idx.textContent = i + 1;
      const type = document.createElement("td");
      type.textContent = seg.kind === "straight" ? "직선" : "굽힘";
      const len = document.createElement("td");
      len.className = "num";
      len.textContent = seg.kind === "straight" ? seg.length : "";
      const angle = document.createElement("td");
      angle.className = "num";
      angle.textContent = seg.kind === "bend" ? formatAngle(seg.angle) : "";
      const del = document.createElement("td");
      del.className = "center";
      const delBtn = document.createElement("button");
      delBtn.textContent = "✕";
      delBtn.className = "secondary-btn";
      delBtn.style.fontSize = "12px";
      delBtn.style.padding = "2px 8px";
      delBtn.addEventListener("click", () => {
        currentSegments.splice(i, 1);
        renderSegmentTable(currentSegments);
      });
      del.appendChild(delBtn);
      tr.appendChild(idx);
      tr.appendChild(type);
      tr.appendChild(len);
      tr.appendChild(angle);
      tr.appendChild(del);
      segmentTableBody.appendChild(tr);
    }
  }

  function addRow(kind) {
    if (kind === "straight") {
      currentSegments.push({ kind: "straight", length: 20 });
    } else {
      currentSegments.push({ kind: "bend", angle: 90 });
    }
    renderSegmentTable(currentSegments);
  }

  addSegmentBtn.addEventListener("click", () => addRow("straight"));
  addBendBtn.addEventListener("click", () => addRow("bend"));

  // 더블클릭으로 행 수정
  segmentTableBody.addEventListener("dblclick", (e) => {
    const tr = e.target.closest("tr");
    if (!tr) return;
    const idx = Array.from(tr.parentElement.children).indexOf(tr);
    const seg = currentSegments[idx];
    if (!seg) return;
    if (seg.kind === "straight") {
      const val = prompt("직선 길이(mm)를 입력하세요:", seg.length);
      if (val !== null) {
        const n = parseFloat(val);
        if (!isNaN(n) && n > 0) {
          currentSegments[idx].length = n;
          renderSegmentTable(currentSegments);
        }
      }
    } else {
      const val = prompt("굽힘 각도(°)를 입력하세요. +왼쪽, -오른쪽:", seg.angle);
      if (val !== null) {
        const n = parseFloat(val);
        if (!isNaN(n)) {
          currentSegments[idx].angle = n;
          renderSegmentTable(currentSegments);
        }
      }
    }
  });

  // ===========================================================================
  // Solar Pro 4 해석하기
  // ===========================================================================
  interpretBtn.addEventListener("click", async () => {
    const text = textInput.value.trim();
    if (!text) {
      textInput.focus();
      return;
    }

    interpretBtn.disabled = true;
    interpretBtn.textContent = "해석 중...";

    try {
      const resp = await fetch("/api/interpret", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        alert("해석 실패: " + (err.error || "알 수 없는 오류"));
        return;
      }

      const data = await resp.json();
      handleInterpretResult(data);
    } catch (err) {
      alert("네트워크 오류: " + err.message);
    } finally {
      interpretBtn.disabled = false;
      interpretBtn.textContent = "해석하기";
    }
  });

  function handleInterpretResult(data) {
    // segments 설정
    if (data.segments && data.segments.length) {
      currentSegments = data.segments.slice();
    } else {
      // segments가 없으면 구간 목록 파싱 시도
      const parsed = parseSegmentsList(textInput.value);
      if (parsed.segments) {
        currentSegments = parsed.segments;
      } else {
        alert("해석된 구간이 없습니다. 직접 구간 목록을 입력하거나 형상을 다시 써보세요.");
        return;
      }
    }

    // 파라미터 채우기
    if (data.material && !materialSelect.value) {
      materialSelect.value = data.material;
    }
    if (data.diameter !== null && data.diameter !== undefined && !diameterInput.value) {
      diameterInput.value = data.diameter;
    }
    if (data.pinRadius !== null && data.pinRadius !== undefined && !pinRadiusInput.value) {
      pinRadiusInput.value = data.pinRadius;
    }
    if (!startDirSelect.value || parseInt(startDirSelect.value) === 90) {
      // 기본값 유지
    }
    if (data.startDirection) {
      // startDirection이 있으면 설정 (드롭다운에 있는지 확인)
      const opts = Array.from(startDirSelect.options).map((o) => o.value);
      if (opts.includes(String(data.startDirection))) {
        startDirSelect.value = String(data.startDirection);
      }
    }

    // 라벨
    const label = data.label || formatLabelFromSegments(currentSegments);

    // 신뢰도에 따른 경고 (alert 대신 화면 내 경고창)
    if (data.confidence === "needs_review") {
      const missing = missingParams();
      const items = [];
      if (!data.material || !materialSelect.value) items.push("재질을 확인하세요");
      if (data.diameter == null || !diameterInput.value) items.push("직경을 확인하세요");
      if (data.pinRadius == null || !pinRadiusInput.value) items.push("핀 반경을 확인하세요");
      if (data.segments.length % 2 === 0) items.push("구간 개수가 짝수입니다. 마지막 직선을 추가하세요");
      if (items.length) {
        const banner = document.createElement("div");
        banner.className = "warning-banner";
        banner.innerHTML = "⚠ 해석 결과가 애매합니다. 아래 항목을 확인·수정하세요.<br>" + items.map(i => "• " + i).join("<br>");
        warningContainer.innerHTML = "";
        warningContainer.appendChild(banner);
        show(warningContainer);
      }
    }

    renderSegmentTable(currentSegments);
    segmentEditorSection.hidden = false;
    updateMissingHint();
    textInput.blur();
  }

  function formatLabelFromSegments(segs) {
    // 단순 라벨 생성
    const bends = segs.filter((s) => s.kind === "bend").length;
    const totalStraight = segs.filter((s) => s.kind === "straight").reduce((a, s) => a + s.length, 0);
    return `${bends}개 굽힘, 총 직선 ${round2(totalStraight)}mm`;
  }

  // ===========================================================================
  // 구간 목록 직접 파싱
  // ===========================================================================
  parseSegmentsBtn.addEventListener("click", () => {
    const text = segmentsInput.value.trim();
    if (!text) {
      segmentsInput.focus();
      return;
    }
    const parsed = parseSegmentsList(text);
    if (parsed.error) {
      alert("입력 오류: " + parsed.error);
      return;
    }
    currentSegments = parsed.segments.slice();
    renderSegmentTable(currentSegments);
    segmentEditorSection.hidden = false;
    updateMissingHint();
    textInput.value = text; // 자연어 칸에도 복사 (Solar 재시도 시 참고)
    segmentsInput.value = "";
  });

  // ===========================================================================
  // 예제 버튼
  // ===========================================================================
  document.querySelectorAll(".example-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      textInput.value = btn.dataset.text;
      // 예시 버튼 클릭 시 바로 해석 (Solar Pro 4)
      interpretBtn.click();
    });
  });

  // ===========================================================================
  // 계산하기
  // ===========================================================================
  calcBtn.addEventListener("click", () => {
    const missing = missingParams();
    if (missing.length) {
      alert(`다음 값이 필요합니다: ${missing.join(", ")}`);
      return;
    }
    if (!currentSegments.length) {
      alert("구간이 없습니다. 형상을 입력하거나 구간 표를 편집하세요.");
      return;
    }

    const params = getParams();
    const ad = {
      segments: currentSegments.map((s) =>
        s.kind === "straight"
          ? { kind: "straight", length: s.length }
          : { kind: "bend", angle: s.angle }
      ),
      material: params.material,
      diameter: params.diameter,
      pinRadius: params.pinRadius,
      startDirection: params.startDirection,
    };

    // calc.js로 계산
    const result = calculateWithSvg(ad);
    if (result.status === "missing") {
      alert("다음 값이 필요합니다: " + result.missing.join(", "));
      return;
    }
    if (result.status === "error") {
      alert("계산 오류: " + result.message);
      return;
    }

    lastResult = result;
    renderResult(result);
  });

  // ===========================================================================
  // 결과 렌더링
  // ===========================================================================
  function renderResult(r) {
    hide(warningContainer);
    show(resultSection);

    // 헤더 메타
    resultLabel.textContent = r.label || "";
    resultMaterial.textContent = r.material ? `재질: ${r.material}` : "";
    resultDiameter.textContent = r.diameter != null ? `직경: ${r.diameter.toFixed(1)}mm` : "";
    resultPinRadius.textContent = r.pinRadius != null ? `핀 반경: ${r.pinRadius.toFixed(1)}mm` : "";

    // k 표시 (결과 헤더 + k 정보 카드)
    const kSourceHtml = r.kFound
      ? `출처: 스프링백 표`
      : `출처: 스프링백 표(추정) — 기본값 1.08 사용`;
    resultK.innerHTML = `k = ${r.k.toFixed(3)}`;
    const history = getCorrectionHistory() || [];
    const srcLabel = r.kSource || (r.kFound ? "스프링백 표" : "스프링백 표(추정) — 기본값 1.08 사용");
    // 재질·직경·핀반경 조합별 기록 수
    const matchKey = JSON.stringify([
      (lastResult.material || "").toLowerCase().trim(),
      Math.round((lastResult.diameter || 0) * 1000) / 1000,
      Math.round((lastResult.pinRadius || 0) * 1000) / 1000,
    ]);
    let count = 0;
    for (const e of history) {
      const eKey = JSON.stringify([
        (e.material || "").toLowerCase().trim(),
        Math.round((e.diameter || 0) * 1000) / 1000,
        Math.round((e.pinRadius || 0) * 1000) / 1000,
      ]);
      if (eKey === matchKey) count++;
    }
    resultKSource.innerHTML = r.storedK
      ? `출처: 실측 보정 ${count}회`
      : `출처: ${srcLabel}`;
    if (kValue) kValue.textContent = `k = ${r.k.toFixed(3)}`;
    if (kSource) kSource.textContent = r.storedK
      ? `출처: 실측 보정 ${count}회`
      : `출처: ${srcLabel}`;
    if (kInfoCard) {
      const subEl = kInfoCard.querySelector(".k-sub-row");
      if (subEl) subEl.textContent = "실측 보정을 하면 내 기계에 맞춰집니다";
    }

    // 경고
    warningContainer.innerHTML = "";
    if (r.warnings && r.warnings.length) {
      const banner = document.createElement("div");
      banner.className = "warning-banner";
      banner.textContent = "⚠ " + r.warnings.join(" / ");
      warningContainer.appendChild(banner);
      show(warningContainer);
    }
    if (r.kNote) {
      const note = document.createElement("div");
      note.className = "warning-banner";
      note.style.background = "var(--warning)";
      note.style.color = "#fff";
      note.textContent = "ℹ " + r.kNote;
      warningContainer.appendChild(note);
      show(warningContainer);
    }

    // SVG 미리보기
    svgPreviewContainer.innerHTML = r.svgPreview || "";

    // SVG 미리보기 (카드 폭에 맞게 크게)
    svgPreviewContainer.innerHTML = r.svgPreview || "";

    // 미리보기 제목 + 메타
    const shapeName = r.label || "";
    const cutSize = (r.totalFeed != null ? round2(r.totalFeed).toFixed(1) + " mm" : "-");
    if (previewShapeName) previewShapeName.textContent = shapeName;
    if (previewCutSize) previewCutSize.textContent = "절단 " + cutSize;
    if (previewMaterial) previewMaterial.textContent = (r.material || "-") + " " + (r.diameter != null ? r.diameter.toFixed(1) + "mm" : "");
    if (previewPinRadius) previewPinRadius.textContent = "핀 반경 " + (r.pinRadius != null ? r.pinRadius.toFixed(1) + "mm" : "");
    const kSrcTxt = r.kFound ? "k " + r.k.toFixed(3) + " (추정)" : "k " + r.k.toFixed(3) + " (기본)";
    if (previewK) previewK.textContent = kSrcTxt;

    // 1:1 도안 (실제 크기)
    svgScaleContainer.innerHTML = r.svgScale1to1 || "";

    // 인쇄 안내문 (빨간 글씨, 그림 아래)
    let printHintDiv = document.getElementById("scalePrintHint");
    if (!printHintDiv) {
      printHintDiv = document.createElement("div");
      printHintDiv.id = "scalePrintHint";
      printHintDiv.style.cssText = "color:#c0392b;font-weight:bold;font-size:13px;margin-top:4px;";
      printHintDiv.textContent = "■ 100%(실제 크기)로 인쇄하고 10 mm 막대를 자로 확인하세요";
      svgScaleContainer.parentElement.appendChild(printHintDiv);
    }

    // 수작업용 카드 내부
    if (handworkInner) {
      handworkInner.innerHTML = generateHandworkCard(r);
    }

    // 1:1 도안 + 철사 위 표시: 초기 숨김
    if (svgScaleContainer) {
      svgScaleContainer.innerHTML = r.svgScale1to1 || "";
      svgScaleContainer.style.display = "none";
    }
    if (wireAboveContainer) {
      wireAboveContainer.innerHTML = r.wireAboveSvg || "";
      wireAboveContainer.style.display = "none";
    }

    // 작업지시서 (표 HTML): 초기 숨김
    if (worksheetContainer) {
      worksheetContainer.innerHTML = generateWorksheetHTML(r);
      worksheetContainer.style.display = "none";
    }

    // 요약 테이블
    // FEED/BEND 명령 목록 (연회색 코드 박스 - 명령만)
    commandsPre.textContent = r.commands.join("\n");

    // 스케치(숨김, viewSketchBtn 클릭 시 표시)
    sketchPre.textContent = "";
    sketchPre.classList.remove("show");
    viewSketchBtn.textContent = "스케치 보기";

    // 실측 보정 테이블
    renderCorrectionTable(r);

    // 결과 상단 스크롤
    resultSection.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ===========================================================================
  // 실측 보정 (localStorage)
  // ===========================================================================
  function getCorrectionHistory() {
    try {
      return JSON.parse(localStorage.getItem("bending_k_history") || "[]");
    } catch {
      return [];
    }
  }

  function setCorrectionHistory(history) {
    try {
      localStorage.setItem("bending_k_history", JSON.stringify(history));
    } catch {
      // 저장소 불가 시 무시
    }
  }

  function renderCorrectionTable(r) {
    correctionTableBody.innerHTML = "";
    correctionKInfo.innerHTML = "";
    correctionMessage.innerHTML = "";
    if (recalcFromCorrectionBtn) recalcFromCorrectionBtn.disabled = true;

    // 상단: 현재 k와 출처 (resultKSource와 동일한 로직)
    const history = getCorrectionHistory() || [];
    const srcLabel = r.kSource || (r.kFound ? "스프링백 표" : "스프링백 표(추정) — 기본값 1.08 사용");
    const matchKey = JSON.stringify([
      (lastResult.material || "").toLowerCase().trim(),
      Math.round((lastResult.diameter || 0) * 1000) / 1000,
      Math.round((lastResult.pinRadius || 0) * 1000) / 1000,
    ]);
    let count = 0;
    for (const e of history) {
      const eKey = JSON.stringify([
        (e.material || "").toLowerCase().trim(),
        Math.round((e.diameter || 0) * 1000) / 1000,
        Math.round((e.pinRadius || 0) * 1000) / 1000,
      ]);
      if (eKey === matchKey) count++;
    }
    const srcDisplay = r.storedK
      ? `출처: 실측 보정 ${count}회`
      : `출처: ${srcLabel}`;
    correctionKInfo.innerHTML = `<div class="correction-k-row">현재 k = ${r.k.toFixed(3)} &nbsp;·&nbsp; ${srcDisplay}</div>`;

    // 굽힘별 행
    const bends = r._geometry.bends || [];
    bends.forEach((br, idx) => {
      const tr = document.createElement("tr");
      const td1 = document.createElement("td");
      td1.textContent = `굽힘${idx + 1}`;
      td1.className = "center";

      const td2 = document.createElement("td");  // 목표°
      const target = br.angle;
      td2.innerHTML = `<span class="corr-target">${target >= 0 ? "+" : ""}${target.toFixed(1)}°</span>`;
      td2.className = "num";

      const td3 = document.createElement("td");  // 명령°
      const cmd = br.cmdAngle != null ? br.cmdAngle : target * r.k;
      td3.textContent = (cmd >= 0 ? "+" : "") + cmd.toFixed(1) + "°";
      td3.className = "center num";

      const td4 = document.createElement("td");  // 실측 각도 입력
      const inp = document.createElement("input");
      inp.type = "number";
      inp.step = "0.1";
      inp.placeholder = "실측 각도";
      inp.dataset.idx = idx;
      inp.addEventListener("input", onCorrectionInput);
      td4.appendChild(inp);
      td4.className = "num";

      const td5 = document.createElement("td");  // 실측/목표
      td5.id = `corrRatio_${idx}`;
      td5.textContent = "-";
      td5.className = "center num";

      tr.appendChild(td1);
      tr.appendChild(td2);
      tr.appendChild(td3);
      tr.appendChild(td4);
      tr.appendChild(td5);
      correctionTableBody.appendChild(tr);
    });

    renderCorrectionHistory();
  }

  function onCorrectionInput(e) {
    const inp = e.target;
    const idx = parseInt(inp.dataset.idx, 10);
    const measured = parseFloat(inp.value);
    const ratioEl = document.getElementById(`corrRatio_${idx}`);
    if (!isNaN(measured) && measured !== 0 && ratioEl) {
      const bends = lastResult?._geometry?.bends || [];
      if (bends[idx]) {
        const target = bends[idx].angle;
        const ratio = measured / target;
        ratioEl.textContent = ratio.toFixed(3);
      }
    } else if (ratioEl) {
      ratioEl.textContent = "-";
    }
  }

  function saveCorrection() {
    const messageEl = document.getElementById("correctionMessage") || correctionMessage;
    const bends = lastResult?._geometry?.bends || [];
    const measuredList = [];

    correctionTableBody.querySelectorAll("tr").forEach((tr) => {
      const idxEl = tr.children[0]?.textContent?.match(/\d+/);
      const inp = tr.children[3]?.querySelector("input");
      if (idxEl && inp && inp.value) {
        const idx = parseInt(idxEl[0], 10) - 1;
        const measured = parseFloat(inp.value);
        if (!isNaN(measured) && measured !== 0) {
          const bend = bends[idx];
          if (!bend) return;
          measuredList.push({ idx, target: bend.angle, measured: Math.abs(measured) });
        }
      }
    });

    if (measuredList.length === 0) {
      if (messageEl) messageEl.innerHTML = '<span class="correction-msg warning">저장할 실측 값이 없습니다. 실측 각도를 입력해주세요.</span>';
      return;
    }

    // 목표 합 / 실측 합으로 새 k 계산
    const totalTarget = measuredList.reduce((a, b) => a + Math.abs(b.target), 0);
    const totalMeasured = measuredList.reduce((a, b) => a + b.measured, 0);
    const oldK = lastResult.k;
    const newK = Math.round(oldK * (totalTarget / totalMeasured) * 1000) / 1000;

    // 재질·직경·핀 반경별 localStorage 저장
    try {
      const stored = JSON.parse(localStorage.getItem("bending_k_stored") || "{}");
      const matchKey = JSON.stringify([
        (lastResult.material || "").toLowerCase().trim(),
        Math.round((lastResult.diameter || 0) * 1000) / 1000,
        Math.round((lastResult.pinRadius || 0) * 1000) / 1000,
      ]);
      stored[matchKey] = newK;
      localStorage.setItem("bending_k_stored", JSON.stringify(stored));
    } catch (_) { /* localStorage 불가 시 무시 */ }

    // 화면 메시지 (초록색)
    if (messageEl) {
      messageEl.innerHTML = `<span class="correction-msg success">보정 저장 완료: k ${oldK.toFixed(3)} → ${newK.toFixed(3)} (목표 합 ${totalTarget.toFixed(1)}° / 실측 합 ${totalMeasured.toFixed(1)}°, ${measuredList.length}개 굽힘 기준)</span>`;
    }

    // 보정값으로 다시 계산 버튼 활성화
    if (recalcFromCorrectionBtn) recalcFromCorrectionBtn.disabled = false;

    // 보정 기록 저장
    const history = getCorrectionHistory();
    history.push({
      date: new Date().toISOString().slice(0, 10),
      material: lastResult.material || "",
      diameter: lastResult.diameter != null ? lastResult.diameter.toFixed(1) : "-",
      pinRadius: lastResult.pinRadius != null ? lastResult.pinRadius.toFixed(1) : "-",
      kOld: oldK.toFixed(3),
      kNew: newK.toFixed(3),
      bendCount: measuredList.length,
    });
    setCorrectionHistory(history);
    renderCorrectionHistory();
  }

  function renderCorrectionHistory() {
    const history = getCorrectionHistory();
    if (!history.length) {
      correctionHistory.hidden = true;
      return;
    }
    correctionHistory.hidden = false;
    correctionHistoryList.innerHTML = "";
    const recent = history.slice(-10).reverse();
    if (recent.length === 0) return;

    // 표 생성 (correctionHistoryList는 div, 내부에 표 삽입)
    let tbl = '<table class="correction-history-table"><thead><tr>' +
      '<th>날짜</th><th>재질</th><th>직경(mm)</th><th>핀반경(mm)</th><th>k 사용</th><th>k 새</th><th>굽힘 수</th>' +
      '</tr></thead><tbody>';
    recent.forEach((entry) => {
      tbl += '<tr>' +
        `<td>${entry.date}</td>` +
        `<td>${entry.material || "-"}</td>` +
        `<td class="num">${entry.diameter || "-"}</td>` +
        `<td class="num">${entry.pinRadius || "-"}</td>` +
        `<td class="num">${entry.kOld}</td>` +
        `<td class="num">${entry.kNew}</td>` +
        `<td class="center">${entry.bendCount}</td>` +
        '</tr>';
    });
    tbl += '</tbody></table>';
    correctionHistoryList.innerHTML = tbl;
    const countSpan = document.getElementById("historyCount");
    if (countSpan) countSpan.textContent = recent.length;
  }

  // 수작업용 카드 HTML (절단 길이 박스 + 굽힘별 시작 위치)
  function generateHandworkCard(r) {
    const lines = [];
    const totalFeed = r.totalFeed != null ? r.totalFeed : 0;
    const inch = (totalFeed / 25.4).toFixed(2);
    // 제목 중복 방지: h3이 이미 card에 있으므로 handworkInner에는 hw-title 생략
    lines.push(`<div class="hw-cut-box">
      <div class="hw-cut-value">${round2(totalFeed).toFixed(1)} mm</div>
      <div class="hw-cut-sub">철사를 이 길이로 자르세요 (${inch}인치)</div>
    </div>`);
    lines.push(`<div class="hw-meta">재질: ${r.material || "-"}, 직경: ${r.diameter != null ? r.diameter.toFixed(1) + "mm" : "-"}, 핀 반경: ${r.pinRadius != null ? r.pinRadius.toFixed(1) + "mm" : "-"}, k: ${r.k.toFixed(3)}</div>`);
    // 굽힘 시작 위치 = 해당 굽힘 직전까지의 FEED 합 (geometry.feeds 기준)
    lines.push(`<div class="hw-bend-positions">`);
    const feeds = r._geometry.feeds || [];
    let bendCount = 0;
    let cumulativeFeedByFeed = 0;
    r._segments.forEach((s, i) => {
      if (s.kind === "straight") {
        cumulativeFeedByFeed += feeds[i] || 0;
      } else {
        bendCount++;
        lines.push(`<div class="hw-bend-row"><span class="hw-bend-label">굽힘${bendCount} 시작 위치</span><span class="hw-bend-val">${round2(cumulativeFeedByFeed).toFixed(1)} mm</span></div>`);
      }
    });
    lines.push(`</div>`);
    lines.push(`<div class="hw-footer">bending-copilot · https://bending-copilot.vercel.app</div>`);
    return lines.join("");
  }

  // 작업지시서 HTML 표 버전
  function generateWorksheetHTML(r) {
    const lines = [];
    const totalFeed = r.totalFeed != null ? r.totalFeed : 0;
    const label = r.label || "";
    const inch = (totalFeed / 25.4).toFixed(2);
    const today = new Date().toISOString().slice(0, 10);
    lines.push(`<div class="ws-doc">`);
    lines.push(`<div class="ws-title">작업지시서 — ${label}</div>`);
    lines.push(`<table class="ws-meta-table">`);
    lines.push(`<tr><th>날짜</th><td>${today}</td><th>재질</th><td>${r.material || "-"}</td></tr>`);
    lines.push(`<tr><th>직경</th><td>${r.diameter != null ? r.diameter.toFixed(1) + "mm" : "-"}</td><th>핀 반경</th><td>${r.pinRadius != null ? r.pinRadius.toFixed(1) + "mm" : "-"}</td></tr>`);
    lines.push(`<tr><th>절단 길이</th><td>${round2(totalFeed).toFixed(1)} mm (${inch}인치)</td><th>스프링백 k</th><td>${r.k.toFixed(4)} (${r.kFound ? "스프링백 표 참조" : "기본값 1.08"})</td></tr>`);
    lines.push(`</table>`);
    lines.push(`<div class="ws-section-title">0. 시작 전 확인</div>`);
    lines.push(`<div class="ws-checklist">`);
    lines.push(`<div class="ws-check-item">☐ 철사 재질·직경이 계산과 일치하는가</div>`);
    lines.push(`<div class="ws-check-item">☐ 1:1 도안을 100% 크기로 인쇄했는가</div>`);
    lines.push(`<div class="ws-check-item">☐ 굽힘 핀 반경이 계산값과 같은가</div>`);
    lines.push(`<div class="ws-check-item">☐ 각도 측정 도구 준비 (실측 보정용)</div>`);
    lines.push(`</div>`);
    lines.push(`<div class="ws-section-title">1. 절단 길이로 자르기</div>`);
    lines.push(`<div class="ws-step-detail">절단 길이: <b>${round2(totalFeed).toFixed(1)} mm</b> (${inch}인치). 철사를 이 길이로 자른다.</div>`);
    lines.push(`<div class="ws-section-title">2. 시작 위치 표시</div>`);
    lines.push(`<div class="ws-positions">`);
    let cumulativeFeed = 0;
    r._segments.forEach((s, i) => {
      if (s.kind === "straight") {
        cumulativeFeed += s.length;
      } else {
        lines.push(`<div class="ws-position-row"><span class="ws-pos-num">${i}</span><span class="ws-pos-desc">굽힘${i} 시작 위치: <b>${round2(cumulativeFeed).toFixed(1)} mm</b></span></div>`);
      }
    });
    lines.push(`</div>`);
    lines.push(`<div class="ws-section-title">3. 굽힘 단계</div>`);
    lines.push(`<table class="ws-bend-table">`);
    lines.push(`<thead><tr><th>번호</th><th>표시 위치 (mm)</th><th>명령 각도</th><th>목표 각도</th><th>방향</th></tr></thead>`);
    lines.push(`<tbody>`);
    cumulativeFeed = 0;
    r._segments.forEach((s, i) => {
      if (s.kind === "straight") {
        cumulativeFeed += s.length;
      } else {
        const targetAngle = s.angle;
        const dir = targetAngle >= 0 ? "왼쪽" : "오른쪽";
        const cmdAngle = targetAngle * r.k;
        lines.push(`<tr><td class="center">${i}</td><td>${round2(cumulativeFeed).toFixed(1)}</td><td class="center">${(cmdAngle >= 0 ? "+" : "") + cmdAngle.toFixed(1)}°</td><td class="center">${(targetAngle >= 0 ? "+" : "") + targetAngle.toFixed(1)}°</td><td>${dir}</td></tr>`);
      }
    });
    lines.push(`</tbody></table>`);
    lines.push(`<div class="ws-section-title">4. 굽힘별 실측 각도 기록 (빈 표)</div>`);
    lines.push(`<table class="ws-measure-table">`);
    lines.push(`<thead><tr><th>굽힘</th><th>목표 각도</th><th>실측 각도</th><th>새 k</th><th>기록</th></tr></thead>`);
    lines.push(`<tbody>`);
    cumulativeFeed = 0;
    r._segments.forEach((s, i) => {
      if (s.kind === "bend") {
        lines.push(`<tr><td class="center">${i}</td><td class="center">${s.angle.toFixed(1)}°</td><td></td><td></td><td></td></tr>`);
      }
    });
    lines.push(`</tbody></table>`);
    lines.push(`<div class="ws-footer">bending-copilot · https://bending-copilot.vercel.app · 실측 각도는 굽힘 직후 측정, 새 k = 기존 k × (목표 각도 ÷ 실측 각도)</div>`);
    lines.push(`</div>`);
    return lines.join("");
  }

  function generateWorkSheet(label, material, diameter, pinRadius, k, kFound, segments, geometry, totalFeed) {
    const lines = [];
    lines.push("와이어 벤딩 작업지시서");
    lines.push("======================");
    lines.push("");
    lines.push("형상: " + (label || ""));
    lines.push("재질: " + (material || "-"));
    lines.push("직경: " + (diameter != null ? diameter.toFixed(1) + "mm" : "-"));
    lines.push("핀 반경: " + (pinRadius != null ? pinRadius.toFixed(1) + "mm" : "-"));
    lines.push("스프링백 k: " + (k != null ? k.toFixed(4) : "-") + (kFound ? " (스프링백 표 참조)" : " (기본값)"));
    lines.push("");
    lines.push("■ 구간별 FEED/BEND 및 굽힘 위치");
    lines.push("--------------------------------------------");
    lines.push("구간  | 종류    | 길이/각도      | 굽힘 위치 | 명령 각도 | 실측(기록)");
    lines.push("--------------------------------------------");

    let cumulativeFeed = 0;
    segments.forEach((s, i) => {
      if (s.kind === "straight") {
        cumulativeFeed += s.length;
        lines.push(" " + (i+1) + "   | FEED    | " + round2(s.length) + "mm      | " + round2(cumulativeFeed) + "mm      | -          | -");
      } else {
        const angle = s.angle;
        const sign = angle >= 0 ? "+" : "";
        const cmdAngle = angle * k;
        const signCmd = cmdAngle >= 0 ? "+" : "";
        lines.push(" " + (i+1) + "   | BEND    | " + sign + round2(angle) + "°       | " + round2(cumulativeFeed) + "mm      | " + signCmd + round2(cmdAngle) + "°     | ");
      }
    });

    lines.push("--------------------------------------------");
    lines.push("");
    lines.push("총 FEED: " + (totalFeed != null ? round2(totalFeed).toFixed(2) + "mm" : "-"));
    lines.push("");
    lines.push("======================");
    lines.push("실측 기록: 각 굽힘 후 실제 각도를 측정하여 '실측' 칸에 기록하세요.");
    lines.push("실측 값으로 k를 재계산할 수 있습니다. (보정 저장 버튼)");
    lines.push("");
    lines.push("bending-copilot · https://bending-copilot.vercel.app");
    return lines.join("\n");
  }

  function generateSketch(commands, stepsPerMm, stepsPerDeg, feederPin, benderPin) {
    const stepperFeeder = feederPin;
    const stepperBender = benderPin;
    const lines = [];
    lines.push("// 아두이노 와이어 벤딩머신 스케치");
    lines.push("// bending-copilot 자동 생성");
    lines.push("");
    lines.push("#include <Stepper.h>");
    lines.push("");
    lines.push("// 모터 설정");
    lines.push("const int stepsPerMm = " + stepsPerMm + ";");
    lines.push("const int stepsPerDeg = " + stepsPerDeg + ";");
    lines.push("const int feederPin = " + stepperFeeder + ";");
    lines.push("const int benderPin = " + stepperBender + ";");
    lines.push("");
    lines.push("Stepper feeder(stepsPerMm * 2, feederPin, feederPin + 1, feederPin + 2, feederPin + 3);");
    lines.push("Stepper bender(stepsPerDeg * 2, benderPin, benderPin + 1, benderPin + 2, benderPin + 3);");
    lines.push("");
    lines.push("void setup() {");
    lines.push("  feeder.setSpeed(60);");
    lines.push("  bender.setSpeed(30);");
    lines.push("  Serial.begin(9600);");
    lines.push("  Serial.println(\"벤딩머신 시작\");");
    lines.push("}");
    lines.push("");
    lines.push("void loop() {");
    lines.push("  // 명령 실행");
    if (commands && commands.length) {
      commands.forEach((cmd, i) => {
        const upper = cmd.toUpperCase();
        if (upper.startsWith("FEED")) {
          const mm = parseFloat(cmd.replace("FEED", "").trim());
          if (!isNaN(mm)) {
            const steps = Math.round(mm * stepsPerMm);
            lines.push("  // " + cmd);
            lines.push("  feeder.step(" + steps + ");");
          }
        } else if (upper.startsWith("BEND")) {
          let angleStr = cmd.replace("BEND", "").trim();
          const sign = angleStr.startsWith("+") ? "" : (angleStr.startsWith("-") ? "-" : "");
          const angle = parseFloat(angleStr.replace(/^[+-]/, ""));
          if (!isNaN(angle)) {
            const dir = (angleStr.startsWith("-") || (!angleStr.startsWith("+") && angle > 0)) ? -1 : 1;
            const steps = Math.round(angle * stepsPerDeg * dir);
            lines.push("  // " + cmd);
            lines.push("  bender.step(" + steps + ");");
          }
        }
      });
    }
    lines.push("  Serial.println(\"명령 완료\");");
    // 한 번만 실행하고 멈춤 — 다시 하려면 아두이노 리셋 버튼을 누르세요
    lines.push("  while (true) { delay(1000); }");
    lines.push("}")
    return lines.join("\n");
  }

  clearCorrectionBtn.addEventListener("click", () => {
    if (confirm("보정 기록과 저장된 k를 모두 지우시겠습니까?")) {
      setCorrectionHistory([]);
      try { localStorage.removeItem("bending_k_stored"); } catch (_) {}
      correctionHistory.hidden = true;
      correctionHistoryList.innerHTML = "";
      correctionMessage.innerHTML = '<span class="correction-msg info">보정이 전체 삭제되었습니다. 기본값 k로 재계산 완료.</span>';
      // 현재 입력으로 다시 계산하여 표 기본값 k로 복귀 (recalcFromCorrectionBtn 방식)
      if (lastResult) {
        const ad = {
          segments: lastResult._segments,
          material: lastResult.material,
          diameter: lastResult.diameter,
          pinRadius: lastResult.pinRadius,
          startDirection: lastResult.startDirection,
        };
        lastResult = calculateWithSvg(ad);
        renderResult(lastResult);
      }
    }
  });

  saveCorrectionBtn.addEventListener("click", saveCorrection);
  recalcFromCorrectionBtn.addEventListener("click", () => {
    // 저장된 k로 현재 결과 재계산
    if (!lastResult) return;
    const ad = {
      segments: lastResult._segments,
      material: lastResult.material,
      diameter: lastResult.diameter,
      pinRadius: lastResult.pinRadius,
      startDirection: lastResult.startDirection,
    };
    const newRes = calculateWithSvg(ad);
    lastResult = newRes;
    renderResult(newRes);
    const msgEl = document.getElementById("correctionMessage") || correctionMessage;
    if (msgEl) msgEl.innerHTML = '<span class="correction-msg info">저장된 보정 k로 재계산 완료.</span>';
  });


  // ===========================================================================
  // SVG 인쇄 / 다운로드
  // ===========================================================================
  printScaleBtn.addEventListener("click", () => {
    const svgStr = svgScaleContainer.innerHTML;
    const hintEl = document.getElementById("scalePrintHint");
    const hintHtml = hintEl ? hintEl.outerHTML : "";
    if (!svgStr && !hintHtml) return;
    const win = window.open("", "_blank");
    if (!win) {
      alert("팝업이 차단되었습니다. 브라우저 설정에서 팝업을 허용해주세요.");
      return;
    }
    win.document.write(`<!DOCTYPE html><html><head><title>1:1 도안 + 인쇄 안내 - bending-copilot</title>
      <style>
        @page { size: auto; margin: 0; }
        body { margin: 0; padding: 10mm; font-family: sans-serif; }
        svg { width: auto; height: auto; max-width: none; display: block; margin-bottom: 4mm; }
        .print-hint { color: #c0392b; font-size: 13px; font-weight: bold; margin-top: 2mm; }
      </style></head><body>
      ${svgStr}
      ${hintHtml}
      <div class="print-hint">■ 100%(실제 크기)로 인쇄하고 10 mm 막대를 자로 확인하세요</div>
      </body></html>`);
    win.document.close();
    win.focus();
    win.print();
  });

  downloadScaleBtn.addEventListener("click", () => {
    const svgStr = svgScaleContainer.innerHTML;
    if (!svgStr) return;
    const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bending_1to1_${Date.now()}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  // ===========================================================================
  // 복사
  copyCmdsBtn.addEventListener("click", () => {
    const text = commandsPre.textContent;
    if (!text) return;
    navigator.clipboard.writeText(text).then(
      () => alert("명령을 클립보드에 복사했습니다."),
      () => {
        // fallback
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        alert("명령을 클립보드에 복사했습니다.");
      }
    );
  });

  view1to1Btn.addEventListener("click", () => {
    if (!svgScaleContainer || !wireAboveContainer) return;
    const isHiddenSvg = svgScaleContainer.style.display === "none" || svgScaleContainer.style.display === "";
    const isHiddenWire = wireAboveContainer.style.display === "none" || wireAboveContainer.style.display === "";
    svgScaleContainer.style.display = isHiddenSvg ? "block" : "none";
    wireAboveContainer.style.display = isHiddenWire ? "block" : "none";
    view1to1Btn.textContent = (isHiddenSvg && isHiddenWire) ? "접기" : "1:1 도안 보기";
    if (isHiddenSvg && isHiddenWire) view1to1Btn.classList.add("active");
    else view1to1Btn.classList.remove("active");
    // 작업지시서는 접기
    if (worksheetContainer) worksheetContainer.style.display = "none";
  });
  viewWorksheetBtn.addEventListener("click", () => {
    if (!worksheetContainer || !svgScaleContainer || !wireAboveContainer) return;
    const isHiddenWs = worksheetContainer.style.display === "none" || worksheetContainer.style.display === "";
    worksheetContainer.style.display = isHiddenWs ? "block" : "none";
    viewWorksheetBtn.textContent = isHiddenWs ? "접기" : "작업지시서 보기";
    if (isHiddenWs) viewWorksheetBtn.classList.add("active");
    else viewWorksheetBtn.classList.remove("active");
    svgScaleContainer.style.display = "none";
    wireAboveContainer.style.display = "none";
  });
  if (copyWorksheetBtn) {
    copyWorksheetBtn.addEventListener("click", () => {
      const text = worksheetContainer ? worksheetContainer.innerText : 
        (worksheetPre ? worksheetPre.textContent : "");
      if (!text) return;
      navigator.clipboard.writeText(text).then(
        () => alert("작업지시서를 클립보드에 복사했습니다."),
        () => {
          const ta = document.createElement("textarea");
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
          alert("작업지시서를 클립보드에 복사했습니다.");
        }
      );
    });
  }

  // ===========================================================================
  // 아두이노 스케치 보기 / 다운로드
  // ===========================================================================
  let currentSketch = "";

  viewSketchBtn.addEventListener("click", () => {
    const sketch = generateSketch(
      lastResult ? lastResult.commands : [],
      parseInt(stepsPerMm.value, 10) || 80,
      parseInt(stepsPerDeg.value, 10) || 3,
      parseInt(feederPin.value, 10) || 2,
      parseInt(benderPin.value, 10) || 3
    );
    currentSketch = sketch;
    sketchPre.textContent = sketch;
    if (sketchPre.classList.contains("show")) {
      sketchPre.classList.remove("show");
      viewSketchBtn.textContent = "스케치 보기";
    } else {
      sketchPre.classList.add("show");
      viewSketchBtn.textContent = "스케치 접기";
    }
  });

  downloadSketchBtn.addEventListener("click", () => {
    if (!lastResult) {
      alert("먼저 계산하세요.");
      return;
    }
    const sketch = generateSketch(
      lastResult.commands,
      parseInt(stepsPerMm.value, 10) || 80,
      parseInt(stepsPerDeg.value, 10) || 3,
      parseInt(feederPin.value, 10) || 2,
      parseInt(benderPin.value, 10) || 3
    );
    const blob = new Blob([sketch], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bending_${Date.now()}.ino`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });


  // 기계 설정 변경 시 스케치 미리보기 갱신
  [stepsPerMm, stepsPerDeg, feederPin, benderPin].forEach((el) => {
    el.addEventListener("input", () => {
      if (lastResult) {
        const sketch = generateSketch(
          lastResult.commands,
          parseInt(stepsPerMm.value, 10) || 80,
          parseInt(stepsPerDeg.value, 10) || 3,
          parseInt(feederPin.value, 10) || 2,
          parseInt(benderPin.value, 10) || 3
        );
        sketchPre.textContent = sketch;
        currentSketch = sketch;
      }
    });
  });

  // ===========================================================================
  // 인쇄 (작업지시서)
  // ===========================================================================
  if (printWorksheetBtn) {
    printWorksheetBtn.addEventListener("click", () => {
      if (!worksheetPre || !worksheetPre.textContent) {
        alert("먼저 보기 버튼을 눌러주세요.");
        return;
      }
      const text = worksheetPre.textContent;
      const win = window.open("", "_blank");
      if (!win) {
        alert("팝업이 차단되었습니다. 브라우저 설정에서 팝업을 허용해주세요.");
        return;
      }
      win.document.write(`<!DOCTYPE html><html><head><title>작업지시서 - bending-copilot</title>
        <style>
          body { font-family: sans-serif; padding: 20px; max-width: 800px; }
          pre { white-space: pre-wrap; font-family: monospace; font-size: 13px; line-height: 1.5; }
          h1 { font-size: 18px; margin-bottom: 12px; }
          .footer { margin-top: 20px; font-size: 11px; color: #666; border-top: 1px solid #ccc; padding-top: 8px; }
        </style></head><body>
          <h1>와이어 벤딩 작업지시서</h1>
          <pre>${text}</pre>
          <div class="footer">bending-copilot · https://bending-copilot.vercel.app</div>
          </body></html>`);
      win.document.close();
      win.focus();
      win.print();
    });
  }


  // ===========================================================================
  // 초기화: 페이지 로드 시 비어있는 상태
  // ===========================================================================
  // params 초기 상태 확인
  updateMissingHint();
  hide(segmentEditorSection);
  hide(resultSection);

  console.log("bending-copilot 앱 로드 완료");

})();
