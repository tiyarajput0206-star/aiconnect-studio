# AI Connect Toolkit: Studio and Doctor

Two tools for [AI Connect](https://github.com/tensorpass/aiconnect), the open source SDK by TensorPass that runs a site's AI chat on each visitor's own ChatGPT, Claude, Gemini or OpenRouter account.

- **Doctor** checks a live AI Connect setup from the outside and tells you what will break for visitors, with the fix for each problem.
- **Studio** designs the chat: pick a module, write its words, theme it, try it live and copy the code.

> Community project built on the public SDK and docs. Not an official TensorPass product. AI Connect, AI Wallet and TensorPass are names of TensorPass.

![The Doctor](docs/doctor-home.png)

## The problem

Most of what goes wrong with an AI Connect setup fails quietly. The chat loads, but:

- a Content Security Policy blocks the site's MCP server, OpenRouter, the TensorPass plan or the ten loopback ports the TensorPass app uses on Android, and the chat can't call a tool or sign anyone in;
- an MCP server on another origin answers the preflight without the `mcp-method` and `mcp-name` headers the client sends since the 2026-07-28 MCP revision, so the very first request fails;
- the site key is on the page but nothing proves it, so the site never shows in the TensorPass app and its visitors don't count;
- a tool has no `readOnlyHint`, so with tool approval on every search asks the visitor first;
- a tool takes a `webhookUrl` from the model, which lets the model send data to any server;
- `title` instead of `heading` on the Web Component, a variant that doesn't exist, or a `suggestions` attribute that isn't valid JSON, all ignored without an error.

The AI Connect README documents every one of these rules, spread over many sections. The Doctor turns them into checks you run against a real site in a few seconds.

## Doctor

Paste a page address. A Node.js backend then:

1. **Loads the page** and reads the AI Connect elements, the SDK script and its version pin (compared with the latest on npm), the element attributes and the sign in return page.
2. **Reads the Content Security Policy** from the header and the meta tag, with the CSP fallback rules (`connect-src` → `default-src`, `script-src-elem` → `script-src`), and checks the exact sources AI Connect needs.
3. **Checks the site key and discovery**: whether the home page or `/.well-known/tensorpass-site.txt` proves the key, and whether `<link rel="mcp">` server cards and `/.well-known/ai-catalog.json` point to a working endpoint.
4. **Finds the MCP server** (the `mcp` attribute, discovery, or a probe of `/api/mcp` and `/mcp`), connects with the official MCP client over Streamable HTTP, times the connection, and checks GET, the CORS preflight for another origin and the Origin check.
5. **Lints every tool** against the AI Connect tool design guide: read only annotations, descriptions, titles, bounded inputs (zod's huge `.int()` maximum counts as no bound), no address parameters (`webhook_url` and `webhookUrl` alike) and names.

Results stream to the page as each check finishes (server-sent events), then the report gets a score and grade, a share link, a README badge and a JSON download.

**No database.** A report travels inside its own share link: the JSON is deflated (`CompressionStream`) and base64url encoded after the `#` of `/doctor/r#…`, about 2 KB for a full report. The part after `#` never reaches the server, so nothing about a checked site is stored anywhere. Because anyone can edit a link, the report page cleans every field it reads and works the score out again from the checks, so a link can't claim a better grade than its checks, and its docs links may only point to the AI Connect docs. Your recent checks are kept in your own browser (`localStorage`).

![A broken setup, with the fix for each problem](docs/doctor-broken-site.png)

**The Doctor only reads.** It lists tools and never calls one.

![tensorpass.app checked by the Doctor](docs/doctor-tensorpass.png)

### Safety of a tool that fetches any address

Anyone can type any address, so every outbound request goes through `src/lib/doctor/safeFetch.ts`:

- http and https only, on ports 80, 443, 8080 and 8443, with no user name or password in the address;
- the address DNS actually returns is checked when the connection opens (an undici `Agent` with a guarded `lookup`), so private, loopback, link local, CGNAT and cloud metadata addresses are refused even when a name resolves to them on the second lookup;
- redirects are followed by hand and each hop is checked again;
- bodies are capped at 2 MB and every request has a timeout;
- the API allows 6 checks a minute per address.

`DOCTOR_ALLOW_PRIVATE=1` lifts the address rules for local testing only.

## Studio

![The Studio](docs/studio.png)

- **All five modules, live**: popup, side panel, inline chat, full page AI mode and the search bar, rendered with the real `@tensorpass/aiconnect-react` 0.1.24 on a demo shop page.
- **A real MCP server** at `/api/mcp`: a small tea catalog with three read only tools, built as the AI Connect MCP guide asks (stateless Streamable HTTP, bounded zod schemas, annotations, a rate limit and a body cap). Connect your AI in the preview and the chat really searches it.
- **Theme editor** for the light and dark `--aic-*` tokens, with presets and a live WCAG contrast check of every text pair the modules draw.
- **Code for Next.js, React and plain HTML**, written only with the props each module accepts and escaped for JSX and HTML.
- **Share a design** with a link (`#c=…`); everything read from a link is cleaned first.
- **Token reference** at `/tokens`.

## Run it

Needs Node.js 22.18 or later.

```bash
npm install
cp .env.example .env.local   # optional: a TensorPass site key
npm run dev
```

Open http://localhost:3000 for the Studio and http://localhost:3000/doctor for the Doctor.

To see the Doctor find problems, start the broken demo site and let the Doctor check local addresses:

```bash
node scripts/broken-site.mjs                 # page on :7301, MCP server on :7302
DOCTOR_ALLOW_PRIVATE=1 npm run dev           # then check http://127.0.0.1:7301/
```

## Tests and checks

```bash
npm test          # 30 tests: code generator, CSP reader, HTML reader, address guard, tool lint, score, share links, and an end to end run
npm run lint
npm run typecheck
npm run build
```

The end to end test starts a small site and an MCP server on another port, runs the real Doctor against them and checks each finding.

## How it is put together

| Path | What it holds |
| --- | --- |
| `src/lib/doctor/run.ts` | The Doctor: every check, in order, reported as it is known. |
| `src/lib/doctor/csp.ts` | A small Content Security Policy reader with the CSP Level 3 fallbacks. |
| `src/lib/doctor/html.ts` | Reads the elements, scripts, site key and `rel="mcp"` links from HTML without a DOM. |
| `src/lib/doctor/toolLint.ts` | The tool design rules. |
| `src/lib/doctor/safeFetch.ts` | The guarded outbound fetch. |
| `src/lib/doctor/share.ts` | Packs a report into its share link and checks every field read back from one. |
| `src/app/api/doctor/route.ts` | Runs a check and streams it as server-sent events. |
| `src/app/doctor/r` | The shared report page, read from the link in the browser. |
| `src/lib/codegen.ts`, `src/lib/config.ts` | The Studio's code generator and design model. |
| `src/app/api/mcp/route.ts` | The demo MCP server. |

## Deploy

Push to GitHub and import the repository in Vercel. Nothing else is needed: there is no database and no setting to fill in. Add `NEXT_PUBLIC_TENSORPASS_SITE_KEY` only if you created a site key.

## License

Apache License 2.0, the same as AI Connect.
