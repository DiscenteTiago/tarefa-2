"use client";

import { useRef, useState } from "react";
import { toPng } from "html-to-image";
import {
  AudioWaveformIcon,
  ClockIcon,
  FileTextIcon,
  ImageIcon,
  Loader2Icon,
  MessageSquareTextIcon,
  PencilIcon,
  UsersIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  buildPlainText,
  formatTimestamp,
  speakerName,
  stripExtension,
  type TranscriptionResult,
} from "@/lib/transcription";

// Cores estáticas (Tailwind precisa encontrar as classes literalmente).
const SPEAKER_STYLES = [
  { chip: "bg-sky-100 text-sky-900 border-sky-300", dot: "bg-sky-500" },
  { chip: "bg-amber-100 text-amber-900 border-amber-300", dot: "bg-amber-500" },
  { chip: "bg-emerald-100 text-emerald-900 border-emerald-300", dot: "bg-emerald-500" },
  { chip: "bg-rose-100 text-rose-900 border-rose-300", dot: "bg-rose-500" },
  { chip: "bg-violet-100 text-violet-900 border-violet-300", dot: "bg-violet-500" },
  { chip: "bg-lime-100 text-lime-900 border-lime-300", dot: "bg-lime-600" },
  { chip: "bg-orange-100 text-orange-900 border-orange-300", dot: "bg-orange-500" },
  { chip: "bg-cyan-100 text-cyan-900 border-cyan-300", dot: "bg-cyan-500" },
  { chip: "bg-fuchsia-100 text-fuchsia-900 border-fuchsia-300", dot: "bg-fuchsia-500" },
  { chip: "bg-stone-200 text-stone-900 border-stone-400", dot: "bg-stone-600" },
];

export function speakerStyle(speaker: number) {
  return SPEAKER_STYLES[speaker % SPEAKER_STYLES.length];
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadText(content: string, fileName: string) {
  downloadBlob(new Blob([content], { type: "text/plain;charset=utf-8" }), fileName);
}

interface Props {
  fileName: string;
  result: TranscriptionResult;
}

export function TranscriptTimeline({ fileName, result }: Props) {
  const captureRef = useRef<HTMLDivElement>(null);
  const [names, setNames] = useState<Record<number, string>>({});
  const [exporting, setExporting] = useState(false);
  const forceHours = result.duration >= 3600;
  const base = stripExtension(fileName);

  async function exportImage() {
    if (!captureRef.current) return;
    setExporting(true);
    try {
      const dataUrl = await toPng(captureRef.current, {
        backgroundColor: "#ffffff",
        pixelRatio: 2,
        cacheBust: true,
      });
      const blob = await (await fetch(dataUrl)).blob();
      downloadBlob(blob, `${base}-timeline.png`);
      toast.success("Imagem da timeline exportada.");
    } catch (err) {
      console.error(err);
      toast.error("Não foi possível gerar a imagem.");
    } finally {
      setExporting(false);
    }
  }

  function exportText() {
    downloadText(buildPlainText(fileName, result, names), `${base}-transcricao.txt`);
    toast.success("Texto exportado.");
  }

  const stats = [
    { icon: ClockIcon, label: "Duração", value: formatTimestamp(result.duration, forceHours) },
    { icon: UsersIcon, label: "Interlocutores", value: String(result.speakers.length) },
    { icon: MessageSquareTextIcon, label: "Falas", value: String(result.utterances.length) },
  ];

  return (
    <article className="overflow-hidden rounded-3xl border border-white/70 bg-white/80 shadow-xl shadow-indigo-950/5 ring-1 ring-indigo-950/5 backdrop-blur-xl">
      {/* Barra de controles */}
      <div className="flex flex-col gap-4 border-b border-slate-200/70 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">
              <AudioWaveformIcon className="size-5" />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-base font-bold">{fileName}</h3>
              <p className="text-xs text-muted-foreground">Transcrição concluída</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={exportImage}
              disabled={exporting}
              className="rounded-xl border-indigo-200 font-semibold text-indigo-700 hover:bg-indigo-50 hover:text-indigo-800"
            >
              {exporting ? <Loader2Icon className="animate-spin" /> : <ImageIcon />}
              Imagem (PNG)
            </Button>
            <Button
              variant="outline"
              onClick={exportText}
              className="rounded-xl border-indigo-200 font-semibold text-indigo-700 hover:bg-indigo-50 hover:text-indigo-800"
            >
              <FileTextIcon />
              Texto (TXT)
            </Button>
          </div>
        </div>

        {/* Identificação editável dos interlocutores */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1 text-xs font-semibold text-muted-foreground uppercase">
            <PencilIcon className="size-3" /> Interlocutores
          </span>
          {result.speakers.map((s) => (
            <label
              key={s}
              className={`flex cursor-text items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-shadow focus-within:ring-4 focus-within:ring-indigo-500/15 ${speakerStyle(s).chip}`}
            >
              <span className={`size-2 rounded-full ${speakerStyle(s).dot}`} />
              <input
                aria-label={`Nome do interlocutor ${s + 1}`}
                className="w-28 bg-transparent outline-none placeholder:text-current placeholder:opacity-80"
                placeholder={speakerName(s)}
                value={names[s] ?? ""}
                onChange={(e) => setNames((prev) => ({ ...prev, [s]: e.target.value }))}
              />
            </label>
          ))}
        </div>
      </div>

      {/* Área rolável; o nó capturado é o conteúdo interno, com altura total. */}
      <div className="max-h-[36rem] overflow-y-auto">
        <div ref={captureRef} className="bg-white p-6 font-sans text-slate-900 sm:p-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 pb-5">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-widest text-indigo-600 uppercase">
                Timeline de falas
              </p>
              <p className="truncate text-lg font-bold">{fileName}</p>
            </div>
            <div className="flex gap-2">
              {stats.map(({ icon: Icon, label, value }) => (
                <div
                  key={label}
                  className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-100"
                >
                  <Icon className="size-4 text-indigo-500" />
                  <div className="leading-tight">
                    <p className="text-[10px] font-medium text-slate-500 uppercase">{label}</p>
                    <p className="font-mono text-sm font-semibold tabular-nums">{value}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {result.utterances.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Nenhuma fala detectada no áudio.
            </p>
          ) : (
            <ol className="flex flex-col">
              {result.utterances.map((u, i) => {
                const st = speakerStyle(u.speaker);
                const last = i === result.utterances.length - 1;
                return (
                  <li key={i} className="grid grid-cols-[4.75rem_1.5rem_1fr] gap-x-2">
                    <span className="pt-1 text-right font-mono text-xs font-semibold text-slate-500 tabular-nums">
                      {formatTimestamp(u.start, forceHours)}
                    </span>
                    <div className="relative flex justify-center">
                      {!last && <span className="absolute top-4 bottom-0 w-0.5 bg-slate-100" />}
                      <span
                        className={`relative mt-1.5 size-3 rounded-full ring-4 ring-white ${st.dot}`}
                      />
                    </div>
                    <div className="pb-5">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${st.chip}`}
                      >
                        {speakerName(u.speaker, names)}
                      </span>
                      <p className="mt-1.5 text-[15px] leading-relaxed text-slate-800">
                        <span className="mr-1.5 font-semibold text-slate-300">—</span>
                        {u.transcript}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    </article>
  );
}
