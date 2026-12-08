/**
 * calc.js — bending-copilot 계산 엔진 (bend_calc.py 포팅)
 * - bend_calc.py와 동일 입력 → 동일 숫자 목표
 * - 파이썬 표준 라이브러리 수학만 사용 → JS Math로 동일 구현
 */

const SPRINGBACK_ROWS = [
  ["강선", 0.3, 1.04],
  ["강선", 0.5, 1.06],
  ["강선", 0.8, 1.07],
  ["강선", 1.0, 1.08],
  ["강선", 1.5, 1.09],
  ["강선", 2.0, 1.10],
  ["강선", 3.0, 1.12],
  ["스테인리스", 0.5, 1.10],
  ["스테인리스", 1.0, 1.12],
  ["스테인리스", 1.5, 1.13],
  ["스테인리스", 2.0, 1.14],
  ["니틴올", 0.5, 1.12],
  ["니틴올", 1.0, 1.15],
  ["니틴올", 1.5, 1.17],
  ["니틴올", 2.0, 1.18],
  ["인청동", 0.5, 1.04],
  ["인청동", 1.0, 1.05],
  ["인청동", 2.0, 1.07],
  ["타이타늄", 0.5, 1.08],
  ["타이타늄", 1.0, 1.10],
  ["타이타늄", 2.0, 1.13],
];

const DEFAULT_K = 1.08;
const MIN_STRAIGHT = 5.0;

function round2(v) { return Math.round(v * 100) / 100; }
const START_DIRECTION = 90.0; // 기본 시작 방향: 위쪽(+y)

// ===========================================================================
// 스프링백 표
// ===========================================================================

function buildSpringbackTable() {
  const tbl = {};
  for (const [mat, dia, k] of SPRINGBACK_ROWS) {
    tbl[[mat.toLowerCase(), Math.round(dia * 1000) / 1000]] = k;
  }
  return tbl;
}

const SPRINGBACK_TABLE = buildSpringbackTable();

function lookupK(material, diameter, pinRadius, defaultK = DEFAULT_K) {
  // 1. localStorage에 저장된 사용자 보정 k 우선 확인
  try {
    const stored = localStorage.getItem("bending_k_stored");
    if (stored) {
      const all = JSON.parse(stored);
      const matchKey = JSON.stringify([material.toLowerCase().trim(), Math.round(diameter * 1000) / 1000, Math.round(pinRadius * 1000) / 1000]);
      if (all[matchKey] != null && all[matchKey] > 0) {
        return { k: all[matchKey], found: true, source: "실측 보정", stored: true };
      }
    }
  } catch (_) { /* localStorage 불가 시 무시 */ }

  // 2. 스프링백 표 확인
  const key = [material.toLowerCase().trim(), Math.round(diameter * 1000) / 1000];
  if (SPRINGBACK_TABLE.hasOwnProperty(key)) {
    return { k: SPRINGBACK_TABLE[key], found: true, source: "스프링백 표", stored: false };
  }
  return { k: defaultK, found: false, source: "기본값", stored: false };
}

// ===========================================================================
// 입력 파싱
// ===========================================================================

function extractNumber(token) {
  let t = token.trim();
  let sign = 1;
  if (t.startsWith("+")) t = t.slice(1);
  else if (t.startsWith("-")) { sign = -1; t = t.slice(1); }
  t = t.replace(",", "");
  const num = t.replace(/[^0-9.]/g, "");
  if (!num) return null;
  return sign * parseFloat(num);
}

function parseShapeText(text) {
  const t = text;
  const info = { raw: text };

  if (t.includes("ㄷ자") || /\bD\b/.test(t)) info.shape = "ㄷ";
  else if (t.includes("ㅁ자") || /\bмм\b/.test(t) || /ㅁ/.test(t) && t.includes("자")) info.shape = "ㅁ";
  else if (t.includes("ㄱ자") || /\bㄱ\b/.test(t) && t.includes("자")) info.shape = "ㄱ";
  else if (t.includes("ㄴ자") || /\bㄴ\b/.test(t) && t.includes("자")) info.shape = "ㄴ";

  // 가로/세로 추출 (한국어 패턴)
  const mWidth = t.match(/가로\s*([0-9.]+)/);
  if (mWidth) info.width = parseFloat(mWidth[1]);
  const mHeight = t.match(/세로\s*([0-9.]+)/);
  if (mHeight) info.height = parseFloat(mHeight[1]);
  const mWidth2 = t.match(/폭\s*([0-9.]+)/);
  if (mWidth2 && info.width === undefined) info.width = parseFloat(mWidth2[1]);
  const mHeight2 = t.match(/높이\s*([0-9.]+)/);
  if (mHeight2 && info.height === undefined) info.height = parseFloat(mHeight2[1]);

  // 숫자 fallback
  const allNums = t.match(/[0-9.]+/g);
  if (allNums) {
    const nums = allNums.map(parseFloat).filter(n => !isNaN(n));
    if (info.width === undefined && nums.length >= 1) info.width = nums[0];
    if (info.height === undefined && nums.length >= 2) info.height = nums[1];
  }

  // 재질 인식
  if (/\강\s*선|steel/.test(t)) info.material = "강선";
  if (/\스테인리스|스테인|서스|sus/i.test(t)) info.material = "스테인리스";
  if (/\니틴올|니티놀|nitinol/i.test(t)) info.material = "니틴올";
  if (/\인\s*청\s*동|phosphor.*bronze/i.test(t)) info.material = "인청동";
  if (/\타이타늄|티타늄|titanium/i.test(t)) info.material = "타이타늄";

  // 직경 (mm)
  const mDia = t.match(/([0-9.]+)\s*mm/i);
  if (mDia) info.diameter = parseFloat(mDia[1]);

  return info;
}

function shapeToSegments(info) {
  const shape = info.shape;
  const w = info.width;
  const h = info.height;

  if (shape === "ㄷ" && w && h) {
    return {
      segments: [
        { kind: "straight", length: h },
        { kind: "bend", angle: 90 },
        { kind: "straight", length: w },
        { kind: "bend", angle: 90 },
        { kind: "straight", length: h },
      ],
      label: `ㄷ자 (가로 ${w}mm, 세로 ${h}mm)`,
    };
  }
  if (shape === "ㄱ" && w && h) {
    return {
      segments: [
        { kind: "straight", length: h },
        { kind: "bend", angle: 90 },
        { kind: "straight", length: w },
      ],
      label: `ㄱ자 (가로 ${w}mm, 세로 ${h}mm)`,
    };
  }
  if (shape === "ㄴ" && w && h) {
    return {
      segments: [
        { kind: "straight", length: w },
        { kind: "bend", angle: 90 },
        { kind: "straight", length: h },
      ],
      label: `ㄴ자 (가로 ${w}mm, 세로 ${h}mm)`,
    };
  }
  if (shape === "ㅁ" && w && h) {
    return {
      segments: [
        { kind: "straight", length: 15 },
        { kind: "bend", angle: 90 },
        { kind: "straight", length: w },
        { kind: "bend", angle: 90 },
        { kind: "straight", length: h },
        { kind: "bend", angle: 90 },
        { kind: "straight", length: w },
        { kind: "bend", angle: 90 },
        { kind: "straight", length: 15 },
      ],
      label: `ㅁ자 (가로 ${w}mm, 세로 ${h}mm)`,
    };
  }
  return null;
}

function parseSegmentsList(text) {
  const cleaned = text.replace("，", ",").replace(";", ",");
  const parts = cleaned.replace(/\n/g, ",").split(",").map(s => s.trim()).filter(s => s);
  if (!parts.length) return { error: "구간 목록이 비어 있음" };

  const items = [];
  for (const p of parts) {
    const val = extractNumber(p);
    if (val === null) return { error: `숫자 파싱 실패: '${p}'` };
    items.push(val);
  }

  if (items.length % 2 === 0) {
    return { error: `구간 개수 짝수(${items.length}개) → 마지막 직선이 빠짐. 직선-각도-직선… 형태(홀수 개)로 적어주세요.` };
  }

  const segs = [];
  for (let i = 0; i < items.length; i++) {
    if (i % 2 === 0) segs.push({ kind: "straight", length: items[i] });
    else segs.push({ kind: "bend", angle: items[i] });
  }
  return { segments: segs, label: `구간 목록 (${segs.length}개 구간, ${Math.floor(segs.length/2)}개 굽힘)` };
}

// ===========================================================================
// 기하 계산 (bend_calc.py compute_geometry 포팅)
// ===========================================================================

function computeGeometry(segments, pinRadius, diameter, k) {
  const rho = pinRadius + diameter / 2.0;

  // 굽힘 추출
  const bendsRaw = [];
  for (let i = 0; i < segments.length; i++) {
    if (segments[i].kind === "bend") bendsRaw.push({ idx: i, angle: segments[i].angle });
  }

  // 직선 구간 계산
  const straight = [];
  for (let i = 0; i < segments.length; i++) {
    if (segments[i].kind === "bend") {
      straight.push(null);
      continue;
    }
    const ln = segments[i].length;

    // 앞 굽힘
    let frontBend = null;
    for (let j = i - 1; j >= 0; j--) {
      if (segments[j].kind === "bend") { frontBend = segments[j].angle; break; }
    }
    // 뒤 굽힘
    let backBend = null;
    for (let j = i + 1; j < segments.length; j++) {
      if (segments[j].kind === "bend") { backBend = segments[j].angle; break; }
    }

    const fbSb = frontBend !== null ? rho * Math.tan(Math.abs(frontBend) * Math.PI / 360.0) : 0.0;
    const bbSb = backBend !== null ? rho * Math.tan(Math.abs(backBend) * Math.PI / 360.0) : 0.0;

    const s = ln - fbSb - bbSb;
    straight.push(Math.max(s, 0.0));
  }

  // 굽힘 계산
  const bends = [];
  for (const { idx, angle } of bendsRaw) {
    const absA = Math.abs(angle);
    const rad = absA * Math.PI / 180.0;
    const arc = rho * rad;
    const setback = rho * Math.tan(rad / 2.0);
    const cmdAngle = angle * k; // 부호 유지
    bends.push({ angle, cmdAngle, arc, setback });
  }

  // 피드 길이
  const feeds = [];
  let prevArc = 0.0;
  let bendPtr = 0;
  for (const seg of segments) {
    if (seg.kind === "bend") {
      feeds.push(null);
      if (bendPtr < bends.length) { prevArc = bends[bendPtr].arc; bendPtr++; }
    } else {
      const pt = straight[feeds.length] + prevArc;
      feeds.push(Math.round(pt * 100) / 100);
    }
  }

  const totalFeed = Math.round(feeds.filter(f => f !== null).reduce((a, b) => a + b, 0) * 100) / 100;

  return { rho, straight, bends, feeds, totalFeed };
}

// ===========================================================================
// 경고 / 자기교차
// ===========================================================================

function _cross(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function _segIntersect(p1, p2, q1, q2) {
  const d1 = _cross(p1, p2, q1);
  const d2 = _cross(p1, p2, q2);
  const d3 = _cross(q1, q2, p1);
  const d4 = _cross(q1, q2, p2);
  if (d1 === 0 || d2 === 0 || d3 === 0 || d4 === 0) return false;
  return (d1 > 0) !== (d2 > 0) && (d3 > 0) !== (d4 > 0);
}

function checkWarnings(segments, straight, geometry) {
  const warnings = [];
  const suggestions = [];

  for (let i = 0; i < segments.length; i++) {
    if (segments[i].kind === "bend") continue;
    const s = straight[i];
    if (s !== null && s < MIN_STRAIGHT) {
      warnings.push(`구간 ${i+1}: 직선 길이 ${s.toFixed(1)}mm — 최소 권장 ${MIN_STRAIGHT.toFixed(0)}mm 미만`);
      suggestions.push("  → 핀 반경을 줄이거나, 앞/뒤 굽힘 각도를 줄이면 직선 구간이 늘어납니다.");
    }
  }

  // 중심선 경로 점 계산 → 자기교차 검사
  const pts = [[0.0, 0.0]];
  let direction = START_DIRECTION;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.kind === "bend") {
      direction += seg.angle;
    }
    if (seg.kind === "straight") {
      const s = straight[i];
      if (s === null || s <= 0) {
        pts.push(pts[pts.length - 1]);
      } else {
        const rad = direction * Math.PI / 180.0;
        pts.push([
          pts[pts.length - 1][0] + Math.cos(rad) * s,
          pts[pts.length - 1][1] + Math.sin(rad) * s,
        ]);
      }
    }
  }

  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) segs.push([pts[i], pts[i + 1]]);
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 2; j < segs.length; j++) {
      if (_segIntersect(segs[i][0], segs[i][1], segs[j][0], segs[j][1])) {
        warnings.push(`형상이 스스로 겹침: 구간 ${i+1}과 구간 ${j+1}이 교차`);
        suggestions.push("  → 구간 순서를 바꾸거나 치수를 조정해 겹침을 피하세요.");
      }
    }
  }

  return { warnings, suggestions };
}

// ===========================================================================
// SVG 생성
// ===========================================================================

function _arcPts(cx, cy, r, aStartDeg, aEndDeg, n = 16) {
  const a0 = aStartDeg * Math.PI / 180.0;
  const a1 = aEndDeg * Math.PI / 180.0;
  const pts = [];
  for (let s = 1; s <= n; s++) {
    const ang = a0 + (a1 - a0) * s / n;
    pts.push([cx + r * Math.cos(ang), cy + r * Math.sin(ang)]);
  }
  return pts;
}

function _pathPoints(segments, straight) {
  const pts = [[0.0, 0.0]];
  let direction = START_DIRECTION;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.kind === "bend") {
      direction += seg.angle;
    }
    if (seg.kind === "straight") {
      const s = straight[i];
      if (s === null || s <= 0) {
        pts.push(pts[pts.length - 1]);
      } else {
        const rad = direction * Math.PI / 180.0;
        pts.push([
          pts[pts.length - 1][0] + Math.cos(rad) * s,
          pts[pts.length - 1][1] + Math.sin(rad) * s,
        ]);
      }
    }
  }
  return pts;
}

function genSvgPreview(segments, straight, geometry, margin_mm = 15) {
  // 미리보기: 카드 폭에 맞춰 크게, 선 굵게, 굽힘 라벨+시작/끝 표시 포함
  // genSvgScale1to1과 동일한 기하 + 라벨 로직, SVG 출력만 반응형으로
  const rho = geometry.rho;
  const pts = [[0.0, 0.0]];
  let direction = START_DIRECTION;
  const labels = [];

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.kind === "bend") {
      const sg = seg.angle >= 0 ? 1 : -1;
      const h = direction * Math.PI / 180.0;
      const lastX = pts[pts.length - 1][0];
      const lastY = pts[pts.length - 1][1];
      const cx = lastX - sg * rho * Math.sin(h);
      const cy = lastY - sg * rho * Math.cos(h);
      const f0 = direction - 90 * sg;
      const fEnd = f0 + seg.angle;
      const nArc = 20;
      const arcPts = [];
      for (let k = 1; k <= nArc; k++) {
        const f = f0 + (fEnd - f0) * k / nArc;
        arcPts.push([cx + rho * Math.cos(f * Math.PI / 180.0), cy - rho * Math.sin(f * Math.PI / 180.0)]);
      }
      pts.push(...arcPts);
      direction += seg.angle;
      const fm = f0 + seg.angle / 2;
      labels.push({ labelX: cx + (rho + 8) * Math.cos(fm * Math.PI / 180.0), labelY: cy - (rho + 8) * Math.sin(fm * Math.PI / 180.0) });
    }
    if (seg.kind === "straight") {
      const s = straight[i];
      if (s === null || s <= 0) {
        pts.push(pts[pts.length - 1]);
      } else {
        const rad = direction * Math.PI / 180.0;
        pts.push([pts[pts.length - 1][0] + Math.cos(rad) * s, pts[pts.length - 1][1] - Math.sin(rad) * s]);
      }
    }
  }

  const xs = pts.map(p => p[0]);
  const ys = pts.map(p => p[1]);
  for (const lb of labels) { xs.push(lb.labelX); ys.push(lb.labelY); }
  const mnX = Math.min(...xs) - margin_mm;
  const mxX = Math.max(...xs) + margin_mm;
  const mnY = Math.min(...ys) - margin_mm;
  const mxY = Math.max(...ys) + margin_mm;
  const W = Math.max(mxX - mnX, 20);
  const H = Math.max(mxY - mnY, 20);

  const tx = (x) => x - mnX;
  const ty = (y) => y - mnY;

  const d = "M " + pts.map(p => `${tx(p[0]).toFixed(2)} ${ty(p[1]).toFixed(2)}`).join(" L ");
  const startPt = pts[0];
  const endPt = pts[pts.length - 1];
  const isClosed = (Math.abs(startPt[0] - endPt[0]) < 0.01 && Math.abs(startPt[1] - endPt[1]) < 0.01);

  // 굽힘 라벨 + 시작/끝 표시
  let labelMarkers = "";
  labels.forEach((lb, idx) => {
    const bx = tx(lb.labelX), by = ty(lb.labelY);
    labelMarkers += `<circle cx="${bx.toFixed(2)}" cy="${by.toFixed(2)}" r="1.5" fill="#c0392b"/>`;
    labelMarkers += `<text x="${(bx + 3).toFixed(2)}" y="${(by - 2).toFixed(2)}" font-family="sans-serif" font-size="3.5" font-weight="bold" fill="#c0392b">굽힘${idx + 1}</text>`;
  });

  let startMarker = "";
  if (isClosed) {
    startMarker = `<circle cx="${tx(startPt[0]).toFixed(2)}" cy="${ty(startPt[1]).toFixed(2)}" r="1.5" fill="#c0392b"/>`;
    startMarker += `<text x="${(tx(startPt[0]) + 4).toFixed(2)}" y="${(ty(startPt[1]) - 3).toFixed(2)}" font-family="sans-serif" font-size="4" font-weight="bold" fill="#27ae60">시작/끝</text>`;
  } else {
    startMarker = `<circle cx="${tx(startPt[0]).toFixed(2)}" cy="${ty(startPt[1]).toFixed(2)}" r="1.5" fill="#c0392b"/>`;
    startMarker += `<text x="${(tx(startPt[0]) + 4).toFixed(2)}" y="${(ty(startPt[1]) - 3).toFixed(2)}" font-family="sans-serif" font-size="3.5" font-weight="bold" fill="#27ae60">시작</text>`;
    startMarker += `<circle cx="${tx(endPt[0]).toFixed(2)}" cy="${ty(endPt[1]).toFixed(2)}" r="1.5" fill="#1a5fb4"/>`;
    startMarker += `<text x="${(tx(endPt[0]) + 4).toFixed(2)}" y="${(ty(endPt[1]) + 6).toFixed(2)}" font-family="sans-serif" font-size="4" fill="#555">끝</text>`;
  }

  // 10mm 막대
  const scaleBarX = margin_mm;
  const scaleBarY = H - margin_mm - 2;
  const scaleBar = `
    <line x1="${scaleBarX.toFixed(1)}" y1="${scaleBarY.toFixed(1)}" x2="${(scaleBarX + 10).toFixed(1)}" y2="${scaleBarY.toFixed(1)}" stroke="#333" stroke-width="0.5"/>
    <line x1="${scaleBarX.toFixed(1)}" y1="${(scaleBarY - 2).toFixed(1)}" x2="${scaleBarX.toFixed(1)}" y2="${(scaleBarY + 2).toFixed(1)}" stroke="#333" stroke-width="0.5"/>
    <line x1="${(scaleBarX + 10).toFixed(1)}" y1="${(scaleBarY - 2).toFixed(1)}" x2="${(scaleBarX + 10).toFixed(1)}" y2="${(scaleBarY + 2).toFixed(1)}" stroke="#333" stroke-width="0.5"/>
    <text x="${(scaleBarX + 1).toFixed(1)}" y="${(scaleBarY - 4).toFixed(1)}" font-family="sans-serif" font-size="3.5" fill="#333">10 mm</text>`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(1)} ${H.toFixed(1)}" width="360" height="auto" style="max-width:360px;display:block;margin:0 auto;background:#fafafa;border:1px solid #e5e7eb;border-radius:6px;">
  <rect x="0" y="0" width="${W.toFixed(1)}" height="${H.toFixed(1)}" fill="#fafafa"/>
  <!-- 철사 중심선 (굵은 파란 선) -->
  <path d="${d}" fill="none" stroke="#1a5fb4" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
  <!-- 굽힘 위치 라벨 -->
  ${labelMarkers}
  <!-- 시작/끝 -->
  ${startMarker}
  <!-- 10mm 확인 막대 -->
  ${scaleBar}
</svg>`;
}
function genSvgScale1to1(segments, straight, geometry, margin_mm = 12) {
  // 1:1 실제 크기 SVG (1mm = 1단위)
  // 시작 방향 90°(위쪽) → y 감소(SVG에서 위)로 가도록 sin 부호 반전 적용
  const rho = geometry.rho;
  const pts = [[0.0, 0.0]];
  let direction = START_DIRECTION;
  const labels = [];  // 굽힘 라벨 (SVG 요소 문자열)

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.kind === "bend") {
      const sg = seg.angle >= 0 ? 1 : -1;
      const h = direction * Math.PI / 180.0;
      const lastX = pts[pts.length - 1][0];
      const lastY = pts[pts.length - 1][1];
      const cx = lastX - sg * rho * Math.sin(h);
      const cy = lastY - sg * rho * Math.cos(h);
      const f0 = direction - 90 * sg;
      const fEnd = f0 + seg.angle;
      const nArc = 20;
      const arcPts = [];
      for (let k = 1; k <= nArc; k++) {
        const f = f0 + (fEnd - f0) * k / nArc;
        arcPts.push([cx + rho * Math.cos(f * Math.PI / 180.0), cy - rho * Math.sin(f * Math.PI / 180.0)]);
      }
      pts.push(...arcPts);
      direction += seg.angle;
      // 굽힘 라벨 점 (호 중간 각도)
      const fm = f0 + seg.angle / 2;
      const labelX = cx + (rho + 8) * Math.cos(fm * Math.PI / 180.0);
      const labelY = cy - (rho + 8) * Math.sin(fm * Math.PI / 180.0);
      // SVG 좌표 변환 전에 labels에 원본 좌표 저장 (range 계산에 사용)
      labels.push({ labelX, labelY, idx: labels.length });
    }
    if (seg.kind === "straight") {
      const s = straight[i];
      if (s === null || s <= 0) {
        pts.push(pts[pts.length - 1]);
      } else {
        const rad = direction * Math.PI / 180.0;
        pts.push([
          pts[pts.length - 1][0] + Math.cos(rad) * s,
          pts[pts.length - 1][1] - Math.sin(rad) * s,
        ]);
      }
    }
  }

  // 범위 계산 (경로 점 + 라벨 점 포함)
  const xs = pts.map(p => p[0]);
  const ys = pts.map(p => p[1]);
  for (const lb of labels) {
    xs.push(lb.labelX);
    ys.push(lb.labelY);
  }
  const mnX = Math.min(...xs) - margin_mm;
  const mxX = Math.max(...xs) + margin_mm;
  const mnY = Math.min(...ys) - margin_mm;
  const mxY = Math.max(...ys) + margin_mm;
  const W = Math.max(mxX - mnX, 20);
  const H = Math.max(mxY - mnY, 20);

  const tx = (x) => x - mnX;
  const ty = (y) => y - mnY;

  // 중심선 경로
  const d = "M " + pts.map(p => `${tx(p[0]).toFixed(2)} ${ty(p[1]).toFixed(2)}`).join(" L ");

  const startPt = pts[0];
  const endPt = pts[pts.length - 1];
  const isClosed = (Math.abs(startPt[0] - endPt[0]) < 0.01 && Math.abs(startPt[1] - endPt[1]) < 0.01);

  // 굽힘 라벨 SVG 요소 (tx, ty 적용)
  let labelMarkers = "";
  for (const lb of labels) {
    const bx = tx(lb.labelX);
    const by = ty(lb.labelY);
    labelMarkers += `<circle cx="${bx.toFixed(2)}" cy="${by.toFixed(2)}" r="1" fill="#c0392b"/>`;
    labelMarkers += `<text x="${(bx + 2).toFixed(2)}" y="${(by - 2).toFixed(2)}" font-family="sans-serif" font-size="3" font-weight="bold" fill="#c0392b">굽힘${lb.idx + 1}</text>`;
  }

  // 10mm 확인 막대 (왼쪽 하단)
  const scaleBarX = margin_mm;
  const scaleBarY = H - 2;
  const scaleBar = `
    <line x1="${scaleBarX.toFixed(1)}" y1="${scaleBarY.toFixed(1)}" x2="${(scaleBarX + 10).toFixed(1)}" y2="${scaleBarY.toFixed(1)}" stroke="#333" stroke-width="0.4"/>
    <line x1="${scaleBarX.toFixed(1)}" y1="${(scaleBarY - 1.5).toFixed(1)}" x2="${scaleBarX.toFixed(1)}" y2="${(scaleBarY + 1.5).toFixed(1)}" stroke="#333" stroke-width="0.4"/>
    <line x1="${(scaleBarX + 10).toFixed(1)}" y1="${(scaleBarY - 1.5).toFixed(1)}" x2="${(scaleBarX + 10).toFixed(1)}" y2="${(scaleBarY + 1.5).toFixed(1)}" stroke="#333" stroke-width="0.4"/>
    <text x="${(scaleBarX + 1).toFixed(1)}" y="${(scaleBarY - 3).toFixed(1)}" font-family="sans-serif" font-size="3" fill="#333">10 mm</text>`;

  // 시작/끝 점
  let startMarker = "";
  if (isClosed) {
    startMarker = `<circle cx="${tx(startPt[0]).toFixed(1)}" cy="${ty(startPt[1]).toFixed(1)}" r="1" fill="#c0392b"/>`;
    startMarker += `<text x="${(tx(startPt[0]) + 2).toFixed(1)}" y="${(ty(startPt[1]) - 2).toFixed(1)}" font-family="sans-serif" font-size="3" font-weight="bold" fill="#27ae60">시작/끝</text>`;
  } else {
    startMarker = `<circle cx="${tx(startPt[0]).toFixed(1)}" cy="${ty(startPt[1]).toFixed(1)}" r="1" fill="#c0392b"/>`;
    startMarker += `<text x="${(tx(startPt[0]) + 2).toFixed(1)}" y="${(ty(startPt[1]) - 2).toFixed(1)}" font-family="sans-serif" font-size="3" font-weight="bold" fill="#27ae60">시작</text>`;
    startMarker += `<circle cx="${tx(endPt[0]).toFixed(1)}" cy="${ty(endPt[1]).toFixed(1)}" r="1" fill="#1a5fb4"/>`;
    startMarker += `<text x="${(tx(endPt[0]) + 2).toFixed(1)}" y="${(ty(endPt[1]) + 5).toFixed(1)}" font-family="sans-serif" font-size="3" fill="#555">끝</text>`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(1)} ${H.toFixed(1)}" width="${W.toFixed(1)}mm" height="${H.toFixed(1)}mm">
  <rect x="0" y="0" width="${W.toFixed(1)}" height="${H.toFixed(1)}" fill="#fafafa"/>
  <!-- 철사 중심선 (굵은 파란 선) -->
  <path d="${d}" fill="none" stroke="#1a5fb4" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round"/>
  <!-- 굽힘 위치 (빨간 점 + 번호) -->
  ${labelMarkers}
  <!-- 시작/끝 점 -->
  ${startMarker}
  <!-- 10mm 확인 막대 -->
  ${scaleBar}
</svg>`;
}

// ===========================================================================
// 철사 위 표시 SVG (펴진 철사, 실제 크기)
// ===========================================================================
function generateWireAboveSvg(segments, geometry, totalFeed, margin_mm = 15) {
  // 펴진 철사를 실제 크기 가로선으로 표시
  // 철사선 y=12mm, 눈금 10mm마다, 굽힘 위치 빨간 세로선+번호, 오른쪽 위 절단길이/직경
  const wireY = 12;
  const totalLen = totalFeed || 0;
  const rightMargin = 20;
  const W = Math.max(totalLen + margin_mm + rightMargin, 40);
  const H = 30;

  // 굽힘 위치 = 해당 굽힘 직전의 누적 피드 길이
  const bendPositions = [];
  let cumulativeFeed = 0;
  for (let i = 0; i < segments.length; i++) {
    if (segments[i].kind === "straight") {
      cumulativeFeed += geometry.feeds[i] || 0;
    } else {
      bendPositions.push(cumulativeFeed);
    }
  }

  let svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(1)} ${H.toFixed(1)}" width="${W.toFixed(1)}mm" height="${H.toFixed(1)}mm">
  <rect x="0" y="0" width="${W.toFixed(1)}" height="${H.toFixed(1)}" fill="#fafafa"/>
  <!-- 철사선 (실제 크기 파란 선) -->
  <line x1="${margin_mm.toFixed(1)}" y1="${wireY.toFixed(1)}" x2="${(W - rightMargin).toFixed(1)}" y2="${wireY.toFixed(1)}" stroke="#1a5fb4" stroke-width="0.8"/>
  <!-- 10mm 눈금 + 숫자 -->
`;

  for (let x = 0; x <= totalLen + 0.01; x += 10) {
    const sx = margin_mm + x;
    svg += `
    <line x1="${sx.toFixed(1)}" y1="${(wireY - 1.5).toFixed(1)}" x2="${sx.toFixed(1)}" y2="${(wireY + 1.5).toFixed(1)}" stroke="#333" stroke-width="0.4"/>
    <text x="${(sx + 2).toFixed(1)}" y="${(wireY + 6).toFixed(1)}" font-family="sans-serif" font-size="2.5" fill="#333">${Math.round(x)}</text>`;
  }

  // 굽힘 위치: 빨간 세로선 + 번호
  bendPositions.forEach((pos, idx) => {
    const sx = margin_mm + pos;
    svg += `
    <line x1="${sx.toFixed(1)}" y1="${(wireY - 1.5).toFixed(1)}" x2="${sx.toFixed(1)}" y2="${(wireY + 1.5).toFixed(1)}" stroke="#c0392b" stroke-width="0.4"/>
    <text x="${sx.toFixed(1)}" y="${(wireY - 5).toFixed(1)}" font-family="sans-serif" font-size="3" font-weight="bold" fill="#c0392b" text-anchor="middle">${idx + 1}</text>`;
  });

  // 오른쪽 위: 절단 길이, 직경
  const dia = geometry.diameter != null ? geometry.diameter.toFixed(1) : "?";
  svg += `
  <text x="${(W - rightMargin).toFixed(1)}" y="6" font-family="sans-serif" font-size="3" fill="#555" text-anchor="end">절단 ${totalFeed.toFixed(1)}mm, 직경 ${dia}mm</text>`;

  svg += `
</svg>`;
  return svg;
}


function generateCommands(segments, geometry) {
  const cmds = [];
  let bp = 0;
  for (const seg of segments) {
    if (seg.kind === "straight") {
      cmds.push(`FEED ${geometry.feeds[cmds.length].toFixed(1)}`);
    }
    if (seg.kind === "bend") {
      const cmdAngle = geometry.bends[bp].cmdAngle;
      const sign = cmdAngle >= 0 ? "+" : "";
      cmds.push(`BEND ${sign}${cmdAngle.toFixed(1)}`);
      bp++;
    }
  }
  return cmds;
}

// ===========================================================================
// 구간 표
// ===========================================================================

function generateTable(segments, geometry) {
  const rows = [];
  let bp = 0;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.kind === "straight") {
      rows.push({
        seg: String(i + 1),
        type: "직선",
        dim: seg.length.toFixed(1),
        straightLen: geometry.straight[i] !== null ? geometry.straight[i].toFixed(2) : "-",
        feedLen: geometry.feeds[i] !== null ? geometry.feeds[i].toFixed(2) : "-",
        targetAngle: "-",
        cmdAngle: "-",
        arcLen: "-",
      });
    }
    if (seg.kind === "bend") {
      const br = geometry.bends[bp];
      rows.push({
        seg: `굽힘${bp + 1}`,
        type: "굽힘",
        dim: "-",
        straightLen: "-",
        feedLen: "-",
        targetAngle: `${br.angle >= 0 ? "+" : ""}${br.angle.toFixed(1)}`,
        cmdAngle: `${br.cmdAngle >= 0 ? "+" : ""}${br.cmdAngle.toFixed(1)}`,
        arcLen: br.arc.toFixed(2),
      });
      bp++;
    }
  }
  return rows;
}

// ===========================================================================
// 작업지시서 텍스트
// ===========================================================================

function generateWorkSheet(label, material, diameter, pinRadius, k, kFound, segments, geometry, totalFeed) {
  const date = new Date().toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" });
  const kSource = kFound ? "스프링백 표" : "스프링백 표(추정) — 기본값 1.08 사용";
  const lines = [];
  lines.push(`=== 와이어 벤딩 작업지시서 ===`);
  lines.push(`날짜: ${date}`);
  lines.push(`형상: ${label}`);
  lines.push(`재질: ${material}`);
  lines.push(`직경: ${diameter.toFixed(1)}mm`);
  lines.push(`핀 반경: ${pinRadius.toFixed(1)}mm`);
  lines.push(`중립 반경 ρ: ${geometry.rho.toFixed(3)}mm`);
  lines.push(`스프링백 계수 k: ${k.toFixed(4)} (${kSource})`);
  lines.push(`총 피드 길이: ${totalFeed.toFixed(2)}mm`);
  lines.push(`---`);
  lines.push(`[시작 전 확인]`);
  lines.push(`  □ 와이어 재질·직경이 맞는가?`);
  lines.push(`  □ 굽힘 핀 반경이 ${pinRadius.toFixed(1)}mm인가?`);
  lines.push(`  □ 1:1 도안을 100% 크기로 인쇄했는가?`);
  lines.push(`  □ 각도 측정 도구를 준비했는가? (실측 보정용)`);
  lines.push(`---`);
  lines.push(`[굽힘 단계별]`);
  lines.push(`| 단계 | 표시 위치(mm) | 목표 각도 | 명령 각도 | 방향 | 비고 |`);
  lines.push(`|------|--------------|-----------|-----------|------|------|\n`);

  let pos = 0;
  let step = 0;
  let bp = 0;
  for (const seg of segments) {
    if (seg.kind === "straight") {
      const len = geometry.straight[step] !== null ? geometry.straight[step] : 0;
      const feed = geometry.feeds[step] !== null ? geometry.feeds[step] : 0;
      pos += len;
      lines.push(`| ${step+1} | ${pos.toFixed(1)} (직선 ${seg.length.toFixed(1)}mm) | - | ${feed.toFixed(1)} | - | 철사 ${(pos + 5).toFixed(1)}mm 지점 표시 |`);
      step++;
    }
    if (seg.kind === "bend") {
      const br = geometry.bends[bp];
      const dirText = br.angle > 0 ? "← 왼쪽(반시계)" : "→ 오른쪽(시계)";
      lines.push(`| 굽힘${bp+1} | 직전 직선 끝 | ${br.angle >= 0 ? "+" : ""}${br.angle.toFixed(1)}° | ${br.cmdAngle >= 0 ? "+" : ""}${br.cmdAngle.toFixed(1)}° | ${dirText} | 실측 각도 기록: ____° |`);
      bp++;
    }
  }

  lines.push(`---`);
  lines.push(`[실측 보정 기록]`);
  lines.push(`| 굽힘 | 목표 각도 | 실측 각도 | 새 k |`);
  lines.push(`|------|-----------|-----------|------|\n`);
  for (let b = 0; b < geometry.bends.length; b++) {
    lines.push(`| 굽힘${b+1} | ${geometry.bends[b].angle >= 0 ? "+" : ""}${geometry.bends[b].angle.toFixed(1)}° | ____° | ____ |`);
  }
  lines.push(`\n※ 실측 각도를 재서 입력하면 k가 자동 계산됩니다. (브라우저에 저장됨)`);

  return lines.join("\n");
}

// ===========================================================================
// 아두이노 스케치 템플릿
// ===========================================================================

function generateSketch(commands, stepsPerMm, stepsPerDeg, feederPin, benderPin) {
  const feederPinStr = feederPin || 2;
  const benderPinStr = benderPin || 3;

  const lines = [];
  lines.push(`// bending-copilot 자동 생성 스케치`);
  lines.push(`// https://bending-copilot.vercel.app`);
  lines.push(``);
  lines.push(`#include <Servo.h>`);
  lines.push(``);
  lines.push(`// === 기계 설정 (브라우저에서 수정) ===`);
  lines.push(`const int STEPS_PER_MM = ${stepsPerMm || 80};    // 스텝모터 스텝/mm`);
  lines.push(`const int STEPS_PER_DEG = ${stepsPerDeg || 3};     // 벤더 스텝/도`);
  lines.push(`const int FEEDER_PIN = ${feederPinStr};            // 피더 스텝모터 드라이버 핀`);
  lines.push(`const int BENDER_PIN = ${benderPinStr};            // 벤더 스텝모터 드라이버 핀`);
  lines.push(`const int SERVO_PIN = 9;                           // 벤더 서보(있을 경우)`);
  lines.push(``);
  lines.push(`// === 굽힘 명령 (계산 결과) ===`);
  // FEED/BEND 명령을 배열로
  const feedVals = [];
  const bendVals = [];
  for (const cmd of commands) {
    if (cmd.startsWith("FEED")) feedVals.push(parseFloat(cmd.split(" ")[1]));
    if (cmd.startsWith("BEND")) bendVals.push(parseFloat(cmd.split(" ")[1]));
  }
  lines.push(`const float FEED[] = { ${feedVals.join(", ")} };      // 피드 길이(mm)`);
  lines.push(`const float BEND[] = { ${bendVals.join(", ")} };      // 굽힘 명령 각도(도, 스프링백 보정됨)`);
  lines.push(`const int NUM_STEPS = ${feedVals.length + bendVals.length};`);
  lines.push(``);
  lines.push(`// === 설정 ===`);
  lines.push(`#define STEPPER_DELAY_US 200   // 스텝 간 delay (μs)`);
  lines.push(``);
  lines.push(`void step(int pin, int count) {`);
  lines.push(`  for (int i = 0; i < abs(count); i++) {`);
  lines.push(`    digitalWrite(pin, HIGH);`);
  lines.push(`    delayMicroseconds(STEPPER_DELAY_US);`);
  lines.push(`    digitalWrite(pin, LOW);`);
  lines.push(`    delayMicroseconds(STEPPER_DELAY_US);`);
  lines.push(`  }`);
  lines.push(`}`);
  lines.push(``);
  lines.push(`void setSpeed(int pin, int stepsPerUnit, float value, bool forward) {`);
  lines.push(`  int steps = (int)(value * stepsPerUnit);`);
  lines.push(`  if (!forward) steps = -steps;`);
  lines.push(`  step(pin, steps);`);
  lines.push(`}`);
  lines.push(``);
  lines.push(`void setup() {`);
  lines.push(`  Serial.begin(115200);`);
  lines.push(`  pinMode(FEEDER_PIN, OUTPUT);`);
  lines.push(`  pinMode(BENDER_PIN, OUTPUT);`);
  lines.push(`  Serial.println("벤딩 시작");`);
  lines.push(`}`);
  lines.push(``);
  lines.push(`void loop() {`);
  lines.push(`  // 명령 실행`);
  lines.push(`  int feedIdx = 0;`);
  lines.push(`  int bendIdx = 0;`);
  lines.push(`  // 첫 직선은 FEED만`);
  lines.push(`  // ... (순서에 따라 FEED/BEND 교차 실행)`);
  lines.push(`  // 실제 순서와 핀 배정은 기계 구성에 맞춰 수정하세요.`);
  lines.push(`  Serial.println("굽힘 완료. 아두이노 정지.");`);
  lines.push(`  while(1);  // 멈춤`);
  lines.push(`}`);
  lines.push(``);
  lines.push(`/*`);
  lines.push(`  [업로드 방법]`);
  lines.push(`  1. 아두이노 IDE에서 이 스케치를 연다.`);
  lines.push(`  2. 도구 → 보드 → 자신의 아두이노 보드를 선택.`);
  lines.push(`  3. 도구 → 포트 → 연결된 포트를 선택.`);
  lines.push(`  4. 업로드 버튼 클릭.`);
  lines.push(`  5. 기계에 와이어를 장착하고, 피더/벤더 핀이 올바른지 확인.`);
  lines.push(`*/`);

  return lines.join("\n");
}

// ===========================================================================
// 공개 API
// ===========================================================================

function calculate(ad) {
  // ad = { text, segments, material, diameter, pinRadius, startDirection }
  const text = (ad.text || "").trim();
  let segments = null;
  let label = "";

  // 1. 자연어에서 형상 해석 (백업/재확인용)
  let info = {};
  if (text) {
    info = parseShapeText(text);
    if (info.shape && info.width && info.height) {
      const result = shapeToSegments(info);
      if (result) {
        segments = result.segments;
        label = result.label;
      }
    } else {
      console.log('[DEBUG] shape/width/height 미흡: shape=' + info.shape + ', width=' + info.width + ', height=' + info.height);
    }
  }

  // 2. 구간 목록 직접 입력 (문자열 또는 이미 파싱된 구간 배열)
  if (!segments && ad.segments) {
    // ad.segments가 이미 [{kind, length|angle}, ...] 형태의 배열이면 직접 사용
    if (Array.isArray(ad.segments) && ad.segments.length && ad.segments[0].kind) {
      segments = ad.segments.slice();
      const bends = segments.filter(s => s.kind === "bend").length;
      const total = segments.reduce((a, s) => a + (s.kind === "straight" ? s.length : 0), 0);
      label = `${bends}개 굽힘, 총 직선 ${round2(total)}mm`;
    } else if (typeof ad.segments === "string") {
      const result = parseSegmentsList(ad.segments);
      if (result.segments) {
        segments = result.segments;
        label = result.label;
      } else if (result.error) {
        return { status: "error", message: result.error };
      }
    }
  }

  // 3. 자연어에서 구간 목록도 파싱 시도 (해석하기 결과가 없을 때)
  if (!segments && text) {
    const result = parseSegmentsList(text);
    if (result.segments) {
      segments = result.segments;
      label = result.label;
    }
  }

  const material = ad.material || info.material || "";
  const diameter = ad.diameter !== undefined ? ad.diameter : (info.diameter || null);
  const pinRadius = ad.pinRadius !== undefined ? ad.pinRadius : null;
  const startDirection = ad.startDirection !== undefined ? ad.startDirection : START_DIRECTION;

  // 빠진 파라미터 체크
  const missing = [];
  if (!material) missing.push("재질 (예: 강선, 스테인리스, 니틴올)");
  if (diameter === null || diameter === undefined) missing.push("직경 (예: 1mm)");
  if (pinRadius === null || pinRadius === undefined) missing.push("핀 반경 (예: 5mm)");
  if (!segments) missing.push("형상 또는 구간 목록 (예: 'ㄷ자 가로40 세로25' 또는 '25,90,40,-90,25')");

  if (missing.length) {
    return { status: "missing", missing, message: "다음 값이 필요합니다: " + missing.join(", ") };
  }

  const kResult = lookupK(material, diameter, pinRadius);
  const geom = computeGeometry(segments, pinRadius, diameter, kResult.k);
  const { warnings, suggestions } = checkWarnings(segments, geom.straight, geom);

  const commands = generateCommands(segments, geom);
  const table = generateTable(segments, geom);

  return {
    status: "ok",
    label,
    material,
    diameter,
    pinRadius,
    startDirection,
    rho: Math.round(geom.rho * 1000) / 1000,
    k: kResult.k,
    kFound: kResult.found,
    kSource: kResult.source || "",
    storedK: kResult.stored || false,
    kNote: kResult.found ? "" : `재질·직경 조합('${material}', ${diameter}mm)이 springback 표에 없어 강선 기본값 ${DEFAULT_K}을 사용함`,
    commands,
    table,
    warnings,
    suggestions,
    totalFeed: geom.totalFeed,
    // SVG용 원시 데이터도 함께 반환
    _segments: segments,
    _straight: geom.straight,
    _geometry: geom,
  };
}

function calculateWithSvg(ad) {
  const result = calculate(ad);
  if (result.status !== "ok") return result;

  const svgPreview = genSvgPreview(result._segments, result._straight, result._geometry);
  const svgScale1to1 = genSvgScale1to1(result._segments, result._straight, result._geometry);
  const wireAboveSvg = generateWireAboveSvg(result._segments, result._geometry, result.totalFeed);

  // 각 굽힘의 표시 위치 (수작업용 카드용)
  const bendPositions = [];
  let cumulativeFeed = 0;
  for (let i = 0; i < result._segments.length; i++) {
    const seg = result._segments[i];
    if (seg.kind === "straight") {
      cumulativeFeed += result._geometry.feeds[i] || 0;
    } else {
      bendPositions.push({ idx: bendPositions.length, position: cumulativeFeed });
    }
  }

  return {
    ...result,
    svgPreview,
    svgScale1to1,
    wireAboveSvg,
    bendPositions,
  };
}

// 테스트용: bend_calc.py와 비교
function testCompare(inputs, pythonResultJson) {
  // pythonResultJson: 파이썬 run()의 JSON 문자열
  const jsResult = calculate(inputs);
  const py = JSON.parse(pythonResultJson);

  const diffs = [];
  const checkFields = ["totalFeed", "rho", "commands"];

  for (const f of checkFields) {
    const jv = jsResult[f];
    const pv = py[f];
    if (JSON.stringify(jv) !== JSON.stringify(pv)) {
      diffs.push({ field: f, js: jv, py: pv });
    }
  }

  // commands는 순서/값이 같아야 함
  if (jsResult.commands.length !== py.commands.length) {
    diffs.push({ field: "commands.length", js: jsResult.commands.length, py: py.commands.length });
  } else {
    for (let i = 0; i < jsResult.commands.length; i++) {
      if (jsResult.commands[i] !== py.commands[i]) {
        diffs.push({ field: `commands[${i}]`, js: jsResult.commands[i], py: py.commands[i] });
      }
    }
  }

  return {
    match: diffs.length === 0,
    diffs,
    js: jsResult,
    py: py,
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { calculate, calculateWithSvg, testCompare, lookupK, computeGeometry, checkWarnings };
}

// 브라우저에서도 사용할 수 있도록 전역으로 노출
if (typeof window !== "undefined") {
  window.calculate = calculate;
  window.calculateWithSvg = calculateWithSvg;
  window.lookupK = lookupK;
  window.computeGeometry = computeGeometry;
  window.checkWarnings = checkWarnings;
  window.genSvgPreview = genSvgPreview;
  window.genSvgScale1to1 = genSvgScale1to1;
}
