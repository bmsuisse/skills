import { useCallback } from "react";
import { create } from "zustand";
import de from "@/locales/de.json";
import en from "@/locales/en.json";
import fr from "@/locales/fr.json";
import it from "@/locales/it.json";

export type LngCode = "en" | "de" | "fr" | "it";

export const languages: { code: LngCode; name: string }[] = [
    { code: "en", name: "English" },
    { code: "de", name: "Deutsch" },
    { code: "fr", name: "Français" },
    { code: "it", name: "Italiano" },
];

const translations: Record<LngCode, Record<string, string>> = { en, de, fr, it };

function isLngCode(value: string | null | undefined): value is LngCode {
    return value === "en" || value === "de" || value === "fr" || value === "it";
}

function getInitialLng(): LngCode {
    const stored = localStorage.getItem("app_lng");
    if (isLngCode(stored)) return stored;
    for (const candidate of navigator.languages) {
        const base = candidate.split("-")[0];
        if (isLngCode(base)) return base;
    }
    return "en";
}

function applyLngToDocument(lng: LngCode): void {
    document.documentElement.lang = lng;
}

interface I18nState {
    lng: LngCode;
    setLanguage: (lng: LngCode) => void;
}

export const useI18nStore = create<I18nState>((set) => ({
    lng: getInitialLng(),
    setLanguage: (lng) => {
        localStorage.setItem("app_lng", lng);
        applyLngToDocument(lng);
        set({ lng });
    },
}));

applyLngToDocument(useI18nStore.getState().lng);

export function useTranslate(): (key: string, defaultValue?: string) => string {
    const lng = useI18nStore((s) => s.lng);
    // Stable identity per language: callers put `t` in useMemo/useCallback deps.
    return useCallback((key, defaultValue) => translations[lng][key] ?? defaultValue ?? key, [lng]);
}
