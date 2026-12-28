import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { FileText, Send, Coins, Crown, Sparkles, ArrowRight } from "lucide-react";
import { StatCard } from "@/components/StatCard";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { PLAN_LABELS } from "@/lib/constants";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: DashboardPage,
});

function DashboardPage() {
  const { t, i18n } = useTranslation("dashboard");
  const { user, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [firstTopic, setFirstTopic] = useState("");
  const [onboardingSkipped, setOnboardingSkipped] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    void import("@/lib/payments.functions")
      .then(({ enforcePlanExpiration }) => enforcePlanExpiration())
      .then((r) => { if (r.expired) void refreshProfile(); })
      .catch(() => undefined);
    try {
      setOnboardingSkipped(
        window.localStorage.getItem(`blogai-onboarding-skip:${user.id}`) === "1",
      );
    } catch {
      setOnboardingSkipped(false);
    }
  }, [user?.id]);

  const skipOnboarding = () => {
    setOnboardingSkipped(true);
    try {
      if (user?.id) window.localStorage.setItem(`blogai-onboarding-skip:${user.id}`, "1");
    } catch {
      // Preferência local opcional; o cartão some nesta sessão mesmo sem salvar.
    }
  };

  const startFirstArticle = () => {
    const tema = firstTopic.trim();
    navigate({ to: "/generate", search: tema ? { tema } : {} });
  };

  const { data: articles = [], isLoading: articlesLoading, isSuccess: articlesLoaded } = useQuery({
    queryKey: ["articles", user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("articles")
        .select("id, title, status, created_at, keyword")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
    enabled: !!user,
  });

  const total = articles.length;
  const showOnboarding = articlesLoaded && total === 0 && !onboardingSkipped;
  const onboardingSteps = t("onboarding.steps", { returnObjects: true }) as Array<{
    title: string;
    text: string;
  }>;
  const onboardingSuggestions = t("onboarding.suggestions", {
    returnObjects: true,
  }) as string[];
  const published = articles.filter((a) => a.status === "published").length;
  const isUnlimited = profile?.plan === "premium";
  const firstName = profile?.full_name?.split(" ")[0] ?? t("greetingFallback");
  const dateLocale = i18n.language === "en-US" ? "en-US" : "pt-BR";

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold md:text-3xl">{t("greeting", { name: firstName })}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t("stats.generated")} value={articlesLoading ? "…" : total} icon={FileText} accent="primary" />
        <StatCard label={t("stats.published")} value={articlesLoading ? "…" : published} icon={Send} accent="success" />
        <StatCard
          label={t("stats.credits")}
          value={!profile ? "…" : isUnlimited ? "∞" : profile.credits}
          icon={Coins}
          accent="warning"
        />
        <StatCard
          label={t("stats.plan")}
          value={profile ? PLAN_LABELS[profile.plan] : "…"}
          icon={Crown}
          accent="chart"
        />
      </div>

      {showOnboarding ? (
        <Card className="relative overflow-hidden bg-gradient-hero p-6 text-sidebar-foreground md:p-8">
          <div className="absolute inset-0 bg-gradient-glow" />
          <div className="relative space-y-5">
            <div className="space-y-2">
              <Badge className="bg-white/15 text-white hover:bg-white/15">
                {t("onboarding.badge")}
              </Badge>
              <h2 className="text-xl font-bold text-white md:text-2xl">
                {t("onboarding.title")}
              </h2>
              <p className="max-w-2xl text-sm text-white/70">{t("onboarding.subtitle")}</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {onboardingSteps.map((step, index) => (
                <div
                  key={step.title}
                  className="rounded-xl border border-white/15 bg-white/10 p-3 text-sm"
                >
                  <p className="mb-1 flex items-center gap-2 font-semibold text-white">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-xs font-bold text-white">
                      {index + 1}
                    </span>
                    {step.title}
                  </p>
                  <p className="text-white/70">{step.text}</p>
                </div>
              ))}
            </div>

            <div className="space-y-3">
              <label htmlFor="first-article-topic" className="text-xs font-bold tracking-wide text-white/80">
                {t("onboarding.topicLabel")}
              </label>
              <Input
                id="first-article-topic"
                value={firstTopic}
                maxLength={120}
                placeholder={t("onboarding.topicPlaceholder")}
                onChange={(event) => setFirstTopic(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") startFirstArticle();
                }}
                className="border-white/20 bg-white text-slate-900 placeholder:text-slate-400"
              />
              <div className="flex flex-wrap gap-2">
                {onboardingSuggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => setFirstTopic(suggestion)}
                    className="rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-xs text-white transition-colors hover:bg-white/20"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
              <Button
                type="button"
                size="lg"
                onClick={startFirstArticle}
                className="w-full bg-emerald-500 font-bold text-white hover:bg-emerald-600"
              >
                <Sparkles className="h-4 w-4" /> {t("onboarding.cta")}
              </Button>
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <span className="text-white/70">{t("onboarding.credits")}</span>
                <button
                  type="button"
                  onClick={skipOnboarding}
                  className="text-white/70 underline underline-offset-4 hover:text-white"
                >
                  {t("onboarding.skip")}
                </button>
              </div>
            </div>
          </div>
        </Card>
      ) : (
      <Card className="relative overflow-hidden bg-gradient-hero p-6 text-sidebar-foreground md:p-8">
        <div className="absolute inset-0 bg-gradient-glow" />
        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="max-w-lg space-y-2">
            <Badge className="bg-primary/20 text-primary hover:bg-primary/20">
              <Sparkles className="mr-1 h-3 w-3" /> {t("hero.badge")}
            </Badge>
            <h2 className="text-xl font-bold text-white md:text-2xl">{t("hero.title")}</h2>
            <p className="text-sm text-white/70">{t("hero.subtitle")}</p>
          </div>
          <Button asChild variant="hero" size="lg">
            <Link to="/generate">
              {t("hero.cta")} <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </Card>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t("recent.title")}</h2>
          <Button asChild variant="ghost" size="sm">
            <Link to="/library">{t("recent.viewAll")}</Link>
          </Button>
        </div>
        {articlesLoading ? (
          <Card className="p-10 text-center text-sm text-muted-foreground">…</Card>
        ) : articles.length === 0 ? (
          <Card className="flex flex-col items-center gap-3 p-10 text-center">
            <FileText className="h-10 w-10 text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">{t("recent.emptyText")}</p>
            <Button asChild variant="hero">
              <Link to="/generate">{t("recent.emptyCta")}</Link>
            </Button>
          </Card>
        ) : (
          <div className="space-y-2">
            {articles.slice(0, 5).map((a) => (
              <Link key={a.id} to="/library/$id" params={{ id: a.id }} search={{ edit: false }}>
                <Card className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-muted/50">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{a.title || a.keyword}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(a.created_at).toLocaleDateString(dateLocale)}
                    </p>
                  </div>
                  <Badge variant={a.status === "published" ? "default" : "secondary"}>
                    {a.status === "published"
                      ? t("recent.statusPublished")
                      : t("recent.statusDraft")}
                  </Badge>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
