/**
 * AI Question Parser
 * Uses Google Gemini API (free tier) (via Supabase Edge Function "parse-questions") for real AI-based
 * extraction from PDF text, photos (vision), or pasted text.
 * Supports: PDF, Images (PNG/JPG), Direct Text Paste
 */

import { useState, useCallback, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  Upload,
  FileText,
  Image,
  Loader2,
  CheckCircle,
  AlertTriangle,
  X,
  Edit3,
  Save,
  Camera,
  Type,
  Brain,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Trash2,
  RefreshCw,
  Table2,
  FileJson,
  Download,
  FileSpreadsheet,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { adminBulkInsertQuestions, adminSaveResource } from "@/lib/admin-resource.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  parseFromDelimited,
  parseFromLabeledFormat,
  parseFromJSON,
  validateQuestions,
  toSupabaseFormat,
  type ParsedQuestion,
} from "@/lib/ocr";

type InputMode = "upload" | "paste" | "camera" | "csv" | "json";
type ParserMode = "auto" | "delimited" | "labeled";

interface AiQuestionParserProps {
  testId: string;
  testTitle?: string;
  defaultTestMarks?: number;
  onSuccess: () => void;
  initialMode?: InputMode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: React.ReactNode;
}

export function AiQuestionParser({
  testId,
  testTitle,
  defaultTestMarks = 1,
  onSuccess,
  initialMode = "paste",
  open: externalOpen,
  onOpenChange: setExternalOpen,
  trigger,
}: AiQuestionParserProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = externalOpen !== undefined ? externalOpen : internalOpen;
  const setOpen = setExternalOpen !== undefined ? setExternalOpen : setInternalOpen;
  const [inputMode, setInputMode] = useState<InputMode>(initialMode);

  const prevOpenRef = useRef(open);
  if (!prevOpenRef.current && open && initialMode) {
    setInputMode(initialMode);
  }
  prevOpenRef.current = open;
  const [parserMode, setParserMode] = useState<ParserMode>("auto");
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStep, setProcessingStep] = useState("");
  const [parsedQuestions, setParsedQuestions] = useState<ParsedQuestion[]>([]);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [bulkText, setBulkText] = useState("");
  const [defaultTopic, setDefaultTopic] = useState("");
  const [defaultMarks, setDefaultMarks] = useState(defaultTestMarks);
  const [showValidation, setShowValidation] = useState(false);
  const [fromPage, setFromPage] = useState<string>("");
  const [toPage, setToPage] = useState<string>("");
  const [pdfTotalPages, setPdfTotalPages] = useState<number | null>(null);
  const [csvText, setCsvText] = useState("");
  const [jsonText, setJsonText] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const csvFileInputRef = useRef<HTMLInputElement>(null);
  const jsonFileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);

  // --- CSV Parser ---
  function parseCSVQuestions(raw: string): ParsedQuestion[] {
    const lines = raw.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length === 0) return [];
    // Detect header row
    const firstLine = lines[0].toLowerCase();
    const hasHeader =
      firstLine.includes("question") ||
      firstLine.includes("option") ||
      firstLine.includes("correct");
    const dataLines = hasHeader ? lines.slice(1) : lines;

    return dataLines
      .map((line, i) => {
        // Smart CSV / TSV split (handles quoted fields with commas, or tabs copied directly from Excel)
        const cols = splitCSVLine(line);
        if (cols.length < 5) return null;
        const [q, a, b, c, d, correct, topic, marks, explanation, hint] = cols.map((s) => s.trim().replace(/^"|"$/g, ""));
        const optMap: Record<string, "a" | "b" | "c" | "d"> = {
          a: "a", b: "b", c: "c", d: "d",
          "1": "a", "2": "b", "3": "c", "4": "d",
        };
        const correctOpt = optMap[correct?.toLowerCase()] ?? "a";
        return {
          question_text: q,
          option_a: a,
          option_b: b,
          option_c: c,
          option_d: d,
          correct_option: correctOpt,
          topic: topic || defaultTopic || null,
          marks: Number(marks) || defaultMarks || 1,
          explanation: explanation || undefined,
          hint: hint || undefined,
          sort_order: i,
        } satisfies ParsedQuestion;
      })
      .filter(Boolean) as ParsedQuestion[];
  }

  function splitCSVLine(line: string): string[] {
    // If copied directly from Microsoft Excel or Google Sheets, fields are separated by TAB
    if (line.includes("\t")) {
      return line.split("\t").map((s) => s.trim());
    }
    const delimiter = line.includes(";") && !line.includes(",") ? ";" : ",";
    const result: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { inQuotes = !inQuotes; continue; }
      if (ch === delimiter && !inQuotes) { result.push(cur); cur = ""; continue; }
      cur += ch;
    }
    result.push(cur);
    return result;
  }

  // --- JSON Parser (Unlimited Questions, cleans markdown fences, repairs trailing commas) ---
  function parseJSONQuestions(raw: string): ParsedQuestion[] {
    return parseFromJSON(raw, {
      defaultTopic: defaultTopic || undefined,
      defaultMarks,
    });
  }

  // --- Download JSON Template ---
  function downloadJSONTemplate() {
    const example = [
      {
        question_text: "What is the capital of India?",
        option_a: "Mumbai",
        option_b: "New Delhi",
        option_c: "Kolkata",
        option_d: "Chennai",
        correct_option: "b",
        topic: "General Knowledge",
        marks: 1,
        hint: "Think of the city shifted from Calcutta in 1911.",
        explanation: "New Delhi was declared the capital of India in 1911 by King George V.",
      },
      {
        question_text: "What is 2 + 2?",
        option_a: "3",
        option_b: "4",
        option_c: "5",
        option_d: "6",
        correct_option: "b",
        topic: "Mathematics",
        marks: 1,
        hint: "Add two pairs together.",
        explanation: "Simple arithmetic addition: 2 + 2 = 4.",
      },
      {
        question_text: "Who wrote Ramcharitmanas?",
        option_a: "Tulsidas",
        option_b: "Surdas",
        option_c: "Kabirdas",
        option_d: "Mirabai",
        correct_option: "a",
        topic: "Hindi Literature",
        marks: 1,
        hint: "Composed in Awadhi by Goswami ___.",
        explanation: "Goswami Tulsidas composed the Ramcharitmanas in the Awadhi language during the 16th century.",
      },
    ];
    const blob = new Blob([JSON.stringify(example, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "cbt_questions_template.json";
    a.click();
  }

  // --- Download CSV Template ---
  function downloadCSVTemplate() {
    const header = "question,option_a,option_b,option_c,option_d,correct,topic,marks,explanation,hint";
    const example = [
      `"What is the capital of India?","Mumbai","New Delhi","Kolkata","Chennai","b","General Knowledge",1,"New Delhi is the official capital of India.","Shifted from Calcutta in 1911"`,
      `"What is 2 + 2?","3","4","5","6","b","Mathematics",1,"Basic addition: 2 + 2 = 4.","Simple addition of two pairs"`,
      `"Who wrote Ramcharitmanas?","Tulsidas","Surdas","Kabirdas","Mirabai","a","Hindi Literature",1,"Goswami Tulsidas composed the Ramcharitmanas in the Awadhi language.","Awadhi poet Goswami"`,
    ].join("\n");
    const blob = new Blob([header + "\n" + example], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "cbt_questions_template.csv";
    a.click();
  }

  // Call the Gemini-powered edge function to parse questions from text or an image
  const callParseQuestionsAPI = useCallback(
    async (
      payload:
        | { mode: "text"; content: string }
        | { mode: "image"; content: string; mimeType: string }
    ): Promise<ParsedQuestion[]> => {
      const { data, error } = await supabase.functions.invoke("parse-questions", {
        body: {
          ...payload,
          defaultTopic: defaultTopic || null,
          defaultMarks,
        },
      });

      if (error) {
        throw new Error(error.message || "AI parsing request failed");
      }
      if (data?.error) {
        throw new Error(data.error);
      }
      return (data?.questions || []) as ParsedQuestion[];
    },
    [defaultTopic, defaultMarks]
  );

  const fileToBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        // strip the "data:<mime>;base64," prefix
        resolve(result.split(",")[1] || "");
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  // Process image/PDF using the AI (Gemini) edge function
  const processFile = useCallback(
    async (file: File) => {
      setIsProcessing(true);
      setProcessingStep("Reading file...");

      try {
        let questions: ParsedQuestion[] = [];

        if (file.type === "application/pdf") {
          // Extract raw text from the PDF client-side (optionally only the
          // page range the admin specified), then let Gemini parse it
          setProcessingStep("Extracting text from PDF...");
          const from = fromPage ? parseInt(fromPage, 10) : undefined;
          const to = toPage ? parseInt(toPage, 10) : undefined;
          const { text, totalPages } = await extractTextFromPDF(file, from, to);
          setPdfTotalPages(totalPages);

          setProcessingStep("Asking AI to extract questions...");
          questions = await callParseQuestionsAPI({ mode: "text", content: text });
        } else if (file.type.startsWith("image/")) {
          // Send the image straight to Gemini's vision - far more reliable than local OCR
          setProcessingStep("Asking AI to read the image...");
          const base64 = await fileToBase64(file);
          questions = await callParseQuestionsAPI({
            mode: "image",
            content: base64,
            mimeType: file.type,
          });
        } else {
          throw new Error("Unsupported file type. Use PDF or image (PNG/JPG).");
        }

        setParsedQuestions(questions);
        setShowValidation(true);

        if (questions.length === 0) {
          toast.warning("No questions found. Try 'Text Paste' mode and paste manually.");
        } else {
          toast.success(`Found ${questions.length} questions! Review and save.`);
        }
      } catch (e: any) {
        toast.error(e.message || "Failed to process file");
      } finally {
        setIsProcessing(false);
        setProcessingStep("");
      }
    },
    [callParseQuestionsAPI, fromPage, toPage]
  );

  // Process pasted text - fast local path for clean structured formats,
  // AI fallback only when local rules cannot extract any questions
  const processPastedText = useCallback(async () => {
    if (!bulkText.trim()) {
      toast.error("Please paste some text first");
      return;
    }

    setIsProcessing(true);
    setProcessingStep("Parsing questions from text...");

    try {
      let questions: ParsedQuestion[] = [];
      const opts = { defaultTopic: defaultTopic || undefined, defaultMarks };

      if (parserMode === "delimited") {
        questions = parseFromDelimited(bulkText, "|", opts);
      } else if (parserMode === "labeled") {
        questions = parseFromLabeledFormat(bulkText, opts);
      } else {
        // Auto mode: try fast offline parsers first (JSON -> Pipe/Tab -> Labeled Q/A/B/C/D)
        if (bulkText.trim().startsWith("[") || bulkText.trim().startsWith("{")) {
          try {
            questions = parseFromJSON(bulkText, opts);
          } catch {
            // fall through to text formats
          }
        }
        if (questions.length === 0) {
          questions = parseFromLabeledFormat(bulkText, opts);
        }
        if (questions.length === 0) {
          questions = parseFromDelimited(bulkText, "|", opts);
        }
      }

      if (questions.length === 0) {
        setProcessingStep("Asking AI to extract questions...");
        questions = await callParseQuestionsAPI({ mode: "text", content: bulkText });
      }

      setParsedQuestions(questions);
      setShowValidation(true);

      if (questions.length === 0) {
        toast.warning("No questions parsed. Check the format and try again.");
      } else {
        toast.success(`Parsed ${questions.length} questions!`);
      }
    } catch (e: any) {
      toast.error(e.message || "Parsing failed");
    } finally {
      setIsProcessing(false);
      setProcessingStep("");
    }
  }, [bulkText, parserMode, defaultTopic, defaultMarks, callParseQuestionsAPI]);

  // Start camera
  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      setCameraStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (e) {
      toast.error("Camera access denied. Check permissions.");
    }
  }, []);

  // Capture from camera
  const capturePhoto = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0);

    // Stop camera
    cameraStream?.getTracks().forEach((t) => t.stop());
    setCameraStream(null);

    // Convert to blob and process
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], "camera-capture.jpg", { type: "image/jpeg" });
      await processFile(file);
    }, "image/jpeg");
  }, [cameraStream, processFile]);

  // Save to Supabase (batch insert with adminSaveResource RLS-safe fallback)
  const saveMutation = useMutation({
    mutationFn: async () => {
      const { valid } = validateQuestions(parsedQuestions);
      if (valid.length === 0) throw new Error("No valid questions to save");

      const toInsert = toSupabaseFormat(valid, testId);

      const batchSize = 200;
      for (let i = 0; i < toInsert.length; i += batchSize) {
        setProcessingStep(`Saving ${Math.min(i + batchSize, toInsert.length)} of ${toInsert.length} questions...`);
        const batch = toInsert.slice(i, i + batchSize);
        try {
          await adminBulkInsertQuestions({ data: { test_id: testId, rows: batch as Record<string, unknown>[] } });
        } catch {
          const { error } = await supabase.from("cbt_questions").insert(batch);
          if (error) {
            for (let j = 0; j < batch.length; j += 10) {
              const sub = batch.slice(j, j + 10);
              await Promise.all(
                sub.map((row) =>
                  adminSaveResource({ data: { table: "cbt_questions", data: row as Record<string, unknown> } }),
                ),
              );
            }
          }
        }
      }

      return valid.length;
    },
    onSuccess: (count) => {
      toast.success(`${count} questions saved successfully!`);
      setParsedQuestions([]);
      setBulkText("");
      setShowValidation(false);
      setOpen(false);
      onSuccess();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Update a question during editing
  const updateQuestion = (index: number, updates: Partial<ParsedQuestion>) => {
    setParsedQuestions((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], ...updates };
      return next;
    });
  };

  // Remove a question
  const removeQuestion = (index: number) => {
    setParsedQuestions((prev) => {
      const next = prev.filter((_, i) => i !== index);
      // Re-assign sort_order
      return next.map((q, i) => ({ ...q, sort_order: i }));
    });
  };

  // Validation stats
  const { valid, invalid, stats } = validateQuestions(parsedQuestions);

  // Drag & drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.currentTarget.classList.add("border-primary", "bg-primary/5");
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.currentTarget.classList.remove("border-primary", "bg-primary/5");
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.currentTarget.classList.remove("border-primary", "bg-primary/5");
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  };

  return (
    <>
      {/* Trigger Button */}
      {trigger !== undefined ? (
        trigger
      ) : (
        <Button onClick={() => setOpen(true)} className="gap-2 bg-primary/10 text-primary hover:bg-primary/20 border-primary/20" variant="outline">
          <Sparkles className="h-4 w-4" /> Bulk Upload / AI
        </Button>
      )}

      {/* Main Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              Easy Bulk Question Uploader
            </DialogTitle>
            <p className="text-sm text-muted-foreground">
              Paste MCQs directly (instant, no API needed), import CSV/JSON, or extract from PDF/Photo with AI.
            </p>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto pr-1 space-y-4">
            {/* Settings */}
            <div className="grid grid-cols-2 gap-3 p-3 bg-muted/30 rounded-xl">
              <div>
                <Label className="text-xs">Default Topic (optional)</Label>
                <Input
                  value={defaultTopic}
                  onChange={(e) => setDefaultTopic(e.target.value)}
                  placeholder="e.g. Maths, GK, Reasoning"
                  className="h-8 text-sm mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Default Marks</Label>
                <Input
                  type="number"
                  value={defaultMarks}
                  onChange={(e) => setDefaultMarks(Number(e.target.value))}
                  className="h-8 text-sm mt-1"
                  min={1}
                />
              </div>
            </div>

            {/* Input Mode Tabs */}
            <div className="flex flex-wrap gap-1 p-1 bg-muted rounded-lg">
              {([
                { key: "upload", label: "AI Upload (PDF/Image)", icon: Upload },
                { key: "csv", label: "Excel / CSV Import", icon: FileSpreadsheet },
                { key: "paste", label: "Word / Text Paste", icon: Type },
                { key: "json", label: "JSON Paste", icon: FileJson },
                { key: "camera", label: "Camera Photo", icon: Camera },
              ] as const).map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  onClick={() => setInputMode(key)}
                  className={`flex-1 min-w-[80px] flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md transition-all ${
                    inputMode === key
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" /> {label}
                </button>
              ))}
            </div>

            {/* ─── CSV Import Mode ─── */}
            {inputMode === "csv" && (
              <div className="space-y-3">
                {/* Header row */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">Excel / CSV Table Import (Solutions Supported)</p>
                    <p className="text-xs text-muted-foreground">
                      Upload a .csv file or paste Excel columns (Tab or Comma separated):{" "}
                      <code className="bg-muted px-1 rounded text-[10px]">
                        question, option_a, option_b, option_c, option_d, correct, topic, marks, explanation
                      </code>
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={downloadCSVTemplate}
                    className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 border-emerald-300 bg-emerald-50/70 hover:bg-emerald-100 rounded-xl shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" /> Download Excel/CSV Template
                  </Button>
                </div>

                {/* File upload zone */}
                <div
                  onClick={() => csvFileInputRef.current?.click()}
                  className="border-2 border-dashed rounded-2xl p-5 text-center cursor-pointer hover:border-primary/50 hover:bg-primary/5 transition-all"
                >
                  <input
                    ref={csvFileInputRef}
                    type="file"
                    accept=".csv,.txt"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = (ev) => setCsvText((ev.target?.result as string) ?? "");
                      reader.readAsText(file, "UTF-8");
                    }}
                  />
                  <Table2 className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                  <p className="text-sm font-medium">Click to pick a CSV file</p>
                  <p className="text-xs text-muted-foreground">Or paste CSV below</p>
                </div>

                {/* Paste area */}
                <Textarea
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder={`question,option_a,option_b,option_c,option_d,correct,topic,marks
"What is capital of India?","Mumbai","Delhi","Kolkata","Chennai","b","GK",1
"2+2=?","3","4","5","6","b","Maths",1`}
                  className="min-h-[130px] text-xs font-mono"
                />

                {/* Preview count */}
                {csvText.trim() && (
                  <p className="text-xs text-muted-foreground">
                    ≈ {Math.max(0, csvText.trim().split(/\r?\n/).filter(l => l.trim()).length - 1)} rows detected
                  </p>
                )}

                <div className="flex gap-2">
                  <Button
                    onClick={() => {
                      try {
                        const qs = parseCSVQuestions(csvText);
                        if (qs.length === 0) { toast.error("No questions parsed — check CSV format"); return; }
                        setParsedQuestions(qs);
                        setShowValidation(true);
                        toast.success(`Parsed ${qs.length} questions from CSV!`);
                      } catch (e: any) { toast.error(e.message); }
                    }}
                    disabled={!csvText.trim()}
                    className="gap-2"
                  >
                    <Table2 className="h-4 w-4" /> Import CSV
                  </Button>
                  <Button variant="outline" onClick={() => setCsvText("")} disabled={!csvText}>Clear</Button>
                </div>
              </div>
            )}

            {/* ─── JSON Paste Mode (Unlimited Questions) ─── */}
            {inputMode === "json" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold">JSON File Upload or Paste (Unlimited)</p>
                    <p className="text-xs text-muted-foreground">
                      Upload a .json file or paste question objects. Markdown code fences (```json) and trailing commas are auto-cleaned.
                    </p>
                  </div>
                  <button
                    onClick={downloadJSONTemplate}
                    className="flex items-center gap-1 text-xs text-primary hover:underline font-medium"
                  >
                    <Download className="h-3.5 w-3.5" /> Template
                  </button>
                </div>

                {/* File upload zone for JSON */}
                <div
                  onClick={() => jsonFileInputRef.current?.click()}
                  className="border-2 border-dashed rounded-2xl p-5 text-center cursor-pointer hover:border-primary/50 hover:bg-primary/5 transition-all"
                >
                  <input
                    ref={jsonFileInputRef}
                    type="file"
                    accept=".json,.txt"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = (ev) => {
                        const content = (ev.target?.result as string) ?? "";
                        setJsonText(content);
                        try {
                          const qs = parseJSONQuestions(content);
                          if (qs.length > 0) {
                            setParsedQuestions(qs);
                            setShowValidation(true);
                            toast.success(`Imported ${qs.length} questions from ${file.name}!`);
                          }
                        } catch (err: any) {
                          toast.error(err.message || "Failed to parse JSON file");
                        }
                      };
                      reader.readAsText(file, "UTF-8");
                    }}
                  />
                  <FileJson className="h-8 w-8 text-primary mx-auto mb-2" />
                  <p className="text-sm font-medium">Click to upload .json file (Recommended for 100+ questions)</p>
                  <p className="text-xs text-muted-foreground">Direct file upload has no browser clipboard limits</p>
                </div>

                {/* AI prompt helper */}
                <div className="rounded-xl border border-dashed border-primary/40 bg-primary/5 p-3 space-y-1.5">
                  <p className="text-[11px] font-semibold text-primary">💡 Gemini / ChatGPT Prompt (Unlimited Questions + LaTeX + Hint + Solution)</p>
                  <p className="text-[10px] text-muted-foreground">Copy and paste this into Gemini or ChatGPT to generate any number of exam-ready questions in valid JSON:</p>
                  <div className="bg-background rounded-lg p-2 text-[10px] font-mono text-slate-700 select-all overflow-x-auto whitespace-pre-wrap">
                    {`Generate [NUMBER, e.g. 50 / 100 / 150] high-yield exam-level MCQ questions for [EXAM / SUBJECT] as a single valid JSON array.
Rules:
1. Output ONLY a valid JSON array (no markdown text outside JSON).
2. LaTeX & Chemistry: Wrap math/chemistry in $...$ and DOUBLE-ESCAPE all backslashes inside JSON strings (e.g. "$\\\\frac{a}{b}$", "$\\\\sqrt{x}$", "$\\\\ce{H2O}$", "$\\\\times$", "$\\\\rightarrow$").
3. Bilingual (optional): Use "English || हिंदी" inside question_text, options, hint, and explanation if bilingual is needed.
4. Always include BOTH "hint" (1-line clue without revealing the answer) and "explanation" (clear step-by-step solution).
Schema per item:
{"question_text":"...","option_a":"...","option_b":"...","option_c":"...","option_d":"...","correct_option":"a|b|c|d","topic":"Subject - Subtopic","marks":1,"hint":"Short 1-line clue","explanation":"Step-by-step solution"}`}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const prompt = `Generate [NUMBER, e.g. 50 / 100 / 150] high-yield exam-level MCQ questions for [EXAM / SUBJECT] as a single valid JSON array.\nRules:\n1. Output ONLY a valid JSON array (no markdown text outside JSON).\n2. LaTeX & Chemistry: Wrap math/chemistry in $...$ and DOUBLE-ESCAPE all backslashes inside JSON strings (e.g. "$\\\\frac{a}{b}$", "$\\\\sqrt{x}$", "$\\\\ce{H2O}$", "$\\\\times$", "$\\\\rightarrow$").\n3. Bilingual (optional): Use "English || हिंदी" inside question_text, options, hint, and explanation if bilingual is needed.\n4. Always include BOTH "hint" (1-line clue without revealing the answer) and "explanation" (clear step-by-step solution).\nSchema per item:\n{"question_text":"...","option_a":"...","option_b":"...","option_c":"...","option_d":"...","correct_option":"a|b|c|d","topic":"Subject - Subtopic","marks":1,"hint":"Short 1-line clue","explanation":"Step-by-step solution"}`;
                      navigator.clipboard?.writeText(prompt);
                      toast.success("Unlimited Gemini/ChatGPT JSON prompt copied!");
                    }}
                    className="text-[10px] font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Copy prompt
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">Or Paste JSON Questions (Unlimited · LaTeX · Hint · Solution)</Label>
                    {jsonText.trim() && (
                      <span className="text-[11px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                        {(() => {
                          try {
                            const qs = parseJSONQuestions(jsonText);
                            return `${qs.length} questions detected`;
                          } catch {
                            return "0 questions detected (Checking JSON...)";
                          }
                        })()}
                      </span>
                    )}
                  </div>
                  <Textarea
                    value={jsonText}
                    onChange={(e) => setJsonText(e.target.value)}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    placeholder={`[
  {
    "question_text": "Evaluate $\\\\frac{1}{2} + \\\\frac{1}{3}$ || $\\\\frac{1}{2} + \\\\frac{1}{3}$ का मान ज्ञात करें",
    "option_a": "$\\\\frac{2}{5}$",
    "option_b": "$\\\\frac{5}{6}$",
    "option_c": "$\\\\frac{1}{6}$",
    "option_d": "$1$",
    "correct_option": "b",
    "topic": "Mathematics - Fractions",
    "marks": 1,
    "hint": "Take LCM of 2 and 3.",
    "explanation": "LCM of 2 and 3 is 6, so $\\\\frac{3+2}{6} = \\\\frac{5}{6}$."
  }
]`}
                    className="min-h-[220px] text-xs font-mono"
                  />
                </div>

                <div className="flex gap-2">
                  <Button
                    onClick={() => {
                      try {
                        const qs = parseJSONQuestions(jsonText);
                        if (qs.length === 0) { toast.error("No questions found in JSON"); return; }
                        setParsedQuestions(qs);
                        setShowValidation(true);
                        toast.success(`Imported ${qs.length} questions from JSON!`);
                      } catch (e: any) { toast.error(e.message); }
                    }}
                    disabled={!jsonText.trim()}
                    className="gap-2"
                  >
                    <FileJson className="h-4 w-4" /> Import JSON
                  </Button>
                  <Button variant="outline" onClick={() => setJsonText("")} disabled={!jsonText}>Clear</Button>
                </div>
              </div>
            )}

            {/* ─── AI Upload Mode ─── */}
            {inputMode === "upload" && (
              <div className="space-y-3">
                {/* PDF page range — leave blank to parse the whole file. Useful
                    for a large PDF (e.g. 500 questions) when you only want a
                    specific chunk, from the start, the middle, or wherever. */}
                <div className="grid grid-cols-2 gap-3 p-3 bg-muted/30 rounded-xl">
                  <div>
                    <Label className="text-xs">From Page (PDF only, optional)</Label>
                    <Input
                      type="number"
                      min={1}
                      value={fromPage}
                      onChange={(e) => setFromPage(e.target.value)}
                      placeholder="e.g. 1"
                      className="h-8 text-sm mt-1"
                      disabled={isProcessing}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">To Page (PDF only, optional)</Label>
                    <Input
                      type="number"
                      min={1}
                      value={toPage}
                      onChange={(e) => setToPage(e.target.value)}
                      placeholder={pdfTotalPages ? `e.g. ${pdfTotalPages}` : "e.g. 10"}
                      className="h-8 text-sm mt-1"
                      disabled={isProcessing}
                    />
                  </div>
                  <p className="col-span-2 text-[10px] text-muted-foreground">
                    Leave both blank to parse the entire PDF.{" "}
                    {pdfTotalPages ? `Last file had ${pdfTotalPages} pages.` : "Only applies to PDF uploads, not images."}
                  </p>
                </div>

                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => !isProcessing && fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-8 text-center transition-all cursor-pointer ${
                    isProcessing
                      ? "border-muted bg-muted/50 cursor-not-allowed"
                      : "border-border hover:border-primary/50 hover:bg-primary/5"
                  }`}
                >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && processFile(e.target.files[0])}
                  disabled={isProcessing}
                />
                {isProcessing ? (
                  <div className="space-y-2">
                    <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
                    <p className="text-sm text-muted-foreground">{processingStep}</p>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-center gap-3 mb-3">
                      <FileText className="h-8 w-8 text-muted-foreground" />
                      <Image className="h-8 w-8 text-muted-foreground" />
                    </div>
                    <p className="text-sm font-medium">
                      Drop PDF or Photo here, or click to browse
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Supports: PDF, PNG, JPG (Max 10MB)
                    </p>
                    <p className="text-[10px] text-primary mt-2">
                      Powered by Gemini AI
                    </p>
                  </>
                )}
              </div>
              </div>
            )}

            {/* Paste Mode */}
            {inputMode === "paste" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Paste questions text</Label>
                  <Select
                    value={parserMode}
                    onValueChange={(v) => setParserMode(v as ParserMode)}
                  >
                    <SelectTrigger className="h-7 w-32 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">Auto Detect</SelectItem>
                      <SelectItem value="delimited">Pipe | Format</SelectItem>
                      <SelectItem value="labeled">Q:/A: Format</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <Textarea
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={`Paste questions in any format:

Format 1 (Natural):
Q1. What is 2+2?
A) 3
B) 4
C) 5
D) 6
Ans: B

Format 2 (Pipe-separated):
What is 2+2? | 3 | 4 | 5 | 6 | B | Maths | 1

Format 3 (Labeled):
Q: What is 2+2?
A: 3
B: 4
C: 5
D: 6
Answer: B`}
                  className="min-h-[200px] text-xs font-mono"
                />

                <div className="flex gap-2">
                  <Button
                    onClick={processPastedText}
                    disabled={isProcessing || !bulkText.trim()}
                    className="gap-2"
                  >
                    {isProcessing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Brain className="h-4 w-4" />
                    )}
                    Parse Questions
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setBulkText("")}
                    disabled={!bulkText}
                  >
                    Clear
                  </Button>
                </div>

                {isProcessing && (
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <Loader2 className="h-3 w-3 animate-spin" /> {processingStep}
                  </p>
                )}
              </div>
            )}

            {/* Camera Mode */}
            {inputMode === "camera" && (
              <div className="space-y-3">
                {!cameraStream ? (
                  <div className="text-center p-8 border-2 border-dashed rounded-2xl">
                    <Camera className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
                    <p className="text-sm text-muted-foreground mb-3">
                      Take a photo of your question paper
                    </p>
                    <Button onClick={startCamera} className="gap-2">
                      <Camera className="h-4 w-4" /> Open Camera
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      className="w-full rounded-xl border"
                    />
                    <canvas ref={canvasRef} className="hidden" />
                    <div className="flex gap-2">
                      <Button onClick={capturePhoto} className="flex-1 gap-2">
                        <Camera className="h-4 w-4" /> Capture & Parse
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          cameraStream?.getTracks().forEach((t) => t.stop());
                          setCameraStream(null);
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Validation Stats */}
            {showValidation && parsedQuestions.length > 0 && (
              <div className="p-3 bg-muted/30 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold flex items-center gap-1">
                    <CheckCircle className="h-4 w-4 text-green-500" />
                    Parsed {parsedQuestions.length} Questions
                  </h4>
                  <Badge variant={valid.length === parsedQuestions.length ? "default" : "destructive"}>
                    {valid.length} valid
                    {invalid.length > 0 && `, ${invalid.length} need fix`}
                  </Badge>
                </div>

                {invalid.length > 0 && (
                  <div className="flex items-start gap-1.5 text-xs text-amber-600 bg-amber-50 p-2 rounded-lg">
                    <AlertTriangle className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" />
                    <span>{invalid.length} questions have issues. Edit them below before saving.</span>
                  </div>
                )}
              </div>
            )}

            {/* Questions Preview & Editor */}
            {parsedQuestions.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Preview & Edit
                  </h4>
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setParsedQuestions((prev) =>
                          prev.map((q, i) => ({
                            ...q,
                            correct_option: (() => {
                              const opts = ["a", "b", "c", "d"] as const;
                              return opts[i % 4];
                            })(),
                          }))
                        )
                      }
                      className="h-7 text-xs gap-1"
                    >
                      <RefreshCw className="h-3 w-3" /> Reset Answers
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setParsedQuestions([])}
                      className="h-7 text-xs text-destructive gap-1"
                    >
                      <Trash2 className="h-3 w-3" /> Clear All
                    </Button>
                  </div>
                </div>

                <div className="max-h-[400px] overflow-y-auto space-y-2">
                  {parsedQuestions.map((q, i) => {
                    const isInvalid = invalid.some((inv) => inv.index === i);
                    const isEditing = editingIndex === i;

                    return (
                      <div
                        key={i}
                        className={`border rounded-xl p-3 transition-all ${
                          isInvalid
                            ? "border-amber-400 bg-amber-50/30"
                            : "border-border bg-card"
                        }`}
                      >
                        {/* Header */}
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-primary">
                              Q{i + 1}
                            </span>
                            {isInvalid && (
                              <Badge variant="outline" className="text-[10px] h-5 border-amber-400 text-amber-600">
                                <AlertTriangle className="h-2.5 w-2.5 mr-0.5" />
                                Needs fix
                              </Badge>
                            )}
                            {!isInvalid && (
                              <Badge variant="outline" className="text-[10px] h-5 text-green-600 border-green-300">
                                <CheckCircle className="h-2.5 w-2.5 mr-0.5" />
                                Valid
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() =>
                                setEditingIndex(isEditing ? null : i)
                              }
                              className="p-1 rounded-md hover:bg-muted transition-colors"
                              title="Edit"
                            >
                              {isEditing ? (
                                <Save className="h-3.5 w-3.5 text-green-600" />
                              ) : (
                                <Edit3 className="h-3.5 w-3.5 text-muted-foreground" />
                              )}
                            </button>
                            <button
                              onClick={() => removeQuestion(i)}
                              className="p-1 rounded-md hover:bg-destructive/10 transition-colors"
                              title="Remove"
                            >
                              <X className="h-3.5 w-3.5 text-destructive" />
                            </button>
                          </div>
                        </div>

                        {/* Edit Mode */}
                        {isEditing ? (
                          <div className="space-y-2">
                            <Textarea
                              value={q.question_text}
                              onChange={(e) =>
                                updateQuestion(i, {
                                  question_text: e.target.value,
                                })
                              }
                              className="text-xs min-h-[60px]"
                              placeholder="Question text"
                            />
                            <div className="grid grid-cols-2 gap-2">
                              {(["a", "b", "c", "d"] as const).map((opt) => (
                                <Input
                                  key={opt}
                                  value={q[`option_${opt}`]}
                                  onChange={(e) =>
                                    updateQuestion(i, {
                                      [`option_${opt}`]: e.target.value,
                                    })
                                  }
                                  className="text-xs h-7"
                                  placeholder={`Option ${opt.toUpperCase()}`}
                                />
                              ))}
                            </div>
                            <div className="flex gap-2">
                              <Select
                                value={q.correct_option}
                                onValueChange={(v) =>
                                  updateQuestion(i, {
                                    correct_option: v as "a" | "b" | "c" | "d",
                                  })
                                }
                              >
                                <SelectTrigger className="h-7 w-24 text-xs">
                                  <SelectValue placeholder="Answer" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="a">A</SelectItem>
                                  <SelectItem value="b">B</SelectItem>
                                  <SelectItem value="c">C</SelectItem>
                                  <SelectItem value="d">D</SelectItem>
                                </SelectContent>
                              </Select>
                              <Input
                                value={q.topic || ""}
                                onChange={(e) =>
                                  updateQuestion(i, { topic: e.target.value })
                                }
                                className="h-7 text-xs flex-1"
                                placeholder="Topic"
                              />
                              <Input
                                type="number"
                                value={q.marks}
                                onChange={(e) =>
                                  updateQuestion(i, {
                                    marks: Number(e.target.value),
                                  })
                                }
                                className="h-7 text-xs w-16"
                                placeholder="Marks"
                              />
                            </div>
                            <div className="space-y-1.5">
                              <Input
                                value={q.hint || ""}
                                onChange={(e) =>
                                  updateQuestion(i, { hint: e.target.value })
                                }
                                className="text-xs h-7 border-amber-200/80 bg-amber-50/10"
                                placeholder="Hint (संकेत - Optional clue before submit)"
                              />
                              <Textarea
                                value={q.explanation || ""}
                                onChange={(e) =>
                                  updateQuestion(i, { explanation: e.target.value })
                                }
                                className="text-xs min-h-[46px] rounded-lg border-amber-200 bg-amber-50/20"
                                placeholder="Solution / Explanation (हल व व्याख्या - Optional)"
                              />
                            </div>
                          </div>
                        ) : (
                          /* View Mode */
                          <div className="space-y-1">
                            <p className="text-xs font-medium line-clamp-2">
                              {q.question_text}
                            </p>
                            <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[11px] text-muted-foreground">
                              {(["a", "b", "c", "d"] as const).map((opt) => (
                                <span
                                  key={opt}
                                  className={
                                    q.correct_option === opt
                                      ? "text-green-600 font-semibold"
                                      : ""
                                  }
                                >
                                  {opt.toUpperCase()}) {q[`option_${opt}`]}
                                  {q.correct_option === opt && " ✓"}
                                </span>
                              ))}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              {q.topic && (
                                <Badge variant="secondary" className="text-[9px] h-4">
                                  {q.topic}
                                </Badge>
                              )}
                              {q.marks > 1 && (
                                <Badge variant="outline" className="text-[9px] h-4">
                                  {q.marks} marks
                                </Badge>
                              )}
                              {q.explanation && (
                                <Badge variant="outline" className="text-[9px] h-4 border-amber-300 bg-amber-50 text-amber-800 font-semibold gap-1">
                                  <Sparkles className="w-2.5 h-2.5 text-amber-600" /> Solution included
                                </Badge>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <DialogFooter className="flex-col sm:flex-row gap-2 pt-2 border-t mt-2">
            <div className="flex-1 text-xs text-muted-foreground">
              {valid.length > 0 && `${valid.length} questions ready to save`}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => saveMutation.mutate()}
                disabled={valid.length === 0 || saveMutation.isPending}
                className="gap-2"
              >
                {saveMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                Save {valid.length > 0 && `(${valid.length})`} Questions
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * Extract text from PDF using PDF.js (free).
 * If fromPage/toPage are given, only those pages (1-indexed, inclusive) are
 * extracted — lets the admin pull just a portion of a large PDF (e.g. only
 * the first 50 questions, or questions from page 30-45) instead of sending
 * the whole document to the AI parser every time.
 */
async function extractTextFromPDF(
  file: File,
  fromPage?: number,
  toPage?: number
): Promise<{ text: string; totalPages: number }> {
  try {
    const pdfjs = await import("pdfjs-dist");
    // Use CDN worker (free)
    pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.mjs`;

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
    const totalPages = pdf.numPages;

    const start = fromPage && fromPage > 0 ? fromPage : 1;
    const end = toPage && toPage > 0 ? Math.min(toPage, totalPages) : totalPages;
    if (start > totalPages) {
      throw new Error(`This PDF only has ${totalPages} pages — "From page" is too high.`);
    }

    let fullText = "";
    for (let i = start; i <= end; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const pageText = content.items.map((item: any) => item.str).join(" ");
      fullText += pageText + "\n";
    }

    return { text: fullText, totalPages };
  } catch (e: any) {
    // Fallback: try to read as text
    try {
      const text = await file.text();
      if (text.length > 100) return { text, totalPages: 1 };
    } catch {
      // ignore
    }
    if (e?.message?.includes("From page")) throw e;
    throw new Error(
      "Failed to extract text from PDF. Try converting to image or use text paste mode."
    );
  }
}
