// The shape of `bdt pr info --json`, kept free of zod and the Paseo SDK so the tests run without an install

export interface IssueLink {
  number: number;
  url: string;
}

export interface PrInfo extends IssueLink {
  title: string;
  state: string;
  draft: boolean;
  build: string | null;
  issues: IssueLink[];
}

export const MAX_TITLE = 50;

const LINK = /^https:\/\/(github\.com|dev\.azure\.com)\/[^\s\x00-\x1f]*$/;

function isLink(x: unknown): x is IssueLink {
  const o = x as Partial<IssueLink> | null;
  return (
    typeof o?.number === "number" &&
    typeof o.url === "string" &&
    LINK.test(o.url)
  );
}

// Only what has the shape `bdt pr info --json` produces, so a shadowing or outdated `bdt` on PATH
// can't make a pill open an arbitrary link
export function validated(x: unknown): PrInfo | undefined {
  if (!isLink(x)) return undefined;
  const o = x as unknown as Record<string, unknown>;
  if (!Array.isArray(o.issues) || !o.issues.every(isLink)) return undefined;
  return {
    number: x.number,
    url: x.url,
    title: typeof o.title === "string" ? o.title : "",
    state: typeof o.state === "string" ? o.state : "open",
    draft: o.draft === true,
    build: typeof o.build === "string" ? o.build : null,
    issues: o.issues.map((i: IssueLink) => ({ number: i.number, url: i.url })),
  };
}

// At most `MAX_TITLE` characters, ending in an ellipsis when cut; `bdt` already strips control characters
export function shortTitle(title: string): string {
  const chars = [...title.trim()];
  return chars.length > MAX_TITLE
    ? chars
        .slice(0, MAX_TITLE - 1)
        .join("")
        .trimEnd() + "…"
    : chars.join("");
}

// Single-width symbols, not emoji, so labels line up everywhere
const BUILD_SYMBOL: Record<string, string> = {
  passing: "✓",
  failing: "✗",
  pending: "…",
  waiting: "⏸",
};

// e.g. "PR #69 feat: mod · ✗ failing" or "PR #70 feat: x · draft"
export function prLabel(pr: PrInfo): string {
  const head = ["PR #" + pr.number, shortTitle(pr.title)]
    .filter(Boolean)
    .join(" ");
  const symbol = pr.build ? BUILD_SYMBOL[pr.build] : undefined;
  const state = pr.draft ? "draft" : pr.state === "open" ? "" : pr.state;
  const extras = [symbol ? symbol + " " + pr.build : "", state].filter(Boolean);
  return [head, ...extras].join(" · ");
}

export interface BdtAnswer {
  exitCode: number;
  stdout: string;
  stderr: string;
}

/** Runs `bdt pr info --json ...args` in the workspace; throws when bdt could not be run at all. */
export type RunInfo = (args: string[]) => Promise<BdtAnswer>;

/**
 * Asks `bdt` for the branch's PRs.
 *
 * `null`: couldn't ask (bdt missing or timed out, unusable output), so the caller keeps the last answer.
 * `[]`: bdt answered that the branch has no PR.
 * `state.hasAll` is cleared once bdt says it doesn't know `--all`, so an old bdt isn't asked twice per refresh.
 */
export async function readPrs(
  run: RunInfo,
  state: { hasAll: boolean },
): Promise<PrInfo[] | null> {
  try {
    if (state.hasAll) {
      const r = await run(["--all"]);
      if (r.exitCode === 0) {
        const list: unknown = JSON.parse(r.stdout);
        if (!Array.isArray(list)) return null;
        const valid = list.map(validated);
        return valid.every((v) => v !== undefined) ? (valid as PrInfo[]) : null;
      }
      // Unlike without `--all`, a failure is not "no PR": that is `[]` with exit 0
      if (!/no such option/i.test(`${r.stdout}\n${r.stderr}`)) return null;
      state.hasAll = false;
    }
    const r = await run([]);
    if (r.exitCode !== 0) return [];
    const one = validated(JSON.parse(r.stdout));
    return one ? [one] : null;
  } catch {
    return null;
  }
}
