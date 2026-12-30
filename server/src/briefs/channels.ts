import nodemailer from "nodemailer";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface DeliveryAdapters {
  sendEmail: (message: EmailMessage) => Promise<void>;
  sendSlack: (webhookUrl: string, text: string) => Promise<void>;
}

export function smtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
}

export function smtpStatus(): { configured: boolean; host: string | null; from: string | null } {
  return {
    configured: smtpConfigured(),
    host: process.env.SMTP_HOST || null,
    from: process.env.SMTP_FROM || null,
  };
}

async function defaultSendEmail(message: EmailMessage): Promise<void> {
  if (!smtpConfigured()) {
    throw new Error("SMTP is not configured");
  }
  const port = Number(process.env.SMTP_PORT || 587);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth:
      process.env.SMTP_USER && process.env.SMTP_PASS
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
  });
  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to: message.to,
    subject: message.subject,
    text: message.text,
  });
}

async function defaultSendSlack(webhookUrl: string, text: string): Promise<void> {
  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) {
    throw new Error(`Slack webhook failed (${res.status})`);
  }
}

export const deliveryAdapters: DeliveryAdapters = {
  sendEmail: defaultSendEmail,
  sendSlack: defaultSendSlack,
};

export function setDeliveryAdapters(next: Partial<DeliveryAdapters>): void {
  if (next.sendEmail) deliveryAdapters.sendEmail = next.sendEmail;
  if (next.sendSlack) deliveryAdapters.sendSlack = next.sendSlack;
}

export function resetDeliveryAdapters(): void {
  deliveryAdapters.sendEmail = defaultSendEmail;
  deliveryAdapters.sendSlack = defaultSendSlack;
}
