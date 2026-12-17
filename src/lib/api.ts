"use client";
import { useQuery } from "@tanstack/react-query";

export class ApiError extends Error { constructor(message: string, readonly status: number) { super(message); } }
export async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined") location.assign(new URL("/signin", location.origin));
    throw new ApiError((body as { error?: string } | null)?.error ?? "This data could not be loaded.", res.status);
  }
  return body as T;
}
/** Shared by 2D views and 3D scenes, so both always show the same data. Pass null to skip. */
export function useApi<T>(path: string | null) {
  return useQuery<T, ApiError>({ queryKey: [path], queryFn: () => call<T>(path!), enabled: path !== null, staleTime: 60_000, placeholderData: (prev) => prev });
}
