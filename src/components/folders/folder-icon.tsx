import {
  BookOpen,
  Briefcase,
  Code,
  Dumbbell,
  FolderClosed,
  GraduationCap,
  Heart,
  Home,
  Lightbulb,
  Music,
  Palette,
  Plane,
  ShoppingCart,
  Star,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import { FOLDER_ICON_NAMES, type FolderIconName } from "@/lib/folder-colors";

const ICONS: Record<FolderIconName, LucideIcon> = {
  folder: FolderClosed,
  book: BookOpen,
  briefcase: Briefcase,
  code: Code,
  dumbbell: Dumbbell,
  graduation: GraduationCap,
  heart: Heart,
  home: Home,
  lightbulb: Lightbulb,
  music: Music,
  palette: Palette,
  plane: Plane,
  cart: ShoppingCart,
  star: Star,
  food: Utensils,
};

export const FOLDER_ICONS = FOLDER_ICON_NAMES.map((name) => ({ name, Icon: ICONS[name] }));

/** A collection's icon (or the folder default), in its colour. */
export function FolderIcon({
  icon,
  color,
  className,
}: {
  icon?: string | null;
  color?: string | null;
  className?: string;
}) {
  const Icon = (icon && ICONS[icon as FolderIconName]) || FolderClosed;
  return <Icon className={className} style={{ color: color || "var(--sidebar-primary)" }} />;
}
