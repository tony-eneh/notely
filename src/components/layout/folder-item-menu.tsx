"use client";

import { FolderPlus, MoreHorizontal, Pencil, Trash2 } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface FolderItemMenuProps {
  name: string;
  /** Sub-collections can only be made under top-level collections. */
  canAddChild: boolean;
  onEdit: () => void;
  onAddChild: () => void;
  onDelete: () => void;
}

/** The "..." menu beside a collection in the sidebar. */
export function FolderItemMenu({ name, canAddChild, onEdit, onAddChild, onDelete }: FolderItemMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Actions for ${name}`}
          className="flex h-7 w-6 shrink-0 items-center justify-center rounded text-sidebar-foreground/50 opacity-0 transition-opacity hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:opacity-100 group-hover/folder:opacity-100 data-[state=open]:opacity-100 pointer-coarse:opacity-100"
        >
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="right" className="w-48">
        <DropdownMenuItem onClick={onEdit} className="gap-2">
          <Pencil className="h-4 w-4" />
          Rename or recolour
        </DropdownMenuItem>
        {canAddChild && (
          <DropdownMenuItem onClick={onAddChild} className="gap-2">
            <FolderPlus className="h-4 w-4" />
            New sub-collection
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onDelete} className="gap-2 text-destructive focus:text-destructive">
          <Trash2 className="h-4 w-4" />
          Delete collection
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
