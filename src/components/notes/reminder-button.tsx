"use client";

import { useState } from "react";
import { addDays, format, isToday, isTomorrow, nextMonday, setHours, setMinutes } from "date-fns";
import { Bell, BellOff, BellRing, CalendarClock } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const at = (date: Date, hour: number) => setMinutes(setHours(date, hour), 0);
// An hour from now, rounded up to the next 5 minutes.
const inAnHour = (now: Date) => {
  const step = 5 * 60 * 1000;
  return new Date(Math.ceil((now.getTime() + 60 * 60 * 1000) / step) * step);
};

function presets(now = new Date()) {
  const evening = at(now, 18);
  return [
    { label: "In 1 hour", date: inAnHour(now) },
    ...(evening > now ? [{ label: "This evening", date: evening }] : []),
    { label: "Tomorrow morning", date: at(addDays(now, 1), 9) },
    { label: "Next week", date: at(nextMonday(now), 9) },
  ];
}

export function describeReminder(date: Date): string {
  const time = format(date, "HH:mm");
  if (isToday(date)) return `Today ${time}`;
  if (isTomorrow(date)) return `Tomorrow ${time}`;
  return format(date, "EEE d MMM, HH:mm");
}

interface ReminderButtonProps {
  noteId?: string;
  remindAt: Date | null;
  onChange: (date: Date | null) => void;
}

/** Sets, changes or clears a note's reminder. */
export function ReminderButton({ noteId, remindAt, onChange }: ReminderButtonProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [custom, setCustom] = useState("");
  const upcoming = remindAt && remindAt > new Date() ? remindAt : null;

  const save = async (date: Date | null) => {
    if (!noteId) return;
    const previous = remindAt;
    onChange(date);
    try {
      const response = await fetch(`/api/notes/${noteId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ remindAt: date ? date.toISOString() : null }),
      });
      if (!response.ok) throw new Error();
      toast(date ? `Reminder set for ${describeReminder(date)}` : "Reminder removed");
      // The reminder notification uses push where it's enabled.
      if (date && "Notification" in window && Notification.permission === "default") {
        void Notification.requestPermission();
      }
    } catch {
      onChange(previous);
      toast.error("Couldn't update the reminder");
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 text-muted-foreground"
            disabled={!noteId}
            title={upcoming ? `Reminder: ${describeReminder(upcoming)}` : "Remind me"}
            aria-label={upcoming ? `Reminder: ${describeReminder(upcoming)}` : "Remind me"}
          >
            {upcoming ? <BellRing className="h-4 w-4 text-primary" /> : <Bell className="h-4 w-4" />}
            {upcoming && <span className="hidden text-xs md:inline">{describeReminder(upcoming)}</span>}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="text-xs text-muted-foreground">Remind me</DropdownMenuLabel>
          {presets().map(({ label, date }) => (
            <DropdownMenuItem key={label} onClick={() => save(date)} className="justify-between">
              {label}
              <span className="text-xs text-muted-foreground">{describeReminder(date)}</span>
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem
            className="gap-2"
            onClick={() => {
              setCustom(format(upcoming ?? at(addDays(new Date(), 1), 9), "yyyy-MM-dd'T'HH:mm"));
              setPickerOpen(true);
            }}
          >
            <CalendarClock className="h-4 w-4" /> Pick a date and time...
          </DropdownMenuItem>
          {upcoming && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => save(null)} className="gap-2 text-destructive focus:text-destructive">
                <BellOff className="h-4 w-4" /> Remove reminder
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="sm:max-w-[360px]">
          <DialogHeader>
            <DialogTitle>Remind me at</DialogTitle>
          </DialogHeader>
          <Input
            type="datetime-local"
            value={custom}
            min={format(new Date(), "yyyy-MM-dd'T'HH:mm")}
            onChange={(e) => setCustom(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setPickerOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!custom || new Date(custom) <= new Date()}
              onClick={() => {
                setPickerOpen(false);
                void save(new Date(custom));
              }}
            >
              Set reminder
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
