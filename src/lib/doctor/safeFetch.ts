// Outbound requests for the Doctor. The Doctor fetches any address a visitor types, so every request is
// checked before it leaves: http or https only, usual ports only, and never an address on a private,
// loopback or link local network (the cloud metadata address included). The check runs on the address
// DNS actually returns, at connect time, so a name that resolves to 10.x on the second lookup is still
// refused. Redirects are followed by hand and each hop is checked again.

import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import { BlockList, isIP } from 'node:net';
import { Agent, fetch as undiciFetch, type RequestInit as UndiciInit, type Response as UndiciResponse } from 'undici';

const blocked = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(net, prefix, 'ipv4');
for (const [net, prefix] of [
  ['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['64:ff9b::', 96], ['2001:db8::', 32], ['100::', 64],
] as const) blocked.addSubnet(net, prefix, 'ipv6');

const allowPrivate = () => process.env.DOCTOR_ALLOW_PRIVATE === '1';

export function isPrivateAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return blocked.check(address, 'ipv4');
  if (family === 6) {
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped) return blocked.check(mapped[1], 'ipv4');
    return blocked.check(address, 'ipv6');
  }
  return true;
}

export class BlockedTarget extends Error {}

const ALLOWED_PORTS = new Set(['', '80', '443', '8080', '8443']);

export function checkUrl(raw: string | URL): URL {
  const url = new URL(raw);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new BlockedTarget(`Only http and https addresses can be checked, not ${url.protocol}`);
  if (url.username || url.password) throw new BlockedTarget('Addresses with a user name or password are not checked.');
  if (!allowPrivate() && !ALLOWED_PORTS.has(url.port)) throw new BlockedTarget(`Port ${url.port} is not checked. Use 80, 443, 8080 or 8443.`);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!allowPrivate() && (isIP(host) ? isPrivateAddress(host) : /(^|\.)(localhost|local|internal|home\.arpa)$/i.test(host))) {
    throw new BlockedTarget('Private and local addresses are not checked.');
  }
  return url;
}

type LookupCallback = (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void;

function guardedLookup(hostname: string, options: { all?: boolean }, callback: LookupCallback) {
  dnsLookup(hostname, { all: true }, (err, addresses) => {
    if (err) return callback(err, '');
    const list = addresses as LookupAddress[];
    const bad = !allowPrivate() && list.some((a) => isPrivateAddress(a.address));
    if (bad || !list.length) {
      const e = new BlockedTarget(`${hostname} resolves to a private address, so it is not checked.`) as NodeJS.ErrnoException;
      e.code = 'EBLOCKED';
      return callback(e, '');
    }
    if (options.all) return callback(null, list);
    return callback(null, list[0].address, list[0].family);
  });
}

const agent = new Agent({ connect: { lookup: guardedLookup as never, timeout: 8000 }, headersTimeout: 15000, bodyTimeout: 20000 });

export const USER_AGENT = 'AIConnectDoctor/1.0 (+https://github.com/tiyarajput0206-star/aiconnect-studio)';

export interface SafeResponse {
  url: string;
  status: number;
  headers: Headers;
  text: string;
  truncated: boolean;
}

// One request, no redirects followed. The body is not read.
export async function rawFetch(url: string | URL, init: UndiciInit = {}, timeoutMs = 12000): Promise<UndiciResponse> {
  const target = checkUrl(url);
  const headers = new Headers(init.headers as HeadersInit | undefined);
  if (!headers.has('user-agent')) headers.set('user-agent', USER_AGENT);
  return undiciFetch(target, {
    ...init,
    headers,
    redirect: 'manual',
    dispatcher: agent,
    signal: init.signal ?? AbortSignal.timeout(timeoutMs),
  });
}

async function readCapped(response: UndiciResponse, maxBytes: number): Promise<{ text: string; truncated: boolean }> {
  if (!response.body) return { text: '', truncated: false };
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      chunks.push(value.subarray(0, value.byteLength - (size - maxBytes)));
      truncated = true;
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  return { text: new TextDecoder().decode(Buffer.concat(chunks)), truncated };
}

// GET (or any method) with redirects followed by hand, up to five hops, and the body capped.
export async function safeFetch(url: string | URL, init: UndiciInit = {}, maxBytes = 2_000_000): Promise<SafeResponse> {
  let current = new URL(url);
  for (let hop = 0; hop <= 5; hop += 1) {
    const response = await rawFetch(current, init);
    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel();
      current = new URL(location, current);
      continue;
    }
    const { text, truncated } = await readCapped(response, maxBytes);
    return { url: current.toString(), status: response.status, headers: response.headers as unknown as Headers, text, truncated };
  }
  throw new Error('Too many redirects.');
}

// The fetch the MCP client gets: guarded, streaming, redirects only within the same origin.
export function mcpFetch(timeoutMs = 20000) {
  return async (url: string | URL, init?: RequestInit): Promise<Response> => {
    const response = await rawFetch(url, { ...(init as UndiciInit), signal: init?.signal ?? AbortSignal.timeout(timeoutMs) });
    return response as unknown as Response;
  };
}
