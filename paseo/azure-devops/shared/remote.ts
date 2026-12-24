/** Where a Paseo project lives in Azure DevOps. */
export interface AdoTarget {
  organization: string;
  project: string;
  /** Repository name; work items need none, pull requests do. */
  repository?: string;
}

function decode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/**
 * Reads an Azure DevOps git remote (HTTPS, legacy visualstudio.com or SSH v3).
 * Returns null for any other host.
 */
export function parseAdoRemote(remote: string): AdoTarget | null {
  const url = remote.trim().replace(/\.git$/, "");

  const ssh = /^(?:[^@]+@)?(?:ssh\.dev\.azure\.com|vs-ssh\.visualstudio\.com):v3\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(url);
  if (ssh) return { organization: decode(ssh[1]), project: decode(ssh[2]), repository: decode(ssh[3]) };

  const https = /^https?:\/\/(?:[^@/]+@)?dev\.azure\.com\/([^/]+)\/([^/]+)\/_git\/([^/?#]+)/.exec(url);
  if (https) return { organization: decode(https[1]), project: decode(https[2]), repository: decode(https[3]) };

  const legacy =
    /^https?:\/\/(?:[^@/]+@)?([^./]+)\.visualstudio\.com\/(?:DefaultCollection\/)?([^/]+)\/_git\/([^/?#]+)/.exec(url);
  if (legacy) return { organization: decode(legacy[1]), project: decode(legacy[2]), repository: decode(legacy[3]) };

  return null;
}

function projectBase({ organization, project }: { organization: string; project: string }): string {
  return `https://dev.azure.com/${encodeURIComponent(organization)}/${encodeURIComponent(project)}`;
}

/** The repo's pull request list, or the project's home without a repo. */
export function homeUrl(target: { organization: string; project: string; repository?: string | null }): string {
  const base = projectBase(target);
  return target.repository ? `${base}/_git/${encodeURIComponent(target.repository)}/pullrequests` : base;
}

export function workItemUrl(target: AdoTarget, id: number): string {
  return `${projectBase(target)}/_workitems/edit/${id}`;
}

export function pullRequestUrl(target: AdoTarget, repository: string, id: number): string {
  return `${projectBase(target)}/_git/${encodeURIComponent(repository)}/pullrequest/${id}`;
}

export function buildUrl(target: AdoTarget, id: number): string {
  return `${projectBase(target)}/_build/results?buildId=${id}`;
}

/** `wi/1234-fix-login-timeout`: a branch name for an agent working on a work item. */
export function workItemBranch(id: number, title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return slug ? `wi/${id}-${slug}` : `wi/${id}`;
}

/** Fills `{url}`, `{id}` and `{title}` in the kick-off prompt template. */
export function renderPrompt(template: string, values: { url: string; id: number; title: string }): string {
  const text = template.trim() || "do {url}";
  return text
    .replaceAll("{url}", values.url)
    .replaceAll("{id}", String(values.id))
    .replaceAll("{title}", values.title);
}

export function shortRef(ref: string): string {
  return ref.replace(/^refs\/heads\//, "");
}
