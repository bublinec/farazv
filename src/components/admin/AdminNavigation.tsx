"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import type { EditorRole } from "@/content/editor-access";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useActiveAdminSection } from "./AdminSectionContext";
import { SignOut } from "./SignOut";
import { useFeedbackUnread } from "./hooks/useFeedbackUnread";
import styles from "./AdminNavigation.module.css";

type Section =
  | "bulletin"
  | "posts"
  | "lectors"
  | "pages"
  | "article"
  | "feedback"
  | "access"
  | "settings";

/** Weekly work stays one tap away; everything else lives under "Viac". */
const primaryLinks: {
  id: Section;
  label: string;
  shortLabel?: string;
  href: string;
  icon: IconName;
}[] = [
  { id: "bulletin", label: "Oznamy", href: "/admin", icon: "document" },
  {
    id: "posts",
    label: "Výveska",
    href: "/admin?section=posts",
    icon: "board"
  },
  {
    id: "lectors",
    label: "Rozpisy lektorov",
    shortLabel: "Lektori",
    href: "/admin/lektori",
    icon: "book"
  }
];

const moreGroups: {
  label: string;
  links: {
    id: Section;
    label: string;
    description: string;
    href: string;
    administratorsOnly?: boolean;
  }[];
}[] = [
  {
    label: "Obsah webu",
    links: [
      {
        id: "pages",
        label: "Stránky",
        description: "Sviatosti, spoločenstvá a ďalšie texty",
        href: "/admin/stranky"
      },
      {
        id: "article",
        label: "Naše spoločenstvo",
        description: "Farský časopis",
        href: "/admin?section=article"
      }
    ]
  },
  {
    label: "Správa",
    links: [
      {
        id: "feedback",
        label: "Podnety",
        description: "Správy od farníkov z webu",
        href: "/admin/podnety",
        administratorsOnly: true
      },
      {
        id: "access",
        label: "Prístupy",
        description: "Kto sa môže prihlásiť",
        href: "/admin/pristupy",
        administratorsOnly: true
      },
      {
        id: "settings",
        label: "Nastavenia",
        description: "Kontakty, úradné hodiny, účet farnosti",
        href: "/admin/nastavenia"
      }
    ]
  }
];

function newMessages(count: number) {
  if (count === 1) return "1 nový";
  if (count < 5) return `${count} nové`;
  return `${count > 99 ? "99+" : count} nových`;
}

function useCurrentSection(): Section | null {
  const pathname = usePathname();
  const params = useSearchParams();
  const recordSection = useActiveAdminSection();

  if (pathname.startsWith("/admin/lektori")) return "lectors";
  if (pathname.startsWith("/admin/nastavenia")) return "settings";
  if (pathname.startsWith("/admin/stranky")) return "pages";
  if (pathname.startsWith("/admin/podnety")) return "feedback";
  if (pathname.startsWith("/admin/pristupy")) return "access";
  // Pictures for social networks are always made from a bulletin.
  if (/^\/admin\/records\/[^/]+\/grafika$/.test(pathname)) return "bulletin";
  if (pathname.startsWith("/admin/records/")) return recordSection;
  if (pathname !== "/admin") return null;

  const selected = params.get("section");
  return selected === "posts" || selected === "article" ? selected : "bulletin";
}

export function AdminNavigation({
  canManageAccess,
  role
}: {
  canManageAccess: boolean;
  role: EditorRole;
}) {
  const section = useCurrentSection();

  // Lectors have a single section, so they need neither tabs nor a menu.
  if (role === "lektorka")
    return (
      <nav className={styles.single} aria-label="Správa farnosti">
        <Link
          className={styles.primaryLink}
          href="/admin/lektori"
          aria-current={section === "lectors" ? "page" : undefined}
        >
          Rozpisy lektorov
        </Link>
      </nav>
    );

  return <EditorNavigation section={section} isAdmin={canManageAccess} />;
}

function EditorNavigation({
  section,
  isAdmin
}: {
  section: Section | null;
  isAdmin: boolean;
}) {
  const location = `${usePathname()}?${useSearchParams()}`;
  const unread = useFeedbackUnread(isAdmin);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const scrollBeforeOpen = useRef<number | null>(null);

  const groups = moreGroups.map((group) => ({
    ...group,
    links: group.links.filter((link) => isAdmin || !link.administratorsOnly)
  }));
  const isInMore = groups.some((group) =>
    group.links.some((link) => link.id === section)
  );

  // Close the panel whenever the editor moves to another section.
  useEffect(() => {
    setOpen(false);
  }, [location]);

  // On phones the panel replaces the page, so start at its top and return back.
  useEffect(() => {
    if (open) {
      if (window.matchMedia("(max-width: 760px)").matches)
        window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }

    if (scrollBeforeOpen.current !== null)
      window.scrollTo({ top: scrollBeforeOpen.current, behavior: "instant" });
    scrollBeforeOpen.current = null;
  }, [open]);

  useEffect(() => {
    if (!open) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    }

    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setOpen(false);
    }

    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("pointerdown", closeOutside);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("pointerdown", closeOutside);
    };
  }, [open]);

  function leaveTo() {
    // The next page starts at its own top.
    scrollBeforeOpen.current = null;
    setOpen(false);
  }

  return (
    <nav
      ref={root}
      className={styles.navigation}
      aria-label="Správa farnosti"
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          setOpen(false);
      }}
    >
      <div className={styles.primary} data-more-open={open}>
        {primaryLinks.map((link) => (
          <Link
            key={link.id}
            href={link.href}
            className={styles.primaryLink}
            aria-current={section === link.id ? "page" : undefined}
            onClick={leaveTo}
          >
            <Icon name={link.icon} size={24} className={styles.tabIcon} />
            {link.shortLabel ? (
              <>
                <span className={styles.wideLabel}>{link.label}</span>
                <span className={styles.phoneLabel}>{link.shortLabel}</span>
              </>
            ) : (
              link.label
            )}
          </Link>
        ))}
        <button
          ref={toggle}
          type="button"
          className={styles.primaryLink}
          data-current={isInMore}
          aria-expanded={open}
          aria-controls="admin-more"
          onClick={() => {
            if (!open) scrollBeforeOpen.current = window.scrollY;
            setOpen(!open);
          }}
        >
          <Icon name="menu" size={24} className={styles.tabIcon} />
          Viac
          {unread ? (
            <>
              <span className={styles.count} aria-hidden="true">
                {unread > 99 ? "99+" : unread}
              </span>
              <span className="srOnly">, nové podnety: {unread}</span>
            </>
          ) : null}
          <Icon name="chevron" size={18} className={styles.toggleChevron} />
        </button>
      </div>

      {open ? (
        <div id="admin-more" className={styles.more} data-admin-more>
          <h1 className={styles.moreTitle}>Viac</h1>
          <div className={styles.groups}>
            {groups.map((group) => (
              <div key={group.label}>
                <h2 className={styles.groupLabel}>{group.label}</h2>
                <ul className={styles.group}>
                  {group.links.map((link) => (
                    <li key={link.id}>
                      <Link
                        href={link.href}
                        className={styles.moreLink}
                        aria-current={section === link.id ? "page" : undefined}
                        onClick={leaveTo}
                      >
                        <span className={styles.moreLabel}>
                          {link.label}
                          {link.id === "feedback" && unread ? (
                            <span className={styles.unread}>
                              {newMessages(unread)}
                            </span>
                          ) : null}
                        </span>
                        <small>{link.description}</small>
                        <Icon
                          name="chevron"
                          size={20}
                          className={styles.moreChevron}
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className={styles.account}>
            <SignOut />
          </div>
        </div>
      ) : null}
    </nav>
  );
}
