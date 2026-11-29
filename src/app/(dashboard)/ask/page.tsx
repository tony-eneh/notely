"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FileText, Loader2, MessageCircleQuestion, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

interface Source {
  id: string;
  title: string;
}

interface Exchange {
  question: string;
  answer?: string;
  sources?: Source[];
  error?: string;
}

/** Turns "[1]" citations in an answer into links to the cited notes. */
function AnswerText({ text, sources }: { text: string; sources: Source[] }) {
  const parts = text.split(/(\[\d+\])/g);
  return (
    <p className="whitespace-pre-wrap leading-relaxed">
      {parts.map((part, i) => {
        const match = part.match(/^\[(\d+)\]$/);
        const source = match ? sources[Number(match[1]) - 1] : undefined;
        return source ? (
          <Link
            key={i}
            href={`/notes/${source.id}`}
            title={source.title}
            className="mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded bg-primary/15 px-1 align-text-top text-[11px] font-semibold text-primary hover:bg-primary/25"
          >
            {match![1]}
          </Link>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        );
      })}
    </p>
  );
}

export default function AskPage() {
  const searchParams = useSearchParams();
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<Exchange[]>([]);
  const [asking, setAsking] = useState(false);
  const askedInitial = useRef(false);
  const bottom = useRef<HTMLDivElement>(null);

  const ask = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || asking) return;
    setQuestion("");
    setAsking(true);
    // Earlier answered exchanges go along so follow-ups have context.
    const earlier = history
      .filter((e) => e.answer)
      .map((e) => ({ question: e.question, answer: e.answer as string }));
    setHistory((h) => [...h, { question: trimmed }]);
    try {
      const response = await fetch("/api/ai/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed, history: earlier }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "The AI couldn't answer.");
      setHistory((h) => h.map((e, i) => (i === h.length - 1 ? { ...e, ...data } : e)));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Something went wrong.";
      setHistory((h) => h.map((e, i) => (i === h.length - 1 ? { ...e, error: message } : e)));
    } finally {
      setAsking(false);
    }
  };

  // /ask?q=... (from the command palette) asks straight away, once.
  useEffect(() => {
    const q = searchParams.get("q");
    if (q && !askedInitial.current) {
      askedInitial.current = true;
      void ask(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once for the URL's question
  }, [searchParams]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [history]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col px-6 py-8 md:px-10">
      <div className="mb-8">
        <div className="mb-2 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 ring-1 ring-primary/20">
            <MessageCircleQuestion className="h-5 w-5 text-primary" />
          </div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Ask your notes</h1>
        </div>
        <p className="ml-[52px] text-muted-foreground">
          Answers come only from your notes, with numbered links to the notes they used.
        </p>
      </div>

      <div className="space-y-6">
        {history.map((exchange, i) => (
          <div key={i} className="space-y-3">
            <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-primary-foreground">
              {exchange.question}
            </div>
            <div className="card-paper rounded-2xl rounded-bl-sm border border-border/50 px-4 py-3">
              {exchange.error ? (
                <p className="text-sm text-destructive">{exchange.error}</p>
              ) : exchange.answer === undefined ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Reading your notes...
                </p>
              ) : (
                <>
                  <AnswerText text={exchange.answer} sources={exchange.sources ?? []} />
                  {exchange.sources && exchange.sources.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
                      {exchange.sources.map((s, n) => (
                        <Link
                          key={s.id}
                          href={`/notes/${s.id}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border/60 px-2.5 py-1 text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground"
                        >
                          <span className="font-semibold text-primary">{n + 1}</span>
                          <FileText className="h-3 w-3" />
                          <span className="max-w-[12rem] truncate">{s.title}</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
        <div ref={bottom} />
      </div>

      <form
        className="sticky bottom-4 mt-8 flex items-end gap-2 rounded-2xl border bg-background/95 p-2 shadow-lg backdrop-blur"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
      >
        <Textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void ask(question);
            }
          }}
          placeholder={history.length ? "Ask a follow-up..." : "What did I decide about the launch date?"}
          rows={1}
          maxLength={1000}
          className="min-h-10 resize-none border-0 shadow-none focus-visible:ring-0"
          autoFocus
        />
        <Button type="submit" size="icon" disabled={asking || !question.trim()} aria-label="Ask">
          {asking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </Button>
      </form>
    </div>
  );
}
