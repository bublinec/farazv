import { notFound } from "next/navigation";
import { BulletinGraphics } from "@/components/admin/BulletinGraphics";
import { plainNotice } from "@/lib/bulletin-graphics";
import { requireEditorPage } from "@/server/auth";
import { getRecord } from "@/server/content-store";

export default async function BulletinGraphicsPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  await requireEditorPage();
  const record = await getRecord((await params).id);
  if (record?.kind !== "bulletin") notFound();
  return (
    <BulletinGraphics
      id={record.id}
      weekStart={record.draft.weekStart}
      days={record.draft.days}
      announcements={record.draft.announcements
        .map(plainNotice)
        .filter(Boolean)}
    />
  );
}
