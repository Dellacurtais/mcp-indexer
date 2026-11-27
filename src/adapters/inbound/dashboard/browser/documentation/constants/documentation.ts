export const DOCUMENTATION_API = '/api/docs';
export const SOURCE_FORM_FIELDS = {
  local: {
    label: 'Caminho da fonte',
    placeholder: 'D:\\projetos\\manual\\docs',
    hint: 'Markdown, TXT, HTML ou PDF com texto.',
  },
  web: {
    label: 'URL inicial',
    placeholder: 'https://docs.exemplo.com/guia',
    hint: 'A coleta segue links da mesma origem.',
  },
} as const;
export const WEB_SOURCE_PREFIX = /^https?:\/\//i;
