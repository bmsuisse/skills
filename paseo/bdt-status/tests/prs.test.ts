import { expect, test } from "bun:test";
import {
  type BdtAnswer,
  prLabel,
  readPrs,
  shortTitle,
  validated,
} from "../shared/prs";

const INFO = {
  number: 69,
  title: "feat: mod",
  url: "https://github.com/bmsuisse/devtools/pull/69",
  state: "open",
  draft: false,
  build: "failing",
  repo: "bmsuisse/devtools",
  issues: [
    { number: 68, url: "https://github.com/bmsuisse/devtools/issues/68" },
  ],
};

const SECOND = {
  number: 70,
  title: "feat: the same mod, into main",
  url: "https://github.com/bmsuisse/devtools/pull/70",
  state: "open",
  draft: true,
  build: "passing",
  issues: [],
};

// What a bdt without `--all` prints for it
const NO_ALL: BdtAnswer = {
  exitCode: 2,
  stdout: "",
  stderr: "│ No such option: --all (Possible options: --pat) │",
};

const all = (...infos: object[]): BdtAnswer => ({
  exitCode: 0,
  stdout: JSON.stringify(infos),
  stderr: "",
});

function bdt(answer: (args: string[]) => BdtAnswer | "missing") {
  const calls: string[][] = [];
  const run = async (args: string[]) => {
    calls.push(args);
    const a = answer(args);
    if (a === "missing")
      throw Object.assign(new Error("spawn bdt ENOENT"), { code: "ENOENT" });
    return a;
  };
  return { run, calls };
}

test("reads every PR of the branch with --all", async () => {
  const { run, calls } = bdt(() => all(INFO, SECOND));
  const prs = await readPrs(run, { hasAll: true });
  expect(calls).toEqual([["--all"]]);
  expect(prs?.map((p) => p.number)).toEqual([69, 70]);
  expect(prs?.[0].issues).toEqual(INFO.issues);
});

test("labels a PR with title, build state and draft", () => {
  expect(prLabel(validated(INFO)!)).toBe("PR #69 feat: mod · ✗ failing");
  expect(prLabel(validated(SECOND)!)).toBe(
    "PR #70 feat: the same mod, into main · ✓ passing · draft",
  );
  expect(prLabel(validated({ ...INFO, title: "", build: null })!)).toBe(
    "PR #69",
  );
});

test("cuts a long title to 50 characters, keeps one of exactly 50", () => {
  expect(shortTitle("x".repeat(49) + "yz")).toBe("x".repeat(49) + "…");
  expect(shortTitle("y".repeat(50))).toBe("y".repeat(50));
});

test("falls back to the single PR when bdt does not know --all, and stops asking for it", async () => {
  const { run, calls } = bdt((args) =>
    args.includes("--all")
      ? NO_ALL
      : { exitCode: 0, stdout: JSON.stringify(INFO), stderr: "" },
  );
  const state = { hasAll: true };
  expect((await readPrs(run, state))?.[0].number).toBe(69);
  expect((await readPrs(run, state))?.[0].number).toBe(69);
  expect(calls.filter((c) => c.includes("--all"))).toHaveLength(1);
});

test("answers no PR when the branch has none", async () => {
  expect(await readPrs(bdt(() => all()).run, { hasAll: true })).toEqual([]);
  // an old bdt says so with a failing exit code
  const old = bdt((args) =>
    args.includes("--all") ? NO_ALL : { exitCode: 1, stdout: "", stderr: "" },
  );
  expect(await readPrs(old.run, { hasAll: true })).toEqual([]);
});

test("gives no answer when bdt is missing or fails with --all", async () => {
  expect(await readPrs(bdt(() => "missing").run, { hasAll: true })).toBeNull();
  // a failure of a bdt that knows --all is not "no PR"
  expect(
    await readPrs(
      bdt(() => ({ exitCode: 1, stdout: "", stderr: "boom" })).run,
      { hasAll: true },
    ),
  ).toBeNull();
});

test("gives no answer for a single object where a list is expected, as from a shadowing bdt", async () => {
  const { run } = bdt(() => ({
    exitCode: 0,
    stdout: JSON.stringify(INFO),
    stderr: "",
  }));
  expect(await readPrs(run, { hasAll: true })).toBeNull();
});

test("gives no answer when one entry has a foreign link", async () => {
  const evil = { ...SECOND, url: "https://evil.example/pull/1" };
  expect(
    await readPrs(bdt(() => all(INFO, evil)).run, { hasAll: true }),
  ).toBeNull();
  const evilIssue = {
    ...INFO,
    issues: [{ number: 1, url: "javascript:alert(1)" }],
  };
  expect(
    await readPrs(bdt(() => all(evilIssue)).run, { hasAll: true }),
  ).toBeNull();
});
