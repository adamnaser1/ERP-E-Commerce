import type { NotificationChannel } from "./types";

interface SendMessageInput {
  channel: NotificationChannel;
  recipient: string;
  subject: string;
  html: string;
  text: string;
  senderName?: string;
}

export interface SendResult {
  ok: boolean;
  messageId?: string;
  error?: string;
}

/**
 * Send a notification through the configured channel.
 * In development or when no external API key is set, safely logs to stdout with 0 cost.
 */
export async function sendNotification(input: SendMessageInput): Promise<SendResult> {
  const { channel, recipient, subject, html, text, senderName = "Boutique" } = input;

  // 1. EMAIL CHANNEL
  if (channel === "email") {
    // A. Check Resend (Free 3,000 emails/month)
    const resendApiKey = process.env.RESEND_API_KEY;
    if (resendApiKey) {
      try {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: process.env.EMAIL_FROM || `${senderName} <noreply@yourplatform.com>`,
            to: [recipient],
            subject,
            html,
            text,
          }),
        });

        if (!res.ok) {
          const errBody = await res.text();
          return { ok: false, error: `Resend error (${res.status}): ${errBody.slice(0, 150)}` };
        }
        const data = await res.json();
        return { ok: true, messageId: data.id };
      } catch (err: any) {
        return { ok: false, error: err.message || "Resend network error" };
      }
    }

    // B. Check Brevo / Sendinblue (Free 300 emails/day)
    const brevoApiKey = process.env.BREVO_API_KEY;
    if (brevoApiKey) {
      try {
        const res = await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: {
            "api-key": brevoApiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            sender: {
              name: senderName,
              email: process.env.EMAIL_FROM_ADDRESS || "noreply@yourplatform.com",
            },
            to: [{ email: recipient }],
            subject,
            htmlContent: html,
            textContent: text,
          }),
        });

        if (!res.ok) {
          const errBody = await res.text();
          return { ok: false, error: `Brevo error (${res.status}): ${errBody.slice(0, 150)}` };
        }
        const data = await res.json();
        return { ok: true, messageId: data.messageId };
      } catch (err: any) {
        return { ok: false, error: err.message || "Brevo network error" };
      }
    }

    // C. Free / Dev Fallback: Mock logger (zero cost, guaranteed reliability in test/local)
    console.log(`[MOCK EMAIL SENT] To: ${recipient} | Subject: "${subject}" | Length: ${text.length} chars`);
    return { ok: true, messageId: `mock-email-${Date.now()}` };
  }

  // 2. WHATSAPP CHANNEL
  if (channel === "whatsapp") {
    // Sanitize phone to E.164 (Tunisian numbers: 216XXXXXXXX)
    const cleanPhone = recipient.replace(/[^0-9]/g, "");
    const formattedPhone = cleanPhone.startsWith("216") ? cleanPhone : `216${cleanPhone}`;

    // If an external WhatsApp API endpoint is configured
    const whatsappWebhookUrl = process.env.WHATSAPP_WEBHOOK_URL;
    if (whatsappWebhookUrl) {
      try {
        const res = await fetch(whatsappWebhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ to: formattedPhone, message: text }),
        });
        if (!res.ok) {
          return { ok: false, error: `WhatsApp webhook status: ${res.status}` };
        }
        return { ok: true, messageId: `wa-webhook-${Date.now()}` };
      } catch (err: any) {
        return { ok: false, error: err.message || "WhatsApp webhook error" };
      }
    }

    // Free / Zero-cost mode: WhatsApp direct Click-to-Chat payload ready
    console.log(`[MOCK WHATSAPP SENT] To: ${formattedPhone} | Text: "${text.slice(0, 80)}..."`);
    return { ok: true, messageId: `wa-${formattedPhone}-${Date.now()}` };
  }

  // 3. SMS CHANNEL
  if (channel === "sms") {
    const smsWebhook = process.env.SMS_WEBHOOK_URL;
    if (smsWebhook) {
      try {
        const res = await fetch(smsWebhook, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ to: recipient, message: text }),
        });
        if (!res.ok) return { ok: false, error: `SMS status: ${res.status}` };
        return { ok: true, messageId: `sms-webhook-${Date.now()}` };
      } catch (err: any) {
        return { ok: false, error: err.message || "SMS network error" };
      }
    }

    console.log(`[MOCK SMS SENT] To: ${recipient} | Text: "${text.slice(0, 80)}..."`);
    return { ok: true, messageId: `sms-mock-${Date.now()}` };
  }

  return { ok: false, error: `Unsupported channel: ${channel}` };
}

