import path from "node:path";
import type { RpcInput } from "@getpaseo/plugin";
import { execCommand } from "@getpaseo/plugin/server";
import { type BdtAnswer, readPrs } from "../shared/prs";
import type { prsRpc } from "../shared/rpc";

const TIMEOUT_MS = 30_000;

// One flag for the daemon: it is the same bdt for every workspace
const state = { hasAll: true };

async function runInfo(directory: string, args: string[]): Promise<BdtAnswer> {
  try {
    const { stdout, stderr } = await execCommand(
      "bdt",
      ["pr", "info", "--json", ...args],
      {
        cwd: directory,
        timeout: TIMEOUT_MS,
      },
    );
    return { exitCode: 0, stdout, stderr };
  } catch (error) {
    const e = error as { code?: unknown; stdout?: unknown; stderr?: unknown };
    // A string code (ENOENT) or none (killed on timeout) means bdt never answered
    if (typeof e.code !== "number") throw error;
    return {
      exitCode: e.code,
      stdout: String(e.stdout ?? ""),
      stderr: String(e.stderr ?? ""),
    };
  }
}

export async function prs({ directory }: RpcInput<typeof prsRpc>) {
  if (!path.isAbsolute(directory)) return { prs: null };
  return { prs: await readPrs((args) => runInfo(directory, args), state) };
}
