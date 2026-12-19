// 고칠 곳은 대부분 functions/_config.js 입니다.
//
// 하는 일
// 1) _config.js 의 「필수」로 입력을 먼저 검사합니다. 빠진 게 있으면 AI를 부르지 않고 되묻습니다.
//    (모델이 되물을지 말지를 들쭉날쭉하게 판단해서, 확실한 멈춤은 코드로 옮겼습니다. 한도도 아낍니다.)
// 2) 다 있으면 AI를 한 번만 불러 「형식」대로 답을 씁니다.
//
// 저장하지 않습니다. 사용자가 보낸 글을 로그에 남기지 않습니다.
// 이 줄을 지우려면 AGENTS.md 의 금지 항목도 같이 고치세요.

import { 대상, 하는일, 기준, 멈춤, 모델, 필수, 형식 } from "../_config.js";

const 지시문 = `당신은 아래 사람을 위해 일합니다.

[쓰는 사람]
${대상.trim()}

[해야 할 일]
${하는일.trim()}

[잘된 것의 기준]
${기준.map((c, i) => `${i + 1}. ${c}`).join("\n")}

[규칙]
- 필요한 정보 확인은 이미 끝났습니다. 되묻지 말고 바로 결과를 씁니다.
- 자료에 없는 정보는 지어내지 말고 '자료 확인 필요'로 적습니다.
- 한국어로만 씁니다. 한자나 영어 문장을 섞지 않습니다. (HEX 코드와 폰트 이름은 예외)
- 인사말이나 설명 없이 아래 형식만 채워서 답합니다.

[형식]
${(형식 || "").trim()}`;

// 무엇이 오든 사람이 읽을 문자열 하나로 만든다.
function 글로(x) {
  if (x === null || x === undefined) return "";
  if (typeof x === "string") return x;
  if (typeof x === "number" || typeof x === "boolean") return String(x);
  if (Array.isArray(x)) return x.map(글로).filter(Boolean).join("\n");
  if (typeof x === "object") {
    for (const k of ["response", "text", "output_text", "content", "message"]) {
      const v = x[k];
      if (typeof v === "string" && v.trim()) return v;
      if (v && typeof v === "object") { const t = 글로(v); if (t) return t; }
    }
    try { return JSON.stringify(x); } catch { return ""; }
  }
  return "";
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const 디버그 = new URL(request.url).searchParams.get("debug") === "1";

  let 입력 = "";
  try {
    const body = await request.json();
    입력 = (body && typeof body.입력 === "string") ? body.입력.trim() : "";
  } catch { 입력 = ""; }

  // 1차 멈춤: 너무 짧으면 되묻는다.
  if (입력.length < 5) {
    return Response.json({ 상태: "물음", 내용: "무엇을 도와드릴지 한 줄만 적어 주세요." });
  }

  // 2차 멈춤: _config.js 의 「필수」 중 빠진 첫 번째 것을 되묻는다. AI를 부르지 않는다.
  for (const 항목 of (필수 || [])) {
    if (항목 && 항목.찾기 && !항목.찾기.test(입력)) {
      return Response.json({ 상태: "물음", 내용: 항목.질문 });
    }
  }

  const 메시지 = [
    { role: "system", content: 지시문 },
    { role: "user", content: 입력 },
  ];

  let 결과 = null;
  try {
    결과 = await env.AI.run(모델, { messages: 메시지, max_tokens: 1400 });
  } catch {
    return Response.json(
      { 상태: "오류", 내용: "지금은 답할 수 없습니다. 하루 사용 한도를 넘었거나 모델 이름이 틀렸을 수 있습니다." },
      { status: 503 },
    );
  }

  const 원시 = (결과 && 결과.response !== undefined) ? 결과.response : 결과;
  const 본문 = { 상태: "답", 내용: 글로(원시).trim() || "답을 만들지 못했습니다." };
  if (디버그) 본문._원문 = (typeof 원시 === "string" ? 원시 : JSON.stringify(원시)).slice(0, 600);
  return Response.json(본문);
}
