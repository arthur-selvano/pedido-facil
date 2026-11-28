import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  checkRateLimit,
  rateLimitResponse,
  isValidEmail,
  signPasswordResetToken,
} from "@/lib/security";

export async function POST(request) {
  try {
    const rl = checkRateLimit(request, {
      key: "auth:forgot-password",
      limit: 5,
      windowMs: 15 * 60 * 1000,
    });
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

    const body = await request.json().catch(() => null);
    const email =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!isValidEmail(email)) {
      return NextResponse.json(
        { error: "Informe um e-mail válido." },
        { status: 400 },
      );
    }

    const user = await prisma.users.findUnique({
      where: { email },
      select: { id: true, name: true, email: true, password_hash: true },
    });

    // Resposta genérica para evitar enumeração de contas
    const genericOk = {
      message:
        "Se o e-mail estiver cadastrado, enviaremos as instruções de redefinição de senha.",
    };

    if (!user) {
      return NextResponse.json(genericOk);
    }

    const token = signPasswordResetToken(user);
    const baseUrl =
      process.env.APP_URL?.replace(/\/$/, "") ||
      new URL(request.url).origin;
    const resetUrl = `${baseUrl}/reset-password?email=${encodeURIComponent(user.email)}&token=${encodeURIComponent(token)}`;

    const resendKey = process.env.RESEND_API_KEY?.trim();
    const emailFrom =
      process.env.EMAIL_FROM?.trim() || "Pedido Fácil <onboarding@resend.dev>";

    if (resendKey) {
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [user.email],
          subject: "Redefinição de senha — Pedido Fácil",
          html: `<p>Olá, ${user.name}!</p><p>Recebemos uma solicitação para redefinir sua senha no Pedido Fácil.</p><p><a href="${resetUrl}">Clique aqui para criar uma nova senha</a> (válido por 1 hora).</p><p>Se você não solicitou, ignore este e-mail.</p>`,
        }),
      }).catch((err) => {
        console.error("[auth] Falha ao enviar e-mail via Resend:", err);
      });
    } else {
      console.info(
        `[auth] Link de recuperação de senha para ${user.email}: ${resetUrl}`,
      );
    }

    return NextResponse.json(genericOk);
  } catch (error) {
    console.error("Erro em forgot-password:", error);
    return NextResponse.json(
      { error: "Erro interno no servidor." },
      { status: 500 },
    );
  }
}
