---
name: embed-apps
plugin: coding
description: >
  Embed one BMS app (*.bmsuisse.ch) inside another: iframe on desktop, plain link on mobile, Entra login per app
  via a sign-in popup. Trigger on: embed a BMS app in another, iframe between BMS apps, /embed routes,
  sign-in button in an embedded BMS app.
---

# Embed BMS apps in each other

## Situation

- All apps live under `*.bmsuisse.ch` (same site), log in with Entra, and each has **its own app registration and
  its own session cookie**. Keep it that way: no central app registration, no shared `Domain=.bmsuisse.ch` cookie.
- An iframe is a full instance of the other app and authenticates with **that app's own cookie**. Same-site cookies
  are sent in the frame, so a logged-in embed just works. Token scopes of the host are irrelevant.
- What breaks is **login inside the frame**: Entra refuses to render in a frame, and its cookies are third-party
  there (blocked on Safari/iOS, incognito, strict policies). So: **never redirect to Entra from inside a frame.**
- Decision:
  - Desktop (fine pointer + hover; all desktop browsers work, the sign-in popup never needs third-party cookies):
    iframe on a dedicated `/embed/*` route.
  - Mobile / coarse pointer: plain link to the app (top-level redirect login works fine, Entra SSO is silent).
  - Not logged in inside the frame: show a **Sign in** button that opens a popup with the app's normal login.

## Embedded app (the one being framed)

### 1. Allow framing on `/embed/*` only

```python
def with_frame_ancestors(csp: str | None, value: str) -> str:
    """Keep the app's other CSP directives, replace only frame-ancestors."""
    parts = [p.strip() for p in (csp or "").split(";") if p.strip() and not p.strip().startswith("frame-ancestors")]
    return "; ".join([*parts, f"frame-ancestors {value}"])

@app.middleware("http")
async def frame_policy(request: Request, call_next):
    resp = await call_next(request)
    path = request.url.path
    embed = path == "/embed" or path.startswith("/embed/")  # not startswith("/embed"): would match /embedding
    resp.headers["Content-Security-Policy"] = with_frame_ancestors(
        resp.headers.get("content-security-policy"),
        "'self' https://*.bmsuisse.ch" if embed else "'none'",
    )
    if embed:
        if "x-frame-options" in resp.headers:
            del resp.headers["x-frame-options"]
    else:
        resp.headers["X-Frame-Options"] = "DENY"  # fallback for browsers without frame-ancestors
    return resp
```

### 2. Never 302 to login when framed

- Auth middleware: for `/embed/*` or `Sec-Fetch-Dest: iframe` do not redirect; let the SPA render the sign-in screen.
- API calls without session return `401` JSON as usual.
- The frontend `/embed/*` route guard calls `GET /api/auth/me`; on 401 it renders `<EmbedSignIn />`.

### 3. Sign-in popup

```tsx
function EmbedSignIn({ appName }: { appName: string }) {
  const qc = useQueryClient();
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => qc.invalidateQueries({ queryKey: ["me"] }), 1500);
    const stop = setTimeout(() => setWaiting(false), 5 * 60_000);
    return () => { clearInterval(t); clearTimeout(stop); };
  }, [waiting, qc]);
  return (
    <Button
      data-testid="embed-signin"
      onClick={() => {
        window.open("/api/auth/sso/login?return_to=/embed/auth-done", "bms-signin", "popup,width=480,height=640");
        setWaiting(true);
      }}
    >
      Sign in to {appName}
    </Button>
  );
}
```

- Must run in a click handler (user gesture), otherwise popup blockers drop it.
- Do not rely on `popup.closed` (Entra's COOP headers can make it always true); poll `/api/auth/me` instead.
- `/embed/auth-done`: a tiny page that calls `window.close()` and shows "You can close this window" as fallback.
- `return_to` must be a same-origin relative path (allowlist), never an arbitrary URL.
- The popup sets the app's own cookie; the frame sees it immediately. Entra SSO usually makes the popup flash and close.
- Use a long sliding session (8-12 h) so the button rarely shows.

### 4. Graph / API scopes the app needs (e.g. `Mail.Read`)

- Request them in the **app's own registration**, never in a shared one.
- Missing scope: the embed shows a **Connect** button that opens the same popup against the app's own
  `/api/auth/connect?scope=Mail.Read` (incremental consent, top-level, so it works in every browser).
- Cache the resulting token server-side per user `oid`; the frame never talks to Entra.

### 5. Messages to the host (`postMessage`)

```ts
const HOST = /^https:\/\/[a-z0-9-]+\.bmsuisse\.ch$/;
const hostOrigin = location.ancestorOrigins?.[0] ?? (document.referrer ? new URL(document.referrer).origin : "");
const send = (msg: object) => HOST.test(hostOrigin) && parent.postMessage(msg, hostOrigin);
new ResizeObserver(() => send({ type: "bms:resize", height: document.documentElement.scrollHeight })).observe(document.body);
```

- Message types: `bms:resize`, `bms:navigate` (embed asks the host to open a URL top-level).
- Links that leave the embed: `target="_top"`.
- Embed layout: no sidebar/header, theme and language from query params (`?theme=dark&lang=de`), same `@bmsuisse/ui` tokens.
- Modals/popovers are clipped by the frame; keep them inside the embed's own viewport.

## Host app (the one embedding)

```tsx
const canEmbed = window.matchMedia("(hover: hover) and (pointer: fine)").matches; // not by browser name: Chrome on iOS is WebKit
const ORIGIN = "https://onesales.bmsuisse.ch";

function EmbeddedApp({ path }: { path: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(600);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin !== ORIGIN || e.source !== ref.current?.contentWindow) return;
      if (e.data?.type === "bms:resize") setHeight(e.data.height);
      if (e.data?.type === "bms:navigate") {
        const url = new URL(String(e.data.url), ORIGIN);
        if (url.origin === ORIGIN) window.location.assign(url); // never navigate to arbitrary URLs from a message
      }
    };
    addEventListener("message", on);
    return () => removeEventListener("message", on);
  }, []);
  if (!canEmbed) return <a href={`${ORIGIN}${path}`}>Open in OneSales</a>;
  return <iframe ref={ref} src={`${ORIGIN}/embed${path}`} style={{ height }} title="OneSales" />;
}
```

- Check `e.origin` against an allowlist **and** `e.source`; never `postMessage(..., "*")`.
- Skip the `sandbox` attribute; if you add it, it needs `allow-same-origin allow-scripts allow-popups allow-forms` (login popup and cookies).

## Don't

- Central app registration or shared `.bmsuisse.ch` session cookie (security review will reject it; blast radius).
- MSAL.js silent login (`ssoSilent`, `prompt=none`) in a hidden iframe: works on some desktop Chrome setups, fails on Safari/iOS and incognito.
- Redirect to `login.microsoftonline.com` inside a frame ("refused to connect").
- `frame-ancestors *` or framing allowed on non-`/embed` routes (clickjacking).
- Decide by user-agent string; use pointer media query and `Sec-Fetch-Dest`.

## Test checklist

- Logged out: the embed shows the button, popup logs in, the frame loads without a manual reload.
- Session expiry while the embed is open shows the button again.
- Chrome incognito, popup blocker on, mobile viewport (link instead of iframe).
- A non-`/embed` URL cannot be framed (`refused to connect`).
- `data-testid` on the button and the embed container for e2e.
