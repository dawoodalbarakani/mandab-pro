"use client";

import React, { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Columns2,
  Check,
  Eye,
  EyeOff,
  GripVertical,
  Maximize2,
  RotateCcw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  WIDGET_METAS,
  WidgetId,
  WidgetItemConfig,
  WidgetWidth,
} from "./dashboard/dashboard-widgets";
import { Language } from "@/lib/types";
import { localize } from "@/lib/utils";

interface DashboardCustomizerModalProps {
  open: boolean;
  onClose: () => void;
  configs: WidgetItemConfig[];
  onChange: (next: WidgetItemConfig[]) => void;
  onReset: () => void;
  lang: Language;
}

export default function DashboardCustomizerModal({
  open,
  onClose,
  configs,
  onChange,
  onReset,
  lang,
}: DashboardCustomizerModalProps) {
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  if (!open) return null;

  const moveItem = (from: number, to: number) => {
    if (to < 0 || to >= configs.length || from === to) return;
    const next = [...configs];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onChange(next);
  };

  const toggleVisibility = (id: WidgetId) => {
    const next = configs.map((c) =>
      c.id === id ? { ...c, visible: !c.visible } : c
    );
    onChange(next);
  };

  const toggleWidth = (id: WidgetId) => {
    const next = configs.map((c) => {
      if (c.id !== id) return c;
      const meta = WIDGET_METAS[id];
      if (meta.allowedWidths.length <= 1) return c;
      const nextWidth: WidgetWidth = c.width === "full" ? "split" : "full";
      return { ...c, width: nextWidth };
    });
    onChange(next);
  };

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, index: number) => {
    e.dataTransfer.setData("text/plain", String(index));
    e.dataTransfer.effectAllowed = "move";
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>, targetIndex: number) => {
    e.preventDefault();
    const sourceStr = e.dataTransfer.getData("text/plain");
    const sourceIndex = sourceStr ? Number(sourceStr) : draggedIndex;
    if (sourceIndex !== null && !Number.isNaN(sourceIndex) && sourceIndex !== targetIndex) {
      moveItem(sourceIndex, targetIndex);
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const visibleCount = configs.filter((c) => c.visible).length;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={
        lang === "ar"
          ? "تخصيص ترتيب بطاقات لوحة التحكم"
          : "Customize Dashboard Widgets"
      }
    >
      <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-[var(--shadow-16)] overflow-hidden pb-safe">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <span className="p-1.5 rounded-lg bg-teal-50 text-teal-800 border border-teal-200">
              <SlidersHorizontal className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {lang === "ar"
                  ? "تخصيص ترتيب بطاقات لوحة التحكم"
                  : "Customize Dashboard Widgets"}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === "ar"
                  ? `اسحب البطاقات لإعادة ترتيبها حسب الأولويات التشغيلية (${visibleCount} من ${configs.length} معروضة)`
                  : `Drag and reorder cards to fit your operational priorities (${visibleCount} of ${configs.length} visible)`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition-colors cursor-pointer shrink-0"
            aria-label={lang === "ar" ? "إغلاق" : "Close"}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content list */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5 bg-slate-100/60">
          <div className="flex items-center justify-between text-xs px-1 text-slate-600">
            <span className="font-medium">
              {lang === "ar" ? "ترتيب الظهور والمحاذاة" : "Arrangement & Visibility"}
            </span>
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 text-teal-700 hover:text-teal-900 font-medium cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{lang === "ar" ? "الترتيب الافتراضي" : "Reset to Default"}</span>
            </button>
          </div>

          <div className="space-y-2">
            {configs.map((config, index) => {
              const meta = WIDGET_METAS[config.id];
              const isDragging = draggedIndex === index;
              const isOver = dragOverIndex === index;

              return (
                <div
                  key={config.id}
                  draggable
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDrop={(e) => handleDrop(e, index)}
                  onDragEnd={handleDragEnd}
                  className={`group bg-white border rounded-xl p-3.5 transition-all select-none ${
                    isDragging
                      ? "opacity-40 border-dashed border-teal-500 shadow-none"
                      : isOver
                      ? "border-teal-600 ring-2 ring-teal-600/20 shadow-md"
                      : config.visible
                      ? "border-slate-200 shadow-xs hover:border-slate-300"
                      : "border-slate-200/70 bg-slate-50/70 opacity-60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    {/* Drag handle & Index */}
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="cursor-grab active:cursor-grabbing p-1 rounded hover:bg-slate-100 text-slate-400 group-hover:text-slate-600 transition-colors shrink-0"
                        title={lang === "ar" ? "اسحب لإعادة الترتيب" : "Drag to reorder"}
                      >
                        <GripVertical className="w-4 h-4" />
                      </div>

                      <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-mono font-medium flex items-center justify-center shrink-0 tabular-nums">
                        {index + 1}
                      </span>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {localize(meta.title, lang)}
                          </p>
                          <span
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                              config.width === "full"
                                ? "bg-slate-100 text-slate-700 border-slate-200"
                                : "bg-teal-50 text-teal-800 border-teal-200"
                            }`}
                          >
                            {config.width === "full"
                              ? lang === "ar"
                                ? "عرض كامل"
                                : "Full Width"
                              : lang === "ar"
                              ? "عمود مجزأ"
                              : "Split Column"}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {localize(meta.description, lang)}
                        </p>
                      </div>
                    </div>

                    {/* Actions & controls */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {/* Width toggle if allowed */}
                      {meta.allowedWidths.length > 1 && (
                        <button
                          type="button"
                          onClick={() => toggleWidth(config.id)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                          title={
                            config.width === "full"
                              ? lang === "ar"
                                ? "تبديل إلى عمود مجزأ"
                                : "Switch to split column"
                              : lang === "ar"
                              ? "تبديل إلى عرض كامل"
                              : "Switch to full width"
                          }
                          aria-label={`Toggle width for ${localize(meta.title, lang)}`}
                        >
                          {config.width === "full" ? (
                            <Columns2 className="w-4 h-4" />
                          ) : (
                            <Maximize2 className="w-4 h-4" />
                          )}
                        </button>
                      )}

                      {/* Move Up */}
                      <button
                        type="button"
                        onClick={() => moveItem(index, index - 1)}
                        disabled={index === 0}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                        title={lang === "ar" ? "تحريك لأعلى" : "Move up"}
                        aria-label={`Move up ${localize(meta.title, lang)}`}
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>

                      {/* Move Down */}
                      <button
                        type="button"
                        onClick={() => moveItem(index, index + 1)}
                        disabled={index === configs.length - 1}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                        title={lang === "ar" ? "تحريك لأسفل" : "Move down"}
                        aria-label={`Move down ${localize(meta.title, lang)}`}
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>

                      {/* Visibility Toggle */}
                      <button
                        type="button"
                        onClick={() => toggleVisibility(config.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          config.visible
                            ? "bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100"
                            : "bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200/70"
                        }`}
                        title={
                          config.visible
                            ? lang === "ar"
                              ? "إخفاء البطاقة"
                              : "Hide card"
                            : lang === "ar"
                            ? "إظهار البطاقة"
                            : "Show card"
                        }
                      >
                        {config.visible ? (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            <span>{lang === "ar" ? "ظاهر" : "Visible"}</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>{lang === "ar" ? "مخفي" : "Hidden"}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            {lang === "ar"
              ? "يتم حفظ التعديلات تلقائياً في هذا المتصفح."
              : "Arrangement is automatically saved to your browser preferences."}
          </p>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer shadow-xs"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{lang === "ar" ? "تم وتطبيق" : "Apply & Close"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
