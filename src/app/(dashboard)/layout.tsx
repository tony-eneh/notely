import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { AppSidebar, Header } from "@/components/layout";
import { db } from "@/lib/db";
import { FoldersProvider, type TagSummary } from "@/components/folders/folders-context";
import { KeyboardShortcuts } from "@/components/shortcuts/keyboard-shortcuts";
import { RemindersWatcher } from "@/components/notes/reminders-watcher";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { userId } = await auth();

  if (!userId) {
    redirect("/sign-in");
  }

  // Fetch folders for the sidebar
  let folders: Awaited<ReturnType<typeof db.folder.findMany>> = [];
  
  try {
    folders = await db.folder.findMany({
      where: {
        userId,
        parentId: null, // Only top-level folders
      },
      include: {
        children: {
          orderBy: [{ position: "asc" }, { name: "asc" }],
          include: {
            _count: { select: { notes: { where: { isArchived: false, deletedAt: null } } } },
          },
        },
        // Archived and trashed notes are hidden from the collection view, so
        // they don't count either.
        _count: { select: { notes: { where: { isArchived: false, deletedAt: null } } } },
      },
      // Hand-set order first; untouched collections stay alphabetical.
      orderBy: [{ position: "asc" }, { name: "asc" }],
    });
  } catch {
    // Database not initialized yet, continue with empty folders
    console.log("Database not connected yet");
  }

  // The user's tags for the sidebar and the editor's tag autocomplete.
  let tags: TagSummary[] = [];
  try {
    const rows = await db.tag.findMany({
      where: { userId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        color: true,
        _count: { select: { notes: { where: { isArchived: false, deletedAt: null } } } },
      },
    });
    tags = rows.map(({ _count, ...tag }) => ({ ...tag, count: _count.notes }));
  } catch {
    // Same as above: render without tags rather than fail the page.
  }

  return (
    <FoldersProvider folders={folders} tags={tags}>
      <SidebarProvider>
        <AppSidebar folders={folders} />
        <SidebarInset>
          <Header />
          <main className="flex-1 overflow-auto">
            {children}
          </main>
        </SidebarInset>
      </SidebarProvider>
      <KeyboardShortcuts />
      <RemindersWatcher />
    </FoldersProvider>
  );
}
