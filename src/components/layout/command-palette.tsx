"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Archive,
  FileText,
  Hash,
  Keyboard,
  Moon,
  Plus,
  Search,
  Settings,
  Sparkles,
  Star,
  Sun,
  Trash2,
  X,
  MessageCircleQuestion,
} from "lucide-react";

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { useFolders } from "@/components/folders/folders-context";
import { OPEN_SHORTCUTS_EVENT } from "@/lib/shortcuts";
import { FolderIcon } from "@/components/folders/folder-icon";

interface NoteHit {
  id: string;
  title: string;
  folder?: { name: string } | null;
}

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Ctrl+K: search notes (text or AI, scoped to the current list), jump to a
 * note by title, go to any list, collection or tag, or run an action.
 */
export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { resolvedTheme, setTheme } = useTheme();
  const { flat: folders, byId: foldersById, tags } = useFolders();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<NoteHit[]>([]);
  const [searchEverywhere, setSearchEverywhere] = useState(false);

  // Searching from inside a collection, Favorites or the Archive searches
  // just that list unless the user widens it.
  const onList = pathname === "/notes";
  const scopeFolderId = onList ? searchParams.get("folderId") : null;
  const filterParam = onList ? searchParams.get("filter") : null;
  const scopeFilter = filterParam === "favorites" || filterParam === "archive" ? filterParam : null;
  const scopeLabel = scopeFolderId
    ? foldersById.get(scopeFolderId)?.name ?? "this collection"
    : scopeFilter === "favorites"
      ? "Favorites"
      : scopeFilter === "archive"
        ? "Archive"
        : null;
  const scoped = Boolean(scopeLabel) && !searchEverywhere;

  // Title matches as you type (debounced; the server does the matching).
  const trimmed = query.trim();
  useEffect(() => {
    if (!open || trimmed.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/notes?limit=8&q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (!response.ok) return;
        const notes: NoteHit[] = await response.json();
        setHits(notes.slice(0, 8));
      } catch {
        // Aborted or offline: keep whatever was shown.
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, trimmed]);

  const close = () => {
    onOpenChange(false);
    setQuery("");
    setHits([]);
    setSearchEverywhere(false);
  };

  const go = (href: string) => {
    close();
    router.push(href);
  };

  const search = (ai: boolean) => {
    const params = new URLSearchParams({ q: trimmed });
    if (ai) params.set("ai", "true");
    if (scoped && scopeFolderId) params.set("folderId", scopeFolderId);
    if (scoped && scopeFilter) params.set("filter", scopeFilter);
    go(`/notes?${params}`);
  };

  const newNoteHref = scopeFolderId
    ? `/notes/new?folderId=${encodeURIComponent(scopeFolderId)}`
    : "/notes/new";

  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      title="Search and commands"
      description="Search your notes, jump to a list or run a command"
      className="sm:max-w-[600px]"
    >
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder="Search notes or type a command..."
      />
      {scopeLabel && (
        <div className="flex items-center gap-2 border-b px-3 py-2 text-xs text-muted-foreground">
          {scoped ? (
            <>
              <span>Searching in</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
                {scopeLabel}
                <button
                  type="button"
                  onClick={() => setSearchEverywhere(true)}
                  aria-label="Search all notes instead"
                  className="rounded-full hover:bg-primary/20"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setSearchEverywhere(false)}
              className="hover:text-foreground hover:underline"
            >
              Search only in {scopeLabel}
            </button>
          )}
        </div>
      )}
      <CommandList className="max-h-[420px]">
        <CommandEmpty>No matching commands.</CommandEmpty>

        {trimmed && (
          <CommandGroup heading="Search" forceMount>
            <CommandItem value={`search ${trimmed}`} forceMount onSelect={() => search(false)}>
              <Search />
              Search notes for &ldquo;{trimmed}&rdquo;
              {scoped && <span className="text-muted-foreground">in {scopeLabel}</span>}
            </CommandItem>
            <CommandItem value={`ai search ${trimmed}`} forceMount onSelect={() => search(true)}>
              <Sparkles />
              AI search for &ldquo;{trimmed}&rdquo;
            </CommandItem>
            <CommandItem
              value={`ask ${trimmed}`}
              forceMount
              onSelect={() => go(`/ask?q=${encodeURIComponent(trimmed)}`)}
            >
              <MessageCircleQuestion />
              Ask your notes: &ldquo;{trimmed}&rdquo;
            </CommandItem>
          </CommandGroup>
        )}

        {trimmed.length >= 2 && hits.length > 0 && (
          <CommandGroup heading="Notes" forceMount>
            {hits.map((note) => (
              <CommandItem
                key={note.id}
                value={`note ${note.id} ${note.title}`}
                forceMount
                onSelect={() => go(`/notes/${note.id}`)}
              >
                <FileText />
                <span className="truncate">{note.title || "Untitled"}</span>
                {note.folder && (
                  <span className="ml-auto truncate text-xs text-muted-foreground">
                    {note.folder.name}
                  </span>
                )}
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        <CommandGroup heading="Actions">
          <CommandItem value="new note create" onSelect={() => go(newNoteHref)}>
            <Plus />
            New note
            <CommandShortcut>C</CommandShortcut>
          </CommandItem>
          <CommandItem
            value="toggle theme dark light mode"
            onSelect={() => {
              setTheme(resolvedTheme === "dark" ? "light" : "dark");
              close();
            }}
          >
            {resolvedTheme === "dark" ? <Sun /> : <Moon />}
            Switch to {resolvedTheme === "dark" ? "light" : "dark"} mode
          </CommandItem>
          <CommandItem
            value="keyboard shortcuts help"
            onSelect={() => {
              close();
              window.dispatchEvent(new Event(OPEN_SHORTCUTS_EVENT));
            }}
          >
            <Keyboard />
            Keyboard shortcuts
            <CommandShortcut>?</CommandShortcut>
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />
        <CommandGroup heading="Go to">
          <CommandItem value="go all notes" onSelect={() => go("/notes")}>
            <FileText />
            All Notes
          </CommandItem>
          <CommandItem value="go favorites starred" onSelect={() => go("/notes?filter=favorites")}>
            <Star />
            Favorites
          </CommandItem>
          <CommandItem value="go archive" onSelect={() => go("/notes?filter=archive")}>
            <Archive />
            Archive
          </CommandItem>
          <CommandItem value="go trash deleted" onSelect={() => go("/notes?filter=trash")}>
            <Trash2 />
            Trash
          </CommandItem>
          <CommandItem value="go settings preferences" onSelect={() => go("/settings")}>
            <Settings />
            Settings
          </CommandItem>
          {folders.map((folder) => (
            <CommandItem
              key={folder.id}
              value={`collection ${folder.name} ${folder.id}`}
              onSelect={() => go(`/notes?folderId=${folder.id}`)}
            >
              <FolderIcon icon={folder.icon} color={folder.color} />
              {folder.name}
            </CommandItem>
          ))}
          {tags.map((tag) => (
            <CommandItem
              key={tag.id}
              value={`tag ${tag.name}`}
              onSelect={() => go(`/notes?tag=${encodeURIComponent(tag.name)}`)}
            >
              <Hash />
              {tag.name}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
