import type { Metadata } from "next";
import { RolePicker } from "./role-picker";
export const metadata: Metadata = { title: "Choose a role" };
export default function SignIn() {
  return <main className="mx-auto grid min-h-dvh w-full max-w-3xl content-center gap-6 px-5 py-10">
    <div><h1 className="text-balance text-3xl font-semibold tracking-tight">See a plan through, from leaf to line</h1>
      <p className="mt-2 max-w-[60ch] text-ink-2">Choose a role for this demo. It decides which screens and data you can open. All data is illustrative, not BAT data.</p></div>
    <RolePicker /></main>;
}
