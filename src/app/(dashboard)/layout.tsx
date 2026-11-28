import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { AppSidebar, Header } from "@/components/layout";
import { db } from "@/lib/db";
import { FoldersProvider } from "@/components/folders/folders-context";
import { KeyboardShortcuts } from "@/components/shortcuts/keyboard-shortcuts";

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
          orderBy: { name: "asc" },
          include: {
            _count: { select: { notes: { where: { isArchived: false } } } },
          },
        },
        // Archived notes are hidden from the collection view, so they don't
        // count either.
        _count: { select: { notes: { where: { isArchived: false } } } },
      },
      orderBy: {
        name: "asc",
      },
    });
  } catch {
    // Database not initialized yet, continue with empty folders
    console.log("Database not connected yet");
  }

  return (
    <FoldersProvider folders={folders}>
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
    </FoldersProvider>
  );
}
