import { describe, expect, test } from "bun:test";
import type { Build } from "../shared/rpc";
import * as ado from "../server/ado";
import { type AdoRequest, AdoError, authorization, createRequest, type RequestOptions } from "../server/http";

const target = { organization: "org", project: "Proj", repository: "Repo" };
const me = { id: "me-id", name: "Me", unique: "me@x.ch" };

/** A request double that records calls and answers from a route table. */
function fakeRequest(routes: Record<string, unknown>) {
  const calls: { path: string; options: RequestOptions }[] = [];
  const request = (async (path: string, options: RequestOptions = {}) => {
    calls.push({ path, options });
    const key = Object.keys(routes).find((k) => path.endsWith(k));
    if (!key) throw new Error(`unexpected ${path}`);
    return routes[key];
  }) as AdoRequest;
  return { request, calls };
}

const build = (over: Partial<Build>): Build => ({
  id: 1,
  number: "1",
  definitionId: 1,
  definitionName: "ci",
  status: "completed",
  result: "succeeded",
  url: "",
  queueTime: null,
  finishTime: null,
  ...over,
});

test("rollUpBuilds", () => {
  expect(ado.rollUpBuilds([])).toBe("none");
  expect(ado.rollUpBuilds([build({}), build({ status: "inProgress", result: null })])).toBe("running");
  expect(ado.rollUpBuilds([build({}), build({ result: "failed" })])).toBe("failed");
  expect(ado.rollUpBuilds([build({ result: "partiallySucceeded" })])).toBe("partial");
  expect(ado.rollUpBuilds([build({})])).toBe("succeeded");
});

test("latestPerDefinition keeps the first (newest) per pipeline", () => {
  const out = ado.latestPerDefinition([build({ id: 3 }), build({ id: 2 }), build({ id: 1, definitionId: 2 })]);
  expect(out.map((b) => b.id)).toEqual([3, 1]);
});

describe("buildWiql", () => {
  test("mine excludes finished states", () => {
    const q = ado.buildWiql("mine");
    expect(q).toContain("[System.AssignedTo] = @me");
    expect(q).toContain("NOT IN ('Closed'");
  });
  test("search by id or quoted title", () => {
    expect(ado.buildWiql("all", "#123")).toContain("[System.Id] = 123");
    expect(ado.buildWiql("all", "it's")).toContain("[System.Title] CONTAINS 'it''s'");
    expect(ado.buildWiql("recent", undefined, "Bug")).toContain("[System.WorkItemType] = 'Bug'");
  });
});

test("patchOperations writes repro steps for bugs and only given fields", () => {
  expect(ado.patchOperations({ title: "T", description: "x" }, "Bug")).toEqual([
    { op: "add", path: "/fields/System.Title", value: "T" },
    { op: "add", path: "/fields/Microsoft.VSTS.TCM.ReproSteps", value: "<div>x</div>" },
  ]);
  expect(ado.patchOperations({ tags: ["a", "b"], assignedTo: "" }, "Task")).toEqual([
    { op: "add", path: "/fields/System.AssignedTo", value: "" },
    { op: "add", path: "/fields/System.Tags", value: "a; b" },
  ]);
  expect(ado.patchOperations({ priority: null }, "Task")).toEqual([{ op: "remove", path: "/fields/Microsoft.VSTS.Common.Priority" }]);
});

test("listPullRequests maps PRs and attaches their builds", async () => {
  const { request, calls } = fakeRequest({
    "/pullrequests": {
      value: [
        {
          pullRequestId: 5,
          title: "feat",
          status: "active",
          isDraft: false,
          sourceRefName: "refs/heads/feat/x",
          targetRefName: "refs/heads/dev",
          repository: { id: "r", name: "Repo" },
          createdBy: { id: "u", displayName: "U" },
          creationDate: "2026-01-01T00:00:00Z",
          autoCompleteSetBy: { id: "u", displayName: "U" },
          reviewers: [
            { id: "me-id", displayName: "Me", vote: 10 },
            { id: "team", displayName: "Team", vote: 0, isContainer: true },
          ],
        },
      ],
    },
    "/build/builds": {
      value: [
        { id: 9, buildNumber: "9", status: "completed", result: "failed", sourceBranch: "refs/pull/5/merge", definition: { id: 1, name: "ci" } },
        { id: 8, buildNumber: "8", status: "completed", result: "succeeded", sourceBranch: "refs/pull/5/merge", definition: { id: 1, name: "ci" } },
        { id: 7, buildNumber: "7", status: "completed", result: "failed", sourceBranch: "refs/pull/6/merge", definition: { id: 1, name: "ci" } },
      ],
    },
  });
  const [pr] = await ado.listPullRequests(request, target, "mine", me);
  expect(pr).toMatchObject({ id: 5, myVote: 10, autoComplete: true, buildState: "failed", repository: "Repo" });
  expect(pr.builds.map((b) => b.id)).toEqual([9]);
  expect(pr.url).toBe("https://dev.azure.com/org/Proj/_git/Repo/pullrequest/5");
  expect(calls[0].path).toBe("Proj/_apis/git/repositories/Repo/pullrequests");
  expect(calls[0].options.query?.["searchCriteria.creatorId"]).toBe("me-id");
});

test("a vote goes to the reviewer endpoint of the current user", async () => {
  const { request, calls } = fakeRequest({
    "/pullrequests/5": { pullRequestId: 5, repository: { id: "rid", name: "Repo" } },
    "/reviewers/me-id": {},
  });
  await ado.pullRequestAction(request, target, { id: 5, action: "approve" }, me);
  expect(calls[1]).toEqual({
    path: "Proj/_apis/git/repositories/rid/pullrequests/5/reviewers/me-id",
    options: { method: "PUT", body: { vote: 10 } },
  });
});

test("complete sends the last merge commit and completion options", async () => {
  const { request, calls } = fakeRequest({
    "/pullrequests/5": { pullRequestId: 5, repository: { id: "rid", name: "Repo" }, lastMergeSourceCommit: { commitId: "abc" } },
  });
  await ado.pullRequestAction(request, target, { id: 5, action: "complete", mergeStrategy: "squash", deleteSourceBranch: false }, me);
  expect(calls[1].options).toMatchObject({
    method: "PATCH",
    body: {
      status: "completed",
      lastMergeSourceCommit: { commitId: "abc" },
      completionOptions: { mergeStrategy: "squash", deleteSourceBranch: false, transitionWorkItems: true },
    },
  });
});

test("createWorkItem posts JSON patch with a parent link", async () => {
  const { request, calls } = fakeRequest({
    "/workitems/$User%20Story": { id: 77, fields: { "System.Title": "T", "System.WorkItemType": "User Story" } },
  });
  const item = await ado.createWorkItem(request, target, { type: "User Story", title: "T", parentId: 3 });
  expect(item).toMatchObject({ id: 77, title: "T", url: "https://dev.azure.com/org/Proj/_workitems/edit/77" });
  expect(calls[0].options.contentType).toBe("application/json-patch+json");
  expect(calls[0].options.body).toContainEqual({
    op: "add",
    path: "/relations/-",
    value: { rel: "System.LinkTypes.Hierarchy-Reverse", url: "https://dev.azure.com/org/_apis/wit/workItems/3" },
  });
});

describe("http", () => {
  test("a PAT becomes basic auth", async () => {
    expect(await authorization({ AZURE_DEVOPS_EXT_PAT: "p" })).toBe(`Basic ${Buffer.from(":p").toString("base64")}`);
    expect(await authorization({ SYSTEM_ACCESSTOKEN: "t" })).toBe("Bearer t");
  });

  test("builds the URL and surfaces the error message", async () => {
    let seen = "";
    const request = createRequest("my org", {
      authorization: async () => "Basic x",
      fetch: (async (url: URL) => {
        seen = String(url);
        return new Response(JSON.stringify({ message: "TF401019: nope" }), { status: 404, headers: { "content-type": "application/json" } });
      }) as unknown as typeof fetch,
    });
    const error = await request("Proj/_apis/x", { query: { a: 1, b: undefined } }).catch((e: unknown) => e);
    expect(seen).toBe("https://dev.azure.com/my%20org/Proj/_apis/x?api-version=7.1&a=1");
    expect(error).toBeInstanceOf(AdoError);
    expect((error as Error).message).toBe("Azure DevOps 404: TF401019: nope");
  });

  test("a sign-in page is an auth error", async () => {
    const request = createRequest("o", {
      authorization: async () => "Basic x",
      fetch: (async () => new Response("<html>sign in</html>", { status: 203, headers: { "content-type": "text/html" } })) as unknown as typeof fetch,
    });
    await expect(request("x")).rejects.toThrow("did not accept the credentials");
  });
});
