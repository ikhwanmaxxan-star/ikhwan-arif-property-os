// Sends one text through the WhatsApp Cloud API, or a partner that speaks the same format. Server only.
export type SendResult = { ok: true; wa_id: string } | { ok: false; unknown: boolean }; // unknown: it may have arrived, so it must not be sent again

export const whatsappReady = () => Boolean(process.env.WHATSAPP_API_URL && process.env.WHATSAPP_API_KEY);

const setupUrl = () => { const url = process.env.WHATSAPP_API_URL ?? ""; return url.endsWith("/messages") && !url.includes("{number}") ? url.replace(/\/messages$/, "/v1/configs/webhook") : null; };
/** 360dialog takes the address over its API. Meta wants it typed in on its own website. */
export const canConnect = () => whatsappReady() && setupUrl() !== null;

const keyHeader = (key: string) => { const { WHATSAPP_KEY_HEADER: header = "Authorization" } = process.env; return { [header]: header === "Authorization" ? `Bearer ${key}` : key }; };

/** Tells the partner where to deliver this number's messages. Returns what went wrong, in words for the owner. */
export async function registerWebhook(address: string): Promise<string | null> {
  const url = setupUrl(), key = process.env.WHATSAPP_API_KEY;
  if (!url || !key) return "Add the WhatsApp settings in Vercel and redeploy first.";
  try {
    const r = await fetch(url, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(20_000), headers: { "Content-Type": "application/json", ...keyHeader(key) }, body: JSON.stringify({ url: address }) });
    if (r.ok) return null;
    console.error("[assistant] webhook address refused:", r.status);
    if (r.status === 401 || r.status === 403) return "360dialog refused the key. Check WHATSAPP_API_KEY and WHATSAPP_KEY_HEADER in Vercel, then redeploy.";
    return r.status < 500 && r.status !== 429 ? `360dialog did not accept the address (error ${r.status}). Nothing was changed.` : "360dialog is not available right now. Please try again in a few minutes.";
  } catch (e) {
    console.error("[assistant] webhook address not delivered:", e instanceof Error ? e.name : "unknown");
    return "360dialog did not answer. Please try again in a few minutes.";
  }
}

export async function sendText(numberId: string, contact: string, phone: string | null, text: string): Promise<SendResult> {
  const { WHATSAPP_API_URL: url, WHATSAPP_API_KEY: key } = process.env;
  if (!url || !key) return { ok: false, unknown: false };
  try {
    const r = await fetch(url.replace("{number}", encodeURIComponent(numberId)), {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(20_000),
      headers: { "Content-Type": "application/json", ...keyHeader(key) },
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
