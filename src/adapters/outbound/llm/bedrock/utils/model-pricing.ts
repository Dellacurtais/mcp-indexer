export function priceFor(model: string): { inPerMTok: number; outPerMTok: number } {
  const m = model.toLowerCase();
  if (m.includes('titan-text-lite')) return { inPerMTok: 0.15, outPerMTok: 0.2 };
  if (m.includes('titan-text-express')) return { inPerMTok: 0.2, outPerMTok: 0.6 };
  if (m.includes('titan-text-premier')) return { inPerMTok: 0.5, outPerMTok: 1.5 };
  if (m.includes('nova-micro')) return { inPerMTok: 0.035, outPerMTok: 0.14 };
  if (m.includes('nova-lite')) return { inPerMTok: 0.06, outPerMTok: 0.24 };
  if (m.includes('nova-pro')) return { inPerMTok: 0.8, outPerMTok: 3.2 };
  if (m.includes('haiku')) return { inPerMTok: 0.8, outPerMTok: 4.0 };
  if (m.includes('sonnet')) return { inPerMTok: 3.0, outPerMTok: 15.0 };
  if (m.includes('llama')) return { inPerMTok: 0.2, outPerMTok: 0.2 };
  return { inPerMTok: 1.0, outPerMTok: 4.0 }; // conservative default → budget errs safe
}
