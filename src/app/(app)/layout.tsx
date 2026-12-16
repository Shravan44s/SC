import type { ReactNode } from "react";
import { Providers } from "@/components/world/providers";

export default function AppLayout({ children }: { children: ReactNode }) { return <Providers>{children}</Providers>; }
