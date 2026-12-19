// Horário de Brasília é fixo em UTC-3 (sem horário de verão desde 2019).
const FUSO_MS = 3 * 60 * 60 * 1000;

const local = (ms) => new Date(ms - FUSO_MS);

export const diaLocal = (ms) => local(ms).toISOString().slice(0, 10);
export const horaLocal = (ms) => local(ms).toISOString().slice(11, 16);
export const diaDaSemana = (ms) => local(ms).getUTCDay();

/** Meia-noite (horário local) do dia 'AAAA-MM-DD', em milissegundos. */
export const inicioDoDia = (dia) => Date.parse(`${dia}T00:00:00.000Z`) + FUSO_MS;

export function situacao(ajustes, agora = Date.now()) {
  const { horarios } = ajustes;
  const hoje = diaLocal(agora);
  const especial = horarios.especial && hoje >= horarios.especial.de && hoje <= horarios.especial.ate
    ? horarios.especial
    : null;
  const tabela = especial ? especial.dias : horarios.normal;
  const entregaDias = especial ? especial.entregaDias : horarios.entregaDias;
  const semana = diaDaSemana(agora);
  const faixa = tabela[semana];
  const hora = horaLocal(agora);
  const aberto = Boolean(faixa) && hora >= faixa[0] && hora < faixa[1];
  return {
    aberto,
    hoje: faixa,
    entregaHoje: entregaDias.includes(semana),
    especial: especial ? especial.nome : null,
    tabela,
    entregaDias,
    proximo: aberto ? null : proximaAbertura(tabela, semana, hora),
  };
}

function proximaAbertura(tabela, semana, hora) {
  for (let salto = 0; salto <= 7; salto++) {
    const dia = (semana + salto) % 7;
    const faixa = tabela[dia];
    if (faixa && (salto > 0 || hora < faixa[0])) return { salto, dia, abre: faixa[0] };
  }
  return null;
}
