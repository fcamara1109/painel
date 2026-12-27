(function () {
  'use strict';
  const { E } = window.Casca, M = window.Mapa;
  const PARTES = ['tasks', 'proposal', 'results'];
  const NOME = { tasks: 'Tarefas em andamento', proposal: 'Próximo avanço', results: 'Resultado' };
  const PESO = { late: 0, unknown: 1, due_soon: 2, holiday: 3, ok: 4, paused: 5 };
  const SELO = {
    late: ['Atrasado', 'M2 3l5 5-5 5M9 3l5 5-5 5'], due_soon: ['Vencendo', 'M8 2.5v6l3.5 2.5'], unknown: ['Não dá para saber', 'M5.5 6a2.5 2.5 0 1 1 3.6 2.2Q8 8.8 8 10M8 13v.2'],
    ok: ['Em dia', 'M2 8.5l4 4 8-9'], holiday: ['Pausado pelo feriado', 'M5 3v10M11 3v10'], paused: ['Parado', 'M5 3v10M11 3v10'],
  };
  const PORQUE = { audio_lost: 'um áudio seu desse período se perdeu', meeting_not_recorded: 'houve reunião sem gravação nesse período', reading_stopped: 'a leitura das conversas está incompleta', no_start_date: 'falta a data em que o projeto começou' };
  const LIMITE = 15, FIM = 60, CORTE = 56, REFAZ = 4, MARCAS = [0, 5, 10, 15, 30, 45, 60];
  const pos = d => { const x = Math.max(0, Math.min(d, FIM)); return x <= LIMITE ? x / LIMITE * CORTE : CORTE + (x - LIMITE) / (FIM - LIMITE) * (100 - CORTE); };
  const dia = d => d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '';
  const dias = n => `${n} ${n === 1 ? 'dia' : 'dias'}`;
  const selo = (s, txt) => `<span class="selo ct-${s}"><svg class="ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="${SELO[s][1]}"/></svg>${E(txt || SELO[s][0])}</span>`;
  const soma = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const lista = l => l.join(', ').replace(/, ([^,]*)$/, ' e $1');

  const hojeDe = linhas => linhas.filter(p => p.due_at && p.days_since != null).map(p => soma(p.due_at, p.days_since - LIMITE))[0];
  function doCicloAtual(m, ps, hoje) {
    const falou = ps.map(p => p.last_at || '').sort().pop();
    return !!hoje && m.created_on > soma(hoje, -REFAZ) && (!!m.review || m.created_on > falou);
  }

  function monta(linhas, mensagens) {
    const por = {}, hoje = hojeDe(linhas);
    for (const l of linhas) (por[l.tenant] = por[l.tenant] || { id: l.tenant, partes: {} }).partes[l.part] = l.holiday_until && ['late', 'due_soon'].includes(l.state) ? { ...l, state: 'holiday' } : l;
    const msg = Object.fromEntries(mensagens.map(m => [m.tenant, { ...m, parts: JSON.parse(m.parts), bubbles: JSON.parse(m.bubbles), claims: JSON.parse(m.claims) || [], promises: JSON.parse(m.promises) || [] }]));
    return Object.values(por).map(c => {
      const ps = PARTES.map(p => c.partes[p]);
      const m = msg[c.id], pior = [...ps].sort((a, b) => PESO[a.state] - PESO[b.state] || (b.days_since || 0) - (a.days_since || 0))[0];
      return { ...c, ps, pior, estado: pior.state, volta: pior.holiday_until, msg: !pior.holiday_until && ['late', 'unknown', 'due_soon'].includes(pior.state) && m && m.review !== 'discarded' && doCicloAtual(m, ps, hoje) ? m : null };
    }).sort((a, b) => PESO[a.estado] - PESO[b.estado] || (b.pior.days_since || 0) - (a.pior.days_since || 0) || a.id.localeCompare(b.id));
  }

  const quando = p => p.state === 'unknown' ? `não dá para saber${p.last_at ? ' desde ' + dia(p.last_at) : ''}` : p.days_since == null ? 'sem data' : !p.last_at ? `nunca ouviu, em ${dias(p.days_since)}` : p.state === 'due_soon' ? `vence ${dia(p.due_at)}` : `há ${dias(p.days_since)}`;
  function falta(c) {
    const f = c.ps.filter(p => p.state !== 'ok');
    if (!f.length) return `<span class="ct-leve">Ouviu as três partes.${c.volta ? '' : ` A próxima vence ${dia(c.pior.due_at)}.`}</span>`;
    return f.sort((a, b) => PESO[a.state] - PESO[b.state] || b.days_since - a.days_since).map(p => `<span class="ct-f"><b>${NOME[p.part]}</b> ${quando(p)}</span>`).join('');
  }
  function rota(c, ctx, aberto) {
    const d = c.pior.days_since || 0, x = pos(d), fala = c.estado === 'unknown' ? 'sem como saber' : dias(d);
    const terra = `<i class="ct-terra" style="width:${Math.min(x, CORTE)}%"></i>`, perda = d > LIMITE ? `<i class="ct-perda${c.estado === 'unknown' || c.volta ? ' ct-nevoa' : ''}" style="left:${CORTE}%;width:${x - CORTE}%"></i>` : '';
    return `<li><button type="button" data-ct="${E(c.id)}" aria-expanded="${aberto}"${aberto ? ' class="ct-aqui"' : ''}>
      <span class="ct-quem"><b>${E(ctx.nome(c.id))}</b>${selo(c.estado)}</span>
      <span class="ct-mar" aria-hidden="true">${MARCAS.map(m => `<i class="ct-grade${m === LIMITE ? ' ct-linha' : ''}" style="left:${pos(m)}%"></i>`).join('')}${terra}${perda}<span class="ct-dias" style="left:${x}%">${fala}</span></span>
      <span class="ct-falta">${falta(c)}</span></button></li>`;
  }

  function origem(c) {
    const quem = c.ref.startsWith('msg:') ? 'Conversa' : c.ref.startsWith('evt:') ? 'Registro do projeto' : c.ref.startsWith('num:') ? 'Conta do painel' : /^https:/.test(c.ref) ? 'Reunião' : 'Documento do projeto';
    const data = c.when ? (c.when.length === 10 ? ' de ' + dia(c.when) : ' de ' + c.when.slice(5, 7) + '/' + c.when.slice(0, 4)) : '';
    return /^https:\/\/fathom\.video\//.test(c.ref) ? `<a href="${E(c.ref)}" target="_blank" rel="noopener">${quem}${E(data)}</a>` : quem + E(data);
  }
  function mensagem(c, ctx) {
    const m = c.msg;
    if (!m) {
      const texto = c.estado === 'paused' ? 'Cliente parado: sem prazo e sem mensagem.' : c.volta ? `Pausado pelo feriado. O prazo e as mensagens voltam em ${dia(c.volta)}.` : c.estado === 'ok' ? `Ninguém precisa escrever hoje. A mensagem fica pronta em ${dia(soma(c.pior.due_at, -2))}, 2 dias antes do prazo.` : 'Ainda não há mensagem pronta. Ela é escrita na próxima leitura, às 6h20.';
      return `<p class="limite">${texto}</p>`;
    }
    const linhas = m.bubbles.map((b, i) => {
      const cumpre = PARTES.filter(p => m.parts[p] === i), provas = m.claims.filter(k => k.kind !== 'proposal' && b.includes(k.text));
      const lado = cumpre.map(p => `<p class="ct-assunto"><b>${NOME[p]}</b>${selo(c.partes[p].state, c.partes[p].state === 'unknown' ? '' : c.partes[p].state === 'due_soon' ? 'vence ' + dia(c.partes[p].due_at) : c.partes[p].last_at ? (c.partes[p].state === 'ok' ? 'ouviu há ' : 'não ouve há ') + dias(c.partes[p].days_since) : 'nunca ouviu')}</p>`).join('');
      const prova = provas.length ? `<details><summary>${provas.length === 1 ? 'De onde veio' : `De onde vieram os ${provas.length} fatos`}</summary><ul>${provas.map(k => `<li><b>${E(k.text)}</b><q>${E(k.must)}</q><span>${origem(k)}</span></li>`).join('')}</ul></details>` : '';
      return `<li${cumpre.length ? ' class="ct-cumpre"' : ''}><p class="ct-balao">${E(b)}</p><div class="ct-lado">${lado}${prova}</div></li>`;
    }).join('');
    const enviada = m.review === 'approved' || m.review === 'edited';
    return `<div class="ct-acoes"><button type="button" class="acao" data-copia="ct-texto" aria-live="polite">Copiar a mensagem</button><p>${enviada ? 'Esta você já mandou.' : `Escrita em ${dia(m.created_on)}. Nada é enviado por aqui.`}</p></div>
      <div id="ct-texto" hidden>${E(m.bubbles.join('\n\n'))}</div><ol class="ct-carta">${linhas}</ol>
      ${m.promises.length ? `<h3>Ao mandar, você promete</h3><ul class="ct-promessas">${m.promises.map(p => `<li>${E(p)}</li>`).join('')}</ul>` : ''}`;
  }
  function ouviu(c) {
    return `<h3>O que ${c.estado === 'paused' ? 'ouviu' : 'já ouviu'} de você</h3><dl class="ct-ouviu">${c.ps.map(p => `<div><dt>${NOME[p.part]}${selo(p.state)}</dt><dd>${p.quote ? `<q>${E(p.quote)}</q><span>${dia(p.last_at)}, ${{ group: 'no grupo', private: 'no privado', meeting: 'em reunião' }[p.channel] || 'canal não informado'}. ${p.confirmed ? 'Você confirmou.' : 'Li assim, falta você confirmar.'}</span>` : '<span>Nenhuma frase encontrada nas conversas que consigo ler.</span>'}${p.state === 'unknown' ? `<span>Não dá para saber: ${PORQUE[p.unknown_why] || 'falta fonte'}.</span>` : ''}</dd></div>`).join('')}</dl>`;
  }
  function situacao(c) {
    const p = c.ps[0], t = [];
    if (p.last_ours_on) t.push(`Última fala sua: ${dia(p.last_ours_on)}.`);
    if (p.waiting_on === 'us') t.push(`Espera resposta sua desde ${dia(p.waiting_since)}.`);
    if (p.waiting_on === 'client') t.push(`Você perguntou em ${dia(p.waiting_since)} e ainda não teve resposta.`);
    return t.join(' ');
  }
  function titulo(ativos) {
    const n = s => ativos.filter(c => c.estado === s).length, total = ativos.length, partes = [];
    if (!total) return 'Nenhum cliente ativo.';
    if (ativos[0].volta) return `Contato pausado pelo feriado. <span class="calmo">Volta em ${dia(ativos[0].volta)}.</span>`;
    if (n('late') === total) return `Os ${total} clientes ativos passaram dos 15 dias.`;
    if (n('late')) partes.push(`${n('late')} de ${total} clientes ${n('late') === 1 ? 'passou' : 'passaram'} dos 15 dias.`);
    const calmo = [];
    if (n('due_soon')) calmo.push(`${n('due_soon')} vencendo.`);
    if (n('unknown')) calmo.push(`${n('unknown')} sem como saber.`);
    if (n('ok')) calmo.push(n('ok') === total ? `Os ${total} clientes ativos ouviram as três partes.` : `${n('ok')} em dia.`);
    return partes.join(' ') + (calmo.length ? ` <span class="${partes.length ? 'calmo' : ''}">${calmo.join(' ')}</span>` : '');
  }

  window.Casca.tela('contato', {
    nome: 'Contato', porCliente: false,
    async carrega(ctx) {
      const [linhas, mensagens] = await Promise.all([ctx.consulta('v2_contact_status', {}), ctx.consulta('v2_contact_message', {})]);
      return monta(linhas, mensagens);
    },
    desenha(clientes, ctx) {
      const ativos = clientes.filter(c => c.estado !== 'paused'), parados = clientes.filter(c => c.estado === 'paused');
      const aberto = clientes.find(c => c.id === ctx.parametros.c) || ativos[0] || clientes[0];
      const lido = clientes[0] && clientes[0].pior.read_until, prontas = ativos.filter(c => c.msg && !c.msg.review).length;
      const eixo = `<div class="ct-eixo" aria-hidden="true"><span></span><span class="ct-regua">${MARCAS.map(m => `<i class="${m === LIMITE ? 'ct-boia' : ''}" style="left:${pos(m)}%">${m === LIMITE ? '<svg viewBox="0 0 24 26"><path d="M12 1v6M7 7h10l3 11H4z"/><path d="M1 22q3-3 5.5 0t5.5 0 5.5 0T23 22"/></svg>15 dias' : m === FIM ? '60+' : m}</i>`).join('')}</span><span></span></div>`;
      return `<h1>${titulo(ativos)}</h1>
        <p class="sub">${prontas ? `${prontas === 1 ? 'Uma mensagem pronta' : prontas + ' mensagens prontas'} para você ler, copiar e mandar.` : ativos.some(c => c.volta) ? 'Até lá, nenhum prazo é cobrado e nenhuma mensagem é preparada.' : 'Nenhuma mensagem pronta agora.'} Conversas lidas até ${dia(lido)}.</p>
        ${M.moldura(`${eixo}<ol class="ct-rotas">${ativos.map(c => rota(c, ctx, c === aberto)).join('')}</ol>`, 'ct-mapa')}
        <ul class="legenda ct-legenda"><li><i class="ct-terra"></i>dias sem ouvir a parte mais antiga</li>${ativos.some(c => c.volta) ? '<li><i class="ct-perda ct-nevoa"></i>mais de 15 dias, sem cobrança no feriado</li>' : '<li><i class="ct-perda"></i>passou da boia dos 15 dias</li>'}${!ativos.some(c => c.volta) && ativos.some(c => c.estado === 'unknown') ? '<li><i class="ct-perda ct-nevoa"></i>sem como saber</li>' : ''}</ul>
        ${parados.length ? `<p class="nota">Parados, sem prazo: ${lista(parados.map(c => `<button type="button" class="limpa" data-ct="${E(c.id)}">${E(ctx.nome(c.id))}</button>`))}.</p>` : ''}
        <section id="ct-aberto" tabindex="-1" aria-labelledby="ct-nome"><h2 id="ct-nome">${E(ctx.nome(aberto.id))}</h2><p class="sub">${situacao(aberto)}</p>${mensagem(aberto, ctx)}${ouviu(aberto)}</section>`;
    },
    depois(raiz, dados, ctx) {
      raiz.querySelectorAll('[data-ct]').forEach(b => b.addEventListener('click', () => {
        ctx.muda({ c: b.dataset.ct }, { novaPagina: true });
        requestAnimationFrame(() => setTimeout(() => { const s = document.getElementById('ct-aberto'); if (s) { s.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); s.focus({ preventScroll: true }); } }, 60));
      }));
    },
  });
})();
