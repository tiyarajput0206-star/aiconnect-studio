// Runs the Doctor and streams each check to the page as a server-sent event. Nothing is stored.

import { runDoctor } from '@/lib/doctor/run';
import { BlockedTarget } from '@/lib/doctor/safeFetch';
import type { DoctorEvent } from '@/lib/doctor/types';

const PER_MINUTE = 6;
const hits = new Map<string, number[]>();

function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > PER_MINUTE;
}

export async function POST(request: Request): Promise<Response> {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  if (limited(ip)) return Response.json({ error: 'Too many checks. Try again in a minute.' }, { status: 429 });

  let body: { url?: unknown; mcpUrl?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Send JSON with a url.' }, { status: 400 });
  }
  const url = typeof body.url === 'string' ? body.url.slice(0, 500) : '';
  const mcpUrl = typeof body.mcpUrl === 'string' && body.mcpUrl.trim() ? body.mcpUrl.slice(0, 500) : undefined;
  if (!url.trim()) return Response.json({ error: 'Type the address of a page.' }, { status: 400 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: DoctorEvent) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch { /* the visitor left */ }
      };
      try {
        await runDoctor({ url, mcpUrl }, send);
      } catch (e) {
        send({ type: 'error', message: e instanceof BlockedTarget || e instanceof TypeError ? e.message : 'The check stopped on an unexpected error.' });
        if (!(e instanceof BlockedTarget)) console.error(e);
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store',
      'x-accel-buffering': 'no',
    },
  });
}
