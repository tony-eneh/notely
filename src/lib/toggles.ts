/**
 * Toggle blocks store no children of their own: in the editor, a toggle's
 * content is the run of blocks right after it that are indented deeper than
 * it (Plate's toggle and indent plugins). Read-only views and exports
 * group them back into a tree with this.
 */

export interface BlockGroup {
  block: unknown;
  /** For a toggle: the blocks it encloses, grouped the same way. */
  inner: BlockGroup[];
}

/** The pixels per indent level, matching the editor's IndentPlugin. */
export const INDENT_STEP_PX = 24;

export function indentOf(block: unknown): number {
  const value = (block as { indent?: unknown } | null)?.indent;
  return typeof value === "number" && value > 0 ? value : 0;
}

export function isToggle(block: unknown): boolean {
  return (block as { type?: unknown } | null)?.type === "toggle";
}

export function groupToggles(blocks: unknown[]): BlockGroup[] {
  const out: BlockGroup[] = [];
  let i = 0;
  while (i < blocks.length) {
    const block = blocks[i++];
    if (!isToggle(block)) {
      out.push({ block, inner: [] });
      continue;
    }
    const level = indentOf(block);
    const start = i;
    while (i < blocks.length && indentOf(blocks[i]) > level) i++;
    out.push({ block, inner: groupToggles(blocks.slice(start, i)) });
  }
  return out;
}
