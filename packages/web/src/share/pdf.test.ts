import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_WIDTH, pdfString, writePdf, type PdfPage } from './pdf.ts';

/** Not real pictures: bytes that would trip a careless reader or writer. */
const page = (width: number, height: number, tail = 'endstream endobj xref'): PdfPage => ({
  jpeg: new Uint8Array([0xff, 0xd8, 0x00, 0x0a, 0x0d, 0x80, 0xfe, ...Buffer.from(tail), 0xff, 0xd9]),
  width,
  height,
});

interface Read {
  text: string;
  /** object number → its dictionary, and its stream when it has one */
  objects: Map<number, { dict: string; stream?: Buffer }>;
  trailer: string;
}

/** Reads a file the way a viewer does: from the end, through the cross-reference table, by offset. */
function read(file: Uint8Array): Read {
  const bytes = Buffer.from(file);
  // one character a byte, so string and byte offsets are the same
  const text = bytes.toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.endsWith('%%EOF\n'));
  const xref = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(text)![1]);
  assert.equal(text.slice(xref, xref + 5), 'xref\n');
  const [, first, count] = /^xref\n(\d+) (\d+)\n/.exec(text.slice(xref))!;
  assert.equal(first, '0');
  const table = xref + `xref\n0 ${count}\n`.length;
  const objects: Read['objects'] = new Map();
  for (let n = 0; n < Number(count); n++) {
    const entry = text.slice(table + n * 20, table + n * 20 + 20);
    if (n === 0) {
      assert.equal(entry, '0000000000 65535 f \n');
      continue;
    }
    assert.match(entry, /^\d{10} 00000 n \n$/);
    const at = Number(entry.slice(0, 10));
    const head = `${n} 0 obj\n`;
    assert.equal(text.slice(at, at + head.length), head, `object ${n} is where the table says`);
    const dict = text.slice(at + head.length, text.indexOf('\n', at + head.length));
    const after = at + head.length + dict.length + 1;
    const length = /\/Length (\d+)/.exec(dict);
    if (length) {
      const start = after + 'stream\n'.length;
      const end = start + Number(length[1]);
      assert.equal(text.slice(after, start), 'stream\n');
      assert.equal(text.slice(end, end + 18), '\nendstream\nendobj\n');
      objects.set(n, { dict, stream: bytes.subarray(start, end) });
    } else {
      assert.equal(text.slice(after, after + 7), 'endobj\n');
      objects.set(n, { dict });
    }
  }
  const trailer = text.slice(table + Number(count) * 20, text.lastIndexOf('startxref'));
  assert.match(trailer, new RegExp(`^trailer\\n<< /Size ${count} `));
  return { text, objects, trailer };
}

const ref = (dict: string, name: string) => Number(new RegExp(`/${name} (\\d+) 0 R`).exec(dict)![1]);

test('one page a picture, in order, each filled by it and in its shape', () => {
  const pages = [page(2160, 2700, 'one'), page(2160, 2700, 'two'), page(2000, 2000), page(2560, 1600)];
  const { objects, trailer } = read(writePdf(pages, { title: 'T' }));
  const tree = objects.get(ref(objects.get(ref(trailer, 'Root'))!.dict, 'Pages'))!.dict;
  assert.match(tree, /\/Count 4 /);
  const kids = [.../(?<=\/Kids \[)[^\]]*/.exec(tree)![0].matchAll(/(\d+) 0 R/g)].map((m) => Number(m[1]));
  assert.equal(kids.length, 4);
  assert.equal(new Set(kids).size, 4);
  const heights = [1350, 1350, 1080, 675];
  kids.forEach((kid, i) => {
    const { dict } = objects.get(kid)!;
    assert.match(dict, /\/Type \/Page /);
    assert.ok(dict.includes(`/MediaBox [0 0 ${PAGE_WIDTH} ${heights[i]}]`), dict);
    const drawn = objects.get(ref(dict, 'Contents'))!.stream!.toString();
    assert.equal(drawn, `q ${PAGE_WIDTH} 0 0 ${heights[i]} 0 0 cm /Slide Do Q`);
    const image = objects.get(ref(dict, 'Slide'))!;
    assert.ok(image.dict.includes(`/Width ${pages[i].width} /Height ${pages[i].height} `));
    assert.match(image.dict, /\/Filter \/DCTDecode/);
    assert.deepEqual(new Uint8Array(image.stream!), pages[i].jpeg, 'the picture is untouched');
  });
});

test('the title and the author, and nothing else about the file', () => {
  const { objects, trailer, text } = read(writePdf([page(2160, 2700)], { title: 'GitHub Wrapped 2026', author: '@octocat' }));
  assert.equal(objects.get(ref(trailer, 'Info'))!.dict, '<< /Title (GitHub Wrapped 2026) /Author (@octocat) >>');
  assert.ok(!/Producer|Creator|CreationDate|ModDate|Metadata/.test(text));
  const unsigned = read(writePdf([page(2160, 2700)], { title: 'GitHub Wrapped 2026' }));
  assert.equal(unsigned.objects.get(ref(unsigned.trailer, 'Info'))!.dict, '<< /Title (GitHub Wrapped 2026) >>');
});

test('text: brackets and backslashes escaped, anything past ASCII as UTF-16', () => {
  assert.equal(pdfString('a (b) \\ c'), '(a \\(b\\) \\\\ c)');
  assert.equal(pdfString('2025–26'), '<FEFF0032003000320035201300320036>');
  assert.equal(pdfString('🚀'), '<FEFFD83DDE80>');
});
