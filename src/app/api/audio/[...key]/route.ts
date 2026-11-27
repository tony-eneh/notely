import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { getSignedObjectUrl, voiceNotePrefix } from "@/lib/storage";

// Serves a voice note by redirecting to a short-lived signed R2 URL.
// Keys are namespaced by owner (voice-notes/<userId>/...), so ownership is
// checked from the key itself.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ key: string[] }> }
) {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const key = (await params).key.join("/");

    if (!key.startsWith(voiceNotePrefix(userId)) || key.includes("..")) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const download = new URL(request.url).searchParams.get("download") === "1";
    const signedUrl = await getSignedObjectUrl(key, { download });

    return NextResponse.redirect(signedUrl, {
      status: 302,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("[AUDIO_GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
