"use client";

import { useEditorRef } from "@udecode/plate/react";
import { TablePlugin } from "@udecode/plate-table/react";
import { Columns3, Rows3, Trash2, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

/* eslint-disable @typescript-eslint/no-explicit-any -- Plate render props */
type RenderProps = {
  attributes?: any;
  children?: React.ReactNode;
  className?: string;
  element?: any;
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

/** A highlighted note block with an emoji, from the Callout slash command. */
export function CalloutElement({ attributes, children, element, className }: RenderProps) {
  return (
    <div
      className={cn("my-3 flex gap-3 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3", className)}
      {...attributes}
    >
      <span contentEditable={false} className="select-none text-lg leading-6" aria-hidden="true">
        {element?.icon || "💡"}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
