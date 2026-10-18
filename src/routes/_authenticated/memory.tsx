import { Button } from "@/components/ui/button";
import {
  addMemory,
  clearMemories,
  deleteMemory,
  loadMemories,
  type Memory,
} from "@/lib/memory";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/memory")({
  component: MemoryPage,
  head: () => {
    const url = "https://rafikii-ai.lovable.app/memory";
    const title = "Your memories · Rafiki AI";
    const description =
      "Review, add, or remove the personal details Rafiki remembers about you across conversations.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
        { property: "og:url", content: url },
        { name: "robots", content: "noindex, follow" },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
});

function MemoryPage() {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [draft, setDraft] = useState("");

  const refresh = () => setMemories(loadMemories());

  useEffect(() => {
    refresh();
    const sync = () => refresh();
    window.addEventListener("rafiki:memories-updated", sync);
    return () => window.removeEventListener("rafiki:memories-updated", sync);
  }, []);

  const handleAdd = () => {
    const m = addMemory(draft);
    if (m) {
      toast.success("I've remembered that for future conversations.");
      setDraft("");
      refresh();
    } else {
      toast.error("Couldn't save — empty, too long, or already saved.");
    }
  };

  const handleDelete = (id: string) => {
    deleteMemory(id);
    toast.success("Memory removed.");
    refresh();
  };

  const handleClear = () => {
    if (!confirm("Delete all saved memories? This cannot be undone.")) return;
    clearMemories();
    toast.success("Memory cleared.");
    refresh();
  };

  return (
    <div className="mx-auto h-full w-full max-w-2xl overflow-y-auto px-4 py-8">
      <Link
        to="/"
        className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Back to chat
      </Link>

      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Memory</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          What Rafiki remembers about you across conversations. Linked to your account.
        </p>
      </header>

      <section className="mb-6 rounded-xl border border-border bg-card p-4">
        <label htmlFor="new-memory" className="text-sm font-medium">
          Add a memory
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id="new-memory"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleAdd();
            }}
            placeholder="e.g. I'm a computer science student in Dar es Salaam."
            maxLength={300}
            className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
          <Button onClick={handleAdd} className="gap-1.5">
            <Plus className="size-4" /> Add
          </Button>
        </div>
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-medium">Saved memories ({memories.length})</h2>
          {memories.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClear}
              className="text-destructive hover:text-destructive"
            >
              Clear all
            </Button>
          )}
        </div>

        {memories.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            No memories yet. Tell Rafiki things like "My name is…", "I study…", or "Remember
            that…" and they'll show up here.
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {memories.map((m) => (
              <li
                key={m.id}
                className="group flex items-start gap-3 rounded-lg border border-border bg-card p-3 text-sm"
              >
                <span className="flex-1 break-words">{m.content}</span>
                <button
                  type="button"
                  onClick={() => handleDelete(m.id)}
                  aria-label="Delete memory"
                  className="text-muted-foreground transition hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
