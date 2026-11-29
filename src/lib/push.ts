import webpush from "web-push";
import { db } from "@/lib/db";

let configured: boolean | null = null;

/** Sets the VAPID details once; false when they are missing or invalid. */
export function configureWebPush(): boolean {
  if (configured !== null) return configured;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) return (configured = false);
  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    return (configured = true);
  } catch (error) {
    console.error("[PUSH] invalid VAPID configuration", error);
    return (configured = false);
  }
}

/**
 * Sends a notification to every device the user subscribed. Subscriptions
 * the push service reports as gone (404 / 410) are deleted. Returns how
 * many deliveries succeeded.
 */
export async function pushToUser(
  userId: string,
  payload: { title: string; message: string; url: string }
): Promise<number> {
  if (!configureWebPush()) return 0;
  const subscriptions = await db.pushSubscription.findMany({ where: { userId } });
  let delivered = 0;

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(payload)
        );
        delivered++;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await db.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
        } else {
          console.error("[PUSH] send failed", status, error);
        }
      }
    })
  );
  return delivered;
}
