"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function RegistroPage() {
  const supabase = createClient();
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { nombre } },
    });
    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }
    setOk(true);
    setLoading(false);
  }

  if (ok) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="card p-8 max-w-md text-center">
          <h2 className="text-xl font-bold text-brand mb-2">¡Cuenta creada!</h2>
          <p className="text-gray-600 text-sm">
            Revisa tu correo si tu proyecto tiene la confirmación activada. Un
            administrador debe asignarte el rol correspondiente antes de que
            puedas usar todas las funciones.
          </p>
          <Link href="/login" className="btn-primary mt-5 inline-flex">
            Ir a ingresar
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-prolub.png" alt="Prolub" className="h-14 mx-auto mb-3 object-contain" />
          <h1 className="text-xl font-bold text-brand">Crear cuenta</h1>
          <p className="text-gray-500 text-sm mt-1">Abastecimiento de Bodegas Externas</p>
        </div>
        <form onSubmit={onSubmit} className="card p-6 space-y-4">
          <div>
            <label className="label">Nombre completo</label>
            <input className="input" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
          </div>
          <div>
            <label className="label">Correo</label>
            <input
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tucorreo@equitel.com.co"
              required
            />
          </div>
          <div>
            <label className="label">Contraseña</label>
            <input
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button className="btn-primary w-full" disabled={loading}>
            {loading ? "Creando…" : "Registrarme"}
          </button>
          <p className="text-center text-sm text-gray-500">
            ¿Ya tienes cuenta?{" "}
            <Link href="/login" className="text-brand font-medium">
              Ingresa
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
