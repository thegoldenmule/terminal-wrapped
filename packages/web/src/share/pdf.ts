/**
 * The smallest PDF that is a slideshow: one JPEG a page, filling it. Nothing else goes in the file
 * but a title and an author; no dates, no producer. Pure (runs under node --test).
 */

export interface PdfPage {
  /** a baseline or progressive RGB JPEG, embedded as it is */
  jpeg: Uint8Array;
  /** its size in pixels */
  width: number;
  height: number;
}

export interface PdfInfo {
  title: string;
  author?: string;
}

/** Every page is this wide, in points; its height follows from the picture. */
export const PAGE_WIDTH = 1080;

/** A PDF string: plain ASCII as it is, anything else as UTF-16 with its byte order mark. */
export function pdfString(s: string): string {
  if (/^[\x20-\x7e]*$/.test(s)) return `(${s.replace(/[\\()]/g, '\\$&')})`;
  let hex = 'FEFF';
  for (let i = 0; i < s.length; i++) hex += s.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase();
  return `<${hex}>`;
}

export function writePdf(pages: readonly PdfPage[], info: PdfInfo): Uint8Array<ArrayBuffer> {
  const ascii = new TextEncoder();
  const parts: Uint8Array[] = [];
  let length = 0;
  const put = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? ascii.encode(part) : part;
    parts.push(bytes);
    length += bytes.length;
  };

  /** where each object starts; object n is at [n - 1] */
  const offsets: number[] = [];
  const object = (dict: string, stream?: string | Uint8Array) => {
    offsets.push(length);
    put(`${offsets.length} 0 obj\n${dict}\n`);
    if (stream !== undefined) {
      put('stream\n');
      put(stream);
      put('\nendstream\n');
    }
    put('endobj\n');
  };

  // 1 catalog, 2 page tree, 3 info, then three to a page: the page, what it draws, the picture
  const pageAt = (i: number) => 4 + i * 3;
  // the comment's high bytes tell whoever moves the file that it is binary
  put('%PDF-1.4\n%');
  put(new Uint8Array([0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${pageAt(i)} 0 R`).join(' ')}] >>`);
  object(`<< /Title ${pdfString(info.title)}${info.author ? ` /Author ${pdfString(info.author)}` : ''} >>`);
  pages.forEach(({ jpeg, width, height }, i) => {
    const h = Number(((PAGE_WIDTH * height) / width).toFixed(2));
    const n = pageAt(i);
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${h}] /Resources << /XObject << /Slide ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    const draw = `q ${PAGE_WIDTH} 0 0 ${h} 0 0 cm /Slide Do Q`;
    object(`<< /Length ${draw.length} >>`, draw);
    object(
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`,
      jpeg,
    );
  });

  const xref = length;
  // every entry is exactly 20 bytes, the space before the newline included
  put(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  put(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const file = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    file.set(part, at);
    at += part.length;
  }
  return file;
}
