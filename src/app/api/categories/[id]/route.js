import { NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { prisma } from "@/lib/db";

async function getAuthenticatedStore(request) {
  const token = request.cookies.get("token")?.value;
  const decoded = verifyToken(token);
  if (!decoded) {
    return { error: "Não autorizado.", status: 401 };
  }
  const store = await prisma.stores.findFirst({
    where: { user_id: decoded.userId },
    select: { id: true },
  });
  if (!store) {
    return { error: "Loja não encontrada.", status: 404 };
  }
  return { store };
}

export async function PATCH(request, { params }) {
  try {
    const auth = await getAuthenticatedStore(request);
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id } = await params;
    const categoryId = Number(id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return NextResponse.json(
        { error: "ID da categoria inválido." },
        { status: 400 },
      );
    }

    const existing = await prisma.categories.findFirst({
      where: { id: categoryId, store_id: auth.store.id },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Categoria não encontrada." },
        { status: 404 },
      );
    }

    const body = await request.json().catch(() => null);
    const updateData = {};

    if (body?.name !== undefined) {
      const cleanName = typeof body.name === "string" ? body.name.trim() : "";
      if (!cleanName || cleanName.length > 100) {
        return NextResponse.json(
          { error: "O nome da categoria deve ter entre 1 e 100 caracteres." },
          { status: 400 },
        );
      }
      updateData.name = cleanName;
    }

    if (body?.sort_order !== undefined) {
      const sortOrder = Number(body.sort_order);
      if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 9999) {
        return NextResponse.json(
          { error: "Ordem inválida." },
          { status: 400 },
        );
      }
      updateData.sort_order = sortOrder;
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { error: "Nenhum dado válido para atualização." },
        { status: 400 },
      );
    }

    const category = await prisma.categories.update({
      where: { id: categoryId },
      data: updateData,
    });

    return NextResponse.json({
      message: "Categoria atualizada com sucesso!",
      category,
    });
  } catch (error) {
    console.error("Erro ao atualizar categoria:", error);
    return NextResponse.json(
      { error: "Erro interno no servidor." },
      { status: 500 },
    );
  }
}

export async function DELETE(request, { params }) {
  try {
    const auth = await getAuthenticatedStore(request);
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { id } = await params;
    const categoryId = Number(id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return NextResponse.json(
        { error: "ID da categoria inválido." },
        { status: 400 },
      );
    }

    const category = await prisma.categories.findFirst({
      where: { id: categoryId, store_id: auth.store.id },
      include: { _count: { select: { products: true } } },
    });

    if (!category) {
      return NextResponse.json(
        { error: "Categoria não encontrada." },
        { status: 404 },
      );
    }

    if (category._count.products > 0) {
      return NextResponse.json(
        {
          error: `A categoria "${category.name}" possui ${category._count.products} produto(s). Mova ou exclua os produtos antes de remover a categoria.`,
        },
        { status: 409 },
      );
    }

    await prisma.categories.delete({ where: { id: categoryId } });

    return NextResponse.json({
      message: "Categoria excluída com sucesso!",
      category_id: categoryId,
    });
  } catch (error) {
    console.error("Erro ao excluir categoria:", error);
    return NextResponse.json(
      { error: "Erro interno no servidor." },
      { status: 500 },
    );
  }
}
