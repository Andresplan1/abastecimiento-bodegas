"use client";

import { restablecerPassword, eliminarUsuario } from "@/app/(app)/admin/usuarios/actions";

export default function UsuarioAcciones({
  userId,
  nombre,
  canDelete,
}: {
  userId: string;
  nombre: string;
  canDelete: boolean;
}) {
  return (
    <div className="border-t pt-4 mt-2">
      <p className="label">Cuenta y acceso</p>

      <div className="flex flex-col lg:flex-row gap-3 lg:items-end">
        {/* Restablecer contraseña a una genérica */}
        <form action={restablecerPassword} className="flex-1 flex flex-col sm:flex-row gap-2 sm:items-end">
          <input type="hidden" name="id" value={userId} />
          <div className="flex-1">
            <label className="block text-base text-gray-600 mb-1">Contraseña nueva (genérica)</label>
            <input name="password" defaultValue="Prolub2026" className="input" minLength={6} required />
          </div>
          <button className="btn-ghost whitespace-nowrap">Restablecer contraseña</button>
        </form>

        {/* Eliminar usuario */}
        {canDelete && (
          <form action={eliminarUsuario}>
            <input type="hidden" name="id" value={userId} />
            <button
              className="btn border-2 border-red-200 text-red-600 hover:bg-red-50 whitespace-nowrap w-full sm:w-auto"
              onClick={(e) => {
                if (!confirm(`¿Eliminar al usuario "${nombre}"? Esta acción no se puede deshacer.`)) e.preventDefault();
              }}
            >
              Eliminar usuario
            </button>
          </form>
        )}
      </div>

      <p className="text-base text-gray-400 mt-2">
        Escribe una contraseña sencilla y dísela a la persona. Cuando entre, podrá cambiarla en “Mi perfil”.
      </p>
    </div>
  );
}
