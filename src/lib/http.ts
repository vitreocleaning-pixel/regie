export async function readJson(response: Response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { raw: text.slice(0, 400) };
  }
}

export function errorText(payload: Record<string, unknown>, fallback: string) {
  const error = payload.error;
  if (typeof error === "string" && error) return error;
  if (error && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message) return message;
  }
  if (typeof payload.error_description === "string") return payload.error_description;
  if (typeof payload.message === "string") return payload.message;
  return fallback;
}
