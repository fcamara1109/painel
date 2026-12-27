(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Nucleo = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DIA = 864e5;
  const MIN_ESPERADO = 5;
  const CERTEZA = 0.9;
  const FALTA_MAXIMA = 0.2;
  const SORTEIOS = 400;
  const CANAIS = { google_ads: 'Google Ads', meta_ads: 'Meta Ads', doctoralia: 'Doctoralia', direct: 'Direto' };
  const ORDEM = ['google_ads', 'meta_ads', 'doctoralia', 'direct'];
  const MENSALIDADE = 'Mensalidade';
  const EXAME_OU_CIRURGIA = new Set(['exame', 'cirurgia', 'exam', 'surgery']);

  const num = d => Math.round(Date.parse(d + 'T00:00:00Z') / DIA);
  const iso = n => new Date(n * DIA).toISOString().slice(0, 10);
  const mesDe = n => iso(n).slice(0, 7);
  const diasNoMes = m => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate();
  const somaMes = (m, k) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + k, 1)); return d.toISOString().slice(0, 7); };

  const lnFat = (() => { const c = [0]; return n => { for (let i = c.length; i <= n; i++) c[i] = c[i - 1] + Math.log(i); return c[n]; }; })();
  function caudaBinomial(k, n, p, paraCima) {
    if (p <= 0 || p >= 1) return 0.5;
    const f = i => Math.exp(lnFat(n) - lnFat(i) - lnFat(n - i) + i * Math.log(p) + (n - i) * Math.log(1 - p));
    let s = f(k) / 2;
    if (paraCima) for (let i = k + 1; i <= n; i++) s += f(i); else for (let i = 0; i < k; i++) s += f(i);
    return Math.min(1, s);
  }
  function sorteador(semente) {
    let a = semente >>> 0;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
  }
  function pesoPoisson(r) { let k = 0, p = Math.exp(-1), s = p; const u = r(); while (u > s && k < 12) { k++; p /= k; s += p; } return k; }

  function caudaDaTurma(x, n, y, m, sobe) {
    const T = n + m, K = x + y, c = (a, k) => lnFat(a) - lnFat(k) - lnFat(a - k), p = k => Math.exp(c(K, k) + c(T - K, n - k) - c(T, n));
    let s = p(x) / 2;
    if (sobe) for (let k = x + 1; k <= Math.min(n, K); k++) s += p(k); else for (let k = x - 1; k >= Math.max(0, n - (T - K)); k--) s += p(k);
    return s;
  }

  function preparar(bruto, hoje, base = 'event') {
    const porLead = base === 'lead', fatos = [];
    for (const r of bruto.facts) {
      if (!(r.is_lead || r.is_marked || r.is_scheduled || r.is_completed || r.is_upsell)) continue;
      const dia = porLead ? r.cohort_date : r.event_date;
      if (!dia) continue;
      const tipos = [r.event_name]; if (r.is_upsell) tipos.push('upsell');
      fatos.push({
        n: num(dia), t: num(r.event_date), ch: porLead ? r.lead_channel : r.channel, pid: r.person, lid: r.lead, pac: r.has_patient,
        l: r.is_lead && r.has_lead, m: r.is_marked && r.has_patient, s: r.is_scheduled && r.has_patient, c: r.is_completed, u: r.is_upsell && r.has_patient,
        v: r.is_completed ? r.billed_amount || 0 : 0, cv: r.is_completed && r.has_patient && r.billed_amount != null && r.physician_fee != null ? 1 : 0, semValor: r.is_completed && r.physician_fee == null ? 1 : 0,
        f: r.is_completed ? r.physician_fee || 0 : 0, atr: r.attribution, ca: r.campaign, ag: r.ad_group, kw: r.keyword, pr: r.procedure_name, lo: r.location, mo: r.modality, tp: tipos, pc: r.category, tipo: null,
      });
    }
    const primeiro = new Map();
    for (const x of fatos) if (x.c && x.f > 0) { const a = primeiro.get(x.pid); if (a === undefined || x.t < a) primeiro.set(x.pid, x.t); }
    const contado = new Set();
    fatos.sort((a, b) => a.t - b.t);
    for (const x of fatos) {
      if (!x.c) continue;
      const p = primeiro.get(x.pid);
      x.novoPago = 0;
      if (p === undefined || x.t <= p) { x.tipo = 'novo'; if (p === x.t && x.f > 0 && !contado.has(x.pid)) { x.novoPago = 1; contado.add(x.pid); } }
      else x.tipo = EXAME_OU_CIRURGIA.has(x.pc) ? 'upsell' : 'recorrente';
    }
    const agendas = new Map(), pagou = new Map(), semValor = new Map();
    for (const x of fatos) {
      if (x.s && x.lid != null) { if (!agendas.has(x.lid)) agendas.set(x.lid, []); agendas.get(x.lid).push(x.t); }
      if (x.novoPago) pagou.set(x.pid, [x.t]);
      if (x.semValor) { if (!semValor.has(x.pid)) semValor.set(x.pid, []); semValor.get(x.pid).push(x.t); }
    }
    const h = num(hoje), gasto = [];
    const linha = (r, n, v, extra) => Object.assign({ n, ch: r.channel, atr: r.attribution, ca: r.campaign, ag: r.ad_group, v, i: r.impressions || 0, k: r.clicks || 0, fixo: 0 }, extra);
    for (const r of bruto.spend) {
      if (r.kind !== 'monthly') { gasto.push(linha(r, num(r.event_date), r.amount || 0)); continue; }
      const m = r.event_date.slice(0, 7), t = diasNoMes(m), ini = num(m + '-01');
      for (let i = 0; i < t; i++) if (ini + i <= h) gasto.push(linha(r, ini + i, r.amount / t, { ca: MENSALIDADE, ag: MENSALIDADE, fixo: 1 }));
    }
    const palavras = bruto.keywords.map(r => linha(r, num(r.event_date), r.amount || 0, { kw: r.keyword }));
    let ini = Infinity;
    for (const x of fatos) if (x.n < ini) ini = x.n;
    for (const g of gasto) if (!g.fixo && g.n < ini) ini = g.n;
    if (!Number.isFinite(ini)) ini = h;
    return { fatos, gasto, palavras, agendas, pagou, semValor, primeiro, fim: fatos.length ? fatos[fatos.length - 1].t : null, ini, hoje: h, base, iniPalavra: palavras.length ? palavras.reduce((a, p) => Math.min(a, p.n), Infinity) : null };
  }

  const vazio = () => ({ spend: 0, clicks: 0, impressions: 0, billed: 0, comValor: new Set(), upsells: new Set(), leads: new Set(), marked: new Set(), scheduled: new Set(), completed: new Set(), novos: 0, fee: 0, novo: 0, upsell: 0, recorrente: 0, atend: 0, semValor: 0 });
  function fecha(a, dias) {
    const o = { spend: a.spend, clicks: a.clicks, impressions: a.impressions, billed: a.billed, comValor: a.comValor.size, upsells: a.upsells.size, leads: a.leads.size, marked: a.marked.size, scheduled: a.scheduled.size, completed: a.completed.size, novos: a.novos, fee: a.fee, novo: a.novo, upsell: a.upsell, recorrente: a.recorrente, atend: a.atend, semValor: a.semValor, dias };
    o.cac = a.spend > 0 && a.novos ? a.spend / a.novos : null;
    o.semHonorario = a.atend > 0 && a.semValor === a.atend;
    o.honorarioFalho = a.semValor > a.atend * FALTA_MAXIMA;
    o.roas = a.spend > 0 && !o.semHonorario ? a.fee / a.spend : null;
    o.cpr = a.spend > 0 && a.completed.size ? a.spend / a.completed.size : null;
    return o;
  }
  const taxaConfiavel = (o, taxa) => o && !o.honorarioFalho && !o.gastoInteiro ? o[taxa] : null;
  const CAMPOS_FILTRO = ['ch', 'ca', 'ag', 'kw', 'pr', 'lo', 'mo', 'atr', 'tp'];
  const SO_FATO = ['pr', 'lo', 'mo', 'tp'];
  const cabe = (v, q) => Array.isArray(q) ? (Array.isArray(v) ? v.some(y => q.includes(y)) : q.includes(v)) : Array.isArray(v) ? v.includes(q) : v === q;
  const divideGasto = campo => !SO_FATO.includes(campo);
  const gastoInteiro = f => !!f && SO_FATO.some(k => f[k] && f[k].length !== 0);
  const semGastoAlheio = r => r.gastoInteiro ? Object.assign({}, r, { spend: 0, clicks: 0, impressions: 0, cac: null, roas: null, cpr: null }) : r;
  function passa(x, f, ehGasto) {
    if (!f) return true;
    for (const k of CAMPOS_FILTRO) {
      const q = f[k]; if (!q || (Array.isArray(q) && !q.length) || (ehGasto && !divideGasto(k))) continue;
      if (!cabe(x[k], q)) return false;
    }
    return true;
  }
  const temPalavra = f => !!(f && f.kw && f.kw.length);
  function soma(b, de, ate, f) {
    const a = vazio();
    for (const x of b.fatos) {
      if (x.n < de || x.n > ate || !passa(x, f)) continue;
      if (x.l) a.leads.add(x.lid); if (x.m) a.marked.add(x.pid); if (x.s) a.scheduled.add(x.pid);
      if (x.u) a.upsells.add(x.pid); if (x.cv) a.comValor.add(x.pid);
      if (x.c) { if (x.pac) a.completed.add(x.pid); a.atend++; a.billed += x.v; a.novos += x.novoPago; a.fee += x.f; a[x.tipo] += x.f; a.semValor += x.semValor; }
    }
    for (const g of temPalavra(f) ? b.palavras : b.gasto) if (g.n >= de && g.n <= ate && passa(g, f, true)) { a.spend += g.v; a.clicks += g.k; a.impressions += g.i; }
    return Object.assign(fecha(a, ate - de + 1), { gastoInteiro: gastoInteiro(f) });
  }

  function janela(b, de, ate) {
    const hAte = de - 1, hDe = Math.max(b.ini, de - 365);
    return { de, ate, hDe, hAte, temHist: hAte - hDe + 1 >= 20 };
  }
  function porPaciente(b, j, f, regua) {
    const m = new Map();
    for (const x of b.fatos) {
      if (!x.c || !x.f || x.n < j.hDe || x.n > j.ate) continue;
      const agora = x.n >= j.de;
      if (!passa(x, agora ? f : regua)) continue;
      let p = m.get(x.pid); if (!p) m.set(x.pid, p = [0, 0]);
      p[agora ? 0 : 1] += x.f;
    }
    return [...m.values()];
  }
  function julgar(b, j, f, analise, regua) {
    const agora = soma(b, j.de, j.ate, f), proprio = j.temHist ? soma(b, j.hDe, j.hAte, f) : null;
    const antes = regua ? regua.antes : proprio;
    const r = { agora, antes: proprio, esperado: null, feito: analise === 'aquisicao' ? agora.novos : agora.fee, certeza: null, selo: 'cedo', delta: null, porque: null };
    if (!antes) { r.porque = 'sem_historico'; return r; }
    if (agora.honorarioFalho) { r.porque = 'sem_honorario'; return r; }
    if (antes.honorarioFalho) { r.porque = 'historico_sem_honorario'; return r; }
    const comGasto = regua ? regua.base === 'gasto' : agora.spend > 0 || antes.spend > 0;
    const eA = comGasto ? agora.spend : agora.dias, eH = comGasto ? antes.spend : antes.dias;
    r.base = comGasto ? 'gasto' : 'dias';
    if (!eH || !eA) { r.porque = eA ? 'sem_historico' : 'parado'; return r; }
    const pacH = antes.novos, espPac = pacH / eH * eA;
    if (analise === 'aquisicao') {
      r.esperado = espPac;
      const n = agora.novos + pacH; if (!n) { r.porque = 'pouco_volume'; return r; }
      const sobe = agora.novos >= espPac;
      r.certeza = 1 - caudaBinomial(agora.novos, n, eA / (eA + eH), sobe);
      r.sobe = sobe;
    } else {
      r.esperado = antes.fee / eH * eA;
      const ps = porPaciente(b, j, f, regua ? regua.filtro : f); if (ps.length < 2) { r.porque = 'pouco_volume'; return r; }
      const rnd = sorteador(20261227); let maior = 0;
      for (let s = 0; s < SORTEIOS; s++) { let x = 0, y = 0; for (const p of ps) { const w = pesoPoisson(rnd); x += w * p[0]; y += w * p[1]; } const d = x / eA - y / eH; maior += d > 0 ? 1 : d === 0 ? 0.5 : 0; }
      r.sobe = r.feito >= r.esperado; r.certeza = r.sobe ? maior / SORTEIOS : 1 - maior / SORTEIOS;
    }
    r.delta = r.feito - r.esperado;
    r.razao = r.esperado ? r.feito / r.esperado : null;
    r.poucos = espPac < MIN_ESPERADO;
    if (r.certeza >= CERTEZA && (agora.novos + pacH) >= MIN_ESPERADO) r.selo = r.sobe ? 'melhorou' : 'piorou';
    else if (!r.poucos) r.selo = 'igual';
    else r.porque = 'pouco_volume';
    return r;
  }

  function meses(b, f, ate) {
    const out = []; let m = mesDe(b.ini); const fim = mesDe(ate == null ? b.hoje : ate);
    while (m <= fim) { const ini = num(m + '-01'); const a = Math.max(ini, b.ini), z = Math.min(ini + diasNoMes(m) - 1, b.hoje); out.push(Object.assign({ mes: m }, soma(b, a, z, f))); m = somaMes(m, 1); }
    return out;
  }
  const CASE = { pequeno: { honorario: 4000, roas: 4, seguidos: 2 }, grande: { honorario: 8000, roas: 5 } };
  function marcos(b) {
    const s = meses(b, {}), fechados = s.filter(x => x.mes < mesDe(b.hoje)), quando = { pagante: null, dois: null, pequeno: null, grande: null };
    let pagantes = 0, seguidos = 0;
    for (const x of s) { pagantes += x.novos; if (!quando.pagante && pagantes >= 1) quando.pagante = x.mes; if (!quando.dois && pagantes >= 2) quando.dois = x.mes; }
    for (const x of fechados) {
      seguidos = x.fee > CASE.pequeno.honorario && x.roas > CASE.pequeno.roas ? seguidos + 1 : 0;
      if (!quando.pequeno && seguidos >= CASE.pequeno.seguidos) quando.pequeno = x.mes;
      if (!quando.grande && x.fee >= CASE.grande.honorario && x.roas >= CASE.grande.roas) quando.grande = x.mes;
    }
    return quando;
  }
  function desdeQuando(b, f, analise, sobe, ate) {
    const s = meses(b, f, ate), comGasto = s.some(x => x.spend > 0);
    const e = s.map(x => comGasto ? x.spend : x.dias), y = s.map(x => analise === 'aquisicao' ? x.novos : x.fee);
    const ll = (yy, ee) => { const Y = yy.reduce((a, c) => a + c, 0), E = ee.reduce((a, c) => a + c, 0); return Y > 0 && E > 0 ? Y * Math.log(Y / E) : 0; };
    let melhor = null, m = -Infinity;
    for (let k = 1; k < s.length; k++) {
      const ya = y.slice(0, k), yb = y.slice(k), ea = e.slice(0, k), eb = e.slice(k);
      const S = v => v.reduce((a, c) => a + c, 0); if (!S(ea) || !S(eb)) continue;
      if ((S(yb) / S(eb) > S(ya) / S(ea)) !== sobe) continue;
      const v = ll(ya, ea) + ll(yb, eb); if (v > m) { m = v; melhor = s[k].mes; }
    }
    return melhor;
  }

  const NIVEL = ['ch', 'ca', 'ag', 'kw'];
  function filhos(b, j, f, analise, campo, regua) {
    const vals = new Set();
    for (const x of b.fatos) if (x.n >= j.hDe && x.n <= j.ate && passa(x, f)) vals.add(x[campo] || null);
    for (const g of campo === 'kw' ? b.palavras : b.gasto) if (g.n >= j.hDe && g.n <= j.ate && passa(g, f, true)) vals.add(g[campo] || null);
    const out = [];
    for (const v of vals) {
      if (v === null) continue;
      const g = Object.assign({}, f, { [campo]: v }), r = julgar(b, j, g, analise, regua);
      if (!r.agora.spend && !r.agora.leads && !r.agora.atend && !(r.antes && (r.antes.spend || r.antes.atend))) continue;
      r.pesa = r.esperado == null ? (r.porque === 'parado' ? r.feito : 0) : r.feito - r.esperado;
      out.push(Object.assign({ campo, valor: v, filtro: g }, r));
    }
    return out;
  }
  function dentro(b, j, origem, f, analise, campo) {
    const regua = divideGasto(campo) && origem.antes && origem.esperado != null ? { antes: origem.antes, base: origem.base, filtro: origem.filtro } : null;
    return filhos(b, j, f, analise, campo, regua).sort((a, c) => a.pesa - c.pesa || c.agora.spend - a.agora.spend);
  }
  const PRAZO = 14;
  function turma(b, de, ate, f, etapa) {
    const contato = etapa === 'leads', entrada = new Map(), depois = contato ? b.agendas : b.pagou;
    for (const x of b.fatos) {
      if (x.n < de || x.n > ate || !(contato ? x.l : x.s) || x.t + PRAZO > b.hoje || !passa(x, f)) continue;
      const id = contato ? x.lid : x.pid;
      if (!contato && b.primeiro.get(id) < x.t) continue;
      if (!entrada.has(id)) entrada.set(id, x.t);
    }
    let foram = 0, sem = 0;
    const noPrazo = (dias, t) => (dias || []).some(d => d >= t && d <= t + PRAZO);
    for (const [id, t] of entrada) { if (noPrazo(depois.get(id), t)) foram++; else if (!contato && noPrazo(b.semValor.get(id), t)) sem++; }
    if (sem > (foram + sem) * FALTA_MAXIMA) return { base: 0, foram: 0, falta: true };
    return { base: entrada.size - sem, foram };
  }
  function passagens(b, j, f) {
    const conta = (de, ate) => { const s = soma(b, de, ate, f); return { spend: { base: s.spend, foram: s.leads }, leads: turma(b, de, ate, f, 'leads'), scheduled: s.honorarioFalho ? { base: 0, foram: 0, falta: true } : turma(b, de, ate, f, 'scheduled') }; };
    const agora = conta(j.de, j.ate), antes = j.temHist ? conta(j.hDe, j.hAte) : null;
    return Object.keys(agora).filter(de => de !== 'spend' || !gastoInteiro(f)).map(de => {
      const a = agora[de], h = antes && antes[de], ta = a.base ? a.foram / a.base : null, th = h && h.base ? h.foram / h.base : null;
      const o = { de, agora: ta, antes: th, nAgora: a.foram, dAgora: a.base, falta: !!a.falta, certeza: null, sobe: null };
      if (ta == null || th == null || !(a.foram + h.foram)) return o;
      o.sobe = ta >= th;
      o.certeza = 1 - (de === 'spend' ? caudaBinomial(a.foram, a.foram + h.foram, a.base / (a.base + h.base), o.sobe) : caudaDaTurma(a.foram, a.base, h.foram, h.base, o.sobe));
      return o;
    });
  }
  function seloDaEtapa(p) {
    if (p.certeza == null) return 'cedo';
    return p.certeza >= CERTEZA && Math.max(p.nAgora, p.antes * p.dAgora) >= MIN_ESPERADO ? (p.sobe ? 'melhorou' : 'piorou') : 'igual';
  }
  function caminhoQueCabe(no, filtro) {
    const i = no.findIndex(([c, v]) => filtro[c] && filtro[c].length && !filtro[c].includes(v));
    return i < 0 ? no : no.slice(0, i);
  }
  function origens(b, j, f, analise) {
    const l = filhos(b, j, f || {}, analise, 'ch').map(x => { if (x.selo === 'melhorou' || x.selo === 'piorou') x.desde = desdeQuando(b, x.filtro, analise, x.sobe, j.ate); return x; });
    return l.sort((a, c) => ORDEM.indexOf(a.valor) - ORDEM.indexOf(c.valor));
  }
  const MES_MEDIO = 30.4, MIN_SAFRA = 10;
  function safra(b, f) {
    const p0 = new Map(), curva = [];
    for (const x of b.fatos) if (x.novoPago && passa(x, f)) p0.set(x.pid, x.t);
    let valor = 0;
    for (let k = 0; ; k++) {
      const ok = new Set();
      for (const [pid, d] of p0) if (d + (k + 1) * MES_MEDIO <= b.hoje) ok.add(pid);
      if (ok.size < MIN_SAFRA) break;
      let s = 0;
      for (const x of b.fatos) {
        if (!x.c || !ok.has(x.pid)) continue;
        const idade = x.t - p0.get(x.pid);
        if (idade >= (k ? k * MES_MEDIO : 0) && idade < (k + 1) * MES_MEDIO) s += x.f;
      }
      valor += s / ok.size;
      curva.push({ mes: k, n: ok.size, valor });
    }
    return curva;
  }
  return { preparar, marcos, janela, julgar, soma, meses, origens, filhos, dentro, passagens, desdeQuando, safra, num, iso, mesDe, somaMes, CANAIS, ORDEM, NIVEL, MENSALIDADE, CAMPOS_FILTRO, passa, CERTEZA, MIN_ESPERADO, PRAZO, caudaDaTurma, seloDaEtapa, caminhoQueCabe, taxaConfiavel, divideGasto, semGastoAlheio };
});
