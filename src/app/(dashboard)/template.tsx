import { PageTransition } from "@/components/motion";

// Re-mounts on every navigation inside the app shell, so pages fade in while
// the sidebar and header stay put.
export default function DashboardTemplate({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
