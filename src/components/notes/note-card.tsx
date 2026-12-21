"use client";

import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import {
  Star,
  MoreHorizontal,
  Trash2,
  Archive,
  FolderOpen,
  Copy,
  Pin,
  PinOff,
  RotateCcw,
  Check,
  CheckSquare,
  Bell,
} from "lucide-react";
import { MoveToSubmenu } from "@/components/folders/move-to-menu";
import { Highlight, previewAround } from "./highlight";
import { NOTE_DRAG_TYPE } from "@/components/folders/folders-context";

import { cn } from "@/lib/utils";
import { Note } from "@/types";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface NoteCardProps {
  note: Note;
  onFavorite?: (id: string, isFavorite: boolean) => void;
  onArchive?: (id: string) => void;
  onDelete?: (id: string) => void;
  onMove?: (id: string, folderId: string | null) => void;
  onDuplicate?: (id: string) => void;
  onPin?: (id: string, isPinned: boolean) => void;
  /** Trash view: take the note back out. */
  onRestore?: (id: string) => void;
  /** List view: a one-line preview. */
  compact?: boolean;
  /** Multi-select: whether this card is ticked, and whether any card is. */
  checked?: boolean;
  selectionMode?: boolean;
  onToggleChecked?: (extendRange: boolean) => void;
  /** Highlighted by keyboard navigation in the list. */
  selected?: boolean;
  /** Text search term to mark in the title and preview. */
  highlight?: string;
}

export function NoteCard({
  note,
  onFavorite,
  onArchive,
  onDelete,
  onMove,
  onDuplicate,
  onPin,
  onRestore,
  compact,
  checked = false,
  selectionMode = false,
  onToggleChecked,
  selected,
  highlight,
}: NoteCardProps) {
  const preview = note.plainText ? previewAround(note.plainText, highlight) : "Start writing...";

  return (
    // The list animates cards in and out; a second animation here only
    // doubled the work and the delay.
    <div>
      {/* Native drag so a card can be dropped on a sidebar collection. The
          link inside is what starts the drag; this wrapper tags it. (motion's
          own onDragStart is its gesture API, hence the plain div.) */}
      <div
        data-note-id={note.id}
        onDragStart={(e) => {
          e.dataTransfer.setData(NOTE_DRAG_TYPE, note.id);
          e.dataTransfer.effectAllowed = "move";
        }}
      >
      <Link
        href={`/notes/${note.id}`}
        onClick={(e) => {
          // While selecting, a click (or shift-click) ticks the card instead
          // of opening it.
          if (selectionMode && onToggleChecked) {
            e.preventDefault();
            onToggleChecked(e.shiftKey);
          }
        }}
      >
        <Card
          className={cn(
            "card-paper press group relative overflow-hidden duration-(--motion-base) hover:shadow-lg border-border/50 hover:border-primary/20",
            selected && "ring-2 ring-primary/60 border-primary/30",
            checked && "ring-2 ring-primary border-primary/40 bg-primary/5"
          )}
        >
          {onToggleChecked && (
            <button
              type="button"
              role="checkbox"
              aria-checked={checked}
              aria-label={checked ? "Deselect note" : "Select note"}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleChecked(e.shiftKey);
              }}
              className={cn(
                "absolute left-1 top-1 z-10 flex h-4 w-4 items-center justify-center rounded border bg-background transition-opacity",
                checked ? "border-primary bg-primary text-primary-foreground" : "border-border",
                selectionMode ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
              )}
            >
              {checked && <Check className="h-3 w-3" />}
            </button>
          )}
          {/* Accent Line on Hover */}
          <div className="absolute top-0 left-0 w-full h-0.5 bg-gradient-to-r from-primary/0 via-primary to-primary/0 opacity-0 group-hover:opacity-100 transition-opacity duration-(--motion-base) ease-(--ease-out)" />
          
          <CardHeader className="pb-3 pt-5 px-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  {note.remindAt && new Date(note.remindAt) > new Date() && (
                    <Bell
                      className="h-3.5 w-3.5 flex-shrink-0 text-primary"
                      aria-label={`Reminder ${new Date(note.remindAt).toLocaleString()}`}
                    />
                  )}
                  {note.isPinned && (
                    <Pin className="h-3.5 w-3.5 flex-shrink-0 text-primary" aria-label="Pinned" />
                  )}
                  {note.isFavorite && (
                    <Star className="h-3.5 w-3.5 fill-primary text-primary flex-shrink-0" />
                  )}
                  <span className="text-[11px] uppercase tracking-widest text-muted-foreground font-medium">
                    {formatDistanceToNow(new Date(note.updatedAt), { addSuffix: true })}
                  </span>
                </div>
                <h3 className="font-display text-lg font-semibold line-clamp-1 text-foreground group-hover:text-primary transition-colors duration-(--motion-fast)">
                  <Highlight text={note.title || "Untitled"} query={highlight} />
                </h3>
              </div>
              <div onClick={(e) => e.preventDefault()}>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Note actions"
                      // Hover-only reveal hides it on touch screens, where
                      // there is no hover, so always show it there. Also keep
                      // it visible while focused or open.
                      className="h-8 w-8 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 pointer-coarse:opacity-100 transition-all duration-(--motion-fast) text-muted-foreground hover:text-foreground"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    {note.deletedAt ? (
                      // In the Trash: only restore or delete for good.
                      <>
                        <DropdownMenuItem onClick={() => onRestore?.(note.id)} className="gap-2">
                          <RotateCcw className="h-4 w-4" />
                          Restore
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => onDelete?.(note.id)}
                          className="text-destructive focus:text-destructive gap-2"
                        >
                          <Trash2 className="h-4 w-4" />
                          Delete forever
                        </DropdownMenuItem>
                      </>
                    ) : (
                    <>
                    <DropdownMenuItem
                      onClick={() => onFavorite?.(note.id, !note.isFavorite)}
                      className="gap-2"
                    >
                      <Star className={cn("h-4 w-4", note.isFavorite && "fill-primary text-primary")} />
                      {note.isFavorite ? "Remove from favorites" : "Add to favorites"}
                    </DropdownMenuItem>
                    <DropdownMenuItem 
                      onClick={() => onArchive?.(note.id)}
                      className="gap-2"
                    >
                      <Archive className="h-4 w-4" />
                      {note.isArchived ? "Unarchive" : "Archive"}
                    </DropdownMenuItem>
                    {onPin && (
                      <DropdownMenuItem
                        onClick={() => onPin(note.id, !note.isPinned)}
                        className="gap-2"
                      >
                        {note.isPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                        {note.isPinned ? "Unpin" : "Pin to top"}
                      </DropdownMenuItem>
                    )}
                    {onToggleChecked && (
                      <DropdownMenuItem onClick={() => onToggleChecked(false)} className="gap-2">
                        <CheckSquare className="h-4 w-4" />
                        {checked ? "Deselect" : "Select"}
                      </DropdownMenuItem>
                    )}
                    {onDuplicate && (
                      <DropdownMenuItem onClick={() => onDuplicate(note.id)} className="gap-2">
                        <Copy className="h-4 w-4" />
                        Duplicate
                      </DropdownMenuItem>
                    )}
                    {onMove && (
                      <MoveToSubmenu
                        currentFolderId={note.folderId}
                        onMove={(folderId) => onMove(note.id, folderId)}
                      />
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => onDelete?.(note.id)}
                      className="text-destructive focus:text-destructive gap-2"
                    >
                      <Trash2 className="h-4 w-4" />
                      Move to Trash
                    </DropdownMenuItem>
                    </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-5 pb-5">
            <p
              className={cn(
                "text-sm text-muted-foreground leading-relaxed",
                compact ? "line-clamp-1 mb-2" : "line-clamp-2 mb-4"
              )}
            >
              <Highlight text={preview} query={highlight} />
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              {note.folder && (
                <Badge 
                  variant="secondary" 
                  className="text-[10px] font-medium px-2 py-0.5 bg-secondary/50"
                >
                  <FolderOpen className="mr-1 h-3 w-3" />
                  {note.folder.name}
                </Badge>
              )}
              {note.tags?.slice(0, 2).map((tag) => (
                <Badge
                  title={`#${tag.name}`}
                  key={tag.id}
                  variant="outline"
                  className="text-[10px] font-medium px-2 py-0.5"
                  style={{ 
                    borderColor: tag.color || 'var(--border)', 
                    color: tag.color || 'var(--muted-foreground)',
                    backgroundColor: tag.color ? `${tag.color}10` : 'transparent'
                  }}
                >
                  {tag.name}
                </Badge>
              ))}
              {note.tags && note.tags.length > 2 && (
                <span className="text-[10px] text-muted-foreground font-medium">
                  +{note.tags.length - 2}
                </span>
              )}
            </div>
          </CardContent>
        </Card>
      </Link>
      </div>
    </div>
  );
}
