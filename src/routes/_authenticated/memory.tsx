import { Button } from "@/components/ui/button";
import {
  addMemory,
  clearMemories,
  deleteMemory,
  loadMemories,
  type Memory,
  updateMemory,
  refreshMemories,
} from "@/lib/memory";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Plus, Trash2, Pencil, Check, X } from "lucide-react";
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
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (operation: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await operation(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Couldn't save changes."); }
    finally { setBusy(false); }
  };

  const refresh = () => setMemories(loadMemories());

  useEffect(() => {
    refresh();
    void refreshMemories().catch(() => toast.error("Couldn't load your memories. Please try again."));
    const sync = () => refresh();
    window.addEventListener("rafiki:memories-updated", sync);
    return () => window.removeEventListener("rafiki:memories-updated", sync);
  }, []);

  const handleAdd = () => run(async () => {
    const m = await addMemory(draft);
    if (m) {
      toast.success("I've remembered that for future conversations.");
      setDraft("");
    } else toast.error("This memory is already saved.");
  });
  const handleDelete = (id: string) => run(async () => {
    await deleteMemory(id);
    toast.success("Memory removed.");
  });
  const handleClear = () => {
    if (!confirm("Delete all saved memories? This cannot be undone.")) return;
    void run(async () => { await clearMemories(); toast.success("Memory cleared."); });
  };
  const handleSave = () => run(async () => {
    if (!editingId) return;
    await updateMemory(editingId, editDraft);
    setEditingId(null);
    toast.success("Memory updated.");
  });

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
            className="min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
          <Button disabled={busy} onClick={handleAdd} className="gap-1.5">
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
              disabled={busy}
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
                {editingId === m.id ? (
                  <div className="flex min-w-0 flex-1 items-start gap-2">
                    <textarea aria-label="Edit memory" value={editDraft} maxLength={300}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="min-w-0 flex-1 rounded-md border border-input bg-background p-2 text-sm" />
                    <Button variant="ghost" size="icon" disabled={busy} onClick={handleSave} aria-label="Save memory" title="Save memory"><Check className="size-4" /></Button>
                    <Button variant="ghost" size="icon" disabled={busy} onClick={() => setEditingId(null)} aria-label="Cancel editing" title="Cancel editing"><X className="size-4" /></Button>
                  </div>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 break-words">{m.content}</span>
                    <Button variant="ghost" size="icon" disabled={busy} onClick={() => { setEditingId(m.id); setEditDraft(m.content); }} aria-label="Edit memory" title="Edit memory" className="size-7 shrink-0 text-muted-foreground"><Pencil className="size-4" /></Button>
                    <Button variant="ghost" size="icon" disabled={busy} onClick={() => handleDelete(m.id)} aria-label="Delete memory" title="Delete memory" className="size-7 shrink-0 text-muted-foreground hover:text-destructive"><Trash2 className="size-4" /></Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
