import { redirect } from "next/navigation";

// El middleware ya redirige según sesión; esto es el respaldo.
export default function Home() {
  redirect("/dashboard");
}
