import { ThemedSignUp } from "@/components/theme/clerk-theme";

export default function SignUpPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background to-muted">
      <ThemedSignUp />
    </div>
  );
}
