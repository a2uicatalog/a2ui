#!/usr/bin/env python3
"""gen_trust_pages.py — About / Contact / Privacy, plus /agents.md.

Answers three findings from the 2026-07-31 agent-readiness audit:
  * "Trust anchor pages 0/2 — No trust anchor pages found with sufficient
    content (About, Contact, Privacy)"
  * "Agent discovery file 0/2 — Probed /.well-known/agent-skills, /agents.md,
    /skills.sh"
  * "Markdown URL fallback / markdown agent docs" — /agents.md is served as
    real text/markdown, so a cold-arriving agent has one canonical markdown
    URL describing the site.

Counts come from public/spec.json, never a literal, for the same reason
gen_openapi.py does it: these pages state how big the catalogue is, and a
hand-written number is wrong the moment an atom is added.

Run:  python3 scripts/gen_trust_pages.py     # after gen_public_catalog.py
"""
import json
import os
import sys

ROOT = os.path.join(os.path.dirname(__file__), "..")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pypi_flag import PYPI_PUBLISHED, PYPI_URL  # whether the Python package is on PyPI yet
import generate_atom_pages as _site  # the site's shared chrome: header, tokens, theme JS (one definition)

# Which top-nav item is current for each page. The developer/API docs live under "Docs";
# About / Contact / Privacy are not a nav destination, so none is highlighted.
_NAV_ACTIVE = {"developers": "docs", "docs": "docs", "docs/sandbox": "docs", "api-docs": "docs", "auth": "docs",
               "webhooks": "docs", "versioning": "docs", "pricing": "docs", "sdks": "docs"}
PUBLIC = os.path.join(ROOT, "public")
BASE = "https://a2uicatalog.ai"
LINKEDIN = "https://www.linkedin.com/in/curtiskrygier"
REPO = "https://github.com/a2uicatalog/a2ui"

PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>{title} — A2UI Atomic Catalog</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{base}/{slug}/">
<meta property="og:type" content="website">
<meta property="og:title" content="{title} — A2UI Atomic Catalog">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{base}/{slug}/">
<meta property="og:image" content="{base}/brand/og-card.png">
<script type="application/ld+json">
{jsonld}
</script>
{site_head_js}
<style>{site_css}
.trust{{max-width:860px;margin:0 auto;padding:36px 24px 72px}}
.trust .wrap{{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);
 padding:40px 44px;box-shadow:var(--shadow)}}
.trust h1{{margin:0 0 6px;font-size:2rem;font-weight:800;letter-spacing:-.02em}}
.trust h2{{font-size:1.15rem;margin:2rem 0 .5rem}}
.trust h2.k{{color:var(--text-muted);font-size:.78rem;letter-spacing:.09em;text-transform:uppercase;font-weight:650;margin:0 0 26px}}
.trust .wrap p,.trust .wrap li{{color:var(--text)}}
.trust a{{color:var(--accent)}}
.trust code{{background:var(--code-bg);padding:2px 6px;border-radius:5px;font-size:.9em;font-family:ui-monospace,'SF Mono',Monaco,monospace}}
.trust pre code{{background:none;padding:0;border-radius:0}}
.trust table td{{color:var(--text)}}
.trust footer{{margin-top:22px;padding-top:0;border-top:0;font-size:.78rem;color:var(--text-muted);display:block}}
@media(max-width:640px){{.trust{{padding:24px 16px 56px}}.trust .wrap{{padding:28px 20px}}}}
</style>
</head>
<body>
{site_header}
<main class="trust">
<div class="wrap">
<h1>A2UI Atomic Catalog — {title}</h1>
<h2 class="k">Developer &amp; Agent Documentation</h2>
{body}
</div>
<footer>Independent, unofficial catalog — not affiliated with, endorsed by, or sponsored by Google or Anthropic.
A2UI is Google's protocol; MCP is Anthropic's. Maintained by <a href="{li}">Curtis Krygier</a>. MIT License.</footer>
</main>
{site_foot_js}
</body>
</html>
"""


def _n():
    with open(os.path.join(PUBLIC, "spec.json"), encoding="utf-8") as f:
        return json.load(f).get("atomCount", 0)


def pages(n):
    PY_HTML = (f'''<h2>3. Python SDK (a2uicatalog)</h2>
<p>A thin, dependency-free Python client for the REST API: compose, render, batch render, catalogue search and local payload validation.</p>
<pre style="background:#0e1116;color:#c7d1e0;padding:14px 16px;border-radius:8px;overflow-x:auto;"><code>pip install a2uicatalog</code></pre>
<p>Package page: <a href="{PYPI_URL}">a2uicatalog on PyPI</a>. Source: <code>sdk/python/</code> in the <a href="{REPO}">GitHub repository</a>.</p>

''' if PYPI_PUBLISHED else "")
    return {
        "developers": dict(
            title="Developer Portal",
            desc=(f"A2UI Atomic Catalog Developer Portal: integrate {n} typed atoms over MCP or REST. "
                  "No API key, no signup. OpenAPI spec, live server descriptor, rate limits."),
            jsonld=json.dumps({
                "@context": "https://schema.org", "@type": "WebPage",
                "url": f"{BASE}/developers/", "name": "Developer Portal — A2UI Atomic Catalog",
                "publisher": {"@id": f"{BASE}/#org"},
            }, indent=2),
            body=f"""
<p>Everything here is free, unauthenticated, and machine-readable — this developer portal
is a human index into the same documents an agent reads.</p>

<h2>1. Connect the MCP server</h2>
<p>The primary integration surface. No API key, no signup.</p>
<pre style="background:#0e1116;color:#c7d1e0;padding:14px 16px;border-radius:8px;overflow-x:auto;"><code>POST https://a2uicatalog.ai/mcp
Content-Type: application/json

{{"jsonrpc": "2.0", "id": 1, "method": "tools/list"}}</code></pre>
<p><code>GET</code> the same URL with <code>Accept: application/json</code> for a live server
descriptor — every tool, transport, and the current rate limits, generated from the running
server so it cannot go stale:</p>
<pre style="background:#0e1116;color:#c7d1e0;padding:14px 16px;border-radius:8px;overflow-x:auto;"><code>curl -H "Accept: application/json" https://a2uicatalog.ai/mcp</code></pre>

<h2>2. Or use the REST surfaces directly</h2>
<table style="width:100%;border-collapse:collapse;margin:1rem 0;font-size:.92rem;">
<tr><td style="padding:6px 10px 6px 0;"><code>GET /spec.json</code></td><td>Full atom vocabulary — {n} atoms, every field contract</td></tr>
<tr><td style="padding:6px 10px 6px 0;"><code>GET /catalogue/index.json</code></td><td>Compact catalog selection menu</td></tr>
<tr><td style="padding:6px 10px 6px 0;"><code>GET /catalogue/atoms-json-schema.json</code></td><td>Strict per-atom JSON Schema for constrained decoding</td></tr>
<tr><td style="padding:6px 10px 6px 0;"><code>POST /api/compose</code></td><td>Natural language → atom blocks</td></tr>
</table>

<h2>3. Reference &amp; Developer Resources</h2>
<ul>
<li><a href="/openapi.json">OpenAPI Spec (OpenAPI 3.1)</a> — every endpoint, request/response schemas, examples</li>
<li><a href="/docs/">API Docs</a> — REST endpoints, error models, and rate limits</li>
<li><a href="/sdks/">SDKs &amp; Client Libraries</a> — npm CLI/MCP package, Python A2A tools, and SDK generators</li>
<li><a href="/auth/">Auth Docs</a> — authentication overview, rate limits, and enterprise OAuth</li>
<li><a href="/webhooks/">Webhooks Docs</a> — SSE streaming, event delivery, and chat integrations</li>
<li><a href="/versioning/">API Versioning Policy</a> — X-API-Version headers, deprecation timelines, and compatibility</li>
<li><a href="/pricing/">Pricing &amp; Limits</a> — free tier allowances and self-hosting runbooks</li>
<li><a href="/agents.md">agents.md</a> — agent-facing guide, served as <code>text/markdown</code></li>
<li><a href="/llms.txt">llms.txt</a> — short overview + entry points</li>
<li><a href="/.well-known/agent-auth.md">Auth &amp; rate limits</a> — the real per-tool numbers</li>
<li><a href="/auth.md">Authentication guide</a> — why you probably need no credential, and the optional OAuth path if your platform requires one</li>
<li><a href="/sdk.md">SDK Documentation</a> — guide to client libraries and packages</li>
<li><a href="/versioning.md">Versioning &amp; deprecation policy</a> — what changes without notice, and the CI gate that fails a deploy if a response shape changes undeclared</li>
<li><a href="/.well-known/mcp.json">MCP discovery manifest</a></li>
</ul>

<h2>4. Own your renderer</h2>
<p>The shared demo renderer is rate limited by design. Deploy your own Apps Script renderer in
four commands — no cost beyond a Google account — and every subsequent call targets it instead:</p>
<pre style="background:#0e1116;color:#c7d1e0;padding:14px 16px;border-radius:8px;overflow-x:auto;"><code>git clone {REPO}
cd a2ui/apps-script-surface/gas-wired-renderer
clasp login && clasp create --type webapp && clasp push && clasp deploy</code></pre>

<h2>5. Auth</h2>
<p>None required for normal use. See <a href="/.well-known/agent-auth.md">auth &amp; rate
limits</a> for the optional OAuth/Basic-Auth paths used by platforms that require attributed
access (e.g. Gemini Enterprise's BYO-MCP model).</p>

<h2>Source</h2>
<p>MIT licensed. Full source, issues and pull requests: <a href="{REPO}">{REPO.replace('https://','')}</a>.</p>"""),
        "docs": dict(
            title="API Docs, OpenAPI Spec &amp; MCP Server",
            desc=(f"A2UI Atomic Catalog API docs: the MCP server, REST endpoints, OpenAPI 3.1 "
                  f"specification, JSON schemas and SDKs for AI agents. Free, no API key."),
            jsonld=json.dumps({
                "@context": "https://schema.org", "@type": "APIReference",
                "url": f"{BASE}/docs/", "name": "API Docs, OpenAPI Spec & MCP Server — A2UI Atomic Catalog",
                "publisher": {"@id": f"{BASE}/#org"},
            }, indent=2),
            body=f"""
<p>Developer and API documentation for the A2UI Atomic Catalog. All developer resources are free,
unauthenticated, and machine-readable.</p>
<p>Primary integration surface: <a href="/mcp">the MCP server at https://a2uicatalog.ai/mcp</a> — no API
key, no signup, <code>POST</code> JSON-RPC 2.0 directly. Documentation questions:
<a href="/mcp-docs">the docs MCP server at /mcp-docs</a>. Contract: <a href="/openapi.json">OpenAPI 3.1
specification</a>. Packages: <a href="/sdks/">SDKs &amp; client libraries</a>. Guide:
<a href="/developers/">developer portal</a>.</p>

<h2 id="sandbox">Sandbox and test mode</h2>
<p>Sandbox server: <code>https://a2uicatalog.ai/api/sandbox</code>. It serves the render routes with the same code on its own allowance of 20 requests per IP per day, so test calls never spend the production one: <code>POST https://a2uicatalog.ai/api/sandbox/api/render</code>, <code>.../api/render/batch</code> and <code>.../api/render/jobs</code>. Every reply carries <code>X-A2UI-Sandbox: true</code>. Guide: <a href="/docs/sandbox/">API sandbox</a>.</p>
<p>Production is also safe to test against: the REST endpoints hold no production data: /api/render, /api/render/batch, /api/render/jobs, /api/compose and /api/data are side-effect free, so a test call against production cannot change anything; its only cost is quota. To try payloads by hand, use the MCP Apps playground at <a href="https://a2uicatalog.ai/surfaces/mcp-apps/">a2uicatalog.ai/surfaces/mcp-apps</a>. On the MCP server, every tool that stores,
sends or deletes something is annotated <code>readOnlyHint: false</code>; the read-only tools are safe to call freely
while building an integration.</p>

<h2>REST Endpoints</h2>
<table style="width:100%;border-collapse:collapse;margin:1rem 0;font-size:.92rem;">
<tr><td style="padding:6px 10px 6px 0;"><code>POST /api/render</code></td><td>Render atom payload to standalone HTML page (50 req/day)</td></tr>
<tr><td style="padding:6px 10px 6px 0;"><code>POST /api/compose</code></td><td>Natural language prompt → typed atom blocks (20 req/day)</td></tr>
<tr><td style="padding:6px 10px 6px 0;"><code>GET /ask?q=...</code></td><td>Natural-language search over the atom catalog (60 req/day)</td></tr>
<tr><td style="padding:6px 10px 6px 0;"><code>GET /api/data/{{source}}</code></td><td>Declared data source proxy (data-sources.yaml)</td></tr>
<tr><td style="padding:6px 10px 6px 0;"><code>GET /spec.json</code></td><td>Full atom vocabulary ({n} atoms) with all field contracts</td></tr>
<tr><td style="padding:6px 10px 6px 0;"><code>GET /catalogue/atoms-json-schema.json</code></td><td>Strict JSON Schema for constrained agent decoding</td></tr>
<tr><td style="padding:6px 10px 6px 0;"><code>GET /catalogue/index.json</code></td><td>Compact catalog selection menu</td></tr>
</table>

<h2>MCP Servers</h2>
<ul>
<li><strong>Product MCP Server</strong>: <code>https://a2uicatalog.ai/mcp</code> — tools for composing, rendering, and publishing UI atoms.</li>
<li><strong>Documentation MCP Server</strong>: <code>https://a2uicatalog.ai/mcp-docs</code> — tools (<code>search_docs</code>, <code>list_docs</code>) for querying documentation.</li>
</ul>

<h2>Specifications &amp; Developer Resources</h2>
<ul>
<li><a href="/openapi.json">OpenAPI 3.1 Specification</a> — complete machine-readable OpenAPI spec</li>
<li><a href="/developers/">Developers Guide</a> — integration walkthrough and deployment guide</li>
<li><a href="/sdks/">SDKs &amp; Client Libraries</a> — npm CLI/MCP package, Python A2A tools, and SDK generators</li>
<li><a href="/llms.txt">llms.txt</a> and <a href="/docs/llms.txt">docs/llms.txt</a> — LLM-friendly context documents</li>
<li><a href="/agents.md">agents.md</a> — agent guide with tool contracts and invocation examples</li>
<li><a href="/auth.md">Authentication Guide</a> — auth requirements and OAuth metadata</li>
<li><a href="/sdk.md">SDK Documentation</a> — SDKs and client packages</li>
<li><a href="/.well-known/agent-auth.md">Auth &amp; Rate Limits</a> — real rate limits per tool and endpoint</li>
<li><a href="/pricing.md">Pricing &amp; Limits</a> — free tier terms and self-hosting runbooks</li>
<li><a href="/versioning.md">Versioning Policy</a> — API versioning (X-API-Version) and deprecation rules</li>
<li><a href="/.well-known/api-catalog">RFC 9727 API Catalog</a> — linkset of all API surfaces</li>
<li><a href="/.well-known/ard.json">ARD Discovery Catalog</a> — AI Resource Discovery index</li>
</ul>"""),
        "docs/sandbox": dict(
            title="API Sandbox",
            desc=("The A2UI Atomic Catalog API sandbox: test the render API with the production code on a "
                  "separate allowance of 20 requests per IP per day. No key, no signup."),
            jsonld=json.dumps({
                "@context": "https://schema.org", "@type": "TechArticle",
                "url": f"{BASE}/docs/sandbox/", "headline": "API Sandbox — A2UI Atomic Catalog",
                "publisher": {"@id": f"{BASE}/#org"},
            }, indent=2),
            body=f"""
<p>The sandbox is a live test environment for the render API. It runs the same code as production, but counts
requests on its own allowance, so test calls never spend the production one. No API key and no signup.</p>
<p>Sandbox base URL: <code>https://a2uicatalog.ai/api/sandbox</code></p>

<h2>Try it</h2>
<pre style="background:#0e1116;color:#c7d1e0;padding:14px 16px;border-radius:8px;overflow-x:auto;"><code>curl -i -X POST https://a2uicatalog.ai/api/sandbox/api/render \\
  -H "Content-Type: application/json" \\
  -d '{{"title": "Sandbox test", "blocks": [{{"type": "body", "text": "hello"}}]}}'</code></pre>
<p>The reply is a complete HTML page. The header <code>X-A2UI-Sandbox: true</code> confirms that the sandbox answered.</p>

<h2>Sandbox endpoints</h2>
<ul>
<li><code>GET /api/sandbox</code>: What the sandbox offers, as JSON. Spends nothing.</li>
<li><code>POST /api/sandbox/api/render</code>: Render one payload to an HTML page.</li>
<li><code>POST /api/sandbox/api/render/batch</code>: Render several payloads in one call.</li>
<li><code>POST /api/sandbox/api/render/jobs</code>: Render as a job, then poll its <code>status_url</code>. Sandbox jobs are not visible on the production job route.</li>
</ul>

<h2>What differs from production</h2>
<ul>
<li><strong>Allowance</strong>: 20 requests per IP per day, against 50 in production. The two counters are separate.</li>
<li><strong>Header</strong>: every sandbox reply carries <code>X-A2UI-Sandbox: true</code>.</li>
<li><strong>Everything else is the same</strong>: validation, errors, size limits and the rendered HTML. There are no mock replies.</li>
</ul>
<p>Over the allowance, the sandbox answers <code>429</code> with <code>Retry-After</code>. The <code>RateLimit</code> and
<code>RateLimit-Policy</code> headers say how much is left.</p>

<h2>What the sandbox does not cover</h2>
<p><code>/api/compose</code>, <code>/ask</code>, <code>/api/data</code> and the MCP server have no sandbox copy. The first three
only read or generate, so a test call costs quota and changes nothing. On the MCP server, every tool that stores, sends or
deletes something is annotated <code>readOnlyHint: false</code>.</p>

<p>See also: <a href="/docs/">API docs</a>, <a href="/openapi.json">OpenAPI specification</a> (the sandbox is its second
server) and <a href="/pricing/">limits</a>.</p>"""),
        "auth": dict(
            title="Authentication &amp; Security Docs",
            desc="A2UI Atomic Catalog authentication docs: unauthenticated MCP/REST access, rate limits, and enterprise OAuth.",
            jsonld=json.dumps({
                "@context": "https://schema.org", "@type": "WebPage",
                "url": f"{BASE}/auth/", "name": "Authentication & Security Docs — A2UI Atomic Catalog",
                "publisher": {"@id": f"{BASE}/#org"},
            }, indent=2),
            body=f"""
<p>Authentication and security documentation for developers and AI agents integrating with the A2UI Atomic Catalog.</p>

<h2>Public Unauthenticated Access</h2>
<p>The primary MCP server (<code>https://a2uicatalog.ai/mcp</code>) and public REST endpoints (<code>/api/compose</code>, <code>/ask</code>, <code>/spec.json</code>) require <strong>no API key</strong> and <strong>no account signup</strong>. Clients can send requests immediately.</p>

<h2>Auth Documentation &amp; Policies</h2>
<ul>
<li><a href="/auth.md">Authentication Guide (Markdown)</a> — architectural explanation and OAuth discovery</li>
<li><a href="/.well-known/agent-auth.md">Auth &amp; Rate Limits</a> — per-endpoint rate limits and enforcement policies</li>
<li><a href="/.well-known/oauth-authorization-server">OAuth Authorization Server Metadata</a> (RFC 8414)</li>
<li><a href="/.well-known/oauth-protected-resource/mcp-auth">OAuth Protected Resource Metadata</a> (RFC 9728)</li>
<li><a href="/openapi.json">OpenAPI 3.1 Specification</a></li>
<li><a href="/mcp">MCP Server Endpoint</a></li>
</ul>"""),
        "webhooks": dict(
            title="Webhooks &amp; Event Delivery",
            desc="A2UI Atomic Catalog webhooks and event delivery documentation: SSE streaming, JSON-RPC notifications, and Chat webhooks.",
            jsonld=json.dumps({
                "@context": "https://schema.org", "@type": "WebPage",
                "url": f"{BASE}/webhooks/", "name": "Webhooks & Event Delivery — A2UI Atomic Catalog",
                "publisher": {"@id": f"{BASE}/#org"},
            }, indent=2),
            body=f"""
<p>Event delivery, webhook integration, and streaming documentation for the A2UI Atomic Catalog.</p>

<h2>Event Delivery Architecture</h2>
<p>A2UI uses modern streaming and push transports designed for AI agents and chat surfaces:</p>
<ul>
<li><strong>MCP Streamable HTTP / JSON-RPC</strong> — live streaming tool invocations over <code>/mcp</code></li>
<li><strong>Server-Sent Events (SSE)</strong> — live incremental streaming on <code>/ask</code> (pass <code>Accept: text/event-stream</code>)</li>
<li><strong>Google Chat Webhooks</strong> — server-side rendering of cardsV2 messages directly posted to incoming webhook URLs</li>
</ul>

<h2>Developer Resources</h2>
<ul>
<li><a href="/docs/">API Documentation</a> — endpoint schemas and transport contracts</li>
<li><a href="/openapi.json">OpenAPI 3.1 Specification</a> — machine-readable spec</li>
<li><a href="/mcp">MCP Server Endpoint</a> — live streamable JSON-RPC 2.0 interface</li>
<li><a href="/developers/">Developers Guide</a> — deployment and integration guides</li>
</ul>"""),
        "versioning": dict(
            title="API Versioning &amp; Deprecation Policy",
            desc="A2UI Atomic Catalog API versioning policy: wire-format versioning (X-API-Version), deprecation timelines, and backward compatibility gates.",
            jsonld=json.dumps({
                "@context": "https://schema.org", "@type": "WebPage",
                "url": f"{BASE}/versioning/", "name": "API Versioning & Deprecation Policy — A2UI Atomic Catalog",
                "publisher": {"@id": f"{BASE}/#org"},
            }, indent=2),
            body=f"""
<p>Versioning and deprecation policy for developers and AI agents integrating with the A2UI Atomic Catalog.</p>

<h2>Wire-Format Versioning (X-API-Version)</h2>
<p>Every JSON response carries the wire-format version in an <code>X-API-Version: 1</code> header rather than an ephemeral URL path prefix. MCP client configurations remain stable and do not require URL migration on minor updates.</p>

<h2>Deprecation &amp; Sunset Policy</h2>
<p>Breaking changes are announced in advance via standard IETF headers:</p>
<ul>
<li><code>Deprecation</code> (RFC 9745) — timestamp when deprecation takes effect</li>
<li><code>Sunset</code> (RFC 8594) — timestamp when deprecated behavior is permanently removed (minimum 90 days notice)</li>
</ul>

<h2>CI Compatibility Parity Gate</h2>
<p>Every MCP server and API build runs structural parity tests in CI to verify that existing response shapes remain identical and non-breaking.</p>

<h2>Developer Resources</h2>
<ul>
<li><a href="/versioning.md">Versioning Policy (Markdown)</a> — full policy documentation</li>
<li><a href="/openapi.json">OpenAPI 3.1 Specification</a> — machine-readable contract</li>
<li><a href="/docs/">API Documentation</a> — REST endpoints and error contracts</li>
<li><a href="/mcp">MCP Server Endpoint</a> — JSON-RPC 2.0 integration surface</li>
<li><a href="/developers/">Developers Portal</a> — guide to tools and self-hosting</li>
</ul>"""),
        "pricing": dict(
            title="Pricing, Rate Limits &amp; Quotas",
            desc="A2UI Atomic Catalog pricing and rate limits: 100% free unauthenticated tier, per-endpoint daily quotas, and self-hosting runbooks.",
            jsonld=json.dumps({
                "@context": "https://schema.org", "@type": "WebPage",
                "url": f"{BASE}/pricing/", "name": "Pricing, Rate Limits & Quotas — A2UI Atomic Catalog",
                "publisher": {"@id": f"{BASE}/#org"},
            }, indent=2),
            body=f"""
<p>Pricing, rate limits, and quota information for the A2UI Atomic Catalog.</p>

<h2>Free Tier Limits</h2>
<p>All developer endpoints and MCP tools are completely free to use with no API key or credit card:</p>
<ul>
<li><code>/api/render</code>: 50 requests per IP per day</li>
<li><code>/api/compose</code>: 20 requests per IP per day</li>
<li><code>/ask</code>: 60 requests per IP per day</li>
<li><code>/spec.json</code> and catalog index: unlimited, cached via CDN</li>
</ul>

<h2>Zero-Cost Self-Hosting</h2>
<p>Need higher volume? Deploy your own Apps Script renderer or Cloud Run instance in minutes with zero hosting cost beyond your Google account.</p>

<h2>Developer Resources</h2>
<ul>
<li><a href="/pricing.md">Pricing Guide (Markdown)</a> — full terms and quota details</li>
<li><a href="/.well-known/agent-auth.md">Agent Auth &amp; Rate Limits</a> — live per-tool rate limits</li>
<li><a href="/openapi.json">OpenAPI 3.1 Specification</a> — machine-readable endpoint contracts</li>
<li><a href="/docs/">API Documentation</a> — REST endpoint reference</li>
<li><a href="/mcp">MCP Server Endpoint</a> — Model Context Protocol endpoint</li>
</ul>"""),
        "sdks": dict(
            title="SDKs &amp; Client Libraries",
            desc="A2UI Atomic Catalog SDK documentation: npm CLI and MCP server package (@a2uicatalog/mcp), Python client tools, Agent Skills, and REST SDKs.",
            jsonld=json.dumps({
                "@context": "https://schema.org", "@type": "APIReference",
                "url": f"{BASE}/sdks/", "name": "SDKs & Client Libraries — A2UI Atomic Catalog",
                "publisher": {"@id": f"{BASE}/#org"},
            }, indent=2),
            body=f"""
<p>Official client libraries, SDK packages, CLI tools, and agent integrations for the A2UI Atomic Catalog.</p>

<h2>1. Node.js &amp; CLI SDK (@a2uicatalog/mcp)</h2>
<p>The official npm package provides a standalone CLI renderer, a local MCP server for desktop editors, and build automation:</p>
<pre style="background:#0e1116;color:#c7d1e0;padding:14px 16px;border-radius:8px;overflow-x:auto;"><code># Render atom payload to HTML directly
npx -p @a2uicatalog/mcp a2ui render page.json

# Launch local MCP server for Claude Desktop or Cursor
npx @a2uicatalog/mcp</code></pre>
<p>Package registry entry: <a href="https://registry.npmjs.org/@a2uicatalog/mcp">@a2uicatalog/mcp on npm</a>.</p>

<h2>2. Agent Skills Integration</h2>
<p>Installable agent skills for Claude, Cursor, and Agent Skills-compatible clients:</p>
<pre style="background:#0e1116;color:#c7d1e0;padding:14px 16px;border-radius:8px;overflow-x:auto;"><code>npx skills add a2uicatalog/a2ui</code></pre>
<p>Includes skills for catalog discovery (<code>a2ui-catalog</code>), composition (<code>a2ui-compose</code>), MCP server connection (<code>a2ui-mcp</code>), and plain-HTTP use from scripts and CI (<code>a2ui-rest</code>).</p>

{PY_HTML}<h2>{3 + bool(PYPI_PUBLISHED)}. Python &amp; A2A SDK Integration</h2>
<p>For Python applications using Google's A2A protocol (<code>a2a-sdk</code>), connect over JSON-RPC or use the typed extension wrappers in the open-source repository (<code>renderers/a2a_extension.py</code>).</p>

<h2>{4 + bool(PYPI_PUBLISHED)}. Generating Typed SDKs from OpenAPI</h2>
<p>Generate native client SDKs for any language (TypeScript, Python, Go, Java, Swift) using OpenAPI Generator and our OpenAPI 3.1 specification:</p>
<pre style="background:#0e1116;color:#c7d1e0;padding:14px 16px;border-radius:8px;overflow-x:auto;"><code>npx @openapitools/openapi-generator-cli generate \\
  -i https://a2uicatalog.ai/openapi.json \\
  -g typescript-fetch \\
  -o ./src/a2ui-client</code></pre>

<h2>Developer Resources</h2>
<ul>
<li><a href="/openapi.json">OpenAPI 3.1 Specification</a> — machine-readable REST API schema</li>
<li><a href="/docs/">API Documentation</a> — REST endpoints and error contracts</li>
<li><a href="/mcp">MCP Server Endpoint</a> — remote Model Context Protocol endpoint</li>
<li><a href="/developers/">Developer Portal</a> — full integration guide and self-hosting runbooks</li>
<li><a href="/sdk.md">SDK Documentation (Markdown)</a> — agent-readable SDK guide</li>
<li><a href="https://github.com/a2uicatalog/a2ui">GitHub Repository</a> — source code and examples</li>
</ul>"""),
        "about": dict(
            title="About",
            desc=("What the A2UI Atomic Catalog is, who maintains it, and why a typed UI "
                  "vocabulary beats asking a model to write HTML."),
            jsonld=json.dumps({
                "@context": "https://schema.org", "@type": "AboutPage",
                "url": f"{BASE}/about/", "name": "About the A2UI Atomic Catalog",
                "publisher": {"@id": f"{BASE}/#org"},
            }, indent=2),
            body=f"""
<p>The A2UI Atomic Catalog is an open-source, typed UI vocabulary — <strong>{n} atoms</strong> —
that AI agents use to produce real rendered interfaces instead of generating HTML. An agent
names a component (<code>stat_card</code>, <code>gauge_sla</code>, <code>stepper</code>) and
passes data; a renderer that already knows that component draws it.
New to the protocol itself? Start with <a href="/what-is-a2ui/">What is A2UI?</a></p>

<h2>Why a vocabulary instead of generated markup</h2>
<p>A model writing HTML has to be correct every time, and its failure mode is markup that is
subtly wrong in ways nobody notices. A model naming a component from a fixed set can only fail
by naming something that does not exist — which fails immediately, at the schema boundary.
Constraining the output makes the system more reliable, not less capable.</p>

<h2>One payload, many surfaces</h2>
<p>The same payload renders on the web, Google Meet stages, Apps Script web apps, Google Chat
cards, and MCP Apps hosts such as claude.ai. Per-surface support is declared per atom, so an
atom that cannot work somewhere says so rather than degrading silently.</p>

<h2>Independence</h2>
<p>This is an independent, unofficial project. It is not affiliated with, endorsed by, or
sponsored by Google or Anthropic. A2UI is Google's protocol (official spec at
<a href="https://a2ui.org">a2ui.org</a>); MCP is Anthropic's. The catalogue is MIT licensed and
the full source is on <a href="{REPO}">GitHub</a>.</p>

<h2>Who maintains it</h2>
<p>Built and maintained by <a href="{LINKEDIN}">Curtis Krygier</a>. Design notes and build
write-ups are published on the <a href="/blog/">blog</a>.</p>

<h2>Start here</h2>
<ul>
<li><a href="/">Browse the catalogue</a> — search and preview every atom live</li>
<li><a href="/openapi.json">OpenAPI specification</a> — the full API surface</li>
<li><a href="/llms.txt">llms.txt</a> — the agent-facing overview</li>
<li><a href="/surfaces/mcp-apps">MCP Apps playground</a> — render atoms in a sandboxed MCP host</li>
<li><a href="/surfaces/claude-code">Claude Code surface</a> — render atoms natively in Claude Code panes</li>
</ul>"""),
        "contact": dict(
            title="Contact",
            desc="How to reach the maintainer of the A2UI Atomic Catalog, report an issue, or contribute.",
            jsonld=json.dumps({
                "@context": "https://schema.org", "@type": "ContactPage",
                "url": f"{BASE}/contact/", "name": "Contact",
                "publisher": {"@id": f"{BASE}/#org"},
            }, indent=2),
            body=f"""
<h2>Issues and contributions</h2>
<p>The fastest route for anything technical is the repository:
<a href="{REPO}/issues">{REPO.replace('https://','')}/issues</a>.
Bug reports, atom proposals and pull requests are all welcome there.</p>

<h2>Maintainer</h2>
<p>The catalogue is built and maintained by <a href="{LINKEDIN}">Curtis Krygier</a>.
LinkedIn is the most reliable way to get a direct reply.</p>

<h2>Integration questions</h2>
<p>If you are wiring an agent to the MCP server, the answers are usually already written down:
the <a href="/openapi.json">OpenAPI spec</a> describes every endpoint, and
<code>GET /mcp</code> with <code>Accept: application/json</code> returns a live server
descriptor listing every tool and its current rate limits. No API key or signup is required.</p>

<h2>Security</h2>
<p>If you believe you have found a security issue, please report it privately through the
GitHub repository's security advisory form rather than a public issue.</p>"""),
        "privacy": dict(
            title="Privacy",
            desc="What the A2UI Atomic Catalog stores, what it does not, and what the MCP server logs.",
            jsonld=json.dumps({
                "@context": "https://schema.org", "@type": "WebPage",
                "url": f"{BASE}/privacy/", "name": "Privacy",
                "publisher": {"@id": f"{BASE}/#org"},
            }, indent=2),
            body="""
<h2>The short version</h2>
<p>There are no accounts, no sign-up, no advertising and no third-party analytics or tracking
scripts on this site. Browsing the catalogue requires giving nothing.</p>

<h2>The MCP server</h2>
<p>The MCP endpoint at <code>a2uicatalog.ai/mcp</code> is unauthenticated and stores nothing
about who calls it. Rate limits are enforced against a <strong>SHA-256 hash of the client IP</strong>
with a counter — never the IP itself, and never any payload content. Those counters expire
automatically (7 days for preview limits, 24 hours for render limits).</p>

<h2>Rendering</h2>
<p>Surface content passed to <code>preview_url</code> or <code>render_surface</code> is rendered
and returned; it is not retained for analytics. Payloads sent to <code>publish_url</code> are
stored deliberately, because that tool exists to mint a shareable link — those entries carry a
TTL and can be removed at any time with <code>unpublish_url</code>.</p>

<h2>Logs</h2>
<p>The edge keeps standard operational request logs (path, status, timing) as any web host does.
Application logs record the tool name and duration of a call, not its content.</p>

<h2>Third parties</h2>
<p>The site is served by Cloudflare, whose own processing is covered by their privacy terms.
Atoms that fetch live data do so only through declared sources listed in the catalogue's
data-source registry — network access is not open-ended.</p>

<h2>Contact</h2>
<p>Questions about any of this: see the <a href="/contact/">contact page</a>.</p>"""),
    }


AGENTS_MD = """---
title: A2UI Atomic Catalog — agent guide
description: {n} typed UI atoms an AI agent composes into real rendered interfaces instead of generating HTML.
canonical: https://a2uicatalog.ai/agents.md
---

# A2UI Atomic Catalog — agent guide

> {n} typed UI atoms an AI agent composes into real rendered interfaces — web, Google Meet,
> Apps Script, Google Chat and MCP Apps — instead of generating HTML.

## Connect

MCP server (no auth, no signup):

    https://a2uicatalog.ai/mcp

`GET` it with `Accept: application/json` for a machine-readable descriptor listing every tool,
its rate limits and documentation links. `POST` speaks JSON-RPC 2.0 (MCP Streamable HTTP).

Documentation MCP server (no auth, separate identity — `a2uicatalog-docs`):

    https://a2uicatalog.ai/mcp-docs

`search_docs(query)` answers questions FROM this product's own docs (auth, versioning,
pricing, API surface, runbook catalog). Use the server above to take actions; use this one
to answer doc questions.

CLI / local MCP server (npm, no account needed):

    npx -p @a2uicatalog/mcp a2ui render page.json

Renders a payload to HTML with no MCP client at all. The same package also runs as a local
MCP server (`a2uicatalog-mcp` bin) for Claude Desktop/Cursor, and deploys a `training.md` to
your own Google Apps Script web app via `build_app`. https://registry.npmjs.org/@a2uicatalog/mcp

## When to use this

Use it when you need to SHOW something rather than describe it: a chart, a status board, a
step-by-step procedure, a comparison table, a dashboard, a decision tree.

Do NOT use it for plain prose answers, for fetching data (it renders data; it only reaches
declared sources), or on hosts that cannot display HTML.

## How to use it correctly

1. `list_catalogs` — pick the catalog slice for the need. Do not load the whole vocabulary.
2. `get_catalog` — read the real field contracts. Never guess a field name.
3. Render:
   - `render_surface` on MCP Apps-capable hosts (renders inline in the conversation)
   - `preview_url` elsewhere (returns a shareable link)
   - `make_surface_url` to render against the caller's OWN deployed renderer, unlimited

## Machine-readable entry points

| Document | URL |
|---|---|
| Developer guide & API docs | https://a2uicatalog.ai/developers/ |
| SDKs & client libraries | https://a2uicatalog.ai/sdks/ |
| CLI / local MCP server (npm) | https://registry.npmjs.org/@a2uicatalog/mcp |
| Agent Skills index | https://a2uicatalog.ai/.well-known/agent-skills/index.json |
| OpenAPI specification | https://a2uicatalog.ai/openapi.json |
| Full atom vocabulary | https://a2uicatalog.ai/spec.json |
| Strict per-atom JSON Schema | https://a2uicatalog.ai/catalogue/atoms-json-schema.json |
| Catalog selection menu | https://a2uicatalog.ai/catalogue/index.json |
| ARD discovery document | https://a2uicatalog.ai/.well-known/ard.json |
| Auth & rate limits | https://a2uicatalog.ai/.well-known/agent-auth.md |
| Authentication guide | https://a2uicatalog.ai/auth.md |
| SDK documentation | https://a2uicatalog.ai/sdk.md |
| Pricing & limits | https://a2uicatalog.ai/pricing.md |
| Versioning policy | https://a2uicatalog.ai/versioning.md |
| Agent overview | https://a2uicatalog.ai/llms.txt |

## Terms

Free and MIT licensed. No API key or signup. Rate limits are per-tool and published in the
descriptor. Independent, unofficial project — not affiliated with, endorsed by or sponsored by
Google or Anthropic. A2UI is Google's protocol; MCP is Anthropic's.

Source: https://github.com/a2uicatalog/a2ui
Maintained by Curtis Krygier — https://www.linkedin.com/in/curtiskrygier
"""


DEVELOPERS_LLMS_TXT = """# A2UI Atomic Catalog — Developers

> Scoped context for integration questions only. For the full site overview, see
> https://a2uicatalog.ai/llms.txt instead.

## Connect

- MCP server: https://a2uicatalog.ai/mcp — no API key, no signup. `POST` speaks JSON-RPC 2.0
  (Streamable HTTP). `GET` with `Accept: application/json` returns a live server descriptor
  (every tool, current rate limits).
- Documentation MCP server: https://a2uicatalog.ai/mcp-docs — a separate identity
  (`a2uicatalog-docs`) exposing `search_docs(query)`/`list_docs()` over this product's own
  docs, distinct from the product server above.
- REST: `GET /spec.json` (full atom vocabulary), `GET /catalogue/atoms-json-schema.json`
  (strict per-atom JSON Schema for constrained decoding), `POST /api/compose` (natural
  language to atom blocks).
- CLI (npm, no account): `npx -p @a2uicatalog/mcp a2ui render page.json` — same package also
  runs as a local MCP server for Claude Desktop/Cursor. https://registry.npmjs.org/@a2uicatalog/mcp

## Reference

- OpenAPI 3.1 specification: https://a2uicatalog.ai/openapi.json
- Auth & rate limits (the real per-tool numbers): https://a2uicatalog.ai/.well-known/agent-auth.md
- Self-host your own renderer (4 commands, no cost beyond a Google account):
  https://a2uicatalog.ai/developers/

## Terms

Free, MIT licensed, no signup. Source: https://github.com/a2uicatalog/a2ui
"""


SURFACES_LLMS_TXT = """# A2UI Atomic Catalog — Surfaces

> Scoped context: which rendering surfaces exist and how they differ. For the full
> site overview see https://a2uicatalog.ai/llms.txt; for integration mechanics see
> https://a2uicatalog.ai/developers/llms.txt.

## The surfaces

One payload, several renderers. Per-surface support is declared PER ATOM in
`spec.json` (`surfaces.works_on`) — an atom that cannot render somewhere says so
rather than degrading silently. Always check that field before composing for a
specific surface.

- `web` — the reference renderer; the widest support.
- `mcp-apps` — renders inline inside MCP Apps hosts (e.g. claude.ai) via `render_surface`.
- `google-meet-stage` — Meet add-on stage.
- `google-apps-script-web` — self-hosted Apps Script web app; deploy your own for
  unmetered rendering.
- `google-apps-script-side-panel` — Apps Script side panel.
- `google-chat` — Chat cards; visuals arrive as server-rendered images (Chat's own
  widget set cannot express custom charts or layout).
- `claude-code` — native terminal panes inside Claude Code via the `claude-code-surface/`
  plugin (a mod); a subset of atoms, others show a placeholder.
- `email` / `pdf` — static print channels; no scripting, no interactivity.

## Choosing one

Ask what the host can actually display. MCP Apps hosts render inline. Everything
else takes a link (`preview_url`, or `make_surface_url` against your own renderer).
Static channels (`email`, `pdf`) need the image/print path, not interactive atoms.

## Reference

- Per-atom surface support: https://a2uicatalog.ai/spec.json
- Live playground: https://a2uicatalog.ai/surfaces/mcp-apps
"""


# French landing page (2026-11-12, owner go). A French search for "catalogue A2UI" ranked a
# French competitor's page above us: their title and <h1> were the exact words, ours spell it
# "Catalog". The brand stays "A2UI Atomic Catalog" (owner: "as long as we retain catalog"); this
# page carries the French spelling and wording, paired with the homepage by hreflang both ways.
FR_PAGE = """<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>Catalogue A2UI — composants A2UI pour agents IA · A2UI Atomic Catalog</title>
<meta name="description" content="Catalogue A2UI open source : {n} composants A2UI typés pour agents IA. Serveur MCP gratuit, sans clé ni inscription. Rendu web, Google Meet, Apps Script, Chat, Android, Slides.">
<link rel="canonical" href="{base}/fr/">
<link rel="alternate" hreflang="en" href="{base}/">
<link rel="alternate" hreflang="fr" href="{base}/fr/">
<link rel="alternate" hreflang="x-default" href="{base}/">
<meta property="og:type" content="website">
<meta property="og:locale" content="fr_FR">
<meta property="og:title" content="Catalogue A2UI — A2UI Atomic Catalog">
<meta property="og:description" content="{n} composants A2UI typés avec lesquels un agent IA construit de vraies interfaces, au lieu de générer du HTML.">
<meta property="og:url" content="{base}/fr/">
<meta property="og:image" content="{base}/brand/og-card.png">
<script type="application/ld+json">
{jsonld}
</script>
{site_head_js}
<style>{site_css}
.trust{{max-width:860px;margin:0 auto;padding:36px 24px 72px}}
.trust .wrap{{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);
 padding:40px 44px;box-shadow:var(--shadow)}}
.trust h1{{margin:0 0 6px;font-size:2rem;font-weight:800;letter-spacing:-.02em}}
.trust h2{{font-size:1.15rem;margin:2rem 0 .5rem}}
.trust p.k{{color:var(--text-muted);font-size:.78rem;letter-spacing:.09em;text-transform:uppercase;font-weight:650;margin:0 0 26px}}
.trust .wrap p,.trust .wrap li{{color:var(--text)}}
.trust a{{color:var(--accent)}}
.trust code{{background:var(--code-bg);padding:2px 6px;border-radius:5px;font-size:.9em;font-family:ui-monospace,'SF Mono',Monaco,monospace}}
.trust pre code{{background:none;padding:0;border-radius:0}}
.trust footer{{margin-top:22px;padding-top:0;border-top:0;font-size:.78rem;color:var(--text-muted);display:block}}
@media(max-width:640px){{.trust{{padding:24px 16px 56px}}.trust .wrap{{padding:28px 20px}}}}
</style>
</head>
<body>
{site_header}
<main class="trust">
<div class="wrap">
<h1>Catalogue A2UI</h1>
<p class="k">A2UI Atomic Catalog, en français</p>

<p>L’<strong>A2UI Atomic Catalog</strong> (a2uicatalog) est un catalogue open source de {n} composants
A2UI typés, les « atomes », avec lesquels un agent IA construit de vraies interfaces au lieu de
générer du HTML. Le nom du projet reste en anglais ; le reste du site aussi.</p>

<h2>Qu’est-ce qu’A2UI ?</h2>
<p>A2UI (<span lang="en">Agent-to-User Interface</span>) est un protocole ouvert de Google. L’agent décrit
l’interface en JSON ; un moteur de rendu l’affiche avec ses propres composants. L’agent n’envoie
jamais de code exécutable. Spécification officielle : <a href="https://a2ui.org" hreflang="en">a2ui.org</a>
(en anglais). Guide pas à pas : <a href="/what-is-a2ui/" hreflang="en">What is A2UI?</a> (en anglais).</p>

<h2>Ce que contient le catalogue</h2>
<ul>
<li>{n} atomes typés (cartes, tableaux, graphiques, formulaires…), chacun avec son schéma de champs dans
<a href="/spec.json"><code>/spec.json</code></a>.</li>
<li>Un serveur MCP gratuit à l’adresse <code>https://a2uicatalog.ai/mcp</code>, sans clé d’API ni inscription,
inscrit au registre officiel MCP sous <code>ai.a2uicatalog/catalog</code>.</li>
<li>Une API REST décrite en OpenAPI 3.1 : <code>POST /api/render</code> renvoie une page HTML complète,
et un bac à sable (<code>/api/sandbox</code>) permet de tester sans entamer le quota.</li>
<li>Des moteurs de rendu pour le web, Google Meet, Google Apps Script, Google Chat, les hôtes MCP Apps et
Android, ainsi que la génération de présentations Google Slides et PowerPoint.</li>
</ul>

<h2>Pour commencer</h2>
<pre style="background:#0e1116;color:#c7d1e0;padding:14px 16px;border-radius:8px;overflow-x:auto;"><code>POST https://a2uicatalog.ai/mcp
Content-Type: application/json

{{"jsonrpc": "2.0", "id": 1, "method": "tools/list"}}</code></pre>
<p>Pour tester manuellement un document A2UI : le <a href="https://a2uicatalog.ai/surfaces/mcp-apps/">bac à sable interactif</a>.
Pour parcourir les composants : <a href="/atoms/">tous les atomes de A à Z</a>.
Documentation d’intégration : <a href="/docs/" hreflang="en">/docs/</a> (en anglais).</p>

<h2>Licence et statut</h2>
<p>Gratuit, sous licence MIT ; le code source est sur <a href="{repo}">GitHub</a>. Projet indépendant et non
officiel, basé en France : il n’est ni affilié à Google, Anthropic ou OpenAI, ni approuvé ou parrainé par ces derniers.
A2UI est le protocole de Google ; MCP celui d’Anthropic.</p>
<p><a href="/" hreflang="en" lang="en">A2UI Atomic Catalog — English homepage</a></p>
</div>
<footer>Catalogue indépendant et non officiel. Maintenu par <a href="{li}">Curtis Krygier</a>. Licence MIT.</footer>
</main>
{site_foot_js}
</body>
</html>
"""


# The 404 page. Was hand-maintained (and the odd one out: no header, no tokens); now generated with
# the same chrome as every other page so a brand change reaches it too. Deliberately no canonical/og:
# an error page must not be indexed or shared as the site's identity.
NOT_FOUND_PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>Page not found — A2UI Atomic Catalog</title>
<meta name="description" content="This page doesn't exist. Links to the catalog's real machine-readable surfaces: sitemap, llms.txt, developer docs.">
<meta name="robots" content="noindex">
<link rel="canonical" href="https://a2uicatalog.ai/">
{site_head_js}
<style>{site_css}
.trust{{max-width:720px;margin:0 auto;padding:48px 24px 72px}}
.trust .wrap{{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:40px 44px;box-shadow:var(--shadow)}}
.trust h1{{margin:0 0 6px;font-size:1.9rem;font-weight:800;letter-spacing:-.02em}}
.trust .k{{color:var(--text-muted);font-size:.78rem;letter-spacing:.09em;text-transform:uppercase;font-weight:650;margin:0 0 26px}}
.trust a{{color:var(--accent)}}
.trust code{{background:var(--code-bg);padding:2px 6px;border-radius:5px;font-size:.9em}}
.trust ul{{padding-left:1.2em}}
.trust footer{{margin-top:22px;padding-top:0;border-top:0;font-size:.78rem;color:var(--text-muted);display:block}}
</style>
</head>
<body>
{site_header}
<main class="trust">
<div class="wrap">
<h1>404 — Page not found</h1>
<p class="k">A2UI Atomic Catalog</p>
<p>That path doesn't exist on this site. If you arrived here as an agent probing a link, the
real machine-readable entry points are below — <code>/.well-known/api-catalog</code> is the one
that indexes everything else in a single hop.</p>
<ul>
<li><a href="/sitemap.xml">/sitemap.xml</a> — every real page on the site</li>
<li><a href="/llms.txt">/llms.txt</a> — agent-facing overview and integration links</li>
<li><a href="/.well-known/api-catalog">/.well-known/api-catalog</a> — RFC 9727 linkset indexing the full machine surface</li>
<li><a href="/developers/">/developers/</a> — human integration guide (MCP + REST)</li>
<li><a href="/openapi.json">/openapi.json</a> — the REST API spec</li>
</ul>
</div>
<footer>Independent, unofficial catalog — not affiliated with, endorsed by, or sponsored by Google or Anthropic.
A2UI is Google's protocol; MCP is Anthropic's. Maintained by <a href="{li}">Curtis Krygier</a>. MIT License.</footer>
</main>
{site_foot_js}
</body>
</html>
"""


def main():
    n = _n()
    for slug, p in pages(n).items():
        d = os.path.join(PUBLIC, slug)
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as f:
            f.write(PAGE.format(slug=slug, base=BASE, li=LINKEDIN,
                                site_head_js=_site.SITE_HEAD_JS, site_css=_site.SITE_BASE_CSS,
                                site_header=_site.site_header(_NAV_ACTIVE.get(slug, "")),
                                site_foot_js=_site.SITE_FOOT_JS, **p))
        print(f"wrote public/{slug}/index.html")

    with open(os.path.join(PUBLIC, "404.html"), "w", encoding="utf-8") as f:
        f.write(NOT_FOUND_PAGE.format(li=LINKEDIN, site_head_js=_site.SITE_HEAD_JS, site_css=_site.SITE_BASE_CSS,
                                      site_header=_site.site_header(""), site_foot_js=_site.SITE_FOOT_JS))
    print("wrote public/404.html")

    fr_dir = os.path.join(PUBLIC, "fr")
    os.makedirs(fr_dir, exist_ok=True)
    fr_jsonld = json.dumps({
        "@context": "https://schema.org", "@type": "WebPage",
        "url": f"{BASE}/fr/", "name": "Catalogue A2UI — A2UI Atomic Catalog", "inLanguage": "fr",
        "about": {"@id": f"{BASE}/#software"}, "publisher": {"@id": f"{BASE}/#org"},
    }, indent=2, ensure_ascii=False)
    with open(os.path.join(fr_dir, "index.html"), "w", encoding="utf-8") as f:
        f.write(FR_PAGE.format(n=n, base=BASE, li=LINKEDIN, repo=REPO, jsonld=fr_jsonld,
                               site_head_js=_site.SITE_HEAD_JS, site_css=_site.SITE_BASE_CSS,
                               site_header=_site.site_header(""), site_foot_js=_site.SITE_FOOT_JS))
    print("wrote public/fr/index.html")

    with open(os.path.join(PUBLIC, "agents.md"), "w", encoding="utf-8") as f:
        f.write(AGENTS_MD.format(n=n))
    print("wrote public/agents.md")

    # A markdown twin of the homepage — a cold-arriving agent that only knows
    # to try the .md suffix gets a real, canonical summary instead of a 404.
    # Deliberately NOT the same content as agents.md: this is a description
    # of the SITE (what it is, top links); agents.md is a HOW-TO for the MCP
    # server. Different questions, kept separate rather than aliased.
    index_md = f"""---
title: A2UI Atomic Catalog
description: {n} typed UI atoms an AI agent composes into real rendered interfaces instead of generating HTML.
canonical: {BASE}/
---

# A2UI Atomic Catalog

{n} typed UI atoms an AI agent composes into real rendered interfaces — web, Google Meet,
Apps Script, Google Chat and MCP Apps — instead of generating HTML.

## Start here

- [Browse the catalog]({BASE}/) — search and preview every atom live
- [Developers]({BASE}/developers/) — MCP + REST integration guide
- [OpenAPI specification]({BASE}/openapi.json)
- [agents.md]({BASE}/agents.md) — agent-facing how-to
- [MCP Apps playground]({BASE}/surfaces/mcp-apps)
- [Claude Code surface]({BASE}/surfaces/claude-code)

## What this is

An independent, unofficial, open-source project (MIT licensed). Not affiliated with, endorsed
by, or sponsored by Google or Anthropic. A2UI is Google's protocol; MCP is Anthropic's.

Source: {REPO}
Maintained by Curtis Krygier — {LINKEDIN}
"""
    with open(os.path.join(PUBLIC, "index.md"), "w", encoding="utf-8") as f:
        f.write(index_md)
    print("wrote public/index.md")

    PY_MD = (f"- **Python client**: [`a2uicatalog`]({PYPI_URL}) on PyPI (`pip install a2uicatalog`); source `sdk/python/` in the GitHub repo\n" if PYPI_PUBLISHED else "")
    PY_LLMS = ("- Python SDK: `a2uicatalog` on PyPI (`pip install a2uicatalog`) (" + PYPI_URL + ")\n" if PYPI_PUBLISHED else "")

    # Markdown SDK guide
    sdk_md = f"""---
title: A2UI Atomic Catalog — SDK & Client Libraries
description: Official SDKs, CLI tools, Agent Skills, and client generators for A2UI Atomic Catalog.
canonical: {BASE}/sdk.md
---

# A2UI Atomic Catalog — SDK & Client Libraries

Official client libraries, SDK packages, CLI tools, and agent integrations for the A2UI Atomic Catalog ({n} atoms).

## Official Packages

- **npm CLI / Local MCP Server**: [`@a2uicatalog/mcp`](https://registry.npmjs.org/@a2uicatalog/mcp)
  - Direct render: `npx -p @a2uicatalog/mcp a2ui render page.json`
  - Local MCP server: `npx @a2uicatalog/mcp`
- **Agent Skills**: `npx skills add a2uicatalog/a2ui` (skills index at `{BASE}/.well-known/agent-skills/index.json`)
{PY_MD}- **Python / A2A Extension**: `renderers/a2a_extension.py` in the GitHub repo for A2A SDK interop.

## Generating Native Client SDKs

Generate typed client SDKs in any language from our OpenAPI 3.1 specification:

    npx @openapitools/openapi-generator-cli generate \\
      -i {BASE}/openapi.json \\
      -g typescript-fetch \\
      -o ./src/a2ui-client

## Reference

- Developer Portal: {BASE}/developers/
- OpenAPI Specification: {BASE}/openapi.json
- MCP Server Endpoint: {BASE}/mcp
- Full Atom Vocabulary: {BASE}/spec.json
- Full documentation: {BASE}/docs/
"""
    with open(os.path.join(PUBLIC, "sdk.md"), "w", encoding="utf-8") as f:
        f.write(sdk_md)
    print("wrote public/sdk.md")

    with open(os.path.join(PUBLIC, "sdks.md"), "w", encoding="utf-8") as f:
        f.write(sdk_md)
    print("wrote public/sdks.md")

    sdk_dir = os.path.join(PUBLIC, "sdks")
    os.makedirs(sdk_dir, exist_ok=True)
    sdks_llms_txt = f"""# A2UI Atomic Catalog — SDKs

> Scoped context for SDKs, CLI tools, and client packages. For the full site overview,
> see https://a2uicatalog.ai/llms.txt instead.

## Packages

- npm / CLI SDK: `@a2uicatalog/mcp` on npm (`npx -p @a2uicatalog/mcp a2ui render page.json`)
{PY_LLMS}- Agent Skills: `npx skills add a2uicatalog/a2ui` (https://a2uicatalog.ai/.well-known/agent-skills/index.json)
- Remote MCP server: https://a2uicatalog.ai/mcp
- OpenAPI 3.1 specification: https://a2uicatalog.ai/openapi.json

## Terms

Free, MIT licensed, no signup. Source: https://github.com/a2uicatalog/a2ui
"""
    with open(os.path.join(sdk_dir, "llms.txt"), "w", encoding="utf-8") as f:
        f.write(sdks_llms_txt)
    print("wrote public/sdks/llms.txt")

    # Modular llms.txt (2026-07-31): a section-scoped context file so an
    # agent working an integration question fetches ~700 bytes instead of
    # the whole-site llms.txt. Real subset of agents.md/developers content,
    # not a duplicate — see DEVELOPERS_LLMS_TXT's header note pointing back
    # to the full-site doc.
    dev_dir = os.path.join(PUBLIC, "developers")
    os.makedirs(dev_dir, exist_ok=True)
    with open(os.path.join(dev_dir, "llms.txt"), "w", encoding="utf-8") as f:
        f.write(DEVELOPERS_LLMS_TXT)
    print("wrote public/developers/llms.txt")

    # Second scoped section: "which surface do I target?" is a genuinely
    # different question from "how do I integrate?", and the answer is long
    # enough that folding it into the developers file would bury both.
    surf_dir = os.path.join(PUBLIC, "surfaces")
    os.makedirs(surf_dir, exist_ok=True)
    with open(os.path.join(surf_dir, "llms.txt"), "w", encoding="utf-8") as f:
        f.write(SURFACES_LLMS_TXT)
    print("wrote public/surfaces/llms.txt")


if __name__ == "__main__":
    main()
