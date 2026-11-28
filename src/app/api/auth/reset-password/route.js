import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import {
  checkRateLimit,
  rateLimitResponse,
  isValidEmail,
  verifyPasswordResetToken,
} from "@/lib/security";

export async function POST(request) {
  try {
    const rl = checkRateLimit(request, {
      key: "auth:reset-password",
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

    const body = await request.json().catch(() => null);
    const email =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const token = typeof body?.token === "string" ? body.token.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!isValidEmail(email) || !token) {
      return NextResponse.json(
        { error: "Link de recuperação inválido." },
        { status: 400 },
      );
    }

    if (password.length < 6 || password.length > 128) {
      return NextResponse.json(
        { error: "A nova senha deve ter entre 6 e 128 caracteres." },
        { status: 400 },
      );
    }

    const user = await prisma.users.findUnique({
      where: { email },
      select: { id: true, password_hash: true },
    });

    if (!user || !verifyPasswordResetToken(token, user)) {
      return NextResponse.json(
        { error: "Link de recuperação inválido ou expirado." },
        { status: 400 },
      );
    }

    const hash = await bcrypt.hash(password, 10);
    await prisma.users.update({
      where: { id: user.id },
      data: { password_hash: hash },
    });

    return NextResponse.json({
      message: "Senha alterada com sucesso! Agora você já pode fazer login.",
    });
  } catch (error) {
    console.error("Erro em reset-password:", error);
    return NextResponse.json(
      { error: "Erro interno no servidor." },
      { status: 500 },
    );
  }
}
