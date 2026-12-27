(function () {
  'use strict';
  const N = window.Nucleo, M = window.Mapa, G = window.Girassol, E = window.Casca.E, info = window.Casca.info, C = N.CANAIS;
  const nf = c => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }), F0 = nf(0), F1 = nf(1), F2 = nf(2);
  const VAZIO = '<span class="nada" title="Não se aplica">·</span>';
  const n0 = v => v == null ? VAZIO : F0.format(v), rs = v => v == null ? VAZIO : 'R$ ' + F0.format(v), rs2 = v => v == null ? VAZIO : 'R$ ' + F2.format(v), x2 = v => v == null ? VAZIO : F2.format(v), pct = v => v == null ? VAZIO : F0.format(v * 100) + '%';
  const sinal = (v, f) => (v > 0 ? '+' : v < 0 ? '−' : '') + f(Math.abs(v));
  const plural = (n, um, mais) => `${n0(n)} ${Math.round(n) === 1 ? um : mais}`;
  const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const mesN = m => MES[+m.slice(5, 7) - 1], dia = n => N.iso(n).slice(8, 10) + '/' + N.iso(n).slice(5, 7);
  const diaCheio = n => dia(n) + '/' + N.iso(n).slice(0, 4);
  const SELO = { melhorou: ['Melhorou', 'M2 11 8 5l6 6'], piorou: ['Piorou', 'M2 5l6 6 6-6'], igual: ['Sem mudança clara', 'M2 8h12'], cedo: ['Cedo para dizer', 'M8 2a6 6 0 1 0 .01 0'] };
  const selo = s => `<span class="selo s-${s}"><svg class="ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.6"${s === 'cedo' ? ' stroke-dasharray="2.4 2.4"' : ''} aria-hidden="true"><path d="${SELO[s][1]}"/></svg>${SELO[s][0]}</span>`;
  const marca = (s, dica) => `<span class="sinal s-${s}" role="img" aria-label="${E(dica)}"${dica ? ` data-dica="${E(dica)}" tabindex="0"` : ''}><svg class="ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.6"${s === 'cedo' ? ' stroke-dasharray="2.4 2.4"' : ''} aria-hidden="true"><path d="${SELO[s][1]}"/></svg></span>`;
  const honorario = (r, f) => r.semHonorario ? '<span class="leve">não informado</span>' : f(r.fee);
  const novos = r => r.semHonorario ? '<span class="leve">não informado</span>' : n0(r.novos);
  const AN = {
    aquisicao: { nome: 'Aquisição', valor: r => r.agora.novos, fmt: n0, cmp: v => sinal(v, n => F0.format(n)), taxa: 'cac', taxaFmt: rs, taxaNome: 'CAC', saldo: 'Pacientes a mais ou a menos' },
    rentabilidade: { nome: 'Rentabilidade', valor: r => r.agora.fee, fmt: rs, cmp: v => sinal(v, n => 'R$ ' + F0.format(n)), taxa: 'roas', taxaFmt: x2, taxaNome: 'ROAS', saldo: 'Honorário a mais ou a menos' },
  };
  const NIVEL = { ch: ['Origem', 'origem'], ca: ['Campanha', 'campanha'], ag: ['Grupo de anúncios', 'grupo'], kw: ['Palavra-chave', 'palavra'], pr: ['Procedimento', 'procedimento'], lo: ['Local', 'local'], mo: ['Pagamento', 'pagamento'] };
  const FILTROS = { ch: 'Origem', pr: 'Procedimento', lo: 'Local', mo: 'Pagamento', tp: 'Tipo de evento', atr: 'Atribuição', ca: 'Campanha', ag: 'Grupo de anúncios' };
  const PARAM_SQL = { ch: 'channels', pr: 'procedure', lo: 'location', mo: 'modality', tp: 'event_type', atr: 'attribution', ca: 'campaign', ag: 'ad_group' };
  const EVENTO = { lead_collect: 'Contato pelo site', first_message: 'Primeira mensagem', scheduled: 'Agendamento', attended: 'Atendimento', upsell: 'Upsell', referral: 'Encaminhamento' };
  const aberto = { filtros: false, detalhe: false, passagens: false, completed: false, marked: false };
  const ui = { grao: 'month', aba: 'custo', modo: 'volumes' };
  const listas = {};
  const base = {};

  const artigo = v => v === 'doctoralia' ? 'A' : 'O';
  const nomeV = (campo, v) => campo === 'ch' ? C[v] || v : campo === 'tp' ? EVENTO[v] || v : v;
  const curto = s => E(s).replace(/([_/|])/g, '$1<wbr>');
  const diaMes = n => N.iso(n).slice(5).split('-').reverse().join('/');
  const mesParcial = (q, j) => j.de > N.num(q + '-01') ? `desde ${diaMes(j.de)}` : j.ate < N.num(N.somaMes(q, 1) + '-01') - 1 ? `até ${diaMes(j.ate)}` : '';
  const fimDoMes = (m, hoje) => Math.min(N.num(N.somaMes(m, 1) + '-01') - 1, hoje);
  function periodos(b) {
    const h = b.hoje, m = N.mesDe(h), ini = k => N.num(N.somaMes(m, k) + '-01');
    const l = [['tres', 'Últimos 3 meses', ini(-2), h], ['este', 'Este mês', ini(0), h], ['passado', 'Mês passado', ini(-1), ini(0) - 1], ['seis', 'Últimos 6 meses', ini(-5), h], ['ano', 'Este ano', N.num(m.slice(0, 4) + '-01-01'), h], ['todo', 'Todo o período', b.ini, h]];
    for (let q = m; q >= N.mesDe(b.ini); q = N.somaMes(q, -1)) l.push([q, `${mesN(q)} de ${q.slice(0, 4)}`, N.num(q + '-01'), fimDoMes(q, h)]);
    return l;
  }

  function inicial(ctx) { const c = ctx.clientes.find(x => x.tenant === ctx.cliente); return c && AN[c.initial_analysis] ? c.initial_analysis : 'aquisicao'; }
  function modelo(dados, ctx) {
    const p = ctx.parametros, chave = ctx.cliente + (p.base === 'lead' ? 'L' : 'E');
    if (!base[chave] || base[chave].de !== dados) base[chave] = { de: dados, b: N.preparar(dados, ctx.hoje, p.base === 'lead' ? 'lead' : 'event') };
    const b = base[chave].b, per = periodos(b), an = AN[p.an] ? p.an : inicial(ctx);
    let sel = per.find(x => x[0] === p.per) || per[0];
    if (p.per === 'livre' && p.de && p.ate) sel = ['livre', `${diaCheio(N.num(p.de))} a ${diaCheio(N.num(p.ate))}`, N.num(p.de), Math.min(N.num(p.ate), b.hoje)];
    const filtro = p.f || {}, no = N.caminhoQueCabe(p.no || [], filtro), j = N.janela(b, sel[2], sel[3]), a = AN[an];
    const m = { b, per, an, a, sel, filtro, no, j, base: p.base === 'lead' ? 'lead' : 'event', cliente: ctx.cliente, limite: null };
    m.total = N.julgar(b, j, filtro, an);
    m.origens = N.origens(b, j, filtro, an);
    if (!no.length) { m.partes = m.origens; m.campo = 'ch'; m.foco = m.total; m.f = filtro; return m; }
    m.origem = m.origens.find(x => x.valor === no[0][1]) || Object.assign({ campo: 'ch', valor: no[0][1] }, N.julgar(b, j, Object.assign({}, filtro, { ch: no[0][1] }), an));
    m.f = Object.assign({}, filtro, Object.fromEntries(no));
    const separa = no.every(([c]) => N.divideGasto(c)), regua = separa && m.origem.antes && m.origem.esperado != null ? { antes: m.origem.antes, base: m.origem.base, filtro: Object.assign({}, filtro, { ch: no[0][1] }) } : null;
    m.foco = no.length === 1 ? m.origem : N.julgar(b, j, m.f, an, regua);
    const ult = no[no.length - 1][0], temMidia = C[no[0][1]] && /_ads$/.test(no[0][1]);
    m.campo = temMidia ? { ch: 'ca', ca: 'ag', ag: 'kw' }[ult] : { ch: 'pr', pr: 'mo' }[ult];
    if (m.campo === 'kw' && (b.iniPalavra == null || j.ate < b.iniPalavra)) { m.limite = 'O Google só começou a guardar gasto por palavra depois deste período. Dá para ir até o grupo.'; m.campo = null; }
    m.partes = m.campo ? N.dentro(b, j, Object.assign({}, m.origem, { filtro: Object.assign({}, filtro, { ch: no[0][1] }) }), m.f, an, m.campo) : [];
    if (m.campo === 'pr') m.limite = `Quem chega ${no[0][1] === 'direct' ? 'direto' : 'pela ' + E(C[no[0][1]] || no[0][1])} não traz campanha nem palavra. Daqui, dá para separar por procedimento e depois por forma de pagamento.`;
    if (m.campo === 'mo') m.limite = 'Depois da forma de pagamento, o caminho termina: o próximo passo é a lista de pacientes, no fim da página.';
    if (!m.campo && !m.limite) m.limite = ult === 'kw' ? 'A palavra-chave é o último nível. Quem veio por ela está na lista de pacientes, no fim da página.' : 'Este é o último nível. Quem são os pacientes está na lista, no fim da página.';
    if (m.campo === 'kw' && m.f.ca !== N.MENSALIDADE) {
      const semKw = N.soma(b, j.de, j.ate, m.f), comKw = m.partes.reduce((s, x) => s + x.agora.novos, 0);
      m.semPalavra = Math.max(0, semKw.novos - comKw);
      if (j.hDe < b.iniPalavra) m.limite = `Gasto por palavra existe desde ${diaCheio(b.iniPalavra)}.`;
    }
    return m;
  }

  const texto = html => html.replace(/<[^>]*>/g, '');
  function comparacao(m) {
    const { j } = m; if (!j.temHist) return `De ${diaCheio(j.de)} a ${diaCheio(j.ate)}, sem história antes para comparar`;
    return `De ${diaCheio(j.de)} a ${diaCheio(j.ate)}, contra o ritmo de ${diaCheio(j.hDe)} a ${diaCheio(j.hAte)}`;
  }
  function porque(x, a) {
    if (x.selo === 'melhorou' || x.selo === 'piorou') return `${Math.min(99, Math.floor(x.certeza * 100))}% de chance de não ser acaso`;
    if (x.selo === 'igual') return 'A diferença cabe no acaso';
    if (x.porque === 'sem_historico') return 'Sem história antes para comparar';
    if (x.porque === 'sem_honorario') return 'Falta honorário informado para comparar';
    if (x.porque === 'historico_sem_honorario') return 'Falta honorário na história para comparar';
    if (x.porque === 'parado') return 'Sem gasto no período';
    return 'Poucos pacientes para separar do acaso';
  }
  function esperado(x, a) {
    if (x.esperado == null || x.porque === 'sem_historico' || (x.antes && !x.antes.novos && !x.esperado)) return '';
    return `No ritmo antigo seriam ${a.fmt(x.esperado)}`;
  }
  function porqueDaTaxa(r, a) {
    if (r.gastoInteiro && r.spend) return 'O gasto não se separa';
    if (!r.spend) return 'Sem gasto';
    if (r.honorarioFalho) return 'Não informado';
    return a.taxa === 'cac' ? 'Sem pagante' : 'Sem honorário';
  }
  const taxa = (r, a) => { const q = N.semGastoAlheio(r); return q[a.taxa] == null || r.honorarioFalho ? null : a.taxaFmt(q[a.taxa]); };
  function dicaDe(x, a, m) {
    const e = x.agora, falta = e.semValor && !e.semHonorario ? `${plural(e.semValor, 'atendimento sem honorário informado fica', 'atendimentos sem honorário informado ficam')} fora da soma` : '';
    return texto([SELO[x.selo][0], porque(x, a), esperado(x, a), x.desde ? `${x.selo === 'piorou' ? 'Caiu' : 'Subiu'} a partir de ${mesN(x.desde)}` : '', m ? comparacao(m) : '', falta].filter(Boolean).join('. ') + '.');
  }

  const taxaTotal = v => v > 0 && v < .1 ? `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(v * 100)}%` : pct(v);
  const CUSTO = { leads: r => r.spend && r.leads ? r.spend / r.leads : null, marked: r => r.spend && r.marked ? r.spend / r.marked : null, scheduled: r => r.spend && r.scheduled ? r.spend / r.scheduled : null, completed: r => r.cpr, novos: r => r.cac };
  const ETAPAS = [['leads', 'Contatos', 'contato'], ['scheduled', 'Agendados', 'agendado'], ['completed', 'Atendidos', 'atendido'], ['novos', 'Pacientes novos', 'paciente novo']];
  const volume = (r, k) => k === 'novos' && r.semHonorario ? null : r[k];
  const parteDosContatos = (r, k) => { const v = volume(r, k); return r.leads && v != null ? v / r.leads : null; };
  const MODO = {
    volumes: ['Volume', volume, n0, (n) => `${n} no período`],
    conversoes: ['Conversão', parteDosContatos, taxaTotal, (n) => `${n}: parte de todos os contatos do período`],
    custo: ['Custo', (r, k) => CUSTO[k](r), rs, (n, um) => `Gasto do período dividido por ${um === 'contato' ? 'contatos' : um === 'paciente novo' ? 'pacientes novos' : um + 's'}`],
  };
  const UNIDADE = { volumes: e => e === 1 ? 'Cada semente é uma pessoa' : `Cada semente são ${F0.format(e)} pessoas`, conversoes: () => 'Cada semente é 1 em cada 100 contatos', custo: e => `Cada semente é R$ ${F0.format(e)}` };
  const doGirassol = m => { const r = N.semGastoAlheio(m.foco.agora), v = ETAPAS.map(([k]) => MODO[ui.modo][1](r, k)); return { v, sementes: v.map(x => x == null ? 0 : ui.modo === 'conversoes' ? x * 100 : x) }; };
  function escolha(nome, itens, atual, attr) { return `<div class="escolha" role="group" aria-label="${nome}">${itens.map(([k, t]) => `<button type="button" data-${attr}="${k}" aria-pressed="${k === atual}">${t}</button>`).join('')}</div>`; }
  const grande = (rotulo, valor, falta, extra = '', dica = '') => `<div class="grande"><span class="rotulo">${rotulo}${info(dica)}</span><p>${valor == null ? `<span class="falta">${falta}</span>` : `<strong>${valor}</strong>`}${extra}</p></div>`;

  function aquisicao(m) {
    const r = m.foco.agora, a = m.a, [, , fmt, dica] = MODO[ui.modo], { v, sementes } = doGirassol(m), esc = G.plano(sementes).escala, total = parteDosContatos(r, 'novos');
    return `<section class="abre"><div class="numeros">
<div class="cac">${grande('CAC', taxa(r, a), porqueDaTaxa(r, a), marca(m.foco.selo, dicaDe(m.foco, a, m)))}</div>
<div class="total">${grande('Conversão total', total == null ? null : taxaTotal(total), r.leads ? 'Não informado' : 'Sem contato', '', 'Pacientes novos divididos pelos contatos do mesmo período.')}</div>
<div class="funil">${escolha('Ver o funil por', Object.entries(MODO).map(([k, x]) => [k, x[0]]), ui.modo, 'modo')}
<ol class="quatro">${ETAPAS.map(([k, n, um], i) => `<li class="et-${i}" tabindex="0" data-etapa="${i}" data-dica="${E(dica(n, um))}."><svg viewBox="-13 -13 26 26" aria-hidden="true">${G.forma(i, 10.5)}</svg><span>${n}</span><b>${v[i] == null ? VAZIO : fmt(v[i])}</b></li>`).join('')}</ol></div></div>
${G.desenha(sementes, ETAPAS.map(([, n], i) => v[i] == null ? '' : E(`${n}: ${texto(fmt(v[i]))}. ${UNIDADE[ui.modo](esc)}.`)))}</section>`;
  }

  const MARCO = [['pagante', '1º pagante', 'O primeiro paciente que pagou'], ['dois', '2 pagantes', 'Dois ou mais pacientes pagantes'], ['pequeno', 'Case pequeno', 'Honorário acima de R$ 4 mil com ROAS acima de 4 por 2 meses seguidos, em meses fechados'], ['grande', 'Case grande', 'Honorário de R$ 8 mil com ROAS 5 em um mês fechado']];
  function rentabilidade(m) {
    const r = m.foco.agora, a = m.a, q = m.marcos;
    const figs = M.arquipelago(MARCO.map(([k], i) => ({ agora: i + 1, antes: 0, s: q[k] ? 'meta' : 'espera', petalas: q[k] ? 3 + i * 2 : 0 })), { w: 150, h: 150 });
    return `<section class="dois">${grande('Honorário', r.semHonorario ? null : rs(r.fee), 'Não informado', marca(m.foco.selo, dicaDe(m.foco, a, m)))}${grande('ROAS', taxa(r, a), porqueDaTaxa(r, a), '', 'Honorário dividido pelo gasto em anúncio do mesmo período.')}</section>
<section><h2>Marcos</h2><ol class="marcos">${MARCO.map(([k, n, d], i) => `<li tabindex="0" class="${q[k] ? 'foi' : 'falta'}" data-dica="${d}. Conta toda a história do cliente, sem filtro.">${figs[i]}<b>${n}</b><span>${q[k] ? `${mesN(q[k])} de ${q[k].slice(0, 4)}` : 'ainda não'}</span></li>`).join('')}</ol></section>`;
  }

  function mapa(m) {
    const a = m.a, pesaram = m.partes.filter(x => a.valor(x) || x.esperado), itens = m.campo === 'ch' ? m.partes : (pesaram.length ? pesaram : m.partes).slice().sort((p, q) => Math.abs(q.pesa) - Math.abs(p.pesa) || q.agora.spend - p.agora.spend).slice(0, 4);
    if (!itens.length) return m.limite ? '' : '<p class="sub">Nenhum paciente nem gasto neste recorte.</p>';
    const rent = m.an === 'rentabilidade', figs = M.arquipelago(itens.map(x => ({ agora: a.valor(x), antes: x.esperado || 0, s: x.selo, num: x.agora.semHonorario ? '?' : a.fmt(a.valor(x)), petalas: rent ? N.semGastoAlheio(x.agora).roas || 0 : undefined })), { min: rent ? 1000 : 3 });
    const cel = (x, i) => `<li><button type="button" class="lugar" data-desce="${E(x.campo)}|${E(x.valor)}" data-dica="${E(dicaDe(x, a))}">${figs[i]}<span class="placa"><b>${curto(nomeV(x.campo, x.valor))}</b><span class="taxa">${a.taxaNome} <strong>${taxa(x.agora, a) || VAZIO}</strong> ${marca(x.selo, '')}</span></span></button></li>`;
    const chave = info(`Altura: ${rent ? 'honorário' : 'pacientes novos'}.${rent ? ' Pétalas: ROAS.' : ''} Linha pontilhada: o que o ritmo antigo traria. Verde escuro melhorou, vermelho piorou.${m.campo === 'ch' ? '' : ' Até quatro partes; a tabela tem todas.'} Origem com gasto se compara por real gasto; sem gasto, por dia.${m.campo === 'ch' ? '' : N.divideGasto(m.campo) ? ' O ritmo é o da origem inteira.' : ' O ritmo é o que cada parte tinha antes.'}`);
    return `<section><h2>${rent ? 'Honorário e ROAS' : 'Pacientes novos e CAC'} ${m.campo === 'ch' ? 'por origem' : { ca: 'por campanha', ag: 'por grupo', kw: 'por palavra', pr: 'por procedimento', mo: 'por pagamento' }[m.campo]}${chave}</h2><ul class="lugares q${itens.length}">${itens.map(cel).join('')}</ul></section>`;
  }
  function meses(m) {
    const a = m.a, b = m.b, lista = [];
    for (let q = N.mesDe(b.ini); q <= N.mesDe(b.hoje); q = N.somaMes(q, 1)) lista.push(q);
    const vis = lista.slice(-12), itens = vis.map(q => { const j = N.janela(b, Math.max(b.ini, N.num(q + '-01')), fimDoMes(q, b.hoje)); return Object.assign({ q, parte: mesParcial(q, j), no: j.de >= m.j.de && j.ate <= m.j.ate }, N.julgar(b, j, m.f, m.an)); });
    if (itens.length < 2) return '';
    const rent = m.an === 'rentabilidade', figs = M.arquipelago(itens.map(x => ({ agora: a.valor(x), antes: x.porque === 'sem_historico' ? 0 : x.esperado || 0, s: x.selo, petalas: rent ? x.agora.roas || 0 : undefined })), { w: 150, h: 190 });
    return `<section><h2>Por mês</h2><ol class="meses">${itens.map((x, i) => `<li${x.no ? ' class="dentro"' : ''}><button type="button" data-per="${x.q}" data-dica="${E(dicaDe(x, a))}">${figs[i]}<b>${x.parte || mesN(x.q)} ${marca(x.selo, '')}</b><strong>${rent ? honorario(x.agora, rs) : novos(x.agora)}</strong><span>${a.taxaNome} ${taxa(x.agora, a) || VAZIO}</span></button></li>`).join('')}</ol></section>`;
  }

  const PASSO = { spend: ['Contatos por R$ 100', v => F1.format(v * 100)], leads: ['Contatos que agendam', pct], scheduled: ['Agendados pela primeira vez que pagam a consulta', pct] };
  function passagens(m) {
    const l = N.passagens(m.b, m.j, m.f).filter(p => p.agora != null || p.falta); if (!l.length) return '';
    const calma = m.foco.selo === 'cedo';
    const st = p => calma ? 'cedo' : N.seloDaEtapa(p);
    return `<details data-bloco="passagens"${aberto.passagens ? ' open' : ''}><summary>As mesmas pessoas em ${N.PRAZO} dias</summary>${aberto.passagens ? `<p class="sub">Prazo completo${info(`Quem entrou há menos de ${N.PRAZO} dias ainda não conta.`)}</p><ol class="etapas">${l.map(p => `<li data-dica="${p.antes == null ? 'Sem história antes' : 'Antes: ' + texto(PASSO[p.de][1](p.antes))}. ${SELO[st(p)][0]}." tabindex="0"><span>${PASSO[p.de][0]}</span><b>${p.falta ? 'não informado' : PASSO[p.de][1](p.agora)} ${marca(st(p), '')}</b></li>`).join('')}</ol>` : ''}</details>`;
  }

  function devolve(m) {
    if (m.an !== 'rentabilidade') return '';
    const r = m.foco.agora, p = [['novo', 'Primeira visita'], ['upsell', 'Exame ou cirurgia depois'], ['recorrente', 'Novas consultas']], tot = r.fee || 1;
    const comp = r.fee ? `<div class="faixas" aria-hidden="true">${p.map(([k]) => `<i class="fx-${k}" style="width:${(r[k] / tot * 100).toFixed(2)}%"></i>`).join('')}</div><ul class="partes">${p.map(([k, t]) => `<li><i class="fx-${k}"></i><span>${t}</span><b>${rs(r[k])}</b><span class="leve">${pct(r[k] / tot)}</span></li>`).join('')}</ul>` : '';
    const s = N.safra(m.b, m.f), cac = N.taxaConfiavel(N.soma(m.b, m.b.ini, m.b.hoje, m.f), 'cac');
    let curva = '';
    if (s.length > 1) {
      const W = 640, H = 250, L = 8, B = 34, max = Math.max(...s.map(x => x.valor), cac || 0) * 1.25, px = i => L + 40 + i * (W - L - 110) / (s.length - 1), py = v => H - B - v / max * (H - B - 16);
      const fim = s[s.length - 1];
      curva = `<svg class="curva" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cada paciente trouxe ${F0.format(s[0].valor)} reais no primeiro mês e ${F0.format(fim.valor)} reais até o mês ${fim.mes + 1}."><path class="chao" d="M0 ${H - B}H${W}"/>${cac ? `<path class="litoral" d="M0 ${py(cac)}H${W}"/><text x="${W}" y="${py(cac) + 28}" text-anchor="end">custou trazer: R$ ${F0.format(cac)}</text>` : ''}<path class="traco" d="M${s.map((x, i) => px(i).toFixed(1) + ' ' + py(x.valor).toFixed(1)).join('L')}"/>${s.map((x, i) => `<circle cx="${px(i)}" cy="${py(x.valor)}" r="5"><title>Mês ${x.mes + 1}: R$ ${F0.format(x.valor)}, ${x.n} pacientes</title></circle><text x="${px(i)}" y="${H - 10}" text-anchor="middle">${i ? x.mes + 1 : 'mês 1'}</text>`).join('')}<text class="forte" x="0" y="${py(s[0].valor) - 22}">R$ ${F0.format(s[0].valor)}</text><text class="forte" x="${px(s.length - 1)}" y="${py(fim.valor) - 22}" text-anchor="middle">R$ ${F0.format(fim.valor)}</text></svg>`;
    }
    const base10 = s.length > 1 ? `Toda a história, não só o período. O mês 1 é a média de ${n0(s[0].n)} pacientes; o último, de ${n0(s[s.length - 1].n)}.` : '';
    if (!comp && !curva) return '';
    return `<section class="devolve${comp && curva ? '' : ' so'}">${comp ? `<div><h2>De onde veio o honorário</h2>${comp}</div>` : ''}${curva ? `<div><h2>Honorário por paciente no tempo${info(base10)}</h2>${curva}</div>` : ''}</section>`;
  }

  function tabelaPartes(m) {
    if (!m.partes.length) return '';
    const a = m.a, nomeC = NIVEL[m.campo][0], fechaKw = m.campo === 'kw';
    const gasto = ['Gasto', r => rs(r.spend || null)], devolve = [['Honorário', r => honorario(r, rs)], ['ROAS', r => x2(r.roas)]], passos = [['Cliques', r => r.clicks ? n0(r.clicks) : VAZIO], ['Contatos', r => n0(r.leads)], ['Agendados', r => n0(r.scheduled)], ['Atendidos', r => n0(r.completed)], ['Pacientes novos', novos], ['CAC', r => rs(r.cac)]];
    const cols = m.an === 'rentabilidade' ? [gasto, ...devolve, ...passos] : [gasto, ...passos, ...devolve];
    const linhas = m.partes, somado = linhas.reduce((s, x) => s + Math.round(x.pesa || 0), 0), somaDifere = m.foco.delta != null && Math.abs(somado - Math.round(m.foco.delta)) >= 1;
    const soArredonda = m.foco.delta != null && Math.abs(linhas.reduce((s, x) => s + (x.pesa || 0), 0) - m.foco.delta) < 0.5;
    const celula = (c, x) => c[1](N.semGastoAlheio(x.agora));
    const pesa = x => x.pesa == null || (x.esperado == null && x.porque !== 'parado') || x.porque === 'sem_historico' ? VAZIO : a.cmp(m.an === 'aquisicao' ? Math.round(x.pesa) : x.pesa);
    const nota = [somaDifere ? m.campo === 'ch' ? 'Cada origem é comparada com o ritmo dela, e o total com o de todas juntas: a primeira coluna não soma exatamente o total.' : soArredonda ? 'Números arredondados: a soma pode diferir um pouco do total.' : `Parte da história não traz ${nomeC.toLowerCase()} e entra só no total.` : '',
      fechaKw && m.semPalavra ? `${plural(m.semPalavra, 'paciente novo veio', 'pacientes novos vieram')} sem a palavra registrada e ${m.semPalavra === 1 ? 'entra' : 'entram'} só no total.` : '',
      'Atendidos podem passar de agendados: quem agendou antes do período conta só em atendidos. Direto é quem chegou sem anúncio nem Doctoralia. Paciente novo é o primeiro atendimento pago.'].filter(Boolean).join(' ');
    return `<section><h2>${{ ch: 'Por origem', ca: 'Por campanha', ag: 'Por grupo de anúncios', kw: 'Por palavra-chave', pr: 'Por procedimento', mo: 'Por forma de pagamento' }[m.campo]}${info(nota)}</h2><div class="tabela" tabindex="0" role="region" aria-label="${nomeC}"><table class="fixa"><thead><tr><th scope="col">${nomeC}</th><th scope="col">Situação</th><th scope="col" class="n">${a.saldo}</th>${cols.map(c => `<th scope="col" class="n">${c[0]}</th>`).join('')}</tr></thead><tbody>${linhas.map(x => `<tr><th scope="row"><button type="button" data-desce="${E(x.campo)}|${E(x.valor)}">${curto(nomeV(x.campo, x.valor))}</button></th><td>${selo(x.selo)}</td><td class="n">${pesa(x)}</td>${cols.map(c => `<td class="n">${celula(c, x)}</td>`).join('')}</tr>`).join('')}</tbody><tfoot><tr><th scope="row">Total</th><td>${selo(m.foco.selo)}</td><td class="n">${pesa(Object.assign({ pesa: m.foco.delta }, m.foco))}</td>${cols.map(c => `<td class="n">${celula(c, m.foco)}</td>`).join('')}</tr></tfoot></table></div></section>`;
  }

  const ABAS = {
    custo: ['Custo', [['Gasto', r => rs2(r.spend || null)], ['Custo por contato', r => rs2(CUSTO.leads(r))], ['Custo por marcado', r => rs2(CUSTO.marked(r))], ['Custo por agendamento', r => rs2(CUSTO.scheduled(r))], ['Custo por atendido', r => rs2(CUSTO.completed(r))], ['CAC', r => rs2(CUSTO.novos(r))], ['Honorário', r => honorario(r, rs2)], ['ROAS', r => x2(r.roas)]]],
    conversoes: ['Conversões', [['Clique que vira contato', r => r.clicks ? pct(r.leads / r.clicks) : VAZIO], ['Contato que marca', r => r.leads ? pct(r.marked / r.leads) : VAZIO], ['Marcado que agenda', r => r.marked ? pct(r.scheduled / r.marked) : VAZIO], ['Agendado que é atendido', r => r.scheduled ? pct(r.completed / r.scheduled) : VAZIO], ['Atendido com upsell', r => r.completed ? pct(r.upsells / r.completed) : VAZIO]]],
    volumes: ['Volumes', [['Impressões', r => n0(r.impressions || null)], ['Cliques', r => n0(r.clicks || null)], ['Contatos', r => n0(r.leads)], ['Marcados', r => n0(r.marked)], ['Agendados', r => n0(r.scheduled)], ['Atendidos', r => n0(r.completed)], ['Pacientes novos', novos], ['Upsell', r => n0(r.upsells)], ['Faturado', r => rs2(r.billed)], ['Honorário', r => honorario(r, rs2)]]],
  };
  const GRAO = { day: 'Dia', week: 'Semana', month: 'Mês' };
  function baldes(m) {
    const { de, ate } = m.j, l = [];
    for (let n = de; n <= ate;) {
      let z = n;
      if (ui.grao === 'week') z = n + (6 - (n + 3) % 7); else if (ui.grao === 'month') z = N.num(N.somaMes(N.mesDe(n), 1) + '-01') - 1;
      z = Math.min(z, ate); l.push([n, z]); n = z + 1;
    }
    return l.reverse();
  }
  function detalhe(m) {
    const cols = ABAS[ui.aba][1], rot = (a, z) => ui.grao === 'day' ? diaCheio(a) : ui.grao === 'month' ? `${mesN(N.mesDe(a))} de ${N.iso(a).slice(0, 4)}` : `${dia(a)} a ${dia(z)}`;
    return `<details data-bloco="detalhe"${aberto.detalhe ? ' open' : ''}><summary>Detalhe por dia, semana ou mês</summary>${aberto.detalhe ? `<div class="barra">${escolha('Medidas', Object.entries(ABAS).map(([k, v]) => [k, v[0]]), ui.aba, 'aba')}${escolha('Agrupar por', Object.entries(GRAO), ui.grao, 'grao')}${ui.aba === 'conversoes' ? info('Cada taxa divide pela etapa anterior no mesmo período e pode passar de 100%.') : ''}</div><div class="tabela" tabindex="0" role="region" aria-label="Detalhe"><table class="fixa"><thead><tr><th scope="col">${GRAO[ui.grao]}</th>${cols.map(c => `<th scope="col" class="n">${c[0]}</th>`).join('')}</tr></thead><tbody>${baldes(m).map(([a, z]) => { const r = N.semGastoAlheio(N.soma(m.b, a, z, m.f)); return `<tr><th scope="row">${rot(a, z)}</th>${cols.map(c => `<td class="n">${c[1](r)}</td>`).join('')}</tr>`; }).join('')}</tbody><tfoot><tr><th scope="row">Período</th>${cols.map(c => `<td class="n">${c[1](N.semGastoAlheio(m.foco.agora))}</td>`).join('')}</tr></tfoot></table></div>` : ''}</details>`;
  }

  const LISTA = {
    completed: ['Pacientes atendidos', [['metric_date', 'Data', 'd'], ['channel', 'Origem', 'c'], ['patient_name', 'Paciente'], ['procedure_name', 'Procedimento'], ['location', 'Local'], ['modality', 'Pagamento'], ['payer', 'Convênio'], ['attribution', 'Atribuição'], ['lead_campaign', 'Campanha'], ['lead_ad_group', 'Grupo'], ['billed_amount', 'Faturado', 'r'], ['physician_fee', 'Honorário', 'r']]],
    marked: ['Marcações', [['metric_date', 'Data', 'd'], ['channel', 'Origem', 'c'], ['marking_type', 'Tipo', 't'], ['patient_name', 'Paciente'], ['procedure_name', 'Procedimento'], ['location', 'Local'], ['modality', 'Pagamento'], ['payer', 'Convênio'], ['attribution', 'Atribuição'], ['lead_campaign', 'Campanha'], ['lead_ad_group', 'Grupo'], ['source', 'Quem marcou'], ['referred_to', 'Encaminhado para'], ['reason', 'Motivo']]],
  };
  function parametrosSql(m) {
    const p = { tenant: m.cliente, start_date: N.iso(m.j.de), end_date: N.iso(m.j.ate), basis: m.base };
    for (const [k, q] of Object.entries(PARAM_SQL)) { const v = m.f[k]; p[q] = v == null ? [] : [].concat(v); }
    return p;
  }
  const chaveLista = m => JSON.stringify(parametrosSql(m));
  function lista(m, qual) {
    const [nome, cols] = LISTA[qual], g = listas[qual], ok = g && g.chave === chaveLista(m);
    const cel = (l, [k, , t]) => { const v = l[k]; return v == null || v === '' ? VAZIO : t === 'd' ? diaCheio(N.num(v)) : t === 'c' ? E(C[v] || v) : t === 't' ? E(EVENTO[v] || v) : t === 'r' ? rs2(v) : E(v); };
    const grupoInteiro = m.f.kw ? `<p class="sub">Grupo de anúncios inteiro${info('A lista vai até o grupo de anúncios: não separa por palavra.')}</p>` : '';
    const corpo = !aberto[qual] ? '' : !ok ? '<p class="espera curta" role="status">Buscando a lista…</p>' : g.erro ? `<p class="sub" role="alert">A lista não chegou: ${E(g.erro)}</p>` : !g.linhas.length ? grupoInteiro + '<p class="sub">Ninguém neste recorte.</p>' : `${grupoInteiro}<div class="tabela alta" tabindex="0" role="region" aria-label="${nome}"><table><thead><tr>${cols.map(c => `<th scope="col"${c[2] === 'r' ? ' class="n"' : ''}>${c[1]}</th>`).join('')}</tr></thead><tbody>${g.linhas.map(l => `<tr>${cols.map(c => `<td${c[2] === 'r' ? ' class="n"' : ''}>${cel(l, c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    return `<details data-bloco="${qual}"${aberto[qual] ? ' open' : ''}><summary>${nome}${ok && !g.erro && aberto[qual] ? ` <span class="leve">${n0(g.linhas.length)}</span>` : ''}</summary>${corpo}</details>`;
  }
  async function buscaListas(m, ctx) {
    for (const qual of Object.keys(LISTA)) {
      const chave = chaveLista(m); if (!aberto[qual] || (listas[qual] && listas[qual].chave === chave) || (listas[qual] && listas[qual].indo === chave)) continue;
      listas[qual] = { indo: chave };
      ctx.consulta(qual, parametrosSql(m)).then(linhas => { listas[qual] = { chave, linhas }; }, e => { listas[qual] = { chave, linhas: [], erro: e.message || 'entre de novo' }; }).then(() => ctx.pinta());
    }
  }

  function painelFiltros(m) {
    const n = Object.values(m.filtro).reduce((s, v) => s + v.length, 0) + (m.base === 'lead' ? 1 : 0);
    const conta = campo => { const c = new Map(); for (const x of m.b.fatos) if (x.n >= m.j.hDe && x.n <= m.j.ate) for (const v of [].concat(x[campo] == null ? [] : x[campo])) c.set(v, (c.get(v) || 0) + 1); for (const v of m.filtro[campo] || []) if (!c.has(v)) c.set(v, 0); return [...c].sort((a, b) => b[1] - a[1]); };
    const grupo = ([k, nome]) => { const l = conta(k); return l.length < 2 && !m.filtro[k] ? '' : `<fieldset><legend>${nome}</legend>${l.map(([v]) => `<label><input type="checkbox" data-campo="${k}" value="${E(v)}"${(m.filtro[k] || []).includes(v) ? ' checked' : ''}><span>${curto(nomeV(k, v))}</span></label>`).join('')}</fieldset>`; };
    return `<details class="filtros" data-bloco="filtros"${aberto.filtros ? ' open' : ''}><summary>Filtros${n ? ` <b>${n}</b>` : ''}</summary>${aberto.filtros ? `<div class="gaveta">${Object.entries(FILTROS).map(grupo).join('')}<fieldset><legend>Contar pela data</legend><label><input type="radio" name="base" data-base="event"${m.base === 'event' ? ' checked' : ''}><span>do atendimento ou agendamento</span></label><label><input type="radio" name="base" data-base="lead"${m.base === 'lead' ? ' checked' : ''}><span>do primeiro contato</span></label></fieldset></div>` : ''}</details>${n ? '<button type="button" class="limpa" data-limpa>Limpar filtros</button>' : ''}`;
  }
  function controles(m) {
    const op = (l, r) => `<optgroup label="${r}">${l.map(x => `<option value="${x[0]}"${x[0] === m.sel[0] ? ' selected' : ''}>${x[1]}</option>`).join('')}</optgroup>`;
    const livre = m.sel[0] === 'livre';
    return `<div class="comando"><div class="escolha analises" role="group" aria-label="Análise">${Object.entries(AN).map(([k, v]) => `<button type="button" data-an="${k}" aria-pressed="${k === m.an}">${v.nome}</button>`).join('')}</div><label class="ctl periodo"><span class="vh">Período</span><select id="periodo">${op(m.per.slice(0, 6), 'Período')}${op(m.per.slice(6), 'Um mês')}<option value="livre"${livre ? ' selected' : ''}>Escolher datas</option></select></label>${livre ? `<span class="datas"><label class="ctl"><span class="vh">De</span><input type="date" id="de" value="${N.iso(m.j.de)}"></label><label class="ctl"><span class="vh">Até</span><input type="date" id="ate" value="${N.iso(m.j.ate)}"></label></span>` : ''}${painelFiltros(m)}</div>`;
  }
  function trilha(m) {
    if (!m.no.length) return '';
    return `<nav class="trilha" aria-label="Caminho"><button type="button" data-sobe="0">Todas as origens</button>${m.no.map(([c, v], i) => `<span aria-hidden="true" class="seta"></span>${i === m.no.length - 1 ? `<span aria-current="page">${curto(nomeV(c, v))}</span>` : `<button type="button" data-sobe="${i + 1}">${curto(nomeV(c, v))}</button>`}`).join('')}${info(m.limite && texto(m.limite))}</nav>`;
  }
  let ultimo = null;
  window.Casca.tela('funil', {
    nome: 'Funil', porCliente: true,
    async carrega(ctx) {
      const p = { tenant: ctx.cliente, basis: 'event' };
      const [facts, spend, keywords] = await Promise.all([ctx.consulta('v2_facts', p), ctx.consulta('v2_spend', { tenant: ctx.cliente }), ctx.consulta('v2_keywords', { tenant: ctx.cliente })]);
      const chave = facts; return chave.__v2 || Object.defineProperty(facts, '__v2', { value: { facts, spend, keywords } }).__v2;
    },
    desenha(dados, ctx) {
      const m = ultimo = modelo(dados, ctx);
      if (!m.b.fatos.length && !m.b.gasto.length) return `<h1 class="vh">${E(ctx.nome(ctx.cliente))}</h1><p class="espera">Ainda não começou.</p>`;
      if (m.an === 'rentabilidade') m.marcos = N.marcos(m.base === 'event' ? m.b : N.preparar(dados, ctx.hoje, 'event'));
      return `<h1 class="vh">${m.a.nome}, ${E(ctx.nome(ctx.cliente))}</h1>${controles(m)}${trilha(m)}${m.an === 'aquisicao' ? aquisicao(m) : rentabilidade(m)}${meses(m)}${mapa(m)}${devolve(m)}${tabelaPartes(m)}<section class="blocos">${detalhe(m)}${passagens(m)}${lista(m, 'completed')}${lista(m, 'marked')}</section>`;
    },
    depois(raiz, dados, ctx) { buscaListas(ultimo, ctx); const l = raiz.querySelector('.meses'); if (l) l.scrollLeft = l.scrollWidth; if (ultimo.an === 'aquisicao' && (ultimo.b.fatos.length || ultimo.b.gasto.length)) G.anima(raiz.querySelector('.girassol'), ultimo.cliente, doGirassol(ultimo).sementes); },
  });

  const naTela = () => document.body.dataset.tela === 'funil' && ultimo;
  document.addEventListener('click', ev => {
    if (!naTela()) return;
    const ctx = window.Casca.ctx, sum = ev.target.closest('summary');
    if (sum) { const d = sum.parentElement.dataset.bloco; if (d) { ev.preventDefault(); aberto[d] = !aberto[d]; ctx.pinta(); } return; }
    const el = ev.target.closest('[data-an],[data-desce],[data-sobe],[data-per],[data-modo],[data-aba],[data-grao],[data-limpa]');
    if (!el) { if (aberto.filtros && !ev.target.closest('.filtros')) { aberto.filtros = false; ctx.pinta(); } return; }
    const d = el.dataset;
    if (d.an) ctx.muda({ an: d.an }, { novaCena: true });
    else if (d.desce) { const i = d.desce.indexOf('|'), campo = d.desce.slice(0, i); if (ultimo.no.some(x => x[0] === campo)) return; ctx.muda({ no: [...ultimo.no, [campo, d.desce.slice(i + 1)]] }, { novaPagina: true }); scrollTo(0, 0); }
    else if (d.sobe) { ctx.muda({ no: ultimo.no.slice(0, +d.sobe) }, { novaPagina: true }); scrollTo(0, 0); }
    else if (d.per) { ctx.muda({ per: d.per }); scrollTo(0, 0); }
    else if (d.modo) { ui.modo = d.modo; ctx.pinta(); }
    else if (d.aba) { ui.aba = d.aba; ctx.pinta(); }
    else if (d.grao) { ui.grao = d.grao; ctx.pinta(); }
    else if ('limpa' in d) ctx.muda({ f: {}, base: '' });
  });
  document.addEventListener('change', ev => {
    if (!naTela()) return;
    const el = ev.target, ctx = window.Casca.ctx, d = el.dataset;
    if (el.id === 'periodo') ctx.muda(el.value === 'livre' ? { per: 'livre', de: N.iso(ultimo.j.de), ate: N.iso(ultimo.j.ate) } : { per: el.value });
    else if (el.id === 'de' || el.id === 'ate') { if (!el.value) return; const q = { de: N.iso(ultimo.j.de), ate: N.iso(ultimo.j.ate), [el.id]: el.value }; if (q.de > q.ate) q[el.id === 'de' ? 'ate' : 'de'] = el.value; ctx.muda(Object.assign({ per: 'livre' }, q)); }
    else if (d.base) ctx.muda({ base: d.base });
    else if (d.campo) { const f = Object.assign({}, ultimo.filtro), l = new Set(f[d.campo] || []); if (el.checked) l.add(el.value); else l.delete(el.value); if (l.size) f[d.campo] = [...l]; else delete f[d.campo]; ctx.muda({ f, no: N.caminhoQueCabe(ultimo.no, f) }); }
  });
  const realca = ev => { const li = ev.target.closest && ev.target.closest('[data-etapa]'), g = naTela() && document.querySelector('.girassol'); if (g) g.dataset.foco = li ? li.dataset.etapa : ''; };
  document.addEventListener('pointerover', realca); document.addEventListener('focusin', realca);
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && naTela() && aberto.filtros) { aberto.filtros = false; window.Casca.ctx.pinta(); } });
})();
