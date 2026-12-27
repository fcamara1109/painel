(function () {
  'use strict';
  const CHEGA = 'cubic-bezier(.16,1,.3,1)', CRESCE = 'cubic-bezier(.45,0,.15,1)', FOLGA = 160;
  const calmo = matchMedia('(prefers-reduced-motion: reduce)');
  const pode = () => !calmo.matches && 'IntersectionObserver' in window && typeof Element.prototype.animate === 'function';
  let vistos = new Set(), cenas = new Map(), perto = null, dentro = null, abrindo = false, troca = null;

  const anima = (el, quadros, duration, delay = 0, easing = CHEGA) => el.animate(quadros, { duration, delay, easing, fill: 'backwards' });
  const cada = (raiz, seletor, f) => [...raiz.querySelectorAll(seletor)].map(f).flat();
  const sobe = (el, espera = 0) => anima(el, [{ clipPath: 'inset(-10% -10% 110% -10%)', transform: 'translateY(120%)' }, { clipPath: 'inset(-10%)', transform: 'none' }], 700, espera);
  const corre = (el, duration, espera = 0, easing = CRESCE) => anima(el, [{ clipPath: 'inset(-2px 100% -2px -2px)' }, { clipPath: 'inset(-2px)' }], duration, espera, easing);
  const brota = (el, espera = 0) => anima(el, [{ scale: '0' }, { scale: '1' }], 480, espera);

  function traca(el, duration, espera, easing) {
    const l = el.getTotalLength();
    return anima(el, [{ strokeDasharray: `${l} ${l}`, strokeDashoffset: l }, { strokeDasharray: `${l} ${l}`, strokeDashoffset: 0 }], duration, espera, easing);
  }
  function planta(svg, espera = 0) {
    const [, , w, h] = svg.getAttribute('viewBox').split(' ').map(Number), meio = `${w / 2}px 0px`, haste = svg.querySelector('.haste'), miolo = svg.querySelector('.miolo');
    const deitado = (s, quando) => cada(svg, s, e => anima(e, [{ scale: '0 1', transformOrigin: meio }, { scale: '1 1', transformOrigin: meio }], 600, espera + quando));
    const partes = [...deitado('.chao', 0), ...deitado('.litoral', 180), ...cada(svg, '.semente', e => anima(e, [{ translate: '0 -90px', scale: '0' }, { scale: '1', offset: .35 }, { translate: '0 0', scale: '1' }], 620, espera + 160, 'cubic-bezier(.5,0,.9,.6)'))];
    if (!haste || svg.classList.contains('i-espera')) return partes;
    const alto = haste.getTotalLength(), sobeEm = 460 + 1000 * alto / h, abre = espera + 120 + sobeEm * .8;
    partes.push(traca(haste, sobeEm, espera + 120, CRESCE), anima(miolo.parentNode, [{ translate: `0 ${alto}px` }, { translate: '0 0' }], sobeEm, espera + 120, CRESCE), anima(miolo, [{ scale: '.35' }, { scale: '1' }], 520, abre));
    cada(svg, '.folha', (e, i) => { const [, x, y] = e.getAttribute('d').match(/^M([\d.]+) ([\d.]+)/), pe = `${x}px ${y}px`; partes.push(anima(e, [{ scale: '0', rotate: `${i % 2 ? 50 : -50}deg`, transformOrigin: pe }, { scale: '1', rotate: '0deg', transformOrigin: pe }], 640, espera + 120 + sobeEm * (.4 + .22 * i))); });
    cada(svg, '.petala,.petala-falta', (e, i) => { partes.push(anima(e, [{ scale: '0', rotate: '-70deg' }, { scale: '1', rotate: '0deg' }], 620, abre + i * 55)); });
    cada(svg, '.cota', e => { partes.push(anima(e, [{ opacity: 0, translate: '0 16px' }, { opacity: 1, translate: '0 0' }], 420, abre + 160)); });
    partes.push(vento(svg, abre + 200));
    return partes;
  }
  const vento = (svg, espera = 0) => {
    const origem = '50% 96%', q = (g, offset) => ({ transform: `skewX(${g}deg)`, transformOrigin: origem, offset });
    return anima(svg, [q(0, 0), q(-5, .22), q(3, .5), q(-1.4, .76), q(0, 1)], 1500, espera, 'ease-in-out');
  };
  function dias(rota, espera) {
    const mar = rota.querySelector('.ct-mar'), terra = mar.querySelector('.ct-terra'), perda = mar.querySelector('.ct-perda'), fala = mar.querySelector('.ct-dias');
    const x = parseFloat(fala.style.getPropertyValue('--x')), ate = parseFloat(terra.style.width), total = 420 + 13 * x, corte = total * ate / Math.max(x, ate, 1), px = mar.clientWidth * x / 100;
    return [
      corre(terra, corte, espera, perda ? 'linear' : CHEGA),
      ...(perda ? [corre(perda, total - corte + 260, espera + corte, 'cubic-bezier(.2,.6,.3,1)')] : []),
      anima(fala, perda ? [{ transform: `translateX(${-px}px)`, easing: 'linear', offset: 0 }, { transform: `translateX(${-px * (1 - ate / x)}px)`, easing: 'cubic-bezier(.2,.6,.3,1)', offset: corte / (total + 260) }, { transform: 'none', offset: 1 }] : [{ transform: `translateX(${-px}px)` }, { transform: 'none' }], perda ? total + 260 : corte, espera, perda ? 'linear' : CHEGA),
    ];
  }
  const quadros = (raiz, espera) => [
    ...cada(raiz, '.cm-ar>i,.cm-monta>i', (e, i) => anima(e, [{ scale: '0', rotate: '-135deg', borderRadius: '50%' }, { scale: '1', rotate: '0deg', borderRadius: '50%', offset: .6 }, { scale: '1', rotate: '0deg', borderRadius: '0' }], 760, espera + i * 60)),
    ...cada(raiz, '.cm-trava>i', e => anima(e, [0, -7, 7, -5, 5, -2, 0].map(x => ({ translate: `${x}px 0` })), 620, espera + 420, 'ease-out')),
  ];

  const CENAS = [
    ['.lugar', (el, n) => [...cada(el, '.ilha', e => planta(e, n * 110)), ...cada(el, '.cm-par strong,.taxa strong', (e, i) => sobe(e, n * 110 + 380 + i * 90))]],
    ['.marcos li', (el, n) => cada(el, '.ilha', e => planta(e, n * 260))],
    ['.meses li', (el, n) => [...cada(el, '.ilha', e => planta(e, n * 80)), ...cada(el, 'strong', e => sobe(e, n * 80 + 300))]],
    ['.cm-marco', (el, n) => cada(el, '.cm-sim', (e, i) => brota(e, 700 + n * 110 + i * 130))],
    ['.cac', el => cada(el, 'strong', e => sobe(e))],
    ['.total', el => cada(el, 'strong', e => sobe(e, 120))],
    ['.quatro li', (el, n) => [...cada(el, 'svg', e => anima(e, [{ scale: '0', rotate: '-200deg' }, { scale: '1', rotate: '0deg' }], 800, 220 + n * 110)), ...cada(el, 'b', e => sobe(e, 260 + n * 110))]],
    ['.dois', el => cada(el, 'strong', (e, i) => sobe(e, i * 160))],
    ['.etapas li', (el, n) => cada(el, 'b', e => sobe(e, n * 120))],
    ['.faixas', el => { let t = 0; return cada(el, 'i', e => { const d = 160 + 9 * (parseFloat(e.style.width) || 0), a = corre(e, d, t, 'linear'); t += d; return a; }); }],
    ['.curva', el => [...cada(el, '.traco', e => traca(e, 1500, 100, 'linear')), ...cada(el, 'circle', (e, i, l) => { const c = `${e.getAttribute('cx')}px ${e.getAttribute('cy')}px`; return anima(e, [{ scale: '0', transformOrigin: c }, { scale: '1', transformOrigin: c }], 420, 100 + 1500 * i / Math.max(1, l.length - 1)); })]],
    ['.ct-eixo', el => cada(el, '.ct-boia svg', e => anima(e, [0, -11, 8, -6, 4, 0].map((g, i) => ({ transform: `translateY(${i % 2 ? -4 : 0}px) rotate(${g}deg)` })), 2600, 0, 'ease-in-out'))],
    ['.ct-rotas>li', (el, n) => dias(el, n * 110)],
    ['.ct-carta>li', (el, n) => cada(el, '.ct-balao', e => corre(e, 520, n * 170))],
    ['.cm-serie', el => [...cada(el, '.cm-coluna i', (e, i) => anima(e, [{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0)' }], 900, i * 110, CRESCE)), ...cada(el, 'li>b', (e, i) => sobe(e, 420 + i * 110)), ...cada(el, '.cm-linha', e => anima(e, [{ clipPath: 'inset(-40px 100% -4px 0)' }, { clipPath: 'inset(-40px 0 -4px 0)' }], 1000, 200, CRESCE))]],
    ['.cm-regua', (el, n) => {
      const passa = el.querySelector('.cm-passou'), t = n * 140;
      return [...cada(el, '.cm-num', e => sobe(e, t)), ...cada(el, '.cm-cheio', e => corre(e, passa ? 650 : 1100, t, passa ? 'linear' : CHEGA)), ...cada(el, '.cm-passou', e => corre(e, 700, t + 650)), ...cada(el, '.cm-meta', e => anima(e, [{ transform: 'translateY(-26px) scaleY(.2)' }, { transform: 'none' }], 520, t + 420)), ...cada(el, '.cm-faixa', e => anima(e, [{ opacity: 0 }, { opacity: 1 }], 400, t + 900))];
    }],
    ['.cm-grupos li', (el, n) => quadros(el, n * 60)],
    ['.cm-fases>li', (el, n) => cada(el, '.cm-barra i', e => corre(e, 900, n * 130))],
    ['.cm-fases ul>li', (el, n) => quadros(el, 120 + n * 60)],
  ];

  const bastante = (visivel, alto) => alto > 0 && visivel >= Math.min(alto * .35, innerHeight * .3);
  function naTela(el) {
    const r = el.getBoundingClientRect();
    return r.right > 0 && r.left < innerWidth && bastante(Math.min(r.bottom, innerHeight) - Math.max(r.top, 0), r.height);
  }
  function entra(el, ordem) {
    const c = cenas.get(el); if (!c) return;
    cenas.delete(el); perto.unobserve(el); dentro.unobserve(el);
    c.toca(Math.min(ordem, 7));
  }
  function limpa() { if (perto) { perto.disconnect(); dentro.disconnect(); } cenas = new Map(); }
  function larga() { for (const c of cenas.values()) c.solta(); limpa(); }
  function completa() {
    larga();
    if (troca) troca.skipTransition();
    for (const a of document.getAnimations()) a.finish();
  }

  function aoVer(el, cena) {
    if (!el || !pode()) return;
    cenas.set(el, cena);
  }
  function monta(raiz) {
    abrindo = false;
    if (!pode()) { limpa(); return; }
    for (const [seletor, coreografia] of CENAS) raiz.querySelectorAll(seletor).forEach((el, i) => {
      const chave = seletor + i; if (vistos.has(chave)) return;
      let armadas = null;
      aoVer(el, {
        arma() { armadas = coreografia(el, 0); armadas.forEach(a => a.pause()); },
        solta() { if (armadas) armadas.forEach(a => a.cancel()); },
        toca(ordem) { vistos.add(chave); if (armadas) armadas.forEach(a => a.play()); else coreografia(el, ordem); },
      });
    });
    perto = new IntersectionObserver(l => l.forEach(e => { const c = cenas.get(e.target); if (e.isIntersecting && c && !naTela(e.target)) { perto.unobserve(e.target); c.arma(); } }), { rootMargin: `0px 0px ${FOLGA}px 0px` });
    dentro = new IntersectionObserver(l => { let n = 0; l.forEach(e => { if (e.isIntersecting && bastante(e.intersectionRect.height, e.boundingClientRect.height)) entra(e.target, n++); }); }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) });
    const porCena = new Map();
    for (const el of [...cenas.keys()]) {
      if (naTela(el)) { const k = el.className.baseVal || el.className || el.parentNode.className, n = porCena.get(k) || 0; porCena.set(k, n + 1); entra(el, n); } else { perto.observe(el); dentro.observe(el); }
    }
  }

  function flor(raio, giro, x, y) {
    return `polygon(${Array.from({ length: 90 }, (_, i) => { const a = i / 90 * 2 * Math.PI, r = raio * (1 + .2 * Math.cos(5 * a)); return `${(x + r * Math.cos(a + giro)).toFixed(1)}px ${(y + r * Math.sin(a + giro)).toFixed(1)}px`; }).join(',')})`;
  }
  function abreEmFlor(aplica) {
    const html = document.documentElement, b = document.querySelector('#topo [aria-current]'), r = b ? b.getBoundingClientRect() : { left: innerWidth / 2, width: 0, top: 0, height: 0 };
    const x = r.left + r.width / 2, y = Math.max(0, r.top + r.height / 2), longe = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) / .8;
    html.classList.add('em-flor');
    const t = troca = document.startViewTransition(aplica);
    t.ready.then(() => html.animate([{ clipPath: flor(0, -1.4, x, y) }, { clipPath: flor(longe, 0, x, y) }], { duration: 760, easing: 'cubic-bezier(.5,0,.25,1)', pseudoElement: '::view-transition-new(root)' }), () => {});
    t.finished.finally(() => { if (troca === t) { troca = null; html.classList.remove('em-flor'); } });
  }
  function desliza(alvo, de) {
    if (!pode() || !alvo || !de) return;
    const a = alvo.getBoundingClientRect(); if (!de.width || (a.left === de.left && a.top === de.top)) return;
    alvo.animate([{ transform: `translate(${de.left - a.left}px,${de.bottom - a.bottom}px) scaleX(${de.width / a.width})` }, { transform: 'none' }], { duration: 520, easing: CHEGA, pseudoElement: '::after' });
  }

  document.addEventListener('pointerover', ev => {
    const l = ev.pointerType === 'mouse' && ev.target.closest && ev.target.closest('.lugar'); if (!l || l.contains(ev.relatedTarget) || !pode()) return;
    const s = l.querySelector('.ilha'); if (s && !s.getAnimations().length) vento(s);
  });
  addEventListener('beforeprint', completa);
  calmo.addEventListener('change', () => { if (calmo.matches) completa(); });

  window.Movimento = {
    aoVer, monta, larga, abreEmFlor, desliza,
    get abrindo() { return abrindo; },
    comeca(nova) { limpa(); if (nova) { vistos = new Set(); abrindo = true; } },
  };
})();
