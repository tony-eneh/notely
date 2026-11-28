import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { IMAGE_ROUTE_PREFIX, imagePrefix, putObject } from "@/lib/storage";

const TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
};
// Vercel rejects request bodies over 4.5MB before this runs.
const MAX_BYTES = 4 * 1024 * 1024;

// POST /api/uploads/image (multipart "file") -> { url: "/api/images/<key>" }
export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No image provided" }, { status: 400 });
    }
    const type = file.type.split(";")[0].trim();
    const extension = TYPES[type];
    if (!extension) {
      return NextResponse.json({ error: "Images must be PNG, JPEG, GIF or WebP" }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "Images can be at most 4MB" }, { status: 400 });
    }

    const key = `${imagePrefix(userId)}${Date.now()}-${randomUUID()}.${extension}`;
    await putObject(key, new Uint8Array(await file.arrayBuffer()), type);
    return NextResponse.json({ url: `${IMAGE_ROUTE_PREFIX}${key}` }, { status: 201 });
  } catch (error) {
    console.error("[UPLOAD_IMAGE]", error);
    return NextResponse.json({ error: "Couldn't upload the image" }, { status: 500 });
  }
}
