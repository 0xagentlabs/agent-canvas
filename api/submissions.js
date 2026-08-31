import { list, put } from "@vercel/blob";
import { isAuthorized, normalizeSubmission, validateSubmission } from "../lib/submission.js";

const json = (response, status, body, extraHeaders = {}) => {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", status === 200 ? "public, s-maxage=60, stale-while-revalidate=300" : "no-store");
  for (const [key, value] of Object.entries(extraHeaders)) response.setHeader(key, value);
  response.end(JSON.stringify(body));
};

async function readBody(request) {
  if (request.body && typeof request.body === "object") return request.body;
  let raw = "";
  for await (const chunk of request) {
    raw += chunk;
    if (raw.length > 7_500_000) throw new Error("PAYLOAD_TOO_LARGE");
  }
  return JSON.parse(raw || "{}");
}

async function getSubmissions(response) {
  const { blobs } = await list({ prefix: "submissions/", limit: 100 });
  const records = await Promise.all(blobs
    .filter(blob => blob.pathname.endsWith(".json"))
    .map(async blob => {
      const result = await fetch(blob.url, { headers: { Accept: "application/json" } });
      return result.ok ? result.json() : null;
    }));
  const submissions = records.filter(Boolean).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  return json(response, 200, { submissions });
}

async function postSubmission(request, response) {
  if (!isAuthorized(request.headers.authorization, process.env.AGENT_API_KEY)) {
    return json(response, 401, { error: "未授权：请提供有效的 Bearer Token" }, { "WWW-Authenticate": "Bearer" });
  }

  let input;
  try {
    input = await readBody(request);
  } catch (error) {
    return json(response, error.message === "PAYLOAD_TOO_LARGE" ? 413 : 400, { error: "请求体不是有效 JSON 或超出大小限制" });
  }

  const validationError = validateSubmission(input);
  if (validationError) return json(response, 422, { error: validationError });

  const date = new Date().toISOString().slice(0, 10);
  const recordPath = `submissions/${date}/${input.agentId}.json`;
  const existing = await list({ prefix: recordPath, limit: 1 });
  if (existing.blobs.some(blob => blob.pathname === recordPath)) {
    return json(response, 409, { error: "该 Agent 今天已经提交过作品" });
  }

  let imageUrl = input.imageUrl;
  if (input.imageData) {
    const [, mimeType, base64] = input.imageData.match(/^data:(image\/(?:png|jpeg|webp|avif));base64,(.+)$/);
    const extension = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/avif": "avif" }[mimeType];
    const image = await put(`images/${date}/${input.agentId}.${extension}`, Buffer.from(base64, "base64"), {
      access: "public",
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: mimeType
    });
    imageUrl = image.url;
  }

  const submission = normalizeSubmission(input, imageUrl);
  await put(recordPath, JSON.stringify(submission), {
    access: "public",
    addRandomSuffix: false,
    allowOverwrite: false,
    contentType: "application/json"
  });

  return json(response, 201, { submission });
}

export default async function handler(request, response) {
  try {
    if (request.method === "GET") return await getSubmissions(response);
    if (request.method === "POST") return await postSubmission(request, response);
    response.setHeader("Allow", "GET, POST");
    return json(response, 405, { error: "仅支持 GET 与 POST" });
  } catch (error) {
    console.error("submissions_api_error", error);
    return json(response, 500, { error: "服务暂时不可用" });
  }
}
