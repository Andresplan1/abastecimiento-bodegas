"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Burbujas de aceite (solo en el cliente, para no romper el render del servidor).
  const [burbujas, setBurbujas] = useState<{ left: number; size: number; dur: number; delay: number }[]>([]);
  useEffect(() => {
    setBurbujas(
      Array.from({ length: 14 }, () => ({
        left: Math.random() * 100,
        size: 6 + Math.random() * 16,
        dur: 9 + Math.random() * 10,
        delay: -Math.random() * 12,
      }))
    );
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setError("Correo o contraseña incorrectos.");
      setLoading(false);
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <div className="lg-root">
      <style>{CSS_LOGIN}</style>

      {/* Fondo animado (aceite de motor) */}
      <div className="lg-escena" aria-hidden="true">
        <div className="lg-base" />
        <div className="lg-oil a" />
        <div className="lg-oil b" />
        <div className="lg-oil c" />
        <svg className="lg-gear g1" viewBox="0 0 100 100" fill="currentColor">
          <path d="M50 18l4 8 9-2 1 9 8 4-4 8 4 8-8 4-1 9-9-2-4 8-4-8-9 2-1-9-8-4 4-8-4-8 8-4 1-9 9 2z" />
          <circle cx="50" cy="50" r="12" fill="#0e0a16" />
        </svg>
        <svg className="lg-gear g2" viewBox="0 0 100 100" fill="currentColor">
          <path d="M50 18l4 8 9-2 1 9 8 4-4 8 4 8-8 4-1 9-9-2-4 8-4-8-9 2-1-9-8-4 4-8-4-8 8-4 1-9 9 2z" />
          <circle cx="50" cy="50" r="12" fill="#0e0a16" />
        </svg>
        <svg className="lg-drop" viewBox="0 0 100 130" fill="currentColor">
          <path d="M50 4C50 4 8 56 8 88a42 42 0 0 0 84 0C92 56 50 4 50 4z" />
        </svg>
        <div className="lg-sheen" />
        {burbujas.map((b, i) => (
          <div
            key={i}
            className="lg-burbuja"
            style={{
              left: `${b.left}vw`,
              width: `${b.size}px`,
              height: `${b.size}px`,
              animationDuration: `${b.dur}s`,
              animationDelay: `${b.delay}s`,
            }}
          />
        ))}
        <div className="lg-scrim" />
      </div>

      {/* Contenido centrado */}
      <div className="lg-wrap">
        <div className="lg-logo-chip">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-prolub.png" alt="Prolub" className="lg-logo" />
        </div>

        <div className="lg-titulo">
          <h1>Abastecimiento de Bodegas</h1>
          <p>Bodegas externas</p>
        </div>

        <form onSubmit={onSubmit} className="lg-card">
          <div className="lg-campo">
            <label>Correo</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tucorreo@equitel.com.co"
              required
            />
          </div>
          <div className="lg-campo">
            <label>Contraseña</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
          </div>
          {error && <p className="lg-error">{error}</p>}
          <button className="lg-btn" disabled={loading}>
            {loading ? "Ingresando…" : "Ingresar"}
          </button>
          <p className="lg-reg">
            ¿No tienes cuenta?{" "}
            <Link href="/registro">Regístrate</Link>
          </p>
        </form>
      </div>

      <div className="lg-pie">Productores de Lubricantes S.A.</div>
    </div>
  );
}

const CSS_LOGIN = `
  .lg-root{position:fixed; inset:0; overflow:auto; background:#0e0a16;
    font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif; color:#fff}
  .lg-escena{position:fixed; inset:0; overflow:hidden; z-index:0}
  .lg-base{position:absolute; inset:0; background:
    radial-gradient(120% 90% at 20% 10%, #2a1c48 0%, transparent 55%),
    radial-gradient(120% 120% at 90% 90%, #3b1d10 0%, transparent 50%),
    linear-gradient(160deg,#140d22 0%, #0e0a16 55%, #1a0f0a 100%)}
  .lg-oil{position:absolute; border-radius:50%; filter:blur(60px); opacity:.55; mix-blend-mode:screen}
  .lg-oil.a{width:60vw;height:60vw;left:-10vw;top:-15vw;
    background:radial-gradient(circle at 40% 40%, #f4b73f 0%, #c8791b 40%, transparent 70%);
    animation:lg-flotar1 16s ease-in-out infinite}
  .lg-oil.b{width:48vw;height:48vw;right:-8vw;bottom:-14vw;
    background:radial-gradient(circle at 50% 50%, #e8933a 0%, #7a3d10 45%, transparent 72%);
    animation:lg-flotar2 20s ease-in-out infinite}
  .lg-oil.c{width:36vw;height:36vw;right:22vw;top:8vw;
    background:radial-gradient(circle at 50% 50%, #ffd27a 0%, #c8791b 45%, transparent 70%);
    opacity:.35; animation:lg-flotar3 24s ease-in-out infinite}
  @keyframes lg-flotar1{0%,100%{transform:translate(0,0) scale(1)}50%{transform:translate(8vw,6vh) scale(1.12)}}
  @keyframes lg-flotar2{0%,100%{transform:translate(0,0) scale(1.05)}50%{transform:translate(-7vw,-5vh) scale(1)}}
  @keyframes lg-flotar3{0%,100%{transform:translate(0,0)}50%{transform:translate(-5vw,7vh)}}
  .lg-gear{position:absolute; opacity:.10; color:#f4b73f}
  .lg-gear.g1{width:340px;height:340px;left:-70px;bottom:-70px;animation:lg-girar 26s linear infinite}
  .lg-gear.g2{width:210px;height:210px;right:60px;top:40px;animation:lg-girar-rev 20s linear infinite}
  @keyframes lg-girar{to{transform:rotate(360deg)}}
  @keyframes lg-girar-rev{to{transform:rotate(-360deg)}}
  .lg-drop{position:absolute;left:12vw;bottom:16vh;width:110px;height:140px;opacity:.14;color:#f4b73f;
    animation:lg-latir 6s ease-in-out infinite}
  @keyframes lg-latir{0%,100%{transform:scale(1) translateY(0)}50%{transform:scale(1.06) translateY(-8px)}}
  .lg-burbuja{position:absolute;bottom:-40px;border-radius:50%;
    background:radial-gradient(circle at 35% 30%, rgba(255,220,150,.9), rgba(200,120,30,.35));
    box-shadow:0 0 18px rgba(244,183,63,.35); animation:lg-subir linear infinite}
  @keyframes lg-subir{0%{transform:translateY(0) translateX(0);opacity:0}10%{opacity:.8}90%{opacity:.5}
    100%{transform:translateY(-115vh) translateX(30px);opacity:0}}
  .lg-sheen{position:absolute;inset:0;
    background:linear-gradient(115deg, transparent 30%, rgba(255,225,170,.10) 48%, rgba(255,225,170,.18) 50%, transparent 68%);
    transform:translateX(-60%); animation:lg-barrer 9s ease-in-out infinite}
  @keyframes lg-barrer{0%,100%{transform:translateX(-60%)}50%{transform:translateX(60%)}}
  .lg-scrim{position:absolute;inset:0;
    background:radial-gradient(80% 80% at 50% 45%, rgba(8,6,14,.35) 0%, rgba(8,6,14,.72) 70%, rgba(8,6,14,.85) 100%)}

  .lg-wrap{position:relative;z-index:2;min-height:100%;display:flex;flex-direction:column;
    align-items:center;justify-content:center;padding:64px 20px 48px}
  .lg-logo-chip{background:#fff;border-radius:16px;padding:12px 22px;box-shadow:0 14px 34px rgba(0,0,0,.45);margin-bottom:16px}
  .lg-logo{height:52px;width:auto;object-fit:contain;display:block}
  .lg-titulo{text-align:center;margin-bottom:20px}
  .lg-titulo h1{font-size:1.7rem;font-weight:800;text-shadow:0 2px 22px rgba(0,0,0,.6);margin:0}
  .lg-titulo p{color:#d9d2e6;font-size:1rem;margin:4px 0 0;text-shadow:0 1px 14px rgba(0,0,0,.6)}

  .lg-card{width:100%;max-width:420px;background:rgba(23,17,38,.62);
    -webkit-backdrop-filter:blur(16px) saturate(1.2);backdrop-filter:blur(16px) saturate(1.2);
    border:1px solid rgba(255,255,255,.16);border-radius:24px;box-shadow:0 30px 80px rgba(0,0,0,.55);padding:30px 28px}
  .lg-campo{margin-bottom:16px}
  .lg-campo label{display:block;font-size:.95rem;font-weight:600;color:#cfc7de;margin-bottom:7px}
  .lg-campo input{width:100%;padding:14px 16px;font-size:1.05rem;border-radius:14px;
    border:1.5px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:#fff;outline:none}
  .lg-campo input::placeholder{color:#9b93ac}
  .lg-campo input:focus{border-color:#f4b73f;background:rgba(255,255,255,.1)}
  .lg-error{color:#ff9b9b;font-size:.92rem;margin:0 0 12px}
  .lg-btn{width:100%;padding:15px;font-size:1.1rem;font-weight:800;border:none;border-radius:14px;cursor:pointer;
    color:#fff;background:linear-gradient(135deg,#3B2860,#4E3A7A);box-shadow:0 12px 28px rgba(59,40,96,.55);
    transition:transform .12s;margin-top:4px}
  .lg-btn:hover{transform:translateY(-1px)}
  .lg-btn:disabled{opacity:.7;cursor:not-allowed}
  .lg-reg{text-align:center;color:#b9b0cc;font-size:.95rem;margin-top:16px}
  .lg-reg a{color:#f4b73f;font-weight:800;text-decoration:none}
  .lg-pie{position:fixed;bottom:14px;left:0;right:0;text-align:center;z-index:2;color:rgba(255,255,255,.55);font-size:.78rem}
`;
