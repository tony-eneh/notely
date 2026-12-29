"use client";

import { useState } from "react";
import { Check, Copy, Globe, Link2Off, Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { track } from "@/lib/analytics";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ShareDialogProps {
  noteId?: string;
  shareToken: string | null;
  onShareTokenChange: (token: string | null) => void;
}

/** Turns a note's public read-only link on or off. */
export function ShareButton({ noteId, shareToken, onShareTokenChange }: ShareDialogProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const url =
    shareToken && typeof window !== "undefined" ? `${window.location.origin}/s/${shareToken}` : "";

  const setShared = async (shared: boolean) => {
    if (!noteId) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/notes/${noteId}/share`, {
        method: shared ? "POST" : "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error();
      onShareTokenChange(data.shareToken ?? null);
      // The note id only; the link itself is a secret.
      track(shared ? "note_shared" : "note_unshared", { note_id: noteId });
      if (!shared) toast("Link turned off. Anyone with the old link now sees nothing.");
    } catch {
      toast.error(shared ? "Couldn't create a link" : "Couldn't turn the link off");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8 text-muted-foreground"
        onClick={() => setOpen(true)}
        disabled={!noteId}
        aria-label={shareToken ? "Shared by link" : "Share"}
        title={shareToken ? "Shared by link" : "Share"}
      >
        {shareToken ? <Globe className="h-4 w-4 text-primary" /> : <Share2 className="h-4 w-4" />}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Share this note</DialogTitle>
            <DialogDescription>
              {shareToken
                ? "Anyone with the link can read this note (not edit it). It shows the latest saved version."
                : "Create a link that lets anyone read this note, without signing in. You can turn it off at any time."}
            </DialogDescription>
          </DialogHeader>

          {shareToken ? (
            <div className="space-y-3">
              <div className="flex gap-2">
                <Input value={url} readOnly onFocus={(e) => e.target.select()} aria-label="Share link" />
                <Button variant="outline" className="shrink-0 gap-2" onClick={copy}>
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>
              <Button
                variant="ghost"
                className="gap-2 text-destructive hover:text-destructive"
                onClick={() => setShared(false)}
                disabled={busy}
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2Off className="h-4 w-4" />}
                Turn off link
              </Button>
            </div>
          ) : (
            <Button className="gap-2" onClick={() => setShared(true)} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Globe className="h-4 w-4" />}
              Create link
            </Button>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
