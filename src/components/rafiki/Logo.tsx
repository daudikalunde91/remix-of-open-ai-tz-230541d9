import logo from "@/assets/rafiki-logo.png";
import { cn } from "@/lib/utils";

export function Logo({ className, size = 32 }: { className?: string; size?: number }) {
  return (
    <img
      src={logo}
      alt="Rafiki AI"
      width={size}
      height={size}
      className={cn("rounded-full shadow-glow", className)}
      style={{ width: size, height: size }}
    />
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <Logo size={32} />
      <div className="leading-tight">
        <div className="text-base font-semibold tracking-tight">Rafiki AI</div>
        <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          Your AI friend
        </div>
      </div>
    </div>
  );
}
