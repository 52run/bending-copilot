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
  const summaryTableBody = $("summaryTableBody");
  const commandsPre = $("commandsPre");
  const copyCmdsBtn = $("copyCmdsBtn");
  const worksheetPre = $("worksheetPre");
  const copyWorksheetBtn = $("copyWorksheetBtn");
  const printWorksheetBtn = $("printWorksheetBtn");
  const sketchPre = $("sketchPre");
  const viewSketchBtn = $("viewSketchBtn");
  const downloadSketchBtn = $("downloadSketchBtn");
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
      // 자연어 입력 후 자동으로 해석하지는 않음 — 사용자가 '해석하기' 누름
      // Z자 계단 예제는 구간 목록 형식이므로 바로 파싱
      if (btn.dataset.text.startsWith("25,")) {
        // 구간이 명확한 예제면 바로 구간 표 생성
        const parsed = parseSegmentsList(btn.dataset.text);
        if (parsed.segments) {
          currentSegments = parsed.segments.slice();
          renderSegmentTable(currentSegments);
          segmentEditorSection.hidden = false;
          updateMissingHint();
        }
      }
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

    // k 표시
    const kSource = r.kFound
      ? '<span class="k-source">출처: 스프링백 표</span>'
      : '<span class="k-source">출처: 스프링백 표(추정) — 기본값 1.08 사용</span>';
    resultK.innerHTML = `k = ${r.k.toFixed(4)}`;
    resultKSource.innerHTML = kSource;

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

    // 1:1 도안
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

    // 요약 테이블
    summaryTableBody.innerHTML = "";
    r.table.forEach((row) => {
      const tr = document.createElement("tr");
      const cells = [
        row.seg,
        row.type,
        row.dim,
        row.straightLen,
        row.feedLen,
        row.targetAngle,
        row.cmdAngle,
      ];
      cells.forEach((val) => {
        const td = document.createElement("td");
        td.textContent = val;
        tr.appendChild(td);
      });
      summaryTableBody.appendChild(tr);
    });

    // FEED/BEND
    commandsPre.textContent = r.commands.join("\n");

    // 작업지시서
    const ws = generateWorkSheet(
      r.label || "",
      r.material,
      r.diameter,
      r.pinRadius,
      r.k,
      r.kFound,
      currentSegments,
      r._geometry,
      r.totalFeed
    );
    worksheetPre.textContent = ws;

    // 아두이노 스케치
    const sketch = generateSketch(
      r.commands,
      parseInt(stepsPerMm.value, 10) || 80,
      parseInt(stepsPerDeg.value, 10) || 3,
      parseInt(feederPin.value, 10) || 2,
      parseInt(benderPin.value, 10) || 3
    );
    sketchPre.textContent = sketch;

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
    // 굽힘별로 행 생성
    r._geometry.bends.forEach((br, idx) => {
      const tr = document.createElement("tr");
      const td1 = document.createElement("td");
      td1.textContent = `굽힘${idx + 1}`;
      const td2 = document.createElement("td");
      td2.className = "num";
      td2.textContent = br.angle.toFixed(1) + "°";
      const td3 = document.createElement("td");
      td3.className = "num";
      const inp = document.createElement("input");
      inp.type = "number";
      inp.step = "0.1";
      inp.placeholder = "실측 각도";
      inp.dataset.idx = idx;
      inp.addEventListener("input", onCorrectionInput);
      td3.appendChild(inp);
      const td4 = document.createElement("td");
      td4.className = "num";
      td4.id = `corrNewK_${idx}`;
      td4.textContent = "-";
      const td5 = document.createElement("td");
      td5.className = "center";
      const delBtn = document.createElement("button");
      delBtn.textContent = "✕";
      delBtn.className = "secondary-btn";
      delBtn.style.fontSize = "12px";
      delBtn.style.padding = "2px 8px";
      delBtn.addEventListener("click", () => {
        // 행 삭제 대신 값 클리어
        inp.value = "";
        td4.textContent = "-";
      });
      td5.appendChild(delBtn);
      tr.appendChild(td1);
      tr.appendChild(td2);
      tr.appendChild(td3);
      tr.appendChild(td4);
      tr.appendChild(td5);
      correctionTableBody.appendChild(tr);
    });

    // 기존 보정 기록 표시
    renderCorrectionHistory();
  }

  function onCorrectionInput(e) {
    const inp = e.target;
    const idx = parseInt(inp.dataset.idx, 10);
    const measured = parseFloat(inp.value);
    if (!isNaN(measured) && measured !== 0) {
      const bends = lastResult?._geometry?.bends || [];
      if (bends[idx]) {
        const target = bends[idx].angle;
        const newK = round2(bends[idx] ? (lastResult.k * (target / measured)) : 0);
        // 실제로는: old_k × (target / measured)
        const oldK = lastResult.k;
        const calcK = round2(oldK * (target / measured));
        document.getElementById(`corrNewK_${idx}`).textContent = calcK.toFixed(4);
      }
    } else {
      document.getElementById(`corrNewK_${idx}`).textContent = "-";
    }
  }

  function saveCorrection() {
    const history = getCorrectionHistory();
    const newEntries = [];
    correctionTableBody.querySelectorAll("tr").forEach((tr) => {
      const idxEl = tr.children[0]?.textContent?.match(/\d+/);
      const measuredEl = tr.children[2]?.querySelector("input")?.value;
      if (idxEl && measuredEl) {
        const idx = parseInt(idxEl[0], 10);
        const measured = parseFloat(measuredEl);
        if (!isNaN(measured) && measured !== 0) {
          const bend = lastResult._geometry.bends[idx];
          if (!bend) return;
          const target = bend.angle;
          const oldK = lastResult.k;
          const newK = round2(oldK * (target / measured));
          newEntries.push({
            idx,
            target: target.toFixed(1),
            measured: measured.toFixed(1),
            oldK: oldK.toFixed(4),
            newK: newK.toFixed(4),
            material: lastResult.material,
            diameter: lastResult.diameter,
            date: new Date().toISOString().slice(0, 10),
          });
        }
      }
    });
    if (!newEntries.length) {
      alert("저장할 실측 값이 없습니다. 실측 각도를 입력해주세요.");
      return;
    }
    history.push(...newEntries);
    setCorrectionHistory(history);
    renderCorrectionHistory();
    alert(`보정 기록 ${newEntries.length}건 저장 완료.`);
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
    recent.forEach((entry) => {
      const div = document.createElement("div");
      div.className = "correction-history-item";
      div.innerHTML = `[${entry.date}] ${entry.material} ${entry.diameter}mm 굽힘${entry.idx+1}: 목표 ${entry.target}° / 실측 ${entry.measured}° → k ${entry.oldK} → ${entry.newK}`;
      correctionHistoryList.appendChild(div);
    });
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
    lines.push("  delay(1000);");
    lines.push("}");
    return lines.join("\n");
  }

  clearCorrectionBtn.addEventListener("click", () => {
    if (confirm("보정 기록 전체를 지우시겠습니까?")) {
      setCorrectionHistory([]);
      correctionHistory.hidden = true;
      correctionHistoryList.innerHTML = "";
    }
  });

  saveCorrectionBtn.addEventListener("click", saveCorrection);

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
    a.click();
    URL.revokeObjectURL(url);
  });

  // ===========================================================================
  // 복사
  // ===========================================================================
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

  copyWorksheetBtn.addEventListener("click", () => {
    const text = worksheetPre.textContent;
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
  });

  downloadSketchBtn.addEventListener("click", () => {
    const sketch = sketchPre.textContent || currentSketch;
    if (!sketch) {
      alert("먼저 '보기' 버튼을 눌러 스케치를 생성해주세요.");
      return;
    }
    const blob = new Blob([sketch], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bending_${Date.now()}.ino`;
    a.click();
    URL.revokeObjectURL(url);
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
  printWorksheetBtn.addEventListener("click", () => {
    const text = worksheetPre.textContent;
    if (!text) return;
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

  // ===========================================================================
  // 초기화: 페이지 로드 시 비어있는 상태
  // ===========================================================================
  // params 초기 상태 확인
  updateMissingHint();
  hide(segmentEditorSection);
  hide(resultSection);

  console.log("bending-copilot 앱 로드 완료");

})();
