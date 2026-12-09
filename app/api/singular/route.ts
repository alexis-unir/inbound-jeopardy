import { NextResponse } from "next/server";
import { ANSWERS, EXPLANATIONS } from "@/lib/answers.server";
import { getQuestion } from "@/lib/questions";

export const dynamic = "force-dynamic";

/**
 * Devuelve la respuesta correcta y explicación de una pregunta para el modo individual.
 * No requiere contraseña ni base de datos.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const questionId = typeof body.questionId === "string" ? body.questionId.trim() : "";

  if (!questionId) {
    return NextResponse.json({ error: "Falta questionId" }, { status: 400 });
  }

  const question = getQuestion(questionId);
  const answer = ANSWERS[questionId];

  if (!question || !answer) {
    return NextResponse.json({ error: "Pregunta no encontrada" }, { status: 404 });
  }

  return NextResponse.json({
    answer,
    explanation: EXPLANATIONS[questionId] ?? null,
  });
}
