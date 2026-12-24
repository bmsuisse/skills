import { openExternalUrl, useRpc } from "@getpaseo/plugin/client";
import { FlatList, Icon, Markdown, Modal, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { shortRef } from "../shared/remote";
import {
  type Build,
  type BuildState,
  buildActionRpc,
  type PrAction,
  type PrFilter,
  prActionRpc,
  prDetailRpc,
  prListRpc,
  type PullRequest,
} from "../shared/rpc";
import { Btn, Chip, errorText, fs, Notice, relativeTime, SectionTitle, Segmented, type Theme, type Tone, useRowStyles } from "./ui";

const FILTERS = [
  { value: "active", label: "Active" },
  { value: "mine", label: "Mine" },
  { value: "review", label: "To review" },
  { value: "completed", label: "Completed" },
  { value: "abandoned", label: "Abandoned" },
] as const;

const BUILD_LOOK: Record<BuildState, { icon: string; tone: Tone; label: string }> = {
  none: { icon: "CircleDashed", tone: "muted", label: "no build" },
  running: { icon: "LoaderCircle", tone: "warning", label: "running" },
  succeeded: { icon: "CircleCheck", tone: "success", label: "passed" },
  partial: { icon: "CircleAlert", tone: "warning", label: "partially passed" },
  failed: { icon: "CircleX", tone: "danger", label: "failed" },
  canceled: { icon: "CircleSlash", tone: "muted", label: "canceled" },
};

function buildLook(build: Build) {
  if (build.status !== "completed") return BUILD_LOOK.running;
  if (build.result === "succeeded") return BUILD_LOOK.succeeded;
  if (build.result === "partiallySucceeded") return BUILD_LOOK.partial;
  if (build.result === "failed") return BUILD_LOOK.failed;
  return BUILD_LOOK.canceled;
}

export function voteLabel(vote: number): { label: string; tone: Tone } | null {
  if (vote >= 10) return { label: "approved", tone: "success" };
  if (vote >= 5) return { label: "approved w/ suggestions", tone: "success" };
  if (vote <= -10) return { label: "rejected", tone: "danger" };
  if (vote <= -5) return { label: "waiting", tone: "warning" };
  return null;
}

export const prKey = (rootPath: string) => ["ado", rootPath, "pr"] as const;

export function PullRequests({
  theme,
  compact,
  rootPath,
  branch,
}: {
  theme: Theme;
  compact: boolean;
  rootPath: string;
  /** The workspace's branch: its PR is pinned on top. */
  branch?: string | null;
}) {
  const [filter, setFilter] = useState<PrFilter>("active");
  const [openId, setOpenId] = useState<number | null>(null);
  const list = useRpc(prListRpc);
  const styles = useRowStyles(theme, compact);
  const query = useQuery({
    queryKey: [...prKey(rootPath), "list", filter],
    queryFn: () => list({ rootPath, filter }),
    refetchInterval: 60_000,
  });

  const prs = [...(query.data?.prs ?? [])];
  if (branch) {
    const index = prs.findIndex((pr) => shortRef(pr.sourceBranch) === branch);
    if (index > 0) prs.unshift(...prs.splice(index, 1));
  }

  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <View style={{ paddingHorizontal: compact ? 12 : 16, paddingVertical: 8, flexDirection: "row", gap: 8, alignItems: "center" }}>
        <View style={{ flex: 1 }}>
          <Segmented theme={theme} options={FILTERS} value={filter} onChange={setFilter} />
        </View>
        <Btn theme={theme} icon="RefreshCw" onPress={() => void query.refetch()} busy={query.isFetching} compact />
      </View>
      {query.isError ? (
        <Notice theme={theme} tone="danger" text={errorText(query.error)} />
      ) : query.isPending ? (
        <Notice theme={theme} text="Loading pull requests…" />
      ) : prs.length === 0 ? (
        <Notice theme={theme} text="No pull requests." />
      ) : (
        <FlatList
          style={{ flex: 1, minHeight: 0 }}
          data={prs}
          keyExtractor={(pr) => String(pr.id)}
          renderItem={({ item: pr }) => {
            const look = BUILD_LOOK[pr.buildState];
            const mine = pr.myVote === null ? null : voteLabel(pr.myVote);
            const thisBranch = branch && shortRef(pr.sourceBranch) === branch;
            return (
              <Pressable accessibilityRole="button" onPress={() => setOpenId(pr.id)} style={styles.row}>
                <View style={styles.line}>
                  <Icon name={look.icon} size={14} color={theme.colors[toneKey(look.tone)]} />
                  <Text style={[styles.title, { flexShrink: 1 }]} numberOfLines={2}>
                    !{pr.id} {pr.title}
                  </Text>
                </View>
                <View style={styles.line}>
                  <Text style={styles.meta} numberOfLines={1}>
                    {shortRef(pr.sourceBranch)} → {shortRef(pr.targetBranch)} · {pr.createdBy.name} · {relativeTime(pr.creationDate)}
                  </Text>
                </View>
                <View style={styles.line}>
                  {thisBranch ? <Chip theme={theme} label="this workspace" tone="accent" icon="MapPin" /> : null}
                  {pr.isDraft ? <Chip theme={theme} label="draft" /> : null}
                  {pr.autoComplete ? <Chip theme={theme} label="auto-complete" tone="success" icon="Zap" /> : null}
                  {pr.mergeStatus === "conflicts" ? <Chip theme={theme} label="conflicts" tone="danger" /> : null}
                  {mine ? <Chip theme={theme} label={`you: ${mine.label}`} tone={mine.tone} /> : null}
                  <Chip theme={theme} label={approvals(pr)} />
                  {pr.labels.map((label) => (
                    <Chip key={label} theme={theme} label={label} />
                  ))}
                </View>
              </Pressable>
            );
          }}
        />
      )}
      {openId !== null ? (
        <PullRequestModal theme={theme} rootPath={rootPath} id={openId} onClose={() => setOpenId(null)} />
      ) : null}
    </View>
  );
}

function toneKey(tone: Tone): "foreground" | "foregroundMuted" | "statusSuccess" | "statusWarning" | "statusDanger" | "accent" {
  return (
    { default: "foreground", muted: "foregroundMuted", success: "statusSuccess", warning: "statusWarning", danger: "statusDanger", accent: "accent" } as const
  )[tone];
}

function approvals(pr: PullRequest): string {
  const people = pr.reviewers.filter((r) => !r.isContainer);
  const approved = people.filter((r) => r.vote >= 5).length;
  return `${approved}/${people.length} approved`;
}

type Confirmable = "complete" | "abandon" | "auto-complete-on";

function PullRequestModal({ theme, rootPath, id, onClose }: { theme: Theme; rootPath: string; id: number; onClose(): void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const detail = useRpc(prDetailRpc);
  const act = useRpc(prActionRpc);
  const buildAct = useRpc(buildActionRpc);
  const [confirm, setConfirm] = useState<Confirmable | null>(null);
  const [squash, setSquash] = useState(true);
  const [deleteBranch, setDeleteBranch] = useState(true);

  const query = useQuery({
    queryKey: [...prKey(rootPath), "detail", id],
    queryFn: () => detail({ rootPath, id }),
    refetchInterval: 30_000,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: prKey(rootPath) });

  const action = useMutation({
    mutationFn: (name: PrAction) =>
      act({ rootPath, id, action: name, mergeStrategy: squash ? "squash" : "noFastForward", deleteSourceBranch: deleteBranch }),
    onSuccess: (result) => {
      toast.show(result.message, { variant: "success" });
      setConfirm(null);
      void refresh();
    },
    onError: (error) => toast.error(errorText(error)),
  });
  const build = useMutation({
    mutationFn: (input: { buildId: number; action: "retry" | "cancel" | "requeue" }) => buildAct({ rootPath, ...input }),
    onSuccess: (result) => {
      toast.show(result.message, { variant: "success" });
      void refresh();
    },
    onError: (error) => toast.error(errorText(error)),
  });

  const pr = query.data?.pr;
  const busy = action.isPending ? action.variables : null;
  const muted = { color: theme.colors.foregroundMuted, fontSize: fs(theme, "sm") };
  const text = { color: theme.colors.foreground, fontSize: fs(theme, "base") };

  return (
    <Modal
      title={pr ? `!${pr.id} ${pr.title}` : `Pull request ${id}`}
      icon={<Icon name="GitPullRequest" size={18} color={theme.colors.foreground} />}
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
    >
      <Modal.Content>
        {query.isError ? <Notice theme={theme} tone="danger" text={errorText(query.error)} /> : null}
        {!pr ? (
          query.isPending ? <Notice theme={theme} text="Loading…" /> : null
        ) : (
          <>
            <Text style={muted}>
              {pr.repository} · {shortRef(pr.sourceBranch)} → {shortRef(pr.targetBranch)} · {pr.status}
              {pr.isDraft ? " · draft" : ""} · by {pr.createdBy.name} {relativeTime(pr.creationDate)}
            </Text>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              <Btn theme={theme} icon="ExternalLink" label="Open in Azure DevOps" onPress={() => void openExternalUrl(pr.url)} />
            </View>

            {pr.status === "active" ? (
              <View style={{ gap: 8 }}>
                <SectionTitle theme={theme}>Vote</SectionTitle>
                <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                  <Btn theme={theme} icon="Check" label="Approve" tone={pr.myVote === 10 ? "accent" : "success"} busy={busy === "approve"} onPress={() => action.mutate("approve")} />
                  <Btn theme={theme} label="With suggestions" busy={busy === "approve-with-suggestions"} onPress={() => action.mutate("approve-with-suggestions")} />
                  <Btn theme={theme} icon="Clock" label="Wait for author" tone="warning" busy={busy === "wait"} onPress={() => action.mutate("wait")} />
                  <Btn theme={theme} icon="X" label="Reject" tone="danger" busy={busy === "reject"} onPress={() => action.mutate("reject")} />
                  {pr.myVote ? <Btn theme={theme} label="Reset vote" busy={busy === "reset-vote"} onPress={() => action.mutate("reset-vote")} /> : null}
                </View>
              </View>
            ) : null}

            <View style={{ gap: 8 }}>
              <SectionTitle theme={theme}>Actions</SectionTitle>
              {pr.status === "active" ? (
                <>
                  <View style={{ flexDirection: "row", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
                    <Toggle theme={theme} label="Squash" value={squash} onChange={setSquash} />
                    <Toggle theme={theme} label="Delete source branch" value={deleteBranch} onChange={setDeleteBranch} />
                  </View>
                  <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                    {pr.isDraft ? (
                      <Btn theme={theme} icon="Send" label="Publish" busy={busy === "publish"} onPress={() => action.mutate("publish")} />
                    ) : (
                      <Btn theme={theme} icon="FilePen" label="Mark as draft" busy={busy === "draft"} onPress={() => action.mutate("draft")} />
                    )}
                    {pr.autoComplete ? (
                      <Btn theme={theme} icon="ZapOff" label="Cancel auto-complete" busy={busy === "auto-complete-off"} onPress={() => action.mutate("auto-complete-off")} />
                    ) : (
                      <Btn theme={theme} icon="Zap" label="Set auto-complete" onPress={() => setConfirm("auto-complete-on")} />
                    )}
                    <Btn theme={theme} icon="GitMerge" label="Complete" tone="accent" onPress={() => setConfirm("complete")} />
                    <Btn theme={theme} icon="Ban" label="Abandon" tone="danger" onPress={() => setConfirm("abandon")} />
                  </View>
                  {confirm ? (
                    <View
                      style={{
                        gap: 8,
                        padding: 10,
                        borderRadius: 6,
                        borderWidth: 1,
                        borderColor: confirm === "abandon" ? theme.colors.statusDanger : theme.colors.border,
                      }}
                    >
                      <Text style={text}>
                        {confirm === "abandon"
                          ? `Abandon PR ${pr.id}?`
                          : `${confirm === "complete" ? "Complete" : "Set auto-complete for"} PR ${pr.id} (${squash ? "squash" : "merge commit"}${deleteBranch ? ", delete source branch" : ""}, work items transitioned)?`}
                      </Text>
                      <View style={{ flexDirection: "row", gap: 8 }}>
                        <Btn theme={theme} label="Cancel" onPress={() => setConfirm(null)} />
                        <Btn
                          theme={theme}
                          label="Confirm"
                          tone={confirm === "abandon" ? "danger" : "accent"}
                          busy={busy === confirm}
                          onPress={() => action.mutate(confirm)}
                        />
                      </View>
                    </View>
                  ) : null}
                </>
              ) : pr.status === "abandoned" ? (
                <View style={{ flexDirection: "row" }}>
                  <Btn theme={theme} icon="RotateCcw" label="Reactivate" busy={busy === "reactivate"} onPress={() => action.mutate("reactivate")} />
                </View>
              ) : (
                <Text style={muted}>Completed.</Text>
              )}
            </View>

            <View style={{ gap: 6 }}>
              <SectionTitle theme={theme}>Builds</SectionTitle>
              {pr.builds.length === 0 ? <Text style={muted}>No builds for this PR.</Text> : null}
              {pr.builds.map((b) => {
                const look = buildLook(b);
                const running = b.status !== "completed";
                return (
                  <View key={b.id} style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <Icon name={look.icon} size={14} color={theme.colors[toneKey(look.tone)]} />
                    <Text style={[text, { flexShrink: 1 }]}>
                      {b.definitionName} <Text style={muted}>#{b.number} · {look.label} · {relativeTime(b.finishTime ?? b.queueTime)}</Text>
                    </Text>
                    <View style={{ flexDirection: "row", gap: 6, marginLeft: "auto" }}>
                      <Btn theme={theme} icon="ExternalLink" compact onPress={() => void openExternalUrl(b.url)} />
                      {running ? (
                        <Btn theme={theme} label="Cancel" compact tone="danger" onPress={() => build.mutate({ buildId: b.id, action: "cancel" })} />
                      ) : (
                        <>
                          {b.result === "failed" || b.result === "partiallySucceeded" ? (
                            <Btn theme={theme} label="Retry failed" compact onPress={() => build.mutate({ buildId: b.id, action: "retry" })} />
                          ) : null}
                          <Btn theme={theme} label="Run again" compact onPress={() => build.mutate({ buildId: b.id, action: "requeue" })} />
                        </>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>

            <View style={{ gap: 6 }}>
              <SectionTitle theme={theme}>Reviewers</SectionTitle>
              {pr.reviewers.length === 0 ? <Text style={muted}>None.</Text> : null}
              {pr.reviewers.map((r) => {
                const vote = voteLabel(r.vote);
                return (
                  <View key={r.id} style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <Text style={text}>{r.name}</Text>
                    {r.isRequired ? <Chip theme={theme} label="required" /> : null}
                    <Chip theme={theme} label={vote?.label ?? "no vote"} tone={vote?.tone ?? "muted"} />
                  </View>
                );
              })}
              {query.data ? (
                <Text style={muted}>
                  {query.data.threads.active} active comment thread{query.data.threads.active === 1 ? "" : "s"}, {query.data.threads.resolved} resolved
                </Text>
              ) : null}
            </View>

            {query.data && query.data.workItems.length > 0 ? (
              <View style={{ gap: 6 }}>
                <SectionTitle theme={theme}>Work items</SectionTitle>
                {query.data.workItems.map((wi) => (
                  <Pressable key={wi.id} accessibilityRole="link" onPress={() => void openExternalUrl(wi.url)}>
                    <Text style={text}>
                      {wi.type} #{wi.id} {wi.title} <Text style={muted}>· {wi.state}</Text>
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {pr.description ? (
              <View style={{ gap: 6 }}>
                <SectionTitle theme={theme}>Description</SectionTitle>
                <Markdown>{pr.description}</Markdown>
              </View>
            ) : null}
          </>
        )}
      </Modal.Content>
    </Modal>
  );
}

function Toggle({ theme, label, value, onChange }: { theme: Theme; label: string; value: boolean; onChange(v: boolean): void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: theme.colors.accent, false: theme.colors.surface2 }} />
      <Text style={{ color: theme.colors.foreground, fontSize: fs(theme, "sm") }}>{label}</Text>
    </View>
  );
}
