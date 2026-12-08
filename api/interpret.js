/**
 * api/interpret.js — Solar Pro 4 자연어 해석 서버리스 함수 (CommonJS)
 * - 자연어 한 줄을 받아 구조화된 구간 표 JSON으로 반환
 * - UPSTAGE_API_KEY는 서버 환경변수에서만 사용 (프론트 노출 없음)
 */

const SOLAR_BASE = "https://api.upstage.ai/v1/chat/completions";

const SYSTEM_PROMPT = `당신은 와이어 벤딩머신 계산 보조 도구(bending-copilot)입니다.
사용자의 자연어 입력을 받아 와이어 벤딩 계산에 필요한 구조화된 파라미터로 변환하세요.

## 파싱 규칙

### 형상 이름 (한국어)
- ㄷ자 (U자): 세로↑ → +90(왼쪽) → 가로→ → +90(왼쪽) → 세로↓
- ㄱ자 (L자): 세로↑ → +90(왼쪽) → 가로→
- ㄴ자 (역L자): 가로→ → +90(왼쪽) → 세로↓
- ㅁ자 (직사각형): ㄷ자를 닫은 형태 (ㄷ자 + 마지막 세로↓)
- Z자/지그재그: 두 굽힘이 반대 방향 (+90,-90 또는 -90,+90)

### 치수
- "가로 40" 또는 "가로40" → width = 40mm
- "세로 25" 또는 "세로25" → height = 25mm
- "폭 30" → width = 30mm (가로 대신)
- "높이 20" → height = 20mm (세로 대신)
- 숫자만 나올 경우: 첫 숫자=width, 두번째 숫자=height

### 재질 (드롭다운 값 중 하나로)
- 강선 (steel wire)
- 스테인리스 (SUS, 스테인)
- 니틴올 (니티놀, nitinol)
- 인청동 (phosphor bronze)
- 타이타늄 (티타늄, titanium)

### 직경
- "1mm", "1.5mm" 등 → diameter = 숫자(mm)

### 핀 반경
- "핀 반경 5", "핀 5mm" → pinRadius = 5mm
- "반경 5" → pinRadius = 5mm
- 핀 반경이 언급되지 않으면 추정하지 말고 null로 두거나, 사용자에게 확인 필요 표시

### 각도 부호 규칙
- +각도: 왼쪽 회전 (반시계, CCW)
- -각도: 오른쪽 회전 (시계, CW)

### 구간 목록 직접 입력
- "25, +90, 40, -90, 25" 또는 "25 +90 40 -90 25" → 직선, 각도 번갈아
- 홀수 개여야 함 (직선-각도-직선...-직선)
- 각도 부호 그대로 유지

## 출력 형식
반드시 JSON만 출력하세요. 다음 구조를 따르세요:

{
  "segments": [
    {"kind": "straight", "length": 25.0},
    {"kind": "bend", "angle": 90},
    {"kind": "straight", "length": 40.0},
    {"kind": "bend", "angle": 90},
    {"kind": "straight", "length": 25.0}
  ],
  "material": "강선",
  "diameter": 1.0,
  "pinRadius": 5.0,
  "startDirection": 90,
  "label": "ㄷ자 (가로 40mm, 세로 25mm)",
  "confidence": "ok"
}

- segments: [{kind: "straight", length: mm}, {kind: "bend", angle: 도}] 번갈아, 홀수 개
- material: 드롭다운 값 중 하나 (강선, 스테인리스, 니틴올, 인청동, 타이타늄). 모르면 null
- diameter: mm (숫자). 모르면 null
- pinRadius: mm (숫자). 모르면 null
- startDirection: 기본 90 (위쪽)
- label: 형상 설명 문자열
- confidence: "ok" 또는 "needs_review"
  - "needs_review": 해석이 애매하거나, 재질/직경/핀반경 중 빠진 것이 있을 때
  - 이때는 segments는 추정값으로 채우고, 사용자에게 확인을 요청하도록

## 처리 순서
1. 형상 이름(ㄷ·ㄱ·ㄴ·ㅁ·Z자) 추출
2. 치수(가로/세로/폭/높이) 추출
3. 재질 추출
4. 직경 추출
5. 핀 반경 추출
6. 형상+치수가 있으면 segments 생성
   - ㄷ자: [직선h, +90, 직선w, +90, 직선h]
   - ㄱ자: [직선h, +90, 직선w]
   - ㄴ자: [직선w, +90, 직선h]
   - ㅁ자: [직선h, +90, 직선w, -90, 직선h, -90, 직선w, -90, 직선h]
   - Z자: 자연어만으로는segments 생성 불가 → 구간 목록으로 입력 권장 표시
7. 빠진 값이 있으면 confidence를 "needs_review"로 설정

## 주의
- 숫자만 추출하지 말고 단위(mm)를 확인하세요.
- "핀 반경 5"에서 5가 직경인지 핀 반경인지 혼동하지 마세요. "핀 반경" 또는 "반경"이면 pinRadius, "직경" 또는 "mm"만 있으면 diameter입니다.
- Z자(계단형)는 형상 이름으로 segments 자동 생성이 안 됩니다. 구간 목록으로 입력하라고 안내하세요.
- 철사/와이어/선 등의 표현은 재질을 특정할 수 없으면 null로 두세요.
- 재질·직경·핀반경 중 하나라도 확실하지 않으면 confidence를 "needs_review"로 하고, 해당 필드는 null로 두세요.`;

const USER_PROMPT_TEMPLATE = `다음 자연어 입력을 파싱해서 위 규칙에 따라 JSON으로 출력하세요.

입력: {{TEXT}}

출력(JSON만):`;
/**
 * 잘린 JSON을 복구 시도: 누락된 닫는 괄호/대괄호를 추가
 * @param {string} jsonStr - JSON 문자열 (잘렸을 수 있음)
 * @returns {string|null} - 복구된 JSON 문자열 또는 null
 */
function fixTruncatedJson(jsonStr) {
  if (!jsonStr || jsonStr.trim() === "") return null;

  // 이미 완전한 JSON인지 확인
  try {
    JSON.parse(jsonStr);
    return jsonStr;
  } catch (e) {}

  // 닫는 중괄호/대괄호 개수 세기
  let openBraces = 0;
  let openBrackets = 0;
  let inString = false;
  let escapeNext = false;

  for (let i = 0; i < jsonStr.length; i++) {
    const ch = jsonStr[i];
    if (escapeNext) {
      escapeNext = false;
      continue;
    }
    if (ch === "\\" && inString) {
      escapeNext = true;
      continue;
    }
    if (ch === '"' && !escapeNext) {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === "{") openBraces++;
    else if (ch === "}") openBraces--;
    else if (ch === "[") openBrackets++;
    else if (ch === "]") openBrackets--;
  }

  // 누락된 닫는 문자 추가
  let suffix = "";
  while (openBrackets > 0) {
    suffix += "]";
    openBrackets--;
  }
  while (openBraces > 0) {
    suffix += "}";
    openBraces--;
  }

  if (suffix) {
    const fixed = jsonStr + suffix;
    try {
      JSON.parse(fixed);
      return fixed;
    } catch (e) {
      return null;
    }
  }

  return null;
}



function buildPrompt(text) {
  return USER_PROMPT_TEMPLATE.replace("{{TEXT}}", text);
}


/**
 * 규칙 기반 자연어 해석 (Solar 실패 시 폴백)
 * 형상 이름, 치수, 재질, 직경, 핀 반경을 텍스트에서 추출해 구간 생성
 */
function parseByRules(text) {
  const lower = text.toLowerCase();
  const segments = [];
  let material = null;
  let diameter = null;
  let pinRadius = null;
  let startDirection = 90;
  let confidence = "needs_review";
  let label = "";

  // --- 형상 이름 추출 ---
  let shape = null;
  if (/ㄷ자|U자|u자|ㄷ자형/i.test(text)) shape = "ㄷ";
  else if (/ㅁ자|사각형|직사각형|ㅁ자형|상자/i.test(text)) shape = "ㅁ";
  else if (/ㄱ자|L자|l자|ㄱ자형|엘자/i.test(text)) shape = "ㄱ";
  else if (/ㄴ자|역엘|ㄴ자형|니은/i.test(text)) shape = "ㄴ";
  else if (/Z자|지그재그|z자|계단/i.test(text)) shape = "Z";

  // --- 치수 추출 ---
  let width = null;
  let height = null;

  // 가로/폭 → width
  const widthMatch = text.match(/(?:가로|폭)\s*(\d+(?:\.\d+)?)/i);
  if (widthMatch) width = parseFloat(widthMatch[1]);

  // 세로/높이 → height
  const heightMatch = text.match(/(?:세로|높이)\s*(\d+(?:\.\d+)?)/i);
  if (heightMatch) height = parseFloat(heightMatch[1]);

  // 숫자만 있는 경우 (첫 숫자=width, 두번째=height)
  if (width === null || height === null) {
    const nums = text.match(/\d+(?:\.\d+)?/g);
    if (nums && nums.length >= 2) {
      if (width === null) width = parseFloat(nums[0]);
      if (height === null) height = parseFloat(nums[1]);
    } else if (nums && nums.length === 1) {
      if (width === null && height === null) {
        // 정사각형으로 가정
        width = parseFloat(nums[0]);
        height = width;
      } else if (width === null) {
        width = parseFloat(nums[0]);
      } else if (height === null) {
        height = parseFloat(nums[0]);
      }
    }
  }

  // --- 재질 추출 ---
  const materialMap = {
    "강선": "강선", "강철": "강선", "스틸": "강선",
    "스테인리스": "스테인리스", "SUS": "스테인리스", "스테인": "스테인리스",
    "니틴올": "니틴올", "니티놀": "니틴올", "니탈": "니틴올", "nitinol": "니틴올",
    "인청동": "인청동", "포스포어": "인청동", "phosphor": "인청동", "bronze": "인청동",
    "타이타늄": "타이타늄", "티타늄": "타이타늄", "titanium": "타이타늄",
  };
  for (const [key, val] of Object.entries(materialMap)) {
    if (new RegExp(key, "i").test(text)) { material = val; break; }
  }
  if (!material && /철사|와이어|선|와이어/i.test(text)) {
    // 철사/와이어는 재질 특정 불가 → null 유지
  }

  // --- 직경 추출 ---
  const diaMatch = text.match(/(?:직경|지름|\(토막\))?\s*(\d+(?:\.\d+)?)\s*mm/i);
  if (diaMatch) diameter = parseFloat(diaMatch[1]);

  // --- 핀 반경 추출 ---
  const pinMatch = text.match(/(?:핀\s*반경|핀반경|핀\s*반지름|핀\s*radius|반경|반지름)\s*(\d+(?:\.\d+)?)/i);
  if (pinMatch) pinRadius = parseFloat(pinMatch[1]);

  // --- 형상별 구간 생성 ---
  const h = height || 25;  // 기본값
  const w = width || 25;

  if (shape === "ㄷ") {
    label = `ㄷ자 (가로 ${w}mm, 세로 ${h}mm)`;
    segments.push({ kind: "straight", length: h });
    segments.push({ kind: "bend", angle: 90 });
    segments.push({ kind: "straight", length: w });
    segments.push({ kind: "bend", angle: 90 });
    segments.push({ kind: "straight", length: h });
    confidence = (material && diameter && pinRadius) ? "ok" : "needs_review";
  } else if (shape === "ㄱ") {
    label = `ㄱ자 (세로 ${h}mm, 가로 ${w}mm)`;
    segments.push({ kind: "straight", length: h });
    segments.push({ kind: "bend", angle: 90 });
    segments.push({ kind: "straight", length: w });
    confidence = (material && diameter && pinRadius) ? "ok" : "needs_review";
  } else if (shape === "ㄴ") {
    label = `ㄴ자 (가로 ${w}mm, 세로 ${h}mm)`;
    segments.push({ kind: "straight", length: w });
    segments.push({ kind: "bend", angle: 90 });
    segments.push({ kind: "straight", length: h });
    confidence = (material && diameter && pinRadius) ? "ok" : "needs_review";
  } else if (shape === "ㅁ") {
    label = `ㅁ자 (가로 ${w}mm, 세로 ${h}mm)`;
    // ㅁ자: 양쪽 끝 15mm, 가운데 두 변 w/h, 모든 굽힘 +90
    segments.push({ kind: "straight", length: 15 });
    segments.push({ kind: "bend", angle: 90 });
    segments.push({ kind: "straight", length: w });
    segments.push({ kind: "bend", angle: 90 });
    segments.push({ kind: "straight", length: h });
    segments.push({ kind: "bend", angle: 90 });
    segments.push({ kind: "straight", length: w });
    segments.push({ kind: "bend", angle: 90 });
    segments.push({ kind: "straight", length: 15 });
    confidence = (material && diameter && pinRadius) ? "ok" : "needs_review";
  } else if (shape === "Z") {
    // Z자는 규칙만으로 구간 생성 불가 → 구간 목록 입력 유도
    label = `Z자/지그재그 — 구간 목록으로 입력해주세요 (예: 25, +90, 40, -90, 25)`;
    confidence = "needs_review";
    // 구간을 만들지 않고 사용자에게 안내
  } else {
    // 형상 이름이 없으면 구간 목록 파싱 시도
    const listMatch = text.match(/(\d+\.?\d*)\s*[,，]\s*([+-]?\d+)\s*[,，]\s*(\d+\.?\d*)/);
    if (listMatch) {
      const items = text.split(/[,，\s]+/).filter(s => s.trim());
      let expectStraight = true;
      for (const item of items) {
        const val = parseFloat(item);
        if (!isNaN(val)) {
          if (expectStraight) {
            segments.push({ kind: "straight", length: val });
          } else {
            segments.push({ kind: "bend", angle: val });
          }
          expectStraight = !expectStraight;
        }
      }
      if (segments.length > 0 && segments.length % 2 === 1) {
        label = `구간 목록 입력 (${text})`;
        confidence = "needs_review";
      }
    } else {
      label = `형상/치수를 인식할 수 없습니다. 예: "ㄷ자 40 25" 또는 "25, +90, 40"`;
      confidence = "needs_review";
    }
  }

  return { segments, material, diameter, pinRadius, startDirection, label, confidence };
}

/**
 * Solar Pro 4 호출 → 구조화된 JSON 반환
 * @param {string} text - 자연어 입력
 * @returns {Promise<object>} - { segments, material, diameter, pinRadius, startDirection, label, confidence, rawText }
 */
module.exports = async function (req, res) {
  // CORS preflight
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.status(204).end();
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed. POST only." });
    return;
  }

  let text = "";
  try {
    // Vercel 서버리스는 JSON 본문을 이미 객체화해 제공함 (문자열일 수도 있음)
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    text = (body.text || "").trim();
  } catch (e) {
    res.status(400).json({ error: "Invalid JSON body." });
    return;
  }

  if (!text) {
    res.status(400).json({ error: "text 파라미터가 필요합니다." });
    return;
  }

  const apiKey = process.env.UPSTAGE_API_KEY;
  if (!apiKey) {
    console.error("UPSTAGE_API_KEY not set in environment");
    res.status(500).json({ error: "서버 설정 오류: API 키가 없습니다." });
    return;
  }

  try {
    const prompt = buildPrompt(text);

    const solarResp = await fetch(SOLAR_BASE, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: prompt },
        ],
        model: "solar-pro-4",
        max_tokens: 4096,
        temperature: 0.1,
      }),
    });

    if (!solarResp.ok) {
      const errBody = await solarResp.text().catch(() => "");
      console.error("Solar API error:", solarResp.status, errBody);
      // 규칙 기반 폴백 시도
      const fallback = parseByRules(text);
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.status(200).json({ ...fallback, solarError: `HTTP ${solarResp.status}`, confidence: "needs_review" });
      return;
    }

    const data = await solarResp.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
      // 규칙 기반 폴백 시도
      const fallback = parseByRules(text);
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.status(200).json({ ...fallback, solarError: "응답 비어있음", confidence: "needs_review" });
      return;
    }

    // JSON 추출 (```json ... ``` 또는 그냥 JSON)
    let jsonStr = content;
    const fenceMatch = content.match(/```json\s*([\s\S]*?)\s*```/i);
    if (fenceMatch) {
      jsonStr = fenceMatch[1];
    } else {
      // 마크다운 없이 JSON만 있는 경우, 첫 { 부터 마지막 } 까지
      const firstBrace = jsonStr.indexOf("{");
      const lastBrace = jsonStr.lastIndexOf("}");
      if (firstBrace >= 0 && lastBrace > firstBrace) {
        jsonStr = jsonStr.slice(firstBrace, lastBrace + 1);
      }
    }

    let parsed;
    try {
      parsed = JSON.parse(jsonStr);
    } catch (parseErr) {
      // JSON이 잘린 경우 복구 시도 (닫는 괄호 추가)
      const fixed = fixTruncatedJson(jsonStr);
      if (fixed) {
        try {
          parsed = JSON.parse(fixed);
        } catch (e2) {
          console.error("JSON 파싱 실패(복구 후):", e2.message, "원문:", jsonStr.slice(0, 300));
          // 규칙 기반 폴백 시도
          const fallback = parseByRules(text);
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.status(200).json({ ...fallback, solarError: "JSON 파싱 실패", confidence: "needs_review", raw: jsonStr.slice(0, 500) });
          return;
        }
      } else {
        console.error("JSON 파싱 실패:", parseErr.message, "원문:", jsonStr.slice(0, 300));
        res.status(502).json({
          error: "Solar Pro 4 응답이 올바른 JSON이 아닙니다.",
          raw: jsonStr.slice(0, 500),
        });
        return;
      }
    }

    // 필수 필드 확인 및 보강
    const result = {
      segments: parsed.segments || [],
      material: parsed.material || null,
      diameter: parsed.diameter !== undefined ? parsed.diameter : null,
      pinRadius: parsed.pinRadius !== undefined ? parsed.pinRadius : null,
      startDirection: parsed.startDirection !== undefined ? parsed.startDirection : 90,
      label: parsed.label || "",
      confidence: parsed.confidence || "needs_review",
      rawText: text,
      solarRaw: content.slice(0, 2000),
    };

    // segments 유효성 확인 (홀수 개, kind 유효성)
    if (result.segments.length % 2 === 0) {
      result.confidence = "needs_review";
      result.notes = "구간 개수가 짝수입니다. 마지막 직선이 빠진 것 같습니다.";
    }

    // 텍스트에서 형상 감지 → 기대 구간 수와 비교
    const lowerText = text.toLowerCase();
    let expectedSegments = null;
    if (/ㄷ자|u자/i.test(lowerText)) expectedSegments = 5;
    else if (/ㅁ자|사각형|직사각형/i.test(lowerText)) expectedSegments = 9;
    else if (/ㄱ자|l자/i.test(lowerText)) expectedSegments = 3;
    else if (/ㄴ자|니은/i.test(lowerText)) expectedSegments = 3;
    else if (/z자|지그재그|계단/i.test(lowerText)) expectedSegments = null; // 구간목록은 가변

    // 기대 구간 수보다 적으면 Solar 응답 절단 → 폴백
    if (expectedSegments !== null && result.segments.length !== expectedSegments) {
      const fallback = parseByRules(text);
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.status(200).json({ ...fallback, solarError: "응답 불완전(절단)", confidence: "needs_review" });
      return;
    }

    res.setHeader("Access-Control-Allow-Origin", "*");
    res.status(200).json(result);

  } catch (err) {
    console.error("interpret handler error:", err);
    res.status(500).json({
      error: "서버 내부 오류",
      detail: err.message,
    });
  }
};
