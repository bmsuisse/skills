import path from "node:path";
import type { PluginSettings } from "@getpaseo/plugin/server";
import { execCommand } from "@getpaseo/plugin/server";
import { type AdoTarget, parseAdoRemote } from "../shared/remote";
import type { ResolvedTarget } from "../shared/rpc";
import type { adoSettings } from "../shared/settings";

type Settings = PluginSettings<typeof adoSettings.schema>;

export interface Resolution {
  target: ResolvedTarget | null;
  detected: { organization: string; project: string; repository: string | null } | null;
  reason: string | null;
}

const DETECT_TTL_MS = 5 * 60_000;
const detectCache = new Map<string, { at: number; value: AdoTarget | null; reason: string | null }>();

async function detect(rootPath: string): Promise<{ value: AdoTarget | null; reason: string | null }> {
  const cached = detectCache.get(rootPath);
  if (cached && Date.now() - cached.at < DETECT_TTL_MS) return cached;
  let result: { value: AdoTarget | null; reason: string | null };
  try {
    const { stdout } = await execCommand("git", ["remote", "get-url", "origin"], { cwd: rootPath, timeout: 10_000 });
    const value = parseAdoRemote(stdout);
    // Never echo the URL: it can carry credentials
    result = { value, reason: value ? null : "origin is not an Azure DevOps repo." };
  } catch (error) {
    result = { value: null, reason: `No git origin: ${error instanceof Error ? error.message : String(error)}` };
  }
  detectCache.set(rootPath, { at: Date.now(), ...result });
  return result;
}

export async function resolveTarget(settings: Settings, rootPath: string): Promise<Resolution> {
  if (!path.isAbsolute(rootPath)) return { target: null, detected: null, reason: "Not a local project" };
  const [state, detected] = await Promise.all([settings.read(), detect(rootPath)]);
  const detectedOut = detected.value
    ? { organization: detected.value.organization, project: detected.value.project, repository: detected.value.repository ?? null }
    : null;
  const mapped = state.status === "ready" ? state.values.projects[rootPath] : undefined;
  if (mapped) {
    return {
      target: {
        organization: mapped.organization,
        project: mapped.project,
        // An override without a repo still inherits the remote's when it is the same project
        repository:
          mapped.repository ||
          (detectedOut && detectedOut.organization === mapped.organization && detectedOut.project === mapped.project
            ? detectedOut.repository
            : null),
        source: "settings",
      },
      detected: detectedOut,
      reason: null,
    };
  }
  if (detectedOut) return { target: { ...detectedOut, source: "remote" }, detected: detectedOut, reason: null };
  return { target: null, detected: null, reason: detected.reason };
}

/** Same as `resolveTarget`, but a missing mapping is an error for handlers that need one. */
export async function requireTarget(settings: Settings, rootPath: string): Promise<AdoTarget> {
  const { target, reason } = await resolveTarget(settings, rootPath);
  if (!target) throw new Error(`No Azure DevOps project for this project. ${reason ?? ""} Set one in the plugin settings.`);
  return { organization: target.organization, project: target.project, repository: target.repository ?? undefined };
}
