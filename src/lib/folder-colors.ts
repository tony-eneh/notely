// The palette a collection's icon can take. Kept to a fixed list so the API
// can validate it and every colour reads on both the light and dark sidebar.
export const FOLDER_COLORS: readonly string[] = [
  "#d4a866", // gold (matches the brand)
  "#e07a5f", // terracotta
  "#e5a04b", // amber
  "#81b29a", // sage
  "#4fa3a5", // teal
  "#5b8def", // blue
  "#8e7cc3", // violet
  "#d97ab0", // pink
  "#9a8c7a", // stone
];

// Icon names a collection can use (rendered by components/folders/folder-icon).
export const FOLDER_ICON_NAMES = [
  "folder",
  "book",
  "briefcase",
  "code",
  "dumbbell",
  "graduation",
  "heart",
  "home",
  "lightbulb",
  "music",
  "palette",
  "plane",
  "cart",
  "star",
  "food",
] as const;
export type FolderIconName = (typeof FOLDER_ICON_NAMES)[number];

export const isFolderIcon = (value: unknown): value is FolderIconName =>
  typeof value === "string" && (FOLDER_ICON_NAMES as readonly string[]).includes(value);
