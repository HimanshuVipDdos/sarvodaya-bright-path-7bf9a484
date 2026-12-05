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
<<<<<<< HEAD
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
=======
  {
    name: "video_url",
    label: "Video / Lecture Link (YouTube / SpoilShield / Drive)",
    type: "url",
    required: true,
    placeholder: "YouTube ya SpoilShield link paste karein (e.g. https://youtu.be/... ya https://spoilshield.com/v/...)",
    helper: "💡 Teacher Tip: YouTube ya SpoilShield (spoilshield.com/v/...) link paste karein. Zero-distraction player aur thumbnail automatically lag jayega.",
  },
  {
    name: "title",
    label: "Lecture Title (क्लास का नाम)",
    type: "text",
    required: true,
    placeholder: "e.g. Physics – Kinematics – Lecture 01",
  },
  {
    name: "batch_id",
    label: "Target Batch (किस बैच के लिए है?)",
    type: "batch",
  },
  {
    name: "faculty",
    label: "Faculty / Teacher Name (पढ़ाने वाले शिक्षक)",
    type: "text",
    placeholder: "Select or type teacher name (e.g. Anurag Sir)",
  },
  {
    name: "subject",
    label: "Subject (सब्जेक्ट)",
    type: "text",
    placeholder: "e.g. Physics",
  },
  {
    name: "chapter",
    label: "Chapter (चैप्टर)",
    type: "text",
    placeholder: "e.g. Kinematics",
  },
  {
    name: "lecture_number",
    label: "Lecture # (लेक्चर नंबर)",
    type: "number",
    placeholder: "e.g. 1",
  },
  {
    name: "thumbnail_url",
    label: "Custom Thumbnail / Cover (Optional)",
    type: "image",
    bucket: "batch-thumbnails",
    helper: "YouTube video ka thumbnail automatically lag jata hai. Agar badalna ho tabhi photo upload karein.",
  },
  {
    name: "duration_minutes",
    label: "Duration in Minutes (Optional)",
    type: "number",
    placeholder: "e.g. 60",
  },
  {
    name: "description",
    label: "Description (विवरण - Optional)",
    type: "textarea",
  },
  {
    name: "is_published",
    label: "Published (विद्यार्थियों को पोर्टल पर दिखे)",
    type: "boolean",
  },
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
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
<<<<<<< HEAD
      requireBatchFirst={true}
=======
      headerBanner={<LectureLiveSwitcher current="recorded" />}
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
    />
  ),
});
