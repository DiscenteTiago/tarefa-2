"use client";

import { useRef, useState } from "react";
import {
  CheckCircle2Icon,
  CircleSlashIcon,
  ClockIcon,
  FileAudioIcon,
  LanguagesIcon,
  LayersIcon,
  ListOrderedIcon,
  Loader2Icon,
  SendIcon,
  Trash2Icon,
  UploadCloudIcon,
  XCircleIcon,
  XIcon,
  ZapIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { TranscriptTimeline } from "@/components/transcript-timeline";
import {
  ACCEPT_ATTR,
  ACCEPTED_EXTENSIONS,
  FORMATS_LABEL,
  LANGUAGES,
  MIME_BY_EXTENSION,
  formatBytes,
  getExtension,
  isAcceptedExtension,
  validateAudioFile,
  type LanguageCode,
  type TranscriptionResult,
} from "@/lib/transcription";

type Status = "pending" | "processing" | "done" | "error" | "canceled";
type Mode = "batch" | "parallel";

interface Item {
  id: string;
  file: File;
  status: Status;
  error?: string;
  result?: TranscriptionResult;
}

const STATUS_UI: Record<
  Status,
  { label: string; icon: typeof ClockIcon; badge: string; tile: string; spin?: boolean }
> = {
  pending: {
    label: "Aguardando",
    icon: ClockIcon,
    badge: "bg-slate-100 text-slate-700 ring-slate-200",
    tile: "bg-slate-100 text-slate-500",
  },
  processing: {
    label: "Processando",
    icon: Loader2Icon,
    badge: "bg-indigo-50 text-indigo-700 ring-indigo-200",
    tile: "bg-indigo-100 text-indigo-600",
    spin: true,
  },
  done: {
    label: "Concluído",
    icon: CheckCircle2Icon,
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    tile: "bg-emerald-100 text-emerald-600",
  },
  error: {
    label: "Erro",
    icon: XCircleIcon,
    badge: "bg-rose-50 text-rose-700 ring-rose-200",
    tile: "bg-rose-100 text-rose-600",
  },
  canceled: {
    label: "Cancelado",
    icon: CircleSlashIcon,
    badge: "bg-amber-50 text-amber-800 ring-amber-200",
    tile: "bg-amber-100 text-amber-600",
  },
};

function StatusBadge({ status }: { status: Status }) {
  const ui = STATUS_UI[status];
  const Icon = ui.icon;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${ui.badge}`}
    >
      <Icon className={`size-3.5 ${ui.spin ? "animate-spin" : ""}`} />
      {ui.label}
    </span>
  );
}

function SectionTitle({ step, title, hint }: { step: number; title: string; hint?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-7 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white shadow-sm shadow-indigo-600/30">
        {step}
      </span>
      <div>
        <h2 className="text-sm font-bold">{title}</h2>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
}

export function Transcriber() {
  const [items, setItems] = useState<Item[]>([]);
  const [mode, setMode] = useState<Mode>("batch");
  const [language, setLanguage] = useState<LanguageCode>("pt-BR");
  const [running, setRunning] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [runTotal, setRunTotal] = useState(0);
  const [runDone, setRunDone] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const controllers = useRef(new Map<string, AbortController>());
  const cancelRequested = useRef(false);

  const patch = (id: string, data: Partial<Item>) =>
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...data } : it)));

  function addFiles(list: FileList | File[]) {
    const accepted: Item[] = [];
    for (const file of Array.from(list)) {
      const err = validateAudioFile(file);
      if (err) {
        toast.error(`${file.name}: ${err}`);
        continue;
      }
      accepted.push({ id: crypto.randomUUID(), file, status: "pending" });
    }
    if (accepted.length) setItems((prev) => [...prev, ...accepted]);
  }

  async function processOne(item: Item): Promise<void> {
    if (cancelRequested.current) {
      patch(item.id, { status: "canceled" });
      return;
    }
    const ctrl = new AbortController();
    controllers.current.set(item.id, ctrl);
    patch(item.id, { status: "processing", error: undefined, result: undefined });

    const ext = getExtension(item.file.name);
    const contentType =
      item.file.type || (isAcceptedExtension(ext) ? MIME_BY_EXTENSION[ext] : "application/octet-stream");

    try {
      const res = await fetch(`/api/transcribe?language=${encodeURIComponent(language)}`, {
        method: "POST",
        headers: {
          "Content-Type": contentType,
          "x-file-name": encodeURIComponent(item.file.name),
        },
        body: item.file,
        signal: ctrl.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? `Erro HTTP ${res.status}`);
      patch(item.id, { status: "done", result: data as TranscriptionResult });
    } catch (err) {
      if (ctrl.signal.aborted) {
        patch(item.id, { status: "canceled" });
      } else {
        const message = err instanceof Error ? err.message : "Falha desconhecida.";
        patch(item.id, { status: "error", error: message });
      }
    } finally {
      controllers.current.delete(item.id);
      setRunDone((n) => n + 1);
    }
  }

  async function handleSend() {
    const targets = items.filter((it) => it.status !== "done" && it.status !== "processing");
    if (targets.length === 0) {
      toast.info("Nenhum arquivo pendente para transcrever.");
      return;
    }
    cancelRequested.current = false;
    setRunning(true);
    setRunTotal(targets.length);
    setRunDone(0);
    // Marca todos como aguardando antes de iniciar a fila.
    setItems((prev) =>
      prev.map((it) =>
        targets.some((t) => t.id === it.id) ? { ...it, status: "pending", error: undefined } : it,
      ),
    );

    if (mode === "batch") {
      for (const t of targets) await processOne(t);
    } else {
      await Promise.all(targets.map((t) => processOne(t)));
    }

    setRunning(false);
    if (cancelRequested.current) toast.warning("Processamento cancelado.");
    else toast.success("Processamento finalizado.");
  }

  function handleCancel() {
    cancelRequested.current = true;
    for (const ctrl of controllers.current.values()) ctrl.abort();
  }

  function removeItem(id: string) {
    setItems((prev) => prev.filter((it) => it.id !== id));
  }

  const doneItems = items.filter((it) => it.status === "done" && it.result);
  const progress = runTotal ? Math.round((runDone / runTotal) * 100) : 0;

  const MODES: { value: Mode; title: string; desc: string; icon: typeof ZapIcon }[] = [
    { value: "batch", title: "Em lote", desc: "Fila sequencial, um por vez", icon: ListOrderedIcon },
    { value: "parallel", title: "Simultâneo", desc: "Todos ao mesmo tempo", icon: ZapIcon },
  ];

  return (
    <div className="flex flex-col gap-8">
      <section className="overflow-hidden rounded-3xl border border-white/70 bg-white/80 shadow-xl shadow-indigo-950/5 ring-1 ring-indigo-950/5 backdrop-blur-xl">
        <div className="flex flex-col gap-8 p-6 sm:p-8">
          {/* 1. Arquivos */}
          <div className="flex flex-col gap-4">
            <SectionTitle
              step={1}
              title="Selecione os áudios"
              hint={`Uma faixa ou várias · ${FORMATS_LABEL} · até 4,5 MB cada`}
            />
          <div
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (!running) addFiles(e.dataTransfer.files);
            }}
            aria-disabled={running}
            className={`group flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-all outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/20 ${
              dragging
                ? "scale-[1.01] border-indigo-500 bg-indigo-50"
                : "border-indigo-200 bg-gradient-to-b from-indigo-50/60 to-white hover:border-indigo-400 hover:from-indigo-50"
            } ${running ? "pointer-events-none opacity-50" : ""}`}
          >
            <div className="flex size-14 items-center justify-center rounded-2xl bg-white text-indigo-600 shadow-md shadow-indigo-500/10 ring-1 ring-indigo-100 transition-transform group-hover:-translate-y-0.5">
              <UploadCloudIcon className="size-7" />
            </div>
            <div>
              <p className="text-sm font-semibold">
                <span className="text-indigo-600">Clique para escolher</span> ou arraste os
                arquivos aqui
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Seleção múltipla permitida · o áudio deve chegar já tratado e limpo
              </p>
            </div>
            <div className="flex gap-1.5">
              {ACCEPTED_EXTENSIONS.map((ext) => ext.toUpperCase()).map((f) => (
                <span
                  key={f}
                  className="rounded-md bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 ring-1 ring-indigo-100"
                >
                  {f}
                </span>
              ))}
            </div>
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT_ATTR}
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </div>

            {items.length > 0 && (
              <ul className="flex flex-col gap-2">
                {items.map((it) => {
                  const ui = STATUS_UI[it.status];
                  return (
                    <li
                      key={it.id}
                      className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 text-sm shadow-xs transition-shadow hover:shadow-sm"
                    >
                      <div
                        className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${ui.tile}`}
                      >
                        <FileAudioIcon className="size-4.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{it.file.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          <span className="font-mono">{formatBytes(it.file.size)}</span> ·{" "}
                          <span className="uppercase">{getExtension(it.file.name)}</span>
                          {it.error && <span className="text-rose-600"> · {it.error}</span>}
                        </p>
                      </div>
                      <StatusBadge status={it.status} />
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="rounded-full text-muted-foreground hover:bg-rose-50 hover:text-rose-600"
                        aria-label={`Remover ${it.file.name}`}
                        disabled={running}
                        onClick={() => removeItem(it.id)}
                      >
                        <XIcon />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* 2. Opções */}
          <div className="flex flex-col gap-4">
            <SectionTitle step={2} title="Configure o processamento" />
            <div className="grid gap-4 md:grid-cols-[1fr_16rem]">
              <div className="flex flex-col gap-2">
                <Label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground uppercase">
                  <LayersIcon className="size-3.5" /> Multifaixas
                </Label>
                <RadioGroup
                  value={mode}
                  onValueChange={(v) => setMode(v as Mode)}
                  disabled={running}
                  className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                >
                  {MODES.map(({ value, title, desc, icon: Icon }) => (
                    <label
                      key={value}
                      className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 transition-all hover:border-indigo-300 has-[[data-checked]]:border-indigo-500 has-[[data-checked]]:bg-indigo-50/70 has-[[data-checked]]:ring-4 has-[[data-checked]]:ring-indigo-500/10"
                    >
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
                        <Icon className="size-4.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">{title}</p>
                        <p className="text-xs text-muted-foreground">{desc}</p>
                      </div>
                      <RadioGroupItem value={value} />
                    </label>
                  ))}
                </RadioGroup>
              </div>
              <div className="flex flex-col gap-2">
                <Label
                  htmlFor="language"
                  className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground uppercase"
                >
                  <LanguagesIcon className="size-3.5" /> Idioma
                </Label>
                <select
                  id="language"
                  value={language}
                  disabled={running}
                  onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                  className="h-[62px] cursor-pointer rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium outline-none transition-all hover:border-indigo-300 focus-visible:border-indigo-500 focus-visible:ring-4 focus-visible:ring-indigo-500/10 disabled:opacity-50"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Barra de ações */}
        <div className="flex flex-col gap-3 border-t border-slate-200/70 bg-slate-50/80 px-6 py-4 sm:px-8">
          {running && (
            <div className="flex items-center gap-3">
              <Progress value={progress} aria-label="Progresso do processamento" className="flex-1" />
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {runDone}/{runTotal}
              </span>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="lg"
              onClick={handleSend}
              disabled={running || items.length === 0}
              className="h-10 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 font-semibold text-white shadow-lg shadow-indigo-600/25 hover:from-indigo-500 hover:to-violet-500"
            >
              {running ? <Loader2Icon className="animate-spin" /> : <SendIcon />}
              Enviar
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={handleCancel}
              disabled={!running}
              className="h-10 rounded-xl border-rose-200 px-5 font-semibold text-rose-600 hover:bg-rose-50 hover:text-rose-700"
            >
              <CircleSlashIcon />
              Cancelar
            </Button>
            <span className="ml-auto hidden text-xs text-muted-foreground sm:inline">
              {items.length} arquivo(s) na lista
            </span>
            <Button
              variant="ghost"
              onClick={() => setItems([])}
              disabled={running || items.length === 0}
              className="rounded-xl text-muted-foreground"
            >
              <Trash2Icon />
              Limpar
            </Button>
          </div>
        </div>
      </section>

      {doneItems.length > 0 && (
        <div className="flex flex-col gap-6">
          <SectionTitle
            step={3}
            title="Resultados"
            hint="Renomeie os interlocutores antes de exportar, se necessário"
          />
          {doneItems.map((it) => (
            <TranscriptTimeline key={it.id} fileName={it.file.name} result={it.result!} />
          ))}
        </div>
      )}
    </div>
  );
}
