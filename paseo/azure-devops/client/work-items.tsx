import { openExternalUrl, useRpc } from "@getpaseo/plugin/client";
import { copyText, FlatList, Icon, Modal, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  type WiFilter,
  type WorkItem,
  type WorkItemDetail,
  type WorkItemType,
  wiCommentRpc,
  wiCreateRpc,
  wiDeleteRpc,
  wiDetailRpc,
  wiListRpc,
  wiMetaRpc,
  wiUpdateRpc,
} from "../shared/rpc";
import { Btn, Chip, errorText, Field, fs, Input, Notice, relativeTime, SectionTitle, Segmented, type Theme, useRowStyles } from "./ui";

const FILTERS = [
  { value: "mine", label: "Assigned to me" },
  { value: "open", label: "Open" },
  { value: "recent", label: "Changed (30d)" },
  { value: "all", label: "All" },
] as const;

export const wiKey = (rootPath: string) => ["ado", rootPath, "wi"] as const;

export type StartAgent = (item: Pick<WorkItem, "id" | "title" | "url">) => Promise<void>;

function useMeta(rootPath: string) {
  const meta = useRpc(wiMetaRpc);
  return useQuery({ queryKey: [...wiKey(rootPath), "meta"], queryFn: () => meta({ rootPath }), staleTime: 10 * 60_000 });
}

function typeColor(theme: Theme, types: WorkItemType[] | undefined, name: string): string {
  return types?.find((t) => t.name === name)?.color ?? theme.colors.foregroundMuted;
}

export function WorkItems({
  theme,
  compact,
  rootPath,
  startAgent,
}: {
  theme: Theme;
  compact: boolean;
  rootPath: string;
  startAgent: StartAgent;
}) {
  const [filter, setFilter] = useState<WiFilter>("mine");
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [starting, setStarting] = useState<number | null>(null);
  const toast = useToast();
  const list = useRpc(wiListRpc);
  const meta = useMeta(rootPath);
  const styles = useRowStyles(theme, compact);

  // Search as you type, a little after the last key
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text), 400);
    return () => clearTimeout(timer);
  }, [text]);

  const query = useQuery({
    queryKey: [...wiKey(rootPath), "list", filter, search, type],
    queryFn: () => list({ rootPath, filter, text: search || undefined, type: type || undefined }),
    refetchInterval: 120_000,
  });

  async function start(item: WorkItem) {
    setStarting(item.id);
    try {
      await startAgent(item);
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setStarting(null);
    }
  }

  const typeOptions = [{ value: "", label: "Any type" }, ...(meta.data?.types ?? []).map((t) => ({ value: t.name, label: t.name }))];

  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <View style={{ paddingHorizontal: compact ? 12 : 16, paddingVertical: 8, gap: 8 }}>
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <View style={{ flex: 1 }}>
            <Input theme={theme} value={text} onChangeText={setText} placeholder="Search title or #id" />
          </View>
          <Btn theme={theme} icon="Plus" label={compact ? undefined : "New"} tone="accent" onPress={() => setCreating(true)} />
          <Btn theme={theme} icon="RefreshCw" onPress={() => void query.refetch()} busy={query.isFetching} compact />
        </View>
        <Segmented theme={theme} options={FILTERS} value={filter} onChange={setFilter} />
        {typeOptions.length > 1 ? <Segmented theme={theme} options={typeOptions} value={type} onChange={setType} /> : null}
      </View>
      {query.isError ? (
        <Notice theme={theme} tone="danger" text={errorText(query.error)} />
      ) : query.isPending ? (
        <Notice theme={theme} text="Loading work items…" />
      ) : query.data.items.length === 0 ? (
        <Notice theme={theme} text="No work items." />
      ) : (
        <FlatList
          style={{ flex: 1, minHeight: 0 }}
          data={query.data.items}
          keyExtractor={(item) => String(item.id)}
          ListFooterComponent={query.data.truncated ? <Notice theme={theme} text="Showing the 200 most recently changed." /> : null}
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" onPress={() => setOpenId(item.id)} style={styles.row}>
              <View style={styles.line}>
                <View style={{ width: 4, alignSelf: "stretch", borderRadius: 2, backgroundColor: typeColor(theme, meta.data?.types, item.type) }} />
                <Text style={[styles.title, { flex: 1 }]} numberOfLines={2}>
                  #{item.id} {item.title}
                </Text>
                <Btn
                  theme={theme}
                  icon="Bot"
                  label={compact ? undefined : "Start agent"}
                  compact
                  busy={starting === item.id}
                  onPress={() => void start(item)}
                />
              </View>
              <View style={[styles.line, { paddingLeft: 10 }]}>
                <Text style={styles.meta}>
                  {item.type} · {item.state} · {item.assignedTo ?? "unassigned"} · {relativeTime(item.changedDate)}
                </Text>
                {item.tags.slice(0, 4).map((tag) => (
                  <Chip key={tag} theme={theme} label={tag} />
                ))}
              </View>
            </Pressable>
          )}
        />
      )}
      {openId !== null ? (
        <WorkItemModal theme={theme} rootPath={rootPath} id={openId} startAgent={startAgent} onClose={() => setOpenId(null)} />
      ) : null}
      {creating ? (
        <CreateModal
          theme={theme}
          rootPath={rootPath}
          types={meta.data?.types ?? []}
          me={meta.data?.me.unique ?? ""}
          onClose={(createdId) => {
            setCreating(false);
            if (createdId) setOpenId(createdId);
          }}
        />
      ) : null}
    </View>
  );
}

interface Draft {
  title: string;
  description: string;
  state: string;
  assignedTo: string;
  tags: string;
  priority: number | null;
}

function draftOf(item: WorkItemDetail): Draft {
  return {
    title: item.title,
    description: item.description,
    state: item.state,
    assignedTo: item.assignedToUnique ?? item.assignedTo ?? "",
    tags: item.tags.join(", "),
    priority: item.priority,
  };
}

const splitTags = (tags: string) =>
  tags
    .split(/[,;]/)
    .map((t) => t.trim())
    .filter(Boolean);

/** Only what the user changed, so an untouched rich-text description is never rewritten. */
function changes(original: Draft, draft: Draft) {
  const out: { title?: string; description?: string; state?: string; assignedTo?: string; tags?: string[]; priority?: number | null } = {};
  if (draft.title.trim() !== original.title) out.title = draft.title.trim();
  if (draft.description !== original.description) out.description = draft.description;
  if (draft.state !== original.state) out.state = draft.state;
  if (draft.assignedTo.trim() !== original.assignedTo) out.assignedTo = draft.assignedTo.trim();
  if (splitTags(draft.tags).join(";") !== splitTags(original.tags).join(";")) out.tags = splitTags(draft.tags);
  if (draft.priority !== original.priority) out.priority = draft.priority;
  return out;
}

function WorkItemModal({
  theme,
  rootPath,
  id,
  startAgent,
  onClose,
}: {
  theme: Theme;
  rootPath: string;
  id: number;
  startAgent: StartAgent;
  onClose(): void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const detail = useRpc(wiDetailRpc);
  const update = useRpc(wiUpdateRpc);
  const remove = useRpc(wiDeleteRpc);
  const comment = useRpc(wiCommentRpc);
  const meta = useMeta(rootPath);
  // The draft keeps the item as it was when editing began, so a refetch can't turn someone else's change into ours
  const [draft, setDraft] = useState<{ base: Draft; values: Draft } | null>(null);
  const [newComment, setNewComment] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [starting, setStarting] = useState(false);

  const query = useQuery({ queryKey: [...wiKey(rootPath), "detail", id], queryFn: () => detail({ rootPath, id }) });
  const item = query.data?.item;
  const original = item ? draftOf(item) : null;
  const refresh = () => queryClient.invalidateQueries({ queryKey: wiKey(rootPath) });

  const save = useMutation({
    mutationFn: (fields: ReturnType<typeof changes>) => update({ rootPath, id, ...fields }),
    onSuccess: () => {
      toast.show("Saved", { variant: "success" });
      setDraft(null);
      void refresh();
    },
    onError: (error) => toast.error(errorText(error)),
  });
  const del = useMutation({
    mutationFn: () => remove({ rootPath, id }),
    onSuccess: (result) => {
      toast.show(result.message, { variant: "success" });
      void refresh();
      onClose();
    },
    onError: (error) => toast.error(errorText(error)),
  });
  const addComment = useMutation({
    mutationFn: () => comment({ rootPath, id, text: newComment }),
    onSuccess: (result) => {
      toast.show(result.message, { variant: "success" });
      setNewComment("");
      void refresh();
    },
    onError: (error) => toast.error(errorText(error)),
  });

  const states = meta.data?.types.find((t) => t.name === item?.type)?.states ?? [];
  const muted = { color: theme.colors.foregroundMuted, fontSize: fs(theme, "sm") };
  const text = { color: theme.colors.foreground, fontSize: fs(theme, "base") };
  const edit = draft?.values ?? original;
  const set = (patch: Partial<Draft>) =>
    setDraft((current) => {
      const base = current?.base ?? (original as Draft);
      return { base, values: { ...(current?.values ?? base), ...patch } };
    });
  const pending = draft ? changes(draft.base, draft.values) : {};
  const dirty = Object.keys(pending).length > 0;

  return (
    <Modal
      title={item ? `${item.type} #${item.id}` : `Work item ${id}`}
      icon={<Icon name="SquareCheck" size={18} color={theme.colors.foreground} />}
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
    >
      <Modal.Content>
        {query.isError ? <Notice theme={theme} tone="danger" text={errorText(query.error)} /> : null}
        {!item || !edit ? (
          query.isPending ? <Notice theme={theme} text="Loading…" /> : null
        ) : (
          <>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              <Btn
                theme={theme}
                icon="Bot"
                label="Start agent"
                tone="accent"
                busy={starting}
                onPress={() => {
                  setStarting(true);
                  startAgent(item)
                    .then(onClose)
                    .catch((error: unknown) => toast.error(errorText(error)))
                    .finally(() => setStarting(false));
                }}
              />
              <Btn theme={theme} icon="ExternalLink" label="Open" onPress={() => void openExternalUrl(item.url)} />
              <Btn
                theme={theme}
                icon="Link"
                label="Copy link"
                onPress={() =>
                  void copyText(item.url).then(
                    () => toast.show("Link copied", { variant: "success" }),
                    () => toast.error("Could not copy"),
                  )
                }
              />
              <Btn theme={theme} icon="Trash2" label="Delete" tone="danger" onPress={() => setConfirmDelete(true)} />
            </View>
            {confirmDelete ? (
              <View style={{ gap: 8, padding: 10, borderRadius: 6, borderWidth: 1, borderColor: theme.colors.statusDanger }}>
                <Text style={text}>Move #{item.id} to the recycle bin? It can be restored in Azure DevOps.</Text>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Btn theme={theme} label="Cancel" onPress={() => setConfirmDelete(false)} />
                  <Btn theme={theme} label="Delete" tone="danger" busy={del.isPending} onPress={() => del.mutate()} />
                </View>
              </View>
            ) : null}

            <Text style={muted}>
              {item.areaPath} · {item.iterationPath} · changed {relativeTime(item.changedDate)}
              {item.parentId ? ` · parent #${item.parentId}` : ""}
            </Text>

            <Field theme={theme} label="Title">
              <Input theme={theme} value={edit.title} onChangeText={(title) => set({ title })} />
            </Field>
            <Field theme={theme} label="State">
              <Segmented
                theme={theme}
                options={(states.length ? states : [{ name: edit.state, category: "" }]).map((s) => ({ value: s.name, label: s.name }))}
                value={edit.state}
                onChange={(state) => set({ state })}
              />
            </Field>
            <Field theme={theme} label="Assigned to (email)">
              <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                <View style={{ flex: 1 }}>
                  <Input theme={theme} value={edit.assignedTo} onChangeText={(assignedTo) => set({ assignedTo })} placeholder="unassigned" />
                </View>
                {meta.data?.me.unique ? (
                  <Btn theme={theme} label="Me" compact onPress={() => set({ assignedTo: meta.data?.me.unique ?? "" })} />
                ) : null}
                <Btn theme={theme} label="Nobody" compact onPress={() => set({ assignedTo: "" })} />
              </View>
            </Field>
            <Field theme={theme} label="Priority">
              <Segmented
                theme={theme}
                options={[
                  { value: "" as string, label: "–" },
                  { value: "1", label: "1" },
                  { value: "2", label: "2" },
                  { value: "3", label: "3" },
                  { value: "4", label: "4" },
                ]}
                value={edit.priority ? String(edit.priority) : ""}
                onChange={(p) => set({ priority: p ? Number(p) : null })}
              />
            </Field>
            <Field theme={theme} label="Tags (comma separated)">
              <Input theme={theme} value={edit.tags} onChangeText={(tags) => set({ tags })} />
            </Field>
            <Field theme={theme} label={item.type === "Bug" ? "Repro steps" : "Description"}>
              <Input theme={theme} value={edit.description} onChangeText={(description) => set({ description })} multiline />
            </Field>
            {item.acceptanceCriteria ? (
              <Field theme={theme} label="Acceptance criteria">
                <Text selectable style={text}>
                  {item.acceptanceCriteria}
                </Text>
              </Field>
            ) : null}
            {dirty ? (
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Btn theme={theme} label="Save" tone="accent" busy={save.isPending} onPress={() => save.mutate(pending)} />
                <Btn theme={theme} label="Discard" onPress={() => setDraft(null)} />
              </View>
            ) : null}

            <View style={{ gap: 8 }}>
              <SectionTitle theme={theme}>Discussion</SectionTitle>
              <Input theme={theme} value={newComment} onChangeText={setNewComment} placeholder="Add a comment" multiline />
              <View style={{ flexDirection: "row" }}>
                <Btn
                  theme={theme}
                  label="Comment"
                  disabled={!newComment.trim()}
                  busy={addComment.isPending}
                  onPress={() => addComment.mutate()}
                />
              </View>
              {item.comments.map((c) => (
                <View key={c.id} style={{ gap: 2, paddingVertical: 6, borderTopWidth: 1, borderTopColor: theme.colors.border }}>
                  <Text style={muted}>
                    {c.author} · {relativeTime(c.date)}
                  </Text>
                  <Text selectable style={text}>
                    {c.text}
                  </Text>
                </View>
              ))}
            </View>
          </>
        )}
      </Modal.Content>
    </Modal>
  );
}

function CreateModal({
  theme,
  rootPath,
  types,
  me,
  onClose,
}: {
  theme: Theme;
  rootPath: string;
  types: WorkItemType[];
  me: string;
  onClose(createdId?: number): void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const create = useRpc(wiCreateRpc);
  const preferred = types.find((t) => ["User Story", "Product Backlog Item", "Issue", "Task"].includes(t.name))?.name;
  const [type, setType] = useState(preferred ?? types[0]?.name ?? "Task");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignToMe, setAssignToMe] = useState(true);
  const [parent, setParent] = useState("");

  const mutation = useMutation({
    mutationFn: () =>
      create({
        rootPath,
        type,
        title: title.trim(),
        description: description || undefined,
        assignedTo: assignToMe && me ? me : undefined,
        parentId: /^\d+$/.test(parent.trim()) ? Number(parent.trim()) : undefined,
      }),
    onSuccess: ({ item }) => {
      toast.show(`Created #${item.id}`, { variant: "success" });
      void queryClient.invalidateQueries({ queryKey: wiKey(rootPath) });
      onClose(item.id);
    },
    onError: (error) => toast.error(errorText(error)),
  });

  return (
    <Modal
      title="New work item"
      icon={<Icon name="Plus" size={18} color={theme.colors.foreground} />}
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
    >
      <Modal.Content>
        <Field theme={theme} label="Type">
          <Segmented
            theme={theme}
            options={(types.length ? types : [{ name: type }]).map((t) => ({ value: t.name, label: t.name }))}
            value={type}
            onChange={setType}
          />
        </Field>
        <Field theme={theme} label="Title">
          <Input theme={theme} value={title} onChangeText={setTitle} />
        </Field>
        <Field theme={theme} label={type === "Bug" ? "Repro steps" : "Description"}>
          <Input theme={theme} value={description} onChangeText={setDescription} multiline />
        </Field>
        <Field theme={theme} label="Parent work item id (optional)">
          <Input theme={theme} value={parent} onChangeText={setParent} placeholder="e.g. 1234" />
        </Field>
        {me ? (
          <Field theme={theme} label="Assignee">
            <Segmented
              theme={theme}
              options={[
                { value: "me", label: "Me" },
                { value: "nobody", label: "Unassigned" },
              ]}
              value={assignToMe ? "me" : "nobody"}
              onChange={(v) => setAssignToMe(v === "me")}
            />
          </Field>
        ) : null}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Btn theme={theme} label="Create" tone="accent" disabled={!title.trim()} busy={mutation.isPending} onPress={() => mutation.mutate()} />
          <Btn theme={theme} label="Cancel" onPress={() => onClose()} />
        </View>
      </Modal.Content>
    </Modal>
  );
}
