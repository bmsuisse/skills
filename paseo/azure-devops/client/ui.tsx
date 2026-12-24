import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import type { ReactNode } from "react";
import { useMemo } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

export type Theme = PluginTheme;
export type Tone = "default" | "accent" | "danger" | "success" | "warning" | "muted";

export function fs(theme: Theme, size: "sm" | "base" | "lg" | "xl"): number {
  const fallback = { sm: 12, base: 14, lg: 16, xl: 18 }[size];
  return theme.fontSize?.[size] ?? fallback;
}

export function toneColor(theme: Theme, tone: Tone): string {
  switch (tone) {
    case "accent":
      return theme.colors.accent;
    case "danger":
      return theme.colors.statusDanger;
    case "success":
      return theme.colors.statusSuccess;
    case "warning":
      return theme.colors.statusWarning;
    case "muted":
      return theme.colors.foregroundMuted;
    default:
      return theme.colors.foreground;
  }
}

export function Btn({
  theme,
  label,
  icon,
  onPress,
  tone = "default",
  disabled,
  busy,
  compact,
}: {
  theme: Theme;
  label?: string;
  icon?: string;
  onPress(): void;
  tone?: Tone;
  disabled?: boolean;
  busy?: boolean;
  compact?: boolean;
}) {
  const filled = tone === "accent";
  const color = filled ? theme.colors.accentForeground : toneColor(theme, tone);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? icon}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: label ? (compact ? 8 : 10) : 6,
        paddingVertical: compact ? 4 : 6,
        borderRadius: 6,
        borderWidth: filled ? 0 : 1,
        borderColor: theme.colors.border,
        backgroundColor: filled ? theme.colors.accent : pressed ? theme.colors.surface2 : theme.colors.surface1,
        opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
      })}
    >
      {busy ? <ActivityIndicator size="small" color={color} /> : icon ? <Icon name={icon} size={14} color={color} /> : null}
      {label ? <Text style={{ color, fontSize: fs(theme, compact ? "sm" : "base") }}>{label}</Text> : null}
    </Pressable>
  );
}

export function Chip({ theme, label, tone = "muted", icon }: { theme: Theme; label: string; tone?: Tone; icon?: string }) {
  const color = toneColor(theme, tone);
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: theme.colors.border,
      }}
    >
      {icon ? <Icon name={icon} size={11} color={color} /> : null}
      <Text style={{ color, fontSize: fs(theme, "sm") }}>{label}</Text>
    </View>
  );
}

export function Segmented<V extends string>({
  theme,
  options,
  value,
  onChange,
}: {
  theme: Theme;
  options: readonly { value: V; label: string }[];
  value: NoInfer<V>;
  onChange(value: NoInfer<V>): void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 6 }}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: active ? theme.colors.accent : theme.colors.border,
              backgroundColor: active ? theme.colors.accent : "transparent",
            }}
          >
            <Text
              style={{
                color: active ? theme.colors.accentForeground : theme.colors.foreground,
                fontSize: fs(theme, "sm"),
              }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function Field({ theme, label, children }: { theme: Theme; label: string; children: ReactNode }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: fs(theme, "sm") }}>{label}</Text>
      {children}
    </View>
  );
}

export function Input({
  theme,
  value,
  onChangeText,
  placeholder,
  multiline,
  onSubmitEditing,
}: {
  theme: Theme;
  value: string;
  onChangeText(text: string): void;
  placeholder?: string;
  multiline?: boolean;
  onSubmitEditing?(): void;
}) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={theme.colors.foregroundMuted}
      multiline={multiline}
      onSubmitEditing={onSubmitEditing}
      style={{
        color: theme.colors.foreground,
        backgroundColor: theme.colors.surface2,
        borderColor: theme.colors.border,
        borderWidth: 1,
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 6,
        fontSize: fs(theme, "base"),
        minHeight: multiline ? 120 : undefined,
        textAlignVertical: multiline ? "top" : "center",
      }}
    />
  );
}

export function Notice({ theme, text, tone = "muted" }: { theme: Theme; text: string; tone?: Tone }) {
  return (
    <Text selectable style={{ color: toneColor(theme, tone), fontSize: fs(theme, "base"), padding: 12 }}>
      {text}
    </Text>
  );
}

export function SectionTitle({ theme, children }: { theme: Theme; children: ReactNode }) {
  return (
    <Text style={{ color: theme.colors.foreground, fontSize: fs(theme, "lg"), fontWeight: "600" }}>{children}</Text>
  );
}

export function useRowStyles(theme: Theme, compact: boolean) {
  return useMemo(
    () => ({
      row: {
        paddingHorizontal: compact ? 12 : 16,
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
        gap: 4,
      },
      title: { color: theme.colors.foreground, fontSize: fs(theme, "base"), fontWeight: "500" as const },
      meta: { color: theme.colors.foregroundMuted, fontSize: fs(theme, "sm") },
      line: { flexDirection: "row" as const, alignItems: "center" as const, gap: 6, flexWrap: "wrap" as const },
    }),
    [theme, compact],
  );
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function relativeTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diff)) return "";
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return days < 60 ? `${days}d ago` : new Date(iso).toLocaleDateString();
}
