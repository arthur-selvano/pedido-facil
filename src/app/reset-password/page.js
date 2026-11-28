"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const email = searchParams.get("email") || "";
  const token = searchParams.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("As senhas não coincidem.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, token, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível redefinir a senha.");
        return;
      }
      setSuccess(data.message);
      setTimeout(() => router.push("/login"), 2000);
    } catch {
      setError("Erro de conexão com o servidor.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8F7F5] px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-3xl border border-stone-200/80 shadow-xl overflow-hidden">
        <div className="h-1.5 bg-gradient-to-r from-[#BC0202] to-[#830000]" />
        <div className="p-6 sm:p-8 space-y-5">
          <div>
            <h1 className="text-2xl font-black text-zinc-900">
              Criar nova senha
            </h1>
            <p className="text-sm text-zinc-500 mt-1">
              Defina uma nova senha segura para sua conta.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
              {error}
            </div>
          )}

          {success && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">
              {success}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-zinc-700 mb-1.5">
                Nova senha
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full px-3.5 py-2.5 bg-stone-50 focus:bg-white border border-stone-300 rounded-xl text-sm text-zinc-900 focus:outline-none focus:border-[#BC0202]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-zinc-700 mb-1.5">
                Confirmar nova senha
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Repita a senha"
                className="w-full px-3.5 py-2.5 bg-stone-50 focus:bg-white border border-stone-300 rounded-xl text-sm text-zinc-900 focus:outline-none focus:border-[#BC0202]"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !email || !token}
              className="w-full py-3 bg-gradient-to-b from-[#CF0606] to-[#A80000] hover:from-[#B00000] hover:to-[#830000] disabled:opacity-60 text-white text-sm font-bold rounded-xl cursor-pointer"
            >
              {loading ? "Salvando..." : "Salvar nova senha"}
            </button>
          </form>

          <p className="text-center text-sm text-zinc-600 pt-2">
            <Link
              href="/login"
              className="text-[#BC0202] font-bold hover:underline"
            >
              Voltar para o login
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F8F7F5] text-sm text-zinc-500">
          Carregando...
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
