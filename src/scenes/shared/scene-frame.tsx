"use client";
import { Component, useState, useSyncExternalStore, type ReactNode } from "react";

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
/** Whether the 3D scenes can be shown here, and if not, why. */
export function useView3d() {
  const [failed, setFailed] = useState(false);
  const webgl = useSyncExternalStore(never, hasWebGL, () => true);
  const why = !webgl ? "This browser cannot show 3D." : failed ? "The 3D view could not load." : null;
  return { show3d: !why, why, fail: () => setFailed(true) };
}
