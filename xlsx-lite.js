// Leitura e escrita simples de planilhas (CSV e XLSX) sem bibliotecas externas.
(function () {
  const td = new TextDecoder(), te = new TextEncoder();

  // ---------- CSV ----------
  function parseCSV(text) {
    text = text.replace(/^﻿/, '');
    const sep = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(f); f = ''; }
      else if (c === '\n') { row.push(f.replace(/\r$/, '')); rows.push(row); row = []; f = ''; }
      else f += c;
    }
    if (f || row.length) { row.push(f.replace(/\r$/, '')); rows.push(row); }
    return rows.filter(r => r.some(x => x !== ''));
  }
  function toCSV(rows) {
    return rows.map(r => r.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n'); // igual ao modelo do sistema: CRLF, sem quebra no final
  }

  // ---------- ZIP ----------
  const u16 = (b, o) => b[o] | b[o + 1] << 8, u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
  async function inflate(data) {
    const ds = new DecompressionStream('deflate-raw');
    return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(ds)).arrayBuffer());
  }
  async function unzip(buf) {
    const b = new Uint8Array(buf), files = {};
    let e = b.length - 22; while (e >= 0 && u32(b, e) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Arquivo XLSX inválido');
    let p = u32(b, e + 16); const n = u16(b, e + 10);
    for (let i = 0; i < n; i++) {
      const method = u16(b, p + 10), csize = u32(b, p + 20), nl = u16(b, p + 28), xl = u16(b, p + 30), cl = u16(b, p + 32), lo = u32(b, p + 42);
      const name = td.decode(b.subarray(p + 46, p + 46 + nl));
      const ds = lo + 30 + u16(b, lo + 26) + u16(b, lo + 28);
      const raw = b.subarray(ds, ds + csize);
      files[name] = method === 0 ? raw : method === 8 ? raw : null; files[name + '#m'] = method;
      p += 46 + nl + xl + cl;
    }
    return { async text(name) { const d = files[name]; if (!d) return null; return td.decode(files[name + '#m'] === 8 ? await inflate(d) : d); } };
  }
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = d => { let c = 0xFFFFFFFF; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(entries) { // [{name, data:Uint8Array}] sem compressão
    const parts = [], cd = []; let off = 0;
    const w16 = v => [v & 255, v >> 8 & 255], w32 = v => [v & 255, v >> 8 & 255, v >> 16 & 255, v >>> 24 & 255];
    for (const { name, data } of entries) {
      const nm = te.encode(name), c = crc32(data);
      const lh = new Uint8Array([...w32(0x04034b50), ...w16(20), ...w16(0x0800), ...w16(0), ...w16(0), ...w16(0x21), ...w32(c), ...w32(data.length), ...w32(data.length), ...w16(nm.length), ...w16(0)]);
      parts.push(lh, nm, data);
      cd.push(new Uint8Array([...w32(0x02014b50), ...w16(20), ...w16(20), ...w16(0x0800), ...w16(0), ...w16(0), ...w16(0x21), ...w32(c), ...w32(data.length), ...w32(data.length), ...w16(nm.length), ...w16(0), ...w16(0), ...w16(0), ...w16(0), ...w32(0), ...w32(off)]), nm);
      off += lh.length + nm.length + data.length;
    }
    const cdl = cd.reduce((s, x) => s + x.length, 0);
    const end = new Uint8Array([...w32(0x06054b50), ...w16(0), ...w16(0), ...w16(entries.length), ...w16(entries.length), ...w32(cdl), ...w32(off), ...w16(0)]);
    return new Blob([...parts, ...cd, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  // ---------- XLSX ----------
  // lê todas as abas: [{nome, rows}]
  async function abasXLSX(buf) {
    const z = await unzip(buf), dp = new DOMParser(), xml = async n => { const t = await z.text(n); return t && dp.parseFromString(t, 'application/xml'); };
    const wb = await xml('xl/workbook.xml'), rel = await xml('xl/_rels/workbook.xml.rels'), out = [];
    if (!wb || !rel) throw new Error('Planilha não encontrada no arquivo');
    const alvo = {}; for (const r of rel.getElementsByTagName('Relationship')) alvo[r.getAttribute('Id')] = r.getAttribute('Target').replace(/^\/?(xl\/)?/, 'xl/');
    for (const s of wb.getElementsByTagName('sheet')) { const f = alvo[s.getAttribute('r:id')]; if (f && await z.text(f)) out.push({ nome: s.getAttribute('name'), rows: await parseXLSX(buf, f) }); }
    return out;
  }
  async function parseXLSX(buf, folha = 'xl/worksheets/sheet1.xml') {
    const z = await unzip(buf), dp = new DOMParser();
    const ssx = await z.text('xl/sharedStrings.xml'), ss = [];
    if (ssx) for (const si of dp.parseFromString(ssx, 'application/xml').getElementsByTagName('si')) ss.push([...si.getElementsByTagName('t')].map(t => t.textContent).join(''));
    const sx = await z.text(folha);
    if (!sx) throw new Error('Planilha não encontrada no arquivo');
    const rows = [];
    for (const r of dp.parseFromString(sx, 'application/xml').getElementsByTagName('row')) {
      const row = [];
      for (const c of r.getElementsByTagName('c')) {
        const col = c.getAttribute('r').replace(/\d+/g, '').split('').reduce((s, ch) => s * 26 + ch.charCodeAt(0) - 64, 0) - 1;
        const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0];
        row[col] = t === 'inlineStr' ? [...c.getElementsByTagName('t')].map(x => x.textContent).join('') : !v ? '' : t === 's' ? ss[+v.textContent] : v.textContent;
      }
      rows.push(Array.from(row, x => x ?? ''));
    }
    return rows.filter(r => r.some(x => x !== ''));
  }
  // fmt (opcional): {larguras: [por coluna], estilos: [por linha: 0 normal, 1 título, 2 cabeçalho, 3 verde, 4 com borda,
  // 5 cabeçalho azul, 6 texto azul, 7 texto vermelho, 8 amarelo com borda ao centro; ou uma lista, por célula], alturas: [por linha]}
  function toXLSX(rows, numericCols = [], fmt) {
    const x = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const col = i => String.fromCharCode(65 + i);
    const sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      (fmt ? '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><cols>' + fmt.larguras.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>' : '') + '<sheetData>' +
      rows.map((r, ri) => `<row r="${ri + 1}"${fmt && fmt.alturas && fmt.alturas[ri] ? ` ht="${fmt.alturas[ri]}" customHeight="1"` : ''}>` + r.map((v, ci) => {
        const ref = col(ci) + (ri + 1);
        if (ri > 0 && numericCols.includes(ci) && v !== '' && v != null && !isNaN(Number(v))) return `<c r="${ref}"><v>${Number(v)}</v></c>`;
        const es = fmt && [].concat(fmt.estilos[ri]), s = es && (es.length > 1 ? es[ci] : es[0]);
        return `<c r="${ref}"${s ? ` s="${s}"` : ''} t="inlineStr"><is><t>${x(v ?? '')}</t></is></c>`;
      }).join('') + '</row>').join('') + '</sheetData>' +
      (fmt ? '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/>' : '') + '</worksheet>';
    const pre = c => `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/></patternFill></fill>`, fo = c => `<font><b/><sz val="11"/><color rgb="${c}"/><name val="Calibri"/></font>`, xf = (fo, fi, bo, meio) => `<xf numFmtId="0" fontId="${fo}" fillId="${fi}" borderId="${bo}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment${meio ? ' horizontal="center"' : ''} vertical="center"${bo ? ' wrapText="1"' : ''}/></xf>`;
    const lado = ['left', 'right', 'top', 'bottom'].map(l => `<${l} style="thin"><color rgb="FF808080"/></${l}>`).join('');
    const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font>' + fo('FFFFFFFF') + fo('FF0000FF') + fo('FFC00000') + '</fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' + pre('FFD9E1F2') + pre('FF92D050') + pre('FF5B9BD5') + pre('FFFFE699') +
      '</fills><borders count="2"><border/><border>' + lado + '</border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="9"><xf xfId="0"/>' + xf(1, 0, 0) + xf(1, 2, 1) + xf(0, 3, 1) + xf(0, 0, 1) + xf(2, 4, 1, 1) + xf(3, 0, 0, 1) + xf(4, 0, 0, 1) + xf(0, 5, 1, 1) + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    const f = s => te.encode(s);
    return zip([
      { name: '[Content_Types].xml', data: f('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' + (fmt ? '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' : '') + '</Types>') },
      { name: '_rels/.rels', data: f('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') },
      { name: 'xl/workbook.xml', data: f('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Planilha1" sheetId="1" r:id="rId1"/></sheets></workbook>') },
      { name: 'xl/_rels/workbook.xml.rels', data: f('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' + (fmt ? '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' : '') + '</Relationships>') },
      ...(fmt ? [{ name: 'xl/styles.xml', data: f(styles) }] : []),
      { name: 'xl/worksheets/sheet1.xml', data: f(sheet) }
    ]);
  }

  async function readFile(file) {
    if (/\.xlsx$/i.test(file.name)) return parseXLSX(await file.arrayBuffer());
    const buf = await file.arrayBuffer();
    let txt = new TextDecoder('utf-8').decode(buf);
    if (txt.includes('\uFFFD')) txt = new TextDecoder('windows-1252').decode(buf); // .txt/.csv salvo pelo Excel (ANSI)
    return parseCSV(txt);
  }

  window.XL = { parseCSV, toCSV, parseXLSX, abasXLSX, toXLSX, readFile, zip };
})();
