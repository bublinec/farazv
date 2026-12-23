import { pageMetadata } from "@/lib/seo";
import { aerialImage } from "@/content/assets";
import type { BulletinDocument } from "@/content/documents";
import {
  getPublicBulletins,
  getPublicSettings,
  isFixtureMode
} from "@/server/public-content";
import { Unavailable } from "@/components/ui/Unavailable";
import { getLocalDate, getPublicWeek } from "@/lib/calendar";
import { getPreviewNow } from "@/lib/preview-date";
import { PageHero } from "@/components/ui/PageHero";
import { BulletinContent } from "@/components/bulletin/BulletinContent";
import { DonationSection } from "@/components/home/DonationSection";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";
export const metadata = pageMetadata({
  title: "Farské oznamy",
  description:
    "Rozpis svätých omší a farské oznamy Farnosti sv. Alžbety Zvolen – mesto.",
  path: "/farnost/farske-oznamy"
});

export default async function BulletinPage() {
  const now = getPreviewNow();
  const today = getLocalDate(now);
  const [schedule, settings] = await Promise.all([
    getPublicBulletins(today).catch(() => null),
    getPublicSettings().catch(() => null)
  ]);
  if (!schedule)
    return (
      <>
        <PageHero
          route="/farnost/farske-oznamy"
          title="Farské oznamy"
          description="Sväté omše, úmysly a aktuálne oznamy na jednom mieste."
          image={aerialImage}
          compact
        />
        <section className="container section">
          <Unavailable title="Rozpis je dočasne nedostupný." />
        </section>
        {settings ? (
          <DonationSection iban={settings.iban} qr={settings.donationQr} />
        ) : null}
      </>
    );
  const { days, bulletin } = getPublicWeek(
    schedule,
    now,
    settings?.regularSchedule ?? {}
  );
  const notice =
    today === "2026-12-23" ? (
      <div className={styles.notice} role="note" data-nosnippet="">
        <strong>Ospravedlňujeme sa za výpadok farských oznamov.</strong> Pre
        vysokú návštevnosť sme zvýšili kapacitu stránky. Ak niečo nefunguje,{" "}
        <a href="mailto:jurajbublinec@gmail.com?subject=Farsk%C3%A9%20oznamy">
          napíšte nám, prosím
        </a>
        . Pomôžete nám tak problém odhaliť skôr.
      </div>
    ) : null;

  return (
    <>
      {notice && <div className={styles.topNotice}>{notice}</div>}
      <PageHero
        route="/farnost/farske-oznamy"
        title="Farské oznamy"
        description="Sväté omše, úmysly a aktuálne oznamy na jednom mieste."
        image={aerialImage}
        compact
      />
      <BulletinContent
        days={days}
        today={today}
        bulletin={bulletin as BulletinDocument | undefined}
        phone={settings?.phone}
        fixture={isFixtureMode()}
        todayNotice={
          notice && <div className={styles.mobileNotice}>{notice}</div>
        }
        scrollToTodayOnMobile
      />

      {settings ? (
        <DonationSection iban={settings.iban} qr={settings.donationQr} />
      ) : null}
    </>
  );
}
