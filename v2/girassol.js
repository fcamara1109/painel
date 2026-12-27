(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Girassol = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const ANGULO = 2.399963, LADO = 600, RAIO = 276, PASSO_MAX = 27, SEMENTES = 600, ESCALAS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
  const f1 = n => n.toFixed(1);

  function plano(valores) {
    const v = valores.map(x => x > 0 ? x : 0), max = Math.max(0, ...v), escala = ESCALAS.find(e => max / e <= SEMENTES) || max / SEMENTES;
    const quantas = v.map(x => Math.round(x / escala)), ordem = [3, 2, 1, 0].sort((a, b) => quantas[a] - quantas[b]), total = Math.max(0, ...quantas);
    return { total, escala, passo: total ? Math.min(PASSO_MAX, RAIO / Math.sqrt(total)) : 0, etapa: Array.from({ length: total }, (_, i) => ordem.find(e => quantas[e] > i)) };
  }
  const FORMA = [
    u => `<path d="M0 ${f1(-u * 1.1)}Q${f1(u * .95)} 0 0 ${f1(u * 1.1)}Q${f1(-u * .95)} 0 0 ${f1(-u * 1.1)}"/>`,
    u => `<circle r="${f1(u * .62)}" class="aro" stroke-width="${f1(u * .42)}"/>`,
    u => `<circle r="${f1(u * .82)}"/>`,
    u => [0, 72, 144, 216, 288].map(a => `<ellipse transform="rotate(${a})" cy="${f1(-u * .58)}" rx="${f1(u * .36)}" ry="${f1(u * .52)}"/>`).join('') + `<circle class="olho" r="${f1(u * .26)}"/>`,
  ];
  function desenha(valores, dicas) {
    const p = plano(valores), u = p.passo * .8, grupos = [[], [], [], []];
    p.etapa.forEach((e, i) => {
      const r = p.passo * Math.sqrt(i + .5), a = i * ANGULO;
      grupos[e].push(`<g class="semente-g" data-i="${i}" style="--i:${i}"><g transform="translate(${f1(r * Math.cos(a))} ${f1(r * Math.sin(a))}) rotate(${f1(a * 180 / Math.PI % 360 + 90)})">${FORMA[e](u)}</g></g>`);
    });
    return `<svg class="girassol" viewBox="${-LADO / 2} ${-LADO / 2} ${LADO} ${LADO}" aria-hidden="true" style="--ritmo:${p.total ? (900 / p.total).toFixed(2) : 0}ms">${grupos.map((g, e) => g.length ? `<g class="et-${e}" data-dica="${dicas[e]}">${g.join('')}</g>` : '').join('')}</svg>`;
  }

  let visto = null, nascido = null;
  function anima(svg, chave, valores) {
    const antes = visto, p = plano(valores), agora = { chave, p, assina: JSON.stringify(valores) }; visto = agora;
    if (!svg || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (Movimento.abrindo || !antes || antes.chave !== chave || !antes.p.total) nascido = null;
    if (nascido !== chave) {
      Movimento.aoVer(svg, { arma: () => svg.classList.add('nasce', 'parado'), solta: () => svg.classList.remove('nasce', 'parado'), toca: () => { nascido = chave; svg.classList.add('nasce'); svg.classList.remove('parado'); } });
      return;
    }
    if (antes.assina === agora.assina || !p.total) return;
    visto = antes;
    let armadas = null;
    const muda = () => muta(svg, antes.p, p);
    Movimento.aoVer(svg, { arma() { armadas = muda(); armadas.forEach(a => a.pause()); }, solta() { if (armadas) armadas.forEach(a => a.cancel()); }, toca() { visto = agora; if (armadas) armadas.forEach(a => a.play()); else muda(); } });
  }
  function muta(svg, antes, p) {
    const cor = getComputedStyle(svg), tons = [0, 1, 2, 3].map(e => cor.getPropertyValue('--e' + e).trim()), escala = antes.passo / p.passo;
    return [...svg.querySelectorAll('.semente-g')].map(g => {
      const i = +g.dataset.i, era = antes.etapa[i], e = p.etapa[i], op = { duration: 750, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'backwards' };
      if (era === undefined) return g.animate([{ transform: 'rotate(-70deg) scale(0)' }, { transform: 'none' }], { ...op, delay: 250 * (i - antes.total) / Math.max(1, p.total - antes.total) });
      return g.animate([{ transform: `rotate(-40deg) scale(${escala})`, color: tons[era] }, { transform: 'none', color: tons[e] }], op);
    });
  }
  return { plano, desenha, anima, forma: (e, u) => FORMA[e](u) };
});
