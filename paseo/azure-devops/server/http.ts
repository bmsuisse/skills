import { execCommand } from "@getpaseo/plugin/server";

const API_VERSION = "7.1";
/** Azure DevOps' application ID, the resource for an Entra token from the az CLI. */
const ADO_RESOURCE = "499b84ac-1321-427f-aa17-267ca6975798";

export interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  /** Work item writes take JSON Patch. */
  contentType?: string;
  apiVersion?: string;
}

/** Sends one Azure DevOps REST call relative to `https://dev.azure.com/{organization}/`. */
export type AdoRequest = <T>(path: string, options?: RequestOptions) => Promise<T>;

export class AdoError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

let azToken: { value: string; expires: number } | null = null;

async function readAzToken(): Promise<string> {
  if (azToken && azToken.expires > Date.now()) return azToken.value;
  const { stdout } = await execCommand("az", ["account", "get-access-token", "--resource", ADO_RESOURCE, "-o", "json"], {
    timeout: 30_000,
  });
  const parsed = JSON.parse(stdout) as { accessToken?: string; expires_on?: number; expiresOn?: string };
  if (!parsed.accessToken) throw new Error("az returned no token");
  // expires_on (epoch seconds) on current az, expiresOn (local time) on older ones
  const expiresAt = parsed.expires_on ? parsed.expires_on * 1000 : parsed.expiresOn ? new Date(parsed.expiresOn).getTime() : Date.now() + 10 * 60_000;
  // Ask az again 5 minutes early; it refreshes the token itself
  azToken = { value: parsed.accessToken, expires: (Number.isFinite(expiresAt) ? expiresAt : Date.now()) - 5 * 60_000 };
  return parsed.accessToken;
}

/**
 * A PAT from the usual variables (the az devops extension's, then a pipeline's), else an Entra
 * token from a logged-in az CLI.
 */
export async function authorization(env: NodeJS.ProcessEnv = process.env): Promise<string> {
  const pat = env.AZURE_DEVOPS_EXT_PAT || env.AZURE_DEVOPS_PAT || env.ADO_PAT;
  if (pat) return `Basic ${Buffer.from(`:${pat}`).toString("base64")}`;
  if (env.SYSTEM_ACCESSTOKEN) return `Bearer ${env.SYSTEM_ACCESSTOKEN}`;
  try {
    return `Bearer ${await readAzToken()}`;
  } catch (error) {
    throw new Error(
      "No Azure DevOps credentials: set AZURE_DEVOPS_EXT_PAT for the Paseo daemon or log in with `az login`. " +
        `(${error instanceof Error ? error.message : String(error)})`,
    );
  }
}

function errorMessage(status: number, body: string): string {
  try {
    const parsed = JSON.parse(body) as { message?: unknown };
    if (typeof parsed.message === "string") return parsed.message;
  } catch {
    // Not JSON: fall through to the raw text
  }
  return body.slice(0, 300) || `HTTP ${status}`;
}

export function createRequest(
  organization: string,
  deps: { fetch?: typeof fetch; authorization?: () => Promise<string> } = {},
): AdoRequest {
  const doFetch = deps.fetch ?? fetch;
  const auth = deps.authorization ?? (() => authorization());
  const base = `https://dev.azure.com/${encodeURIComponent(organization)}/`;

  return async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const url = new URL(path.replace(/^\//, ""), base);
    url.searchParams.set("api-version", options.apiVersion ?? API_VERSION);
    for (const [key, value] of Object.entries(options.query ?? {})) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    const headers: Record<string, string> = {
      Authorization: await auth(),
      Accept: "application/json",
    };
    if (options.body !== undefined) headers["Content-Type"] = options.contentType ?? "application/json";

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    const response = await doFetch(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    })
      .catch((error: unknown) => {
        if (controller.signal.aborted) throw new AdoError(`Azure DevOps did not answer within 30s (${url.pathname})`, 504);
        throw error;
      })
      .finally(() => clearTimeout(timer));
    const text = await response.text();
    if (!response.ok) {
      throw new AdoError(`Azure DevOps ${response.status}: ${errorMessage(response.status, text)}`, response.status);
    }
    // A sign-in page (203 + HTML) instead of JSON means the credentials were not accepted
    if (text && !(response.headers.get("content-type") ?? "").includes("json")) {
      throw new AdoError("Azure DevOps did not accept the credentials (got a sign-in page)", 401);
    }
    return (text ? JSON.parse(text) : undefined) as T;
  };
}
