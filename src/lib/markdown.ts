// Converts between Notely's Plate JSON and Markdown, for export and import.
// Covers the node types the editor produces: paragraphs, h1-h3, quotes,
// code blocks, dividers, bulleted / numbered lists, checklists, links and
// the bold / italic / underline / strike / code marks. Toggles export as
// <details> wrapping the blocks they enclose.

import { groupToggles, type BlockGroup } from "./toggles";

type Leaf = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  code?: boolean;
};
type Element = {
  type: string;
  children: Node[];
  url?: string;
  checked?: boolean;
  alt?: string;
  icon?: string;
};
type Node = Leaf | Element;

const isLeaf = (n: unknown): n is Leaf =>
  !!n && typeof n === "object" && typeof (n as Leaf).text === "string";
const isElement = (n: unknown): n is Element =>
  !!n && typeof n === "object" && Array.isArray((n as Element).children);

// ---------------------------------------------------------------------------
// Plate -> Markdown
// ---------------------------------------------------------------------------

function leafToMarkdown(leaf: Leaf): string {
  let text = leaf.text;
  if (!text) return "";
  if (leaf.code) return `\`${text}\``;
  // Keep surrounding spaces outside the markers, or Markdown won't parse them.
  const lead = text.match(/^\s*/)?.[0] ?? "";
  const trail = text.match(/\s*$/)?.[0] ?? "";
  text = text.trim();
  if (!text) return lead + trail;
  if (leaf.bold) text = `**${text}**`;
  if (leaf.italic) text = `*${text}*`;
  if (leaf.strikethrough) text = `~~${text}~~`;
  if (leaf.underline) text = `<u>${text}</u>`;
  return lead + text + trail;
}

function inlineToMarkdown(nodes: Node[]): string {
  return nodes
    .map((node) => {
      if (isLeaf(node)) return leafToMarkdown(node);
      if (isElement(node) && node.type === "a") {
        return `[${inlineToMarkdown(node.children)}](${node.url ?? ""})`;
      }
      return isElement(node) ? inlineToMarkdown(node.children) : "";
    })
    .join("");
}

function plainText(nodes: Node[]): string {
  return nodes.map((n) => (isLeaf(n) ? n.text : isElement(n) ? plainText(n.children) : "")).join("");
}

function listToMarkdown(list: Element, depth: number): string[] {
  const lines: string[] = [];
  let number = 1;
  for (const item of list.children) {
    if (!isElement(item)) continue;
    const marker = list.type === "ol" ? `${number++}.` : "-";
    const indent = "  ".repeat(depth);
    const content = item.children.filter((c) => isElement(c) && c.type !== "ul" && c.type !== "ol");
    const nested = item.children.filter((c) => isElement(c) && (c.type === "ul" || c.type === "ol"));
    const text = content.map((c) => (isElement(c) ? inlineToMarkdown(c.children) : "")).join(" ");
    lines.push(`${indent}${marker} ${text}`.trimEnd());
    for (const sub of nested) if (isElement(sub)) lines.push(...listToMarkdown(sub, depth + 1));
  }
  return lines;
}

function blockToMarkdown(block: Node): string {
  if (!isElement(block)) return isLeaf(block) ? leafToMarkdown(block) : "";
  const inline = () => inlineToMarkdown(block.children);
  switch (block.type) {
    case "h1":
      return `# ${inline()}`;
    case "h2":
      return `## ${inline()}`;
    case "h3":
      return `### ${inline()}`;
    case "blockquote":
      return inline()
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n");
    case "code_block":
      return `\`\`\`\n${block.children
        .map((line) => (isElement(line) ? plainText(line.children) : ""))
        .join("\n")}\n\`\`\``;
    case "hr":
      return "---";
    case "img":
      return `![${block.alt ?? ""}](${block.url ?? ""})`;
    case "audio":
      return `[Voice note](${block.url ?? ""})`;
    case "callout":
      return `> ${block.icon || "\ud83d\udca1"} ${inline()}`;
    case "table": {
      // GitHub-flavoured Markdown table; the first row is the header.
      const rows = block.children.filter(isElement).map((row) =>
        row.children.filter(isElement).map((cell) =>
          cell.children
            .map((c) => (isElement(c) ? inlineToMarkdown(c.children) : isLeaf(c) ? leafToMarkdown(c) : ""))
            .join(" ")
            .replace(/\|/g, "\\|")
            .trim()
        )
      );
      if (!rows.length) return "";
      const width = Math.max(...rows.map((r) => r.length));
      const line = (cells: string[]) =>
        `| ${Array.from({ length: width }, (_, i) => cells[i] ?? "").join(" | ")} |`;
      return [line(rows[0]), line(Array(width).fill("---")), ...rows.slice(1).map(line)].join("\n");
    }
    case "ul":
    case "ol":
      return listToMarkdown(block, 0).join("\n");
    case "action_item":
      return `- [${block.checked ? "x" : " "}] ${inline()}`.trimEnd();
    default:
      return inline();
  }
}

/** Blank-line separated Markdown for a run of top-level blocks. */
function groupsToMarkdown(groups: BlockGroup[]): string[] {
  const parts: string[] = [];
  // Consecutive checklist items read as one list, so join them without the
  // blank line that separates other blocks.
  let previous: string | undefined;
  for (const { block, inner } of groups) {
    const type = isElement(block) ? block.type : "";
    const md =
      type === "toggle"
        ? [
            `<details>\n<summary>${inlineToMarkdown((block as Element).children)}</summary>`,
            ...groupsToMarkdown(inner),
            "</details>",
          ].join("\n\n")
        : blockToMarkdown(block as Node);
    if (!md.trim() && type !== "hr") {
      previous = type;
      continue;
    }
    if (type === "action_item" && previous === "action_item" && parts.length) {
      parts[parts.length - 1] += `\n${md}`;
    } else {
      parts.push(md);
    }
    previous = type;
  }
  return parts;
}

/** Markdown for a note: its title as a heading, then the body. */
export function plateToMarkdown(content: unknown, title?: string): string {
  const blocks = Array.isArray(content) ? (content as Node[]) : [];
  const parts: string[] = [];
  if (title?.trim()) parts.push(`# ${title.trim()}`);
  parts.push(...groupsToMarkdown(groupToggles(blocks)));
  return `${parts.join("\n\n")}\n`;
}

// ---------------------------------------------------------------------------
// Markdown -> Plate
// ---------------------------------------------------------------------------

/** Inline Markdown (links, **bold**, *italic*, ~~strike~~, `code`) to leaves. */
export function parseInline(text: string): Node[] {
  const out: Node[] = [];
  const pattern = /(\[([^\]]+)\]\(([^)\s]+)\))|(`([^`]+)`)|(\*\*([^*]+)\*\*)|(__([^_]+)__)|(~~([^~]+)~~)|(\*([^*]+)\*)|(_([^_]+)_)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    if (match.index > last) out.push({ text: text.slice(last, match.index) });
    if (match[1]) out.push({ type: "a", url: match[3], children: [{ text: match[2] }] });
    else if (match[4]) out.push({ text: match[5], code: true });
    else if (match[6]) out.push({ text: match[7], bold: true });
    else if (match[8]) out.push({ text: match[9], bold: true });
    else if (match[10]) out.push({ text: match[11], strikethrough: true });
    else if (match[12]) out.push({ text: match[13], italic: true });
    else if (match[14]) out.push({ text: match[15], italic: true });
    last = pattern.lastIndex;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  // Slate needs a text node around inline elements and at least one leaf.
  if (!out.length || !isLeaf(out[out.length - 1])) out.push({ text: "" });
  if (!isLeaf(out[0])) out.unshift({ text: "" });
  return out;
}

const listItem = (text: string): Element => ({
  type: "li",
  children: [{ type: "lic", children: parseInline(text) }],
});

/**
 * Markdown to Plate blocks. A leading "# Title" line is returned separately
 * as the title, which is how exported notes start.
 */
export function markdownToPlate(markdown: string): { title?: string; content: Element[] } {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Element[] = [];
  let title: string | undefined;
  let i = 0;

  const firstContent = lines.findIndex((l) => l.trim() !== "");
  if (firstContent !== -1 && /^#\s+/.test(lines[firstContent])) {
    title = lines[firstContent].replace(/^#\s+/, "").trim();
    i = firstContent + 1;
  }

  let paragraph: string[] = [];
  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ type: "p", children: parseInline(paragraph.join(" ")) });
      paragraph = [];
    }
  };

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      flushParagraph();
      i++;
      continue;
    }

    if (trimmed.startsWith("```")) {
      flushParagraph();
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) code.push(lines[i++]);
      i++; // closing fence
      blocks.push({
        type: "code_block",
        children: (code.length ? code : [""]).map((text) => ({
          type: "code_line",
          children: [{ text }],
        })),
      });
      continue;
    }

    const heading = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flushParagraph();
      const level = Math.min(heading[1].length, 3);
      blocks.push({ type: `h${level}`, children: parseInline(heading[2]) });
      i++;
      continue;
    }

    const image = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (image) {
      flushParagraph();
      blocks.push({ type: "img", url: image[2], alt: image[1] || undefined, children: [{ text: "" }] });
      i++;
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushParagraph();
      blocks.push({ type: "hr", children: [{ text: "" }] });
      i++;
      continue;
    }

    if (trimmed.startsWith(">")) {
      flushParagraph();
      const quote: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quote.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({ type: "blockquote", children: parseInline(quote.join(" ")) });
      continue;
    }

    const task = trimmed.match(/^[-*+]\s+\[([ xX])\]\s*(.*)$/);
    if (task) {
      flushParagraph();
      blocks.push({
        type: "action_item",
        checked: task[1].toLowerCase() === "x",
        children: parseInline(task[2]),
      });
      i++;
      continue;
    }

    const bullet = trimmed.match(/^[-*+]\s+(.*)$/);
    const numbered = trimmed.match(/^\d+[.)]\s+(.*)$/);
    if (bullet || numbered) {
      flushParagraph();
      const type = bullet ? "ul" : "ol";
      const items: Element[] = [];
      const itemPattern = bullet ? /^[-*+]\s+(?!\[[ xX]\])(.*)$/ : /^\d+[.)]\s+(.*)$/;
      while (i < lines.length) {
        const m = lines[i].trim().match(itemPattern);
        if (!m) break;
        items.push(listItem(m[1]));
        i++;
      }
      blocks.push({ type, children: items });
      continue;
    }

    paragraph.push(trimmed);
    i++;
  }
  flushParagraph();

  if (!blocks.length) blocks.push({ type: "p", children: [{ text: "" }] });
  return { title, content: blocks };
}

/** A filesystem-safe name for a note's exported file. */
export function exportFileName(title: string, extension = "md"): string {
  const base = (title || "Untitled")
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return `${base || "Untitled"}.${extension}`;
}
