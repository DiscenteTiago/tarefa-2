// Tipos e utilitários compartilhados entre cliente e servidor.

/**
 * Limite de tamanho por arquivo. A Vercel limita o corpo de requisições
 * de Functions a 4,5 MB, então o áudio é enviado como corpo binário puro
 * (sem multipart) e validado no cliente e no servidor.
 */
export const MAX_FILE_BYTES = 4_500_000;

export const ACCEPTED_EXTENSIONS = ["wav", "flac", "mp3", "ogg", "m4a"] as const;

/** Rótulo legível dos formatos aceitos, usado em mensagens e na interface. */
export const FORMATS_LABEL = "WAV, FLAC, MP3, OGG ou M4A";
export type AcceptedExtension = (typeof ACCEPTED_EXTENSIONS)[number];

export const MIME_BY_EXTENSION: Record<AcceptedExtension, string> = {
  wav: "audio/wav",
  flac: "audio/flac",
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  // M4A = AAC em contêiner MP4; a Deepgram detecta o contêiner automaticamente.
  m4a: "audio/mp4",
};

export const ACCEPT_ATTR =
  ".wav,.flac,.mp3,.ogg,.m4a,audio/wav,audio/x-wav,audio/flac,audio/x-flac,audio/mpeg,audio/ogg,audio/mp4,audio/x-m4a,audio/m4a";

export const LANGUAGES = [
  { value: "pt-BR", label: "Português (Brasil)" },
  { value: "multi", label: "Multilíngue (detecção)" },
  { value: "en-US", label: "Inglês (EUA)" },
  { value: "es", label: "Espanhol" },
] as const;
export type LanguageCode = (typeof LANGUAGES)[number]["value"];

export interface Utterance {
  speaker: number;
  start: number;
  end: number;
  transcript: string;
  confidence: number;
}

export interface TranscriptionResult {
  duration: number;
  speakers: number[];
  utterances: Utterance[];
}

export function getExtension(name: string): string {
  const idx = name.lastIndexOf(".");
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : "";
}

export function isAcceptedExtension(ext: string): ext is AcceptedExtension {
  return (ACCEPTED_EXTENSIONS as readonly string[]).includes(ext);
}

/** Valida um arquivo; retorna mensagem de erro ou null se válido. */
export function validateAudioFile(file: { name: string; size: number }): string | null {
  const ext = getExtension(file.name);
  if (!isAcceptedExtension(ext)) {
    return `Formato não suportado (.${ext || "?"}). Use ${FORMATS_LABEL}.`;
  }
  if (file.size === 0) return "Arquivo vazio.";
  if (file.size > MAX_FILE_BYTES) {
    return `Arquivo excede 4,5 MB (${formatBytes(file.size)}).`;
  }
  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1_000_000).toFixed(2)} MB`;
}

/** Formata segundos como HH:MM:SS.s (ou MM:SS.s quando < 1h). */
export function formatTimestamp(seconds: number, forceHours = false): string {
  const safe = Math.max(0, seconds);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const ss = s.toFixed(1).padStart(4, "0");
  const mm = String(m).padStart(2, "0");
  if (h > 0 || forceHours) return `${String(h).padStart(2, "0")}:${mm}:${ss}`;
  return `${mm}:${ss}`;
}

export function defaultSpeakerName(speaker: number): string {
  return `Interlocutor ${speaker + 1}`;
}

export function speakerName(speaker: number, names?: Record<number, string>): string {
  const custom = names?.[speaker]?.trim();
  return custom ? custom : defaultSpeakerName(speaker);
}

/** Exporta somente texto: identificação do interlocutor + início da fala. */
export function buildPlainText(
  fileName: string,
  result: TranscriptionResult,
  names?: Record<number, string>,
): string {
  const forceHours = result.duration >= 3600;
  const header = [
    `Transcrição — ${fileName}`,
    `Duração: ${formatTimestamp(result.duration, forceHours)} | Interlocutores: ${result.speakers.length}`,
    `Interlocutores: ${result.speakers.map((s) => speakerName(s, names)).join(", ")}`,
    "",
  ];
  const lines = result.utterances.map(
    (u) =>
      `[${formatTimestamp(u.start, forceHours)}] ${speakerName(u.speaker, names)} — ${u.transcript}`,
  );
  return [...header, ...lines, ""].join("\n");
}

export function stripExtension(name: string): string {
  const idx = name.lastIndexOf(".");
  return idx > 0 ? name.slice(0, idx) : name;
}
