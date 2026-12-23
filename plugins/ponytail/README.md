# ponytail (vendored, runs on bun)

Copy of [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) at c018488 (MIT, see LICENSE).
Upstream hardcodes `node` in its hooks and a marketplace entry cannot replace them; the hooks here are declared in
`.claude-plugin/marketplace.json` and run with `bun`.

Left out: the Claude Code band / task board (`/ponytail band`), its webhook, and other agents' adapters.

Update: copy `LICENSE`, `skills/` and the `hooks/` files present here from upstream, drop `skills/plugin.json`
the band lines in `ponytail-help` and the `band` branch in `ponytail-mode-tracker.js`.
