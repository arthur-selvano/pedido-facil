import { NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function DELETE(request, { params }) {
  try {
    const token = request.cookies.get("token")?.value;
    const decoded = verifyToken(token);
    if (!decoded) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
    }

    const store = await prisma.stores.findFirst({
      where: { user_id: decoded.userId },
      select: { id: true },
    });
    if (!store) {
      return NextResponse.json(
        { error: "Loja não encontrada." },
        { status: 404 },
      );
    }

    const { id } = await params;
    const zoneId = Number(id);
    if (!Number.isInteger(zoneId) || zoneId <= 0) {
      return NextResponse.json({ error: "ID inválido." }, { status: 400 });
    }

    const { count } = await prisma.delivery_zones.deleteMany({
      where: { id: zoneId, store_id: store.id },
    });

    if (count === 0) {
      return NextResponse.json(
        { error: "Bairro não encontrado." },
        { status: 404 },
      );
    }

    return NextResponse.json({ message: "Bairro removido com sucesso!" });
  } catch (error) {
    console.error("Erro ao remover bairro:", error);
    return NextResponse.json(
      { error: "Erro interno no servidor." },
      { status: 500 },
    );
  }
}
