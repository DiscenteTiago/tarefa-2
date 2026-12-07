import { NextResponse, type NextRequest } from "next/server";
import {
  FORMATS_LABEL,
  LANGUAGES,
  MAX_FILE_BYTES,
  MIME_BY_EXTENSION,
  getExtension,
  isAcceptedExtension,
  type TranscriptionResult,
  type Utterance,
} from "@/lib/transcription";

// Configuração para a Vercel: tempo máximo da função (runtime Node.js é o padrão;
// handlers POST são sempre dinâmicos, compatível com Cache Components).
export const maxDuration = 60;

const DEEPGRAM_URL = "https://api.deepgram.com/v1/listen";

interface DeepgramUtterance {
  speaker?: number;
  start: number;
  end: number;
  transcript: string;
  confidence: number;
}

interface DeepgramWord {
  word: string;
  punctuated_word?: string;
  start: number;
  end: number;
  speaker?: number;
}

interface DeepgramResponse {
  metadata?: { duration?: number };
  results?: {
    utterances?: DeepgramUtterance[];
    channels?: { alternatives?: { transcript?: string; words?: DeepgramWord[] }[] }[];
  };
}

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

/** Caso a Deepgram não retorne "utterances", agrupa palavras por interlocutor. */
function utterancesFromWords(words: DeepgramWord[]): Utterance[] {
  const out: Utterance[] = [];
  for (const w of words) {
    const speaker = w.speaker ?? 0;
    const text = w.punctuated_word ?? w.word;
    const last = out[out.length - 1];
    if (last && last.speaker === speaker) {
      last.transcript += ` ${text}`;
      last.end = w.end;
    } else {
      out.push({ speaker, start: w.start, end: w.end, transcript: text, confidence: 1 });
    }
  }
  return out;
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.DEEPGRAM_API_KEY;
  if (!apiKey) {
    return errorResponse(
      "DEEPGRAM_API_KEY não configurada. Defina a variável no arquivo .env (local) ou nas Environment Variables da Vercel.",
      500,
    );
  }

  const fileName = decodeURIComponent(req.headers.get("x-file-name") ?? "audio");
  const ext = getExtension(fileName);
  if (!isAcceptedExtension(ext)) {
    return errorResponse(`Formato não suportado. Use ${FORMATS_LABEL}.`, 415);
  }

  const declaredLength = Number(req.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_FILE_BYTES) {
    return errorResponse("Arquivo excede o limite de 4,5 MB.", 413);
  }

  const languageParam = req.nextUrl.searchParams.get("language") ?? "pt-BR";
  const language = LANGUAGES.some((l) => l.value === languageParam) ? languageParam : "pt-BR";

  let audio: ArrayBuffer;
  try {
    audio = await req.arrayBuffer();
  } catch {
    return errorResponse("Requisição cancelada ou corpo inválido.", 499);
  }
  if (audio.byteLength === 0) return errorResponse("Arquivo vazio.", 400);
  if (audio.byteLength > MAX_FILE_BYTES) {
    return errorResponse("Arquivo excede o limite de 4,5 MB.", 413);
  }

  const params = new URLSearchParams({
    model: "nova-3",
    language,
    diarize: "true",
    utterances: "true",
    smart_format: "true",
    punctuate: "true",
  });

  let dgRes: Response;
  try {
    dgRes = await fetch(`${DEEPGRAM_URL}?${params}`, {
      method: "POST",
      headers: {
        Authorization: `Token ${apiKey}`,
        "Content-Type": MIME_BY_EXTENSION[ext],
      },
      body: audio,
      // Se o cliente cancelar, a chamada à Deepgram também é abortada.
      signal: req.signal,
    });
  } catch (err) {
    if (req.signal.aborted) return errorResponse("Processamento cancelado.", 499);
    console.error("Falha ao contatar a Deepgram:", err);
    return errorResponse("Falha ao contatar a Deepgram.", 502);
  }

  if (!dgRes.ok) {
    const detail = await dgRes.text().catch(() => "");
    console.error("Deepgram erro", dgRes.status, detail);
    const message =
      dgRes.status === 401 || dgRes.status === 403
        ? "Chave da Deepgram inválida ou sem permissão."
        : `Deepgram retornou erro ${dgRes.status}.`;
    return errorResponse(message, dgRes.status >= 500 ? 502 : dgRes.status);
  }

  const data = (await dgRes.json()) as DeepgramResponse;

  let utterances: Utterance[] =
    data.results?.utterances?.map((u) => ({
      speaker: u.speaker ?? 0,
      start: u.start,
      end: u.end,
      transcript: u.transcript.trim(),
      confidence: u.confidence,
    })) ?? [];

  if (utterances.length === 0) {
    const words = data.results?.channels?.[0]?.alternatives?.[0]?.words ?? [];
    utterances = utterancesFromWords(words);
  }

  utterances = utterances.filter((u) => u.transcript.length > 0).sort((a, b) => a.start - b.start);

  const speakers = [...new Set(utterances.map((u) => u.speaker))].sort((a, b) => a - b);

  const result: TranscriptionResult = {
    duration: data.metadata?.duration ?? utterances.at(-1)?.end ?? 0,
    speakers,
    utterances,
  };

  return NextResponse.json(result);
}
