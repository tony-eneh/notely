"use client";

/* eslint-disable @typescript-eslint/no-explicit-any -- Plate hands render
   components untyped props (attributes, element, editor...), filtered below
   before they reach the DOM. */
import React from "react";
import { useTodoListElement, useTodoListElementState } from "@udecode/plate-list/react";
import type { TTodoListItemElement } from "@udecode/plate-list";
import { cn } from "@/lib/utils";

// Filter out Plate internal props that shouldn't be passed to DOM elements
function filterPlateProps(props: Record<string, any>) {
  const {
    // Plate internal props
    setOption,
    setOptions,
    getOption,
    getOptions,
    useOption,
    api,
    tf,
    transforms,
    editor,
    element,
    leaf,
    text,
    path,
    nodeProps,
    // Keep these
    attributes,
    children,
    className,
    ...rest
  } = props;
  return { attributes, children, className, ...rest };
}

// Simple wrapper components that render proper HTML elements
// These are used by Plate's plugin render config

interface ElementProps {
  className?: string;
  children?: React.ReactNode;
  attributes?: any;
  [key: string]: any;
}

// Paragraph
export function ParagraphElement(props: ElementProps) {
  const { attributes, children, className, ...rest } = filterPlateProps(props);
  return (
    <p className={cn("m-0 px-0 py-1", className)} {...attributes} {...rest}>
      {children}
    </p>
  );
}

// Headings
export function H1Element(props: ElementProps) {
  const { attributes, children, className, ...rest } = filterPlateProps(props);
  return (
    <h1 className={cn("mb-1 mt-6 text-4xl font-bold", className)} {...attributes} {...rest}>
      {children}
    </h1>
  );
}

export function H2Element(props: ElementProps) {
  const { attributes, children, className, ...rest } = filterPlateProps(props);
  return (
    <h2 className={cn("mb-1 mt-5 text-2xl font-semibold", className)} {...attributes} {...rest}>
      {children}
    </h2>
  );
}

export function H3Element(props: ElementProps) {
  const { attributes, children, className, ...rest } = filterPlateProps(props);
  return (
    <h3 className={cn("mb-1 mt-4 text-xl font-semibold", className)} {...attributes} {...rest}>
      {children}
    </h3>
  );
}

// Blockquote
export function BlockquoteElement(props: ElementProps) {
  const { attributes, children, className, ...rest } = filterPlateProps(props);
  return (
    <blockquote className={cn("my-2 border-l-4 border-primary/30 pl-4 italic", className)} {...attributes} {...rest}>
      {children}
    </blockquote>
  );
}

// Code Block
export function CodeBlockElement(props: ElementProps) {
  const { attributes, children, className, ...rest } = filterPlateProps(props);
  return (
    <pre className={cn("my-2 rounded-md bg-muted p-4 font-mono text-sm", className)} {...attributes} {...rest}>
      <code>{children}</code>
    </pre>
  );
}

export function CodeLineElement(props: ElementProps) {
  const { attributes, children, className, ...rest } = filterPlateProps(props);
  return (
    <div className={className} {...attributes} {...rest}>
      {children}
    </div>
  );
}

// Horizontal Rule
export function HrElement(props: ElementProps) {
  const { attributes, children, className, ...rest } = filterPlateProps(props);
  return (
    <div className={cn("my-4", className)} {...attributes} {...rest}>
      <hr className="border-t border-muted-foreground/20" />
      {children}
    </div>
  );
}

// Lists
export function UlElement(props: ElementProps) {
  const { attributes, children, className, ...rest } = filterPlateProps(props);
  return (
    <ul className={cn("my-2 ml-6 list-disc", className)} {...attributes} {...rest}>
      {children}
    </ul>
  );
}

export function OlElement(props: ElementProps) {
  const { attributes, children, className, ...rest } = filterPlateProps(props);
  return (
    <ol className={cn("my-2 ml-6 list-decimal", className)} {...attributes} {...rest}>
      {children}
    </ol>
  );
}

export function LiElement(props: ElementProps) {
  const { attributes, children, className, ...rest } = filterPlateProps(props);
  return (
    <li className={cn("my-1", className)} {...attributes} {...rest}>
      {children}
    </li>
  );
}

// Checklist item ("[] " or "/To-do"). The checkbox sits outside the editable
// text so clicking it toggles the item instead of moving the cursor.
export function TodoListElement(props: ElementProps & { element: TTodoListItemElement }) {
  const state = useTodoListElementState({ element: props.element });
  const { checkboxProps } = useTodoListElement(state);
  const { attributes, children, className, ...rest } = filterPlateProps(props);
  return (
    <div className={cn("flex items-start gap-2 py-1", className)} {...attributes} {...rest}>
      <span contentEditable={false} className="flex h-[1.6em] select-none items-center">
        <input
          type="checkbox"
          checked={checkboxProps.checked}
          onChange={(e) => checkboxProps.onCheckedChange(e.target.checked)}
          aria-label={checkboxProps.checked ? "Mark as not done" : "Mark as done"}
          className="h-4 w-4 cursor-pointer accent-primary"
        />
      </span>
      <span
        className={cn(
          "min-w-0 flex-1",
          checkboxProps.checked && "text-muted-foreground line-through"
        )}
      >
        {children}
      </span>
    </div>
  );
}

// Image (a void block): the picture is not editable text, the hidden
// children keep Slate's selection model happy.
export function ImageElement(props: ElementProps & { element: { url?: string; alt?: string } }) {
  const { element } = props;
  const { attributes, children, className, ...rest } = filterPlateProps(props);
  return (
    <div className={cn("my-3", className)} {...attributes} {...rest}>
      <div contentEditable={false} className="select-none">
        {/* eslint-disable-next-line @next/next/no-img-element -- private, signed R2 URLs */}
        <img
          src={element.url}
          alt={element.alt ?? ""}
          loading="lazy"
          draggable={false}
          className="max-h-[480px] max-w-full rounded-lg border border-border/60"
        />
      </div>
      {children}
    </div>
  );
}

// Link
export function LinkElement(props: ElementProps & { element?: { url?: string } }) {
  const { element } = props; // Get element before filtering (it's filtered out by filterPlateProps)
  const { attributes, children, className, ...filteredProps } = filterPlateProps(props);
  // Links to other notes ([[ ]]) open in this tab; Ctrl/Cmd+click follows
  // either kind, since a plain click in the editor places the cursor.
  const internal = element?.url?.startsWith("/notes/");
  return (
    <a
      href={element?.url}
      target={internal ? undefined : "_blank"}
      rel={internal ? undefined : "noopener noreferrer"}
      title={internal ? "Ctrl+click to open the note" : "Ctrl+click to open"}
      onClick={(e) => {
        if (internal && (e.ctrlKey || e.metaKey) && element?.url) {
          e.preventDefault();
          window.location.assign(element.url);
        }
      }}
      className={cn(
        "text-primary underline underline-offset-4 hover:text-primary/80",
        internal && "decoration-dotted",
        className
      )}
      {...attributes}
      {...filteredProps}
    >
      {children}
    </a>
  );
}

// Marks (inline formatting)
interface LeafProps {
  className?: string;
  children?: React.ReactNode;
  attributes?: any;
  [key: string]: any;
}

export function BoldLeaf(props: LeafProps) {
  const { attributes, children, className, ...rest } = filterPlateProps(props);
  return (
    <strong className={cn("font-bold", className)} {...attributes} {...rest}>
      {children}
    </strong>
  );
}

export function ItalicLeaf(props: LeafProps) {
  const { attributes, children, className, ...rest } = filterPlateProps(props);
  return (
    <em className={cn("italic", className)} {...attributes} {...rest}>
      {children}
    </em>
  );
}

export function UnderlineLeaf(props: LeafProps) {
  const { attributes, children, className, ...rest } = filterPlateProps(props);
  return (
    <u className={cn("underline underline-offset-4", className)} {...attributes} {...rest}>
      {children}
    </u>
  );
}

export function StrikethroughLeaf(props: LeafProps) {
  const { attributes, children, className, ...rest } = filterPlateProps(props);
  return (
    <s className={cn("line-through", className)} {...attributes} {...rest}>
      {children}
    </s>
  );
}

export function CodeLeaf(props: LeafProps) {
  const { attributes, children, className, ...rest } = filterPlateProps(props);
  return (
    <code className={cn("rounded bg-muted px-1.5 py-0.5 font-mono text-sm", className)} {...attributes} {...rest}>
      {children}
    </code>
  );
}
