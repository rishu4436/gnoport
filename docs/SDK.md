# SDK

## HTML

```html
<script src="https://YOUR_GNOPORT_DOMAIN/sdk/v1/gnoport.js" defer></script>
<gnoport-widget project-id="PROJECT_ID" widget-id="WIDGET_ID" theme="dark"></gnoport-widget>
```

Replace the domain after deployment. Locally it is `http://localhost:3000/sdk/v1/gnoport.js`.

The loader creates an iframe to `/embed/widget`. It ignores messages whose origin is not the GNOPORT origin.

## React

`@gnoport/widget-sdk` exports `parseEnvelope`, `signingSession`, and `loaderSource`. A host should pass `projectId` and `widgetId` only. Amounts and recipients are loaded from the stored widget.

## HTTP

The API in `apps/api` implements `/v1/networks`, `/v1/projects`, `/v1/quotes/swap`, `/v1/quotes/bridge`, `/v1/quotes/cross-chain`, `/v1/tokens/preview`, `/v1/widgets`, `/v1/links`, `/v1/analytics/projects/:id`, `/v1/webhooks`, `/v1/ai/ask`, and `/v1/health`.

Preparation never signs.
