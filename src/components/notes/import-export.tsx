"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { markdownToPlate } from "@/lib/markdown";
import { track } from "@/lib/analytics";

const MAX_IMPORT_BYTES = 900_000; // stays under the API's content size limit

/** Settings controls: download every note as Markdown, or import .md files. */
export function ImportExport() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState<{ done: number; total: number } | null>(null);

  const importFiles = async (files: FileList) => {
    const list = Array.from(files);
    let imported = 0;
    const failed: string[] = [];
    setImporting({ done: 0, total: list.length });

    for (const [index, file] of list.entries()) {
      try {
        if (file.size > MAX_IMPORT_BYTES) throw new Error("too large");
        const { title, content } = markdownToPlate(await file.text());
        const response = await fetch("/api/notes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: (title || file.name.replace(/\.(md|markdown|txt)$/i, "")).slice(0, 300),
            content,
          }),
        });
        if (!response.ok) throw new Error();
        track("note_created", { source: "import" });
        imported++;
      } catch {
        failed.push(file.name);
      }
      setImporting({ done: index + 1, total: list.length });
    }

    setImporting(null);
    if (input.current) input.current.value = "";
    router.refresh();
    if (imported) toast(`Imported ${imported} ${imported === 1 ? "note" : "notes"}`);
    if (failed.length) {
      toast.error(`Couldn't import ${failed.length} ${failed.length === 1 ? "file" : "files"}`, {
        description: failed.slice(0, 5).join(", "),
      });
    }
  };

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <Button asChild variant="outline" className="gap-2">
        {/* A plain link, so the browser streams the zip as a download. */}
        <a href="/api/notes/export" download>
          <Download className="h-4 w-4" />
          Export all
        </a>
      </Button>
      <Button
        variant="outline"
        className="gap-2"
        disabled={importing !== null}
        onClick={() => input.current?.click()}
      >
        {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        {importing ? `Importing ${importing.done}/${importing.total}` : "Import Markdown"}
      </Button>
      <input
        ref={input}
        type="file"
        accept=".md,.markdown,.txt,text/markdown,text/plain"
        multiple
        hidden
        onChange={(e) => e.target.files?.length && void importFiles(e.target.files)}
      />
    </div>
  );
}
