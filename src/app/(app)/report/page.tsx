import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { WeeklyReport } from "@/components/report/weekly-report";
import { SESSION_COOKIE, readSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Weekly report", description: "The week on one page. Illustrative data." };

export default async function Page() {
  if (!(await readSession((await cookies()).get(SESSION_COOKIE)?.value))) redirect("/signin");
  return <WeeklyReport />;
}
