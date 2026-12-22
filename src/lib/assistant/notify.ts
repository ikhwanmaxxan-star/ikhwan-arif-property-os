// Alerts to the owner through their own Telegram bot. Server only. The bot token is only ever an environment setting.
export const alertsReady = () => Boolean(process.env.TELEGRAM_BOT_TOKEN);

export async function sendTelegram(chat: number | string, text: string): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return false;
  try {
    const r = await fetch(`${process.env.TELEGRAM_API_URL ?? "https://api.telegram.org"}/bot${token}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chat, text, link_preview_options: { is_disabled: true } }), signal: AbortSignal.timeout(10_000), cache: "no-store",
    });
    return r.ok;
  } catch { return false; } // the address holds the token, so the error is not logged
}
