import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { Webhook } from "svix";
import { WebhookEvent } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { deletePrefix, imagePrefix, voiceNotePrefix } from "@/lib/storage";

export async function POST(request: Request) {
  // Get the webhook secret from environment
  const WEBHOOK_SECRET = process.env.CLERK_WEBHOOK_SECRET;

  if (!WEBHOOK_SECRET) {
    console.error("Missing CLERK_WEBHOOK_SECRET environment variable");
    return NextResponse.json(
      { error: "Missing webhook secret" },
      { status: 500 }
    );
  }

  // Get the headers
  const headerPayload = await headers();
  const svix_id = headerPayload.get("svix-id");
  const svix_timestamp = headerPayload.get("svix-timestamp");
  const svix_signature = headerPayload.get("svix-signature");

  // If there are no headers, error out
  if (!svix_id || !svix_timestamp || !svix_signature) {
    return NextResponse.json(
      { error: "Missing svix headers" },
      { status: 400 }
    );
  }

  // Get the body
  const payload = await request.json();
  const body = JSON.stringify(payload);

  // Create a new Svix instance with your secret
  const wh = new Webhook(WEBHOOK_SECRET);

  let evt: WebhookEvent;

  // Verify the payload with the headers
  try {
    evt = wh.verify(body, {
      "svix-id": svix_id,
      "svix-timestamp": svix_timestamp,
      "svix-signature": svix_signature,
    }) as WebhookEvent;
  } catch (err) {
    console.error("Error verifying webhook:", err);
    return NextResponse.json(
      { error: "Error verifying webhook" },
      { status: 400 }
    );
  }

  // Handle the webhook event
  const eventType = evt.type;

  if (eventType === "user.created" || eventType === "user.updated") {
    const { id, email_addresses, first_name, last_name, image_url } = evt.data;

    const email = email_addresses?.[0]?.email_address;
    const name = [first_name, last_name].filter(Boolean).join(" ") || null;

    await db.user.upsert({
      where: { id },
      create: {
        id,
        email: email || "",
        name,
        imageUrl: image_url,
      },
      update: {
        email: email || "",
        name,
        imageUrl: image_url,
      },
    });

    console.log(`User ${id} ${eventType === "user.created" ? "created" : "updated"}`);
  }

  if (eventType === "user.deleted") {
    const { id } = evt.data;

    if (id) {
      // Delete user and all associated data (cascades)
      await db.user.delete({
        where: { id },
      }).catch(() => {
        // User might not exist in our database
      });

      // Their recordings and images live in R2, outside the database cascade.
      for (const prefix of [voiceNotePrefix(id), imagePrefix(id)]) {
        await deletePrefix(prefix).catch((error) =>
          console.error("[WEBHOOK] storage cleanup failed", prefix, error)
        );
      }

      console.log(`User ${id} deleted`);
    }
  }

  return NextResponse.json({ success: true });
}
