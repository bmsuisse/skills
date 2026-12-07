import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@bmsuisse/ui";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { healthOptions } from "@/lib/generated/@tanstack/react-query.gen";
import { useTranslate } from "@/lib/i18n";

export const Route = createFileRoute("/")({
    component: Home,
});

function Home() {
    const t = useTranslate();
    const { data, isLoading } = useQuery(healthOptions());

    return (
        <main className="mx-auto max-w-2xl p-8">
            <Card>
                <CardHeader>
                    <CardTitle>{t("HELLO")}</CardTitle>
                    <CardDescription>
                        {t("BACKEND")}: {isLoading ? "…" : (data?.status ?? t("UNREACHABLE"))}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Button>{t("GET_STARTED")}</Button>
                </CardContent>
            </Card>
        </main>
    );
}
