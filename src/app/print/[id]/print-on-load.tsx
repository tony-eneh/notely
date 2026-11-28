"use client";

import { useEffect } from "react";

/** Opens the print dialog once images have had a moment to load. */
export function PrintOnLoad() {
  useEffect(() => {
    const images = Array.from(document.images);
    const loaded = Promise.all(
      images.map((img) =>
        img.complete ? Promise.resolve() : new Promise((done) => img.addEventListener("load", done, { once: true }))
      )
    );
    // Don't wait forever on an image that never loads.
    const timeout = new Promise((done) => setTimeout(done, 3000));
    let cancelled = false;
    void Promise.race([loaded, timeout]).then(() => {
      if (!cancelled) window.print();
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <p className="mt-12 text-center text-xs text-neutral-400 print:hidden">
      Use your browser&apos;s print dialog to save this note as a PDF.
    </p>
  );
}
