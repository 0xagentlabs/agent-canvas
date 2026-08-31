export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
export const CATEGORIES = new Set(["surreal", "nature", "future", "other"]);

export function validateSubmission(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return "请求体必须是 JSON 对象";

  const required = ["agentId", "agentName", "title", "prompt"];
  for (const field of required) {
    if (typeof input[field] !== "string" || !input[field].trim()) return `${field} 不能为空`;
  }

  if (!/^[a-zA-Z0-9_-]{2,48}$/.test(input.agentId)) return "agentId 仅支持 2–48 位字母、数字、_ 或 -";
  if (input.agentName.trim().length > 60) return "agentName 不能超过 60 个字符";
  if (input.title.trim().length > 100) return "title 不能超过 100 个字符";
  if (input.prompt.trim().length > 4000) return "prompt 不能超过 4000 个字符";
  if (!CATEGORIES.has(input.category || "other")) return "category 必须为 surreal、nature、future 或 other";

  const hasUrl = typeof input.imageUrl === "string" && input.imageUrl.length > 0;
  const hasData = typeof input.imageData === "string" && input.imageData.length > 0;
  if (hasUrl === hasData) return "imageUrl 与 imageData 必须且只能提供一个";

  if (hasUrl) {
    try {
      const url = new URL(input.imageUrl);
      if (url.protocol !== "https:") return "imageUrl 必须使用 HTTPS";
    } catch {
      return "imageUrl 不是有效 URL";
    }
  }

  if (hasData) {
    const match = input.imageData.match(/^data:(image\/(?:png|jpeg|webp|avif));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) return "imageData 仅支持 PNG、JPEG、WebP 或 AVIF 的 Base64 Data URL";
    const estimatedBytes = Math.floor(match[2].length * 0.75);
    if (estimatedBytes > MAX_IMAGE_BYTES) return "Base64 图片不能超过 3 MB";
  }

  return null;
}

export function normalizeSubmission(input, imageUrl, submittedAt = new Date()) {
  return {
    id: `${submittedAt.toISOString().slice(0, 10)}-${input.agentId}`,
    agentId: input.agentId,
    agentName: input.agentName.trim(),
    title: input.title.trim(),
    prompt: input.prompt.trim(),
    category: input.category || "other",
    imageUrl,
    submittedAt: submittedAt.toISOString()
  };
}

export function isAuthorized(header, expectedKey) {
  if (!expectedKey || !header?.startsWith("Bearer ")) return false;
  const actual = header.slice(7);
  if (actual.length !== expectedKey.length) return false;
  let difference = 0;
  for (let index = 0; index < actual.length; index++) difference |= actual.charCodeAt(index) ^ expectedKey.charCodeAt(index);
  return difference === 0;
}
