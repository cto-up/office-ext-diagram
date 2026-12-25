/** Turns the pictures of the board into a PDF, a page each, whose text stays
 * text. It reads the SVG that draw.ts makes, and no other. */
import { bytesOf } from "./export";

export interface Page {
  svg: string;
  /** What of the board it shows. */
  x: number;
  y: number;
  w: number;
  h: number;
}

type Pt = [number, number];
/** A board unit is a CSS pixel; a page is 14,400 points at most. */
const POINT = 0.75;
const MAX_POINTS = 14_400;
const EVERY = 200;
const n = (v: number) => String(+v.toFixed(3));

/** What the standard fonts of a PDF write, beside Latin-1. */
const EXTRA = "€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ";
/** A text in the standard fonts' encoding, or null when they lack a letter. */
export function winAnsi(text: string): number[] | null {
  const out: number[] = [];
  for (const c of text) {
    const code = c.codePointAt(0)!;
    if ((code >= 0x20 && code < 0x7f) || (code >= 0xa0 && code <= 0xff))
      out.push(code);
    else if (EXTRA.includes(c) && code > 0xff)
      out.push(0x80 + EXTRA.indexOf(c));
    else return null;
  }
  return out;
}

const hex = (codes: number[], digits: number) =>
  `<${codes.map((c) => c.toString(16).padStart(digits, "0")).join("")}>`;
const units = (text: string) =>
  Array.from({ length: text.length }, (_, i) => text.charCodeAt(i));

/** An arc of an SVG path as curves. */
function arc([x0, y0]: Pt, a: number[]): number[][] {
  let [rx, ry] = a;
  const [, , turn, large, sweep, x, y] = a;
  if (!rx || !ry) return [[x0, y0, x, y, x, y]];
  const phi = (turn * Math.PI) / 180,
    cos = Math.cos(phi),
    sin = Math.sin(phi);
  const dx = (x0 - x) / 2,
    dy = (y0 - y) / 2;
  const px = cos * dx + sin * dy,
    py = cos * dy - sin * dx;
  const grow = Math.sqrt((px / rx) ** 2 + (py / ry) ** 2);
  if (grow > 1) [rx, ry] = [rx * grow, ry * grow];
  const d = (rx * py) ** 2 + (ry * px) ** 2;
  const k =
    (large === sweep ? -1 : 1) *
    Math.sqrt(Math.max(0, d ? ((rx * ry) ** 2 - d) / d : 0));
  const cx = (k * rx * py) / ry,
    cy = (-k * ry * px) / rx;
  const at = Math.atan2((py - cy) / ry, (px - cx) / rx);
  let by = Math.atan2((-py - cy) / ry, (-px - cx) / rx) - at;
  if (sweep && by < 0) by += 2 * Math.PI;
  if (!sweep && by > 0) by -= 2 * Math.PI;
  const parts = Math.max(1, Math.ceil(Math.abs(by) / (Math.PI / 2) - 1e-6));
  const step = by / parts,
    t = (4 / 3) * Math.tan(step / 4);
  const mx = (x0 + x) / 2,
    my = (y0 + y) / 2;
  const put = (ux: number, uy: number) => {
    const ex = rx * ux + cx,
      ey = ry * uy + cy;
    return [cos * ex - sin * ey + mx, sin * ex + cos * ey + my];
  };
  return Array.from({ length: parts }, (_, i) => {
    const s = at + i * step,
      e = s + step;
    return [
      ...put(Math.cos(s) - t * Math.sin(s), Math.sin(s) + t * Math.cos(s)),
      ...put(Math.cos(e) + t * Math.sin(e), Math.sin(e) - t * Math.cos(e)),
      ...put(Math.cos(e), Math.sin(e)),
    ];
  });
}

const TAKES: Record<string, number> = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  C: 6,
  Q: 4,
  A: 7,
  Z: 0,
};

/** The operators that draw an SVG path. */
export function pathOf(d: string): string {
  const out: string[] = [];
  let at: Pt = [0, 0],
    from: Pt = [0, 0];
  const line = (to: Pt) => {
    out.push(`${n(to[0])} ${n(to[1])} l`);
    at = to;
  };
  const curve = (c: number[]) => {
    out.push(`${c.map(n).join(" ")} c`);
    at = [c[4], c[5]];
  };
  for (const [, cmd, rest] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    const takes = TAKES[cmd];
    if (takes === undefined) throw new Error(`a path has ${cmd}`);
    const all = (rest.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    if (cmd === "Z") {
      out.push("h");
      at = from;
    }
    for (let i = 0; takes && i + takes <= all.length; i += takes) {
      const v = all.slice(i, i + takes);
      if (cmd === "M" && !i) {
        out.push(`${n(v[0])} ${n(v[1])} m`);
        at = from = [v[0], v[1]];
      } else if (cmd === "M" || cmd === "L") line([v[0], v[1]]);
      else if (cmd === "H") line([v[0], at[1]]);
      else if (cmd === "V") line([at[0], v[0]]);
      else if (cmd === "C") curve(v);
      else if (cmd === "Q") {
        const mid = (p: number, q: number) => p + (2 / 3) * (q - p);
        curve([
          mid(at[0], v[0]),
          mid(at[1], v[1]),
          mid(v[2], v[0]),
          mid(v[3], v[1]),
          v[2],
          v[3],
        ]);
      } else arc(at, v).forEach(curve);
    }
  }
  return out.join("\n");
}

const oval = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy} A${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;

interface Look {
  fill: string;
  stroke: string;
  width: number;
  dash: string;
  /** Of the whole, of its fill, of its line. */
  opacity: number;
  size: number;
  bold: boolean;
  anchor: string;
}
const START: Look = {
  fill: "#000000",
  stroke: "none",
  width: 1,
  dash: "none",
  opacity: 1,
  size: 16,
  bold: false,
  anchor: "start",
};

function lookOf(el: Element, up: Look): Look {
  const a = (name: string) => el.getAttribute(name);
  return {
    fill: a("fill") ?? up.fill,
    stroke: a("stroke") ?? up.stroke,
    width: Number(a("stroke-width") ?? up.width),
    dash: a("stroke-dasharray") ?? up.dash,
    opacity: up.opacity * Number(a("opacity") ?? 1),
    size: Number(a("font-size") ?? up.size),
    bold: a("font-weight") ? a("font-weight") === "700" : up.bold,
    anchor: a("text-anchor") ?? up.anchor,
  };
}

const colour = (c: string) =>
  [1, 3, 5].map((i) => n(parseInt(c.slice(i, i + 2), 16) / 255)).join(" ");
const isColour = (c: string) => /^#[0-9a-f]{6}$/i.test(c);
/** Colours as the board gives them, #rgb and hsl() included. */
let brush: CanvasRenderingContext2D | null | undefined;
function plain(c: string): string | null {
  if (c === "none" || c === "transparent") return null;
  if (isColour(c)) return c;
  brush ??= document.createElement("canvas").getContext("2d");
  if (!brush) return null;
  brush.fillStyle = "#000000";
  brush.fillStyle = c;
  const got = String(brush.fillStyle);
  return isColour(got) ? got : null;
}

async function deflate(data: Uint8Array<ArrayBuffer>) {
  const zip = new Blob([data])
    .stream()
    .pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(zip).arrayBuffer());
}

/** The file being written: its objects, by number. */
class File {
  private parts: Uint8Array[] = [];
  private at: number[] = [];
  private size = 0;
  private count = 0;

  constructor() {
    this.write("%PDF-1.7\n%âãÏÓ\n");
  }
  private write(s: string | Uint8Array) {
    const b =
      typeof s === "string"
        ? Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff)
        : s;
    this.parts.push(b);
    this.size += b.length;
  }
  reserve() {
    return ++this.count;
  }
  put(body: string, id = this.reserve()) {
    this.at[id] = this.size;
    this.write(`${id} 0 obj\n${body}\nendobj\n`);
    return id;
  }
  stream(dict: string, data: Uint8Array, id = this.reserve()) {
    this.at[id] = this.size;
    this.write(`${id} 0 obj\n<<${dict}/Length ${data.length}>>\nstream\n`);
    this.write(data);
    this.write("\nendstream\nendobj\n");
    return id;
  }
  async packed(dict: string, data: Uint8Array<ArrayBuffer>) {
    return this.stream(`${dict}/Filter/FlateDecode`, await deflate(data));
  }
  end(root: number, info: number): ArrayBuffer {
    const from = this.size;
    const rows = Array.from(
      { length: this.count },
      (_, i) => `${String(this.at[i + 1]).padStart(10, "0")} 00000 n \n`
    );
    this.write(
      `xref\n0 ${this.count + 1}\n0000000000 65535 f \n${rows.join("")}trailer\n<</Size ${this.count + 1}/Root ${root} 0 R/Info ${info} 0 R>>\nstartxref\n${from}\n%%EOF\n`
    );
    const out = new Uint8Array(this.size);
    let at = 0;
    for (const p of this.parts) {
      out.set(p, at);
      at += p.length;
    }
    return out.buffer;
  }
}

const FONT = "Helvetica, Arial, sans-serif";
/** A letter the standard fonts lack is drawn by the browser, this many times larger. */
const SHARP = 3;

class Writer {
  readonly file = new File();
  readonly images = new Map<string, Promise<{ name: string; id: number }>>();
  readonly alphas = new Map<string, string>();
  /** The letters of the text that is not seen, by their number. */
  readonly letters = new Map<string, number>();
  private readonly pen = document.createElement("canvas").getContext("2d")!;
  private seen = 0;

  /** Lets the board answer between two parts of the work. */
  async rest() {
    if (++this.seen % EVERY === 0) await new Promise((r) => setTimeout(r));
  }

  image(key: string, draw: () => Promise<HTMLCanvasElement>) {
    let got = this.images.get(key);
    if (!got) {
      const name = `I${this.images.size}`;
      got = draw().then(async (canvas) => ({
        name,
        id: await this.picture(canvas),
      }));
      this.images.set(key, got);
    }
    return got;
  }

  /** A JPEG, and beside it what shows through. */
  private async picture(canvas: HTMLCanvasElement): Promise<number> {
    const { width: w, height: h } = canvas;
    const ctx = canvas.getContext("2d")!;
    const px = ctx.getImageData(0, 0, w, h).data;
    const alpha = new Uint8Array(w * h);
    let through = false;
    for (let i = 0; i < alpha.length; i++) {
      alpha[i] = px[i * 4 + 3];
      through ||= alpha[i] < 255;
    }
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    const jpeg = await bytesOf(canvas, "image/jpeg", 0.92);
    const size = `/Type/XObject/Subtype/Image/Width ${w}/Height ${h}/BitsPerComponent 8`;
    const mask = through
      ? `/SMask ${await this.file.packed(`${size}/ColorSpace/DeviceGray`, alpha)} 0 R`
      : "";
    return this.file.stream(
      `${size}/ColorSpace/DeviceRGB/Filter/DCTDecode${mask}`,
      new Uint8Array(jpeg)
    );
  }

  private alpha(fill: number, line: number): string {
    const key = `/ca ${n(fill)}/CA ${n(line)}`;
    let name = this.alphas.get(key);
    if (!name) this.alphas.set(key, (name = `G${this.alphas.size}`));
    return `/${name} gs`;
  }

  private shape(d: string, el: Element, look: Look): string {
    const fill = plain(look.fill),
      line = plain(look.stroke);
    if (!fill && !line) return "";
    const of = (name: string) =>
      look.opacity * Number(el.getAttribute(name) ?? 1);
    const dash = look.dash === "none" ? "" : look.dash.replace(/,/g, " ");
    return [
      "q",
      this.alpha(of("fill-opacity"), of("stroke-opacity")),
      fill && `${colour(fill)} rg`,
      line && `${colour(line)} RG ${n(look.width)} w 1 J 1 j [${dash}] 0 d`,
      pathOf(d),
      fill ? (line ? "B" : "f") : "S",
      "Q",
    ]
      .filter(Boolean)
      .join("\n");
  }

  private async line(text: string, x: number, y: number, look: Look) {
    if (!text.trim()) return "";
    const { size, bold, anchor } = look;
    const fill = plain(look.fill) ?? "#000000";
    const font = (at: number) => `${bold ? 700 : 400} ${at}px ${FONT}`;
    this.pen.font = font(size);
    const w = this.pen.measureText(text).width;
    const left = x - (anchor === "middle" ? w / 2 : anchor === "end" ? w : 0);
    const place = `1 0 0 -1 ${n(left)} ${n(y)} Tm`;
    const alpha = this.alpha(look.opacity, 1);
    const own = winAnsi(text);
    if (own)
      return `q ${alpha} ${colour(fill)} rg BT /${bold ? "B" : "R"} ${n(size)} Tf ${place} ${hex(own, 2)} Tj ET Q`;
    const up = size * 1.1,
      tall = size * 1.5;
    const pic = await this.image(`${font(size)} ${fill} ${text}`, async () => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.ceil(w * SHARP));
      canvas.height = Math.ceil(tall * SHARP);
      const ctx = canvas.getContext("2d")!;
      ctx.font = font(size * SHARP);
      ctx.fillStyle = fill;
      ctx.fillText(text, 0, up * SHARP);
      return canvas;
    });
    // Not seen, but found, selected and copied.
    const codes = Array.from(text, (c) => {
      const code = this.letters.get(c) ?? this.letters.size + 1;
      this.letters.set(c, code);
      return code;
    });
    const wide = (100 * w) / (codes.length * 0.5 * size);
    return `q ${alpha} q ${n(w)} 0 0 ${n(-tall)} ${n(left)} ${n(y - up + tall)} cm /${pic.name} Do Q BT 3 Tr /U ${n(size)} Tf ${n(wide)} Tz ${place} ${hex(codes, 4)} Tj ET Q`;
  }

  async draw(el: Element, up: Look): Promise<string> {
    await this.rest();
    const look = lookOf(el, up);
    const v = (name: string) => Number(el.getAttribute(name) ?? 0);
    switch (el.localName) {
      case "svg":
      case "g": {
        const inner: string[] = [];
        for (const c of el.children) inner.push(await this.draw(c, look));
        const turn = /rotate\((\S+) (\S+) (\S+)\)/.exec(
          el.getAttribute("transform") ?? ""
        );
        if (!turn) return inner.join("\n");
        const [a, x, y] = turn.slice(1).map(Number);
        const cos = Math.cos((a * Math.PI) / 180),
          sin = Math.sin((a * Math.PI) / 180);
        const move = [x - x * cos + y * sin, y - x * sin - y * cos];
        return `q ${[cos, sin, -sin, cos, ...move].map((m) => +m.toFixed(6)).join(" ")} cm\n${inner.join("\n")}\nQ`;
      }
      case "path":
        return this.shape(el.getAttribute("d") ?? "", el, look);
      case "rect": {
        const [x, y, w, h] = [v("x"), v("y"), v("width"), v("height")];
        const r = Math.min(v("rx"), w / 2, h / 2);
        const c = `A${r} ${r} 0 0 1`;
        return this.shape(
          r
            ? `M${x + r} ${y} H${x + w - r} ${c} ${x + w} ${y + r} V${y + h - r} ${c} ${x + w - r} ${y + h} H${x + r} ${c} ${x} ${y + h - r} V${y + r} ${c} ${x + r} ${y} Z`
            : `M${x} ${y} H${x + w} V${y + h} H${x} Z`,
          el,
          look
        );
      }
      case "ellipse":
        return this.shape(oval(v("cx"), v("cy"), v("rx"), v("ry")), el, look);
      case "circle":
        return this.shape(oval(v("cx"), v("cy"), v("r"), v("r")), el, look);
      case "line":
        return this.shape(`M${v("x1")} ${v("y1")} L${v("x2")} ${v("y2")}`, el, {
          ...look,
          fill: "none",
        });
      case "polyline":
        return this.shape(`M${el.getAttribute("points")}`, el, look);
      case "text": {
        const spans = [...el.querySelectorAll("tspan")];
        const lines = (spans.length ? spans : [el]).map((s) =>
          this.line(
            s.textContent ?? "",
            Number(s.getAttribute("x")),
            Number(s.getAttribute("y")),
            look
          )
        );
        return (await Promise.all(lines)).join("\n");
      }
      case "image": {
        const src = el.getAttribute("href") ?? "";
        const pic = await this.image(src, async () => {
          const img = new Image();
          img.src = src;
          await img.decode();
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth || 1;
          canvas.height = img.naturalHeight || 1;
          canvas.getContext("2d")!.drawImage(img, 0, 0);
          return canvas;
        });
        return `q ${this.alpha(look.opacity, 1)} ${n(v("width"))} 0 0 ${n(-v("height"))} ${n(v("x"))} ${n(v("y") + v("height"))} cm /${pic.name} Do Q`;
      }
    }
    return "";
  }
}

/** Says which letter each number is, so that the text can be copied. */
function toUnicode(letters: Map<string, number>): string {
  const rows = [...letters].map(
    ([c, code]) => `${hex([code], 4)} ${hex(units(c), 4)}`
  );
  const blocks: string[] = [];
  for (let i = 0; i < rows.length; i += 100) {
    const some = rows.slice(i, i + 100);
    blocks.push(`${some.length} beginbfchar\n${some.join("\n")}\nendbfchar`);
  }
  return `/CIDInit /ProcSet findresource begin
12 dict begin
begincmap
/CMapName /Letters def
/CMapType 2 def
1 begincodespacerange
<0000> <FFFF>
endcodespacerange
${blocks.join("\n")}
endcmap
CMapName currentdict /CMap defineresource pop
end
end`;
}

export async function pdfOf(
  pages: Page[],
  title: string
): Promise<ArrayBuffer> {
  const w = new Writer();
  const { file } = w;
  const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
  const tree = file.reserve(),
    shared = file.reserve();
  const kids: number[] = [];
  for (const p of pages) {
    const k = Math.min(POINT, MAX_POINTS / Math.max(p.w, p.h));
    const root = new DOMParser().parseFromString(
      p.svg,
      "image/svg+xml"
    ).documentElement;
    const drawn = await w.draw(root, START);
    const content = await file.packed(
      "",
      ascii(
        `${n(k)} 0 0 ${n(-k)} ${n(-p.x * k)} ${n((p.y + p.h) * k)} cm\n${n(p.x)} ${n(p.y)} ${n(p.w)} ${n(p.h)} re W n\n${drawn}`
      )
    );
    kids.push(
      file.put(
        `<</Type/Page/Parent ${tree} 0 R/MediaBox[0 0 ${n(p.w * k)} ${n(p.h * k)}]/Resources ${shared} 0 R/Contents ${content} 0 R>>`
      )
    );
  }
  const font = (base: string) =>
    file.put(
      `<</Type/Font/Subtype/Type1/BaseFont/${base}/Encoding/WinAnsiEncoding>>`
    );
  const regular = font("Helvetica"),
    bold = font("Helvetica-Bold");
  const about = file.put(
    "<</Type/FontDescriptor/FontName/Unseen/Flags 4/FontBBox[0 0 500 1000]/ItalicAngle 0/Ascent 1000/Descent 0/CapHeight 1000/StemV 80>>"
  );
  const cid = file.put(
    `<</Type/Font/Subtype/CIDFontType2/BaseFont/Unseen/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor ${about} 0 R/DW 500>>`
  );
  const map = file.stream("", ascii(toUnicode(w.letters)));
  const unseen = file.put(
    `<</Type/Font/Subtype/Type0/BaseFont/Unseen/Encoding/Identity-H/DescendantFonts[${cid} 0 R]/ToUnicode ${map} 0 R>>`
  );
  const images = await Promise.all(w.images.values());
  file.put(
    `<</Font<</R ${regular} 0 R/B ${bold} 0 R/U ${unseen} 0 R>>/XObject<<${images.map((i) => `/${i.name} ${i.id} 0 R`).join("")}>>/ExtGState<<${[...w.alphas].map(([a, name]) => `/${name}<<${a}>>`).join("")}>>>>`,
    shared
  );
  file.put(
    `<</Type/Pages/Count ${kids.length}/Kids[${kids.map((k) => `${k} 0 R`).join(" ")}]>>`,
    tree
  );
  const root = file.put(`<</Type/Catalog/Pages ${tree} 0 R>>`);
  const info = file.put(`<</Title ${hex([0xfeff, ...units(title)], 4)}>>`);
  return file.end(root, info);
}
