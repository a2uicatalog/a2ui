---
title: API Sandbox — A2UI Atomic Catalog
description: The A2UI Atomic Catalog API sandbox: test the render API with the production code on a separate allowance of 20 requests per IP per day. No key, no signup.
canonical: https://a2uicatalog.ai/docs/sandbox/
generated_by: gen_page_twins.py
---

# A2UI Atomic Catalog — API Sandbox

## Developer & Agent Documentation

The sandbox is a live test environment for the render API. It runs the same code as production, but counts requests on its own allowance, so test calls never spend the production one. No API key and no signup.

Sandbox base URL: `https://a2uicatalog.ai/api/sandbox`

## Try it

```
curl -i -X POST https://a2uicatalog.ai/api/sandbox/api/render \
  -H "Content-Type: application/json" \
  -d '{"title": "Sandbox test", "blocks": [{"type": "body", "text": "hello"}]}'
```

The reply is a complete HTML page. The header `X-A2UI-Sandbox: true` confirms that the sandbox answered.

## Sandbox endpoints

- `GET /api/sandbox`: What the sandbox offers, as JSON. Spends nothing.
- `POST /api/sandbox/api/render`: Render one payload to an HTML page.
- `POST /api/sandbox/api/render/batch`: Render several payloads in one call.
- `POST /api/sandbox/api/render/jobs`: Render as a job, then poll its `status_url`. Sandbox jobs are not visible on the production job route.

## What differs from production

- **Allowance**: 20 requests per IP per day, against 50 in production. The two counters are separate.
- **Header**: every sandbox reply carries `X-A2UI-Sandbox: true`.
- **Everything else is the same**: validation, errors, size limits and the rendered HTML. There are no mock replies.

Over the allowance, the sandbox answers `429` with `Retry-After`. The `RateLimit` and `RateLimit-Policy` headers say how much is left.

## What the sandbox does not cover

`/api/compose`, `/ask`, `/api/data` and the MCP server have no sandbox copy. The first three only read or generate, so a test call costs quota and changes nothing. On the MCP server, every tool that stores, sends or deletes something is annotated `readOnlyHint: false`.

See also: [API docs](https://a2uicatalog.ai/docs/), [OpenAPI specification](https://a2uicatalog.ai/openapi.json) (the sandbox is its second server) and [limits](https://a2uicatalog.ai/pricing/).
