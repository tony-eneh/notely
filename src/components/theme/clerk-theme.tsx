"use client";

import { SignIn, SignUp } from "@clerk/nextjs";
import { dark } from "@clerk/ui/themes";
import { useTheme } from "next-themes";

type ClerkTheme = typeof dark | undefined;

/**
 * Clerk's base theme for the current colour scheme, for each widget's
 * `appearance.theme`. (ClerkProvider stays a server component in the root
 * layout, so the theme is applied per widget rather than globally.)
 */
export function useClerkTheme(): ClerkTheme {
  const { resolvedTheme } = useTheme();
  return resolvedTheme === "dark" ? dark : undefined;
}

const authCard = {
  rootBox: "mx-auto",
  card: "shadow-xl border-0",
};

export function ThemedSignIn() {
  const theme = useClerkTheme();
  return <SignIn appearance={{ theme, elements: authCard }} />;
}

export function ThemedSignUp() {
  const theme = useClerkTheme();
  return <SignUp appearance={{ theme, elements: authCard }} />;
}
