"use client";

import Link from "next/link";
import type { FormEvent } from "react";
import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { AppRecord, AppSpec } from "@/lib/app-spec";
import { authClient } from "@/lib/auth-client";
import { AppRenderer, type SavedRecord } from "@/components/AppRenderer";
import { ProjectDocuments } from "@/components/ProjectDocuments";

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

const examples = [
  "A CRM for tracking customer renewals and at-risk accounts",
  "An inventory tracker for a small creative studio",
  "A lightweight hiring pipeline for a growing team",
];

const copy = {
  en: {
    workspace: "WORKSPACE",
    newApp: "New app",
    projects: "Your projects",
    demo: "Guest demo",
    title: "A useful tool, built from a sentence.",
    subtitle:
      "Describe the busywork your team wants to leave behind. AI Studio turns it into a structured app you can actually use.",
    placeholder: "I need a tool for…",
    generate: "Build my app",
    hint: "Be specific about the people, information, and decisions you need to track.",
    private: "Your data stays yours",
    privateDetail: "Private by default. No generated code or SQL.",
    demoLabel: "SEE IT IN ACTION",
    demoTitle: "Start with the renewal radar",
    demoDescription:
      "Explore a real seeded workspace. Try the table, inspect the app structure, and see how your own tool will feel.",
    demoButton: "Open the guest demo",
    signIn: "Sign in",
    account: "Create account",
    viewOnly: "Guest demo · view only",
    loading: "Loading your saved demo…",
    demoFailed: "Guest demo unavailable",
    setupDemo: "Set up the database and run npm run db:seed to enable it.",
    generationBusy: "Shaping a typed app specification…",
    loginPrompt: "Sign in or create an account to generate and save your app.",
    buildFailed: "The app could not be generated.",
    quickstart: "HOW IT WORKS",
    steps: ["Describe", "Validate", "Use"],
    footer: "Built by",
  },
  ar: {
    workspace: "مساحة العمل",
    newApp: "تطبيق جديد",
    projects: "مشاريعك",
    demo: "التجربة",
    title: "أداة مفيدة، تبدأ بجملة.",
    subtitle:
      "صف المهام المتكررة التي يريد فريقك التخلص منها. يحولها AI Studio إلى تطبيق منظم يمكنك استخدامه.",
    placeholder: "أحتاج إلى أداة لـ...",
    generate: "أنشئ تطبيقي",
    hint: "حدد الأشخاص والمعلومات والقرارات التي تريد تتبعها.",
    private: "بياناتك ملكك",
    privateDetail: "خاص افتراضيًا. لا كود أو SQL مولد.",
    demoLabel: "اكتشف التجربة",
    demoTitle: "ابدأ بلوحة التجديدات",
    demoDescription:
      "استكشف مساحة عمل تجريبية حقيقية. جرّب الجدول وتعرّف على بنية التطبيق.",
    demoButton: "افتح العرض التجريبي",
    signIn: "تسجيل الدخول",
    account: "إنشاء حساب",
    viewOnly: "عرض تجريبي · للقراءة فقط",
    loading: "جارٍ تحميل العرض المحفوظ...",
    demoFailed: "العرض غير متاح",
    setupDemo: "جهز قاعدة البيانات وشغّل npm run db:seed لتفعيله.",
    generationBusy: "جارٍ إنشاء مواصفات التطبيق والتحقق منها...",
    loginPrompt: "سجل الدخول لإنشاء تطبيقك وحفظه.",
    buildFailed: "تعذر إنشاء التطبيق.",
    quickstart: "كيف يعمل",
    steps: ["صِف", "تحقق", "استخدم"],
    footer: "أنشئ بواسطة",
  },
} as const;

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
    </span>
  );
}

function ThemeToggle({
  theme,
  onToggle,
}: {
  theme: "light" | "dark";
  onToggle: () => void;
}) {
  return (
    <button
      aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
      className="icon-button"
      onClick={onToggle}
      type="button"
    >
      {theme === "light" ? "☾" : "☼"}
    </button>
  );
}

export function StudioWorkspace() {
  const { data: session } = authClient.useSession();
  const theme = useSyncExternalStore(
    (callback) => {
      window.addEventListener("ai-studio-theme-change", callback);
      return () => window.removeEventListener("ai-studio-theme-change", callback);
    },
    (): "light" | "dark" =>
      window.localStorage.getItem("ai-studio-theme") === "dark"
        ? "dark"
        : "light",
    (): "light" | "dark" => "light",
  );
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
  const [language, setLanguage] = useState<"en" | "ar">("en");
  const t = copy[language];

  const firstName = useMemo(() => {
    const name = session?.user.name?.trim();
    return name ? name.split(/\s+/)[0] : "";
  }, [session?.user.name]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  }, [language, theme]);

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

  function switchTheme() {
    window.localStorage.setItem(
      "ai-studio-theme",
      theme === "light" ? "dark" : "light",
    );
    window.dispatchEvent(new Event("ai-studio-theme-change"));
  }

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
    if (!project || project.id === "60b2407e-7817-475e-82cb-77b6a928414c") {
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
    <main className="studio-shell" translate="no">
      <aside className="sidebar">
        <Link className="brand" href="/" aria-label="AI Studio home">
          <BrandMark />
          <span>
            <strong>AI Studio</strong>
            <small>APP BUILDER</small>
          </span>
        </Link>
        <div className="sidebar-section">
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
            Approvals
          </Link>
          <Link className="project-link" href="/settings">
            <span className="project-dot settings-dot" />
            MCP settings
          </Link>
          <Link className="project-link" href="/audit">
            <span className="project-dot audit-dot" />
            Audit log
          </Link>
        </div>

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
              <strong>{firstName || "Guest workspace"}</strong>
              <small>{session ? "Personal account" : t.viewOnly}</small>
            </div>
            {session ? (
              <button
                aria-label="Sign out"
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
            <button
              className="language-toggle"
              onClick={() => setLanguage((current) => current === "en" ? "ar" : "en")}
              type="button"
            >
              {language === "en" ? "عربي" : "EN"}
            </button>
            <ThemeToggle theme={theme} onToggle={switchTheme} />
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
                  {t.quickstart}
                </span>
                <h1>{t.title}</h1>
                <p>{t.subtitle}</p>
              </div>

              <form className="prompt-card" onSubmit={generateApp}>
                <label className="sr-only" htmlFor="app-prompt">
                  Describe the internal tool you want to create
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
                <span>TRY</span>
                {examples.map((example) => (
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
                  <span className="eyebrow">YOUR APP · VERSION {project.version}</span>
                  <h1>{project.name}</h1>
                  <p>Built from a validated spec. Your saved records stay private.</p>
                </div>
                <button
                  className="button button-outline"
                  onClick={() => setProject(null)}
                  type="button"
                >
                  + New app
                </button>
              </div>
              {project.id !== "60b2407e-7817-475e-82cb-77b6a928414c" && (
                <section className="refinement-panel" aria-labelledby="refine-heading">
                  <div className="settings-section-heading">
                    <span className="settings-icon" aria-hidden="true">✳</span>
                    <div>
                      <p className="eyebrow">APP REFINEMENT</p>
                      <h2 id="refine-heading">Improve this app</h2>
                    </div>
                  </div>
                  <p>Preview an AI-proposed change. Nothing is saved until you confirm a compatible version.</p>
                  <form className="assistant-question-form" onSubmit={previewRefinement}>
                    <label className="sr-only" htmlFor="refinement-prompt">
                      Describe the change you want
                    </label>
                    <textarea
                      id="refinement-prompt"
                      maxLength={1200}
                      minLength={8}
                      onChange={(event) => setRefinementPrompt(event.target.value)}
                      placeholder="Add a notes field and explain how records should be reviewed…"
                      value={refinementPrompt}
                    />
                    <button
                      className="button button-primary"
                      disabled={refining || refinementPrompt.trim().length < 8}
                      type="submit"
                    >
                      {refining ? "Preparing preview…" : "Preview change"}
                    </button>
                  </form>
                  {refinementPreview && (
                    <div className="refinement-preview">
                      <p className="eyebrow">
                        {refinementPreview.compatible
                          ? "COMPATIBILITY CHECK PASSED"
                          : "SAVED DATA WOULD BE INCOMPATIBLE"}
                      </p>
                      <h3>{refinementPreview.spec.title}</h3>
                      <p>{refinementPreview.spec.description}</p>
                      <ul>
                        {refinementPreview.spec.collection.fields.map((field) => (
                          <li key={field.key}>
                            <strong>{field.label}</strong> · {field.type}
                            {field.required ? " · required" : " · optional"}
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
                          Discard preview
                        </button>
                        <button
                          className="button button-primary"
                          disabled={!refinementPreview.compatible || saving}
                          onClick={() => void saveRefinement()}
                          type="button"
                        >
                          Save as version {project.version + 1}
                        </button>
                      </div>
                    </div>
                  )}
                  {message && <p className="form-error" role="alert">{message}</p>}
                  <div className="version-history">
                    <h3>Version history</h3>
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
                projectId={project.id}
                readOnly={project.id === "60b2407e-7817-475e-82cb-77b6a928414c"}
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
              <ProjectDocuments projectId={project.id} />
            </section>
          )}
          <footer className="studio-footer">
            <span>AI Studio · A safer way to build the tools you need.</span>
            <Link href="/about">About</Link>
            <Link href="/approvals">Approvals</Link>
            <Link href="/settings">MCP settings</Link>
            <Link href="/audit">Audit log</Link>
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

