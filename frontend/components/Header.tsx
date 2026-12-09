import { LINKS } from "@/lib/site";
import {
  FileIcon,
  SparkleIcon,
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
    <header className="shrink-0 bg-background">
      <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <SparkleIcon className="size-6 shrink-0" />
          <div className="min-w-0">
            <h1 className="truncate text-lg font-medium tracking-tight">Utkarsh Shirbhate</h1>
            <p className="truncate text-xs text-muted-foreground">
              AI Automation &amp; Software Engineer
            </p>
          </div>
        </div>
        <nav aria-label="Contact and profile links">
          <ul className="flex flex-wrap justify-end gap-1">
            {items.map(({ label, href, Icon }) => (
              <li key={label}>
                <a
                  href={href}
                  title={label}
                  {...(href.startsWith("mailto:")
                    ? {}
                    : { target: "_blank", rel: "noopener noreferrer" })}
                  className="inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Icon className="size-4" />
                  <span className="sr-only md:not-sr-only">{label}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
