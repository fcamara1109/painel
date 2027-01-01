(function () {
  'use strict';
  const M = window.Mapa, E = window.Casca.E, K = window.CaminhoCatalogo;
  const ESTADO = { paused: 'Parado', not_started: 'Ainda não começou' };
  const MARCOS = ['Primeiro pagante', 'Dois ou mais pagantes', 'Case pequeno', 'Case grande'], CASE_PEQUENO = 4000, DA_SERIE = ['physician_fee_month', 'roas'];
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const ESTAGIOS = ['no ar', 'em montagem', 'travado', 'desligado'], ETAPAS = ['feita', 'fazendo', 'travada'];
  const FONTE = { whatsapp_day: 'Conversa do grupo', work_goal_achieved: 'Entrega', work_note: 'Nota da sessão', task_done: 'Tarefa concluída', task_cancelled: 'Tarefa cancelada', meeting_recorded: 'Reunião', no_activity: 'Prazo' };
  const REAIS = ['physician_fee_month', 'cac'];
  const lista = (x) => x || [], maiuscula = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : '', minuscula = s => s.charAt(0).toLowerCase() + s.slice(1);
  const plural = (n, um, mais) => `${n} ${n === 1 ? um : mais}`;
  const MAPA = { steps: new Map() };
  const ui = { aberta: null, modo: null, viu: {}, aviso: null, ocupada: null };

  function num(metric, v) {
    if (v == null) return 'sem dado';
    if (typeof v !== 'number') return E(String(v));
    if (REAIS.includes(metric)) return 'R$\u00a0' + Math.round(v).toLocaleString('pt-BR');
    if (metric === 'agenda_filled_pct') return Math.round(v) + '%';
    return Number.isInteger(v) ? String(v) : v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }
  const alvo = c => c.value == null ? 'meta a definir' : `${c.op === '<=' ? 'teto' : 'meta'} ${num(c.metric, c.value)}`;
  const dia = d => d ? E(`${d.slice(8, 10)}/${d.slice(5, 7)}`) : '';
  const nomeModulo = id => (K.modules[id] || {}).name || id;
  const comNomes = t => t ? t.replace(/\b[a-z]+(?:_[a-z]+)*\b/g, p => p !== 'site' && K.modules[p] ? K.modules[p].name : p) : '';
  const daLinha = r => { const x = JSON.parse(r.row_json); x.criteria = lista(JSON.parse(x.criteria || 'null')); x.targets = lista(JSON.parse(x.targets || 'null')).map(t => ({ ...t, label: K.metrics[t.metric] || '' })); x.final_target = JSON.parse(x.final_target || 'null'); x.months = lista(JSON.parse(x.months || 'null')); return x; };

  const dica = t => t ? ` tabindex="0" data-dica="${E(t)}"` : '';
  const nomeMes = m => E(`${MESES[Number(m.slice(5, 7)) - 1] || ''}/${m.slice(2, 4)}`);
  const roas = v => typeof v === 'number' ? num('roas', v) : 'sem dado';
  const selo = p => ESTADO[p.status] ? `<span class="selo s-igual">${ESTADO[p.status]}</span>` : '';
  const contexto = p => [p.status_reason, p.cause_detail].filter(Boolean).map(t => maiuscula(comNomes(t)) + '.').join(' ');
  function marcos(p) {
    if (p.milestone == null) return '';
    const quando = p.milestone ? `${MARCOS[p.milestone - 1]}, ${nomeMes(p.milestone_month || '')}` : 'Nenhum pagante';
    return `<span class="cm-marco"><span class="cm-pontos" aria-hidden="true">${MARCOS.map((_, i) => `<i${i < p.milestone ? ' class="cm-sim"' : ''}></i>`).join('')}</span>${quando}</span>`;
  }

  function lerMudancas(linhas) { return linhas.map(r => JSON.parse(r.row_json)); }
  async function carrega(ctx) {
    const [clientes, mudancas, etapas] = await Promise.all([ctx.consulta('v2_path_client', {}), ctx.consulta('v2_path_changes', {}), ctx.consulta('v2_onboarding_steps', {})]);
    MAPA.steps = new Map(etapas.map(e => [e.step, e]));
    const c = clientes.map(daLinha), m = lerMudancas(mudancas);
    return { clientes: c, mudancas: m, porId: new Map(m.map(x => [x.change_id, x])) };
  }

  const DO_OBJETIVO = ['goal', 'pause'];
  function alvoDaMudanca(x) {
    if (x.kind === 'module') return `${nomeModulo(x.key)}: ${x.value || 'sem registro'}`;
    if (x.kind === 'step') return `${(MAPA.steps.get(x.key) || {}).name || x.key}: ${x.value || 'sem registro'}`;
    if (x.kind === 'pause') return x.effective_op === 'remove' ? 'Projeto voltou' : x.value;
    if (x.effective_op === 'merge') return `Juntou com outro: ${x.from_value || 'um objetivo'}`;
    return x.effective_op === 'remove' ? `Saiu: ${x.from_value || 'um objetivo'}` : x.value || 'Objetivo sem texto';
  }
  const veioDepois = x => [...lista(x.later_change_ids), ...lista(x.related_change_ids)];
  const vistos = x => ui.viu[x.change_id] || veioDepois(x);

  function painelDaMudanca(x, d) {
    if (ui.aberta !== x.change_id) return '';
    const depois = vistos(x).map(id => d.porId.get(id)).filter(Boolean);
    const aviso = depois.length ? `<p><b>Depois dela veio:</b></p><ul>${depois.map(y => `<li>${E(alvoDaMudanca(y))} <span class="leve">(${dia(y.source_date)})</span></li>`).join('')}</ul><p>${NOME_MODO[ui.modo]} mexe só nesta. As outras ficam como estão.</p>` : '';
    if (ui.modo === 'corrige') {
      const opcoes = x.kind === 'module' ? ESTAGIOS : x.kind === 'step' ? ETAPAS : null, id = 'cm-para';
      const campo = opcoes ? `<select id="${id}">${opcoes.map(o => `<option${o === x.value ? ' selected' : ''}>${o}</option>`).join('')}</select>` : `<input id="${id}" maxlength="300" value="${E(x.value || x.from_value || '')}">`;
      return `<div class="cm-gaveta">${aviso}<label for="${id}">O certo é</label>${campo}<div class="cm-botoes"><button type="button" class="acao" data-cm-grava="corrected" data-cm-id="${E(x.change_id)}">Salvar</button><button type="button" class="acao leve" data-cm-fecha>Cancelar</button></div></div>`;
    }
    return `<div class="cm-gaveta">${aviso}<div class="cm-botoes"><button type="button" class="acao" data-cm-grava="${Object.keys(MODO).find(v => MODO[v] === ui.modo)}" data-cm-id="${E(x.change_id)}">${NOME_MODO[ui.modo]} só esta</button><button type="button" class="acao leve" data-cm-fecha>Cancelar</button></div></div>`;
  }
  const MODO = { corrected: 'corrige', restored: 'refaz', undone: 'desfaz' };
  const NOME_MODO = { corrige: 'A correção', refaz: 'Refazer', desfaz: 'Desfazer' };
  const RESULTADO = { undone: 'Você desfez', restored: 'Você devolveu', corrected: 'Você corrigiu', overridden: 'Não vale mais: você gravou depois' };
  function acoes(x) {
    if (ui.ocupada === x.change_id) return '<span class="leve" role="status">Gravando…</span>';
    if (x.state === 'overridden') return '';
    if (x.state === 'undone') return `<button type="button" class="limpa" data-cm-refaz="${E(x.change_id)}">Refazer</button>`;
    return `<button type="button" class="limpa" data-cm-desfaz="${E(x.change_id)}">Desfazer</button><button type="button" class="limpa" data-cm-corrige="${E(x.change_id)}">Corrigir</button>`;
  }
  function prova(x) {
    const quando = `${FONTE[x.source_event] || 'Atividade'} de ${dia(x.source_date)}`;
    return `${x.quote ? `<q>${E(x.quote)}</q>` : ''}<span class="leve">${quando}</span>`;
  }
  function mudanca(x, d, ctx, comCliente) {
    const rotulo = RESULTADO[x.state === 'overridden' ? x.state : x.review] || '';
    const aviso = ui.aviso && ui.aviso.id === x.change_id ? `<p class="cm-aviso" role="alert">${E(ui.aviso.texto)}</p>` : '';
    return `<li class="cm-mud cm-${x.state}">${comCliente ? `<button type="button" class="cm-quem" data-ir="objetivos" data-cliente="${E(x.tenant)}">${E(ctx.nome(x.tenant))}</button>` : ''}<div><b${dica(comNomes(x.reason))}>${E(alvoDaMudanca(x))}</b>${rotulo ? `<span class="cm-rotulo">${rotulo}</span>` : ''}${prova(x)}${aviso}${painelDaMudanca(x, d)}</div><div class="cm-acoes">${acoes(x)}</div></li>`;
  }
  function historico(l, d, ctx, titulo, vazio, comCliente) {
    const vivas = l.slice(0, 8), resto = l.slice(8);
    const ul = xs => `<ul class="cm-muds">${xs.map(x => mudanca(x, d, ctx, comCliente)).join('')}</ul>`;
    return `<section><h2>${titulo}</h2>${l.length ? ul(vivas) : `<p class="sub">${vazio}</p>`}${resto.length ? `<details class="cm-mais"${resto.some(x => x.change_id === ui.aberta || (ui.aviso && ui.aviso.id === x.change_id)) ? ' open' : ''}><summary>Mais ${plural(resto.length, 'mudança', 'mudanças')}</summary>${ul(resto)}</details>` : ''}</section>`;
  }

  async function grava(id, value, d, ctx, para) {
    const x = d.porId.get(id);
    ui.ocupada = id; ui.aviso = null; ctx.pinta();
    const corpo = { change_id: id, value, seen_later: vistos(x), request_id: Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(16).padStart(2, '0')).join('') };
    if (value === 'corrected') corpo.to = para;
    let volta;
    try { volta = await ctx.grava(corpo); } catch (e) { volta = { http: 401, resposta: {} }; }
    const { http, resposta } = volta;
    ui.ocupada = null;
    if (http === 200) { ui.aberta = ui.modo = null; delete ui.viu[id]; return ctx.redesenha(); }
    if (http === 409) {
      ui.viu[id] = lista(resposta.later); ui.aberta = id; ui.modo = MODO[value];
      ui.aviso = { id, texto: 'Surgiu outra mudança depois que você abriu a tela. Nada foi gravado: confira a lista e confirme.' };
      return ctx.redesenha();
    }
    ui.aviso = { id, texto: http === 401 ? 'Entre de novo e repita. Nada foi gravado.' : http === 0 && resposta.status === 'sem_destino' ? 'Gravar ainda não está ligado neste endereço. Nada foi gravado.' : 'Não consegui confirmar a gravação. Recarregue a página antes de tentar de novo.' };
    if (http !== 401) ctx.pinta();
  }
  function liga(raiz, d, ctx) {
    raiz.onclick = ev => {
      const el = ev.target.closest('[data-cm-desfaz],[data-cm-refaz],[data-cm-corrige],[data-cm-grava],[data-cm-fecha]'); if (!el || ui.ocupada) return;
      const s = el.dataset;
      const volta = s.cmDesfaz || s.cmRefaz, abre = volta || s.cmCorrige;
      if (abre && abre !== ui.aberta) delete ui.viu[ui.aberta];
      if (volta) {
        const value = s.cmRefaz ? 'restored' : 'undone';
        ui.aviso = null;
        if (!vistos(d.porId.get(volta)).length) { ui.aberta = ui.modo = null; grava(volta, value, d, ctx); return; }
        ui.aberta = volta; ui.modo = MODO[value]; ctx.pinta();
      } else if (s.cmCorrige) { ui.aviso = null; ui.aberta = s.cmCorrige; ui.modo = 'corrige'; ctx.pinta(); }
      else if (s.cmGrava) {
        const campo = raiz.querySelector('#cm-para'), para = campo ? campo.value.trim() : null;
        if (s.cmGrava === 'corrected' && !para) { campo.focus(); return; }
        grava(s.cmId, s.cmGrava, d, ctx, para);
      } else { delete ui.viu[ui.aberta]; ui.aberta = ui.modo = ui.aviso = null; ctx.pinta(); }
    };
  }

  const FIM = { paused: 1, not_started: 2 }, tudo = (d, p) => d.totais.get(p.tenant) || {};
  const ordena = (l, d) => [...l].sort((a, b) => (FIM[a.status] || 0) - (FIM[b.status] || 0) || (b.milestone || 0) - (a.milestone || 0) || (tudo(d, b).fee || 0) - (tudo(d, a).fee || 0) || a.tenant.localeCompare(b.tenant));
  const plantas = (l, d) => M.arquipelago(l.map(p => ({ id: p.tenant, agora: p.status === 'not_started' ? 0 : tudo(d, p).fee || 0, antes: 0, petalas: tudo(d, p).roas || 0, s: p.status === 'not_started' ? 'nada' : p.milestone >= 3 ? 'meta' : 'igual', num: '' })));
  function lugar(p, fig, m, ctx) {
    const dicaDoLugar = [p.status !== 'not_started' && m.since ? `Desde ${nomeMes(m.since)}.` : '', contexto(p)].filter(Boolean).join(' ');
    const numeros = p.status === 'not_started' ? '' : `<span class="fato cm-par"><strong>${num('physician_fee_month', m.fee)}</strong><strong>ROAS ${roas(m.roas)}</strong></span>`;
    return `<li><button type="button" class="lugar" data-ir="objetivos" data-cliente="${E(p.tenant)}"${dicaDoLugar ? ` data-dica="${E(dicaDoLugar)}"` : ''}>${fig}<span class="placa"><b>${E(ctx.nome(p.tenant))}</b>${numeros}${marcos(p)}${selo(p)}</span></button></li>`;
  }
  function rotas(l, ctx) {
    const com = l.filter(p => p.route); if (!com.length) return '';
    return `<section><h2>Próximo passo</h2><ul class="cm-rotas">${com.map(p => `<li><button type="button" class="cm-quem" data-ir="objetivos" data-cliente="${E(p.tenant)}">${E(ctx.nome(p.tenant))}</button><b${dica(p.route_why)}>${E(p.route)}</b></li>`).join('')}</ul></section>`;
  }
  const semNada = '<h1>Nenhum cliente com meta gravada.</h1>';
  const inicio = {
    nome: 'Colheita', depois: liga,
    async carrega(ctx) {
      const [d, totais] = await Promise.all([carrega(ctx), ctx.consulta('v2_totals', {})]);
      return { ...d, totais: new Map(totais.map(r => JSON.parse(r.row_json)).map(t => [t.tenant, t])) };
    },
    desenha(d, ctx) {
      if (!d.clientes.length) return semNada;
      const l = ordena(d.clientes, d), figs = plantas(l, d);
      return `<h1>Clientes</h1>
${M.moldura(`<ul class="lugares cm-lugares">${l.map((p, i) => lugar(p, figs[i], tudo(d, p), ctx)).join('')}</ul>${M.legenda([['terra', 'Honorário desde o início'], ['petala', 'ROAS']])}`)}
${rotas(l, ctx)}${historico(d.mudancas.filter(x => x.state === 'active'), d, ctx, 'Mudanças', 'Nenhuma.', true)}`;
    },
  };

  const doCliente = (d, ctx) => d.clientes.find(p => p.tenant === ctx.cliente);
  const noPainelAtual = '<p class="nota"><a href="../index.html?pagina=setup">Setup do painel atual</a></p>';
  const semCliente = ctx => `<h1>${E(ctx.nome(ctx.cliente))} não tem meta de case.</h1><p class="sub">Escolha outro cliente no alto da página.</p><button type="button" class="acao" data-ir="inicio">Ver todos</button>`;
  const mudancasDe = (d, ctx, tipos) => d.mudancas.filter(x => x.tenant === ctx.cliente && tipos.includes(x.kind));
  function regua(c) {
    if (c.current == null || c.value == null) return `<li class="cm-regua"><b>${E(maiuscula(c.label))}</b><span class="cm-sem">${c.current == null ? 'Falta o dado' : num(c.metric, c.current)}</span><span class="leve">${maiuscula(alvo(c))}</span></li>`;
    const topo = Math.max(c.value, c.current, c.high || 0) * 1.08, x = v => (v / topo * 100).toFixed(1) + '%', teto = c.op === '<=';
    const faixa = c.low != null && c.high != null && c.high > c.low ? `<i class="cm-faixa" style="left:${x(c.low)};width:${x(c.high - c.low)}"></i>` : '';
    const passou = teto && c.current > c.value ? `<i class="cm-passou" style="left:${x(c.value)};width:${x(c.current - c.value)}"></i>` : '';
    return `<li class="cm-regua"><b${dica(faixa ? `Até março, provável entre ${num(c.metric, c.low)} e ${num(c.metric, c.high)}` : '')}>${E(maiuscula(c.label))}</b><span class="cm-num">${num(c.metric, c.current)}</span><span class="cm-trilho" aria-hidden="true"><i class="cm-cheio${c.state === 'met' ? ' cm-ok' : ''}" style="width:${x(teto ? Math.min(c.current, c.value) : c.current)}"></i>${passou}${faixa}<i class="cm-meta" style="left:${x(c.value)}"></i></span><span class="leve">${maiuscula(alvo(c))}</span></li>`;
  }
  function tituloCliente(p, ctx) {
    const n = E(ctx.nome(p.tenant));
    if (p.status === 'paused') return `${n}: ${E(minuscula(p.paused || 'Projeto parado'))}`;
    return p.status === 'not_started' ? `${n} ainda não começou` : n;
  }
  function serie(p) {
    const fee = p.targets.find(t => t.metric === 'physician_fee_month'), meta = p.targets.find(t => t.metric === 'roas'), linha = (fee && fee.value) || CASE_PEQUENO;
    const topo = Math.max(linha, ...p.months.map(m => m.fee || 0)) * 1.05, alto = v => ((v || 0) / topo * 100).toFixed(1) + '%', emCurso = (p.updated_at || '').slice(0, 7);
    const mes = m => `<li${m.month === emCurso ? ' class="cm-curso" data-dica="Mês em curso" tabindex="0"' : ''}><span class="cm-coluna"><i style="height:${alto(m.fee)}"></i></span><b>${!m.fee ? (m.fee == null ? 'sem dado' : '0') : (m.fee / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' mil'}</b><span>ROAS ${roas(m.roas)}</span><span class="leve">${nomeMes(m.month)}</span></li>`;
    return `<section><h2>Honorário e ROAS</h2><div class="cm-serie"><ul>${p.months.map(mes).join('')}</ul><p class="cm-linha" style="--alto:${linha / topo}"><span>${num('physician_fee_month', linha)}${meta && fee && meta.value != null ? ` com ROAS ${num('roas', meta.value)}` : ''}</span></p></div></section>`;
  }
  function linhaObjetivo(g, d, ctx) {
    const x = g.change_id && d.porId.get(g.change_id);
    return x ? mudanca(x, d, ctx) : `<li class="cm-mud"><div><b>${E(g.text)}</b><span class="leve">Gravado por você</span></div><div></div></li>`;
  }
  const objetivos = {
    nome: 'Objetivos', porCliente: true, carrega, depois: liga,
    desenha(d, ctx) {
      const p = doCliente(d, ctx); if (!p) return semCliente(ctx);
      const metas = lista(p.goals), atuais = new Set(metas.map(g => g.change_id)), temSerie = p.months.length > 0;
      const outras = mudancasDe(d, ctx, DO_OBJETIVO).filter(x => !atuais.has(x.change_id));
      const criterios = (p.criteria.length ? p.criteria : p.targets).filter(c => !temSerie || !DA_SERIE.includes(c.metric));
      const fim = p.final_target && p.final_target.metrics && p.final_target.deadline ? `<p class="nota">${p.final_target.metrics.map(t => `${E(maiuscula(K.metrics[t.metric] || ''))}: ${alvo(t)}`).join(', ')} até ${dia(p.final_target.deadline)}/${E(p.final_target.deadline.slice(0, 4))}</p>` : '';
      const medidas = p.status === 'not_started' ? '' : `${marcos(p)}<div class="cm-duas">${temSerie ? serie(p) : ''}${criterios.length ? `<section><h2>Até março</h2><ul class="cm-reguas">${criterios.map(regua).join('')}</ul>${fim}</section>` : ''}</div>`;
      return `<h1${dica(p.status === 'not_started' ? '' : contexto(p))}>${tituloCliente(p, ctx)}</h1>${medidas}
${p.route ? `<section><h2>Próximo passo</h2><p class="cm-passo"><b${dica(p.route_why)}>${E(p.route)}</b></p></section>` : ''}
<section><h2>Objetivos</h2>${metas.length ? `<ul class="cm-muds">${metas.map(g => linhaObjetivo(g, d, ctx)).join('')}</ul>` : '<p class="sub">Nenhum objetivo registrado.</p>'}${noPainelAtual}</section>
${outras.length ? historico(outras, d, ctx, 'Mudanças', '') : ''}`;
    },
  };

  const CLASSE = { 'no ar': 'ar', 'em montagem': 'monta', travado: 'trava', desligado: 'fora' };
  const setup = {
    nome: 'Setup', porCliente: true, carrega, depois: liga,
    desenha(d, ctx) {
      const p = doCliente(d, ctx); if (!p) return semCliente(ctx);
      const por = new Map(lista(p.modules).map(m => [m.key, m])), conta = s => [...por.values()].filter(m => m.stage === s && K.modules[m.key]);
      const trava = conta('travado').length;
      const grupos = Object.entries(K.groups).map(([g, nome]) => [nome, Object.entries(K.modules).filter(([, m]) => m.group === g)]);
      const modulo = ([id, m]) => {
        const e = por.get(id), x = e && e.change_id && d.porId.get(e.change_id);
        return `<li class="cm-mod cm-${(e && CLASSE[e.stage]) || 'nada'}"><i aria-hidden="true"></i><b>${E(m.name)}</b><span>${E(maiuscula(e && e.stage) || 'Sem registro')}${x ? `, desde ${dia(x.source_date)}` : ''}</span></li>`;
      };
      return `<h1>${E(ctx.nome(p.tenant))} tem ${plural(conta('no ar').length, 'módulo', 'módulos')} no ar${trava ? ` <span class="s-piorou">e ${plural(trava, 'travado', 'travados')}</span>` : ''}</h1>
<div class="cm-grupos">${grupos.map(([nome, l]) => `<section><h3>${nome}</h3><ul>${l.map(modulo).join('')}</ul></section>`).join('')}</div>${noPainelAtual}
${historico(mudancasDe(d, ctx, ['module']), d, ctx, 'Mudanças', 'Nenhuma.')}`;
    },
  };

  function etapasDoCliente(p) {
    const dita = new Map(lista(p.steps).map(s => [s.key, s])), modulo = new Map(lista(p.modules).map(m => [m.key, m.stage]));
    const fases = new Map([...MAPA.steps.values()].map(e => [e.phase, { id: e.phase, name: e.phase_name }]));
    return [...fases.values()].map(f => {
      const etapas = [...MAPA.steps].filter(([, s]) => s.phase === f.id).map(([id, s]) => ({ id, ...s, estado: dita.has(id) ? dita.get(id).state : modulo.get(s.module) === 'no ar' ? 'coberta' : null, change_id: (dita.get(id) || {}).change_id }));
      const prontas = etapas.filter(e => e.estado === 'feita' || e.estado === 'coberta').length;
      return { ...f, etapas, prontas };
    });
  }
  const NOME_ETAPA = { feita: 'Feita', fazendo: 'Fazendo', travada: 'Travada', coberta: 'Módulo no ar' }, CLASSE_ETAPA = { feita: 'ar', coberta: 'ar', fazendo: 'monta', travada: 'trava' };
  const onboarding = {
    nome: 'Onboarding', porCliente: true, carrega, depois: liga,
    desenha(d, ctx) {
      const p = doCliente(d, ctx); if (!p) return semCliente(ctx);
      const fases = etapasDoCliente(p), aberta = fases.find(f => f.prontas < f.etapas.length && f.etapas.some(e => e.estado === 'travada')) || fases.find(f => f.prontas && f.prontas < f.etapas.length) || fases.find(f => f.prontas < f.etapas.length);
      const total = fases.reduce((s, f) => s + f.etapas.length, 0), prontas = fases.reduce((s, f) => s + f.prontas, 0);
      const etapa = e => { const x = e.change_id && d.porId.get(e.change_id); return `<li class="cm-mod cm-${CLASSE_ETAPA[e.estado] || 'nada'}"><i aria-hidden="true"></i><b>${E(e.name)}</b><span>${NOME_ETAPA[e.estado] || 'Sem prova'}${x ? `, ${dia(x.source_date)}` : ''}</span></li>`; };
      return `<h1${dica('Etapa conta como pronta quando uma atividade prova, ou quando o módulo dela já está no ar.')}>${E(ctx.nome(p.tenant))}: ${prontas} de ${total} etapas</h1>
<ol class="cm-fases">${fases.map(f => `<li><details${f === aberta ? ' open' : ''}><summary><span class="cm-fase">${E(f.name)}</span><span class="cm-barra" aria-hidden="true"><i style="width:${f.prontas / f.etapas.length * 100}%"></i></span><span class="cm-conta">${f.prontas} de ${f.etapas.length}</span></summary><ul>${f.etapas.map(etapa).join('')}</ul></details></li>`).join('')}</ol>
${historico(mudancasDe(d, ctx, ['step']), d, ctx, 'Mudanças', 'Nenhuma.')}`;
    },
  };

  window.Casca.tela('inicio', inicio);
  window.Casca.tela('objetivos', objetivos);
  window.Casca.tela('setup', setup);
  window.Casca.tela('onboarding', onboarding);
})();
