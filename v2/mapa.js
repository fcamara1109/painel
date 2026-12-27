(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Mapa = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const LARG = 420, ALT = 330, PETALAS = 8, MAX_PETALAS = 14;
  const f1 = n => n.toFixed(1);

  function cabeca(x, y, R, petalas, s) {
    const total = Math.max(3, Math.min(MAX_PETALAS, Math.ceil(petalas))), cheias = Math.min(petalas, total);
    let o = '';
    for (let i = 0; i < total; i++) {
      const c = Math.max(0, Math.min(1, cheias - i)), g = f1(360 / total * i), rx = R * Math.min(.36, 2.2 / total + .06);
      const p = (cl, q) => `<ellipse class="${cl}" transform="rotate(${g})" cy="${f1(-R * .66 * q)}" rx="${f1(rx * Math.sqrt(q))}" ry="${f1(R * .46 * q)}"/>`;
      o += (c < 1 ? p('petala-falta', 1) : '') + (c > .05 ? p('petala', c) : '');
    }
    return `<g transform="translate(${f1(x)} ${f1(y)})">${o}<circle class="miolo" r="${f1(R * .27)}"/></g>`;
  }
  function planta({ agora, antes, s, num, petalas, w = LARG, h = ALT }) {
    const x = w / 2, chao = h - 14, R = Math.min(w * .15, h * .15), y = chao - agora;
    const solo = `<path class="chao${s === 'nada' ? ' chao-vazio' : ''}" d="M${f1(w * .06)} ${chao}H${f1(w * .94)}"/>`;
    const alvo = antes ? `<path class="litoral" d="M${f1(w * .1)} ${f1(chao - antes)}H${f1(w * .9)}"/>` : '';
    if (s === 'nada') return `<svg class="ilha i-nada" viewBox="0 0 ${w} ${h}" aria-hidden="true">${solo}</svg>`;
    const folha = (k, lado) => { const fy = chao - agora * k, L = Math.min(R * 1.25, agora * .42) * lado; return `<path class="folha" d="M${x} ${f1(fy)}q${f1(L * .75)} ${f1(-Math.abs(L) * .12)} ${f1(L)} ${f1(-Math.abs(L) * .8)}q${f1(-L * .9)} ${f1(Math.abs(L) * .05)} ${f1(-L)} ${f1(Math.abs(L) * .8)}"/>`; };
    const corpo = agora ? `<path class="haste" d="M${x} ${chao}Q${f1(x + R * .3)} ${f1((chao + y) / 2)} ${x} ${f1(y)}"/>${agora > R * 1.6 ? folha(.18, 1) : ''}${agora > R * 3 ? folha(.42, -1) : ''}${cabeca(x, y, R, petalas == null ? PETALAS : petalas, s)}` : `<circle class="semente" cx="${x}" cy="${chao}" r="${f1(R * .22)}"/>`;
    return `<svg class="ilha i-${s}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${solo}${alvo}${corpo}${num == null || num === '' ? '' : `<text class="cota" x="${x}" y="${f1(Math.max(34, y - R - 14))}" text-anchor="middle">${num}</text>`}</svg>`;
  }

  function arquipelago(itens, opc = {}) {
    const w = opc.w || LARG, h = opc.h || ALT, max = Math.max(opc.min || 0, ...itens.flatMap(i => [i.agora || 0, i.antes || 0])) || 1;
    const temNumero = itens.some(i => i.num != null && i.num !== ''), cabe = h - 14 - Math.min(w * .15, h * .15) - (temNumero ? 52 : 6), piso = Math.min(w * .15, h * .15) * 1.25;
    const altura = v => v > 0 ? piso + (cabe - piso) * v / max : 0;
    return itens.map(it => planta({ ...it, w, h, agora: altura(it.agora), antes: altura(it.antes) }));
  }

  const CHAVE = {
    terra: '<svg viewBox="0 0 34 16" aria-hidden="true"><path class="haste" d="M17 15V2"/></svg>',
    ganha: '<svg viewBox="0 0 34 16" class="i-melhorou" aria-hidden="true"><circle class="petala" cx="17" cy="8" r="7"/></svg>',
    perdida: '<svg viewBox="0 0 34 16" class="i-piorou" aria-hidden="true"><circle class="petala" cx="17" cy="8" r="7"/></svg>',
    petala: '<svg viewBox="0 0 34 16" aria-hidden="true"><ellipse class="petala" cx="17" cy="8" rx="5" ry="7"/></svg>',
    esperado: '<svg viewBox="0 0 34 16" aria-hidden="true"><path class="litoral" d="M1 8H33"/></svg>',
  };
  const legenda = pares => `<ul class="legenda">${pares.map(([k, t]) => `<li>${CHAVE[k] || ''}${t}</li>`).join('')}</ul>`;
  const moldura = (dentro, cl = '') => `<div class="carta ${cl}"><div class="mapa">${dentro}</div></div>`;

  return { planta, arquipelago, legenda, moldura, definicoes: '' };
});
