import { useState, useRef } from "react";
import {
  MousePointer,
  Minus,
  ArrowRight,
  Circle as CircleIcon,
  Triangle as TriangleIcon,
  Type,
  Undo2,
  Trash2,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type DrawTool = "select" | "line" | "arrow" | "circle" | "triangle" | "text";

export interface DiagramElement {
  id: string;
  type: "line" | "arrow" | "circle" | "triangle" | "text";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  label?: string;
}

const PRESET_TEMPLATES: Record<string, DiagramElement[]> = {
  triangle: [
    { id: "t1", type: "line", x1: 120, y1: 220, x2: 340, y2: 220, color: "#1e293b" },
    { id: "t2", type: "line", x1: 120, y1: 220, x2: 220, y2: 70, color: "#1e293b" },
    { id: "t3", type: "line", x1: 220, y1: 70, x2: 340, y2: 220, color: "#1e293b" },
    { id: "t4", type: "text", x1: 215, y1: 58, x2: 215, y2: 58, color: "#4f46e5", label: "A" },
    { id: "t5", type: "text", x1: 105, y1: 235, x2: 105, y2: 235, color: "#4f46e5", label: "B" },
    { id: "t6", type: "text", x1: 348, y1: 235, x2: 348, y2: 235, color: "#4f46e5", label: "C" },
  ],
  optics: [
    { id: "o1", type: "line", x1: 40, y1: 150, x2: 440, y2: 150, color: "#64748b" },
    { id: "o2", type: "line", x1: 240, y1: 50, x2: 240, y2: 250, color: "#0284c7" },
    { id: "o3", type: "arrow", x1: 80, y1: 95, x2: 240, y2: 95, color: "#dc2626" },
    { id: "o4", type: "arrow", x1: 240, y1: 95, x2: 380, y2: 190, color: "#dc2626" },
    { id: "o5", type: "text", x1: 325, y1: 142, x2: 325, y2: 142, color: "#0f172a", label: "F" },
  ],
  mechanics: [
    { id: "m1", type: "line", x1: 80, y1: 230, x2: 380, y2: 230, color: "#1e293b" },
    { id: "m2", type: "line", x1: 80, y1: 230, x2: 320, y2: 90, color: "#1e293b" },
    { id: "m3", type: "line", x1: 320, y1: 90, x2: 320, y2: 230, color: "#1e293b" },
    { id: "m4", type: "arrow", x1: 200, y1: 160, x2: 265, y2: 122, color: "#dc2626" },
    { id: "m5", type: "text", x1: 255, y1: 112, x2: 255, y2: 112, color: "#dc2626", label: "F" },
    { id: "m6", type: "text", x1: 120, y1: 220, x2: 120, y2: 220, color: "#4f46e5", label: "θ" },
  ],
  circle: [
    { id: "c1", type: "circle", x1: 240, y1: 150, x2: 320, y2: 150, color: "#1e293b" },
    { id: "c2", type: "line", x1: 100, y1: 230, x2: 380, y2: 230, color: "#dc2626" },
    { id: "c3", type: "line", x1: 240, y1: 150, x2: 240, y2: 230, color: "#4f46e5" },
    { id: "c4", type: "text", x1: 246, y1: 146, x2: 246, y2: 146, color: "#0f172a", label: "O" },
  ],
};

interface InteractiveDiagramCanvasProps {
  onInsertSvg: (svgDataUrl: string) => void;
}

export function InteractiveDiagramCanvas({ onInsertSvg }: InteractiveDiagramCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [tool, setTool] = useState<DrawTool>("select");
  const [color, setColor] = useState("#1e293b");
  const [textInput, setTextInput] = useState("θ");
  const [elements, setElements] = useState<DiagramElement[]>(PRESET_TEMPLATES.triangle);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<{
    mode: "draw" | "move" | "handle1" | "handle2";
    id: string;
    startX: number;
    startY: number;
    orig?: DiagramElement;
  } | null>(null);

  const getCoords = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.round(((e.clientX - rect.left) / rect.width) * 480),
      y: Math.round(((e.clientY - rect.top) / rect.height) * 300),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const { x, y } = getCoords(e);
    if (tool === "select") {
      setSelectedId(null);
      return;
    }
    if (tool === "text") {
      const id = `el_${Date.now()}`;
      setElements((prev) => [
        ...prev,
        { id, type: "text", x1: x, y1: y, x2: x, y2: y, color, label: textInput || "A" },
      ]);
      setSelectedId(id);
      return;
    }
    if (tool === "triangle") {
      const id = `el_${Date.now()}`;
      setElements((prev) => [
        ...prev,
        { id, type: "triangle", x1: x - 50, y1: y + 40, x2: x + 50, y2: y - 40, color },
      ]);
      setSelectedId(id);
      return;
    }
    const id = `el_${Date.now()}`;
    const newEl: DiagramElement = { id, type: tool, x1: x, y1: y, x2: x, y2: y, color };
    setElements((prev) => [...prev, newEl]);
    setSelectedId(id);
    setDragState({ mode: "draw", id, startX: x, startY: y });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragState) return;
    const { x, y } = getCoords(e);
    setElements((prev) =>
      prev.map((el) => {
        if (el.id !== dragState.id) return el;
        if (dragState.mode === "draw" || dragState.mode === "handle2") {
          return { ...el, x2: x, y2: y };
        }
        if (dragState.mode === "handle1") {
          return { ...el, x1: x, y1: y };
        }
        if (dragState.mode === "move" && dragState.orig) {
          const dx = x - dragState.startX;
          const dy = y - dragState.startY;
          return {
            ...el,
            x1: dragState.orig.x1 + dx,
            y1: dragState.orig.y1 + dy,
            x2: dragState.orig.x2 + dx,
            y2: dragState.orig.y2 + dy,
          };
        }
        return el;
      }),
    );
  };

  const handlePointerUp = () => {
    setDragState(null);
  };

  const handleExport = () => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.querySelectorAll("[data-editor-handle='true']").forEach((n) => n.remove());
    const xml = new XMLSerializer().serializeToString(clone);
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
    onInsertSvg(dataUrl);
  };

  const selectedEl = elements.find((el) => el.id === selectedId);

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: "select", label: "Move / Resize", icon: MousePointer },
              { id: "line", label: "Line", icon: Minus },
              { id: "arrow", label: "Vector / Ray", icon: ArrowRight },
              { id: "circle", label: "Circle", icon: CircleIcon },
              { id: "triangle", label: "Triangle", icon: TriangleIcon },
              { id: "text", label: "Label", icon: Type },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTool(t.id)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  tool === t.id
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          {["#1e293b", "#dc2626", "#2563eb", "#059669"].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              className={`h-5 w-5 rounded-full border-2 cursor-pointer ${
                color === c ? "border-slate-900 scale-110" : "border-white"
              }`}
              style={{ backgroundColor: c }}
            />
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setElements((prev) => prev.slice(0, -1))}
            disabled={elements.length === 0}
            className="h-7 px-2 text-xs"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setElements([]);
              setSelectedId(null);
            }}
            className="h-7 px-2 text-xs text-red-600"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Presets + Text input */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-bold text-slate-500">Templates:</span>
          {Object.keys(PRESET_TEMPLATES).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setElements(PRESET_TEMPLATES[k]);
                setSelectedId(null);
              }}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 font-semibold capitalize text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {k}
            </button>
          ))}
        </div>
        {tool === "text" && (
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-600">Label:</span>
            <Input
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              className="h-7 w-24 text-xs"
              placeholder="θ, 60°, F"
            />
          </div>
        )}
      </div>

      {/* Interactive SVG Canvas */}
      <div className="rounded-xl border border-slate-300 bg-white overflow-hidden">
        <svg
          ref={svgRef}
          viewBox="0 0 480 300"
          className="w-full h-64 touch-none select-none cursor-crosshair bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:16px_16px]"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
        >
          <defs>
            <marker
              id="arrowhead"
              markerWidth="8"
              markerHeight="6"
              refX="7"
              refY="3"
              orient="auto"
            >
              <polygon points="0 0, 8 3, 0 6" fill="context-stroke" />
            </marker>
          </defs>

          {elements.map((el) => {
            const isSel = el.id === selectedId;
            const startMove = (ev: React.PointerEvent) => {
              if (tool !== "select") return;
              ev.stopPropagation();
              setSelectedId(el.id);
              const { x, y } = getCoords(ev as any);
              setDragState({ mode: "move", id: el.id, startX: x, startY: y, orig: { ...el } });
            };

            if (el.type === "line" || el.type === "arrow") {
              return (
                <g key={el.id} onPointerDown={startMove} className="cursor-move">
                  <line
                    x1={el.x1}
                    y1={el.y1}
                    x2={el.x2}
                    y2={el.y2}
                    stroke={el.color}
                    strokeWidth={isSel ? 3 : 2.2}
                    markerEnd={el.type === "arrow" ? "url(#arrowhead)" : undefined}
                  />
                  {isSel && (
                    <>
                      <circle
                        data-editor-handle="true"
                        cx={el.x1}
                        cy={el.y1}
                        r={6}
                        fill="#4f46e5"
                        stroke="#fff"
                        strokeWidth={2}
                        className="cursor-grab"
                        onPointerDown={(ev) => {
                          ev.stopPropagation();
                          setDragState({ mode: "handle1", id: el.id, startX: el.x1, startY: el.y1 });
                        }}
                      />
                      <circle
                        data-editor-handle="true"
                        cx={el.x2}
                        cy={el.y2}
                        r={6}
                        fill="#dc2626"
                        stroke="#fff"
                        strokeWidth={2}
                        className="cursor-grab"
                        onPointerDown={(ev) => {
                          ev.stopPropagation();
                          setDragState({ mode: "handle2", id: el.id, startX: el.x2, startY: el.y2 });
                        }}
                      />
                    </>
                  )}
                </g>
              );
            }

            if (el.type === "circle") {
              const r = Math.max(10, Math.hypot(el.x2 - el.x1, el.y2 - el.y1));
              return (
                <g key={el.id} onPointerDown={startMove} className="cursor-move">
                  <circle
                    cx={el.x1}
                    cy={el.y1}
                    r={r}
                    fill="none"
                    stroke={el.color}
                    strokeWidth={isSel ? 3 : 2.2}
                  />
                  {isSel && (
                    <circle
                      data-editor-handle="true"
                      cx={el.x2}
                      cy={el.y2}
                      r={6}
                      fill="#dc2626"
                      stroke="#fff"
                      strokeWidth={2}
                      onPointerDown={(ev) => {
                        ev.stopPropagation();
                        setDragState({ mode: "handle2", id: el.id, startX: el.x2, startY: el.y2 });
                      }}
                    />
                  )}
                </g>
              );
            }

            if (el.type === "triangle") {
              const topX = (el.x1 + el.x2) / 2;
              const pts = `${el.x1},${el.y1} ${el.x2},${el.y1} ${topX},${el.y2}`;
              return (
                <g key={el.id} onPointerDown={startMove} className="cursor-move">
                  <polygon
                    points={pts}
                    fill="none"
                    stroke={el.color}
                    strokeWidth={isSel ? 3 : 2.2}
                  />
                  {isSel && (
                    <circle
                      data-editor-handle="true"
                      cx={el.x2}
                      cy={el.y2}
                      r={6}
                      fill="#dc2626"
                      stroke="#fff"
                      strokeWidth={2}
                      onPointerDown={(ev) => {
                        ev.stopPropagation();
                        setDragState({ mode: "handle2", id: el.id, startX: el.x2, startY: el.y2 });
                      }}
                    />
                  )}
                </g>
              );
            }

            return (
              <text
                key={el.id}
                x={el.x1}
                y={el.y1}
                fill={el.color}
                fontSize={15}
                fontWeight="bold"
                onPointerDown={startMove}
                className="cursor-move select-none"
              >
                {el.label}
              </text>
            );
          })}
        </svg>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-500">
          {selectedEl
            ? "Drag blue/red endpoint dots to extend, shorten, or rotate."
            : "Tip: Select 'Move / Resize' and click any line to drag or extend it."}
        </span>
        <Button
          type="button"
          onClick={handleExport}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl"
        >
          <Check className="h-3.5 w-3.5 mr-1" /> Use This Diagram
        </Button>
      </div>
    </div>
  );
}
