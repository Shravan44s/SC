/**
 * Edges covered by panels, in pixels. Labels keep out of them. Written by the camera rig, read by labels every frame.
 * `left` and `leftBottom` mark a block in the top-left corner (an explorer's title and fact cards): labels that would
 * land under it move right of it, or hide when there is no room.
 */
export interface LabelArea { right: number; bottom: number; top: number; left: number; leftBottom: number }
export const labelArea: LabelArea = { right: 0, bottom: 0, top: 0, left: 0, leftBottom: 0 };

/** Each canvas can have its own area, so two canvases on the page (the valley behind a stop) never overwrite each other. */
const byHost = new WeakMap<HTMLElement, LabelArea>();
export const setLabelArea = (host: HTMLElement, area: LabelArea) => { byHost.set(host, area); };
export const clearLabelArea = (host: HTMLElement) => { byHost.delete(host); };
export const labelAreaFor = (host: HTMLElement | null | undefined): LabelArea => (host && byHost.get(host)) || labelArea;
