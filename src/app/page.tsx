import { AudioLinesIcon, ShieldCheckIcon, SparklesIcon, UsersIcon } from "lucide-react";
import { Transcriber } from "@/components/transcriber";
import { FORMATS_LABEL } from "@/lib/transcription";

const FEATURES = [
  { icon: UsersIcon, label: "Identificação de interlocutores" },
  { icon: SparklesIcon, label: "Deepgram nova-3" },
  { icon: ShieldCheckIcon, label: "Áudio processado sob demanda" },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-4 py-10 sm:py-14">
      <header className="flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-lg shadow-indigo-500/30">
            <AudioLinesIcon className="size-7" />
          </div>
          <div>
            <h1 className="bg-gradient-to-r from-indigo-950 via-indigo-700 to-violet-600 bg-clip-text text-3xl font-extrabold text-transparent sm:text-4xl">
              Transcritor Forense
            </h1>
            <p className="text-sm text-muted-foreground sm:text-base">
              Transcrição de áudio com timeline por interlocutor e exportação.
            </p>
          </div>
        </div>
        <ul className="flex flex-wrap gap-2">
          {FEATURES.map(({ icon: Icon, label }) => (
            <li
              key={label}
              className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/70 bg-white/70 px-3 py-1 text-xs font-medium text-indigo-900 shadow-sm backdrop-blur"
            >
              <Icon className="size-3.5 text-indigo-500" />
              {label}
            </li>
          ))}
        </ul>
      </header>
      <Transcriber />
      <footer className="pt-4 text-center text-xs text-muted-foreground">
        Os áudios devem ser enviados já tratados · {FORMATS_LABEL} · até 4,5 MB
      </footer>
    </main>
  );
}
