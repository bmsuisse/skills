import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

const link = z.object({ number: z.number(), url: z.string() });

export const prsRpc = defineRpc({
  name: "bdt-status.prs",
  input: z.object({ directory: z.string() }),
  output: z.object({
    // null when bdt could not be asked: keep showing the last answer
    prs: z
      .array(
        link.extend({
          title: z.string(),
          state: z.string(),
          draft: z.boolean(),
          build: z.string().nullable(),
          issues: z.array(link),
        }),
      )
      .nullable(),
  }),
});
