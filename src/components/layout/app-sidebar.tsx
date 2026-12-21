"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { UserButton, useUser } from "@clerk/nextjs";
import {
  FileText,
  FolderClosed,
  Plus,
  Settings,
  Star,
  Archive,
  ChevronRight,
  Feather,
  Hash,
  Trash2,
  MessageCircleQuestion,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { TRANSITION } from "@/lib/motion";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { CreateFolderDialog, type FolderDialogTarget } from "./create-folder-dialog";
import { DeleteFolderDialog } from "./delete-folder-dialog";
import { FolderItemMenu } from "./folder-item-menu";
import { TagItemMenu } from "./tag-item-menu";
import { FolderIcon } from "@/components/folders/folder-icon";
import { useFolders } from "@/components/folders/folders-context";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { useClerkTheme } from "@/components/theme/clerk-theme";
import { Folder } from "@/types";
import { useToast } from "@/hooks/use-toast";
import {
  NOTE_DRAG_TYPE,
  NOTES_CHANGED_EVENT,
} from "@/components/folders/folders-context";

// Drop target key for "All Notes", which takes a note out of its collection.
const UNFILED = "__unfiled__";
// Drag payload for reordering collections in the sidebar.
const FOLDER_DRAG_TYPE = "application/x-notely-folder";

const mainNavItems = [
  { title: "All Notes", href: "/notes", icon: FileText, filter: null },
  { title: "Favorites", href: "/notes?filter=favorites", icon: Star, filter: "favorites" },
  { title: "Archive", href: "/notes?filter=archive", icon: Archive, filter: "archive" },
  { title: "Trash", href: "/notes?filter=trash", icon: Trash2, filter: "trash" },
];

interface AppSidebarProps {
  folders?: Folder[];
}

export function AppSidebar({ folders = [] }: AppSidebarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useUser();
  const activeFilter = searchParams.get("filter");
  const activeFolderId = searchParams.get("folderId");
  const activeTag = searchParams.get("tag");
  const { tags } = useFolders();
  const clerkTheme = useClerkTheme();
   const { isMobile, setOpenMobile } = useSidebar();
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [createFolderOpen, setCreateFolderOpen] = useState(false);
  const [folderDialogTarget, setFolderDialogTarget] = useState<FolderDialogTarget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    name: string;
    noteCount: number;
    hasChildren: boolean;
  } | null>(null);

  const openFolderDialog = (target: FolderDialogTarget | null) => {
    setFolderDialogTarget(target);
    setCreateFolderOpen(true);
  };

  const folderMenu = (folder: Folder, isTopLevel: boolean) => (
    <FolderItemMenu
      name={folder.name}
      canAddChild={isTopLevel}
      onEdit={() =>
        openFolderDialog({ id: folder.id, name: folder.name, color: folder.color, icon: folder.icon })
      }
      onAddChild={() => {
        setExpandedFolders((prev) => new Set(prev).add(folder.id));
        openFolderDialog({ parentId: folder.id, parentName: folder.name });
      }}
      onDelete={() =>
        setDeleteTarget({
          id: folder.id,
          name: folder.name,
          noteCount: folder._count?.notes ?? 0,
          hasChildren: Boolean(folder.children?.length),
        })
      }
    />
  );
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const { toast } = useToast();

  // Drag a note card onto a collection (or onto All Notes to unfile it).
  const dropProps = (targetId: string, label: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(NOTE_DRAG_TYPE)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (dropTarget !== targetId) setDropTarget(targetId);
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
        setDropTarget((current) => (current === targetId ? null : current));
      }
    },
    onDrop: async (e: React.DragEvent) => {
      const noteId = e.dataTransfer.getData(NOTE_DRAG_TYPE);
      setDropTarget(null);
      if (!noteId) return;
      e.preventDefault();

      const folderId = targetId === UNFILED ? null : targetId;
      try {
        const response = await fetch(`/api/notes/${noteId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ folderId }),
        });
        if (!response.ok) throw new Error();
        window.dispatchEvent(new Event(NOTES_CHANGED_EVENT));
        router.refresh();
        toast({
          title: folderId ? `Moved to ${label}` : "Removed from collection",
        });
      } catch {
        toast({
          title: "Couldn't move the note",
          description: "Please try again.",
          variant: "destructive",
        });
      }
    },
  });

  // Drag a collection onto a sibling: dragged up it goes before that one,
  // dragged down it goes after (so any slot, including the last, works).
  const draggingFolder = useRef<{ id: string; parentId: string | null } | null>(null);
  const [reorderTarget, setReorderTarget] = useState<string | null>(null);

  const reorder = async (siblings: Folder[], draggedId: string, targetId: string) => {
    const original = siblings.map((s) => s.id);
    const movingDown = original.indexOf(draggedId) < original.indexOf(targetId);
    const ids = original.filter((id) => id !== draggedId);
    const at = ids.indexOf(targetId);
    ids.splice(at === -1 ? ids.length : movingDown ? at + 1 : at, 0, draggedId);
    try {
      const response = await fetch("/api/folders/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      if (!response.ok) throw new Error();
      router.refresh();
    } catch {
      toast({ title: "Couldn't reorder collections", variant: "destructive" });
    }
  };

  /** Note drops (move into) and collection drags (reorder) on one row. */
  const folderRowProps = (folder: Folder, siblings: Folder[]) => {
    const notes = dropProps(folder.id, folder.name);
    const isFolderDrag = (e: React.DragEvent) => e.dataTransfer.types.includes(FOLDER_DRAG_TYPE);
    const sameLevel = () =>
      Boolean(
        draggingFolder.current &&
          draggingFolder.current.id !== folder.id &&
          draggingFolder.current.parentId === (folder.parentId ?? null)
      );
    return {
      draggable: true,
      onDragStart: (e: React.DragEvent) => {
        e.stopPropagation();
        e.dataTransfer.setData(FOLDER_DRAG_TYPE, folder.id);
        e.dataTransfer.effectAllowed = "move";
        draggingFolder.current = { id: folder.id, parentId: folder.parentId ?? null };
      },
      onDragEnd: () => {
        draggingFolder.current = null;
        setReorderTarget(null);
      },
      onDragOver: (e: React.DragEvent) => {
        if (!isFolderDrag(e)) return notes.onDragOver(e);
        if (!sameLevel()) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (reorderTarget !== folder.id) setReorderTarget(folder.id);
      },
      onDragLeave: (e: React.DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setReorderTarget((current) => (current === folder.id ? null : current));
        }
        notes.onDragLeave(e);
      },
      onDrop: (e: React.DragEvent) => {
        if (!isFolderDrag(e)) return void notes.onDrop(e);
        e.preventDefault();
        const dragged = draggingFolder.current;
        const ok = sameLevel();
        setReorderTarget(null);
        draggingFolder.current = null;
        if (dragged && ok) void reorder(siblings, dragged.id, folder.id);
      },
    };
  };

  const reorderHighlight = (targetId: string) =>
    reorderTarget === targetId && "ring-1 ring-sidebar-primary/60";

  const dropHighlight = (targetId: string) =>
    dropTarget === targetId && "ring-2 ring-sidebar-primary/60 bg-sidebar-accent";

  const closeMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  const toggleFolder = (folderId: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  };

  const handleNewNote = () => {
    closeMobile();
    // Inside a collection, the new note belongs to that collection.
    router.push(
      activeFolderId
        ? `/notes/new?folderId=${encodeURIComponent(activeFolderId)}`
        : "/notes/new"
    );
  };

  return (
    <Sidebar className="border-r-0 bg-sidebar">
      {/* Brand Header */}
      <SidebarHeader className="px-5 pt-6 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sidebar-primary/10 ring-1 ring-sidebar-primary/20">
            <Feather className="h-5 w-5 text-sidebar-primary" />
          </div>
          <div className="flex flex-col">
            <span className="sidebar-brand text-xl font-semibold text-sidebar-foreground">
              Notely
            </span>
            <span className="text-[11px] uppercase tracking-widest text-sidebar-foreground/50">
              Write beautifully
            </span>
          </div>
        </div>
      </SidebarHeader>

      {/* New Note Button */}
      <div className="px-4 pb-4">
        <Button
          onClick={handleNewNote}
          className="w-full justify-center gap-2 bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary/90 shadow-md shadow-sidebar-primary/20 font-medium tracking-wide"
        >
          <Plus className="h-4 w-4" />
          New Note
        </Button>
      </div>

      <SidebarContent>
        <ScrollArea className="h-full px-2">
          {/* Main Navigation */}
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                {mainNavItems.map((item) => {
                  // pathname is "/notes" for all three, so the filter param is
                  // what distinguishes them.
                  const isActive =
                    pathname === "/notes" &&
                    !activeFolderId &&
                    !activeTag &&
                    activeFilter === item.filter;
                  return (
                    <SidebarMenuItem
                      key={item.href}
                      {...(item.filter === null ? dropProps(UNFILED, item.title) : {})}
                    >
                      <SidebarMenuButton
                        asChild
                        isActive={isActive}
                        className={cn(
                          "relative px-3 py-2.5 transition-colors duration-(--motion-fast)",
                          isActive && "bg-sidebar-accent sidebar-item-active",
                          item.filter === null && dropHighlight(UNFILED)
                        )}
                      >
                        <Link href={item.href} onClick={closeMobile}>
                          <item.icon className={cn(
                            "h-4 w-4 transition-colors",
                            isActive ? "text-sidebar-primary" : "text-sidebar-foreground/60"
                          )} />
                          <span className={cn(
                            "font-medium",
                            isActive ? "text-sidebar-foreground" : "text-sidebar-foreground/80"
                          )}>
                            {item.title}
                          </span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarGroup className="pt-0">
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild isActive={pathname === "/ask"} className="px-3 py-2.5">
                    <Link href="/ask" onClick={closeMobile}>
                      <MessageCircleQuestion
                        className={cn(
                          "h-4 w-4",
                          pathname === "/ask" ? "text-sidebar-primary" : "text-sidebar-foreground/60"
                        )}
                      />
                      <span className="font-medium text-sidebar-foreground/80">Ask your notes</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          {/* Divider */}
          <div className="my-4 mx-3 h-px bg-sidebar-border" />

          {/* Folders Section */}
          <SidebarGroup>
            <SidebarGroupLabel className="flex items-center justify-between px-3 text-[11px] uppercase tracking-widest text-sidebar-foreground/50 font-medium">
              <span>Collections</span>
              <Button
                variant="ghost"
                size="icon"
                className="h-5 w-5 text-sidebar-foreground/50 hover:text-sidebar-foreground hover:bg-sidebar-accent"
                onClick={() => openFolderDialog(null)}
                aria-label="New collection"
              >
                <Plus className="h-3 w-3" />
              </Button>
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {folders.length === 0 ? (
                  <div className="px-3 py-6 text-center">
                    <div className="mx-auto h-12 w-12 rounded-xl bg-sidebar-accent/50 flex items-center justify-center mb-3">
                      <FolderClosed className="h-6 w-6 text-sidebar-foreground/30" />
                    </div>
                    <p className="text-xs text-sidebar-foreground/40">
                      No collections yet
                    </p>
                  </div>
                ) : (
                  folders.map((folder) => (
                    <SidebarMenuItem key={folder.id}>
                      <div
                        className={cn(
                          "group/folder flex items-center gap-0.5 rounded-md transition-colors",
                          dropHighlight(folder.id),
                          reorderHighlight(folder.id)
                        )}
                        {...folderRowProps(folder, folders)}
                      >
                      {folder.children && folder.children.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => toggleFolder(folder.id)}
                          aria-expanded={expandedFolders.has(folder.id)}
                          aria-label={`${expandedFolders.has(folder.id) ? "Collapse" : "Expand"} ${folder.name}`}
                          className="flex h-7 w-5 shrink-0 items-center justify-center rounded hover:bg-sidebar-accent"
                        >
                          <motion.div
                            animate={{ rotate: expandedFolders.has(folder.id) ? 90 : 0 }}
                            transition={TRANSITION.fast}
                          >
                            <ChevronRight className="h-3.5 w-3.5 text-sidebar-foreground/40" />
                          </motion.div>
                        </button>
                      ) : (
                        <span className="h-7 w-5 shrink-0" aria-hidden="true" />
                      )}
                      <SidebarMenuButton
                        asChild
                        isActive={activeFolderId === folder.id}
                        className="group min-w-0 flex-1 px-2 py-2"
                      >
                        <Link href={`/notes?folderId=${folder.id}`} onClick={closeMobile}>
                          <FolderIcon icon={folder.icon} color={folder.color} className="h-4 w-4 shrink-0" />
                          <span className="flex-1 truncate text-sidebar-foreground/80 font-medium">
                            {folder.name}
                          </span>
                          {folder._count && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-sidebar-accent text-sidebar-foreground/50">
                              {folder._count.notes}
                            </span>
                          )}
                        </Link>
                      </SidebarMenuButton>
                      {folderMenu(folder, true)}
                      </div>
                      <AnimatePresence>
                        {expandedFolders.has(folder.id) && folder.children && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={TRANSITION.base}
                            className="overflow-hidden"
                          >
                            <SidebarMenuSub>
                              {folder.children.map((child) => (
                                <SidebarMenuSubItem
                                  key={child.id}
                                  className={cn("group/folder flex items-center rounded-md", reorderHighlight(child.id))}
                                  {...folderRowProps(child, folder.children ?? [])}
                                >
                                  <SidebarMenuSubButton
                                    asChild
                                    isActive={activeFolderId === child.id}
                                    className={cn("min-w-0 flex-1 py-2", dropHighlight(child.id))}
                                  >
                                    <Link href={`/notes?folderId=${child.id}`} onClick={closeMobile}>
                                      <FolderIcon icon={child.icon} color={child.color} className="h-3 w-3" />
                                      <span className="flex-1 truncate text-sidebar-foreground/70">{child.name}</span>
                                      {child._count && (
                                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-sidebar-accent text-sidebar-foreground/50">
                                          {child._count.notes}
                                        </span>
                                      )}
                                    </Link>
                                  </SidebarMenuSubButton>
                                  {folderMenu(child, false)}
                                </SidebarMenuSubItem>
                              ))}
                            </SidebarMenuSub>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </SidebarMenuItem>
                  ))
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
          {tags.length > 0 && (
            <>
              <div className="my-4 mx-3 h-px bg-sidebar-border" />
              <SidebarGroup>
                <SidebarGroupLabel className="px-3 text-[11px] uppercase tracking-widest text-sidebar-foreground/50 font-medium">
                  Tags
                </SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {tags.map((t) => (
                      <SidebarMenuItem key={t.id} className="group/tag flex items-center">
                        <SidebarMenuButton
                          asChild
                          isActive={pathname === "/notes" && activeTag === t.name}
                          className="min-w-0 flex-1 px-3 py-1.5"
                        >
                          <Link
                            href={`/notes?tag=${encodeURIComponent(t.name)}`}
                            onClick={closeMobile}
                          >
                            <Hash className="h-3.5 w-3.5 shrink-0" style={{ color: t.color }} />
                            <span className="flex-1 truncate text-sidebar-foreground/80">{t.name}</span>
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-sidebar-accent text-sidebar-foreground/50">
                              {t.count}
                            </span>
                          </Link>
                        </SidebarMenuButton>
                        <TagItemMenu tag={t} />
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            </>
          )}
        </ScrollArea>
      </SidebarContent>

      {/* Footer with User */}
      <SidebarFooter className="p-4">
        <div className="h-px bg-sidebar-border mb-4" />
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <UserButton
              appearance={{
                theme: clerkTheme,
                elements: {
                  avatarBox: "h-9 w-9 ring-2 ring-sidebar-primary/20",
                },
              }}
            />
            <div className="flex flex-col">
              <span className="text-sm font-medium text-sidebar-foreground">
                {user?.firstName || user?.emailAddresses[0]?.emailAddress?.split("@")[0]}
              </span>
              <span className="text-[11px] text-sidebar-foreground/50 truncate max-w-[120px]">
                {user?.emailAddresses[0]?.emailAddress}
              </span>
            </div>
          </div>
          <div className="flex items-center">
            <ThemeToggle className="text-sidebar-foreground/50 hover:text-sidebar-foreground hover:bg-sidebar-accent" />
            <Button
              variant="ghost"
              size="icon"
              asChild
              className="text-sidebar-foreground/50 hover:text-sidebar-foreground hover:bg-sidebar-accent"
            >
              <Link href="/settings" onClick={closeMobile} aria-label="Settings">
                <Settings className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </SidebarFooter>

      <CreateFolderDialog
        open={createFolderOpen}
        onOpenChange={setCreateFolderOpen}
        target={folderDialogTarget}
      />
      <DeleteFolderDialog
        folder={deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      />
    </Sidebar>
  );
}
