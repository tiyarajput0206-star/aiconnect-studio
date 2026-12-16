// A README badge: /api/badge?grade=A&score=94. With no database, the badge shows what its link says; link it
// to the report so anyone can open the checks behind it.

const COLORS: Record<string, string> = { A: '#2f7d4f', B: '#5a8f2e', C: '#c27c0e', D: '#d4570f', F: '#c0392b' };

function badge(label: string, value: string, color: string): string {
  const w1 = 6 * label.length + 14;
  const w2 = 7 * value.length + 14;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w1 + w2}" height="20" role="img" aria-label="${label}: ${value}">
<rect rx="4" width="${w1 + w2}" height="20" fill="#3b2a20"/><rect rx="4" x="${w1}" width="${w2}" height="20" fill="${color}"/>
<rect x="${w1}" width="4" height="20" fill="${color}"/>
<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,sans-serif" font-size="11">
<text x="${w1 / 2}" y="14">${label}</text><text x="${w1 + w2 / 2}" y="14">${value}</text></g></svg>`;
}

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const grade = (params.get('grade') ?? '').toUpperCase();
  const score = Number(params.get('score'));
  const valid = grade in COLORS && Number.isInteger(score) && score >= 0 && score <= 100;
  const svg = valid ? badge('AI Connect', `${grade} ${score}`, COLORS[grade]) : badge('AI Connect', 'not checked', '#8a7a6e');
  return new Response(svg, { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' } });
}
