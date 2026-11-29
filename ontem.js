// Página "Ads ontem": uma linha por cliente que gastou em mídia ontem, com as colunas do "Detalhe" do funil (custo, conversões, volumes) e um Total.
// Entrada: { <tenant>: linhas do funnel.sql de 1 dia }. Usa a linha period='total' do canal 'all'.
// Conta ativa = media_spend > 0 no dia (quem gastou, mesmo com campanha pausada).
// O Total soma os volumes e recalcula as razões com as mesmas fórmulas do funnel.sql (média de razão não vale).
(function () {
  const div = (a, b) => (a === null || a === undefined || !b ? null : a / b);
  const nz = (v) => (v ? v : null); // NULLIF(x, 0)
  const SOMA = ['spend', 'media_spend', 'impressions', 'clicks', 'leads', 'marked_patients', 'scheduled_patients', 'completed_patients', 'completed_with_value', 'upsell_patients', 'billed_amount', 'physician_fee'];

  function razoes(r) {
    return Object.assign(r, {
      cpm: div(r.media_spend * 1000, r.impressions),
      cpc: div(r.media_spend, r.clicks),
      cpl: div(nz(r.spend), r.leads),
      cpa: div(nz(r.spend), r.marked_patients),
      cpr: div(nz(r.spend), r.completed_patients),
      roas_honorario: div(r.physician_fee, r.spend),
      ctr: div(r.clicks, r.impressions),
      click_to_lead: div(r.leads, r.clicks),
      lead_to_marked: div(r.marked_patients, r.leads),
      marked_to_completed: div(r.completed_patients, r.marked_patients),
      completed_to_upsell: div(r.upsell_patients, r.completed_patients),
      avg_ticket: div(r.billed_amount, r.completed_with_value),
      avg_fee: div(r.physician_fee, r.completed_with_value),
    });
  }

  // -> { linhas: [{tenant, ...}], total: {...} | null }, linhas em ordem de gasto de mídia (maior primeiro).
  // opcoes.todos: a tela de hoje (Ads no /wpp) não descarta quem não gastou: os leads dele entram no Total. Sem a opção, só quem gastou.
  function monta(porTenant, opcoes) {
    const todos = !!(opcoes && opcoes.todos);
    const linhas = [];
    Object.keys(porTenant).forEach((t) => {
      const r = (porTenant[t] || []).find((x) => x.period === 'total' && (x.channel || 'all') === 'all');
      if (r && (todos || Number(r.media_spend) > 0)) linhas.push(Object.assign({}, r, { tenant: t }));
    });
    linhas.sort((a, b) => Number(b.media_spend) - Number(a.media_spend));
    if (!linhas.length) return { linhas, total: null };
    const total = { tenant: 'total' };
    SOMA.forEach((k) => { total[k] = linhas.reduce((s, r) => s + (Number(r[k]) || 0), 0); });
    return { linhas, total: razoes(total) };
  }

  window.PainelOntem = { monta, razoes };
})();
