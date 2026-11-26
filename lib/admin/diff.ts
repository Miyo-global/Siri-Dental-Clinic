export type DiffPart = { type: "same" | "add" | "del"; text: string };

const MAX_CELLS = 4_000_000;

function push(out: DiffPart[], type: DiffPart["type"], text: string) {
  if (!text) return;
  const last = out[out.length - 1];
  if (last && last.type === type) last.text += text;
  else out.push({ type, text });
}

export function diffWords(a: string, b: string): DiffPart[] {
  const x = a.split(/(\s+)/).filter(Boolean);
  const y = b.split(/(\s+)/).filter(Boolean);
  let pre = 0;
  while (pre < x.length && pre < y.length && x[pre] === y[pre]) pre++;
  let suf = 0;
  while (suf < x.length - pre && suf < y.length - pre && x[x.length - 1 - suf] === y[y.length - 1 - suf]) suf++;
  const xs = x.slice(pre, x.length - suf);
  const ys = y.slice(pre, y.length - suf);
  const out: DiffPart[] = [];
  push(out, "same", x.slice(0, pre).join(""));
  const n = xs.length, m = ys.length;
  if (n * m > MAX_CELLS) {
    push(out, "del", xs.join(""));
    push(out, "add", ys.join(""));
  } else {
    const w = m + 1;
    const t = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--)
        t[i * w + j] = xs[i] === ys[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (xs[i] === ys[j]) { push(out, "same", xs[i]); i++; j++; }
      else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) { push(out, "del", xs[i]); i++; }
      else { push(out, "add", ys[j]); j++; }
    }
    while (i < n) push(out, "del", xs[i++]);
    while (j < m) push(out, "add", ys[j++]);
  }
  push(out, "same", x.slice(x.length - suf).join(""));
  return out;
}
