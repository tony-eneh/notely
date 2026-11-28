"use client";

import { useId, useMemo, useState } from "react";
import { Hash, X } from "lucide-react";

import { useFolders } from "@/components/folders/folders-context";
import { cn } from "@/lib/utils";

interface TagInputProps {
  value: string[];
  onChange: (tags: string[]) => void;
}

const MAX_TAGS = 20;
const MAX_LENGTH = 40;

/** Tag chips with autocomplete from the user's existing tags. */
export function TagInput({ value, onChange }: TagInputProps) {
  const { tags: known } = useFolders();
  const [draft, setDraft] = useState("");
  const [focused, setFocused] = useState(false);
  // -1 until the user arrows into the suggestions, so Enter adds what was
  // typed rather than silently swapping in a longer existing tag.
  const [highlight, setHighlight] = useState(-1);
  const listId = useId();

  const suggestions = useMemo(() => {
    const q = draft.trim().replace(/^#/, "").toLowerCase();
    return known
      .filter((t) => !value.includes(t.name))
      .filter((t) => !q || t.name.toLowerCase().includes(q))
      .slice(0, 6);
  }, [known, value, draft]);

  const add = (raw: string) => {
    const name = raw.trim().replace(/^#/, "").slice(0, MAX_LENGTH);
    setDraft("");
    setHighlight(-1);
    if (!name || value.includes(name) || value.length >= MAX_TAGS) return;
    onChange([...value, name]);
  };

  const remove = (name: string) => onChange(value.filter((t) => t !== name));

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const open = focused && suggestions.length > 0;
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const picked = open && highlight >= 0 ? suggestions[highlight]?.name : undefined;
      add(picked ?? draft);
    } else if (e.key === "Backspace" && !draft && value.length) {
      remove(value[value.length - 1]);
    } else if (e.key === "ArrowDown" && open) {
      e.preventDefault();
      setHighlight((h) => (h + 1) % suggestions.length);
    } else if (e.key === "ArrowUp" && open) {
      e.preventDefault();
      setHighlight((h) => (h <= 0 ? suggestions.length - 1 : h - 1));
    } else if (e.key === "Escape") {
      setDraft("");
      (e.target as HTMLInputElement).blur();
      e.stopPropagation();
    }
  };

  return (
    <div className="relative mb-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <Hash className="h-3.5 w-3.5 text-muted-foreground/60" aria-hidden="true" />
        {value.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs text-secondary-foreground"
          >
            {tag}
            <button
              type="button"
              onClick={() => remove(tag)}
              aria-label={`Remove tag ${tag}`}
              className="rounded-full text-muted-foreground hover:text-foreground"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {value.length < MAX_TAGS && (
          <input
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setHighlight(-1);
            }}
            onKeyDown={onKeyDown}
            onFocus={() => setFocused(true)}
            // Delay so a click on a suggestion lands before the list closes.
            onBlur={() => {
              setTimeout(() => setFocused(false), 120);
              if (draft.trim()) add(draft);
            }}
            placeholder={value.length ? "Add tag" : "Add tags"}
            aria-label="Add a tag"
            aria-autocomplete="list"
            aria-controls={listId}
            maxLength={MAX_LENGTH}
            className="min-w-[6rem] flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground/50"
          />
        )}
      </div>

      {focused && suggestions.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-5 top-full z-30 mt-1 w-56 overflow-hidden rounded-md border bg-popover py-1 text-sm shadow-md"
        >
          {suggestions.map((tag, i) => (
            <li
              key={tag.id}
              role="option"
              aria-selected={i === highlight}
              onMouseDown={(e) => {
                e.preventDefault();
                add(tag.name);
              }}
              onMouseEnter={() => setHighlight(i)}
              className={cn(
                "flex cursor-pointer items-center justify-between px-3 py-1.5",
                i === highlight && "bg-accent"
              )}
            >
              <span>{tag.name}</span>
              <span className="text-xs text-muted-foreground">{tag.count}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
