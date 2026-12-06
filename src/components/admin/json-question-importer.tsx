import { useState, useRef, useMemo } from "react";
import {
  FileCode,
  Upload,
  Download,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  Sparkles,
  Award,
  ImageIcon,
  Copy,
  Layers,
  ArrowRight,
  Eye,
  Palette,
  Check,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { adminBulkInsertQuestions } from "@/lib/admin-resource.functions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  parseTeacherJsonQuestions,
  buildFinalQuestionText,
  formatPyqLabel,
  NormalizedQuestionPayload,
} from "@/lib/cbt-pyq-utils";
import { detectDiagramNeeds } from "@/lib/diagram-generator";
import { DiagramStudio } from "@/components/admin/diagram-studio";
import { cn } from "@/lib/utils";

interface UploadedDiagram {
  name: string;
  url: string;
  matchedQ?: number;
}

interface JsonQuestionImporterProps {
  testId: string;
  testTitle?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  currentQuestionCount: number;
  positiveMarks?: number;
}

export function JsonQuestionImporter({
  testId,
  testTitle,
  open,
  onOpenChange,
  onSuccess,
  currentQuestionCount,
  positiveMarks = 1,
}: JsonQuestionImporterProps) {
  const [jsonText, setJsonText] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [showPreview, setShowPreview] = useState(true);
  const [sessionAddedCount, setSessionAddedCount] = useState(0);
  const [activePromptKey, setActivePromptKey] = useState<"paper" | "doc" | "fresh" | "hindi_ssc">("paper");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const AI_PROMPTS: Record<
    "paper" | "doc" | "fresh" | "hindi_ssc",
    { label: string; desc: string; prompt: string }
  > = {
    paper: {
      label: "📄 Paper PDF / Photo -> JSON",
      desc: "Extract ALL MCQs from a paper/PDF/photo (bilingual EN + Modern Hindi, Hints & Solutions, no marks field)",
      prompt: `Extract ALL MCQ questions from the provided exam paper/PDF/photo into a strictly valid JSON array [...].
IMPORTANT RULES:
1. EXACT COUNT & BATCHING: Extract EVERY single question (or exact requested count). Output 40 questions per batch (Batch 1: Q1–Q40), then STOP and ask "Continue Batch 2" until ALL questions are complete. Never skip or summarize!
2. BILINGUAL FORMAT (Modern Exam Hindi): For Maths, Reasoning, Physics, Chemistry, Biology, GK/GS, write English and Modern Exam Hindi separated by \\n[HI]  (avoid heavy Sanskritized Hindi; keep common terms like Radius, Resistance, Profit, Ratio, Triangle, Equation, Speed, Average, Cell naturally in Hinglish/English). Keep English Language/Comprehension questions strictly in English only.
3. SCHEMA (NO "marks" field): Output ONLY raw JSON array [...] with double-escaped LaTeX (\\\\frac, \\\\sqrt, \\\\times, \\\\theta). Always include "hint" (1-line clue) and "explanation" (step-by-step solution). Only add "image_url" if a diagram exists; omit otherwise.
{"question_text":"English question\\n[HI] आसान आधुनिक हिंदी प्रश्न","option_a":"Eng A\\n[HI] हिंदी A","option_b":"Eng B\\n[HI] हिंदी B","option_c":"Eng C\\n[HI] हिंदी C","option_d":"Eng D\\n[HI] हिंदी D","correct_option":"a|b|c|d","topic":"Subject - Subtopic","hint":"1-line clue","explanation":"Step-by-step solution\\n[HI] आसान हिंदी हल"}`,
    },
    doc: {
      label: "📚 Notes / Document -> JSON",
      desc: "Generate exam-level bilingual MCQs from study notes or chapters (40 per batch, Hints & Solutions)",
      prompt: `Read the provided notes/document and create high-quality exam MCQs in a strictly valid JSON array [...].
IMPORTANT RULES:
1. EXACT COUNT & BATCHING: Generate the EXACT total number of questions requested (e.g. 50 / 100 / 150 / unlimited). Output 40 questions per batch (Batch 1: Q1–Q40), then STOP and ask "Continue Batch 2" until complete.
2. BILINGUAL FORMAT (Modern Exam Hindi): Format Maths, Reasoning, Science, GK/GS bilingually using \\n[HI]  with natural Modern Exam Hindi (keeping terms like Radius, Resistance, Profit, Ratio, Triangle, Equation, Speed, Average, Cell intact). Keep English Language/Comprehension strictly in English.
3. SCHEMA (NO "marks" field): Return ONLY raw JSON array [...] with double-escaped LaTeX (\\\\frac, \\\\sqrt). Always include "hint" and "explanation". Omit "image_url" unless a diagram is needed.
{"question_text":"English question\\n[HI] आसान आधुनिक हिंदी प्रश्न","option_a":"Eng A\\n[HI] हिंदी A","option_b":"Eng B\\n[HI] हिंदी B","option_c":"Eng C\\n[HI] हिंदी C","option_d":"Eng D\\n[HI] हिंदी D","correct_option":"a|b|c|d","topic":"Subject - Chapter","hint":"1-line clue","explanation":"Step-by-step solution\\n[HI] आसान हिंदी हल"}`,
    },
    fresh: {
      label: "✨ Fresh Mock Test",
      desc: "Create a brand-new full-length bilingual mock test (SSC / UP Police / Railway / JEE / NEET / Banking)",
      prompt: `Create a fresh full-length competitive exam mock test (Exam: [SSC CGL / UP Police / Railway / JEE / NEET / Banking], Total Questions: [100 / 150 / 200]) divided across exam sections.
IMPORTANT RULES:
1. EXACT COUNT & BATCHING: Generate the EXACT Total Questions requested. Send strictly 40 questions per message (Batch 1: Q1–Q40) in valid JSON array [...] format, then STOP and wait for "Continue Batch 2" until all batches finish. Never stop mid-object!
2. BILINGUAL FORMAT (Modern Exam Hindi): Keep the English Language/Comprehension section strictly in English. Format ALL other subjects (Maths, Reasoning, Physics, Chemistry, Biology, GK/GS) bilingually using \\n[HI]  with easy, natural Modern Exam Hindi (keep terms like Radius, Resistance, Profit, Ratio, Triangle, Equation, Speed, Average, Cell intact).
3. SCHEMA (NO "marks" field): Return ONLY raw JSON array [...] with double-escaped LaTeX (\\\\frac, \\\\sqrt, \\\\times). Always include "hint" and "explanation". Omit "image_url" unless a diagram is needed.
{"question_text":"English question\\n[HI] आसान आधुनिक हिंदी प्रश्न","option_a":"Eng A\\n[HI] हिंदी A","option_b":"Eng B\\n[HI] हिंदी B","option_c":"Eng C\\n[HI] हिंदी C","option_d":"Eng D\\n[HI] हिंदी D","correct_option":"a|b|c|d","topic":"Section - Subtopic","hint":"1-line clue","explanation":"Step-by-step shortcut\\n[HI] आसान हिंदी हल"}`,
    },
    hindi_ssc: {
      label: "🎯 Topic-Wise Practice Set",
      desc: "Generate a focused topic-wise bilingual practice set with shortcuts, Modern Exam Hindi & exact count",
      prompt: `Create a focused Topic-Wise Practice Set (Exam: [SSC / Railway / JEE / NEET / UP Police], Topic: [Algebra / Optics / Polity / Reasoning], Total Questions: [40 / 60 / 100]).
IMPORTANT RULES:
1. EXACT COUNT & BATCHING: Generate the EXACT Total Questions requested. Output 40 questions per batch (Batch 1: Q1–Q40) in strictly valid JSON array [...] format, then STOP and ask "Continue Batch 2" until exact count is reached.
2. BILINGUAL FORMAT (Modern Exam Hindi): Write English + Modern Exam Hindi separated by \\n[HI]  (avoid heavy Sanskritized Hindi; keep terms like Radius, Resistance, Profit, Ratio, Triangle, Equation, Speed, Average, Cell naturally intact). For English Grammar/Comprehension topics, keep strictly English only.
3. SCHEMA (NO "marks" field): Return ONLY raw JSON array [...] with double-escaped LaTeX (\\\\frac, \\\\sqrt). Always include "hint" and "explanation". Omit "image_url" unless a diagram is required.
{"question_text":"English question\\n[HI] आसान आधुनिक हिंदी प्रश्न","option_a":"Eng A\\n[HI] हिंदी A","option_b":"Eng B\\n[HI] हिंदी B","option_c":"Eng C\\n[HI] हिंदी C","option_d":"Eng D\\n[HI] हिंदी D","correct_option":"a|b|c|d","topic":"Subject - Topic","hint":"1-line clue","explanation":"Step-by-step shortcut\\n[HI] आसान हिंदी हल"}`,
    },
  };

  // Multi-image upload states
  const [uploadedImages, setUploadedImages] = useState<UploadedDiagram[]>([]);
  const [isUploadingImages, setIsUploadingImages] = useState(false);

  // Diagram Studio state
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioContext, setStudioContext] = useState<{
    text: string;
    qIndex: number;
  } | null>(null);

  // Pre-flight parsing & validation
  const parseResult = useMemo(() => {
    if (!jsonText.trim()) return null;
    return parseTeacherJsonQuestions(jsonText);
  }, [jsonText]);

  const dedupedInfo = useMemo(() => {
    if (!parseResult || parseResult.questions.length === 0) {
      return { unique: [], duplicateCount: 0 };
    }
    const seen = new Set<string>();
    const unique: typeof parseResult.questions = [];
    for (const q of parseResult.questions) {
      const key = q.question_text.trim().toLowerCase().replace(/\s+/g, " ");
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(q);
      }
    }
    return {
      unique,
      duplicateCount: parseResult.questions.length - unique.length,
    };
  }, [parseResult]);

  const handleRemoveDuplicates = () => {
    if (dedupedInfo.duplicateCount === 0) return;
    const cleanArray = dedupedInfo.unique.map((q) => ({
      question_text: q.question_text,
      option_a: q.option_a,
      option_b: q.option_b,
      option_c: q.option_c,
      option_d: q.option_d,
      correct_option: q.correct_option,
      ...(q.topic ? { topic: q.topic } : {}),
      ...(q.hint ? { hint: q.hint } : {}),
      ...(q.explanation ? { explanation: q.explanation } : {}),
    }));
    setJsonText(JSON.stringify(cleanArray, null, 2));
    toast.success(`Removed ${dedupedInfo.duplicateCount} duplicate(s)! ${cleanArray.length} unique questions ready.`);
  };

  // Sample JSON Template Generator
  const downloadSampleJson = () => {
    const sample = {
      exam: "UP Police Constable",
      year: 2024,
      shift: "17 Feb Shift 1",
      topic: "General Knowledge & Science",
      questions: [
        {
          question:
            "उत्तर प्रदेश में 'कुंभ मेला' प्रत्येक कितने वर्षों के अंतराल पर आयोजित किया जाता है?\n(At what interval is the Kumbh Mela held in Uttar Pradesh?)",
          options: {
            A: "6 वर्ष (6 Years)",
            B: "12 वर्ष (12 Years)",
            C: "10 वर्ष (10 Years)",
            D: "14 वर्ष (14 Years)",
          },
          correct_answer: "B",
          hint: "यह महापर्व प्रत्येक 12 वर्ष में गंगा-यमुना-सरस्वती के संगम पर होता है।",
          explanation:
            "प्रयागराज में महाकुंभ मेला प्रत्येक 12 वर्ष के अंतराल पर तथा अर्धकुंभ 6 वर्ष के अंतराल पर आयोजित किया जाता है। (Maha Kumbh is held every 12 years and Ardh Kumbh every 6 years in Prayagraj.)",
          topic: "UP GK",
          marks: 2,
          is_pyq: true,
          pyq_exam: "UP Police Constable",
          pyq_year: "2024",
          pyq_shift: "17 Feb Shift 1",
        },
        {
          question:
            "नीचे दिए गए विद्युत परिपथ (circuit diagram) में A और B के बीच तुल्य प्रतिरोध (Equivalent Resistance) ज्ञात कीजिए:\n\n![Circuit Diagram](https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=600&auto=format&fit=crop&q=80)",
          options: {
            A: "4 Ω",
            B: "8 Ω",
            C: "12 Ω",
            D: "16 Ω",
          },
          correct_answer: "A",
          explanation:
            "समानांतर क्रम में जुड़े दो 8 Ω के प्रतिरोधकों का तुल्य प्रतिरोध:\n$$R_{eq} = \\frac{R_1 \\times R_2}{R_1 + R_2} = \\frac{8 \\times 8}{8 + 8} = 4\\ \\Omega$$\nअतः सही विकल्प (A) है।",
          topic: "Physics",
          marks: 4,
          is_pyq: true,
          pyq_exam: "JEE Main",
          pyq_year: "2024",
          pyq_shift: "27 Jan Shift 1",
        },
        {
          question:
            "यदि $\\sqrt{x} + \\frac{1}{\\sqrt{x}} = 3$ है, तो $x^2 + \\frac{1}{x^2}$ का मान क्या होगा?",
          options: {
            A: "47",
            B: "49",
            C: "51",
            D: "53",
          },
          correct_answer: "A",
          explanation:
            "दोनों पक्षों का वर्ग करने पर:\n$$x + \\frac{1}{x} + 2 = 9 \\implies x + \\frac{1}{x} = 7$$\nपुनः वर्ग करने पर:\n$$x^2 + \\frac{1}{x^2} + 2 = 49 \\implies x^2 + \\frac{1}{x^2} = 47$$\nसही उत्तर (A) है।",
          topic: "Mathematics",
          marks: 4,
          is_pyq: true,
          pyq_exam: "SSC CGL",
          pyq_year: "2023",
          pyq_shift: "Tier 1",
        },
      ],
    };

    const blob = new Blob([JSON.stringify(sample, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sarvodaya_cbt_pyq_sample.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("Sample JSON template downloaded with PYQ & Diagram examples!");
  };

  // Load from File picker
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = ev.target?.result as string;
      if (content) {
        setJsonText(content);
        toast.info(`Loaded JSON file: ${file.name}`);
      }
    };
    reader.onerror = () => toast.error("Could not read file");
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // Batch Image Uploader & Auto-Mapping
  const handleImageFilesUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploadingImages(true);
    toast.info(`Uploading ${files.length} diagram image(s) to cloud storage...`);

    const newUploaded: UploadedDiagram[] = [];
    let updatedJsonText = jsonText;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const ext = file.name.split(".").pop() || "png";
        const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `cbt_diagrams/${Date.now()}_${Math.random()
          .toString(36)
          .slice(2, 7)}_${cleanName}`;

        let publicUrl = "";
        const buckets = ["study-materials", "public", "gallery"];
        for (const bucket of buckets) {
          const { error } = await supabase.storage
            .from(bucket)
            .upload(path, file, { cacheControl: "3600", upsert: true });
          if (!error) {
            const { data: { publicUrl: url } } = supabase.storage.from(bucket).getPublicUrl(path);
            if (url) {
              publicUrl = url;
              break;
            }
          }
        }
        if (!publicUrl) {
          // Fallback to Data URL if storage upload fails
          publicUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = (ev) => resolve(ev.target?.result as string);
            reader.readAsDataURL(file);
          });
        }

        // Check if filename references question # + optional target (_a, _b, _c, _d, _sol):
        // e.g. "1.png", "q1.png", "q1_a.png", "q5_sol.jpg", "question_2_b.png"
        let matchedQ: number | undefined;
        let matchedTarget: "question" | "a" | "b" | "c" | "d" | "sol" = "question";
        const numMatch = file.name.match(/^(?:q(?:uestion)?[_-]?)?(\d+)(?:[_-](a|b|c|d|sol|solution))?/i);
        if (numMatch) {
          matchedQ = parseInt(numMatch[1], 10);
          const suffix = (numMatch[2] || "").toLowerCase();
          if (suffix === "a" || suffix === "b" || suffix === "c" || suffix === "d") {
            matchedTarget = suffix;
          } else if (suffix === "sol" || suffix === "solution") {
            matchedTarget = "sol";
          }
        }

        // If JSON references this filename directly (e.g. "circuit.png" or "q1.png"), replace with public URL!
        if (updatedJsonText.includes(file.name)) {
          updatedJsonText = updatedJsonText.split(file.name).join(publicUrl);
        }

        newUploaded.push({ name: file.name, url: publicUrl, matchedQ, matchedTarget } as any);
      } catch (err: any) {
        console.error("Failed uploading image:", file.name, err);
      }
    }

    // Auto-attach matched images to corresponding questions in JSON if available
    if (updatedJsonText) {
      try {
        const parsed = JSON.parse(updatedJsonText);
        const targetList = Array.isArray(parsed)
          ? parsed
          : parsed.questions || parsed.data || parsed.items;

        if (Array.isArray(targetList)) {
          let changed = false;
          newUploaded.forEach((img: any) => {
            if (img.matchedQ && img.matchedQ <= targetList.length) {
              const qObj = targetList[img.matchedQ - 1];
              const tgt = img.matchedTarget || "question";
              if (tgt === "a" || tgt === "b" || tgt === "c" || tgt === "d") {
                const key = `option_${tgt}`;
                if (qObj.options && typeof qObj.options === "object" && !Array.isArray(qObj.options)) {
                  const cur = String(qObj.options[tgt] ?? qObj.options[tgt.toUpperCase()] ?? "");
                  if (!cur.includes(img.url)) {
                    qObj.options[tgt] = (cur ? `${cur}\n` : "") + `![Option ${tgt.toUpperCase()}](${img.url})`;
                    changed = true;
                  }
                } else {
                  const cur = String(qObj[key] ?? "");
                  if (!cur.includes(img.url)) {
                    qObj[key] = (cur ? `${cur}\n` : "") + `![Option ${tgt.toUpperCase()}](${img.url})`;
                    changed = true;
                  }
                }
              } else if (tgt === "sol") {
                const cur = String(qObj.explanation ?? qObj.solution ?? "");
                if (!cur.includes(img.url)) {
                  const next = (cur ? `${cur}\n\n` : "") + `![Solution Diagram](${img.url})`;
                  if ("explanation" in qObj) qObj.explanation = next;
                  else qObj.solution = next;
                  changed = true;
                }
              } else {
                const qText = qObj.question || qObj.question_text || "";
                const alreadyLinked =
                  qText.includes(img.url) ||
                  qObj.image_url === img.url ||
                  qObj.diagram_url === img.url ||
                  qObj.image === img.url;
                if (!alreadyLinked) {
                  const updated = qText.trim() + `\n\n![Diagram](${img.url})`;
                  if (qObj.question !== undefined) qObj.question = updated;
                  else qObj.question_text = updated;
                  changed = true;
                }
              }
            }
          });
          if (changed) {
            updatedJsonText = JSON.stringify(parsed, null, 2);
          }
        }
      } catch {
        // Ignore JSON syntax error if teacher is still typing
      }
    }

    setJsonText(updatedJsonText);
    setUploadedImages((prev) => [...prev, ...newUploaded]);
    setIsUploadingImages(false);

    const autoMatchedCount = newUploaded.filter(
      (img) => img.matchedQ !== undefined
    ).length;
    toast.success(
      `Uploaded ${newUploaded.length} diagram(s)! ${
        autoMatchedCount > 0
          ? `(${autoMatchedCount} auto-mapped to questions by filename)`
          : ""
      }`
    );
    if (imageInputRef.current) imageInputRef.current.value = "";
  };

  // Manually Assign an Uploaded Image to Question #
  const assignImageToQuestion = (imageUrl: string, qIndex: number) => {
    try {
      const parsed = JSON.parse(jsonText);
      const targetList = Array.isArray(parsed)
        ? parsed
        : parsed.questions || parsed.data || parsed.items;

      if (Array.isArray(targetList) && targetList[qIndex]) {
        const qObj = targetList[qIndex];
        const qText = qObj.question || qObj.question_text || "";
        if (!qText.includes(imageUrl)) {
          const updated = qText.trim() + `\n\n![Diagram](${imageUrl})`;
          if (qObj.question) qObj.question = updated;
          if (qObj.question_text) qObj.question_text = updated;
          setJsonText(JSON.stringify(parsed, null, 2));
          toast.success(`Assigned diagram to Question #${qIndex + 1}!`);
        } else {
          toast.info(`Diagram is already attached to Question #${qIndex + 1}.`);
        }
      }
    } catch {
      toast.error("Please ensure JSON syntax is valid before assigning diagrams.");
    }
  };

  // Handle Diagram Studio Insert
  const handleInsertStudioDiagram = (markdownTag: string) => {
    if (!studioContext) return;
    const targetIdx = studioContext.qIndex;

    try {
      const parsed = JSON.parse(jsonText);
      const targetList = Array.isArray(parsed)
        ? parsed
        : parsed.questions || parsed.data || parsed.items;

      if (Array.isArray(targetList) && targetList[targetIdx]) {
        const qObj = targetList[targetIdx];
        const currentQText = qObj.question || qObj.question_text || "";
        const updatedQText = currentQText.trim() + "\n\n" + markdownTag;
        if (qObj.question) qObj.question = updatedQText;
        if (qObj.question_text) qObj.question_text = updatedQText;
        setJsonText(JSON.stringify(parsed, null, 2));
        toast.success(`Auto-generated diagram added to Question #${targetIdx + 1}!`);
      }
    } catch {
      // If raw text
      setJsonText(
        (prev) => prev + `\n\n// Added Diagram for Q#${targetIdx + 1}:\n${markdownTag}`
      );
    }
  };

  // Execute Bulk Import to Database
  const handleImport = async (keepOpen = false) => {
    if (!parseResult || parseResult.questions.length === 0) {
      toast.error("No valid questions detected yet. Paste JSON or check syntax.");
      return;
    }

    try {
      setIsImporting(true);

      const baseSort = currentQuestionCount + sessionAddedCount;
      const rowsToInsert = parseResult.questions.map((q, idx) => {
        const finalQuestionText = buildFinalQuestionText(
          q.question_text,
          q.explanation,
          q.pyq,
          q.hint
        );

        return {
          test_id: testId,
          question_text: finalQuestionText,
          option_a: q.option_a,
          option_b: q.option_b,
          option_c: q.option_c,
          option_d: q.option_d,
          correct_option: q.correct_option,
          topic: q.topic || null,
          marks: positiveMarks,
          sort_order: baseSort + idx,
        };
      });

      // Insert in chunks of 200 via server admin client (unlimited count, bypasses RLS & timeouts)
      const chunkSize = 200;
      for (let i = 0; i < rowsToInsert.length; i += chunkSize) {
        const chunk = rowsToInsert.slice(i, i + chunkSize);
        try {
          await adminBulkInsertQuestions({ data: { test_id: testId, rows: chunk as any } });
        } catch (srvErr: any) {
          const { error } = await supabase.from("cbt_questions").insert(chunk);
          if (error) throw new Error(error.message || srvErr?.message);
        }
      }

      const newTotal = sessionAddedCount + rowsToInsert.length;
      setSessionAddedCount(newTotal);
      toast.success(
        keepOpen
          ? `Saved ${rowsToInsert.length} questions! Paste your next JSON batch below.`
          : `Successfully imported ${rowsToInsert.length} questions!`
      );
      setJsonText("");
      setUploadedImages([]);
      onSuccess();
      if (!keepOpen) {
        setSessionAddedCount(0);
        onOpenChange(false);
      }
    } catch (err: any) {
      toast.error(`Import failed: ${err.message}`);
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-4xl max-h-[94vh] flex flex-col p-0 overflow-hidden rounded-3xl border-slate-200">
          {/* Header */}
          <div className="p-5 sm:p-6 border-b border-slate-100 bg-gradient-to-r from-amber-50/70 via-indigo-50/40 to-slate-50">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-400 text-white flex items-center justify-center shadow-md shadow-amber-500/20 shrink-0">
                  <FileCode className="w-5 h-5" />
                </div>
                <div>
                  <DialogTitle className="text-base sm:text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
                    JSON Bulk Importer{" "}
                    <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                      PYQ, Multi-Images & Auto-Diagram
                    </span>
                  </DialogTitle>
                  <DialogDescription className="text-xs text-slate-500 mt-0.5">
                    Import full test papers with diagrams, auto-match multiple images at once, or auto-generate vector diagrams for questions that need figures.
                  </DialogDescription>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={downloadSampleJson}
                  className="text-xs font-bold text-amber-800 border-amber-300 bg-amber-50 hover:bg-amber-100 gap-1.5 rounded-xl h-8 shrink-0 shadow-2xs"
                >
                  <Download className="w-3.5 h-3.5" /> Sample JSON Template
                </Button>
              </div>
            </div>
          </div>

          {/* Body */}
          <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
            {/* Action Row: Load JSON file, Load Multiple Images, Open Auto-Visualizer */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 bg-slate-50 p-2.5 rounded-2xl border border-slate-200/80">
              <div className="flex flex-wrap items-center gap-2">
                {/* 1. Upload .json File */}
                <input
                  type="file"
                  ref={fileInputRef}
                  accept=".json,application/json"
                  className="hidden"
                  onChange={handleFileUpload}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-8 text-xs rounded-xl gap-1.5 border-slate-300 bg-white shadow-2xs"
                >
                  <Upload className="w-3.5 h-3.5 text-slate-600" />
                  Load .json File
                </Button>

                {/* 2. Upload Multiple Diagram Images */}
                <input
                  type="file"
                  ref={imageInputRef}
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleImageFilesUpload}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isUploadingImages}
                  onClick={() => imageInputRef.current?.click()}
                  className="h-8 text-xs font-bold rounded-xl gap-1.5 border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 shadow-2xs"
                >
                  {isUploadingImages ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5 text-indigo-600" />
                  )}
                  Upload Multiple Images (Auto-Map)
                </Button>

                {/* 3. Open Diagram Studio */}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setStudioContext({ text: jsonText, qIndex: 0 });
                    setStudioOpen(true);
                  }}
                  className="h-8 text-xs font-bold rounded-xl gap-1.5 border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100 shadow-2xs"
                >
                  <Palette className="w-3.5 h-3.5 text-purple-600" />
                  Auto Diagram Studio
                </Button>
              </div>

              {jsonText && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowPreview(!showPreview)}
                  className="h-8 text-xs rounded-xl gap-1 text-slate-600 hover:text-slate-900"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {showPreview ? "Hide Live Preview" : "View Live Preview"}
                </Button>
              )}
            </div>

            {/* Visual Image Tray: If multiple images uploaded */}
            {uploadedImages.length > 0 && (
              <div className="rounded-2xl border border-indigo-100 bg-indigo-50/30 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-indigo-950">
                  <span className="flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-indigo-600" />
                    Uploaded Diagram Images ({uploadedImages.length}):
                  </span>
                  <span className="text-[11px] text-slate-500 font-normal">
                    Tip: Name images <code>1.png</code>, <code>2.jpg</code> to auto-attach to Question 1, 2...
                  </span>
                </div>

                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {uploadedImages.map((img, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-2 bg-white rounded-xl border border-slate-200 p-1.5 shadow-2xs shrink-0"
                    >
                      <img
                        src={img.url}
                        alt={img.name}
                        className="w-8 h-8 rounded-lg object-contain bg-slate-50 border border-slate-100"
                      />
                      <div className="text-[11px] leading-tight">
                        <p className="font-semibold text-slate-800 max-w-[110px] truncate" title={img.name}>
                          {img.name}
                        </p>
                        <div className="flex items-center gap-1 mt-0.5">
                          {img.matchedQ ? (
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1 rounded">
                              Q#{img.matchedQ} ✓
                            </span>
                          ) : (
                            parseResult?.questions && parseResult.questions.length > 0 && (
                              <select
                                onChange={(e) => {
                                  const val = parseInt(e.target.value, 10);
                                  if (!isNaN(val)) assignImageToQuestion(img.url, val - 1);
                                }}
                                defaultValue=""
                                className="text-[10px] bg-slate-50 border rounded px-1 py-0.5 text-slate-700 font-medium"
                              >
                                <option value="" disabled>Assign to Q#</option>
                                {parseResult.questions.map((_, idx) => (
                                  <option key={idx} value={idx + 1}>Q#{idx + 1}</option>
                                ))}
                              </select>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Built-in AI Prompt Helper (Paper / Notes / Fresh Test) */}
            <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span className="text-xs font-bold text-slate-900">
                    Need JSON? Copy Anti-Cutoff AI Prompt (ChatGPT / Gemini)
                  </span>
                </div>
                {sessionAddedCount > 0 && (
                  <span className="rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    ✓ {sessionAddedCount} Qs saved in this session
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(Object.entries(AI_PROMPTS) as Array<["paper" | "doc" | "fresh" | "hindi_ssc", { label: string; desc: string; prompt: string }]>).map(([key, item]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActivePromptKey(key)}
                    className={cn(
                      "px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer",
                      activePromptKey === key
                        ? "bg-indigo-600 text-white border-indigo-600 shadow-2xs"
                        : "bg-white text-slate-700 border-slate-200 hover:border-indigo-300"
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white rounded-xl border border-indigo-100 p-2.5">
                <p className="text-[11px] text-slate-600 leading-snug">
                  {AI_PROMPTS[activePromptKey].desc} — supports <strong>unlimited questions</strong> with Hint, Solution &amp; LaTeX.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard?.writeText(AI_PROMPTS[activePromptKey].prompt);
                    toast.success("Prompt copied! Paste it into ChatGPT or Gemini.");
                  }}
                  className="h-7 text-[11px] font-bold gap-1.5 rounded-lg border-indigo-200 text-indigo-700 hover:bg-indigo-50 shrink-0"
                >
                  <Copy className="w-3 h-3" /> Copy Prompt
                </Button>
              </div>
            </div>

            {/* Textarea */}
            <div className="relative">
              <Textarea
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                placeholder={`Paste your question bank JSON here (even multiple [...] arrays or partial batches)...\n\nExample:\n[\n  {\n    "question_text": "Find equivalent resistance:",\n    "option_a": "4 Ω", "option_b": "8 Ω", "option_c": "12 Ω", "option_d": "16 Ω",\n    "correct_option": "a",\n    "topic": "Physics",\n    "hint": "Use parallel resistance formula",\n    "explanation": "Formula: R_eq = (R1*R2)/(R1+R2)"\n  }\n]`}
                className="font-mono text-xs min-h-[190px] max-h-[320px] rounded-2xl resize-y border-slate-200 focus:border-amber-400 bg-slate-50/50"
                spellCheck={false}
              />
            </div>

            {/* Live Validation & Diagnostics Card */}
            {parseResult && (
              <div className="rounded-2xl border p-4 transition-all duration-200 bg-white shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
                  <div className="flex items-center gap-2">
                    {parseResult.success ? (
                      <div className="flex items-center gap-1.5 text-xs font-black text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-xl border border-emerald-200">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        <span>Exact Valid Questions Detected: {parseResult.summary.total}</span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-xs font-black text-red-700 bg-red-50 px-2.5 py-1 rounded-xl border border-red-200">
                        <AlertCircle className="w-4 h-4 text-red-600" />
                        <span>Syntax / Format Issues Found</span>
                      </div>
                    )}
                  </div>

                  {/* Badges Count */}
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <span className="flex items-center gap-1 text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded-lg">
                      <Layers className="w-3 h-3 text-slate-500" />
                      {parseResult.summary.total} Questions
                    </span>
                    <span className="flex items-center gap-1 text-amber-800 bg-amber-50 border border-amber-200/80 px-2.5 py-0.5 rounded-lg">
                      <Award className="w-3 h-3 text-amber-600" />
                      {parseResult.summary.pyqCount} PYQs
                    </span>
                    <span className="flex items-center gap-1 text-indigo-700 bg-indigo-50 border border-indigo-200/80 px-2.5 py-0.5 rounded-lg">
                      <ImageIcon className="w-3 h-3 text-indigo-600" />
                      {parseResult.summary.diagramCount} Diagrams
                    </span>
                    {dedupedInfo.duplicateCount > 0 && (
                      <button
                        type="button"
                        onClick={handleRemoveDuplicates}
                        className="flex items-center gap-1 text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2.5 py-0.5 rounded-lg cursor-pointer transition"
                      >
                        <AlertTriangle className="w-3 h-3 text-rose-600" />
                        Remove {dedupedInfo.duplicateCount} Duplicates ({dedupedInfo.unique.length} Unique)
                      </button>
                    )}
                  </div>
                </div>

                {/* Section / Subject Breakdown */}
                {parseResult.questions.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-semibold text-slate-500 mr-1">Sections:</span>
                    {Object.entries(
                      parseResult.questions.reduce((acc, q) => {
                        const sec = q.topic?.trim() || "General";
                        acc[sec] = (acc[sec] ?? 0) + 1;
                        return acc;
                      }, {} as Record<string, number>)
                    ).map(([sec, count]) => (
                      <span
                        key={sec}
                        className="rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/70 px-2 py-0.5 font-semibold"
                      >
                        {sec}: {count}
                      </span>
                    ))}
                  </div>
                )}

                {/* Salvage / Truncation Warnings */}
                {parseResult.warnings && parseResult.warnings.length > 0 && (
                  <div className="mt-3 space-y-1 text-xs text-amber-900 bg-amber-50 p-3 rounded-xl border border-amber-200 max-h-36 overflow-y-auto">
                    {parseResult.warnings.map((w, i) => (
                      <div key={i} className="text-[11px] leading-snug font-medium">
                        ⚠️ {w}
                      </div>
                    ))}
                  </div>
                )}

                {/* Errors List */}
                {parseResult.errors.length > 0 && (
                  <div className="mt-3 space-y-1.5 text-xs text-red-600 bg-red-50/60 p-3 rounded-xl border border-red-100 max-h-36 overflow-y-auto">
                    <div className="font-bold flex items-center gap-1 text-red-800">
                      <AlertCircle className="w-3.5 h-3.5" /> Please correct the following issues:
                    </div>
                    {parseResult.errors.map((err, i) => (
                      <div key={i} className="font-mono text-[11px] pl-4">
                        • {err}
                      </div>
                    ))}
                  </div>
                )}

                {/* Live Preview List with Diagram Auto-Generator buttons */}
                {showPreview && parseResult.questions.length > 0 && (
                  <div className="mt-4 space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
                      <span>Questions Preview & Diagram Assistance:</span>
                      <span className="text-[10px] text-slate-400">Total: {parseResult.questions.length}</span>
                    </div>

                    {parseResult.questions.map((q, idx) => {
                      const diagDetect = detectDiagramNeeds(q.question_text);

                      return (
                        <div
                          key={idx}
                          className="p-3 rounded-xl border border-slate-100 bg-slate-50/60 text-xs space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-bold text-slate-800 line-clamp-2">
                              Q{idx + 1}. {q.question_text.replace(/!\[.*?\]\(.*?\)/g, "[🖼️ Diagram]")}
                            </span>
                            {q.pyq && (
                              <span className="shrink-0 text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md">
                                PYQ: {formatPyqLabel(q.pyq)}
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-600">
                            <span>A: {q.option_a}</span>
                            <span>B: {q.option_b}</span>
                            <span>C: {q.option_c}</span>
                            <span>D: {q.option_d}</span>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/60 text-[10px] font-bold">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-emerald-700">Correct: Option {q.correct_option.toUpperCase()}</span>
                              {q.topic && (
                                <span className="text-slate-600 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                                  {q.topic}
                                </span>
                              )}
                              {q.hint && (
                                <span className="text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                                  Hint ✓
                                </span>
                              )}
                              {q.explanation && (
                                <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                  Solution ✓
                                </span>
                              )}
                              {q.has_diagram ? (
                                <span className="text-indigo-600 flex items-center gap-1">
                                  <ImageIcon className="w-3 h-3" /> Diagram Attached ✓
                                </span>
                              ) : diagDetect.needsDiagram ? (
                                <span className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 flex items-center gap-1">
                                  <Sparkles className="w-2.5 h-2.5 text-amber-600" />
                                  Needs Diagram ({diagDetect.suggestedType})
                                </span>
                              ) : null}
                            </div>

                            {/* Auto-Generate Diagram Button for this Question */}
                            {!q.has_diagram && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setStudioContext({
                                    text: q.question_text,
                                    qIndex: idx,
                                  });
                                  setStudioOpen(true);
                                }}
                                className="h-6 text-[10px] font-bold rounded-lg border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100 gap-1"
                              >
                                <Palette className="w-3 h-3 text-purple-600" />
                                {diagDetect.needsDiagram
                                  ? `🎨 Auto-Generate ${diagDetect.suggestedType} Diagram`
                                  : "🎨 Add Diagram"}
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <DialogFooter className="p-4 border-t border-slate-100 bg-slate-50 flex flex-wrap flex-row items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSessionAddedCount(0);
                onOpenChange(false);
              }}
              className="rounded-xl text-xs h-9"
            >
              Cancel
            </Button>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleImport(true)}
                disabled={
                  !parseResult ||
                  parseResult.questions.length === 0 ||
                  isImporting
                }
                className="rounded-xl text-xs font-bold border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 h-9 px-4 gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Save {parseResult?.questions.length || 0} & Add Next Batch
              </Button>

              <Button
                type="button"
                onClick={() => handleImport(false)}
                disabled={
                  !parseResult ||
                  parseResult.questions.length === 0 ||
                  isImporting
                }
                className="bg-gradient-to-r from-amber-600 to-orange-500 hover:from-amber-700 hover:to-orange-600 text-white rounded-xl text-xs font-bold gap-1.5 shadow-md shadow-orange-500/20 h-9 px-5"
              >
                {isImporting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Importing Questions...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Import {parseResult?.questions.length || 0} & Finish
                  </>
                )}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Embedded Diagram Studio Modal */}
      <DiagramStudio
        open={studioOpen}
        onOpenChange={setStudioOpen}
        onInsertDiagram={handleInsertStudioDiagram}
        questionTextContext={studioContext?.text || ""}
        questionIndex={studioContext?.qIndex}
      />
    </>
  );
}
