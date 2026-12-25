"use client";

import Link from "next/link";
import type { FormEvent } from "react";
import {
  useEffect,
  useMemo,
  useState,
} from "react";
import type { AppRecord, AppSpec } from "@/lib/app-spec";
import { authClient } from "@/lib/auth-client";
import { AppRenderer, type SavedRecord } from "@/components/AppRenderer";
import { ProjectDocuments } from "@/components/ProjectDocuments";
import { BrandMark } from "@/components/BrandMark";
import {
  localized,
  PreferenceControls,
  useAppPreferences,
} from "@/components/AppPreferences";

type Project = {
  id: string;
  name: string;
  version: number;
  spec: AppSpec;
  records: SavedRecord[];
  versionHistory?: Array<{
    version: number;
    title: string;
    createdAt: string;
  }>;
};

type ProjectSummary = Pick<Project, "id" | "name">;
type RefinementPreview = {
  spec: AppSpec;
  expectedVersion: number;
  compatible: boolean;
  problems: string[];
};

const examples = {
  en: [
    "A CRM for tracking customer renewals and at-risk accounts",
    "An inventory tracker for a small creative studio",
    "A lightweight hiring pipeline for a growing team",
  ],
  ar: [
    "أنشئ أداة لمتابعة تجديدات العملاء والحسابات المعرضة للخطر",
    "أنشئ سجلًا لمخزون استوديو إبداعي صغير",
    "أنشئ مسارًا مبسطًا لتوظيف فريق متنامٍ",
  ],
};
const guestDemoProjectId = "60b2407e-7817-475e-82cb-77b6a928414c";

const copy = {
  en: {
    workspace: "WORKSPACE",
    newApp: "New app",
    projects: "Your projects",
    demo: "Guest demo",
    title: "Good work deserves better tools.",
    subtitle:
      "Turn the messy, repetitive work into a tool your team can call its own. Start with a thought; shape it into something real.",
    placeholder: "I need a tool for…",
    generate: "Build my app",
    hint: "Be specific about the people, information, and decisions you need to track.",
    private: "Your data stays yours",
    privateDetail: "Private by default. No generated code or SQL.",
    demoLabel: "A LIVING EXAMPLE",
    demoTitle: "Meet the renewal radar",
    demoDescription:
      "A real, ready-to-explore workspace. See the records, ask a question, and get a feel for what you could make.",
    demoButton: "Explore the demo",
    signIn: "Sign in",
    account: "Create account",
    viewOnly: "Guest demo · view only",
    loading: "Loading your saved demo…",
    demoFailed: "Guest demo unavailable",
    setupDemo: "Set up the database and run npm run db:seed to enable it.",
    generationBusy: "Shaping a typed app specification…",
    loginPrompt: "Sign in or create an account to generate and save your app.",
    buildFailed: "The app could not be generated.",
    quickstart: "FROM IDEA TO IN USE",
    introLabel: "A STUDIO FOR YOUR NEXT BIG LITTLE IDEA",
    steps: ["Describe", "Validate", "Use"],
    footer: "Built by",
    workspaceLabel: "Workspace",
    projectPrompt: "Describe the change you want",
    projectDescription: "Built from a validated spec. Your saved records stay private.",
    newProject: "New app",
    refineLabel: "APP REFINEMENT",
    refineTitle: "Improve this app",
    refineDescription: "Preview an AI-proposed change. Nothing is saved until you confirm a compatible version.",
    refinePlaceholder: "Add a notes field and explain how records should be reviewed…",
    previewChange: "Preview change",
    preparingPreview: "Preparing preview…",
    compatible: "COMPATIBILITY CHECK PASSED",
    incompatible: "SAVED DATA WOULD BE INCOMPATIBLE",
    discardPreview: "Discard preview",
    versionHistory: "Version history",
    saveVersion: "Save as version",
    appVersion: "YOUR APP · VERSION",
    about: "About",
    approvals: "Approvals",
    mcpSettings: "MCP settings",
    audit: "Audit log",
    tryLabel: "TRY",
    describeTool: "Describe the internal tool you want to create",
    personalAccount: "Personal account",
    guestWorkspace: "Guest workspace",
    signOut: "Sign out",
    builtDescription: "A safer way to build the tools you need.",
    fieldRequired: "required",
    fieldOptional: "optional",
  },
  ar: {
    workspace: "مساحة العمل",
    newApp: "تطبيق جديد",
    projects: "مشاريعك",
    demo: "التجربة",
    title: "العمل الجيد يستحق أدوات أفضل.",
    subtitle:
      "حوّل العمل المتكرر إلى أداة يملكها فريقك. ابدأ بفكرة وشكّل منها شيئًا حقيقيًا.",
    placeholder: "أحتاج إلى أداة لـ...",
    generate: "أنشئ تطبيقي",
    hint: "حدد الأشخاص والمعلومات والقرارات التي تريد تتبعها.",
    private: "بياناتك ملكك",
    privateDetail: "خاص افتراضيًا. لا كود أو SQL مولد.",
    demoLabel: "مثال حي",
    demoTitle: "تعرّف على لوحة التجديدات",
    demoDescription:
      "مساحة عمل جاهزة للاستكشاف. اطّلع على السجلات وجرّب السؤال واكتشف ما يمكنك إنشاؤه.",
    demoButton: "استكشف العرض",
    signIn: "تسجيل الدخول",
    account: "إنشاء حساب",
    viewOnly: "عرض تجريبي · للقراءة فقط",
    loading: "جارٍ تحميل العرض المحفوظ...",
    demoFailed: "العرض غير متاح",
    setupDemo: "جهز قاعدة البيانات وشغّل npm run db:seed لتفعيله.",
    generationBusy: "جارٍ إنشاء مواصفات التطبيق والتحقق منها...",
    loginPrompt: "سجل الدخول لإنشاء تطبيقك وحفظه.",
    buildFailed: "تعذر إنشاء التطبيق.",
    quickstart: "من الفكرة إلى الاستخدام",
    introLabel: "مساحة لصناعة فكرتك القادمة",
    steps: ["صِف", "تحقق", "استخدم"],
    footer: "أنشئ بواسطة",
    workspaceLabel: "مساحة العمل",
    projectPrompt: "صِف التغيير الذي تريده",
    projectDescription: "بُني من مواصفات معتمدة. سجلاتك المحفوظة خاصة.",
    newProject: "تطبيق جديد",
    refineLabel: "تحسين التطبيق",
    refineTitle: "طوّر هذا التطبيق",
    refineDescription: "عاين تغييرًا يقترحه الذكاء الاصطناعي. لن يُحفظ شيء حتى تؤكد إصدارًا متوافقًا.",
    refinePlaceholder: "أضف حقل ملاحظات واشرح كيف ينبغي مراجعة السجلات…",
    previewChange: "معاينة التغيير",
    preparingPreview: "جارٍ إعداد المعاينة…",
    compatible: "اجتاز فحص التوافق",
    incompatible: "البيانات المحفوظة غير متوافقة",
    discardPreview: "تجاهل المعاينة",
    versionHistory: "سجل الإصدارات",
    saveVersion: "حفظ كإصدار",
    appVersion: "تطبيقك · الإصدار",
    about: "عن التطبيق",
    approvals: "الموافقات",
    mcpSettings: "إعدادات MCP",
    audit: "سجل التدقيق",
    tryLabel: "جرّب",
    describeTool: "صِف الأداة الداخلية التي تريد إنشاءها",
    personalAccount: "حساب شخصي",
    guestWorkspace: "مساحة عمل الضيف",
    signOut: "تسجيل الخروج",
    builtDescription: "مساحة لصناعة الأدوات التي تحتاجها بأمان.",
    fieldRequired: "مطلوب",
    fieldOptional: "اختياري",
  },
} as const;

export function StudioWorkspace() {
  const { data: session } = authClient.useSession();
  const { language } = useAppPreferences();
  const [prompt, setPrompt] = useState("");
  const [project, setProject] = useState<Project | null>(null);
  const [demoProject, setDemoProject] = useState<Project | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loadingDemo, setLoadingDemo] = useState(true);
  const [demoError, setDemoError] = useState("");
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refinementPrompt, setRefinementPrompt] = useState("");
  const [refinementPreview, setRefinementPreview] =
    useState<RefinementPreview | null>(null);
  const [refining, setRefining] = useState(false);
  const [message, setMessage] = useState("");
  const t = copy[language];
  const l = (english: string, arabic: string) =>
    localized(language, english, arabic);
  const currentExamples = examples[language];

  const firstName = useMemo(() => {
    const name = session?.user.name?.trim();
    return name ? name.split(/\s+/)[0] : "";
  }, [session?.user.name]);

  useEffect(() => {
    let cancelled = false;

    async function loadDemo() {
      try {
        const response = await fetch("/api/demo", { cache: "no-store" });
        const body = (await response.json()) as {
          error?: string;
          id?: string;
          name?: string;
          spec?: AppSpec;
          records?: SavedRecord[];
        };

        if (!response.ok || !body.id || !body.spec || !body.records) {
          throw new Error(body.error ?? t.demoFailed);
        }
        if (!cancelled) {
          setDemoProject({
            id: body.id,
            name: body.name ?? body.spec.title,
            spec: body.spec,
            version: 1,
            records: body.records,
          });
          setDemoError("");
        }
      } catch (error) {
        if (!cancelled) {
          setDemoError(
            error instanceof Error ? error.message : t.demoFailed,
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingDemo(false);
        }
      }
    }

    void loadDemo();
    return () => {
      cancelled = true;
    };
  }, [t.demoFailed]);

  useEffect(() => {
    if (!session) {
      return;
    }
    let cancelled = false;

    async function loadProjects() {
      const response = await fetch("/api/projects", { cache: "no-store" });
      if (!response.ok) {
        return;
      }
      const body = (await response.json()) as { projects: ProjectSummary[] };
      if (!cancelled) {
        setProjects(body.projects);
      }
    }

    void loadProjects();
    return () => {
      cancelled = true;
    };
  }, [session]);

  const visibleProjects = session ? projects : [];

  async function generateApp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setGenerating(true);

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      const body = (await response.json()) as {
        error?: string;
        project?: {
          id: string;
          name: string;
          version: number;
          spec: AppSpec;
        };
      };

      if (!response.ok || !body.project) {
        setMessage(
          response.status === 401
            ? t.loginPrompt
            : body.error ?? t.buildFailed,
        );
        return;
      }

      const created: Project = { ...body.project, records: [] };
      setProject(created);
      setProjects((current) => [
        { id: created.id, name: created.name },
        ...current,
      ]);
      setPrompt("");
    } catch {
      setMessage(t.buildFailed);
    } finally {
      setGenerating(false);
    }
  }

  async function saveRecord(data: AppRecord) {
    if (!project || project.id === guestDemoProjectId) {
      throw new Error(t.loginPrompt);
    }
    setSaving(true);
    try {
      const response = await fetch(
        `/api/projects/${project.id}/records`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(data),
        },
      );
      const body = (await response.json()) as {
        error?: string;
        record?: SavedRecord;
      };
      if (!response.ok || !body.record) {
        throw new Error(body.error ?? "The record could not be saved.");
      }
      setProject((current) =>
        current
          ? { ...current, records: [body.record!, ...current.records] }
          : current,
      );
    } finally {
      setSaving(false);
    }
  }

  async function updateRecord(recordId: string, data: AppRecord) {
    if (!project) {
      throw new Error("Open an app before editing records.");
    }
    setSaving(true);
    try {
      const response = await fetch(
        `/api/projects/${project.id}/records/${recordId}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(data),
        },
      );
      const body = (await response.json()) as {
        error?: string;
        record?: SavedRecord;
      };
      if (!response.ok || !body.record) {
        throw new Error(body.error ?? "The record could not be updated.");
      }
      setProject((current) =>
        current
          ? {
              ...current,
              records: current.records.map((record) =>
                record.id === recordId ? body.record! : record,
              ),
            }
          : current,
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteRecord(recordId: string) {
    if (!project) {
      throw new Error("Open an app before deleting records.");
    }
    setSaving(true);
    try {
      const response = await fetch(
        `/api/projects/${project.id}/records/${recordId}`,
        {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ confirm: true }),
        },
      );
      if (!response.ok) {
        const body = (await response.json()) as { error?: string };
        throw new Error(body.error ?? "The record could not be deleted.");
      }
      setProject((current) =>
        current
          ? {
              ...current,
              records: current.records.filter((record) => record.id !== recordId),
            }
          : current,
      );
    } finally {
      setSaving(false);
    }
  }

  async function previewRefinement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!project) {
      return;
    }
    setRefining(true);
    setMessage("");
    setRefinementPreview(null);
    try {
      const response = await fetch(`/api/projects/${project.id}/refine`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt: refinementPrompt }),
      });
      const body = (await response.json()) as RefinementPreview & {
        error?: string;
      };
      if (!response.ok || !body.spec) {
        throw new Error(body.error ?? "The app could not be refined.");
      }
      setRefinementPreview(body);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "The app could not be refined.",
      );
    } finally {
      setRefining(false);
    }
  }

  async function saveRefinement() {
    if (!project || !refinementPreview?.compatible) {
      return;
    }
    if (!window.confirm("Save this preview as a new immutable app version?")) {
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`/api/projects/${project.id}/refine`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          spec: refinementPreview.spec,
          expectedVersion: refinementPreview.expectedVersion,
        }),
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(body.error ?? "The new version could not be saved.");
      }
      setRefinementPreview(null);
      setRefinementPrompt("");
      await loadSavedProject(project.id);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "The new version could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  }

  function openProject(nextProject: Project) {
    setProject(nextProject);
    setDemoError("");
  }

  async function loadSavedProject(projectId: string) {
    const response = await fetch(`/api/projects/${projectId}/records`, {
      cache: "no-store",
    });
    const body = (await response.json()) as {
      error?: string;
      project?: Project;
    };
    if (!response.ok || !body.project) {
      setMessage(body.error ?? "This project could not be opened.");
      return;
    }
    setProject(body.project);
  }

  return (
    <main
      className="studio-shell"
      id="main-content"
      tabIndex={-1}
      translate="no"
    >
      <aside className="sidebar">
        <Link className="brand" href="/" aria-label="AI Studio home">
          <BrandMark />
          <span>
            <strong>AI Studio</strong>
            <small>{l("APP BUILDER", "منشئ التطبيقات")}</small>
          </span>
        </Link>
        <nav
          aria-label={l("Workspace navigation", "التنقل في مساحة العمل")}
          className="sidebar-section"
        >
          <p className="sidebar-label">{t.workspace}</p>
          <button className="sidebar-link active" onClick={() => setProject(null)} type="button">
            <span className="sidebar-icon" aria-hidden="true">✳</span>
            {t.newApp}
            <span className="sidebar-shortcut">⌘ K</span>
          </button>
          <p className="sidebar-label project-label">{t.projects}</p>
          {visibleProjects.map((item) => (
            <button
              className={`project-link${project?.id === item.id ? " selected" : ""}`}
              key={item.id}
              onClick={() => void loadSavedProject(item.id)}
              type="button"
            >
              <span className="project-dot" />
              <span className="project-name">{item.name}</span>
            </button>
          ))}
          <button
            className="project-link demo-link"
            onClick={() => {
                if (demoProject) {
                  openProject(demoProject);
                return;
              }
              setLoadingDemo(true);
              void fetch("/api/demo", { cache: "no-store" })
                .then(async (response) => {
                  const body = (await response.json()) as {
                    id?: string;
                    name?: string;
                    spec?: AppSpec;
                    records?: SavedRecord[];
                    error?: string;
                  };
                  if (!response.ok || !body.id || !body.spec || !body.records) {
                    throw new Error(body.error ?? t.demoFailed);
                  }
                  const seededProject = {
                    id: body.id,
                    name: body.name ?? body.spec.title,
                    spec: body.spec,
                    version: 1,
                    records: body.records,
                  };
                  setDemoProject(seededProject);
                  setProject(seededProject);
                  setDemoError("");
                })
                .catch((error: unknown) => {
                  setDemoError(
                    error instanceof Error ? error.message : t.demoFailed,
                  );
                })
                .finally(() => setLoadingDemo(false));
            }}
            type="button"
          >
            <span className="project-dot demo-dot" />
            {t.demo}
          </button>
          <Link className="project-link" href="/approvals">
            <span className="project-dot approval-dot" />
            {t.approvals}
          </Link>
          <Link className="project-link" href="/settings">
            <span className="project-dot settings-dot" />
            {t.mcpSettings}
          </Link>
          <Link className="project-link" href="/audit">
            <span className="project-dot audit-dot" />
            {t.audit}
          </Link>
        </nav>

        <div className="sidebar-bottom">
          <div className="privacy-card">
            <span className="privacy-icon" aria-hidden="true">◉</span>
            <div>
              <strong>{t.private}</strong>
              <p>{t.privateDetail}</p>
            </div>
          </div>
          <div className="profile-row">
            <span className="profile-avatar">
              {firstName ? firstName.slice(0, 1).toUpperCase() : "G"}
            </span>
            <div className="profile-copy">
              <strong>{firstName || t.guestWorkspace}</strong>
              <small>{session ? t.personalAccount : t.viewOnly}</small>
            </div>
            {session ? (
              <button
                aria-label={t.signOut}
                className="profile-action"
                onClick={() => void authClient.signOut()}
                type="button"
              >
                ↗
              </button>
            ) : (
              <Link className="profile-action" href="/login" aria-label={t.signIn}>
                ↗
              </Link>
            )}
          </div>
        </div>
      </aside>

      <div className="main-panel">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>AI STUDIO</span>
            <span className="breadcrumb-slash">/</span>
            <strong>{project?.name ?? t.newApp}</strong>
          </div>
          <div className="topbar-actions">
            <PreferenceControls />
            {session ? (
              <span className="signed-in-pill">
                <span className="signed-in-dot" />
                {firstName}
              </span>
            ) : (
              <Link className="button button-outline topbar-signin" href="/login">
                {t.signIn}
              </Link>
            )}
          </div>
        </header>

        <div className="page-content">
          {!project && (
            <section className="welcome-section">
              <div className="welcome-copy">
                <span className="welcome-kicker">
                  <span className="welcome-spark" aria-hidden="true">✳</span>
                  {t.introLabel}
                </span>
                <h1>{t.title}</h1>
                <p>{t.subtitle}</p>
              </div>

              <form className="prompt-card" onSubmit={generateApp}>
                <label className="sr-only" htmlFor="app-prompt">
                  {t.describeTool}
                </label>
                <textarea
                  id="app-prompt"
                  maxLength={1200}
                  onChange={(event) => setPrompt(event.target.value)}
                  placeholder={t.placeholder}
                  value={prompt}
                />
                <div className="prompt-footer">
                  <div className="prompt-helper">
                    <span className="prompt-orb" aria-hidden="true">✳</span>
                    <span>{t.hint}</span>
                  </div>
                  <button
                    className="button button-primary"
                    disabled={generating || prompt.trim().length < 12}
                    type="submit"
                  >
                    {generating ? t.generationBusy : t.generate}
                    {!generating && <span aria-hidden="true">↗</span>}
                  </button>
                </div>
                {generating && (
                  <div className="generation-progress" role="status">
                    <span className="loading-spinner" />
                    <span>{t.generationBusy}</span>
                  </div>
                )}
                {message && (
                  <p className="workspace-message" role="alert">
                    {message}
                    {message === t.loginPrompt && (
                      <> <Link href="/login">{t.account}</Link></>
                    )}
                  </p>
                )}
              </form>

              <div className="example-row">
                <span>{t.tryLabel}</span>
                {currentExamples.map((example) => (
                  <button
                    className="example-chip"
                    key={example}
                    onClick={() => setPrompt(example)}
                    type="button"
                  >
                    {example}
                  </button>
                ))}
              </div>

              <div className="demo-callout">
                <div className="demo-callout-visual" aria-hidden="true">
                  <div className="demo-mini-window">
                    <span /><span /><span />
                    <div className="demo-mini-bars"><i /><i /><i /></div>
                  </div>
                  <span className="demo-spark">✳</span>
                </div>
                <div className="demo-callout-copy">
                  <span className="eyebrow">{t.demoLabel}</span>
                  <h2>{t.demoTitle}</h2>
                  <p>{t.demoDescription}</p>
                </div>
                <button
                  className="button button-outline demo-button"
                  onClick={() => {
                      if (demoProject) {
                        openProject(demoProject);
                        return;
                      }
                      document.getElementById("demo-preview")?.scrollIntoView({
                        behavior: "smooth",
                        block: "start",
                      });
                  }}
                  type="button"
                >
                  {t.demoButton} <span aria-hidden="true">↗</span>
                </button>
              </div>
              <div id="demo-preview" className="demo-preview-section">
                {loadingDemo ? (
                  <div className="demo-state" role="status">
                    <span className="loading-spinner" /> {t.loading}
                  </div>
                ) : demoError ? (
                  <div className="demo-state demo-state-error" role="alert">
                    <strong>{t.demoFailed}</strong>
                    <span>{demoError.includes("db:seed") ? t.setupDemo : demoError}</span>
                  </div>
                ) : demoProject ? (
                  <AppRenderer
                    spec={demoProject.spec}
                    records={demoProject.records}
                    readOnly
                    saving={false}
                    onSave={saveRecord}
                  />
                ) : (
                  <div className="demo-state">
                    <span className="loading-spinner" /> {t.loading}
                  </div>
                )}
              </div>

              <div className="how-it-works">
                <span className="eyebrow">{t.quickstart}</span>
                <div className="how-steps">
                  {t.steps.map((step, index) => (
                    <div className="how-step" key={step}>
                      <span>0{index + 1}</span>
                      <strong>{step}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
          {project && (
            <section className="project-view">
              <div className="project-view-heading">
                <div>
                  <span className="eyebrow">{t.appVersion} {project.version}</span>
                  <h1>{project.name}</h1>
                  <p>{t.projectDescription}</p>
                </div>
                <button
                  className="button button-outline"
                  onClick={() => setProject(null)}
                  type="button"
                >
                  + {t.newProject}
                </button>
              </div>
              {project.id !== guestDemoProjectId && (
                <section className="refinement-panel" aria-labelledby="refine-heading">
                  <div className="settings-section-heading">
                    <span className="settings-icon" aria-hidden="true">✳</span>
                    <div>
                      <p className="eyebrow">{t.refineLabel}</p>
                      <h2 id="refine-heading">{t.refineTitle}</h2>
                    </div>
                  </div>
                  <p>{t.refineDescription}</p>
                  <form className="assistant-question-form" onSubmit={previewRefinement}>
                    <label className="sr-only" htmlFor="refinement-prompt">
                      {t.projectPrompt}
                    </label>
                    <textarea
                      id="refinement-prompt"
                      maxLength={1200}
                      minLength={8}
                      onChange={(event) => setRefinementPrompt(event.target.value)}
                      placeholder={t.refinePlaceholder}
                      value={refinementPrompt}
                    />
                    <button
                      className="button button-primary"
                      disabled={refining || refinementPrompt.trim().length < 8}
                      type="submit"
                    >
                      {refining ? t.preparingPreview : t.previewChange}
                    </button>
                  </form>
                  {refinementPreview && (
                    <div className="refinement-preview">
                      <p className="eyebrow">
                        {refinementPreview.compatible
                          ? t.compatible
                          : t.incompatible}
                      </p>
                      <h3>{refinementPreview.spec.title}</h3>
                      <p>{refinementPreview.spec.description}</p>
                      <ul>
                        {refinementPreview.spec.collection.fields.map((field) => (
                          <li key={field.key}>
                            <strong>{field.label}</strong> · {field.type}
                            {field.required ? ` · ${t.fieldRequired}` : ` · ${t.fieldOptional}`}
                          </li>
                        ))}
                      </ul>
                      {refinementPreview.problems.length > 0 && (
                        <ul className="form-error" role="alert">
                          {refinementPreview.problems.map((problem) => (
                            <li key={problem}>{problem}</li>
                          ))}
                        </ul>
                      )}
                      <div className="record-actions">
                        <button
                          className="button button-outline"
                          onClick={() => setRefinementPreview(null)}
                          type="button"
                        >
                          {t.discardPreview}
                        </button>
                        <button
                          className="button button-primary"
                          disabled={!refinementPreview.compatible || saving}
                          onClick={() => void saveRefinement()}
                          type="button"
                        >
                          {t.saveVersion} {project.version + 1}
                        </button>
                      </div>
                    </div>
                  )}
                  {message && <p className="form-error" role="alert">{message}</p>}
                  <div className="version-history">
                    <h3>{t.versionHistory}</h3>
                    <ol>
                      {(project.versionHistory ?? [{
                        version: project.version,
                        title: project.spec.title,
                        createdAt: "",
                      }]).map((version) => (
                        <li key={version.version}>
                          <strong>v{version.version}</strong>
                          <span>{version.title}</span>
                          {version.createdAt && (
                            <time dateTime={version.createdAt}>
                              {new Intl.DateTimeFormat("en-US", {
                                dateStyle: "medium",
                                timeStyle: "short",
                                timeZone: "UTC",
                              }).format(new Date(version.createdAt))}
                            </time>
                          )}
                        </li>
                      ))}
                    </ol>
                  </div>
                </section>
              )}
              <AppRenderer
                spec={project.spec}
                records={project.records}
                version={project.version}
                projectId={project.id === guestDemoProjectId ? undefined : project.id}
                readOnly={project.id === guestDemoProjectId}
                saving={saving}
                onSave={async (data) => {
                  await saveRecord(data);
                  const response = await fetch(
                    `/api/projects/${project.id}/records`,
                    { cache: "no-store" },
                  );
                  const body = (await response.json()) as {
                    project?: Project;
                  };
                  if (body.project) {
                    setProject(body.project);
                  }
                }}
                onUpdate={updateRecord}
                onDelete={deleteRecord}
              />
              {project.id !== guestDemoProjectId && (
                <ProjectDocuments projectId={project.id} />
              )}
            </section>
          )}
          <footer className="studio-footer">
            <span>AI Studio · {t.builtDescription}</span>
            <Link href="/about">{t.about}</Link>
            <Link href="/approvals">{t.approvals}</Link>
            <Link href="/settings">{t.mcpSettings}</Link>
            <Link href="/audit">{t.audit}</Link>
            <span>
              {t.footer}{" "}
              <a
                href="https://github.com/IbrahimAhmed94i"
                rel="noreferrer"
                target="_blank"
              >
                Ibrahim Ahmed Ibrahim Eissa
              </a>
            </span>
          </footer>
        </div>
      </div>
    </main>
  );
}

