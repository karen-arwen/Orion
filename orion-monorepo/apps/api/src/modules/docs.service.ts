import type { Prisma } from "@prisma/client";
import Anthropic from "@anthropic-ai/sdk";
import type { DocAnalysis } from "@orion/types";
import { env } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { driveSearch, driveReadDoc, type DriveFileSummary } from "../integrations/google-api.js";
import { tryEnsureFreshAccessToken } from "../integrations/token-manager.js";

/* ═══════════════════════════════════════════════════════════════════
   DOCS — Análise estruturada de documentos.

   Modos de input:
   - texto colado no chat
   - Google Doc via fileId (lê via Drive API)

   Output JSON estruturado: summary, risks, actions, questions, category.
═══════════════════════════════════════════════════════════════════ */

const anthropic = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

const ANALYSIS_SYSTEM = `Você é o O.R.I.O.N. em modo ANALISTA DE DOCUMENTOS.

Sua tarefa: ler o texto fornecido e produzir uma análise EXECUTIVA estruturada,
em português BR.

Devolva APENAS JSON puro, sem markdown, com este formato exato:

{
  "category": "contrato | relatorio | email | codigo | proposta | termo_uso | outro",
  "summary": "3-5 linhas de resumo executivo (não despeje conteúdo, sintetize)",
  "risks": [
    { "topic": "tema curto", "level": "alto|medio|baixo", "detail": "1-2 frases explicando" }
  ],
  "actions": [
    { "title": "ação concreta", "why": "por que importa", "owner": "quem (opcional)", "deadline": "quando (opcional)" }
  ],
  "questions": [
    "pergunta crítica 1 que o usuário deve responder antes de agir"
  ]
}

REGRAS:
- 2-5 riscos. Marque "alto" só se for de verdade (consequência grave/irreversível).
- 2-5 ações práticas e específicas. Não inclua "ler o documento" — isso é trivial.
- 1-3 perguntas críticas — coisas que o documento NÃO responde mas o usuário precisa decidir.
- Se o documento for inofensivo (newsletter, etc), risks pode ficar vazio.
- NUNCA invente cláusulas/valores que não existem no texto. Se algo é ambíguo, marque como risco/pergunta.`;

export interface AnalyzeInput {
  userId: string;
  text: string;
  /** Hint opcional do usuário sobre o documento ("é um contrato de SaaS B2B") */
  hint?: string;
}

function parseJsonOutput<T>(raw: string): T | null {
  const cleaned = raw
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

export async function analyzeText(input: AnalyzeInput): Promise<DocAnalysis> {
  if (input.text.trim().length < 50) {
    throw new Error("Texto muito curto pra análise — mande pelo menos 50 caracteres.");
  }

  // Cap em ~25k chars pra não estourar contexto Claude
  const text = input.text.slice(0, 25_000);
  const userMsg = input.hint
    ? `Contexto do usuário: ${input.hint}\n\n──── TEXTO ────\n${text}`
    : text;

  const response = await anthropic.messages.create({
    model: env.ANTHROPIC_MODEL,
    max_tokens: 2500,
    temperature: 0.3,
    system: ANALYSIS_SYSTEM,
    messages: [{ role: "user", content: userMsg }],
  });

  const raw = response.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();

  const parsed = parseJsonOutput<Omit<DocAnalysis, "inputLength">>(raw);
  if (!parsed || typeof parsed.summary !== "string") {
    throw new Error("Não consegui estruturar a análise. Tenta de novo com mais contexto.");
  }

  return {
    summary: parsed.summary,
    category: parsed.category ?? "outro",
    risks: Array.isArray(parsed.risks) ? parsed.risks : [],
    actions: Array.isArray(parsed.actions) ? parsed.actions : [],
    questions: Array.isArray(parsed.questions) ? parsed.questions : [],
    inputLength: text.length,
  };
}

/** Analisa um arquivo do Drive direto pelo fileId. */
export async function analyzeDriveDoc(userId: string, fileId: string): Promise<DocAnalysis> {
  const integ = await prisma.integration.findFirst({
    where: { userId, provider: "gdrive", status: "connected" },
  });
  if (!integ) throw new Error("Drive não conectado");
  const token = await tryEnsureFreshAccessToken(integ);
  if (!token) throw new Error("Token do Drive inválido");
  const text = await driveReadDoc(token, fileId);
  return analyzeText({ userId, text });
}

/** Lista os N arquivos mais recentes do Drive do usuário. */
export async function listRecentDriveFiles(
  userId: string,
  query?: string,
): Promise<DriveFileSummary[]> {
  const integ = await prisma.integration.findFirst({
    where: { userId, provider: "gdrive", status: "connected" },
  });
  if (!integ) throw new Error("Drive não conectado");
  const token = await tryEnsureFreshAccessToken(integ);
  if (!token) throw new Error("Token do Drive inválido");
  return driveSearch(token, query ?? "", 20);
}

/* ─── PDF Upload + História de Análises ─── */

/** Extrai texto de um buffer PDF usando pdf-parse. */
export async function extractPdfText(buffer: Buffer): Promise<string> {
  // import dinâmico: o pdfjs só carrega quando alguém envia um PDF (pdf-parse v2)
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    return result.text.trim();
  } finally {
    await parser.destroy();
  }
}

/** Registro de análise guardado em UserPattern.data */
export function docEntry(fileName: string, analysis: DocAnalysis): Prisma.InputJsonValue {
  return { fileName, analysis, createdAt: new Date().toISOString() } as unknown as Prisma.InputJsonValue;
}

/** Analisa buffer de PDF e persiste análise no banco (UserPattern). */
export async function analyzePdfBuffer(
  userId: string,
  fileName: string,
  buffer: Buffer,
): Promise<DocAnalysis> {
  const text = await extractPdfText(buffer);
  if (!text || text.length < 20) throw new Error("PDF sem texto extraível");
  const analysis = await analyzeText({ userId, text });

  // Persist in UserPattern with patternType "doc_analysis_<timestamp>"
  const key = `doc_analysis_${Date.now()}`;
  await prisma.userPattern.upsert({
    where: { userId_patternType: { userId, patternType: key } },
    update: { data: docEntry(fileName, analysis) },
    create: { userId, patternType: key, data: docEntry(fileName, analysis) },
  });

  return analysis;
}

export interface DocHistoryEntry {
  id: string;
  fileName: string;
  analysis: DocAnalysis;
  createdAt: string;
}

/** Lista as últimas análises de documentos do usuário. */
export async function listDocHistory(userId: string, limit = 20): Promise<DocHistoryEntry[]> {
  const rows = await prisma.userPattern.findMany({
    where: { userId, patternType: { startsWith: "doc_analysis_" } },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return rows.flatMap(row => {
    try {
      const raw = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
      const parsed = raw as { fileName: string; analysis: DocAnalysis; createdAt: string };
      if (!parsed?.analysis) return [];
      return [{ id: row.id, fileName: parsed.fileName, analysis: parsed.analysis, createdAt: parsed.createdAt }];
    } catch { return []; }
  });
}

/** Deleta uma análise do histórico. */
export async function deleteDocAnalysis(userId: string, patternId: string): Promise<void> {
  await prisma.userPattern.deleteMany({ where: { id: patternId, userId } });
}
