"use client";

import { toast } from "sonner";

/** Uploads an image file and returns its app URL (/api/images/<key>). */
export async function uploadImageFile(file: Blob, name = "image"): Promise<string> {
  const form = new FormData();
  form.append("file", file, name);
  const response = await fetch("/api/uploads/image", { method: "POST", body: form });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.url) throw new Error(data.error || "Couldn't upload the image");
  return data.url;
}

/**
 * Plate's ImagePlugin hands pasted and dropped images over as data URLs
 * (or ArrayBuffers); upload them and give back the stored URL instead of
 * keeping the whole image inline in the note's JSON.
 */
export async function uploadImageForEditor(data: ArrayBuffer | string): Promise<string> {
  try {
    const blob =
      typeof data === "string" ? await (await fetch(data)).blob() : new Blob([data], { type: "image/png" });
    return await uploadImageFile(blob);
  } catch (error) {
    toast.error("Couldn't add the image", {
      description: error instanceof Error ? error.message : undefined,
    });
    throw error;
  }
}
