import "server-only";

/**
 * Outbound notification channels.
 *
 * In-app notifications are written by the database workflow functions (table
 * `notifications`). External channels are delivered from the
 * `notification_outbox` table by a worker, which keeps the workflow fast and
 * retryable. WhatsApp is NOT active in version 1: the adapter below is the
 * integration point and reports clearly when credentials are missing.
 *
 * To enable WhatsApp later:
 *   1. Configure WHATSAPP_API_URL, WHATSAPP_API_TOKEN and WHATSAPP_SENDER_ID.
 *   2. Insert rows into notification_outbox (e.g. from a trigger on notifications
 *      for users who opted in) and run a scheduled job that calls deliverOutbox().
 */
export type OutboundMessage = { to: string; title: string; body?: string | null; link?: string | null };

export interface NotificationChannel {
  readonly name: "WHATSAPP" | "SMS" | "EMAIL";
  isConfigured(): boolean;
  send(message: OutboundMessage): Promise<void>;
}

export class WhatsAppChannel implements NotificationChannel {
  readonly name = "WHATSAPP" as const;

  isConfigured(): boolean {
    return Boolean(process.env.WHATSAPP_API_URL && process.env.WHATSAPP_API_TOKEN && process.env.WHATSAPP_SENDER_ID);
  }

  async send(message: OutboundMessage): Promise<void> {
    if (!this.isConfigured()) {
      throw new Error("WhatsApp is not configured (WHATSAPP_API_URL, WHATSAPP_API_TOKEN, WHATSAPP_SENDER_ID).");
    }
    const response = await fetch(process.env.WHATSAPP_API_URL!, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_API_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.WHATSAPP_SENDER_ID,
        to: message.to,
        text: [message.title, message.body, message.link].filter(Boolean).join("\n"),
      }),
    });
    if (!response.ok) {
      throw new Error(`WhatsApp provider responded with ${response.status}`);
    }
  }
}

export function getChannel(name: NotificationChannel["name"]): NotificationChannel | null {
  if (name === "WHATSAPP") return new WhatsAppChannel();
  return null;
}
