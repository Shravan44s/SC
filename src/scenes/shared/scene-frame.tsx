"use client";
import { Component, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePrefs } from "@/store/prefs";
import { useQuality } from "./quality";

let supported: boolean | null = null;
function hasWebGL(): boolean {
  if (supported !== null) return supported;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    supported = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch { supported = false; }
  return supported;
}
const never = () => () => {};
export const useMounted = () => useSyncExternalStore(never, () => true, () => false);

export class Boundary extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch() { this.props.onFail(); }
  override render() { return this.state.failed ? null : this.props.children; }
}
/** Decides between 3D and its 2D twin: no WebGL, a failed scene, a device that stays too slow, or the user's choice. */
export function useView3d() {
  const { viewMode, setViewMode } = usePrefs();
  const { tooSlow, reset } = useQuality();
  const [failed, setFailed] = useState(false);
  const webgl = useSyncExternalStore(never, hasWebGL, () => true);
  const show3d = viewMode === "3d" && webgl && !failed && !tooSlow;
  const why = viewMode !== "3d" ? null : !webgl ? "This browser cannot show 3D, so this is the 2D view." : failed ? "The 3D view could not load, so this is the 2D view." : tooSlow ? "3D was running slowly here, so this is the 2D view." : null;
  return { show3d, why, available: webgl, fail: () => setFailed(true), toggle: () => { if (show3d) setViewMode("2d"); else { reset(); setFailed(false); setViewMode("3d"); } } };
}
