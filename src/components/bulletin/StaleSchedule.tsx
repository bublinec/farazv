import { PARISH_TIME_ZONE } from "@/lib/calendar";
import styles from "./BulletinNotice.module.css";

export function StaleSchedule({ checkedAt }: { checkedAt: number }) {
  const lastCheck = new Intl.DateTimeFormat("sk-SK", {
    timeZone: PARISH_TIME_ZONE,
    dateStyle: "medium",
    timeStyle: "short"
  }).format(checkedAt);

  return (
    <div
      className={styles.notice}
      data-bulletin-stale=""
      data-nosnippet=""
      role="status"
    >
      <p className="container">
        Posledná kontrola rozpisu prebehla {lastCheck}. Novšie zmeny sa ešte
        nemusia zobrazovať.
      </p>
    </div>
  );
}
