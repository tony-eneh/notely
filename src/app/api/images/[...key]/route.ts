import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { getSignedObjectUrl, imagePrefix } from "@/lib/storage";

// Serves an image from a note by redirecting to a short-lived signed R2 URL.
// Keys are namespaced by owner (images/<userId>/...), so ownership is
// checked from the key itself, as for voice notes.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string[] }> }
) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const key = (await params).key.join("/");
    if (!key.startsWith(imagePrefix(userId)) || key.includes("..")) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const signedUrl = await getSignedObjectUrl(key);
    return NextResponse.redirect(signedUrl, {
      status: 302,
      // The signed URL lasts an hour; let the browser reuse the redirect a while.
      headers: { "Cache-Control": "private, max-age=600" },
    });
  } catch (error) {
    console.error("[IMAGE_GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
