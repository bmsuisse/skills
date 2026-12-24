import type {
  PluginClientContext,
  PluginScreenProps,
  PluginWorkspacePanelProps,
} from "@getpaseo/plugin/client";
import { SettingsScreen } from "./client/settings-screen";
import { DevOpsPanel, DevOpsScreen, DevOpsSidebarItem, SETTINGS_ID } from "./client/surfaces";

export default function contribute(client: PluginClientContext) {
  const openSettings = () => client.openSettings(SETTINGS_ID);
  const removers = [
    client.addSettingsScreen({ id: SETTINGS_ID, title: "Azure DevOps", icon: "GitPullRequest", Component: SettingsScreen }),
    client.addWorkspacePanel({
      id: "devops",
      title: "Azure DevOps",
      icon: "GitPullRequest",
      locations: ["workspace", "explorer"],
      minWidth: 380,
      Component: (props: PluginWorkspacePanelProps) => <DevOpsPanel {...props} openSettings={openSettings} />,
    }),
    client.addScreen({
      id: "main",
      title: "Azure DevOps",
      Component: (props: PluginScreenProps) => <DevOpsScreen {...props} openSettings={openSettings} />,
    }),
    client.addSidebarHeaderItem({ id: "main", title: "Azure DevOps", Component: DevOpsSidebarItem }),
    client.addCommandCenterItem({
      id: "open-panel",
      title: "Azure DevOps: pull requests and work items",
      icon: "GitPullRequest",
      keywords: ["ado", "devops", "pr", "work item", "build"],
      context: "workspace",
      onSelect({ workspaceLayout }) {
        workspaceLayout.open({ panelId: "devops" });
      },
    }),
    client.addCommandCenterItem({
      id: "open-screen",
      title: "Azure DevOps: all projects",
      icon: "GitPullRequest",
      keywords: ["ado", "devops"],
      context: "global",
      onSelect({ openScreen }) {
        openScreen({ screenId: "main" });
      },
    }),
    client.addCommandCenterItem({
      id: "settings",
      title: "Azure DevOps: link projects",
      icon: "Settings",
      keywords: ["ado", "devops", "settings"],
      context: "global",
      onSelect({ openSettings: open }) {
        open(SETTINGS_ID);
      },
    }),
  ];
  return () => {
    for (const remove of removers) remove();
  };
}
