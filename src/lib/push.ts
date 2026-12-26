import webpush from "web-push";
import { isVapidConfigured } from "./env";

let configured = false;

export interface PushPayload {
  title: string;
  body: string;
  taskId: string;
  url: string;
  tag?: string;
}

export interface SubscriptionTarget {
  id: string;
  endpoint: string;
  p256dh: string;
  auth_key: string;
}

export interface SendPushResult {
  subscriptionId: string;
  ok: boolean;
  shouldDelete: boolean;
  statusCode?: number;
  error?: string;
}

function ensureConfigured(): boolean {
  if (configured) return true;
  if (!isVapidConfigured()) return false;

  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT!,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );
  configured = true;
  return true;
}

export async function sendWebPush(
  target: SubscriptionTarget,
  payload: PushPayload
): Promise<SendPushResult> {
  if (!ensureConfigured()) {
    return {
      subscriptionId: target.id,
      ok: false,
      shouldDelete: false,
      error: "VAPID keys are not configured.",
    };
  }

  try {
    await webpush.sendNotification(
      {
        endpoint: target.endpoint,
        keys: {
          p256dh: target.p256dh,
          auth: target.auth_key,
        },
      },
      JSON.stringify(payload),
      {
        TTL: 60 * 60, // 1 hour
        urgency: "high",
      }
    );
    return { subscriptionId: target.id, ok: true, shouldDelete: false };
  } catch (err: unknown) {
    const statusCode =
      typeof err === "object" && err !== null && "statusCode" in err
        ? Number((err as { statusCode?: number }).statusCode)
        : undefined;
    const message = err instanceof Error ? err.message : "Push delivery failed";
    // Per PRD: a push response of 404 or 410 deletes that subscription
    const shouldDelete = statusCode === 404 || statusCode === 410;
    return {
      subscriptionId: target.id,
      ok: false,
      shouldDelete,
      statusCode,
      error: message,
    };
  }
}
