import Link from "next/link";
import type { EditorRole } from "@/content/editor-access";
import { ParishLogo } from "@/components/layout/ParishLogo";
import styles from "./Admin.module.css";

import { SignOut } from "./SignOut";
import { AdminNavigation } from "./AdminNavigation";
import { AdminSectionProvider } from "./AdminSectionContext";
import { PreviewAwareShell } from "./PreviewAwareShell";
export function AdminShell({
  children,
  authenticated = false,
  canManageAccess = false,
  role = "editor"
}: {
  children: React.ReactNode;
  authenticated?: boolean;
  canManageAccess?: boolean;
  role?: EditorRole;
}) {
  return (
    <AdminSectionProvider>
      <PreviewAwareShell preview={children}>
        <div className={styles.shell}>
          <header
            className={`${styles.topbar} ${
              // Lectors have a single section, so they keep one plain link.
              authenticated && role !== "lektorka" ? styles.withMenu : ""
            }`}
          >
            <Link
              className={styles.brand}
              href={role === "lektorka" ? "/admin/lektori" : "/admin"}
            >
              <ParishLogo />
            </Link>
            {authenticated ? (
              <AdminNavigation canManageAccess={canManageAccess} role={role} />
            ) : null}
            <div className={styles.utilities}>
              <a href="/" target="_blank" rel="noopener noreferrer">
                <span className={styles.wideWebLabel}>Pozrieť web ↗</span>
                <span className={styles.phoneWebLabel}>Web ↗</span>
              </a>
              {/* Editors sign out in the "Viac" panel. */}
              {role === "lektorka" && authenticated ? <SignOut /> : null}
            </div>
          </header>
          <main id="main" tabIndex={-1} className={styles.content}>
            {children}
          </main>
        </div>
      </PreviewAwareShell>
    </AdminSectionProvider>
  );
}
