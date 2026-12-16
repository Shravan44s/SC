import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Stage } from "@/components/world/stage";
import { SESSION_COOKIE, readSession } from "@/server/auth/session";

export default async function Page() {
  const role = await readSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!role) redirect("/signin");
  return <Suspense><Stage role={role} /></Suspense>;
}
