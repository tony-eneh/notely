/** Client helper for /api/ai/assist; throws with the server's message. */
export async function aiAssist<T>(task: string, payload: Record<string, unknown>): Promise<T> {
  const response = await fetch("/api/ai/assist", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ task, ...payload }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "The AI request failed.");
  return data as T;
}
