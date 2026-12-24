import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const projectMappingSchema = z.object({
  organization: z.string().min(1),
  project: z.string().min(1),
  repository: z.string().optional(),
});

export type ProjectMapping = z.infer<typeof projectMappingSchema>;

export const adoSettings = defineSettings({
  id: "azure-devops",
  scope: "host",
  version: 1,
  schema: z.object({
    /** Keyed by the Paseo project's root path. Overrides what the git remote says. */
    projects: z.record(z.string(), projectMappingSchema).default({}),
    /** Agent profile used by "Start agent"; empty means the first profile of the daemon. */
    agentProfileId: z.string().default(""),
    /** Start the agent in a fresh worktree (true) or in the project's own checkout. */
    agentWorktree: z.boolean().default(true),
    promptTemplate: z.string().default("do {url}"),
  }),
});
