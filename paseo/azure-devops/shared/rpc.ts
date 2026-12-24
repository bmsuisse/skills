import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** Every call names the Paseo project by its root path; the daemon maps it to Azure DevOps. */
const scoped = { rootPath: z.string().min(1) };

const targetSchema = z.object({
  organization: z.string(),
  project: z.string(),
  repository: z.string().nullable(),
  source: z.enum(["settings", "remote"]),
});
export type ResolvedTarget = z.infer<typeof targetSchema>;

const detectedSchema = z.object({
  organization: z.string(),
  project: z.string(),
  repository: z.string().nullable(),
});

export const resolveRpc = defineRpc({
  name: "ado.resolve",
  input: z.object(scoped),
  output: z.object({
    target: targetSchema.nullable(),
    detected: detectedSchema.nullable(),
    /** Why there is no target: no AzDO remote, git failed, ... */
    reason: z.string().nullable(),
  }),
});

const identitySchema = z.object({ id: z.string(), name: z.string() });

const buildSchema = z.object({
  id: z.number(),
  number: z.string(),
  definitionId: z.number(),
  definitionName: z.string(),
  status: z.string(),
  result: z.string().nullable(),
  url: z.string(),
  queueTime: z.string().nullable(),
  finishTime: z.string().nullable(),
});
export type Build = z.infer<typeof buildSchema>;

/** Rolled up over the latest build of every pipeline that ran for a PR. */
export const buildStateSchema = z.enum(["none", "running", "succeeded", "partial", "failed", "canceled"]);
export type BuildState = z.infer<typeof buildStateSchema>;

const reviewerSchema = z.object({
  id: z.string(),
  name: z.string(),
  vote: z.number(),
  isRequired: z.boolean(),
  isContainer: z.boolean(),
});

const pullRequestSchema = z.object({
  id: z.number(),
  title: z.string(),
  description: z.string(),
  status: z.string(),
  isDraft: z.boolean(),
  sourceBranch: z.string(),
  targetBranch: z.string(),
  repository: z.string(),
  createdBy: identitySchema,
  creationDate: z.string(),
  url: z.string(),
  mergeStatus: z.string().nullable(),
  autoComplete: z.boolean(),
  reviewers: z.array(reviewerSchema),
  myVote: z.number().nullable(),
  buildState: buildStateSchema,
  builds: z.array(buildSchema),
  labels: z.array(z.string()),
});
export type PullRequest = z.infer<typeof pullRequestSchema>;

export const prFilterSchema = z.enum(["active", "mine", "review", "completed", "abandoned"]);
export type PrFilter = z.infer<typeof prFilterSchema>;

export const prListRpc = defineRpc({
  name: "ado.pr.list",
  input: z.object({ ...scoped, filter: prFilterSchema }),
  output: z.object({ prs: z.array(pullRequestSchema), me: identitySchema }),
});

const linkedWorkItemSchema = z.object({
  id: z.number(),
  title: z.string(),
  type: z.string(),
  state: z.string(),
  url: z.string(),
});

export const prDetailRpc = defineRpc({
  name: "ado.pr.detail",
  input: z.object({ ...scoped, id: z.number() }),
  output: z.object({
    pr: pullRequestSchema,
    workItems: z.array(linkedWorkItemSchema),
    threads: z.object({ active: z.number(), resolved: z.number() }),
  }),
});

export const prActionSchema = z.enum([
  "approve",
  "approve-with-suggestions",
  "wait",
  "reject",
  "reset-vote",
  "publish",
  "draft",
  "complete",
  "auto-complete-on",
  "auto-complete-off",
  "abandon",
  "reactivate",
]);
export type PrAction = z.infer<typeof prActionSchema>;

export const prActionRpc = defineRpc({
  name: "ado.pr.action",
  input: z.object({
    ...scoped,
    id: z.number(),
    action: prActionSchema,
    /** For complete and auto-complete. */
    mergeStrategy: z.enum(["squash", "noFastForward", "rebase", "rebaseMerge"]).optional(),
    deleteSourceBranch: z.boolean().optional(),
  }),
  output: z.object({ message: z.string() }),
});

export const buildActionRpc = defineRpc({
  name: "ado.build.action",
  input: z.object({ ...scoped, buildId: z.number(), action: z.enum(["retry", "cancel", "requeue"]) }),
  output: z.object({ message: z.string(), buildId: z.number() }),
});

const workItemSchema = z.object({
  id: z.number(),
  type: z.string(),
  title: z.string(),
  state: z.string(),
  assignedTo: z.string().nullable(),
  assignedToUnique: z.string().nullable(),
  changedDate: z.string(),
  tags: z.array(z.string()),
  priority: z.number().nullable(),
  areaPath: z.string(),
  iterationPath: z.string(),
  url: z.string(),
});
export type WorkItem = z.infer<typeof workItemSchema>;

export const wiFilterSchema = z.enum(["mine", "open", "recent", "all"]);
export type WiFilter = z.infer<typeof wiFilterSchema>;

export const wiListRpc = defineRpc({
  name: "ado.wi.list",
  input: z.object({ ...scoped, filter: wiFilterSchema, text: z.string().optional(), type: z.string().optional() }),
  output: z.object({ items: z.array(workItemSchema), truncated: z.boolean() }),
});

const commentSchema = z.object({ id: z.number(), author: z.string(), date: z.string(), text: z.string() });

export const wiDetailRpc = defineRpc({
  name: "ado.wi.detail",
  input: z.object({ ...scoped, id: z.number() }),
  output: z.object({
    item: workItemSchema.extend({
      description: z.string(),
      acceptanceCriteria: z.string(),
      parentId: z.number().nullable(),
      comments: z.array(commentSchema),
    }),
  }),
});
export type WorkItemDetail = z.infer<typeof wiDetailRpc.output>["item"];

const wiTypeSchema = z.object({
  name: z.string(),
  color: z.string().nullable(),
  states: z.array(z.object({ name: z.string(), category: z.string() })),
});
export type WorkItemType = z.infer<typeof wiTypeSchema>;

export const wiMetaRpc = defineRpc({
  name: "ado.wi.meta",
  input: z.object(scoped),
  output: z.object({ types: z.array(wiTypeSchema), me: identitySchema.extend({ unique: z.string() }) }),
});

const editableFields = {
  title: z.string().min(1).optional(),
  /** Plain text; stored as HTML. */
  description: z.string().optional(),
  state: z.string().optional(),
  /** Email or display name; empty string unassigns. */
  assignedTo: z.string().optional(),
  tags: z.array(z.string()).optional(),
  priority: z.number().int().min(1).max(4).nullable().optional(),
};

export const wiCreateRpc = defineRpc({
  name: "ado.wi.create",
  input: z.object({ ...scoped, type: z.string().min(1), ...editableFields, title: z.string().min(1), parentId: z.number().optional() }),
  output: z.object({ item: workItemSchema }),
});

export const wiUpdateRpc = defineRpc({
  name: "ado.wi.update",
  input: z.object({ ...scoped, id: z.number(), ...editableFields }),
  output: z.object({ item: workItemSchema }),
});

export const wiDeleteRpc = defineRpc({
  name: "ado.wi.delete",
  input: z.object({ ...scoped, id: z.number() }),
  output: z.object({ message: z.string() }),
});

export const wiCommentRpc = defineRpc({
  name: "ado.wi.comment",
  input: z.object({ ...scoped, id: z.number(), text: z.string().min(1) }),
  output: z.object({ message: z.string() }),
});
