import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useInsideSection } from "@/app/sectionContext";

/** Page title. Inside a section with tabs the section already names the page, so only the summary and actions remain. */
export function PageHeader({ title, description, actions, className }: { title: string; description: string; icon?: LucideIcon; actions?: ReactNode; className?: string }) {
  const inSection = useInsideSection();
  return (
    <header className={cn("page-heading", inSection && "page-heading-compact", className)}>
      <div className="page-heading-text">
        {inSection ? <h2 className="sr-only">{title}</h2> : <h1>{title}</h1>}
        <p>{description}</p>
      </div>
      {actions && <div className="page-heading-actions">{actions}</div>}
    </header>
  );
}
