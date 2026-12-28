/** Lucide outlines (ISC), inlined: the frame loads nothing from outside. */
import type { Tool } from "./board";

const svg = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  select: svg('<path d="M4 4l7.07 17 2.51-7.39L21 11.07z"/>'),
  pen: svg(
    '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>'
  ),
  highlighter: svg(
    '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>'
  ),
  eraser: svg(
    '<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>'
  ),
  sticky: svg(
    '<path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z"/><path d="M15 3v6h6"/>'
  ),
  text: svg(
    '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" x2="15" y1="20" y2="20"/><line x1="12" x2="12" y1="4" y2="20"/>'
  ),
  rect: svg('<rect width="18" height="14" x="3" y="5" rx="2"/>'),
  ellipse: svg('<ellipse cx="12" cy="12" rx="9" ry="7"/>'),
  arrow: svg('<path d="M5 19 19 5"/><path d="M9 5h10v10"/>'),
  vote: svg('<circle cx="8" cy="12" r="3"/><circle cx="16" cy="12" r="3"/>'),
  laser: svg(
    '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'
  ),
  undo: svg(
    '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'
  ),
  redo: svg(
    '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>'
  ),
  cards: svg(
    '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M8 7v7"/><path d="M12 7v4"/><path d="M16 7v9"/>'
  ),
  fill: svg(
    '<path d="m19 11-8-8-8.6 8.6a2 2 0 0 0 0 2.8l5.2 5.2c.8.8 2 .8 2.8 0L19 11Z"/><path d="m5 2 5 5"/><path d="M2 13h15"/><path d="M22 20a2 2 0 1 1-4 0c0-1.6 1.7-2.4 2-4 .3 1.6 2 2.4 2 4Z"/>'
  ),
  align_left: svg(
    '<line x1="21" x2="3" y1="6" y2="6"/><line x1="15" x2="3" y1="12" y2="12"/><line x1="17" x2="3" y1="18" y2="18"/>'
  ),
  align_center: svg(
    '<line x1="21" x2="3" y1="6" y2="6"/><line x1="17" x2="7" y1="12" y2="12"/><line x1="19" x2="5" y1="18" y2="18"/>'
  ),
  align_right: svg(
    '<line x1="21" x2="3" y1="6" y2="6"/><line x1="21" x2="9" y1="12" y2="12"/><line x1="21" x2="7" y1="18" y2="18"/>'
  ),
  front: svg(
    '<rect width="8" height="8" x="2" y="2" rx="2"/><path d="M14 2c1.1 0 2 .9 2 2v4c0 1.1-.9 2-2 2"/><path d="M20 2c1.1 0 2 .9 2 2v4c0 1.1-.9 2-2 2"/><path d="M10 18H5c-1.7 0-3-1.3-3-3v-1"/><rect width="8" height="8" x="14" y="14" rx="2"/>'
  ),
  back: svg(
    '<rect width="8" height="8" x="14" y="14" rx="2"/><path d="M14 2c1.1 0 2 .9 2 2v4c0 1.1-.9 2-2 2"/><path d="M4 10a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h4"/><path d="M10 22H5a3 3 0 0 1-3-3v-1"/>'
  ),
  more: svg(
    '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
  ),
  trash: svg(
    '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>'
  ),
  box_left: svg(
    '<line x1="4" x2="4" y1="2" y2="22"/><rect width="10" height="6" x="7" y="5" rx="1"/><rect width="14" height="6" x="7" y="13" rx="1"/>'
  ),
  box_center: svg(
    '<line x1="12" x2="12" y1="2" y2="22"/><rect width="10" height="6" x="7" y="5" rx="1"/><rect width="16" height="6" x="4" y="13" rx="1"/>'
  ),
  box_right: svg(
    '<line x1="20" x2="20" y1="2" y2="22"/><rect width="10" height="6" x="7" y="5" rx="1"/><rect width="14" height="6" x="3" y="13" rx="1"/>'
  ),
  box_top: svg(
    '<line x1="2" x2="22" y1="4" y2="4"/><rect width="6" height="10" x="5" y="7" rx="1"/><rect width="6" height="14" x="13" y="7" rx="1"/>'
  ),
  box_middle: svg(
    '<line x1="2" x2="22" y1="12" y2="12"/><rect width="6" height="10" x="5" y="7" rx="1"/><rect width="6" height="16" x="13" y="4" rx="1"/>'
  ),
  box_bottom: svg(
    '<line x1="2" x2="22" y1="20" y2="20"/><rect width="6" height="10" x="5" y="7" rx="1"/><rect width="6" height="14" x="13" y="3" rx="1"/>'
  ),
  spread_x: svg(
    '<rect width="4" height="12" x="3" y="6" rx="1"/><rect width="4" height="12" x="10" y="6" rx="1"/><rect width="4" height="12" x="17" y="6" rx="1"/>'
  ),
  spread_y: svg(
    '<rect width="12" height="4" x="6" y="3" rx="1"/><rect width="12" height="4" x="6" y="10" rx="1"/><rect width="12" height="4" x="6" y="17" rx="1"/>'
  ),
  shape: svg(
    '<path d="M8.3 10a.7.7 0 0 1-.6-1.1l3.6-6.3a.7.7 0 0 1 1.3 0l3.6 6.3a.7.7 0 0 1-.6 1.1z"/><rect x="3" y="14" width="7" height="7" rx="1"/><circle cx="17.5" cy="17.5" r="3.5"/>'
  ),
  image: svg(
    '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>'
  ),
  describe: svg(
    '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 8h8"/><path d="M8 12h5"/>'
  ),
  keep: svg(
    '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/><path d="M12 7v6"/><path d="M15 10H9"/>'
  ),
  line_straight: svg('<path d="M4 20 20 4"/>'),
  line_elbow: svg('<path d="M4 18h8V6h8"/>'),
  line_curved: svg('<path d="M4 18c12 0 4-12 16-12"/>'),
  head_none: svg('<path d="M4 12h16"/>'),
  head_arrow: svg('<path d="M4 12h16"/><path d="m14 6 6 6-6 6"/>'),
  head_dot: svg(
    '<path d="M4 12h12"/><circle cx="17" cy="12" r="3" fill="currentColor"/>'
  ),
  tidy: svg(
    '<rect x="16" y="16" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="9" y="2" width="6" height="6" rx="1"/><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3"/><path d="M12 12V8"/>'
  ),
  present: svg(
    '<path d="M2 3h20"/><path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3"/><path d="m7 21 5-5 5 5"/>'
  ),
  export: svg(
    '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>'
  ),
  up: svg('<path d="m18 15-6-6-6 6"/>'),
  down: svg('<path d="m6 9 6 6 6-6"/>'),
  previous: svg('<path d="m15 18-6-6 6-6"/>'),
  next: svg('<path d="m9 18 6-6-6-6"/>'),
  lock: svg(
    '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'
  ),
  unlock: svg(
    '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>'
  ),
  list: svg(
    '<line x1="8" x2="21" y1="6" y2="6"/><line x1="8" x2="21" y1="12" y2="12"/><line x1="8" x2="21" y1="18" y2="18"/><line x1="3" x2="3.01" y1="6" y2="6"/><line x1="3" x2="3.01" y1="12" y2="12"/><line x1="3" x2="3.01" y1="18" y2="18"/>'
  ),
};

/** The tools with a button; a frame is added from the panel Frames, or with F. */
export const TOOLS: { id: Tool; icon: string }[] = (
  [
    "select",
    "pen",
    "highlighter",
    "eraser",
    "sticky",
    "text",
    "rect",
    "ellipse",
    "shape",
    "arrow",
    "vote",
    "laser",
  ] as Exclude<Tool, "frame">[]
).map((id) => ({ id, icon: ICONS[id] }));
