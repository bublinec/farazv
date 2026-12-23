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
import { StaleSchedule } from "@/components/bulletin/StaleSchedule";
import styles from "@/components/bulletin/BulletinNotice.module.css";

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
    getPublicBulletins(now).catch(() => null),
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
    schedule.bulletins,
    now,
    settings?.regularSchedule ?? {}
  );
  const showNotice =
    today === "2026-12-23" && schedule.staleSince === undefined;

  return (
    <>
      <PageHero
        route="/farnost/farske-oznamy"
        title="Farské oznamy"
        description="Sväté omše, úmysly a aktuálne oznamy na jednom mieste."
        image={aerialImage}
        compact
      />
      {showNotice && (
        <div className={styles.notice} role="note" data-nosnippet="">
          <div className="container">
            <p>
              <strong>Ospravedlňujeme sa,</strong> že farské oznamy neboli kvôli
              vysokej návštevnosti dostupné – kapacitu stránky sme už zvýšili.
            </p>
            <p>
              Ak v budúcnosti narazíte na problém,{" "}
              <a href="mailto:jurajbublinec@gmail.com?subject=Farsk%C3%A9%20oznamy">
                napíšte nám, prosím
              </a>
              , aby sme ho mohli čo najskôr vyriešiť.
            </p>
          </div>
        </div>
      )}
      {schedule.staleSince !== undefined && (
        <StaleSchedule checkedAt={schedule.staleSince} />
      )}
      <BulletinContent
        days={days}
        today={today}
        bulletin={bulletin as BulletinDocument | undefined}
        phone={settings?.phone}
        fixture={isFixtureMode()}
        scrollToTodayOnMobile={!showNotice && schedule.staleSince === undefined}
      />

      {settings ? (
        <DonationSection iban={settings.iban} qr={settings.donationQr} />
      ) : null}
    </>
  );
}
