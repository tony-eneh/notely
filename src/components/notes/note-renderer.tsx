import { Fragment } from "react";
import { CalloutIcon } from "@/components/editor/callout-icon";
import { groupToggles, indentOf, INDENT_STEP_PX, type BlockGroup } from "@/lib/toggles";

// Read-only rendering of Plate JSON on the server (the shared-note page),
// without loading the editor. Unknown node types fall back to their text.

type Leaf = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  code?: boolean;
};
type Element = { type?: string; children?: unknown[]; url?: string; checked?: boolean };

const isLeaf = (n: unknown): n is Leaf =>
  !!n && typeof n === "object" && typeof (n as Leaf).text === "string";

/** Only http(s) and mailto links are rendered as links. */
function safeHref(url: unknown): string | undefined {
  if (typeof url !== "string") return undefined;
  try {
    const { protocol } = new URL(url);
    return protocol === "http:" || protocol === "https:" || protocol === "mailto:" ? url : undefined;
  } catch {
    return undefined;
  }
}

function renderLeaf(leaf: Leaf, key: number) {
  let node: React.ReactNode = leaf.text;
  if (leaf.code) node = <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]">{node}</code>;
  if (leaf.bold) node = <strong>{node}</strong>;
  if (leaf.italic) node = <em>{node}</em>;
  if (leaf.underline) node = <u>{node}</u>;
  if (leaf.strikethrough) node = <s>{node}</s>;
  return <Fragment key={key}>{node}</Fragment>;
}

interface RenderOptions {
  /** May load the owner's uploaded images (print view, not shared pages). */
  privateImages: boolean;
  /** On a shared page: serve uploaded images through the share token. */
  shareToken?: string;
}

function renderChildren(children: unknown[] | undefined, opts: RenderOptions): React.ReactNode {
  return (children ?? []).map((child, i) => renderNode(child, i, opts));
}

function renderNode(node: unknown, key: number, opts: RenderOptions): React.ReactNode {
  if (isLeaf(node)) return renderLeaf(node, key);
  if (!node || typeof node !== "object") return null;
  const el = node as Element;
  const children = renderChildren(el.children, opts);

  switch (el.type) {
    case "h1":
      return <h1 key={key} className="mt-8 mb-2 font-display text-3xl font-semibold">{children}</h1>;
    case "h2":
      return <h2 key={key} className="mt-6 mb-2 font-display text-2xl font-semibold">{children}</h2>;
    case "h3":
      return <h3 key={key} className="mt-5 mb-1 text-xl font-semibold">{children}</h3>;
    case "blockquote":
      return (
        <blockquote key={key} className="my-3 border-l-4 border-primary/40 pl-4 italic text-muted-foreground">
          {children}
        </blockquote>
      );
    case "code_block":
      return (
        <pre key={key} className="my-3 overflow-x-auto rounded-lg bg-muted p-4 font-mono text-sm">
          {(el.children ?? []).map((line, i) => (
            <div key={i}>{renderChildren((line as Element).children, opts)}</div>
          ))}
        </pre>
      );
    case "hr":
      return <hr key={key} className="my-6 border-border" />;
    case "img": {
      // Uploaded images are private to the owner, so a shared page can only
      // show images that live on the open web.
      const uploaded = typeof el.url === "string" && el.url.startsWith("/api/images/");
      const src = uploaded
        ? opts.privateImages
          ? el.url
          : opts.shareToken
            ? `/api/s/${opts.shareToken}/images/${(el.url as string).slice("/api/images/".length)}`
            : undefined
        : safeHref(el.url);
      return src && !src.startsWith("mailto:") ? (
        // eslint-disable-next-line @next/next/no-img-element -- arbitrary external image
        <img key={key} src={src} alt="" loading="lazy" className="my-3 max-h-[480px] max-w-full rounded-lg border" />
      ) : (
        <p key={key} className="my-3 rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">
          Image (only visible to the note&apos;s owner)
        </p>
      );
    }
    case "table":
      return (
        <div key={key} className="my-4 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <tbody>{children}</tbody>
          </table>
        </div>
      );
    case "tr":
      return <tr key={key}>{children}</tr>;
    case "td":
      return <td key={key} className="border border-border px-2 py-1.5 align-top">{children}</td>;
    case "th":
      return <th key={key} className="border border-border bg-muted/50 px-2 py-1.5 text-left font-semibold">{children}</th>;
    case "audio":
      return (
        <p key={key} className="my-3 rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">
          Voice recording (only playable by the note&apos;s owner)
        </p>
      );
    case "callout":
      return (
        <div key={key} className="my-3 flex gap-3 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3">
          <CalloutIcon icon={(el as { icon?: string }).icon} />
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      );
    case "ul":
      return <ul key={key} className="my-2 list-disc pl-6">{children}</ul>;
    case "ol":
      return <ol key={key} className="my-2 list-decimal pl-6">{children}</ol>;
    case "li":
      return <li key={key} className="my-0.5">{children}</li>;
    case "lic":
      return <Fragment key={key}>{children}</Fragment>;
    case "action_item":
      return (
        <div key={key} className="my-1 flex items-start gap-2">
          <input type="checkbox" checked={Boolean(el.checked)} readOnly disabled className="mt-1.5 h-4 w-4" />
          <span className={el.checked ? "text-muted-foreground line-through" : undefined}>{children}</span>
        </div>
      );
    case "a": {
      const href = safeHref(el.url);
      return href ? (
        <a key={key} href={href} target="_blank" rel="noopener noreferrer nofollow" className="text-primary underline underline-offset-2">
          {children}
        </a>
      ) : (
        <Fragment key={key}>{children}</Fragment>
      );
    }
    default:
      return <p key={key} className="my-2 leading-relaxed">{children}</p>;
  }
}

/**
 * Top-level blocks, keeping the editor's indents and showing each toggle
 * open (as <details>, so readers can still fold it) with its content.
 */
function renderGroups(groups: BlockGroup[], opts: RenderOptions): React.ReactNode {
  return groups.map(({ block, inner }, i) => {
    const level = indentOf(block);
    const style = level ? { marginLeft: level * INDENT_STEP_PX } : undefined;
    if ((block as Element | null)?.type === "toggle") {
      return (
        <details key={i} open className="my-1 [&>summary::-webkit-details-marker]:hidden">
          <summary className="cursor-pointer list-none py-1 leading-relaxed" style={style}>
            <span aria-hidden="true" className="mr-2 inline-block text-muted-foreground transition-transform [details[open]>summary>&]:rotate-90">
              {"▸"}
            </span>
            {renderChildren((block as Element).children, opts)}
          </summary>
          {renderGroups(inner, opts)}
        </details>
      );
    }
    const node = renderNode(block, i, opts);
    return style ? <div key={i} style={style}>{node}</div> : node;
  });
}

export function NoteRenderer({
  content,
  privateImages = false,
  shareToken,
}: {
  content: unknown;
  /** Show the owner's uploaded images (only where the owner is signed in). */
  privateImages?: boolean;
  /** Shared page: show uploaded images through this share link's token. */
  shareToken?: string;
}) {
  const blocks = Array.isArray(content) ? content : [];
  const opts = { privateImages, shareToken };
  return (
    <div className="text-[16px] leading-[1.6] text-foreground">
      {renderGroups(groupToggles(blocks), opts)}
    </div>
  );
}
