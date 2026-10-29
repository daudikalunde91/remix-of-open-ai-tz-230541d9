import { Wordmark } from "@/components/rafiki/Logo";
import { Button } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

export type LegalSection = { id: string; title: string; content: ReactNode };

export function LegalLayout({ title, introduction, sections }: {
  title: string;
  introduction: string;
  sections: LegalSection[];
}) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-5 py-5">
          <Wordmark />
          <Button asChild variant="ghost" size="sm">
            <Link to="/"><ArrowLeft className="size-4" /> Back to Rafiki</Link>
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
        <header className="max-w-3xl">
          <p className="mb-3 text-sm font-medium text-primary">Rafiki AI · DRS Company Limited</p>
          <h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>
          <p className="mt-3 text-sm text-muted-foreground">Last updated: October 29, 2026 · Draft for owner review</p>
          <p className="mt-6 text-base leading-7 text-muted-foreground">{introduction}</p>
        </header>
        <div className="mt-10 grid items-start gap-10 lg:grid-cols-[220px_minmax(0,1fr)]">
          <nav aria-label="On this page" className="border-l border-border pl-4 lg:sticky lg:top-8">
            <p className="mb-3 text-sm font-semibold">On this page</p>
            <ul className="space-y-3">
              {sections.map((section) => <li key={section.id}><a href={`#${section.id}`} className="text-sm text-muted-foreground hover:text-primary">{section.title}</a></li>)}
            </ul>
          </nav>
          <article className="min-w-0 space-y-8">
            {sections.map((section, index) => (
              <section key={section.id} id={section.id} className="scroll-mt-8 border-b border-border pb-8">
                <h2 className="mb-3 text-xl font-semibold">{index + 1}. {section.title}</h2>
                <div className="space-y-3 break-words text-sm leading-7 text-muted-foreground [&_a]:text-primary [&_a]:underline [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">{section.content}</div>
              </section>
            ))}
          </article>
        </div>
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-5xl flex-wrap justify-between gap-4 px-5 py-6 text-xs text-muted-foreground">
          <span>Rafiki AI · DRS Company Limited</span>
          <nav aria-label="Legal" className="flex gap-5"><Link to="/privacy" className="hover:text-primary">Privacy Policy</Link><Link to="/terms" className="hover:text-primary">Terms of Service</Link></nav>
        </div>
      </footer>
    </div>
  );
}