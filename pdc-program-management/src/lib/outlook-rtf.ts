// MS-OXRTFEX: preserve the image-only HTML and mark each inline attachment
// in the same order for readers that use the RTF representation.
export function imageReportRtf(html: string) {
  const body = html.split(/(<img\b[^>]*>)/i).map((part, index) => {
    const escaped = part.replace(/[\\{}]/g, "\\$&").replace(/[^\x20-\x7e]/g, ch =>
      "\\u" + (ch.charCodeAt(0) << 16 >> 16) + "?");
    const image = index % 2 ? "\\htmlrtf\\pard\\qc\\sa0\\sb0\\plain\\f0\\objattph  \\par\\htmlrtf0 " : "";
    return "{\\*\\htmltag0 " + escaped + "}" + image;
  }).join("");
  const rtf = "{\\rtf1\\ansi\\ansicpg1252\\deff0\\fromhtml1{\\fonttbl{\\f0\\fswiss Arial;}}\\uc1" + body + "}";
  return compressRtf(new TextEncoder().encode(rtf));
}

// MS-OXRTFCP LZFu. Only reference bytes already emitted, starting after
// the 207-byte predefined dictionary prefix in the 4096-byte ring.
function compressRtf(raw: Uint8Array) {
  const last = new Int32Array(65536).fill(-1);
  const payload: number[] = [];
  const key = (i: number) => raw[i] << 8 | raw[i + 1];
  let pos = 0;
  groups: while (true) {
    const flags = payload.length;
    payload.push(0);
    for (let bit = 1; bit <= 128; bit <<= 1) {
      const end = pos === raw.length;
      const prev = end ? pos : last[key(pos)];
      let length = 0;
      if (prev >= 0 && pos - prev < 4096) {
        const limit = Math.min(17, pos - prev, raw.length - pos);
        while (length < limit && raw[prev + length] === raw[pos + length]) length++;
      }
      if (end || length >= 2) {
        payload[flags] |= bit;
        // Referencing the current write cursor terminates the stream.
        const ref = ((207 + prev) & 4095) << 4 | (end ? 0 : length - 2);
        payload.push(ref >> 8, ref & 255);
      } else {
        payload.push(raw[pos]);
      }
      if (end) break groups;
      const next = pos + Math.max(1, length);
      for (; pos < next; pos++) last[key(pos)] = pos;
    }
  }
  let crc = 0;
  for (const byte of payload) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  const bytes = new Uint8Array(16 + payload.length);
  const header = new DataView(bytes.buffer);
  header.setUint32(0, bytes.length - 4, true);
  header.setUint32(4, raw.length, true);
  header.setUint32(8, 0x75465a4c, true);
  header.setUint32(12, crc, true);
  bytes.set(payload, 16);
  return bytes;
}
