# Transcritor Forense

Aplicação web (Next.js 16 + shadcn/ui) para transcrição de áudios já tratados, com
identificação de interlocutores via **Deepgram nova-3** (diarização).

## Recursos

- Envio de uma ou várias faixas (WAV, FLAC, MP3, OGG, M4A), até **4,5 MB** por arquivo.
- Processamento **em lote** (fila sequencial) ou **simultâneo** (paralelo).
- Botões **Enviar** e **Cancelar** (o cancelamento também aborta a chamada à Deepgram).
- Timeline com chip de tempo de início, chip colorido por interlocutor e fala após travessão.
- Interlocutores renomeáveis antes da exportação.
- Exportação da timeline como **imagem PNG** ou **texto (TXT)** com `[início] Interlocutor — fala`.

## Rodando localmente

```bash
npm install
# preencha DEEPGRAM_API_KEY no arquivo .env
npm run dev
```

Acesse http://localhost:3000.

## Deploy na Vercel

1. Importe o repositório na Vercel (framework detectado: Next.js).
2. Em **Project Settings → Environment Variables**, crie `DEEPGRAM_API_KEY`.
3. Faça o deploy.

O áudio é enviado como corpo binário para `/api/transcribe`, respeitando o limite de
4,5 MB do corpo de requisições das Functions da Vercel. A função tem `maxDuration = 60s`,
definido no próprio `route.ts` (não é necessário `vercel.json`).
