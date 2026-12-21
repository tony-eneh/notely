"use client";

import { useState, useEffect } from "react";
import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { OPEN_SEARCH_EVENT } from "@/lib/shortcuts";
import { CommandPalette } from "./command-palette";

interface HeaderProps {
  title?: string;
}

export function Header({ title }: HeaderProps) {
  const [paletteOpen, setPaletteOpen] = useState(false);

  // Ctrl/Cmd+K toggles the palette; "/" (global shortcuts) opens it.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    const open = () => setPaletteOpen(true);
    document.addEventListener("keydown", down);
    window.addEventListener(OPEN_SEARCH_EVENT, open);
    return () => {
      document.removeEventListener("keydown", down);
      window.removeEventListener(OPEN_SEARCH_EVENT, open);
    };
  }, []);

  return (
    <header className="app-header sticky top-0 z-40 flex h-16 items-center gap-4 border-b border-border/40 bg-background/80 px-6 backdrop-blur-xl supports-[backdrop-filter]:bg-background/60">
      <SidebarTrigger className="-ml-2 text-muted-foreground hover:text-foreground transition-colors" />

      {title && (
        <div className="flex items-center gap-3">
          <div className="h-5 w-px bg-border" />
          <h1 className="font-display text-lg font-semibold text-foreground">{title}</h1>
        </div>
      )}

      <div className="ml-auto flex items-center gap-3">
        <Button
          variant="outline"
          className="relative h-10 w-10 p-0 xl:h-10 xl:w-72 xl:justify-start xl:px-4 xl:py-2 border-border/50 bg-secondary/30 hover:bg-secondary/50 hover:border-border transition-all duration-(--motion-fast)"
          onClick={() => setPaletteOpen(true)}
          aria-label="Search notes and commands"
        >
          <Search className="h-4 w-4 text-muted-foreground xl:mr-3" />
          <span className="hidden xl:inline-flex text-muted-foreground font-normal">
            Search your notes...
          </span>
          <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 hidden h-6 select-none items-center gap-1 rounded-md border border-border/50 bg-background px-2 font-mono text-[10px] font-medium text-muted-foreground xl:flex">
            <span className="text-xs">Ctrl</span>K
          </kbd>
        </Button>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </header>
  );
}
