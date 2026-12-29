"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Maximize2,
  Minimize2,
  Save,
  Loader2,
  Mic,
  Sparkles,
  Wand2,
  FileText,
  Heading,
  ListChecks,
  Tags,
  FolderClosed,
} from "lucide-react";
import Link from "next/link";
import dynamic from "next/dynamic";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import { Note } from "@/types";
import { resolveAudioUrl } from "@/lib/audio-url";
import { lastListUrl } from "@/lib/last-list";
import { extractPlainText, summarySourceHash } from "@/lib/content";
import { exportFileName, plateToMarkdown } from "@/lib/markdown";
import { downloadText } from "@/lib/download";
import { aiAssist } from "@/lib/ai-assist";
import { newHashtags } from "@/lib/hashtags";
import { VoiceNoteRecorder, AudioPlayer } from "@/components/notes";
import { useFolders } from "@/components/folders/folders-context";
import { useSidebar } from "@/components/ui/sidebar";
import { MoveToMenuItems } from "@/components/folders/move-to-menu";
import { SaveStatus, useNoteAutosave } from "@/hooks/use-note-autosave";
import { NoteActionsMenu } from "./note-actions-menu";
import { TagInput } from "./tag-input";
import { ShareButton } from "./share-dialog";
import { ReminderButton } from "./reminder-button";
import { VersionHistoryDialog } from "./version-history-dialog";
import { NOTE_TEMPLATES, type NoteTemplate } from "@/lib/templates";
import { track } from "@/lib/analytics";
import type { PlateEditorHandle } from "@/components/editor/plate-editor";

// Plate's NodeIdPlugin stamps random ids onto nodes, so a server render never
// matches the client one and React throws away the whole tree on hydration.
// The editor is interactive-only anyway (it also drags in react-dnd), so load
// it on the client and skip the mismatch entirely.
const PlateEditor = dynamic(
  () => import("@/components/editor").then((m) => m.PlateEditor),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-[calc(100vh-20rem)] w-full animate-pulse space-y-3 pt-2">
        <div className="h-4 w-3/4 rounded bg-muted" />
        <div className="h-4 w-full rounded bg-muted" />
        <div className="h-4 w-5/6 rounded bg-muted" />
      </div>
    ),
  }
);

interface NoteEditorClientProps {
  note?: Note;
  isNew?: boolean;
  /** Collection a new note is created in (from /notes/new?folderId=). */
  folderId?: string;
  /** Tags a new note starts with (from /notes/new?tag=). */
  initialTags?: string[];
  /** Open the voice recorder straight away (the "Record" app shortcut). */
  startRecording?: boolean;
}

export function NoteEditorClient({
  note,
  isNew = false,
  folderId: initialFolderId,
  initialTags,
  startRecording = false,
}: NoteEditorClientProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { byId: foldersById, flat: allFolders, tags: knownTags } = useFolders();
  const [folderId, setFolderId] = useState<string | null>(
    note?.folderId ?? initialFolderId ?? null
  );
  const folderName = folderId ? foldersById.get(folderId)?.name : undefined;
  const [title, setTitle] = useState(note?.title || "");
  const [content, setContent] = useState<unknown[]>(
    (note?.content as unknown[]) || [{ type: "p", children: [{ text: "" }] }]
  );
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [summary, setSummary] = useState(note?.summary || "");
  const [summaryHash, setSummaryHash] = useState(note?.summarySourceHash ?? null);
  // Plate seeds its value once on mount, so content inserted programmatically
  // (AI continuation, voice transcription) needs a remount to become visible.
  const [editorVersion, setEditorVersion] = useState(0);
  const editorHandle = useRef<PlateEditorHandle | null>(null);
  const [showVoiceRecorder, setShowVoiceRecorder] = useState(startRecording);
  // Legacy Blob URLs are rewritten here, so the next save stores the R2 route
  const [audioUrl] = useState(resolveAudioUrl(note?.audioUrl || ""));
  const [audioSize] = useState(note?.audioSize || undefined);
  const [audioDuration] = useState(note?.audioDuration || undefined);
  const [transcriptionStatus] = useState(note?.transcriptionStatus || "none");
  // Both start at the server-rendered value and are corrected in an effect;
  // reading navigator/localStorage during render would desync hydration.
  const [isOnline, setIsOnline] = useState(true);
  const [queuedSync, setQueuedSync] = useState(false);
  // Read after mount: sessionStorage is not available during the server render.
  const [backHref, setBackHref] = useState("/notes");
  // Plate reports selection moves through onChange too; only a different
  // document counts as an edit, or merely clicking into a note would save it
  // and bump it to the top of the list.
  const lastContentJson = useRef(JSON.stringify(content));
  // The sidebar's counts are rendered by the layout, which client navigation
  // keeps as is; refresh it on the way out if this page changed them.
  const countsChanged = useRef(false);
  useEffect(() => {
    const flag = countsChanged;
    return () => {
      if (flag.current) router.refresh();
    };
  }, [router]);

  const [tags, setTags] = useState<string[]>(
    note?.tags?.map((t) => t.name) ?? initialTags ?? []
  );
  const [isFavorite, setIsFavorite] = useState(note?.isFavorite ?? false);
  const [isArchived, setIsArchived] = useState(note?.isArchived ?? false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [isTrashed, setIsTrashed] = useState(Boolean(note?.deletedAt));
  const [shareToken, setShareToken] = useState<string | null>(note?.shareToken ?? null);
  const [remindAt, setRemindAt] = useState<Date | null>(note?.remindAt ? new Date(note.remindAt) : null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const restoreFromTrash = async () => {
    if (!noteId) return;
    try {
      const response = await fetch(`/api/notes/${noteId}/restore`, { method: "POST" });
      if (!response.ok) throw new Error();
      setIsTrashed(false);
      countsChanged.current = true;
      toast({ title: "Note restored" });
    } catch {
      toast({ title: "Couldn't restore the note", variant: "destructive" });
    }
  };
  // Controlled so Ctrl+Alt+M can open the collection picker.
  const [moveMenuOpen, setMoveMenuOpen] = useState(false);

  // Focus mode hides the sidebar and the app header. The sidebar's previous
  // state is restored on the way out (and if the editor unmounts mid-focus).
  const { open: sidebarOpen, setOpen: setSidebarOpen } = useSidebar();
  const [focusMode, setFocusMode] = useState(false);
  const sidebarWasOpen = useRef(sidebarOpen);
  const toggleFocusMode = () => {
    if (!focusMode) sidebarWasOpen.current = sidebarOpen;
    setSidebarOpen(focusMode ? sidebarWasOpen.current : false);
    setFocusMode(!focusMode);
  };
  useEffect(() => {
    if (!focusMode) return;
    const root = document.documentElement;
    root.dataset.focusMode = "";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector('[role="dialog"]')) {
        setFocusMode(false);
        setSidebarOpen(sidebarWasOpen.current);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      delete root.dataset.focusMode;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [focusMode, setSidebarOpen]);
  useEffect(() => {
    const restore = sidebarWasOpen;
    return () => {
      if (document.documentElement.dataset.focusMode !== undefined) {
        setSidebarOpen(restore.current);
      }
    };
  }, [setSidebarOpen]);

  const plainText = useMemo(() => extractPlainText(content), [content]);
  const wordCount = useMemo(() => plainText.split(/\s+/).filter(Boolean).length, [plainText]);

  // The template a new note started from, reported with note_created.
  const templateUsed = useRef<string | undefined>(undefined);
  // Voice recordings go into the content as blocks, not the legacy audioUrl.
  const recordedVoice = useRef(false);

  const { noteId, status, isDirty, markDirty, saveNow, discard } = useNoteAutosave({
    initialNoteId: note?.id,
    draft: {
      title,
      content,
      folderId,
      audioUrl,
      audioSize,
      audioDuration,
      transcriptionStatus,
      tags,
    },
    onCreated: (id) => {
      countsChanged.current = true;
      // Counts and choices only: never the title or text.
      track("note_created", {
        source: "editor",
        template: templateUsed.current,
        has_audio: Boolean(audioUrl) || recordedVoice.current,
        tag_count: tags.length,
        in_collection: Boolean(folderId),
      });
      // Swap the URL without a navigation: routing to /notes/[id] would mount
      // a fresh editor mid-sentence and drop whatever was typed meanwhile.
      window.history.replaceState(null, "", `/notes/${id}`);
    },
  });

  useEffect(() => {
    setIsOnline(navigator.onLine);
    setQueuedSync(localStorage.getItem("notely-sync-queued") === "1");
    setBackHref(lastListUrl());
  }, []);

  // Editor shortcuts. Handlers are read through a ref so the listener is
  // registered once and still calls the latest closures.
  const shortcutHandlers = useRef({
    complete: () => {},
    voice: () => {},
    focus: () => {},
    star: () => {},
    move: () => {},
  });
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.repeat) return;
      const key = e.key.toLowerCase();
      if (key === "j" && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        shortcutHandlers.current.complete();
      } else if (key === "v" && e.altKey) {
        e.preventDefault();
        shortcutHandlers.current.voice();
      } else if (key === "f" && e.shiftKey && !e.altKey) {
        e.preventDefault();
        shortcutHandlers.current.focus();
      } else if (key === "s" && e.altKey) {
        e.preventDefault();
        shortcutHandlers.current.star();
      } else if (key === "m" && e.altKey) {
        e.preventDefault();
        shortcutHandlers.current.move();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  // Escape closes the voice recorder overlay.
  useEffect(() => {
    if (!showVoiceRecorder) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowVoiceRecorder(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [showVoiceRecorder]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);

      if (localStorage.getItem("notely-sync-queued") === "1") {
        setQueuedSync(true);
        toast({
          title: "Back online",
          description: "Syncing queued changes now.",
        });

        // Clear queued badge after a short delay; the SW handles actual replay.
        setTimeout(() => {
          setQueuedSync(false);
          localStorage.removeItem("notely-sync-queued");
        }, 4000);
      }
    };

    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [toast]);

  // The service worker answered 202: the write is parked in its outbox.
  useEffect(() => {
    if (status === "queued") {
      setQueuedSync(true);
      localStorage.setItem("notely-sync-queued", "1");
    }
  }, [status]);

  const handleSave = async () => {
    const ok = await saveNow();
    if (!ok) {
      const online = navigator.onLine;
      toast({
        title: online ? "Couldn't save" : "Offline",
        description: online
          ? "Your changes are still here. Please try again."
          : "Your changes are kept here and will save when you're back online.",
        variant: online ? "destructive" : "default",
      });
    }
  };

  const handleMove = async (targetFolderId: string | null) => {
    const previous = folderId;
    setFolderId(targetFolderId);
    // An unsaved note just remembers the choice and sends it on create.
    if (!noteId) return;

    try {
      const response = await fetch(`/api/notes/${noteId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId: targetFolderId }),
      });
      if (!response.ok) throw new Error();
      // Refresh the sidebar counts. Not for a note created on this page: its
      // URL was swapped by hand, so a refresh would remount the editor. The
      // unmount refresh covers it instead.
      if (isNew) countsChanged.current = true;
      else router.refresh();
      toast({
        title: targetFolderId
          ? `Moved to ${foldersById.get(targetFolderId)?.name ?? "collection"}`
          : "Removed from collection",
      });
    } catch {
      setFolderId(previous);
      toast({
        title: "Couldn't move the note",
        description: "Please try again.",
        variant: "destructive",
      });
    }
  };

  // Puts an earlier version back. Pending edits are saved first, and the
  // PATCH asks the server to keep the text being replaced as a version, so
  // a restore can itself be undone from the history.
  const restoreVersion = async (version: { title: string; content: unknown[] }) => {
    if (!noteId) return;
    await saveNow();
    const response = await fetch(`/api/notes/${noteId}?snapshot=1`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: version.title, content: version.content }),
    });
    if (!response.ok) {
      toast({ title: "Couldn't restore that version", variant: "destructive" });
      return;
    }
    setTitle(version.title);
    setContent(version.content);
    lastContentJson.current = JSON.stringify(version.content);
    setEditorVersion((v) => v + 1);
    toast({ title: "Version restored" });
  };

  // Smaller AI helpers from the AI menu. One runs at a time.
  const [aiTask, setAiTask] = useState<"title" | "actions" | "tags" | "folder" | null>(null);
  const runAiTask = async (task: "title" | "actions" | "tags" | "folder") => {
    if (!plainText.trim()) {
      toast({ title: "Write something first", variant: "destructive" });
      return;
    }
    setAiTask(task);
    try {
      if (task === "title") {
        const { title: suggested } = await aiAssist<{ title: string }>("title", { text: plainText });
        if (suggested) {
          setTitle(suggested);
          markDirty();
          toast({ title: "Title suggested", description: suggested });
        }
      } else if (task === "actions") {
        const { items } = await aiAssist<{ items: string[] }>("actions", { text: plainText });
        if (!items.length) {
          toast({ title: "No action items found" });
        } else if (editorHandle.current) {
          editorHandle.current.insertBlocks(
            [
              { type: "h3", children: [{ text: "Action items" }] },
              ...items.map((text) => ({ type: "action_item", checked: false, children: [{ text }] })),
            ],
            "end"
          );
          toast({ title: `Added ${items.length} action ${items.length === 1 ? "item" : "items"}` });
        }
      } else if (task === "folder") {
        const { folder: suggested } = await aiAssist<{ folder: string | null }>("folder", {
          text: `${title}\n${plainText}`,
          folders: allFolders.map((f) => f.name),
        });
        const target = suggested ? allFolders.find((f) => f.name === suggested) : undefined;
        if (!target) toast({ title: "No collection seems to fit" });
        else if (target.id === folderId) toast({ title: `Already in ${target.name}` });
        else await handleMove(target.id);
      } else {
        const { tags: suggested } = await aiAssist<{ tags: string[] }>("tags", {
          text: `${title}\n${plainText}`,
          existing: knownTags.map((t) => t.name),
        });
        const fresh = suggested.filter((t) => !tags.includes(t));
        if (!fresh.length) toast({ title: "No new tags to suggest" });
        else {
          await handleTagsChange([...tags, ...fresh].slice(0, 20));
          toast({ title: "Tags added", description: fresh.map((t) => `#${t}`).join(" ") });
        }
      }
    } catch (error) {
      toast({
        title: "The AI couldn't help this time",
        description: error instanceof Error ? error.message : undefined,
        variant: "destructive",
      });
    } finally {
      setAiTask(null);
    }
  };

  const toggleFavoriteFromKeyboard = async () => {
    if (!noteId) return;
    const next = !isFavorite;
    setIsFavorite(next);
    try {
      const response = await fetch(`/api/notes/${noteId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isFavorite: next }),
      });
      if (!response.ok) throw new Error();
      toast({ title: next ? "Added to favorites" : "Removed from favorites" });
    } catch {
      setIsFavorite(!next);
      toast({ title: "Couldn't update favorites", variant: "destructive" });
    }
  };

  const handleTagsChange = async (next: string[]) => {
    const previous = tags;
    setTags(next);
    // Not created yet: the tags go with the create.
    if (!noteId) return;

    try {
      const response = await fetch(`/api/notes/${noteId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tags: next }),
      });
      if (!response.ok) throw new Error();
      // New tags and counts show up in the sidebar.
      if (isNew) countsChanged.current = true;
      else router.refresh();
    } catch {
      setTags(previous);
      toast({
        title: "Couldn't update tags",
        description: "Please try again.",
        variant: "destructive",
      });
    }
  };

  // Templates are offered only on a brand-new note that is still empty.
  const showTemplates = isNew && !noteId && !title && !plainText;
  const applyTemplate = (template: NoteTemplate) => {
    templateUsed.current = template.id;
    const blocks = template.content();
    setTitle(template.title());
    setContent(blocks);
    lastContentJson.current = JSON.stringify(blocks);
    setEditorVersion((v) => v + 1);
    markDirty();
  };

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setTitle(e.target.value);
    markDirty();
  };

  const handleContentChange = (value: unknown[]) => {
    const json = JSON.stringify(value);
    if (json === lastContentJson.current) return;
    lastContentJson.current = json;

    // A #hashtag just finished in the text becomes a tag on the note.
    const fresh = newHashtags(plainText, extractPlainText(value)).filter((t) => !tags.includes(t));
    if (fresh.length && tags.length < 20) void handleTagsChange([...tags, ...fresh].slice(0, 20));

    setContent(value);
    markDirty();
  };

  const handleAiSummarize = async () => {
    if (!noteId) {
      toast({
        title: "Nothing to summarize yet",
        description: "Write something first.",
        variant: "destructive",
      });
      return;
    }

    setIsSummarizing(true);

    try {
      const response = await fetch("/api/ai/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ noteId, content }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "Failed to generate summary.");
      }

      setSummary(data.summary);
      setSummaryHash(data.summarySourceHash ?? null);

      toast({
        title: "Summary generated",
        description: "AI has summarized your note.",
      });
    } catch (error) {
      toast({
        title: "Couldn't summarize",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSummarizing(false);
    }
  };

  // Inserts paragraphs through the editor (undoable, cursor kept). The
  // editor's onChange then records them like typed text. Falls back to a
  // remount only if the editor has not loaded yet.
  const appendBlocks = (text: string, where: "cursor" | "end" = "end") => {
    const blocks = text
      .split(/\n{2,}/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean)
      .map((paragraph) => ({ type: "p", children: [{ text: paragraph }] }));

    if (!blocks.length) return;

    if (editorHandle.current) {
      editorHandle.current.insertBlocks(blocks, where);
      return;
    }

    setContent((prev) => {
      const next = [...prev, ...blocks];
      lastContentJson.current = JSON.stringify(next);
      return next;
    });
    setEditorVersion((v) => v + 1);
    markDirty();
  };

  // Continue writing streams into a suggestion card; nothing touches the
  // note until it is accepted.
  const [suggestion, setSuggestion] = useState<{ text: string; done: boolean } | null>(null);
  const suggestionAbort = useRef<AbortController | null>(null);

  const handleAiComplete = async () => {
    if (isCompleting) return;

    setIsCompleting(true);
    setSuggestion({ text: "", done: false });
    const controller = new AbortController();
    suggestionAbort.current = controller;
    const request = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content }),
      signal: controller.signal,
    };

    try {
      const response = await fetch("/api/ai/complete/stream", request);
      if (!response.ok || !response.body) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Failed to continue writing.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let text = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
        setSuggestion({ text, done: false });
      }

      // A stream that ends empty hides the reason (quota, bad key, ...);
      // the non-streaming route reports it.
      if (!text.trim()) {
        const retry = await fetch("/api/ai/complete", request);
        const data = await retry.json().catch(() => ({}));
        if (!retry.ok) throw new Error(data.error || "Failed to continue writing.");
        if (!data.completion?.trim()) throw new Error("The AI returned an empty continuation.");
        text = data.completion;
      }
      setSuggestion({ text: text.trim(), done: true });
    } catch (error) {
      if (controller.signal.aborted) return;
      setSuggestion(null);
      toast({
        title: "Couldn't continue writing",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      if (suggestionAbort.current === controller) suggestionAbort.current = null;
      setIsCompleting(false);
    }
  };

  const acceptSuggestion = () => {
    if (!suggestion?.done || !suggestion.text) return;
    appendBlocks(suggestion.text, "cursor");
    setSuggestion(null);
  };
  const discardSuggestion = () => {
    suggestionAbort.current?.abort();
    setSuggestion(null);
  };

  // Tab accepts and Esc discards while a suggestion is showing.
  useEffect(() => {
    if (!suggestion) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        discardSuggestion();
      } else if (e.key === "Tab" && suggestion.done) {
        e.preventDefault();
        acceptSuggestion();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  });

  // A note holds one recording, and a new one replaces it (the server then
  // deletes the old file), so ask first.
  // Each recording is added as its own block, so nothing is replaced.
  const openVoiceRecorder = () => setShowVoiceRecorder(true);

  useEffect(() => {
    shortcutHandlers.current = {
      complete: handleAiComplete,
      voice: openVoiceRecorder,
      focus: toggleFocusMode,
      star: toggleFavoriteFromKeyboard,
      move: () => setMoveMenuOpen(true),
    };
  });

  const handleTranscriptionComplete = (data: {
    transcription: string;
    audioUrl: string;
    audioSize: number;
    audioDuration: number | null;
  }) => {
    recordedVoice.current = true;
    track("voice_note_recorded", {
      duration_s: data.audioDuration == null ? undefined : Math.round(data.audioDuration),
      size_kb: Math.round(data.audioSize / 1024),
      new_note: !noteId,
    });
    // The recording goes into the note as a block, followed by its
    // transcript, so a note can hold any number of recordings.
    const transcript = data.transcription
      .split(/\n{2,}/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean)
      .map((paragraph) => ({ type: "p", children: [{ text: paragraph }] }));
    const blocks = [
      {
        type: "audio",
        url: data.audioUrl,
        size: data.audioSize,
        duration: data.audioDuration,
        children: [{ text: "" }],
      },
      ...transcript,
    ];
    if (editorHandle.current) {
      editorHandle.current.insertBlocks(blocks, "end");
    } else {
      setContent((prev) => {
        const next = [...prev, ...blocks];
        lastContentJson.current = JSON.stringify(next);
        return next;
      });
      setEditorVersion((v) => v + 1);
      markDirty();
    }

    // An untitled note gets a title from what was said.
    if (!title.trim() && data.transcription.trim()) {
      aiAssist<{ title: string }>("title", { text: data.transcription })
        .then(({ title: suggested }) => {
          if (suggested) {
            setTitle((current) => current || suggested);
            markDirty();
          }
        })
        .catch(() => undefined);
    }

    // Close recorder
    setShowVoiceRecorder(false);

    toast({
      title: "Voice note added",
      description: "Your recording has been transcribed and added to the note.",
    });
  };

  return (
    <div className="min-h-screen w-full bg-background">
      {/* Minimal top bar - Notion style */}
      {/* sticky, not fixed: a fixed bar is positioned against the viewport and
          so runs underneath the sidebar instead of sitting inside the inset. */}
      <div className="sticky top-0 z-40 h-12 flex items-center justify-between gap-2 px-4 sm:px-6 border-b bg-background/80 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
            <Link href={backHref} aria-label="Back to notes">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          {!isOnline && (
            <span className="text-xs text-amber-700 bg-amber-100 border border-amber-200 dark:text-amber-300 dark:bg-amber-950/50 dark:border-amber-900 rounded-full px-2 py-0.5">
              Offline, changes will sync later
            </span>
          )}
          {queuedSync && isOnline && (
            <span className="text-xs text-emerald-700 bg-emerald-100 border border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/50 dark:border-emerald-900 rounded-full px-2 py-0.5">
              Syncing queued changes…
            </span>
          )}
          {isArchived && (
            <span className="text-xs text-muted-foreground bg-muted rounded-full px-2 py-0.5">
              Archived
            </span>
          )}
          <SaveIndicator status={status} isDirty={isDirty} onRetry={handleSave} />
        </div>
        <div className="flex items-center gap-2">
          <DropdownMenu open={moveMenuOpen} onOpenChange={setMoveMenuOpen}>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 max-w-[11rem] text-muted-foreground"
                title="Move to collection (Ctrl+Alt+M)"
              >
                <FolderClosed className="h-3 w-3 sm:mr-2 shrink-0" />
                <span className="hidden sm:inline truncate">
                  {folderName ?? "No collection"}
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52 max-h-80 overflow-y-auto">
              <MoveToMenuItems currentFolderId={folderId} onMove={handleMove} />
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
                disabled={isCompleting || isSummarizing || aiTask !== null}
              >
                {isCompleting || isSummarizing || aiTask !== null ? (
                  <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="mr-2 h-3 w-3" />
                )}
                <span className="hidden sm:inline">AI</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={handleAiComplete} disabled={isCompleting}>
                <Wand2 className="mr-2 h-4 w-4" />
                {isCompleting ? "Writing..." : "Continue writing"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleAiSummarize} disabled={isSummarizing}>
                <FileText className="mr-2 h-4 w-4" />
                {isSummarizing ? "Summarizing..." : "Summarize note"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => runAiTask("title")} disabled={aiTask !== null}>
                <Heading className="mr-2 h-4 w-4" />
                {aiTask === "title" ? "Thinking..." : "Suggest a title"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => runAiTask("actions")} disabled={aiTask !== null}>
                <ListChecks className="mr-2 h-4 w-4" />
                {aiTask === "actions" ? "Finding tasks..." : "Extract action items"}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => runAiTask("tags")}
                disabled={aiTask !== null || !noteId}
              >
                <Tags className="mr-2 h-4 w-4" />
                {aiTask === "tags" ? "Thinking..." : "Suggest tags"}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => runAiTask("folder")}
                disabled={aiTask !== null || allFolders.length === 0}
              >
                <FolderClosed className="mr-2 h-4 w-4" />
                {aiTask === "folder" ? "Thinking..." : "Suggest a collection"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            onClick={openVoiceRecorder}
            variant="outline"
            size="sm"
            className="h-8"
          >
            <Mic className="mr-2 h-3 w-3" />
            <span className="hidden sm:inline">Voice Note</span>
          </Button>
          <Button
            onClick={handleSave}
            disabled={status === "saving"}
            size="sm"
            className="h-8"
          >
            {status === "saving" ? (
              <>
                <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                Saving
              </>
            ) : (
              <>
                <Save className="mr-2 h-3 w-3" />
                Save
              </>
            )}
          </Button>
          <ReminderButton
            noteId={isTrashed ? undefined : noteId}
            remindAt={remindAt}
            onChange={setRemindAt}
          />
          <ShareButton
            noteId={isTrashed ? undefined : noteId}
            shareToken={shareToken}
            onShareTokenChange={setShareToken}
          />
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground"
            onClick={toggleFocusMode}
            aria-pressed={focusMode}
            aria-label={focusMode ? "Exit focus mode" : "Focus mode"}
            title={focusMode ? "Exit focus mode (Esc)" : "Focus mode (Ctrl+Shift+F)"}
          >
            {focusMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
          <NoteActionsMenu
            noteId={noteId}
            title={title}
            isFavorite={isFavorite}
            isArchived={isArchived}
            onFavoriteChange={setIsFavorite}
            onArchiveChange={(archived) => {
              setIsArchived(archived);
              countsChanged.current = true;
            }}
            beforeDuplicate={saveNow}
            onDuplicated={(id) => {
              countsChanged.current = true;
              router.push(`/notes/${id}`);
            }}
            onDeleted={() => {
              discard();
              countsChanged.current = true;
              router.push(backHref);
            }}
            isTrashed={isTrashed}
            onExport={() => downloadText(exportFileName(title), plateToMarkdown(content, title))}
            onShowHistory={() => setHistoryOpen(true)}
            onPrint={async () => {
              // The print view reads the saved note, so save first.
              const tab = window.open("about:blank", "_blank");
              await saveNow();
              if (tab && noteId) tab.location.href = `/print/${noteId}`;
            }}
            confirmDeleteOpen={confirmDeleteOpen}
            onConfirmDeleteOpenChange={setConfirmDeleteOpen}
          />
        </div>
      </div>

      {isTrashed && (
        <div className="flex flex-wrap items-center justify-center gap-3 border-b border-destructive/20 bg-destructive/5 px-4 py-2 text-sm">
          <span className="text-muted-foreground">
            This note is in the Trash and will be deleted for good 30 days after it was moved there.
          </span>
          <Button size="sm" variant="outline" className="h-7" onClick={restoreFromTrash}>
            Restore
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-destructive hover:text-destructive"
            onClick={() => setConfirmDeleteOpen(true)}
          >
            Delete forever
          </Button>
        </div>
      )}

      <VersionHistoryDialog
        noteId={noteId}
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        onRestore={restoreVersion}
      />

      {suggestion && (
        <div
          className="fixed bottom-6 left-1/2 z-50 w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2 rounded-xl border bg-popover p-4 shadow-xl"
          role="dialog"
          aria-label="AI suggestion"
        >
          <div className="mb-2 flex items-center gap-2 text-xs font-medium text-indigo-600 dark:text-indigo-400">
            {suggestion.done ? <Sparkles className="h-3.5 w-3.5" /> : <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {suggestion.done ? "Suggested continuation" : "AI is writing..."}
          </div>
          <p className="max-h-60 overflow-y-auto whitespace-pre-wrap text-sm text-foreground/80" aria-live="polite">
            {suggestion.text || "\u00a0"}
            {!suggestion.done && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-foreground/40 align-text-bottom" />}
          </p>
          <div className="mt-3 flex items-center justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={discardSuggestion}>
              Discard <kbd className="ml-1.5 text-[10px] text-muted-foreground">Esc</kbd>
            </Button>
            <Button size="sm" variant="outline" disabled={!suggestion.done} onClick={() => void handleAiComplete()}>
              Try again
            </Button>
            <Button size="sm" disabled={!suggestion.done} onClick={acceptSuggestion}>
              Insert <kbd className="ml-1.5 text-[10px] opacity-70">Tab</kbd>
            </Button>
          </div>
        </div>
      )}

      {/* Voice Note Recorder Modal */}
      {showVoiceRecorder && (
        <div
          className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Voice note recorder"
          onClick={() => setShowVoiceRecorder(false)}
        >
          <div className="w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <VoiceNoteRecorder
              onTranscriptionComplete={handleTranscriptionComplete}
              onCancel={() => setShowVoiceRecorder(false)}
            />
          </div>
        </div>
      )}

      {/* Notion-style editor container */}
      <div>
        <div className="max-w-[900px] mx-auto px-5 py-8 sm:px-12 sm:py-12 lg:px-24 lg:py-16">
          {/* Title - Notion style. The size override has to be md:, not sm:,
              because the Input primitive ends its own class list with
              md:text-sm, which otherwise wins the cascade on every desktop
              viewport and renders the title at 14px. */}
          <Input
            value={title}
            onChange={handleTitleChange}
            maxLength={300}
            onKeyDown={(e) => {
              // Escape from the title leaves the note (it is saved on unmount).
              if (e.key === "Escape") router.push(backHref);
              // Enter moves on to the body rather than doing nothing.
              if (e.key === "Enter") {
                e.preventDefault();
                document.querySelector<HTMLElement>(".notion-editor")?.focus();
              }
            }}
            placeholder="Untitled"
            className="ph-no-capture text-3xl md:text-[2.5em] font-bold border-none shadow-none px-0 mb-2 focus-visible:ring-0 placeholder:text-muted-foreground/30 bg-transparent h-auto py-1 leading-tight"
          />

          <TagInput value={tags} onChange={handleTagsChange} />

          {showTemplates && (
            <div className="mb-6 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">Start from a template:</span>
              {NOTE_TEMPLATES.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => applyTemplate(template)}
                  className="rounded-full border border-border/60 px-3 py-1 text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                >
                  {template.label}
                </button>
              ))}
            </div>
          )}

          {/* Summary (if exists) */}
          {summary && (
            <div className="mb-4 rounded-lg bg-indigo-50 dark:bg-indigo-950/30 p-4 border border-indigo-200 dark:border-indigo-800">
              <div className="mb-2 flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                  AI Summary
                </h3>
                {/* Summaries saved before hashes existed have no hash and
                    are not flagged, since there is nothing to compare. */}
                {summaryHash &&
                  summaryHash !== summarySourceHash(plainText) && (
                    <button
                      type="button"
                      onClick={handleAiSummarize}
                      disabled={isSummarizing}
                      className="text-xs text-indigo-600 hover:underline disabled:opacity-50 dark:text-indigo-400"
                    >
                      {isSummarizing ? "Updating…" : "Out of date. Regenerate"}
                    </button>
                  )}
              </div>
              <p className="text-sm text-indigo-600 dark:text-indigo-400">{summary}</p>
            </div>
          )}

          {/* Audio Player (if note has audio) */}
          {audioUrl && (
            <div className="mb-4">
              <div className="flex items-center gap-2 mb-2">
                <Mic className="h-4 w-4 text-primary" />
                <span className="text-sm font-medium">Voice Note</span>
              </div>
              <AudioPlayer audioUrl={audioUrl} duration={audioDuration} />
            </div>
          )}

          {/* Editor. ph-no-capture keeps it out of session replays and click events. */}
          <div className="ph-no-capture">
            <PlateEditor
              key={editorVersion}
              handleRef={editorHandle}
              initialValue={content}
              onChange={handleContentChange}
              onSave={handleSave}
            />
          </div>

          <Backlinks noteId={noteId} />

          {wordCount > 0 && (
            <p className="mt-8 text-xs text-muted-foreground/70" aria-live="off">
              {wordCount.toLocaleString()} {wordCount === 1 ? "word" : "words"}
              {" · "}
              {Math.max(1, Math.round(wordCount / 200))} min read
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** "Linked from": the notes that link here with [[ ]]. */
function Backlinks({ noteId }: { noteId?: string }) {
  const [links, setLinks] = useState<{ id: string; title: string }[]>([]);
  useEffect(() => {
    if (!noteId) return;
    let cancelled = false;
    fetch(`/api/notes/${noteId}/backlinks`)
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => !cancelled && setLinks(list))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [noteId]);

  if (!links.length) return null;
  return (
    <div className="mt-10 border-t pt-4">
      <h3 className="mb-2 text-xs font-medium uppercase tracking-widest text-muted-foreground">
        Linked from
      </h3>
      <ul className="flex flex-wrap gap-2">
        {links.map((l) => (
          <li key={l.id}>
            <Link
              href={`/notes/${l.id}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-border/60 px-3 py-1 text-sm text-muted-foreground hover:border-primary/40 hover:text-foreground"
            >
              <FileText className="h-3.5 w-3.5" />
              {l.title || "Untitled"}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SaveIndicator({
  status,
  isDirty,
  onRetry,
}: {
  status: SaveStatus;
  isDirty: boolean;
  onRetry: () => void;
}) {
  if (status === "error") {
    return (
      <button
        type="button"
        onClick={onRetry}
        className="text-xs text-destructive hover:underline"
      >
        Couldn&apos;t save. Retry
      </button>
    );
  }
  if (status === "offline") {
    return <span className="text-xs text-amber-700 dark:text-amber-400">Not saved yet (offline)</span>;
  }

  let label: string | null = null;
  if (status === "saving") label = "Saving…";
  else if (isDirty) label = "Unsaved changes";
  else if (status === "queued") label = "Saved offline";
  else if (status === "saved") label = "Saved";

  return label ? (
    <span className="text-xs text-muted-foreground" aria-live="polite">
      {label}
    </span>
  ) : null;
}
