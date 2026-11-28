"use client";

import { Check, FolderClosed, FolderInput, FolderMinus } from "lucide-react";

import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { useFolders } from "./folders-context";

interface MoveToMenuItemsProps {
  currentFolderId: string | null | undefined;
  onMove: (folderId: string | null) => void;
}

/** The list of destinations, for use inside any dropdown or submenu. */
export function MoveToMenuItems({ currentFolderId, onMove }: MoveToMenuItemsProps) {
  const { flat } = useFolders();

  return (
    <>
      <DropdownMenuItem
        className="gap-2"
        disabled={!currentFolderId}
        onClick={() => onMove(null)}
      >
        <FolderMinus className="h-4 w-4" />
        No collection
      </DropdownMenuItem>
      {flat.length > 0 && <DropdownMenuSeparator />}
      {flat.length === 0 && (
        <DropdownMenuItem disabled className="text-xs">
          Create a collection in the sidebar first
        </DropdownMenuItem>
      )}
      {flat.map((folder) => (
        <DropdownMenuItem
          key={folder.id}
          className="gap-2"
          style={{ paddingLeft: `${0.5 + folder.depth * 0.75}rem` }}
          disabled={folder.id === currentFolderId}
          onClick={() => onMove(folder.id)}
        >
          <FolderClosed
            className="h-4 w-4"
            style={{ color: folder.color || "var(--primary)" }}
          />
          <span className="flex-1 truncate">{folder.name}</span>
          {folder.id === currentFolderId && <Check className="h-3.5 w-3.5" />}
        </DropdownMenuItem>
      ))}
    </>
  );
}

/** "Move to..." as a submenu of an existing dropdown. */
export function MoveToSubmenu(props: MoveToMenuItemsProps) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className="gap-2">
        <FolderInput className="h-4 w-4" />
        Move to...
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-52 max-h-80 overflow-y-auto">
        <MoveToMenuItems {...props} />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
