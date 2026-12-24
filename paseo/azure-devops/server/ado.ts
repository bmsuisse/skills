import { htmlToText, textToHtml } from "../shared/html";
import { type AdoTarget, buildUrl, pullRequestUrl, workItemUrl } from "../shared/remote";
import type {
  Build,
  BuildState,
  PrAction,
  PrFilter,
  PullRequest,
  WiFilter,
  WorkItem,
  WorkItemDetail,
  WorkItemType,
} from "../shared/rpc";
import type { AdoRequest } from "./http";

/** Removed/finished states across the Agile, Scrum, Basic and CMMI processes. */
const DONE_STATES = ["Closed", "Done", "Removed", "Resolved", "Completed", "Cut", "Inactive"];
const NO_ONE = "00000000-0000-0000-0000-000000000000";
const LIST_LIMIT = 200;

const WI_FIELDS = [
  "System.Id",
  "System.WorkItemType",
  "System.Title",
  "System.State",
  "System.AssignedTo",
  "System.ChangedDate",
  "System.Tags",
  "System.AreaPath",
  "System.IterationPath",
  "Microsoft.VSTS.Common.Priority",
];

// ---------- raw shapes (only what we read) ----------

interface RawIdentity {
  id: string;
  displayName: string;
  uniqueName?: string;
  isContainer?: boolean;
}

interface RawReviewer extends RawIdentity {
  vote: number;
  isRequired?: boolean;
}

interface RawPullRequest {
  pullRequestId: number;
  title: string;
  description?: string;
  status: string;
  isDraft?: boolean;
  sourceRefName: string;
  targetRefName: string;
  repository: { id: string; name: string };
  createdBy: RawIdentity;
  creationDate: string;
  mergeStatus?: string;
  autoCompleteSetBy?: RawIdentity;
  reviewers?: RawReviewer[];
  labels?: { name: string; active?: boolean }[];
  lastMergeSourceCommit?: { commitId: string };
  completionOptions?: Record<string, unknown>;
}

interface RawBuild {
  id: number;
  buildNumber: string;
  status: string;
  result?: string;
  sourceBranch: string;
  definition: { id: number; name: string };
  queueTime?: string;
  finishTime?: string;
  sourceVersion?: string;
  parameters?: string;
  repository?: { id: string; type: string };
}

interface RawWorkItem {
  id: number;
  fields: Record<string, unknown>;
  relations?: { rel: string; url: string }[];
}

interface List<T> {
  value: T[];
  count?: number;
}

// ---------- identity ----------

export interface Me {
  id: string;
  name: string;
  unique: string;
}

export async function getMe(request: AdoRequest): Promise<Me> {
  const data = await request<{
    authenticatedUser: { id: string; providerDisplayName?: string; customDisplayName?: string; properties?: Record<string, { $value?: string }> };
  }>("_apis/connectionData", { apiVersion: "7.1-preview" });
  const user = data.authenticatedUser;
  return {
    id: user.id,
    name: user.providerDisplayName ?? user.customDisplayName ?? "me",
    unique: user.properties?.Account?.$value ?? "",
  };
}

// ---------- builds ----------

function toBuild(target: AdoTarget, raw: RawBuild): Build {
  return {
    id: raw.id,
    number: raw.buildNumber,
    definitionId: raw.definition.id,
    definitionName: raw.definition.name,
    status: raw.status,
    result: raw.result ?? null,
    url: buildUrl(target, raw.id),
    queueTime: raw.queueTime ?? null,
    finishTime: raw.finishTime ?? null,
  };
}

/** Builds arrive newest first; keeps the newest per pipeline. */
export function latestPerDefinition(builds: Build[]): Build[] {
  const seen = new Set<number>();
  return builds.filter((build) => {
    if (seen.has(build.definitionId)) return false;
    seen.add(build.definitionId);
    return true;
  });
}

export function rollUpBuilds(builds: Build[]): BuildState {
  if (builds.length === 0) return "none";
  if (builds.some((b) => b.status !== "completed")) return "running";
  if (builds.some((b) => b.result === "failed")) return "failed";
  if (builds.some((b) => b.result === "canceled")) return "canceled";
  if (builds.some((b) => b.result === "partiallySucceeded")) return "partial";
  return "succeeded";
}

const prNumberOf = (branch: string) => /^refs\/pull\/(\d+)\/merge$/.exec(branch)?.[1];

async function recentPrBuilds(request: AdoRequest, target: AdoTarget): Promise<Map<number, Build[]>> {
  const data = await request<List<RawBuild>>(`${encodeURIComponent(target.project)}/_apis/build/builds`, {
    query: { reasonFilter: "pullRequest", queryOrder: "queueTimeDescending", $top: 300 },
  });
  const byPr = new Map<number, Build[]>();
  for (const raw of data.value) {
    const number = prNumberOf(raw.sourceBranch);
    if (!number) continue;
    const list = byPr.get(Number(number)) ?? [];
    list.push(toBuild(target, raw));
    byPr.set(Number(number), list);
  }
  return byPr;
}

async function prBuilds(request: AdoRequest, target: AdoTarget, id: number): Promise<Build[]> {
  const data = await request<List<RawBuild>>(`${encodeURIComponent(target.project)}/_apis/build/builds`, {
    query: { branchName: `refs/pull/${id}/merge`, queryOrder: "queueTimeDescending", $top: 50 },
  });
  return latestPerDefinition(data.value.map((raw) => toBuild(target, raw)));
}

export async function buildAction(
  request: AdoRequest,
  target: AdoTarget,
  buildId: number,
  action: "retry" | "cancel" | "requeue",
): Promise<{ message: string; buildId: number }> {
  const path = `${encodeURIComponent(target.project)}/_apis/build/builds/${buildId}`;
  if (action === "retry") {
    await request(path, { method: "PATCH", query: { retry: true }, body: {} });
    return { message: `Retrying the failed jobs of build ${buildId}`, buildId };
  }
  if (action === "cancel") {
    await request(path, { method: "PATCH", body: { status: "cancelling" } });
    return { message: `Cancelling build ${buildId}`, buildId };
  }
  const build = await request<RawBuild>(path);
  const queued = await request<RawBuild>(`${encodeURIComponent(target.project)}/_apis/build/builds`, {
    method: "POST",
    body: {
      definition: { id: build.definition.id },
      sourceBranch: build.sourceBranch,
      parameters: build.parameters,
    },
  });
  return { message: `Queued build ${queued.buildNumber}`, buildId: queued.id };
}

// ---------- pull requests ----------

function toPullRequest(target: AdoTarget, raw: RawPullRequest, meId: string, builds: Build[]): PullRequest {
  const reviewers = (raw.reviewers ?? []).map((r) => ({
    id: r.id,
    name: r.displayName,
    vote: r.vote,
    isRequired: r.isRequired ?? false,
    isContainer: r.isContainer ?? false,
  }));
  const latest = latestPerDefinition(builds);
  return {
    id: raw.pullRequestId,
    title: raw.title,
    description: raw.description ?? "",
    status: raw.status,
    isDraft: raw.isDraft ?? false,
    sourceBranch: raw.sourceRefName,
    targetBranch: raw.targetRefName,
    repository: raw.repository.name,
    createdBy: { id: raw.createdBy.id, name: raw.createdBy.displayName },
    creationDate: raw.creationDate,
    url: pullRequestUrl(target, raw.repository.name, raw.pullRequestId),
    mergeStatus: raw.mergeStatus ?? null,
    autoComplete: Boolean(raw.autoCompleteSetBy && raw.autoCompleteSetBy.id !== NO_ONE),
    reviewers,
    myVote: reviewers.find((r) => r.id === meId)?.vote ?? null,
    buildState: rollUpBuilds(latest),
    builds: latest,
    labels: (raw.labels ?? []).filter((l) => l.active !== false).map((l) => l.name),
  };
}

function prCollection(target: AdoTarget): string {
  const project = encodeURIComponent(target.project);
  return target.repository
    ? `${project}/_apis/git/repositories/${encodeURIComponent(target.repository)}/pullrequests`
    : `${project}/_apis/git/pullrequests`;
}

export async function listPullRequests(request: AdoRequest, target: AdoTarget, filter: PrFilter, me: Me) {
  const status = filter === "completed" || filter === "abandoned" ? filter : "active";
  const [data, builds] = await Promise.all([
    request<List<RawPullRequest>>(prCollection(target), {
      query: {
        "searchCriteria.status": status,
        "searchCriteria.creatorId": filter === "mine" ? me.id : undefined,
        "searchCriteria.reviewerId": filter === "review" ? me.id : undefined,
        $top: filter === "completed" || filter === "abandoned" ? 50 : 100,
      },
    }),
    // Old builds don't matter for closed PRs, and the call is the slow one
    status === "active" ? recentPrBuilds(request, target) : Promise.resolve(new Map<number, Build[]>()),
  ]);
  return data.value.map((raw) => toPullRequest(target, raw, me.id, builds.get(raw.pullRequestId) ?? []));
}

async function getRawPullRequest(request: AdoRequest, target: AdoTarget, id: number): Promise<RawPullRequest> {
  return request<RawPullRequest>(`${encodeURIComponent(target.project)}/_apis/git/pullrequests/${id}`);
}

export async function pullRequestDetail(request: AdoRequest, target: AdoTarget, id: number, me: Me) {
  const raw = await getRawPullRequest(request, target, id);
  const repoPath = `${encodeURIComponent(target.project)}/_apis/git/repositories/${raw.repository.id}/pullRequests/${id}`;
  const [builds, refs, threads] = await Promise.all([
    prBuilds(request, target, id),
    request<List<{ id: string }>>(`${repoPath}/workitems`),
    request<List<{ status?: string; isDeleted?: boolean; comments?: { commentType?: string }[] }>>(`${repoPath}/threads`),
  ]);
  const workItems = await getWorkItems(request, target, refs.value.map((ref) => Number(ref.id)));
  const human = threads.value.filter((t) => !t.isDeleted && t.status && t.comments?.[0]?.commentType !== "system");
  return {
    pr: toPullRequest(target, raw, me.id, builds),
    workItems: workItems.map(({ id: wiId, title, type, state, url }) => ({ id: wiId, title, type, state, url })),
    threads: {
      active: human.filter((t) => t.status === "active" || t.status === "pending").length,
      resolved: human.filter((t) => t.status !== "active" && t.status !== "pending").length,
    },
  };
}

const VOTES: Partial<Record<PrAction, number>> = {
  approve: 10,
  "approve-with-suggestions": 5,
  "reset-vote": 0,
  wait: -5,
  reject: -10,
};

export async function pullRequestAction(
  request: AdoRequest,
  target: AdoTarget,
  input: { id: number; action: PrAction; mergeStrategy?: string; deleteSourceBranch?: boolean },
  me: Me,
): Promise<{ message: string }> {
  const raw = await getRawPullRequest(request, target, input.id);
  const prPath = `${encodeURIComponent(target.project)}/_apis/git/repositories/${raw.repository.id}/pullrequests/${input.id}`;
  const vote = VOTES[input.action];
  if (vote !== undefined) {
    await request(`${prPath}/reviewers/${me.id}`, { method: "PUT", body: { vote } });
    return { message: vote === 0 ? "Vote reset" : `Voted ${input.action.replaceAll("-", " ")}` };
  }
  const completionOptions = {
    ...(raw.completionOptions ?? {}),
    mergeStrategy: input.mergeStrategy ?? (raw.completionOptions?.mergeStrategy as string | undefined) ?? "squash",
    deleteSourceBranch: input.deleteSourceBranch ?? (raw.completionOptions?.deleteSourceBranch as boolean | undefined) ?? true,
    transitionWorkItems: true,
  };
  const patch = (body: unknown) => request(prPath, { method: "PATCH", body });
  switch (input.action) {
    case "publish":
      await patch({ isDraft: false });
      return { message: "Published" };
    case "draft":
      await patch({ isDraft: true });
      return { message: "Marked as draft" };
    case "complete":
      await patch({ status: "completed", lastMergeSourceCommit: raw.lastMergeSourceCommit, completionOptions });
      return { message: `Completing PR ${input.id}` };
    case "auto-complete-on":
      await patch({ autoCompleteSetBy: { id: me.id }, completionOptions });
      return { message: "Auto-complete set" };
    case "auto-complete-off":
      await patch({ autoCompleteSetBy: { id: NO_ONE } });
      return { message: "Auto-complete cancelled" };
    case "abandon":
      await patch({ status: "abandoned" });
      return { message: `Abandoned PR ${input.id}` };
    case "reactivate":
      await patch({ status: "active" });
      return { message: `Reactivated PR ${input.id}` };
    default:
      throw new Error(`Unknown action ${input.action}`);
  }
}

// ---------- work items ----------

function identityName(value: unknown): { name: string | null; unique: string | null } {
  if (value && typeof value === "object") {
    const v = value as { displayName?: string; uniqueName?: string };
    return { name: v.displayName ?? null, unique: v.uniqueName ?? null };
  }
  return typeof value === "string" && value ? { name: value, unique: null } : { name: null, unique: null };
}

const str = (value: unknown) => (typeof value === "string" ? value : "");

function toWorkItem(target: AdoTarget, raw: RawWorkItem): WorkItem {
  const f = raw.fields;
  const assignee = identityName(f["System.AssignedTo"]);
  const priority = f["Microsoft.VSTS.Common.Priority"];
  return {
    id: raw.id,
    type: str(f["System.WorkItemType"]),
    title: str(f["System.Title"]),
    state: str(f["System.State"]),
    assignedTo: assignee.name,
    assignedToUnique: assignee.unique,
    changedDate: str(f["System.ChangedDate"]),
    tags: str(f["System.Tags"])
      .split(";")
      .map((t) => t.trim())
      .filter(Boolean),
    priority: typeof priority === "number" ? priority : null,
    areaPath: str(f["System.AreaPath"]),
    iterationPath: str(f["System.IterationPath"]),
    url: workItemUrl(target, raw.id),
  };
}

async function getWorkItems(request: AdoRequest, target: AdoTarget, ids: number[]): Promise<WorkItem[]> {
  if (ids.length === 0) return [];
  const data = await request<List<RawWorkItem>>("_apis/wit/workitemsbatch", {
    method: "POST",
    body: { ids: ids.slice(0, LIST_LIMIT), fields: WI_FIELDS, errorPolicy: "omit" },
  });
  // errorPolicy omit returns null for deleted/inaccessible ids; keep the WIQL order
  const byId = new Map(data.value.filter(Boolean).map((raw) => [raw.id, toWorkItem(target, raw)]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

const wiqlString = (value: string) => `'${value.replaceAll("'", "''")}'`;

export function buildWiql(filter: WiFilter, text?: string, type?: string): string {
  const clauses = ["[System.TeamProject] = @project"];
  if (filter === "mine") clauses.push("[System.AssignedTo] = @me");
  if (filter === "mine" || filter === "open") {
    clauses.push(`[System.State] NOT IN (${DONE_STATES.map(wiqlString).join(", ")})`);
  }
  if (filter === "recent") clauses.push("[System.ChangedDate] >= @today - 30");
  if (type) clauses.push(`[System.WorkItemType] = ${wiqlString(type)}`);
  const search = text?.trim();
  if (search) {
    const id = /^#?(\d+)$/.exec(search)?.[1];
    clauses.push(id ? `[System.Id] = ${id}` : `[System.Title] CONTAINS ${wiqlString(search)}`);
  }
  return `SELECT [System.Id] FROM WorkItems WHERE ${clauses.join(" AND ")} ORDER BY [System.ChangedDate] DESC`;
}

export async function listWorkItems(
  request: AdoRequest,
  target: AdoTarget,
  input: { filter: WiFilter; text?: string; type?: string },
) {
  const result = await request<{ workItems: { id: number }[] }>(`${encodeURIComponent(target.project)}/_apis/wit/wiql`, {
    method: "POST",
    query: { $top: LIST_LIMIT + 1 },
    body: { query: buildWiql(input.filter, input.text, input.type) },
  });
  const ids = result.workItems.map((w) => w.id);
  return { items: await getWorkItems(request, target, ids.slice(0, LIST_LIMIT)), truncated: ids.length > LIST_LIMIT };
}

const PARENT = "System.LinkTypes.Hierarchy-Reverse";

/** Bugs keep their main text in Repro Steps in the Agile and CMMI processes. */
const descriptionField = (type: string) => (type === "Bug" ? "Microsoft.VSTS.TCM.ReproSteps" : "System.Description");


export async function workItemDetail(request: AdoRequest, target: AdoTarget, id: number): Promise<WorkItemDetail> {
  const [raw, comments] = await Promise.all([
    request<RawWorkItem>(`${encodeURIComponent(target.project)}/_apis/wit/workitems/${id}`, { query: { $expand: "relations" } }),
    request<{ comments: { id: number; text: string; createdDate: string; createdBy: RawIdentity }[] }>(
      `${encodeURIComponent(target.project)}/_apis/wit/workItems/${id}/comments`,
      { apiVersion: "7.1-preview.4", query: { $top: 50, order: "desc" } },
    ),
  ]);
  const parent = raw.relations?.find((r) => r.rel === PARENT)?.url.match(/\/(\d+)$/)?.[1];
  const f = raw.fields;
  return {
    ...toWorkItem(target, raw),
    description: htmlToText(str(f[descriptionField(str(f["System.WorkItemType"]))])),
    acceptanceCriteria: htmlToText(str(f["Microsoft.VSTS.Common.AcceptanceCriteria"])),
    parentId: parent ? Number(parent) : null,
    comments: comments.comments.map((c) => ({
      id: c.id,
      author: c.createdBy.displayName,
      date: c.createdDate,
      text: htmlToText(c.text),
    })),
  };
}

export async function workItemMeta(request: AdoRequest, target: AdoTarget): Promise<WorkItemType[]> {
  const project = encodeURIComponent(target.project);
  const [types, categories] = await Promise.all([
    request<List<{ name: string; color?: string; isDisabled?: boolean; states?: { name: string; category: string }[] }>>(
      `${project}/_apis/wit/workitemtypes`,
    ),
    request<List<{ referenceName: string; workItemTypes: { name: string }[] }>>(`${project}/_apis/wit/workitemtypecategories`),
  ]);
  const hidden = new Set(
    categories.value.find((c) => c.referenceName === "Microsoft.HiddenCategory")?.workItemTypes.map((t) => t.name) ?? [],
  );
  return types.value
    .filter((t) => !t.isDisabled && !hidden.has(t.name))
    .map((t) => ({
      name: t.name,
      color: t.color ? `#${t.color.slice(-6)}` : null,
      states: (t.states ?? []).map((s) => ({ name: s.name, category: s.category })),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

interface EditableFields {
  title?: string;
  description?: string;
  state?: string;
  assignedTo?: string;
  tags?: string[];
  priority?: number | null;
}


export function patchOperations(fields: EditableFields, type: string) {
  const ops: { op: "add" | "remove"; path: string; value?: unknown }[] = [];
  const set = (field: string, value: unknown) => ops.push({ op: "add", path: `/fields/${field}`, value });
  if (fields.title !== undefined) set("System.Title", fields.title);
  if (fields.description !== undefined) set(descriptionField(type), textToHtml(fields.description));
  if (fields.state !== undefined) set("System.State", fields.state);
  if (fields.assignedTo !== undefined) set("System.AssignedTo", fields.assignedTo);
  if (fields.tags !== undefined) set("System.Tags", fields.tags.join("; "));
  if (fields.priority === null) ops.push({ op: "remove", path: "/fields/Microsoft.VSTS.Common.Priority" });
  else if (fields.priority !== undefined) set("Microsoft.VSTS.Common.Priority", fields.priority);
  return ops;
}

export async function createWorkItem(
  request: AdoRequest,
  target: AdoTarget,
  input: EditableFields & { type: string; title: string; parentId?: number },
): Promise<WorkItem> {
  const ops: { op: string; path: string; value?: unknown }[] = patchOperations(input, input.type);
  if (input.parentId) {
    ops.push({
      op: "add",
      path: "/relations/-",
      value: {
        rel: PARENT,
        url: `https://dev.azure.com/${encodeURIComponent(target.organization)}/_apis/wit/workItems/${input.parentId}`,
      },
    });
  }
  const raw = await request<RawWorkItem>(
    `${encodeURIComponent(target.project)}/_apis/wit/workitems/$${encodeURIComponent(input.type)}`,
    { method: "POST", body: ops, contentType: "application/json-patch+json" },
  );
  return toWorkItem(target, raw);
}

export async function updateWorkItem(
  request: AdoRequest,
  target: AdoTarget,
  id: number,
  fields: EditableFields,
): Promise<WorkItem> {
  const path = `${encodeURIComponent(target.project)}/_apis/wit/workitems/${id}`;
  let type = "";
  if (fields.description !== undefined) {
    const current = await request<RawWorkItem>(path, { query: { fields: "System.WorkItemType" } });
    type = str(current.fields["System.WorkItemType"]);
  }
  const ops = patchOperations(fields, type);
  if (ops.length === 0) return toWorkItem(target, await request<RawWorkItem>(path));
  const raw = await request<RawWorkItem>(path, { method: "PATCH", body: ops, contentType: "application/json-patch+json" });
  return toWorkItem(target, raw);
}

export async function deleteWorkItem(request: AdoRequest, target: AdoTarget, id: number) {
  await request(`${encodeURIComponent(target.project)}/_apis/wit/workitems/${id}`, { method: "DELETE" });
  return { message: `Moved work item ${id} to the recycle bin` };
}

export async function commentWorkItem(request: AdoRequest, target: AdoTarget, id: number, text: string) {
  await request(`${encodeURIComponent(target.project)}/_apis/wit/workItems/${id}/comments`, {
    method: "POST",
    apiVersion: "7.1-preview.4",
    body: { text: textToHtml(text) },
  });
  return { message: "Comment added" };
}
