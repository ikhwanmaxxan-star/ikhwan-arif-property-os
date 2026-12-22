// Sends one text through the WhatsApp Cloud API, or a partner that speaks the same format. Server only.
export type SendResult = { ok: true; wa_id: string } | { ok: false; unknown: boolean }; // unknown: it may have arrived, so it must not be sent again

export const whatsappReady = () => Boolean(process.env.WHATSAPP_API_URL && process.env.WHATSAPP_API_KEY);

export async function sendText(numberId: string, contact: string, phone: string | null, text: string): Promise<SendResult> {
  const { WHATSAPP_API_URL: url, WHATSAPP_API_KEY: key, WHATSAPP_KEY_HEADER: header = "Authorization" } = process.env;
  if (!url || !key) return { ok: false, unknown: false };
  try {
    const r = await fetch(url.replace("{number}", encodeURIComponent(numberId)), {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(20_000),
      headers: { "Content-Type": "application/json", [header]: header === "Authorization" ? `Bearer ${key}` : key },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", ...(phone ? { to: phone } : { recipient: contact }), type: "text", text: { body: text, preview_url: false } }),
    });
    if (!r.ok) { console.error("[assistant] WhatsApp refused a message:", r.status); return { ok: false, unknown: r.status >= 500 }; }
    const id = ((await r.json()) as { messages?: { id?: string }[] }).messages?.[0]?.id;
    return id ? { ok: true, wa_id: id } : { ok: false, unknown: true };
  } catch (e) {
    console.error("[assistant] WhatsApp did not answer:", e instanceof Error ? e.name : "unknown");
    return { ok: false, unknown: true };
  }
}
