import {
  CircleAlert,
  CircleCheck,
  CircleHelp,
  CircleX,
  Flame,
  Info,
  Lightbulb,
  Lock,
  Megaphone,
  NotebookPen,
  Pin,
  Rocket,
  Star,
  Target,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

// The one place callout icons are resolved. A callout's `icon` field is
// stored in each note's content: new callouts carry no icon (lightbulb),
// older ones or imported ones may hold an emoji. Both an icon name and a
// known emoji resolve to a lucide icon; anything else gets the lightbulb.
export const CALLOUT_ICONS = {
  lightbulb: Lightbulb,
  info: Info,
  "triangle-alert": TriangleAlert,
  "circle-alert": CircleAlert,
  "circle-check": CircleCheck,
  "circle-x": CircleX,
  "circle-help": CircleHelp,
  "notebook-pen": NotebookPen,
  pin: Pin,
  flame: Flame,
  star: Star,
  rocket: Rocket,
  target: Target,
  lock: Lock,
  megaphone: Megaphone,
} satisfies Record<string, LucideIcon>;

export type CalloutIconName = keyof typeof CALLOUT_ICONS;

const EMOJI_TO_ICON: Record<string, CalloutIconName> = {
  "\u{1F4A1}": "lightbulb",
  "\u2139": "info",
  "\u26A0": "triangle-alert",
  "\u2757": "circle-alert",
  "\u2755": "circle-alert",
  "!": "circle-alert",
  "\u2705": "circle-check",
  "\u2714": "circle-check",
  "\u2611": "circle-check",
  "\u274C": "circle-x",
  "\u2753": "circle-help",
  "\u2754": "circle-help",
  "\u{1F4DD}": "notebook-pen",
  "\u{1F4CC}": "pin",
  "\u{1F525}": "flame",
  "\u2B50": "star",
  "\u{1F31F}": "star",
  "\u{1F680}": "rocket",
  "\u{1F3AF}": "target",
  "\u{1F512}": "lock",
  "\u{1F4E3}": "megaphone",
  "\u{1F4E2}": "megaphone",
};

export function calloutIconName(icon: unknown): CalloutIconName {
  if (typeof icon !== "string") return "lightbulb";
  const key = icon.replace(/\uFE0F/g, "").trim();
  if (key in CALLOUT_ICONS) return key as CalloutIconName;
  return EMOJI_TO_ICON[key] ?? "lightbulb";
}

/** The callout's icon in a tinted chip, sized to a 24px text line. */
export function CalloutIcon({ icon, className }: { icon?: unknown; className?: string }) {
  const Icon = CALLOUT_ICONS[calloutIconName(icon)];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-6 w-6 shrink-0 select-none items-center justify-center rounded-full bg-primary/10 text-primary",
        className
      )}
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={2} />
    </span>
  );
}
