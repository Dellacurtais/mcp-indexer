export const EXPLORE_RUNS_API = '/api/explore/runs';
export const TOKEN_FORMAT = new Intl.NumberFormat('pt-BR');
export const SECONDS_FORMAT = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
export const COST_FORMAT = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});
export const RUN_DATE = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
export const RUN_STATES: Readonly<Record<string, string>> = {
  final: 'Concluída',
  complete: 'Concluída',
  done: 'Concluída',
  running: 'Em andamento',
  'max-calls': 'Limite de chamadas',
  budget: 'Limite de custo',
  aborted: 'Cancelada',
  timeout: 'Tempo esgotado',
  'no-progress': 'Sem progresso',
  error: 'Erro',
};
