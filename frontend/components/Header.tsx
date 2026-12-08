import { LINKS } from "@/lib/site";
import {
  FileIcon,
  GitHubIcon,
  GlobeIcon,
  LinkedInIcon,
  MailIcon,
} from "@/components/Icons";

const items = [
  { label: "Resume", href: LINKS.resume, Icon: FileIcon },
  { label: "Email", href: LINKS.email, Icon: MailIcon },
  { label: "LinkedIn", href: LINKS.linkedin, Icon: LinkedInIcon },
  { label: "GitHub", href: LINKS.github, Icon: GitHubIcon },
  { label: "Portfolio", href: LINKS.portfolio, Icon: GlobeIcon },
];

export default function Header() {
  return (
    <header className="shrink-0 border-b border-border bg-background">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Utkarsh Shirbhate</h1>
          <p className="text-sm text-muted-foreground">
            AI Automation &amp; Software Engineer
          </p>
        </div>
        <nav aria-label="Contact and profile links">
          <ul className="flex flex-wrap gap-1.5">
            {items.map(({ label, href, Icon }) => (
              <li key={label}>
                <a
                  href={href}
                  {...(href.startsWith("mailto:")
                    ? {}
                    : { target: "_blank", rel: "noopener noreferrer" })}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Icon className="size-3.5" />
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
