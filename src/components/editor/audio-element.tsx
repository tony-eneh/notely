"use client";

import { createPlatePlugin } from "@udecode/plate/react";
import { Mic } from "lucide-react";
import { AudioPlayer } from "@/components/notes/audio-player";

/* eslint-disable @typescript-eslint/no-explicit-any -- Plate render props */
interface AudioRenderProps {
  attributes?: any;
  children?: React.ReactNode;
  element: { url?: string; duration?: number | null };
}

/** A voice recording inside the note (a void block, placed before its transcript). */
function AudioElement({ attributes, children, element }: AudioRenderProps) {
  return (
    <div {...attributes} className="my-3">
      <div contentEditable={false} className="select-none">
        <div className="mb-1.5 flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <Mic className="h-3.5 w-3.5 text-primary" /> Voice note
        </div>
        {element.url && <AudioPlayer audioUrl={element.url} duration={element.duration ?? undefined} />}
      </div>
      {children}
    </div>
  );
}

/** Voice recordings as blocks, so a note can hold any number of them. */
export const AudioPlugin = createPlatePlugin({
  key: "audio",
  node: { isElement: true, isVoid: true, component: AudioElement as any },
});
