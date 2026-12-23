import assert from "node:assert/strict";
import test from "node:test";
import { getFixtureBulletins } from "../src/content/fixtures";
import type { CalendarDate } from "../src/content/types";
import {
  buildGraphicSlides,
  formatGraphicWeek,
  graphicFilename,
  layoutIntention,
  paginateNotices,
  plainNotice,
  shortenNotice,
  getMassLineHeight,
  getMassTag,
  getMassTileRows,
  splitNotice,
  splitNoticeWords
} from "../src/lib/bulletin-graphics";
import { checkBulletin } from "../src/lib/bulletin-check";
import {
  getEasterSunday,
  isHolyDayOfObligation,
  suggestFeast
} from "../src/lib/feast-days";
import { completeLiturgy } from "../src/server/bulletin-graphics/liturgy";
import { renderBulletinGraphic } from "../src/server/bulletin-graphics/render";

const monday = "2026-12-21" as CalendarDate;
const bulletin = getFixtureBulletins(monday).find(
  (entry) => entry.weekStart === monday
)!;

test("notices lose Markdown but keep their words", () => {
  assert.equal(
    plainNotice("**Zbierka** bude v [nedeľu](https://farazv.sk) o *10:30*."),
    "Zbierka bude v nedeľu o 10:30."
  );
});

test("similar notices keep their order and none is lost", () => {
  const texts = Array.from({ length: 9 }, (_, index) =>
    `Oznam ${index + 1} `.repeat(12).trim()
  );
  const pages = paginateNotices(texts);
  assert.ok(pages.length > 1);
  assert.deepEqual(
    pages.flatMap((page) => page.notices).map((notice) => notice.text),
    texts
  );
  assert.equal(pages.flatMap((page) => page.notices)[8].number, "09");
  assert.ok(
    pages.every(({ notices }) => notices.length >= 2 && notices.length <= 4)
  );
});

test("announcements are pictures only for stories", () => {
  for (const format of ["story", "instagram", "facebook"] as const)
    assert.equal(
      buildGraphicSlides(bulletin, ["Oznam"], format).some(
        (slide) => slide.kind === "announcements"
      ),
      format === "story"
    );
});

test("long notices end after a sentence or a whole word", () => {
  assert.equal(shortenNotice("Krátky oznam."), "Krátky oznam.");
  const sentence = `${"Slovo ".repeat(24)}koniec.`;
  assert.equal(
    shortenNotice(`${sentence} V nedeľu ${"slovo ".repeat(30)}`),
    sentence
  );
  const cut = shortenNotice(`Omša o 18.00 hod. V ${"kostole a ".repeat(40)}`);
  assert.ok(cut.length <= 221);
  assert.match(cut, /kostole…$/);
});

test("a lone notice is larger than notices that share a picture", () => {
  const [alone] = paginateNotices(["V stredu bude omša na Charite."]);
  const [shared] = paginateNotices(["Prvý oznam.", "Druhý oznam."]);
  assert.equal(shared.notices.length, 2);
  assert.ok(alone.fontSize > shared.fontSize);
});

test("a very long notice continues on numbered stories without losing words", () => {
  const long = "Novéna sa modlí každý deň po svätej omši v kostole. "
    .repeat(40)
    .trim();
  const parts = splitNotice(long);
  assert.ok(parts.length > 1);
  assert.equal(parts.join(" "), long);
  assert.ok(parts.every((part) => part.endsWith("kostole.")));

  const slides = buildGraphicSlides({ days: [] }, ["Prvý.", long], "story");
  assert.equal(slides[0].part, `01 / 0${slides.length}`);
  const notices = slides.flatMap((slide) =>
    slide.kind === "announcements" ? slide.notices : []
  );
  assert.deepEqual(
    [...new Set(notices.map(({ number }) => number))],
    ["01", "02"]
  );
  assert.equal(
    slides.filter(
      (slide) =>
        slide.kind === "announcements" &&
        slide.notices.length === 1 &&
        slide.notices[0].text === "Prvý."
    ).length,
    0
  );
  const continues = notices.filter((notice) => notice.continues).length;
  assert.ok(continues > 0);
  assert.equal(notices.filter((notice) => notice.continued).length, continues);
  const words = notices
    .map(({ text }) => text)
    .join(" ")
    .split(" ").length;
  assert.equal(words, long.split(" ").length + 1);
  assert.equal(
    buildGraphicSlides({ days: [] }, ["Prvý."], "story")[0].part,
    undefined
  );
});

test("a short notice moves next to a long one instead of standing alone", () => {
  const long = "Slovo ".repeat(100).trim();
  const pages = paginateNotices([long, long, "Krátky.", "Kratší."]);
  assert.equal(pages.length, 2);
  assert.ok(pages.every(({ notices }) => notices.length === 2));
  assert.deepEqual(
    pages.flatMap(({ notices }) => notices.map(({ number }) => number)),
    ["01", "02", "03", "04"]
  );
});

test("whole notices of a full week stay readable, however many stories they need", () => {
  const texts = [420, 520, 380, 610, 450, 340, 560, 480].map((length, index) =>
    `Oznam ${index + 1} ${"celé slovo ".repeat(Math.ceil(length / 11))}`.trim()
  );
  const pages = paginateNotices(texts);
  const drawn = pages.flatMap((page) => page.notices.map(({ text }) => text));
  assert.ok(pages.length > 4);
  assert.deepEqual([...drawn].sort(), [...texts].sort());
  assert.ok(drawn.every((text) => !text.includes("…")));
  assert.ok(pages.every(({ fontSize }) => fontSize >= 38));
});

test("a place written as the intention is shown next to its time", () => {
  const days = bulletin.days.map((day) => ({
    ...day,
    status: "scheduled" as const,
    masses: [
      { time: "12:00", intention: "Sv. omša v Charite sv. Alžbety" },
      { time: "18:00", intention: "Sv. omša za farnosť" }
    ]
  }));
  const [overview] = buildGraphicSlides({ days }, [], "story");
  assert.ok(overview.kind === "masses");
  assert.deepEqual(overview.days[0].masses, [
    { time: "12:00", label: "v Charite sv. Alžbety" },
    { time: "18:00" }
  ]);
});

test("holy days of obligation follow the Slovak calendar", () => {
  assert.equal(getEasterSunday(2026), "2026-04-05");
  assert.equal(getEasterSunday(2027), "2027-03-28");
  const year = [
    "2026-01-01",
    "2026-01-06",
    "2026-05-14",
    "2026-06-04",
    "2026-06-29",
    "2026-08-15",
    "2026-11-01",
    "2026-12-08",
    "2026-12-25"
  ] as CalendarDate[];
  assert.ok(year.every(isHolyDayOfObligation));
  assert.ok(!isHolyDayOfObligation("2026-12-26" as CalendarDate));
});

test("a feast is suggested and an editor's choice wins", () => {
  const friday = bulletin.days[4];
  assert.equal(suggestFeast(friday), "obligation");
  const thursday = { ...bulletin.days[3], liturgyType: "Slávnosť" };
  assert.equal(suggestFeast(thursday), "solemnity");
  assert.equal(
    suggestFeast({ ...bulletin.days[6], liturgyType: "Slávnosť" }),
    ""
  );
  const [slide, next] = buildGraphicSlides(bulletin, [], "story", [
    "solemnity",
    "",
    "",
    "",
    "",
    "",
    ""
  ]);
  assert.ok(slide.kind === "masses" && next.kind === "masses");
  assert.equal(slide.days[0].feast, "solemnity");
  assert.ok(next.days.every((day) => !day.feast));
});

test("large Mass times spread the whole week over two stories", () => {
  const days = bulletin.days.map((day) => ({
    ...day,
    status: "scheduled" as const,
    masses: [{ time: "18:00", label: "Lieskovec" }]
  }));
  const pages = buildGraphicSlides({ days }, [], "story").flatMap((slide) =>
    slide.kind === "masses" ? [slide] : []
  );
  assert.deepEqual(
    pages.map(({ part }) => part),
    ["01 / 02", "02 / 02"]
  );
  assert.deepEqual(
    pages.flatMap((page) => page.days.map((day) => day.date)),
    days.map((day) => day.date)
  );
});

test("only an extreme week needs a third Mass story", () => {
  const week = (count: number) =>
    buildGraphicSlides(
      {
        days: bulletin.days.map((day) => ({
          ...day,
          status: "scheduled" as const,
          masses: Array.from({ length: count }, (_, index) => ({
            time: `${8 + index}:00`
          }))
        }))
      },
      [],
      "story"
    ).flatMap((slide) => (slide.kind === "masses" ? [slide.days] : []));
  assert.equal(week(1).length, 2);
  assert.equal(week(4).length, 2);
  assert.ok(week(6).length <= 3);
  assert.deepEqual(
    getMassTileRows(week(3).flat()).map((row) => row.length),
    [2, 2, 2, 1]
  );
  assert.ok(
    getMassLineHeight(week(3)[0], "story") >
      getMassLineHeight(week(4)[0], "story")
  );
});

test("dates and times stand out in a notice without changing it", () => {
  const text =
    "V stredu 11. novembra bude o 12.00 hod. sv. omša na Charite sv. Alžbety, 15. výročie.";
  const words = splitNoticeWords(text);
  assert.equal(
    words
      .map((word) => word.text)
      .join(" ")
      .replaceAll("\u00a0", " "),
    text
  );
  assert.deepEqual(
    words
      .filter((word) => word.strong)
      .map((word) => word.text.replaceAll("\u00a0", " ")),
    ["V stredu", "11. novembra", "o 12.00 hod."]
  );
});

test("Mass tags are written as full words", () => {
  assert.equal(getMassTag("Deti"), "Detská");
  assert.equal(getMassTag("Mládež"), "Mládežnícka");
  assert.equal(getMassTag("v Charite sv. Alžbety"), "V Charite sv. Alžbety");
  assert.equal(getMassTag("Lieskovec"), "Lieskovec");
});

test("a cancelled Mass is marked among the times", () => {
  const days = bulletin.days.map((day) => ({
    ...day,
    status: "scheduled" as const,
    masses: [
      { time: "06:30", intention: "Za farnosť", celebrant: "Novák" },
      { time: "12:00", intention: "Rekolekcie – sv. omša nebude" }
    ]
  }));
  const slides = buildGraphicSlides({ days }, [], "story", undefined, true);
  const [overview] = slides;
  assert.ok(overview.kind === "masses");
  assert.deepEqual(overview.days[0].masses[1], {
    time: "12:00",
    label: "nebude",
    cancelled: true
  });
  assert.match(
    JSON.stringify(slides.filter((slide) => slide.kind === "intentions")),
    /12:00/
  );
});

test("the check before download finds missing and suspicious entries", () => {
  const good = { time: "18:00", intention: "Za farnosť", celebrant: "Novák" };
  const days = bulletin.days.map((day) => ({
    ...day,
    liturgy: "Féria",
    status: "scheduled" as const,
    masses: [good]
  }));
  const check = (masses: object[], notices: string[] = []) =>
    checkBulletin(
      monday,
      [{ ...days[0], masses: masses as (typeof good)[] }, ...days.slice(1)],
      notices
    ).map(({ message }) => message);

  assert.deepEqual(
    check([good], ["V stredu 23. decembra bude spoveď.", "Dňa 3. januára."]),
    []
  );
  assert.deepEqual(check([{ time: "18:00" }]), ["Chýba kňaz a úmysel."]);
  assert.match(check([{ ...good, celebrant: "-------" }])[0], /pomlčky/);
  assert.match(
    check([{ ...good, intention: "+ Petrone-la" }])[0],
    /Petrone-la/
  );
  assert.match(check([good, { ...good, label: "Lieskovec" }])[0], /dve omše/);
  assert.match(check([])[0], /žiadna omša/);
  assert.match(check([good], ["V stredu 24. decembra."])[0], /štvrtok/);
  assert.deepEqual(check([good], ["V nedeľu 3. januára."]), []);
});

test("celebrants and intentions appear only in the intention stories", () => {
  const story = buildGraphicSlides(
    bulletin,
    bulletin.announcements,
    "story",
    undefined,
    true
  );
  assert.ok(
    buildGraphicSlides(bulletin, [], "story").every(
      (slide) => slide.kind !== "intentions"
    )
  );
  assert.match(
    JSON.stringify(story.filter((slide) => slide.kind === "intentions")),
    /Za farnosť/
  );
  const slides = JSON.stringify(
    story.filter((slide) => slide.kind !== "intentions")
  );
  assert.doesNotMatch(slides, /Kaplán|Za farnosť/);
  assert.match(slides, /Nemocnica/);
});

test("a busy week splits into few stories without losing a day or Mass", () => {
  const days = bulletin.days.map((day) => ({
    ...day,
    status: "scheduled" as const,
    masses: ["06:30", "12:00", "18:00", "19:00"].map((time) => ({
      time,
      celebrant: time === "12:00" ? "-------" : "Mgr. Novák",
      intention:
        "Za zdravie a Božiu pomoc pre rodinu a všetkých jej členov a priateľov"
    }))
  }));
  const pages = buildGraphicSlides(
    { days },
    [],
    "story",
    undefined,
    true
  ).flatMap((slide) => (slide.kind === "intentions" ? [slide.days] : []));
  assert.equal(pages.length, 4);
  assert.deepEqual(
    pages.flat().map((day) => day.date),
    days.map((day) => day.date)
  );
  assert.ok(pages.flat().every((day) => day.masses.length === 4));
  assert.equal(pages[0][0].masses[0].celebrant, "Novák");
  assert.equal(pages[0][0].masses[1].celebrant, undefined);
});

test("an intention keeps one-letter words and + off the end of a line", () => {
  assert.deepEqual(
    layoutIntention({ time: "6:30", intention: "+ Ján a Eva" }, "story"),
    {
      text: "+\u00a0Ján a\u00a0Eva",
      lines: 1
    }
  );
  for (let length = 1; length < 60; length++) {
    const { text, lines } = layoutIntention(
      {
        time: "6:30",
        celebrant: "Kaniansky",
        intention: `${"x".repeat(length)} ${"Anna a Peter, ".repeat(30)}`
      },
      "facebook"
    );
    assert.equal(lines, 3);
    assert.match(text, /[^\s,]{2,}…$/u);
    assert.doesNotMatch(text, /(?:^|\s)[a+] /u);
  }
});

test("weeks and filenames describe the picture", () => {
  assert.equal(formatGraphicWeek(monday), "21. – 27. decembra");
  assert.equal(
    formatGraphicWeek("2026-12-28" as CalendarDate),
    "28. decembra – 3. januára"
  );
  const slides = buildGraphicSlides(bulletin, ["Oznam"], "story");
  assert.equal(
    graphicFilename(monday, "story", slides, slides.length - 1),
    "oznamy-2026-12-21-story-1.png"
  );
});

test("only a missing day title is completed and an outage is tolerated", async () => {
  const [first, second, third] = bulletin.days;
  const days = await completeLiturgy(
    [first, { ...second, liturgy: "" }, { ...third, liturgy: "" }],
    async (date) => {
      if (date === third.date) throw new Error("offline");
      return {
        date,
        verses: [{ text: "Verš", celebration: "Utorok po 4. adventnej nedeli" }]
      };
    }
  );
  assert.equal(days[0].liturgy, first.liturgy);
  assert.equal(days[1].liturgy, "Utorok po 4. adventnej nedeli");
  assert.equal(days[2].liturgy, "");
});

test("a picture has the exact size of its format", async () => {
  const [slide] = buildGraphicSlides(bulletin, [], "instagram");
  const response = await renderBulletinGraphic(slide, "instagram", monday);
  const png = Buffer.from(await response.arrayBuffer());
  assert.equal(response.headers.get("content-type"), "image/png");
  assert.equal(png.readUInt32BE(16), 1080);
  assert.equal(png.readUInt32BE(20), 1440);
});
