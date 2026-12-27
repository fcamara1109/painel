(function () {
  'use strict';
  const CFG = window.PAINEL_CONFIG, URL_ = new URLSearchParams(location.search), FIXTURE = URL_.get('fixture') === '1';
  const SCOPE = 'https://www.googleapis.com/auth/bigquery.readonly email', TOKEN_KEY = 'painel_token', RENOVA_ANTES_MS = 5 * 60 * 1000;
  const BQ = `https://bigquery.googleapis.com/bigquery/v2/projects/${CFG.PROJECT_ID}`;
  const LIMITE_BYTES = String(2 * 1024 ** 3);
  const ORDEM = ['inicio', 'contato', 'funil', 'objetivos', 'setup', 'onboarding'];
  const $ = id => document.getElementById(id);
  const E = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hojeSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const hoje = FIXTURE ? URL_.get('hoje') || '2026-12-27' : hojeSP();
  const titulo = t => t.split('-').map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
  const nome = t => (clientes.find(c => c.tenant === t) || {}).name || titulo(t);

  const telas = {};
  const est = { tela: 'inicio', cliente: CFG.TENANT, parametros: {} };
  let clientes = [], token = null, tokenClient = null, modoPedido = null, timerRenova = null, pedido = 0, atual = null;
  let cacheConsulta = new Map(), cacheSql = new Map();

  class AuthError extends Error {}

  function lerRegistro() {
    try { const t = JSON.parse(localStorage.getItem(TOKEN_KEY)); if (t && t.value && Number.isFinite(t.exp)) return t; } catch (e) { return null; }
    return null;
  }
  const lerToken = () => { const t = lerRegistro(); return t && t.exp > Date.now() + 30000 ? t : null; };
  function guardaToken(t) { token = t; try { localStorage.setItem(TOKEN_KEY, JSON.stringify(t)); } catch (e) { token = t; } agendaRenovacao(); }
  function limpaToken() { token = null; clearTimeout(timerRenova); try { localStorage.removeItem(TOKEN_KEY); } catch (e) { token = null; } }
  const emailConhecido = () => (token || lerRegistro() || {}).email;
  function agendaRenovacao() {
    clearTimeout(timerRenova);
    if (token && !FIXTURE) timerRenova = setTimeout(() => pedeToken('renovacao'), Math.max(token.exp - RENOVA_ANTES_MS - Date.now(), 0));
  }
  async function descobreEmail(valor) {
    try {
      const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${valor}` } });
      const { email } = r.ok ? await r.json() : {};
      if (email && token && token.value === valor) guardaToken({ ...token, email });
    } catch (e) { return; }
  }
  function mostraLogin(msg) {
    document.body.classList.add('sem-login'); Movimento.larga();
    $('tela').innerHTML = `<section class="entrada"><h1>Entre para ver o mapa.</h1><p class="sub">${E(msg || 'Use a conta Google que tem acesso ao BigQuery.')}</p><button type="button" class="acao" data-entrar>Entrar com Google</button></section>`;
  }
  function carregaGIS() {
    return new Promise((ok, falha) => {
      if (window.google && window.google.accounts) return ok();
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = () => ok(); s.onerror = () => falha(new Error('Não consegui carregar o login do Google.'));
      document.head.appendChild(s);
    });
  }
  function pedidoFalhou() { if (modoPedido !== 'renovacao') mostraLogin(modoPedido === 'silencioso' ? undefined : 'Login não concluído. Tente de novo.'); }
  async function pedeToken(modo) {
    modoPedido = modo;
    if (!tokenClient) {
      try { await carregaGIS(); } catch (e) { if (!token) mostraLogin(e.message); return; }
      tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: CFG.CLIENT_ID, scope: SCOPE, error_callback: pedidoFalhou,
        callback: r => {
          if (r.error || !r.access_token) { pedidoFalhou(); return; }
          const renovando = modoPedido === 'renovacao', email = modoPedido === 'clique' ? undefined : emailConhecido();
          guardaToken({ value: r.access_token, exp: Date.now() + Number(r.expires_in || 3600) * 1000, ...(email && { email }) });
          descobreEmail(r.access_token);
          if (!renovando || document.body.classList.contains('sem-login')) comeca();
        },
      });
    }
    const email = emailConhecido();
    tokenClient.requestAccessToken(email ? { prompt: '', login_hint: email } : { prompt: '' });
  }

  function param(nome, valor) {
    if (Array.isArray(valor)) return { name: nome, parameterType: { type: 'ARRAY', arrayType: { type: 'STRING' } }, parameterValue: { arrayValues: valor.map(v => ({ value: v })) } };
    const tipo = nome === 'start_date' || nome === 'end_date' ? 'DATE' : nome === 'end_ts' ? 'TIMESTAMP' : 'STRING';
    return { name: nome, parameterType: { type: tipo }, parameterValue: valor == null ? {} : { value: valor } };
  }
  function converte(v, tipo) {
    if (v == null) return null;
    if (/^(INTEGER|INT64|FLOAT|FLOAT64|NUMERIC|BIGNUMERIC)$/.test(tipo)) return Number(v);
    if (/^BOOL/.test(tipo)) return v === 'true' || v === true;
    return v;
  }
  function linhasDoResultado(resp, linhas) {
    const campos = resp.schema.fields;
    return linhas.map(l => Object.fromEntries(campos.map((c, i) => {
      const v = l.f[i].v;
      return [c.name, c.mode === 'REPEATED' ? (v || []).map(x => converte(x.v, c.type)) : converte(v, c.type)];
    })));
  }
  function exigeToken() {
    if (token && token.exp > Date.now() + 30000) return;
    token = null; mostraLogin('Sua sessão expirou. Entre de novo.'); throw new AuthError();
  }
  async function bqFetch(url, opts) {
    exigeToken();
    const r = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${token.value}`, 'Content-Type': 'application/json' } });
    if (r.status === 401) { limpaToken(); mostraLogin('Sua sessão expirou. Entre de novo.'); throw new AuthError(); }
    if (r.ok) return r.json();
    const corpo = await r.json().catch(() => ({}));
    throw new Error(`BigQuery ${r.status}: ${corpo.error ? corpo.error.message : r.statusText}`);
  }
  function textoSql(arq) {
    if (!cacheSql.has(arq)) cacheSql.set(arq, fetch(`../sql/${arq}.sql?v=${CFG.VERSION}`).then(r => { if (!r.ok) throw new Error(`Não achei a consulta ${arq}.`); return r.text(); }));
    return cacheSql.get(arq);
  }
  async function busca(arq, params) {
    if (FIXTURE) {
      const r = await fetch(`../fixtures/${arq}.json?v=${CFG.VERSION}`);
      if (!r.ok) throw new Error(`Não achei o exemplo ${arq}.`);
      const j = await r.json(); return linhasDoResultado(j, j.rows || []);
    }
    const [pre, canal, sql] = await Promise.all([textoSql('_prelude'), textoSql('_channel'), textoSql(arq)]);
    const corpo = { query: pre + '\n' + sql.replace(/^-- @event_channel$/m, () => canal.trimEnd() + ','), useLegacySql: false, parameterMode: 'NAMED', queryParameters: Object.entries(params || {}).map(([k, v]) => param(k, v)), location: CFG.LOCATION, maximumBytesBilled: LIMITE_BYTES, timeoutMs: 60000 };
    let r = await bqFetch(`${BQ}/queries`, { method: 'POST', body: JSON.stringify(corpo) });
    const { jobId } = r.jobReference, url = `${BQ}/queries/${jobId}?location=${r.jobReference.location || CFG.LOCATION}&timeoutMs=60000`;
    while (!r.jobComplete) { await new Promise(ok => setTimeout(ok, 500)); r = await bqFetch(url); }
    if (!r.schema) r = await bqFetch(url);
    const linhas = [...(r.rows || [])], base = r;
    while (r.pageToken) { r = await bqFetch(`${url}&pageToken=${encodeURIComponent(r.pageToken)}`); linhas.push(...(r.rows || [])); }
    return linhasDoResultado(base, linhas);
  }
  function consulta(arq, params) {
    const k = arq + JSON.stringify(params || {});
    if (!cacheConsulta.has(k)) { const p = busca(arq, params); p.catch(() => cacheConsulta.delete(k)); cacheConsulta.set(k, p); }
    return cacheConsulta.get(k);
  }
  async function grava(corpo, destino = 'PATH_URL') {
    if (FIXTURE) return { http: 200, resposta: { status: 'ok', fixture: true } };
    if (!CFG[destino]) return { http: 0, resposta: { status: 'sem_destino' } };
    exigeToken();
    try {
      const r = await fetch(CFG[destino], { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...corpo, access_token: token.value }) });
      if (r.status === 401) { limpaToken(); mostraLogin('Entre de novo para gravar.'); }
      return { http: r.status, resposta: await r.json().catch(() => ({})) };
    } catch (e) { return { http: 0, resposta: { status: 'falha' } }; }
  }

  function escreveUrl(troca) {
    const p = new URLSearchParams({ tela: est.tela, cliente: est.cliente });
    for (const [k, v] of Object.entries(est.parametros)) if (v != null && v !== '') p.set(k, Array.isArray(v) || typeof v === 'object' ? JSON.stringify(v) : v);
    history[troca ? 'replaceState' : 'pushState'](null, '', '#' + p);
  }
  function clienteValido() { if (clientes.length && !clientes.some(c => c.tenant === est.cliente)) est.cliente = clientes[0].tenant; }
  function leUrl() {
    const p = new URLSearchParams(location.hash.slice(1)); est.parametros = {};
    for (const [k, v] of p) {
      if (k === 'tela') est.tela = v; else if (k === 'cliente') est.cliente = v;
      else { try { est.parametros[k] = /^[[{]/.test(v) ? JSON.parse(v) : v; } catch (e) { est.parametros[k] = v; } }
    }
    if (!telas[est.tela]) est.tela = ORDEM.find(t => telas[t]) || Object.keys(telas)[0];
    clienteValido();
  }
  const ctx = {
    get cliente() { return est.cliente; }, get parametros() { return est.parametros; }, get clientes() { return clientes; },
    hoje, nome, E, consulta, grava,
    vai(tela, { cliente, ...parametros } = {}) { est.tela = tela; if (cliente) est.cliente = cliente; est.parametros = parametros; escreveUrl(); mostra(true); scrollTo(0, 0); },
    muda(parametros, { novaPagina = false, novaCena = false } = {}) { Object.assign(est.parametros, parametros); escreveUrl(!novaPagina); pinta(true, false, novaCena); },
    pinta: () => pinta(true),
    redesenha() { cacheConsulta = new Map(); return mostra(false, false); },
  };

  function cabecalho() {
    const t = telas[est.tela], ids = [...ORDEM, ...Object.keys(telas)].filter((x, i, l) => telas[x] && l.indexOf(x) === i);
    document.body.dataset.tela = est.tela;
    document.title = `${t.nome}${t.porCliente ? ' · ' + nome(est.cliente) : ''} | Painel`;
    const aba = id => `<button type="button" data-ir="${id}" data-nome="${E(telas[id].nome)}"${id === est.tela ? ' aria-current="page"' : ''}>${E(telas[id].nome)}</button>`, antes = $('topo').querySelector('[aria-current]'), de = antes && antes.getBoundingClientRect(), foco = marcaDoFoco($('topo'));
    $('topo').innerHTML = `<span class="logo">Painel</span><nav class="telas" aria-label="Telas"><div class="gerais">${ids.filter(id => !telas[id].porCliente).map(aba).join('')}</div><div class="ramo"><label class="ctl cliente"><span class="vh">Cliente</span><select id="cliente">${clientes.map(c => `<option value="${E(c.tenant)}"${c.tenant === est.cliente ? ' selected' : ''}>${E(nome(c.tenant))}</option>`).join('') || '<option>Cliente</option>'}</select></label><div class="filhas" role="group" aria-label="Telas do cliente">${ids.filter(id => telas[id].porCliente).map(aba).join('')}</div></div></nav>`;
    devolveFoco($('topo'), foco);
    Movimento.desliza($('topo').querySelector('[aria-current]'), de);
  }
  function marcaDoFoco(raiz) {
    const a = document.activeElement; if (!a || !raiz.contains(a)) return null;
    if (a.id) return '#' + CSS.escape(a.id);
    return Object.entries(a.dataset).map(([k, v]) => `[data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${CSS.escape(v)}"]`).join('') || null;
  }
  function devolveFoco(raiz, foco) { const alvo = foco && raiz.querySelector(foco); if (alvo) alvo.focus({ preventScroll: true }); }
  function pinta(animar, nova = false, novaCena = nova) {
    if (!atual) return;
    mostraDica(null);
    const t0 = performance.now(), { tela, dados } = atual, raiz = $('tela');
    const aplica = () => {
      const foco = marcaDoFoco(raiz);
      Movimento.comeca(novaCena);
      raiz.innerHTML = telas[tela].desenha(dados, ctx);
      if (telas[tela].depois) telas[tela].depois(raiz, dados, ctx);
      devolveFoco(raiz, foco);
      Movimento.monta(raiz);
      void raiz.offsetHeight; window.__ms = performance.now() - t0;
    };
    const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (animar && document.startViewTransition && !parado && nova) Movimento.abreEmFlor(aplica);
    else if (animar && document.startViewTransition && !parado) document.startViewTransition(aplica).ready.catch(() => {}); else aplica();
  }
  async function mostra(animar, nova = true) {
    const meu = ++pedido, tela = est.tela, def = telas[tela];
    cabecalho(); atual = null; Movimento.larga();
    const espera = setTimeout(() => { if (meu === pedido) { $('tela').innerHTML = `<p class="espera" role="status">Buscando os dados de ${E(def.porCliente ? nome(est.cliente) : 'todos os clientes')}…</p>`; atual = null; } }, 180);
    try {
      const dados = def.carrega ? await def.carrega(ctx) : null;
      if (meu !== pedido) return;
      clearTimeout(espera); atual = { tela, dados }; document.body.classList.remove('sem-login'); pinta(animar, nova); document.body.dataset.pronta = tela;
    } catch (e) {
      clearTimeout(espera); if (meu !== pedido || e instanceof AuthError) return;
      atual = null; console.error(e);
      $('tela').innerHTML = `<section class="entrada" role="alert"><h1>Os dados não chegaram.</h1><p class="sub">${E(e.message)}</p><button type="button" class="acao" data-de-novo>Buscar de novo</button></section>`;
    }
  }
  async function comeca() {
    if (!clientes.length) {
      try { clientes = (await consulta('v2_tenants', {})).filter(c => !(window.TENANTS_FORA_DO_PAINEL || []).includes(c.tenant)); } catch (e) { if (!(e instanceof AuthError)) { $('tela').innerHTML = `<section class="entrada" role="alert"><h1>Os dados não chegaram.</h1><p class="sub">${E(e.message)}</p><button type="button" class="acao" data-de-novo>Buscar de novo</button></section>`; } return; }
    }
    clienteValido();
    mostra(false);
  }

  document.addEventListener('click', ev => {
    const el = ev.target.closest('[data-ir],[data-entrar],[data-de-novo],[data-copia]'); if (!el) return;
    const d = el.dataset;
    if ('entrar' in d) pedeToken('clique');
    else if ('deNovo' in d) comeca();
    else if (d.copia) navigator.clipboard.writeText($(d.copia).innerText).then(() => { el.textContent = 'Copiada'; }, () => { el.textContent = 'Não copiou. Selecione o texto.'; });
    else ctx.vai(d.ir, { cliente: d.cliente });
  });
  let donoDica = null;
  function mostraDica(el) {
    const d = $('dica'); donoDica = el; d.hidden = !el; if (!el) return;
    d.textContent = el.dataset.dica;
    const a = el.getBoundingClientRect(), b = d.getBoundingClientRect(), x = Math.max(12, Math.min(a.left + a.width / 2 - b.width / 2, innerWidth - b.width - 12)), cima = a.top - b.height - 8;
    d.style.transform = `translate(${x}px,${Math.max(8, Math.min(cima > 8 ? cima : a.bottom + 8, innerHeight - b.height - 8))}px)`;
  }
  const daDica = ev => ev.target.closest && ev.target.closest('[data-dica]');
  document.addEventListener('pointerover', ev => { if (ev.pointerType === 'mouse') mostraDica(daDica(ev)); });
  document.addEventListener('focusin', ev => mostraDica(ev.target.matches(':focus-visible') ? daDica(ev) : null));
  document.addEventListener('focusout', () => mostraDica(null));
  document.addEventListener('click', ev => { const el = daDica(ev); mostraDica(el && el.isConnected ? el : null); });
  document.addEventListener('scroll', () => { if (!donoDica) return; const a = donoDica.getBoundingClientRect(); mostraDica(a.bottom > 0 && a.top < innerHeight ? donoDica : null); }, { capture: true, passive: true });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') mostraDica(null); });
  document.addEventListener('change', ev => { if (ev.target.id === 'cliente') ctx.vai(telas[est.tela].porCliente ? est.tela : ORDEM.find(id => telas[id].porCliente), { cliente: ev.target.value }); });
  addEventListener('popstate', () => { leUrl(); mostra(false); });

  window.Casca = {
    tela(id, def) { telas[id] = def; },
    ctx, nome, E,
    info: txt => txt ? `<button type="button" class="info" data-dica="${E(txt)}" aria-label="${E(txt)}"></button>` : '',
    inicia() {
      document.body.insertAdjacentHTML('beforeend', '<div id="dica" role="tooltip" hidden></div>');
      leUrl(); if (!location.hash) escreveUrl(true);
      cabecalho();
      if (FIXTURE) { comeca(); return; }
      token = lerToken();
      if (token) { agendaRenovacao(); comeca(); } else { mostraLogin(); if (lerRegistro()) pedeToken('silencioso'); }
    },
  };
})();
