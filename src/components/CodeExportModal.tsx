import React, { useMemo, useState } from "react";
import JSZip from "jszip";
import { Check, Code2, Copy, Download, X } from "lucide-react";
import {
  generateAllAnimationKeyframesCss,
  generateBindingCss,
} from "../animations";
import { exportStudioProject } from "../engine";
import { useStudioStore } from "../store/studioStore";

export const CodeExportModal: React.FC = () => {
  const open = useStudioStore((s) => s.exportModalOpen);
  const setOpen = useStudioStore((s) => s.setExportModalOpen);
  const project = useStudioStore((s) => s.project);

  const [selectedFile, setSelectedFile] = useState("index.html");
  const [copied, setCopied] = useState(false);

  const exportedFiles = useMemo(() => {
    if (!open) return {};
    return exportStudioProject(project, {
      animationKeyframesCss: generateAllAnimationKeyframesCss(),
      animationBindingCss: generateBindingCss,
      includeStudioJson: true,
    });
  }, [open, project]);

  if (!open) return null;

  const fileNames = Object.keys(exportedFiles);
  const currentFile = exportedFiles[selectedFile] ? selectedFile : fileNames[0];

  const handleCopy = async () => {
    await navigator.clipboard.writeText(exportedFiles[currentFile] ?? "");
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownloadZip = async () => {
    const zip = new JSZip();
    for (const [name, content] of Object.entries(exportedFiles)) {
      zip.file(name, content);
    }
    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "webtouch-site"}.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-[28px] m3-card shadow-2xl overflow-hidden text-zinc-100">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl m3-tonal">
              <Code2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold">Export Code &amp; ZIP Bundle</h2>
              <p className="text-[11px] text-zinc-400">
                {project.sourceKind && project.sourceKind !== "static"
                  ? `Surgical React/Next.js patch output (${project.sourceKind})`
                  : "Clean HTML5, responsive CSS, JS runtime, and studio.json"}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close export modal"
            onClick={() => setOpen(false)}
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-zinc-300 m3-spring"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10 bg-black/20">
            <div className="flex gap-1.5 overflow-x-auto">
              {fileNames.map((fn) => (
                <button
                  key={fn}
                  type="button"
                  onClick={() => setSelectedFile(fn)}
                  className={`px-3 py-1 rounded-full text-xs font-mono m3-spring shrink-0 ${
                    currentFile === fn
                      ? "m3-tonal font-semibold"
                      : "m3-elevated text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  {fn}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full m3-elevated hover:brightness-125 text-xs font-semibold m3-spring"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
              <button
                type="button"
                onClick={handleDownloadZip}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full m3-primary-btn text-xs"
              >
                <Download className="w-3.5 h-3.5" />
                Download ZIP
              </button>
            </div>
          </div>
          <pre className="flex-1 overflow-auto p-4 text-xs font-mono text-zinc-300 bg-black/35 leading-relaxed">
            {exportedFiles[currentFile]}
          </pre>
        </div>
      </div>
    </div>
  );
};
