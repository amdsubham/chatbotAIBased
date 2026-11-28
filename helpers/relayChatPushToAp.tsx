// This helper is intended for server-side use only, as it accesses process.env.

/**
 * Relay a new merchant chat message to the Australia Post app, which pushes it
 * to the phones registered in the Nayvo Super Admin app (type "chat_message").
 *
 * The device list and each phone's mutes live in the Australia Post app
 * (POST /api/admin/push-tokens there), so this service never stores or sees a
 * Nayvo push token. It only tells the AP app "a merchant wrote this", over
 * one internal endpoint guarded by a shared secret that can send nothing but
 * chat_message pushes.
 *
 * Env (both required, otherwise this is a silent no-op):
 *   AP_PUSH_RELAY_URL     e.g. https://<australia-post-app-host>/api/internal/push/chat-message
 *   CHATBOT_PUSH_SECRET   the same 32+ character value as on the AP app
 *
 * Separate from sendPushNotification.tsx, which keeps serving the old native
 * support app (mobile-app) from this service's own deviceTokens table.
 *
 * Never throws and never delays the message: callers fire and forget.
 */

type RelayParams = {
  chatId: number;
  message: string;
  shopName: string | null;
  shopDomain: string | null;
};

const TIMEOUT_MS = 5000;

export function isChatPushRelayConfigured(): boolean {
  const secret = process.env.CHATBOT_PUSH_SECRET || "";
  return Boolean(process.env.AP_PUSH_RELAY_URL) && secret.length >= 32;
}

export async function relayChatPushToAp(params: RelayParams): Promise<boolean> {
  try {
    if (!isChatPushRelayConfigured()) return false;
    const res = await fetch(process.env.AP_PUSH_RELAY_URL as string, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.CHATBOT_PUSH_SECRET}`,
      },
      body: JSON.stringify({
        chatId: params.chatId,
        message: params.message.slice(0, 1000),
        shopName: params.shopName,
        shopDomain: params.shopDomain,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      console.error("[chat-push-relay] AP answered", res.status);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[chat-push-relay] failed:", error instanceof Error ? error.message : error);
    return false;
  }
}
