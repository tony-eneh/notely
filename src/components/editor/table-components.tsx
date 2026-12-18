"use client";

import { useEditorRef } from "@udecode/plate/react";
import { TablePlugin } from "@udecode/plate-table/react";
import { useToggleButton, useToggleButtonState } from "@udecode/plate-toggle/react";
import { Columns3, Rows3, Trash2, Minus, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { CalloutIcon } from "./callout-icon";

/* eslint-disable @typescript-eslint/no-explicit-any -- Plate render props */
type RenderProps = {
  attributes?: any;
  children?: React.ReactNode;
  className?: string;
  element?: any;
  /** Injected by IndentPlugin (marginLeft) for indented blocks. */
  style?: React.CSSProperties;
};

/** A small bar over a table, visible while the cursor is inside it. */
function TableToolbar() {
  const editor = useEditorRef();
  const tf = editor.getTransforms(TablePlugin);
  const action = (label: string, icon: React.ReactNode, run: () => void, danger = false) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      onMouseDown={(e) => {
        // Keep the cursor in the cell: the transforms act on the selection.
        e.preventDefault();
        run();
      }}
      className={cn(
        "flex h-6 items-center gap-1 rounded px-1.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground",
        danger && "hover:text-destructive"
      )}
    >
      {icon}
      {label}
    </button>
  );

  return (
    <div
      contentEditable={false}
      className="absolute -top-8 left-0 z-10 hidden items-center gap-0.5 rounded-md border bg-popover p-0.5 shadow-sm group-focus-within/table:flex"
    >
      {action("Row", <Rows3 className="h-3 w-3" />, () => tf.insert.tableRow())}
      {action("Column", <Columns3 className="h-3 w-3" />, () => tf.insert.tableColumn())}
      {action("Row", <Minus className="h-3 w-3" />, () => tf.remove.tableRow())}
      {action("Column", <Minus className="h-3 w-3" />, () => tf.remove.tableColumn())}
      {action("Table", <Trash2 className="h-3 w-3" />, () => tf.remove.table(), true)}
    </div>
  );
}

export function TableElement({ attributes, children, className }: RenderProps) {
  return (
    <div className={cn("group/table relative my-4 mt-10 overflow-x-auto", className)} {...attributes}>
      <TableToolbar />
      <table className="w-full border-collapse text-sm">
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function TableRowElement({ attributes, children }: RenderProps) {
  return <tr {...attributes}>{children}</tr>;
}

export function TableCellElement({ attributes, children }: RenderProps) {
  return (
    <td className="min-w-[6rem] border border-border px-2 py-1.5 align-top" {...attributes}>
      {children}
    </td>
  );
}

export function TableCellHeaderElement({ attributes, children }: RenderProps) {
  return (
    <th className="min-w-[6rem] border border-border bg-muted/50 px-2 py-1.5 text-left font-semibold" {...attributes}>
      {children}
    </th>
  );
}

/** A highlighted note block with an icon, from the Callout slash command. */
export function CalloutElement({ attributes, children, element, className, style }: RenderProps) {
  return (
    <div
      className={cn("my-3 flex gap-3 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3", className)}
      style={style}
      {...attributes}
    >
      <span contentEditable={false} className="select-none">
        <CalloutIcon icon={element?.icon} />
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/**
 * A collapsible block (Toggle slash command). Its content is the indented
 * blocks right after it: Enter on an open toggle starts one, Enter on an
 * empty indented line or Shift+Tab steps back out. Open state isn't saved,
 * so toggles load closed.
 */
export function ToggleElement({ attributes, children, element, className, style }: RenderProps) {
  const state = useToggleButtonState(element?.id);
  const { open, buttonProps } = useToggleButton(state);
  return (
    <div className={cn("relative py-1 pl-6", className)} style={style} {...attributes}>
      <button
        type="button"
        contentEditable={false}
        aria-label={open ? "Collapse" : "Expand"}
        aria-expanded={open}
        className="absolute left-0 top-1.5 flex h-5 w-5 select-none items-center justify-center rounded text-muted-foreground hover:bg-accent"
        {...buttonProps}
      >
        <ChevronRight className={cn("h-4 w-4 transition-transform", open && "rotate-90")} />
      </button>
      {children}
    </div>
  );
}
