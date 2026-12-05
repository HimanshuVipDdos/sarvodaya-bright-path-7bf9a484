import { createFileRoute } from "@tanstack/react-router";
import { ResourceManager, type Column, type Field } from "@/components/admin/resource-manager";
import { LectureLiveSwitcher } from "@/components/admin/lecture-live-switcher";

type Lecture = {
  id: string; title: string; subject: string | null; chapter: string | null;
  lecture_number: number | null; is_published: boolean; batch_id: string | null;
  faculty: string | null;
};

const columns: Column<Lecture>[] = [
  { key: "title", label: "Title", render: (r) => <span className="font-medium">{r.title}</span> },
  { key: "batch_id", label: "Batch" },
  { key: "faculty", label: "Faculty", render: (r) => r.faculty || "—" },
  { key: "subject", label: "Subject" },
  { key: "chapter", label: "Chapter" },
  { key: "lecture_number", label: "#" },
  { key: "is_published", label: "Published", render: (r) => (r.is_published ? "✓" : "—") },
];

const fields: Field[] = [
  { name: "batch_id", label: "Batch", type: "batch", required: true },
  { name: "title", label: "Title", type: "text", required: true },
  { name: "faculty", label: "Faculty / Teacher Name", type: "text", placeholder: "Select or type teacher name (e.g. Anurag Sir)" },
  { name: "subject", label: "Subject", type: "text" },
  { name: "chapter", label: "Chapter", type: "text" },
  { name: "lecture_number", label: "Lecture #", type: "number" },
  { name: "duration_minutes", label: "Duration (min)", type: "number" },
  { name: "video_url", label: "Video / YouTube Embed URL", type: "video", required: true },
  { name: "thumbnail_url", label: "Thumbnail / Cover Image", type: "image", bucket: "batch-thumbnails", aspect: 16 / 9 },
  { name: "description", label: "Description", type: "textarea" },
  { name: "is_published", label: "Published", type: "boolean" },
];

export const Route = createFileRoute("/_authenticated/admin/lectures")({
  component: () => (
    <ResourceManager<Lecture>
      table="lectures"
      eyebrow="Admin"
      title="Recorded Lectures"
      description="Select a batch first, then upload and verify YouTube / video lectures."
      columns={columns}
      fields={fields}
      defaults={{ is_published: true }}
      searchKeys={["title", "subject", "chapter", "faculty"]}
      requireBatchFirst={true}
      headerBanner={<LectureLiveSwitcher current="recorded" />}
    />
  ),
});
