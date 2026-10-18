import { Logo, Wordmark } from "@/components/rafiki/Logo";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTheme } from "@/hooks/use-theme";
import { supabase } from "@/integrations/supabase/client";
import { deleteThread, loadThreads, newThreadId, type ChatThread } from "@/lib/chat-storage";
import { cn } from "@/lib/utils";
import { Link, useNavigate } from "@tanstack/react-router";
import { Brain, LogOut, Moon, Plus, Sun, Trash2, User } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

type ProfileRow = { full_name: string | null; username: string | null; avatar_url: string | null };

export function Sidebar({
  activeThreadId,
  onNavigate,
}: {
  activeThreadId?: string;
  onNavigate?: () => void;
}) {
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [email, setEmail] = useState<string>("");
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();

  useEffect(() => {
    const sync = () => setThreads(loadThreads());
    sync();
    window.addEventListener("rafiki:threads-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("rafiki:threads-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await supabase.auth.getUser();
      const user = data.user;
      if (!user || !active) return;
      setEmail(user.email ?? "");
      const { data: p } = await supabase
        .from("profiles")
        .select("full_name, username, avatar_url")
        .eq("id", user.id)
        .maybeSingle();
      if (active) setProfile(p ?? null);
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleNew = () => {
    const id = newThreadId();
    navigate({ to: "/$threadId", params: { threadId: id } });
    onNavigate?.();
  };

  const handleDelete = (id: string) => {
    deleteThread(id);
    setThreads(loadThreads());
    if (id === activeThreadId) navigate({ to: "/" });
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    toast.success("Signed out. See you soon!");
    navigate({ to: "/auth", replace: true });
  };

  const displayName = profile?.full_name || profile?.username || email || "You";
  const initial = (displayName || "?").trim().charAt(0).toUpperCase();

  return (
    <aside className="flex h-full w-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex items-center justify-between px-4 py-4">
        <Wordmark />
      </div>

      <div className="px-3">
        <Button
          onClick={handleNew}
          className="w-full justify-start gap-2 bg-gradient-brand text-primary-foreground shadow-glow hover:opacity-90"
          size="lg"
        >
          <Plus className="size-4" />
          New chat
        </Button>
      </div>

      <div className="mt-5 px-4 text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
        History
      </div>

      <ScrollArea className="mt-2 flex-1 px-2">
        <div className="flex flex-col gap-0.5 pb-4">
          {threads.length === 0 && (
            <p className="px-3 py-6 text-sm text-muted-foreground">
              No conversations yet. Start one to see it here.
            </p>
          )}
          {threads.map((t) => {
            const isActive = t.id === activeThreadId;
            return (
              <div
                key={t.id}
                className={cn(
                  "group relative flex items-center rounded-lg transition-colors",
                  isActive ? "bg-sidebar-accent" : "hover:bg-sidebar-accent/60",
                )}
              >
                <Link
                  to="/$threadId"
                  params={{ threadId: t.id }}
                  onClick={onNavigate}
                  className="flex-1 truncate px-3 py-2.5 text-sm"
                  title={t.title}
                >
                  {t.title}
                </Link>
                <button
                  type="button"
                  onClick={() => handleDelete(t.id)}
                  className="mr-1 hidden h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition hover:bg-destructive/15 hover:text-destructive group-hover:flex"
                  aria-label="Delete conversation"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </ScrollArea>

      <div className="mt-auto border-t border-sidebar-border px-3 py-3">
        <Link
          to="/memory"
          onClick={onNavigate}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
        >
          <Brain className="size-4" />
          Memory
        </Link>
        <button
          type="button"
          onClick={toggle}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
        >
          {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
          {theme === "dark" ? "Light mode" : "Dark mode"}
        </button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="mt-2 flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-sidebar-accent"
            >
              <div className="grid size-9 shrink-0 place-content-center rounded-full bg-gradient-brand text-sm font-semibold text-primary-foreground">
                {profile?.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt=""
                    className="size-9 rounded-full object-cover"
                  />
                ) : (
                  initial
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">{displayName}</p>
                {profile?.username && (
                  <p className="truncate text-xs text-muted-foreground">@{profile.username}</p>
                )}
              </div>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col">
                <span className="text-sm font-medium">{displayName}</span>
                <span className="truncate text-xs text-muted-foreground">{email}</span>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate({ to: "/memory" })}>
              <User className="mr-2 size-4" /> Profile & Memory
            </DropdownMenuItem>
            <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:text-destructive">
              <LogOut className="mr-2 size-4" /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <nav aria-label="Legal" className="mt-2 flex flex-wrap gap-x-4 gap-y-2 px-3 text-[11px] text-muted-foreground">
          <Link to="/privacy" onClick={onNavigate} className="hover:text-foreground hover:underline">Privacy Policy</Link>
          <Link to="/terms" onClick={onNavigate} className="hover:text-foreground hover:underline">Terms of Service</Link>
        </nav>
        <div className="mt-2 flex items-center gap-2 px-3 py-2 text-[11px] text-muted-foreground">
          <Logo size={16} />
          <span>Crafted by Mr Daudi Kalunde · Tanzania</span>
        </div>
      </div>
    </aside>
  );
}
