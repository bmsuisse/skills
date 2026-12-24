import {
  type PluginScreenProps,
  type PluginSidebarItemProps,
  type PluginWorkspacePanelProps,
  useProject,
  useProjects,
  useWorkspace,
  type ProjectRef,
} from "@getpaseo/plugin/client";
import { ScrollView, SidebarRow } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import { DevOpsView } from "./devops-view";
import { fs, Notice, type Theme } from "./ui";

export const SETTINGS_ID = "projects";

/** Panels and screens don't get `openSettings`; index.client passes the client's. */
type WithSettings = { openSettings?: () => void };

export function DevOpsPanel({ theme, layout, workspaceId, navigation, openSettings }: PluginWorkspacePanelProps & WithSettings) {
  const workspace = useWorkspace(workspaceId, (w) => ({ rootPath: w.projectRootPath, branch: w.branch }));
  if (!workspace) return <Notice theme={theme} text="Workspace unavailable." />;
  return (
    <DevOpsView
      theme={theme}
      compact={layout.compact}
      rootPath={workspace.rootPath}
      branch={workspace.branch}
      navigation={navigation}
      openSettings={openSettings}
    />
  );
}

function ProjectChip({
  theme,
  project,
  selected,
  onSelect,
}: {
  theme: Theme;
  project: ProjectRef;
  selected: string | undefined;
  onSelect(rootPath: string): void;
}) {
  const snapshot = useProject(project, (p) => ({ name: p.displayName, rootPath: p.rootPath, kind: p.kind }));
  if (!snapshot || snapshot.kind !== "git") return null;
  const active = snapshot.rootPath === selected;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={() => onSelect(snapshot.rootPath)}
      style={{
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: active ? theme.colors.accent : theme.colors.border,
        backgroundColor: active ? theme.colors.accent : "transparent",
      }}
    >
      <Text style={{ color: active ? theme.colors.accentForeground : theme.colors.foreground, fontSize: fs(theme, "sm") }}>
        {snapshot.name}
      </Text>
    </Pressable>
  );
}

/** Full page: pick a project, then the same view as the workspace panel. */
export function DevOpsScreen({ theme, layout, params, openScreen, navigation, openSettings }: PluginScreenProps & WithSettings) {
  const projects = useProjects();
  const selected = params.rootPath;
  const select = (rootPath: string) => openScreen({ screenId: "main", params: { rootPath } });
  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: theme.colors.surface0 }}>
      <View style={{ paddingHorizontal: layout.compact ? 12 : 16, paddingVertical: 8 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 6 }}>
          {projects.map((project) => (
            <ProjectChip key={project.key} theme={theme} project={project} selected={selected} onSelect={select} />
          ))}
        </ScrollView>
      </View>
      {selected ? (
        <DevOpsView
          key={selected}
          theme={theme}
          compact={layout.compact}
          rootPath={selected}
          navigation={navigation}
          openSettings={openSettings}
        />
      ) : (
        <Notice theme={theme} text={projects.length ? "Pick a project." : "No projects on this host yet."} />
      )}
    </View>
  );
}

export function DevOpsSidebarItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  return (
    <SidebarRow
      icon="GitPullRequest"
      active={currentScreen?.screenId === "main"}
      onPress={() => openScreen({ screenId: "main", params: currentScreen?.params })}
    />
  );
}
