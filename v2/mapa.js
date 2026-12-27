(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Mapa = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const LARG = 420, ALT = 330, MARGEM = 6, VOLTA = Math.PI * 2;
  const AGUAS = [30, 19, 9];

  function sorte(txt) {
    let h = 0x811c9dc5;
    for (const c of txt) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => { h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^= h >>> 16) >>> 0) / 2 ** 32; };
  }
  function costa(chave) {
    const r = sorte(chave), ondas = [2, 3, 4, 5, 7, 9, 13].map(k => [k, (r() * .5 + .5) * .3 / Math.pow(k, .82), r() * VOLTA]);
    const area = 1 + ondas.reduce((s, [, am]) => s + am * am / 2, 0);
    return a => Math.max(.25, 1 + ondas.reduce((s, [k, am, f]) => s + am * Math.sin(k * a + f), 0)) / Math.sqrt(area);
  }
  function pontos(fn, cx, cy, R, folga = 0, n = 120) {
    return Array.from({ length: n }, (_, i) => { const a = i / n * VOLTA, q = R * fn(a) + folga; return [cx + Math.cos(a) * q * 1.12, cy + Math.sin(a) * q * .893]; });
  }
  function contorno(fn, cx, cy, R, folga = 0, n = 120) {
    return 'M' + pontos(fn, cx, cy, R, folga, n).map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L') + 'Z';
  }
  const DEFS = '<defs><pattern id="hachura" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="hach-f" width="7" height="7"/><path class="hach-t" d="M0 0V7"/></pattern></defs>';
  const definicoes = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${DEFS}</svg>`;

  function ilha({ id, agora, antes, s, num, w = LARG, h = ALT }) {
    const fn = costa(id), x = w / 2, y = h / 2, maior = Math.max(agora, antes || 0, 8);
    const terra = contorno(fn, x, y, agora), velho = antes ? contorno(fn, x, y, antes) : '';
    const mar = AGUAS.map((k, i) => `<path class="prof p${i}" d="${contorno(fn, x, y, maior, k)}"/>`).join('');
    const nivel = agora > 34 ? [.74, .5].map(k => `<path class="nivel" d="${contorno(fn, x, y, agora * k)}"/>`).join('') : '';
    const dentro = agora >= 26;
    const ty = dentro ? y + 12 : y - maior * .9 - 18 < 40 ? h - 12 : y - maior * .9 - 18;
    return `<svg class="ilha i-${s}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${mar}${s === 'piorou' && velho ? `<path class="perdida" d="${velho}"/>` : ''}${agora ? `<path class="terra" d="${terra}"/>` : ''}${s === 'melhorou' && velho ? `<path class="ganha" fill-rule="evenodd" d="${terra}${velho}"/>` : ''}${nivel}${velho ? `<path class="litoral" d="${velho}"/>` : ''}<text class="cota" x="${x}" y="${ty.toFixed(0)}" text-anchor="middle">${num}</text></svg>`;
  }

  function arquipelago(itens, opc = {}) {
    const w = opc.w || LARG, h = opc.h || ALT, max = Math.max(opc.min || 0, ...itens.flatMap(i => [i.agora || 0, i.antes || 0])) || 1;
    let R = Infinity;
    for (const it of itens) {
      const f = Math.sqrt(Math.max(it.agora || 0, it.antes || 0) / max);
      if (!f) continue;
      const p = pontos(costa(it.id), 0, 0, 1), lx = Math.max(...p.map(q => Math.abs(q[0]))), ly = Math.max(...p.map(q => Math.abs(q[1])));
      R = Math.min(R, (w / 2 - MARGEM - AGUAS[0] * 1.12) / (lx * f), (h / 2 - MARGEM - AGUAS[0]) / (ly * f));
    }
    if (!Number.isFinite(R)) R = 60;
    R = Math.min(R, (h / 2 - MARGEM - AGUAS[0]) * 1.15);
    const raio = v => v > 0 ? Math.max(5, R * Math.sqrt(v / max)) : 0;
    return itens.map(it => ilha({ ...it, w, h, agora: raio(it.agora), antes: raio(it.antes) }));
  }

  const CHAVE = {
    terra: '<svg viewBox="0 0 34 16" aria-hidden="true"><rect class="terra" x="1" y="1" width="32" height="14"/></svg>',
    ganha: '<svg viewBox="0 0 34 16" aria-hidden="true"><rect class="ganha" width="34" height="16"/></svg>',
    perdida: '<svg viewBox="0 0 34 16" aria-hidden="true"><rect class="perdida" width="34" height="16"/></svg>',
    esperado: '<svg viewBox="0 0 34 16" aria-hidden="true"><path class="litoral" d="M1 8H33"/></svg>',
  };
  const legenda = pares => `<ul class="legenda">${pares.map(([k, t]) => `<li>${CHAVE[k] || ''}${t}</li>`).join('')}</ul>`;
  const moldura = (dentro, cl = '') => `<div class="carta ${cl}"><div class="mapa">${dentro}</div></div>`;

  return { sorte, costa, contorno, pontos, ilha, arquipelago, legenda, moldura, definicoes, DEFS };
});
