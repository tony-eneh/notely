// Starting points offered on a new, empty note. Content is Plate JSON.

type Block = { type: string; children: unknown[]; checked?: boolean };

const p = (text = ""): Block => ({ type: "p", children: [{ text }] });
const h2 = (text: string): Block => ({ type: "h2", children: [{ text }] });
const todo = (text = ""): Block => ({ type: "action_item", checked: false, children: [{ text }] });
const bullets = (...items: string[]): Block => ({
  type: "ul",
  children: items.map((text) => ({
    type: "li",
    children: [{ type: "lic", children: [{ text }] }],
  })),
});

function today(): string {
  return new Date().toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export interface NoteTemplate {
  id: string;
  label: string;
  title: () => string;
  content: () => Block[];
}

export const NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: "meeting",
    label: "Meeting notes",
    title: () => `Meeting, ${today()}`,
    content: () => [
      h2("Attendees"),
      bullets(""),
      h2("Agenda"),
      bullets(""),
      h2("Notes"),
      p(),
      h2("Action items"),
      todo(),
    ],
  },
  {
    id: "journal",
    label: "Journal",
    title: () => today(),
    content: () => [
      h2("How I'm feeling"),
      p(),
      h2("What happened today"),
      p(),
      h2("Grateful for"),
      bullets(""),
    ],
  },
  {
    id: "todo",
    label: "To-do list",
    title: () => "To do",
    content: () => [todo(), todo(), todo()],
  },
  {
    id: "brief",
    label: "Project brief",
    title: () => "Project brief",
    content: () => [
      h2("Goal"),
      p(),
      h2("Why it matters"),
      p(),
      h2("Scope"),
      bullets("In:", "Out:"),
      h2("Milestones"),
      todo(),
      h2("Open questions"),
      bullets(""),
    ],
  },
];
