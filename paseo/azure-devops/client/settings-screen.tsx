import { type PluginSurfaceProps, type ProjectRef, type SettingsState, usePaseo, useProject, useProjects, useSettings } from "@getpaseo/plugin/client";
import {
  SettingsAction,
  SettingsCard,
  SettingsInput,
  SettingsRow,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
} from "@getpaseo/plugin/client/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Text } from "react-native";
import { adoSettings } from "../shared/settings";
import { useTarget } from "./devops-view";
import { fs, type Theme } from "./ui";

type Ready = Extract<SettingsState<typeof adoSettings.schema>, { status: "ready" }>;

function ProjectMapping({ theme, settings, project }: { theme: Theme; settings: Ready; project: ProjectRef }) {
  const snapshot = useProject(project, (p) => ({ name: p.displayName, rootPath: p.rootPath, kind: p.kind }));
  if (!snapshot || snapshot.kind !== "git") return null;
  return <ProjectMappingRows theme={theme} settings={settings} name={snapshot.name} rootPath={snapshot.rootPath} />;
}

function ProjectMappingRows({ theme, settings, name, rootPath }: { theme: Theme; settings: Ready; name: string; rootPath: string }) {
  const target = useTarget(rootPath);
  const queryClient = useQueryClient();
  const override = settings.values.projects[rootPath];
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ organization: "", project: "", repository: "" });
  const muted = { color: theme.colors.foregroundMuted, fontSize: fs(theme, "sm") };

  const detected = target.data?.detected;
  const current = target.data?.target;
  const summary = current
    ? `${current.organization} / ${current.project}${current.repository ? ` / ${current.repository}` : ""} (${current.source === "settings" ? "set here" : "from git remote"})`
    : target.isPending
      ? "Looking up…"
      : `Not linked. ${target.data?.reason ?? ""}`;

  async function save(next: typeof settings.values.projects) {
    if (await settings.save({ ...settings.values, projects: next }, settings.revision)) {
      setEditing(false);
      void queryClient.invalidateQueries({ queryKey: ["ado", rootPath] });
    }
  }

  function startEditing() {
    const seed = override ?? detected;
    setDraft({ organization: seed?.organization ?? "", project: seed?.project ?? "", repository: seed?.repository ?? "" });
    setEditing(true);
  }

  return (
    <SettingsCard>
      <SettingsRow label={name} hint={rootPath}>
        <Text style={muted}>{summary}</Text>
      </SettingsRow>
      {editing ? (
        <>
          <SettingsInput
            label="Organization"
            placeholder="bmeurope"
            initialValue={draft.organization}
            onChangeText={(organization) => setDraft((d) => ({ ...d, organization }))}
          />
          <SettingsInput
            label="Project"
            placeholder="BMS - Data"
            initialValue={draft.project}
            onChangeText={(project) => setDraft((d) => ({ ...d, project }))}
          />
          <SettingsInput
            label="Repository"
            hint="Optional. Without one, pull requests of the whole project are listed."
            initialValue={draft.repository}
            onChangeText={(repository) => setDraft((d) => ({ ...d, repository }))}
          />
          <SettingsAction
            label="Save the link"
            actionLabel="Save"
            error={settings.saveError ?? undefined}
            disabled={settings.saving || !draft.organization.trim() || !draft.project.trim()}
            onPress={() =>
              void save({
                ...settings.values.projects,
                [rootPath]: {
                  organization: draft.organization.trim(),
                  project: draft.project.trim(),
                  repository: draft.repository.trim() || undefined,
                },
              })
            }
          />
          <SettingsAction label="Keep it as it is" actionLabel="Cancel" onPress={() => setEditing(false)} />
        </>
      ) : (
        <>
          <SettingsAction label="Link a different DevOps project" actionLabel={override ? "Edit" : "Set"} onPress={startEditing} />
          {override ? (
            <SettingsAction
              label={detected ? "Go back to the git remote's project" : "Remove the link"}
              actionLabel="Clear"
              disabled={settings.saving}
              onPress={() => {
                const { [rootPath]: _removed, ...rest } = settings.values.projects;
                void save(rest);
              }}
            />
          ) : null}
        </>
      )}
    </SettingsCard>
  );
}

function AgentSettings({ settings }: { settings: Ready }) {
  const paseo = usePaseo();
  const profiles = useQuery({
    queryKey: ["ado", "agent-profiles"],
    queryFn: async () => (await paseo.config.get()).config.agentProfiles ?? [],
  });
  const options = [
    { label: "First profile", value: "" },
    ...(profiles.data ?? []).map((p) => ({ label: `${p.name} (${p.provider}${p.model ? `/${p.model}` : ""})`, value: p.id })),
  ];
  const patch = (values: Partial<Ready["values"]>) => void settings.save({ ...settings.values, ...values }, settings.revision);
  return (
    <SettingsSection title="Start agent">
      <SettingsCard>
        <SettingsSelect
          label="Agent profile"
          hint={profiles.isError ? "Could not read the host's agent profiles" : "Profiles are defined in Settings → Agents"}
          value={settings.values.agentProfileId}
          options={options}
          disabled={settings.saving}
          onValueChange={(agentProfileId) => patch({ agentProfileId })}
        />
        <SettingsSwitch
          label="New worktree per work item"
          hint="Branch wi/<id>-<title>. Off: the agent works in the project's own checkout."
          value={settings.values.agentWorktree}
          disabled={settings.saving}
          onValueChange={(agentWorktree) => patch({ agentWorktree })}
        />
      </SettingsCard>
      <PromptEditor settings={settings} />
    </SettingsSection>
  );
}

/** Saving on every key would race the revision, so the prompt has its own Save. */
function PromptEditor({ settings }: { settings: Ready }) {
  const [text, setText] = useState(settings.values.promptTemplate);
  const dirty = text !== settings.values.promptTemplate;
  return (
    <SettingsCard>
      <SettingsInput
        label="Prompt"
        hint="{url}, {id} and {title} are filled in."
        initialValue={settings.values.promptTemplate}
        onChangeText={setText}
      />
      <SettingsAction
        label={dirty ? "Unsaved prompt" : "Prompt saved"}
        actionLabel="Save prompt"
        disabled={!dirty || settings.saving}
        error={settings.saveError ?? undefined}
        onPress={() => void settings.save({ ...settings.values, promptTemplate: text.trim() || "do {url}" }, settings.revision)}
      />
    </SettingsCard>
  );
}

export function SettingsScreen({ theme }: PluginSurfaceProps) {
  const settings = useSettings(adoSettings);
  const projects = useProjects();
  const text = { color: theme.colors.foreground, fontSize: fs(theme, "base") };
  if (settings.status === "loading") return <Text style={text}>Loading settings…</Text>;
  if (settings.status !== "ready") {
    return (
      <SettingsSection title="Azure DevOps">
        <Text style={text}>{settings.error}</Text>
        <SettingsAction label="Try again" actionLabel="Reload" onPress={() => void settings.reload()} />
        {settings.status === "invalid" ? (
          <SettingsAction label="Restore default settings" actionLabel="Reset" onPress={() => void settings.reset()} />
        ) : null}
      </SettingsSection>
    );
  }
  return (
    <>
      <SettingsSection
        title="Projects"
        info="Each Paseo project is linked to the Azure DevOps project of its origin remote. Set a link here to use another one."
      >
        {projects.map((project) => (
          <ProjectMapping key={project.key} theme={theme} settings={settings} project={project} />
        ))}
      </SettingsSection>
      <AgentSettings settings={settings} />
    </>
  );
}
