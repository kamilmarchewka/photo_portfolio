import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "Logowanie" };

export default async function LoginPage() {
  const session = await getSession();
  if (session.isAdmin) redirect("/admin");
  return (
    <main className="adm-center">
      <LoginForm />
    </main>
  );
}
