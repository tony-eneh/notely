"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { FOLDER_COLORS } from "@/lib/folder-colors";
import { FOLDER_ICONS } from "@/components/folders/folder-icon";
import { cn } from "@/lib/utils";

export interface FolderDialogTarget {
  /** Set when editing an existing collection. */
  id?: string;
  name?: string;
  color?: string | null;
  icon?: string | null;
  /** For a new sub-collection: the parent it goes under. */
  parentId?: string | null;
  parentName?: string;
}

interface CreateFolderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Omit for a new top-level collection. */
  target?: FolderDialogTarget | null;
}

/** Create a collection (optionally inside another) or rename / recolour one. */
export function CreateFolderDialog({ open, onOpenChange, target }: CreateFolderDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px]">
        {/* Remounted per open so the fields start from the current target. */}
        {open && (
          <FolderForm
            key={target?.id ?? `new-${target?.parentId ?? "root"}`}
            target={target ?? null}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function FolderForm({ target, onDone }: { target: FolderDialogTarget | null; onDone: () => void }) {
  const router = useRouter();
  const { toast } = useToast();
  const isEdit = Boolean(target?.id);
  const [name, setName] = useState(target?.name ?? "");
  const [color, setColor] = useState<string | null>(target?.color ?? null);
  const [icon, setIcon] = useState<string>(target?.icon ?? "folder");
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || isSaving) return;

    setIsSaving(true);
    try {
      const response = await fetch(isEdit ? `/api/folders/${target!.id}` : "/api/folders", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          color,
          icon,
          ...(isEdit ? {} : { parentId: target?.parentId ?? null }),
        }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Failed to save collection");
      }

      onDone();
      // The sidebar reads folders on the server, so refresh to pick it up.
      router.refresh();

      toast({
        title: isEdit ? "Collection updated" : "Collection created",
        description: isEdit ? undefined : `“${trimmed}” is ready to use.`,
      });
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to save collection",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {isEdit ? "Edit collection" : target?.parentId ? "New sub-collection" : "New collection"}
        </DialogTitle>
        <DialogDescription>
          {target?.parentId && !isEdit
            ? `Inside “${target.parentName ?? "collection"}”.`
            : isEdit
              ? "Rename it, or pick an icon and colour."
              : "Group related notes together under a name."}
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Research, Journal, Recipes"
          maxLength={60}
          autoFocus
        />
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Icon">
          {FOLDER_ICONS.map(({ name: iconName, Icon }) => (
            <button
              key={iconName}
              type="button"
              role="radio"
              aria-checked={icon === iconName}
              aria-label={iconName}
              title={iconName}
              onClick={() => setIcon(iconName)}
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-md border transition-colors",
                icon === iconName ? "border-primary bg-primary/10" : "border-transparent hover:bg-accent"
              )}
            >
              <Icon className="h-4 w-4" style={{ color: color || "var(--primary)" }} />
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">
          <ColorSwatch label="Default" selected={color === null} onSelect={() => setColor(null)} />
          {FOLDER_COLORS.map((c) => (
            <ColorSwatch
              key={c}
              color={c}
              label={c}
              selected={color === c}
              onSelect={() => setColor(c)}
            />
          ))}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onDone} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" disabled={!name.trim() || isSaving}>
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isEdit ? "Save" : "Create"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

function ColorSwatch({
  color,
  label,
  selected,
  onSelect,
}: {
  color?: string;
  label: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={label}
      title={label}
      onClick={onSelect}
      className={cn(
        "flex h-7 w-7 items-center justify-center rounded-full ring-offset-2 ring-offset-background transition",
        selected ? "ring-2 ring-foreground/60" : "hover:ring-2 hover:ring-border",
        !color && "bg-primary"
      )}
      style={color ? { backgroundColor: color } : undefined}
    >
      {selected && <Check className="h-3.5 w-3.5 text-white drop-shadow" />}
    </button>
  );
}
